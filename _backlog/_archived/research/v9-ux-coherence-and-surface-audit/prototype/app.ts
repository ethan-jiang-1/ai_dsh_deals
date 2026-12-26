/**
 * V9 Executive Clarity & Single-Anchor Navigation Baseline Prototype (Pass #5).
 * Zero external deps, strict TS, zero `any`.
 * Directly invokes real `quote-core.ts` (integer cents / basis points / BigInt).
 */
import { V9_DATA } from './generated-data.ts'
import {
  computeQuoteCostsBig,
  evaluateQuoteSandbox,
  formatBpsAsPercentInput,
  formatBpsBig,
  formatCentsBig,
  formatWanFromCents,
  parsePercentInputToBps,
  type QuoteCalcInput,
  type QuoteRules,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

interface EvItem {
  readonly kind: string
  readonly file: string
  readonly locator?: string
  readonly excerpt: string
  readonly verified: boolean
  readonly evidenceId?: string
  readonly sourceType?: string
  readonly sheet?: string
  readonly row?: number
}

interface OriginalRecord {
  readonly ok?: boolean
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
  readonly text?: string
  readonly highlight?: { readonly start: number; readonly end: number }
  readonly row?: {
    readonly headers: readonly string[]
    readonly values: readonly string[]
    readonly rowNumber?: number
  }
}

interface RiskItem {
  readonly id?: string
  readonly label: string
  readonly state: string
  readonly detail: string
}

interface PaymentItem {
  readonly contractId: string
  readonly dueDate: string
  readonly dueCents: number
  readonly receivedCents: number
  readonly outstandingCents: number
  readonly overdueDays: number
}

interface QuoteSummary {
  readonly verdict: string
  readonly verdictReason?: string
  readonly trueMarginBps: number | null
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly advanceRatioBps: number | null
  readonly fundingDays: number | null
}

interface DealItem {
  readonly id: string
  readonly sourceId?: string | null
  readonly quoteId?: string | null
  readonly name: string
  readonly customer: string
  readonly owner: string
  readonly stage: string
  readonly stageText?: string
  readonly tone: string
  readonly archetypeId: string
  readonly disambiguationTag?: string | null
  readonly amountCents: number | null
  readonly quoteAmountCents: number | null
  readonly receivedCents: number | null
  readonly scheduledOutstandingCents: number | null
  readonly unscheduledCents: number | null
  readonly overdueCents: number | null
  readonly maxOverdueDays: number
  readonly missingContractRecord?: boolean
  readonly missingCondition: string
  readonly decisionMakerSeen: string
  readonly budgetSeen: string
  readonly expectedDate: string | null
  readonly signedDate: string | null
  readonly quoteSummary: QuoteSummary | null
  readonly pastMeta: {
    readonly pastKind?: string
    readonly actualMarginBps: number | null
    readonly durationDays: number | null
    readonly personDaysHundredths: number | null
  } | null
  readonly risks: readonly RiskItem[]
  readonly payments: readonly PaymentItem[]
  readonly evidences: readonly EvItem[]
}

interface QuoteRecord {
  readonly quoteId: string
  readonly project: string
  readonly customer: string
  readonly verdict: string
  readonly verdictReason: string
  readonly trueMarginBps: number
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly floorPriceCents: number
  readonly targetPriceCents: number
  readonly inputs: QuoteCalcInput
  readonly mustNegotiate: readonly { readonly key: string; readonly label: string; readonly demand: string }[]
  readonly evidence: readonly EvItem[]
}

interface ArchItem {
  readonly id: string
  readonly slug: string
  readonly code: string
  readonly nameZh: string
  readonly summaryZh: string
  readonly primaryMetricLabelZh: string
  readonly primaryDirection: string
  readonly isFallback: boolean
  readonly hasTrueOverride: boolean
  readonly hasV2Workflow: boolean
  readonly defaultThresholds: Record<string, number>
  readonly thresholds: Record<string, number>
  readonly formulaSteps: readonly { readonly order: number; readonly title: string; readonly expr: string; readonly note?: string }[]
  readonly clauseRules: readonly { readonly id: string; readonly label: string; readonly severity: string }[]
  readonly pitfalls: readonly string[]
  readonly attachedWorkflowIds?: readonly string[]
  readonly workflowSteps: readonly { readonly stepId: string; readonly wave: number; readonly titleZh: string; readonly invariantCheckCount: number; readonly policyCheckCount: number }[]
}

interface SourceFileItem {
  readonly file: string
  readonly kind: string
  readonly rows: number | null
  readonly origin: string
  readonly sourceType: string
}

interface ProtoData {
  readonly asOf: string
  readonly quarter: string
  readonly demo: boolean
  readonly dataDirLabel: string
  readonly overviewFigures: {
    readonly targetCents: number | null
    readonly signedCents: number | null
    readonly highConfidenceCents: number | null
    readonly gapCents: number | null
    readonly overdueCents: number | null
    readonly quarterOutstandingCents: number | null
  }
  readonly cashSummary: {
    readonly receivedCents: number | null
    readonly scheduledOutstandingCents: number | null
    readonly overdueCents: number | null
    readonly unscheduledCents: number | null
    readonly activeContractTotalCents: number | null
    readonly quarterSignedCents: number | null
    readonly priorActiveContractsCents: number | null
    readonly quarterGapCents: number | null
    readonly negotiatingTotalCents: number | null
    readonly exploringTotalCents: number | null
    readonly negotiatingCount: number
    readonly exploringCount: number
    readonly activeCount: number
    readonly pastCount: number
  } | null
  readonly calmLead: {
    readonly runningCount: number
    readonly quietCount: number
    readonly urgentFocus: readonly {
      readonly dealId: string
      readonly kind: string
      readonly label: string
      readonly name?: string
      readonly amountCents?: number | null
      readonly days?: number | null
      readonly tone?: string
    }[]
  } | null
  readonly deals: readonly DealItem[]
  readonly quotes: readonly QuoteRecord[]
  readonly archetypes: readonly ArchItem[]
  readonly sourceFiles: readonly SourceFileItem[]
  readonly originalsById: Readonly<Record<string, OriginalRecord>>
}

const DATA = V9_DATA as unknown as ProtoData

type MainView = 'home' | 'config' | 'session-blank' | 'session-active'
type ConfigTab = 'sources' | 'lineage' | 'rules' | 'advanced'
type RightTab = 'dossier' | 'sandbox' | 'files'
type StageFilter = 'all' | 'negotiating' | 'active' | 'exploring' | 'past'

interface ChatMessage {
  readonly role: 'user' | 'ai'
  readonly title?: string
  readonly body: string
}

interface AppState {
  theme: 'light' | 'dark'
  mainView: MainView
  configTab: ConfigTab
  stageFilter: StageFilter
  pastExpanded: boolean
  selectedDealId: string | null
  drawerEvidence: EvItem | null
  selectedArchId: string
  customFloorPctByArch: Record<string, string>
  customTargetPctByArch: Record<string, string>
  savedOverridesByArch: Record<string, { floorBps: number; targetBps: number }>
  showExampleProposal: boolean
  exampleProposalApplied: boolean
  aiPromptError: string
  aiDraft: string
  itPerspective: boolean
  quickMenuOpen: boolean
  activeSubView: 'chat' | 'desk'
  rightOpen: boolean
  rightTab: RightTab
  rightSelectedFile: string
  composerDraft: string
  extraMessages: ChatMessage[]
  sandboxQuoteWan: string
  sandboxPersonDays: string
  sandboxWarrantyYears: string
  sandboxFundingDays: string
  sandboxAdvancePct: string
  mobileSidebarOpen: boolean
  cmdOpen: boolean
  cmdQuery: string
  settingsOpen: boolean
  copiedId: string
}

type SvgIconName =
  | 'plus' | 'grid' | 'chat' | 'sidebar' | 'search' | 'book' | 'sliders'
  | 'folder' | 'table' | 'doc' | 'lock' | 'spark' | 'rotate' | 'send'
  | 'shield' | 'arrow-right' | 'settings' | 'alert' | 'sun' | 'moon'

function svgIcon(name: SvgIconName, size = 14): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('rb-svg')
  const paths: Record<SvgIconName, readonly string[]> = {
    plus: ['M12 5v14', 'M5 12h14'],
    grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
    chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    sidebar: ['M3 3h18v18H3z', 'M15 3v18'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
    book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
    sliders: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
    folder: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
    table: ['M3 3h18v18H3z', 'M3 9h18', 'M3 15h18', 'M9 3v18'],
    doc: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
    lock: ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14v10H5z'],
    spark: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z'],
    rotate: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
    send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
    shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
    'arrow-right': ['M5 12h14', 'M13 6l6 6-6 6'],
    settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1-2 3.5-.2-.1a1.7 1.7 0 0 0-1.9.3 1.7 1.7 0 0 0-.6 1.6V22h-4v-.2a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.2.1-2-3.5.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H2v-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1 2-3.5.2.1a1.7 1.7 0 0 0 1.9-.3A1.7 1.7 0 0 0 8 2.2V2h4v.2a1.7 1.7 0 0 0 1.1 1.6 1.7 1.7 0 0 0 1.9-.3l.2-.1 2 3.5-.1.1a1.7 1.7 0 0 0-.3 1.8 1.7 1.7 0 0 0 1.5 1h.2v4h-.2a1.7 1.7 0 0 0-1.5 1z'],
    alert: ['M12 9v4', 'M12 17h.01', 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
    sun: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M6.34 17.66l-1.41 1.41', 'M19.07 4.93l-1.41 1.41'],
    moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  }
  for (const d of paths[name]) {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  return svg
}

const ARCH_LABELS: Readonly<Record<string, string>> = {
  'fixed-delivery': '定制交付',
  'trade-epc': '设备分销',
  'recurring-saas': '订阅运维',
  'time-material': '按人月',
  'milestone-mfg': '制造代工',
  composite: '混合拆包',
  'general-fallback': '通用底线',
}

const ARCH_CODES: Readonly<Record<string, string>> = {
  'fixed-delivery': '01',
  'trade-epc': '02',
  'recurring-saas': '03',
  'time-material': '04',
  'milestone-mfg': '05',
  composite: '06a',
  'general-fallback': '06b',
}

const MUST_NEGOTIATE_RULE_ID: Readonly<Record<string, string>> = {
  payment: 'fixed.payment',
  scope: 'fixed.scope',
  warranty: 'fixed.warranty',
  terms: 'fixed.terms',
  price: 'fixed.price',
}

const OFFICE_APPS = [
  { id: 'tencent-docs', glyph: '文', color: '#2563eb', name: '腾讯文档', desc: '共享表格与会议纪要' },
  { id: 'wecom', glyph: '企', color: '#059669', name: '企业微信', desc: '工作文档与跟进摘要' },
  { id: 'feishu', glyph: '飞', color: '#0891b2', name: '飞书', desc: '多维表格与审批摘要' },
  { id: 'dingtalk', glyph: '钉', color: '#0284c7', name: '钉钉', desc: '日志、表格与跟进记录' },
  { id: 'tmeet', glyph: '会', color: '#6366f1', name: '腾讯会议', desc: '会议纪要与待办事项' },
]

function formatWan(cents: bigint | number | null | undefined): string {
  if (cents === null || cents === undefined) return '待核实'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '待核实'
  return `¥${formatWanFromCents(cents)}`
}

function formatYuan(cents: bigint | number | null | undefined): string {
  if (cents === null || cents === undefined) return '待核实'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '待核实'
  return formatCentsBig(typeof cents === 'bigint' ? cents : BigInt(cents))
}

function humanizeSeenFlag(kind: 'decision' | 'budget', raw: string): string {
  if (kind === 'decision') {
    if (raw === '是') return '已见拍板人'
    if (raw === '否') return '未见拍板人'
    return '拍板人待核实'
  }
  if (raw === '是') return '预算已明确'
  if (raw === '否') return '预算未明确'
  return '预算待核实'
}

function friendlySourceLabel(ev: EvItem): string {
  if (ev.kind === 'document') return '沟通纪要'
  if (ev.kind === 'snapshot') return '历史快照记录'
  if (ev.file.includes('商机表')) return '商机登记表'
  if (ev.file.includes('合同')) return '已签合同表'
  if (ev.file.includes('回款计划')) return '回款排期表'
  if (ev.file.includes('报价单')) return '正式报价表'
  if (ev.file.includes('历史项目')) return '历史成交表'
  if (ev.file.includes('目标')) return '本季目标表'
  if (ev.file.includes('互动态')) return '跟进记录表'
  if (ev.file.includes('信号')) return '风险信号表'
  return ev.file
}

function bossFriendlyFileName(file: string, kind: string): string {
  if (file.includes('报价单')) return '正式报价表'
  if (file.includes('历史项目')) return '历史成交项目'
  if (file.includes('合同')) return '已签合同台账'
  if (file.includes('互动态')) return '客户跟进记录'
  if (file.includes('回款计划')) return '回款排期表'
  if (file.includes('目标')) return '本季签约目标'
  if (file.includes('商机表')) return '商机登记表'
  if (file.includes('信号')) return '风险预警信号'
  if (kind === 'rules') return '经营口径规则'
  if (kind === 'snapshot') return `历史快照（${file.replace(/^.*\//, '').replace(/\.json$/, '')}）`
  const base = file.replace(/^.*\//, '').replace(/\.md$/, '')
  const m = /^\d{4}-(\d{2}-\d{2})-(.+)$/.exec(base)
  return m ? `${m[1]} ${m[2].replace(/-/g, ' · ')}` : base
}

function friendlyLocator(ev: EvItem): string {
  if (ev.kind === 'snapshot') {
    const clean = (ev.locator ?? '').replace(/^opportunities\./, '商机 ')
    return clean ? ` · ${clean}` : ''
  }
  return ev.locator ? ` · ${ev.locator}` : ''
}

function readableExcerpt(ev: EvItem): string {
  if (ev.kind === 'snapshot') {
    return ev.excerpt.replace(/(金额|报价|合同金额)=([0-9]+)\s*分/g, (_m, k: string, raw: string) => {
      const n = Number(raw)
      return Number.isSafeInteger(n) ? `${k} ${formatWan(n)}` : `${k} ${raw}`
    })
  }
  return ev.excerpt.replace(/(金额|报价|直接成本|垫资额|合同金额|应回款金额|已回款金额)=([0-9]{5,})(?![0-9.]|\s*分)/g, (_m, k: string, raw: string) => {
    const n = Number(raw)
    return Number.isSafeInteger(n * 100) ? `${k} ${formatWan(n * 100)}` : `${k} ¥${raw}`
  })
}

function parseTableExcerptKvs(ev: EvItem): readonly [string, string][] | null {
  if ((ev.kind !== 'table' && ev.kind !== 'snapshot') || !ev.excerpt.includes('=')) return null
  const text = readableExcerpt(ev)
  const parts = text.split(/[;；]\s*/).map((s) => s.trim()).filter(Boolean)
  const kvs: [string, string][] = []
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx > 0) {
      const k = part.slice(0, idx).trim()
      const v = part.slice(idx + 1).trim()
      if (!v || k === '商机ID' || k === '合同ID' || k === '报价ID' || k === '商机名称' || k === '客户') continue
      kvs.push([k, v])
    } else if (/^(金额|报价|直接成本|垫资额|合同金额|应回款金额|已回款金额)\s+/.test(part)) {
      const sp = part.indexOf(' ')
      kvs.push([part.slice(0, sp), part.slice(sp + 1)])
    } else if (kvs.length > 0) {
      // Continuation inside a value that itself contained a semicolon (e.g., "合同条款待法务；质保年限有争议")
      kvs[kvs.length - 1][1] = `${kvs[kvs.length - 1][1]}；${part}`
    }
  }
  return kvs.length >= 2 ? kvs : null
}

function humanizeRiskLabel(label: string): string {
  return /pipeline/i.test(label) ? '金额涨了但阶段没动' : label
}

function displayDealTitle(deal: DealItem): string {
  if (deal.disambiguationTag === 'add-on') return `${deal.name}（新中标增补）`
  if (deal.disambiguationTag === 'signed-prior' && deal.signedDate) return `${deal.name}（${deal.signedDate.slice(0, 7)} 签约）`
  return deal.name
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | number | undefined | null> | null,
  ...children: (Node | string | number | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'className') node.className = String(v)
      else if (k === 'disabled') (node as HTMLButtonElement).disabled = Boolean(v)
      else if (k === 'checked') (node as HTMLInputElement).checked = Boolean(v)
      else if (k === 'open' && tag === 'details') (node as HTMLDetailsElement).open = Boolean(v)
      else if (k === 'value') (node as HTMLInputElement).value = String(v)
      else if (v === true) node.setAttribute(k, '')
      else node.setAttribute(k, String(v))
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child)
  }
  return node
}

