import { loadContext } from './data.js'
import { TABLE_NAMES } from './table-specs.js'

const MONEY_TABLES = ['targets', 'opportunities', 'contracts']
const RISK_TABLES = ['opportunities', 'interactions', 'signals']
const QUOTE_TABLES = ['quotes', 'history']

/**
 * Report which files can be read, which were skipped, and why. This is the
 * "what did you actually read?" entry point for the agent.
 * @param {string} rootDir
 */
export async function runScan(rootDir) {
  const context = await loadContext(rootDir, TABLE_NAMES)
  const tables = Object.values(context.tables).map((table) => ({
    name: table.name,
    file: table.file,
    status: table.status,
    rows: table.status === 'read' ? table.rows.length : null,
    reason: table.reason ?? null,
  }))
  const isRead = (name) => context.tables[name]?.status === 'read'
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
      risk: RISK_TABLES.every(isRead),
      quote: QUOTE_TABLES.every(isRead),
    },
    filesRead: context.sources.read,
    filesSkipped: context.sources.skipped,
  }
}
