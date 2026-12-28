import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot, findEvidenceById } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { previewPastedQuote } from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { evaluateSingleQuote } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function collectEvidence(value: any, found: any[] = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidence(item, found)
    return found
  }
  if (value === null || typeof value !== 'object') return found
  if (typeof value.kind === 'string' && typeof value.file === 'string'
    && typeof value.excerpt === 'string' && typeof value.verified === 'boolean') {
    found.push((value as any))
  }
  for (const child of Object.values(value)) collectEvidence(child, found)
  return found
}

test('home snapshot carries the host-provided demo fact and no unsupported most-likely wording', async () => {
  const plain = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  assert.equal(plain.demo, false, 'demo must not be guessed from the data path')
  assert.doesNotMatch(plain.overview.headline, /最可能/)

  const shown = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17', demo: true })
  assert.equal(shown.demo, true)
})

test('home snapshot evidence carries stable opaque ids used by the evidence reader', async () => {
  const first = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  const evidence = collectEvidence(first)
  assert.ok(evidence.length > 0)
  assert.ok(evidence.every((item) => /^ev_[0-9a-f]{20}$/.test((item as any).evidenceId)))
  assert.equal(findEvidenceById(first, (evidence[0] as any).evidenceId), evidence[0])
  assert.equal(findEvidenceById(first, 'ev_00000000000000000000'), null)

  const second = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  assert.deepEqual(collectEvidence(second).map((item) => (item as any).evidenceId), evidence.map((item) => (item as any).evidenceId))
})

test('home snapshot exposes effectiveRules, structured overdue collections, and generic crossBrief links', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  assert.equal(snap.effectiveRules?.quote?.floorMarginBps, 1200)
  assert.equal(snap.effectiveRules?.highConfidenceMinBps, 6000)
  assert.ok(Array.isArray(snap.overview.collections.items))
  const overdue = snap.overview.collections.items.filter((item: any) => item.overdue)
  assert.equal(overdue.length, 1)
  assert.equal(overdue[0].contractId, 'HT-2026-047')
  assert.equal(overdue[0].customer, '宁海化工')
  assert.equal(overdue[0].outstandingCents, 75_000_000)
  assert.equal(overdue[0].overdueDays, 3)

  assert.ok(snap.crossBrief)
  assert.equal(snap.crossBrief.quoteOpportunityLinks['BJ-2026-1201'], 'OPP-1101')
  assert.equal(snap.crossBrief.priorityAlerts.length, 3)
  assert.deepEqual(snap.crossBrief.priorityAlerts.map((a: any) => a.id), ['quote-breach', 'gap-hero-danger', 'cash-overdue-closing'])
  for (const alert of snap.crossBrief.priorityAlerts) {
    assert.doesNotMatch(String(alert.summary ?? ''), /[。，]{2}|。。/, `alert ${alert.id} summary has double punctuation: ${alert.summary}`)
  }
})

