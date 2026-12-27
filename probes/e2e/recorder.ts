/**
 * Structured E2E run recorder: manifest, append-only trace.jsonl, RE-61 Gate 03 receipt.json,
 * network/console logs, inspector summary, failure dump, screenshots, and replay metadata.
 *
 * All URLs, errors, logs, stack traces, and paths are redacted before persisting.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { redactToken } from '../shared/page-diagnostics.ts'
import type { FixtureId } from './fixtures.ts'

/**
 * Artifact-safe redaction: tokens plus this machine's home/repo/temp-path
 * prefixes. E2E run artifacts are shareable evidence and must not leak a
 * personal absolute path (AGENTS hard constraint: no local private paths).
 */
export function redactE2eArtifact(text: string): string {
  let out = redactToken(String(text))
  const home = homedir()
  if (home && home !== '/') out = out.split(home).join('<home>')
  const cwd = process.cwd()
  if (cwd && cwd !== '/' && cwd !== home) out = out.split(cwd).join('<repo>')
  const tmp = tmpdir()
  if (tmp && tmp !== '/' && tmp !== home) out = out.split(tmp).join('<tmp>')
  out = out.replace(/(?:\/Users\/|\/home\/)[^/\s"'<>]+/g, '<user>')
  out = out.replace(/[A-Za-z]:\\Users\\[^\\\s"'<>]+/g, '<user>')
  return out
}

export interface TraceEntry {
  readonly seq: number
  readonly stepId: string
  readonly action: string
  readonly startedAt: string
  readonly durationMs: number
  readonly status: 'pass' | 'fail'
  readonly dualTrackOracle?: {
    readonly ok: boolean
    readonly summary: string
  }
  readonly screenshot?: string
  readonly error?: string
}

export interface NetworkLogEntry {
  readonly ts: string
  readonly method?: string
  readonly url: string
  readonly status?: number
  readonly errorText?: string
  readonly dealsApi: boolean
}

export interface ConsoleLogEntry {
  readonly ts: string
  readonly level: string
  readonly text: string
}

export interface E2eReceipt {
  readonly schema: 1
  readonly scenario_id: string
  readonly fixture_id: FixtureId
  readonly status: 'passed' | 'failed'
  readonly requests_observed: number
  readonly deals_api_requests: number
  readonly runtime_issues: number
  readonly console_errors?: number
  readonly network_http_errors?: number
  readonly steps: number
  readonly bare_sleep_count: number
  readonly dual_track_checks: number
  readonly dual_track_failures: number
  readonly duration_ms: number
  readonly run_meta: {
    readonly no_claim: readonly string[]
    readonly live_smoke: string
    readonly inspector_enabled: boolean
  }
  readonly scenarios: readonly {
    readonly id: string
    readonly status: 'passed' | 'failed'
    readonly steps: number
    readonly bare_sleep_count: number
  }[]
}

export interface FailureDump {
  readonly scenarioId: string
  readonly stepId: string
  readonly action: string
  readonly error: string
  readonly stack: string
  readonly url: string
  readonly viewport: { readonly width: number; readonly height: number }
  readonly bodyExcerpt: string
  readonly snapshotMeta?: Record<string, unknown> | null
  readonly screenshot?: string
  readonly screenshotError?: string
  readonly durationMs: number
  readonly console: readonly ConsoleLogEntry[]
  readonly network: readonly NetworkLogEntry[]
  readonly runtimeIssues: readonly { readonly kind: string; readonly text: string }[]
}

export interface RunManifest {
  readonly schema: 1
  readonly runId: string
  readonly scenarioId: string
  readonly fixtureId: FixtureId
  readonly startedAt: string
  readonly finishedAt?: string
  readonly status?: 'passed' | 'failed'
  readonly viewport: { readonly width: number; readonly height: number }
  readonly theme: 'light' | 'dark'
  readonly locale: 'zh' | 'en'
  readonly inspectorEnabled: boolean
  readonly demo: boolean
  readonly replayCommand: string
  readonly fixtureDir: string
}

function isNonBoolInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && !Number.isNaN(value) && Number.isFinite(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Fail-closed RE-61 Gate 03 receipt validator.
 * Blocks `E2E_TWIN_UNUSED` (requests_observed < 1 or boolean), missing `no_claim` / `live_smoke`,
 * missing `bare_sleep_count`, runtime issues, failed dual-track oracles, empty runs,
 * forged schema/status/scenario identities, and non-positive dual-track coverage.
 */
export function validateE2eReceipt(receipt: unknown, maxFrozenSteps = 25): string[] {
  if (!isRecord(receipt)) {
    return ['ROOT: receipt must be a JSON object']
  }
  const r = receipt
  const errors: string[] = []
  if (r.schema !== 1) {
    errors.push(`INVALID_SCHEMA: receipt schema must be 1 (got ${JSON.stringify(r.schema)})`)
  }
  if (typeof r.scenario_id !== 'string' || r.scenario_id.trim() === '') {
    errors.push('INVALID_SCENARIO_ID: scenario_id must be a non-empty string')
  }
  if (typeof r.fixture_id !== 'string' || r.fixture_id.trim() === '') {
    errors.push('INVALID_FIXTURE_ID: fixture_id must be a non-empty string')
  }
  if (r.status !== 'passed') {
    errors.push(`RUN_FAILED: status=${String(r.status)} (expected passed)`)
  }
  if (!isNonBoolInt(r.requests_observed) || r.requests_observed < 1) {
    errors.push('E2E_TWIN_UNUSED: requests_observed must be int >= 1')
  }
  if (!isNonBoolInt(r.deals_api_requests) || r.deals_api_requests < 0) {
    errors.push('INVALID_DEALS_API_REQUESTS: deals_api_requests must be int >= 0')
  } else if (isNonBoolInt(r.requests_observed) && r.deals_api_requests > r.requests_observed) {
    errors.push('INVALID_DEALS_API_REQUESTS: deals_api_requests must not exceed requests_observed')
  }
  if (!isNonBoolInt(r.runtime_issues) || r.runtime_issues < 0) {
    errors.push('INVALID_RUNTIME_ISSUES: runtime_issues must be int >= 0')
  } else if (r.runtime_issues > 0) {
    errors.push(`RUNTIME_ISSUES: ${r.runtime_issues} uncaught/console/HTTP errors observed`)
  }
  if (r.console_errors !== undefined && (!isNonBoolInt(r.console_errors) || r.console_errors < 0)) {
    errors.push('INVALID_CONSOLE_ERRORS: console_errors must be int >= 0')
  }
  if (r.network_http_errors !== undefined && (!isNonBoolInt(r.network_http_errors) || r.network_http_errors < 0)) {
    errors.push('INVALID_NETWORK_HTTP_ERRORS: network_http_errors must be int >= 0')
  }
  if (!isNonBoolInt(r.steps) || r.steps < 1) {
    errors.push('INVALID_STEPS: steps must be int >= 1 (empty runs are not Gate 03 passes)')
  } else if (r.steps > maxFrozenSteps) {
    errors.push(`RUN_ON_BLOAT: receipt has ${r.steps} steps (>${maxFrozenSteps})`)
  }
  if (!isNonBoolInt(r.dual_track_checks) || r.dual_track_checks < 1) {
    errors.push('INVALID_DUAL_TRACK_CHECKS: dual_track_checks must be int >= 1')
  } else if (isNonBoolInt(r.steps) && r.dual_track_checks > r.steps) {
    errors.push('INVALID_DUAL_TRACK_CHECKS: dual_track_checks must not exceed steps')
  }
  if (!isNonBoolInt(r.dual_track_failures) || r.dual_track_failures < 0) {
    errors.push('INVALID_DUAL_TRACK_FAILURES: dual_track_failures must be int >= 0')
  } else if (r.dual_track_failures > 0) {
    errors.push(`DUAL_TRACK_FAILURE: ${r.dual_track_failures} dual-track oracle failure(s)`)
  }
  if (!isNonBoolInt(r.duration_ms) || r.duration_ms < 0) {
    errors.push('INVALID_DURATION: duration_ms must be int >= 0')
  }
  if (!Object.hasOwn(r, 'bare_sleep_count') || !isNonBoolInt(r.bare_sleep_count) || r.bare_sleep_count < 0) {
    errors.push('MISSING_SLEEP_METRIC: bare_sleep_count must be explicit int >= 0')
  }
  const meta = r.run_meta
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    errors.push('MISSING_RUN_META: run_meta object required')
  } else {
    const m = meta as Record<string, unknown>
    const nc = m.no_claim
    if (!Array.isArray(nc) || nc.length === 0 || !nc.every((x) => typeof x === 'string' && x.trim() !== '')) {
      errors.push('MISSING_NO_CLAIM: run_meta.no_claim must be a non-empty list of strings')
    }
    if (typeof m.live_smoke !== 'string' || m.live_smoke.trim() === '') {
      errors.push('MISSING_LIVE_SMOKE: run_meta.live_smoke must be a non-empty string')
    }
    if (typeof m.inspector_enabled !== 'boolean') {
      errors.push('INVALID_INSPECTOR_FLAG: run_meta.inspector_enabled must be a boolean')
    }
  }
  const scenarios = r.scenarios
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    errors.push('MISSING_SCENARIOS: scenarios must be a non-empty list')
  } else {
    const seen = new Set<string>()
    let totalSteps = 0
    let totalSleeps = 0
    let sawReceiptScenario = false
    for (let i = 0; i < scenarios.length; i += 1) {
      const sc = scenarios[i]
      if (!isRecord(sc)) {
        errors.push(`scenarios[${i}]: must be an object`)
        continue
      }
      const s = sc
      const id = typeof s.id === 'string' ? s.id.trim() : ''
      if (id === '') {
        errors.push(`INVALID_SCENARIO_ID: scenarios[${i}] missing non-blank id`)
      } else {
        const key = id.toLowerCase()
        if (seen.has(key)) errors.push(`DUPLICATE_SCENARIO_ID: ${id}`)
        seen.add(key)
        if (id === r.scenario_id) sawReceiptScenario = true
      }
      if (s.status !== 'passed') {
        errors.push(`SCENARIO_FAILURE: ${id || `scenario#${i}`} status=${String(s.status)}`)
      }
      if (s.status !== r.status) {
        errors.push(`SCENARIO_STATUS_MISMATCH: ${id || `scenario#${i}`} status=${String(s.status)} receipt.status=${String(r.status)}`)
      }
      if (!isNonBoolInt(s.steps) || s.steps < 1) {
        errors.push(`INVALID_STEPS: ${id || `scenario#${i}`} steps must be int >= 1`)
      } else if (s.steps > maxFrozenSteps) {
        errors.push(`RUN_ON_BLOAT: ${id || `scenario#${i}`} has ${s.steps} steps (>${maxFrozenSteps})`)
      } else {
        totalSteps += s.steps
      }
      if (!Object.hasOwn(s, 'bare_sleep_count') || !isNonBoolInt(s.bare_sleep_count) || s.bare_sleep_count < 0) {
        errors.push(`MISSING_SLEEP_METRIC: ${id || `scenario#${i}`} missing bare_sleep_count`)
      } else {
        totalSleeps += s.bare_sleep_count
      }
    }
    if (typeof r.scenario_id === 'string' && !sawReceiptScenario) {
      errors.push(`SCENARIO_ID_MISMATCH: scenario_id=${r.scenario_id} is not listed in scenarios`)
    }
    if (isNonBoolInt(r.steps) && totalSteps !== r.steps) {
      errors.push(`STEP_COUNT_MISMATCH: scenarios sum to ${totalSteps} steps, receipt.steps=${r.steps}`)
    }
    if (isNonBoolInt(r.bare_sleep_count) && totalSleeps !== r.bare_sleep_count) {
      errors.push(`SLEEP_COUNT_MISMATCH: scenarios sum to ${totalSleeps} bare sleeps, receipt.bare_sleep_count=${r.bare_sleep_count}`)
    }
  }
  return errors
}

/**
 * Cross-check the on-disk E2E truth bundle. A receipt alone is forgeable:
 * trace.jsonl is the executed-step ledger and network.jsonl is the request ledger,
 * so both must agree with the receipt before a run can count as Gate 03 passed.
 */
export function validateE2eRunArtifacts(runDir: string, receiptOverride?: unknown): string[] {
  const errors: string[] = []
  let receipt = receiptOverride
  if (receipt === undefined) {
    const receiptPath = join(runDir, 'receipt.json')
    if (!existsSync(receiptPath)) return ['MISSING_RECEIPT: run directory has no receipt.json']
    try {
      receipt = JSON.parse(readFileSync(receiptPath, 'utf8')) as unknown
    } catch (error) {
      return [`INVALID_RECEIPT_JSON: ${error instanceof Error ? error.message : String(error)}`]
    }
  }
  errors.push(...validateE2eReceipt(receipt))
  if (!isRecord(receipt)) return errors
  const r = receipt

  const manifestPath = join(runDir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    errors.push('MISSING_MANIFEST: manifest.json is required for a replayable run')
  } else {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown
      if (!isRecord(manifest)) {
        errors.push('INVALID_MANIFEST: manifest.json must be an object')
      } else {
        if (manifest.schema !== 1) errors.push(`INVALID_MANIFEST_SCHEMA: manifest schema must be 1 (got ${JSON.stringify(manifest.schema)})`)
        if (manifest.scenarioId !== r.scenario_id) {
          errors.push(`MANIFEST_SCENARIO_MISMATCH: manifest=${String(manifest.scenarioId)} receipt=${String(r.scenario_id)}`)
        }
        if (manifest.fixtureId !== r.fixture_id) {
          errors.push(`MANIFEST_FIXTURE_MISMATCH: manifest=${String(manifest.fixtureId)} receipt=${String(r.fixture_id)}`)
        }
        if (manifest.status !== r.status) {
          errors.push(`MANIFEST_STATUS_MISMATCH: manifest=${String(manifest.status)} receipt=${String(r.status)}`)
        }
      }
    } catch (error) {
      errors.push(`INVALID_MANIFEST_JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const tracePath = join(runDir, 'trace.jsonl')
  if (!existsSync(tracePath)) {
    errors.push('MISSING_TRACE: trace.jsonl is required for a replayable Gate 03 receipt')
  } else {
    const lines = readFileSync(tracePath, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line !== '')
    if (lines.length === 0) errors.push('EMPTY_TRACE: trace.jsonl has no executed steps')
    const entries: Record<string, unknown>[] = []
    for (let i = 0; i < lines.length; i += 1) {
      try {
        const parsed = JSON.parse(lines[i]) as unknown
        if (isRecord(parsed)) entries.push(parsed)
        else errors.push(`INVALID_TRACE_ENTRY: trace line ${i + 1} must be an object`)
      } catch {
        errors.push(`INVALID_TRACE_JSON: trace line ${i + 1} is not JSON`)
      }
    }
    if (entries.length !== r.steps) {
      errors.push(`TRACE_STEP_MISMATCH: trace has ${entries.length} entries, receipt.steps=${String(r.steps)}`)
    }
    if (entries.some((entry) => entry.status !== 'pass')) {
      errors.push('TRACE_FAILED_STEP: trace contains a step whose status is not pass')
    }
    if (!entries.every((entry, i) => entry.seq === i + 1)) {
      errors.push('TRACE_SEQ_ORDER: trace seq must be contiguous from 1')
    }
    let oracleChecks = 0
    let oracleFailures = 0
    for (const entry of entries) {
      if (!isRecord(entry.dualTrackOracle)) continue
      oracleChecks += 1
      if (entry.dualTrackOracle.ok !== true) oracleFailures += 1
    }
    if (isNonBoolInt(r.dual_track_checks) && oracleChecks !== r.dual_track_checks) {
      errors.push(`TRACE_ORACLE_MISMATCH: trace has ${oracleChecks} dual-track oracles, receipt.dual_track_checks=${r.dual_track_checks}`)
    }
    if (isNonBoolInt(r.dual_track_failures) && oracleFailures !== r.dual_track_failures) {
      errors.push(`TRACE_ORACLE_MISMATCH: trace records ${oracleFailures} oracle failures, receipt.dual_track_failures=${r.dual_track_failures}`)
    }
  }

  if (isNonBoolInt(r.requests_observed) && r.requests_observed > 0) {
    const networkPath = join(runDir, 'network.jsonl')
    if (!existsSync(networkPath)) {
      errors.push('MISSING_NETWORK_LOG: network.jsonl is required when requests_observed > 0')
    } else {
      const lines = readFileSync(networkPath, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line !== '')
      const entries: Record<string, unknown>[] = []
      for (let i = 0; i < lines.length; i += 1) {
        try {
          const parsed = JSON.parse(lines[i]) as unknown
          if (isRecord(parsed)) entries.push(parsed)
          else errors.push(`INVALID_NETWORK_ENTRY: network line ${i + 1} must be an object`)
        } catch {
          errors.push(`INVALID_NETWORK_JSON: network line ${i + 1} is not JSON`)
        }
      }
      if (entries.length !== r.requests_observed) {
        errors.push(`NETWORK_COUNT_MISMATCH: network.jsonl has ${entries.length} entries, receipt.requests_observed=${r.requests_observed}`)
      }
      const dealsApi = entries.filter((entry) => entry.dealsApi === true).length
      if (isNonBoolInt(r.deals_api_requests) && dealsApi !== r.deals_api_requests) {
        errors.push(`NETWORK_DEALS_API_MISMATCH: network.jsonl has ${dealsApi} deals API entries, receipt.deals_api_requests=${r.deals_api_requests}`)
      }
      const httpErrors = entries.filter((entry) => typeof entry.status === 'number' && entry.status >= 400).length
        + entries.filter((entry) => typeof entry.errorText === 'string' && entry.errorText !== '').length
      if (isNonBoolInt(r.network_http_errors) && httpErrors !== r.network_http_errors) {
        errors.push(`NETWORK_HTTP_ERROR_MISMATCH: network.jsonl has ${httpErrors} HTTP/load failures, receipt.network_http_errors=${r.network_http_errors}`)
      }
    }
  }

  const consolePath = join(runDir, 'console.jsonl')
  if (existsSync(consolePath)) {
    const lines = readFileSync(consolePath, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line !== '')
    let consoleErrors = 0
    for (let i = 0; i < lines.length; i += 1) {
      try {
        const parsed = JSON.parse(lines[i]) as unknown
        if (isRecord(parsed) && parsed.level === 'error') consoleErrors += 1
      } catch {
        errors.push(`INVALID_CONSOLE_JSON: console line ${i + 1} is not JSON`)
      }
    }
    if (isNonBoolInt(r.console_errors) && consoleErrors !== r.console_errors) {
      errors.push(`CONSOLE_ERROR_MISMATCH: console.jsonl has ${consoleErrors} error lines, receipt.console_errors=${r.console_errors}`)
    }
    if (consoleErrors > 0 && isNonBoolInt(r.runtime_issues) && r.runtime_issues < consoleErrors) {
      errors.push(`CONSOLE_ERROR_NOT_GATED: console.jsonl has ${consoleErrors} error line(s) but runtime_issues=${r.runtime_issues}`)
    }
  }
  return errors
}

export interface E2eFinalizeOptions {
  readonly status: 'passed' | 'failed'
  readonly runtimeIssues: number
  readonly noClaim: readonly string[]
  readonly liveSmoke?: string
  readonly error?: string
}

/** Finalize a run through the single Gate 03 validator (receipt + on-disk ledgers). */
export function finalizeValidatedE2eRun(
  recorder: E2eRecorder,
  options: E2eFinalizeOptions,
): { readonly receipt: E2eReceipt; readonly errors: readonly string[] } {
  const receipt = recorder.finalize(options)
  const errors = [...validateE2eReceipt(receipt), ...validateE2eRunArtifacts(recorder.runDir, receipt)]
  return { receipt, errors }
}

export class E2eRecorder {
  readonly runDir: string
  readonly shotsDir: string
  readonly fixtureDir: string
  readonly runId: string
  readonly scenarioId: string
  readonly fixtureId: FixtureId
  readonly startedMs: number
  private seq = 0
  private bareSleepCount = 0
  private requestsObserved = 0
  private dealsApiRequests = 0
  private dualTrackChecks = 0
  private dualTrackFailures = 0
  private readonly traceEntries: TraceEntry[] = []
  private readonly consoleEntries: ConsoleLogEntry[] = []
  private readonly networkEntries: NetworkLogEntry[] = []
  private readonly manifestBase: Omit<RunManifest, 'finishedAt' | 'status'>

  constructor(options: {
    readonly runDir: string
    readonly runId: string
    readonly scenarioId: string
    readonly fixtureId: FixtureId
    readonly viewport: { readonly width: number; readonly height: number }
    readonly theme: 'light' | 'dark'
    readonly locale: 'zh' | 'en'
    readonly inspectorEnabled: boolean
    readonly demo: boolean
  }) {
    this.runDir = options.runDir
    this.shotsDir = join(options.runDir, 'shots')
    this.fixtureDir = join(options.runDir, 'fixture')
    this.runId = options.runId
    this.scenarioId = options.scenarioId
    this.fixtureId = options.fixtureId
    this.startedMs = Date.now()
    mkdirSync(this.shotsDir, { recursive: true })
    mkdirSync(this.fixtureDir, { recursive: true })
    writeFileSync(join(this.runDir, 'console.jsonl'), '', 'utf8')
    writeFileSync(join(this.runDir, 'network.jsonl'), '', 'utf8')

    this.manifestBase = {
      schema: 1,
      runId: options.runId,
      scenarioId: options.scenarioId,
      fixtureId: options.fixtureId,
      startedAt: new Date(this.startedMs).toISOString(),
      viewport: options.viewport,
      theme: options.theme,
      locale: options.locale,
      inspectorEnabled: options.inspectorEnabled,
      demo: options.demo,
      replayCommand: `pnpm e2e:run --replay ${relative(process.cwd(), options.runDir) || '.'}${options.inspectorEnabled ? ' --inspector' : ''}`,
      fixtureDir: 'fixture',
    }
    writeFileSync(join(this.runDir, 'manifest.json'), JSON.stringify(this.manifestBase, null, 2) + '\n', 'utf8')
  }

  incrementBareSleep(count = 1): void {
    this.bareSleepCount += count
  }

  recordRequest(entry: Omit<NetworkLogEntry, 'ts'>): void {
    this.requestsObserved += 1
    if (entry.dealsApi) this.dealsApiRequests += 1
    const safe: NetworkLogEntry = {
      ts: new Date().toISOString(),
      ...(entry.method === undefined ? {} : { method: entry.method }),
      url: redactE2eArtifact(entry.url),
      ...(entry.status === undefined ? {} : { status: entry.status }),
      ...(entry.errorText === undefined ? {} : { errorText: redactE2eArtifact(entry.errorText) }),
      dealsApi: entry.dealsApi,
    }
    this.networkEntries.push(safe)
    appendFileSync(join(this.runDir, 'network.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
  }

  recordConsole(level: string, text: string): void {
    const safe: ConsoleLogEntry = {
      ts: new Date().toISOString(),
      level,
      text: redactE2eArtifact(text),
    }
    this.consoleEntries.push(safe)
    appendFileSync(join(this.runDir, 'console.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
  }

  /** Recent console lines for the failure dump (the latest step is the useful context). */
  consoleTail(limit = 100): readonly ConsoleLogEntry[] {
    return this.consoleEntries.slice(-Math.max(0, limit))
  }

  /** Recent network lines for the failure dump, including the failing request window. */
  networkTail(limit = 100): readonly NetworkLogEntry[] {
    return this.networkEntries.slice(-Math.max(0, limit))
  }

  writeServerLog(rawText: string): void {
    writeFileSync(join(this.runDir, 'server.log'), redactE2eArtifact(rawText), 'utf8')
  }

  writeInspectorSummary(data: Record<string, unknown>): void {
    writeFileSync(join(this.runDir, 'inspector.json'), redactE2eArtifact(JSON.stringify(data, null, 2)) + '\n', 'utf8')
  }

  saveScreenshot(filename: string, pngBytes: Buffer): string {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
    const outPath = join(this.shotsDir, safeName)
    writeFileSync(outPath, pngBytes)
    return relative(this.runDir, outPath).replaceAll('\\', '/')
  }

  recordStep(entry: Omit<TraceEntry, 'seq'>): TraceEntry {
    this.seq += 1
    if (entry.dualTrackOracle !== undefined) {
      this.dualTrackChecks += 1
      if (!entry.dualTrackOracle.ok) this.dualTrackFailures += 1
    }
    const safe: TraceEntry = {
      seq: this.seq,
      stepId: entry.stepId,
      action: entry.action,
      startedAt: entry.startedAt,
      durationMs: entry.durationMs,
      status: entry.status,
      ...(entry.dualTrackOracle === undefined
        ? {}
        : {
          dualTrackOracle: {
            ok: entry.dualTrackOracle.ok,
            summary: redactE2eArtifact(entry.dualTrackOracle.summary),
          },
        }),
      ...(entry.screenshot === undefined ? {} : { screenshot: entry.screenshot }),
      ...(entry.error === undefined ? {} : { error: redactE2eArtifact(entry.error) }),
    }
    this.traceEntries.push(safe)
    appendFileSync(join(this.runDir, 'trace.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
    return safe
  }

  writeFailureDump(dump: FailureDump): string {
    const snapshotMeta = dump.snapshotMeta === undefined || dump.snapshotMeta === null
      ? dump.snapshotMeta
      : JSON.parse(redactE2eArtifact(JSON.stringify(dump.snapshotMeta))) as Record<string, unknown>
    const safe: FailureDump = {
      scenarioId: dump.scenarioId,
      stepId: dump.stepId,
      action: dump.action,
      error: redactE2eArtifact(dump.error),
      stack: redactE2eArtifact(dump.stack),
      url: redactE2eArtifact(dump.url),
      viewport: dump.viewport,
      bodyExcerpt: redactE2eArtifact(dump.bodyExcerpt),
      ...(snapshotMeta === undefined ? {} : { snapshotMeta }),
      ...(dump.screenshot === undefined ? {} : { screenshot: dump.screenshot }),
      ...(dump.screenshotError === undefined ? {} : { screenshotError: redactE2eArtifact(dump.screenshotError) }),
      durationMs: dump.durationMs,
      console: dump.console.map((entry) => ({
        ...entry,
        text: redactE2eArtifact(entry.text),
      })),
      network: dump.network.map((entry) => ({
        ...entry,
        url: redactE2eArtifact(entry.url),
        ...(entry.errorText === undefined ? {} : { errorText: redactE2eArtifact(entry.errorText) }),
      })),
      runtimeIssues: dump.runtimeIssues.map((issue) => ({
        kind: issue.kind,
        text: redactE2eArtifact(issue.text),
      })),
    }
    const outPath = join(this.runDir, 'failure-dump.json')
    writeFileSync(outPath, JSON.stringify(safe, null, 2) + '\n', 'utf8')
    return outPath
  }

  finalize(options: E2eFinalizeOptions): E2eReceipt {
    const finishedAt = new Date().toISOString()
    const durationMs = Date.now() - this.startedMs
    const manifest: RunManifest = {
      ...this.manifestBase,
      finishedAt,
      status: options.status,
    }
    writeFileSync(join(this.runDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')

    const stepsCount = Math.max(this.traceEntries.length, 0)
    const receipt: E2eReceipt = {
      schema: 1,
      scenario_id: this.scenarioId,
      fixture_id: this.fixtureId,
      status: options.status,
      requests_observed: this.requestsObserved,
      deals_api_requests: this.dealsApiRequests,
      runtime_issues: options.runtimeIssues,
      console_errors: this.consoleEntries.filter((entry) => entry.level === 'error').length,
      network_http_errors: this.networkEntries.filter((entry) => (typeof entry.status === 'number' && entry.status >= 400) || (typeof entry.errorText === 'string' && entry.errorText !== '')).length,
      steps: stepsCount,
      bare_sleep_count: this.bareSleepCount,
      dual_track_checks: this.dualTrackChecks,
      dual_track_failures: this.dualTrackFailures,
      duration_ms: durationMs,
      run_meta: {
        no_claim: options.noClaim,
        live_smoke: options.liveSmoke ?? 'probes/browser/page-smoke.ts',
        inspector_enabled: this.manifestBase.inspectorEnabled,
      },
      scenarios: [{
        id: this.scenarioId,
        status: options.status,
        steps: stepsCount,
        bare_sleep_count: this.bareSleepCount,
      }],
    }
    writeFileSync(join(this.runDir, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', 'utf8')

    const lines = [
      `# E2E Run Report: ${this.scenarioId}`,
      '',
      `- Run ID: \`${this.runId}\``,
      `- Fixture: \`${this.fixtureId}\``,
      `- Status: **${options.status.toUpperCase()}**`,
      `- Duration: ${durationMs} ms`,
      `- Requests observed: ${this.requestsObserved} (deals API: ${this.dealsApiRequests})`,
      `- Runtime issues: ${options.runtimeIssues}`,
      `- Dual-track checks: ${this.dualTrackChecks} (failures: ${this.dualTrackFailures})`,
      `- Bare sleeps: ${this.bareSleepCount}`,
      `- Replay: \`${this.manifestBase.replayCommand}\``,
      ...(options.error ? [`- Failure: ${redactE2eArtifact(options.error)}`] : []),
      '',
      '## Steps',
      '',
      '| # | Step | Status | ms | Dual-Track | Error |',
      '|---|---|---|---|---|---|',
      ...this.traceEntries.map((entry) => {
        const dt = entry.dualTrackOracle ? `${entry.dualTrackOracle.ok ? 'PASS' : 'FAIL'}: ${entry.dualTrackOracle.summary}` : '—'
        const err = entry.error ? entry.error.replaceAll('\n', ' ').replaceAll('|', '\\|').slice(0, 180) : '—'
        return `| ${entry.seq} | ${entry.stepId} | ${entry.status} | ${entry.durationMs} | ${dt.replaceAll('|', '\\|')} | ${err} |`
      }),
      '',
      '## No-Claim Boundaries',
      '',
      ...options.noClaim.map((item) => `- ${item}`),
      '',
    ]
    writeFileSync(join(this.runDir, 'report.md'), lines.join('\n'), 'utf8')
    return receipt
  }
}
