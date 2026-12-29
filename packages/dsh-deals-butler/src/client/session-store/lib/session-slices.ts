/**
 * Strictly `(sessionId, snapshotVersion)`-keyed focus, rightbar subview,
 * single-source `pendingSeedDraftId`, `(snapshotVersion, evidenceId, scope, asOf, quarter)`
 * evidence cache with coalesced/refcounted inflight requests, and Home reveal handoff.
 * Zero global `focusAnchorId` or `focusAnchorOwner` slot anywhere.
 */
import {
  isRecord,
  type EvidenceCacheEntry,
  type LoadEvidenceOptions,
  type SessionFetchFn,
  type SessionScopedState,
  type SessionStoreState,
  type StoreAccess,
} from './types.ts'

const trimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export const evidenceCacheKey = (
  snapshotVersion: string,
  evidenceId: string,
  scope?: string,
  asOf?: string,
  quarter?: string,
): string => `${snapshotVersion}\0${trimmed(evidenceId)}\0${trimmed(scope)}\0${trimmed(asOf)}\0${trimmed(quarter)}`

const emptySessionSlice = (snapshotVersion: string): SessionScopedState => ({
  focusAnchorId: null,
  focusAnchorVersion: snapshotVersion,
  rightbarSubView: 'ledger',
  pendingSeedDraftId: null,
  evidenceByKey: {},
})

const readSlice = (state: SessionStoreState, sid: string): SessionScopedState =>
  Object.prototype.hasOwnProperty.call(state.sessions, sid)
    ? state.sessions[sid]!
    : emptySessionSlice(state.snapshotVersion)

const withSlice = (state: SessionStoreState, sid: string, slice: SessionScopedState): SessionStoreState => ({
  ...state,
  sessions: { ...state.sessions, [sid]: slice },
})

const readBucket = (state: SessionStoreState, sid: string): Readonly<Record<string, EvidenceCacheEntry>> =>
  sid
    ? (Object.prototype.hasOwnProperty.call(state.sessions, sid) ? state.sessions[sid]!.evidenceByKey : {})
    : state.sharedEvidenceByKey

