import { resolve } from 'node:path'
import { daysBetween, parseIsoDate, isInQuarter, normalizeAsOf, parseQuarter, quarterOfDate } from './dates.ts'
import {
  confidenceToCode,
  structuredMessage,
  type AssumptionMessageCode,
  type ChangeFieldCode,
  type ConfidenceCode,
  type StructuredMessage,
} from './i18n-codes.ts'
import { snapshotEvidence, tableEvidence, type EvidenceLike, type LoadedContext, type LoadedTable, type TableRowRecord, type TableSourceEntry } from './ledger/evidence.ts'
import { loadContext, sliceLoadedContext } from './ledger/context.ts'
import { type WorkspaceLedger } from './ledger/workspace.ts'
import { summarizeContractRecords, summarizeOpportunityRecords, summarizeReceivableRecords, type ParsedOpportunityRecord } from './ledger/contract.ts'
import { formatCents, mulDivRound, parseMoneyToCents } from './money.ts'
import { latestSnapshotBefore, sourceOfSnapshot } from './snapshot.ts'
import { compareNullableNumericDesc } from './schema-boundary.ts'

import type { SnapshotRecord } from './snapshot.ts'

interface QuarterWindow {
  readonly label: string
  readonly startMs: number
  readonly endMs: number
}

interface OverviewUnknown {
  readonly item: string
  readonly reason: string
  readonly needed: string
}

function unknown(item: string, reason: string, needed = ''): OverviewUnknown {
  return { item, reason, needed }
}

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function safeNumber(value: bigint): number | null {
  return value <= MAX_SAFE_BIG && value >= MIN_SAFE_BIG ? Number(value) : null
}

function signedConfidence(partial: boolean): '推断' | '已证实' {
  return partial ? '推断' : '已证实'
}

function parseContracts(table: LoadedTable, quarter: QuarterWindow) {
  const result = {
    signedCents: null as number | null,
    overflow: false,
    partial: false,
    evidence: [] as EvidenceLike[],
    problems: [] as string[],
    duplicates: [] as Array<{ id: string; firstRow: number; duplicateRow: number }>,
    knownContractIds: new Set<string>(),
    customerById: new Map<string, string>(),
  }
  if (table.status !== 'read') return result
  const summary = summarizeContractRecords(table.rows, { quarter })
  result.knownContractIds = new Set(summary.knownContractIds)
  result.customerById = new Map(summary.customerById)
  if (summary.duplicates.length > 0) {
    result.partial = true
    result.duplicates.push(...summary.duplicates)
  }
  for (const miss of summary.missingIdRows) {
    result.partial = true
    result.problems.push(`第 ${miss.rowNumber} 行缺少合同ID`)
  }
  for (const inv of summary.invalidRows) {
    result.partial = true
    result.problems.push(`第 ${inv.rowNumber} 行${inv.signedDateInvalid ? '签约日无效' : ''}${inv.signedDateInvalid && inv.amountInvalid ? '，' : ''}${inv.amountInvalid ? `合同金额无法解析：${inv.amountReason}` : ''}`)
  }
  for (const contract of summary.uniqueValid) {
    if (!isInQuarter(contract.signedMs, quarter)) continue
    result.evidence.push(tableEvidence(table, contract.record, { columns: ['合同ID', '签约日', '合同金额'] }))
  }
  result.signedCents = summary.totals.quarterOverflow ? null : safeNumber(summary.totals.quarterBig)
  if (result.signedCents === null) result.overflow = true
  return result
}

interface ReceivableCollectionItem {
  readonly contractId: string | null
  readonly customer: string
  readonly dueDate: string
  readonly dueCents: number | null
  readonly receivedCents: number | null
  readonly outstandingCents: number | null
  readonly overdue: boolean
  readonly overdueDays: number | null
  readonly evidence: readonly EvidenceLike[]
}

interface ArReconciliationItem {
  readonly period: string
  readonly sourceSystem: string
  readonly accountingArCents: number | null
  readonly note: string
  readonly evidence: readonly EvidenceLike[]
}

interface ArReconciliationResult {
  readonly available: boolean
  readonly items: readonly ArReconciliationItem[]
  readonly partial: boolean
}

