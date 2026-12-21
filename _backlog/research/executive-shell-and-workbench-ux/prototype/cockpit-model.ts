/**
 * V4「四区协同老板指挥舱」状态模型：
 * - 严格复用仓库真实 `quote-core.ts` 与 `rules-core.ts`（零影子算术）
 * - 消费 `extract-snapshot.ts` 提取的真实 `deals-workspace/生意管家` 快照、56 份原件与 23 个真实文件
 * - 提供 4 种业务边界态：demo / live-lag / empty-coldstart / no-model
 */
import { REAL_FILES, REAL_ORIGINALS, REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  formatBpsAsPercentInput,
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  formatWanFromCents,
  parsePercentInputToBps,
  parsePersonDaysInputToHundredths,
  parseStrictInt,
  parseWanInputToCents,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  DEFAULT_RULES,
  buildIncrementalRulesExport,
  mergeRules,
} from '../../../../packages/dsh-deals-butler/src/engine/rules-core.ts'

export type ShellViewMode = 'v4' | 'contrast'
export type DataScenario = 'demo' | 'live-lag' | 'empty-coldstart' | 'no-model'
export type FooterAccountMode = 'keep-more' | 'pure-settings'
export type PermissionUiMode = 'locked-badge' | 'native-dropdown'
export type ThemeMode = 'dark' | 'light'
export type MainView = 'chat' | 'brief'
export type RightTabKind = 'guide' | 'dossier' | 'sandbox' | 'files' | 'evidence'
export type AnchorType = 'quote' | 'opportunity' | 'contract' | 'week' | 'none'

export interface EvidenceChip {
  evidenceId: string
  file: string
  locator?: string
  excerpt: string
  verified: boolean
}

