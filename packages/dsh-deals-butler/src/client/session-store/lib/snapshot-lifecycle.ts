/**
 * Snapshot fetch lifecycle, epoch fencing, URL-keyed shared `inflight` abort
 * isolation, stale evidence cache pruning, and monotonic `snapshotVersion`.
 */
import type { ClientSnapshotLike } from '../../client-types.ts'
import {
  isRecord,
  type EvidenceCacheEntry,
  type FetchResponseLike,
  type SessionFetchFn,
  type SessionScopedState,
  type SnapshotLoadState,
  type StoreAccess,
} from './types.ts'

export function computeSnapshotVersion(snapshot: ClientSnapshotLike | null, settledSeq: number): string {
  if (!snapshot || snapshot.ok === false) return `empty@${settledSeq}`
  const sig = typeof snapshot.ledgerSignature === 'string' && snapshot.ledgerSignature.trim() !== ''
    ? snapshot.ledgerSignature.trim()
    : `${String(snapshot.asOf ?? '')}:${String(snapshot.quarter ?? '')}`
  return `${sig}@${settledSeq}`
}

function pruneEvidenceMap(
  map: Readonly<Record<string, EvidenceCacheEntry>>,
  keepVersion: string,
): Readonly<Record<string, EvidenceCacheEntry>> {
  let changed = false
  const next: Record<string, EvidenceCacheEntry> = {}
  for (const [key, entry] of Object.entries(map)) {
    if (entry.snapshotVersion === keepVersion) {
      next[key] = entry
    } else {
      changed = true
    }
  }
  return changed ? next : map
}

function pruneSessionsEvidence(
  sessions: Readonly<Record<string, SessionScopedState>>,
  keepVersion: string,
): Readonly<Record<string, SessionScopedState>> {
  let changed = false
  const next: Record<string, SessionScopedState> = {}
  for (const [sid, slice] of Object.entries(sessions)) {
    const pruned = pruneEvidenceMap(slice.evidenceByKey, keepVersion)
    if (pruned !== slice.evidenceByKey) {
      next[sid] = { ...slice, evidenceByKey: pruned }
      changed = true
    } else {
      next[sid] = slice
    }
  }
  return changed ? next : sessions
}

function resolvePayloadShellMode(payload: unknown, fallback: 'standalone' | 'shared'): 'standalone' | 'shared' {
  const mode = isRecord(payload) ? payload.shellMode : undefined
  if (mode === 'standalone' || mode === 'shared') return mode
  return fallback
}

function normalizeError(err: unknown, fallback: string): ClientSnapshotLike | string {
  if (err === null || err === undefined) return fallback
  if (typeof err === 'string') return err === '' ? fallback : err
  if (typeof err === 'object') return err as ClientSnapshotLike
  return String(err) || fallback
}

interface InflightRequest {
  readonly epoch: number
  readonly url: string
  readonly controller: AbortController
  readonly promise: Promise<void>
  waiters: number
}

