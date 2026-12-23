import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { evaluateDealEconomics, type DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { serializeBoundedCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { buildSendToChatText } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const EXTRA_V6_BANNED_JARGON = [
  'quote-core',
  '路由',
  'Guaranteed Match',
  '第 6 类',
  '第6类',
  'PresentationSpec',
  'ask_user',
  'deals_analyze_deal',
  'schemaVersion',
]

function loadPlugin(serviceOverrides: Record<string, any> = {}) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let definition: any
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: any) { definition = value } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })

  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const viewDefs: Array<{ def: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k

  const services: Record<string, any> = {
    uiConversation: {
      views: {
        register(def: any) {
          const entry = { def, disposed: false }
          viewDefs.push(entry)
          return () => { entry.disposed = true }
        },
      },
    },
    sidebarRight: {
      mounted: { getSnapshot: () => true },
      opened: [] as any[],
      openTab(kind: string, opts?: any) { this.opened.push({ kind, opts }) },
      openContent(kind: string, params?: any, opts?: any) { this.opened.push({ kind, params, opts }) },
    },
    ...serviceOverrides,
  }

  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get(key: string) { return services[key] },
    inject(names: string[], cb: any) {
      if (names.every((n) => n in services)) {
        const subDisposers: Array<() => void> = []
        const ret = cb({ ...ctx, effect(fn: any) { const d = fn(); if (typeof d === 'function') subDisposers.push(d) } })
        if (typeof ret === 'function') subDisposers.push(ret)
        disposers.push(() => { for (const d of subDisposers.splice(0)) d() })
      }
    },
    locale: { register: () => () => {}, bind: () => tZh },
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
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    ...services,
  }

  plugin.apply(ctx)
  return {
    plugin,
    ctx,
    regs,
    viewDefs,
    activeRegs: () => regs.filter((r) => !r.disposed),
    activeViewDefs: () => viewDefs.filter((v) => !v.disposed),
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
    services,
  }
}

function makeSampleMeta(input: DealAnalyzeInput, callId: string) {
  const evaluated = evaluateDealEconomics(input, {})
  return serializeBoundedCanvasMeta({
    callId,
    asOf: '2026-12-21',
    ledgerSignature: '0123456789abcdef',
    dataDir: '/tmp/deals',
    evidenceRouteCompatible: true,
    input,
    evaluated,
  })
}

const TRADE_INPUT: DealAnalyzeInput = {
  archetypeId: 'trade-epc',
  dealId: 'DEAL-EPC-204',
  title: 'Hospital Imaging Equipment Supply',
  customer: 'East Medical',
  asOf: '2026-12-21',
  tradeEpc: {
    quoteAmountCents: 1_200_000_000,
    vatRateBps: 1300,
    bomCostCents: 1_070_000_000,
    bomVatRateBps: 1300,
    logisticsAndInstallCents: 25_000_000,
    logisticsVatRateBps: 600,
    surchargeRateBps: 1200,
    rebateRateBps: 400,
    rebateLocked: false,
    customerAdvanceBps: 1000,
    retentionBps: 2000,
    upstreamPrepayBps: 10000,
    supplierPayDays: 30,
    customerPayDays: 180,
    retentionExtraDays: 60,
    annualCapitalRateBps: 600,
    floorNetMarginBps: 600,
    targetNetMarginBps: 1200,
    peakCashCapCents: 500_000_000,
  },
  unknowns: [],
  evidence: [{
    evidenceId: 'ev_11111111111111111111',
    kind: 'document',
    file: '原始资料/报价说明.md',
    locator: '第 1 段',
    excerpt: '180天回款',
    verified: true,
  }],
}

const FALLBACK_INPUT: DealAnalyzeInput = {
  archetypeId: 'general-fallback',
  dealId: 'DEAL-TAIL-999',
  title: 'New Joint Operation Exploration',
  customer: 'Star Electronics',
  asOf: '2026-12-21',
  generalFallback: {
    grossRevenueCents: 180_000_000,
    vatRateBps: 600,
    surchargeRateBps: 1200,
    knownCosts: [{ label: 'Prepaid Media', amountCents: 55_000_000, verified: false }],
    knownFundingDays: null,
    annualCapitalRateBps: 600,
    floorMarginBps: 1500,
    targetMarginBps: 2500,
    hasCriticalCostUnknown: true,
  },
  unknowns: [{ item: 'Staffing Cost', reason: 'Missing headcount quote', needed: 'Provide team cost sheet' }],
  evidence: [],
}

