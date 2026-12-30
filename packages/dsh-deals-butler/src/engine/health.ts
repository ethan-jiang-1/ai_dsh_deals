import { resolve } from 'node:path'
import { L1_DIR, loadL1Sources } from './l1.ts'
import { DAY_MS, daysBetween, normalizeAsOf, parseIsoDate } from './dates.ts'
import {
  confidenceToCode,
  healthToCode,
  riskStateToCode,
  structuredMessage,
  type AssumptionMessageCode,
  type ConfidenceCode,
  type HealthCode,
  type RiskDetailMessageCode,
  type RiskStateCode,
  type StructuredMessage,
} from './i18n-codes.ts'
import { createEvidenceChecker, documentEvidence, snapshotEvidence, tableEvidence, type EvidenceLike, type LoadedContext, type LoadedTable, type TableRowRecord, type TableSourceEntry } from './ledger/evidence.ts'
import { loadContext, loadHybridIntakeConfig, sliceLoadedContext } from './ledger/context.ts'
import { type WorkspaceLedger } from './ledger/workspace.ts'
import { parseInteractionRecord, parseSignalRecord, summarizeOpportunityRecords, type ParsedOpportunityRecord } from './ledger/contract.ts'
import { formatBps, formatCents } from './money.ts'
import { roundedDivBig } from './quote-core.ts'
import { RISK_LABELS } from './risks.ts'
import { REMOTE_CACHE_L1_DIR, type RemoteProvenanceHeader } from './remote-cache-core.ts'
import { latestSnapshotBefore, sourceOfSnapshot } from './snapshot.ts'

export { RISK_LABELS } from './risks.ts'

import type { SnapshotRecord } from './snapshot.ts'

const COMPETITOR_TYPES = new Set(['竞品提及', '比价'])

interface HealthTable extends LoadedTable {
  readonly csvError?: boolean
  readonly csvFile?: string
  readonly csvErrorReason?: string
}

interface HealthUnknown {
  readonly item: string
  readonly reason: string
  readonly needed: string
}

interface HealthRisk {
  readonly id: keyof typeof RISK_LABELS
  readonly label: string
  readonly state: '已发现' | '未见异常' | '待核实'
  readonly stateCode: RiskStateCode
  readonly detail: string
  readonly detailMessage?: StructuredMessage<RiskDetailMessageCode>
  readonly confidence?: string
  readonly confidenceCode?: ConfidenceCode
  readonly reasoning?: string
  readonly evidence?: readonly EvidenceLike[]
}

type ParsedOpportunity = ParsedOpportunityRecord
type ParsedInteraction = ReturnType<typeof parseInteractionRecord>
type ParsedSignal = ReturnType<typeof parseSignalRecord>
type EvidenceChecker = ReturnType<typeof createEvidenceChecker>

function mergeL1Table(base: LoadedTable, l1Rows: readonly TableRowRecord[]): HealthTable {
  const baseRead = base.status === 'read'
  const csvError = base.status === 'error'
  return {
    ...base,
    status: 'read',
    rows: baseRead ? [...base.rows, ...l1Rows] : [...l1Rows],
    ...(baseRead ? {} : { file: L1_DIR, reason: undefined }),
    ...(csvError ? { csvError: true, csvFile: base.file, csvErrorReason: base.reason } : {}),
  }
}

function unknown(item: string, reason: string, needed = ''): HealthUnknown {
  return { item, reason, needed }
}

function risk(
  id: keyof typeof RISK_LABELS,
  state: HealthRisk['state'],
  detail: string,
  extra: Partial<Omit<HealthRisk, 'id' | 'label' | 'state' | 'stateCode' | 'detail' | 'confidenceCode'>> = {},
): HealthRisk {
  return {
    id,
    label: RISK_LABELS[id],
    state,
    stateCode: riskStateToCode(state),
    ...extra,
    ...(extra.confidence !== undefined ? { confidenceCode: confidenceToCode(extra.confidence) } : {}),
    detail,
  }
}

async function verifiedEvidence(
  checker: EvidenceChecker,
  source: ParsedInteraction | ParsedSignal,
  { recordedIn = null }: { readonly recordedIn?: TableRowRecord | null } = {},
) {
  const check = await checker.check({ file: source.sourceFile, excerpt: source.excerpt })
  const origin = source.record?.fields?.origin
  const sourceType = source.record?.fields?.sourceType
  const isRemoteDoc = source.sourceFile.startsWith(`${REMOTE_CACHE_L1_DIR}/`) || origin === 'remote-l1'
  const recordProv = (source.record as { readonly provenanceHeader?: RemoteProvenanceHeader } | undefined)?.provenanceHeader
  const baseDoc = documentEvidence({
    file: source.sourceFile,
    locator: source.locator,
    excerpt: source.excerpt,
    verified: check.verified,
    ...(check.reason === undefined ? {} : { reason: check.reason }),
  })
  const evidence = isRemoteDoc
    ? {
        ...baseDoc,
        kind: 'remote-document' as const,
        locatorMeta: {
          kind: 'remote-excerpt' as const,
          file: source.sourceFile,
          provider: recordProv?.providerLabel ?? '云端只读缓存',
          remoteKind: 'remote-document' as const,
          ...(recordProv?.sourceUri ? { sourceUri: recordProv.sourceUri } : {}),
          ...(recordProv?.fetchedAt ? { fetchedAt: recordProv.fetchedAt } : {}),
        },
        provenanceHeader: recordProv ?? {
          providerLabel: '云端只读缓存',
          fetchedAt: source.date,
          readOnlyVerified: false,
          untrustedExternal: true as const,
        },
        ...(typeof origin === 'string' ? { origin } : {}),
        ...(typeof sourceType === 'string' ? { sourceType } : {}),
      }
    : {
        ...baseDoc,
        ...(typeof origin === 'string' ? { origin } : {}),
        ...(typeof sourceType === 'string' ? { sourceType } : {}),
      }
  return {
    evidence,
    verified: check.verified,
    reason: check.reason,
    tableRecord: recordedIn,
  }
}

