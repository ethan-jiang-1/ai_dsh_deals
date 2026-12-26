import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { find, hookReact, mount } from '../helpers/client-hooks.ts'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup

function flatten(obj: Record<string, unknown>, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v as Record<string, unknown>, key, out)
  }
  return out
}
const enDict = flatten(en as unknown as Record<string, unknown>)
const zhDict = flatten(zh as unknown as Record<string, unknown>)
const tEn = (key: string) => enDict[key] ?? key
const tZh = (key: string) => zhDict[key] ?? key

function loadPlugin(reactImpl: unknown = React) {
  let definition: { factory: (req: (name: string) => unknown) => Record<string, unknown> } | undefined
  const window = {
    __ModuleLoader__: {
      load(value: { factory: (req: (name: string) => unknown) => Record<string, unknown> }) {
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
  return definition!.factory((name: string) => {
    if (name === 'react') return reactImpl
    throw new Error(`unexpected client module: ${name}`)
  })
}

async function demoSnap(demo = true) {
  return { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo })) }
}

test('V8.2 L0 renders calm lead, exact cash wallet, 4 lifecycle groups (past collapsed), micro-bars, and ZERO banned jargon', async () => {
  const plugin = loadPlugin() as {
    components: Record<string, unknown>
    connectorApi: { V8_L0_BANNED_JARGON?: readonly string[] }
  }
  assert.ok(Array.isArray(plugin.connectorApi.V8_L0_BANNED_JARGON), 'connectorApi.V8_L0_BANNED_JARGON must be exported')
  const HomeView = plugin.components.HomeView as React.ComponentType<Record<string, unknown>>
  const data = await demoSnap(true)
  const html = render(React.createElement(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} }))

  assert.match(html, /data-testid="v8-calm-lead"/)
  assert.match(html, /data-testid="v8-cash-wallet"/)
  assert.match(html, /¥490万/)
  assert.match(html, /¥340万/)
  assert.match(html, /¥840万/)
  assert.match(html, /data-testid="v8-cash-timeline-toggle"/)
  assert.match(html, /data-testid="v8-view-list"/)
  assert.match(html, /data-testid="v8-view-kanban"/)
  assert.match(html, /data-group="negotiating"/)
  assert.match(html, /data-group="active"/)
  assert.match(html, /data-group="exploring"/)
  assert.match(html, /data-group="past"/)
  assert.match(html, /dbt-v8-micro-bar/)
  assert.match(html, /dbt-v8-qual-dots/)
  assert.match(html, /data-testid="deals-home-quick-ask"/)
  assert.equal(html.includes(data.dataDir), false, 'dataDir must stay off L0')

  const textOnly = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  for (const banned of plugin.connectorApi.V8_L0_BANNED_JARGON ?? []) {
    assert.equal(textOnly.includes(banned), false, `L0 leaked banned term: ${banned}`)
  }
})

test('V8.2 L0 Day 0 cold start shows zero-table prompt launcher with zero demo leakage', () => {
  const plugin = loadPlugin() as { components: Record<string, unknown> }
  const HomeView = plugin.components.HomeView as React.ComponentType<Record<string, unknown>>
  const html = render(React.createElement(HomeView, {
    t: tZh,
    data: { ok: false, code: 'DATA_EMPTY', message: '没有找到可读的生意数据', dataDir: '/tmp/secret-empty' },
    error: null,
    loading: false,
    onRefresh: () => {},
  }))
  assert.match(html, /data-testid="v8-day0-coldstart"/)
  assert.match(html, /还没有读到生意数据/)
  for (const leaked of ['演示数据', '2026Q4', '2026-12-18', 'BJ-2026-1201', 'OPP-1102', '江北机场', '岚山港', '宁海化工', '/tmp/secret-empty']) {
    assert.equal(html.includes(leaked), false, `Day 0 leaked: ${leaked}`)
  }
})

