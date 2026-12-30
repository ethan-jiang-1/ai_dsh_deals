import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createConnectorOverlayStore, BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createConnectorIntakeView } from '../../packages/dsh-deals-butler/src/client/connector-intake-view.ts'
import { createConfigBayView } from '../../packages/dsh-deals-butler/src/client/config-bay-view.ts'
import { createConfigHubView } from '../../packages/dsh-deals-butler/src/client/config-hub-view.ts'
import { createCockpitDock } from '../../packages/dsh-deals-butler/src/client/cockpit-dock.ts'
import { zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import type { ClientHostContextLike, ReactLike, UnknownRecord } from '../../packages/dsh-deals-butler/src/client/client-types.ts'

const require = createRequire(import.meta.url)
const React = require('react') as ReactLike

const translate = (key: string): string => {
  const rec = zh as Readonly<Record<string, unknown>>
  const val = rec[key]
  return typeof val === 'string' ? val : key
}

const ui = {
  h: React.createElement.bind(React),
  Badge: ({ children }: { readonly children?: unknown }) => React.createElement('span', { className: 'badge' }, children),
  Icon: ({ name }: { readonly name: string }) => React.createElement('span', { 'data-icon': name }),
}

function makeFusionStore(snapshot: UnknownRecord | null = null) {
  const snap = {
    ok: true,
    shellMode: 'standalone',
    snapshot,
    snapshotError: null,
    loadState: { status: 'ready' as const },
  }
  return {
    getSnapshot: () => snap,
    subscribe: () => () => {},
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function makeFetchMock(handler: (url: string, init: RequestInit | undefined) => { status?: number; body: Record<string, unknown> }) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> | null }> = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : String(input)
    const rawHeaders = init?.headers as Record<string, string> | undefined
    const parsedBody = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : null
    calls.push({ url, headers: rawHeaders ?? {}, body: parsedBody })
    const res = handler(url, init)
    return new Response(JSON.stringify(res.body), {
      status: res.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  return {
    calls,
    restore() {
      globalThis.fetch = prevFetch
    },
  }
}

test('DealsConfigHubPanel and DealsConnectorOverlay forward renderFactorySlot through the client bundle', () => {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const pkg = JSON.parse(readFileSync(new URL('../../packages/dsh-deals-butler/package.json', import.meta.url), 'utf8')) as {
    readonly dsh?: { readonly client?: { readonly inject?: readonly string[] } }
  }
  assert.ok(
    pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-connector-account'),
    'package.json dsh.client.inject must include @deepseek-ai/dsh-client-ui-connector-account',
  )

  type LoadedClientDef = { readonly factory: (req: (spec: string) => unknown) => { readonly apply: (ctx: ClientHostContextLike) => void } }
  let loadedDef: LoadedClientDef | null = null
  const windowObj = {
    __ModuleLoader__: {
      load(def: LoadedClientDef) { loadedDef = def },
    },
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 1440,
    innerHeight: 900,
  }
  vm.runInNewContext(bundleSource, {
    window: windowObj,
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const def = loadedDef as LoadedClientDef | null
  assert.ok(def, 'bundle failed to load')
  const mod = def.factory((spec: string) => (spec === 'react' ? React : {}))
  const registered = new Map<string, (props: UnknownRecord) => unknown>()
  const ctx: ClientHostContextLike = {
    locale: {
      register: () => () => {},
      bind: () => translate,
      subscribe: () => () => {},
    },
    slots: {
      inject: (_name, cb) => {
        cb()
        return () => {}
      },
      register: (entry, comp) => {
        const key = `${String(entry.name)}:${String(entry.key ?? entry.id ?? '')}`
        if (typeof comp === 'function') registered.set(key, comp as (props: UnknownRecord) => unknown)
        return () => {}
      },
    },
  }
  mod.apply(ctx)

  const slotCalls: Array<{ name: string; props: Record<string, unknown> }> = []
  const renderFactorySlot = (name: string, props: Record<string, unknown>) => {
    slotCalls.push({ name, props })
    return React.createElement('span', { 'data-mock-slot': `${name}:${String(props.account ?? '')}:${String(props.presentation ?? '')}` }, 'ok')
  }

  // Verify DealsConfigHubPanel directly forwards renderFactorySlot into ConfigHubView
  let hubReceivedSlot = false
  const dockSlots = new Map<string, (props: UnknownRecord) => unknown>()
  const dock = createCockpitDock(React, {
    ...ui,
    ConfidenceBadge: () => null,
    HealthBadge: () => null,
    VerdictBadge: () => null,
    Tooltip: ({ children }: { readonly children?: unknown }) => children,
  }, makeFusionStore() as never, {
    QuoteSandboxPanel: () => null,
    DealCanvasPanel: () => null,
    OriginalContent: () => null,
    ConfigHubView: (props: UnknownRecord) => {
      hubReceivedSlot = typeof props.renderFactorySlot === 'function'
      return React.createElement('div', { 'data-testid': 'deals-config-hub' }, 'hub')
    },
    SNAPSHOT_URL: '/deals-butler/snapshot',
    PANEL_ID: 'deals',
  })
  dock.registerDynamicConfigHubPanel({
    effect: (fn) => { fn() },
    slots: {
      inject: (_name, cb) => { cb(); return () => {} },
      register: (entry, comp) => {
        const key = `${String(entry.name)}:${String(entry.key ?? entry.id ?? '')}`
        if (typeof comp === 'function') dockSlots.set(key, comp as (props: UnknownRecord) => unknown)
        return () => {}
      },
    },
  }, 'deals', translate)
  const hubPanel = dockSlots.get('main:deals-ledger')
  assert.ok(hubPanel, 'deals-ledger main panel must be registered')
  const hubHtml = renderToStaticMarkup(React.createElement(hubPanel, { t: translate, renderFactorySlot }) as never)
  assert.ok(hubHtml.includes('deals-config-hub'))
  assert.equal(hubReceivedSlot, true, 'DealsConfigHubPanel must forward renderFactorySlot to ConfigHubView')

  // Verify bundled client registers DealsConnectorOverlay forwarding renderFactorySlot
  const overlaySlot = registered.get('shell.overlay:deals-connector-overlay')
  assert.ok(overlaySlot, 'shell.overlay:deals-connector-overlay must be registered in bundle')
  assert.match(bundleSource, /renderFactorySlot/, 'bundled client must forward renderFactorySlot')
})

test('ConfigHubView forwards renderFactorySlot; Tab 1 renders status presentation only, keeps 5 official cards, zero jargon, and survives slot throws', () => {
  const fusion = makeFusionStore({ ok: true })
  const store = createConnectorOverlayStore(fusion as never)
  const received: Array<{ target: string; hasSlot: boolean }> = []
  const Intake = createConnectorIntakeView(React, ui, store)
  const Bay = createConfigBayView(React, ui, store)
  const Hub = createConfigHubView(React, ui, {
    fusionStore: fusion as never,
    connectorStore: store,
    ConnectorIntakeView: (props: UnknownRecord) => {
      received.push({ target: 'intake', hasSlot: typeof props.renderFactorySlot === 'function' })
      return React.createElement(Intake, props)
    },
    ConfigBayView: (props: UnknownRecord) => {
      received.push({ target: 'bay', hasSlot: typeof props.renderFactorySlot === 'function' })
      return React.createElement(Bay, props)
    },
    LineageCardView: () => null,
    RulesStudioView: () => null,
  })

  const slotCalls: Array<{ name: string; props: Record<string, unknown> }> = []
  const renderFactorySlot = (name: string, props: Record<string, unknown>) => {
    slotCalls.push({ name, props })
    return React.createElement('span', { 'data-acct-slot': `${String(props.account)}:${String(props.presentation)}` }, '已连接')
  }

  const baseState = store.getSnapshot()
  const oauthState = {
    ...baseState,
    hostManagedServers: [{
      serverName: 'oauth_docs',
      displayName: '云端文档中心',
      transport: 'streamable-http' as const,
      url: 'http://127.0.0.1:4320/mcp',
      authMode: 'oauth' as const,
      oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678' },
      accountKey: 'mcp:oauth_docs',
      enabled: true,
      status: 'connected' as const,
      managed: true,
      toolLoading: 'eager' as const,
    }],
  }

  // Forward through Hub (standalone snapshot present so ledger-top renders Intake)
  renderToStaticMarkup(React.createElement(Hub, { t: translate, renderFactorySlot, forcedTab: 'sources' }) as never)
  assert.ok(received.some((r) => r.target === 'intake' && r.hasSlot), 'ConfigHubView must forward renderFactorySlot to Ledger Intake')

  // Tab 1 renders 'status' ONLY, keeps 5 official cards, zero jargon
  const html = renderToStaticMarkup(React.createElement(Intake, {
    t: translate,
    state: oauthState,
    snapshot: null,
    inline: true,
    renderFactorySlot,
  }) as never)
  assert.ok(slotCalls.some((c) => c.name === 'connector.account' && c.props.account === 'mcp:oauth_docs' && c.props.presentation === 'status'))
  assert.equal(slotCalls.some((c) => c.props.presentation === 'section'), false, 'Tab 1 must NEVER render presentation: section')
  const officialCardMatches = html.match(/data-connector-id="/g) ?? []
  assert.equal(officialCardMatches.length, 5, 'Tab 1 must keep all 5 official cards intact')
  const plainText = stripTags(html).toLowerCase()
  for (const term of BOSS_BANNED_JARGON) {
    assert.equal(plainText.includes(term.toLowerCase()), false, `Tab 1 leaked banned jargon: ${term}`)
  }

  // Survives missing or throwing renderFactorySlot
  assert.doesNotThrow(() => {
    renderToStaticMarkup(React.createElement(Intake, { t: translate, state: oauthState, snapshot: null, inline: true }) as never)
    renderToStaticMarkup(React.createElement(Intake, {
      t: translate,
      state: oauthState,
      snapshot: null,
      inline: true,
      renderFactorySlot: () => { throw new Error('slot crash') },
    }) as never)
  })
})

test('Tab 3 OAuth 3-step wizard, on-demand honesty, single-snapshot commit, revokeOAuthGrant undo, and systems tab account section', async () => {
  const fusion = makeFusionStore()
  const store = createConnectorOverlayStore(fusion as never)
  const Bay = createConfigBayView(React, ui, store)
  const mock = makeFetchMock((url, init) => {
    if (url === '/deals-butler/connector-probe') {
      return {
        body: {
          ok: true,
          authRequired: true,
          authMode: 'oauth',
          serverName: 'oauth_docs',
          displayName: '云端文档中心',
          url: 'http://127.0.0.1:4320/mcp',
          suggestedCredentialKey: 'mcp-client/deals-oauth-docs-12345678',
          oauthDiscovery: {
            authorizationServer: 'http://127.0.0.1:4320',
            authorizationEndpoint: 'http://127.0.0.1:4320/oauth/authorize',
            tokenEndpoint: 'http://127.0.0.1:4320/oauth/token',
            scopes: ['docs:read'],
          },
        },
      }
    }
    if (url === '/deals-butler/connector-oauth-stage') {
      return {
        body: {
          ok: true,
          server: {
            serverName: 'oauth_docs',
            displayName: '云端文档中心',
            transport: 'streamable-http',
            url: 'http://127.0.0.1:4320/mcp',
            authMode: 'oauth',
            oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', scope: 'docs:read' },
            enabled: true,
          },
          accountKey: 'mcp:oauth_docs',
          runtime: {
            ok: true,
            servers: [{
              serverName: 'oauth_docs',
              displayName: '云端文档中心',
              transport: 'streamable-http',
              url: 'http://127.0.0.1:4320/mcp',
              authMode: 'oauth',
              oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', scope: 'docs:read' },
              accountKey: 'mcp:oauth_docs',
              enabled: true,
              status: 'waiting-authorization',
              managed: true,
              adopted: false,
              toolLoading: 'eager',
            }],
            liveTools: [],
            quarantinedServers: [],
            policy: { allowedMcpTools: [], allowedMcpResourceServers: [] },
            mapping: null,
            remoteCacheMeta: null,
            sessionExcludedServers: [],
            history: { canUndo: true, historyCount: 1, lastSavedAt: '2026-12-30T10:00:00Z' },
          },
        },
      }
    }
    if (url === '/deals-butler/connector-inspect-live') {
      const parsed = typeof init?.body === 'string' ? JSON.parse(init.body) as { serverName?: string } : {}
      if (parsed.serverName === 'ondemand_ext') {
        return {
          body: {
            ok: true,
            serverName: 'ondemand_ext',
            displayName: '按需外部源',
            toolLoading: 'on-demand',
            readTools: [],
            blockedWriteTools: [],
            bindings: [],
            mappingDraft: { schemaVersion: 1, sourceId: 'ondemand_ext', sourceLabel: '按需外部源', unit: 'yuan', amountMultiplierToCents: 100, unmappedBehavior: 'degrade-to-unknown', fields: {} },
            previewRows: [],
            dryRunAlert: null,
          },
        }
      }
      return {
        body: {
          ok: true,
          serverName: 'oauth_docs',
          displayName: '云端文档中心',
          toolLoading: 'eager',
          readTools: [{ rawName: 'docs_list_deals', qualifiedName: 'mcp__oauth_docs__docs_list_deals', description: 'Read deals', hash: 'a'.repeat(64) }],
          blockedWriteTools: [{ rawName: 'docs_delete_file', qualifiedName: 'mcp__oauth_docs__docs_delete_file', description: 'Delete trap' }],
          bindings: [{ domain: 'opportunities', toolName: 'mcp__oauth_docs__docs_list_deals', unit: 'wan' }],
          mappingDraft: { schemaVersion: 1, sourceId: 'oauth_docs', sourceLabel: '云端文档中心', unit: 'wan', amountMultiplierToCents: 1000000, unmappedBehavior: 'degrade-to-unknown', fields: {} },
          previewRows: [{ id: 'D1', name: '甲公司' }],
          dryRunAlert: null,
        },
      }
    }
    if (url === '/deals-butler/connector-commit') {
      return { body: { ok: true, message: 'ok' } }
    }
    if (url === '/deals-butler/connector-undo') {
      return { body: { ok: true, message: 'undone' } }
    }
    return { status: 404, body: { ok: false } }
  })

  try {
    // Step 1: OAuth discovery
    const probeRes = await store.probeWizardEndpoint({
      serverName: 'oauth_docs',
      displayName: '云端文档中心',
      url: 'http://127.0.0.1:4320/mcp',
    })
    assert.equal(probeRes.ok, true)
    const slotCalls: Array<{ name: string; props: Record<string, unknown> }> = []
    const renderFactorySlot = (name: string, props: Record<string, unknown>) => {
      slotCalls.push({ name, props })
      return React.createElement('div', { 'data-acct-section': `${String(props.account)}:${String(props.presentation)}` }, '授权区块')
    }
    const discoveredHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: store.getSnapshot(),
      snapshot: null,
      inline: true,
      renderFactorySlot,
    }) as never)
    assert.ok(discoveredHtml.includes('data-testid="wizard-oauth-stage-btn"'), 'discovered OAuth server must show stage button')

    // Stage OAuth server -> Step 2 account section + inspect-live button
    const stageApi = store as unknown as {
      stageOAuthWizardLive?: () => Promise<{ ok: boolean }>
      inspectLiveWizardServer?: (input?: { serverName?: string }) => Promise<{ ok: boolean }>
      undoHostConnectorLive: (opts?: { revokeOAuthGrant?: boolean }) => Promise<{ ok: boolean }>
    }
    assert.equal(typeof stageApi.stageOAuthWizardLive, 'function', 'store must expose stageOAuthWizardLive')
    const staged = await stageApi.stageOAuthWizardLive!()
    assert.equal(staged.ok, true)
    const stageCall = mock.calls.find((c) => c.url === '/deals-butler/connector-oauth-stage')
    assert.equal(stageCall?.headers['x-deals-butler-intent'], 'stage-oauth-connector')
    slotCalls.length = 0
    const stagedHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: store.getSnapshot(),
      snapshot: null,
      inline: true,
      renderFactorySlot,
    }) as never)
    assert.ok(stagedHtml.includes('data-testid="wizard-oauth-account-slot"'))
    assert.ok(stagedHtml.includes('data-testid="wizard-inspect-live-btn"'))
    assert.ok(slotCalls.some((c) => c.name === 'connector.account' && c.props.account === 'mcp:oauth_docs' && c.props.presentation === 'section'))

    // Step 3: inspect-live (on-demand honesty check first)
    assert.equal(typeof stageApi.inspectLiveWizardServer, 'function', 'store must expose inspectLiveWizardServer')
    await stageApi.inspectLiveWizardServer!({ serverName: 'ondemand_ext' })
    const onDemandHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: store.getSnapshot(),
      snapshot: null,
      inline: true,
      renderFactorySlot,
    }) as never)
    assert.ok(onDemandHtml.includes('data-testid="wizard-ondemand-notice"'))
    assert.match(onDemandHtml, /data-testid="wizard-commit-btn"[^>]*disabled/)

    // Step 3: eager inspect-live -> commit with reuseStagedHistory + authMode:'oauth' (no credentialRef/headerName)
    await stageApi.inspectLiveWizardServer!({ serverName: 'oauth_docs' })
    const inspectCall = mock.calls.find((c) => c.url === '/deals-butler/connector-inspect-live')
    assert.equal(inspectCall?.headers['x-deals-butler-intent'], 'inspect-live-connector')
    const commitRes = await store.commitWizardLive()
    assert.equal(commitRes.ok, true)
    const commitCall = mock.calls.find((c) => c.url === '/deals-butler/connector-commit')
    assert.equal(commitCall?.body?.reuseStagedHistory, true)
    const srvPayload = commitCall?.body?.server as Record<string, unknown> | undefined
    assert.equal(srvPayload?.authMode, 'oauth')
    assert.equal('credentialRef' in (srvPayload ?? {}), false)
    assert.equal('headerName' in (srvPayload ?? {}), false)

    // Undo default (revokeOAuthGrant: false) vs explicit (revokeOAuthGrant: true)
    await stageApi.undoHostConnectorLive()
    await stageApi.undoHostConnectorLive({ revokeOAuthGrant: true })
    const undoCalls = mock.calls.filter((c) => c.url === '/deals-butler/connector-undo')
    assert.equal(undoCalls.length, 2)
    assert.equal(undoCalls[0]?.body?.revokeOAuthGrant ?? false, false)
    assert.equal(undoCalls[1]?.body?.revokeOAuthGrant, true)

    // Perspective B (systems tab) renders connector.account section for managed OAuth server
    store.setConfigPerspective('it')
    store.setConfigTab('systems')
    slotCalls.length = 0
    const sysState = {
      ...store.getSnapshot(),
      hostManagedServers: [{
        serverName: 'oauth_docs',
        displayName: '云端文档中心',
        transport: 'streamable-http' as const,
        url: 'http://127.0.0.1:4320/mcp',
        authMode: 'oauth' as const,
        accountKey: 'mcp:oauth_docs',
        enabled: true,
        status: 'connected' as const,
        managed: true,
        toolLoading: 'eager' as const,
      }],
      custom: [{
        id: 'custom-oauth_docs',
        serverName: 'oauth_docs',
        displayName: '云端文档中心',
        transport: 'streamable-http' as const,
        url: 'http://127.0.0.1:4320/mcp',
        enabled: true,
        phase: 'connected' as const,
        enabledForTurn: true,
        inherited: false,
        tools: [],
      }],
    }
    const sysHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: sysState,
      snapshot: null,
      inline: true,
      renderFactorySlot,
    }) as never)
    assert.ok(sysHtml.includes('data-testid="bay-oauth-account-oauth_docs"'))
    assert.ok(slotCalls.some((c) => c.name === 'connector.account' && c.props.account === 'mcp:oauth_docs' && c.props.presentation === 'section'))
  } finally {
    mock.restore()
  }
})

