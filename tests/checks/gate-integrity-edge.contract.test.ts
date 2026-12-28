import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { moduleSpecifiers } from '../../checks/lib/module-specifiers.ts'
import { verifyBacklog } from '../../checks/rules/backlog.ts'
import { verifyContractTestMap } from '../../checks/rules/contract-map.ts'
import { verifyDocsAndLinks } from '../../checks/rules/docs-and-links.ts'
import { verifyTestArchitecture } from '../../checks/rules/test-architecture.ts'
import { archiveBug, createBug } from '../../tools/governance/bugs.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('BUG-129: failed bug:archive leaves the active card and indexes untouched', () => {
  const temp = mkdtempSync(join(tmpdir(), 'deals-bug129-archive-'))
  try {
    cpSync(join(ROOT, '_backlog'), join(temp, '_backlog'), { recursive: true })
    for (const name of ['tests', 'docs', 'probes', 'README.md']) {
      if (existsSync(join(ROOT, name))) cpSync(join(ROOT, name), join(temp, name), { recursive: true })
    }
    for (const name of readdirSync(ROOT)) {
      if (['_backlog', '.git', 'node_modules', 'runtime', '_dist', 'tests', 'docs', 'probes', 'README.md'].includes(name)) continue
      symlinkSync(join(ROOT, name), join(temp, name))
    }
    assert.deepEqual(verifyBacklog({ root: temp }).problems, [])
    const created = createBug({
      title: 'Archive atomicity fixture',
      severity: 'P2',
      source: 'toolchain',
      how: 'fixture',
      symptom: 'fixture symptom',
      slug: 'archive-atomicity-fixture',
      opened: '2026-12-22',
    }, temp)
    writeFileSync(created.file, [
      '---', 'status: 已修', 'severity: P2', 'opened: 2026-12-22', 'source: toolchain', '---', '',
      `# ${created.id}：Archive atomicity fixture`, '',
      '> 严重级别：P2｜发现：2026-12-22｜状态：已修', '',
      '授权：fixture', '', '审查：通过 — fixture', '', '去向：none', '',
      '## 复现', 'x', '', '## 修法', 'x', '', '## 牵出的失败类', 'x', '',
      '## 修复判据', 'x', '', '## 修复落地', 'x', '',
      '```json fix-evidence',
      '{"changes":["x.ts"],"red":{"command":"cmd","exit":1},"green":{"command":"cmd","exit":0},"guard":{"path":"tests/helpers/xfail.ts"}}',
      '```', '',
    ].join('\n'))
    assert.throws(() => archiveBug({ id: created.id, to: 'fixed', date: '2026-12-22' }, temp), /归档后 backlog:verify 失败/)
    const archived = join(temp, '_backlog', '_archived', 'fixed_bugs', basename(created.file))
    assert.equal(existsSync(created.file), true)
    assert.equal(existsSync(archived), false)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-143: wiring pins reject a removed probe:dsh-contract and fail-open CI', () => {
  const temp = mkdtempSync(join(tmpdir(), 'deals-bug143-wiring-'))
  const PIN = 'tests/checks/page-states.contract.test.ts'
  const cleanEnv = { ...process.env }
  delete cleanEnv.NODE_TEST_CONTEXT
  const runPin = () => spawnSync(process.execPath, ['--test', PIN], { cwd: temp, env: cleanEnv, encoding: 'utf8' })
  try {
    for (const file of [
      PIN,
      'package.json',
      '.github/workflows/verify.yml',
      'tests/engine/page-state-data-oracle.contract.test.ts',
    ]) {
      mkdirSync(join(temp, file, '..'), { recursive: true })
      cpSync(join(ROOT, file), join(temp, file))
    }
    for (const dir of ['probes', 'tools', 'packages']) {
      symlinkSync(join(ROOT, dir), join(temp, dir))
    }
    const baseRun = runPin()
    assert.equal(baseRun.status, 0, `baseline pin test must pass in isolated copy:\n${baseRun.stdout}\n${baseRun.stderr}`)

    const pkgPath = join(temp, 'package.json')
    const originalPkg = readFileSync(pkgPath, 'utf8')
    const pkg = JSON.parse(originalPkg)
    pkg.scripts['check:runtime'] = String(pkg.scripts['check:runtime'])
      .replace('pnpm probe:dsh-contract && ', '')
      .replace('node probes/dsh/dsh-contract-smoke.ts && ', '')
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
    assert.notEqual(runPin().status, 0)
    writeFileSync(pkgPath, originalPkg)

    const workflowPath = join(temp, '.github/workflows/verify.yml')
    const originalWorkflow = readFileSync(workflowPath, 'utf8')
    writeFileSync(workflowPath, originalWorkflow.replace('run: pnpm check:full', 'run: pnpm check:full || true'))
    assert.notEqual(runPin().status, 0)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-144: knownBug scan sees expression and const-id bindings without an active card', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug144-'))
  try {
    for (const dir of ['_backlog/bugs', '_backlog/_archived/fixed_bugs', 'tests/engine', 'tests/helpers', 'probes']) {
      mkdirSync(join(root, dir), { recursive: true })
    }
    writeFileSync(join(root, 'tests/engine/sample.contract.test.ts'), [
      "import { knownBug } from '../helpers/xfail.ts'",
      "const BUG_ID = 'BUG-999'",
      "const escaped = knownBug('BUG-999', () => { throw new Error('boom') })",
      "knownBug(BUG_ID, () => { throw new Error('boom') })",
      '',
    ].join('\n'))
    const result = verifyTestArchitecture(root)
    assert.equal(result.xfailBugIds.includes('BUG-999'), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-145: module specifier scan catches static template-literal imports', () => {
  const specs = moduleSpecifiers('export async function leak() { return import(`left-pad`) }\n')
  assert.equal(specs.includes('left-pad'), true)
})

test('BUG-146: contract map rejects a fabricated pnpm script as evidence', () => {
  const temp = mkdtempSync(join(tmpdir(), 'deals-bug146-'))
  try {
    cpSync(join(ROOT, 'docs'), join(temp, 'docs'), { recursive: true })
    for (const name of ['tests', 'probes', 'checks']) symlinkSync(join(ROOT, name), join(temp, name))
    assert.deepEqual(verifyContractTestMap(temp).problems, [])
    const mapPath = join(temp, 'docs', 'verification', 'CONTRACT-TEST-MAP.md')
    const map = readFileSync(mapPath, 'utf8')
    const row = '| DC-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | [tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)、[host-route.host.test.ts](../../tests/host/host-route.host.test.ts) | — |'
    assert.ok(map.includes(row))
    writeFileSync(mapPath, map.replace(row, '| DC-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | pnpm no-such-script-xyz | — |'))
    assert.ok(verifyContractTestMap(temp).problems.length > 0)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('BUG-147: verifyDocsAndLinks rejects dead reference-style Markdown links', () => {
  const temp = mkdtempSync(join(tmpdir(), 'deals-bug147-'))
  try {
    mkdirSync(join(temp, 'docs', 'verification'), { recursive: true })
    writeFileSync(
      join(temp, 'docs', 'verification', 'README.md'),
      '见 [不存在的参考式链接][ghost-ref] 与 [第二个][ghost-ref2]。\n\n[ghost-ref]: ./ghost-ref-missing.md\n[ghost-ref2]: ./ghost-ref2-missing.md\n',
    )
    const problems = verifyDocsAndLinks(temp)
    assert.ok(problems.some((p) => p.includes('ghost-ref-missing.md')))
    assert.ok(problems.some((p) => p.includes('ghost-ref2-missing.md')))
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
