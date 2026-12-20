/**
 * 会话管理融合与活议题网络的数据模型、四套场景数据集、Paste-to-Anchor 实时实体检测、
 * 全文检索与基于真实 quote-core.ts 的确定性模拟回复。
 */
import { REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  evaluateSingleQuote,
  formatBpsBig,
  formatCentsBig,
  formatWanFromCents,
  type QuoteCalcInput,
  type QuoteRules,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

export type ArchitectureMode = 'phase2' | 'phase1' | 'current'
export type ScenarioKey = 'week' | 'scale3m' | 'drift' | 'empty'
export type SidebarViewMode = 'dossier' | 'timeline'
export type FilterKind = 'all' | 'attention' | 'deal' | 'quote' | 'rhythm' | 'archived'
export type MatterKind = 'overview' | 'deal' | 'quote' | 'rhythm' | 'general'
export type AnchorType = 'opportunity' | 'quote' | 'contract' | 'week' | 'none'

export interface EvidenceChip {
  evidenceId: string
  file: string
  locator?: string
  excerpt: string
  verified: boolean
}

export interface CompareRow {
  label: string
  before: string
  after: string
  delta: string
  tone?: 'success' | 'warn' | 'danger'
}

export interface ToolCardPayload {
  toolName: 'deals_overview' | 'deals_health' | 'deals_quote'
  title: string
  confidence: '已证实' | '推断' | '缺失'
  asOf: string
  headline: string
  rows: { label: string; value: string; tone?: 'danger' | 'warn' | 'success' | 'neutral' }[]
  compareRows?: CompareRow[]
  chips: EvidenceChip[]
}

export interface PendingAskOption {
  id: string
  label: string
  detail: string
  reply: string
}

export interface PendingAsk {
  question: string
  options: PendingAskOption[]
}

export interface MessageRecord {
  id: string
  role: 'user' | 'assistant'
  text: string
  timeLabel: string
  toolCard?: ToolCardPayload
  note?: string
  attachments?: string[]
}

export interface SessionRecord {
  id: string
  kind: MatterKind
  title: string
  /** 现状痛点对照模式下复现的撞脸标题 */
  legacyTitle: string
  anchorType: AnchorType
  anchorId: string
  anchorLabel: string
  /** 底表状态：若已结案（已赢单/已丢单），仅礼貌建议归档，绝不擅自归档 */
  anchorClosedLabel?: string
  asOf: string
  updatedAt: number
  relativeTime: string
  archived: boolean
  pinned: boolean
  running: boolean
  pendingQuestion?: boolean
  pendingAsk?: PendingAsk
  /** 老板已拍板的决策要点（展示在 2 秒摘要与本单账本中） */
  decisionMemo?: string
  unread?: boolean
  /** 2 秒决策摘要卡 */
  digestLine1: string
  digestLine2: string
  /** 周期性周检退潮标记（旧周检自动折叠） */
  isPastRhythm?: boolean
  /** 历史消息保持不可变，底表漂移时仅做非破坏性提醒 */
  messages: MessageRecord[]
}

export interface DraftNote {
  id: string
  anchorId: string
  anchorLabel: string
  anchorType: AnchorType
  text: string
  savedAt: string
}

export interface AnchorOption {
  id: string
  type: AnchorType
  kind: MatterKind
  label: string
  shortLabel: string
  meta: string
  keywords: string[]
  tone: 'danger' | 'warn' | 'neutral' | 'success'
}

export interface LiveLedgerInfo {
  asOf: string
  quarter: string
  gapLabel: string
  dangerCount: number
  quoteBreachCount: number
  quoteAmountCents: number
  quoteFundingDays: number
  quoteMarginBps: number
  quoteVerdict: '能接' | '有条件接' | '不能接'
  quoteReason: string
  overdueLabel: string
}

const snap = REAL_SNAPSHOT as any
const rulesQuote: QuoteRules = {
  floorMarginBps: REAL_SOURCES.effectiveRules.quote.floorMarginBps,
  targetMarginBps: REAL_SOURCES.effectiveRules.quote.targetMarginBps,
  maxStandardWarrantyYears: REAL_SOURCES.effectiveRules.quote.maxStandardWarrantyYears,
  minAdvanceRatioBps: REAL_SOURCES.effectiveRules.quote.minAdvanceRatioBps,
  fundingDaysAlert: REAL_SOURCES.effectiveRules.quote.fundingDaysAlert,
}

export const BASE_QUOTE = snap.quotes.quotes[0] as any
export const BASE_QUOTE_INPUT: QuoteCalcInput = BASE_QUOTE.inputs as QuoteCalcInput

function findEvidenceById(id: string): EvidenceChip | null {
  const visit = (node: any): EvidenceChip | null => {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = visit(item)
        if (found) return found
      }
      return null
    }
    if (node.evidenceId === id && typeof node.file === 'string' && typeof node.excerpt === 'string') {
      return {
        evidenceId: node.evidenceId,
        file: node.file,
        locator: node.locator,
        excerpt: node.excerpt,
        verified: node.verified === true,
      }
    }
    for (const v of Object.values(node)) {
      const found = visit(v)
      if (found) return found
    }
    return null
  }
  return visit(snap)
}

function safeChips(ids: string[]): EvidenceChip[] {
  const out: EvidenceChip[] = []
  for (const id of ids) {
    const chip = findEvidenceById(id)
    if (chip && !out.some((x) => x.evidenceId === chip.evidenceId)) out.push(chip)
  }
  return out
}

