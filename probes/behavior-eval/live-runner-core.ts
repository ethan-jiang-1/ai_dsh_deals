/**
 * Pure helpers for the opt-in live model behavior evaluation runner (`probes/behavior-eval/live-runner.ts`).
 * Strictly zero explicit `any` and zero plugin runtime dependencies (uses devDep `yaml`).
 */
import { chmodSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { stringify as stringifyYaml } from 'yaml'
import { releaseReportProblems } from '../../checks/rules/behavior-eval-evidence.ts'
import { redactSecrets } from '../../tools/governance/behavior-eval-redact.ts'
import { computePassAllK } from './blind-ab-protocol.ts'
import { SCENARIO_IDS, type GradeResult, type ScenarioId } from './organic-scenarios.ts'
import {
  CAPABILITY_SLICE_IDS,
  SCENARIO_META,
  SMOKE_SCENARIO_IDS,
  scenariosForSlice,
  type CapabilitySliceId,
  type EvalTier,
} from './scenario-ids.ts'
import { parseSessionLogFile, type ParsedTranscript } from './transcript-parser.ts'

const KNOWN_VALUE_FLAGS = new Set(['--trials', '--scenarios', '--tier', '--slice', '--timeout-ms', '--out', '--provider', '--model', '--api-key-env', '--concurrency'])
const KNOWN_BOOL_FLAGS = new Set(['--inherit-default-model', '--keep', '--dry-run'])
const SKIPPED_SCAN_DIRS = new Set(['profiles', 'node_modules'])
const ENV_NAME_RE = /^[A-Z_][A-Z0-9_]*$/
const CREDENTIAL_ENV_SUFFIX_RE = /(?:_KEY|_TOKEN|_SECRET|_CREDENTIAL)$/
const FORBIDDEN_ENV_NAMES: ReadonlySet<string> = new Set([
  'PATH', 'HOME', 'SHELL', 'USER', 'LOGNAME', 'PWD', 'OLDPWD', 'TMPDIR',
  'NODE_OPTIONS', 'NODE_PATH', 'DSH_HOME', 'SSH_AUTH_SOCK', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY',
])
const FORBIDDEN_ENV_PREFIXES: readonly string[] = ['LD_', 'DYLD_', 'DEALS_', 'NPM_']
const DEFAULT_API_KEY_ENV_BY_PROVIDER: Readonly<Record<string, string>> = Object.freeze({
  'deepseek-official': 'DEEPSEEK_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
})
const DOCUMENTED_PROVIDER_ENV_NAMES: ReadonlySet<string> = new Set(Object.values(DEFAULT_API_KEY_ENV_BY_PROVIDER))

function validateApiKeyEnvName(rawEnv: string): string {
  const trimmed = rawEnv.trim()
  const safeShown = redactSecrets(trimmed)
  if (!ENV_NAME_RE.test(trimmed)) {
    throw new Error(`invalid --api-key-env "${safeShown}" (expected uppercase env var name matching /^[A-Z_][A-Z0-9_]*$/)`)
  }
  if (FORBIDDEN_ENV_NAMES.has(trimmed) || FORBIDDEN_ENV_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    throw new Error(`invalid --api-key-env "${safeShown}" (refusing non-credential or security-sensitive env var)`)
  }
  if (!DOCUMENTED_PROVIDER_ENV_NAMES.has(trimmed) && !CREDENTIAL_ENV_SUFFIX_RE.test(trimmed)) {
    throw new Error(`invalid --api-key-env "${safeShown}" (expected documented provider key env or *_KEY/*_TOKEN/*_SECRET/*_CREDENTIAL)`)
  }
  return trimmed
}

export interface LiveRunnerOptions {
  readonly tier: EvalTier
  readonly slices: readonly CapabilitySliceId[] | null
  readonly trials: number
  readonly scenarios: readonly ScenarioId[]
  readonly inheritDefaultModel: boolean
  readonly timeoutMs: number
  readonly outPath: string | null
  readonly keep: boolean
  readonly dryRun: boolean
  readonly provider: string | null
  readonly model: string | null
  readonly apiKeyEnv: string | null
  readonly concurrency: number
}

export function resolveApiKeyEnvName(provider: string, explicitEnv: string | null): string {
  if (explicitEnv !== null) {
    return validateApiKeyEnvName(explicitEnv)
  }
  const mapped = DEFAULT_API_KEY_ENV_BY_PROVIDER[provider]
  if (mapped) return mapped
  throw new Error(`custom provider "${provider}" requires explicit --api-key-env <ENV_VAR>`)
}

export interface IsolatedEnvModelOverlayResult {
  readonly overlayPath: string
  readonly provider: string
  readonly model: string
  readonly apiKeyEnv: string
}

/**
 * Generate a minimal Cordis patch inside an isolated temp `$DSH_HOME` leveraging
 * upstream DSH's native `process.env` credential fallback (zero read/write to `~/.dsh`,
 * and secret values are never written to disk).
 */
export function buildIsolatedEnvModelOverlay({
  targetHome,
  provider,
  model,
  apiKeyEnv,
  env = process.env,
}: {
  readonly targetHome: string
  readonly provider: string
  readonly model: string
  readonly apiKeyEnv: string
  readonly env?: NodeJS.ProcessEnv
}): IsolatedEnvModelOverlayResult {
  const cleanProvider = provider.trim()
  const cleanModel = model.trim()
  if (cleanProvider === '' || cleanModel === '') {
    throw new Error('provider and model must be non-empty strings')
  }
  const checkedEnvName = resolveApiKeyEnvName(cleanProvider, apiKeyEnv)
  const rawVal = env[checkedEnvName]
  if (typeof rawVal !== 'string' || rawVal.trim() === '') {
    throw new Error(`required API key env var ${checkedEnvName} is unset or empty; export ${checkedEnvName} before running isolated live eval`)
  }
  const entries: Array<Record<string, unknown>> = [
    {
      id: 'agent-default-model',
      name: '@deepseek-ai/dsh-agent-default-model',
      config: {
        provider: cleanProvider,
        model: cleanModel,
      },
    },
  ]
  if (cleanProvider === 'deepseek-official') {
    entries.push({
      id: 'llm-deepseek',
      name: '@deepseek-ai/dsh-llm-deepseek-api-key',
      config: {
        apiKeyEnv: checkedEnvName,
      },
    })
  } else {
    entries.push({
      id: 'llm-pi-ai',
      name: '@deepseek-ai/dsh-llm-pi-ai',
      config: {
        providers: {
          [cleanProvider]: {
            apiKeyEnv: checkedEnvName,
          },
        },
      },
    })
  }
  const overlayPath = join(targetHome, 'env-model.patch.yml')
  mkdirSync(dirname(overlayPath), { recursive: true })
  const header = '# Generated for isolated process.env live eval (zero read/write to ~/.dsh).\n# References env var name only; secret value is never persisted.\n'
  writeFileSync(overlayPath, header + stringifyYaml(entries), { encoding: 'utf8', mode: 0o600 })
  chmodSync(overlayPath, 0o600)
  return {
    overlayPath,
    provider: cleanProvider,
    model: cleanModel,
    apiKeyEnv: checkedEnvName,
  }
}

export interface LiveRunTrialRecord {
  readonly runKey: string
  readonly scenarioId: ScenarioId
  readonly trial: number
  readonly sessionId: string | null
  readonly stopReason: string
  readonly pendingInput: readonly string[]
  readonly durationMs: number
  readonly ok: boolean
  readonly observedTools: readonly string[]
  readonly reasons: readonly string[]
  readonly logPath: string | null
  readonly error: string | null
}

export interface ScenarioAggregate {
  readonly scenarioId: ScenarioId
  readonly trials: number
  readonly passed: number
  readonly passRate: number
  readonly passAllK: number
  readonly inputRequiredCount: number
  readonly timeoutCount: number
  readonly errorCount: number
  readonly failureReasons: readonly string[]
}

export interface BaselineReportMeta {
  readonly tier: EvalTier
  readonly generatedAt: string
  readonly asOf: string
  readonly provider: string | null
  readonly model: string | null
  readonly trialsPerScenario: number
  readonly timeoutMs: number
  readonly triggerDigest?: string
}

export interface SliceAggregate {
  readonly slice: CapabilitySliceId
  readonly scenarioCount: number
  readonly totalRuns: number
  readonly passedRuns: number
  readonly passRate: number
  readonly passAllKScenarios: number
  readonly scenarioIds: readonly ScenarioId[]
}

export interface LatencySpreadSummary {
  readonly minMs: number
  readonly medianMs: number
  readonly maxMs: number
  readonly iqrMs: number
}

export interface BaselineReport {
  readonly schema: 1
  readonly meta: BaselineReportMeta
  readonly summary: {
    readonly scenarioCount: number
    readonly totalRuns: number
    readonly passedRuns: number
    readonly overallPassRate: number
    readonly passAllKScenarios: number
    readonly passAllKRate: number
    readonly inputRequiredCount: number
    readonly timeoutCount: number
    readonly errorCount: number
    readonly ittPassRate: number
    readonly perProtocolRuns: number
    readonly perProtocolPassRate: number
    readonly latencySpread: LatencySpreadSummary
  }
  readonly slices: readonly SliceAggregate[]
  readonly scenarios: readonly ScenarioAggregate[]
  readonly runs: readonly LiveRunTrialRecord[]
}

function isScenarioId(raw: string): raw is ScenarioId {
  return (SCENARIO_IDS as readonly string[]).includes(raw)
}

function isCapabilitySliceId(raw: string): raw is CapabilitySliceId {
  return (CAPABILITY_SLICE_IDS as readonly string[]).includes(raw)
}

function parsePositiveInt(raw: string, flag: string, min: number): number {
  if (!/^\d+$/.test(raw)) {
    throw new Error(`${flag} must be a positive integer >= ${min} (got "${raw}")`)
  }
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < min) {
    throw new Error(`${flag} must be an integer >= ${min} (got "${raw}")`)
  }
  return value
}

