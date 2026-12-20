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
  previewPastedQuote,
  summarizeSessionActivity,
} from '../engine/session-matter-core.ts'
import { launchDealsSession } from './session-bridge.ts'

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
  autoParkedDraftId?: string
}

export interface DealsFusionStoreState {
  shellMode: 'standalone' | 'shared'
  snapshot: any | null
  snapshotError: any | null
  lastLoadedAt: number
  drafts: DealsDraftNote[]
  pendingSeedPrompts: Record<string, string>
  focusAnchorId: string | null
  routerPrompt: DealsRouterPrompt | null
}

function resolvePayloadShellMode(payload: any, fallback: 'standalone' | 'shared'): 'standalone' | 'shared' {
  if (payload?.shellMode === 'standalone' || payload?.shellMode === 'shared') return payload.shellMode
  return fallback
}

export function createSessionFusionStore() {
  let state: DealsFusionStoreState = {
    shellMode: 'shared',
    snapshot: null,
    snapshotError: null,
    lastLoadedAt: 0,
    drafts: [],
    pendingSeedPrompts: {},
    focusAnchorId: null,
    routerPrompt: null,
  }
  let inflight: Promise<void> | null = null
  const listeners = new Set<() => void>()
  const emit = () => {
    for (const listener of listeners) listener()
  }
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setSnapshotData(data: any) {
      const shellMode = resolvePayloadShellMode(data, state.shellMode)
      state = { ...state, shellMode, snapshot: data, snapshotError: null, lastLoadedAt: Date.now() }
      emit()
    },
    setSnapshotError(err: any) {
      const shellMode = resolvePayloadShellMode(err, state.shellMode)
      state = { ...state, shellMode, snapshot: null, snapshotError: err, lastLoadedAt: Date.now() }
      emit()
    },
    setRefreshError(err: any) {
      state = { ...state, snapshotError: err, lastLoadedAt: Date.now() }
      emit()
    },
    ensureLoaded(fetchFn: any, snapshotUrl: string): Promise<void> {
      if (state.lastLoadedAt > 0) return Promise.resolve()
      if (inflight) return inflight
      if (typeof fetchFn !== 'function') return Promise.resolve()
      inflight = Promise.resolve()
        .then(() => fetchFn(snapshotUrl, { method: 'GET', cache: 'no-store', credentials: 'same-origin' }))
        .then(async (response: any) => {
          if (!response || typeof response.json !== 'function') return
          let payload: any = null
          try { payload = await response.json() } catch { payload = null }
          if (!response.ok) {
            if (state.snapshot) this.setRefreshError(payload?.message || `HTTP ${response.status}`)
            else this.setSnapshotError({ ok: false, code: `HTTP_${response.status}`, message: payload?.message || `HTTP ${response.status}` })
            return
          }
          if (!payload || typeof payload !== 'object') return
          if (payload.ok === false) this.setSnapshotError(payload)
          else if (payload.ok === true) this.setSnapshotData(payload)
        })
        .catch((error: any) => {
          if (error?.name === 'AbortError') return
          if (state.snapshot) this.setRefreshError(error instanceof Error ? error.message : String(error))
          else this.setSnapshotError({ ok: false, code: 'FETCH_FAILED', message: error instanceof Error ? error.message : String(error) })
        })
        .finally(() => { inflight = null })
      return inflight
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
    setPendingSeedPrompt(sessionId: string, prompt: string) {
      const trimmed = String(prompt ?? '').trim()
      if (!sessionId || !trimmed) return
      state = { ...state, pendingSeedPrompts: { ...state.pendingSeedPrompts, [sessionId]: trimmed } }
      emit()
    },
    consumePendingSeedPrompt(sessionId: string): string | null {
      const existing = state.pendingSeedPrompts[sessionId]
      if (!existing) return null
      const next = { ...state.pendingSeedPrompts }
      delete next[sessionId]
      state = { ...state, pendingSeedPrompts: next }
      emit()
      return existing
    },
    setFocusAnchor(anchorId: string | null) {
      state = { ...state, focusAnchorId: anchorId }
      emit()
    },
    setRouterPrompt(prompt: DealsRouterPrompt | null) {
      state = { ...state, routerPrompt: prompt }
      emit()
    },
  }
}

