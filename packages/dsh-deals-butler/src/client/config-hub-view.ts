/**
 * V11 Scheme A Dedicated Workspace Panels (`deals-ledger`, `deals-rules`,
 * `deals-integrations`) mounted as standalone-only `main` + `sidebar.panellist`
 * items right below `眼前生意`. Eliminates L1 horizontal hub tabs:
 * - `deals-ledger` (`forcedTab: 'sources'`): local folder + synced cloud + full `LineageCardView` above the fold (or 2-step cold-start onboarding)
 * - `deals-rules` (`forcedTab: 'rules'`): `RulesStudioView` (7 archetypes + live BigInt preview)
 * - `deals-integrations` (`forcedTab: 'advanced'`): 2-perspective `ConfigBayView` + quiet collapsible office connectors
 */
import type { ClientComponent, ClientEventLike, ClientSnapshotLike, ReactLike, RenderFactorySlotFn, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { SessionStore } from './session-store/index.ts'
import { createStoreHook } from './store-hook.ts'
import {
  INTEGRATIONS_PANEL_ID,
  LEDGER_PANEL_ID,
  RULES_PANEL_ID,
  type ConfigHubTab,
  type ConnectorOverlayStore,
} from './connector-model.ts'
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

    const forcedTab: Exclude<ConfigHubTab, 'lineage'> | undefined = props?.forcedTab === 'sources'
      ? 'sources'
      : (props?.forcedTab === 'rules' ? 'rules' : (props?.forcedTab === 'advanced' ? 'advanced' : undefined))
    const activeTab: Exclude<ConfigHubTab, 'lineage'> = forcedTab ?? (conn.hubTab === 'lineage' ? 'sources' : (conn.hubTab ?? 'sources'))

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

    const offlineToggle = h('label', { className: 'dbt-intake-offline-toggle' },
      h('input', {
        type: 'checkbox',
        checked: conn.offlineMode,
        'data-testid': 'intake-offline-toggle',
        onChange: (ev: ClientEventLike) => deps.connectorStore.setOfflineMode(Boolean(ev?.target?.checked)),
      }),
      t('intakeOfflineLabel'),
    )

    const headerTitle = activeTab === 'sources'
      ? t('navLedgerTitle')
      : (activeTab === 'rules' ? t('navRulesTitle') : t('navIntegrationsTitle'))
    const headerSub = activeTab === 'sources'
      ? t('ledgerSubtitle')
      : (activeTab === 'rules' ? t('rulesSubtitle') : t('integrationsSubtitle'))
    const panelKey = activeTab === 'sources'
      ? LEDGER_PANEL_ID
      : (activeTab === 'rules' ? RULES_PANEL_ID : INTEGRATIONS_PANEL_ID)

    const origin = conn.deepLinkOrigin ?? null

    const coldStartLedger = h('div', { className: 'dbt-cold-start-card', 'data-testid': 'ledger-cold-empty' },
      h('div', { className: 'dbt-intake-local-copy' },
        h('span', { className: 'dbt-intake-glyph is-local', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 18 })),
        h('div', null,
          h('strong', null, t('ledgerColdTitle')),
          h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('ledgerColdDesc')),
        ),
      ),
      h('div', { className: 'dbt-cold-steps' },
        h('div', { className: 'dbt-cold-step' },
          h(Badge, { tone: 'success' }, t('ledgerColdStep1Badge')),
          h('strong', null, t('ledgerColdStep1Title')),
          h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('ledgerColdStep1Desc')),
        ),
        h('div', { className: 'dbt-cold-step' },
          h(Badge, { tone: 'neutral' }, t('ledgerColdStep2Badge')),
          h('strong', null, t('ledgerColdStep2Title')),
          h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('ledgerColdStep2Desc')),
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-btn-primary',
            'data-testid': 'ledger-cold-open-wizard-btn',
            onClick: () => deps.connectorStore.openConfigHub('advanced', 'ai', undefined, { originLabel: t('navLedgerTitle') }),
          }, t('ledgerColdStep2Btn')),
        ),
      ),
    )

    const officeConnectorsSlot = h(deps.ConnectorIntakeView, {
      t,
      state: conn,
      snapshot,
      inline: true,
      section: 'office-compact',
      renderFactorySlot,
    })

    return h('div', {
      ref: rootRef,
      className: 'dbt-hub-root dbt-studio-shell',
      'data-testid': 'deals-config-hub',
      'data-hub-panel': panelKey,
      'data-lineage-count': String(lineageCount),
    },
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
              h('h1', { className: 'dbt-hub-title' }, headerTitle),
              h(Badge, { tone: 'success' },
                h(Icon, { name: 'lock', size: 11 }),
                t('studioModeBadge'),
              ),
            ),
            h('p', { className: 'dbt-hub-sub' }, headerSub),
          ),
        ),
        h('div', { className: 'dbt-hub-header-actions' },
          activeTab === 'advanced'
            ? offlineToggle
            : (Tooltip ? h(Tooltip, { content: refreshTip, placement: 'below' }, refreshBtn) : refreshBtn),
        ),
      ),

      h('div', { className: 'dbt-hub-inner' },
        h('div', { className: 'dbt-hub-body' },
          activeTab === 'sources'
            ? h('div', { className: 'dbt-hub-inline-pane', 'data-testid': 'deals-ledger-pane' },
              snapshot?.ok
                ? [
                  h(deps.ConnectorIntakeView, {
                    key: 'ledger-top',
                    t,
                    state: conn,
                    snapshot,
                    inline: true,
                    section: 'ledger-top',
                    renderFactorySlot,
                  }),
                  h('section', { key: 'lineage', className: 'dbt-hub-section-divider', 'data-testid': 'hub-sources-lineage' },
                    h('h2', { className: 'dbt-hub-section-title' }, t('hubSectionLineageTitle')),
                    h(deps.LineageCardView, { t, data: snapshot }),
                  ),
                ]
                : coldStartLedger,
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
                    onClick: () => deps.connectorStore.openConfigHub('sources'),
                  }, t('hubGoSources')),
                ))
              : h(deps.ConfigBayView, {
                t,
                state: conn,
                snapshot,
                inline: true,
                renderFactorySlot,
                officeConnectorsSlot,
              }),
        ),
      ),
      h('nav', {
        className: 'dbt-mobile-bottom-nav is-four-col',
        'data-testid': 'deals-mobile-bottom-nav',
        'aria-label': headerTitle,
      },
        h('button', {
          type: 'button',
          className: 'dbt-mobile-nav-btn',
          onClick: () => deps.connectorStore.returnFromConfigHub('deals', true),
        }, t('mobileNavHome')),
        h('button', {
          type: 'button',
          className: `dbt-mobile-nav-btn${activeTab === 'sources' ? ' is-active' : ''}`,
          onClick: () => deps.connectorStore.openConfigHub('sources'),
        }, t('mobileNavLedger')),
        h('button', {
          type: 'button',
          className: `dbt-mobile-nav-btn${activeTab === 'rules' ? ' is-active' : ''}`,
          onClick: () => deps.connectorStore.openConfigHub('rules'),
        }, t('mobileNavRules')),
        h('button', {
          type: 'button',
          className: `dbt-mobile-nav-btn${activeTab === 'advanced' ? ' is-active' : ''}`,
          onClick: () => deps.connectorStore.openConfigHub('advanced'),
        }, t('mobileNavIntegrations')),
      ),
    )
  }
}
