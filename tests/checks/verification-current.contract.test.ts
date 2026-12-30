import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeVerificationSourceDigest, verifyCurrentVerification } from '../../checks/rules/verification-current.ts'

test('current verification digest covers code, config and contract docs but ignores prose docs', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-current-verification-'))
  try {
    mkdirSync(join(root, 'packages', 'demo'), { recursive: true })
    mkdirSync(join(root, 'docs', 'verification'), { recursive: true })
    mkdirSync(join(root, 'docs', 'design'), { recursive: true })
    mkdirSync(join(root, 'tests'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'bugs'), { recursive: true })
    writeFileSync(join(root, 'packages', 'demo', 'index.ts'), 'export const value = 1\n')
    writeFileSync(join(root, 'tests', 'demo.test.ts'), 'export const test = true\n')
    writeFileSync(join(root, 'docs', 'design', 'DATA-CONTRACT.md'), '# Data contract\n')
    writeFileSync(join(root, 'README.md'), '# demo\n')
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n')
    writeFileSync(join(root, '_backlog', 'bugs', 'BUG-001-demo.md'), '---\nstatus: 排查中\n---\n')
    const recordPath = join(root, 'docs', 'verification', 'current-verification.json')
    const actualCounts = { bugs: 0, notes: 0, issues: 0, methods: 0, contractRows: 0, xfail: 0 }
    const writeRecord = (counts: Record<string, number> = {}) => writeFileSync(recordPath, JSON.stringify({
      schema: 2,
      verifiedAt: '2026-12-22',
      command: 'pnpm check:full',
      exit: 0,
      sourceDigest: computeVerificationSourceDigest(root),
      counts: {
        tests: 2,
        pass: 2,
        fail: 0,
        xfail: 0,
        bugs: 0,
        activeBugs: 1,
        notes: 0,
        issues: 0,
        methods: 0,
        contractRows: 0,
        gateNegative: 1,
        testFiles: 1,
        ...counts,
      },
    }))
    writeRecord()
    assert.deepEqual(verifyCurrentVerification(root, actualCounts).problems, [])
    writeFileSync(join(root, 'packages', 'demo', 'index.ts'), 'export const value = 2\n')
    const stale = verifyCurrentVerification(root, actualCounts)
    assert.ok(stale.problems.some((problem) => problem.includes('sourceDigest 与当前源码不一致')))
    writeFileSync(join(root, 'packages', 'demo', 'index.ts'), 'export const value = 1\n')
    writeFileSync(join(root, 'README.md'), '# changed documentation\n')
    assert.deepEqual(verifyCurrentVerification(root, actualCounts).problems, [], 'README prose must not invalidate the digest')
    writeFileSync(join(root, '_backlog', 'bugs', 'BUG-001-demo.md'), '---\nstatus: 排查中\n---\nchanged\n')
    assert.deepEqual(verifyCurrentVerification(root, actualCounts).problems, [], 'backlog prose must not invalidate the digest')
    writeFileSync(join(root, 'docs', 'design', 'DATA-CONTRACT.md'), '# Data contract changed\n')
    assert.ok(verifyCurrentVerification(root, actualCounts).problems.some((problem) => problem.includes('sourceDigest')), 'contract doc change must invalidate the digest')
    writeFileSync(join(root, 'docs', 'design', 'DATA-CONTRACT.md'), '# Data contract\n')
    writeFileSync(join(root, '.gitignore'), 'node_modules/\nchanged\n')
    assert.ok(verifyCurrentVerification(root, actualCounts).problems.some((problem) => problem.includes('sourceDigest')))
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n')
    writeRecord({ xfail: 7 })
    const wrongCounts = verifyCurrentVerification(root, actualCounts)
    assert.ok(wrongCounts.problems.some((problem) => problem.includes('counts.xfail')))
    // Archived card total counts are decoupled so adding/archiving prose cards does not fail verify.
    writeRecord({ bugs: 999, notes: 999, issues: 999, methods: 999 })
    assert.deepEqual(verifyCurrentVerification(root, actualCounts).problems, [])
    writeRecord({ gateNegative: 0 })
    const zeroNeg = verifyCurrentVerification(root, actualCounts)
    assert.ok(zeroNeg.problems.some((problem) => problem.includes('counts.gateNegative')), JSON.stringify(zeroNeg.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
