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
import { daysBetween, isInQuarter, normalizeAsOf, parseQuarter, quarterOfDate } from './dates.ts'
import type { DealArchetypeId } from './deal-economics-core.ts'
import { createEvidenceChecker, documentEvidence, tableEvidence } from './evidence.ts'
import { loadL1Sources } from './l1.ts'
import { parseHistoryRecord } from './quote.ts'
import { MISSING_EXPECTED_CLOSE_ERROR, dedupeById, parseContractRecords, parseOpportunityRecord, parseReceivableRecord } from './records.ts'

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function toSafeNumber(value: bigint): number | null {
  if (value > MAX_SAFE_BIG || value < MIN_SAFE_BIG) return null
  return Number(value)
}

export type DealBoardStage = 'exploring' | 'negotiating' | 'active' | 'past'
export type DealBoardStageCode =
  | 'overdue'
  | 'unscheduled'
  | 'active-pending'
  | 'won-pending-contract'
  | 'closed'
  | 'lost'
  | 'quote-draft'
  | 'opp-stage'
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
  readonly futureSignedContractsCents: number | null
  readonly quarterGapCents: number | null
  readonly negotiatingTotalCents: number | null
  readonly exploringTotalCents: number | null
  readonly negotiatingCount: number | null
  readonly exploringCount: number | null
  readonly activeCount: number | null
  readonly activeContractCount: number | null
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
  readonly name: string
  readonly disambiguationTag: DealBoardDisambiguationTag
  readonly signedMonth: string | null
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
  readonly sourceId?: string
  readonly name: string
  readonly displayName: string
  readonly disambiguationTag: DealBoardDisambiguationTag
  readonly customer: string
  readonly owner: string
  readonly stage: DealBoardStage
  readonly stageCode: DealBoardStageCode
  readonly stageText: string
  readonly missingContractRecord?: boolean
  readonly amountCents: number | null
  readonly quoteId: string | null
  readonly alternateQuoteIds?: readonly string[]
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

type DealEntityKind = 'opp' | 'quote' | 'contract' | 'history'

interface DealEntry {
  readonly deal: DealBoardItem
  readonly entityKind: DealEntityKind
  readonly sourceRowNumber: number
}

function unknown(item: string, reason: string, needed = ''): DealBoardUnknown {
  return { item, reason, needed }
}

function formatCentsBigYuan(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents
  const yuan = abs / 100n
  const rem = abs % 100n
  const formatted = rem === 0n ? `${yuan.toString()}元` : `${yuan.toString()}.${rem.toString().padStart(2, '0')}元`
  return cents < 0n ? `-${formatted}` : formatted
}

function normalizeContractMatchKey(customer: string, project: string): string | null {
  const c = customer.trim()
  const p = project.trim()
  return c !== '' && p !== '' ? `${c}\0${p}` : null
}

function quoteEvidences(quote: SnapshotQuoteLike): DealBoardEvidenceItem[] {
  return [
    ...safeEvidenceList(quote.evidence),
    ...(quote.historyDeviation?.available ? safeEvidenceList(quote.historyDeviation.evidence) : []),
  ]
}

type ReceivableValidationResult =
  | {
    readonly ok: true
    readonly contractId: string
    readonly dueDate: string
    readonly dueBig: bigint
    readonly recBig: bigint
    readonly outBig: bigint
    readonly dueCents: number
    readonly receivedCents: number
    readonly outstandingCents: number
    readonly warnings: readonly DealBoardUnknown[]
  }
  | {
    readonly ok: false
    readonly warning: DealBoardUnknown
  }

