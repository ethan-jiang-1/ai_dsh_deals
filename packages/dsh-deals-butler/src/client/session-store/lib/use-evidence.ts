/**
 * Single unconditional evidence-loading React hook shared across all client
 * surfaces (`session-desk-view`, `deal-brief-drawer`, `evidence-workbench`,
 * and `toolview`). Works identically with or without `sessionId`.
 */
import type { ReactLike } from '../../client-types.ts'
import { createStoreHook } from '../../store-hook.ts'
import { evidenceCacheKey } from './session-slices.ts'
import type {
  EvidenceCacheEntry,
  LoadEvidenceOptions,
  SessionFetchFn,
  SessionStoreState,
} from './types.ts'

export interface EvidenceStoreHandle {
  subscribe(listener: () => void): () => void
  getSnapshot(): SessionStoreState
  loadEvidence(sessionId: string | null | undefined, opts: LoadEvidenceOptions): Promise<EvidenceCacheEntry | null>
}

export interface UseEvidenceOptions {
  readonly sessionId?: string | null
  readonly evidenceId?: string | null
  readonly asOf?: string
  readonly quarter?: string
  readonly scope?: string
  readonly enabled?: boolean
  readonly fetchFn?: SessionFetchFn
}

export type UseEvidenceResult = (
  | { readonly kind: 'idle'; readonly loading: false; readonly data?: undefined; readonly error?: undefined; readonly errorCode?: undefined }
  | { readonly kind: 'loading'; readonly loading: true; readonly data?: undefined; readonly error?: undefined; readonly errorCode?: undefined }
  | { readonly kind: 'ready'; readonly loading: false; readonly data: unknown; readonly error?: undefined; readonly errorCode?: undefined }
  | { readonly kind: 'error'; readonly loading: false; readonly data?: undefined; readonly error: string; readonly errorCode?: string }
) & { readonly retry: () => void }

const trimOpt = (value: string | null | undefined): string =>
  typeof value === 'string' ? value.trim() : ''

export function createUseEvidence(React: ReactLike, store: EvidenceStoreHandle) {
  const useStore = createStoreHook(React, store)
  const { useEffect, useState } = React
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))

  return function useEvidence(opts: UseEvidenceOptions): UseEvidenceResult {
    // Always execute the exact same hook sequence unconditionally across every render branch.
    const state = useStore()
    const [retryState, setRetryState] = useState<{ readonly key: string; readonly tick: number }>({ key: '', tick: 0 })
    // Hold fetchFn in a ref so inline callbacks never re-trigger fetches or loop on error.
    const fetchRef = useRef<SessionFetchFn | undefined>(opts.fetchFn)
    fetchRef.current = opts.fetchFn

    const sid = trimOpt(opts.sessionId)
    const eid = trimOpt(opts.evidenceId)
    const normScope = trimOpt(opts.scope) || undefined
    const normAsOf = trimOpt(opts.asOf) || undefined
    const normQuarter = trimOpt(opts.quarter) || undefined
    const enabled = opts.enabled !== false
    const hasFetch = typeof opts.fetchFn === 'function' || typeof fetch === 'function'
    const snapshotVersion = state.snapshotVersion ?? 'empty@0'
    const selectionKey = `${sid}\0${snapshotVersion}\0${eid}\0${normScope ?? ''}\0${normAsOf ?? ''}\0${normQuarter ?? ''}\0${enabled ? 1 : 0}`
    // Reset retry state automatically whenever the selected evidence or context changes.
    const retryTick = retryState.key === selectionKey ? retryState.tick : 0

    const cacheKey = eid
      ? evidenceCacheKey(snapshotVersion, eid, normScope, normAsOf, normQuarter)
      : ''
    const bucket = sid
      ? (state.sessions && Object.prototype.hasOwnProperty.call(state.sessions, sid) ? state.sessions[sid]!.evidenceByKey : undefined)
      : state.sharedEvidenceByKey
    const entry = cacheKey && bucket ? bucket[cacheKey] : undefined
    const active = entry && entry.snapshotVersion === snapshotVersion ? entry : null

    useEffect(() => {
      if (!enabled || !eid || !hasFetch || typeof store.loadEvidence !== 'function') return undefined
      const controller = new AbortController()
      const currentFetch = fetchRef.current
      void store.loadEvidence(sid || null, {
        evidenceId: eid,
        ...(normAsOf ? { asOf: normAsOf } : {}),
        ...(normQuarter ? { quarter: normQuarter } : {}),
        ...(normScope ? { scope: normScope } : {}),
        ...(currentFetch ? { fetchFn: currentFetch } : {}),
        force: retryTick > 0,
        signal: controller.signal,
      })
      return () => { controller.abort() }
    }, [sid, eid, normAsOf, normQuarter, normScope, snapshotVersion, enabled, hasFetch, retryTick])

    const retry = () => {
      setRetryState((prev) => ({
        key: selectionKey,
        tick: prev.key === selectionKey ? prev.tick + 1 : 1,
      }))
    }

    if (!enabled || !eid || !hasFetch) return { kind: 'idle', loading: false, retry }
    if (active?.kind === 'ready') return { kind: 'ready', loading: false, data: active.data, retry }
    if (active?.kind === 'error') {
      return {
        kind: 'error',
        loading: false,
        error: active.error,
        ...(active.errorCode ? { errorCode: active.errorCode } : {}),
        retry,
      }
    }
    return { kind: 'loading', loading: true, retry }
  }
}
