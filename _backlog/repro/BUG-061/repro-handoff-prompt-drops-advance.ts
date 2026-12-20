/**
 * REPRO: the sandbox has five editable levers (quote amount, person-days,
 * warranty, funding days, advance ratio) but buildQuoteHandoffPrompt copies only
 * four into the pre-filled session prompt. A quote whose scope is defined and
 * whose only must-negotiate item is the payment term flips 有条件接 -> 能接 when
 * the user raises 首付款比例 from 20% to 100% in the sandbox; the prompt then
 * tells the session the sim verdict is 能接 without ever mentioning the changed
 * advance ratio, so the session cannot reproduce the sandbox conclusion.
 *
 * Run: node runtime/hunt/client-ui-state/repro-handoff-prompt-drops-advance.ts
 * Exit 1 = bug reproduced.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateQuoteSandbox } from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { loadPlugin } from './harness.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DEMO = resolve(here, '../../../../deals-workspace/生意管家')
const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
const quote0 = snapshot.quotes.quotes[0]

// A valid quote variant whose only must-negotiate item is the 20% advance ratio.
const inputs = {
  ...quote0.inputs,
  quoteAmountCents: 1_000_000_000,
  warrantyYears: 2,
  fundingDays: 90,
  advanceRatioBps: 2000,
  scopeDefined: true,
}
const quote = { ...quote0, inputs }
const rules = {
  floorMarginBps: quote.floorMarginBps,
  targetMarginBps: quote.targetMarginBps,
  maxStandardWarrantyYears: snapshot.effectiveRules.quote.maxStandardWarrantyYears,
  minAdvanceRatioBps: snapshot.effectiveRules.quote.minAdvanceRatioBps,
  fundingDaysAlert: snapshot.effectiveRules.quote.fundingDaysAlert,
}

const before = evaluateQuoteSandbox(inputs, {}, rules, null)
const after = evaluateQuoteSandbox(inputs, { advanceRatioBps: 10_000 }, rules, null)
console.log('only-advance edit: 20% -> 100%')
console.log('verdict:', before.sim.verdict, '->', after.sim.verdict)
console.log('mustNegotiate:', before.sim.mustNegotiate.map((x: any) => x.key), '->', after.sim.mustNegotiate.map((x: any) => x.key))

const plugin: any = loadPlugin()
const prompt = plugin.viewModel.buildQuoteHandoffPrompt(quote, after, snapshot.freshness)
console.log('--- prompt ---')
console.log(prompt)
console.log('--- /prompt ---')
console.log('prompt mentions advance ratio:', /首付|advance/i.test(prompt))
console.log('prompt repeats sim verdict 能接:', prompt.includes('能接'))

if (!/首付|advance/i.test(prompt)) {
  console.log('\nREPRO FAIL: handoff prompt drops the advance-ratio edit that flipped the sandbox verdict to 能接.')
  process.exitCode = 1
} else {
  console.log('\nno repro')
}
