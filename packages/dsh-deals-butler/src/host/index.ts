import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { confineToDirectory, statDirectoryIfExists } from '../engine/safe-path.ts'
import { redactErrorText } from '../engine/schema-boundary.ts'
import { loadHybridIntakeConfig } from '../engine/ledger/context.ts'
import { computeLedgerSignature } from '../engine/ledger/workspace.ts'
import { normalizeGuardPolicy } from '../engine/guard-policy.ts'
import { normalizeAsOf, parseIsoDate, parseQuarter } from '../engine/dates.ts'
import { resolveDefaultDataDir, resolveExpectedWorkspaceDir } from '../engine/data-dir.ts'
import { buildHomeSnapshot, findEvidenceById } from '../engine/home.ts'
import { readOriginalEvidence } from '../engine/evidence-view.ts'
import { findSessionEvidence } from '../engine/session-evidence.ts'
import { buildEntryBootstrapHtml, shouldBootstrapSameOriginEntry } from './entry-bootstrap.ts'
import {
  INITIAL_DEALS_MATTER,
  dealsMatterStateSchema,
  dealsMatterViewSchema,
  foldDealsMatterEvent,
} from '../engine/session-matter-core.ts'
import { createArchetypeRegistry, type DealsArchetypeRegistry } from '../engine/archetype-registry.ts'
import {
  DEALS_ACTION_CARD_ACTION,
  DEALS_ACTION_CARD_VERBS,
  dealsActionCardDetailsSchema,
  verbMatchesCardKind,
  type DealsActionCardDetails,
} from '../engine/action-card-contract.ts'
import {
  INITIAL_DEALS_CANVAS,
  dealsCanvasStateSchema,
  dealsCanvasViewSchema,
  foldDealsCanvasEvent,
} from '../engine/deal-canvas-core.ts'
import {
  INITIAL_DEALS_AUDIT,
  dealsAuditStateSchema,
  dealsAuditViewSchema,
  foldDealsAuditEvent,
} from '../engine/workflow-audit-core.ts'
import { buildArchetypeProjection } from '../engine/policy/loader.ts'
import { mutateCompanyOverlay } from '../engine/policy/store.ts'
import { createDealsConnectorRuntime, type ConnectorRuntimeHostCtx } from './connector-runtime.ts'
import { registerConnectorRoutes } from './connector-routes.ts'

const HOME_PATH = '/deals-butler/snapshot'
const EVIDENCE_PATH = '/deals-butler/evidence'
const OVERRIDE_SAVE_PATH = '/deals-butler/archetype-override'
const OVERRIDE_RESET_PATH = '/deals-butler/archetype-override/reset'
const OVERRIDE_INTENT_HEADER = 'x-deals-butler-intent'
// HTTP request body cap stays 64 KiB even though Layer-1 override files allow up to 5 MiB.
const MAX_OVERRIDE_REQUEST_BYTES = 65_536
const EXPECTED_SAVE_INTENT = 'save-archetype-override'
const EXPECTED_RESET_INTENT = 'reset-archetype-override'

export const name = 'deals-butler'
export const inject = ['webServer']

export interface HostPluginConfig {
  readonly dataDir?: string
  readonly demo?: boolean
  readonly standaloneShell?: boolean
  readonly readonlyGuardPolicy?: unknown
}

interface HostPeerLike {
  readonly principal?: { readonly kind?: string }
}

type HostWebRoute =
  | {
    readonly kind: 'exact'
    readonly path: string
    readonly auth: 'required'
    readonly resource: (request: Request, peer: HostPeerLike | undefined) => Promise<Response>
  }
  | {
    readonly kind: 'exact'
    readonly path: string
    readonly auth: 'required'
    readonly handler: (req: IncomingMessage, res: ServerResponse, peer: HostPeerLike | undefined) => Promise<void>
  }

interface ProjectionRegistrationDef<S = unknown, E = unknown, V = unknown> {
  readonly key: 'dealsMatter' | 'dealsCanvas' | 'dealsAudit'
  readonly stateVersion: number
  readonly stateSchema: unknown
  readonly init: () => S
  readonly apply: (state: S, event: E) => S
  readonly wire: {
    readonly viewSchema: unknown
    readonly view: (state: S) => V
    readonly summary: boolean
  }
}

interface HostLoggerLike {
  warn?: (message: string) => void
}

interface ProjectionHandleLike {
  dispose?: () => unknown
}

interface ProjectionServiceLike {
  register?<S, E, V>(definition: ProjectionRegistrationDef<S, E, V>): unknown
}

interface ActionCardDecisionLike {
  readonly cardId: string
  readonly action: string
  readonly phase: string
  readonly data?: Readonly<Record<string, unknown>>
}

interface ActionCardProposalLike<Details> {
  readonly cardId: string
  readonly turn: number
  readonly action: string
  readonly title: string
  readonly brief: string
  readonly details: Details
}

