/**
 * Standalone `conversation.view` Executive Decision Desk (`决策研判`):
 * Replaces developer execution `轨迹` (ui-trajectory) in standalone mode with
 * an executive-grade, evidence-backed decision canvas supporting 4 focus modes:
 * - overview: quarter KPI strip, priority alerts, gap coverage, overdue collections
 * - quote: full margin ruler, QuoteSandboxPanel, cost breakdown, history, inline evidence
 * - deal: health & stratified risks (confirmed / needs-verification / collapsed clean checks), inline evidence
 * - collection: contract due/received/outstanding/overdue progress, inline evidence, 1-click follow-up draft
 *
 * Strictly zero top-level React imports and zero Node built-ins.
 */
import { formatBpsBig, formatCentsBig, formatWanFromCents } from '../engine/quote-core.ts'
import { verdictToCode, type VerdictCode } from '../engine/i18n-codes.ts'
import type { ClientComponent, ClientEvidenceLike, ClientHostContextLike, ClientSidebarRightLike, ClientSnapshotLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import { createStoreHook } from './store-hook.ts'
import { evidenceCacheKey } from './session-store/index.ts'
import type { UiPrimitives } from './helpers.ts'
import type { DealCanvasMeta } from '../engine/deal-canvas-core.ts'
import type { DealCanvasEvidenceChip } from './deal-canvas-view.ts'
import type { SandboxProps } from './sandbox-view.ts'
import type { AuditStepRecord, NormalizedWorkflowAuditMeta } from '../engine/workflow-audit-core.ts'
import {
  buildHeroDecisionCards,
  buildQuoteDecisionBrief,
  collectionInstallmentKey,
  formatAnchorDisplayId,
  type CollectionInstallmentLike,
  type HeroCardMeta,
} from './cockpit-seams.ts'
import {
  buildCollectionFollowupPrompt,
  buildDealRiskHandoffPrompt,
  buildQuoteDeskPrompt,
} from './handoff-prompts.ts'
import { formatCollectionRatio, formatDateTime, formatEvidenceScopeLabel, formatMoney, formatPct, formatWanOrMissing, localizeEvidenceLocator, safeIntOrNull } from './helpers.ts'
import { collapseRightbar } from './dsh-bridge.ts'
import { createEvidenceLoader } from './evidence-load.ts'
import { handleStackedDialogKeyDown, registerStackedDialog, type DialogContainerLike } from './dialog-focus-trap.ts'

export { collectionInstallmentKey, type CollectionInstallmentLike }

export const SESSION_DESK_VIEW_ID = 'deals-session-desk'

const VERDICT_CODE_KEY: Readonly<Record<VerdictCode, string>> = Object.freeze({
  accept: 'verdict.accept',
  conditional: 'verdict.conditional',
  reject: 'verdict.reject',
  unverified: 'needsVerification',
})

/**
 * Resolve a collection anchor against the ORIGINAL `collections` array (BUG-443):
 * 1. Exact composite key match (`contractId#dueDate#idx`) first.
 * 2. Bare `contractId` fallback prioritizes overdue unpaid installments
 *    (highest `overdueDays`, then earliest `dueDate`), then non-overdue unpaid
 *    (`outstandingCents > 0`), and finally falls back to the first matching row.
 */
export function resolveCollectionInstallment<T extends CollectionInstallmentLike>(
  collections: readonly T[],
  anchorId: string,
): { readonly item: T; readonly index: number; readonly key: string } | null {
  if (!anchorId || !Array.isArray(collections) || collections.length === 0) return null

  for (let idx = 0; idx < collections.length; idx += 1) {
    const item = collections[idx]
    if (!item) continue
    const key = collectionInstallmentKey(item, idx)
    if (key === anchorId) return { item, index: idx, key }
  }

  const matches: Array<{ readonly item: T; readonly index: number; readonly key: string }> = []
  for (let idx = 0; idx < collections.length; idx += 1) {
    const item = collections[idx]
    if (item?.contractId === anchorId) {
      matches.push({ item, index: idx, key: collectionInstallmentKey(item, idx) })
    }
  }
  if (matches.length === 0) return null

  const overdueDaysVal = (entry: { readonly item: T }): number =>
    typeof entry.item.overdueDays === 'number' && Number.isFinite(entry.item.overdueDays) ? entry.item.overdueDays : -1

  const dueDateVal = (entry: { readonly item: T }): string =>
    typeof entry.item.dueDate === 'string' && entry.item.dueDate.length > 0 ? entry.item.dueDate : '9999-99-99'

  const isOverdueUnpaid = (entry: { readonly item: T }): boolean => {
    if (entry.item.overdue !== true) return false
    if (typeof entry.item.outstandingCents === 'number' && Number.isFinite(entry.item.outstandingCents)) {
      return entry.item.outstandingCents > 0
    }
    return true
  }

  const isUnpaid = (entry: { readonly item: T }): boolean =>
    typeof entry.item.outstandingCents === 'number' && Number.isFinite(entry.item.outstandingCents) && entry.item.outstandingCents > 0

  const overdueUnpaid = matches.filter(isOverdueUnpaid)
  if (overdueUnpaid.length > 0) {
    overdueUnpaid.sort((a, b) => {
      const daysDiff = overdueDaysVal(b) - overdueDaysVal(a)
      if (daysDiff !== 0) return daysDiff
      const dateDiff = dueDateVal(a).localeCompare(dueDateVal(b))
      if (dateDiff !== 0) return dateDiff
      return a.index - b.index
    })
    return overdueUnpaid[0]
  }

  const unpaid = matches.filter(isUnpaid)
  if (unpaid.length > 0) {
    unpaid.sort((a, b) => {
      const dateDiff = dueDateVal(a).localeCompare(dueDateVal(b))
      if (dateDiff !== 0) return dateDiff
      return a.index - b.index
    })
    return unpaid[0]
  }

  return matches[0]
}

/**
 * BUG-420: private focus kind used only to get past DSH's `openView` accepts
 * check when returning to the built-in Chat view (which declares no `accepts`).
 * Never reuse `tool-call`/`request` — those drive `inspectionTarget` ordering.
 */
export const CHAT_RETURN_FOCUS_KIND = 'deals-return-to-chat'

/**
 * DSH's `openView(view, focus)` returns early unless the target View Definition
 * declares `accepts` for `focus.kind`. The built-in Chat view declares none, so
 * `openView('chat')` is always a no-op. Add a namespaced focus kind to the Chat
 * definition (best effort) so the desk can actually switch back after drafting.
 */
export function ensureChatViewAcceptsReturn(uiConversation: unknown): boolean {
  try {
    const views = (uiConversation as { views?: { entries?: () => unknown } } | null)?.views
    const entries = typeof views?.entries === 'function' ? views.entries() : null
    if (!Array.isArray(entries)) return false
    const chat = entries.find((entry) => (entry as { target?: unknown } | null)?.target === 'chat') as
      | { accepts?: unknown }
      | null
    if (!chat) return false
    if (Array.isArray(chat.accepts) && chat.accepts.includes(CHAT_RETURN_FOCUS_KIND)) return true
    chat.accepts = [...(Array.isArray(chat.accepts) ? chat.accepts : []), CHAT_RETURN_FOCUS_KIND]
    return true
  } catch {
    return false
  }
}

/**
 * BUG-364: DSH's `inspectionTarget` is `views.entries().find(accepts includes kind)` (registration order),
 * and built-in `trajectory` registers at boot before our async view — so `props.inspect()` would open the
 * developer trajectory instead of the deals desk. Promote our definition to the front of that registry.
 * Best-effort: a DSH version without these fields keeps normal view registration.
 */
export function promoteSessionDeskInspectionTarget(views: unknown): void {
  try {
    const v = views as {
      entries?: () => unknown
      definitions?: Map<string, unknown>
      refresh?: () => void
    }
    const entries = typeof v?.entries === 'function' ? v.entries() : undefined
    if (Array.isArray(entries)) {
      const idx = entries.findIndex((e) => (e as { target?: unknown } | null)?.target === SESSION_DESK_VIEW_ID)
      if (idx > 0) entries.unshift(...entries.splice(idx, 1))
    }
    const defs = v?.definitions
    if (defs instanceof Map && defs.has(SESSION_DESK_VIEW_ID)) {
      const own = defs.get(SESSION_DESK_VIEW_ID)
      const reordered = new Map<string, unknown>([[SESSION_DESK_VIEW_ID, own]])
      for (const [key, def] of defs) if (key !== SESSION_DESK_VIEW_ID) reordered.set(key, def)
      v.definitions = reordered
      if (typeof v.refresh === 'function') v.refresh()
    }
  } catch {
    /* fall through: registration still works, inspect() falls back to DSH's own target */
  }
}

interface DeskEvidenceLike extends UnknownRecord {
  readonly evidenceId?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
}

interface DeskQuoteLike extends UnknownRecord {
  readonly quoteId?: string
  readonly customer?: string
  readonly project?: string
  readonly projectType?: string
  readonly verdict?: string
  readonly verdictCode?: string
  readonly verdictReason?: string
  readonly confidence?: string
  readonly trueMarginBps?: number
  readonly floorMarginBps?: number
  readonly floorPriceCents?: number
  readonly targetMarginBps?: number
  readonly targetPriceCents?: number
  readonly inputs?: { readonly quoteAmountCents?: number }
  readonly mustNegotiate?: readonly { readonly key?: string; readonly label?: string; readonly demand?: string }[]
  readonly historyDeviation?: { readonly available?: boolean; readonly projectType?: string; readonly sampleSize?: number }
  readonly evidence?: readonly DeskEvidenceLike[]
}

interface DeskRiskLike extends UnknownRecord {
  readonly id?: string
  readonly label?: string
  readonly state?: string
  readonly stateCode?: string
  readonly confidence?: string
  readonly detail?: string
  readonly reasoning?: string
  readonly evidence?: readonly DeskEvidenceLike[]
}

interface DeskDealLike extends UnknownRecord {
  readonly opportunityId?: string
  readonly customer?: string
  readonly name?: string
  readonly stage?: string
  readonly amountCents?: number
  readonly health?: { readonly label?: string }
  readonly risks?: readonly DeskRiskLike[]
}

interface DeskCollectionLike extends CollectionInstallmentLike, UnknownRecord {
  readonly customer?: string
  readonly dueCents?: number
  readonly receivedCents?: number
  readonly evidence?: readonly DeskEvidenceLike[]
}

interface DeskSnapshotLike extends UnknownRecord {
  readonly ok?: boolean
  readonly demo?: boolean
  readonly asOf?: string
  readonly quarter?: string
  readonly generatedAt?: string
  readonly effectiveRules?: UnknownRecord
  readonly quotes?: { readonly quotes?: readonly DeskQuoteLike[] }
  readonly health?: {
    readonly flaggedDealCount?: number
    readonly opportunities?: readonly DeskDealLike[]
    readonly attention?: readonly DeskDealLike[]
    readonly needsVerification?: readonly DeskDealLike[]
  }
  readonly overview?: {
    readonly figures?: {
      readonly gapCents?: number | null
      readonly targetCents?: number | null
      readonly signedCents?: number | null
      readonly highConfidenceCents?: number | null
    }
    readonly collections?: {
      readonly overdueCents?: number | null
      readonly items?: readonly DeskCollectionLike[]
    }
    readonly gapCoverage?: {
      readonly deals?: readonly { readonly opportunityId?: string; readonly name?: string; readonly stage?: string; readonly amountCents?: number }[]
    }
  }
}

interface DeskStoreLike {
  getSnapshot(): {
    readonly snapshot: ClientSnapshotLike | null
    readonly snapshotVersion: string
    readonly seamExtensions?: { readonly heroCardMetaByAnchor?: Readonly<Record<string, HeroCardMeta>> }
  }
  subscribe(listener: () => void): () => void
  focusAnchorForSession(sessionId: string): string | null | undefined
  setPendingSeedPrompt?(sessionId: string, text: string): void
  loadEvidence?(sessionId: string, opts: {
    readonly evidenceId: string
    readonly asOf?: string
    readonly quarter?: string
    readonly scope?: string
    readonly force?: boolean
    readonly signal?: AbortSignal
  }): Promise<unknown>
  getSnapshot(): {
    readonly snapshot: ClientSnapshotLike | null
    readonly snapshotVersion: string
    readonly seamExtensions?: { readonly heroCardMetaByAnchor?: Readonly<Record<string, HeroCardMeta>> }
    readonly sessions?: Readonly<Record<string, { readonly evidenceByKey: Readonly<Record<string, {
      readonly kind: string
      readonly snapshotVersion: string
      readonly data?: unknown
      readonly error?: string
      readonly errorCode?: string
    }>> }>>
  }
}

interface DeskViewProps extends UnknownRecord {
  readonly sessionId?: string
  readonly t?: TranslatorFn
  readonly useSessions?: <R>(selector: (s: UnknownRecord) => R) => R
  readonly viewRequest?: { readonly view?: string; readonly focus?: { readonly kind?: string; readonly callId?: string } }
  readonly completeViewRequest?: () => void
  readonly openView?: (view: string, focus?: UnknownRecord) => void
}

type DeskCanvasEntryLike = DealCanvasMeta

interface DeskEvidenceSelection {
  readonly item: ClientEvidenceLike
  readonly snapshot: ClientSnapshotLike | null
  readonly sessionId: string
  readonly sourceKey: string
  readonly source: unknown
}

export function createSessionDeskView(
  React: ReactLike,
  ui: UiPrimitives,
  store: DeskStoreLike,
  deps: {
    QuoteSandboxPanel: ClientComponent<SandboxProps>
    DealCanvasPanel?: ClientComponent<{
      t: TranslatorFn
      meta: DealCanvasMeta
      density?: 'full' | 'toolview' | 'sidebar'
      onOpenEvidence?: (ev: DealCanvasEvidenceChip) => void
      onSendToChat?: (prompt: string) => void
    }>
    OriginalContent: ClientComponent<{ t: TranslatorFn; result: UnknownRecord | null | undefined }>
    PANEL_ID: string
  },
) {
  const { h, Badge, ConfidenceBadge, HealthBadge, VerdictBadge, Icon } = ui
  const { useEffect, useState } = React
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))
  const useEvidenceLoad = createEvidenceLoader(React)

  const useFusionState = createStoreHook(React, store)

  function useStoreEvidenceLoad(sessionId: string | undefined, evidenceId: string | null | undefined, asOf: string | undefined, quarter: string | undefined, scope: string | undefined, version: unknown, owner: unknown) {
    const state = useFusionState()
    const [retryTick, setRetryTick] = useState(0)
    const snapshotVersion = state.snapshotVersion
    const entry = sessionId && evidenceId
      ? state.sessions?.[sessionId]?.evidenceByKey?.[evidenceCacheKey(snapshotVersion, evidenceId, scope)]
      : undefined
    const active = entry && entry.snapshotVersion === snapshotVersion ? entry : null
    useEffect(() => {
      if (!sessionId || !evidenceId || typeof store.loadEvidence !== 'function') return undefined
      const controller = new AbortController()
      void store.loadEvidence(sessionId, {
        evidenceId,
        ...(asOf ? { asOf } : {}),
        ...(quarter ? { quarter } : {}),
        ...(scope ? { scope } : {}),
        force: retryTick > 0,
        signal: controller.signal,
      })
      return () => controller.abort()
    }, [sessionId, evidenceId, asOf, quarter, scope, snapshotVersion, retryTick])
    const retry = () => setRetryTick((tick) => tick + 1)
    if (!evidenceId) return { kind: 'idle' as const, retry }
    if (active) return { ...active, retry }
    return { kind: 'loading' as const, retry }
  }

  function readSessionProjection<T>(props: DeskViewProps, ctx: ClientHostContextLike | null | undefined, key: string): T | null {
    const sid = props?.sessionId
    const extract = (s: unknown): T | null => {
      if (!s || typeof s !== 'object' || !sid) return null
      const byId = (s as { readonly byId?: Record<string, { readonly projectionValues?: Record<string, unknown> }> }).byId
      const val = byId?.[sid]?.projectionValues?.[key]
      return (val ?? null) as T | null
    }
    if (typeof props?.useSessions === 'function') {
      return props.useSessions(extract)
    }
    const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as { readonly list?: { readonly getSnapshot?: () => unknown } } | undefined
    if (typeof sessions?.list?.getSnapshot === 'function') {
      return extract(sessions.list.getSnapshot())
    }
    return null
  }

  function readMatter(props: DeskViewProps, ctx: ClientHostContextLike | null | undefined): { readonly anchorId?: string } | null {
    return readSessionProjection<{ readonly anchorId?: string }>(props, ctx, 'dealsMatter')
  }

  function readCanvas(props: DeskViewProps, ctx: ClientHostContextLike | null | undefined): { readonly entries?: readonly DeskCanvasEntryLike[] } | null {
    return readSessionProjection<{ readonly entries?: readonly DeskCanvasEntryLike[] }>(props, ctx, 'dealsCanvas')
  }

  function readAudit(props: DeskViewProps, ctx: ClientHostContextLike | null | undefined): { readonly entries?: readonly NormalizedWorkflowAuditMeta[] } | null {
    return readSessionProjection<{ readonly entries?: readonly NormalizedWorkflowAuditMeta[] }>(props, ctx, 'dealsAudit')
  }

  function sendDraftAndReturnToChat(ctx: ClientHostContextLike | null | undefined, props: DeskViewProps, text: string) {
    const sid = props?.sessionId
    const conv = (ctx?.get?.('conversation') ?? ctx?.conversation) as { readonly input?: { readonly for?: (actx: unknown) => { readonly setDraft?: (t: string) => void } | null } } | undefined
    const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as { readonly scope?: (id: string) => unknown } | undefined
    let drafted = false
    if (sid && typeof conv?.input?.for === 'function' && typeof sessions?.scope === 'function') {
      try {
        const actx = sessions.scope(sid)
        const inputFace = actx ? conv.input.for(actx) : null
        if (typeof inputFace?.setDraft === 'function') {
          inputFace.setDraft(text)
          drafted = true
        }
      } catch { /* fallback to pending seed below */ }
    }
    if (!drafted && sid && typeof store?.setPendingSeedPrompt === 'function') {
      store.setPendingSeedPrompt(sid, text)
    }
    if (typeof props?.openView === 'function') {
      try {
        const uiConv = ctx?.get?.('uiConversation') ?? ctx?.uiConversation
        if (ensureChatViewAcceptsReturn(uiConv)) {
          props.openView('chat', { kind: CHAT_RETURN_FOCUS_KIND })
          // Chat ignores viewRequest; clear the one-shot request right away.
          if (typeof props?.completeViewRequest === 'function') {
            try { props.completeViewRequest() } catch { /* noop */ }
          }
        } else {
          // Keep the legacy best-effort call when the host has no uiConversation.
          props.openView('chat')
        }
      } catch { /* noop */ }
    }
  }

  function resolveDeskTarget(snapshot: ClientSnapshotLike | null, anchorId: string): {
    mode: 'overview' | 'quote' | 'deal' | 'collection'
    quote: DeskQuoteLike | null
    deal: DeskDealLike | null
    collection: DeskCollectionLike | null
    collectionKey: string | null
  } {
    if (!snapshot || snapshot.ok === false || !anchorId || anchorId === 'overview') {
      return { mode: 'overview', quote: null, deal: null, collection: null, collectionKey: null }
    }
    const quotes: readonly DeskQuoteLike[] = Array.isArray(snapshot.quotes?.quotes) ? (snapshot.quotes.quotes as readonly DeskQuoteLike[]) : []
    const q = quotes.find((item) => item?.quoteId === anchorId) ?? null
    if (q) return { mode: 'quote', quote: q, deal: null, collection: null, collectionKey: null }

    const opps: readonly DeskDealLike[] = Array.isArray(snapshot.health?.opportunities)
      ? (snapshot.health.opportunities as readonly DeskDealLike[])
      : [...((snapshot.health?.attention ?? []) as readonly DeskDealLike[]), ...((snapshot.health?.needsVerification ?? []) as readonly DeskDealLike[])]
    const d = opps.find((item) => item?.opportunityId === anchorId) ?? null
    if (d) return { mode: 'deal', quote: null, deal: d, collection: null, collectionKey: null }

    const cols: readonly DeskCollectionLike[] = Array.isArray(snapshot.overview?.collections?.items) ? (snapshot.overview.collections.items as readonly DeskCollectionLike[]) : []
    const resolvedCol = resolveCollectionInstallment(cols, anchorId)
    if (resolvedCol) return { mode: 'collection', quote: null, deal: null, collection: resolvedCol.item, collectionKey: resolvedCol.key }

    return { mode: 'overview', quote: null, deal: null, collection: null, collectionKey: null }
  }

  function InlineEvidenceViewer({ t, item, asOf, quarter, scope, version, owner, sessionId, onClose }: {
    readonly t: TranslatorFn
    readonly item: ClientEvidenceLike | null
    readonly asOf?: string
    readonly quarter?: string
    readonly scope?: string
    readonly version?: unknown
    readonly owner?: string
    readonly sessionId?: string
    readonly onClose: () => void
  }) {
    const evidenceId = item?.evidenceId
    const useStore = typeof store.loadEvidence === 'function' && typeof sessionId === 'string' && sessionId !== ''
    // Call both hooks unconditionally to preserve React hook ordering until Issue 03 removes useEvidenceLoad.
    const storeState = useStoreEvidenceLoad(useStore ? sessionId : undefined, useStore ? evidenceId : undefined, asOf, quarter, scope, version, owner)
    const fallbackState = useEvidenceLoad(useStore ? undefined : evidenceId, asOf, quarter, scope, version, owner)
    const state = useStore ? storeState : fallbackState

    useEffect(() => {
      if (!item || typeof document === 'undefined') return undefined
      const handle = registerStackedDialog({
        id: 'desk-inline-evidence',
        getContainer: () => document.querySelector('[data-testid="desk-inline-evidence"]') as DialogContainerLike | null,
        onEscape: onClose,
      })
      const onKey = (ev: KeyboardEvent) => {
        handleStackedDialogKeyDown('desk-inline-evidence', ev)
      }
      document.addEventListener('keydown', onKey, true)
      if (typeof window !== 'undefined' && window.innerWidth <= 720) {
        const card = document.querySelector<HTMLElement>('[data-testid="desk-inline-evidence"]')
        if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest' })
      }
      return () => {
        document.removeEventListener('keydown', onKey, true)
        handle.unregister()
      }
    }, [item?.evidenceId])

    if (!item) return null
    return h('aside', { className: 'dbt-desk-evidence-card', 'data-testid': 'desk-inline-evidence' },
      h('div', { className: 'dbt-desk-card-head' },
        h('div', null,
          h('strong', null, t('evidence')),
          item.file ? h('span', { className: 'dbt-tv-meta', style: { marginLeft: 8 } }, `${item.file}${item.locator ? ` · ${localizeEvidenceLocator(item.locator, t)}` : ''}`) : null,
        ),
        h('button', { type: 'button', className: 'dbt-btn dbt-btn-ghost', onClick: onClose }, t('close')),
      ),
      item.excerpt ? h('p', { className: 'dbt-evidence-excerpt' }, item.excerpt) : null,
      state.kind === 'loading'
        ? h('p', { className: 'dbt-detail-note' }, t('originalLoading'))
        : state.kind === 'error'
          ? (item.verified && (state.errorCode === 'EVIDENCE_NOT_FOUND' || state.errorCode === 'HTTP_404')
            ? h('p', { className: 'dbt-detail-note' }, t('canvasAdHocEvidenceNote'))
            : h('div', null,
              h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`),
              h('button', { type: 'button', className: 'dbt-btn', style: { marginTop: 6 }, onClick: () => state.retry() }, t('retry')),
            ))
          : state.kind === 'ready'
            ? h(deps.OriginalContent, { t, result: state.data })
            : null,
    )
  }

  function makeSessionDeskComponent(ctx: ClientHostContextLike | null | undefined, fallbackT: TranslatorFn) {
    return function DealsSessionDeskView(props: DeskViewProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const matter = readMatter(props, ctx)
      const canvasProj = readCanvas(props, ctx)
      const canvasEntries: readonly DeskCanvasEntryLike[] = Array.isArray(canvasProj?.entries) ? canvasProj.entries : []
      const auditProj = readAudit(props, ctx)
      const auditEntries: readonly NormalizedWorkflowAuditMeta[] = Array.isArray(auditProj?.entries) ? auditProj.entries : []

      const focusCallId = props?.viewRequest?.view === SESSION_DESK_VIEW_ID
        && props?.viewRequest?.focus?.kind === 'tool-call'
        ? String(props.viewRequest.focus.callId ?? '')
        : ''
      const matchedFocusCanvas = focusCallId
        ? canvasEntries.find((e) => e?.callId === focusCallId) ?? null
        : null
      const matchedFocusAudit = focusCallId
        ? auditEntries.find((e) => e.callId === focusCallId) ?? null
        : null

      const t = typeof props?.t === 'function' ? props.t : fallbackT
      const isEn = t('archLocale') === 'en'
      const snapshot = fusion.snapshot
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
      const hasSnapshot = Boolean(snapshot && snapshot.ok !== false)
      const sessionFocusAnchorId = store.focusAnchorForSession(sessionId)
      const initialAnchor = matchedFocusAudit
        ? `audit:${matchedFocusAudit.callId}`
        : matchedFocusCanvas
          ? `canvas:${matchedFocusCanvas.callId}`
          : (!hasSnapshot && auditEntries[0]
            ? `audit:${auditEntries[0].callId}`
            : (!hasSnapshot && canvasEntries[0]
              ? `canvas:${canvasEntries[0].callId}`
              : (matter?.anchorId || sessionFocusAnchorId || (auditEntries[0] ? `audit:${auditEntries[0].callId}` : (canvasEntries[0] ? `canvas:${canvasEntries[0].callId}` : 'overview')))))
      const [selectedAnchorId, setSelectedAnchorId] = useState(initialAnchor)
      const [evidenceSelection, setActiveEvidence] = useState<DeskEvidenceSelection | null>(null)
      const [selectedAuditStepId, setSelectedAuditStepId] = useState(null as string | null)
      const focusLockedRef = useRef(Boolean(matchedFocusCanvas || matchedFocusAudit))
      const prevAnchorRef = useRef(matter?.anchorId || sessionFocusAnchorId || '')
      const manualAnchorRef = useRef(false)
      const prevSessionRef = useRef(sessionId)

      // V9 single-focus rule: entering Decision Desk (or switching sessions while in it)
      // auto-collapses an expanded rightbar using ONLY real DSH `isExpanded()` + `toggleExpanded()`.
      useEffect(() => {
        collapseRightbar(ctx)
      }, [sessionId])

      useEffect(() => {
        const nextAnchor = !hasSnapshot && auditEntries[0]
          ? `audit:${auditEntries[0].callId}`
          : (!hasSnapshot && canvasEntries[0]
            ? `canvas:${canvasEntries[0].callId}`
            : (matter?.anchorId || sessionFocusAnchorId || ''))
        if (prevSessionRef.current !== sessionId) {
          prevSessionRef.current = sessionId
          focusLockedRef.current = Boolean(matchedFocusCanvas || matchedFocusAudit)
          manualAnchorRef.current = false
          const switchedAnchor = nextAnchor || (hasSnapshot ? 'overview' : selectedAnchorId)
          prevAnchorRef.current = matter?.anchorId || sessionFocusAnchorId || ''
          if (switchedAnchor && switchedAnchor !== selectedAnchorId) {
            setSelectedAnchorId(switchedAnchor)
            setActiveEvidence(null)
            setSelectedAuditStepId(null)
          }
          return
        }
        if (focusCallId) {
          if (matchedFocusAudit) {
            focusLockedRef.current = true
            manualAnchorRef.current = false
            setSelectedAnchorId(`audit:${matchedFocusAudit.callId}`)
            setActiveEvidence(null)
            setSelectedAuditStepId(null)
          } else if (matchedFocusCanvas) {
            focusLockedRef.current = true
            manualAnchorRef.current = false
            setSelectedAnchorId(`canvas:${matchedFocusCanvas.callId}`)
            setActiveEvidence(null)
          } else {
            // BUG-384: the target projection has not arrived yet. Do not consume the
            // one-shot viewRequest (ack-before-target) — wait for the next render.
            return
          }
          prevAnchorRef.current = nextAnchor
          if (typeof props?.completeViewRequest === 'function') {
            try { props.completeViewRequest() } catch { /* noop */ }
          }
          return
        }
        // Keep the consumed viewRequest canvas/audit focused until the session anchor
        // actually changes (BUG-202); clearing viewRequest must not revert it.
        const sessionAnchor = matter?.anchorId || sessionFocusAnchorId || ''
        const anchorChanged = Boolean(sessionAnchor && sessionAnchor !== prevAnchorRef.current)
        prevAnchorRef.current = sessionAnchor
        if (focusLockedRef.current && !anchorChanged) return
        // BUG-383: a new audit/canvas head arriving in the background must not
        // steal a tab the user explicitly picked (pickAnchor sets manualAnchorRef).
        if (manualAnchorRef.current && !anchorChanged) return
        if (!sessionAnchor && hasSnapshot && !manualAnchorRef.current && selectedAnchorId !== 'overview'
          && !selectedAnchorId.startsWith('audit:') && !selectedAnchorId.startsWith('canvas:')) {
          focusLockedRef.current = false
          setSelectedAnchorId('overview')
          setActiveEvidence(null)
          return
        }
        if (nextAnchor && nextAnchor !== selectedAnchorId) {
          focusLockedRef.current = false
          manualAnchorRef.current = false
          setSelectedAnchorId(nextAnchor)
          setActiveEvidence(null)
        }
      }, [sessionId, focusCallId, matchedFocusAudit?.callId, matchedFocusCanvas?.callId, matter?.anchorId, sessionFocusAnchorId, hasSnapshot, auditEntries[0]?.callId, canvasEntries[0]?.callId])

      const activeAudit: NormalizedWorkflowAuditMeta | null = selectedAnchorId.startsWith('audit:')
        ? auditEntries.find((e) => `audit:${e.callId}` === selectedAnchorId) ?? (!hasSnapshot ? (auditEntries[0] ?? null) : null)
        : (matchedFocusAudit ?? null)
      const activeCanvas = activeAudit
        ? (activeAudit.dealId ? canvasEntries.find((e) => e?.dealId === activeAudit.dealId) ?? null : null)
        : selectedAnchorId.startsWith('canvas:')
          ? canvasEntries.find((e) => `canvas:${e.callId}` === selectedAnchorId) ?? (!hasSnapshot ? (canvasEntries[0] ?? null) : null)
          : (matchedFocusCanvas ?? (!hasSnapshot ? (canvasEntries[0] ?? null) : null))
      const canvasEnabled = typeof deps.DealCanvasPanel === 'function'
      const evidenceSource = activeAudit
        ? activeAudit
        : (activeCanvas && canvasEnabled ? activeCanvas : snapshot)
      const evidenceSourceKey = activeAudit
        ? `${sessionId}\0audit\0${activeAudit.callId}`
        : (activeCanvas && canvasEnabled
          ? `${sessionId}\0canvas\0${activeCanvas.callId}`
          : `${sessionId}\0snapshot\0${selectedAnchorId}`)
      const activeEvidence = evidenceSelection
        && evidenceSelection.snapshot === snapshot
        && evidenceSelection.sessionId === sessionId
        && evidenceSelection.sourceKey === evidenceSourceKey
        && evidenceSelection.source === evidenceSource
        ? evidenceSelection.item
        : null

      useEffect(() => {
        if (!evidenceSelection) return
        if (evidenceSelection.snapshot !== snapshot
          || evidenceSelection.sessionId !== sessionId
          || evidenceSelection.sourceKey !== evidenceSourceKey
          || evidenceSelection.source !== evidenceSource) {
          setActiveEvidence(null)
        }
      }, [snapshot, sessionId, evidenceSourceKey, evidenceSource, evidenceSelection])

      // Cold-start empty state (still allows rendering session-level dealsAudit / dealsCanvas analyses!)
      if ((!snapshot || snapshot.ok === false) && !activeAudit && !activeCanvas && auditEntries.length === 0 && canvasEntries.length === 0) {
        return h('div', {
          className: 'dbt-desk-root',
          style: { isolation: 'isolate' },
          'data-conversation-composer-overlay': '',
          'data-testid': 'deals-session-desk',
        },
          h('div', { className: 'dbt-desk-inner' },
            h('div', { className: 'dbt-desk-header' },
              h('div', null,
                h('h2', { className: 'dbt-desk-title' }, t('deskTitle')),
                h('p', { className: 'dbt-desk-sub' }, t('fusionColdStartDesc')),
              ),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                onClick: () => ctx?.layout?.selectPanel?.(deps.PANEL_ID),
              }, t('fusionPulseOpenHome')),
            ),
            h('div', { className: 'dbt-desk-empty' },
              h(Icon, { name: 'folder', size: 22 }),
              h('strong', null, t('emptyTitle')),
              h('p', { className: 'dbt-detail-note' }, t('emptyCopy')),
            ),
          ),
        )
      }

      const quotes: readonly DeskQuoteLike[] = Array.isArray(snapshot?.quotes?.quotes) ? (snapshot.quotes.quotes as readonly DeskQuoteLike[]) : []
      const attention: readonly DeskDealLike[] = Array.isArray(snapshot?.health?.attention) ? (snapshot.health.attention as readonly DeskDealLike[]) : []
      const flaggedDealCount = typeof snapshot?.health?.flaggedDealCount === 'number' ? snapshot.health.flaggedDealCount : attention.length
      const unverified: readonly DeskDealLike[] = Array.isArray(snapshot?.health?.needsVerification) ? (snapshot.health.needsVerification as readonly DeskDealLike[]) : []
      const collections: readonly DeskCollectionLike[] = Array.isArray(snapshot?.overview?.collections?.items) ? (snapshot.overview.collections.items as readonly DeskCollectionLike[]) : []
      const indexedCollections = collections.map((item, idx) => ({ item, idx, key: collectionInstallmentKey(item, idx) }))
      const overdueCols = indexedCollections.filter(({ item }) => item?.overdue === true)
      const figures = snapshot?.overview?.figures ?? {}
      const moneyOrMissing = (cents: unknown) => {
        if (cents === null || cents === undefined) return t('confidence.missing')
        return isEn ? formatMoney(cents) : formatWanOrMissing(cents, t('confidence.missing'))
      }
      const resolved = resolveDeskTarget(snapshot, selectedAnchorId)
      const activeCollectionKey = resolved.mode === 'collection' ? resolved.collectionKey : null
      const effectiveAnchorId = activeCollectionKey ?? selectedAnchorId

      const switchItems: Array<{ id: string; label: string; kind: string }> = [
        ...(snapshot && snapshot.ok !== false ? [{ id: 'overview', label: t('deskTabOverview'), kind: 'overview' }] : []),
        ...auditEntries.map((a) => ({ id: `audit:${a.callId}`, label: `${a.dealTitle || a.title || a.workflowId}`, kind: 'audit' })),
        ...canvasEntries.map((c) => ({ id: `canvas:${c.callId}`, label: `${c.title || c.dealId}`, kind: 'canvas' })),
        ...quotes.slice(0, 3).map((q) => ({ id: String(q.quoteId), label: `${q.customer || q.project || q.quoteId} · ${q.quoteId}`, kind: 'quote' })),
        ...attention.slice(0, 3).map((d) => ({ id: String(d.opportunityId), label: `${d.customer || d.name || d.opportunityId}`, kind: 'deal' })),
        ...overdueCols.slice(0, 2).map(({ item: c, key }) => ({
          id: key,
          label: `${c.customer || c.contractId} · ${c.dueDate ? `${c.dueDate} · ` : ''}${t('overdue')}`,
          kind: 'collection',
        })),
      ]
      // Always keep the active/session anchor in the switcher so exactly one tab
      // carries aria-selected="true" and users can return to it after navigating (BUG-220).
      if (effectiveAnchorId && effectiveAnchorId !== 'overview' && !switchItems.some((item) => item.id === effectiveAnchorId)) {
        const allOpps: readonly DeskDealLike[] = Array.isArray(snapshot?.health?.opportunities) ? snapshot.health.opportunities : []
        const extraQuote = quotes.find((q) => String(q.quoteId) === effectiveAnchorId)
        const extraDeal = allOpps.find((d) => String(d.opportunityId) === effectiveAnchorId)
        const extraCol = resolveCollectionInstallment(collections, selectedAnchorId)
        if (extraQuote) {
          switchItems.push({ id: String(extraQuote.quoteId), label: `${extraQuote.customer || extraQuote.project || extraQuote.quoteId} · ${extraQuote.quoteId}`, kind: 'quote' })
        } else if (extraDeal) {
          switchItems.push({ id: String(extraDeal.opportunityId), label: `${extraDeal.customer || extraDeal.name || extraDeal.opportunityId}`, kind: 'deal' })
        } else if (extraCol) {
          const c = extraCol.item
          const suffix = c.overdue ? t('overdue') : (c.dueDate ? '' : t('collections'))
          switchItems.push({
            id: extraCol.key,
            label: `${c.customer || c.contractId}${c.dueDate ? ` · ${c.dueDate}` : ''}${suffix ? ` · ${suffix}` : ''}`,
            kind: 'collection',
          })
        }
      }

      const pickAnchor = (id: string) => {
        focusLockedRef.current = false
        manualAnchorRef.current = true
        setSelectedAnchorId(id)
        setSelectedAuditStepId(null)
        setActiveEvidence(null)
      }

      const openEvidenceInline = (ev: ClientEvidenceLike | null | undefined) => {
        if (!ev) return
        setActiveEvidence({ item: ev, snapshot, sessionId, sourceKey: evidenceSourceKey, source: evidenceSource })
      }

      const renderOverview = () => {
        const heroCards = buildHeroDecisionCards(snapshot, fusion.seamExtensions?.heroCardMetaByAnchor, t)
        const gapDeals = Array.isArray(snapshot?.overview?.gapCoverage?.deals) ? snapshot.overview.gapCoverage.deals : []
        return h('div', { className: 'dbt-desk-stack' },
          h('div', { className: 'dbt-desk-kpi-grid dbt-tabular' },
            h('div', { className: 'dbt-desk-kpi' },
              h('span', { className: 'dbt-desk-kpi-label' }, t('figures.gap')),
              h('strong', { className: `dbt-desk-kpi-val${typeof figures.gapCents === 'number' && figures.gapCents > 0 ? ' is-danger' : ''}` }, moneyOrMissing(figures.gapCents)),
              h('span', { className: 'dbt-desk-kpi-meta' }, `${t('figures.target')} ${moneyOrMissing(figures.targetCents)}`),
            ),
            h('div', { className: 'dbt-desk-kpi' },
              h('span', { className: 'dbt-desk-kpi-label' }, t('figures.signed')),
              h('strong', { className: 'dbt-desk-kpi-val' }, moneyOrMissing(figures.signedCents)),
              h('span', { className: 'dbt-desk-kpi-meta' }, `${t('figures.highConfidence')} ${moneyOrMissing(figures.highConfidenceCents)}`),
            ),
            h('div', { className: 'dbt-desk-kpi' },
              h('span', { className: 'dbt-desk-kpi-label' }, t('fusionPulseDanger')),
              h('strong', { className: `dbt-desk-kpi-val${flaggedDealCount > 0 ? ' is-warn' : ''}` }, String(flaggedDealCount)),
              h('span', { className: 'dbt-desk-kpi-meta' }, `${unverified.length} ${t('needsVerification')}`),
            ),
            h('div', { className: 'dbt-desk-kpi' },
              h('span', { className: 'dbt-desk-kpi-label' }, t('overdue')),
              h('strong', { className: `dbt-desk-kpi-val${overdueCols.length > 0 ? ' is-danger' : ''}` }, moneyOrMissing(snapshot?.overview?.collections?.overdueCents)),
              h('span', { className: 'dbt-desk-kpi-meta' }, `${overdueCols.length} ${t('mustCount')}`),
            ),
          ),

          heroCards.length > 0 ? h('div', { className: 'dbt-desk-section' },
            h('div', { className: 'dbt-desk-section-head' },
              h('h3', null, t('alertsHeading')),
            ),
            h('div', { className: 'dbt-desk-priority-grid' },
              heroCards.map((card) => h('button', {
                key: card.id,
                type: 'button',
                className: 'dbt-desk-priority-card',
                'data-severity': card.severity,
                onClick: () => pickAnchor(card.anchorId),
              },
                h('div', { className: 'dbt-starter-head' },
                  h('span', { className: 'dbt-starter-eyebrow', 'data-severity': card.severity },
                    [card.badge, formatAnchorDisplayId(card.anchorId)].filter(Boolean).join(' · ')),
                  h('span', { className: 'dbt-starter-arrow', 'aria-hidden': true }, '→'),
                ),
                h('strong', { className: 'dbt-hero-metric dbt-tabular' }, card.metric),
                h('span', { className: 'dbt-starter-title' }, card.title),
                h('span', { className: 'dbt-starter-sub' }, card.subtitle),
              )),
            ),
          ) : null,

          h('div', { className: 'dbt-desk-two-col' },
            h('div', { className: 'dbt-desk-card' },
              h('div', { className: 'dbt-desk-card-head' },
                h('h3', null, t('coverageTitle')),
              ),
              gapDeals.length === 0
                ? h('p', { className: 'dbt-detail-note' }, '—')
                : h('div', { className: 'dbt-desk-list' }, gapDeals.map((d) => h('button', {
                  key: d.opportunityId,
                  type: 'button',
                  className: 'dbt-desk-list-row',
                  onClick: () => pickAnchor(String(d.opportunityId)),
                },
                  h('span', { className: 'dbt-desk-row-name' }, d.name),
                  h('span', { className: 'dbt-tv-meta dbt-tabular' }, `${d.stage} · ${formatMoney(d.amountCents)}`),
                ))),
            ),

            h('div', { className: 'dbt-desk-card' },
              h('div', { className: 'dbt-desk-card-head' },
                h('h3', null, t('overdueItems')),
                h('span', { className: 'dbt-tv-meta' }, `${overdueCols.length}`),
              ),
              overdueCols.length === 0
                ? h('p', { className: 'dbt-detail-note' }, '—')
                : h('div', { className: 'dbt-desk-list' }, overdueCols.map(({ item: c, key }) => h('button', {
                  key,
                  type: 'button',
                  className: 'dbt-desk-list-row',
                  onClick: () => pickAnchor(key),
                },
                  h('span', { className: 'dbt-desk-row-name' }, `${c.customer} · ${c.contractId}${c.dueDate ? ` · ${c.dueDate}` : ''}`),
                  h('span', { className: 'dbt-danger-text dbt-tabular', style: { fontWeight: 600 } }, `${formatMoney(c.outstandingCents)} · ${c.overdueDays ?? '—'}${t('fusionPreflightDays')}`),
                ))),
            ),
          ),
        )
      }

      const renderQuote = (quote: DeskQuoteLike) => {
        const must = Array.isArray(quote.mustNegotiate) ? quote.mustNegotiate : []
        const history = quote.historyDeviation
        const decisionBrief = buildQuoteDecisionBrief(quote, snapshot?.effectiveRules)
        const resolvedVerdictCode = quote.verdictCode && Object.hasOwn(VERDICT_CODE_KEY, quote.verdictCode)
          ? (quote.verdictCode as VerdictCode)
          : verdictToCode(quote.verdict)
        const verdictKey = resolvedVerdictCode && Object.hasOwn(VERDICT_CODE_KEY, resolvedVerdictCode)
          ? VERDICT_CODE_KEY[resolvedVerdictCode]
          : undefined
        const verdictText = verdictKey ? t(verdictKey) : String(quote.verdict ?? '')
        const quotePrompt = buildQuoteDeskPrompt(t, {
          subject: String(quote.customer || quote.project || quote.quoteId),
          quoteId: String(quote.quoteId),
          trueMarginText: formatPct(quote.trueMarginBps),
          verdictText,
        })
        const formatDeskMoney = (cents: bigint): string =>
          isEn ? formatCentsBig(cents, true) : formatWanFromCents(cents)
        const formatPathTitle = (p: { readonly id: 'price' | 'effort' | 'terms'; readonly advanceRatioBps: number; readonly warrantyYears: number; readonly fundingDays: number }): string => {
          if (p.id === 'price') return t('deskPathPriceTitle')
          if (p.id === 'effort') return t('deskPathEffortTitle')
          const adv = formatPct(p.advanceRatioBps).replace(/\.00%$/, '%')
          return `${t('deskPathTermsPrefix')} (${adv} / ${p.warrantyYears}${t('fusionPreflightYears')} / ${p.fundingDays}${t('fusionPreflightDays')})`
        }
        return h('div', { className: 'dbt-desk-stack' },
          h('div', { className: 'dbt-desk-card' },
            h('div', { className: 'dbt-desk-card-head' },
              h('div', null,
                h('div', { className: 'dbt-desk-item-eyebrow' }, `${t('quoteLabel')} · ${quote.quoteId} · ${quote.projectType ?? ''}`),
                h('h3', { className: 'dbt-desk-item-title' }, quote.project),
              ),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
                h(VerdictBadge, { value: quote.verdict, t }),
                h(ConfidenceBadge, { value: quote.confidence, t }),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn dbt-btn-primary',
                  'data-testid': 'desk-send-to-chat-btn',
                  onClick: () => sendDraftAndReturnToChat(ctx, props, quotePrompt),
                }, t('deskSendBackToChat')),
              ),
            ),
            quote.verdictReason ? h('p', { className: 'dbt-desk-reason' }, quote.verdictReason) : null,
            h('div', { className: 'dbt-desk-kpi-grid dbt-tabular' },
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('quoteTrueMargin')),
                h('strong', { className: `dbt-desk-kpi-val${quote.verdictCode === 'reject' ? ' is-danger' : ''}` }, formatPct(quote.trueMarginBps)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('quoteFloorMargin')),
                h('strong', { className: 'dbt-desk-kpi-val' }, formatPct(quote.floorMarginBps)),
                h('span', { className: 'dbt-desk-kpi-meta' }, formatMoney(quote.floorPriceCents)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('quoteTargetMargin')),
                h('strong', { className: 'dbt-desk-kpi-val' }, formatPct(quote.targetMarginBps)),
                h('span', { className: 'dbt-desk-kpi-meta' }, formatMoney(quote.targetPriceCents)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('quoteAmount')),
                h('strong', { className: 'dbt-desk-kpi-val' }, formatMoney(quote.inputs?.quoteAmountCents)),
              ),
            ),
          ),

          decisionBrief ? h('div', { className: 'dbt-desk-two-col' },
            h('div', { className: 'dbt-desk-card', 'data-testid': 'desk-profit-bridge' },
              h('div', { className: 'dbt-desk-card-head' },
                h('h3', null, t('deskProfitBridgeTitle')),
                h(Badge, { tone: quote.verdictCode === 'reject' ? 'danger' : quote.verdictCode === 'conditional' ? 'warn' : 'success' },
                  formatBpsBig(decisionBrief.bridge.grossMarginBps)),
              ),
              h('div', { className: 'dbt-bridge-list dbt-tabular' },
                h('div', { className: 'dbt-bridge-row is-rev' },
                  h('span', null, t('deskProfitBridgeRev')),
                  h('strong', null, formatDeskMoney(decisionBrief.bridge.revenueExVatCents)),
                ),
                h('div', { className: 'dbt-bridge-row is-cost' },
                  h('span', null, `− ${t('deskProfitBridgeDirect')}`),
                  h('strong', null, formatDeskMoney(decisionBrief.bridge.directCostCents)),
                ),
                h('div', { className: 'dbt-bridge-row is-cost' },
                  h('span', null, `− ${t('deskProfitBridgeLabor')}`),
                  h('strong', null, formatDeskMoney(decisionBrief.bridge.laborCostCents)),
                ),
                h('div', { className: 'dbt-bridge-row is-cost' },
                  h('span', null, `${decisionBrief.bridge.otherCostsCents < 0n ? '+' : '−'} ${t('deskProfitBridgeOther')}`),
                  h('strong', null, formatDeskMoney(decisionBrief.bridge.otherCostsCents < 0n ? -decisionBrief.bridge.otherCostsCents : decisionBrief.bridge.otherCostsCents)),
                ),
                h('div', { className: `dbt-bridge-row is-net${decisionBrief.bridge.grossProfitCents < 0n ? ' is-loss' : ''}` },
                  h('span', null, `= ${t('deskProfitBridgeNet')}`),
                  h('strong', null, `${formatDeskMoney(decisionBrief.bridge.grossProfitCents)} (${formatBpsBig(decisionBrief.bridge.grossMarginBps)})`),
                ),
              ),
            ),

            h('div', { className: 'dbt-desk-card', 'data-testid': 'desk-three-paths' },
              h('div', { className: 'dbt-desk-card-head' },
                h('h3', null, t('deskThreePathsTitle')),
              ),
              h('div', { className: 'dbt-paths-list' },
                decisionBrief.paths.map((p) => {
                  const pTitle = formatPathTitle(p)
                  const pAmt = formatDeskMoney(p.quoteAmountCents)
                  const pMargin = formatBpsBig(p.marginBps)
                  const rawPathCode = (p as { readonly verdictCode?: string; readonly verdict?: string }).verdictCode
                  const pathCode: VerdictCode = rawPathCode && Object.hasOwn(VERDICT_CODE_KEY, rawPathCode)
                    ? (rawPathCode as VerdictCode)
                    : verdictToCode(p.verdict)
                  const pVerdictText = t(VERDICT_CODE_KEY[pathCode])
                  const pPrompt = isEn
                    ? `${quote.customer || quote.project} (${quote.quoteId}): Draft negotiation talking points and must-swap conditions for "${pTitle}" (tax-included ${pAmt}, true margin ${pMargin}, verdict ${pVerdictText}).`
                    : `${quote.customer || quote.project} (${quote.quoteId})：按「${pTitle}」（含税 ${pAmt}，试算真实毛利 ${pMargin}，结论 ${pVerdictText}）整理对客谈判话术与必须换回条件。`
                  return h('div', { key: p.id, className: `dbt-path-card${p.reachesFloor ? ' is-ok' : ' is-fail'}` },
                    h('div', { className: 'dbt-path-top' },
                      h('strong', null, pTitle),
                      h(Badge, { tone: p.reachesFloor ? 'success' : 'danger' },
                        p.reachesFloor ? t('deskPathReachFloor') : t('deskPathBelowFloor')),
                    ),
                    h('div', { className: 'dbt-path-metrics dbt-tabular' },
                      h('span', null, `${pAmt} · ${pMargin}`),
                      h(VerdictBadge, { value: p.verdict, t }),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-ghost',
                      onClick: () => sendDraftAndReturnToChat(ctx, props, pPrompt),
                    }, t('deskPathUseDraft')),
                  )
                }),
              ),
            ),
          ) : null,

          h('div', { className: 'dbt-desk-card' },
            h(deps.QuoteSandboxPanel, {
              t,
              quote,
              quotes,
              onSelectQuote: pickAnchor,
              effectiveRules: snapshot?.effectiveRules,
              onInsertDraft: (text: string) => sendDraftAndReturnToChat(ctx, props, text),
            }),
          ),

          h('div', { className: 'dbt-desk-two-col' },
            h('div', { className: 'dbt-desk-card' },
              h('h3', null, `${t('mustNegotiate')} (${must.length})`),
              must.length === 0
                ? h('p', { className: 'dbt-detail-note' }, t('mustNone'))
                : h('ol', { className: 'dbt-must-list' }, must.map((item, idx) => h('li', { key: item.key ?? idx },
                  h('span', { className: 'dbt-must-num' }, String(idx + 1)),
                  h('span', null, h('strong', null, `${item.label}：`), item.demand),
                ))),
            ),
            h('div', { className: 'dbt-desk-card' },
              h('h3', null, t('quoteEvidence')),
              history?.available ? h('p', { className: 'dbt-detail-note', style: { marginTop: 0 } }, `${t('quoteHistory')} · ${history.projectType ?? ''} · ${t('quoteHistorySample')} ${history.sampleSize ?? '—'}`) : null,
              h('div', { className: 'dbt-chip-row', style: { marginTop: 8 } },
                (Array.isArray(quote.evidence) ? quote.evidence : []).map((ev: DeskEvidenceLike, idx: number) => h('button', {
                  key: `${ev.evidenceId ?? idx}`,
                  type: 'button',
                  className: 'dbt-evidence-btn',
                  onClick: () => openEvidenceInline(ev),
                }, h(Icon, { name: 'doc', size: 12 }), `${ev.file ?? t('evidence')}${ev.locator ? ` · ${localizeEvidenceLocator(ev.locator, t)}` : ''}`)),
              ),
            ),
          ),
        )
      }

      const renderDeal = (deal: DeskDealLike) => {
        const risks: readonly DeskRiskLike[] = Array.isArray(deal.risks) ? deal.risks : []
        const confirmedRisks = risks.filter((r) => r?.stateCode === 'flagged')
        const pendingRisks = risks.filter((r) => r?.stateCode === 'unverified')
        const cleanRisks = risks.filter((r) => r?.stateCode !== 'flagged' && r?.stateCode !== 'unverified')
        const dealPrompt = buildDealRiskHandoffPrompt(t, {
          name: String(deal.name ?? deal.opportunityId),
          opportunityId: String(deal.opportunityId),
          confirmedRiskCount: confirmedRisks.length,
        })

        const renderRiskRow = (r: DeskRiskLike, idx: number) => h('div', { key: `${r.id}-${idx}`, className: 'dbt-desk-risk-card', 'data-state': r.state },
          h('div', { className: 'dbt-desk-card-head' },
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              h('strong', null, r.label),
              h(Badge, { tone: r.stateCode === 'flagged' ? 'danger' : (r.stateCode === 'unverified' ? 'warn' : 'success') }, r.state),
              r.confidence ? h(ConfidenceBadge, { value: r.confidence, t }) : null,
            ),
            Array.isArray(r.evidence) && r.evidence[0]
              ? h('button', {
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidenceInline(r.evidence?.[0]),
              }, h(Icon, { name: 'doc', size: 12 }), t('openOriginal'))
              : null,
          ),
          r.detail ? h('p', { className: 'dbt-risk-detail' }, r.detail) : null,
          r.reasoning ? h('p', { className: 'dbt-risk-reason' }, `${t('reasoning')}：${r.reasoning}`) : null,
        )

        return h('div', { className: 'dbt-desk-stack' },
          h('div', { className: 'dbt-desk-card' },
            h('div', { className: 'dbt-desk-card-head' },
              h('div', null,
                h('div', { className: 'dbt-desk-item-eyebrow' }, `${deal.opportunityId} · ${deal.stage ?? ''}`),
                h('h3', { className: 'dbt-desk-item-title' }, deal.name),
              ),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
                h(HealthBadge, { value: deal.health?.label, t }),
                h('strong', { className: 'dbt-tabular', style: { fontSize: 16 } }, formatMoney(deal.amountCents)),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn dbt-btn-primary',
                  'data-testid': 'desk-send-to-chat-btn',
                  onClick: () => sendDraftAndReturnToChat(ctx, props, dealPrompt),
                }, t('deskSendBackToChat')),
              ),
            ),
            h('div', { className: 'dbt-desk-meta-strip' },
              h('span', null, `${t('risk.riskCount')}: ${confirmedRisks.length}`),
              h('span', null, '·'),
              h('span', null, `${t('risk.pendingRiskCount')}: ${pendingRisks.length}`),
              h('span', null, '·'),
              h('span', null, `${t('deskCleanChecks')}: ${cleanRisks.length}`),
            ),
          ),

          confirmedRisks.length > 0 ? h('div', { className: 'dbt-desk-section' },
            h('h3', null, `${t('attention')} · ${confirmedRisks.length}`),
            h('div', { className: 'dbt-desk-risk-list' }, confirmedRisks.map(renderRiskRow)),
          ) : null,

          pendingRisks.length > 0 ? h('div', { className: 'dbt-desk-section' },
            h('h3', null, `${t('needsVerification')} · ${pendingRisks.length}`),
            h('div', { className: 'dbt-desk-risk-list' }, pendingRisks.map(renderRiskRow)),
          ) : null,

          cleanRisks.length > 0 ? h('details', { className: 'dbt-subdetails dbt-desk-card' },
            h('summary', null,
              h('span', null, `${t('deskCleanChecks')} (${cleanRisks.length})`),
              h(Icon, { name: 'chevron', size: 14 }),
            ),
            h('div', { className: 'dbt-desk-risk-list', style: { marginTop: 10 } }, cleanRisks.map(renderRiskRow)),
          ) : null,
        )
      }

      const renderCollection = (col: DeskCollectionLike) => {
        const due = safeIntOrNull(col.dueCents)
        const received = safeIntOrNull(col.receivedCents)
        const outstanding = safeIntOrNull(col.outstandingCents)
        const { pct, label: pctLabel } = formatCollectionRatio(received, due)
        const overdueDaysLabel = col.overdueDays ?? '—'
        const colPrompt = buildCollectionFollowupPrompt(t, {
          customer: String(col.customer ?? col.contractId),
          contractId: String(col.contractId),
          dueText: formatMoney(due),
          receivedText: formatMoney(received),
          outstandingText: formatMoney(outstanding),
          overdueDaysLabel,
        })
        return h('div', { className: 'dbt-desk-stack' },
          h('div', { className: 'dbt-desk-card' },
            h('div', { className: 'dbt-desk-card-head' },
              h('div', null,
                h('div', { className: 'dbt-desk-item-eyebrow' }, `${col.contractId} · ${col.dueDate ?? ''}`),
                h('h3', { className: 'dbt-desk-item-title' }, `${col.customer} · ${t('collections')}`),
              ),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
                h(Badge, { tone: col.overdue ? 'danger' : 'success' }, col.overdue ? `${t('overdue')} ${overdueDaysLabel} ${t('overdueDays')}` : t('dockRulesReady')),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn dbt-btn-primary',
                  'data-testid': 'desk-send-to-chat-btn',
                  onClick: () => sendDraftAndReturnToChat(ctx, props, colPrompt),
                }, t('deskSendBackToChat')),
              ),
            ),
            h('div', { className: 'dbt-desk-kpi-grid dbt-tabular' },
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('due')),
                h('strong', { className: 'dbt-desk-kpi-val' }, formatMoney(due)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('received')),
                h('strong', { className: 'dbt-desk-kpi-val' }, formatMoney(received)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('outstanding')),
                h('strong', { className: `dbt-desk-kpi-val${col.overdue ? ' is-danger' : ''}` }, formatMoney(outstanding)),
              ),
              h('div', { className: 'dbt-desk-kpi' },
                h('span', { className: 'dbt-desk-kpi-label' }, t('deskReceivedPct')),
                h('strong', { className: 'dbt-desk-kpi-val' }, pctLabel),
              ),
            ),
            h('div', { className: 'dbt-desk-progress', role: 'img', 'aria-label': `${t('deskReceivedPct')} ${pctLabel}` },
              pct === null ? null : h('span', { className: 'dbt-desk-progress-fill', style: { width: `${pct}%` } }),
            ),
            Array.isArray(col.evidence) && col.evidence.length > 0 ? h('div', { className: 'dbt-chip-row', style: { marginTop: 10 } },
              col.evidence.map((ev: DeskEvidenceLike, idx: number) => h('button', {
                key: `${ev.evidenceId ?? idx}`,
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidenceInline(ev),
              }, h(Icon, { name: 'doc', size: 12 }), `${ev.file ?? t('evidence')}${ev.locator ? ` · ${localizeEvidenceLocator(ev.locator, t)}` : ''}`)),
            ) : null,
          ),
        )
      }

      const renderAuditDossier = (audit: NormalizedWorkflowAuditMeta) => {
        const formatSigned = (raw: string): string => {
          try { return formatCentsBig(BigInt(raw)) } catch { return raw }
        }
        const waveGroups = new Map<number, AuditStepRecord[]>()
        for (const s of audit.steps) {
          const list = waveGroups.get(s.wave) ?? []
          list.push(s)
          waveGroups.set(s.wave, list)
        }
        const sortedWaves = [...waveGroups.entries()].sort((a, b) => a[0] - b[0])
        const focusedStep = selectedAuditStepId
          ? audit.steps.find((s) => s.stepId === selectedAuditStepId) ?? audit.steps[0] ?? null
          : audit.steps[0] ?? null
        const verdictText = audit.verdictCode === 'accept'
          ? t('verdict.accept')
          : audit.verdictCode === 'conditional'
            ? t('verdict.conditional')
            : audit.verdictCode === 'reject'
              ? t('verdict.reject')
              : t('health.unverified')
        const isPositiveIntStr = (raw: string): boolean => {
          try {
            return BigInt(raw) > 0n
          } catch {
            return false
          }
        }
        const auditStepStatusMap: Readonly<Record<string, { readonly labelKey: string; readonly tone: string }>> = {
          completed: { labelKey: 'wfAuditLiveDone', tone: 'success' },
          skipped: { labelKey: 'wfAuditStepSkipped', tone: 'muted' },
          degraded: { labelKey: 'wfAuditStatusDegraded', tone: 'warn' },
          escalated: { labelKey: 'wfAuditStatusEscalated', tone: 'danger' },
          blocked: { labelKey: 'wfAuditStatusBlocked', tone: 'danger' },
          clarified: { labelKey: 'wfAuditStatusClarified', tone: 'warn' },
          aborted: { labelKey: 'wfAuditStatusAborted', tone: 'danger' },
          error: { labelKey: 'wfAuditLiveFailed', tone: 'danger' },
        }
        const askDraft = isEn
          ? `Draft a concise request to sales asking for the missing verified original documents for ${audit.dealTitle || audit.title} (${audit.dealId || audit.workflowId}).`
          : `请帮我整理一段退回补料话术：要求销售补齐「${audit.dealTitle || audit.title}」(${audit.dealId || audit.workflowId}) 缺失的书面核验原件。`
        const holdDraft = isEn
          ? `Confirm logging ${audit.dealTitle || audit.title} (${audit.dealId || audit.workflowId}) at the conservative verified floor without approving unlocked claims.`
          : `我确认按原件实锁保守底线留档「${audit.dealTitle || audit.title}」(${audit.dealId || audit.workflowId})，暂不采信未核验承诺。`

        return h('div', { className: 'dbt-desk-stack', 'data-testid': 'desk-audit-dossier' },
          h('div', { className: 'dbt-desk-card' },
            h('div', { className: 'dbt-desk-card-head' },
              h('div', null,
                h('div', { className: 'dbt-desk-item-eyebrow' }, `${audit.dealId || audit.workflowId}${audit.customer ? ` · ${audit.customer}` : ''}`),
                h('h3', { className: 'dbt-desk-item-title' }, audit.dealTitle || audit.title),
              ),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
                h(Badge, { tone: audit.verdictCode === 'reject' ? 'danger' : audit.verdictCode === 'accept' ? 'success' : 'warn' }, verdictText),
                h(Badge, { tone: 'neutral' }, `${t('wfAuditChecksLabel')} ${audit.gateSummary.total} · ${t('wfAuditHardFloor')} ${audit.gateSummary.invariantTotal}`),
              ),
            ),
            audit.headline ? h('p', { className: 'dbt-tv-headline' }, audit.headline) : null,
            audit.error ? h('p', { className: 'dbt-original-error', 'data-testid': 'desk-audit-error' }, audit.error) : null,
            audit.auditDelta ? h('div', { className: 'dbt-audit-delta', 'data-testid': 'desk-audit-delta' },
              h('div', { className: 'dbt-audit-delta-title' }, t('wfAuditDeltaTitle')),
              h('div', { className: 'dbt-audit-delta-grid dbt-tabular' },
                h('div', { className: 'dbt-audit-delta-col' },
                  h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPre')),
                  h('strong', null, formatSigned(audit.auditDelta.preNetProfitCents)),
                ),
                h('div', { className: 'dbt-audit-delta-arrow', 'aria-hidden': true }, '→'),
                h('div', { className: 'dbt-audit-delta-col is-locked' },
                  h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPost')),
                  h('strong', null, formatSigned(audit.auditDelta.postNetProfitCents)),
                ),
                isPositiveIntStr(audit.auditDelta.preventedOverstatementCents)
                  ? h('div', { className: 'dbt-audit-delta-col is-saved' },
                    h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPrevented')),
                    h('strong', null, formatSigned(audit.auditDelta.preventedOverstatementCents)),
                  )
                  : h('div', { className: 'dbt-audit-delta-col' },
                    h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditHardFloor')),
                    h('strong', null, t('wfAuditDeltaClauseProtected')),
                  ),
                ),
            ) : null,
            audit.humanApprovalPrompt ? h('div', { className: 'dbt-sandbox-banner stress', 'data-testid': 'desk-audit-approval-prompt' },
              audit.humanApprovalPrompt,
            ) : (audit.humanApprovalNeeded ? h('div', { className: 'dbt-sandbox-banner stress' }, t('wfAuditApprovalBanner')) : null),
            audit.clarifyQuestions.length > 0 ? h('div', { className: 'dbt-wf-clarify-box', 'data-testid': 'desk-audit-clarify' },
              h('strong', null, t('wfAuditClarifyHeading')),
              h('ul', { className: 'dbt-compact-list' },
                audit.clarifyQuestions.map((q) => h('li', { key: q.id },
                  q.header ? h('strong', null, `${q.header}：`) : null,
                  q.question,
                )),
              ),
            ) : null,
            (audit.humanApprovalNeeded || audit.status === 'escalated') ? h('div', { className: 'dbt-desk-action-bar' },
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                'data-testid': 'desk-audit-ask-missing',
                onClick: () => sendDraftAndReturnToChat(ctx, props, askDraft),
              }, t('wfAuditActionAskMissing')),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'desk-audit-hold-floor',
                onClick: () => sendDraftAndReturnToChat(ctx, props, holdDraft),
              }, t('wfAuditActionHoldFloor')),
            ) : null,
          ),

          h('div', { className: 'dbt-desk-card' },
            h('div', { className: 'dbt-desk-card-head' },
              h('h3', null, t('wfAuditLedgerTitle')),
            ),
            sortedWaves.length > 0 ? h('div', { className: 'dbt-wf-wave-rail' },
              sortedWaves.map(([waveIdx, waveSteps]) => h('div', {
                key: String(waveIdx),
                className: `dbt-wf-wave-col${waveSteps.length > 1 ? ' dbt-wf-parallel-lane' : ''}`,
              },
                h('div', { className: 'dbt-wf-wave-head' },
                  isEn ? `${t('wfAuditRoundLabel')} ${waveIdx + 1}` : `${t('wfAuditRoundLabel')} ${waveIdx + 1} 轮`,
                  waveSteps.length > 1 ? h(Badge, { tone: 'brand' }, t('wfAuditParallelLabel')) : null,
                ),
                waveSteps.map((s) => h('button', {
                  key: s.stepId,
                  type: 'button',
                  className: `dbt-wf-step-btn${focusedStep?.stepId === s.stepId ? ' is-selected' : ''}`,
                  onClick: () => setSelectedAuditStepId(s.stepId),
                },
                  h('span', { className: 'dbt-wf-step-title' }, isEn ? s.titleEn : s.titleZh),
                  h(Badge, { tone: (auditStepStatusMap[s.status] ?? { tone: 'neutral' }).tone },
                    t((auditStepStatusMap[s.status] ?? { labelKey: 'wfAuditStatusCompleted' }).labelKey),
                  ),
                )),
              )),
            ) : null,
            focusedStep ? h('div', { className: 'dbt-wf-receipt' },
              h('div', { className: 'dbt-tv-head' },
                h('strong', null, isEn ? focusedStep.titleEn : focusedStep.titleZh),
                focusedStep.allowedEvidenceScopes.length > 0
                  ? h('span', { className: 'dbt-tv-meta' }, `${t('wfAuditScopeLabel')}: ${focusedStep.allowedEvidenceScopes.map((sc) => formatEvidenceScopeLabel(sc, isEn)).join(' / ')}`)
                  : null,
              ),
              focusedStep.retryStory ? h('div', { className: 'dbt-wf-retry-story' },
                h('strong', null, t('wfAuditRetryHeading')),
                h('div', { className: 'dbt-detail-note' }, isEn ? focusedStep.retryStory.firstAttemptIssueEn : focusedStep.retryStory.firstAttemptIssueZh),
                h('div', { className: 'dbt-detail-note' }, isEn ? focusedStep.retryStory.retriedNoteEn : focusedStep.retryStory.retriedNoteZh),
              ) : null,
              (focusedStep.skipReasonZh || focusedStep.skipReasonEn)
                ? h('p', { className: 'dbt-detail-note', 'data-testid': 'desk-audit-skip-reason' },
                  isEn ? (focusedStep.skipReasonEn ?? focusedStep.skipReasonZh) : (focusedStep.skipReasonZh ?? focusedStep.skipReasonEn))
                : null,
              focusedStep.checks.length > 0 ? h('div', { className: 'dbt-wf-check-list' },
                focusedStep.checks.map((chk) => h('div', { key: `${chk.phase}-${chk.checkId}`, className: 'dbt-wf-check-row' },
                  h('span', { className: 'dbt-wf-check-lbl' },
                    chk.lockLevel === 'invariant' ? '🔒 ' : '⚖️ ',
                    isEn ? chk.labelEn : chk.labelZh,
                  ),
                  h(Badge, { tone: chk.passed ? 'success' : (chk.lockLevel === 'invariant' ? 'danger' : 'warn') },
                    chk.passed ? t('wfAuditGatePassed') : t(chk.lockLevel === 'invariant' ? 'wfAuditHardFloor' : 'wfAuditCompanyRule'),
                  ),
                )),
              ) : null,
            ) : h('p', { className: 'dbt-detail-note' }, t('wfAuditClickStepHint')),
            audit.evidenceChips.length > 0 ? h('div', { className: 'dbt-chip-row', style: { marginTop: 10 } },
              audit.evidenceChips.map((ev, idx) => h('button', {
                key: ev.evidenceId || String(idx),
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidenceInline(ev),
              }, h(Icon, { name: 'doc', size: 12 }), `${ev.file}${ev.locator ? ` · ${localizeEvidenceLocator(ev.locator, t)}` : ''}`)),
            ) : null,
          ),

          activeCanvas && typeof deps.DealCanvasPanel === 'function' ? h('div', { className: 'dbt-desk-section' },
            h('h3', null, t('wfAuditLiveCanvasTitle')),
            h(deps.DealCanvasPanel, {
              key: activeCanvas.callId,
              t,
              meta: activeCanvas,
              density: 'full',
              onOpenEvidence: openEvidenceInline,
              onSendToChat: (text: string) => sendDraftAndReturnToChat(ctx, props, text),
            }),
          ) : null,
        )
      }

      return h('div', {
        className: 'dbt-desk-root',
        style: { isolation: 'isolate' },
        'data-conversation-composer-overlay': '',
        'data-testid': 'deals-session-desk',
      },
        h('div', { className: 'dbt-desk-inner' },
          h('div', { className: 'dbt-desk-header' },
            h('div', null,
              h('h2', { className: 'dbt-desk-title' }, t('deskTitle')),
              h('p', { className: 'dbt-desk-sub dbt-tabular' },
                `${snapshot?.quarter ?? ''} · ${snapshot?.asOf ?? activeCanvas?.asOf ?? ''} · ${t('readAt')} ${formatDateTime(snapshot?.generatedAt)}`),
            ),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h(Badge, { tone: 'neutral' }, t('readonly')),
              snapshot?.demo ? h(Badge, { tone: 'warn' }, t('demoTag')) : null,
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                onClick: () => ctx?.layout?.selectPanel?.(deps.PANEL_ID),
              }, t('fusionPulseOpenHome')),
            ),
          ),

          h('div', { className: 'dbt-desk-switcher', role: 'tablist', 'aria-label': t('deskTitle') },
            switchItems.map((item) => {
              const isSelected = activeAudit
                ? item.id === `audit:${activeAudit.callId}`
                : activeCanvas
                  ? item.id === `canvas:${activeCanvas.callId}`
                  : ((resolved.mode === 'overview' && item.id === 'overview') || (activeCollectionKey ? item.id === activeCollectionKey : selectedAnchorId === item.id))
              return h('button', {
                key: item.id,
                type: 'button',
                role: 'tab',
                'aria-selected': isSelected,
                className: `dbt-desk-pill${isSelected ? ' is-active' : ''}`,
                onClick: () => pickAnchor(item.id),
              }, item.label)
            }),
          ),

          h('div', { className: `dbt-desk-body${activeEvidence ? ' has-evidence' : ''}` },
            h('div', { className: 'dbt-desk-main' },
              activeAudit
                ? renderAuditDossier(activeAudit)
                : activeCanvas && typeof deps.DealCanvasPanel === 'function'
                ? h(deps.DealCanvasPanel, {
                  key: activeCanvas.callId,
                  t,
                  meta: activeCanvas,
                  density: 'full',
                  onOpenEvidence: openEvidenceInline,
                  onSendToChat: (text: string) => sendDraftAndReturnToChat(ctx, props, text),
                })
                : resolved.mode === 'quote' && resolved.quote
                  ? renderQuote(resolved.quote)
                  : resolved.mode === 'deal' && resolved.deal
                    ? renderDeal(resolved.deal)
                    : resolved.mode === 'collection' && resolved.collection
                      ? renderCollection(resolved.collection)
                      : renderOverview(),
            ),
            activeEvidence ? h(InlineEvidenceViewer, {
              t,
              item: activeEvidence,
              asOf: snapshot?.asOf ?? activeCanvas?.asOf ?? activeAudit?.asOf ?? '',
              quarter: snapshot?.quarter ?? '',
              version: fusion.snapshotVersion,
              owner: evidenceSourceKey,
              sessionId: evidenceSelection?.sessionId ?? sessionId,
              // BUG-265 / BUG-421 / BUG-444: only session-level audit/canvas views
              // request scope='session'; snapshot-backed Quote/Deal/Collection tabs
              // must omit scope so host prefers verified snapshotEvidence.
              scope: (activeAudit || (activeCanvas && typeof deps.DealCanvasPanel === 'function')) ? 'session' : undefined,
              onClose: () => setActiveEvidence(null),
            }) : null,
          ),
        ),
      )
    }
  }

  return { makeSessionDeskComponent, InlineEvidenceViewer }
}
