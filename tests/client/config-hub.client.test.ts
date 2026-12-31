import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { friendlyFileTitle } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { collectSnapshotSources } from '../../packages/dsh-deals-butler/src/client/snapshot-summary.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import { createConfigHubView } from '../../packages/dsh-deals-butler/src/client/config-hub-view.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionStore } from '../../packages/dsh-deals-butler/src/client/session-store/index.ts'
import type { ClientChild, ClientElement, ClientRef, ClientStateSetter, ReactLike, UnknownRecord } from '../../packages/dsh-deals-butler/src/client/client-types.ts'

function stripCollapsedRawPathsBody(html: string): string {
  // Preserve the always-visible <summary> text; strip only the collapsed body after </summary>.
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

test('V11 Config Hub (Scheme A): registers standalone-only 4-item panellist + trailing count/dots + 3 main panels, handles deepLinkOrigin vs normal nav, normalizes lineage -> sources, and disposes in shared mode', () => {
  const env = loadClient({ initialPanelId: null })
  // Shared/default before standalone snapshot: V11 panels MUST NOT be registered in main or panellist
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'main' && (r.opts.key === 'deals-ledger' || r.opts.key === 'deals-rules' || r.opts.key === 'deals-integrations')), false)
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1, 'shared mode must keep only 1 panellist item')

  // Enter standalone mode -> dynamic 3 main panels + 3 panellists + 2 trailing mount cleanly
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const ledgerReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')
  const rulesReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-rules')
  const integReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')
  assert.ok(ledgerReg && rulesReg && integReg, 'standalone mode must register deals-ledger, deals-rules, deals-integrations')
  const panellists = env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist')
  assert.equal(panellists.length, 4, 'standalone mode must register 4 panellist items under Scheme A')
  const ledgerNav = panellists.find((r) => r.opts.id === 'deals-ledger')
  assert.ok(ledgerNav, 'panellist must include id=deals-ledger')
  assert.equal(ledgerNav.opts.order, 10)
  assert.equal(typeof ledgerNav.opts.label === 'function' ? ledgerNav.opts.label() : ledgerNav.opts.label, '知识地图')
  assert.ok(env.activeRegs().some((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-ledger'), 'ledger trailing slot must mount in standalone mode')

  // Healthy/demo snapshot renders tabular count in wide mode, zero error dot noise, and hides count in 56px rail
  const trailingReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-ledger')!
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: true })), /deals-config-hub-status-dot/)
  assert.match(renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: true })), /deals-ledger-count/)
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: false })), /deals-ledger-count/)

  // Error/lag extra source lights trailing status dot; cold-start DATA_EMPTY/DATA_DIR_NOT_FOUND stays calm ('missing'),
  // while real snapshot errors light the error dot.
  env.plugin.fusionStore.setSeamExtensions({
    extraSources: [{ id: 'src-err', kind: 'office', label: '用友', status: 'expired', detail: 'expired', readOnly: true }],
  })
  const expiredDotHtml = renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: true }))
  assert.match(expiredDotHtml, /deals-config-hub-status-dot/)
  assert.match(expiredDotHtml, /dbt-sr-only/, 'status dot must expose screen-reader status text')
  env.plugin.fusionStore.setSeamExtensions({ extraSources: [] })
  for (const code of ['DATA_EMPTY', 'DATA_DIR_NOT_FOUND'] as const) {
    env.plugin.fusionStore.setSnapshotError({ code, message: code }, 'standalone')
    const coldDotHtml = renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: true }))
    assert.doesNotMatch(coldDotHtml, /deals-config-hub-status-dot/, `${code} is calm cold-start missing (not an error dot)`)
  }
  env.plugin.fusionStore.setSnapshotError({ code: 'HTTP_500', message: 'boom' }, 'standalone')
  const errDotHtml = renderToStaticMarkup(React.createElement(trailingReg.comp, { t: env.t, wide: true }))
  assert.match(errDotHtml, /deals-config-hub-status-dot/)
  assert.match(errDotHtml, /data-ledger-tone="error"/)
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  // Opening Config Hub with legacy tab 'lineage' normalizes to 'sources' and routes to deals-ledger with deepLinkOrigin=null
  env.ctx.layout.selectPanel(null)
  env.plugin.connectorStore.openConfigHub('lineage')
  assert.equal(env.getActivePanelId(), 'deals-ledger')
  assert.equal(env.plugin.connectorStore.getSnapshot().hubTab, 'sources')
  assert.equal(env.plugin.connectorStore.getSnapshot().deepLinkOrigin, null)

  // Deep-link from deal records originLabel, routes to deals-rules, and clears when leaving deals-rules
  env.ctx.layout.selectPanel('deals')
  env.plugin.connectorStore.openConfigHub('rules', undefined, 'fixed-delivery', { originLabel: '江北机场智慧运维一期' })
  assert.equal(env.getActivePanelId(), 'deals-rules')
  assert.equal(env.plugin.connectorStore.getSnapshot().previousPanelId, 'deals')
  assert.equal(env.plugin.connectorStore.getSnapshot().deepLinkOrigin?.label, '江北机场智慧运维一期')
  env.plugin.connectorStore.returnFromConfigHub()
  assert.equal(env.getActivePanelId(), 'deals')
  assert.equal(env.plugin.connectorStore.getSnapshot().deepLinkOrigin, null)

  // Switching back to shared mode disposes all 3 standalone panels, panellists, and trailing slots cleanly
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'main' && (r.opts.key === 'deals-ledger' || r.opts.key === 'deals-rules' || r.opts.key === 'deals-integrations')), false)
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1)
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'sidebar.panellist.trailing' && (r.opts.id === 'deals-ledger' || r.opts.id === 'deals-integrations')), false)
  // Disposing the plugin must unsubscribe registerSettingsSection so later shellMode flips do not re-register it
  env.disposeAll()
  const regsAfterDispose = env.activeRegs().length
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().length, regsAfterDispose, 'disposed plugin must not re-register settings.section on shellMode change')
})

