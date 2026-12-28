import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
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