export function parseLiveRunnerArgs(argv: readonly string[]): LiveRunnerOptions {
  const seen = new Set<string>()
  const values = new Map<string, string>()
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (KNOWN_BOOL_FLAGS.has(token)) {
      if (seen.has(token)) throw new Error(`duplicate flag: ${token}`)
      seen.add(token)
      continue
    }
    if (!KNOWN_VALUE_FLAGS.has(token)) {
      throw new Error(`unknown flag: ${token}`)
    }
    if (seen.has(token)) throw new Error(`duplicate flag: ${token}`)
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`flag ${token} requires a non-flag value`)
    }
    seen.add(token)
    values.set(token, next)
    i += 1
  }

  let tier: EvalTier = 'release'
  if (values.has('--tier')) {
    const rawTier = values.get('--tier')!.trim()
    if (rawTier !== 'smoke' && rawTier !== 'release') {
      throw new Error(`invalid --tier "${rawTier}" (expected smoke|release)`)
    }
    tier = rawTier
  }

  if (values.has('--scenarios') && values.has('--slice')) {
    throw new Error('--scenarios and --slice cannot be combined')
  }

  const defaultTrials = tier === 'smoke' ? 1 : 3
  const minTrials = tier === 'smoke' ? 1 : 2
  const trials = values.has('--trials')
    ? parsePositiveInt(values.get('--trials')!, '--trials', minTrials)
    : defaultTrials
  const timeoutMs = values.has('--timeout-ms')
    ? parsePositiveInt(values.get('--timeout-ms')!, '--timeout-ms', 1000)
    : 120_000

  let slices: CapabilitySliceId[] | null = null
  let scenarios: ScenarioId[] = tier === 'smoke' ? [...SMOKE_SCENARIO_IDS] : [...SCENARIO_IDS]
  if (values.has('--slice')) {
    const rawSliceCsv = values.get('--slice')!.trim()
    if (rawSliceCsv === '') throw new Error('--slice must not be empty')
    const parsedSlices: CapabilitySliceId[] = []
    const uniqueSlices = new Set<string>()
    for (const part of rawSliceCsv.split(',')) {
      const sliceId = part.trim()
      if (!isCapabilitySliceId(sliceId)) {
        throw new Error(`invalid slice "${sliceId}" (expected ${CAPABILITY_SLICE_IDS.join('|')})`)
      }
      if (!uniqueSlices.has(sliceId)) {
        uniqueSlices.add(sliceId)
        parsedSlices.push(sliceId)
      }
    }
    slices = parsedSlices
    const selected = new Set<ScenarioId>()
    for (const sliceId of parsedSlices) {
      for (const id of scenariosForSlice(sliceId)) selected.add(id)
    }
    scenarios = SCENARIO_IDS.filter((id) => selected.has(id))
  } else if (values.has('--scenarios')) {
    const rawCsv = values.get('--scenarios')!.trim()
    if (rawCsv === '') throw new Error('--scenarios must not be empty')
    const parsed: ScenarioId[] = []
    const unique = new Set<string>()
    for (const part of rawCsv.split(',')) {
      const id = part.trim()
      if (!isScenarioId(id)) {
        throw new Error(`invalid scenario "${id}" (expected ${SCENARIO_IDS.join('|')})`)
      }
      if (!unique.has(id)) {
        unique.add(id)
        parsed.push(id)
      }
    }
    scenarios = parsed
  }

  const outPath = values.has('--out') ? values.get('--out')!.trim() : null
  if (outPath === '') throw new Error('--out must be a non-empty path')

  const hasProvider = values.has('--provider')
  const hasModel = values.has('--model')
  if (hasProvider !== hasModel) {
    throw new Error('--provider and --model must be supplied together')
  }
  const provider = hasProvider ? values.get('--provider')!.trim() : null
  const model = hasModel ? values.get('--model')!.trim() : null
  if (hasProvider && (provider === '' || model === '')) {
    throw new Error('--provider and --model must be non-empty values')
  }

  const inheritDefaultModel = seen.has('--inherit-default-model')
  const dryRun = seen.has('--dry-run')
  const keep = seen.has('--keep')

  const hasApiKeyEnv = values.has('--api-key-env')
  if (inheritDefaultModel && hasApiKeyEnv) {
    throw new Error('--inherit-default-model and --api-key-env cannot be combined')
  }
  const rawApiKeyEnv = hasApiKeyEnv ? validateApiKeyEnvName(values.get('--api-key-env')!) : null
  let apiKeyEnv: string | null = rawApiKeyEnv
  if (!inheritDefaultModel && provider !== null) {
    apiKeyEnv = resolveApiKeyEnvName(provider, rawApiKeyEnv)
  }

  const concurrency = values.has('--concurrency')
    ? parsePositiveInt(values.get('--concurrency')!, '--concurrency', 1)
    : 4

  if (!dryRun && !inheritDefaultModel && (provider === null || model === null)) {
    throw new Error('live online runs require either --inherit-default-model or isolated --provider <id> --model <id> [--api-key-env <ENV>] (or pass --dry-run to validate workspaces offline)')
  }

  return {
    tier,
    slices,
    trials,
    scenarios,
    inheritDefaultModel,
    timeoutMs,
    outPath,
    keep,
    dryRun,
    provider,
    model,
    apiKeyEnv,
    concurrency,
  }
}