test('IT systems tab mutations preserve authMode and oauth metadata on existing managed OAuth servers (P1-4)', async () => {
  const fusion = makeFusionStore()
  const store = createConnectorOverlayStore(fusion as never)
  const oauthServer = {
    serverName: 'oauth_docs',
    displayName: '云端文档中心',
    transport: 'streamable-http' as const,
    url: 'http://127.0.0.1:4320/mcp',
    authMode: 'oauth' as const,
    oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', clientId: 'pub-1', scope: 'docs:read' },
    accountKey: 'mcp:oauth_docs',
    enabled: true,
    status: 'connected' as const,
    managed: true,
    adopted: false,
    toolLoading: 'eager' as const,
  }
  const secondServer = {
    serverName: 'erp_ro',
    displayName: 'ERP 只读',
    transport: 'streamable-http' as const,
    url: 'http://127.0.0.1:4310/mcp',
    authMode: 'bearer-ref' as const,
    credentialRef: 'ERP_TOKEN',
    enabled: true,
    status: 'connected' as const,
    managed: true,
    adopted: false,
    toolLoading: 'eager' as const,
  }
  const mock = makeFetchMock((url) => {
    if (url === '/deals-butler/connector-runtime') {
      return {
        body: {
          ok: true,
          servers: [oauthServer, secondServer],
          liveTools: [],
          quarantinedServers: [],
          policy: { allowedMcpTools: [], allowedMcpResourceServers: [] },
          mapping: null,
          remoteCacheMeta: null,
          sessionExcludedServers: [],
          history: { canUndo: false, historyCount: 0, lastSavedAt: null },
        },
      }
    }
    if (url === '/deals-butler/connector-servers') {
      return {
        body: {
          ok: true,
          runtime: {
            ok: true,
            servers: [oauthServer, secondServer],
            liveTools: [],
            quarantinedServers: [],
            policy: { allowedMcpTools: [], allowedMcpResourceServers: [] },
            mapping: null,
            remoteCacheMeta: null,
            sessionExcludedServers: [],
            history: { canUndo: true, historyCount: 1, lastSavedAt: '2026-12-30T10:00:00Z' },
          },
        },
      }
    }
    return { status: 404, body: { ok: false } }
  })
  try {
    await store.syncHostConnectorRuntime()
    await store.saveCustomMcpLive({ serverName: 'new_ro', url: 'https://new.example.com/mcp', credentialRef: 'NEW_TOK' })
    await store.setCustomMcpEnabledLive('custom-erp_ro', false)
    await store.removeCustomMcpLive('custom-erp_ro')
    const serverPosts = mock.calls.filter((c) => c.url === '/deals-butler/connector-servers')
    assert.equal(serverPosts.length, 3)
    for (const [idx, call] of serverPosts.entries()) {
      const list = (call.body?.servers ?? []) as Array<Record<string, unknown>>
      const preserved = list.find((s) => s.serverName === 'oauth_docs')
      assert.ok(preserved, `call #${idx} must keep oauth_docs`)
      assert.equal(preserved.authMode, 'oauth', `call #${idx} dropped authMode`)
      assert.deepEqual(preserved.oauth, oauthServer.oauth, `call #${idx} dropped oauth metadata`)
    }
  } finally {
    mock.restore()
  }
})

