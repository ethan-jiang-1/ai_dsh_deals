import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { verifyBacklog } from '../../checks/rules/backlog.ts'
import { verifyCodeInvariants } from '../../checks/rules/code-invariants.ts'
import { BATCH_TEST_NAME_RE, LEGACY_BATCH_NAMED_TEST_FILES } from '../../checks/rules/test-architecture.ts'
import { verifyRepoLayout } from '../../checks/rules/repo-layout.ts'
import * as sharedMarkdown from '../../checks/lib/shared-markdown.ts'
import { makeBacklog, addCard, cleanup } from './fixtures.ts'

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '../../..')

test('code-invariants-ratchet.json is retired and no-new-explicit-any is zero-tolerance', () => {
  assert.equal(
    existsSync(join(REPO_ROOT, 'checks/rules/code-invariants-ratchet.json')),
    false,
    'checks/rules/code-invariants-ratchet.json must be deleted once all 356 non-package any occurrences are cleared',
  )
  const tmp = mkdtempSync(join(tmpdir(), 'deals-any-zero-'))
  try {
    mkdirSync(join(tmp, 'checks/rules'), { recursive: true })
    writeFileSync(join(tmp, 'checks/rules/sample.ts'), 'export const x: any = 1\n')
    const oneAny = verifyCodeInvariants(tmp)
    assert.ok(
      oneAny.problems.some((p) => p.includes('no-new-explicit-any')),
      `expected single explicit any without ratchet file to fail, got: ${oneAny.problems.join('; ')}`,
    )
    writeFileSync(
      join(tmp, 'checks/rules/code-invariants-ratchet.json'),
      JSON.stringify({
        schema: 2,
        rules: {
          'no-new-explicit-any': {
            'checks/rules/sample.ts': {
              max: 1,
              reason: 'reintroduced legacy ratchet',
              expires: '2099-01-01',
              owner: '@deals-owner',
            },
          },
        },
      }),
    )
    const reintroduced = verifyCodeInvariants(tmp)
    assert.ok(
      reintroduced.problems.some((p) => p.includes('零容忍规则禁止保留非空棘轮条目')),
      `expected non-empty ratchet for zero-tolerance no-new-explicit-any to fail, got: ${reintroduced.problems.join('; ')}`,
    )
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('legacy 2027-02-28 test exemptions are cleared and BATCH_TEST_NAME_RE catches prefix bypasses', () => {
  assert.deepEqual(
    Object.keys(LEGACY_BATCH_NAMED_TEST_FILES),
    [],
    'LEGACY_BATCH_NAMED_TEST_FILES must be empty',
  )
  const bypassSamples = [
    'e2e-hunt-known-bugs.contract.test.ts',
    'w4-client-contract-hardening.client.test.ts',
    'workflow-wave2-hardening.contract.test.ts',
    'seven-gaps-core.contract.test.ts',
    'input-contract-hardening.tooling.test.ts',
  ]
  for (const name of bypassSamples) {
    assert.equal(
      BATCH_TEST_NAME_RE.test(name),
      true,
      `BATCH_TEST_NAME_RE must reject prefix-bypassed batch name: ${name}`,
    )
  }
  const cleanSamples = [
    'bug-circuit-breaker.contract.test.ts',
    'agent-notes.contract.test.ts',
    'workflow-execution-invariants.contract.test.ts',
  ]
  for (const name of cleanSamples) {
    assert.equal(
      BATCH_TEST_NAME_RE.test(name),
      false,
      `BATCH_TEST_NAME_RE must allow domain name: ${name}`,
    )
  }
  assert.deepEqual(verifyRepoLayout(REPO_ROOT), [])
})

test('CONSOLIDATED_GUARD_REDIRECTS resolves live archived guard targets and fails closed on missing or symlink escapes', () => {
  const redirects = (sharedMarkdown as Record<string, unknown>).CONSOLIDATED_GUARD_REDIRECTS as Record<string, string> | undefined
  assert.ok(redirects && typeof redirects === 'object', 'shared-markdown.ts must export CONSOLIDATED_GUARD_REDIRECTS')
  assert.ok(Object.keys(redirects).length >= 40, `expected >= 40 consolidated guard redirects, got ${Object.keys(redirects).length}`)

  const { root } = makeBacklog()
  const outside = mkdtempSync(join(tmpdir(), 'deals-outside-guard-'))
  try {
    mkdirSync(join(root, 'tests/engine'), { recursive: true })
    const oldRel = 'tests/engine/bugfix.contract.test.ts'
    const newRel = redirects[oldRel]
    assert.ok(newRel && newRel !== oldRel, `expected redirect for ${oldRel}`)

    const makeCard = (guardPath: string) => [
      '---',
      'status: 已修',
      'severity: P1',
      'opened: 2026-12-20',
      'source: contract',
      '---',
      '',
      '# BUG-901：Redirect guard test',
      '',
      '> 严重级别：P1 ｜ 发现：2026-12-20 ｜ 状态：已修',
      '',
      '去向：none',
      '',
      '## 复现',
      'test',
      '',
      '## 根因',
      'test',
      '',
      '## 修法',
      'test',
      '',
      '## 牵出的失败类',
      'test',
      '',
      '## 修复判据',
      'test',
      '',
      '授权：test',
      '',
      '## 修复落地',
      '审查：通过 — test',
      '',
      '```json fix-evidence',
      JSON.stringify({
        changes: ['x.ts'],
        red: { command: 'node --test', exit: 1 },
        green: { command: 'node --test', exit: 0 },
        guard: { path: guardPath },
      }),
      '```',
      '',
    ].join('\n')

    // Case 1: missing redirected target must fail closed
    addCard(root, 'fixed_bugs', 'BUG-901-missing-redirect.md', makeCard(oldRel))
    const missingRes = verifyBacklog({ root })
    assert.ok(
      missingRes.problems.some((p) => p.includes('BUG-901') && p.includes('不存在')),
      `missing redirect target should fail closed, got: ${missingRes.problems.join('; ')}`,
    )

    // Case 2: existing regular redirected target passes
    const targetAbs = join(root, newRel)
    mkdirSync(resolve(targetAbs, '..'), { recursive: true })
    writeFileSync(targetAbs, '// live guard\n')
    const okRes = verifyBacklog({ root })
    assert.equal(
      okRes.problems.some((p) => p.includes('BUG-901')),
      false,
      `live redirect target should pass, got: ${okRes.problems.join('; ')}`,
    )

    // Case 3: symlink escaping repo root must fail closed
    rmSync(targetAbs)
    const outsideFile = join(outside, 'escape.ts')
    writeFileSync(outsideFile, '// outside\n')
    symlinkSync(outsideFile, targetAbs)
    const symRes = verifyBacklog({ root })
    assert.ok(
      symRes.problems.some((p) => p.includes('BUG-901') && p.includes('越界')),
      `symlink escaping root should fail closed, got: ${symRes.problems.join('; ')}`,
    )
  } finally {
    cleanup(root)
    rmSync(outside, { recursive: true, force: true })
  }
})

test('_backlog/methods/ contains exactly the 7 canonical protocols', () => {
  const actual = readdirSync(join(REPO_ROOT, '_backlog/methods'))
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
  assert.deepEqual(actual, [
    'backlog-sweep.md',
    'bug-to-fix.md',
    'escape-surface.md',
    'issue-to-landing.md',
    'issue-to-note.md',
    'requirements-elicitation.md',
    'validation-design.md',
  ])
})
