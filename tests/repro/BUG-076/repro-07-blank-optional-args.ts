/**
 * Candidate 07 (P2, medium confidence) — optionalString() maps an explicitly
 * supplied empty/whitespace value to undefined for every optional parameter.
 * So deals_health({opportunityId:''}) and deals_quote({quoteId:'   '}) silently
 * widen to ALL deals/quotes instead of being rejected or reporting "not found";
 * the result's requested* fields and filter become null as if the caller had
 * omitted the filter. A model filling an ID template with an empty string gets
 * the whole dataset instead of a scoped answer.
 *
 * Root cause: packages/dsh-deals-butler/src/tools/tooling.ts:152-158
 *   (optionalString: `trimmed === '' ? undefined : trimmed`), applied to
 *   opportunityId at :302, quoteId at :333, asOf/quarter/dataDir everywhere.
 * Contract anchor: tool parameter text at tooling.ts:289/320 "只评估指定的…ID"
 *   and DATA-CONTRACT.md:59 ("空、未知…不默认为…" is the spirit for missing).
 *
 * Exit 1 == reproduced.
 */
import { registerTools } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/tools/tooling.ts'
import { DEMO, WORKSPACE } from './lib.ts'

const tools = new Map<string, any>()
registerTools({
  tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
  workingDirectory: { async ensure() { return WORKSPACE }, get() { return WORKSPACE } },
}, { dataDir: DEMO })

let failures = 0
const base = { asOf: '2026-12-17' }

// Control: a real opportunityId is honoured.
const one = await tools.get('deals_health').execute({ ...base, opportunityId: 'OPP-1102' }, { agent: {} })
console.log('opportunityId=OPP-1102 -> opportunities.length =', one.opportunities.length, 'filter =', JSON.stringify(one.filter), 'found =', one.requestedOpportunityFound)

// Empty string is passed through optionalString as "omitted".
const all = await tools.get('deals_health').execute({ ...base, opportunityId: '' }, { agent: {} })
console.log('opportunityId=""       -> opportunities.length =', all.opportunities.length, 'filter =', JSON.stringify(all.filter), 'requestedOpportunityFound =', all.requestedOpportunityFound)
const blank = await tools.get('deals_health').execute({ ...base, opportunityId: '   ' }, { agent: {} })
console.log('opportunityId="   "    -> opportunities.length =', blank.opportunities.length)
if (all.opportunities.length > 1 || all.filter === null) {
  failures++
  console.log('  FAIL: explicit empty opportunityId returned the full unfiltered health result')
}

const q = await tools.get('deals_quote').execute({ ...base, quoteId: '   ' }, { agent: {} })
console.log('quoteId="   " -> quotes.length =', q.quotes.length, 'requestedQuoteId =', q.requestedQuoteId)
if (q.requestedQuoteId === null) {
  failures++
  console.log('  FAIL: explicit blank quoteId was treated as no filter')
}

// asOf:'' is silently "today" while asOf:'bad' throws.
const d = await tools.get('deals_overview').execute({ asOf: '' }, { agent: {} })
console.log('asOf="" -> returned asOf =', d.asOf, '(today), not an argument error')
let threw = false
try { await tools.get('deals_overview').execute({ asOf: 'bad' }, { agent: {} }) } catch { threw = true }
console.log("asOf='bad' throws =", threw)
if (!threw) failures++

if (failures > 0) {
  console.error('\nREPRO: explicit blank optional arguments are silently treated as omitted and widen the result.')
  process.exitCode = 1
} else {
  console.log('\nOK: blank optional arguments are rejected / scoped.')
}
