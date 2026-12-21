import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeVerificationSourceDigest, verifyCurrentVerification } from '../../checks/verification-current.ts'

test('current verification digest covers code and rejects a stale record', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-current-verification-'))
  try {
    mkdirSync(join(root, 'packages', 'demo'), { recursive: true })
    mkdirSync(join(root, 'docs', 'verification'), { recursive: true })
    writeFileSync(join(root, 'packages', 'demo', 'index.ts'), 'export const value = 1\n')
    const recordPath = join(root, 'docs', 'verification', 'current-verification.json')
    const writeRecord = () => writeFileSync(recordPath, JSON.stringify({
      schema: 1,
      verifiedAt: '2026-12-22',
      command: 'pnpm check:full',
      exit: 0,
      sourceDigest: computeVerificationSourceDigest(root),
    }))
    writeRecord()
    assert.deepEqual(verifyCurrentVerification(root).problems, [])
    writeFileSync(join(root, 'packages', 'demo', 'index.ts'), 'export const value = 2\n')
    const stale = verifyCurrentVerification(root)
    assert.ok(stale.problems.some((problem) => problem.includes('sourceDigest 与当前源码不一致')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
