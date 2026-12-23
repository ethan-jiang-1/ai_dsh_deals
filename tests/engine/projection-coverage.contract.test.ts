import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { renderHealth, renderOverview, renderQuotes } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const OPP_HEADER = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口'

function evidenceBackedRecordArrays(value: any) {
  const found: { path: string; rows: any[] }[] = []
  const seen = new WeakSet()
  const visit = (current: any, path: string) => {
    if (current === null || typeof current !== 'object' || seen.has(current)) return
    seen.add(current)
    if (Array.isArray(current)) {
      if (current.length > 0 && current.every((row: any) => row !== null && typeof row === 'object' && Array.isArray(row.evidence))) {
        found.push({ path, rows: current })
      }
      current.forEach((row: any, index: number) => visit(row, `${path}[${index}]`))
      return
    }
    for (const [key, child] of Object.entries(current)) visit(child, `${path}.${key}`)
  }
  visit(value, '')
  return found
}

function assertProjectedGroup(text: string, group: { path: string; rows: any[] }) {
  const lines = text.split('\n')
  for (const row of group.rows) {
    const labels = [row.opportunityId, row.contractId, row.quoteId, row.period, row.sourceSystem, row.name, row.customer]
      .filter((item: any) => typeof item === 'string' && item !== '')
    assert.ok(labels.length > 0, `${group.path} row has no stable identifier`)
    const evidenceFiles = [...new Set(row.evidence.map((evidence: any) => String(evidence.file)))]
    assert.ok(evidenceFiles.length > 0, `${group.path} row has no evidence file`)
    const projected = lines.some((_, index) => {
      // Multi-line records (gap deals) put the source on the following line;
      // a four-line block is enough for every current record and still pairs
      // the identity with its own source instead of finding them anywhere in
      // the whole document.
      const block = lines.slice(index, index + 4).join('\n')
      return labels.every((label: string) => block.includes(label))
        && evidenceFiles.every((file) => block.includes(file as string))
    })
    assert.ok(projected, `${group.path} row ${JSON.stringify(labels)} is not rendered with its own evidence`)
  }
}

function assertAllProjected(overview: any) {
  const text: string = renderOverview(overview)
  const groups = evidenceBackedRecordArrays(overview)
  for (const group of groups) assertProjectedGroup(text, group)
  return { count: groups.length, paths: groups.map((group) => group.path) }
}

test('projection oracle walks every evidence-backed overview rows into model-visible text', async () => {
  const overview = await runOverview(DEMO, { asOf: '2026-12-17' })
  const result = assertAllProjected(overview)
  assert.ok(result.paths.includes('.gapCoverage.deals'))
  assert.ok(result.paths.includes('.weekOverWeek.changes'))
  assert.ok(result.paths.includes('.collections.items'))
})