test('quote-to-opportunity link prefers optional 商机ID and degrades to null on ambiguity', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'deals-crosslink-'))
  try {
    mkdirSync(join(dir, '销售'), { recursive: true })
    mkdirSync(join(dir, '报价'), { recursive: true })
    writeFileSync(join(dir, '销售/目标.csv'), '季度,目标金额\n2026Q4,10000000\n')
    writeFileSync(join(dir, '销售/合同.csv'), '合同ID,签约日,合同金额\nHT-1,2026-10-10,10000000\n')
    writeFileSync(join(dir, '销售/回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\nHT-1,2026-12-30,10000000,10000000\n')
    writeFileSync(join(dir, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'O-1,同名项目,客户甲,2000000,商务谈判,2026-12-28,是,是',
      'O-2,同名项目,客户甲,2000000,商务谈判,2026-12-29,是,是',
      'O-3,指定项目,客户乙,3000000,商务谈判,2026-12-30,是,是',
      'O-4,缺客户项目,,3000000,商务谈判,2026-12-30,是,是',
    ].join('\n'))
    writeFileSync(join(dir, '报价/报价单.csv'), [
      '报价ID,商机ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
      'Q-EXPLICIT,O-3,别名工程,客户乙,工程,10000000,9%,3000000,100,1000,2,1%,1000000,5%,60,12%,50%,是,60,2026-12-10',
      'Q-AMBIG,,同名项目,客户甲,工程,10000000,9%,3000000,100,1000,2,1%,1000000,5%,60,12%,50%,是,60,2026-12-10',
      'Q-BLANK-OPP-CUST,,缺客户项目,客户丙,工程,10000000,9%,3000000,100,1000,2,1%,1000000,5%,60,12%,50%,是,60,2026-12-10',
    ].join('\n'))
    const snap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18' })
    assert.equal(snap.crossBrief.quoteOpportunityLinks['Q-EXPLICIT'], 'O-3')
    assert.equal(snap.crossBrief.quoteOpportunityLinks['Q-AMBIG'], null)
    assert.equal(snap.crossBrief.quoteOpportunityLinks['Q-BLANK-OPP-CUST'], null)
    // Clean data: target covered, no overdue, no floor breach, no danger deal -> 0 alerts
    assert.equal(snap.crossBrief.priorityAlerts.length, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})


test('BUG-380: snapshot.effectiveRules carries the 01-fixed-delivery Layer-1 thresholds so paste preview matches the real quote', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-home-l1-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const ov = join(dir, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(ov, { recursive: true })
    writeFileSync(join(ov, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery', thresholds: { floorMarginBps: 2200, targetMarginBps: 2800 },
    }))
    const snap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18' })
    const q: any = snap.quotes.quotes[0]
    assert.equal(snap.effectiveRules.quote.floorMarginBps, q.quoteRules.floorMarginBps, 'effectiveRules/match quoteRules must agree')
    assert.equal(snap.effectiveRules.quote.targetMarginBps, q.quoteRules.targetMarginBps)
    assert.equal(snap.effectiveRules.quote.floorMarginBps, 2200)
    const preview: any = previewPastedQuote('客户要求含税压到 950 万', snap, q.quoteId)
    const sim = evaluateSingleQuote({ ...q.inputs, quoteAmountCents: 950_000_000 }, snap.effectiveRules.quote)
    assert.equal(preview?.simVerdict, sim.verdict, 'paste preview verdict must match the effective-threshold quote')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('BUG-449: buildHomeSnapshot populates effectiveRules.quote from fixed-delivery archetype even when 报价单.csv is missing or empty', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-home-no-quotes-'))
  try {
    mkdirSync(join(dir, '销售'), { recursive: true })
    writeFileSync(join(dir, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'O-1,测试项目,客户甲,2000000,商务谈判,2026-12-28,是,是',
    ].join('\n'))
    const ovDir = join(dir, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(ovDir, { recursive: true })
    writeFileSync(join(ovDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 1600, targetMarginBps: 2400 },
    }))

    // Missing 报价/报价单.csv
    const missingSnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    const missingArch = missingSnap.archetypes.blueprints.find((b: any) => b.id === 'fixed-delivery')
    assert.equal(missingArch.thresholds.floorMarginBps, 1600)
    assert.equal(missingArch.thresholds.targetMarginBps, 2400)
    assert.equal(missingSnap.effectiveRules.quote.floorMarginBps, 1600)
    assert.equal(missingSnap.effectiveRules.quote.targetMarginBps, 2400)

    // Empty (header-only) 报价/报价单.csv + non-threshold quote rule keys preserved
    writeFileSync(join(dir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1300, targetMarginBps: 1900, historyDeviationThresholdBps: 2100, minHistoricalSamples: 4 },
    }))
    mkdirSync(join(dir, '报价'), { recursive: true })
    writeFileSync(
      join(dir, '报价/报价单.csv'),
      '报价ID,商机ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期\n',
    )
    const emptySnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(emptySnap.quotes.quotes.length, 0)
    assert.equal(emptySnap.effectiveRules.quote.floorMarginBps, 1600)
    assert.equal(emptySnap.effectiveRules.quote.targetMarginBps, 2400)
    assert.equal(emptySnap.effectiveRules.quote.historyDeviationThresholdBps, 2100)
    assert.equal(emptySnap.effectiveRules.quote.minHistoricalSamples, 4)

    // Negative control: no Layer-1 override -> 规则.json values apply cleanly without quotes
    rmSync(ovDir, { recursive: true, force: true })
    const rulesOnlySnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(rulesOnlySnap.effectiveRules.quote.floorMarginBps, 1300)
    assert.equal(rulesOnlySnap.effectiveRules.quote.targetMarginBps, 1900)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
