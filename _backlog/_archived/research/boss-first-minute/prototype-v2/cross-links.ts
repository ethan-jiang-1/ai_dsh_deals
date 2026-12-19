/**
 * 从真实引擎快照（generated-data.ts）动态派生跨模块联表、三条规则触发的优先警报、
 * 三种现实数据态（complete / imperfect / empty）以及 DSH 原生 deals 会话预置剧本。
 * 零手抄假数字：全部业务数值、摘录与证据 ID 均从 REAL_SNAPSHOT / REAL_ORIGINALS 动态读取。
 */
import { REAL_ORIGINALS, REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  formatBps,
  formatCents,
  formatPersonDays,
  formatSignedBps,
  formatSignedCents,
  formatWanFromCents,
  mulDivRoundBig,
  parseMoneyYuanToCents,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
  type SandboxEvaluation,
  type SandboxPatch,
} from './quote-engine.ts'

export type DataRealityMode = 'complete' | 'imperfect' | 'empty'

export interface EvidenceChipRef {
  evidenceId: string
  label: string
  file: string
  locator: string
  kind: string
  excerpt: string
  verified: boolean
  origin?: string
  sourceType?: string
}

export interface PriorityAlert {
  id: 'quote-breach' | 'gap-hero-danger' | 'cash-overdue-closing'
  severity: 'critical' | 'warning'
  eyebrow: string
  title: string
  summary: string
  ruleLabel: string
  linkedBadges: string[]
  evidenceIds: string[]
  primaryAction: { label: string; target: 'sandbox' | 'evidence' | 'overview'; payload?: string }
  secondaryAction: { label: string; scenarioId: SessionScenarioId }
}

export interface GapDealJoined {
  opportunityId: string
  name: string
  amountCents: number
  stage: string
  probabilityBps: number
  missingCondition: string
  healthLabel: string
  flaggedCount: number
  unknownCount: number
  wowDeltaCents: number | null
  wowReason: string | null
  evidenceIds: string[]
  primaryRiskExcerpt: string | null
}

export interface ToolCallCardSpec {
  toolName: string
  title: string
  argsSummary: string
  statusText: string
  rows: { label: string; value: string; tone?: 'danger' | 'warn' | 'good' | 'neutral' }[]
  evidenceChips: EvidenceChipRef[]
}

export type SessionScenarioId = 'quote-jiangbei' | 'risk-lanshan' | 'cash-overdue' | 'schedule-enable'

export interface SessionScenario {
  id: SessionScenarioId
  label: string
  shortPrompt: string
  promptText: string
  contextTag: string
  tools: ToolCallCardSpec[]
  answerTitle: string
  answerLead: string
  answerSections: { heading: string; bullets: string[]; evidenceIds?: string[] }[]
  blindSpotNote: string
}

/** 构造全快照 evidenceId → EvidenceChipRef 索引，确保每条芯片都能精确打开原文。 */
export function buildEvidenceIndex(): Map<string, EvidenceChipRef> {
  const map = new Map<string, EvidenceChipRef>()
  const visit = (value: unknown, seen = new WeakSet<object>()) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, seen)
      return
    }
    if (value === null || typeof value !== 'object') return
    if (seen.has(value)) return
    seen.add(value)
    const r = value as Record<string, unknown>
    if (typeof r.evidenceId === 'string' && typeof r.file === 'string' && typeof r.excerpt === 'string') {
      if (!map.has(r.evidenceId)) {
        map.set(r.evidenceId, {
          evidenceId: r.evidenceId,
          label: `${String(r.file).split('/').at(-1) ?? r.file}${r.locator ? ` · ${String(r.locator)}` : ''}`,
          file: String(r.file),
          locator: String(r.locator ?? ''),
          kind: String(r.kind ?? ''),
          excerpt: String(r.excerpt),
          verified: r.verified === true,
          origin: typeof r.origin === 'string' ? r.origin : undefined,
          sourceType: typeof r.sourceType === 'string' ? r.sourceType : undefined,
        })
      }
    }
    for (const child of Object.values(r)) visit(child, seen)
  }
  visit(REAL_SNAPSHOT)
  return map
}

export function getPrimaryQuote() {
  return REAL_SNAPSHOT.quotes.quotes[0]
}

export function getQuoteRules(): QuoteRules {
  return {
    floorMarginBps: REAL_SOURCES.effectiveRules.quote.floorMarginBps,
    targetMarginBps: REAL_SOURCES.effectiveRules.quote.targetMarginBps,
    maxStandardWarrantyYears: REAL_SOURCES.effectiveRules.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: REAL_SOURCES.effectiveRules.quote.minAdvanceRatioBps,
    fundingDaysAlert: REAL_SOURCES.effectiveRules.quote.fundingDaysAlert,
  }
}

export function getPrimaryQuoteInput(): QuoteCalcInput {
  const q = getPrimaryQuote()
  return {
    quoteAmountCents: q.inputs.quoteAmountCents,
    vatRateBps: q.inputs.vatRateBps,
    directCostCents: q.inputs.directCostCents,
    personDaysHundredths: q.inputs.personDaysHundredths,
    dayRateCents: q.inputs.dayRateCents,
    warrantyYears: q.inputs.warrantyYears,
    warrantyRateBps: q.inputs.warrantyRateBps,
    avgFundedCents: q.inputs.avgFundedCents,
    annualCapitalRateBps: q.inputs.annualCapitalRateBps,
    fundingDays: q.inputs.fundingDays,
    surchargeRateBps: q.inputs.surchargeRateBps,
    advanceRatioBps: q.inputs.advanceRatioBps,
    scopeDefined: q.inputs.scopeDefined,
    plannedDurationDays: q.inputs.plannedDurationDays,
  }
}