export function createSnapshotLifecycle(access: StoreAccess) {
  let inflight: InflightRequest | null = null
  let snapshotEpoch = 0

  function abortInflight(): void {
    const prev = inflight
    inflight = null
    prev?.controller.abort()
  }

  function setSnapshotData(data: ClientSnapshotLike | null): void {
    abortInflight()
    snapshotEpoch += 1
    const state = access.getState()
    const shellMode = resolvePayloadShellMode(data, state.shellMode)
    const loadedAt = Date.now()
    const nextSeq = state.snapshotSettledSeq + 1
    const nextVersion = computeSnapshotVersion(data, nextSeq)
    access.updateState({
      ...state,
      shellMode,
      snapshot: data,
      snapshotError: null,
      loadState: { status: 'ready', loadedAt },
      lastLoadedAt: loadedAt,
      snapshotSettledSeq: nextSeq,
      snapshotVersion: nextVersion,
      sharedEvidenceByKey: pruneEvidenceMap(state.sharedEvidenceByKey, nextVersion),
      sessions: pruneSessionsEvidence(state.sessions, nextVersion),
    })
  }

  function setSnapshotError(err: unknown): void {
    abortInflight()
    snapshotEpoch += 1
    const state = access.getState()
    const normalized = normalizeError(err, 'SNAPSHOT_FAILED')
    const shellMode = resolvePayloadShellMode(normalized, state.shellMode)
    const nextSeq = state.snapshotSettledSeq + 1
    const nextVersion = computeSnapshotVersion(null, nextSeq)
    access.updateState({
      ...state,
      shellMode,
      snapshot: null,
      snapshotError: normalized,
      loadState: { status: 'error', error: normalized },
      // Keep lastLoadedAt at 0 on failed initial load so ensureLoaded can retry.
      lastLoadedAt: 0,
      snapshotSettledSeq: nextSeq,
      snapshotVersion: nextVersion,
      sharedEvidenceByKey: pruneEvidenceMap(state.sharedEvidenceByKey, nextVersion),
      sessions: pruneSessionsEvidence(state.sessions, nextVersion),
    })
  }

  function setRefreshError(err: unknown): void {
    abortInflight()
    snapshotEpoch += 1
    const state = access.getState()
    const normalized = normalizeError(err, 'FETCH_FAILED')
    const loadedAt = Date.now()
    const nextSeq = state.snapshotSettledSeq + 1
    const nextVersion = state.snapshot ? state.snapshotVersion : computeSnapshotVersion(null, nextSeq)
    access.updateState({
      ...state,
      snapshotError: normalized,
      loadState: state.snapshot
        ? { status: 'stale', loadedAt, error: normalized }
        : { status: 'error', error: normalized },
      lastLoadedAt: state.snapshot ? loadedAt : 0,
      snapshotSettledSeq: nextSeq,
      snapshotVersion: nextVersion,
      sharedEvidenceByKey: nextVersion === state.snapshotVersion ? state.sharedEvidenceByKey : pruneEvidenceMap(state.sharedEvidenceByKey, nextVersion),
      sessions: nextVersion === state.snapshotVersion ? state.sessions : pruneSessionsEvidence(state.sessions, nextVersion),
    })
  }

  function settleAfterAbort(): void {
    const state = access.getState()
    const hasError = state.snapshotError !== null && state.snapshotError !== undefined
    const nextLoadState: SnapshotLoadState = state.snapshot
      ? (hasError
        ? { status: 'stale', loadedAt: state.lastLoadedAt, error: state.snapshotError }
        : { status: 'ready', loadedAt: state.lastLoadedAt })
      : (hasError
        ? { status: 'error', error: state.snapshotError }
        : { status: 'idle' })
    access.updateState({
      ...state,
      loadState: nextLoadState,
      snapshotSettledSeq: state.snapshotSettledSeq + 1,
    })
  }

  function settleMalformed(err: unknown): void {
    if (access.getState().snapshot) setRefreshError(err)
    else setSnapshotError(err)
  }

  function beginSnapshotRequest(): number {
    snapshotEpoch += 1
    return snapshotEpoch
  }

  function isSnapshotRequestCurrent(epoch: number): boolean {
    return epoch === snapshotEpoch
  }

  function abortSnapshotRequest(epoch: number): void {
    if (epoch !== snapshotEpoch) return
    abortInflight()
    settleAfterAbort()
  }

  function waitForEntry(entry: InflightRequest, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.resolve()
    entry.waiters += 1
    return new Promise<void>((resolve) => {
      let settled = false
      const cleanup = () => {
        if (settled) return
        settled = true
        if (signal) signal.removeEventListener('abort', onAbort)
      }
      const onAbort = () => {
        cleanup()
        entry.waiters = Math.max(0, entry.waiters - 1)
        // Only abort the shared request when the very last waiter cancels.
        if (entry.waiters === 0 && inflight === entry) {
          inflight = null
          entry.controller.abort()
          if (entry.epoch === snapshotEpoch) settleAfterAbort()
        }
        resolve()
      }
      if (signal) signal.addEventListener('abort', onAbort, { once: true })
      void entry.promise.finally(() => {
        cleanup()
        resolve()
      })
    })
  }

  function runSnapshotRequest(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.resolve()
    if (inflight && inflight.epoch === snapshotEpoch && inflight.url === snapshotUrl) {
      return waitForEntry(inflight, signal)
    }
    abortInflight()
    const epoch = beginSnapshotRequest()
    const controller = new AbortController()
    access.updateState({ ...access.getState(), loadState: { status: 'loading', epoch } })
    let entryRef: InflightRequest | null = null
    const request = Promise.resolve()
      .then(() => {
        if (epoch !== snapshotEpoch || controller.signal.aborted) return null
        return fetchFn(snapshotUrl, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        })
      })
      .then(async (response: FetchResponseLike | null) => {
        if (response === null || epoch !== snapshotEpoch || controller.signal.aborted) return
        if (!response || typeof response.json !== 'function') {
          settleMalformed({ ok: false, code: 'MALFORMED_RESPONSE', message: 'Invalid snapshot response' })
          return
        }
        let payload: unknown = null
        let parseError: unknown = null
        try { payload = await response.json() } catch (err) { parseError = err; payload = null }
        if (epoch !== snapshotEpoch || controller.signal.aborted) return
        const payloadObj = isRecord(payload) ? payload as ClientSnapshotLike : null
        if (!response.ok) {
          if (access.getState().snapshot) setRefreshError(payloadObj?.message || `HTTP ${response.status}`)
          else setSnapshotError({ ok: false, code: `HTTP_${response.status}`, message: payloadObj?.message || `HTTP ${response.status}` })
          return
        }
        if (parseError !== null || !payloadObj || typeof payloadObj.ok !== 'boolean') {
          settleMalformed({
            ok: false,
            code: 'MALFORMED_JSON',
            message: parseError instanceof Error ? parseError.message : 'Malformed snapshot payload',
          })
          return
        }
        if (payloadObj.ok === false) {
          if (access.getState().snapshot) setRefreshError(payloadObj.message || payloadObj.code || 'SNAPSHOT_FAILED')
          else setSnapshotError(payloadObj)
        } else {
          setSnapshotData(payloadObj)
        }
      })
      .catch((error: unknown) => {
        if (epoch !== snapshotEpoch || controller.signal.aborted) return
        if (isRecord(error) && error.name === 'AbortError') {
          settleAfterAbort()
          return
        }
        const message = error instanceof Error ? (error.message || 'FETCH_FAILED') : (String(error) || 'FETCH_FAILED')
        if (access.getState().snapshot) setRefreshError(message)
        else setSnapshotError({ ok: false, code: 'FETCH_FAILED', message })
      })
      .finally(() => {
        if (inflight === entryRef) inflight = null
      })
    const entry: InflightRequest = { epoch, url: snapshotUrl, controller, promise: request, waiters: 0 }
    entryRef = entry
    inflight = entry
    return waitForEntry(entry, signal)
  }

  return {
    setSnapshotData,
    setSnapshotError,
    setRefreshError,
    beginSnapshotRequest,
    isSnapshotRequestCurrent,
    abortSnapshotRequest,
    ensureLoaded(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      const state = access.getState()
      if (state.snapshot !== null && state.lastLoadedAt > 0) return Promise.resolve()
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
    forceRefresh(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
  }
}
