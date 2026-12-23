import test from 'node:test'
import assert from 'node:assert/strict'
import { find, findAll, hookReact, mount } from '../helpers/client-hooks.ts'
import { createSessionDeskView } from '../../packages/dsh-deals-butler/src/client/session-desk-view.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createConfigHubView } from '../../packages/dsh-deals-butler/src/client/config-hub-view.ts'
import { createCustomizationStudio } from '../../packages/dsh-deals-butler/src/client/customization-view.ts'
import { createSessionFusionStore, createSessionFusion } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createDealCanvasComponents } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { buildHeroDecisionCards, normalizeQuoteCalcInput } from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

const t = (k: string) => k

function makeUi() {
  const h = hookReact.createElement
  const stub = (tag: string) => ({ children, ...rest }: any) => h(tag, rest, children)
  return {
    h,
    Badge: stub('span'),
    ConfidenceBadge: stub('span'),
    HealthBadge: stub('span'),
    VerdictBadge: stub('span'),
    Icon: () => null,
  }
}

test('BUG-202: consumed viewRequest focus survives clearing props.viewRequest', () => {
  const ui = makeUi()
  const store = createSessionFusionStore()
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: { quotes: [{ quoteId: 'BJ-1', customer: '甲', verdict: '不能接', inputs: {} }] },
  })
  let completed = 0
  const canvasEntry = { callId: 'call_focus_9', dealId: 'D-9', title: '聚焦单', archetypeId: 'general-fallback', verdict: '待核实', confidence: '推断' }
  const DealCanvasPanel = () => hookReact.createElement('div', { 'data-testid': 'canvas-panel' })
  const { makeSessionDeskComponent } = createSessionDeskView(hookReact, ui, store, {
    QuoteSandboxPanel: () => hookReact.createElement('div', { 'data-testid': 'quote-panel' }),
    DealCanvasPanel,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent({}, t)
  const makeProps = (viewRequest: any) => ({
    t,
    sessionId: 's1',
    viewRequest,
    completeViewRequest: () => { completed += 1 },
    useSessions: (sel: any) => sel({
      byId: { s1: { projectionValues: { dealsMatter: { anchorId: 'BJ-1' }, dealsCanvas: { entries: [canvasEntry] } } } },
    }),
  })
  const view = mount(Desk, makeProps({ view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_focus_9' } }))
  assert.equal(completed, 1)
  assert.ok(find(view.element, (n) => n.type === DealCanvasPanel))
  view.setProps(makeProps(null))
  assert.ok(find(view.element, (n) => n.type === DealCanvasPanel))
})

test('BUG-220: desk switcher always includes an out-of-window session anchor with aria-selected=true', () => {
  const ui = makeUi()
  const store = createSessionFusionStore()
  const opps = ['OPP-1', 'OPP-2', 'OPP-3', 'OPP-4'].map((id) => ({ opportunityId: id, customer: id, name: id, health: { label: '注意' }, risks: [] }))
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: opps, needsVerification: [], opportunities: opps },
    quotes: { quotes: [] },
  })
  const { makeSessionDeskComponent } = createSessionDeskView(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent({}, t)
  const view = mount(Desk, {
    t,
    sessionId: 's1',
    useSessions: (sel: any) => sel({
      byId: { s1: { projectionValues: { dealsMatter: { anchorId: 'OPP-4' }, dealsCanvas: { entries: [] } } } },
    }),
  })
  const tabs = findAll(view.element, (n) => n.type === 'button' && n.props?.role === 'tab')
  const selected = tabs.filter((n) => n.props?.['aria-selected'] === true)
  assert.equal(selected.length, 1)
  assert.equal(selected[0].props.children, 'OPP-4')
})

test('BUG-203: rules studio draft survives ConfigHub tab round-trip via connectorStore', () => {
  const ui = makeUi()
  const fusion = createSessionFusionStore()
  const conn = createConnectorOverlayStore(fusion)
  const { CustomizationStudio, RulesStudioView } = createCustomizationStudio(hookReact, ui, () => null)
  const snap = {
    ok: true,
    shellMode: 'standalone',
    effectiveRules: { highConfidenceMinBps: 6000, quote: { floorMarginBps: 1200, targetMarginBps: 1800 } },
    rulesOverrides: {},
  }
  fusion.setSnapshotData(snap)
  const Hub = createConfigHubView(hookReact, ui, {
    connectorStore: conn,
    fusionStore: fusion,
    ConnectorIntakeView: () => null,
    LineageCardView: () => hookReact.createElement('div', { id: 'lineage' }),
    RulesStudioView,
    ConfigBayView: () => null,
  })
  conn.setHubTab('rules')
  const hubView = mount(Hub, { t, snapshot: snap })
  const rulesEl = find(hubView.element, (n) => n.type === RulesStudioView)
  assert.ok(rulesEl)
  const rulesView = mount(CustomizationStudio, { ...rulesEl.props, initialTab: 'rules', onlyTab: 'rules' })
  const thInput = find(rulesView.element, (n) => n.props?.id === 'dbt-rule-th')
  assert.ok(thInput)
  rulesView.act(() => thInput.props.onChange({ target: { value: '77' } }))
  assert.equal(conn.getSnapshot().rulesDraft?.thresholdPct, '77')
  // Simulate tab switch unmount + remount from store state
  rulesView.unmount()
  conn.setHubTab('lineage')
  hubView.rerender()
  conn.setHubTab('rules')
  hubView.rerender()
  const rulesElAfter = find(hubView.element, (n) => n.type === RulesStudioView)
  const rulesViewAfter = mount(CustomizationStudio, { ...rulesElAfter.props, initialTab: 'rules', onlyTab: 'rules' })
  assert.equal(find(rulesViewAfter.element, (n) => n.props?.id === 'dbt-rule-th')?.props?.value, '77')
})

test('BUG-204: fusionStore increments snapshotSettledSeq even when refresh error string repeats', () => {
  const store = createSessionFusionStore()
  store.setSnapshotData({ ok: true })
  store.setRefreshError('upstream down')
  const seq1 = store.getSnapshot().snapshotSettledSeq
  store.setRefreshError('upstream down')
  const seq2 = store.getSnapshot().snapshotSettledSeq
  assert.ok(seq2 > seq1)
})

test('BUG-219: HomeQuickAskBar controlled draft persists across unmount/remount', () => {
  const ui = makeUi()
  const store = createSessionFusionStore()
  const { HomeQuickAskBar } = createSessionFusion(hookReact, ui, store)
  let draft = ''
  const setDraft = (v: string) => { draft = v }
  const view1 = mount(HomeQuickAskBar, { t, data: { ok: true }, draft, onDraftChange: setDraft })
  find(view1.element, (n) => n.type === 'input').props.onChange({ target: { value: '下周哪几单要出事？' } })
  view1.unmount()
  const view2 = mount(HomeQuickAskBar, { t, data: { ok: true }, draft, onDraftChange: setDraft })
  assert.equal(find(view2.element, (n) => n.type === 'input')?.props?.value, '下周哪几单要出事？')
})

test('BUG-205 & BUG-206: desk and fusion pulse render missing gap as missing (not 0万) and count flaggedDealCount', () => {
  const ui = makeUi()
  const store = createSessionFusionStore()
  const attention = ['O1', 'O2', 'O3', 'O4', 'O5'].map((id) => ({ opportunityId: id, customer: id, name: id, health: { label: '危险' }, risks: [] }))
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    overview: { figures: { targetCents: null, signedCents: 0, highConfidenceCents: 0, gapCents: null }, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { flaggedDealCount: 6, attention, needsVerification: [], opportunities: attention },
    quotes: { quotes: [] },
  })
  const { makeSessionDeskComponent } = createSessionDeskView(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent({}, t)
  const view = mount(Desk, { t, sessionId: 's1' })
  const kpiVals = findAll(view.element, (n) => typeof n.props?.className === 'string' && n.props.className.includes('dbt-desk-kpi-val')).map((n) => String(n.props.children))
  assert.equal(kpiVals[0], 'confidence.missing')
  assert.equal(kpiVals[2], '6')
})

test('BUG-215: DealCanvasPanel renders meta.truncated notice when unknowns or evidence are pruned', () => {
  const ui = makeUi()
  const { DealCanvasPanel } = createDealCanvasComponents(hookReact, ui)
  const meta: any = {
    schemaVersion: 2, kind: 'deal-canvas', callId: 'c1', dealId: 'D1', title: 'T', customer: 'C',
    asOf: '2026-12-17', ledgerSignature: '0123456789abcdef', evidenceRouteCompatible: false,
    archetypeId: 'general-fallback', verdict: '待核实', confidence: '缺失',
    input: {
      archetypeId: 'general-fallback', dealId: 'D1', title: 'T', customer: 'C', asOf: '2026-12-17',
      generalFallback: { grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200, knownCosts: [], knownFundingDays: null, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: true },
      unknowns: [], evidence: [],
    },
    evidenceRefs: [],
    unknowns: [{ item: 'u1', reason: 'r1', needed: 'n1' }],
    truncated: { unknowns: 41, evidence: 2, input: false },
  }
  const view = mount(DealCanvasPanel, { t, meta, density: 'full' })
  assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'canvas-truncated-unknowns'))
  assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'canvas-truncated-evidence'))
})