type CollectionsResult =
  | { readonly available: false; readonly reason: string; readonly rows: never[]; readonly items: never[]; reconciliation?: ArReconciliationResult }
  | {
    readonly available: true
    readonly partial: boolean
    readonly problems: string[]
    readonly overpaidWarnings: string[]
    readonly unmatchedContractIds: string[]
    readonly dueCents: number
    readonly receivedCents: number
    readonly outstandingCents: number
    readonly overdueCents: number
    readonly evidence: EvidenceLike[]
    readonly items: ReceivableCollectionItem[]
    reconciliation?: ArReconciliationResult
  }

function parseReceivables(
  table: LoadedTable,
  contractCustomerById: ReadonlyMap<string, string>,
  knownContractIds: ReadonlySet<string>,
  quarter: QuarterWindow,
  asOf: string,
): CollectionsResult {
  if (table.status !== 'read') return { available: false, reason: `未读到 ${table.file}：${table.reason}`, rows: [], items: [] }
  const summary = summarizeReceivableRecords(table.rows, {
    asOf,
    quarter,
    contractCustomerById,
    knownContractIds,
  })
  const problems = summary.rejected.map((rej) => `第 ${rej.rowNumber} 行合同 ${rej.contractId || '(空合同ID)'}：${rej.detail}`)
  const overpaidWarnings = summary.overpaid.map((op) => {
    const cents = safeNumber(op.overpaidBig)
    const text = cents !== null ? formatCents(cents) : `${op.overpaidBig.toString()} 分`
    return `回款排期第 ${op.rowNumber} 行合同 ${op.contractId || '(空合同ID)'} 在 ${op.dueDate} 发生超付（超付差额 ${text}），待收已钳零为 0`
  })
  const evidence: EvidenceLike[] = []
  const items: ReceivableCollectionItem[] = []
  for (const row of summary.valid) {
    if (!row.inQuarter) continue
    const rowEvidence = tableEvidence(table, row.record, { columns: ['合同ID', '应回款日', '应回款金额', '已回款金额'] })
    evidence.push(rowEvidence)
    items.push({
      contractId: row.contractId || null,
      customer: row.customer,
      dueDate: row.dueDate,
      dueCents: row.dueCents,
      receivedCents: row.receivedCents,
      outstandingCents: row.outstandingCents,
      overdue: row.overdue,
      overdueDays: row.overdueDays,
      evidence: [rowEvidence],
    })
  }
  const dueCents = safeNumber(summary.totals.dueBig)
  const receivedCents = safeNumber(summary.totals.recBig)
  const outstandingCents = safeNumber(summary.totals.outBig)
  const overdueCents = safeNumber(summary.totals.overdueBig)
  if (dueCents === null || receivedCents === null || outstandingCents === null || overdueCents === null) {
    return { available: false, reason: '回款计划金额合计超出安全整数范围', rows: [], items: [] }
  }
  return {
    available: true,
    partial: problems.length > 0,
    problems,
    overpaidWarnings,
    unmatchedContractIds: [...summary.unmatchedContractIds],
    dueCents,
    receivedCents,
    outstandingCents,
    overdueCents,
    evidence,
    items,
  }
}

function parseArReconciliation(table: LoadedTable | undefined, quarterLabel: string): ArReconciliationResult {
  if (!table || table.status !== 'read') return { available: false, items: [], partial: false }
  const items: ArReconciliationItem[] = []
  let partial = false
  for (const record of table.rows) {
    const period = String(record.fields.period ?? '').trim()
    const sourceSystem = String(record.fields.sourceSystem ?? '').trim()
    const amount = parseMoneyToCents(record.fields.accountingAr)
    if (period === '' || sourceSystem === '' || !amount.ok || amount.value === undefined) {
      partial = true
      continue
    }
    if (period !== quarterLabel) continue
    items.push({
      period,
      sourceSystem,
      accountingArCents: safeNumber(BigInt(amount.value)),
      note: String(record.fields.note ?? '').trim(),
      evidence: [tableEvidence(table, record, { columns: ['期间', '来源系统', '会计应收余额', '备注'] })],
    })
  }
  return { available: items.length > 0, items, partial }
}

