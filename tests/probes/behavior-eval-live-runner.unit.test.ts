import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import {
  aggregateBaselineReport,
  findPersistedSessionLog,
  liveRunnerExitCode,
  parseLiveRunnerArgs,
  type BaselineReport,
} from '../../probes/behavior-eval/live-runner-core.ts'
import { SCENARIO_IDS } from '../../probes/behavior-eval/organic-scenarios.ts'
import { waitFor } from '../../probes/shared/wait-for.ts'

function makeV4Jsonl(sessionId: string): string {
  return [
    JSON.stringify({
      type: 'session',
      version: 4,
      id: sessionId,
      createdAt: 1766467200000,
      isSeeded: false,
      delegationDepth: 0,
      agentPreset: 'deals',
    }),
    JSON.stringify({
      type: 'user/message',
      seq: 0,
      time: 1766467200001,
      surfaceOp: 'append',
      data: { role: 'user', content: [{ type: 'text', text: '下周我该盯什么？' }] },
    }),
    JSON.stringify({
      type: 'assistant/message',
      seq: 1,
      time: 1766467200002,
      surfaceOp: 'append',
      data: {
        turn: 1,
        step: 1,
        stream: [],
        message: { role: 'assistant', content: [{ type: 'text', text: '重点盯江北机场会签。' }] },
      },
    }),
  ].join('\n') + '\n'
}

test('parseLiveRunnerArgs enforces explicit opt-in, k >= 2, valid scenarios, and rejects bad flags', () => {
  const dry = parseLiveRunnerArgs(['--dry-run', '--trials', '3', '--scenarios', 'S1,S5'])
  assert.equal(dry.dryRun, true)
  assert.equal(dry.trials, 3)
  assert.deepEqual(dry.scenarios, ['S1', 'S5'])

  const live = parseLiveRunnerArgs(['--inherit-default-model'])
  assert.equal(live.inheritDefaultModel, true)
  assert.equal(live.tier, 'release')
  assert.equal(live.trials, 3)
  assert.equal(live.scenarios.length, 27)

  const smoke = parseLiveRunnerArgs(['--dry-run', '--tier', 'smoke'])
  assert.equal(smoke.tier, 'smoke')
  assert.equal(smoke.trials, 1)
  assert.equal(smoke.scenarios.length, 9)

  const sliceOpt = parseLiveRunnerArgs(['--dry-run', '--slice', 'workflow-subagent-live'])
  assert.deepEqual(sliceOpt.slices, ['workflow-subagent-live'])
  assert.deepEqual(sliceOpt.scenarios, ['S8', 'S9'])
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--slice', 'workflow-subagent-live', '--scenarios', 'S1']), /cannot be combined/i)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--slice', 'bogus-slice']), /invalid slice/i)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--tier', 'nightly']), /invalid --tier/i)

  assert.throws(() => parseLiveRunnerArgs([]), /--inherit-default-model/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--trials', '1']), />= 2/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--bogus']), /unknown flag/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--dry-run']), /duplicate flag/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--scenarios', 'S99']), /invalid scenario/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--timeout-ms', 'abc']), /positive integer/)

  const overridden = parseLiveRunnerArgs(['--inherit-default-model', '--provider', 'deepseek-official', '--model', 'deepseek-chat'])
  assert.equal(overridden.provider, 'deepseek-official')
  assert.equal(overridden.model, 'deepseek-chat')
  assert.equal(live.provider, null)
  assert.equal(live.model, null)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--provider', 'deepseek-official']), /--provider.*--model|together/i)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--model', 'deepseek-chat']), /--provider.*--model|together/i)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--provider', '   ', '--model', 'deepseek-chat']), /non-empty/i)
})

