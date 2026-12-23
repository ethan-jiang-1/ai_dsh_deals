import { loadContext } from './data.ts'
import { daysBetween, parseIsoDate, isInQuarter, normalizeAsOf, parseQuarter, quarterOfDate } from './dates.ts'
import { tableEvidence, snapshotEvidence } from './evidence.ts'
import { formatCents, mulDivRound, parseMoneyToCents } from './money.ts'
import { dedupeById, parseOpportunityRecord } from './records.ts'
import { latestSnapshotBefore, sourceOfSnapshot } from './snapshot.ts'
import { compareNullableNumericDesc } from './schema-boundary.ts'

function unknown(item: any, reason: any, needed = '') {
  return { item, reason, needed }
}

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function safeNumber(value: any) {
  return value <= MAX_SAFE_BIG && value >= MIN_SAFE_BIG ? Number(value) : null
}

function signedConfidence(partial: any) {
  return partial ? '推断' : '已证实'
}

function parseContracts(table: any, quarter: any) {
  const result = {
    signedCents: null as number | null,
    overflow: false,
    partial: false,
    evidence: [] as any[],
    problems: [] as any[],
    duplicates: [] as Array<{ id: string; firstRow: number; duplicateRow: number }>,
  }
  if (table.status !== 'read') return result
  let signedBig = 0n
  const seenIds = new Map<string, number>()
  for (const record of table.rows) {
    const id = typeof record.fields.id === 'string' ? record.fields.id.trim() : ''
    if (id !== '') {
      const firstRow = seenIds.get(id)
      if (firstRow !== undefined) {
        result.partial = true
        result.duplicates.push({ id, firstRow, duplicateRow: record.rowNumber })
        continue
      }
      seenIds.set(id, record.rowNumber)
    }
    const date = parseIsoDate(record.fields.signedDate)
    const amount = parseMoneyToCents(record.fields.amount)
    if (date === null || !amount.ok) {
      result.partial = true
      result.problems.push((`第 ${record.rowNumber} 行${date === null ? '签约日无效' : ''}${date === null && !amount.ok ? '，' : ''}${!amount.ok ? `合同金额无法解析：${amount.reason}` : ''}` as any))
      continue
    }
    if (!isInQuarter(date, quarter)) continue
    signedBig += BigInt((amount.value as any))
    result.evidence.push((tableEvidence(table, record, { columns: ['合同ID', '签约日', '合同金额'] }) as any))
  }
  result.signedCents = safeNumber(signedBig)
  if (result.signedCents === null) result.overflow = true
  return result
}

function parseReceivables(table: any, contractsTable: any, quarter: any, asOf: any) {
  if (table.status !== 'read') return { available: false, reason: `未读到 ${table.file}：${table.reason}`, rows: [], items: [] }
  const contractCustomerById = new Map<string, string>()
  if (contractsTable?.status === 'read') {
    for (const record of contractsTable.rows) {
      const cid = typeof record.fields.id === 'string' ? record.fields.id.trim() : ''
      if (cid === '') continue
      const label = (record.fields.customer || record.fields.name || cid).trim()
      if (label !== '' && !contractCustomerById.has(cid)) contractCustomerById.set(cid, label)
    }
  }
  let dueBig = 0n
  let receivedBig = 0n
  let outstandingBig = 0n
  let overdueBig = 0n
  let partial = false
  const evidence = []
  const items: any[] = []
  for (const record of table.rows) {
    const dueDate = parseIsoDate(record.fields.dueDate)
    const dueAmount = parseMoneyToCents(record.fields.dueAmount)
    const receivedAmount = parseMoneyToCents(record.fields.receivedAmount)
    if (dueDate === null || !dueAmount.ok || !receivedAmount.ok) {
      partial = true
      continue
    }
    if (!isInQuarter(dueDate, quarter)) continue
    const outstanding = BigInt((dueAmount.value as any)) - BigInt((receivedAmount.value as any))
    const positiveOutstanding = outstanding > 0n ? outstanding : 0n
    const overdue = record.fields.dueDate < asOf && positiveOutstanding > 0n
    dueBig += BigInt((dueAmount.value as any))
    receivedBig += BigInt((receivedAmount.value as any))
    outstandingBig += positiveOutstanding
    if (overdue) overdueBig += positiveOutstanding
    const rowEvidence = tableEvidence(table, record, { columns: ['合同ID', '应回款日', '应回款金额', '已回款金额'] })
    evidence.push(rowEvidence)
    const contractId = typeof record.fields.contractId === 'string' ? record.fields.contractId.trim() : ''
    const customer = contractId !== '' ? (contractCustomerById.get(contractId) ?? contractId) : '未关联客户'
    const rawOverdueDays = overdue ? daysBetween(record.fields.dueDate, asOf) : 0
    const overdueDays = rawOverdueDays === null ? null : rawOverdueDays
    items.push({
      contractId: contractId || null,
      customer,
      dueDate: record.fields.dueDate,
      dueCents: safeNumber(BigInt((dueAmount.value as any))),
      receivedCents: safeNumber(BigInt((receivedAmount.value as any))),
      outstandingCents: safeNumber(positiveOutstanding),
      overdue,
      overdueDays,
      evidence: [rowEvidence],
    })
  }
  const dueCents = safeNumber(dueBig)
  const receivedCents = safeNumber(receivedBig)
  const outstandingCents = safeNumber(outstandingBig)
  const overdueCents = safeNumber(overdueBig)
  if (dueCents === null || receivedCents === null || outstandingCents === null || overdueCents === null) {
    return { available: false, reason: '回款计划金额合计超出安全整数范围', rows: [], items: [] }
  }
  return {
    available: true,
    partial,
    dueCents,
    receivedCents,
    outstandingCents,
    overdueCents,
    evidence,
    items,
  }
}