test('V11 Config Hub (Scheme A): renders dedicated Ledger, Rules, and Integrations panels without L1 horizontal tabs, zero-jargon + EN zero-CJK, header refresh, and contextual return strip only on deep-link', () => {
  const envZh = loadClient({ lang: 'zh', initialPanelId: 'deals' })
  envZh.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const ledgerReg = envZh.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')!
  const rulesReg = envZh.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-rules')!
  const integReg = envZh.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')!
  assert.ok(ledgerReg && rulesReg && integReg)
  const banned: string[] = envZh.plugin.connectorApi.BOSS_BANNED_JARGON

  // Ledger panel: local folder hero + lineage above the fold, NO L1 tabs, NO permanent back button, raw paths collapsed inside <details>
  envZh.plugin.connectorStore.openConfigHub('sources')
  const sourcesHtml = renderToStaticMarkup(React.createElement(ledgerReg.comp, { t: envZh.t }))
  assert.match(sourcesHtml, /data-testid="deals-config-hub"/)
  assert.match(sourcesHtml, /data-testid="deals-common-intake"/)
  assert.match(sourcesHtml, /data-testid="lineage-card-view"/)
  assert.match(sourcesHtml, /data-testid="deals-ledger-quick-refresh"/)
  assert.doesNotMatch(sourcesHtml, /data-testid="config-hub-tab-sources"/, 'V11 Scheme A removes L1 horizontal hub tabs')
  assert.doesNotMatch(sourcesHtml, /data-testid="config-hub-return-btn"/, 'direct left-nav visit must NOT show modal-style return button')
  assert.doesNotMatch(sourcesHtml, /dbt-overlay-backdrop/)
  // Check visible text (including <summary>, excluding collapsed raw-paths body) passes 21-term BOSS_BANNED_JARGON
  const withoutCollapsedRawPaths = stripCollapsedRawPathsBody(sourcesHtml)
  assert.notEqual(withoutCollapsedRawPaths, sourcesHtml, 'raw filenames & dataDir must live inside collapsed <details data-testid="lineage-raw-paths">')
  const sourcesText = withoutCollapsedRawPaths.replace(/<[^>]+>/g, ' ').toLowerCase()
  for (const term of banned) {
    assert.equal(sourcesText.includes(term.toLowerCase()), false, `Ledger panel leaked boss jargon "${term}"`)
  }

  // Deep-link shows contextual return strip with config-hub-return-btn on deals-rules
  envZh.plugin.connectorStore.openConfigHub('rules', undefined, undefined, { originLabel: '江北机场' })
  const deepLinkHtml = renderToStaticMarkup(React.createElement(rulesReg.comp, { t: envZh.t }))
  assert.match(deepLinkHtml, /data-testid="config-hub-context-return"/)
  assert.match(deepLinkHtml, /data-testid="config-hub-return-btn"/)
  assert.match(deepLinkHtml, /data-testid="rules-json-preview"/)

  // Integrations panel (AI + quiet collapsible office connectors + IT 4 tabs)
  envZh.plugin.connectorStore.setHubTab('advanced')
  const advAiHtml = renderToStaticMarkup(React.createElement(integReg.comp, { t: envZh.t }))
  assert.match(advAiHtml, /data-testid="deals-config-bay"/)
  assert.match(advAiHtml, /data-testid="bay-ai-pane"/)
  assert.match(advAiHtml, /data-testid="quiet-office-connectors"/)
  assert.doesNotMatch(advAiHtml, /dbt-overlay-backdrop/)
  envZh.plugin.connectorStore.setConfigPerspective('it')
  const advItHtml = renderToStaticMarkup(React.createElement(integReg.comp, { t: envZh.t }))
  assert.match(advItHtml, /data-testid="bay-it-pane"/)
  assert.match(advItHtml, /data-testid="bay-tab-conflicts"/)
  assert.match(advItHtml, /data-testid="it-audience-bar"/)

  // Cold-start null snapshot on ledger renders 2-step onboarding safely without crashing
  envZh.plugin.fusionStore.setSnapshotData(null)
  envZh.plugin.connectorStore.setHubTab('sources')
  const coldSources = renderToStaticMarkup(React.createElement(ledgerReg.comp, { t: envZh.t }))
  assert.match(coldSources, /data-testid="ledger-cold-empty"/)
  envZh.disposeAll()

  // EN Ledger zero CJK check across ALL UI chrome
  const envEn = loadClient({ lang: 'en' })
  envEn.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const ledgerEn = envEn.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')!
  envEn.plugin.connectorStore.openConfigHub('sources')
  const enSourcesHtml = renderToStaticMarkup(React.createElement(ledgerEn.comp, { t: envEn.t }))
  const enWithoutRaw = stripCollapsedRawPathsBody(enSourcesHtml)
  const enVisible = maskFixtureDocTitles(enWithoutRaw.replace(/<[^>]+>/g, ' '), STANDALONE_SNAPSHOT)
  assert.equal(/[\u4e00-\u9fff]/.test(enVisible), false, `EN Ledger leaked CJK: ${enVisible.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)
  const enNav = envEn.activeRegs().find((r) => r.opts.name === 'sidebar.panellist' && r.opts.id === 'deals-ledger')!
  assert.equal(typeof enNav.opts.label === 'function' ? enNav.opts.label() : enNav.opts.label, 'Knowledge Map')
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

test('V10 Old Entry Retirement & Shared Settings: standalone unmounts bottom-left dock and global settings.section; shared keeps read-only settings summary; SHELL_CSS anchors tokens on body', () => {
  const env = loadClient({ lang: 'zh', initialPanelId: 'deals' })

  // Shared mode: settings.section IS mounted and shows read-only summary (zero Config Hub upgrade billboard)
  const sharedSettingsReg = env.activeRegs().find((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler')
  assert.ok(sharedSettingsReg, 'shared mode must mount settings.section read-only summary')
  const sharedSettingsHtml = renderToStaticMarkup(React.createElement(sharedSettingsReg.comp, { t: env.t }))
  assert.doesNotMatch(sharedSettingsHtml, /data-testid="settings-open-config-hub-btn"/)
  assert.match(sharedSettingsHtml, /共享模式/)

  // Enter standalone mode: bottom-left deals-ledger-dock MUST NOT exist AND global settings.section MUST dispose
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'sidebar.footer.action' && r.opts.id === 'deals-ledger-dock'), false, 'V10 must retire bottom-left deals-ledger-dock')
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), false, 'V10 standalone must remove global Settings billboard section')

  // Switching back to shared mode restores settings.section cleanly
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.ok(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'))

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

  // Disposing the plugin must unsubscribe registerSettingsSection so later shellMode flips do not re-register it
  env.disposeAll()
  const regsAfterDispose = env.activeRegs().length
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().length, regsAfterDispose, 'disposed plugin must not re-register settings.section on shellMode change')
})


test('BUG-481: mobile Config Hub 眼前生意 forces the deals panel even when previousPanelId is null', () => {
  const env = loadClient({ initialPanelId: null })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  env.ctx.layout.selectPanel(null)
  env.plugin.connectorStore.openConfigHub('lineage')
  assert.equal(env.getActivePanelId(), 'deals-ledger')
  assert.equal(env.plugin.connectorStore.getSnapshot().previousPanelId, null)
  env.plugin.connectorStore.returnFromConfigHub('deals', true)
  assert.equal(env.getActivePanelId(), 'deals', 'mobile 眼前生意 must land on the deals panel, not null/session')
  const source = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/config-hub-view.ts', import.meta.url), 'utf8')
  assert.match(source, /returnFromConfigHub\('deals', true\)/, 'mobileNavHome must invoke the forced fallback')
  // Disposing the plugin must unsubscribe registerSettingsSection so later shellMode flips do not re-register it
  env.disposeAll()
  const regsAfterDispose = env.activeRegs().length
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  assert.equal(env.activeRegs().length, regsAfterDispose, 'disposed plugin must not re-register settings.section on shellMode change')
})

function collectSelectorDeclarations(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|\\n|[;}])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g')
  const parts: string[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(css)) !== null) {
    if (match[1]) parts.push(match[1])
  }
  return parts.join('\n')
}

interface FakeVNode {
  readonly type: unknown
  readonly props: UnknownRecord | null
  readonly children: readonly ClientChild[]
}

test('Config Hub Y-axis layout & topbar CSS contract prevents vertical stretching, wrapping, and retains scrollTop=0 reset on tab switch', () => {
  const hubInnerCss = collectSelectorDeclarations(SHELL_CSS, '.dbt-hub-inner')
  const hubBodyCss = collectSelectorDeclarations(SHELL_CSS, '.dbt-hub-body')
  const hubInlinePaneCss = collectSelectorDeclarations(SHELL_CSS, '.dbt-hub-inline-pane')
  const hubContextStripCss = collectSelectorDeclarations(SHELL_CSS, '.dbt-hub-context-strip')
  const topbarCss = collectSelectorDeclarations(SHELL_CSS, '.dbt-studio-topbar')

  for (const [name, decls] of [
    ['.dbt-hub-inner', hubInnerCss],
    ['.dbt-hub-body', hubBodyCss],
    ['.dbt-hub-inline-pane', hubInlinePaneCss],
  ] as const) {
    assert.match(decls, /align-content\s*:\s*start\b/, `${name} must declare align-content: start to stop vertical row stretching`)
    assert.match(decls, /grid-auto-rows\s*:\s*max-content\b/, `${name} must declare grid-auto-rows: max-content to lock tab/body Y positions`)
  }
  assert.match(hubContextStripCss, /flex\s*:\s*0\s+0\s+auto\b/, '.dbt-hub-context-strip must declare flex: 0 0 auto')
  assert.match(topbarCss, /display\s*:\s*flex\b/, '.dbt-studio-topbar must use display: flex so refresh stays right-aligned')
  assert.match(topbarCss, /justify-content\s*:\s*space-between\b/, '.dbt-studio-topbar must justify-content: space-between')

  // Behavioral check: switching hub tab resets root container scrollTop to 0.
  const refs: Array<ClientRef<unknown>> = []
  const states: unknown[] = []
  const effects: Array<{ fn: () => void | (() => void); deps: readonly unknown[] | undefined; cleanup?: void | (() => void) }> = []
  let refIdx = 0
  let stateIdx = 0
  let effectIdx = 0
  const pendingEffects: number[] = []

  const depsEqual = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => {
    if (!a || !b || a.length !== b.length) return false
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) return false
    }
    return true
  }

  const fakeReact: ReactLike = {
    createElement(type: unknown, props?: UnknownRecord | null, ...children: ClientChild[]): ClientElement {
      return { type, props: props ?? null, children } satisfies FakeVNode
    },
    useState<S>(initial: S | (() => S)): [S, ClientStateSetter<S>] {
      const idx = stateIdx++
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? (initial as () => S)() : initial
      }
      const setter: ClientStateSetter<S> = (next) => {
        states[idx] = typeof next === 'function' ? (next as (prev: S) => S)(states[idx] as S) : next
      }
      return [states[idx] as S, setter]
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void {
      const idx = effectIdx++
      const prev = effects[idx]
      if (!prev || !depsEqual(prev.deps, deps)) {
        effects[idx] = { fn: effect, deps, cleanup: prev?.cleanup }
        pendingEffects.push(idx)
      }
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T): T {
      return fn
    },
    useRef<T>(initial: T): ClientRef<T> {
      const idx = refIdx++
      if (!(idx in refs)) refs[idx] = { current: initial }
      return refs[idx] as ClientRef<T>
    },
    useSyncExternalStore<T>(_sub: (onStoreChange: () => void) => () => void, getSnapshot: () => T): T {
      return getSnapshot()
    },
  }

  const fusionStore = createSessionStore()
  fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  const connectorStore = createConnectorOverlayStore(fusionStore)
  const h = (type: unknown, props?: UnknownRecord | null, ...children: ClientChild[]) => fakeReact.createElement(type, props, ...children)
  const stubComp = () => null
  const HubView = createConfigHubView(
    fakeReact,
    { h, Badge: stubComp, Icon: stubComp },
    {
      fusionStore,
      connectorStore,
      ConnectorIntakeView: stubComp,
      ConfigBayView: stubComp,
      LineageCardView: stubComp,
      RulesStudioView: stubComp,
    },
  )

  const renderAndFlush = () => {
    refIdx = 0
    stateIdx = 0
    effectIdx = 0
    pendingEffects.length = 0
    const vnode = HubView({ t: (k: string) => k }) as FakeVNode
    return vnode
  }

  const first = renderAndFlush()
  const scrollEl = { scrollTop: 240 }
  const rootRef = first?.props?.ref as ClientRef<typeof scrollEl | null> | undefined
  assert.ok(rootRef, 'ConfigHub root element must attach a ref for scroll-reset on tab switch')
  rootRef.current = scrollEl
  for (const idx of pendingEffects) {
    effects[idx].cleanup?.()
    effects[idx].cleanup = effects[idx].fn()
  }

  scrollEl.scrollTop = 240
  connectorStore.setHubTab('rules')
  renderAndFlush()
  for (const idx of pendingEffects) {
    effects[idx].cleanup?.()
    effects[idx].cleanup = effects[idx].fn()
  }
  assert.equal(scrollEl.scrollTop, 0, 'switching active tab must reset ConfigHub root scrollTop to 0')

  for (const entry of effects) entry.cleanup?.()
})
