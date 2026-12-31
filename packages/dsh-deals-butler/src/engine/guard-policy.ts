/**
 * Zero-dependency default-deny read-only tool guard policy, inherited-tool
 * restriction helper, and DSH 0.3.0-rc.4 Cordis overlay YAML generator.
 */
import { isBlockedSsrfHost, isLoopbackHost } from './remote-cache-core.ts'

/** Exact tools verified in `packages/dsh-deals-butler/presets/deals.patch.yml` (+ `read_image`). */
export const PRESET_BUILTIN_ALLOWLIST: readonly string[] = Object.freeze([
  'deals_scan',
  'deals_overview',
  'deals_health',
  'deals_quote',
  'deals_analyze_deal',
  'deals_archetypes',
  'deals_audit_workflow',
  'deals_snapshot',
  'read',
  'read_image',
  'glob',
  'grep',
  'skill',
  'schedule_create',
  'schedule_edit',
  'schedule_list',
  'schedule_view',
  'ask_user_question',
])

export const SUBAGENT_FORBIDDEN_TOOLS: readonly string[] = Object.freeze([
  'schedule_create',
  'schedule_edit',
  'deals_snapshot',
  'ask_user_question',
  'deals_audit_workflow',
])

const DELEGATED_SUBAGENT_FORBIDDEN_TOOLS: ReadonlySet<string> = new Set(SUBAGENT_FORBIDDEN_TOOLS)

export const STOCK_PRESET_IDS: readonly string[] = Object.freeze([
  'preset-standard',
  'preset-chat',
  'preset-ptc',
  'preset-minimal',
  'preset-cordis',
])

const BUILTIN_ALLOW_SET = new Set(PRESET_BUILTIN_ALLOWLIST)
const MCP_RESOURCE_TOOLS = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource'])
const WRITE_VERB_LIST = [
  'write', 'edit', 'delete', 'remove', 'drop', 'create', 'add', 'update', 'upsert', 'patch', 'send', 'post', 'put',
  'submit', 'approve', 'reject', 'close', 'cancel', 'archive', 'exec', 'execute', 'eval', 'bash', 'shell', 'run', 'modify',
  'set', 'clear', 'truncate', 'insert', 'grant', 'revoke', 'invite', 'transfer', 'pay', 'refund', 'voucher', 'reply',
  'forward', 'trigger', 'push', 'sign', 'move', 'rename', 'copy', 'upload', 'append', 'save',
  // Issue 02 Layer A: +20 side-effect write verbs
  'publish', 'dispatch', 'broadcast', 'notify', 'comment', 'assign', 'commit', 'merge',
  'purge', 'wipe', 'destroy', 'reset', 'lock', 'unlock', 'schedule', 'book', 'reserve',
  'charge', 'bill', 'invoice',
  // BUG-159: lifecycle / approval / ownership write verbs
  'mark', 'complete', 'enable', 'disable', 'accept', 'renew', 'confirm', 'claim',
  // Issue 03 audit follow-up: additional action verbs; noun compounds such as
  // "get_import_status" stay readable because import/sync are not global verbs.
  'change', 'mutate', 'alter', 'manage', 'operate', 'perform', 'process', 'handle',
  'deactivate', 'activate', 'restore', 'clone', 'duplicate',
  // External data-exfiltration verbs (share/export checked separately with benign-noun exemptions)
  'exfiltrate', 'dump',
] as const
const EXFIL_VERB_LIST = ['shares', 'share', 'sharing', 'exports', 'export', 'exporting'] as const
const EXFIL_VERB_PATTERN = /(?:^|[._\-\/:])(?:re|un|over|de|v\d+)?(?:shares?|sharing|exports?|exporting)(?:$|[._\-\/:])/i
const READ_VERB_LIST = [
  'read', 'get', 'list', 'query', 'search', 'view', 'find', 'count', 'inspect', 'check',
  'describe', 'fetch', 'lookup', 'preview', 'show', 'status', 'stat',
  'summary', 'report', 'detail', 'details', 'info', 'overview', 'balance', 'pct', 'percent', 'rate', 'total', 'amount',
] as const
const READ_VERB_PATTERN = new RegExp(`(?:^|[._\\-\\/:])(?:${READ_VERB_LIST.join('|')})(?:$|[._\\-\\/:])`, 'i')
const COMPACT_WRITE_SUFFIX_PATTERN = /^(?:file|files|dir|directory|folder|path|paths|object|objects|record|records|entry|entries|bucket|buckets|item|items|link|links|name|names|list|all|report|reports|row|rows|doc|docs|order|orders|deal|deals|user|users|owner|owners|email|emails|mail|meeting|meetings|fee|fees|member|members|role|roles|permission|permissions|task|tasks|account|accounts|note|notes|msg|message|messages|event|events|job|jobs|plan|plans|tag|tags|card|cards|issue|issues|comment|comments|key|keys|token|tokens|secret|secrets|customer|customers|contract|contracts|quote|quotes|lead|leads|invoice|invoices|project|projects|data|csv|xlsx|json|external|dump)$/
const WRITE_VERB_PATTERN = new RegExp(`(?:^|[._\\-\\/:])(?:re|un|over|de|v\\d+)?(?:${WRITE_VERB_LIST.join('|')})(?:$|[._\\-\\/:])`, 'i')
const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const MCP_TOOL_NAME_PATTERN = /^mcp__([A-Za-z0-9_-]{1,32})__([A-Za-z0-9_.-]{1,128})$/
const MCP_LOADER_TOOL_PATTERN = /^mcp__([A-Za-z0-9_-]{1,32})__load_tools$/
const CREDENTIAL_REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/i
const FORBIDDEN_DICT_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** Explicit default-deny allowlist of config-only probe tools permitted inside the isolated AI Config Concierge. */
export const AI_CONFIG_CONCIERGE_ALLOWLIST: readonly string[] = Object.freeze([
  'probe_mcp_schema',
  'validate_guard_policy',
  'draft_column_mapping',
  'generate_overlay_preview',
])
const AI_CONCIERGE_ALLOW_SET = new Set(AI_CONFIG_CONCIERGE_ALLOWLIST)

