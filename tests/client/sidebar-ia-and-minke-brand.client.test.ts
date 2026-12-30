import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { FAVICON_SVG, friendlyFileTitle } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { collectSnapshotSources } from '../../packages/dsh-deals-butler/src/client/snapshot-summary.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import type { ClientComponent, ClientSnapshotLike, UnknownRecord } from '../../packages/dsh-deals-butler/src/client/client-types.ts'

const require = createRequire(import.meta.url)
const React = require('react') as { createElement: (type: unknown, props?: unknown, ...children: unknown[]) => unknown }

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const rawSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-30', demo: true })
const STANDALONE_SNAPSHOT: ClientSnapshotLike = {
  ...(rawSnapshot as unknown as ClientSnapshotLike),
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

interface SlotReg {
  readonly opts: {
    readonly name?: string
    readonly key?: string
    readonly id?: string
    readonly order?: number
    readonly label?: string | (() => string)
  }
  readonly comp: ClientComponent
  disposed: boolean
}

interface LoadedPlugin {
  readonly apply: (ctx: UnknownRecord) => void
  readonly fusionStore: {
    readonly setSnapshotData: (data: ClientSnapshotLike) => void
    readonly setSnapshotError: (err: { readonly code: string; readonly message: string }, shellMode?: 'standalone' | 'shared') => void
    readonly setSeamExtensions: (ext: UnknownRecord) => void
    readonly getSnapshot: () => UnknownRecord
  }
  readonly connectorStore: {
    readonly openConfigHub: (tab?: string, perspective?: 'ai' | 'it', archetypeId?: string, opts?: { readonly originLabel?: string }) => void
    readonly openCommonIntake: () => void
    readonly openConfigBay: (perspective?: 'ai' | 'it') => void
    readonly openOAuthForServer: (serverName: string) => void
    readonly returnFromConfigHub: (fallback?: string, forceFallback?: boolean) => void
    readonly getSnapshot: () => {
      readonly hubTab?: string
      readonly configPerspective?: string
      readonly selectedArchetypeId?: string | null
      readonly deepLinkOrigin?: { readonly panelId: string | null; readonly label: string } | null
    }
  }
}

function loadClient(options: {
  readonly lang?: 'zh' | 'en'
  readonly initialPanelId?: string | null
  readonly fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>
} = {}) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const dict: UnknownRecord = (options.lang === 'en' ? en : zh) as unknown as UnknownRecord
  const t = (key: string): string => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) {
      cur = cur && typeof cur === 'object' ? (cur as UnknownRecord)[p] : undefined
    }
    return typeof cur === 'string' ? cur : key
  }
  let definition: { readonly factory: (req: (name: string) => unknown) => LoadedPlugin } | undefined
  vm.runInNewContext(bundleSource, {
    window: {
      __ModuleLoader__: {
        load(value: { readonly factory: (req: (name: string) => unknown) => LoadedPlugin }) {
          definition = value
        },
      },
      innerWidth: 1440,
      innerHeight: 900,
    },
    fetch: options.fetchImpl ?? (async () => new Response('{}', { status: 200 })),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  assert.ok(definition?.factory, 'bundle must export factory')
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
  const regs: SlotReg[] = []
  const disposers: Array<() => void> = []
  let activePanelId: string | null = options.initialPanelId ?? null
  const panelListeners = new Set<() => void>()

  const ctx: UnknownRecord = {
    effect(fn: () => unknown) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get() { return undefined },
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(opts: SlotReg['opts'], comp: ClientComponent) {
        const entry: SlotReg = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId }),
        subscribe: (fn: () => void) => { panelListeners.add(fn); return () => panelListeners.delete(fn) },
      },
      selectPanel(id: string | null) {
        activePanelId = id
        for (const fn of panelListeners) fn()
      },
    },
  }
  plugin.apply(ctx)
  return {
    plugin,
    ctx,
    t,
    activeRegs: () => regs.filter((r) => !r.disposed),
    getActivePanelId: () => activePanelId,
    selectPanel: (id: string | null) => {
      activePanelId = id
      for (const fn of panelListeners) fn()
    },
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

function stripCollapsedRawPathsBody(html: string): string {
  return html.replace(
    /(<details[^>]*data-testid="lineage-raw-paths"[^>]*>[\s\S]*?<\/summary>)[\s\S]*?(<\/details>)/g,
    '$1$2',
  )
}

function maskFixtureDocTitles(text: string, snapshot: Parameters<typeof collectSnapshotSources>[0]): string {
  const docs = collectSnapshotSources(snapshot).docs
  let out = text
  for (const doc of docs) {
    const title = friendlyFileTitle(doc.file, doc.kind, true)
    if (title) out = out.replaceAll(title, '')
  }
  return out
}

test('V11 Scheme A: standalone shell registers 4 ordered sidebar.panellist items, honors wide/rail trailing contract, and keeps shared shell clean', () => {
  const env = loadClient({ initialPanelId: null })
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1, 'shared mode must keep only 1 panellist item')

  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const panellists = env.activeRegs()
    .filter((r) => r.opts.name === 'sidebar.panellist')
    .sort((a, b) => (a.opts.order ?? 0) - (b.opts.order ?? 0))
  assert.deepEqual(
    panellists.map((r) => ({ id: r.opts.id, order: r.opts.order, label: typeof r.opts.label === 'function' ? r.opts.label() : r.opts.label })),
    [
      { id: 'deals', order: 5, label: '眼前生意' },
      { id: 'deals-ledger', order: 10, label: '资料账本' },
      { id: 'deals-rules', order: 15, label: '生意规矩' },
      { id: 'deals-integrations', order: 20, label: '接入与高级' },
    ],
  )

  for (const key of ['deals-ledger', 'deals-rules', 'deals-integrations']) {
    assert.ok(env.activeRegs().some((r) => r.opts.name === 'main' && r.opts.key === key), `main panel ${key} must mount in standalone`)
  }

  // Ledger trailing shows tabular count when wide=true, hides count when wide=false (56px rail), lights dot on error/expired
  const ledgerTrailing = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-ledger')
  assert.ok(ledgerTrailing, 'deals-ledger trailing must mount')
  const wideHtml = renderToStaticMarkup(React.createElement(ledgerTrailing.comp, { t: env.t, wide: true }) as never)
  assert.match(wideHtml, /deals-ledger-count/)
  const railHtml = renderToStaticMarkup(React.createElement(ledgerTrailing.comp, { t: env.t, wide: false }) as never)
  assert.doesNotMatch(railHtml, /deals-ledger-count/, '56px collapsed rail must hide multi-digit count to avoid icon overlap')

  env.plugin.fusionStore.setSnapshotError({ code: 'HTTP_500', message: 'boom' }, 'standalone')
  const errRailHtml = renderToStaticMarkup(React.createElement(ledgerTrailing.comp, { t: env.t, wide: false }) as never)
  assert.match(errRailHtml, /deals-config-hub-status-dot/, 'collapsed rail must still render alert dot on error')
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  // Switch back to shared -> all 3 V11 standalone panels dispose cleanly
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1, 'shared mode must dispose all 3 V11 panellist items')
  env.disposeAll()
})

