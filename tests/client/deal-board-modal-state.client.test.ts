import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateSingleQuote, formatBpsBig } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import {
  isTopStackedDialog,
  registerStackedDialog,
  resetStackedDialogRegistry,
} from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'
import { createDealBoardViews } from '../../packages/dsh-deals-butler/src/client/deal-board-view.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { createSandboxComponents } from '../../packages/dsh-deals-butler/src/client/sandbox-view.ts'
import { createSessionFusion, createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { find, findAll, hookReact, mount } from '../helpers/client-hooks.ts'

const require = createRequire(import.meta.url)
const ts = require('typescript') as {
  ScriptTarget: { ES2022: number }
  ModuleKind: { CommonJS: number }
  transpileModule(src: string, opts: Record<string, unknown>): { outputText: string }
  createSourceFile(fileName: string, src: string, lang: number, setParents?: boolean): any
  isImportDeclaration(n: any): boolean
  isExportDeclaration(n: any): boolean
  isStringLiteral(n: any): boolean
  isCallExpression(n: any): boolean
  isIdentifier(n: any): boolean
  isMethodDeclaration(n: any): boolean
  isPropertyAssignment(n: any): boolean
  isFunctionExpression(n: any): boolean
  isArrowFunction(n: any): boolean
  isBlock(n: any): boolean
  isObjectLiteralExpression(n: any): boolean
  forEachChild(n: any, cb: (c: any) => void): void
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const SRC_DIR = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'src')
const CLIENT_ENTRY = join(SRC_DIR, 'client', 'index.ts')
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup

const enDict = flattenLocale(en)
const zhDict = flattenLocale(zh)
const tEn = (key: string) => enDict[key] ?? key
const tZh = (key: string) => zhDict[key] ?? key

// Build live client bundle from src/ in memory so tests never race lib/ writes during parallel waves.
let cachedClientBundle: string | null = null
function buildLiveClientBundle(): string {
  if (cachedClientBundle !== null) return cachedClientBundle
  const collectImports = (filePath: string, sourceText: string): string[] => {
    const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022)
    const specs: string[] = []
    const visit = (node: any): void => {
      if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        if (!node.importClause?.isTypeOnly) specs.push(node.moduleSpecifier.text)
        return
      }
      if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        if (!node.isTypeOnly) specs.push(node.moduleSpecifier.text)
        return
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
    return specs
  }
  const resolveLocal = (fromFile: string, spec: string): string => {
    const base = resolve(dirname(fromFile), spec)
    for (const c of [base, `${base}.ts`, base.replace(/\.js$/, '.ts'), join(base, 'index.ts')]) {
      if (existsSync(c) && c.endsWith('.ts')) return c
    }
    throw new Error(`cannot resolve ${spec} from ${fromFile}`)
  }
  const modKey = (abs: string) => `./${relative(SRC_DIR, abs).split(sep).join('/')}`
  const visited = new Set<string>()
  const order: string[] = []
  const sources = new Map<string, string>()
  const visit = (file: string): void => {
    if (visited.has(file)) return
    visited.add(file)
    const text = readFileSync(file, 'utf8')
    sources.set(file, text)
    for (const spec of collectImports(file, text)) {
      if (spec.startsWith('.')) visit(resolveLocal(file, spec))
    }
    order.push(file)
  }
  visit(CLIENT_ENTRY)
  const transpile = (abs: string, text: string) => ts.transpileModule(text, {
    fileName: abs,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      verbatimModuleSyntax: false,
    },
  }).outputText.trim()
  const rewrite = (code: string, fromFile: string, callName: string) =>
    code.replace(/\brequire\((['"])([^'"]+)\1\)/g, (full, q: string, spec: string) =>
      spec.startsWith('.') ? `${callName}(${q}${modKey(resolveLocal(fromFile, spec))}${q})` : full)

  const injectHost = (fileName: string, js: string): string => {
    const sf = ts.createSourceFile(fileName, js, ts.ScriptTarget.ES2022, true)
    const ins: { pos: number; text: string }[] = []
    const walk = (node: any): void => {
      if (ts.isCallExpression(node) && node.arguments?.length >= 1 && ts.isObjectLiteralExpression(node.arguments[0])) {
        const expr = typeof node.expression?.pos === 'number' ? js.slice(node.expression.pos, node.expression.end).trim() : ''
        if (expr.endsWith('__ModuleLoader__.load')) {
          ts.forEachChild(node.arguments[0], (prop: any) => {
            if (prop.name?.text !== 'factory') return
            const fn = ts.isMethodDeclaration(prop) ? prop : prop.initializer
            if (!fn?.body || !ts.isBlock(fn.body)) return
            const brace = js.indexOf('{', fn.body.pos)
            if (brace >= 0) ins.push({ pos: brace + 1, text: '\n__dealsHostRequire = require;' })
          })
        }
      }
      ts.forEachChild(node, walk)
    }
    walk(sf)
    ins.sort((a, b) => b.pos - a.pos)
    let out = js
    for (const item of ins) out = `${out.slice(0, item.pos)}${item.text}${out.slice(item.pos)}`
    return out
  }

  const helpers = order.filter((f) => f !== CLIENT_ENTRY).map((file) =>
    `  ${JSON.stringify(modKey(file))}: function(exports, require, module) {\n${rewrite(transpile(file, sources.get(file)!), file, 'require')}\n  }`)
  const entryJs = rewrite(injectHost(CLIENT_ENTRY, transpile(CLIENT_ENTRY, sources.get(CLIENT_ENTRY)!)), CLIENT_ENTRY, '__dealsRequire')
  cachedClientBundle = [
    '(function(){',
    'var __dealsHostRequire = null; var __dealsMods = {}; var __dealsDefs = {',
    helpers.join(',\n'),
    '};',
    'function __dealsRequire(id){',
    '  if(Object.prototype.hasOwnProperty.call(__dealsDefs, id)){',
    '    if(!Object.prototype.hasOwnProperty.call(__dealsMods, id)){ var m={exports:{}}; __dealsMods[id]=m; __dealsDefs[id](m.exports, __dealsRequire, m); }',
    '    return __dealsMods[id].exports;',
    '  }',
    '  if(id==="react" && typeof __dealsHostRequire==="function") return __dealsHostRequire(id);',
    '  throw new Error("unexpected module: "+id);',
    '}',
    'var __m={exports:{}}; (function(exports,module){', entryJs, '})(__m.exports, __m);',
    '})();',
  ].join('\n')
  return cachedClientBundle
}

function loadLivePlugin(reactImpl: unknown = React, globals: Record<string, unknown> = {}) {
  let definition: { factory: (req: (name: string) => unknown) => any } | undefined
  const win = {
    __ModuleLoader__: {
      load(value: { factory: (req: (name: string) => unknown) => any }) {
        definition = value
      },
    },
  }
  vm.runInNewContext(buildLiveClientBundle(), {
    window: win,
    fetch: globals.fetch ?? (async () => new Response('{}', { status: 200 })),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
    ...globals,
  })
  return definition!.factory((name: string) => {
    if (name === 'react') return reactImpl
    throw new Error(`unexpected client module: ${name}`)
  })
}

async function demoSnap(demo = true) {
  return { ok: true as const, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo })) }
}