function readSummary(useSessions: any, sessionId: string | undefined): any {
  if (typeof useSessions !== 'function') return undefined
  return useSessions((snap: any) => (sessionId ? snap?.byId?.[sessionId] : undefined))
}

function readAllSessions(useSessions: any): { ids: string[]; byId: Record<string, any> } {
  if (typeof useSessions !== 'function') return { ids: [], byId: {} }
  const rawIds = useSessions((s: any) => (Array.isArray(s?.ids) ? s.ids : []))
  const rawById = useSessions((s: any) => (s?.byId && typeof s.byId === 'object' ? s.byId : {}))
  return { ids: Array.isArray(rawIds) ? rawIds : [], byId: rawById ?? {} }
}

function isActiveDealsSession(s: any): boolean {
  if (!s) return false
  return !(s.blank === true && !s.projectionValues?.dealsMatter?.hasTurns && !s.running)
}

function buildStarterPrompts(snapshot: any): { id: string; eyebrow: string; severity: string; title: string; sub: string; prompt: string }[] {
  if (!snapshot || snapshot.ok === false) return []
  const alerts: any[] = Array.isArray(snapshot.crossBrief?.priorityAlerts)
    ? snapshot.crossBrief.priorityAlerts.slice(0, 3)
    : []
  return alerts.map((a) => ({
    id: String(a.id ?? a.title ?? ''),
    eyebrow: String(a.eyebrow ?? '').trim(),
    severity: String(a.severity ?? 'info'),
    title: String(a.title ?? ''),
    sub: String(a.summary ?? '').trim(),
    prompt: `${String(a.title ?? '')}：${String(a.summary ?? '')}`,
  })).filter((item) => item.title !== '')
}

