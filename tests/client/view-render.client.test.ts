import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: any) => key

function loadPlugin() {
  let definition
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
  return definition!.factory((name: any) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

const plugin = loadPlugin()
const { HomeView, EvidenceDrawer, DataDrawer, OriginalContent } = plugin.components

let snapshotCache: any
async function demoSnapshot() {
  if (snapshotCache === undefined) {
    snapshotCache = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-17', demo: true })) }
  }
  return snapshotCache
}

function renderHome(data: any, options: any = {}) {
  return render(React.createElement(HomeView, {
    t,
    data,
    error: options.error ?? null,
    loading: options.loading ?? false,
    onRefresh: () => {},
  }))
}

function textKey(html: any, key: any) {
  return html.includes(key)
}

test('home page shows the V8 deal board first, marks demo data, and keeps the data path out of the first screen', async () => {
  const data = await demoSnapshot()
  const html = renderHome(data)
  assert.match(html, /data-testid="v8-deal-board"/)
  assert.match(html, /data-testid="v8-calm-lead"/)
  assert.match(html, /data-testid="v8-cash-wallet"/)
  assert.match(html, /v8\.groupNegotiating/)
  assert.match(html, /v8\.groupActive/)
  assert.match(html, /v8\.groupExploring/)
  assert.match(html, /v8\.groupPast/)
  assert.match(html, />title</)
  assert.match(html, /dataBasis/)
  assert.match(html, /demoTag/)
  assert.match(html, /demoBannerCopy/)
  assert.equal(html.includes(data.dataDir), false, 'the data directory belongs in the data drawer, not the first screen')
  assert.equal(html.includes('V0.1'), false)
  assert.equal(html.includes('W51'), false)
  assert.equal(html.includes('本周三问'), false)
  assert.equal(html.includes('周报节奏'), false)
  assert.equal(html.includes('规则与血缘'), false)
})

test('demo marking comes from the host fact, not from a path guess', async () => {
  const data = await demoSnapshot()
  const html = renderHome({ ...data, demo: false })
  assert.equal(html.includes('demoTag'), false)
  assert.equal(html.includes('demoBannerCopy'), false)
})

test('the evidence drawer labels source kinds and offers an original action only for evidence with an id', ()=>{
  const base = [
    { kind: 'table', file: '销售/商机表.csv', locator: '第 2 行', excerpt: 'table excerpt', verified: true },
    { kind: 'document', file: '原始资料/邮件.md', locator: '第 1 段', excerpt: 'document excerpt', verified: true },
    { kind: 'document', file: '原始资料/缺失.md', locator: '第 2 段', excerpt: 'missing excerpt', verified: false, reason: 'missing source' },
    { kind: 'snapshot', file: '快照/2026-12-10.json', locator: 'opportunities.OPP-1', excerpt: 'snapshot excerpt', verified: true },
  ]
  const makeDrawer = (evidence: any) => ({
    kicker: 'evidence',
    title: 'deal',
    sub: 'detail',
    groups: [{
      label: '竞品渗透',
      state: '已发现',
      confidence: '已证实',
      detail: 'detail text',
      reasoning: 'reason text',
      evidence,
    }],
  })
  const withoutIds = render(React.createElement(EvidenceDrawer, { t, drawer: makeDrawer(base), onClose: () => {} }))
  assert.match(withoutIds, /evidenceKind\.table/)
  assert.match(withoutIds, /evidenceKind\.documentVerified/)
  assert.match(withoutIds, /evidenceKind\.documentUnverified/)
  assert.match(withoutIds, /evidenceKind\.snapshot/)
  assert.match(withoutIds, /reason text/)
  assert.match(withoutIds, /missing source/)
  assert.equal(withoutIds.includes('openOriginal'), false)

  const withId = render(React.createElement(EvidenceDrawer, {
    t,
    drawer: makeDrawer([{ ...base[1], evidenceId: 'ev_abcdefabcdefabcdefab', columns: ['A', 'B'] }, ...base.slice(2)]),
    onClose: () => {},
  }))
  assert.equal((withId.match(/openOriginal/g) ?? []).length, 1)
  assert.match(withId, /columnsLabel/)
  assert.match(withId, /A、B/)
})

test('the data drawer shows the workbook sheet and any read warnings', () => {
  const data = {
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    generatedAt: '2026-12-17T00:00:00.000Z',
    dataDir: '/tmp/xlsx-data',
    demo: false,
    overview: {
      sources: {
        read: [{ file: '销售/商机表.xlsx', kind: 'table', rows: 7, format: 'xlsx', sheet: '数据表1' }],
        skipped: [],
      },
      unknowns: [],
      assumptions: [],
    },
    health: {
      sources: { read: [], skipped: [] },
      unknowns: [],
      assumptions: [],
      rulesSource: { file: '规则.json', status: 'read' },
      rulesWarnings: [],
    },
    quotes: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
  }
  const html = render(React.createElement(DataDrawer, { t, data }))
  assert.match(html, /销售\/商机表\.xlsx/)
  assert.match(html, /数据表1/)
  assert.match(html, /7/)
})

test('the original-content view highlights a verified excerpt and shows table rows', () => {
  const text = '第一段\n目标摘录在这里\n第三段'
  const documentHtml = render(React.createElement(OriginalContent, {
    t,
    result: {
      kind: 'document',
      text,
      excerpt: '目标摘录在这里',
      highlight: { start: 4, end: 11 },
      verified: true,
    },
  }))
  assert.match(documentHtml, /<mark[^>]*>目标摘录在这里<\/mark>/)
  assert.match(documentHtml, /第一段/)
  assert.match(documentHtml, /第三段/)

  const tableHtml = render(React.createElement(OriginalContent, {
    t,
    result: {
      kind: 'table',
      row: { headers: ['商机ID', '金额'], values: ['OPP-1', '100'] },
      verified: true,
    },
  }))
  assert.match(tableHtml, /商机ID/)
  assert.match(tableHtml, /OPP-1/)

  const missingHtml = render(React.createElement(OriginalContent, {
    t,
    result: { kind: 'document', text: 'changed', verified: false, reason: 'missing source' },
  }))
  assert.match(missingHtml, /originalSourceChanged/)
})

test('the data drawer marks L1 local export sources distinctly', () => {
  const data = {
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    generatedAt: '2026-12-17T00:00:00.000Z',
    dataDir: '/tmp/l1-data',
    demo: false,
    overview: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
    health: {
      sources: {
        read: [{ file: '原始资料/L1/2026-12-10-客户甲-沟通.md', kind: 'document', origin: 'l1', sourceType: 'meeting' }],
        skipped: [],
      },
      unknowns: [],
      assumptions: [],
    },
    quotes: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
  }
  const html = render(React.createElement(DataDrawer, { t, data }))
  assert.match(html, /原始资料\/L1\/2026-12-10-客户甲-沟通\.md · L1 · sourceMeeting/)
})

test('evidence from an L1 export carries its source type', () => {
  const drawer = {
    kicker: 'evidence',
    title: 'deal',
    sub: 'detail',
    groups: [{
      label: '竞品渗透',
      state: '已发现',
      confidence: '已证实',
      detail: 'detail text',
      reasoning: 'reason text',
      evidence: [{
        kind: 'document',
        file: '原始资料/L1/2026-12-10-客户甲-沟通.md',
        locator: '第 1 段',
        excerpt: 'document excerpt',
        verified: true,
        evidenceId: 'ev_abcdefabcdefabcdefab',
        origin: 'l1',
        sourceType: 'meeting',
      }],
    }],
  }
  const html = render(React.createElement(EvidenceDrawer, { t, drawer, onClose: () => {} }))
  assert.match(html, /L1 · sourceMeeting/)
})

test('the data drawer shows rule warnings reported by overview and quotes, not only health', () => {
  const data = {
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    generatedAt: '2026-12-17T00:00:00.000Z',
    dataDir: '/tmp/rules-data',
    demo: false,
    overview: {
      sources: { read: [], skipped: [] },
      unknowns: [],
      assumptions: [],
      rulesSource: { file: '规则.json', status: 'read' },
      rulesWarnings: ['overview warning'],
    },
    health: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
    quotes: {
      sources: { read: [], skipped: [] },
      unknowns: [],
      assumptions: [],
      rulesSource: { file: '规则.json', status: 'read' },
      rulesWarnings: ['quotes warning'],
    },
  }
  const html = render(React.createElement(DataDrawer, { t, data }))
  assert.match(html, /overview warning/)
  assert.match(html, /quotes warning/)
})

test('the data drawer carries the data folder, sources, rules/assumptions, and unknowns', async () => {
  const data = await demoSnapshot()
  const drawerHtml = render(React.createElement(DataDrawer, { t, data }))
  assert.ok(drawerHtml.includes(data.dataDir))
  assert.match(drawerHtml, /dataFacts/)
  assert.match(drawerHtml, /sourcesRead/)
  assert.match(drawerHtml, /sourcesSkipped/)
  assert.match(drawerHtml, /assumptions/)
  assert.match(drawerHtml, /unknowns/)
})

test('an empty data directory is a Day 0 first-run state, not empty deal cards', () => {
  const html = renderHome({ ok: false, code: 'DATA_DIR_NOT_FOUND', message: '没有找到数据目录', dataDir: '/tmp/empty-data' })
  assert.match(html, /data-testid="v8-day0-coldstart"/)
  assert.match(html, /emptyTitle/)
  assert.match(html, /v8\.day0Title/)
  assert.match(html, /v8\.day0Subtitle/)
  assert.match(html, /v8\.day0Starter1Title/)
  assert.match(html, /v8\.day0Starter2Title/)
  assert.match(html, /v8\.day0Starter3Title/)
  assert.equal(html.includes('v8-deal-board'), false)
  assert.equal(html.includes('/tmp/empty-data'), false)
})

test('a first load failure shows a retry and never a loading claim', () => {
  const html = renderHome(null, { error: 'HTTP 500' })
  assert.match(html, /loadFailed/)
  assert.match(html, /retry/)
  assert.equal(html.includes('refreshing'), false)
  assert.match(html, /refresh/)
})

test('a refresh failure keeps the last good deal board and marks it stale', async () => {
  const data = await demoSnapshot()
  const html = renderHome(data, { error: 'HTTP 500' })
  assert.match(html, /staleNotice/)
  assert.match(html, /data-testid="v8-deal-board"/)
  assert.equal(html.includes('refreshing'), false)
})

test('a missing opportunity table is not presented as a clean bill of health', async () => {
  const data = await demoSnapshot()
  const dataWithMissingTable = {
    ...data,
    health: {
      ...data.health,
      headline: '未读到商机表，无法判断哪单要出事。',
      opportunityTableRead: false,
      checkedCount: 0,
      flaggedDealCount: 0,
      unknownDealCount: 0,
      attention: [],
      needsVerification: [],
    },
  }
  const html = renderHome(dataWithMissingTable)
  assert.match(html, /risk\.cannotJudge/)
  assert.equal(html.includes('noRisks'), false)
})

test('multiple quotes stay a list without inventing a primary quote', async () => {
  const data = await demoSnapshot()
  const first = data.quotes.quotes[0]
  const second = { ...first, quoteId: 'BJ-2026-1202', project: '第二笔报价' }
  const multi = { ...data, quotes: { ...data.quotes, quotes: [first, second] } }
  const html = render(React.createElement(plugin.components.QuoteSection, {
    t,
    value: multi.quotes,
    effectiveRules: multi.effectiveRules,
    open: true,
    onToggle: () => {},
    selectedQuoteId: null,
    onSelectQuote: () => {},
    onOpenEvidence: () => {},
    onOpenData: () => {},
    onLaunchPrompt: () => {},
    freshness: multi.freshness,
  }))
  assert.match(html, /quoteCount/)
  assert.match(html, /江北机场智慧运维一期/)
  assert.match(html, /第二笔报价/)
  assert.match(html, /BJ-2026-1201/)
  assert.match(html, /BJ-2026-1202/)
})

test('view model keeps risk priority and no-risk wording honest', () => {
  const { healthNoRisksMessageKey, primaryRiskOf, evidenceKindKey, coverageSegments } = plugin.viewModel
  assert.equal(typeof healthNoRisksMessageKey, 'function')
  assert.equal(typeof primaryRiskOf, 'function')
  assert.equal(typeof evidenceKindKey, 'function')
  assert.equal(typeof coverageSegments, 'function')

  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: false, checkedCount: 0, attention: [], needsVerification: [] }), null)
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 0, attention: [], needsVerification: [] }), null)
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [], needsVerification: [{ opportunityId: 'OPP-X' }] }), null)
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [{ opportunityId: 'OPP-X' }], needsVerification: [] }), null)
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [], needsVerification: [] }), 'noRisks')

  const unknown = { id: 'stagnation', state: '待核实', confidence: '缺失' }
  const inferred = { id: 'competitor', state: '已发现', confidence: '推断' }
  const confirmed = { id: 'promiseBubble', state: '已发现', confidence: '已证实' }
  const another = { id: 'decisionChain', state: '已发现', confidence: '推断' }
  assert.equal(primaryRiskOf([unknown, inferred, confirmed, another]), confirmed)
  assert.equal(primaryRiskOf([unknown, inferred, another]), inferred)
  assert.equal(primaryRiskOf([unknown]), null)
  assert.equal(primaryRiskOf([]), null)

  assert.equal(evidenceKindKey({ kind: 'table', verified: true }), 'evidenceKind.table')
  assert.equal(evidenceKindKey({ kind: 'table', verified: false }), 'evidenceKind.tableUnverified')
  assert.equal(evidenceKindKey({ kind: 'document', verified: true }), 'evidenceKind.documentVerified')
  assert.equal(evidenceKindKey({ kind: 'document', verified: false }), 'evidenceKind.documentUnverified')
  assert.equal(evidenceKindKey({ kind: 'snapshot', verified: true }), 'evidenceKind.snapshot')
  assert.equal(evidenceKindKey({ kind: 'snapshot', verified: false }), 'evidenceKind.snapshotUnverified')

  const segments = coverageSegments({
    figures: { targetCents: 4000000000, signedCents: 1150000000, highConfidenceCents: 2000000000 },
  })
  assert.equal(segments.target, 4000000000)
  assert.equal(segments.signed, 1150000000)
  assert.equal(segments.likely, 2000000000)
  assert.equal(segments.gap, 850000000)
  assert.equal(coverageSegments({ figures: { targetCents: null, signedCents: 1, highConfidenceCents: 1 } }), null)
})

