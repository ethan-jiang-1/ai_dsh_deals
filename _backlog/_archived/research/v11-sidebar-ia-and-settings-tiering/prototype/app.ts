// V11 Interactive UX Prototype — Scheme A Deep Refinement + Minke Brand/Logo Wall + B/C/V10 Comparison.
import { V11_DATA } from './generated-data.ts'
import { MINKE_LOGOS, renderMinkeLogoSvg, type BrandLabelId, type LogoId } from './logos.ts'
import { evaluateQuoteVerdictOnly, formatBpsBig, formatCentsBig, parsePercentInputToBps } from './quote-core.ts'

type SchemeId = 'A' | 'B' | 'C' | 'V10'
type ScenarioId = 'local' | 'hybrid-alert' | 'cold-empty'
type PageId = 'home' | 'ledger' | 'rules' | 'integrations' | 'settings-c' | 'v10-hub' | 'session' | 'brand-wall'
type NamingPackId = 'ledger-advanced' | 'mydata-system'
type RulesViewId = 'flow' | 'policy'
type IntegPerspective = 'connect' | 'it'
type ItSubTab = 'connections' | 'mapping' | 'conflicts' | 'firewall'
type SchemeCLeaf = 'rules' | 'office' | 'wizard' | 'mapping' | 'conflicts' | 'firewall'
type V10Tab = 'sources' | 'rules' | 'advanced'
type DocFilter = 'all' | '纪要' | '邮件' | '电话' | '文档'

interface DeepLinkOrigin {
  readonly label: string
  readonly targetPage: PageId
}

interface State {
  scheme: SchemeId
  scenario: ScenarioId
  logo: LogoId
  brandLabel: BrandLabelId
  namingPack: NamingPackId
  rail: boolean
  dark: boolean
  page: PageId
  sessionTitle: string
  docFilter: DocFilter
  rulesView: RulesViewId
  activeStepIdx: number
  archetypeId: string
  floorPct: string
  targetPct: string
  savedCustomArchIds: Record<string, boolean>
  clauseToggles: Record<string, boolean>
  rulesSavedToast: boolean
  integPerspective: IntegPerspective
  itSubTab: ItSubTab
  cLeaf: SchemeCLeaf
  v10Tab: V10Tab
  offlineCache: boolean
  officeExpanded: boolean
  vendorBriefOpen: boolean
  vendorBriefCopied: boolean
  quarantineResolved: boolean
  refreshState: 'idle' | 'done'
  wizardProbed: boolean
  wizardCommitted: boolean
  deepLinkOrigin: DeepLinkOrigin | null
  systemSettingsOpen: boolean
}

const OFFICE_APPS = [
  { id: 'tencent-docs', glyph: '文', color: '#2563eb', name: '腾讯文档', desc: '只读查看共享表格、会议纪要与跟进清单。' },
  { id: 'wecom', glyph: '企', color: '#16a34a', name: '企业微信', desc: '只读查看授权的工作文档与跟进摘要。' },
  { id: 'feishu', glyph: '飞', color: '#0284c7', name: '飞书', desc: '只读查看多维表格、文档与审批摘要。' },
  { id: 'dingtalk', glyph: '钉', color: '#3b82f6', name: '钉钉', desc: '只读查看日志、表格与跟进记录。' },
  { id: 'tencent-meeting', glyph: '会', color: '#6366f1', name: '腾讯会议', desc: '只读查看会议纪要与待办事项。' },
] as const

const SESSIONS = [
  { title: '江北机场报价能不能接？', time: '21小时', changed: true },
  { title: '江北机场报价可行性评估', time: '22小时', changed: false },
  { title: '江北机场 (BJ-2026-011) 审单', time: '1天', changed: true },
] as const

const FLOW_STEPS = [
  {
    num: 'STEP 1 · 摸底',
    title: '补齐缺失材料',
    brief: '缺成本明细或返点函先标待核实',
    evidence: '报价单、成本明细表、客户邮件或会议纪要',
    check: '核验金额/人天/质保期是否齐全，绝不拿默认值冒充事实',
    missing: '缺项单独列出「待核实」与需要谁补，不阻断已有算账',
  },
  {
    num: 'STEP 2 · 查证',
    title: '核对底表与原文',
    brief: '原文摘录过检才标已发现',
    evidence: '商机表、合同表、回款计划与近期纪要原文',
    check: '逐条回查客户历史履约、竞品信号与关键人变动原文',
    missing: '没有原文摘录的口头传闻一律只标「待核实」',
  },
  {
    num: 'STEP 3 · 算账',
    title: '毛利与垫资压测',
    brief: '整数分/基点精确算账，零心算',
    evidence: '报价输入参数 + 公司生效红线与费用调整项',
    check: '用纯 BigInt 引擎算清税后毛利率、垫资天数与质保成本',
    missing: '未锁定返点或无历史对照时显式标注保守口径',
  },
  {
    num: 'STEP 4 · 拍板',
    title: '给出谈判底线',
    brief: '输出可接 / 有条件接 / 不能接',
    evidence: '综合毛利红线、垫资上限与必卡条款列表',
    check: '直接反算出达标底线价、首付比例要求与内部谈判要点',
    missing: '严守只读边界：不生成对外正式报价单，不自动外发',
  },
] as const

const CLAUSE_ITEMS = [
  { id: 'rebate', label: '口头承诺返点未书面确认前，不计入保底毛利', level: '必卡' },
  { id: 'advance', label: '首付款比例须覆盖前期采购/启动成本', level: '必卡' },
  { id: 'warranty', label: '免费维保超过标准期须按年折算成本计入报价', level: '必卡' },
  { id: 'scope', label: '交付边界与验收口径须书面附于合同附件', level: '建议' },
] as const

const VENDOR_BRIEF_TEXT = `【Minke 生意管家 · 发给 IT / 软件商的一页只读接入需求】
1. 仅需只读查询权限（GET / MCP read-only tools），严禁开放任何写回、删除、审批或外发接口。
2. 建议开放 3 张核心只读视图：商机明细、合同与回款计划、报价成本台账（金额字段请明确单位：元或万元）。
3. 认证方式优先支持 OAuth 2.1 PKCE 或只读 API Token（由宿主原生凭据槽保管，不落明文配置）。
4. 过渡方案：暂不接系统时，每周五由财务导出标准表格放入本机「生意管家」文件夹即可完成全部审单。`

const ICONS: Record<string, string> = {
  home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 10v10"/></svg>',
  ledger: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8"/><path d="M8 11h6"/></svg>',
  rules: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  plug: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>',
  gear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  lock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  refresh: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
  folder: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  sidebar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
}

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function fmtWan(cents: number | null): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '待核实'
  const val = BigInt(Math.round(cents))
  const neg = val < 0n
  const abs = neg ? -val : val
  const wanInt = abs / 1_000_000n
  const wanDec = (abs % 1_000_000n) / 10_000n
  return `${neg ? '-' : ''}¥${wanInt}.${String(wanDec).padStart(2, '0')} 万`
}

