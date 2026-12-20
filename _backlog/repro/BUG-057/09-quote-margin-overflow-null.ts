// Hunt EMQ-09: a legal CSV quote whose rounded grossMarginBps exceeds the safe
// integer range is converted to null by quote.ts's toSafeNumberOrNull. It then
// claims "不含税收入为 0，无法计算毛利率" while revenue is 1 cent and the shared
// quote-core (client sandbox) computes a real huge negative margin in BigInt.
// Exit 1 = defect reproduced (cross-exit divergence + false reason).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const quoteCore = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote-core.ts')).href)
const quoteEngine = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-09-margin-overflow-'))
try {
  mkdirSync(join(dir, '报价'), { recursive: true })
  writeFileSync(join(dir, '报价/报价单.csv'),
    '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期\n'
    + 'Q-BIG,大成本小收入,客户甲,工程,0.01,0%,10000000000,0,0,0,0%,0,0%,0,0%,50%,是,100,2026-12-18\n')
  const result = await quoteEngine.runQuotes(dir, { asOf: '2026-12-17' })
  const q = result.quotes[0]
  const coreEval = quoteCore.evaluateSingleQuote(q.inputs, {
    floorMarginBps: q.floorMarginBps, targetMarginBps: q.targetMarginBps,
    maxStandardWarrantyYears: 2, minAdvanceRatioBps: 3000, fundingDaysAlert: 120,
  })
  console.log(JSON.stringify({
    quote: { verdict: q.verdict, trueMarginBps: q.trueMarginBps, revenueExVatCents: q.costs.revenueExVatCents, directCostCents: q.inputs.directCostCents },
    quoteUnknowns: q.unknowns,
    mustNegotiateText: q.mustNegotiateText,
    core: { grossMarginBps: String(coreEval.costs.grossMarginBps), revenueExVatCents: String(coreEval.costs.revenueExVatCents), verdict: coreEval.verdict },
  }, null, 2))
  const wrongReason = (q.unknowns ?? []).some((u: any) => String(u.reason).includes('不含税收入为 0'))
  const coreHasValue = coreEval.costs.grossMarginBps !== null && coreEval.costs.revenueExVatCents !== 0n && coreEval.costs.grossMarginBps < -BigInt(Number.MAX_SAFE_INTEGER)
  if (q.trueMarginBps === null && wrongReason && coreHasValue) {
    console.log('DEFECT EMQ-09: quote.ts reports trueMarginBps=null with "不含税收入为 0，无法计算毛利率" although revenue is 1 cent; the shared quote-core computes a finite negative margin for the same inputs (client sandbox vs server quote disagree).')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
