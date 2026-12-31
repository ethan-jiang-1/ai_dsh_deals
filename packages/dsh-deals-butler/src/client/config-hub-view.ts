/**
 * Minke UI/UX 1.0 (V12) Dedicated Workspace Panels (`deals-ledger`, `deals-rules`,
 * `deals-integrations`) mounted as standalone-only `main` + `sidebar.panellist`
 * items right below `眼前生意`:
 * - `deals-ledger` (`forcedTab: 'sources'`): Knowledge Map (5-domain coverage ring +
 *   source provenance + collapsible full `LineageCardView` & local/cloud intake; or 2-step cold-start)
 * - `deals-rules` (`forcedTab: 'rules'`): `RulesStudioView` (7 archetypes + live BigInt preview)
 * - `deals-integrations` (`forcedTab: 'advanced'`): 3-section Data Assistant workbench
 *   (compact 4-source topology + active sources hub + 3-tab intake + quiet bottom IT guardrails fold)
 */
import { inferSourceCodeFromPath } from '../engine/i18n-codes.ts'
import type { ClientComponent, ClientSnapshotLike, ReactLike, RenderFactorySlotFn, TranslatorFn, UnknownRecord } from './client-types.ts'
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
import { deriveSourceLedger } from './source-ledger.ts'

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
    const collected = snapshot?.ok ? collectSnapshotSources(snapshot) : null
    const rulesSource = snapshot?.ok ? resolveDisplayRulesSource(snapshot) : null
    const sourceLedger = snapshot?.ok ? deriveSourceLedger(snapshot, conn) : null
    const lineageCount = sourceLedger ? sourceLedger.local.total : 0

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

    // Derive deterministic 5-domain Knowledge Map from real snapshot + connected external sources
    const buildKnowledgeMapSection = () => {
      if (!collected) return null
      const counts = { target: 0, pipeline: 0, collections: 0, arRecon: 0, comms: collected.docs.length, history: collected.snapshots.length + (rulesSource ? 1 : 0) }
      for (const tbl of collected.tables) {
        const code = inferSourceCodeFromPath(tbl.file)
        if (code === 'targets' || code === 'contracts') counts.target += 1
        else if (code === 'opportunities' || code === 'quotes') counts.pipeline += 1
        else if (code === 'receivables') counts.collections += 1
        else if (code === 'arReconciliation') counts.arRecon += 1
        else if (code === 'interactions' || code === 'signals') counts.comms += 1
        else if (code === 'history') counts.history += 1
      }
      const connectedExternal = conn.hostManagedServers.filter((s) => s.enabled && s.status === 'connected' && !conn.hostQuarantinedServers.includes(s.serverName))
      const connectedOfficial = conn.official.filter((o) => o.phase === 'connected')
      const externalTotal = sourceLedger ? sourceLedger.externalCount : 0
      const hasQuarantined = conn.hostQuarantinedServers.length > 0 || conn.hostManagedServers.some((s) => s.status === 'quarantined')

      const domains = [
        {
          id: 'target-signed',
          title: t('kmDomainTargetTitle'),
          help: t('kmDomainTargetHelp'),
          status: counts.target > 0 ? 'full' : 'missing',
          sourceText: counts.target > 0 ? t('kmDomainSourceLocal') : t('kmDomainSourceNone'),
          seenText: t('kmDomainTargetSeen').replace('{count}', String(counts.target)),
          gapText: counts.target > 0 ? null : t('kmDomainTargetGap'),
        },
        {
          id: 'pipeline',
          title: t('kmDomainPipelineTitle'),
          help: t('kmDomainPipelineHelp'),
          status: counts.pipeline > 0 || connectedExternal.length > 0 ? 'full' : 'missing',
          sourceText: connectedExternal.length > 0 ? t('kmDomainSourceExternal') : (counts.pipeline > 0 ? t('kmDomainSourceLocal') : t('kmDomainSourceNone')),
          seenText: counts.pipeline === 0 && connectedExternal.length > 0
            ? t('kmDomainPipelineSeenCloud').replace('{count}', String(connectedExternal.length))
            : t('kmDomainPipelineSeen').replace('{count}', String(counts.pipeline)),
          gapText: counts.pipeline > 0 || connectedExternal.length > 0 ? null : t('kmDomainPipelineGap'),
        },
        {
          id: 'collections',
          title: t('kmDomainCollectionsTitle'),
          help: t('kmDomainCollectionsHelp'),
          status: hasQuarantined ? 'paused' : (counts.arRecon > 0 || connectedExternal.length > 0 ? 'full' : (counts.collections > 0 ? 'partial' : 'missing')),
          sourceText: connectedExternal.length > 0 ? t('kmDomainSourceExternal') : (counts.collections > 0 ? t('kmDomainSourceLocal') : t('kmDomainSourceNone')),
          seenText: (counts.collections + counts.arRecon) === 0 && connectedExternal.length > 0
            ? t('kmDomainCollectionsSeenCloud').replace('{count}', String(connectedExternal.length))
            : t('kmDomainCollectionsSeen').replace('{count}', String(counts.collections + counts.arRecon)),
          gapText: hasQuarantined
            ? t('kmDomainCollectionsPaused')
            : (counts.arRecon > 0 || connectedExternal.length > 0 ? null : t('kmDomainCollectionsGap')),
        },
        {
          id: 'comms',
          title: t('kmDomainCommsTitle'),
          help: t('kmDomainCommsHelp'),
          status: connectedOfficial.length > 0 ? 'full' : (counts.comms > 0 ? 'partial' : 'missing'),
          sourceText: connectedOfficial.length > 0 ? t('kmDomainSourceExternal') : (counts.comms > 0 ? t('kmDomainSourceLocal') : t('kmDomainSourceNone')),
          seenText: t('kmDomainCommsSeen').replace('{count}', String(counts.comms)),
          gapText: connectedOfficial.length > 0 ? null : t('kmDomainCommsGap'),
        },
        {
          id: 'history-rules',
          title: t('kmDomainHistoryTitle'),
          help: t('kmDomainHistoryHelp'),
          status: counts.history > 0 ? 'full' : 'partial',
          sourceText: counts.history > 0 ? t('kmDomainSourceLocal') : t('kmDomainSourceNone'),
          seenText: t('kmDomainHistorySeen').replace('{count}', String(counts.history)),
          gapText: counts.history > 0 ? null : t('kmDomainHistoryGap'),
          span2: true,
        },
      ] as const

      const fullCount = domains.filter((d) => d.status === 'full').length
      const score = domains.reduce((acc, d) => acc + (d.status === 'full' ? 2 : (d.status === 'partial' || d.status === 'paused' ? 1 : 0)), 0)
      const pct = Math.round((score * 100) / (domains.length * 2))
      const gapCount = domains.filter((d) => d.status !== 'full').length
      const r = 28
      const circ = 2 * Math.PI * r
      const dashOffset = circ * (1 - pct / 100)

      return [
        h('section', { key: 'km-hero', className: 'dbt-km-hero', 'data-testid': 'knowledge-map-hero' },
          h('div', { className: 'dbt-km-hero-left' },
            h('div', { className: 'dbt-km-ring', role: 'img', 'aria-label': `${pct}%` },
              h('svg', { width: 72, height: 72, viewBox: '0 0 72 72', 'aria-hidden': true },
                h('circle', { cx: 36, cy: 36, r, fill: 'none', stroke: 'var(--dbt-line)', strokeWidth: 6 }),
                h('circle', {
                  cx: 36,
                  cy: 36,
                  r,
                  fill: 'none',
                  stroke: hasQuarantined ? 'var(--dbt-danger)' : (pct >= 90 ? 'var(--dbt-success)' : 'var(--dbt-accent)'),
                  strokeWidth: 6,
                  strokeLinecap: 'round',
                  strokeDasharray: circ.toFixed(1),
                  strokeDashoffset: dashOffset.toFixed(1),
                  transform: 'rotate(-90 36 36)',
                }),
              ),
              h('div', { className: 'dbt-km-ring-label' },
                h('span', { className: 'dbt-km-ring-pct' }, `${pct}%`),
                h('span', { className: 'dbt-km-ring-unit' }, t('kmHeroCoverageUnit')),
              ),
            ),
            h('div', null,
              h('h2', { className: 'dbt-km-hero-title' },
                gapCount === 0
                  ? t('kmHeroHeadlineAll')
                  : t('kmHeroHeadlinePartial').replace('{full}', String(fullCount)).replace('{rest}', String(gapCount)),
              ),
              h('p', { className: 'dbt-km-hero-desc' }, t('kmHeroDesc')),
              h('div', { className: 'dbt-km-hero-stats' },
                h(Badge, { tone: 'neutral' }, t('kmHeroLocalCount').replace('{count}', String(lineageCount))),
                h(Badge, { tone: externalTotal > 0 ? 'success' : 'neutral' }, t('kmHeroCloudCount').replace('{count}', String(externalTotal))),
                h(Badge, { tone: gapCount > 0 ? 'warn' : 'success' },
                  gapCount > 0 ? t('kmHeroGapCount').replace('{count}', String(gapCount)) : t('kmHeroNoGaps')),
              ),
            ),
          ),
          h('div', { className: 'dbt-km-callout' },
            h('div', null,
              h('strong', { style: { fontSize: 13.5 } }, t('navIntegrationsTitle')),
              h('p', { className: 'dbt-detail-note', style: { margin: '4px 0 0' } }, t('kmAssistantCalloutDesc')),
            ),
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'km-go-assistant-btn',
              onClick: () => deps.connectorStore.openConfigHub('advanced', 'ai', undefined, { originLabel: t('navLedgerTitle') }),
            }, t('kmHeroGoAssistant')),
          ),
        ),
        h('section', { key: 'km-grid', className: 'dbt-km-grid', 'data-testid': 'knowledge-map-grid' },
          domains.map((d) => {
            const tone = d.status === 'full' ? 'success' : (d.status === 'paused' ? 'danger' : 'warn')
            const statusLabel = d.status === 'full'
              ? t('kmDomainStatusFull')
              : (d.status === 'paused'
                ? t('kmDomainStatusPaused')
                : (d.status === 'partial' ? t('kmDomainStatusPartial') : t('kmDomainStatusMissing')))
            return h('article', {
              key: d.id,
              className: `dbt-km-card is-${d.status}${'span2' in d && d.span2 ? ' is-span-2' : ''}`,
              'data-testid': `km-domain-${d.id}`,
            },
              h('div', { className: 'dbt-km-card-head' },
                h('div', null,
                  h('h3', { className: 'dbt-km-card-title' }, d.title),
                  h('p', { className: 'dbt-km-card-help' }, d.help),
                ),
                h(Badge, { tone }, statusLabel),
              ),
              h('div', null, h(Badge, { tone: 'neutral' }, d.sourceText)),
              h('div', { className: 'dbt-km-card-seen' }, d.seenText),
              d.gapText
                ? h('div', { className: `dbt-km-card-gap${d.status === 'paused' ? ' is-danger' : ''}` }, d.gapText)
                : null,
              h('div', { className: 'dbt-km-card-foot' },
                d.status !== 'full'
                  ? h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    'data-testid': `km-fill-${d.id}`,
                    onClick: () => deps.connectorStore.openConfigHub('advanced', d.status === 'paused' ? 'it' : 'ai', undefined, { originLabel: t('navLedgerTitle') }),
                  }, t('kmDomainFillBtn'))
                  : h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('kmDomainReadyNote')),
              ),
            )
          }),
        ),
      ]
    }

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
          h('span', null, (activeTab === 'advanced' ? t('hubDeepLinkFromAssistant') : t('hubDeepLinkFrom')).replace('{origin}', origin.label)),
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-studio-return-btn',
            'data-testid': 'config-hub-return-btn',
            onClick: () => deps.connectorStore.returnFromConfigHub(),
          }, activeTab === 'advanced' ? t('hubReturnOriginAssistant').replace('{origin}', origin.label) : t('hubReturnOrigin')),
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
            ? null
            : (Tooltip ? h(Tooltip, { content: refreshTip, placement: 'below' }, refreshBtn) : refreshBtn),
        ),
      ),

      h('div', { className: 'dbt-hub-inner' },
        h('div', { className: 'dbt-hub-body' },
          activeTab === 'sources'
            ? h('div', { className: 'dbt-hub-inline-pane', 'data-testid': 'deals-ledger-pane' },
              snapshot?.ok
                ? [
                  ...(buildKnowledgeMapSection() ?? []),
                  h(deps.ConnectorIntakeView, {
                    key: 'ledger-top',
                    t,
                    state: conn,
                    snapshot,
                    inline: true,
                    section: 'ledger-top',
                    renderFactorySlot,
                  }),
                  h('details', { key: 'lineage-fold', className: 'dbt-km-raw-details', 'data-testid': 'hub-sources-lineage' },
                    h('summary', { className: 'dbt-km-raw-summary' },
                      h('span', null, t('kmRawLedgerSummary')),
                      h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, `${lineageCount} ${t('ledgerCountSr')}`),
                    ),
                    h('div', { className: 'dbt-km-raw-body' },
                      h(deps.LineageCardView, { t, data: snapshot }),
                    ),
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
                onRefreshLocal: handleRefresh,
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