interface FakeEl {
  readonly id: string
  readonly tagName: string
  disabled: boolean
  tabIndex: number
  focused: number
  focus(): void
  getAttribute(name: string): string | null
  closest(): null
}

function makeFakeDocument() {
  const listeners = new Map<string, Array<{ fn: (ev: any) => void; capture: boolean }>>()
  let activeElement: FakeEl | null = null
  const elById = new Map<string, FakeEl>()

  const mkEl = (id: string, tagName = 'BUTTON'): FakeEl => {
    const el: FakeEl = {
      id,
      tagName,
      disabled: false,
      tabIndex: 0,
      focused: 0,
      focus() {
        el.focused += 1
        activeElement = el
      },
      getAttribute(name: string) {
        return name === 'tabindex' ? String(el.tabIndex) : null
      },
      closest() {
        return null
      },
    }
    elById.set(id, el)
    return el
  }

  const mkContainer = (elements: FakeEl[]) => ({
    querySelectorAll: () => elements,
    contains: (node: unknown) => elements.includes(node as FakeEl),
    focus: () => { if (elements[0]) elements[0].focus() },
  })

  const doc = {
    get activeElement() { return activeElement },
    set activeElement(v: FakeEl | null) { activeElement = v },
    getElementById: (id: string) => elById.get(id) ?? null,
    addEventListener(type: string, fn: (ev: any) => void, capture?: boolean | { capture?: boolean }) {
      const cap = typeof capture === 'boolean' ? capture : Boolean(capture?.capture)
      const list = listeners.get(type) ?? []
      list.push({ fn, capture: cap })
      listeners.set(type, list)
    },
    removeEventListener(type: string, fn: (ev: any) => void, capture?: boolean | { capture?: boolean }) {
      const cap = typeof capture === 'boolean' ? capture : Boolean(capture?.capture)
      const list = listeners.get(type) ?? []
      const idx = list.findIndex((item) => item.fn === fn && item.capture === cap)
      if (idx >= 0) list.splice(idx, 1)
    },
    dispatchKey(key: string, opts: { shiftKey?: boolean } = {}) {
      let stopped = false
      let defaultPrevented = false
      const ev = {
        key,
        shiftKey: Boolean(opts.shiftKey),
        target: activeElement,
        preventDefault() { defaultPrevented = true },
        stopPropagation() {},
        stopImmediatePropagation() { stopped = true },
      }
      const list = [...(listeners.get('keydown') ?? [])]
      const ordered = [...list.filter((l) => l.capture), ...list.filter((l) => !l.capture)]
      for (const item of ordered) {
        if (stopped) break
        item.fn(ev)
      }
      return { defaultPrevented, stopped }
    },
  }

  return { doc, mkEl, mkContainer }
}

test('BUG-424: QuoteSandboxPanel merges personDays and all SANDBOX_PREFILL_FIELDS via shared list', async () => {
  const sandboxModule = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  assert.deepEqual(
    (sandboxModule as Record<string, unknown>).SANDBOX_PREFILL_FIELDS,
    ['quoteWan', 'personDays', 'warrantyYears', 'fundingDays', 'advancePct'],
    'SANDBOX_PREFILL_FIELDS must be exported with all 5 fields',
  )
  const ui = createUiPrimitives(hookReact as any)
  const sandboxMod = createSandboxComponents(hookReact as any, ui)
  const data = await demoSnap(true)
  const quote = (data.quotes.quotes as readonly any[]).find((q: any) => q.quoteId === 'BJ-2026-1201')!
  let consumed = 0
  const mounted = mount(sandboxMod.QuoteSandboxPanel, {
    t: tZh,
    quote,
    effectiveRules: data.effectiveRules,
    prefillParams: { quoteId: 'BJ-2026-1201', personDays: '1000' },
    onPrefillConsumed: () => { consumed += 1 },
  })
  const pdInput = find(mounted.element, (el: any) => el?.props?.['data-sandbox-field'] === 'personDays')
  assert.equal(pdInput?.props?.value, '1000', 'personDays prefill must update draft input to 1000')
  assert.equal(consumed, 1)
  mounted.unmount()

  // Complementary terms preset must keep working (35% advance / 90d funding)
  let consumed2 = 0
  const mounted2 = mount(sandboxMod.QuoteSandboxPanel, {
    t: tZh,
    quote,
    effectiveRules: data.effectiveRules,
    prefillParams: { quoteId: 'BJ-2026-1201', advancePct: '35', fundingDays: '90' },
    onPrefillConsumed: () => { consumed2 += 1 },
  })
  const advInput = find(mounted2.element, (el: any) => el?.props?.['data-sandbox-field'] === 'advancePct')
  const fundInput = find(mounted2.element, (el: any) => el?.props?.['data-sandbox-field'] === 'fundingDays')
  assert.equal(advInput?.props?.value, '35')
  assert.equal(fundInput?.props?.value, '90')
  assert.equal(consumed2, 1)
  mounted2.unmount()
})