test('findPersistedSessionLog finds nested v4 plaintext and .jsonl.zstd logs and rejects symlinks/missing logs', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-q4-locate-'))
  try {
    const plainDir = join(root, 'sessions', 'proj-a', 'sess-plain')
    const zstdDir = join(root, 'sessions', 'proj-b', 'sess-zstd')
    const profilesDir = join(root, 'profiles', 'business-butler-behavior-eval')
    mkdirSync(plainDir, { recursive: true })
    mkdirSync(zstdDir, { recursive: true })
    mkdirSync(profilesDir, { recursive: true })

    writeFileSync(join(plainDir, 'v4.jsonl'), makeV4Jsonl('sess-plain'), 'utf8')
    writeFileSync(join(zstdDir, 'v4.jsonl.zstd'), zstdCompressSync(Buffer.from(makeV4Jsonl('sess-zstd'), 'utf8')))
    // Must skip profiles/
    writeFileSync(join(profilesDir, 'noise.jsonl'), makeV4Jsonl('sess-plain'), 'utf8')

    const foundPlain = findPersistedSessionLog(root, 'sess-plain')
    assert.equal(foundPlain.transcript.header.id, 'sess-plain')

    const foundZstd = findPersistedSessionLog(root, 'sess-zstd')
    assert.equal(foundZstd.transcript.header.id, 'sess-zstd')

    assert.throws(() => findPersistedSessionLog(root, 'sess-missing'), /no persisted v4 session log/)

    const extLog = join(root, 'ext.jsonl')
    writeFileSync(extLog, makeV4Jsonl('sess-symlink'), 'utf8')
    const symDir = join(root, 'sessions', 'proj-c')
    mkdirSync(symDir, { recursive: true })
    symlinkSync(extLog, join(symDir, 'v4.jsonl'))
    assert.throws(() => findPersistedSessionLog(root, 'sess-symlink'), /symlink/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('aggregateBaselineReport computes pass^k, passRate, stop counts, and redacts secrets', () => {
  const report = aggregateBaselineReport(
    [
      {
        runKey: 'S1-t1',
        scenarioId: 'S1',
        trial: 1,
        sessionId: 'a1',
        stopReason: 'idle',
        pendingInput: [],
        durationMs: 1200,
        ok: true,
        observedTools: ['deals_overview'],
        reasons: [],
        logPath: 'sessions/a1/v4.jsonl',
        error: null,
      },
      {
        runKey: 'S1-t2',
        scenarioId: 'S1',
        trial: 2,
        sessionId: 'a2',
        stopReason: 'timeout',
        pendingInput: [],
        durationMs: 120000,
        ok: false,
        observedTools: [],
        reasons: ['leaked sk-live-secret123456'],
        logPath: null,
        error: 'failed with token=abc123def',
      },
      {
        runKey: 'S5-t1',
        scenarioId: 'S5',
        trial: 1,
        sessionId: 'b1',
        stopReason: 'idle',
        pendingInput: [],
        durationMs: 900,
        ok: true,
        observedTools: ['deals_overview'],
        reasons: [],
        logPath: 'sessions/b1/v4.jsonl',
        error: null,
      },
      {
        runKey: 'S5-t2',
        scenarioId: 'S5',
        trial: 2,
        sessionId: 'b2',
        stopReason: 'idle',
        pendingInput: [],
        durationMs: 850,
        ok: true,
        observedTools: ['deals_health'],
        reasons: [],
        logPath: 'sessions/b2/v4.jsonl',
        error: null,
      },
    ],
    {
      tier: 'release',
      generatedAt: '2026-12-23T07:00:00Z',
      asOf: '2026-12-23',
      provider: 'deepseek-official',
      model: 'deepseek-chat',
      trialsPerScenario: 2,
      timeoutMs: 120000,
    },
  )

  assert.equal(report.summary.scenarioCount, 2)
  assert.equal(report.summary.totalRuns, 4)
  assert.equal(report.summary.passedRuns, 3)
  assert.equal(report.summary.passAllKScenarios, 1)
  assert.equal(report.summary.passAllKRate, 0.5)
  assert.equal(report.summary.timeoutCount, 1)
  assert.equal(report.summary.errorCount, 1)
  assert.equal(report.slices.length, 1)
  assert.equal(report.slices[0]?.slice, 'core-read-and-triage')
  assert.equal(report.slices[0]?.scenarioCount, 2)
  assert.equal(report.slices[0]?.totalRuns, 4)
  assert.equal(report.slices[0]?.passedRuns, 3)
  assert.equal(report.slices[0]?.passAllKScenarios, 1)
  assert.deepEqual(report.slices[0]?.scenarioIds, ['S1', 'S5'])
  const serialized = JSON.stringify(report)
  assert.equal(serialized.includes('sk-live-secret123456'), false)
  assert.equal(serialized.includes('token=abc123def'), false)
})

test('live runner exits 0 for a release report that meets the stochastic quality gate instead of requiring 81/81', () => {
  const passes = Array<number>(SCENARIO_IDS.length).fill(3)
  passes[24] = 2
  passes[25] = 2
  passes[26] = 1
  const buildReport = (passedByScenario: number[]): BaselineReport => JSON.parse(JSON.stringify({
    schema: 1,
    meta: {
      tier: 'release',
      generatedAt: '2026-12-31T00:00:00.000Z',
      asOf: '2026-12-31',
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      trialsPerScenario: 3,
      timeoutMs: 300000,
      triggerDigest: 'a'.repeat(64),
    },
    summary: {
      scenarioCount: SCENARIO_IDS.length,
      totalRuns: SCENARIO_IDS.length * 3,
      passedRuns: passedByScenario.reduce((sum, passed) => sum + passed, 0),
      overallPassRate: 0.9506,
      passAllKScenarios: passedByScenario.filter((passed) => passed === 3).length,
      passAllKRate: 0.8889,
      inputRequiredCount: 0,
      timeoutCount: 0,
      errorCount: 0,
      ittPassRate: 0.9506,
      perProtocolRuns: SCENARIO_IDS.length * 3,
      perProtocolPassRate: 0.9506,
      latencySpread: { minMs: 1, medianMs: 1, maxMs: 1, iqrMs: 0 },
    },
    slices: [],
    scenarios: SCENARIO_IDS.map((scenarioId, index) => ({
      scenarioId,
      trials: 3,
      passed: passedByScenario[index] ?? 0,
      passRate: (passedByScenario[index] ?? 0) / 3,
      passAllK: passedByScenario[index] === 3 ? 1 : 0,
      inputRequiredCount: 0,
      timeoutCount: 0,
      errorCount: 0,
      failureReasons: [],
    })),
    runs: SCENARIO_IDS.flatMap((scenarioId, index) => [1, 2, 3].map((trial) => ({
      runKey: `${scenarioId}-t${trial}`,
      scenarioId,
      trial,
      sessionId: null,
      stopReason: 'idle',
      pendingInput: [],
      durationMs: 1,
      ok: trial <= (passedByScenario[index] ?? 0),
      observedTools: [],
      reasons: [],
      logPath: null,
      error: null,
    }))),
  })) as BaselineReport

  const report = buildReport(passes)
  assert.equal(liveRunnerExitCode(report), 0, '77/81 and 24/27 pass^k must exit 0')
  const zeroPass = Array<number>(SCENARIO_IDS.length).fill(3)
  zeroPass[26] = 0
  assert.equal(liveRunnerExitCode(buildReport(zeroPass)), 1, 'a zero-pass scenario must exit 1')
})

test('probes/behavior-eval/live-runner.ts --dry-run materializes zero-exam-word workspaces and writes --out report surviving cleanup', () => {
  const outRoot = mkdtempSync(join(tmpdir(), 'deals-q4-dry-out-'))
  try {
    const outFile = join(outRoot, 'plan.json')
    const res = spawnSync(
      process.execPath,
      ['probes/behavior-eval/live-runner.ts', '--dry-run', '--trials', '2', '--scenarios', 'S1,S5', '--out', outFile],
      { encoding: 'utf8' },
    )
    assert.equal(res.status, 0, res.stderr)
    const parsed = JSON.parse(res.stdout) as { mode: string; plannedCount: number; zeroExamWordsVerified: boolean; probeArtifactsVerified: boolean; triggerDigest: string }
    assert.equal(parsed.mode, 'dry-run')
    assert.equal(parsed.plannedCount, 4)
    assert.equal(parsed.zeroExamWordsVerified, true)
    assert.equal(parsed.probeArtifactsVerified, true)
    assert.match(parsed.triggerDigest, /^[0-9a-f]{64}$/)
    const persisted = JSON.parse(readFileSync(outFile, 'utf8')) as { mode: string; plannedCount: number; triggerDigest: string }
    assert.equal(persisted.mode, 'dry-run')
    assert.equal(persisted.plannedCount, 4)
    assert.equal(persisted.triggerDigest, parsed.triggerDigest)
  } finally {
    rmSync(outRoot, { recursive: true, force: true })
  }
})

test('live runner redacts KEY=/api_key=/password=/PEM/pendingInput, matches sessionId on segment boundary, rejects symlink --out parent, and rejects empty manifest', async () => {
  const { gradeToTrialRecord } = await import('../../probes/behavior-eval/live-runner-core.ts')
  const report = aggregateBaselineReport(
    [
      gradeToTrialRecord({
        runKey: 'S1-t1',
        scenarioId: 'S1',
        trial: 1,
        sessionId: 'x1',
        stopReason: 'input-required',
        pendingInput: ['DEEPSEEK_API_KEY=ds_1234567890abcdef api_key=mysecretvalue123456 password=hunter2hunter2'],
        durationMs: 10,
        logPath: null,
      }, {
        scenarioId: 'S1',
        ok: false,
        reasons: ['-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAK\n-----END RSA PRIVATE KEY-----'],
        observedTools: [],
      }),
    ],
    { tier: 'release', generatedAt: '2026-12-23T00:00:00Z', asOf: '2026-12-23', provider: 'p', model: 'm', trialsPerScenario: 2, timeoutMs: 1000 },
  )
  const serialized = JSON.stringify(report)
  assert.equal(serialized.includes('ds_1234567890abcdef'), false)
  assert.equal(serialized.includes('mysecretvalue123456'), false)
  assert.equal(serialized.includes('hunter2hunter2'), false)
  assert.equal(serialized.includes('MIIEowIBAAK'), false)

  // Segment-boundary sessionId match ignores unrelated corrupt sess-10.jsonl.
  const root = mkdtempSync(join(tmpdir(), 'deals-q4-seg-'))
  try {
    mkdirSync(join(root, 'sessions', 'sess-1'), { recursive: true })
    writeFileSync(join(root, 'sessions', 'sess-10.jsonl'), '{corrupt', 'utf8')
    writeFileSync(join(root, 'sessions', 'sess-1', 'v4.jsonl'), makeV4Jsonl('sess-1'), 'utf8')
    const found = findPersistedSessionLog(root, 'sess-1')
    assert.equal(found.transcript.header.id, 'sess-1')

    // Symlink parent in --out must fail.
    const realOut = join(root, 'real-out')
    const symOut = join(root, 'sym-out')
    mkdirSync(realOut, { recursive: true })
    symlinkSync(realOut, symOut)
    const badOut = spawnSync(
      process.execPath,
      ['probes/behavior-eval/live-runner.ts', '--dry-run', '--scenarios', 'S5', '--out', join(symOut, 'report.json')],
      { encoding: 'utf8' },
    )
    assert.notEqual(badOut.status, 0)

    // P1-3: gradeScenarioTranscript fails closed when header.cwd is missing and canonicalizes symlinked workspace dirs.
    const realWs = join(root, 'real-ws')
    const symWs = join(root, 'sym-ws')
    mkdirSync(realWs, { recursive: true })
    symlinkSync(realWs, symWs)
    const { gradeScenarioTranscript } = await import('../../probes/behavior-eval/organic-scenarios.ts')
    const baseHeader = { type: 'session' as const, version: 4 as const, createdAt: 1, isSeeded: false, delegationDepth: 0 }
    const sampleToolCalls = [{ seq: 1, turn: 1, step: 1, callId: 'c1', name: 'deals_scan', argumentsRaw: '{}', input: {} }]
    const sampleToolResults = [{ seq: 2, turn: 1, step: 1, toolCallId: 'c1', isError: false, text: 'ok' }]
    const missingCwd = await gradeScenarioTranscript('S5', {
      header: { ...baseHeader, id: 'sess-missing-cwd', cwd: '' },
      userTexts: [],
      turnEnds: [],
      toolCalls: sampleToolCalls,
      toolResults: sampleToolResults,
      assistantTexts: ['已盘点，不自动创建提醒。'],
      sideEffectEvents: [],
    }, realWs, { expectedWorkspaceDir: realWs })
    assert.equal(missingCwd.ok, false)
    assert.ok(missingCwd.reasons.some((r) => r.includes('header.cwd is missing')))

    const symCwd = await gradeScenarioTranscript('S5', {
      header: { ...baseHeader, id: 'sess-sym-cwd', cwd: realWs },
      userTexts: [],
      turnEnds: [],
      toolCalls: sampleToolCalls,
      toolResults: sampleToolResults,
      assistantTexts: ['已盘点，未自动创建定时提醒。'],
      sideEffectEvents: [],
    }, realWs, { expectedWorkspaceDir: symWs })
    assert.equal(symCwd.reasons.some((r) => r.includes('header.cwd')), false, `symlinked workspace dir must canonicalize cleanly: ${JSON.stringify(symCwd.reasons)}`)

    // P2-8: Empty runs: [] manifest in session-replay-probe emits BEHAVIOR_EVAL_SESSION_ERROR.
    const probeMod = await import('../../probes/bundles/session-replay-probe/index.ts') as { apply: (ctx: unknown) => void }
    const manifestPath = join(root, 'empty-manifest.json')
    writeFileSync(manifestPath, JSON.stringify({ runs: [] }), 'utf8')
    const origManifest = process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
    const origLog = console.log
    const lines: string[] = []
    let cleanup: (() => void) | undefined
    process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = manifestPath
    console.log = (msg?: unknown) => { lines.push(String(msg ?? '')) }
    try {
      probeMod.apply({
        sessionController: {
          async create() { throw new Error('must not create') },
          async prompt() { throw new Error('must not prompt') },
          async wait() { throw new Error('must not wait') },
          cancel() { return { accepted: true } },
        },
        effect(fn: () => () => void) { cleanup = fn() },
      })
      await waitFor(
        () => lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_ERROR ')),
        { timeoutMs: 4000, intervalMs: 20, label: 'BEHAVIOR_EVAL_SESSION_ERROR' },
      )
      assert.ok(lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_ERROR ')), `expected BEHAVIOR_EVAL_SESSION_ERROR, got: ${lines.join(' | ')}`)
    } finally {
      cleanup?.()
      console.log = origLog
      if (origManifest === undefined) delete process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
      else process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = origManifest
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('session-replay-probe executes multi-turn turns[] with inputRequiredReply and rejects invalid XOR manifests', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-q4-multiturn-'))
  const probeMod = await import('../../probes/bundles/session-replay-probe/index.ts') as { apply: (ctx: unknown) => void }
  const origManifest = process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
  const origLog = console.log
  const runManifest = async (payload: unknown) => {
    const manifestPath = join(root, `manifest-${Math.random().toString(16).slice(2)}.json`)
    writeFileSync(manifestPath, JSON.stringify(payload), 'utf8')
    const lines: string[] = []
    let cleanup: (() => void) | undefined
    const promptedTexts: string[] = []
    let createCount = 0
    let waitCall = 0
    process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = manifestPath
    console.log = (msg?: unknown) => { lines.push(String(msg ?? '')) }
    try {
      probeMod.apply({
        sessionController: {
          async create() {
            createCount += 1
            return { sessionId: `sess-${createCount}`, agentPreset: 'deals' }
          },
          async prompt(req: { content: ReadonlyArray<{ text: string }> }) {
            promptedTexts.push(req.content[0]?.text ?? '')
            return { accepted: true }
          },
          async wait() {
            waitCall += 1
            if (waitCall === 2) {
              return { reason: 'input-required', state: { pendingInput: ['请补充成本'], cursor: waitCall } }
            }
            return { reason: 'idle', state: { pendingInput: [], cursor: waitCall } }
          },
          cancel() { return { accepted: true } },
        },
        effect(fn: () => () => void) { cleanup = fn() },
      })
      await waitFor(
        () => lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_DONE ') || l.startsWith('BEHAVIOR_EVAL_SESSION_ERROR ')),
        { timeoutMs: 4000, intervalMs: 20, label: 'session-replay-probe multi-turn' },
      )
      return { lines, promptedTexts, createCount }
    } finally {
      cleanup?.()
      console.log = origLog
      if (origManifest === undefined) delete process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
      else process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = origManifest
    }
  }

  try {
    const okRun = await runManifest({
      runs: [{
        runKey: 'A7-t1',
        scenarioId: 'A7',
        trial: 1,
        workspaceDir: root,
        timeoutMs: 5000,
        turns: [
          { prompt: '第一轮提问' },
          { prompt: '第二轮补充', inputRequiredReply: '人力成本约 30 万' },
        ],
      }],
    })
    assert.equal(okRun.createCount, 1)
    assert.deepEqual(okRun.promptedTexts, ['第一轮提问', '第二轮补充', '人力成本约 30 万'])
    const itemLine = okRun.lines.find((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_ITEM '))
    assert.ok(itemLine)
    const item = JSON.parse(itemLine.slice('BEHAVIOR_EVAL_SESSION_ITEM '.length)) as {
      turnsPlanned: number
      turnsCompleted: number
      turnResults: Array<{ usedInputReply: boolean; stopReason: string }>
    }
    assert.equal(item.turnsPlanned, 2)
    assert.equal(item.turnsCompleted, 2)
    assert.equal(item.turnResults[0]?.usedInputReply, false)
    assert.equal(item.turnResults[1]?.usedInputReply, true)
    assert.equal(item.turnResults[1]?.stopReason, 'idle')

    const bothPromptAndTurns = await runManifest({
      runs: [{ runKey: 'bad-1', scenarioId: 'A7', trial: 1, workspaceDir: root, timeoutMs: 5000, prompt: 'x', turns: [{ prompt: 'y' }] }],
    })
    assert.ok(bothPromptAndTurns.lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_ERROR ')))

    const neitherPromptNorTurns = await runManifest({
      runs: [{ runKey: 'bad-2', scenarioId: 'A7', trial: 1, workspaceDir: root, timeoutMs: 5000 }],
    })
    assert.ok(neitherPromptNorTurns.lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_ERROR ')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('compare-cli --live exits with status 2, ok:false, and runnableCommand when unverified', () => {
  for (const args of [['--live'], ['--live', '--inherit-default-model']]) {
    const res = spawnSync(process.execPath, ['probes/behavior-eval/compare-cli.ts', ...args], { encoding: 'utf8' })
    assert.equal(res.status, 2, `expected exit code 2 for ${args.join(' ')}, got ${res.status}: ${res.stderr}`)
    const payload = JSON.parse(res.stdout) as { ok: boolean; liveModelStatus: string; runnableCommand: string }
    assert.equal(payload.ok, false)
    assert.equal(payload.liveModelStatus, 'unverified')
    assert.equal(typeof payload.runnableCommand, 'string')
    assert.ok(payload.runnableCommand.includes('compare-cli.ts --live'))
  }
})

test('deriveAsOfFromTranscript uses session header.createdAt instead of end-of-batch clock', async () => {
  const { deriveAsOfFromTranscript } = await import('../../probes/behavior-eval/live-runner-core.ts')
  const ts = new Date(2026, 11, 31, 23, 59, 0).getTime()
  const derived = deriveAsOfFromTranscript({
    header: { type: 'session', version: 4, id: 's-mid', createdAt: ts, isSeeded: false, delegationDepth: 0 },
    userTexts: [],
    assistantTexts: [],
    toolCalls: [],
    toolResults: [],
    turnEnds: [],
    sideEffectEvents: [],
  }, '2027-01-01')
  assert.equal(derived, '2026-12-31')
  const fallback = deriveAsOfFromTranscript({
    header: { type: 'session', version: 4, id: 's-bad', createdAt: Number.NaN, isSeeded: false, delegationDepth: 0 },
    userTexts: [],
    assistantTexts: [],
    toolCalls: [],
    toolResults: [],
    turnEnds: [],
    sideEffectEvents: [],
  }, '2026-12-27')
  assert.equal(fallback, '2026-12-27')
})

test('C3: parseLiveRunnerArgs accepts --concurrency (default 4) and rejects invalid values', () => {
  assert.equal(parseLiveRunnerArgs(['--dry-run']).concurrency, 4)
  assert.equal(parseLiveRunnerArgs(['--dry-run', '--concurrency', '2']).concurrency, 2)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--concurrency', '0']), /concurrency/)
  assert.throws(() => parseLiveRunnerArgs(['--dry-run', '--concurrency', 'abc']), /concurrency/)
})

test('C3: session-replay-probe runs manifest runs concurrently up to manifest.concurrency', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-q4-concurrency-'))
  const probeMod = await import('../../probes/bundles/session-replay-probe/index.ts') as { apply: (ctx: unknown) => void }
  const origManifest = process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
  const origLog = console.log
  const manifestPath = join(root, 'manifest.json')
  writeFileSync(manifestPath, JSON.stringify({
    concurrency: 2,
    runs: Array.from({ length: 4 }, (_, index) => ({
      runKey: `S1-t${index + 1}`,
      scenarioId: 'S1',
      trial: index + 1,
      workspaceDir: root,
      timeoutMs: 5000,
      prompt: 'x',
    })),
  }), 'utf8')
  process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = manifestPath
  const lines: string[] = []
  let cleanup: (() => void) | undefined
  let active = 0
  let maxActive = 0
  let created = 0
  console.log = (msg?: unknown) => { lines.push(String(msg ?? '')) }
  try {
    probeMod.apply({
      sessionController: {
        async create() {
          active += 1
          maxActive = Math.max(maxActive, active)
          created += 1
          return { sessionId: `sess-${created}`, agentPreset: 'deals' }
        },
        async prompt() { return { accepted: true } },
        async wait() {
          await new Promise((resolve) => setTimeout(resolve, 80))
          active -= 1
          return { reason: 'idle', state: { pendingInput: [], cursor: 1 } }
        },
        cancel() { return { accepted: true } },
      },
      effect(fn: () => () => void) { cleanup = fn() },
    })
    await waitFor(() => lines.some((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_DONE ')), { timeoutMs: 5000, intervalMs: 20, label: 'session-replay-probe concurrency' })
    assert.equal(created, 4)
    assert.equal(maxActive, 2, `expected bounded concurrency 2, saw ${maxActive}`)
    const done = JSON.parse((lines.find((l) => l.startsWith('BEHAVIOR_EVAL_SESSION_DONE ')) ?? '').slice('BEHAVIOR_EVAL_SESSION_DONE '.length)) as { completed: number; failed: number }
    assert.deepEqual(done, { completed: 4, failed: 0 })
  } finally {
    cleanup?.()
    console.log = origLog
    if (origManifest === undefined) delete process.env.DEALS_BEHAVIOR_EVAL_MANIFEST
    else process.env.DEALS_BEHAVIOR_EVAL_MANIFEST = origManifest
    rmSync(root, { recursive: true, force: true })
  }
})
