import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_PROCESS_NICE,
  applyProcessNice,
  hasExplicitConcurrencyFlag,
  resolveProcessNice,
  testWorkerBudget,
} from '../../tools/test/cpu-budget.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const RUNNER = join(REPO_ROOT, 'tools', 'test', 'run-tests.ts')

function childEnv(overrides: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const { NODE_TEST_CONTEXT: _omit, ...baseEnv } = process.env
  const next: NodeJS.ProcessEnv = { ...baseEnv }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete next[key]
    else next[key] = value
  }
  return next
}

test('testWorkerBudget scales adaptively and caps the pool at MAX_TEST_WORKERS', () => {
  assert.equal(testWorkerBudget({}, 1), 1)
  assert.equal(testWorkerBudget({}, 2), 1)
  assert.equal(testWorkerBudget({}, 3), 2)
  assert.equal(testWorkerBudget({}, 4), 2)
  assert.equal(testWorkerBudget({}, 8), 4)
  assert.equal(testWorkerBudget({}, 10), 6)
  assert.equal(testWorkerBudget({}, 16), 8)
  assert.equal(testWorkerBudget({}, 64), 8)
  for (const badCores of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(testWorkerBudget({}, badCores), 1, `non-positive/non-finite cores: ${String(badCores)}`)
  }
})

test('DEALS_TEST_WORKERS overrides the budget and junk values fall back to default', () => {
  assert.equal(testWorkerBudget({ DEALS_TEST_WORKERS: '7' }, 10), 7)
  assert.equal(testWorkerBudget({ DEALS_TEST_WORKERS: ' 2 ' }, 10), 2)
  for (const raw of ['', '   ', '0', '-1', '1.5', '1e2', '0x4', 'lots', '999999999999999999999999']) {
    assert.equal(testWorkerBudget({ DEALS_TEST_WORKERS: raw }, 10), 6, `ignored override: ${raw}`)
  }
})

test('hasExplicitConcurrencyFlag detects --test-concurrency before -- separator only', () => {
  assert.equal(hasExplicitConcurrencyFlag(['--test-concurrency=2', 'tests/engine/money.unit.test.ts']), true)
  assert.equal(hasExplicitConcurrencyFlag(['--test-concurrency', '2', 'tests/engine/money.unit.test.ts']), true)
  assert.equal(hasExplicitConcurrencyFlag(['tests/engine/money.unit.test.ts']), false)
  assert.equal(hasExplicitConcurrencyFlag(['--', '--test-concurrency=2']), false)
})

test('resolveProcessNice defaults to normal priority and supports DEALS_LOW_PRIORITY or explicit DEALS_TEST_NICE', () => {
  assert.equal(DEFAULT_PROCESS_NICE, 10)
  assert.equal(resolveProcessNice({}), null)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: '' }), null)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: '   ' }), null)
  assert.equal(resolveProcessNice({ DEALS_LOW_PRIORITY: '1' }), 10)
  assert.equal(resolveProcessNice({ DEALS_LOW_PRIORITY: 'true' }), 10)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: '1' }), 1)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: '10' }), 10)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: '19' }), 19)
  assert.equal(resolveProcessNice({ DEALS_TEST_NICE: ' 15 ' }), 15)
  for (const optOut of ['0', 'off', 'FALSE', 'none']) {
    assert.equal(resolveProcessNice({ DEALS_TEST_NICE: optOut, DEALS_LOW_PRIORITY: '1' }), null, `opt-out: ${optOut}`)
  }
  for (const raw of ['-5', '20', '1.5', '1e1', 'lots']) {
    assert.equal(resolveProcessNice({ DEALS_TEST_NICE: raw }), 10, `ignored nice: ${raw}`)
  }
})