test('BUG-424 + Bonus: DealBriefDrawer inline preset respects blueprintOverlay and passes personDays prefill', async () => {
  const ui = createUiPrimitives(hookReact as any)
  const { QuoteSandboxPanel } = createSandboxComponents(hookReact as any, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(hookReact as any, ui, { QuoteSandboxPanel })
  const data = await demoSnap(true)
  const jb = (data.dealBoard.deals as readonly any[]).find((d: any) => d.id === 'OPP-1101')!
  const overlay = {
    costAdjusters: [{
      id: 'adj-fee',
      label: 'Channel fee',
      kind: 'cost' as const,
      basis: 'revExVat' as const,
      rateBps: 500,
      enabled: true,
    }],
  }
  const patchedData = {
    ...data,
    quotes: {
      ...data.quotes,
      quotes: (data.quotes.quotes as readonly any[]).map((q: any) => (q.quoteId === 'BJ-2026-1201' ? { ...q, blueprintOverlay: overlay } : q)),
    },
  }
  const baseQuote = patchedData.quotes.quotes.find((q: any) => q.quoteId === 'BJ-2026-1201')!
  const expectedEval = evaluateSingleQuote(
    { ...baseQuote.inputs, personDaysHundredths: 100_000 },
    {
      floorMarginBps: baseQuote.floorMarginBps,
      targetMarginBps: baseQuote.targetMarginBps,
      maxStandardWarrantyYears: DEFAULT_RULES.quote.maxStandardWarrantyYears,
      minAdvanceRatioBps: DEFAULT_RULES.quote.minAdvanceRatioBps,
      fundingDaysAlert: DEFAULT_RULES.quote.fundingDaysAlert,
    },
    overlay,
  )
  const expectedMargin = formatBpsBig(expectedEval.costs.grossMarginBps)

  const mounted = mount(DealBriefDrawer, {
    t: tZh,
    deal: jb,
    allDeals: data.dealBoard.deals,
    data: patchedData,
    initialL2Mode: 'none',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })
  const cutBtn = findAll(mounted.element, (el: any) => el?.type === 'button' && el?.props?.children === tZh('v8.inlineAskCutDays'))[0]
  assert.ok(cutBtn, 'cut person-days chip must exist')
  mounted.act(() => cutBtn.props.onClick())
  const replyAnswer = find(mounted.element, (el: any) => el?.props?.className === 'dbt-v8-reply-a')
  assert.ok(String(replyAnswer?.props?.children).includes(expectedMargin), `expected inline reply margin ${expectedMargin}, got ${replyAnswer?.props?.children}`)
  mounted.unmount()
})

test('BUG-425: HomeView scopes DealBriefDrawer Next/Prev strictly to visible filtered/searched/uncollapsed deals', async () => {
  const data = await demoSnap(true)
  const plugin = loadLivePlugin(hookReact)
  const HomeView = plugin.components.HomeView
  const mounted = mount(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} })

  const boardEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.board)
  assert.ok(boardEl, 'HomeView must render DealBoardHome')

  // Lift filter to 'negotiating' (5 deals) and open OPP-1101
  assert.equal(typeof boardEl.props.onStageFilterChange, 'function', 'HomeView must lift stageFilter to DealBoardHome')
  mounted.act(() => boardEl.props.onStageFilterChange('negotiating'))
  const opp1101 = (data.dealBoard.deals as readonly any[]).find((d: any) => d.id === 'OPP-1101')!
  mounted.act(() => boardEl.props.onSelectDeal(opp1101.id))

  const drawerEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal?.id === 'OPP-1101')
  assert.ok(drawerEl, 'DealBriefDrawer must be open on OPP-1101')
  const negIds = (data.dealBoard.deals as readonly any[]).filter((d: any) => d.stage === 'negotiating').map((d: any) => d.id)
  assert.deepEqual(Array.from(drawerEl.props.allDeals, (d: any) => d.id), negIds, 'allDeals must match exact filtered negotiating list')

  // Search filter matching 2 deals -> drawer navigation strictly those 2 deals
  mounted.act(() => {
    boardEl.props.onStageFilterChange('all')
    boardEl.props.onSearchQueryChange('港')
  })
  const drawerSearch = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal)
  const expectedSearch = (data.dealBoard.deals as readonly any[]).filter((d: any) =>
    `${d.displayName} ${d.name} ${d.customer} ${d.owner} ${d.id} ${d.sourceId ?? ''}`.toLowerCase().includes('港'))
  assert.ok(drawerSearch.props.allDeals.length === expectedSearch.length && expectedSearch.length > 0 && expectedSearch.length < data.dealBoard.deals.length)

  // Default collapsed 'past' deals must NOT appear in allDeals when stageFilter === 'all' and search === ''
  mounted.act(() => boardEl.props.onSearchQueryChange(''))
  const drawerCollapsed = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal)
  assert.equal(drawerCollapsed.props.allDeals.some((d: any) => d.stage === 'past'), false, 'collapsed past deals must not leak into drawer navigation')
  mounted.unmount()
})

