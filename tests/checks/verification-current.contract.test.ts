import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeVerificationSourceDigest, verifyCurrentVerification } from '../../checks/rules/verification-current.ts'

const CHECK_FULL_STEP_IDS = [
  'typecheck', 'build', 'tests', 'verify', 'gate-negative', 'test-teeth',
  'runtime', 'build-dist', 'dist-smoke',
]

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
      schema: 3,
      verifiedAt: '2026-12-22',
      command: 'pnpm check:full',
      exit: 0,
      dsh: '0.3.0-rc.4',
      node: 'v24.23.0',
      sourceDigest: computeVerificationSourceDigest(root),
      provenance: {
        runner: 'tools/verification/check-full.ts',
        runId: 'test-run-1',
        startedAt: '2026-12-22T00:00:00.000Z',
        completedAt: '2026-12-22T00:00:02.000Z',
        steps: CHECK_FULL_STEP_IDS.map((id) => ({ id, exit: 0, durationMs: 1 })),
      },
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
        testTeeth: 1,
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

    writeRecord()
    const valid = JSON.parse(readFileSync(recordPath, 'utf8')) as Record<string, unknown> & { counts: Record<string, number> }
    const noReceipt = { ...valid, provenance: undefined }
    writeFileSync(recordPath, JSON.stringify(noReceipt))
    const noReceiptResult = verifyCurrentVerification(root, actualCounts)
    assert.ok(
      noReceiptResult.problems.some((problem) => problem.includes('provenance')),
      JSON.stringify(noReceiptResult.problems),
    )

    const failedStep = {
      ...valid,
      provenance: {
        ...valid.provenance as Record<string, unknown>,
        steps: [{ id: 'typecheck', exit: 1, durationMs: 1 }],
      },
    }
    writeFileSync(recordPath, JSON.stringify(failedStep))
    assert.ok(
      verifyCurrentVerification(root, actualCounts).problems.some((problem) => problem.includes('provenance.steps')),
      'a failed or incomplete check-full step list must invalidate the record',
    )

    writeFileSync(recordPath, JSON.stringify({ ...valid, counts: { ...valid.counts, testTeeth: 0 } }))
    assert.ok(
      verifyCurrentVerification(root, actualCounts).problems.some((problem) => problem.includes('counts.testTeeth')),
      'the machine-produced test-teeth count must be present',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('package check:full points at the machine-receipt producer', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
    scripts?: Record<string, string>
  }
  assert.equal(
    pkg.scripts?.['check:full'],
    'node tools/verification/check-full.ts',
    'check:full must go through the single producer that writes the schema-3 receipt',
  )
})
