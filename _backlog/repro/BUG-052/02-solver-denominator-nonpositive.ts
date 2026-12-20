// Hunt EMQ-02: solvePriceAtMarginBig says "no finite price" when the
// analytic denominator is <= 0, even though a rounded-margin qualifying price
// exists (denominator<0) or the bounded ==0 scan stops at 1,000,000 cents.
// Exit 1 = defect reproduced.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const quoteCore = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote-core.ts')).href)
const quoteEngine = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-02-solver-denom-'))
try {
  mkdirSync(join(dir, '报价'), { recursive: true })
  const header = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'
  // A: warranty 88% x 1y, VAT 9%, surcharge 0.01% -> denominator = -900.
  //    5 fen quote has rounded margin 2000 bps >= floor 1200, yet floor/target are null.
  // B: warranty 88% x 1y, zero VAT/surcharge -> denominator == 0. A 1-yuan direct
  //    cost makes the ==0 fallback scan (0..1,000,000) stop before the real
  //    qualifying price 1,994,880 fen (margin 1200) and return "no finite price".
  const rowA = 'Q-A,项目A,客户A,工程,0.05,9%,0,0,0,1,88%,0,0%,0,0.01%,50%,是,100,2026-12-18'
  const rowB = 'Q-B,项目B,客户B,工程,1000,0%,1,0,0,1,88%,0,0%,0,0%,50%,是,100,2026-12-18'
  writeFileSync(join(dir, '报价/报价单.csv'), `${header}\n${rowA}\n${rowB}\n`)

  const result = await quoteEngine.runQuotes(dir, { asOf: '2026-12-17' })
  const a = result.quotes.find((q: any) => q.quoteId === 'Q-A')
  const b = result.quotes.find((q: any) => q.quoteId === 'Q-B')
  console.log(JSON.stringify({
    A: { verdict: a?.verdict, trueMarginBps: a?.trueMarginBps, floorPriceCents: a?.floorPriceCents, targetPriceCents: a?.targetPriceCents, unknowns: a?.unknowns },
    B: { verdict: b?.verdict, trueMarginBps: b?.trueMarginBps, floorPriceCents: b?.floorPriceCents, targetPriceCents: b?.targetPriceCents, unknowns: b?.unknowns },
    invalidQuotes: result.invalidQuotes,
  }, null, 2))

  const marginAtB = quoteCore.computeQuoteCostsBig({ ...b.inputs, quoteAmountCents: 1994880 }).grossMarginBps
  console.log('margin at 1994880 fen for B:', String(marginAtB))
  const aFloorMissing = a !== undefined && a.floorPriceCents === null && a.trueMarginBps !== null && a.trueMarginBps >= a.floorMarginBps
  const bFloorMissing = b !== undefined && b.floorPriceCents === null && marginAtB !== null && marginAtB >= 1200n
  if (aFloorMissing || bFloorMissing) {
    console.log('DEFECT EMQ-02: solver reports "no finite price" for a threshold that is reachable at a finite integer-cent price (denominator <= 0 handling).')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