test('BUG-426 & BUG-445: LIFO stacked modal focus trap & Escape isolation across DealBriefDrawer, DrawerShell, and SmartRouterModal', async () => {
  resetStackedDialogRegistry()
  const { doc, mkEl, mkContainer } = makeFakeDocument()
  const prevDoc = (globalThis as any).document
  ;(globalThis as any).document = doc

  try {
    const dealTrigger = mkEl('deal-trigger')
    dealTrigger.focus()
    const d1First = mkEl('d1-first')
    const d1Last = mkEl('d1-last')
    const d1Container = mkContainer([d1First, d1Last])

    const evTrigger = mkEl('ev-trigger')
    const rFirst = mkEl('r-first')
    const rLast = mkEl('r-last')
    const rContainer = mkContainer([rFirst, rLast])

    const ui = createUiPrimitives(hookReact as any)
    const { QuoteSandboxPanel } = createSandboxComponents(hookReact as any, ui)
    const { DealBriefDrawer } = createDealBriefDrawer(hookReact as any, ui, { QuoteSandboxPanel })
    const store = createSessionFusionStore()
    const fusion = createSessionFusion(hookReact as any, ui, store)
    const data = await demoSnap(true)
    const jb = (data.dealBoard.deals as readonly any[]).find((d: any) => d.id === 'OPP-1101')!
    const selected: string[] = []
    let drawerClosed = 0

    // Mount DealBriefDrawer
    const drawerMounted = mount(DealBriefDrawer, {
      t: tZh,
      deal: jb,
      allDeals: data.dealBoard.deals,
      data,
      initialL2Mode: 'none',
      qualifyOverrides: {},
      outerDrawerOpen: false,
      onToggleQualify: () => {},
      onSelectDeal: (id: string) => selected.push(id),
      onClose: () => { drawerClosed += 1 },
      onOpenEvidence: () => {},
    })
    const asideEl = find(drawerMounted.element, (el: any) => el?.props?.['data-testid'] === 'v8-deal-drawer')
    assert.ok(asideEl?.props?.ref, 'DealBriefDrawer aside must attach a ref for focus trap')
    asideEl.props.ref.current = d1Container
    // Trigger initial focus check by re-mounting after ref assignment or inspecting direct tab trap
    d1Last.focus()
    const tabWrap = doc.dispatchKey('Tab')
    assert.equal(tabWrap.defaultPrevented, true, 'Tab on last element in DealBriefDrawer must wrap')
    assert.equal(doc.activeElement, d1First, 'Tab wrap must focus first element inside DealBriefDrawer')
    const shiftWrap = doc.dispatchKey('Tab', { shiftKey: true })
    assert.equal(shiftWrap.defaultPrevented, true, 'Shift+Tab on first element in DealBriefDrawer must wrap')
    assert.equal(doc.activeElement, d1Last, 'Shift+Tab wrap must focus last element inside DealBriefDrawer')

    // Stack SmartRouterModal over DealBriefDrawer
    evTrigger.focus()
    store.setRouterPrompt({
      anchorId: 'BJ-2026-1201',
      anchorLabel: '江北机场',
      prompt: 'hi',
      existingSessionId: 's-1',
      existingTitle: 'Prev session',
    })
    const routerMounted = mount(fusion.SmartRouterModal, { t: tZh, onLaunchPrompt: () => {}, onOpenSession: () => {} })
    const routerCard = find(routerMounted.element, (el: any) => el?.props?.role === 'dialog')
    assert.ok(routerCard?.props?.ref, 'SmartRouterModal dialog must attach a ref for focus trap')
    routerCard.props.ref.current = rContainer
    const primaryBtn = find(routerMounted.element, (el: any) => el?.props?.className === 'dbt-router-opt primary')
    if (primaryBtn?.props?.ref) primaryBtn.props.ref.current = rFirst

    // ArrowRight while SmartRouterModal is on top must NOT flip deals underneath
    doc.dispatchKey('ArrowRight')
    assert.equal(selected.length, 0, 'ArrowRight must be blocked when SmartRouterModal is stacked on top')

    // One Escape closes ONLY SmartRouterModal, NOT DealBriefDrawer underneath
    doc.dispatchKey('Escape')
    assert.equal(store.getSnapshot().routerPrompt, null, 'Escape must close SmartRouterModal')
    assert.equal(drawerClosed, 0, 'Escape on SmartRouterModal must NOT close DealBriefDrawer underneath')
    routerMounted.unmount()

    // Now Escape closes DealBriefDrawer
    doc.dispatchKey('Escape')
    assert.equal(drawerClosed, 1, 'Second Escape must close DealBriefDrawer')
    drawerMounted.unmount()
  } finally {
    resetStackedDialogRegistry()
    ;(globalThis as any).document = prevDoc
  }
})

