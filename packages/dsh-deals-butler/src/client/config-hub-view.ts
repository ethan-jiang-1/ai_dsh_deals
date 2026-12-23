/**
 * V6.1 Full-Width Workspace Data & Configuration Hub (`main` slot `deals-config-hub`).
 * Standalone-only full-width panel with 4 spacious tabs:
 * 1. Common Sources (inline boss-friendly 3x2 grid, 21-term zero-jargon, EN zero-CJK)
 * 2. Read Ledger & Sources (full-width 4 KPIs + @container responsive 2-col lineage cards)
 * 3. Business Rules (full-width 2-col split form + live BigInt preview + incremental JSON)
 * 4. Advanced & Guided Setup (inline AI Concierge 64/36 + IT 4-tab console)
 */
import type { ConfigHubTab } from './connector-model.ts'

export function createConfigHubView(
  React: any,
  ui: any,
  deps: {
    fusionStore: any
    connectorStore: any
    ConnectorIntakeView: any
    ConfigBayView: any
    LineageCardView: any
    RulesStudioView: any
  },
) {
  const { h, Badge, Icon } = ui
  const { useEffect, useState } = React

  return function ConfigHubView(props: any) {
    const [fusion, setFusion] = useState(() => deps.fusionStore.getSnapshot())
    const [conn, setConn] = useState(() => deps.connectorStore.getSnapshot())
    useEffect(() => deps.fusionStore.subscribe(() => setFusion(deps.fusionStore.getSnapshot())), [])
    useEffect(() => deps.connectorStore.subscribe(() => setConn(deps.connectorStore.getSnapshot())), [])

    const t = typeof props?.t === 'function' ? props.t : (k: string) => k
    if (fusion.shellMode !== 'standalone') return null

    const snapshot = fusion.snapshot
    const activeTab: ConfigHubTab = conn.hubTab ?? 'sources'
    const connectedCount = deps.connectorStore.getActiveSourceCount()
    const lineageCount = (() => {
      if (!snapshot?.ok) return 0
      const files = new Set<string>()
      for (const part of [snapshot.overview, snapshot.health, snapshot.quotes]) {
        for (const item of part?.sources?.read ?? []) {
          if (item?.kind === 'table' || item?.kind === 'document') {
            files.add(`${item.kind}|${item.file}`)
          }
        }
      }
      return files.size
    })()

    const tabs: Array<{ id: ConfigHubTab; label: string; count?: string }> = [
      { id: 'sources', label: t('hubTabSources'), count: String(connectedCount + 1) },
      { id: 'lineage', label: t('hubTabLineage'), ...(lineageCount > 0 ? { count: String(lineageCount) } : {}) },
      { id: 'rules', label: t('hubTabRules') },
      { id: 'advanced', label: t('hubTabAdvanced') },
    ]

    const returnLabel = conn.previousPanelId === null ? t('hubReturnSession') : t('hubReturnHome')

    return h('div', { className: 'dbt-hub-root', 'data-testid': 'deals-config-hub' },
      h('div', { className: 'dbt-hub-inner' },
        h('header', { className: 'dbt-hub-head' },
          h('div', { className: 'dbt-hub-head-copy' },
            h('div', { className: 'dbt-hub-title-row' },
              h('h1', { className: 'dbt-hub-title' }, t('hubTitle')),
              h(Badge, { tone: 'success' },
                h(Icon, { name: 'lock', size: 11 }),
                t('dockProtectedShort'),
              ),
            ),
            h('p', { className: 'dbt-hub-sub' }, t('hubSubtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'config-hub-return-btn',
            onClick: () => deps.connectorStore.returnFromConfigHub(),
          }, returnLabel),
        ),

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
            ? h(deps.ConnectorIntakeView, { t, state: conn, inline: true })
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
                    onDraftChange: (next: any) => deps.connectorStore.setRulesDraft(next),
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
    )
  }
}
