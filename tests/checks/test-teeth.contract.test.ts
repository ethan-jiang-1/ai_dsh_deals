import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  TEST_TEETH_MUTATIONS,
  classifyTestResult,
  mutateSource,
  runTestTeeth,
  type TestTeethMutation,
} from '../../checks/test-teeth.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('test-teeth manifest: ten distinct teeth whose source snippet occurs exactly once', () => {
  assert.equal(TEST_TEETH_MUTATIONS.length, 10)
  assert.equal(new Set(TEST_TEETH_MUTATIONS.map((mutation) => mutation.id)).size, 10)
  for (const mutation of TEST_TEETH_MUTATIONS) {
    const source = readFileSync(join(ROOT, mutation.file), 'utf8')
    assert.equal(source.split(mutation.find).length - 1, 1, `${mutation.id} must match exactly once`)
    assert.equal(existsSync(join(ROOT, mutation.testFile)), true, `${mutation.id} test file exists`)
    assert.notEqual(mutateSource(source, mutation), source, `${mutation.id} must change the source`)
  }
})

test('test-teeth mutation is fail-closed when the source snippet is missing or ambiguous', () => {
  const missing: TestTeethMutation = {
    id: 'missing',
    file: 'subject.ts',
    find: 'not-present',
    replace: 'x',
    testFile: 'subject.test.ts',
  }
  assert.throws(() => mutateSource('const x = 1\n', missing), /needs exactly one source match, found 0/)
  assert.throws(() => mutateSource('a a\n', { ...missing, find: 'a' }), /needs exactly one source match, found 2/)
})