export interface ToolCard {
  toolName: 'deals_overview' | 'deals_health' | 'deals_quote'
  title: string
  confidence: string
  asOf: string
  headline: string
  rows: { label: string; value: string; tone?: 'danger' | 'warn' | 'success' | 'neutral' }[]
  chips: EvidenceChip[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timeLabel: string
  toolCard?: ToolCard
}

export interface MatterSession {
  id: string
  kind: 'quote' | 'deal' | 'overview' | 'general'
  title: string
  glyph: string
  anchorType: AnchorType
  anchorId: string
  anchorLabel: string
  asOf: string
  relativeTime: string
  badge?: string
  badgeTone?: 'danger' | 'warn' | 'info'
  digest1: string
  digest2: string
  messages: ChatMessage[]
}

export interface DraftNote {
  id: string
  anchorId: string
  anchorLabel: string
  text: string
  savedAt: string
}

export interface SandboxDraft {
  quoteId: string
  quoteWan: string
  personDays: string
  warrantyYears: string
  fundingDays: string
  advancePct: string
}

export interface RulesDraft {
  highConfPct: string
  floorPct: string
  targetPct: string
}

export interface RightPaneTab {
  id: string
  kind: RightTabKind
  title: string
  evidenceId?: string
}

export interface AnchorOption {
  id: string
  type: AnchorType
  label: string
  shortLabel: string
  meta: string
  keywords: string[]
}

export interface HeroCardData {
  id: string
  anchorId: string
  anchorType: AnchorType
  anchorLabel: string
  severity: 'danger' | 'warn' | 'info'
  bigMetric: string
  verdictBadge: string
  title: string
  subtitle: string
  prompt: string
  sideActionLabel: string
  sideActionTab: RightTabKind
}

export interface LedgerSourceGroup {
  id: 'l0' | 'l1' | 'snapshot' | 'rules'
  label: string
  count: number
  detail: string
  filterQuery: string
  targetFile?: string
}

export interface CostBreakdownSegment {
  key: 'direct' | 'labor' | 'warranty' | 'financingTax' | 'profit'
  label: string
  cents: bigint
  pct: number
  tone: 'slate' | 'blue' | 'amber' | 'violet' | 'green' | 'danger'
}

export interface SandboxPreset {
  id: 'base' | 'floor' | 'target' | 'squeeze'
  label: string
  sublabel: string
  patch: Partial<SandboxDraft>
}

export interface ComposerTriggerItem {
  id: string
  group: string
  icon: string
  title: string
  alias?: string
  description: string
  kind: 'command' | 'anchor' | 'session'
  value: string
  anchorId?: string
}

export interface PrototypeState {
  shellView: ShellViewMode
  scenario: DataScenario
  theme: ThemeMode
  railCollapsed: boolean
  footerAccountMode: FooterAccountMode
  permissionUiMode: PermissionUiMode
  slotXray: boolean
  mainView: MainView
  activeSessionId: string | null
  composerDraft: string
  manualAnchorId: string
  dismissedAutoAnchor: boolean
  selectedModel: string
  quickLaunchOpen: boolean
  ledgerPopoverOpen: boolean
  accountMenuOpen: boolean
  ledgerBoundaryExpanded: boolean
  ledgerRefreshCount: number
  lastReadAt: string
  settingsOpen: boolean
  settingsSection: 'deals-butler' | 'general' | 'models' | 'archived'
  sidebarSearch: string
  rightExpanded: boolean
  rightSplit: boolean
  rightFullscreen: boolean
  rightPaneTabs: RightPaneTab[]
  activeRightTabId: string
  secondaryRightTabKind: 'files' | 'evidence'
  activeEvidenceId: string | null
  selectedFilePath: string
  fileSearch: string
  fileViewMode: 'formatted' | 'raw'
  composerTrigger: { mode: '/' | '@'; query: string } | null
  sessionContextMenu: { sessionId: string; x: number; y: number } | null
  sandbox: SandboxDraft
  rulesDraft: RulesDraft
  rulesCopiedHint: boolean
  toast: string | null
  sessions: MatterSession[]
  drafts: DraftNote[]
}

export const SNAPSHOT: any = REAL_SNAPSHOT
export const ORIGINALS: Record<string, any> = REAL_ORIGINALS
export const SOURCES: any = REAL_SOURCES
export const WORKSPACE_FILES: readonly any[] = REAL_FILES

export const SAMPLE_PASTE_WECHAT =
  '张总微信刚发：江北机场这单压到 935 万，质保 3 年，垫资 150 天，预付 20%，明天要答复能不能接？'

export function isEmptyScenario(scenario: DataScenario): boolean {
  return scenario === 'empty-coldstart'
}

export function getEffectiveRules(scenario: DataScenario): any {
  if (isEmptyScenario(scenario)) return DEFAULT_RULES
  return SNAPSHOT.effectiveRules ?? SOURCES.effectiveRules ?? DEFAULT_RULES
}

export function getQuoteList(scenario: DataScenario): any[] {
  if (isEmptyScenario(scenario)) return []
  return Array.isArray(SNAPSHOT.quotes?.quotes) ? SNAPSHOT.quotes.quotes : []
}

export function getOpportunityList(scenario: DataScenario): any[] {
  if (isEmptyScenario(scenario)) return []
  return Array.isArray(SNAPSHOT.health?.opportunities) ? SNAPSHOT.health.opportunities : []
}

export function getOverdueCollections(scenario: DataScenario): any[] {
  if (isEmptyScenario(scenario)) return []
  const items = SNAPSHOT.overview?.collections?.items
  return Array.isArray(items) ? items.filter((item: any) => item.overdue) : []
}

export function getUnknownCount(scenario: DataScenario): number {
  if (isEmptyScenario(scenario)) return 0
  const o = Array.isArray(SNAPSHOT.overview?.unknowns) ? SNAPSHOT.overview.unknowns.length : 0
  const h = Array.isArray(SNAPSHOT.health?.unknowns) ? SNAPSHOT.health.unknowns.length : 0
  const q = Array.isArray(SNAPSHOT.quotes?.unknowns) ? SNAPSHOT.quotes.unknowns.length : 0
  const oppUnknowns = getOpportunityList(scenario).reduce(
    (sum: number, opp: any) => sum + (Number(opp?.health?.unknownCount) || 0),
    0,
  )
  return o + h + q + oppUnknowns
}

export function buildSourceCoverageGroups(scenario: DataScenario): LedgerSourceGroup[] {
  if (isEmptyScenario(scenario)) {
    return [
      { id: 'l0', label: 'L0 经营表', count: 0, detail: '待接入', filterQuery: '.csv' },
      { id: 'l1', label: 'L1 纪要邮件', count: 0, detail: '待接入', filterQuery: '原始资料/' },
      { id: 'snapshot', label: '周快照', count: 0, detail: '暂无', filterQuery: '快照/' },
      { id: 'rules', label: '口径规则', count: 0, detail: '默认规则', filterQuery: '规则.json', targetFile: '规则.json' },
    ]
  }
  const readList: any[] = Array.isArray(SOURCES.read) ? SOURCES.read : []
  const l0Count = readList.filter((s) => s?.kind === 'table').length
  const l1List = readList.filter((s) => s?.kind === 'document')
  const snapList = readList.filter((s) => s?.kind === 'snapshot')
  const latestSnap = snapList.map((s) => String(s?.capturedAt ?? '')).filter(Boolean).sort().pop() ?? '—'
  const rulesCount = SOURCES.rulesSource ? 1 : 0
  return [
    { id: 'l0', label: 'L0 经营表', count: l0Count, detail: `${l0Count} 份已验`, filterQuery: '.csv' },
    {
      id: 'l1',
      label: 'L1 纪要邮件',
      count: l1List.length,
      detail: scenario === 'live-lag' ? '停在 12-15（滞后）' : `${l1List.length} 份已验`,
      filterQuery: '原始资料/',
    },
    { id: 'snapshot', label: '周快照', count: snapList.length, detail: latestSnap, filterQuery: '快照/' },
    {
      id: 'rules',
      label: '口径规则',
      count: rulesCount,
      detail: rulesCount > 0 ? '规则.json 已生效' : '内置默认',
      filterQuery: '规则.json',
      targetFile: '规则.json',
    },
  ]
}

export function buildLedgerSummary(state: PrototypeState): {
  tone: 'demo' | 'live' | 'lag' | 'empty'
  line1: string
  line2: string
  shortLabel: string
  dirBase: string
  dirFull: string
  readCount: number
  skippedCount: number
  lagDays: number
  isDemo: boolean
} {
  if (state.scenario === 'empty-coldstart') {
    return {
      tone: 'empty',
      line1: '待连账本',
      line2: '放入数据目录后自动核验',
      shortLabel: '待连账本',
      dirBase: '未挂载目录',
      dirFull: '请在设置中核对数据目录，或放入「生意管家/」文件夹',
      readCount: 0,
      skippedCount: 0,
      lagDays: 0,
      isDemo: false,
    }
  }
  const readCount = Array.isArray(SOURCES.read) ? SOURCES.read.length : 0
  const skippedCount = Array.isArray(SOURCES.skipped) ? SOURCES.skipped.length : 0
  const unknownCount = getUnknownCount(state.scenario)
  const dateShort = String(SNAPSHOT.asOf ?? '').slice(5) || '12-18'
  const needsModel = state.scenario === 'no-model' && !state.selectedModel

  if (state.scenario === 'live-lag') {
    return {
      tone: 'lag',
      line1: `L1 滞后 3 天 · ${dateShort}`,
      line2: `${readCount} 份已验 · 纪要停在 12-15`,
      shortLabel: 'L1 滞后 3 天',
      dirBase: 'company-deals',
      dirFull: 'company-deals/生意管家（实时账本模拟态）',
      readCount,
      skippedCount,
      lagDays: 3,
      isDemo: false,
    }
  }
  return {
    tone: state.scenario === 'no-model' ? 'live' : 'demo',
    line1: `演示账本 · ${dateShort}`,
    line2: needsModel ? '待配模型 · 试算台可离线用' : `${readCount} 份已验 · ${unknownCount} 项待核实`,
    shortLabel: `演示 · ${dateShort}`,
    dirBase: 'deals-workspace',
    dirFull: 'deals-workspace/生意管家',
    readCount,
    skippedCount,
    lagDays: 0,
    isDemo: true,
  }
}

export function buildAnchorOptions(scenario: DataScenario): AnchorOption[] {
  if (isEmptyScenario(scenario)) return []
  const options: AnchorOption[] = []
  for (const q of getQuoteList(scenario)) {
    const label = `${q.customer ?? q.opportunityName ?? q.quoteId} ${formatWanFromCents(q.inputs?.quoteAmountCents ?? 0)}`
    options.push({
      id: String(q.quoteId),
      type: 'quote',
      label,
      shortLabel: String(q.customer ?? q.quoteId),
      meta: `${q.quoteId} · 毛利 ${formatBpsBig(BigInt(q.trueMarginBps ?? 0))} · ${q.verdict}`,
      keywords: [String(q.quoteId), String(q.customer ?? ''), String(q.opportunityName ?? ''), '江北机场', '报价', '压价'],
    })
  }
  for (const o of getOpportunityList(scenario)) {
    if ((o.health?.flaggedCount ?? 0) === 0 && (o.health?.unknownCount ?? 0) === 0) continue
    options.push({
      id: String(o.opportunityId),
      type: 'opportunity',
      label: `${o.name}（${formatWanFromCents(o.amountCents ?? 0)}）`,
      shortLabel: String(o.name).slice(0, 6),
      meta: `${o.opportunityId} · ${o.stage} · ${o.health?.flaggedCount ?? 0} 项红灯`,
      keywords: [String(o.opportunityId), String(o.name ?? ''), String(o.customer ?? '')],
    })
  }
  for (const c of getOverdueCollections(scenario)) {
    options.push({
      id: String(c.contractId),
      type: 'contract',
      label: `${c.customer}回款逾期（${formatCentsBig(BigInt(c.outstandingCents ?? 0))}）`,
      shortLabel: String(c.customer ?? c.contractId),
      meta: `${c.contractId} · 逾期 ${c.overdueDays} 天`,
      keywords: [String(c.contractId), String(c.customer ?? ''), '逾期', '回款'],
    })
  }
  return options
}

export function detectAnchorFromText(text: string, scenario: DataScenario): AnchorOption | null {
  const trimmed = text.trim()
  if (!trimmed || isEmptyScenario(scenario)) return null
  const opts = buildAnchorOptions(scenario)
  const lower = trimmed.toLowerCase()
  for (const opt of opts) {
    if (opt.keywords.some((kw) => kw && lower.includes(kw.toLowerCase()))) {
      return opt
    }
  }
  return null
}

export function parseWanFromFreeText(text: string): string | null {
  const m = text.match(/(\d+(?:\.\d{1,2})?)\s*万/)
  return m ? m[1] : null
}

export function parseWarrantyFromFreeText(text: string): number | null {
  const m = text.match(/质保\s*(\d+)\s*年/)
  return m ? Number(m[1]) : null
}

export function parseFundingDaysFromFreeText(text: string): number | null {
  const m = text.match(/(?:垫资|账期)\s*(\d+)\s*天/)
  return m ? Number(m[1]) : null
}

export function parseAdvancePctFromFreeText(text: string): number | null {
  const m = text.match(/(?:预付|首付)\s*(\d{1,2})\s*%/)
  return m ? Number(m[1]) : null
}

export function buildPastePreflight(text: string, scenario: DataScenario, anchor: AnchorOption | null): {
  quoteId: string
  baseMargin: string
  baseVerdict: string
  simLabel: string
  simMargin: string
  simVerdict: string
  isBad: boolean
  stressNote: string | null
  patch: Partial<SandboxDraft>
} | null {
  if (!anchor || anchor.type !== 'quote' || isEmptyScenario(scenario)) return null
  const q = getQuoteList(scenario).find((item: any) => item.quoteId === anchor.id)
  if (!q || !q.inputs) return null
  const wanStr = parseWanFromFreeText(text)
  const warranty = parseWarrantyFromFreeText(text)
  const funding = parseFundingDaysFromFreeText(text)
  const advance = parseAdvancePctFromFreeText(text)
  if (!wanStr && warranty === null && funding === null && advance === null) return null

  const rules = getEffectiveRules(scenario).quote as QuoteRules
  const amtRes = wanStr ? parseWanInputToCents(wanStr) : { ok: true as const, value: q.inputs.quoteAmountCents }
  if (!amtRes.ok) return null

  const simInput: QuoteCalcInput = {
    ...q.inputs,
    quoteAmountCents: amtRes.value,
    warrantyYears: warranty ?? q.inputs.warrantyYears,
    fundingDays: funding ?? q.inputs.fundingDays,
    advanceRatioBps: advance !== null ? advance * 100 : q.inputs.advanceRatioBps,
  }
  const simRes = evaluateSingleQuote(simInput, rules)
  const baseMargin = formatBpsBig(BigInt(q.trueMarginBps ?? 0))
  const simMargin = formatBpsBig(simRes.costs.grossMarginBps)

  let stressNote: string | null = null
  if (q.historyDeviation?.available && q.historyDeviation?.baseline?.personDaysHundredths) {
    const stressInput: QuoteCalcInput = {
      ...simInput,
      personDaysHundredths: q.historyDeviation.baseline.personDaysHundredths,
    }
    const stressRes = evaluateSingleQuote(stressInput, rules)
    stressNote = `按历史 ${formatPersonDays(q.historyDeviation.baseline.personDaysHundredths)} 人天压力测算：${formatBpsBig(stressRes.costs.grossMarginBps)}（${stressRes.verdict}）`
  }

  const patch: Partial<SandboxDraft> = { quoteId: String(q.quoteId) }
  if (wanStr) patch.quoteWan = wanStr
  if (warranty !== null) patch.warrantyYears = String(warranty)
  if (funding !== null) patch.fundingDays = String(funding)
  if (advance !== null) patch.advancePct = String(advance)

  return {
    quoteId: String(q.quoteId),
    baseMargin,
    baseVerdict: String(q.verdict),
    simLabel: `${formatWanFromCents(simInput.quoteAmountCents)}/${simInput.warrantyYears}年/${simInput.fundingDays}天`,
    simMargin,
    simVerdict: simRes.verdict,
    isBad: simRes.verdict === '不能接',
    stressNote,
    patch,
  }
}

export function buildHeroCards(scenario: DataScenario): HeroCardData[] {
  if (isEmptyScenario(scenario)) return []
  const cards: HeroCardData[] = []

  const quote = getQuoteList(scenario)[0]
  if (quote) {
    const floorBps = BigInt(quote.floorMarginBps ?? getEffectiveRules(scenario).quote.floorMarginBps)
    const gapBps = BigInt(quote.trueMarginBps ?? 0) - floorBps
    const gapYuan = quote.gapToFloorCents ? formatCentsBig(BigInt(Math.abs(quote.gapToFloorCents))) : ''
    cards.push({
      id: 'hero-quote',
      anchorId: String(quote.quoteId),
      anchorType: 'quote',
      anchorLabel: `江北机场 · ${quote.quoteId}`,
      severity: 'danger',
      bigMetric: formatBpsBig(BigInt(quote.trueMarginBps ?? 0)),
      verdictBadge: `${quote.verdict} · 破底线`,
      title: `江北机场 ${formatWanFromCents(quote.inputs?.quoteAmountCents ?? 0)} 报价低于底线`,
      subtitle: `底线 ${formatBpsBig(floorBps)}，差 ${formatBpsBig(gapBps < 0n ? -gapBps : gapBps)}${gapYuan ? `（${gapYuan}）` : ''}，需守价减配。`,
      prompt: `请先调用 deals_scan 和 deals_quote 核查 ${quote.quoteId}（江北机场 ${formatWanFromCents(quote.inputs?.quoteAmountCents ?? 0)}）：给我底线价、缺口原因和谈判必谈条款。`,
      sideActionLabel: '试算 →',
      sideActionTab: 'sandbox',
    })
  }

  const topDeal = getOpportunityList(scenario).find((o: any) => (o.health?.flaggedCount ?? 0) >= 3) ?? getOpportunityList(scenario)[0]
  if (topDeal) {
    const riskNames = (topDeal.risks ?? []).filter((r: any) => r.state === '已发现').map((r: any) => r.label).join(' · ')
    cards.push({
      id: 'hero-deal',
      anchorId: String(topDeal.opportunityId),
      anchorType: 'opportunity',
      anchorLabel: `${topDeal.name} · ${topDeal.opportunityId}`,
      severity: 'warn',
      bigMetric: `${topDeal.health?.flaggedCount ?? 0} 红灯`,
      verdictBadge: `补缺口候选 · ${formatWanFromCents(topDeal.amountCents ?? 0)}`,
      title: topDeal.name,
      subtitle: riskNames ? `${riskNames}` : '存在待核实风险，需补原文确认。',
      prompt: `请调用 deals_health 核查 ${topDeal.opportunityId}（${topDeal.name}）的全部红灯原文证据，告诉我哪条最致命、先补哪份材料。`,
      sideActionLabel: '台账 →',
      sideActionTab: 'dossier',
    })
  }

  const overdue = getOverdueCollections(scenario)[0]
  if (overdue) {
    cards.push({
      id: 'hero-cash',
      anchorId: String(overdue.contractId),
      anchorType: 'contract',
      anchorLabel: `${overdue.customer} · ${overdue.contractId}`,
      severity: 'info',
      bigMetric: `¥${Math.round((overdue.outstandingCents ?? 0) / 1_000_000)}万`,
      verdictBadge: `逾期 ${overdue.overdueDays} 天`,
      title: `${overdue.customer}回款未到账`,
      subtitle: `应回 ${formatWanFromCents(overdue.dueCents ?? 0).replace(/\s+/g, '')} / 已回 ${formatWanFromCents(overdue.receivedCents ?? 0).replace(/\s+/g, '')} · 2 单临期`,
      prompt: `请核查 ${overdue.contractId}（${overdue.customer}）逾期回款证据，并列出本季 48 小时内临期签约单。`,
      sideActionLabel: '原件 →',
      sideActionTab: 'evidence',
    })
  }
  return cards
}

export function buildSandboxFromQuote(quote: any): SandboxDraft {
  const inputs = quote?.inputs ?? {}
  const cents = typeof inputs.quoteAmountCents === 'number' ? BigInt(inputs.quoteAmountCents) : 0n
  const wholeWan = cents / 1_000_000n
  const fracWan = (cents % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  const pdH = typeof inputs.personDaysHundredths === 'number' ? inputs.personDaysHundredths : 0
  const pdW = Math.floor(pdH / 100)
  const pdF = Math.abs(pdH % 100)
  const advBps = typeof inputs.advanceRatioBps === 'number' ? inputs.advanceRatioBps : 0
  return {
    quoteId: String(quote?.quoteId ?? ''),
    quoteWan: fracWan === '' ? wholeWan.toString() : `${wholeWan}.${fracWan}`,
    personDays: pdF === 0 ? String(pdW) : `${pdW}.${String(pdF).padStart(2, '0').replace(/0$/, '')}`,
    warrantyYears: String(inputs.warrantyYears ?? 0),
    fundingDays: String(inputs.fundingDays ?? 0),
    advancePct: String(Math.floor(advBps / 100)),
  }
}

export function computeSandboxEvaluation(draft: SandboxDraft, scenario: DataScenario) {
  const quotes = getQuoteList(scenario)
  const quote = quotes.find((q: any) => q.quoteId === draft.quoteId) ?? quotes[0]
  if (!quote || !quote.inputs) return { ok: false as const, error: '当前账本无报价单' }

  const wanRes = parseWanInputToCents(draft.quoteWan)
  const pdRes = parsePersonDaysInputToHundredths(draft.personDays)
  const warRes = parseStrictInt(draft.warrantyYears, { min: 0, max: 10 })
  const fundRes = parseStrictInt(draft.fundingDays, { min: 0, max: 730 })
  const advRes = parsePercentInputToBps(draft.advancePct)

  const errs: string[] = []
  if (!wanRes.ok) errs.push('报价金额须为有效万元数')
  if (!pdRes.ok) errs.push('实施人天须为正数')
  if (!warRes.ok) errs.push('质保年限须为 0–10 整数')
  if (!fundRes.ok) errs.push('垫资天数须为 0–730 整数')
  if (!advRes.ok) errs.push('预付比例须为 0–100%')
  if (errs.length > 0) return { ok: false as const, stale: true, error: errs.join('；'), quote }

  const baseInput = quote.inputs as QuoteCalcInput
  const rq = getEffectiveRules(scenario).quote ?? DEFAULT_RULES.quote
  const rules: QuoteRules = {
    floorMarginBps: quote.floorMarginBps ?? rq.floorMarginBps,
    targetMarginBps: quote.targetMarginBps ?? rq.targetMarginBps,
    maxStandardWarrantyYears: rq.maxStandardWarrantyYears ?? DEFAULT_RULES.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: rq.minAdvanceRatioBps ?? DEFAULT_RULES.quote.minAdvanceRatioBps,
    fundingDaysAlert: rq.fundingDaysAlert ?? DEFAULT_RULES.quote.fundingDaysAlert,
  }
  const draftInput: QuoteCalcInput = {
    ...baseInput,
    quoteAmountCents: (wanRes as { ok: true; value: number }).value,
    personDaysHundredths: (pdRes as { ok: true; value: number }).value,
    warrantyYears: (warRes as { ok: true; value: number }).value,
    fundingDays: (fundRes as { ok: true; value: number }).value,
    advanceRatioBps: (advRes as { ok: true; value: number }).value,
  }
  const dev = quote.historyDeviation
  const baseline: HistoryBaseline | null = dev?.available && dev?.baseline?.personDaysHundredths
    ? {
      projectType: String(dev.projectType ?? quote.projectType ?? ''),
      sampleSize: Number(dev.sampleSize ?? 0),
      personDaysHundredths: Number(dev.baseline.personDaysHundredths),
      dayRateCents: Number(dev.baseline.dayRateCents ?? 0),
      durationDays: Number(dev.baseline.durationDays ?? 0),
      thresholdBps: Number(dev.thresholdBps ?? rq.historyDeviationThresholdBps ?? 1500),
    }
    : null

  const result = evaluateQuoteSandbox(baseInput, draftInput, rules, baseline)
  return { ok: true as const, stale: false, quote, rules, result, draftInput }
}

export function buildSandboxHandoffPrompt(evalRes: ReturnType<typeof computeSandboxEvaluation>): string {
  if (!evalRes.ok) return ''
  const { quote, result, draftInput } = evalRes
  return [
    `关于报价 ${quote.quoteId}，我刚才在伴读试算台测了一组条件，请帮我核查并列谈判要点：`,
    `- 拟报条件：${formatWanFromCents(draftInput.quoteAmountCents)} / ${formatPersonDays(draftInput.personDaysHundredths)} 人天 / 质保 ${draftInput.warrantyYears} 年 / 垫资 ${draftInput.fundingDays} 天 / 预付 ${formatBpsBig(BigInt(draftInput.advanceRatioBps))}`,
    `- 真实毛利：${formatBpsBig(result.sim.costs.grossMarginBps)}（${result.sim.verdict}，较原报价 ${formatSignedBpsBig(result.marginDeltaBps)} / ${formatSignedCentsBig(result.profitDeltaCents)}）`,
    result.historyStress?.triggered
      ? `- ⚠ 防自欺警示：按历史同类 ${formatPersonDays(result.historyStress.baselinePersonDays)} 人天重算，毛利跌至 ${formatBpsBig(result.historyStress.stressMarginBps)}（${result.historyStress.stressVerdict}）`
      : null,
    '请调用 deals_quote 复核，告诉我这条该守什么价、哪几条条款必须写进合同。',
  ].filter(Boolean).join('\n')
}

export function computeRulesPreview(draft: RulesDraft) {
  const th = parsePercentInputToBps(draft.highConfPct)
  const fl = parsePercentInputToBps(draft.floorPct)
  const tg = parsePercentInputToBps(draft.targetPct)
  const errors: string[] = []
  if (!th.ok) errors.push('高置信门槛须为 0–100%')
  if (!fl.ok) errors.push('毛利底线须为 0–100%')
  if (!tg.ok) errors.push('目标毛利须为 0–100%')

  const edits: { highConfidenceMinBps?: number; quote?: { floorMarginBps?: number; targetMarginBps?: number } } = {}
  if (th.ok) edits.highConfidenceMinBps = th.value
  const qp: { floorMarginBps?: number; targetMarginBps?: number } = {}
  if (fl.ok) qp.floorMarginBps = fl.value
  if (tg.ok) qp.targetMarginBps = tg.value
  if (Object.keys(qp).length > 0) edits.quote = qp

  const exported = buildIncrementalRulesExport(SNAPSHOT.rulesOverrides ?? {}, edits)
  const merged = mergeRules(exported)
  const targetBelowFloor = merged.rules.quote.targetMarginBps < merged.rules.quote.floorMarginBps
  return {
    errors,
    targetBelowFloor,
    exported,
    json: `${JSON.stringify(exported, null, 2)}\n`,
    merged: merged.rules,
  }
}

function formatCentsToWanInput(cents: bigint): string {
  const whole = cents / 1_000_000n
  const frac = (cents % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole.toString()
}

export function buildSandboxPresets(evalRes: ReturnType<typeof computeSandboxEvaluation>): SandboxPreset[] {
  if (!evalRes.ok) return []
  const { quote, rules, result } = evalRes
  const baseDraft = buildSandboxFromQuote(quote)
  const presets: SandboxPreset[] = [
    {
      id: 'base',
      label: `原报价 ${baseDraft.quoteWan}万`,
      sublabel: formatBpsBig(result.base.costs.grossMarginBps),
      patch: baseDraft,
    },
  ]
  if (result.base.floor.priceCents !== null) {
    const floorWan = formatCentsToWanInput(result.base.floor.priceCents)
    presets.push({
      id: 'floor',
      label: `守 ${formatBpsBig(BigInt(rules.floorMarginBps)).replace('.00%', '%')} 底线`,
      sublabel: formatWanFromCents(Number(result.base.floor.priceCents)),
      patch: { ...baseDraft, quoteWan: floorWan },
    })
  }
  if (result.base.target.priceCents !== null) {
    const targetWan = formatCentsToWanInput(result.base.target.priceCents)
    presets.push({
      id: 'target',
      label: `冲 ${formatBpsBig(BigInt(rules.targetMarginBps)).replace('.00%', '%')} 目标`,
      sublabel: formatWanFromCents(Number(result.base.target.priceCents)),
      patch: { ...baseDraft, quoteWan: targetWan },
    })
  }
  presets.push({
    id: 'squeeze',
    label: '压价 935万',
    sublabel: '3年/150天/20%',
    patch: { ...baseDraft, quoteWan: '935', warrantyYears: '3', fundingDays: '150', advancePct: '20' },
  })
  return presets
}

export function buildCostBreakdown(evalRes: ReturnType<typeof computeSandboxEvaluation>): {
  revenueExVatCents: bigint
  grossProfitCents: bigint
  segments: CostBreakdownSegment[]
  isLoss: boolean
} | null {
  if (!evalRes.ok) return null
  const { result } = evalRes
  const c = result.sim.costs
  const rev = c.revenueExVatCents
  if (rev <= 0n) return null
  const direct = BigInt(result.sim.input.directCostCents)
  const labor = c.laborCostCents
  const warranty = c.warrantyCostCents
  const financingTax = c.financingCostCents + c.taxSurchargeCents
  const profit = c.grossProfitCents
  const denom = profit > 0n ? rev : direct + labor + warranty + financingTax
  if (denom <= 0n) return null
  const toPct = (v: bigint) => Math.max(0, Math.min(100, Number((v * 10000n) / denom) / 100))
  const segments: CostBreakdownSegment[] = [
    { key: 'direct', label: '直接成本', cents: direct, pct: toPct(direct), tone: 'slate' },
    { key: 'labor', label: '实施人天', cents: labor, pct: toPct(labor), tone: 'blue' },
    { key: 'warranty', label: '质保准备', cents: warranty, pct: toPct(warranty), tone: 'amber' },
    { key: 'financingTax', label: '垫资+税附', cents: financingTax, pct: toPct(financingTax), tone: 'violet' },
    {
      key: 'profit',
      label: profit >= 0n ? '毛利' : '亏损',
      cents: profit,
      pct: profit >= 0n ? toPct(profit) : toPct(-profit),
      tone: profit >= 0n ? 'green' : 'danger',
    },
  ]
  return { revenueExVatCents: rev, grossProfitCents: profit, segments, isLoss: profit < 0n }
}

export function parseCsvTable(raw: string): { headers: string[]; rows: string[][] } | null {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') i += 1
      row.push(field)
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    if (row.some((cell) => cell !== '')) rows.push(row)
  }
  if (rows.length === 0) return null
  return { headers: rows[0], rows: rows.slice(1) }
}

export function buildComposerTriggers(
  query: string,
  mode: '/' | '@',
  scenario: DataScenario,
  sessions: MatterSession[],
): ComposerTriggerItem[] {
  const q = query.trim().toLowerCase()
  if (mode === '/') {
    const cmds: ComposerTriggerItem[] = [
      { id: 'cmd-weekly', group: '经营命令', icon: 'doc', title: '本周三问周检', alias: '/deals-weekly', description: '先查是否已有本周周检', kind: 'command', value: '/deals-weekly ' },
      { id: 'cmd-sandbox', group: '伴读工作台', icon: 'calc', title: '报价底线试算台', alias: '/sandbox', description: '右侧展开真 BigInt 试算', kind: 'command', value: '/sandbox' },
      { id: 'cmd-dossier', group: '伴读工作台', icon: 'doc', title: '本单台账', alias: '/dossier', description: '右侧展开风险与原文证据', kind: 'command', value: '/dossier' },
      { id: 'cmd-ledger', group: '账本护盾', icon: 'shield', title: '账本健康与信任护照', alias: '/ledger', description: '查看 L0/L1 覆盖与底线规则', kind: 'command', value: '/ledger' },
    ]
    return cmds.filter((c) => !q || c.title.toLowerCase().includes(q) || (c.alias ?? '').toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
  }
  if (isEmptyScenario(scenario)) return []
  const items: ComposerTriggerItem[] = []
  for (const opt of buildAnchorOptions(scenario)) {
    const group = opt.type === 'quote' ? '报价单' : opt.type === 'opportunity' ? '商机' : '合同回款'
    items.push({
      id: `anc-${opt.id}`,
      group,
      icon: opt.type === 'quote' ? 'calc' : opt.type === 'opportunity' ? 'bolt' : 'doc',
      title: opt.label,
      alias: opt.id,
      description: opt.meta,
      kind: 'anchor',
      value: `@${opt.id} `,
      anchorId: opt.id,
    })
  }
  for (const s of sessions.slice(0, 3)) {
    items.push({
      id: `ses-${s.id}`,
      group: '引用历史会话',
      icon: 'book',
      title: s.title,
      alias: s.relativeTime,
      description: s.digest1,
      kind: 'session',
      value: `@[${s.title}](dsh-session:${s.id}) `,
      anchorId: s.anchorId || undefined,
    })
  }
  return items.filter((it) => !q || it.title.toLowerCase().includes(q) || (it.alias ?? '').toLowerCase().includes(q) || it.description.toLowerCase().includes(q))
}

function evidenceRank(file: string): number {
  if (file === '报价/报价单.csv' || file === '销售/商机表.csv' || file === '销售/回款计划.csv' || file === '销售/合同.csv') return 0
  if (file.startsWith('原始资料/')) return 1
  if (file === '报价/历史项目.csv') return 3
  return 2
}

export function collectEvidenceChipsForAnchor(anchorId: string, scenario: DataScenario): EvidenceChip[] {
  if (isEmptyScenario(scenario)) return []
  const seen = new Set<string>()
  const seenLoc = new Set<string>()
  const out: EvidenceChip[] = []
  const walk = (v: unknown) => {
    if (Array.isArray(v)) {
      for (const item of v) walk(item)
      return
    }
    if (!v || typeof v !== 'object') return
    const r = v as Record<string, unknown>
    if (typeof r.evidenceId === 'string' && typeof r.file === 'string' && typeof r.excerpt === 'string') {
      const locKey = `${r.file}\u0000${typeof r.locator === 'string' ? r.locator : ''}`
      if (!seen.has(r.evidenceId) && !seenLoc.has(locKey)) {
        seen.add(r.evidenceId)
        seenLoc.add(locKey)
        out.push({
          evidenceId: r.evidenceId,
          file: r.file,
          locator: typeof r.locator === 'string' ? r.locator : undefined,
          excerpt: r.excerpt,
          verified: r.verified === true,
        })
      }
    }
    for (const child of Object.values(r)) walk(child)
  }

  const q = getQuoteList(scenario).find((item: any) => item.quoteId === anchorId)
  if (q) walk(q)
  const o = getOpportunityList(scenario).find((item: any) => item.opportunityId === anchorId)
  if (o) walk(o)
  const c = getOverdueCollections(scenario).find((item: any) => item.contractId === anchorId)
  if (c) walk(c)
  if (out.length === 0) walk(SNAPSHOT.overview?.figureEvidence)
  out.sort((a, b) => evidenceRank(a.file) - evidenceRank(b.file))
  return out.slice(0, 8)
}

export function createSeedSessions(): MatterSession[] {
  const quote = getQuoteList('demo')[0]
  const deal = getOpportunityList('demo').find((o: any) => o.opportunityId === 'OPP-1102') ?? getOpportunityList('demo')[0]
  const qChips = quote ? collectEvidenceChipsForAnchor(quote.quoteId, 'demo').slice(0, 3) : []
  const dChips = deal ? collectEvidenceChipsForAnchor(deal.opportunityId, 'demo').slice(0, 3) : []
  const mChips = collectEvidenceChipsForAnchor('', 'demo').slice(0, 2)

  return [
    {
      id: 'sess-quote-1201',
      kind: 'quote',
      title: '江北机场报价底线核查',
      glyph: 'Q',
      anchorType: 'quote',
      anchorId: String(quote?.quoteId ?? 'BJ-2026-1201'),
      anchorLabel: `江北机场 · ${quote?.quoteId ?? 'BJ-2026-1201'}`,
      asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
      relativeTime: '12 分钟前',
      badge: '破底线',
      badgeTone: 'danger',
      digest1: `真实毛利 ${formatBpsBig(BigInt(quote?.trueMarginBps ?? 886))}，低于底线 12.00%`,
      digest2: '建议：打开右栏报价试算台复演 925–935 万',
      messages: [
        {
          id: 'm1',
          role: 'user',
          text: '江北机场 880 万这笔单能不能接？差多少到 12% 底线，必须谈什么条款？',
          timeLabel: '21:14',
        },
        {
          id: 'm2',
          role: 'assistant',
          text: '结论：**不能接**。按代码确定性核算，880 万含税报价剔除交付、质保与资金占用成本后真实毛利率为 **8.86%**，低于 12.00% 底线 3.14 个百分点。点击下方证据芯片可在右侧工作台直看原文高亮，或切换「报价试算台」现场调价。',
          timeLabel: '21:14',
          toolCard: {
            toolName: 'deals_quote',
            title: '报价底线算账（BJ-2026-1201）',
            confidence: '已证实',
            asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
            headline: `当前毛利 ${formatBpsBig(BigInt(quote?.trueMarginBps ?? 886))} · 不能接`,
            rows: [
              { label: '报价金额', value: formatWanFromCents(quote?.inputs?.quoteAmountCents ?? 880000000), tone: 'neutral' },
              { label: '真实毛利率', value: formatBpsBig(BigInt(quote?.trueMarginBps ?? 886)), tone: 'danger' },
              { label: '12% 底线价', value: quote?.floorPriceCents ? formatWanFromCents(quote.floorPriceCents) : '待算', tone: 'warn' },
              {
                label: '距底线差额',
                value: (() => {
                  const floor = BigInt(quote?.floorMarginBps ?? getEffectiveRules('demo').quote.floorMarginBps)
                  const diffBps = BigInt(quote?.trueMarginBps ?? 0) - floor
                  const absBps = diffBps < 0n ? -diffBps : diffBps
                  return quote?.gapToFloorCents
                    ? formatCentsBig(BigInt(quote.gapToFloorCents))
                    : `差 ${formatBpsBig(absBps)}`
                })(),
                tone: 'danger',
              },
            ],
            chips: qChips,
          },
        },
      ],
    },
    {
      id: 'sess-deal-1102',
      kind: 'deal',
      title: '岚山港 4 项红灯追踪',
      glyph: 'D',
      anchorType: 'opportunity',
      anchorId: String(deal?.opportunityId ?? 'OPP-1102'),
      anchorLabel: `${deal?.name ?? '岚山港设备数字孪生'} · ${deal?.opportunityId ?? 'OPP-1102'}`,
      asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
      relativeTime: '昨天',
      badge: '4 红灯',
      badgeTone: 'warn',
      digest1: '补齐 850 万缺口重要候选，已亮进度停滞、竞品渗透等 4 灯',
      digest2: '先查右侧「本单台账」核对竞品比价原件',
      messages: [
        {
          id: 'm3',
          role: 'user',
          text: '岚山港 900 万现在卡在哪？哪些风险有原文证据？',
          timeLabel: '昨天 16:40',
        },
        {
          id: 'm4',
          role: 'assistant',
          text: '已发现 **4 项有原文支撑的风险**：进度停滞、竞品渗透、承诺泡沫与决策链缺口。该单是补齐 Q4 850 万缺口的最大候选，如果这条判断不对，最可能是线下高层拜访尚未落入 `原始资料/`。',
          timeLabel: '昨天 16:40',
          toolCard: {
            toolName: 'deals_health',
            title: '商机体检（OPP-1102）',
            confidence: '已证实',
            asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
            headline: '岚山港设备数字孪生 · 4 项红灯',
            rows: [
              { label: '金额 / 阶段', value: `${formatWanFromCents(deal?.amountCents ?? 900000000)} · ${deal?.stage ?? '方案报价'}`, tone: 'neutral' },
              { label: '已发现风险', value: '进度停滞 / 竞品渗透 / 承诺泡沫 / 决策链', tone: 'danger' },
              { label: '待核实项', value: `${deal?.health?.unknownCount ?? 0} 项`, tone: 'neutral' },
            ],
            chips: dChips,
          },
        },
      ],
    },
    {
      id: 'sess-weekly-q4',
      kind: 'overview',
      title: '2026Q4 本周三问周检',
      glyph: 'O',
      anchorType: 'week',
      anchorId: 'week-2026-W51',
      anchorLabel: '2026Q4 第 51 周周检',
      asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
      relativeTime: '3 天前',
      digest1: '目标 4000 万 · 已签 1150 万 · 高置信 2000 万 · 缺口 850 万',
      digest2: '宁海化工回款逾期 ¥750,000（3 天）',
      messages: [
        {
          id: 'm5',
          role: 'user',
          text: '/deals-weekly 请按本周只读巡检口径，先调用 deals_scan，再给三问摘要。',
          timeLabel: '周一 09:05',
        },
        {
          id: 'm6',
          role: 'assistant',
          text: '本周三问速报（账本 2026-12-18，20 张来源表全部核验通过）：\n1. **钱够不够**：差 **850 万**；已签 1,150 万 + 高置信 2,000 万。\n2. **哪单要出事**：岚山港（4 红灯）、锦程物流（2 红灯）、海川新材（1 红灯 + 1 待核实）。\n3. **这笔报价能不能接**：江北机场 880 万毛利 **8.86%**，不能接。',
          timeLabel: '周一 09:05',
          toolCard: {
            toolName: 'deals_overview',
            title: '生意总览（2026Q4）',
            confidence: '推断',
            asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
            headline: '距本季目标差 850 万',
            rows: [
              { label: '目标 / 已签', value: '4,000 万 / 1,150 万', tone: 'neutral' },
              { label: '高置信在途', value: '2,000 万', tone: 'neutral' },
              { label: '缺口', value: '850 万', tone: 'warn' },
              { label: '逾期回款', value: '宁海化工 ¥750,000', tone: 'danger' },
            ],
            chips: mChips,
          },
        },
      ],
    },
  ]
}

export function createInitialState(): PrototypeState {
  const firstQuote = getQuoteList('demo')[0]
  const rules = getEffectiveRules('demo')
  return {
    shellView: 'v4',
    scenario: 'demo',
    theme: 'dark',
    railCollapsed: false,
    footerAccountMode: 'keep-more',
    permissionUiMode: 'locked-badge',
    slotXray: false,
    mainView: 'chat',
    activeSessionId: null, // 默认空白 deals 会话 Hero（精确对照用户截图！）
    composerDraft: '',
    manualAnchorId: '',
    dismissedAutoAnchor: false,
    selectedModel: 'DeepSeek-V3',
    quickLaunchOpen: false,
    ledgerPopoverOpen: false,
    accountMenuOpen: false,
    ledgerBoundaryExpanded: false,
    ledgerRefreshCount: 0,
    lastReadAt: '22:16',
    settingsOpen: false,
    settingsSection: 'deals-butler',
    sidebarSearch: '',
    rightExpanded: false, // V4 默认折叠，杜绝空白黑洞！
    rightSplit: false,
    rightFullscreen: false,
    rightPaneTabs: [
      { id: 'tab-guide', kind: 'guide', title: '开始' },
      { id: 'tab-dossier', kind: 'dossier', title: '本单台账' },
      { id: 'tab-sandbox', kind: 'sandbox', title: '报价试算' },
      { id: 'tab-files', kind: 'files', title: '原始资料' },
    ],
    activeRightTabId: 'tab-guide',
    secondaryRightTabKind: 'files',
    activeEvidenceId: null,
    selectedFilePath: WORKSPACE_FILES[0]?.path ?? '规则.json',
    fileSearch: '',
    fileViewMode: 'formatted',
    composerTrigger: null,
    sessionContextMenu: null,
    sandbox: buildSandboxFromQuote(firstQuote),
    rulesDraft: {
      highConfPct: formatBpsAsPercentInput(rules.highConfidenceMinBps ?? 6000),
      floorPct: formatBpsAsPercentInput(rules.quote?.floorMarginBps ?? 1200),
      targetPct: formatBpsAsPercentInput(rules.quote?.targetMarginBps ?? 1800),
    },
    rulesCopiedHint: false,
    toast: null,
    sessions: createSeedSessions(),
    drafts: [
      {
        id: 'draft-seed-1',
        anchorId: String(firstQuote?.quoteId ?? 'BJ-2026-1201'),
        anchorLabel: '江北机场',
        text: '张总问：如果把首付提到 35%，能否守住 910 万？',
        savedAt: '20:42',
      },
    ],
  }
}

export function buildSimulatedReply(userText: string, state: PrototypeState, anchor: AnchorOption | null): ChatMessage {
  const now = new Date().toTimeString().slice(0, 5)
  if (isEmptyScenario(state.scenario)) {
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      text: '当前尚未挂载有效经营数据目录，因此无法给出任何金额或风险结论。请先把「生意管家/」目录放入会话工作区，或点左下角「待连账本」打开设置查看目录要求。',
      timeLabel: now,
    }
  }
  const preflight = buildPastePreflight(userText, state.scenario, anchor)
  if (preflight && anchor?.type === 'quote') {
    const chips = collectEvidenceChipsForAnchor(anchor.id, state.scenario).slice(0, 3)
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      text: `已按真实 \`quote-core.ts\` 确定性内核重算 **${anchor.label}**：\n- 新条件 **${preflight.simLabel}** 下真实毛利为 **${preflight.simMargin}**（**${preflight.simVerdict}**，原 ${preflight.baseMargin} / ${preflight.baseVerdict}）。${preflight.stressNote ? `\n- ⚠ ${preflight.stressNote}` : ''}\n- 谈判提示：内部口径建议同时锁定付款节点与范围变更边界；如果这条不对，最可能是最新实施工作量评估尚未写入 \`报价/\`。`,
      timeLabel: now,
      toolCard: {
        toolName: 'deals_quote',
        title: `报价复算（${anchor.id}）`,
        confidence: '已证实',
        asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
        headline: `${preflight.simLabel} → ${preflight.simMargin}（${preflight.simVerdict}）`,
        rows: [
          { label: '原报价毛利', value: `${preflight.baseMargin} (${preflight.baseVerdict})`, tone: 'danger' },
          { label: '新条件毛利', value: `${preflight.simMargin} (${preflight.simVerdict})`, tone: preflight.isBad ? 'danger' : 'warn' },
          { label: '底线规则', value: '≥ 12.00% 可有条件接', tone: 'neutral' },
        ],
        chips,
      },
    }
  }
  if (anchor?.type === 'opportunity') {
    const deal = getOpportunityList(state.scenario).find((o: any) => o.opportunityId === anchor.id)
    const chips = collectEvidenceChipsForAnchor(anchor.id, state.scenario).slice(0, 3)
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      text: `已调取 **${deal?.name ?? anchor.label}** 的只读体检结论：当前 ${deal?.health?.flaggedCount ?? 0} 项红灯有原文摘录支撑。点击下方芯片可在右侧打开原件高亮，或展开「本单台账」查看完整风险清单。`,
      timeLabel: now,
      toolCard: {
        toolName: 'deals_health',
        title: `商机体检（${anchor.id}）`,
        confidence: '已证实',
        asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
        headline: `${deal?.name ?? anchor.label} · ${deal?.health?.flaggedCount ?? 0} 项红灯`,
        rows: [
          { label: '金额 / 阶段', value: `${formatWanFromCents(deal?.amountCents ?? 0)} · ${deal?.stage ?? '—'}`, tone: 'neutral' },
          { label: '已发现红灯', value: `${deal?.health?.flaggedCount ?? 0} 项`, tone: 'danger' },
        ],
        chips,
      },
    }
  }
  const chips = collectEvidenceChipsForAnchor('', state.scenario).slice(0, 2)
  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    text: '已收到问题（本地确定性演示回复）。按账本 2026-12-18：Q4 缺口 **850 万**，最急 3 件事为江北机场破底线报价（8.86%）、岚山港 4 项红灯、宁海化工逾期 ¥750,000。若要试算报价，点右下「伴读台」即可打开左侧压价、右侧实算。',
    timeLabel: now,
    toolCard: {
      toolName: 'deals_overview',
      title: '生意总览（2026Q4）',
      confidence: '推断',
      asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
      headline: '缺口 850 万 · 1 笔破底线报价',
      rows: [
        { label: '已签 / 高置信', value: '1,150 万 / 2,000 万', tone: 'neutral' },
        { label: '目标 / 缺口', value: '4,000 万 / 850 万', tone: 'warn' },
      ],
      chips,
    },
  }
}
