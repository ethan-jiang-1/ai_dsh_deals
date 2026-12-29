/**
 * V10 Single-File Offline HTML Prototype runtime.
 * Directly consumes real `deals-workspace/生意管家/` data and real `quote-core.ts` BigInt math.
 * Zero external requests; zero private host paths.
 */
import { V10_DATA } from './generated-data.ts'
import {
  evaluateSingleQuote,
  formatBpsBig,
  formatWanFromCents,
  parsePercentInputToBps,
  type QuoteCalcInput,
} from './quote-core.ts'

type Mode = 'v10' | 'v9'
type NavName = '管家设置' | '资料与规程' | '资料与设置'
type TabMode = '3' | '4'
type MultiSourcePlan = 'planA' | 'planB'
type MainView = 'session' | 'hub' | 'home'

interface State {
  mode: Mode
  navName: NavName
  tabMode: TabMode
  multiSource: boolean
  multiSourcePlan: MultiSourcePlan
  dark: boolean
  view: MainView
  hubTab: 'sources' | 'lineage' | 'rules' | 'advanced'
  deepLinkFrom: string | null
  menuOpen: boolean
  sourcePopOpen: boolean
  rightbarOpen: boolean
  settingsOpen: boolean
  settingsTab: string
  draft: string
  excludedSources: string[]
  selectedArchId: string
  floorPct: string
  targetPct: string
  advancePct: string
  refreshNote: string
  toast: { text: string; warn: boolean } | null
  pickerKind: null | 'anchor' | 'archetype'
}

const state: State = {
  mode: 'v10',
  navName: '管家设置',
  tabMode: '3',
  multiSource: false,
  multiSourcePlan: 'planA',
  dark: true,
  view: 'session',
  hubTab: 'sources',
  deepLinkFrom: null,
  menuOpen: false,
  sourcePopOpen: false,
  rightbarOpen: false,
  settingsOpen: false,
  settingsTab: 'general',
  draft: '',
  excludedSources: [],
  selectedArchId: 'fixed-delivery',
  floorPct: '12',
  targetPct: '18',
  advancePct: '20',
  refreshNote: '',
  toast: null,
  pickerKind: null,
}

let toastTimer: number | null = null
let rootEl: HTMLElement | null = null