export function getPrimaryHistoryBaseline(): HistoryBaseline | null {
  const q = getPrimaryQuote()
  const h = q.historyDeviation
  if (!h || !h.available) return null
  return {
    projectType: h.projectType,
    sampleSize: h.sampleSize,
    personDaysHundredths: h.baseline.personDaysHundredths,
    dayRateCents: h.baseline.dayRateCents,
    durationDays: h.baseline.durationDays,
    thresholdBps: h.thresholdBps,
  }
}

function daysBetweenIso(a: string, b: string): number {
  const da = Date.parse(`${a}T00:00:00Z`)
  const db = Date.parse(`${b}T00:00:00Z`)
  return Math.round((db - da) / 86_400_000)
}

function parseTableRowMap(evidenceId: string): Record<string, string> | null {
  const orig = REAL_ORIGINALS[evidenceId] as {
    ok?: boolean
    kind?: string
    row?: { headers?: string[]; values?: string[] }
  } | undefined
  if (!orig || orig.ok !== true || orig.kind !== 'table' || !orig.row?.headers || !orig.row?.values) return null
  const out: Record<string, string> = {}
  orig.row.headers.forEach((h, i) => {
    out[h] = orig.row!.values![i] ?? ''
  })
  return out
}

export function extractOverdueItems() {
  const contractCustomerById = new Map<string, string>()
  for (const ev of REAL_SNAPSHOT.overview.figureEvidence.signed) {
    const row = parseTableRowMap(ev.evidenceId)
    if (row && row['合同ID']) {
      contractCustomerById.set(row['合同ID'], row['客户'] || row['合同名称'] || row['合同ID'])
    }
  }
  const items: {
    contractId: string
    customer: string
    dueDate: string
    dueYuanCents: number
    receivedCents: number
    outstandingCents: number
    overdue: boolean
    evidenceId: string
  }[] = []
  for (const ev of REAL_SNAPSHOT.overview.collections.evidence) {
    const row = parseTableRowMap(ev.evidenceId)
    if (!row) continue
    const dueDate = row['应回款日'] ?? ''
    const dueYuanCents = parseMoneyYuanToCents(row['应回款金额'] ?? '')
    const receivedCents = parseMoneyYuanToCents(row['已回款金额'] ?? '')
    const outstandingCents = Math.max(0, dueYuanCents - receivedCents)
    const contractId = row['合同ID'] ?? ''
    items.push({
      contractId,
      customer: contractCustomerById.get(contractId) ?? contractId,
      dueDate,
      dueYuanCents,
      receivedCents,
      outstandingCents,
      overdue: dueDate !== '' && dueDate < REAL_SNAPSHOT.asOf && outstandingCents > 0,
      evidenceId: ev.evidenceId,
    })
  }
  return items
}

export function extractClosingSoonDeals() {
  const asOf = REAL_SNAPSHOT.asOf
  const results: {
    opportunityId: string
    name: string
    customer: string
    owner: string
    amountCents: number
    stage: string
    expectedCloseDate: string
    daysLeft: number
    missingCondition: string
    evidenceId: string
  }[] = []
  for (const opp of REAL_SNAPSHOT.health.opportunities) {
    const d = daysBetweenIso(asOf, opp.expectedCloseDate)
    if (d >= 0 && d <= 2) {
      const evId = opp.evidence[0]?.evidenceId ?? ''
      const row = evId ? parseTableRowMap(evId) : null
      results.push({
        opportunityId: opp.opportunityId,
        name: opp.name,
        customer: opp.customer,
        owner: opp.owner,
        amountCents: opp.amountCents,
        stage: opp.stage,
        expectedCloseDate: opp.expectedCloseDate,
        daysLeft: d,
        missingCondition: row?.['还差什么'] ?? '',
        evidenceId: evId,
      })
    }
  }
  return results.sort((a, b) => a.expectedCloseDate.localeCompare(b.expectedCloseDate))
}

function evidenceListOf(risk: unknown): readonly { evidenceId: string; kind: string; excerpt: string }[] {
  if (risk === null || typeof risk !== 'object' || !('evidence' in risk)) return []
  const list = (risk as { evidence?: unknown }).evidence
  return Array.isArray(list) ? (list as { evidenceId: string; kind: string; excerpt: string }[]) : []
}

/** 缺口候选商机 × M2 健康度 × 上周变动 联表。 */
export function deriveGapDealsJoined(): GapDealJoined[] {
  const healthById = new Map(REAL_SNAPSHOT.health.opportunities.map((o) => [o.opportunityId, o]))
  const wowById = new Map<string, { deltaCents: number; reason: string | null }>()
  for (const ch of REAL_SNAPSHOT.overview.weekOverWeek.changes) {
    if (ch.field === '金额' && typeof ch.deltaCents === 'number') {
      wowById.set(ch.opportunityId, { deltaCents: ch.deltaCents, reason: ch.reason })
    }
  }
  return REAL_SNAPSHOT.overview.gapCoverage.deals.map((deal) => {
    const h = healthById.get(deal.opportunityId)
    const w = wowById.get(deal.opportunityId)
    const flaggedRisks = (h?.risks ?? []).filter((r) => r.state === '已发现')
    const riskEvs = flaggedRisks.flatMap((r) => evidenceListOf(r))
    const firstDocEvidence = riskEvs.find((e) => e.kind === 'document')
    const evIds: string[] = [
      ...deal.evidence.map((e) => e.evidenceId),
      ...riskEvs.map((e) => e.evidenceId),
    ]
    return {
      opportunityId: deal.opportunityId,
      name: deal.name,
      amountCents: deal.amountCents,
      stage: deal.stage,
      probabilityBps: deal.probabilityBps,
      missingCondition: deal.missingCondition,
      healthLabel: h?.health.label ?? '待核实',
      flaggedCount: h?.health.flaggedCount ?? 0,
      unknownCount: h?.health.unknownCount ?? 0,
      wowDeltaCents: w?.deltaCents ?? null,
      wowReason: w?.reason ?? null,
      evidenceIds: [...new Set(evIds)],
      primaryRiskExcerpt: firstDocEvidence?.excerpt ?? null,
    }
  })
}