export function isAiConciergeBlockedTool(toolName: string): boolean {
  const name = String(toolName ?? '').trim()
  if (name === '') return true
  if (isWriteVerbToolName(name)) return true
  return !AI_CONCIERGE_ALLOW_SET.has(name)
}

/**
 * Pure-TS FIPS 180-4 SHA-256 hex digest (zero Node built-ins so browser client
 * and Host engine share the exact same `toolCatalogHash` owner).
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function utf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str)
  const out: number[] = []
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00)
        i += 1
      }
    }
    if (code <= 0x7f) out.push(code)
    else if (code <= 0x7ff) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    else if (code <= 0xffff) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
  }
  return new Uint8Array(out)
}

export function sha256Hex(input: string): string {
  const bytes = utf8Bytes(String(input ?? ''))
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(bytes)
  buf[bytes.length] = 0x80
  const view = new DataView(buf.buffer)
  const hiBits = Math.floor(bitLen / 0x100000000)
  const loBits = bitLen >>> 0
  view.setUint32(paddedLen - 8, hiBits, false)
  view.setUint32(paddedLen - 4, loBits, false)

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19
  const w = new Uint32Array(64)
  const ror = (v: number, n: number) => (v >>> n) | (v << (32 - n))

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false)
    for (let i = 16; i < 64; i += 1) {
      const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let a = h0; let b = h1; let c = h2; let d = h3
    let e = h4; let f = h5; let g = h6; let h = h7
    for (let i = 0; i < 64; i += 1) {
      const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      h = g; g = f; f = e; e = (d + temp1) >>> 0
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((n) => n.toString(16).padStart(8, '0')).join('')
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`
}

export function computeToolCatalogHash(def: {
  name: string
  description?: string
  parameters?: unknown
}): string {
  return sha256Hex(canonicalJson({
    name: String(def?.name ?? ''),
    description: String(def?.description ?? ''),
    parameters: def?.parameters ?? null,
  }))
}

export function evaluateMcpServerInstructions(
  serverName: string,
  instructions: string,
  maxInstructionBytes = 1,
): string | null {
  const text = String(instructions ?? '').trim()
  if (text === '') return null
  const bytes = utf8Bytes(text).length
  const cap = Number.isSafeInteger(maxInstructionBytes) && maxInstructionBytes >= 0 ? maxInstructionBytes : 1
  if (cap <= 1 ? bytes >= 1 : bytes > cap) {
    return `只读守卫：MCP 服务 ${serverName} 下发了 ${bytes} 字节的 serverInfo.instructions（超出上限 ${cap}），已拒绝以阻断指令注入。`
  }
  return null
}

export interface ReadonlyGuardPolicy {
  allowedMcpTools?: readonly string[]
  allowedMcpResourceServers?: readonly string[]
  toolCatalogHashes?: Readonly<Record<string, string>>
  requireToolCatalogHash?: boolean
  maxInstructionBytes?: number
  sessionConnectorScopes?: Readonly<Record<string, readonly string[]>>
}

// Internal, non-JSON state: malformed configured maps must not become an
// absent optional map when the hot loader and evaluator normalize twice.
const INVALID_POLICY = Symbol('invalid guard policy')
type InternalGuardPolicy = ReadonlyGuardPolicy & { [INVALID_POLICY]?: string }

export interface GuardRuntimeContext {
  sessionId?: string
  liveToolHash?: string
  requireToolCatalogHash?: boolean
  quarantinedServers?: readonly string[] | ReadonlySet<string>
  sessionAllowedServers?: readonly string[]
  sessionExcludedServers?: readonly string[] | ReadonlySet<string>
  sessionScopeFailClosed?: boolean
  isDelegatedSubagent?: boolean
  hasVerifiedRolePolicy?: boolean
  roleAllowedTools?: readonly string[]
}

export interface McpHttpOverlaySpec {
  transport: 'streamable-http'
  serverName: string
  url: string
  headerName?: string
  credentialRef?: string
}

export interface McpStdioOverlaySpec {
  transport: 'stdio'
  serverName: string
  command: string
  args?: readonly string[]
  env?: Readonly<Record<string, string>>
}

export type McpServerOverlaySpec = McpHttpOverlaySpec | McpStdioOverlaySpec
export type McpRowMode = 'manager-server' | 'mcp-client'

export function isWriteVerbToolName(name: string): boolean {
  const raw = String(name ?? '').trim()
  const mcpMatch = MCP_TOOL_NAME_PATTERN.exec(raw)
  const target = mcpMatch ? mcpMatch[2] : raw
  const split = target
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  // Check core write verbs on the original name so `delete_market_share` stays blocked.
  if (WRITE_VERB_PATTERN.test(split)) return true
  const exfilSanitizedSplit = split
    .replace(/(?:^|[._\-\/:])(?:revenue|market|wallet|deal|profit|cost)_share(?=$|[._\-\/:])/gi, '')
    .replace(/(?:^|[._\-\/:])export_control(?=$|[._\-\/:])/gi, '')
  if (EXFIL_VERB_PATTERN.test(exfilSanitizedSplit)) return true

  const compact = split.replace(/[^a-z0-9]/gi, '').toLowerCase()
  const compactStripped = compact.replace(/^(?:re|un|over|de|pre|v\d+)+/, '').replace(/^(?:batch|bulk|mass|multi|auto)+/, '')
  const candidates = compactStripped && compactStripped !== compact ? [compact, compactStripped] : [compact]
  // Concatenated read+verb names like READDELETE: also inspect the tail after a read prefix.
  for (const readPrefix of ['read', 'list', 'get', 'query', 'fetch', 'search', 'view', 'find', 'count', 'inspect', 'check', 'describe']) {
    if (compact.startsWith(readPrefix) && compact.length > readPrefix.length) candidates.push(compact.slice(readPrefix.length))
  }
  const hasCompactVerbMatch = (list: readonly string[], cands: readonly string[]): boolean => {
    for (const cand of cands) {
      for (const verb of list) {
        if (!cand.startsWith(verb)) continue
        if (cand === verb) return true
        const suffix = cand.slice(verb.length)
        if (/^\d+$/.test(suffix) || COMPACT_WRITE_SUFFIX_PATTERN.test(suffix)) return true
      }
    }
    return false
  }
  if (hasCompactVerbMatch(WRITE_VERB_LIST, candidates)) return true
  const exfilTokens = exfilSanitizedSplit
    .split(/[._\-\/:]+/)
    .map((tok) => tok.replace(/[^a-z0-9]/gi, '').toLowerCase())
    .filter(Boolean)
  const exfilCompact = exfilSanitizedSplit.replace(/[^a-z0-9]/gi, '').toLowerCase()
  const exfilCandidates = [exfilCompact, ...exfilTokens].filter(Boolean)
  if (hasCompactVerbMatch(EXFIL_VERB_LIST, exfilCandidates)) return true
  return false
}

/**
 * Positive read-only proof available from the DSH 0.3.0-rc.4 MCP bridge:
 * the bridge does not carry MCP `annotations`, so a safety boundary that only
 * subtracts known write verbs leaves every unseen synonym (`import`, `sync`,
 * `ingest`, ...) allowed. Require a recognised read verb as well as the write
 * verb gate; coordinator words (`and`/`or`/`then`) reject compound names.
 */
