import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const REPO_ROOT = join(import.meta.dirname, '..', '..')

function runVerifyCli(args: readonly string[]) {
  return spawnSync(process.execPath, ['checks/verify.ts', ...args], { cwd: REPO_ROOT, encoding: 'utf8' })
}

test('verify CLI --only runs just the named rule subset and reports the scoped run', () => {
  const result = runVerifyCli(['--only=private-paths'])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /verify: ok — only: private-paths/)
})

test('verify CLI --only rejects an unknown rule name and never falls back to a full run', () => {
  for (const args of [
    ['--only=no-such-rule'],
    ['--only=private-paths,no-such-rule'],
    ['--only=PRIVATE-PATHS'],
  ]) {
    const result = runVerifyCli(args)
    assert.notEqual(result.status, 0, `${args.join(' ')} must fail closed`)
    assert.match(result.stderr, /未知的 --only 规则名/)
    assert.doesNotMatch(result.stdout, /verify: ok/)
  }
})

test('verify CLI --only rejects duplicate rule names', () => {
  const result = runVerifyCli(['--only=private-paths,private-paths'])
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /不能重复/)
  assert.doesNotMatch(result.stdout, /verify: ok/)
})

test('verify CLI --only rejects an empty rule list', () => {
  for (const args of [['--only='], ['--only= , '], ['--only=private-paths,'], ['--only'], ['--only=private-paths', '--only=private-paths']]) {
    const result = runVerifyCli(args)
    assert.notEqual(result.status, 0, `${args.join(' ')} must fail closed`)
    assert.match(result.stderr, /--only/)
    assert.doesNotMatch(result.stdout, /verify: ok/)
  }
})

test('runVerify with only does not run the rules outside the subset', async () => {
  const { runVerify } = await import('../../checks/verify.ts')
  const root = mkdtempSync(join(tmpdir(), 'deals-verify-only-'))
  try {
    const scoped = await runVerify(root, { only: ['private-paths'] })
    assert.deepEqual(scoped.problems, [])
    const other = await runVerify(root, { only: ['bundle'] })
    assert.ok(other.problems.length > 0, 'an empty root must still trip the rules that were asked for')
    await assert.rejects(() => runVerify(root, { only: [] }), /only/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
