import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const rawSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-21', demo: true })
const STANDALONE_SNAPSHOT: any = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

function loadClient(options: { lang?: 'zh' | 'en'; initialPanelId?: string | null } = {}) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const dict: Record<string, any> = options.lang === 'en' ? en : zh
  const t = (key: string) => {
    const parts = key.split('.')
    let cur: any = dict
    for (const p of parts) cur = cur?.[p]
    return typeof cur === 'string' ? cur : key
  }
  let definition: any
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: any) { definition = value } }, innerWidth: 1440, innerHeight: 900 },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  let activePanelId: string | null = options.initialPanelId ?? null
  const panelListeners = new Set<() => void>()
  const selectedHistory: Array<string | null> = []

  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get() { return undefined },
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: any) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
      },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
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
        selectedHistory.push(id)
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
    selectedHistory,
    getActivePanelId: () => activePanelId,
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('V6.1 Config Hub: registers standalone-only main panel deals-config-hub, jumps via layout.selectPanel, remembers return target, and disposes in shared mode', () => {
  const env = loadClient({ initialPanelId: null })
  // Shared/default before standalone snapshot: deals-config-hub MUST NOT be registered
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub'), false)

  // Enter standalone mode -> dynamic main panel deals-config-hub mounts without adding sidebar.panellist noise
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const hubReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')
  assert.ok(hubReg, 'standalone mode must register main panel deals-config-hub')
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1, 'must NOT add extra top panellist item')

  // Opening Config Hub from a session (activePanelId=null) switches panel & records previousPanelId=null
  env.ctx.layout.selectPanel(null)
  env.plugin.connectorStore.openConfigHub('lineage')
  assert.equal(env.getActivePanelId(), 'deals-config-hub')
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'lineage')
  assert.equal(env.plugin.connectorStore.getSnapshot().previousPanelId, null)

  // Returning restores previousPanelId (null = session)
  env.plugin.connectorStore.returnFromConfigHub()
  assert.equal(env.getActivePanelId(), null)

  // Opening from Home ('deals') returns to 'deals'
  env.ctx.layout.selectPanel('deals')
  env.plugin.connectorStore.openConfigHub('rules')
  assert.equal(env.getActivePanelId(), 'deals-config-hub')
  assert.equal(env.plugin.connectorStore.getSnapshot().previousPanelId, 'deals')
  env.plugin.connectorStore.returnFromConfigHub()
  assert.equal(env.getActivePanelId(), 'deals')

  // Switching back to shared mode disposes deals-config-hub cleanly
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub'), false)
  env.disposeAll()
})

