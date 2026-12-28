import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { RISK_DEFINITIONS } from '../../packages/dsh-deals-butler/src/engine/risks.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'

test('every registered M2 risk is evaluated for every opportunity in registry order', async () => {
  const result = await runHealth(DEMO, { asOf: AS_OF })
  const expectedIds = RISK_DEFINITIONS.map((definition) => definition.id)
  const expectedLabels = RISK_DEFINITIONS.map((definition) => definition.label)
  for (const opportunity of result.opportunities) {
    assert.deepEqual(opportunity.risks.map((risk) => risk.id), expectedIds)
    assert.deepEqual(opportunity.risks.map((risk) => risk.label), expectedLabels)
  }
})

test('M2 demo finds the expected flags and keeps insufficient deals as 待核实', async () => {
  const result = await runHealth(DEMO, { asOf: AS_OF })
  assert.equal(result.attention.length, 4)
  assert.equal(result.needsVerification.length, 1)
  assert.equal(result.needsVerification[0].opportunityId, 'OPP-1106')

  const lanshan = result.opportunities.find((deal) => deal.opportunityId === 'OPP-1102')
  assert.equal(lanshan!.health.label, '危险')
  assert.deepEqual(
    lanshan!.risks.filter((risk) => risk.state === '已发现').map((risk) => risk.id),
    ['stagnation', 'competitor', 'promiseBubble', 'decisionChain'],
  )
  assert.equal((lanshan!.risks.find((risk) => risk.id === 'competitor')! as any).confidence, '已证实')
  assert.ok(lanshan!.risks.filter((risk) => risk.state === '已发现').every((risk) => (risk as any).evidence.every((item: any) => item.verified)))

  const jiangbei = result.opportunities.find((deal) => deal.opportunityId === 'OPP-1101')
  assert.equal(jiangbei!.risks.find((risk) => risk.id === 'pipelineInflation')!.state, '已发现')
  assert.equal((jiangbei!.risks.find((risk) => risk.id === 'pipelineInflation')! as any).confidence, '推断')

  const haichuan = result.opportunities.find((deal) => deal.opportunityId === 'OPP-1103')
  assert.equal(haichuan!.risks.find((risk) => risk.id === 'keyContact')!.state, '已发现')
  assert.equal(haichuan!.risks.find((risk) => risk.id === 'decisionChain')!.state, '待核实')
  assert.equal(result.evidenceChecks.length, 10)
  assert.ok(result.evidenceChecks.every((item: any) => item.failed === 0))
})