export function createSessionFusion(React: any, ui: any, store: ReturnType<typeof createSessionFusionStore>) {
  const { h, Icon } = ui
  const { useEffect, useState } = React

  function useFusionState() {
    const [snap, setSnap] = useState(() => store.getSnapshot())
    useEffect(() => store.subscribe(() => setSnap(store.getSnapshot())), [])
    return snap
  }

  function listDealsSessionsFromHook(useSessions: any): any[] {
    const { ids, byId } = readAllSessions(useSessions)
    return ids
      .map((id) => byId[id])
      .filter((item) => item && item.projectionValues?.agentPreset === 'deals')
  }

  function listDealsSessionsWithMeta(useSessions: any, useWorkspaces: any): { dealsSessions: any[]; archivedIds: string[] } {
    const dealsSessions = listDealsSessionsFromHook(useSessions)
    const rawArchived = typeof useWorkspaces === 'function'
      ? useWorkspaces((w: any) => w?.archivedSessionIds)
      : undefined
    const archivedIds = Array.isArray(rawArchived) ? rawArchived.map(String) : []
    return { dealsSessions, archivedIds }
  }

  async function openFreshDealsSession(ctx: any, binding: any, prompt?: string) {
    const uiWorkspace = ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace
    const workspaces = ctx?.get?.('workspaces') ?? ctx?.workspaces
    const sessions = ctx?.get?.('sessions') ?? ctx?.sessions
    if (typeof sessions?.create === 'function' && binding?.expectedWorkspaceDir) {
      const items: any[] = workspaces?.list?.getSnapshot?.()?.items ?? []
      const normExpected = String(binding.expectedWorkspaceDir).replace(/\/+$/, '')
      let matched = items.find((ws: any) => String(ws?.path ?? '').replace(/\/+$/, '') === normExpected)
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
    if (uiWorkspace && binding) {
      const res = await launchDealsSession({ workspaces, uiWorkspace, binding, prompt, whenDraftExists: 'keep' })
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

  function openExistingSession(ctx: any, sessionId: string) {
    const uiWorkspace = ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace
    if (typeof uiWorkspace?.openSession === 'function') {
      uiWorkspace.openSession(sessionId)
      return true
    }
    return false
  }

  function registerSessionActionHoc(ctx: any, t: (key: string) => string) {
    return ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
      name: 'sidebar.session.action',
      id: 'deals-new-session',
    }, function DealsNewSessionAction(props: any) {
      const fusion = useFusionState()
      if (fusion.shellMode !== 'standalone') return props?.children ?? null
      const handleClick = (event: any) => {
        const uiWorkspace = ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace
        const workspaces = ctx?.get?.('workspaces') ?? ctx?.workspaces
        const binding = fusion.snapshot?.workspaceBinding ?? fusion.snapshotError?.workspaceBinding
        if (!uiWorkspace || typeof uiWorkspace.startSession !== 'function') return
        event?.preventDefault?.()
        event?.stopPropagation?.()
        if (binding?.expectedWorkspaceDir) {
          void launchDealsSession({ workspaces, uiWorkspace, binding }).then((res) => {
            if (!res.ok) uiWorkspace.startSession(undefined, { agentPreset: 'deals' })
          })
        } else {
          uiWorkspace.startSession(undefined, { agentPreset: 'deals' })
        }
      }
      return h('div', {
        className: 'dbt-new-session-guard',
        'data-deals-new-session-guard': 'standalone',
        'data-deals-new-session-label': t('fusionNewSessionAria'),
        onClickCapture: handleClick,
      }, props?.children ?? null)
    }))
  }

  function registerHeroBrandMark(ctx: any) {
    return ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
      name: 'conversation.hero.brand.mark',
      priority: -1,
    }, function DealsHeroBrandMark(props: any) {
      const fusion = useFusionState()
      if (fusion.shellMode !== 'standalone') return null
      return h(Icon, { name: 'book', size: props?.size ?? 34 })
    }))
  }

  function registerInputPlaceholder(ctx: any, ns: string) {
    return ctx.slots.inject('conversation.input.placeholder', () => ctx.slots.register({
      name: 'conversation.input.placeholder',
      locale: ns,
      priority: 10,
      select: (owner: any) => {
        const sessions = ctx?.get?.('sessions') ?? ctx?.sessions
        if (!sessions?.list?.getSnapshot) return null
        const byId = sessions.list.getSnapshot()?.byId
        const preset = owner?.sessionId ? byId?.[owner.sessionId]?.projectionValues?.agentPreset : undefined
        return preset === 'deals' ? true : null
      },
    }, function DealsInputPlaceholder(props: any) {
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      return translate('fusionPlaceholder')
    }))
  }

  function registerInputDock(ctx: any, ns: string, panelId: string) {
    return ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'deals-intent-dock',
      locale: ns,
      order: 10,
    }, function DealsInputDock(props: any) {
      // Unconditional top-level hooks (Rules of Hooks invariance across all state transitions)
      const fusion = useFusionState()
      const [manualAnchorId, setManualAnchorId] = useState('')
      const [dismissedAuto, setDismissedAuto] = useState(false)
      const summary = readSummary(props?.useSessions, props?.sessionId)
      const sessionSnap = typeof props?.useSession === 'function'
        ? props.useSession((s: any) => s)
        : undefined
      const hookDraft = typeof props?.useInput === 'function'
        ? props.useInput((s: any) => s?.draft)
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
      }, [draftText, dismissedAuto])

      useEffect(() => {
        if (!isDeals || !isBlank || !props?.sessionId || !seedPrompt) return
        if (typeof props?.inputActions?.setDraft !== 'function') return
        const text = store.consumePendingSeedPrompt(props.sessionId)
        if (text) props.inputActions.setDraft(text)
      }, [isDeals, isBlank, props?.sessionId, seedPrompt])

      if (!isDeals) return null

      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const liveSnapshot = fusion.snapshot
      if (!isBlank) {
        if (!liveSnapshot || liveSnapshot.ok === false || !isSessionDrifted(matter, liveSnapshot)) return null
        const sameDay = Boolean(matter?.lastAsOf && liveSnapshot.asOf && matter.lastAsOf === liveSnapshot.asOf)
        const driftHeading = sameDay
          ? `${translate('fusionDriftSameDay')} (${liveSnapshot.asOf}): `
          : `${translate('fusionDriftTitle')} (${matter.lastAsOf || '—'} → ${liveSnapshot.asOf ?? '—'}): `
        const followPrompt = sameDay
          ? `${matter.anchorLabel || matter.anchorId || ''}（${liveSnapshot.asOf} 底表文件已更新）：请按最新账本文件复算并对比与原结论的变化（保持历史消息不变）。`
          : `${matter.anchorLabel || matter.anchorId || ''}（新口径 ${liveSnapshot.asOf ?? ''}）：请按最新账本复算并对比与原 ${matter.lastAsOf || ''} 结论的变化（保持历史消息不变）。`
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

      const starters = buildStarterPrompts(snapshot)
      const figures = snapshot?.overview?.figures
      const dangerCount = Array.isArray(snapshot?.health?.attention) ? snapshot.health.attention.length : 0
      const rejectQuotes = Array.isArray(snapshot?.quotes?.quotes)
        ? snapshot.quotes.quotes.filter((q: any) => q.verdict === '不能接').length
        : 0

      return h('div', { className: 'dbt-intent-launcher', 'data-testid': 'deals-intent-launcher' },
        isEmpty
          ? h('div', { className: 'dbt-pulse-strip', 'data-testid': 'deals-launcher-coldstart' },
            h('strong', null, translate('fusionColdStartTitle')),
            h('span', null, ' · ', translate('fusionColdStartDesc')),
          )
          : h('div', { className: 'dbt-pulse-strip', 'data-testid': 'deals-launcher-pulse' },
            h('span', null, snapshot.quarter ?? '', ' ', translate('fusionPulseGap'), ' ',
              h('strong', { className: figures?.gapCents > 0 ? 'dbt-pulse-bad' : '' }, formatWanFromCents(figures?.gapCents ?? 0))),
            h('span', null, '·'),
            h('span', null, translate('fusionPulseDanger'), ' ',
              h('strong', { className: dangerCount > 0 ? 'dbt-pulse-bad' : '' }, String(dangerCount))),
            h('span', null, '·'),
            h('span', null, translate('fusionPulseQuotes'), ' ',
              h('strong', { className: rejectQuotes > 0 ? 'dbt-pulse-bad' : '' }, String(rejectQuotes))),
            h('span', null, '·'),
            h('button', {
              type: 'button',
              className: 'dbt-pulse-link',
              onClick: () => ctx?.layout?.selectPanel?.(panelId),
            }, translate('fusionPulseOpenHome'), ' →'),
          ),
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
          )
          : null,
        !isEmpty && anchorOptions.length > 0
          ? h('div', { className: 'dbt-anchor-row' },
            h('select', {
              className: 'dbt-anchor-select',
              value: manualAnchorId,
              'aria-label': translate('fusionAnchorPickPlaceholder'),
              onChange: (e: any) => {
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
              onClick: () => props?.inputActions?.setDraft?.('/deals-weekly 请按本周只读巡检口径，先调用 deals_scan，再给三问摘要和待拍板事项。'),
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
        !isEmpty && starters.length > 0
          ? h('div', { className: 'dbt-starter-grid' },
            starters.map((st) => h('button', {
              key: st.id,
              type: 'button',
              className: 'dbt-starter-card',
              onClick: () => props?.inputActions?.setDraft?.(st.prompt),
            },
              h('span', { className: 'dbt-starter-head' },
                st.eyebrow ? h('span', { className: 'dbt-starter-eyebrow', 'data-severity': st.severity }, st.eyebrow) : h('span', null),
                h('span', { className: 'dbt-starter-arrow', 'aria-hidden': true }, '↗'),
              ),
              h('span', { className: 'dbt-starter-title' }, st.title),
              st.sub ? h('span', { className: 'dbt-starter-sub' }, st.sub) : null,
            )),
          )
          : null,
        // DSH 0.3.0-rc.4 only mounts `conversation.composer.dock` for `variant === 'composer'`,
        // so blank Hero sessions render the matching ambient footnote inline here without duplication.
        h('div', { className: 'dbt-composer-dock-note', 'data-testid': 'deals-composer-dock' },
          isEmpty
            ? translate('fusionComposerFootNoData')
            : `${translate('fusionComposerFoot')} ${snapshot.asOf ?? ''} · ${snapshot.demo ? translate('fusionComposerFootDemo') : translate('fusionComposerFootLive')}`),
      )
    }))
  }

  function registerComposerDock(ctx: any, ns: string) {
    return ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
      name: 'conversation.composer.dock',
      id: 'deals-composer-dock',
      locale: ns,
      order: 10,
    }, function DealsComposerDock(props: any) {
      const fusion = useFusionState()
      const summary = readSummary(props?.useSessions, props?.sessionId)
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
    }))
  }

  function registerSessionHeaderAnchor(ctx: any, ns: string, panelId: string) {
    return ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
      name: 'conversation.session.header.actions',
      id: 'deals-anchor-capsule',
      locale: ns,
      order: 20,
    }, function DealsSessionHeaderAnchor(props: any) {
      const summary = readSummary(props?.useSessions, props?.sessionId)
      if (summary?.projectionValues?.agentPreset !== 'deals') return null
      const matter = summary?.projectionValues?.dealsMatter
      if (!matter || !matter.anchorId || matter.anchorType === 'none' || matter.anchorType === 'week') return null
      if (matter.evidenceRouteCompatible === false) return null
      const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
      const label = matter.anchorLabel || matter.anchorId
      return h('button', {
        type: 'button',
        className: 'dbt-header-anchor-capsule',
        'data-testid': 'deals-header-anchor-capsule',
        onClick: () => {
          store.setFocusAnchor(matter.anchorId)
          ctx?.layout?.selectPanel?.(panelId)
        },
      }, `${label} ↗ ${translate('fusionHeaderBack')}`)
    }))
  }

  function registerSessionPanelLedger(ctx: any, ns: string, panelId: string) {
    return ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
      name: 'conversation.session.panel.section',
      id: 'deals-ledger',
      order: 20,
      label: () => ctx.locale.bind(ns)('fusionPanelTitle'),
      locale: ns,
    }, function DealsSessionPanelLedger(props: any) {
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

      let kvs: { label: string; value: string }[] = [
        { label: translate('fusionPulseGap'), value: formatWanFromCents(snap.overview?.figures?.gapCents ?? 0) },
        { label: translate('fusionPulseDanger'), value: String((snap.health?.attention ?? []).length) },
        { label: translate('fusionPulseQuotes'), value: String((snap.quotes?.quotes ?? []).filter((q: any) => q.verdict === '不能接').length) },
        { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
      ]
      if (anchorId) {
        const q = (snap.quotes?.quotes ?? []).find((item: any) => item.quoteId === anchorId)
        const o = (snap.health?.opportunities ?? []).find((item: any) => item.opportunityId === anchorId)
        if (q) {
          kvs = [
            { label: q.quoteId, value: formatWanFromCents(q.inputs?.quoteAmountCents ?? 0) },
            { label: translate('quoteTrueMargin'), value: typeof q.trueMarginBps === 'number' ? formatBpsBig(BigInt(q.trueMarginBps)) : '—' },
            { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
            { label: translate('fusionPanelVerdict'), value: String(q.verdict ?? '—') },
          ]
        } else if (o) {
          kvs = [
            { label: o.opportunityId, value: formatWanFromCents(o.amountCents ?? 0) },
            { label: translate('fusionPanelHealth'), value: String(o.health?.label ?? '—') },
            { label: translate('fusionDigestAsOf'), value: String(snap.asOf ?? '—') },
            { label: translate('fusionPanelStage'), value: String(o.stage ?? '—') },
          ]
        }
      }
      const siblings = anchorId
        ? allSessions.ids
          .map((id) => allSessions.byId[id])
          .filter((s) => s && s.id !== props?.sessionId && s.projectionValues?.agentPreset === 'deals' && s.projectionValues?.dealsMatter?.anchorId === anchorId)
        : []

      return h('div', { className: 'dbt-panel-matter-card', 'data-testid': 'deals-session-panel-ledger' },
        matter?.anchorLabel ? h('strong', null, matter.anchorLabel) : null,
        h('div', { className: 'dbt-panel-kv-grid' },
          kvs.map((kv, i) => h('div', { key: `kv-${i}`, className: 'dbt-panel-kv-cell' },
            h('div', { className: 'dbt-tv-meta' }, kv.label),
            h('strong', null, kv.value),
          )),
        ),
        drifted ? h('div', { className: 'dbt-sb-drift-chip' }, translate('fusionPanelDrift')) : null,
        anchorId ? h('button', {
          type: 'button',
          className: 'dbt-btn',
          onClick: () => {
            store.setFocusAnchor(anchorId)
            ctx?.layout?.selectPanel?.(panelId)
          },
        }, translate('fusionPanelBackHome'), ' ↗') : null,
        anchorId ? h('div', { className: 'dbt-tv-meta' }, `${translate('fusionPanelSiblings')} (${siblings.length})`) : null,
        anchorId
          ? (siblings.length === 0
            ? h('div', { className: 'dbt-tv-meta' }, translate('fusionPanelNone'))
            : siblings.slice(0, 5).map((sib: any) => h('button', {
              key: sib.id,
              type: 'button',
              className: 'dbt-btn',
              style: { justifyContent: 'flex-start' },
              onClick: () => openExistingSession(ctx, sib.id),
            }, sib.displayTitle || sib.title || sib.id)))
          : h('div', { className: 'dbt-tv-meta' }, translate('fusionPanelUnanchoredHint')),
      )
    }))
  }

  function SmartRouterModal({ t, onLaunchPrompt, onOpenSession }: any) {
    const fusion = useFusionState()
    const rp = fusion.routerPrompt
    if (!rp) return null
    return h('div', {
      className: 'dbt-router-backdrop',
      'data-testid': 'deals-smart-router-modal',
      onClick: (e: any) => { if (e?.target === e?.currentTarget) store.setRouterPrompt(null) },
    },
      h('div', { className: 'dbt-router-card', role: 'dialog', 'aria-modal': true },
        h('strong', null, `${t('fusionRouterTitle')}: ${rp.anchorLabel}`),
        h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('fusionRouterDesc')),
        rp.autoParkedDraftId
          ? h('div', { className: 'dbt-anchor-pill', 'data-testid': 'deals-router-parked' }, t('fusionRouterParked'))
          : null,
        h('button', {
          type: 'button',
          className: 'dbt-router-opt primary',
          onClick: () => {
            const targetId = rp.existingSessionId
            store.setRouterPrompt(null)
            onOpenSession?.(targetId)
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

  function HomeActivityBar({ t, data, sessions, archivedIds = [], onOpenSession }: any) {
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
        h('strong', null, String(summary.activeCount)), ` ${t('fusionActivityActive')} · `,
        h('strong', null, String(summary.pendingCount)), ` ${t('fusionActivityPending')} · `,
        h('strong', null, String(summary.driftedCount)), ` ${t('fusionActivityDrifted')}`,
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

  function MatterReverseBadges({ t, anchorId, anchorLabel, data, sessions = [], archivedIds = [], onOpenSession }: any) {
    if (!anchorId || !Array.isArray(sessions) || sessions.length === 0) return null
    const archivedSet = new Set<string>(Array.isArray(archivedIds) ? archivedIds.map(String) : [])
    const matched = sessions
      .filter((s) => !archivedSet.has(s.id) && s.projectionValues?.dealsMatter?.anchorId === anchorId)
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
          })
        }
      },
    },
      `${matched.length} ${t('fusionBadgeLinked')}`,
      anyDrifted ? ` · ${t('fusionBadgeDrifted')}` : '',
      anyPending ? ` · ${t('fusionBadgePending')}` : '',
    )
  }

  function HomeQuickAskBar({ t, data, onLaunchPrompt }: any) {
    const [text, setText] = useState('')
    if (!data?.ok) return null
    const submit = () => {
      const trimmed = text.trim()
      if (!trimmed) return
      setText('')
      const detected = detectPasteAnchors(trimmed, data)
      const anchor = detected[0]
      void onLaunchPrompt?.(trimmed, anchor ? { anchorId: anchor.id, anchorLabel: anchor.label, autoParkedText: trimmed } : undefined)
    }
    return h('div', { className: 'dbt-quick-ask-bar', 'data-testid': 'deals-home-quick-ask' },
      h('input', {
        type: 'text',
        value: text,
        placeholder: t('fusionQuickAskPlaceholder'),
        onChange: (e: any) => setText(String(e?.target?.value ?? '')),
        onKeyDown: (e: any) => { if (e?.key === 'Enter') { e.preventDefault?.(); submit() } },
      }),
      h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: submit }, t('fusionQuickAskBtn')),
    )
  }

  function registerPanellistTrailing(ctx: any, ns: string, panelId: string) {
    return ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
      name: 'sidebar.panellist.trailing',
      id: panelId,
      order: 10,
      locale: ns,
    }, function DealsPanellistTrailing(props: any) {
      const fusion = useFusionState()
      const { dealsSessions, archivedIds } = listDealsSessionsWithMeta(props?.useSessions, props?.useWorkspaces)
      const activeDeals = dealsSessions.filter(isActiveDealsSession)
      if (activeDeals.length === 0) return null
      const archivedSet = new Set<string>(archivedIds)
      const summary = summarizeSessionActivity(
        activeDeals.map((s) => ({
          id: s.id,
          archived: archivedSet.has(s.id),
          running: s.running,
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
    }))
  }

  function registerSessionRowLeading(ctx: any, ns: string) {
    return ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register({
      name: 'sidebar.session.row.leading',
      id: 'deals-matter-glyph',
      order: 10,
      locale: ns,
    }, function DealsSessionRowLeading(props: any) {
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
    }))
  }

  function registerSessionRowTrailing(ctx: any, ns: string) {
    return ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
      name: 'sidebar.session.row.trailing',
      id: 'deals-matter-drift',
      order: 10,
      locale: ns,
    }, function DealsSessionRowTrailing(props: any) {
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
    }))
  }

  function registerSessionRowHover(ctx: any, ns: string) {
    return ctx.slots.inject('sidebar.session.row.hover', () => ctx.slots.register({
      name: 'sidebar.session.row.hover',
      id: 'deals-matter-digest',
      order: 10,
      locale: ns,
    }, function DealsSessionRowHover(props: any) {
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
      const closed = Boolean(snap && isAnchorClosedInSnapshot(matter.anchorId, snap))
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
    }))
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
