import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const RUNNER = join(REPO_ROOT, 'tools', 'test', 'run-tests.ts')

function childEnv(overrides: Record<string, string>) {
  const { NODE_TEST_CONTEXT: _omit, ...baseEnv } = process.env
  return { ...baseEnv, ...overrides }
}

test('test runner emits health telemetry line and exits 0 within budget', () => {
  const res = spawnSync(
    process.execPath,
    [RUNNER, 'tests/engine/money.unit.test.ts'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    },
  )
  assert.equal(res.status, 0, `expected exit 0, got ${res.status}:\n${res.stdout}\n${res.stderr}`)
  const match = res.stdout.match(/health: tests (\d+)\/(\d+) \(.* \| xfail 0/)
  assert.ok(match, `missing health line in stdout:\n${res.stdout}`)
  assert.equal(match[1], match[2], `expected all tests passing in money.test.ts, got ${match[0]}`)
  assert.ok(Number(match[1]) >= 5, `expected at least 5 tests in money.test.ts, got ${match[1]}`)
})

test('test runner fails loud when wall-clock exceeds DEALS_TEST_WALL_BUDGET_MS', () => {
  const res = spawnSync(
    process.execPath,
    [RUNNER, 'tests/engine/money.unit.test.ts'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '1' }),
    },
  )
  assert.notEqual(res.status, 0, 'expected non-zero exit when budget is exceeded')
  assert.match(`${res.stdout}\n${res.stderr}`, /BUDGET EXCEEDED/)
})

test('BUG-311: test runner fails loud when all tests are skipped or todo (0 passing)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-bug311-runner-'))
  try {
    const skippedFile = join(dir, 'all-skipped.test.ts')
    writeFileSync(skippedFile, [
      "import test from 'node:test'",
      "test.skip('skipped 1', () => {})",
      "test.skip('skipped 2', () => {})",
    ].join('\n'))
    const skippedRes = spawnSync(process.execPath, [RUNNER, skippedFile], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(skippedRes.status, 0, `all-skipped must fail loud, got exit 0:\n${skippedRes.stdout}`)
    assert.match(`${skippedRes.stdout}\n${skippedRes.stderr}`, /skipped 2/)
    assert.match(`${skippedRes.stdout}\n${skippedRes.stderr}`, /0 passing/)

    const todoFile = join(dir, 'all-todo.test.ts')
    writeFileSync(todoFile, [
      "import test from 'node:test'",
      "test.todo('todo 1')",
      "test.todo('todo 2')",
    ].join('\n'))
    const todoRes = spawnSync(process.execPath, [RUNNER, todoFile], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(todoRes.status, 0, `all-todo must fail loud, got exit 0:\n${todoRes.stdout}`)
    assert.match(`${todoRes.stdout}\n${todoRes.stderr}`, /todo 2/)
    assert.match(`${todoRes.stdout}\n${todoRes.stderr}`, /0 passing/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('BUG-311: xfail rejects empty or whitespace-only expectError instead of swallowing unrelated crashes', () => {
  const xfailUrl = pathToFileURL(join(REPO_ROOT, 'tests', 'helpers', 'xfail.ts')).href
  const script = `
    import assert from 'node:assert/strict'
    const { evaluateKnownBug, knownBug } = await import(${JSON.stringify(xfailUrl)})
    await assert.rejects(
      () => evaluateKnownBug('BUG-999', () => { throw new TypeError('completely unrelated crash') }, { expectError: '' }),
      /expectError|non-empty|非空/i,
    )
    await assert.rejects(
      () => evaluateKnownBug('BUG-999', () => { throw new TypeError('completely unrelated crash') }, { expectError: '   \\t\\n' }),
      /expectError|non-empty|非空/i,
    )
    assert.throws(
      () => knownBug('BUG-999', { expectError: '' }, () => {}),
      /expectError|non-empty|非空/i,
    )
    assert.throws(
      () => knownBug('BUG-999', { expectError: '   ' }, () => {}),
      /expectError|non-empty|非空/i,
    )
  `
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr || res.stdout)
})
