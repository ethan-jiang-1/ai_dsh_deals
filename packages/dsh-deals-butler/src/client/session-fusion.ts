/**
 * Client-side session fusion module (Phases 1–4):
 * - Shared reactive snapshot + Draft Tray + pending seed store (no second backend DB)
 * - Idempotent `ensureLoaded` bootstrap for direct reload on session URLs
 * - Official DSH 0.3.0-rc.4 slots with strict Rules of Hooks invariance
 *   (every hook runs unconditionally at the top of each component, outside try/catch)
 * - Zero auto-archive, zero historical message mutation, zero non-deals pollution
 */
import { formatBpsBig, formatWanFromCents } from '../engine/quote-core.ts'
import {
  buildAnchorOptions,
  detectPasteAnchors,
  isAnchorClosedInSnapshot,
  isSessionDrifted,
  parsePastedQuoteTerms,
  previewPastedQuote,
  summarizeSessionActivity,
  type DealsMatterState,
} from '../engine/session-matter-core.ts'
import {
  buildHeroDecisionCards,
  buildQuickLaunchGroups,
  formatAnchorDisplayId,
  type CockpitSeamExtensions,
  type SandboxPrefillParams,
} from './cockpit-seams.ts'
import {
  focusInitialInsideDialog,
  handleStackedDialogKeyDown,
  registerStackedDialog,
  type DialogContainerLike,
  type DialogFocusableLike,
} from './dialog-focus-trap.ts'
import { buildDriftFollowupPrompt, buildWeeklyCheckinPrompt } from './handoff-prompts.ts'
import { formatMoney, formatWanOrMissing } from './helpers.ts'
import { launchDealsSession } from './session-bridge.ts'
import { createStandaloneSlotController, openRightbarTab, resolveInitializedWorkspaceId } from './dsh-bridge.ts'
import {
  createPortalPopover,
  createRightbarNavigationHelper,
  insertDraftWithFeedback,
  isImeEnter,
} from './interaction-primitives.ts'
import type { ClientDocumentPortalLike, ClientEventLike, ClientHostContextLike, ClientSnapshotLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'
import { useAskDraftLifecycle } from './ask-draft-lifecycle.ts'

export interface DealsDraftNote {
  id: string
  anchorId: string
  anchorLabel: string
  anchorType: string
  text: string
  savedAt: string
}

export interface DealsRouterPrompt {
  anchorId: string
  anchorLabel: string
  prompt: string
  existingSessionId: string
  existingTitle: string
  existingUpdatedAt?: number
  existingAsOf?: string
  existingVerdict?: string
  existingSessions?: readonly {
    readonly id: string
    readonly title: string
    readonly updatedAt?: number
    readonly asOf?: string
    readonly verdict?: string
  }[]
  autoParkedDraftId?: string
}

export interface MatterIdentityDeal {
  readonly id?: string
  readonly sourceId?: string
  readonly quoteId?: string | null
  readonly alternateQuoteIds?: readonly string[]
}

export interface MatterIdentitySnapshot {
  readonly dealBoard?: { readonly deals?: readonly MatterIdentityDeal[] }
  readonly quotes?: {
    readonly quotes?: readonly {
      readonly quoteId?: string
      readonly opportunityId?: string | null
    }[]
  }
}

function trimmedId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Quote, opportunity, and contract ids that belong to one board object. */
export function relatedMatterAnchorIds(
  anchorId: string,
  snapshot?: MatterIdentitySnapshot | null,
): ReadonlySet<string> {
  const key = trimmedId(anchorId)
  const ids = new Set<string>()
  if (!key) return ids
  ids.add(key)
  const deals = snapshot?.dealBoard?.deals ?? []
  const quotes = snapshot?.quotes?.quotes ?? []
  let grew = true
  while (grew) {
    grew = false
    for (const deal of deals) {
      const family = [
        deal.id,
        deal.sourceId,
        deal.quoteId,
        ...(deal.alternateQuoteIds ?? []),
      ].map(trimmedId).filter(Boolean)
      if (!family.some((id) => ids.has(id))) continue
      for (const id of family) {
        if (ids.has(id)) continue
        ids.add(id)
        grew = true
      }
    }
    for (const quote of quotes) {
      const quoteId = trimmedId(quote.quoteId)
      const opportunityId = trimmedId(quote.opportunityId)
      if (!quoteId) continue
      if (!ids.has(quoteId) && !(opportunityId && ids.has(opportunityId))) continue
      if (!ids.has(quoteId)) {
        ids.add(quoteId)
        grew = true
      }
      if (opportunityId && !ids.has(opportunityId)) {
        ids.add(opportunityId)
        grew = true
      }
    }
  }
  return ids
}

export function sessionMatchesMatterAnchor(
  sessionAnchorId: unknown,
  launchAnchorId: string,
  snapshot?: MatterIdentitySnapshot | null,
): boolean {
  const sessionId = trimmedId(sessionAnchorId)
  if (!sessionId) return false
  return relatedMatterAnchorIds(launchAnchorId, snapshot).has(sessionId)
}

export type SnapshotLoadState =
  | { status: 'idle' }
  | { status: 'loading'; epoch: number }
  | { status: 'ready'; loadedAt: number }
  | { status: 'stale'; loadedAt: number; error: unknown }
  | { status: 'error'; error: unknown }

export type FusionSnapshotLike = ClientSnapshotLike

export interface FusionSessionSummaryLike extends UnknownRecord {
  readonly id?: string
  readonly blank?: boolean
  readonly running?: boolean
  readonly updatedAt?: number
  readonly displayTitle?: string
  readonly title?: string
  readonly projectionValues?: {
    readonly agentPreset?: string
    readonly dealsMatter?: Partial<DealsMatterState>
  }
}

type UseSessionsHook = <R>(selector: (s: { readonly ids?: readonly string[]; readonly byId?: Readonly<Record<string, FusionSessionSummaryLike>> }) => R) => R
type UseWorkspacesHook = <R>(selector: (w: { readonly archivedSessionIds?: readonly unknown[] }) => R) => R

interface FetchResponseLike {
  readonly ok: boolean
  readonly status: number
  readonly json: () => Promise<unknown>
}

type FusionFetchFn = (url: string, init?: RequestInit) => Promise<FetchResponseLike>

interface FusionSlotProps extends UnknownRecord {
  readonly children?: unknown
  readonly wide?: boolean
  readonly size?: number
  readonly sessionId?: string
  readonly t?: TranslatorFn
  readonly useSessions?: UseSessionsHook
  readonly useWorkspaces?: UseWorkspacesHook
  readonly useDocumentPortal?: () => ClientDocumentPortalLike
  readonly useSession?: <R>(selector: (s: { readonly blank?: boolean }) => R) => R
  readonly useInput?: <R>(selector: (s: { readonly draft?: string }) => R) => R
  readonly session?: { readonly blank?: boolean }
  readonly presentation?: string
  readonly dismissOverlay?: () => void
  readonly input?: { readonly draft?: string }
  readonly inputActions?: { readonly setDraft?: (text: string) => void }
}

type FusionContextLike = ClientHostContextLike

export interface DealsFusionStoreState {
  shellMode: 'standalone' | 'shared'
  snapshot: FusionSnapshotLike | null
  snapshotError: FusionSnapshotLike | string | null
  loadState: SnapshotLoadState
  lastLoadedAt: number
  snapshotSettledSeq: number
  drafts: DealsDraftNote[]
  pendingSeedPrompts: Record<string, string>
  pendingSeedDraftIds: Record<string, string>
  pendingSandboxPrefill: SandboxPrefillParams | null
  seamExtensions: CockpitSeamExtensions
  focusAnchorId: string | null
  focusAnchors: Record<string, string | null>
  focusAnchorOwner: string | null
  rightbarSubView: 'ledger' | 'files'
  routerPrompt: DealsRouterPrompt | null
}

function resolvePayloadShellMode(payload: unknown, fallback: 'standalone' | 'shared'): 'standalone' | 'shared' {
  const mode = payload && typeof payload === 'object' ? (payload as UnknownRecord).shellMode : undefined
  if (mode === 'standalone' || mode === 'shared') return mode
  return fallback
}

/**
 * Extract a 万-denominated amount from pasted draft text. This is the same
 * grammar as engine previewPastedQuote (comma-grouped thousands included), so
 * the preflight pill and the sandbox prefill never disagree about the amount.
 * Returns the comma-free numeric string: "1,250 万" -> "1250".
 */
export function matchWanAmount(text: string): string | undefined {
  const match = String(text ?? '').match(/(?:^|[^\d.,-])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?)\s*万/)
  return match === null ? undefined : match[1].replace(/,/g, '')
}