test('deals_analyze_deal toolview registers, renders compact summary with native inspect() jump, and degrades cleanly on error', () => {
  const env = loadPlugin()
  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', asOf: '2026-12-21', quarter: '2026Q4' })
  const reg = env.activeRegs().find((r) => r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_analyze_deal')
  assert.ok(reg, 'tool.call.toolview must register deals_analyze_deal')

  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const meta = makeSampleMeta(TRADE_INPUT, 'call_epc_1')
  const html = renderToStaticMarkup(React.createElement(reg.comp, {
    t: tZh,
    phase: 'result',
    toolName: 'deals_analyze_deal',
    inspect: () => {},
    block: { meta, isError: false, content: [{ type: 'text', text: 'fallback' }] },
  }))
  assert.match(html, /data-toolview="deals_analyze_deal"/)
  assert.match(html, /data-testid="canvas-inspect-jump"/)
  assert.match(html, /DEAL-EPC-204/)

  // Error fallback renders safely
  const errHtml = renderToStaticMarkup(React.createElement(reg.comp, {
    t: tZh,
    phase: 'result',
    toolName: 'deals_analyze_deal',
    block: { meta: null, isError: true, content: [{ type: 'text', text: 'invalid input' }] },
  }))
  assert.match(errHtml, /dbt-tv-error/)
  env.disposeAll()
})

test('standalone deals-session-desk registers uiConversation.views Definition accepting tool-call and disposes in shared mode', () => {
  const env = loadPlugin()
  assert.equal(env.activeViewDefs().length, 0, 'shared mode must not register uiConversation view definition')

  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', asOf: '2026-12-21', quarter: '2026Q4' })
  const defs = env.activeViewDefs()
  assert.equal(defs.length, 1, 'standalone mode must register deals-session-desk View Definition')
  assert.equal(defs[0].def.target, 'deals-session-desk')
  assert.deepEqual([...defs[0].def.accepts], ['tool-call'])

  // Switching back to shared mode immediately disposes the View Definition
  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'shared', asOf: '2026-12-21', quarter: '2026Q4' })
  assert.equal(env.activeViewDefs().length, 0, 'switching back to shared must dispose View Definition')
  env.disposeAll()
})