test('BUG-275: OverviewSection renders — instead of +¥0 when week change deltaCents is null', async () => {
  const plugin = loadPlugin()
  const data: any = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  data.overview = {
    ...data.overview,
    weekOverWeek: {
      available: true,
      baselineCapturedAt: '2026-12-11',
      changes: [{
        opportunityId: 'OPP-OVERFLOW',
        name: '溢出测试商机',
        field: '金额',
        fieldCode: 'amount',
        fromCents: 100,
        toCents: 200,
        deltaCents: null,
        reason: 'overflow',
      }],
    },
  }
  const html = render(React.createElement(plugin.components.OverviewSection, {
    value: data.overview,
    open: true,
    t,
    onOpenData: () => {},
    onOpenEvidence: () => {},
  }))
  assert.match(html, /溢出测试商机/)
  assert.doesNotMatch(html, /\+¥0(?!\d)/, 'deltaCents=null must never render as +¥0')
  assert.match(html, /class="dbt-row-amount">—<\/span>/)
})


test('missing-opportunities snapshot renders the week-over-week missing reason (fast DOM oracle for the trimmed page-state gate)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-view-state-'))
  try {
    const dataDir = join(root, 'data')
    cpSync(DEMO, dataDir, { recursive: true })
    rmSync(join(dataDir, '销售', '商机表.csv'), { force: true })
    rmSync(join(dataDir, '销售', '商机表.xlsx'), { force: true })
    const data: any = { ok: true, ...(await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })) }
    const html = render(React.createElement(HomeView, {
      t: (key: string) => (key === 'v8.wowMissingPrefix' ? '周环比：' : key),
      data,
      error: null,
      loading: false,
      onRefresh: () => {},
    }))
    assert.ok(html.includes('未读到商机表，无法判断哪单要出事。'))
    assert.ok(html.includes('周环比：未读到 销售/商机表.csv'))
    assert.equal(html.includes('金额和阶段没有变化'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 1B client invariants: safe-integer formatMoney/formatPct, -0 normalization, copiedBrief initial idle, rough quote no fake 5M, and honest L3 concierge preview', async () => {
  const { formatMoney, formatPct } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { parseThresholdInputDisplay } = await import('../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts')
  const { createConnectorOverlayStore } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { createConfigBayView } = await import('../../packages/dsh-deals-butler/src/client/config-bay-view.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')

  // Safe integer guards (no ¥1.0.5)
  assert.equal(formatMoney(100.5), '—')
  assert.equal(formatMoney(Number.MAX_SAFE_INTEGER + 1), '—')
  assert.equal(formatPct(12.5), '—')
  assert.equal(formatMoney(10050), '¥100.50')
  assert.equal(formatPct(1250), '12.50%')

  // -0 normalization
  const parsedNegZero = parseThresholdInputDisplay('-0', { min: -500, max: 5000, unit: 'bps', labelZh: '毛利率', labelEn: 'Margin' })
  assert.equal(Object.is(parsedNegZero, 0), true, 'parseThresholdInputDisplay("-0") must return +0, not -0')

  // copiedBrief initial 'idle' must NOT render studioCopied
  const cs = createConnectorOverlayStore(null)
  const ui = createUiPrimitives(React)
  const ConfigBay = createConfigBayView(React, ui, cs) as React.FC<Record<string, unknown>>
  cs.loadDemoProposal()
  cs.confirmPendingProposal()
  cs.toggleVendorBrief()
  const bayHtml = render(React.createElement(ConfigBay, {
    t: (k: string) => k,
    state: cs.getSnapshot(),
    snapshot: null,
    inline: true,
  }))
  assert.match(bayHtml, /studioCopyJson/)
  assert.equal(bayHtml.includes('>studioCopied<'), false, 'initial copiedBrief="idle" must not render copied state')

  // L3 honest relabeling: no fake 09:40/09:44/09:45/09:46 timestamps
  const csFresh = createConnectorOverlayStore(null)
  assert.equal(csFresh.getSnapshot().lastSyncedAt, '', 'initial lastSyncedAt must not fake 09:44')
  assert.equal(csFresh.getSnapshot().aiMessages[0]?.ts, '', 'welcome message must not fake 09:40')
  csFresh.submitAiPrompt('hello')
  for (const msg of csFresh.getSnapshot().aiMessages) {
    assert.equal(/^09:4[0-9]$/.test(msg.ts), false, `unexpected hardcoded timestamp: ${msg.ts}`)
  }
  csFresh.confirmPendingProposal()
  for (const undo of csFresh.getSnapshot().undoStack) {
    assert.equal(/^09:4[0-9]$/.test(undo.at), false, `unexpected hardcoded undo timestamp: ${undo.at}`)
  }
})

