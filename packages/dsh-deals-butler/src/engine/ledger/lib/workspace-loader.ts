/**
 * Unified workspace ledger loader for the `ledger` deep module.
 * Loads contract tables, optional hybrid intake config, optional L1 exports,
 * optional baseline snapshot, and runs single-owner opportunity / contract /
 * receivable summarization once.
 */
import { normalizeAsOf, parseQuarter, quarterOfDate } from '../../dates.ts'
import { loadL1Sources } from '../../l1.ts'
import { latestSnapshotBefore } from '../../snapshot.ts'
import { TABLE_NAMES } from '../../table-specs.ts'
import {
  summarizeContractRecords,
  summarizeOpportunityRecords,
  summarizeReceivableRecords,
  type ContractQuarterWindow,
  type ContractSummary,
  type OpportunitySummary,
  type ReceivableSummary,
} from './records.ts'
import {
  loadContext,
  loadHybridIntakeConfig,
  type HybridIntakeConfig,
  type LoadedContext,
} from './tables.ts'

export interface LoadWorkspaceLedgerOptions {
  readonly asOf?: string
  readonly quarter?: string
  readonly tableNames?: readonly string[]
  readonly includeL1?: boolean
  readonly includeSnapshot?: boolean
  readonly allowMissingExpectedClose?: boolean
}

export interface WorkspaceLedger {
  readonly rootDir: string
  readonly asOf: string
  readonly quarter: ContractQuarterWindow
  readonly context: LoadedContext
  readonly hybrid: HybridIntakeConfig
  readonly l1: Awaited<ReturnType<typeof loadL1Sources>> | null
  readonly snapshot: Awaited<ReturnType<typeof latestSnapshotBefore>>['snapshot']
  readonly snapshotSkipped: readonly { readonly file: string; readonly reason: string }[]
  readonly snapshotReason?: string
  /** True only when includeSnapshot was requested; null snapshot alone cannot tell. */
  readonly snapshotLoaded: boolean
  readonly opportunities: OpportunitySummary | null
  readonly contracts: ContractSummary | null
  readonly receivables: ReceivableSummary | null
}

export async function loadWorkspaceLedger(
  rootDir: string,
  options: LoadWorkspaceLedgerOptions = {},
): Promise<WorkspaceLedger> {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf)
    : parseQuarter(options.quarter)
  const tableNames = options.tableNames ?? TABLE_NAMES
  const [context, hybrid] = await Promise.all([
    loadContext(rootDir, tableNames),
    loadHybridIntakeConfig(rootDir),
  ])
  const l1 = options.includeL1 === true
    ? await loadL1Sources(rootDir, {
        opportunities: context.tables.opportunities,
        contracts: context.tables.contracts,
        ...(hybrid.aliases.length > 0 ? { aliases: hybrid.aliases } : {}),
        ...(hybrid.l1Caps !== null ? { caps: { asOf, ...hybrid.l1Caps } } : {}),
      })
    : null
  const snapshotLoaded = options.includeSnapshot === true
  const snapResult = snapshotLoaded
    ? await latestSnapshotBefore(rootDir, asOf)
    : { snapshot: null, skipped: [] as { file: string; reason: string }[] }
  const opportunitiesTable = context.tables.opportunities
  const contractsTable = context.tables.contracts
  const receivablesTable = context.tables.receivables
  const opportunities = opportunitiesTable?.status === 'read'
    ? summarizeOpportunityRecords(opportunitiesTable.rows, context.rules, {
        allowMissingExpectedClose: options.allowMissingExpectedClose,
      })
    : null
  const contracts = contractsTable?.status === 'read'
    ? summarizeContractRecords(contractsTable.rows, { quarter })
    : null
  const receivables = receivablesTable?.status === 'read'
    ? summarizeReceivableRecords(receivablesTable.rows, {
        asOf,
        quarter,
        contractCustomerById: contracts?.customerById,
        knownContractIds: contracts?.knownContractIds,
      })
    : null
  return {
    rootDir,
    asOf,
    quarter,
    context,
    hybrid,
    l1,
    snapshot: snapResult.snapshot,
    snapshotSkipped: snapResult.skipped,
    snapshotLoaded,
    ...(snapResult.reason !== undefined ? { snapshotReason: snapResult.reason } : {}),
    opportunities,
    contracts,
    receivables,
  }
}
