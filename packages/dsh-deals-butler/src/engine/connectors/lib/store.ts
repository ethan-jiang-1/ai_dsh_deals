/**
 * Owner-only hardened atomic persistence & single-bundle `.history/` rollback
 * store for managed MCP servers, read-only guard policy, mapping config,
 * persistent LRU session scopes, and synced remote cache files.
 *
 * Security invariants:
 * - Zero writes to local raw business tables (`销售/`, `报价/`, `原始资料/`, `规则.json`).
 * - Strict containment + per-segment `lstat` symlink rejection + `realpathInside`.
 * - Atomic `.tmp` write (`0o600`) + `rename` with rollback on partial failure.
 * - Zero plaintext secrets; SSRF-safe endpoints only; LRU <= 256 session scopes.
 */
import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'
import { parseMappingJson } from '../../connector-mapping.ts'
import {
  detectPlaintextSecret,
  generateGuardPolicyJson,
  normalizeGuardPolicy,
  validateMcpEndpointUrl,
  type ReadonlyGuardPolicy,
} from '../../guard-policy.ts'
import {
  MAX_REMOTE_CACHE_FILE_BYTES,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L0_FILES,
  REMOTE_CACHE_L0_META,
  REMOTE_CACHE_L1_DIR,
} from '../../remote-cache-core.ts'
import {
  assertPathInside,
  confineRootDir,
  confineToDirectory,
  isPathInside,
  realpathInside,
  type ConfinedPath,
} from '../../safe-path.ts'
import { createNullProtoDict } from '../../schema-boundary.ts'
import type {
  ConnectorHistorySummary,
  ConnectorServersFile,
  ExtendedMappingConfig,
  ManagedMcpServerRecord,
  SessionScopeRecord,
  SessionScopesFile,
} from './types.ts'
import { hasForbiddenKeyDeep, validateAliases, validateDomainBindings, validateL1Caps } from './validate.ts'

export const CONNECTOR_OVERLAY_DIR = '定制叠加/connectors'
export const CONNECTOR_SERVERS_REL = '定制叠加/connectors/servers.json'
export const CONNECTOR_SESSION_SCOPES_REL = '定制叠加/connectors/session-scopes.json'
export const CONNECTOR_HISTORY_DIR = '定制叠加/.history/connectors'
export const GUARD_POLICY_REL = 'readonly-guard-policy.json'
export const MAPPING_CONFIG_REL = '数据源映射.json'

const MAX_CONFIG_FILE_BYTES = 512 * 1024
const MAX_HISTORY_SNAPSHOT_BYTES = 4 * 1024 * 1024
const MAX_HISTORY_ENTRIES = 10
const MAX_SESSION_SCOPE_ENTRIES = 256
const SERVER_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/
const CREDENTIAL_REF_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const HEADER_NAME_RE = /^[A-Za-z][A-Za-z0-9-]{0,63}$/
const FORBIDDEN_HEADER_NAMES = new Set(['host', 'content-length', 'transfer-encoding', 'connection', 'cookie', 'upgrade'])
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const dataDirLocks = new Map<string, Promise<unknown>>()

export async function withConnectorLock<T>(dataDir: string, fn: () => Promise<T>): Promise<T> {
  const key = resolve(dataDir)
  const prev = dataDirLocks.get(key) ?? Promise.resolve()
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  const chained = prev.then(() => gate, () => gate)
  dataDirLocks.set(key, chained)
  await prev.catch(() => {
    // Earlier lock holder already handled or propagated its own failure.
  })
  try {
    return await fn()
  } finally {
    release()
    if (dataDirLocks.get(key) === chained) dataDirLocks.delete(key)
  }
}

export class ConnectorSymlinkError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConnectorSymlinkError'
  }
}

