import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseCsv } from '../../packages/dsh-deals-butler/src/engine/csv.ts'
import { formatBps, formatCents, parseMoneyToCents, parsePercentToBps } from '../../packages/dsh-deals-butler/src/engine/money.ts'
import { computeQuoteCostsBig, solvePriceAtMarginBig } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { renderOverview } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'

function seeded(seed = 0x5eed1234) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

test('property: CSV and xlsx inline-string readers agree on generated headers, cells and logical row numbers', () => {
  const random = seeded()
  const vocabulary = [
    '商机ID', '优先', ' 保留前后空格 ', 'A,B', 'he said "hi"', 'x<&>y', '00123', '-4', '2026Q4',
    '中文客户', 'line1\nline2', '100.50', '已见决策人',
  ]
  for (let round = 0; round < 20; round += 1) {
    const width = 3 + Math.floor(random() * 4)
    const rows: string[][] = []
    for (let row = 0; row <= 2 + Math.floor(random() * 7); row += 1) {
      rows.push(Array.from({ length: width }, () => vocabulary[Math.floor(random() * vocabulary.length)]))
    }
    const csv = `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`
    const buffer = buildXlsx({
      sheets: [{
        name: 'S',
        xml: worksheetXml(rows.map((row, index) => inlineRow(index + 1, row)).join('')),
      }],
    })
    const csvParsed = parseCsv(csv)
    const xlsxParsed = readXlsxTable(buffer, { sheetName: 'S' })
    assert.deepEqual(xlsxParsed.headers, csvParsed.headers, `round ${round} headers`)
    assert.deepEqual(
      xlsxParsed.records.map((record: any) => ({ rowNumber: record.rowNumber, values: record.values })),
      csvParsed.records.map((record: any) => ({ rowNumber: record.rowNumber, values: record.values })),
      `round ${round} records`,
    )
  }
})

test('property: solved price is the lowest cent that reaches the margin and safely handles a boundary overflow', () => {
  const random = seeded(0x0f0f00d)
  for (let round = 0; round < 80; round += 1) {
    const input = {
      quoteAmountCents: 1000000,
      vatRateBps: [0, 600, 1300][Math.floor(random() * 3)],
      directCostCents: Math.floor(random() * 20_000_000),
      personDaysHundredths: Math.floor(random() * 3000),
      dayRateCents: Math.floor(random() * 500_000),
      warrantyYears: Math.floor(random() * 4),
      warrantyRateBps: Math.floor(random() * 500),
      avgFundedCents: Math.floor(random() * 20_000_000),
      annualCapitalRateBps: Math.floor(random() * 1500),
      fundingDays: Math.floor(random() * 180),
      surchargeRateBps: Math.floor(random() * 1500),
      advanceRatioBps: Math.floor(random() * 10001),
      scopeDefined: true,
      plannedDurationDays: 30 + Math.floor(random() * 300),
    }
    const costs = computeQuoteCostsBig(input)
    const fixedCosts = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
    const marginBps = [1500, 2000, 3000][Math.floor(random() * 3)]
    const solved = solvePriceAtMarginBig(input, marginBps, fixedCosts)
    assert.notEqual(solved.priceCents, null, `round ${round} unexpectedly unsolved`)
    const price = solved.priceCents as bigint
    assert.ok(price >= 0n && price <= BigInt(Number.MAX_SAFE_INTEGER))
    const atPrice = computeQuoteCostsBig({ ...input, quoteAmountCents: Number(price) })
    assert.ok(atPrice.grossMarginBps !== null && atPrice.grossMarginBps >= BigInt(marginBps), `round ${round} price does not reach margin`)
    if (price > 0n) {
      const previous = computeQuoteCostsBig({ ...input, quoteAmountCents: Number(price - 1n) })
      assert.ok(previous.grossMarginBps === null || previous.grossMarginBps < BigInt(marginBps), `round ${round} price is not the lowest qualifying cent`)
    }
  }

  // BUG-051's non-monotonic rounded-margin band: without the minimum-price
  // refinement, binary search lands one step above this exact answer.
  const nonMonotonic = {
    quoteAmountCents: 76_515_850,
    vatRateBps: 1300,
    directCostCents: 50_000_000,
    personDaysHundredths: 10_000,
    dayRateCents: 50_000,
    warrantyYears: 0,
    warrantyRateBps: 1500,
    avgFundedCents: 1000,
    annualCapitalRateBps: 300,
    fundingDays: 0,
    surchargeRateBps: 600,
    advanceRatioBps: 3000,
    scopeDefined: true,
    plannedDurationDays: 100,
  }
  const nonMonotonicCosts = computeQuoteCostsBig(nonMonotonic)
  const nonMonotonicFixed = BigInt(nonMonotonic.directCostCents) + nonMonotonicCosts.laborCostCents + nonMonotonicCosts.financingCostCents
  assert.equal(solvePriceAtMarginBig(nonMonotonic, 1800, nonMonotonicFixed).priceCents, 76_515_850n)
  const beforeKnown = computeQuoteCostsBig({ ...nonMonotonic, quoteAmountCents: 76_515_850 - 1 })
  assert.ok(beforeKnown.grossMarginBps === null || beforeKnown.grossMarginBps < 1800n)

  const huge = {
    quoteAmountCents: 100,
    vatRateBps: 600,
    directCostCents: Number.MAX_SAFE_INTEGER,
    personDaysHundredths: 0,
    dayRateCents: 0,
    warrantyYears: 0,
    warrantyRateBps: 0,
    avgFundedCents: 0,
    annualCapitalRateBps: 0,
    fundingDays: 0,
    surchargeRateBps: 0,
    advanceRatioBps: 0,
    scopeDefined: true,
    plannedDurationDays: 30,
  }
  const hugeCosts = computeQuoteCostsBig(huge)
  const hugeSolve = solvePriceAtMarginBig(huge, 2000, BigInt(huge.directCostCents) + hugeCosts.laborCostCents + hugeCosts.financingCostCents)
  assert.equal(hugeSolve.priceCents, null)
  assert.ok(typeof hugeSolve.reason === 'string' && hugeSolve.reason.length > 0)
})

