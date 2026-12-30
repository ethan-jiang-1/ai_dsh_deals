/**
 * V11「接入与高级」面板（deals-integrations，连接器向导与 IT 高级控制台）view:
 * - Perspective A: 实时只读连接向导（64%/36% 分栏，本地 `detectPlaintextSecret()`
 *   拦截明文密钥、经 owner-only Host 路由探测/一键生效并同步远端只读 MCP、单事务
 *   `.history/` 一键撤销与给软件商的只读接口需求清单）。
 * - Perspective B: 高级控制台（Rug-Pull 隔离横幅与一键重新锁定指纹 + 4 个 IT 子页：
 *   官方/自定义 MCP 连接、L0 字段与 10,000× 单位映射、实体别名与跨源冲突、实时
 *   `guard-policy.ts` 防火墙与 6 项红队检测 + YAML/JSON 导出）。
 */
import type { ClientEventLike, ReactLike, RenderFactorySlotFn, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { ConnectorOverlayState, ConnectorOverlayStore, HostSnapshotLike } from './connector-model.ts'
import { safeRenderConnectorAccountSlot } from './connector-oauth-flow.ts'
import type { UiPrimitives } from './helpers.ts'
import {
  buildFirewallEvaluation,
  buildRealConflict,
  buildVendorReadonlyBrief,
} from './connector-model.ts'
import { isEnglishTranslator } from './handoff-prompts.ts'
import { copyTextWithFeedback, isImeEnter } from './interaction-primitives.ts'

export function createConfigBayView(React: ReactLike, ui: Pick<UiPrimitives, 'h' | 'Badge'>, connectorStore: ConnectorOverlayStore) {
  const { h, Badge } = ui
  const { useEffect, useState } = React

  return function ConfigBayView(props: {
    readonly t?: TranslatorFn
    readonly state: ConnectorOverlayState
    readonly snapshot?: HostSnapshotLike | null
    readonly inline?: boolean
    readonly renderFactorySlot?: RenderFactorySlotFn
    readonly officeConnectorsSlot?: unknown
  }) {
    // Unconditional top-level hook for Rules of Hooks invariance. The form
    // drafts live in connectorStore.advancedDraft, so a Hub tab switch that
    // unmounts this component (or closing the overlay) does not erase them.
    const [copiedBrief, setCopiedBrief] = useState<'idle' | 'ok' | 'err'>('idle')
    const [copiedFirewall, setCopiedFirewall] = useState<'idle' | 'ok' | 'err'>('idle')
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
    const [revokeOAuthGrant, setRevokeOAuthGrant] = useState(false)
    const [wizardOAuthClientId, setWizardOAuthClientId] = useState('')
    const [wizardOAuthScope, setWizardOAuthScope] = useState('')
    const [copiedCallback, setCopiedCallback] = useState<'idle' | 'ok' | 'err'>('idle')

    const t: TranslatorFn = typeof props?.t === 'function' ? (props.t as TranslatorFn) : (k: string) => k
    const renderFactorySlot = typeof props?.renderFactorySlot === 'function' ? props.renderFactorySlot : undefined
    const trOr = (key: string, fallback: string) => {
      const val = t(key)
      return val && val !== key ? val : fallback
    }
    const isEn = isEnglishTranslator(t)
    const state = props.state
    const snapshot = props.snapshot
    const inline = Boolean(props?.inline)
    const draft = state.advancedDraft ?? { aiInput: '', mcpName: '', mcpUrl: '', mcpCred: '' }
    const mcpName = draft.mcpName ?? ''
    const mcpUrl = draft.mcpUrl ?? ''
    const mcpCred = draft.mcpCred ?? ''
    const wizardServerName = draft.wizardServerName ?? ''
    const wizardDisplayName = draft.wizardDisplayName ?? ''
    const wizardUrl = draft.wizardUrl ?? ''
    const wizardCredRef = draft.wizardCredRef ?? ''
    const liveProbe = state.liveProbeResult
    const hostBusy = Boolean(state.hostActionPending)
    const isAi = state.configPerspective === 'ai'
    const dryRun = connectorStore.getMappingDryRun()
    const conflict = buildRealConflict(snapshot, state.conflictPreference)
    const fw = buildFirewallEvaluation(state)
    const vendorBrief = buildVendorReadonlyBrief(isEn ? 'en' : 'zh')
    const wizardCommitBtnLabel = state.oauthWizard ? t('wizardOAuthCommitBtn') : t('wizardCommitBtn')
    const stagedServerName = state.oauthWizard && (state.oauthWizard.step === 'staged' || state.oauthWizard.step === 'inspected')
      ? state.oauthWizard.serverName
      : null
    const isStagedWaiting = state.oauthWizard?.step === 'staged'
    const stagedServer = stagedServerName
      ? state.hostManagedServers.find((s) => s.serverName === stagedServerName)
      : undefined
    const stagedHasTools = stagedServerName
      ? state.hostLiveTools.some((tool) => tool.serverName === stagedServerName)
      : false
    const stagedAuthorized = Boolean(
      state.oauthWizard?.step === 'inspected'
      || (stagedServer
        && (stagedServer.status === 'connected' || stagedServer.authorizationPhase === 'connected' || stagedHasTools)),
    )
    const oauthFlowActive = Boolean(state.oauthWizard) || Boolean(liveProbe?.ok && liveProbe.authRequired && liveProbe.authMode === 'oauth')
    const oauthActiveStep: 1 | 2 | 3 = state.oauthWizard?.step === 'inspected' || (liveProbe?.ok && !liveProbe.authRequired && Boolean(state.oauthWizard))
      ? 3
      : (state.oauthWizard?.step === 'staged' ? 2 : 1)
    const commitSucceeded = state.hostActionStatus?.kind === 'ok' && state.hostActionStatus.action === 'commit'
    const probeOAuthKey = liveProbe?.ok && liveProbe.authRequired ? (liveProbe.suggestedCredentialKey ?? '') : ''
    const probeOAuthScopes = liveProbe?.ok && liveProbe.authRequired ? (liveProbe.oauthDiscovery?.scopes?.join(' ') ?? '') : ''
    const dcrSupported = liveProbe?.oauthDiscovery?.dcrSupported !== false
    const callbackPath = liveProbe?.suggestedCallbackPath ?? ''
    const callbackUrl = callbackPath
      ? `${typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ''}${callbackPath}`
      : ''
    const oauthStageMissingClientId = Boolean(liveProbe?.ok && liveProbe.authRequired && liveProbe.authMode === 'oauth' && !dcrSupported && wizardOAuthClientId.trim() === '')

    useEffect(() => {
      setWizardOAuthClientId('')
      setWizardOAuthScope(probeOAuthScopes)
      setCopiedCallback('idle')
    }, [probeOAuthKey, probeOAuthScopes])

    useEffect(() => {
      if (!isStagedWaiting || !stagedServerName || stagedAuthorized || hostBusy || typeof setInterval !== 'function') return
      const handle = setInterval(() => {
        void connectorStore.syncHostConnectorRuntime?.()
      }, 1500)
      return () => {
        clearInterval(handle)
      }
    }, [isStagedWaiting, stagedServerName, stagedAuthorized, hostBusy])

    const handleWizardProbe = () => {
      if (!wizardServerName.trim() || !wizardUrl.trim() || hostBusy) return
      void connectorStore.probeWizardEndpoint({
        serverName: wizardServerName,
        displayName: wizardDisplayName || undefined,
        url: wizardUrl,
        credentialRef: wizardCredRef || undefined,
      })
    }

    const handleCopyBrief = () => {
      void copyTextWithFeedback(vendorBrief).then((res) => {
        setCopiedBrief(res.ok ? 'ok' : 'err')
      })
    }

    const handleMcpSubmit = () => {
      if (!mcpName.trim() || !mcpUrl.trim()) return
      void connectorStore.saveCustomMcpLive({ serverName: mcpName, url: mcpUrl, credentialRef: mcpCred }).then((res) => {
        if (res?.ok) connectorStore.setAdvancedDraft({ mcpName: '', mcpUrl: '', mcpCred: '' })
      })
    }

    const content = h('div', {
      className: inline ? 'dbt-hub-inline-pane' : 'dbt-overlay-sheet is-wide',
      ...(inline ? { 'data-testid': 'deals-config-bay' } : {}),
    },
      h('div', { className: 'dbt-overlay-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          !inline
            ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'bay-return-cockpit-btn',
              onClick: () => connectorStore.closeOverlay(),
            }, t('bayReturnCockpit'))
            : null,
          !inline
            ? h('h2', { className: 'dbt-overlay-title', style: { margin: 0 } }, t('bayTitle'))
            : null,
        ),
          h('div', { className: 'dbt-bay-switcher', role: 'tablist' },
            h('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': isAi,
              className: `dbt-btn${isAi ? ' dbt-btn-primary' : ''}`,
              'data-testid': 'bay-perspective-ai',
              onClick: () => connectorStore.setConfigPerspective('ai'),
            }, t('bayPerspectiveAi')),
            h('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': !isAi,
              className: `dbt-btn${!isAi ? ' dbt-btn-primary' : ''}`,
              'data-testid': 'bay-perspective-it',
              onClick: () => connectorStore.setConfigPerspective('it'),
            }, t('bayPerspectiveIt')),
          ),
        ),

        isAi
          ? h('div', { className: 'dbt-hub-inline-pane' },
            h('div', { className: 'dbt-ai-split', 'data-testid': 'bay-ai-pane' },
            h('div', { className: 'dbt-ai-main' },
              h('div', { className: 'dbt-bay-card dbt-wizard-card', 'data-testid': 'bay-live-wizard' },
                h('div', { className: 'dbt-proposal-head' },
                  h('strong', null, t('wizardTitle')),
                  h(Badge, { tone: 'success' }, t('wizardReadonlyBadge')),
                ),
                h('p', { className: 'dbt-detail-note', style: { margin: '0 0 6px' } }, t('wizardSubtitle')),
                h('div', { className: 'dbt-wizard-form' },
                  h('label', { className: 'dbt-wizard-field' },
                    h('span', { className: 'dbt-wizard-field-label' }, t('wizardFieldServerLabel')),
                    h('input', {
                      type: 'text',
                      className: 'dbt-input',
                      'data-testid': 'wizard-server-name',
                      'aria-label': t('wizardFieldServerLabel'),
                      placeholder: t('wizardFieldServerPlaceholder'),
                      value: wizardServerName,
                      onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ wizardServerName: String(ev?.target?.value ?? '') }),
                      onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleWizardProbe() },
                    }),
                  ),
                  h('label', { className: 'dbt-wizard-field' },
                    h('span', { className: 'dbt-wizard-field-label' }, t('wizardFieldDisplayLabel')),
                    h('input', {
                      type: 'text',
                      className: 'dbt-input',
                      'data-testid': 'wizard-display-name',
                      'aria-label': t('wizardFieldDisplayLabel'),
                      placeholder: t('wizardDisplayPlaceholder'),
                      value: wizardDisplayName,
                      onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ wizardDisplayName: String(ev?.target?.value ?? '') }),
                      onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleWizardProbe() },
                    }),
                  ),
                  h('label', { className: 'dbt-wizard-field' },
                    h('span', { className: 'dbt-wizard-field-label' }, t('wizardFieldUrlLabel')),
                    h('input', {
                      type: 'text',
                      className: 'dbt-input',
                      'data-testid': 'wizard-endpoint-url',
                      'aria-label': t('wizardFieldUrlLabel'),
                      placeholder: t('wizardFieldUrlPlaceholder'),
                      value: wizardUrl,
                      onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ wizardUrl: String(ev?.target?.value ?? '') }),
                      onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleWizardProbe() },
                    }),
                  ),
                  h('label', { className: 'dbt-wizard-field' },
                    h('span', { className: 'dbt-wizard-field-label' }, t('wizardFieldCredLabel')),
                    h('input', {
                      type: 'text',
                      className: 'dbt-input',
                      'data-testid': 'wizard-cred-ref',
                      'aria-label': t('wizardFieldCredLabel'),
                      placeholder: t('wizardCredPlaceholder'),
                      value: wizardCredRef,
                      onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ wizardCredRef: String(ev?.target?.value ?? '') }),
                      onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleWizardProbe() },
                    }),
                  ),
                ),
                oauthFlowActive
                  ? h('ol', { className: 'dbt-wizard-stepper', 'data-testid': 'wizard-oauth-stepper' },
                    ([
                      [1, t('wizardStep1Label')],
                      [2, t('wizardStep2Label')],
                      [3, t('wizardStep3Label')],
                    ] as const).map(([stepNum, label]) => h('li', {
                      key: stepNum,
                      className: `dbt-wizard-step${oauthActiveStep === stepNum ? ' is-current' : ''}${oauthActiveStep > stepNum ? ' is-done' : ''}`,
                    }, label)),
                  )
                  : null,
                h('div', { className: 'dbt-wizard-actions' },
                  h('button', {
                    type: 'button',
                    className: state.oauthWizard ? 'dbt-btn' : 'dbt-btn dbt-btn-primary',
                    'data-testid': 'wizard-probe-btn',
                    disabled: hostBusy || !wizardServerName.trim() || !wizardUrl.trim(),
                    onClick: handleWizardProbe,
                  }, state.hostActionPending === 'probe' ? t('wizardProbingBtn') : t('wizardProbeBtn')),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    'data-testid': 'ai-vendor-brief-btn',
                    onClick: () => connectorStore.toggleVendorBrief(),
                  }, t('bayVendorBriefBtn')),
                ),
                liveProbe && !commitSucceeded && !(state.oauthWizard?.step === 'staged' && liveProbe.ok && liveProbe.authRequired)
                  ? h('div', { className: 'dbt-wizard-result', 'data-testid': 'wizard-probe-result' },
                    !liveProbe.ok
                      ? h('div', { className: 'dbt-bay-alert is-danger', role: 'alert' }, liveProbe.message ?? t('bayProbeFailed'))
                      : (liveProbe.authRequired && liveProbe.authMode === 'oauth'
                        ? (() => {
                          const configFields = h('div', {
                            key: 'oauth-cfg-fields',
                            className: 'dbt-wizard-oauth-config',
                            ...(!dcrSupported ? { 'data-testid': 'wizard-oauth-prereg-box' } : {}),
                          },
                            !dcrSupported
                              ? h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('wizardOAuthNoDcrHint'))
                              : null,
                            callbackUrl
                              ? h('div', { className: 'dbt-wizard-oauth-field' },
                                h('label', { className: 'dbt-wizard-oauth-label', htmlFor: 'wizard-oauth-callback-uri' }, t('wizardOAuthCallbackLabel')),
                                h('div', { className: 'dbt-wizard-oauth-copy-row' },
                                  h('input', {
                                    id: 'wizard-oauth-callback-uri',
                                    className: 'dbt-input dbt-wizard-oauth-mono',
                                    type: 'text',
                                    readOnly: true,
                                    value: callbackUrl,
                                    'data-testid': 'wizard-oauth-callback-uri',
                                  }),
                                  h('button', {
                                    type: 'button',
                                    className: 'dbt-btn',
                                    'data-testid': 'wizard-oauth-copy-callback-btn',
                                    onClick: () => {
                                      void copyTextWithFeedback(callbackUrl).then((res) => {
                                        setCopiedCallback(res.ok ? 'ok' : 'err')
                                      })
                                    },
                                  }, copiedCallback === 'ok' ? t('studioCopied') : (copiedCallback === 'err' ? t('copyFailed') : t('wizardOAuthCopyCallbackBtn'))),
                                ),
                              )
                              : null,
                            h('div', { className: 'dbt-wizard-oauth-field' },
                              h('label', { className: 'dbt-wizard-oauth-label', htmlFor: 'wizard-oauth-client-id' },
                                dcrSupported ? t('wizardOAuthClientIdOptionalLabel') : t('wizardOAuthClientIdRequiredLabel')),
                              h('input', {
                                id: 'wizard-oauth-client-id',
                                className: 'dbt-input',
                                type: 'text',
                                value: wizardOAuthClientId,
                                placeholder: t('wizardOAuthClientIdPlaceholder'),
                                'data-testid': 'wizard-oauth-client-id',
                                onChange: (e: ClientEventLike) => setWizardOAuthClientId(e.target?.value ?? ''),
                              }),
                            ),
                            h('div', { className: 'dbt-wizard-oauth-field' },
                              h('label', { className: 'dbt-wizard-oauth-label', htmlFor: 'wizard-oauth-scope' }, t('wizardOAuthScopeOverrideLabel')),
                              h('input', {
                                id: 'wizard-oauth-scope',
                                className: 'dbt-input',
                                type: 'text',
                                value: wizardOAuthScope,
                                placeholder: t('wizardOAuthScopePlaceholder'),
                                'data-testid': 'wizard-oauth-scope',
                                onChange: (e: ClientEventLike) => setWizardOAuthScope(e.target?.value ?? ''),
                              }),
                            ),
                          )
                          return [
                            h('div', { key: 'oauth-head', className: 'dbt-proposal-head' },
                              h('strong', null, `${liveProbe.displayName || liveProbe.serverName || ''}`),
                              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                                h(Badge, { tone: 'warn' }, t('wizardOAuthRequiredBadge')),
                                liveProbe.oauthDiscovery?.discoveryKind === 'oidc'
                                  ? h(Badge, { tone: 'neutral' }, t('wizardOAuthOidcBadge'))
                                  : null,
                                liveProbe.oauthDiscovery?.prmFallbackUsed
                                  ? h(Badge, { tone: 'neutral' }, t('wizardOAuthPrmFallbackBadge'))
                                  : null,
                              ),
                            ),
                            h('p', { key: 'oauth-desc', className: 'dbt-detail-note', style: { margin: '4px 0' } }, t('wizardOAuthDiscoveryDesc')),
                            liveProbe.oauthDiscovery?.scopes?.length
                              ? h('p', { key: 'oauth-scopes', className: 'dbt-detail-note' }, `${t('wizardOAuthScopesLabel')} ${liveProbe.oauthDiscovery.scopes.join(', ')}`)
                              : null,
                            dcrSupported
                              ? h('details', {
                                key: 'oauth-adv',
                                className: 'dbt-wizard-oauth-details',
                                'data-testid': 'wizard-oauth-advanced-details',
                              },
                                h('summary', null, t('wizardOAuthAdvancedSummary')),
                                configFields,
                              )
                              : configFields,
                            h('div', { key: 'oauth-actions', className: 'dbt-wizard-actions' },
                              h('button', {
                                type: 'button',
                                className: 'dbt-btn dbt-btn-primary',
                                'data-testid': 'wizard-oauth-stage-btn',
                                disabled: hostBusy || oauthStageMissingClientId,
                                onClick: () => {
                                  void connectorStore.stageOAuthWizardLive({
                                    clientId: wizardOAuthClientId.trim(),
                                    scope: wizardOAuthScope.trim(),
                                  })
                                },
                              }, state.hostActionPending === 'oauth-stage' ? t('wizardOAuthStagingBtn') : t('wizardOAuthStageBtn')),
                            ),
                          ]
                        })()
                        : [
                        h('div', { key: 'sum', className: 'dbt-proposal-head' },
                          h('strong', null, `${liveProbe.displayName || liveProbe.serverName || ''}`),
                          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                            h(Badge, { tone: 'success' }, `${(liveProbe.readTools ?? []).length} ${t('wizardReadCountSuffix')}`),
                            h(Badge, { tone: 'danger' }, `${(liveProbe.blockedWriteTools ?? []).length} ${t('wizardBlockedCountSuffix')}`),
                          ),
                        ),
                        liveProbe.toolLoading === 'on-demand'
                          ? h('div', { key: 'ondemand', className: 'dbt-bay-alert', role: 'status', 'data-testid': 'wizard-ondemand-notice' }, t('wizardOnDemandNotice'))
                          : null,
                        liveProbe.toolLoading !== 'on-demand' && (liveProbe.readTools ?? []).length === 0
                          ? h('div', { key: 'emptytools', className: 'dbt-bay-alert', role: 'status', 'data-testid': 'wizard-empty-tools-notice' }, t('wizardEmptyToolsNotice'))
                          : null,
                        liveProbe.instructionsWarning
                          ? h('div', { key: 'instr', className: 'dbt-bay-alert', role: 'status' }, liveProbe.instructionsWarning)
                          : null,
                        h('div', { key: 'tools', className: 'dbt-proposal-tools' },
                          h('span', { className: 'dbt-detail-note' }, `${t('bayPropAllow')} ${(liveProbe.readTools ?? []).map((tool) => tool.rawName).join(' · ') || '—'}`),
                          (liveProbe.blockedWriteTools ?? []).length > 0
                            ? h('span', { className: 'dbt-danger-text', style: { fontSize: 11.5 } }, `${t('bayPropBlock')} ${(liveProbe.blockedWriteTools ?? []).map((tool) => tool.rawName).join(' · ')}`)
                            : null,
                        ),
                        liveProbe.dryRunAlert
                          ? h('div', { key: 'alert', className: 'dbt-bay-alert is-danger', role: 'alert' }, liveProbe.dryRunAlert.message)
                          : null,
                        (liveProbe.previewRows ?? []).length > 0
                          ? (() => {
                            const rows = liveProbe.previewRows ?? []
                            const cols = Object.keys(rows[0] ?? {}).slice(0, 5)
                            return h('div', { key: 'prev', className: 'dbt-bay-table-wrap' },
                              h('table', { className: 'dbt-bay-table' },
                                h('thead', null, h('tr', null, cols.map((col) => h('th', { key: col }, col)))),
                                h('tbody', null, rows.slice(0, 3).map((row, idx) => h('tr', { key: idx },
                                  cols.map((col) => h('td', { key: col }, row[col] ?? '—')),
                                ))),
                              ),
                            )
                          })()
                          : null,
                        h('div', { key: 'commit', className: 'dbt-wizard-actions' },
                          h('button', {
                            type: 'button',
                            className: 'dbt-btn dbt-btn-primary',
                            'data-testid': 'wizard-commit-btn',
                            disabled: hostBusy || Boolean(liveProbe.dryRunAlert) || liveProbe.toolLoading === 'on-demand' || (liveProbe.readTools ?? []).length === 0,
                            onClick: () => { void connectorStore.commitWizardLive() },
                          }, state.hostActionPending === 'commit' ? t('wizardCommittingBtn') : wizardCommitBtnLabel),
                        ),
                      ]),
                  )
                  : null,
                state.oauthWizard && (state.oauthWizard.step === 'staged' || state.oauthWizard.step === 'inspected')
                  ? h('div', { className: 'dbt-wizard-result', 'data-testid': 'wizard-oauth-account-slot' },
                    h('div', { className: 'dbt-proposal-head' },
                      h('strong', null, t('wizardOAuthAuthorizeStepTitle')),
                      h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                        h(Badge, { tone: stagedAuthorized ? 'success' : 'warn' }, stagedAuthorized ? t('wizardOAuthReadyBadge') : t('wizardOAuthWaitingBadge')),
                        h(Badge, { tone: 'neutral' }, state.oauthWizard.serverName),
                      ),
                    ),
                    h('p', { className: 'dbt-detail-note', style: { margin: 0 } },
                      stagedAuthorized ? t('wizardOAuthReadyHint') : t('wizardOAuthWaitingHint')),
                    h('div', { className: 'dbt-oauth-slot-frame' },
                      safeRenderConnectorAccountSlot(renderFactorySlot, state.oauthWizard.accountKey, 'section'),
                    ),
                    h('div', { className: 'dbt-wizard-actions' },
                      h('button', {
                        type: 'button',
                        className: stagedAuthorized && state.oauthWizard.step === 'staged' ? 'dbt-btn dbt-btn-primary' : 'dbt-btn',
                        'data-testid': 'wizard-inspect-live-btn',
                        disabled: hostBusy,
                        onClick: () => { void connectorStore.inspectLiveWizardServer({ serverName: state.oauthWizard!.serverName, displayName: state.oauthWizard!.displayName }) },
                      }, state.hostActionPending === 'inspect-live' ? t('wizardInspectingBtn') : t('wizardInspectLiveBtn')),
                    ),
                  )
                  : null,
                state.aiSecretError
                  ? h('div', { className: 'dbt-bay-alert is-danger', role: 'alert', 'data-testid': 'ai-secret-error' }, state.aiSecretError)
                  : null,
                state.hostActionMessage
                  ? h('div', { className: 'dbt-sandbox-banner ok', role: 'status', 'data-testid': 'wizard-status-ok', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' } },
                    h('span', null, state.hostActionMessage),
                    commitSucceeded
                      ? h('button', {
                        type: 'button',
                        className: 'dbt-btn dbt-btn-primary',
                        'data-testid': 'wizard-go-home-btn',
                        onClick: () => connectorStore.returnFromConfigHub('deals', true),
                      }, t('wizardGoHomeBtn'))
                      : null,
                  )
                  : null,
                state.hostActionError && state.hostActionError !== state.aiSecretError
                  ? h('div', { className: 'dbt-bay-alert is-danger', role: 'alert', 'data-testid': 'wizard-status-err' }, state.hostActionError)
                  : null,
              ),
              state.vendorBriefVisible
                ? h('div', { className: 'dbt-vendor-brief', 'data-testid': 'ai-vendor-brief-box' },
                  h('div', { className: 'dbt-proposal-head' },
                    h('strong', null, t('bayVendorBriefTitle')),
                    h('button', { type: 'button', className: 'dbt-btn', onClick: handleCopyBrief }, copiedBrief === 'ok' ? t('studioCopied') : (copiedBrief === 'err' ? t('copyFailed') : t('studioCopyJson'))),
                  ),
                  h('pre', { className: 'dbt-bay-pre' }, vendorBrief),
                )
                : null,
            ),

            h('div', { className: 'dbt-ai-side' },
              h('div', { className: 'dbt-bay-card' },
                h('strong', null, t('baySideSummaryTitle')),
                h('p', { className: 'dbt-detail-note', style: { margin: '4px 0 0' } },
                  `${t('dockMultiPrefix')} ${connectorStore.getActiveSourceCount() + 1} ${t('dockMultiSuffix')} · ${t('dockProtectedShort')}`),
              ),
              h('div', { className: 'dbt-bay-card', 'data-testid': 'wizard-persisted-controls' },
                h('strong', null, t('wizardPersistedTitle')),
                h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 6px' } },
                  state.hostManagedServers.length > 0 || state.hostHistory.canUndo
                    ? `${state.hostManagedServers.length} ${t('wizardManagedCountSuffix')}${state.hostHistory.lastSavedAt ? ` · ${state.hostHistory.lastSavedAt}` : ''}`
                    : t('bayUndoEmpty')),
                (state.hostManagedServers.length > 0 || state.hostHistory.canUndo)
                  ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                    state.hostManagedServers.length > 0
                      ? h('button', {
                        type: 'button',
                        className: 'dbt-btn',
                        'data-testid': 'wizard-sync-btn',
                        disabled: hostBusy,
                        onClick: () => { void connectorStore.syncManagedDataLive() },
                      }, state.hostActionPending === 'sync' ? t('intakeSyncingBtn') : t('intakeSyncNowBtn'))
                      : null,
                    state.hostHistory.canUndo
                      ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, width: '100%' } },
                        state.hostManagedServers.some((s) => s.authMode === 'oauth')
                          ? h('label', { className: 'dbt-detail-note', style: { display: 'flex', alignItems: 'center', gap: 6 } },
                            h('input', {
                              type: 'checkbox',
                              checked: revokeOAuthGrant,
                              'data-testid': 'wizard-undo-revoke-oauth',
                              onChange: (ev: ClientEventLike) => setRevokeOAuthGrant(Boolean(ev?.target?.checked)),
                            }),
                            t('wizardUndoRevokeOAuthLabel'),
                          )
                          : null,
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn',
                          style: { alignSelf: 'flex-start' },
                          'data-testid': 'wizard-undo-btn',
                          disabled: hostBusy,
                          onClick: () => {
                            void connectorStore.undoHostConnectorLive({ revokeOAuthGrant }).then((res) => {
                              if (res?.ok) setRevokeOAuthGrant(false)
                            })
                          },
                        }, state.hostHistory.historyCount > 1 ? `${t('wizardUndoBtn')} (${state.hostHistory.historyCount})` : t('wizardUndoBtn')),
                      )
                      : null,
                  )
                  : null,
              ),
            ),
            ),
            props.officeConnectorsSlot ?? null,
          )
          : h('div', { className: 'dbt-it-shell', 'data-testid': 'bay-it-pane' },
            h('div', { className: 'dbt-it-audience-bar', 'data-testid': 'it-audience-bar' },
              h('span', null, t('integrationsItAudienceBar')),
            ),
            state.hostQuarantinedServers.length > 0
              ? h('div', { className: 'dbt-bay-alert is-danger dbt-quarantine-banner', role: 'alert', 'data-testid': 'bay-quarantine-banner' },
                h('div', null,
                  h('strong', null, t('bayQuarantineTitle')),
                  h('p', { style: { margin: '2px 0 0' } }, `${t('bayQuarantineDesc')} ${state.hostQuarantinedServers.join(', ')}`),
                ),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn',
                  'data-testid': 'bay-repin-policy-btn',
                  disabled: hostBusy,
                  onClick: () => { void connectorStore.savePolicyLive() },
                }, t('bayRepinPolicyBtn')),
              )
              : null,
            h('div', { className: 'dbt-it-tabs', role: 'tablist' },
              ([
                ['systems', 'bayTabSystems'],
                ['mapping', 'bayTabMapping'],
                ['conflicts', 'bayTabConflicts'],
                ['firewall', 'bayTabFirewall'],
              ] as const).map(([key, labelKey]) => h('button', {
                key,
                type: 'button',
                role: 'tab',
                'aria-selected': state.configTab === key,
                className: `dbt-btn${state.configTab === key ? ' dbt-btn-primary' : ''}`,
                'data-testid': `bay-tab-${key}`,
                onClick: () => connectorStore.setConfigTab(key),
              }, t(labelKey))),
            ),

            state.configTab === 'systems'
              ? h('div', { className: 'dbt-bay-grid' },
                h('div', { className: 'dbt-bay-card', style: { gridColumn: '1 / -1' } },
                  h('div', { className: 'dbt-proposal-head' },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                      h(Badge, {
                        tone: state.connectorsServiceLive ? 'success' : (state.rpcStatus === 'error' ? 'danger' : 'warn'),
                        'data-testid': 'bay-rpc-status',
                      }, state.connectorsServiceLive
                        ? t('bayRpcLive')
                        : (state.canEnableConnectorsBundle
                          ? t('bayRpcConnectorsOff')
                          : (state.rpcStatus === 'error' ? t('bayRpcError') : t('bayRpcUnavailable')))),
                      state.rpcError ? h('span', { className: 'dbt-danger-text', style: { fontSize: 12 } }, state.rpcError) : null,
                    ),
                    h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                      state.canEnableConnectorsBundle ? h('button', {
                        type: 'button',
                        className: 'dbt-btn dbt-btn-primary',
                        'data-testid': 'bay-enable-connectors-btn',
                        onClick: () => { void connectorStore.enableConnectorsBundleLive() },
                      }, t('bayEnableConnectorsBtn')) : null,
                      h('button', {
                        type: 'button',
                        className: 'dbt-btn',
                        'data-testid': 'bay-rpc-sync-btn',
                        onClick: () => {
                          void connectorStore.syncRemoteRuntime()
                          void connectorStore.syncHostConnectorRuntime?.()
                        },
                      }, t('bayRpcSyncBtn')),
                    ),
                  ),
                ),
                h('div', { className: 'dbt-bay-card' },
                  h('strong', null, t('bayTier1Heading')),
                  h('div', { className: 'dbt-it-list' },
                    state.official.filter((c) => c.tier === 1).map((c) => {
                      const acct = state.accounts?.[c.packageName]
                      const canToggle = c.bundleStatus === 'installed' || c.bundleStatus === 'enabled'
                      const bundleText = c.bundleStatus === 'enabled'
                        ? t('bayBundleEnabled')
                        : (c.bundleStatus === 'installed' ? t('bayBundleInstalled') : (c.bundleStatus === 'missing' ? t('bayBundleMissing') : c.phase))
                      return h('div', { key: c.id, className: 'dbt-it-row' },
                        h('div', null,
                          h('strong', null, isEn ? trOr(c.bossNameKey, c.itLabel) : c.itLabel),
                          h('div', { className: 'dbt-detail-note' }, `${c.packageName} · ${c.trackLabel}`),
                        ),
                        h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                          acct?.signedIn ? h(Badge, { tone: 'success' }, acct.label || t('bayAccountSignedIn')) : null,
                          h(Badge, { tone: c.phase === 'connected' ? 'success' : 'neutral' }, bundleText),
                          canToggle ? h('button', {
                            type: 'button',
                            className: 'dbt-btn',
                            'data-testid': `bay-official-toggle-${c.id}`,
                            onClick: () => { void connectorStore.toggleOfficialConnectLive(c.id) },
                          }, c.phase === 'connected' ? t('bayDisableBtn') : t('bayEnableBtn')) : null,
                        ),
                      )
                    }),
                  ),
                ),
                h('div', { className: 'dbt-bay-card' },
                  h('strong', null, t('bayTier2Heading')),
                  h('div', { className: 'dbt-it-list' },
                    state.official.filter((c) => c.tier === 2).map((c) => {
                      const acct = state.accounts?.[c.packageName]
                      const canToggle = c.bundleStatus === 'installed' || c.bundleStatus === 'enabled'
                      const bundleText = c.bundleStatus === 'enabled'
                        ? t('bayBundleEnabled')
                        : (c.bundleStatus === 'installed' ? t('bayBundleInstalled') : (c.bundleStatus === 'missing' ? t('bayBundleMissing') : c.phase))
                      return h('div', { key: c.id, className: 'dbt-it-row' },
                        h('div', null,
                          h('strong', null, isEn ? trOr(c.bossNameKey, c.itLabel) : c.itLabel),
                          h('div', { className: 'dbt-detail-note' }, `${c.packageName} · ${c.trackLabel}`),
                        ),
                        h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                          acct?.signedIn ? h(Badge, { tone: 'success' }, acct.label || t('bayAccountSignedIn')) : null,
                          h(Badge, { tone: c.phase === 'connected' ? 'success' : (c.phase === 'expired' ? 'warn' : 'neutral') }, bundleText),
                          canToggle ? h('button', {
                            type: 'button',
                            className: 'dbt-btn',
                            'data-testid': `bay-official-toggle-${c.id}`,
                            onClick: () => { void connectorStore.toggleOfficialConnectLive(c.id) },
                          }, c.phase === 'connected' ? t('bayDisableBtn') : t('bayEnableBtn')) : null,
                        ),
                      )
                    }),
                  ),
                ),
                h('div', { className: 'dbt-bay-card', 'data-testid': 'bay-custom-list' },
                  h('strong', null, t('bayCustomListHeading')),
                  state.custom.length === 0
                    ? h('p', { className: 'dbt-detail-note', style: { margin: '6px 0 0' } }, t('bayCustomEmpty'))
                    : h('div', { className: 'dbt-it-list' },
                      state.custom.map((srv) => {
                        const pr = state.probeStates?.[srv.serverName]
                        const isConfiguredEnabled = srv.enabled !== false
                        const isConnected = srv.phase === 'connected'
                        const isFailed = srv.phase === 'failed'
                        const isConnecting = srv.phase === 'connecting'
                        const statusTone = isFailed ? 'danger' : (isConnected ? 'success' : (isConnecting ? 'warn' : 'neutral'))
                        const statusLabel = isFailed
                          ? t('bayBundleFailed')
                          : (isConnecting
                            ? t('bayBundleConnecting')
                            : (isConnected ? t('bayBundleEnabled') : t('bayBundleDisabled')))
                        const managedMeta = state.hostManagedServers.find((m) => m.serverName === srv.serverName)
                        const isAdopted = Boolean(managedMeta?.adopted || managedMeta?.managed === false)
                        const canToggle = !isAdopted
                        const canRemove = !isAdopted && !srv.inherited
                        const authLabel = managedMeta?.authMode === 'oauth'
                          ? t('bayBadgeAuthOAuth')
                          : (managedMeta?.authMode === 'bearer-ref' || srv.credentialRef ? t('bayBadgeAuthBearer') : t('bayBadgeAuthNone'))
                        return h('div', { key: srv.id, className: 'dbt-it-row-wrap', 'data-testid': `mcp-row-${srv.serverName}` },
                          h('div', { className: 'dbt-it-row-main' },
                            h('div', { style: { minWidth: 0 } },
                              h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                                h('strong', { className: 'dbt-tabular' }, srv.serverName),
                                h(Badge, { tone: isAdopted || srv.inherited ? 'neutral' : 'success' }, isAdopted || srv.inherited ? t('bayBadgeAdopted') : t('bayBadgeManaged')),
                                h(Badge, { tone: 'neutral' }, authLabel),
                                managedMeta?.toolLoading === 'on-demand' ? h(Badge, { tone: 'warn' }, t('bayBadgeOnDemand')) : null,
                              ),
                              h('div', { className: 'dbt-detail-note', style: { overflowWrap: 'anywhere' } }, `${srv.transport}${srv.url ? ` · ${srv.url}` : ''}`),
                              srv.error ? h('div', { className: 'dbt-detail-note dbt-danger-text', 'data-testid': `mcp-error-${srv.serverName}` }, srv.error) : null,
                              pr ? h('div', { className: 'dbt-detail-note', 'data-testid': `mcp-probe-status-${srv.serverName}` },
                                pr.status === 'running'
                                  ? t('bayProbing')
                                  : (pr.status === 'passed'
                                    ? `${t('bayProbePassed')} · ${Number(pr.tools ?? 0)} ${t('bayProbeToolsUnit')}`
                                    : `${t('bayProbeFailed')}：${pr.message ?? ''}`),
                              ) : null,
                            ),
                            h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                              h(Badge, { tone: statusTone }, statusLabel),
                              h('button', {
                                type: 'button',
                                className: 'dbt-btn',
                                'data-testid': `mcp-probe-${srv.serverName}`,
                                onClick: () => { void connectorStore.probeCustomMcp(srv.serverName) },
                              }, t('bayProbeBtn')),
                              canToggle ? h('button', {
                                type: 'button',
                                className: 'dbt-btn',
                                'data-testid': `mcp-toggle-${srv.serverName}`,
                                onClick: () => { void connectorStore.setCustomMcpEnabledLive(srv.id, !isConfiguredEnabled) },
                              }, isConfiguredEnabled ? t('bayDisableBtn') : t('bayEnableBtn')) : null,
                              canRemove ? (confirmDeleteId === srv.id
                                ? h('span', { className: 'dbt-confirm-row' },
                                  h('button', {
                                    type: 'button',
                                    className: 'dbt-btn dbt-btn-primary',
                                    'data-testid': `mcp-remove-confirm-${srv.serverName}`,
                                    onClick: () => {
                                      setConfirmDeleteId(null)
                                      void connectorStore.removeCustomMcpLive(srv.id)
                                    },
                                  }, t('confirmDeleteBtn')),
                                  h('button', {
                                    type: 'button',
                                    className: 'dbt-btn',
                                    onClick: () => setConfirmDeleteId(null),
                                  }, t('cancelDeleteBtn')),
                                )
                                : h('button', {
                                  type: 'button',
                                  className: 'dbt-btn',
                                  'data-testid': `mcp-remove-${srv.serverName}`,
                                  onClick: () => setConfirmDeleteId(srv.id),
                                }, t('bayRemoveBtn'))) : null,
                            ),
                          ),
                          managedMeta?.accountKey
                            ? h('div', { className: 'dbt-it-row-account', 'data-testid': `bay-oauth-account-${srv.serverName}` },
                              safeRenderConnectorAccountSlot(renderFactorySlot, managedMeta.accountKey, 'section'))
                            : null,
                        )
                      }),
                    ),
                ),
                h('div', { className: 'dbt-bay-card' },
                  h('strong', null, t('bayCustomAddHeading')),
                  h('div', { className: 'dbt-custom-form' },
                    h('input', { type: 'text', className: 'dbt-input', 'data-testid': 'mcp-add-name', 'aria-label': t('mcpNameAria'), placeholder: 'serverName (e.g. erp_ro)', value: mcpName, onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ mcpName: String(ev?.target?.value ?? '') }), onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleMcpSubmit() } }),
                    h('input', { type: 'text', className: 'dbt-input', 'data-testid': 'mcp-add-url', 'aria-label': t('mcpUrlAria'), placeholder: 'https://erp.example.com/mcp', value: mcpUrl, onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ mcpUrl: String(ev?.target?.value ?? '') }), onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleMcpSubmit() } }),
                    h('input', { type: 'text', className: 'dbt-input', 'data-testid': 'mcp-add-cred', 'aria-label': t('mcpCredAria'), placeholder: 'CRED_REF (no plaintext secret)', value: mcpCred, onChange: (ev: ClientEventLike) => connectorStore.setAdvancedDraft({ mcpCred: String(ev?.target?.value ?? '') }), onKeyDown: (ev: ClientEventLike) => { if (isImeEnter(ev)) handleMcpSubmit() } }),
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-primary',
                      'data-testid': 'mcp-add-submit',
                      disabled: !mcpName.trim() || !mcpUrl.trim(),
                      onClick: handleMcpSubmit,
                    }, t('bayAddMcpBtn')),
                  ),
                  state.addFormError ? h('div', { className: 'dbt-bay-alert is-danger', role: 'alert', 'data-testid': 'mcp-add-error' }, state.addFormError) : null,
                  h('p', { className: 'dbt-detail-note', style: { margin: '6px 0 0' } }, t('bayCustomOAuthHint')),
                ),
              )
              : state.configTab === 'mapping'
                ? h('div', { className: 'dbt-bay-grid' },
                  h('div', { className: 'dbt-bay-card' },
                    h('div', { className: 'dbt-proposal-head' },
                      h('strong', null, t('bayMappingHeading')),
                      h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                        h('button', { type: 'button', className: `dbt-btn${state.mapping.unit === 'wan' ? ' dbt-btn-primary' : ''}`, onClick: () => connectorStore.setMappingUnit('wan') }, t('bayUnitWan')),
                        h('button', { type: 'button', className: `dbt-btn${state.mapping.unit === 'yuan' ? ' dbt-btn-primary' : ''}`, onClick: () => connectorStore.setMappingUnit('yuan') }, t('bayUnitYuan')),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn dbt-btn-primary',
                          'data-testid': 'bay-save-mapping-btn',
                          disabled: hostBusy || Boolean(dryRun.unitAlert),
                          onClick: () => { void connectorStore.saveMappingLive() },
                        }, t('baySaveMappingBtn')),
                      ),
                    ),
                    dryRun.unitAlert
                      ? h('div', { className: 'dbt-bay-alert is-danger', role: 'alert' }, dryRun.unitAlert.message)
                      : null,
                    h('div', { className: 'dbt-bay-table-wrap' },
                      h('table', { className: 'dbt-bay-table' },
                        h('thead', null, h('tr', null,
                          h('th', null, t('bayColCanonical')),
                          h('th', null, t('bayColSource')),
                          h('th', null, t('bayColStatus')),
                        )),
                        h('tbody', null, Object.values(state.mapping.fields).map((f) => h('tr', { key: f.canonicalField },
                          h('td', null, f.canonicalLabel),
                          h('td', null, f.sourceColumn ?? '—'),
                          h('td', null, h(Badge, { tone: f.status === 'mapped' ? 'success' : 'warn' }, f.status === 'mapped' ? t('bayMapped') : t('bayUnmapped'))),
                        ))),
                      ),
                    ),
                    h('div', { className: 'dbt-bay-table-wrap', style: { marginTop: 10 } },
                      h('table', { className: 'dbt-bay-table' },
                        h('thead', null, h('tr', null, h('th', null, 'ID'), h('th', null, t('bayColCustomer')), h('th', null, t('bayColRaw')), h('th', null, t('bayColCents')))),
                        h('tbody', null, dryRun.previewRows.map((r) => h('tr', { key: r.rowIndex },
                          h('td', { className: 'dbt-tabular' }, r.id),
                          h('td', null, r.customer),
                          h('td', { className: 'dbt-tabular' }, String(r.rawAmount).replace(/\B(?=(\d{3})+(?!\d))/g, ',')),
                          h('td', { className: 'dbt-tabular' }, r.amountCents === null ? '—' : r.amountCents.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')),
                        ))),
                      ),
                    ),
                  ),
                  h('div', { className: 'dbt-bay-card' },
                    h('strong', null, t('bayMappingJsonTitle')),
                    h('pre', { className: 'dbt-bay-pre' }, connectorStore.getMappingPreviewJson()),
                  ),
                )
                : state.configTab === 'conflicts'
                  ? h('div', { className: 'dbt-bay-grid' },
                    h('div', { className: 'dbt-bay-card' },
                      h('div', { className: 'dbt-proposal-head' },
                        h('strong', null, t('bayConflictHeading')),
                        conflict
                          ? h(Badge, { tone: conflict.origin === 'remote-cache' ? 'success' : 'neutral', 'data-testid': 'bay-conflict-origin' },
                            conflict.origin === 'remote-cache' ? t('bayConflictSourceRemote') : t('bayConflictSourceWow'))
                          : null,
                      ),
                      h('div', { style: { display: 'flex', gap: 8, margin: '6px 0 8px', flexWrap: 'wrap' } },
                        h('button', { type: 'button', className: `dbt-btn${state.conflictPreference === 'prefer-newer-verified' ? ' dbt-btn-primary' : ''}`, onClick: () => connectorStore.setConflictPreference('prefer-newer-verified') }, t('bayPreferRemote')),
                        h('button', { type: 'button', className: `dbt-btn${state.conflictPreference === 'prefer-local' ? ' dbt-btn-primary' : ''}`, onClick: () => connectorStore.setConflictPreference('prefer-local') }, t('bayPreferLocal')),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn dbt-btn-primary',
                          'data-testid': 'bay-save-conflicts-btn',
                          disabled: hostBusy,
                          onClick: () => { void connectorStore.saveMappingLive() },
                        }, t('baySaveConflictsBtn')),
                      ),
                      conflict
                        ? [
                          h('p', { key: 'note', className: 'dbt-detail-note', style: { margin: '4px 0 8px' } }, conflict.conflictNote),
                          h('pre', { key: 'md', className: 'dbt-bay-pre' }, conflict.compareMarkdown),
                        ]
                        : h('p', { className: 'dbt-detail-note', style: { margin: '4px 0 0' } }, t('bayNoConflict')),
                    ),
                    h('div', { className: 'dbt-bay-card' },
                      h('strong', null, t('bayAliasHeading')),
                      h('div', { className: 'dbt-it-list' },
                        state.aliases.map((a) => h('div', { key: a.alias, className: 'dbt-it-row' },
                          h('span', null, `${a.alias} → ${a.entityId}`),
                          a.confirmed
                            ? h(Badge, { tone: 'success' }, t('bayAliasConfirmed'))
                            : h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: () => connectorStore.confirmAlias(a.alias) }, t('bayAliasConfirmBtn')),
                        )),
                      ),
                    ),
                  )
                  : h('div', { className: 'dbt-bay-grid' },
                    h('div', { className: 'dbt-bay-card' },
                      h('div', { className: 'dbt-proposal-head' },
                        h('strong', null, t('bayFirewallHeading')),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn dbt-btn-primary',
                          'data-testid': 'bay-save-policy-btn',
                          disabled: hostBusy,
                          onClick: () => { void connectorStore.savePolicyLive() },
                        }, t('baySavePolicyBtn')),
                      ),
                      h('div', { className: 'dbt-it-list' },
                        fw.toolRows.map((row) => h('div', { key: row.qualified, className: 'dbt-it-row' },
                          h('span', { className: 'dbt-tabular', style: { fontSize: 12, minWidth: 0, overflowWrap: 'anywhere' } },
                            row.qualified,
                            row.liveHash ? ` · #${row.liveHash.slice(0, 8)}` : ''),
                          h(Badge, { tone: row.driftDetected ? 'danger' : (row.allowed ? 'success' : 'danger') },
                            row.driftDetected ? t('bayToolDrift') : (row.allowed ? t('bayToolAllowed') : t('bayToolBlocked'))),
                        )),
                      ),
                    ),
                    h('details', { className: 'dbt-bay-card dbt-bay-redteam-details', 'data-testid': 'bay-redteam-details' },
                      h('summary', { className: 'dbt-bay-redteam-summary' },
                        h('strong', null, t('bayRedteamHeading')),
                        h(Badge, { tone: fw.redTeamCases.every((rt: { readonly blocked?: boolean }) => rt.blocked) ? 'success' : 'danger' },
                          `${t('bayRedteamSummaryPrefix')} ${fw.redTeamCases.filter((rt: { readonly blocked?: boolean }) => rt.blocked).length}/${fw.redTeamCases.length} ${t('bayRedteamPassedSuffix')}`),
                      ),
                      h('div', { className: 'dbt-it-list', style: { marginTop: 10 } },
                        fw.redTeamCases.map((rt) => h('div', { key: rt.id, className: 'dbt-it-row' },
                          h('div', null,
                            h('strong', null, rt.title),
                            h('div', { className: 'dbt-detail-note' }, rt.detail),
                          ),
                          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
                            h(Badge, { tone: rt.engineKind === 'real-engine' ? 'success' : 'warn' }, rt.engineKind === 'real-engine' ? t('bayKindReal') : t('bayKindDrill')),
                            h(Badge, { tone: rt.blocked ? 'success' : 'danger' }, rt.blocked ? 'PASS' : 'FAIL'),
                          ),
                        )),
                      ),
                    ),
                    h('div', { className: 'dbt-bay-card' },
                      h('div', { className: 'dbt-proposal-head' },
                        h('strong', null, 'readonly-guard-policy.json'),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn',
                          onClick: () => {
                            void copyTextWithFeedback(fw.policyJson).then((res) => setCopiedFirewall(res.ok ? 'ok' : 'err'))
                          },
                        }, copiedFirewall === 'ok' ? t('v8.copied') : (copiedFirewall === 'err' ? t('copyFailed') : t('copyFirewallBtn'))),
                      ),
                      h('pre', { className: 'dbt-bay-pre' }, fw.policyJson),
                    ),
                    h('details', { className: 'dbt-bay-card', 'data-testid': 'bay-overlay-details' },
                      h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, t('archConsultantTitle')),
                      h('p', { className: 'dbt-detail-note', style: { margin: '6px 0' } }, 'DSH 0.3.0-rc.4 overlay (@deepseek-ai/dsh-mcp-client, maxInstructionBytes: 1)'),
                      h('pre', { className: 'dbt-bay-pre' }, fw.overlayYaml),
                    ),
                  ),
          ),
    )

    if (inline) return content
    return h('div', {
      className: 'dbt-overlay-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': t('bayTitle'),
      'data-testid': 'deals-config-bay',
      onClick: (ev: ClientEventLike) => { if (ev?.target === ev?.currentTarget) connectorStore.closeOverlay() },
    }, content)
  }
}
