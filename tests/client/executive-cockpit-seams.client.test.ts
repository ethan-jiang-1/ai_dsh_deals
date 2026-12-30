import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { parse as parseYaml } from 'yaml'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateSingleQuote } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { resolveInstalledDshPackageDir } from '../../tools/harness/dsh-install.ts'

const require = createRequire(import.meta.url)
const React = require('react')
const dshPackageDir = resolveInstalledDshPackageDir()
if (dshPackageDir === null) throw new Error('无法从 PATH 解析已安装的 @deepseek-ai/dsh 包')
const dshUtilPath = join(dshPackageDir, 'node_modules', '@deepseek-ai', 'dsh-util-workspace-path', 'lib', 'index.js')
const { parseFileAddress } = await import(pathToFileURL(dshUtilPath).href) as { parseFileAddress: (addr: string) => any }

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const harnessPatch = parseYaml(readFileSync(new URL('../../tools/harness/harness.patch.yml', import.meta.url), 'utf8')) as any[]
const bundlePatch = parseYaml(readFileSync(new URL('../../packages/dsh-deals-butler/cordis.patch.yml', import.meta.url), 'utf8')) as any[]

const rawRealSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-18', demo: true })
const SAMPLE_SNAPSHOT: any = {
  ...rawRealSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

function cloneSnapshot(override: Record<string, any> = {}) {
  return { ...structuredClone(SAMPLE_SNAPSHOT), ...override }
}

const EMPTY_SNAPSHOT = {
  ok: false,
  code: 'DATA_EMPTY',
  shellMode: 'standalone',
  dataDir: '/tmp/empty/生意管家',
  message: '没有找到可读的生意数据',
}

function loadClientPlugin(options: {
  withOptionalServices?: boolean
  serviceOverrides?: Record<string, any>
} = {}) {
  let definition: any
  const windowObj = {
    __ModuleLoader__: {
      load(value: any) { definition = value },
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
  assert.ok(definition?.factory, 'bundle must register module definition')
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })

  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const tabDefs: any[] = []
  const resourceProviders: any[] = []
  const triggerSources: any[] = []
  const shortcuts: any[] = []
  const contextMenus: any[] = []
  const disposers: Array<() => void> = []
  let activePanelId: string | null = null

  const commandContributions: Array<{ name: string; ui: { run: (s: { sessionId?: string }) => void } }> = []
  const commandDecorations: Array<Record<string, unknown>> = []
  const services: Record<string, any> = options.withOptionalServices === false
    ? {}
    : {
      sidebarRightTabs: {
        register(def: any) {
          tabDefs.push(def)
          return () => {
            const idx = tabDefs.indexOf(def)
            if (idx >= 0) tabDefs.splice(idx, 1)
          }
        },
      },
      resources: {
        register(provider: any) {
          resourceProviders.push(provider)
          return () => {
            const idx = resourceProviders.indexOf(provider)
            if (idx >= 0) resourceProviders.splice(idx, 1)
          }
        },
      },
      commandUi: {
        register(contrib: { name: string; ui: { run: (s: { sessionId?: string }) => void } }) {
          commandContributions.push(contrib)
          return () => {
            const idx = commandContributions.indexOf(contrib)
            if (idx >= 0) commandContributions.splice(idx, 1)
          }
        },
        decorate(dec: Record<string, unknown>) {
          commandDecorations.push(dec)
          return () => {
            const idx = commandDecorations.indexOf(dec)
            if (idx >= 0) commandDecorations.splice(idx, 1)
          }
        },
        dismiss() {},
      },
      inputTriggers: {
        registerSource(src: any) {
          triggerSources.push(src)
          return () => {
            const idx = triggerSources.indexOf(src)
            if (idx >= 0) triggerSources.splice(idx, 1)
          }
        },
      },
      shortcuts: {
        register(cmd: any) {
          shortcuts.push(cmd)
          return () => {
            const idx = shortcuts.indexOf(cmd)
            if (idx >= 0) shortcuts.splice(idx, 1)
          }
        },
      },
      contextMenus: {
        register(item: any) {
          contextMenus.push(item)
          return () => {
            const idx = contextMenus.indexOf(item)
            if (idx >= 0) contextMenus.splice(idx, 1)
          }
        },
      },
      sidebarRight: {
        opened: [] as any[],
        toggled: 0,
        toggleExpanded() { this.toggled += 1 },
        openTab(kind: string, opts?: any) { this.opened.push({ kind, opts }) },
        openContent(kind: string, params?: any, opts?: any) { this.opened.push({ kind, params, opts }) },
        openResource(address: string, opts?: any) { this.opened.push({ address, opts }) },
      },
      ...(options.serviceOverrides ?? {}),
    }

  const ctx: any = {
    effect(fn: any) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    get(key: string) { return services[key] },
    inject(names: string[], cb: any) {
      if (names.every((n) => n in services)) {
        const subDisposers: Array<() => void> = []
        const subCtx = {
          ...ctx,
          effect(fn: any) {
            const d = fn()
            if (typeof d === 'function') subDisposers.push(d)
          },
        }
        const ret = cb(subCtx)
        if (typeof ret === 'function') subDisposers.push(ret)
        disposers.push(() => { for (const d of subDisposers.splice(0)) d() })
      }
    },
    locale: {
      register: () => () => {},
      bind: () => (k: string) => k,
    },
    slots: {
      inject(_name: string, fn: any) {
        const ret = fn()
        if (typeof ret === 'function') disposers.push(ret)
      },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId }) },
      selectPanel(id: string) { activePanelId = id },
    },
    ...services,
  }

  plugin.apply(ctx)
  const disposeAll = () => { for (const d of disposers.splice(0)) d() }
  const activeRegs = () => regs.filter((r) => !r.disposed)
  return { plugin, ctx, regs, activeRegs, tabDefs, resourceProviders, triggerSources, commandContributions, commandDecorations, shortcuts, contextMenus, disposeAll, services }
}

