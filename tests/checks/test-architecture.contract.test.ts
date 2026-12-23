import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { formatKnownBugDiagnostic } from '../helpers/xfail.ts'
import { verifyTestArchitecture } from '../../checks/test-architecture.ts'

function tempRepo() {
  const root = mkdtempSync(join(tmpdir(), 'deals-test-arch-'))
  for (const dir of ['_backlog/bugs', '_backlog/_archived/fixed_bugs', 'tests/engine', 'tests/helpers', 'probes']) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  return root
}

test('evaluateKnownBug returns xfail on expected failure, rejects wrong reason, XPASS, and invalid bug ids', () => {
  // Run in a subprocess so this file itself does not carry direct evaluateKnownBug() calls
  // that BUG-304's zero-exemption static scanner would flag against archived bug IDs.
  const xfailModule = join(process.cwd(), 'tests/helpers/xfail.ts')
  const script = `
    import assert from 'node:assert/strict'
    import { evaluateKnownBug } from ${JSON.stringify(xfailModule)}
    const xfail = await evaluateKnownBug(
      'BUG-108',
      () => { throw new Error('missing bundle falsely connected') },
      { expectError: /falsely connected/ },
    )
    assert.equal(xfail.status, 'xfail')
    assert.equal(xfail.bugId, 'BUG-108')

    const strXfail = await evaluateKnownBug(
      'BUG-109',
      async () => { throw new Error('state frozen after toggle failure') },
      { expectError: 'state frozen' },
    )
    assert.equal(strXfail.status, 'xfail')

    await assert.rejects(
      () => evaluateKnownBug('BUG-108', () => 'now fixed', { expectError: /boom/ }),
      /XPASS BUG-108/,
    )
    await assert.rejects(
      () => evaluateKnownBug('BUG-108', () => { throw new Error('setup crash') }, { expectError: /falsely connected/ }),
      /wrong reason|不匹配/,
    )
    await assert.rejects(
      () => evaluateKnownBug('not-a-bug', () => { throw new Error('boom') }, { expectError: /boom/ }),
      /BUG-/,
    )
    await assert.rejects(
      () => evaluateKnownBug('BUG-108', () => { throw new Error('boom') }, {}),
      /expectError/,
    )
  `
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`)
})

test('knownBug diagnostics keep the failure reason beyond the first line', () => {
  const text = formatKnownBugDiagnostic('BUG-108', 'first line\nsecond line that explains the real failure')
  assert.match(text, /first line/)
  assert.match(text, /second line that explains the real failure/)
})

test('verifyTestArchitecture passes a clean repository and allows knownBug only for active bugs', () => {
  const root = tempRepo()
  try {
    writeFileSync(join(root, '_backlog/bugs/BUG-201-active.md'), '---\nstatus: 排查中\nseverity: P1\nopened: 2026-12-22\nsource: contract\n---\n')
    writeFileSync(
      join(root, 'tests/engine/sample.contract.test.ts'),
      [
        "import { knownBug } from '../helpers/xfail.ts'",
        "knownBug('BUG-201', { expectError: /boom/ }, () => { throw new Error('boom') })",
        "// knownBug('BUG-999', () => {})",
        "/* knownBug('BUG-998', () => {}) */",
      ].join('\n'),
    )
    const result = verifyTestArchitecture(root)
    assert.deepEqual(result.problems, [])
    assert.equal(result.xfailCount, 1)
    assert.deepEqual(result.xfailBugIds, ['BUG-201'])
    assert.deepEqual(result.staleXfailBugIds, [])
    assert.deepEqual(result.forbiddenReproDirs, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('verifyTestArchitecture rejects forbidden repro dirs, stale knownBug references, and new batch-named test files', () => {
  const root = tempRepo()
  try {
    for (const dir of ['tests/repro', '_backlog/repro', '_backlog/bugs/_repro']) {
      mkdirSync(join(root, dir), { recursive: true })
    }
    writeFileSync(join(root, '_backlog/_archived/fixed_bugs/BUG-025-old.md'), '---\nstatus: 已修\nseverity: P0\nopened: 2026-12-20\nsource: e2e\n---\n')
    writeFileSync(
      join(root, 'tests/engine/hunt-new.contract.test.ts'),
      "knownBug('BUG-025', () => { throw new Error('still failing') })\n",
    )
    writeFileSync(
      join(root, 'tests/engine/v7-feature.contract.test.ts'),
      "export const ok = true\n",
    )
    // Grandfathered legacy batch-named file must NOT trigger a naming violation.
    writeFileSync(join(root, 'tests/engine/bugfix.contract.test.ts'), 'export const legacy = true\n')

    const result = verifyTestArchitecture(root)
    assert.deepEqual(result.forbiddenReproDirs, ['tests/repro', '_backlog/repro', '_backlog/bugs/_repro'])
    assert.deepEqual(result.staleXfailBugIds, ['BUG-025'])
    assert.ok(result.problems.some((p) => p.includes('tests/repro')))
    assert.ok(result.problems.some((p) => p.includes('_backlog/repro')))
    assert.ok(result.problems.some((p) => p.includes('_backlog/bugs/_repro')))
    assert.ok(result.problems.some((p) => p.includes('BUG-025') && p.includes('不在活跃区')))
    assert.ok(result.problems.some((p) => p.includes('hunt-new.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('v7-feature.contract.test.ts')))
    assert.equal(result.problems.some((p) => p.includes('bugfix.contract.test.ts')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('verifyTestArchitecture detects expression-form and const-id knownBug bindings, and ignores quoted fixture text', () => {
  const root = tempRepo()
  try {
    writeFileSync(
      join(root, 'tests/engine/sample.contract.test.ts'),
      [
        "const BUG_ID = 'BUG-999'",
        "const expression = knownBug('BUG-999', () => { throw new Error('boom') })",
        "knownBug(BUG_ID, () => { throw new Error('boom') })",
        "const fixture = \"knownBug('BUG-998', () => {})\"",
        "knownBug(dynamicId, () => { throw new Error('boom') })",
      ].join('\n'),
    )
    const result = verifyTestArchitecture(root)
    assert.equal(result.xfailCount, 3)
    assert.deepEqual(result.xfailBugIds, ['BUG-999'])
    assert.deepEqual(result.staleXfailBugIds, ['BUG-999'])
    assert.ok(result.problems.some((problem) => problem.includes('BUG-999') && problem.includes('不在活跃区')))
    assert.ok(result.problems.some((problem) => problem.includes('无法静态解析')))
    assert.equal(result.problems.some((problem) => problem.includes('BUG-998')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-304: verifyTestArchitecture catches computed access, destructuring, re-export, and direct evaluateKnownBug', () => {
  const root = tempRepo()
  try {
    writeFileSync(
      join(root, 'tests/helpers/barrel.ts'),
      [
        "export { knownBug as myBug } from './xfail.ts'",
        "export * from './xfail.ts'",
      ].join('\n'),
    )
    writeFileSync(
      join(root, 'tests/engine/bypass.contract.test.ts'),
      [
        "import * as xfh from '../helpers/xfail.ts'",
        "import { myBug } from '../helpers/barrel.ts'",
        "import { evaluateKnownBug } from '../helpers/xfail.ts'",
        "xfh['knownBug']('BUG-025', { expectError: /x/ }, () => { throw new Error('x') })",
        'const { knownBug: kb } = xfh',
        "kb('BUG-026', { expectError: /x/ }, () => { throw new Error('x') })",
        "myBug('BUG-027', { expectError: /x/ }, () => { throw new Error('x') })",
        "evaluateKnownBug('BUG-028', () => { throw new Error('x') }, { expectError: /x/ })",
        "xfh['evaluateKnownBug']('BUG-029', () => { throw new Error('x') }, { expectError: /x/ })",
        'const { evaluateKnownBug: ekb } = xfh',
        "ekb('BUG-030', () => { throw new Error('x') }, { expectError: /x/ })",
      ].join('\n'),
    )
    const result = verifyTestArchitecture(root)
    assert.deepEqual(
      result.staleXfailBugIds,
      ['BUG-025', 'BUG-026', 'BUG-027', 'BUG-028', 'BUG-029', 'BUG-030'],
    )
    assert.equal(result.xfailCount, 6)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