async function evaluateStagnation({ opportunity, interactions, interactionTableRead, interactionCsvError, interactionCsvErrorReason, checker, rules, asOf }: {
  readonly opportunity: ParsedOpportunity
  readonly interactions: readonly ParsedInteraction[]
  readonly interactionTableRead: boolean
  readonly interactionCsvError: boolean
  readonly interactionCsvErrorReason?: string
  readonly checker: EvidenceChecker
  readonly rules: LoadedContext['rules']
  readonly asOf: string
}) {
  if (!interactionTableRead) {
    return risk('stagnation', '待核实', '没有读到互动态，无法判断实质接触是否停滞。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.noTable'),
    })
  }
  if (interactionCsvError) {
    return risk('stagnation', '待核实', `互动态 CSV 读取失败（${interactionCsvErrorReason || '无法解析'}），可能包含更晚的实质接触，无法判断是否停滞。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.csvError'),
    })
  }
  const unattributed = interactions.filter((item) => item.errors.length > 0 && item.oppId === '')
  if (unattributed.length > 0) {
    return risk('stagnation', '待核实', `互动态有 ${unattributed.length} 行无法归属到商机（缺少商机ID），可能包含更晚的实质接触，无法判断是否停滞。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.unattributed', { count: unattributed.length }),
    })
  }
  const own = interactions.filter((item) => item.oppId === opportunity.id)
  if (own.some((item) => item.errors.length > 0)) {
    return risk('stagnation', '待核实', '互动态中有本商机的记录无法解析（日期或商机ID）。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.malformedOwn'),
    })
  }
  if (own.some((item) => item.substantive === null)) {
    return risk('stagnation', '待核实', '互动态中有本商机的记录没有写明「是否实质」。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.missingSubstantive'),
    })
  }
  const asOfMs = parseIsoDate(asOf)
  const substantive = own.filter((item) => item.substantive === true && item.dateMs !== null && asOfMs !== null && item.dateMs <= asOfMs)
  if (substantive.length === 0) {
    return risk('stagnation', '待核实', '互动态中没有本商机的实质接触记录。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.noSubstantive'),
    })
  }
  const latest = substantive.sort((a, b) => (b.dateMs ?? 0) - (a.dateMs ?? 0) || b.record.rowNumber - a.record.rowNumber)[0]
  const checked = await verifiedEvidence(checker, latest)
  if (!checked.verified) {
    return risk('stagnation', '待核实', `最近一次实质接触的出处未通过校验：${checked.reason}。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.evidenceUnverified'),
      evidence: [checked.evidence],
    })
  }
  const days = daysBetween(latest.date, asOf)
  const threshold = rules.risk.stagnationDays
  if (days === null) {
    return risk('stagnation', '待核实', `最近一次实质接触日期（${latest.date}）或基准日（${asOf}）无法计算间隔天数。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.stagnation.malformedOwn'),
      evidence: [checked.evidence],
    })
  }
  const detail = `最近一次实质接触在 ${latest.date}，距 ${asOf} 已 ${days} 天（阈值 ${threshold} 天）。`
  const detailMessage = structuredMessage('risk.detail.stagnation.contactDays', {
    date: latest.date,
    asOf,
    days,
    threshold,
  })
  if (days > threshold) {
    return risk('stagnation', '已发现', detail, {
      confidence: '推断',
      detailMessage,
      reasoning: '最近一次标为实质接触的日期已超过停滞阈值。',
      evidence: [checked.evidence],
    })
  }
  return risk('stagnation', '未见异常', detail, { confidence: '推断', detailMessage, evidence: [checked.evidence] })
}