test('BUG-426 & BUG-445 (HomeView integration): outerDrawerOpen includes routerPrompt and EvidenceDrawer stacks LIFO over DealBriefDrawer', async () => {
  resetStackedDialogRegistry()
  const { doc, mkEl, mkContainer } = makeFakeDocument()
  const prevDoc = (globalThis as any).document
  ;(globalThis as any).document = doc
  try {
    const data = await demoSnap(true)
    const plugin = loadLivePlugin(hookReact, { document: doc })
    const HomeView = plugin.components.HomeView
    const dealBtn = mkEl('dbt-v8-deal-btn-OPP-1101')
    dealBtn.focus()
    const mounted = mount(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} })

    // Open DealBriefDrawer and mount the child inside the same VM modal stack
    const boardEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.board)
    mounted.act(() => boardEl.props.onSelectDeal('OPP-1101', 'dbt-v8-deal-btn-OPP-1101'))
    let drawerEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal?.id === 'OPP-1101')
    assert.equal(drawerEl?.props?.outerDrawerOpen, false)
    const dealDrawerMounted = mount(plugin.components.DealBriefDrawer, drawerEl.props)

    // Opening SmartRouterModal sets outerDrawerOpen to true on DealBriefDrawer
    mounted.act(() => {
      plugin.fusionStore.setRouterPrompt({
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场',
        prompt: 'check',
        existingSessionId: 's-1',
        existingTitle: 'Existing',
      })
    })
    mounted.rerender()
    drawerEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal?.id === 'OPP-1101')
    assert.equal(drawerEl?.props?.outerDrawerOpen, true, 'outerDrawerOpen must be true when routerPrompt is open')

    // Clear routerPrompt and open EvidenceDrawer over DealBriefDrawer
    mounted.act(() => { plugin.fusionStore.setRouterPrompt(null) })
    const evTrigger = mkEl('dbt-v8-ev-trigger-OPP-1101')
    evTrigger.focus()
    mounted.act(() => drawerEl.props.onOpenEvidence({ kicker: 'ev', title: 'Evidence', sub: 's', triggerId: 'dbt-v8-ev-trigger-OPP-1101', groups: [] }))
    const shellEl = find(mounted.element, (el: any) => el?.props?.drawerRef && el?.props?.closeRef)
    assert.ok(shellEl, 'DrawerShell must render')
    const evClose = mkEl('ev-close')
    const evOther = mkEl('ev-other')
    shellEl.props.closeRef.current = evClose
    shellEl.props.drawerRef.current = mkContainer([evClose, evOther])

    // First Escape closes ONLY EvidenceDrawer and restores evTrigger focus
    doc.dispatchKey('Escape')
    mounted.rerender()
    assert.equal(find(mounted.element, (el: any) => el?.props?.drawerRef && el?.props?.closeRef), null, 'first Escape must close EvidenceDrawer')
    assert.ok(find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal?.id === 'OPP-1101'), 'DealBriefDrawer must remain open after first Escape')
    assert.equal(doc.activeElement, evTrigger, 'closing EvidenceDrawer must restore trigger focus')

    // Second Escape closes DealBriefDrawer and restores dealBtn focus
    doc.dispatchKey('Escape')
    mounted.rerender()
    assert.equal(find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.deal?.id === 'OPP-1101'), null, 'second Escape must close DealBriefDrawer')
    dealDrawerMounted.unmount()
    assert.equal(doc.activeElement, dealBtn, 'closing DealBriefDrawer must restore deal card trigger focus')
    mounted.unmount()
  } finally {
    resetStackedDialogRegistry()
    ;(globalThis as any).document = prevDoc
  }
})

test('BUG-431: won opportunity missing contract shows pendingContract instead of walletTableMissing', async () => {
  const ui = createUiPrimitives(React as any)
  const { DealBoardHome } = createDealBoardViews(React as any, ui)
  const data = await demoSnap(true)
  const baseActive = (data.dealBoard.deals as readonly any[]).find((d: any) => d.stage === 'active')!
  const fakeWonMissing = {
    ...baseActive,
    id: 'OPP-WON-NO-HT',
    name: 'Pending Contract Deal',
    displayName: 'Pending Contract Deal',
    stage: 'active' as const,
    stageCode: 'won-pending-contract' as const,
    stageText: '待补录合同',
    missingContractRecord: true,
    receivedCents: null,
    overdueCents: null,
    scheduledOutstandingCents: null,
    unscheduledCents: null,
    payments: [],
  }
  const board = {
    ...data.dealBoard,
    cashSummary: {
      ...data.dealBoard.cashSummary,
      activeCount: 2,
      activeContractCount: 1,
    },
    deals: [fakeWonMissing, ...data.dealBoard.deals],
  }
  const html = render(React.createElement(DealBoardHome as any, {
    t: tZh,
    board,
    snapshotData: data,
    onSelectDeal: () => {},
  }))
  const cardMatch = html.match(/data-testid="v8-deal-card-OPP-WON-NO-HT"[\s\S]*?<\/button>/)
  assert.ok(cardMatch, 'missing contract card must render')
  assert.match(cardMatch[0], /待补录合同/, 'missing contract card must say 待补录合同')
  assert.doesNotMatch(cardMatch[0], /暂未接入/, 'missing contract card must NOT mislabel as missing receivables table')
  assert.match(html, /1\s*份已签/, 'wallet subtitle must distinguish signed contract count')
  assert.match(html, /1\s*单待录合同/, 'wallet subtitle must distinguish pending contract count')
})

