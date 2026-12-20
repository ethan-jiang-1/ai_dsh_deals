/**
 * Repro: solvePriceAtMarginBig 在 denominator === 0 分支只搜索 0..1,000,000 分，
 * 合法输入在 100,000,000 分可达 12% 底线却报「没有有限报价解」。
 * 从仓库根执行：node _backlog/repro/BUG-027/repro-quote-solver-cap.ts
 * exit 1 = 缺陷复现。
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

function repoRoot(start: string): string {
  let dir = start
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(join(dir, 'tools', 'harness.ts'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('repo root not found')
}
const root = repoRoot(dirname(fileURLToPath(import.meta.url)))
const core = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/quote-core.ts')).href)

const input = {
  quoteAmountCents: 5_000_000, vatRateBps: 0, directCostCents: 5000, personDaysHundredths: 0, dayRateCents: 0,
  warrantyYears: 2, warrantyRateBps: 4400, avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0,
  surchargeRateBps: 0, advanceRatioBps: 3000, scopeDefined: true, plannedDurationDays: 30,
}
const costs = core.computeQuoteCostsBig(input)
const fixed = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
const result = core.solvePriceAtMarginBig(input, 1200, fixed)
const atCap = core.computeQuoteCostsBig({ ...input, quoteAmountCents: 1_000_000 }).grossMarginBps
const atSolution = core.computeQuoteCostsBig({ ...input, quoteAmountCents: 99_999_999 }).grossMarginBps
const beforeSolution = core.computeQuoteCostsBig({ ...input, quoteAmountCents: 99_999_998 }).grossMarginBps
console.log('solver result:', result.priceCents?.toString() ?? 'null', '-', result.reason ?? '')
console.log('margin @1,000,000:', String(atCap), 'bps; @99,999,999:', String(beforeSolution), 'bps; @100,000,000:', String(atSolution), 'bps')
const reproduced = result.priceCents === null && atSolution === 1200n
if (reproduced) {
  console.log('FAIL: solver returned null although 99,999,999 cents meets the rounded 1200 bps floor')
  process.exit(1)
}
console.log('PASS: no reproduction')
