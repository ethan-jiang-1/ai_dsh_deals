import type {
  ClientComponent,
  ClientElement,
  ClientEventLike,
  ReactLike,
  TranslatorFn,
  UnknownRecord,
} from './client-types.ts'
import type { ConnectorOverlayStore } from './connector-model.ts'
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
    const bossApps = state.official.filter((item) => item.bossVisible)
    const connectedCount = bossApps.filter((item) => item.phase === 'connected').length
    const collected = snapshot?.ok ? collectSnapshotSources(snapshot) : null
    const localCountText = collected
      ? `${t('intakeLocalCountsPrefix')} ${countPhrase(t, collected.tables.length, 'dockTablesUnit', 'dockTablesUnitOne')} · ${countPhrase(t, collected.docs.length, 'dockDocsUnit', 'dockDocsUnitOne')}`
      : null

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

        h('div', { className: 'dbt-intake-meta-row' },
          h('div', null,
            h('strong', { style: { fontSize: 13 } }, t('intakeCloudHeading')),
            h('span', { className: 'dbt-detail-note', style: { marginLeft: 8 } }, `${t('intakeConnectedPrefix')} ${connectedCount} ${t('intakeConnectedSuffix')}`),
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
          bossApps.map((app) => {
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
                  // Unknown bundle status means no successful listBundles yet: never fake a local connected source.
                  if (!isInstalled || pendingId === app.id) return
                  setPendingId(app.id)
                  void Promise.resolve(connectorStore.toggleOfficialConnectLive(app.id)).finally(() => setPendingId(null))
                },
              }, btnLabel),
              !isInstalled ? h('span', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('intakeDisabledReason')) : null,
            )
          }),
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
