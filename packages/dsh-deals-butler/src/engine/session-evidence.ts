/**
 * In-process registry for session-level evidence created by
 * `deals_analyze_deal` (verified workspace excerpts that are not part of the
 * home snapshot's evidence set).
 *
 * The owner-only `/deals-butler/evidence` route resolves evidence by id from
 * the home snapshot first; when that misses it consults this registry so a
 * verified session-level excerpt can still open its original text. Entries are
 * keyed by the canonical (realpath) dataDir + evidenceId. They are kept for the
 * lifetime of the host process: a chip shown in the session log must stay
 * resolvable after any number of later analyze calls (no ring eviction).
 */
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'

export interface SessionEvidenceLike {
  readonly evidenceId?: string
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
}

const store = new Map<string, SessionEvidenceLike>()

/**
 * Tools resolve an absolute configured dataDir through `realpathIfExists`,
 * while Host routes use `resolveDefaultDataDir` (lexical resolve). Both sides
 * must land on the same registry key, so canonicalize here: realpath when the
 * directory exists, lexical resolve otherwise.
 */
function canonicalDataDir(dataDir: string): string {
  const raw = String(dataDir).replace(/\/+$/, '') || '/'
  try {
    return realpathSync(raw)
  } catch {
    return resolve(raw)
  }
}

function keyOf(dataDir: string, evidenceId: string): string {
  return `${canonicalDataDir(dataDir)}\u0000${evidenceId}`
}

export function rememberSessionEvidence(dataDir: string, evidence: SessionEvidenceLike): void {
  if (!evidence || typeof evidence !== 'object') return
  const id = evidence.evidenceId
  if (typeof id !== 'string' || id === '') return
  const key = keyOf(dataDir, id)
  store.delete(key)
  store.set(key, { ...evidence })
}

export function findSessionEvidence(dataDir: string, evidenceId: string): SessionEvidenceLike | null {
  return store.get(keyOf(dataDir, evidenceId)) ?? null
}