function weeklyChanges(
  parsedOpportunities: readonly ParsedOpportunityRecord[],
  opportunitiesTable: LoadedTable,
  snapshot: SnapshotRecord | null,
  _asOf: string,
  unknowns: OverviewUnknown[] = [],
  snapshotReason = '',
) {
  if (opportunitiesTable.status !== 'read') {
    return {
      available: false,
      reason: `未读到 ${opportunitiesTable.file}：${opportunitiesTable.reason}`,
      changes: [],
      comparedCount: 0,
    }
  }
  if (snapshot === null) {
    return {
      available: false,
      reason: snapshotReason || '没有早于当天的周快照；先记录一份基线，下一次才能比较。',
      changes: [],
      comparedCount: 0,
    }
  }
  const changes: Array<{
    readonly opportunityId: string
    readonly name: string
    readonly field: string
    readonly fieldCode: ChangeFieldCode
    readonly fromCents?: number
    readonly toCents?: number
    readonly deltaCents?: number | null
    readonly fromStage?: string
    readonly toStage?: string
    readonly reason: string | null
    readonly evidence: readonly EvidenceLike[]
  }> = []
  let comparedCount = 0
  for (const opportunity of parsedOpportunities) {
    const previous = snapshot.entries[opportunity.id]
    if (previous === undefined) continue
    comparedCount += 1
    if (opportunity.amountCents !== null && opportunity.amountCents !== undefined && previous.amountCents !== opportunity.amountCents) {
      const deltaBig = BigInt(opportunity.amountCents) - BigInt(previous.amountCents)
      const deltaSafe = deltaBig <= BigInt(Number.MAX_SAFE_INTEGER) && deltaBig >= -BigInt(Number.MAX_SAFE_INTEGER)
      if (!deltaSafe) {
        unknowns.push(unknown('周环比', `商机 ${opportunity.id} 的金额差额超出安全整数范围，差额不可用`, '核对金额或快照'))
      }
      const delta = deltaSafe ? Number(deltaBig) : null
      changes.push({
        opportunityId: opportunity.id,
        name: opportunity.name,
        field: '金额',
        fieldCode: 'amount',
        fromCents: previous.amountCents,
        toCents: opportunity.amountCents,
        deltaCents: delta,
        reason: opportunity.amountChangeReason || opportunity.notes || null,
        evidence: [
          tableEvidence(opportunitiesTable, opportunity.record, { columns: ['商机ID', '金额', '金额变化原因'] }),
          snapshotEvidence(snapshot.file, opportunity.id, previous),
        ],
      })
    }
    if (opportunity.stage !== '' && opportunity.stage !== previous.stage) {
      changes.push({
        opportunityId: opportunity.id,
        name: opportunity.name,
        field: '阶段',
        fieldCode: 'stage',
        fromStage: previous.stage,
        toStage: opportunity.stage,
        reason: opportunity.amountChangeReason || opportunity.notes || null,
        evidence: [
          tableEvidence(opportunitiesTable, opportunity.record, { columns: ['商机ID', '阶段'] }),
          snapshotEvidence(snapshot.file, opportunity.id, previous),
        ],
      })
    }
  }
  changes.sort((a, b) => {
    const aWeight = a.fieldCode === 'amount' && typeof a.deltaCents === 'number' && Number.isFinite(a.deltaCents)
      ? Math.abs(a.deltaCents)
      : null
    const bWeight = b.fieldCode === 'amount' && typeof b.deltaCents === 'number' && Number.isFinite(b.deltaCents)
      ? Math.abs(b.deltaCents)
      : null
    return compareNullableNumericDesc(aWeight, bWeight) || a.opportunityId.localeCompare(b.opportunityId) || a.field.localeCompare(b.field)
  })
  if (comparedCount === 0) {
    unknowns.push(unknown('周环比', `基线快照 ${snapshot.file} 与当前商机表没有可比较的商机（0 单），无法判断金额与阶段是否变化`, '核对快照与商机表是否同一批商机'))
  }
  return {
    available: true,
    baselineFile: snapshot.file,
    baselineCapturedAt: snapshot.capturedAt,
    changes,
    comparedCount,
  }
}

export interface ComputeOverviewOptions {
  readonly asOf: string
  readonly quarter?: string
  readonly snapshot?: SnapshotRecord | null
  readonly snapshotReason?: string
}

