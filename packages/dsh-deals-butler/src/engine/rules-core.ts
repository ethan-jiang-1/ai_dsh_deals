import { RISK_DEFINITIONS } from './risks.ts'

export const RULES_FILE = '规则.json'

/**
 * Pure, zero-Node-dependency rule defaults, limits, and merger shared by Host
 * (`rules.ts`) and Client (`规则.json` export validation).
 */
export const DEFAULT_RULES = Object.freeze({
  stageProbabilitiesBps: Object.freeze({
    线索: 1000,
    初步接触: 2000,
    需求确认: 3500,
    方案报价: 5000,
    商务谈判: 7000,
    已中标待签约: 9000,
    已签约: 10000,
    丢单: 0,
  }),
  highConfidenceMinBps: 6000,
  risk: Object.freeze({
    stagnationDays: 21,
    signalWindowDays: 90,
    promiseBubbleDays: 14,
    pipelineIncreaseBps: 1500,
    healthRiskMinRisks: 3,
  }),
  quote: Object.freeze({
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
    historyDeviationThresholdBps: 1500,
    minHistoricalSamples: 2,
  }),
})

export const RULE_LIMITS = Object.freeze({
  highConfidenceMinBps: { min: 0, max: 10000 },
  'risk.stagnationDays': { min: 1, max: 3650 },
  'risk.signalWindowDays': { min: 1, max: 3650 },
  'risk.promiseBubbleDays': { min: 1, max: 3650 },
  'risk.pipelineIncreaseBps': { min: 0, max: 100000 },
  'risk.healthRiskMinRisks': { min: 1, max: RISK_DEFINITIONS.length },
  'quote.floorMarginBps': { min: 0, max: 10000 },
  'quote.targetMarginBps': { min: 0, max: 10000 },
  'quote.maxStandardWarrantyYears': { min: 0, max: 100 },
  'quote.minAdvanceRatioBps': { min: 0, max: 10000 },
  'quote.fundingDaysAlert': { min: 0, max: 100000 },
  'quote.historyDeviationThresholdBps': { min: 0, max: 100000 },
  'quote.minHistoricalSamples': { min: 1, max: 100000 },
})

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

interface MutableRules {
  stageProbabilitiesBps: Record<string, number>
  highConfidenceMinBps: number
  risk: {
    stagnationDays: number
    signalWindowDays: number
    promiseBubbleDays: number
    pipelineIncreaseBps: number
    healthRiskMinRisks: number
  }
  quote: {
    floorMarginBps: number
    targetMarginBps: number
    maxStandardWarrantyYears: number
    minAdvanceRatioBps: number
    fundingDaysAlert: number
    historyDeviationThresholdBps: number
    minHistoricalSamples: number
  }
}

const RULE_LIMIT_MAP: Readonly<Record<string, { readonly min: number; readonly max: number }>> = RULE_LIMITS

function cloneDefaultRules(): MutableRules {
  return {
    stageProbabilitiesBps: { ...DEFAULT_RULES.stageProbabilitiesBps },
    highConfidenceMinBps: DEFAULT_RULES.highConfidenceMinBps,
    risk: { ...DEFAULT_RULES.risk },
    quote: { ...DEFAULT_RULES.quote },
  }
}

function applyOverrides(base: Record<string, unknown>, patch: Record<string, unknown>, path: string, warnings: string[]): void {
  if (path === 'stageProbabilitiesBps') {
    for (const [stage, bps] of Object.entries(patch)) {
      if (typeof bps !== 'number' || !Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
        warnings.push(`规则.json 的阶段概率 ${stage} 必须是 0–10000 的整数基点，已忽略`)
        continue
      }
      base[stage] = bps
    }
    return
  }
  for (const [key, value] of Object.entries(patch)) {
    const childPath = path === '' ? key : `${path}.${key}`
    if (!(key in base)) {
      warnings.push(`规则.json 的未知键 ${childPath} 已忽略`)
      continue
    }
    const current = base[key]
    if (isPlainObject(current)) {
      if (!isPlainObject(value)) {
        warnings.push(`规则.json 的 ${childPath} 必须是对象，已忽略`)
        continue
      }
      applyOverrides(current, value, childPath, warnings)
      continue
    }
    if (typeof current === 'number') {
      const limits = RULE_LIMIT_MAP[childPath] ?? { min: 0, max: Number.MAX_SAFE_INTEGER }
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < limits.min || value > limits.max) {
        warnings.push(`规则.json 的 ${childPath} 必须是 ${limits.min}–${limits.max} 的整数，已忽略`)
        continue
      }
      base[key] = value
      continue
    }
    warnings.push(`规则.json 的 ${childPath} 类型不受支持，已忽略`)
  }
}

