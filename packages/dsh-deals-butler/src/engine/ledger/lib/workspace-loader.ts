/**
 * Unified workspace ledger loader for the `ledger` deep module.
 * Loads contract tables, optional hybrid intake config, optional L1 exports,
 * and optional baseline snapshot once without running dead eager summaries.
 */
import { normalizeAsOf, parseQuarter, quarterOfDate } from '../../dates.ts'
import { loadL1Sources } from '../../l1.ts'
import { latestSnapshotBefore } from '../../snapshot.ts'
import { TABLE_NAMES } from '../../table-specs.ts'
import type { ContractQuarterWindow } from './records.ts'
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
  }
}
