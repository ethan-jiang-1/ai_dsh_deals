/**
 * Minke UI/UX 1.0 (V12)「数据助手」面板（deals-integrations）view:
 * - Upper Control Hub: compact 4-source interactive topology filter bar +
 *   Connected Data Sources hub (real `offlineMode` toggle, sync all, undo with
 *   `revokeOAuthGrant`, per-source lifecycle & right-side Source Detail Drawer).
 * - Middle Unified Intake Workbench (3 clean tabs):
 *   1. Shared Folder & Office Apps (`Data Connector`)
 *   2. Company Systems (`MCP` — 2-way toggle: direct live read-only probe/OAuth 3-step/3-row
 *      verification vs WeChat & Vendor read-only handoff checklist)
 *   3. External Read-Only Agents (3 read-only gates + mount via standard MCP read-only path)
 * - Bottom Quiet IT Guardrails Fold: collapsed by default (0 ops jargon on boss surface),
 *   expands in-place via `bay-perspective-it` into the full 4-tab IT Console (preserving all
 *   existing `wizard-*`, `bay-*`, and `mcp-*` contracts).
 */
import type { ClientEventLike, ReactLike, RenderFactorySlotFn, TranslatorFn } from './client-types.ts'
import type { ConnectorOverlayState, ConnectorOverlayStore, HostSnapshotLike } from './connector-model.ts'
import { safeRenderConnectorAccountSlot } from './connector-oauth-flow.ts'
import type { UiPrimitives } from './helpers.ts'
import {
  buildFirewallEvaluation,
  buildRealConflict,
  buildVendorReadonlyBrief,
} from './connector-model.ts'
import {
  focusInitialInsideDialog,
  handleStackedDialogKeyDown,
  registerStackedDialog,
  type DialogContainerLike,
  type DialogFocusableLike,
} from './dialog-focus-trap.ts'
import { buildConnectorHandoffMessage, isEnglishTranslator, type ConnectorHandoffTarget } from './handoff-prompts.ts'
import { copyTextWithFeedback, isImeEnter } from './interaction-primitives.ts'
import { collectSnapshotSources, type SnapshotSummaryInput } from './snapshot-summary.ts'
import { deriveSourceLedger } from './source-ledger.ts'

