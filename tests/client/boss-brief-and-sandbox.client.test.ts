import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: string) => key

function loadPlugin() {
  let definition: any
  const window = {
    __ModuleLoader__: {
      load(value: any) {
        definition = value
      },
    },
  }
  vm.runInNewContext(source, {
    window,
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  return definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

const plugin = loadPlugin()
const { HomeView, QuoteSandboxPanel } = plugin.components
const { rulerLayout, isoWeekOf } = plugin.viewModel

test('V2-02 home brief shows calm deal board with core deals and keeps UTC ISO week off L0', async () => {
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  assert.equal(typeof isoWeekOf, 'function')
  assert.equal(isoWeekOf('2026-12-18'), 'W51')

  const html = render(React.createElement(HomeView, { t, data, error: null, loading: false, onRefresh: () => {} }))
  assert.match(html, /data-testid="v8-calm-lead"/)
  assert.match(html, /data-testid="v8-cash-wallet"/)
  assert.equal(html.includes('W51'), false, 'L0 must not show weekly report code W51')
  assert.match(html, /OPP-1101/)
  assert.match(html, /OPP-1102/)
  assert.match(html, /HT-2026-047/)
})

test('V2-02 margin ruler maps -10%..30% with 0% break-even line and clamped overflow arrows', () => {
  assert.equal(typeof rulerLayout, 'function')
  const normal = rulerLayout({
    baseMarginBps: 886,
    simMarginBps: 1250,
    floorMarginBps: 1200,
    targetMarginBps: 1800,
  })
  assert.equal(normal.zeroPercent, 25)
  assert.equal(normal.floorPercent, 55)
  assert.equal(normal.targetPercent, 70)
  assert.equal(normal.base.clamped, null)
  assert.equal(normal.sim.clamped, null)

  const clamped = rulerLayout({
    baseMarginBps: -2500,
    simMarginBps: 4200,
    floorMarginBps: 1200,
    targetMarginBps: 1800,
  })
  assert.equal(clamped.base.clamped, 'low')
  assert.equal(clamped.base.percent, 0)
  assert.equal(clamped.sim.clamped, 'high')
  assert.equal(clamped.sim.percent, 100)
})

test('V2-02 quote sandbox separates cashflow advance ratio, flags history stress, blocks dirty input, and handles unsolvable 58-year warranty', async () => {
  assert.equal(typeof QuoteSandboxPanel, 'function')
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const quote = data.quotes.quotes[0]

  const stressedHtml = render(React.createElement(QuoteSandboxPanel, {
    t,
    quote,
    effectiveRules: data.effectiveRules,
    initialDraft: { quoteWan: '940', personDays: '1200', warrantyYears: '2', fundingDays: '120', advancePct: '20' },
  }))
  assert.match(stressedHtml, /data-testid="sandbox-cashflow-group"/)
  assert.match(stressedHtml, /data-testid="history-stress-guard"/)
  assert.match(stressedHtml, /1,600/)

  const dirtyHtml = render(React.createElement(QuoteSandboxPanel, {
    t,
    quote,
    effectiveRules: data.effectiveRules,
    initialDraft: { quoteWan: '913.1234567', personDays: '-50', warrantyYears: '3', fundingDays: '180', advancePct: '20' },
  }))
  assert.match(dirtyHtml, /data-testid="sandbox-dirty-banner"/)
  assert.match(dirtyHtml, /stale/)

  const unsolvableHtml = render(React.createElement(QuoteSandboxPanel, {
    t,
    quote,
    effectiveRules: data.effectiveRules,
    initialDraft: { quoteWan: '880', personDays: '1200', warrantyYears: '58', fundingDays: '180', advancePct: '20' },
  }))
  assert.match(unsolvableHtml, /data-testid="unsolvable-notice"/)
  assert.doesNotMatch(unsolvableHtml, /NaN|Infinity|¥0\.00/)
})

test('V2-02 empty coldstart hides demo badge, quarter, date, and demo entries', () => {
  const html = render(React.createElement(HomeView, {
    t,
    data: { ok: false, code: 'DATA_EMPTY', message: '没有找到可读的生意数据', dataDir: '/tmp/empty' },
    error: null,
    loading: false,
    onRefresh: () => {},
  }))
  assert.equal(html.includes('demoTag'), false)
  assert.equal(html.includes('2026Q4'), false)
  assert.equal(html.includes('2026-12-18'), false)
  assert.equal(html.includes('BJ-2026-1201'), false)
  assert.equal(html.includes('OPP-1102'), false)
  assert.match(html, /emptyTitle/)
})

test('V2-02 sandbox preserves fractional CSV person-days without rounding to integer and formats handoff prompt via integer helpers', async () => {
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const quote = { ...data.quotes.quotes[0], inputs: { ...data.quotes.quotes[0].inputs, personDaysHundredths: 1250 } }
  const html = render(React.createElement(QuoteSandboxPanel, { t, quote, effectiveRules: data.effectiveRules }))
  assert.match(html, /value="12\.5"/)
  const prompt = plugin.viewModel.buildQuoteHandoffPrompt(quote, {
    base: { costs: { grossMarginBps: 886n }, verdict: '不能接' },
    sim: { input: { quoteAmountCents: 913_000_005, personDaysHundredths: 1250, warrantyYears: 2, fundingDays: 120 }, verdict: '不能接' },
  })
  assert.match(prompt, /8\.86%/)
  assert.match(prompt, /¥9,130,000\.05/)
  assert.match(prompt, /12\.5/)
})

test('BUG-278: legal 0-yuan and 50-yuan quotes open cleanly in QuoteSandboxPanel with insertDraft enabled', async () => {
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const baseQuote = data.quotes.quotes[0]
  for (const cents of [0, 5000]) {
    const q = { ...baseQuote, inputs: { ...baseQuote.inputs, quoteAmountCents: cents } }
    const html = render(React.createElement(QuoteSandboxPanel, {
      t,
      quote: q,
      effectiveRules: data.effectiveRules,
      onInsertDraft: () => {},
    }))
    assert.doesNotMatch(html, /sandbox-dirty|class="dbt-sandbox-err"/, `cents=${cents} must not open dirty`)
    assert.match(html, /data-testid="sandbox-insert-draft-btn"(?![^>]*disabled)/, `cents=${cents} must keep insertDraft enabled`)
  }
})

test('BUG-279: stress preset does not cap fundingDays below engine max (5000 -> 5030, margin worsens)', async () => {
  const { computeSandboxPresets } = await import('../../packages/dsh-deals-butler/src/client/cockpit-seams.ts')
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const q = {
    ...data.quotes.quotes[0],
    inputs: { ...data.quotes.quotes[0].inputs, quoteAmountCents: 100_000_000, fundingDays: 5000 },
  }
  const presets = computeSandboxPresets(q, data.effectiveRules)
  const base = presets.find((p) => p.id === 'base')!
  const stress = presets.find((p) => p.id === 'stress')!
  assert.equal(stress.fundingDays, 5030, 'stress fundingDays must be base + 30 (5030), not capped at 1095')
  if (base.grossMarginBps !== null && stress.grossMarginBps !== null) {
    assert.ok(stress.grossMarginBps <= base.grossMarginBps, 'stress margin must never exceed base margin')
  }
})

test('BUG-280 (sandbox): clicking sandbox insert-draft button wires modified personDays into onInsertDraft', async () => {
  const { createSandboxComponents } = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  interface ElementNode { readonly type?: unknown; readonly props?: Record<string, unknown> }
  const states: unknown[] = []
  let idx = 0
  const miniReact = {
    createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): ElementNode => ({
      type,
      props: { ...(props ?? {}), ...(children.length === 1 ? { children: children[0] } : children.length > 1 ? { children } : {}) },
    }),
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const slot = idx++
      if (!(slot in states)) states[slot] = typeof init === 'function' ? (init as () => T)() : init
      const set = (next: T | ((prev: T) => T)) => {
        states[slot] = typeof next === 'function' ? (next as (prev: T) => T)(states[slot] as T) : next
      }
      return [states[slot] as T, set]
    },
    useEffect() {},
    useMemo<T>(fn: () => T): T { return fn() },
    useRef<T>(init: T): { current: T } { return { current: init } },
  }
  const findBtn = (node: unknown): ElementNode | null => {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = findBtn(item)
        if (hit) return hit
      }
      return null
    }
    const el = node as ElementNode
    if (el.props?.['data-testid'] === 'sandbox-insert-draft-btn') return el
    return findBtn(el.props?.children)
  }
  const ui = createUiPrimitives(miniReact as never)
  const { QuoteSandboxPanel: RealSandbox } = createSandboxComponents(miniReact as never, ui)
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const quote = { ...data.quotes.quotes[0], quoteId: 'Q-PD', inputs: { ...data.quotes.quotes[0].inputs, personDaysHundredths: 2000 } }
  let captured = ''
  idx = 0
  const tree = RealSandbox({
    t,
    quote,
    effectiveRules: data.effectiveRules,
    initialDraft: { quoteWan: '100', personDays: '800', warrantyYears: '1', fundingDays: '30', advancePct: '30' },
    onInsertDraft: (text: string) => { captured = text },
  })
  const btn = findBtn(tree)
  assert.ok(btn && typeof btn.props?.onClick === 'function', 'sandbox insert draft button must render with onClick')
  assert.equal(btn.props.disabled, false)
  ;(btn.props.onClick as () => void)()
  assert.match(captured, /800/, 'draft text must include modified personDays=800')
  assert.match(captured, /20\s*→\s*800/, 'draft text must include base->sim personDays change')
})