function makeQuoteRules(state: AppState): QuoteRules {
  const saved = state.savedOverridesByArch['fixed-delivery']
  const baseQ = DATA.quotes[0]
  return {
    floorMarginBps: saved?.floorBps ?? baseQ?.floorMarginBps ?? 1200,
    targetMarginBps: saved?.targetBps ?? baseQ?.targetMarginBps ?? 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
  }
}

export function mountV9Prototype(root: HTMLElement | null): void {
  if (!root) return
  const q0 = DATA.quotes[0]
  const state: AppState = {
    theme: 'light',
    mainView: 'home',
    configTab: 'sources',
    stageFilter: 'all',
    pastExpanded: false,
    selectedDealId: null,
    drawerEvidence: null,
    selectedArchId: 'fixed-delivery',
    customFloorPctByArch: {},
    customTargetPctByArch: {},
    savedOverridesByArch: {},
    showExampleProposal: false,
    exampleProposalApplied: false,
    aiPromptError: '',
    aiDraft: '',
    itPerspective: false,
    quickMenuOpen: false,
    activeSubView: 'chat',
    rightOpen: false,
    rightTab: 'dossier',
    rightSelectedFile: DATA.sourceFiles[0]?.file ?? '报价/报价单.csv',
    composerDraft: '',
    extraMessages: [],
    sandboxQuoteWan: q0 ? String(Math.round(q0.inputs.quoteAmountCents / 1_000_000)) : '880',
    sandboxPersonDays: q0 ? String(Math.round(q0.inputs.personDaysHundredths / 100)) : '1200',
    sandboxWarrantyYears: q0 ? String(q0.inputs.warrantyYears) : '3',
    sandboxFundingDays: q0 ? String(q0.inputs.fundingDays) : '180',
    sandboxAdvancePct: q0 ? String(Math.round(q0.inputs.advanceRatioBps / 100)) : '20',
    mobileSidebarOpen: false,
    cmdOpen: false,
    cmdQuery: '',
    settingsOpen: false,
    copiedId: '',
  }

  function copyCanonicalId(idText: string): void {
    try { void navigator.clipboard?.writeText?.(idText) } catch { /* offline fallback */ }
    state.copiedId = idText
    render()
  }

  function closeOverlays(): void {
    state.selectedDealId = null
    state.drawerEvidence = null
    state.quickMenuOpen = false
    state.mobileSidebarOpen = false
    state.cmdOpen = false
    state.settingsOpen = false
  }

  function goHome(): void {
    closeOverlays()
    state.mainView = 'home'
    render()
  }

  function openConfig(tab?: ConfigTab): void {
    closeOverlays()
    if (tab) state.configTab = tab
    state.mainView = 'config'
    render()
  }

  function openDeal(dealId: string): void {
    state.selectedDealId = dealId
    state.drawerEvidence = null
    state.cmdOpen = false
    state.settingsOpen = false
    render()
  }

  function openSession(kind: 'session-blank' | 'session-active', rightOpen = false): void {
    closeOverlays()
    state.mainView = kind
    state.activeSubView = 'chat'
    state.rightOpen = rightOpen
    state.rightTab = 'dossier'
    render()
  }

  function sendComposerDraft(): void {
    const trimmed = state.composerDraft.trim()
    if (!trimmed) return
    state.extraMessages = [
      ...state.extraMessages,
      { role: 'user', body: trimmed },
      {
        role: 'ai',
        title: '离线演示回执',
        body: '已收到问题。当前为离线交互原型，未接入远端模型；真实运行时将按只读规则核验账本与纪要原件并附原文出处。',
      },
    ]
    state.composerDraft = ''
    state.quickMenuOpen = false
    if (state.mainView === 'session-blank') state.mainView = 'session-active'
    state.activeSubView = 'chat'
    render()
  }

  window.addEventListener('keydown', (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault()
      state.cmdOpen = !state.cmdOpen
      state.cmdQuery = ''
      render()
      if (state.cmdOpen) {
        queueMicrotask(() => (root.querySelector('[data-testid="cmd-input"]') as HTMLInputElement | null)?.focus())
      }
      return
    }
    if (ev.key === 'Escape') {
      if (state.cmdOpen || state.settingsOpen || state.quickMenuOpen || state.drawerEvidence || state.selectedDealId) {
        ev.preventDefault()
        if (state.cmdOpen) state.cmdOpen = false
        else if (state.settingsOpen) state.settingsOpen = false
        else if (state.quickMenuOpen) state.quickMenuOpen = false
        else if (state.drawerEvidence) state.drawerEvidence = null
        else if (state.selectedDealId) state.selectedDealId = null
        render()
      }
    }
  })

  function renderSidebar(): HTMLElement {
    const sb = el('aside', { className: `sidebar${state.mobileSidebarOpen ? ' mobile-open' : ''}`, 'data-testid': 'v9-sidebar' })

    const brand = el('div', { className: 'brand-row' },
      el('div', { className: 'brand-identity' },
        el('span', { className: 'brand-icon' }, '账'),
        '生意管家',
      ),
      el('button', {
        className: 'icon-ghost-btn', type: 'button',
        title: state.theme === 'light' ? '切换深色' : '切换浅色',
        'aria-label': state.theme === 'light' ? '切换深色' : '切换浅色',
        'data-testid': 'theme-toggle',
      }, svgIcon(state.theme === 'light' ? 'moon' : 'sun', 14)),
    )
    brand.querySelector('[data-testid="theme-toggle"]')!.addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
      document.documentElement.setAttribute('data-theme', state.theme)
      render()
    })

    // Friendly boss search bar (zero geeky ⌘K badge on screen!)
    const searchBtn = el('button', { className: 'sb-search-btn', type: 'button', 'data-testid': 'sb-cmd-trigger' },
      svgIcon('search', 13), '搜索单子或页面…',
    )
    searchBtn.addEventListener('click', () => {
      state.cmdOpen = true
      state.cmdQuery = ''
      render()
      queueMicrotask(() => (root.querySelector('[data-testid="cmd-input"]') as HTMLInputElement | null)?.focus())
    })

    const newSessionBtn = el('button', {
      className: `new-session-btn${state.mainView === 'session-blank' ? ' active' : ''}`,
      type: 'button',
      'data-testid': 'sb-new-session',
    }, svgIcon('plus', 14), '新问管家')
    newSessionBtn.addEventListener('click', () => openSession('session-blank', false))

    const navGroup = el('nav', { className: 'sb-nav-group', 'aria-label': '主导航' })
    const navHome = el('button', {
      className: `nav-item${state.mainView === 'home' ? ' active' : ''}`,
      type: 'button',
      'aria-current': state.mainView === 'home' ? 'page' : undefined,
      'data-testid': 'sb-home',
    },
      svgIcon('grid', 15),
      el('span', { className: 'nav-item-text' }, el('span', { className: 'nav-item-label' }, '眼前生意')),
      el('span', { className: 'nav-item-count tabular' }, `${DATA.calmLead?.runningCount ?? 10} 单`),
    )
    navHome.addEventListener('click', goHome)
    navGroup.append(navHome)

    const sessions = el('div', { className: 'sb-sessions' },
      el('div', { className: 'sb-section-label' }, '最近对话'),
      el('button', {
        className: `sb-session-row${state.mainView === 'session-active' ? ' active' : ''}`,
        type: 'button',
        'aria-current': state.mainView === 'session-active' ? 'page' : undefined,
        'data-testid': 'sb-session-bj',
      },
        svgIcon('chat', 13),
        el('span', { className: 'sb-session-title' }, '江北机场报价核查'),
        el('span', { className: 'sb-update-dot', title: '底表有更新' }),
      ),
    )
    sessions.querySelector('[data-testid="sb-session-bj"]')!.addEventListener('click', () => openSession('session-active', false))

    // UNIFIED bottom management rows (same clean visual grammar as top nav, zero heavy boxed card!)
    const bottomZone = el('div', { className: 'sb-bottom-zone' })
    const dock = el('button', {
      className: `nav-item${state.mainView === 'config' ? ' active' : ''}`,
      type: 'button',
      'aria-current': state.mainView === 'config' ? 'page' : undefined,
      'data-testid': 'dock-config-trigger',
    },
      svgIcon('sliders', 15),
      el('span', { className: 'nav-item-text' },
        el('span', { className: 'nav-item-label' }, '资料与规程'),
        el('span', { className: 'nav-item-sub tabular' }, el('span', { className: 'nav-dot-ok' }), `已读 ${DATA.sourceFiles.length} 份 · 可定制规矩`),
      ),
    )
    dock.addEventListener('click', () => openConfig())

    const settingsRow = el('button', {
      className: 'nav-item',
      type: 'button',
      'data-testid': 'sb-settings-trigger',
    },
      svgIcon('settings', 15),
      el('span', { className: 'nav-item-text' }, el('span', { className: 'nav-item-label' }, '设置')),
      el('span', { className: 'topbar-meta', style: 'font-size:11px;' }, '账号/模型'),
    )
    settingsRow.addEventListener('click', () => { state.settingsOpen = true; state.mobileSidebarOpen = false; render() })

    bottomZone.append(dock, settingsRow)
    sb.append(brand, searchBtn, newSessionBtn, navGroup, sessions, bottomZone)
    return sb
  }

  function renderHome(): HTMLElement {
    const col = el('div', { className: 'main-col' })
    // Single calm status topbar (demo badge shown ONCE here — zero duplicate banner below!)
    const topbar = el('header', { className: 'topbar', 'data-testid': 'home-topbar' },
      el('div', { className: 'topbar-left' },
        el('button', { className: 'mobile-menu-btn', type: 'button', 'aria-label': '打开侧栏' }, '☰'),
        el('span', { className: 'topbar-meta tabular' }, `${DATA.asOf} · ${DATA.quarter}`),
        el('span', { className: 'chip warn', title: '当前为仓库内置示例数据，不是你的业务账本' }, '演示样例'),
      ),
      el('div', { className: 'topbar-right' },
        el('span', { className: 'chip ok' }, svgIcon('lock', 11), '仅读原表'),
      ),
    )
    topbar.querySelector('.mobile-menu-btn')!.addEventListener('click', () => { state.mobileSidebarOpen = !state.mobileSidebarOpen; render() })

    const inner = el('div', { className: 'page-inner' })
    inner.append(
      el('div', { className: 'home-head' },
        el('div', null,
          el('h1', { className: 'hero-h1' }, '眼前生意盘'),
          el('div', { className: 'hero-sub' }, `眼下在跑 ${DATA.calmLead?.runningCount ?? 10} 单，其余 ${DATA.calmLead?.quietCount ?? 7} 单按节奏推进 · 更新于 2026-12-26 15:30`),
        ),
      ),
    )

    // LAYER 1: 3 Unmistakable Top Urgent Action Cards (replaces 3 stacked gray strips!)
    const urgentSection = el('section', { style: 'display:flex;flex-direction:column;gap:8px;', 'data-testid': 'home-urgent-section' },
      el('div', { className: 'home-section-head' },
        el('span', { className: 'home-section-title' }, svgIcon('alert', 14), '今日先盯这 3 件事'),
        el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'home-jump-session' }, '继续「江北机场」核查对话 →'),
      ),
      el('div', { className: 'urgent-grid' },
        el('button', { className: 'urgent-card', type: 'button', 'data-testid': 'focus-HT-2026-047' },
          el('div', { className: 'urgent-top' },
            el('span', { className: 'chip danger' }, '回款逾期 11 天'),
            el('span', { className: 'topbar-meta' }, '正在做'),
          ),
          el('div', { className: 'urgent-metric danger tabular' }, formatWan(DATA.cashSummary?.overdueCents)),
          el('div', { className: 'urgent-name' }, '宁海化工安全培训平台'),
          el('div', { className: 'urgent-desc' }, '2026-12-15 节点未到账，需尽快核对催收'),
          el('div', { className: 'urgent-actions' }, el('span', null, '查看档案与催款提纲'), el('span', null, '→')),
        ),
        el('button', { className: 'urgent-card', type: 'button', 'data-testid': 'focus-OPP-1101' },
          el('div', { className: 'urgent-top' },
            el('span', { className: 'chip danger' }, '报价低于底线'),
            el('span', { className: 'chip warn' }, '对话有更新'),
          ),
          el('div', { className: 'urgent-metric danger tabular' }, '8.86% 毛利'),
          el('div', { className: 'urgent-name' }, '江北机场智慧运维一期'),
          el('div', { className: 'urgent-desc' }, '正式报价 ¥880 万，距 12% 底线少 ¥33.52 万'),
          el('div', { className: 'urgent-actions' }, el('span', null, '查看档案与 5 条必谈条款'), el('span', null, '→')),
        ),
        el('button', { className: 'urgent-card warn', type: 'button', 'data-testid': 'focus-OPP-1102' },
          el('div', { className: 'urgent-top' },
            el('span', { className: 'chip warn' }, '推进受阻'),
            el('span', { className: 'topbar-meta' }, '在谈'),
          ),
          el('div', { className: 'urgent-metric warn tabular' }, '¥900 万'),
          el('div', { className: 'urgent-name' }, '岚山港设备数字孪生'),
          el('div', { className: 'urgent-desc' }, '预算口未确认、方案范围未锁定、决策人未见'),
          el('div', { className: 'urgent-actions' }, el('span', null, '查看卡点与沟通纪要'), el('span', null, '→')),
        ),
      ),
    )
    urgentSection.querySelector('[data-testid="home-jump-session"]')!.addEventListener('click', () => openSession('session-active', false))
    urgentSection.querySelector('[data-testid="focus-HT-2026-047"]')!.addEventListener('click', () => openDeal('HT-2026-047'))
    urgentSection.querySelector('[data-testid="focus-OPP-1101"]')!.addEventListener('click', () => openDeal('OPP-1101'))
    urgentSection.querySelector('[data-testid="focus-OPP-1102"]')!.addEventListener('click', () => openDeal('OPP-1102'))
    inner.append(urgentSection)

    // LAYER 2: 3 Money Wallets with crisp red/amber callouts!
    const cs = DATA.cashSummary
    const wallets = el('div', { className: 'wallet-grid' },
      el('div', { className: 'wallet-card', 'data-testid': 'wallet-scheduled' },
        el('span', { className: 'wallet-label' }, '已签合同 · 已排期待收'),
        el('div', { className: 'wallet-val-row' },
          el('strong', { className: 'wallet-val tabular' }, formatWan(cs?.scheduledOutstandingCents)),
          cs?.overdueCents ? el('span', { className: 'wallet-callout danger tabular' }, `含逾期 ${formatWan(cs.overdueCents)}`) : null,
        ),
        el('span', { className: 'wallet-sub tabular' }, `已入账 ${formatWan(cs?.receivedCents)} · 另有已签未排期 ${formatWan(cs?.unscheduledCents)}`),
      ),
      el('div', { className: 'wallet-card' },
        el('span', { className: 'wallet-label' }, `在谈待拍板（${cs?.negotiatingCount ?? 0} 单 · 跨季）`),
        el('div', { className: 'wallet-val-row' },
          el('strong', { className: 'wallet-val tabular' }, formatWan(cs?.negotiatingTotalCents)),
          cs?.quarterGapCents ? el('span', { className: 'wallet-callout warn tabular' }, `距本季目标差 ${formatWan(cs.quarterGapCents)}`) : null,
        ),
        el('span', { className: 'wallet-sub tabular' }, '含高置信在途与商务谈判中商机'),
      ),
      el('div', { className: 'wallet-card' },
        el('span', { className: 'wallet-label' }, `前期探索（${cs?.exploringCount ?? 0} 单）`),
        el('div', { className: 'wallet-val-row' },
          el('strong', { className: 'wallet-val tabular' }, formatWan(cs?.exploringTotalCents)),
        ),
        el('span', { className: 'wallet-sub' }, '线索跟进中，尚未进入正式报价'),
      ),
    )
    inner.append(wallets)

    // LAYER 3: Clean Deal List (zero pill soup + crystal-clear 商机 vs 报价!)
    const filterRow = el('div', { className: 'filter-bar' })
    const pills = el('div', { className: 'filter-pills' })
    const counts: Record<StageFilter, number> = {
      all: DATA.deals.length,
      negotiating: DATA.deals.filter((d) => d.stage === 'negotiating').length,
      active: DATA.deals.filter((d) => d.stage === 'active').length,
      exploring: DATA.deals.filter((d) => d.stage === 'exploring').length,
      past: DATA.deals.filter((d) => d.stage === 'past').length,
    }
    const labels: readonly [StageFilter, string][] = [
      ['all', `全部 (${counts.all})`],
      ['negotiating', `在谈待拍板 (${counts.negotiating})`],
      ['active', `正在做 (${counts.active})`],
      ['exploring', `在探索 (${counts.exploring})`],
      ['past', `过去已结 (${counts.past})`],
    ]
    for (const [k, text] of labels) {
      const p = el('button', { className: `pill${state.stageFilter === k ? ' active' : ''}`, type: 'button' }, text)
      p.addEventListener('click', () => { state.stageFilter = k; render() })
      pills.append(p)
    }
    filterRow.append(pills)
    inner.append(filterRow)

    const stageOrder: readonly [string, string][] = [
      ['negotiating', '在谈待拍板'],
      ['active', '正在做 · 等回款'],
      ['exploring', '在探索 · 观望'],
      ['past', '过去已结'],
    ]
    for (const [st, title] of stageOrder) {
      if (state.stageFilter !== 'all' && state.stageFilter !== st) continue
      const list = DATA.deals.filter((d) => d.stage === st)
      if (list.length === 0) continue
      const grp = el('div', { className: 'stage-group' })
      const head = el('div', { className: 'stage-head' }, title, el('span', { className: 'chip muted' }, String(list.length)))
      if (st === 'past' && state.stageFilter === 'all') {
        const toggle = el('button', { className: 'btn ghost sm', type: 'button' }, state.pastExpanded ? '收起' : '展开看看')
        toggle.addEventListener('click', () => { state.pastExpanded = !state.pastExpanded; render() })
        head.append(toggle)
      }
      grp.append(head)
      if (st !== 'past' || state.pastExpanded || state.stageFilter === 'past') {
        for (const d of list) {
          const badge = d.stage === 'negotiating' && d.quoteSummary
            ? (d.quoteSummary.verdict === '不能接' ? el('span', { className: 'chip danger' }, '低于底线 · 别接') : el('span', { className: 'chip ok' }, d.quoteSummary.verdict))
            : d.overdueCents && d.overdueCents > 0
              ? el('span', { className: 'chip danger' }, `回款逾期 ${d.maxOverdueDays} 天`)
              : d.missingContractRecord
                ? el('span', { className: 'chip warn' }, '待补签合同')
                : d.stage === 'negotiating'
                  ? el('span', { className: 'chip muted' }, '未出正式报价')
                  : d.stage === 'past'
                    ? el('span', { className: 'chip muted' }, '已结案')
                    : null
          const summary = d.quoteSummary
            ? `真实毛利 ${formatBpsBig(BigInt(d.quoteSummary.trueMarginBps ?? 0))}（底线 ${formatBpsAsPercentInput(d.quoteSummary.floorMarginBps)}%）· 首付 ${Math.round((d.quoteSummary.advanceRatioBps ?? 0) / 100)}% / 质保 3 年`
            : d.missingCondition || (d.overdueCents ? `逾期 ${formatWan(d.overdueCents)} · 已入账 ${formatWan(d.receivedCents)}` : `已入账 ${formatWan(d.receivedCents)}`)

          // Crystal-clear dual-amount explanation when 商机金额 != 正式报价金额 (fixes 1200万 vs 880万 confusion!)
          const hasDualAmt = Boolean(d.amountCents && d.quoteAmountCents && d.amountCents !== d.quoteAmountCents)
          const rightMain = d.stage === 'past'
            ? '—'
            : hasDualAmt
              ? `商机 ${formatWan(d.amountCents)}`
              : formatWan(d.amountCents ?? d.quoteAmountCents)
          const rightSub = hasDualAmt ? `首版报价 ${formatWan(d.quoteAmountCents)}` : '看详情 →'

          const card = el('button', {
            className: `deal-card ${d.tone}`,
            type: 'button',
            'data-testid': `home-deal-${d.id}`,
          },
            el('div', { className: 'deal-main' },
              el('div', { className: 'deal-title-row' },
                el('span', { className: 'deal-name' }, displayDealTitle(d)),
                badge,
              ),
              el('div', { className: 'deal-summary' }, summary),
            ),
            el('div', { className: 'deal-right' },
              el('span', { className: 'deal-amt tabular' }, rightMain),
              el('span', { className: 'deal-sub-amt tabular' }, rightSub),
            ),
          )
          card.addEventListener('click', () => openDeal(d.id))
          grp.append(card)
        }
      }
      inner.append(grp)
    }

    col.append(topbar, el('div', { className: 'page-scroll' }, inner))
    return col
  }

  function renderDealDrawer(): HTMLElement | null {
    if (!state.selectedDealId) return null
    const deal = DATA.deals.find((d) => d.id === state.selectedDealId)
    if (!deal) return null

    const backdrop = el('div', { className: 'drawer-backdrop', 'data-testid': 'v9-deal-drawer-backdrop' })
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) { state.selectedDealId = null; state.drawerEvidence = null; render() }
    })
    const drawer = el('aside', { className: 'drawer', role: 'dialog', 'aria-modal': true, 'data-testid': 'v9-deal-drawer' })

    if (state.drawerEvidence) {
      const ev = state.drawerEvidence
      const orig = ev.evidenceId ? DATA.originalsById[ev.evidenceId] : undefined
      const head = el('header', { className: 'drawer-head' },
        el('div', null,
          el('button', { className: 'btn sm', type: 'button', 'data-testid': 'drawer-back-to-deal' }, '← 返回单子详情'),
          el('h2', { className: 'drawer-title', style: 'margin-top:8px;' }, friendlySourceLabel(ev)),
          el('div', { className: 'drawer-kicker' }, `${ev.file}${friendlyLocator(ev)}`),
        ),
        el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'drawer-close-btn' }, '✕'),
      )
      head.querySelector('[data-testid="drawer-back-to-deal"]')!.addEventListener('click', () => { state.drawerEvidence = null; render() })
      head.querySelector('[data-testid="drawer-close-btn"]')!.addEventListener('click', () => { state.selectedDealId = null; state.drawerEvidence = null; render() })

      const body = el('div', { className: 'drawer-body', 'data-testid': 'drawer-inline-original' })
      body.append(
        el('div', { className: 'ev-card' },
          el('div', { className: 'ev-meta' }, el('span', { className: 'chip ok' }, ev.verified ? '已核对原文' : '待核对')),
          el('div', { className: 'ev-excerpt' }, readableExcerpt(ev)),
        ),
      )
      if (orig?.row && Array.isArray(orig.row.headers) && Array.isArray(orig.row.values)) {
        const rowHeaders = orig.row.headers
        const rowValues = orig.row.values
        const thead = el('thead', null, el('tr', null, ...rowHeaders.map((h) => el('th', null, h))))
        const tbody = el('tbody', null, el('tr', null, ...rowValues.map((v, i) => {
          const h = rowHeaders[i] ?? ''
          const formatted = /金额|报价|成本|垫资/.test(h) && /^\d+$/.test(v) ? formatWan(Number(v) * 100) : v
          return el('td', { className: 'tabular' }, formatted)
        })))
        body.append(el('div', { className: 'orig-view-card' },
          el('strong', null, `原表第 ${orig.row.rowNumber ?? ''} 行`),
          el('div', { className: 'table-scroll' }, el('table', { className: 'clean-table' }, thead, tbody)),
        ))
      } else if (orig?.kind === 'document' && typeof orig.text === 'string' && orig.text.length > 0) {
        const contentStr = orig.text
        const pre = el('pre', { className: 'orig-doc-pre' })
        const hl = orig.highlight
        const validHl = hl && hl.start >= 0 && hl.end > hl.start && hl.end <= contentStr.length
        const start = validHl ? hl.start : (ev.excerpt ? contentStr.indexOf(ev.excerpt) : -1)
        const end = validHl ? hl.end : (start >= 0 ? start + ev.excerpt.length : -1)
        if (start >= 0 && end > start) {
          pre.append(
            document.createTextNode(contentStr.slice(0, start)),
            el('span', { className: 'orig-highlight' }, contentStr.slice(start, end)),
            document.createTextNode(contentStr.slice(end)),
          )
        } else {
          pre.textContent = contentStr
        }
        body.append(el('div', { className: 'orig-view-card' },
          el('strong', null, '沟通纪要全文（高亮引用句）'),
          pre,
        ))
      } else if (orig?.kind === 'snapshot' && typeof orig.text === 'string' && orig.text.length > 0) {
        body.append(el('div', { className: 'orig-view-card' },
          el('strong', null, '历史快照原件'),
          el('pre', { className: 'code-pre' }, orig.text),
        ))
      } else {
        body.append(el('div', { className: 'orig-view-card' }, el('div', { className: 'ev-excerpt' }, '该依据摘录已核对。')))
      }
      drawer.append(head, body)
      backdrop.append(drawer)
      return backdrop
    }

    const archInfo = DATA.archetypes.find((a) => a.id === deal.archetypeId)
    const archFloorBps = state.savedOverridesByArch[deal.archetypeId]?.floorBps
      ?? archInfo?.thresholds.floorMarginBps
      ?? archInfo?.thresholds.floorNetMarginBps
      ?? 1200
    const archCode = archInfo?.code ?? ARCH_CODES[deal.archetypeId] ?? ''
    const archSlug = archInfo?.slug ?? (archCode ? `${archCode}-${deal.archetypeId}` : deal.archetypeId)
    const head = el('header', { className: 'drawer-head' },
      el('div', null,
        el('div', { className: 'drawer-kicker' },
          deal.customer || deal.sourceId || deal.id,
          el('span', { className: 'chip muted tabular', title: `人机通用分类编码：${archSlug}`, 'data-testid': 'drawer-arch-code-chip' },
            `${archCode ? `${archCode} · ` : ''}${ARCH_LABELS[deal.archetypeId] ?? deal.archetypeId}`,
          ),
          el('span', { className: 'chip muted tabular' }, `本类底线 ${formatBpsAsPercentInput(archFloorBps)}%`),
        ),
        el('h2', { className: 'drawer-title' }, displayDealTitle(deal)),
      ),
      el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'drawer-close-btn' }, '✕'),
    )
    head.querySelector('[data-testid="drawer-close-btn"]')!.addEventListener('click', () => { state.selectedDealId = null; render() })

    const body = el('div', { className: 'drawer-body' })
    // HONEST VERDICT COLOR: NEVER paint unresolved disputes/pending conditions green!
    const hasPendingIssue = Boolean(deal.missingCondition && deal.missingCondition.trim().length > 0)
    const verdictTone = deal.quoteSummary?.verdict === '不能接' || (deal.overdueCents && deal.overdueCents > 0)
      ? 'danger'
      : deal.quoteSummary?.verdict === '有条件接' || hasPendingIssue || deal.missingContractRecord
        ? 'warn'
        : deal.tone === 'ok'
          ? 'ok'
          : 'neutral'
    const headline = deal.quoteSummary?.verdictReason
      || (deal.overdueCents && deal.overdueCents > 0 ? `回款逾期 ${formatWan(deal.overdueCents)}（超期 ${deal.maxOverdueDays} 天）` : deal.missingCondition ? `待敲定：${deal.missingCondition}` : deal.stageText || '')
    body.append(el('div', { className: `verdict-box ${verdictTone}`, 'data-testid': 'drawer-verdict-box' },
      verdictTone === 'danger' || verdictTone === 'warn' ? svgIcon('alert', 15) : svgIcon('shield', 15),
      headline,
    ))

    const facts = el('div', { className: 'fact-grid', 'data-testid': 'drawer-fact-grid' })
    facts.append(el('div', { className: 'fact-tile' },
      el('span', { className: 'fact-label' }, '商机金额与节奏'),
      el('strong', { className: 'fact-main tabular' }, formatWan(deal.amountCents ?? deal.quoteAmountCents)),
      el('span', { className: 'fact-sub' }, [deal.stageText ?? '', deal.expectedDate ?? deal.signedDate ?? '', deal.owner].filter(Boolean).join(' · ')),
    ))
    if (deal.stage === 'active') {
      facts.append(el('div', { className: 'fact-tile' },
        el('span', { className: 'fact-label' }, '回款与排期'),
        el('strong', { className: 'fact-main tabular' }, `已入账 ${formatWan(deal.receivedCents)}`),
        el('span', { className: 'fact-sub tabular' }, `未排期 ${formatWan(deal.unscheduledCents)}`),
      ))
    } else if (deal.quoteSummary) {
      facts.append(el('div', { className: 'fact-tile' },
        el('span', { className: 'fact-label' }, '正式报价与毛利'),
        el('strong', { className: 'fact-main tabular' }, `${formatWan(deal.quoteAmountCents)} · ${formatBpsBig(BigInt(deal.quoteSummary.trueMarginBps ?? 0))}`),
        el('span', { className: 'fact-sub tabular' }, `首付 ${Math.round((deal.quoteSummary.advanceRatioBps ?? 0) / 100)}% / 账期 ${deal.quoteSummary.fundingDays ?? '—'} 天`),
      ))
    } else {
      facts.append(el('div', { className: 'fact-tile' },
        el('span', { className: 'fact-label' }, '决策人与预算摸底'),
        el('strong', { className: 'fact-main' }, humanizeSeenFlag('decision', deal.decisionMakerSeen)),
        el('span', { className: 'fact-sub' }, humanizeSeenFlag('budget', deal.budgetSeen)),
      ))
    }
    const activeRisks = deal.risks.filter((r) => r.state === '已发现')
    if (activeRisks.length > 0 || (deal.quoteSummary && deal.missingCondition)) {
      facts.append(el('div', { className: 'fact-tile' },
        el('span', { className: 'fact-label' }, '眼下卡点与风险'),
        el('strong', { className: 'fact-main' }, activeRisks[0] ? humanizeRiskLabel(activeRisks[0].label) : deal.missingCondition),
        el('span', { className: 'fact-sub' }, activeRisks[0]?.detail ?? '待核实原件与责任人'),
      ))
    }
    body.append(facts)

    const actions = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' })
    const btnWf = el('button', { className: 'btn primary', type: 'button' }, svgIcon('chat', 13), '基于此单问管家 →')
    btnWf.addEventListener('click', () => openSession('session-active', true))
    actions.append(btnWf)
    if (deal.stage === 'active') {
      const btnCopy = el('button', { className: 'btn', type: 'button' }, '复制催款提纲')
      btnCopy.addEventListener('click', () => { btnCopy.textContent = '已复制提纲（草稿）' })
      actions.append(btnCopy)
    }
    body.append(actions)

    const formalQuote = deal.quoteId ? DATA.quotes.find((q) => q.quoteId === deal.quoteId) : undefined
    if (formalQuote) {
      const reduced = Math.max(100, Math.floor((formalQuote.inputs.personDaysHundredths * 5) / 6))
      const cutLabel = `如果人天压到 ${Math.round(reduced / 100)} 天呢？`
      const cutBtn = el('button', { className: 'btn sm', type: 'button', style: 'align-self:flex-start;' }, cutLabel)
      cutBtn.addEventListener('click', () => {
        const res = evaluateQuoteSandbox(formalQuote.inputs, { personDaysHundredths: reduced }, makeQuoteRules(state), null)
        cutBtn.textContent = `${cutLabel} → 真实毛利 ${formatBpsBig(res.sim.costs.grossMarginBps)}（${res.sim.verdict}）`
      })
      body.append(cutBtn)
    }

    // Human-readable evidence cards (structured KV pills for tables, zero raw semicolon code dump!)
    const evSection = el('section', { style: 'display:flex;flex-direction:column;gap:8px;' },
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' },
        el('strong', null, `依据来源（${deal.evidences.length} 份）`),
      ),
    )
    for (const ev of deal.evidences) {
      const kvs = parseTableExcerptKvs(ev)
      const bodyNode = kvs
        ? el('div', { className: 'ev-kv-grid', 'data-testid': 'ev-structured-kvs' },
          ...kvs.map(([k, v]) => el('span', { className: 'ev-kv-pill' }, el('b', null, `${k}：`), v)),
        )
        : el('div', { className: 'ev-excerpt' }, readableExcerpt(ev))
      const card = el('div', { className: 'ev-card', 'data-testid': `drawer-ev-card-${ev.kind}` },
        el('div', { className: 'ev-meta' },
          el('span', { className: `chip ${ev.kind === 'document' ? 'brand' : 'muted'}` }, friendlySourceLabel(ev)),
          el('span', null, friendlyLocator(ev).replace(/^ · /, '')),
          el('button', { className: 'btn ghost sm', type: 'button', style: 'margin-left:auto;', 'data-testid': 'ev-open-inline-btn' }, '看完整原文 →'),
        ),
        bodyNode,
      )
      card.querySelector('[data-testid="ev-open-inline-btn"]')!.addEventListener('click', () => {
        state.drawerEvidence = ev
        render()
      })
      evSection.append(card)
    }
    body.append(evSection)
    drawer.append(head, body)
    backdrop.append(drawer)
    return backdrop
  }

  function renderConfigHub(): HTMLElement {
    const col = el('div', { className: 'main-col' })
    const topbar = el('header', { className: 'topbar', 'data-testid': 'config-topbar' },
      el('div', { className: 'topbar-left' },
        el('button', { className: 'mobile-menu-btn', type: 'button', 'aria-label': '打开侧栏' }, '☰'),
        el('span', { className: 'topbar-title' }, '资料与规程'),
        el('span', { className: 'chip ok' }, svgIcon('lock', 11), '账本只读 · 规矩可定制'),
      ),
      el('div', { className: 'topbar-right' },
        el('span', { className: 'topbar-meta desktop-only-meta' }, '不改动电脑原始表格'),
      ),
    )
    topbar.querySelector('.mobile-menu-btn')!.addEventListener('click', () => { state.mobileSidebarOpen = !state.mobileSidebarOpen; render() })

    const inner = el('div', { className: 'page-inner' })
    const tabBar = el('nav', { className: 'hub-tabs', role: 'tablist' })
    const tabs: readonly [ConfigTab, string, string?][] = [
      ['sources', '资料接入', '1'],
      ['lineage', '已读账本', String(DATA.sourceFiles.length)],
      ['rules', '生意规矩'],
      ['advanced', 'AI 代配与高级'],
    ]
    for (const [id, label, count] of tabs) {
      const btn = el('button', {
        className: `hub-tab${state.configTab === id ? ' active' : ''}`,
        type: 'button',
        role: 'tab',
        'aria-selected': state.configTab === id ? 'true' : 'false',
        'data-testid': `hub-tab-${id}`,
      }, label, count ? el('span', { className: 'hub-tab-count tabular' }, count) : null)
      btn.addEventListener('click', () => { state.configTab = id; render() })
      tabBar.append(btn)
    }
    inner.append(tabBar)

    const tablesCount = DATA.sourceFiles.filter((f) => f.kind === 'table').length
    const docsCount = DATA.sourceFiles.filter((f) => f.kind === 'document').length
    const metaCount = DATA.sourceFiles.length - tablesCount - docsCount

    if (state.configTab === 'sources') {
      // HERO ACTIVE CARD: 本机资料文件夹 (primary focus instead of 5 giant gray disabled walls!)
      const localHero = el('div', { className: 'local-hero-card', 'data-testid': 'local-folder-hero' },
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;' },
          el('div', null,
            el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
              el('strong', { style: 'font-size:16px;' }, '本机资料文件夹'),
              el('span', { className: 'chip ok' }, '当前已启用 · 唯一数据源'),
            ),
            el('div', { className: 'deal-summary', style: 'margin-top:3px;' }, '直接读取电脑「生意管家」文件夹中的表格与纪要，不上传云端、不修改原文件。'),
          ),
          el('button', { className: 'btn sm', type: 'button', 'data-testid': 'local-hero-view-files' }, `查看全部 ${DATA.sourceFiles.length} 份文件 →`),
        ),
        el('div', { className: 'local-stat-row' },
          el('div', { className: 'local-stat-tile' }, el('span', { className: 'wallet-label' }, '经营账表'), el('strong', { className: 'tabular', style: 'font-size:18px;' }, `${tablesCount} 张`)),
          el('div', { className: 'local-stat-tile' }, el('span', { className: 'wallet-label' }, '沟通纪要'), el('strong', { className: 'tabular', style: 'font-size:18px;' }, `${docsCount} 份`)),
          el('div', { className: 'local-stat-tile' }, el('span', { className: 'wallet-label' }, '规则与历史快照'), el('strong', { className: 'tabular', style: 'font-size:18px;' }, `${metaCount} 份`)),
        ),
      )
      localHero.querySelector('[data-testid="local-hero-view-files"]')!.addEventListener('click', () => { state.configTab = 'lineage'; render() })
      inner.append(localHero)

      // COMPACT QUIET CLOUD CONNECTORS SECTION (honest fail-closed without 5 huge broken gray walls!)
      const cloudPanel = el('div', { className: 'panel-card' },
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
          el('div', null,
            el('strong', { style: 'font-size:14px;' }, '更多办公软件（按需扩展）'),
            el('div', { className: 'deal-summary' }, '当前未安装云端连接器，不影响本机使用；后续按需安装即可只读同步。'),
          ),
          el('span', { className: 'chip muted' }, '未安装 · 可跳过'),
        ),
        el('div', { className: 'cloud-list', 'data-testid': 'sources-grid' },
          ...OFFICE_APPS.map((app) => el('div', { className: 'cloud-row' },
            el('span', { className: 'source-glyph', style: `background:${app.color};` }, app.glyph),
            el('div', { className: 'cloud-row-main' },
              el('div', { style: 'font-weight:600;font-size:13px;' }, app.name),
              el('div', { className: 'deal-summary', style: 'font-size:11.5px;' }, app.desc),
            ),
            el('button', { className: 'btn sm', type: 'button', disabled: true, 'data-testid': `source-btn-${app.id}` }, '未安装'),
          )),
        ),
      )
      inner.append(cloudPanel)

      // Clean bridge banner for custom ERP/CRM
      const bridge = el('div', { className: 'bridge-banner' },
        el('div', null,
          el('strong', null, '想接自建财务账套、客户管理系统或企业邮箱？'),
          el('div', { className: 'deal-summary' }, '用独立配置通道让 AI 助手一步步生成只读方案，经你确认才生效。'),
        ),
        el('button', { className: 'btn primary sm', type: 'button', 'data-testid': 'single-ai-intake-btn' }, '让 AI 帮我接 →'),
      )
      bridge.querySelector('[data-testid="single-ai-intake-btn"]')!.addEventListener('click', () => { state.configTab = 'advanced'; state.itPerspective = false; render() })
      inner.append(bridge)
    }

    if (state.configTab === 'lineage') {
      inner.append(
        el('div', { className: 'kpi-4', 'data-testid': 'lineage-kpi-grid' },
          el('div', { className: 'kpi-box' }, el('span', { className: 'wallet-label' }, '经营账表'), el('div', { className: 'kpi-box-val tabular' }, String(tablesCount))),
          el('div', { className: 'kpi-box' }, el('span', { className: 'wallet-label' }, '沟通纪要'), el('div', { className: 'kpi-box-val tabular' }, String(docsCount))),
          el('div', { className: 'kpi-box' }, el('span', { className: 'wallet-label' }, '规则与快照'), el('div', { className: 'kpi-box-val tabular' }, String(metaCount))),
          el('div', { className: 'kpi-box' }, el('span', { className: 'wallet-label' }, '跳过或未读'), el('div', { className: 'kpi-box-val tabular' }, '0')),
        ),
        el('div', { className: 'panel-card' },
          el('strong', null, `全部已读文件（业务目录：生意管家/ · 共 ${DATA.sourceFiles.length} 份）`),
          el('div', { className: 'table-scroll' },
            el('table', { className: 'clean-table', 'data-testid': 'lineage-files-table' },
              el('thead', null, el('tr', null, el('th', null, '资料名称'), el('th', null, '文件路径'), el('th', null, '类型'), el('th', null, '状态'), el('th', null, '行数'))),
              el('tbody', null, ...DATA.sourceFiles.map((f) => el('tr', null,
                el('td', { style: 'font-weight:600;' }, bossFriendlyFileName(f.file, f.kind)),
                el('td', { style: 'color:var(--muted);' }, f.file),
                el('td', null, f.kind === 'table' ? '经营账表' : f.kind === 'document' ? '沟通纪要' : f.kind === 'rules' ? '口径规则' : '历史快照'),
                el('td', null, el('span', { className: 'chip ok' }, '已读取')),
                el('td', { className: 'tabular' }, f.rows !== null ? String(f.rows) : '—'),
              ))),
            ),
          ),
        ),
      )
    }

    if (state.configTab === 'rules') {
      const arch = DATA.archetypes.find((a) => a.id === state.selectedArchId) ?? DATA.archetypes[0]
      const saved = state.savedOverridesByArch[arch.id]
      const floorKey = 'floorNetMarginBps' in arch.defaultThresholds ? 'floorNetMarginBps' : 'floorMarginBps'
      const targetKey = 'targetNetMarginBps' in arch.defaultThresholds ? 'targetNetMarginBps' : 'targetMarginBps'
      const baseFloorBps = saved?.floorBps ?? arch.thresholds[floorKey] ?? 1200
      const baseTargetBps = saved?.targetBps ?? arch.thresholds[targetKey] ?? 1800
      const defaultFloorPct = formatBpsAsPercentInput(arch.defaultThresholds[floorKey] ?? 1200)
      const defaultTargetPct = formatBpsAsPercentInput(arch.defaultThresholds[targetKey] ?? 1800)
      const floorText = state.customFloorPctByArch[arch.id] ?? formatBpsAsPercentInput(baseFloorBps)
      const targetText = state.customTargetPctByArch[arch.id] ?? formatBpsAsPercentInput(baseTargetBps)
      const floorParsed = parsePercentInputToBps(floorText)
      const targetParsed = parsePercentInputToBps(targetText)
      const anySaved = Object.keys(state.savedOverridesByArch).length > 0

      const activeCountByArch = new Map<string, number>()
      for (const d of DATA.deals) {
        if (d.stage === 'past') continue
        activeCountByArch.set(d.archetypeId, (activeCountByArch.get(d.archetypeId) ?? 0) + 1)
      }

      inner.append(
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
          el('div', null,
            el('strong', { style: 'font-size:15px;' }, '按生意分类设定毛利底线与规矩'),
            el('div', { className: 'deal-summary' }, '每类生意与每条必谈规矩都有唯一编码（人机通用，向管家提问或维护时可直接报编码）。'),
          ),
          el('span', { className: `chip ${anySaved ? 'ok' : 'muted'}`, 'data-testid': 'rules-global-badge' }, anySaved ? '已有公司定制' : '当前用默认标准'),
        ),
      )

      const archGrid = el('div', { className: 'arch-grid' })
      for (const a of DATA.archetypes) {
        const isTrueCustom = Boolean(state.savedOverridesByArch[a.id]) || a.hasTrueOverride
        const runningCnt = activeCountByArch.get(a.id) ?? 0
        const rightTag = isTrueCustom
          ? el('span', { className: 'chip ok', style: 'font-size:10px;' }, '已定制')
          : runningCnt > 0
            ? el('span', { className: 'chip brand tabular', style: 'font-size:10px;' }, `在跑 ${runningCnt} 单`)
            : null
        const btn = el('button', {
          className: `arch-card${a.id === arch.id ? ' active' : ''}`,
          type: 'button',
          'data-testid': `arch-btn-${a.id}`,
          'data-archetype-slug': a.slug,
        },
          el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:6px;' },
            el('span', { className: 'code-id-row' },
              el('span', { className: 'code-num tabular' }, a.code),
              el('span', { className: 'code-slug' }, a.id),
            ),
            rightTag,
          ),
          el('strong', { style: 'font-size:13.5px;' }, a.nameZh),
          el('span', { style: 'font-size:11.5px;color:var(--muted);' }, `核心口径：${a.primaryMetricLabelZh}`),
        )
        btn.addEventListener('click', () => { state.selectedArchId = a.id; render() })
        archGrid.append(btn)
      }
      inner.append(archGrid)

      const qDemo = arch.id === 'fixed-delivery' ? DATA.quotes[0] : undefined
      let previewText = `当前账本暂无「${arch.code} · ${arch.nameZh}」正式报价单；保存后新录该类报价将按底线 ${floorText}%、目标 ${targetText}% 自动核算。`
      let hasLiveQuotePreview = false
      if (qDemo && floorParsed.ok && targetParsed.ok) {
        const rules: QuoteRules = {
          floorMarginBps: floorParsed.value,
          targetMarginBps: targetParsed.value,
          maxStandardWarrantyYears: 2,
          minAdvanceRatioBps: 3000,
          fundingDaysAlert: 120,
        }
        const evalRes = evaluateQuoteSandbox(qDemo.inputs, {}, rules, null)
        previewText = `试算效果：江北机场原报价真实毛利 ${formatBpsBig(evalRes.sim.costs.grossMarginBps)} → 按新底线 ${floorText}% 判定为「${evalRes.sim.verdict}」`
        hasLiveQuotePreview = true
      }

      const isSlugCopied = state.copiedId === arch.slug
      const editor = el('div', { className: 'panel-card', 'data-testid': 'rules-arch-editor' },
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
          el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
            el('span', { className: 'code-num tabular' }, arch.code),
            el('strong', { style: 'font-size:14.5px;' }, `${arch.nameZh} · 底线与规矩`),
          ),
          el('button', {
            className: `id-copy-btn${isSlugCopied ? ' copied' : ''}`,
            type: 'button',
            title: '点击复制分类唯一编码，人机对话或配置维护通用',
            'data-testid': 'copy-arch-slug-btn',
          }, isSlugCopied ? `已复制 ${arch.slug}` : `唯一编码：${arch.slug} · 复制`),
        ),
        el('div', { className: `rule-preview-banner${hasLiveQuotePreview ? '' : ' muted-note'}`, 'data-testid': 'rules-live-preview' }, previewText),
        el('div', { className: 'field-grid' },
          el('div', { className: 'field-box' },
            el('label', { className: 'field-label', for: 'v9-floor-pct' },
              el('span', { style: 'display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;' },
                '底线毛利率（%）',
                el('span', { className: 'param-key-code', 'data-testid': 'floor-param-key' }, floorKey),
              ),
              el('span', { className: 'tabular', style: 'color:var(--brand);' }, `${floorText}%`),
            ),
            el('input', {
              id: 'v9-floor-pct', className: 'input tabular', type: 'number', step: '0.5', min: '0', max: '100',
              value: floorText, 'data-testid': 'v9-floor-pct-input',
            }),
            el('span', { className: 'deal-summary tabular' }, floorParsed.ok ? `默认 ${defaultFloorPct}% · 低于此线自动判定「不能接」` : floorParsed.reason),
          ),
          el('div', { className: 'field-box' },
            el('label', { className: 'field-label', for: 'v9-target-pct' },
              el('span', { style: 'display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;' },
                '目标毛利率（%）',
                el('span', { className: 'param-key-code', 'data-testid': 'target-param-key' }, targetKey),
              ),
              el('span', { className: 'tabular', style: 'color:var(--brand);' }, `${targetText}%`),
            ),
            el('input', {
              id: 'v9-target-pct', className: 'input tabular', type: 'number', step: '0.5', min: '0', max: '100',
              value: targetText, 'data-testid': 'v9-target-pct-input',
            }),
            el('span', { className: 'deal-summary tabular' }, targetParsed.ok ? `默认 ${defaultTargetPct}% · 达到此线且条款无违约判定「能接」` : targetParsed.reason),
          ),
        ),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' },
          el('button', {
            className: 'btn primary', type: 'button', 'data-testid': 'v9-save-rules-btn',
            disabled: !floorParsed.ok || !targetParsed.ok,
          }, '保存并生效'),
          el('button', {
            className: 'btn', type: 'button', 'data-testid': 'v9-reset-rules-btn',
            disabled: !saved,
          }, '恢复默认'),
        ),
        // Explicit Canonical Clause Rule IDs (Human + Agent shared addressing!)
        arch.clauseRules.length > 0 ? el('div', { style: 'display:flex;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid var(--border);', 'data-testid': 'rules-clause-id-section' },
          el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
            el('strong', { style: 'font-size:13px;' }, `本类必谈条款规矩（${arch.clauseRules.length} 条 · 点编码可复制给管家）`),
          ),
          el('div', { className: 'clause-id-list' },
            ...arch.clauseRules.map((cr) => {
              const sevClass = cr.severity === 'danger' ? 'danger' : cr.severity === 'warn' ? 'warn' : 'info'
              const isRuleCopied = state.copiedId === cr.id
              const pillBtn = el('button', {
                className: `clause-id-pill${isRuleCopied ? ' copied' : ''}`,
                type: 'button',
                title: '点击复制规矩唯一编码',
                'data-testid': `clause-id-${cr.id}`,
              }, isRuleCopied ? `已复制 ${cr.id}` : cr.id)
              pillBtn.addEventListener('click', () => copyCanonicalId(cr.id))
              return el('div', { className: 'clause-id-row' },
                el('span', { className: `clause-sev-dot ${sevClass}` }),
                pillBtn,
                el('span', { style: 'color:var(--ink-2);flex:1 1 auto;min-width:180px;' }, cr.label),
              )
            }),
          ),
        ) : null,
        (arch.attachedWorkflowIds && arch.attachedWorkflowIds.length > 0) ? el('div', { className: 'wf-id-strip', 'data-testid': 'rules-workflow-ids' },
          el('span', null, '关联审单流程编码：'),
          ...arch.attachedWorkflowIds.map((wfId) => {
            const isWfCopied = state.copiedId === wfId
            const b = el('button', {
              className: `clause-id-pill${isWfCopied ? ' copied' : ''}`,
              type: 'button',
              title: '点击复制审单流程编码',
            }, isWfCopied ? `已复制 ${wfId}` : wfId)
            b.addEventListener('click', () => copyCanonicalId(wfId))
            return b
          }),
        ) : null,
      )

      editor.querySelector('[data-testid="copy-arch-slug-btn"]')!.addEventListener('click', () => copyCanonicalId(arch.slug))
      editor.querySelector('[data-testid="v9-floor-pct-input"]')!.addEventListener('change', (ev) => {
        state.customFloorPctByArch[arch.id] = (ev.target as HTMLInputElement).value
        render()
      })
      editor.querySelector('[data-testid="v9-target-pct-input"]')!.addEventListener('change', (ev) => {
        state.customTargetPctByArch[arch.id] = (ev.target as HTMLInputElement).value
        render()
      })
      editor.querySelector('[data-testid="v9-save-rules-btn"]')!.addEventListener('click', () => {
        if (!floorParsed.ok || !targetParsed.ok) return
        state.savedOverridesByArch[arch.id] = { floorBps: floorParsed.value, targetBps: targetParsed.value }
        render()
      })
      editor.querySelector('[data-testid="v9-reset-rules-btn"]')!.addEventListener('click', () => {
        delete state.savedOverridesByArch[arch.id]
        delete state.customFloorPctByArch[arch.id]
        delete state.customTargetPctByArch[arch.id]
        render()
      })
      inner.append(editor)

      const legacy = el('details', { className: 'details-box', 'data-testid': 'legacy-rules-details' },
        el('summary', null, '高级：阶段成交概率与全局参数（仅管理员）'),
        el('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:10px;' },
          el('div', { className: 'deal-summary' }, '各销售阶段成交概率、停滞告警天数等全局参数存于 规则.json；常规毛利率请直接使用上方编辑器保存生效。'),
          el('pre', { className: 'code-pre', 'data-testid': 'rules-json-preview' }, JSON.stringify({
            highConfidenceMinBps: 6000,
            quote: {
              floorMarginBps: floorParsed.ok ? floorParsed.value : 1200,
              targetMarginBps: targetParsed.ok ? targetParsed.value : 1800,
            },
          }, null, 2)),
        ),
      )
      inner.append(legacy)
    }

    if (state.configTab === 'advanced') {
      const switcher = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
        el('strong', { style: 'font-size:15px;' }, 'AI 代配与高级配置'),
        el('div', { className: 'view-switch' },
          el('button', { className: !state.itPerspective ? 'active' : '', type: 'button', 'data-testid': 'adv-ai-tab' }, 'AI 代配顾问'),
          el('button', { className: state.itPerspective ? 'active' : '', type: 'button', 'data-testid': 'adv-it-tab' }, 'IT 控制台'),
        ),
      )
      switcher.querySelector('[data-testid="adv-ai-tab"]')!.addEventListener('click', () => { state.itPerspective = false; render() })
      switcher.querySelector('[data-testid="adv-it-tab"]')!.addEventListener('click', () => { state.itPerspective = true; render() })
      inner.append(switcher)

      if (!state.itPerspective) {
        const card = el('div', { className: 'panel-card', 'data-testid': 'adv-ai-clean-state' },
          el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
            el('span', { className: 'chip ok' }, '独立配置通道'),
            el('span', { className: 'deal-summary' }, '不接触你的客户消息、邮件与经营原表；所有接入方案都须你亲自点确认才生效。'),
          ),
          !state.showExampleProposal
            ? el('div', { style: 'border:1px dashed var(--border-strong);border-radius:10px;padding:18px;text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center;' },
              el('strong', null, '暂未接入外部业务系统'),
              el('span', { className: 'deal-summary' }, '在下方告诉助手你想接的财务或客户管理软件，或先看一个离线演练示例。'),
              el('button', { className: 'btn sm', type: 'button', 'data-testid': 'show-example-proposal-btn' }, '看一个「用友财务」接入示例（演练）'),
            )
            : el('div', { style: 'border:1px solid var(--warn-border);background:var(--warn-soft);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:6px;', 'data-testid': 'example-proposal-card' },
              el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;' },
                el('strong', null, '示例演练：用友财务 · 只读回款查询方案'),
                el('span', { className: `chip ${state.exampleProposalApplied ? 'ok' : 'warn'}` }, state.exampleProposalApplied ? '演练已生效' : '示例 · 非真实系统'),
              ),
              el('span', { className: 'deal-summary' }, '仅开启 3 项只读查询，自动拦下全部修改、删除和付款动作。'),
              el('div', { style: 'display:flex;gap:8px;' },
                el('button', { className: 'btn primary sm', type: 'button', 'data-testid': 'apply-example-btn' }, state.exampleProposalApplied ? '撤销演练' : '体验确认生效'),
                el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'hide-example-btn' }, '收起示例'),
              ),
            ),
          state.aiPromptError ? el('div', { className: 'verdict-box danger' }, state.aiPromptError) : null,
          el('div', { style: 'display:flex;gap:8px;' },
            el('input', { className: 'input', type: 'text', placeholder: '说说你想接什么资料（请勿粘贴真实密码或密钥）…', value: state.aiDraft, 'data-testid': 'ai-draft-input' }),
            el('button', { className: 'btn primary', type: 'button', 'data-testid': 'ai-send-btn' }, '发送'),
          ),
        )
        const showBtn = card.querySelector('[data-testid="show-example-proposal-btn"]')
        if (showBtn) showBtn.addEventListener('click', () => { state.showExampleProposal = true; render() })
        const applyBtn = card.querySelector('[data-testid="apply-example-btn"]')
        if (applyBtn) applyBtn.addEventListener('click', () => { state.exampleProposalApplied = !state.exampleProposalApplied; render() })
        const hideBtn = card.querySelector('[data-testid="hide-example-btn"]')
        if (hideBtn) hideBtn.addEventListener('click', () => { state.showExampleProposal = false; state.exampleProposalApplied = false; render() })
        card.querySelector('[data-testid="ai-draft-input"]')!.addEventListener('input', (ev) => { state.aiDraft = (ev.target as HTMLInputElement).value })
        card.querySelector('[data-testid="ai-send-btn"]')!.addEventListener('click', () => {
          if (/sk-|github_pat_/i.test(state.aiDraft)) {
            state.aiPromptError = '已本地拦截疑似明文密钥，零字节发往模型。'
          } else {
            state.aiPromptError = ''
            state.showExampleProposal = true
          }
          render()
        })
        inner.append(card)
      } else {
        inner.append(
          el('div', { className: 'panel-card' },
            el('strong', null, '外部系统连接状态'),
            el('div', { className: 'deal-summary' }, '当前为本机离线预览，尚未接入外部财务或 CRM 服务。'),
          ),
          el('details', { className: 'details-box' },
            el('summary', null, '安全自检记录（仅 IT 运维查看）'),
            el('div', { className: 'deal-summary', style: 'margin-top:8px;' }, '写入操作自动拦截、明文密钥本地拦截与批量校验均默认开启。'),
          ),
        )
      }
    }

    col.append(topbar, el('div', { className: 'page-scroll' }, inner))
    return col
  }

  function computeLiveSandbox(q: QuoteRecord) {
    const wanVal = Math.max(1, Number(state.sandboxQuoteWan) || 880)
    const pdVal = Math.max(1, Number(state.sandboxPersonDays) || 1200)
    const warVal = Math.max(0, Math.min(60, Math.floor(Number(state.sandboxWarrantyYears) || 0)))
    const fundVal = Math.max(0, Math.min(1095, Math.floor(Number(state.sandboxFundingDays) || 0)))
    const advVal = Math.max(0, Math.min(100, Number(state.sandboxAdvancePct) || 0))
    return evaluateQuoteSandbox(
      q.inputs,
      {
        quoteAmountCents: Math.round(wanVal * 1_000_000),
        personDaysHundredths: Math.round(pdVal * 100),
        warrantyYears: warVal,
        fundingDays: fundVal,
        advanceRatioBps: Math.round(advVal * 100),
      },
      makeQuoteRules(state),
      null,
    )
  }

  function findPeekInfoForFile(file: string): { readonly label: string; readonly excerpt: string; readonly verified: boolean } {
    for (const orig of Object.values(DATA.originalsById)) {
      if (orig.file === file) {
        if (orig.kind === 'document' && typeof orig.text === 'string' && orig.text.trim().length > 0) {
          return { label: '已核对原文', excerpt: orig.text.trim().slice(0, 240), verified: true }
        }
        if (orig.kind === 'table' && orig.row && Array.isArray(orig.row.headers) && Array.isArray(orig.row.values)) {
          const rowHeaders = orig.row.headers
          const rowValues = orig.row.values
          const preview = rowHeaders.slice(0, 6).map((h, i) => {
            const raw = rowValues[i] ?? ''
            const val = /金额|报价|成本|垫资/.test(h) && /^\d+$/.test(raw) ? formatWan(Number(raw) * 100) : raw
            return `${h}: ${val}`
          }).join(' · ')
          return { label: '原表样例行', excerpt: preview, verified: true }
        }
        if (orig.kind === 'snapshot' && typeof orig.text === 'string' && orig.text.trim().length > 0) {
          const clean = orig.excerpt ? readableExcerpt({ kind: 'snapshot', file, excerpt: orig.excerpt, verified: true }) : orig.text.trim().slice(0, 200)
          return { label: '历史快照', excerpt: `${orig.locator ? `${orig.locator.replace(/^opportunities\./, '商机 ')} · ` : ''}${clean}`, verified: true }
        }
      }
    }
    if (file.endsWith('规则.json')) {
      return { label: '当前标准', excerpt: '底线毛利率 12% · 目标毛利率 18% · 质保上限 2 年 · 垫资警戒 120 天', verified: true }
    }
    if (file.includes('快照/')) {
      return { label: '历史快照', excerpt: '记录历史商机基线，用于核查「金额涨了但阶段没动」与历史变动。', verified: true }
    }
    return { label: '已读取', excerpt: '文件已纳入当前账本，点击下方按钮可引用到左侧对话。', verified: true }
  }

  function fillComposerDraft(text: string): void {
    state.composerDraft = text
    render()
    queueMicrotask(() => {
      const ta = root?.querySelector('.composer-input') as HTMLTextAreaElement | null
      ta?.focus()
    })
  }

  function renderRightbar(): HTMLElement | null {
    if (!state.rightOpen) return null
    const rb = el('aside', { className: 'rightbar', 'data-testid': 'v9-rightbar' })
    const tabRow = el('div', { className: 'rb-tabs' })
    const items: readonly [RightTab, string, SvgIconName][] = [
      ['dossier', '本单台账', 'book'],
      ['sandbox', '报价试算', 'sliders'],
      ['files', '业务资料', 'folder'],
    ]
    for (const [k, label, iconName] of items) {
      const b = el('button', {
        className: `rb-tab${state.rightTab === k ? ' active' : ''}`,
        type: 'button',
        'data-testid': `rb-tab-${k}`,
      }, svgIcon(iconName, 13), label)
      b.addEventListener('click', () => { state.rightTab = k; render() })
      tabRow.append(b)
    }
    const close = el('button', { className: 'rb-close', type: 'button', 'aria-label': '收起右栏' }, '×')
    close.addEventListener('click', () => { state.rightOpen = false; render() })
    tabRow.append(close)

    const body = el('div', { className: 'rb-body' })
    const q = DATA.quotes[0]
    const liveEval = q ? computeLiveSandbox(q) : null

    if (state.rightTab === 'dossier') {
      const floorGapCents = q ? q.floorPriceCents - q.inputs.quoteAmountCents : 0
      const advPct = q ? Math.round(q.inputs.advanceRatioBps / 100) : 0
      body.append(
        el('div', { style: 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px;' },
          el('div', null,
            el('strong', { style: 'font-size:14px;' }, q?.project ?? '江北机场智慧运维一期'),
            el('div', { className: 'code-id-row', style: 'margin-top:3px;', 'data-testid': 'rb-dossier-arch-id' },
              el('span', { className: 'code-num tabular' }, '01'),
              el('span', { className: 'code-slug' }, '01-fixed-delivery'),
            ),
          ),
          el('span', { className: 'chip danger' }, q?.verdict ?? '不能接'),
        ),
        el('div', { className: 'fact-grid' },
          el('div', { className: 'fact-tile' },
            el('span', { className: 'fact-label' }, '真实毛利率'),
            el('strong', { className: 'fact-main tabular', style: 'color:var(--danger);font-size:16px;' }, q ? formatBpsBig(BigInt(q.trueMarginBps)) : '—'),
            el('span', { className: 'fact-sub tabular' }, `底线 ${q ? formatBpsAsPercentInput(q.floorMarginBps) : '12'}%`),
          ),
          el('div', { className: 'fact-tile', title: q ? `精确含税底线：${formatYuan(q.floorPriceCents)}` : undefined },
            el('span', { className: 'fact-label' }, '含税底线价'),
            el('strong', { className: 'fact-main tabular', style: 'font-size:16px;' }, q ? formatWan(q.floorPriceCents) : '—'),
            el('span', { className: 'fact-sub tabular' }, q ? `原报 ${formatWan(q.inputs.quoteAmountCents)}${floorGapCents > 0 ? ` · 少 ${formatWan(floorGapCents)}` : ''}` : '—'),
          ),
        ),
        // Condition cards with explicit benchmarks (zero guesswork!)
        q ? el('div', { className: 'rb-terms-strip' },
          el('div', { className: `rb-term-card tabular${advPct < 30 ? ' warn' : ' ok'}` },
            el('span', { className: 'rb-term-val' }, `首付 ${advPct}%`),
            el('span', { className: 'rb-term-rule' }, '要求 ≥30%'),
          ),
          el('div', { className: `rb-term-card tabular${q.inputs.warrantyYears > 2 ? ' warn' : ' ok'}` },
            el('span', { className: 'rb-term-val' }, `质保 ${q.inputs.warrantyYears} 年`),
            el('span', { className: 'rb-term-rule' }, '上限 2 年'),
          ),
          el('div', { className: `rb-term-card tabular${q.inputs.fundingDays > 120 ? ' warn' : ' ok'}` },
            el('span', { className: 'rb-term-val' }, `账期 ${q.inputs.fundingDays} 天`),
            el('span', { className: 'rb-term-rule' }, '警戒 120 天'),
          ),
        ) : null,
        el('div', { className: 'panel-card', style: 'padding:11px 12px;gap:8px;' },
          el('strong', { style: 'font-size:12.5px;' }, `必谈条款（${q?.mustNegotiate.length ?? 0} 条）`),
          el('div', { className: 'rb-must-list' },
            ...(q?.mustNegotiate ?? []).map((m, idx) => {
              const ruleId = MUST_NEGOTIATE_RULE_ID[m.key]
              return el('div', { className: 'rb-must-item', 'data-testid': 'rb-must-negotiate-item' },
                el('span', { className: 'rb-must-num tabular' }, String(idx + 1)),
                el('span', { className: 'rb-must-text' },
                  el('strong', null, `${m.label}：`),
                  m.demand,
                  ruleId ? ' ' : null,
                  ruleId ? el('span', { className: 'param-key-code', style: 'font-size:10px;' }, ruleId) : null,
                ),
              )
            }),
          ),
        ),
      )

      const askCard = el('div', { className: 'rb-context-card', 'data-testid': 'rb-dossier-quick-asks', style: 'margin-top:auto;' },
        el('div', { className: 'rb-context-head' }, svgIcon('spark', 13), '顺手可问管家（点即填入左侧）'),
        el('div', { className: 'rb-ask-list' }),
      )
      const askList = askCard.querySelector('.rb-ask-list')!
      const quickQuestions: readonly [SvgIconName, string, string][] = [
        ['sliders', '要守住 12% 底线，首付和质保怎么交换？', '江北机场（BJ-2026-1201）：要守住 12% 毛利底线，首付比例、垫资天数和质保年限怎么交换最现实？'],
        ['alert', '按历史同类人天跑，最坏会亏多少？', '江北机场（BJ-2026-1201）：请按历史同类工程人天中位数做压力核查，最坏情况毛利率和亏损金额是多少？'],
        ['doc', '帮我整理一页给客户的温和谈判提纲', '江北机场（BJ-2026-1201）：请基于已核对的 5 条必谈条款，帮我写一页温和但守住底线的内部谈判提纲。'],
      ]
      for (const [iconName, label, prompt] of quickQuestions) {
        const chip = el('button', { className: 'rb-ask-chip', type: 'button', 'data-testid': `rb-quick-ask-${iconName}` },
          svgIcon(iconName, 13),
          el('span', null, label),
          svgIcon('arrow-right', 12),
        )
        chip.addEventListener('click', () => fillComposerDraft(prompt))
        askList.append(chip)
      }
      body.append(askCard)
    }

    if (state.rightTab === 'sandbox' && q && liveEval) {
      const curMargin = Number(liveEval.sim.costs.grossMarginBps ?? 0n)
      const pinPct = Math.max(0, Math.min(100, ((curMargin + 1000) / 4000) * 100))
      body.append(
        el('div', { className: 'panel-card', style: 'padding:12px;gap:6px;' },
          el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' },
            el('strong', { className: 'tabular', style: 'font-size:20px;' }, formatBpsBig(liveEval.sim.costs.grossMarginBps)),
            el('span', { className: `chip ${liveEval.sim.verdict === '不能接' ? 'danger' : liveEval.sim.verdict === '有条件接' ? 'warn' : 'ok'}` }, liveEval.sim.verdict),
          ),
          el('div', { className: 'deal-summary tabular' }, `含税底线 ${formatWan(q.floorPriceCents)} · 仅试算推演，不改原表`),
          el('div', { className: 'ruler' },
            el('span', { className: 'ruler-tick', style: 'left:25%;', title: '0% 盈亏线' }),
            el('span', { className: 'ruler-tick', style: 'left:55%;', title: '底线 12%' }),
            el('span', { className: 'ruler-pin', style: `left:${pinPct}%;` }),
          ),
        ),
        el('div', { className: 'field-box' },
          el('label', { className: 'field-label' }, '含税报价（万元）'),
          el('input', { className: 'input tabular', type: 'number', value: state.sandboxQuoteWan, 'data-testid': 'rb-sb-wan' }),
        ),
        el('div', { className: 'field-box' },
          el('label', { className: 'field-label' }, '实施人天（天）'),
          el('input', { className: 'input tabular', type: 'number', value: state.sandboxPersonDays, 'data-testid': 'rb-sb-pd' }),
        ),
        el('div', { className: 'field-grid' },
          el('div', { className: 'field-box' },
            el('label', { className: 'field-label' }, '质保（年）'),
            el('input', { className: 'input tabular', type: 'number', value: state.sandboxWarrantyYears, 'data-testid': 'rb-sb-war' }),
          ),
          el('div', { className: 'field-box' },
            el('label', { className: 'field-label' }, '账期（天）'),
            el('input', { className: 'input tabular', type: 'number', value: state.sandboxFundingDays, 'data-testid': 'rb-sb-fund' }),
          ),
        ),
        el('div', { className: 'field-box' },
          el('label', { className: 'field-label' }, '首付款比例（%）'),
          el('input', { className: 'input tabular', type: 'number', value: state.sandboxAdvancePct, 'data-testid': 'rb-sb-adv' }),
        ),
        el('div', { className: 'rb-context-card', 'data-testid': 'rb-sandbox-presets', style: 'margin-top:auto;' },
          el('div', { className: 'rb-context-head' }, svgIcon('spark', 13), '一键试算常见方案'),
          el('div', { className: 'rb-ask-list' },
            el('button', { className: 'rb-ask-chip', type: 'button', 'data-testid': 'rb-preset-target-price' },
              svgIcon('sliders', 13), el('span', null, '提价到目标线 (¥986万)'), svgIcon('arrow-right', 12),
            ),
            el('button', { className: 'rb-ask-chip', type: 'button', 'data-testid': 'rb-preset-cut-pd' },
              svgIcon('alert', 13), el('span', null, '压人天 15% (1020 天)'), svgIcon('arrow-right', 12),
            ),
            el('button', { className: 'rb-ask-chip', type: 'button', 'data-testid': 'rb-preset-terms' },
              svgIcon('shield', 13), el('span', null, '首付 30% + 质保 2 年'), svgIcon('arrow-right', 12),
            ),
          ),
        ),
      )
      body.querySelector('[data-testid="rb-sb-wan"]')!.addEventListener('change', (e) => { state.sandboxQuoteWan = (e.target as HTMLInputElement).value; render() })
      body.querySelector('[data-testid="rb-sb-pd"]')!.addEventListener('change', (e) => { state.sandboxPersonDays = (e.target as HTMLInputElement).value; render() })
      body.querySelector('[data-testid="rb-sb-war"]')!.addEventListener('change', (e) => { state.sandboxWarrantyYears = (e.target as HTMLInputElement).value; render() })
      body.querySelector('[data-testid="rb-sb-fund"]')!.addEventListener('change', (e) => { state.sandboxFundingDays = (e.target as HTMLInputElement).value; render() })
      body.querySelector('[data-testid="rb-sb-adv"]')!.addEventListener('change', (e) => { state.sandboxAdvancePct = (e.target as HTMLInputElement).value; render() })
      body.querySelector('[data-testid="rb-preset-target-price"]')!.addEventListener('click', () => { state.sandboxQuoteWan = '986'; render() })
      body.querySelector('[data-testid="rb-preset-cut-pd"]')!.addEventListener('click', () => { state.sandboxPersonDays = '1020'; render() })
      body.querySelector('[data-testid="rb-preset-terms"]')!.addEventListener('click', () => {
        state.sandboxAdvancePct = '30'; state.sandboxWarrantyYears = '2'; state.sandboxFundingDays = '120'; render()
      })
    }

    let dockedPeekTray: HTMLElement | null = null
    if (state.rightTab === 'files') {
      const tableFiles = DATA.sourceFiles.filter((f) => f.kind === 'table')
      const docFiles = DATA.sourceFiles.filter((f) => f.kind === 'document')
      const ruleSnapFiles = DATA.sourceFiles.filter((f) => f.kind !== 'table' && f.kind !== 'document')
      const renderGroup = (iconName: SvgIconName, title: string, list: readonly SourceFileItem[]) => {
        const g = el('div', { className: 'rb-file-group' },
          el('div', { className: 'rb-group-head' }, svgIcon(iconName, 12), `${title} (${list.length})`),
        )
        for (const f of list) {
          const isSel = state.rightSelectedFile === f.file
          const row = el('button', {
            className: `rb-file-row${isSel ? ' active' : ''}`,
            type: 'button',
            'data-testid': 'rb-biz-file-row',
            'data-file-path': f.file,
          },
            svgIcon(f.kind === 'table' ? 'table' : f.kind === 'document' ? 'doc' : 'shield', 13),
            el('span', { className: 'rb-file-text' },
              el('span', { className: 'rb-file-title' }, bossFriendlyFileName(f.file, f.kind)),
              el('span', { className: 'rb-file-path' }, f.file),
            ),
            f.rows !== null ? el('span', { className: 'chip muted tabular', style: 'font-size:10px;' }, `${f.rows} 行`) : el('span', { className: 'chip muted', style: 'font-size:10px;' }, f.kind === 'document' ? '纪要' : f.kind === 'rules' ? '规则' : '快照'),
          )
          row.addEventListener('click', () => { state.rightSelectedFile = f.file; render() })
          g.append(row)
        }
        return g
      }
      body.append(
        el('div', { className: 'topbar-meta' }, `生意管家目录 · 共 ${DATA.sourceFiles.length} 份经营文件`),
        renderGroup('table', '经营账表', tableFiles),
        renderGroup('doc', '沟通纪要', docFiles),
        renderGroup('shield', '规则与历史快照', ruleSnapFiles),
      )
      const selItem = DATA.sourceFiles.find((f) => f.file === state.rightSelectedFile)
      const peek = findPeekInfoForFile(state.rightSelectedFile)
      const peekCard = el('div', { className: 'rb-peek-card', 'data-testid': 'rb-file-peek' },
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:6px;' },
          el('strong', { style: 'font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' }, bossFriendlyFileName(state.rightSelectedFile, selItem?.kind ?? 'document')),
          el('span', { className: 'chip ok', style: 'font-size:10px;' }, peek.label),
        ),
        el('p', { className: 'rb-peek-excerpt' }, peek.excerpt),
      )
      dockedPeekTray = el('div', { className: 'rb-peek-tray' }, peekCard)
    }

    const footer = el('footer', { className: 'rb-footer', 'data-testid': 'rb-lower-dock' })
    const cta = el('div', { className: 'rb-dock-cta' })
    if (state.rightTab === 'dossier') {
      cta.append(
        el('div', { className: 'rb-dock-summary' },
          el('span', { className: 'rb-icon-badge danger' }, svgIcon('alert', 14)),
          el('div', { className: 'rb-dock-summary-text' },
            el('span', { className: 'rb-dock-summary-main tabular' }, `${q ? formatBpsBig(BigInt(q.trueMarginBps)) : '—'} · 低于底线`),
            el('span', { className: 'rb-dock-summary-sub' }, `${q?.mustNegotiate.length ?? 0} 条必谈条款待锁`),
          ),
        ),
        el('div', { className: 'rb-dock-btns' },
          el('button', { className: 'btn primary sm', type: 'button', 'data-testid': 'rb-dock-go-sandbox' }, '进沙盒试算'),
        ),
      )
      cta.querySelector('[data-testid="rb-dock-go-sandbox"]')!.addEventListener('click', () => { state.rightTab = 'sandbox'; render() })
    } else if (state.rightTab === 'sandbox' && q && liveEval) {
      const verdict = liveEval.sim.verdict
      const tone = verdict === '不能接' ? 'danger' : verdict === '有条件接' ? 'warn' : 'ok'
      cta.append(
        el('div', { className: 'rb-dock-summary' },
          el('span', { className: `rb-icon-badge ${tone}` }, svgIcon('sliders', 14)),
          el('div', { className: 'rb-dock-summary-text' },
            el('span', { className: 'rb-dock-summary-main tabular', 'data-testid': 'rb-dock-live-verdict' }, `${formatBpsBig(liveEval.sim.costs.grossMarginBps)} · ${verdict}`),
            el('span', { className: 'rb-dock-summary-sub tabular' }, `报价 ¥${state.sandboxQuoteWan}万 · 质保 ${state.sandboxWarrantyYears} 年`),
          ),
        ),
        el('div', { className: 'rb-dock-btns' },
          el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'rb-dock-reset', title: '重置为原报价', 'aria-label': '重置为原报价' }, svgIcon('rotate', 13)),
          el('button', { className: 'btn primary sm', type: 'button', 'data-testid': 'rb-sandbox-insert' }, svgIcon('send', 12), '填入草稿'),
        ),
      )
      cta.querySelector('[data-testid="rb-dock-reset"]')!.addEventListener('click', () => {
        state.sandboxQuoteWan = String(Math.round(q.inputs.quoteAmountCents / 1_000_000))
        state.sandboxPersonDays = String(Math.round(q.inputs.personDaysHundredths / 100))
        state.sandboxWarrantyYears = String(q.inputs.warrantyYears)
        state.sandboxFundingDays = String(q.inputs.fundingDays)
        state.sandboxAdvancePct = String(Math.round(q.inputs.advanceRatioBps / 100))
        render()
      })
      cta.querySelector('[data-testid="rb-sandbox-insert"]')!.addEventListener('click', () => {
        fillComposerDraft(`江北机场（BJ-2026-1201）沙盒推演：含税 ¥${state.sandboxQuoteWan}万，实施 ${state.sandboxPersonDays} 人天，质保 ${state.sandboxWarrantyYears} 年，账期 ${state.sandboxFundingDays} 天，真实毛利 ${formatBpsBig(liveEval.sim.costs.grossMarginBps)}（${verdict}）。请给出谈判建议。`)
      })
    } else {
      const selItem = DATA.sourceFiles.find((f) => f.file === state.rightSelectedFile)
      cta.append(
        el('div', { className: 'rb-dock-summary' },
          el('span', { className: 'rb-icon-badge ok' }, svgIcon('folder', 14)),
          el('div', { className: 'rb-dock-summary-text' },
            el('span', { className: 'rb-dock-summary-main' }, bossFriendlyFileName(state.rightSelectedFile, selItem?.kind ?? 'document')),
            el('span', { className: 'rb-dock-summary-sub tabular' }, `共 ${DATA.sourceFiles.length} 份经营资料`),
          ),
        ),
        el('div', { className: 'rb-dock-btns' },
          el('button', { className: 'btn primary sm', type: 'button', 'data-testid': 'rb-peek-cite-btn' }, svgIcon('send', 12), '引用到对话'),
        ),
      )
      cta.querySelector('[data-testid="rb-peek-cite-btn"]')!.addEventListener('click', () => {
        fillComposerDraft(`请核对「${state.rightSelectedFile}」里的关键数字和风险点，给出原文出处。`)
      })
    }

    const trust = el('div', { className: 'rb-trust-line' },
      el('span', null, `账本更新于 ${DATA.asOf}`),
      el('span', null, '不改动原表'),
    )
    footer.append(cta, trust)

    rb.append(tabRow, body)
    if (dockedPeekTray) rb.append(dockedPeekTray)
    rb.append(footer)
    return rb
  }

  function renderSession(isBlank: boolean): HTMLElement {
    const col = el('div', { className: 'main-col' })
    const sTop = el('header', { className: 'session-topbar', 'data-testid': 'session-topbar' })
    const leftGroup = el('div', { className: 'topbar-left' },
      el('button', { className: 'mobile-menu-btn', type: 'button', 'aria-label': '打开侧栏' }, '☰'),
      isBlank
        ? el('span', { className: 'topbar-title' }, '新问管家')
        : el('div', { className: 'view-switch', 'data-testid': 'session-subview-switch' },
          el('button', { className: state.activeSubView === 'chat' ? 'active' : '', type: 'button', 'data-testid': 'subview-chat' }, '对话'),
          el('button', { className: state.activeSubView === 'desk' ? 'active' : '', type: 'button', 'data-testid': 'subview-desk' }, '决策研判'),
        ),
    )
    leftGroup.querySelector('.mobile-menu-btn')!.addEventListener('click', () => { state.mobileSidebarOpen = !state.mobileSidebarOpen; render() })
    const swChat = leftGroup.querySelector('[data-testid="subview-chat"]')
    const swDesk = leftGroup.querySelector('[data-testid="subview-desk"]')
    if (swChat) swChat.addEventListener('click', () => { state.activeSubView = 'chat'; render() })
    if (swDesk) swDesk.addEventListener('click', () => {
      state.activeSubView = 'desk'
      // Auto-close rightbar when switching to full-canvas 决策研判 so the two NEVER echo side-by-side!
      state.rightOpen = false
      render()
    })

    const rightGroup = el('div', { className: 'topbar-right' })
    if (!isBlank) {
      const dealPill = el('button', {
        className: 'session-deal-pill',
        type: 'button',
        title: '查看本单完整档案',
        'data-testid': 'session-deal-pill',
      },
        svgIcon('book', 12),
        el('span', { className: 'session-capsule-name' }, '江北机场智慧运维一期'),
      )
      dealPill.addEventListener('click', () => openDeal('OPP-1101'))
      rightGroup.append(dealPill)
    }
    const companionToggle = el('button', {
      className: `btn sm${state.rightOpen ? ' toggle-active' : ''}`,
      type: 'button',
      'aria-pressed': state.rightOpen ? 'true' : 'false',
      'data-testid': 'companion-btn',
    }, svgIcon('sidebar', 13), '伴读台')
    companionToggle.addEventListener('click', () => {
      state.rightOpen = !state.rightOpen
      if (state.rightOpen) state.rightTab = 'dossier'
      render()
    })
    rightGroup.append(companionToggle)
    sTop.append(leftGroup, rightGroup)

    const sessionLayout = el('div', { className: 'session-layout' })
    const sessionMain = el('div', { className: 'session-main' })

    if (isBlank) {
      // Vertically composed Hero — ZERO engineering jargon, 1-to-1 aligned with Home's 3 urgent deals!
      const heroWrap = el('div', { className: 'hero-scroll-wrap' })
      const hero = el('div', { className: 'hero-center', 'data-testid': 'v9-session-hero' },
        el('div', { className: 'hero-greeting' },
          el('h1', null, '今天想先查哪一单？'),
          el('div', { className: 'pulse-bar', 'data-testid': 'v9-hero-pulse' },
            el('span', { className: 'tabular' }, '本季签约缺口 ', el('strong', { style: 'color:var(--danger);' }, formatWan(DATA.overviewFigures.gapCents))),
            el('span', null, '·'),
            el('span', { className: 'tabular' }, '已排期待收 ', el('strong', null, formatWan(DATA.cashSummary?.scheduledOutstandingCents))),
            el('span', null, '·'),
            el('span', { className: 'tabular' }, '逾期 ', el('strong', { style: 'color:var(--danger);' }, formatWan(DATA.cashSummary?.overdueCents))),
          ),
        ),
        el('div', { className: 'hero-card-grid' },
          el('button', { className: 'hero-card', type: 'button', 'data-testid': 'hero-card-quote' },
            el('span', { className: 'chip danger', style: 'align-self:flex-start;' }, '报价低于底线'),
            el('strong', { className: 'hero-card-metric tabular', style: 'color:var(--danger);' }, '8.86% 毛利'),
            el('strong', null, '江北机场 · 报价压线核查'),
            el('span', { className: 'deal-summary' }, '原报 ¥880 万，距 12% 底线少 ¥33.52 万'),
          ),
          el('button', { className: 'hero-card', type: 'button', 'data-testid': 'hero-card-overdue' },
            el('span', { className: 'chip danger', style: 'align-self:flex-start;' }, '回款逾期 11 天'),
            el('strong', { className: 'hero-card-metric tabular', style: 'color:var(--danger);' }, formatWan(DATA.cashSummary?.overdueCents)),
            el('strong', null, '宁海化工 · 回款催收核对'),
            el('span', { className: 'deal-summary' }, '2026-12-15 节点未到账，整理催款提纲'),
          ),
          el('button', { className: 'hero-card warn', type: 'button', 'data-testid': 'hero-card-deal' },
            el('span', { className: 'chip warn', style: 'align-self:flex-start;' }, '推进受阻'),
            el('strong', { className: 'hero-card-metric tabular', style: 'color:var(--warn);' }, '¥900 万'),
            el('strong', null, '岚山港 · 预算与范围摸底'),
            el('span', { className: 'deal-summary' }, '预算口与决策人未锁，核查推进卡点'),
          ),
        ),
      )
      hero.querySelector('[data-testid="hero-card-quote"]')!.addEventListener('click', () => openSession('session-active', true))
      hero.querySelector('[data-testid="hero-card-overdue"]')!.addEventListener('click', () => openDeal('HT-2026-047'))
      hero.querySelector('[data-testid="hero-card-deal"]')!.addEventListener('click', () => openDeal('OPP-1102'))
      heroWrap.append(hero)
      sessionMain.append(heroWrap)
    } else {
      const scrollBody = el('div', { className: 'page-scroll', style: 'padding-bottom:24px;' })
      const q0Ref = DATA.quotes[0]
      if (state.activeSubView === 'chat') {
        const floorGapCents = q0Ref ? q0Ref.floorPriceCents - q0Ref.inputs.quoteAmountCents : 0
        const thread = el('div', { className: 'chat-msg' },
          el('div', { className: 'msg-user' }, '江北机场报价 ¥880 万，首付 20%，质保 3 年，垫资 180 天。帮我核一下能不能接，差多少钱？'),
          el('div', { className: 'msg-ai' },
            el('div', { className: 'ai-verdict-row' },
              el('strong', { style: 'font-size:15px;' }, '结论：按当前报价不能接（真实毛利 8.86%，低于 12% 底线）'),
              el('span', { className: 'chip danger' }, '不能接'),
            ),
            el('div', { className: 'ai-num-grid' },
              el('div', { className: 'ai-num-cell' },
                el('span', { className: 'wallet-label' }, '当前含税报价'),
                el('strong', { className: 'tabular', style: 'font-size:16px;' }, formatWan(q0Ref?.inputs.quoteAmountCents)),
                el('span', { className: 'topbar-meta' }, '首付 20% · 质保 3 年'),
              ),
              el('div', { className: 'ai-num-cell' },
                el('span', { className: 'wallet-label' }, '12% 含税底线价'),
                el('strong', { className: 'tabular', style: 'font-size:16px;color:var(--danger);' }, formatWan(q0Ref?.floorPriceCents)),
                el('span', { className: 'topbar-meta tabular' }, `还差 ${formatWan(floorGapCents)}`),
              ),
              el('div', { className: 'ai-num-cell' },
                el('span', { className: 'wallet-label' }, '18% 含税目标价'),
                el('strong', { className: 'tabular', style: 'font-size:16px;color:var(--ok);' }, formatWan(q0Ref?.targetPriceCents)),
                el('span', { className: 'topbar-meta' }, '且条款需同步达标'),
              ),
            ),
            el('div', { className: 'ai-cite-row' },
              el('span', null, '核对依据：'),
              el('span', { className: 'chip muted' }, '正式报价表 · 第 2 行'),
              el('span', { className: 'chip muted' }, '历史成交项目 · 4 笔参考'),
            ),
          ),
        )
        for (const m of state.extraMessages) {
          if (m.role === 'user') {
            thread.append(el('div', { className: 'msg-user' }, m.body))
          } else {
            thread.append(el('div', { className: 'msg-ai' }, m.title ? el('strong', null, m.title) : null, el('div', { className: 'deal-summary' }, m.body)))
          }
        }
        scrollBody.append(
          thread,
          el('div', { className: 'drift-banner', 'data-testid': 'v9-drift-banner' },
            el('span', null, el('strong', null, '底表有新改动：'), '历史消息原样保留不篡改，建议按最新数据续问对比后再拍板。'),
            el('button', { className: 'btn sm primary', type: 'button', 'data-testid': 'v9-drift-recheck-btn' }, '按最新数据续问'),
          ),
        )
        scrollBody.querySelector('[data-testid="v9-drift-recheck-btn"]')!.addEventListener('click', () => {
          fillComposerDraft('请按最新底表重新核查江北机场毛利率、5 条必谈条款与上轮结论差异。')
        })
      } else if (q0Ref) {
        // TRUE EXECUTIVE DECISION CANVAS: Profit Waterfall Bridge + 3 Real BigInt Reach-Floor Paths (ZERO echo of rightbar!)
        const rules = makeQuoteRules(state)
        const baseCosts = computeQuoteCostsBig(q0Ref.inputs)
        const revCents = baseCosts.revenueExVatCents > 0n ? baseCosts.revenueExVatCents : 1n
        const pctOfRev = (v: bigint) => Math.max(4, Math.min(100, Number((v * 100n) / revCents)))
        const directCents = BigInt(q0Ref.inputs.directCostCents)
        const extrasCostCents = baseCosts.warrantyCostCents + baseCosts.financingCostCents + baseCosts.taxSurchargeCents
        const floorGapCents = q0Ref.floorPriceCents - q0Ref.inputs.quoteAmountCents

        const pathPrice = evaluateQuoteSandbox(q0Ref.inputs, { quoteAmountCents: 986_000_000 }, rules, null)
        const pathPd = evaluateQuoteSandbox(q0Ref.inputs, { personDaysHundredths: 102_000 }, rules, null)
        const pathTerms = evaluateQuoteSandbox(q0Ref.inputs, { advanceRatioBps: 3000, warrantyYears: 2, fundingDays: 120 }, rules, null)

        const bridgeRows: readonly [string, bigint, string][] = [
          ['不含税收入', baseCosts.revenueExVatCents, 'rev'],
          ['直接采购成本', directCents, 'cost'],
          ['实施人力成本', baseCosts.laborCostCents, 'cost'],
          ['质保/资金/税费', extrasCostCents, 'risk'],
          ['最终真实毛利', baseCosts.grossProfitCents, 'profit'],
        ]

        const deskWrap = el('div', { className: 'desk-inner', 'data-testid': 'v9-session-desk' },
          el('div', { className: 'desk-card' },
            el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
              el('div', null,
                el('strong', { style: 'font-size:16px;' }, '决策研判 · 江北机场智慧运维一期'),
                el('div', { className: 'deal-summary', style: 'font-size:12px;' }, '一页看清钱花在哪、哪条谈判路径能达 12% 底线'),
              ),
              el('span', { className: 'chip danger' }, `低于底线 · ${formatBpsBig(baseCosts.grossMarginBps)}`),
            ),
            el('div', { className: 'kpi-4', 'data-testid': 'desk-kpi-grid' },
              el('div', { className: 'kpi-box', style: 'padding:9px 12px;' }, el('span', { className: 'wallet-label' }, '距底线价差'), el('div', { className: 'kpi-box-val tabular', style: 'font-size:19px;color:var(--danger);' }, formatWan(floorGapCents))),
              el('div', { className: 'kpi-box', style: 'padding:9px 12px;' }, el('span', { className: 'wallet-label' }, '全盘已排期待收'), el('div', { className: 'kpi-box-val tabular', style: 'font-size:19px;' }, formatWan(DATA.cashSummary?.scheduledOutstandingCents))),
              el('div', { className: 'kpi-box', style: 'padding:9px 12px;' }, el('span', { className: 'wallet-label' }, '本季签约缺口'), el('div', { className: 'kpi-box-val tabular', style: 'font-size:19px;' }, formatWan(DATA.overviewFigures.gapCents))),
              el('div', { className: 'kpi-box', style: 'padding:9px 12px;' }, el('span', { className: 'wallet-label' }, '全盘逾期回款'), el('div', { className: 'kpi-box-val tabular', style: 'font-size:19px;color:var(--danger);' }, formatWan(DATA.cashSummary?.overdueCents))),
            ),
          ),
          // Profit Waterfall Bridge
          el('div', { className: 'desk-card', 'data-testid': 'desk-profit-bridge' },
            el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
              el('strong', { style: 'font-size:13.5px;' }, '钱花在哪了？（报价 ¥880 万成本利润拆解）'),
              el('span', { className: 'topbar-meta tabular' }, `增值税 ${formatWan(baseCosts.vatCents)} 已先扣除`),
            ),
            el('div', { className: 'bridge-list' },
              ...bridgeRows.map(([label, cents, cls]) => el('div', { className: 'bridge-row' },
                el('span', { className: 'bridge-label' }, label),
                el('div', { className: 'bridge-track' }, el('div', { className: `bridge-fill ${cls}`, style: `width:${pctOfRev(cents)}%;` })),
                el('span', { className: 'bridge-val tabular' }, formatWan(cents)),
              )),
            ),
          ),
          // 3 Real BigInt Negotiation Paths
          el('div', { className: 'desk-card', 'data-testid': 'desk-three-paths' },
            el('strong', { style: 'font-size:13.5px;' }, '三条达线谈判路径对比（实时确定性算账）'),
            el('div', { className: 'path-grid' },
              ...[
                { id: 'price', title: '方案 A · 提价到目标线', sub: '含税提到 ¥986 万（其他不变）', evalRes: pathPrice, draft: '如果我们按方案 A 把含税报价提到 ¥986 万，谈判话术该怎么跟江北机场开口？' },
                { id: 'pd', title: '方案 B · 压人天 15%', sub: '原价 ¥880 万，实施压到 1020 天', evalRes: pathPd, draft: '如果我们按方案 B 保价 ¥880 万但把实施人天压到 1020 天，哪些交付范围必须砍掉写进附件？' },
                { id: 'terms', title: '方案 C · 改回款与质保', sub: '原价 ¥880 万，首付 30%/质保 2 年/120 天', evalRes: pathTerms, draft: '如果客户死咬 ¥880 万不涨价，但同意首付 30%、质保 2 年、账期 120 天，还需要配合砍多少人天才能守住 12% 底线？' },
              ].map((p) => {
                const v = p.evalRes.sim.verdict
                const tone = v === '不能接' ? 'danger' : v === '有条件接' ? 'warn' : 'ok'
                const card = el('div', { className: 'path-card' },
                  el('div', { className: 'path-card-head' },
                    el('strong', { style: 'font-size:12px;' }, p.title),
                    el('span', { className: `chip ${tone}` }, v),
                  ),
                  el('div', { className: 'path-margin tabular' }, formatBpsBig(p.evalRes.sim.costs.grossMarginBps)),
                  el('div', { className: 'deal-summary', style: 'font-size:11.5px;' }, p.sub),
                  el('button', { className: 'btn sm', type: 'button', style: 'margin-top:auto;', 'data-testid': `desk-path-ask-${p.id}` }, '带入对话细聊 →'),
                )
                card.querySelector('button')!.addEventListener('click', () => {
                  state.activeSubView = 'chat'
                  fillComposerDraft(p.draft)
                })
                return card
              }),
            ),
          ),
          el('div', { className: 'drift-banner', style: 'margin-top:0;max-width:none;', 'data-testid': 'v9-desk-drift-banner' },
            el('span', null, el('strong', null, '底表有新改动：'), '当前研判数据已同步至最新日期，历史对话保持原样。'),
            el('button', { className: 'btn sm primary', type: 'button' }, '切回对话续问'),
          ),
        )
        deskWrap.querySelector('[data-testid="v9-desk-drift-banner"] button')!.addEventListener('click', () => { state.activeSubView = 'chat'; render() })
        scrollBody.append(deskWrap)
      }
      sessionMain.append(scrollBody)
    }

    // Composer (clean, zero duplicate 伴读台 button, zero extra "只读" spam!)
    const composerWrap = el('div', { className: 'composer-bar-wrap' })
    const composerBox = el('div', { className: 'composer-box', 'data-testid': 'v9-composer-box' })
    const draftInput = el('textarea', { className: 'composer-input', placeholder: '问钱回不回得来、某单卡在哪，或直接贴一段客户报价/纪要…' })
    draftInput.value = state.composerDraft
    draftInput.addEventListener('input', (ev) => {
      state.composerDraft = (ev.target as HTMLTextAreaElement).value
      const sendBtn = composerBox.querySelector('[data-testid="composer-send-btn"]') as HTMLButtonElement | null
      if (sendBtn) sendBtn.disabled = state.composerDraft.trim().length === 0
    })
    draftInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault()
        sendComposerDraft()
      }
    })

    const controls = el('div', { className: 'composer-controls' },
      el('div', { className: 'composer-left' },
        el('span', { className: 'chip ok' }, svgIcon('lock', 11), '只读保护'),
        el('button', { className: 'btn sm', type: 'button', 'data-testid': 'composer-quick-btn' }, '常用问法 ▾'),
      ),
      el('div', { className: 'composer-right' },
        el('button', {
          className: 'btn primary sm',
          type: 'button',
          disabled: state.composerDraft.trim().length === 0,
          'data-testid': 'composer-send-btn',
        }, svgIcon('send', 12), '发送'),
      ),
    )
    controls.querySelector('[data-testid="composer-quick-btn"]')!.addEventListener('click', () => { state.quickMenuOpen = !state.quickMenuOpen; render() })
    controls.querySelector('[data-testid="composer-send-btn"]')!.addEventListener('click', sendComposerDraft)

    if (state.quickMenuOpen) {
      const pop = el('div', { className: 'quick-popover', 'data-testid': 'v9-quick-popover' },
        el('div', { className: 'qp-title' }, '常用问法（填入草稿）'),
        el('button', { className: 'qp-item', type: 'button', 'data-testid': 'qp-gap-check' },
          el('strong', null, '核查本季签约缺口与逾期'),
          el('span', { className: 'deal-summary' }, '盘点高置信在途与超期回款'),
        ),
        el('button', { className: 'qp-item', type: 'button', 'data-testid': 'qp-bj-terms' },
          el('strong', null, '整理江北机场谈判底牌'),
          el('span', { className: 'deal-summary' }, '按 5 条必谈条款列出让步顺序'),
        ),
        el('button', { className: 'qp-item', type: 'button', 'data-testid': 'qp-overdue-ninghai' },
          el('strong', null, '起草宁海化工催款核对提纲'),
          el('span', { className: 'deal-summary' }, '超期 11 天 · ¥75 万 · 内部草稿'),
        ),
      )
      pop.querySelector('[data-testid="qp-gap-check"]')!.addEventListener('click', () => {
        state.quickMenuOpen = false
        fillComposerDraft('请核查 2026Q4 本季签约缺口、在途高置信商机和当前逾期回款，列出对应单子与原文依据。')
      })
      pop.querySelector('[data-testid="qp-bj-terms"]')!.addEventListener('click', () => {
        state.quickMenuOpen = false
        fillComposerDraft('请结合江北机场（BJ-2026-1201）的 5 条必谈条款，列出守住 12% 底线毛利的谈判让步顺序。')
      })
      pop.querySelector('[data-testid="qp-overdue-ninghai"]')!.addEventListener('click', () => {
        state.quickMenuOpen = false
        fillComposerDraft('请核对宁海化工（HT-2026-047）超期 11 天、¥75 万回款节点，整理一页内部催款核对提纲。')
      })
      composerBox.append(pop)
      queueMicrotask(() => {
        const rect = pop.getBoundingClientRect()
        if (rect.top < 8) pop.classList.add('open-down')
      })
    }

    composerBox.append(draftInput, controls)
    composerWrap.append(composerBox)
    sessionMain.append(composerWrap)

    sessionLayout.append(sessionMain)
    const rb = renderRightbar()
    if (rb) sessionLayout.append(rb)
    col.append(sTop, sessionLayout)
    return col
  }

  function renderCommandPalette(): HTMLElement | null {
    if (!state.cmdOpen) return null
    const backdrop = el('div', { className: 'modal-backdrop', 'data-testid': 'v9-cmd-palette' })
    backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) { state.cmdOpen = false; render() } })
    const modal = el('div', { className: 'cmd-modal', role: 'dialog', 'aria-modal': true, 'aria-label': '搜索单子或页面' })
    const input = el('input', {
      className: 'cmd-input',
      type: 'text',
      placeholder: '输入客户名、单子名或页面（如：北岸医院、宁海、资料与规程）…',
      value: state.cmdQuery,
      'data-testid': 'cmd-input',
    })
    input.addEventListener('input', (ev) => {
      state.cmdQuery = (ev.target as HTMLInputElement).value
      render()
      queueMicrotask(() => (root?.querySelector('[data-testid="cmd-input"]') as HTMLInputElement | null)?.focus())
    })
    modal.append(el('div', { className: 'cmd-input-row' }, svgIcon('search', 15), input, el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'cmd-close-btn' }, '关闭')))
    modal.querySelector('[data-testid="cmd-close-btn"]')!.addEventListener('click', () => { state.cmdOpen = false; render() })

    const q = state.cmdQuery.trim().toLowerCase()
    const list = el('div', { className: 'cmd-list' })
    const spaces: readonly [string, SvgIconName, string, () => void][] = [
      ['眼前生意', 'grid', '首页全盘', goHome],
      ['新问管家', 'plus', '发起新对话', () => openSession('session-blank', false)],
      ['江北机场报价核查', 'chat', '进行中的对话', () => openSession('session-active', false)],
      ['资料与规程', 'sliders', '资料接入 / 账本 / 规矩', () => openConfig()],
    ]
    const matchedSpaces = spaces.filter(([name, , sub]) => !q || name.toLowerCase().includes(q) || sub.toLowerCase().includes(q))
    if (matchedSpaces.length > 0) {
      list.append(el('div', { className: 'cmd-group-label' }, '主要页面'))
      for (const [name, iconName, sub, action] of matchedSpaces) {
        const row = el('button', { className: 'cmd-row', type: 'button', 'data-testid': `cmd-space-${name}` },
          svgIcon(iconName, 14),
          el('span', { className: 'cmd-row-main' }, name),
          el('span', { className: 'cmd-row-sub' }, sub),
        )
        row.addEventListener('click', action)
        list.append(row)
      }
    }
    const matchedArchs = q
      ? DATA.archetypes.filter((a) =>
        a.code.toLowerCase().includes(q)
        || a.id.toLowerCase().includes(q)
        || a.slug.toLowerCase().includes(q)
        || a.nameZh.toLowerCase().includes(q)
        || a.clauseRules.some((c) => c.id.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)),
      ).slice(0, 5)
      : []
    if (matchedArchs.length > 0) {
      list.append(el('div', { className: 'cmd-group-label' }, '生意分类与规矩编码'))
      for (const a of matchedArchs) {
        const row = el('button', { className: 'cmd-row', type: 'button' },
          el('span', { className: 'code-num tabular' }, a.code),
          el('span', { className: 'cmd-row-main' }, a.nameZh),
          el('span', { className: 'cmd-row-sub', style: 'font-family:ui-monospace,SFMono-Regular,Menlo,monospace;' }, a.slug),
        )
        row.addEventListener('click', () => { state.selectedArchId = a.id; openConfig('rules') })
        list.append(row)
      }
    }
    const matchedDeals = DATA.deals.filter((d) => !q || d.name.toLowerCase().includes(q) || d.customer.toLowerCase().includes(q) || d.id.toLowerCase().includes(q)).slice(0, 6)
    if (matchedDeals.length > 0) {
      list.append(el('div', { className: 'cmd-group-label' }, '单子档案'))
      for (const d of matchedDeals) {
        const row = el('button', { className: 'cmd-row', type: 'button' },
          svgIcon('book', 14),
          el('span', { className: 'cmd-row-main' }, displayDealTitle(d)),
          el('span', { className: 'cmd-row-sub tabular' }, d.stage === 'past' ? '已结案' : formatWan(d.amountCents ?? d.quoteAmountCents)),
        )
        row.addEventListener('click', () => openDeal(d.id))
        list.append(row)
      }
    }
    modal.append(list)
    backdrop.append(modal)
    return backdrop
  }

  function renderSettingsModal(): HTMLElement | null {
    if (!state.settingsOpen) return null
    const backdrop = el('div', { className: 'modal-backdrop', 'data-testid': 'v9-settings-modal' })
    backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) { state.settingsOpen = false; render() } })
    const modal = el('div', { className: 'cmd-modal', role: 'dialog', 'aria-modal': true, 'aria-label': '设置' })
    modal.append(
      el('div', { className: 'drawer-head', style: 'padding:14px 16px;' },
        el('div', null,
          el('strong', { style: 'font-size:15px;' }, '应用设置'),
          el('div', { className: 'deal-summary' }, '管理外观主题与模型登录；经营资料与生意规矩请在左侧「资料与规程」管理。'),
        ),
        el('button', { className: 'btn ghost sm', type: 'button', 'data-testid': 'settings-close-btn' }, '✕'),
      ),
      el('div', { style: 'padding:14px 16px;display:flex;flex-direction:column;gap:10px;' },
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' },
          el('span', null, '界面主题'),
          el('button', { className: 'btn sm', type: 'button', 'data-testid': 'settings-theme-btn' }, state.theme === 'light' ? '当前浅色 · 切深色' : '当前深色 · 切浅色'),
        ),
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' },
          el('span', null, '数据安全模式'),
          el('span', { className: 'chip ok' }, '仅读取原表，绝不修改'),
        ),
      ),
    )
    modal.querySelector('[data-testid="settings-close-btn"]')!.addEventListener('click', () => { state.settingsOpen = false; render() })
    modal.querySelector('[data-testid="settings-theme-btn"]')!.addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
      document.documentElement.setAttribute('data-theme', state.theme)
      render()
    })
    backdrop.append(modal)
    return backdrop
  }

  function renderMobileBottomNav(): HTMLElement {
    const nav = el('nav', { className: 'mobile-bottom-nav', 'aria-label': '移动端导航', 'data-testid': 'mobile-bottom-nav' })
    const items: readonly [string, SvgIconName, string, boolean, () => void][] = [
      ['mob-nav-home', 'grid', '眼前生意', state.mainView === 'home', goHome],
      ['mob-nav-chat', 'chat', '问管家', state.mainView === 'session-blank' || state.mainView === 'session-active', () => openSession('session-active', false)],
      ['mob-nav-config', 'sliders', '资料与规程', state.mainView === 'config', () => openConfig()],
    ]
    for (const [id, iconName, label, active, fn] of items) {
      const btn = el('button', {
        className: `mobile-nav-btn${active ? ' active' : ''}`,
        type: 'button',
        'data-testid': id,
      }, svgIcon(iconName, 16), label)
      btn.addEventListener('click', fn)
      nav.append(btn)
    }
    return nav
  }

  function render(): void {
    document.documentElement.setAttribute('data-theme', state.theme)
    const shell = el('div', { className: 'app-shell' })
    shell.append(renderSidebar())
    if (state.mainView === 'home') shell.append(renderHome())
    else if (state.mainView === 'config') shell.append(renderConfigHub())
    else shell.append(renderSession(state.mainView === 'session-blank'))
    shell.append(renderMobileBottomNav())
    const drawer = renderDealDrawer()
    if (drawer) shell.append(drawer)
    const cmd = renderCommandPalette()
    if (cmd) shell.append(cmd)
    const settings = renderSettingsModal()
    if (settings) shell.append(settings)
    root!.replaceChildren(shell)
  }

  render()
}