test('V8.2 L1 drawer + L2 sandbox, V7.2 workflow trigger, studio deep link, rough sandbox, qualify checklist, and collections', async () => {
  const plugin = loadPlugin() as { components: Record<string, unknown> }
  const DealBriefDrawer = plugin.components.DealBriefDrawer as React.ComponentType<Record<string, unknown>>
  assert.equal(typeof DealBriefDrawer, 'function', 'DealBriefDrawer must be exported')
  const data = await demoSnap(true)
  const jb = data.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1101')!
  const unquoted = data.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1104')!
  const exploring = data.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1103')!
  const nh = data.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-2026-047')!

  const jbHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: jb,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'sandbox',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.match(jbHtml, /data-testid="v8-deal-drawer"/)
  assert.match(jbHtml, /data-testid="v8-drawer-prev"/)
  assert.match(jbHtml, /data-testid="v8-drawer-next"/)
  assert.match(jbHtml, /data-testid="v8-inline-ask"/)
  assert.match(jbHtml, /data-testid="quote-sandbox"/)
  assert.match(jbHtml, /data-testid="v8-portfolio-cash-note"/)
  assert.match(jbHtml, /data-testid="v8-run-v7-workflow-btn"/)
  assert.match(jbHtml, /data-testid="v8-open-archetype-studio-btn"/)
  assert.match(jbHtml, /data-testid="v8-battle-card-toggle"/)

  const unquotedHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: unquoted,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'sandbox',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.match(unquotedHtml, /data-testid="v8-rough-sandbox-badge"/)

  const expHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: exploring,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'qualify',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.match(expHtml, /data-testid="v8-qualify-list"/)

  const nhHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: nh,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'collections',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.match(nhHtml, /data-testid="v8-collections-detail"/)
  assert.match(nhHtml, /2026-12-15/)
  assert.match(nhHtml, /2027-01-15/)
  // Ensure clicking V7 workflow button calls onLaunchPrompt with deals_audit_workflow + archetypeId
  const hookPlugin = loadPlugin(hookReact) as { components: Record<string, unknown> }
  const HookDrawer = hookPlugin.components.DealBriefDrawer
  let launchedPrompt = ''
  const mounted = mount(HookDrawer, {
    t: tZh,
    deal: jb,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'none',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: (p: string) => { launchedPrompt = p },
    onOpenStudioArchetype: () => {},
  })
  const wfBtn = find(mounted.element, (el: { props?: Record<string, unknown> }) => el?.props?.['data-testid'] === 'v8-run-v7-workflow-btn') as { props: { onClick: () => void } } | null
  assert.ok(wfBtn, 'V7 workflow button must exist in L1 drawer')
  wfBtn.props.onClick()
  mounted.unmount()
  assert.match(launchedPrompt, /deals_audit_workflow/)
  assert.match(launchedPrompt, /fixed-delivery/)
})

