import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyBacklog } from '../../checks/rules/backlog.ts'
import { verifyModuleBoundaries } from '../../checks/rules/module-boundaries.ts'
import { computeVerificationSourceDigest } from '../../checks/rules/verification-current.ts'

const REPO_ROOT = join(import.meta.dirname, '..', '..')

function withTmp(prefix: string, fn: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), prefix))
  try {
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function makeBacklogRoot(root: string): void {
  for (const dir of [
    '_backlog/bugs',
    '_backlog/issues',
    '_backlog/research',
    '_backlog/methods',
    '_backlog/_archived/fixed_bugs',
    '_backlog/_archived/suspended_bugs',
    '_backlog/_archived/settled_issues',
    '_backlog/_archived/suspended_issues',
    '_backlog/_archived/research',
    'checks/rules',
  ]) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  writeFileSync(join(root, '_backlog/bugs/README.md'), '# bugs\n<!-- bug-index:start -->\n<!-- bug-index:end -->\n')
  writeFileSync(join(root, '_backlog/_archived/fixed_bugs/README.md'), '# fixed\n')
  writeFileSync(join(root, 'checks/rules/mistake-classes.json'), JSON.stringify({
    schema: 1,
    effectiveFrom: '2026-12-26',
    canonical: ['doc-and-map-drift'],
    legacyAliases: {},
  }))
}

function bugCard(id: string, opened: string, status: string, fixEvidence: Record<string, unknown>): string {
  return [
    '---',
    `status: ${status}`,
    'severity: P1',
    `opened: ${opened}`,
    'source: gate',
    '---',
    '',
    `# ${id}：熔断层级测试`,
    '',
    `> 严重级别：P1｜发现：${opened}｜状态：${status}`,
    '',
    '去向：none',
    '',
    '## 复现',
    'node --test sample',
    '',
    '## 根因',
    '示例根因',
    '',
    '## 修法',
    '示例修法',
    '',
    '## 牵出的失败类',
    'doc-and-map-drift',
    '',
    '## 修复判据',
    '示例判据',
    '',
    '授权：用户授权测试',
    '',
    '## 修复落地',
    '审查：通过 — fixture',
    '',
    '```json fix-evidence',
    JSON.stringify(fixEvidence, null, 2),
    '```',
    '',
  ].join('\n')
}

test('sourceDigest hashes code, config and four contract docs but ignores backlog, docs, notes and agent prose', () => {
  withTmp('deals-digest-scope-', (root) => {
    const dirs = [
      '_backlog/research/sample', '_backlog/bugs', '_backlog/issues', '_backlog/methods',
      'packages/demo', 'tests', 'tools', 'checks', 'probes', 'benchmarks', 'deals-workspace', '.github/workflows',
      'docs/design', 'docs/product', 'docs/verification', 'docs/operations',
      'notes/implemented/process', '.agents/skills/demo',
    ]
    for (const dir of dirs) mkdirSync(join(root, dir), { recursive: true })
    const files: Record<string, string> = {
      'packages/demo/index.ts': 'export const v = 1\n',
      'tests/demo.unit.test.ts': 'export const t = true\n',
      'package.json': '{"name":"demo"}\n',
      'tsconfig.json': '{"compilerOptions":{}}\n',
      'pnpm-lock.yaml': 'lockfileVersion: 9\n',
      '.gitignore': 'node_modules/\n',
      'tools/t.ts': 'export const t = 1\n',
      'checks/c.ts': 'export const c = 1\n',
      'probes/p.ts': 'export const p = 1\n',
      'benchmarks/b.ts': 'export const b = 1\n',
      'deals-workspace/d.ts': 'export const d = 1\n',
      '.github/workflows/ci.yml': 'name: ci\n',
      'checks/AGENTS.md': '# checks agents\n',
      'packages/demo/README.md': '# package readme\n',
      'tools/AGENTS.md': '# tools agents\n',
      'probes/AGENTS.md': '# probes agents\n',
      'deals-workspace/README.md': '# workspace readme\n',
      'docs/design/DATA-CONTRACT.md': '# data contract\n',
      'docs/design/EVIDENCE.md': '# evidence\n',
      'docs/design/ARCHITECTURE.md': '# architecture\n',
      'docs/operations/OPERATIONS.md': '# operations\n',
      'docs/product/ROADMAP.md': '# roadmap\n',
      'docs/AGENTS.md': '# docs agents\n',
      'docs/verification/VERIFICATION.md': '# historical log\n',
      'notes/implemented/process/note.md': '# note\n',
      '.agents/skills/demo/SKILL.md': '# skill\n',
      'README.md': '# root\n',
      'AGENTS.md': '# agents\n',
      'CHARTER.md': '# charter\n',
      '_backlog/bugs/BUG-001-a.md': '---\nstatus: 排查中\n---\n',
      '_backlog/issues/2026-12-28-sample.md': '---\nstatus: 待落地\n---\n',
      '_backlog/methods/validation-design.md': '# method\n',
      '_backlog/research/README.md': '# research\n',
      '_backlog/research/sample/note.md': 'draft 1\n',
    }
    for (const [rel, content] of Object.entries(files)) writeFileSync(join(root, rel), content)
    const base = computeVerificationSourceDigest(root)

    const proseMutations = [
      'README.md', 'AGENTS.md', 'CHARTER.md', 'docs/product/ROADMAP.md', 'docs/AGENTS.md',
      'docs/verification/VERIFICATION.md', 'notes/implemented/process/note.md', '.agents/skills/demo/SKILL.md',
      '_backlog/bugs/BUG-001-a.md', '_backlog/issues/2026-12-28-sample.md', '_backlog/methods/validation-design.md',
      '_backlog/research/README.md', '_backlog/research/sample/note.md',
      'checks/AGENTS.md', 'packages/demo/README.md', 'tools/AGENTS.md', 'probes/AGENTS.md', 'deals-workspace/README.md',
    ]
    for (const rel of proseMutations) {
      writeFileSync(join(root, rel), `${files[rel]}\nprose change\n`)
      assert.equal(computeVerificationSourceDigest(root), base, `${rel} prose must not invalidate sourceDigest`)
    }
    writeFileSync(join(root, '_backlog/research/sample/script.ts'), 'export const x = 1\n')
    assert.equal(computeVerificationSourceDigest(root), base, '_backlog is out of scope even for .ts files')

    const hashedMutations = [
      'packages/demo/index.ts', 'tests/demo.unit.test.ts', 'tools/t.ts', 'checks/c.ts', 'probes/p.ts', 'benchmarks/b.ts',
      'deals-workspace/d.ts', '.github/workflows/ci.yml', 'package.json', 'tsconfig.json', 'pnpm-lock.yaml', '.gitignore',
      'docs/design/DATA-CONTRACT.md', 'docs/design/EVIDENCE.md', 'docs/design/ARCHITECTURE.md', 'docs/operations/OPERATIONS.md',
    ]
    for (const rel of hashedMutations) {
      writeFileSync(join(root, rel), `${files[rel]}\nmutated\n`)
      assert.notEqual(computeVerificationSourceDigest(root), base, `${rel} must remain hashed`)
      writeFileSync(join(root, rel), files[rel])
    }
  })
})

test('verifyBacklog recurrence circuit breaker accepts L1 or L2 with premiseFalsified and valid structuralGuard while rejecting L3-L5', () => {
  withTmp('deals-l2-recurrence-', (root) => {
    makeBacklogRoot(root)
    const guardPath = 'checks/rules/sample-gate.ts'
    writeFileSync(join(root, guardPath), 'export const gate = true\n')
    const baseEvidence = {
      changes: [guardPath],
      red: { command: 'node --test a', exit: 1 },
      green: { command: 'node --test a', exit: 0 },
      guard: { path: guardPath },
      mistakeClass: 'doc-and-map-drift',
    }
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-901-first.md'),
      bugCard('BUG-901', '2026-12-26', '已修', { ...baseEvidence, leverageLayer: 'L1' }),
    )

    // L2 with premiseFalsified + structuralGuard MUST be accepted.
    writeFileSync(
      join(root, '_backlog/bugs/BUG-902-second.md'),
      bugCard('BUG-902', '2026-12-28', '修复落地', {
        ...baseEvidence,
        leverageLayer: 'L2',
        premiseFalsified: '原先仅靠人工检查遗漏了同源规则，改为 AST 静态门禁强制拦截',
        structuralGuard: guardPath,
      }),
    )
    let res = verifyBacklog({ root })
    assert.equal(
      res.problems.some((p: string) => p.includes('BUG-902') && (p.includes('二次熔断') || p.includes('structuralGuard'))),
      false,
      `expected L2 recurrence with premiseFalsified + structuralGuard to pass, got: ${JSON.stringify(res.problems)}`,
    )

    // L3 MUST still be rejected on recurrence.
    for (const badLayer of ['L3', 'L4', 'L5']) {
      writeFileSync(
        join(root, '_backlog/bugs/BUG-902-second.md'),
        bugCard('BUG-902', '2026-12-28', '修复落地', {
          ...baseEvidence,
          leverageLayer: badLayer,
          whyHigherLayerFailed: '无法用更高层规则拦截的示例说明',
          premiseFalsified: '原先仅靠人工检查遗漏了同源规则，试图继续落低层补丁',
          structuralGuard: guardPath,
        }),
      )
      res = verifyBacklog({ root })
      assert.ok(
        res.problems.some((p: string) => p.includes('BUG-902') && p.includes('二次熔断')),
        `expected ${badLayer} recurrence to fail circuit breaker, got: ${JSON.stringify(res.problems)}`,
      )
    }
  })
})