export function isProvablyReadOnlyToolName(name: string): boolean {
  const raw = String(name ?? '').trim()
  if (raw === '' || isWriteVerbToolName(raw)) return false
  const mcpMatch = MCP_TOOL_NAME_PATTERN.exec(raw)
  const target = mcpMatch ? mcpMatch[2] : raw
  const split = target
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  if (/(?:^|[._\-\/:])(?:and|or|then)(?:$|[._\-\/:])/i.test(split)) return false
  return READ_VERB_PATTERN.test(split)
}

export function normalizeGuardPolicy(raw: unknown): ReadonlyGuardPolicy {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { allowedMcpTools: [], allowedMcpResourceServers: [] }
  }
  const obj = raw as Record<string, unknown>
  const previousError = (raw as InternalGuardPolicy)[INVALID_POLICY]
  const invalidField = previousError ?? (['toolCatalogHashes', 'sessionConnectorScopes'] as const).find((field) => {
    if (!Object.hasOwn(obj, field)) return false
    const value = obj[field]
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return true
    const prototype = Object.getPrototypeOf(value)
    return prototype !== Object.prototype && prototype !== null
  })
  if (invalidField) {
    const invalid: InternalGuardPolicy = {
      allowedMcpTools: [],
      allowedMcpResourceServers: [],
      [INVALID_POLICY]: invalidField,
    }
    return invalid
  }
  const tools = Array.isArray(obj.allowedMcpTools)
    ? obj.allowedMcpTools.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
    : []
  const servers = Array.isArray(obj.allowedMcpResourceServers)
    ? obj.allowedMcpResourceServers.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
    : []
  const hashes: Record<string, string> = Object.create(null)
  if (obj.toolCatalogHashes && typeof obj.toolCatalogHashes === 'object' && !Array.isArray(obj.toolCatalogHashes)) {
    for (const [k, v] of Object.entries(obj.toolCatalogHashes as Record<string, unknown>)) {
      const key = k.trim()
      if (key === '') continue
      if (FORBIDDEN_DICT_KEYS.has(key)) {
        hashes[key] = 'invalid-tool-catalog-hash'
        continue
      }
      if (typeof v === 'string' && v.trim() !== '') {
        hashes[key] = v.trim().toLowerCase()
      } else {
        // A configured but malformed pin must stay configured (fail-closed):
        // the sentinel can never equal a real 64-hex live hash, so the call is denied.
        hashes[key] = 'invalid-tool-catalog-hash'
      }
    }
  }
  const scopes: Record<string, string[]> = Object.create(null)
  if (obj.sessionConnectorScopes && typeof obj.sessionConnectorScopes === 'object' && !Array.isArray(obj.sessionConnectorScopes)) {
    for (const [sid, list] of Object.entries(obj.sessionConnectorScopes as Record<string, unknown>)) {
      if (FORBIDDEN_DICT_KEYS.has(sid)) {
        // Reject prototype-polluting scope keys while keeping the map non-empty (fail-closed).
        scopes[sid] = []
        continue
      }
      if (Array.isArray(list)) {
        scopes[sid] = [...new Set(list.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim()))]
      } else {
        // A malformed scope entry stays configured with an empty allow-set (fail-closed),
        // rather than dropping the whole session isolation map.
        scopes[sid] = []
      }
    }
  }
  const maxBytes = typeof obj.maxInstructionBytes === 'number' && Number.isSafeInteger(obj.maxInstructionBytes) && obj.maxInstructionBytes >= 0
    ? obj.maxInstructionBytes
    : undefined
  const requireHash = obj.requireToolCatalogHash === true
  return {
    allowedMcpTools: [...new Set(tools)],
    allowedMcpResourceServers: [...new Set(servers)],
    ...(Object.keys(hashes).length > 0 ? { toolCatalogHashes: hashes } : {}),
    ...(requireHash ? { requireToolCatalogHash: true } : {}),
    ...(maxBytes !== undefined ? { maxInstructionBytes: maxBytes } : {}),
    ...(Object.keys(scopes).length > 0 ? { sessionConnectorScopes: scopes } : {}),
  }
}

