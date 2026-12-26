/**
 * Single owner for the V8 deal-centric owner desk projection (`snapshot.dealBoard`).
 *
 * Pure deterministic BigInt / integer-cent / basis-point engine module:
 * - Zero `node:fs` direct calls (delegates to `loadContext` / `loadL1Sources` / `createEvidenceChecker`).
 * - Zero explicit `any`.
 * - Zero nullable money coercion (`missing !== 0`).
 * - Never truncates contracts or receivables to a single quarter.
 */
import { loadContext, loadHybridIntakeConfig } from './data.ts'
import { daysBetween, isInQuarter, normalizeAsOf, parseIsoDate, parseQuarter, quarterOfDate } from './dates.ts'
import type { DealArchetypeId } from './deal-economics-core.ts'
import { createEvidenceChecker, documentEvidence, tableEvidence } from './evidence.ts'
import { loadL1Sources } from './l1.ts'
import { parseMoneyToCents } from './money.ts'
import { parseHistoryRecord } from './quote.ts'
import { dedupeById, parseOpportunityRecord } from './records.ts'

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function toSafeNumber(value: bigint): number | null {
  if (value > MAX_SAFE_BIG || value < MIN_SAFE_BIG) return null
  return Number(value)
}

export type DealBoardStage = 'exploring' | 'negotiating' | 'active' | 'past'
export type DealBoardTone = 'danger' | 'warn' | 'ok' | 'neutral'
export type DealBoardDisambiguationTag = 'add-on' | 'signed-prior' | null

export interface DealBoardEvidenceItem {
  readonly kind: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
  readonly format?: string
  readonly sheet?: string
  readonly row?: number
  readonly columns?: readonly string[]
  readonly reason?: string
  readonly origin?: string
  readonly sourceType?: string
  readonly evidenceId?: string
}

export interface DealBoardUnknown {
  readonly item: string
  readonly reason: string
  readonly needed: string
}

export interface DealBoardPaymentMilestone {
  readonly contractId: string
  readonly dueDate: string
  readonly dueCents: number
  readonly receivedCents: number
  readonly outstandingCents: number
  readonly overdueDays: number
}

export interface DealBoardCashTimelineItem {
  readonly id: string
  readonly kind: 'overdue' | 'upcoming' | 'unscheduled'
  readonly contractId: string | null
  readonly contractIds: readonly string[]
  readonly customer: string | null
  readonly dueDate: string | null
  readonly amountCents: number
  readonly overdueDays: number
}

export interface DealBoardReconciliationItem {
  readonly period: string
  readonly sourceSystem: string
  readonly accountingArCents: number | null
  readonly note: string
}

export interface DealBoardCashSummary {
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
  readonly negotiatingCount: number | null
  readonly exploringCount: number | null
  readonly activeCount: number | null
  readonly pastCount: number | null
  readonly reconciliation: {
    readonly available: boolean
    readonly items: readonly DealBoardReconciliationItem[]
  }
}

export interface DealBoardUrgentFocus {
  readonly dealId: string
  readonly kind: 'overdue' | 'quote-breach' | 'risk-danger' | 'unscheduled'
  readonly label: string
  readonly amountCents: number | null
  readonly days: number | null
  readonly tone: DealBoardTone
}

export interface DealBoardCalmLead {
  readonly runningCount: number
  readonly urgentFocus: readonly DealBoardUrgentFocus[]
  readonly quietCount: number
}

export interface DealBoardQuoteSummary {
  readonly quoteId: string
  readonly verdict: string
  readonly verdictReason: string
  readonly trueMarginBps: number | null
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly floorPriceCents: number | null
  readonly targetPriceCents: number | null
  readonly advanceRatioBps: number | null
  readonly fundingDays: number | null
  readonly warrantyYears: number | null
  readonly stressMarginBps: number | null
  readonly stressVerdict: string | null
  readonly mustNegotiateCount: number
}

export interface DealBoardRiskItem {
  readonly id: string
  readonly label: string
  readonly state: string
  readonly confidence: string
  readonly detail: string
}

export interface DealBoardQualificationItem {
  readonly id: 'dm' | 'budget' | 'blocker' | 'cap'
  readonly checked: boolean
  readonly valueText: string
}

export interface DealBoardPastMeta {
  readonly pastKind: 'closed' | 'lost'
  readonly projectType: string
  readonly personDaysHundredths: number | null
  readonly dayRateCents: number | null
  readonly durationDays: number | null
  readonly actualMarginBps: number | null
  readonly closedDate: string | null
  readonly actualCollectionDays: number | null
}

export interface DealBoardItem {
  readonly id: string
  readonly name: string
  readonly displayName: string
  readonly disambiguationTag: DealBoardDisambiguationTag
  readonly customer: string
  readonly owner: string
  readonly stage: DealBoardStage
  readonly stageText: string
  readonly amountCents: number | null
  readonly quoteId: string | null
  readonly quoteAmountCents: number | null
  readonly expectedDate: string | null
  readonly signedDate: string | null
  readonly decisionMakerSeen: string
  readonly budgetSeen: string
  readonly missingCondition: string
  readonly tone: DealBoardTone
  readonly archetypeId: DealArchetypeId
  readonly hasV2Workflow: boolean
  readonly primaryWorkflowId: string | null
  readonly healthLabel: string | null
  readonly flaggedRiskCount: number
  readonly unknownRiskCount: number
  readonly risks: readonly DealBoardRiskItem[]
  readonly quoteSummary: DealBoardQuoteSummary | null
  readonly payments: readonly DealBoardPaymentMilestone[]
  readonly receivedCents: number | null
  readonly scheduledOutstandingCents: number | null
  readonly overdueCents: number | null
  readonly maxOverdueDays: number
  readonly unscheduledCents: number | null
  readonly qualification: readonly DealBoardQualificationItem[]
  readonly pastMeta: DealBoardPastMeta | null
  readonly evidences: readonly DealBoardEvidenceItem[]
}

export interface DealBoardTableAvailability {
  readonly targets: boolean
  readonly opportunities: boolean
  readonly contracts: boolean
  readonly receivables: boolean
  readonly quotes: boolean
  readonly history: boolean
}

