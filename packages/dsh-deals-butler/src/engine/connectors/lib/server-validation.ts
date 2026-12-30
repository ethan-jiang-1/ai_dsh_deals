/**
 * Strict validation & injective credential-key encoding for managed MCP server
 * records (`authMode: 'none' | 'bearer-ref' | 'oauth'`).
 *
 * Internal leaf of `engine/connectors/lib/` — keeps `store.ts` below the
 * 800-line ceiling and `engine/connectors` within its 57-export budget.
 */
import {
  detectPlaintextSecret,
  sha256Hex,
  validateMcpEndpointUrl,
} from '../../guard-policy.ts'
import type { ManagedMcpServerRecord } from './types.ts'
import { hasForbiddenKeyDeep } from './validate.ts'

export const SERVER_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/
const CREDENTIAL_REF_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const HEADER_NAME_RE = /^[A-Za-z][A-Za-z0-9-]{0,63}$/
const DSH_OAUTH_CREDENTIAL_KEY_RE = /^mcp-client\/[a-z][a-z0-9-]*$/
const FORBIDDEN_HEADER_NAMES = new Set(['host', 'content-length', 'transfer-encoding', 'connection', 'cookie', 'upgrade'])
const VALID_AUTH_MODES = new Set(['none', 'bearer-ref', 'oauth'])
const MAX_CLIENT_ID_LEN = 256
const MAX_SCOPE_LEN = 512

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

/**
 * Injective encoding satisfying DSH `parseCredentialKey` grammar
 * (`/^[a-z][a-z0-9-]*$/` per segment): prevents crashes on `sim_erp` and
 * collisions between `sim_erp`, `sim-erp`, and `SIM_ERP`.
 */
export function buildOAuthCredentialKey(serverName: string): string {
  const slug = serverName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20) || 'srv'
  const digest = sha256Hex(serverName).slice(0, 8)
  return `mcp-client/deals-${slug}-${digest}`
}

export function validateManagedMcpServerRecord(
  raw: unknown,
): { readonly ok: true; readonly record: ManagedMcpServerRecord } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw) || hasForbiddenKeyDeep(raw)) {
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

  const hasRawOAuth = raw.oauth !== undefined && raw.oauth !== null
  let authMode: 'none' | 'bearer-ref' | 'oauth'
  if (raw.authMode === undefined || raw.authMode === null || raw.authMode === '') {
    if (hasRawOAuth) {
      authMode = 'oauth'
    } else if (credentialRef !== undefined) {
      authMode = 'bearer-ref'
    } else {
      authMode = 'none'
    }
  } else if (typeof raw.authMode === 'string' && VALID_AUTH_MODES.has(raw.authMode)) {
    authMode = raw.authMode as 'none' | 'bearer-ref' | 'oauth'
  } else {
    return { ok: false, message: '认证模式仅允许 none、bearer-ref 或 oauth' }
  }

  let oauth: { readonly credentialKey: string; readonly clientId?: string; readonly scope?: string } | undefined
  if (authMode === 'none') {
    if (credentialRef !== undefined || hasRawOAuth) {
      return { ok: false, message: '免认证（none）模式不能同时配置凭据引用或 OAuth 参数' }
    }
  } else if (authMode === 'bearer-ref') {
    if (hasRawOAuth) {
      return { ok: false, message: '静态凭据（bearer-ref）模式不能同时配置 OAuth 参数' }
    }
    if (credentialRef === undefined) {
      return { ok: false, message: '静态凭据（bearer-ref）模式必须指定 credentialRef' }
    }
  } else {
    if (credentialRef !== undefined) {
      return { ok: false, message: 'OAuth 模式不能同时配置 credentialRef' }
    }
    if (headerName !== undefined) {
      return { ok: false, message: 'OAuth 模式禁止同时配置 Authorization 或静态认证请求头' }
    }
    if (hasRawOAuth && !isPlainRecord(raw.oauth)) {
      return { ok: false, message: 'OAuth 参数格式无效' }
    }
    const rawOAuth = isPlainRecord(raw.oauth) ? raw.oauth : {}
    let credentialKey: string
    if (rawOAuth.credentialKey === undefined || rawOAuth.credentialKey === null || rawOAuth.credentialKey === '') {
      credentialKey = buildOAuthCredentialKey(serverName)
    } else if (typeof rawOAuth.credentialKey === 'string' && DSH_OAUTH_CREDENTIAL_KEY_RE.test(rawOAuth.credentialKey)) {
      credentialKey = rawOAuth.credentialKey
    } else {
      return { ok: false, message: 'OAuth credentialKey 必须匹配 mcp-client/<小写字母开头连字符标识>' }
    }

    let clientId: string | undefined
    if (rawOAuth.clientId !== undefined && rawOAuth.clientId !== null && String(rawOAuth.clientId).trim() !== '') {
      if (typeof rawOAuth.clientId !== 'string') {
        return { ok: false, message: 'OAuth clientId 必须是字符串' }
      }
      const trimmedClientId = rawOAuth.clientId.trim()
      if (trimmedClientId.length > MAX_CLIENT_ID_LEN || hasControlChars(rawOAuth.clientId) || detectPlaintextSecret(trimmedClientId)) {
        return { ok: false, message: 'OAuth clientId 格式非法或疑似包含明文密钥' }
      }
      clientId = trimmedClientId
    }

    let scope: string | undefined
    if (rawOAuth.scope !== undefined && rawOAuth.scope !== null && String(rawOAuth.scope).trim() !== '') {
      if (typeof rawOAuth.scope !== 'string') {
        return { ok: false, message: 'OAuth scope 必须是字符串' }
      }
      const trimmedScope = rawOAuth.scope.trim()
      if (trimmedScope.length > MAX_SCOPE_LEN || hasControlChars(rawOAuth.scope) || detectPlaintextSecret(trimmedScope)) {
        return { ok: false, message: 'OAuth scope 包含非法控制字符、超长或疑似明文密钥' }
      }
      scope = trimmedScope
    }

    oauth = {
      credentialKey,
      ...(clientId ? { clientId } : {}),
      ...(scope ? { scope } : {}),
    }
  }

  const now = new Date().toISOString()
  return {
    ok: true,
    record: {
      serverName,
      displayName,
      transport: 'streamable-http',
      url: urlCheck.url,
      authMode,
      ...(headerName ? { headerName } : {}),
      ...(credentialRef ? { credentialRef } : {}),
      ...(oauth ? { oauth } : {}),
      enabled: raw.enabled !== false,
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() !== '' ? raw.createdAt.trim() : now,
      updatedAt: now,
    },
  }
}