export interface RunOverviewOptions {
  readonly asOf?: string
  readonly quarter?: string
  /** Reuse one `loadWorkspaceLedger()` read for this whole-overview view. */
  readonly ledger?: WorkspaceLedger
}

export function computeOverview(
  context: Pick<LoadedContext, 'tables' | 'rules' | 'sources'> & { readonly rulesInfo?: LoadedContext['rulesInfo'] },
  options: ComputeOverviewOptions,
) {
  const asOf = normalizeAsOf(options.asOf)
  const quarterInfo = parseQuarter(options.quarter ?? quarterOfDate(asOf).label)
  const { targets, opportunities, contracts, receivables } = context.tables
  const rules = context.rules
  const snapshot = options.snapshot ?? null
  const unknowns: OverviewUnknown[] = []

  let targetCents: number | null = null
  let targetEvidence: EvidenceLike[] = []
  if (targets.status !== 'read') {
    unknowns.push(unknown('本季目标', `未读到 ${targets.file}：${targets.reason}`, '补充季度目标'))
  } else {
    const matching = targets.rows.filter((record: TableRowRecord) => record.fields.quarter === quarterInfo.label)
    if (matching.length === 0) {
      unknowns.push(unknown('本季目标', `${targets.file} 中没有 ${quarterInfo.label} 的目标`, '补充本季目标'))
    } else {
      if (matching.length > 1) {
        unknowns.push(unknown('本季目标', `${targets.file} 中有 ${matching.length} 行 ${quarterInfo.label} 目标；只取第一行`, '确认目标行是否重复'))
      }
      const amount = parseMoneyToCents(matching[0].fields.target)
      if (amount.ok && amount.value !== undefined) {
        targetCents = Number(amount.value)
        targetEvidence = [tableEvidence(targets, matching[0], { columns: ['季度', '目标金额'] })]
      } else if (!amount.ok) {
        unknowns.push(unknown('本季目标', `目标金额无法解析：${amount.reason}`, '核对目标表'))
      }
    }
  }

  const contractsResult = parseContracts(contracts, quarterInfo)
  const signedCents = contracts.status === 'read' ? contractsResult.signedCents : null
  if (contracts.status !== 'read') {
    unknowns.push(unknown('已签金额', `未读到 ${contracts.file}：${contracts.reason}`, '补充合同表'))
  } else {
    if (contractsResult.duplicates.length > 0) {
      unknowns.push(unknown('合同表', `合同表有重复合同ID：${contractsResult.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicateRow} 行与第 ${item.firstRow} 行重复，保留第 ${item.firstRow} 行）`).join('；')}`, '核对重复合同ID'))
    }
    if (contractsResult.overflow) {
      unknowns.push(unknown('已签金额', '合同表金额合计超出安全整数范围', '核对合同表金额'))
    } else if (contractsResult.problems.length > 0) {
      unknowns.push(unknown('已签金额', `合同表有 ${contractsResult.problems.length} 行无法解析：${contractsResult.problems.slice(0, 3).join('；')}`, '核对合同表相关行'))
    }
  }

  let parsedOpportunities: readonly ParsedOpportunityRecord[] = []
  let opportunityProblems: string[] = []
  if (opportunities.status === 'read') {
    const oppSummary = summarizeOpportunityRecords(opportunities.rows, rules)
    parsedOpportunities = oppSummary.unique
    if (oppSummary.duplicates.length > 0) {
      unknowns.push(unknown('商机表', `商机表有重复商机ID：${oppSummary.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicate.record.rowNumber} 行与第 ${item.first.record.rowNumber} 行重复，保留第 ${item.first.record.rowNumber} 行）`).join('；')}`, '核对重复商机ID'))
    }
    opportunityProblems = oppSummary.allProblemRows
      .map((item) => `第 ${item.record.rowNumber} 行：${item.errors.join('、')}`)
    if (opportunityProblems.length > 0) {
      unknowns.push(unknown('在途商机', `商机表有 ${opportunityProblems.length} 行无法完整解析：${opportunityProblems.slice(0, 3).join('；')}`, '核对商机表相关行'))
    }
  } else {
    unknowns.push(unknown('高置信在途', `未读到 ${opportunities.file}：${opportunities.reason}`, '补充商机表'))
  }

  const threshold = rules.highConfidenceMinBps
  let highConfidenceBig = 0n
  let highConfidencePartial = opportunityProblems.length > 0
  const highConfidenceEvidence: EvidenceLike[] = []
  const coverageCandidates: Array<ParsedOpportunityRecord & { readonly amountCents: number; readonly probabilityBps: number }> = []
  for (const parsed of parsedOpportunities) {
    if (parsed.errors.length > 0 || parsed.probabilityBps === null || parsed.amountCents === null || parsed.amountCents === undefined || parsed.expectedCloseMs === null) continue
    if (parsed.probabilityBps <= 0 || parsed.probabilityBps >= 10000) continue
    if (!isInQuarter(parsed.expectedCloseMs, quarterInfo)) continue
    if (parsed.probabilityBps >= threshold) {
      highConfidenceBig += BigInt(parsed.amountCents)
      highConfidenceEvidence.push(tableEvidence(opportunities, parsed.record, { columns: ['商机ID', '商机名称', '金额', '阶段'] }))
    } else {
      coverageCandidates.push(parsed as ParsedOpportunityRecord & { readonly amountCents: number; readonly probabilityBps: number })
    }
  }
  coverageCandidates.sort((a, b) => b.amountCents - a.amountCents || a.id.localeCompare(b.id))

  const highConfidenceCents = opportunities.status === 'read' ? safeNumber(highConfidenceBig) : null
  if (opportunities.status === 'read' && highConfidenceCents === null) {
    highConfidencePartial = true
    unknowns.push(unknown('高置信在途', '高置信在途金额合计超出安全整数范围', '核对商机金额'))
  }

  let gapCents: number | null = null
  if (targetCents !== null && signedCents !== null && highConfidenceCents !== null) {
    gapCents = safeNumber(BigInt(targetCents) - BigInt(signedCents) - BigInt(highConfidenceCents))
    if (gapCents === null) unknowns.push(unknown('缺口', '缺口金额超出安全整数范围', '核对目标、已签和在途金额'))
  }

  const topDeals = []
  if (gapCents !== null && gapCents > 0) {
    for (const candidate of coverageCandidates.slice(0, 3)) {
      let missingCondition = candidate.missingCondition
      if (missingCondition.trim() === '') {
        missingCondition = '未登记补齐条件（待核实）'
        unknowns.push(unknown(`${candidate.id} 补齐条件`, '商机表的「还差什么」为空', '向负责人确认还差什么'))
      }
      topDeals.push({
        opportunityId: candidate.id,
        name: candidate.name,
        amountCents: candidate.amountCents,
        stage: candidate.stage,
        probabilityBps: candidate.probabilityBps,
        missingCondition,
        evidence: [tableEvidence(opportunities, candidate.record, { columns: ['商机ID', '商机名称', '金额', '阶段', '还差什么'] })],
      })
    }
    if (coverageCandidates.length === 0) {
      unknowns.push(unknown('缺口补救', '本季没有被判为低置信的在途候选，缺口没有可依赖的补救单', '补充在途商机或调整目标'))
    } else if (topDeals.length > 0) {
      const topSum = safeNumber(topDeals.reduce((sum, deal) => sum + BigInt(deal.amountCents), 0n))
      if (topSum === null) {
        unknowns.push(unknown('缺口补救', '候选商机金额合计超出安全整数范围', '核对候选商机金额'))
      } else if (topSum < gapCents) {
        unknowns.push(unknown('缺口补救', `按金额排序的前 ${topDeals.length} 单合计 ${formatCents(topSum)}，仍小于缺口 ${formatCents(gapCents)}`, '补充更多候选或调整目标'))
      }
    }
  }

  const weekOverWeek = weeklyChanges(parsedOpportunities, opportunities, snapshot, asOf, unknowns, options.snapshotReason ?? '')
  if (!weekOverWeek.available) {
    unknowns.push(unknown('周环比', weekOverWeek.reason ?? '周环比不可用', '每周固定记录一份快照'))
  }

  const collections: CollectionsResult = parseReceivables(
    receivables,
    contractsResult.customerById,
    contractsResult.knownContractIds,
    quarterInfo,
    asOf,
  )
  if (!collections.available) {
    unknowns.push(unknown('回款计划', collections.reason, '补充回款计划'))
  } else {
    if (collections.partial) {
      const detail = collections.problems.length > 0 ? `：${collections.problems.slice(0, 3).join('；')}` : ''
      unknowns.push(unknown('回款计划', `回款计划有无法解析或无效的行，已跳过${detail}`, '核对回款计划相关行'))
    }
    for (const opWarn of collections.overpaidWarnings) {
      unknowns.push(unknown('回款计划', opWarn, '核对回款计划与到账流水'))
    }
    if (collections.unmatchedContractIds.length > 0) {
      unknowns.push(unknown(
        '回款计划',
        `回款计划存在未匹配已签合同的记录：${collections.unmatchedContractIds.slice(0, 5).join('、')}`,
        '补齐合同表或核对回款计划合同ID',
      ))
    }
  }
  const recon = parseArReconciliation(context.tables.arReconciliation, quarterInfo.label)
  if (context.tables.arReconciliation && context.tables.arReconciliation.status !== 'read'
    && context.tables.arReconciliation.status !== 'missing') {
    unknowns.push(unknown('财务应收对账',
      `未读到 ${context.tables.arReconciliation.file}：${context.tables.arReconciliation.reason ?? '未知原因'}`,
      '核对财务应收对账表'))
  }
  if (recon.available || recon.partial) {
    collections.reconciliation = recon
    if (recon.partial) {
      unknowns.push(unknown('财务应收对账', '财务/应收对账表有无法解析的行，已跳过', '核对财务应收对账表'))
    }
  }
  const thresholdPreviewPool = opportunities.status === 'read'
    ? parsedOpportunities
      .filter((item) => item.errors.length === 0)
      .map((item) => ({
        expectedCloseDate: item.record.fields.expectedClose,
        stage: item.stage,
        amountCents: item.amountCents,
      }))
    : null

  const figureConfidence = {
    target: targetCents === null ? '缺失' : '已证实',
    signed: signedCents === null ? '缺失' : signedConfidence(contractsResult.partial),
    highConfidence: highConfidenceCents === null ? '缺失' : highConfidencePartial ? '推断' : '推断',
    gap: gapCents === null ? '缺失' : '推断',
  }
  const figureConfidenceCode: {
    readonly target: ConfidenceCode
    readonly signed: ConfidenceCode
    readonly highConfidence: ConfidenceCode
    readonly gap: ConfidenceCode
  } = {
    target: confidenceToCode(figureConfidence.target),
    signed: confidenceToCode(figureConfidence.signed),
    highConfidence: confidenceToCode(figureConfidence.highConfidence),
    gap: confidenceToCode(figureConfidence.gap),
  }
  const confidence = gapCents === null ? '缺失' : '推断'
  const confidenceCode: ConfidenceCode = confidenceToCode(confidence)

  let headline
  if (gapCents === null) {
    const missing = []
    if (targetCents === null) missing.push('目标')
    if (signedCents === null) missing.push('已签')
    if (highConfidenceCents === null) missing.push('高置信在途')
    if (targetCents !== null && signedCents !== null && highConfidenceCents !== null) missing.push('缺口')
    headline = `本季缺口暂时算不出来：缺少${missing.join('、')}。`
  } else if (gapCents > 0 && targetCents !== null && signedCents !== null && highConfidenceCents !== null) {
    const names = topDeals.map((deal) => deal.name).join('、')
    headline = `本季目标 ${formatCents(targetCents)}；已签 ${formatCents(signedCents)}，高置信在途 ${formatCents(highConfidenceCents)}，缺口 ${formatCents(gapCents)}。`
      + (topDeals.length > 0 ? `缺口候选（按金额，不代表最终会签）：${names}。` : '目前没有可依赖的补口单。')
  } else if (gapCents === 0 && targetCents !== null) {
    headline = `本季目标 ${formatCents(targetCents)} 已刚好被已签与高置信在途覆盖。`
  } else if (targetCents !== null && signedCents !== null && highConfidenceCents !== null) {
    headline = `本季目标 ${formatCents(targetCents)}；已签 ${formatCents(signedCents)}，高置信在途 ${formatCents(highConfidenceCents)}，已覆盖并多出 ${formatCents(-gapCents)}。`
  } else {
    headline = '本季缺口暂时算不出来。'
  }

  const assumptions = [
    `季度：${quarterInfo.label}；已签按签约日在本季的合同统计。`,
    `高置信在途：预计签约日在本季且阶段概率 ≥ ${threshold} bps 的在途商机金额，属于推断。`,
    `缺口 = 本季目标 - 已签 - 高置信在途。`,
    `阶段概率（bps）：${Object.entries(rules.stageProbabilitiesBps).map(([stage, bps]) => `${stage}=${bps}`).join('，')}`,
  ]
  const assumptionMessages: readonly StructuredMessage<AssumptionMessageCode>[] = [
    structuredMessage('assumption.overview.quarter', { quarter: quarterInfo.label }),
    structuredMessage('assumption.overview.highConfidence', { thresholdBps: threshold }),
    structuredMessage('assumption.overview.gapFormula'),
    structuredMessage('assumption.overview.stageProbabilities', {
      entries: Object.entries(rules.stageProbabilitiesBps).map(([stage, bps]) => ({ stage, bps })),
    }),
  ]

  return {
    question: '钱够不够',
    asOf,
    quarter: quarterInfo.label,
    headline,
    confidence,
    confidenceCode,
    figures: {
      targetCents,
      signedCents,
      highConfidenceCents,
      gapCents,
      confidence: figureConfidence,
      confidenceCode: figureConfidenceCode,
    },
    figureEvidence: {
      target: targetEvidence,
      signed: contractsResult.evidence,
      highConfidence: highConfidenceEvidence,
      gap: [],
    },
    gapCoverage: {
      neededCents: gapCents !== null && gapCents > 0 ? gapCents : 0,
      deals: topDeals,
      candidateCount: coverageCandidates.length,
    },
    weekOverWeek,
    collections,
    thresholdPreviewPool,
    unknowns,
    assumptions,
    assumptionMessages,
    sources: context.sources,
  }
}