interface ActionCardServiceLike {
  register<Details>(kind: {
    readonly action: string
    readonly details: { readonly safeParse: (raw: unknown) => { readonly success: true; readonly data: Details } | { readonly success: false } }
    readonly verbs: Readonly<Record<string, { readonly global?: true; readonly writes?: true }>>
    readonly openPhases?: readonly string[]
    readonly statusGuidance?: string
    readonly statusFields?: readonly string[]
    readonly act: (
      agent: { readonly session: unknown },
      proposal: ActionCardProposalLike<Details>,
      verb: string,
      payload?: Readonly<Record<string, unknown>>,
    ) => Promise<{ readonly status: 'accepted' | 'settled' | 'refused' | 'unconfirmed'; readonly reason?: string; readonly decision?: ActionCardDecisionLike }>
  }): () => void
  record(agent: { readonly session: unknown }, decision: ActionCardDecisionLike): void
  view(session: unknown): { readonly decisions: Readonly<Record<string, ActionCardDecisionLike>> }
}

interface HostContextLike {
  readonly logger?: HostLoggerLike
  readonly webServer: {
    register: (route: HostWebRoute) => () => void
  }
  readonly sessionProjections?: ProjectionServiceLike
  readonly actionCards?: ActionCardServiceLike
  readonly provide?: (serviceName: string, value: unknown) => unknown
  readonly reflect?: {
    readonly provide?: (serviceName: string, value: unknown) => () => void
  }
  readonly get?: (serviceName: string) => unknown
  on?: (
    event: string,
    listener: (...args: never[]) => unknown,
    options?: { readonly prepend?: boolean; readonly global?: boolean },
  ) => unknown
  effect?: (fn: () => unknown, label?: string) => unknown
  inject?: (services: string[], callback: (ctx: HostContextLike) => unknown) => unknown
}

interface SourceEntryLike {
  readonly kind?: string
  readonly file?: unknown
  readonly origin?: string
}

interface SkippedEntryLike {
  readonly file?: unknown
  readonly reason?: unknown
}

interface SnapshotSectionLike {
  readonly sources?: {
    readonly read?: readonly SourceEntryLike[]
    readonly skipped?: readonly SkippedEntryLike[]
  }
}

/**
 * Resolve the one data folder the owner-only home panel reads. Delegates to
 * `resolveDefaultDataDir` so Host and Tools share a single source of truth.
 */
export function resolveDataDir(config?: HostPluginConfig) {
  return resolveDefaultDataDir(config)
}

/**
 * Demo is a fact supplied by the owner's config or the process environment,
 * never inferred from the data path. The harness start command sets
 * DEALS_DEMO=1 only when it defaults DEALS_DATA_DIR to the repository demo.
 */
export function resolveDemo(config?: HostPluginConfig) {
  if (typeof config?.demo === 'boolean') return config.demo
  const env = typeof process.env.DEALS_DEMO === 'string' ? process.env.DEALS_DEMO.trim().toLowerCase() : ''
  return ['1', 'true', 'yes', 'on'].includes(env)
}

/**
 * Determine whether this Host runs inside the dedicated standalone 生意管家
 * shell or inside a shared DSH profile. Never inferred from dataDir.
 */
export function resolveShellMode(config?: HostPluginConfig): 'standalone' | 'shared' {
  if (typeof config?.standaloneShell === 'boolean') {
    return config.standaloneShell ? 'standalone' : 'shared'
  }
  const env = typeof process.env.DEALS_STANDALONE_SHELL === 'string'
    ? process.env.DEALS_STANDALONE_SHELL.trim().toLowerCase()
    : ''
  return ['1', 'true', 'yes', 'on'].includes(env) ? 'standalone' : 'shared'
}

/** RFC 9110: ambiguous duplicate query parameters are rejected, never first-value-wins. */
function duplicateQueryParam(url: URL): string | null {
  for (const key of new Set(url.searchParams.keys())) {
    if (url.searchParams.getAll(key).length > 1) return key
  }
  return null
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function sendNodeJson(res: ServerResponse, payload: unknown, status = 200, extraHeaders?: Record<string, string>): void {
  const body = JSON.stringify(payload)
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...(extraHeaders ?? {}),
  }
  if (status === 413) headers.connection = 'close'
  res.writeHead(status, headers)
  res.end(body)
}