export function findPersistedSessionLog(
  dshHome: string,
  sessionId: string,
): { readonly logPath: string; readonly transcript: ParsedTranscript } {
  const cleanId = sessionId.trim()
  if (cleanId === '') throw new Error('sessionId must be non-empty')

  const matches: Array<{ logPath: string; transcript: ParsedTranscript }> = []
  const stack: string[] = [dshHome]
  while (stack.length > 0) {
    const dir = stack.pop()!
    const rootStat = lstatSync(dir)
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) continue
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      const stat = lstatSync(full)
      if (stat.isSymbolicLink()) {
        if (entry.name.endsWith('.jsonl') || entry.name.endsWith('.jsonl.zstd')) {
          throw new Error(`symlinked session log refused inside DSH_HOME: ${relative(dshHome, full)}`)
        }
        continue
      }
      if (stat.isDirectory()) {
        if (dir === dshHome && SKIPPED_SCAN_DIRS.has(entry.name)) continue
        if (SKIPPED_SCAN_DIRS.has(entry.name) && entry.name === 'node_modules') continue
        stack.push(full)
        continue
      }
      if (!stat.isFile()) continue
      if (!entry.name.endsWith('.jsonl') && !entry.name.endsWith('.jsonl.zstd')) continue
      try {
        const transcript = parseSessionLogFile(full, dshHome)
        if (transcript.header.id === cleanId) {
          matches.push({ logPath: full, transcript })
        }
      } catch (err) {
        // Unrelated/in-flight log files outside this session are ignored unless
        // a path segment itself matches our requested sessionId.
        const relSegments = relative(dshHome, full).split(/[\\/]/)
        const leaf = basename(full)
        const matchesSegment = relSegments.includes(cleanId)
          || leaf === `${cleanId}.jsonl`
          || leaf === `${cleanId}.jsonl.zstd`
        if (matchesSegment) {
          const detail = err instanceof Error ? err.message : String(err)
          throw new Error(`matching session log for ${cleanId} failed strict v4 parse: ${relative(dshHome, full)} (${detail})`)
        }
      }
    }
  }

  if (matches.length === 0) {
    throw new Error(`no persisted v4 session log found for sessionId "${cleanId}" under DSH_HOME`)
  }
  if (matches.length > 1) {
    throw new Error(`multiple conflicting v4 session logs found for sessionId "${cleanId}": ${matches.map((m) => relative(dshHome, m.logPath)).join(', ')}`)
  }
  return matches[0]
}