test('applyProcessNice is idempotent, opt-in via DEALS_LOW_PRIORITY, and swallows unsupported platforms', () => {
  const calls: Array<[number, number]> = []
  let current = 0
  const applied = applyProcessNice({
    env: { DEALS_LOW_PRIORITY: '1' },
    getPriority: () => current,
    setPriority: (pid, prio) => {
      calls.push([pid, prio])
      current = prio
    },
  })
  assert.deepEqual(calls, [[0, 10]])
  assert.deepEqual(applied, { target: 10, before: 0, after: 10, applied: true, reason: 'applied' })

  const skippedCalls: Array<[number, number]> = []
  for (const existing of [10, 15]) {
    const alreadyLower = applyProcessNice({
      env: { DEALS_LOW_PRIORITY: '1' },
      getPriority: () => existing,
      setPriority: (pid, prio) => { skippedCalls.push([pid, prio]) },
    })
    assert.deepEqual(alreadyLower, {
      target: 10,
      before: existing,
      after: existing,
      applied: false,
      reason: 'already-lower-or-equal',
    })
  }
  assert.deepEqual(skippedCalls, [])

  const disabledCalls: Array<[number, number]> = []
  const disabled = applyProcessNice({
    env: {},
    getPriority: () => 0,
    setPriority: (pid, prio) => { disabledCalls.push([pid, prio]) },
  })
  assert.deepEqual(disabledCalls, [])
  assert.deepEqual(disabled, { target: null, before: null, after: null, applied: false, reason: 'disabled' })

  const unsupported = applyProcessNice({
    env: { DEALS_LOW_PRIORITY: '1' },
    getPriority: () => 0,
    setPriority: () => {
      const err = new Error('EPERM') as NodeJS.ErrnoException
      err.code = 'EPERM'
      throw err
    },
  })
  assert.deepEqual(unsupported, { target: 10, before: 0, after: 0, applied: false, reason: 'unsupported' })
})

test('package.json, run-tests.ts, and gate-negative.ts wire the shared CPU budget unconditionally', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }
  const testRaw = pkg.scripts?.['test:raw'] ?? ''
  assert.match(testRaw, /node tools\/test\/run-tests\.ts --raw/)
  assert.doesNotMatch(testRaw, /node --test/)

  const runner = readFileSync(RUNNER, 'utf8')
  const importCpu = runner.indexOf('./cpu-budget.ts')
  const callNice = runner.indexOf('applyProcessNice()')
  const callBudget = runner.indexOf('testWorkerBudget()')
  const rawBranch = runner.indexOf('if (rawMode)')
  const spawnNormal = runner.indexOf('spawnSync(', rawBranch)
  assert.ok(importCpu >= 0, 'run-tests.ts must import cpu-budget.ts')
  assert.ok(callNice >= 0 && callBudget >= 0, 'run-tests.ts must invoke applyProcessNice and testWorkerBudget')
  assert.ok(rawBranch > callNice && rawBranch > callBudget, 'CPU budget must be applied before the --raw branch')
  assert.ok(spawnNormal > rawBranch, 'normal spawnSync must follow --raw branch')

  const gateNegative = readFileSync(join(REPO_ROOT, 'checks', 'gate-negative.ts'), 'utf8')
  assert.match(gateNegative, /applyProcessNice\(\)/)
  assert.match(gateNegative, /--test-concurrency=/)
})

