import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { moduleSpecifiers } from '../../checks/module-specifiers.ts'
import { scanKnownBugs } from '../../checks/test-architecture.ts'
import { computeVerificationSourceDigest } from '../../checks/verification-current.ts'
import { verifyAgentNotes } from '../../checks/agent-notes.ts'
import { verifyBacklog } from '../../checks/backlog.ts'

test('BUG-221: scanKnownBugs tracks named import aliases and namespace imports of knownBug', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-221-'))
  try {
    mkdirSync(join(root, 'tests'), { recursive: true })
    writeFileSync(join(root, 'tests', 'alias.unit.test.ts'), [
      `import { knownBug as kb } from '../helpers/xfail.ts'`,
      `import * as xf from '../helpers/xfail.ts'`,
      `kb('BUG-999', () => {})`,
      `xf.knownBug('BUG-998', () => {})`,
    ].join('\n'))
    const refs = scanKnownBugs(root).map((r) => r.bugId).sort()
    assert.deepEqual(refs, ['BUG-998', 'BUG-999'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-222: computeVerificationSourceDigest includes packages/*/src/lib while skipping generated lib/', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-222-'))
  try {
    mkdirSync(join(root, 'packages/pkg/src/lib'), { recursive: true })
    mkdirSync(join(root, 'packages/pkg/lib'), { recursive: true })
    writeFileSync(join(root, 'packages/pkg/src/index.ts'), 'export const a = 1\n')
    const base = computeVerificationSourceDigest(root)
    writeFileSync(join(root, 'packages/pkg/lib/generated.js'), 'export const g = 1\n')
    assert.equal(computeVerificationSourceDigest(root), base, 'generated packages/pkg/lib must stay skipped')
    writeFileSync(join(root, 'packages/pkg/src/lib/extra-source.ts'), 'export const s = 2\n')
    assert.notEqual(computeVerificationSourceDigest(root), base, 'src/lib source file must change digest')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-223: moduleSpecifiers detects dynamic import and require with block comments before paren', () => {
  assert.deepEqual(moduleSpecifiers(`import/* comment */("left-pad")`), ['left-pad'])
  assert.deepEqual(moduleSpecifiers(`require/* comment */('fs')`), ['fs'])
  assert.deepEqual(moduleSpecifiers(`import // note\n("pkg-a")`), ['pkg-a'])
})

test('BUG-224: verifyBacklog reports missing bug-index markers instead of silently disabling the check', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-224-'))
  try {
    mkdirSync(join(root, '_backlog/bugs'), { recursive: true })
    writeFileSync(join(root, '_backlog/bugs/README.md'), '# bugs\nNo markers here.\n')
    const result = verifyBacklog({ root })
    assert.ok(result.problems.some((p: string) => p.includes('bug-index:start')), `expected missing marker error, got ${JSON.stringify(result.problems)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-225: hygiene forbids force-added files under _dist/', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-225-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: root })
    mkdirSync(join(root, '_dist'), { recursive: true })
    writeFileSync(join(root, '_dist/force-added.txt'), 'oops\n')
    spawnSync('git', ['add', '-f', '_dist/force-added.txt'], { cwd: root })
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { verifyTrackedHygiene } from ${JSON.stringify(join(process.cwd(), 'checks/hygiene.ts'))};
      const res = verifyTrackedHygiene({ root: ${JSON.stringify(root)} });
      console.log(JSON.stringify(res));
    `], { encoding: 'utf8' })
    const res = JSON.parse(r.stdout)
    assert.ok(res.problems.some((p: string) => p.includes('_dist/force-added.txt')), JSON.stringify(res))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-226: verifyAgentNotes rejects required sections hidden inside ~~~ tilde fences', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-226-'))
  try {
    mkdirSync(join(root, 'notes/implemented/process'), { recursive: true })
    writeFileSync(join(root, 'notes/implemented/process/2026-12-23-tilde.md'), [
      '# Agent Note: Tilde fence check',
      '',
      'Status: implemented',
      '',
      '## Problem',
      'Problem text.',
      '~~~md',
      '## Decision',
      'Hidden inside tilde fence.',
      '~~~',
      '## Consequences',
      'Consequences text.',
    ].join('\n'))
    const result = verifyAgentNotes(root)
    assert.ok(result.errors.some((e: string) => e.includes('## Decision')), JSON.stringify(result.errors))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-227: run-tests exits non-zero when target glob matches 0 tests', () => {
  const r = spawnSync(process.execPath, ['tools/run-tests.ts', 'tests/does-not-exist/*.test.ts'], { encoding: 'utf8' })
  assert.notEqual(r.status, 0, 'expected non-zero exit when 0 tests match')
})

test('BUG-228: checkTestNaming validates .test.ts files inside tests/helpers/', () => {
  const root = mkdtempSync(join(tmpdir(), 'gate-228-'))
  try {
    mkdirSync(join(root, 'tests/helpers'), { recursive: true })
    const target = join(process.cwd(), 'tests/helpers/tmp-untagged-check.test.ts')
    writeFileSync(target, 'export const noop = 1\n')
    try {
      const r = spawnSync(process.execPath, ['checks/verify.ts'], { encoding: 'utf8' })
      assert.notEqual(r.status, 0)
      assert.match(`${r.stdout}\n${r.stderr}`, /tmp-untagged-check\.test\.ts/)
    } finally {
      rmSync(target, { force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
