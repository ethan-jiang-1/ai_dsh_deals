/**
 * Layer 2「常用资料接入」overlay view:
 * - Strictly 100% plain boss language (guarded by 21-term BOSS_BANNED_JARGON).
 * - 3x2 symmetric grid: 5 familiar Chinese office apps + 6th bridge card
 *   (NO Notion, NO Linear, NO engineering jargon).
 * - Optional footer bridge to Layer 3 (AI Concierge / Advanced Config Bay).
 */
export function createConnectorIntakeView(React: any, ui: any, connectorStore: any) {
  const { h, Icon } = ui

  return function ConnectorIntakeView(props: any) {
    const t = typeof props?.t === 'function' ? props.t : (k: string) => k
    const state = props.state
    const inline = Boolean(props?.inline)
    const bossApps = state.official.filter((item: any) => item.bossVisible)
    const connectedCount = bossApps.filter((item: any) => item.phase === 'connected').length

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

        h('div', { className: 'dbt-intake-local-card' },
          h('div', { className: 'dbt-intake-local-copy' },
            h('span', { className: 'dbt-intake-glyph is-local', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 18 })),
            h('div', null,
              h('strong', null, t('intakeLocalTitle')),
              h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, t('intakeLocalDesc')),
            ),
          ),
          h('span', { className: 'dbt-intake-pill is-on' }, t('intakeReadonlyActive')),
        ),

        h('div', { className: 'dbt-intake-meta-row' },
          h('span', null, `${t('intakeConnectedPrefix')} ${connectedCount} ${t('intakeConnectedSuffix')}`),
          h('label', { className: 'dbt-intake-offline-toggle' },
            h('input', {
              type: 'checkbox',
              checked: state.offlineMode,
              'data-testid': 'intake-offline-toggle',
              onChange: (ev: any) => connectorStore.setOfflineMode(Boolean(ev?.target?.checked)),
            }),
            t('intakeOfflineLabel'),
          ),
        ),

        h('div', { className: 'dbt-intake-grid', 'data-testid': 'intake-3x2-grid' },
          bossApps.map((app: any) => {
            const isConn = app.phase === 'connected'
            const isExp = app.phase === 'expired'
            const statusText = isConn ? t('intakePhaseConnected') : (isExp ? t('intakePhaseExpired') : t('intakePhaseIdle'))
            const btnLabel = isConn ? t('intakeBtnDisconnect') : (isExp ? t('intakeBtnReconnect') : t('intakeBtnConnect'))
            return h('div', { key: app.id, className: `dbt-intake-card${isConn ? ' is-on' : ''}${isExp ? ' is-warn' : ''}`, 'data-connector-id': app.id },
              h('div', { className: 'dbt-intake-card-head' },
                h('span', { className: 'dbt-intake-glyph', style: { background: app.color }, 'aria-hidden': true },
                  t('readonly') === 'Read-only' ? app.enGlyph : app.glyph),
                h('span', { className: `dbt-intake-pill${isConn ? ' is-on' : ''}${isExp ? ' is-warn' : ''}` }, statusText),
              ),
              h('strong', { className: 'dbt-intake-card-title' }, t(app.bossNameKey)),
              h('p', { className: 'dbt-intake-card-desc' }, t(app.bossDescKey)),
              h('button', {
                type: 'button',
                className: `dbt-btn${isConn ? '' : ' dbt-btn-primary'}`,
                'data-testid': `intake-toggle-${app.id}`,
                disabled: app.bundleStatus !== 'installed' && app.bundleStatus !== 'enabled',
                title: app.bundleStatus === 'missing'
                  ? t('bayBundleMissing')
                  : (app.bundleStatus === undefined ? t('bayBundleUnknown') : undefined),
                onClick: () => {
                  // Unknown bundle status means no successful listBundles yet: never fake a local connected source.
                  if (app.bundleStatus !== 'installed' && app.bundleStatus !== 'enabled') return
                  void connectorStore.toggleOfficialConnectLive(app.id)
                },
              }, btnLabel),
            )
          }),
          h('div', { className: 'dbt-intake-card is-bridge', 'data-testid': 'intake-bridge-card' },
            h('div', { className: 'dbt-intake-card-head' },
              h('span', { className: 'dbt-intake-glyph is-bridge', 'aria-hidden': true }, '+'),
              h('span', { className: 'dbt-intake-pill' }, t('intakeBridgeTag')),
            ),
            h('strong', { className: 'dbt-intake-card-title' }, t('intakeBridgeTitle')),
            h('p', { className: 'dbt-intake-card-desc' }, t('intakeBridgeDesc')),
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'intake-open-ai-btn',
              onClick: () => connectorStore.openConfigBay('ai'),
            }, t('intakeOpenAiBtn')),
          ),
        ),

        h('div', { className: 'dbt-overlay-foot' },
          h('span', { className: 'dbt-detail-note' }, t('intakeFootPrompt')),
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              onClick: () => connectorStore.openConfigBay('ai'),
            }, t('intakeOpenAiBtn')),
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'intake-open-it-btn',
              onClick: () => connectorStore.openConfigBay('it'),
            }, t('intakeOpenItBtn')),
          ),
        ),
    )

    if (inline) return content
    return h('div', {
      className: 'dbt-overlay-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': t('intakeTitle'),
      'data-testid': 'deals-common-intake',
    }, content)
  }
}
