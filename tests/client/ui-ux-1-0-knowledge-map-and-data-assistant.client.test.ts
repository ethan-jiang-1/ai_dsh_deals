import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { createConfigBayView } from '../../packages/dsh-deals-butler/src/client/config-bay-view.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionStore } from '../../packages/dsh-deals-butler/src/client/session-store/index.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { getActiveModalStackIds, handleStackedDialogKeyDown } from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import type { ClientComponent, ClientSnapshotLike, UnknownRecord } from '../../packages/dsh-deals-butler/src/client/client-types.ts'

const require = createRequire(import.meta.url)
const React = require('react') as { createElement: (type: unknown, props?: unknown, ...children: unknown[]) => unknown }

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const rawSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-31', demo: true })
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

const OPS_JARGON_BANNED_ON_DEFAULT_ASSISTANT = [
  'Streamable-HTTP',
  'OIDC',
  'CRED_REF',
  'toolCatalogHash',
  '指纹锁定',
  '红队',
  '实体别名',
  '跨源仲裁',
] as const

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

function loadClient(options: { readonly lang?: 'zh' | 'en'; readonly initialPanelId?: string | null } = {}) {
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
  let definition: { readonly factory: (req: (name: string) => unknown) => UnknownRecord } | undefined
  vm.runInNewContext(bundleSource, {
    window: {
      __ModuleLoader__: {
        load(value: { readonly factory: (req: (name: string) => unknown) => UnknownRecord }) {
          definition = value
        },
      },
      innerWidth: 1440,
      innerHeight: 900,
    },
    fetch: async () => new Response('{}', { status: 200 }),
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
  let activePanelId: string | null = options.initialPanelId ?? null
  const panelListeners = new Set<() => void>()

  const ctx: UnknownRecord = {
    effect(fn: () => unknown) { fn() },
    get() { return undefined },
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) { fn(); return () => {} },
      register(opts: SlotReg['opts'], comp: ClientComponent) {
        const reg: SlotReg = { opts, comp, disposed: false }
        regs.push(reg)
        return () => { reg.disposed = true }
      },
    },
    layout: {
      get activePanelId() { return activePanelId },
      setActivePanel(id: string | null) {
        activePanelId = id
        for (const l of [...panelListeners]) l()
      },
      onChange(listener: () => void) {
        panelListeners.add(listener)
        return () => { panelListeners.delete(listener) }
      },
    },
    sessions: {
      list: {
        getSnapshot: () => ({
          ids: ['sess-1'],
          byId: { 'sess-1': { id: 'sess-1', title: '锦程物流回款核查', projectionValues: { agentPreset: 'deals' } } },
        }),
        subscribe: () => () => {},
      },
    },
  }

  ;(plugin.apply as (c: UnknownRecord) => void)(ctx)
  const fusionStore = plugin.fusionStore as {
    setSnapshotData: (d: ClientSnapshotLike) => void
    getSnapshot: () => { seamExtensions?: UnknownRecord }
  }
  const connectorStore = plugin.connectorStore as {
    setOfflineMode: (v: boolean) => void
    openConfigBay: (p?: 'ai' | 'it') => void
    openConfigHub: (tab?: string, p?: 'ai' | 'it', arch?: string, opts?: { originLabel?: string }) => void
    bindLocale?: (fn: (k: string) => string) => void
    getSnapshot: () => UnknownRecord
  }
  connectorStore.bindLocale?.(t)
  fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)

  const activeRegs = () => regs.filter((r) => !r.disposed)
  const renderPanel = (key: string) => {
    const reg = activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === key)
    assert.ok(reg, `main panel ${key} must be registered`)
    return renderToStaticMarkup(React.createElement(reg.comp, { t }) as never)
  }
  const renderComposerDock = () => {
    const reg = activeRegs().find((r) => r.opts.name === 'conversation.composer.dock')
    assert.ok(reg, 'conversation.composer.dock slot must be registered')
    const storeState = {
      ids: ['sess-1'],
      byId: { 'sess-1': { id: 'sess-1', title: '锦程物流回款核查', projectionValues: { agentPreset: 'deals' } } },
    }
    const useSessions = <R,>(selector?: (s: typeof storeState) => R) => (
      typeof selector === 'function' ? selector(storeState) : storeState
    )
    return renderToStaticMarkup(React.createElement(reg.comp, { t, sessionId: 'sess-1', useSessions }) as never)
  }

  return { plugin, t, activeRegs, renderPanel, renderComposerDock, connectorStore, fusionStore, getActivePanelId: () => activePanelId }
}

