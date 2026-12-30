/**
 * Paginated MCP domain sync orchestrator & single-bundle wizard committer.
 *
 * Delegates pure extraction, BigInt normalization, CSV formula neutralization,
 * and L1 frontmatter/filename safety to `./sync-normalize.ts`.
 */
import { posix } from 'node:path'
import { parseMappingJson } from '../../connector-mapping.ts'
import { generateGuardPolicyJson } from '../../guard-policy.ts'
import {
  MAX_REMOTE_CACHE_FILE_BYTES,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L0_FILES,
  REMOTE_CACHE_L0_META,
  REMOTE_CACHE_L1_DIR,
  sanitizeSourceUri,
  utf8ByteLength,
} from '../../remote-cache-core.ts'
import { createNullProtoDict, redactErrorText } from '../../schema-boundary.ts'
import {
  assertSafeConnectorChain,
  atomicWriteConnectorFile,
  CONNECTOR_SERVERS_REL,
  GUARD_POLICY_REL,
  hasLatestConnectorHistorySnapshot,
  isPlainObject,
  loadConnectorHistorySummary,
  MAPPING_CONFIG_REL,
  pushConnectorHistorySnapshot,
  restoreLatestConnectorHistoryLocked,
  safeReadConnectorFile,
  validateManagedMcpServerRecord,
  withConnectorLock,
} from './store.ts'
import { hasForbiddenKeyDeep, validateAliases, validateDomainBindings, validateL1Caps } from './validate.ts'
import {
  MAX_SYNC_CALL_BYTES,
  autoDraftDomainBindings,
  extractJsonFromMcpToolResult,
  extractRecordsFromPayload,
  neutralizeCsvCell,
  normalizeL0DomainRows,
  safeL1Filename,
  serializeSafeCsv,
  serializeSafeRemoteL1Markdown,
} from './sync-normalize.ts'
import type {
  ConnectorHistorySummary,
  ConnectorToolInvoker,
  ConnectorWizardBundleInput,
  DomainSyncBinding,
  DomainSyncOutcome,
  ExtendedMappingConfig,
  ManagedMcpServerRecord,
  RemoteCacheMetaFile,
  RemoteDomainMetaEntry,
  SyncConnectorResult,
  SyncDomain,
} from './types.ts'

export {
  MAX_SYNC_CALL_BYTES,
  autoDraftDomainBindings,
  extractJsonFromMcpToolResult,
  extractRecordsFromPayload,
  neutralizeCsvCell,
  safeL1Filename,
  serializeSafeCsv,
  serializeSafeRemoteL1Markdown,
}

export const MAX_SYNC_CALL_TIMEOUT_MS = 15_000
export const MAX_SYNC_PAGES = 10
export const MAX_SYNC_ROWS_PER_TABLE = 2_000
export const MAX_SYNC_L1_DOCS = 50

async function fetchPaginatedRecords(
  binding: DomainSyncBinding,
  invoker: ConnectorToolInvoker,
): Promise<
  | { readonly ok: true; readonly records: readonly Readonly<Record<string, unknown>>[]; readonly sourceLabel?: string; readonly fetchedAt?: string; readonly sourceUri?: string }
  | { readonly ok: false; readonly message: string }
> {
  const all: Readonly<Record<string, unknown>>[] = []
  let cursor: string | null = null
  const seenCursors = new Set<string>()
  let sourceLabel: string | undefined
  let fetchedAt: string | undefined
  let sourceUri: string | undefined
  const rowCap = binding.domain === 'l1' ? MAX_SYNC_L1_DOCS : MAX_SYNC_ROWS_PER_TABLE

  for (let page = 0; page < MAX_SYNC_PAGES; page += 1) {
    const args: Record<string, unknown> = cursor !== null
      ? { [binding.cursorParam ?? 'cursor']: cursor }
      : {}
    let rawRes: unknown
    try {
      rawRes = await invoker(binding.toolName, args, AbortSignal.timeout(MAX_SYNC_CALL_TIMEOUT_MS))
    } catch (err) {
      return { ok: false, message: `拉取失败（${binding.domain}）：${err instanceof Error ? redactErrorText(err.message) : '请求超时或中断'}` }
    }
    const unwrapped = extractJsonFromMcpToolResult(rawRes, MAX_SYNC_CALL_BYTES)
    if (!unwrapped.ok) return unwrapped
    const pageData = extractRecordsFromPayload(unwrapped.payload, {
      recordsPath: binding.recordsPath,
      nextCursorPath: binding.nextCursorPath,
    })
    if (pageData.sourceLabel && !sourceLabel) sourceLabel = pageData.sourceLabel
    if (pageData.fetchedAt && !fetchedAt) fetchedAt = pageData.fetchedAt
    if (pageData.sourceUri && !sourceUri) sourceUri = pageData.sourceUri
    for (const rec of pageData.records) {
      if (all.length >= rowCap) break
      all.push(rec)
    }
    if (!pageData.nextCursor || all.length >= rowCap || seenCursors.has(pageData.nextCursor)) {
      break
    }
    seenCursors.add(pageData.nextCursor)
    cursor = pageData.nextCursor
  }

  return {
    ok: true,
    records: all,
    ...(sourceLabel ? { sourceLabel } : {}),
    ...(fetchedAt ? { fetchedAt } : {}),
    ...(sourceUri ? { sourceUri } : {}),
  }
}