type SourceFilterCategory = 'all' | 'directory' | 'connector' | 'mcp' | 'agent'
type IntakeTabId = 'dir-office' | 'mcp-system' | 'ext-agent'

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
    readonly onRefreshLocal?: () => void
  }) {
    // Unconditional top-level hooks for Rules of Hooks invariance.
    const [copiedBrief, setCopiedBrief] = useState<'idle' | 'ok' | 'err'>('idle')
    const [copiedFirewall, setCopiedFirewall] = useState<'idle' | 'ok' | 'err'>('idle')
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
    const [revokeOAuthGrant, setRevokeOAuthGrant] = useState(false)
    const [wizardOAuthClientId, setWizardOAuthClientId] = useState('')
    const [wizardOAuthScope, setWizardOAuthScope] = useState('')
    const [copiedCallback, setCopiedCallback] = useState<'idle' | 'ok' | 'err'>('idle')
    const [filterCategory, setFilterCategory] = useState<SourceFilterCategory>('all')
    const [intakeTab, setIntakeTab] = useState<IntakeTabId>('mcp-system')
    const [mcpSubMode, setMcpSubMode] = useState<'connect' | 'handoff'>('connect')
    const [handoffTarget, setHandoffTarget] = useState<ConnectorHandoffTarget>('finance')
    const [handoffFormat, setHandoffFormat] = useState<'wechat' | 'vendor'>('wechat')
    const [detailServerName, setDetailServerName] = useState<string | null>(null)
    const [detailConfirmRemove, setDetailConfirmRemove] = useState(false)
    const [detailPanelRef] = useState<{ current: DialogContainerLike | null }>(() => ({ current: null }))
    const [detailPrevFocusRef] = useState<{ current: DialogFocusableLike | null }>(() => ({ current: null }))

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
    const isItExpanded = state.configPerspective === 'it'
    const dryRun = connectorStore.getMappingDryRun()
    const conflict = buildRealConflict(snapshot, state.conflictPreference)
    const fw = buildFirewallEvaluation(state)
    const vendorBrief = buildVendorReadonlyBrief(isEn ? 'en' : 'zh')
    const wechatHandoff = buildConnectorHandoffMessage(t, handoffTarget)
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

    const handleCopyHandoff = (text: string) => {
      void copyTextWithFeedback(text).then((res) => {
        setCopiedBrief(res.ok ? 'ok' : 'err')
      })
    }

    const handleMcpSubmit = () => {
      if (!mcpName.trim() || !mcpUrl.trim()) return
      void connectorStore.saveCustomMcpLive({ serverName: mcpName, url: mcpUrl, credentialRef: mcpCred }).then((res) => {
        if (res?.ok) connectorStore.setAdvancedDraft({ mcpName: '', mcpUrl: '', mcpCred: '' })
      })
    }

    const collected = snapshot?.ok ? collectSnapshotSources(snapshot as SnapshotSummaryInput) : null
    const sourceLedger = snapshot?.ok ? deriveSourceLedger(snapshot as SnapshotSummaryInput, state) : null
    const localFileCount = sourceLedger ? sourceLedger.local.total : 0
    const connectedOfficial = state.official.filter((item) => item.bossVisible && item.phase === 'connected')
    const quarantinedSet = new Set(state.hostQuarantinedServers ?? [])
    const quarantinedCount = state.hostQuarantinedServers.length
      + state.hostManagedServers.filter((srv) => srv.status === 'quarantined' && !quarantinedSet.has(srv.serverName)).length
    const hasQuarantined = quarantinedCount > 0
    const fwPassedCount = fw.redTeamCases.filter((rt) => rt.blocked).length
    const fwTotalCount = fw.redTeamCases.length
    const fwAllBlocked = fwTotalCount > 0 && fwPassedCount === fwTotalCount
    const managedCount = state.hostManagedServers.length
    const activeExternalCount = sourceLedger ? sourceLedger.externalCount : 0
    const totalOnlineSources = (localFileCount > 0 ? 1 : 0) + activeExternalCount

    const toggleFilter = (cat: SourceFilterCategory) => {
      setFilterCategory((cur) => (cur === cat ? 'all' : cat))
    }

    const showDirectoryRow = filterCategory === 'all' || filterCategory === 'directory'
    const showOfficialRows = filterCategory === 'all' || filterCategory === 'connector'
    const showMcpRows = filterCategory === 'all' || filterCategory === 'mcp' || filterCategory === 'agent'

    const detailServer = detailServerName
      ? state.hostManagedServers.find((s) => s.serverName === detailServerName) ?? null
      : null
    const detailCustomRecord = detailServerName
      ? state.custom.find((c) => c.serverName === detailServerName) ?? null
      : null

    const closeDetailDrawer = () => {
      setDetailServerName(null)
      setDetailConfirmRemove(false)
    }

    useEffect(() => {
      if (state.oauthWizard) {
        setIntakeTab('mcp-system')
        setMcpSubMode('connect')
      }
    }, [state.oauthWizard?.step, state.oauthWizard?.serverName])

    useEffect(() => {
      if (detailServerName !== null && !detailServer) {
        setDetailServerName(null)
        setDetailConfirmRemove(false)
      }
    }, [detailServerName, detailServer])

    useEffect(() => {
      if (!detailServer) return undefined
      if (typeof document !== 'undefined') {
        const active = document.activeElement as (HTMLElement & DialogFocusableLike) | null
        if (active && active !== document.body && !active.closest?.('[data-testid="assistant-source-detail-drawer"]')) {
          detailPrevFocusRef.current = active
        }
      }
      const entry = {
        id: 'assistant-source-detail-drawer',
        getContainer: () => detailPanelRef.current
          ?? (typeof document !== 'undefined'
            ? (document.querySelector('[data-testid="assistant-source-detail-drawer"]') as DialogContainerLike | null)
            : null),
        onEscape: () => {
          setDetailServerName(null)
          setDetailConfirmRemove(false)
        },
        restoreFocusTarget: detailPrevFocusRef.current,
      }
      const handle = registerStackedDialog(entry)
      focusInitialInsideDialog(entry)
      const onKeyDown = (ev: KeyboardEvent) => {
        handleStackedDialogKeyDown('assistant-source-detail-drawer', ev)
      }
      if (typeof document !== 'undefined') {
        document.addEventListener('keydown', onKeyDown, true)
      }
      return () => {
        if (typeof document !== 'undefined') {
          document.removeEventListener('keydown', onKeyDown, true)
        }
        handle.unregister()
      }
    }, [detailServer?.serverName])

    const renderSourceDetailDrawer = () => {
      if (!detailServer) return null
      const isQuarantined = quarantinedSet.has(detailServer.serverName) || detailServer.status === 'quarantined'
      const isAdopted = Boolean(detailServer.adopted || !detailServer.managed)
      const isDisabled = !detailServer.enabled
      const detailNeedsAuth = detailServer.enabled && !isQuarantined && (
        detailServer.status === 'waiting-authorization'
        || detailServer.status === 'waiting-credentials'
        || (detailServer.authMode === 'oauth' && (detailServer.authorizationPhase === 'disconnected' || detailServer.authorizationPhase === 'error'))
      )
      const targetRecordId = detailCustomRecord?.id ?? `custom-${detailServer.serverName}`
      const liveTools = state.hostLiveTools.filter((tool) => tool.serverName === detailServer.serverName)
      const allowedTools = liveTools.filter((tool) => tool.readOnly && tool.allowedByPolicy && !tool.driftDetected)
      const blockedTools = liveTools.filter((tool) => !tool.readOnly || !tool.allowedByPolicy || tool.driftDetected)
      const statusLabel = isQuarantined
        ? t('daHubStatusQuarantined')
        : (isDisabled
          ? t('daHubStatusPaused')
          : (detailNeedsAuth ? t('daHubStatusNeedsAuth') : t('daHubStatusConnected')))
      const statusTone = isQuarantined ? 'danger' : (detailNeedsAuth ? 'warn' : (isDisabled ? 'neutral' : 'success'))
      const authLabel = detailServer.authMode === 'oauth'
        ? t('bayBadgeAuthOAuth')
        : (detailServer.authMode === 'bearer-ref' ? t('bayBadgeAuthBearer') : t('bayBadgeAuthNone'))

      return h('div', {
        className: 'dbt-da-detail-backdrop',
        'data-testid': 'assistant-source-detail-backdrop',
        onClick: (ev: ClientEventLike) => {
          if (ev?.target === ev?.currentTarget) closeDetailDrawer()
        },
      },
        h('aside', {
          ref: detailPanelRef,
          className: 'dbt-da-detail-panel',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': detailServer.displayName || detailServer.serverName,
          'data-testid': 'assistant-source-detail-drawer',
        },
          h('div', { className: 'dbt-da-detail-head' },
            h('div', null,
              h('strong', { style: { fontSize: 15 } }, detailServer.displayName || detailServer.serverName),
              h('div', { className: 'dbt-detail-note', style: { margin: 0 } }, detailServer.serverName),
            ),
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'detail-drawer-close-btn',
              onClick: closeDetailDrawer,
            }, t('daDetailCloseBtn')),
          ),
          h('div', { className: 'dbt-da-detail-body' },
            h('div', { className: 'dbt-bay-card' },
              h('div', { className: 'dbt-da-kv-row' },
                h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daDetailStatusLabel')),
                h(Badge, { tone: statusTone }, statusLabel),
              ),
              h('div', { className: 'dbt-da-kv-row' },
                h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daDetailUrlLabel')),
                h('span', { style: { overflowWrap: 'anywhere', textAlign: 'right' } }, detailServer.url || '—'),
              ),
              h('div', { className: 'dbt-da-kv-row' },
                h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daDetailOwnerLabel')),
                h('span', null, isAdopted ? t('daDetailOwnerAdopted') : t('daDetailOwnerManaged')),
              ),
              h('div', { className: 'dbt-da-kv-row' },
                h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daDetailAuthLabel')),
                h('span', null, authLabel),
              ),
            ),
            h('div', { className: 'dbt-bay-card' },
              h('strong', null, t('daDetailToolsHeading')),
              h('p', { className: 'dbt-detail-note', style: { margin: '6px 0 2px' } },
                `${t('daDetailReadToolsLabel')} (${allowedTools.length}): ${allowedTools.map((x) => x.rawName).join(', ') || '—'}`),
              blockedTools.length > 0
                ? h('p', { className: 'dbt-danger-text', style: { margin: '4px 0 0', fontSize: 12 } },
                  `${t('daDetailBlockedToolsLabel')} (${blockedTools.length}): ${blockedTools.map((x) => x.rawName).join(', ')}`)
                : null,
            ),
            detailServer.accountKey
              ? h('div', { className: 'dbt-bay-card' },
                safeRenderConnectorAccountSlot(renderFactorySlot, detailServer.accountKey, 'section'))
              : null,
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' } },
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                detailNeedsAuth
                  ? h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    'data-testid': 'detail-authorize-btn',
                    onClick: () => {
                      closeDetailDrawer()
                      connectorStore.openOAuthForServer(detailServer.serverName)
                    },
                  }, t('intakeAuthorizeBtn'))
                  : (!isQuarantined
                    ? h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-primary',
                      disabled: hostBusy || state.offlineMode,
                      onClick: () => { void connectorStore.syncManagedDataLive() },
                    }, t('intakeSyncNowBtn'))
                    : h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-primary',
                      onClick: () => {
                        closeDetailDrawer()
                        connectorStore.setConfigPerspective('it')
                      },
                    }, t('intakeResolveQuarantineBtn'))),
                !isAdopted && !isQuarantined
                  ? h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    disabled: hostBusy || state.offlineMode,
                    onClick: () => { void connectorStore.setCustomMcpEnabledLive(targetRecordId, isDisabled) },
                  }, isDisabled ? t('daHubResumeBtn') : t('daHubPauseBtn'))
                  : null,
              ),
              !isAdopted
                ? (detailConfirmRemove
                  ? h('div', { className: 'dbt-bay-alert is-danger', 'data-testid': 'detail-remove-confirm-box' },
                    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                      h('strong', null, t('daDetailRemoveConfirmTitle')),
                      h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn dbt-btn-primary',
                          'data-testid': 'detail-remove-confirm-btn',
                          onClick: () => {
                            closeDetailDrawer()
                            void connectorStore.removeCustomMcpLive(targetRecordId)
                          },
                        }, t('daDetailRemoveConfirmBtn')),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn',
                          onClick: () => setDetailConfirmRemove(false),
                        }, t('cancelDeleteBtn')),
                      ),
                    ),
                  )
                  : h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-ghost',
                    style: { alignSelf: 'flex-start' },
                    'data-testid': 'detail-remove-btn',
                    onClick: () => setDetailConfirmRemove(true),
                  }, t('daDetailRemoveBtn')))
                : h('p', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daDetailAdoptedNote')),
            ),
          ),
        ),
      )
    }

    const renderWizardMain = () => h('div', { key: 'wizard-main', className: 'dbt-ai-split', 'data-testid': 'bay-ai-pane' },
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
              disabled: hostBusy || state.offlineMode || !wizardServerName.trim() || !wizardUrl.trim(),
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
              h('button', { type: 'button', className: 'dbt-btn', onClick: () => handleCopyHandoff(vendorBrief) }, copiedBrief === 'ok' ? t('studioCopied') : (copiedBrief === 'err' ? t('copyFailed') : t('studioCopyJson'))),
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
        h('div', { className: 'dbt-bay-card' },
          h('strong', null, t('wizardPersistedTitle')),
          h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } },
            state.hostManagedServers.length > 0 || state.hostHistory.canUndo
              ? `${state.hostManagedServers.length} ${t('wizardManagedCountSuffix')}${state.hostHistory.lastSavedAt ? ` · ${state.hostHistory.lastSavedAt}` : ''}`
              : t('bayUndoEmpty')),
        ),
      ),
    )

    const renderItConsoleBody = () => h('div', { className: 'dbt-it-shell', 'data-testid': 'bay-it-pane' },
      h('div', { className: 'dbt-it-audience-bar', 'data-testid': 'it-audience-bar', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' } },
        h('span', null, t('integrationsItAudienceBar')),
        h('button', {
          type: 'button',
          className: 'dbt-btn',
          'data-testid': 'bay-perspective-ai',
          onClick: () => connectorStore.setConfigPerspective('ai'),
        }, t('daItFoldCollapse')),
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
    )

    const content = h('div', {
      className: inline ? 'dbt-hub-inline-pane' : 'dbt-overlay-sheet is-wide',
      ...(inline ? { 'data-testid': 'deals-config-bay' } : {}),
    },
      !inline
        ? h('div', { className: 'dbt-overlay-head' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'bay-return-cockpit-btn',
              onClick: () => connectorStore.closeOverlay(),
            }, t('bayReturnCockpit')),
            h('h2', { className: 'dbt-overlay-title', style: { margin: 0 } }, t('navIntegrationsTitle')),
          ),
        )
        : null,

      // 1. Compact 4-Source Interactive Topology Bar
      h('section', { className: 'dbt-da-topo', 'data-testid': 'assistant-source-topology' },
        h('div', { className: 'dbt-da-topo-grid' },
          h('button', {
            type: 'button',
            className: `dbt-da-topo-card${filterCategory === 'directory' ? ' is-selected' : ''}`,
            'aria-pressed': filterCategory === 'directory',
            'data-testid': 'topo-cat-directory',
            onClick: () => toggleFilter('directory'),
          },
            h('span', { className: 'dbt-da-topo-top' },
              h('span', null, t('daTopoDirTitle')),
              h(Badge, { tone: localFileCount > 0 ? 'success' : 'warn' }, String(localFileCount)),
            ),
            h('span', { className: 'dbt-da-topo-meta' },
              h('span', null, t('daTopoDirMeta')),
              h('span', null, t('daTopoDirTag')),
            ),
          ),
          h('button', {
            type: 'button',
            className: `dbt-da-topo-card${filterCategory === 'connector' ? ' is-selected' : ''}`,
            'aria-pressed': filterCategory === 'connector',
            'data-testid': 'topo-cat-connector',
            onClick: () => toggleFilter('connector'),
          },
            h('span', { className: 'dbt-da-topo-top' },
              h('span', null, t('daTopoOfficeTitle')),
              h(Badge, { tone: connectedOfficial.length > 0 ? 'success' : 'neutral' }, String(connectedOfficial.length)),
            ),
            h('span', { className: 'dbt-da-topo-meta' },
              h('span', null, t('daTopoOfficeMeta')),
              h('span', null, t('daTopoOfficeTag')),
            ),
          ),
          h('button', {
            type: 'button',
            className: `dbt-da-topo-card${filterCategory === 'mcp' ? ' is-selected' : ''}${hasQuarantined ? ' is-alert' : ''}`,
            'aria-pressed': filterCategory === 'mcp',
            'data-testid': 'topo-cat-mcp',
            onClick: () => toggleFilter('mcp'),
          },
            h('span', { className: 'dbt-da-topo-top' },
              h('span', null, t('daTopoMcpTitle')),
              h(Badge, { tone: hasQuarantined ? 'danger' : (managedCount > 0 ? 'success' : 'neutral') }, String(managedCount)),
            ),
            h('span', { className: 'dbt-da-topo-meta' },
              h('span', null, t('daTopoMcpMeta')),
              h('span', null, t('daTopoMcpTag')),
            ),
          ),
          h('button', {
            type: 'button',
            className: `dbt-da-topo-card${filterCategory === 'agent' ? ' is-selected' : ''}`,
            'aria-pressed': filterCategory === 'agent',
            'data-testid': 'topo-cat-agent',
            onClick: () => toggleFilter('agent'),
          },
            h('span', { className: 'dbt-da-topo-top' },
              h('span', null, t('daTopoAgentTitle')),
              h(Badge, { tone: 'neutral' }, '0'),
            ),
            h('span', { className: 'dbt-da-topo-meta' },
              h('span', null, t('daTopoAgentMeta')),
              h('span', null, t('daTopoAgentTag')),
            ),
          ),
        ),
        h('div', { className: 'dbt-da-topo-flow' },
          h('span', null, t('daTopoFlowCaption')),
          filterCategory !== 'all'
            ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost',
              'data-testid': 'topo-filter-clear-btn',
              onClick: () => setFilterCategory('all'),
            }, t('daTopoFilterClear'))
            : h('span', null, t('daTopoFilterHint')),
        ),
      ),

      // 2. Upper Control Hub: Active Connected Data Sources (with real offlineMode toggle + Sync + Undo/revokeOAuthGrant)
      h('section', { className: 'dbt-da-hub', 'data-testid': 'assistant-active-hub' },
        h('div', { className: 'dbt-da-hub-head', 'data-testid': 'wizard-persisted-controls' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            h('strong', { style: { fontSize: 14 } }, `${t('daHubTitle')} (${totalOnlineSources} ${t(state.offlineMode ? 'daHubOfflineCountSuffix' : 'daHubCountSuffix')})`),
            state.lastSyncedAt ? h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, `${t('intakeSyncedAtPrefix')} ${state.lastSyncedAt}`) : null,
          ),
          h('div', { className: 'dbt-da-hub-controls' },
            h('label', { className: 'dbt-intake-offline-toggle' },
              h('input', {
                type: 'checkbox',
                checked: state.offlineMode,
                'data-testid': 'intake-offline-toggle',
                onChange: (ev: ClientEventLike) => connectorStore.setOfflineMode(Boolean(ev?.target?.checked)),
              }),
              t('intakeOfflineLabel'),
            ),
            state.hostManagedServers.length > 0
              ? h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'wizard-sync-btn',
                disabled: hostBusy || state.offlineMode,
                onClick: () => { void connectorStore.syncManagedDataLive() },
              }, state.hostActionPending === 'sync' ? t('intakeSyncingBtn') : t('intakeSyncNowBtn'))
              : null,
            state.hostHistory.canUndo
              ? h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                state.hostManagedServers.some((s) => s.authMode === 'oauth')
                  ? h('label', { className: 'dbt-detail-note', style: { display: 'flex', alignItems: 'center', gap: 5, margin: 0 } },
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
          ),
        ),
        showDirectoryRow
          ? h('div', { className: 'dbt-da-source-row', 'data-testid': 'hub-row-directory' },
            h('div', { className: 'dbt-da-source-left' },
              h('span', { className: `dbt-da-dot${localFileCount > 0 ? ' is-ok' : ' is-warn'}` }),
              h('div', null,
                h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                  h('strong', null, t('daHubDirName')),
                  h(Badge, { tone: 'neutral' }, t('daTopoDirTag')),
                ),
                h('div', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daHubDirSub')),
              ),
            ),
            h('div', { className: 'dbt-da-source-right' },
              props.onRefreshLocal
                ? h('button', { type: 'button', className: 'dbt-btn', onClick: props.onRefreshLocal }, t('refresh'))
                : null,
            ),
          )
          : null,
        showOfficialRows
          ? connectedOfficial.map((app) => h('div', { key: app.id, className: 'dbt-da-source-row' },
            h('div', { className: 'dbt-da-source-left' },
              h('span', { className: `dbt-da-dot${state.offlineMode ? ' is-warn' : ' is-ok'}` }),
              h('div', null,
                h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                  h('strong', null, t(app.bossNameKey)),
                  h(Badge, { tone: 'neutral' }, t('daTopoOfficeTag')),
                ),
                h('div', { className: 'dbt-detail-note', style: { margin: 0 } }, t(app.bossDescKey)),
              ),
            ),
            h('div', { className: 'dbt-da-source-right' },
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                disabled: state.offlineMode,
                onClick: () => { void connectorStore.toggleOfficialConnectLive(app.id) },
              }, t('intakeBtnDisconnect')),
            ),
          ))
          : null,
        showMcpRows
          ? state.hostManagedServers.map((srv) => {
            const isQuarantined = quarantinedSet.has(srv.serverName) || srv.status === 'quarantined'
            const needsAuth = srv.enabled && !isQuarantined && (
              srv.status === 'waiting-authorization'
              || srv.status === 'waiting-credentials'
              || (srv.authMode === 'oauth' && (srv.authorizationPhase === 'disconnected' || srv.authorizationPhase === 'error'))
            )
            const isAdopted = Boolean(srv.adopted || !srv.managed)
            const dotClass = isQuarantined ? ' is-danger' : (needsAuth || state.offlineMode ? ' is-warn' : (srv.enabled && srv.status === 'connected' ? ' is-ok' : ''))
            const rowClass = isQuarantined ? ' is-paused' : (needsAuth ? ' is-warn' : '')
            return h('div', { key: srv.serverName, className: `dbt-da-source-row${rowClass}`, 'data-testid': `hub-source-${srv.serverName}` },
              h('div', { className: 'dbt-da-source-left' },
                h('span', { className: `dbt-da-dot${dotClass}` }),
                h('div', null,
                  h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                    h('strong', null, srv.displayName || srv.serverName),
                    h(Badge, { tone: 'neutral' }, t('daTopoMcpTag')),
                    isAdopted ? h(Badge, { tone: 'neutral' }, t('bayBadgeAdopted')) : null,
                  ),
                  h('div', { className: 'dbt-detail-note', style: { margin: 0, overflowWrap: 'anywhere' } },
                    isQuarantined
                      ? t('daHubStatusQuarantined')
                      : (!srv.enabled
                        ? t('daHubStatusPaused')
                        : (needsAuth ? t('daHubStatusNeedsAuth') : (srv.url || t('daHubStatusConnected'))))),
                ),
              ),
              h('div', { className: 'dbt-da-source-right' },
                needsAuth
                  ? h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => connectorStore.openOAuthForServer(srv.serverName),
                  }, t('intakeAuthorizeBtn'))
                  : (isQuarantined
                    ? h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-primary',
                      onClick: () => connectorStore.setConfigPerspective('it'),
                    }, t('intakeResolveQuarantineBtn'))
                    : null),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn dbt-btn-ghost',
                  'data-testid': `hub-detail-${srv.serverName}`,
                  onClick: () => {
                    setDetailConfirmRemove(false)
                    setDetailServerName(srv.serverName)
                  },
                }, t('daHubDetailBtn')),
              ),
            )
          })
          : null,
        !showDirectoryRow && (!showOfficialRows || connectedOfficial.length === 0) && (!showMcpRows || state.hostManagedServers.length === 0)
          ? h('div', { className: 'dbt-da-source-row' },
            h('span', { className: 'dbt-detail-note', style: { margin: 0 } }, t('daHubEmptyFilter')))
          : null,
      ),

      // 3. Unified 3-Tab Intake Workbench
      h('section', { className: 'dbt-da-intake', 'data-testid': 'assistant-intake-workbench' },
        h('div', { className: 'dbt-da-intake-head' },
          h('strong', { style: { fontSize: 14 } }, t('daIntakeTitle')),
          h('div', { className: 'dbt-da-intake-tabs', role: 'tablist', 'aria-label': t('daIntakeTitle') },
            ([
              ['dir-office', 'daTabDirOffice'],
              ['mcp-system', 'daTabMcpSystem'],
              ['ext-agent', 'daTabExtAgent'],
            ] as const).map(([tabId, labelKey]) => h('button', {
              key: tabId,
              type: 'button',
              role: 'tab',
              'aria-selected': intakeTab === tabId,
              className: `dbt-da-intake-tab${intakeTab === tabId ? ' is-active' : ''}`,
              'data-testid': `intake-tab-${tabId}`,
              onClick: () => setIntakeTab(tabId),
            }, t(labelKey))),
          ),
        ),
        h('div', { className: 'dbt-da-intake-body' },
          intakeTab === 'dir-office'
            ? [
              h('div', { key: 'dir-note', className: 'dbt-bay-card' },
                h('strong', null, t('daHubDirName')),
                h('p', { className: 'dbt-detail-note', style: { margin: '4px 0 8px' } }, t('daHubDirSub')),
                props.onRefreshLocal
                  ? h('button', { type: 'button', className: 'dbt-btn dbt-btn-primary', onClick: props.onRefreshLocal }, t('refresh'))
                  : null,
              ),
              props.officeConnectorsSlot ? h('div', { key: 'office-slot' }, props.officeConnectorsSlot) : null,
            ]
            : intakeTab === 'ext-agent'
              ? [
                h('div', { key: 'gate', className: 'dbt-da-agent-gate' }, t('daAgentGateSummary')),
                h('div', { key: 'agent-card', className: 'dbt-bay-card' },
                  h('div', { className: 'dbt-proposal-head' },
                    h('strong', null, t('daAgentCardTitle')),
                    h(Badge, { tone: 'success' }, t('daAgentCardBadge')),
                  ),
                  h('p', { className: 'dbt-detail-note', style: { margin: '4px 0 10px' } }, t('daAgentCardDesc')),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    'data-testid': 'da-mount-agent-btn',
                    onClick: () => {
                      setIntakeTab('mcp-system')
                      setMcpSubMode('connect')
                    },
                  }, t('daAgentMountBtn')),
                ),
                h('p', { key: 'future', className: 'dbt-detail-note', style: { margin: 0 } }, t('daAgentFutureNote')),
              ]
              : [
                h('div', { key: 'subseg', className: 'dbt-da-subseg', role: 'tablist', 'aria-label': t('daTabMcpSystem') },
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': mcpSubMode === 'connect',
                    className: `dbt-da-subseg-btn${mcpSubMode === 'connect' ? ' is-active' : ''}`,
                    'data-testid': 'mcp-submode-connect',
                    onClick: () => setMcpSubMode('connect'),
                  }, t('daSubConnect')),
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': mcpSubMode === 'handoff',
                    className: `dbt-da-subseg-btn${mcpSubMode === 'handoff' ? ' is-active' : ''}`,
                    'data-testid': 'mcp-submode-handoff',
                    onClick: () => setMcpSubMode('handoff'),
                  }, t('daSubHandoff')),
                ),
                mcpSubMode === 'connect'
                  ? renderWizardMain()
                  : h('div', { key: 'handoff', className: 'dbt-bay-card', 'data-testid': 'da-handoff-pane' },
                    h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 } },
                      handoffFormat === 'wechat'
                        ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                          ([
                            ['finance', 'daHandoffFinanceLabel'],
                            ['sales', 'daHandoffSalesLabel'],
                            ['comms', 'daHandoffCommsLabel'],
                          ] as const).map(([key, labelKey]) => h('button', {
                            key,
                            type: 'button',
                            className: `dbt-btn${handoffTarget === key ? ' dbt-btn-primary' : ''}`,
                            'aria-pressed': handoffTarget === key,
                            onClick: () => { setHandoffTarget(key); setCopiedBrief('idle') },
                          }, t(labelKey))),
                        )
                        : h('span', null),
                      h('div', { style: { display: 'flex', gap: 6 } },
                        h('button', {
                          type: 'button',
                          className: `dbt-btn${handoffFormat === 'wechat' ? ' dbt-btn-primary' : ''}`,
                          'aria-pressed': handoffFormat === 'wechat',
                          onClick: () => { setHandoffFormat('wechat'); setCopiedBrief('idle') },
                        }, t('daHandoffFmtWechat')),
                        h('button', {
                          type: 'button',
                          className: `dbt-btn${handoffFormat === 'vendor' ? ' dbt-btn-primary' : ''}`,
                          'aria-pressed': handoffFormat === 'vendor',
                          onClick: () => { setHandoffFormat('vendor'); setCopiedBrief('idle') },
                        }, t('daHandoffFmtVendor')),
                      ),
                    ),
                    h('pre', { className: 'dbt-bay-pre' }, handoffFormat === 'wechat' ? wechatHandoff : vendorBrief),
                    h('div', { style: { marginTop: 8 } },
                      h('button', {
                        type: 'button',
                        className: 'dbt-btn dbt-btn-primary',
                        'data-testid': 'da-copy-handoff-btn',
                        onClick: () => handleCopyHandoff(handoffFormat === 'wechat' ? wechatHandoff : vendorBrief),
                      }, copiedBrief === 'ok' ? t('studioCopied') : (copiedBrief === 'err' ? t('copyFailed') : t('daHandoffCopyBtn'))),
                    ),
                  ),
              ],
        ),
      ),

      // Keep quiet office connectors accessible below intake when on non-office tab so default view stays compact & compatible
      intakeTab !== 'dir-office' ? (props.officeConnectorsSlot ?? null) : null,

      // 4. Bottom Quiet IT Guardrails Fold (collapsed by default -> 0 ops jargon on boss default surface)
      h('section', {
        className: `dbt-da-it-fold${hasQuarantined ? ' is-alert' : ''}`,
        'data-testid': 'assistant-it-quiet-fold',
      },
        h('button', {
          type: 'button',
          className: 'dbt-da-it-fold-head',
          'data-testid': 'bay-perspective-it',
          'aria-expanded': isItExpanded,
          onClick: () => connectorStore.setConfigPerspective(isItExpanded ? 'ai' : 'it'),
        },
          h('span', { style: { display: 'block' } },
            h('strong', { style: { display: 'block' } }, t('daItFoldTitle')),
            h('span', { className: 'dbt-detail-note', style: { display: 'block', margin: 0 } }, t('daItFoldSub')),
          ),
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
            h(Badge, { tone: hasQuarantined || !fwAllBlocked ? 'danger' : 'success' },
              hasQuarantined
                ? t('daItFoldAlertBadge').replace('{count}', String(quarantinedCount))
                : t('daItFoldOkBadge').replace('{passed}', String(fwPassedCount)).replace('{total}', String(fwTotalCount))),
            h('span', null, isItExpanded ? t('daItFoldCollapse') : t('daItFoldExpand')),
          ),
        ),
        isItExpanded
          ? h('div', { className: 'dbt-da-it-fold-body' }, renderItConsoleBody())
          : null,
      ),

      renderSourceDetailDrawer(),
    )

    if (inline) return content
    return h('div', {
      className: 'dbt-overlay-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': t('navIntegrationsTitle'),
      'data-testid': 'deals-config-bay',
      onClick: (ev: ClientEventLike) => { if (ev?.target === ev?.currentTarget) connectorStore.closeOverlay() },
    }, content)
  }
}