function errnoCode(err: unknown): string | undefined {
  return err !== null && typeof err === 'object' && 'code' in err
    ? String((err as { code?: unknown }).code)
    : undefined
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export { hasForbiddenKeyDeep }

export async function assertSafeConnectorChain(
  dataDir: string,
  relPath: string,
): Promise<{ readonly ok: true; readonly realRoot: ConfinedPath; readonly absPath: ConfinedPath } | { readonly ok: false; readonly message: string }> {
  let realRoot: ConfinedPath
  try {
    realRoot = await confineRootDir(dataDir)
  } catch {
    return { ok: false, message: '数据目录不存在或不可访问' }
  }
  const normalized = relPath.replaceAll('\\', '/').replace(/^\/+/, '')
  if (normalized === '' || normalized.includes('..')) {
    return { ok: false, message: '目标路径非法或越出数据目录，已拒绝' }
  }
  const parts = normalized.split('/').filter(Boolean)
  let current = realRoot as string
  for (let i = 0; i < parts.length; i += 1) {
    current = join(current, parts[i]!)
    if (!isPathInside(realRoot, current)) {
      return { ok: false, message: '目标路径越出数据目录，已拒绝' }
    }
    try {
      const lst = await lstat(current)
      if (lst.isSymbolicLink()) {
        return { ok: false, message: '目标路径包含符号链接，已按安全策略拒绝' }
      }
      const isLast = i === parts.length - 1
      if (!isLast && !lst.isDirectory()) {
        return { ok: false, message: '目标中间路径不是普通目录，已拒绝' }
      }
      await realpathInside(realRoot, current)
    } catch (err) {
      if (errnoCode(err) !== 'ENOENT') {
        return { ok: false, message: '无法校验目标路径安全性' }
      }
      break
    }
  }
  return { ok: true, realRoot, absPath: resolve(realRoot, normalized) as ConfinedPath }
}

export async function ensureSafeConnectorDir(
  dataDir: string,
  relDir: string,
): Promise<{ readonly ok: true; readonly realRoot: ConfinedPath; readonly absDir: ConfinedPath } | { readonly ok: false; readonly message: string }> {
  const checked = await assertSafeConnectorChain(dataDir, relDir)
  if (!checked.ok) return checked
  await mkdir(assertPathInside(checked.realRoot, checked.absPath), { recursive: true })
  const rechecked = await assertSafeConnectorChain(dataDir, relDir)
  if (!rechecked.ok) return rechecked
  try {
    const lst = await lstat(assertPathInside(rechecked.realRoot, rechecked.absPath))
    if (lst.isSymbolicLink() || !lst.isDirectory()) {
      return { ok: false, message: '目标目录不是受控普通目录，已拒绝' }
    }
  } catch {
    return { ok: false, message: '目标目录创建后无法校验，已拒绝' }
  }
  return { ok: true, realRoot: rechecked.realRoot, absDir: rechecked.absPath }
}

export async function safeReadConnectorFile(
  dataDir: string,
  relPath: string,
  maxBytes = MAX_CONFIG_FILE_BYTES,
): Promise<{ readonly ok: true; readonly content: string | null } | { readonly ok: false; readonly message: string }> {
  const check = await assertSafeConnectorChain(dataDir, relPath)
  if (!check.ok) return check
  try {
    const lst = await lstat(assertPathInside(check.realRoot, check.absPath))
    if (lst.isSymbolicLink() || !lst.isFile()) {
      return { ok: false, message: '目标文件是符号链接或非普通文件，已拒绝' }
    }
    if (lst.size > maxBytes) {
      return { ok: false, message: '目标文件超出安全体积上限' }
    }
    const realFile = await realpathInside(check.realRoot, check.absPath)
    const content = await readFile(realFile, 'utf8')
    return { ok: true, content }
  } catch (err) {
    if (errnoCode(err) === 'ENOENT') return { ok: true, content: null }
    return { ok: false, message: '无法读取目标文件' }
  }
}

export async function atomicWriteConnectorFile(
  dataDir: string,
  relPath: string,
  content: string,
  maxBytes = MAX_CONFIG_FILE_BYTES,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }> {
  if (Buffer.byteLength(content, 'utf8') > maxBytes) {
    return { ok: false, message: '文件内容超过安全上限' }
  }
  const normalized = relPath.replaceAll('\\', '/').replace(/^\/+/, '')
  const lastSlash = normalized.lastIndexOf('/')
  const dirRel = lastSlash > 0 ? normalized.slice(0, lastSlash) : ''
  const fileName = lastSlash > 0 ? normalized.slice(lastSlash + 1) : normalized
  if (fileName === '' || fileName.includes('..') || fileName.includes('/')) {
    return { ok: false, message: '目标文件名非法' }
  }

  let realRoot: ConfinedPath
  let absDir: ConfinedPath
  if (dirRel !== '') {
    const ensured = await ensureSafeConnectorDir(dataDir, dirRel)
    if (!ensured.ok) return ensured
    realRoot = ensured.realRoot
    absDir = ensured.absDir
  } else {
    try {
      realRoot = await confineRootDir(dataDir)
      absDir = realRoot
    } catch {
      return { ok: false, message: '数据目录不存在或不可访问' }
    }
  }

  const targetPath = resolve(absDir, fileName)
  if (!isPathInside(realRoot, targetPath)) {
    return { ok: false, message: '目标文件路径越界，已拒绝' }
  }
  try {
    const existing = await lstat(targetPath)
    if (existing.isSymbolicLink() || !existing.isFile()) {
      return { ok: false, message: '目标文件是符号链接或非普通文件，已拒绝' }
    }
    await realpathInside(realRoot, targetPath)
  } catch (err) {
    if (errnoCode(err) !== 'ENOENT') {
      return { ok: false, message: '目标文件状态检查失败' }
    }
  }

  const tmpName = `.${fileName}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`
  const tmpPath = await confineToDirectory(absDir, tmpName)
  await writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 })
  try {
    await rename(assertPathInside(absDir, tmpPath), assertPathInside(realRoot, targetPath))
  } catch (err) {
    await unlink(assertPathInside(absDir, tmpPath)).catch(() => {
      // Best-effort temp cleanup; rethrow the rename error.
    })
    throw err
  }
  return { ok: true }
}