async function readExistingMeta(dataDir: string): Promise<RemoteCacheMetaFile | null> {
  const res = await safeReadConnectorFile(dataDir, REMOTE_CACHE_L0_META, 512 * 1024)
  if (!res.ok || res.content === null) return null
  try {
    const parsed: unknown = JSON.parse(res.content)
    if (!isPlainObject(parsed) || parsed.schemaVersion !== 1) return null
    const domains = createNullProtoDict<RemoteDomainMetaEntry>()
    if (isPlainObject(parsed.domains)) {
      for (const [key, val] of Object.entries(parsed.domains)) {
        if (!isPlainObject(val) || typeof val.fetchedAt !== 'string') continue
        const status = val.status === 'fresh' || val.status === 'stale-cache' || val.status === 'error' ? val.status : 'fresh'
        domains[key] = {
          fetchedAt: val.fetchedAt,
          status,
          ...(typeof val.rowCount === 'number' ? { rowCount: val.rowCount } : {}),
          ...(typeof val.error === 'string' ? { error: val.error } : {}),
          ...(typeof val.toolName === 'string' ? { toolName: val.toolName } : {}),
        }
      }
    }
    return {
      schemaVersion: 1,
      sourceId: typeof parsed.sourceId === 'string' ? parsed.sourceId : 'remote-mcp',
      providerLabel: typeof parsed.providerLabel === 'string' ? parsed.providerLabel : '远端只读缓存',
      fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : new Date(0).toISOString(),
      ...(typeof parsed.sourceUri === 'string' ? { sourceUri: parsed.sourceUri } : {}),
      readOnlyVerified: parsed.readOnlyVerified === true,
      domains,
    }
  } catch {
    return null
  }
}