function validateReceivableRow(row: TableRowLike): ReceivableValidationResult {
  const parsed = parseReceivableRecord(row)
  if (!parsed.ok) {
    const cidLabel = parsed.contractId || '(空合同ID)'
    const suffix = parsed.reason === 'negative-amount'
      ? `（${parsed.detail}），未计入回款合计与未排期余额`
      : '，已跳过'
    const reason = parsed.reason === 'negative-amount'
      ? `合同 ${cidLabel} 存在负金额${suffix}`
      : `合同 ${cidLabel} ${parsed.detail}${suffix}`
    const needed = parsed.reason === 'negative-amount' ? '核对回款计划或冲红记录' : '核对回款计划'
    return { ok: false, warning: unknown(`回款排期第 ${row.rowNumber} 行`, reason, needed) }
  }
  const cidLabel = parsed.contractId || '(空合同ID)'
  const dueCents = toSafeNumber(parsed.dueBig)
  const receivedCents = toSafeNumber(parsed.recBig)
  const outstandingCents = toSafeNumber(parsed.outBig)
  if (dueCents === null || receivedCents === null || outstandingCents === null) {
    return {
      ok: false,
      warning: unknown(`回款排期第 ${row.rowNumber} 行`, `合同 ${cidLabel} 金额超出安全整数范围，已跳过`, '核对回款金额'),
    }
  }
  const warnings: DealBoardUnknown[] = []
  if (parsed.overpaidBig > 0n) {
    const overpaidText = formatCentsBigYuan(parsed.overpaidBig)
    warnings.push(unknown(
      `回款排期第 ${row.rowNumber} 行`,
      `合同 ${cidLabel} 在 ${parsed.dueDate} 发生超付（已回款大于应回款，超付差额 ${overpaidText}），待收已钳零为 0，请核对是否录错或需冲红退回`,
      '核对回款计划与到账流水',
    ))
  }
  return {
    ok: true,
    contractId: parsed.contractId,
    dueDate: parsed.dueDate,
    dueBig: parsed.dueBig,
    recBig: parsed.recBig,
    outBig: parsed.outBig,
    dueCents,
    receivedCents,
    outstandingCents,
    warnings,
  }
}

function disambiguateDealIds(entries: readonly DealEntry[]): DealBoardItem[] {
  const rawCounts = new Map<string, number>()
  const entityRawCounts = new Map<string, number>()
  for (const entry of entries) {
    const rawId = entry.deal.id
    rawCounts.set(rawId, (rawCounts.get(rawId) ?? 0) + 1)
    const ek = `${entry.entityKind}\0${rawId}`
    entityRawCounts.set(ek, (entityRawCounts.get(ek) ?? 0) + 1)
  }
  const assignedIds = new Set<string>()
  for (const [rawId, count] of rawCounts.entries()) {
    if (count === 1) assignedIds.add(rawId)
  }
  return entries.map((entry) => {
    const rawId = entry.deal.id
    if ((rawCounts.get(rawId) ?? 0) === 1) {
      return { ...entry.deal, sourceId: rawId }
    }
    const ek = `${entry.entityKind}\0${rawId}`
    const base = (entityRawCounts.get(ek) ?? 0) === 1
      ? `${entry.entityKind}:${rawId}`
      : `${entry.entityKind}:${rawId}#r${entry.sourceRowNumber}`
    let candidate = base
    let seq = 2
    while (assignedIds.has(candidate)) {
      candidate = `${base}-${seq}`
      seq += 1
    }
    assignedIds.add(candidate)
    return { ...entry.deal, id: candidate, sourceId: rawId }
  })
}

