import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { moduleSpecifiers } from '../../checks/lib/module-specifiers.ts'
import { isGeneratedLibPath } from '../../checks/lib/shared-fs.ts'
import { scanKnownBugs, verifyTestArchitecture } from '../../checks/rules/test-architecture.ts'
import { computeVerificationSourceDigest, verifyCurrentVerification } from '../../checks/rules/verification-current.ts'
import { verifyAgentNotes } from '../../checks/rules/agent-notes.ts'
import { verifyBacklog } from '../../checks/rules/backlog.ts'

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
      import { verifyTrackedHygiene } from ${JSON.stringify(join(process.cwd(), 'checks/rules/hygiene.ts'))};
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
  const r = spawnSync(process.execPath, ['tools/test/run-tests.ts', 'tests/does-not-exist/*.test.ts'], { encoding: 'utf8' })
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
      if (isGeneratedLibPath(rel)) return false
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


test('BUG-321: wf:check fails when a v2 workflow is dropped by loader validation (Layer-0 warnings reach the CLI)', () => {
  const temp = snapshotRepoForVerify()
  try {
    const wfPath = join(temp, 'packages', 'dsh-deals-butler', 'archetypes', '01-fixed-delivery', 'workflows', 'fixed-delivery-sow-audit', 'workflow.json')
    const wf = JSON.parse(readFileSync(wfPath, 'utf8')) as { limits: { maxTotalAgents: number } }
    wf.limits.maxTotalAgents = 9
    writeFileSync(wfPath, JSON.stringify(wf))
    const res = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(res.status, 0, 'wf:check must fail when a v2 workflow is dropped')
    assert.match(`${res.stdout}\n${res.stderr}`, /Layer 0 v2 工作流校验失败|Warnings/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-350: an unsupported workflow schemaVersion fails verify and wf:check instead of falling back to v1', () => {
  const temp = snapshotRepoForVerify()
  try {
    const wfPath = join(temp, 'packages', 'dsh-deals-butler', 'archetypes', '01-fixed-delivery', 'workflows', 'fixed-delivery-sow-audit', 'workflow.json')
    const wf = JSON.parse(readFileSync(wfPath, 'utf8')) as { schemaVersion: string }
    wf.schemaVersion = '2.0.1'
    writeFileSync(wfPath, JSON.stringify(wf))
    const verify = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(verify.status, 0)
    assert.match(`${verify.stdout}\n${verify.stderr}`, /schemaVersion 不受支持/)
    const cli = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(cli.status, 0)

    // explicit legacy 1.0.0 remains supported
    wf.schemaVersion = '1.0.0'
    writeFileSync(wfPath, JSON.stringify(wf))
    const legacyOk = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.equal(legacyOk.status, 0, legacyOk.stderr)

    // same schemaVersion bypass through the Layer 2 companion loader must also be rejected
    const compSrc = join(process.cwd(), 'packages', 'dsh-deals-companion-template', 'archetypes')
    const compCopy = mkdtempSync(join(tmpdir(), 'deals-comp-201-'))
    cpSync(compSrc, compCopy, { recursive: true })
    const compWfPath = join(compCopy, '_shared', 'workflows', 'wf-companion-med-compliance-audit', 'workflow.json')
    const compWf = JSON.parse(readFileSync(compWfPath, 'utf8')) as { schemaVersion: string }
    compWf.schemaVersion = '2.0.1'
    writeFileSync(compWfPath, JSON.stringify(compWf))
    try {
      const compRes = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check', '--companion', compCopy], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
      assert.notEqual(compRes.status, 0)
      assert.match(`${compRes.stdout}\n${compRes.stderr}`, /schemaVersion 不受支持/)
    } finally {
      rmSync(compCopy, { recursive: true, force: true })
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-349: wf:explain --companion prints replayable --companion commands', () => {
  const res = spawnSync(process.execPath, [
    'tools/deals/workflow-cli.ts', 'explain', 'wf-companion-med-compliance-audit',
    '--companion', 'packages/dsh-deals-companion-template/archetypes',
  ], { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /wf:check --companion /)
  assert.match(res.stdout, /wf:dry-run wf-companion-med-compliance-audit --companion /)

  // a companion path containing spaces must be shell-quoted so the printed replay command works
  const tmp = mkdtempSync(join(tmpdir(), 'deals space '))
  try {
    const comp = join(tmp, 'my companion')
    cpSync(join(process.cwd(), 'packages', 'dsh-deals-companion-template', 'archetypes'), comp, { recursive: true })
    const spaced = spawnSync(process.execPath, [
      'tools/deals/workflow-cli.ts', 'explain', 'wf-companion-med-compliance-audit', '--companion', comp,
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 })
    assert.equal(spaced.status, 0, spaced.stderr)
    assert.ok(spaced.stdout.includes("--companion '"), spaced.stdout)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-353: wf:check rejects unknown flags and a --companion without a value', () => {
  const unknown = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check', '--compnion', 'packages/dsh-deals-companion-template/archetypes'], { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 })
  assert.notEqual(unknown.status, 0)
  assert.match(`${unknown.stdout}\n${unknown.stderr}`, /未知参数/)
  const missing = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check', '--companion'], { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 })
  assert.notEqual(missing.status, 0)
  assert.match(`${missing.stdout}\n${missing.stderr}`, /--companion/)
  const singleDash = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'check', '-companion', 'packages/dsh-deals-companion-template/archetypes'], { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 })
  assert.notEqual(singleDash.status, 0)
  assert.match(`${singleDash.stdout}\n${singleDash.stderr}`, /未知参数/)
})

test('BUG-389: verify rejects a workflow slot whose applicableArchetypes excludes the archetype', () => {
  const temp = snapshotRepoForVerify()
  try {
    const slotsPath = join(temp, 'packages', 'dsh-deals-butler', 'archetypes', '04-time-material', 'workflows.json')
    const slots = JSON.parse(readFileSync(slotsPath, 'utf8')) as { slots: Record<string, string[]> }
    slots.slots['intake-clarify'] = [...(slots.slots['intake-clarify'] ?? []), 'wf-trade-compliance-cashflow-audit']
    writeFileSync(slotsPath, JSON.stringify(slots))
    const recordPath = join(temp, 'docs', 'verification', 'current-verification.json')
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { sourceDigest: string }
    record.sourceDigest = computeVerificationSourceDigest(temp)
    writeFileSync(recordPath, JSON.stringify(record))
    const verify = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(verify.status, 0, 'verify must reject an applicability mismatch')
    assert.match(`${verify.stdout}\n${verify.stderr}`, /applicableArchetypes|适用/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-391: verify catches blueprint threshold drift even when examples embed inline thresholds', () => {
  const temp = snapshotRepoForVerify()
  try {
    const econPath = join(temp, 'packages', 'dsh-deals-butler', 'archetypes', '02-trade-epc', 'economics.json')
    const econ = JSON.parse(readFileSync(econPath, 'utf8')) as { thresholds: Record<string, number> }
    econ.thresholds.floorNetMarginBps = 100
    econ.thresholds.targetNetMarginBps = 200
    writeFileSync(econPath, JSON.stringify(econ))
    const recordPath = join(temp, 'docs', 'verification', 'current-verification.json')
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { sourceDigest: string }
    record.sourceDigest = computeVerificationSourceDigest(temp)
    writeFileSync(recordPath, JSON.stringify(record))
    const verify = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(verify.status, 0, 'verify must fail when blueprint thresholds drift away from the example expectations')
    assert.match(`${verify.stdout}\n${verify.stderr}`, /阈值|threshold|样例/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-419: verify rejects a companion template dsh.bundle.patch string pointing to a missing file', () => {
  const temp = snapshotRepoForVerify()
  try {
    const pkgPath = join(temp, 'packages', 'dsh-deals-companion-template', 'package.json')
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { dsh: { bundle: { patch: string | string[] } } }
    pkg.dsh.bundle.patch = './missing-cordis.patch.yml'
    writeFileSync(pkgPath, JSON.stringify(pkg))
    const recordPath = join(temp, 'docs', 'verification', 'current-verification.json')
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { sourceDigest: string }
    record.sourceDigest = computeVerificationSourceDigest(temp)
    writeFileSync(recordPath, JSON.stringify(record))
    const verify = spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8', timeout: 120_000 })
    assert.notEqual(verify.status, 0, 'verify must fail when the string patch target does not exist')
    assert.match(`${verify.stdout}\n${verify.stderr}`, /missing-cordis\.patch\.yml/)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