test('boundary: money and percent parsing refuse a cent/basis-point beyond Number.MAX_SAFE_INTEGER', () => {
  const maxMoney = parseMoneyToCents('90071992547409.91')
  assert.deepEqual(maxMoney, { ok: true, value: 9007199254740991 })
  if (maxMoney.ok) assert.equal(formatCents(maxMoney.value), '¥90,071,992,547,409.91')
  assert.deepEqual(parseMoneyToCents('90071992547409.92'), { ok: false, reason: '数值超出安全整数范围' })
  const maxBps = parsePercentToBps('90071992547409.91')
  assert.deepEqual(maxBps, { ok: true, value: 9007199254740991 })
  if (maxBps.ok) assert.equal(formatBps(maxBps.value), '90071992547409.91%')
  assert.deepEqual(parsePercentToBps('90071992547409.92'), { ok: false, reason: '数值超出安全整数范围' })
  assert.deepEqual(parseMoneyToCents('-0.00'), { ok: true, value: 0 })
})

test('boundary: prototype-key stages stay unknown instead of borrowing Object.prototype probabilities', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-property-proto-'))
  try {
    const dir = join(root, '生意管家')
    const files: Record<string, string> = {
      '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
      '销售/合同.csv': '合同ID,签约日,合同金额\n',
      '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
      '销售/商机表.csv': '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n__proto__,原型阶段,甲,10000,constructor,2026-12-20,是,是,,\n',
    }
    for (const [relative, content] of Object.entries(files)) {
      const target = join(dir, relative)
      mkdirSync(join(target, '..'), { recursive: true })
      writeFileSync(target, content)
    }
    const overview = await runOverview(dir, { asOf: '2026-12-17' })
    assert.equal(overview.gapCoverage.deals.some((deal: any) => deal.opportunityId === '__proto__'), false)
    assert.match(JSON.stringify(overview.unknowns), /阶段不在规则中/)
    assert.doesNotThrow(() => renderOverview(overview))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
