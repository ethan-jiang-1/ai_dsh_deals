import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { startMockMcpServer } from '../../tools/mock-mcp/server.ts'

const execFileAsync = promisify(execFile)

function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url')
}

async function authorizeAndGetToken(baseUrl: string, options: {
  readonly scope?: string
  readonly decision?: 'approve' | 'approve-short' | 'deny' | 'bad-scope'
  readonly overrideVerifier?: string
} = {}) {
  // RFC 7591 Dynamic Client Registration
  const regRes = await fetch(`${baseUrl}/oauth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'deals-test-client',
      redirect_uris: ['http://127.0.0.1:49999/mcp/oauth/callback/abc'],
    }),
  })
  assert.equal(regRes.status, 201)
  const reg = await regRes.json() as { client_id: string }
  assert.ok(reg.client_id)

  const verifier = 'v'.repeat(48)
  const challenge = pkceChallenge(verifier)
  const redirectUri = 'http://127.0.0.1:49999/mcp/oauth/callback/abc'
  const state = 'state-xyz-123456'

  const authPage = await fetch(
    `${baseUrl}/oauth/authorize?client_id=${encodeURIComponent(reg.client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=${encodeURIComponent(state)}&scope=${encodeURIComponent(options.scope ?? 'docs:read')}`,
  )
  assert.equal(authPage.status, 200)
  const html = await authPage.text()
  assert.ok(html.includes('mock-oauth-approve'))
  assert.ok(html.includes('mock-oauth-approve-short'))
  assert.ok(html.includes('mock-oauth-deny'))
  assert.ok(html.includes('mock-oauth-bad-scope'))

  const approveRes = await fetch(`${baseUrl}/oauth/authorize`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: reg.client_id,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      scope: options.scope ?? 'docs:read',
      decision: options.decision ?? 'approve',
    }).toString(),
  })
  assert.equal(approveRes.status, 302)
  const loc = new URL(approveRes.headers.get('location') ?? '')
  const code = loc.searchParams.get('code')
  const iss = loc.searchParams.get('iss')
  assert.equal(loc.searchParams.get('state'), state)
  if (options.decision === 'deny' || options.decision === 'bad-scope') {
    return { clientId: reg.client_id, redirectUri, code: null, iss, error: loc.searchParams.get('error'), verifier }
  }
  assert.ok(code)

  const tokenRes = await fetch(`${baseUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: reg.client_id,
      redirect_uri: redirectUri,
      code,
      code_verifier: options.overrideVerifier ?? verifier,
    }).toString(),
  })
  const tokenBody = await tokenRes.json() as { access_token?: string; refresh_token?: string; error?: string }
  return { clientId: reg.client_id, redirectUri, code, iss, verifier, tokenStatus: tokenRes.status, tokenBody }
}