/** Collect every element matching a predicate in a rendered React element tree (no DOM needed). */
function findElements(node: any, pred: (el: any) => boolean, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, pred, out)
    return out
  }
  if (pred(node)) out.push(node)
  const children = node.props?.children
  if (children) findElements(children, pred, out)
  return out
}

/** Minimal synchronous function-component renderer supporting useState/useEffect/useRef/useMemo without React 19 dispatcher. */
function renderTreeWithHooks(Comp: any, props: any, stateOverrides: Map<number, any> = new Map()) {
  const states: any[] = []
  let hookIdx = 0
  const prevCreate = React.createElement
  const prevDispatcher = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE?.H
  const fakeDispatcher = {
    useState(init: any) {
      const idx = hookIdx++
      if (stateOverrides.has(idx)) {
        states[idx] = stateOverrides.get(idx)
      } else {
        states[idx] = typeof init === 'function' ? init() : init
      }
      const setter = (val: any) => {
        const next = typeof val === 'function' ? val(states[idx]) : val
        stateOverrides.set(idx, next)
      }
      return [states[idx], setter]
    },
    useEffect() {},
    useLayoutEffect() {},
    useRef(init: any) {
      const idx = hookIdx++
      if (!stateOverrides.has(idx)) stateOverrides.set(idx, { current: init })
      return stateOverrides.get(idx)
    },
    useMemo(fn: any) { return fn() },
    useCallback(fn: any) { return fn },
    useSyncExternalStore(_sub: any, getSnap: any) { return getSnap() },
  }
  const internals = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
  if (internals) internals.H = fakeDispatcher
  try {
    return Comp(props)
  } finally {
    if (internals) internals.H = prevDispatcher
    void prevCreate
  }
}

test('Issue 01 + V10 standalone harness disables terminal and ui-permission and sets defaultPreset: read-only while bundle stays clean', () => {
  const uiTerminal = harnessPatch.find((entry) => entry?.id === 'ui-sidebar-terminal')
  const terminalCtrl = harnessPatch.find((entry) => entry?.id === 'terminal-controller')
  const uiPerm = harnessPatch.find((entry) => entry?.id === 'ui-permission')
  const perm = harnessPatch.find((entry) => entry?.id === 'permission')
  assert.equal(uiTerminal?.disabled, true, 'standalone shell must disable ui-sidebar-terminal')
  assert.equal(terminalCtrl?.disabled, true, 'standalone shell must disable terminal-controller')
  assert.equal(uiPerm?.disabled, true, 'V10 standalone shell must disable ui-permission selector & /permission command')
  assert.equal(perm?.config?.defaultPreset, 'read-only', 'standalone shell must lock defaultPreset to read-only')
  assert.ok(perm?.config?.presets?.['read-only'], 'Cordis patch replaces full config so presets table must be restated')
  assert.ok(perm?.config?.presets?.['workspace-write'])
  assert.ok(perm?.config?.presets?.['danger-full-access'])

  const flatBundle: any[] = []
  for (const row of bundlePatch) {
    if (Array.isArray(row?.insert)) flatBundle.push(...row.insert)
    else flatBundle.push(row)
  }
  assert.equal(flatBundle.some((e) => e?.id === 'ui-sidebar-terminal' || e?.id === 'terminal-controller' || e?.id === 'permission'), false)
})