async function evaluateSignalRisk({ opportunity, signals, malformedSignals, signalsRead, signalsCsvError, signalsCsvErrorReason, checker, label, windowDays, asOfMs, matchTypes, detailPrefix }: {
  readonly opportunity: ParsedOpportunity
  readonly signals: readonly ParsedSignal[]
  readonly malformedSignals: readonly ParsedSignal[]
  readonly signalsRead: boolean
  readonly signalsCsvError: boolean
  readonly signalsCsvErrorReason?: string
  readonly checker: EvidenceChecker
  readonly label: { readonly id: 'competitor' | 'keyContact' }
  readonly windowDays: number
  readonly asOfMs: number | null
  readonly matchTypes: ReadonlySet<string>
  readonly detailPrefix: string
}) {
  if (!signalsRead || asOfMs === null) {
    return risk(label.id, '待核实', '没有读到信号表，无法核对该类风险。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.signal.noTable'),
    })
  }
  const malformedRelevant = malformedSignals.filter((signal) => signal.type === '' || matchTypes.has(signal.type))
  const cutoff = asOfMs - windowDays * DAY_MS
  const candidates = signals
    .filter((signal) => signal.oppId === opportunity.id
      && signal.errors.length === 0
      && matchTypes.has(signal.type)
      && signal.dateMs !== null
      && signal.dateMs >= cutoff
      && signal.dateMs <= asOfMs)
    .sort((a, b) => (b.dateMs ?? 0) - (a.dateMs ?? 0) || b.record.rowNumber - a.record.rowNumber)
  if (candidates.length === 0) {
    if (signalsCsvError) {
      return risk(label.id, '待核实', `${detailPrefix}；信号表 CSV 读取失败（${signalsCsvErrorReason || '无法解析'}），无法判断是否没有该类信号。`, {
        confidence: '缺失',
        detailMessage: structuredMessage('risk.detail.signal.csvError', { riskId: label.id }),
      })
    }
    if (malformedRelevant.length > 0) {
      return risk(label.id, '待核实', `${detailPrefix}；信号表有 ${malformedRelevant.length} 条相关记录无法解析，无法判断是否没有该类信号。`, {
        confidence: '缺失',
        detailMessage: structuredMessage('risk.detail.signal.malformed', { riskId: label.id, count: malformedRelevant.length }),
      })
    }
    return risk(label.id, '未见异常', `${detailPrefix}；已读信号表的最近 ${windowDays} 天未见对应信号。`, {
      confidence: '推断',
      detailMessage: structuredMessage('risk.detail.signal.none', { riskId: label.id, windowDays }),
    })
  }
  const verified: Array<{ signal: ParsedSignal; evidence: EvidenceLike; verified: boolean; reason?: string }> = []
  const unverified: Array<{ signal: ParsedSignal; evidence: EvidenceLike; verified: boolean; reason?: string }> = []
  for (const signal of candidates) {
    const checked = await verifiedEvidence(checker, signal)
    if (checked.verified) verified.push({ signal, ...checked })
    else unverified.push({ signal, ...checked })
  }
  if (signalsCsvError) {
    return risk(label.id, '待核实', `${detailPrefix}；信号表 CSV 读取失败（${signalsCsvErrorReason || '无法解析'}），无法确认完整信号。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.signal.csvError', { riskId: label.id }),
      ...(verified.length > 0
        ? { evidence: verified.map((item) => item.evidence) }
        : unverified.length > 0 ? { evidence: unverified.map((item) => item.evidence) } : {}),
    })
  }
  if (malformedRelevant.length > 0) {
    return risk(label.id, '待核实', `${detailPrefix}：信号表有 ${malformedRelevant.length} 条相关记录无法解析，无法确定是否没有该类信号。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.signal.malformed', { riskId: label.id, count: malformedRelevant.length }),
      ...(verified.length > 0
        ? { evidence: verified.map((item) => item.evidence) }
        : unverified.length > 0 ? { evidence: unverified.map((item) => item.evidence) } : {}),
    })
  }
  if (verified.length > 0) {
    const details = verified.map(({ signal }) => `${signal.date} ${signal.type}`).join('；')
    return risk(label.id, '已发现', `${detailPrefix}：${details}。`, {
      confidence: '已证实',
      detailMessage: structuredMessage('risk.detail.signal.found', {
        riskId: label.id,
        items: verified.map(({ signal }) => ({ date: signal.date, typeCode: signal.typeCode })),
      }),
      evidence: verified.map((item) => item.evidence),
    })
  }
  const malformedNote = malformedRelevant.length > 0 ? `；另有 ${malformedRelevant.length} 条相关记录无法解析` : ''
  return risk(label.id, '待核实', `${detailPrefix}：有 ${candidates.length} 条候选信号，但原文未通过校验（${unverified[0]?.reason ?? '未知原因'}）${malformedNote}。`, {
    confidence: '缺失',
    detailMessage: structuredMessage('risk.detail.signal.unverified', { riskId: label.id, count: candidates.length }),
    evidence: unverified.map((item) => item.evidence),
  })
}