export async function safeDeleteConnectorFile(
  dataDir: string,
  relPath: string,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }> {
  const check = await assertSafeConnectorChain(dataDir, relPath)
  if (!check.ok) return check
  try {
    const lst = await lstat(assertPathInside(check.realRoot, check.absPath))
    if (lst.isSymbolicLink() || !lst.isFile()) {
      return { ok: false, message: '目标文件是符号链接或非普通文件，已拒绝删除' }
    }
    const realFile = await realpathInside(check.realRoot, check.absPath)
    await unlink(realFile)
    return { ok: true }
  } catch (err) {
    if (errnoCode(err) === 'ENOENT') return { ok: true }
    return { ok: false, message: '删除目标文件失败' }
  }
}

export function validateManagedMcpServerRecord(
  raw: unknown,
): { readonly ok: true; readonly record: ManagedMcpServerRecord } | { readonly ok: false; readonly message: string } {
  if (!isPlainObject(raw) || hasForbiddenKeyDeep(raw)) {
    return { ok: false, message: '服务配置格式无效' }
  }
  const serverName = typeof raw.serverName === 'string' ? raw.serverName.trim() : ''
  if (!SERVER_NAME_RE.test(serverName)) {
    return { ok: false, message: '服务标识仅允许 1-32 位字母、数字、下划线或连字符' }
  }
  const displayName = typeof raw.displayName === 'string' && raw.displayName.trim() !== ''
    ? raw.displayName.trim().slice(0, 64)
    : serverName
  if (detectPlaintextSecret(displayName)) {
    return { ok: false, message: '服务名称不能包含疑似明文密钥' }
  }
  if (raw.transport !== undefined && raw.transport !== 'streamable-http') {
    return { ok: false, message: '托管接入仅支持 streamable-http 协议' }
  }
  const urlCheck = validateMcpEndpointUrl(typeof raw.url === 'string' ? raw.url : '')
  if (!urlCheck.ok) {
    return { ok: false, message: urlCheck.reason }
  }
  let credentialRef: string | undefined
  if (raw.credentialRef !== undefined && raw.credentialRef !== null && String(raw.credentialRef).trim() !== '') {
    const ref = String(raw.credentialRef).trim()
    if (detectPlaintextSecret(ref) || !CREDENTIAL_REF_RE.test(ref)) {
      return { ok: false, message: '凭据引用名仅允许字母/下划线开头及字母数字下划线（禁填明文密钥）' }
    }
    credentialRef = ref
  }
  let headerName: string | undefined
  if (raw.headerName !== undefined && raw.headerName !== null && String(raw.headerName).trim() !== '') {
    const hdr = String(raw.headerName).trim()
    if (!HEADER_NAME_RE.test(hdr) || FORBIDDEN_HEADER_NAMES.has(hdr.toLowerCase())) {
      return { ok: false, message: 'HTTP Header 名称非法或禁止覆盖传输头' }
    }
    headerName = hdr
  }
  const now = new Date().toISOString()
  return {
    ok: true,
    record: {
      serverName,
      displayName,
      transport: 'streamable-http',
      url: urlCheck.url,
      ...(headerName ? { headerName } : {}),
      ...(credentialRef ? { credentialRef } : {}),
      enabled: raw.enabled !== false,
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() !== '' ? raw.createdAt.trim() : now,
      updatedAt: now,
    },
  }
}