test('Wave 1B: buildRoughQuote returns null when negotiating deal lacks a positive safe amountCents', async () => {
  const { createDealBriefDrawer } = await import('../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  let capturedQuote: unknown = 'not-rendered'
  const ui = createUiPrimitives(React)
  const { DealBriefDrawer } = createDealBriefDrawer(React, ui, {
    QuoteSandboxPanel: (props: Record<string, unknown>) => {
      capturedQuote = props.quote
      return React.createElement('div', { 'data-testid': 'sandbox-probe' }, 'ok')
    },
  })
  const Drawer = DealBriefDrawer as (props: Parameters<typeof DealBriefDrawer>[0]) => React.ReactNode
  const html = render(React.createElement(Drawer, {
    t: (k: string) => k,
    deal: {
      id: 'OPP-NO-AMT',
      sourceId: 'OPP-NO-AMT',
      name: 'No Amount Deal',
      customer: 'Acme',
      stage: 'negotiating',
      archetypeId: 'fixed-delivery',
      hasV2Workflow: false,
      primaryWorkflowId: null,
      amountCents: null,
      quoteAmountCents: null,
      quoteId: null,
      tone: 'neutral',
      missingCondition: '',
      owner: 'owner',
      risks: [],
      evidences: [],
      qualifyChecklist: [],
      milestones: [],
      decisionMakerStatus: 'unknown',
      budgetStatus: 'unknown',
      quoteSummary: null,
    } as never,
    allDeals: [],
    data: { asOf: '2026-12-20', quarter: '2026Q4' },
    initialL2Mode: 'sandbox',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  }))
  assert.equal(capturedQuote, 'not-rendered', 'missing amountCents must not fabricate a fake ¥5,000,000 rough quote')
  assert.equal(html.includes('sandbox-probe'), false)
})

test('Wave 1B: single unconditional useEvidence hook drives sessionId undefined->s1->undefined, resets retry state on evidenceId change, and runInlinePreset passes real historyBaseline', async () => {
  const { createSessionStore, createUseEvidence } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')
  const { createDealBriefDrawer } = await import('../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { evaluateQuoteSandbox, formatBpsBig } = await import('../../packages/dsh-deals-butler/src/engine/quote-core.ts')
  const { historyBaselineFromQuote } = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  const fs = await import('node:fs')
  assert.equal(fs.existsSync('packages/dsh-deals-butler/src/client/evidence-load.ts'), false, 'evidence-load.ts must be deleted')

  // Real stateful hook driver verifying hook-count invariance and retry reset
  const store = createSessionStore()
  store.setSnapshotData({ ok: true, asOf: '2026-12-20', quarter: '2026Q4', ledgerSignature: 'sig-hook' })
  const hookSlots: unknown[] = []
  const refs: Array<{ current: unknown }> = []
  const depTrack: Array<readonly unknown[] | undefined> = []
  const cleanups: Array<(() => void) | undefined> = []
  let queued: Array<{ idx: number; fn: () => void | (() => void) }> = []
  let hookCallsThisRender = 0
  let stateIdx = 0; let refIdx = 0; let effIdx = 0
  const miniReact = {
    createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: { ...(props ?? {}), children } }),
    useState<T>(init: T | (() => T)): [T, (v: T | ((p: T) => T)) => void] {
      hookCallsThisRender += 1
      const i = stateIdx++
      if (!(i in hookSlots)) hookSlots[i] = typeof init === 'function' ? (init as () => T)() : init
      return [hookSlots[i] as T, (v) => { hookSlots[i] = typeof v === 'function' ? (v as (p: T) => T)(hookSlots[i] as T) : v }]
    },
    useRef<T>(init: T): { current: T } {
      hookCallsThisRender += 1
      const i = refIdx++
      if (!refs[i]) refs[i] = { current: init }
      return refs[i] as { current: T }
    },
    useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
      hookCallsThisRender += 1
      const i = effIdx++
      const prev = depTrack[i]
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, k) => !Object.is(d, prev[k]))
      if (changed) {
        depTrack[i] = deps
        queued.push({ idx: i, fn })
      }
    },
    useSyncExternalStore<T>(_sub: () => () => void, getSnap: () => T): T {
      hookCallsThisRender += 1
      return getSnap()
    },
  }
  const calls: Array<{ url: string; forceHint: boolean }> = []
  const fetchFn = async (url: string) => {
    const id = new URL(url, 'http://localhost').searchParams.get('id') ?? ''
    calls.push({ url, forceHint: calls.some((c) => c.url === url) })
    return { ok: true, status: 200, json: async () => ({ ok: true, evidenceId: id, text: `body:${id}` }) }
  }
  const useEvidence = createUseEvidence(miniReact as never, store)
  const counts: number[] = []
  const runRender = (sessionId: string | undefined, evidenceId: string) => {
    hookCallsThisRender = 0; stateIdx = 0; refIdx = 0; effIdx = 0; queued = []
    const res = useEvidence({ sessionId, evidenceId, asOf: '2026-12-20', quarter: '2026Q4', fetchFn })
    counts.push(hookCallsThisRender)
    for (const item of queued) {
      cleanups[item.idx]?.()
      const c = item.fn()
      cleanups[item.idx] = typeof c === 'function' ? c : undefined
    }
    return res
  }
  // Pre-seed evB in session s1 so switching from retried evA to evB must hit cache (0 new fetch)
  await store.loadEvidence('s1', { evidenceId: 'evB', asOf: '2026-12-20', quarter: '2026Q4', fetchFn })
  const callsAfterSeed = calls.length
  assert.equal(callsAfterSeed, 1)

  runRender(undefined, 'evA')
  await new Promise<void>((r) => setImmediate(r))
  const rA = runRender('s1', 'evA')
  await new Promise<void>((r) => setImmediate(r))
  rA.retry()
  runRender('s1', 'evA')
  await new Promise<void>((r) => setImmediate(r))
  const callsAfterRetry = calls.length
  assert.ok(callsAfterRetry >= callsAfterSeed + 3, 'initial anonymous + session + explicit retry must fetch')

  // Switching back to undefined then to cached evB must keep exact same hook count and NOT re-fetch evB
  runRender(undefined, 'evA')
  const rB = runRender('s1', 'evB')
  await new Promise<void>((r) => setImmediate(r))
  assert.equal(rB.kind, 'ready', 'evB must hit cache cleanly after evA retry')
  assert.equal(calls.length, callsAfterRetry, 'retryTick from evA must NOT bust cache for evB')
  assert.equal(new Set(counts).size, 1, `hook call count must stay strictly constant across sessionId switches: ${JSON.stringify(counts)}`)
  for (const c of cleanups) c?.()

  // Direct test: DealBriefDrawer runInlinePreset passes real historyBaseline (not null)
  const snap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const baseDeal = snap.dealBoard.deals.find((d) => d.quoteId && snap.quotes.quotes.some((q) => q.quoteId === d.quoteId))!
  const formalQuote = snap.quotes.quotes.find((q) => q.quoteId === baseDeal.quoteId)!
  const baseline = historyBaselineFromQuote(formalQuote, snap.effectiveRules)
  assert.ok(baseline, 'demo quote must carry a real historyBaseline')
  // Reuse miniReact with reset slots for DealBriefDrawer
  hookSlots.length = 0; refs.length = 0; depTrack.length = 0; cleanups.length = 0
  const uiDrawer = createUiPrimitives(miniReact as never)
  const { DealBriefDrawer } = createDealBriefDrawer(miniReact as never, uiDrawer, { QuoteSandboxPanel: () => null, evidenceStore: store })
  const findButtons = (node: unknown, out: Array<{ props?: Record<string, unknown> }> = []) => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) { for (const x of node) findButtons(x, out); return out }
    const el = node as { type?: unknown; props?: Record<string, unknown> }
    if (el.type === 'button' && typeof el.props?.onClick === 'function') out.push(el)
    return findButtons(el.props?.children, out)
  }
  const renderDrawer = () => {
    stateIdx = 0; refIdx = 0; effIdx = 0; queued = []
    return DealBriefDrawer({
      t: (k: string) => k, deal: baseDeal, allDeals: snap.dealBoard.deals, data: snap,
      qualifyOverrides: {}, onToggleQualify() {}, onSelectDeal() {}, onClose() {}, onOpenEvidence() {},
    })
  }
  const tree1 = renderDrawer()
  const presetBtns = findButtons(tree1).filter((b) => String(b.props?.className ?? '').includes('dbt-chip-btn'))
  assert.ok(presetBtns.length >= 2, 'expected inline preset chip buttons in DealBriefDrawer')
  // Second chip calls runInlinePreset(t('v8.inlineAskBetterTerms'), { advanceRatioBps: 3500, fundingDays: 90 })
  ;(presetBtns[1]!.props!.onClick as () => void)()
  const tree2 = JSON.stringify(renderDrawer())
  const expectedWithBaseline = evaluateQuoteSandbox(formalQuote.inputs, { advanceRatioBps: 3500, fundingDays: 90 }, {
    floorMarginBps: formalQuote.floorMarginBps,
    targetMarginBps: formalQuote.targetMarginBps,
    maxStandardWarrantyYears: formalQuote.quoteRules?.maxStandardWarrantyYears ?? snap.effectiveRules.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: formalQuote.quoteRules?.minAdvanceRatioBps ?? snap.effectiveRules.quote.minAdvanceRatioBps,
    fundingDaysAlert: formalQuote.quoteRules?.fundingDaysAlert ?? snap.effectiveRules.quote.fundingDaysAlert,
  }, baseline, formalQuote.blueprintOverlay)
  assert.match(tree2, new RegExp(formatBpsBig(expectedWithBaseline.sim.costs.grossMarginBps).replace('%', '\\%').replace('.', '\\.')))
  assert.ok(expectedWithBaseline.historyStress?.triggered, 'demo quote baseline should trigger historyStress on 1200->1600pd')
})