test('deals-session-desk renders 6-widget canvas from dealsCanvas projection with signed zero-axis cashflow, uncertain fallback ruler, zero jargon, and EN zero-CJK', () => {
  const env = loadPlugin()
  env.plugin.fusionStore.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-21',
    quarter: '2026Q4',
    generatedAt: '2026-12-21T08:00:00Z',
    overview: { figures: {}, collections: { items: [] } },
    health: { attention: [], needsVerification: [] },
    quotes: { quotes: [] },
  })
  const deskReg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(deskReg)

  const tradeMeta = makeSampleMeta(TRADE_INPUT, 'call_trade_1')
  const fallbackMeta = makeSampleMeta(FALLBACK_INPUT, 'call_tail_2')
  const useSessions = (selector: any) => selector({
    byId: {
      s1: {
        projectionValues: {
          dealsMatter: { matterKind: 'quote', anchorId: '' },
          dealsCanvas: { entries: [tradeMeta, fallbackMeta], latestCallId: 'call_trade_1' },
        },
      },
    },
  })

  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const flatEn = flattenLocale(en)
  const tEn = (k: string) => flatEn[k] ?? k

  // Trade EPC rendered via viewRequest focus
  const tradeHtmlZh = renderToStaticMarkup(React.createElement(deskReg.comp, {
    t: tZh,
    sessionId: 's1',
    useSessions,
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_trade_1' } },
    completeViewRequest: () => {},
  }))
  assert.match(tradeHtmlZh, /data-testid="deal-canvas-panel"/)
  assert.match(tradeHtmlZh, /data-testid="signed-cashflow-chart"/)
  assert.match(tradeHtmlZh, /dbt-cf-zero-axis/)
  assert.match(tradeHtmlZh, /is-neg/)

  // Fallback with critical unknown renders uncertain ruler, NEVER green pass illusion
  const tailHtmlZh = renderToStaticMarkup(React.createElement(deskReg.comp, {
    t: tZh,
    sessionId: 's1',
    useSessions,
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_tail_2' } },
    completeViewRequest: () => {},
  }))
  assert.match(tailHtmlZh, /is-uncertain/)
  assert.match(tailHtmlZh, /待核实/)

  // EN render must have ZERO CJK characters in UI chrome (excluding fixture titles/evidence)
  const tradeHtmlEn = renderToStaticMarkup(React.createElement(deskReg.comp, {
    t: tEn,
    sessionId: 's1',
    useSessions,
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_trade_1' } },
    completeViewRequest: () => {},
  }))
  // Strip user-provided evidence file path before checking zero CJK
  const strippedEn = tradeHtmlEn
    .replace(/原始资料\/报价说明\.md/g, '')
    .replace(/第 1 段/g, '')
    .replace(/180天回款/g, '')
    .replace(/<[^>]+>/g, ' ')
  assert.equal(/[\u4e00-\u9fff]/.test(strippedEn), false, `EN canvas leaked CJK text: ${strippedEn.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)

  // Zero-jargon gate across both ZH and EN canvases
  const allBanned = [...BOSS_BANNED_JARGON, ...EXTRA_V6_BANNED_JARGON]
  for (const html of [tradeHtmlZh, tailHtmlZh, tradeHtmlEn]) {
    const visibleText = html.replace(/<[^>]+>/g, ' ')
    for (const term of allBanned) {
      assert.equal(visibleText.includes(term), false, `Boss canvas leaked banned jargon "${term}"`)
    }
  }

  // P2-2: only ONE tab may have aria-selected="true" when activeCanvas is shown
  const selectedTabs = tradeHtmlZh.match(/aria-selected="true"/g) ?? []
  assert.equal(selectedTabs.length, 1, `Expected exactly 1 selected tab in desk view, got ${selectedTabs.length}`)

  // P1-5: DealsAnalyzeToolView hides canvas-inspect-jump in shared mode and shows it in standalone mode
  const tvReg = env.activeRegs().find((r) => r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_analyze_deal')
  assert.ok(tvReg)
  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'shared', asOf: '2026-12-21', quarter: '2026Q4' })
  const sharedTvHtml = renderToStaticMarkup(React.createElement(tvReg.comp, {
    t: tZh,
    phase: 'result',
    toolName: 'deals_analyze_deal',
    inspect: () => {},
    block: { meta: tradeMeta, isError: false, content: [{ type: 'text', text: 'ok' }] },
  }))
  assert.doesNotMatch(sharedTvHtml, /data-testid="canvas-inspect-jump"/, 'shared mode must hide canvas inspect jump button')

  // P0-1: DealsSessionDeskView renders dealsCanvas safely on cold-start when fusionStore snapshot is null
  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', asOf: '2026-12-21', quarter: '2026Q4' })
  const deskReg2 = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(deskReg2)
  env.plugin.fusionStore.setSnapshotData(null)
  const coldHtml = renderToStaticMarkup(React.createElement(deskReg2.comp, {
    t: tZh,
    sessionId: 's1',
    useSessions,
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_trade_1' } },
    completeViewRequest: () => {},
  }))
  assert.match(coldHtml, /data-testid="deal-canvas-panel"/, 'cold-start null snapshot must still render deal-canvas-panel safely')

  // P2-1: EN SaaS matrix uses localized mo and zero Chinese punctuation; ZH uses 个月
  const saasInput: DealAnalyzeInput = {
    archetypeId: 'recurring-saas',
    dealId: 'DEAL-SAAS-I18N',
    title: 'Retail Inspection SaaS',
    customer: 'FreshMart',
    asOf: '2026-12-21',
    recurringSaas: {
      seats: 300,
      listAnnualPriceCents: 480_000,
      discountBps: 3000,
      contractYears: 3,
      renewalLocked: false,
      onboardingFeeCents: 10_000_000,
      onboardingCostCents: 65_000_000,
      cacCents: 35_000_000,
      variableCloudOpsBps: 1800,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      billingFrequency: 'annual',
      annualCapitalRateBps: 600,
      maxPaybackMonthsTenths: 120,
      targetPaybackMonthsTenths: 80,
      floorMarginBps: 2500,
      targetMarginBps: 4500,
    },
    unknowns: [],
    evidence: [],
  }
  const saasMeta = makeSampleMeta(saasInput, 'call_saas_1')
  const useSaasSessions = (selector: any) => selector({
    byId: { s1: { projectionValues: { dealsCanvas: { entries: [saasMeta], latestCallId: 'call_saas_1' } } } },
  })
  const saasEn = renderToStaticMarkup(React.createElement(deskReg2.comp, {
    t: tEn,
    sessionId: 's1',
    useSessions: useSaasSessions,
  }))
  const saasEnText = saasEn.replace(/<[^>]+>/g, ' ')
  assert.equal(/[\u4e00-\u9fff，：。]/.test(saasEnText), false, `EN SaaS canvas leaked CJK/Chinese punctuation: ${saasEnText}`)
  assert.match(saasEnText, /mo\b/)

  const saasZh = renderToStaticMarkup(React.createElement(deskReg2.comp, {
    t: tZh,
    sessionId: 's1',
    useSessions: useSaasSessions,
  }))
  assert.match(saasZh, /个月/)

  // Round 2 P0-1: cold-start snapshot === null with non-empty dealsMatter.anchorId + dealsCanvas MUST NOT throw TypeError
  const useColdAnchored = (selector: any) => selector({
    byId: {
      s1: {
        projectionValues: {
          dealsMatter: { matterKind: 'quote', anchorId: 'BJ-999' },
          dealsCanvas: { entries: [tradeMeta], latestCallId: 'call_trade_1' },
        },
      },
    },
  })
  const coldAnchoredHtml = renderToStaticMarkup(React.createElement(deskReg2.comp, {
    t: tZh,
    sessionId: 's1',
    useSessions: useColdAnchored,
  }))
  assert.match(coldAnchoredHtml, /data-testid="deal-canvas-panel"/, 'cold-start with dealsMatter.anchorId must fall back to activeCanvas without crashing')

  // Round 2 P1-2: EN render of 待核实 general-fallback VerdictBadge has ZERO CJK characters
  const tailHtmlEn = renderToStaticMarkup(React.createElement(deskReg2.comp, {
    t: tEn,
    sessionId: 's1',
    useSessions,
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_tail_2' } },
    completeViewRequest: () => {},
  }))
  const tailEnVisible = tailHtmlEn.replace(/<[^>]+>/g, ' ')
  assert.equal(/[\u4e00-\u9fff]/.test(tailEnVisible), false, `EN 待核实 canvas leaked CJK: ${tailEnVisible.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)
  assert.match(tailEnVisible, /Needs verification/)

  // Round 2 P1-1: buildSendToChatText translates verdict cleanly in both EN and ZH without raw verdict.待核实 keys
  const evaluatedTrade = evaluateDealEconomics(TRADE_INPUT)
  const evaluatedTail = evaluateDealEconomics(FALLBACK_INPUT)
  const chatEnTrade = buildSendToChatText(tradeMeta, evaluatedTrade, tEn)
  const chatEnTail = buildSendToChatText(fallbackMeta, evaluatedTail, tEn)
  const chatZhTail = buildSendToChatText(fallbackMeta, evaluatedTail, tZh)
  assert.equal(/verdict\.|[\u4e00-\u9fff]/.test(chatEnTrade), false, `EN chat summary leaked key/CJK: ${chatEnTrade}`)
  assert.equal(/verdict\.|[\u4e00-\u9fff]/.test(chatEnTail), false, `EN unverified chat summary leaked key/CJK: ${chatEnTail}`)
  assert.equal(/verdict\./.test(chatZhTail), false, `ZH chat summary leaked raw key: ${chatZhTail}`)
  assert.match(chatEnTail, /Needs verification/)
  assert.match(chatZhTail, /待核实/)

  env.disposeAll()
})

