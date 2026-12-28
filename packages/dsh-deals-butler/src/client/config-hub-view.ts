/**
 * V6.1 Full-Width Workspace Data & Configuration Hub (`main` slot `deals-config-hub`).
 * Standalone-only full-width panel with 4 spacious tabs:
 * 1. Common Sources (inline boss-friendly 3x2 grid, 21-term zero-jargon, EN zero-CJK)
 * 2. Read Ledger & Sources (full-width 4 KPIs + @container responsive 2-col lineage cards)
 * 3. Business Rules (full-width 2-col split form + live BigInt preview + incremental JSON)
 * 4. Advanced & Guided Setup (inline AI Concierge 64/36 + IT 4-tab console)
 */
import type { ClientComponent, ClientSnapshotLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { ConfigHubTab, ConnectorOverlayStore } from './connector-model.ts'
import type { RulesConfigDraft } from './customization-view.ts'
import type { UiPrimitives } from './helpers.ts'
import { collectSnapshotSources, resolveDisplayRulesSource } from './snapshot-summary.ts'

interface FusionStoreLike {
  getSnapshot(): { readonly shellMode?: string; readonly snapshot?: ClientSnapshotLike | null }
  subscribe(listener: () => void): () => void
  setSnapshotData?(next: ClientSnapshotLike | null): void
  forceRefresh?(fetchFn: typeof fetch, url: string): Promise<unknown> | unknown
}

export function createConfigHubView(
  React: ReactLike,
  ui: Pick<UiPrimitives, 'h' | 'Badge' | 'Icon'>,
  deps: {
    fusionStore: FusionStoreLike
    connectorStore: ConnectorOverlayStore
    ConnectorIntakeView: ClientComponent
    ConfigBayView: ClientComponent
    LineageCardView: ClientComponent
    RulesStudioView: ClientComponent
  },
) {
  const { h, Badge, Icon } = ui
  const { useEffect, useState } = React

  const useFusionState = typeof React.useSyncExternalStore === 'function'
    ? () => React.useSyncExternalStore!(deps.fusionStore.subscribe, deps.fusionStore.getSnapshot, deps.fusionStore.getSnapshot)
    : () => {
      const [fusion, setFusion] = useState(() => deps.fusionStore.getSnapshot())
      useEffect(() => {
        const off = deps.fusionStore.subscribe(() => setFusion(deps.fusionStore.getSnapshot()))
        setFusion((prev) => {
          const cur = deps.fusionStore.getSnapshot()
          return cur === prev ? prev : cur
        })
        return off
      }, [])
      return fusion
    }
  const useConnectorState = typeof React.useSyncExternalStore === 'function'
    ? () => React.useSyncExternalStore!(deps.connectorStore.subscribe, deps.connectorStore.getSnapshot, deps.connectorStore.getSnapshot)
    : () => {
      const [conn, setConn] = useState(() => deps.connectorStore.getSnapshot())
      useEffect(() => {
        const off = deps.connectorStore.subscribe(() => setConn(deps.connectorStore.getSnapshot()))
        setConn((prev) => {
          const cur = deps.connectorStore.getSnapshot()
          return cur === prev ? prev : cur
        })
        return off
      }, [])
      return conn
    }

  return function ConfigHubView(props: UnknownRecord) {
    const fusion = useFusionState()
    const conn = useConnectorState()

    const t: TranslatorFn = typeof props?.t === 'function' ? (props.t as TranslatorFn) : (k: string) => k
    if (fusion.shellMode !== 'standalone') return null

    const snapshot = fusion.snapshot
    const activeTab: ConfigHubTab = conn.hubTab ?? 'sources'
    const connectedCount = deps.connectorStore.getActiveSourceCount()
    const lineageCount = (() => {
      if (!snapshot?.ok) return 0
      const collected = collectSnapshotSources(snapshot)
      const rulesSource = resolveDisplayRulesSource(snapshot)
      return collected.tables.length + collected.docs.length + collected.snapshots.length + (rulesSource ? 1 : 0)
    })()

    const tabs: Array<{ id: ConfigHubTab; label: string; count?: string }> = [
      { id: 'sources', label: t('hubTabSources'), count: String(connectedCount + 1) },
      { id: 'lineage', label: t('hubTabLineage'), ...(lineageCount > 0 ? { count: String(lineageCount) } : {}) },
      { id: 'rules', label: t('hubTabRules') },
      { id: 'advanced', label: t('hubTabAdvanced') },
    ]

    const returnLabel = conn.previousPanelId === null ? t('hubReturnSession') : t('studioReturnFrontDesk')
    const applyArchetypesUpdate = (nextArchetypes: unknown, nextSignature?: string) => {
      // BUG-367: read the store at callback time — the render-time `snapshot` may be stale after an
      // in-flight refresh (asOf/ledgerSignature must not roll back to the old closure).
      const latest = deps.fusionStore?.getSnapshot?.()
      const latestSnapshot = latest?.snapshot ?? snapshot
      if (!latestSnapshot?.ok || typeof deps.fusionStore?.setSnapshotData !== 'function') return
      deps.fusionStore.setSnapshotData({
        ...latestSnapshot,
        archetypes: nextArchetypes as ClientSnapshotLike['archetypes'],
        ...(typeof nextSignature === 'string' && nextSignature ? { ledgerSignature: nextSignature } : {}),
      })
      if (typeof fetch === 'function' && typeof deps.fusionStore?.forceRefresh === 'function') {
        void deps.fusionStore.forceRefresh(fetch, '/deals-butler/snapshot')
      }
    }

    return h('div', { className: 'dbt-hub-root dbt-studio-shell', 'data-testid': 'deals-config-hub' },
      h('header', { className: 'dbt-studio-topbar is-light', 'data-testid': 'studio-mode-topbar' },
        h('div', { className: 'dbt-studio-topbar-left' },
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-studio-return-btn',
            'data-testid': 'config-hub-return-btn',
            onClick: () => deps.connectorStore.returnFromConfigHub(),
          }, returnLabel),
          h('div', { className: 'dbt-studio-topbar-copy' },
            h('div', { className: 'dbt-hub-title-row' },
              h('h1', { className: 'dbt-hub-title' }, t('studioModeTitle')),
              h(Badge, { tone: 'success' },
                h(Icon, { name: 'lock', size: 11 }),
                t('studioModeBadge'),
              ),
            ),
            h('p', { className: 'dbt-hub-sub' }, t('hubSubtitle')),
          ),
        ),
      ),

      h('div', { className: 'dbt-hub-inner' },
        h('nav', { className: 'dbt-hub-tabs', role: 'tablist', 'aria-label': t('hubTitle') },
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
            ? h(deps.ConnectorIntakeView, { t, state: conn, snapshot, inline: true })
            : activeTab === 'lineage'
              ? (snapshot?.ok
                ? h(deps.LineageCardView, { t, data: snapshot })
                : h('div', { className: 'dbt-hub-empty' },
                  h(Icon, { name: 'folder', size: 22 }),
                  h('strong', null, t('emptyTitle')),
                  h('p', { className: 'dbt-detail-note' }, t('hubColdLineageDesc')),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => deps.connectorStore.setHubTab('sources'),
                  }, t('hubGoSources')),
                ))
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
                : h(deps.ConfigBayView, { t, state: conn, snapshot, inline: true }),
        ),
      ),
      h('nav', {
        className: 'dbt-mobile-bottom-nav',
        'data-testid': 'deals-mobile-bottom-nav',
        'aria-label': t('studioModeTitle'),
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