test('consolidated locale-and-focus & browser-state regressions: pure SSR, sandbox, handoff prompt, threshold input, and decision brief', async () => {
  const { evaluateQuoteSandbox } = await import('../../packages/dsh-deals-butler/src/engine/quote-core.ts')
  const { buildArchetypeProjection } = await import('../../packages/dsh-deals-butler/src/engine/policy/loader.ts')
  const { buildQuoteDecisionBrief } = await import('../../packages/dsh-deals-butler/src/client/cockpit-seams.ts')
  const { createUiPrimitives, flattenLocale } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { en, zh } = await import('../../packages/dsh-deals-butler/src/client/locales.ts')
  const { createArchetypeHubView, parseThresholdInputDisplay } = await import('../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts')
  const { createConfigHubView } = await import('../../packages/dsh-deals-butler/src/client/config-hub-view.ts')
  const { createConnectorOverlayStore } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { createSessionStore } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')

  const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
  const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
  const tZh = (key: string): string => flatZh[key] ?? key
  const tEn = (key: string): string => flatEn[key] ?? key

  // BUG-058: legal wide-boundary quote renders clean in QuoteSection without dirty banner
  const dir = mkdtempSync(join(tmpdir(), 'deals-hunt-058-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    writeFileSync(join(dir, '报价', '报价单.csv'), [
      '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
      'Q-WIDE,极限表行,甲,工程,10000000,9%,4000000,0,1800,85,1%,1000000,6%,5000,12%,20%,是,200,2026-12-18',
    ].join('\n'), 'utf8')
    const wideSnap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(wideSnap.quotes.invalidQuotes.length, 0)
    assert.equal(wideSnap.quotes.quotes[0]!.inputs.personDaysHundredths, 0)
    const wideHtml = render(React.createElement(plugin.components.QuoteSection, {
      t, value: wideSnap.quotes, effectiveRules: wideSnap.effectiveRules, open: true,
      onToggle: () => {}, selectedQuoteId: null, onSelectQuote: () => {}, onOpenEvidence: () => {},
      onOpenData: () => {}, onLaunchPrompt: () => {}, freshness: wideSnap.freshness,
    }))
    assert.equal(wideHtml.includes('data-testid="sandbox-dirty-banner"'), false)
    assert.equal(/dbt-sandbox-results stale/.test(wideHtml), false)
  } finally { rmSync(dir, { recursive: true, force: true }) }

  // BUG-061: handoff prompt includes advance-ratio change
  const snap = await demoSnapshot()
  const quote0 = snap.quotes.quotes[0]!
  const inputs = { ...quote0.inputs, quoteAmountCents: 1_000_000_000, warrantyYears: 2, fundingDays: 90, advanceRatioBps: 2000, scopeDefined: true }
  const rules = { floorMarginBps: quote0.floorMarginBps, targetMarginBps: quote0.targetMarginBps, maxStandardWarrantyYears: snap.effectiveRules.quote.maxStandardWarrantyYears, minAdvanceRatioBps: snap.effectiveRules.quote.minAdvanceRatioBps, fundingDaysAlert: snap.effectiveRules.quote.fundingDaysAlert }
  const after = evaluateQuoteSandbox(inputs, { advanceRatioBps: 10_000 }, rules, null)
  assert.match(plugin.viewModel.buildQuoteHandoffPrompt({ ...quote0, inputs }, after, snap.freshness), /首付|advance/i)

  // BUG-484 & BUG-482: EN ArchetypeHub leaks no fullwidth colon; ZH zero-active cards show 暂无在跑
  const projection = await buildArchetypeProjection(DEMO)
  const ui = createUiPrimitives(React as never)
  const ArchetypeHub = createArchetypeHubView(React as never, ui) as React.FC<Record<string, unknown>>
  const enHub = render(React.createElement(ArchetypeHub, { t: tEn, projection, dealBoard: snap.dealBoard, canPersistOverrides: true }))
  assert.equal((enHub.match(/：/g) ?? []).length, 0)
  const zhHub = render(React.createElement(ArchetypeHub, { t: tZh, projection, dealBoard: snap.dealBoard, canPersistOverrides: true }))
  for (const id of ['trade-epc', 'recurring-saas', 'time-material', 'composite', 'general-fallback']) {
    const idx = zhHub.indexOf(`data-testid="archetype-card-${id}"`)
    assert.ok(idx >= 0, `archetype card ${id} must render`)
    assert.match(zhHub.slice(idx, idx + 800), /暂无在跑/)
  }

  // BUG-485: lax percent threshold inputs rejected
  const range = { min: 0, max: 10000, unit: 'bps' as const, labelZh: '底线毛利率', labelEn: 'Floor margin' }
  for (const raw of ['1 2', '1,5', '1 . 2', '5%%']) {
    assert.equal(parseThresholdInputDisplay(raw, range), null)
  }

  // BUG-483: decision brief Path C reaches floor
  const brief = buildQuoteDecisionBrief(quote0, snap.effectiveRules)
  assert.ok(brief)
  assert.equal(brief.paths.find((p) => p.id === 'terms')?.reachesFloor, true)
  assert.ok(brief.paths.every((p) => p.reachesFloor))

  // Wave 1B: ConfigHub applyArchetypesUpdate preserves ?asOf and ?quarter on forceRefresh
  const fusionStore = createSessionStore()
  const connectorStore = createConnectorOverlayStore(fusionStore)
  fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', asOf: '2026-12-18', quarter: '2026Q4', archetypes: projection } as never)
  const seenRefreshUrls: string[] = []
  const origForceRefresh = fusionStore.forceRefresh
  fusionStore.forceRefresh = async (_fn, url) => { seenRefreshUrls.push(url) }
  let capturedOnUpdated: ((next: unknown, sig?: string) => void) | undefined
  const ConfigHub = createConfigHubView(React as never, ui, {
    fusionStore,
    connectorStore,
    ConnectorIntakeView: () => null,
    ConfigBayView: () => null,
    LineageCardView: () => null,
    RulesStudioView: (props: Record<string, unknown>) => {
      capturedOnUpdated = props.onArchetypesUpdated as (next: unknown, sig?: string) => void
      return null
    },
  }) as React.FC<Record<string, unknown>>
  connectorStore.setHubTab('rules')
  render(React.createElement(ConfigHub, { t: tZh }))
  assert.ok(capturedOnUpdated)
  capturedOnUpdated(projection, 'sig-new')
  assert.equal(seenRefreshUrls[0], '/deals-butler/snapshot?asOf=2026-12-18&quarter=2026Q4')
  fusionStore.forceRefresh = origForceRefresh
})

