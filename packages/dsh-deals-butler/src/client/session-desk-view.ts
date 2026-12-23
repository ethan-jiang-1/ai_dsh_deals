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
import { buildHeroDecisionCards } from './cockpit-seams.ts'
import { formatCollectionRatio, formatDateTime, formatMoney, formatPct, formatWanOrMissing, safeIntOrNull } from './helpers.ts'

export const SESSION_DESK_VIEW_ID = 'deals-session-desk'

export function createSessionDeskView(
  React: any,
  ui: any,
  store: any,
  deps: {
    QuoteSandboxPanel: any
    DealCanvasPanel?: any
    OriginalContent: any
    PANEL_ID: string
  },
) {
  const { h, Badge, ConfidenceBadge, HealthBadge, VerdictBadge, Icon } = ui
  const { useEffect, useRef, useState } = React

  function useFusionState() {
    const [snap, setSnap] = useState(() => store.getSnapshot())
    useEffect(() => store.subscribe(() => setSnap(store.getSnapshot())), [])
    return snap
  }

  function readMatter(props: any, ctx: any): any {
    const sid = props?.sessionId
    if (typeof props?.useSessions === 'function') {
      return props.useSessions((s: any) => (sid ? (s?.byId?.[sid]?.projectionValues?.dealsMatter ?? null) : null))
    }
    const sessions = ctx?.get?.('sessions') ?? ctx?.sessions
    if (sessions?.list?.getSnapshot && sid) {
      return sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues?.dealsMatter ?? null
    }
    return null
  }

  function readCanvas(props: any, ctx: any): any {
    const sid = props?.sessionId
    if (typeof props?.useSessions === 'function') {
      return props.useSessions((s: any) => (sid ? (s?.byId?.[sid]?.projectionValues?.dealsCanvas ?? null) : null))
    }
    const sessions = ctx?.get?.('sessions') ?? ctx?.sessions
    if (sessions?.list?.getSnapshot && sid) {
      return sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues?.dealsCanvas ?? null
    }
    return null
  }

  function sendDraftAndReturnToChat(ctx: any, props: any, text: string) {
    const sid = props?.sessionId
    const conv = ctx?.get?.('conversation') ?? ctx?.conversation
    const sessions = ctx?.get?.('sessions') ?? ctx?.sessions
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
      try { props.openView('chat') } catch { /* noop */ }
    }
  }

  function resolveDeskTarget(snapshot: any, anchorId: string): {
    mode: 'overview' | 'quote' | 'deal' | 'collection'
    quote: any | null
    deal: any | null
    collection: any | null
  } {
    if (!snapshot || snapshot.ok === false || !anchorId || anchorId === 'overview') {
      return { mode: 'overview', quote: null, deal: null, collection: null }
    }
    const quotes: any[] = Array.isArray(snapshot.quotes?.quotes) ? snapshot.quotes.quotes : []
    const q = quotes.find((item) => item?.quoteId === anchorId) ?? null
    if (q) return { mode: 'quote', quote: q, deal: null, collection: null }

    const opps: any[] = Array.isArray(snapshot.health?.opportunities)
      ? snapshot.health.opportunities
      : [...(snapshot.health?.attention ?? []), ...(snapshot.health?.needsVerification ?? [])]
    const d = opps.find((item) => item?.opportunityId === anchorId) ?? null
    if (d) return { mode: 'deal', quote: null, deal: d, collection: null }

    const cols: any[] = Array.isArray(snapshot.overview?.collections?.items) ? snapshot.overview.collections.items : []
    const c = cols.find((item) => item?.contractId === anchorId) ?? null
    if (c) return { mode: 'collection', quote: null, deal: null, collection: c }

    return { mode: 'overview', quote: null, deal: null, collection: null }
  }

  function InlineEvidenceViewer({ t, item, asOf, quarter, scope, onClose }: any) {
    const [state, setState] = useState({ loading: false, data: null as any, error: null as string | null })
    const evidenceId = item?.evidenceId

    useEffect(() => {
      if (!evidenceId || typeof fetch !== 'function') return undefined
      const controller = new AbortController()
      setState({ loading: true, data: null, error: null })
      const params = new URLSearchParams()
      params.set('id', String(evidenceId))
      if (asOf) params.set('asOf', String(asOf))
      if (quarter) params.set('quarter', String(quarter))
      if (scope) params.set('scope', String(scope))
      fetch(`/deals-butler/evidence?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      })
        .then(async (res) => {
          let payload: any = null
          try { payload = await res.json() } catch { payload = null }
          if (!res.ok) throw new Error(payload?.message || `HTTP ${res.status}`)
          if (!payload || typeof payload !== 'object' || payload.ok !== true) {
            throw new Error(payload?.message || 'EVIDENCE_FAILED')
          }
          setState({ loading: false, data: payload, error: null })
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return
          setState({ loading: false, data: null, error: err instanceof Error ? err.message : String(err) })
        })
      return () => controller.abort()
    }, [evidenceId, asOf, quarter, scope])

    if (!item) return null
    return h('aside', { className: 'dbt-desk-evidence-card', 'data-testid': 'desk-inline-evidence' },
      h('div', { className: 'dbt-desk-card-head' },
        h('div', null,
          h('strong', null, t('evidence')),
          item.file ? h('span', { className: 'dbt-tv-meta', style: { marginLeft: 8 } }, `${item.file}${item.locator ? ` · ${item.locator}` : ''}`) : null,
        ),
        h('button', { type: 'button', className: 'dbt-btn dbt-btn-ghost', onClick: onClose }, t('close')),
      ),
      item.excerpt ? h('p', { className: 'dbt-evidence-excerpt' }, item.excerpt) : null,
      state.loading
        ? h('p', { className: 'dbt-detail-note' }, t('originalLoading'))
        : state.error
          ? (item.verified && /EVIDENCE_NOT_FOUND|当前快照里没有这条证据|404/.test(state.error)
            ? h('p', { className: 'dbt-detail-note' }, t('canvasAdHocEvidenceNote'))
            : h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`))
          : state.data
            ? h(deps.OriginalContent, { t, result: state.data })
            : null,
    )
  }

  function makeSessionDeskComponent(ctx: any, fallbackT: (key: string) => string) {
    return function DealsSessionDeskView(props: any) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const matter = readMatter(props, ctx)
      const canvasProj = readCanvas(props, ctx)
      const canvasEntries: any[] = Array.isArray(canvasProj?.entries) ? canvasProj.entries : []

      const focusCallId = props?.viewRequest?.view === SESSION_DESK_VIEW_ID
        && props?.viewRequest?.focus?.kind === 'tool-call'
        ? String(props.viewRequest.focus.callId ?? '')
        : ''
      const matchedFocusCanvas = focusCallId
        ? canvasEntries.find((e) => e?.callId === focusCallId) ?? null
        : null

      const t = typeof props?.t === 'function' ? props.t : fallbackT
      const snapshot = fusion.snapshot
      const hasSnapshot = Boolean(snapshot && snapshot.ok !== false)
      const initialAnchor = matchedFocusCanvas
        ? `canvas:${matchedFocusCanvas.callId}`
        : (!hasSnapshot && canvasEntries[0]
          ? `canvas:${canvasEntries[0].callId}`
          : (matter?.anchorId || fusion.focusAnchorId || (canvasEntries[0] ? `canvas:${canvasEntries[0].callId}` : 'overview')))
      const [selectedAnchorId, setSelectedAnchorId] = useState(initialAnchor)
      const [activeEvidence, setActiveEvidence] = useState(null as any)
      const focusLockedRef = useRef(Boolean(matchedFocusCanvas))
      const prevAnchorRef = useRef(matter?.anchorId || fusion.focusAnchorId || '')

      useEffect(() => {
        const nextAnchor = !hasSnapshot && canvasEntries[0]
          ? `canvas:${canvasEntries[0].callId}`
          : (matter?.anchorId || fusion.focusAnchorId || '')
        if (focusCallId) {
          if (matchedFocusCanvas) {
            focusLockedRef.current = true
            setSelectedAnchorId(`canvas:${matchedFocusCanvas.callId}`)
            setActiveEvidence(null)
          }
          prevAnchorRef.current = nextAnchor
          if (typeof props?.completeViewRequest === 'function') {
            try { props.completeViewRequest() } catch { /* noop */ }
          }
          return
        }
        // Keep the consumed viewRequest canvas focused until the session anchor
        // actually changes (BUG-202); clearing viewRequest must not revert it.
        const anchorChanged = Boolean(nextAnchor && nextAnchor !== prevAnchorRef.current)
        prevAnchorRef.current = nextAnchor
        if (focusLockedRef.current && !anchorChanged) return
        if (nextAnchor && nextAnchor !== selectedAnchorId) {
          focusLockedRef.current = false
          setSelectedAnchorId(nextAnchor)
          setActiveEvidence(null)
        }
      }, [focusCallId, matchedFocusCanvas?.callId, matter?.anchorId, fusion.focusAnchorId, hasSnapshot, canvasEntries[0]?.callId])

      const activeCanvas = selectedAnchorId.startsWith('canvas:')
        ? canvasEntries.find((e) => `canvas:${e.callId}` === selectedAnchorId) ?? (!hasSnapshot ? (canvasEntries[0] ?? null) : null)
        : (matchedFocusCanvas ?? (!hasSnapshot ? (canvasEntries[0] ?? null) : null))

      // Cold-start empty state (still allows rendering session-level dealsCanvas analyses!)
      if ((!snapshot || snapshot.ok === false) && !activeCanvas && canvasEntries.length === 0) {
        return h('div', {
          className: 'dbt-desk-root',
          style: { isolation: 'isolate' },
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

      const quotes: any[] = Array.isArray(snapshot?.quotes?.quotes) ? snapshot.quotes.quotes : []
      const attention: any[] = Array.isArray(snapshot?.health?.attention) ? snapshot.health.attention : []
      const flaggedDealCount = typeof snapshot?.health?.flaggedDealCount === 'number' ? snapshot.health.flaggedDealCount : attention.length
      const unverified: any[] = Array.isArray(snapshot?.health?.needsVerification) ? snapshot.health.needsVerification : []
      const collections: any[] = Array.isArray(snapshot?.overview?.collections?.items) ? snapshot.overview.collections.items : []
      const overdueCols = collections.filter((item) => item?.overdue === true)
      const figures = snapshot?.overview?.figures ?? {}
      const moneyOrMissing = (cents: any) => formatWanOrMissing(cents, t('confidence.missing'))
      const resolved = resolveDeskTarget(snapshot, selectedAnchorId)

      const switchItems: Array<{ id: string; label: string; kind: string }> = [
        ...(snapshot && snapshot.ok !== false ? [{ id: 'overview', label: t('deskTabOverview'), kind: 'overview' }] : []),
        ...canvasEntries.map((c) => ({ id: `canvas:${c.callId}`, label: `${c.title || c.dealId}`, kind: 'canvas' })),
        ...quotes.slice(0, 3).map((q) => ({ id: String(q.quoteId), label: `${q.customer || q.project || q.quoteId} · ${q.quoteId}`, kind: 'quote' })),
        ...attention.slice(0, 3).map((d) => ({ id: String(d.opportunityId), label: `${d.customer || d.name || d.opportunityId}`, kind: 'deal' })),
        ...overdueCols.slice(0, 2).map((c) => ({ id: String(c.contractId), label: `${c.customer || c.contractId} · ${t('overdue')}`, kind: 'collection' })),
      ]
      // Always keep the active/session anchor in the switcher so exactly one tab
      // carries aria-selected="true" and users can return to it after navigating (BUG-220).
      if (selectedAnchorId && selectedAnchorId !== 'overview' && !switchItems.some((item) => item.id === selectedAnchorId)) {
        const allOpps: any[] = Array.isArray(snapshot?.health?.opportunities) ? snapshot.health.opportunities : []
        const extraQuote = quotes.find((q) => String(q.quoteId) === selectedAnchorId)
        const extraDeal = allOpps.find((d) => String(d.opportunityId) === selectedAnchorId)
        const extraCol = overdueCols.find((c) => String(c.contractId) === selectedAnchorId)
          ?? collections.find((c) => String(c.contractId) === selectedAnchorId)
        if (extraQuote) {
          switchItems.push({ id: String(extraQuote.quoteId), label: `${extraQuote.customer || extraQuote.project || extraQuote.quoteId} · ${extraQuote.quoteId}`, kind: 'quote' })
        } else if (extraDeal) {
          switchItems.push({ id: String(extraDeal.opportunityId), label: `${extraDeal.customer || extraDeal.name || extraDeal.opportunityId}`, kind: 'deal' })
        } else if (extraCol) {
          switchItems.push({ id: String(extraCol.contractId), label: `${extraCol.customer || extraCol.contractId} · ${t('overdue')}`, kind: 'collection' })
        }
      }

      const pickAnchor = (id: string) => {
        focusLockedRef.current = false
        setSelectedAnchorId(id)
        setActiveEvidence(null)
      }

      const openEvidenceInline = (ev: any) => {
        if (!ev) return
        setActiveEvidence(ev)
      }

      const renderOverview = () => {
        const heroCards = buildHeroDecisionCards(snapshot, fusion.seamExtensions?.heroCardMetaByAnchor, t)
        const gapDeals: any[] = Array.isArray(snapshot?.overview?.gapCoverage?.deals) ? snapshot.overview.gapCoverage.deals : []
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
              h('strong', { className: `dbt-desk-kpi-val${overdueCols.length > 0 ? ' is-danger' : ''}` }, moneyOrMissing(snapshot.overview?.collections?.overdueCents)),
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
                  h('span', { className: 'dbt-starter-eyebrow', 'data-severity': card.severity }, `${card.badge} · ${card.anchorId}`),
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
                : h('div', { className: 'dbt-desk-list' }, overdueCols.map((c) => h('button', {
                  key: c.contractId,
                  type: 'button',
                  className: 'dbt-desk-list-row',
                  onClick: () => pickAnchor(String(c.contractId)),
                },
                  h('span', { className: 'dbt-desk-row-name' }, `${c.customer} · ${c.contractId}`),
                  h('span', { className: 'dbt-danger-text dbt-tabular', style: { fontWeight: 600 } }, `${formatMoney(c.outstandingCents)} · ${c.overdueDays ?? '—'}${t('fusionPreflightDays')}`),
                ))),
            ),
          ),
        )
      }

      const renderQuote = (quote: any) => {
        const must: any[] = Array.isArray(quote.mustNegotiate) ? quote.mustNegotiate : []
        const history = quote.historyDeviation
        const quotePrompt = `${quote.customer || quote.project}（${quote.quoteId}）决策研判：真实毛利 ${formatPct(quote.trueMarginBps)}（${quote.verdict}），请按只读口径给出谈判优先级与原文依据。`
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
                h('strong', { className: `dbt-desk-kpi-val${quote.verdict === '不能接' ? ' is-danger' : ''}` }, formatPct(quote.trueMarginBps)),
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

          h('div', { className: 'dbt-desk-card' },
            h(deps.QuoteSandboxPanel, {
              t,
              quote,
              quotes,
              onSelectQuote: pickAnchor,
              effectiveRules: snapshot.effectiveRules,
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
                (Array.isArray(quote.evidence) ? quote.evidence : []).map((ev: any, idx: number) => h('button', {
                  key: `${ev.evidenceId ?? idx}`,
                  type: 'button',
                  className: 'dbt-evidence-btn',
                  onClick: () => openEvidenceInline(ev),
                }, h(Icon, { name: 'doc', size: 12 }), `${ev.file ?? t('evidence')}${ev.locator ? ` · ${ev.locator}` : ''}`)),
              ),
            ),
          ),
        )
      }

      const renderDeal = (deal: any) => {
        const risks: any[] = Array.isArray(deal.risks) ? deal.risks : []
        const confirmedRisks = risks.filter((r) => r?.state === '已发现')
        const pendingRisks = risks.filter((r) => r?.state === '待核实')
        const cleanRisks = risks.filter((r) => r?.state !== '已发现' && r?.state !== '待核实')
        const dealPrompt = `${deal.name}（${deal.opportunityId}）决策研判：请按只读口径复核 ${confirmedRisks.length} 项已发现风险与 ${pendingRisks.length} 项待核实线索，并给出本周行动优先级。`

        const renderRiskRow = (r: any, idx: number) => h('div', { key: `${r.id}-${idx}`, className: 'dbt-desk-risk-card', 'data-state': r.state },
          h('div', { className: 'dbt-desk-card-head' },
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              h('strong', null, r.label),
              h(Badge, { tone: r.state === '已发现' ? 'danger' : (r.state === '待核实' ? 'warn' : 'success') }, r.state),
              r.confidence ? h(ConfidenceBadge, { value: r.confidence, t }) : null,
            ),
            Array.isArray(r.evidence) && r.evidence[0]
              ? h('button', {
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidenceInline(r.evidence[0]),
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

      const renderCollection = (col: any) => {
        const due = safeIntOrNull(col.dueCents)
        const received = safeIntOrNull(col.receivedCents)
        const outstanding = safeIntOrNull(col.outstandingCents)
        const { pct, label: pctLabel } = formatCollectionRatio(received, due)
        const overdueDaysLabel = col.overdueDays ?? '—'
        const colPrompt = `${col.customer}（${col.contractId}）回款跟进：应回 ${formatMoney(due)}、已回 ${formatMoney(received)}、未回 ${formatMoney(outstanding)}（逾期 ${overdueDaysLabel} 天），请按只读口径核对合同约定与近期沟通证据。`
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
              h('span', { className: 'dbt-desk-progress-fill', style: { width: `${pct ?? 0}%` } }),
            ),
            Array.isArray(col.evidence) && col.evidence.length > 0 ? h('div', { className: 'dbt-chip-row', style: { marginTop: 10 } },
              col.evidence.map((ev: any, idx: number) => h('button', {
                key: `${ev.evidenceId ?? idx}`,
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidenceInline(ev),
              }, h(Icon, { name: 'doc', size: 12 }), `${ev.file ?? t('evidence')}${ev.locator ? ` · ${ev.locator}` : ''}`)),
            ) : null,
          ),
        )
      }

      return h('div', {
        className: 'dbt-desk-root',
        style: { isolation: 'isolate' },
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
              const isSelected = activeCanvas
                ? item.id === `canvas:${activeCanvas.callId}`
                : ((resolved.mode === 'overview' && item.id === 'overview') || selectedAnchorId === item.id)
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
              activeCanvas && typeof deps.DealCanvasPanel === 'function'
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
              asOf: snapshot?.asOf ?? activeCanvas?.asOf ?? '',
              quarter: snapshot?.quarter ?? '',
              scope: activeCanvas && typeof deps.DealCanvasPanel === 'function' ? 'session' : undefined,
              onClose: () => setActiveEvidence(null),
            }) : null,
          ),
        ),
      )
    }
  }

  return { makeSessionDeskComponent }
}