export async function loadManagedMcpServers(dataDir: string): Promise<ConnectorServersFile> {
  const readRes = await safeReadConnectorFile(dataDir, CONNECTOR_SERVERS_REL, MAX_CONFIG_FILE_BYTES)
  if (!readRes.ok || readRes.content === null) {
    return { schemaVersion: 1, servers: [] }
  }
  try {
    const parsed: unknown = JSON.parse(readRes.content)
    if (!isPlainObject(parsed) || hasForbiddenKeyDeep(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.servers)) {
      return { schemaVersion: 1, servers: [] }
    }
    const valid: ManagedMcpServerRecord[] = []
    const seen = new Set<string>()
    for (const item of parsed.servers) {
      const checked = validateManagedMcpServerRecord(item)
      if (!checked.ok || seen.has(checked.record.serverName)) continue
      seen.add(checked.record.serverName)
      valid.push(checked.record)
    }
    return { schemaVersion: 1, servers: valid }
  } catch {
    return { schemaVersion: 1, servers: [] }
  }
}

export async function loadSessionConnectorScopes(dataDir: string): Promise<SessionScopesFile> {
  const readRes = await safeReadConnectorFile(dataDir, CONNECTOR_SESSION_SCOPES_REL, MAX_CONFIG_FILE_BYTES)
  if (!readRes.ok || readRes.content === null) {
    return { schemaVersion: 1, sessions: createNullProtoDict<SessionScopeRecord>() }
  }
  try {
    const parsed: unknown = JSON.parse(readRes.content)
    if (!isPlainObject(parsed) || hasForbiddenKeyDeep(parsed) || parsed.schemaVersion !== 1 || !isPlainObject(parsed.sessions)) {
      return { schemaVersion: 1, sessions: createNullProtoDict<SessionScopeRecord>() }
    }
    const out = createNullProtoDict<SessionScopeRecord>()
    for (const [sid, rec] of Object.entries(parsed.sessions)) {
      if (sid.trim() === '' || FORBIDDEN_KEYS.has(sid) || !isPlainObject(rec)) continue
      const excluded = Array.isArray(rec.excludedServers)
        ? [...new Set(rec.excludedServers.filter((s): s is string => typeof s === 'string' && SERVER_NAME_RE.test(s.trim())).map((s) => s.trim()))]
        : []
      const updatedAt = typeof rec.updatedAt === 'string' && rec.updatedAt.trim() !== ''
        ? rec.updatedAt.trim()
        : new Date(0).toISOString()
      out[sid] = { excludedServers: excluded, updatedAt }
    }
    return { schemaVersion: 1, sessions: out }
  } catch {
    return { schemaVersion: 1, sessions: createNullProtoDict<SessionScopeRecord>() }
  }
}

export async function saveSessionConnectorScope(
  dataDir: string,
  sessionId: string,
  excludedServers: readonly string[],
): Promise<{ readonly ok: true; readonly scopes: SessionScopesFile } | { readonly ok: false; readonly message: string }> {
  const sid = String(sessionId ?? '').trim()
  if (sid === '' || sid.length > 128 || FORBIDDEN_KEYS.has(sid)) {
    return { ok: false, message: '会话标识非法' }
  }
  const cleanExcluded = [...new Set(
    (Array.isArray(excludedServers) ? excludedServers : [])
      .filter((s): s is string => typeof s === 'string' && SERVER_NAME_RE.test(s.trim()))
      .map((s) => s.trim()),
  )].sort()
  return withConnectorLock(dataDir, async () => {
    const existing = await loadSessionConnectorScopes(dataDir)
    const entries: Array<[string, SessionScopeRecord]> = Object.entries(existing.sessions)
      .filter(([id]) => id !== sid)
    entries.push([sid, { excludedServers: cleanExcluded, updatedAt: new Date().toISOString() }])
    entries.sort((a, b) => a[1].updatedAt.localeCompare(b[1].updatedAt))
    const trimmed = entries.length > MAX_SESSION_SCOPE_ENTRIES
      ? entries.slice(entries.length - MAX_SESSION_SCOPE_ENTRIES)
      : entries
    const nextSessions = createNullProtoDict<SessionScopeRecord>()
    for (const [k, v] of trimmed) nextSessions[k] = v
    const nextFile: SessionScopesFile = { schemaVersion: 1, sessions: nextSessions }
    const writeRes = await atomicWriteConnectorFile(
      dataDir,
      CONNECTOR_SESSION_SCOPES_REL,
      `${JSON.stringify(nextFile, null, 2)}\n`,
      MAX_CONFIG_FILE_BYTES,
    )
    if (!writeRes.ok) return writeRes
    return { ok: true, scopes: nextFile }
  })
}

