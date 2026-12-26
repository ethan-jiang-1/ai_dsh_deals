/**
 * Structured E2E run recorder: manifest, append-only trace.jsonl, RE-61 Gate 03 receipt.json,
 * network/console logs, inspector summary, failure dump, screenshots, and replay metadata.
 *
 * All URLs, errors, and logs are redacted via `redactToken` before persisting.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { redactToken } from '../shared/page-diagnostics.ts'
import type { FixtureId } from './fixtures.ts'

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
  readonly url: string
  readonly viewport: { readonly width: number; readonly height: number }
  readonly bodyExcerpt: string
  readonly snapshotMeta?: Record<string, unknown> | null
  readonly screenshot?: string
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

/**
 * Fail-closed RE-61 Gate 03 receipt validator.
 * Blocks `E2E_TWIN_UNUSED` (requests_observed < 1 or boolean), missing `no_claim` / `live_smoke`,
 * missing `bare_sleep_count`, runtime issues, and failed dual-track oracles.
 */
export function validateE2eReceipt(receipt: unknown, maxFrozenSteps = 25): string[] {
  if (receipt === null || typeof receipt !== 'object' || Array.isArray(receipt)) {
    return ['ROOT: receipt must be a JSON object']
  }
  const r = receipt as Record<string, unknown>
  const errors: string[] = []
  if (!isNonBoolInt(r.requests_observed) || r.requests_observed < 1) {
    errors.push('E2E_TWIN_UNUSED: requests_observed must be int >= 1')
  }
  if (!isNonBoolInt(r.runtime_issues) || r.runtime_issues < 0) {
    errors.push('INVALID_RUNTIME_ISSUES: runtime_issues must be int >= 0')
  } else if (r.runtime_issues > 0) {
    errors.push(`RUNTIME_ISSUES: ${r.runtime_issues} uncaught/console/HTTP errors observed`)
  }
  if (!isNonBoolInt(r.dual_track_failures) || r.dual_track_failures < 0) {
    errors.push('INVALID_DUAL_TRACK_FAILURES: dual_track_failures must be int >= 0')
  } else if (r.dual_track_failures > 0) {
    errors.push(`DUAL_TRACK_FAILURE: ${r.dual_track_failures} dual-track oracle failure(s)`)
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
  }
  const scenarios = r.scenarios
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    errors.push('MISSING_SCENARIOS: scenarios must be a non-empty list')
  } else {
    const seen = new Set<string>()
    for (let i = 0; i < scenarios.length; i += 1) {
      const sc = scenarios[i]
      if (sc === null || typeof sc !== 'object' || Array.isArray(sc)) {
        errors.push(`scenarios[${i}]: must be an object`)
        continue
      }
      const s = sc as Record<string, unknown>
      const id = typeof s.id === 'string' ? s.id.trim() : ''
      if (id === '') {
        errors.push(`INVALID_SCENARIO_ID: scenarios[${i}] missing non-blank id`)
      } else {
        const key = id.toLowerCase()
        if (seen.has(key)) errors.push(`DUPLICATE_SCENARIO_ID: ${id}`)
        seen.add(key)
      }
      if (s.status !== 'passed') {
        errors.push(`SCENARIO_FAILURE: ${id || `scenario#${i}`} status=${String(s.status)}`)
      }
      if (!isNonBoolInt(s.steps) || s.steps < 1) {
        errors.push(`INVALID_STEPS: ${id || `scenario#${i}`} steps must be int >= 1`)
      } else if (s.steps > maxFrozenSteps) {
        errors.push(`RUN_ON_BLOAT: ${id || `scenario#${i}`} has ${s.steps} steps (>${maxFrozenSteps})`)
      }
      if (!Object.hasOwn(s, 'bare_sleep_count') || !isNonBoolInt(s.bare_sleep_count) || s.bare_sleep_count < 0) {
        errors.push(`MISSING_SLEEP_METRIC: ${id || `scenario#${i}`} missing bare_sleep_count`)
      }
    }
  }
  return errors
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
      replayCommand: `pnpm e2e:run --replay ${options.runDir}`,
      fixtureDir: this.fixtureDir,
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
      url: redactToken(entry.url),
      ...(entry.status === undefined ? {} : { status: entry.status }),
      ...(entry.errorText === undefined ? {} : { errorText: redactToken(entry.errorText) }),
      dealsApi: entry.dealsApi,
    }
    appendFileSync(join(this.runDir, 'network.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
  }

  recordConsole(level: string, text: string): void {
    const safe: ConsoleLogEntry = {
      ts: new Date().toISOString(),
      level,
      text: redactToken(text),
    }
    appendFileSync(join(this.runDir, 'console.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
  }

  writeServerLog(rawText: string): void {
    writeFileSync(join(this.runDir, 'server.log'), redactToken(rawText), 'utf8')
  }

  writeInspectorSummary(data: Record<string, unknown>): void {
    writeFileSync(join(this.runDir, 'inspector.json'), redactToken(JSON.stringify(data, null, 2)) + '\n', 'utf8')
  }

  saveScreenshot(filename: string, pngBytes: Buffer): string {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
    const outPath = join(this.shotsDir, safeName)
    writeFileSync(outPath, pngBytes)
    return outPath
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
            summary: redactToken(entry.dualTrackOracle.summary),
          },
        }),
      ...(entry.screenshot === undefined ? {} : { screenshot: entry.screenshot }),
      ...(entry.error === undefined ? {} : { error: redactToken(entry.error) }),
    }
    this.traceEntries.push(safe)
    appendFileSync(join(this.runDir, 'trace.jsonl'), JSON.stringify(safe) + '\n', 'utf8')
    return safe
  }

  writeFailureDump(dump: FailureDump): string {
    const safe: FailureDump = {
      scenarioId: dump.scenarioId,
      stepId: dump.stepId,
      action: dump.action,
      error: redactToken(dump.error),
      url: redactToken(dump.url),
      viewport: dump.viewport,
      bodyExcerpt: redactToken(dump.bodyExcerpt),
      ...(dump.snapshotMeta === undefined ? {} : { snapshotMeta: dump.snapshotMeta }),
      ...(dump.screenshot === undefined ? {} : { screenshot: dump.screenshot }),
      runtimeIssues: dump.runtimeIssues.map((issue) => ({
        kind: issue.kind,
        text: redactToken(issue.text),
      })),
    }
    const outPath = join(this.runDir, 'failure-dump.json')
    writeFileSync(outPath, JSON.stringify(safe, null, 2) + '\n', 'utf8')
    return outPath
  }

  finalize(options: {
    readonly status: 'passed' | 'failed'
    readonly runtimeIssues: number
    readonly noClaim: readonly string[]
    readonly liveSmoke?: string
    readonly error?: string
  }): E2eReceipt {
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
        steps: Math.max(stepsCount, 1),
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
      ...(options.error ? [`- Failure: ${redactToken(options.error)}`] : []),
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