test('UI/UX 1.0: sidebar exposes 4 boss-centric labels in ZH and EN without dev version badge', () => {
  const zhEnv = loadClient({ lang: 'zh' })
  const zhNav = zhEnv.activeRegs()
    .filter((r) => r.opts.name === 'sidebar.panellist')
    .sort((a, b) => (a.opts.order ?? 0) - (b.opts.order ?? 0))
    .map((r) => ({ id: r.opts.id, label: typeof r.opts.label === 'function' ? r.opts.label() : r.opts.label }))
  assert.deepEqual(zhNav, [
    { id: 'deals', label: '眼前生意' },
    { id: 'deals-ledger', label: '知识地图' },
    { id: 'deals-rules', label: '生意规矩' },
    { id: 'deals-integrations', label: '数据助手' },
  ])

  const enEnv = loadClient({ lang: 'en' })
  const enNav = enEnv.activeRegs()
    .filter((r) => r.opts.name === 'sidebar.panellist')
    .sort((a, b) => (a.opts.order ?? 0) - (b.opts.order ?? 0))
    .map((r) => ({ id: r.opts.id, label: typeof r.opts.label === 'function' ? r.opts.label() : r.opts.label }))
  assert.deepEqual(enNav, [
    { id: 'deals', label: 'Deals' },
    { id: 'deals-ledger', label: 'Knowledge Map' },
    { id: 'deals-rules', label: 'Deal Rules' },
    { id: 'deals-integrations', label: 'Data Assistant' },
  ])
})

function stripCollapsedDetailsBody(html: string, testId: string): string {
  const re = new RegExp(`(<details[^>]*data-testid="${testId}"[^>]*>[\\s\\S]*?<\\/summary>)[\\s\\S]*?(<\\/details>)`, 'g')
  return html.replace(re, '$1$2')
}

test('UI/UX 1.0: Knowledge Map (deals-ledger) renders 5 business domains with coverage & strict 0 BOSS_BANNED_JARGON in ZH and EN', () => {
  const zhEnv = loadClient({ lang: 'zh', initialPanelId: 'deals-ledger' })
  const zhHtml = zhEnv.renderPanel('deals-ledger')
  assert.match(zhHtml, /data-testid="knowledge-map-hero"/, 'Knowledge Map hero ring must render')
  assert.match(zhHtml, /data-testid="knowledge-map-grid"/, 'Knowledge Map 5-domain grid must render')
  for (const domainId of ['target-signed', 'pipeline', 'collections', 'comms', 'history-rules']) {
    assert.match(zhHtml, new RegExp(`data-testid="km-domain-${domainId}"`), `Domain card ${domainId} must render`)
  }
  assert.match(zhHtml, /<details[^>]*data-testid="hub-sources-lineage"/, 'Raw lineage fold must exist')
  assert.doesNotMatch(zhHtml, /<details[^>]*open=""[^>]*data-testid="hub-sources-lineage"/, 'Raw lineage fold must start collapsed by default')
  const zhVisible = stripCollapsedDetailsBody(zhHtml, 'hub-sources-lineage')
  const banned = (zhEnv.plugin.connectorApi as { BOSS_BANNED_JARGON: readonly string[] }).BOSS_BANNED_JARGON
  for (const term of banned) {
    assert.ok(!zhVisible.includes(term), `ZH Knowledge Map must not contain banned term "${term}"`)
  }

  const enEnv = loadClient({ lang: 'en', initialPanelId: 'deals-ledger' })
  const enHtml = enEnv.renderPanel('deals-ledger')
  assert.match(enHtml, /data-testid="knowledge-map-hero"/)
  const enVisible = stripCollapsedDetailsBody(enHtml, 'hub-sources-lineage')
  assert.doesNotMatch(enVisible, /[\u4e00-\u9fff]/, 'EN Knowledge Map must leak zero CJK')
})

