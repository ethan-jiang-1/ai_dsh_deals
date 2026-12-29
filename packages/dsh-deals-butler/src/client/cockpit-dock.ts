/**
 * Issue 01 Executive Shell Cockpit dock & optional DSH 0.3.0-rc.4 integrations:
 * - Seam #1: `sidebar.footer.action` extensible LedgerSourceSummary[] trust passport (above `... 更多`)
 * - Dynamic standalone-only `conversation.input.permission` lock (zero shadowing in shared profiles)
 * - Standalone `conversation.hero.frame` calm canvas wrapper
 * - Seam #2: Segmented composer `+` menu (`conversation.input.left`) & `伴读台` button (`conversation.input.right`)
 * - Seam #4: Right-sidebar `deals-dossier` & `deals-sandbox` (`keepMounted: true`) + standalone `sidebar.right.tab.guide`
 * - Seam #5: Native Settings `settings.section` (`id: 'deals-butler'`, `order: -5`)
 * - Optional native services: `resources` (`dsh-resource://deals-ledger/current`), `inputTriggers` (`/` & `@`),
 *   `shortcuts` (3 commands), `contextMenus` (2 session actions).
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
  isColdStartMissingError,
  type CockpitSeamExtensions,
  type InputMenuSection,
  type LedgerSourceSummary,
  type SandboxPrefillParams,
} from './cockpit-seams.ts'
import { CONFIG_HUB_PANEL_ID } from './connector-model.ts'
import { registerDealCommandUi } from './deal-command-ui.ts'
import {
  buildCollectionFollowupPrompt,
  buildDealRiskHandoffPrompt,
  buildQuickQuoteCheckPrompt,
  buildWeeklyCheckinPrompt,
  formatAnchorMention,
} from './handoff-prompts.ts'
import { countPhrase, formatCollectionRatio, formatCompactMoney, formatDateTime, formatMoney, formatPct, friendlyFileTitle, safeIntOrNull } from './helpers.ts'
import { formatRiskLabelById, formatStructuredMessage } from './locales.ts'
import { collectSnapshotSources, type SnapshotSourceEntry } from './snapshot-summary.ts'
import {
  SESSION_DESK_VIEW_ID,
  createSessionDeskView,
  promoteSessionDeskInspectionTarget,
  resolveCollectionInstallment,
} from './session-desk-view.ts'
import {
  collapseRightbar,
  createStandaloneSlotController,
  isRightbarExpanded,
  isRightbarMounted,
  openRightbarTab,
  replaceGuideTab,
  toggleRightbar,
} from './dsh-bridge.ts'
import {
  createPortalPopover,
  createRightbarNavigationHelper,
  insertDraftWithFeedback,
} from './interaction-primitives.ts'
import type { ClientComponent, ClientDocumentPortalLike, ClientEvidenceLike, ClientEventLike, ClientHostContextLike, ClientSidebarRightLike, ClientSnapshotLike, ClientTabInfoLike, HomeSnapshot, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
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
  readonly input?: { readonly draft?: string }
  readonly inputActions?: { readonly setDraft?: (text: string) => void }
  readonly useSessions?: <R>(selector: (s: { readonly byId?: Readonly<Record<string, { readonly projectionValues?: { readonly agentPreset?: string; readonly dealsMatter?: { readonly anchorId?: string } | null } }>> }) => R) => R
  readonly useInput?: <R>(selector: (s: { readonly draft?: string }) => R) => R
}

export function createCockpitDock(
  React: ReactLike,
  ui: UiPrimitives,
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
    ConfigHubView?: ClientComponent<{ readonly t: TranslatorFn }>
    connectorStore?: {
      readonly openConfigHub?: (tab: 'sources' | 'lineage' | 'rules' | 'advanced', perspective?: 'ai' | 'it') => void
      readonly setConfigHubMounted?: (mounted: boolean) => void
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
  const PortalPopover = createPortalPopover(React)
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

  /** Seam #1: `sidebar.footer.action` bottom-left icon jump directly to full-width `deals-config-hub` (sits directly above `... 更多`). */
  function registerFooterLedgerDock(ctx: ClientHostContextLike, ns: string) {
    if (typeof ctx?.effect === 'function') {
      ctx.effect(() => clearAllTimers, 'deals-butler: cockpit-dock timers')
    }
    return ctx.slots?.inject?.('sidebar.footer.action', () => ctx.slots?.register?.({
      name: 'sidebar.footer.action',
      id: 'deals-ledger-dock',
      locale: ns,
      order: 10,
    }, function DealsFooterLedgerDock(props: DockSlotProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const [refreshing, setRefreshing] = useState(false)
      const [refreshDone, setRefreshDone] = useState(false)
      const [activePanelId, setActivePanelId] = useState(
        () => ctx?.layout?.panelInfo?.getSnapshot?.()?.activePanelId ?? null,
      )

      useEffect(() => {
        const pi = ctx?.layout?.panelInfo
        if (!pi || typeof pi.subscribe !== 'function') return undefined
        return pi.subscribe(() => setActivePanelId(pi.getSnapshot?.()?.activePanelId ?? null))
      }, [])

      if (fusion.shellMode !== 'standalone') return null

      const t = typeof props?.t === 'function' ? props.t : (k: string) => k
      const wide = props?.wide !== false
      const extraSources = fusion.seamExtensions?.extraSources ?? []
      const sources = buildLedgerSources(fusion.snapshot, fusion.snapshotError, extraSources, t)
      const tone = toneOfPrimarySource(sources)
      const coverage = buildCoverageCounts(fusion.snapshot)
      const hasMulti = sources.length > 1
      const activeSourcesCount = sources.filter((s) => s.status !== 'missing' && s.status !== 'error').length
      const isRealRefreshError = Boolean(fusion.snapshotError) && !isColdStartMissingError(fusion.snapshotError)
      const subLine = hasMulti
        ? `${t('dockMultiPrefix')} ${activeSourcesCount} ${t('dockMultiSuffix')} · ${t('dockProtectedShort')}`
        : isRealRefreshError
          ? t('dockRefreshFailed')
          : fusion.snapshot?.ok
            ? `${countPhrase(t, coverage.tables, 'dockTablesUnit', 'dockTablesUnitOne')} · ${countPhrase(t, coverage.l1, 'dockDocsUnit', 'dockDocsUnitOne')}`
            : t('dockNoDataHint')

      const isHubActive = activePanelId === CONFIG_HUB_PANEL_ID
      const openConfigHub = (tab: 'sources' | 'lineage' | 'rules' | 'advanced' = 'sources', perspective?: 'ai' | 'it') => {
        if (typeof deps.connectorStore?.openConfigHub === 'function') {
          deps.connectorStore.openConfigHub(tab, perspective)
          return
        }
        if (tab === 'advanced') fusion.seamExtensions?.onOpenConfigBay?.()
        else fusion.seamExtensions?.onOpenCommonIntake?.()
      }

      const handleRefresh = (ev?: ClientEventLike) => {
        ev?.stopPropagation?.()
        if (typeof fetch !== 'function' || refreshing) return
        setRefreshing(true)
        setRefreshDone(false)
        void store.forceRefresh(fetch, deps.SNAPSHOT_URL)
          .then(() => {
            setRefreshDone(true)
            trackTimer(() => setRefreshDone(false), 1600)
          })
          .finally(() => setRefreshing(false))
      }

      const dockTriggerTip = `${t('dockBoundaryTip')} · ${subLine}`
      const lastReadText = fusion.snapshot?.generatedAt ? ` · ${t('dockRefreshLastAt')} ${formatDateTime(fusion.snapshot.generatedAt)}` : ''
      const refreshTip = `${refreshDone ? t('refreshDone') : t('dockRefreshTip')}${lastReadText}`
      const dockTriggerBtn = h('button', {
        type: 'button',
        className: `dbt-ledger-dock-trigger${isHubActive ? ' is-active' : ''}`,
        'aria-current': isHubActive ? 'page' : undefined,
        'aria-label': `${t('hubNavTitle')} · ${subLine}`,
        onClick: () => openConfigHub('sources'),
      },
        wide
          ? h('span', { className: 'dbt-ledger-dock-main' },
            h('span', { className: 'dbt-ledger-dock-line1' },
              h('span', { className: `dbt-ledger-icon-badge${isHubActive ? ' is-active' : ''}`, 'aria-hidden': true },
                h(Icon, { name: 'sliders', size: 14 }),
              ),
              h('span', { className: 'dbt-ledger-dock-title' }, t('dockOpenStudio')),
              h('span', { className: 'dbt-ledger-ro-chip' },
                h(Icon, { name: 'lock', size: 10 }),
                t('readonly'),
              ),
            ),
            h('span', { className: 'dbt-ledger-dock-line2 dbt-tabular' },
              h('span', { className: `dbt-ledger-dot is-${tone}`, 'aria-hidden': true }),
              h('span', { className: 'dbt-ledger-dock-subtext' }, subLine),
            ),
          )
          : h('span', { className: 'dbt-ledger-rail-icon' },
            h(Icon, { name: 'sliders', size: 16 }),
            h('span', { className: `dbt-ledger-rail-dot is-${tone}`, 'aria-hidden': true }),
          ),
      )

      const refreshBtn = h('button', {
        type: 'button',
        className: `dbt-ledger-dock-action${refreshing ? ' is-spinning' : ''}${refreshDone ? ' is-done' : ''}`,
        'data-testid': 'deals-ledger-quick-refresh',
        'aria-label': refreshDone ? t('refreshDone') : t('refresh'),
        disabled: refreshing,
        onClick: handleRefresh,
      }, h(Icon, { name: refreshDone ? 'check' : 'refresh', size: 13 }))

      return h('div', {
        className: `dbt-ledger-dock${wide ? '' : ' is-rail'}${isHubActive ? ' is-active' : ''}`,
        'data-testid': 'deals-ledger-dock',
        'data-ledger-tone': tone,
        'data-rail': wide ? 'false' : 'true',
      },
        h('div', { className: 'dbt-ledger-dock-row' },
          Tooltip
            ? h(Tooltip, { content: dockTriggerTip, placement: 'above', useDocumentPortal: props?.useDocumentPortal }, dockTriggerBtn)
            : dockTriggerBtn,
          wide
            ? (Tooltip ? h(Tooltip, { content: refreshTip, placement: 'above', useDocumentPortal: props?.useDocumentPortal }, refreshBtn) : refreshBtn)
            : null,
        ),
        wide && sources.some((src) => typeof src.reconnectAction === 'function')
          ? h('div', { className: 'dbt-source-list', style: { marginTop: 4 } },
            sources.filter((src) => typeof src.reconnectAction === 'function').map((src) => h('div', { key: src.id, className: 'dbt-source-row' },
              h('span', { className: 'dbt-ledger-dot is-expired', 'aria-hidden': true }),
              h('span', { className: 'dbt-source-name' }, src.label),
              h('button', {
                type: 'button',
                className: 'dbt-pulse-link',
                'data-testid': `dock-reconnect-${src.id}`,
                onClick: (ev: ClientEventLike) => { ev?.stopPropagation?.(); src.reconnectAction!() },
              }, t('heroReconnect')),
            )),
          )
          : null,
      )
    }) ?? (() => {}))
  }

  /**
   * Dynamic standalone-only `conversation.input.permission` lock.
   * Registered ONLY while `shellMode === 'standalone'` so shared DSH profiles
   * never shadow the native permission selector on coding sessions.
   */
  function registerDynamicPermissionLock(ctx: ClientHostContextLike, ns: string) {
    return createStandaloneSlotController(store, () => {
      let localDispose: (() => void) | null = null
      const injectDispose = ctx.slots?.inject?.('conversation.input.permission', () => {
        localDispose = ctx.slots?.register?.({
          name: 'conversation.input.permission',
          priority: -1,
          locale: ns,
        }, function DealsReadOnlyPermissionBadge(props: DockSlotProps) {
          const t = typeof props?.t === 'function' ? props.t : (k: string) => k
          const permBadge = h('span', {
            className: 'dbt-ro-perm-badge',
            'data-testid': 'deals-readonly-permission-badge',
          },
            h(Icon, { name: 'lock', size: 12 }),
            t('permissionLockedLabel'),
          )
          return Tooltip ? h(Tooltip, { content: t('permissionLockedTooltip'), placement: 'above', useDocumentPortal: props?.useDocumentPortal }, permBadge) : permBadge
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

  /** Seam #2: Segmented composer `+` menu (`[sources?, commands, anchors]`) & `伴读台` right button. */
  function registerComposerControls(ctx: ClientHostContextLike, ns: string) {
    const d1 = ctx.slots?.inject?.('conversation.input.left', () => ctx.slots?.register?.({
      name: 'conversation.input.left',
      id: 'deals-quick-menu',
      locale: ns,
      order: 20,
    }, function DealsInputQuickMenu(props: DockSlotProps) {
      // Unconditional top-level hooks
      const fusion = useFusionState()
      const [open, setOpen] = useState(false)
      const triggerRef = useRef(null as HTMLElement | null)
      const preset = readSessionPreset(props, ctx)
      const hookDraft = typeof props?.useInput === 'function'
        ? props.useInput((s) => s?.draft)
        : undefined

      if (preset !== 'deals') return null
      const t = typeof props?.t === 'function' ? props.t : (k: string) => k
      const snapshot = fusion.snapshot
      const sections: InputMenuSection[] = []

      // Segment 1 (Seam #2 reserved for Issue 02 session-scoped data source toggles)
      const extSources = fusion.seamExtensions?.inputMenuSourcesSection
      if (extSources) sections.push(extSources)

      // Segment 2: 경영命令 (commands)
      sections.push({
        id: 'commands',
        title: t('menuGroupCommands'),
        items: [
          {
            id: 'cmd-weekly',
            label: '/deals-weekly',
            description: t('menuCmdWeeklyDesc'),
            onSelect: () => {
              props?.inputActions?.setDraft?.(buildWeeklyCheckinPrompt(t))
              setOpen(false)
            },
          },
          {
            id: 'cmd-sandbox',
            label: '/sandbox',
            description: t('menuCmdSandboxDesc'),
            onSelect: () => {
              safeOpenRightTab(ctx, SANDBOX_TAB_KIND)
              setOpen(false)
            },
          },
        ],
      })

      // Segment 3: 业务对象锚定 (anchors)
      const anchors = snapshot?.ok ? buildAnchorOptions(snapshot).slice(0, 5) : []
      if (anchors.length > 0) {
        sections.push({
          id: 'anchors',
          title: t('menuGroupAnchors'),
          items: anchors.map((opt) => ({
            id: `anc-${opt.id}`,
            label: opt.shortLabel,
            description: formatAnchorDisplayId(opt.id),
            onSelect: () => {
              const cur = String(props?.input?.draft ?? hookDraft ?? '')
              props?.inputActions?.setDraft?.(`${cur}${cur ? ' ' : ''}${formatAnchorMention(t, opt.shortLabel, opt.id)}`)
              setOpen(false)
            },
          })),
        })
      }

      const toggleMenu = () => {
        setOpen((v: boolean) => !v)
      }

      const plusBtn = h('button', {
        ref: triggerRef,
        type: 'button',
        className: 'dbt-input-plus-btn',
        'data-testid': 'deals-input-plus-btn',
        'aria-expanded': open,
        'aria-haspopup': 'menu',
        'aria-label': t('menuOpenAria'),
        onClick: toggleMenu,
      },
        h(Icon, { name: 'book', size: 12 }),
        h('span', null, t('menuQuickLabel')),
      )

      return h('div', { className: 'dbt-input-menu-wrap' },
        Tooltip
          ? h(Tooltip, { content: t('dockPlusTip'), placement: 'above', useDocumentPortal: props?.useDocumentPortal }, plusBtn)
          : plusBtn,
        h(PortalPopover, {
          id: 'cockpit-input-menu',
          open,
          anchorRef: triggerRef,
          placement: 'above',
          width: 284,
          role: 'menu',
          className: 'dbt-input-popover',
          'data-testid': 'deals-input-menu-popover',
          useDocumentPortal: props?.useDocumentPortal,
          onClose: () => setOpen(false),
        },
          sections.map((sec) => h('div', { key: sec.id, className: 'dbt-menu-sec', 'data-menu-section': sec.id },
            h('div', { className: 'dbt-menu-sec-title' }, sec.title),
            sec.items.map((item) => h('button', {
              key: item.id,
              type: 'button',
              role: 'menuitem',
              disabled: item.disabled,
              className: `dbt-menu-item${item.disabled ? ' is-disabled' : ''}`,
              onClick: item.onSelect,
            },
              typeof item.checked === 'boolean'
                ? h('span', { className: `dbt-menu-check${item.checked ? ' is-on' : ''}`, 'aria-hidden': true }, item.checked ? '✓' : '')
                : null,
              h('span', { className: 'dbt-menu-item-body' },
                h('span', { className: 'dbt-menu-item-label' }, item.label),
                item.description ? h('span', { className: 'dbt-menu-item-desc' }, item.description) : null,
              ),
              item.badge ? h('span', { className: 'dbt-menu-item-badge' }, item.badge) : null,
            )),
            sec.footerAction
              ? h('button', {
                type: 'button',
                className: 'dbt-menu-footer-btn',
                onClick: () => { sec.footerAction!.onSelect(); setOpen(false) },
              }, sec.footerAction.label)
              : null,
          )),
        ),
      )
    }) ?? (() => {}))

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

    return () => { d1?.(); d2?.() }
  }

  /** Seam #4: Right-sidebar `deals-dossier`, `deals-sandbox` (`keepMounted: true`), and standalone guide chain. */
  function registerCompanionTabs(ctx: ClientHostContextLike, ns: string, t: TranslatorFn) {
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

  /** Seam #5: Slim Native Settings `settings.section` (`id: 'deals-butler'`, `order: -5`) — bridges cleanly to full-width `deals-config-hub` via native `props.close()`. */
  function registerSettingsSection(ctx: ClientHostContextLike, ns: string, t: TranslatorFn) {
    return ctx.slots?.inject?.('settings.section', () => ctx.slots?.register?.({
      name: 'settings.section',
      id: 'deals-butler',
      order: -5,
      label: () => t('brandName'),
      locale: ns,
    }, function DealsSettingsSection(props: DockSlotProps) {
      const fusion = useFusionState()
      const translate = typeof props?.t === 'function' ? props.t : t
      const snapshot = fusion.snapshot
      const isStandalone = fusion.shellMode === 'standalone'
      const coverage = buildCoverageCounts(snapshot)
      const extraCount = fusion.seamExtensions?.extraSources?.length ?? 0

      const jumpToHub = (tab: 'sources' | 'lineage' | 'rules' | 'advanced') => {
        if (typeof props?.close === 'function') {
          try { props.close() } catch { /* noop */ }
        }
        if (typeof deps.connectorStore?.openConfigHub === 'function') {
          deps.connectorStore.openConfigHub(tab)
        }
      }

      return h('div', { className: 'dbt-settings-section', 'data-testid': 'deals-settings-section' },
        h('div', { className: 'dbt-settings-sources-card', 'data-testid': 'settings-data-sources-entry' },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' } },
            h('strong', null, isStandalone ? translate('settingsHubUpgradeTitle') : translate('settingsSourcesTitle')),
            h(Badge, { tone: 'success' }, translate('dockProtectedShort')),
          ),
          h('p', { className: 'dbt-detail-note', style: { margin: 0 } },
            isStandalone ? translate('settingsHubUpgradeDesc') : translate('settingsSourcesSharedDesc')),
          isStandalone
            ? h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                'data-testid': 'settings-open-config-hub-btn',
                onClick: () => jumpToHub('sources'),
              }, translate('settingsOpenHubBtn')),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'settings-quick-lineage-btn',
                onClick: () => jumpToHub('lineage'),
              }, translate('settingsQuickLineage')),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'settings-quick-rules-btn',
                onClick: () => jumpToHub('rules'),
              }, translate('settingsQuickRules')),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'settings-quick-advanced-btn',
                onClick: () => jumpToHub('advanced'),
              }, translate('settingsQuickAdvanced')),
            )
            : h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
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
    }) ?? (() => {}))
  }

  /** Optional native DSH services: `resources`, `inputTriggers`, `shortcuts`, `contextMenus`. */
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

    // 2. Native `/` and `@` input trigger sources (scoped to `deals` sessions only)
    ctx.inject(['inputTriggers'], (subCtx: ClientHostContextLike) => {
      const isDealsSession = (session: { readonly sessionId?: string } | null | undefined) => {
        const sessions = (ctx?.get?.('sessions') ?? ctx?.sessions) as ClientHostContextLike['sessions']
        const sid = session?.sessionId
        if (!sessions?.list?.getSnapshot || !sid) return store.getSnapshot().shellMode === 'standalone'
        const pv = sessions.list.getSnapshot()?.byId?.[sid]?.projectionValues as { readonly agentPreset?: string } | undefined
        return pv?.agentPreset === 'deals'
      }
      subCtx.effect?.(() => subCtx.inputTriggers?.registerSource?.({
        trigger: '/',
        name: 'deals-commands',
        order: 20,
        async candidates(session: { readonly sessionId?: string } | null | undefined, req: { readonly query?: string } | null | undefined) {
          if (!isDealsSession(session)) return []
          const q = String(req?.query ?? '').toLowerCase()
          const list = [
            { name: 'weekly', label: t('triggerWeeklyLabel'), description: t('menuCmdWeeklyDesc'), value: 'weekly' },
            { name: 'sandbox', label: t('sandboxTitle'), description: t('menuCmdSandboxDesc'), value: 'sandbox' },
            { name: 'quote', label: t('questions.quote'), description: t('triggerQuoteDesc'), value: 'quote' },
          ]
          return q ? list.filter((c) => c.name.includes(q) || c.label.toLowerCase().includes(q)) : list
        },
        onPick(pick: { readonly candidate?: { readonly value?: string } } | null | undefined) {
          const val = pick?.candidate?.value
          if (val === 'sandbox') {
            safeOpenRightTab(ctx, SANDBOX_TAB_KIND)
            return { text: '' }
          }
          if (val === 'weekly') return { text: buildWeeklyCheckinPrompt(t) }
          if (val === 'quote') return { text: buildQuickQuoteCheckPrompt(t) }
          return undefined
        },
        async matchEnter(session: { readonly sessionId?: string } | null | undefined, line: string) {
          if (!isDealsSession(session)) return undefined
          const trimmed = line.trim()
          if (trimmed === '/sandbox') {
            safeOpenRightTab(ctx, SANDBOX_TAB_KIND)
            return { text: '' }
          }
          return undefined
        },
      }), 'deals-butler: slash trigger source')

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

    // 3b. Native `/deal` popupSelect decoration (standalone `deals` sessions only)
    registerDealCommandUi(ctx as Parameters<typeof registerDealCommandUi>[0], store, t)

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
   * Dynamic standalone-only full-width `main` panel `deals-config-hub`.
   * Zero registration in shared profiles; cleanly disposes on mode switch / unload.
   */
  function registerDynamicConfigHubPanel(ctx: ClientHostContextLike, ns: string, fallbackT: TranslatorFn) {
    let activeDispose: (() => void) | null = null
    let mounted = true
    const HubComp = function DealsConfigHubPanel(props: DockSlotProps) {
      if (typeof deps.ConfigHubView !== 'function') return null
      return h(deps.ConfigHubView, { t: typeof props?.t === 'function' ? props.t : fallbackT })
    }
    const sync = () => {
      if (!mounted) return
      const isStandalone = store.getSnapshot().shellMode === 'standalone'
      if (isStandalone && activeDispose === null) {
        let localDispose: (() => void) | null = null
        const injectDispose = ctx.slots?.inject?.('main', () => {
          localDispose = ctx.slots?.register?.({
            name: 'main',
            key: CONFIG_HUB_PANEL_ID,
            locale: ns,
          }, HubComp) ?? null
          deps.connectorStore?.setConfigHubMounted?.(true)
          return () => {
            deps.connectorStore?.setConfigHubMounted?.(false)
            localDispose?.()
            localDispose = null
          }
        })
        activeDispose = () => {
          deps.connectorStore?.setConfigHubMounted?.(false)
          localDispose?.()
          localDispose = null
          if (typeof injectDispose === 'function') injectDispose()
        }
      } else if (!isStandalone && activeDispose !== null) {
        const d = activeDispose
        activeDispose = null
        d()
      }
    }
    sync()
    const off = store.subscribe(sync)
    return () => {
      mounted = false
      off()
      if (activeDispose !== null) {
        const d = activeDispose
        activeDispose = null
        d()
      }
    }
  }

  return {
    registerFooterLedgerDock,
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
