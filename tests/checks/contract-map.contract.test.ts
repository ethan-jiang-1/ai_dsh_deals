import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { verifyContractTestMap } from '../../checks/contract-map.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('the contract-to-test map links every contract surface and existing machine evidence', () => {
  const result = verifyContractTestMap(ROOT)
  assert.deepEqual(result.problems, [])
  assert.ok(result.rows >= 12)
})
