import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const AS_OF = '2026-12-27'

function makeWorkspace() {
  const root = mkdtempSync(join(tmpdir(), 'deals-mapped-excerpt-'))
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  return { root, data }
}

function canonicalWanMapping() {
  return {
    schemaVersion: 1,
    unit: 'wan',
    amountMultiplierToCents: 1_000_000,
    stageMap: { Negotiation: '商务谈判' },
    fields: {
      id: { sourceColumn: '商机ID' },
      name: { sourceColumn: '商机名称' },
      customer: { sourceColumn: '客户' },
      amount: { sourceColumn: '金额' },
      stage: { sourceColumn: '阶段' },
      budgetSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
      decisionMakerSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
    },
  }
}

function excerptAmount(excerpt: string): string | undefined {
  return /(?:^|；)金额=([^;；]*)/.exec(excerpt)?.[1]
}

function excerptStage(excerpt: string): string | undefined {
  return /(?:^|；)阶段=([^;；]*)/.exec(excerpt)?.[1]
}

test('mapped canonical-header table evidence on health and dealBoard shows mapped amount and stage, not pre-mapping raw cells', async () => {
  const { root, data } = makeWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日',
      'OPP-526,映射同名列,测试客户,120,Negotiation,2026-12-30',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify(canonicalWanMapping(), null, 2))

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.status, 'read', table.reason)
    assert.equal(table.mappingApplied, true)
    assert.equal(table.rows[0]?.raw['金额'], '120')
    assert.equal(table.rows[0]?.raw['阶段'], 'Negotiation')
    assert.equal(table.rows[0]?.fields.amount, '1200000.00')
    assert.equal(table.rows[0]?.fields.stage, '商务谈判')

    const health = await runHealth(data, { asOf: AS_OF })
    const healthOpp = health.opportunities.find((item) => item.opportunityId === 'OPP-526')
    assert.ok(healthOpp, 'health must evaluate the mapped opportunity')
    assert.equal(healthOpp.amountCents, 120_000_000)
    assert.equal(healthOpp.stage, '商务谈判')
    const healthExcerpt = healthOpp.evidence?.[0]?.excerpt ?? ''
    assert.equal(excerptAmount(healthExcerpt), table.rows[0]?.fields.amount, `health excerpt must use mapped amount, got: ${healthExcerpt}`)
    assert.equal(excerptStage(healthExcerpt), table.rows[0]?.fields.stage, `health excerpt must use mapped stage, got: ${healthExcerpt}`)
    assert.equal(healthExcerpt.includes('Negotiation'), false, `health excerpt must not keep pre-mapping stage: ${healthExcerpt}`)
    assert.equal(healthOpp.evidence?.[0]?.verified, true)

    const snapshot = await buildHomeSnapshot(data, { asOf: AS_OF })
    const boardDeal = snapshot.dealBoard?.deals.find((deal: { id?: string; sourceId?: string }) => deal.id === 'OPP-526' || deal.sourceId === 'OPP-526')
    assert.ok(boardDeal, 'dealBoard must include the mapped opportunity')
    assert.equal(boardDeal.amountCents, 120_000_000)
    assert.equal(boardDeal.stageText, '商务谈判')
    const boardExcerpt = (boardDeal.evidences ?? []).map((item: { excerpt?: string }) => item.excerpt ?? '').join('\n')
    assert.equal(excerptAmount(boardDeal.evidences?.[0]?.excerpt ?? ''), table.rows[0]?.fields.amount, `dealBoard excerpt must use mapped amount, got: ${boardExcerpt}`)
    assert.equal(excerptStage(boardDeal.evidences?.[0]?.excerpt ?? ''), table.rows[0]?.fields.stage, `dealBoard excerpt must use mapped stage, got: ${boardExcerpt}`)
    assert.equal((boardDeal.evidences?.[0]?.excerpt ?? '').includes('Negotiation'), false, `dealBoard excerpt must not keep pre-mapping stage: ${boardExcerpt}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mapped heterogeneous source columns still excerpt the computed canonical amount and stage', async () => {
  const { root, data } = makeWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日',
      'OPP-526H,异构列映射,岚山港,120,Negotiation,2026-12-30',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      stageMap: { Negotiation: '商务谈判' },
      fields: {
        id: { sourceColumn: 'deal_code' },
        name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' },
        amount: { sourceColumn: 'amount_wan' },
        stage: { sourceColumn: 'deal_stage' },
        budgetSeen: { sourceColumn: null },
        decisionMakerSeen: { sourceColumn: null },
      },
    }, null, 2))

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.mappingApplied, true)
    assert.equal(table.rows[0]?.fields.amount, '1200000.00')
    assert.equal(table.rows[0]?.fields.stage, '商务谈判')

    const health = await runHealth(data, { asOf: AS_OF })
    const healthOpp = health.opportunities.find((item) => item.opportunityId === 'OPP-526H')
    assert.ok(healthOpp)
    assert.equal(healthOpp.amountCents, 120_000_000)
    const healthExcerpt = healthOpp.evidence?.[0]?.excerpt ?? ''
    assert.notEqual(healthExcerpt, '（该行无文字内容）')
    assert.equal(excerptAmount(healthExcerpt), table.rows[0]?.fields.amount, `heterogeneous mapping excerpt must use mapped amount, got: ${healthExcerpt}`)
    assert.equal(excerptStage(healthExcerpt), '商务谈判', `heterogeneous mapping excerpt must use mapped stage, got: ${healthExcerpt}`)

    const snapshot = await buildHomeSnapshot(data, { asOf: AS_OF })
    const boardDeal = snapshot.dealBoard?.deals.find((deal: { id?: string; sourceId?: string }) => deal.id === 'OPP-526H' || deal.sourceId === 'OPP-526H')
    assert.ok(boardDeal)
    assert.equal(boardDeal.amountCents, 120_000_000)
    const boardExcerpt = boardDeal.evidences?.[0]?.excerpt ?? ''
    assert.equal(excerptAmount(boardExcerpt), table.rows[0]?.fields.amount, `dealBoard heterogeneous excerpt must use mapped amount, got: ${boardExcerpt}`)
    assert.equal(excerptStage(boardExcerpt), '商务谈判', `dealBoard heterogeneous excerpt must use mapped stage, got: ${boardExcerpt}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('unmapped standard opportunity table keeps evidence excerpts aligned with the raw standard cells', async () => {
  const { root, data } = makeWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-STD,标准表,测试客户,1200000,商务谈判,2026-12-30,是,是',
    ].join('\n'))

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.status, 'read', table.reason)
    assert.equal(table.mappingApplied, undefined)
    assert.equal(table.rows[0]?.raw['金额'], '1200000')
    assert.equal(table.rows[0]?.fields.amount, '1200000')

    const health = await runHealth(data, { asOf: AS_OF })
    const healthOpp = health.opportunities.find((item) => item.opportunityId === 'OPP-STD')
    assert.ok(healthOpp)
    assert.equal(healthOpp.amountCents, 120_000_000)
    assert.equal(healthOpp.stage, '商务谈判')
    const healthExcerpt = healthOpp.evidence?.[0]?.excerpt ?? ''
    assert.equal(excerptAmount(healthExcerpt), '1200000', `unmapped health excerpt must keep the standard amount cell, got: ${healthExcerpt}`)
    assert.equal(excerptStage(healthExcerpt), '商务谈判', `unmapped health excerpt must keep the standard stage cell, got: ${healthExcerpt}`)

    const snapshot = await buildHomeSnapshot(data, { asOf: AS_OF })
    const boardDeal = snapshot.dealBoard?.deals.find((deal: { id?: string; sourceId?: string }) => deal.id === 'OPP-STD' || deal.sourceId === 'OPP-STD')
    assert.ok(boardDeal)
    assert.equal(boardDeal.amountCents, 120_000_000)
    const boardExcerpt = boardDeal.evidences?.[0]?.excerpt ?? ''
    assert.equal(excerptAmount(boardExcerpt), '1200000', `unmapped dealBoard excerpt must keep the standard amount cell, got: ${boardExcerpt}`)
    assert.equal(excerptStage(boardExcerpt), '商务谈判', `unmapped dealBoard excerpt must keep the standard stage cell, got: ${boardExcerpt}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('complete standard headers ignore leftover mapping so excerpts stay on the unmapped yuan cells', async () => {
  const { root, data } = makeWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-LEFT,标准表遗留映射,测试客户,1200000,商务谈判,2026-12-30,是,是',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify(canonicalWanMapping(), null, 2))

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.status, 'read', table.reason)
    assert.equal(table.mappingApplied, undefined, 'complete standard headers must keep mapping inactive')
    assert.equal(table.rows[0]?.fields.amount, '1200000')

    const health = await runHealth(data, { asOf: AS_OF })
    const healthOpp = health.opportunities.find((item) => item.opportunityId === 'OPP-LEFT')
    assert.ok(healthOpp)
    assert.equal(healthOpp.amountCents, 120_000_000)
    const healthExcerpt = healthOpp.evidence?.[0]?.excerpt ?? ''
    assert.equal(excerptAmount(healthExcerpt), '1200000', `inactive mapping must not rescale excerpt amount, got: ${healthExcerpt}`)
    assert.equal(excerptStage(healthExcerpt), '商务谈判')

    const snapshot = await buildHomeSnapshot(data, { asOf: AS_OF })
    const boardDeal = snapshot.dealBoard?.deals.find((deal: { id?: string; sourceId?: string }) => deal.id === 'OPP-LEFT' || deal.sourceId === 'OPP-LEFT')
    assert.ok(boardDeal)
    assert.equal(boardDeal.amountCents, 120_000_000)
    assert.equal(excerptAmount(boardDeal.evidences?.[0]?.excerpt ?? ''), '1200000')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