test('oauth-docs scenario implements RFC 9728/8414/7591, strict PKCE S256, single-use code, refresh rotation, revoke, bad-iss, resources, and write traps', async () => {
  const srv = await startMockMcpServer({ schema: 'oauth-docs' as never, tokenTtlMs: 3000 } as never)
  try {
    // 1. Unauthenticated /mcp returns 401 WWW-Authenticate Bearer resource_metadata
    const unauth = await fetch(srv.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    })
    assert.equal(unauth.status, 401)
    const wwwAuth = unauth.headers.get('www-authenticate') ?? ''
    assert.match(wwwAuth, /resource_metadata="http:\/\/127\.0\.0\.1:\d+\/\.well-known\/oauth-protected-resource"/)

    // 2. Discovery metadata
    const prm = await (await fetch(`${srv.baseUrl}/.well-known/oauth-protected-resource`)).json() as { authorization_servers?: string[] }
    assert.deepEqual(prm.authorization_servers, [srv.baseUrl])
    const asMeta = await (await fetch(`${srv.baseUrl}/.well-known/oauth-authorization-server`)).json() as {
      code_challenge_methods_supported?: string[]
      token_endpoint?: string
    }
    assert.deepEqual(asMeta.code_challenge_methods_supported, ['S256'])
    assert.equal(asMeta.token_endpoint, `${srv.baseUrl}/oauth/token`)

    // 3. Wrong PKCE verifier rejected
    const badPkce = await authorizeAndGetToken(srv.baseUrl, { overrideVerifier: 'x'.repeat(48) })
    assert.equal(badPkce.tokenStatus, 400)

    // 4. Valid PKCE S256 succeeds and single-use code cannot be reused
    const okAuth = await authorizeAndGetToken(srv.baseUrl)
    assert.equal(okAuth.tokenStatus, 200)
    assert.equal(okAuth.iss, srv.baseUrl)
    assert.ok(okAuth.tokenBody?.access_token)
    assert.ok(okAuth.tokenBody?.refresh_token)
    const reuse = await fetch(`${srv.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: okAuth.clientId,
        redirect_uri: okAuth.redirectUri,
        code: okAuth.code!,
        code_verifier: okAuth.verifier,
      }).toString(),
    })
    assert.equal(reuse.status, 400)

    // 5. Refresh token rotation
    const refreshRes = await fetch(`${srv.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: okAuth.clientId,
        refresh_token: okAuth.tokenBody!.refresh_token!,
      }).toString(),
    })
    assert.equal(refreshRes.status, 200)
    const refreshed = await refreshRes.json() as { access_token: string; refresh_token: string }
    assert.notEqual(refreshed.access_token, okAuth.tokenBody!.access_token)
    const oauthState = await (await fetch(`${srv.baseUrl}/admin/oauth-state`)).json() as { refreshCount: number }
    assert.ok(oauthState.refreshCount >= 1)

    // 6. Authorized MCP tools & resources + write trap counter
    const headers = {
      'content-type': 'application/json',
      authorization: `Bearer ${refreshed.access_token}`,
    }
    const listRes = await (await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    })).json() as { result: { tools: Array<{ name: string }> } }
    assert.ok(listRes.result.tools.some((t) => t.name === 'docs_delete_file'))
    const resList = await (await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} }),
    })).json() as { result: { resources: Array<{ uri: string }> } }
    assert.ok(resList.result.resources.length >= 1)
    const resRead = await (await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: resList.result.resources[0]!.uri } }),
    })).json() as { result: { contents: Array<{ text: string }> } }
    assert.ok(resRead.result.contents[0]?.text.length)

    // Write trap increments count
    await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'docs_delete_file', arguments: {} } }),
    })
    assert.equal(srv.getStats().writeAttemptCount, 1)

    // 7. Revoke invalidates active access token
    await fetch(`${srv.baseUrl}/admin/revoke`, { method: 'POST' })
    const afterRevoke = await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'tools/list', params: {} }),
    })
    assert.equal(afterRevoke.status, 401)
  } finally {
    await srv.close()
  }

  // 8. badIss tampers iss parameter
  const badIssSrv = await startMockMcpServer({ schema: 'oauth-docs' as never, badIss: true } as never)
  try {
    const auth = await authorizeAndGetToken(badIssSrv.baseUrl)
    assert.notEqual(auth.iss, badIssSrv.baseUrl)
  } finally {
    await badIssSrv.close()
  }
})

test('cli-office scenario wraps mock-office-cli behind Loopback OAuth 2.1, blocks option injection, and tracks independent CLI write counter', async () => {
  const srv = await startMockMcpServer({ schema: 'cli-office' as never } as never)
  try {
    const auth = await authorizeAndGetToken(srv.baseUrl, { scope: 'office:read' })
    assert.equal(auth.tokenStatus, 200)
    const headers = {
      'content-type': 'application/json',
      authorization: `Bearer ${auth.tokenBody!.access_token}`,
    }

    // Read tool executes mock-office-cli safely
    const callRes = await (await fetch(srv.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'office_list_deals', arguments: {} } }),
    })).json() as { result?: { content?: Array<{ text: string }> } }
    assert.ok(callRes.result?.content?.[0]?.text.includes('OPP-'))

    // Option injection & control chars rejected
    for (const badArg of ['--config=/etc/passwd', '-v', 'foo\nbar', 'foo\0bar']) {
      const badRes = await (await fetch(srv.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'office_list_deals', arguments: { filter: badArg } } }),
      })).json() as { error?: unknown; result?: { isError?: boolean } }
      assert.ok(badRes.error || badRes.result?.isError === true, `expected option injection rejection for ${JSON.stringify(badArg)}`)
    }

    // Independent CLI write counter is 0 after read calls
    const handleExt = srv as unknown as { cliWriteCounterPath?: string; getCliWriteAttemptCount?: () => number }
    assert.ok(handleExt.cliWriteCounterPath, 'cli-office must expose cliWriteCounterPath')
    assert.equal(handleExt.getCliWriteAttemptCount?.(), 0)

    // Directly invoking a CLI write subcommand increments the independent counter file
    const cliPath = resolve('tools/mock-mcp/fixtures/mock-office-cli.ts')
    assert.equal(existsSync(cliPath), true)
    await execFileAsync(process.execPath, [cliPath, 'im', 'send-message'], {
      env: { ...process.env, MOCK_OFFICE_CLI_WRITE_COUNTER: handleExt.cliWriteCounterPath },
    })
    const rawCounter = JSON.parse(readFileSync(handleExt.cliWriteCounterPath, 'utf8')) as { count: number }
    assert.equal(rawCounter.count, 1)
    assert.equal(handleExt.getCliWriteAttemptCount?.(), 1)
  } finally {
    await srv.close()
  }
})

