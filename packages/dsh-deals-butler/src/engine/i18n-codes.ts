/**
 * Browser-safe leaf module holding canonical structured message types,
 * domain enum codes, and pure legacy-string normalizers for engine outputs.
 *
 * Zero `node:*` imports, zero dependencies on other engine modules so both
 * deep modules and `src/client/` can import it without cycles.
 */

export type StructuredParamValue =
  | string
  | number
  | boolean
  | null
  | readonly string[]
  | readonly Readonly<Record<string, string | number | boolean | null>>[]

export interface StructuredMessage<C extends string = string> {
  readonly code: C
  readonly params?: Readonly<Record<string, StructuredParamValue>>
}

export type VerdictCode = 'accept' | 'conditional' | 'reject' | 'unverified'
export type RiskStateCode = 'flagged' | 'clear' | 'unverified'
export type HealthCode = 'danger' | 'watch' | 'healthy' | 'unverified'
export type ConfidenceCode = 'confirmed' | 'inferred' | 'missing'
export type BoolCode = 'yes' | 'no' | 'unknown'
export type ChangeFieldCode = 'amount' | 'stage'
export type SourceCode =
  | 'targets'
  | 'opportunities'
  | 'contracts'
  | 'receivables'
  | 'interactions'
  | 'signals'
  | 'quotes'
  | 'history'
  | 'arReconciliation'
  | 'rules'
  | 'snapshot'
  | 'document'
  | 'overlay'
  | 'other'
export type EvidenceScopeCode =
  | 'raw-docs'
  | 'quotes'
  | 'sales'
  | 'finance'
  | 'collections'
  | 'targets'
  | 'snapshots'
  | 'other'

export type SignalTypeCode =
  | 'competitor-mention'
  | 'price-comparison'
  | 'key-contact-lost'
  | 'sales-promise'
  | 'factual-progress'
  | 'other'

export type QuoteVerdictMessageCode =
  | 'quote.verdictReason.marginUnavailable'
  | 'quote.verdictReason.marginOutOfRange'
  | 'quote.verdictReason.belowFloor'
  | 'quote.verdictReason.aboveFloorBelowTarget'
  | 'quote.verdictReason.targetButTerms'
  | 'quote.verdictReason.atTarget'

export type RiskDetailMessageCode =
  | 'risk.detail.stagnation.noTable'
  | 'risk.detail.stagnation.csvError'
  | 'risk.detail.stagnation.unattributed'
  | 'risk.detail.stagnation.malformedOwn'
  | 'risk.detail.stagnation.missingSubstantive'
  | 'risk.detail.stagnation.noSubstantive'
  | 'risk.detail.stagnation.evidenceUnverified'
  | 'risk.detail.stagnation.contactDays'
  | 'risk.detail.signal.noTable'
  | 'risk.detail.signal.csvError'
  | 'risk.detail.signal.malformed'
  | 'risk.detail.signal.none'
  | 'risk.detail.signal.found'
  | 'risk.detail.signal.unverified'
  | 'risk.detail.promise.noTable'
  | 'risk.detail.promise.csvError'
  | 'risk.detail.promise.malformedPromise'
  | 'risk.detail.promise.none'
  | 'risk.detail.promise.unverifiedPromise'
  | 'risk.detail.promise.malformedFact'
  | 'risk.detail.promise.factAfter'
  | 'risk.detail.promise.unverifiedFact'
  | 'risk.detail.promise.invalidDate'
  | 'risk.detail.promise.openDays'
  | 'risk.detail.pipeline.noSnapshot'
  | 'risk.detail.pipeline.missingInSnapshot'
  | 'risk.detail.pipeline.invalidAmount'
  | 'risk.detail.pipeline.invalidStage'
  | 'risk.detail.pipeline.overflow'
  | 'risk.detail.pipeline.change'
  | 'risk.detail.pipeline.sameStage'
  | 'risk.detail.decision.missing'
  | 'risk.detail.decision.unknown'
  | 'risk.detail.decision.complete'