async function runSyncLocked(
  dataDir: string,
  request: {
    readonly sourceId: string
    readonly providerLabel: string
    readonly sourceUri?: string
    readonly readOnlyVerified: boolean
    readonly bindings: readonly DomainSyncBinding[]
    readonly mapping?: ExtendedMappingConfig
  },
  invoker: ConnectorToolInvoker,
): Promise<SyncConnectorResult> {
  for (const rel of [REMOTE_CACHE_L0_DIR, REMOTE_CACHE_L1_DIR]) {
    const check = await assertSafeConnectorChain(dataDir, rel)
    if (!check.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: check.message }
  }

  const nowIso = new Date().toISOString()
  const prevMeta = await readExistingMeta(dataDir)
  const nextDomainMeta: Record<string, RemoteDomainMetaEntry> = createNullProtoDict<RemoteDomainMetaEntry>()
  if (prevMeta?.domains) {
    for (const [k, v] of Object.entries(prevMeta.domains)) {
      if (v) nextDomainMeta[k] = v
    }
  }

  const outcomes: DomainSyncOutcome[] = []
  const warnings: string[] = []
  let resolvedProviderLabel = request.providerLabel
  let resolvedSourceUri = sanitizeSourceUri(request.sourceUri)
  let successCount = 0
  const pendingL0Writes: Array<{ readonly domain: Exclude<SyncDomain, 'l1'>; readonly relTarget: string; readonly csvText: string; readonly rowCount: number; readonly toolName: string }> = []
  const pendingL1Writes: Array<{ readonly relFile: string; readonly md: string }> = []
  let pendingL1ToolName: string | null = null

  // Phase 1: Fetch, normalize, and validate ALL domains in memory before writing any file to disk.
  for (const binding of request.bindings) {
    const fetched = await fetchPaginatedRecords(binding, invoker)
    if (!fetched.ok) {
      const priorRel = binding.domain === 'l1' ? null : REMOTE_CACHE_L0_FILES[binding.domain]
      const priorRead = priorRel !== null ? await safeReadConnectorFile(dataDir, priorRel, MAX_REMOTE_CACHE_FILE_BYTES) : null
      const hasPrior = priorRead !== null && priorRead.ok && priorRead.content !== null
      const status = hasPrior ? 'stale-cache' : 'error'
      nextDomainMeta[binding.domain] = {
        fetchedAt: prevMeta?.domains?.[binding.domain]?.fetchedAt ?? nowIso,
        status,
        error: fetched.message,
        toolName: binding.toolName,
      }
      outcomes.push({ domain: binding.domain, status, rowCount: 0, message: fetched.message })
      warnings.push(fetched.message)
      continue
    }

    if (fetched.sourceLabel && !request.providerLabel) resolvedProviderLabel = fetched.sourceLabel
    if (fetched.sourceUri && !resolvedSourceUri) resolvedSourceUri = sanitizeSourceUri(fetched.sourceUri)

    if (binding.domain === 'l1') {
      let stagedDocs = 0
      for (let i = 0; i < Math.min(fetched.records.length, MAX_SYNC_L1_DOCS); i += 1) {
        const doc = fetched.records[i]!
        const body = typeof doc.content === 'string'
          ? doc.content
          : (typeof doc.body === 'string' ? doc.body : (typeof doc.text === 'string' ? doc.text : ''))
        if (body.trim() === '') continue
        const fileName = safeL1Filename(String(doc.id ?? doc.title ?? `doc-${i + 1}`), i)
        const relFile = posix.join(REMOTE_CACHE_L1_DIR, fileName)
        const md = serializeSafeRemoteL1Markdown({
          providerLabel: typeof doc.providerLabel === 'string' ? doc.providerLabel : resolvedProviderLabel,
          fetchedAt: nowIso,
          sourceUri: typeof doc.sourceUri === 'string' ? doc.sourceUri : resolvedSourceUri,
          opportunityId: typeof doc.opportunityId === 'string' ? doc.opportunityId : undefined,
          contractId: typeof doc.contractId === 'string' ? doc.contractId : undefined,
          date: typeof doc.date === 'string' ? doc.date : nowIso.slice(0, 10),
          sourceType: typeof doc.sourceType === 'string' ? doc.sourceType : 'meeting',
          title: typeof doc.title === 'string' ? doc.title : undefined,
          substantive: typeof doc.substantive === 'boolean' ? doc.substantive : true,
          readOnlyVerified: request.readOnlyVerified === true,
        }, body)
        if (utf8ByteLength(md) > MAX_REMOTE_CACHE_FILE_BYTES) {
          warnings.push(`远端纪要 ${fileName} 超过 2 MiB 上限，已跳过`)
          continue
        }
        pendingL1Writes.push({ relFile, md })
        stagedDocs += 1
      }
      pendingL1ToolName = binding.toolName
      outcomes.push({ domain: 'l1', status: 'fresh', rowCount: stagedDocs })
      successCount += 1
      continue
    }

    const normalized = normalizeL0DomainRows(binding, fetched.records, request.mapping)
    if (!normalized.ok) {
      return {
        ok: false,
        code: 'SYNC_VALIDATION_BLOCKED',
        message: normalized.message,
        domains: [...outcomes, { domain: binding.domain, status: 'error', rowCount: 0, message: normalized.message }],
      }
    }
    const csvText = serializeSafeCsv(normalized.headers, normalized.rows)
    pendingL0Writes.push({
      domain: binding.domain,
      relTarget: REMOTE_CACHE_L0_FILES[binding.domain],
      csvText,
      rowCount: normalized.rows.length,
      toolName: binding.toolName,
    })
    outcomes.push({ domain: binding.domain, status: 'fresh', rowCount: normalized.rows.length })
    successCount += 1
  }

  if (request.bindings.length > 0 && successCount === 0) {
    return {
      ok: false,
      code: 'SYNC_ALL_FAILED',
      message: warnings[0] ?? '所有域同步均失败',
      domains: outcomes,
    }
  }

  // Phase 2: Commit validated L0 CSVs, L1 markdowns, and 来源元数据.json
  for (const item of pendingL0Writes) {
    const wRes = await atomicWriteConnectorFile(dataDir, item.relTarget, item.csvText, MAX_REMOTE_CACHE_FILE_BYTES)
    if (!wRes.ok) {
      return { ok: false, code: 'SYNC_WRITE_FAILED', message: wRes.message }
    }
    nextDomainMeta[item.domain] = {
      fetchedAt: nowIso,
      status: 'fresh',
      rowCount: item.rowCount,
      toolName: item.toolName,
    }
  }
  if (pendingL1ToolName !== null) {
    let writtenDocs = 0
    for (const item of pendingL1Writes) {
      const wRes = await atomicWriteConnectorFile(dataDir, item.relFile, item.md, MAX_REMOTE_CACHE_FILE_BYTES)
      if (!wRes.ok) {
        warnings.push(wRes.message)
        continue
      }
      writtenDocs += 1
    }
    nextDomainMeta.l1 = { fetchedAt: nowIso, status: 'fresh', rowCount: writtenDocs, toolName: pendingL1ToolName }
  }

  const metaFile: RemoteCacheMetaFile = {
    schemaVersion: 1,
    sourceId: request.sourceId,
    providerLabel: resolvedProviderLabel,
    fetchedAt: nowIso,
    ...(resolvedSourceUri ? { sourceUri: resolvedSourceUri } : {}),
    readOnlyVerified: request.readOnlyVerified === true,
    domains: nextDomainMeta,
  }
  const metaWrite = await atomicWriteConnectorFile(dataDir, REMOTE_CACHE_L0_META, `${JSON.stringify(metaFile, null, 2)}\n`, 512 * 1024)
  if (!metaWrite.ok) {
    return { ok: false, code: 'META_WRITE_FAILED', message: metaWrite.message }
  }
  const history = await loadConnectorHistorySummary(dataDir)
  return {
    ok: true,
    fetchedAt: nowIso,
    domains: outcomes,
    warnings,
    history,
  }
}