async function evaluatePromiseBubble({ opportunity, signals, malformedSignals, signalsRead, signalsCsvError, signalsCsvErrorReason, checker, rules, asOf }: {
  readonly opportunity: ParsedOpportunity
  readonly signals: readonly ParsedSignal[]
  readonly malformedSignals: readonly ParsedSignal[]
  readonly signalsRead: boolean
  readonly signalsCsvError: boolean
  readonly signalsCsvErrorReason?: string
  readonly checker: EvidenceChecker
  readonly rules: LoadedContext['rules']
  readonly asOf: string
}) {
  if (!signalsRead) {
    return risk('promiseBubble', '待核实', '没有读到信号表，无法比较承诺与事实进展。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.noTable'),
    })
  }
  if (signalsCsvError) {
    return risk('promiseBubble', '待核实', `信号表 CSV 读取失败（${signalsCsvErrorReason || '无法解析'}），无法完整比较承诺与事实进展。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.csvError'),
    })
  }
  const asOfMs = parseIsoDate(asOf)
  const malformedPromise = malformedSignals.some((signal) => signal.type === '' || signal.type === '销售承诺')
  const malformedFact = malformedSignals.some((signal) => signal.type === '' || signal.type === '事实进展')
  const promises = signals
    .filter((signal) => signal.oppId === opportunity.id && signal.type === '销售承诺' && signal.errors.length === 0 && signal.dateMs !== null && asOfMs !== null && signal.dateMs <= asOfMs)
    .sort((a, b) => (b.dateMs ?? 0) - (a.dateMs ?? 0) || b.record.rowNumber - a.record.rowNumber)
  if (promises.length === 0) {
    if (malformedPromise) {
      return risk('promiseBubble', '待核实', '信号表中有尚未解析清楚的销售承诺记录，无法判断是否存在承诺泡沫。', {
        confidence: '缺失',
        detailMessage: structuredMessage('risk.detail.promise.malformedPromise'),
      })
    }
    return risk('promiseBubble', '未见异常', '已读信号表中未见销售承诺信号。', {
      confidence: '推断',
      detailMessage: structuredMessage('risk.detail.promise.none'),
    })
  }
  if (malformedPromise) {
    return risk('promiseBubble', '待核实', '信号表中有尚未解析清楚的销售承诺记录，可能改变最新承诺，无法判断。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.malformedPromise'),
    })
  }
  const promise = promises[0]
  const promiseCheck = await verifiedEvidence(checker, promise)
  if (!promiseCheck.verified) {
    return risk('promiseBubble', '待核实', `最新销售承诺的出处未通过校验：${promiseCheck.reason}。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.unverifiedPromise'),
      evidence: [promiseCheck.evidence],
    })
  }
  if (malformedFact) {
    return risk('promiseBubble', '待核实', '信号表中有尚未解析清楚的事实进展记录，无法确认承诺之后是否有事实进展。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.malformedFact'),
    })
  }
  const factsAfter = signals
    .filter((signal) => signal.oppId === opportunity.id
      && signal.type === '事实进展'
      && signal.errors.length === 0
      && signal.dateMs !== null
      && promise.dateMs !== null
      && signal.dateMs > promise.dateMs
      && asOfMs !== null
      && signal.dateMs <= asOfMs)
    .sort((a, b) => (b.dateMs ?? 0) - (a.dateMs ?? 0) || b.record.rowNumber - a.record.rowNumber)
  if (factsAfter.length > 0) {
    const fact = factsAfter[0]
    const factCheck = await verifiedEvidence(checker, fact)
    if (factCheck.verified) {
      return risk('promiseBubble', '未见异常', `最新销售承诺（${promise.date}）之后已有事实进展（${fact.date}）。`, {
        confidence: '推断',
        detailMessage: structuredMessage('risk.detail.promise.factAfter', { promiseDate: promise.date, factDate: fact.date }),
        evidence: [promiseCheck.evidence, factCheck.evidence],
      })
    }
    return risk('promiseBubble', '待核实', `承诺之后有事实进展记录，但其原文出处未通过校验：${factCheck.reason}。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.unverifiedFact'),
      evidence: [promiseCheck.evidence, factCheck.evidence],
    })
  }
  const days = daysBetween(promise.date, asOf)
  if (days === null) {
    return risk('promiseBubble', '待核实', `最新销售承诺日期（${promise.date}）或基准日（${asOf}）无法计算间隔天数。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.promise.invalidDate'),
      evidence: [promiseCheck.evidence],
    })
  }
  const contentPreview = promise.content || promise.excerpt.slice(0, 40)
  const detail = `最新销售承诺在 ${promise.date}（「${contentPreview}」），之后未见事实进展；距 ${asOf} 已 ${days} 天（阈值 ${rules.risk.promiseBubbleDays} 天）。`
  const detailMessage = structuredMessage('risk.detail.promise.openDays', {
    date: promise.date,
    preview: contentPreview,
    asOf,
    days,
    threshold: rules.risk.promiseBubbleDays,
  })
  if (days >= rules.risk.promiseBubbleDays) {
    return risk('promiseBubble', '已发现', detail, {
      confidence: '推断',
      detailMessage,
      reasoning: '承诺之后没有事实进展信号，且超过观察窗。',
      evidence: [promiseCheck.evidence],
    })
  }
  return risk('promiseBubble', '未见异常', detail, { confidence: '推断', detailMessage, evidence: [promiseCheck.evidence] })
}

function stageProbability(rules: LoadedContext['rules'], stage: string): number | undefined {
  const map = rules.stageProbabilitiesBps as Readonly<Record<string, number>>
  return Object.hasOwn(map, stage) ? map[stage] : undefined
}

