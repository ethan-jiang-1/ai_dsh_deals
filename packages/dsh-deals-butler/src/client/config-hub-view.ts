/**
 * V10 Full-Width Workspace Settings Hub (`main` slot `deals-config-hub` +
 * standalone `sidebar.panellist` entry `管家设置` directly below `眼前生意`).
 * Consolidates 4 prior tabs into 3 clear boss-facing tabs:
 * 1. Sources & Read Files (`ConnectorIntakeView` inline + `LineageCardView` with raw paths collapsed)
 * 2. Deal Rules (`RulesStudioView` split form + live BigInt preview)
 * 3. Advanced (`ConfigBayView` Live Read-Only Wizard + IT 4-tab console)
 */
import type { ClientComponent, ClientSnapshotLike, ReactLike, RenderFactorySlotFn, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { SessionStore } from './session-store/index.ts'
import { createStoreHook } from './store-hook.ts'
import type { ConfigHubTab, ConnectorOverlayStore } from './connector-model.ts'
import type { RulesConfigDraft } from './customization-view.ts'
import { formatDateTime, type UiPrimitives } from './helpers.ts'
import { collectSnapshotSources, resolveDisplayRulesSource } from './snapshot-summary.ts'

export function createConfigHubView(
  React: ReactLike,
  ui: Pick<UiPrimitives, 'h' | 'Badge' | 'Icon'> & Partial<Pick<UiPrimitives, 'Tooltip'>>,
  deps: {
    fusionStore: Pick<SessionStore, 'getSnapshot' | 'subscribe'> & Partial<Pick<SessionStore, 'setSnapshotData' | 'forceRefresh'>>
    connectorStore: ConnectorOverlayStore
    ConnectorIntakeView: ClientComponent
    ConfigBayView: ClientComponent
    LineageCardView: ClientComponent
    RulesStudioView: ClientComponent
    snapshotUrl?: string
  },
) {
  const snapshotUrl = deps.snapshotUrl ?? '/deals-butler/snapshot'
  const { h, Badge, Icon, Tooltip } = ui
  const { useEffect, useState } = React
  const useRef = React.useRef ?? (<T,>(init: T) => ({ current: init }))

  const useFusionState = createStoreHook(React, deps.fusionStore)
  const useConnectorState = createStoreHook(React, deps.connectorStore)

  return function ConfigHubView(props: UnknownRecord) {
    // Unconditional top-level hooks for Rules of Hooks invariance
    const fusion = useFusionState()
    const conn = useConnectorState()
    const [refreshing, setRefreshing] = useState(false)
    const [refreshDone, setRefreshDone] = useState(false)
    const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const mountedRef = useRef(true)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const activeTab: ConfigHubTab = conn.hubTab === 'lineage' ? 'sources' : (conn.hubTab ?? 'sources')

    useEffect(() => {
      mountedRef.current = true
      deps.connectorStore.ensureRemoteSynced?.()
      void deps.connectorStore.syncHostConnectorRuntime?.()
      return () => {
        mountedRef.current = false
        if (doneTimerRef.current !== null) {
          clearTimeout(doneTimerRef.current)
          doneTimerRef.current = null
        }
      }
    }, [])

    useEffect(() => {
      if (rootRef.current) rootRef.current.scrollTop = 0
    }, [activeTab])

    const t: TranslatorFn = typeof props?.t === 'function' ? (props.t as TranslatorFn) : (k: string) => k
    const renderFactorySlot = typeof props?.renderFactorySlot === 'function' ? (props.renderFactorySlot as RenderFactorySlotFn) : undefined
    if (fusion.shellMode !== 'standalone') return null

    const snapshot = fusion.snapshot
    const lineageCount = (() => {
      if (!snapshot?.ok) return 0
      const collected = collectSnapshotSources(snapshot)
      const rulesSource = resolveDisplayRulesSource(snapshot)
      return collected.tables.length + collected.docs.length + collected.snapshots.length + (rulesSource ? 1 : 0)
    })()

    const tabs: Array<{ id: Exclude<ConfigHubTab, 'lineage'>; label: string; count?: string }> = [
      { id: 'sources', label: t('hubTabSources'), ...(lineageCount > 0 ? { count: String(lineageCount) } : {}) },
      { id: 'rules', label: t('hubTabRules') },
      { id: 'advanced', label: t('hubTabAdvanced') },
    ]

    const handleRefresh = () => {
      if (typeof fetch !== 'function' || typeof deps.fusionStore?.forceRefresh !== 'function' || refreshing) return
      if (doneTimerRef.current !== null) {
        clearTimeout(doneTimerRef.current)
        doneTimerRef.current = null
      }
      setRefreshing(true)
      setRefreshDone(false)
      void deps.connectorStore.syncHostConnectorRuntime?.()
      void deps.fusionStore.forceRefresh(fetch, snapshotUrl)
        .then(() => {
          if (!mountedRef.current) return
          const latest = deps.fusionStore.getSnapshot()
          const status = latest.loadState?.status
          if (status === 'stale' || status === 'error' || latest.snapshotError != null) {
            setRefreshDone(false)
            return
          }
          setRefreshDone(true)
          if (typeof setTimeout === 'function') {
            doneTimerRef.current = setTimeout(() => {
              doneTimerRef.current = null
              if (mountedRef.current) setRefreshDone(false)
            }, 1600)
          }
        })
        .finally(() => {
          if (mountedRef.current) setRefreshing(false)
        })
    }

    const applyArchetypesUpdate = (nextArchetypes: unknown, nextSignature?: string) => {
      const latest = deps.fusionStore?.getSnapshot?.()
      const latestSnapshot = latest?.snapshot ?? null
      if (!latestSnapshot?.ok || typeof deps.fusionStore?.setSnapshotData !== 'function') return
      deps.fusionStore.setSnapshotData({
        ...latestSnapshot,
        archetypes: nextArchetypes as ClientSnapshotLike['archetypes'],
        ...(typeof nextSignature === 'string' && nextSignature ? { ledgerSignature: nextSignature } : {}),
      })
      if (typeof fetch === 'function' && typeof deps.fusionStore?.forceRefresh === 'function') {
        const params = new URLSearchParams()
        if (typeof latestSnapshot.asOf === 'string' && latestSnapshot.asOf.trim() !== '') params.set('asOf', latestSnapshot.asOf.trim())
        if (typeof latestSnapshot.quarter === 'string' && latestSnapshot.quarter.trim() !== '') params.set('quarter', latestSnapshot.quarter.trim())
        const qs = params.toString()
        void deps.fusionStore.forceRefresh(fetch, qs ? `${snapshotUrl}?${qs}` : snapshotUrl)
      }
    }

    const lastReadText = snapshot?.generatedAt ? ` · ${t('dockRefreshLastAt')} ${formatDateTime(snapshot.generatedAt)}` : ''
    const refreshTip = `${refreshDone ? t('refreshDone') : t('dockRefreshTip')}${lastReadText}`
    const refreshBtn = h('button', {
      type: 'button',
      className: `dbt-btn dbt-hub-refresh-btn${refreshing ? ' is-spinning' : ''}${refreshDone ? ' is-done' : ''}`,
      'data-testid': 'deals-ledger-quick-refresh',
      'aria-label': refreshDone ? t('refreshDone') : t('refresh'),
      disabled: refreshing,
      onClick: handleRefresh,
    },
      h(Icon, { name: refreshDone ? 'check' : 'refresh', size: 13 }),
      h('span', null, refreshDone ? t('refreshDone') : t('refresh')),
    )

    const origin = conn.deepLinkOrigin ?? null

    return h('div', { ref: rootRef, className: 'dbt-hub-root dbt-studio-shell', 'data-testid': 'deals-config-hub' },
      origin
        ? h('div', { className: 'dbt-hub-context-strip', 'data-testid': 'config-hub-context-return' },
          h('span', null, t('hubDeepLinkFrom').replace('{origin}', origin.label)),
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-studio-return-btn',
            'data-testid': 'config-hub-return-btn',
            onClick: () => deps.connectorStore.returnFromConfigHub(),
          }, t('hubReturnOrigin')),
        )
        : null,
      h('header', { className: 'dbt-studio-topbar is-light', 'data-testid': 'studio-mode-topbar' },
        h('div', { className: 'dbt-studio-topbar-left' },
          h('div', { className: 'dbt-studio-topbar-copy' },
            h('div', { className: 'dbt-hub-title-row' },
              h('h1', { className: 'dbt-hub-title' }, t('hubNavTitle')),
              h(Badge, { tone: 'success' },
                h(Icon, { name: 'lock', size: 11 }),
                t('studioModeBadge'),
              ),
            ),
            h('p', { className: 'dbt-hub-sub' }, t('hubSubtitle')),
          ),
        ),
        h('div', { className: 'dbt-hub-header-actions' },
          Tooltip ? h(Tooltip, { content: refreshTip, placement: 'below' }, refreshBtn) : refreshBtn,
        ),
      ),

      h('div', { className: 'dbt-hub-inner' },
        h('nav', { className: 'dbt-hub-tabs', role: 'tablist', 'aria-label': t('hubNavTitle') },
          tabs.map((tab) => {
            const isSelected = activeTab === tab.id
            return h('button', {
              key: tab.id,
              type: 'button',
              role: 'tab',
              'aria-selected': isSelected,
              className: `dbt-hub-tab${isSelected ? ' is-active' : ''}`,
              'data-testid': `config-hub-tab-${tab.id}`,
              onClick: () => deps.connectorStore.setHubTab(tab.id),
            },
              h('span', null, tab.label),
              tab.count ? h('span', { className: 'dbt-hub-tab-count dbt-tabular' }, tab.count) : null,
            )
          }),
        ),

        h('div', { className: 'dbt-hub-body' },
          activeTab === 'sources'
            ? h('div', { className: 'dbt-hub-inline-pane' },
              h(deps.ConnectorIntakeView, { t, state: conn, snapshot, inline: true, renderFactorySlot }),
              h('section', { className: 'dbt-hub-section-divider', 'data-testid': 'hub-sources-lineage' },
                h('h2', { className: 'dbt-hub-section-title' }, t('hubSectionLineageTitle')),
                snapshot?.ok
                  ? h(deps.LineageCardView, { t, data: snapshot })
                  : h('div', { className: 'dbt-hub-empty' },
                    h(Icon, { name: 'folder', size: 22 }),
                    h('strong', null, t('emptyTitle')),
                    h('p', { className: 'dbt-detail-note' }, t('hubColdLineageDesc')),
                  ),
              ),
            )
            : activeTab === 'rules'
              ? (snapshot?.ok
                ? h(deps.RulesStudioView, {
                  t,
                  data: snapshot,
                  splitLayout: true,
                  draft: conn.rulesDraft ?? null,
                  onDraftChange: (next: RulesConfigDraft | null) => deps.connectorStore.setRulesDraft(next),
                  selectedArchetypeId: conn.selectedArchetypeId ?? null,
                  onSelectArchetype: (id: string) => deps.connectorStore.setSelectedArchetypeId?.(id),
                  onReturnToFrontDesk: () => deps.connectorStore.returnFromConfigHub(),
                  onArchetypesUpdated: applyArchetypesUpdate,
                })
                : h('div', { className: 'dbt-hub-empty' },
                  h(Icon, { name: 'sliders', size: 22 }),
                  h('strong', null, t('hubColdRulesTitle')),
                  h('p', { className: 'dbt-detail-note' }, t('hubColdRulesDesc')),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => deps.connectorStore.setHubTab('sources'),
                  }, t('hubGoSources')),
                ))
              : h(deps.ConfigBayView, { t, state: conn, snapshot, inline: true, renderFactorySlot }),
        ),
      ),
      h('nav', {
        className: 'dbt-mobile-bottom-nav',
        'data-testid': 'deals-mobile-bottom-nav',
        'aria-label': t('hubNavTitle'),
      },
        h('button', {
          type: 'button',
          className: 'dbt-mobile-nav-btn',
          onClick: () => deps.connectorStore.returnFromConfigHub('deals', true),
        }, t('mobileNavHome')),
        h('button', {
          type: 'button',
          className: 'dbt-mobile-nav-btn',
          onClick: () => deps.connectorStore.returnFromConfigHub('deals', false),
        }, t('mobileNavChat')),
        h('button', {
          type: 'button',
          className: 'dbt-mobile-nav-btn is-active',
          onClick: () => deps.connectorStore.setHubTab(activeTab),
        }, t('mobileNavConfig')),
      ),
    )
  }
}