export async function syncConnectorDomains(
  dataDir: string,
  request: {
    readonly sourceId: string
    readonly providerLabel: string
    readonly sourceUri?: string
    readonly readOnlyVerified: boolean
    readonly bindings: readonly DomainSyncBinding[]
    readonly mapping?: ExtendedMappingConfig
    readonly recordHistory?: boolean
  },
  invoker: ConnectorToolInvoker,
): Promise<SyncConnectorResult> {
  return withConnectorLock(dataDir, async () => {
    if (request.recordHistory === true) {
      const snap = await pushConnectorHistorySnapshot(dataDir, 'sync-domains')
      if (snap === null) return { ok: false, code: 'HISTORY_WRITE_FAILED', message: '无法写入回滚快照，已中止同步' }
    }
    return runSyncLocked(dataDir, request, invoker)
  })
}

export async function commitConnectorWizardBundle(
  dataDir: string,
  bundle: ConnectorWizardBundleInput,
  options: {
    readonly runSync?: boolean
    readonly invoker?: ConnectorToolInvoker
    readonly sourceId?: string
    readonly providerLabel?: string
    readonly sourceUri?: string
    readonly readOnlyVerified?: boolean
    readonly reuseLatestHistory?: boolean
  } = {},
): Promise<
  | { readonly ok: true; readonly message: string; readonly sync?: SyncConnectorResult; readonly history: ConnectorHistorySummary }
  | { readonly ok: false; readonly code: string; readonly message: string }