function makeEvidenceError(message: string, code: string): Error & { readonly code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

function resolveErrorCode(payloadObj: Record<string, unknown> | null, fallback: string): string {
  const raw = typeof payloadObj?.code === 'string' ? payloadObj.code.trim() : ''
  return raw || fallback
}

interface InflightEvidenceRequest {
  readonly requestId: number
  readonly targetVersion: string
  readonly sid: string
  readonly key: string
  readonly controller: AbortController
  readonly promise: Promise<EvidenceCacheEntry | null>
  waiters: number
}

export function createSessionSlices(access: StoreAccess) {
  let evidenceReqSeq = 0
  const latestEvidenceReq = new Map<string, number>()
  const inflightEvidence = new Map<string, InflightEvidenceRequest>()

  function setFocusAnchor(anchorId: string | null, sessionId: string): void {
    const sid = trimmed(sessionId)
    if (!sid) return
    const state = access.getState()
    const prev = readSlice(state, sid)
    access.updateState(withSlice(state, sid, { ...prev, focusAnchorId: anchorId, focusAnchorVersion: state.snapshotVersion }))
  }

  function focusAnchorForSession(sessionId?: string | null): string | null {
    const sid = trimmed(sessionId)
    if (!sid) return null
    const state = access.getState()
    if (!Object.prototype.hasOwnProperty.call(state.sessions, sid)) return null
    const slice = state.sessions[sid]!
    return slice.focusAnchorVersion === state.snapshotVersion ? slice.focusAnchorId : null
  }

  function requestHomeReveal(anchorId: string | null): void {
    const next = trimmed(anchorId) || null
    const state = access.getState()
    if (state.pendingHomeRevealAnchor !== next) access.updateState({ ...state, pendingHomeRevealAnchor: next })
  }

  function consumeHomeReveal(): string | null {
    const state = access.getState()
    const current = state.pendingHomeRevealAnchor
    if (!current) return null
    access.updateState({ ...state, pendingHomeRevealAnchor: null })
    return current
  }

  function setRightbarSubView(subView: 'ledger' | 'files', sessionId?: string): void {
    const sid = trimmed(sessionId)
    const state = access.getState()
    if (sid) {
      const prev = readSlice(state, sid)
      if (prev.rightbarSubView !== subView) access.updateState(withSlice(state, sid, { ...prev, rightbarSubView: subView }))
      return
    }
    if (state.rightbarSubView !== subView) access.updateState({ ...state, rightbarSubView: subView })
  }

  function rightbarSubViewForSession(sessionId?: string | null): 'ledger' | 'files' {
    const sid = trimmed(sessionId)
    const state = access.getState()
    return sid && Object.prototype.hasOwnProperty.call(state.sessions, sid)
      ? state.sessions[sid]!.rightbarSubView
      : state.rightbarSubView
  }

  function setPendingSeedPrompt(sessionId: string, prompt: string, autoParkedDraftId?: string): void {
    const sid = trimmed(sessionId)
    const text = trimmed(prompt)
    if (!sid || !text) return
    const state = access.getState()
    const prev = readSlice(state, sid)
    // Single source of truth: replace pendingSeedDraftId explicitly so a later
    // call without a draft never inherits and later deletes an unrelated old draft.
    const nextDraftId = trimmed(autoParkedDraftId) || null
    access.updateState({
      ...withSlice(state, sid, { ...prev, pendingSeedDraftId: nextDraftId }),
      pendingSeedPrompts: { ...state.pendingSeedPrompts, [sid]: text },
    })
  }

  function consumePendingSeedPrompt(sessionId: string): string | null {
    const sid = trimmed(sessionId)
    if (!sid) return null
    const state = access.getState()
    const slice = readSlice(state, sid)
    const existing = state.pendingSeedPrompts[sid] ?? null
    if (!existing) return null
    const nextPrompts = { ...state.pendingSeedPrompts }
    delete nextPrompts[sid]
    const draftId = slice.pendingSeedDraftId
    const nextDrafts = draftId ? state.drafts.filter((d) => d.id !== draftId) : state.drafts
    access.updateState({
      ...withSlice(state, sid, { ...slice, pendingSeedDraftId: null }),
      pendingSeedPrompts: nextPrompts,
      drafts: nextDrafts,
    })
    return existing
  }

  function cancelPendingSeedPrompt(sessionId: string): void {
    const sid = trimmed(sessionId)
    if (!sid) return
    const state = access.getState()
    const hasSlice = Object.prototype.hasOwnProperty.call(state.sessions, sid)
    const slice = readSlice(state, sid)
    const hasPrompt = Object.prototype.hasOwnProperty.call(state.pendingSeedPrompts, sid)
    const hasDraftId = slice.pendingSeedDraftId !== null
    if (!hasPrompt && !hasDraftId) return
    const nextPrompts = { ...state.pendingSeedPrompts }
    delete nextPrompts[sid]
    const base = hasSlice ? withSlice(state, sid, { ...slice, pendingSeedDraftId: null }) : state
    access.updateState({ ...base, pendingSeedPrompts: nextPrompts })
  }

  function getEvidence(
    sessionId: string | null | undefined,
    evidenceId: string,
    scope?: string,
    asOf?: string,
    quarter?: string,
  ): EvidenceCacheEntry | null {
    const sid = trimmed(sessionId)
    const eid = trimmed(evidenceId)
    if (!eid) return null
    const state = access.getState()
    const entry = readBucket(state, sid)[evidenceCacheKey(state.snapshotVersion, eid, scope, asOf, quarter)] ?? null
    return entry && entry.snapshotVersion === state.snapshotVersion ? entry : null
  }

  function writeEvidence(sid: string, key: string, entry: EvidenceCacheEntry): void {
    const state = access.getState()
    if (!sid) {
      access.updateState({ ...state, sharedEvidenceByKey: { ...state.sharedEvidenceByKey, [key]: entry } })
      return
    }
    const prev = readSlice(state, sid)
    access.updateState(withSlice(state, sid, { ...prev, evidenceByKey: { ...prev.evidenceByKey, [key]: entry } }))
  }

  function deleteEvidence(sid: string, key: string): void {
    const state = access.getState()
    if (!sid) {
      if (!Object.prototype.hasOwnProperty.call(state.sharedEvidenceByKey, key)) return
      const next = { ...state.sharedEvidenceByKey }
      delete next[key]
      access.updateState({ ...state, sharedEvidenceByKey: next })
      return
    }
    if (!Object.prototype.hasOwnProperty.call(state.sessions, sid)) return
    const prev = state.sessions[sid]!
    if (!Object.prototype.hasOwnProperty.call(prev.evidenceByKey, key)) return
    const next = { ...prev.evidenceByKey }
    delete next[key]
    access.updateState(withSlice(state, sid, { ...prev, evidenceByKey: next }))
  }

  function clearLoadingEntry(entry: InflightEvidenceRequest): void {
    if (latestEvidenceReq.get(`${entry.sid}\0${entry.key}`) !== entry.requestId) return
    if (access.getState().snapshotVersion !== entry.targetVersion) return
    const cur = readBucket(access.getState(), entry.sid)[entry.key]
    if (cur?.kind === 'loading' && cur.requestId === entry.requestId) {
      deleteEvidence(entry.sid, entry.key)
    }
  }

  function waitForEvidence(reqKey: string, entry: InflightEvidenceRequest, signal?: AbortSignal): Promise<EvidenceCacheEntry | null> {
    if (signal?.aborted) return Promise.resolve(null)
    entry.waiters += 1
    return new Promise<EvidenceCacheEntry | null>((resolve) => {
      let settled = false
      const cleanup = () => {
        if (settled) return
        settled = true
        signal?.removeEventListener('abort', onAbort)
      }
      const onAbort = () => {
        cleanup()
        entry.waiters = Math.max(0, entry.waiters - 1)
        // Only abort and clear loading when the last active consumer cancels.
        if (entry.waiters === 0 && inflightEvidence.get(reqKey) === entry) {
          inflightEvidence.delete(reqKey)
          entry.controller.abort()
          clearLoadingEntry(entry)
          if (latestEvidenceReq.get(reqKey) === entry.requestId) latestEvidenceReq.delete(reqKey)
        }
        resolve(null)
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      void entry.promise.then((res) => {
        cleanup()
        resolve(res)
      })
    })
  }

  async function loadEvidence(sessionId: string | null | undefined, opts: LoadEvidenceOptions): Promise<EvidenceCacheEntry | null> {
    const sid = trimmed(sessionId)
    const eid = trimmed(opts.evidenceId)
    const normScope = trimmed(opts.scope) || undefined
    const normAsOf = trimmed(opts.asOf) || undefined
    const normQuarter = trimmed(opts.quarter) || undefined
    const fetchFn: SessionFetchFn | undefined = opts.fetchFn ?? (typeof fetch === 'function' ? (fetch as SessionFetchFn) : undefined)
    if (!eid || typeof fetchFn !== 'function' || opts.signal?.aborted) return null

    const targetVersion = access.getState().snapshotVersion
    const key = evidenceCacheKey(targetVersion, eid, normScope, normAsOf, normQuarter)
    const reqKey = `${sid}\0${key}`
    if (!opts.force) {
      const existing = readBucket(access.getState(), sid)[key]
      if (
        existing?.kind === 'ready'
        && existing.snapshotVersion === targetVersion
        && existing.scope === normScope
        && existing.asOf === normAsOf
        && existing.quarter === normQuarter
      ) {
        return existing
      }
      const activeInflight = inflightEvidence.get(reqKey)
      if (activeInflight && activeInflight.targetVersion === targetVersion && !activeInflight.controller.signal.aborted) {
        return waitForEvidence(reqKey, activeInflight, opts.signal)
      }
    } else {
      const prev = inflightEvidence.get(reqKey)
      if (prev) {
        inflightEvidence.delete(reqKey)
        prev.controller.abort()
      }
    }

    evidenceReqSeq += 1
    const requestId = evidenceReqSeq
    const controller = new AbortController()
    latestEvidenceReq.set(reqKey, requestId)
    const metaFields = {
      ...(normScope !== undefined ? { scope: normScope } : {}),
      ...(normAsOf !== undefined ? { asOf: normAsOf } : {}),
      ...(normQuarter !== undefined ? { quarter: normQuarter } : {}),
    }
    writeEvidence(sid, key, { kind: 'loading', snapshotVersion: targetVersion, evidenceId: eid, ...metaFields, requestId })

    const isCurrent = () =>
      !controller.signal.aborted
      && access.getState().snapshotVersion === targetVersion
      && latestEvidenceReq.get(reqKey) === requestId

    let entryRef: InflightEvidenceRequest | null = null
    const promise = (async (): Promise<EvidenceCacheEntry | null> => {
      try {
        const params = new URLSearchParams({ id: eid })
        if (normAsOf) params.set('asOf', normAsOf)
        if (normQuarter) params.set('quarter', normQuarter)
        if (normScope) params.set('scope', normScope)
        const response = await fetchFn(`/deals-butler/evidence?${params.toString()}`, {
          method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: controller.signal,
        })
        if (!isCurrent()) return null
        const payload = await response.json().catch(() => null)
        if (!isCurrent()) return null
        const payloadObj = isRecord(payload) ? payload : null
        if (!response.ok) {
          const msg = typeof payloadObj?.message === 'string' && payloadObj.message ? payloadObj.message : `HTTP ${response.status}`
          throw makeEvidenceError(msg, resolveErrorCode(payloadObj, `HTTP_${response.status}`))
        }
        if (!payloadObj || payloadObj.ok !== true || payloadObj.evidenceId !== eid) {
          const msg = typeof payloadObj?.message === 'string' && payloadObj.message ? payloadObj.message : 'EVIDENCE_FAILED'
          throw makeEvidenceError(msg, resolveErrorCode(payloadObj, 'EVIDENCE_FAILED'))
        }
        const ready: EvidenceCacheEntry = { kind: 'ready', snapshotVersion: targetVersion, evidenceId: eid, ...metaFields, data: payloadObj }
        writeEvidence(sid, key, ready)
        return ready
      } catch (error: unknown) {
        if (controller.signal.aborted || (isRecord(error) && error.name === 'AbortError')) {
          if (entryRef) clearLoadingEntry(entryRef)
          return null
        }
        if (!isCurrent()) return null
        const errorCode = isRecord(error) && typeof error.code === 'string' && error.code.trim() !== '' ? error.code.trim() : undefined
        const errEntry: EvidenceCacheEntry = {
          kind: 'error', snapshotVersion: targetVersion, evidenceId: eid, ...metaFields,
          error: error instanceof Error ? error.message : String(error), ...(errorCode ? { errorCode } : {}),
        }
        writeEvidence(sid, key, errEntry)
        return errEntry
      } finally {
        if (inflightEvidence.get(reqKey) === entryRef) inflightEvidence.delete(reqKey)
        if (latestEvidenceReq.get(reqKey) === requestId) latestEvidenceReq.delete(reqKey)
      }
    })()

    const entry: InflightEvidenceRequest = { requestId, targetVersion, sid, key, controller, promise, waiters: 0 }
    entryRef = entry
    inflightEvidence.set(reqKey, entry)
    return waitForEvidence(reqKey, entry, opts.signal)
  }

  return {
    setFocusAnchor, focusAnchorForSession, requestHomeReveal, consumeHomeReveal,
    setRightbarSubView, rightbarSubViewForSession, setPendingSeedPrompt,
    consumePendingSeedPrompt, cancelPendingSeedPrompt, getEvidence, loadEvidence,
  }
}
