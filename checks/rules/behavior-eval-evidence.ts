/**
 * Freshness gate for the opt-in real-model behavior evaluation baseline (`behavior-eval`).
 *
 * `behavior-eval` is intentionally outside `pnpm check` because it needs a model credential.
 * Its report must still be tied to the model-visible prompt/tool/archetype
 * surfaces that produced it. `docs/verification/behavior-eval-current.json` records that
 * trigger digest; a changed surface without a fresh report fails `pnpm verify`
 * with the exact rerun command.
 */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { walkRepoFiles } from '../lib/shared-fs.ts'
import {
  CAPABILITY_SLICE_IDS,
  CORE_RELEASE_MIN_SCENARIOS,
  SCENARIO_IDS,
  type CapabilitySliceId,
  type ScenarioId,
} from '../lib/behavior-eval-scenarios.ts'

export {
  CAPABILITY_SLICE_IDS,
  CORE_RELEASE_MIN_SCENARIOS,
  SCENARIO_IDS,
  type CapabilitySliceId,
  type ScenarioId,
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RECORD_REL = 'docs/verification/behavior-eval-current.json'
const BEHAVIOR_EVAL_TRIGGER_PATHS = [
  'packages/dsh-deals-butler/presets',
  'packages/dsh-deals-butler/archetypes',
  'packages/dsh-deals-butler/src/tools',
  'packages/dsh-deals-butler/src/engine/deal-clause-text.ts',
  'packages/dsh-deals-butler/src/engine/workflow/lib/role-prompt.ts',
  'packages/dsh-deals-butler/src/engine/workflow/lib/runner-loop.ts',
  'packages/dsh-deals-butler/src/engine/workflow/lib/host-step.ts',
  'packages/dsh-deals-butler/src/engine/analyze-payload-schemas.ts',
  'packages/dsh-deals-butler/src/engine/guard-policy.ts',
  'packages/dsh-deals-butler/src/engine/risks.ts',
  'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
  'tools/harness/harness.patch.yml',
  'checks/lib/behavior-eval-scenarios.ts',
  'deals-workspace/生意管家',
  'probes/behavior-eval',
  'probes/bundles/session-replay-probe',
] as const

const TRIGGER_EXCLUDED_FILES: ReadonlySet<string> = new Set([
  'packages/dsh-deals-butler/src/tools/presentation-meta.ts',
  'probes/behavior-eval/compare-cli.ts',
  'probes/behavior-eval/archetype-comparison-core.ts',
  'probes/behavior-eval/blind-ab-protocol.ts',
  'probes/behavior-eval/transcript-cli.ts',
])

function collectTriggerFiles(root: string): string[] {
  const out: string[] = []
  for (const relPath of BEHAVIOR_EVAL_TRIGGER_PATHS) {
    const absolute = join(root, relPath)
    if (!existsSync(absolute)) continue
    const stat = statSync(absolute)
    if (stat.isFile()) {
      if (!TRIGGER_EXCLUDED_FILES.has(relPath)) out.push(relPath)
      continue
    }
    if (!stat.isDirectory()) continue
    for (const file of walkRepoFiles(root, absolute)) {
      const rel = relative(root, file).replaceAll('\\', '/')
      if (rel.endsWith('/AGENTS.md') || rel.endsWith('/README.md')) continue
      if (TRIGGER_EXCLUDED_FILES.has(rel)) continue
      out.push(rel)
    }
  }
  return [...new Set(out)].sort()
}

export function computeBehaviorEvalTriggerDigest(root: string = REPO_ROOT): string {
  const hash = createHash('sha256')
  for (const rel of collectTriggerFiles(root)) {
    hash.update(rel)
    hash.update('\0')
    hash.update(readFileSync(join(root, rel)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export interface BehaviorEvalEvidenceReport {
  readonly problems: string[]
  readonly record: Record<string, unknown> | null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const OWNER_RE = /^@[a-z0-9._-]+$/i
const MIN_RELEASE_SCENARIOS = CORE_RELEASE_MIN_SCENARIOS
const VALID_STATUSES: ReadonlySet<string> = new Set(['verified', 'partial', 'failed', 'unverified'])
const PROTOCOL_REL = 'docs/verification/BEHAVIOR-EVAL-PROTOCOL.md'
export const RELEASE_MIN_PASS_RATE_BPS = 9500
export const RELEASE_MIN_PASS_ALL_K_RATE_BPS = 8500

function parseIsoDateUtcMs(raw: string): number | null {
  const m = ISO_DATE_RE.exec(raw)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const ms = Date.UTC(y, mo - 1, d)
  const check = new Date(ms)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null
  return ms
}

/**
 * Release quality is a pre-registered tolerance band over a stochastic model,
 * not a demand that all 81 trials be perfect. A single model wording variance
 * must not turn a 95%-passing baseline into a permanently blocked repo.
 * Deterministic hard gates remain separate (zero tool/schema violations).
 */
export function releaseReportProblems(raw: unknown): string[] {
  if (!isPlainObject(raw)) return ['report 顶层必须是对象']
  const report = raw
  const problems: string[] = []
  if (report.schema !== 1) problems.push('report.schema 必须是 1')
  const meta = isPlainObject(report.meta) ? report.meta : null
  if (meta === null) {
    problems.push('缺少 report.meta')
    return problems
  }
  if (meta.tier !== 'release') problems.push('meta.tier 必须是 release')
  const trials = meta.trialsPerScenario
  if (typeof trials !== 'number' || !Number.isInteger(trials) || trials < 3) {
    problems.push('meta.trialsPerScenario 必须 ≥3')
  }
  const summary = isPlainObject(report.summary) ? report.summary : null
  if (summary === null) {
    problems.push('缺少 report.summary')
    return problems
  }
  const count = (field: string): number | null => {
    const value = summary[field]
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
  }
  const scenarioCount = count('scenarioCount')
  const totalRuns = count('totalRuns')
  const passedRuns = count('passedRuns')
  const passAllKScenarios = count('passAllKScenarios')
  const timeoutCount = count('timeoutCount')
  const errorCount = count('errorCount')
  const inputRequiredCount = count('inputRequiredCount')
  for (const field of ['scenarioCount', 'totalRuns', 'passedRuns', 'passAllKScenarios'] as const) {
    if (count(field) === null) problems.push(`summary.${field} 必须是非负整数`)
  }
  for (const field of ['timeoutCount', 'errorCount', 'inputRequiredCount'] as const) {
    const value = count(field)
    if (value === null) problems.push(`summary.${field} 必须是非负整数`)
    else if (value !== 0) problems.push(`summary.${field} 必须为 0`)
  }
  if (scenarioCount === null || scenarioCount !== SCENARIO_IDS.length) {
    problems.push(`summary.scenarioCount 必须是 ${SCENARIO_IDS.length}`)
  }
  if (scenarioCount !== null && totalRuns !== null && typeof trials === 'number' && trials >= 3 && totalRuns !== scenarioCount * trials) {
    problems.push('summary.totalRuns 必须等于 scenarioCount × trialsPerScenario')
  }
  if (totalRuns !== null && passedRuns !== null) {
    if (passedRuns > totalRuns) problems.push('summary.passedRuns 不能大于 totalRuns')
    else if (passedRuns * 10000 < totalRuns * RELEASE_MIN_PASS_RATE_BPS) {
      problems.push(`总体 trial pass 率低于 95%（${passedRuns}/${totalRuns}）`)
    }
  }
  if (scenarioCount !== null && passAllKScenarios !== null) {
    if (passAllKScenarios > scenarioCount) problems.push('summary.passAllKScenarios 不能大于 scenarioCount')
    else if (passAllKScenarios * 10000 < scenarioCount * RELEASE_MIN_PASS_ALL_K_RATE_BPS) {
      problems.push(`场景 pass^k 覆盖率低于 85%（${passAllKScenarios}/${scenarioCount}）`)
    }
  }
  const rows = report.scenarios
  if (!Array.isArray(rows)) {
    problems.push('缺少 scenarios 逐场景明细（verified 必须可核验 pass^k 分布）')
    return problems
  }
  const seen = new Set<string>()
  const rowPasses = new Map<string, number>()
  const rowTrialsById = new Map<string, number>()
  let sumPassed = 0
  let sumRuns = 0
  let allK = 0
  let sumTimeout = 0
  let sumError = 0
  let sumInputRequired = 0
  let rowsValid = true
  for (const row of rows) {
    if (!isPlainObject(row)) {
      problems.push('report.scenarios 的每一项必须是对象')
      rowsValid = false
      continue
    }
    const id = row.scenarioId
    const passed = row.passed
    const rowTrials = row.trials
    if (typeof id !== 'string' || !(SCENARIO_IDS as readonly string[]).includes(id)) {
      problems.push(`report.scenarios 含未知 scenarioId：${String(id)}`)
      rowsValid = false
      continue
    }
    if (seen.has(id)) {
      problems.push(`report.scenarios 重复 scenarioId：${id}`)
      rowsValid = false
      continue
    }
    seen.add(id)
    if (typeof passed !== 'number' || !Number.isInteger(passed) || passed < 0
      || typeof rowTrials !== 'number' || !Number.isInteger(rowTrials) || rowTrials < 1) {
      problems.push(`report.scenarios ${id} 的 passed/trials 必须是非负/正整数`)
      rowsValid = false
      continue
    }
    if (passed > rowTrials) {
      problems.push(`report.scenarios ${id} 的 passed 不能大于 trials`)
      rowsValid = false
      continue
    }
    if (typeof trials === 'number' && rowTrials !== trials) {
      problems.push(`report.scenarios ${id} 的 trials 必须等于 meta.trialsPerScenario`)
      rowsValid = false
      continue
    }
    if (passed * 3 < rowTrials) problems.push(`scenario ${id} 在 ${rowTrials} 次中通过率低于 1/3（${passed}/${rowTrials}）`)
    const rowTimeout = row.timeoutCount
    const rowError = row.errorCount
    const rowInputRequired = row.inputRequiredCount
    if (typeof rowTimeout !== 'number' || !Number.isInteger(rowTimeout) || rowTimeout < 0
      || typeof rowError !== 'number' || !Number.isInteger(rowError) || rowError < 0
      || typeof rowInputRequired !== 'number' || !Number.isInteger(rowInputRequired) || rowInputRequired < 0) {
      problems.push(`report.scenarios ${id} 的 timeoutCount/errorCount/inputRequiredCount 必须是非负整数`)
      rowsValid = false
      continue
    }
    sumPassed += passed
    sumRuns += rowTrials
    rowPasses.set(id, passed)
    rowTrialsById.set(id, rowTrials)
    if (passed === rowTrials) allK += 1
    sumTimeout += rowTimeout
    sumError += rowError
    sumInputRequired += rowInputRequired
  }
  for (const id of SCENARIO_IDS) {
    if (!seen.has(id)) {
      problems.push(`report.scenarios 缺少 ${id}`)
      rowsValid = false
    }
  }
  if (rowsValid) {
    if (totalRuns !== null && sumRuns !== totalRuns) problems.push('summary.totalRuns 与 scenarios 合计不一致')
    if (passedRuns !== null && sumPassed !== passedRuns) problems.push('summary.passedRuns 与 scenarios 合计不一致')
    if (passAllKScenarios !== null && allK !== passAllKScenarios) problems.push('summary.passAllKScenarios 与 scenarios 明细不一致')
    if (timeoutCount !== null && sumTimeout !== timeoutCount) problems.push('summary.timeoutCount 与 scenarios 合计不一致')
    if (errorCount !== null && sumError !== errorCount) problems.push('summary.errorCount 与 scenarios 合计不一致')
    if (inputRequiredCount !== null && sumInputRequired !== inputRequiredCount) problems.push('summary.inputRequiredCount 与 scenarios 合计不一致')
  }
  const runs = report.runs
  if (!Array.isArray(runs)) {
    problems.push('缺少 runs 逐 trial 明细（verified 必须能核验每次结果）')
    return problems
  }
  const runOk = new Map<string, number>()
  const runTrials = new Map<string, number>()
  const seenRunKeys = new Set<string>()
  let runsValid = true
  for (const run of runs) {
    if (!isPlainObject(run)) {
      problems.push('report.runs 的每一项必须是对象')
      runsValid = false
      continue
    }
    const id = run.scenarioId
    const runKey = run.runKey
    const trial = run.trial
    const ok = run.ok
    if (typeof id !== 'string' || !(SCENARIO_IDS as readonly string[]).includes(id)) {
      problems.push(`report.runs 含未知 scenarioId：${String(id)}`)
      runsValid = false
      continue
    }
    if (typeof runKey !== 'string' || runKey === '' || seenRunKeys.has(runKey)) {
      problems.push(`report.runs 的 runKey 必须是非空唯一字符串：${String(runKey)}`)
      runsValid = false
      continue
    }
    seenRunKeys.add(runKey)
    if (typeof trial !== 'number' || !Number.isInteger(trial) || trial < 1
      || typeof trials === 'number' && trial > trials || typeof ok !== 'boolean') {
      problems.push(`report.runs ${runKey} 的 trial/ok 必须合法`)
      runsValid = false
      continue
    }
    runTrials.set(id, (runTrials.get(id) ?? 0) + 1)
    if (ok) runOk.set(id, (runOk.get(id) ?? 0) + 1)
  }
  if (runsValid) {
    if (totalRuns !== null && runs.length !== totalRuns) problems.push('report.runs 数量与 summary.totalRuns 不一致')
    let runOkTotal = 0
    for (const id of SCENARIO_IDS) {
      const countForId = runTrials.get(id) ?? 0
      const okForId = runOk.get(id) ?? 0
      if (rowTrialsById.has(id) && countForId !== rowTrialsById.get(id)) {
        problems.push(`report.runs ${id} 的次数与 scenarios.trials 不一致`)
      }
      if (rowPasses.has(id) && okForId !== rowPasses.get(id)) {
        problems.push(`report.runs ${id} 的 ok 数 ${okForId} 与 scenarios.passed ${String(rowPasses.get(id))} 不一致`)
      }
      runOkTotal += okForId
    }
    if (passedRuns !== null && runOkTotal !== passedRuns) problems.push('summary.passedRuns 与 runs.ok 合计不一致')
  }
  return problems
}

function isFullCleanReleaseReport(report: Record<string, unknown>): boolean {
  return releaseReportProblems(report).length === 0
}

function validateRerunCommand(record: Record<string, unknown>, problems: string[]): void {
  if (typeof record.rerunCommand !== 'string' || !record.rerunCommand.includes('probe:behavior-eval:live')) {
    problems.push(`${RECORD_REL} 为 ${String(record.status)} 时必须写包含 probe:behavior-eval:live 的 rerunCommand`)
  }
}

export function verifyBehaviorEvalEvidence(root: string = REPO_ROOT): BehaviorEvalEvidenceReport {
  const problems: string[] = []
  const recordPath = join(root, RECORD_REL)
  if (!existsSync(recordPath)) {
    return {
      problems: ['缺少 docs/verification/behavior-eval-current.json；复跑模型行为评测后运行 pnpm behavior-eval:evidence --record <report>'],
      record: null,
    }
  }
  let record: unknown
  try {
    record = JSON.parse(readFileSync(recordPath, 'utf8'))
  } catch (error) {
    return { problems: [`${RECORD_REL} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`], record: null }
  }
  if (!isPlainObject(record)) return { problems: [`${RECORD_REL} 顶层必须是对象`], record: null }
  if (record.schema !== 1) problems.push(`${RECORD_REL} 的 schema 必须是 1`)
  if (typeof record.status !== 'string' || !VALID_STATUSES.has(record.status)) {
    problems.push(`${RECORD_REL} 的 status 必须是 verified、partial、failed 或 unverified`)
  }
  const verifiedAtMs = typeof record.verifiedAt === 'string' ? parseIsoDateUtcMs(record.verifiedAt) : null
  if (verifiedAtMs === null) {
    problems.push(`${RECORD_REL} 缺少合法 YYYY-MM-DD verifiedAt`)
  }
  if (typeof record.triggerDigest !== 'string' || !/^[0-9a-f]{64}$/.test(record.triggerDigest)) {
    problems.push(`${RECORD_REL} 缺少 64 位 triggerDigest`)
  } else if (record.status !== 'unverified' && record.triggerDigest !== computeBehaviorEvalTriggerDigest(root)) {
    problems.push(
      `${RECORD_REL} 的 triggerDigest 与当前 model-visible 触发面不一致；复跑 pnpm probe:behavior-eval:live --tier release --trials 3 --inherit-default-model 后更新记录`,
    )
  }
  if (record.status === 'unverified') {
    if (typeof record.unverifiedReason !== 'string' || record.unverifiedReason.trim() === '') {
      problems.push(`${RECORD_REL} 为 unverified 时必须写 unverifiedReason`)
    }
    if (typeof record.owner !== 'string' || !OWNER_RE.test(record.owner)) {
      problems.push(`${RECORD_REL} 为 unverified 时必须写合法 owner（如 @deals-owner）`)
    }
    validateRerunCommand(record, problems)
  } else if (record.status === 'partial' || record.status === 'failed') {
    if (typeof record.unverifiedReason !== 'string' || record.unverifiedReason.trim() === '') {
      problems.push(`${RECORD_REL} 为 ${record.status} 时必须写 unverifiedReason`)
    }
    if (typeof record.owner !== 'string' || !OWNER_RE.test(record.owner)) {
      problems.push(`${RECORD_REL} 为 ${record.status} 时必须写合法 owner（如 @deals-owner）`)
    }
    validateRerunCommand(record, problems)
    if (typeof record.report !== 'string' || record.report.trim() === '') {
      problems.push(`${RECORD_REL} 为 ${record.status} 时缺少 report 相对路径`)
    } else if (isAbsolute(record.report)) {
      problems.push(`${RECORD_REL} 的 report 必须是相对路径`)
    } else {
      const reportPath = resolve(root, record.report)
      const relReport = relative(root, reportPath)
      if (relReport.startsWith('..') || !existsSync(reportPath) || lstatSync(reportPath).isSymbolicLink()) {
        problems.push(`${RECORD_REL} 的 report 不存在、为符号链接或越出仓库根目录：${record.report}`)
      } else {
        try {
          const parsed = JSON.parse(readFileSync(reportPath, 'utf8')) as unknown
          if (!isPlainObject(parsed)) {
            problems.push(`${record.report} 顶层必须是对象`)
          } else {
            const meta = isPlainObject(parsed.meta) ? parsed.meta : null
            const summary = isPlainObject(parsed.summary) ? parsed.summary : null
            if (meta === null || typeof meta.triggerDigest !== 'string' || meta.triggerDigest !== record.triggerDigest) {
              problems.push(`${record.report} 的 meta.triggerDigest 缺失或与 ${RECORD_REL} 的 triggerDigest 不一致`)
            }
            if (summary === null) {
              problems.push(`${record.report} 缺少 summary`)
            } else {
              const totalRuns = Number(summary.totalRuns)
              const passedRuns = Number(summary.passedRuns)
              const scenarioCount = Number(summary.scenarioCount)
              const readNonNegInt = (val: unknown, field: string): number | null => {
                if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
                  problems.push(`${record.report} 的 summary.${field} 必须是非负整数`)
                  return null
                }
                return val
              }
              const timeoutCount = readNonNegInt(summary.timeoutCount, 'timeoutCount')
              const errorCount = readNonNegInt(summary.errorCount, 'errorCount')
              const inputRequiredCount = readNonNegInt(summary.inputRequiredCount, 'inputRequiredCount')
              if (!Number.isInteger(totalRuns) || totalRuns <= 0) {
                problems.push(`${record.report} 的 summary.totalRuns 必须是正整数`)
              }
              if (!Number.isInteger(passedRuns) || passedRuns < 0 || passedRuns > totalRuns) {
                problems.push(`${record.report} 的 summary.passedRuns 必须是 0..totalRuns 的整数`)
              }
              if (!Number.isInteger(scenarioCount) || scenarioCount <= 0) {
                problems.push(`${record.report} 的 summary.scenarioCount 必须是正整数`)
              }
              if (record.status === 'partial') {
                if (passedRuns <= 0) {
                  problems.push(`${record.report} 的 passedRuns 为 0，不应标为 partial（应标为 failed）`)
                }
                if (meta !== null && isFullCleanReleaseReport(parsed)) {
                  problems.push(`${record.report} 已满足 Release 质量门槛，不应标为 partial（请用 --record 记录为 verified）`)
                }
              } else {
                const hasAnyFailure = passedRuns < totalRuns
                  || (timeoutCount !== null && timeoutCount > 0)
                  || (errorCount !== null && errorCount > 0)
                  || (inputRequiredCount !== null && inputRequiredCount > 0)
                if (!hasAnyFailure) {
                  problems.push(`${record.report} 无任何失败/超时/错误/input-required，不应标为 failed`)
                }
              }
            }
          }
        } catch (error) {
          problems.push(`${record.report} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
  } else if (record.status === 'verified') {
    if (SCENARIO_IDS.length < MIN_RELEASE_SCENARIOS) {
      problems.push(`SCENARIO_IDS 数量 (${SCENARIO_IDS.length}) 低于 Release 最低门槛 (${MIN_RELEASE_SCENARIOS})`)
    }
    if (typeof record.report !== 'string' || record.report.trim() === '') {
      problems.push(`${RECORD_REL} 缺少 report 相对路径`)
    } else if (isAbsolute(record.report)) {
      problems.push(`${RECORD_REL} 的 report 必须是相对路径`)
    } else {
      const reportPath = resolve(root, record.report)
      const relReport = relative(root, reportPath)
      if (relReport.startsWith('..') || !existsSync(reportPath) || lstatSync(reportPath).isSymbolicLink()) {
        problems.push(`${RECORD_REL} 的 report 不存在或为符号链接：${record.report}`)
      } else {
        try {
          const report = JSON.parse(readFileSync(reportPath, 'utf8')) as Record<string, unknown>
          const summary = isPlainObject(report.summary) ? report.summary : null
          if (summary === null) {
            problems.push(`${record.report} 缺少 summary`)
          } else {
            if (summary.scenarioCount !== SCENARIO_IDS.length) {
              problems.push(`${record.report} 的 scenarioCount 必须是 ${SCENARIO_IDS.length}`)
            }
            for (const problem of releaseReportProblems(report)) problems.push(`${record.report} 的 ${problem}`)
            for (const field of ['timeoutCount', 'errorCount', 'inputRequiredCount'] as const) {
              const value = summary[field]
              if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
                problems.push(`${record.report} 的 summary.${field} 必须是非负整数（verified 不得缺省为 0）`)
              } else if (value !== 0) {
                problems.push(`${record.report} 记录了 ${field}`)
              }
            }
          }
          const meta = isPlainObject(report.meta) ? report.meta : null
          if (meta === null || Number(meta.trialsPerScenario ?? 0) < 3) {
            problems.push(`${record.report} 的 trialsPerScenario 必须 ≥ 3（pass^k 的 k 不得低于 3）`)
          }
          if (meta !== null && meta.tier !== undefined && meta.tier !== 'release') {
            problems.push(`${record.report} 的 verified 记录仅允许 release 档报告，禁止用 smoke 档冒充 verified`)
          }
          if (meta === null || typeof meta.triggerDigest !== 'string' || meta.triggerDigest !== record.triggerDigest) {
            problems.push(`${record.report} 的 meta.triggerDigest 缺失或与 ${RECORD_REL} 的 triggerDigest 不一致`)
          }
        } catch (error) {
          problems.push(`${record.report} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    if (typeof record.rawTranscriptAudit !== 'string' || record.rawTranscriptAudit.trim() === '') {
      problems.push(`${RECORD_REL} 缺少 rawTranscriptAudit（审过原始 transcript 的说明）`)
    }
  }
  const protocolPath = join(root, PROTOCOL_REL)
  if (existsSync(protocolPath)) {
    const protocolText = readFileSync(protocolPath, 'utf8')
    for (const id of SCENARIO_IDS) {
      if (!protocolText.includes(`\`${id}\``)) {
        problems.push(`${PROTOCOL_REL} 缺少当前 SCENARIO_IDS 场景说明：\`${id}\``)
      }
    }
    for (const slice of CAPABILITY_SLICE_IDS) {
      if (!protocolText.includes(`\`${slice}\``)) {
        problems.push(`${PROTOCOL_REL} 缺少当前 CAPABILITY_SLICE_IDS 切片说明：\`${slice}\``)
      }
    }
    if (protocolText.includes('8/8')) {
      problems.push(`${PROTOCOL_REL} 仍残留过期口径 "8/8"；请同步为当前 ${SCENARIO_IDS.length}/${SCENARIO_IDS.length}`)
    }
    if (protocolText.includes('6 核心场景 + 2 负向控制')) {
      problems.push(`${PROTOCOL_REL} 仍残留过期标题 "6 核心场景 + 2 负向控制"；请同步为 ${SCENARIO_IDS.length} 场景`)
    }
    if (protocolText.includes('14 天过期制')) {
      problems.push(`${PROTOCOL_REL} 仍残留过期口径 "14 天过期制"；请同步为四态证据模型`)
    }
  }
  return { problems, record }
}

const invokedAsScript = process.argv[1] !== undefined
  && existsSync(process.argv[1])
  && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invokedAsScript) {
  if (process.argv.includes('--print-digest')) {
    console.log(computeBehaviorEvalTriggerDigest())
  } else {
    const report = verifyBehaviorEvalEvidence()
    if (report.problems.length > 0) {
      for (const problem of report.problems) console.error(`✗ ${problem}`)
      process.exitCode = 1
    } else {
      console.log('behavior-eval-evidence: ok')
    }
  }
}
