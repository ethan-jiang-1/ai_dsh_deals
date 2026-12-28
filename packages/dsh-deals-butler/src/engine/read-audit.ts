/**
 * Async-scoped read counter for the ledger loaders. Tests use it to prove a
 * single home snapshot reads each table and rules.json once; production code
 * only pays one AsyncLocalStorage lookup per read.
 */
import { AsyncLocalStorage } from 'node:async_hooks'

export interface LedgerReadAudit {
  readonly tables: Readonly<Record<string, number>>
  readonly rules: number
}

interface LedgerReadAuditState {
  readonly tables: Record<string, number>
  rules: number
}

const ledgerReadAudit = new AsyncLocalStorage<LedgerReadAuditState>()

export async function withLedgerReadAudit<T>(fn: () => Promise<T>): Promise<{ result: T; audit: LedgerReadAudit }> {
  const state: LedgerReadAuditState = { tables: {}, rules: 0 }
  const result = await ledgerReadAudit.run(state, fn)
  return { result, audit: { tables: { ...state.tables }, rules: state.rules } }
}

export function recordTableRead(name: string): void {
  const state = ledgerReadAudit.getStore()
  if (state !== undefined) state.tables[name] = (state.tables[name] ?? 0) + 1
}

export function recordRulesRead(): void {
  const state = ledgerReadAudit.getStore()
  if (state !== undefined) state.rules += 1
}
