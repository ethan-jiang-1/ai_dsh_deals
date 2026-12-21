#!/usr/bin/env node
/**
 * Track B large-scale wall-clock benchmark harness (`pnpm bench`).
 *
 * Synthesizes an enterprise-scale workspace under os.tmpdir() and reports
 * timings, payload sizes, throughput, and heap/RSS delta.
 *
 *   pnpm bench
 *   pnpm bench -- --json
 *   pnpm bench -- --assert-budget
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { performance } from 'node:perf_hooks'
import { parseCsv } from '../packages/dsh-deals-butler/src/engine/csv.ts'
import { readXlsxTable } from '../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { buildHomeSnapshot } from '../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateDealEconomics, type DealAnalyzeInput } from '../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../tests/helpers/xlsx.ts'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const CLIENT_BUNDLE = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js')
const jsonMode = process.argv.includes('--json')
const assertBudget = process.argv.includes('--assert-budget')

function makeOppCsv(rows: number): string {
  const lines = ['商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注']
  for (let i = 1; i <= rows; i += 1) {
    lines.push(`OPP-${i},大型商机-${i},客户-${i % 50},王五,${100000 + i * 500},${i % 3 === 0 ? '商务谈判' : '方案评估'},2026-12-28,是,是,,,`)
  }
  return `${lines.join('\n')}\n`
}

function makeQuoteCsv(rows: number): string {
  const lines = ['报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期']
  for (let i = 1; i <= rows; i += 1) {
    lines.push(`QT-${i},大型报价-${i},客户-${i % 50},软件,${500000 + i * 1000},6%,200000,20,2000,1,2%,100000,6%,60,12%,30%,是,45,2026-12-10`)
  }
  return `${lines.join('\n')}\n`
}

function makeXlsxBuffer(rows: number): Buffer {
  const matrix = [['商机ID', '商机名称', '客户', '金额', '阶段']]
  for (let i = 1; i <= rows; i += 1) {
    matrix.push([`OPP-${i}`, `表格商机-${i}`, `客户-${i % 50}`, String(100000 + i * 500), '商务谈判'])
  }
  return buildXlsx({
    sheets: [{ name: '商机表', xml: worksheetXml(matrix.map((r, idx) => inlineRow(idx + 1, r)).join('')) }],
  })
}

const ARCHETYPE_SAMPLES: DealAnalyzeInput[] = [
  {
    archetypeId: 'fixed-delivery', dealId: 'B1', title: 'fixed', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    fixedDelivery: {
      quoteInput: {
        quoteAmountCents: 800_000_000, vatRateBps: 900, directCostCents: 300_000_000,
        personDaysHundredths: 100_000, dayRateCents: 180_000, warrantyYears: 2, warrantyRateBps: 150,
        avgFundedCents: 200_000_000, annualCapitalRateBps: 600, fundingDays: 120,
        surchargeRateBps: 1200, advanceRatioBps: 2000, scopeDefined: true, plannedDurationDays: 120,
      },
    },
  },
  {
    archetypeId: 'trade-epc', dealId: 'B2', title: 'epc', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    tradeEpc: {
      quoteAmountCents: 1_000_000_000, vatRateBps: 1300, bomCostCents: 750_000_000, bomVatRateBps: 1300,
      logisticsAndInstallCents: 20_000_000, logisticsVatRateBps: 600, surchargeRateBps: 1200,
      rebateRateBps: 200, rebateLocked: true, customerAdvanceBps: 2000, retentionBps: 1000,
      upstreamPrepayBps: 5000, supplierPayDays: 30, customerPayDays: 90, retentionExtraDays: 30,
      annualCapitalRateBps: 600, floorNetMarginBps: 600, targetNetMarginBps: 1200, peakCashCapCents: 500_000_000,
    },
  },
  {
    archetypeId: 'recurring-saas', dealId: 'B3', title: 'saas', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    recurringSaas: {
      seats: 200, listAnnualPriceCents: 360_000, discountBps: 1000, contractYears: 3, renewalLocked: true,
      onboardingFeeCents: 5_000_000, onboardingCostCents: 15_000_000, cacCents: 20_000_000,
      variableCloudOpsBps: 1500, vatRateBps: 600, surchargeRateBps: 1200, billingFrequency: 'annual',
      annualCapitalRateBps: 600, maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 80,
      floorMarginBps: 2000, targetMarginBps: 4000,
    },
  },
  {
    archetypeId: 'time-material', dealId: 'B4', title: 'tm', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    timeMaterial: {
      roles: [{ role: '开发', count: 5, months: 6, monthlyRateCents: 3_000_000, monthlyCostCents: 1_900_000 }],
      scaleBps: 10000, discountBps: 500, idleRateBps: 1000, billingCycleDays: 60,
      vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600, overtimeCappedFree: false,
      floorMarginBps: 2000, targetMarginBps: 3000,
    },
  },
  {
    archetypeId: 'milestone-mfg', dealId: 'B5', title: 'mfg', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    milestoneMfg: {
      orderQty: 1000, unitPriceCents: 200_000, unitMaterialProcessCostCents: 100_000, scrapRateBps: 300,
      nreCostCents: 30_000_000, customerNreShareBps: 5000, vatRateBps: 1300, surchargeRateBps: 1200,
      customerAdvanceBps: 3000, prepayMaterialDays: 45, annualCapitalRateBps: 600, moqBindingClause: true,
      floorMarginBps: 1500, targetMarginBps: 2400,
    },
  },
  {
    archetypeId: 'general-fallback', dealId: 'B6', title: 'fb', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [],
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 60_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000,
      hasCriticalCostUnknown: false,
    },
  },
]

async function main() {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-scale-bench-'))
  const dataDir = join(scratch, '生意管家')
  try {
    mkdirSync(join(dataDir, '销售'), { recursive: true })
    mkdirSync(join(dataDir, '报价'), { recursive: true })
    mkdirSync(join(dataDir, '原始资料', 'L1'), { recursive: true })

    const oppCsv = makeOppCsv(2000)
    const quoteCsv = makeQuoteCsv(1000)
    const xlsxBuf = makeXlsxBuffer(500)

    writeFileSync(join(dataDir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,100000000\n')
    writeFileSync(join(dataDir, '销售', '商机表.csv'), oppCsv)
    writeFileSync(join(dataDir, '销售', '合同.csv'), '合同ID,商机ID,客户,合同名称,签约日,合同金额\nCT-1,OPP-1,客户-1,合同,2026-11-10,500000\n')
    writeFileSync(join(dataDir, '销售', '回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\nCT-1,2026-12-01,200000,50000\n')
    writeFileSync(join(dataDir, '报价', '报价单.csv'), quoteCsv)
    writeFileSync(join(dataDir, '报价', '历史项目.csv'), '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\nHIS-1,软件,22,2000,50,35%\n')
    for (let i = 1; i <= 200; i += 1) {
      writeFileSync(
        join(dataDir, '原始资料', 'L1', `2026-12-10-OPP-${i}-note.md`),
        `---\noppId: OPP-${i}\ndate: 2026-12-10\nkind: 纪要\n---\n\n预算确认中，待签约。\n`,
      )
    }

    const memBefore = process.memoryUsage()

    const tCsv0 = performance.now()
    const parsedCsv = parseCsv(oppCsv)
    const csvMs = performance.now() - tCsv0

    const tXlsx0 = performance.now()
    const parsedXlsx = readXlsxTable(xlsxBuf, { sheetName: '商机表' })
    const xlsxMs = performance.now() - tXlsx0

    const tSnap0 = performance.now()
    const snapshot = await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })
    const snapMs = performance.now() - tSnap0
    const snapKb = Buffer.byteLength(JSON.stringify(snapshot, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)), 'utf8') / 1024

    const tEcon0 = performance.now()
    const iterations = 100
    for (let i = 0; i < iterations; i += 1) {
      for (const sample of ARCHETYPE_SAMPLES) evaluateDealEconomics(sample)
    }
    const econMs = performance.now() - tEcon0
    const totalEvals = iterations * ARCHETYPE_SAMPLES.length
    const econOpsPerSec = Math.round((totalEvals / Math.max(0.001, econMs)) * 1000)

    const bundleSource = readFileSync(CLIENT_BUNDLE, 'utf8')
    const bundleBytes = Buffer.byteLength(bundleSource, 'utf8')
    const tVm0 = performance.now()
    const windowObj: any = { __ModuleLoader__: { load() {} } }
    vm.runInNewContext(bundleSource, { window: windowObj, fetch: async () => new Response('{}'), AbortController, console })
    const vmLoadMs = performance.now() - tVm0

    const memAfter = process.memoryUsage()
    const report = {
      csvRows: parsedCsv.records.length,
      csvMs: Number(csvMs.toFixed(2)),
      xlsxRows: parsedXlsx.records.length,
      xlsxMs: Number(xlsxMs.toFixed(2)),
      snapshotMs: Number(snapMs.toFixed(2)),
      snapshotKb: Number(snapKb.toFixed(1)),
      economicsEvals: totalEvals,
      economicsMs: Number(econMs.toFixed(2)),
      economicsOpsPerSec: econOpsPerSec,
      clientBundleBytes: bundleBytes,
      clientVmLoadMs: Number(vmLoadMs.toFixed(2)),
      rssMb: Number((memAfter.rss / (1024 * 1024)).toFixed(1)),
      heapDeltaMb: Number(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(1)),
    }

    if (jsonMode) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      console.log('=== deals-butler Track B scale benchmark ===')
      console.log(`parseCsv (${report.csvRows} rows):          ${report.csvMs} ms`)
      console.log(`readXlsxTable (${report.xlsxRows} rows):     ${report.xlsxMs} ms`)
      console.log(`buildHomeSnapshot (2k/1k/200): ${report.snapshotMs} ms (${report.snapshotKb} KB JSON)`)
      console.log(`evaluateDealEconomics (${report.economicsEvals}x):  ${report.economicsMs} ms (${report.economicsOpsPerSec} ops/s)`)
      console.log(`client bundle VM load:         ${report.clientVmLoadMs} ms (${(report.clientBundleBytes / 1024).toFixed(1)} KB)`)
      console.log(`memory:                        RSS ${report.rssMb} MB, heap delta ${report.heapDeltaMb} MB`)
    }

    if (assertBudget) {
      const failures: string[] = []
      if (report.snapshotMs > 5000) failures.push(`buildHomeSnapshot ${report.snapshotMs}ms > 5000ms`)
      if (report.csvMs > 1000) failures.push(`parseCsv ${report.csvMs}ms > 1000ms`)
      if (report.xlsxMs > 2000) failures.push(`readXlsxTable ${report.xlsxMs}ms > 2000ms`)
      if (report.clientVmLoadMs > 1000) failures.push(`clientVmLoadMs ${report.clientVmLoadMs}ms > 1000ms`)
      if (failures.length > 0) {
        for (const f of failures) console.error(`bench budget exceeded: ${f}`)
        process.exitCode = 1
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(`scale-bench failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