test('runTestTeeth reports a killed and a surviving mutation, and restores source after both', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-test-teeth-'))
  try {
    const sourcePath = join(root, 'subject.ts')
    const testPath = join(root, 'subject.test.ts')
    const source = [
      'export function isAdult(age: number): boolean {',
      '  return age >= 18',
      '}',
      'export function isTeen(age: number): boolean {',
      '  return age < 18',
      '}',
      '',
    ].join('\n')
    const fixtureTest = [
      "import test from 'node:test'",
      "import assert from 'node:assert/strict'",
      "import { isAdult } from './subject.ts'",
      "test('adult boundary equals 18', () => {",
      '  assert.equal(isAdult(18), true)',
      '  assert.equal(isAdult(17), false)',
      '})',
      '',
    ].join('\n')
    writeFileSync(sourcePath, source)
    writeFileSync(testPath, fixtureTest)

    const killed: TestTeethMutation = {
      id: 'adult-boundary',
      file: 'subject.ts',
      find: 'age >= 18',
      replace: 'age > 18',
      testFile: 'subject.test.ts',
    }
    const survived: TestTeethMutation = {
      id: 'teen-boundary',
      file: 'subject.ts',
      find: 'age < 18',
      replace: 'age <= 18',
      testFile: 'subject.test.ts',
    }
    const outcome = runTestTeeth(root, [killed, survived])
    assert.deepEqual(outcome.killed, ['adult-boundary'])
    assert.deepEqual(outcome.survived, ['teen-boundary'])
    assert.deepEqual(outcome.errors, [])
    assert.equal(readFileSync(sourcePath, 'utf8'), source, 'source must be restored after each mutation')

    const missingOutcome = runTestTeeth(root, [{ ...killed, id: 'missing-snippet', find: 'not-present' }])
    assert.deepEqual(missingOutcome.killed, [])
    assert.deepEqual(missingOutcome.survived, [])
    assert.equal(missingOutcome.errors.length, 1)
    assert.equal(readFileSync(sourcePath, 'utf8'), source, 'source must be restored after an error')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('runTestTeeth refuses a red baseline and an empty manifest instead of scoring a false kill', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-test-teeth-'))
  try {
    writeFileSync(join(root, 'subject.ts'), 'export const value = 1\n')
    writeFileSync(
      join(root, 'subject.test.ts'),
      "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { value } from './subject.ts'\ntest('always red baseline', () => { assert.equal(value, 2) })\n",
    )
    const mutation: TestTeethMutation = {
      id: 'value-equality',
      file: 'subject.ts',
      find: 'value = 1',
      replace: 'value = 2',
      testFile: 'subject.test.ts',
    }
    const redBaseline = runTestTeeth(root, [mutation])
    assert.equal(redBaseline.killed.length, 0, 'a red baseline must never be counted as a kill')
    assert.equal(redBaseline.survived.length, 0)
    assert.equal(redBaseline.errors.length, 1)
    assert.match(redBaseline.errors[0]!, /baseline test run failed/)

    writeFileSync(join(root, 'subject.test.ts'), "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { value } from './subject.ts'\ntest('green baseline', () => { assert.equal(value, 1) })\n")
    const empty = runTestTeeth(root, [])
    assert.equal(empty.errors.length, 1)
    assert.equal(empty.killed.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('R3-余: status 1 loader failures are errors, not kills; timeout/signal are errors too', () => {
  const loaderVerdict = classifyTestResult({ status: 1, signal: null, stderr: 'SyntaxError: Unexpected token' })
  assert.equal(loaderVerdict.kind, 'error')
  assert.match(loaderVerdict.error ?? '', /loader failure.*SyntaxError: Unexpected token/)
  const loaderOnStdout = classifyTestResult({ status: 1, signal: null, stderr: '', stdout: 'SyntaxError [ERR_INVALID_TYPESCRIPT_SYNTAX]: Expression expected' })
  assert.equal(loaderOnStdout.kind, 'error')
  assert.match(loaderOnStdout.error ?? '', /loader failure/)
  assert.deepEqual(classifyTestResult({ status: 1, signal: null, stderr: 'normal assertion failure' }), { kind: 'killed' })
  assert.deepEqual(classifyTestResult({ status: 0, signal: null, stderr: '' }), { kind: 'survived' })
  assert.deepEqual(classifyTestResult({ status: null, signal: 'SIGTERM', stderr: '' }), {
    kind: 'error',
    error: 'ended without a pass/fail verdict (status null, signal SIGTERM)',
  })
})

test('R3-余: runTestTeeth does not score a mutated-source loader crash as killed', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-test-teeth-loader-'))
  try {
    writeFileSync(join(root, 'subject.ts'), 'export const value = 1\n')
    writeFileSync(
      join(root, 'subject.test.ts'),
      "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { value } from './subject.ts'\ntest('green baseline', () => { assert.equal(value, 1) })\n",
    )
    const mutation: TestTeethMutation = {
      id: 'syntax-break',
      file: 'subject.ts',
      find: 'value = 1',
      replace: 'value = (',
      testFile: 'subject.test.ts',
    }
    const outcome = runTestTeeth(root, [mutation])
    assert.deepEqual(outcome.killed, [])
    assert.deepEqual(outcome.survived, [])
    assert.equal(outcome.errors.length, 1)
    assert.match(outcome.errors[0]!, /loader failure|SyntaxError/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('R3-余: runTestTeeth reports a timeout/signal run as an error, not survived or killed', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-test-teeth-timeout-'))
  try {
    writeFileSync(join(root, 'subject.ts'), 'export const value = 1\n')
    writeFileSync(join(root, 'subject.test.ts'), '// baseline placeholder\n')
    const mutation: TestTeethMutation = {
      id: 'timeout-case',
      file: 'subject.ts',
      find: 'value = 1',
      replace: 'value = 2',
      testFile: 'subject.test.ts',
    }
    let calls = 0
    const outcome = runTestTeeth(root, [mutation], () => {
      calls += 1
      return calls === 1 ? { status: 0, signal: null, stderr: '' } : { status: null, signal: 'SIGTERM', stderr: '' }
    })
    assert.deepEqual(outcome.killed, [])
    assert.deepEqual(outcome.survived, [])
    assert.equal(outcome.errors.length, 1)
    assert.match(outcome.errors[0]!, /ended without a pass\/fail verdict.*SIGTERM/)
    assert.equal(readFileSync(join(root, 'subject.ts'), 'utf8'), 'export const value = 1\n')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
