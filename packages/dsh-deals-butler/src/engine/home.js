import { normalizeAsOf, quarterOfDate } from './dates.js'
import { runHealth } from './health.js'
import { runOverview } from './overview.js'
import { runQuotes } from './quote.js'

/**
 * The three-question snapshot read by the home panel. Every section is
 * computed by the same engine functions the agent tools call.
 *
 * @param {string} rootDir
 * @param {{ asOf?: string, quarter?: string, quoteId?: string }} [options]
 */
export async function buildHomeSnapshot(rootDir, options = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : options.quarter
  const [overview, health, quotes] = await Promise.all([
    runOverview(rootDir, { asOf, quarter }),
    runHealth(rootDir, { asOf }),
    runQuotes(rootDir, { asOf, ...(options.quoteId === undefined ? {} : { quoteId: options.quoteId }) }),
  ])
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    asOf,
    quarter: overview.quarter,
    dataDir: rootDir,
    overview,
    health,
    quotes,
  }
}
