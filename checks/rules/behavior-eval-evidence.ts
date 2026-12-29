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

function isFullCleanReleaseReport(report: Record<string, unknown>, meta: Record<string, unknown>, summary: Record<string, unknown>): boolean {
  return summary.scenarioCount === SCENARIO_IDS.length
    && summary.passAllKScenarios === summary.scenarioCount
    && Number(meta.trialsPerScenario ?? 0) >= 3
    && summary.timeoutCount === 0
    && summary.errorCount === 0
    && summary.inputRequiredCount === 0
    && meta.tier !== 'smoke'
    && report.schema === 1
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
                if (meta !== null && isFullCleanReleaseReport(parsed, meta, summary)) {
                  problems.push(`${record.report} 已满足完整 Release pass^3，不应标为 partial（请用 --record 记录为 verified）`)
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
            if (summary.passAllKScenarios !== summary.scenarioCount) {
              problems.push(`${record.report} 不是全场景 pass^k：${String(summary.passAllKScenarios)}/${String(summary.scenarioCount)}`)
            }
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