test('wizardEpoch prevents late probe, stage, or inspect-live responses from clobbering newer drafts (P2-5)', async () => {
  const fusion = makeFusionStore()
  const store = createConnectorOverlayStore(fusion as never)
  const resolveRef: { current: ((res: Response) => void) | null } = { current: null }
  const prevFetch = globalThis.fetch
  globalThis.fetch = ((input: URL | RequestInfo) => {
    const url = String(input)
    if (url === '/deals-butler/connector-probe') {
      return new Promise<Response>((resolve) => { resolveRef.current = resolve })
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  }) as typeof fetch
  try {
    const pendingProbe = store.probeWizardEndpoint({ serverName: 'old_srv', url: 'https://old.example.com/mcp' })
    store.setAdvancedDraft({ wizardServerName: 'new_srv', wizardUrl: 'https://new.example.com/mcp' })
    resolveRef.current?.(new Response(JSON.stringify({
      ok: true,
      authRequired: true,
      authMode: 'oauth',
      serverName: 'old_srv',
      displayName: 'Old',
      url: 'https://old.example.com/mcp',
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    await pendingProbe
    assert.equal(store.getSnapshot().liveProbeResult, null, 'stale probe response must not overwrite newer draft')
    assert.equal(store.getSnapshot().oauthWizard, null, 'stale probe response must not restore old oauthWizard')
    assert.equal(store.getSnapshot().hostActionPending, null)
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('UI/UX Option A: clean empty wizard defaults, visible labels, OAuth stepper & primary promotion, single Tab 1 status, expired Home/menu reminder, and adopted IT row locks', () => {
  const fusion = makeFusionStore()
  const store = createConnectorOverlayStore(fusion as never)
  const Intake = createConnectorIntakeView(React, ui, store)
  const Bay = createConfigBayView(React, ui, store)

  // 1. Clean empty wizard defaults + visible <label> for all 4 inputs
  const initDraft = store.getSnapshot().advancedDraft
  assert.equal(initDraft.wizardServerName, '', 'wizardServerName must not prefill sim_erp')
  assert.equal(initDraft.wizardUrl, '', 'wizardUrl must not prefill 127.0.0.1:4310')
  const emptyBayHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: store.getSnapshot(),
    snapshot: null,
    inline: true,
  }) as never)
  assert.equal((emptyBayHtml.match(/class="dbt-wizard-field-label"/g) ?? []).length, 4, 'all 4 wizard inputs must have visible labels')

  // 2. Staged OAuth stepper hides Step 1 stage button & promotes Step 3 button only when connected
  const stagedBase = {
    ...store.getSnapshot(),
    oauthWizard: {
      step: 'staged' as const,
      serverName: 'oauth_docs',
      displayName: '云端文档中心',
      url: 'https://docs.example.com/mcp',
      accountKey: 'mcp:oauth_docs',
    },
    liveProbeResult: {
      ok: true,
      authRequired: true,
      authMode: 'oauth' as const,
      serverName: 'oauth_docs',
      url: 'https://docs.example.com/mcp',
    },
    hostManagedServers: [{
      serverName: 'oauth_docs',
      displayName: '云端文档中心',
      transport: 'streamable-http' as const,
      url: 'https://docs.example.com/mcp',
      authMode: 'oauth' as const,
      accountKey: 'mcp:oauth_docs',
      enabled: true,
      status: 'waiting-authorization' as const,
      managed: true,
      adopted: false,
      toolLoading: 'eager' as const,
    }],
  }
  const waitingHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: stagedBase,
    snapshot: null,
    inline: true,
  }) as never)
  assert.ok(waitingHtml.includes('data-testid="wizard-oauth-stepper"'), 'OAuth wizard must render 3-step stepper')
  assert.equal(waitingHtml.includes('data-testid="wizard-oauth-stage-btn"'), false, 'Step 1 stage button must hide once staged')
  assert.equal(/data-testid="wizard-inspect-live-btn"[^>]*dbt-btn-primary/.test(waitingHtml) || /dbt-btn-primary[^>]*data-testid="wizard-inspect-live-btn"/.test(waitingHtml), false, 'Step 3 button must stay secondary while awaiting authorization')

  const connectedStageHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: {
      ...stagedBase,
      hostManagedServers: [{ ...stagedBase.hostManagedServers[0]!, status: 'connected' as const }],
    },
    snapshot: null,
    inline: true,
  }) as never)
  assert.match(connectedStageHtml, /dbt-btn-primary[^>]*data-testid="wizard-inspect-live-btn"/, 'Step 3 button must promote to primary once authorized')

  // 3. Eager server with 0 readTools disables commit button & shows notice; commit ok shows go-home CTA
  const zeroToolsHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: {
      ...store.getSnapshot(),
      liveProbeResult: { ok: true, serverName: 'empty_srv', url: 'https://empty.example.com/mcp', toolLoading: 'eager' as const, readTools: [], blockedWriteTools: [] },
    },
    snapshot: null,
    inline: true,
  }) as never)
  assert.ok(zeroToolsHtml.includes('data-testid="wizard-empty-tools-notice"'))
  assert.match(zeroToolsHtml, /data-testid="wizard-commit-btn"[^>]*disabled/)

  const committedHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: {
      ...store.getSnapshot(),
      liveProbeResult: { ok: true, serverName: 'oauth_docs', url: 'https://docs.example.com/mcp', toolLoading: 'eager' as const, readTools: [{ rawName: 'list', qualifiedName: 'mcp__oauth_docs__list', description: 'List' }] },
      hostActionStatus: { kind: 'ok' as const, action: 'commit' as const },
      hostActionMessage: 'ok',
    },
    snapshot: null,
    inline: true,
  }) as never)
  assert.ok(committedHtml.includes('data-testid="wizard-go-home-btn"'), 'successful commit must render Go Home CTA')

  // 4. Tab 1 Option A: single status when slot non-null; needsAuth button; quarantine resolve CTA; zero jargon
  const slotRender = (_name: string, props: Record<string, unknown>) =>
    React.createElement('span', { 'data-acct-slot': `${String(props.account)}:${String(props.presentation)}` }, '已连接')
  const tab1State = {
    ...store.getSnapshot(),
    hostQuarantinedServers: ['quar_srv'],
    hostManagedServers: [
      {
        serverName: 'oauth_ok',
        displayName: '云端文档中心',
        transport: 'streamable-http' as const,
        url: 'https://ok.example.com/mcp',
        authMode: 'oauth' as const,
        accountKey: 'mcp:oauth_ok',
        enabled: true,
        status: 'connected' as const,
        managed: true,
        adopted: false,
        toolLoading: 'eager' as const,
      },
      {
        serverName: 'oauth_wait',
        displayName: '云端表格协作',
        transport: 'streamable-http' as const,
        url: 'https://wait.example.com/mcp',
        authMode: 'oauth' as const,
        accountKey: 'mcp:oauth_wait',
        enabled: true,
        status: 'waiting-authorization' as const,
        managed: true,
        adopted: false,
        toolLoading: 'eager' as const,
      },
      {
        serverName: 'quar_srv',
        displayName: '销售台账连接',
        transport: 'streamable-http' as const,
        url: 'https://quar.example.com/mcp',
        authMode: 'none' as const,
        enabled: true,
        status: 'quarantined' as const,
        managed: true,
        adopted: false,
        toolLoading: 'eager' as const,
      },
    ],
  }
  const tab1Html = renderToStaticMarkup(React.createElement(Intake, {
    t: translate,
    state: tab1State,
    snapshot: null,
    inline: true,
    renderFactorySlot: slotRender,
  }) as never)
  assert.ok(tab1Html.includes('data-acct-slot="mcp:oauth_ok:status"'))
  assert.equal(tab1Html.includes('data-testid="intake-authorize-oauth_wait"'), true, 'waiting OAuth server must expose authorize button on Tab 1')
  assert.equal(tab1Html.includes('data-testid="intake-resolve-quarantine-quar_srv"'), true, 'quarantined server must expose resolve button on Tab 1')
  // Exactly 2 pills inside connected cloud rows (oauth_wait + quar_srv), zero duplicate pill on oauth_ok!
  const cloudSection = tab1Html.slice(tab1Html.indexOf('intake-connected-cloud-list'))
  const cloudRowsSection = cloudSection.slice(0, cloudSection.indexOf('</section>'))
  assert.equal((cloudRowsSection.match(/class="dbt-intake-pill/g) ?? []).length, 2, 'oauth_ok must NOT show a duplicate pill next to non-null status slot')
  const tab1Plain = stripTags(tab1Html).toLowerCase()
  for (const term of BOSS_BANNED_JARGON) {
    assert.equal(tab1Plain.includes(term.toLowerCase()), false, `Tab 1 leaked banned jargon: ${term}`)
  }

  // 5. openOAuthForServer jumps into staged Step 2 for that server
  const openApi = store as unknown as { openOAuthForServer?: (name: string) => void }
  assert.equal(typeof openApi.openOAuthForServer, 'function', 'store must expose openOAuthForServer')
  openApi.openOAuthForServer!('oauth_wait')
  assert.equal(store.getSnapshot().oauthWizard?.step, 'staged')
  assert.equal(store.getSnapshot().oauthWizard?.serverName, 'oauth_wait')
  assert.equal(store.getSnapshot().configPerspective, 'ai')

  // 6. IT Systems tab locks adopted servers & renders account slot in full-width .dbt-it-row-account
  const sysHtml = renderToStaticMarkup(React.createElement(Bay, {
    t: translate,
    state: {
      ...store.getSnapshot(),
      configPerspective: 'it' as const,
      configTab: 'systems' as const,
      hostManagedServers: [
        {
          serverName: 'ext_docs',
          displayName: '外部文档',
          transport: 'streamable-http' as const,
          url: 'https://ext.example.com/mcp',
          authMode: 'oauth' as const,
          accountKey: 'mcp:ext_docs',
          enabled: true,
          status: 'connected' as const,
          managed: false,
          adopted: true,
          toolLoading: 'unknown' as const,
        },
        {
          serverName: 'oauth_docs',
          displayName: '托管文档',
          transport: 'streamable-http' as const,
          url: 'https://docs.example.com/mcp',
          authMode: 'oauth' as const,
          accountKey: 'mcp:oauth_docs',
          enabled: true,
          status: 'connected' as const,
          managed: true,
          adopted: false,
          toolLoading: 'eager' as const,
        },
      ],
      custom: [
        { id: 'custom-ext_docs', serverName: 'ext_docs', displayName: '外部文档', transport: 'streamable-http' as const, url: 'https://ext.example.com/mcp', enabled: true, phase: 'connected' as const, enabledForTurn: true, inherited: true, tools: [] },
        { id: 'custom-oauth_docs', serverName: 'oauth_docs', displayName: '托管文档', transport: 'streamable-http' as const, url: 'https://docs.example.com/mcp', enabled: true, phase: 'connected' as const, enabledForTurn: true, inherited: false, tools: [] },
      ],
    },
    snapshot: null,
    inline: true,
    renderFactorySlot: (_name: string, props: Record<string, unknown>) =>
      React.createElement('div', { 'data-acct-section': String(props.account) }, '授权区块'),
  }) as never)
  assert.equal(sysHtml.includes('data-testid="mcp-toggle-ext_docs"'), false, 'adopted server must hide toggle button')
  assert.equal(sysHtml.includes('data-testid="mcp-remove-ext_docs"'), false, 'adopted server must hide remove button')
  assert.equal(sysHtml.includes('data-testid="mcp-toggle-oauth_docs"'), true, 'managed server must keep toggle button')
  assert.ok(sysHtml.includes('dbt-it-row-account'), 'account section must sit in full-width .dbt-it-row-account')
})

test('expired custom OAuth server stays visible in Home/menu extraSources with reconnectAction', async () => {
  let capturedSeams: Record<string, unknown> | null = null
  const fusion = {
    getSnapshot: () => ({
      ok: true,
      shellMode: 'standalone' as const,
      snapshot: null,
      snapshotError: null,
      loadState: { status: 'ready' as const },
    }),
    subscribe: () => () => {},
    setSeamExtensions(ext: Record<string, unknown>) { capturedSeams = ext },
  }
  const store = createConnectorOverlayStore(fusion as never)
  const mock = makeFetchMock((url) => {
    if (url === '/deals-butler/connector-runtime') {
      return {
        body: {
          ok: true,
          servers: [{
            serverName: 'oauth_wait',
            displayName: '云端表格协作',
            transport: 'streamable-http',
            url: 'https://wait.example.com/mcp',
            authMode: 'oauth',
            accountKey: 'mcp:oauth_wait',
            enabled: true,
            status: 'waiting-authorization',
            managed: true,
            adopted: false,
            toolLoading: 'eager',
          }],
          liveTools: [],
          quarantinedServers: [],
          policy: { allowedMcpTools: [], allowedMcpResourceServers: [] },
          mapping: null,
          remoteCacheMeta: null,
          sessionExcludedServers: [],
          history: { canUndo: false, historyCount: 0, lastSavedAt: null },
        },
      }
    }
    return { status: 404, body: { ok: false } }
  })
  try {
    await store.syncHostConnectorRuntime()
    const extra = (capturedSeams as { extraSources?: Array<{ id: string; status: string; reconnectAction?: () => void }> } | null)?.extraSources ?? []
    assert.equal(extra.length, 1, 'expired custom OAuth server must stay visible in extraSources')
    assert.equal(extra[0]?.status, 'expired')
    assert.equal(typeof extra[0]?.reconnectAction, 'function')
    assert.equal(store.getActiveSourceCount(), extra.length, 'getActiveSourceCount must stay synced with extraSources')
  } finally {
    mock.restore()
  }
})

test('No-DCR enterprise OAuth probe exposes callback copy + clientId/scope inputs, blocks plaintext clientId secrets, and collapses advanced fields for DCR', async () => {
  const fusion = makeFusionStore()
  const store = createConnectorOverlayStore(fusion as never)
  const Bay = createConfigBayView(React, ui, store)
  const stageBodies: Array<Record<string, unknown>> = []
  let fetchCount = 0

  const mock = makeFetchMock((url, init) => {
    fetchCount += 1
    if (url === '/deals-butler/connector-oauth-stage') {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {}
      stageBodies.push(body)
      return {
        body: {
          ok: true,
          accountKey: 'mcp:ent_crm',
          server: {
            serverName: 'ent_crm',
            displayName: '企业客户系统',
            transport: 'streamable-http',
            url: 'https://crm.example.com/v1/mcp',
            authMode: 'oauth',
            oauth: {
              credentialKey: String(body.credentialKey ?? 'mcp-client/deals-ent-crm-12345678'),
              ...(body.clientId ? { clientId: String(body.clientId) } : {}),
              ...(body.scope ? { scope: String(body.scope) } : {}),
            },
            enabled: true,
          },
        },
      }
    }
    return { status: 404, body: { ok: false } }
  })

  try {
    // 1. No-DCR probe expands callback URI, copy button, clientId, scope and disables stage while clientId is empty
    const noDcrState = {
      ...store.getSnapshot(),
      liveProbeResult: {
        ok: true,
        authRequired: true,
        authMode: 'oauth' as const,
        serverName: 'ent_crm',
        displayName: '企业客户系统',
        url: 'https://crm.example.com/v1/mcp',
        suggestedCredentialKey: 'mcp-client/deals-ent-crm-12345678',
        suggestedCallbackPath: '/mcp/oauth/callback/abcdef1234',
        oauthDiscovery: {
          authorizationServer: 'https://login.example.com/tenants/acme/v2.0',
          authorizationEndpoint: 'https://login.example.com/tenants/acme/v2.0/oauth2/authorize',
          tokenEndpoint: 'https://login.example.com/tenants/acme/v2.0/oauth2/token',
          dcrSupported: false,
          discoveryKind: 'oidc' as const,
          scopes: ['crm.read'],
        },
      },
    }
    const noDcrHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: noDcrState,
      snapshot: null,
      inline: true,
    }) as never)
    assert.ok(noDcrHtml.includes('data-testid="wizard-oauth-callback-uri"'))
    assert.ok(noDcrHtml.includes('data-testid="wizard-oauth-copy-callback-btn"'))
    assert.ok(noDcrHtml.includes('data-testid="wizard-oauth-client-id"'))
    assert.ok(noDcrHtml.includes('data-testid="wizard-oauth-scope"'))
    assert.ok(noDcrHtml.includes('/mcp/oauth/callback/abcdef1234'))
    assert.equal(noDcrHtml.includes('data-testid="wizard-oauth-advanced-details"'), false, 'No-DCR fields must be expanded directly, not collapsed')
    assert.match(noDcrHtml, /data-testid="wizard-oauth-stage-btn"[^>]*disabled/, 'No-DCR stage button must stay disabled when clientId is empty')

    // 2. DCR probe collapses optional fields inside <details> and keeps stage button enabled
    const dcrHtml = renderToStaticMarkup(React.createElement(Bay, {
      t: translate,
      state: {
        ...noDcrState,
        liveProbeResult: {
          ...noDcrState.liveProbeResult,
          oauthDiscovery: {
            ...noDcrState.liveProbeResult.oauthDiscovery,
            registrationEndpoint: 'https://login.example.com/oauth/register',
            dcrSupported: true,
          },
        },
      },
      snapshot: null,
      inline: true,
    }) as never)
    assert.ok(dcrHtml.includes('data-testid="wizard-oauth-advanced-details"'))
    assert.doesNotMatch(dcrHtml, /data-testid="wizard-oauth-stage-btn"[^>]*disabled/, 'DCR stage button must stay enabled without manual clientId')

    // 3. Plaintext secret pasted into clientId is blocked locally with 0 fetch calls
    const secretBlocked = await store.stageOAuthWizardLive({
      serverName: 'ent_crm',
      url: 'https://crm.example.com/v1/mcp',
      credentialKey: 'mcp-client/deals-ent-crm-12345678',
      clientId: 'sk-live-secret123456',
    })
    assert.equal(secretBlocked.ok, false)
    assert.equal(secretBlocked.code, 'PLAINTEXT_SECRET')
    assert.equal(fetchCount, 0, 'plaintext secret in clientId must trigger 0 network requests')

    // 4. Valid pre-registered clientId + scope are forwarded and persisted in oauthWizard
    const staged = await store.stageOAuthWizardLive({
      serverName: 'ent_crm',
      displayName: '企业客户系统',
      url: 'https://crm.example.com/v1/mcp',
      credentialKey: 'mcp-client/deals-ent-crm-12345678',
      clientId: 'ent-crm-public-app',
      scope: 'crm.read offline_access',
    })
    assert.equal(staged.ok, true)
    assert.equal(stageBodies[0]?.clientId, 'ent-crm-public-app')
    assert.equal(stageBodies[0]?.scope, 'crm.read offline_access')
    assert.equal(store.getSnapshot().oauthWizard?.clientId, 'ent-crm-public-app')
    assert.equal(store.getSnapshot().oauthWizard?.scope, 'crm.read offline_access')
  } finally {
    mock.restore()
  }
})