test('UI/UX 1.0: Data Assistant (deals-integrations) renders 4-source topology, active sources hub with offline toggle, 3-tab intake, and quiet collapsed IT bar with 0 ops jargon by default', () => {
  const zhEnv = loadClient({ lang: 'zh', initialPanelId: 'deals-integrations' })
  const zhHtml = zhEnv.renderPanel('deals-integrations')

  assert.match(zhHtml, /data-testid="assistant-source-topology"/, 'Compact 4-source interactive topology must render')
  assert.match(zhHtml, /data-testid="assistant-active-hub"/, 'Active sources control hub must render')
  assert.match(zhHtml, /data-testid="intake-offline-toggle"/, 'Offline read-only mirror toggle must stay accessible')
  assert.match(zhHtml, /data-testid="assistant-intake-workbench"/, '3-tab unified intake workbench must render')
  assert.match(zhHtml, /data-testid="assistant-it-quiet-fold"/, 'Quiet collapsed IT guardrails bar must render at bottom')
  assert.doesNotMatch(zhHtml, /data-testid="bay-it-pane"/, 'IT console body must stay collapsed by default')

  // Default Data Assistant surface must leak zero low-level ops jargon
  for (const term of OPS_JARGON_BANNED_ON_DEFAULT_ASSISTANT) {
    assert.ok(!zhHtml.includes(term), `Default Data Assistant must not leak ops jargon "${term}"`)
  }

  // Explicitly opening IT perspective still expands full IT console for backward compatibility
  zhEnv.connectorStore.openConfigBay('it')
  const itHtml = zhEnv.renderPanel('deals-integrations')
  assert.match(itHtml, /data-testid="bay-it-pane"/, 'Expanding IT perspective must render full 4-tab IT console')

  // EN Data Assistant leaks zero CJK
  const enEnv = loadClient({ lang: 'en', initialPanelId: 'deals-integrations' })
  const enHtml = enEnv.renderPanel('deals-integrations')
  assert.match(enHtml, /data-testid="assistant-source-topology"/)
  assert.doesNotMatch(enHtml, /[\u4e00-\u9fff]/, 'EN Data Assistant must leak zero CJK')
})

test('UI/UX 1.0: Chat composer strip reacts live to Data Assistant offline mode without adding extra slots', () => {
  const env = loadClient({ lang: 'zh' })
  // Default online, no excluded/paused/needsAuth -> composer strip stays clean & quiet
  assert.equal(env.renderComposerDock(), '')

  // Toggling offline mode in Data Assistant immediately surfaces live status strip above chat composer
  env.connectorStore.setOfflineMode(true)
  const offlineHtml = env.renderComposerDock()
  assert.match(offlineHtml, /data-testid="deals-chat-connector-status"/, 'Offline mode must surface live status strip in chat composer')
  assert.match(offlineHtml, /role="status"/, 'Offline status strip should use polite status role')
  assert.match(offlineHtml, /离线只读镜像/, 'Status strip must tell boss offline read-only mirror is active')

  // Clicking chat status link opens Data Assistant WITH deepLinkOrigin and context-aware return copy
  const seam = env.fusionStore.getSnapshot().seamExtensions as {
    chatConnectorStatus?: { onOpenAssistant: (p?: 'ai' | 'it', origin?: string) => void }
  }
  seam.chatConnectorStatus?.onOpenAssistant('ai', '锦程物流回款核查')
  const hubHtml = env.renderPanel('deals-integrations')
  assert.match(hubHtml, /data-testid="config-hub-context-return"/, 'Chat deep-link must render context return bar')
  assert.match(hubHtml, /从「锦程物流回款核查」前往数据助手/, 'Context return bar must reflect Data Assistant origin, not rules')
})