test('BUG-435: EN mode localizes stageCode, urgentFocus pills, and disambiguated deal titles without raw Chinese chrome', async () => {
  const ui = createUiPrimitives(React as any)
  const { DealBoardHome } = createDealBoardViews(React as any, ui)
  const { QuoteSandboxPanel } = createSandboxComponents(React as any, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(React as any, ui, { QuoteSandboxPanel })
  const data = await demoSnap(true)

  const boardEn = {
    ...data.dealBoard,
    deals: (data.dealBoard.deals as readonly any[]).map((d: any) => ({
      ...d,
      name: `Deal ${d.sourceId ?? d.id}`,
      displayName: `Deal ${d.sourceId ?? d.id}（新中标增补）`,
      customer: 'Acme Corp',
      owner: 'Alex',
      missingCondition: '',
      healthLabel: d.healthLabel === '健康' ? 'Healthy' : d.healthLabel,
      risks: [],
      evidences: [],
      // Keep ALL raw Chinese stageText values from buildHomeSnapshot intact to prove client localizes opp-stage too!
    })),
    calmLead: {
      ...data.dealBoard.calmLead,
      urgentFocus: (data.dealBoard.calmLead.urgentFocus as readonly any[]).map((f: any) => ({
        ...f,
        // Intentionally leave raw Chinese baked into label to prove client ignores label and uses structured fields!
        label: '江北机场（新中标增补）',
        name: `Focus ${f.dealId}`,
        disambiguationTag: f.disambiguationTag ?? 'add-on',
        signedMonth: f.signedMonth ?? '2026-09',
      })),
    },
  }

  const homeHtml = render(React.createElement(DealBoardHome as any, {
    t: tEn,
    board: boardEn,
    snapshotData: { ...data, dealBoard: boardEn },
    onSelectDeal: () => {},
  }))
  assert.doesNotMatch(homeHtml, /新中标增补|签约）|回款超期|未排回款|已签待回款|已结案|方案报价|商务谈判|已中标待签约|需求确认|初步接触|线索|丢单/, `DealBoardHome EN leaked zh chrome: ${homeHtml.match(/.{0,20}[\u4e00-\u9fff]+.{0,20}/)?.[0]}`)

  for (const id of ['HT-2026-047', 'OPP-1101', 'OPP-1104']) {
    const deal = boardEn.deals.find((d: any) => d.id === id)!
    const drawerHtml = render(React.createElement(DealBriefDrawer as any, {
      t: tEn,
      deal,
      allDeals: boardEn.deals,
      data: { ...data, dealBoard: boardEn },
      initialL2Mode: id === 'HT-2026-047' ? 'collections' : 'none',
      qualifyOverrides: {},
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
    }))
    if (id === 'HT-2026-047') assert.match(drawerHtml, /Overdue/, 'EN drawer must localize stageCode overdue')
    assert.doesNotMatch(drawerHtml, /回款超期|未排回款|已签待回款|已结案|方案报价|商务谈判|已中标待签约|需求确认|初步接触|线索|丢单|新中标增补/, `DealBriefDrawer EN (${id}) leaked zh chrome: ${drawerHtml.match(/.{0,20}[\u4e00-\u9fff]+.{0,20}/)?.[0]}`)
  }
})

test('BUG-436 & BUG-455: Day0ColdStart preserves draft on failure, clears only on ok:true, and localizes Host empty messages in EN', async () => {
  const ssrUi = createUiPrimitives(React as any)
  const { Day0ColdStart: Day0Ssr } = createDealBoardViews(React as any, ssrUi)
  const ui = createUiPrimitives(hookReact as any)
  const { Day0ColdStart } = createDealBoardViews(hookReact as any, ui)

  // EN localized DATA_EMPTY / DATA_DIR_NOT_FOUND / DATA_DIR_NOT_DIRECTORY ignoring Chinese data.message
  for (const [code, expectSub] of [
    ['DATA_EMPTY', 'No readable business data'],
    ['DATA_DIR_NOT_FOUND', 'Data directory not found'],
    ['DATA_DIR_NOT_DIRECTORY', 'not a folder'],
  ] as const) {
    const html = render(React.createElement(Day0Ssr as any, {
      t: tEn,
      data: { ok: false, code, message: '没有找到可读的生意数据；把包含 销售/ 表格的文件夹放到数据目录。' },
      onLaunchPrompt: () => {},
    }))
    assert.ok(html.includes(expectSub), `expected EN message for ${code} to contain "${expectSub}", got: ${html}`)
    assert.doesNotMatch(html, /[\u4e00-\u9fff]/, `Day0ColdStart EN (${code}) leaked Chinese`)
  }

  // Draft preserved on failure (async ok:false) and cleared on async ok:true
  let mode: 'fail' | 'throw' | 'ok' = 'fail'
  const mounted = mount(Day0ColdStart, {
    t: tZh,
    data: { ok: false, code: 'DATA_EMPTY', message: 'empty' },
    onLaunchPrompt: async () => {
      if (mode === 'throw') throw new Error('boom')
      if (mode === 'fail') return { ok: false, code: 'WORKSPACE_MISMATCH', message: 'mismatch' }
      return { ok: true, workspaceId: 'ws-1' }
    },
  })
  const getTextarea = () => find(mounted.element, (el: any) => el?.type === 'textarea')
  const getSubmit = () => findAll(mounted.element, (el: any) => el?.type === 'button' && el?.props?.children === tZh('v8.day0Submit'))[0]

  mounted.act(() => getTextarea().props.onChange({ target: { value: '880 万工程单帮我看看' } }))
  await getSubmit().props.onClick()
  mounted.rerender()
  assert.equal(getTextarea().props.value, '880 万工程单帮我看看', 'draft must stay intact on ok:false')

  mode = 'throw'
  await getSubmit().props.onClick()
  mounted.rerender()
  assert.equal(getTextarea().props.value, '880 万工程单帮我看看', 'draft must stay intact on rejected launch')

  mode = 'ok'
  await getSubmit().props.onClick()
  mounted.rerender()
  assert.equal(getTextarea().props.value, '', 'draft must clear after ok:true')
  mounted.unmount()
})

test('BUG-447: HomeView shared mode handleOpenStudio lands on rules tab and passes onArchetypesUpdated', async () => {
  const data = await demoSnap(true)
  const plugin = loadLivePlugin(hookReact)
  plugin.fusionStore.setSnapshotData(data)
  const HomeView = plugin.components.HomeView
  const mounted = mount(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} })

  const studioBtn = find(mounted.element, (el: any) => el?.props?.['data-testid'] === 'v8-open-studio-btn')
  assert.ok(studioBtn, 'open studio button must exist')
  mounted.act(() => studioBtn.props.onClick())

  const studioEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.onReturnToFrontDesk)
  assert.ok(studioEl, 'CustomizationStudio must render after clicking open studio in shared mode')
  assert.equal(studioEl.props.initialTab, 'rules', 'CustomizationStudio must receive initialTab="rules"')
  assert.equal(typeof studioEl.props.onArchetypesUpdated, 'function', 'CustomizationStudio must receive onArchetypesUpdated')

  const nextArch = { ...(data.archetypes ?? {}), updatedMarker: 'v2' }
  studioEl.props.onArchetypesUpdated(nextArch, 'sig-updated-123')
  assert.equal(plugin.fusionStore.getSnapshot().snapshot?.ledgerSignature, 'sig-updated-123')
  mounted.unmount()
})

