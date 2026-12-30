import type {
  ClientComponent,
  ClientElement,
  ClientEventLike,
  ReactLike,
  RenderFactorySlotFn,
  TranslatorFn,
  UnknownRecord,
} from './client-types.ts'
import type { ConnectorOverlayStore } from './connector-model.ts'
import { safeRenderConnectorAccountSlot } from './connector-oauth-flow.ts'
import { countPhrase, type UiPrimitives } from './helpers.ts'
import { collectSnapshotSources } from './snapshot-summary.ts'

/**
 * Layer 2「资料接入」view:
 * - Strictly 100% plain boss language (guarded by 21-term BOSS_BANNED_JARGON).
 * - Promotes the active local business folder as the primary hero source, with
 *   compact quiet extension cards for the 5 optional Chinese office connectors
 *   (fail-closed disabled when uninstalled; NO Notion, NO Linear, NO jargon).
 * - Single clean bridge CTA to Layer 3 (AI Concierge / Advanced Config Bay).
 */
export function createConnectorIntakeView(React: ReactLike, ui: Pick<UiPrimitives, 'h' | 'Icon'>, connectorStore: ConnectorOverlayStore) {
  const { h, Icon } = ui
  const { useState } = React

  return function ConnectorIntakeView(props: UnknownRecord) {
    const [pendingId, setPendingId] = useState<string | null>(null)
    const t: TranslatorFn = typeof props?.t === 'function' ? (props.t as TranslatorFn) : (k: string) => k
    const state = props.state as ReturnType<ConnectorOverlayStore['getSnapshot']>
    const snapshot = props.snapshot as UnknownRecord | null | undefined
    const inline = Boolean(props?.inline)
    const section: 'full' | 'ledger-top' | 'office-compact' = props?.section === 'ledger-top'
      ? 'ledger-top'
      : (props?.section === 'office-compact' ? 'office-compact' : 'full')
    const renderFactorySlot = typeof props?.renderFactorySlot === 'function' ? (props.renderFactorySlot as RenderFactorySlotFn) : undefined
    const bossApps = state.official.filter((item) => item.bossVisible)
    const connectedCount = bossApps.filter((item) => item.phase === 'connected').length
    const collected = snapshot?.ok ? collectSnapshotSources(snapshot) : null
    const localCountText = collected
      ? `${t('intakeLocalCountsPrefix')} ${countPhrase(t, collected.tables.length, 'dockTablesUnit', 'dockTablesUnitOne')} · ${countPhrase(t, collected.docs.length, 'dockDocsUnit', 'dockDocsUnitOne')}`
      : null
    const remoteCache = snapshot?.remoteCache && typeof snapshot.remoteCache === 'object'
      ? snapshot.remoteCache as {
        readonly configured?: unknown
        readonly sources?: readonly { readonly id?: unknown; readonly providerLabel?: unknown; readonly fetchedAt?: unknown; readonly readOnlyVerified?: unknown }[]
      }
      : null
    const cacheSources = remoteCache?.configured === true && Array.isArray(remoteCache.sources)
      ? remoteCache.sources
      : []
    const quarantinedSet = new Set(state.hostQuarantinedServers ?? [])
    const connectedCloudCards: Array<{
      readonly id: string
      readonly label: string
      readonly fetchedAt: string
      readonly active: boolean
      readonly quarantined: boolean
      readonly adopted: boolean
      readonly managed: boolean
      readonly needsAuth: boolean
      readonly accountKey?: string
    }> = []
    const seenCloudIds = new Set<string>()
    for (const srv of state.hostManagedServers ?? []) {
      seenCloudIds.add(srv.serverName)
      const cacheHit = cacheSources.find((s) => String(s?.id ?? '') === srv.serverName)
      const quarantined = quarantinedSet.has(srv.serverName) || srv.status === 'quarantined'
      const needsAuth = srv.enabled && !quarantined && (
        srv.status === 'waiting-authorization'
        || srv.status === 'waiting-credentials'
        || (srv.authMode === 'oauth' && (srv.authorizationPhase === 'disconnected' || srv.authorizationPhase === 'error'))
      )
      connectedCloudCards.push({
        id: srv.serverName,
        label: srv.displayName || srv.serverName,
        fetchedAt: String(cacheHit?.fetchedAt ?? state.hostRemoteCacheMeta?.fetchedAt ?? ''),
        active: srv.enabled && srv.status === 'connected',
        quarantined,
        adopted: Boolean(srv.adopted || !srv.managed),
        managed: srv.managed,
        needsAuth,
        ...(srv.accountKey ? { accountKey: srv.accountKey } : {}),
      })
    }
    for (const src of cacheSources) {
      const id = String(src?.id ?? '').trim()
      if (!id || seenCloudIds.has(id)) continue
      seenCloudIds.add(id)
      connectedCloudCards.push({
        id,
        label: String(src?.providerLabel ?? id),
        fetchedAt: String(src?.fetchedAt ?? ''),
        active: true,
        quarantined: quarantinedSet.has(id),
        adopted: false,
        managed: true,
        needsAuth: false,
      })
    }
    const totalConnectedCloud = connectedCount + connectedCloudCards.filter((c) => c.active && !c.quarantined).length
    const isBusy = Boolean(state.hostActionPending)

    const installedApps = bossApps.filter((app) => app.bundleStatus === 'installed' || app.bundleStatus === 'enabled')
    const uninstalledApps = bossApps.filter((app) => !(app.bundleStatus === 'installed' || app.bundleStatus === 'enabled'))

    const renderOfficeAppCard = (app: (typeof bossApps)[number]) => {
      const isConn = app.phase === 'connected'
      const isExp = app.phase === 'expired'
      const isInstalled = app.bundleStatus === 'installed' || app.bundleStatus === 'enabled'
      const statusText = isConn
        ? t('intakePhaseConnected')
        : (isExp ? t('intakePhaseExpired') : (isInstalled ? t('intakePhaseIdle') : t('intakeStatusNotInstalled')))
      const btnLabel = isConn
        ? t('intakeBtnDisconnect')
        : (isExp ? t('intakeBtnReconnect') : (isInstalled ? t('intakeBtnConnect') : t('intakeStatusNotInstalled')))
      return h('div', {
        key: app.id,
        className: `dbt-intake-card${isConn ? ' is-on' : ''}${isExp ? ' is-warn' : ''}${!isInstalled ? ' is-quiet' : ''}`,
        'data-connector-id': app.id,
      },
        h('div', { className: 'dbt-intake-card-head' },
          h('span', { className: 'dbt-intake-glyph', style: { background: app.color }, 'aria-hidden': true },
            t('readonly') === 'Read-only' ? app.enGlyph : app.glyph),
          h('span', { className: `dbt-intake-pill${isConn ? ' is-on' : ''}${isExp ? ' is-warn' : ''}` }, statusText),
        ),
        h('strong', { className: 'dbt-intake-card-title' }, t(app.bossNameKey)),
        h('p', { className: 'dbt-intake-card-desc' }, t(app.bossDescKey)),
        h('button', {
          type: 'button',
          className: `dbt-btn${isConn || !isInstalled ? '' : ' dbt-btn-primary'}`,
          'data-testid': `intake-toggle-${app.id}`,
          disabled: !isInstalled || pendingId === app.id,
          title: app.bundleStatus === 'missing'
            ? t('bayBundleMissing')
            : (app.bundleStatus === undefined ? t('bayBundleUnknown') : undefined),
          onClick: () => {
            if (!isInstalled || pendingId === app.id) return
            setPendingId(app.id)
            void Promise.resolve(connectorStore.toggleOfficialConnectLive(app.id)).finally(() => setPendingId(null))
          },
        }, btnLabel),
        !isInstalled ? h('span', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('intakeDisabledReason')) : null,
      )
    }

    const connectedCloudSection = connectedCloudCards.length > 0
      ? h('section', { className: 'dbt-intake-cloud-list', 'data-testid': 'intake-connected-cloud-list' },
        h('div', { className: 'dbt-intake-cloud-head' },
          h('div', null,
            h('strong', { style: { fontSize: 13.5 } }, t('intakeConnectedCloudHeading')),
            h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('intakeConnectedCloudDesc')),
          ),
          h('div', { className: 'dbt-intake-cloud-actions' },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'intake-sync-now-btn',
              disabled: isBusy,
              onClick: () => { void connectorStore.syncManagedDataLive() },
            }, state.hostActionPending === 'sync' ? t('intakeSyncingBtn') : t('intakeSyncNowBtn')),
            state.hostHistory?.canUndo
              ? h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'intake-undo-btn',
                disabled: isBusy,
                onClick: () => { void connectorStore.undoHostConnectorLive() },
              }, state.hostHistory.historyCount > 1 ? `${t('intakeUndoBtn')} (${state.hostHistory.historyCount})` : t('intakeUndoBtn'))
              : null,
          ),
        ),
        h('div', { className: 'dbt-intake-cloud-rows' },
          connectedCloudCards.map((item) => {
            const statusSlot = !item.quarantined && !item.needsAuth && item.accountKey
              ? safeRenderConnectorAccountSlot(renderFactorySlot, item.accountKey, 'status')
              : null
            return h('div', { key: item.id, className: `dbt-intake-cloud-row${item.quarantined || item.needsAuth ? ' is-warn' : ''}` },
              h('div', { className: 'dbt-intake-cloud-info' },
                h('strong', null, item.label),
                item.adopted && !item.managed ? h('span', { className: 'dbt-detail-note' }, t('intakeAdoptedSub')) : null,
                item.fetchedAt ? h('span', { className: 'dbt-detail-note' }, `${t('intakeSyncedAtPrefix')} ${item.fetchedAt}`) : null,
              ),
              h('div', { className: 'dbt-intake-cloud-row-right' },
                item.quarantined
                  ? [
                    h('span', { key: 'pill', className: 'dbt-intake-pill is-warn' }, t('intakeCloudQuarantined')),
                    h('button', {
                      key: 'act',
                      type: 'button',
                      className: 'dbt-btn',
                      'data-testid': `intake-resolve-quarantine-${item.id}`,
                      onClick: () => connectorStore.openConfigBay('it'),
                    }, t('intakeResolveQuarantineBtn')),
                  ]
                  : (item.needsAuth
                    ? [
                      h('span', { key: 'pill', className: 'dbt-intake-pill is-warn' }, t('intakeCloudNeedsAuth')),
                      h('button', {
                        key: 'act',
                        type: 'button',
                        className: 'dbt-btn dbt-btn-primary',
                        'data-testid': `intake-authorize-${item.id}`,
                        onClick: () => connectorStore.openOAuthForServer(item.id),
                      }, t('intakeAuthorizeBtn')),
                    ]
                    : (statusSlot !== null
                      ? statusSlot
                      : h('span', { className: `dbt-intake-pill${item.active ? ' is-on' : ''}` },
                        item.active ? t('intakeReadonlyActive') : t('intakePhaseIdle')))),
              ),
            )
          }),
        ),
        state.hostActionStatus && (state.hostActionStatus.action === 'sync' || state.hostActionStatus.action === 'undo')
          ? h('div', {
            className: `dbt-sandbox-banner ${state.hostActionStatus.kind === 'ok' ? 'ok' : 'invalid'}`,
            role: state.hostActionStatus.kind === 'ok' ? 'status' : 'alert',
          }, state.hostActionStatus.kind === 'ok'
            ? (state.hostActionStatus.action === 'undo' ? t('intakeActionUndoOk') : t('intakeActionSyncOk'))
            : t('intakeActionErr'))
          : null,
      )
      : null

    if (section === 'ledger-top') {
      return h('div', { className: 'dbt-hub-inline-pane', 'data-testid': 'deals-common-intake' },
        h('div', { className: 'dbt-intake-local-card is-hero', 'data-testid': 'intake-local-hero' },
          h('div', { className: 'dbt-intake-local-copy' },
            h('span', { className: 'dbt-intake-glyph is-local', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 18 })),
            h('div', null,
              h('div', { className: 'dbt-hub-title-row' },
                h('strong', null, t('intakeLocalTitle')),
                h('span', { className: 'dbt-intake-pill is-on' }, t('intakeReadonlyActive')),
              ),
              h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('intakeLocalDesc')),
              localCountText ? h('p', { className: 'dbt-intake-local-counts dbt-tabular', style: { margin: '4px 0 0' } }, localCountText) : null,
            ),
          ),
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'ledger-connect-more-btn',
            onClick: () => connectorStore.openConfigHub('advanced', 'ai', undefined, { originLabel: t('navLedgerTitle') }),
          }, t('ledgerConnectMoreBtn')),
        ),
        connectedCloudSection,
        state.rpcError ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'intake-rpc-error' }, state.rpcError) : null,
      )
    }

    if (section === 'office-compact') {
      return h('div', { className: 'dbt-hub-inline-pane', 'data-testid': 'deals-office-compact' },
        connectedCloudSection,
        installedApps.length > 0
          ? h('div', { className: 'dbt-intake-grid is-compact', 'data-testid': 'intake-installed-office-grid' },
            installedApps.map(renderOfficeAppCard),
          )
          : null,
        uninstalledApps.length > 0
          ? h('details', { className: 'dbt-quiet-office-details', 'data-testid': 'quiet-office-connectors' },
            h('summary', { className: 'dbt-quiet-office-summary' },
              h('span', null, `${t('integrationsQuietOfficeSummary')} (${uninstalledApps.map((a) => t(a.bossNameKey)).join(' · ')})`),
              h('span', { className: 'dbt-intake-pill' }, `${uninstalledApps.length} ${t('integrationsQuietOfficeCount')}`),
            ),
            h('div', { className: 'dbt-quiet-office-list' },
              uninstalledApps.map((app) => h('div', { key: app.id, className: 'dbt-quiet-office-row', 'data-connector-id': app.id },
                h('div', { className: 'dbt-quiet-office-left' },
                  h('span', { className: 'dbt-intake-glyph dbt-quiet-office-glyph', style: { background: app.color }, 'aria-hidden': true },
                    t('readonly') === 'Read-only' ? app.enGlyph : app.glyph),
                  h('div', null,
                    h('strong', null, t(app.bossNameKey)),
                    h('span', { className: 'dbt-detail-note', style: { marginLeft: 8 } }, t(app.bossDescKey)),
                  ),
                ),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn',
                  'data-testid': `intake-toggle-${app.id}`,
                  disabled: true,
                  title: app.bundleStatus === 'missing' ? t('bayBundleMissing') : t('bayBundleUnknown'),
                }, t('intakeStatusNotInstalled')),
              )),
            ),
          )
          : null,
      )
    }

    const content = h('div', {
      className: inline ? 'dbt-hub-inline-pane' : 'dbt-overlay-sheet',
      ...(inline ? { 'data-testid': 'deals-common-intake' } : {}),
    },
      !inline
        ? h('div', { className: 'dbt-overlay-head' },
          h('div', null,
            h('h2', { className: 'dbt-overlay-title' }, t('intakeTitle')),
            h('p', { className: 'dbt-overlay-sub' }, t('intakeSubtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'intake-close-btn',
            onClick: () => connectorStore.closeOverlay(),
          }, t('backToCockpit')),
        )
        : null,

        h('div', { className: 'dbt-intake-local-card is-hero', 'data-testid': 'intake-local-hero' },
          h('div', { className: 'dbt-intake-local-copy' },
            h('span', { className: 'dbt-intake-glyph is-local', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 18 })),
            h('div', null,
              h('strong', null, t('intakeLocalTitle')),
              h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('intakeLocalDesc')),
              localCountText ? h('p', { className: 'dbt-intake-local-counts dbt-tabular', style: { margin: '4px 0 0' } }, localCountText) : null,
            ),
          ),
          h('span', { className: 'dbt-intake-pill is-on' }, t('intakeReadonlyActive')),
        ),

        connectedCloudSection,

        h('div', { className: 'dbt-intake-meta-row' },
          h('div', null,
            h('strong', { style: { fontSize: 13 } }, t('intakeCloudHeading')),
            h('span', { className: 'dbt-detail-note', style: { marginLeft: 8 } }, `${t('intakeConnectedPrefix')} ${totalConnectedCloud} ${t('intakeConnectedSuffix')}`),
            h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('intakeCloudHint')),
          ),
          h('label', { className: 'dbt-intake-offline-toggle' },
            h('input', {
              type: 'checkbox',
              checked: state.offlineMode,
              'data-testid': 'intake-offline-toggle',
              onChange: (ev: ClientEventLike) => connectorStore.setOfflineMode(Boolean(ev?.target?.checked)),
            }),
            t('intakeOfflineLabel'),
          ),
        ),

        state.rpcError ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'intake-rpc-error' }, state.rpcError) : null,

        h('div', { className: 'dbt-intake-grid is-compact', 'data-testid': 'intake-3x2-grid' },
          bossApps.map(renderOfficeAppCard),
          h('div', { className: 'dbt-intake-card is-bridge', 'data-testid': 'intake-bridge-card' },
            h('div', { className: 'dbt-intake-card-head' },
              h('span', { className: 'dbt-intake-glyph is-bridge', 'aria-hidden': true }, '+'),
              h('span', { className: 'dbt-intake-pill' }, t('intakeBridgeTag')),
            ),
            h('strong', { className: 'dbt-intake-card-title' }, t('intakeBridgeTitle')),
            h('p', { className: 'dbt-intake-card-desc' }, t('intakeBridgeDesc')),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' } },
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                'data-testid': 'intake-open-ai-btn',
                onClick: () => connectorStore.openConfigBay('ai'),
              }, t('intakeOpenAiBtn')),
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-ghost',
                'data-testid': 'intake-open-it-btn',
                onClick: () => connectorStore.openConfigBay('it'),
              }, t('intakeOpenItBtn')),
            ),
          ),
        ),

        !inline ? h('div', { className: 'dbt-overlay-foot' },
          h('span', { className: 'dbt-detail-note' }, t('intakeFootPrompt')),
        ) : null,
    )

    if (inline) return content
    return h('div', {
      className: 'dbt-overlay-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': t('intakeTitle'),
      'data-testid': 'deals-common-intake',
      onClick: (ev: ClientEventLike) => { if (ev?.target === ev?.currentTarget) connectorStore.closeOverlay() },
    }, content)
  }
}