function normalizeAuthority(authority: string, protocol: string): string | null {
  const trimmed = authority.trim()
  if (trimmed === '' || /[@/\\?#\s]/.test(trimmed)) return null
  try {
    const parsed = new URL(`${protocol}//${trimmed}`)
    if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      return null
    }
    return parsed.host.toLowerCase()
  } catch {
    return null
  }
}

function checkSameOriginPost(req: IncomingMessage, expectedIntent: string): { readonly ok: true } | { readonly ok: false; readonly status: number; readonly code: string; readonly message: string; readonly allow?: string } {
  if (req.method !== 'POST') {
    return { ok: false, status: 405, code: 'METHOD_NOT_ALLOWED', message: '仅支持 POST 请求。', allow: 'POST' }
  }
  const intentRaw = req.headers[OVERRIDE_INTENT_HEADER]
  const intent = Array.isArray(intentRaw) ? intentRaw[0] : intentRaw
  if (intent !== expectedIntent) {
    return { ok: false, status: 403, code: 'CSRF_INTENT_MISMATCH', message: '缺少受信任的操作意图标识。' }
  }
  const secFetchRaw = req.headers['sec-fetch-site']
  const secFetch = (Array.isArray(secFetchRaw) ? secFetchRaw[0] : secFetchRaw)?.toLowerCase()
  if (secFetch && secFetch !== 'same-origin' && secFetch !== 'none') {
    return { ok: false, status: 403, code: 'CROSS_SITE_REJECTED', message: '拒绝跨站配置写入请求。' }
  }
  const originRaw = req.headers.origin
  const origin = Array.isArray(originRaw) ? originRaw[0] : originRaw
  const hostRaw = req.headers.host
  const host = Array.isArray(hostRaw) ? hostRaw[0] : hostRaw
  if (!origin) {
    return { ok: false, status: 403, code: 'ORIGIN_REQUIRED', message: '缺少同源请求标识，已拒绝配置写入。' }
  }
  try {
    const originUrl = new URL(origin)
    if (
      (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:')
      || originUrl.username
      || originUrl.password
      || originUrl.pathname !== '/'
      || originUrl.search
      || originUrl.hash
    ) {
      return { ok: false, status: 403, code: 'ORIGIN_INVALID', message: '请求来源头格式非法。' }
    }
    // DSH supports TLS-terminated reverse proxies (backend stays http), so same-authority comparison
    // intentionally matches normalized host (lowercased, default :80/:443 stripped) — not the scheme.
    const normalizedHost = host ? normalizeAuthority(host, originUrl.protocol) : null
    if (!normalizedHost || originUrl.host.toLowerCase() !== normalizedHost) {
      return { ok: false, status: 403, code: 'ORIGIN_MISMATCH', message: '请求来源与当前服务不一致。' }
    }
  } catch {
    return { ok: false, status: 403, code: 'ORIGIN_INVALID', message: '请求来源头格式非法。' }
  }
  const ctRaw = req.headers['content-type']
  const ct = (Array.isArray(ctRaw) ? ctRaw[0] : ctRaw)?.toLowerCase() ?? ''
  if (ct.split(';')[0]?.trim() !== 'application/json') {
    return { ok: false, status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: '仅接受 application/json 请求体。' }
  }
  return { ok: true }
}

async function readBoundedJsonBody(req: IncomingMessage, maxBytes: number): Promise<{ readonly ok: true; readonly data: unknown } | { readonly ok: false; readonly status: number; readonly code: string; readonly message: string }> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) {
      if (typeof req.resume === 'function') req.resume()
      return { ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE', message: '配置请求体超过 64 KiB 安全上限。' }
    }
    chunks.push(buf)
  }
  try {
    const text = Buffer.concat(chunks).toString('utf8')
    return { ok: true, data: JSON.parse(text) }
  } catch {
    return { ok: false, status: 400, code: 'INVALID_JSON', message: '请求体不是合法 JSON。' }
  }
}

function buildWorkspaceBinding(dataDir: string, config: HostPluginConfig) {
  const envDataDir = typeof process.env.DEALS_DATA_DIR === 'string' && process.env.DEALS_DATA_DIR.trim() !== ''
  const configDataDir = typeof config?.dataDir === 'string' && config.dataDir.trim() !== ''
  const { expectedWorkspaceDir, autoCreateAllowed } = resolveExpectedWorkspaceDir(dataDir)
  return {
    dataDir,
    sharedViaEnv: envDataDir || configDataDir,
    expectedWorkspaceDir,
    autoCreateAllowed,
  }
}

function computeHostLedgerSignature(
  dataDir: string,
  asOf: string,
  quarter: string | undefined,
  archetypeRegistry: DealsArchetypeRegistry,
): string {
  return computeLedgerSignature(dataDir, {
    asOf,
    ...(quarter === undefined ? {} : { quarter }),
    registryDigest: archetypeRegistry.getSignatureDigest(),
  })
}

function parseOptionalOverrideAsOf(
  rawUrl: string,
  body: unknown,
): { readonly ok: true; readonly asOf: string; readonly actionBody: unknown } | { readonly ok: false; readonly code: 'INVALID_URL' | 'INVALID_AS_OF'; readonly message: string } {
  let reqUrl: URL
  try {
    reqUrl = new URL(rawUrl, 'http://localhost')
  } catch {
    return { ok: false, code: 'INVALID_URL', message: '请求 URL 格式非法。' }
  }
  const queryValues = reqUrl.searchParams.getAll('asOf')
  if (queryValues.length > 1) {
    return { ok: false, code: 'INVALID_AS_OF', message: '查询参数包含多个 asOf 值。' }
  }
  let queryAsOf: string | undefined
  if (queryValues.length === 1) {
    const raw = queryValues[0]
    if (parseIsoDate(raw) === null) {
      return { ok: false, code: 'INVALID_AS_OF', message: 'asOf 必须是有效的 YYYY-MM-DD 日期。' }
    }
    queryAsOf = raw.trim()
  }

  let bodyAsOf: string | undefined
  let actionBody: unknown = body
  if (body !== null && typeof body === 'object' && !Array.isArray(body) && Object.hasOwn(body, 'asOf')) {
    const record = body as Record<string, unknown>
    const raw = record.asOf
    if (typeof raw !== 'string' || parseIsoDate(raw) === null) {
      return { ok: false, code: 'INVALID_AS_OF', message: 'asOf 必须是有效的 YYYY-MM-DD 日期。' }
    }
    bodyAsOf = raw.trim()
    const { asOf: _strippedAsOf, ...rest } = record
    actionBody = rest
  }

  if (queryAsOf !== undefined && bodyAsOf !== undefined && queryAsOf !== bodyAsOf) {
    return { ok: false, code: 'INVALID_AS_OF', message: '查询参数与请求体中的 asOf 不一致。' }
  }

  return {
    ok: true,
    asOf: normalizeAsOf(queryAsOf ?? bodyAsOf),
    actionBody,
  }
}