function parseArReconciliation(table: any, quarterLabel: string) {
  if (!table || table.status !== 'read') return { available: false, items: [], partial: false }
  const items: any[] = []
  let partial = false
  for (const record of table.rows) {
    const period = String(record.fields.period ?? '').trim()
    const sourceSystem = String(record.fields.sourceSystem ?? '').trim()
    const amount = parseMoneyToCents(record.fields.accountingAr)
    if (period === '' || sourceSystem === '' || !amount.ok) {
      partial = true
      continue
    }
    if (period !== quarterLabel) continue
    items.push({
      period,
      sourceSystem,
      accountingArCents: safeNumber(BigInt((amount.value as any))),
      note: String(record.fields.note ?? '').trim(),
      evidence: [tableEvidence(table, record, { columns: ['期间', '来源系统', '会计应收余额', '备注'] })],
    })
  }
  return { available: items.length > 0, items, partial }
}

function weeklyChanges(parsedOpportunities: any, opportunitiesTable: any, snapshot: any, asOf: any, unknowns: any[] = [], snapshotReason = '') {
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
  const changes = []
  let comparedCount = 0
  for (const opportunity of parsedOpportunities) {
    const previous = snapshot.entries[opportunity.id]
    if (previous === undefined) continue
    comparedCount += 1
    if (opportunity.amountCents !== null && previous.amountCents !== opportunity.amountCents) {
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
    const aWeight = a.field === '金额' && typeof a.deltaCents === 'number' && Number.isFinite(a.deltaCents)
      ? Math.abs(a.deltaCents)
      : null
    const bWeight = b.field === '金额' && typeof b.deltaCents === 'number' && Number.isFinite(b.deltaCents)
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

/**
 * Compute M1 from already-loaded tables. Kept free of I/O so the arithmetic and
 * missing-data behavior can be tested directly.
 *
 * @param {{ tables: Record<string, any>, rules: any, sources: { read: any[], skipped: any[] } }} context
 * @param {{ asOf: string, quarter: string, snapshot?: any }} options
 */
export function computeOverview(context: any, options: any): any {
  const asOf = normalizeAsOf(options.asOf)
  const quarterInfo = parseQuarter(options.quarter ?? quarterOfDate(asOf).label)
  const { targets, opportunities, contracts, receivables } = context.tables
  const rules = context.rules
  const snapshot = options.snapshot ?? null
  const unknowns = []

  let targetCents = null
  let targetEvidence: any[] = []
  if (targets.status !== 'read') {
    unknowns.push(unknown('本季目标', `未读到 ${targets.file}：${targets.reason}`, '补充季度目标'))
  } else {
    const matching = targets.rows.filter((record: any) => record.fields.quarter === quarterInfo.label)
    if (matching.length === 0) {
      unknowns.push(unknown('本季目标', `${targets.file} 中没有 ${quarterInfo.label} 的目标`, '补充本季目标'))
    } else {
      if (matching.length > 1) {
        unknowns.push(unknown('本季目标', `${targets.file} 中有 ${matching.length} 行 ${quarterInfo.label} 目标；只取第一行`, '确认目标行是否重复'))
      }
      const amount = parseMoneyToCents(matching[0].fields.target)
      if (amount.ok) {
        targetCents = amount.value
        targetEvidence = [tableEvidence(targets, matching[0], { columns: ['季度', '目标金额'] })]
      } else {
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

  let parsedOpportunities = []
  let opportunityProblems = []
  if (opportunities.status === 'read') {
    const parsedAll = opportunities.rows.map((record: any) => parseOpportunityRecord(record, rules))
    const deduped = dedupeById(parsedAll)
    parsedOpportunities = deduped.unique
    if (deduped.duplicates.length > 0) {
      unknowns.push(unknown('商机表', `商机表有重复商机ID：${deduped.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicate.record.rowNumber} 行与第 ${item.first.record.rowNumber} 行重复，保留第 ${item.first.record.rowNumber} 行）`).join('；')}`, '核对重复商机ID'))
    }
    opportunityProblems = parsedOpportunities
      .filter((item) => item.errors.length > 0)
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
  const highConfidenceEvidence = []
  const coverageCandidates = []
  for (const parsed of parsedOpportunities) {
    if (parsed.errors.length > 0) continue
    if (parsed.probabilityBps <= 0 || parsed.probabilityBps >= 10000) continue
    if (!isInQuarter(parsed.expectedCloseMs, quarterInfo)) continue
    if (parsed.probabilityBps >= threshold) {
      highConfidenceBig += BigInt(parsed.amountCents)
      highConfidenceEvidence.push(tableEvidence(opportunities, parsed.record, { columns: ['商机ID', '商机名称', '金额', '阶段'] }))
    } else {
      coverageCandidates.push(parsed)
    }
  }
  coverageCandidates.sort((a, b) => b.amountCents - a.amountCents || a.id.localeCompare(b.id))

  const highConfidenceCents = opportunities.status === 'read' ? safeNumber(highConfidenceBig) : null
  if (opportunities.status === 'read' && highConfidenceCents === null) {
    highConfidencePartial = true
    unknowns.push(unknown('高置信在途', '高置信在途金额合计超出安全整数范围', '核对商机金额'))
  }

  let gapCents = null
  if (targetCents !== null && signedCents !== null && highConfidenceCents !== null) {
    gapCents = safeNumber(BigInt((targetCents as any)) - BigInt(signedCents) - BigInt(highConfidenceCents))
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
    unknowns.push(unknown('周环比', weekOverWeek.reason, '每周固定记录一份快照'))
  }

  const collections: any = parseReceivables(receivables, contracts, quarterInfo, asOf)
  if (!collections.available) {
    unknowns.push(unknown('回款计划', collections.reason, '补充回款计划'))
  } else if (collections.partial) {
    unknowns.push(unknown('回款计划', '回款计划有无法解析的行，已跳过', '核对回款计划相关行'))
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
  const confidence = gapCents === null ? '缺失' : '推断'

  let headline
  if (gapCents === null) {
    const missing = []
    if (targetCents === null) missing.push('目标')
    if (signedCents === null) missing.push('已签')
    if (highConfidenceCents === null) missing.push('高置信在途')
    if (targetCents !== null && signedCents !== null && highConfidenceCents !== null) missing.push('缺口')
    headline = `本季缺口暂时算不出来：缺少${missing.join('、')}。`
  } else if (gapCents > 0) {
    const names = topDeals.map((deal) => deal.name).join('、')
    headline = `本季目标 ${formatCents((targetCents as any))}；已签 ${formatCents((signedCents as any))}，高置信在途 ${formatCents((highConfidenceCents as any))}，缺口 ${formatCents(gapCents)}。`
      + (topDeals.length > 0 ? `缺口候选（按金额，不代表最终会签）：${names}。` : '目前没有可依赖的补口单。')
  } else if (gapCents === 0) {
    headline = `本季目标 ${formatCents((targetCents as any))} 已刚好被已签与高置信在途覆盖。`
  } else {
    headline = `本季目标 ${formatCents((targetCents as any))}；已签 ${formatCents((signedCents as any))}，高置信在途 ${formatCents((highConfidenceCents as any))}，已覆盖并多出 ${formatCents(-gapCents)}。`
  }

  const assumptions = [
    `季度：${quarterInfo.label}；已签按签约日在本季的合同统计。`,
    `高置信在途：预计签约日在本季且阶段概率 ≥ ${threshold} bps 的在途商机金额，属于推断。`,
    `缺口 = 本季目标 - 已签 - 高置信在途。`,
    `阶段概率（bps）：${Object.entries(rules.stageProbabilitiesBps).map(([stage, bps]) => `${stage}=${bps}`).join('，')}`,
  ]

  return {
    question: '钱够不够',
    asOf,
    quarter: quarterInfo.label,
    headline,
    confidence,
    figures: {
      targetCents,
      signedCents,
      highConfidenceCents,
      gapCents,
      confidence: figureConfidence,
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
    sources: context.sources,
  }
}

/**
 * @param {string} rootDir
 * @param {{ asOf?: string, quarter?: string }} [options]
 */
export async function runOverview(rootDir: any, options: any = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : parseQuarter(options.quarter).label
  const context = await loadContext(rootDir, ['targets', 'opportunities', 'contracts', 'receivables', 'arReconciliation'])
  const { snapshot, skipped, reason: snapshotReason } = await latestSnapshotBefore(rootDir, asOf)
  const result = computeOverview(context, { asOf, quarter, snapshot, ...(snapshotReason === undefined ? {} : { snapshotReason }) })
  // Optional dual-book table: keep a missing file silent, but keep real read errors visible.
  if (context.tables.arReconciliation?.status === 'missing') {
    result.sources = {
      read: context.sources.read,
      skipped: context.sources.skipped.filter((item: any) => !String(item.file ?? '').startsWith('财务/应收对账.')),
    }
  }
  result.rulesSource = context.rulesInfo.source
  result.rulesWarnings = context.rulesInfo.warnings
  if (snapshot !== null) {
    result.sources = {
      read: [...result.sources.read, sourceOfSnapshot(snapshot)],
      skipped: result.sources.skipped,
    }
  }
  for (const item of skipped) {
    result.sources.skipped.push({ file: item.file, kind: 'snapshot', reason: item.reason })
  }
  return result
}