async function evaluatePipelineInflation({ opportunity, snapshot, snapshotReason, rules, opportunitiesTable }: {
  readonly opportunity: ParsedOpportunity
  readonly snapshot: SnapshotRecord | null
  readonly snapshotReason: string | null
  readonly rules: LoadedContext['rules']
  readonly opportunitiesTable: LoadedTable
  readonly checker?: EvidenceChecker
}) {
  if (snapshot === null) {
    return risk('pipelineInflation', '待核实', snapshotReason || '没有早于当天的快照，无法判断金额上涨是否伴随阶段推进。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.pipeline.noSnapshot'),
    })
  }
  const previous = snapshot.entries[opportunity.id]
  if (previous === undefined) {
    return risk('pipelineInflation', '待核实', '上一份快照没有这单商机，无法比较。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.pipeline.missingInSnapshot'),
    })
  }
  if (opportunity.amountCents === null || opportunity.amountCents === undefined || previous.amountCents <= 0) {
    return risk('pipelineInflation', '待核实', '当前金额或上一份快照金额无效，无法计算涨幅。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.pipeline.invalidAmount'),
    })
  }
  const prevProbability = stageProbability(rules, previous.stage)
  if (prevProbability === undefined || opportunity.probabilityBps === null) {
    return risk('pipelineInflation', '待核实', '当前或上一份快照的阶段不在规则中，无法判断阶段是否推进。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.pipeline.invalidStage'),
    })
  }
  const delta = BigInt(opportunity.amountCents) - BigInt(previous.amountCents)
  const prev = BigInt(previous.amountCents)
  const thresholdBps = BigInt(rules.risk.pipelineIncreaseBps)
  const increaseBig = roundedDivBig(delta * 10000n, prev)
  if (increaseBig > BigInt(Number.MAX_SAFE_INTEGER) || increaseBig < -BigInt(Number.MAX_SAFE_INTEGER)) {
    return risk('pipelineInflation', '待核实', '金额涨幅超出安全整数范围，无法判断 Pipeline 是否虚高。', {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.pipeline.overflow'),
    })
  }
  const increaseBps = Number(increaseBig)
  const exceedsThreshold = delta * 10000n >= prev * thresholdBps
  const rateText = !exceedsThreshold && increaseBps >= rules.risk.pipelineIncreaseBps
    ? `略低于 ${formatBps(rules.risk.pipelineIncreaseBps)}`
    : `${increaseBps > 0 ? '+' : ''}${formatBps(increaseBps)}`
  const sameStage = previous.stage === opportunity.stage
  const detail = sameStage
    ? `金额从 ${formatCents(previous.amountCents)} 变为 ${formatCents(opportunity.amountCents)}（${rateText}），阶段仍停留在「${opportunity.stage}」未推进。`
    : `金额从 ${formatCents(previous.amountCents)} 变为 ${formatCents(opportunity.amountCents)}（${rateText}），阶段从「${previous.stage}」到「${opportunity.stage}」。`
  const detailMessage = structuredMessage(
    sameStage ? 'risk.detail.pipeline.sameStage' : 'risk.detail.pipeline.change',
    {
      fromCents: previous.amountCents,
      toCents: opportunity.amountCents,
      increaseBps,
      belowThreshold: !exceedsThreshold && increaseBps >= rules.risk.pipelineIncreaseBps,
      thresholdBps: rules.risk.pipelineIncreaseBps,
      fromStage: previous.stage,
      toStage: opportunity.stage,
    },
  )
  const evidence = [
    tableEvidence(opportunitiesTable, opportunity.record, { columns: ['商机ID', '金额', '阶段'] }),
    snapshotEvidence(snapshot.file, opportunity.id, previous),
  ]
  if (exceedsThreshold && opportunity.probabilityBps <= prevProbability) {
    return risk('pipelineInflation', '已发现', detail, {
      confidence: '推断',
      detailMessage,
      reasoning: '金额涨幅达到阈值，但阶段没有向前推进（或退缩）。',
      evidence,
    })
  }
  return risk('pipelineInflation', '未见异常', detail, { confidence: '推断', detailMessage, evidence })
}

function evaluateDecisionChain({ opportunity, opportunitiesTable }: {
  readonly opportunity: ParsedOpportunity
  readonly opportunitiesTable: LoadedTable
}) {
  const evidence = [tableEvidence(opportunitiesTable, opportunity.record, { columns: ['商机ID', '已见决策人', '已见预算口'] })]
  const missing: string[] = []
  const missingCodes: string[] = []
  const unknownFields: string[] = []
  const unknownCodes: string[] = []
  if (opportunity.decisionMakerSeen === false) {
    missing.push('拍板人')
    missingCodes.push('decisionMaker')
  }
  if (opportunity.budgetSeen === false) {
    missing.push('预算口')
    missingCodes.push('budgetOwner')
  }
  if (opportunity.decisionMakerSeen === null) {
    unknownFields.push('拍板人')
    unknownCodes.push('decisionMaker')
  }
  if (opportunity.budgetSeen === null) {
    unknownFields.push('预算口')
    unknownCodes.push('budgetOwner')
  }
  if (missing.length > 0) {
    return risk('decisionChain', '已发现', `尚未见到：${missing.join('、')}${unknownFields.length > 0 ? `；${unknownFields.join('、')}字段未知` : ''}。`, {
      confidence: '推断',
      detailMessage: structuredMessage('risk.detail.decision.missing', { missing: missingCodes, unknown: unknownCodes }),
      reasoning: '商机表的字段标明相应决策角色尚未见到。',
      evidence,
    })
  }
  if (unknownFields.length > 0) {
    return risk('decisionChain', '待核实', `${unknownFields.join('、')}字段未填写，无法判断决策链是否完整。`, {
      confidence: '缺失',
      detailMessage: structuredMessage('risk.detail.decision.unknown', { unknown: unknownCodes }),
      evidence,
    })
  }
  return risk('decisionChain', '未见异常', '已见决策人与预算口。', {
    confidence: '推断',
    detailMessage: structuredMessage('risk.detail.decision.complete'),
    evidence,
  })
}

function healthLabel(risks: readonly HealthRisk[], rules: LoadedContext['rules']) {
  const flagged = risks.filter((item) => item.stateCode === 'flagged').length
  const unknownCount = risks.filter((item) => item.stateCode === 'unverified').length
  let label: '危险' | '观察' | '待核实' | '健康' = '健康'
  if (flagged >= rules.risk.healthRiskMinRisks) label = '危险'
  else if (flagged > 0) label = '观察'
  else if (unknownCount > 0) label = '待核实'
  const code: HealthCode = healthToCode(label)
  return { label, code, flaggedCount: flagged, unknownCount }
}

export interface ComputeHealthOptions {
  readonly asOf: string
  readonly snapshot?: SnapshotRecord | null
  readonly snapshotReason?: string
  readonly checker: EvidenceChecker
  readonly opportunityId?: string
}

export interface RunHealthOptions {
  readonly asOf?: string
  readonly opportunityId?: string
  /** Reuse one `loadWorkspaceLedger()` read for this health view. */
  readonly ledger?: WorkspaceLedger
}