test('projection oracle covers receivable reconciliation records and their evidence', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-projection-'))
  try {
    const dir = join(root, '生意管家')
    const files: Record<string, string> = {
      '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
      '销售/合同.csv': '合同ID,签约日,合同金额\n',
      '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
      '销售/商机表.csv': `${OPP_HEADER}\nO1,单,甲,1000,线索,2026-11-01,是,是,,\n`,
      '财务/应收对账.csv': '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,对账差异\n',
    }
    for (const [relative, content] of Object.entries(files)) {
      const target = join(dir, relative)
      mkdirSync(join(target, '..'), { recursive: true })
      writeFileSync(target, content)
    }
    const overview = await runOverview(dir, { asOf: '2026-12-17' })
    const result = assertAllProjected(overview)
    assert.ok(result.paths.includes('.collections.reconciliation.items'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-272: renderOverview explicitly prints all non-null core figures when gapCents is 0 or null', () => {
  const base = {
    quarter: '2026Q4',
    asOf: '2026-12-17',
    figureEvidence: { target: [], signed: [], highConfidence: [] },
    gapCoverage: { deals: [], neededCents: 0 },
    weekOverWeek: { available: false, reason: '无快照' },
    collections: { available: false },
    unknowns: [],
    assumptions: [],
    sources: { read: [], skipped: [] },
  }
  const zeroGapText = renderOverview({
    ...base,
    headline: '本季目标 ¥1,000,000 已刚好被已签与高置信在途覆盖。',
    figures: {
      targetCents: 100_000_000,
      signedCents: 60_000_000,
      highConfidenceCents: 40_000_000,
      gapCents: 0,
      confidence: { target: '已证实', signed: '已证实', highConfidence: '推断', gap: '推断' },
    },
  })
  assert.match(zeroGapText, /600,000/, 'gapCents=0 must still print signedCents')
  assert.match(zeroGapText, /400,000/, 'gapCents=0 must still print highConfidenceCents')

  const nullGapText = renderOverview({
    ...base,
    headline: '本季缺口暂时算不出来：缺少已签。',
    figures: {
      targetCents: 100_000_000,
      signedCents: null,
      highConfidenceCents: 40_000_000,
      gapCents: null,
      confidence: { target: '已证实', signed: '缺失', highConfidence: '推断', gap: '缺失' },
    },
  })
  assert.match(nullGapText, /1,000,000/, 'gapCents=null must still print targetCents')
  assert.match(nullGapText, /400,000/, 'gapCents=null must still print highConfidenceCents')
  assert.match(nullGapText, /（缺失）/, 'null figures must render as （缺失）')
})

test('BUG-273: renderQuotes guards null deltaBps and renderHealth preserves healthy single-deal details and unverified risk evidence', () => {
  const quoteText = renderQuotes({
    asOf: '2026-12-17',
    headline: 'test',
    unknowns: [],
    assumptions: [],
    sources: { read: [], skipped: [] },
    invalidQuotes: [],
    quotes: [{
      quoteId: 'Q-0',
      project: '零报价',
      customer: '',
      projectType: '标准',
      verdict: '待核实',
      confidence: '缺失',
      verdictReason: '零报价',
      trueMarginBps: null,
      targetMarginBps: 1800,
      floorMarginBps: 1200,
      floorPriceCents: null,
      targetPriceCents: null,
      inputs: { quoteAmountCents: 0 },
      costs: { categories: [], totalCents: 0, revenueExVatCents: 0 },
      sensitivity: [
        { label: '人天加一成', marginBps: null, deltaBps: null },
        { label: '账期拖三十天', marginBps: 1000, deltaBps: 100 },
      ],
      historyDeviation: { available: false, reason: '无历史' },
      evidence: [],
      unknowns: [],
      mustNegotiateText: '必须谈的条款：无。',
    }],
  })
  assert.doesNotMatch(quoteText, /\+（缺失）/, 'null deltaBps must never render as +（缺失）')
  assert.match(quoteText, /人天加一成 （缺失）（（缺失））/)
  assert.match(quoteText, /账期拖三十天 10\.00%（\+1\.00%）/)

  const healthyText = renderHealth({
    asOf: '2026-12-17',
    headline: '已读材料中未发现风险；覆盖 1 单商机。',
    attention: [],
    needsVerification: [],
    opportunities: [{
      opportunityId: 'O-OK',
      name: '健康大单',
      amountCents: 50_000_000,
      stage: '商务谈判',
      health: { label: '健康', flaggedCount: 0, unknownCount: 0 },
      risks: [{ state: '未发现', label: '竞争对手', detail: '无异常' }],
    }],
    unknowns: [],
    assumptions: [],
    evidenceChecks: [],
    sources: { read: [], skipped: [] },
  })
  assert.match(healthyText, /O-OK/)
  assert.match(healthyText, /健康大单/)
  assert.match(healthyText, /500,000/)
  assert.match(healthyText, /商务谈判/)
  assert.match(healthyText, /健康/)
  assert.match(healthyText, /竞争对手/)

  const unverifiedText = renderHealth({
    asOf: '2026-12-17',
    headline: '有待核实项。',
    attention: [{
      opportunityId: 'O-ATT',
      name: '关注单',
      amountCents: 10_000_000,
      stage: '方案报价',
      health: { label: '警告', flaggedCount: 0, unknownCount: 1 },
      risks: [{
        state: '待核实',
        label: '范围蔓延',
        detail: '待核实原文',
        evidence: [{ file: '原始资料/note.md', locator: '第 2 段', excerpt: '关注单未核验摘录', verified: false }],
      }],
    }],
    needsVerification: [{
      opportunityId: 'O-BAD',
      name: '核实单',
      health: { label: '待核实' },
      risks: [{
        state: '待核实',
        label: '竞品压价',
        detail: '未通过原文校验',
        evidence: [{ file: '原始资料/bad.md', locator: '第 3 段', excerpt: '虚假摘录', verified: false }],
      }],
    }],
    unknowns: [],
    assumptions: [],
    evidenceChecks: [],
    sources: { read: [], skipped: [] },
  })
  assert.match(unverifiedText, /关注单未核验摘录/)
  assert.match(unverifiedText, /第 2 段/)
  assert.match(unverifiedText, /虚假摘录/)
  assert.match(unverifiedText, /第 3 段/)
})
