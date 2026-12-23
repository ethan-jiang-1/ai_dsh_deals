import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { moduleSpecifiers } from '../../checks/module-specifiers.ts'
import { scanKnownBugs, verifyTestArchitecture } from '../../checks/test-architecture.ts'
import { computeVerificationSourceDigest, verifyCurrentVerification } from '../../checks/verification-current.ts'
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
  // 在快照副本里验证，避免向真实仓写入临时 .test.ts 与并发跑 verify 的 repro 撞车（曾在 BUG-147 repro 的工作树基线里出现 tmp-untagged-check.test.ts）
  const temp = snapshotRepoForVerify()
  try {
    const target = join(temp, 'tests/helpers/tmp-untagged-check.test.ts')
    writeFileSync(target, 'export const noop = 1\n')
    const r = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8' })
    assert.notEqual(r.status, 0, 'expected verify to reject an untagged .test.ts inside tests/helpers/')
    assert.match(`${r.stdout}\n${r.stderr}`, /tmp-untagged-check\.test\.ts/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

function snapshotRepoForVerify(): string {
  const repoRoot = process.cwd()
  const temp = mkdtempSync(join(tmpdir(), 'deals-gate-verify-'))
  const skipped = new Set(['.git', 'node_modules', '.pnpm-store', '_dist', 'snapshots', 'dist', 'coverage', '.cache', '.vite'])
  cpSync(repoRoot, temp, {
    recursive: true,
    filter: (source) => {
      const rel = relative(repoRoot, source).split(sep).join('/')
      if (rel === '') return true
      const parts = rel.split('/')
      if (parts.some((part) => skipped.has(part))) return false
      if (/^(?:packages\/[^/]+\/lib|probes\/[^/]+\/lib|lib)(?:\/|$)/.test(rel)) return false
      if (rel.startsWith('runtime/') && rel !== 'runtime/README.md') return false
      return !/\.(?:tsbuildinfo|log|cpuprofile|heapprofile|tgz)$/.test(rel)
    },
  })
  symlinkSync(join(repoRoot, 'node_modules'), join(temp, 'node_modules'))
  return temp
}

test('BUG-303: verify, test-architecture, and verification-current scan nested src/lib and tests/lib', () => {
  const archRoot = mkdtempSync(join(tmpdir(), 'gate-303-arch-'))
  try {
    mkdirSync(join(archRoot, 'tests/lib'), { recursive: true })
    mkdirSync(join(archRoot, '_backlog/bugs'), { recursive: true })
    writeFileSync(
      join(archRoot, 'tests/lib/stale-xfail.test.ts'),
      "import { knownBug } from '../helpers/xfail.ts'\nknownBug('BUG-999', { expectError: /x/ }, () => { throw new Error('x') })\n",
    )
    const arch = verifyTestArchitecture(archRoot)
    assert.deepEqual(arch.staleXfailBugIds, ['BUG-999'], JSON.stringify(arch))

    mkdirSync(join(archRoot, 'docs/verification'), { recursive: true })
    writeFileSync(
      join(archRoot, 'docs/verification/current-verification.json'),
      JSON.stringify({
        schema: 2,
        command: 'pnpm check:full',
        exit: 0,
        verifiedAt: '2026-12-23',
        sourceDigest: '0'.repeat(64),
        counts: { tests: 1, pass: 1, fail: 0, xfail: 1, bugs: 0, activeBugs: 0, notes: 0, issues: 0, methods: 0, contractRows: 0, gateNegative: 0, testFiles: 0 },
      }),
    )
    const cv = verifyCurrentVerification(archRoot, { bugs: 0, notes: 0, issues: 0, methods: 0, contractRows: 0, xfail: 1 })
    assert.ok(
      cv.problems.some((p) => p.includes('testFiles=0') && p.includes('1')),
      `expected testFiles to count tests/lib/*.test.ts, got: ${JSON.stringify(cv.problems)}`,
    )
  } finally {
    rmSync(archRoot, { recursive: true, force: true })
  }

  const temp = snapshotRepoForVerify()
  try {
    mkdirSync(join(temp, 'packages/dsh-deals-butler/src/lib'), { recursive: true })
    writeFileSync(join(temp, 'packages/dsh-deals-butler/src/lib/sneaky.js'), 'export const x = 1\n')
    const r = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8' })
    const out = `${r.stdout}\n${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /src\/lib\/sneaky\.js/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-305: verify rejects client node: imports, .mts external imports, interpolated templates, getBuiltinModule, and aliased createRequire', () => {
  const temp = snapshotRepoForVerify()
  try {
    writeFileSync(
      join(temp, 'packages/dsh-deals-butler/src/client/bad-node.ts'),
      "import 'node:child_process'\n",
    )
    writeFileSync(
      join(temp, 'packages/dsh-deals-butler/src/host/bad-mts.mts'),
      "import 'left-pad'\n",
    )
    writeFileSync(
      join(temp, 'packages/dsh-deals-butler/src/host/bad-dyn.ts'),
      [
        "export const a = process.getBuiltinModule('child_process')",
        'export const b = () => import(`left-${""}pad`)',
        "import { createRequire } from 'node:module'",
        'const req = createRequire(import.meta.url)',
        "export const c = req('evil-pkg')",
      ].join('\n'),
    )
    const r = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8' })
    const out = `${r.stdout}\n${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /bad-node\.ts.*node:child_process/)
    assert.match(out, /bad-mts\.mts.*left-pad/)
    assert.match(out, /bad-dyn\.ts.*child_process/)
    assert.match(out, /bad-dyn\.ts.*left-\$\{""\}pad/)
    assert.match(out, /bad-dyn\.ts.*evil-pkg/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-307: verify rejects dsh-tool-exec/tool-code/cua_run_code in preset and validates conditional exports objects recursively', () => {
  const temp = snapshotRepoForVerify()
  try {
    const presetFile = join(temp, 'packages/dsh-deals-butler/presets/deals.patch.yml')
    const preset = readFileSync(presetFile, 'utf8')
    writeFileSync(
      presetFile,
      preset.replace(
        "          - id: tool-ask-user\n            name: '@deepseek-ai/dsh-tool-ask-user'",
        [
          "          - id: tool-ask-user",
          "            name: '@deepseek-ai/dsh-tool-ask-user'",
          "          - id: exec-sneak",
          "            name: '@deepseek-ai/dsh-tool-exec'",
          "          - id: code-sneak",
          "            name: 'cua_run_code'",
        ].join('\n'),
      ),
    )
    const pkgFile = join(temp, 'packages/dsh-deals-butler/package.json')
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'))
    pkg.exports['./conditional'] = { import: './lib/nonexistent.js', default: './does-not-exist.ts' }
    writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`)

    const r = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8' })
    const out = `${r.stdout}\n${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /dsh-tool-exec/)
    assert.match(out, /cua_run_code/)
    assert.match(out, /exports\['\.\/conditional\.import'\]/)
    assert.match(out, /exports\['\.\/conditional\.default'\]/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