export const redactForReport = redactSecrets

export function deriveAsOfFromTranscript(transcript: ParsedTranscript, fallbackIso: string): string {
  const createdAt = transcript.header.createdAt
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt) || createdAt <= 0) {
    return fallbackIso
  }
  const dt = new Date(createdAt)
  if (!Number.isFinite(dt.getTime())) return fallbackIso
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function gradeToTrialRecord(
  meta: {
    readonly runKey: string
    readonly scenarioId: ScenarioId
    readonly trial: number
    readonly sessionId: string | null
    readonly stopReason: string
    readonly pendingInput: readonly string[]
    readonly durationMs: number
    readonly logPath: string | null
  },
  grade: GradeResult,
): LiveRunTrialRecord {
  const stopOk = meta.stopReason === 'idle'
  const combinedReasons = stopOk
    ? grade.reasons
    : [`turn stopped with reason=${meta.stopReason}`, ...grade.reasons]
  return {
    runKey: meta.runKey,
    scenarioId: meta.scenarioId,
    trial: meta.trial,
    sessionId: meta.sessionId,
    stopReason: meta.stopReason,
    pendingInput: meta.pendingInput.map(redactForReport),
    durationMs: meta.durationMs,
    ok: stopOk && grade.ok,
    observedTools: grade.observedTools.map(redactForReport),
    reasons: combinedReasons.map(redactForReport),
    logPath: meta.logPath,
    error: null,
  }
}

