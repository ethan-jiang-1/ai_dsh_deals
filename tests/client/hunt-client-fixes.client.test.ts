import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateQuoteSandbox } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { find, hookReact, loadPlugin, mount } from '../helpers/client-hooks.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: string) => key

test('BUG-058 a legal wide-boundary quote does not open the sandbox dirty or disable handoff', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-hunt-058-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    writeFileSync(join(dir, '报价', '报价单.csv'), [
      '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
      'Q-WIDE,极限表行,甲,工程,10000000,9%,4000000,0,1800,85,1%,1000000,6%,5000,12%,20%,是,200,2026-12-18',
    ].join('\n'), 'utf8')
    const snapshot: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const quote = snapshot.quotes.quotes[0]
    assert.equal(snapshot.quotes.invalidQuotes.length, 0)
    assert.equal(quote.inputs.personDaysHundredths, 0)
    const plugin: any = loadPlugin()
    const html = render(React.createElement(plugin.components.QuoteSection, {
      t, value: snapshot.quotes, effectiveRules: snapshot.effectiveRules, open: true,
      onToggle: () => {}, selectedQuoteId: null, onSelectQuote: () => {}, onOpenEvidence: () => {},
      onOpenData: () => {}, onLaunchPrompt: () => {}, freshness: snapshot.freshness,
    }))
    assert.equal(html.includes('data-testid="sandbox-dirty-banner"'), false)
    assert.equal(/dbt-sandbox-results stale/.test(html), false)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('BUG-059 the gap-hero alert evidence drawer includes the primary gap-deal evidence', async () => {
  const snapshot: any = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const alert = snapshot.crossBrief.priorityAlerts.find((a: any) => a.id === 'gap-hero-danger')
  assert.ok(alert)
  const plugin: any = loadPlugin(hookReact)
  const root = mount(plugin.components.HomeView, {
    t, data: snapshot, error: null, loading: false, onRefresh: () => {}, onLaunchPrompt: () => {},
    draftMode: 'keep', onDraftModeChange: () => {}, bridgeStatus: null,
  })
  // V8.2: open the primary gap deal (OPP-1102) from the deal board and open its evidence drawer.
  const dealBoard = find(root.element, (el: any) => typeof el.type === 'function' && el.type.name === 'DealBoardHome')
  assert.ok(dealBoard, 'expected DealBoardHome inside HomeView')
  const boardRoot = mount(dealBoard.type, dealBoard.props)
  const dealBtn = find(boardRoot.element, (el: any) => el.props?.['data-testid'] === `v8-deal-card-${alert.primaryAction.opportunityId}`)
  assert.ok(dealBtn, `expected deal card for ${alert.primaryAction.opportunityId}`)
  root.act(() => dealBtn.props.onClick())
  boardRoot.unmount()
  const briefDrawer = find(root.element, (el: any) => typeof el.type === 'function' && el.type.name === 'DealBriefDrawer')
  assert.ok(briefDrawer, 'expected DealBriefDrawer inside HomeView after selecting deal')
  const drawerRoot = mount(briefDrawer.type, briefDrawer.props)
  // V9 single-layer DealBriefDrawer switches in-place to Level-2 original view containing every deal evidenceId.
  const evBtn = find(drawerRoot.element, (el: any) => el.props?.['data-testid'] === 'v8-open-evidence-btn')
  assert.ok(evBtn, 'expected v8-open-evidence-btn inside DealBriefDrawer')
  drawerRoot.act(() => evBtn.props.onClick())
  const origView = find(drawerRoot.element, (el: any) => el.props?.['data-testid'] === 'v8-drawer-original-view')
  assert.ok(origView, 'clicking v8-open-evidence-btn must switch in-place to single-layer v8-drawer-original-view')
  const ids = new Set<string>()
  const collectEvIds = (node: any) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(collectEvIds); return }
    if (typeof node.props?.['data-evidence-id'] === 'string') ids.add(node.props['data-evidence-id'])
    if (node.props?.children) collectEvIds(node.props.children)
  }
  collectEvIds(origView)
  drawerRoot.unmount()
  assert.equal((alert.evidenceIds as string[]).filter((id) => !ids.has(id)).length, 0)
  assert.equal(ids.has(alert.primaryAction.evidenceId), true)
})

test('BUG-060 a refreshed quote with the same quoteId rebuilds the sandbox draft', async () => {
  const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteA = snapshot.quotes.quotes[0]
  const quoteB = { ...quoteA, inputs: { ...quoteA.inputs, quoteAmountCents: quoteA.inputs.quoteAmountCents + 20_000_000 } }
  const plugin: any = loadPlugin(hookReact)
  const root = mount(plugin.components.QuoteSandboxPanel, { t, quote: quoteA, effectiveRules: snapshot.effectiveRules })
  const field = () => find(root.element, (el: any) => el.props?.['data-sandbox-field'] === 'quoteWan')
  root.setProps({ t, quote: quoteB, effectiveRules: snapshot.effectiveRules })
  assert.equal(field().props.value, (quoteB.inputs.quoteAmountCents / 1_000_000).toString())
})

test('BUG-061 the handoff prompt includes the advance-ratio edit that changed the sandbox verdict', async () => {
  const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quote0 = snapshot.quotes.quotes[0]
  const inputs = { ...quote0.inputs, quoteAmountCents: 1_000_000_000, warrantyYears: 2, fundingDays: 90, advanceRatioBps: 2000, scopeDefined: true }
  const quote = { ...quote0, inputs }
  const rules = { floorMarginBps: quote.floorMarginBps, targetMarginBps: quote.targetMarginBps, maxStandardWarrantyYears: snapshot.effectiveRules.quote.maxStandardWarrantyYears, minAdvanceRatioBps: snapshot.effectiveRules.quote.minAdvanceRatioBps, fundingDaysAlert: snapshot.effectiveRules.quote.fundingDaysAlert }
  const after = evaluateQuoteSandbox(inputs, { advanceRatioBps: 10_000 }, rules, null)
  const plugin: any = loadPlugin()
  const prompt = plugin.viewModel.buildQuoteHandoffPrompt(quote, after, snapshot.freshness)
  assert.match(prompt, /首付|advance/i)
})

test('BUG-062 reverting text to the loaded rule value lets a refreshed rule replace the stale input', async () => {
  const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const dataA = { ...snapshot, effectiveRules: { ...snapshot.effectiveRules, highConfidenceMinBps: 6250 }, rulesOverrides: { ...snapshot.rulesOverrides, highConfidenceMinBps: 6250 } }
  const dataB = { ...snapshot, effectiveRules: { ...snapshot.effectiveRules, highConfidenceMinBps: 7000 }, rulesOverrides: { ...snapshot.rulesOverrides, highConfidenceMinBps: 7000 } }
  const plugin: any = loadPlugin(hookReact)
  const root = mount(plugin.components.CustomizationStudio, { t, data: dataA, initialTab: 'rules' })
  const threshold = () => find(root.element, (el: any) => el.props?.id === 'dbt-rule-th')
  root.act(() => threshold().props.onChange({ target: { value: '63' } }))
  root.act(() => threshold().props.onChange({ target: { value: '62.5' } }))
  root.setProps({ t, data: dataB, initialTab: 'rules' })
  assert.equal(threshold().props.value, '70')
})