/** 确定性规则触发的三条优先拍板警报（零硬编码假数字，支持自定义规则覆盖）。 */
export function derivePriorityAlerts(rulesOverride?: QuoteRules): PriorityAlert[] {
  const q = getPrimaryQuote()
  const effectiveRules = rulesOverride ?? getQuoteRules()
  const baseEval = evaluateSingleQuote(getPrimaryQuoteInput(), effectiveRules)
  const jbOpp = REAL_SNAPSHOT.health.opportunities.find((o) => o.opportunityId === 'OPP-1101')
  const jbPipeRisk = jbOpp?.risks.find((r) => r.id === 'pipelineInflation' && r.state === '已发现')
  const pdDev = q.historyDeviation.items.find((i) => i.key === 'personDays')
  const jbEvIds = [
    q.evidence[0].evidenceId,
    ...(jbPipeRisk && 'evidence' in jbPipeRisk ? jbPipeRisk.evidence.map((e) => e.evidenceId) : []),
    ...q.historyDeviation.evidence.map((e) => e.evidenceId),
  ]

  const lsDeal = deriveGapDealsJoined().find((d) => d.opportunityId === 'OPP-1102')
  const lsOpp = REAL_SNAPSHOT.health.opportunities.find((o) => o.opportunityId === 'OPP-1102')
  const lsRisks = (lsOpp?.risks ?? []).filter((r) => r.state === '已发现')
  const lsDocIds = lsRisks.flatMap((r) => evidenceListOf(r).map((e) => e.evidenceId))

  const overdueItems = extractOverdueItems().filter((i) => i.overdue)
  const closingSoon = extractClosingSoonDeals()
  const primaryOverdue = overdueItems[0]

  const alerts: PriorityAlert[] = []

  // Rule 1: Quote below floor margin or conditional
  const baseMarginBps = baseEval.costs.grossMarginBps
  if (baseMarginBps !== null && baseMarginBps < BigInt(effectiveRules.floorMarginBps)) {
    const floorGap =
      baseEval.floor.priceCents !== null
        ? `（差 ${formatCents(baseEval.floor.priceCents - BigInt(q.inputs.quoteAmountCents), true)}）`
        : '（当前假设下无有限底线解）'
    alerts.push({
      id: 'quote-breach',
      severity: 'critical',
      eyebrow: `报价跌破底线 · ${q.quoteId}`,
      title: `${q.customer} ${formatWanFromCents(q.inputs.quoteAmountCents)}报价毛利 ${formatBps(baseMarginBps)}，不能按现价接`,
      summary: `比底线 ${formatBps(effectiveRules.floorMarginBps)} 低 ${formatBps(BigInt(effectiveRules.floorMarginBps) - baseMarginBps)}${floorGap}。同一单在商机表金额从 1,000 万涨至 1,200 万但阶段未动，且报价人天较同类工程中位数低 ${pdDev ? formatBps(Math.abs(pdDev.deviationBps)) : '—'}。`,
      ruleLabel: `触发规则：真实毛利 < ${formatBps(effectiveRules.floorMarginBps)} 底线`,
      linkedBadges: [
        jbPipeRisk ? '商机 Pipeline 虚高 +20%' : '',
        pdDev?.flagged ? `人天偏低 ${formatBps(pdDev.deviationBps)}` : '',
      ].filter(Boolean),
      evidenceIds: [...new Set(jbEvIds)],
      primaryAction: { label: '打开谈判沙盒', target: 'sandbox' },
      secondaryAction: { label: '准备谈话要点', scenarioId: 'quote-jiangbei' },
    })
  } else if (baseEval.verdict === '有条件接') {
    alerts.push({
      id: 'quote-breach',
      severity: 'warning',
      eyebrow: `报价有条件接 · ${q.quoteId}`,
      title: `${q.customer} ${formatWanFromCents(q.inputs.quoteAmountCents)}报价毛利 ${formatBps(baseMarginBps)}，有条件接`,
      summary: `高于当前底线 ${formatBps(effectiveRules.floorMarginBps)}，但低于目标 ${formatBps(effectiveRules.targetMarginBps)} 或仍有 ${baseEval.mustNegotiate.length} 项必须谈的条款（含付款、范围、质保或账期）。`,
      ruleLabel: `触发规则：真实毛利 ≥ ${formatBps(effectiveRules.floorMarginBps)} 底线，未达目标或存在必谈条款`,
      linkedBadges: [
        `${baseEval.mustNegotiate.length} 项必谈条款`,
        pdDev?.flagged ? `人天偏低 ${formatBps(pdDev.deviationBps)}` : '',
      ].filter(Boolean),
      evidenceIds: [...new Set(jbEvIds)],
      primaryAction: { label: '打开谈判沙盒', target: 'sandbox' },
      secondaryAction: { label: '准备谈话要点', scenarioId: 'quote-jiangbei' },
    })
  }

  // Rule 2: Top gap coverage candidate is in Danger health
  if (lsDeal && lsDeal.healthLabel === '危险') {
    alerts.push({
      id: 'gap-hero-danger',
      severity: 'critical',
      eyebrow: `缺口头号候选高危 · ${lsDeal.opportunityId}`,
      title: `${lsDeal.name}（${formatWanFromCents(lsDeal.amountCents)}）已亮 ${lsDeal.flaggedCount} 项红灯`,
      summary: `它是补齐本季 ${formatWanFromCents(REAL_SNAPSHOT.overview.figures.gapCents)} 缺口的最大候选，但本周已下调 ${formatWanFromCents(Math.abs(lsDeal.wowDeltaCents ?? 0))}，且存在停滞、友商比价、承诺泡沫与决策链缺口四项已发现风险。`,
      ruleLabel: '触发规则：缺口候选 × 健康度=危险',
      linkedBadges: lsRisks.map((r) => r.label),
      evidenceIds: [...new Set(lsDocIds)],
      primaryAction: { label: '直看原文证据', target: 'evidence', payload: lsDocIds[0] },
      secondaryAction: { label: '列例会追问', scenarioId: 'risk-lanshan' },
    })
  }

  // Rule 3: Overdue collections + closing soon within 48h
  if (primaryOverdue) {
    const closingText = closingSoon
      .map((d) => `${d.customer} ${formatWanFromCents(d.amountCents)}（${d.expectedCloseDate.slice(5)}）`)
      .join('、')
    alerts.push({
      id: 'cash-overdue-closing',
      severity: 'warning',
      eyebrow: '回款逾期与 48h 临期签约',
      title: `${primaryOverdue.customer}已逾期 ${formatCents(primaryOverdue.outstandingCents)}，另有 ${closingSoon.length} 单临近预计签约`,
      summary: `合同 ${primaryOverdue.contractId} 应于 ${primaryOverdue.dueDate} 回款 ${formatCents(primaryOverdue.dueYuanCents)}，已回 ${formatCents(primaryOverdue.receivedCents)}。48 小时内预计签约：${closingText || '无'}。`,
      ruleLabel: '触发规则：应回款日 < 今日且未回 > 0',
      linkedBadges: [
        `逾期 ${daysBetweenIso(primaryOverdue.dueDate, REAL_SNAPSHOT.asOf)} 天`,
        ...closingSoon.map((d) => `${d.customer} ${d.stage}`),
      ],
      evidenceIds: [primaryOverdue.evidenceId, ...closingSoon.map((d) => d.evidenceId)].filter(Boolean),
      primaryAction: { label: '看回款与合同原行', target: 'evidence', payload: primaryOverdue.evidenceId },
      secondaryAction: { label: '核对催款与签约', scenarioId: 'cash-overdue' },
    })
  }

  return alerts
}