test('module-boundaries enforces deep-module entrypoint, tests-through-entrypoints, and lib/ AI-first file length budget', () => {
  withTmp('deals-deep-mod-', (root) => {
    const policyDir = join(root, 'packages/dsh-deals-butler/src/engine/policy')
    const libDir = join(policyDir, 'lib')
    const testsDir = join(root, 'tests/engine')
    mkdirSync(libDir, { recursive: true })
    mkdirSync(testsDir, { recursive: true })

    // Clean deep module layout: internal lib/ files may import each other, external src/ and tests/ use index.ts.
    writeFileSync(join(libDir, 'b.ts'), 'export const B = 2\n')
    const lines798 = Array.from({ length: 798 }, (_, i) => `const _v${i} = ${i}`).join('\n')
    const clean800 = `import { B } from './b.ts'\n${lines798}\nexport const A = B\n`
    writeFileSync(join(libDir, 'a.ts'), clean800)
    writeFileSync(join(policyDir, 'index.ts'), "import { A } from './lib/a.ts'\nexport { A }\n")
    writeFileSync(join(root, 'packages/dsh-deals-butler/src/engine/caller.ts'), "import { A } from './policy/index.ts'\nexport const caller = A\n")
    writeFileSync(join(testsDir, 'policy.contract.test.ts'), "import { A } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'\nexport const checked = A\n")

    let report = verifyModuleBoundaries(root)
    assert.deepEqual(report.problems, [], `expected clean 800-line deep module to pass, got: ${JSON.stringify(report.problems)}`)

    // Rule 8: external src/ importing lib/ fails -> restore -> pass.
    writeFileSync(join(root, 'packages/dsh-deals-butler/src/engine/caller.ts'), "import { A } from './policy/lib/a.ts'\nexport const caller = A\n")
    report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('deep-module-entrypoint-boundary')), JSON.stringify(report.problems))
    writeFileSync(join(root, 'packages/dsh-deals-butler/src/engine/caller.ts'), "import { A } from './policy/index.ts'\nexport const caller = A\n")
    assert.deepEqual(verifyModuleBoundaries(root).problems, [])

    // Rule 9: tests/ importing lib/ fails -> restore -> pass.
    writeFileSync(join(testsDir, 'policy.contract.test.ts'), "import { A } from '../../packages/dsh-deals-butler/src/engine/policy/lib/a.ts'\nexport const checked = A\n")
    report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('deep-module-tests-through-entrypoints')), JSON.stringify(report.problems))
    writeFileSync(join(testsDir, 'policy.contract.test.ts'), "import { A } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'\nexport const checked = A\n")
    assert.deepEqual(verifyModuleBoundaries(root).problems, [])

    // Rule 10: lib/ file with 801 lines fails -> restore to 800 lines -> pass.
    const lines799 = Array.from({ length: 799 }, (_, i) => `const _v${i} = ${i}`).join('\n')
    writeFileSync(join(libDir, 'a.ts'), `import { B } from './b.ts'\n${lines799}\nexport const A = B\n`)
    report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('ai-first-file-length-budget')), JSON.stringify(report.problems))
    writeFileSync(join(libDir, 'a.ts'), clean800)
    assert.deepEqual(verifyModuleBoundaries(root).problems, [])
  })
})

