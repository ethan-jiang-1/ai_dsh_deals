/**
 * V10 Executive Shell Cockpit dock & optional DSH 0.3.0-rc.4 integrations:
 * - Dynamic standalone-only `conversation.input.permission` suppressor (double-guard with `ui-permission` disabled)
 * - Standalone `conversation.hero.frame` calm canvas wrapper
 * - Right-aligned borderless ghost `伴读台` button (`conversation.input.right`)
 * - Right-sidebar `deals-dossier` & `deals-sandbox` (`keepMounted: true`) + standalone `sidebar.right.tab.guide`
 * - Shared-only `settings.section` (`id: 'deals-butler'`, unmounted in standalone)
 * - Standalone `main` + `sidebar.panellist` V11 Scheme A frequency-tiered panels (`deals-ledger` order 10, `deals-rules` order 15, `deals-integrations` order 20) + `sidebar.panellist.trailing`
 * - Optional native services: `resources` (`dsh-resource://deals-ledger/current`), `inputTriggers` (`@` anchors),
 *   `shortcuts` (3 commands), `contextMenus` (2 session actions), and `commandUi` (`/deal` + 4 `+` menu entries).
 *
 * Strictly zero top-level React imports — initialized inside `factory(require)`.
 */
import { formatBpsBig, formatWanFromCents } from '../engine/quote-core.ts'
import { DEFAULT_RULES } from '../engine/rules-core.ts'
import { buildAnchorOptions } from '../engine/session-matter-core.ts'
import {
  buildCoverageCounts,
  buildHeroDecisionCards,
  buildLedgerSources,
  collectionInstallmentKey,
  formatAnchorDisplayId,
  type CockpitSeamExtensions,
  type LedgerSourceSummary,
  type SandboxPrefillParams,
} from './cockpit-seams.ts'
import {
  INTEGRATIONS_PANEL_ID,
  LEDGER_PANEL_ID,
  RULES_PANEL_ID,
  type ConnectorOverlayStore,
} from './connector-model.ts'
import { registerDealCommandUi } from './deal-command-ui.ts'
import {
  buildCollectionFollowupPrompt,
  buildDealRiskHandoffPrompt,
  buildWeeklyCheckinPrompt,
} from './handoff-prompts.ts'
import { formatCollectionRatio, formatCompactMoney, formatMoney, formatPct, friendlyFileTitle, safeIntOrNull } from './helpers.ts'
import { formatRiskLabelById, formatStructuredMessage } from './locales.ts'
import { collectSnapshotSources, resolveDisplayRulesSource, type SnapshotSourceEntry } from './snapshot-summary.ts'
import {
  SESSION_DESK_VIEW_ID,
  createSessionDeskView,
  promoteSessionDeskInspectionTarget,
  resolveCollectionInstallment,
} from './session-desk-view.ts'
import {
  collapseRightbar,
  createSharedOnlySlotController,
  createStandaloneSlotController,
  isRightbarExpanded,
  isRightbarMounted,
  openRightbarTab,
  replaceGuideTab,
  toggleRightbar,
} from './dsh-bridge.ts'
import {
  createRightbarNavigationHelper,
  insertDraftWithFeedback,
} from './interaction-primitives.ts'
import type { ClientComponent, ClientDocumentPortalLike, ClientEvidenceLike, ClientEventLike, ClientHostContextLike, ClientSidebarRightLike, ClientSnapshotLike, ClientTabInfoLike, HomeSnapshot, ReactLike, RenderFactorySlotFn, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { SessionStore } from './session-store/index.ts'
import { createStoreHook } from './store-hook.ts'
import type { DealCanvasMeta } from '../engine/deal-canvas-core.ts'
import type { DealCanvasEvidenceChip } from './deal-canvas-view.ts'
import type { UiPrimitives } from './helpers.ts'
import type { SandboxProps } from './sandbox-view.ts'
import { EVIDENCE_TAB_KIND } from './toolview.ts'

export const DOSSIER_TAB_ID = '@local/dsh-deals-butler/dossier'
export const DOSSIER_TAB_KIND = 'deals-dossier'
export const SANDBOX_TAB_ID = '@local/dsh-deals-butler/sandbox'
export const SANDBOX_TAB_KIND = 'deals-sandbox'
export const LEDGER_RESOURCE_PROTOCOL = 'deals-ledger'
export const LEDGER_RESOURCE_ADDRESS = 'dsh-resource://deals-ledger/current'

function toneOfPrimarySource(sources: readonly LedgerSourceSummary[]): string {
  const primary = sources[0]
  if (!primary) return 'missing'
  if (sources.some((s) => s.status === 'error')) return 'error'
  if (sources.some((s) => s.status === 'expired')) return 'warn'
  if (sources.some((s) => s.status === 'offline')) return 'offline'
  if (sources.some((s) => s.status === 'lag')) return 'lag'
  if (primary.status === 'missing') return 'missing'
  if (primary.status === 'demo') return 'demo'
  return 'live'
}

type DockRisk = UnknownRecord & Partial<HomeSnapshot['health']['opportunities'][number]['risks'][number]>
type DockDeal = UnknownRecord & Partial<HomeSnapshot['health']['opportunities'][number]> & {
  readonly archetypeId?: string
}
type DockQuote = UnknownRecord & Partial<HomeSnapshot['quotes']['quotes'][number]> & {
  readonly archetypeId?: string
}
type DockCollection = UnknownRecord & Partial<HomeSnapshot['overview']['collections']['items'][number]>
type DockSnapshot = UnknownRecord & Partial<Omit<HomeSnapshot, 'overview' | 'health' | 'quotes' | 'dealBoard' | 'effectiveRules' | 'archetypes'>> & {
  readonly ok?: boolean
  readonly workspaceBinding?: { readonly dataDir?: string }
  readonly effectiveRules?: { readonly quote?: Partial<HomeSnapshot['effectiveRules']['quote']> }
  readonly archetypes?: {
    readonly blueprints?: readonly { readonly id?: string; readonly code?: string; readonly slug?: string; readonly clauseRules?: readonly { readonly id?: string }[] }[]
  }
  readonly overview?: {
    readonly gapCents?: number | null
    readonly figures?: { readonly gapCents?: number | null }
    readonly collections?: {
      readonly overdueCents?: number | null
      readonly items?: readonly DockCollection[]
    }
  }
  readonly health?: {
    readonly flaggedDealCount?: number
    readonly attention?: readonly DockDeal[]
    readonly needsVerification?: readonly DockDeal[]
    readonly opportunities?: readonly DockDeal[]
  }
  readonly quotes?: { readonly quotes?: readonly DockQuote[] }
  readonly dealBoard?: {
    readonly deals?: readonly {
      readonly id?: string
      readonly sourceId?: string
      readonly quoteId?: string | null
      readonly alternateQuoteIds?: readonly string[]
      readonly archetypeId?: string
      readonly evidences?: readonly ClientEvidenceLike[]
    }[]
  }
}

type DockFusionStore = Pick<SessionStore, 'getSnapshot' | 'subscribe' | 'forceRefresh' | 'setFocusAnchor' | 'focusAnchorForSession' | 'rightbarSubViewForSession' | 'setSandboxPrefill' | 'consumeSandboxPrefill' | 'setPendingSeedPrompt'>
  & Partial<Pick<SessionStore, 'setRightbarSubView' | 'loadEvidence'>>



interface DockSlotProps extends UnknownRecord {
  readonly t?: TranslatorFn
  readonly wide?: boolean
  readonly hero?: boolean
  readonly children?: unknown
  readonly sessionId?: string
  readonly close?: () => void
  readonly useTabInfo?: () => ClientTabInfoLike
  readonly useDocumentPortal?: () => ClientDocumentPortalLike
  readonly renderFactorySlot?: RenderFactorySlotFn
  readonly input?: { readonly draft?: string }
  readonly inputActions?: { readonly setDraft?: (text: string) => void }
  readonly useSessions?: <R>(selector: (s: { readonly byId?: Readonly<Record<string, { readonly projectionValues?: { readonly agentPreset?: string; readonly dealsMatter?: { readonly anchorId?: string } | null } }>> }) => R) => R
  readonly useInput?: <R>(selector: (s: { readonly draft?: string }) => R) => R
}

export function createCockpitDock(
  React: ReactLike,
  ui: Pick<UiPrimitives, 'h' | 'Badge' | 'ConfidenceBadge' | 'HealthBadge' | 'VerdictBadge' | 'Icon' | 'Tooltip'>,
  store: DockFusionStore,
  deps: {
    QuoteSandboxPanel: ClientComponent<SandboxProps>
    DealCanvasPanel?: ClientComponent<{
      t: TranslatorFn
      meta: DealCanvasMeta
      density?: 'full' | 'toolview' | 'sidebar'
      onOpenEvidence?: (ev: DealCanvasEvidenceChip) => void
      onSendToChat?: (prompt: string) => void
    }>
    ConfigHubView?: ClientComponent<{ readonly t: TranslatorFn; readonly forcedTab?: 'sources' | 'rules' | 'advanced'; readonly renderFactorySlot?: RenderFactorySlotFn }>
    connectorStore?: Pick<ConnectorOverlayStore, 'getSnapshot' | 'subscribe'> & {
      readonly setConfigHubMounted?: (mounted: boolean) => void
      readonly resetTurnSources?: () => void
    }
    CustomizationStudio?: unknown
    OriginalContent: ClientComponent<{ t: TranslatorFn; result: UnknownRecord | null | undefined }>
    SNAPSHOT_URL: string
    PANEL_ID: string
    launchDealsSession?: unknown
  },
) {
  const { h, Badge, ConfidenceBadge, HealthBadge, VerdictBadge, Icon, Tooltip } = ui
  const { useEffect, useState } = React
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))
  const sessionDesk = createSessionDeskView(React, ui, store, {
    QuoteSandboxPanel: deps.QuoteSandboxPanel,
    DealCanvasPanel: deps.DealCanvasPanel,
    OriginalContent: deps.OriginalContent,
    PANEL_ID: deps.PANEL_ID,
  })
  const activeTimers = new Set<ReturnType<typeof setTimeout>>()
  const trackTimer = (fn: () => void, ms: number): (() => void) => {
    if (typeof setTimeout !== 'function') return () => {}
    const handle = setTimeout(() => {
      activeTimers.delete(handle)
      fn()
    }, ms)
    activeTimers.add(handle)
    return () => {
      clearTimeout(handle)
      activeTimers.delete(handle)
    }
  }
  const clearAllTimers = () => {
    for (const handle of activeTimers) clearTimeout(handle)
    activeTimers.clear()
  }

  const useFusionState = createStoreHook(React, store)

  function safeOpenRightTab(ctx: ClientHostContextLike | null | undefined, kind: string, opts?: { readonly replaceTab?: string; readonly preferNewPane?: boolean }): boolean {
    return openRightbarTab(ctx, kind, opts).ok
  }

  function safeToggleRightbar(ctx: ClientHostContextLike | null | undefined, fallbackKind = DOSSIER_TAB_KIND): boolean {
    return toggleRightbar(ctx, fallbackKind).ok
  }

  function readSessionPreset(props: DockSlotProps, ctx: ClientHostContextLike | null | undefined): string | undefined {
    const sid = props?.sessionId
    if (typeof props?.useSessions === 'function') {
      return props.useSessions((s) => (sid ? s?.byId?.[sid]?.projectionValues?.agentPreset : undefined))
    }
    const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as ClientHostContextLike['sessions']
    if (sessions?.list?.getSnapshot && sid) {
      const pv = sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues as { readonly agentPreset?: string } | undefined
      return pv?.agentPreset
    }
    return undefined
  }

  function readSessionMatter(props: DockSlotProps, ctx: ClientHostContextLike | null | undefined): { readonly anchorId?: string } | null {
    const sid = props?.sessionId
    if (typeof props?.useSessions === 'function') {
      return props.useSessions((s) => (sid ? (s?.byId?.[sid]?.projectionValues?.dealsMatter ?? null) : null))
    }
    const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as ClientHostContextLike['sessions']
    if (sessions?.list?.getSnapshot && sid) {
      const pv = sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues as { readonly dealsMatter?: { readonly anchorId?: string } | null } | undefined
      return pv?.dealsMatter ?? null
    }
    return null
  }

  /**
   * Dynamic standalone-only `conversation.input.permission` suppressor.
   * Registered ONLY while `shellMode === 'standalone'` and returns `null` so
   * native permission dropdown never appears (no dead readonly pill); backend
   * `defaultPreset: read-only` + `deals-guard` stay enforced.
   */
  function registerDynamicPermissionLock(ctx: ClientHostContextLike, ns: string) {
    return createStandaloneSlotController(store, () => {
      let localDispose: (() => void) | null = null
      const injectDispose = ctx.slots?.inject?.('conversation.input.permission', () => {
        localDispose = ctx.slots?.register?.({
          name: 'conversation.input.permission',
          priority: -1,
          locale: ns,
        }, function DealsReadOnlyPermissionSuppressor() {
          return null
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

  /** Calm ambient hero wrapper matching DSH PixelWhale contract: passthrough outside blank home. */
  function registerHeroFrame(ctx: ClientHostContextLike) {
    return ctx.slots?.inject?.('conversation.hero.frame', () => ctx.slots?.register?.({
      name: 'conversation.hero.frame',
      id: 'deals-hero-frame',
    }, function DealsHeroFrame(props: DockSlotProps) {
      const fusion = useFusionState()
      if (fusion.shellMode !== 'standalone' || props?.hero !== true) return props?.children ?? null
      return h('div', { className: 'dbt-hero-calm-frame', 'data-testid': 'deals-hero-calm-frame' },
        h('div', { className: 'dbt-hero-calm-bg', 'aria-hidden': true }),
        props?.children ?? null,
      )
    }) ?? (() => {}))
  }

  /**
   * V10 composer right control (`伴读台` borderless ghost toggle).
   * Duplicate `conversation.input.left` quick menu was retired and folded into
   * native `+` via `ctx.commandUi.register`.
   */
  function registerComposerControls(ctx: ClientHostContextLike, ns: string) {
    const d2 = ctx.slots?.inject?.('conversation.input.right', () => ctx.slots?.register?.({
      name: 'conversation.input.right',
      id: 'deals-companion-btn',
      locale: ns,
      order: 10,
    }, function DealsCompanionToggleButton(props: DockSlotProps) {
      const preset = readSessionPreset(props, ctx)
      const [expandedNow, setExpandedNow] = useState(() => {
        const sr = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as ClientSidebarRightLike | undefined
        return isRightbarExpanded(sr)
      })
      if (preset !== 'deals') return null
      const t = typeof props?.t === 'function' ? props.t : (k: string) => k
      const handleOpen = () => {
        const sr = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as ClientSidebarRightLike | undefined
        if (!isRightbarMounted(sr)) return
        if (isRightbarExpanded(sr)) {
          const res = collapseRightbar(ctx)
          if (res.ok) setExpandedNow(false)
        } else {
          const toggleSid = typeof props?.sessionId === 'string' && props.sessionId.trim() ? props.sessionId.trim() : undefined
          store.setRightbarSubView?.('ledger', toggleSid)
          const res = openRightbarTab(ctx, DOSSIER_TAB_KIND)
          if (res.ok) setExpandedNow(true)
        }
      }
      const companionBtn = h('button', {
        type: 'button',
        className: 'dbt-companion-btn',
        'data-testid': 'deals-companion-toggle-btn',
        'aria-expanded': expandedNow,
        onClick: handleOpen,
      },
        h(Icon, { name: 'sidebar', size: 13 }),
        t('companionToggleLabel'),
      )
      return Tooltip ? h(Tooltip, { content: t('dockCompanionTip'), placement: 'above', useDocumentPortal: props?.useDocumentPortal }, companionBtn) : companionBtn
    }) ?? (() => {}))

    return () => { d2?.() }
  }

  /** Seam #4: Right-sidebar `deals-dossier`, `deals-sandbox` (`keepMounted: true`), and standalone guide chain. */
  function registerCompanionTabs(ctx: ClientHostContextLike, ns: string, t: TranslatorFn) {
    if (typeof ctx?.effect === 'function') {
      ctx.effect(() => clearAllTimers, 'deals-butler: cockpit-dock timers')
    }
    function DealsDossierTab(props: DockSlotProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const matter = readSessionMatter(props, ctx)
      const [localAnchor, setLocalAnchor] = useState(null as string | null)
      const [selectedFile, setSelectedFile] = useState(null as string | null)
      const [draftFeedback, setDraftFeedback] = useState(null as { readonly tone: 'ok' | 'err' | 'conflict'; readonly message: string; readonly pendingText?: string } | null)
      const feedbackTimerRef = useRef<(() => void) | null>(null)
      const cancelFeedbackTimer = () => {
        feedbackTimerRef.current?.()
        feedbackTimerRef.current = null
      }
      useEffect(() => cancelFeedbackTimer, [])
      const navigateRightbar = createRightbarNavigationHelper(ctx, store)
      const translate = typeof props?.t === 'function' ? props.t : t
      const snapshot = fusion.snapshot
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
      const sessionFocusAnchorId = store.focusAnchorForSession(sessionId)
      const derivedAnchor = matter?.anchorId || sessionFocusAnchorId || 'overview'
      const anchorId = localAnchor !== null ? localAnchor : derivedAnchor
      const activeSubView: 'ledger' | 'files' = store.rightbarSubViewForSession(sessionId) === 'files' ? 'files' : 'ledger'
      const sr = ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight

      useEffect(() => {
        setLocalAnchor(null)
        setSelectedFile(null)
        setDraftFeedback(null)
      }, [sessionId])

      useEffect(() => {
        setSelectedFile(null)
      }, [derivedAnchor])

      useEffect(() => {
        if (sessionFocusAnchorId) setLocalAnchor(null)
      }, [sessionFocusAnchorId])

      if (!snapshot || snapshot.ok === false) {
        return h('div', { className: 'dbt-dossier dbt-rb-scroll-pane', 'data-testid': 'deals-dossier-tab' },
          h('strong', null, translate('dossierTitle')),
          h('p', { className: 'dbt-detail-note' }, translate('emptyCopy')),
        )
      }

      const attention: readonly DockDeal[] = Array.isArray(snapshot.health?.attention) ? (snapshot.health.attention as readonly DockDeal[]) : []
      const unverified: readonly DockDeal[] = Array.isArray(snapshot.health?.needsVerification) ? (snapshot.health.needsVerification as readonly DockDeal[]) : []
      const allDeals: readonly DockDeal[] = Array.isArray(snapshot.health?.opportunities)
        ? snapshot.health.opportunities
        : [...attention, ...unverified]
      const quotes: readonly DockQuote[] = Array.isArray(snapshot.quotes?.quotes) ? snapshot.quotes.quotes : []
      const collections: readonly DockCollection[] = Array.isArray(snapshot.overview?.collections?.items) ? snapshot.overview.collections.items : []
      const indexedCollections = collections.map((item, idx) => ({ item, idx, key: collectionInstallmentKey(item, idx) }))
      const overdueCols = indexedCollections.filter(({ item }) => item?.overdue === true)
      const deal = anchorId && anchorId !== 'overview' ? (allDeals.find((d) => d?.opportunityId === anchorId) ?? null) : null
      const quote = anchorId && anchorId !== 'overview' ? (quotes.find((q) => q?.quoteId === anchorId) ?? null) : null
      const resolvedCollection = anchorId && anchorId !== 'overview' ? resolveCollectionInstallment(collections, anchorId) : null
      const collection = resolvedCollection?.item ?? null
      const collectionKey = resolvedCollection?.key ?? null
      const reconnectHook = anchorId && anchorId !== 'overview'
        ? (fusion.seamExtensions?.dossierReconnectByAnchor?.[anchorId]
          ?? (collection?.contractId ? fusion.seamExtensions?.dossierReconnectByAnchor?.[collection.contractId] : null))
        : null

      const collectedSources = collectSnapshotSources(snapshot)
      const businessTables = collectedSources.tables.filter((e) => !/(?:^|[\\/])(?:AGENTS|CLAUDE|README)\.md$/i.test(e.file))
      const businessDocs = [...collectedSources.docs, ...collectedSources.snapshots].filter((e) => !/(?:^|[\\/])(?:AGENTS|CLAUDE|README)\.md$/i.test(e.file))
      const totalBusinessFiles = businessTables.length + businessDocs.length

      const isEnDossier = translate('archLocale') === 'en'
      const blueprints: readonly { readonly id?: string; readonly code?: string; readonly slug?: string; readonly clauseRules?: readonly { readonly id?: string }[] }[] =
        Array.isArray(snapshot.archetypes?.blueprints) ? snapshot.archetypes.blueprints : []
      const boardDeals: readonly { readonly id?: string; readonly sourceId?: string; readonly quoteId?: string | null; readonly alternateQuoteIds?: readonly string[]; readonly archetypeId?: string }[] =
        Array.isArray(snapshot.dealBoard?.deals) ? snapshot.dealBoard.deals : []
      const resolveDealArchetypeId = (d: DockDeal): string | undefined => {
        if (typeof d.archetypeId === 'string' && d.archetypeId.trim() !== '') return d.archetypeId.trim()
        const oppId = typeof d.opportunityId === 'string' ? d.opportunityId : ''
        if (!oppId) return undefined
        const match = boardDeals.find((item) => item.sourceId === oppId || item.id === oppId)
        return typeof match?.archetypeId === 'string' && match.archetypeId.trim() !== '' ? match.archetypeId.trim() : undefined
      }
      const resolveQuoteArchetypeId = (q: DockQuote): string | undefined => {
        if (typeof q.archetypeId === 'string' && q.archetypeId.trim() !== '') return q.archetypeId.trim()
        const qid = typeof q.quoteId === 'string' ? q.quoteId : ''
        if (!qid) return undefined
        const match = boardDeals.find((item) => item.quoteId === qid || (Array.isArray(item.alternateQuoteIds) && item.alternateQuoteIds.includes(qid)))
        return typeof match?.archetypeId === 'string' && match.archetypeId.trim() !== '' ? match.archetypeId.trim() : undefined
      }
      const resolveBlueprint = (archId?: string) => {
        if (archId && archId.trim() !== '') {
          const hit = blueprints.find((b) => b.id === archId.trim())
          if (hit) return hit
        }
        return blueprints.find((b) => b.id === 'fixed-delivery') ?? blueprints[0] ?? null
      }

      const openEvidence = (ev: ClientEvidenceLike | null | undefined) => {
        const srTyped = sr as ClientSidebarRightLike | undefined
        if (!ev?.evidenceId || typeof srTyped?.openContent !== 'function') return
        srTyped.openContent(EVIDENCE_TAB_KIND, {
          evidenceId: ev.evidenceId,
          asOf: snapshot.asOf,
          quarter: snapshot.quarter,
          file: ev.file,
          locator: ev.locator,
          excerpt: ev.excerpt,
          workspaceDir: snapshot.dataDir ?? snapshot.workspaceBinding?.dataDir,
        }, { key: ev.evidenceId })
      }

      const insertChatDraft = (text: string, mode: 'safe' | 'append' | 'replace' = 'safe') => {
        cancelFeedbackTimer()
        const res = insertDraftWithFeedback(ctx, store, {
          sessionId: props?.sessionId,
          text,
          mode,
        })
        if (res.status === 'conflict') {
          setDraftFeedback({ tone: 'conflict', message: translate('draftConflictMsg'), pendingText: text })
          return
        }
        if (res.status === 'inserted' || res.status === 'appended' || res.status === 'queued') {
          const msgKey = res.status === 'appended' ? 'draftAppended' : (res.status === 'queued' ? 'draftQueued' : 'draftInserted')
          setDraftFeedback({ tone: 'ok', message: translate(msgKey) })
          feedbackTimerRef.current = trackTimer(() => {
            feedbackTimerRef.current = null
            setDraftFeedback(null)
          }, 2400)
          return
        }
        setDraftFeedback({ tone: 'err', message: res.error ?? 'ERROR' })
      }

      const switcherOptions: Array<{ id: string; label: string }> = [
        { id: 'overview', label: translate('dossierBackOverview') },
        ...quotes.slice(0, 3).map((q) => ({ id: String(q.quoteId), label: String(q.quoteId) })),
        ...attention.slice(0, 3).map((d) => ({ id: String(d.opportunityId), label: String(d.customer || d.name || d.opportunityId).slice(0, 6) })),
        ...overdueCols.slice(0, 2).map(({ item: c, key }) => ({
          id: key,
          label: c.dueDate ? `${formatAnchorDisplayId(c.contractId)} · ${c.dueDate}` : formatAnchorDisplayId(c.contractId),
        })),
      ]
      if (collectionKey && collection && !switcherOptions.some((opt) => opt.id === collectionKey)) {
        switcherOptions.push({
          id: collectionKey,
          label: collection.dueDate ? `${formatAnchorDisplayId(collection.contractId)} · ${collection.dueDate}` : formatAnchorDisplayId(collection.contractId),
        })
      }

      const renderSwitcher = () => h('div', { className: 'dbt-dossier-switcher' },
        switcherOptions.map((opt) => {
          const active = (opt.id === 'overview' && !deal && !quote && !collection)
            || (collectionKey ? opt.id === collectionKey : anchorId === opt.id)
          const chip = h('button', {
            key: opt.id,
            type: 'button',
            className: `dbt-dossier-chip${active ? ' is-active' : ''}`,
            onClick: () => setLocalAnchor(opt.id),
          }, opt.label)
          return Tooltip ? h(Tooltip, { key: opt.id, content: opt.label, placement: 'below' }, chip) : chip
        }),
      )

      const localizeRiskState = (risk: DockRisk): string => {
        if (risk.stateCode === 'flagged') return translate('confidence.confirmed')
        if (risk.stateCode === 'unverified') return translate('needsVerification')
        return isEnDossier ? translate('deskCleanChecks') : String(risk.state ?? '—')
      }

      const formatExecAmt = (cents: number | null | undefined): string => {
        if (cents === null || cents === undefined || !Number.isSafeInteger(cents)) return translate('confidence.missing')
        return Math.abs(cents) >= 10_000_000
          ? formatCompactMoney(cents, translate('confidence.missing'), isEnDossier ? 'en' : 'zh')
          : formatMoney(cents)
      }

      const renderDealBody = (d: DockDeal) => {
        const risks: readonly DockRisk[] = Array.isArray(d.risks) ? d.risks : []
        const confirmed = risks.filter((r) => r?.stateCode === 'flagged')
        const pending = risks.filter((r) => r?.stateCode === 'unverified')
        const clean = risks.filter((r) => r?.stateCode !== 'flagged' && r?.stateCode !== 'unverified')
        const bp = resolveBlueprint(resolveDealArchetypeId(d))
        const renderRow = (r: DockRisk, idx: number) => {
          const displayLabel = formatRiskLabelById(r.id, String(r.label ?? ''), translate)
          const localizedDetail = r.detailMessage ? (formatStructuredMessage(r.detailMessage as Parameters<typeof formatStructuredMessage>[0], translate) || r.detail) : r.detail
          return h('div', { key: `${r.id}-${idx}`, className: 'dbt-dossier-risk-row' },
          h('div', { className: 'dbt-dossier-risk-top' },
            h('span', { className: 'dbt-dossier-risk-label' }, displayLabel),
            h(Badge, { tone: r.stateCode === 'flagged' ? 'danger' : (r.stateCode === 'unverified' ? 'warn' : 'success') },
              isEnDossier ? localizeRiskState(r) : r.state),
          ),
          localizedDetail ? h('p', { className: 'dbt-dossier-risk-detail' }, localizedDetail) : null,
          h('div', { className: 'dbt-dossier-risk-actions' },
            r.stateCode === 'unverified' && reconnectHook
              ? h('button', {
                type: 'button',
                className: 'dbt-pulse-link',
                'data-testid': 'dossier-reconnect-btn',
                onClick: reconnectHook.onReconnect,
              }, reconnectHook.actionLabel)
              : null,
            Array.isArray(r.evidence) && r.evidence[0]
              ? h('button', {
                type: 'button',
                className: 'dbt-evidence-btn',
                onClick: () => openEvidence(r.evidence?.[0]),
              }, h(Icon, { name: 'doc', size: 11 }), translate('openOriginal'))
              : null,
          ),
        )
        }
        return h('div', { className: 'dbt-dossier-body' },
          bp ? h('div', { className: 'dbt-dossier-id-bar' },
            h('code', { className: 'dbt-canonical-id' }, bp.slug || `${bp.code}-${bp.id}`),
          ) : null,
          h('div', { className: 'dbt-dossier-kpi-pair dbt-tabular' },
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('amount')),
              h('strong', null, formatExecAmt(d.amountCents)),
            ),
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('stage')),
              h('strong', null, String(d.stage ?? '—')),
            ),
          ),
          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
            h(HealthBadge, { value: d.health?.label, t: translate }),
          ),
          confirmed.length > 0 ? h('div', { className: 'dbt-dossier-risks' },
            h('div', { className: 'dbt-detail-title' }, `${translate('attention')} (${confirmed.length})`),
            confirmed.map(renderRow),
          ) : null,
          pending.length > 0 ? h('div', { className: 'dbt-dossier-risks' },
            h('div', { className: 'dbt-detail-title' }, `${translate('needsVerification')} (${pending.length})`),
            pending.map(renderRow),
          ) : null,
          clean.length > 0 ? h('details', { className: 'dbt-subdetails' },
            h('summary', null,
              h('span', null, `${translate('deskCleanChecks')} (${clean.length})`),
              h(Icon, { name: 'chevron', size: 13 }),
            ),
            h('div', { className: 'dbt-dossier-risks', style: { marginTop: 8 } }, clean.map(renderRow)),
          ) : null,
        )
      }

      const clausePrefixForBlueprint = (bp: { readonly id?: string; readonly clauseRules?: readonly { readonly id?: string }[] } | null): string => {
        const firstId = bp?.clauseRules?.find((c) => typeof c.id === 'string' && c.id.includes('.'))?.id
        if (firstId) return firstId.split('.')[0]!
        const bpId = typeof bp?.id === 'string' ? bp.id : ''
        // Canonical DEAL_ARCHETYPE_IDS from src/engine/deal-economics-core.ts.
        if (bpId === 'recurring-saas') return 'saas'
        if (bpId === 'time-material') return 'tm'
        if (bpId === 'milestone-mfg') return 'mfg'
        if (bpId === 'trade-epc') return 'trade'
        if (bpId === 'composite') return 'composite'
        if (bpId === 'general-fallback') return 'general'
        return 'fixed'
      }

      const mapClauseId = (item: { readonly key?: string } | null | undefined, bp: { readonly id?: string; readonly clauseRules?: readonly { readonly id?: string }[] } | null): string => {
        const rawKey = String(item?.key ?? '').toLowerCase()
        if (rawKey.includes('.')) return rawKey
        const rules = Array.isArray(bp?.clauseRules) ? bp.clauseRules : []
        const byPrefix = rules.find((c) => {
          const cid = String(c.id ?? '').toLowerCase()
          return (rawKey.includes('advance') || rawKey.includes('pay')) && cid.endsWith('.payment')
            || rawKey.includes('warrant') && cid.endsWith('.warranty')
            || (rawKey.includes('margin') || rawKey.includes('price') || rawKey.includes('floor')) && cid.endsWith('.price')
            || rawKey.includes('scope') && cid.endsWith('.scope')
            || (rawKey.includes('fund') || rawKey.includes('term') || rawKey.includes('days')) && cid.endsWith('.terms')
        })
        if (byPrefix?.id) return String(byPrefix.id)
        const prefix = clausePrefixForBlueprint(bp)
        if (rawKey.includes('advance') || rawKey.includes('pay')) return `${prefix}.payment`
        if (rawKey.includes('warrant')) return `${prefix}.warranty`
        if (rawKey.includes('margin') || rawKey.includes('price') || rawKey.includes('floor')) return `${prefix}.price`
        if (rawKey.includes('scope')) return `${prefix}.scope`
        return `${prefix}.terms`
      }

      const renderQuoteBody = (q: DockQuote) => {
        const must: readonly { readonly key?: string; readonly label?: string; readonly demand?: string }[] = Array.isArray(q.mustNegotiate) ? q.mustNegotiate : []
        const bp = resolveBlueprint(resolveQuoteArchetypeId(q))
        const qr = q.quoteRules ?? snapshot.effectiveRules?.quote ?? DEFAULT_RULES.quote
        const advBps = typeof q.inputs?.advanceRatioBps === 'number' ? q.inputs.advanceRatioBps : null
        const minAdvBps = typeof qr?.minAdvanceRatioBps === 'number' ? qr.minAdvanceRatioBps : DEFAULT_RULES.quote.minAdvanceRatioBps
        const warYears = typeof q.inputs?.warrantyYears === 'number' ? q.inputs.warrantyYears : null
        const maxWarYears = typeof qr?.maxStandardWarrantyYears === 'number' ? qr.maxStandardWarrantyYears : DEFAULT_RULES.quote.maxStandardWarrantyYears
        const fundDays = typeof q.inputs?.fundingDays === 'number' ? q.inputs.fundingDays : null
        const alertDays = typeof qr?.fundingDaysAlert === 'number' ? qr.fundingDaysAlert : DEFAULT_RULES.quote.fundingDaysAlert
        const origCents = typeof q.inputs?.quoteAmountCents === 'number' ? q.inputs.quoteAmountCents : null
        const floorCents = typeof q.floorPriceCents === 'number' ? q.floorPriceCents : null
        const shortfallCents = origCents !== null && floorCents !== null && floorCents > origCents ? floorCents - origCents : null

        return h('div', { className: 'dbt-dossier-body' },
          bp ? h('div', { className: 'dbt-dossier-id-bar' },
            h('code', { className: 'dbt-canonical-id' }, bp.slug || `${bp.code}-${bp.id}`),
            h(VerdictBadge, { value: q.verdict, t: translate }),
            h(ConfidenceBadge, { value: q.confidence, t: translate }),
          ) : h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
            h(VerdictBadge, { value: q.verdict, t: translate }),
            h(ConfidenceBadge, { value: q.confidence, t: translate }),
          ),
          h('div', { className: 'dbt-dossier-kpi-pair dbt-tabular' },
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('quoteTrueMargin')),
              h('strong', { className: q.verdictCode === 'reject' ? 'dbt-danger-text' : undefined }, (() => {
                const rawMargin = q.trueMarginBps
                return formatBpsBig(rawMargin === null || rawMargin === undefined ? null : BigInt(rawMargin))
              })()),
              h('span', { className: 'dbt-tv-meta' }, `${translate('quoteFloorMargin')} ${formatPct(q.floorMarginBps)}`),
            ),
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('quoteFloorPrice')),
              h('strong', null, formatExecAmt(floorCents)),
              origCents !== null ? h('span', { className: 'dbt-tv-meta' },
                `${translate('dossierOrigPrefix')} ${formatExecAmt(origCents)}${shortfallCents !== null ? ` · ${translate('dossierShortfallPrefix')} ${formatExecAmt(shortfallCents)}` : ''}`) : null,
            ),
          ),
          h('div', { className: 'dbt-dossier-terms-grid dbt-tabular', 'data-testid': 'dossier-term-benchmarks' },
            h('div', { className: `dbt-dossier-term-cell${advBps !== null && advBps < minAdvBps ? ' is-warn' : ''}` },
              h('span', { className: 'dbt-cov-label' }, translate('dossierTermAdvance')),
              h('strong', null, advBps !== null ? formatPct(advBps) : '—'),
              h('span', { className: 'dbt-tv-meta' }, `${translate('dossierTermAdvanceReq')} ${formatPct(minAdvBps)}`),
            ),
            h('div', { className: `dbt-dossier-term-cell${warYears !== null && warYears > maxWarYears ? ' is-warn' : ''}` },
              h('span', { className: 'dbt-cov-label' }, translate('dossierTermWarranty')),
              h('strong', null, warYears !== null ? `${warYears}${translate('fusionPreflightYears')}` : '—'),
              h('span', { className: 'dbt-tv-meta' }, `${translate('dossierTermWarrantyCap')} ${maxWarYears}${translate('fusionPreflightYears')}`),
            ),
            h('div', { className: `dbt-dossier-term-cell${fundDays !== null && fundDays > alertDays ? ' is-warn' : ''}` },
              h('span', { className: 'dbt-cov-label' }, translate('dossierTermFunding')),
              h('strong', null, fundDays !== null ? `${fundDays}${translate('fusionPreflightDays')}` : '—'),
              h('span', { className: 'dbt-tv-meta' }, `${translate('dossierTermFundingWarn')} ${alertDays}${translate('fusionPreflightDays')}`),
            ),
          ),
          must.length > 0 ? h('div', { className: 'dbt-dossier-risks' },
            h('div', { className: 'dbt-detail-title' }, `${translate('mustNegotiate')} (${must.length})`),
            must.map((item, idx) => {
              const clauseId = mapClauseId(item, bp)
              return h('div', { key: item.key ?? idx, className: 'dbt-dossier-risk-row' },
                h('div', { className: 'dbt-dossier-risk-top' },
                  h('strong', { style: { fontSize: 12 } }, item.label),
                  h('code', { className: 'dbt-canonical-id' }, clauseId),
                ),
                h('p', { className: 'dbt-dossier-risk-detail' }, item.demand),
              )
            }),
          ) : null,
          h('div', { className: 'dbt-dossier-quick-asks' },
            h('div', { className: 'dbt-detail-title' }, translate('dossierQuickAskHeading')),
            h('div', { className: 'dbt-chip-row' },
              h('button', {
                type: 'button',
                className: 'dbt-dossier-chip',
                onClick: () => insertChatDraft(`${q.customer || q.project} (${q.quoteId}): ${translate('dossierQuickAskPrice')}`),
              }, translate('dossierQuickAskPrice')),
              h('button', {
                type: 'button',
                className: 'dbt-dossier-chip',
                onClick: () => insertChatDraft(`${q.customer || q.project} (${q.quoteId}): ${translate('dossierQuickAskReply')}`),
              }, translate('dossierQuickAskReply')),
              h('button', {
                type: 'button',
                className: 'dbt-dossier-chip',
                onClick: () => insertChatDraft(`${q.customer || q.project} (${q.quoteId}): ${translate('dossierQuickAskTerms')}`),
              }, translate('dossierQuickAskTerms')),
            ),
          ),
        )
      }

      const renderCollectionBody = (c: DockCollection) => {
        const due = safeIntOrNull(c.dueCents)
        const received = safeIntOrNull(c.receivedCents)
        const outstanding = safeIntOrNull(c.outstandingCents)
        const { pct, label: pctLabel } = formatCollectionRatio(received, due)
        const overdueDaysLabel = c.overdueDays ?? '—'
        return h('div', { className: 'dbt-dossier-body' },
          h('div', { className: 'dbt-dossier-kpi-pair dbt-tabular' },
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('outstanding')),
              h('strong', { className: c.overdue ? 'dbt-danger-text' : undefined }, formatExecAmt(outstanding)),
            ),
            h('div', { className: 'dbt-dossier-kv-card' },
              h('span', { className: 'dbt-cov-label' }, translate('due')),
              h('strong', null, formatExecAmt(due)),
            ),
          ),
          h('div', { className: 'dbt-desk-progress' },
            pct === null ? null : h('span', { className: 'dbt-desk-progress-fill', style: { width: `${pct}%` } }),
          ),
          h('div', { className: 'dbt-dossier-kv dbt-tabular' },
            h('span', null, translate('received')),
            h('strong', null, `${formatExecAmt(received)} (${pctLabel})`),
            h('span', null, translate('overdue')),
            h('strong', { className: c.overdue ? 'dbt-danger-text' : undefined }, c.overdue ? `${overdueDaysLabel} ${translate('overdueDays')}` : '—'),
          ),
        )
      }

      const renderOverviewBody = () => h('div', { className: 'dbt-dossier-body' },
        h('div', { className: 'dbt-dossier-kpi-pair dbt-tabular' },
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseGap')),
            h('strong', { className: typeof snapshot.overview?.figures?.gapCents === 'number' && snapshot.overview.figures.gapCents > 0 ? 'dbt-danger-text' : undefined }, (() => {
              const rawGap = snapshot.overview?.figures?.gapCents ?? snapshot.overview?.gapCents
              return formatExecAmt(rawGap)
            })()),
          ),
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseDanger')),
            h('strong', null, String(typeof snapshot.health?.flaggedDealCount === 'number' ? snapshot.health.flaggedDealCount : attention.length)),
          ),
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseQuotes')),
            h('strong', { className: quotes.some((q) => q.verdictCode === 'reject') ? 'dbt-danger-text' : undefined },
              String(quotes.filter((q) => q.verdictCode === 'reject').length)),
          ),
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('overdue')),
            h('strong', { className: overdueCols.length > 0 ? 'dbt-danger-text' : undefined },
              formatExecAmt(snapshot.overview?.collections?.overdueCents)),
          ),
        ),
        quotes.length > 0 ? h('div', { className: 'dbt-dossier-group' },
          h('div', { className: 'dbt-detail-title' }, translate('dossierOverviewQuotes')),
          quotes.slice(0, 3).map((q) => h('button', {
            key: q.quoteId,
            type: 'button',
            className: 'dbt-dossier-list-btn',
            onClick: () => setLocalAnchor(String(q.quoteId)),
          },
            h('span', null, `${q.customer || q.project} · ${q.quoteId}`),
            h('strong', { className: q.verdictCode === 'reject' ? 'dbt-danger-text dbt-tabular' : 'dbt-tabular' }, formatPct(q.trueMarginBps)),
          )),
        ) : null,
        attention.length > 0 ? h('div', { className: 'dbt-dossier-group' },
          h('div', { className: 'dbt-detail-title' }, translate('dossierOverviewDeals')),
          attention.slice(0, 3).map((d) => h('button', {
            key: d.opportunityId,
            type: 'button',
            className: 'dbt-dossier-list-btn',
            onClick: () => setLocalAnchor(String(d.opportunityId)),
          },
            h('span', null, `${d.name}`),
            h('strong', { className: 'dbt-tabular' }, formatExecAmt(d.amountCents)),
          )),
        ) : null,
        overdueCols.length > 0 ? h('div', { className: 'dbt-dossier-group' },
          h('div', { className: 'dbt-detail-title' }, translate('dossierOverviewOverdue')),
          overdueCols.slice(0, 3).map(({ item: c, key }) => h('button', {
            key,
            type: 'button',
            className: 'dbt-dossier-list-btn',
            onClick: () => setLocalAnchor(key),
          },
            h('span', null, `${c.customer} · ${formatAnchorDisplayId(c.contractId)}${c.dueDate ? ` · ${c.dueDate}` : ''}`),
            h('strong', { className: 'dbt-danger-text dbt-tabular' }, formatExecAmt(c.outstandingCents)),
          )),
        ) : null,
        reconnectHook
          ? h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'dossier-reconnect-btn',
            onClick: reconnectHook.onReconnect,
          }, reconnectHook.actionLabel)
          : null,
      )

      const renderBusinessFilesBody = () => {
        const allEntries = [...businessTables, ...businessDocs]
        const activeFileEntry = selectedFile ? allEntries.find((e) => e.file === selectedFile) ?? null : null
        const matchingEvidence = activeFileEntry
          ? (() => {
            const dealBoardItems: readonly {
              readonly id?: string
              readonly sourceId?: string
              readonly quoteId?: string | null
              readonly alternateQuoteIds?: readonly string[]
              readonly evidences?: readonly { readonly file?: string; readonly excerpt?: string; readonly evidenceId?: string }[]
            }[] = Array.isArray(snapshot.dealBoard?.deals) ? snapshot.dealBoard.deals : []
            // 业务资料速览必须严格属于当前 anchor（V9 纯本单右栏）。
            const collectionContractId = typeof collection?.contractId === 'string' ? collection.contractId : ''
            const anchorDeal = anchorId !== 'overview'
              ? (dealBoardItems.find((item) => item.id === anchorId || item.sourceId === anchorId)
                ?? (collectionContractId !== ''
                  ? dealBoardItems.find((item) => item.id === collectionContractId || item.sourceId === collectionContractId)
                  : undefined)
                ?? dealBoardItems.find((item) => item.quoteId === anchorId || item.alternateQuoteIds?.includes(anchorId)))
              : null
            for (const ev of collection?.evidence ?? []) {
              if (ev?.file === activeFileEntry.file && ev?.excerpt) return ev
            }
            const anchorQuoteIds = new Set<string>()
            if (anchorId !== 'overview' && quote?.quoteId) anchorQuoteIds.add(quote.quoteId)
            if (anchorDeal?.quoteId) anchorQuoteIds.add(anchorDeal.quoteId)
            for (const qid of anchorDeal?.alternateQuoteIds ?? []) anchorQuoteIds.add(qid)
            for (const ev of anchorDeal?.evidences ?? []) {
              if (ev?.file === activeFileEntry.file && ev?.excerpt) return ev
            }
            for (const q of quotes) {
              if (!q?.quoteId || !anchorQuoteIds.has(q.quoteId)) continue
              for (const ev of q?.evidence ?? []) {
                if (ev?.file === activeFileEntry.file && ev?.excerpt) return ev
              }
            }
            return null
          })()
          : null

        const isEn = isEnDossier
        const activeFriendly = activeFileEntry ? friendlyFileTitle(activeFileEntry.file, activeFileEntry.kind, isEn) : ''
        const citeDraft = activeFileEntry
          ? (isEn
            ? `Review and cross-check against "${activeFriendly}" (${activeFileEntry.file}): `
            : `请结合「${activeFriendly}」(${activeFileEntry.file}) 帮我核对：`)
          : ''

        const renderFilePeek = (entry: SnapshotSourceEntry) => h('div', { className: 'dbt-dossier-file-peek', 'data-testid': 'dossier-file-peek' },
          h('div', { className: 'dbt-dossier-risk-top' },
            h('strong', null, friendlyFileTitle(entry.file, entry.kind, isEn)),
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'dossier-cite-file-btn',
              onClick: () => insertChatDraft(citeDraft),
            }, translate('dossierCiteFileBtn')),
          ),
          h('div', { className: 'dbt-tv-meta' }, `${translate('dossierFilePeekHint')} · ${entry.file}`),
          matchingEvidence?.excerpt
            ? h('p', { className: 'dbt-evidence-excerpt' }, matchingEvidence.excerpt)
            : null,
          matchingEvidence && 'evidenceId' in matchingEvidence && typeof matchingEvidence.evidenceId === 'string' && matchingEvidence.evidenceId !== ''
            ? h('button', {
              type: 'button',
              className: 'dbt-evidence-btn',
              onClick: () => openEvidence(matchingEvidence as ClientEvidenceLike),
            }, h(Icon, { name: 'doc', size: 11 }), translate('openOriginal'))
            : null,
        )

        const renderFileGroup = (groupTitle: string, entries: readonly SnapshotSourceEntry[]) => entries.length === 0 ? null : h('div', { className: 'dbt-dossier-group' },
          h('div', { className: 'dbt-detail-title' }, `${groupTitle} (${entries.length})`),
          entries.map((entry) => {
            const friendly = friendlyFileTitle(entry.file, entry.kind, isEn)
            const isSelected = selectedFile === entry.file
            return h('div', { key: `${entry.kind ?? ''}|${entry.file}`, className: 'dbt-dossier-file-entry' },
              h('button', {
                type: 'button',
                className: `dbt-dossier-file-row${isSelected ? ' is-active' : ''}`,
                'aria-expanded': isSelected,
                onClick: () => setSelectedFile(isSelected ? null : entry.file),
              },
                h('span', { className: 'dbt-dossier-file-main' },
                  h('strong', null, friendly),
                  h('span', { className: 'dbt-tv-meta' }, entry.file),
                ),
                typeof entry.rows === 'number'
                  ? h('span', { className: 'dbt-tv-meta dbt-tabular' }, `${entry.rows}`)
                  : null,
              ),
              isSelected && activeFileEntry?.file === entry.file ? renderFilePeek(entry) : null,
            )
          }),
        )

        return h('div', { className: 'dbt-dossier-body', 'data-testid': 'dossier-business-files' },
          allEntries.length === 0
            ? h('p', { className: 'dbt-detail-note' }, translate('dossierFilesEmpty'))
            : h(React.Fragment, null,
              renderFileGroup(translate('dossierFilesTablesGroup'), businessTables),
              renderFileGroup(translate('dossierFilesDocsGroup'), businessDocs),
            ),
        )
      }

      const renderBottomDock = () => {
        if (activeSubView === 'files') return null
        return h('div', { className: 'dbt-dossier-bottom-dock', 'data-testid': 'dossier-bottom-dock' },
          quote
            ? [
              h('button', {
                key: 'sbx',
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                onClick: () => {
                  navigateRightbar({
                    sessionId: props?.sessionId,
                    anchorId: String(quote.quoteId),
                    tabKind: SANDBOX_TAB_KIND,
                    quoteId: String(quote.quoteId),
                  })
                },
              }, translate('alertActionSandbox')),
              Array.isArray(quote.evidence) && quote.evidence[0]
                ? h('button', {
                  key: 'ev',
                  type: 'button',
                  className: 'dbt-btn',
                  onClick: () => openEvidence(quote.evidence?.[0]),
                }, h(Icon, { name: 'doc', size: 11 }), translate('openOriginal'))
                : null,
            ]
            : deal
              ? [
                h('button', {
                  key: 'ask',
                  type: 'button',
                  className: 'dbt-btn dbt-btn-primary',
                  onClick: () => insertChatDraft(buildDealRiskHandoffPrompt(translate, {
                    name: String(deal.name ?? deal.opportunityId),
                    opportunityId: String(deal.opportunityId),
                    confirmedRiskCount: Array.isArray(deal.risks) ? deal.risks.filter((r) => r?.stateCode === 'flagged').length : 0,
                  })),
                }, translate('sessionAskBtn')),
              ]
              : collection
                ? [
                  h('button', {
                    key: 'col-ask',
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => insertChatDraft(buildCollectionFollowupPrompt(translate, {
                      customer: String(collection.customer ?? collection.contractId),
                      contractId: formatAnchorDisplayId(collection.contractId),
                      outstandingText: formatMoney(safeIntOrNull(collection.outstandingCents)),
                      overdueDaysLabel: collection.overdueDays ?? '—',
                    })),
                  }, translate('sessionAskBtn')),
                  Array.isArray(collection.evidence) && collection.evidence[0]
                    ? h('button', {
                      key: 'col-ev',
                      type: 'button',
                      className: 'dbt-btn',
                      onClick: () => openEvidence(collection.evidence?.[0]),
                    }, h(Icon, { name: 'doc', size: 11 }), translate('openOriginal'))
                    : null,
                ]
                : [
                  h('button', {
                    key: 'ov-sbx',
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => safeOpenRightTab(ctx, SANDBOX_TAB_KIND),
                  }, translate('sandboxTitle')),
                  h('button', {
                    key: 'ov-wk',
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => insertChatDraft(buildWeeklyCheckinPrompt(translate)),
                  }, translate('qlWeeklyLabel')),
                ],
        )
      }

      const heading = activeSubView === 'files'
        ? translate('dossierSubtabFiles')
        : deal
          ? (deal.name || deal.customer)
          : quote
            ? (quote.project || quote.customer)
            : collection
              ? `${collection.customer} · ${formatAnchorDisplayId(collection.contractId)}`
              : translate('dossierOverviewFallback')

      return h('div', { className: 'dbt-dossier', 'data-testid': 'deals-dossier-tab' },
        h('div', { className: 'dbt-dossier-scroll' },
          h('div', { className: 'dbt-dossier-head' },
            h('h4', { style: { margin: 0, fontSize: 14, fontWeight: 650 } }, heading),
            h(Badge, { tone: 'neutral' }, snapshot.quarter ?? ''),
          ),
          h('div', { className: 'dbt-dossier-subtabs', role: 'tablist', 'aria-label': translate('dossierTitle') },
            h('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': activeSubView === 'ledger',
              className: `dbt-dossier-subtab${activeSubView === 'ledger' ? ' is-active' : ''}`,
              'data-testid': 'dossier-subtab-ledger',
              onClick: () => store.setRightbarSubView?.('ledger', sessionId || undefined),
            }, translate('dossierTitle')),
            h('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': activeSubView === 'files',
              className: `dbt-dossier-subtab${activeSubView === 'files' ? ' is-active' : ''}`,
              'data-testid': 'dossier-subtab-files',
              onClick: () => store.setRightbarSubView?.('files', sessionId || undefined),
            }, `${translate('dossierSubtabFiles')} (${totalBusinessFiles})`),
          ),
          activeSubView === 'files'
            ? renderBusinessFilesBody()
            : h(React.Fragment, null,
              renderSwitcher(),
              deal
                ? renderDealBody(deal)
                : quote
                  ? renderQuoteBody(quote)
                  : collection
                    ? renderCollectionBody(collection)
                    : renderOverviewBody(),
            ),
        ),
        draftFeedback
          ? h('div', {
            className: `dbt-draft-feedback is-${draftFeedback.tone}`,
            role: draftFeedback.tone === 'err' ? 'alert' : 'status',
            'data-testid': 'dossier-draft-feedback',
          },
            h('span', null, draftFeedback.message),
            draftFeedback.tone === 'conflict' && draftFeedback.pendingText
              ? h('div', { className: 'dbt-draft-conflict-actions' },
                h('button', { type: 'button', className: 'dbt-btn', onClick: () => insertChatDraft(draftFeedback.pendingText!, 'append') }, translate('draftAppendBtn')),
                h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: () => insertChatDraft(draftFeedback.pendingText!, 'replace') }, translate('draftReplaceBtn')),
                h('button', { type: 'button', className: 'dbt-btn', onClick: () => setDraftFeedback(null) }, translate('draftCancelBtn')),
              )
              : null,
          )
          : null,
        renderBottomDock(),
      )
    }

    function DealsSandboxTab(props: DockSlotProps) {
      const fusion = useFusionState()
      const translate = typeof props?.t === 'function' ? props.t : t
      const snapshot = fusion.snapshot
      const quotes: readonly DockQuote[] = Array.isArray(snapshot?.quotes?.quotes) ? snapshot.quotes.quotes : []
      const [selectedQuoteId, setSelectedQuoteId] = useState(() => quotes[0]?.quoteId ?? '')
      const [draftFeedback, setDraftFeedback] = useState(null as { readonly tone: 'ok' | 'err' | 'conflict'; readonly message: string; readonly pendingText?: string } | null)
      const feedbackTimerRef = useRef<(() => void) | null>(null)
      const cancelFeedbackTimer = () => {
        feedbackTimerRef.current?.()
        feedbackTimerRef.current = null
      }
      useEffect(() => cancelFeedbackTimer, [])
      const prefill = fusion.pendingSandboxPrefill

      const handleSandboxInsert = (text: string, mode: 'safe' | 'append' | 'replace' = 'safe') => {
        cancelFeedbackTimer()
        const res = insertDraftWithFeedback(ctx, store, {
          sessionId: props?.sessionId,
          text,
          mode,
        })
        if (res.status === 'conflict') {
          setDraftFeedback({ tone: 'conflict', message: translate('draftConflictMsg'), pendingText: text })
          return
        }
        if (res.status === 'inserted' || res.status === 'appended' || res.status === 'queued') {
          const msgKey = res.status === 'appended' ? 'draftAppended' : (res.status === 'queued' ? 'draftQueued' : 'draftInserted')
          setDraftFeedback({ tone: 'ok', message: translate(msgKey) })
          feedbackTimerRef.current = trackTimer(() => {
            feedbackTimerRef.current = null
            setDraftFeedback(null)
          }, 2400)
          return
        }
        setDraftFeedback({ tone: 'err', message: res.error ?? 'ERROR' })
      }

      useEffect(() => {
        if (prefill?.quoteId && prefill.quoteId !== selectedQuoteId) {
          setSelectedQuoteId(prefill.quoteId)
        } else if (!selectedQuoteId && quotes[0]?.quoteId) {
          setSelectedQuoteId(quotes[0].quoteId)
        }
      }, [prefill?.quoteId, quotes.length])

      if (!snapshot || snapshot.ok === false || quotes.length === 0) {
        return h('div', { className: 'dbt-rb-scroll-pane', 'data-testid': 'deals-sandbox-tab' },
          h('strong', null, translate('sandboxTitle')),
          h('p', { className: 'dbt-detail-note' }, translate('quoteNone')),
        )
      }
      const activeQuote = quotes.find((q) => q.quoteId === selectedQuoteId) ?? quotes[0]
      return h('div', { className: 'dbt-sidebar-sandbox', 'data-testid': 'deals-sandbox-tab' },
        h(deps.QuoteSandboxPanel, {
          t: translate,
          quote: activeQuote,
          quotes,
          onSelectQuote: setSelectedQuoteId,
          effectiveRules: snapshot.effectiveRules,
          prefillParams: prefill,
          onPrefillConsumed: () => store.consumeSandboxPrefill(),
          onInsertDraft: (text: string) => handleSandboxInsert(text, 'safe'),
        }),
        draftFeedback
          ? h('div', {
            className: `dbt-draft-feedback is-${draftFeedback.tone}`,
            role: draftFeedback.tone === 'err' ? 'alert' : 'status',
            'data-testid': 'sandbox-draft-feedback',
          },
            h('span', null, draftFeedback.message),
            draftFeedback.tone === 'conflict' && draftFeedback.pendingText
              ? h('div', { className: 'dbt-draft-conflict-actions' },
                h('button', { type: 'button', className: 'dbt-btn', onClick: () => handleSandboxInsert(draftFeedback.pendingText!, 'append') }, translate('draftAppendBtn')),
                h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: () => handleSandboxInsert(draftFeedback.pendingText!, 'replace') }, translate('draftReplaceBtn')),
                h('button', { type: 'button', className: 'dbt-btn', onClick: () => setDraftFeedback(null) }, translate('draftCancelBtn')),
              )
              : null,
          )
          : null,
      )
    }

    function DealsCompanionGuide(props: DockSlotProps) {
      const fusion = useFusionState()
      const tabInfo = (typeof props?.useTabInfo === 'function' ? props.useTabInfo() : props?.tabInfo) as ClientTabInfoLike | undefined
      const translate = typeof props?.t === 'function' ? props.t : t
      const snapshot = fusion.snapshot
      const hasData = Boolean(snapshot && snapshot.ok !== false)
      const cov = buildCoverageCounts(snapshot)
      const attention: readonly DockDeal[] = hasData && Array.isArray(snapshot?.health?.attention) ? (snapshot.health.attention as readonly DockDeal[]) : []
      const quotes: readonly DockQuote[] = hasData && Array.isArray(snapshot?.quotes?.quotes) ? snapshot.quotes.quotes : []
      const priorityCards = hasData ? buildHeroDecisionCards(snapshot, fusion.seamExtensions?.heroCardMetaByAnchor, translate) : []
      const figures = hasData && snapshot ? (snapshot.overview?.figures ?? {}) : {}

      const cards = [
        {
          id: 'dossier',
          icon: 'doc',
          title: translate('dossierTitle'),
          badge: hasData ? `${typeof snapshot?.health?.flaggedDealCount === 'number' ? snapshot.health.flaggedDealCount : attention.length} ${translate('guideCardCountDeals')}` : '',
          desc: translate('guideDossierDesc'),
          onOpen: () => {
            const guideSid = typeof props?.sessionId === 'string' && props.sessionId.trim() ? props.sessionId.trim() : undefined
            store.setRightbarSubView?.('ledger', guideSid)
            replaceGuideTab(tabInfo, ctx, DOSSIER_TAB_KIND)
          },
        },
        {
          id: 'sandbox',
          icon: 'calc',
          title: translate('sandboxTitle'),
          badge: hasData ? `${quotes.length} ${translate('guideCardCountQuotes')}` : '',
          desc: translate('guideSandboxDesc'),
          onOpen: () => { replaceGuideTab(tabInfo, ctx, SANDBOX_TAB_KIND) },
        },
        {
          id: 'files',
          icon: 'folder',
          title: translate('guideFilesTitle'),
          badge: hasData ? `${cov.tables + cov.l1} ${translate('guideCardCountDocs')}` : '',
          desc: translate('guideFilesDesc'),
          onOpen: () => {
            const guideSid = typeof props?.sessionId === 'string' && props.sessionId.trim() ? props.sessionId.trim() : undefined
            store.setRightbarSubView?.('files', guideSid)
            replaceGuideTab(tabInfo, ctx, DOSSIER_TAB_KIND)
          },
        },
      ]
      return h('div', { className: 'dbt-companion-guide', 'data-testid': 'deals-companion-guide' },
        h('div', { className: 'dbt-guide-head' },
          h('div', { className: 'dbt-dossier-head' },
            h('h3', null, translate('guideTitle')),
            hasData && snapshot ? h(Badge, { tone: 'neutral' }, `${snapshot.quarter ?? ''}`) : null,
          ),
          h('p', { className: 'dbt-muted dbt-tabular' }, hasData && snapshot ? `${snapshot.asOf ?? ''} · ${translate('readonly')}` : translate('dockNoData')),
        ),
        hasData ? h('div', { className: 'dbt-guide-kpis dbt-tabular' },
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseGap')),
            h('strong', { className: typeof figures.gapCents === 'number' && figures.gapCents > 0 ? 'dbt-danger-text' : undefined },
              figures.gapCents === null || figures.gapCents === undefined
                ? translate('confidence.missing')
                : (translate('archLocale') === 'en' ? formatMoney(figures.gapCents) : formatWanFromCents(figures.gapCents))),
          ),
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseDanger')),
            h('strong', null, String(typeof snapshot?.health?.flaggedDealCount === 'number' ? snapshot.health.flaggedDealCount : attention.length)),
          ),
          h('div', { className: 'dbt-dossier-kv-card' },
            h('span', { className: 'dbt-cov-label' }, translate('fusionPulseQuotes')),
            h('strong', { className: quotes.some((q) => q.verdictCode === 'reject') ? 'dbt-danger-text' : undefined },
              String(quotes.filter((q) => q.verdictCode === 'reject').length)),
          ),
        ) : null,
        h('div', { className: 'dbt-guide-cards' },
          cards.map((c) => h('button', {
            key: c.id,
            type: 'button',
            className: 'dbt-guide-card',
            'data-guide-card': c.id,
            onClick: c.onOpen,
          },
            h('span', { className: 'dbt-guide-icon' }, h(Icon, { name: c.icon, size: 16 })),
            h('span', { className: 'dbt-guide-copy' },
              h('span', { className: 'dbt-guide-card-top' },
                h('strong', null, c.title),
                c.badge ? h(Badge, { tone: 'neutral' }, c.badge) : null,
              ),
              h('span', { className: 'dbt-guide-card-desc' }, c.desc),
            ),
          )),
        ),
        priorityCards.length > 0 ? h('div', { className: 'dbt-guide-priority' },
          h('div', { className: 'dbt-detail-title' }, translate('guidePriorityHeading')),
          h('div', { className: 'dbt-dossier-group' },
            priorityCards.map((pc) => h('button', {
              key: pc.id,
              type: 'button',
              className: 'dbt-dossier-list-btn',
              onClick: () => {
                createRightbarNavigationHelper(ctx, store)({
                  sessionId: props?.sessionId,
                  anchorId: pc.anchorId,
                  tabKind: pc.rightTabKind,
                  quoteId: pc.rightTabKind === 'deals-sandbox' ? pc.anchorId : undefined,
                  subView: pc.rightTabKind === 'deals-dossier' ? 'ledger' : undefined,
                })
              },
            },
              h('span', { className: 'dbt-guide-priority-main' },
                h('strong', null, pc.title),
                h('span', { className: 'dbt-tv-meta' }, formatAnchorDisplayId(pc.anchorId)),
              ),
              h('strong', { className: pc.severity === 'critical' ? 'dbt-danger-text dbt-tabular' : 'dbt-tabular' }, pc.metric),
            )),
          ),
        ) : null,
      )
    }

    const registerTabs = (targetCtx: ClientHostContextLike) => {
      const reg = (targetCtx?.get?.('sidebarRightTabs') ?? targetCtx?.sidebarRightTabs) as ClientHostContextLike['sidebarRightTabs']
      if (typeof reg?.register !== 'function') return () => {}
      const dA = reg.register({
        id: DOSSIER_TAB_ID,
        kind: DOSSIER_TAB_KIND,
        title: () => t('dossierTitle'),
        guide: [{ id: 'dossier', order: 10, title: () => t('dossierTitle'), description: () => t('guideDossierDesc') }],
      })
      const dB = reg.register({
        id: SANDBOX_TAB_ID,
        kind: SANDBOX_TAB_KIND,
        keepMounted: true,
        title: () => t('sandboxTitle'),
        guide: [{ id: 'sandbox', order: 20, title: () => t('sandboxTitle'), description: () => t('guideSandboxDesc') }],
      })
      return () => { dA?.(); dB?.() }
    }

    const tabDisposers: Array<() => void> = []
    if (typeof ctx.inject === 'function') {
      const dInject = ctx.inject(['sidebarRightTabs'], (subCtx: ClientHostContextLike) => {
        subCtx.effect?.(() => registerTabs(subCtx), 'deals-butler: companion sidebarRight tabs')
      })
      if (typeof dInject === 'function') tabDisposers.push(dInject)
    } else {
      const dEff = ctx.effect?.(() => registerTabs(ctx), 'deals-butler: companion sidebarRight tabs')
      if (typeof dEff === 'function') tabDisposers.push(dEff)
    }

    for (const [id, Comp, labelKey] of [
      [DOSSIER_TAB_ID, DealsDossierTab, 'dossierTitle'],
      [SANDBOX_TAB_ID, DealsSandboxTab, 'sandboxTitle'],
    ] as const) {
      const dPane = ctx.slots?.inject?.('sidebar.right.pane.tab', () => ctx.slots?.register?.({
        name: 'sidebar.right.pane.tab',
        key: id,
        locale: ns,
      }, Comp) ?? (() => {}))
      if (typeof dPane === 'function') tabDisposers.push(dPane)
      const dTitle = ctx.slots?.inject?.('sidebar.right.pane.tab.title', () => ctx.slots?.register?.({
        name: 'sidebar.right.pane.tab.title',
        key: id,
        locale: ns,
      }, (p: DockSlotProps) => h('span', null, (typeof p?.t === 'function' ? p.t : t)(labelKey))) ?? (() => {}))
      if (typeof dTitle === 'function') tabDisposers.push(dTitle)
    }

    // Standalone-only dynamic registration: zero pollution in shared profiles; pure select satisfies DSH chain slot contract.
    const dGuide = createStandaloneSlotController(store, () => {
      let localDispose: (() => void) | null = null
      const injectDispose = ctx.slots?.inject?.('sidebar.right.tab.guide', () => {
        localDispose = ctx.slots?.register?.({
          name: 'sidebar.right.tab.guide',
          priority: -1,
          locale: ns,
          select: () => true,
        }, DealsCompanionGuide) ?? null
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
    tabDisposers.push(dGuide)

    return () => {
      for (const d of tabDisposers.splice(0)) d()
    }
  }

  /** Shared-only `settings.section` (`id: 'deals-butler'`, `order: -5`). Standalone shell moves Butler settings to the left nav `管家设置`. */
  function registerSettingsSection(ctx: ClientHostContextLike, ns: string, t: TranslatorFn) {
    return createSharedOnlySlotController(store, () => {
      let localDispose: (() => void) | null = null
      const injectDispose = ctx.slots?.inject?.('settings.section', () => {
        localDispose = ctx.slots?.register?.({
          name: 'settings.section',
          id: 'deals-butler',
          order: -5,
          label: () => t('brandName'),
          locale: ns,
        }, function DealsSettingsSection(props: DockSlotProps) {
          const fusion = useFusionState()
          const translate = typeof props?.t === 'function' ? props.t : t
          const snapshot = fusion.snapshot
          const coverage = buildCoverageCounts(snapshot)
          const extraCount = fusion.seamExtensions?.extraSources?.length ?? 0

          return h('div', { className: 'dbt-settings-section', 'data-testid': 'deals-settings-section' },
            h('div', { className: 'dbt-settings-sources-card', 'data-testid': 'settings-data-sources-entry' },
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' } },
                h('strong', null, translate('settingsSourcesTitle')),
                h(Badge, { tone: 'success' }, translate('dockProtectedShort')),
              ),
              h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, translate('settingsSourcesSharedDesc')),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                h(Badge, { tone: 'neutral' }, translate('dockLocalOnlyBadge')),
              ),
            ),
            snapshot?.ok
              ? h('div', { className: 'dbt-settings-kpi-grid dbt-tabular' },
                h('div', { className: 'dbt-desk-kpi' },
                  h('span', { className: 'dbt-desk-kpi-label' }, translate('lineageTablesTitle')),
                  h('strong', { className: 'dbt-desk-kpi-val' }, String(coverage.tables)),
                  h('span', { className: 'dbt-desk-kpi-meta' }, translate('kpiSubTables')),
                ),
                h('div', { className: 'dbt-desk-kpi' },
                  h('span', { className: 'dbt-desk-kpi-label' }, translate('lineageDocsTitle')),
                  h('strong', { className: 'dbt-desk-kpi-val' }, String(coverage.l1)),
                  h('span', { className: 'dbt-desk-kpi-meta' }, translate('kpiSubDocs')),
                ),
                h('div', { className: 'dbt-desk-kpi' },
                  h('span', { className: 'dbt-desk-kpi-label' }, translate('lineageSnapshotsTitle')),
                  h('strong', { className: 'dbt-desk-kpi-val' }, String(coverage.snapshots + (coverage.rulesOk ? 1 : 0))),
                  h('span', { className: 'dbt-desk-kpi-meta' }, translate('kpiSubSnapshots')),
                ),
                h('div', { className: 'dbt-desk-kpi' },
                  h('span', { className: 'dbt-desk-kpi-label' }, translate('settingsSourcesTitle')),
                  h('strong', { className: 'dbt-desk-kpi-val' }, String(extraCount + 1)),
                  h('span', { className: 'dbt-desk-kpi-meta' }, translate('kpiSubSources')),
                ),
              )
              : h('div', { className: 'dbt-panel-card' },
                h('p', { className: 'dbt-detail-note' }, translate('emptyCopy')),
              ),
          )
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

  /** Optional native DSH services: `resources`, `inputTriggers` (`@`), `shortcuts`, `contextMenus`. */
  function registerOptionalServices(ctx: ClientHostContextLike, t: TranslatorFn) {
    if (typeof ctx.inject !== 'function') return

    // 1. Client resource protocol `dsh-resource://deals-ledger/current`
    ctx.inject(['resources'], (subCtx: ClientHostContextLike) => {
      subCtx.effect?.(() => subCtx.resources?.register?.({
        protocol: LEDGER_RESOURCE_PROTOCOL,
        async *open(_address: string, { signal }: { signal?: AbortSignal } = {}) {
          const toFrame = () => {
            const s = store.getSnapshot()
            if (s.snapshot?.ok) return { ok: true, value: s.snapshot }
            if (s.snapshotError) return { ok: false, error: s.snapshotError }
            return { ok: true, value: null }
          }
          yield toFrame()
          if (signal?.aborted) return
          let resolveWait: (() => void) | null = null
          const wake = () => {
            if (resolveWait) { const r = resolveWait; resolveWait = null; r() }
          }
          const off = store.subscribe(wake)
          const onAbort = () => wake()
          signal?.addEventListener?.('abort', onAbort, { once: true })
          try {
            while (!signal?.aborted) {
              await new Promise<void>((res) => { resolveWait = res })
              if (signal?.aborted) break
              yield toFrame()
            }
          } finally {
            signal?.removeEventListener?.('abort', onAbort)
            off()
          }
        },
      }), 'deals-butler: deals-ledger resource provider')
    })

    // 2. Native `@` anchor input trigger source (slash commands moved to `commandUi.register`)
    ctx.inject(['inputTriggers'], (subCtx: ClientHostContextLike) => {
      const isDealsSession = (session: { readonly sessionId?: string } | null | undefined) => {
        const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as ClientHostContextLike['sessions']
        const sid = session?.sessionId
        if (!sessions?.list?.getSnapshot || !sid) return store.getSnapshot().shellMode === 'standalone'
        const pv = sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues as { readonly agentPreset?: string } | undefined
        return pv?.agentPreset === 'deals'
      }
      subCtx.effect?.(() => subCtx.inputTriggers?.registerSource?.({
        trigger: '@',
        name: 'deals-anchors',
        order: 30,
        async candidates(session: { readonly sessionId?: string } | null | undefined, req: { readonly query?: string } | null | undefined) {
          if (!isDealsSession(session)) return []
          const snap = store.getSnapshot().snapshot
          if (!snap?.ok) return []
          const q = String(req?.query ?? '').toLowerCase()
          return buildAnchorOptions(snap)
            .filter((o) => !q || o.shortLabel.toLowerCase().includes(q) || o.id.toLowerCase().includes(q))
            .slice(0, 8)
            .map((o) => ({ name: o.id, label: o.shortLabel, description: o.meta, value: o.id }))
        },
        onPick(pick: { readonly candidate?: { readonly label?: string; readonly name?: string } } | null | undefined) {
          const label = pick?.candidate?.label ?? pick?.candidate?.name ?? ''
          return label ? { text: `@${label} ` } : undefined
        },
      }), 'deals-butler: anchor @ trigger source')
    })

    // 3. Native cross-platform shortcuts
    ctx.inject(['shortcuts'], (subCtx: ClientHostContextLike) => {
      const registerCmd = (id: string, labelKey: string, code: string, run: () => void) => {
        subCtx.effect?.(() => subCtx.shortcuts?.register?.({
          id,
          label: () => t(labelKey),
          aliases: ['deals'],
          defaults: {
            'desktop:macos': { code, modifiers: ['primary', 'alt'] },
            'desktop:windows': { code, modifiers: ['primary', 'alt'] },
            'desktop:linux': { code, modifiers: ['primary', 'alt'] },
            'web:macos': { code, modifiers: ['primary', 'alt'] },
            'web:windows': { code, modifiers: ['primary', 'alt'] },
            'web:linux': { code, modifiers: ['primary', 'alt'] },
          },
          regions: ['page', 'editable'],
          modals: [],
          resolve: () => (store.getSnapshot().shellMode === 'standalone' ? { status: 'handled', run } : { status: 'pass' }),
        }), `deals-butler: shortcut ${id}`)
      }
      registerCmd('deals.sandbox', 'sandboxTitle', 'Digit3', () => {
        safeOpenRightTab(ctx, SANDBOX_TAB_KIND)
      })
      registerCmd('deals.weekly', 'sidebarLabel', 'Digit1', () => {
        ctx?.layout?.selectPanel?.(deps.PANEL_ID)
      })
      registerCmd('deals.ledgerRefresh', 'refresh', 'Digit0', () => {
        if (typeof fetch === 'function') void store.forceRefresh(fetch, deps.SNAPSHOT_URL)
      })
    })

    // 3b. Native `/deal` popupSelect decoration + V10 boss-friendly `+` menu commands
    registerDealCommandUi(ctx as Parameters<typeof registerDealCommandUi>[0], store, t, {
      connectorStore: deps.connectorStore,
    })

    // 4. Native session row context menu entries
    ctx.inject(['contextMenus'], (subCtx: ClientHostContextLike) => {
      const isDealsTarget = (target: { readonly sessionId?: string } | null | undefined) => {
        const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as ClientHostContextLike['sessions']
        const sid = target?.sessionId
        if (!sessions?.list?.getSnapshot || !sid) return false
        const pv = sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues as { readonly agentPreset?: string } | undefined
        return pv?.agentPreset === 'deals'
      }
      subCtx.effect?.(() => subCtx.contextMenus?.register?.({
        id: 'deals.open-dossier',
        target: 'session',
        order: 600,
        resolve: (target: { readonly sessionId?: string } | null | undefined) => isDealsTarget(target)
          ? [{
            id: 'deals-dossier',
            label: t('ctxMenuOpenDossier'),
            run: () => {
              const sr = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as ClientSidebarRightLike | undefined
              if (target?.sessionId && typeof sr?.openTabIn === 'function') {
                try { sr.openTabIn(target.sessionId, DOSSIER_TAB_KIND); return } catch { /* fallback */ }
              }
              safeOpenRightTab(ctx, DOSSIER_TAB_KIND)
            },
          }]
          : [],
      }), 'deals-butler: session menu dossier')
      subCtx.effect?.(() => subCtx.contextMenus?.register?.({
        id: 'deals.open-sandbox',
        target: 'session',
        order: 610,
        resolve: (target: { readonly sessionId?: string } | null | undefined) => isDealsTarget(target)
          ? [{
            id: 'deals-sandbox',
            label: t('ctxMenuOpenSandbox'),
            run: () => {
              const sr = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as ClientSidebarRightLike | undefined
              if (target?.sessionId && typeof sr?.openTabIn === 'function') {
                try { sr.openTabIn(target.sessionId, SANDBOX_TAB_KIND); return } catch { /* fallback */ }
              }
              safeOpenRightTab(ctx, SANDBOX_TAB_KIND)
            },
          }]
          : [],
      }), 'deals-butler: session menu sandbox')
    })
  }

  /**
   * Dynamic standalone-only `conversation.view` Executive Decision Desk (`决策研判`).
   * Replaces `ui-trajectory` strictly in standalone mode and disposes cleanly on unload / mode switch.
   */
  function registerDynamicSessionDeskView(ctx: ClientHostContextLike, ns: string, fallbackT: TranslatorFn) {
    const DeskComponent = sessionDesk.makeSessionDeskComponent(ctx, fallbackT)
    return createStandaloneSlotController(store, () => {
      let localDispose: (() => void) | null = null
      let viewDefDispose: (() => void) | null = null
      let uiConvScopeDispose: (() => void) | null = null
      if (typeof ctx.inject === 'function') {
        try {
          const scope = ctx.inject(['uiConversation'], (convCtx: ClientHostContextLike) => {
            const uiConv = (convCtx?.get?.('uiConversation') ?? convCtx?.uiConversation) as ClientHostContextLike['uiConversation']
            if (typeof uiConv?.views?.register !== 'function') return undefined
            try {
              const d = uiConv.views.register({
                target: SESSION_DESK_VIEW_ID,
                accepts: ['tool-call'],
                create: () => ({
                  empty: null,
                  replace: () => null,
                  apply: () => null,
                }),
              })
              viewDefDispose = d
              promoteSessionDeskInspectionTarget(uiConv.views)
              const cleanup = () => {
                d()
                if (viewDefDispose === d) viewDefDispose = null
              }
              if (typeof convCtx?.effect === 'function') {
                convCtx.effect(() => cleanup, 'deals-butler: session desk view definition')
              }
              return cleanup
            } catch {
              return undefined
            }
          })
          if (typeof scope === 'function') {
            uiConvScopeDispose = scope as () => void
          } else if (scope && typeof (scope as { readonly dispose?: () => unknown }).dispose === 'function') {
            const s = scope as { readonly dispose: () => unknown }
            uiConvScopeDispose = () => { void s.dispose() }
          }
        } catch {
          uiConvScopeDispose = null
        }
      }
      const injectDispose = ctx.slots?.inject?.('conversation.view', () => {
        localDispose = ctx.slots?.register?.({
          name: 'conversation.view',
          id: SESSION_DESK_VIEW_ID,
          order: 5,
          label: () => fallbackT('deskTitle'),
          locale: ns,
        }, DeskComponent) ?? null
        return () => {
          localDispose?.()
          localDispose = null
        }
      })
      return () => {
        uiConvScopeDispose?.()
        uiConvScopeDispose = null
        viewDefDispose?.()
        viewDefDispose = null
        localDispose?.()
        localDispose = null
        if (typeof injectDispose === 'function') injectDispose()
      }
    })
  }

  /**
   * Minke UI/UX 1.0 standalone-only `main` panels + `sidebar.panellist` entries:
   * - `deals-ledger` (order 10, 知识地图 / Knowledge Map, trailing live count when wide / alert dot)
   * - `deals-rules` (order 15, 生意规矩 / Deal Rules)
   * - `deals-integrations` (order 20, 数据助手 / Data Assistant, trailing alert dot only when attention needed)
   * Zero registration in shared profiles; cleanly disposes on mode switch / unload.
   */
  function registerDynamicConfigHubPanel(ctx: ClientHostContextLike, ns: string, fallbackT: TranslatorFn) {
    const useConnectorState = deps.connectorStore
      ? createStoreHook(React, deps.connectorStore)
      : null
    const makePanelComp = (forcedTab: 'sources' | 'rules' | 'advanced') => function DealsConfigHubPanel(props: DockSlotProps) {
      if (typeof deps.ConfigHubView !== 'function') return null
      return h(deps.ConfigHubView, {
        t: typeof props?.t === 'function' ? props.t : fallbackT,
        forcedTab,
        renderFactorySlot: typeof props?.renderFactorySlot === 'function' ? props.renderFactorySlot : undefined,
      })
    }
    const LedgerPanel = makePanelComp('sources')
    const RulesPanel = makePanelComp('rules')
    const IntegrationsPanel = makePanelComp('advanced')

    const LedgerNavIcon = function DealsLedgerNavIcon({ size = 16 }: { readonly size?: number }) {
      return h(Icon, { name: 'folder', size })
    }
    const RulesNavIcon = function DealsRulesNavIcon({ size = 16 }: { readonly size?: number }) {
      return h(Icon, { name: 'sliders', size })
    }
    const IntegrationsNavIcon = function DealsIntegrationsNavIcon({ size = 16 }: { readonly size?: number }) {
      return h(Icon, { name: 'plug', size })
    }

    const LedgerNavTrailing = function DealsLedgerNavTrailing(props: DockSlotProps) {
      const fusion = useFusionState()
      if (fusion.shellMode !== 'standalone') return null
      const translate = typeof props?.t === 'function' ? props.t : fallbackT
      const extraSources = fusion.seamExtensions?.extraSources ?? []
      const sources = buildLedgerSources(fusion.snapshot, fusion.snapshotError, extraSources, translate)
      const tone = toneOfPrimarySource(sources)
      if (tone === 'error' || tone === 'warn' || tone === 'lag' || tone === 'expired') {
        const statusText = tone === 'error' ? translate('dockErrTitle') : translate('dockStatusLag')
        return h('span', { className: 'dbt-panellist-trailing-status', 'data-testid': 'deals-config-hub-status-dot', 'data-ledger-tone': tone },
          h('span', { className: `dbt-panellist-status-dot is-${tone}`, 'aria-hidden': true }),
          h('span', { className: 'dbt-sr-only' }, statusText),
        )
      }
      // Per DSH SidebarPanelTrailingOwnerProps contract, hide multi-digit count in 56px collapsed rail.
      if (props?.wide === false) return null
      const snapshot = fusion.snapshot
      if (!snapshot?.ok) return null
      const collected = collectSnapshotSources(snapshot)
      const rulesSource = resolveDisplayRulesSource(snapshot)
      const count = collected.tables.length + collected.docs.length + collected.snapshots.length + (rulesSource ? 1 : 0)
      if (count <= 0) return null
      return h('span', { className: 'dbt-panellist-count dbt-tabular', 'data-testid': 'deals-ledger-count' },
        String(count),
        h('span', { className: 'dbt-sr-only' }, ` ${translate('ledgerCountSr')}`),
      )
    }

    const IntegrationsNavTrailing = function DealsIntegrationsNavTrailing(props: DockSlotProps) {
      const fusion = useFusionState()
      const conn = useConnectorState ? useConnectorState() : null
      if (fusion.shellMode !== 'standalone' || !conn) return null
      const translate = typeof props?.t === 'function' ? props.t : fallbackT
      const quarantined = (conn.hostQuarantinedServers?.length ?? 0) > 0
        || (conn.hostManagedServers ?? []).some((s) => s.status === 'quarantined')
      const needsAuth = (conn.hostManagedServers ?? []).some((s) => s.enabled && (
        s.status === 'waiting-authorization'
        || s.status === 'waiting-credentials'
        || (s.authMode === 'oauth' && (s.authorizationPhase === 'disconnected' || s.authorizationPhase === 'error'))
      ))
      const expired = (conn.official ?? []).some((a) => a.phase === 'expired')
      if (!quarantined && !needsAuth && !expired) return null
      const tone = quarantined ? 'error' : 'warn'
      return h('span', { className: 'dbt-panellist-trailing-status', 'data-testid': 'deals-integrations-status-dot', 'data-ledger-tone': tone },
        h('span', { className: `dbt-panellist-status-dot is-${tone}`, 'aria-hidden': true }),
        h('span', { className: 'dbt-sr-only' }, translate('integrationsStatusAlert')),
      )
    }

    return createStandaloneSlotController(store, () => {
      const activeRegs = new Set<() => void>()
      const injectDisposers: Array<() => void> = []
      const trackReg = (d: unknown) => {
        if (typeof d === 'function') activeRegs.add(d as () => void)
      }
      const disposeReg = (d: unknown) => {
        if (typeof d === 'function' && activeRegs.delete(d as () => void)) {
          (d as () => void)()
        }
      }
      const trackInject = (d: unknown) => {
        if (typeof d === 'function') injectDisposers.push(d as () => void)
      }
      const mainInject = ctx.slots?.inject?.('main', () => {
        deps.connectorStore?.setConfigHubMounted?.(true)
        const d1 = ctx.slots?.register?.({ name: 'main', key: LEDGER_PANEL_ID, locale: ns }, LedgerPanel)
        const d2 = ctx.slots?.register?.({ name: 'main', key: RULES_PANEL_ID, locale: ns }, RulesPanel)
        const d3 = ctx.slots?.register?.({ name: 'main', key: INTEGRATIONS_PANEL_ID, locale: ns }, IntegrationsPanel)
        trackReg(d1); trackReg(d2); trackReg(d3)
        return () => {
          deps.connectorStore?.setConfigHubMounted?.(false)
          disposeReg(d1); disposeReg(d2); disposeReg(d3)
        }
      })
      trackInject(mainInject)

      const navInject = ctx.slots?.inject?.('sidebar.panellist', () => {
        const d1 = ctx.slots?.register?.({
          name: 'sidebar.panellist',
          id: LEDGER_PANEL_ID,
          order: 10,
          label: () => fallbackT('navLedgerTitle'),
          locale: ns,
        }, LedgerNavIcon)
        const d2 = ctx.slots?.register?.({
          name: 'sidebar.panellist',
          id: RULES_PANEL_ID,
          order: 15,
          label: () => fallbackT('navRulesTitle'),
          locale: ns,
        }, RulesNavIcon)
        const d3 = ctx.slots?.register?.({
          name: 'sidebar.panellist',
          id: INTEGRATIONS_PANEL_ID,
          order: 20,
          label: () => fallbackT('navIntegrationsTitle'),
          locale: ns,
        }, IntegrationsNavIcon)
        trackReg(d1); trackReg(d2); trackReg(d3)
        return () => {
          disposeReg(d1); disposeReg(d2); disposeReg(d3)
        }
      })
      trackInject(navInject)

      const trailingInject = ctx.slots?.inject?.('sidebar.panellist.trailing', () => {
        const d1 = ctx.slots?.register?.({
          name: 'sidebar.panellist.trailing',
          id: LEDGER_PANEL_ID,
          order: 10,
          locale: ns,
        }, LedgerNavTrailing)
        const d2 = ctx.slots?.register?.({
          name: 'sidebar.panellist.trailing',
          id: INTEGRATIONS_PANEL_ID,
          order: 20,
          locale: ns,
        }, IntegrationsNavTrailing)
        trackReg(d1); trackReg(d2)
        return () => {
          disposeReg(d1); disposeReg(d2)
        }
      })
      trackInject(trailingInject)

      return () => {
        deps.connectorStore?.setConfigHubMounted?.(false)
        for (const d of injectDisposers.splice(0)) d()
        for (const d of [...activeRegs]) disposeReg(d)
      }
    })
  }

  return {
    registerDynamicPermissionLock,
    registerDynamicSessionDeskView,
    registerDynamicConfigHubPanel,
    registerHeroFrame,
    registerComposerControls,
    registerCompanionTabs,
    registerSettingsSection,
    registerOptionalServices,
  }
}