export function mountV11Prototype(root: HTMLElement | null): void {
  if (!root) return

  const fullFileCount = V11_DATA.fileCounts.tables + V11_DATA.fileCounts.docs + V11_DATA.fileCounts.snapshots + V11_DATA.fileCounts.rules
  const state: State = {
    scheme: 'A',
    scenario: 'local',
    logo: 'L1',
    brandLabel: 'minke-zh',
    namingPack: 'ledger-advanced',
    rail: false,
    dark: true,
    page: 'ledger',
    sessionTitle: SESSIONS[0].title,
    docFilter: 'all',
    rulesView: 'policy',
    activeStepIdx: 0,
    archetypeId: V11_DATA.archetypes[0]?.id ?? 'fixed-delivery',
    floorPct: String(V11_DATA.primaryQuote.floorMarginBps / 100),
    targetPct: String(V11_DATA.primaryQuote.targetMarginBps / 100),
    savedCustomArchIds: {},
    clauseToggles: { rebate: true, advance: true, warranty: true, scope: false },
    rulesSavedToast: false,
    integPerspective: 'connect',
    itSubTab: 'connections',
    cLeaf: 'rules',
    v10Tab: 'sources',
    offlineCache: false,
    officeExpanded: false,
    vendorBriefOpen: false,
    vendorBriefCopied: false,
    quarantineResolved: false,
    refreshState: 'idle',
    wizardProbed: false,
    wizardCommitted: false,
    deepLinkOrigin: null,
    systemSettingsOpen: false,
  }

  function hasCloudAlert(): boolean {
    return state.scenario === 'hybrid-alert' && !state.quarantineResolved
  }

  function currentFileCount(): number {
    return state.scenario === 'cold-empty' ? 0 : fullFileCount
  }

  function labels(): { ledger: string; integrations: string; brandMain: string; brandSub: string } {
    const ledger = state.namingPack === 'ledger-advanced' ? '资料账本' : '我的资料'
    const integrations = state.namingPack === 'ledger-advanced'
      ? (state.scheme === 'B' ? '系统接入与高级' : '接入与高级')
      : '系统接入'
    const brandMain = state.brandLabel === 'minke-zh'
      ? 'Minke 生意管家'
      : state.brandLabel === 'minke-only'
        ? 'Minke'
        : '生意管家'
    const brandSub = state.brandLabel === 'minke-only' ? '生意管家 · 只读参谋' : ''
    return { ledger, integrations, brandMain, brandSub }
  }

  function switchScheme(next: SchemeId): void {
    state.scheme = next
    state.deepLinkOrigin = null
    if (state.page === 'brand-wall') { render(); return }
    if (next === 'V10') {
      state.page = 'v10-hub'
      state.v10Tab = 'sources'
    } else if (next === 'C') {
      if (state.page === 'v10-hub' || state.page === 'rules' || state.page === 'integrations') state.page = 'settings-c'
    } else {
      if (state.page === 'v10-hub') state.page = 'ledger'
      else if (state.page === 'settings-c') state.page = state.cLeaf === 'rules' ? 'rules' : 'integrations'
    }
    render()
  }

  function openDeepLinkToRules(originLabel: string, archId?: string): void {
    state.deepLinkOrigin = { label: originLabel, targetPage: 'home' }
    if (archId) state.archetypeId = archId
    if (state.scheme === 'V10') { state.page = 'v10-hub'; state.v10Tab = 'rules' }
    else if (state.scheme === 'C') { state.page = 'settings-c'; state.cLeaf = 'rules' }
    else state.page = 'rules'
    render()
  }

  function openIntegrations(perspective: IntegPerspective = 'connect', fromLedger = false): void {
    state.deepLinkOrigin = fromLedger ? { label: labels().ledger, targetPage: 'ledger' } : null
    if (state.scheme === 'V10') { state.page = 'v10-hub'; state.v10Tab = 'advanced'; state.integPerspective = perspective }
    else if (state.scheme === 'C') { state.page = 'settings-c'; state.cLeaf = perspective === 'it' ? 'mapping' : 'wizard' }
    else { state.page = 'integrations'; state.integPerspective = perspective }
    render()
  }

  function computeQuotePreview(): { verdict: string; tone: string; marginPct: string; grossCents: string } {
    const fl = parsePercentInputToBps(state.floorPct)
    const tg = parsePercentInputToBps(state.targetPct)
    const floorBps = fl.ok ? fl.value : V11_DATA.primaryQuote.floorMarginBps
    const targetBps = tg.ok ? tg.value : V11_DATA.primaryQuote.targetMarginBps
    const q = V11_DATA.primaryQuote
    const res = evaluateQuoteVerdictOnly(q.inputs as never, {
      floorMarginBps: floorBps,
      targetMarginBps: targetBps,
      maxStandardWarrantyYears: 1,
      minAdvanceRatioBps: 3000,
      fundingDaysAlert: 90,
    })
    const marginVal = res.costs.grossMarginBps !== null ? formatBpsBig(res.costs.grossMarginBps) : '待核实'
    const grossVal = formatCentsBig(res.costs.grossProfitCents)
    const tone = res.verdict === '能接' ? 'is-ok' : res.verdict === '有条件接' ? 'is-warn' : 'is-danger'
    return { verdict: res.verdict ?? '待核实', tone, marginPct: marginVal, grossCents: grossVal }
  }

  function renderSidebar(): string {
    const alert = hasCloudAlert()
    const count = currentFileCount()
    const railCls = state.rail ? ' is-rail' : ''
    const hideTxt = state.rail ? ' style="display:none"' : ''
    const lb = labels()

    const ledgerTrailing = alert
      ? `<span class="sb-status-dot is-warn" aria-hidden="true"></span><span class="sr-only">账本需核对</span>`
      : (count > 0 ? `<span class="tabular sb-trailing-count">${count}</span>` : '')

    type NavItem = { id: PageId; icon: string; label: string; trailing?: string; testId: string }
    let navItems: NavItem[] = []

    if (state.scheme === 'A') {
      navItems = [
        { id: 'home', icon: ICONS.home, label: '眼前生意', testId: 'nav-home' },
        { id: 'ledger', icon: ICONS.ledger, label: lb.ledger, trailing: ledgerTrailing, testId: 'nav-ledger' },
        { id: 'rules', icon: ICONS.rules, label: '生意规矩', testId: 'nav-rules' },
        {
          id: 'integrations',
          icon: ICONS.plug,
          label: lb.integrations,
          trailing: alert ? `<span class="sb-status-dot is-danger" aria-hidden="true"></span><span class="sr-only">连接待处理</span>` : '',
          testId: 'nav-integrations',
        },
      ]
    } else if (state.scheme === 'B') {
      navItems = [
        { id: 'home', icon: ICONS.home, label: '眼前生意', testId: 'nav-home' },
        { id: 'ledger', icon: ICONS.ledger, label: lb.ledger, trailing: ledgerTrailing, testId: 'nav-ledger' },
        { id: 'rules', icon: ICONS.rules, label: '生意规矩', testId: 'nav-rules' },
      ]
    } else if (state.scheme === 'C') {
      navItems = [
        { id: 'home', icon: ICONS.home, label: '眼前生意', testId: 'nav-home' },
        { id: 'ledger', icon: ICONS.ledger, label: lb.ledger, trailing: ledgerTrailing, testId: 'nav-ledger' },
        {
          id: 'settings-c',
          icon: ICONS.gear,
          label: '管家设置',
          trailing: alert ? `<span class="sb-status-dot is-danger" aria-hidden="true"></span><span class="sr-only">连接待处理</span>` : '',
          testId: 'nav-settings-c',
        },
      ]
    } else {
      navItems = [
        { id: 'home', icon: ICONS.home, label: '眼前生意', testId: 'nav-home' },
        {
          id: 'v10-hub',
          icon: ICONS.rules,
          label: '管家设置',
          trailing: alert ? `<span class="sb-status-dot is-danger" aria-hidden="true"></span><span class="sr-only">连接待处理</span>` : '',
          testId: 'nav-v10-hub',
        },
      ]
    }

    const navHtml = navItems.map((item) => {
      const active = state.page === item.id
      return `<button type="button" class="sb-nav-row${active ? ' is-active' : ''}" data-action="nav" data-page="${item.id}" data-testid="${item.testId}" title="${esc(item.label)}" aria-current="${active ? 'page' : 'false'}">
        <span class="sb-nav-glyph" aria-hidden="true">${item.icon}</span>
        <span class="sb-nav-title sb-hide-mobile"${hideTxt}>${esc(item.label)}</span>
        ${item.trailing ? `<span class="sb-nav-trailing">${item.trailing}</span>` : ''}
      </button>`
    }).join('')

    const sessionsHtml = SESSIONS.map((s) => {
      const active = state.page === 'session' && state.sessionTitle === s.title
      return `<button type="button" class="sb-session${active ? ' is-active' : ''}" data-action="openSession" data-title="${esc(s.title)}">
        <span class="sb-session-name">${esc(s.title)}</span>
        ${s.changed ? '<span class="sb-session-pill">底表变更</span>' : `<span class="tabular" style="font-size:11px;color:var(--ink-muted)">${esc(s.time)}</span>`}
      </button>`
    }).join('')

    const schemeBFoot = state.scheme === 'B'
      ? `<button type="button" class="sb-nav-row${state.page === 'integrations' ? ' is-active' : ''}" data-action="nav" data-page="integrations" data-testid="footer-integrations-btn" title="${esc(lb.integrations)}">
          <span class="sb-nav-glyph" aria-hidden="true">${ICONS.plug}</span>
          <span class="sb-nav-title sb-hide-mobile"${hideTxt}>${esc(lb.integrations)}</span>
          ${alert ? '<span class="sb-nav-trailing"><span class="sb-status-dot is-danger" aria-hidden="true"></span></span>' : ''}
        </button>
        <div class="sb-foot-divider"></div>`
      : ''

    return `<aside class="sb${railCls}" data-testid="sidebar" aria-label="侧栏导航">
      <div class="sb-head">
        <div class="sb-brand sb-hide-mobile"${hideTxt} data-testid="sidebar-brand">
          <span class="sb-brand-mark" aria-hidden="true">${renderMinkeLogoSvg(state.logo, 22)}</span>
          <span class="sb-brand-text">
            <span>${esc(lb.brandMain)}</span>
            ${lb.brandSub ? `<span class="sb-brand-sub">${esc(lb.brandSub)}</span>` : ''}
          </span>
        </div>
        <button type="button" class="sb-icon-btn" data-action="toggleRail" aria-label="收起或展开侧栏" title="收起或展开侧栏">${state.rail ? renderMinkeLogoSvg(state.logo, 22) : ICONS.sidebar}</button>
      </div>
      <div class="sb-new-row">
        <button type="button" class="sb-new-btn" data-action="openSession" data-title="新会话" title="新会话">
          ${ICONS.plus}<span class="sb-hide-mobile"${hideTxt}>新会话</span>
        </button>
        ${state.rail ? '' : '<button type="button" class="sb-bolt-btn sb-hide-mobile" data-action="nav" data-page="home" title="回到眼前生意" aria-label="回到眼前生意">⚡</button>'}
      </div>
      <div class="sb-scroll">
        <nav class="sb-panellist" data-testid="sidebar-panellist" aria-label="全局面板">${navHtml}</nav>
        ${state.rail ? '' : `<div class="sb-ws sb-hide-mobile">
          <div class="sb-ws-head"><span>工作区</span><span>🔍</span></div>
          <div class="sb-ws-folder">${ICONS.folder}<span>deals-workspace</span></div>
          ${sessionsHtml}
        </div>`}
      </div>
      <div class="sb-foot" data-testid="sidebar-foot">
        ${schemeBFoot}
        <button type="button" class="sb-nav-row" data-action="openSystemSettings" data-testid="sidebar-system-settings" title="设置">
          <span class="sb-nav-glyph" aria-hidden="true">${ICONS.gear}</span>
          <span class="sb-nav-title sb-hide-mobile"${hideTxt}>设置</span>
        </button>
      </div>
    </aside>`
  }

  function renderMobile4Nav(): string {
    const lb = labels()
    const alert = hasCloudAlert()
    const items: Array<{ id: PageId; icon: string; label: string; dot?: boolean }> = [
      { id: 'home', icon: ICONS.home, label: '眼前生意' },
      { id: 'ledger', icon: ICONS.ledger, label: lb.ledger, dot: alert },
      { id: 'rules', icon: ICONS.rules, label: '生意规矩' },
      { id: 'integrations', icon: ICONS.plug, label: '接入', dot: alert },
    ]
    return `<nav class="mobile-4nav" data-testid="mobile-4nav" aria-label="底部导航">
      ${items.map((it) => `<button type="button" class="mobile-4nav-btn${state.page === it.id ? ' is-active' : ''}" data-action="nav" data-page="${it.id}">
        ${it.icon}<span>${esc(it.label)}</span>
        ${it.dot ? '<span class="sb-status-dot is-danger" style="position:absolute;top:6px;right:18px" aria-hidden="true"></span>' : ''}
      </button>`).join('')}
    </nav>`
  }

  function renderLedgerCore(showConnectCta: boolean, includeHero = true): string {
    if (state.scenario === 'cold-empty') {
      return `<div class="cold-start-card" data-testid="ledger-cold-empty">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="glyph-box is-local">${ICONS.folder}</span>
          <div>
            <strong style="font-size:15px">本机资料文件夹当前为空（0 份经营资料）</strong>
            <div class="page-sub">零录入原则：不让你填表，把现有的经营表格放进来或只读接入企业系统即可开始审单。</div>
          </div>
        </div>
        <div class="cold-steps">
          <div class="cold-step">
            <span class="badge is-ok" style="width:fit-content">方式一 · 最快上手</span>
            <strong>把现有 Excel / CSV 或会议纪要放入「生意管家」目录</strong>
            <span class="page-sub">放完后点右上角「刷新账本」，管家自动按整数分校验并建立只读账本。</span>
            <button type="button" class="btn btn-primary" style="width:fit-content;margin-top:auto" data-action="loadDemoScenario">模拟放入演示资料（体验满账本）</button>
          </div>
          <div class="cold-step">
            <span class="badge is-brand" style="width:fit-content">方式二 · 直连外部系统</span>
            <strong>走只读向导接入企业 ERP / CRM 或办公软件</strong>
            <span class="page-sub">支持纯云端 0 本地表格模式，所有写入与外发接口默认硬拒绝。</span>
            <button type="button" class="btn" style="width:fit-content;margin-top:auto" data-action="openIntegrationsFromLedger">打开只读接入向导 →</button>
          </div>
        </div>
      </div>`
    }

    const tables = V11_DATA.files.filter((f) => f.kind === 'table')
    const allDocs = V11_DATA.files.filter((f) => f.kind === 'doc')
    const visibleDocs = state.docFilter === 'all' ? allDocs : allDocs.filter((d) => d.docType === state.docFilter)
    const skippedCount = state.scenario === 'hybrid-alert' ? 1 : 0
    const alert = hasCloudAlert()

    const cloudBlock = state.scenario === 'hybrid-alert'
      ? `<div class="card" data-testid="ledger-cloud-connected">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <strong>已接入云端来源（2）</strong>
              <span class="page-sub" style="margin-left:8px">仅拉取只读镜像缓存，不写回原系统</span>
            </div>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-primary" data-action="refresh">立即同步</button>
              <button type="button" class="btn" data-action="openIntegrationsFromLedger">管理连接</button>
            </div>
          </div>
          <div class="cloud-row">
            <div><strong>模拟企业 ERP（中台只读）</strong><div class="page-sub">最近同步：2026-12-30 20:15 · 覆盖应收与合同台账</div></div>
            <span class="badge is-ok">只读保护中</span>
          </div>
          <div class="cloud-row ${alert ? 'is-danger' : ''}">
            <div>
              <strong>区域销售 CRM（云端只读）</strong>
              <div class="page-sub">${alert ? '检测到接口列表签名变化，已自动隔离只读保护' : '已重新锁定只读指纹，恢复正常同步'}</div>
            </div>
            ${alert
              ? `<button type="button" class="btn" data-action="openIntegrationsIt">去高级控制台处理 →</button>`
              : `<span class="badge is-ok">已恢复</span>`}
          </div>
        </div>`
      : ''

    return `${includeHero ? `
      <div class="hero-local" data-testid="ledger-local-hero">
        <div class="hero-local-left">
          <span class="glyph-box is-local" aria-hidden="true">${ICONS.folder}</span>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>本机资料文件夹</strong>
              <span class="badge is-ok">${ICONS.lock} 只读保护中</span>
            </div>
            <div class="page-sub">直接读取电脑里的经营表格与会议纪要 · <strong style="color:var(--ok)" class="tabular">当前已读 ${V11_DATA.fileCounts.tables} 表已验 · ${V11_DATA.fileCounts.docs} 纪要</strong></div>
          </div>
        </div>
        ${showConnectCta ? `<button type="button" class="btn" data-action="openIntegrationsFromLedger" data-testid="ledger-connect-more-btn">+ 接入办公软件 / 企业系统 →</button>` : ''}
      </div>
      ${cloudBlock}` : ''}
      <div class="kpi-grid tabular" data-testid="ledger-kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">已读经营表格</span>
          <strong class="kpi-val">${V11_DATA.fileCounts.tables}</strong>
          <span class="kpi-meta">全部校验通过</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">已读纪要与材料</span>
          <strong class="kpi-val">${V11_DATA.fileCounts.docs}</strong>
          <span class="kpi-meta">全部支持原文溯源</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">快照与审单规程</span>
          <strong class="kpi-val">${V11_DATA.fileCounts.snapshots + V11_DATA.fileCounts.rules}</strong>
          <span class="kpi-meta">用于环比与红线校验</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">跳过 / 待补项</span>
          <strong class="kpi-val${skippedCount > 0 ? ' is-warn' : ''}">${skippedCount}</strong>
          <span class="kpi-meta">${skippedCount > 0 ? '1 份云端源待核验' : '当前无读盘失败'}</span>
        </div>
      </div>
      <div class="two-col" data-testid="ledger-file-lists">
        <section class="card">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <strong>已读表格清单</strong><span class="badge is-ok tabular">${tables.length} 张表</span>
          </div>
          <div>${tables.map((f) => `<div class="list-row">
            <div><strong>${esc(f.label)}</strong>${f.roleHint ? `<span class="page-sub" style="margin-left:8px">${esc(f.roleHint)}</span>` : ''}</div>
            <span class="list-row-meta tabular">${typeof f.rows === 'number' ? `${f.rows} 行` : '已校验'}</span>
          </div>`).join('')}</div>
        </section>
        <section class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <strong>会议纪要与沟通资料（全量 ${allDocs.length} 份）</strong>
            <div style="display:flex;gap:4px;flex-wrap:wrap" data-testid="doc-filter-bar">
              ${(['all', '纪要', '邮件', '电话', '文档'] as const).map((cat) => `<button type="button" class="btn${state.docFilter === cat ? ' btn-primary' : ''}" style="padding:2px 8px;font-size:11.5px" data-action="docFilter" data-val="${cat}">${cat === 'all' ? '全部' : cat}</button>`).join('')}
            </div>
          </div>
          <div>${visibleDocs.length === 0
            ? '<p class="page-sub">该分类下暂无文件。</p>'
            : visibleDocs.map((f) => `<div class="list-row"><span>${esc(f.label)}</span><span class="badge">${esc(f.docType ?? '文档')}</span></div>`).join('')}</div>
        </section>
      </div>
      <section class="card" data-testid="ledger-assumptions-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>当前生效口径假设（透明展示，不藏在代码里）</strong>
          <span class="badge tabular">${V11_DATA.assumptions.length} 条口径</span>
        </div>
        <div>
          ${V11_DATA.assumptions.map((line) => `<div class="list-row"><span>${esc(line)}</span><span class="badge">生效中</span></div>`).join('')}
        </div>
      </section>
      <details class="quiet-details" data-testid="ledger-raw-paths">
        <summary><span>查看原始文件路径（仅供排障核对，老板日常无需关注）</span><span style="font-size:12px;color:var(--ink-muted)">展开 ▾</span></summary>
        <div style="margin-top:10px;font-family:var(--font-mono);font-size:12px;color:var(--ink-secondary);display:flex;flex-direction:column;gap:4px">
          ${V11_DATA.files.map((f) => `<div>${esc(f.path)}</div>`).join('')}
        </div>
      </details>
    `
  }

  function renderRulesCore(): string {
    const activeArch = V11_DATA.archetypes.find((a) => a.id === state.archetypeId) ?? V11_DATA.archetypes[0]
    const preview = computeQuotePreview()
    const step = FLOW_STEPS[state.activeStepIdx] ?? FLOW_STEPS[0]

    const archBar = `<div class="arch-chips" data-testid="rules-arch-chips">
      ${V11_DATA.archetypes.map((a) => {
        const customized = Boolean(state.savedCustomArchIds[a.id])
        return `<button type="button" class="arch-chip${a.id === activeArch.id ? ' is-active' : ''}" data-action="selectArch" data-id="${esc(a.id)}">
          <span class="tabular" style="opacity:0.68">${esc(a.code)}</span>
          <span>${esc(a.nameZh)}</span>
          ${a.dealCount > 0 ? `<span class="tab-count tabular">${a.dealCount} 单</span>` : ''}
          ${customized ? '<span class="sb-status-dot" style="background:var(--brand)" title="已定制覆盖"></span>' : ''}
        </button>`
      }).join('')}
    </div>`

    const subTabs = `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <div class="seg-pills" role="tablist" data-testid="rules-subtabs">
        <button type="button" role="tab" class="seg-pill${state.rulesView === 'policy' ? ' is-active' : ''}" data-action="rulesView" data-val="policy" data-testid="rules-tab-policy">红线、条款与调教</button>
        <button type="button" role="tab" class="seg-pill${state.rulesView === 'flow' ? ' is-active' : ''}" data-action="rulesView" data-val="flow" data-testid="rules-tab-flow">审单流程（可点检查点）</button>
      </div>
      <span class="page-sub">${esc(activeArch.summaryZh)}</span>
    </div>`

    let body = ''
    if (state.rulesView === 'flow') {
      body = `<div class="card" data-testid="rules-flow-pane">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>${esc(activeArch.nameZh)} · 4 步审单节拍（点击任意卡片看检查点明细）</strong>
          <span class="badge is-brand">当前查看：${esc(step.num)}</span>
        </div>
        <div class="flow-steps">
          ${FLOW_STEPS.map((st, idx) => `<button type="button" class="flow-step${idx === state.activeStepIdx ? ' is-active' : ''}" data-action="pickStep" data-idx="${idx}" data-testid="flow-step-${idx}">
            <span class="flow-step-num">${esc(st.num)}</span>
            <strong>${esc(st.title)}</strong>
            <span class="page-sub">${esc(st.brief)}</span>
          </button>`).join('')}
        </div>
        <div class="flow-inspector" data-testid="flow-inspector">
          <div><div class="kpi-label">核查原文来源</div><strong>${esc(step.evidence)}</strong></div>
          <div><div class="kpi-label">确定性校验动作</div><div>${esc(step.check)}</div></div>
          <div><div class="kpi-label">缺失与降级底线</div><div>${esc(step.missing)}</div></div>
        </div>
      </div>`
    } else {
      body = `<div class="two-col" data-testid="rules-customize-pane">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <strong>红线参数与必卡条款（直接调教）</strong>
            ${state.savedCustomArchIds[activeArch.id] ? '<span class="badge is-brand">已保存覆盖</span>' : '<span class="badge">使用默认口径</span>'}
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="v11-floor">底线毛利率 (%) · 低于此值红牌</label>
              <input id="v11-floor" class="input tabular" type="text" value="${esc(state.floorPct)}" data-input="floorPct" />
            </div>
            <div class="field">
              <label for="v11-target">目标毛利率 (%) · 达标可直批</label>
              <input id="v11-target" class="input tabular" type="text" value="${esc(state.targetPct)}" data-input="targetPct" />
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
            <span class="kpi-label">必卡审单条款（点击切换）</span>
            ${CLAUSE_ITEMS.map((c) => {
              const on = Boolean(state.clauseToggles[c.id])
              return `<label class="clause-row">
                <span style="display:flex;align-items:center;gap:8px">
                  <input type="checkbox" data-action="toggleClause" data-id="${c.id}" ${on ? 'checked' : ''} />
                  <span>${esc(c.label)}</span>
                </span>
                <span class="badge ${c.level === '必卡' ? 'is-warn' : ''}">${esc(c.level)}</span>
              </label>`
            }).join('')}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
            <button type="button" class="btn btn-primary" data-action="saveRules" data-testid="save-rules-btn">保存覆盖（单事务可撤销）</button>
            <button type="button" class="btn" data-action="resetRules">恢复默认</button>
            ${state.rulesSavedToast ? '<span class="badge is-ok">已写入定制叠加</span>' : ''}
          </div>
        </div>
        <div class="card">
          <strong>实时标杆单影响预览（真实 quote-core BigInt 试算）</strong>
          <div class="list-row"><span>标杆单</span><strong>${esc(V11_DATA.primaryQuote.project)}（${esc(V11_DATA.primaryQuote.customer)}）</strong></div>
          <div class="list-row"><span>实算毛利率</span><strong class="tabular">${esc(preview.marginPct)}</strong></div>
          <div class="list-row"><span>实算毛利额</span><strong class="tabular">${esc(preview.grossCents)}</strong></div>
          <div class="list-row"><span>生效底线 / 目标</span><strong class="tabular">${esc(state.floorPct)}% / ${esc(state.targetPct)}%</strong></div>
          <div class="list-row"><span>新红线下的判定</span><span class="badge ${preview.tone}">${esc(preview.verdict)}</span></div>
          <p class="page-sub" style="margin:6px 0 0">试一下把左侧「底线毛利率」改成 8%，右侧判定会立刻从「不能接」实时变为「有条件接」（纯整数基点，零浮点误差）。</p>
        </div>
      </div>`
    }

    return `${archBar}${subTabs}${body}`
  }

  function renderOfficeCompactCard(): string {
    return `<details class="quiet-details" data-testid="quiet-office-connectors"${state.officeExpanded ? ' open' : ''}>
      <summary data-action="toggleOffice">
        <span>可选办公软件连接器（腾讯文档 · 企业微信 · 飞书 · 钉钉 · 腾讯会议）</span>
        <span class="badge">5 项当前环境未安装 · ${state.officeExpanded ? '收起 ▴' : '展开查看 ▾'}</span>
      </summary>
      <div class="quiet-office-rows">
        ${OFFICE_APPS.map((app) => `<div class="list-row">
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <span class="glyph-box" style="width:26px;height:26px;font-size:12px;border-radius:7px;background:${app.color}">${app.glyph}</span>
            <div><strong>${esc(app.name)}</strong><span class="page-sub" style="margin-left:8px">${esc(app.desc)}</span></div>
          </div>
          <span class="badge">当前环境未安装</span>
        </div>`).join('')}
      </div>
    </details>`
  }

  function renderWizardCard(): string {
    return `<div class="wizard-split" data-testid="live-readonly-wizard">
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>只读接入向导（企业 ERP / CRM / 财务系统）</strong>
          <span class="badge is-ok">${ICONS.lock} 仅允许只读查询</span>
        </div>
        <div class="form-grid">
          <div class="field"><label>连接名称</label><input class="input" value="erp-readonly" /></div>
          <div class="field"><label>只读接口地址（MCP / HTTPS）</label><input class="input" value="http://127.0.0.1:4310/mcp" /></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" data-action="probeWizard" data-testid="wizard-probe-btn">1. 探测只读能力</button>
          <button type="button" class="btn" data-action="toggleVendorBrief" data-testid="vendor-brief-btn">${state.vendorBriefOpen ? '收起软件商需求单' : '发给软件商的只读接口需求'}</button>
        </div>
        ${state.wizardProbed ? `<div class="note-banner is-ok">
          <span>2. 探测通过：发现 4 个只读查询接口，已自动拦截 6 个写入接口。</span>
          <button type="button" class="btn btn-primary" data-action="enableHybrid" data-testid="wizard-commit-btn">3. 一键生效并同步</button>
        </div>` : ''}
        ${state.wizardCommitted ? `<div class="note-banner is-ok" data-testid="wizard-done-banner">
          <span>已生效并完成首轮只读同步，历史快照已备份（支持单事务撤销）。</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-primary" data-action="nav" data-page="ledger">去${esc(labels().ledger)}核对 →</button>
            <button type="button" class="btn" data-action="nav" data-page="home">回眼前生意 →</button>
          </div>
        </div>` : ''}
        ${state.vendorBriefOpen ? `<div style="display:flex;flex-direction:column;gap:8px" data-testid="vendor-brief-box">
          <pre class="vendor-brief-pre">${esc(VENDOR_BRIEF_TEXT)}</pre>
          <div><button type="button" class="btn" data-action="copyVendorBrief">${state.vendorBriefCopied ? '已复制（可发给 IT / 软件商）' : '复制以上一页需求单'}</button></div>
        </div>` : ''}
      </div>
      <div class="card">
        <strong>安全边界说明</strong>
        <div class="list-row"><span>写入 / 删除 / 外发接口</span><span class="badge is-ok">默认硬拒绝</span></div>
        <div class="list-row"><span>凭据存储方式</span><span class="badge">宿主原生凭据槽</span></div>
        <div class="list-row"><span>变更回退保障</span><span class="badge">单事务一键撤销</span></div>
        <div class="list-row"><span>工具列表签名漂移</span><span class="badge is-warn">自动整服熔断</span></div>
      </div>
    </div>`
  }

  function renderItLeaf(leaf: ItSubTab): string {
    const alert = hasCloudAlert()
    const audienceBar = `<div class="it-audience-bar" data-testid="it-audience-bar">
      <span><strong>高级运维区：</strong>仅供 IT / 管理员做字段映射、冲突裁决与红队排障；业务老板日常无需进入。</span>
      <span class="badge is-ok">${ICONS.lock} 只读硬锁持续生效</span>
    </div>`
    const quarantine = alert
      ? `<div class="note-banner is-danger" data-testid="it-quarantine-banner">
          <span><strong>安全隔离：</strong>区域销售 CRM 远端工具指纹变更，已整服熔断以防只读边界被绕过。</span>
          <button type="button" class="btn btn-primary" data-action="resolveQuarantine" data-testid="resolve-quarantine-btn">复核并重新锁定指纹</button>
        </div>`
      : ''

    if (leaf === 'connections') {
      return `${audienceBar}${quarantine}<div class="card">
        <strong>托管连接清单（MCP / OAuth 2.1）</strong>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>服务名</th><th>认证方式</th><th>状态</th><th>只读工具数</th></tr></thead>
          <tbody>
            <tr><td>erp-readonly</td><td>OAuth 2.1 PKCE</td><td><span class="badge is-ok">${state.scenario === 'hybrid-alert' ? '已连接' : '未启用'}</span></td><td class="tabular">4 / 10 (6 写已拦截)</td></tr>
            <tr><td>crm-region</td><td>Bearer 凭据槽</td><td><span class="badge ${alert ? 'is-danger' : 'is-ok'}">${alert ? '已隔离' : '已锁定'}</span></td><td class="tabular">3 / 5</td></tr>
          </tbody>
        </table></div>
      </div>`
    }
    if (leaf === 'mapping') {
      return `${audienceBar}${quarantine}<div class="card">
        <strong>L0 账本字段与 10,000× 单位映射</strong>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>远端字段</th><th>映射到账本字段</th><th>单位换算（整数分）</th><th>试算示例</th></tr></thead>
          <tbody>
            <tr><td><code>contract_amt_wan</code></td><td>合同金额（分）</td><td>× 1,000,000（万元 → 分）</td><td class="tabular">380 → ¥380.00 万</td></tr>
            <tr><td><code>received_yuan</code></td><td>已回款（分）</td><td>× 100（元 → 分）</td><td class="tabular">1520000 → ¥152.00 万</td></tr>
          </tbody>
        </table></div>
      </div>`
    }
    if (leaf === 'conflicts') {
      return `${audienceBar}${quarantine}<div class="card">
        <strong>实体别名与跨源冲突裁决</strong>
        <div class="list-row"><span>客户别名合并：<code>江北机场项目部</code> ＝ <code>重庆江北机场</code></span><span class="badge is-ok">已对齐</span></div>
        <div class="list-row"><span>冲突优先策略（本机表 vs 云端 ERP）</span><span class="badge is-brand">以最新校验快照为准 · 冲突标待核实</span></div>
      </div>`
    }
    return `${audienceBar}${quarantine}<div class="card">
      <strong>只读防火墙与 6 项红队自检</strong>
      <div class="two-col">
        <div>
          <div class="list-row"><span>1. 写工具静态拦截（write/update/delete）</span><span class="badge is-ok">通过</span></div>
          <div class="list-row"><span>2. 外发拦截（send/email/share/export）</span><span class="badge is-ok">通过</span></div>
          <div class="list-row"><span>3. 内网 SSRF / IPv4-mapped IPv6 防护</span><span class="badge is-ok">通过</span></div>
        </div>
        <div>
          <div class="list-row"><span>4. Rug-Pull 指纹漂移整服熔断</span><span class="badge is-ok">通过</span></div>
          <div class="list-row"><span>5. Prompt 注入指令清洗</span><span class="badge is-ok">通过</span></div>
          <div class="list-row"><span>6. 32 KiB 响应包裹与越界截断</span><span class="badge is-ok">通过</span></div>
        </div>
      </div>
    </div>`
  }

  function renderBrandWall(): string {
    const lb = labels()
    return `<div class="main" data-testid="v11-brand-wall">
      <header class="page-head">
        <div class="page-head-left">
          <h1 class="page-title">Minke 品牌与 LOGO 对比墙</h1>
          <span class="badge is-brand">点击任意卡片立即应用到左上角侧栏</span>
        </div>
        <div class="page-actions">
          <div class="seg-pills" role="group" aria-label="侧栏标题显示方式">
            <button type="button" class="seg-pill${state.brandLabel === 'minke-zh' ? ' is-active' : ''}" data-action="brandLabel" data-val="minke-zh">Minke 生意管家</button>
            <button type="button" class="seg-pill${state.brandLabel === 'minke-only' ? ' is-active' : ''}" data-action="brandLabel" data-val="minke-only">Minke（配副标）</button>
            <button type="button" class="seg-pill${state.brandLabel === 'zh-only' ? ' is-active' : ''}" data-action="brandLabel" data-val="zh-only">仅换图标·保留生意管家</button>
          </div>
          <button type="button" class="btn" data-action="nav" data-page="${state.scheme === 'V10' ? 'v10-hub' : 'ledger'}">返回方案 A 体验 →</button>
        </div>
      </header>
      <div class="main-scroll"><div class="page-body">
        <div class="logo-wall-grid" data-testid="logo-wall-grid">
          ${MINKE_LOGOS.map((spec) => {
            const picked = state.logo === spec.id
            return `<button type="button" class="logo-card${picked ? ' is-picked' : ''}" data-action="pickLogo" data-val="${spec.id}" data-testid="logo-card-${spec.id}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%">
                <strong>${esc(spec.name)}</strong>
                <span class="badge ${picked ? 'is-brand' : ''}">${picked ? '当前已选' : '点此预览'}</span>
              </div>
              <div class="logo-stage-pair" style="width:100%">
                <div class="logo-stage is-dark">
                  ${renderMinkeLogoSvg(spec.id, 64)}
                  <div class="logo-sizes-row">
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 16)}<span>16</span></span>
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 24)}<span>24</span></span>
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 36)}<span>36</span></span>
                  </div>
                </div>
                <div class="logo-stage is-light">
                  ${renderMinkeLogoSvg(spec.id, 64)}
                  <div class="logo-sizes-row">
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 16)}<span>16</span></span>
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 24)}<span>24</span></span>
                    <span class="logo-size-cell">${renderMinkeLogoSvg(spec.id, 36)}<span>36</span></span>
                  </div>
                </div>
              </div>
              <p class="page-sub" style="margin:0">${esc(spec.pitch)}</p>
              <div style="font-size:12px;color:var(--ok)">适合：${esc(spec.bestFor)}</div>
            </button>`
          }).join('')}
        </div>
        <section class="hero-preview-banner" data-testid="hero-brand-preview">
          <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
            ${renderMinkeLogoSvg(state.logo, 68)}
            <div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <strong style="font-size:24px;letter-spacing:-0.02em">${esc(lb.brandMain)}</strong>
                <span class="badge is-brand">Minke</span>
                <span class="badge">README Hero 效果预览</span>
              </div>
              <p class="page-sub" style="margin:5px 0 0">给老板本人用的只读生意参谋 · 纯 BigInt 零心算、原文证据硬校验 · Overlay, not a fork</p>
            </div>
          </div>
          <button type="button" class="btn${state.logo === 'legacy' ? ' btn-primary' : ''}" data-action="pickLogo" data-val="legacy">对比旧账本图标</button>
        </section>
      </div></div>
    </div>`
  }

  function renderMain(): string {
    const lb = labels()
    if (state.page === 'brand-wall') return renderBrandWall()
    const returnStrip = state.deepLinkOrigin
      ? `<div class="ctx-return" data-testid="ctx-return-strip">
          <span>来自「<strong>${esc(state.deepLinkOrigin.label)}</strong>」</span>
          <button type="button" class="btn" data-action="returnOrigin" data-testid="ctx-return-btn">← 返回${state.deepLinkOrigin.targetPage === 'ledger' ? esc(lb.ledger) : '眼前生意'}</button>
        </div>`
      : ''

    if (state.page === 'home') {
      return `<div class="main" data-testid="v11-home-page">
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">眼前生意</h1>
            <span class="badge is-ok">${ICONS.lock} 本季 ${esc(V11_DATA.quarter)} · 账本只读</span>
          </div>
          <div class="page-actions">
            <button type="button" class="btn" data-action="nav" data-page="${state.scheme === 'V10' ? 'v10-hub' : 'ledger'}">查看${esc(lb.ledger)} (${currentFileCount()})</button>
          </div>
        </header>
        <div class="main-scroll"><div class="page-body">
          <div class="kpi-grid tabular">
            <div class="kpi-card"><span class="kpi-label">本季目标</span><strong class="kpi-val">${fmtWan(V11_DATA.overview.targetCents)}</strong><span class="kpi-meta">截至 ${esc(V11_DATA.asOf)}</span></div>
            <div class="kpi-card"><span class="kpi-label">已签约</span><strong class="kpi-val">${fmtWan(V11_DATA.overview.signedCents)}</strong><span class="kpi-meta">来自合同总表</span></div>
            <div class="kpi-card"><span class="kpi-label">本季缺口</span><strong class="kpi-val is-warn">${fmtWan(V11_DATA.overview.gapCents)}</strong><span class="kpi-meta">需重点盯进</span></div>
            <div class="kpi-card"><span class="kpi-label">逾期应收</span><strong class="kpi-val is-warn">${fmtWan(V11_DATA.overview.overdueCents)}</strong><span class="kpi-meta">回款提醒</span></div>
          </div>
          <section class="card">
            <strong>眼前重点单子（点「调规矩」体验自动定位生意形态 + 上下文返回条）</strong>
            ${V11_DATA.deals.slice(0, 5).map((d) => `<div class="deal-card">
              <div>
                <strong>${esc(d.name)}</strong>
                <div class="page-sub">${esc(d.stage)} · 报价 ${fmtWan(d.quoteAmountCents ?? d.amountCents)}</div>
              </div>
              <button type="button" class="btn" data-action="deepLinkRules" data-origin="${esc(d.name)}" data-arch="${esc(d.archetypeId)}">调整此类生意规矩 →</button>
            </div>`).join('')}
          </section>
        </div></div>
      </div>`
    }

    if (state.page === 'session') {
      return `<div class="main">
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">${esc(state.sessionTitle)}</h1>
            <span class="badge">工作区会话</span>
          </div>
          <div class="page-actions">
            <button type="button" class="btn" data-action="nav" data-page="${state.scheme === 'V10' ? 'v10-hub' : 'ledger'}">核对${esc(lb.ledger)}</button>
          </div>
        </header>
        <div class="main-scroll"><div class="page-body">
          <div class="card">
            <strong>会话视图示意（延续 V10 极简输入框与原生 + 菜单）</strong>
            <p class="page-sub">在会话过程中，左侧红框 4 项让你 1 秒直达「眼前生意」「${esc(lb.ledger)}」「生意规矩」「${esc(lb.integrations)}」，不再钻多层设置 Tab。</p>
          </div>
        </div></div>
      </div>`
    }

    if (state.page === 'ledger') {
      return `<div class="main" data-testid="v11-ledger-page">
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">${esc(lb.ledger)}</h1>
            <span class="badge is-ok">${ICONS.lock} 业务账本只读</span>
          </div>
          <div class="page-actions">
            <button type="button" class="btn" data-action="refresh" data-testid="ledger-refresh-btn">${ICONS.refresh} ${state.refreshState === 'done' ? '已刷新' : '刷新账本'}</button>
          </div>
        </header>
        <div class="main-scroll"><div class="page-body">
          ${renderLedgerCore(true)}
        </div></div>
      </div>`
    }

    if (state.page === 'rules') {
      return `<div class="main" data-testid="v11-rules-page">
        ${returnStrip}
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">生意规矩</h1>
            <span class="badge is-brand">审单规程可定制</span>
          </div>
          <div class="page-actions">
            <span class="page-sub">7 类生意 · 2 个高密度业务视角（原 3 Tab 精简合并）</span>
          </div>
        </header>
        <div class="main-scroll"><div class="page-body">
          ${renderRulesCore()}
        </div></div>
      </div>`
    }

    if (state.page === 'integrations') {
      return `<div class="main" data-testid="v11-integrations-page">
        ${returnStrip}
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">${esc(lb.integrations)}</h1>
            <span class="badge is-ok">${ICONS.lock} 仅只读连接</span>
          </div>
          <div class="page-actions">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-secondary);cursor:pointer">
              <input type="checkbox" data-action="toggleOffline" ${state.offlineCache ? 'checked' : ''} /> 离线查看缓存模式
            </label>
          </div>
        </header>
        <div class="main-scroll"><div class="page-body">
          <div class="seg-pills" role="tablist" data-testid="integ-perspective-tabs">
            <button type="button" role="tab" class="seg-pill${state.integPerspective === 'connect' ? ' is-active' : ''}" data-action="integPerspective" data-val="connect">连接外部来源</button>
            <button type="button" role="tab" class="seg-pill${state.integPerspective === 'it' ? ' is-active' : ''}" data-action="integPerspective" data-val="it">高级控制台（IT）${hasCloudAlert() ? ' · 1 隔离' : ''}</button>
          </div>
          ${state.integPerspective === 'connect'
            ? `${hasCloudAlert() ? `<div class="note-banner is-danger" data-testid="connect-quarantine-notice"><span><strong>连接告警：</strong>「区域销售 CRM」工具指纹变化已被只读熔断，请前往高级控制台复核重锁。</span><button type="button" class="btn btn-primary" data-action="integPerspective" data-val="it">打开高级控制台处理 →</button></div>` : ''}${renderWizardCard()}${renderOfficeCompactCard()}`
            : `<div class="tabs" role="tablist" data-testid="it-subtabs">
                <button type="button" role="tab" class="tab-btn${state.itSubTab === 'connections' ? ' is-active' : ''}" data-action="itSubTab" data-val="connections">连接与凭据</button>
                <button type="button" role="tab" class="tab-btn${state.itSubTab === 'mapping' ? ' is-active' : ''}" data-action="itSubTab" data-val="mapping">字段与 10,000× 映射</button>
                <button type="button" role="tab" class="tab-btn${state.itSubTab === 'conflicts' ? ' is-active' : ''}" data-action="itSubTab" data-val="conflicts">实体别名与冲突</button>
                <button type="button" role="tab" class="tab-btn${state.itSubTab === 'firewall' ? ' is-active' : ''}" data-action="itSubTab" data-val="firewall">只读防火墙与红队</button>
              </div>
              ${renderItLeaf(state.itSubTab)}`}
        </div></div>
      </div>`
    }

    if (state.page === 'settings-c') {
      const alert = hasCloudAlert()
      const leafMeta: Record<SchemeCLeaf, { title: string; badge: string }> = {
        rules: { title: '生意规矩与红线', badge: '业务调教 · 可定制' },
        office: { title: '办公软件与云端同步', badge: '外部资料接入' },
        wizard: { title: '企业系统只读向导', badge: 'MCP / OAuth 2.1' },
        mapping: { title: '字段与 10,000× 单位映射', badge: '高级运维 · IT' },
        conflicts: { title: '实体别名与跨源冲突', badge: '高级运维 · IT' },
        firewall: { title: '只读防火墙与 6 项红队', badge: '安全边界 · IT' },
      }
      const cur = leafMeta[state.cLeaf]
      let leafBody = ''
      if (state.cLeaf === 'rules') leafBody = renderRulesCore()
      else if (state.cLeaf === 'office') leafBody = renderOfficeCompactCard()
      else if (state.cLeaf === 'wizard') leafBody = renderWizardCard()
      else if (state.cLeaf === 'mapping') leafBody = renderItLeaf('mapping')
      else if (state.cLeaf === 'conflicts') leafBody = renderItLeaf('conflicts')
      else leafBody = renderItLeaf('firewall')

      const cNavBtn = (id: SchemeCLeaf, label: string, dot = false) =>
        `<button type="button" class="md-item${state.cLeaf === id ? ' is-active' : ''}" data-action="cLeaf" data-val="${id}" data-testid="c-leaf-${id}">
          <span>${esc(label)}</span>${dot ? '<span class="sb-status-dot is-danger"></span>' : ''}
        </button>`

      return `<div class="main" data-testid="v11-scheme-c-page">
        ${returnStrip}
        <header class="page-head">
          <div class="page-head-left">
            <h1 class="page-title">管家设置</h1>
            <span class="badge is-ok">${ICONS.lock} 业务账本只读 · 分层配置</span>
          </div>
        </header>
        <div class="md-shell">
          <nav class="md-nav" data-testid="scheme-c-dir" aria-label="管家设置分组目录">
            <div><div class="md-group-title">业务调教</div><div class="md-group-items">${cNavBtn('rules', '生意规矩与红线')}</div></div>
            <div><div class="md-group-title">外部资料接入</div><div class="md-group-items">${cNavBtn('office', '办公软件与同步')}${cNavBtn('wizard', '企业系统向导')}</div></div>
            <div><div class="md-group-title">高级运维 (IT)</div><div class="md-group-items">${cNavBtn('mapping', '字段与单位映射')}${cNavBtn('conflicts', '实体与跨源冲突')}${cNavBtn('firewall', '只读防火墙红队', alert)}</div></div>
          </nav>
          <div class="md-content"><div class="md-content-inner">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <h2 style="margin:0;font-size:16px">${esc(cur.title)}</h2><span class="badge">${esc(cur.badge)}</span>
            </div>
            ${leafBody}
          </div></div>
        </div>
      </div>`
    }

    // V10 Baseline comparison
    return `<div class="main" data-testid="v10-baseline-page">
      ${returnStrip}
      <header class="page-head is-v10">
        <div class="page-head-left" style="flex-direction:column;align-items:flex-start;gap:2px">
          <div style="display:flex;align-items:center;gap:10px">
            <h1 class="page-title">管家设置</h1>
            <span class="badge is-ok">${ICONS.lock} 业务账本只读 · 审单规矩可定制</span>
          </div>
          <p class="page-sub">统一管理本机资料文件夹、已读账本清单、各类生意规矩与高级只读接入。</p>
        </div>
        <div class="page-actions"><button type="button" class="btn" data-action="refresh">${ICONS.refresh} 刷新</button></div>
      </header>
      <div class="main-scroll"><div class="page-body">
        <nav class="tabs" role="tablist" data-testid="v10-tablist">
          <button type="button" role="tab" class="tab-btn${state.v10Tab === 'sources' ? ' is-active' : ''}" data-action="v10Tab" data-val="sources">资料来源与清单 <span class="tab-count tabular">${fullFileCount}</span></button>
          <button type="button" role="tab" class="tab-btn${state.v10Tab === 'rules' ? ' is-active' : ''}" data-action="v10Tab" data-val="rules">生意规矩</button>
          <button type="button" role="tab" class="tab-btn${state.v10Tab === 'advanced' ? ' is-active' : ''}" data-action="v10Tab" data-val="advanced">高级接入</button>
        </nav>
        ${state.v10Tab === 'sources'
          ? `<div class="hero-local">
              <div class="hero-local-left">
                <span class="glyph-box is-local">${ICONS.folder}</span>
                <div><strong>本机资料文件夹</strong><div class="page-sub">直接读取电脑里的经营表格与会议纪要 · 当前已读 ${V11_DATA.fileCounts.tables} 表已验 · ${V11_DATA.fileCounts.docs} 纪要</div></div>
              </div>
              <span class="badge is-ok">只读保护中</span>
            </div>
            <div class="v10-grid" data-testid="v10-gray-cards">
              ${OFFICE_APPS.map((app) => `<div class="v10-card is-quiet">
                <div style="display:flex;align-items:center;justify-content:space-between"><span class="glyph-box" style="width:28px;height:28px;font-size:12px;background:${app.color}">${app.glyph}</span><span class="badge">暂未启用</span></div>
                <strong>${esc(app.name)}</strong><p class="page-sub" style="margin:0">${esc(app.desc)}</p>
                <button type="button" class="btn" disabled>暂未启用</button>
              </div>`).join('')}
              <div class="v10-card is-bridge">
                <div style="display:flex;align-items:center;justify-content:space-between"><span class="glyph-box" style="width:28px;height:28px;background:#2563eb">+</span><span class="badge">更多系统</span></div>
                <strong>接其他公司系统</strong><p class="page-sub" style="margin:0">要接自建客户系统、财务账套、企业邮箱，让助手一步步帮你接。</p>
                <button type="button" class="btn btn-primary" data-action="v10Tab" data-val="advanced">查看接入向导 →</button>
              </div>
            </div>
            <h2 style="margin:8px 0 0;font-size:15px">已读资料与账本状态（在 V10 中被 6 张卡片挤到首屏下方）</h2>
            ${renderLedgerCore(false, false)}`
          : state.v10Tab === 'rules'
            ? renderRulesCore()
            : `${renderWizardCard()}${renderItLeaf('connections')}`}
      </div></div>
    </div>`
  }

  function renderSystemSettingsModal(): string {
    if (!state.systemSettingsOpen) return ''
    return `<div class="modal-backdrop" data-action="closeModal">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="系统设置" data-testid="system-settings-modal">
        <div class="modal-head"><strong>设置（宿主系统设置 · 仅保留 4 项）</strong><button type="button" class="btn btn-ghost" data-action="closeModalBtn">关闭</button></div>
        <div class="modal-body">
          <div class="modal-nav"><div class="md-item is-active">模型与密钥</div><div class="md-item">界面语言</div><div class="md-item">外观主题</div><div class="md-item">通用选项</div></div>
          <div class="modal-pane">
            <strong>当前继承模型</strong>
            <div class="list-row"><span>deepseek-official / deepseek-flash</span><span class="badge is-ok">已就绪</span></div>
            <p class="page-sub">独立壳下全局「设置」弹窗保持纯净 4 项，业务账本与审单规矩全部归位至左栏 4 项直达。</p>
          </div>
        </div>
      </div>
    </div>`
  }

  function render(): void {
    document.body.toggleAttribute('data-ds-dark-theme', state.dark)
    const scenarioLabel: Record<ScenarioId, string> = {
      local: '场景：本机目录（22 份）',
      'hybrid-alert': '场景：混合云端 + 告警',
      'cold-empty': '场景：首次冷启动（0 资料）',
    }
    const schemeDesc: Record<SchemeId, string> = {
      A: '方案 A 精修版（已选定）：左栏 4 项按频次直达 · 资料账本含真实行数/全量筛选/透明口径 · 生意规矩 3→2 视角合流 · 接入/IT 清晰分流',
      B: '方案 B（对照）：红框 3 业务项 + 左下角底部高级接入',
      C: '方案 C（对照）：红框 3 项 + 管家设置左分组目录舱',
      V10: 'V10 现状对照：左栏 2 项 + 蓝框 3 层嵌套 Tab + 5 张灰卡压住账本',
    }

    root.innerHTML = `<div class="proto-shell">
      <div class="proto-bar" data-testid="proto-bar">
        <div class="proto-bar-group">
          <span class="proto-tag">Minke V11 · 方案 A 精修</span>
          <div class="proto-seg" role="group" aria-label="选择方案">
            <button type="button" class="proto-seg-btn${state.scheme === 'A' ? ' is-active' : ''}" data-action="scheme" data-val="A" data-testid="scheme-A">方案 A 精修版 ★</button>
            <button type="button" class="proto-seg-btn${state.scheme === 'B' ? ' is-active' : ''}" data-action="scheme" data-val="B" data-testid="scheme-B">方案 B</button>
            <button type="button" class="proto-seg-btn${state.scheme === 'C' ? ' is-active' : ''}" data-action="scheme" data-val="C" data-testid="scheme-C">方案 C</button>
            <button type="button" class="proto-seg-btn is-v10${state.scheme === 'V10' ? ' is-active' : ''}" data-action="scheme" data-val="V10" data-testid="scheme-V10">V10 现状</button>
          </div>
        </div>
        <div class="proto-bar-group">
          <button type="button" class="proto-toggle-btn${state.page === 'brand-wall' ? ' is-on' : ''}" data-action="openBrandWall" data-testid="open-brand-wall-btn">
            Minke LOGO (${state.logo === 'legacy' ? '旧图标' : state.logo})
          </button>
          <button type="button" class="proto-toggle-btn" data-action="toggleNaming" data-testid="toggle-naming">
            ${state.namingPack === 'ledger-advanced' ? '命名：资料账本 / 接入与高级' : '命名：我的资料 / 系统接入'}
          </button>
          <button type="button" class="proto-toggle-btn${state.scenario !== 'local' ? ' is-on' : ''}" data-action="cycleScenario" data-testid="toggle-scenario">
            ${scenarioLabel[state.scenario]}
          </button>
          <button type="button" class="proto-toggle-btn" data-action="toggleRail" data-testid="toggle-rail">
            ${state.rail ? '56px 窄轨' : '244px 展开'}
          </button>
          <button type="button" class="proto-toggle-btn" data-action="toggleTheme" data-testid="toggle-theme">
            ${state.dark ? '暗色' : '亮色'}
          </button>
        </div>
      </div>
      <div style="padding:5px 14px;font-size:12px;color:var(--ink-secondary);background:var(--bg-sidebar);border-bottom:1px solid var(--border-l1);flex:none" data-testid="scheme-caption">
        ${esc(schemeDesc[state.scheme])}
      </div>
      <div class="app-frame">
        ${renderSidebar()}
        ${renderMain()}
      </div>
      ${renderMobile4Nav()}
      ${renderSystemSettingsModal()}
    </div>`
  }

  root.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]')
    if (!target) return
    const action = target.dataset.action
    const val = target.dataset.val ?? ''
    if (action === 'scheme') switchScheme(val as SchemeId)
    else if (action === 'openBrandWall') {
      state.page = state.page === 'brand-wall' ? (state.scheme === 'V10' ? 'v10-hub' : 'ledger') : 'brand-wall'
      render()
    } else if (action === 'pickLogo') { state.logo = val as LogoId; render() }
    else if (action === 'brandLabel') { state.brandLabel = val as BrandLabelId; render() }
    else if (action === 'toggleNaming') {
      state.namingPack = state.namingPack === 'ledger-advanced' ? 'mydata-system' : 'ledger-advanced'
      render()
    } else if (action === 'cycleScenario') {
      state.scenario = state.scenario === 'local' ? 'hybrid-alert' : state.scenario === 'hybrid-alert' ? 'cold-empty' : 'local'
      state.quarantineResolved = false
      render()
    } else if (action === 'loadDemoScenario') { state.scenario = 'local'; render() }
    else if (action === 'toggleRail') { state.rail = !state.rail; render() }
    else if (action === 'toggleTheme') { state.dark = !state.dark; render() }
    else if (action === 'nav') { state.page = (target.dataset.page as PageId) ?? 'home'; state.deepLinkOrigin = null; render() }
    else if (action === 'openSession') { state.page = 'session'; state.sessionTitle = target.dataset.title ?? '新会话'; state.deepLinkOrigin = null; render() }
    else if (action === 'deepLinkRules') openDeepLinkToRules(target.dataset.origin ?? '当前单子', target.dataset.arch)
    else if (action === 'returnOrigin') {
      const dest = state.deepLinkOrigin?.targetPage ?? 'home'
      state.deepLinkOrigin = null
      state.page = dest
      render()
    } else if (action === 'openIntegrationsFromLedger') openIntegrations('connect', true)
    else if (action === 'openIntegrationsIt') openIntegrations('it', true)
    else if (action === 'docFilter') { state.docFilter = val as DocFilter; render() }
    else if (action === 'selectArch') { state.archetypeId = target.dataset.id ?? state.archetypeId; state.rulesSavedToast = false; render() }
    else if (action === 'rulesView') { state.rulesView = val as RulesViewId; render() }
    else if (action === 'pickStep') { state.activeStepIdx = Number(target.dataset.idx) || 0; render() }
    else if (action === 'toggleClause') {
      const cid = target.dataset.id ?? ''
      if (cid) state.clauseToggles[cid] = !state.clauseToggles[cid]
      render()
    } else if (action === 'saveRules') {
      state.savedCustomArchIds[state.archetypeId] = true
      state.rulesSavedToast = true
      render()
    } else if (action === 'resetRules') {
      state.floorPct = String(V11_DATA.primaryQuote.floorMarginBps / 100)
      state.targetPct = String(V11_DATA.primaryQuote.targetMarginBps / 100)
      delete state.savedCustomArchIds[state.archetypeId]
      state.rulesSavedToast = false
      render()
    } else if (action === 'integPerspective') { state.integPerspective = val as IntegPerspective; render() }
    else if (action === 'itSubTab') { state.itSubTab = val as ItSubTab; render() }
    else if (action === 'cLeaf') { state.cLeaf = val as SchemeCLeaf; render() }
    else if (action === 'v10Tab') { state.v10Tab = val as V10Tab; render() }
    else if (action === 'toggleOffline') { state.offlineCache = !state.offlineCache; render() }
    else if (action === 'toggleOffice') { ev.preventDefault(); state.officeExpanded = !state.officeExpanded; render() }
    else if (action === 'toggleVendorBrief') { state.vendorBriefOpen = !state.vendorBriefOpen; state.vendorBriefCopied = false; render() }
    else if (action === 'copyVendorBrief') { state.vendorBriefCopied = true; render() }
    else if (action === 'probeWizard') { state.wizardProbed = true; state.wizardCommitted = false; render() }
    else if (action === 'enableHybrid') { state.scenario = 'hybrid-alert'; state.quarantineResolved = true; state.wizardCommitted = true; render() }
    else if (action === 'resolveQuarantine') { state.quarantineResolved = true; render() }
    else if (action === 'refresh') {
      state.refreshState = 'done'
      render()
      setTimeout(() => { state.refreshState = 'idle'; render() }, 1400)
    } else if (action === 'openSystemSettings') { state.systemSettingsOpen = true; render() }
    else if (action === 'closeModal' && ev.target === target) { state.systemSettingsOpen = false; render() }
    else if (action === 'closeModalBtn') { state.systemSettingsOpen = false; render() }
  })

  root.addEventListener('input', (ev) => {
    const input = ev.target as HTMLInputElement | null
    const field = input?.dataset?.input
    if (!field) return
    if (field === 'floorPct') { state.floorPct = input.value; state.rulesSavedToast = false; render() }
    else if (field === 'targetPct') { state.targetPct = input.value; state.rulesSavedToast = false; render() }
  })

  render()
}
