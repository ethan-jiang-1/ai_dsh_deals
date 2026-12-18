import { readFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { RISK_DEFINITIONS } from './risks.ts'

export const RULES_FILE = '规则.json'

/**
 * Business assumptions used when no valid 规则.json overrides them. The
 * thresholds are visible in every tool output so the owner can challenge them.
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

const RULE_LIMITS = Object.freeze({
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

function isPlainObject(value: any) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function applyOverrides(base: any, patch: any, path: string, warnings: any[]): void {
  if (path === 'stageProbabilitiesBps') {
    if (!isPlainObject(patch)) {
      warnings.push('规则.json 的 stageProbabilitiesBps 必须是对象，已忽略')
      return
    }
    for (const [stage, bps] of Object.entries(patch as Record<string, any>)) {
      if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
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
      const limits = (RULE_LIMITS as any)[childPath] ?? { min: 0, max: Number.MAX_SAFE_INTEGER }
      if (!Number.isSafeInteger(value) || (value as any) < limits.min || (value as any) > limits.max) {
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
 * Merge a parsed override object into a deep clone of the defaults.
 * Unknown keys and wrong-typed values become warnings instead of crashes.
 *
 * @param {unknown} overrides
 * @returns {{ rules: typeof DEFAULT_RULES, warnings: string[] }}
 */
export function mergeRules(overrides: any) {
  const rules = structuredClone(DEFAULT_RULES)
  const warnings: any[] = []
  if (!isPlainObject(overrides)) {
    if (overrides !== undefined) warnings.push('规则.json 顶层必须是对象，已使用默认规则')
    return { rules, warnings }
  }
  applyOverrides(rules, overrides, '', warnings)
  if (rules.quote.targetMarginBps < rules.quote.floorMarginBps) {
    warnings.push('规则.json 的目标毛利率低于底线毛利率，两个口径都保留，请复核')
  }
  return { rules, warnings }
}

/**
 * Read optional 规则.json. A missing file is not an error; a malformed one is
 * reported to the caller and the default rules stay in effect.
 *
 * @param {string} rootDir
 * @returns {Promise<{ rules: typeof DEFAULT_RULES, warnings: string[], source: { file: string, status: 'read' | 'missing' | 'error', sha256?: string, bytes?: number, modifiedAt?: string, reason?: string } }>}
 */
export async function loadRules(rootDir: any) {
  const file = join(rootDir, RULES_FILE)
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') {
      return {
        rules: structuredClone(DEFAULT_RULES),
        warnings: [],
        source: { file: RULES_FILE, status: 'missing' },
      }
    }
    return {
      rules: structuredClone(DEFAULT_RULES),
      warnings: [`读取规则文件失败：${error instanceof Error ? error.message : String(error)}`],
      source: { file: RULES_FILE, status: 'error', reason: '读取失败' },
    }
  }

  let info
  try {
    info = await stat(file)
  } catch {
    info = undefined
  }
  const bytes = Buffer.byteLength(raw, 'utf8')
  const sha256 = createHash('sha256').update(raw, 'utf8').digest('hex')
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    return {
      rules: structuredClone(DEFAULT_RULES),
      warnings: [`规则.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`],
      source: {
        file: RULES_FILE,
        status: 'error',
        bytes,
        sha256,
        ...(info === undefined ? {} : { modifiedAt: info.mtime.toISOString() }),
        reason: 'JSON 解析失败，已使用默认规则',
      },
    }
  }
  const { rules, warnings } = mergeRules(parsed)
  return {
    rules,
    warnings,
    source: {
      file: RULES_FILE,
      status: 'read',
      bytes,
      sha256,
      ...(info === undefined ? {} : { modifiedAt: info.mtime.toISOString() }),
    },
  }
}