test('BUG-274/BUG-280/BUG-285/BUG-249: deal-canvas sliders cover engine domain, chat handoff keeps levers, truncated unknowns match KPI, negative rebate renders cleanly', async () => {
  const { createDealCanvasComponents } = await import('../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { hookReact, mount, find } = await import('../helpers/client-hooks.ts')
  const ui = createUiPrimitives(hookReact)
  const { DealCanvasPanel } = createDealCanvasComponents(hookReact, ui)
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const flatEn = flattenLocale(en)
  const tEn = (k: string) => flatEn[k] ?? k

  const findAllRanges = (node: any, out: any[] = []): any[] => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) { for (const n of node) findAllRanges(n, out); return out }
    if (node.type === 'input' && node.props?.type === 'range') out.push(node.props)
    if (node.props?.children) findAllRanges(node.props.children, out)
    return out
  }

  const assertSliderInRange = (label: string, input: DealAnalyzeInput, id: string, expectedVal: number) => {
    const meta = makeSampleMeta(input, `call_${label}`)
    const root = mount(DealCanvasPanel, { t: tZh, meta, density: 'full' })
    const ranges = findAllRanges(root.element)
    const target = ranges.find((r) => r.id === `lever-${id}`)
    assert.ok(target, `${label}: slider lever-${id} must exist`)
    const min = Number(target.min)
    const max = Number(target.max)
    const step = Number(target.step)
    const val = Number(target.value)
    assert.equal(val, expectedVal, `${label}: slider value must match baseline`)
    assert.ok(min <= val && val <= max, `${label}: ${val} outside slider [${min}, ${max}]`)
    assert.equal((val - min) % step, 0, `${label}: value ${val} is misaligned with min=${min} step=${step} (browser would snap)`)
    root.unmount()
  }

  const fixedBase: DealAnalyzeInput = {
    archetypeId: 'fixed-delivery',
    dealId: 'FD-1',
    title: 'Fixed',
    customer: 'C',
    asOf: '2026-12-21',
    fixedDelivery: {
      quoteInput: {
        quoteAmountCents: 1_000_000,
        vatRateBps: 600,
        directCostCents: 100_000,
        personDaysHundredths: 2000,
        dayRateCents: 20_000,
        warrantyYears: 25,
        warrantyRateBps: 100,
        avgFundedCents: 500_000,
        annualCapitalRateBps: 600,
        fundingDays: 1000,
        surchargeRateBps: 1200,
        advanceRatioBps: 1000,
        scopeDefined: true,
        plannedDurationDays: 90,
      },
      rules: {
        floorMarginBps: 1500,
        targetMarginBps: 2500,
        maxStandardWarrantyYears: 3,
        minAdvanceRatioBps: 3000,
        fundingDaysAlert: 180,
      },
    },
    unknowns: [],
    evidence: [],
  }
  assertSliderInRange('fixed.warrantyYears=25', fixedBase, 'warrantyYears', 25)
  assertSliderInRange('fixed.fundingDays=1000', fixedBase, 'fundingDays', 1000)
  assertSliderInRange('fixed.quoteAmountCents=0', {
    ...fixedBase,
    fixedDelivery: { ...fixedBase.fixedDelivery!, quoteInput: { ...fixedBase.fixedDelivery!.quoteInput, quoteAmountCents: 0 } },
  }, 'quoteAmountCents', 0)

  const tradeHighDays: DealAnalyzeInput = {
    ...TRADE_INPUT,
    tradeEpc: { ...TRADE_INPUT.tradeEpc!, customerPayDays: 500, supplierPayDays: 365 },
  }
  assertSliderInRange('trade.customerPayDays=500', tradeHighDays, 'customerPayDays', 500)
  assertSliderInRange('trade.supplierPayDays=365', tradeHighDays, 'supplierPayDays', 365)

  const saasHigh: DealAnalyzeInput = {
    archetypeId: 'recurring-saas',
    dealId: 'SS-H',
    title: 'SaaS Deal',
    customer: 'C',
    asOf: '2026-12-21',
    recurringSaas: {
      seats: 100,
      listAnnualPriceCents: 500_000,
      discountBps: 7000,
      contractYears: 8,
      renewalLocked: true,
      onboardingFeeCents: 80_000_000,
      onboardingCostCents: 20_000_000,
      cacCents: 5_000_000,
      variableCloudOpsBps: 1000,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      billingFrequency: 'annual',
      annualCapitalRateBps: 600,
      maxPaybackMonthsTenths: 120,
      targetPaybackMonthsTenths: 80,
      floorMarginBps: 2000,
      targetMarginBps: 4000,
    },
    unknowns: [],
    evidence: [],
  }
  assertSliderInRange('saas.discountBps=7000', saasHigh, 'discountBps', 7000)
  assertSliderInRange('saas.contractYears=8', saasHigh, 'contractYears', 8)
  assertSliderInRange('saas.onboardingFeeCents=80M', saasHigh, 'onboardingFeeCents', 80_000_000)

  const tmHigh: DealAnalyzeInput = {
    archetypeId: 'time-material',
    dealId: 'TM-H',
    title: 'T&M',
    customer: 'C',
    asOf: '2026-12-21',
    timeMaterial: {
      roles: [{ role: 'Eng', count: 2, months: 6, monthlyRateCents: 4_000_000, monthlyCostCents: 2_000_000 }],
      discountBps: 5000,
      idleRateBps: 3500,
      billingCycleDays: 270,
      overtimeCappedFree: false,
      scaleBps: 10000,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      annualCapitalRateBps: 600,
      floorMarginBps: 1500,
      targetMarginBps: 2500,
    },
    unknowns: [],
    evidence: [],
  }
  assertSliderInRange('tm.discountBps=5000', tmHigh, 'discountBps', 5000)
  assertSliderInRange('tm.idleRateBps=3500', tmHigh, 'idleRateBps', 3500)
  assertSliderInRange('tm.billingCycleDays=270', tmHigh, 'billingCycleDays', 270)
  assertSliderInRange('tm.billingCycleDays=7', {
    ...tmHigh,
    timeMaterial: { ...tmHigh.timeMaterial!, billingCycleDays: 7 },
  }, 'billingCycleDays', 7)

  const fallbackHigh: DealAnalyzeInput = {
    ...FALLBACK_INPUT,
    generalFallback: { ...FALLBACK_INPUT.generalFallback!, knownFundingDays: 400 },
  }
  assertSliderInRange('fallback.knownFundingDays=400', fallbackHigh, 'fundingDays', 400)

  // BUG-249: negative vendorRebate renders cleanly with single minus (never double minus)
  const reactUi = createUiPrimitives(React)
  const { DealCanvasPanel: ReactDealCanvasPanel } = createDealCanvasComponents(React, reactUi)
  const tradeMeta = makeSampleMeta(TRADE_INPUT, 'call_rebate')
  const tradeHtml = renderToStaticMarkup(React.createElement(ReactDealCanvasPanel, { t: tZh, meta: tradeMeta, density: 'full' }))
  assert.doesNotMatch(tradeHtml, /--[\d¥]/, 'negative rebate must not render double minus')
  assert.match(tradeHtml, /-\d/, 'negative rebate credit must display negative sign')
})