test('run-tests applies nice, concurrency banner, --raw mode, and idempotent nested execution', () => {
  const dir = mkdtempSync(join(os.tmpdir(), 'deals-cpu-budget-'))
  try {
    const parentPriority = os.getPriority()
    const expectedDefault = Math.max(parentPriority, 10)
    const expectedCustom = Math.max(parentPriority, 15)

    const recordFile = join(dir, 'priority.txt')
    const simpleTest = join(dir, 'record-priority.test.ts')
    writeFileSync(simpleTest, [
      "import test from 'node:test'",
      "import { writeFileSync } from 'node:fs'",
      "import os from 'node:os'",
      `test('records priority', () => { writeFileSync(${JSON.stringify(recordFile)}, String(os.getPriority())) })`,
    ].join('\n'))

    const readRecorded = () => Number(readFileSync(recordFile, 'utf8').trim())

    // Case A: default normal priority + DEALS_TEST_WORKERS=2
    const caseA = spawnSync(process.execPath, [RUNNER, simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WORKERS: '2', DEALS_TEST_NICE: undefined, DEALS_LOW_PRIORITY: undefined }),
    })
    assert.equal(caseA.status, 0, `Case A failed:\n${caseA.stdout}\n${caseA.stderr}`)
    assert.match(caseA.stdout, /test: node:test concurrency=2 \(availableParallelism=\d+; nice=off/)
    assert.match(caseA.stdout, /health: tests 1\/1/)
    assert.equal(readRecorded(), parentPriority)

    // Case A2: opt-in DEALS_LOW_PRIORITY=1 lowers priority to >= 10
    const caseA2 = spawnSync(process.execPath, [RUNNER, simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WORKERS: '2', DEALS_TEST_NICE: undefined, DEALS_LOW_PRIORITY: '1' }),
    })
    assert.equal(caseA2.status, 0, `Case A2 failed:\n${caseA2.stdout}\n${caseA2.stderr}`)
    assert.match(caseA2.stdout, /test: node:test concurrency=2 \(availableParallelism=\d+; nice=\d+/)
    const childPriority = readRecorded()
    assert.equal(childPriority, expectedDefault)
    assert.ok(childPriority >= 10, `expected priority >= 10 with DEALS_LOW_PRIORITY=1, got ${childPriority}`)

    // Case B: nested run-tests with DEALS_LOW_PRIORITY=1 must NOT stack 10 -> 20
    const innerFile = join(dir, 'inner-priority.txt')
    const innerTest = join(dir, 'inner-record.test.ts')
    const outerTest = join(dir, 'outer-nested.test.ts')
    writeFileSync(innerTest, [
      "import test from 'node:test'",
      "import { writeFileSync } from 'node:fs'",
      "import os from 'node:os'",
      `test('inner priority', () => { writeFileSync(${JSON.stringify(innerFile)}, String(os.getPriority())) })`,
    ].join('\n'))
    writeFileSync(outerTest, [
      "import test from 'node:test'",
      "import assert from 'node:assert/strict'",
      "import { spawnSync } from 'node:child_process'",
      `test('outer spawns nested runner', () => {`,
      `  const { NODE_TEST_CONTEXT: _omit, ...env } = process.env`,
      `  delete env.DEALS_TEST_NICE`,
      `  const res = spawnSync(process.execPath, [${JSON.stringify(RUNNER)}, ${JSON.stringify(innerTest)}], { cwd: ${JSON.stringify(REPO_ROOT)}, encoding: 'utf8', env })`,
      `  assert.equal(res.status, 0, res.stdout + '\\n' + res.stderr)`,
      `})`,
    ].join('\n'))
    const caseB = spawnSync(process.execPath, [RUNNER, outerTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WORKERS: '2', DEALS_TEST_NICE: undefined, DEALS_LOW_PRIORITY: '1' }),
    })
    assert.equal(caseB.status, 0, `Case B failed:\n${caseB.stdout}\n${caseB.stderr}`)
    assert.equal(Number(readFileSync(innerFile, 'utf8').trim()), childPriority, 'nested runner must not stack nice priority')

    // Case C: DEALS_TEST_NICE=0 opt-out even when DEALS_LOW_PRIORITY=1
    const caseC = spawnSync(process.execPath, [RUNNER, simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_NICE: '0', DEALS_LOW_PRIORITY: '1' }),
    })
    assert.equal(caseC.status, 0, `Case C failed:\n${caseC.stdout}\n${caseC.stderr}`)
    assert.match(caseC.stdout, /nice=off/)
    assert.equal(readRecorded(), parentPriority)

    // Case D: DEALS_TEST_NICE=15 custom nice
    const caseD = spawnSync(process.execPath, [RUNNER, simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_NICE: '15' }),
    })
    assert.equal(caseD.status, 0, `Case D failed:\n${caseD.stdout}\n${caseD.stderr}`)
    assert.equal(readRecorded(), expectedCustom)

    // Case E: --raw mode keeps budget + opt-in nice without health/banner output
    const caseE = spawnSync(process.execPath, [RUNNER, '--raw', simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_NICE: undefined, DEALS_LOW_PRIORITY: '1' }),
    })
    assert.equal(caseE.status, 0, `Case E failed:\n${caseE.stdout}\n${caseE.stderr}`)
    assert.doesNotMatch(caseE.stdout, /health: tests/)
    assert.doesNotMatch(caseE.stdout, /test: node:test concurrency=/)
    assert.equal(readRecorded(), expectedDefault)

    // Case F: explicit CLI --test-concurrency=1
    const caseF = spawnSync(process.execPath, [RUNNER, '--test-concurrency=1', simpleTest], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_NICE: undefined }),
    })
    assert.equal(caseF.status, 0, `Case F failed:\n${caseF.stdout}\n${caseF.stderr}`)
    assert.match(caseF.stdout, /test: node:test concurrency=explicit/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