export function getAnchorOptions(): AnchorOption[] {
  const options: AnchorOption[] = []
  for (const q of snap.quotes.quotes ?? []) {
    options.push({
      id: q.quoteId,
      type: 'quote',
      kind: 'quote',
      label: `${q.project}（${q.quoteId}）`,
      shortLabel: q.customer || q.project,
      meta: `${formatWanFromCents(q.inputs.quoteAmountCents)} · 毛利 ${formatBpsBig(q.trueMarginBps)} · ${q.verdict}`,
      keywords: [q.quoteId, q.customer, q.project, '江北机场', '江北', '报价', '机场'].filter(Boolean),
      tone: q.verdict === '不能接' ? 'danger' : q.verdict === '有条件接' ? 'warn' : 'success',
    })
  }
  for (const opp of snap.health.opportunities ?? []) {
    if (options.some((o) => o.id === opp.opportunityId)) continue
    const shortName = String(opp.name).slice(0, 6)
    options.push({
      id: opp.opportunityId,
      type: 'opportunity',
      kind: 'deal',
      label: `${opp.name}（${opp.opportunityId}）`,
      shortLabel: shortName,
      meta: `${formatWanFromCents(opp.amountCents)} · ${opp.stage} · ${opp.health?.label ?? '待核实'}`,
      keywords: [
        opp.opportunityId,
        opp.name,
        shortName,
        String(opp.name).slice(0, 4),
        String(opp.name).slice(0, 2),
      ].filter((k) => k && k.length >= 2),
      tone: opp.health?.label === '危险' ? 'danger' : opp.health?.label === '观察' ? 'warn' : opp.health?.label === '健康' ? 'success' : 'neutral',
    })
  }
  for (const item of snap.overview.collections?.items ?? []) {
    if (!item.overdue) continue
    options.push({
      id: item.contractId || 'HT-2026-047',
      type: 'contract',
      kind: 'overview',
      label: `${item.customer}回款逾期（${item.contractId}）`,
      shortLabel: item.customer,
      meta: `逾期 ${formatCentsBig(item.outstandingCents)} · ${item.overdueDays} 天`,
      keywords: [item.contractId, item.customer, '宁海', '逾期', '回款'].filter(Boolean),
      tone: 'warn',
    })
  }
  return options
}

export function getLiveLedger(scenario: ScenarioKey): LiveLedgerInfo {
  const opps = snap.health.opportunities ?? []
  const dangerCount = opps.filter((o: any) => o.health?.label === '危险').length
  if (scenario === 'drift') {
    const updatedInput: QuoteCalcInput = {
      ...BASE_QUOTE_INPUT,
      quoteAmountCents: 925000000,
      fundingDays: 150,
    }
    const evaluated = evaluateSingleQuote(updatedInput, rulesQuote)
    return {
      asOf: '2026-12-20',
      quarter: snap.quarter,
      gapLabel: formatWanFromCents(snap.overview.figures.gapCents),
      dangerCount,
      quoteBreachCount: evaluated.verdict === '不能接' ? 1 : 0,
      quoteAmountCents: updatedInput.quoteAmountCents,
      quoteFundingDays: updatedInput.fundingDays,
      quoteMarginBps: Number(evaluated.costs.grossMarginBps ?? 0n),
      quoteVerdict: evaluated.verdict,
      quoteReason: evaluated.verdictReason,
      overdueLabel: '¥750,000',
    }
  }
  return {
    asOf: snap.asOf,
    quarter: snap.quarter,
    gapLabel: formatWanFromCents(snap.overview.figures.gapCents),
    dangerCount,
    quoteBreachCount: (snap.quotes.quotes ?? []).filter((q: any) => q.verdict === '不能接').length,
    quoteAmountCents: BASE_QUOTE_INPUT.quoteAmountCents,
    quoteFundingDays: BASE_QUOTE_INPUT.fundingDays,
    quoteMarginBps: BASE_QUOTE.trueMarginBps,
    quoteVerdict: BASE_QUOTE.verdict,
    quoteReason: BASE_QUOTE.verdictReason,
    overdueLabel: '¥750,000',
  }
}

export function detectPasteAnchors(text: string): AnchorOption[] {
  const raw = String(text ?? '').trim()
  if (raw.length < 2) return []
  const lower = raw.toLowerCase()
  const matched: AnchorOption[] = []
  for (const opt of getAnchorOptions()) {
    const hit = opt.keywords.some((kw) => kw && lower.includes(kw.toLowerCase()))
    if (hit) matched.push(opt)
  }
  // 报价与同名商机同时命中时，报价优先排前
  return matched.sort((a, b) => (a.type === 'quote' ? -1 : b.type === 'quote' ? 1 : 0)).slice(0, 2)
}

export function isSessionDrifted(session: SessionRecord, live: LiveLedgerInfo): boolean {
  if (session.archived) return false
  if (session.kind !== 'quote' && session.kind !== 'deal' && session.kind !== 'overview') return false
  return session.asOf < live.asOf
}

