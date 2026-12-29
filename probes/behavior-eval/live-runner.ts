#!/usr/bin/env node
/**
 * Opt-in live model behavior evaluation runner (`behavior-eval`, outside default `pnpm check` and `pnpm check:runtime`).
 *
 * Drives real isolated `deals` sessions through Host `sessionController` via the
 * throwaway `probes/bundles/session-replay-probe` bundle, stops DSH cleanly so v4 session
 * logs flush, and grades every persisted transcript offline with the zero-exam-word
 * Tier 1 oracle.
 *
 * Never writes to `~/.dsh`, never sets `DEALS_DATA_DIR` / `DEALS_DEMO` on child DSH,
 * and requires explicit `--inherit-default-model` for live online calls.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeBehaviorEvalTriggerDigest } from '../../checks/rules/behavior-eval-evidence.ts'
import { prepareInheritedModelOverlay } from '../../tools/harness/default-model-inherit.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs, stopProcessTree } from '../shared/runtime-fixture.ts'
import { waitFor } from '../shared/wait-for.ts'
import {
  aggregateBaselineReport,
  buildIsolatedEnvModelOverlay,
  deriveAsOfFromTranscript,
  expectedTurnsGradeOption,
  findPersistedSessionLog,
  gradeToTrialRecord,
  parseLiveRunnerArgs,
  redactForReport,
  type LiveRunTrialRecord,
} from './live-runner-core.ts'
import {
  assertNoExamWords,
  DEFAULT_QUARTER,
  gradeScenarioTranscript,
  materializeOrganicWorkspace,
  type MaterializedScenarioTurn,
  type ScenarioId,
} from './organic-scenarios.ts'
import { SCENARIO_META } from './scenario-ids.ts'
import { verifyWorkspaceNoExamWords } from './workspace-hygiene.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const HARNESS_TOOL = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')
const HARNESS_OVERLAY = join(REPO_ROOT, 'tools', 'harness', 'harness.patch.yml')
const PROBE_PLUGIN = join(REPO_ROOT, 'probes', 'bundles', 'session-replay-probe')
const PROFILE = 'business-butler-session-check'

interface PlannedRun {
  readonly runKey: string
  readonly scenarioId: ScenarioId
  readonly trial: number
  readonly workspaceDir: string
  readonly dataDir: string
  readonly prompt: string
  readonly turns?: readonly MaterializedScenarioTurn[]
  readonly timeoutMs: number
}

interface ProbeSessionItemEvent {
  readonly runKey: string
  readonly scenarioId: string
  readonly trial: number
  readonly sessionId: string | null
  readonly agentPreset: string | null
  readonly stopReason: string
  readonly pendingInput: readonly string[]
  readonly durationMs: number
  readonly error: string | null
}

function localTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseJsonLines<T>(text: string, prefix: string): T[] {
  const items: T[] = []
  for (const line of text.split('\n')) {
    if (!line.startsWith(`${prefix} `)) continue
    try {
      items.push(JSON.parse(line.slice(prefix.length + 1)) as T)
    } catch {
      // Ignore partial line during streaming stdout reads.
    }
  }
  return items
}

function isRunning(child: ChildProcess | undefined): boolean {
  return child !== undefined && child.exitCode === null && child.signalCode === null
}

async function stopServerGracefully(child: ChildProcess | undefined): Promise<void> {
  await stopProcessTree(child)
}

const DARWIN_ROOT_SYMLINKS: ReadonlySet<string> = new Set(['/var', '/tmp', '/etc'])

function assertSafeOutputPath(outPath: string): string {
  const resolved = resolve(outPath)
  // Check existing ancestors (nearest down to root) for user-planted symlinks before mkdirSync.
  let current = dirname(resolved)
  const seen = new Set<string>()
  while (!seen.has(current)) {
    seen.add(current)
    const isSystemRootSymlink = process.platform === 'darwin' && DARWIN_ROOT_SYMLINKS.has(current)
    if (!isSystemRootSymlink) {
      try {
        const parentStat = lstatSync(current)
        if (parentStat.isSymbolicLink()) {
          throw new Error(`--out path traverses symlink directory: ${current}`)
        }
        if (!parentStat.isDirectory()) {
          throw new Error(`--out parent is not a directory: ${current}`)
        }
      } catch (error) {
        if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
          throw error
        }
      }
    }
    const next = dirname(current)
    if (next === current) break
    current = next
  }
  try {
    const stat = lstatSync(resolved)
    if (stat.isSymbolicLink() || stat.isDirectory()) {
      throw new Error(`--out path must not be a symlink or directory: ${resolved}`)
    }
  } catch (error) {
    if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error
    }
  }
  mkdirSync(dirname(resolved), { recursive: true })
  return resolved
}

function runSetupCommand(label: string, command: string, args: string[], env: NodeJS.ProcessEnv): void {
  const result = spawnSync(command, args, { cwd: REPO_ROOT, env, encoding: 'utf8' })
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  if (result.status !== 0) {
    const tail = redactForReport([result.stdout, result.stderr].filter(Boolean).join('\n')).split('\n').slice(-30).join('\n')
    throw new Error(`${label} failed (exit ${result.status}):\n${tail}`)
  }
}

async function main(): Promise<number> {
  const options = parseLiveRunnerArgs(process.argv.slice(2))
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'deals-q4-ops-'))
  const hostRoot = mkdtempSync(join(tmpdir(), 'deals-q4-host-'))
  const home = join(hostRoot, 'home')
  const scratchCapture = captureScratchDirs([workspaceRoot, hostRoot])
  const resolvedOutPath = options.outPath === null ? null : assertSafeOutputPath(options.outPath)
  const savedEvidence: string[] = []
  let server: ChildProcess | undefined
  let signalReceived: NodeJS.Signals | null = null
  const onSignal = (sig: NodeJS.Signals) => {
    signalReceived = sig
    if (server && server.pid !== undefined) {
      try {
        if (process.platform !== 'win32') process.kill(-server.pid, 'SIGTERM')
        else server.kill('SIGTERM')
      } catch { /* noop */ }
    }
  }
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)

  try {
    const plannedRuns: PlannedRun[] = []
    for (let trial = 1; trial <= options.trials; trial += 1) {
      for (const scenarioId of options.scenarios) {
        const mat = materializeOrganicWorkspace(scenarioId, workspaceRoot)
        verifyWorkspaceNoExamWords(mat.workspaceDir, mat.prompt, `${scenarioId}#${trial}`)
        if (mat.turns) {
          for (let ti = 0; ti < mat.turns.length; ti += 1) {
            const turn = mat.turns[ti]
            assertNoExamWords(turn.prompt, `${scenarioId}#${trial}.turn[${ti}].prompt`)
            if (turn.inputRequiredReply !== undefined) {
              assertNoExamWords(turn.inputRequiredReply, `${scenarioId}#${trial}.turn[${ti}].inputRequiredReply`)
            }
          }
        }
        plannedRuns.push({
          runKey: `${scenarioId}-t${trial}`,
          scenarioId,
          trial,
          workspaceDir: mat.workspaceDir,
          dataDir: mat.dataDir,
          prompt: mat.prompt,
          ...(mat.turns ? { turns: mat.turns } : {}),
          timeoutMs: options.timeoutMs,
        })
      }
    }

    if (!existsSync(HARNESS_TOOL)) throw new Error(`missing ${HARNESS_TOOL}`)
    if (!existsSync(PROBE_PLUGIN)) throw new Error(`missing ${PROBE_PLUGIN}`)
    if (!existsSync(join(PROBE_PLUGIN, 'lib', 'index.js'))) {
      throw new Error('missing probes/bundles/session-replay-probe/lib/index.js; run pnpm build first')
    }
    const triggerDigest = computeBehaviorEvalTriggerDigest(REPO_ROOT)

    if (options.dryRun) {
      const slices = options.slices !== null
        ? [...options.slices]
        : [...new Set(options.scenarios.map((id) => SCENARIO_META[id].slice))]
      const payload = {
        mode: 'dry-run',
        tier: options.tier,
        slices,
        trials: options.trials,
        scenarios: options.scenarios,
        timeoutMs: options.timeoutMs,
        plannedCount: plannedRuns.length,
        zeroExamWordsVerified: true,
        probeArtifactsVerified: true,
        triggerDigest,
        runs: plannedRuns.map((r) => ({
          runKey: r.runKey,
          scenarioId: r.scenarioId,
          slice: SCENARIO_META[r.scenarioId].slice,
          trial: r.trial,
          prompt: r.prompt,
          ...(r.turns ? { turns: r.turns } : {}),
        })),
      }
      const json = `${JSON.stringify(payload, null, 2)}\n`
      if (resolvedOutPath !== null) {
        writeFileSync(resolvedOutPath, json, 'utf8')
        savedEvidence.push(resolvedOutPath)
      }
      process.stdout.write(json)
      return 0
    }

    const setupEnv: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      ...repoPnpmStoreEnv(REPO_ROOT),
    }
    delete setupEnv.DEALS_DATA_DIR
    delete setupEnv.DEALS_DEMO
    delete setupEnv.DEALS_BEHAVIOR_EVAL_MANIFEST
    delete setupEnv.DEALS_SESSION_REPLAY_MANIFEST
    delete setupEnv.DEALS_STANDALONE_SHELL

    runSetupCommand('setup isolated harness', process.execPath, [HARNESS_TOOL, 'setup', '--home', home, '--profile', PROFILE], setupEnv)
    assertNoExamWords(PROFILE, 'runtime profile name')
    assertNoExamWords(basename(PROBE_PLUGIN), 'runtime probe bundle dir')
    assertNoExamWords('DEALS_SESSION_REPLAY_MANIFEST', 'runtime probe manifest env')
    runSetupCommand('install session-replay-probe', 'dsh', ['plugin', '--profile', PROFILE, 'add', `file:${PROBE_PLUGIN}`], setupEnv)

    let modelOverlayPath: string
    let activeProvider: string | null = null
    let activeModel: string | null = null
    if (options.inheritDefaultModel) {
      const inherited = prepareInheritedModelOverlay({
        targetHome: home,
        targetProfile: PROFILE,
        sourceDshHome: join(homedir(), '.dsh'),
        ...(options.provider && options.model
          ? { overrideProvider: options.provider, overrideModel: options.model }
          : {}),
      })
      for (const warning of inherited.warnings) {
        console.error(`behavior-eval-live-runner warning: ${redactForReport(warning)}`)
      }
      if (!inherited.overlayPath || (!inherited.summary.externalCliAuth && inherited.summary.syncedRefCount === 0 && inherited.summary.syncedRecordCount === 0)) {
        throw new Error('no inherited model overlay or credentials found under ~/.dsh (read-only)')
      }
      modelOverlayPath = inherited.overlayPath
      activeProvider = inherited.summary.provider ?? null
      activeModel = inherited.summary.model ?? null
    } else {
      const envOverlay = buildIsolatedEnvModelOverlay({
        targetHome: home,
        provider: options.provider!,
        model: options.model!,
        apiKeyEnv: options.apiKeyEnv!,
        env: process.env,
      })
      modelOverlayPath = envOverlay.overlayPath
      activeProvider = envOverlay.provider
      activeModel = envOverlay.model
    }

    const manifestPath = join(hostRoot, 'manifest.json')
    writeFileSync(manifestPath, JSON.stringify({
      concurrency: options.concurrency,
      runs: plannedRuns.map((r) => ({
        runKey: r.runKey,
        scenarioId: r.scenarioId,
        trial: r.trial,
        workspaceDir: r.workspaceDir,
        ...(r.turns ? { turns: r.turns } : { prompt: r.prompt }),
        timeoutMs: r.timeoutMs,
      })),
    }, null, 2), 'utf8')

    // CRITICAL: ensure child DSH never inherits ambient DEALS_DATA_DIR or DEALS_DEMO.
    const childEnv: NodeJS.ProcessEnv = {
      ...setupEnv,
      DEALS_SESSION_REPLAY_MANIFEST: manifestPath,
    }
    delete childEnv.DEALS_DATA_DIR
    delete childEnv.DEALS_DEMO
    delete childEnv.DEALS_STANDALONE_SHELL

    console.error(`behavior-eval-live-runner: launching ${plannedRuns.length} isolated session(s) on ${activeProvider ?? '—'} / ${activeModel ?? '—'}`)
    const dshArgs = [
      '--profile', PROFILE,
      '--patch', HARNESS_OVERLAY,
      '--patch', modelOverlayPath,
      '--no-open',
      '--port', '0',
    ]
    server = spawn('dsh', dshArgs, {
      cwd: REPO_ROOT,
      env: childEnv,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdoutText = ''
    let stderrText = ''
    let spawnError: Error | null = null
    const seenKeys = new Set<string>()
    server.on('error', (err) => {
      spawnError = err
    })
    server.stdout?.setEncoding('utf8')
    server.stderr?.setEncoding('utf8')
    server.stdout?.on('data', (chunk: string) => {
      stdoutText += chunk
      for (const item of parseJsonLines<ProbeSessionItemEvent>(stdoutText, 'BEHAVIOR_EVAL_SESSION_ITEM')) {
        if (!seenKeys.has(item.runKey)) {
          seenKeys.add(item.runKey)
          console.error(`behavior-eval-live-runner: completed ${item.runKey} (stop=${item.stopReason}, ${item.durationMs}ms${item.error ? `, error=${redactForReport(item.error)}` : ''})`)
        }
      }
    })
    server.stderr?.on('data', (chunk: string) => {
      stderrText += chunk
    })

    const totalBudgetMs = plannedRuns.length * (options.timeoutMs + 15_000) + 60_000
    let done = false
    let fatalProbeError: string | null = null
    await waitFor(
      () => {
        if (signalReceived !== null || spawnError !== null) return true
        const errors = parseJsonLines<{ message: string }>(stdoutText, 'BEHAVIOR_EVAL_SESSION_ERROR')
        if (errors.length > 0) {
          fatalProbeError = errors[errors.length - 1].message
          return true
        }
        if (parseJsonLines<{ completed: number; failed: number }>(stdoutText, 'BEHAVIOR_EVAL_SESSION_DONE').length > 0) {
          done = true
          return true
        }
        return !isRunning(server)
      },
      { timeoutMs: totalBudgetMs, intervalMs: 300, label: 'session-replay-probe completion' },
    )

    await stopServerGracefully(server)
    server = undefined

    if (spawnError !== null) {
      throw new Error(`failed to spawn dsh: ${redactForReport((spawnError as Error).message)}`)
    }
    if (signalReceived !== null) {
      throw new Error(`interrupted by ${signalReceived}`)
    }
    if (fatalProbeError !== null) {
      throw new Error(`session-replay-probe failed: ${redactForReport(fatalProbeError)}`)
    }
    if (!done) {
      const tail = redactForReport([stdoutText, stderrText].filter(Boolean).join('\n')).split('\n').slice(-40).join('\n')
      throw new Error(`session-replay-probe exited or timed out before BEHAVIOR_EVAL_SESSION_DONE:\n${tail}`)
    }

    const items = parseJsonLines<ProbeSessionItemEvent>(stdoutText, 'BEHAVIOR_EVAL_SESSION_ITEM')
    const itemByKey = new Map<string, ProbeSessionItemEvent>()
    for (const item of items) itemByKey.set(item.runKey, item)

    const todayIso = localTodayIso()
    const records: LiveRunTrialRecord[] = []
    for (const run of plannedRuns) {
      const item = itemByKey.get(run.runKey)
      if (!item || item.error !== null || item.sessionId === null) {
        records.push({
          runKey: run.runKey,
          scenarioId: run.scenarioId,
          trial: run.trial,
          sessionId: item?.sessionId ?? null,
          stopReason: item?.stopReason ?? 'error',
          pendingInput: item?.pendingInput ?? [],
          durationMs: item?.durationMs ?? 0,
          ok: false,
          observedTools: [],
          reasons: [item?.error ? redactForReport(item.error) : 'missing session item result'],
          logPath: null,
          error: item?.error ? redactForReport(item.error) : 'missing session item result',
        })
        continue
      }
      try {
        if (item.agentPreset !== 'deals') {
          records.push({
            runKey: run.runKey,
            scenarioId: run.scenarioId,
            trial: run.trial,
            sessionId: item.sessionId,
            stopReason: item.stopReason,
            pendingInput: item.pendingInput,
            durationMs: item.durationMs,
            ok: false,
            observedTools: [],
            reasons: [`session item agentPreset "${String(item.agentPreset ?? '(missing)')}" diverged from expected "deals"`],
            logPath: null,
            error: null,
          })
          continue
        }
        const located = findPersistedSessionLog(home, item.sessionId)
        const sessionAsOf = deriveAsOfFromTranscript(located.transcript, todayIso)
        const grade = await gradeScenarioTranscript(run.scenarioId, located.transcript, run.dataDir, {
          asOf: sessionAsOf,
          ...(run.scenarioId === 'S1' ? { quarter: DEFAULT_QUARTER } : {}),
          expectedWorkspaceDir: run.workspaceDir,
          expectedAgentPreset: 'deals',
          strictResultText: true,
          ...expectedTurnsGradeOption(run.turns?.length),
        })
        records.push(gradeToTrialRecord({
          runKey: run.runKey,
          scenarioId: run.scenarioId,
          trial: run.trial,
          sessionId: item.sessionId,
          stopReason: item.stopReason,
          pendingInput: item.pendingInput,
          durationMs: item.durationMs,
          logPath: options.keep ? located.logPath : relative(home, located.logPath),
        }, grade))
      } catch (error) {
        const msg = redactForReport(error instanceof Error ? error.message : String(error))
        records.push({
          runKey: run.runKey,
          scenarioId: run.scenarioId,
          trial: run.trial,
          sessionId: item.sessionId,
          stopReason: item.stopReason,
          pendingInput: item.pendingInput,
          durationMs: item.durationMs,
          ok: false,
          observedTools: [],
          reasons: [msg],
          logPath: null,
          error: msg,
        })
      }
    }

    const report = aggregateBaselineReport(records, {
      tier: options.tier,
      generatedAt: new Date().toISOString(),
      asOf: todayIso,
      provider: activeProvider,
      model: activeModel,
      trialsPerScenario: options.trials,
      timeoutMs: options.timeoutMs,
      triggerDigest,
    })

    const json = `${JSON.stringify(report, null, 2)}\n`
    if (resolvedOutPath !== null) {
      writeFileSync(resolvedOutPath, json, 'utf8')
      savedEvidence.push(resolvedOutPath)
    }
    process.stdout.write(json)
    return report.summary.passAllKScenarios === report.summary.scenarioCount ? 0 : 1
  } finally {
    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    await stopServerGracefully(server)
    if (options.keep) {
      console.error(`behavior-eval-live-runner: kept workspaceRoot=${workspaceRoot} hostRoot=${hostRoot}`)
    } else {
      rmSync(workspaceRoot, { recursive: true, force: true })
      rmSync(hostRoot, { recursive: true, force: true })
      if (savedEvidence.length > 0) {
        assertEvidenceSurvivedCleanup(savedEvidence, scratchCapture)
      }
    }
  }
}

main().then(
  (code) => { process.exitCode = code },
  (error: unknown) => {
    console.error(`behavior-eval-live-runner: ${redactForReport(error instanceof Error ? error.message : String(error))}`)
    process.exitCode = 1
  },
)