test('restored BUG-059, BUG-060, BUG-062, BUG-480 without client-hooks.ts', async () => {
  const { createUiPrimitives, flattenLocale } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { zh } = await import('../../packages/dsh-deals-butler/src/client/locales.ts')
  const { createDealBriefDrawer } = await import('../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts')
  const { createSandboxComponents } = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  const { createCustomizationStudio } = await import('../../packages/dsh-deals-butler/src/client/customization-view.ts')
  const { createCockpitDock } = await import('../../packages/dsh-deals-butler/src/client/cockpit-dock.ts')
  const { createSessionStore } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')
  const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
  const tZh = (key: string): string => flatZh[key] ?? key

  const makeMiniReact = () => {
    const slots: unknown[] = []
    const refs: Array<{ current: unknown }> = []
    const prevDeps: Array<readonly unknown[] | undefined> = []
    const cleanups: Array<(() => void) | undefined> = []
    let queued: Array<{ idx: number; fn: () => void | (() => void) }> = []
    let si = 0; let ri = 0; let ei = 0
    const reactObj = {
      createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => ({
        type,
        props: { ...(props ?? {}), ...(children.length === 1 ? { children: children[0] } : children.length > 1 ? { children } : {}) },
      }),
      useState<T>(init: T | (() => T)): [T, (v: T | ((p: T) => T)) => void] {
        const i = si++
        if (!(i in slots)) slots[i] = typeof init === 'function' ? (init as () => T)() : init
        return [slots[i] as T, (v) => { slots[i] = typeof v === 'function' ? (v as (p: T) => T)(slots[i] as T) : v }]
      },
      useRef<T>(init: T): { current: T } { const i = ri++; if (!refs[i]) refs[i] = { current: init }; return refs[i] as { current: T } },
      useMemo<T>(fn: () => T): T { return fn() },
      useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
        const i = ei++
        const prev = prevDeps[i]
        const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, k) => !Object.is(d, prev[k]))
        if (changed) { prevDeps[i] = deps; queued.push({ idx: i, fn }) }
      },
      useSyncExternalStore<T>(_sub: () => () => void, getSnap: () => T): T { return getSnap() },
    }
    const run = <P,>(comp: (p: P) => unknown, props: P) => {
      si = 0; ri = 0; ei = 0; queued = []
      const tree = comp(props)
      for (const item of queued) {
        cleanups[item.idx]?.()
        const c = item.fn()
        cleanups[item.idx] = typeof c === 'function' ? c : undefined
      }
      return tree
    }
    const findNode = (node: unknown, pred: (el: { type?: unknown; props?: Record<string, unknown> }) => boolean): { type?: unknown; props?: Record<string, unknown> } | null => {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) {
        for (const x of node) { const hit = findNode(x, pred); if (hit) return hit }
        return null
      }
      const el = node as { type?: unknown; props?: Record<string, unknown> }
      if (pred(el)) return el
      return findNode(el.props?.children, pred)
    }
    const findAllNodes = (node: unknown, pred: (el: { type?: unknown; props?: Record<string, unknown> }) => boolean, out: Array<{ type?: unknown; props?: Record<string, unknown> }> = []) => {
      if (!node || typeof node !== 'object') return out
      if (Array.isArray(node)) { for (const x of node) findAllNodes(x, pred, out); return out }
      const el = node as { type?: unknown; props?: Record<string, unknown> }
      if (pred(el)) out.push(el)
      return findAllNodes(el.props?.children, pred, out)
    }
    return { reactObj, run, findNode, findAllNodes, dispose: () => { for (const c of cleanups) c?.() } }
  }

  const snap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })

  // BUG-059: gap-hero alert primary deal exposes all alert evidenceIds in DealBriefDrawer original view
  const alert = snap.crossBrief.priorityAlerts.find((a) => a.id === 'gap-hero-danger')!
  const alertOppId = alert.primaryAction?.kind === 'evidence' ? alert.primaryAction.opportunityId : undefined
  const gapDeal = snap.dealBoard.deals.find((d) => d.id === alertOppId || d.sourceId === alertOppId)!
  assert.ok(alert && gapDeal)
  const mr59 = makeMiniReact()
  const store59 = createSessionStore()
  const { DealBriefDrawer } = createDealBriefDrawer(mr59.reactObj as never, createUiPrimitives(mr59.reactObj as never), {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    evidenceStore: store59,
  })
  const drawerProps59 = { t, deal: gapDeal, allDeals: snap.dealBoard.deals, data: snap, qualifyOverrides: {}, onToggleQualify() {}, onSelectDeal() {}, onClose() {}, onOpenEvidence() {} }
  const d59Open = mr59.run(DealBriefDrawer, drawerProps59)
  const evBtn = mr59.findNode(d59Open, (el) => el.props?.['data-testid'] === 'v8-open-evidence-btn')!
  assert.ok(evBtn)
  ;(evBtn.props!.onClick as () => void)()
  const d59Orig = mr59.run(DealBriefDrawer, drawerProps59)
  const evIds = new Set(mr59.findAllNodes(d59Orig, (el) => typeof el.props?.['data-evidence-id'] === 'string').map((el) => String(el.props!['data-evidence-id'])))
  assert.equal(alert.evidenceIds.filter((id) => !evIds.has(id)).length, 0)
  mr59.dispose()

  // BUG-060: refreshed quote with the same quoteId rebuilds sandbox draft
  const quoteA = snap.quotes.quotes[0]!
  const quoteB = { ...quoteA, inputs: { ...quoteA.inputs, quoteAmountCents: quoteA.inputs.quoteAmountCents + 20_000_000 } }
  const mr60 = makeMiniReact()
  const { QuoteSandboxPanel } = createSandboxComponents(mr60.reactObj as never, createUiPrimitives(mr60.reactObj as never))
  mr60.run(QuoteSandboxPanel, { t, quote: quoteA, effectiveRules: snap.effectiveRules })
  mr60.run(QuoteSandboxPanel, { t, quote: quoteB, effectiveRules: snap.effectiveRules })
  // Re-render once after useEffect updates draft from quoteB (mirrors React post-effect commit).
  const treeB = mr60.run(QuoteSandboxPanel, { t, quote: quoteB, effectiveRules: snap.effectiveRules })
  const wanField = mr60.findNode(treeB, (el) => el.props?.['data-sandbox-field'] === 'quoteWan')!
  assert.equal(wanField.props!.value, String(BigInt(quoteB.inputs.quoteAmountCents) / 1_000_000n))
  mr60.dispose()

  // BUG-062: reverting edited threshold input lets a refreshed rule replace stale text
  const dataA = { ...snap, effectiveRules: { ...snap.effectiveRules, highConfidenceMinBps: 6250 }, rulesOverrides: { ...snap.rulesOverrides, highConfidenceMinBps: 6250 } }
  const dataB = { ...snap, effectiveRules: { ...snap.effectiveRules, highConfidenceMinBps: 7000 }, rulesOverrides: { ...snap.rulesOverrides, highConfidenceMinBps: 7000 } }
  const mr62 = makeMiniReact()
  const { CustomizationStudio } = createCustomizationStudio(mr62.reactObj as never, createUiPrimitives(mr62.reactObj as never))
  const th1 = mr62.findNode(mr62.run(CustomizationStudio, { t, data: dataA as never, initialTab: 'rules' }), (el) => el.props?.id === 'dbt-rule-th')!
  ;(th1.props!.onChange as (e: { target: { value: string } }) => void)({ target: { value: '63' } })
  const th2 = mr62.findNode(mr62.run(CustomizationStudio, { t, data: dataA as never, initialTab: 'rules' }), (el) => el.props?.id === 'dbt-rule-th')!
  ;(th2.props!.onChange as (e: { target: { value: string } }) => void)({ target: { value: '62.5' } })
  mr62.run(CustomizationStudio, { t, data: dataB as never, initialTab: 'rules' })
  // Re-render once after useEffect syncs refreshed dataB rules (mirrors React post-effect commit).
  const th3 = mr62.findNode(mr62.run(CustomizationStudio, { t, data: dataB as never, initialTab: 'rules' }), (el) => el.props?.id === 'dbt-rule-th')!
  assert.equal(th3.props!.value, '70')
  mr62.dispose()

  // BUG-480: business-file peek for OPP-1104 and HT-2026-047#2026-12-15#2 stays scoped to its own anchor
  for (const [sid, anchorId, anchorType, btnLabel, mustInclude, mustExclude] of [
    ['s-1104', 'OPP-1104', 'deal', '客户商机台账', 'OPP-1104', 'OPP-1101'],
    ['s-col', 'HT-2026-047#2026-12-15#2', 'contract', '合同回款排期表', '2026-12-15', '2027-01-15'],
  ] as const) {
    const mr = makeMiniReact()
    const st = createSessionStore()
    st.setSnapshotData({ ...snap, ok: true, shellMode: 'standalone' } as never)
    st.setRightbarSubView('files', sid)
    const dock = createCockpitDock(mr.reactObj as never, createUiPrimitives(mr.reactObj as never), st, {
      QuoteSandboxPanel: () => null, OriginalContent: () => null, PANEL_ID: 'deals', SNAPSHOT_URL: '/deals-butler/snapshot',
    })
    const regs: Array<{ opts: Record<string, unknown>; comp: (p: Record<string, unknown>) => unknown }> = []
    dock.registerCompanionTabs({
      effect: (fn: () => unknown) => { fn() },
      get: () => undefined,
      inject: () => ({ dispose() {} }),
      slots: { inject: (_n: string, fn: () => unknown) => { fn() }, register: (opts: Record<string, unknown>, comp?: unknown) => { regs.push({ opts, comp: comp as (p: Record<string, unknown>) => unknown }); return () => {} } },
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
      sidebarRight: { mounted: { getSnapshot: () => true }, isExpanded: () => false, toggleExpanded() {}, openTab() {}, openContent() {} },
    }, 'dealsButler', tZh)
    const dossier = regs.find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')!
    const props = {
      sessionId: sid,
      t: tZh,
      useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ byId: { [sid]: { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId, anchorType } } } } }),
    }
    const textOf = (n: unknown): string => {
      if (typeof n === 'string' || typeof n === 'number') return String(n)
      if (Array.isArray(n)) return n.map(textOf).join('')
      if (n && typeof n === 'object' && 'props' in n) return textOf((n as { props?: { children?: unknown } }).props?.children)
      return ''
    }
    const initial = mr.run(dossier.comp, props)
    const fBtn = mr.findAllNodes(initial, (el) => el.type === 'button').find((b) => textOf(b).includes(btnLabel))!
    assert.ok(fBtn, `expected file button ${btnLabel}`)
    ;(fBtn.props!.onClick as () => void)()
    const peek = mr.findNode(mr.run(dossier.comp, props), (el) => el.props?.['data-testid'] === 'dossier-file-peek')!
    assert.ok(peek)
    const peekText = textOf(peek)
    assert.ok(peekText.includes(mustInclude), `${anchorId} peek missing ${mustInclude}`)
    assert.equal(peekText.includes(mustExclude), false, `${anchorId} peek leaked ${mustExclude}`)
    mr.dispose()
  }
})