test('BUG-236: coverageTitle is not duplicated with byAmount in Home or Desk source', () => {
  const idx = readFileSync('packages/dsh-deals-butler/src/client/index.ts', 'utf8')
  const desk = readFileSync('packages/dsh-deals-butler/src/client/session-desk-view.ts', 'utf8')
  assert.ok(!idx.includes("t('coverageTitle'), h('span', { className: 'dbt-detail-hint' }, t('byAmount'))"))
  assert.ok(!idx.includes("sub: t('byAmount')"))
  assert.ok(!desk.includes("t('byAmount')"))
})

test('BUG-240: normalizeQuoteCalcInput accepts legal 0 quoteAmountCents and 0 personDaysHundredths', () => {
  const norm = normalizeQuoteCalcInput({
    inputs: {
      quoteAmountCents: 0, personDaysHundredths: 0, vatRateBps: 600, directCostCents: 0,
      dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0, avgFundedCents: 0,
      annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0, advanceRatioBps: 0,
      plannedDurationDays: 0, scopeDefined: true,
    },
  })
  assert.ok(norm !== null)
  assert.equal(norm.quoteAmountCents, 0)
  assert.equal(norm.personDaysHundredths, 0)
})

test('BUG-241: priorityAlerts and buildHeroDecisionCards agree on top urgent quote with null-margin row present', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-241-'))
  try {
    cpSync(DEMO, root, { recursive: true })
    const qPath = join(root, '报价', '报价单.csv')
    writeFileSync(qPath, readFileSync(qPath, 'utf8') + 'BJ-2026-9999,零元报价,甲,工程,0,9%,0,0,0,0,0,0,0,0,0,0,是,10\n')
    const snap: any = await buildHomeSnapshot(root, { asOf: '2026-12-17' })
    const alert = (snap.crossBrief?.priorityAlerts ?? []).find((a: any) => a.id === 'quote-breach')
    const hero = buildHeroDecisionCards(snap)[0]
    assert.ok(alert && hero)
    assert.equal(alert.targetQuoteId, hero.anchorId)
    assert.equal(alert.targetQuoteId, 'BJ-2026-1201')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-242: cockpit-dock never coerces null trueMarginBps to 0.00%', () => {
  const dock = readFileSync('packages/dsh-deals-butler/src/client/cockpit-dock.ts', 'utf8')
  assert.ok(!dock.includes('q.trueMarginBps ?? q.costs?.grossMarginBps ?? 0'))
})
