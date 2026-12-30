/**
 * Standards-compliant Loopback OAuth 2.1 & Enterprise OIDC provider for
 * `tools/mock-mcp/`, matching `@deepseek-ai/dsh-mcp-client/src/oauth.ts`:
 * - Standard mode: 401 WWW-Authenticate Bearer resource_metadata, RFC 9728,
 *   RFC 8414, RFC 7591 DCR, PKCE S256, RFC 9207 `iss`, rotating refresh.
 * - Enterprise IdP options: Split-Origin (`getAuthBaseUrl`), path-component
 *   issuer (`issuerPath`), OIDC-only (`oidcOnly`), No-PRM (`disablePrm`),
 *   No-DCR (`disableDcr`), pre-registered `clientId`, omitted `iss`/`expires_in`,
 *   non-rotating `refresh_token`, and dynamic `403 insufficient_scope` challenges.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

export interface PreRegisteredClientSpec {
  readonly clientId: string
  readonly redirectUris?: readonly string[]
  readonly redirectUriPrefix?: string
}

export interface MockOAuthProviderOptions {
  readonly getBaseUrl: () => string
  readonly getAuthBaseUrl?: () => string
  readonly defaultScope: string
  readonly supportedScopes?: readonly string[]
  readonly initialRequiredScope?: string
  readonly issuerPath?: string
  readonly oidcOnly?: boolean
  readonly disablePrm?: boolean
  readonly disableDcr?: boolean
  readonly preRegisteredClients?: readonly PreRegisteredClientSpec[]
  readonly omitIss?: boolean
  readonly nonRotatingRefresh?: boolean
  readonly omitExpiresIn?: boolean
  readonly tokenTtlMs?: number
  readonly badIss?: boolean
  readonly redirect302?: boolean
  readonly onAuthorize?: (scope: string) => Promise<void> | void
}

interface RegisteredClientEntry {
  readonly redirectUris: string[]
  redirectUriPrefix?: string
}

interface AuthCodeRecord {
  readonly clientId: string
  readonly redirectUri: string
  readonly codeChallenge: string
  readonly scope: string
  readonly shortLived: boolean
  readonly expiresAt: number
}

interface AccessTokenRecord {
  readonly clientId: string
  readonly scope: string
  expiresAt: number
}

interface RefreshTokenRecord {
  readonly clientId: string
  readonly scope: string
  readonly shortLived: boolean
}

export interface MockOAuthStateSummary {
  readonly grantCount: number
  readonly refreshCount: number
  readonly tokenIssueCount: number
  readonly revoked: boolean
  readonly activeScope: string | null
  readonly requiredScope: string | null
}

export type MockOAuthCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: 401 | 403; readonly wwwAuthenticate: string; readonly error: string }

export interface MockOAuthProvider {
  readonly defaultScope: string
  readonly wwwAuthenticateHeader: () => string
  readonly isAuthorized: (req: IncomingMessage) => boolean
  readonly checkAuthorization: (req: IncomingMessage) => MockOAuthCheckResult
  readonly handleRequest: (req: IncomingMessage, res: ServerResponse, reqUrl: URL) => Promise<boolean>
  readonly handleResourceRequest: (req: IncomingMessage, res: ServerResponse, reqUrl: URL) => Promise<boolean>
  readonly handleAuthRequest: (req: IncomingMessage, res: ServerResponse, reqUrl: URL) => Promise<boolean>
  readonly getStateSummary: () => MockOAuthStateSummary
  readonly revokeAll: () => void
  readonly expireAll: () => void
  readonly setRequiredScope: (scope: string | null) => void
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function readBodyUtf8(req: IncomingMessage, maxBytes = 64 * 1024): Promise<string> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = []
    let total = 0
    let overflow = false
    req.on('data', (chunk: Buffer) => {
      if (overflow) return
      total += chunk.length
      if (total > maxBytes) {
        overflow = true
        chunks.length = 0
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (overflow) {
        rejectPromise(new Error('PAYLOAD_TOO_LARGE'))
        return
      }
      resolvePromise(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', rejectPromise)
  })
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function hasAllScopes(granted: string, required: string): boolean {
  const grantedSet = new Set(granted.split(/\s+/).filter(Boolean))
  const needed = required.split(/\s+/).filter(Boolean)
  return needed.every((s) => grantedSet.has(s))
}

export function createMockOAuthProvider(options: MockOAuthProviderOptions): MockOAuthProvider {
  const defaultScope = options.defaultScope.trim() || 'docs:read'
  const supportedScopes = options.supportedScopes && options.supportedScopes.length > 0
    ? [...options.supportedScopes]
    : [defaultScope]
  const rawIssuerPath = (options.issuerPath ?? '').trim()
  const issuerPath = rawIssuerPath === '' || rawIssuerPath === '/'
    ? ''
    : `/${rawIssuerPath.replace(/^\/+|\/+$/g, '')}`
  const authorizePath = issuerPath !== '' ? `${issuerPath}/oauth2/authorize` : '/oauth/authorize'
  const tokenPath = issuerPath !== '' ? `${issuerPath}/oauth2/token` : '/oauth/token'
  const defaultTtlMs = typeof options.tokenTtlMs === 'number' && options.tokenTtlMs > 0 ? options.tokenTtlMs : 60 * 60 * 1000
  const registeredClients = new Map<string, RegisteredClientEntry>()
  for (const pre of options.preRegisteredClients ?? []) {
    if (pre.clientId.trim() !== '') {
      registeredClients.set(pre.clientId.trim(), {
        redirectUris: [...(pre.redirectUris ?? [])],
        ...(pre.redirectUriPrefix ? { redirectUriPrefix: pre.redirectUriPrefix } : {}),
      })
    }
  }
  const authCodes = new Map<string, AuthCodeRecord>()
  const accessTokens = new Map<string, AccessTokenRecord>()
  const refreshTokens = new Map<string, RefreshTokenRecord>()

  let grantCount = 0
  let refreshCount = 0
  let tokenIssueCount = 0
  let revoked = false
  let activeScope: string | null = null
  let requiredScope: string | null = options.initialRequiredScope?.trim() || null

  function authBaseOf(): string {
    return options.getAuthBaseUrl ? options.getAuthBaseUrl() : options.getBaseUrl()
  }

  function issuerOf(): string {
    const base = `${authBaseOf()}${issuerPath}`
    return options.badIss ? `${base}/tampered-issuer` : base
  }

  function advertisedScope(): string {
    return requiredScope ?? defaultScope
  }

  function wwwAuthenticateHeader(): string {
    const scope = advertisedScope()
    if (options.disablePrm) {
      return `Bearer realm="deals-legacy-oauth", scope="${scope}"`
    }
    const base = options.getBaseUrl()
    return `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource", scope="${scope}"`
  }

  function checkAuthorization(req: IncomingMessage): MockOAuthCheckResult {
    const raw = req.headers.authorization
    const headerVal = Array.isArray(raw) ? raw[0] : (raw ?? '')
    if (!headerVal.startsWith('Bearer ')) {
      return { ok: false, status: 401, wwwAuthenticate: wwwAuthenticateHeader(), error: 'Unauthorized: missing or invalid MCP credentials' }
    }
    const token = headerVal.slice('Bearer '.length).trim()
    if (token === '') {
      return { ok: false, status: 401, wwwAuthenticate: wwwAuthenticateHeader(), error: 'Unauthorized: empty bearer token' }
    }
    const rec = accessTokens.get(token)
    if (!rec) {
      return { ok: false, status: 401, wwwAuthenticate: wwwAuthenticateHeader(), error: 'Unauthorized: token unknown or revoked' }
    }
    if (Date.now() >= rec.expiresAt) {
      accessTokens.delete(token)
      return { ok: false, status: 401, wwwAuthenticate: wwwAuthenticateHeader(), error: 'Unauthorized: token expired' }
    }
    if (requiredScope && !hasAllScopes(rec.scope, requiredScope)) {
      return {
        ok: false,
        status: 403,
        wwwAuthenticate: `Bearer error="insufficient_scope", scope="${requiredScope}"`,
        error: 'Forbidden: insufficient_scope',
      }
    }
    return { ok: true }
  }

  function isAuthorized(req: IncomingMessage): boolean {
    return checkAuthorization(req).ok
  }

  function isRedirectAllowed(entry: RegisteredClientEntry, redirectUri: string): boolean {
    if (entry.redirectUris.includes(redirectUri)) return true
    if (entry.redirectUriPrefix) {
      try {
        const prefixUrl = new URL(entry.redirectUriPrefix)
        const targetUrl = new URL(redirectUri)
        if (targetUrl.origin !== prefixUrl.origin) return false
        const prefixPath = prefixUrl.pathname === '/' ? '' : prefixUrl.pathname.replace(/\/+$/, '')
        return targetUrl.pathname === prefixPath || targetUrl.pathname.startsWith(`${prefixPath}/`)
      } catch {
        return false
      }
    }
    return false
  }

  async function issueTokens(clientId: string, scope: string, shortLived: boolean, omitRefreshToken = false) {
    const ttlMs = shortLived ? 3_000 : defaultTtlMs
    const accessToken = `atk_${randomBytes(24).toString('base64url')}`
    accessTokens.set(accessToken, {
      clientId,
      scope,
      expiresAt: Date.now() + ttlMs,
    })
    let refreshToken: string | undefined
    if (!omitRefreshToken) {
      refreshToken = `rtk_${randomBytes(24).toString('base64url')}`
      refreshTokens.set(refreshToken, { clientId, scope, shortLived })
    }
    tokenIssueCount += 1
    revoked = false
    activeScope = scope
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      ...(options.omitExpiresIn ? {} : { expires_in: Math.max(1, Math.floor(ttlMs / 1000)) }),
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      scope,
    }
  }

  async function handleAuthorizeDecision(res: ServerResponse, params: URLSearchParams): Promise<void> {
    const clientId = params.get('client_id') ?? ''
    const redirectUri = params.get('redirect_uri') ?? ''
    const codeChallenge = params.get('code_challenge') ?? ''
    const codeChallengeMethod = params.get('code_challenge_method') ?? ''
    const state = params.get('state') ?? ''
    const scope = params.get('scope') ?? advertisedScope()
    const decision = params.get('decision') ?? 'approve'

    if (clientId === '' || redirectUri === '') {
      sendJson(res, 400, { error: 'invalid_request', error_description: 'missing client_id or redirect_uri' })
      return
    }
    let target: URL
    try {
      target = new URL(redirectUri)
    } catch {
      sendJson(res, 400, { error: 'invalid_request', error_description: 'invalid redirect_uri' })
      return
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      sendJson(res, 400, { error: 'invalid_request', error_description: 'redirect_uri must use http or https' })
      return
    }
    const clientEntry = registeredClients.get(clientId)
    if (!clientEntry) {
      sendJson(res, 400, { error: 'invalid_client', error_description: 'unregistered client_id' })
      return
    }
    if (!isRedirectAllowed(clientEntry, redirectUri)) {
      sendJson(res, 400, { error: 'invalid_request', error_description: 'redirect_uri not registered for client' })
      return
    }
    if (codeChallengeMethod !== 'S256' || codeChallenge === '') {
      sendJson(res, 400, { error: 'invalid_request', error_description: 'PKCE S256 code_challenge required' })
      return
    }

    if (!options.omitIss) {
      target.searchParams.set('iss', issuerOf())
    }
    if (state !== '') target.searchParams.set('state', state)

    if (decision === 'deny') {
      target.searchParams.set('error', 'access_denied')
      res.writeHead(302, { location: target.toString(), 'cache-control': 'no-store' })
      res.end()
      return
    }
    if (decision === 'bad-scope') {
      target.searchParams.set('error', 'insufficient_scope')
      res.writeHead(302, { location: target.toString(), 'cache-control': 'no-store' })
      res.end()
      return
    }

    if (typeof options.onAuthorize === 'function') {
      await options.onAuthorize(scope)
    }

    const code = `cod_${randomBytes(24).toString('base64url')}`
    authCodes.set(code, {
      clientId,
      redirectUri,
      codeChallenge,
      scope,
      shortLived: decision === 'approve-short',
      expiresAt: Date.now() + 60_000,
    })
    target.searchParams.set('code', code)
    res.writeHead(302, { location: target.toString(), 'cache-control': 'no-store' })
    res.end()
  }

  async function handleAdminRoutes(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
    if (pathname === '/admin/oauth-state' && req.method === 'GET') {
      sendJson(res, 200, {
        grantCount,
        refreshCount,
        tokenIssueCount,
        revoked,
        activeScope,
        requiredScope,
      })
      return true
    }
    if (pathname === '/admin/revoke' && req.method === 'POST') {
      accessTokens.clear()
      refreshTokens.clear()
      revoked = true
      sendJson(res, 200, { ok: true, revoked: true })
      return true
    }
    if (pathname === '/admin/expire' && req.method === 'POST') {
      for (const rec of accessTokens.values()) rec.expiresAt = 0
      sendJson(res, 200, { ok: true, expired: true })
      return true
    }
    if (pathname === '/admin/require-scope' && req.method === 'POST') {
      let raw: string
      try {
        raw = await readBodyUtf8(req)
      } catch {
        sendJson(res, 413, { ok: false, error: 'PAYLOAD_TOO_LARGE' })
        return true
      }
      try {
        const body = raw.trim() === '' ? {} : JSON.parse(raw) as { scope?: unknown }
        if (typeof body.scope === 'string' && body.scope.trim() !== '') {
          const nextScope = body.scope.trim()
          if (/[\r\n"\\]/.test(nextScope)) {
            sendJson(res, 400, { ok: false, error: 'INVALID_SCOPE' })
            return true
          }
          requiredScope = nextScope
        } else {
          requiredScope = null
        }
        sendJson(res, 200, { ok: true, requiredScope })
      } catch {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' })
      }
      return true
    }
    if (pathname === '/admin/register-client' && req.method === 'POST') {
      let raw: string
      try {
        raw = await readBodyUtf8(req)
      } catch {
        sendJson(res, 413, { ok: false, error: 'PAYLOAD_TOO_LARGE' })
        return true
      }
      try {
        const body = JSON.parse(raw) as { clientId?: unknown; redirectUris?: unknown; redirectUriPrefix?: unknown }
        const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
        if (clientId === '') {
          sendJson(res, 400, { ok: false, error: 'MISSING_CLIENT_ID' })
          return true
        }
        const incomingUris = Array.isArray(body.redirectUris)
          ? body.redirectUris.filter((u): u is string => typeof u === 'string' && u.trim() !== '')
          : []
        const existing = registeredClients.get(clientId) ?? { redirectUris: [] }
        for (const uri of incomingUris) {
          if (!existing.redirectUris.includes(uri)) existing.redirectUris.push(uri)
        }
        if (typeof body.redirectUriPrefix === 'string' && body.redirectUriPrefix.trim() !== '') {
          existing.redirectUriPrefix = body.redirectUriPrefix.trim()
        }
        registeredClients.set(clientId, existing)
        sendJson(res, 200, { ok: true, clientId, redirectUris: existing.redirectUris })
      } catch {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' })
      }
      return true
    }
    return false
  }

  async function handleResourceRequest(req: IncomingMessage, res: ServerResponse, reqUrl: URL): Promise<boolean> {
    const pathname = reqUrl.pathname
    if (await handleAdminRoutes(req, res, pathname)) return true

    const base = options.getBaseUrl()
    const authServerUrl = `${authBaseOf()}${issuerPath}`
    if (options.redirect302 && pathname === '/.well-known/oauth-protected-resource') {
      res.writeHead(302, { location: `${base}/redirect-blocked` })
      res.end()
      return true
    }
    if (
      (pathname === '/.well-known/oauth-protected-resource' || pathname.startsWith('/.well-known/oauth-protected-resource/'))
      && req.method === 'GET'
    ) {
      if (options.disablePrm) {
        sendJson(res, 404, { error: 'not_found' })
        return true
      }
      sendJson(res, 200, {
        resource: `${base}/mcp`,
        authorization_servers: [authServerUrl],
        scopes_supported: supportedScopes,
      })
      return true
    }
    return false
  }

  async function handleAuthRequest(req: IncomingMessage, res: ServerResponse, reqUrl: URL): Promise<boolean> {
    const pathname = reqUrl.pathname
    if (await handleAdminRoutes(req, res, pathname)) return true

    const authBase = authBaseOf()
    const fullIssuer = `${authBase}${issuerPath}`
    const rfc8414Path = issuerPath !== ''
      ? `/.well-known/oauth-authorization-server${issuerPath}`
      : '/.well-known/oauth-authorization-server'
    const oidcWellKnownPaths = issuerPath !== ''
      ? [`${issuerPath}/.well-known/openid-configuration`, `/.well-known/openid-configuration${issuerPath}`]
      : ['/.well-known/openid-configuration']
    const jwksPath = `${issuerPath}/jwks.json`

    if (options.redirect302 && (pathname === rfc8414Path || oidcWellKnownPaths.includes(pathname) || pathname === tokenPath)) {
      res.writeHead(302, { location: `${authBase}/redirect-blocked` })
      res.end()
      return true
    }

    if (pathname === jwksPath && req.method === 'GET') {
      sendJson(res, 200, { keys: [] })
      return true
    }

    if (pathname === rfc8414Path && req.method === 'GET') {
      if (options.oidcOnly) {
        sendJson(res, 404, { error: 'not_found' })
        return true
      }
      sendJson(res, 200, {
        issuer: fullIssuer,
        authorization_endpoint: `${authBase}${authorizePath}`,
        token_endpoint: `${authBase}${tokenPath}`,
        jwks_uri: `${authBase}${jwksPath}`,
        ...(options.disableDcr ? {} : { registration_endpoint: `${authBase}/oauth/register` }),
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: supportedScopes,
        ...(!options.omitIss ? { authorization_response_iss_parameter_supported: true } : {}),
      })
      return true
    }

    if (oidcWellKnownPaths.includes(pathname) && req.method === 'GET') {
      sendJson(res, 200, {
        issuer: fullIssuer,
        authorization_endpoint: `${authBase}${authorizePath}`,
        token_endpoint: `${authBase}${tokenPath}`,
        jwks_uri: `${authBase}${jwksPath}`,
        ...(options.disableDcr ? {} : { registration_endpoint: `${authBase}/oauth/register` }),
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: supportedScopes,
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        ...(!options.omitIss ? { authorization_response_iss_parameter_supported: true } : {}),
      })
      return true
    }

    if (pathname === '/oauth/register' && req.method === 'POST') {
      if (options.disableDcr) {
        sendJson(res, 404, { error: 'dcr_disabled' })
        return true
      }
      let raw: string
      try {
        raw = await readBodyUtf8(req)
      } catch {
        sendJson(res, 413, { error: 'invalid_request', error_description: 'payload too large' })
        return true
      }
      let parsed: Record<string, unknown> = {}
      try {
        const val: unknown = JSON.parse(raw)
        if (val && typeof val === 'object' && !Array.isArray(val)) parsed = val as Record<string, unknown>
      } catch {
        sendJson(res, 400, { error: 'invalid_client_metadata' })
        return true
      }
      const redirectUris = Array.isArray(parsed.redirect_uris)
        ? parsed.redirect_uris.filter((u): u is string => typeof u === 'string' && u.trim() !== '')
        : []
      const clientId = `cli_${randomBytes(12).toString('base64url')}`
      registeredClients.set(clientId, { redirectUris })
      sendJson(res, 201, {
        client_id: clientId,
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      })
      return true
    }

    if (pathname === authorizePath && req.method === 'GET') {
      if (reqUrl.searchParams.has('decision')) {
        await handleAuthorizeDecision(res, reqUrl.searchParams)
        return true
      }
      const fields = ['client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope']
      const hiddenInputs = fields
        .map((name) => `<input type="hidden" name="${name}" value="${escapeHtml(reqUrl.searchParams.get(name) ?? (name === 'code_challenge_method' ? 'S256' : ''))}" />`)
        .join('\n')
      const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Mock OAuth 2.1 Authorization</title></head><body>
<h1>只读模拟授权确认</h1>
<p>请求权限范围：<code>${escapeHtml(reqUrl.searchParams.get('scope') ?? advertisedScope())}</code></p>
<form method="POST" action="${escapeHtml(authorizePath)}">
${hiddenInputs}
<button type="submit" name="decision" value="approve" data-testid="mock-oauth-approve">同意只读授权</button>
<button type="submit" name="decision" value="approve-short" data-testid="mock-oauth-approve-short">同意并签发 3 秒短命令牌</button>
<button type="submit" name="decision" value="deny" data-testid="mock-oauth-deny">拒绝授权</button>
<button type="submit" name="decision" value="bad-scope" data-testid="mock-oauth-bad-scope">权限不足</button>
</form></body></html>`
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(html)
      return true
    }

    if (pathname === authorizePath && req.method === 'POST') {
      let raw: string
      try {
        raw = await readBodyUtf8(req)
      } catch {
        sendJson(res, 413, { error: 'invalid_request', error_description: 'payload too large' })
        return true
      }
      const params = new URLSearchParams(raw)
      await handleAuthorizeDecision(res, params)
      return true
    }

    if (pathname === tokenPath && req.method === 'POST') {
      let raw: string
      try {
        raw = await readBodyUtf8(req)
      } catch {
        sendJson(res, 413, { error: 'invalid_request', error_description: 'payload too large' })
        return true
      }
      const params = new URLSearchParams(raw)
      const grantType = params.get('grant_type') ?? ''

      if (grantType === 'authorization_code') {
        const code = params.get('code') ?? ''
        const clientId = params.get('client_id') ?? ''
        const redirectUri = params.get('redirect_uri') ?? ''
        const verifier = params.get('code_verifier') ?? ''
        const record = authCodes.get(code)
        // Single-use: consume immediately regardless of verification outcome.
        authCodes.delete(code)
        if (!record || Date.now() >= record.expiresAt) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'code missing or expired' })
          return true
        }
        if (record.clientId !== clientId || record.redirectUri !== redirectUri) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'client_id or redirect_uri mismatch' })
          return true
        }
        if (verifier.length < 43 || verifier.length > 128) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'PKCE code_verifier length must be 43..128' })
          return true
        }
        const computed = createHash('sha256').update(verifier).digest('base64url')
        if (!safeEqual(computed, record.codeChallenge)) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'PKCE code_verifier mismatch' })
          return true
        }
        grantCount += 1
        sendJson(res, 200, await issueTokens(clientId, record.scope, record.shortLived, false))
        return true
      }

      if (grantType === 'refresh_token') {
        const token = params.get('refresh_token') ?? ''
        const clientId = params.get('client_id') ?? ''
        const record = refreshTokens.get(token)
        if (!record || clientId === '' || record.clientId !== clientId) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'refresh_token invalid' })
          return true
        }
        if (!options.nonRotatingRefresh) {
          refreshTokens.delete(token)
        }
        refreshCount += 1
        sendJson(res, 200, await issueTokens(record.clientId, record.scope, record.shortLived, options.nonRotatingRefresh === true))
        return true
      }

      sendJson(res, 400, { error: 'unsupported_grant_type' })
      return true
    }

    return false
  }

  async function handleRequest(req: IncomingMessage, res: ServerResponse, reqUrl: URL): Promise<boolean> {
    if (await handleResourceRequest(req, res, reqUrl)) return true
    if (!options.getAuthBaseUrl) {
      return handleAuthRequest(req, res, reqUrl)
    }
    return false
  }

  return {
    defaultScope,
    wwwAuthenticateHeader,
    isAuthorized,
    checkAuthorization,
    handleRequest,
    handleResourceRequest,
    handleAuthRequest,
    getStateSummary: () => ({
      grantCount,
      refreshCount,
      tokenIssueCount,
      revoked,
      activeScope,
      requiredScope,
    }),
    revokeAll: () => {
      accessTokens.clear()
      refreshTokens.clear()
      revoked = true
    },
    expireAll: () => {
      for (const rec of accessTokens.values()) rec.expiresAt = 0
    },
    setRequiredScope: (scope: string | null) => {
      requiredScope = scope && scope.trim() !== '' ? scope.trim() : null
    },
  }
}