test('checks/verify.ts exports runVerify(root) returning structured problems and summaryLine', async () => {
  const { runVerify } = await import('../../checks/verify.ts')
  assert.equal(typeof runVerify, 'function', 'checks/verify.ts must export runVerify(root)')
  await new Promise<void>((resolve, reject) => {
    withTmp('deals-run-verify-', (root) => {
      runVerify(root, { skipDynamicImports: true })
        .then((res) => {
          assert.ok(Array.isArray(res.problems) && res.problems.length > 0, 'empty root must produce layout problems')
          assert.equal(typeof res.summaryLine, 'string')
          resolve()
        })
        .catch(reject)
    })
  })
})

test('CODING_STANDARDS.md exists and live control-plane contradictions are resolved', () => {
  const standardsPath = join(REPO_ROOT, 'CODING_STANDARDS.md')
  assert.equal(existsSync(standardsPath), true, 'CODING_STANDARDS.md must exist')
  const standards = readFileSync(standardsPath, 'utf8')
  for (const smell of ['Mysterious Name', 'Duplicated Code', 'Feature Envy', 'Data Clumps', 'Primitive Obsession', 'Repeated Switches', 'Shotgun Surgery', 'Divergent Change', 'Speculative Generality', 'Message Chains', 'Middle Man', 'Refused Bequest']) {
    assert.ok(standards.includes(smell), `CODING_STANDARDS.md missing Fowler smell: ${smell}`)
  }
  assert.ok(standards.includes('Spec') && standards.includes('Standards'), 'CODING_STANDARDS.md must describe Two-Axis Review')

  const recommendsTool = (text: string, tool: string) => text
    .split('\n')
    .some((line) => line.includes(tool) && !/(?:禁|不|never|forbid)/i.test(line))

  const huntSkill = readFileSync(join(REPO_ROOT, '.agents/skills/deals-bug-hunt/SKILL.md'), 'utf8')
  assert.equal(recommendsTool(huntSkill, 'plugin_manager'), false, 'deals-bug-hunt must not recommend plugin_manager')
  assert.equal(recommendsTool(huntSkill, 'cua_run_code'), false, 'deals-bug-hunt must not recommend cua_run_code')

  const valEvidence = readFileSync(join(REPO_ROOT, '_backlog/methods/validation-design.md'), 'utf8')
  assert.equal(recommendsTool(valEvidence, 'plugin_manager'), false, 'validation-evidence must not recommend plugin_manager')

  const bugFixSkill = readFileSync(join(REPO_ROOT, '.agents/skills/deals-bug-fix/SKILL.md'), 'utf8')
  assert.ok(bugFixSkill.includes('mistakeClass') && bugFixSkill.includes('leverageLayer') && bugFixSkill.includes('structuralGuard'), 'deals-bug-fix must match backlog.ts v4 fix-evidence contract')

  const elicitation = readFileSync(join(REPO_ROOT, '_backlog/methods/requirements-elicitation.md'), 'utf8')
  assert.ok(elicitation.includes('docs/GLOSSARY.md') && elicitation.includes('notes/'), 'requirements-elicitation must warn to use docs/GLOSSARY.md and notes/ instead of root GLOSSARY.md/docs/adr')
})
