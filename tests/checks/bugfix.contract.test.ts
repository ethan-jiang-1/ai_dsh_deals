import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

test('BUG-023: EVIDENCE describes manual metrics as landed and only automatic tracking as missing', () => {
  const evidence = readFileSync(fileURLToPath(new URL('../../docs/design/EVIDENCE.md', import.meta.url)), 'utf8')
  assert.doesNotMatch(evidence, /采纳率、证据点击率等指标尚未实现/)
  assert.match(evidence, /自动采纳与点击率尚未实现/)
  assert.match(evidence, /ACCEPTANCE-METRICS\.md/)
})