test('UI/UX 1.0: Data Assistant interactive topology filter, 3-tab intake, Hub undo/OAuth-revoke, and Source Detail Drawer with LIFO Escape focus trap', async () => {
  const dict: UnknownRecord = zh as unknown as UnknownRecord
  const tZh = (key: string): string => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) cur = cur && typeof cur === 'object' ? (cur as UnknownRecord)[p] : undefined
    return typeof cur === 'string' ? cur : key
  }

  // Minimal deterministic stateful React harness for interactive transitions & effects
  interface VNode { readonly type: unknown; readonly props?: Record<string, unknown> }
  const states: unknown[] = []
  const refs: Array<{ current: unknown }> = []
  const effectCleanups: Array<(() => void) | undefined> = []
  const effectDeps: Array<readonly unknown[] | undefined> = []
  let stateCursor = 0
  let refCursor = 0
  let effectCursor = 0
  const pendingEffects: Array<{ idx: number; fn: () => void | (() => void) }> = []

  const statefulReact = {
    createElement(type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): VNode {
      return { type, props: { ...(props ?? {}), children: children.length === 1 ? children[0] : children } }
    },
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = stateCursor++
      if (!(idx in states)) states[idx] = typeof init === 'function' ? (init as () => T)() : init
      const setState = (next: T | ((prev: T) => T)) => {
        states[idx] = typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next
      }
      return [states[idx] as T, setState]
    },
    useRef<T>(init: T): { current: T } {
      const idx = refCursor++
      if (!refs[idx]) refs[idx] = { current: init }
      return refs[idx] as { current: T }
    },
    useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
      const idx = effectCursor++
      const prev = effectDeps[idx]
      const changed = !prev || !deps || prev.length !== deps.length || deps.some((d, i) => !Object.is(d, prev[i]))
      if (changed) {
        effectDeps[idx] = deps
        pendingEffects.push({ idx, fn })
      }
    },
  }

  const findEl = (node: unknown, predicate: (n: VNode) => boolean): VNode | null => {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = findEl(item, predicate)
        if (hit) return hit
      }
      return null
    }
    const v = node as VNode
    if (predicate(v)) return v
    if (v.props && 'children' in v.props) return findEl(v.props.children, predicate)
    return null
  }
  const byTestId = (tree: unknown, id: string) => findEl(tree, (n) => n.props?.['data-testid'] === id)

  const fusion = createSessionStore()
  fusion.setSnapshotData(STANDALONE_SNAPSHOT)
  const conn = createConnectorOverlayStore(fusion)

  const ui = createUiPrimitives(statefulReact as never)
  const BayView = createConfigBayView(statefulReact as never, ui, conn)

  const baseState = conn.getSnapshot()
  const mockState = {
    ...baseState,
    hostHistory: { canUndo: true, historyCount: 2, lastSavedAt: '2026-12-31 10:00' },
    hostQuarantinedServers: ['fin_erp'],
    hostManagedServers: [
      {
        serverName: 'fin_erp',
        displayName: '财务应收系统',
        transport: 'streamable-http' as const,
        url: 'https://erp.example.com/mcp',
        authMode: 'oauth' as const,
        enabled: true,
        status: 'quarantined' as const,
        managed: true,
        toolLoading: 'eager' as const,
      },
      {
        serverName: 'host_crm',
        displayName: '宿主统一 CRM',
        transport: 'streamable-http' as const,
        url: 'https://crm.example.com/mcp',
        authMode: 'bearer-ref' as const,
        enabled: true,
        status: 'connected' as const,
        managed: false,
        adopted: true,
        toolLoading: 'eager' as const,
      },
    ],
    hostLiveTools: [
      {
        serverName: 'host_crm',
        rawName: 'list_opportunities',
        qualifiedName: 'host_crm__list_opportunities',
        description: 'Read opps',
        readOnly: true,
        allowedByPolicy: true,
        liveHash: 'abc',
        pinnedHash: 'abc',
        driftDetected: false,
      },
    ],
  }

  const renderBay = () => {
    stateCursor = 0
    refCursor = 0
    effectCursor = 0
    pendingEffects.length = 0
    const tree = BayView({ t: tZh, state: mockState, snapshot: STANDALONE_SNAPSHOT as never, inline: true })
    for (const eff of pendingEffects.splice(0)) {
      effectCleanups[eff.idx]?.()
      const cleanup = eff.fn()
      effectCleanups[eff.idx] = typeof cleanup === 'function' ? cleanup : undefined
    }
    return tree
  }

  try {
    let tree = renderBay()
    // 1. Active Hub shows undo + revokeOAuthGrant + quarantined alert count
    assert.ok(byTestId(tree, 'wizard-undo-btn'), 'Hub must render Undo button when historyCount > 0')
    assert.ok(byTestId(tree, 'wizard-undo-revoke-oauth'), 'Hub must render OAuth revoke checkbox when OAuth server exists')
    assert.ok(byTestId(tree, 'hub-row-directory'), 'All filter shows directory row')
    assert.ok(byTestId(tree, 'hub-source-fin_erp'), 'All filter shows MCP row')

    // 2. Topology filter isolates directory & clears cleanly
    ;(byTestId(tree, 'topo-cat-directory')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'hub-row-directory'), 'Directory filter keeps directory row')
    assert.equal(byTestId(tree, 'hub-source-fin_erp'), null, 'Directory filter hides MCP rows')
    ;(byTestId(tree, 'topo-filter-clear-btn')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'hub-source-fin_erp'), 'Clearing filter restores MCP rows')

    // 3. 3-Tab switching keeps Hub undo controls intact while switching workbench body
    ;(byTestId(tree, 'intake-tab-ext-agent')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'da-mount-agent-btn'), 'External agent tab must render mount button')
    assert.ok(byTestId(tree, 'wizard-undo-btn'), 'Hub undo control stays accessible on External Agent tab')
    ;(byTestId(tree, 'da-mount-agent-btn')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'bay-live-wizard'), 'Mount button switches back to live read-only wizard')
    ;(byTestId(tree, 'mcp-submode-handoff')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'da-handoff-pane'), 'Handoff submode renders WeChat/Vendor handoff pane')

    // 4. Source Detail Drawer opens for managed server, registers in LIFO dialog stack, and closes on Escape
    ;(byTestId(tree, 'hub-detail-fin_erp')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'assistant-source-detail-drawer'), 'Detail drawer must render for managed server')
    assert.ok(byTestId(tree, 'detail-remove-btn'), 'Managed server detail drawer must allow 2-step remove even if state.custom lags')
    assert.ok(getActiveModalStackIds().includes('assistant-source-detail-drawer'), 'Drawer must register in LIFO dialog-focus-trap stack')
    const escRes = handleStackedDialogKeyDown('assistant-source-detail-drawer', { key: 'Escape' })
    assert.equal(escRes, 'escape', 'Escape must dismiss top-most detail drawer via dialog-focus-trap')
    tree = renderBay()
    assert.equal(byTestId(tree, 'assistant-source-detail-drawer'), null, 'Detail drawer must close after Escape')
    assert.ok(!getActiveModalStackIds().includes('assistant-source-detail-drawer'), 'Drawer must unregister from LIFO stack on close')

    // 5. Adopted host server opens read-only detail drawer WITHOUT remove button
    ;(byTestId(tree, 'hub-detail-host_crm')!.props!.onClick as () => void)()
    tree = renderBay()
    assert.ok(byTestId(tree, 'assistant-source-detail-drawer'), 'Detail drawer must render for adopted host server')
    assert.equal(byTestId(tree, 'detail-remove-btn'), null, 'Adopted host server must NOT expose remove button')
  } finally {
    for (const cleanup of effectCleanups) cleanup?.()
  }
})