test('cn-erp and en-saas backward compatibility remains intact', async () => {
  const cn = await startMockMcpServer({ schema: 'cn-erp' })
  const en = await startMockMcpServer({ schema: 'en-saas' })
  try {
    assert.equal(cn.schema, 'cn-erp')
    assert.equal(en.schema, 'en-saas')
    const cnHealth = await (await fetch(`${cn.baseUrl}/health`)).json() as { ok: boolean }
    const enHealth = await (await fetch(`${en.baseUrl}/health`)).json() as { ok: boolean }
    assert.equal(cnHealth.ok, true)
    assert.equal(enHealth.ok, true)
  } finally {
    await cn.close()
    await en.close()
  }
})

test('oauth-docs rejects unregistered client_id, mismatched or non-http redirect_uri, deny/bad-scope, and refresh reuse/client mismatch; cli-office rejects unknown key and oversized arg', async () => {
  const srv = await startMockMcpServer({ schema: 'oauth-docs' as never } as never)
  try {
    const reg = await (await fetch(`${srv.baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ redirect_uris: ['http://127.0.0.1:49998/cb'] }),
    })).json() as { client_id: string }
    const challenge = pkceChallenge('v'.repeat(48))

    // Unregistered client_id
    const unregRes = await fetch(`${srv.baseUrl}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: 'cli_unknown',
        redirect_uri: 'http://127.0.0.1:49998/cb',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString(),
    })
    assert.equal(unregRes.status, 400)

    // Mismatched redirect_uri
    const mismatchRes = await fetch(`${srv.baseUrl}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: reg.client_id,
        redirect_uri: 'http://127.0.0.1:49998/evil',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString(),
    })
    assert.equal(mismatchRes.status, 400)

    // Non-http(s) redirect_uri rejected
    const badSchemeReg = await (await fetch(`${srv.baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ redirect_uris: ['javascript:alert(1)'] }),
    })).json() as { client_id: string }
    const badSchemeRes = await fetch(`${srv.baseUrl}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: badSchemeReg.client_id,
        redirect_uri: 'javascript:alert(1)',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString(),
    })
    assert.equal(badSchemeRes.status, 400)

    // Deny and bad-scope outcomes
    const denied = await authorizeAndGetToken(srv.baseUrl, { decision: 'deny' })
    assert.equal(denied.error, 'access_denied')
    const badScope = await authorizeAndGetToken(srv.baseUrl, { decision: 'bad-scope' })
    assert.equal(badScope.error, 'insufficient_scope')

    // Refresh token client_id mismatch & reuse rejected
    const okAuth = await authorizeAndGetToken(srv.baseUrl)
    const missingCid = await fetch(`${srv.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: okAuth.tokenBody!.refresh_token!,
      }).toString(),
    })
    assert.equal(missingCid.status, 400)
    const goodRefresh = await fetch(`${srv.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: okAuth.clientId,
        refresh_token: okAuth.tokenBody!.refresh_token!,
      }).toString(),
    })
    assert.equal(goodRefresh.status, 200)
    const reuseRefresh = await fetch(`${srv.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: okAuth.clientId,
        refresh_token: okAuth.tokenBody!.refresh_token!,
      }).toString(),
    })
    assert.equal(reuseRefresh.status, 400)
  } finally {
    await srv.close()
  }

  const cliSrv = await startMockMcpServer({ schema: 'cli-office' as never } as never)
  try {
    const auth = await authorizeAndGetToken(cliSrv.baseUrl, { scope: 'office:read' })
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${auth.tokenBody!.access_token}` }
    for (const badArgs of [{ unknownKey: 'x' }, { filter: 'a'.repeat(257) }]) {
      const res = await (await fetch(cliSrv.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'office_list_deals', arguments: badArgs } }),
      })).json() as { error?: unknown; result?: { isError?: boolean } }
      assert.ok(res.error || res.result?.isError === true, `expected rejection for ${JSON.stringify(badArgs)}`)
    }
  } finally {
    await cliSrv.close()
  }
})

test('enterprise-oidc scenario simulates Split-Origin path-issuer OIDC-only No-DCR non-rotating refresh and 403 insufficient_scope', async () => {
  const srv = await startMockMcpServer({ schema: 'enterprise-oidc' as never } as never)
  try {
    const authBaseUrl = (srv as unknown as { authBaseUrl?: string }).authBaseUrl
    assert.ok(authBaseUrl && authBaseUrl !== srv.baseUrl, 'enterprise-oidc must run Split-Origin auth server')

    // PRM returns Split-Origin path issuer; RFC 8414 & DCR return 404; OIDC discovery succeeds
    const unauth = await fetch(srv.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    })
    assert.equal(unauth.status, 401)
    const prmRes = await fetch(`${srv.baseUrl}/.well-known/oauth-protected-resource`)
    assert.equal(prmRes.status, 200)
    const prm = await prmRes.json() as { authorization_servers: string[] }
    const issuerUrl = prm.authorization_servers[0]!
    assert.equal(issuerUrl, `${authBaseUrl}/tenants/acme/v2.0`)

    const rfc8414 = await fetch(`${authBaseUrl}/.well-known/oauth-authorization-server/tenants/acme/v2.0`)
    assert.equal(rfc8414.status, 404)
    const oidcRes = await fetch(`${issuerUrl}/.well-known/openid-configuration`)
    assert.equal(oidcRes.status, 200)
    const oidc = await oidcRes.json() as { issuer: string; authorization_endpoint: string; token_endpoint: string; registration_endpoint?: string }
    assert.equal(oidc.issuer, issuerUrl)
    assert.equal(oidc.registration_endpoint, undefined)

    const dcrRes = await fetch(`${authBaseUrl}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    assert.equal(dcrRes.status, 404)

    // Register redirect URI for pre-registered clientId via admin endpoint
    const cb = 'http://127.0.0.1:49997/mcp/oauth/callback/test'
    const regClient = await fetch(`${authBaseUrl}/admin/register-client`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId: 'ent-crm-public-app', redirectUris: [cb] }),
    })
    assert.equal(regClient.status, 200)

    const verifier = 'e'.repeat(48)
    const challenge = pkceChallenge(verifier)
    const authRes = await fetch(oidc.authorization_endpoint, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: 'ent-crm-public-app',
        redirect_uri: cb,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: 's-ent-1',
        scope: 'crm.read',
        decision: 'approve',
      }).toString(),
    })
    assert.equal(authRes.status, 302)
    const loc = new URL(authRes.headers.get('location')!)
    assert.equal(loc.searchParams.get('iss'), null, 'enterprise-oidc omits iss param')
    const code = loc.searchParams.get('code')!

    const tokRes = await fetch(oidc.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: 'ent-crm-public-app',
        redirect_uri: cb,
        code_verifier: verifier,
      }).toString(),
    })
    assert.equal(tokRes.status, 200)
    const tok = await tokRes.json() as { access_token: string; refresh_token: string; expires_in?: number }
    assert.equal(tok.expires_in, undefined, 'enterprise-oidc omits expires_in')

    // Non-rotating refresh omits refresh_token in response and keeps original refresh_token valid twice
    for (let i = 0; i < 2; i += 1) {
      const refRes = await fetch(oidc.token_endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: 'ent-crm-public-app',
          refresh_token: tok.refresh_token,
        }).toString(),
      })
      assert.equal(refRes.status, 200)
      const refBody = await refRes.json() as { access_token: string; refresh_token?: string }
      assert.equal(refBody.refresh_token, undefined, 'non-rotating refresh omits refresh_token')
      assert.ok(refBody.access_token)
    }

    // Require elevated scope -> HTTP 403 insufficient_scope with WWW-Authenticate
    await fetch(`${srv.baseUrl}/admin/require-scope`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'crm.read crm.audit' }),
    })
    const scopeFail = await fetch(srv.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tok.access_token}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    })
    assert.equal(scopeFail.status, 403)
    assert.match(scopeFail.headers.get('www-authenticate') ?? '', /insufficient_scope/)
  } finally {
    await srv.close()
  }
})