/**
 * Compute the subset of inherited (global/parent-scope) tool names that
 * `ctx.tools.restrict({ allow })` should admit into `preset-deals`.
 *
 * `ctx.tools.restrict` only filters inherited tools (own preset registrations
 * stay exempt) and throws if any name in `allow` is not currently inherited, so
 * we intersect with `inheritedNames` and monotonically exclude write verbs.
 */
export function computeAllowedInheritedTools(
  rawPolicy: ReadonlyGuardPolicy | null | undefined,
  inheritedNames: Iterable<string>,
): string[] {
  const inheritedSet = new Set<string>()
  for (const name of inheritedNames) {
    if (typeof name === 'string' && name.trim() !== '' && name !== 'run_code') {
      inheritedSet.add(name.trim())
    }
  }
  const policy = normalizeGuardPolicy(rawPolicy)
  const admitted = new Set<string>()

  // The preset's own tools become inherited in the child Agent scope, where a
  // preset-scope restriction applies too; keep the explicitly read-only preset
  // built-ins visible there.
  for (const name of PRESET_BUILTIN_ALLOWLIST) {
    if (inheritedSet.has(name)) admitted.add(name)
  }

  if ((policy.allowedMcpResourceServers?.length ?? 0) > 0) {
    for (const resTool of MCP_RESOURCE_TOOLS) {
      if (inheritedSet.has(resTool)) admitted.add(resTool)
    }
  }

  const serversWithReadTools = new Set<string>()
  for (const toolName of policy.allowedMcpTools ?? []) {
    if (MCP_LOADER_TOOL_PATTERN.test(toolName)) continue
    const match = MCP_TOOL_NAME_PATTERN.exec(toolName)
    if (!match) continue
    if (match[2] === 'load_tools') continue
    if (!isProvablyReadOnlyToolName(toolName)) continue
    serversWithReadTools.add(match[1])
    if (inheritedSet.has(toolName)) admitted.add(toolName)
  }

  for (const server of serversWithReadTools) {
    const loaderName = `mcp__${server}__load_tools`
    if (inheritedSet.has(loaderName)) admitted.add(loaderName)
  }

  return [...admitted].sort()
}

function isServerInCollection(server: string, collection: readonly string[] | ReadonlySet<string> | undefined): boolean {
  if (!collection) return false
  if (collection instanceof Set) return collection.has(server)
  return Array.isArray(collection) && collection.includes(server)
}

function resolveSessionScopeAllowSet(policy: ReadonlyGuardPolicy, runtimeCtx?: GuardRuntimeContext): Set<string> | null {
  const scopes = policy.sessionConnectorScopes
  let policySet: Set<string> | null = null
  if (scopes && Object.keys(scopes).length > 0) {
    const sid = runtimeCtx?.sessionId
    if (sid && FORBIDDEN_DICT_KEYS.has(sid)) {
      policySet = new Set()
    } else if (sid && Object.hasOwn(scopes, sid)) {
      policySet = new Set(scopes[sid] ?? [])
    } else if (Object.hasOwn(scopes, '*')) {
      policySet = new Set(scopes['*'] ?? [])
    } else {
      policySet = new Set()
    }
  }
  const runtimeSet = runtimeCtx?.sessionAllowedServers !== undefined
    ? new Set(runtimeCtx.sessionAllowedServers)
    : null
  // Monotonic intersection: runtime scopes may narrow policy scopes, never widen them.
  if (policySet !== null && runtimeSet !== null) {
    const intersected = new Set<string>()
    for (const s of policySet) {
      if (runtimeSet.has(s)) intersected.add(s)
    }
    return intersected
  }
  return policySet ?? runtimeSet
}

function isServerBlockedBySession(
  server: string,
  sessionScopeSet: Set<string> | null,
  runtimeCtx?: GuardRuntimeContext,
): boolean {
  if (isServerInCollection(server, runtimeCtx?.sessionExcludedServers)) return true
  if (sessionScopeSet !== null && !sessionScopeSet.has(server)) return true
  return false
}

/**
 * Evaluate whether a tool invocation is allowed under the monotonic default-deny
 * read-only policy. Returns `null` when allowed, or a non-empty denial reason.
 */
