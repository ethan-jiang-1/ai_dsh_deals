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
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { computeBehaviorEvalTriggerDigest } from '../../checks/rules/behavior-eval-evidence.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { prepareInheritedModelOverlay } from '../../tools/harness/default-model-inherit.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs } from '../shared/runtime-fixture.ts'
import {
  aggregateBaselineReport,
  findPersistedSessionLog,
  gradeToTrialRecord,
  parseLiveRunnerArgs,
  redactForReport,
  type LiveRunTrialRecord,
} from './live-runner-core.ts'
import {
  assertNoExamWords,
  gradeScenarioTranscript,
  materializeOrganicWorkspace,
  type ScenarioId,
} from './organic-scenarios.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const HARNESS_TOOL = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')
const HARNESS_OVERLAY = join(REPO_ROOT, 'tools', 'harness', 'harness.patch.yml')
const PROBE_PLUGIN = join(REPO_ROOT, 'probes', 'bundles', 'session-replay-probe')
const PROFILE = 'business-butler-session-check'
const BINARY_EXTS = new Set(['.xls', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.zip', '.zstd'])

interface PlannedRun {
  readonly runKey: string
  readonly scenarioId: ScenarioId
  readonly trial: number
  readonly workspaceDir: string
  readonly dataDir: string
  readonly prompt: string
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

function collectFilesStrict(root: string): string[] {
  const out: string[] = []
  const stack = [root]
  while (stack.length > 0) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isSymbolicLink()) {
        throw new Error(`symlink forbidden inside organic workspace: ${relative(root, full)}`)
      }
      if (entry.isDirectory()) stack.push(full)
      else if (entry.isFile()) out.push(full)
      else throw new Error(`unsupported non-regular entry in organic workspace: ${relative(root, full)}`)
    }
  }
  return out
}

function verifyWorkspaceNoExamWords(workspaceDir: string, prompt: string, labelPrefix: string): void {
  assertNoExamWords(prompt, `prompt:${labelPrefix}`)
  assertNoExamWords(workspaceDir, `workspaceDir:${labelPrefix}`)
  for (const file of collectFilesStrict(workspaceDir)) {
    const rel = relative(workspaceDir, file)
    assertNoExamWords(rel, `path:${labelPrefix}:${rel}`)
    const ext = extname(file).toLowerCase()
    if (ext === '.xlsx') {
      const parsedXlsx = readXlsxTable(readFileSync(file))
      assertNoExamWords(parsedXlsx.headers.join('\n'), `xlsx-headers:${labelPrefix}:${rel}`)
      for (const rec of parsedXlsx.records) {
        assertNoExamWords(rec.values.join('\t'), `xlsx-row:${labelPrefix}:${rel}:${rec.rowNumber}`)
      }
    } else if (!BINARY_EXTS.has(ext)) {
      assertNoExamWords(readFileSync(file, 'utf8'), `content:${labelPrefix}:${rel}`)
    }
  }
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
  if (!isRunning(child) || !child || child.pid === undefined) return
  const signal = (sig: NodeJS.Signals) => {
    if (process.platform !== 'win32') {
      try {
        process.kill(-child.pid!, sig)
        return
      } catch {
        // Fall back to direct child kill.
      }
    }
    try { child.kill(sig) } catch { /* noop */ }
  }
  signal('SIGTERM')
  for (let i = 0; i < 60 && isRunning(child); i += 1) {
    await sleep(150)
  }
  if (isRunning(child)) {
    signal('SIGKILL')
    for (let i = 0; i < 20 && isRunning(child); i += 1) {
      await sleep(100)
    }
  }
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
        plannedRuns.push({
          runKey: `${scenarioId}-t${trial}`,
          scenarioId,
          trial,
          workspaceDir: mat.workspaceDir,
          dataDir: mat.dataDir,
          prompt: mat.prompt,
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
      const payload = {
        mode: 'dry-run',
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
          trial: r.trial,
          prompt: r.prompt,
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

    const inherited = prepareInheritedModelOverlay({
      targetHome: home,
      targetProfile: PROFILE,
      sourceDshHome: join(homedir(), '.dsh'),
    })
    for (const warning of inherited.warnings) {
      console.error(`behavior-eval-live-runner warning: ${redactForReport(warning)}`)
    }
    if (!inherited.overlayPath || (inherited.summary.syncedRefCount === 0 && inherited.summary.syncedRecordCount === 0)) {
      throw new Error('no inherited model overlay or credentials found under ~/.dsh (read-only)')
    }

    const manifestPath = join(hostRoot, 'manifest.json')
    writeFileSync(manifestPath, JSON.stringify({
      runs: plannedRuns.map((r) => ({
        runKey: r.runKey,
        scenarioId: r.scenarioId,
        trial: r.trial,
        workspaceDir: r.workspaceDir,
        prompt: r.prompt,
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

    console.error(`behavior-eval-live-runner: launching ${plannedRuns.length} isolated session(s) on ${inherited.summary.provider ?? '—'} / ${inherited.summary.model ?? '—'}`)
    const dshArgs = [
      '--profile', PROFILE,
      '--patch', HARNESS_OVERLAY,
      '--patch', inherited.overlayPath,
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
    const deadline = Date.now() + totalBudgetMs
    let done = false
    let fatalProbeError: string | null = null
    while (Date.now() < deadline && signalReceived === null && spawnError === null) {
      const errors = parseJsonLines<{ message: string }>(stdoutText, 'BEHAVIOR_EVAL_SESSION_ERROR')
      if (errors.length > 0) {
        fatalProbeError = errors[errors.length - 1].message
        break
      }
      if (parseJsonLines<{ completed: number; failed: number }>(stdoutText, 'BEHAVIOR_EVAL_SESSION_DONE').length > 0) {
        done = true
        break
      }
      if (!isRunning(server)) break
      await sleep(300)
    }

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
        const located = findPersistedSessionLog(home, item.sessionId)
        const grade = await gradeScenarioTranscript(run.scenarioId, located.transcript, run.dataDir, {
          asOf: todayIso,
          expectedWorkspaceDir: run.workspaceDir,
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
      generatedAt: new Date().toISOString(),
      asOf: todayIso,
      provider: inherited.summary.provider ?? null,
      model: inherited.summary.model ?? null,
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