test('a risk whose original excerpt cannot be verified downgrades to 待核实', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-health-unverified-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,',
      '',
    ].join('\n'))
    writeFileSync(join(data, '销售/信号.csv'), [
      '信号ID,商机ID,日期,类型,内容,来源文件,定位,原文摘录',
      'S1,OPP-X,2026-11-20,竞品提及,友商出现,缺失来源.md,第 1 段,友商已经进入二期。',
      '',
    ].join('\n'))
    const result = await runHealth(data, { asOf: AS_OF })
    const competitor = result.opportunities[0].risks.find((risk) => risk.id === 'competitor')
    assert.equal(competitor!.state, '待核实')
    assert.equal((competitor! as any).confidence, '缺失')
    assert.match(competitor!.detail, /未通过校验/)
    assert.equal(result.flaggedDealCount, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-261: broken signal/interaction CSV masked by keywordless L1 still degrades risks to 待核实', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug261-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
    mkdirSync(join(data, '快照'), { recursive: true })
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,测试单,客户甲,张三,1000000,商务谈判,2026-12-30,是,是,,,',
    ].join('\n'))
    writeFileSync(join(data, '销售/信号.csv'), 'bad,header\n1,2\n')
    writeFileSync(join(data, '销售/互动态.csv'), 'bad,header\n1,2\n')
    writeFileSync(join(data, '原始资料/L1/2026-12-16-客户甲-纪要.md'), '# 客户甲沟通\n\n普通进度沟通，无特殊关键词。\n')
    writeFileSync(join(data, '快照/2026-12-10.json'), JSON.stringify({
      format: 1,
      capturedAt: '2026-12-10',
      opportunities: { 'OPP-1': { amountCents: 100_000_000, stage: '商务谈判' } },
    }))
    const result = await runHealth(data, { asOf: AS_OF })
    const opp = result.opportunities[0]
    assert.equal(opp.health.label, '待核实', `BUG-261: broken CSV must not show 健康: ${JSON.stringify(opp.health)}`)
    for (const riskId of ['stagnation', 'competitor', 'keyContact', 'promiseBubble']) {
      const r = opp.risks.find((item) => item.id === riskId)
      assert.equal(r?.state, '待核实', `BUG-261: ${riskId} must degrade to 待核实 when its CSV failed`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-263: pipelineInflation compares exact rational threshold without rounding false positive', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug263-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '快照'), { recursive: true })
    // 1,000,000.00 -> 1,149,999.99 is +14.999999% (< 15%)
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,边界单,客户甲,张三,1149999.99,商务谈判,2026-12-30,是,是,,,',
    ].join('\n'))
    writeFileSync(join(data, '快照/2026-12-10.json'), JSON.stringify({
      format: 1,
      capturedAt: '2026-12-10',
      opportunities: { 'OPP-1': { amountCents: 100_000_000, stage: '商务谈判' } },
    }))
    const result = await runHealth(data, { asOf: AS_OF })
    const inflation = result.opportunities[0].risks.find((item) => item.id === 'pipelineInflation')
    assert.equal(inflation?.state, '未见异常', `BUG-263: 14.999999% must not flag 已发现: ${JSON.stringify(inflation)}`)
    assert.doesNotMatch(inflation?.detail ?? '', /\+1500 bps/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-439: contract-only L1 document keeps missing signal/interaction risks as 待核实 while preserving provenance', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug439-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,测试单,客户甲,张三,1000000,商务谈判,2026-12-30,是,是,,,',
    ].join('\n'))
    writeFileSync(join(data, '销售/合同.csv'), [
      '合同ID,商机ID,客户,合同名称,签约日,合同金额',
      'HT-1,,客户甲,存量合同,2026-10-01,500000',
    ].join('\n'))
    writeFileSync(join(data, '原始资料/L1/2026-12-15-HT-1-催款.md'), [
      '---',
      'date: 2026-12-15',
      'contractId: HT-1',
      '---',
      '# 催款纪要',
      '',
      '对方财务预计下周付款。',
    ].join('\n'))

    const contractOnly = await runHealth(data, { asOf: AS_OF })
    const opp = contractOnly.opportunities[0]
    for (const riskId of ['competitor', 'keyContact', 'promiseBubble']) {
      const r = opp.risks.find((item) => item.id === riskId)
      assert.equal(r?.state, '待核实', `BUG-439: contract-only L1 must not promote ${riskId} to 未见异常`)
    }
    assert.equal(
      contractOnly.assumptions.some((line) => line.includes('L1 本地导出按固定关键词规则')),
      false,
      'BUG-439: contract-only L1 must not add opportunity L1 keyword assumption',
    )
    assert.equal(
      contractOnly.unknowns.some((u) => (u.item === '信号表' || u.item === '互动态') && u.reason.includes('L1')),
      false,
      'BUG-439: contract-only L1 must not claim signals/interactions came from L1',
    )
    assert.ok(
      contractOnly.sources.read.some((item) => item.file === '原始资料/L1/2026-12-15-HT-1-催款.md'),
      'BUG-439: contract L1 doc must remain visible in sources.read for provenance',
    )

    // Complementary control: adding an opportunity-level L1 doc activates L1 fallback for missing CSVs
    writeFileSync(join(data, '原始资料/L1/2026-12-16-客户甲-例会.md'), '# 例会\n\n确认下周复盘。\n')
    const withOppL1 = await runHealth(data, { asOf: AS_OF })
    const opp2 = withOppL1.opportunities[0]
    assert.equal(opp2.risks.find((item) => item.id === 'competitor')?.state, '未见异常')
    assert.equal(withOppL1.assumptions.some((line) => line.includes('L1 本地导出按固定关键词规则')), true)
    assert.ok(withOppL1.sources.read.some((item) => item.file === '原始资料/L1/2026-12-15-HT-1-催款.md'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