export interface DealBoardProjection {
  readonly asOf: string
  readonly quarter: string
  readonly deals: readonly DealBoardItem[]
  readonly cashSummary: DealBoardCashSummary
  readonly cashTimeline: readonly DealBoardCashTimelineItem[]
  readonly calmLead: DealBoardCalmLead
  readonly tableAvailability: DealBoardTableAvailability
  readonly l1ContractSourcesRead: number
  readonly unknowns: readonly DealBoardUnknown[]
}

interface TableRowLike {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
}

interface TableLike {
  readonly name?: string
  readonly file: string
  readonly status: string
  readonly reason?: string
  readonly rows: readonly TableRowLike[]
  readonly headers?: readonly string[]
  readonly format?: string
  readonly sheet?: string
  readonly columnLetters?: readonly string[]
  readonly mappingApplied?: boolean
  readonly mappingColumns?: Record<string, string | null>
}

interface SnapshotOverviewLike {
  readonly figures?: {
    readonly gapCents?: number | null
  }
  readonly gapCoverage?: {
    readonly deals?: readonly {
      readonly opportunityId?: string
      readonly evidence?: readonly DealBoardEvidenceItem[]
    }[]
  }
  readonly collections?: {
    readonly reconciliation?: {
      readonly available?: boolean
      readonly items?: readonly {
        readonly period?: string
        readonly sourceSystem?: string
        readonly accountingArCents?: number | null
        readonly note?: string
      }[]
    }
  }
}

interface SnapshotHealthRiskLike {
  readonly id?: string
  readonly label?: string
  readonly state?: string
  readonly confidence?: string
  readonly detail?: string
  readonly evidence?: readonly DealBoardEvidenceItem[]
}

interface SnapshotHealthOppLike {
  readonly opportunityId?: string
  readonly name?: string
  readonly health?: {
    readonly label?: string
    readonly flaggedCount?: number
    readonly unknownCount?: number
  }
  readonly risks?: readonly SnapshotHealthRiskLike[]
  readonly evidence?: readonly DealBoardEvidenceItem[]
}

interface SnapshotHealthLike {
  readonly opportunities?: readonly SnapshotHealthOppLike[]
}

interface SnapshotQuoteLike {
  readonly quoteId?: string
  readonly opportunityId?: string | null
  readonly project?: string
  readonly customer?: string
  readonly projectType?: string
  readonly quoteDate?: string | null
  readonly verdict?: string
  readonly verdictReason?: string
  readonly trueMarginBps?: number | null
  readonly floorMarginBps?: number
  readonly targetMarginBps?: number
  readonly floorPriceCents?: number | null
  readonly targetPriceCents?: number | null
  readonly inputs?: {
    readonly quoteAmountCents?: number
    readonly advanceRatioBps?: number
    readonly fundingDays?: number
    readonly warrantyYears?: number
  }
  readonly mustNegotiate?: readonly unknown[]
  readonly historyDeviation?: {
    readonly available?: boolean
    readonly evidence?: readonly DealBoardEvidenceItem[]
  }
  readonly evidence?: readonly DealBoardEvidenceItem[]
}

interface SnapshotQuotesLike {
  readonly quotesTableRead?: boolean
  readonly quotes?: readonly SnapshotQuoteLike[]
}

interface SnapshotArchetypeBpLike {
  readonly id?: string
  readonly attachedWorkflowIds?: readonly string[]
}

interface SnapshotWorkflowLike {
  readonly id?: string
  readonly schemaVersion?: string
  readonly applicableArchetypes?: readonly string[]
}

interface SnapshotArchetypesLike {
  readonly blueprints?: readonly SnapshotArchetypeBpLike[]
  readonly workflows?: readonly SnapshotWorkflowLike[]
}

interface SnapshotRulesLike {
  readonly stageProbabilitiesBps?: Record<string, number>
  readonly quote?: {
    readonly floorMarginBps?: number
    readonly targetMarginBps?: number
  }
}

export interface BuildDealBoardParams {
  readonly asOf?: string
  readonly quarter?: string
  readonly overview?: SnapshotOverviewLike
  readonly health?: SnapshotHealthLike
  readonly quotes?: SnapshotQuotesLike
  readonly crossBrief?: {
    readonly quoteOpportunityLinks?: Record<string, string | null>
  }
  readonly effectiveRules?: SnapshotRulesLike
  readonly archetypes?: SnapshotArchetypesLike
}

function unknown(item: string, reason: string, needed = ''): DealBoardUnknown {
  return { item, reason, needed }
}

function inferArchetypeId(name: string, projectType: string): DealArchetypeId {
  const text = `${projectType} ${name}`.toLowerCase()
  if (/(saas|订阅|续费|年费|subscription|mrr|arr)/.test(text)) return 'recurring-saas'
  if (/(oem|代工|模具|批量制造|产线|moq|tooling|mfg)/.test(text)) return 'milestone-mfg'
  if (/(贸易|epc|总包|采购转售|设备供货|trade)/.test(text)) return 'trade-epc'
  if (/(驻场|人天外包|工时|t&m|time.?and.?material)/.test(text)) return 'time-material'
  if (/(复合|混合|拆包|composite)/.test(text)) return 'composite'
  return 'fixed-delivery'
}