test('BUG-454: Home surfaces cold-start forceRefresh HTTP 500 error while keeping normal DATA_EMPTY cold start intact', async () => {
  const plugin = loadLivePlugin(hookReact, {
    fetch: async () => new Response(JSON.stringify({ ok: false, code: 'DATA_EMPTY', message: 'empty' }), { status: 200 }),
  })
  const fakeCtx = {
    slots: { inject() {}, register() {} },
    locale: { register() {}, bind: () => tZh },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel() {} },
    effect() {},
    get: () => undefined,
  }
  let capturedHome: any = null
  const origSlots = fakeCtx.slots
  fakeCtx.slots = {
    inject: (_name: string, fn: () => unknown) => fn(),
    register: (spec: any, comp: any) => {
      if (spec?.name === 'main') capturedHome = comp
      return () => {}
    },
  } as any
  plugin.apply(fakeCtx)
  assert.ok(capturedHome, 'Home component must be registered')
  const mounted = mount(capturedHome, { t: tZh })

  // Normal DATA_EMPTY must NOT surface an error banner
  plugin.fusionStore.setSnapshotError({ ok: false, code: 'DATA_EMPTY', message: 'empty' })
  mounted.rerender()
  const hvEmpty = find(mounted.element, (el: any) => el?.type === plugin.components.HomeView)
  assert.equal(hvEmpty?.props?.error, null, 'DATA_EMPTY must NOT be surfaced as ErrorState')

  // HTTP 500 during cold-start forceRefresh MUST surface error
  plugin.fusionStore.setSnapshotError({ ok: false, code: 'HTTP_500', message: 'HTTP 500' })
  mounted.rerender()
  const hvErr = find(mounted.element, (el: any) => el?.type === plugin.components.HomeView)
  assert.equal(hvErr?.props?.error, 'HTTP 500', 'cold-start HTTP 500 must surface to HomeView')

  // HTTP 500 with empty message string must fall back to code instead of collapsing to null
  plugin.fusionStore.setSnapshotError({ ok: false, code: 'HTTP_500', message: '' })
  mounted.rerender()
  const hvEmptyMsgErr = find(mounted.element, (el: any) => el?.type === plugin.components.HomeView)
  assert.equal(hvEmptyMsgErr?.props?.error, 'HTTP_500', 'empty message must fall back to error code')
  mounted.unmount()
  void origSlots
})

test('BUG-456: QuoteSandboxPanel and DealsInputDock emit English handoff prompts with zero hardcoded Chinese chrome in EN mode', async () => {
  const ui = createUiPrimitives(hookReact as any)
  const { QuoteSandboxPanel } = createSandboxComponents(hookReact as any, ui)
  const data = await demoSnap(true)
  const rawQuote = (data.quotes.quotes as readonly any[]).find((q: any) => q.quoteId === 'BJ-2026-1201')!
  const enQuote = { ...rawQuote, customer: 'Acme Corp', project: 'Tower Upgrade' }
  let draftText = ''
  const sbMounted = mount(QuoteSandboxPanel, {
    t: tEn,
    quote: enQuote,
    effectiveRules: data.effectiveRules,
    onInsertDraft: (txt: string) => { draftText = txt },
  })
  const pdInput = find(sbMounted.element, (el: any) => el?.props?.['data-sandbox-field'] === 'personDays')
  sbMounted.act(() => pdInput.props.onChange({ target: { value: '1000' } }))
  const insertBtn = find(sbMounted.element, (el: any) => el?.props?.['data-testid'] === 'sandbox-insert-draft-btn')
  assert.ok(insertBtn, 'insert draft button must exist')
  insertBtn.props.onClick()
  assert.match(draftText, /simulation result/i, `expected EN sandbox prompt, got: ${draftText}`)
  assert.doesNotMatch(draftText, /[\u4e00-\u9fff]/, `EN sandbox draft leaked Chinese: ${draftText}`)
  sbMounted.unmount()

  // Drift banner in DealsInputDock
  const store = createSessionFusionStore()
  store.setSnapshotData({ ...data, asOf: '2026-12-20', ledgerSignature: 'sig-new' } as any)
  const fusion = createSessionFusion(hookReact as any, ui, store)
  let dockComponent: any = null
  const fakeCtx = {
    slots: {
      inject: (_n: string, fn: () => unknown) => { fn() },
      register: (_spec: any, comp: any) => { dockComponent = comp; return () => {} },
    },
  }
  fusion.registerInputDock(fakeCtx, 'dealsButler', 'deals')
  assert.ok(dockComponent, 'DealsInputDock must register')
  let driftDraft = ''
  const dockMounted = mount(dockComponent, {
    t: tEn,
    sessionId: 's-1',
    session: { blank: false },
    useSessions: (sel: any) => sel({
      byId: {
        's-1': {
          id: 's-1',
          blank: false,
          projectionValues: {
            agentPreset: 'deals',
            dealsMatter: {
              matterKind: 'quote',
              anchorId: 'BJ-2026-1201',
              anchorLabel: 'Tower Upgrade',
              hasTurns: true,
              lastAsOf: '2026-12-18',
              lastLedgerSignature: 'sig-old',
            },
          },
        },
      },
    }),
    inputActions: { setDraft: (txt: string) => { driftDraft = txt } },
  })
  const driftBtn = find(dockMounted.element, (el: any) => el?.props?.['data-testid'] === 'deals-drift-continue-btn')
  assert.ok(driftBtn, 'drift continue button must exist')
  driftBtn.props.onClick()
  assert.match(driftDraft, /recalculate from the latest ledger/i, `expected EN drift prompt, got: ${driftDraft}`)
  assert.doesNotMatch(driftDraft, /[\u4e00-\u9fff]/, `EN drift prompt leaked Chinese: ${driftDraft}`)
  dockMounted.unmount()

  // Blank DealsInputDock /deals-weekly quick button in EN mode must emit English prompt
  let weeklyDraft = ''
  const blankMounted = mount(dockComponent, {
    t: tEn,
    sessionId: 's-blank',
    session: { blank: true },
    useSessions: (sel: any) => sel({
      byId: {
        's-blank': {
          id: 's-blank',
          blank: true,
          projectionValues: { agentPreset: 'deals' },
        },
      },
    }),
    inputActions: { setDraft: (txt: string) => { weeklyDraft = txt } },
  })
  const weeklyBtn = find(blankMounted.element, (el: any) => el?.props?.['data-testid'] === 'deals-weekly-quick-btn')
  assert.ok(weeklyBtn, 'deals-weekly quick button must exist on blank deals dock')
  weeklyBtn.props.onClick()
  assert.match(weeklyDraft, /^\/deals-weekly\b/, `expected /deals-weekly prefix, got: ${weeklyDraft}`)
  assert.doesNotMatch(weeklyDraft, /[\u4e00-\u9fff]/, `EN weekly quick prompt leaked Chinese: ${weeklyDraft}`)
  blankMounted.unmount()
})