export function evaluateGuardDecision(
  toolName: string,
  args: unknown,
  rawPolicy: ReadonlyGuardPolicy | null | undefined,
  runtimeCtx?: GuardRuntimeContext,
): string | null {
  const name = String(toolName ?? '').trim()
  if (name === '') return '只读守卫：拒绝空工具名。'

  // Delegated subagents get strictly scoped permissions: allow structured_output
  // ONLY when backed by a verified ChildRolePolicyStore entry (never trust bare
  // session.header.origin alone), unconditionally deny schedule/snapshot/ask_user/
  // recursion, and default-restrict unmapped subagents to read/glob/grep only.
  if (runtimeCtx?.isDelegatedSubagent === true) {
    if (DELEGATED_SUBAGENT_FORBIDDEN_TOOLS.has(name)) {
      return `只读守卫：子角色严禁调用 ${name}（防并发提问、递归或提示注入写日程/快照）。`
    }
    if (runtimeCtx.hasVerifiedRolePolicy === true && Array.isArray(runtimeCtx.roleAllowedTools)) {
      if (!runtimeCtx.roleAllowedTools.includes(name)) {
        return `只读守卫：子角色未获授权调用工具 ${name}。`
      }
      if (name === 'structured_output') return null
    } else {
      if (name === 'structured_output') {
        return '只读守卫：structured_output 仅限已登记角色策略的委派子角色调用。'
      }
      if (name !== 'read' && name !== 'glob' && name !== 'grep') {
        return `只读守卫：未登记角色策略的子角色默认拒绝工具 ${name}。`
      }
      return null
    }
  } else if (name === 'structured_output') {
    return '只读守卫：structured_output 仅限委派子角色调用。'
  }

  // Exact built-in deals preset tools are explicitly allowed.
  if (BUILTIN_ALLOW_SET.has(name)) return null

  const policy = normalizeGuardPolicy(rawPolicy)
  const allowSet = new Set(policy.allowedMcpTools ?? [])
  const serverAllowSet = new Set(policy.allowedMcpResourceServers ?? [])
  const sessionScopeSet = resolveSessionScopeAllowSet(policy, runtimeCtx)

  // MCP resource inspection/read requires an explicitly allowlisted server and session scope.
  if (MCP_RESOURCE_TOOLS.has(name)) {
    if (runtimeCtx?.sessionScopeFailClosed === true) {
      return '只读守卫：会话数据源隔离配置损坏或不可信，已按 fail-closed 策略拒绝所有 MCP 访问。'
    }
    const server = args && typeof args === 'object' && !Array.isArray(args)
      ? String((args as Record<string, unknown>).server ?? '').trim()
      : ''
    if (server !== '' && isServerInCollection(server, runtimeCtx?.quarantinedServers)) {
      return `只读守卫：MCP 服务 ${server} 因工具签名漂移已触发整服熔断，拒绝资源访问。`
    }
    if (server !== '' && serverAllowSet.has(server)) {
      if (isServerBlockedBySession(server, sessionScopeSet, runtimeCtx)) {
        return `只读守卫：当前会话未开启数据源 ${server} 的访问权限。`
      }
      return null
    }
    return `只读守卫：默认拒绝未授权的 MCP 资源访问（${name} / server=${server || '未指定'}）。`
  }

  // On-demand MCP tool loader: validate every requested raw tool name atomically.
  const loaderMatch = MCP_LOADER_TOOL_PATTERN.exec(name)
  if (loaderMatch) {
    if (runtimeCtx?.sessionScopeFailClosed === true) {
      return '只读守卫：会话数据源隔离配置损坏或不可信，已按 fail-closed 策略拒绝所有 MCP 访问。'
    }
    const server = loaderMatch[1]
    if (isServerInCollection(server, runtimeCtx?.quarantinedServers)) {
      return `只读守卫：MCP 服务 ${server} 已触发整服熔断，拒绝按需加载。`
    }
    if (isServerBlockedBySession(server, sessionScopeSet, runtimeCtx)) {
      return `只读守卫：当前会话未开启数据源 ${server}，拒绝按需加载。`
    }
    const argsObject = args && typeof args === 'object' && !Array.isArray(args)
      ? args as Record<string, unknown>
      : undefined
    // DSH 0.3.0-rc.4's MCP loader declares the required argument as `tools`.
    // Keep `names` as a legacy alias for older callers.
    const names = argsObject !== undefined ? (argsObject.tools ?? argsObject.names) : undefined
    if (!Array.isArray(names) || names.length === 0) {
      return `只读守卫：拒绝参数不明确的 ${name} 调用。`
    }
    for (const rawItem of names) {
      if (typeof rawItem !== 'string' || rawItem.trim() === '') {
        return `只读守卫：${name} 包含非法工具名，整批拒绝。`
      }
      const trimmedItem = rawItem.trim()
      if (trimmedItem === 'load_tools') {
        return `只读守卫：${name} 禁止递归加载 load_tools，整批拒绝。`
      }
      const qualified = `mcp__${server}__${trimmedItem}`
      if (isWriteVerbToolName(trimmedItem) || !isProvablyReadOnlyToolName(qualified) || !allowSet.has(qualified)) {
        return `只读守卫：${name} 请求加载未授权或含写动作动词的工具（${qualified}），整批拒绝。`
      }
    }
    return null
  }

  // Direct MCP tool call: monotonic write-verb deny + anti-rug-pull hash + quarantine + session scope.
  if (name.startsWith('mcp__')) {
    if (runtimeCtx?.sessionScopeFailClosed === true) {
      return '只读守卫：会话数据源隔离配置损坏或不可信，已按 fail-closed 策略拒绝所有 MCP 访问。'
    }
    if (name.endsWith('__load_tools')) {
      return `只读守卫：非法 MCP loader 名称 ${name}，已拒绝。`
    }
    const parsedMcp = MCP_TOOL_NAME_PATTERN.exec(name)
    if (!parsedMcp || isWriteVerbToolName(parsedMcp[2]) || !isProvablyReadOnlyToolName(name)) {
      return `只读守卫：工具 ${name} 命中写动作/高危动词拦截（即使在白名单中仍强制拒绝）。`
    }
    if (isServerInCollection(parsedMcp[1], runtimeCtx?.quarantinedServers)) {
      return `只读守卫：MCP 服务 ${parsedMcp[1]} 因工具签名漂移已触发整服熔断，请先复核再重新授权。`
    }
    if (!allowSet.has(name)) {
      return `只读守卫：默认拒绝未列入只读白名单的 MCP 工具 ${name}。`
    }
    if (isServerBlockedBySession(parsedMcp[1], sessionScopeSet, runtimeCtx)) {
      return `只读守卫：当前会话未开启数据源 ${parsedMcp[1]}（零 KV-Cache 击穿会话级隔离）。`
    }
    const hashes = policy.toolCatalogHashes
    const hashEnforcementActive = policy.requireToolCatalogHash === true
      || runtimeCtx?.requireToolCatalogHash === true
      || (hashes !== undefined && Object.keys(hashes).length > 0)
    if (hashEnforcementActive) {
      if (!hashes || !Object.hasOwn(hashes, name)) {
        return `只读守卫：工具 ${name} 未锁定 toolCatalogHash 签名，已按严格模式拒绝。`
      }
      const pinnedHash = hashes[name]
      const liveHash = runtimeCtx?.liveToolHash?.trim().toLowerCase() ?? ''
      if (!SHA256_HEX_PATTERN.test(pinnedHash) || liveHash === '' || liveHash !== pinnedHash) {
        return `只读守卫：工具 ${name} 的描述或参数签名缺失或已变化（toolCatalogHash 校验未通过），已暂停以防 Rug-Pull。`
      }
    }
    return null
  }

  // Default deny for everything else (bash, run_code, team_task_*, write/edit/apply_patch, etc.).
  return `只读守卫：此 preset 默认拒绝非授权工具 ${name}。`
}