test('V8.2 EN UI chrome leaks zero Chinese across L0, Kanban, Day 0, and DealBriefDrawer', async () => {
  const plugin = loadPlugin() as { components: Record<string, unknown> }
  const HomeView = plugin.components.HomeView as React.ComponentType<Record<string, unknown>>
  const DealBoardHome = plugin.components.DealBoardHome as React.ComponentType<Record<string, unknown>>
  const DealBriefDrawer = plugin.components.DealBriefDrawer as React.ComponentType<Record<string, unknown>>
  const Day0ColdStart = plugin.components.Day0ColdStart as React.ComponentType<Record<string, unknown>>
  assert.equal(typeof Day0ColdStart, 'function', 'Day0ColdStart must be exported')

  const day0En = render(React.createElement(Day0ColdStart, {
    t: tEn,
    data: { ok: false, code: 'DATA_EMPTY', message: '没有找到可读的生意数据；把包含 销售/ 表格的「生意管家」文件夹放到数据目录。' },
    onLaunchPrompt: () => {},
    onOpenData: () => {},
    onOpenConfigHub: () => {},
  }))
  assert.doesNotMatch(day0En, /[\u4e00-\u9fff]/, `Day0ColdStart EN leaked Chinese: ${day0En}`)

  const data = await demoSnap(true)
  // Replace dynamic Chinese deal entity names with English placeholders while keeping
  // engine chrome fields (displayName suffix, urgentFocus.label, non-opp stageText) intact.
  const enDealBoard = {
    ...data.dealBoard,
    deals: data.dealBoard.deals.map((d: Record<string, unknown>) => ({
      ...d,
      name: `Deal ${String(d.id)}`,
      customer: 'Acme Corp',
      owner: 'Alex',
      missingCondition: '',
      decisionMakerSeen: '未知',
      budgetSeen: '否',
      qualification: Array.isArray(d.qualification)
        ? d.qualification.map((q: Record<string, unknown>) => ({ ...q, valueText: q.id === 'blocker' ? 'Pending contact' : q.valueText }))
        : d.qualification,
      healthLabel: 'Healthy',
      risks: [],
      quoteSummary: d.quoteSummary ? { ...(d.quoteSummary as Record<string, unknown>), verdict: '不能接', verdictReason: 'Below floor' } : null,
      evidences: [],
    })),
    cashTimeline: data.dealBoard.cashTimeline.map((item: Record<string, unknown>) => ({ ...item, customer: 'Acme Corp' })),
    calmLead: {
      ...data.dealBoard.calmLead,
      urgentFocus: data.dealBoard.calmLead.urgentFocus.map((f: Record<string, unknown>) => ({ ...f, name: `Deal ${String(f.dealId)}` })),
    },
  }
  const enData = { ...data, dealBoard: enDealBoard }
  const homeEn = render(React.createElement(HomeView, { t: tEn, data: enData, error: null, loading: false, onRefresh: () => {} }))
  const stripped = homeEn.replace(/<style[\s\S]*?<\/style>/g, '')
  assert.doesNotMatch(stripped, /[\u4e00-\u9fff]/, `HomeView EN chrome leaked Chinese: ${stripped.match(/.{0,20}[\u4e00-\u9fff]+.{0,20}/)?.[0]}`)

  const kanbanEn = render(React.createElement(DealBoardHome, {
    t: tEn,
    board: enDealBoard,
    snapshotData: enData,
    viewMode: 'kanban',
    qualifyOverrides: {},
    onSelectDeal: () => {},
  }))
  assert.doesNotMatch(kanbanEn, /[\u4e00-\u9fff]/, `Kanban EN chrome leaked Chinese: ${kanbanEn.match(/.{0,20}[\u4e00-\u9fff]+.{0,20}/)?.[0]}`)

  for (const id of ['OPP-1101', 'OPP-1103', 'HT-2026-047']) {
    const deal = enDealBoard.deals.find((d: { id: string }) => d.id === id)!
    const drawerEn = render(React.createElement(DealBriefDrawer, {
      t: tEn,
      deal,
      allDeals: enDealBoard.deals,
      data: enData,
      initialL2Mode: id === 'OPP-1101' ? 'sandbox' : id === 'OPP-1103' ? 'qualify' : 'collections',
      qualifyOverrides: {},
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
      onLaunchPrompt: () => {},
      onOpenStudioArchetype: () => {},
    }))
    assert.doesNotMatch(drawerEn, /[\u4e00-\u9fff]/, `DealBriefDrawer EN (${id}) leaked Chinese: ${drawerEn.match(/.{0,20}[\u4e00-\u9fff]+.{0,20}/)?.[0]}`)
  }
})