function dedupeEvidences(items: readonly DealBoardEvidenceItem[]): DealBoardEvidenceItem[] {
  const out: DealBoardEvidenceItem[] = []
  const seen = new Set<string>()
  for (const item of items) {
    const key = `${item.kind}\0${item.file}\0${item.locator}\0${item.excerpt}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function safeEvidenceList(value: readonly DealBoardEvidenceItem[] | undefined): DealBoardEvidenceItem[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item.file === 'string' && typeof item.excerpt === 'string') : []
}

function isStageLost(stage: string, probBps: number): boolean {
  return /丢单|已放弃|取消|流标|关闭/.test(stage) || probBps === 0
}

function isStageWon(stage: string, probBps: number): boolean {
  return /已赢单|已签约|已成交/.test(stage) || probBps >= 10_000
}

export async function buildDealBoard(rootDir: string, params: BuildDealBoardParams = {}): Promise<DealBoardProjection> {
  const asOf = normalizeAsOf(params.asOf)
  const quarterInfo = parseQuarter(params.quarter ?? quarterOfDate(asOf).label)
  const [context, hybrid] = await Promise.all([
    loadContext(rootDir, ['targets', 'opportunities', 'contracts', 'receivables', 'history']),
    loadHybridIntakeConfig(rootDir),
  ])

  const tables = context.tables as Record<string, TableLike>
  const targetsTable = tables.targets
  const oppTable = tables.opportunities
  const contractsTable = tables.contracts
  const receivablesTable = tables.receivables
  const historyTable = tables.history
  const unknowns: DealBoardUnknown[] = []

  const l1 = await loadL1Sources(rootDir, {
    opportunities: oppTable,
    contracts: contractsTable,
    ...(hybrid.aliases.length > 0 ? { aliases: hybrid.aliases } : {}),
    ...(hybrid.l1Caps !== null ? { caps: { asOf, ...hybrid.l1Caps } } : {}),
  })

  const checker = createEvidenceChecker(rootDir)
  const contractEvById = new Map<string, DealBoardEvidenceItem[]>()
  for (const doc of l1.contractDocuments ?? []) {
    const check = await checker.check({ file: doc.file, excerpt: doc.excerpt })
    const list = contractEvById.get(doc.contractId) ?? []
    list.push({
      ...documentEvidence({
        file: doc.file,
        locator: doc.locator,
        excerpt: doc.excerpt,
        verified: check.verified,
        ...(check.reason === undefined ? {} : { reason: check.reason }),
      }),
      origin: 'l1',
      sourceType: doc.sourceType,
    })
    contractEvById.set(doc.contractId, list)
  }

  const v2WfById = new Map<string, SnapshotWorkflowLike>()
  for (const wf of params.archetypes?.workflows ?? []) {
    if (typeof wf?.id === 'string' && wf.schemaVersion === '2.0.0') {
      v2WfById.set(wf.id, wf)
    }
  }
  const bpHasV2 = new Map<string, boolean>()
  const bpPrimaryWfId = new Map<string, string>()
  for (const bp of params.archetypes?.blueprints ?? []) {
    if (typeof bp.id !== 'string') continue
    const attachedMatch = (bp.attachedWorkflowIds ?? []).find((id) => v2WfById.has(id))
    const applicableMatch = attachedMatch
      ?? [...v2WfById.values()].find((wf) => Array.isArray(wf.applicableArchetypes) && wf.applicableArchetypes.includes(bp.id!))?.id
    if (applicableMatch) {
      bpHasV2.set(bp.id, true)
      bpPrimaryWfId.set(bp.id, applicableMatch)
    } else {
      bpHasV2.set(bp.id, false)
    }
  }

  const rules = (params.effectiveRules ?? context.rules) as SnapshotRulesLike
  const rulesForOpp = context.rules
  const healthById = new Map<string, SnapshotHealthOppLike>()
  for (const item of params.health?.opportunities ?? []) {
    if (typeof item.opportunityId === 'string' && item.opportunityId !== '') {
      healthById.set(item.opportunityId, item)
    }
  }
  const gapEvByOppId = new Map<string, readonly DealBoardEvidenceItem[]>()
  for (const deal of params.overview?.gapCoverage?.deals ?? []) {
    if (typeof deal.opportunityId === 'string' && deal.opportunityId !== '') {
      gapEvByOppId.set(deal.opportunityId, safeEvidenceList(deal.evidence))
    }
  }

  const quoteList = Array.isArray(params.quotes?.quotes) ? params.quotes.quotes : []
  const quoteById = new Map<string, SnapshotQuoteLike>()
  for (const q of quoteList) {
    if (typeof q.quoteId === 'string' && q.quoteId !== '') quoteById.set(q.quoteId, q)
  }
  const quoteLinks = params.crossBrief?.quoteOpportunityLinks ?? {}
  const quotesByOppId = new Map<string, SnapshotQuoteLike[]>()
  const linkedQuoteIds = new Set<string>()
  for (const [qId, oppId] of Object.entries(quoteLinks)) {
    if (!oppId) continue
    const q = quoteById.get(qId)
    if (!q) continue
    const bucket = quotesByOppId.get(oppId) ?? []
    bucket.push(q)
    quotesByOppId.set(oppId, bucket)
  }

  // Parse all valid contracts (across ALL quarters)
  interface ParsedContract {
    readonly id: string
    readonly oppId: string
    readonly customer: string
    readonly name: string
    readonly signedDate: string
    readonly signedMs: number
    readonly amountCents: number | null
    readonly amountBig: bigint | null
    readonly record: TableRowLike
  }
  const parsedContracts: ParsedContract[] = []
  const contractIdsSeen = new Set<string>()
  const contractNames = new Set<string>()
  const contractOppIds = new Set<string>()
  if (contractsTable.status === 'read') {
    for (const row of contractsTable.rows) {
      const id = String(row.fields.id ?? '').trim()
      if (id === '' || contractIdsSeen.has(id)) continue
      const signedDate = String(row.fields.signedDate ?? '').trim()
      const signedMs = parseIsoDate(signedDate)
      const parsedAmount = parseMoneyToCents(row.fields.amount)
      if (signedMs === null || !parsedAmount.ok || parsedAmount.value === undefined) {
        unknowns.push(unknown(`合同 ${id}`, '签约日或合同金额无法解析，未纳入全盘合同', '核对合同表'))
        if (signedMs !== null && !parsedAmount.ok) {
          contractIdsSeen.add(id)
          const name = String(row.fields.name || row.fields.customer || id).trim()
          const customer = String(row.fields.customer || '').trim()
          const oppId = String(row.fields.oppId ?? '').trim()
          parsedContracts.push({ id, oppId, customer, name, signedDate, signedMs, amountCents: null, amountBig: null, record: row })
          if (name !== '') contractNames.add(name)
          if (oppId !== '') contractOppIds.add(oppId)
        }
        continue
      }
      contractIdsSeen.add(id)
      const name = String(row.fields.name || row.fields.customer || id).trim()
      const customer = String(row.fields.customer || '').trim()
      const oppId = String(row.fields.oppId ?? '').trim()
      const amountBig = typeof parsedAmount.value === 'bigint'
        ? parsedAmount.value
        : BigInt(parsedAmount.value)
      const amountCents = toSafeNumber(amountBig)
      if (amountCents === null) {
        unknowns.push(unknown(`合同 ${id}`, '合同金额超出安全整数范围，合计不可用', '核对合同金额'))
      }
      parsedContracts.push({ id, oppId, customer, name, signedDate, signedMs, amountCents, amountBig, record: row })
      if (name !== '') contractNames.add(name)
      if (oppId !== '') contractOppIds.add(oppId)
    }
  }

  // Parse all valid receivables (across ALL quarters)
  const paymentsByContract = new Map<string, { milestone: DealBoardPaymentMilestone; dueBig: bigint; recBig: bigint; outBig: bigint; ev: DealBoardEvidenceItem }[]>()
  if (receivablesTable.status === 'read') {
    for (const row of receivablesTable.rows) {
      const cid = String(row.fields.contractId ?? '').trim()
      const dueDate = String(row.fields.dueDate ?? '').trim()
      const dueMs = parseIsoDate(dueDate)
      const dueRes = parseMoneyToCents(row.fields.dueAmount)
      const recRes = parseMoneyToCents(row.fields.receivedAmount)
      if (dueMs === null || !dueRes.ok || !recRes.ok || dueRes.value === undefined || recRes.value === undefined) {
        unknowns.push(unknown(`回款排期第 ${row.rowNumber} 行`, '应回款日或金额无法解析，已跳过', '核对回款计划'))
        continue
      }
      const dueBig = typeof dueRes.value === 'bigint' ? dueRes.value : BigInt(dueRes.value)
      const recBig = typeof recRes.value === 'bigint' ? recRes.value : BigInt(recRes.value)
      const diffBig = dueBig - recBig
      const outBig = diffBig > 0n ? diffBig : 0n
      const dueCents = toSafeNumber(dueBig)
      const receivedCents = toSafeNumber(recBig)
      const outstandingCents = toSafeNumber(outBig)
      if (dueCents === null || receivedCents === null || outstandingCents === null) {
        unknowns.push(unknown(`回款排期第 ${row.rowNumber} 行`, '金额超出安全整数范围，已跳过', '核对回款金额'))
        continue
      }
      const isOverdue = dueDate < asOf && outBig > 0n
      const rawOverdue = isOverdue ? daysBetween(dueDate, asOf) : 0
      const overdueDays = typeof rawOverdue === 'number' && rawOverdue > 0 ? rawOverdue : 0
      const ev = tableEvidence(receivablesTable, row, { columns: ['合同ID', '应回款日', '应回款金额', '已回款金额'] }) as DealBoardEvidenceItem
      const list = paymentsByContract.get(cid) ?? []
      list.push({
        milestone: { contractId: cid, dueDate, dueCents, receivedCents, outstandingCents, overdueDays },
        dueBig,
        recBig,
        outBig,
        ev,
      })
      paymentsByContract.set(cid, list)
    }
  }

  // Parse all opportunities once for classification & collision detection
  const oppDeals: DealBoardItem[] = []
  const openOppNames = new Set<string>()
  let negotiatingTotalBig = 0n
  let negotiatingOverflow = false
  let exploringTotalBig = 0n
  let exploringOverflow = false

  if (oppTable.status === 'read') {
    const parsedAll = oppTable.rows.map((row) => parseOpportunityRecord(row, rulesForOpp))
    const deduped = dedupeById(parsedAll)
    for (const opp of deduped.unique) {
      if (opp.errors.length > 0) {
        unknowns.push(unknown(`商机 ${opp.id || '未知'}`, `商机行解析异常已跳过：${opp.errors.join('；')}`, '核对商机表'))
        continue
      }
      const isLost = isStageLost(opp.stage, opp.probabilityBps)
      const isWon = !isLost && isStageWon(opp.stage, opp.probabilityBps)
      if (isWon && contractOppIds.has(opp.id)) continue

      const linkedQuotes = quotesByOppId.get(opp.id) ?? []
      const primaryQuote = linkedQuotes[0] ?? null
      // Only mark the primary quote attached to an emitted opp as linked; secondary quotes
      // and quotes for won/errored opps flow through the unlinked quote loop instead of dropping.
      if (primaryQuote?.quoteId) linkedQuoteIds.add(String(primaryQuote.quoteId))
      const healthOpp = healthById.get(opp.id)
      const riskItems: DealBoardRiskItem[] = (healthOpp?.risks ?? [])
        .filter((r) => typeof r.id === 'string' && typeof r.state === 'string')
        .map((r) => ({
          id: String(r.id),
          label: String(r.label ?? r.id),
          state: String(r.state),
          confidence: String(r.confidence ?? '缺失'),
          detail: String(r.detail ?? ''),
        }))
      const flaggedRiskCount = typeof healthOpp?.health?.flaggedCount === 'number'
        ? healthOpp.health.flaggedCount
        : riskItems.filter((r) => r.state === '已发现').length
      const unknownRiskCount = typeof healthOpp?.health?.unknownCount === 'number'
        ? healthOpp.health.unknownCount
        : riskItems.filter((r) => r.state === '待核实').length
      const healthLabel = typeof healthOpp?.health?.label === 'string' ? healthOpp.health.label : null

      const decisionSeen = String(opp.record.fields.decisionMakerSeen ?? '').trim() || '未知'
      const budgetSeen = String(opp.record.fields.budgetSeen ?? '').trim() || '未知'
      const missingCondition = String(opp.missingCondition ?? '').trim()
      const expectedDate = String(opp.record.fields.expectedClose ?? '').trim() || null
      const owner = String(opp.owner ?? '').trim()
      const customer = String(opp.customer ?? '').trim()
      const name = String(opp.name ?? opp.id).trim()

      let stage: DealBoardStage
      if (isLost) {
        stage = 'past'
      } else if (isWon) {
        stage = 'active'
      } else if (
        primaryQuote === null
        && (opp.probabilityBps < 4000 || opp.stage === '需求确认' || (decisionSeen === '未知' && budgetSeen === '未知'))
      ) {
        stage = 'exploring'
      } else {
        stage = 'negotiating'
      }

      if (stage === 'negotiating' || stage === 'exploring') {
        openOppNames.add(name)
      }
      const disambiguationTag: DealBoardDisambiguationTag =
        (stage === 'negotiating' || stage === 'exploring') && contractNames.has(name) ? 'add-on' : null
      const displayName = disambiguationTag === 'add-on' ? `${name}（新中标增补）` : name

      const quoteSummary: DealBoardQuoteSummary | null = primaryQuote
        ? {
          quoteId: String(primaryQuote.quoteId ?? ''),
          verdict: String(primaryQuote.verdict ?? '待核实'),
          verdictReason: String(primaryQuote.verdictReason ?? ''),
          trueMarginBps: typeof primaryQuote.trueMarginBps === 'number' ? primaryQuote.trueMarginBps : null,
          floorMarginBps: typeof primaryQuote.floorMarginBps === 'number'
            ? primaryQuote.floorMarginBps
            : (typeof rules.quote?.floorMarginBps === 'number' ? rules.quote.floorMarginBps : 1200),
          targetMarginBps: typeof primaryQuote.targetMarginBps === 'number'
            ? primaryQuote.targetMarginBps
            : (typeof rules.quote?.targetMarginBps === 'number' ? rules.quote.targetMarginBps : 1800),
          floorPriceCents: typeof primaryQuote.floorPriceCents === 'number' ? primaryQuote.floorPriceCents : null,
          targetPriceCents: typeof primaryQuote.targetPriceCents === 'number' ? primaryQuote.targetPriceCents : null,
          advanceRatioBps: typeof primaryQuote.inputs?.advanceRatioBps === 'number' ? primaryQuote.inputs.advanceRatioBps : null,
          fundingDays: typeof primaryQuote.inputs?.fundingDays === 'number' ? primaryQuote.inputs.fundingDays : null,
          warrantyYears: typeof primaryQuote.inputs?.warrantyYears === 'number' ? primaryQuote.inputs.warrantyYears : null,
          stressMarginBps: null,
          stressVerdict: null,
          mustNegotiateCount: Array.isArray(primaryQuote.mustNegotiate) ? primaryQuote.mustNegotiate.length : 0,
        }
        : null

      const tone: DealBoardTone = isLost
        ? 'neutral'
        : quoteSummary?.verdict === '不能接' || healthLabel === '危险'
          ? 'danger'
          : quoteSummary?.verdict === '有条件接' || healthLabel === '观察' || flaggedRiskCount > 0 || missingCondition.includes('离职')
            ? 'warn'
            : stage === 'exploring'
              ? 'neutral'
              : 'ok'

      const evidences = dedupeEvidences([
        tableEvidence(oppTable, opp.record, {
          columns: ['商机ID', '商机名称', '客户', '负责人', '金额', '阶段', '预计签约日', '已见决策人', '已见预算口', '还差什么'],
        }) as DealBoardEvidenceItem,
        ...(gapEvByOppId.get(opp.id) ?? []),
        ...safeEvidenceList(healthOpp?.evidence),
        ...(healthOpp?.risks ?? []).flatMap((r) => safeEvidenceList(r.evidence)),
        ...(primaryQuote ? safeEvidenceList(primaryQuote.evidence) : []),
        ...(primaryQuote?.historyDeviation?.available ? safeEvidenceList(primaryQuote.historyDeviation.evidence) : []),
      ])

      const archetypeId = inferArchetypeId(name, String(primaryQuote?.projectType ?? ''))
      const amountCents = typeof opp.amountCents === 'number' ? opp.amountCents : null
      if (stage === 'negotiating') {
        if (amountCents !== null) negotiatingTotalBig += BigInt(amountCents)
        else unknowns.push(unknown(`商机 ${opp.id}`, '在谈商机金额缺失或溢出，在谈盘子合计不含该单', '核对商机表'))
      } else if (stage === 'exploring') {
        if (amountCents !== null) exploringTotalBig += BigInt(amountCents)
        else unknowns.push(unknown(`商机 ${opp.id}`, '探索商机金额缺失或溢出，探索观望合计不含该单', '核对商机表'))
      }

      oppDeals.push({
        id: opp.id,
        name,
        displayName,
        disambiguationTag,
        customer,
        owner,
        stage,
        stageText: opp.stage,
        amountCents,
        quoteId: primaryQuote ? String(primaryQuote.quoteId ?? '') : null,
        quoteAmountCents: typeof primaryQuote?.inputs?.quoteAmountCents === 'number' ? primaryQuote.inputs.quoteAmountCents : null,
        expectedDate,
        signedDate: null,
        decisionMakerSeen: decisionSeen,
        budgetSeen,
        missingCondition,
        tone,
        archetypeId,
        hasV2Workflow: bpHasV2.get(archetypeId) === true,
        primaryWorkflowId: bpPrimaryWfId.get(archetypeId) ?? null,
        healthLabel,
        flaggedRiskCount,
        unknownRiskCount,
        risks: riskItems,
        quoteSummary,
        payments: [],
        receivedCents: null,
        scheduledOutstandingCents: null,
        overdueCents: null,
        maxOverdueDays: 0,
        unscheduledCents: null,
        qualification: [
          { id: 'dm', checked: decisionSeen === '是', valueText: decisionSeen },
          { id: 'budget', checked: budgetSeen === '是', valueText: budgetSeen },
          { id: 'blocker', checked: false, valueText: missingCondition },
          { id: 'cap', checked: false, valueText: '' },
        ],
        pastMeta: isLost
          ? {
            pastKind: 'lost',
            projectType: String(primaryQuote?.projectType ?? ''),
            personDaysHundredths: null,
            dayRateCents: null,
            durationDays: null,
            actualMarginBps: null,
            closedDate: expectedDate,
            actualCollectionDays: null,
          }
          : null,
        evidences,
      })
    }
  }

  // Add orphan quotes (quotes that did not link to any opportunity) so nothing is silently dropped
  for (const quote of quoteList) {
    const qid = String(quote.quoteId ?? '')
    if (!qid || linkedQuoteIds.has(qid)) continue
    const project = String(quote.project ?? qid).trim()
    const customer = String(quote.customer ?? '').trim()
    const qAmount = typeof quote.inputs?.quoteAmountCents === 'number' ? quote.inputs.quoteAmountCents : null
    if (qAmount !== null) negotiatingTotalBig += BigInt(qAmount)
    const archetypeId = inferArchetypeId(project, String(quote.projectType ?? ''))
    const quoteSummary: DealBoardQuoteSummary = {
      quoteId: qid,
      verdict: String(quote.verdict ?? '待核实'),
      verdictReason: String(quote.verdictReason ?? ''),
      trueMarginBps: typeof quote.trueMarginBps === 'number' ? quote.trueMarginBps : null,
      floorMarginBps: typeof quote.floorMarginBps === 'number'
        ? quote.floorMarginBps
        : (typeof rules.quote?.floorMarginBps === 'number' ? rules.quote.floorMarginBps : 1200),
      targetMarginBps: typeof quote.targetMarginBps === 'number'
        ? quote.targetMarginBps
        : (typeof rules.quote?.targetMarginBps === 'number' ? rules.quote.targetMarginBps : 1800),
      floorPriceCents: typeof quote.floorPriceCents === 'number' ? quote.floorPriceCents : null,
      targetPriceCents: typeof quote.targetPriceCents === 'number' ? quote.targetPriceCents : null,
      advanceRatioBps: typeof quote.inputs?.advanceRatioBps === 'number' ? quote.inputs.advanceRatioBps : null,
      fundingDays: typeof quote.inputs?.fundingDays === 'number' ? quote.inputs.fundingDays : null,
      warrantyYears: typeof quote.inputs?.warrantyYears === 'number' ? quote.inputs.warrantyYears : null,
      stressMarginBps: null,
      stressVerdict: null,
      mustNegotiateCount: Array.isArray(quote.mustNegotiate) ? quote.mustNegotiate.length : 0,
    }
    oppDeals.push({
      id: qid,
      name: project,
      displayName: project,
      disambiguationTag: null,
      customer,
      owner: '',
      stage: 'negotiating',
      stageText: '方案报价',
      amountCents: qAmount,
      quoteId: qid,
      quoteAmountCents: qAmount,
      expectedDate: typeof quote.quoteDate === 'string' ? quote.quoteDate : null,
      signedDate: null,
      decisionMakerSeen: '未知',
      budgetSeen: '未知',
      missingCondition: '',
      tone: quoteSummary.verdict === '不能接' ? 'danger' : quoteSummary.verdict === '有条件接' ? 'warn' : 'ok',
      archetypeId,
      hasV2Workflow: bpHasV2.get(archetypeId) === true,
      primaryWorkflowId: bpPrimaryWfId.get(archetypeId) ?? null,
      healthLabel: null,
      flaggedRiskCount: 0,
      unknownRiskCount: 0,
      risks: [],
      quoteSummary,
      payments: [],
      receivedCents: null,
      scheduledOutstandingCents: null,
      overdueCents: null,
      maxOverdueDays: 0,
      unscheduledCents: null,
      qualification: [],
      pastMeta: null,
      evidences: dedupeEvidences([
        ...safeEvidenceList(quote.evidence),
        ...(quote.historyDeviation?.available ? safeEvidenceList(quote.historyDeviation.evidence) : []),
      ]),
    })
  }

  // Build active contract deals & cross-quarter cash totals
  const contractDeals: DealBoardItem[] = []
  let activeTotalBig = 0n
  let activeTotalOverflow = false
  let quarterSignedBig = 0n
  let quarterSignedOverflow = false
  let priorActiveBig = 0n
  let priorActiveOverflow = false
  let totalReceivedBig = 0n
  let totalScheduledOutBig = 0n
  let totalOverdueBig = 0n
  let totalUnscheduledBig = 0n
  let cashOverflow = false
  const unscheduledContractIds: string[] = []
  const timelineOverdue: DealBoardCashTimelineItem[] = []
  const timelineUpcoming: DealBoardCashTimelineItem[] = []

  for (const contract of parsedContracts) {
    if (contract.amountBig === null) {
      activeTotalOverflow = true
    } else {
      activeTotalBig += contract.amountBig
      if (isInQuarter(contract.signedMs, quarterInfo)) {
        quarterSignedBig += contract.amountBig
      } else if (contract.signedMs < quarterInfo.startMs) {
        priorActiveBig += contract.amountBig
      }
    }

    const entries = (paymentsByContract.get(contract.id) ?? [])
      .slice()
      .sort((a, b) => a.milestone.dueDate.localeCompare(b.milestone.dueDate))
    let dueSumBig = 0n
    let recSumBig = 0n
    let outSumBig = 0n
    let overdueSumBig = 0n
    let maxOverdueDays = 0
    for (const e of entries) {
      dueSumBig += e.dueBig
      recSumBig += e.recBig
      outSumBig += e.outBig
      if (e.milestone.overdueDays > 0) {
        overdueSumBig += e.outBig
        if (e.milestone.overdueDays > maxOverdueDays) maxOverdueDays = e.milestone.overdueDays
        timelineOverdue.push({
          id: `ov-${contract.id}-${e.milestone.dueDate}`,
          kind: 'overdue',
          contractId: contract.id,
          contractIds: [contract.id],
          customer: contract.customer || contract.name,
          dueDate: e.milestone.dueDate,
          amountCents: e.milestone.outstandingCents,
          overdueDays: e.milestone.overdueDays,
        })
      } else if (e.milestone.outstandingCents > 0) {
        timelineUpcoming.push({
          id: `up-${contract.id}-${e.milestone.dueDate}`,
          kind: 'upcoming',
          contractId: contract.id,
          contractIds: [contract.id],
          customer: contract.customer || contract.name,
          dueDate: e.milestone.dueDate,
          amountCents: e.milestone.outstandingCents,
          overdueDays: 0,
        })
      }
    }
    totalReceivedBig += recSumBig
    totalScheduledOutBig += outSumBig
    totalOverdueBig += overdueSumBig

    let unscheduledCents: number | null = null
    if (contract.amountBig !== null && receivablesTable.status === 'read') {
      const diff = contract.amountBig - dueSumBig
      if (diff < 0n) {
        unscheduledCents = 0
        unknowns.push(unknown(`合同 ${contract.id}`, '回款排期总额超过合同金额，未排期余额已钳零为 0，请核对排期', '核对回款计划表'))
      } else {
        unscheduledCents = toSafeNumber(diff)
        if (unscheduledCents === null) cashOverflow = true
        totalUnscheduledBig += diff
        if (diff > 0n) unscheduledContractIds.push(contract.id)
      }
    }

    const disambiguationTag: DealBoardDisambiguationTag = openOppNames.has(contract.name) ? 'signed-prior' : null
    const monthLabel = contract.signedDate.slice(0, 7)
    const displayName = disambiguationTag === 'signed-prior' ? `${contract.name}（${monthLabel} 签约）` : contract.name
    const tone: DealBoardTone = overdueSumBig > 0n
      ? 'danger'
      : unscheduledCents !== null && unscheduledCents > 0 && entries.length === 0
        ? 'warn'
        : 'ok'
    const archetypeId = inferArchetypeId(contract.name, '')
    const contractEv = tableEvidence(contractsTable, contract.record, {
      columns: ['合同ID', '商机ID', '客户', '合同名称', '签约日', '合同金额'],
    }) as DealBoardEvidenceItem
    const evidences = dedupeEvidences([
      contractEv,
      ...entries.map((e) => e.ev),
      ...(contractEvById.get(contract.id) ?? []),
    ])

    contractDeals.push({
      id: contract.id,
      name: contract.name,
      displayName,
      disambiguationTag,
      customer: contract.customer,
      owner: '',
      stage: 'active',
      stageText: overdueSumBig > 0n ? '回款超期' : entries.length === 0 ? '未排回款' : '已签待回款',
      amountCents: contract.amountCents,
      quoteId: null,
      quoteAmountCents: null,
      expectedDate: entries.find((e) => e.milestone.outstandingCents > 0)?.milestone.dueDate ?? null,
      signedDate: contract.signedDate,
      decisionMakerSeen: '是',
      budgetSeen: '是',
      missingCondition: '',
      tone,
      archetypeId,
      hasV2Workflow: bpHasV2.get(archetypeId) === true,
      primaryWorkflowId: bpPrimaryWfId.get(archetypeId) ?? null,
      healthLabel: null,
      flaggedRiskCount: overdueSumBig > 0n ? 1 : 0,
      unknownRiskCount: 0,
      risks: [],
      quoteSummary: null,
      payments: entries.map((e) => e.milestone),
      receivedCents: receivablesTable.status === 'read' ? toSafeNumber(recSumBig) : null,
      scheduledOutstandingCents: receivablesTable.status === 'read' ? toSafeNumber(outSumBig) : null,
      overdueCents: receivablesTable.status === 'read' ? toSafeNumber(overdueSumBig) : null,
      maxOverdueDays,
      unscheduledCents,
      qualification: [],
      pastMeta: null,
      evidences,
    })
  }

  // Build past deals from 报价/历史项目.csv (legacy 6-col + optional extended columns)
  const pastDeals: DealBoardItem[] = []
  if (historyTable.status === 'read') {
    for (const row of historyTable.rows) {
      const parsed = parseHistoryRecord(row)
      if (!parsed.id && !parsed.name) continue
      const displayName = parsed.name !== '' ? parsed.name : `${parsed.id} · ${parsed.projectType || '历史项目'}`
      const archetypeId = inferArchetypeId(displayName, parsed.projectType)
      const evCols = ['项目ID', '项目类型', '人天数', '人天单价', '工期天', '实际毛利率']
      pastDeals.push({
        id: parsed.id || `HJ-ROW-${row.rowNumber}`,
        name: displayName,
        displayName,
        disambiguationTag: null,
        customer: parsed.customer,
        owner: '',
        stage: 'past',
        stageText: '已结案',
        amountCents: parsed.contractAmountCents,
        quoteId: null,
        quoteAmountCents: null,
        expectedDate: parsed.closedDate,
        signedDate: null,
        decisionMakerSeen: '是',
        budgetSeen: '是',
        missingCondition: '',
        tone: 'neutral',
        archetypeId,
        hasV2Workflow: bpHasV2.get(archetypeId) === true,
        primaryWorkflowId: bpPrimaryWfId.get(archetypeId) ?? null,
        healthLabel: null,
        flaggedRiskCount: 0,
        unknownRiskCount: 0,
        risks: [],
        quoteSummary: null,
        payments: [],
        receivedCents: null,
        scheduledOutstandingCents: null,
        overdueCents: null,
        maxOverdueDays: 0,
        unscheduledCents: null,
        qualification: [],
        pastMeta: {
          pastKind: 'closed',
          projectType: parsed.projectType,
          personDaysHundredths: parsed.personDaysHundredths,
          dayRateCents: parsed.dayRateCents,
          durationDays: parsed.durationDays,
          actualMarginBps: parsed.actualMarginBps,
          closedDate: parsed.closedDate,
          actualCollectionDays: parsed.actualCollectionDays,
        },
        evidences: [tableEvidence(historyTable, row, { columns: evCols }) as DealBoardEvidenceItem],
      })
    }
  }

  // Deterministic urgency sorting within each stage
  const toneRank = (t: DealBoardTone): number => (t === 'danger' ? 0 : t === 'warn' ? 1 : t === 'ok' ? 2 : 3)
  const negotiating = oppDeals
    .filter((d) => d.stage === 'negotiating')
    .sort((a, b) => toneRank(a.tone) - toneRank(b.tone) || (b.amountCents ?? -1) - (a.amountCents ?? -1) || a.id.localeCompare(b.id))
  const exploring = oppDeals
    .filter((d) => d.stage === 'exploring')
    .sort((a, b) => toneRank(a.tone) - toneRank(b.tone) || (b.amountCents ?? -1) - (a.amountCents ?? -1) || a.id.localeCompare(b.id))
  const active = contractDeals
    .concat(oppDeals.filter((d) => d.stage === 'active'))
    .sort((a, b) => {
      const aOver = typeof a.overdueCents === 'number' && a.overdueCents > 0 ? 0 : 1
      const bOver = typeof b.overdueCents === 'number' && b.overdueCents > 0 ? 0 : 1
      if (aOver !== bOver) return aOver - bOver
      if (a.maxOverdueDays !== b.maxOverdueDays) return b.maxOverdueDays - a.maxOverdueDays
      return toneRank(a.tone) - toneRank(b.tone) || (b.amountCents ?? -1) - (a.amountCents ?? -1) || a.id.localeCompare(b.id)
    })
  const past = pastDeals
    .concat(oppDeals.filter((d) => d.stage === 'past'))
    .sort((a, b) => (b.expectedDate ?? '').localeCompare(a.expectedDate ?? '') || a.id.localeCompare(b.id))

  const allDeals = [...negotiating, ...active, ...exploring, ...past]

  // Report orphan receivable rows whose contractId does not match any parsed contract
  for (const [cid, rows] of paymentsByContract.entries()) {
    if (cid === '' || !contractIdsSeen.has(cid)) {
      const label = cid || '(空合同ID)'
      unknowns.push(unknown(`回款排期 ${label}`, `回款计划中合同 ${label} 的 ${rows.length} 行未匹配到任何已签合同，未计入在手应收合计`, '核对回款计划与合同表'))
    }
  }

  // Build ordered cross-quarter cash timeline
  timelineOverdue.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (b.amountCents - a.amountCents))
  timelineUpcoming.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (b.amountCents - a.amountCents))
  const cashTimeline: DealBoardCashTimelineItem[] = [...timelineOverdue, ...timelineUpcoming]
  const totalUnscheduledCents = receivablesTable.status === 'read' && contractsTable.status === 'read' && !cashOverflow
    ? toSafeNumber(totalUnscheduledBig)
    : null
  if (totalUnscheduledCents !== null && totalUnscheduledCents > 0) {
    const sortedUnscheduled = [...unscheduledContractIds].sort()
    cashTimeline.push({
      id: 'unscheduled-total',
      kind: 'unscheduled',
      contractId: sortedUnscheduled[0] ?? null,
      contractIds: sortedUnscheduled,
      customer: null,
      dueDate: null,
      amountCents: totalUnscheduledCents,
      overdueDays: 0,
    })
  }

  // Calm lead: overdue > quote breach > danger health > unscheduled contract
  const urgentFocus: DealBoardUrgentFocus[] = []
  for (const d of active) {
    if (typeof d.overdueCents === 'number' && d.overdueCents > 0) {
      urgentFocus.push({
        dealId: d.id,
        kind: 'overdue',
        label: d.displayName,
        amountCents: d.overdueCents,
        days: d.maxOverdueDays,
        tone: 'danger',
      })
    }
  }
  for (const d of negotiating) {
    if (d.quoteSummary?.verdict === '不能接') {
      urgentFocus.push({
        dealId: d.id,
        kind: 'quote-breach',
        label: d.displayName,
        amountCents: d.quoteAmountCents ?? d.amountCents,
        days: null,
        tone: 'danger',
      })
    }
  }
  for (const d of negotiating) {
    if (d.quoteSummary?.verdict !== '不能接' && d.healthLabel === '危险') {
      urgentFocus.push({
        dealId: d.id,
        kind: 'risk-danger',
        label: d.displayName,
        amountCents: d.amountCents,
        days: null,
        tone: 'danger',
      })
    }
  }
  const urgentTop = urgentFocus.slice(0, 3)
  const runningCount = negotiating.length + active.length + exploring.length
  const quietCount = Math.max(0, runningCount - urgentTop.length)

  const contractsRead = contractsTable.status === 'read'
  const receivablesRead = receivablesTable.status === 'read'
  const oppsRead = oppTable.status === 'read'
  const quotesRead = params.quotes?.quotesTableRead === true || quoteList.length > 0
  const historyRead = historyTable.status === 'read'
  const targetsRead = targetsTable.status === 'read'

  const reconSrc = params.overview?.collections?.reconciliation
  const reconciliationItems: DealBoardReconciliationItem[] = reconSrc?.available && Array.isArray(reconSrc.items)
    ? reconSrc.items.map((item) => ({
      period: String(item.period ?? ''),
      sourceSystem: String(item.sourceSystem ?? ''),
      accountingArCents: typeof item.accountingArCents === 'number' ? item.accountingArCents : null,
      note: String(item.note ?? ''),
    }))
    : []

  const activeContractTotalCents = contractsRead && !activeTotalOverflow ? toSafeNumber(activeTotalBig) : null
  const quarterSignedCents = contractsRead && !quarterSignedOverflow ? toSafeNumber(quarterSignedBig) : null
  const priorActiveContractsCents = contractsRead && !priorActiveOverflow ? toSafeNumber(priorActiveBig) : null
  const receivedCents = receivablesRead && !cashOverflow ? toSafeNumber(totalReceivedBig) : null
  const scheduledOutstandingCents = receivablesRead && !cashOverflow ? toSafeNumber(totalScheduledOutBig) : null
  const overdueCents = receivablesRead && !cashOverflow ? toSafeNumber(totalOverdueBig) : null
  const negotiatingTotalCents = (oppsRead || quotesRead) && !negotiatingOverflow ? toSafeNumber(negotiatingTotalBig) : null
  const exploringTotalCents = oppsRead && !exploringOverflow ? toSafeNumber(exploringTotalBig) : null
  if (negotiatingTotalCents === null && (oppsRead || quotesRead)) negotiatingOverflow = true
  if (exploringTotalCents === null && oppsRead) exploringOverflow = true

  return {
    asOf,
    quarter: quarterInfo.label,
    deals: allDeals,
    cashSummary: {
      receivedCents,
      scheduledOutstandingCents,
      overdueCents,
      unscheduledCents: totalUnscheduledCents,
      activeContractTotalCents,
      quarterSignedCents,
      priorActiveContractsCents,
      quarterGapCents: typeof params.overview?.figures?.gapCents === 'number' ? params.overview.figures.gapCents : null,
      negotiatingTotalCents: negotiatingOverflow ? null : negotiatingTotalCents,
      exploringTotalCents: exploringOverflow ? null : exploringTotalCents,
      negotiatingCount: oppsRead || quotesRead ? negotiating.length : null,
      exploringCount: oppsRead ? exploring.length : null,
      activeCount: contractsRead || oppsRead ? active.length : null,
      pastCount: historyRead || oppsRead ? past.length : null,
      reconciliation: {
        available: reconciliationItems.length > 0,
        items: reconciliationItems,
      },
    },
    cashTimeline,
    calmLead: {
      runningCount,
      urgentFocus: urgentTop,
      quietCount,
    },
    tableAvailability: {
      targets: targetsRead,
      opportunities: oppsRead,
      contracts: contractsRead,
      receivables: receivablesRead,
      quotes: quotesRead,
      history: historyRead,
    },
    l1ContractSourcesRead: l1.contractDocuments.length,
    unknowns,
  }
}
