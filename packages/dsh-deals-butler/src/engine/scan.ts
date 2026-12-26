import { loadContext, loadHybridIntakeConfig } from './data.ts'
import { loadL1Sources } from './l1.ts'
import { TABLE_NAMES } from './table-specs.ts'
import { normalizeAsOf } from './dates.ts'

const MONEY_TABLES = ['targets', 'opportunities', 'contracts']
const RISK_TABLES = ['opportunities', 'interactions', 'signals']
const QUOTE_TABLES = ['quotes', 'history']

/**
 * Report which files can be read, which were skipped, and why. This is the
 * "what did you actually read?" entry point for the agent.
 * @param {string} rootDir
 */
export async function runScan(rootDir: any, options: any = {}) {
  const [context, hybrid] = await Promise.all([
    loadContext(rootDir, TABLE_NAMES),
    loadHybridIntakeConfig(rootDir),
  ])
  const asOf = normalizeAsOf(options.asOf)
  const l1 = await loadL1Sources(rootDir, {
    opportunities: context.tables.opportunities,
    contracts: context.tables.contracts,
    ...(hybrid.aliases.length > 0 ? { aliases: hybrid.aliases } : {}),
    ...(hybrid.l1Caps !== null ? { caps: { asOf, ...hybrid.l1Caps } } : {}),
  })
  const l1Read = l1.hasOpportunityL1
  const tables = Object.values<any>(context.tables).map((table: any) => ({
    name: table.name,
    file: table.file,
    status: table.status,
    rows: table.status === 'read' ? table.rows.length : null,
    reason: table.reason ?? null,
    ...(table.format === undefined ? {} : { format: table.format }),
    ...(table.sheet === undefined ? {} : { sheet: table.sheet }),
  }))
  const isRead = (name: any) => context.tables[name]?.status === 'read'
  return {
    question: '数据可用性',
    dataDir: rootDir,
    tables,
    rules: {
      file: '规则.json',
      status: context.rulesInfo.source.status,
      warnings: context.rulesInfo.warnings,
      reason: context.rulesInfo.source.reason ?? null,
    },
    ready: {
      money: MONEY_TABLES.every(isRead),
      risk: isRead('opportunities') && (isRead('interactions') || l1Read) && (isRead('signals') || l1Read),
      quote: QUOTE_TABLES.every(isRead),
    },
    l1: {
      read: l1.sources.read.length,
      skipped: l1.sources.skipped.length,
      signals: l1.signals.length,
      interactions: l1.interactions.length,
    },
    filesRead: [...context.sources.read, ...l1.sources.read],
    filesSkipped: [
      ...context.sources.skipped,
      ...l1.sources.skipped,
      ...(hybrid.skipped ? [hybrid.skipped] : []),
    ],
  }
}