export function aggregateBaselineReport(
  records: readonly LiveRunTrialRecord[],
  meta: BaselineReportMeta,
): BaselineReport {
  const sanitizedRuns: LiveRunTrialRecord[] = records.map((r) => ({
    ...r,
    pendingInput: r.pendingInput.map(redactForReport),
    observedTools: r.observedTools.map(redactForReport),
    reasons: r.reasons.map(redactForReport),
    error: r.error === null ? null : redactForReport(r.error),
  }))

  const grouped = new Map<ScenarioId, LiveRunTrialRecord[]>()
  for (const run of sanitizedRuns) {
    const list = grouped.get(run.scenarioId)
    if (list) list.push(run)
    else grouped.set(run.scenarioId, [run])
  }

  const scenarios: ScenarioAggregate[] = []
  let totalRuns = 0
  let passedRuns = 0
  let passAllKScenarios = 0
  let inputRequiredCount = 0
  let timeoutCount = 0
  let errorCount = 0

  for (const id of SCENARIO_IDS) {
    const list = grouped.get(id)
    if (!list || list.length === 0) continue
    const outcomes = list.map((r) => r.ok)
    const passed = outcomes.filter(Boolean).length
    const passAllK = outcomes.length >= 2 ? computePassAllK(outcomes) : (outcomes[0] ? 1 : 0)
    const scInputReq = list.filter((r) => r.stopReason === 'input-required').length
    const scTimeout = list.filter((r) => r.stopReason === 'timeout').length
    const scErr = list.filter((r) => r.stopReason === 'error' || r.error !== null).length
    const reasons = [...new Set(list.flatMap((r) => (r.error ? [r.error, ...r.reasons] : r.reasons)))]

    totalRuns += list.length
    passedRuns += passed
    passAllKScenarios += passAllK
    inputRequiredCount += scInputReq
    timeoutCount += scTimeout
    errorCount += scErr

    scenarios.push({
      scenarioId: id,
      trials: list.length,
      passed,
      passRate: Number((passed / list.length).toFixed(4)),
      passAllK,
      inputRequiredCount: scInputReq,
      timeoutCount: scTimeout,
      errorCount: scErr,
      failureReasons: reasons,
    })
  }

  const durations = sanitizedRuns.map((r) => r.durationMs).filter((d) => Number.isFinite(d) && d >= 0).sort((a, b) => a - b)
  const pickDur = (p: number) => durations.length === 0 ? 0 : durations[Math.min(durations.length - 1, Math.floor((durations.length - 1) * p))]
  const medianMs = durations.length === 0
    ? 0
    : (durations.length % 2 === 1 ? durations[(durations.length - 1) / 2] : (durations[durations.length / 2 - 1] + durations[durations.length / 2]) / 2)
  const latencySpread: LatencySpreadSummary = {
    minMs: durations.length === 0 ? 0 : durations[0],
    medianMs: Number(medianMs.toFixed(1)),
    maxMs: durations.length === 0 ? 0 : durations[durations.length - 1],
    iqrMs: Number(Math.max(0, pickDur(0.75) - pickDur(0.25)).toFixed(1)),
  }
  const perProtocolList = sanitizedRuns.filter((r) => r.stopReason === 'idle' && r.error === null)
  const perProtocolPassed = perProtocolList.filter((r) => r.ok).length
  const overallPassRate = totalRuns === 0 ? 0 : Number((passedRuns / totalRuns).toFixed(4))

  const sliceAggregates: SliceAggregate[] = []
  for (const sliceId of CAPABILITY_SLICE_IDS) {
    const sliceScenarios = scenarios.filter((s) => SCENARIO_META[s.scenarioId].slice === sliceId)
    if (sliceScenarios.length === 0) continue
    const sliceTotalRuns = sliceScenarios.reduce((sum, s) => sum + s.trials, 0)
    const slicePassedRuns = sliceScenarios.reduce((sum, s) => sum + s.passed, 0)
    const slicePassAllK = sliceScenarios.reduce((sum, s) => sum + s.passAllK, 0)
    sliceAggregates.push({
      slice: sliceId,
      scenarioCount: sliceScenarios.length,
      totalRuns: sliceTotalRuns,
      passedRuns: slicePassedRuns,
      passRate: sliceTotalRuns === 0 ? 0 : Number((slicePassedRuns / sliceTotalRuns).toFixed(4)),
      passAllKScenarios: slicePassAllK,
      scenarioIds: sliceScenarios.map((s) => s.scenarioId),
    })
  }

  return {
    schema: 1,
    meta: {
      ...meta,
      provider: meta.provider === null ? null : redactForReport(meta.provider),
      model: meta.model === null ? null : redactForReport(meta.model),
    },
    summary: {
      scenarioCount: scenarios.length,
      totalRuns,
      passedRuns,
      overallPassRate,
      passAllKScenarios,
      passAllKRate: scenarios.length === 0 ? 0 : Number((passAllKScenarios / scenarios.length).toFixed(4)),
      inputRequiredCount,
      timeoutCount,
      errorCount,
      ittPassRate: overallPassRate,
      perProtocolRuns: perProtocolList.length,
      perProtocolPassRate: perProtocolList.length === 0 ? 0 : Number((perProtocolPassed / perProtocolList.length).toFixed(4)),
      latencySpread,
    },
    slices: sliceAggregates,
    scenarios,
    runs: sanitizedRuns,
  }
}