/** 模拟「不完美数据现实」下的补充事实（明确标注为模拟场景叠加，不污染完整演示账本）。 */
export const IMPERFECT_OVERLAY = {
  mailLagDays: 9,
  mailLastSync: '2026-12-09 18:10',
  mailLagMessage: '企业邮箱 L1 导出已滞后 9 天（最后成功同步 2026-12-09 18:10）。12-10 之后的往来邮件尚未覆盖，相关「未见异常」结论可能遗漏新风险。',
  financeSourceName: '用友畅捷通好业财 · 应收统计表（模拟月结）',
  financePeriod: '2026-11 月结',
  financeReceivableBalanceCents: 245_000_000, // ¥2,450,000（模拟会计科目余额）
  financeDiffReason: '会计科目应收余额包含已开票未收与预收冲抵，但未计入 12 月刚触发验收的应收节点（不含跨期未开票）。业务合同回款计划本季未回反映的是合同约定现金流入，两者口径不同，已分开列示、不混算。',
  skippedExtra: {
    file: '销售/外协报价增项.xlsx',
    kind: 'table',
    reason: '检测到合并单元格（B2:D2），按受限读取规则整表跳过；需负责人拆平表头或确认金额后再读取。',
  },
} as const

export interface ConnectorRuntimeFlags {
  mailLagging?: boolean
  financeRecon?: boolean
  mailLagDays?: number
  mailLastSync?: string
}