export async function pruneSessionConnectorScope(dataDir: string, sessionId: string): Promise<void> {
  const sid = String(sessionId ?? '').trim()
  if (sid === '' || FORBIDDEN_KEYS.has(sid)) return
  await withConnectorLock(dataDir, async () => {
    const existing = await loadSessionConnectorScopes(dataDir)
    if (!Object.hasOwn(existing.sessions, sid)) return
    const nextSessions = createNullProtoDict<SessionScopeRecord>()
    for (const [k, v] of Object.entries(existing.sessions)) {
      if (k !== sid) nextSessions[k] = v
    }
    const nextFile: SessionScopesFile = { schemaVersion: 1, sessions: nextSessions }
    await atomicWriteConnectorFile(
      dataDir,
      CONNECTOR_SESSION_SCOPES_REL,
      `${JSON.stringify(nextFile, null, 2)}\n`,
      MAX_CONFIG_FILE_BYTES,
    )
  })
}

interface BundleSnapshotRecord {
  readonly schemaVersion: 1
  readonly savedAt: string
  readonly reason: string
  readonly files: Readonly<Record<string, string | null>>
  readonly l1Files: Readonly<Record<string, string>>
}

const FIXED_TRACKED_FILES: readonly string[] = [
  CONNECTOR_SERVERS_REL,
  CONNECTOR_SESSION_SCOPES_REL,
  GUARD_POLICY_REL,
  MAPPING_CONFIG_REL,
  REMOTE_CACHE_L0_META,
  REMOTE_CACHE_L0_FILES.opportunities,
  REMOTE_CACHE_L0_FILES.contracts,
  REMOTE_CACHE_L0_FILES.receivables,
  REMOTE_CACHE_L0_FILES.quotes,
]

async function listSafeL1RelFiles(dataDir: string): Promise<string[]> {
  const check = await assertSafeConnectorChain(dataDir, REMOTE_CACHE_L1_DIR)
  if (!check.ok) return []
  try {
    const lst = await lstat(assertPathInside(check.realRoot, check.absPath))
    if (lst.isSymbolicLink() || !lst.isDirectory()) return []
    const realDir = await realpathInside(check.realRoot, check.absPath)
    const entries = await readdir(realDir, { withFileTypes: true })
    return entries
      .filter((e) => e.isFile() && !e.isSymbolicLink() && (e.name.endsWith('.md') || e.name.endsWith('.markdown') || e.name.endsWith('.txt')))
      .map((e) => posix.join(REMOTE_CACHE_L1_DIR, e.name))
      .sort()
  } catch {
    return []
  }
}

async function captureBundleSnapshot(dataDir: string, reason: string): Promise<BundleSnapshotRecord> {
  const files = createNullProtoDict<string | null>()
  for (const rel of FIXED_TRACKED_FILES) {
    const readRes = await safeReadConnectorFile(dataDir, rel, MAX_REMOTE_CACHE_FILE_BYTES)
    files[rel] = readRes.ok ? readRes.content : null
  }
  const l1Files = createNullProtoDict<string>()
  for (const rel of await listSafeL1RelFiles(dataDir)) {
    const readRes = await safeReadConnectorFile(dataDir, rel, MAX_REMOTE_CACHE_FILE_BYTES)
    if (readRes.ok && readRes.content !== null) {
      l1Files[rel] = readRes.content
    }
  }
  return {
    schemaVersion: 1,
    savedAt: new Date().toISOString(),
    reason,
    files,
    l1Files,
  }
}

async function listHistoryFiles(dataDir: string): Promise<string[]> {
  const check = await assertSafeConnectorChain(dataDir, CONNECTOR_HISTORY_DIR)
  if (!check.ok) return []
  try {
    const lst = await lstat(assertPathInside(check.realRoot, check.absPath))
    if (lst.isSymbolicLink() || !lst.isDirectory()) return []
    const realDir = await realpathInside(check.realRoot, check.absPath)
    const names = await readdir(realDir)
    return names.filter((n) => /^[0-9]{13}-[a-f0-9]{6}\.json$/.test(n)).sort()
  } catch {
    return []
  }
}