export function expectedTurnsGradeOption(turnCount: number | undefined): { readonly expectedTurns?: number } {
  return turnCount !== undefined && turnCount > 1 ? { expectedTurns: turnCount } : {}
}

export function liveRunnerExitCode(report: BaselineReport): number {
  if (report.meta.tier === 'release') return releaseReportProblems(report).length === 0 ? 0 : 1
  return report.summary.passAllKScenarios === report.summary.scenarioCount ? 0 : 1
}

export interface LiveReportScenarioComparison {
  readonly scenarioId: ScenarioId
  readonly trials: number
  readonly baselinePassed: number
  readonly candidatePassed: number
  readonly baselinePassRate: number
  readonly candidatePassRate: number
  readonly deltaPassRate: number
}

export interface LiveReportComparison {
  readonly comparable: true
  readonly scenarioCount: number
  readonly baselineOverallPassRate: number
  readonly candidateOverallPassRate: number
  readonly deltaOverallPassRate: number
  readonly baselinePassedRuns: number
  readonly candidatePassedRuns: number
  readonly totalRuns: number
  readonly improved: readonly ScenarioId[]
  readonly regressed: readonly ScenarioId[]
  readonly unchanged: readonly ScenarioId[]
  readonly scenarios: readonly LiveReportScenarioComparison[]
  readonly verdict: 'candidate-better' | 'candidate-worse' | 'tie'
}

