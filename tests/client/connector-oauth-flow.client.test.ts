import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOAuthCommitServerPayload,
  createConnectorOAuthFlowActions,
  deriveOAuthWizardAfterProbe,
  safeRenderConnectorAccountSlot,
  type OAuthWizardStageState,
} from '../../packages/dsh-deals-butler/src/client/connector-oauth-flow.ts'

test('stageOAuthWizardLive blocks plaintext secrets in clientId and scope locally before fetch', async () => {
  let fetchCalls = 0
  let lastError: string | null = null
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async () => {
    fetchCalls += 1
    return new Response(JSON.stringify({ ok: false }), { status: 500 })
  }) as typeof fetch
  try {
    const actions = createConnectorOAuthFlowActions({
      getPending: () => null,
      getOAuthWizard: () => null,
      getDraft: () => ({ serverName: 'ent_crm', displayName: '企业客户系统', url: 'https://crm.example.com/v1/mcp' }),
      getWizardEpoch: () => 1,
      bumpWizardEpoch: () => 1,
      bumpRuntimeEpoch: () => {},
      applyRuntime: () => {},
      patchState: (patch) => {
        if (patch.hostActionError !== undefined) lastError = patch.hostActionError
      },
      normalizeError: (err) => String(err),
    })

    const badClientId = await actions.stageOAuthWizardLive({
      serverName: 'ent_crm',
      url: 'https://crm.example.com/v1/mcp',
      clientId: 'sk-live-secret123456',
    })
    assert.equal(badClientId.ok, false)
    assert.equal(badClientId.code, 'PLAINTEXT_SECRET')
    assert.ok(lastError)

    const badScope = await actions.stageOAuthWizardLive({
      serverName: 'ent_crm',
      url: 'https://crm.example.com/v1/mcp',
      clientId: 'ent-crm-public-app',
      scope: 'ghp_1234567890abcdef1234567890abcdef1234',
    })
    assert.equal(badScope.ok, false)
    assert.equal(badScope.code, 'PLAINTEXT_SECRET')
    assert.equal(fetchCalls, 0, 'plaintext secret must trigger 0 fetch calls')
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('deriveOAuthWizardAfterProbe keeps scopes_supported out of scope; buildOAuthCommitServerPayload and safeRenderConnectorAccountSlot enforce contracts', () => {
  const derived = deriveOAuthWizardAfterProbe({
    ok: true,
    authRequired: true,
    authMode: 'oauth',
    serverName: 'ent_crm',
    displayName: '企业客户系统',
    url: 'https://crm.example.com/v1/mcp',
    suggestedCredentialKey: 'deals-ent-crm-12345678',
    suggestedCallbackPath: '/mcp/oauth/callback/abc',
    oauthDiscovery: {
      authorizationServer: 'https://login.example.com/t1',
      authorizationEndpoint: 'https://login.example.com/t1/authorize',
      tokenEndpoint: 'https://login.example.com/t1/token',
      dcrSupported: false,
      discoveryKind: 'oidc',
      scopes: [],
      supportedScopes: ['crm.read', 'offline_access'],
    } as {
      authorizationServer: string
      authorizationEndpoint: string
      tokenEndpoint: string
      dcrSupported: boolean
      discoveryKind: 'oidc'
      scopes: string[]
      supportedScopes: string[]
    },
  }, { serverName: 'ent_crm', displayName: '企业客户系统', url: 'https://crm.example.com/v1/mcp' })
  assert.ok(derived)
  assert.equal(derived.scope, undefined, 'scopes_supported must NOT auto-populate scope')
  assert.equal(derived.suggestedCallbackPath, '/mcp/oauth/callback/abc')

  const payload = buildOAuthCommitServerPayload({
    ...derived,
    clientId: 'ent-crm-public-app',
    scope: 'crm.read',
  })
  assert.equal(payload.authMode, 'oauth')
  assert.deepEqual(payload.oauth, {
    credentialKey: 'deals-ent-crm-12345678',
    clientId: 'ent-crm-public-app',
    scope: 'crm.read',
  })

  // safeRenderConnectorAccountSlot returns null on empty key or throwing renderer
  assert.equal(safeRenderConnectorAccountSlot(() => { throw new Error('boom') }, 'mcp:ent_crm', 'section'), null)
  assert.equal(safeRenderConnectorAccountSlot(() => 'ok', '   ', 'status'), null)
  assert.equal(safeRenderConnectorAccountSlot(() => 'slot-node', 'mcp:ent_crm', 'section'), 'slot-node')
})

test('stageOAuthWizardLive handles happy path, explicit empty-string clearing, ACTION_IN_FLIGHT, INVALID_OAUTH_STAGE, NETWORK_ERROR, and wizardEpoch race', async () => {
  const prevFetch = globalThis.fetch
  const capturedBodies: Array<Record<string, unknown>> = []
  let pending: string | null = null
  let epoch = 1
  let wizard: OAuthWizardStageState | null = {
    step: 'discovered',
    serverName: 'ent_crm',
    displayName: '企业客户系统',
    url: 'https://crm.example.com/v1/mcp',
    accountKey: 'mcp:ent_crm',
    credentialKey: 'deals-ent-crm-12345678',
    clientId: 'old-client-id',
    scope: 'old.scope',
  }
  let appliedRuntime = false
  let lastStatus: { kind: string; action: string; code?: string } | null = null
  let releaseDelayed!: (value: Response) => void

  const actions = createConnectorOAuthFlowActions({
    getPending: () => pending,
    getOAuthWizard: () => wizard,
    getDraft: () => ({ serverName: '', displayName: '', url: '' }),
    getWizardEpoch: () => epoch,
    bumpWizardEpoch: () => { epoch += 1; return epoch },
    bumpRuntimeEpoch: () => {},
    applyRuntime: () => { appliedRuntime = true },
    patchState: (patch) => {
      if (patch.hostActionPending !== undefined) pending = patch.hostActionPending
      if (patch.oauthWizard !== undefined) wizard = patch.oauthWizard
      if (patch.hostActionStatus !== undefined) lastStatus = patch.hostActionStatus
    },
    normalizeError: (err) => String(err),
  })

  try {
    // 1. Happy path + explicit empty-string clearing overrides stale clientId/scope
    globalThis.fetch = (async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      capturedBodies.push(body)
      return new Response(JSON.stringify({
        ok: true,
        accountKey: 'mcp:ent_crm',
        server: {
          serverName: 'ent_crm',
          displayName: '企业客户系统',
          transport: 'streamable-http',
          url: 'https://crm.example.com/v1/mcp',
          authMode: 'oauth',
          oauth: { credentialKey: 'deals-ent-crm-12345678' },
          enabled: true,
          status: 'waiting-authorization',
          managed: true,
          toolLoading: 'eager',
        },
        runtime: { servers: [], liveTools: [], quarantinedServers: [], policy: null, mapping: null, remoteCacheMeta: null, sessionExcludedServers: [], history: { canUndo: false, historyCount: 0, lastSavedAt: null } },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }) as typeof fetch

    const okRes = await actions.stageOAuthWizardLive({ clientId: '', scope: '' })
    assert.equal(okRes.ok, true)
    assert.equal(appliedRuntime, true)
    assert.equal(wizard?.step, 'staged')
    assert.equal(wizard?.clientId, undefined, 'explicit empty string must clear stale clientId')
    assert.equal(wizard?.scope, undefined, 'explicit empty string must clear stale scope')
    assert.equal(Object.hasOwn(capturedBodies[0]!, 'clientId'), false, 'cleared clientId must not be sent as stale old-client-id')
    assert.equal(Object.hasOwn(capturedBodies[0]!, 'scope'), false, 'cleared scope must not be sent as stale old.scope')

    // 2. ACTION_IN_FLIGHT
    pending = 'probe'
    const busyRes = await actions.stageOAuthWizardLive({ clientId: 'new-id' })
    assert.equal(busyRes.ok, false)
    assert.equal(busyRes.code, 'ACTION_IN_FLIGHT')
    pending = null

    // 3. INVALID_OAUTH_STAGE
    wizard = null
    const invalidRes = await actions.stageOAuthWizardLive()
    assert.equal(invalidRes.ok, false)
    assert.equal(invalidRes.code, 'INVALID_OAUTH_STAGE')

    // 4. NETWORK_ERROR
    globalThis.fetch = (async () => { throw new Error('ECONNRESET') }) as typeof fetch
    const netRes = await actions.stageOAuthWizardLive({ serverName: 'ent_crm', url: 'https://crm.example.com/v1/mcp' })
    assert.equal(netRes.ok, false)
    assert.equal(netRes.code, 'NETWORK_ERROR')
    assert.equal((lastStatus as { code?: string } | null)?.code, 'NETWORK_ERROR')

    // 5. wizardEpoch stale race does not overwrite newer wizard state
    appliedRuntime = false
    globalThis.fetch = (() => new Promise<Response>((resolve) => { releaseDelayed = resolve })) as typeof fetch
    const inflight = actions.stageOAuthWizardLive({ serverName: 'ent_crm', url: 'https://crm.example.com/v1/mcp' })
    epoch += 1
    wizard = {
      step: 'discovered',
      serverName: 'other_srv',
      displayName: 'Other',
      url: 'https://other.example.com/mcp',
      accountKey: 'mcp:other_srv',
    }
    releaseDelayed(new Response(JSON.stringify({
      ok: true,
      runtime: { servers: [], liveTools: [], quarantinedServers: [], policy: null, mapping: null, remoteCacheMeta: null, sessionExcludedServers: [], history: { canUndo: false, historyCount: 0, lastSavedAt: null } },
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    await inflight
    assert.equal(appliedRuntime, false, 'stale response must not apply runtime')
    assert.equal(wizard?.serverName, 'other_srv', 'stale response must not overwrite newer wizard')
    assert.equal(pending, null)
  } finally {
    globalThis.fetch = prevFetch
  }
})
