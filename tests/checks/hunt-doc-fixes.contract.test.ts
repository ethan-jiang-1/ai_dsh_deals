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

test('BUG-351 the verification maps match the live gate-negative and explicit-any counts', () => {
  const featureMap = read('docs/verification/FEATURE-MAP.md')
  assert.match(featureMap, /50 条变异负控/)
  assert.doesNotMatch(featureMap, /49 条变异负控/)
  const ruleMap = read('docs/verification/RULE-ENFORCER-MAP.md')
  assert.match(ruleMap, /\*\*1,122\*\*/)
  assert.doesNotMatch(ruleMap, /1,123/)
})

test('BUG-355 current docs describe the owner-only 定制叠加 save channel alongside the snapshot write', () => {
  const files = [
    'packages/dsh-deals-butler/README.md',
    'README.md',
    'docs/design/ARCHITECTURE.md',
    'docs/design/DATA-CONTRACT.md',
    'docs/product/PRODUCT.md',
  ]
  for (const file of files) {
    const text = read(file)
    assert.match(text, /定制叠加/, `${file} must mention the 定制叠加 save channel`)
    assert.match(text, /owner-only|后台工作室/, `${file} must scope the save channel to the owner-only studio path`)
    assert.doesNotMatch(text, /^- 唯一写动作是 `deals_snapshot`/m, `${file} still denies the owner-only save channel`)
    assert.doesNotMatch(text, /本地文件只写周快照/, `${file} still says local files are snapshot-only`)
    assert.doesNotMatch(text, /(?<!工具)唯一写入是 `<dataDir>\/快照\/`/, `${file} still says the snapshot is the only write`)
    assert.doesNotMatch(text, /`deals_snapshot` 是唯一写入工具/, `${file} still says deals_snapshot is the only writing tool`)
  }
})

test('BUG-362 docs use the live 生意模型与口径 tab label', () => {
  const checklist = read('docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md')
  assert.match(checklist, /生意模型与口径/)
  assert.doesNotMatch(checklist, /6\+1 生意类型/)
  const arch = read('docs/design/ARCHITECTURE.md')
  assert.match(arch, /生意模型与口径/)
  assert.doesNotMatch(arch, /业务规则口径/)
})

test('BUG-369 the note and source comment state the real DSH subagentCatalog delivery semantics', () => {
  const note = read('notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md')
  assert.match(note, /本地 `spawn` provider/)
  assert.match(note, /external provider/)
  assert.doesNotMatch(note, /`delivery: 'caller'` 不写入该表/)
  const source = read('packages/dsh-deals-butler/src/engine/workflow-audit-core.ts')
  assert.match(source, /Local `spawn` activations write the catalog/)
  assert.match(source, /external-provider caller/)
  assert.doesNotMatch(source, /`delivery: 'caller'` activations do not append/)
})

test('BUG-390 MAP default workflow column lists every workflows.json slot for all 7 archetypes', () => {
  const map = read('packages/dsh-deals-butler/archetypes/MAP.md')
  const slugs = [
    '01-fixed-delivery',
    '02-trade-epc',
    '03-recurring-saas',
    '04-time-material',
    '05-milestone-mfg',
    '06a-composite',
    '06b-general-fallback',
  ]
  for (const slug of slugs) {
    const slots = JSON.parse(read(`packages/dsh-deals-butler/archetypes/${slug}/workflows.json`)) as { slots: Record<string, string[]> }
    const row = map.split('\n').find((line) => line.includes(`\`${slug}/\``)) ?? ''
    for (const workflowId of Object.values(slots.slots).flat()) {
      assert.ok(row.includes(workflowId), `${slug} MAP default workflow column missing ${workflowId}`)
    }
  }
})
