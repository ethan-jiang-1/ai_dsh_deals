#!/usr/bin/env node
/**
 * 13 — a newly added test file that does not use the required
 * `<subject>.<type>.test.ts` name (e.g. `tests/engine/new-thing.spec.ts`) is
 * invisible to checkTestNaming (it only iterates *.test.ts) and is also not
 * picked up by the pnpm test glob (tests/... only matches *.test.ts): verify
 * stays green and the test silently never runs.
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, verify } from './repro-common.ts'

const root = makeFixture('13-test-name-spec')
const file = join(root, 'tests', 'engine', 'new-thing.spec.ts')
writeFileSync(file, [
  "import test from 'node:test'",
  "import assert from 'node:assert/strict'",
  "test('new spec file would fail if it ran', () => { assert.equal(1, 2) })",
  '',
].join('\n'))
const v = verify(root)
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
console.log(`verify exit: ${v.status}; ${(v.stdout + v.stderr).trim().split('\n').slice(-1)[0]}`)
console.log('package test glob:', pkg.scripts.test)
console.log('new file ends with .test.ts:', file.endsWith('.test.ts'))
if (v.status === 0 && pkg.scripts.test.includes('tests/**/*.test.ts') && !file.endsWith('.test.ts')) {
  console.error('REPRO 13: tests/engine/new-thing.spec.ts (a failing test) passes verify and is excluded from the pnpm test glob')
  console.error('REPRO RESULT: exit 1 — bug reproduced (new test filename gate blind spot)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