export async function pushConnectorHistorySnapshot(dataDir: string, reason: string): Promise<string | null> {
  const ensured = await ensureSafeConnectorDir(dataDir, CONNECTOR_HISTORY_DIR)
  if (!ensured.ok) return null
  const snap = await captureBundleSnapshot(dataDir, reason)
  const snapName = `${String(Date.now()).padStart(13, '0')}-${randomBytes(3).toString('hex')}.json`
  const snapRel = posix.join(CONNECTOR_HISTORY_DIR, snapName)
  const writeRes = await atomicWriteConnectorFile(dataDir, snapRel, JSON.stringify(snap, null, 2), MAX_HISTORY_SNAPSHOT_BYTES)
  if (!writeRes.ok) return null
  const all = await listHistoryFiles(dataDir)
  while (all.length > MAX_HISTORY_ENTRIES) {
    const oldest = all.shift()
    if (oldest) {
      await safeDeleteConnectorFile(dataDir, posix.join(CONNECTOR_HISTORY_DIR, oldest))
    }
  }
  return snapRel
}

export async function loadConnectorHistorySummary(dataDir: string): Promise<ConnectorHistorySummary> {
  const files = await listHistoryFiles(dataDir)
  if (files.length === 0) {
    return { canUndo: false, historyCount: 0, lastSavedAt: null }
  }
  const latestRel = posix.join(CONNECTOR_HISTORY_DIR, files[files.length - 1]!)
  const latestRead = await safeReadConnectorFile(dataDir, latestRel, MAX_HISTORY_SNAPSHOT_BYTES)
  let lastSavedAt: string | null = null
  if (latestRead.ok && latestRead.content !== null) {
    try {
      const parsed = JSON.parse(latestRead.content) as { savedAt?: unknown }
      if (typeof parsed.savedAt === 'string') lastSavedAt = parsed.savedAt
    } catch {
      // Malformed snapshot timestamp falls back to null.
    }
  }
  return {
    canUndo: true,
    historyCount: files.length,
    lastSavedAt,
  }
}

export async function saveManagedMcpServers(
  dataDir: string,
  servers: readonly unknown[],
  options: { readonly recordHistory?: boolean } = {},
): Promise<{ readonly ok: true; readonly servers: readonly ManagedMcpServerRecord[]; readonly history?: ConnectorHistorySummary } | { readonly ok: false; readonly message: string }> {
  if (!Array.isArray(servers) || servers.length > 32) {
    return { ok: false, message: '托管服务列表必须是最多 32 项的数组' }
  }
  const validated: ManagedMcpServerRecord[] = []
  const seen = new Set<string>()
  for (const item of servers) {
    const res = validateManagedMcpServerRecord(item)
    if (!res.ok) return res
    if (seen.has(res.record.serverName)) {
      return { ok: false, message: `服务标识重复：${res.record.serverName}` }
    }
    seen.add(res.record.serverName)
    validated.push(res.record)
  }
  return withConnectorLock(dataDir, async () => {
    if (options.recordHistory !== false) {
      const snap = await pushConnectorHistorySnapshot(dataDir, 'save-servers')
      if (snap === null) return { ok: false, message: '无法写入回滚快照，已中止保存服务列表' }
    }
    const file: ConnectorServersFile = { schemaVersion: 1, servers: validated }
    const writeRes = await atomicWriteConnectorFile(dataDir, CONNECTOR_SERVERS_REL, `${JSON.stringify(file, null, 2)}\n`)
    if (!writeRes.ok) return writeRes
    const history = await loadConnectorHistorySummary(dataDir)
    return { ok: true, servers: validated, history }
  })
}

export async function saveConnectorGuardPolicy(
  dataDir: string,
  policyInput: ReadonlyGuardPolicy,
  options: { readonly requireHashes?: boolean; readonly recordHistory?: boolean } = {},
): Promise<{ readonly ok: true; readonly policy: ReadonlyGuardPolicy; readonly history?: ConnectorHistorySummary } | { readonly ok: false; readonly message: string }> {
  const generated = generateGuardPolicyJson(policyInput, { requireHashes: options.requireHashes !== false })
  if (!generated.ok) return { ok: false, message: generated.reason }
  return withConnectorLock(dataDir, async () => {
    if (options.recordHistory !== false) {
      const snap = await pushConnectorHistorySnapshot(dataDir, 'save-policy')
      if (snap === null) return { ok: false, message: '无法写入回滚快照，已中止保存权限策略' }
    }
    const writeRes = await atomicWriteConnectorFile(dataDir, GUARD_POLICY_REL, generated.json)
    if (!writeRes.ok) return writeRes
    const history = await loadConnectorHistorySummary(dataDir)
    return { ok: true, policy: generated.policy, history }
  })
}