test('Issue 01 Seam #1/#3/#5 and dynamic permission lock respect shared vs standalone isolation', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  assert.ok(store, 'fusionStore must be exposed on plugin')
  assert.equal(typeof store.setSandboxPrefill, 'function')
  assert.equal(typeof store.consumeSandboxPrefill, 'function')
  assert.equal(typeof store.setSeamExtensions, 'function')

  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.input.permission'), false)
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'sidebar.footer.action' && r.opts.id === 'deals-ledger-dock'), false, 'V10 retires bottom-left deals-ledger-dock')
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.input.left' && r.opts.id === 'deals-quick-menu'), false, 'V10 retires duplicate quick menu')

  const sessionActionReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.session.action')
  assert.ok(sessionActionReg, 'sidebar.session.action must be registered')
  const sentinel = React.createElement('button', { 'data-native': 'true' }, 'New')
  const sharedActionHtml = renderToStaticMarkup(React.createElement(sessionActionReg.comp, { wide: true, children: sentinel }))
  assert.match(sharedActionHtml, /data-native="true"/)
  assert.doesNotMatch(sharedActionHtml, /data-testid="deals-quick-launch-trigger"/)

  assert.equal(env.activeRegs().some((r) => r.opts.name === 'sidebar.right.tab.guide'), false, 'guide chain must NOT mount in shared mode')

  // Shared mode keeps read-only settings.section
  const settingsReg = env.activeRegs().find((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler')
  assert.ok(settingsReg, 'shared mode must keep settings.section deals-butler')
  assert.equal(settingsReg.opts.order, -5)

  store.setSnapshotData(SAMPLE_SNAPSHOT)
  // V10: standalone suppresses native permission dropdown by returning null (NO dead readonly pill)
  const permReg = env.activeRegs().find((r) => r.opts.name === 'conversation.input.permission')
  assert.ok(permReg, 'standalone mode must dynamically register conversation.input.permission suppressor')
  assert.equal(permReg.opts.priority, -1)
  assert.equal(renderToStaticMarkup(React.createElement(permReg.comp, { t: (k: string) => k })), '', 'standalone permission suppressor must render empty (zero dead pill)')
  // Standalone unmounts global Settings billboard
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), false, 'standalone must unmount settings.section')
  const guideReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.tab.guide')
  assert.ok(guideReg, 'standalone companion guide chain must be registered dynamically in standalone mode')

  const actionNoDraft = renderToStaticMarkup(React.createElement(sessionActionReg.comp, { wide: true, children: sentinel }))
  assert.match(actionNoDraft, /data-deals-new-session-guard="standalone"/)
  assert.match(actionNoDraft, /data-testid="deals-quick-launch-trigger"/)
  assert.doesNotMatch(actionNoDraft, /data-testid="deals-quick-launch-dot"/)
  store.addDraft({ id: 'd1', anchorId: 'OPP-1102', anchorLabel: '岚山港', anchorType: 'opportunity', text: '跟进', savedAt: '2026-12-20' })
  assert.match(renderToStaticMarkup(React.createElement(sessionActionReg.comp, { wide: true, children: sentinel })), /data-testid="deals-quick-launch-dot"/)

  store.setSnapshotData(cloneSnapshot({ shellMode: 'shared' }))
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.input.permission'), false)
  assert.ok(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'))

  assert.ok(env.tabDefs.some((t) => t.kind === 'deals-dossier'))
  const sandboxTab = env.tabDefs.find((t) => t.kind === 'deals-sandbox')
  assert.ok(sandboxTab && sandboxTab.keepMounted === true, 'deals-sandbox must set keepMounted: true')
  assert.ok(env.resourceProviders.some((p) => p.protocol === 'deals-ledger'))
  assert.equal(env.triggerSources.length, 1, 'V10 keeps only @ anchor inputTrigger (slash commands moved to commandUi.register)')
  assert.equal(env.triggerSources[0].trigger, '@')
  assert.deepEqual(
    env.commandContributions.map((c) => c.name).sort(),
    ['deals-anchor', 'deals-sandbox', 'deals-sources', 'deals-weekly'],
    'V10 registers 4 boss-friendly client commands into native + menu',
  )
  assert.equal(env.shortcuts.length, 3)
  assert.equal(env.contextMenus.length, 2)
  env.disposeAll()
  assert.equal(env.tabDefs.length, 0)
  assert.equal(env.resourceProviders.length, 0)
  assert.equal(env.triggerSources.length, 0)
  assert.equal(env.commandContributions.length, 0)
  assert.equal(env.shortcuts.length, 0)
  assert.equal(env.contextMenus.length, 0)
})

