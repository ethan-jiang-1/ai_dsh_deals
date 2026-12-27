import test from 'node:test'
import assert from 'node:assert/strict'
import {
  autoDraftColumnMapping,
  classifyAmountHeader,
  dryRunMappingRows,
  parseMappingJson,
  serializeMappingJson,
} from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'

test('BUG-528: known tax and estimate qualifiers preserve CNY units across mapping boundaries', () => {
  const cases = [
    ['金额（含税）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（不含税）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（未税）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（含税价）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（预估）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（实际）', 'valid-unspecified', 'yuan', 120000000n],
    ['金额（含税，元）', 'valid-yuan', 'yuan', 120000000n],
    ['金额（万元，预估）', 'valid-wan', 'wan', 120000000n],
    ['金额（CNY，含税）', 'valid-unspecified', 'yuan', 120000000n],
  ] as const
  for (const [header, kind, unit, cents] of cases) {
    assert.equal(classifyAmountHeader(header).kind, kind, header)
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'test', sourceLabel: 'test' })
    assert.equal(draft.fields.amount.sourceColumn, header, header)
    assert.equal(draft.unit, unit, header)
    const parsed = parseMappingJson(serializeMappingJson(draft))
    assert.equal(parsed.ok, true, header)
    if (!parsed.ok) continue
    const result = dryRunMappingRows(parsed.mapping, [{ 商机ID: 'O1', 商机名称: '项目', 客户: '客户', [header]: unit === 'wan' ? '120' : '1200000', 阶段: '商务谈判' }])
    assert.equal(result.ok, true, header)
    assert.equal(result.previewRows[0].amountCents, cents, header)
  }
})

test('BUG-528: tax qualifiers never admit foreign currency, unknown tokens, unsupported scales or malformed brackets', () => {
  for (const header of ['金额（含税，USD）', '金额（含税，美元）', '金额（含税，$）', '金额（预估，XYZ）', '金额（预估，未知币）', '金额（含税，百万元）', '金额（含税，亿）', '金额（含税']) {
    const kind = classifyAmountHeader(header).kind
    assert.ok(kind === 'foreign-currency' || kind === 'unsupported-scale', `${header}: ${kind}`)
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'test', sourceLabel: 'test' })
    assert.equal(draft.fields.amount.sourceColumn, null, header)
    const explicit = { ...draft, fields: { ...draft.fields, amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const } } }
    assert.equal(parseMappingJson(serializeMappingJson(explicit)).ok, false, header)
    const result = dryRunMappingRows(explicit, [{ 商机ID: 'O1', 商机名称: '项目', 客户: '客户', [header]: '120000', 阶段: '商务谈判' }])
    assert.equal(result.ok, false, header)
    assert.equal(result.unitAlert?.severity, 'block', header)
  }
})

test('BUG-528: contradictory amount units must fail closed at every mapping boundary', () => {
  for (const header of [
    '金额（含税，万元，元）', '金额（元，万元，预估）', '金额（元）（万元）',
    '金额 元（万元，含税）', '金额 万元（元，预估）', '金额 yuan（万元）', '金额 wan（元）',
    '金额（CNY，USD，含税）', '金额（人民币，含税，百万元）',
  ]) {
    const kind = classifyAmountHeader(header).kind
    assert.ok(kind === 'foreign-currency' || kind === 'unsupported-scale', `${header}: ${kind}`)
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'test', sourceLabel: 'test' })
    assert.equal(draft.fields.amount.sourceColumn, null, header)
    const explicit = { ...draft, unit: 'wan' as const, fields: { ...draft.fields, amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const } } }
    assert.equal(parseMappingJson(serializeMappingJson(explicit)).ok, false, header)
    const result = dryRunMappingRows(explicit, [{ 商机ID: 'O1', 商机名称: '项目', 客户: '客户', [header]: '120', 阶段: '商务谈判' }])
    assert.equal(result.ok, false, header)
    assert.equal(result.unitAlert?.severity, 'block', header)
  }
  for (const header of ['金额（含税，万元，人民币）', '金额（元，CNY，预估）', '金额 万元（万元，含税）']) {
    assert.ok(['valid-wan', 'valid-yuan'].includes(classifyAmountHeader(header).kind), header)
  }
})