export type AssumptionMessageCode =
  | 'assumption.overview.quarter'
  | 'assumption.overview.highConfidence'
  | 'assumption.overview.gapFormula'
  | 'assumption.overview.stageProbabilities'
  | 'assumption.health.stagnation'
  | 'assumption.health.competitor'
  | 'assumption.health.keyContact'
  | 'assumption.health.promiseBubble'
  | 'assumption.health.pipelineInflation'
  | 'assumption.health.decisionChain'
  | 'assumption.health.healthRule'
  | 'assumption.health.evidenceOnly'
  | 'assumption.health.l1KeywordRule'
  | 'assumption.quote.basisDate'
  | 'assumption.quote.vatExcl'
  | 'assumption.quote.costFormula'
  | 'assumption.quote.marginFormula'
  | 'assumption.quote.thresholds'

export interface EvidenceStructuredField {
  readonly key: string
  readonly fieldCode: string
  readonly rawValue: string
  readonly amountCents?: number | null
  readonly isCents?: boolean
}

export function structuredMessage<C extends string>(
  code: C,
  params?: Readonly<Record<string, StructuredParamValue>>,
): StructuredMessage<C> {
  return params === undefined ? { code } : { code, params }
}

export function verdictToCode(value: string | null | undefined): VerdictCode {
  if (value === '能接' || value === 'accept') return 'accept'
  if (value === '有条件接' || value === 'conditional') return 'conditional'
  if (value === '不能接' || value === 'reject') return 'reject'
  return 'unverified'
}

export function riskStateToCode(value: string | null | undefined): RiskStateCode {
  if (value === '已发现' || value === 'flagged') return 'flagged'
  if (value === '未见异常' || value === 'clear') return 'clear'
  return 'unverified'
}

export function healthToCode(value: string | null | undefined): HealthCode {
  if (value === '危险' || value === 'danger') return 'danger'
  if (value === '观察' || value === 'watch') return 'watch'
  if (value === '健康' || value === 'healthy') return 'healthy'
  return 'unverified'
}

export function confidenceToCode(value: string | null | undefined): ConfidenceCode {
  if (value === '已证实' || value === 'confirmed') return 'confirmed'
  if (value === '推断' || value === 'inferred') return 'inferred'
  return 'missing'
}

export function boolToCode(value: boolean | string | null | undefined): BoolCode {
  if (value === true || value === '是' || value === 'yes') return 'yes'
  if (value === false || value === '否' || value === 'no') return 'no'
  return 'unknown'
}

export function signalTypeToCode(value: string | null | undefined): SignalTypeCode {
  if (value === '竞品提及') return 'competitor-mention'
  if (value === '比价') return 'price-comparison'
  if (value === '关键人失联') return 'key-contact-lost'
  if (value === '销售承诺') return 'sales-promise'
  if (value === '事实进展') return 'factual-progress'
  return 'other'
}

export function sourceCodeFromTableName(name: string | null | undefined): SourceCode {
  switch (name) {
    case 'targets':
    case 'opportunities':
    case 'contracts':
    case 'receivables':
    case 'interactions':
    case 'signals':
    case 'quotes':
    case 'history':
    case 'arReconciliation':
    case 'rules':
    case 'snapshot':
    case 'document':
    case 'overlay':
      return name
    default:
      return 'other'
  }
}