test('source ledger: Knowledge Map hero external sync includes remoteCache source and the directory topo badge uses the 20-file ledger total', () => {
  const env = loadClient({ lang: 'zh', initialPanelId: 'deals-ledger' })
  const beforeHtml = env.renderPanel('deals-ledger')
  assert.match(beforeHtml, /外部同步 0 处/)

  env.fusionStore.setSnapshotData({
    ...STANDALONE_SNAPSHOT,
    remoteCache: {
      configured: true,
      sources: [{ id: 'crm-cache', providerLabel: 'CRM 缓存镜像', fetchedAt: '2026-12-16T08:00:00Z' }],
    },
  } as ClientSnapshotLike)

  const afterHtml = env.renderPanel('deals-ledger')
  assert.match(afterHtml, /外部同步 1 处/, 'remoteCache source must count toward the hero external-sync badge')
  assert.match(afterHtml, /工作区已读 20 份/, 'local read total stays 20 after the ledger change')

  const assistantHtml = env.renderPanel('deals-integrations')
  const topo = assistantHtml.split('data-testid="topo-cat-directory"')[1] ?? ''
  assert.match(topo.slice(0, 1200), /20\s*<\/span>/, 'directory topo badge must use the same 20-file ledger total (was 19 before the ledger)')
})


test('Data Assistant offline cache mode heading no longer says "active"/"在线" while offline is on', () => {
  const env = loadClient({ lang: 'zh', initialPanelId: 'deals-integrations' })
  const before = env.renderPanel('deals-integrations')
  assert.match(before, /已接入的数据源头 \(1 处在线\)/)
  env.connectorStore.setOfflineMode(true)
  const after = env.renderPanel('deals-integrations')
  assert.match(after, /已接入的数据源头 \(1 处 · 离线镜像\)/)
  assert.doesNotMatch(after, /已接入的数据源头 \(1 处在线\)/)
  env.connectorStore.setOfflineMode(false)
})


test('EN sidebar row glyph CSS can grow beyond the 16px host slot (guard against the 15px clip regression)', () => {
  assert.match(SHELL_CSS, /\.dbt-sb-matter-glyph \{[^}]*min-width:\s*15px/, 'glyph must reserve at least the 15px single-CJK seat')
  assert.match(SHELL_CSS, /\.dbt-sb-matter-glyph \{[^}]*width:\s*max-content/, 'glyph must size to its EN label (Quote/Ask)')
  assert.match(SHELL_CSS, /span:has\(\[data-testid="deals-row-glyph"\]\)\s*\{[^}]*width:\s*auto/, 'the host 16px row slot must yield to the EN glyph width')
})
