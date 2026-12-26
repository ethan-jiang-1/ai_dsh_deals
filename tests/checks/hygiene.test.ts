import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { verifyTrackedHygiene } from '../../checks/rules/hygiene.ts'

function git(root: any, args: any) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
}

function repoWith(files: any) {
  const root = mkdtempSync(join(tmpdir(), 'deals-hygiene-'))
  git(root, ['init', '-q'])
  git(root, ['config', 'user.email', 'test@example.invalid'])
  git(root, ['config', 'user.name', 'Test'])
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), 'x\n')
    git(root, ['add', '-f', file])
  }
  return root
}

test('tracked hygiene accepts ordinary source files', () => {
  const root = repoWith(['AGENTS.md', 'src/index.ts'])
  try {
    const result = verifyTrackedHygiene({ root })
    assert.equal(result.skipped, false)
    assert.deepEqual(result.problems, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('tracked hygiene rejects force-added dependencies, runtime state, logs and credentials', () => {
  const root = repoWith([
    'node_modules/left-pad/index.js',
    'packages/plugin/node_modules/x.js',
    'runtime/harness-home/token.txt',
    'debug.log',
    '.env.local',
    'secret.pem',
    'dist/app.js',
  ])
  try {
    const result = verifyTrackedHygiene({ root })
    assert.equal(result.skipped, false)
    assert.equal(result.problems.length, 7)
    assert.ok(result.problems.some((line) => line.includes('node_modules/left-pad')))
    assert.ok(result.problems.some((line) => line.includes('packages/plugin/node_modules')))
    assert.ok(result.problems.some((line) => line.includes('runtime/harness-home')))
    assert.ok(result.problems.some((line) => line.includes('debug.log')))
    assert.ok(result.problems.some((line) => line.includes('.env.local')))
    assert.ok(result.problems.some((line) => line.includes('secret.pem')))
    assert.ok(result.problems.some((line) => line.includes('dist/app.js')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('tracked hygiene allows runtime/README.md and skips outside git', () => {
  const root = repoWith(['runtime/README.md'])
  try {
    assert.deepEqual(verifyTrackedHygiene({ root }).problems, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  const outside = mkdtempSync(join(tmpdir(), 'deals-hygiene-nogit-'))
  try {
    assert.equal(verifyTrackedHygiene({ root: outside }).skipped, true)
  } finally {
    rmSync(outside, { recursive: true, force: true })
  }
})

test('BUG-310: tracked hygiene rejects credentials yaml, inherited model patch, lib source maps, and uppercase extensions', () => {
  const forbidden = [
    '.credentials.yaml',
    'inherited-model.patch.yml',
    'lib/x.js.map',
    'packages/dsh-deals-butler/lib/index.d.ts.map',
    'SECRET.PEM',
    'APP.LOG',
    'OUT.TGZ',
    'PRIVATE.KEY',
    '.ENV.LOCAL',
  ]
  const root = repoWith(forbidden)
  try {
    const result = verifyTrackedHygiene({ root })
    assert.equal(result.skipped, false)
    for (const file of forbidden) {
      assert.ok(
        result.problems.some((line) => line.startsWith(`${file}:`)),
        `expected hygiene to reject ${file}, got: ${JSON.stringify(result.problems)}`,
      )
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('tracked hygiene allows only the synthetic deals-workspace for CSV/XLSX data files', () => {
  const root = repoWith([
    'deals-workspace/生意管家/销售/商机表.csv',
    'tests/fixtures/真实客户名单.csv',
    'notes/secret-ledger.xlsx',
  ])
  try {
    const result = verifyTrackedHygiene({ root })
    assert.equal(result.problems.length, 2)
    assert.ok(result.problems.some((line) => line.startsWith('tests/fixtures/真实客户名单.csv:')))
    assert.ok(result.problems.some((line) => line.startsWith('notes/secret-ledger.xlsx:')))
    assert.equal(result.problems.some((line) => line.startsWith('deals-workspace/')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