/** 纯 BigInt 解析万元文本为整数分，避免浮点金额运算 */
function parseWanToCents(rawWan: string): number {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(rawWan.trim())
  if (!m) return BASE_QUOTE_INPUT.quoteAmountCents
  const whole = BigInt(m[1])
  const frac = BigInt((m[2] ?? '').padEnd(6, '0').slice(0, 6))
  const cents = whole * 1_000_000n + frac
  if (cents < 10000n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return BASE_QUOTE_INPUT.quoteAmountCents
  return Number(cents)
}

export interface PreflightQuotePreview {
  baseMargin: string
  baseVerdict: '能接' | '有条件接' | '不能接'
  simAmountLabel: string
  simWarrantyYears: number
  simFundingDays: number
  simMargin: string
  simVerdict: '能接' | '有条件接' | '不能接'
  stressMargin: string
  stressVerdict: '能接' | '有条件接' | '不能接'
  stressLow: boolean
}

/** 粘贴即试算：实时调用 quote-core.ts（纯 BigInt），零影子口径 */
export function previewPastedQuote(text: string, live: LiveLedgerInfo): PreflightQuotePreview | null {
  const wanMatch = text.match(/(\d+(?:\.\d{1,6})?)\s*万/)
  const warrantyMatch = text.match(/质保\s*(\d+)\s*年/)
  const fundingMatch = text.match(/垫资\s*(\d+)\s*天/)
  if (!wanMatch && !warrantyMatch && !fundingMatch) return null
  const amountCents = wanMatch ? parseWanToCents(wanMatch[1]) : live.quoteAmountCents
  const warrantyYears = warrantyMatch ? Math.min(20, Math.max(0, Number(warrantyMatch[1]))) : BASE_QUOTE_INPUT.warrantyYears
  const fundingDays = fundingMatch ? Math.min(3650, Math.max(0, Number(fundingMatch[1]))) : live.quoteFundingDays

  const baseEval = evaluateSingleQuote(BASE_QUOTE_INPUT, rulesQuote)
  const input: QuoteCalcInput = {
    ...BASE_QUOTE_INPUT,
    quoteAmountCents: amountCents,
    warrantyYears,
    fundingDays,
  }
  const simEval = evaluateSingleQuote(input, rulesQuote)
  const stressEval = evaluateSingleQuote({ ...input, personDaysHundredths: 160000 }, rulesQuote)

  return {
    baseMargin: formatBpsBig(baseEval.costs.grossMarginBps),
    baseVerdict: baseEval.verdict,
    simAmountLabel: formatWanFromCents(amountCents),
    simWarrantyYears: warrantyYears,
    simFundingDays: fundingDays,
    simMargin: formatBpsBig(simEval.costs.grossMarginBps),
    simVerdict: simEval.verdict,
    stressMargin: formatBpsBig(stressEval.costs.grossMarginBps),
    stressVerdict: stressEval.verdict,
    stressLow: input.personDaysHundredths <= 136000,
  }
}

function formatSignedDeltaBps(afterBps: bigint, beforeBps: bigint): string {
  const diff = afterBps - beforeBps
  const sign = diff > 0n ? '+' : diff < 0n ? '-' : ''
  const abs = diff < 0n ? -diff : diff
  return `${sign}${formatBpsBig(abs)}`
}

/** 12-20 底表漂移对比续问：用真实 quote-core.ts 精确算出旧/新账本变化 */
export function buildDriftComparisonReply(session: SessionRecord, live: LiveLedgerInfo): MessageRecord {
  const beforeEval = evaluateSingleQuote(BASE_QUOTE_INPUT, rulesQuote)
  const afterInput: QuoteCalcInput = {
    ...BASE_QUOTE_INPUT,
    quoteAmountCents: live.quoteAmountCents,
    fundingDays: live.quoteFundingDays,
  }
  const afterEval = evaluateSingleQuote(afterInput, rulesQuote)
  const stressedAfter = evaluateSingleQuote({ ...afterInput, personDaysHundredths: 160000 }, rulesQuote)
  const evChips = safeChips(['ev_229003eeb76a183ccd2a', 'ev_820c6142f65095d6f600', 'ev_1f9879d358a933c95f5f'])
  const amountDeltaCents = BigInt(afterInput.quoteAmountCents - BASE_QUOTE_INPUT.quoteAmountCents)
  const daysDelta = afterInput.fundingDays - BASE_QUOTE_INPUT.fundingDays
  const compareRows: CompareRow[] = [
    {
      label: '含税报价',
      before: formatWanFromCents(BASE_QUOTE_INPUT.quoteAmountCents),
      after: formatWanFromCents(afterInput.quoteAmountCents),
      delta: `${amountDeltaCents >= 0n ? '+' : ''}${formatWanFromCents(Number(amountDeltaCents))}`,
      tone: amountDeltaCents >= 0n ? 'success' : 'danger',
    },
    {
      label: '垫资周期',
      before: `${BASE_QUOTE_INPUT.fundingDays}天`,
      after: `${afterInput.fundingDays}天`,
      delta: `${daysDelta > 0 ? '+' : ''}${daysDelta}天`,
      tone: daysDelta <= 0 ? 'success' : 'danger',
    },
    {
      label: '真实毛利率',
      before: formatBpsBig(beforeEval.costs.grossMarginBps),
      after: formatBpsBig(afterEval.costs.grossMarginBps),
      delta: formatSignedDeltaBps(afterEval.costs.grossMarginBps ?? 0n, beforeEval.costs.grossMarginBps ?? 0n),
      tone: afterEval.verdict === '不能接' ? 'danger' : afterEval.verdict === '有条件接' ? 'warn' : 'success',
    },
    {
      label: '接单结论',
      before: beforeEval.verdict,
      after: afterEval.verdict,
      delta: beforeEval.verdict === afterEval.verdict
        ? '未变'
        : beforeEval.verdict === '不能接'
          ? '已过底线'
          : afterEval.verdict === '不能接'
            ? '跌破底线'
            : '结论变化',
      tone: afterEval.verdict === '不能接' ? 'danger' : afterEval.verdict === '有条件接' ? 'warn' : 'success',
    },
  ]

  const mustLines = afterEval.mustNegotiate.map((m, i) => `${i + 1}. ${m.label}：${m.demand}`).join('\n')
  return {
    id: `m-drift-${Date.now()}`,
    role: 'assistant',
    timeLabel: '12-20 10:18',
    text: `已按 **${live.asOf}** 新账本完成对比复算（${session.asOf} 原对话消息保持不变）：\n\n结论由 **${beforeEval.verdict}（${formatBpsBig(beforeEval.costs.grossMarginBps)}）** 变为 **${afterEval.verdict}（${formatBpsBig(afterEval.costs.grossMarginBps)}）**。${afterEval.verdictReason}\n\n仍需谈判条款：\n${mustLines || '暂无额外红线条款'}\n\n压力提醒：若实施人天回到历史中位 1,600 天，毛利将降至 **${formatBpsBig(stressedAfter.costs.grossMarginBps)}**（${stressedAfter.verdict}）。`,
    toolCard: {
      toolName: 'deals_quote',
      title: `新旧账本对比 · ${BASE_QUOTE.quoteId}`,
      confidence: '已证实',
      asOf: live.asOf,
      headline: `${session.asOf} → ${live.asOf}：${formatWanFromCents(BASE_QUOTE_INPUT.quoteAmountCents)} → ${formatWanFromCents(afterInput.quoteAmountCents)} · ${formatBpsBig(beforeEval.costs.grossMarginBps)} → ${formatBpsBig(afterEval.costs.grossMarginBps)}`,
      rows: [
        { label: '新真实毛利', value: formatBpsBig(afterEval.costs.grossMarginBps), tone: afterEval.verdict === '不能接' ? 'danger' : afterEval.verdict === '有条件接' ? 'warn' : 'success' },
        { label: '新底线价（12%）', value: formatCentsBig(afterEval.floor.priceCents, true) },
        { label: '新目标价（18%）', value: formatCentsBig(afterEval.target.priceCents, true) },
        { label: '1,600人天压力', value: `${formatBpsBig(stressedAfter.costs.grossMarginBps)}（${stressedAfter.verdict}）`, tone: stressedAfter.verdict === '不能接' ? 'danger' : 'warn' },
      ],
      compareRows,
      chips: evChips,
    },
  }
}

/** 从自由文本/粘贴微信纪要中解析报价金额（万元）与质保年数，用于真实 quote-core BigInt 复算 */
export function buildSimulatedReply(
  prompt: string,
  anchor: AnchorOption | null,
  live: LiveLedgerInfo,
): MessageRecord {
  const timeLabel = live.asOf === '2026-12-20' ? '12-20 10:18' : '刚刚'
  const text = prompt.trim()
  const lower = text.toLowerCase()

  if (/发送|发邮件|发微信|群发|写回|修改.*crm|删除/i.test(text)) {
    return {
      id: `m-a-${Date.now()}`,
      role: 'assistant',
      timeLabel,
      text: '已按 V0.1 只读红线拦截对外发送 / 写回请求。\n\n我可以帮你整理内部谈判要点与证据依据，但发邮件、改报价单、写回 CRM 必须由你本人确认执行。',
      note: '只读边界守卫 · 未执行任何外部动作',
    }
  }

  const isQuoteQuery = anchor?.type === 'quote' || /报价|毛利|底线|压价|质保|垫资|bj-2026-1201|江北机场/.test(lower)
  if (isQuoteQuery) {
    const wanMatch = text.match(/(\d+(?:\.\d{1,6})?)\s*万/)
    const warrantyMatch = text.match(/质保\s*(\d+)\s*年/)
    const fundingMatch = text.match(/垫资\s*(\d+)\s*天/)
    const amountCents = wanMatch ? parseWanToCents(wanMatch[1]) : live.quoteAmountCents
    const warrantyYears = warrantyMatch ? Math.min(20, Math.max(0, Number(warrantyMatch[1]))) : BASE_QUOTE_INPUT.warrantyYears
    const fundingDays = fundingMatch ? Math.min(3650, Math.max(0, Number(fundingMatch[1]))) : live.quoteFundingDays
    const input: QuoteCalcInput = {
      ...BASE_QUOTE_INPUT,
      quoteAmountCents: amountCents,
      warrantyYears,
      fundingDays,
    }
    const evaluated = evaluateSingleQuote(input, rulesQuote)
    const stressed = evaluateSingleQuote({ ...input, personDaysHundredths: 160000 }, rulesQuote)
    const evChips = safeChips(['ev_229003eeb76a183ccd2a', 'ev_820c6142f65095d6f600', 'ev_1f9879d358a933c95f5f'])
    const mustLines = evaluated.mustNegotiate.map((m, i) => `${i + 1}. ${m.label}：${m.demand}`).join('\n')
    const stressWarn = input.personDaysHundredths <= 136000
      ? `\n\n风险护栏：原表实施人天 1,200 天比同类历史中位（1,600 天）低 25%。若按历史 1,600 天跑满，真实毛利将跌至 ${formatBpsBig(stressed.costs.grossMarginBps)}（${stressed.verdict}）。`
      : ''

    return {
      id: `m-a-${Date.now()}`,
      role: 'assistant',
      timeLabel,
      text: `结论：**${evaluated.verdict}**。${evaluated.verdictReason}\n\n必须谈的条款：\n${mustLines || '暂无额外红线条款'}${stressWarn}\n\n如果这条不对，最可能是哪份材料我没读到：最新分包询价单或客户最终付款里程碑变更邮件。`,
      toolCard: {
        toolName: 'deals_quote',
        title: `报价算账 · ${BASE_QUOTE.quoteId}`,
        confidence: '已证实',
        asOf: live.asOf,
        headline: `${formatWanFromCents(amountCents)} · 质保 ${warrantyYears} 年 · 垫资 ${fundingDays} 天 → ${evaluated.verdict}`,
        rows: [
          { label: '真实毛利率', value: formatBpsBig(evaluated.costs.grossMarginBps), tone: evaluated.verdict === '不能接' ? 'danger' : evaluated.verdict === '有条件接' ? 'warn' : 'success' },
          { label: '底线价（12%）', value: formatCentsBig(evaluated.floor.priceCents, true) },
          { label: '目标价（18%）', value: formatCentsBig(evaluated.target.priceCents, true) },
          { label: '1,600人天压力测算', value: `${formatBpsBig(stressed.costs.grossMarginBps)}（${stressed.verdict}）`, tone: stressed.verdict === '不能接' ? 'danger' : 'warn' },
        ],
        chips: evChips,
      },
    }
  }

  if (anchor?.type === 'opportunity' || /岚山港|opp-1102|红灯|风险/.test(lower)) {
    const opp = (snap.health.opportunities ?? []).find((o: any) => o.opportunityId === (anchor?.id ?? 'OPP-1102')) ?? snap.health.opportunities[0]
    const risks = (opp.risks ?? []).filter((r: any) => r.state === '已发现')
    const evIds = risks.flatMap((r: any) => (r.evidence ?? []).map((e: any) => e.evidenceId)).slice(0, 4)
    return {
      id: `m-a-${Date.now()}`,
      role: 'assistant',
      timeLabel,
      text: `结论：**${opp.name}**（${formatWanFromCents(opp.amountCents)}）当前为 **${opp.health?.label}**，共命中 **${opp.health?.flaggedCount} 项已证实风险**。\n\n建议本周早会按优先级核实：\n${risks.slice(0, 3).map((r: any, i: number) => `${i + 1}. ${r.label}：${r.detail}`).join('\n') || '暂无已证实风险，建议补齐最新客户互动记录。'}\n\n如果这条不对，最可能是哪份材料我没读到：本周线下拜访纪要或客户立项审批单。`,
      toolCard: {
        toolName: 'deals_health',
        title: `商机体检 · ${opp.opportunityId}`,
        confidence: opp.health?.flaggedCount > 0 ? '已证实' : '推断',
        asOf: live.asOf,
        headline: `${opp.name} · ${opp.stage} · ${opp.health?.label}（${opp.health?.flaggedCount} 项已证实）`,
        rows: [
          { label: '商机金额', value: formatWanFromCents(opp.amountCents) },
          { label: '健康评级', value: opp.health?.label ?? '—', tone: opp.health?.label === '危险' ? 'danger' : 'warn' },
          { label: '已证实风险', value: `${opp.health?.flaggedCount ?? 0} 项`, tone: opp.health?.flaggedCount > 0 ? 'danger' : 'neutral' },
          { label: '待核实项', value: `${opp.health?.unknownCount ?? 0} 项` },
        ],
        chips: safeChips(evIds),
      },
    }
  }

  return {
    id: `m-a-${Date.now()}`,
    role: 'assistant',
    timeLabel,
    text: `结论：**${snap.quarter} 仍差 ${live.gapLabel}**（目标 ¥4,000 万，已签 ¥1,150 万，高置信在途 ¥2,000 万）。\n\n本周最该盯的 3 件事：\n1. 江北机场报价（BJ-2026-1201）：${formatWanFromCents(live.quoteAmountCents)}，毛利 ${formatBpsBig(live.quoteMarginBps)}（${live.quoteVerdict}）\n2. 岚山港（OPP-1102）：900 万缺口头号候选，已亮 4 项红灯\n3. 宁海化工（HT-2026-047）：逾期 ${live.overdueLabel}（已超期 3 天）\n\n如果这条不对，最可能是哪份材料我没读到：近 3 天刚签署但尚未同步入表的合同或回款水单。`,
    toolCard: {
      toolName: 'deals_overview',
      title: `生意总览 · ${snap.quarter}`,
      confidence: '推断',
      asOf: live.asOf,
      headline: `目标 ¥4,000 万 · 已签 ¥1,150 万 · 缺口 ${live.gapLabel}`,
      rows: [
        { label: '本季缺口', value: live.gapLabel, tone: 'danger' },
        { label: '危险商机', value: `${live.dangerCount} 单`, tone: 'danger' },
        { label: '逾期应收', value: live.overdueLabel, tone: 'warn' },
        { label: '底表口径', value: live.asOf },
      ],
      chips: safeChips(['ev_c2a97cd9adc093a2409f', 'ev_a5118f9c8d7854c5918d', 'ev_229003eeb76a183ccd2a']),
    },
  }
}

export function createScenarioSessions(scenario: ScenarioKey): SessionRecord[] {
  if (scenario === 'empty') return []

  const now = Date.parse('2026-12-18T16:30:00Z')
  const h = 3_600_000
  const d = 24 * h

  const jiangbeiInput = evaluateSingleQuote(BASE_QUOTE_INPUT, rulesQuote)
  const jiangbeiChips = safeChips(['ev_229003eeb76a183ccd2a', 'ev_820c6142f65095d6f600', 'ev_a04d0ebc79449c05d8fd'])
  const lanshanChips = safeChips(['ev_556a778f0fcf4a35c5fc', 'ev_a5118f9c8d7854c5918d', 'ev_20d5508b1109adbf22dd'])
  const ninghaiChips = safeChips(['ev_c2a97cd9adc093a2409f', 'ev_9f318822dcae4711edbf'])

  const core: SessionRecord[] = [
    {
      id: 's-jb-1',
      kind: 'quote',
      title: '江北机场压价到 880 万怎么谈',
      legacyTitle: '请用「生意管家」只读核查报价 BJ-2026-1201…',
      anchorType: 'quote',
      anchorId: 'BJ-2026-1201',
      anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
      asOf: '2026-12-17',
      updatedAt: now - 2 * h,
      relativeTime: '2小时前',
      archived: false,
      pinned: true,
      running: false,
      pendingQuestion: true,
      pendingAsk: {
        question: '本次江北机场谈判先守哪条底线？（点击即落档为本单决策要点）',
        options: [
          {
            id: 'opt-floor-920',
            label: '先守 920 万底线价，不降质保',
            detail: '留出议价缓冲，高于 12% 底线价 ¥913.52 万',
            reply: '已按「**先守 920 万底线价，不降质保**」生成内部谈判清单：\n1. 销售口头口径锚定 ¥950 万起谈，底线 ¥920 万（不退让质保条款的唯一前提）；\n2. 同步补齐首付 ≥30% 审批依据，并将 1,200 人天差异向交付负责人复核；\n3. 决策已记入右侧「本单账本 → 已拍板要点」，本轮不修改 CRM 或报价原表。',
          },
          {
            id: 'opt-trade-terms',
            label: '接受 915 万，换 2 年质保 + 120 天账期',
            detail: '用报价让步换现金流与售后风险回到公司标准红线',
            reply: '已按「**接受 915 万，换 2 年质保 + 120 天账期**」生成内部换条件清单：\n1. 质保由 3 年压回标准上限 2 年（第 3 年另签维保合同计费）；\n2. 垫资周期压至 120 天以内，首付款保持 ≥30% 触发进场条件；\n3. 决策已记入右侧「本单账本 → 已拍板要点」，如客户仍坚持 3 年质保则自动撤回 915 万让步。',
          },
        ],
      },
      digestLine1: '口径 2026-12-17 · ¥880万 → 8.86%（不能接）',
      digestLine2: '底线价 ¥913.52万；质保3年/首付20%踩红线',
      messages: [
        {
          id: 'm1',
          role: 'user',
          timeLabel: '12-17 14:20',
          text: '江北机场智慧运维一期（BJ-2026-1201）：客户要把含税报价压到 880 万、首付 20%、质保 3 年，真实毛利够不够底线？',
        },
        {
          id: 'm2',
          role: 'assistant',
          timeLabel: '12-17 14:21',
          text: '结论：**不能接**。真实毛利率 8.86%，低于底线 12.00%（差 3.14 个百分点）。\n\n谈判优先级：\n1. 价格至少提到 **¥913.52 万** 才摸到 12% 底线（目标价 ¥985.24 万）；\n2. 质保从 3 年压回 2 年标准上限，或单独计费；\n3. 首付从 20% 提到 30% 以上，并把垫资 180 天压到 120 天内。\n\n需要你拍板：**本次先守 920 万价位，还是优先换「缩短垫资 + 减质保 1 年」？**',
          toolCard: {
            toolName: 'deals_quote',
            title: '报价算账 · BJ-2026-1201',
            confidence: '已证实',
            asOf: '2026-12-17',
            headline: '¥880万 · 毛利 8.86% · 不能接（差底线 3.14%）',
            rows: [
              { label: '真实毛利率', value: formatBpsBig(jiangbeiInput.costs.grossMarginBps), tone: 'danger' },
              { label: '底线价（12%）', value: formatCentsBig(jiangbeiInput.floor.priceCents, true) },
              { label: '目标价（18%）', value: formatCentsBig(jiangbeiInput.target.priceCents, true) },
              { label: '首付 / 垫资', value: '20% / 180 天', tone: 'warn' },
            ],
            chips: jiangbeiChips,
          },
        },
      ],
    },
    {
      id: 's-ls-1',
      kind: 'deal',
      title: '岚山港 4 红灯早会先核哪条',
      legacyTitle: '请用「生意管家」只读复核商机 OPP-1102…',
      anchorType: 'opportunity',
      anchorId: 'OPP-1102',
      anchorLabel: '岚山港设备数字孪生（OPP-1102）',
      asOf: '2026-12-18',
      updatedAt: now - 5 * h,
      relativeTime: '5小时前',
      archived: false,
      pinned: false,
      running: false,
      unread: true,
      digestLine1: '口径 2026-12-18 · 危险（4 项已证实红灯）',
      digestLine2: '进度停滞 + 等内部立项；头号缺口候选 900 万',
      messages: [
        {
          id: 'm3',
          role: 'user',
          timeLabel: '12-18 11:10',
          text: '岚山港设备数字孪生（OPP-1102）亮了 4 项红灯，早会我先追销售负责人哪两件事？',
        },
        {
          id: 'm4',
          role: 'assistant',
          timeLabel: '12-18 11:11',
          text: '岚山港是补齐 Q4 ¥850 万缺口的头号候选（900 万），但证据显示已连续停滞且仍在等客户内部立项。\n\n早会先核两件：\n1. **立项决策人是否已确认**（方案交流纪要停留在 11-03）；\n2. **预算与招标时间是否真实落在 Q4**，避免虚高占住 Pipeline。\n\n如果这两项本周给不出原文邮件或批复，建议把它从 Q4 高置信补位中移出复核。',
          toolCard: {
            toolName: 'deals_health',
            title: '商机体检 · OPP-1102',
            confidence: '已证实',
            asOf: '2026-12-18',
            headline: '岚山港设备数字孪生 · 900 万 · 危险（4 项红灯）',
            rows: [
              { label: '商机阶段', value: '方案报价（缺立项批复）', tone: 'warn' },
              { label: '已证实风险', value: '4 项', tone: 'danger' },
              { label: '最近互动纪要', value: '2026-11-03', tone: 'danger' },
              { label: '对 Q4 缺口影响', value: '覆盖 105% 缺口' },
            ],
            chips: lanshanChips,
          },
        },
      ],
    },
    {
      id: 's-nh-1',
      kind: 'overview',
      title: '宁海化工逾期 75 万回款跟进',
      legacyTitle: '请用「生意管家」只读核查回款计划 HT-2026-047…',
      anchorType: 'contract',
      anchorId: 'HT-2026-047',
      anchorLabel: '宁海化工回款逾期（HT-2026-047）',
      asOf: '2026-12-18',
      updatedAt: now - 1 * d,
      relativeTime: '昨天',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: '口径 2026-12-18 · 逾期 ¥750,000（超期 3 天）',
      digestLine2: '应回款 175 万 / 已回 100 万；先确认验收单签收',
      messages: [
        {
          id: 'm5',
          role: 'user',
          timeLabel: '12-17 16:45',
          text: '宁海化工 HT-2026-047 逾期 75 万，回款计划与凭证怎么核对？',
        },
        {
          id: 'm6',
          role: 'assistant',
          timeLabel: '12-17 16:46',
          text: '合同 HT-2026-047 应回款日为 2026-12-15，应回款 **¥1,750,000**、已回 **¥1,000,000**，尚欠 **¥750,000**（已逾期 3 天）。\n\n内部跟进要点：先向财务核实近 3 天银行流水是否未入表，再由项目经理补齐客户付款审批节点与发票签收单。',
          toolCard: {
            toolName: 'deals_overview',
            title: '回款核查 · HT-2026-047',
            confidence: '已证实',
            asOf: '2026-12-18',
            headline: '宁海化工 · 逾期 ¥750,000（3 天）',
            rows: [
              { label: '应回款金额', value: '¥1,750,000' },
              { label: '已回款金额', value: '¥1,000,000' },
              { label: '未回逾期', value: '¥750,000', tone: 'danger' },
              { label: '应回款日', value: '2026-12-15' },
            ],
            chips: ninghaiChips,
          },
        },
      ],
    },
    {
      id: 's-jb-2',
      kind: 'quote',
      title: '江北机场历史人天偏差核对',
      legacyTitle: '请用「生意管家」只读核查报价 BJ-2026-1201…',
      anchorType: 'quote',
      anchorId: 'BJ-2026-1201',
      anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
      asOf: '2026-12-16',
      updatedAt: now - 2 * d,
      relativeTime: '2天前',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: '口径 2026-12-16 · 1,200 人天偏低 25%',
      digestLine2: '同类工程历史中位 1,600 人天；谨防盲目乐观压价',
      messages: [
        {
          id: 'm7',
          role: 'user',
          timeLabel: '12-16 15:10',
          text: '江北机场这份报价填了 1,200 人天，是不是销售估低了？历史同类项目一般多少？',
        },
        {
          id: 'm8',
          role: 'assistant',
          timeLabel: '12-16 15:11',
          text: '是的，明显偏低。按同类工程历史中位数（**1,600 人天**）看，本次 **1,200 人天** 偏低 **25.00%**。\n\n提醒：谈判时不能靠压低人天把毛利调绿，一旦按 1,600 人天真实交付，垫资 180 天 + 质保 3 年会直接吞掉利润。',
        },
      ],
    },
    {
      id: 's-ls-2',
      kind: 'deal',
      title: '岚山港商务阶段材料缺失盘点',
      legacyTitle: '请用「生意管家」只读复核商机 OPP-1102…',
      anchorType: 'opportunity',
      anchorId: 'OPP-1102',
      anchorLabel: '岚山港设备数字孪生（OPP-1102）',
      asOf: '2026-12-15',
      updatedAt: now - 3 * d,
      relativeTime: '3天前',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: '口径 2026-12-15 · 缺采购预算审批邮件',
      digestLine2: '待核实项 2 条，均需售前补齐一手文档',
      messages: [
        {
          id: 'm9',
          role: 'user',
          timeLabel: '12-15 10:02',
          text: '岚山港还缺哪些一手材料才能升为高置信？',
        },
        {
          id: 'm10',
          role: 'assistant',
          timeLabel: '12-15 10:04',
          text: '目前缺：① 客户内部立项通过纪要或邮件；② 本年度预算科目确认及招标时间表。',
        },
      ],
    },
    {
      id: 's-w51',
      kind: 'rhythm',
      title: '周一晨检 · 2026-W51',
      legacyTitle: '/deals-weekly 请按周一晨检口径执行本周只读巡检…',
      anchorType: 'week',
      anchorId: '2026-W51',
      anchorLabel: '2026-W51 周检',
      asOf: '2026-12-14',
      updatedAt: now - 4 * d,
      relativeTime: '周一',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: '2026-W51 周一晨检 · 缺口 ¥850万',
      digestLine2: '点名江北机场 / 岚山港 / 宁海化工 3 项急事',
      messages: [
        {
          id: 'm11',
          role: 'user',
          timeLabel: '12-14 08:30',
          text: '/deals-weekly 请按周一晨检口径执行本周只读巡检，先调用 deals_scan，再给三问摘要和待拍板事项。',
        },
        {
          id: 'm12',
          role: 'assistant',
          timeLabel: '12-14 08:31',
          text: '本周（2026-W51）晨检完成：数据扫描通过，Q4 缺口 ¥850 万，建议重点盯防岚山港（4 红灯）、江北机场（8.86% 破底线）和宁海化工逾期回款。',
        },
      ],
    },
    {
      id: 's-arch-1',
      kind: 'deal',
      title: '青禾食品签约前条款核查（已归档）',
      legacyTitle: '请用「生意管家」只读复核商机 OPP-1107…',
      anchorType: 'opportunity',
      anchorId: 'OPP-1107',
      anchorLabel: '青禾食品产线数字化一期（OPP-1107）',
      anchorClosedLabel: '已中标待签约',
      asOf: '2026-12-10',
      updatedAt: now - 8 * d,
      relativeTime: '8天前',
      archived: true,
      pinned: false,
      running: false,
      digestLine1: '口径 2026-12-10 · 健康 · 0 红灯',
      digestLine2: '首付条件合规，已转法务走签约盖章',
      messages: [
        {
          id: 'm13',
          role: 'user',
          timeLabel: '12-10 14:15',
          text: '青禾食品（OPP-1107）已经中标，再帮我看下有没有漏看的垫资或质保风险。',
        },
        {
          id: 'm14',
          role: 'assistant',
          timeLabel: '12-10 14:16',
          text: '无红灯项，已中标待签约（¥200 万），垫资周期与质保均在公司红线以内，可转签约流程。',
        },
      ],
    },
  ]

  if (scenario === 'drift') {
    core[1] = {
      ...core[1],
      anchorClosedLabel: undefined,
    }
    // 锦程物流设为已赢单/结案演示，礼貌建议归档但不擅自移除
    core.push({
      id: 's-jc-closed',
      kind: 'deal',
      title: '锦程物流二期风险复盘',
      legacyTitle: '请用「生意管家」只读复核商机 OPP-1105…',
      anchorType: 'opportunity',
      anchorId: 'OPP-1105',
      anchorLabel: '锦程物流调度升级（OPP-1105）',
      anchorClosedLabel: '已赢单结案',
      asOf: '2026-12-12',
      updatedAt: now - 6 * d,
      relativeTime: '6天前',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: '口径 2026-12-12 · 2 项观察项已核销',
      digestLine2: '底表已更新为「已赢单结案」，建议归档收纳',
      messages: [
        {
          id: 'm-jc-1',
          role: 'user',
          timeLabel: '12-12 17:00',
          text: '锦程物流调度升级（OPP-1105）本周还有哪些卡点？',
        },
        {
          id: 'm-jc-2',
          role: 'assistant',
          timeLabel: '12-12 17:01',
          text: '原观察项为进度停滞与技术范围待确认；若本周已签约，可归档留存供 M7 复盘。',
        },
      ],
    })
    return core
  }

  if (scenario === 'scale3m') {
    const extra: SessionRecord[] = []
    // 11 条往期周检（模拟 3 个月）
    for (let w = 50; w >= 40; w--) {
      extra.push({
        id: `s-w-${w}`,
        kind: 'rhythm',
        title: `周一晨检 · 2026-W${w}`,
        legacyTitle: `/deals-weekly 请按周一晨检口径执行本周只读巡检…`,
        anchorType: 'week',
        anchorId: `2026-W${w}`,
        anchorLabel: `2026-W${w} 周检`,
        asOf: `2026-10-${String(Math.max(10, (w - 30) % 28)).padStart(2, '0')}`,
        updatedAt: now - (51 - w) * 7 * d,
        relativeTime: `${51 - w}周前`,
        archived: false,
        pinned: false,
        running: false,
        isPastRhythm: true,
        digestLine1: `2026-W${w} 例行周检 · 已沉淀快照`,
        digestLine2: w === 46 ? '提及宁海化工垫资 180 天审批条件' : '本周重点商机无重大口径突变',
        messages: [
          {
            id: `mw-${w}-1`,
            role: 'user',
            timeLabel: `W${w} 08:30`,
            text: `/deals-weekly 2026-W${w} 例行只读晨检`,
          },
          {
            id: `mw-${w}-2`,
            role: 'assistant',
            timeLabel: `W${w} 08:31`,
            text: w === 46
              ? '本周重点跟踪宁海化工二期垫资 180 天审批与回款里程碑，建议把首付提高至 35%。'
              : `2026-W${w} 例行巡检已完成，详见本地周快照。`,
          },
        ],
      })
    }
    // 14 条已结案旧商机
    const closedNames = [
      '东港冷链仓储', '华瑞电力调度', '天府轨交安防', '金陵水务监测', '清源光伏运维',
      '南湖医院弱电', '鲁西港务MES', '中城园区能耗', '穗城物流AGV', '汉江环保遥感',
      '昆山模具质检', '瓯江大桥健康', '星海半导体', '明月酒业溯源',
    ]
    closedNames.forEach((name, idx) => {
      const id = `OPP-10${String(10 + idx).padStart(2, '0')}`
      extra.push({
        id: `s-old-d-${idx}`,
        kind: 'deal',
        title: `${name}投标风险复核`,
        legacyTitle: `请用「生意管家」只读复核商机 ${id}…`,
        anchorType: 'opportunity',
        anchorId: id,
        anchorLabel: `${name}（${id}）`,
        anchorClosedLabel: idx % 2 === 0 ? '已赢单结案' : '已丢单归档',
        asOf: '2026-10-18',
        updatedAt: now - (14 + idx * 3) * d,
        relativeTime: `${14 + idx * 3}天前`,
        archived: idx >= 4,
        pinned: false,
        running: false,
        digestLine1: `口径 2026-10 · ${idx % 2 === 0 ? '已赢单' : '已丢单'}`,
        digestLine2: idx === 2 ? '曾要求垫资 180 天，财务否决后重新谈判' : '历史核查结论已冻结保留',
        messages: [
          { id: `mod-${idx}-1`, role: 'user', text: `复核 ${name} 商务与交付风险`, timeLabel: '10-18' },
          {
            id: `mod-${idx}-2`,
            role: 'assistant',
            text: idx === 2
              ? '客户坚持垫资 180 天且无预付款，现金流风险高；建议把账期压到 90 天内再签。'
              : `${name} 历史核查完成，未见越权写回。`,
            timeLabel: '10-18',
          },
        ],
      })
    })
    // 10 条历史旧报价 + 2 条额外活商机（总共 7 + 11 + 14 + 10 + 2 = 44 条）
    const oldQuotes = [
      '北湾数据中心一期', '嘉兴智能仓配', '滨海热电监控', '岳麓智慧校园', '长三角算力网',
      '太湖水质孪生', '西溪园区门禁', '蓉城冷链温控', '秦川化工DCS', '黔南光伏巡检',
    ]
    oldQuotes.forEach((proj, idx) => {
      const qid = `BJ-2026-09${String(10 + idx).padStart(2, '0')}`
      extra.push({
        id: `s-old-q-${idx}`,
        kind: 'quote',
        title: `${proj}报价毛利测算`,
        legacyTitle: `请用「生意管家」只读核查报价 ${qid}…`,
        anchorType: 'quote',
        anchorId: qid,
        anchorLabel: `${proj}（${qid}）`,
        anchorClosedLabel: '已过期报价',
        asOf: '2026-10-05',
        updatedAt: now - (20 + idx * 4) * d,
        relativeTime: `${20 + idx * 4}天前`,
        archived: idx >= 2,
        pinned: false,
        running: false,
        digestLine1: `口径 2026-10 · 历史报价已过期`,
        digestLine2: idx === 1 ? '垫资 180 天导致毛利跌破 11.2%，已放弃' : '测算毛利 14.8%，可作同类参考',
        messages: [
          { id: `moq-${idx}-1`, role: 'user', text: `${proj}报价能不能接？`, timeLabel: '10-05' },
          {
            id: `moq-${idx}-2`,
            role: 'assistant',
            text: idx === 1
              ? '垫资 180 天资金成本过高，真实毛利仅 11.20%，建议放弃或把账期缩至 120 天。'
              : `测算真实毛利 14.80%（有条件接），历史报价仅供对比。`,
            timeLabel: '10-05',
          },
        ],
      })
    })
    extra.push(
      {
        id: 's-hc-1',
        kind: 'deal',
        title: '海川新材需求边界确认',
        legacyTitle: '请用「生意管家」只读复核商机 OPP-1103…',
        anchorType: 'opportunity',
        anchorId: 'OPP-1103',
        anchorLabel: '海川新材智能工厂（OPP-1103）',
        asOf: '2026-12-17',
        updatedAt: now - 36 * h,
        relativeTime: '昨天',
        archived: false,
        pinned: false,
        running: false,
        digestLine1: '口径 2026-12-17 · 观察（1 项风险）',
        digestLine2: '在途 700 万；需确认二期接口范围',
        messages: [
          { id: 'mhc1', role: 'user', text: '海川新材有没有停滞风险？', timeLabel: '12-17' },
          { id: 'mhc2', role: 'assistant', text: '目前为观察态，1 项进度停滞风险，金额 700 万。', timeLabel: '12-17' },
        ],
      },
      {
        id: 's-ba-1',
        kind: 'deal',
        title: '北岸医院商务推进跟进',
        legacyTitle: '请用「生意管家」只读复核商机 OPP-1104…',
        anchorType: 'opportunity',
        anchorId: 'OPP-1104',
        anchorLabel: '北岸医院后勤一体化（OPP-1104）',
        asOf: '2026-12-16',
        updatedAt: now - 3 * d,
        relativeTime: '3天前',
        archived: false,
        pinned: false,
        running: false,
        digestLine1: '口径 2026-12-16 · 健康（0 红灯）',
        digestLine2: '在途 600 万；商务谈判推进正常',
        messages: [
          { id: 'mba1', role: 'user', text: '北岸医院本周有没有异常？', timeLabel: '12-16' },
          { id: 'mba2', role: 'assistant', text: '健康态，未见已证实风险。', timeLabel: '12-16' },
        ],
      },
    )
    return [...core, ...extra]
  }

  return core
}

export interface SearchHit {
  session: SessionRecord
  snippet: string
  fromContent: boolean
}

export function searchSessionsFullText(
  sessions: SessionRecord[],
  query: string,
  includeArchived: boolean,
  onlyArchived: boolean,
): SearchHit[] {
  const q = query.trim().toLowerCase()
  const pool = sessions.filter((s) => {
    if (onlyArchived) return s.archived
    if (!includeArchived && s.archived) return false
    return true
  })
  if (q === '') return pool.map((session) => ({ session, snippet: '', fromContent: false }))
  const hits: SearchHit[] = []
  for (const s of pool) {
    const metaHit =
      s.title.toLowerCase().includes(q) ||
      s.anchorLabel.toLowerCase().includes(q) ||
      s.anchorId.toLowerCase().includes(q) ||
      s.digestLine1.toLowerCase().includes(q) ||
      s.digestLine2.toLowerCase().includes(q)
    let snippet = ''
    let fromContent = false
    for (const m of s.messages) {
      const idx = m.text.toLowerCase().indexOf(q)
      if (idx !== -1) {
        const start = Math.max(0, idx - 12)
        const end = Math.min(m.text.length, idx + q.length + 22)
        snippet = `${start > 0 ? '…' : ''}${m.text.slice(start, end).replace(/\n/g, ' ')}${end < m.text.length ? '…' : ''}`
        fromContent = !metaHit
        break
      }
    }
    if (metaHit || snippet !== '') {
      hits.push({ session: s, snippet, fromContent })
    }
  }
  return hits
}

export const MATTER_KIND_META: Record<MatterKind, { label: string; short: string; glyph: string }> = {
  quote: { label: '报价谈判', short: '报价', glyph: '¥' },
  deal: { label: '商机核查', short: '商机', glyph: '!' },
  overview: { label: '总览/回款', short: '总览', glyph: '◎' },
  rhythm: { label: '周检节奏', short: '周检', glyph: '◷' },
  general: { label: '自由咨询', short: '问答', glyph: '·' },
}

export const SAMPLE_PASTE_TEXT =
  '刚挂客户电话，江北机场（BJ-2026-1201）要求含税压到 935 万、质保 3 年、垫资 150 天，能不能接？'

export const BRIEF_SNAPSHOT = snap
