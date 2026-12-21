import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const RUNNER = join(REPO_ROOT, 'tools', 'run-tests.ts')

function childEnv(overrides: Record<string, string>) {
  const { NODE_TEST_CONTEXT: _omit, ...baseEnv } = process.env
  return { ...baseEnv, ...overrides }
}

test('test runner emits health telemetry line and exits 0 within budget', () => {
  const res = spawnSync(
    process.execPath,
    [RUNNER, 'tests/engine/money.test.ts'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    },
  )
  assert.equal(res.status, 0, `expected exit 0, got ${res.status}:\n${res.stdout}\n${res.stderr}`)
  assert.match(res.stdout, /health: tests 5\/5 \(.* \| xfail 0/)
})

test('test runner fails loud when wall-clock exceeds DEALS_TEST_WALL_BUDGET_MS', () => {
  const res = spawnSync(
    process.execPath,
    [RUNNER, 'tests/engine/money.test.ts'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '1' }),
    },
  )
  assert.notEqual(res.status, 0, 'expected non-zero exit when budget is exceeded')
  assert.match(`${res.stdout}\n${res.stderr}`, /BUDGET EXCEEDED/)
})