> {
  let validatedServers: ManagedMcpServerRecord[] | undefined
  if (bundle.servers !== undefined) {
    validatedServers = []
    const seen = new Set<string>()
    const seenOAuthKeys = new Set<string>()
    for (const s of bundle.servers) {
      const check = validateManagedMcpServerRecord(s)
      if (!check.ok) return { ok: false, code: 'INVALID_SERVER', message: check.message }
      if (seen.has(check.record.serverName)) return { ok: false, code: 'DUPLICATE_SERVER', message: `服务标识重复：${check.record.serverName}` }
      const oauthKey = check.record.oauth?.credentialKey
      if (oauthKey !== undefined && seenOAuthKeys.has(oauthKey)) {
        return { ok: false, code: 'DUPLICATE_OAUTH_KEY', message: `OAuth 凭据标识重复：${oauthKey}` }
      }
      seen.add(check.record.serverName)
      if (oauthKey !== undefined) seenOAuthKeys.add(oauthKey)
      validatedServers.push(check.record)
    }
  }
  let validatedPolicyJson: string | undefined
  if (bundle.policy !== undefined) {
    const gen = generateGuardPolicyJson(bundle.policy, { requireHashes: true })
    if (!gen.ok) return { ok: false, code: 'INVALID_POLICY', message: gen.reason }
    validatedPolicyJson = gen.json
  }
  let validatedMappingJson: string | undefined
  let parsedMappingConfig: ExtendedMappingConfig | undefined
  if (bundle.mapping !== undefined) {
    if (!isPlainObject(bundle.mapping) || hasForbiddenKeyDeep(bundle.mapping)) {
      return { ok: false, code: 'INVALID_MAPPING', message: '映射配置必须是合法 JSON 对象且不含禁止键名' }
    }
    const rawCheck = parseMappingJson(JSON.stringify(bundle.mapping))
    if (!rawCheck.ok) return { ok: false, code: 'INVALID_MAPPING', message: rawCheck.reason }
    const mObj = bundle.mapping
    const aliasesRes = mObj.aliases !== undefined ? validateAliases(mObj.aliases) : null
    if (aliasesRes && !aliasesRes.ok) return { ok: false, code: 'INVALID_ALIASES', message: aliasesRes.message }
    const l1CapsRes = mObj.l1Caps !== undefined ? validateL1Caps(mObj.l1Caps) : null
    if (l1CapsRes && !l1CapsRes.ok) return { ok: false, code: 'INVALID_L1_CAPS', message: l1CapsRes.message }
    const bindingsRes = mObj.bindings !== undefined ? validateDomainBindings(mObj.bindings) : null
    if (bindingsRes && !bindingsRes.ok) return { ok: false, code: 'INVALID_BINDINGS', message: bindingsRes.message }
    const normalized: ExtendedMappingConfig = {
      ...rawCheck.mapping,
      schemaVersion: 1,
      amountMultiplierToCents: rawCheck.mapping.unit === 'wan' ? 1_000_000 : 100,
      unmappedBehavior: 'degrade-to-unknown',
      conflictPreference: mObj.conflictPreference === 'prefer-local' ? 'prefer-local' : 'prefer-newer-verified',
      ...(aliasesRes?.ok ? { aliases: aliasesRes.aliases } : {}),
      ...(l1CapsRes?.ok ? { l1Caps: l1CapsRes.l1Caps } : {}),
      ...(bindingsRes?.ok ? { bindings: bindingsRes.bindings } : {}),
    }
    parsedMappingConfig = normalized
    validatedMappingJson = `${JSON.stringify(normalized, null, 2)}\n`
  }

  return withConnectorLock(dataDir, async () => {
    const reuse = options.reuseLatestHistory === true && await hasLatestConnectorHistorySnapshot(dataDir)
    if (!reuse) {
      const snap = await pushConnectorHistorySnapshot(dataDir, 'wizard-commit')
      if (snap === null) {
        return { ok: false, code: 'HISTORY_WRITE_FAILED', message: '无法写入回滚快照，已中止提交' }
      }
    }

    const rollbackAndFail = async (code: string, message: string) => {
      await restoreLatestConnectorHistoryLocked(dataDir)
      return { ok: false as const, code, message }
    }

    if (validatedServers !== undefined) {
      const w = await atomicWriteConnectorFile(dataDir, CONNECTOR_SERVERS_REL, `${JSON.stringify({ schemaVersion: 1, servers: validatedServers }, null, 2)}\n`)
      if (!w.ok) return rollbackAndFail('WRITE_SERVERS_FAILED', w.message)
    }
    if (validatedPolicyJson !== undefined) {
      const w = await atomicWriteConnectorFile(dataDir, GUARD_POLICY_REL, validatedPolicyJson)
      if (!w.ok) return rollbackAndFail('WRITE_POLICY_FAILED', w.message)
    }
    if (validatedMappingJson !== undefined) {
      const w = await atomicWriteConnectorFile(dataDir, MAPPING_CONFIG_REL, validatedMappingJson)
      if (!w.ok) return rollbackAndFail('WRITE_MAPPING_FAILED', w.message)
    }

    let syncResult: SyncConnectorResult | undefined
    if (options.runSync && options.invoker && parsedMappingConfig?.bindings && parsedMappingConfig.bindings.length > 0) {
      syncResult = await runSyncLocked(dataDir, {
        sourceId: options.sourceId ?? parsedMappingConfig.sourceId,
        providerLabel: options.providerLabel ?? parsedMappingConfig.sourceLabel,
        sourceUri: options.sourceUri,
        readOnlyVerified: options.readOnlyVerified === true,
        bindings: parsedMappingConfig.bindings,
        mapping: parsedMappingConfig,
      }, options.invoker)
      if (!syncResult.ok) {
        return rollbackAndFail(syncResult.code, syncResult.message)
      }
    }

    const history = await loadConnectorHistorySummary(dataDir)
    return {
      ok: true,
      message: syncResult ? '连接配置已生效并完成只读同步' : '连接配置已保存并生效',
      ...(syncResult ? { sync: syncResult } : {}),
      history,
    }
  })
}