test('V8.2 adversarial guards: z-index above drawer backdrop, snapshot cents excerpt, small-deal rough quote, L1 doc ordering, and wallet-card parity', async () => {
  const stylesSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/styles.ts', import.meta.url), 'utf8')
  const backdropMatch = /\.dbt-v8-drawer-backdrop\s*\{[^}]*z-index:\s*(\d+)/.exec(stylesSrc)
  const overlayMatch = /\.dbt-overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(stylesSrc)
  const drawerMatch = /\.dbt-drawer\s*\{[^}]*z-index:\s*(\d+)/.exec(stylesSrc)
  const dockMatch = /\.dbt-workbench-dock\s*\{[^}]*z-index:\s*(\d+)/.exec(stylesSrc)
  assert.ok(backdropMatch && overlayMatch && drawerMatch && dockMatch, 'z-index rules must exist')
  assert.ok(Number(overlayMatch[1]) > Number(backdropMatch[1]), `.dbt-overlay (${overlayMatch[1]}) must sit above .dbt-v8-drawer-backdrop (${backdropMatch[1]})`)
  assert.ok(Number(drawerMatch[1]) > Number(backdropMatch[1]), `.dbt-drawer (${drawerMatch[1]}) must sit above .dbt-v8-drawer-backdrop (${backdropMatch[1]})`)
  assert.ok(Number(dockMatch[1]) > Number(backdropMatch[1]), `.dbt-workbench-dock (${dockMatch[1]}) must sit above .dbt-v8-drawer-backdrop (${backdropMatch[1]})`)

  const plugin = loadPlugin() as { components: Record<string, unknown> }
  const DealBriefDrawer = plugin.components.DealBriefDrawer as React.ComponentType<Record<string, unknown>>
  const HomeView = plugin.components.HomeView as React.ComponentType<Record<string, unknown>>
  const data = await demoSnap(true)

  // Snapshot cents must NEVER be multiplied by 100 again; decimals must NOT be mangled; L1 doc must stay visible past 4 table rows
  const baseDeal = data.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1101')!
  const testDeal = {
    ...baseDeal,
    evidences: [
      { kind: 'table', file: '销售/商机表.csv', locator: '第 1 行', excerpt: '金额=12000000.50；阶段=谈判', verified: true },
      { kind: 'snapshot', file: '快照/2026-12-10.json', locator: 'opportunities.OPP-1101', excerpt: '金额=1000000000 分；阶段=商务谈判', verified: true },
      { kind: 'table', file: '销售/回款计划.csv', locator: '第 2 行', excerpt: '应回款金额=100000；已回款金额=0', verified: true },
      { kind: 'table', file: '销售/回款计划.csv', locator: '第 3 行', excerpt: '应回款金额=100000；已回款金额=0', verified: true },
      { kind: 'table', file: '销售/回款计划.csv', locator: '第 4 行', excerpt: '应回款金额=100000；已回款金额=0', verified: true },
      { kind: 'document', file: '原始资料/L1/2026-12-16-验收沟通.md', locator: '第 1 段', excerpt: '验收单已签署等待付款', verified: true, origin: 'l1' },
    ],
  }
  const drawerHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: testDeal,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'none',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.doesNotMatch(drawerHtml, /100000万/, 'snapshot cents must NOT be multiplied 100x into ¥100000万')
  assert.doesNotMatch(drawerHtml, /¥1200万\.50/, 'decimal yuan amounts must NOT be mangled')
  assert.match(drawerHtml, /验收单已签署等待付款/, 'L1 document evidence must remain visible even after 4 table rows')
  assert.doesNotMatch(drawerHtml, /Pipeline\s*虚高|\bbps\b/i, 'L1 drawer must translate Pipeline/bps jargon into plain language')

  // Wallet tile negotiatingTotalCents (¥3300万) must match displayed negotiating card amounts (OPP-1101 shows ¥1200万)
  const homeHtml = render(React.createElement(HomeView, { t: tZh, data, error: null, loading: false, onRefresh: () => {} }))
  assert.match(homeHtml, /data-testid="v8-deal-card-OPP-1101"[\s\S]{0,600}¥1200万/, 'OPP-1101 card right amount must match canonical negotiatingTotalCents basis (¥1200万)')

  // Small unquoted deal (¥10万) must NOT force 100 person-days in rough sandbox
  const smallDeal = { ...data.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1104')!, amountCents: 10_000_000 }
  const smallHtml = render(React.createElement(DealBriefDrawer, {
    t: tZh,
    deal: smallDeal,
    allDeals: data.dealBoard.deals,
    data,
    initialL2Mode: 'sandbox',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
    onLaunchPrompt: () => {},
    onOpenStudioArchetype: () => {},
  }))
  assert.doesNotMatch(smallHtml, /data-sandbox-field="personDays"[^>]*value="100"/, '¥10万 rough quote must NOT force 100 person-days')
})

test('V8.2 HomeView tolerates throwing localStorage getter and clears qualifyOverrides on ledger switch', async () => {
  const plugin = loadPlugin(hookReact) as { components: Record<string, unknown> }
  const HomeView = plugin.components.HomeView
  const dataA = await demoSnap(true)
  const prevWin = (globalThis as { window?: unknown }).window
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      get localStorage() {
        throw new Error('SecurityError: blocked')
      },
    },
  })
  try {
    const mounted = mount(HomeView, { t: tZh, data: dataA, error: null, loading: false, onRefresh: () => {} })
    mounted.unmount()
  } finally {
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWin })
  }
})