function reportProjectionFailure(ctx: HostContextLike | undefined, key: string, phase: 'registration' | 'disposal', error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error)
  const message = `deals-butler: ${key} projection ${phase} failed: ${detail}`
  if (typeof ctx?.logger?.warn === 'function') {
    ctx.logger.warn(message)
    return
  }
  if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(message)
}

function reportHostWarning(ctx: HostContextLike | undefined, message: string): void {
  if (typeof ctx?.logger?.warn === 'function') {
    ctx.logger.warn(message)
    return
  }
  if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(message)
}

/**
 * Host half: one owner-only, read-only full-snapshot resource for the home
 * panel. It does not accept a path from the request and never writes data.
 */
export function apply(ctx: HostContextLike, config: HostPluginConfig = {}) {
  const registerEffect = (fn: () => unknown, label: string) => {
    if (typeof ctx.effect === 'function') {
      ctx.effect(fn, label)
      return
    }
    fn()
  }
  const archetypeRegistry = createArchetypeRegistry({
    onWarn: (message) => reportHostWarning(ctx, `deals-butler: ${message}`),
  })
  if (typeof ctx.provide === 'function') {
    ctx.provide('dealsArchetypes', archetypeRegistry)
  } else if (typeof ctx.reflect?.provide === 'function') {
    registerEffect(() => ctx.reflect!.provide!('dealsArchetypes', archetypeRegistry), 'deals-butler: dealsArchetypes service')
  }
  const connectorRuntime = createDealsConnectorRuntime(
    ctx as ConnectorRuntimeHostCtx,
    () => resolveDataDir(config),
  )
  if (typeof ctx.provide === 'function') {
    ctx.provide('dealsConnectorRuntime', connectorRuntime)
  } else if (typeof ctx.reflect?.provide === 'function') {
    registerEffect(() => ctx.reflect!.provide!('dealsConnectorRuntime', connectorRuntime), 'deals-butler: dealsConnectorRuntime service')
  }
  if (typeof ctx.on === 'function') {
    // The launch URL is handed out in chat as well as opened directly. A
    // cross-site click would be refused by DSH's Host/Origin fence after the
    // token exchange's 303; answer that one request shape with a same-origin
    // refresh so the normal token flow runs with same-origin browser markers.
    // This listener runs before the token plugin's `webserver/request` hook.
    ctx.on('webserver/request', (async (request: IncomingMessage, response: ServerResponse, next: () => Promise<void>) => {
      if (!shouldBootstrapSameOriginEntry(request)) {
        await next()
        return
      }
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
      })
      response.end(buildEntryBootstrapHtml(new URL(request.url ?? '/', 'http://dsh.invalid')))
    }) as (...args: never[]) => unknown, { prepend: true })
  }

  registerEffect(() => ctx.webServer.register({
    kind: 'exact',
    path: HOME_PATH,
    auth: 'required',
    resource: async (request: Request, peer: HostPeerLike | undefined) => {
      if (peer?.principal?.kind !== 'owner') {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以读取这份快照。' }, 403)
      }
      const url = new URL(request.url)
      const dupParam = duplicateQueryParam(url)
      if (dupParam !== null) {
        return jsonResponse({ ok: false, code: 'DUPLICATE_QUERY_PARAM', message: `重复查询参数：${dupParam}` }, 400)
      }
      const asOfParam = url.searchParams.get('asOf') ?? undefined
      const quarterParam = url.searchParams.get('quarter') ?? undefined
      if (asOfParam !== undefined && parseIsoDate(asOfParam) === null) {
        return jsonResponse({ ok: false, code: 'INVALID_AS_OF', message: 'asOf 必须是有效的 YYYY-MM-DD 日期。' }, 400)
      }
      if (quarterParam !== undefined) {
        try {
          parseQuarter(quarterParam)
        } catch (error) {
          return jsonResponse({ ok: false, code: 'INVALID_QUARTER', message: error instanceof Error ? error.message : String(error) }, 400)
        }
      }

      const dataDir = resolveDataDir(config)
      const shellMode = resolveShellMode(config)
      const dirInfo = await statDirectoryIfExists(dataDir)
      if (!dirInfo.exists) {
        return jsonResponse({
          ok: false,
          code: 'DATA_DIR_NOT_FOUND',
          dataDir,
          shellMode,
          message: '没有找到数据目录；把「生意管家」文件夹放到工作区，或在插件配置里设置 dataDir。',
        })
      }
      if (!dirInfo.isDirectory) {
        return jsonResponse({
          ok: false,
          code: 'DATA_DIR_NOT_DIRECTORY',
          dataDir,
          shellMode,
          message: '插件配置的数据目录不是文件夹。',
        })
      }
      const workspaceBinding = buildWorkspaceBinding(dataDir, config)
      try {
        const asOf = normalizeAsOf(asOfParam)
        const payload = await buildHomeSnapshot(dataDir, {
          asOf,
          demo: resolveDemo(config),
          archetypeRegistry,
          ...(quarterParam === undefined ? {} : { quarter: quarterParam }),
        })
        const sections: readonly SnapshotSectionLike[] = [payload.overview, payload.health, payload.quotes]
        const hasReadableData = (payload.dealBoard?.l1ContractSourcesRead ?? 0) > 0
          || sections.some((section) =>
            (section?.sources?.read ?? []).some((source) =>
              (source.kind === 'table' && !String(source.file ?? '').startsWith('财务/应收对账.'))
              || (source.kind === 'document' && (source.origin === 'l1' || source.origin === 'remote-l1'))))
        if (!hasReadableData) {
          const skippedEntries = sections
            .flatMap((section) => (Array.isArray(section?.sources?.skipped) ? section.sources.skipped : []))
            .filter((item): item is { file?: unknown; reason: string } =>
              Boolean(item) && typeof item.reason === 'string'
              && !String(item.file ?? '').startsWith('财务/应收对账.'))
          const uniqueSkipped = [...new Map(skippedEntries.map((item) => [`${String(item.file ?? '')}\u0000${item.reason}`, item])).values()]
          const reasonText = uniqueSkipped.slice(0, 4)
            .map((item) => `${String(item.file ?? '')}（${item.reason}）`).join('；')
          return jsonResponse({
            ok: false,
            code: 'DATA_EMPTY',
            dataDir,
            shellMode,
            workspaceBinding,
            message: '没有找到可读的生意数据；把包含 销售/ 表格的「生意管家」文件夹放到数据目录，或检查配置的数据目录。'
              + (reasonText === '' ? '' : `读取失败原因：${reasonText}`),
            skipped: uniqueSkipped,
          })
        }
        const ledgerSignature = computeHostLedgerSignature(dataDir, payload.asOf, payload.quarter, archetypeRegistry)
        let hasMapping = false
        let mappingUnit: 'wan' | 'yuan' | null = null
        const hybridWarnings: string[] = []
        try {
          const hybrid = await loadHybridIntakeConfig(dataDir)
          if (hybrid.mapping !== null) { hasMapping = true; mappingUnit = hybrid.mapping.unit }
          if (hybrid.skipped) {
            const msg = `${hybrid.skipped.file}: ${redactErrorText(hybrid.skipped.reason)}`
            hybridWarnings.push(msg)
            reportHostWarning(ctx, `deals-butler: hybrid intake config skipped — ${msg}`)
          }
        } catch (error) {
          const msg = `数据源映射.json: ${redactErrorText(error instanceof Error ? error.message : String(error))}`
          hybridWarnings.push(msg)
          reportHostWarning(ctx, `deals-butler: hybrid intake config failed — ${msg}`)
        }
        let allowlistedMcpCount = 0
        let hasGuardPolicy = false
        try {
          const polFile = await confineToDirectory(dataDir, 'readonly-guard-policy.json')
          const polInfo = await stat(polFile)
          if (polInfo.isFile() && polInfo.size <= 512 * 1024) {
            const rawPol = JSON.parse(await readFile(polFile, 'utf8'))
            if (rawPol && typeof rawPol === 'object' && !Array.isArray(rawPol)) {
              const pol = normalizeGuardPolicy(rawPol)
              hasGuardPolicy = true
              allowlistedMcpCount = pol.allowedMcpTools?.length ?? 0
            } else {
              const msg = 'readonly-guard-policy.json: 顶层必须是 JSON 对象'
              hybridWarnings.push(msg)
              reportHostWarning(ctx, `deals-butler: ${msg}`)
            }
          }
        } catch (error) {
          const code = error && typeof error === 'object' ? (error as NodeJS.ErrnoException).code : undefined
          if (code !== 'ENOENT') {
            const msg = `readonly-guard-policy.json: ${redactErrorText(error instanceof Error ? error.message : String(error))}`
            hybridWarnings.push(msg)
            reportHostWarning(ctx, `deals-butler: guard policy load failed — ${msg}`)
          }
        }
        const hybridSources = {
          configured: hasMapping || hasGuardPolicy,
          hasMapping,
          mappingUnit,
          hasGuardPolicy,
          allowlistedMcpCount,
          ...(hybridWarnings.length > 0 ? { warnings: hybridWarnings } : {}),
        }
        return jsonResponse({ ok: true, shellMode, ledgerSignature, workspaceBinding, hybridSources, ...payload })
      } catch (error) {
        return jsonResponse({
          ok: false,
          code: 'SNAPSHOT_FAILED',
          message: redactErrorText(error instanceof Error ? error.message : String(error)),
        }, 500)
      }
    },
  }), `deals-butler: GET ${HOME_PATH}`)

  registerEffect(() => ctx.webServer.register({
    kind: 'exact',
    path: EVIDENCE_PATH,
    auth: 'required',
    resource: async (request: Request, peer: HostPeerLike | undefined) => {
      if (peer?.principal?.kind !== 'owner') {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以读取这份证据。' }, 403)
      }
      const url = new URL(request.url)
      const dupParam = duplicateQueryParam(url)
      if (dupParam !== null) {
        return jsonResponse({ ok: false, code: 'DUPLICATE_QUERY_PARAM', message: `重复查询参数：${dupParam}` }, 400)
      }
      const id = url.searchParams.get('id') ?? ''
      if (!/^ev_[0-9a-f]{20}$/.test(id)) {
        return jsonResponse({ ok: false, code: 'INVALID_EVIDENCE_ID', message: '证据 ID 无效。' }, 400)
      }
      const asOfParam = url.searchParams.get('asOf') ?? undefined
      const quarterParam = url.searchParams.get('quarter') ?? undefined
      if (asOfParam !== undefined && parseIsoDate(asOfParam) === null) {
        return jsonResponse({ ok: false, code: 'INVALID_AS_OF', message: 'asOf 必须是有效的 YYYY-MM-DD 日期。' }, 400)
      }
      if (quarterParam !== undefined) {
        try {
          parseQuarter(quarterParam)
        } catch (error) {
          return jsonResponse({ ok: false, code: 'INVALID_QUARTER', message: error instanceof Error ? error.message : String(error) }, 400)
        }
      }

      const dataDir = resolveDataDir(config)
      const dirInfo = await statDirectoryIfExists(dataDir)
      if (!dirInfo.exists) {
        return jsonResponse({ ok: false, code: 'DATA_DIR_NOT_FOUND', dataDir, message: '没有找到数据目录，无法读取证据原文。' }, 404)
      }
      if (!dirInfo.isDirectory) {
        return jsonResponse({ ok: false, code: 'DATA_DIR_NOT_DIRECTORY', dataDir, message: '插件配置的数据目录不是文件夹。' }, 404)
      }
      const isSessionScope = url.searchParams.get('scope') === 'session'
      if (isSessionScope) {
        // O(1) RAM lookup first so unrelated CSV corruption never 500s a session-scoped evidence view.
        const fastSessionEvidence = findSessionEvidence(dataDir, id)
        if (fastSessionEvidence !== null) {
          const fastResult = await readOriginalEvidence(dataDir, { ...fastSessionEvidence })
          if (!fastResult.ok) {
            return jsonResponse({ ...fastResult, evidenceId: id }, fastResult.code === 'EVIDENCE_KIND_UNSUPPORTED' ? 422 : 404)
          }
          return jsonResponse({ ...fastResult, evidenceId: id })
        }
      }
      let snapshot
      try {
        snapshot = await buildHomeSnapshot(dataDir, {
          asOf: normalizeAsOf(asOfParam),
          demo: resolveDemo(config),
          archetypeRegistry,
          ...(quarterParam === undefined ? {} : { quarter: quarterParam }),
        })
      } catch (error) {
        return jsonResponse({
          ok: false,
          code: 'SNAPSHOT_FAILED',
          message: redactErrorText(error instanceof Error ? error.message : String(error)),
        }, 500)
      }
      const snapshotEvidence = findEvidenceById(snapshot, id)
      const sessionEvidence = findSessionEvidence(dataDir, id)
      // Session-scoped requests prefer sessionEvidence so an analyze verified:false
      // claim is never laundered into verified:true + highlight (BUG-201).
      // Home-snapshot requests (no scope=session) prefer snapshotEvidence so a
      // session's clipped/unverified excerpt never poisons verified snapshot proof (BUG-265).
      const evidence = isSessionScope
        ? (sessionEvidence ?? snapshotEvidence)
        : (snapshotEvidence ?? sessionEvidence)
      if (evidence === null) {
        if (isSessionScope) {
          return jsonResponse({ ok: false, code: 'SESSION_EVIDENCE_EXPIRED', message: '这条会话级证据已随服务重启失效，请重新运行研判后再打开原文。' }, 404)
        }
        return jsonResponse({ ok: false, code: 'EVIDENCE_NOT_FOUND', message: '当前快照里没有这条证据；数据可能已变化（或会话级证据已随服务重启失效），请重新读取后再试。' }, 404)
      }
      const result = await readOriginalEvidence(dataDir, { ...evidence })
      if (!result.ok) {
        return jsonResponse({ ...result, evidenceId: id }, result.code === 'EVIDENCE_KIND_UNSUPPORTED' ? 422 : 404)
      }
      return jsonResponse({ ...result, evidenceId: id })
    },
  }), `deals-butler: GET ${EVIDENCE_PATH}`)

  const registerOverrideRoute = (
    path: string,
    expectedIntent: string,
    action: (dataDir: string, body: unknown) => Promise<{ readonly ok: boolean; readonly code?: string; readonly message: string; readonly archetypeId?: string; readonly savedFiles?: readonly string[]; readonly history?: unknown }>,
  ) => {
    registerEffect(() => ctx.webServer.register({
      kind: 'exact',
      path,
      auth: 'required',
      handler: async (req: IncomingMessage, res: ServerResponse, peer: HostPeerLike | undefined) => {
        if (peer?.principal?.kind !== 'owner') {
          sendNodeJson(res, { ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以修改审单规矩。' }, 403)
          return
        }
        const gate = checkSameOriginPost(req, expectedIntent)
        if (!gate.ok) {
          sendNodeJson(res, { ok: false, code: gate.code, message: gate.message }, gate.status, gate.allow ? { allow: gate.allow } : undefined)
          return
        }
        const parsedBody = await readBoundedJsonBody(req, MAX_OVERRIDE_REQUEST_BYTES)
        if (!parsedBody.ok) {
          sendNodeJson(res, { ok: false, code: parsedBody.code, message: parsedBody.message }, parsedBody.status)
          return
        }
        const asOfCheck = parseOptionalOverrideAsOf(req.url ?? path, parsedBody.data)
        if (!asOfCheck.ok) {
          sendNodeJson(res, { ok: false, code: asOfCheck.code, message: asOfCheck.message }, 400)
          return
        }
        const dataDir = resolveDataDir(config)
        const dirInfo = await statDirectoryIfExists(dataDir)
        if (!dirInfo.exists) {
          sendNodeJson(res, { ok: false, code: 'DATA_DIR_NOT_FOUND', message: '数据目录不存在，无法保存规矩。' }, 404)
          return
        }
        if (!dirInfo.isDirectory) {
          sendNodeJson(res, { ok: false, code: 'DATA_DIR_NOT_DIRECTORY', message: '数据目录不是文件夹。' }, 400)
          return
        }
        try {
          const result = await action(dataDir, asOfCheck.actionBody)
          if (!result.ok) {
            const status = result.code === 'SYMLINK_REJECTED' ? 403 : (result.code === 'NO_HISTORY' ? 404 : 400)
            sendNodeJson(res, result, status)
            return
          }
          const archetypes = await buildArchetypeProjection(dataDir, { registry: archetypeRegistry })
          const ledgerSignature = computeHostLedgerSignature(dataDir, asOfCheck.asOf, undefined, archetypeRegistry)
          sendNodeJson(res, { ...result, archetypes, ledgerSignature }, 200)
        } catch (error) {
          reportHostWarning(ctx, `deals-butler: override route ${path} failed: ${error instanceof Error ? error.message : String(error)}`)
          sendNodeJson(res, { ok: false, code: 'OVERRIDE_WRITE_FAILED', message: '保存审单规矩失败，未改动业务账本。' }, 500)
        }
      },
    }), `deals-butler: POST ${path}`)
  }

  registerOverrideRoute(
    OVERRIDE_SAVE_PATH,
    EXPECTED_SAVE_INTENT,
    (dataDir, body) => mutateCompanyOverlay(dataDir, { action: 'save', payload: body }, { registry: archetypeRegistry }),
  )
  registerOverrideRoute(
    OVERRIDE_RESET_PATH,
    EXPECTED_RESET_INTENT,
    (dataDir, body) => mutateCompanyOverlay(dataDir, { action: 'reset', payload: body }, { registry: archetypeRegistry }),
  )

  registerConnectorRoutes({
    registerEffect,
    registerRoute: (route) => ctx.webServer.register(route),
    resolveDataDir: () => resolveDataDir(config),
    computeSignature: (dataDir, asOf) => computeHostLedgerSignature(dataDir, asOf, undefined, archetypeRegistry),
    checkSameOriginPost,
    readBoundedJsonBody,
    jsonResponse,
    sendNodeJson,
    reportWarning: (message) => reportHostWarning(ctx, message),
    runtime: connectorRuntime,
  })

  if (typeof ctx.inject !== 'function') {
    reportProjectionFailure(ctx, 'sessionProjections', 'registration', new Error('ctx.inject is unavailable; dealsMatter/dealsCanvas projections were not registered'))
  } else {
    let projectionsReady = false
    const waitTimer: ReturnType<typeof setTimeout> = setTimeout(() => {
      if (projectionsReady) return
      reportProjectionFailure(ctx, 'sessionProjections', 'registration', new Error('sessionProjections service did not become available within 15000ms; dealsMatter/dealsCanvas projections were not registered'))
    }, 15_000)
    if (typeof waitTimer.unref === 'function') waitTimer.unref()
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => clearTimeout(waitTimer), 'deals-butler: sessionProjections patience')
    }
    ctx.inject(['sessionProjections'], (projCtx: HostContextLike) => {
      projectionsReady = true
      clearTimeout(waitTimer)
      const projections = projCtx?.sessionProjections
      if (!projections || typeof projections.register !== 'function') {
        reportProjectionFailure(projCtx, 'sessionProjections', 'registration', new Error('sessionProjections.register is missing; dealsMatter/dealsCanvas projections were not registered'))
        return
      }
      const registerProjection = <S, E, V>(key: 'dealsMatter' | 'dealsCanvas' | 'dealsAudit', definition: ProjectionRegistrationDef<S, E, V>) => {
        let returned: unknown
        try {
          returned = projections.register!(definition)
        } catch (error) {
          reportProjectionFailure(projCtx, key, 'registration', error)
          return
        }
        if (!returned || typeof returned !== 'object' || typeof (returned as PromiseLike<unknown>).then !== 'function') return
        const promise = returned as Promise<ProjectionHandleLike | undefined>
        if (typeof projCtx.effect === 'function') {
          projCtx.effect(() => () => {
            void promise
              .then((handle) => handle?.dispose?.())
              .catch((error: unknown) => reportProjectionFailure(projCtx, key, 'disposal', error))
          }, `deals-butler: ${key} projection`)
        }
        void promise.then(
          () => {},
          (error: unknown) => reportProjectionFailure(projCtx, key, 'registration', error),
        )
      }
      registerProjection('dealsMatter', {
        key: 'dealsMatter',
        stateVersion: 1,
        stateSchema: dealsMatterStateSchema,
        init: () => INITIAL_DEALS_MATTER,
        apply: foldDealsMatterEvent,
        wire: {
          viewSchema: dealsMatterViewSchema,
          view: (state) => state,
          summary: true,
        },
      })
      registerProjection('dealsCanvas', {
        key: 'dealsCanvas',
        stateVersion: 1,
        stateSchema: dealsCanvasStateSchema,
        init: () => INITIAL_DEALS_CANVAS,
        apply: foldDealsCanvasEvent,
        wire: {
          viewSchema: dealsCanvasViewSchema,
          view: (state) => state,
          summary: false,
        },
      })
      registerProjection('dealsAudit', {
        key: 'dealsAudit',
        stateVersion: 1,
        stateSchema: dealsAuditStateSchema,
        init: () => INITIAL_DEALS_AUDIT,
        apply: foldDealsAuditEvent,
        wire: {
          viewSchema: dealsAuditViewSchema,
          view: (state) => state,
          summary: false,
        },
      })
    })
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['actionCards'], (cardCtx: HostContextLike) => {
      const actionCards = cardCtx.actionCards
      if (!actionCards || typeof actionCards.register !== 'function') return
      const disposeCard = actionCards.register<DealsActionCardDetails>({
        action: DEALS_ACTION_CARD_ACTION,
        details: dealsActionCardDetailsSchema,
        // Read-only safe verbs: neither mutates workspace files nor auto-creates schedules.
        verbs: {
          [DEALS_ACTION_CARD_VERBS.ackChecklist]: {},
          [DEALS_ACTION_CARD_VERBS.confirmReminder]: {},
        },
        openPhases: [],
        statusGuidance: 'acknowledged means the boss noted the missing-evidence list (do not fabricate missing facts). confirmed means the boss confirmed this reminder template (still do not write business files, and do NOT call schedule_create unless the user explicitly requested creating a scheduled reminder).',
        statusFields: ['kind', 'archetypeId', 'itemCount', 'workflowId', 'scheduleLabel'],
        act: async (agent, proposal, verb) => {
          const sessionHeader = (agent.session && typeof agent.session === 'object' && 'header' in agent.session)
            ? (agent.session as { readonly header?: { readonly agentPreset?: unknown } }).header
            : undefined
          if (typeof sessionHeader?.agentPreset === 'string' && sessionHeader.agentPreset !== 'deals') {
            return { status: 'refused', reason: 'unavailable' }
          }
          if (!verbMatchesCardKind(verb, proposal.details.kind)) {
            return { status: 'refused', reason: 'unavailable' }
          }
          const view = actionCards.view(agent.session)
          const existing = view?.decisions && Object.hasOwn(view.decisions, proposal.cardId)
            ? view.decisions[proposal.cardId]
            : undefined
          if (existing !== undefined) {
            return { status: 'settled', decision: existing }
          }
          if (proposal.details.kind === 'collect-missing-evidence') {
            actionCards.record(agent, {
              cardId: proposal.cardId,
              action: DEALS_ACTION_CARD_ACTION,
              phase: 'acknowledged',
              data: {
                kind: proposal.details.kind,
                archetypeId: proposal.details.archetypeId,
                itemCount: proposal.details.missingItems.length,
              },
            })
            return { status: 'accepted' }
          }
          actionCards.record(agent, {
            cardId: proposal.cardId,
            action: DEALS_ACTION_CARD_ACTION,
            phase: 'confirmed',
            data: {
              kind: proposal.details.kind,
              archetypeId: proposal.details.archetypeId,
              workflowId: proposal.details.workflowId,
              scheduleLabel: proposal.details.scheduleLabel,
            },
          })
          return { status: 'accepted' }
        },
      })
      if (typeof cardCtx.effect === 'function' && typeof disposeCard === 'function') {
        cardCtx.effect(() => disposeCard, 'deals-butler: deals_review_action card kind')
      }
    })
  }
}

export { HOME_PATH, EVIDENCE_PATH, OVERRIDE_SAVE_PATH, OVERRIDE_RESET_PATH }