export async function loadConnectorGuardPolicy(dataDir: string): Promise<ReadonlyGuardPolicy> {
  const readRes = await safeReadConnectorFile(dataDir, GUARD_POLICY_REL)
  if (!readRes.ok || readRes.content === null) {
    return { allowedMcpTools: [], allowedMcpResourceServers: [] }
  }
  try {
    return normalizeGuardPolicy(JSON.parse(readRes.content))
  } catch {
    return { allowedMcpTools: [], allowedMcpResourceServers: [] }
  }
}

export async function saveConnectorMappingConfig(
  dataDir: string,
  mappingInput: unknown,
  options: { readonly recordHistory?: boolean } = {},
): Promise<{ readonly ok: true; readonly mapping: ExtendedMappingConfig; readonly history?: ConnectorHistorySummary } | { readonly ok: false; readonly message: string }> {
  if (!isPlainObject(mappingInput) || hasForbiddenKeyDeep(mappingInput)) {
    return { ok: false, message: '映射配置格式无效或包含禁止键名' }
  }
  const rawCheck = parseMappingJson(JSON.stringify(mappingInput))
  if (!rawCheck.ok) return { ok: false, message: rawCheck.reason }
  const aliasesRes = mappingInput.aliases !== undefined ? validateAliases(mappingInput.aliases) : null
  if (aliasesRes && !aliasesRes.ok) return { ok: false, message: aliasesRes.message }
  const l1CapsRes = mappingInput.l1Caps !== undefined ? validateL1Caps(mappingInput.l1Caps) : null
  if (l1CapsRes && !l1CapsRes.ok) return { ok: false, message: l1CapsRes.message }
  const bindingsRes = mappingInput.bindings !== undefined ? validateDomainBindings(mappingInput.bindings) : null
  if (bindingsRes && !bindingsRes.ok) return { ok: false, message: bindingsRes.message }
  const unit = rawCheck.mapping.unit
  const normalized: ExtendedMappingConfig = {
    ...rawCheck.mapping,
    schemaVersion: 1,
    amountMultiplierToCents: unit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown',
    conflictPreference: mappingInput.conflictPreference === 'prefer-local' ? 'prefer-local' : 'prefer-newer-verified',
    ...(aliasesRes?.ok ? { aliases: aliasesRes.aliases } : {}),
    ...(l1CapsRes?.ok ? { l1Caps: l1CapsRes.l1Caps } : {}),
    ...(bindingsRes?.ok ? { bindings: bindingsRes.bindings } : {}),
  }
  const rawJson = `${JSON.stringify(normalized, null, 2)}\n`
  const checked = parseMappingJson(rawJson)
  if (!checked.ok) return { ok: false, message: checked.reason }
  return withConnectorLock(dataDir, async () => {
    if (options.recordHistory !== false) {
      const snap = await pushConnectorHistorySnapshot(dataDir, 'save-mapping')
      if (snap === null) return { ok: false, message: '无法写入回滚快照，已中止保存映射配置' }
    }
    const writeRes = await atomicWriteConnectorFile(dataDir, MAPPING_CONFIG_REL, rawJson)
    if (!writeRes.ok) return writeRes
    const history = await loadConnectorHistorySummary(dataDir)
    return { ok: true, mapping: normalized, history }
  })
}

export async function loadConnectorMappingConfig(dataDir: string): Promise<ExtendedMappingConfig | null> {
  const readRes = await safeReadConnectorFile(dataDir, MAPPING_CONFIG_REL)
  if (!readRes.ok || readRes.content === null) return null
  const parsed = parseMappingJson(readRes.content)
  if (!parsed.ok) return null
  try {
    const raw: unknown = JSON.parse(readRes.content)
    if (!isPlainObject(raw) || hasForbiddenKeyDeep(raw)) return parsed.mapping
    const aliasesRes = raw.aliases !== undefined ? validateAliases(raw.aliases) : null
    const l1CapsRes = raw.l1Caps !== undefined ? validateL1Caps(raw.l1Caps) : null
    const bindingsRes = raw.bindings !== undefined ? validateDomainBindings(raw.bindings) : null
    return {
      ...parsed.mapping,
      ...(raw.conflictPreference === 'prefer-local' || raw.conflictPreference === 'prefer-newer-verified'
        ? { conflictPreference: raw.conflictPreference }
        : {}),
      ...(aliasesRes?.ok ? { aliases: aliasesRes.aliases } : {}),
      ...(l1CapsRes?.ok ? { l1Caps: l1CapsRes.l1Caps } : {}),
      ...(bindingsRes?.ok ? { bindings: bindingsRes.bindings } : {}),
    }
  } catch {
    return parsed.mapping
  }
}