test('dialog-focus-trap regression: stale handle unregister does not evict replacement entry with same id', () => {
  resetStackedDialogRegistry()
  try {
    const h1 = registerStackedDialog({ id: 'drawer-shell', getContainer: () => null, onEscape: () => {} })
    const h2 = registerStackedDialog({ id: 'drawer-shell', getContainer: () => null, onEscape: () => {} })
    h1.unregister()
    assert.equal(isTopStackedDialog('drawer-shell'), true, 'replacement dialog entry must stay on stack')
    h2.unregister()
    assert.equal(isTopStackedDialog('drawer-shell'), false)
  } finally {
    resetStackedDialogRegistry()
  }
})

test('BUG-487: removed selected deal clears selection and restoring the data does not auto-reopen it', async () => {
  const data = await demoSnap(true)
  const plugin = loadLivePlugin(hookReact)
  const HomeView = plugin.components.HomeView
  const mounted = mount(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} })
  try {
    const boardEl = find(mounted.element, (el: any) => typeof el?.type === 'function' && el?.props?.board)
    assert.ok(boardEl, 'HomeView must render DealBoardHome')
    mounted.act(() => boardEl.props.onSelectDeal('OPP-1101'))
    assert.ok(find(mounted.element, (el: any) => el?.props?.deal?.id === 'OPP-1101'), 'OPP-1101 drawer must be open')
    const without = { ...data, dealBoard: { ...data.dealBoard, deals: data.dealBoard.deals.filter((d: any) => d.id !== 'OPP-1101') } }
    mounted.setProps({ ...mounted.props, data: without })
    assert.equal(find(mounted.element, (el: any) => el?.props?.deal?.id === 'OPP-1101'), null, 'deleted deal drawer must close')
    mounted.setProps({ ...mounted.props, data })
    assert.equal(find(mounted.element, (el: any) => el?.props?.deal?.id === 'OPP-1101'), null, 'restored deal must not resurrect a stale selectedDealId')
  } finally {
    mounted.unmount()
  }
})

test('BUG-489/505/506: original view gets focus, back restores brief scroll, and next deal resets scroll to top', async () => {
  resetStackedDialogRegistry()
  const { doc } = makeFakeDocument()
  const prevDoc = (globalThis as any).document
  ;(globalThis as any).document = doc
  try {
    const data = await demoSnap(true)
    const deals = data.dealBoard.deals as readonly any[]
    const deal = deals.find((d: any) => d.id === 'OPP-1101')!
    const nextDeal = deals.find((d: any) => d.id !== deal.id)!
    const ui = createUiPrimitives(hookReact as any)
    const { DealBriefDrawer } = createDealBriefDrawer(hookReact as any, ui, {
      QuoteSandboxPanel: () => null,
      OriginalContent: () => null,
    })
    const mounted = mount(DealBriefDrawer, {
      t: tZh,
      deal,
      allDeals: deals,
      data,
      qualifyOverrides: {},
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
    })
    try {
      const bodyEl = find(mounted.element, (el: any) => el?.props?.className === 'dbt-v8-drawer-body')
      assert.ok(bodyEl?.props?.ref, 'brief body must expose a ref')
      const bodyRef = bodyEl.props.ref
      bodyRef.current = { scrollTop: 82 }
      const openBtn = find(mounted.element, (el: any) => el?.props?.['data-testid'] === 'v8-open-evidence-btn')
      assert.ok(openBtn, 'evidence open button must exist')
      mounted.act(() => openBtn.props.onClick())
      const backEl = find(mounted.element, (el: any) => el?.props?.['data-testid'] === 'v8-drawer-back-brief')
      assert.ok(backEl?.props?.ref, 'original view back button must expose a ref')
      const backRef = backEl.props.ref
      let focused = 0
      backRef.current = { focus() { focused += 1 } }
      bodyRef.current = { scrollTop: 0 }
      mounted.act(() => backEl.props.onClick())
      assert.equal(bodyRef.current.scrollTop, 82, 'back from original view must restore the brief scroll position')
      const openAgain = find(mounted.element, (el: any) => el?.props?.['data-testid'] === 'v8-open-evidence-btn')
      mounted.act(() => openAgain.props.onClick())
      assert.ok(focused > 0, 'entering the original view must focus its back button')
      bodyRef.current = { scrollTop: 165 }
      mounted.setProps({ ...mounted.props, deal: nextDeal, allDeals: deals })
      assert.equal(bodyRef.current.scrollTop, 0, 'switching deals must reset the drawer scroll to the top')
    } finally {
      mounted.unmount()
    }
  } finally {
    ;(globalThis as any).document = prevDoc
    resetStackedDialogRegistry()
  }
})