test('V6.1 Config Hub: renders all 4 full-width tabs (sources zero-jargon + EN zero-CJK, lineage, rules, advanced AI+IT 4 tabs) and handles cold-start empty snapshot safely', () => {
  const envZh = loadClient({ lang: 'zh' })
  envZh.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const hubReg = envZh.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')!
  assert.ok(hubReg)
  const banned: string[] = envZh.plugin.connectorApi.BOSS_BANNED_JARGON

  // Tab 1: sources (inline, no modal backdrop, zero boss jargon)
  envZh.plugin.connectorStore.openConfigHub('sources')
  const sourcesHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(sourcesHtml, /data-testid="deals-config-hub"/)
  assert.match(sourcesHtml, /data-testid="deals-common-intake"/)
  assert.doesNotMatch(sourcesHtml, /dbt-overlay-backdrop/, 'full-width Config Hub must render inline without modal backdrop')
  const sourcesText = sourcesHtml.replace(/<[^>]+>/g, ' ').toLowerCase()
  for (const term of banned) {
    assert.equal(sourcesText.includes(term.toLowerCase()), false, `Config Hub Tab 1 leaked boss jargon "${term}"`)
  }

  // Tab 2: lineage
  envZh.plugin.connectorStore.setHubTab('lineage')
  const lineageHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(lineageHtml, /data-testid="lineage-card-view"/)

  // Tab 3: rules
  envZh.plugin.connectorStore.setHubTab('rules')
  const rulesHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(rulesHtml, /data-testid="rules-json-preview"/)

  // Tab 4: advanced (AI + IT 4 tabs)
  envZh.plugin.connectorStore.setHubTab('advanced')
  const advAiHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(advAiHtml, /data-testid="deals-config-bay"/)
  assert.match(advAiHtml, /data-testid="bay-ai-pane"/)
  assert.doesNotMatch(advAiHtml, /dbt-overlay-backdrop/)

  envZh.plugin.connectorStore.setConfigPerspective('it')
  const advItHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(advItHtml, /data-testid="bay-it-pane"/)
  assert.match(advItHtml, /data-testid="bay-tab-conflicts"/)

  // Cold-start null snapshot on lineage & rules renders safely without crashing
  envZh.plugin.fusionStore.setSnapshotData(null)
  envZh.plugin.connectorStore.setHubTab('lineage')
  const coldLineage = renderToStaticMarkup(React.createElement(hubReg.comp, { t: envZh.t }))
  assert.match(coldLineage, /data-testid="deals-config-hub"/)
  envZh.disposeAll()

  // EN Tab 1 zero CJK check
  const envEn = loadClient({ lang: 'en' })
  envEn.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const hubEn = envEn.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')!
  envEn.plugin.connectorStore.openConfigHub('sources')
  const enSourcesHtml = renderToStaticMarkup(React.createElement(hubEn.comp, { t: envEn.t }))
  const enVisible = enSourcesHtml.replace(/<[^>]+>/g, ' ')
  assert.equal(/[\u4e00-\u9fff]/.test(enVisible), false, `EN Config Hub Tab 1 leaked CJK: ${enVisible.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)
  envEn.disposeAll()
})

function collectElements(node: any, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) collectElements(item, out)
    return out
  }
  out.push(node)
  if (node.props?.children) collectElements(node.props.children, out)
  return out
}

function renderTree(comp: any, props: any): any {
  const prev = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE?.H
  const dispatcher = {
    useState: (init: any) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn: any) => fn(),
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, snap: any) => snap(),
    useContext: (c: any) => c?._currentValue,
  }
  const internals = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
  if (internals) internals.H = dispatcher
  try {
    return comp(props)
  } finally {
    if (internals) internals.H = prev
  }
}

test('V6.1 Settings Section & Bottom-Left Dock: slim Settings calls props.close() + openConfigHub (and handles missing close / shared mode), dock handles DATA_EMPTY & rail cleanly, SHELL_CSS includes dark-mode token re-bindings', () => {
  const env = loadClient({ lang: 'zh', initialPanelId: 'deals' })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  // Bottom-left dock (wide & rail)
  const dockReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.footer.action' && r.opts.id === 'deals-ledger-dock')!
  const wideHtml = renderToStaticMarkup(React.createElement(dockReg.comp, { wide: true, t: env.t }))
  const railHtml = renderToStaticMarkup(React.createElement(dockReg.comp, { wide: false, t: env.t }))
  assert.match(wideHtml, /data-testid="deals-ledger-dock"/)
  assert.match(wideHtml, /资料与规程/)
  assert.match(railHtml, /data-rail="true"/)

  // P2-1 regression: cold-start DATA_EMPTY & DATA_DIR_NOT_FOUND must render missing tone & dockNoDataHint (NOT red error / 刷新失败)
  env.plugin.fusionStore.setSnapshotData(null)
  for (const code of ['DATA_EMPTY', 'DATA_DIR_NOT_FOUND'] as const) {
    env.plugin.fusionStore.setSnapshotError({ ok: false, code, message: 'cold start missing', shellMode: 'standalone' })
    const coldDockHtml = renderToStaticMarkup(React.createElement(dockReg.comp, { wide: true, t: env.t }))
    assert.match(coldDockHtml, /data-ledger-tone="missing"/, `${code} cold start must use missing tone`)
    assert.equal(coldDockHtml.includes('刷新失败'), false, `${code} cold start must not display 刷新失败`)
  }
  env.plugin.fusionStore.setSnapshotError(null)
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  // Slim Settings section: no cramped lineage-card-view or rules-json-preview; has jump button; no stale copy
  const settingsReg = env.activeRegs().find((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler')!
  const settingsHtml = renderToStaticMarkup(React.createElement(settingsReg.comp, { t: env.t, close: () => {} }))
  assert.match(settingsHtml, /data-testid="deals-settings-section"/)
  assert.match(settingsHtml, /data-testid="settings-open-config-hub-btn"/)
  assert.doesNotMatch(settingsHtml, /data-testid="lineage-card-view"/, 'slim Settings must not cram full lineage grid into 530px modal')
  assert.doesNotMatch(settingsHtml, /data-testid="rules-json-preview"/, 'slim Settings must not cram rules JSON editor into 530px modal')
  assert.equal(settingsHtml.includes('后续云端资料接入入口将统一挂载在此'), false, 'stale Settings copy must be removed')

  // P1-2 regression: invoke primary & quick-tab buttons with close spy and with close === undefined
  let closeCalls = 0
  const treeWithClose = renderTree(settingsReg.comp, { t: env.t, close: () => { closeCalls += 1 } })
  const els = collectElements(treeWithClose)
  const primaryBtn = els.find((el) => el?.props?.['data-testid'] === 'settings-open-config-hub-btn')
  const rulesBtn = els.find((el) => el?.props?.['data-testid'] === 'settings-quick-rules-btn')
  const lineageBtn = els.find((el) => el?.props?.['data-testid'] === 'settings-quick-lineage-btn')
  const advBtn = els.find((el) => el?.props?.['data-testid'] === 'settings-quick-advanced-btn')
  assert.ok(primaryBtn && rulesBtn && lineageBtn && advBtn, 'all four Settings jump buttons must exist')

  primaryBtn.props.onClick()
  assert.equal(closeCalls, 1)
  assert.equal(env.getActivePanelId(), 'deals-config-hub')
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'sources')

  rulesBtn.props.onClick()
  assert.equal(closeCalls, 2)
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'rules')

  lineageBtn.props.onClick()
  assert.equal(closeCalls, 3)
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'lineage')

  advBtn.props.onClick()
  assert.equal(closeCalls, 4)
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'advanced')

  // Must not throw when props.close is undefined
  const treeNoClose = renderTree(settingsReg.comp, { t: env.t })
  const primaryNoClose = collectElements(treeNoClose).find((el) => el?.props?.['data-testid'] === 'settings-open-config-hub-btn')
  assert.doesNotThrow(() => primaryNoClose.props.onClick())

  // P2-2 regression: shared mode Settings must NOT claim full-width Config Hub upgrade
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  const sharedSettingsHtml = renderToStaticMarkup(React.createElement(settingsReg.comp, { t: env.t }))
  assert.equal(sharedSettingsHtml.includes('资料与配置已升级至全幅工作区'), false, 'shared Settings must not advertise standalone-only Config Hub')
  assert.doesNotMatch(sharedSettingsHtml, /data-testid="settings-open-config-hub-btn"/)
  assert.match(sharedSettingsHtml, /共享模式/)

  // Unified stylesheet anchors --dbt-* on body (matches DSH design-platform.css) and defines shared classes
  const stylesSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/styles.ts', import.meta.url), 'utf8')
  const shellCssPart = stylesSrc.slice(stylesSrc.indexOf('export const SHELL_CSS'))
  assert.match(shellCssPart, /body\s*\{[^}]*--dbt-ink:/)
  assert.equal(/:root\s*\{[^}]*--dbt-/.test(shellCssPart), false, 'must not freeze --dbt-* on :root')
  assert.match(shellCssPart, /\.dbt-metrics-row\s*\{/)
  assert.match(shellCssPart, /\.dbt-q-label\s*\{/)
  assert.match(shellCssPart, /\.dbt-bay-table-wrap\s*\{/)
  const lastLineageBase = shellCssPart.lastIndexOf('.dbt-lineage-grid { display: grid; grid-template-columns: repeat(2')
  const lastLineageMedia = shellCssPart.lastIndexOf('@media (max-width: 960px)')
  assert.ok(lastLineageMedia > lastLineageBase, '@media (max-width: 960px) must appear after base .dbt-lineage-grid in SHELL_CSS')

  env.disposeAll()
})


test('BUG-481: mobile Config Hub 眼前生意 forces the deals panel even when previousPanelId is null', () => {
  const env = loadClient({ initialPanelId: null })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  env.ctx.layout.selectPanel(null)
  env.plugin.connectorStore.openConfigHub('lineage')
  assert.equal(env.getActivePanelId(), 'deals-config-hub')
  assert.equal(env.plugin.connectorStore.getSnapshot().previousPanelId, null)
  env.plugin.connectorStore.returnFromConfigHub('deals', true)
  assert.equal(env.getActivePanelId(), 'deals', 'mobile 眼前生意 must land on the deals panel, not null/session')
  const source = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/config-hub-view.ts', import.meta.url), 'utf8')
  assert.match(source, /returnFromConfigHub\('deals', true\)/, 'mobileNavHome must invoke the forced fallback')
  env.disposeAll()
})