test('Issue 01 P1 #1/#2 & P2 #2/#3/#4: real snapshot schema, carry rounding, strict quote inputs, unsolvable presets, loss bar, and ledger labels', () => {
  const env = loadClientPlugin()
  const { seams } = env.plugin
  assert.ok(seams, 'plugin must expose seams helpers')

  // Coldstart zero leak
  assert.equal(seams.buildHeroDecisionCards(EMPTY_SNAPSHOT).length, 0)
  const emptyGroups = seams.buildQuickLaunchGroups(EMPTY_SNAPSHOT, [])
  assert.equal(JSON.stringify(emptyGroups).includes('BJ-2026-1201'), false)
  assert.equal(JSON.stringify(emptyGroups).includes('OPP-1102'), false)

  // P1 #2: Real buildHomeSnapshot produces 3 cards including overdue collection from overview.collections.items
  const cards = seams.buildHeroDecisionCards(SAMPLE_SNAPSHOT)
  assert.equal(cards.length, 3, 'real demo snapshot must build 3 hero cards')
  assert.equal(cards[0].metric, '8.86%')
  assert.equal(cards[1].metric, '1,200万')
  assert.equal(cards[1].anchorId, 'OPP-1101')
  assert.equal(cards[2].kind, 'collection', 'Card #3 must be overdue collection from overview.collections.items')
  assert.match(cards[2].anchorId, /^HT-2026-047#\d{4}-\d{2}-\d{2}#\d+$/)
  assert.equal(cards[2].metric, '75万')
  assert.match(cards[2].title, /宁海化工/)

  // P1 #1: Carry bug at 999,995 cents -> '1万' (NOT '0.1万') and -1 cent -> '0万' (NOT '-0万')
  assert.equal(typeof seams.compactWanLabel, 'function', 'seams must export compactWanLabel')
  assert.equal(seams.compactWanLabel(999_995), '1万')
  assert.equal(seams.compactWanLabel(-1), '0万')
  assert.equal(seams.compactWanLabel(1_000_000), '1万')
  assert.equal(seams.compactWanLabel(994_999), '0.99万')

  // Also check Hero card #3 rounding carry using amount override
  const carrySnap = cloneSnapshot()
  carrySnap.overview.collections.items = [
    { contractId: 'HT-CARRY', customer: '进位客户', overdue: true, overdueDays: 2, outstandingCents: 999_995 },
  ]
  assert.equal(seams.buildHeroDecisionCards(carrySnap)[2].metric, '1万')

  // Floor/target presets strictly meet >= targetBps using real engine quote
  const quote = SAMPLE_SNAPSHOT.quotes.quotes[0]
  const presets = seams.computeSandboxPresets(quote, SAMPLE_SNAPSHOT.effectiveRules)
  assert.equal(presets.length, 4)
  assert.ok(presets[1].grossMarginBps >= 1200n, `12% floor preset must reach >= 1200 bps, got ${presets[1].grossMarginBps}`)
  assert.ok(presets[2].grossMarginBps >= 1800n, `18% target preset must reach >= 1800 bps, got ${presets[2].grossMarginBps}`)

  // P2 #2: Unsolvable quote (warrantyYears: 58) must mark floor/target unsolvable with null price
  const unsolvableQuote = { ...structuredClone(quote), inputs: { ...quote.inputs, warrantyYears: 58 } }
  const unsolvablePresets = seams.computeSandboxPresets(unsolvableQuote, SAMPLE_SNAPSHOT.effectiveRules)
  assert.equal(unsolvablePresets[1].unsolvable, true)
  assert.equal(unsolvablePresets[1].quoteAmountCents, null)
  assert.equal(unsolvablePresets[2].unsolvable, true)
  assert.equal(unsolvablePresets[2].quoteAmountCents, null)

  // P2 #2: High fundingDays (400) must stress upward to 430, never downward to 365
  const highFundQuote = { ...structuredClone(quote), inputs: { ...quote.inputs, fundingDays: 400 } }
  const highFundPresets = seams.computeSandboxPresets(highFundQuote, SAMPLE_SNAPSHOT.effectiveRules)
  assert.equal(highFundPresets[3].fundingDays, 430)

  // P2 #2: Loss quote cost breakdown sums <= 1000 tenths for 4 cost segments (no overflow) and includes loss segment
  const lossEval = evaluateSingleQuote(
    { ...quote.inputs, quoteAmountCents: 300_000_000 },
    DEFAULT_RULES.quote,
  )
  assert.ok(lossEval.costs.grossProfitCents < 0n, 'setup quote must be loss-making')
  const lossBars = seams.computeCostBreakdownBars(lossEval)
  const costSum = lossBars.filter((b: any) => b.key !== 'profit').reduce((acc: number, b: any) => acc + b.pctTenths, 0)
  assert.ok(costSum >= 998 && costSum <= 1002, `4 cost segments on loss quote must normalize to ~1000 tenths, got ${costSum}`)
  const lossSeg = lossBars.find((b: any) => b.tone === 'loss')
  assert.ok(lossSeg && lossSeg.pctTenths > 0, 'loss quote must emit loss segment')

  // P2 #3: Missing required field or negative cost/rate/days returns null instead of inventing financial defaults
  const missingFieldQuote = { ...structuredClone(quote), inputs: { ...quote.inputs } }
  delete missingFieldQuote.inputs.avgFundedCents
  assert.equal(seams.normalizeQuoteCalcInput(missingFieldQuote, SAMPLE_SNAPSHOT.effectiveRules), null)
  const negCostQuote = { ...structuredClone(quote), inputs: { ...quote.inputs, directCostCents: -100 } }
  assert.equal(seams.normalizeQuoteCalcInput(negCostQuote, SAMPLE_SNAPSHOT.effectiveRules), null)
  const oddRules = { ...structuredClone(SAMPLE_SNAPSHOT.effectiveRules), quote: { ...SAMPLE_SNAPSHOT.effectiveRules.quote, floorMarginBps: 1250 } }
  const oddQuote = { ...structuredClone(quote), floorMarginBps: 1250 }
  const oddPresets = seams.computeSandboxPresets(oddQuote, oddRules)
  assert.equal(oddPresets[1].pctLabel, '12.5%')
  assert.equal(seams.formatAmountLabel(123.45), '—')

  // P2 #4: English mode chrome has zero CJK UI leaks from cockpit-seams
  const enT = (k: string): string => ({
    readonly: 'Read-only',
    localFolderLabel: 'Local data folder',
    dockStatusMissing: 'No readable ledger detected yet',
    dockStatusRefreshFail: 'Refresh failed · using cached ledger',
    dockStatusRefreshFailPrefix: 'Refresh failed',
    dockStatusDemo: 'Demo ledger',
    dockStatusLive: 'Live ledger',
    dockStatusLag: 'L1 lag',
    dockDaysUnit: 'd',
    heroBadgeReject: 'Below floor · reject',
    heroBadgeReview: 'Quote review',
    heroTitleQuoteSuffix: 'quote review',
    heroSubQuote: 'check floor price and key terms',
    heroActionSandbox: 'Sandbox →',
    heroBadgeRisksSuffix: 'risks',
    heroBadgeNeedsCheck: 'Needs check',
    heroTitleDealSuffix: 'risk check',
    heroSubDealFallback: 'Check blockers and original evidence',
    heroActionDossier: 'Dossier →',
    heroBadgeOverdue: 'Overdue collection',
    heroBadgeOverdueMultiPrefix: 'Overdue',
    heroBadgeOverdueMultiSuffix: 'items',
    heroTitleOverdueSuffix: 'collection follow-up',
    heroSubOverduePrefix: 'Overdue',
    heroSubOverdueSuffix: 'd to verify',
    heroBadgeUnverified: 'Missing evidence',
    heroTitleUnverifiedSuffix: 'missing clues',
    heroSubUnverified: 'Evidence missing; verify tables and notes',
    qlGroupQuote: 'Quick quote',
    qlGroupWeekly: 'Weekly check',
    qlGroupPaste: 'Paste note',
    qlGroupDrafts: 'Saved drafts',
    qlQuoteLabelSuffix: 'price check',
    qlQuoteGenericLabel: 'Paste quote to check',
    qlQuoteGenericDetail: 'Add ledger table or paste numbers',
    qlWeeklyLabel: 'Weekly read-only check',
    qlWeeklyDetailPrefix: 'As of',
    qlWeeklyDetailEmpty: 'Connect data to reconcile',
    qlPasteLabel: 'Paste chat / meeting note',
    qlPasteDetail: 'Open blank topic and focus input',
  }[k] ?? k)
  const enSources = seams.buildLedgerSources(SAMPLE_SNAPSHOT, null, [], enT)
  assert.equal(/[\u4e00-\u9fff]/.test(enSources[0].label + enSources[0].detail), false, `EN source chrome leaked CJK: ${JSON.stringify(enSources[0])}`)
  const enGroups = seams.buildQuickLaunchGroups(SAMPLE_SNAPSHOT, [], enT)
  assert.equal(/[\u4e00-\u9fff]/.test(enGroups.map((g: any) => g.title).join('|')), false, `EN quick-launch titles leaked CJK: ${JSON.stringify(enGroups.map((g: any) => g.title))}`)
  const enCards = seams.buildHeroDecisionCards(SAMPLE_SNAPSHOT, {}, enT)
  assert.equal(/[\u4e00-\u9fff]/.test(enCards.map((c: any) => `${c.metric}|${c.badge}|${c.rightActionLabel}`).join('|')), false, `EN hero chrome leaked CJK: ${JSON.stringify(enCards)}`)

  // P2 #4: demo+lag preserves BOTH 演示 and lag; stale snapshot error surfaces reason
  const demoLagSnap = cloneSnapshot({ demo: true, freshness: { lagDays: 3 } })
  const demoLagSource = seams.buildLedgerSources(demoLagSnap, null)[0]
  assert.match(demoLagSource.detail, /演示/)
  assert.match(demoLagSource.detail, /滞后 3 天/)
  const staleErrSource = seams.buildLedgerSources(SAMPLE_SNAPSHOT, 'timeout')[0]
  assert.match(staleErrSource.detail, /timeout/)
})

test('Issue 01 P1 #3/#4/#5/#7/#8/#9: Cordis scope, PickOutcome, draft preserve, rightbar guards, file address round-trip, and dataDir base', () => {
  // P1 #8: buildSessionFileAddress matches DSH parseFileAddress round-trip & rejects traversal/encoded escapes
  const env = loadClientPlugin()
  const { seams } = env.plugin
  const posixAddr = seams.buildSessionFileAddress('s1', '/tmp/deals-workspace/生意管家', '报价/报价单.csv')
  assert.equal(
    posixAddr,
    'dsh-resource://file/session/s1//tmp/deals-workspace/%E7%94%9F%E6%84%8F%E7%AE%A1%E5%AE%B6/%E6%8A%A5%E4%BB%B7/%E6%8A%A5%E4%BB%B7%E5%8D%95.csv',
  )
  const parsedPosix = parseFileAddress(posixAddr)
  assert.deepEqual(parsedPosix, { scope: 'session', sessionId: 's1', path: '/tmp/deals-workspace/生意管家/报价/报价单.csv' })

  const winAddr = seams.buildSessionFileAddress('s1', 'C:/work/生意管家', '报价/报价单.csv')
  assert.equal(winAddr, 'dsh-resource://file/session/s1/C:/work/%E7%94%9F%E6%84%8F%E7%AE%A1%E5%AE%B6/%E6%8A%A5%E4%BB%B7/%E6%8A%A5%E4%BB%B7%E5%8D%95.csv')
  assert.deepEqual(parseFileAddress(winAddr), { scope: 'session', sessionId: 's1', path: 'C:/work/生意管家/报价/报价单.csv' })

  for (const bad of [
    ['s1', '/tmp/ws', '../etc/passwd'],
    ['s1', '/tmp/ws', '%2e%2e/secret'],
    ['s1', '/tmp/ws', 'a/%2f/b'],
    ['s1', '/tmp/ws', 'a/./b'],
    ['s1', '/tmp/ws', '/etc/passwd'],
    ['s1/../s2', '/tmp/ws', 'a.csv'],
    ['s1/s2', '/tmp/ws', 'a.csv'],
    ['s1', '/tmp/../etc', 'a.csv'],
    ['s1', '/tmp/ws', 'a\0b.csv'],
  ] as const) {
    assert.equal(seams.buildSessionFileAddress(bad[0], bad[1], bad[2]), null, `must reject unsafe input: ${JSON.stringify(bad)}`)
  }
  assert.equal(
    seams.buildSessionFileAddress('s1', '/tmp/ws', 'report..v2.csv'),
    'dsh-resource://file/session/s1//tmp/ws/report..v2.csv',
    'benign double-dot inside filename must remain allowed',
  )

  // P1 #4: @ inputTrigger returns valid DSH PickOutcome shape (no duplicate / inputTrigger)
  const atTrigger = env.triggerSources.find((s) => s.trigger === '@')
  assert.ok(atTrigger)
  assert.equal(env.triggerSources.some((s) => s.trigger === '/'), false)
  const atPick = atTrigger.onPick({ candidate: { label: '江北机场' } })
  assert.equal(atPick?.text, '@江北机场 ')
  assert.equal('kind' in atPick, false)

  // P1 #7: unmounted rightbar must never throw across shortcut or deals-sandbox commandUi action
  const unmountedEnv = loadClientPlugin({
    serviceOverrides: {
      sidebarRight: {
        mounted: { getSnapshot: () => undefined },
        openTab() { throw new Error('sidebarRight: no session surface is mounted') },
        toggleExpanded() { throw new Error('sidebarRight: no session surface is mounted') },
      },
    },
  })
  unmountedEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  const sandboxCmd = unmountedEnv.commandContributions.find((c) => c.name === 'deals-sandbox')
  assert.ok(sandboxCmd)
  assert.doesNotThrow(() => sandboxCmd.ui.run({ sessionId: 's1' }))
  const sandboxShortcut = unmountedEnv.shortcuts.find((s) => s.id === 'deals.sandbox')
  assert.doesNotThrow(() => sandboxShortcut.resolve().run())

  // V10 Plan A: composer.dock stays empty when standalone & all sources included; renders excluded chip when checked === false && !disabled
  const dockReg = env.activeRegs().find((r) => r.opts.name === 'conversation.composer.dock' && r.opts.id === 'deals-composer-dock')!
  env.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  env.plugin.fusionStore.setSeamExtensions({
    inputMenuSourcesSection: {
      id: 'sources',
      title: '本次提问资料',
      items: [
        { id: 'src-toggle-src-local', label: '本机资料文件夹', checked: true, onSelect: () => {} },
        { id: 'src-toggle-src-yonyou', label: '用友财务（只读）', checked: true, onSelect: () => {} },
      ],
    },
  })
  assert.equal(renderToStaticMarkup(React.createElement(dockReg.comp, {
    sessionId: 's1',
    t: (k: string) => k,
    useSessions: (sel: (s: { byId: Record<string, { projectionValues: { agentPreset: string } }> }) => unknown) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals' } } } }),
  })), '', 'Plan A must hide composer dock when all sources are included')

  // Disabled (expired / offline) sources must NOT render as user-excluded chips with a dead restore button
  env.plugin.fusionStore.setSeamExtensions({
    inputMenuSourcesSection: {
      id: 'sources',
      title: '本次提问资料',
      items: [
        { id: 'src-toggle-src-local', label: '本机资料文件夹', checked: true, onSelect: () => {} },
        { id: 'src-toggle-feishu', label: '飞书（授权已过期）', checked: false, disabled: true, onSelect: () => { throw new Error('must not expose restore on disabled source') } },
        { id: 'src-toggle-yonyou', label: '用友财务（离线暂停）', checked: false, disabled: true, onSelect: () => { throw new Error('must not expose restore on disabled source') } },
      ],
    },
  })
  assert.equal(renderToStaticMarkup(React.createElement(dockReg.comp, {
    sessionId: 's1',
    t: (k: string) => k,
    useSessions: (sel: (s: { byId: Record<string, { projectionValues: { agentPreset: string } }> }) => unknown) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals' } } } }),
  })), '', 'Plan A must NOT show excluded-source chip for disabled expired/offline sources')

  let restored = 0
  env.plugin.fusionStore.setSeamExtensions({
    inputMenuSourcesSection: {
      id: 'sources',
      title: '本次提问资料',
      items: [
        { id: 'src-toggle-src-local', label: '本机资料文件夹', checked: true, onSelect: () => {} },
        { id: 'src-toggle-src-yonyou', label: '用友财务（只读）', checked: false, onSelect: () => { restored += 1 } },
      ],
    },
  })
  const excludedTree = renderTreeWithHooks(dockReg.comp, {
    sessionId: 's1',
    t: (k: string) => k,
    useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals' } } } }),
  })
  const restoreBtn = findElements(excludedTree, (el) => el.type === 'button' && el.props?.['data-testid'] === 'deals-excluded-source-restore-src-yonyou')[0]
  assert.ok(restoreBtn, 'excluded source must render restore button chip')
  restoreBtn.props.onClick()
  assert.equal(restored, 1)

  // P1 #3: DealsSandboxTab passes scoped Cordis actx (not string sessionId) to conversation.input.for
  const drafted: string[] = []
  const scopedEnv = loadClientPlugin({
    serviceOverrides: {
      sessions: { scope: (id: string) => ({ __scoped: id }) },
      conversation: {
        input: {
          for(actx: any) {
            if (!actx || typeof actx !== 'object' || actx.__scoped !== 's1') {
              throw new Error(`expected scoped actx, got ${typeof actx}`)
            }
            return { setDraft: (txt: string) => drafted.push(txt) }
          },
        },
      },
    },
  })
  scopedEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  const sandboxTabReg = scopedEnv.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/sandbox')!
  const sandboxTree = renderTreeWithHooks(sandboxTabReg.comp, { sessionId: 's1', t: (k: string) => k })
  const sandboxPanel = findElements(sandboxTree, (el) => typeof el.props?.onInsertDraft === 'function')[0]
  assert.ok(sandboxPanel, 'DealsSandboxTab must pass onInsertDraft to QuoteSandboxPanel')
  sandboxPanel.props.onInsertDraft('试算草稿')
  assert.deepEqual(drafted, ['试算草稿'])

  // Fallback when sessions.scope throws
  const brokenScopeEnv = loadClientPlugin({
    serviceOverrides: {
      sessions: { scope() { throw new Error('scope unavailable') } },
      conversation: { input: { for() { throw new Error('must not be called') } } },
    },
  })
  brokenScopeEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  const brokenSandboxReg = brokenScopeEnv.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/sandbox')!
  const brokenTree = renderTreeWithHooks(brokenSandboxReg.comp, { sessionId: 's1', t: (k: string) => k })
  const brokenPanel = findElements(brokenTree, (el) => typeof el.props?.onInsertDraft === 'function')[0]
  assert.doesNotThrow(() => brokenPanel.props.onInsertDraft('兜底草稿'))
  assert.equal(brokenScopeEnv.plugin.fusionStore.getSnapshot().pendingSeedPrompts.s1, '兜底草稿')

  // P1 #9: Both DealsDossierTab and DealsToolView pass dataDir (NOT parent expectedWorkspaceDir) to openContent
  const dossierOpened: any[] = []
  const dossierEnv = loadClientPlugin({
    serviceOverrides: {
      sidebarRight: {
        opened: dossierOpened,
        openContent(kind: string, params: any, opts: any) { dossierOpened.push({ kind, params, opts }) },
        openTab() {},
        toggleExpanded() {},
      },
    },
  })
  dossierEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  dossierEnv.plugin.fusionStore.setFocusAnchor('OPP-1102', 's1')
  const dossierReg = dossierEnv.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')!
  const dossierTree = renderTreeWithHooks(dossierReg.comp, { sessionId: 's1', t: (k: string) => k })
  const evBtns = findElements(dossierTree, (el) => el.type === 'button' && el.props?.className === 'dbt-evidence-btn')
  assert.ok(evBtns.length >= 1, 'dossier must expose evidence button for OPP-1102')
  evBtns[0].props.onClick()
  assert.equal(dossierOpened[0]?.params?.workspaceDir, demoDataDir, 'dossier must pass dataDir, not parent workspace dir')

  // P1 #1 (re-verify): snapshot lacking dataDir & workspaceBinding.dataDir must NOT fall back to parent expectedWorkspaceDir
  const noDataDirSnap = cloneSnapshot({ dataDir: undefined, workspaceBinding: { expectedWorkspaceDir: dirname(demoDataDir) } })
  dossierEnv.plugin.fusionStore.setSnapshotData(noDataDirSnap)
  // Re-bind anchor to the new snapshotVersion (stale anchors from prior versions are now fenced out by focusAnchorVersion).
  dossierEnv.plugin.fusionStore.setFocusAnchor('OPP-1102', 's1')
  const dossierNoDirTree = renderTreeWithHooks(dossierReg.comp, { sessionId: 's1', t: (k: string) => k })
  const evBtns2 = findElements(dossierNoDirTree, (el) => el.type === 'button' && el.props?.className === 'dbt-evidence-btn')
  evBtns2[0].props.onClick()
  assert.equal(dossierOpened[1]?.params?.workspaceDir, undefined, 'dossier must NOT fall back to parent expectedWorkspaceDir')

  // P2 #1 (re-verify): readSessionPreset calls props.useSessions unconditionally even when sessionId is undefined
  let useSessionsCalls = 0
  const compBtnForHook = env.activeRegs().find((r) => r.opts.name === 'conversation.input.right' && r.opts.id === 'deals-companion-btn')!
  renderTreeWithHooks(compBtnForHook.comp, {
    sessionId: undefined,
    t: (k: string) => k,
    useSessions: (sel: any) => { useSessionsCalls += 1; return sel({ byId: {} }) },
  })
  assert.equal(useSessionsCalls, 1, 'readSessionPreset must call props.useSessions unconditionally even when sessionId is undefined')

  const tvOpened: any[] = []
  const tvEnv = loadClientPlugin({
    serviceOverrides: {
      sidebarRight: {
        opened: tvOpened,
        openContent(kind: string, params: any, opts: any) { tvOpened.push({ kind, params, opts }) },
        openTab() {},
        toggleExpanded() {},
      },
    },
  })
  tvEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  const tvReg = tvEnv.activeRegs().find((r) => r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_quote')!
  const tvTree = renderTreeWithHooks(tvReg.comp, {
    t: (k: string) => k,
    phase: 'result',
    block: {
      meta: {
        schemaVersion: 1,
        kind: 'deals_quote',
        asOf: '2026-12-18',
        quarter: '2026Q4',
        evidenceRouteCompatible: true,
        rows: [{ label: '毛利率', value: '8.86%' }],
        evidenceChips: [{ evidenceId: 'ev_1234567890abcdef1234', file: '报价/报价单.csv', locator: '第 2 行', excerpt: '8800000', verified: true }],
      },
    },
  })
  const chipBtns = findElements(tvTree, (el) => el.type === 'button' && el.props?.['data-evidence-chip'])
  assert.equal(chipBtns.length, 1)
  chipBtns[0].props.onClick()
  assert.equal(tvOpened[0]?.params?.workspaceDir, demoDataDir, 'toolview chip must pass dataDir, not undefined')

  // V10: shared Settings keeps read-only summary; standalone removes footer dock & Settings billboard
  const extEnv = loadClientPlugin()
  extEnv.plugin.fusionStore.setSnapshotData(SAMPLE_SNAPSHOT)
  assert.equal(extEnv.activeRegs().some((r) => r.opts.name === 'sidebar.footer.action' && r.opts.id === 'deals-ledger-dock'), false)
  assert.equal(extEnv.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), false)

  // Seam #4: EvidenceSidebarTab hides tab switcher for single tab, shows provenance & dual tabs when provided
  const evReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/evidence')!
  const singleTabHtml = renderToStaticMarkup(React.createElement(evReg.comp, {
    t: (k: string) => k,
    params: { evidenceId: 'ev_00000000000000000002', file: '报价/报价单.csv', locator: '第 2 行', excerpt: '8800000' },
  }))
  assert.doesNotMatch(singleTabHtml, /data-testid="evidence-tab-bar"/)
  assert.doesNotMatch(singleTabHtml, /data-testid="evidence-remote-provenance"/)
  const dualTabHtml = renderToStaticMarkup(React.createElement(evReg.comp, {
    t: (k: string) => k,
    params: {
      evidenceId: 'ev_00000000000000000002',
      file: '报价/报价单.csv',
      locator: '第 2 行',
      excerpt: '8800000',
      remoteProvenance: { providerLabel: '腾讯文档', fetchedAt: '2026-12-21 09:44', readOnlyVerified: true, untrustedExternal: true, sourceUri: 'https://docs.qq.com/sheet/demo' },
      tabs: [{ id: 'original', label: '会议原文' }, { id: 'compare', label: '口径对比' }],
    },
  }))
  assert.match(dualTabHtml, /data-testid="evidence-remote-provenance"/)
  assert.match(dualTabHtml, /data-testid="evidence-tab-bar"/)
  assert.match(dualTabHtml, /口径对比/)
})

test('Issue 01 class guard: all Icon names used across cockpit render non-empty SVG geometry', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const guideReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.tab.guide')!
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(guideReg.comp, { t: (k: string) => k })), /<svg[^>]*><\/svg>/)
  const trailingReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-ledger')!
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(trailingReg.comp, { t: (k: string) => k, wide: true })), /<svg[^>]*><\/svg>/)
  const integNavReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist' && r.opts.id === 'deals-integrations')!
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(integNavReg.comp, { size: 16 })), /<svg[^>]*><\/svg>/)
  const compBtnReg = env.activeRegs().find((r) => r.opts.name === 'conversation.input.right' && r.opts.id === 'deals-companion-btn')!
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(compBtnReg.comp, {
    sessionId: 's1',
    t: (k: string) => k,
    useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals' } } } }),
  })), /<svg[^>]*><\/svg>/)
  store.setSnapshotData(cloneSnapshot({ shellMode: 'shared' }))
  store.setSnapshotData(cloneSnapshot({ shellMode: 'standalone' }))
  store.setSnapshotData(cloneSnapshot({ shellMode: 'shared' }))
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.input.permission'), false)
})