test('V11 Scheme A: deals-ledger renders ledger above the fold without L1 tabs or 3x2 gray cards, and supports cold-start onboarding', () => {
  const env = loadClient({ initialPanelId: 'deals-ledger' })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const ledgerReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')
  assert.ok(ledgerReg, 'deals-ledger main panel must exist')
  const html = renderToStaticMarkup(React.createElement(ledgerReg.comp, { t: env.t }) as never)
  assert.doesNotMatch(html, /config-hub-tab-sources/, 'Scheme A removes L1 horizontal hub tabs')
  assert.doesNotMatch(html, /intake-3x2-grid/, 'Scheme A ledger must not bury read files under 6 office cards')
  assert.match(html, /intake-local-hero/)
  assert.match(html, /lineage-card-view/)
  assert.match(html, /ledger-connect-more-btn/)

  // Cold-start empty snapshot -> 2-step onboarding card instead of dead zeros
  env.plugin.fusionStore.setSnapshotError({ code: 'DATA_EMPTY', message: 'empty' }, 'standalone')
  const emptyHtml = renderToStaticMarkup(React.createElement(ledgerReg.comp, { t: env.t }) as never)
  assert.match(emptyHtml, /ledger-cold-empty/)
  env.disposeAll()
})

test('V11 Scheme A: deals-rules & deals-integrations render dedicated surfaces, quiet collapsed office connectors, and backward-compatible routing', async () => {
  let mockRuntimeBody: UnknownRecord = {
    ok: true,
    servers: [],
    liveTools: [],
    quarantinedServers: [],
    policy: { allowedMcpTools: [], allowedMcpResourceServers: [] },
    mapping: null,
    remoteCacheMeta: null,
    sessionExcludedServers: [],
    history: { canUndo: false, historyCount: 0, lastSavedAt: null },
  }
  const env = loadClient({
    initialPanelId: 'deals',
    fetchImpl: async (url) => {
      if (String(url).includes('/deals-butler/connector-runtime')) {
        return new Response(JSON.stringify(mockRuntimeBody), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response('{}', { status: 200 })
    },
  })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  env.plugin.connectorStore.openConfigHub('lineage')
  assert.equal(env.getActivePanelId(), 'deals-ledger')
  env.plugin.connectorStore.openConfigHub('rules', undefined, 'fixed-delivery', { originLabel: '江北机场智慧运维一期' })
  assert.equal(env.getActivePanelId(), 'deals-rules')
  assert.equal(env.plugin.connectorStore.getSnapshot().deepLinkOrigin?.label, '江北机场智慧运维一期')

  const rulesReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-rules')!
  const rulesHtml = renderToStaticMarkup(React.createElement(rulesReg.comp, { t: env.t }) as never)
  assert.match(rulesHtml, /config-hub-context-return/)
  assert.doesNotMatch(rulesHtml, /config-hub-tab-rules/)

  env.plugin.connectorStore.openConfigBay('ai')
  assert.equal(env.getActivePanelId(), 'deals-integrations')
  const integReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')!
  const integHtml = renderToStaticMarkup(React.createElement(integReg.comp, { t: env.t }) as never)
  assert.match(integHtml, /deals-config-bay/)
  assert.match(integHtml, /quiet-office-connectors/, 'uninstalled office connectors must collapse quietly inside integrations')

  // EN mode zero CJK on deals-ledger (populated + cold-start), deals-rules, and deals-integrations
  const envEn = loadClient({ lang: 'en', initialPanelId: 'deals-ledger' })
  envEn.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const enLedger = envEn.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')!
  const enLedgerHtml = maskFixtureDocTitles(stripCollapsedRawPathsBody(renderToStaticMarkup(React.createElement(enLedger.comp, { t: envEn.t }) as never)), STANDALONE_SNAPSHOT)
  assert.doesNotMatch(enLedgerHtml, /[\u4e00-\u9fff]/, 'EN deals-ledger must leak zero CJK')
  const enRules = envEn.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-rules')!
  const enRulesHtml = renderToStaticMarkup(React.createElement(enRules.comp, { t: envEn.t }) as never).replaceAll('规则.json', '')
  assert.doesNotMatch(enRulesHtml, /[\u4e00-\u9fff]/, 'EN deals-rules must leak zero CJK beyond literal 规则.json filename')
  const enInteg = envEn.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')!
  const enIntegHtml = renderToStaticMarkup(React.createElement(enInteg.comp, { t: envEn.t }) as never)
  assert.doesNotMatch(enIntegHtml, /[\u4e00-\u9fff]/, 'EN deals-integrations must leak zero CJK')
  envEn.plugin.fusionStore.setSnapshotError({ code: 'DATA_EMPTY', message: 'empty' }, 'standalone')
  const enColdLedgerHtml = renderToStaticMarkup(React.createElement(enLedger.comp, { t: envEn.t }) as never)
  assert.match(enColdLedgerHtml, /ledger-cold-empty/)
  assert.doesNotMatch(enColdLedgerHtml, /[\u4e00-\u9fff]/, 'EN cold-start deals-ledger must leak zero CJK')

  // DealsIntegrationsNavTrailing: quiet when healthy, warn dot when expired or needsAuth, error dot when quarantined
  const integTrailing = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-integrations')
  assert.ok(integTrailing, 'deals-integrations trailing must mount')
  assert.equal(renderToStaticMarkup(React.createElement(integTrailing.comp, { t: env.t, wide: true }) as never), '', 'healthy integrations trailing stays quiet')
  const connWithActions = env.plugin.connectorStore as LoadedPlugin['connectorStore'] & {
    readonly seedDemoConnectedState?: () => void
    readonly syncHostConnectorRuntime?: () => Promise<unknown>
  }
  mockRuntimeBody = {
    ...mockRuntimeBody,
    servers: [{ serverName: 'crm_oauth', displayName: 'CRM', url: 'https://crm.example.com/mcp', enabled: true, status: 'waiting-authorization', authMode: 'oauth', authorizationPhase: 'disconnected' }],
    quarantinedServers: [],
  }
  await connWithActions.syncHostConnectorRuntime?.()
  const needsAuthHtml = renderToStaticMarkup(React.createElement(integTrailing.comp, { t: env.t, wide: true }) as never)
  assert.match(needsAuthHtml, /deals-integrations-status-dot/)
  assert.match(needsAuthHtml, /is-warn/)
  mockRuntimeBody = {
    ...mockRuntimeBody,
    servers: [{ serverName: 'crm_bad', displayName: 'CRM', url: 'https://crm.example.com/mcp', enabled: true, status: 'quarantined' }],
    quarantinedServers: ['crm_bad'],
  }
  await connWithActions.syncHostConnectorRuntime?.()
  const quarantinedHtml = renderToStaticMarkup(React.createElement(integTrailing.comp, { t: env.t, wide: false }) as never)
  assert.match(quarantinedHtml, /deals-integrations-status-dot/)
  assert.match(quarantinedHtml, /is-error/)
  mockRuntimeBody = { ...mockRuntimeBody, servers: [], quarantinedServers: [] }
  await connWithActions.syncHostConnectorRuntime?.()
  connWithActions.seedDemoConnectedState?.()
  const expiredHtml = renderToStaticMarkup(React.createElement(integTrailing.comp, { t: env.t, wide: true }) as never)
  assert.match(expiredHtml, /deals-integrations-status-dot/)
  assert.match(expiredHtml, /is-warn/)

  env.disposeAll()
  envEn.disposeAll()
})

test('V11 Minke Brand & Logo: icon.svg, FAVICON_SVG, BrandMark, HeroBrandMark, brandName, and hero SVGs use Minke branding cleanly', () => {
  const iconSvg = readFileSync(resolve(repoRoot, 'packages/dsh-deals-butler/icon.svg'), 'utf8')
  const heroDark = readFileSync(resolve(repoRoot, 'assets/hero-dark.svg'), 'utf8')
  const heroLight = readFileSync(resolve(repoRoot, 'assets/hero-light.svg'), 'utf8')
  assert.match(iconSvg, /data-brand="minke"|Minke/i, 'icon.svg must carry Minke emblem')
  assert.match(FAVICON_SVG, /data-brand="minke"|Minke/i, 'FAVICON_SVG must match Minke emblem')
  assert.equal(zh.brandName, 'Minke 生意管家')
  assert.equal(en.brandName, 'Minke')
  assert.match(heroDark, /Minke/)
  assert.match(heroLight, /Minke/)

  const env = loadClient({ initialPanelId: 'deals' })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const brandMarkReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.brand.mark')
  assert.ok(brandMarkReg, 'sidebar.brand.mark must register in standalone mode')
  const markHtml = renderToStaticMarkup(React.createElement(brandMarkReg.comp, { size: 22 }) as never)
  assert.match(markHtml, /data-icon="minke"/, 'BrandMark must render Minke L1 line-art whale icon')
  const heroMarkReg = env.activeRegs().find((r) => r.opts.name === 'conversation.hero.brand.mark')
  assert.ok(heroMarkReg, 'conversation.hero.brand.mark must register in standalone mode')
  const heroMarkHtml = renderToStaticMarkup(React.createElement(heroMarkReg.comp, { size: 56 }) as never)
  assert.match(heroMarkHtml, /data-brand="minke-badge"/, 'HeroBrandMark must render Minke L2 whale emblem')
  env.disposeAll()
})
