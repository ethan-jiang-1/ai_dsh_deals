#!/usr/bin/env node
/**
 * Track B large-scale wall-clock benchmark harness (`pnpm bench`).
 *
 * Follows `explain-the-number` discipline:
 * - Warmup + N independent iterations (`--runs <N>`, default 5) with min/median/p95/IQR/spread
 * - Machine load check (`os.loadavg()` / `os.availableParallelism()`) with explicit `INCONCLUSIVE` verdict on noisy hosts
 * - Verified work & error counts on every measured stage (no discarded return values)
 * - Per-phase limiter breakdown identifying the dominant cost driver
 *
 *   pnpm bench
 *   pnpm bench -- --json --runs 5
 *   pnpm bench -- --assert-budget
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { performance } from 'node:perf_hooks'
import { parseCsv } from '../packages/dsh-deals-butler/src/engine/csv.ts'
import { readXlsxTable } from '../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { buildHomeSnapshot } from '../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateDealEconomics, type DealAnalyzeInput } from '../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../tools/test/xlsx-builder.ts'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const CLIENT_BUNDLE = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js')
const argv = process.argv.slice(2)
const jsonMode = argv.includes('--json')
const assertBudget = argv.includes('--assert-budget')
const allowNoisy = argv.includes('--allow-noisy')

function parseIntArg(args: readonly string[], flag: string, fallback: number): number {
  const idx = args.indexOf(flag)
  if (idx === -1) return fallback
  const raw = args[idx + 1] ?? ''
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    throw new Error(`${flag} must be a positive integer (got "${raw}")`)
  }
  return Number(raw)
}

interface MetricDistribution {
  readonly runs: number
  readonly minMs: number
  readonly medianMs: number
  readonly p95Ms: number
  readonly iqrMs: number
  readonly spreadRatio: number
}

function summarizeDistribution(samples: readonly number[]): MetricDistribution {
  const sorted = [...samples].sort((a, b) => a - b)
  const n = sorted.length
  const pick = (p: number): number => {
    const idx = Math.min(n - 1, Math.max(0, Math.floor((n - 1) * p)))
    return sorted[idx] ?? 0
  }
  const median = n % 2 === 1
    ? sorted[(n - 1) / 2]
    : (sorted[n / 2 - 1] + sorted[n / 2]) / 2
  const q1 = pick(0.25)
  const q3 = pick(0.75)
  const iqr = Math.max(0, q3 - q1)
  const spreadRatio = median > 0 ? iqr / median : 0
  return {
    runs: n,
    minMs: Number(sorted[0].toFixed(2)),
    medianMs: Number(median.toFixed(2)),
    p95Ms: Number(pick(0.95).toFixed(2)),
    iqrMs: Number(iqr.toFixed(2)),
    spreadRatio: Number(spreadRatio.toFixed(4)),
  }
}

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

const BUDGET_THRESHOLDS_MS = Object.freeze({
  csvMs: 1000,
  xlsxMs: 2000,
  snapshotMs: 5000,
  clientVmLoadMs: 1000,
})
const NOISY_LOAD_RATIO_THRESHOLD = 1.5
const NOISY_SPREAD_RATIO_THRESHOLD = 0.6

async function main() {
  const runs = parseIntArg(argv, '--runs', 5)
  const oppRowsTarget = parseIntArg(argv, '--rows', 2000)
  const quoteRowsTarget = Math.max(10, Math.floor(oppRowsTarget / 2))
  const xlsxRowsTarget = Math.max(10, Math.floor(oppRowsTarget / 4))
  const l1DocsTarget = Math.max(5, Math.min(200, Math.floor(oppRowsTarget / 10)))
  const scratch = mkdtempSync(join(tmpdir(), 'deals-scale-bench-'))
  const dataDir = join(scratch, '生意管家')
  try {
    mkdirSync(join(dataDir, '销售'), { recursive: true })
    mkdirSync(join(dataDir, '报价'), { recursive: true })
    mkdirSync(join(dataDir, '原始资料', 'L1'), { recursive: true })

    const oppCsv = makeOppCsv(oppRowsTarget)
    const quoteCsv = makeQuoteCsv(quoteRowsTarget)
    const xlsxBuf = makeXlsxBuffer(xlsxRowsTarget)

    writeFileSync(join(dataDir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,100000000\n')
    writeFileSync(join(dataDir, '销售', '商机表.csv'), oppCsv)
    writeFileSync(join(dataDir, '销售', '合同.csv'), '合同ID,商机ID,客户,合同名称,签约日,合同金额\nCT-1,OPP-1,客户-1,合同,2026-11-10,500000\n')
    writeFileSync(join(dataDir, '销售', '回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\nCT-1,2026-12-01,200000,50000\n')
    writeFileSync(join(dataDir, '报价', '报价单.csv'), quoteCsv)
    writeFileSync(join(dataDir, '报价', '历史项目.csv'), '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\nHIS-1,软件,22,2000,50,35%\n')
    for (let i = 1; i <= l1DocsTarget; i += 1) {
      writeFileSync(
        join(dataDir, '原始资料', 'L1', `2026-12-10-OPP-${i}-note.md`),
        `---\noppId: OPP-${i}\ndate: 2026-12-10\nkind: 纪要\n---\n\n预算确认中，待签约。\n`,
      )
    }

    const bundleSource = readFileSync(CLIENT_BUNDLE, 'utf8')
    const bundleBytes = Buffer.byteLength(bundleSource, 'utf8')
    const cores = availableParallelism()
    const [load1, load5, load15] = loadavg()
    const loadRatio = Number((load1 / Math.max(1, cores)).toFixed(3))

    const runClientVm = (): { readonly ms: number; readonly loadCalls: number } => {
      let loadCalls = 0
      const windowObj: { readonly __ModuleLoader__: { readonly load: () => void } } = {
        __ModuleLoader__: {
          load() {
            loadCalls += 1
          },
        },
      }
      const t0 = performance.now()
      vm.runInNewContext(bundleSource, { window: windowObj, fetch: async () => new Response('{}'), AbortController, console })
      return { ms: performance.now() - t0, loadCalls }
    }

    // 1 warmup iteration (excluded from recorded statistics)
    parseCsv(oppCsv)
    readXlsxTable(xlsxBuf, { sheetName: '商机表' })
    await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })
    for (const sample of ARCHETYPE_SAMPLES) evaluateDealEconomics(sample)
    runClientVm()

    const memBefore = process.memoryUsage()
    const csvSamples: number[] = []
    const xlsxSamples: number[] = []
    const snapSamples: number[] = []
    const jsonSerSamples: number[] = []
    const econSamples: number[] = []
    const vmSamples: number[] = []

    let errorCount = 0
    let csvRows = 0
    let xlsxRows = 0
    let snapshotDeals = 0
    let snapshotKb = 0
    let economicsVerified = 0
    let clientLoadCalls = 0
    const iterationsPerRun = 100
    const totalEvalsPerRun = iterationsPerRun * ARCHETYPE_SAMPLES.length

    for (let runIdx = 0; runIdx < runs; runIdx += 1) {
      const tCsv0 = performance.now()
      const parsedCsv = parseCsv(oppCsv)
      csvSamples.push(performance.now() - tCsv0)
      csvRows = parsedCsv.records.length
      if (csvRows !== oppRowsTarget) errorCount += 1

      const tXlsx0 = performance.now()
      const parsedXlsx = readXlsxTable(xlsxBuf, { sheetName: '商机表' })
      xlsxSamples.push(performance.now() - tXlsx0)
      xlsxRows = parsedXlsx.records.length
      if (xlsxRows !== xlsxRowsTarget) errorCount += 1

      const tSnap0 = performance.now()
      const snapshot = await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })
      snapSamples.push(performance.now() - tSnap0)
      snapshotDeals = snapshot.dealBoard?.deals.length ?? 0
      if (!snapshot.overview || snapshotDeals === 0) errorCount += 1

      const tSer0 = performance.now()
      const serialized = JSON.stringify(snapshot, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))
      jsonSerSamples.push(performance.now() - tSer0)
      snapshotKb = Buffer.byteLength(serialized, 'utf8') / 1024

      const tEcon0 = performance.now()
      let verifiedThisRun = 0
      for (let i = 0; i < iterationsPerRun; i += 1) {
        for (const sample of ARCHETYPE_SAMPLES) {
          const ev = evaluateDealEconomics(sample)
          if (typeof ev.verdict === 'string' && ev.verdict.length > 0 && typeof ev.netProfitCents === 'bigint') {
            verifiedThisRun += 1
          } else {
            errorCount += 1
          }
        }
      }
      econSamples.push(performance.now() - tEcon0)
      economicsVerified = verifiedThisRun

      const vmRun = runClientVm()
      vmSamples.push(vmRun.ms)
      clientLoadCalls = vmRun.loadCalls
      if (vmRun.loadCalls < 1) errorCount += 1
    }

    const memAfter = process.memoryUsage()
    const metrics = {
      parseCsv: summarizeDistribution(csvSamples),
      readXlsxTable: summarizeDistribution(xlsxSamples),
      buildHomeSnapshot: summarizeDistribution(snapSamples),
      jsonSerialize: summarizeDistribution(jsonSerSamples),
      evaluateDealEconomics: summarizeDistribution(econSamples),
      clientVmLoad: summarizeDistribution(vmSamples),
    }

    const phaseShares = Object.entries(metrics).map(([phase, dist]) => ({ phase, medianMs: dist.medianMs }))
    const totalMedianMs = phaseShares.reduce((acc, item) => acc + item.medianMs, 0)
    phaseShares.sort((a, b) => b.medianMs - a.medianMs)
    const dominant = phaseShares[0]
    const econOpsPerSec = Math.round((totalEvalsPerRun / Math.max(0.001, metrics.evaluateDealEconomics.medianMs)) * 1000)

    const budgetFailures: string[] = []
    if (errorCount > 0) budgetFailures.push(`errorCount=${errorCount} (expected 0)`)
    if (metrics.buildHomeSnapshot.medianMs > BUDGET_THRESHOLDS_MS.snapshotMs) {
      budgetFailures.push(`buildHomeSnapshot median ${metrics.buildHomeSnapshot.medianMs}ms > ${BUDGET_THRESHOLDS_MS.snapshotMs}ms`)
    }
    if (metrics.parseCsv.medianMs > BUDGET_THRESHOLDS_MS.csvMs) {
      budgetFailures.push(`parseCsv median ${metrics.parseCsv.medianMs}ms > ${BUDGET_THRESHOLDS_MS.csvMs}ms`)
    }
    if (metrics.readXlsxTable.medianMs > BUDGET_THRESHOLDS_MS.xlsxMs) {
      budgetFailures.push(`readXlsxTable median ${metrics.readXlsxTable.medianMs}ms > ${BUDGET_THRESHOLDS_MS.xlsxMs}ms`)
    }
    if (metrics.clientVmLoad.medianMs > BUDGET_THRESHOLDS_MS.clientVmLoadMs) {
      budgetFailures.push(`clientVmLoad median ${metrics.clientVmLoad.medianMs}ms > ${BUDGET_THRESHOLDS_MS.clientVmLoadMs}ms`)
    }

    const maxSpreadRatio = Math.max(...Object.values(metrics).map((m) => m.spreadRatio))
    const noisyReasons: string[] = []
    if (runs < 3) noisyReasons.push(`runs=${runs} (< 3; single/low-count ballpark)`)
    if (loadRatio > NOISY_LOAD_RATIO_THRESHOLD) noisyReasons.push(`host load1/cores=${loadRatio} > ${NOISY_LOAD_RATIO_THRESHOLD}`)
    if (maxSpreadRatio > NOISY_SPREAD_RATIO_THRESHOLD) noisyReasons.push(`max IQR/median spread=${maxSpreadRatio} > ${NOISY_SPREAD_RATIO_THRESHOLD}`)

    const verdict: 'PASS' | 'FAIL' | 'INCONCLUSIVE' = (errorCount > 0 || budgetFailures.length > 0)
      ? 'FAIL'
      : (noisyReasons.length > 0 && !allowNoisy)
        ? 'INCONCLUSIVE'
        : 'PASS'

    const report = {
      schema: 2,
      runs,
      warmupRuns: 1,
      verdict,
      inconclusiveReasons: noisyReasons,
      budgetFailures,
      errorCount,
      machineLoad: {
        cores,
        load1: Number(load1.toFixed(2)),
        load5: Number(load5.toFixed(2)),
        load15: Number(load15.toFixed(2)),
        loadRatio,
      },
      limiter: {
        dominantPhase: dominant.phase,
        dominantSharePct: totalMedianMs > 0 ? Number(((dominant.medianMs / totalMedianMs) * 100).toFixed(1)) : 0,
        breakdown: phaseShares,
      },
      verifiedWork: {
        csvRows,
        xlsxRows,
        snapshotDeals,
        snapshotKb: Number(snapshotKb.toFixed(1)),
        economicsVerified,
        economicsOpsPerSec: econOpsPerSec,
        clientBundleBytes: bundleBytes,
        clientLoadCalls,
      },
      metrics,
      // Backward-compatible flat median fields
      csvRows,
      csvMs: metrics.parseCsv.medianMs,
      xlsxRows,
      xlsxMs: metrics.readXlsxTable.medianMs,
      snapshotMs: metrics.buildHomeSnapshot.medianMs,
      snapshotKb: Number(snapshotKb.toFixed(1)),
      economicsEvals: totalEvalsPerRun,
      economicsMs: metrics.evaluateDealEconomics.medianMs,
      economicsOpsPerSec: econOpsPerSec,
      clientBundleBytes: bundleBytes,
      clientVmLoadMs: metrics.clientVmLoad.medianMs,
      rssMb: Number((memAfter.rss / (1024 * 1024)).toFixed(1)),
      heapDeltaMb: Number(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(1)),
    }

    if (jsonMode) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      console.log(`=== deals-butler Track B scale benchmark (runs=${runs}, warmup=1, verdict=${verdict}) ===`)
      console.log(`host load:                     load1=${report.machineLoad.load1} / ${cores} cores (ratio=${loadRatio})`)
      console.log(`parseCsv (${csvRows} rows):          median ${metrics.parseCsv.medianMs} ms (IQR ${metrics.parseCsv.iqrMs} ms)`)
      console.log(`readXlsxTable (${xlsxRows} rows):     median ${metrics.readXlsxTable.medianMs} ms (IQR ${metrics.readXlsxTable.iqrMs} ms)`)
      console.log(`buildHomeSnapshot (2k/1k/200): median ${metrics.buildHomeSnapshot.medianMs} ms (IQR ${metrics.buildHomeSnapshot.iqrMs} ms, ${report.snapshotKb} KB JSON, ${snapshotDeals} deals)`)
      console.log(`evaluateDealEconomics (${totalEvalsPerRun}x):  median ${metrics.evaluateDealEconomics.medianMs} ms (${econOpsPerSec} ops/s, verified=${economicsVerified})`)
      console.log(`client bundle VM load:         median ${metrics.clientVmLoad.medianMs} ms (${(bundleBytes / 1024).toFixed(1)} KB, loadCalls=${clientLoadCalls})`)
      console.log(`dominant limiter:              ${report.limiter.dominantPhase} (${report.limiter.dominantSharePct}% of total median)`)
      console.log(`errors:                        ${errorCount} | RSS ${report.rssMb} MB, heap delta ${report.heapDeltaMb} MB`)
      if (noisyReasons.length > 0) console.log(`noise notes:                   ${noisyReasons.join('; ')}`)
    }

    if (assertBudget && (verdict !== 'PASS' || errorCount > 0)) {
      for (const f of budgetFailures) console.error(`bench budget exceeded: ${f}`)
      if (verdict === 'INCONCLUSIVE') {
        console.error(`bench inconclusive under --assert-budget: ${noisyReasons.join('; ')}`)
      }
      process.exitCode = 1
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(`scale-bench failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