export function createSessionFusionStore() {
  let state: DealsFusionStoreState = {
    shellMode: 'shared',
    snapshot: null,
    snapshotError: null,
    loadState: { status: 'idle' },
    lastLoadedAt: 0,
    snapshotSettledSeq: 0,
    drafts: [],
    pendingSeedPrompts: {},
    pendingSeedDraftIds: {},
    pendingSandboxPrefill: null,
    seamExtensions: {},
    focusAnchorId: null,
    focusAnchors: {},
    focusAnchorOwner: null,
    rightbarSubView: 'ledger',
    routerPrompt: null,
  }
  let inflight: Promise<void> | null = null
  let inflightEpoch = 0
  let snapshotEpoch = 0
  const listeners = new Set<() => void>()
  const emit = () => {
    for (const listener of listeners) listener()
  }

  function setSnapshotData(data: FusionSnapshotLike | null) {
    snapshotEpoch += 1
    const shellMode = resolvePayloadShellMode(data, state.shellMode)
    const loadedAt = Date.now()
    state = {
      ...state,
      shellMode,
      snapshot: data,
      snapshotError: null,
      loadState: { status: 'ready', loadedAt },
      lastLoadedAt: loadedAt,
      snapshotSettledSeq: state.snapshotSettledSeq + 1,
    }
    emit()
  }

  function normalizeError(err: unknown, fallback: string): FusionSnapshotLike | string {
    if (err === null || err === undefined) return fallback
    if (typeof err === 'string') return err === '' ? fallback : err
    if (typeof err === 'object') return err as FusionSnapshotLike
    return String(err) || fallback
  }

  function setSnapshotError(err: unknown) {
    snapshotEpoch += 1
    const normalized = normalizeError(err, 'SNAPSHOT_FAILED')
    const shellMode = resolvePayloadShellMode(normalized, state.shellMode)
    state = {
      ...state,
      shellMode,
      snapshot: null,
      snapshotError: normalized,
      loadState: { status: 'error', error: normalized },
      lastLoadedAt: Date.now(),
      snapshotSettledSeq: state.snapshotSettledSeq + 1,
    }
    emit()
  }

  function setRefreshError(err: unknown) {
    snapshotEpoch += 1
    const normalized = normalizeError(err, 'FETCH_FAILED')
    const loadedAt = Date.now()
    state = {
      ...state,
      snapshotError: normalized,
      loadState: state.snapshot
        ? { status: 'stale', loadedAt, error: normalized }
        : { status: 'error', error: normalized },
      lastLoadedAt: loadedAt,
      snapshotSettledSeq: state.snapshotSettledSeq + 1,
    }
    emit()
  }

  function settleAfterAbort() {
    const hasError = state.snapshotError !== null && state.snapshotError !== undefined
    const nextLoadState: SnapshotLoadState = state.snapshot
      ? (hasError
          ? { status: 'stale', loadedAt: state.lastLoadedAt, error: state.snapshotError }
          : { status: 'ready', loadedAt: state.lastLoadedAt })
      : (hasError
          ? { status: 'error', error: state.snapshotError }
          : { status: 'idle' })
    state = { ...state, loadState: nextLoadState, snapshotSettledSeq: state.snapshotSettledSeq + 1 }
    emit()
  }

  function settleMalformed(err: unknown) {
    if (state.snapshot) setRefreshError(err)
    else setSnapshotError(err)
  }

  /** Every snapshot fetch (store or HomeView) claims a new epoch; only the
   * latest request may write snapshot/snapshotError, so a slow older response
   * can never overwrite a newer one. */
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

  function runSnapshotRequest(fetchFn: FusionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
    const epoch = beginSnapshotRequest()
    state = { ...state, loadState: { status: 'loading', epoch } }
    emit()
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
        const payloadObj = payload && typeof payload === 'object' ? payload as FusionSnapshotLike : null
        if (!response.ok) {
          if (state.snapshot) setRefreshError(payloadObj?.message || `HTTP ${response.status}`)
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
          // A 200 with ok:false is still a refresh failure: keep the last good
          // snapshot (stale) instead of clearing it to the empty state.
          if (state.snapshot) setRefreshError(payloadObj.message || payloadObj.code || 'SNAPSHOT_FAILED')
          else setSnapshotError(payloadObj)
        } else {
          setSnapshotData(payloadObj)
        }
      })
      .catch((error: unknown) => {
        if (epoch !== snapshotEpoch) return
        if (error && typeof error === 'object' && (error as { readonly name?: unknown }).name === 'AbortError') {
          settleAfterAbort()
          return
        }
        if (state.snapshot) setRefreshError(error instanceof Error ? (error.message || 'FETCH_FAILED') : (String(error) || 'FETCH_FAILED'))
        else setSnapshotError({ ok: false, code: 'FETCH_FAILED', message: error instanceof Error ? (error.message || 'FETCH_FAILED') : (String(error) || 'FETCH_FAILED') })
      })
      .finally(() => {
        if (inflight === request) { inflight = null; inflightEpoch = 0 }
      })
    inflight = request
    inflightEpoch = epoch
    return request
  }

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setSnapshotData,
    setSnapshotError,
    setRefreshError,
    beginSnapshotRequest,
    isSnapshotRequestCurrent,
    abortSnapshotRequest,
    ensureLoaded(fetchFn: FusionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      if (state.lastLoadedAt > 0) return Promise.resolve()
      if (inflight && inflightEpoch === snapshotEpoch) return inflight
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
    forceRefresh(fetchFn: FusionFetchFn, snapshotUrl: string, signal?: AbortSignal): Promise<void> {
      if (inflight && inflightEpoch === snapshotEpoch) return inflight
      if (typeof fetchFn !== 'function') return Promise.resolve()
      return runSnapshotRequest(fetchFn, snapshotUrl, signal)
    },
    addDraft(note: DealsDraftNote) {
      state = { ...state, drafts: [note, ...state.drafts].slice(0, 12) }
      emit()
      return note
    },
    setSandboxPrefill(params: SandboxPrefillParams | null) {
      state = { ...state, pendingSandboxPrefill: params }
      emit()
    },
    consumeSandboxPrefill(): SandboxPrefillParams | null {
      const current = state.pendingSandboxPrefill
      if (!current) return null
      state = { ...state, pendingSandboxPrefill: null }
      emit()
      return current
    },
    setSeamExtensions(patch: Partial<CockpitSeamExtensions>) {
      state = { ...state, seamExtensions: { ...state.seamExtensions, ...patch } }
      emit()
    },
    parkDraft(item: { anchorId?: string; anchorLabel?: string; anchorType?: string; text: string }) {
      const trimmed = String(item.text ?? '').trim()
      if (!trimmed) return null
      const note: DealsDraftNote = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        anchorId: item.anchorId ?? '',
        anchorLabel: item.anchorLabel ?? '',
        anchorType: item.anchorType ?? 'none',
        text: trimmed,
        savedAt: new Date().toTimeString().slice(0, 5),
      }
      state = { ...state, drafts: [note, ...state.drafts].slice(0, 12) }
      emit()
      return note
    },
    removeDraft(id: string) {
      const next = state.drafts.filter((d) => d.id !== id)
      if (next.length === state.drafts.length) return
      state = { ...state, drafts: next }
      emit()
    },
    setPendingSeedPrompt(sessionId: string, prompt: string, autoParkedDraftId?: string) {
      const trimmed = String(prompt ?? '').trim()
      if (!sessionId || !trimmed) return
      const nextDraftIds = autoParkedDraftId
        ? { ...state.pendingSeedDraftIds, [sessionId]: autoParkedDraftId }
        : state.pendingSeedDraftIds
      state = {
        ...state,
        pendingSeedPrompts: { ...state.pendingSeedPrompts, [sessionId]: trimmed },
        pendingSeedDraftIds: nextDraftIds,
      }
      emit()
    },
    consumePendingSeedPrompt(sessionId: string): string | null {
      const existing = state.pendingSeedPrompts[sessionId]
      if (!existing) return null
      const next = { ...state.pendingSeedPrompts }
      delete next[sessionId]
      const draftId = state.pendingSeedDraftIds[sessionId]
      let nextDraftIds = state.pendingSeedDraftIds
      let nextDrafts = state.drafts
      if (draftId) {
        nextDraftIds = { ...state.pendingSeedDraftIds }
        delete nextDraftIds[sessionId]
        nextDrafts = state.drafts.filter((d) => d.id !== draftId)
      }
      state = { ...state, pendingSeedPrompts: next, pendingSeedDraftIds: nextDraftIds, drafts: nextDrafts }
      emit()
      return existing
    },
    cancelPendingSeedPrompt(sessionId: string): void {
      const hasPrompt = Object.prototype.hasOwnProperty.call(state.pendingSeedPrompts, sessionId)
      const hasDraftId = Object.prototype.hasOwnProperty.call(state.pendingSeedDraftIds, sessionId)
      if (!hasPrompt && !hasDraftId) return
      const next = { ...state.pendingSeedPrompts }
      delete next[sessionId]
      const nextDraftIds = { ...state.pendingSeedDraftIds }
      delete nextDraftIds[sessionId]
      state = { ...state, pendingSeedPrompts: next, pendingSeedDraftIds: nextDraftIds }
      emit()
    },
    setFocusAnchor(anchorId: string | null, sessionId?: string) {
      const sid = typeof sessionId === 'string' ? sessionId.trim() : ''
      if (sid) {
        state = {
          ...state,
          focusAnchorId: anchorId,
          focusAnchorOwner: sid,
          focusAnchors: { ...state.focusAnchors, [sid]: anchorId },
        }
      } else {
        // Untagged writes stay globally visible, and HomeView can clear the
        // global slot without wiping per-session focus restored on return.
        state = { ...state, focusAnchorId: anchorId, focusAnchorOwner: null }
      }
      emit()
    },
    focusAnchorForSession(sessionId?: string | null) {
      const sid = typeof sessionId === 'string' ? sessionId.trim() : ''
      if (!sid) return state.focusAnchorId
      if (Object.prototype.hasOwnProperty.call(state.focusAnchors, sid)) {
        return state.focusAnchors[sid]
      }
      if (!state.focusAnchorOwner || state.focusAnchorOwner === sid) {
        return state.focusAnchorId
      }
      return null
    },
    setRightbarSubView(subView: 'ledger' | 'files') {
      if (state.rightbarSubView === subView) return
      state = { ...state, rightbarSubView: subView }
      emit()
    },
    setRouterPrompt(prompt: DealsRouterPrompt | null) {
      state = { ...state, routerPrompt: prompt }
      emit()
    },
  }
}