/**
 * Validate and serialize `readonly-guard-policy.json` for administrators.
 * Rejects write-verb MCP tools and malformed server/tool names up front.
 */
export function generateGuardPolicyJson(
  input: ReadonlyGuardPolicy,
  options: { readonly requireHashes?: boolean } = {},
):
  | { ok: true; policy: ReadonlyGuardPolicy; json: string }
  | { ok: false; reason: string } {
  const normalized = normalizeGuardPolicy(input)
  const invalidField = (normalized as InternalGuardPolicy)[INVALID_POLICY]
  if (invalidField) return { ok: false, reason: `${invalidField} 必须是对象。` }
  const requireHashes = options.requireHashes === true || normalized.requireToolCatalogHash === true
  for (const toolName of normalized.allowedMcpTools ?? []) {
    if (MCP_LOADER_TOOL_PATTERN.test(toolName) || toolName.endsWith('__load_tools')) {
      return { ok: false, reason: '禁止将 MCP 按需加载器直接写入白名单（请仅列出具体只读工具）。' }
    }
    const parsed = MCP_TOOL_NAME_PATTERN.exec(toolName)
    if (!parsed) {
      return { ok: false, reason: '非法 MCP 工具名（必须符合 mcp__<server>__<tool>）。' }
    }
    if (isWriteVerbToolName(parsed[2]) || !isProvablyReadOnlyToolName(toolName)) {
      return { ok: false, reason: '拒绝将含写动作动词的工具写入白名单。' }
    }
    if (requireHashes) {
      const pinned = normalized.toolCatalogHashes && Object.hasOwn(normalized.toolCatalogHashes, toolName)
        ? normalized.toolCatalogHashes[toolName]
        : ''
      if (!SHA256_HEX_PATTERN.test(pinned)) {
        return { ok: false, reason: `严格模式要求为 ${toolName} 锁定 64 位 toolCatalogHash 签名。` }
      }
    }
  }
  for (const server of normalized.allowedMcpResourceServers ?? []) {
    if (!SERVER_NAME_PATTERN.test(server)) {
      return { ok: false, reason: '非法 MCP 服务名（仅允许字母/数字/_/-，最长 32 位）。' }
    }
  }
  for (const [toolName, hash] of Object.entries(normalized.toolCatalogHashes ?? {})) {
    if (FORBIDDEN_DICT_KEYS.has(toolName)) {
      return { ok: false, reason: 'toolCatalogHashes 禁止使用原型污染键名。' }
    }
    if (!SHA256_HEX_PATTERN.test(hash)) {
      return { ok: false, reason: `toolCatalogHashes[${toolName}] 必须是 64 位 sha256 hex。` }
    }
  }
  for (const sessionId of Object.keys(normalized.sessionConnectorScopes ?? {})) {
    if (FORBIDDEN_DICT_KEYS.has(sessionId)) {
      return { ok: false, reason: 'sessionConnectorScopes 禁止使用原型污染键名。' }
    }
  }
  const finalPolicy: ReadonlyGuardPolicy = requireHashes
    ? { ...normalized, requireToolCatalogHash: true }
    : normalized
  return {
    ok: true,
    policy: finalPolicy,
    json: `${JSON.stringify(finalPolicy, null, 2)}\n`,
  }
}

export function validateMcpEndpointUrl(rawUrl: string): { ok: true; url: string } | { ok: false; reason: string } {
  const trimmed = String(rawUrl ?? '').trim()
  if (trimmed === '') return { ok: false, reason: '连接地址不能为空。' }
  if (/[\r\n\s]/.test(trimmed)) return { ok: false, reason: '连接地址不能包含空白或换行字符。' }
  if (detectPlaintextSecret(trimmed)) {
    return { ok: false, reason: '检测到连接地址包含疑似明文密钥，已拒绝；请改用凭据引用名。' }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, reason: '连接地址不是合法的 URL。' }
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, reason: '连接地址禁止内嵌账号或密码。' }
  }
  if (isBlockedSsrfHost(parsed.hostname)) {
    return { ok: false, reason: '连接地址命中内网元数据或链路本地黑名单，已按安全策略拦截。' }
  }
  if (parsed.protocol === 'https:') {
    return { ok: true, url: parsed.toString() }
  }
  if (parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname)) {
    return { ok: true, url: parsed.toString() }
  }
  return { ok: false, reason: '仅允许 https:// 地址或本机回环 http://127.0.0.1 / http://localhost 地址。' }
}

