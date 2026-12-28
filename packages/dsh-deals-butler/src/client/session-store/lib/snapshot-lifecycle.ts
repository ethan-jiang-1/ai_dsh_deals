/**
 * Snapshot fetch lifecycle, epoch fencing, and monotonic `snapshotVersion`
 * calculation for the `session-store` deep module.
 */
import type { ClientSnapshotLike } from '../../client-types.ts'
import {
  isRecord,
  type FetchResponseLike,
  type SessionFetchFn,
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

export function createSnapshotLifecycle(access: StoreAccess) {
  let inflight: Promise<void> | null = null
  let inflightEpoch = 0
  let snapshotEpoch = 0

  function setSnapshotData(data: ClientSnapshotLike | null): void {
    snapshotEpoch += 1
    const state = access.getState()
    const shellMode = resolvePayloadShellMode(data, state.shellMode)
    const loadedAt = Date.now()
    const nextSeq = state.snapshotSettledSeq + 1
    access.updateState({
      ...state,
      shellMode,
      snapshot: data,
      snapshotError: null,
      loadState: { status: 'ready', loadedAt },
      lastLoadedAt: loadedAt,
      snapshotSettledSeq: nextSeq,
      snapshotVersion: computeSnapshotVersion(data, nextSeq),
    })
  }

  function setSnapshotError(err: unknown): void {
    snapshotEpoch += 1
    const state = access.getState()
    const normalized = normalizeError(err, 'SNAPSHOT_FAILED')
    const shellMode = resolvePayloadShellMode(normalized, state.shellMode)
    const nextSeq = state.snapshotSettledSeq + 1
    access.updateState({
      ...state,
      shellMode,
      snapshot: null,
      snapshotError: normalized,
      loadState: { status: 'error', error: normalized },
      lastLoadedAt: Date.now(),
      snapshotSettledSeq: nextSeq,
      snapshotVersion: computeSnapshotVersion(null, nextSeq),
    })
  }

  function setRefreshError(err: unknown): void {
    snapshotEpoch += 1
    const state = access.getState()
    const normalized = normalizeError(err, 'FETCH_FAILED')
    const loadedAt = Date.now()
    const nextSeq = state.snapshotSettledSeq + 1
    access.updateState({
      ...state,
      snapshotError: normalized,
      loadState: state.snapshot
        ? { status: 'stale', loadedAt, error: normalized }
        : { status: 'error', error: normalized },
      lastLoadedAt: loadedAt,
      snapshotSettledSeq: nextSeq,
      snapshotVersion: state.snapshot ? state.snapshotVersion : computeSnapshotVersion(null, nextSeq),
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
    settleAfterAbort()
  }

  function runSnapshotRequest(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
    const epoch = beginSnapshotRequest()
    access.updateState({ ...access.getState(), loadState: { status: 'loading', epoch } })
    const request = Promise.resolve()
      .then(() => {
        if (epoch !== snapshotEpoch || signal?.aborted) return null
        return fetchFn(snapshotUrl, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          ...(signal ? { signal } : {}),
        })
      })
      .then(async (response: FetchResponseLike | null) => {
        if (response === null || epoch !== snapshotEpoch || signal?.aborted) return
        if (!response || typeof response.json !== 'function') {
          settleMalformed({ ok: false, code: 'MALFORMED_RESPONSE', message: 'Invalid snapshot response' })
          return
        }
        let payload: unknown = null
        let parseError: unknown = null
        try { payload = await response.json() } catch (err) { parseError = err; payload = null }
        if (epoch !== snapshotEpoch || signal?.aborted) return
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
        if (epoch !== snapshotEpoch) return
        if (isRecord(error) && error.name === 'AbortError') {
          settleAfterAbort()
          return
        }
        const message = error instanceof Error ? (error.message || 'FETCH_FAILED') : (String(error) || 'FETCH_FAILED')
        if (access.getState().snapshot) setRefreshError(message)
        else setSnapshotError({ ok: false, code: 'FETCH_FAILED', message })
      })
      .finally(() => {
        if (inflight === request) { inflight = null; inflightEpoch = 0 }
      })
    inflight = request
    inflightEpoch = epoch
    return request
  }

  return {
    setSnapshotData,
    setSnapshotError,
    setRefreshError,
    beginSnapshotRequest,
    isSnapshotRequestCurrent,
    abortSnapshotRequest,
    ensureLoaded(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      if (access.getState().lastLoadedAt > 0) return Promise.resolve()
      if (inflight && inflightEpoch === snapshotEpoch) return inflight
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
    forceRefresh(fetchFn: SessionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      if (inflight && inflightEpoch === snapshotEpoch) return inflight
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
  }
}
