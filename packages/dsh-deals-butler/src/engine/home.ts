import { createHash } from 'node:crypto'
import { normalizeAsOf, quarterOfDate } from './dates.ts'
import { runHealth } from './health.ts'
import { runOverview } from './overview.ts'
import { runQuotes } from './quote.ts'

const EVIDENCE_ID_PATTERN = /^ev_[0-9a-f]{20}$/

function evidenceIdOf(evidence: any) {
  const parts = [
    evidence.kind,
    evidence.file,
    evidence.locator ?? '',
    evidence.excerpt ?? '',
    evidence.sheet ?? '',
    evidence.row ?? '',
  ]
  return `ev_${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 20)}`
}

function decorateEvidenceIds(value: any, seen = new WeakSet()) {
  if (Array.isArray(value)) {
    for (const item of value) decorateEvidenceIds(item, seen)
    return
  }
  if (value === null || typeof value !== 'object' || seen.has(value)) return
  seen.add(value)
  if (typeof value.kind === 'string' && typeof value.file === 'string'
    && typeof value.excerpt === 'string' && typeof value.verified === 'boolean') {
    value.evidenceId = evidenceIdOf(value)
  }
  for (const child of Object.values(value)) decorateEvidenceIds(child, seen)
}

/**
 * Find the evidence object a home snapshot exposes under an opaque id.
 * @param {unknown} snapshot
 * @param {string} id
 */
export function findEvidenceById(snapshot: any, id: any) {
  if (typeof id !== 'string' || !EVIDENCE_ID_PATTERN.test(id)) return null
  let found: any = null
  const seen = new WeakSet()
  const visit = (value: any) => {
    if (found !== null || value === null || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (typeof value.kind === 'string' && typeof value.file === 'string'
      && typeof value.excerpt === 'string' && typeof value.verified === 'boolean'
      && value.evidenceId === id) {
      found = value
      return
    }
    for (const child of Object.values(value)) visit(child)
  }
  visit(snapshot)
  return found
}

/**
 * The three-question snapshot read by the home panel. Every section is
 * computed by the same engine functions the agent tools call.
 *
 * @param {string} rootDir
 * @param {{ asOf?: string, quarter?: string, quoteId?: string, demo?: boolean }} [options]
 */
export async function buildHomeSnapshot(rootDir: any, options: any = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : options.quarter
  const [overview, health, quotes] = await Promise.all([
    runOverview(rootDir, { asOf, quarter }),
    runHealth(rootDir, { asOf }),
    runQuotes(rootDir, { asOf, ...(options.quoteId === undefined ? {} : { quoteId: options.quoteId }) }),
  ])
  const snapshot = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    asOf,
    quarter: overview.quarter,
    dataDir: rootDir,
    demo: options.demo === true,
    overview,
    health,
    quotes,
  }
  decorateEvidenceIds(snapshot)
  return snapshot
}
