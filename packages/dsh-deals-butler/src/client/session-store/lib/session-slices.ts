/**
 * Strictly `(sessionId, snapshotVersion)`-keyed focus, rightbar subview,
 * pending seed prompt, evidence cache, and Home reveal handoff transitions.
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

export const evidenceCacheKey = (snapshotVersion: string, evidenceId: string, scope?: string): string =>
  `${snapshotVersion}\0${evidenceId}\0${trimmed(scope)}`

const emptySessionSlice = (snapshotVersion: string): SessionScopedState => ({
  focusAnchorId: null,
  focusAnchorVersion: snapshotVersion,
  rightbarSubView: 'ledger',
  pendingSeedPrompt: null,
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

function makeEvidenceError(message: string, code: string): Error & { readonly code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

function resolveErrorCode(payloadObj: Record<string, unknown> | null, fallback: string): string {
  const raw = typeof payloadObj?.code === 'string' ? payloadObj.code.trim() : ''
  return raw || fallback
}

export function createSessionSlices(access: StoreAccess) {
  let evidenceReqSeq = 0
  const latestEvidenceReq = new Map<string, number>()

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
    return Object.prototype.hasOwnProperty.call(state.sessions, sid) ? state.sessions[sid]!.focusAnchorId : null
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
    const nextDraftIds = autoParkedDraftId
      ? { ...state.pendingSeedDraftIds, [sid]: autoParkedDraftId }
      : state.pendingSeedDraftIds
    access.updateState({
      ...withSlice(state, sid, { ...prev, pendingSeedPrompt: text, pendingSeedDraftId: autoParkedDraftId ?? prev.pendingSeedDraftId }),
      pendingSeedPrompts: { ...state.pendingSeedPrompts, [sid]: text },
      pendingSeedDraftIds: nextDraftIds,
    })
  }

  function consumePendingSeedPrompt(sessionId: string): string | null {
    const sid = trimmed(sessionId)
    if (!sid) return null
    const state = access.getState()
    const slice = readSlice(state, sid)
    const existing = slice.pendingSeedPrompt ?? state.pendingSeedPrompts[sid] ?? null
    if (!existing) return null
    const nextPrompts = { ...state.pendingSeedPrompts }
    delete nextPrompts[sid]
    const draftId = slice.pendingSeedDraftId ?? state.pendingSeedDraftIds[sid] ?? null
    const nextDraftIds = draftId ? { ...state.pendingSeedDraftIds } : state.pendingSeedDraftIds
    if (draftId) delete nextDraftIds[sid]
    const nextDrafts = draftId ? state.drafts.filter((d) => d.id !== draftId) : state.drafts
    access.updateState({
      ...withSlice(state, sid, { ...slice, pendingSeedPrompt: null, pendingSeedDraftId: null }),
      pendingSeedPrompts: nextPrompts,
      pendingSeedDraftIds: nextDraftIds,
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
    const hasPrompt = slice.pendingSeedPrompt !== null || Object.prototype.hasOwnProperty.call(state.pendingSeedPrompts, sid)
    const hasDraftId = slice.pendingSeedDraftId !== null || Object.prototype.hasOwnProperty.call(state.pendingSeedDraftIds, sid)
    if (!hasPrompt && !hasDraftId) return
    const nextPrompts = { ...state.pendingSeedPrompts }
    const nextDraftIds = { ...state.pendingSeedDraftIds }
    delete nextPrompts[sid]
    delete nextDraftIds[sid]
    const base = hasSlice ? withSlice(state, sid, { ...slice, pendingSeedPrompt: null, pendingSeedDraftId: null }) : state
    access.updateState({ ...base, pendingSeedPrompts: nextPrompts, pendingSeedDraftIds: nextDraftIds })
  }

  function getEvidence(sessionId: string, evidenceId: string, scope?: string): EvidenceCacheEntry | null {
    const sid = trimmed(sessionId)
    const eid = trimmed(evidenceId)
    if (!sid || !eid) return null
    const state = access.getState()
    if (!Object.prototype.hasOwnProperty.call(state.sessions, sid)) return null
    const entry = state.sessions[sid]!.evidenceByKey[evidenceCacheKey(state.snapshotVersion, eid, scope)] ?? null
    return entry && entry.snapshotVersion === state.snapshotVersion ? entry : null
  }

  function writeEvidence(sid: string, key: string, entry: EvidenceCacheEntry): void {
    const state = access.getState()
    const prev = readSlice(state, sid)
    access.updateState(withSlice(state, sid, { ...prev, evidenceByKey: { ...prev.evidenceByKey, [key]: entry } }))
  }

  async function loadEvidence(sessionId: string, opts: LoadEvidenceOptions): Promise<EvidenceCacheEntry | null> {
    const sid = trimmed(sessionId)
    const eid = trimmed(opts.evidenceId)
    const fetchFn: SessionFetchFn | undefined = opts.fetchFn ?? (typeof fetch === 'function' ? (fetch as SessionFetchFn) : undefined)
    if (!sid || !eid || typeof fetchFn !== 'function') return null

    const targetVersion = access.getState().snapshotVersion
    const key = evidenceCacheKey(targetVersion, eid, opts.scope)
    const reqKey = `${sid}\0${key}`
    if (!opts.force) {
      const existing = readSlice(access.getState(), sid).evidenceByKey[key]
      if (existing?.kind === 'ready' && existing.snapshotVersion === targetVersion && existing.scope === opts.scope) return existing
    }

    evidenceReqSeq += 1
    const requestId = evidenceReqSeq
    latestEvidenceReq.set(reqKey, requestId)
    const scopeField = opts.scope !== undefined ? { scope: opts.scope } : {}
    writeEvidence(sid, key, { kind: 'loading', snapshotVersion: targetVersion, evidenceId: eid, ...scopeField, requestId })

    const isCurrent = () => !opts.signal?.aborted && access.getState().snapshotVersion === targetVersion && latestEvidenceReq.get(reqKey) === requestId
    try {
      const params = new URLSearchParams({ id: eid })
      if (opts.asOf) params.set('asOf', opts.asOf)
      if (opts.quarter) params.set('quarter', opts.quarter)
      if (opts.scope) params.set('scope', opts.scope)
      const response = await fetchFn(`/deals-butler/evidence?${params.toString()}`, {
        method: 'GET', cache: 'no-store', credentials: 'same-origin', ...(opts.signal ? { signal: opts.signal } : {}),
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
      const ready: EvidenceCacheEntry = { kind: 'ready', snapshotVersion: targetVersion, evidenceId: eid, ...scopeField, data: payloadObj }
      writeEvidence(sid, key, ready)
      return ready
    } catch (error: unknown) {
      if (!isCurrent() || (isRecord(error) && error.name === 'AbortError')) return null
      const errorCode = isRecord(error) && typeof error.code === 'string' && error.code.trim() !== '' ? error.code.trim() : undefined
      const errEntry: EvidenceCacheEntry = {
        kind: 'error', snapshotVersion: targetVersion, evidenceId: eid, ...scopeField,
        error: error instanceof Error ? error.message : String(error), ...(errorCode ? { errorCode } : {}),
      }
      writeEvidence(sid, key, errEntry)
      return errEntry
    }
  }

  return {
    setFocusAnchor, focusAnchorForSession, requestHomeReveal, consumeHomeReveal,
    setRightbarSubView, rightbarSubViewForSession, setPendingSeedPrompt,
    consumePendingSeedPrompt, cancelPendingSeedPrompt, getEvidence, loadEvidence,
  }
}