/**
 * Merge a parsed override object into a fresh clone of the defaults.
 * Unknown keys and wrong-typed values become warnings instead of crashes.
 */
export function mergeRules(overrides: unknown) {
  const rules = cloneDefaultRules()
  const warnings: string[] = []
  if (!isPlainObject(overrides)) {
    if (overrides !== undefined) warnings.push('规则.json 顶层必须是对象，已使用默认规则')
    return { rules, warnings }
  }
  const mutable: Record<string, unknown> = {
    stageProbabilitiesBps: rules.stageProbabilitiesBps,
    highConfidenceMinBps: rules.highConfidenceMinBps,
    risk: rules.risk,
    quote: rules.quote,
  }
  applyOverrides(mutable, overrides, '', warnings)
  if (typeof mutable.highConfidenceMinBps === 'number') {
    rules.highConfidenceMinBps = mutable.highConfidenceMinBps
  }
  if (rules.quote.targetMarginBps < rules.quote.floorMarginBps) {
    warnings.push('规则.json 的目标毛利率低于底线毛利率，两个口径都保留，请复核')
  }
  return { rules, warnings }
}

/**
 * Incrementally merge UI rule edits onto an existing `规则.json` override
 * object so unrelated custom fields (`stageProbabilitiesBps`, `risk.*`, other
 * `quote.*` keys) are preserved verbatim instead of being clobbered.
 */
export function buildIncrementalRulesExport(
  existingOverrides: unknown,
  edits: {
    highConfidenceMinBps?: number
    quote?: { floorMarginBps?: number; targetMarginBps?: number }
  },
): Record<string, unknown> {
  const base: Record<string, unknown> = isPlainObject(existingOverrides)
    ? JSON.parse(JSON.stringify(existingOverrides)) as Record<string, unknown>
    : {}

  const outMap = new Map<string, unknown>()
  if (isPlainObject(base.stageProbabilitiesBps) && Object.keys(base.stageProbabilitiesBps).length > 0) {
    const cleanStagesMap = new Map<string, number>()
    for (const [stage, bps] of Object.entries(base.stageProbabilitiesBps)) {
      if (typeof bps === 'number' && Number.isSafeInteger(bps) && bps >= 0 && bps <= 10000) {
        cleanStagesMap.set(stage, bps)
      }
    }
    if (cleanStagesMap.size > 0) outMap.set('stageProbabilitiesBps', Object.fromEntries(cleanStagesMap))
  }

  const inLimit = (key: keyof typeof RULE_LIMITS, val: unknown): val is number => {
    const limits = RULE_LIMITS[key]
    return typeof val === 'number' && Number.isSafeInteger(val) && val >= limits.min && val <= limits.max
  }

  if (inLimit('highConfidenceMinBps', edits.highConfidenceMinBps)) {
    outMap.set('highConfidenceMinBps', edits.highConfidenceMinBps)
  } else if (inLimit('highConfidenceMinBps', base.highConfidenceMinBps)) {
    outMap.set('highConfidenceMinBps', base.highConfidenceMinBps)
  }

  if (isPlainObject(base.risk)) {
    const cleanRiskMap = new Map<string, number>()
    for (const [key, val] of Object.entries(base.risk)) {
      const limits = RULE_LIMIT_MAP[`risk.${key}`]
      if (limits && typeof val === 'number' && Number.isSafeInteger(val) && val >= limits.min && val <= limits.max) {
        cleanRiskMap.set(key, val)
      }
    }
    if (cleanRiskMap.size > 0) outMap.set('risk', Object.fromEntries(cleanRiskMap))
  }

  const nextQuoteMap = new Map<string, number>()
  if (isPlainObject(base.quote)) {
    for (const [key, val] of Object.entries(base.quote)) {
      const limits = RULE_LIMIT_MAP[`quote.${key}`]
      if (limits && typeof val === 'number' && Number.isSafeInteger(val) && val >= limits.min && val <= limits.max) {
        nextQuoteMap.set(key, val)
      }
    }
  }
  if (inLimit('quote.floorMarginBps', edits.quote?.floorMarginBps)) {
    nextQuoteMap.set('floorMarginBps', edits.quote!.floorMarginBps!)
  }
  if (inLimit('quote.targetMarginBps', edits.quote?.targetMarginBps)) {
    nextQuoteMap.set('targetMarginBps', edits.quote!.targetMarginBps!)
  }
  if (nextQuoteMap.size > 0) outMap.set('quote', Object.fromEntries(nextQuoteMap))

  return Object.fromEntries(outMap)
}