function toUrgentFocus(
  deal: DealBoardItem,
  kind: DealBoardUrgentFocus['kind'],
  amountCents: number | null,
  days: number | null,
): DealBoardUrgentFocus {
  return {
    dealId: deal.id,
    kind,
    label: deal.displayName,
    name: deal.name,
    disambiguationTag: deal.disambiguationTag,
    signedMonth: deal.signedDate ? deal.signedDate.slice(0, 7) : null,
    amountCents,
    days,
    tone: 'danger',
  }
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
  const seenExact = new Set<string>()
  const tableRowIndex = new Map<string, number>()
  for (const item of items) {
    if (item.kind === 'table') {
      const rowKey = `${item.kind}\0${item.file}\0${item.sheet ?? ''}\0${item.locator}`
      const existingIdx = tableRowIndex.get(rowKey)
      if (existingIdx !== undefined) {
        const prev = out[existingIdx]!
        const preferIncoming = (item.verified && !prev.verified)
          || (item.verified === prev.verified && item.excerpt.length > prev.excerpt.length)
        if (preferIncoming) {
          out[existingIdx] = item
        }
        continue
      }
      tableRowIndex.set(rowKey, out.length)
      out.push(item)
      continue
    }
    const key = `${item.kind}\0${item.file}\0${item.locator}\0${item.excerpt}`
    if (seenExact.has(key)) continue
    seenExact.add(key)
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
  if (hybrid.skipped) {
    unknowns.push({
      item: `混合导入映射（${hybrid.skipped.file}）`,
      reason: hybrid.skipped.reason,
      needed: '检查 数据源映射.json 的格式与路径安全性',
    })
  }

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
  const contractsByOppId = new Map<string, ParsedContract[]>()
  const contractsByCustomerName = new Map<string, ParsedContract[]>()
  const contractEvByOppId = new Map<string, DealBoardEvidenceItem[]>()
  const pushContractMatch = (contract: ParsedContract): void => {
    if (contract.oppId !== '') {
      const oppList = contractsByOppId.get(contract.oppId) ?? []
      oppList.push(contract)
      contractsByOppId.set(contract.oppId, oppList)
    }
    const key = normalizeContractMatchKey(contract.customer, contract.name)
    if (key === null) return
    const list = contractsByCustomerName.get(key) ?? []
    list.push(contract)
    contractsByCustomerName.set(key, list)
  }
  if (contractsTable.status === 'read') {
    const contracts = parseContractRecords(contractsTable.rows)
    for (const duplicate of contracts.duplicates) {
      const { id, first, duplicate: row } = duplicate
      unknowns.push(unknown(
        `合同 ${id}（第 ${row.record.rowNumber} 行）`,
        `合同表存在重复合同ID ${id}（第 ${row.record.rowNumber} 行与第 ${first.record.rowNumber} 行重复，已保留第 ${first.record.rowNumber} 行，跳过第 ${row.record.rowNumber} 行）`,
        '核对重复合同ID',
      ))
    }
    for (const contract of contracts.unique) {
      const { record: row, id, signedDate, signedMs, amount: parsedAmount } = contract
      if (id === '') {
        unknowns.push(unknown(`合同表第 ${row.rowNumber} 行`, '合同行缺少合同ID，未纳入全盘合同', '补齐合同ID'))
        continue
      }
      if (signedMs === null || !parsedAmount.ok || parsedAmount.value === undefined) {
        unknowns.push(unknown(`合同 ${id}`, '签约日或合同金额无法解析，未纳入全盘合同', '核对合同表'))
        if (signedMs !== null && !parsedAmount.ok) {
          contractIdsSeen.add(id)
          const name = String(row.fields.name || row.fields.customer || id).trim()
          const customer = String(row.fields.customer || '').trim()
          const oppId = String(row.fields.oppId ?? '').trim()
          const parsedContract: ParsedContract = { id, oppId, customer, name, signedDate, signedMs, amountCents: null, amountBig: null, record: row }
          parsedContracts.push(parsedContract)
          pushContractMatch(parsedContract)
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
      const parsedContract: ParsedContract = { id, oppId, customer, name, signedDate, signedMs, amountCents, amountBig, record: row }
      parsedContracts.push(parsedContract)
      pushContractMatch(parsedContract)
      if (name !== '') contractNames.add(name)
      if (oppId !== '') contractOppIds.add(oppId)
    }
  }

  // Parse all valid receivables (across ALL quarters) via unified validator
  const paymentsByContract = new Map<string, { milestone: DealBoardPaymentMilestone; dueBig: bigint; recBig: bigint; outBig: bigint; rowNumber: number; ev: DealBoardEvidenceItem }[]>()
  if (receivablesTable.status === 'read') {
    for (const row of receivablesTable.rows) {
      const validated = validateReceivableRow(row)
      if (!validated.ok) {
        unknowns.push(validated.warning)
        continue
      }
      for (const warning of validated.warnings) unknowns.push(warning)
      const isOverdue = validated.dueDate < asOf && validated.outBig > 0n
      const rawOverdue = isOverdue ? daysBetween(validated.dueDate, asOf) : 0
      const overdueDays = typeof rawOverdue === 'number' && rawOverdue > 0 ? rawOverdue : 0
      const ev = tableEvidence(receivablesTable, row, { columns: ['合同ID', '应回款日', '应回款金额', '已回款金额'] }) as DealBoardEvidenceItem
      const list = paymentsByContract.get(validated.contractId) ?? []
      list.push({
        milestone: {
          contractId: validated.contractId,
          dueDate: validated.dueDate,
          dueCents: validated.dueCents,
          receivedCents: validated.receivedCents,
          outstandingCents: validated.outstandingCents,
          overdueDays,
        },
        dueBig: validated.dueBig,
        recBig: validated.recBig,
        outBig: validated.outBig,
        rowNumber: row.rowNumber,
        ev,
      })
      paymentsByContract.set(validated.contractId, list)
    }
  }

  // 口径 B：空合同ID 或未匹配已签合同的可解析回款行，不得把丢掉的金额呈现为确定合计
  let hasUnmatchedReceivable = false
  for (const cid of paymentsByContract.keys()) {
    if (cid === '' || !contractIdsSeen.has(cid)) {
      hasUnmatchedReceivable = true
      break
    }
  }

  // Parse all opportunities once for classification & collision detection
  const oppEntries: DealEntry[] = []
  const openOppNames = new Set<string>()
  let negotiatingTotalBig = 0n
  let negotiatingOverflow = false
  let exploringTotalBig = 0n
  let exploringOverflow = false

  if (oppTable.status === 'read') {
    const parsedAll = oppTable.rows.map((row) => parseOpportunityRecord(row, rulesForOpp))
    const deduped = dedupeById(parsedAll)
    for (const opp of deduped.unique) {
      const rawExpectedClose = String(opp.record.fields.expectedClose ?? '').trim()
      const blockingErrors = opp.errors.filter((err: string) => !(err === MISSING_EXPECTED_CLOSE_ERROR && rawExpectedClose === ''))
      if (blockingErrors.length > 0) {
        unknowns.push(unknown(`商机 ${opp.id || '未知'}`, `商机行解析异常已跳过：${blockingErrors.join('；')}`, '核对商机表'))
        continue
      }
      const hasMissingExpectedClose = opp.errors.includes(MISSING_EXPECTED_CLOSE_ERROR) && rawExpectedClose === ''
      const isLost = opp.probabilityBps !== null && isStageLost(opp.stage, opp.probabilityBps)
      const isWon = !isLost && opp.probabilityBps !== null && isStageWon(opp.stage, opp.probabilityBps)
      const linkedQuotes = quotesByOppId.get(opp.id) ?? []
      if (isWon && contractOppIds.has(opp.id)) {
        const contractQuoteEv = contractEvByOppId.get(opp.id) ?? []
        for (const q of linkedQuotes) {
          if (q.quoteId) linkedQuoteIds.add(String(q.quoteId))
          contractQuoteEv.push(...quoteEvidences(q))
        }
        if (contractQuoteEv.length > 0) contractEvByOppId.set(opp.id, contractQuoteEv)
        continue
      }
      if (hasMissingExpectedClose) {
        unknowns.push(unknown(`商机 ${opp.id}`, '缺少预计签约日（可能未映射该列），已按待定日期保留展示', '补齐预计签约日或补充列映射'))
      }

      const primaryQuote = linkedQuotes[0] ?? null
      const secondaryQuotes = linkedQuotes.slice(1)
      for (const q of linkedQuotes) {
        if (q.quoteId) linkedQuoteIds.add(String(q.quoteId))
      }
      const alternateQuoteIds = [...new Set(secondaryQuotes.map((q) => String(q.quoteId ?? '')).filter(Boolean))]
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
      const expectedDate = rawExpectedClose || null
      const owner = String(opp.owner ?? '').trim()
      const customer = String(opp.customer ?? '').trim()
      const name = String(opp.name ?? opp.id).trim()

      let stage: DealBoardStage
      let stageCode: DealBoardStageCode
      let missingContractRecord = false
      if (isLost) {
        stage = 'past'
        stageCode = 'lost'
      } else if (isWon) {
        stage = 'active'
        stageCode = 'won-pending-contract'
        missingContractRecord = true
      } else if (
        primaryQuote === null
        && ((opp.probabilityBps !== null && opp.probabilityBps < 4000) || opp.stage === '需求确认' || (decisionSeen === '未知' && budgetSeen === '未知'))
      ) {
        stage = 'exploring'
        stageCode = 'opp-stage'
      } else {
        stage = 'negotiating'
        stageCode = 'opp-stage'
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
        ...(primaryQuote ? quoteEvidences(primaryQuote) : []),
        ...secondaryQuotes.flatMap((q) => quoteEvidences(q)),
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

      oppEntries.push({
        entityKind: 'opp',
        sourceRowNumber: opp.record.rowNumber,
        deal: {
          id: opp.id,
          name,
          displayName,
          disambiguationTag,
          customer,
          owner,
          stage,
          stageCode,
          stageText: opp.stage,
          ...(missingContractRecord ? { missingContractRecord: true } : {}),
          amountCents,
          quoteId: primaryQuote ? String(primaryQuote.quoteId ?? '') : null,
          ...(alternateQuoteIds.length > 0 ? { alternateQuoteIds } : {}),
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
        },
      })
    }
  }

  // Add orphan quotes (quotes that did not link to any opportunity or signed contract) so nothing is silently dropped
  for (let quoteIndex = 0; quoteIndex < quoteList.length; quoteIndex += 1) {
    const quote = quoteList[quoteIndex]
    const qid = String(quote.quoteId ?? '')
    if (!qid || linkedQuoteIds.has(qid)) continue
    const project = String(quote.project ?? qid).trim()
    const customer = String(quote.customer ?? '').trim()
    const quoteOppId = typeof quote.opportunityId === 'string' ? quote.opportunityId.trim() : ''
    const oppMatchedContracts = quoteOppId !== '' ? contractsByOppId.get(quoteOppId) : undefined
    const contractMatchKey = normalizeContractMatchKey(customer, project)
    const matchedContracts = oppMatchedContracts && oppMatchedContracts.length > 0
      ? oppMatchedContracts
      : (contractMatchKey !== null ? contractsByCustomerName.get(contractMatchKey) : undefined)
    if (matchedContracts && matchedContracts.length > 0) {
      const ev = quoteEvidences(quote)
      for (const matchedContract of matchedContracts) {
        if (ev.length > 0) {
          const list = contractEvById.get(matchedContract.id) ?? []
          list.push(...ev)
          contractEvById.set(matchedContract.id, list)
        }
      }
      linkedQuoteIds.add(qid)
      continue
    }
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
    oppEntries.push({
      entityKind: 'quote',
      sourceRowNumber: quoteIndex + 1,
      deal: {
        id: qid,
        name: project,
        displayName: project,
        disambiguationTag: null,
        customer,
        owner: '',
        stage: 'negotiating',
        stageCode: 'quote-draft',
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
        evidences: dedupeEvidences(quoteEvidences(quote)),
      },
    })
  }

  // Build active contract deals & cross-quarter cash totals
  const contractEntries: DealEntry[] = []
  let activeTotalBig = 0n
  let activeTotalOverflow = false
  let quarterSignedBig = 0n
  let quarterSignedOverflow = false
  let priorActiveBig = 0n
  let priorActiveOverflow = false
  let futureSignedBig = 0n
  let futureSignedOverflow = false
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
      if (isInQuarter(contract.signedMs, quarterInfo)) {
        quarterSignedOverflow = true
      } else if (contract.signedMs < quarterInfo.startMs) {
        priorActiveOverflow = true
      } else {
        futureSignedOverflow = true
      }
    } else {
      activeTotalBig += contract.amountBig
      if (isInQuarter(contract.signedMs, quarterInfo)) {
        quarterSignedBig += contract.amountBig
      } else if (contract.signedMs < quarterInfo.startMs) {
        priorActiveBig += contract.amountBig
      } else {
        // Quarter endMs is the exclusive start of the next quarter; signedMs >= endMs is future-dated.
        futureSignedBig += contract.amountBig
        unknowns.push(unknown(
          `合同 ${contract.id}`,
          `签约日 ${contract.signedDate} 晚于当前季度 ${quarterInfo.label}，已单独归入未来签约金额，请核对日期是否录错或属于预签合同`,
          '核对合同签约日',
        ))
      }
    }

    const entries = (paymentsByContract.get(contract.id) ?? [])
      .slice()
      .sort((a, b) => a.milestone.dueDate.localeCompare(b.milestone.dueDate) || a.rowNumber - b.rowNumber)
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
          id: `ov-${contract.id}-${e.milestone.dueDate}-r${e.rowNumber}`,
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
          id: `up-${contract.id}-${e.milestone.dueDate}-r${e.rowNumber}`,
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
    const stageCode: DealBoardStageCode = overdueSumBig > 0n
      ? 'overdue'
      : entries.length === 0
        ? 'unscheduled'
        : 'active-pending'
    const archetypeId = inferArchetypeId(contract.name, '')
    const contractEv = tableEvidence(contractsTable, contract.record, {
      columns: ['合同ID', '商机ID', '客户', '合同名称', '签约日', '合同金额'],
    }) as DealBoardEvidenceItem
    const evidences = dedupeEvidences([
      contractEv,
      ...entries.map((e) => e.ev),
      ...(contract.oppId ? (contractEvByOppId.get(contract.oppId) ?? []) : []),
      ...(contractEvById.get(contract.id) ?? []),
    ])

    contractEntries.push({
      entityKind: 'contract',
      sourceRowNumber: contract.record.rowNumber,
      deal: {
        id: contract.id,
        name: contract.name,
        displayName,
        disambiguationTag,
        customer: contract.customer,
        owner: '',
        stage: 'active',
        stageCode,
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
      },
    })
  }

  // Build past deals from 报价/历史项目.csv (legacy 6-col + optional extended columns)
  const pastEntries: DealEntry[] = []
  const historyFirstRowById = new Map<string, number>()
  if (historyTable.status === 'read') {
    for (const row of historyTable.rows) {
      const parsed = parseHistoryRecord(row)
      if (!parsed.id && !parsed.name) continue
      if (parsed.id !== '') {
        if (historyFirstRowById.has(parsed.id)) {
          const firstRow = historyFirstRowById.get(parsed.id)
          unknowns.push(unknown(
            `历史项目 ${parsed.id}（第 ${row.rowNumber} 行）`,
            `历史项目表存在重复项目ID ${parsed.id}（第 ${row.rowNumber} 行与第 ${firstRow ?? '?'} 行重复，两条均已保留并做唯一键消歧，请核对是否重复录入）`,
            '核对历史项目表',
          ))
        } else {
          historyFirstRowById.set(parsed.id, row.rowNumber)
        }
      }
      const displayName = parsed.name !== '' ? parsed.name : `${parsed.id} · ${parsed.projectType || '历史项目'}`
      const archetypeId = inferArchetypeId(displayName, parsed.projectType)
      const evCols = ['项目ID', '项目类型', '人天数', '人天单价', '工期天', '实际毛利率']
      pastEntries.push({
        entityKind: 'history',
        sourceRowNumber: row.rowNumber,
        deal: {
          id: parsed.id || `HJ-ROW-${row.rowNumber}`,
          name: displayName,
          displayName,
          disambiguationTag: null,
          customer: parsed.customer,
          owner: '',
          stage: 'past',
          stageCode: 'closed',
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
        },
      })
    }
  }

  // Disambiguate colliding deal IDs globally BEFORE sorting, timeline ID rewrite, and calmLead.urgentFocus
  const disambiguated = disambiguateDealIds([...oppEntries, ...contractEntries, ...pastEntries])
  const oppDeals = disambiguated.slice(0, oppEntries.length)
  const contractDeals = disambiguated.slice(oppEntries.length, oppEntries.length + contractEntries.length)
  const pastDeals = disambiguated.slice(oppEntries.length + contractEntries.length)
  const contractDealIdByRawId = new Map<string, string>()
  for (const contractDeal of contractDeals) {
    const rawContractId = contractDeal.sourceId ?? contractDeal.id
    contractDealIdByRawId.set(rawContractId, contractDeal.id)
  }
  const resolveContractDealId = (rawId: string | null): string | null =>
    rawId === null ? null : (contractDealIdByRawId.get(rawId) ?? rawId)
  const rewriteTimelineContractIds = (item: DealBoardCashTimelineItem): DealBoardCashTimelineItem => ({
    ...item,
    contractId: resolveContractDealId(item.contractId),
    contractIds: item.contractIds.map((cid) => contractDealIdByRawId.get(cid) ?? cid),
  })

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

  // Build ordered cross-quarter cash timeline using disambiguated contract deal IDs
  timelineOverdue.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (b.amountCents - a.amountCents) || a.id.localeCompare(b.id))
  timelineUpcoming.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (b.amountCents - a.amountCents) || a.id.localeCompare(b.id))
  const cashTimeline: DealBoardCashTimelineItem[] = [
    ...timelineOverdue.map(rewriteTimelineContractIds),
    ...timelineUpcoming.map(rewriteTimelineContractIds),
  ]
  const totalUnscheduledCents = receivablesTable.status === 'read' && contractsTable.status === 'read' && !cashOverflow && !hasUnmatchedReceivable
    ? toSafeNumber(totalUnscheduledBig)
    : null
  if (totalUnscheduledCents !== null && totalUnscheduledCents > 0) {
    const sortedUnscheduled = unscheduledContractIds.map((cid) => contractDealIdByRawId.get(cid) ?? cid).sort()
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
      urgentFocus.push(toUrgentFocus(d, 'overdue', d.overdueCents, d.maxOverdueDays))
    }
  }
  for (const d of negotiating) {
    if (d.quoteSummary?.verdict === '不能接') {
      urgentFocus.push(toUrgentFocus(d, 'quote-breach', d.quoteAmountCents ?? d.amountCents, null))
    }
  }
  for (const d of negotiating) {
    if (d.quoteSummary?.verdict !== '不能接' && d.healthLabel === '危险') {
      urgentFocus.push(toUrgentFocus(d, 'risk-danger', d.amountCents, null))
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
  const futureSignedContractsCents = contractsRead && !futureSignedOverflow ? toSafeNumber(futureSignedBig) : null
  const cashAvailable = contractsRead && receivablesRead && !cashOverflow && !hasUnmatchedReceivable
  const receivedCents = cashAvailable ? toSafeNumber(totalReceivedBig) : null
  const scheduledOutstandingCents = cashAvailable ? toSafeNumber(totalScheduledOutBig) : null
  const overdueCents = cashAvailable ? toSafeNumber(totalOverdueBig) : null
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
      futureSignedContractsCents,
      quarterGapCents: typeof params.overview?.figures?.gapCents === 'number' ? params.overview.figures.gapCents : null,
      negotiatingTotalCents: negotiatingOverflow ? null : negotiatingTotalCents,
      exploringTotalCents: exploringOverflow ? null : exploringTotalCents,
      negotiatingCount: oppsRead || quotesRead ? negotiating.length : null,
      exploringCount: oppsRead ? exploring.length : null,
      activeCount: contractsRead || oppsRead ? active.length : null,
      activeContractCount: contractsRead || oppsRead ? contractDeals.length : null,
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