const ICON_SVG: Record<string, string> = {
  book: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4.5A2 2 0 0 1 6 2.5h9.5v14H6a2 2 0 0 0-2 2z"/><path d="M6 16.5h9.5"/></svg>',
  gear: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="2.6"/><path d="M10 2.8v1.8M10 15.4v1.8M2.8 10h1.8M15.4 10h1.8M4.9 4.9l1.3 1.3M13.8 13.8l1.3 1.3M15.1 4.9l-1.3 1.3M6.2 13.8l-1.3 1.3"/></svg>',
  sliders: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 6h14M3 14h14"/><circle cx="7" cy="6" r="2" fill="var(--bg-sidebar)"/><circle cx="13" cy="14" r="2" fill="var(--bg-sidebar)"/></svg>',
  plus: '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 4v12M4 10h12"/></svg>',
  lock: '<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>',
  sidebar: '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3.5" width="14" height="13" rx="2"/><path d="M12.5 3.5v13"/></svg>',
  send: '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 15V5M5.5 9.5 10 5l4.5 4.5"/></svg>',
  bolt: '<svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="M11.5 2 4.5 11h5l-1 7 7-9h-5l1-7z"/></svg>',
  folder: '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4l1.8 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"/></svg>',
  doc: '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 2.5h6.5L15 6v11.5H5z"/><path d="M11.5 2.5V6H15"/></svg>',
  calc: '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="2.5" width="12" height="15" rx="2"/><path d="M7 6h6M7 10h2M11 10h2M7 13.5h2M11 13.5h2"/></svg>',
  close: '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m5 5 10 10M15 5 5 15"/></svg>',
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function showToast(text: string, warn = false): void {
  state.toast = { text, warn }
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  render()
  toastTimer = window.setTimeout(() => {
    state.toast = null
    toastTimer = null
    render()
  }, 3200)
}

function computePrimaryQuoteSim() {
  const q = V10_DATA.primaryQuote
  const floorRes = parsePercentInputToBps(state.floorPct)
  const targetRes = parsePercentInputToBps(state.targetPct)
  const advRes = parsePercentInputToBps(state.advancePct)
  const floorMarginBps = floorRes.ok ? floorRes.value : q.floorMarginBps
  const targetMarginBps = targetRes.ok ? targetRes.value : q.targetMarginBps
  const advanceRatioBps = advRes.ok ? advRes.value : q.inputs.advanceRatioBps

  const input: QuoteCalcInput = {
    ...q.inputs,
    advanceRatioBps,
  }
  const rules = {
    vatRateBps: q.inputs.vatRateBps,
    annualCapitalRateBps: q.inputs.annualCapitalRateBps,
    warrantyRateBps: q.inputs.warrantyRateBps,
    surchargeRateBps: q.inputs.surchargeRateBps,
    floorMarginBps,
    targetMarginBps,
    maxStandardWarrantyYears: 1,
    fundingDaysAlert: 90,
    minAdvanceRatioBps: 3000,
    scopeClarityRequired: true,
  }
  const res = evaluateSingleQuote(input, rules)
  return {
    trueMarginText: formatBpsBig(res.costs.grossMarginBps),
    floorPriceText: res.floor.priceCents !== null ? formatWanFromCents(Number(res.floor.priceCents)) : '无有限解',
    verdictText: res.verdict,
    verdictTone: res.verdict === '能接' ? 'is-ok' : res.verdict === '有条件接' ? 'is-warn' : 'is-bad',
    floorMarginBps,
    targetMarginBps,
  }
}

function getActiveSources(): Array<{ id: string; label: string; desc: string }> {
  const list = [{ id: 'local', label: '本机资料文件夹', desc: `${V10_DATA.fileCounts.tables} 张账表 · ${V10_DATA.fileCounts.docs} 份纪要` }]
  if (state.multiSource) {
    list.push({ id: 'yonyou', label: '用友财务（只读）', desc: '应收余额与回款对账快照' })
  }
  return list
}

function renderProtoBar(): string {
  return `
  <div class="proto-bar" data-testid="proto-control-bar">
    <span class="proto-brand">V10 <span class="proto-pill-tag">原型</span></span>
    <div class="proto-group">
      <button type="button" class="proto-btn ${state.mode === 'v10' ? 'is-on' : ''}" data-action="mode" data-val="v10">V10 推荐</button>
      <button type="button" class="proto-btn is-warn ${state.mode === 'v9' ? 'is-on' : ''}" data-action="mode" data-val="v9">V9 现状</button>
    </div>
    <div class="proto-group">
      <span class="proto-group-label">命名</span>
      ${(['管家设置', '资料与规程', '资料与设置'] as const).map((name) =>
        `<button type="button" class="proto-btn ${state.navName === name ? 'is-on' : ''}" data-action="navName" data-val="${name}">${name}</button>`
      ).join('')}
    </div>
    <div class="proto-group">
      <button type="button" class="proto-btn ${state.tabMode === '3' ? 'is-on' : ''}" data-action="tabMode" data-val="3">3 Tab</button>
      <button type="button" class="proto-btn ${state.tabMode === '4' ? 'is-on' : ''}" data-action="tabMode" data-val="4">4 Tab</button>
    </div>
    <div class="proto-group">
      <button type="button" class="proto-btn ${!state.multiSource ? 'is-on' : ''}" data-action="multiSource" data-val="0">仅本机</button>
      <button type="button" class="proto-btn ${state.multiSource ? 'is-on' : ''}" data-action="multiSource" data-val="1">已连用友</button>
    </div>
    ${state.mode === 'v10' && state.multiSource ? `
      <div class="proto-group">
        <button type="button" class="proto-btn ${state.multiSourcePlan === 'planA' ? 'is-on' : ''}" data-action="multiPlan" data-val="planA">收入+</button>
        <button type="button" class="proto-btn ${state.multiSourcePlan === 'planB' ? 'is-on' : ''}" data-action="multiPlan" data-val="planB">幽灵钮</button>
      </div>
    ` : ''}
    <span class="proto-spacer"></span>
    <button type="button" class="proto-jump ${state.view === 'hub' ? 'is-active' : ''}" data-action="jump" data-val="hub">反馈1</button>
    <button type="button" class="proto-jump ${state.view === 'session' ? 'is-active' : ''}" data-action="jump" data-val="session">反馈2</button>
    <button type="button" class="proto-jump ${state.settingsOpen ? 'is-active' : ''}" data-action="openSettings">设置弹窗</button>
    <button type="button" class="proto-jump ${state.view === 'home' ? 'is-active' : ''}" data-action="jump" data-val="home">眼前生意</button>
    <button type="button" class="proto-jump" data-action="toggleTheme">${state.dark ? '☀' : '☾'}</button>
  </div>`
}

function renderSidebar(): string {
  const showV10SecondNav = state.mode === 'v10'
  return `
  <aside class="sidebar" aria-label="侧栏导航">
    <div class="sb-brand">
      <div class="sb-brand-left">${ICON_SVG.book}<span>生意管家</span></div>
      <button type="button" class="sb-collapse-icon" aria-label="收起侧边栏">${ICON_SVG.sidebar}</button>
    </div>
    <div class="sb-action-row">
      <button type="button" class="sb-new-btn" data-action="jump" data-val="session">${ICON_SVG.plus}<span>新会话</span></button>
      <button type="button" class="sb-bolt-btn" aria-label="经营速启" data-action="toast" data-val="经营速启：可发起周巡检或快速核对一单报价">${ICON_SVG.bolt}</button>
    </div>
    <nav class="sb-panellist" aria-label="全局面板" data-testid="sidebar-panellist">
      <button type="button" class="sb-nav-item ${state.view === 'home' ? 'is-active' : ''}" data-action="jump" data-val="home" data-testid="nav-home">
        ${ICON_SVG.book}
        <span class="sb-nav-label">眼前生意</span>
      </button>
      ${showV10SecondNav ? `
      <button type="button" class="sb-nav-item ${state.view === 'hub' ? 'is-active' : ''}" data-action="navHub" data-testid="nav-config-hub">
        ${ICON_SVG.sliders}
        <span class="sb-nav-label">${esc(state.navName)}</span>
        ${state.multiSource ? '<span class="sb-nav-dot" title="用友财务为演示预览连接"></span>' : '<span class="sb-nav-new-tag">V10</span>'}
      </button>` : ''}
    </nav>
    <div class="sb-scroll">
      <div class="sb-ws-head">
        <span>工作区</span>
        <span class="sb-ws-tools">⌕ ⇌ ＋</span>
      </div>
      <div class="sb-folder">${ICON_SVG.folder}<span>deals-workspace</span></div>
      <button type="button" class="sb-session-row ${state.view === 'session' ? 'is-active' : ''}" data-action="jump" data-val="session">
        <span class="sb-glyph is-quote">报</span>
        <span class="sb-session-title">江北机场报价能否承接评估</span>
        <span class="sb-session-age">1分钟</span>
      </button>
      <button type="button" class="sb-session-row" data-action="jump" data-val="session">
        <span class="sb-glyph is-ask">问</span>
        <span class="sb-session-title">江北机场报价可行性评估</span>
        <span class="sb-session-age">50分钟</span>
      </button>
      <button type="button" class="sb-session-row" data-action="jump" data-val="home">
        <span class="sb-glyph is-quote">报</span>
        <span class="sb-session-title">岚山港设备数字孪生比价</span>
        <span class="sb-session-age">2小时</span>
      </button>
    </div>
    <div class="sb-foot">
      ${state.mode === 'v9' ? `
      <button type="button" class="v9-ledger-dock" data-action="navHub" data-testid="v9-ledger-dock">
        ${ICON_SVG.sliders}
        <span class="v9-dock-body">
          <span class="v9-dock-title"><span>资料与规程</span><span class="v9-ro-chip">只读</span></span>
          <span class="v9-dock-sub">${V10_DATA.fileCounts.tables} 张账表 · ${V10_DATA.fileCounts.docs} 份纪要</span>
        </span>
      </button>` : ''}
      <button type="button" class="sb-settings-btn" data-action="openSettings" data-testid="sidebar-settings-btn">
        ${ICON_SVG.gear}
        <span>设置</span>
      </button>
    </div>
  </aside>`
}

function renderComposerPopover(): string {
  if (!state.menuOpen) return ''
  if (state.mode === 'v9') {
    return `
    <div class="popover" role="menu" data-testid="v9-quick-menu">
      <div class="pop-sec">
        <div class="pop-sec-title">快捷命令（旧版露出斜杠命令）</div>
        <button type="button" class="pop-item" data-action="insertDraft" data-val="请做一次全盘经营只读巡检">
          <span class="pop-item-body"><strong>/deals-weekly</strong><span>预填全盘经营只读巡检草稿</span></span>
        </button>
        <button type="button" class="pop-item" data-action="openRightbar">
          <span class="pop-item-body"><strong>/sandbox</strong><span>展开右栏报价底线试算台</span></span>
        </button>
      </div>
      <div class="pop-sec">
        <div class="pop-sec-title">账本对象（与 @ 重复）</div>
        <button type="button" class="pop-item" data-action="insertDraft" data-val="@江北机场（BJ-2026-1201） ">
          <span class="pop-item-body"><strong>江北机场智慧运维一期</strong><span class="pop-code">BJ-2026-1201</span></span>
        </button>
      </div>
    </div>`
  }

  const sources = getActiveSources()
  const showSourcesInPlus = state.multiSource && state.multiSourcePlan === 'planA'
  return `
  <div class="popover" role="menu" data-testid="v10-plus-menu">
    ${showSourcesInPlus ? `
    <div class="pop-sec">
      <div class="pop-sec-title">本次提问参考资料（默认全选）</div>
      ${sources.map((src) => {
        const checked = !state.excludedSources.includes(src.id)
        return `
        <button type="button" class="pop-item" data-action="toggleSource" data-val="${src.id}">
          <span class="pop-check ${checked ? 'is-on' : ''}">${checked ? '✓' : ''}</span>
          <span class="pop-item-body"><strong>${esc(src.label)}</strong><span>${esc(src.desc)}</span></span>
        </button>`
      }).join('')}
    </div>` : ''}
    <div class="pop-sec">
      <button type="button" class="pop-item" data-action="toast" data-val="已调用原生文件选择（支持合同、报价表与会议纪要）">
        ${ICON_SVG.folder}
        <span class="pop-item-body"><strong>添加文件或图片</strong><span>上传本轮参考材料，不改动公司账表</span></span>
      </button>
    </div>
    <div class="pop-sec">
      <div class="pop-sec-title">常用经营动作</div>
      <button type="button" class="pop-item" data-action="insertDraft" data-val="帮我做一次全盘经营只读巡检：先看本季目标差口、卡单风险和逾期回款。" data-testid="plus-action-weekly">
        ${ICON_SVG.doc}
        <span class="pop-item-body"><strong>做一次全盘经营巡检</strong><span>直接填入巡检提问草稿</span></span>
      </button>
      <button type="button" class="pop-item" data-action="openRightbar" data-testid="plus-action-sandbox">
        ${ICON_SVG.calc}
        <span class="pop-item-body"><strong>打开报价底线试算</strong><span>在右侧边栏展开报价试算台</span></span>
      </button>
    </div>
    <div class="pop-sec">
      <div class="pop-sec-title">引用账本与规程</div>
      <button type="button" class="pop-item" data-action="openPicker" data-val="anchor">
        ${ICON_SVG.book}
        <span class="pop-item-body"><strong>引用一单商机 / 报价…</strong><span>等价直接输入 @</span></span>
      </button>
      <button type="button" class="pop-item" data-action="openPicker" data-val="archetype">
        ${ICON_SVG.sliders}
        <span class="pop-item-body"><strong>选择审单规程…</strong><span>按 7 类生意口径核查</span></span>
      </button>
    </div>
  </div>`
}

function renderSourceGhostPopover(): string {
  if (!state.sourcePopOpen || !(state.mode === 'v10' && state.multiSource && state.multiSourcePlan === 'planB')) return ''
  const sources = getActiveSources()
  return `
  <div class="popover" role="menu" data-testid="v10-source-ghost-popover" style="left:46px;width:276px;">
    <div class="pop-sec">
      <div class="pop-sec-title">本次提问参考资料</div>
      ${sources.map((src) => {
        const checked = !state.excludedSources.includes(src.id)
        return `
        <button type="button" class="pop-item" data-action="toggleSource" data-val="${src.id}">
          <span class="pop-check ${checked ? 'is-on' : ''}">${checked ? '✓' : ''}</span>
          <span class="pop-item-body"><strong>${esc(src.label)}</strong><span>${esc(src.desc)}</span></span>
        </button>`
      }).join('')}
    </div>
  </div>`
}

function renderPickerPopover(): string {
  if (!state.pickerKind) return ''
  if (state.pickerKind === 'anchor') {
    return `
    <div class="popover" role="listbox" data-testid="v10-picker-anchor">
      <div class="pop-sec">
        <div class="pop-sec-title">选择要引用的商机 / 报价</div>
        ${V10_DATA.deals.slice(0, 5).map((d) => `
        <button type="button" class="pop-item" data-action="insertDraft" data-val="@${esc(d.name)}（${esc(d.quoteId || d.id)}） ">
          <span class="pop-item-body"><strong>${esc(d.name)}</strong><span>${esc(d.stage)} · ${esc(d.id)}</span></span>
        </button>`).join('')}
      </div>
    </div>`
  }
  return `
  <div class="popover" role="listbox" data-testid="v10-picker-archetype">
    <div class="pop-sec">
      <div class="pop-sec-title">选择审单规程（7 类生意）</div>
      ${V10_DATA.archetypes.slice(0, 5).map((a) => `
      <button type="button" class="pop-item" data-action="insertDraft" data-val="按「${esc(a.code)} ${esc(a.nameZh)}」规程核查：">
        <span class="pop-item-body"><strong>${esc(a.code)} ${esc(a.nameZh)}</strong><span>${esc(a.summaryZh)}</span></span>
      </button>`).join('')}
    </div>
  </div>`
}

function renderSessionView(): string {
  const q = V10_DATA.primaryQuote
  const sim = computePrimaryQuoteSim()
  const activeCount = getActiveSources().filter((s) => !state.excludedSources.includes(s.id)).length
  const excludedObjs = getActiveSources().filter((s) => state.excludedSources.includes(s.id))
  return `
  <header class="topbar">
    <div class="topbar-title">
      <h1>江北机场报价能否承接评估</h1>
      <div class="topbar-tabs">
        <button type="button" class="topbar-tab is-active">对话</button>
        <button type="button" class="topbar-tab" data-action="openRightbar">决策研判</button>
      </div>
    </div>
    <button type="button" class="topbar-anchor" data-action="openRightbar">${esc(q.quoteId)}</button>
  </header>
  <div class="session-scroll">
    <div class="session-inner">
      <div class="msg-user">江北机场智慧运维一期（${esc(q.quoteId)}）首版报价 ${formatWanFromCents(q.inputs.quoteAmountCents)}，帮我看能不能接、卡在哪些条件。</div>
      <div class="msg-ai">
        <div class="msg-ai-head">
          <span class="badge ${sim.verdictTone}">${esc(sim.verdictText)}</span>
          <span>已校验报价单与合同原件 · 数据截止 ${esc(V10_DATA.asOf)}</span>
        </div>
        <div class="msg-ai-kpis">
          <div class="kpi-mini"><span>首版报价</span><strong>${formatWanFromCents(q.inputs.quoteAmountCents)}</strong></div>
          <div class="kpi-mini"><span>真实净毛利</span><strong class="${sim.verdictTone === 'is-bad' ? 'is-bad' : ''}">${esc(sim.trueMarginText)}</strong></div>
          <div class="kpi-mini"><span>底线价（${(sim.floorMarginBps / 100).toFixed(1)}%）</span><strong>${esc(sim.floorPriceText)}</strong></div>
          <div class="kpi-mini"><span>首付 / 账期</span><strong>${q.inputs.advanceRatioBps / 100}% / ${q.inputs.fundingDays}天</strong></div>
        </div>
        <p style="margin:0;color:var(--ink-2);">按当前全成本（含税费、质保备品与垫资资金成本）计算，这单<strong>低于底线毛利</strong>。建议优先谈：① 把首付比例提到 30% 以上；② 缩短 180 天账期或上调报价至底线价以上。</p>
        <div class="msg-meta">
          <span>用量 19.5K tok · 22:39</span>
          <span>只读校验，未改任何原件</span>
        </div>
      </div>
    </div>
  </div>
  <div class="composer-area">
    <div class="composer-wrap">
      <div class="composer-box">
        ${renderComposerPopover()}
        ${renderSourceGhostPopover()}
        ${renderPickerPopover()}
        ${excludedObjs.length > 0 && state.mode === 'v10' ? `
        <div class="composer-chips" data-testid="v10-excluded-chips">
          ${excludedObjs.map((src) => `
          <span class="excluded-chip">本次已排除：${esc(src.label)} <button type="button" aria-label="恢复 ${esc(src.label)}" data-action="toggleSource" data-val="${src.id}">×</button></span>`).join('')}
        </div>` : ''}
        <textarea class="composer-input" id="composer-input" placeholder="问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要…" rows="2">${esc(state.draft)}</textarea>
        <div class="composer-row">
          <div class="composer-left">
            <button type="button" class="composer-add" data-action="togglePlus" aria-label="添加文件或调用指令" aria-expanded="${state.menuOpen && state.mode === 'v10'}" data-testid="composer-plus-btn">${ICON_SVG.plus}</button>
            ${state.mode === 'v9' ? `
            <span class="v9-redbox" data-testid="v9-redbox">
              <button type="button" class="v9-dead-pill" data-action="v9DeadPill" data-testid="v9-dead-readonly">${ICON_SVG.lock}<span>只读保护</span></button>
              <button type="button" class="v9-quick-btn" data-action="toggleV9Quick" data-testid="v9-quick-btn">${ICON_SVG.book}<span>快捷</span></button>
            </span>` : (state.multiSource && state.multiSourcePlan === 'planB' ? `
            <button type="button" class="v10-ghost-btn" data-action="toggleSourcePop" data-testid="v10-source-ghost-btn">资料源 (${activeCount}) ⌄</button>` : '')}
          </div>
          <div class="composer-right">
            <button type="button" class="${state.mode === 'v9' ? 'v9-companion-box' : `v10-ghost-btn ${state.rightbarOpen ? 'is-on' : ''}`}" data-action="openRightbar" data-testid="composer-companion-btn">${ICON_SVG.sidebar}<span>伴读台</span></button>
            <button type="button" class="model-chip" data-action="toast" data-val="原生模型选择器（未改动）">
              <span class="model-num">1214</span>
              <span>DeepSeek-V4.1-Flash High ⌄</span>
            </button>
            <button type="button" class="send-btn" aria-label="发送消息" data-action="sendDraft">${ICON_SVG.send}</button>
          </div>
        </div>
      </div>
      <div class="composer-note">
        ${state.mode === 'v10'
          ? '<span>提示：默认态彻底移除伪按钮「只读保护」与重复「快捷」，只读承诺上移至页头徽标；所有常用经营动作已并入原生 ( + )。</span>'
          : '<span>V9 现状复现：红框内「只读保护」长得像下拉按钮却点不动，「快捷」与左侧原生 ( + ) 功能撞车。</span>'}
      </div>
    </div>
  </div>`
}

function renderSourcesContent(includeLineage: boolean): string {
  const apps = [
    { id: 'yonyou', glyph: '用', color: '#dc2626', title: '用友财务', desc: '只读核对科目余额与逾期应收', installed: state.multiSource },
    { id: 'feishu', glyph: '飞', color: '#2563eb', title: '飞书文档与审批', desc: '只读提取会议纪要与报价审批流', installed: false },
    { id: 'wecom', glyph: '企', color: '#059669', title: '企业微信', desc: '只读拉取客户沟通记录摘要', installed: false },
  ]
  return `
  <div class="card hero-source-card">
    <div class="hero-source-left">
      <div class="source-glyph">${ICON_SVG.folder}</div>
      <div>
        <div style="font-weight:650;font-size:14.5px;">本机资料文件夹（当前主来源）</div>
        <div style="font-size:12.5px;color:var(--ink-2);margin-top:2px;">deals-workspace/生意管家 · 已读取 ${V10_DATA.fileCounts.tables} 张账表 · ${V10_DATA.fileCounts.docs} 份纪要 · ${V10_DATA.fileCounts.snapshots} 份周快照</div>
      </div>
    </div>
    <span class="badge is-ok">${ICON_SVG.lock}只读保护中</span>
  </div>
  <div style="display:grid;gap:10px;">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
      <strong style="font-size:13.5px;">可选办公软件（只读接入）</strong>
      <span style="font-size:12px;color:var(--ink-3);">未接入也可正常使用；已接入 ${state.multiSource ? '1' : '0'} 项</span>
    </div>
    <div class="connector-grid">
      ${apps.map((a) => `
      <div class="conn-card ${a.installed ? '' : 'is-quiet'}">
        <div class="conn-card-top">
          <span class="conn-icon" style="background:${a.color};">${a.glyph}</span>
          <span class="badge ${a.installed ? 'is-ok' : ''}">${a.installed ? '已连接（预览）' : '未安装'}</span>
        </div>
        <strong>${a.title}</strong>
        <span style="font-size:12px;color:var(--ink-2);">${a.desc}</span>
        <button type="button" class="btn" ${a.id === 'yonyou' ? 'data-action="toggleMultiSourceBtn"' : 'disabled'}>${a.id === 'yonyou' ? (a.installed ? '断开预览' : '模拟连接预览') : '未安装'}</button>
      </div>`).join('')}
    </div>
  </div>
  ${includeLineage ? `
  <div class="card" style="display:grid;gap:12px;">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
      <strong style="font-size:14px;">已读资料清单（${V10_DATA.files.length} 份）</strong>
      <span style="font-size:12px;color:var(--ink-3);">数据截止 ${esc(V10_DATA.asOf)} · 仅供只读核查</span>
    </div>
    <div class="file-table">
      ${V10_DATA.files.slice(0, 8).map((f) => `
      <div class="file-row">
        <span>${esc(f.label)}</span>
        <code>${esc(f.path)}</code>
      </div>`).join('')}
    </div>
  </div>` : ''}`
}

function renderLineageContent(): string {
  return `
  <div class="kpi-grid-4">
    <div class="card"><div style="font-size:12px;color:var(--ink-3);">经营账表</div><strong style="font-size:24px;">${V10_DATA.fileCounts.tables}</strong></div>
    <div class="card"><div style="font-size:12px;color:var(--ink-3);">沟通纪要与原件</div><strong style="font-size:24px;">${V10_DATA.fileCounts.docs}</strong></div>
    <div class="card"><div style="font-size:12px;color:var(--ink-3);">周快照与规则</div><strong style="font-size:24px;">${V10_DATA.fileCounts.snapshots + 1}</strong></div>
    <div class="card"><div style="font-size:12px;color:var(--ink-3);">数据来源</div><strong style="font-size:24px;">${state.multiSource ? 2 : 1}</strong></div>
  </div>
  <div class="card" style="display:grid;gap:8px;">
    <strong>已校验文件清单</strong>
    <div class="file-table">
      ${V10_DATA.files.map((f) => `
      <div class="file-row">
        <span>${esc(f.label)}</span>
        <code>${esc(f.path)}</code>
      </div>`).join('')}
    </div>
  </div>`
}

function renderRulesContent(): string {
  const arch = V10_DATA.archetypes.find((a) => a.id === state.selectedArchId) ?? V10_DATA.archetypes[0]
  const sim = computePrimaryQuoteSim()
  return `
  <div class="card">
    <div class="arch-chips">
      ${V10_DATA.archetypes.map((a) => `
      <button type="button" class="arch-chip ${a.id === state.selectedArchId ? 'is-active' : ''}" data-action="selectArch" data-val="${esc(a.id)}">${esc(a.code)} · ${esc(a.nameZh)}</button>`).join('')}
    </div>
    <div class="rules-split">
      <div style="display:grid;gap:12px;">
        <div>
          <strong style="font-size:15px;">${esc(arch.code)} · ${esc(arch.nameZh)}</strong>
          <p style="margin:4px 0 0;font-size:12.5px;color:var(--ink-2);">${esc(arch.summaryZh)}</p>
        </div>
        <div class="field-grid">
          <div class="field">
            <label for="f-floor">底线净毛利（%）</label>
            <input id="f-floor" type="text" value="${esc(state.floorPct)}" data-rule="floorPct">
          </div>
          <div class="field">
            <label for="f-target">目标净毛利（%）</label>
            <input id="f-target" type="text" value="${esc(state.targetPct)}" data-rule="targetPct">
          </div>
          <div class="field">
            <label for="f-adv">最低首付比例（%）</label>
            <input id="f-adv" type="text" value="${esc(state.advancePct)}" data-rule="advancePct">
          </div>
          <div class="field">
            <label>唯一规程编码（可口头报给管家）</label>
            <input type="text" value="${esc(arch.slug)}" readonly>
          </div>
        </div>
      </div>
      <div class="card" style="background:var(--bg-elevated);display:grid;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:13px;">江北机场试算实时预览</strong>
          <span class="badge ${sim.verdictTone}">${esc(sim.verdictText)}</span>
        </div>
        <div style="font-size:12.5px;color:var(--ink-2);">真净毛利（整数 BigInt 实算）：<strong style="color:var(--ink-1);">${esc(sim.trueMarginText)}</strong></div>
        <div style="font-size:12.5px;color:var(--ink-2);">新底线报价：<strong style="color:var(--ink-1);">${esc(sim.floorPriceText)}</strong></div>
        <div style="font-size:11.5px;color:var(--ink-3);">注：原型仅做本地演示预览，不会写入你的工作区。</div>
      </div>
    </div>
  </div>`
}

function renderAdvancedContent(): string {
  return `
  <div class="card" style="display:grid;gap:10px;">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
      <strong>高级接入与只读防线</strong>
      <span class="badge is-ok">默认拒绝写入与外发</span>
    </div>
    <p style="margin:0;font-size:13px;color:var(--ink-2);">日常老板无需打开此页；如需让 IT 接入自定义财务/合同系统，所有写接口均在进门处被统一拦截，并保持只读边界。</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn" data-action="toast" data-val="演练提示：原型不写入真实连接配置">展开用友只读演练示例</button>
      <button type="button" class="btn btn-ghost" data-action="toast" data-val="6 条安全自检均为只读拦截">查看只读拦截自检（6 项）</button>
    </div>
  </div>`
}

function renderHubView(): string {
  const tabs = state.tabMode === '3'
    ? [
      { id: 'sources', label: '资料来源与清单', count: String(V10_DATA.files.length) },
      { id: 'rules', label: '生意规矩' },
      { id: 'advanced', label: '高级接入' },
    ] as const
    : [
      { id: 'sources', label: '资料接入', count: String(state.multiSource ? 2 : 1) },
      { id: 'lineage', label: '已读资料', count: String(V10_DATA.files.length) },
      { id: 'rules', label: '生意规矩' },
      { id: 'advanced', label: '高级接入与预览' },
    ] as const

  const activeTab = state.tabMode === '3' && state.hubTab === 'lineage' ? 'sources' : state.hubTab

  return `
  <div class="hub-scroll" data-testid="deals-config-hub">
    <div class="hub-inner">
      ${state.mode === 'v9' ? `
      <div style="display:flex;align-items:center;gap:10px;padding-bottom:6px;border-bottom:1px solid var(--line-2);">
        <button type="button" class="btn" data-action="jump" data-val="home">← 返回眼前生意</button>
        <span style="font-size:12px;color:var(--warn-ink);">V9 现状：明明是常驻主面板，顶栏却保留假弹窗「← 返回」</span>
      </div>` : ''}
      ${state.mode === 'v10' && state.deepLinkFrom ? `
      <div class="context-return-strip" data-testid="context-return-strip">
        <span>从「${esc(state.deepLinkFrom)}」跳转来调整规程</span>
        <button type="button" class="btn" data-action="clearDeepLinkBack">← 返回刚才的商机</button>
      </div>` : ''}
      <div class="hub-head">
        <div>
          <div class="hub-head-title">
            <h2>${esc(state.navName)}</h2>
            <span class="badge is-ok">${ICON_SVG.lock}只读保护中 · 不改账表不外发</span>
          </div>
          <p>统一查看本机资料文件夹、已读文件清单、7 类生意底线规矩与可选只读连接；与左下角系统「设置」彻底分工。</p>
        </div>
        <div class="hub-head-actions">
          ${state.refreshNote ? `<span style="font-size:12px;color:var(--ok-ink);">${esc(state.refreshNote)}</span>` : ''}
          <button type="button" class="btn" data-action="refreshLedger">刷新账本</button>
        </div>
      </div>
      <div class="hub-tabs" role="tablist" data-testid="hub-tablist">
        ${tabs.map((tab) => `
        <button type="button" role="tab" aria-selected="${activeTab === tab.id}" class="hub-tab ${activeTab === tab.id ? 'is-active' : ''}" data-action="hubTab" data-val="${tab.id}" data-testid="hub-tab-${tab.id}">
          <span>${tab.label}</span>
          ${'count' in tab && tab.count ? `<span class="hub-tab-count">${tab.count}</span>` : ''}
        </button>`).join('')}
      </div>
      <div>
        ${activeTab === 'sources' ? renderSourcesContent(state.tabMode === '3') : ''}
        ${activeTab === 'lineage' ? renderLineageContent() : ''}
        ${activeTab === 'rules' ? renderRulesContent() : ''}
        ${activeTab === 'advanced' ? renderAdvancedContent() : ''}
      </div>
    </div>
  </div>`
}

function renderHomeView(): string {
  const f = V10_DATA.overview
  return `
  <header class="topbar">
    <div class="topbar-title">
      <h1>眼前生意盘</h1>
      <span style="font-size:12px;color:var(--ink-3);">${esc(V10_DATA.quarter)} · 截止 ${esc(V10_DATA.asOf)}</span>
    </div>
    <span class="badge is-ok">${ICON_SVG.lock}只读保护中</span>
  </header>
  <div class="hub-scroll">
    <div class="hub-inner">
      <div class="kpi-grid-4">
        <div class="card"><div style="font-size:12px;color:var(--ink-3);">本季目标</div><strong style="font-size:22px;">${formatWanFromCents(f.targetCents)}</strong></div>
        <div class="card"><div style="font-size:12px;color:var(--ink-3);">已签合同</div><strong style="font-size:22px;">${formatWanFromCents(f.signedCents)}</strong></div>
        <div class="card"><div style="font-size:12px;color:var(--ink-3);">距目标差口</div><strong style="font-size:22px;color:var(--warn-ink);">${formatWanFromCents(f.gapCents)}</strong></div>
        <div class="card"><div style="font-size:12px;color:var(--ink-3);">逾期应收</div><strong style="font-size:22px;color:var(--bad-ink);">${formatWanFromCents(f.overdueCents)}</strong></div>
      </div>
      <div class="deal-list">
        ${V10_DATA.deals.slice(0, 6).map((d) => `
        <div class="deal-row">
          <div class="deal-main">
            <div class="deal-name">
              <span>${esc(d.name)}</span>
              <span class="badge ${d.tone === 'danger' ? 'is-bad' : d.tone === 'warn' ? 'is-warn' : 'is-ok'}">${esc(d.stage)}</span>
            </div>
            <div class="deal-meta">${esc(d.id)}${d.amountCents ? ` · 商机 ${formatWanFromCents(d.amountCents)}` : ''}${d.quoteAmountCents ? ` · 首版报价 ${formatWanFromCents(d.quoteAmountCents)}` : ''}</div>
          </div>
          <div class="deal-actions">
            <button type="button" class="btn" data-action="deepLinkRule" data-val="${esc(d.name)}">调整这类生意规矩</button>
            <button type="button" class="btn btn-primary" data-action="jump" data-val="session">问管家</button>
          </div>
        </div>`).join('')}
      </div>
    </div>
  </div>`
}

function renderRightbar(): string {
  if (!state.rightbarOpen) return ''
  const sim = computePrimaryQuoteSim()
  return `
  <aside class="rightbar" data-testid="rightbar-companion">
    <div class="rb-head">
      <span>报价底线试算 · ${esc(V10_DATA.primaryQuote.quoteId)}</span>
      <button type="button" class="sb-collapse-icon" data-action="closeRightbar" aria-label="收起伴读台">${ICON_SVG.close}</button>
    </div>
    <div class="rb-body">
      <div class="card" style="display:grid;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:12px;color:var(--ink-3);">当前结论</span>
          <span class="badge ${sim.verdictTone}">${esc(sim.verdictText)}</span>
        </div>
        <strong style="font-size:22px;">${esc(sim.trueMarginText)}</strong>
        <span style="font-size:12px;color:var(--ink-2);">底线价 ${esc(sim.floorPriceText)}（底线毛利 ${state.floorPct}%）</span>
      </div>
      <div class="field">
        <label for="rb-adv">试算首付比例（%）</label>
        <input id="rb-adv" type="text" value="${esc(state.advancePct)}" data-rule="advancePct">
      </div>
      <div class="field">
        <label for="rb-floor">试算底线毛利（%）</label>
        <input id="rb-floor" type="text" value="${esc(state.floorPct)}" data-rule="floorPct">
      </div>
      <button type="button" class="btn btn-primary" data-action="insertDraft" data-val="按首付 ${state.advancePct}%、底线毛利 ${state.floorPct}% 试算：底线价 ${sim.floorPriceText}，结论「${sim.verdictText}」。请帮我写一条给客户的谈判回复。">把试算结果填入输入框</button>
    </div>
  </aside>`
}

function renderSettingsModal(): string {
  if (!state.settingsOpen) return ''
  const navItems = state.mode === 'v9'
    ? [
      { id: 'butler', label: '生意管家' },
      { id: 'general', label: '通用设置' },
      { id: 'models', label: '模型' },
      { id: 'presets', label: 'Agent 预设' },
      { id: 'remote', label: '远程连接' },
    ]
    : [
      { id: 'general', label: '通用设置' },
      { id: 'models', label: '模型' },
      { id: 'presets', label: 'Agent 预设' },
      { id: 'remote', label: '远程连接' },
    ]
  const active = navItems.some((n) => n.id === state.settingsTab) ? state.settingsTab : navItems[0].id
  return `
  <div class="modal-backdrop" data-action="closeSettingsBackdrop">
    <div class="settings-modal" role="dialog" aria-modal="true" aria-label="设置" data-testid="settings-modal">
      <div class="settings-nav">
        <h3>设置</h3>
        ${navItems.map((item) => `
        <button type="button" class="settings-nav-item ${active === item.id ? 'is-active' : ''}" data-action="settingsTab" data-val="${item.id}" data-testid="settings-nav-${item.id}">
          ${ICON_SVG.gear}<span>${item.label}</span>
        </button>`).join('')}
      </div>
      <div class="settings-pane">
        <div class="settings-pane-head">
          <strong style="font-size:15px;">${esc(navItems.find((n) => n.id === active)?.label ?? '')}</strong>
          <button type="button" class="sb-collapse-icon" data-action="closeSettings" aria-label="关闭设置">${ICON_SVG.close}</button>
        </div>
        ${active === 'butler' ? `
        <div class="card" style="display:grid;gap:10px;border-color:var(--warn-line);">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <strong>资料与规程（V9 现状二跳中转页）</strong>
            <span class="badge is-ok">只读保护中</span>
          </div>
          <p style="margin:0;font-size:12.5px;color:var(--ink-2);">占了系统设置首位，但点开还是得关掉弹窗跳回中间页，体验非常割裂。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" data-action="jumpFromSettings" data-val="sources">打开「资料与规程」→</button>
            <button type="button" class="btn" data-action="jumpFromSettings" data-val="lineage">已读资料</button>
            <button type="button" class="btn" data-action="jumpFromSettings" data-val="rules">生意规矩</button>
          </div>
        </div>
        <div class="kpi-grid-4" style="grid-template-columns:repeat(2,minmax(0,1fr));">
          <div class="card"><div style="font-size:12px;color:var(--ink-3);">经营账表</div><strong style="font-size:22px;">${V10_DATA.fileCounts.tables}</strong></div>
          <div class="card"><div style="font-size:12px;color:var(--ink-3);">沟通纪要</div><strong style="font-size:22px;">${V10_DATA.fileCounts.docs}</strong></div>
        </div>` : `
        <div>
          <div class="setting-row"><div><strong>界面语言</strong><div style="font-size:12px;color:var(--ink-3);">跟随系统 / 简体中文</div></div><span class="badge">简体中文</span></div>
          <div class="setting-row"><div><strong>外观主题</strong><div style="font-size:12px;color:var(--ink-3);">系统级外观（非生意规则）</div></div><button type="button" class="btn" data-action="toggleTheme">${state.dark ? '深色' : '浅色'}</button></div>
          <div class="setting-row"><div><strong>模型与凭据</strong><div style="font-size:12px;color:var(--ink-3);">当前默认：DeepSeek-V4.1-Flash</div></div><span class="badge is-ok">已继承</span></div>
          ${state.mode === 'v10' ? '<p style="margin:14px 0 0;font-size:12px;color:var(--ok-ink);">V10 效果：系统「设置」弹窗干净回归 4 项宿主设置，生意管家设置已独立放到左栏「眼前生意」正下方。</p>' : ''}
        </div>`}
      </div>
    </div>
  </div>`
}

function render(): void {
  if (!rootEl) return
  if (state.dark) document.body.setAttribute('data-ds-dark-theme', '')
  else document.body.removeAttribute('data-ds-dark-theme')

  rootEl.innerHTML = `
  ${renderProtoBar()}
  <div class="shell ${state.rightbarOpen ? '' : 'no-rightbar'}">
    ${renderSidebar()}
    <main class="main">
      ${state.view === 'session' ? renderSessionView() : ''}
      ${state.view === 'hub' ? renderHubView() : ''}
      ${state.view === 'home' ? renderHomeView() : ''}
    </main>
    ${renderRightbar()}
  </div>
  ${renderSettingsModal()}
  ${state.toast ? `<div class="toast ${state.toast.warn ? 'is-warn' : ''}" role="status">${esc(state.toast.text)}</div>` : ''}`
}

function bindEvents(): void {
  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (!target) return
    const btn = target.closest<HTMLElement>('[data-action]')
    if (!btn) {
      if ((state.menuOpen || state.sourcePopOpen || state.pickerKind) && !target.closest('.popover')) {
        state.menuOpen = false
        state.sourcePopOpen = false
        state.pickerKind = null
        render()
      }
      return
    }
    const action = btn.dataset.action
    const val = btn.dataset.val ?? ''
    if (action === 'closeSettingsBackdrop' && target !== btn) return

    switch (action) {
      case 'mode':
        state.mode = val === 'v9' ? 'v9' : 'v10'
        state.menuOpen = false
        state.sourcePopOpen = false
        state.pickerKind = null
        if (state.mode === 'v9') state.settingsTab = 'butler'
        else if (state.settingsTab === 'butler') state.settingsTab = 'general'
        break
      case 'navName':
        state.navName = (val as NavName) || '管家设置'
        break
      case 'tabMode':
        state.tabMode = val === '4' ? '4' : '3'
        if (state.tabMode === '3' && state.hubTab === 'lineage') state.hubTab = 'sources'
        break
      case 'multiSource':
        state.multiSource = val === '1'
        if (!state.multiSource) { state.excludedSources = []; state.sourcePopOpen = false }
        break
      case 'toggleMultiSourceBtn':
        state.multiSource = !state.multiSource
        if (!state.multiSource) { state.excludedSources = []; state.sourcePopOpen = false }
        break
      case 'multiPlan':
        state.multiSourcePlan = val === 'planB' ? 'planB' : 'planA'
        state.menuOpen = false
        state.sourcePopOpen = false
        break
      case 'toggleTheme':
        state.dark = !state.dark
        break
      case 'jump':
        state.view = (val as MainView) || 'session'
        state.deepLinkFrom = null
        state.menuOpen = false
        state.sourcePopOpen = false
        state.pickerKind = null
        break
      case 'navHub':
        state.view = 'hub'
        state.deepLinkFrom = null
        state.menuOpen = false
        break
      case 'hubTab':
        state.hubTab = val as State['hubTab']
        break
      case 'deepLinkRule':
        state.view = 'hub'
        state.hubTab = 'rules'
        state.deepLinkFrom = val
        break
      case 'clearDeepLinkBack':
        state.deepLinkFrom = null
        state.view = 'home'
        break
      case 'togglePlus':
        state.menuOpen = !state.menuOpen
        state.sourcePopOpen = false
        state.pickerKind = null
        break
      case 'toggleV9Quick':
        state.menuOpen = !state.menuOpen
        break
      case 'toggleSourcePop':
        state.sourcePopOpen = !state.sourcePopOpen
        state.menuOpen = false
        state.pickerKind = null
        break
      case 'v9DeadPill':
        showToast('V9 问题复现：这个「只读保护」看起来像可切换下拉按钮，实际点不动！', true)
        return
      case 'openPicker':
        state.menuOpen = false
        state.pickerKind = val === 'archetype' ? 'archetype' : 'anchor'
        break
      case 'toggleSource': {
        const exists = state.excludedSources.includes(val)
        state.excludedSources = exists
          ? state.excludedSources.filter((x) => x !== val)
          : [...state.excludedSources, val]
        break
      }
      case 'insertDraft':
        state.draft = val
        state.menuOpen = false
        state.pickerKind = null
        showToast('已填入输入框草稿')
        return
      case 'sendDraft':
        if (!state.draft.trim()) { showToast('请先输入问题或从 ( + ) 选择经营动作'); return }
        showToast(`演示原型：已准备发送「${state.draft.slice(0, 20)}…」`)
        state.draft = ''
        break
      case 'openRightbar':
        state.rightbarOpen = true
        state.menuOpen = false
        state.pickerKind = null
        break
      case 'closeRightbar':
        state.rightbarOpen = false
        break
      case 'openSettings':
        state.settingsOpen = true
        state.settingsTab = state.mode === 'v9' ? 'butler' : 'general'
        break
      case 'closeSettings':
      case 'closeSettingsBackdrop':
        state.settingsOpen = false
        break
      case 'settingsTab':
        state.settingsTab = val
        break
      case 'jumpFromSettings':
        state.settingsOpen = false
        state.view = 'hub'
        state.hubTab = val as State['hubTab']
        break
      case 'selectArch':
        state.selectedArchId = val
        break
      case 'refreshLedger':
        state.refreshNote = `已刷新（${new Date().toTimeString().slice(0, 5)}）`
        break
      case 'toast':
        showToast(val)
        return
    }
    render()
  })

  document.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement | null
    if (!target) return
    if (target.id === 'composer-input') {
      state.draft = target.value
      return
    }
    const rule = target.dataset.rule
    if (rule === 'floorPct' || rule === 'targetPct' || rule === 'advancePct') {
      state[rule] = target.value
      const activeId = target.id
      const pos = target.selectionStart
      render()
      const nextEl = document.getElementById(activeId) as HTMLInputElement | null
      if (nextEl) {
        nextEl.focus()
        if (pos !== null) nextEl.setSelectionRange(pos, pos)
      }
    }
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (state.menuOpen || state.sourcePopOpen || state.pickerKind) {
        state.menuOpen = false
        state.sourcePopOpen = false
        state.pickerKind = null
        render()
      } else if (state.settingsOpen) {
        state.settingsOpen = false
        render()
      }
    }
  })
}

export function mountV10Prototype(el: HTMLElement | null): void {
  if (!el) return
  rootEl = el
  bindEvents()
  render()
}
