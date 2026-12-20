import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')

test('BUG-039 the contract and data-contract skill list the quote opportunityId column', () => {
  const dc = read('docs/design/DATA-CONTRACT.md').split('\n').find((line) => line.startsWith('| `报价/报价单.csv`')) ?? ''
  assert.match(dc, /商机ID/)
  const skill = read('packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md')
  assert.match(skill.split('\n').find((line) => line.includes('报价/报价单.csv')) ?? '', /商机ID/)
})

test('BUG-040 the data-contract doc and skill name the optional reconciliation and L1 freshness inputs', () => {
  for (const file of ['docs/design/DATA-CONTRACT.md', 'packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md']) {
    const text = read(file)
    assert.match(text, /财务\/应收对账\.csv/)
    assert.match(text, /来源状态\.json/)
  }
})

test('BUG-042 ARCHITECTURE no longer says the panel has no in-session follow-up entry', () => {
  const arch = read('docs/design/ARCHITECTURE.md')
  assert.doesNotMatch(arch, /面板仍没有会话内追问入口/)
  assert.match(arch, /带入会话核查/)
})

test('BUG-043 the browser checklist expects the delivered open-original button', () => {
  const ver = read('docs/verification/VERIFICATION.md')
  assert.doesNotMatch(ver, /没有「打开原文」「采纳」等未兑现按钮/)
  assert.match(ver, /打开原文/)
})

test('BUG-045 page-state docs describe all four fixtures', () => {
  const arch = read('docs/design/ARCHITECTURE.md')
  const ops = read('docs/operations/OPERATIONS.md')
  assert.doesNotMatch(arch, /两个非 demo 页面状态/)
  assert.doesNotMatch(ops, /两个非 demo 页面状态/)
  for (const text of [arch, ops]) {
    assert.match(text, /missing-quotes/)
    assert.match(text, /imperfect-reality/)
  }
})

test('BUG-046 the delivery boundary no longer denies the staged page probe', () => {
  const ver = read('docs/verification/VERIFICATION.md')
  assert.doesNotMatch(ver, /没有在 staged 安装上跑页面/)
  assert.match(ver, /probe:dist/)
})

test('BUG-048 OP-05 does not claim snapshot-preservation coverage without a machine assertion', () => {
  const row = read('docs/verification/CONTRACT-TEST-MAP.md').split('\n').find((line) => line.startsWith('| OP-05 |')) ?? ''
  assert.notEqual(row.split('|').at(-2)?.trim(), '—')
  assert.match(row, /未覆盖|不删.*未断言|未断言/)
})

test('BUG-049 OP-03 marks the model-only schedule behavior as not fully covered', () => {
  const row = read('docs/verification/CONTRACT-TEST-MAP.md').split('\n').find((line) => line.startsWith('| OP-03 |')) ?? ''
  assert.match(row, /模型行为|未覆盖/)
})

test('BUG-050 ARCHITECTURE names the real compaction config keys', () => {
  const arch = read('docs/design/ARCHITECTURE.md')
  assert.match(arch, /headChars/)
  assert.match(arch, /tailChars/)
  assert.doesNotMatch(arch, /head 4096、tail 1024/)
})