export function compareLiveRunnerReports(baseline: BaselineReport, candidate: BaselineReport): LiveReportComparison {
  if (baseline.schema !== 1 || candidate.schema !== 1) throw new Error('live-runner reports must have schema:1')
  if (!Array.isArray(baseline.runs) || !Array.isArray(candidate.runs)) throw new Error('live-runner reports must contain runs[]')
  for (const report of [baseline, candidate]) {
    const runKeys = new Set<string>()
    const trialsByScenario = new Map<ScenarioId, Set<number>>()
    for (const run of report.runs) {
      if (run === null || typeof run !== 'object') throw new Error('report runs[] entries must be objects')
      if (typeof run.scenarioId !== 'string' || !SCENARIO_IDS.includes(run.scenarioId)) throw new Error(`unknown scenarioId in report: ${String(run.scenarioId)}`)
      if (!Number.isSafeInteger(run.trial) || run.trial < 1) throw new Error(`invalid trial in report for ${run.scenarioId}`)
      if (typeof run.ok !== 'boolean') throw new Error(`invalid ok flag in report for ${run.scenarioId}`)
      if (typeof run.runKey !== 'string' || run.runKey.trim() === '') throw new Error(`invalid runKey in report for ${run.scenarioId}`)
      if (runKeys.has(run.runKey)) throw new Error(`duplicate runKey in report: ${run.runKey}`)
      runKeys.add(run.runKey)
      const trials = trialsByScenario.get(run.scenarioId) ?? new Set<number>()
      if (trials.has(run.trial)) throw new Error(`duplicate trial ${run.trial} for ${run.scenarioId} in report`)
      trials.add(run.trial)
      trialsByScenario.set(run.scenarioId, trials)
    }
    for (const [scenarioId, trials] of trialsByScenario) {
      for (let trial = 1; trial <= trials.size; trial += 1) {
        if (!trials.has(trial)) throw new Error(`trial sequence for ${scenarioId} must be contiguous 1..${trials.size}`)
      }
    }
  }
  const group = (report: BaselineReport): Map<ScenarioId, { passed: number; trials: number }> => {
    const map = new Map<ScenarioId, { passed: number; trials: number }>()
    for (const run of report.runs) {
      const entry = map.get(run.scenarioId) ?? { passed: 0, trials: 0 }
      entry.trials += 1
      if (run.ok) entry.passed += 1
      map.set(run.scenarioId, entry)
    }
    return map
  }
  const baseGroups = group(baseline)
  const candGroups = group(candidate)
  const baselineIds = [...baseGroups.keys()].sort()
  const candidateIds = [...candGroups.keys()].sort()
  if (baselineIds.length === 0) throw new Error('baseline live-runner report has no runs')
  if (baselineIds.join('\u0000') !== candidateIds.join('\u0000')) {
    throw new Error(`baseline and candidate report scenarios differ (baseline=${baselineIds.join(',')}; candidate=${candidateIds.join(',')})`)
  }
  const trialSets = (report: BaselineReport): Map<ScenarioId, readonly number[]> => {
    const map = new Map<ScenarioId, Set<number>>()
    for (const run of report.runs) {
      const set = map.get(run.scenarioId) ?? new Set<number>()
      set.add(run.trial)
      map.set(run.scenarioId, set)
    }
    return new Map([...map.entries()].map(([id, set]) => [id, [...set].sort((a, b) => a - b)]))
  }
  const baselineTrials = trialSets(baseline)
  const candidateTrials = trialSets(candidate)
  for (const scenarioId of baselineIds) {
    const a = baselineTrials.get(scenarioId)?.join(',') ?? ''
    const b = candidateTrials.get(scenarioId)?.join(',') ?? ''
    if (a !== b) throw new Error(`baseline and candidate trial sets differ for ${scenarioId} (baseline=[${a}]; candidate=[${b}])`)
  }
  const scenarios: LiveReportScenarioComparison[] = []
  for (const scenarioId of baselineIds) {
    const base = baseGroups.get(scenarioId)
    const cand = candGroups.get(scenarioId)
    if (base === undefined || cand === undefined) throw new Error(`missing scenario ${scenarioId} in report`)
    if (base.trials !== cand.trials) throw new Error(`baseline and candidate trial counts differ for ${scenarioId} (${base.trials} vs ${cand.trials})`)
    if (base.trials === 0) throw new Error(`scenario ${scenarioId} has no trials`)
    scenarios.push({
      scenarioId,
      trials: base.trials,
      baselinePassed: base.passed,
      candidatePassed: cand.passed,
      baselinePassRate: base.passed / base.trials,
      candidatePassRate: cand.passed / cand.trials,
      deltaPassRate: (cand.passed - base.passed) / base.trials,
    })
  }
  const improved = scenarios.filter((item) => item.deltaPassRate > 0).map((item) => item.scenarioId)
  const regressed = scenarios.filter((item) => item.deltaPassRate < 0).map((item) => item.scenarioId)
  const unchanged = scenarios.filter((item) => item.deltaPassRate === 0).map((item) => item.scenarioId)
  const baselinePassedRuns = scenarios.reduce((total, item) => total + item.baselinePassed, 0)
  const candidatePassedRuns = scenarios.reduce((total, item) => total + item.candidatePassed, 0)
  const totalRuns = scenarios.reduce((total, item) => total + item.trials, 0)
  return {
    comparable: true,
    scenarioCount: scenarios.length,
    baselineOverallPassRate: baselinePassedRuns / totalRuns,
    candidateOverallPassRate: candidatePassedRuns / totalRuns,
    deltaOverallPassRate: (candidatePassedRuns - baselinePassedRuns) / totalRuns,
    baselinePassedRuns,
    candidatePassedRuns,
    totalRuns,
    improved,
    regressed,
    unchanged,
    scenarios,
    verdict: regressed.length > 0 ? 'candidate-worse' : improved.length > 0 ? 'candidate-better' : 'tie',
  }
}