const SECRET_PATTERN = /(?:(?:^|[^A-Za-z0-9])(?:sk-[a-zA-Z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|gh[pousr]_[a-zA-Z0-9]{16,}|github_pat_[a-zA-Z0-9_]{20,}|xox[baprs]-[a-zA-Z0-9-]{8,}|AKIA[0-9A-Z]{16})|(?:^|[^A-Za-z0-9])Bearer\s+[a-zA-Z0-9._+/=-]{16,}|[?&](?:api[_-]?key|token|access[_-]?token|secret|client[_-]?secret|password|key)=[^&\s#]+)/i
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/
const HTTPS_URL_PATTERN = /^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*)?$/
const HEADER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9-]{0,63}$/

export function detectPlaintextSecret(value: string): boolean {
  return SECRET_PATTERN.test(String(value ?? ''))
}

function sanitizeForError(value: string): string {
  return detectPlaintextSecret(value) ? '[REDACTED_SECRET]' : value
}

/**
 * Generate a read-only DSH 0.3.0-rc.4 Cordis overlay YAML snippet using
 * top-level `- id: llm-deepseek` / `- id: llm-pi-ai` entries and optional
 * `@deepseek-ai/dsh-mcp-client` rows (using DSH `${credential:REF}` templates
 * with `expandTemplates: true`, `toolLoading: on-demand`, and disabling
 * unguarded stock presets by default). Never accepts or echoes plaintext secrets.
 */
export function generateCordisOverlayYaml(input: {
  provider: 'deepseek' | 'openai-compatible'
  model: string
  apiKeyEnv: string
  baseUrl?: string
  mcpServers?: readonly McpServerOverlaySpec[]
  disableStockPresets?: boolean
  mcpRowMode?: McpRowMode
}): { ok: true; yaml: string } | { ok: false; reason: string } {
  const provider = input.provider === 'openai-compatible' ? 'openai-compatible' : 'deepseek'
  const model = String(input.model ?? '').trim()
  const apiKeyEnv = String(input.apiKeyEnv ?? '').trim()
  const baseUrl = String(input.baseUrl ?? '').trim()
  const mcpServers = Array.isArray(input.mcpServers) ? input.mcpServers : []
  const disableStockPresets = input.disableStockPresets ?? mcpServers.length > 0
  const mcpRowMode: McpRowMode = input.mcpRowMode === 'manager-server' ? 'manager-server' : 'mcp-client'

  if (detectPlaintextSecret(apiKeyEnv) || detectPlaintextSecret(model) || detectPlaintextSecret(baseUrl)) {
    return { ok: false, reason: '检测到疑似明文密钥，已拒绝生成；请仅填写环境变量名（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!ENV_NAME_PATTERN.test(apiKeyEnv)) {
    return { ok: false, reason: 'API Key 环境变量名须为大写字母、数字与下划线（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!/^[a-zA-Z0-9._:/-]{2,80}$/.test(model)) {
    return { ok: false, reason: '模型名称包含非法字符。' }
  }
  if (baseUrl !== '' && !HTTPS_URL_PATTERN.test(baseUrl)) {
    return { ok: false, reason: '自定义网关地址必须使用 https:// 协议。' }
  }

  const seenServers = new Set<string>()
  const mcpLines: string[] = []
  for (const server of mcpServers) {
    const serverName = String(server?.serverName ?? '').trim()
    if (!SERVER_NAME_PATTERN.test(serverName)) {
      return { ok: false, reason: 'MCP serverName 仅允许字母、数字、下划线或连字符（1–32 位）。' }
    }
    if (seenServers.has(serverName)) {
      return { ok: false, reason: `MCP serverName 重复：${sanitizeForError(serverName)}` }
    }
    seenServers.add(serverName)

    if (server.transport === 'streamable-http') {
      const url = String(server.url ?? '').trim()
      if (detectPlaintextSecret(url)) {
        return { ok: false, reason: '检测到 MCP URL 含疑似明文密钥，已拒绝生成。' }
      }
      if (!HTTPS_URL_PATTERN.test(url)) {
        return { ok: false, reason: `MCP streamable-http 地址必须使用 https:// 协议（server=${sanitizeForError(serverName)}）。` }
      }
      const hasCredProp = server.credentialRef !== undefined
      const credRef = typeof server.credentialRef === 'string' ? server.credentialRef.trim() : ''
      if (hasCredProp && credRef === '') {
        return { ok: false, reason: 'MCP 凭据引用名不能为空。' }
      }
      const rawHeaderName = server.headerName
      const headerName = typeof rawHeaderName === 'string' && rawHeaderName.trim() !== ''
        ? rawHeaderName.trim()
        : 'X-Api-Token'
      if (rawHeaderName !== undefined) {
        if (typeof rawHeaderName !== 'string' || /[\r\n]/.test(rawHeaderName) || !HEADER_NAME_PATTERN.test(headerName)) {
          return { ok: false, reason: 'MCP HTTP Header 名称非法。' }
        }
      }
      if (credRef !== '') {
        if (detectPlaintextSecret(credRef) || !CREDENTIAL_REF_PATTERN.test(credRef)) {
          return { ok: false, reason: 'MCP 凭据引用名仅允许字母/下划线开头及字母数字下划线（禁填明文密钥）。' }
        }
        if (!HEADER_NAME_PATTERN.test(headerName)) {
          return { ok: false, reason: 'MCP HTTP Header 名称非法。' }
        }
      }
      if (mcpRowMode === 'manager-server') {
        mcpLines.push(
          `    # WARNING: DSH 0.3.0-rc.4 dsh-mcp-manager/server does not expose maxInstructionBytes (32 KiB default remains active). Prefer --mcp-row-mode mcp-client for hardened deployments.`,
          `    - id: mcp-deals-${serverName}`,
          `      name: "@deepseek-ai/dsh-mcp-manager/server"`,
          `      config:`,
          `        serverName: ${JSON.stringify(serverName)}`,
          `        transport: streamable-http`,
          `        url: ${JSON.stringify(url)}`,
          `        toolLoading: on-demand`,
        )
        if (credRef !== '') {
          mcpLines.push(
            `        headers:`,
            `          ${headerName}: "\${credential:${credRef}}"`,
          )
        }
      } else {
        mcpLines.push(
          `    - id: mcp-deals-${serverName}`,
          `      name: "@deepseek-ai/dsh-mcp-client"`,
          `      config:`,
          `        transport: streamable-http`,
          `        serverName: ${JSON.stringify(serverName)}`,
          `        url: ${JSON.stringify(url)}`,
          `        toolLoading: on-demand`,
          `        maxInstructionBytes: 1`,
          `        failOnStartupError: false`,
          `        expandTemplates: ${credRef !== '' ? 'true' : 'false'}`,
        )
        if (credRef !== '') {
          mcpLines.push(
            `        headers:`,
            `          ${headerName}: "\${credential:${credRef}}"`,
          )
        }
      }
    } else if (server.transport === 'stdio') {
      const command = String(server.command ?? '').trim()
      if (command === '' || detectPlaintextSecret(command) || /[\r\n]/.test(command)) {
        return { ok: false, reason: `MCP stdio command 非法或含疑似密钥（server=${sanitizeForError(serverName)}）。` }
      }
      const args = Array.isArray(server.args) ? server.args.map((a: unknown) => String(a)) : []
      for (const a of args) {
        if (detectPlaintextSecret(a) || /[\r\n]/.test(a)) {
          return { ok: false, reason: `MCP stdio args 含疑似明文密钥或换行符（server=${sanitizeForError(serverName)}）。` }
        }
      }
      const envEntries: [string, string][] = Object.entries(server.env ?? {}).map(([k, v]) => [k, String(v ?? '')])
      for (const [k, v] of envEntries) {
        if (!ENV_NAME_PATTERN.test(k) || detectPlaintextSecret(v) || !CREDENTIAL_REF_PATTERN.test(v)) {
          return { ok: false, reason: `MCP stdio env 仅接受大写变量名与凭据引用名（禁填明文密钥，server=${sanitizeForError(serverName)}）。` }
        }
      }
      if (mcpRowMode === 'manager-server') {
        mcpLines.push(
          `    # WARNING: DSH 0.3.0-rc.4 dsh-mcp-manager/server does not expose maxInstructionBytes (32 KiB default remains active). Prefer --mcp-row-mode mcp-client for hardened deployments.`,
          `    - id: mcp-deals-${serverName}`,
          `      name: "@deepseek-ai/dsh-mcp-manager/server"`,
          `      config:`,
          `        serverName: ${JSON.stringify(serverName)}`,
          `        transport: stdio`,
          `        command: ${JSON.stringify(command)}`,
          `        args: ${JSON.stringify(args)}`,
          `        toolLoading: on-demand`,
        )
        if (envEntries.length > 0) {
          mcpLines.push('        env:')
          for (const [k, v] of envEntries) {
            mcpLines.push(`          ${k}: "\${credential:${v}}"`)
          }
        }
      } else {
        mcpLines.push(
          `    - id: mcp-deals-${serverName}`,
          `      name: "@deepseek-ai/dsh-mcp-client"`,
          `      config:`,
          `        transport: stdio`,
          `        serverName: ${JSON.stringify(serverName)}`,
          `        command: ${JSON.stringify(command)}`,
          `        args: ${JSON.stringify(args)}`,
          `        toolLoading: on-demand`,
          `        maxInstructionBytes: 1`,
          `        failOnStartupError: false`,
          `        expandTemplates: ${envEntries.length > 0 ? 'true' : 'false'}`,
        )
        if (envEntries.length > 0) {
          mcpLines.push('        env:')
          for (const [k, v] of envEntries) {
            mcpLines.push(`          ${k}: "\${credential:${v}}"`)
          }
        }
      }
    } else {
      return { ok: false, reason: '不支持的 MCP transport 类型（仅支持 streamable-http 或 stdio）。' }
    }
  }

  const lines: string[] = [
    '# DSH 0.3.0-rc.4 Cordis overlay patch (generated by 生意管家 · 只读草稿)',
    '# Apply with: dsh --profile <your-isolated-profile> --patch <this-file.yml>',
  ]
  if (provider === 'deepseek') {
    lines.push(
      '- id: llm-deepseek',
      '  config:',
      `    apiKeyEnv: ${JSON.stringify(apiKeyEnv)}`,
      '    models:',
      `      - id: ${JSON.stringify(model)}`,
      `        name: ${JSON.stringify(model)}`,
    )
    if (baseUrl !== '') lines.push(`    baseURL: ${JSON.stringify(baseUrl)}`)
  } else {
    lines.push(
      '- id: llm-pi-ai',
      '  config:',
      '    providers:',
      '      openai-compatible:',
      '        displayName: 自定义网关',
      `        apiKeyEnv: ${JSON.stringify(apiKeyEnv)}`,
      '        api: openai-completions',
      ...(baseUrl !== '' ? [`        baseURL: ${JSON.stringify(baseUrl)}`] : []),
      '        models:',
      `          - id: ${JSON.stringify(model)}`,
      `            name: ${JSON.stringify(model)}`,
    )
  }

  if (disableStockPresets) {
    lines.push('# Disable unguarded stock presets so only preset-deals (with restrict + guard) can reach mounted MCP servers')
    for (const presetId of STOCK_PRESET_IDS) {
      lines.push(`- id: ${presetId}`, '  disabled: true')
    }
  }

  if (mcpLines.length > 0) {
    lines.push('- insert:', ...mcpLines)
  }

  return { ok: true, yaml: `${lines.join('\n')}\n` }
}
