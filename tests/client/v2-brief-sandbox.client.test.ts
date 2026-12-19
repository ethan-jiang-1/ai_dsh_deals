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

test('V2-02 home brief shows UTC ISO week, rule-triggered priority alerts, and jump strip', async () => {
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  assert.equal(typeof isoWeekOf, 'function')
  assert.equal(isoWeekOf('2026-12-18'), 'W51')

  const html = render(React.createElement(HomeView, { t, data, error: null, loading: false, onRefresh: () => {} }))
  assert.match(html, /dbt-alert-grid/)
  assert.match(html, /dbt-jump-strip/)
  assert.match(html, /W51/)
  assert.match(html, /BJ-2026-1201/)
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
