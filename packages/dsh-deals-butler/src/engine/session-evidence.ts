/**
 * Bounded in-process registry for session-level evidence created by
 * `deals_analyze_deal` (verified workspace excerpts that are not part of the
 * home snapshot's evidence set).
 *
 * The owner-only `/deals-butler/evidence` route resolves evidence by id from
 * the home snapshot first; when that misses it consults this registry so a
 * verified session-level excerpt can still open its original text. Entries are
 * keyed by dataDir + evidenceId and capped to a small ring.
 */
export interface SessionEvidenceLike {
  readonly evidenceId?: string
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
}

const MAX_SESSION_EVIDENCE = 512
const store = new Map<string, SessionEvidenceLike>()

function keyOf(dataDir: string, evidenceId: string): string {
  return `${String(dataDir).replace(/\/+$/, '')}\u0000${evidenceId}`
}

export function rememberSessionEvidence(dataDir: string, evidence: SessionEvidenceLike): void {
  if (!evidence || typeof evidence !== 'object') return
  const id = evidence.evidenceId
  if (typeof id !== 'string' || id === '') return
  const key = keyOf(dataDir, id)
  store.delete(key)
  store.set(key, { ...evidence })
  while (store.size > MAX_SESSION_EVIDENCE) {
    const oldest = store.keys().next().value
    if (oldest === undefined) break
    store.delete(oldest)
  }
}

export function findSessionEvidence(dataDir: string, evidenceId: string): SessionEvidenceLike | null {
  return store.get(keyOf(dataDir, evidenceId)) ?? null
}
