import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { walkTsFiles } from '../../checks/lib/shared-fs.ts'
import { formatKnownBugDiagnostic } from '../helpers/xfail.ts'
import { verifyTestArchitecture } from '../../checks/rules/test-architecture.ts'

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
    for (const dir of ['tests/repro', 'tests/helpers/hunt2', '_backlog/repro', '_backlog/bugs/_repro']) {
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
    writeFileSync(
      join(root, 'tests/engine/wave99-feature.contract.test.ts'),
      "export const ok = true\n",
    )
    writeFileSync(
      join(root, 'tests/engine/phase9-feature.contract.test.ts'),
      "export const ok = true\n",
    )
    // Prefix-bypassed wave/hunt/hardening names must also be rejected.
    writeFileSync(join(root, 'tests/engine/e2e-hunt-bypass.contract.test.ts'), 'export const bad = true\n')
    writeFileSync(join(root, 'tests/engine/w4-bypass.contract.test.ts'), 'export const bad = true\n')
    writeFileSync(join(root, 'tests/engine/workflow-wave2-bypass.contract.test.ts'), 'export const bad = true\n')
    writeFileSync(join(root, 'tests/engine/core-hardening.contract.test.ts'), 'export const bad = true\n')
    // Genuine domain name must NOT trigger a naming violation.
    writeFileSync(join(root, 'tests/engine/bug-circuit-breaker.contract.test.ts'), 'export const domain = true\n')

    const result = verifyTestArchitecture(root)
    assert.deepEqual(result.forbiddenReproDirs, ['tests/repro', 'tests/helpers/hunt2', '_backlog/repro', '_backlog/bugs/_repro'])
    assert.deepEqual(result.staleXfailBugIds, ['BUG-025'])
    assert.ok(result.problems.some((p) => p.includes('tests/repro')))
    assert.ok(result.problems.some((p) => p.includes('tests/helpers/hunt2')))
    assert.ok(result.problems.some((p) => p.includes('_backlog/repro')))
    assert.ok(result.problems.some((p) => p.includes('_backlog/bugs/_repro')))
    assert.ok(result.problems.some((p) => p.includes('BUG-025') && p.includes('不在活跃区')))
    assert.ok(result.problems.some((p) => p.includes('hunt-new.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('v7-feature.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('wave99-feature.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('phase9-feature.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('e2e-hunt-bypass.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('w4-bypass.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('workflow-wave2-bypass.contract.test.ts')))
    assert.ok(result.problems.some((p) => p.includes('core-hardening.contract.test.ts')))
    assert.equal(result.problems.some((p) => p.includes('bug-circuit-breaker.contract.test.ts')), false)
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

test('AST knownBug scan catches type-asserted, optional-chained, .call, dynamic import, and concatenated IDs', () => {
  const root = tempRepo()
  try {
    writeFileSync(
      join(root, 'tests/engine/ast-bypass.contract.test.ts'),
      [
        "import * as xfh from '../helpers/xfail.ts'",
        "import { knownBug } from '../helpers/xfail.ts'",
        "(knownBug as any)('BUG-025', { expectError: /x/ }, () => { throw new Error('x') })",
        "xfh.knownBug?.('BUG-026', { expectError: /x/ }, () => { throw new Error('x') })",
        "knownBug.call(null, 'BUG-027', { expectError: /x/ }, () => { throw new Error('x') })",
        "const dynMod = await import('../helpers/xfail.ts')",
        "dynMod.knownBug('BUG-028', { expectError: /x/ }, () => { throw new Error('x') })",
        "knownBug('BUG-' + '029', { expectError: /x/ }, () => { throw new Error('x') })",
      ].join('\n'),
    )
    const result = verifyTestArchitecture(root)
    assert.deepEqual(
      result.staleXfailBugIds,
      ['BUG-025', 'BUG-026', 'BUG-027', 'BUG-028', 'BUG-029'],
    )
    assert.equal(result.xfailCount, 5)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('interrogate regression: catches export*as ns, Reflect.apply, .bind, .then, .js->.ts, query suffix, obj wrapper, and ignores local unrelated knownBug', () => {
  const root = tempRepo()
  try {
    writeFileSync(join(root, 'tests/helpers/ns.ts'), "export * as xfailNs from './xfail.ts'\n")
    writeFileSync(join(root, 'tests/helpers/reexp.ts'), "import { knownBug as k } from './xfail.ts'\nconst k2 = k\nexport { k2 as kb }\n")
    writeFileSync(
      join(root, 'tests/engine/clean.contract.test.ts'),
      'function knownBug(x: string) { return x }\nknownBug(String(1))\n',
    )
    writeFileSync(
      join(root, 'tests/engine/bypass-v2.contract.test.ts'),
      [
        "import { xfailNs } from '../helpers/ns.ts'",
        "import { kb } from '../helpers/reexp.js'",
        "import { knownBug } from '../helpers/xfail.ts?v=1'",
        "const obj = { knownBug }",
        "obj['knownBug']('BUG-025', { expectError: /x/ }, () => {})",
        "Reflect.apply(knownBug, undefined, ['BUG-026', { expectError: /x/ }, () => {}])",
        "const bound = knownBug.bind(null, 'BUG-027'); bound({ expectError: /x/ }, () => {})",
        "await import('../helpers/xfail.ts').then((m) => m.knownBug('BUG-028', { expectError: /x/ }, () => {}))",
        "xfailNs.knownBug('BUG-029', { expectError: /x/ }, () => {})",
        "kb('BUG-030', { expectError: /x/ }, () => {})",
      ].join('\n'),
    )
    const result = verifyTestArchitecture(root)
    assert.deepEqual(result.staleXfailBugIds, ['BUG-025', 'BUG-026', 'BUG-027', 'BUG-028', 'BUG-029', 'BUG-030'])
    assert.equal(result.problems.some((p) => p.includes('clean.contract.test.ts')), false, JSON.stringify(result.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('interrogate regression: shared-fs scans nested src/runtime and symlinks while skipping root runtime/', () => {
  const root = tempRepo()
  try {
    mkdirSync(join(root, 'runtime'), { recursive: true })
    mkdirSync(join(root, 'packages/pkg/src/runtime'), { recursive: true })
    mkdirSync(join(root, 'packages/pkg/src/linked-dir'), { recursive: true })
    writeFileSync(join(root, 'runtime/ignored.ts'), 'export const skip = true\n')
    writeFileSync(join(root, 'packages/pkg/src/runtime/nested.ts'), 'export const keep = true\n')
    writeFileSync(join(root, 'packages/pkg/src/linked-dir/target.ts'), 'export const linked = true\n')
    const ext = mkdtempSync(join(tmpdir(), 'deals-sym-fs-'))
    try {
      writeFileSync(join(ext, 'sym.ts'), 'export const sym = true\n')
      symlinkSync(join(ext, 'sym.ts'), join(root, 'packages/pkg/src/sym.ts'))
      const found = walkTsFiles(root, root).map((p) => p.slice(root.length + 1).replaceAll('\\', '/'))
      assert.ok(found.includes('packages/pkg/src/runtime/nested.ts'), JSON.stringify(found))
      assert.ok(found.includes('packages/pkg/src/sym.ts'), JSON.stringify(found))
      assert.equal(found.includes('runtime/ignored.ts'), false, JSON.stringify(found))
    } finally {
      rmSync(ext, { recursive: true, force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('no-raw-sleep-in-probes rejects timers/promises, sleep(), and delay Promises while allowing wait-for.ts and reject timeouts', () => {
  const root = tempRepo()
  try {
    mkdirSync(join(root, 'probes/shared'), { recursive: true })
    mkdirSync(join(root, 'probes/browser'), { recursive: true })
    writeFileSync(
      join(root, 'probes/shared/wait-for.ts'),
      "import { setTimeout as sleep } from 'node:timers/promises'\nexport async function pause(ms: number) { await sleep(ms) }\n",
    )
    writeFileSync(
      join(root, 'probes/browser/timeout-guard.ts'),
      "export function withTimeout(ms: number) { return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)) }\n",
    )
    writeFileSync(
      join(root, 'probes/browser/bad-import.ts'),
      "import { setTimeout as sleep } from 'node:timers/promises'\nawait sleep(100)\n",
    )
    writeFileSync(
      join(root, 'probes/browser/bad-delay.ts'),
      "await new Promise((r) => setTimeout(r, 250))\n",
    )
    const result = verifyTestArchitecture(root)
    assert.equal(result.problems.some((p) => p.startsWith('probes/shared/wait-for.ts:')), false, JSON.stringify(result.problems))
    assert.equal(result.problems.some((p) => p.startsWith('probes/browser/timeout-guard.ts:')), false, JSON.stringify(result.problems))
    assert.ok(result.problems.some((p) => p.startsWith('probes/browser/bad-import.ts:') && p.includes('probes/shared/wait-for.ts')), JSON.stringify(result.problems))
    assert.ok(result.problems.some((p) => p.startsWith('probes/browser/bad-delay.ts:') && p.includes('probes/shared/wait-for.ts')), JSON.stringify(result.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('tests-explicit-any per-file ratchet blocks explicit any in new test files and increases in legacy files', () => {
  const root = tempRepo()
  try {
    mkdirSync(join(root, 'checks/rules'), { recursive: true })
    writeFileSync(
      join(root, 'checks/rules/tests-explicit-any-ratchet.json'),
      JSON.stringify({ schema: 1, files: { 'tests/engine/legacy.contract.test.ts': 1 } }),
    )
    writeFileSync(join(root, 'tests/engine/legacy.contract.test.ts'), 'export const a: any = 1\n')
    writeFileSync(join(root, 'tests/engine/clean.contract.test.ts'), 'export const b: number = 1\n')
    assert.deepEqual(verifyTestArchitecture(root).problems, [])

    writeFileSync(join(root, 'tests/engine/new-bad.contract.test.ts'), 'export const c = (x: any) => x\n')
    const newBad = verifyTestArchitecture(root)
    assert.ok(newBad.problems.some((p) => p.includes('new-bad.contract.test.ts') && p.includes('tests-explicit-any-ratchet')), JSON.stringify(newBad.problems))

    rmSync(join(root, 'tests/engine/new-bad.contract.test.ts'))
    writeFileSync(join(root, 'tests/engine/legacy.contract.test.ts'), 'export const a: any = 1\nexport const b: any = 2\n')
    const legacyGrow = verifyTestArchitecture(root)
    assert.ok(legacyGrow.problems.some((p) => p.includes('legacy.contract.test.ts') && p.includes('tests-explicit-any-ratchet')), JSON.stringify(legacyGrow.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