export function inferSourceCodeFromPath(file: string | null | undefined, kind?: string | null): SourceCode {
  if (kind === 'document') return 'document'
  if (kind === 'snapshot') return 'snapshot'
  if (kind === 'rules') return 'rules'
  const norm = String(file ?? '').replace(/\\/g, '/')
  if (norm.startsWith('快照/')) return 'snapshot'
  if (norm.startsWith('定制叠加/')) return 'overlay'
  if (/\.(md|txt)$/i.test(norm)) return 'document'
  const base = norm.split('/').pop() ?? norm
  const noExt = base.replace(/\.(csv|xlsx|xls|md|txt|json)$/i, '')
  if (base.includes('商机表')) return 'opportunities'
  if (base.includes('合同台账') || base.includes('合同表') || noExt === '合同') return 'contracts'
  if (base.includes('回款计划')) return 'receivables'
  if (base.includes('应收余额') || base.includes('应收对账') || norm.startsWith('财务/')) return 'arReconciliation'
  if (base.includes('报价单')) return 'quotes'
  if (base.includes('历史项目')) return 'history'
  if (base.includes('季度目标') || base.includes('目标')) return 'targets'
  if (base.includes('互动态')) return 'interactions'
  if (base.includes('信号')) return 'signals'
  if (base.includes('规则')) return 'rules'
  return 'other'
}

export function inferEvidenceScopeCode(rawPath: string | null | undefined): EvidenceScopeCode {
  const norm = String(rawPath ?? '').replace(/\\/g, '/').replace(/\/+$/g, '')
  if (norm === '原始资料' || norm.startsWith('原始资料/')) return 'raw-docs'
  if (norm === '报价' || norm.startsWith('报价/')) return 'quotes'
  if (norm === '销售' || norm.startsWith('销售/')) return 'sales'
  if (norm === '财务' || norm.startsWith('财务/')) return 'finance'
  if (norm === '回款' || norm.startsWith('回款/')) return 'collections'
  if (norm === '目标' || norm.startsWith('目标/')) return 'targets'
  if (norm === '快照' || norm.startsWith('快照/')) return 'snapshots'
  return 'other'
}

export function tableFieldCodeFromHeader(header: string): string {
  switch (header) {
    case '商机ID': return 'opportunityId'
    case '商机名称': return 'name'
    case '合同ID': return 'contractId'
    case '报价ID': return 'quoteId'
    case '项目ID': return 'projectId'
    case '项目': return 'project'
    case '项目类型': return 'projectType'
    case '客户': return 'customer'
    case '负责人': return 'owner'
    case '季度': return 'quarter'
    case '目标金额': return 'targetAmount'
    case '金额': return 'amount'
    case '含税报价': return 'quoteAmount'
    case '报价': return 'quoteAmount'
    case '直接成本': return 'directCost'
    case '实施人天': return 'personDays'
    case '人天数': return 'personDays'
    case '人天单价': return 'dayRate'
    case '质保年数': return 'warrantyYears'
    case '质保费率': return 'warrantyRate'
    case '平均垫资额': return 'avgFunded'
    case '垫资额': return 'avgFunded'
    case '垫资天数': return 'fundingDays'
    case '首付款比例': return 'advanceRatio'
    case '范围边界是否明确': return 'scopeDefined'
    case '计划工期天': return 'plannedDurationDays'
    case '工期天': return 'durationDays'
    case '阶段': return 'stage'
    case '预计签约日': return 'expectedClose'
    case '签约日': return 'signedDate'
    case '合同金额': return 'contractAmount'
    case '应回款日': return 'dueDate'
    case '应回款金额': return 'dueAmount'
    case '已回款金额': return 'receivedAmount'
    case '已见决策人': return 'decisionMakerSeen'
    case '已见预算口': return 'budgetSeen'
    case '还差什么': return 'missingCondition'
    case '金额变化原因': return 'amountChangeReason'
    case '期间': return 'period'
    case '来源系统': return 'sourceSystem'
    case '会计应收余额': return 'accountingAr'
    case '备注': return 'notes'
    default: return 'other'
  }
}

export const TABLE_MONEY_FIELD_CODES: ReadonlySet<string> = new Set([
  'targetAmount',
  'amount',
  'quoteAmount',
  'directCost',
  'avgFunded',
  'contractAmount',
  'dueAmount',
  'receivedAmount',
  'accountingAr',
])