export async function restoreLatestConnectorHistoryLocked(
  dataDir: string,
): Promise<{ readonly ok: true; readonly message: string; readonly history: ConnectorHistorySummary } | { readonly ok: false; readonly code: string; readonly message: string }> {
  const files = await listHistoryFiles(dataDir)
  if (files.length === 0) {
    return { ok: false, code: 'NO_HISTORY', message: '没有可撤销的连接器历史记录' }
  }
  const latestName = files[files.length - 1]!
  const latestRel = posix.join(CONNECTOR_HISTORY_DIR, latestName)
  const readRes = await safeReadConnectorFile(dataDir, latestRel, MAX_HISTORY_SNAPSHOT_BYTES)
  if (!readRes.ok || readRes.content === null) {
    return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照不可读取，未执行撤销' }
  }
  let snapFiles: Record<string, string | null>
  let snapL1Files: Record<string, string> = createNullProtoDict<string>()
  try {
    const parsed: unknown = JSON.parse(readRes.content)
    if (!isPlainObject(parsed) || hasForbiddenKeyDeep(parsed) || parsed.schemaVersion !== 1 || !isPlainObject(parsed.files)) {
      return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照结构损坏，未执行撤销' }
    }
    snapFiles = createNullProtoDict<string | null>()
    for (const [k, v] of Object.entries(parsed.files)) {
      snapFiles[k] = typeof v === 'string' ? v : null
    }
    if (isPlainObject(parsed.l1Files)) {
      for (const [k, v] of Object.entries(parsed.l1Files)) {
        if (typeof v === 'string') snapL1Files[k] = v
      }
    }
  } catch {
    return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照 JSON 损坏，未执行撤销' }
  }

  for (const rel of FIXED_TRACKED_FILES) {
    const prevContent = Object.hasOwn(snapFiles, rel) ? snapFiles[rel] : null
    if (prevContent === null || prevContent === undefined) {
      const delRes = await safeDeleteConnectorFile(dataDir, rel)
      if (!delRes.ok) return { ok: false, code: 'RESTORE_FAILED', message: delRes.message }
    } else if (typeof prevContent === 'string') {
      const wRes = await atomicWriteConnectorFile(dataDir, rel, prevContent, MAX_REMOTE_CACHE_FILE_BYTES)
      if (!wRes.ok) return { ok: false, code: 'RESTORE_FAILED', message: wRes.message }
    }
  }

  const currentL1 = await listSafeL1RelFiles(dataDir)
  for (const curRel of currentL1) {
    if (!Object.hasOwn(snapL1Files, curRel)) {
      const delRes = await safeDeleteConnectorFile(dataDir, curRel)
      if (!delRes.ok) return { ok: false, code: 'RESTORE_L1_FAILED', message: delRes.message }
    }
  }
  for (const [rel, body] of Object.entries(snapL1Files)) {
    if (!rel.startsWith(`${REMOTE_CACHE_L1_DIR}/`) || typeof body !== 'string') continue
    const wRes = await atomicWriteConnectorFile(dataDir, rel, body, MAX_REMOTE_CACHE_FILE_BYTES)
    if (!wRes.ok) return { ok: false, code: 'RESTORE_L1_FAILED', message: wRes.message }
  }

  const histCheck = await assertSafeConnectorChain(dataDir, latestRel)
  if (histCheck.ok) {
    const realSnap = await realpathInside(histCheck.realRoot, histCheck.absPath)
    await rm(realSnap, { force: true })
  }
  const history = await loadConnectorHistorySummary(dataDir)
  return {
    ok: true,
    message: '已一键撤销上次接入变更并恢复上一版配置与缓存',
    history,
  }
}

export async function undoConnectorTransaction(
  dataDir: string,
): Promise<{ readonly ok: true; readonly message: string; readonly history: ConnectorHistorySummary } | { readonly ok: false; readonly code: string; readonly message: string }> {
  return withConnectorLock(dataDir, () => restoreLatestConnectorHistoryLocked(dataDir))
}