export async function runOverview(rootDir: string, options: RunOverviewOptions = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : parseQuarter(options.quarter).label
  if (options.ledger !== undefined) {
    if (resolve(options.ledger.rootDir) !== resolve(rootDir)) {
      throw new Error('runOverview: preloaded ledger rootDir 与 rootDir 不一致')
    }
    if (options.ledger.asOf !== asOf) throw new Error('runOverview: preloaded ledger asOf 与 options.asOf 不一致')
    if (options.ledger.quarter.label !== quarter) throw new Error('runOverview: preloaded ledger quarter 与 options.quarter 不一致')
  }
  const context = options.ledger !== undefined
    ? sliceLoadedContext(options.ledger.context, ['targets', 'opportunities', 'contracts', 'receivables', 'arReconciliation'])
    : await loadContext(rootDir, ['targets', 'opportunities', 'contracts', 'receivables', 'arReconciliation'])
  const snapshotInput = options.ledger?.snapshotLoaded === true
    ? { snapshot: options.ledger.snapshot, skipped: options.ledger.snapshotSkipped, snapshotReason: options.ledger.snapshotReason }
    : await (async () => {
      const { snapshot, skipped, reason: snapshotReason } = await latestSnapshotBefore(rootDir, asOf)
      return { snapshot, skipped, snapshotReason }
    })()
  const { snapshot, skipped, snapshotReason } = snapshotInput
  const computed = computeOverview(context, { asOf, quarter, snapshot, ...(snapshotReason === undefined ? {} : { snapshotReason }) })
  // Optional dual-book table: keep a missing file silent, but keep real read errors visible.
  let sources: { read: TableSourceEntry[]; skipped: TableSourceEntry[] } = context.tables.arReconciliation?.status === 'missing'
    ? {
      read: [...context.sources.read],
      skipped: context.sources.skipped.filter((item) => !String(item.file ?? '').startsWith('财务/应收对账.')),
    }
    : { read: [...context.sources.read], skipped: [...context.sources.skipped] }
  if (snapshot !== null) {
    sources = {
      read: [...sources.read, sourceOfSnapshot(snapshot)],
      skipped: sources.skipped,
    }
  }
  for (const item of skipped) {
    sources.skipped.push({ file: item.file, kind: 'snapshot', reason: item.reason })
  }
  return {
    ...computed,
    sources,
    rulesSource: context.rulesInfo.source,
    rulesWarnings: context.rulesInfo.warnings,
  }
}