function readSummary(useSessions: UseSessionsHook | undefined, sessionId: string | undefined): FusionSessionSummaryLike | undefined {
  if (typeof useSessions !== 'function') return undefined
  return useSessions((snap) => (sessionId ? snap?.byId?.[sessionId] : undefined))
}

function readAllSessions(useSessions: UseSessionsHook | undefined): { ids: readonly string[]; byId: Readonly<Record<string, FusionSessionSummaryLike>> } {
  if (typeof useSessions !== 'function') return { ids: [], byId: {} }
  const rawIds = useSessions((s) => (Array.isArray(s?.ids) ? s.ids : []))
  const rawById = useSessions((s) => (s?.byId && typeof s.byId === 'object' ? s.byId : {}))
  return { ids: Array.isArray(rawIds) ? rawIds : [], byId: rawById ?? {} }
}

function isActiveDealsSession(s: FusionSessionSummaryLike | null | undefined): boolean {
  if (!s) return false
  return !(s.blank === true && !s.projectionValues?.dealsMatter?.hasTurns && !s.running)
}

export function createSessionFusion(React: ReactLike, ui: Pick<UiPrimitives, 'h' | 'Icon'>, store: ReturnType<typeof createSessionFusionStore>) {
  const { h, Icon } = ui
  const { useEffect, useState } = React
  const PortalPopover = createPortalPopover(React)
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))

  const useFusionState = typeof React.useSyncExternalStore === 'function'
    ? () => React.useSyncExternalStore!(store.subscribe, store.getSnapshot, store.getSnapshot)
    : () => {
      const [snap, setSnap] = useState(() => store.getSnapshot())
      useEffect(() => {
        const off = store.subscribe(() => setSnap(store.getSnapshot()))
        setSnap((prev) => {
          const cur = store.getSnapshot()
          return cur === prev ? prev : cur
        })
        return off
      }, [])
      return snap
    }

  function listDealsSessionsFromHook(useSessions: UseSessionsHook | undefined): FusionSessionSummaryLike[] {
    const { ids, byId } = readAllSessions(useSessions)
    return ids
      .map((id) => byId[id])
      .filter((item): item is FusionSessionSummaryLike => Boolean(item) && item.projectionValues?.agentPreset === 'deals')
  }

  function listDealsSessionsWithMeta(useSessions: UseSessionsHook | undefined, useWorkspaces: UseWorkspacesHook | undefined): { dealsSessions: FusionSessionSummaryLike[]; archivedIds: string[] } {
    const dealsSessions = listDealsSessionsFromHook(useSessions)
    const rawArchived = typeof useWorkspaces === 'function'
      ? useWorkspaces((w) => w?.archivedSessionIds)
      : undefined
    const archivedIds = Array.isArray(rawArchived) ? rawArchived.map(String) : []
    return { dealsSessions, archivedIds }
  }

  async function openFreshDealsSession(ctx: FusionContextLike, binding: FusionSnapshotLike['workspaceBinding'], prompt?: string) {
    const uiWorkspace = (ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace) as FusionContextLike['uiWorkspace']
    const workspaces = (ctx?.get?.('workspaces') ?? ctx?.workspaces) as FusionContextLike['workspaces']
    const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as FusionContextLike['sessions']
    if (typeof sessions?.create === 'function' && binding?.expectedWorkspaceDir) {
      const items = workspaces?.list?.getSnapshot?.()?.items ?? []
      const normExpected = String(binding.expectedWorkspaceDir).replace(/\/+$/, '')
      let matched: { readonly path?: string; readonly workspaceId?: string; readonly id?: string } | null | undefined = items.find((ws) => String(ws?.path ?? '').replace(/\/+$/, '') === normExpected)
      if (!matched && binding?.sharedViaEnv && binding?.autoCreateAllowed !== false && typeof workspaces?.create === 'function') {
        try {
          matched = await workspaces.create({ path: binding.expectedWorkspaceDir })
        } catch {
          matched = undefined
        }
      }
      const workspaceId = matched?.workspaceId ?? matched?.id
      if (workspaceId) {
        try {
          const createdId = await sessions.create({ workspaceId, agentPreset: 'deals' })
          if (createdId) {
            if (typeof prompt === 'string' && prompt.trim() !== '') {
              store.setPendingSeedPrompt(String(createdId), prompt)
            }
            if (typeof uiWorkspace?.openSession === 'function') {
              uiWorkspace.openSession(createdId)
              return { ok: true as const, sessionId: String(createdId) }
            }
          }
        } catch {
          // Fall back gracefully to launchDealsSession below (and park prompt if kept).
        }
      }
    }
    if (uiWorkspace && binding && typeof binding.dataDir === 'string' && typeof binding.expectedWorkspaceDir === 'string') {
      const normalizedBinding = {
        dataDir: binding.dataDir,
        expectedWorkspaceDir: binding.expectedWorkspaceDir,
        sharedViaEnv: binding.sharedViaEnv === true,
        ...(typeof binding.autoCreateAllowed === 'boolean' ? { autoCreateAllowed: binding.autoCreateAllowed } : {}),
      }
      const res = await launchDealsSession({ workspaces, uiWorkspace, binding: normalizedBinding, prompt, whenDraftExists: 'keep' })
      if (!res.ok && typeof prompt === 'string' && prompt.trim() !== '') {
        store.parkDraft({ text: prompt })
      }
      return res
    }
    if (typeof prompt === 'string' && prompt.trim() !== '') {
      store.parkDraft({ text: prompt })
    }
    return { ok: false as const, code: 'UI_WORKSPACE_UNAVAILABLE', message: 'Unavailable' }
  }

  function openExistingSession(ctx: FusionContextLike, sessionId: string) {
    const uiWorkspace = (ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace) as FusionContextLike['uiWorkspace']
    if (typeof uiWorkspace?.openSession === 'function') {
      uiWorkspace.openSession(sessionId)
      return true
    }
    return false
  }

  function registerSessionActionHoc(ctx: FusionContextLike, t: TranslatorFn) {
    return ctx.slots?.inject?.('sidebar.session.action', () => ctx.slots?.register?.({
      name: 'sidebar.session.action',
      id: 'deals-new-session',
    }, function DealsNewSessionAction(props: FusionSlotProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const [menuOpen, setMenuOpen] = useState(false)
      const triggerRef = React.useRef ? React.useRef(null as HTMLElement | null) : { current: null }

      if (fusion.shellMode !== 'standalone') return props?.children ?? null
      const wide = props?.wide !== false
      const binding = fusion.snapshot?.workspaceBinding ?? (fusion.snapshotError && typeof fusion.snapshotError === 'object' ? fusion.snapshotError.workspaceBinding : undefined)
      const launchBinding = binding && typeof binding.dataDir === 'string' && typeof binding.expectedWorkspaceDir === 'string'
        ? {
          dataDir: binding.dataDir,
          expectedWorkspaceDir: binding.expectedWorkspaceDir,
          ...(typeof binding.sharedViaEnv === 'boolean' ? { sharedViaEnv: binding.sharedViaEnv } : { sharedViaEnv: false }),
          ...(typeof binding.autoCreateAllowed === 'boolean' ? { autoCreateAllowed: binding.autoCreateAllowed } : {}),
        }
        : null
      const hasDraftDot = fusion.drafts.length > 0
      const groups = buildQuickLaunchGroups(fusion.snapshot, fusion.drafts, t)

      const handleClick = (event: ClientEventLike) => {
        const uiWorkspace = (ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace) as FusionContextLike['uiWorkspace']
        const workspaces = (ctx?.get?.('workspaces') ?? ctx?.workspaces) as FusionContextLike['workspaces']
        if (!uiWorkspace || typeof uiWorkspace.startSession !== 'function') return
        event?.preventDefault?.()
        event?.stopPropagation?.()
        const startFallback = () => {
          const pickId = (snap: { readonly items?: readonly { readonly workspaceId?: string; readonly id?: string }[] } | undefined) => (Array.isArray(snap?.items) && snap.items.length > 0
            ? (snap.items[0]?.workspaceId ?? snap.items[0]?.id)
            : undefined)
          const listSnap = workspaces?.list?.getSnapshot?.()
          const immediateId = pickId(listSnap)
          if (immediateId !== undefined || typeof workspaces?.list?.subscribe !== 'function') {
            uiWorkspace.startSession?.(immediateId, { agentPreset: 'deals' })
            return
          }
          let settled = false
          let unsub: (() => void) | null = null
          const finish = (wsId: string | undefined) => {
            if (settled) return
            settled = true
            try { unsub?.() } catch { /* noop */ }
            uiWorkspace.startSession?.(wsId, { agentPreset: 'deals' })
          }
          const timer = setTimeout(() => finish(pickId(workspaces?.list?.getSnapshot?.())), 3000)
          unsub = workspaces.list.subscribe(() => {
            const id = pickId(workspaces?.list?.getSnapshot?.())
            if (id !== undefined) {
              clearTimeout(timer)
              finish(id)
            }
          })
          if (listSnap?.phase === 'ready' && typeof workspaces?.initializeDefault === 'function') {
            void Promise.resolve(workspaces.initializeDefault()).then((res) => {
              const id = resolveInitializedWorkspaceId(res) ?? pickId(workspaces?.list?.getSnapshot?.())
              if (id !== undefined) {
                clearTimeout(timer)
                finish(id)
              }
            }).catch(() => { /* fallback subscription handles workspace readiness */ })
          }
        }
        if (launchBinding) {
          void launchDealsSession({ workspaces, uiWorkspace, binding: launchBinding }).then((res) => {
            if (!res.ok) startFallback()
          })
        } else {
          startFallback()
        }
      }

      const toggleQuickLaunch = (ev: ClientEventLike) => {
        ev?.stopPropagation?.()
        setMenuOpen((v: boolean) => !v)
      }

      const runQuickItem = (item: { readonly draftId?: string; readonly prompt?: string }) => {
        setMenuOpen(false)
        if (item.draftId) store.removeDraft(item.draftId)
        void openFreshDealsSession(ctx, binding, item.prompt || undefined)
      }

      return h('div', { className: `dbt-session-split${wide ? '' : ' is-rail'}` },
        h('div', {
          className: 'dbt-new-session-guard',
          'data-deals-new-session-guard': 'standalone',
          'data-deals-new-session-label': t('fusionNewSessionAria'),
          onClickCapture: handleClick,
        }, props?.children ?? null),
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: `dbt-quick-launch-btn${wide ? '' : ' is-rail'}`,
          'data-testid': 'deals-quick-launch-trigger',
          'aria-expanded': menuOpen,
          'aria-haspopup': 'menu',
          'aria-label': t('quickLaunchAria'),
          title: t('quickLaunchAria'),
          onClick: toggleQuickLaunch,
        },
          h('span', { 'aria-hidden': true }, '⚡'),
          hasDraftDot ? h('span', { className: 'dbt-quick-launch-dot', 'data-testid': 'deals-quick-launch-dot', 'aria-hidden': true }) : null,
        ),
        h(PortalPopover, {
          id: 'session-fusion-popover',
          open: menuOpen,
          anchorRef: triggerRef,
          placement: 'right',
          width: 280,
          role: 'menu',
          className: 'dbt-quick-launch-popover',
          'data-testid': 'deals-quick-launch-popover',
          useDocumentPortal: props?.useDocumentPortal,
          onClose: () => setMenuOpen(false),
        },
          groups.map((grp) => h('div', { key: grp.id, className: 'dbt-ql-group' },
            h('div', { className: 'dbt-ql-title' }, grp.title),
            grp.items.map((item) => h('button', {
              key: item.id,
              type: 'button',
              role: 'menuitem',
              className: 'dbt-ql-item',
              onClick: () => runQuickItem(item),
            },
              h('span', { className: 'dbt-ql-item-label' }, item.label),
              item.detail ? h('span', { className: 'dbt-ql-item-detail' }, item.detail) : null,
            )),
          )),
        ),
      )
    }) ?? (() => {}))
  }

  function registerHeroBrandMark(ctx: FusionContextLike) {
    return createStandaloneSlotController(store, () => {
      let localDispose: (() => void) | null = null
      const injectDispose = ctx.slots?.inject?.('conversation.hero.brand.mark', () => {
        localDispose = ctx.slots?.register?.({
          name: 'conversation.hero.brand.mark',
          priority: -1,
        }, function DealsHeroBrandMark(props: FusionSlotProps) {
          return h(Icon, { name: 'book', size: props?.size ?? 34 })
        }) ?? null
        return () => {
          localDispose?.()
          localDispose = null
        }
      })
      return () => {
        localDispose?.()
        localDispose = null
        if (typeof injectDispose === 'function') injectDispose()
      }
    })
  }

  function registerInputPlaceholder(ctx: FusionContextLike, ns: string) {
    return ctx.slots?.inject?.('conversation.input.placeholder', () => ctx.slots?.register?.({
      name: 'conversation.input.placeholder',
      locale: ns,
      priority: -1,
      select: (owner: { readonly sessionId?: string } | null | undefined) => {
        const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as FusionContextLike['sessions']
        if (!sessions?.list?.getSnapshot) return null
        const byId = sessions.list.getSnapshot()?.byId as Readonly<Record<string, FusionSessionSummaryLike>> | undefined
        const preset = owner?.sessionId ? byId?.[owner.sessionId]?.projectionValues?.agentPreset : undefined
        return preset === 'deals' ? true : null
      },
    }, function DealsInputPlaceholder(props: FusionSlotProps) {
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      return translate('fusionPlaceholder')
    }) ?? (() => {}))
  }

  function registerInputDock(ctx: FusionContextLike, ns: string, panelId: string) {
    return ctx.slots?.inject?.('conversation.input.dock', () => ctx.slots?.register?.({
      name: 'conversation.input.dock',
      id: 'deals-intent-dock',
      locale: ns,
      order: 10,
    }, function DealsInputDock(props: FusionSlotProps) {
      // Unconditional top-level hooks (Rules of Hooks invariance across all state transitions)
      const fusion = useFusionState()
      const [manualAnchorId, setManualAnchorId] = useState('')
      const [dismissedAuto, setDismissedAuto] = useState(false)
      const [pasteUnparsed, setPasteUnparsed] = useState(false)
      const summary = readSummary(props?.useSessions, props?.sessionId)
      const sessionSnap = typeof props?.useSession === 'function'
        ? props.useSession((s) => s)
        : undefined
      const hookDraft = typeof props?.useInput === 'function'
        ? props.useInput((s) => s?.draft)
        : undefined

      const isDeals = summary?.projectionValues?.agentPreset === 'deals'
      const matter = isDeals ? (summary?.projectionValues?.dealsMatter ?? null) : null
      const isBlank = (props?.session?.blank ?? sessionSnap?.blank ?? summary?.blank) === true && !matter?.hasTurns
      const draftText = String(props?.input?.draft ?? hookDraft ?? '')
      const seedPrompt = props?.sessionId ? fusion?.pendingSeedPrompts?.[props.sessionId] : undefined

      useEffect(() => {
        setManualAnchorId('')
        setDismissedAuto(false)
      }, [props?.sessionId])

      useEffect(() => {
        if (draftText.trim() === '' && dismissedAuto) setDismissedAuto(false)
        if (pasteUnparsed) setPasteUnparsed(false)
      }, [draftText, dismissedAuto])

      useEffect(() => {
        if (!isDeals || !props?.sessionId || !seedPrompt) return
        if (typeof props?.inputActions?.setDraft !== 'function') return
        const text = store.consumePendingSeedPrompt(props.sessionId)
        if (!text) return
        const nextDraft = draftText.trim() !== '' && draftText.trim() !== text.trim()
          ? `${draftText.trimEnd()}\n\n${text}`
          : text
        props.inputActions.setDraft(nextDraft)
      }, [isDeals, props?.sessionId, seedPrompt])

      if (!isDeals) return null

      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const liveSnapshot = fusion.snapshot
      if (!isBlank) {
        if (!liveSnapshot || liveSnapshot.ok === false || !matter || !isSessionDrifted(matter, liveSnapshot)) return null
        const sameDay = Boolean(matter?.lastAsOf && liveSnapshot.asOf && matter.lastAsOf === liveSnapshot.asOf)
        const driftHeading = sameDay
          ? `${translate('fusionDriftSameDay')} (${liveSnapshot.asOf}): `
          : `${translate('fusionDriftTitle')} (${matter.lastAsOf || '—'} → ${liveSnapshot.asOf ?? '—'}): `
        const followPrompt = buildDriftFollowupPrompt(translate, {
          anchorLabel: String(matter.anchorLabel || matter.anchorId || ''),
          sameDay,
          lastAsOf: String(matter.lastAsOf || ''),
          liveAsOf: String(liveSnapshot.asOf ?? ''),
        })
        return h('div', { className: 'dbt-drift-banner', 'data-testid': 'deals-drift-banner' },
          h('span', null,
            h('strong', null, driftHeading),
            translate('fusionDriftDesc'),
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'deals-drift-continue-btn',
              onClick: () => props?.inputActions?.setDraft?.(followPrompt),
            }, translate('fusionDriftCompare')),
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              onClick: () => { void openFreshDealsSession(ctx, liveSnapshot.workspaceBinding, followPrompt) },
            }, translate('fusionDriftNew')),
          ),
        )
      }

      const snapshot = fusion.snapshot
      const isEmpty = !snapshot || snapshot.ok === false
      const anchorOptions = isEmpty ? [] : buildAnchorOptions(snapshot)
      const detected = isEmpty || dismissedAuto ? [] : detectPasteAnchors(draftText, snapshot)
      const effectiveAnchor = manualAnchorId
        ? anchorOptions.find((a) => a.id === manualAnchorId) ?? null
        : detected[0] ?? null
      const quotePreview = !isEmpty && effectiveAnchor?.type === 'quote'
        ? previewPastedQuote(draftText, snapshot, effectiveAnchor.id)
        : null

      const heroCards = buildHeroDecisionCards(snapshot, fusion.seamExtensions?.heroCardMetaByAnchor, translate)
      const inlinePrompt = fusion.seamExtensions?.heroInlinePrompt ?? null
      const isStandalone = fusion.shellMode === 'standalone'
      const figures = snapshot?.overview?.figures
      const dangerCount = typeof snapshot?.health?.flaggedDealCount === 'number'
        ? snapshot.health.flaggedDealCount
        : (Array.isArray(snapshot?.health?.attention) ? snapshot.health.attention.length : 0)
      const isEnLauncher = translate('archLocale') === 'en'
      const gapDisplay = figures?.gapCents === null || figures?.gapCents === undefined
        ? translate('confidence.missing')
        : (isEnLauncher ? formatMoney(figures.gapCents) : formatWanFromCents(figures.gapCents))
      const rejectQuotes = Array.isArray(snapshot?.quotes?.quotes)
        ? snapshot.quotes.quotes.filter((q) => q.verdict === '不能接').length
        : 0

      return h('div', { className: 'dbt-intent-launcher', 'data-testid': 'deals-intent-launcher' },
        isEmpty
          ? h('div', { className: 'dbt-pulse-strip', 'data-testid': 'deals-launcher-coldstart' },
            h('strong', null, translate('fusionColdStartTitle')),
            h('span', null, ' · ', translate('fusionColdStartDesc')),
          )
          : h('div', { className: 'dbt-pulse-strip', 'data-testid': 'deals-launcher-pulse' },
            h('span', null, snapshot.quarter ?? '', ' ', translate('fusionPulseGap'), ' ',
              h('strong', { className: `dbt-tabular${typeof figures?.gapCents === 'number' && figures.gapCents > 0 ? ' dbt-pulse-bad' : ''}` }, gapDisplay)),
            h('span', null, '·'),
            h('span', null, translate('fusionPulseDanger'), ' ',
              h('strong', { className: `dbt-tabular${dangerCount > 0 ? ' dbt-pulse-bad' : ''}` }, String(dangerCount))),
            h('span', null, '·'),
            h('span', null, translate('fusionPulseQuotes'), ' ',
              h('strong', { className: `dbt-tabular${rejectQuotes > 0 ? ' dbt-pulse-bad' : ''}` }, String(rejectQuotes))),
            h('span', null, '·'),
            h('button', {
              type: 'button',
              className: 'dbt-pulse-link',
              onClick: () => ctx?.layout?.selectPanel?.(panelId),
            }, translate('fusionPulseOpenHome'), ' →'),
          ),
        inlinePrompt
          ? h('div', { className: 'dbt-hero-inline-prompt', 'data-testid': 'deals-hero-inline-prompt' },
            h('span', null, inlinePrompt.text),
            h('div', { style: { display: 'flex', gap: 6 } },
              h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: inlinePrompt.onConfirm }, inlinePrompt.confirmLabel),
              h('button', { type: 'button', className: 'dbt-btn', onClick: inlinePrompt.onReject }, inlinePrompt.rejectLabel),
            ),
          )
          : null,
        effectiveAnchor
          ? h('div', { className: 'dbt-anchor-pill', 'data-testid': 'deals-detected-anchor' },
            h('strong', null, `${translate('fusionAnchorAuto')}:`),
            h('span', null, `${effectiveAnchor.label} (${effectiveAnchor.meta})`),
            h('button', {
              type: 'button',
              onClick: () => {
                if (manualAnchorId) setManualAnchorId('')
                else setDismissedAuto(true)
              },
            }, translate('fusionAnchorClear'), ' ×'),
          )
          : null,
        quotePreview
          ? h('div', { className: 'dbt-preflight-pill', 'data-testid': 'deals-preflight-preview' },
            h('strong', null, translate('fusionPreflightLabel')),
            h('span', null, `${quotePreview.baseMargin}(${quotePreview.baseVerdict}) → ${quotePreview.simAmountLabel}/${quotePreview.simWarrantyYears}${translate('fusionPreflightYears')}/${quotePreview.simFundingDays}${translate('fusionPreflightDays')}: `),
            h('strong', { className: quotePreview.simVerdict === '不能接' ? 'dbt-pulse-bad' : '' }, `${quotePreview.simMargin}(${quotePreview.simVerdict})`),
            quotePreview.stressLow
              ? h('span', null, ` · ${translate('fusionPreflightStress')} ${quotePreview.stressMargin}(${quotePreview.stressVerdict})`)
              : null,
            h('button', {
              type: 'button',
              className: 'dbt-pulse-link',
              'data-testid': 'deals-paste-to-sandbox-btn',
              onClick: () => {
                const terms = parsePastedQuoteTerms(draftText)
                if (!terms) {
                  setPasteUnparsed(true)
                  return
                }
                setPasteUnparsed(false)
                store.setSandboxPrefill({
                  quoteId: quotePreview.quoteId,
                  ...(terms.quoteWan ? { quoteWan: terms.quoteWan } : {}),
                  ...(terms.warrantyYears !== undefined ? { warrantyYears: String(terms.warrantyYears) } : {}),
                  ...(terms.fundingDays !== undefined ? { fundingDays: String(terms.fundingDays) } : {}),
                  ...(terms.advancePct ? { advancePct: terms.advancePct } : {}),
                })
                openRightbarTab(ctx, 'deals-sandbox')
              },
            }, translate('preflightOpenSandbox'), ' →'),
            pasteUnparsed ? h('span', { className: 'dbt-field-error', role: 'status' }, translate('pasteUnparsedHint')) : null,
          )
          : null,
        !isEmpty && !isStandalone && anchorOptions.length > 0
          ? h('div', { className: 'dbt-anchor-row' },
            h('select', {
              className: 'dbt-anchor-select',
              value: manualAnchorId,
              'aria-label': translate('fusionAnchorPickPlaceholder'),
              onChange: (e: ClientEventLike) => {
                setManualAnchorId(String(e?.target?.value ?? ''))
                setDismissedAuto(false)
              },
            },
              h('option', { value: '' }, translate('fusionAnchorPickPlaceholder')),
              anchorOptions.map((opt) => h('option', { key: opt.id, value: opt.id }, `${opt.shortLabel} · ${opt.id}`)),
            ),
            h('button', {
              type: 'button',
              className: 'dbt-anchor-action-btn',
              'data-testid': 'deals-weekly-quick-btn',
              onClick: () => props?.inputActions?.setDraft?.(buildWeeklyCheckinPrompt(translate)),
            }, translate('fusionWeeklyQuickBtn')),
            draftText.trim() !== ''
              ? h('button', {
                type: 'button',
                className: 'dbt-pulse-link',
                'data-testid': 'deals-park-draft-btn',
                onClick: () => {
                  store.parkDraft({
                    anchorId: effectiveAnchor?.id ?? '',
                    anchorLabel: effectiveAnchor?.shortLabel ?? '',
                    anchorType: effectiveAnchor?.type ?? 'none',
                    text: draftText,
                  })
                  props?.inputActions?.setDraft?.('')
                },
              }, translate('fusionDraftPark'))
              : null,
          )
          : null,
        fusion.drafts.length > 0
          ? h('div', { className: 'dbt-draft-tray', 'data-testid': 'deals-draft-tray' },
            h('strong', null, `${translate('fusionDraftTrayTitle')} (${fusion.drafts.length})`),
            fusion.drafts.map((d: DealsDraftNote) => h('span', { key: d.id, className: 'dbt-draft-chip' },
              h('span', null, `${d.anchorLabel ? `${d.anchorLabel}: ` : ''}${d.text.slice(0, 18)}${d.text.length > 18 ? '…' : ''}`),
              h('button', {
                type: 'button',
                onClick: () => {
                  props?.inputActions?.setDraft?.(d.text)
                  if (d.anchorId) setManualAnchorId(d.anchorId)
                  store.removeDraft(d.id)
                },
              }, translate('fusionDraftRecall')),
              h('button', {
                type: 'button',
                'aria-label': translate('fusionDraftDrop'),
                onClick: () => store.removeDraft(d.id),
              }, '×'),
            )),
          )
          : null,
        !isEmpty && heroCards.length > 0
          ? h('div', { className: 'dbt-starter-grid' },
            heroCards.map((card) => h('div', { key: card.id, className: 'dbt-starter-card dbt-hero-card', 'data-hero-card': card.kind },
              h('button', {
                type: 'button',
                className: 'dbt-hero-card-main',
                onClick: () => props?.inputActions?.setDraft?.(card.prompt),
              },
                h('span', { className: 'dbt-starter-head' },
                  h('span', { className: 'dbt-starter-eyebrow', 'data-severity': card.severity },
                    [card.badge, formatAnchorDisplayId(card.anchorId)].filter(Boolean).join(' · ')),
                  h('span', { className: 'dbt-starter-arrow', 'aria-hidden': true }, '↗'),
                ),
                h('span', { className: 'dbt-hero-metric dbt-tabular' }, card.metric),
                h('span', { className: 'dbt-starter-title' }, card.title),
                h('span', { className: 'dbt-starter-sub' }, card.meta?.conflictNote ?? card.subtitle),
              ),
              h('div', { className: 'dbt-hero-card-foot' },
                card.meta?.cacheTag ? h('span', { className: 'dbt-hero-cache-tag' }, card.meta.cacheTag) : h('span', null),
                h('div', { style: { display: 'flex', gap: 8 } },
                  card.meta?.reconnectAction
                    ? h('button', { type: 'button', className: 'dbt-pulse-link', onClick: card.meta.reconnectAction }, card.meta.reconnectLabel ?? translate('heroReconnect'))
                    : null,
                  h('button', {
                    type: 'button',
                    className: 'dbt-pulse-link',
                    'data-testid': `hero-open-${card.rightTabKind}`,
                    onClick: () => {
                      createRightbarNavigationHelper(ctx, store)({
                        sessionId: props?.sessionId,
                        anchorId: card.anchorId,
                        tabKind: card.rightTabKind,
                        quoteId: card.rightTabKind === 'deals-sandbox' ? card.anchorId : undefined,
                        subView: card.rightTabKind === 'deals-dossier' ? 'ledger' : undefined,
                      })
                    },
                  }, card.rightActionLabel),
                ),
              ),
            )),
          )
          : null,
        // Standalone mode consolidates the ambient trust anchor into Seam #1 (`sidebar.footer.action`),
        // avoiding duplicate inline footnotes; shared mode keeps the inline footnote.
        !isStandalone
          ? h('div', { className: 'dbt-composer-dock-note', 'data-testid': 'deals-composer-dock' },
            isEmpty
              ? translate('fusionComposerFootNoData')
              : `${translate('fusionComposerFoot')} ${snapshot.asOf ?? ''} · ${snapshot.demo ? translate('fusionComposerFootDemo') : translate('fusionComposerFootLive')}`)
          : null,
      )
    }) ?? (() => {}))
  }

  function registerComposerDock(ctx: FusionContextLike, ns: string) {
    return ctx.slots?.inject?.('conversation.composer.dock', () => ctx.slots?.register?.({
      name: 'conversation.composer.dock',
      id: 'deals-composer-dock',
      locale: ns,
      order: 10,
    }, function DealsComposerDock(props: FusionSlotProps) {
      // Unconditional top-level hooks for Rules of Hooks invariance
      const fusion = useFusionState()
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (fusion.shellMode === 'standalone') return null
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const snap = fusion.snapshot
      if (!snap || snap.ok === false) {
        return h('div', { className: 'dbt-composer-dock-note', 'data-testid': 'deals-composer-dock' },
          translate('fusionComposerFootNoData'))
      }
      const modeLabel = snap.demo ? translate('fusionComposerFootDemo') : translate('fusionComposerFootLive')
      return h('div', { className: 'dbt-composer-dock-note', 'data-testid': 'deals-composer-dock' },
        `${translate('fusionComposerFoot')} ${snap.asOf ?? ''} · ${modeLabel}`)
    }) ?? (() => {}))
  }

  function registerSessionHeaderAnchor(ctx: FusionContextLike, ns: string, panelId: string) {
    return ctx.slots?.inject?.('conversation.session.header.actions', () => ctx.slots?.register?.({
      name: 'conversation.session.header.actions',
      id: 'deals-anchor-capsule',
      locale: ns,
      order: 20,
    }, function DealsSessionHeaderAnchor(props: FusionSlotProps) {
      const fusion = useFusionState()
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const matter = summary?.projectionValues?.dealsMatter
      if (!matter || !matter.anchorId || matter.anchorType === 'none' || matter.anchorType === 'week') return null
      if (matter.evidenceRouteCompatible === false) return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const label = formatAnchorDisplayId(matter.anchorLabel || matter.anchorId)
      const isStandalone = fusion.shellMode === 'standalone'
      return h('button', {
        type: 'button',
        className: 'dbt-header-anchor-capsule',
        'data-testid': 'deals-header-anchor-capsule',
        onClick: () => {
          store.setFocusAnchor(matter.anchorId ?? null, props?.sessionId)
          if (isStandalone) {
            store.setRightbarSubView('ledger')
            openRightbarTab(ctx, 'deals-dossier')
          } else {
            ctx?.layout?.selectPanel?.(panelId)
          }
        },
      }, isStandalone ? label : `${label} ↗ ${translate('fusionHeaderBack')}`)
    }) ?? (() => {}))
  }

  function registerSessionPanelLedger(ctx: FusionContextLike, ns: string, panelId: string) {
    return ctx.slots?.inject?.('conversation.session.panel.section', () => ctx.slots?.register?.({
      name: 'conversation.session.panel.section',
      id: 'deals-ledger',
      order: 20,
      label: () => ctx.locale?.bind?.(ns)('fusionPanelTitle') ?? 'fusionPanelTitle',
      locale: ns,
    }, function DealsSessionPanelLedger(props: FusionSlotProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const allSessions = readAllSessions(props?.useSessions)
      const summary = props?.sessionId ? allSessions.byId[props.sessionId] : undefined
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const matter = summary?.projectionValues?.dealsMatter ?? null
      const snap = fusion.snapshot
      if (!snap || snap.ok === false) return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const drifted = isSessionDrifted(matter, snap)
      const anchorId = matter?.anchorId || ''

      const isEnPanel = translate('archLocale') === 'en'
      const fmtPanelAmt = (cents: unknown) => (cents === null || cents === undefined
        ? translate('confidence.missing')
        : (isEnPanel ? formatMoney(cents) : formatWanOrMissing(cents, translate('confidence.missing'))))
      const snapGap = snap.overview?.figures?.gapCents
      const snapFlagged = typeof snap.health?.flaggedDealCount === 'number' ? snap.health.flaggedDealCount : (snap.health?.attention ?? []).length
      let kvs: { label: string; value: string; tone?: 'danger' | 'warn' }[] = [
        { label: translate('fusionPulseGap'), value: fmtPanelAmt(snapGap), tone: typeof snapGap === 'number' && snapGap > 0 ? 'danger' : undefined },
        { label: translate('fusionPulseDanger'), value: String(snapFlagged), tone: snapFlagged > 0 ? 'warn' : undefined },
        { label: translate('fusionPulseQuotes'), value: String((snap.quotes?.quotes ?? []).filter((q) => q.verdict === '不能接').length), tone: (snap.quotes?.quotes ?? []).some((q) => q.verdict === '不能接') ? 'danger' : undefined },
        { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
      ]
      if (anchorId) {
        const q = (snap.quotes?.quotes ?? []).find((item) => item.quoteId === anchorId)
        const o = (snap.health?.opportunities ?? []).find((item) => item.opportunityId === anchorId)
        if (q) {
          kvs = [
            { label: String(q.quoteId ?? ''), value: fmtPanelAmt(q.inputs?.quoteAmountCents) },
            { label: translate('quoteTrueMargin'), value: typeof q.trueMarginBps === 'number' ? formatBpsBig(BigInt(q.trueMarginBps)) : '—', tone: q.verdict === '不能接' ? 'danger' : undefined },
            { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
            { label: translate('fusionPanelVerdict'), value: String(q.verdict ?? '—'), tone: q.verdict === '不能接' ? 'danger' : (q.verdict === '有条件接' ? 'warn' : undefined) },
          ]
        } else if (o) {
          kvs = [
            { label: String(o.opportunityId ?? ''), value: fmtPanelAmt(o.amountCents) },
            { label: translate('fusionPanelHealth'), value: String(o.health?.label ?? '—'), tone: o.health?.label === '危险' ? 'danger' : (o.health?.label === '观察' ? 'warn' : undefined) },
            { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
            { label: translate('fusionPanelStage'), value: String(o.stage ?? '—') },
          ]
        }
      }
      const siblings = anchorId
        ? allSessions.ids
          .map((id) => allSessions.byId[id])
          .filter((s) => s && s.id !== props?.sessionId && s.projectionValues?.agentPreset === 'deals' && sessionMatchesMatterAnchor(s.projectionValues?.dealsMatter?.anchorId, anchorId, snap))
        : []

      const openFullDossier = () => {
        createRightbarNavigationHelper(ctx, store)({
          sessionId: props?.sessionId,
          anchorId: anchorId || undefined,
          tabKind: 'deals-dossier',
          subView: 'ledger',
          dismissOverlay: props?.presentation === 'overlay' ? props?.dismissOverlay : undefined,
        })
      }

      const isStandalone = fusion.shellMode === 'standalone'

      return h('div', { className: 'dbt-panel-matter-card', 'data-testid': 'deals-session-panel-ledger' },
        matter?.anchorLabel ? h('strong', null, formatAnchorDisplayId(matter.anchorLabel)) : null,
        !isStandalone
          ? h('div', { className: 'dbt-panel-kv-grid' },
            kvs.map((kv, i) => h('div', { key: `kv-${i}`, className: 'dbt-panel-kv-cell' },
              h('div', { className: 'dbt-tv-meta' }, kv.label),
              h('strong', { className: kv.tone === 'danger' ? 'dbt-danger-text dbt-tabular' : (kv.tone === 'warn' ? 'dbt-warn-text dbt-tabular' : 'dbt-tabular') }, kv.value),
            )),
          )
          : null,
        drifted ? h('div', { className: 'dbt-sb-drift-chip' }, translate('fusionPanelDrift')) : null,
        h('div', { style: { display: 'grid', gap: 6 } },
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-btn-primary',
            onClick: openFullDossier,
          }, translate('fusionPanelOpenDossier')),
          !isStandalone && anchorId ? h('button', {
            type: 'button',
            className: 'dbt-btn',
            onClick: () => {
              store.setFocusAnchor(anchorId, props?.sessionId)
              ctx?.layout?.selectPanel?.(panelId)
              if (props?.presentation === 'overlay' && typeof props?.dismissOverlay === 'function') {
                props.dismissOverlay()
              }
            },
          }, translate('fusionPanelBackHome'), ' ↗') : null,
        ),
        anchorId ? h('div', { className: 'dbt-tv-meta' }, `${translate('fusionPanelSiblings')} (${siblings.length})`) : null,
        anchorId
          ? (siblings.length === 0
            ? h('div', { className: 'dbt-tv-meta' }, translate('fusionPanelNone'))
            : siblings.slice(0, 5).map((sib: FusionSessionSummaryLike) => h('button', {
              key: sib.id,
              type: 'button',
              className: 'dbt-btn',
              style: { justifyContent: 'flex-start' },
              onClick: () => openExistingSession(ctx, String(sib.id ?? '')),
            }, sib.displayTitle || sib.title || sib.id)))
          : h('div', { className: 'dbt-tv-meta' }, translate('fusionPanelUnanchoredHint')),
      )
    }) ?? (() => {}))
  }

  function SmartRouterModal({ t, onLaunchPrompt, onOpenSession }: {
    readonly t: TranslatorFn
    readonly onLaunchPrompt?: (prompt: string, meta?: { readonly forceNew?: boolean; readonly autoParkedDraftId?: string }) => unknown
    readonly onOpenSession?: (sessionId: string) => void
  }) {
    const fusion = useFusionState()
    const rp = fusion.routerPrompt
    const modalRef = useRef(null as DialogContainerLike | null)
    const primaryBtnRef = useRef(null as DialogFocusableLike | null)
    const isOpen = Boolean(rp)

    useEffect(() => {
      if (!isOpen || typeof document === 'undefined') return undefined
      const restoreFocusTarget = (document.activeElement as DialogFocusableLike | null) ?? null
      const entry = {
        id: 'smart-router-modal',
        getContainer: () => modalRef.current,
        getInitialFocus: () => primaryBtnRef.current,
        onEscape: () => store.setRouterPrompt(null),
        restoreFocusTarget,
      }
      const handle = registerStackedDialog(entry)
      focusInitialInsideDialog(entry)
      const onKey = (event: KeyboardEvent) => {
        handleStackedDialogKeyDown('smart-router-modal', event)
      }
      document.addEventListener('keydown', onKey, true)
      return () => {
        document.removeEventListener('keydown', onKey, true)
        handle.unregister()
      }
    }, [isOpen])

    if (!rp) return null
    return h('div', {
      className: 'dbt-router-backdrop',
      'data-testid': 'deals-smart-router-modal',
      onClick: (e: ClientEventLike) => { if (e?.target === e?.currentTarget) store.setRouterPrompt(null) },
    },
      h('div', {
        ref: modalRef,
        className: 'dbt-router-card',
        role: 'dialog',
        'aria-modal': true,
        tabIndex: -1,
      },
        h('strong', null, `${t('fusionRouterTitle')}: ${rp.anchorLabel}`),
        h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('fusionRouterDesc')),
        rp.autoParkedDraftId
          ? h('div', { className: 'dbt-anchor-pill', 'data-testid': 'deals-router-parked' }, t('fusionRouterParked'))
          : null,
        rp.existingSessions && rp.existingSessions.length > 1
          ? h('div', { className: 'dbt-router-session-list', 'data-testid': 'deals-router-session-list' },
            h('span', { className: 'dbt-tv-meta' }, t('routerChooseSession')),
            rp.existingSessions.map((sess, idx) => h('button', {
              key: sess.id,
              ref: idx === 0 ? primaryBtnRef : undefined,
              type: 'button',
              className: `dbt-router-opt${idx === 0 ? ' primary' : ''}`,
              onClick: () => {
                const carryPrompt = rp.prompt
                const autoParkedDraftId = rp.autoParkedDraftId
                store.setRouterPrompt(null)
                if (carryPrompt.trim()) {
                  store.setPendingSeedPrompt(sess.id, carryPrompt, autoParkedDraftId)
                }
                try {
                  onOpenSession?.(sess.id)
                } catch {
                  // Keep autoParkedDraftId parked so a failed session switch cannot lose the user's draft.
                  if (carryPrompt.trim()) store.cancelPendingSeedPrompt?.(sess.id)
                }
              },
            },
              h('strong', null, sess.title),
              h('span', { className: 'dbt-tv-meta' }, [
                sess.asOf ? `${t('fusionDigestAsOf')} ${sess.asOf}` : '',
                sess.verdict,
              ].filter(Boolean).join(' · ')),
            )),
          )
          : h('button', {
            ref: primaryBtnRef,
            type: 'button',
            className: 'dbt-router-opt primary',
            onClick: () => {
              const targetId = rp.existingSessionId
              const carryPrompt = rp.prompt
              const autoParkedDraftId = rp.autoParkedDraftId
              store.setRouterPrompt(null)
              if (carryPrompt.trim()) {
                store.setPendingSeedPrompt(targetId, carryPrompt, autoParkedDraftId)
              }
              try {
                onOpenSession?.(targetId)
              } catch {
                // Keep autoParkedDraftId parked so a failed session switch cannot lose the user's draft.
                if (carryPrompt.trim()) store.cancelPendingSeedPrompt?.(targetId)
              }
            },
          },
            h('strong', null, t('fusionRouterContinue')),
            h('span', { className: 'dbt-tv-meta' }, [
              rp.existingTitle,
              rp.existingAsOf ? `${t('fusionDigestAsOf')} ${rp.existingAsOf}` : '',
              rp.existingVerdict,
            ].filter(Boolean).join(' · ')),
          ),
        h('button', {
          type: 'button',
          className: 'dbt-router-opt',
          onClick: () => {
            const prompt = rp.prompt
            const autoParkedDraftId = rp.autoParkedDraftId
            store.setRouterPrompt(null)
            void onLaunchPrompt?.(prompt, { forceNew: true, autoParkedDraftId })
          },
        },
          h('strong', null, t('fusionRouterNew')),
          h('span', { className: 'dbt-tv-meta' }, t('fusionRouterNewDesc')),
        ),
        h('button', {
          type: 'button',
          className: 'dbt-btn',
          style: { justifySelf: 'end' },
          onClick: () => store.setRouterPrompt(null),
        }, t('fusionRouterCancel')),
      ),
    )
  }

  function HomeActivityBar({ t, data, sessions, archivedIds = [], onOpenSession }: {
    readonly t: TranslatorFn
    readonly data?: FusionSnapshotLike | null
    readonly sessions?: readonly FusionSessionSummaryLike[]
    readonly archivedIds?: readonly string[]
    readonly onOpenSession?: (sessionId: string) => void
  }) {
    if (!data?.ok || !Array.isArray(sessions) || sessions.length === 0) return null
    const archivedSet = new Set<string>(Array.isArray(archivedIds) ? archivedIds.map(String) : [])
    const activeDeals = sessions.filter(isActiveDealsSession)
    if (activeDeals.length === 0) return null
    const summary = summarizeSessionActivity(
      activeDeals.map((s) => ({
        id: s.id,
        archived: archivedSet.has(s.id),
        running: s.running,
        pendingAsk: Boolean(s.projectionValues?.dealsMatter?.pendingAsk),
        matter: s.projectionValues?.dealsMatter,
      })),
      { asOf: data.asOf, ledgerSignature: data.ledgerSignature },
    )
    if (summary.activeCount === 0) return null
    const firstPending = activeDeals.find((s) => !archivedSet.has(s.id) && s.projectionValues?.dealsMatter?.pendingAsk)
    return h('div', { className: 'dbt-activity-bar', 'data-testid': 'deals-home-activity-bar' },
      h('span', null,
        h('strong', null, String(summary.activeCount)), ` ${t('fusionActivityActive')}`,
        summary.pendingCount > 0 ? [' · ', h('strong', { key: 'p' }, String(summary.pendingCount)), ` ${t('fusionActivityPending')}`] : null,
        summary.driftedCount > 0 ? [' · ', h('strong', { key: 'd' }, String(summary.driftedCount)), ` ${t('fusionActivityDrifted')}`] : null,
      ),
      firstPending
        ? h('button', {
          type: 'button',
          className: 'dbt-pulse-link',
          onClick: () => onOpenSession?.(firstPending.id),
        }, `${t('fusionActivityJumpPending')} →`)
        : null,
    )
  }

  function MatterReverseBadges({ t, anchorId, anchorLabel, data, sessions = [], archivedIds = [], onOpenSession }: {
    readonly t: TranslatorFn
    readonly anchorId?: string
    readonly anchorLabel?: string
    readonly data?: FusionSnapshotLike | null
    readonly sessions?: readonly FusionSessionSummaryLike[]
    readonly archivedIds?: readonly string[]
    readonly onOpenSession?: (sessionId: string) => void
  }) {
    if (!anchorId || !Array.isArray(sessions) || sessions.length === 0) return null
    const archivedSet = new Set<string>(Array.isArray(archivedIds) ? archivedIds.map(String) : [])
    const matched = sessions
      .filter((s) => !archivedSet.has(s.id) && sessionMatchesMatterAnchor(s.projectionValues?.dealsMatter?.anchorId, anchorId, data))
      .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
    if (matched.length === 0) return null
    const anyDrifted = matched.some((s) => isSessionDrifted(s.projectionValues?.dealsMatter, data))
    const anyPending = matched.some((s) => Boolean(s.projectionValues?.dealsMatter?.pendingAsk))
    const latest = matched[0]
    return h('button', {
      type: 'button',
      className: 'dbt-matter-badge',
      'data-testid': `deals-matter-badge-${anchorId}`,
      onClick: () => {
        if (matched.length === 1) {
          onOpenSession?.(latest.id)
        } else {
          store.setRouterPrompt({
            anchorId,
            anchorLabel: anchorLabel || anchorId,
            prompt: '',
            existingSessionId: latest.id,
            existingTitle: latest.displayTitle || latest.title || latest.id,
            existingUpdatedAt: latest.updatedAt,
            existingAsOf: latest.projectionValues?.dealsMatter?.lastAsOf || '',
            existingVerdict: latest.projectionValues?.dealsMatter?.lastVerdict || '',
            existingSessions: matched.map((s) => ({
              id: s.id,
              title: s.displayTitle || s.title || s.id,
              updatedAt: s.updatedAt,
              asOf: s.projectionValues?.dealsMatter?.lastAsOf || '',
              verdict: s.projectionValues?.dealsMatter?.lastVerdict || '',
            })),
          })
        }
      },
    },
      `${matched.length} ${t('fusionBadgeLinked')}`,
      anyDrifted ? ` · ${t('fusionBadgeDrifted')}` : '',
      anyPending ? ` · ${t('fusionBadgePending')}` : '',
    )
  }

  function HomeQuickAskBar({ t, data, onLaunchPrompt, draft, error, onDraftChange, onDraftSubmit }: {
    readonly t: TranslatorFn
    readonly data?: FusionSnapshotLike | null
    readonly onLaunchPrompt?: (prompt: string, meta?: { readonly anchorId?: string; readonly anchorLabel?: string; readonly autoParkedText?: string }) => unknown
    readonly draft?: string
    readonly error?: string | null
    readonly onDraftChange?: (next: string) => void
    readonly onDraftSubmit?: (fn: (trimmed: string) => unknown) => unknown
  }) {
    const [localText, setLocalText] = useState('')
    const isControlled = typeof onDraftChange === 'function'
    const text = isControlled ? String(draft ?? '') : localText
    const setText = (next: string) => {
      if (isControlled) onDraftChange(next)
      else setLocalText(next)
    }
    const lifecycle = useAskDraftLifecycle({ useRef, useEffect }, 'home', text, setText)
    if (!data?.ok) return null
    const submit = () => {
      if (typeof onLaunchPrompt !== 'function' || !text.trim()) return
      const submitDraft = typeof onDraftSubmit === 'function' ? onDraftSubmit : lifecycle.submit
      void submitDraft((trimmed: string) => {
        const anchor = detectPasteAnchors(trimmed, data)[0]
        return onLaunchPrompt(trimmed, anchor ? { anchorId: anchor.id, anchorLabel: anchor.label, autoParkedText: trimmed } : undefined)
      })
    }
    const displayErr = error || lifecycle.error
    return h('div', { className: 'dbt-quick-ask-wrap' },
      h('div', { className: 'dbt-quick-ask-bar', 'data-testid': 'deals-home-quick-ask' },
        h('input', {
          type: 'text',
          value: text,
          'aria-label': t('quickAskAria'),
          placeholder: t('fusionQuickAskPlaceholder'),
          onChange: (e: ClientEventLike) => lifecycle.edit(String(e?.target?.value ?? '')),
          onKeyDown: (e: ClientEventLike) => { if (isImeEnter(e)) { e.preventDefault?.(); submit() } },
        }),
        h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', disabled: !text.trim(), onClick: submit }, t('fusionQuickAskBtn')),
      ),
      displayErr ? h('div', { className: 'dbt-field-error', role: 'alert', 'data-testid': 'deals-home-quick-ask-error' }, displayErr) : null,
    )
  }

  function registerPanellistTrailing(ctx: FusionContextLike, ns: string, panelId: string) {
    return ctx.slots?.inject?.('sidebar.panellist.trailing', () => ctx.slots?.register?.({
      name: 'sidebar.panellist.trailing',
      id: panelId,
      order: 10,
      locale: ns,
    }, function DealsPanellistTrailing(props: FusionSlotProps) {
      const fusion = useFusionState()
      const { dealsSessions, archivedIds } = listDealsSessionsWithMeta(props?.useSessions, props?.useWorkspaces)
      const activeDeals = dealsSessions.filter(isActiveDealsSession)
      if (activeDeals.length === 0) return null
      const archivedSet = new Set<string>(archivedIds)
      const summary = summarizeSessionActivity(
        activeDeals.map((s) => ({
          id: String(s.id ?? ''),
          archived: archivedSet.has(String(s.id ?? '')),
          running: Boolean(s.running),
          pendingAsk: Boolean(s.projectionValues?.dealsMatter?.pendingAsk),
          matter: s.projectionValues?.dealsMatter,
        })),
        fusion.snapshot && fusion.snapshot.ok !== false
          ? { asOf: fusion.snapshot.asOf, ledgerSignature: fusion.snapshot.ledgerSignature }
          : null,
      )
      if (summary.urgentCount === 0) return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      if (props?.wide === false) {
        return h('span', { className: 'dbt-sb-panellist-dot', 'data-testid': 'deals-panellist-dot' },
          h('span', { className: 'dbt-sr-only' }, `${summary.urgentCount} ${translate('fusionPanellistUrgentSr')}`),
        )
      }
      return h('span', { className: 'dbt-sb-panellist-badge', 'data-testid': 'deals-panellist-badge' },
        h('span', { 'aria-hidden': true }, String(summary.urgentCount)),
        h('span', { className: 'dbt-sr-only' }, ` ${summary.urgentCount} ${translate('fusionPanellistUrgentSr')}`),
      )
    }) ?? (() => {}))
  }

  function registerSessionRowLeading(ctx: FusionContextLike, ns: string) {
    return ctx.slots?.inject?.('sidebar.session.row.leading', () => ctx.slots?.register?.({
      name: 'sidebar.session.row.leading',
      id: 'deals-matter-glyph',
      order: 10,
      locale: ns,
    }, function DealsSessionRowLeading(props: FusionSlotProps) {
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const matter = summary?.projectionValues?.dealsMatter ?? null
      const kind = matter?.matterKind || 'general'
      const glyphKey = kind === 'quote'
        ? 'fusionGlyphQuote'
        : kind === 'deal'
          ? 'fusionGlyphDeal'
          : kind === 'overview'
            ? 'fusionGlyphOverview'
            : kind === 'rhythm'
              ? 'fusionGlyphRhythm'
              : 'fusionGlyphGeneral'
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      return h('span', {
        className: 'dbt-sb-matter-glyph',
        'data-kind': kind,
        'data-testid': 'deals-row-glyph',
        'aria-hidden': true,
      }, translate(glyphKey))
    }) ?? (() => {}))
  }

  function registerSessionRowTrailing(ctx: FusionContextLike, ns: string) {
    return ctx.slots?.inject?.('sidebar.session.row.trailing', () => ctx.slots?.register?.({
      name: 'sidebar.session.row.trailing',
      id: 'deals-matter-drift',
      order: 10,
      locale: ns,
    }, function DealsSessionRowTrailing(props: FusionSlotProps) {
      const fusion = useFusionState()
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const snap = fusion.snapshot
      if (!snap || snap.ok === false) return null
      const matter = summary?.projectionValues?.dealsMatter ?? null
      if (!isSessionDrifted(matter, snap)) return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      return h('span', { className: 'dbt-sb-drift-chip', 'data-testid': 'deals-row-drift' },
        translate('fusionBadgeDrifted'),
      )
    }) ?? (() => {}))
  }

  function registerSessionRowHover(ctx: FusionContextLike, ns: string) {
    return ctx.slots?.inject?.('sidebar.session.row.hover', () => ctx.slots?.register?.({
      name: 'sidebar.session.row.hover',
      id: 'deals-matter-digest',
      order: 10,
      locale: ns,
    }, function DealsSessionRowHover(props: FusionSlotProps) {
      const fusion = useFusionState()
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const matter = summary?.projectionValues?.dealsMatter ?? null
      if (!matter || (!matter.anchorLabel && !matter.lastHeadline && !matter.lastVerdict && !matter.lastAsOf)) {
        return null
      }
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const snap = fusion.snapshot && fusion.snapshot.ok !== false ? fusion.snapshot : null
      const drifted = Boolean(snap && isSessionDrifted(matter, snap))
      const closed = Boolean(snap && matter.anchorId && isAnchorClosedInSnapshot(matter.anchorId, snap))
      return h('div', { className: 'dbt-sb-hover-digest', 'data-testid': 'deals-row-hover-digest' },
        matter.anchorLabel ? h('strong', null, matter.anchorLabel) : null,
        (matter.lastVerdict || matter.lastHeadline)
          ? h('span', null, [matter.lastVerdict, matter.lastHeadline].filter(Boolean).join(' · '))
          : null,
        matter.lastAsOf
          ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
            h('span', null, `${translate('fusionDigestAsOf')} ${matter.lastAsOf}`),
            drifted ? h('span', { className: 'dbt-sb-drift-chip' }, translate('fusionBadgeDrifted')) : null,
          )
          : null,
        closed ? h('span', { className: 'dbt-sb-drift-chip' }, translate('fusionDigestClosedHint')) : null,
      )
    }) ?? (() => {}))
  }

  return {
    useFusionState,
    listDealsSessionsFromHook,
    listDealsSessionsWithMeta,
    openExistingSession,
    openFreshDealsSession,
    registerSessionActionHoc,
    registerHeroBrandMark,
    registerInputPlaceholder,
    registerInputDock,
    registerComposerDock,
    registerSessionHeaderAnchor,
    registerSessionPanelLedger,
    registerPanellistTrailing,
    registerSessionRowLeading,
    registerSessionRowTrailing,
    registerSessionRowHover,
    SmartRouterModal,
    HomeActivityBar,
    HomeQuickAskBar,
    MatterReverseBadges,
  }
}