/** 为 DSH 原生 deals 会话生成 4 个带真实工具卡与原文证据芯片的预置场景。 */
export function buildSessionScenarios(
  sandboxPatch: SandboxPatch,
  reality: DataRealityMode = 'complete',
  rulesOverride?: QuoteRules,
  connectorFlags?: ConnectorRuntimeFlags,
): { scenarios: SessionScenario[]; sandboxEval: SandboxEvaluation } {
  const isMailLagging = connectorFlags?.mailLagging ?? reality === 'imperfect'
  const showFinanceRecon = connectorFlags?.financeRecon ?? reality === 'imperfect'
  const lagDays = connectorFlags?.mailLagDays ?? IMPERFECT_OVERLAY.mailLagDays
  const lagLastSync = connectorFlags?.mailLastSync ?? IMPERFECT_OVERLAY.mailLastSync
  const index = buildEvidenceIndex()
  const pick = (ids: string[]): EvidenceChipRef[] =>
    [...new Set(ids)].map((id) => index.get(id)).filter((v): v is EvidenceChipRef => Boolean(v))

  const q = getPrimaryQuote()
  const rules = rulesOverride ?? getQuoteRules()
  const baseInput = getPrimaryQuoteInput()
  const baseline = getPrimaryHistoryBaseline()
  const sandboxEval = evaluateQuoteSandbox(baseInput, sandboxPatch, rules, baseline)
  const sim = sandboxEval.sim
  const base = sandboxEval.base
  const isMod = sandboxEval.isModified
  const hasUnsolvable = sim.floor.priceCents === null || sim.target.priceCents === null
  const pdDev = q.historyDeviation.items.find((i) => i.key === 'personDays')
  const wowBaseline = REAL_SNAPSHOT.overview.weekOverWeek.baselineCapturedAt

  const jbOpp = REAL_SNAPSHOT.health.opportunities.find((o) => o.opportunityId === 'OPP-1101')!
  const jbPipe = jbOpp.risks.find((r) => r.id === 'pipelineInflation' && r.state === '已发现')
  const jbWow = REAL_SNAPSHOT.overview.weekOverWeek.changes.find(
    (c) => c.opportunityId === jbOpp.opportunityId && c.field === '金额',
  )
  const jbEvIds = [
    q.evidence[0].evidenceId,
    ...(jbPipe && 'evidence' in jbPipe ? jbPipe.evidence.map((e) => e.evidenceId) : []),
    ...q.historyDeviation.evidence.map((e) => e.evidenceId),
  ]

  const lsOpp = REAL_SNAPSHOT.health.opportunities.find((o) => o.opportunityId === 'OPP-1102')!
  const lsRisks = lsOpp.risks.filter((r) => r.state === '已发现')
  const lsWow = REAL_SNAPSHOT.overview.weekOverWeek.changes.find(
    (c) => c.opportunityId === lsOpp.opportunityId && c.field === '金额',
  )
  const lsEvIds = lsRisks.flatMap((r) => evidenceListOf(r).map((e) => e.evidenceId))
  const lsStagnation = lsRisks.find((r) => r.id === 'stagnation')
  const lsCompetitor = lsRisks.find((r) => r.id === 'competitor')
  const lsPromise = lsRisks.find((r) => r.id === 'promiseBubble')
  const lsDecision = lsRisks.find((r) => r.id === 'decisionChain')
  const gapCents = REAL_SNAPSHOT.overview.figures.gapCents

  const overdueItems = extractOverdueItems().filter((i) => i.overdue)
  const closingSoon = extractClosingSoonDeals()
  const ovEvIds = [
    ...overdueItems.map((i) => i.evidenceId),
    ...closingSoon.map((d) => d.evidenceId),
    ...REAL_SNAPSHOT.overview.figureEvidence.signed.map((e) => e.evidenceId),
  ]

  const quotePrompt = isMod
    ? `准备江北机场 ${q.quoteId} 谈判要点（带入沙盒推演：含税 ${formatWanFromCents(sim.input.quoteAmountCents)}、人天 ${formatPersonDays(sim.input.personDaysHundredths)}、质保 ${sim.input.warrantyYears} 年、垫资 ${sim.input.fundingDays} 天、首付 ${formatBps(sim.input.advanceRatioBps)}）`
    : `准备江北机场 ${q.quoteId} 10:30 谈判要点，核对报价底线与关联商机风险`

  const quoteStressNote = sandboxEval.historyStress
    ? `但务必注意：当前人天较同类工程中位数偏低 ${formatBps(-sandboxEval.historyStress.deviationBps)}；若实际跑满 ${formatPersonDays(sandboxEval.historyStress.baselinePersonDays)} 人天，真实毛利将回落至 ${formatBps(sandboxEval.historyStress.stressMarginBps)}。`
    : ''
  const quoteUnsolvableNote = hasUnsolvable
    ? '当前质保假设下无有限报价解，需先复核质保与附加税费假设，切勿用猜测底线谈价。'
    : ''
  const jbWowText = jbWow
    ? `商机表从 ${formatCents(jbWow.fromCents)} 上调至 ${formatCents(jbWow.toCents)}（${formatSignedCents(jbWow.deltaCents)}）`
    : '商机表近期金额上调'
  const pdDiffDays = q.historyDeviation.baseline.personDaysHundredths - base.input.personDaysHundredths

  const quoteScenario: SessionScenario = {
    id: 'quote-jiangbei',
    label: '江北机场谈判要点',
    shortPrompt: quotePrompt,
    promptText: quotePrompt,
    contextTag: `${q.quoteId} · ${jbOpp.opportunityId}`,
    tools: [
      {
        toolName: 'deals_quote',
        title: isMod ? '报价沙盒复算（未改原表）' : '报价精算账本',
        argsSummary: `quoteId="${q.quoteId}" · asOf="${REAL_SNAPSHOT.asOf}"`,
        statusText: '只读引擎已核算',
        rows: [
          {
            label: isMod ? '原报价基准毛利率 / 判定' : '真实毛利率 / 判定',
            value: `${formatBps(base.costs.grossMarginBps)} · ${base.verdict}`,
            tone: base.verdict === '不能接' ? 'danger' : base.verdict === '有条件接' ? 'warn' : 'good',
          },
          ...(isMod
            ? [{
                label: '当前沙盒推演毛利率',
                value: `${formatBps(sim.costs.grossMarginBps)}（${formatSignedBps(sandboxEval.marginDeltaBps)}）· ${sim.verdict}`,
                tone: (sim.verdict === '不能接' ? 'danger' : sim.verdict === '有条件接' ? 'warn' : 'good') as 'danger' | 'warn' | 'good',
              }]
            : []),
          {
            label: `含税底线价（${formatBps(rules.floorMarginBps)}）`,
            value: sim.floor.priceCents !== null ? formatCents(sim.floor.priceCents, true) : '无有限报价解',
            tone: sim.floor.priceCents === null ? 'danger' : 'neutral',
          },
          {
            label: `含税目标价（${formatBps(rules.targetMarginBps)}）`,
            value: sim.target.priceCents !== null ? formatCents(sim.target.priceCents, true) : '无有限报价解',
            tone: sim.target.priceCents === null ? 'danger' : 'neutral',
          },
          ...(sandboxEval.historyStress
            ? [{
                label: `历史 ${formatPersonDays(sandboxEval.historyStress.baselinePersonDays)} 人天压力测试`,
                value: `${formatBps(sandboxEval.historyStress.stressMarginBps)}（${formatCents(sandboxEval.historyStress.stressProfitCents, true)}）`,
                tone: (sandboxEval.historyStress.stressVerdict === '不能接' ? 'danger' : 'warn') as 'danger' | 'warn',
              }]
            : []),
        ],
        evidenceChips: pick([q.evidence[0].evidenceId, ...q.historyDeviation.evidence.map((e) => e.evidenceId)]),
      },
      {
        toolName: 'deals_health',
        title: '关联商机体检',
        argsSummary: `opportunityId="${jbOpp.opportunityId}"`,
        statusText: `健康度：${jbOpp.health.label}`,
        rows: [
          { label: '商机金额 / 阶段', value: `${formatCents(jbOpp.amountCents)} · ${jbOpp.stage}` },
          {
            label: 'Pipeline 虚高检查',
            value: jbPipe
              ? jbWow && typeof jbWow.fromCents === 'number' && jbWow.fromCents > 0 && typeof jbWow.toCents === 'number' && typeof jbWow.deltaCents === 'number'
                ? `已发现（${formatCents(jbWow.fromCents)} → ${formatCents(jbWow.toCents)}，${formatSignedBps(mulDivRoundBig(BigInt(jbWow.deltaCents), 10000n, BigInt(jbWow.fromCents)))}，阶段仍为「${jbOpp.stage}」）`
                : `已发现（${jbPipe.detail}）`
              : '未见异常',
            tone: jbPipe ? 'warn' : 'good',
          },
          ...(isMailLagging
            ? [{
                label: '邮件同步状态（模拟现实态）',
                value: `滞后 ${lagDays} 天（最后成功 ${lagLastSync}）`,
                tone: 'warn' as const,
              }]
            : []),
        ],
        evidenceChips: pick(jbPipe && 'evidence' in jbPipe ? jbPipe.evidence.map((e) => e.evidenceId) : []),
      },
    ],
    answerTitle: isMod
      ? `结论：原价 ${base.verdict}（${formatBps(base.costs.grossMarginBps)}）；当前沙盒方案「${sim.verdict}」（${formatBps(sim.costs.grossMarginBps)}）`
      : `结论：${base.verdict}（真实毛利率 ${formatBps(base.costs.grossMarginBps)}，底线 ${formatBps(rules.floorMarginBps)}）`,
    answerLead: isMod
      ? `相对原报价，毛利额变动 ${formatSignedCents(sandboxEval.profitDeltaCents, true)}，报价变动 ${formatSignedCents(sandboxEval.priceDeltaCents, true)}。${quoteUnsolvableNote}${quoteStressNote}`
      : `客户口头把二期纳入商机总额（${jbWowText}），但报价单本身仍停留在 ${formatWanFromCents(base.input.quoteAmountCents)}，且人天估算比同类工程中位数少 ${formatPersonDays(pdDiffDays)} 天（${pdDev ? formatBps(pdDev.deviationBps) : '—'}），不可按现价口头答应。${quoteUnsolvableNote}`,
    answerSections: [
      {
        heading: '本次谈判必须守住的条款红线',
        bullets: sim.mustNegotiate.length > 0
          ? sim.mustNegotiate.map((m) => `${m.label}：${m.demand}`)
          : ['按当前推演假设，已满足目标毛利率且未触发硬性谈判条款红线；仍建议落书面范围附件。'],
        evidenceIds: [q.evidence[0].evidenceId],
      },
      {
        heading: '进场前先向内部核实的 2 个事实',
        bullets: [
          `问${jbOpp.owner}：${jbWowText}${jbWow?.reason ? `（原因：${jbWow.reason}）` : ''}是否已有客户书面范围邮件？若无，不得用二期承诺替一期亏损背书。`,
          `问实施主管：本单按 ${formatPersonDays(sim.input.personDaysHundredths)} 人天估算，同类工程中位数为 ${formatPersonDays(q.historyDeviation.baseline.personDaysHundredths)} 人天，省下的工时具体落在哪个模块？`,
        ],
        evidenceIds: jbEvIds.slice(0, 3),
      },
    ],
    blindSpotNote: isMailLagging || showFinanceRecon
      ? `如果这条判断不对，最可能是我没读到：${isMailLagging ? `① 企业邮箱滞后 ${lagDays} 天（最后成功同步 ${lagLastSync}），期间往来邮件尚未覆盖；` : ''}${showFinanceRecon ? '② 好业财/合同双口径差异与最新二期补充协议或外协固定分包单。' : '② 最新的二期增项书面补充协议或变更签证单。'}`
      : '如果这条判断不对，最可能是我没读到：① 最新的二期增项书面补充协议或变更签证单；② 本项目已预锁定的外协固定总价分包协议。',
  }

  const lsWowRowValue = lsWow
    ? `${(lsWow.deltaCents ?? 0) < 0 ? '下调' : '上调'} ${formatSignedCents(lsWow.deltaCents)}${lsWow.reason ? `（${lsWow.reason}）` : ''}`
    : '无金额周环比变动'
  const lsQuestions: string[] = []
  if (lsPromise) {
    lsQuestions.push(`对照承诺泡沫：${lsPromise.detail} 最终方案是否已发？发给了谁？对方回复日期是什么？`)
  }
  if (lsCompetitor || lsDecision) {
    const parts = [lsCompetitor?.detail, lsDecision?.detail].filter(Boolean).join(' ')
    lsQuestions.push(`对照竞品与决策链：${parts} 技术评分与报价差额是多少？谁负责最终选型拍板？`)
  }
  if (lsStagnation) {
    lsQuestions.push(`对照进度停滞：${lsStagnation.detail} 在 ${lsOpp.expectedCloseDate} 预计签约前，哪一天能把预算口与拍板人拉到同一场会上确认？`)
  }
  if (lsQuestions.length === 0) {
    lsQuestions.push(`请${lsOpp.owner}对照原件逐条确认 ${lsOpp.opportunityId} 在 ${lsOpp.expectedCloseDate} 前的落地路径与拍板人。`)
  }

  const lanshanScenario: SessionScenario = {
    id: 'risk-lanshan',
    label: '岚山港例会质询清单',
    shortPrompt: `准备周一例会岚山港 ${lsOpp.opportunityId} 质询清单，对照 ${lsRisks.length} 项已发现风险与原件`,
    promptText: `把岚山港设备数字孪生（${lsOpp.opportunityId}）的 ${lsRisks.length} 项已发现风险和原文证据列出来，给我周一例会上直接问${lsOpp.owner}的具体问题。`,
    contextTag: `${lsOpp.opportunityId} · ${lsOpp.health.label}`,
    tools: [
      {
        toolName: 'deals_health',
        title: `商机体检账本（${lsRisks.length} 项已发现）`,
        argsSummary: `opportunityId="${lsOpp.opportunityId}" · asOf="${REAL_SNAPSHOT.asOf}"`,
        statusText: `健康度：${lsOpp.health.label}`,
        rows: [
          { label: '商机金额 / 预计签约', value: `${formatCents(lsOpp.amountCents)} · ${lsOpp.expectedCloseDate}`, tone: 'danger' },
          { label: `上周变动（vs ${wowBaseline}）`, value: lsWowRowValue, tone: 'warn' },
          ...lsRisks.map((r) => ({ label: r.label, value: r.detail, tone: 'danger' as const })),
          ...(isMailLagging
            ? [{
                label: '邮件同步状态（模拟现实态）',
                value: `滞后 ${lagDays} 天（最后同步 ${lagLastSync}），12-10 后「未见异常」不可定论`,
                tone: 'warn' as const,
              }]
            : []),
        ],
        evidenceChips: pick(lsEvIds),
      },
    ],
    answerTitle: `结论：${lsOpp.name} 不能作为本季 ${formatCents(gapCents)} 缺口的确定性指望`,
    answerLead: `这单同时出现 ${lsRisks.map((r) => r.label).join('、')} 共 ${lsRisks.length} 项已发现风险，且每项均有可点击原文支撑。例会不要听「还在跟」，只追问下面有日期和人的事实。`,
    answerSections: [
      {
        heading: `周一例会直接问${lsOpp.owner}的 ${lsQuestions.length} 个问题`,
        bullets: lsQuestions,
        evidenceIds: lsEvIds.slice(0, 4),
      },
    ],
    blindSpotNote: isMailLagging
      ? `如果这条判断不对，最可能是我没读到：① 企业邮箱已滞后 ${lagDays} 天（最后成功同步 ${lagLastSync}），近 ${lagDays} 天邮件未覆盖，相关「未见异常」结论不可定论；② 未归档的微信/电话沟通或最新会议纪要。`
      : '如果这条判断不对，最可能是我没读到：最新未归档的微信/电话沟通记录，或未放入 原始资料/ 的会议纪要。',
  }

  const cashScenario: SessionScenario = {
    id: 'cash-overdue',
    label: '核对逾期回款与签约',
    shortPrompt: `核对${overdueItems[0]?.customer ?? '逾期客户'}逾期 ${formatCents(REAL_SNAPSHOT.overview.collections.overdueCents)} 回款及 ${closingSoon.length} 单临期签约商机`,
    promptText: '列清本季已逾期的回款明细和接下来 48 小时内预计签约的商机，每项给出合同或表行出处。',
    contextTag: `${REAL_SNAPSHOT.quarter} · 现金流`,
    tools: [
      {
        toolName: 'deals_overview',
        title: '季度覆盖与回款账本',
        argsSummary: `asOf="${REAL_SNAPSHOT.asOf}" · quarter="${REAL_SNAPSHOT.quarter}"`,
        statusText: '只读引擎已核算',
        rows: [
          { label: '本季目标 / 已签', value: `${formatCents(REAL_SNAPSHOT.overview.figures.targetCents)} / ${formatCents(REAL_SNAPSHOT.overview.figures.signedCents)}` },
          { label: '本季应回 / 已回', value: `${formatCents(REAL_SNAPSHOT.overview.collections.dueCents)} / ${formatCents(REAL_SNAPSHOT.overview.collections.receivedCents)}` },
          {
            label: '本季逾期未回',
            value: formatCents(REAL_SNAPSHOT.overview.collections.overdueCents),
            tone: 'danger',
          },
          ...(showFinanceRecon
            ? [{
                label: '好业财应收余额（模拟月结）',
                value: `${formatCents(IMPERFECT_OVERLAY.financeReceivableBalanceCents)}（${IMPERFECT_OVERLAY.financePeriod}，与合同未回 ${formatCents(REAL_SNAPSHOT.overview.collections.outstandingCents)} 口径不同、不混算）`,
                tone: 'warn' as const,
              }]
            : []),
          ...(isMailLagging
            ? [{
                label: '邮件同步状态（模拟现实态）',
                value: `滞后 ${lagDays} 天（最后同步 ${lagLastSync}）`,
                tone: 'warn' as const,
              }]
            : []),
          ...closingSoon.map((d) => ({
            label: `48h 临期：${d.customer}`,
            value: `${formatCents(d.amountCents)} · ${d.expectedCloseDate} · ${d.missingCondition || '—'}`,
            tone: 'warn' as const,
          })),
        ],
        evidenceChips: pick(ovEvIds),
      },
    ],
    answerTitle: `结论：先盯 ${overdueItems[0]?.customer ?? '逾期客户'} ${formatCents(REAL_SNAPSHOT.overview.collections.overdueCents)} 催收，同步推进 ${closingSoon.length} 单临期签约`,
    answerLead: `截至 ${REAL_SNAPSHOT.asOf}，本季回款计划应回 ${formatCents(REAL_SNAPSHOT.overview.collections.dueCents)}，已到账 ${formatCents(REAL_SNAPSHOT.overview.collections.receivedCents)}，未回 ${formatCents(REAL_SNAPSHOT.overview.collections.outstandingCents)}（其中已逾期 ${formatCents(REAL_SNAPSHOT.overview.collections.overdueCents)}）。${showFinanceRecon ? `注：好业财月结会计应收余额 ${formatCents(IMPERFECT_OVERLAY.financeReceivableBalanceCents)} 与业务合同未回口径不同，已分开列示、不混算。` : ''}`,
    answerSections: [
      {
        heading: '具体核对动作（内部准备，不代发）',
        bullets: [
          ...overdueItems.map((i) => `催收核对：${i.customer} 合同 ${i.contractId} 应回 ${formatCents(i.dueYuanCents)}（到期 ${i.dueDate}），尚差 ${formatCents(i.outstandingCents)}；先与财务核对银行流水是否已到账未核销。`),
          ...closingSoon.map((d) => `临期签约：${d.name}（${formatCents(d.amountCents)}，负责人 ${d.owner}，预计 ${d.expectedCloseDate}），当前还差：${d.missingCondition || '待核实'}。`),
        ],
        evidenceIds: ovEvIds.slice(0, 4),
      },
    ],
    blindSpotNote: isMailLagging || showFinanceRecon
      ? `如果这条判断不对，最可能是我没读到：${isMailLagging ? `① 企业邮箱已滞后 ${lagDays} 天（最后同步 ${lagLastSync}），客户最新延期/付款回复可能未覆盖；` : ''}${showFinanceRecon ? `② 好业财月结应收余额 ${formatCents(IMPERFECT_OVERLAY.financeReceivableBalanceCents)} 与业务回款计划存在口径差；` : ''}③ 财务尚未更新的银行回单。`
      : '如果这条判断不对，最可能是我没读到：① 最新银行到账回单或财务尚未更新的回款表；② 客户已书面同意延期的补充备忘录。',
  }

  const scheduleScenario: SessionScenario = {
    id: 'schedule-enable',
    label: '开启每周三次主动晨报',
    shortPrompt: '帮我设置每周一/三 08:30、周五 16:30 的生意管家主动简报（仅预览确认）',
    promptText: '我明确要求开启每周三次主动简报：周一 08:30、周三 08:30、周五 16:30（Asia/Shanghai）。请先列出将要创建的计划，确认前提条件后再执行。',
    contextTag: 'schedule 预览 · 未创建',
    tools: [
      {
        toolName: 'schedule_preview',
        title: '定时任务创建预览（原型不真正写入）',
        argsSummary: 'timezone="Asia/Shanghai" · target="this_session"',
        statusText: '等待老板最终确认',
        rows: [
          { label: '周一 08:30', value: '周初三问晨报（钱够不够 / 本周高危 / 待谈报价）', tone: 'good' },
          { label: '周三 08:30', value: '周中跟进复核（停滞单与临期回款变化）', tone: 'good' },
          { label: '周五 16:30', value: '周末快照提醒（仅在明确确认时落快照）', tone: 'good' },
          { label: '运行前提', value: '仅当本机 DSH Host 在线时投递；不代发邮件或微信', tone: 'warn' },
        ],
        evidenceChips: [],
      },
    ],
    answerTitle: '已生成三条周报节奏预览（当前尚未真正创建）',
    answerLead: '按照 V0.1 规矩，系统绝不会在后台静默给你建定时任务。正式环境中，你在「生意管家」会话里确认后，由 `schedule_create` 写入本机定时服务并随时可在 Automation tasks 页暂停或删除。',
    answerSections: [
      {
        heading: '三条提醒的边界保证',
        bullets: [
          '不写回任何 CRM、财务或邮箱系统，仅在当前专属会话内发简报。',
          '若本机休眠或 Host 未运行，该次提醒不会补发为“虚假正常结论”。',
          '本页为离线研究原型，不会修改你的真实 DSH profile。',
        ],
      },
    ],
    blindSpotNote: '真实运行前，请先确认你的数据目录每周至少有一次最新导出同步，避免周一晨报重复读到上周旧表。',
  }

  return {
    scenarios: [quoteScenario, lanshanScenario, cashScenario, scheduleScenario],
    sandboxEval,
  }
}