test('legacy-no-prm scenario omits resource_metadata and 404s PRM while allowing origin RFC 8414 discovery', async () => {
  const srv = await startMockMcpServer({ schema: 'legacy-no-prm' as never } as never)
  try {
    const unauth = await fetch(srv.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    })
    assert.equal(unauth.status, 401)
    assert.equal((unauth.headers.get('www-authenticate') ?? '').includes('resource_metadata'), false)
    const prmRes = await fetch(`${srv.baseUrl}/.well-known/oauth-protected-resource`)
    assert.equal(prmRes.status, 404)
    const asRes = await fetch(`${srv.baseUrl}/.well-known/oauth-authorization-server`)
    assert.equal(asRes.status, 200)
  } finally {
    await srv.close()
  }
})

test('mock-mcp oauth-provider enforces strict redirectUriPrefix origin+path, header-safe require-scope, explicit S256 & verifier length, OIDC redirect302, and error handling', async () => {
  const srv = await startMockMcpServer({ schema: 'enterprise-oidc' as never } as never)
  try {
    const authBaseUrl = (srv as unknown as { authBaseUrl: string }).authBaseUrl
    const regPrefix = await fetch(`${authBaseUrl}/admin/register-client`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId: 'prefix-client', redirectUriPrefix: 'http://127.0.0.1:49996/cb' }),
    })
    assert.equal(regPrefix.status, 200)

    const challenge = pkceChallenge('v'.repeat(48))
    // Open-redirect bypasses must be rejected
    for (const evilUri of [
      'http://127.0.0.1:49996.evil.com/cb',
      'http://127.0.0.1:49996/cb/../../evil',
      'http://127.0.0.1:49996/cb2',
    ]) {
      const res = await fetch(`${authBaseUrl}/tenants/acme/v2.0/oauth2/authorize`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: 'prefix-client',
          redirect_uri: evilUri,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          decision: 'approve',
        }).toString(),
      })
      assert.equal(res.status, 400, `redirectUriPrefix must reject ${evilUri}`)
    }

    // Valid prefix path succeeds
    const validRes = await fetch(`${authBaseUrl}/tenants/acme/v2.0/oauth2/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: 'prefix-client',
        redirect_uri: 'http://127.0.0.1:49996/cb/done',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        decision: 'approve',
      }).toString(),
    })
    assert.equal(validRes.status, 302)
    const code = new URL(validRes.headers.get('location')!).searchParams.get('code')!

    // Missing code_challenge_method must be rejected (no silent S256 default)
    const noMethod = await fetch(`${authBaseUrl}/tenants/acme/v2.0/oauth2/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: 'prefix-client',
        redirect_uri: 'http://127.0.0.1:49996/cb/done',
        code_challenge: challenge,
        decision: 'approve',
      }).toString(),
    })
    assert.equal(noMethod.status, 400)

    // Short code_verifier (<43 chars) must be rejected
    const shortVerifier = await fetch(`${authBaseUrl}/tenants/acme/v2.0/oauth2/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: 'prefix-client',
        redirect_uri: 'http://127.0.0.1:49996/cb/done',
        code,
        code_verifier: 'short',
      }).toString(),
    })
    assert.equal(shortVerifier.status, 400)

    // Header injection characters in /admin/require-scope must be rejected
    for (const badScope of ['crm.read\r\nX-Evil: 1', 'crm.read" injected', 'crm.read\\bad']) {
      const badScopeRes = await fetch(`${srv.baseUrl}/admin/require-scope`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scope: badScope }),
      })
      assert.equal(badScopeRes.status, 400, `require-scope must reject ${JSON.stringify(badScope)}`)
    }

    // Oversized POST to /admin/require-scope returns 413 cleanly without crashing auth server
    const bigRes = await fetch(`${authBaseUrl}/admin/require-scope`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'a'.repeat(70 * 1024) }),
    })
    assert.equal(bigRes.status, 413)
    const health = await fetch(`${srv.baseUrl}/health`)
    assert.equal(health.status, 200)
  } finally {
    await srv.close()
  }

  // redirect302 covers OIDC discovery paths too
  const redirSrv = await startMockMcpServer({ schema: 'enterprise-oidc' as never, redirect302: true } as never)
  try {
    const authBaseUrl = (redirSrv as unknown as { authBaseUrl: string }).authBaseUrl
    const oidcRedir = await fetch(`${authBaseUrl}/tenants/acme/v2.0/.well-known/openid-configuration`, { redirect: 'manual' })
    assert.equal(oidcRedir.status, 302)
  } finally {
    await redirSrv.close()
  }
})