export async function computeHealth(
  context: {
    readonly tables: Record<string, HealthTable>
    readonly rules: LoadedContext['rules']
    readonly sources: LoadedContext['sources']
    readonly rulesInfo?: LoadedContext['rulesInfo']
  },
  options: ComputeHealthOptions,
) {
  const asOf = normalizeAsOf(options.asOf)
  const asOfMs = parseIsoDate(asOf)
  const rules = context.rules
  const { opportunities, interactions, signals } = context.tables
  const checker = options.checker
  const snapshot = options.snapshot ?? null
  const snapshotReason = options.snapshotReason ?? null
  const unknowns: HealthUnknown[] = []

  const interactionsParsed: ParsedInteraction[] = interactions.status === 'read'
    ? interactions.rows.map(parseInteractionRecord)
    : []
  const signalsParsed: ParsedSignal[] = signals.status === 'read'
    ? signals.rows.map(parseSignalRecord)
    : []
  const interactionProblems = interactionsParsed.filter((item) => item.errors.length > 0)
  const signalProblems = signalsParsed.filter((item) => item.errors.length > 0)
  if (interactions.status !== 'read') {
    unknowns.push(unknown('互动态', `未读到 ${interactions.file}：${interactions.reason}`, '补充互动态表'))
  } else if (interactionProblems.length > 0) {
    unknowns.push(unknown('互动态', `互动态有 ${interactionProblems.length} 行无法解析：${interactionProblems.slice(0, 3).map((item) => `第 ${item.record.rowNumber} 行`).join('；')}`, '核对互动态相关行'))
  }
  if (signals.status !== 'read') {
    unknowns.push(unknown('信号表', `未读到 ${signals.file}：${signals.reason}`, '补充信号表'))
  } else if (signalProblems.length > 0) {
    unknowns.push(unknown('信号表', `信号表有 ${signalProblems.length} 行无法解析：${signalProblems.slice(0, 3).map((item) => `第 ${item.record.rowNumber} 行`).join('；')}`, '核对信号表相关行'))
  }

  let parsedOpportunities: readonly ParsedOpportunity[] = []
  if (opportunities.status !== 'read') {
    unknowns.push(unknown('商机表', `未读到 ${opportunities.file}：${opportunities.reason}`, '补充商机表'))
  } else {
    const oppSummary = summarizeOpportunityRecords(opportunities.rows, rules)
    parsedOpportunities = oppSummary.unique
    if (oppSummary.duplicates.length > 0) {
      unknowns.push(unknown('商机表', `商机表有重复商机ID：${oppSummary.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicate.record.rowNumber} 行与第 ${item.first.record.rowNumber} 行重复，保留第 ${item.first.record.rowNumber} 行）`).join('；')}`, '核对重复商机ID'))
    }
    const problems = oppSummary.allProblemRows
    if (problems.length > 0) {
      unknowns.push(unknown('商机表', `商机表有 ${problems.length} 行无法完整解析：${problems.slice(0, 3).map((item) => `第 ${item.record.rowNumber} 行`).join('；')}`, '核对商机表相关行'))
    }
  }

  if (snapshot === null) {
    unknowns.push(unknown('Pipeline 虚高', snapshotReason || '没有早于当天的快照，无法比较金额与阶段变化', '每周记录一份快照'))
  } else if (opportunities.status !== 'read') {
    // Already reported through the missing opportunity table.
  }

  const evaluated = []
  for (const opportunity of parsedOpportunities) {
    if (opportunity.id === '') continue
    const malformedSignals = signalProblems.filter((signal) => signal.oppId === '' || signal.oppId === opportunity.id)
    const risks = []
    risks.push(await evaluateStagnation({
      opportunity,
      interactions: interactionsParsed,
      interactionTableRead: interactions.status === 'read',
      interactionCsvError: interactions.csvError === true,
      interactionCsvErrorReason: interactions.csvErrorReason,
      checker,
      rules,
      asOf,
    }))
    risks.push(await evaluateSignalRisk({
      opportunity,
      signals: signalsParsed,
      malformedSignals,
      signalsRead: signals.status === 'read',
      signalsCsvError: signals.csvError === true,
      signalsCsvErrorReason: signals.csvErrorReason,
      checker,
      label: { id: 'competitor' },
      windowDays: rules.risk.signalWindowDays,
      asOfMs,
      matchTypes: COMPETITOR_TYPES,
      detailPrefix: '出现友商提及或比价',
    }))
    risks.push(await evaluateSignalRisk({
      opportunity,
      signals: signalsParsed,
      malformedSignals,
      signalsRead: signals.status === 'read',
      signalsCsvError: signals.csvError === true,
      signalsCsvErrorReason: signals.csvErrorReason,
      checker,
      label: { id: 'keyContact' },
      windowDays: rules.risk.signalWindowDays,
      asOfMs,
      matchTypes: new Set(['关键人失联']),
      detailPrefix: '出现关键人失联信号',
    }))
    risks.push(await evaluatePromiseBubble({
      opportunity,
      signals: signalsParsed,
      malformedSignals,
      signalsRead: signals.status === 'read',
      signalsCsvError: signals.csvError === true,
      signalsCsvErrorReason: signals.csvErrorReason,
      checker,
      rules,
      asOf,
    }))
    risks.push(await evaluatePipelineInflation({ opportunity, snapshot, snapshotReason, rules, opportunitiesTable: opportunities, checker }))
    risks.push(evaluateDecisionChain({ opportunity, opportunitiesTable: opportunities }))
    const health = healthLabel(risks, rules)
    evaluated.push({
      opportunityId: opportunity.id,
      name: opportunity.name || opportunity.id,
      customer: opportunity.customer,
      owner: opportunity.owner,
      amountCents: opportunity.amountCents,
      stage: opportunity.stage,
      expectedCloseDate: opportunity.expectedCloseDate,
      health,
      risks,
      evidence: [tableEvidence(opportunities, opportunity.record, { columns: ['商机ID', '商机名称', '金额', '阶段', '预计签约日'] })],
      unknowns: risks.filter((item) => item.state === '待核实').map((item) => `${item.label}：${item.detail}`),
    })
  }

  const filtered = options.opportunityId === undefined
    ? evaluated
    : evaluated.filter((item) => item.opportunityId === options.opportunityId)
  const requestedOpportunityFound = options.opportunityId === undefined
    ? null
    : evaluated.some((item) => item.opportunityId === options.opportunityId)
  const order: Record<'危险' | '观察' | '待核实' | '健康', number> = { 危险: 3, 观察: 2, 待核实: 1, 健康: 0 }
  filtered.sort((a, b) => {
    return order[b.health.label] - order[a.health.label]
      || b.health.flaggedCount - a.health.flaggedCount
      || b.health.unknownCount - a.health.unknownCount
      || (b.amountCents ?? -1) - (a.amountCents ?? -1)
      || a.opportunityId.localeCompare(b.opportunityId)
  })
  const attention = filtered.filter((item) => item.health.flaggedCount > 0).slice(0, 5)
  const needsVerification = filtered.filter((item) => item.health.flaggedCount === 0 && item.health.unknownCount > 0)

  const flaggedDeals = filtered.filter((item) => item.health.flaggedCount > 0).length
  const unknownDeals = filtered.filter((item) => item.health.flaggedCount === 0 && item.health.unknownCount > 0).length
  let headline
  if (opportunities.status !== 'read') {
    headline = `未读到商机表，无法判断哪单要出事。`
  } else if (filtered.length === 0) {
    headline = options.opportunityId === undefined
      ? '商机表里没有可评估的商机。'
      : `没有找到商机 ${options.opportunityId}。`
  } else if (flaggedDeals > 0) {
    const top = attention.slice(0, 3).map((item) => `${item.name}（${item.health.flaggedCount} 项）`).join('、')
    headline = `${filtered.length} 单中 ${flaggedDeals} 单有已发现风险，最需要关注：${top}`
      + (unknownDeals > 0 ? `；另有 ${unknownDeals} 单材料不足待核实。` : '。')
  } else if (unknownDeals > 0) {
    headline = `当前没有已发现的风险；${unknownDeals} 单材料不足，已标待核实。`
  } else {
    headline = `已读材料中未发现风险；覆盖 ${filtered.length} 单商机。`
  }

  const assumptions = [
    `进度停滞：最近一次实质接触距 ${asOf} 超过 ${rules.risk.stagnationDays} 天。`,
    `竞品渗透：最近 ${rules.risk.signalWindowDays} 天内信号表出现「竞品提及」或「比价」。`,
    `关键人失联：最近 ${rules.risk.signalWindowDays} 天内信号表出现「关键人失联」。`,
    `承诺泡沫：最新「销售承诺」之后没有「事实进展」，且已过 ${rules.risk.promiseBubbleDays} 天。`,
    `Pipeline 虚高：对比上一份快照，金额涨幅 ≥ ${rules.risk.pipelineIncreaseBps} bps 且阶段未推进。`,
    `决策链缺口：已见决策人或已见预算口为「否」。`,
    `健康度：已发现风险达到 ${rules.risk.healthRiskMinRisks} 项为危险，少于该数为观察；无任何已发现风险但有待核实为待核实，否则为健康。`,
    `风险结论只采用通过原文摘录校验的证据；给不出证据的风险降至待核实。`,
  ]
  const assumptionMessages: readonly StructuredMessage<AssumptionMessageCode>[] = [
    structuredMessage('assumption.health.stagnation', { asOf, days: rules.risk.stagnationDays }),
    structuredMessage('assumption.health.competitor', { days: rules.risk.signalWindowDays }),
    structuredMessage('assumption.health.keyContact', { days: rules.risk.signalWindowDays }),
    structuredMessage('assumption.health.promiseBubble', { days: rules.risk.promiseBubbleDays }),
    structuredMessage('assumption.health.pipelineInflation', { bps: rules.risk.pipelineIncreaseBps }),
    structuredMessage('assumption.health.decisionChain'),
    structuredMessage('assumption.health.healthRule', { minRisks: rules.risk.healthRiskMinRisks }),
    structuredMessage('assumption.health.evidenceOnly'),
  ]

  const sourceRead = [...context.sources.read]
  const sourceSeen = new Set(sourceRead.map((item) => item.file))
  for (const entry of checker.sourceEntries?.() ?? []) {
    if (sourceSeen.has(entry.file)) continue
    sourceSeen.add(entry.file)
    sourceRead.push(entry)
  }

  return {
    question: '哪单要出事',
    asOf,
    headline,
    confidence: opportunities.status === 'read' ? '推断' : '缺失',
    confidenceCode: opportunities.status === 'read' ? 'inferred' : 'missing',
    checkedCount: filtered.length,
    opportunityTableRead: opportunities.status === 'read',
    requestedOpportunityId: options.opportunityId ?? null,
    requestedOpportunityFound,
    flaggedDealCount: flaggedDeals,
    unknownDealCount: unknownDeals,
    filter: options.opportunityId === undefined ? null : { opportunityId: options.opportunityId },
    attention,
    needsVerification,
    opportunities: filtered,
    unknowns,
    assumptions,
    assumptionMessages,
    evidenceChecks: checker.summaries(),
    rulesSource: context.rulesInfo?.source ?? null,
    rulesWarnings: context.rulesInfo?.warnings ?? [],
    sources: { read: sourceRead, skipped: [...context.sources.skipped] },
  }
}

export async function runHealth(rootDir: string, options: RunHealthOptions = {}) {
  const asOf = normalizeAsOf(options.asOf)
  if (options.ledger !== undefined) {
    if (resolve(options.ledger.rootDir) !== resolve(rootDir)) {
      throw new Error('runHealth: preloaded ledger rootDir 与 rootDir 不一致')
    }
    if (options.ledger.asOf !== asOf) {
      throw new Error('runHealth: preloaded ledger asOf 与 options.asOf 不一致')
    }
  }
  const context = options.ledger !== undefined
    ? sliceLoadedContext(options.ledger.context, ['opportunities', 'interactions', 'signals', 'contracts'])
    : await loadContext(rootDir, ['opportunities', 'interactions', 'signals', 'contracts'])
  const hybrid = options.ledger !== undefined
    ? options.ledger.hybrid
    : await loadHybridIntakeConfig(rootDir)
  const l1 = options.ledger?.l1 ?? await loadL1Sources(rootDir, {
    opportunities: context.tables.opportunities,
    contracts: context.tables.contracts,
    ...(hybrid.aliases.length > 0 ? { aliases: hybrid.aliases } : {}),
    ...(hybrid.l1Caps !== null ? { caps: { asOf, ...hybrid.l1Caps } } : {}),
  })
  const l1Read = l1.hasOpportunityL1
  const baseSignals = context.tables.signals
  const baseInteractions = context.tables.interactions
  const baseSignalsRead = baseSignals.status === 'read'
  const baseInteractionsRead = baseInteractions.status === 'read'
  const tables: Record<string, HealthTable> = { ...context.tables }
  if (l1Read) {
    tables.signals = mergeL1Table(context.tables.signals, l1.signals)
    tables.interactions = mergeL1Table(context.tables.interactions, l1.interactions)
  }
  const mergedSources: { read: TableSourceEntry[]; skipped: TableSourceEntry[] } = {
    read: [...context.sources.read, ...l1.sources.read],
    skipped: [...context.sources.skipped, ...l1.sources.skipped, ...(hybrid.skipped ? [hybrid.skipped] : [])],
  }
  const mergedContext = {
    ...context,
    tables,
    sources: mergedSources,
  }
  const snapshotInput = options.ledger?.snapshotLoaded === true
    ? { snapshot: options.ledger.snapshot, skipped: options.ledger.snapshotSkipped, snapshotReason: options.ledger.snapshotReason }
    : await (async () => {
      const { snapshot, skipped, reason: snapshotReason } = await latestSnapshotBefore(rootDir, asOf)
      return { snapshot, skipped, snapshotReason }
    })()
  const { snapshot, skipped, snapshotReason } = snapshotInput
  const checker = createEvidenceChecker(rootDir)
  const result = await computeHealth(mergedContext, {
    asOf,
    snapshot,
    ...(snapshotReason === undefined ? {} : { snapshotReason }),
    checker,
    opportunityId: options.opportunityId,
  })
  const assumptions = l1Read
    ? [
      ...result.assumptions,
      'L1 本地导出按固定关键词规则提取信号/互动；未提取到不等于没有（规则见 DATA-CONTRACT）。',
    ]
    : result.assumptions
  const assumptionMessages = l1Read
    ? [...result.assumptionMessages, structuredMessage('assumption.health.l1KeywordRule')]
    : result.assumptionMessages
  const unknowns = [...result.unknowns]
  if (l1Read) {
    if (!baseSignalsRead) {
      unknowns.push(unknown(
        '信号表',
        baseSignals.status === 'missing'
          ? '没有 CSV 信号表；M2 信号来自 L1 本地导出的关键词提取；未见某类信号不等于没有'
          : `CSV 信号表读取失败：${baseSignals.reason ?? '未知原因'}；M2 信号仅来自 L1 本地导出的关键词提取；未见某类信号不等于没有`,
        '核对 L1 导出或补信号表',
      ))
    }
    if (!baseInteractionsRead) {
      unknowns.push(unknown(
        '互动态',
        baseInteractions.status === 'missing'
          ? '没有 CSV 互动态表；互动来自 L1 本地导出，按来源与礼节词推断是否实质；未见记录不等于没有'
          : `CSV 互动态表读取失败：${baseInteractions.reason ?? '未知原因'}；互动仅来自 L1 本地导出，按来源与礼节词推断是否实质；未见记录不等于没有`,
        '核对 L1 导出或补互动态表',
      ))
    }
  }
  const finalSources: { read: TableSourceEntry[]; skipped: TableSourceEntry[] } = {
    read: snapshot !== null ? [...result.sources.read, sourceOfSnapshot(snapshot)] : [...result.sources.read],
    skipped: [...result.sources.skipped, ...skipped.map((item) => ({ file: item.file, kind: 'snapshot', reason: item.reason }))],
  }
  return { ...result, assumptions, assumptionMessages, unknowns, sources: finalSources }
}
