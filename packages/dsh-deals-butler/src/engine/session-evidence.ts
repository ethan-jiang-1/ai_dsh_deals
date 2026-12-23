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
import { resolve } from 'node:path'
import { realpathIfExistsSync } from './safe-path.ts'

export interface SessionEvidenceLike {
  readonly evidenceId?: string
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
}

const store = new Map<string, Map<string, SessionEvidenceLike>>()

/**
 * Tools resolve an absolute configured dataDir through `realpathIfExists`,
 * while Host routes use `resolveDefaultDataDir` (lexical resolve). Both sides
 * must land on the same registry key, so canonicalize here: realpath when the
 * directory exists, lexical resolve otherwise.
 */
function canonicalDataDir(dataDir: string): string {
  const raw = String(dataDir).replace(/\/+$/, '') || '/'
  try {
    return realpathIfExistsSync(raw) ?? resolve(raw)
  } catch {
    return resolve(raw)
  }
}

/** Two-level Map keyed by `session\u0000<canonicalDataDir>` then `evidenceId` (immune to `\u0000` collisions). */
function bucketKeyOf(dataDir: string): string {
  return `session\u0000${canonicalDataDir(dataDir)}`
}

export function rememberSessionEvidence(dataDir: string, evidence: SessionEvidenceLike): void {
  if (!evidence || typeof evidence !== 'object') return
  const id = evidence.evidenceId
  if (typeof id !== 'string' || id === '') return
  const bKey = bucketKeyOf(dataDir)
  let bucket = store.get(bKey)
  if (!bucket) {
    bucket = new Map<string, SessionEvidenceLike>()
    store.set(bKey, bucket)
  }
  bucket.delete(id)
  bucket.set(id, { ...evidence })
}

export function findSessionEvidence(dataDir: string, evidenceId: string): SessionEvidenceLike | null {
  return store.get(bucketKeyOf(dataDir))?.get(evidenceId) ?? null
}