test('BUG-280 (canvas): buildSendToChatText includes modified lever values when res.isModified === true', () => {
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const flatEn = flattenLocale(en)
  const tEn = (k: string) => flatEn[k] ?? k
  const saasHigh: DealAnalyzeInput = {
    archetypeId: 'recurring-saas',
    dealId: 'SS-H',
    title: 'SaaS Deal',
    customer: 'C',
    asOf: '2026-12-21',
    recurringSaas: {
      seats: 100,
      listAnnualPriceCents: 500_000,
      discountBps: 7000,
      contractYears: 8,
      renewalLocked: true,
      onboardingFeeCents: 80_000_000,
      onboardingCostCents: 20_000_000,
      cacCents: 5_000_000,
      variableCloudOpsBps: 1000,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      billingFrequency: 'annual',
      annualCapitalRateBps: 600,
      maxPaybackMonthsTenths: 120,
      targetPaybackMonthsTenths: 80,
      floorMarginBps: 2000,
      targetMarginBps: 4000,
    },
    unknowns: [],
    evidence: [],
  }
  const saasMeta = makeSampleMeta(saasHigh, 'call_saas_mod')
  const patch = { discountBps: 2000, contractYears: 3 }
  const saasMod = evaluateDealEconomics(saasHigh, patch)
  assert.equal(saasMod.isModified, true)
  const zhSummary = (buildSendToChatText as any)(saasMeta, saasMod, tZh, patch)
  assert.match(zhSummary, /20\.00%/)
  assert.match(zhSummary, /3\s*年/)
  const enSummary = (buildSendToChatText as any)(saasMeta, saasMod, tEn, patch)
  assert.match(enSummary, /20\.00%/)
  assert.match(enSummary, /3\s*yr/)
  assert.equal(/[\u4e00-\u9fff]/.test(enSummary), false, `EN modified summary leaked CJK: ${enSummary}`)
})

test('BUG-285: canvasKpiUnknownCount includes truncated.unknowns matching unknowns box heading', async () => {
  const { createDealCanvasComponents } = await import('../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const ui = createUiPrimitives(React)
  const { DealCanvasPanel } = createDealCanvasComponents(React, ui)
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const truncMeta: any = {
    ...makeSampleMeta(FALLBACK_INPUT, 'call_trunc'),
    unknowns: [{ item: 'Staffing Cost', reason: 'Missing', needed: 'Provide sheet' }],
    truncated: { unknowns: 4, evidence: 0 },
  }
  const truncHtml = renderToStaticMarkup(React.createElement(DealCanvasPanel, { t: tZh, meta: truncMeta, density: 'full' }))
  assert.match(truncHtml, /待核实 \(5\)/)
  assert.match(truncHtml, /待核实缺口<\/span><strong[^>]*>5<\/strong>/, 'KPI unknown count must include truncated.unknowns (1+4=5)')
})
