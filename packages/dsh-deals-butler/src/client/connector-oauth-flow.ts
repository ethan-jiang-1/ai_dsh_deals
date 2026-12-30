/**
 * Focused browser-safe OAuth 3-step wizard helpers and `connector.account`
 * slot rendering extracted out of `connector-model.ts` to keep it lean.
 */
import type { ClientChild, RenderFactorySlotFn } from './client-types.ts'
import { detectPlaintextSecret } from '../engine/guard-policy.ts'
import {
  postConnectorInspectLive,
  postConnectorOAuthStage,
  type HostConnectorRuntimeSnapshot,
  type HostManagedServerInput,
  type HostMutationResult,
  type HostOAuthDiscoveryView,
  type HostProbeResult,
} from './connector-host-api.ts'

export interface OAuthWizardStageState {
  readonly step: 'discovered' | 'staged' | 'inspected'
  readonly serverName: string
  readonly displayName: string
  readonly url: string
  readonly accountKey: string
  readonly credentialKey?: string
  readonly suggestedCallbackPath?: string
  readonly clientId?: string
  readonly scope?: string
  readonly oauthDiscovery?: HostOAuthDiscoveryView
  readonly toolLoading?: 'eager' | 'on-demand'
}

export function safeRenderConnectorAccountSlot(
  renderFactorySlot: RenderFactorySlotFn | undefined,
  accountKey: string | undefined,
  presentation: 'status' | 'section',
): ClientChild {
  if (typeof renderFactorySlot !== 'function' || !accountKey || accountKey.trim() === '') {
    return null
  }
  try {
    return renderFactorySlot('connector.account', { account: accountKey, presentation }, { fallback: null })
  } catch {
    // Host slot registration is optional across harness profiles; degrade silently to null
    // so the wizard and intake cards remain usable when the upstream account UI slot throws.
    return null
  }
}

export function deriveOAuthWizardAfterProbe(
  probe: HostProbeResult,
  input: { readonly serverName: string; readonly displayName: string; readonly url: string },
): OAuthWizardStageState | null {
  if (!probe.ok || probe.authRequired !== true || probe.authMode !== 'oauth') return null
  const serverName = probe.serverName ?? input.serverName
  const displayName = probe.displayName ?? (input.displayName || serverName)
  const url = probe.url ?? input.url
  const scope = probe.oauthDiscovery?.scopes?.join(' ').trim()
  return {
    step: 'discovered',
    serverName,
    displayName,
    url,
    accountKey: `mcp:${serverName}`,
    ...(probe.suggestedCredentialKey ? { credentialKey: probe.suggestedCredentialKey } : {}),
    ...(probe.suggestedCallbackPath ? { suggestedCallbackPath: probe.suggestedCallbackPath } : {}),
    ...(scope ? { scope } : {}),
    ...(probe.oauthDiscovery ? { oauthDiscovery: probe.oauthDiscovery } : {}),
  }
}

export function buildOAuthCommitServerPayload(
  oauthWizard: OAuthWizardStageState,
  overrides?: { readonly serverName?: string; readonly displayName?: string; readonly url?: string },
): HostManagedServerInput {
  const serverName = overrides?.serverName ?? oauthWizard.serverName
  const displayName = overrides?.displayName ?? (oauthWizard.displayName || serverName)
  const url = overrides?.url ?? oauthWizard.url
  return {
    serverName,
    displayName,
    transport: 'streamable-http',
    url,
    authMode: 'oauth',
    ...(oauthWizard.credentialKey
      ? {
          oauth: {
            credentialKey: oauthWizard.credentialKey,
            ...(oauthWizard.clientId ? { clientId: oauthWizard.clientId } : {}),
            ...(oauthWizard.scope ? { scope: oauthWizard.scope } : {}),
          },
        }
      : {}),
    enabled: true,
  }
}

export interface ConnectorOAuthFlowBridge {
  readonly getPending: () => string | null
  readonly getOAuthWizard: () => OAuthWizardStageState | null
  readonly getDraft: () => { readonly serverName: string; readonly displayName: string; readonly url: string }
  readonly getWizardEpoch: () => number
  readonly bumpWizardEpoch: () => number
  readonly bumpRuntimeEpoch: () => void
  readonly applyRuntime: (runtime: HostConnectorRuntimeSnapshot) => void
  readonly patchState: (patch: {
    readonly hostActionPending?: string | null
    readonly hostActionError?: string | null
    readonly hostActionMessage?: string | null
    readonly hostActionStatus?: { readonly kind: 'ok' | 'err'; readonly action: 'oauth-stage' | 'inspect-live'; readonly code?: string } | null
    readonly oauthWizard?: OAuthWizardStageState | null
    readonly liveProbeResult?: HostProbeResult | null
    readonly mapping?: HostProbeResult['mappingDraft']
  }) => void
  readonly normalizeError: (err: unknown) => string
}

export function createConnectorOAuthFlowActions(bridge: ConnectorOAuthFlowBridge) {
  return {
    async stageOAuthWizardLive(overrides?: {
      readonly serverName?: string
      readonly displayName?: string
      readonly url?: string
      readonly credentialKey?: string
      readonly clientId?: string
      readonly scope?: string
    }): Promise<HostMutationResult> {
      const pending = bridge.getPending()
      if (pending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${pending}" is already running` }
      }
      const wizard = bridge.getOAuthWizard()
      const draft = bridge.getDraft()
      const serverName = String(overrides?.serverName ?? wizard?.serverName ?? draft.serverName).trim()
      const displayName = String(overrides?.displayName ?? wizard?.displayName ?? draft.displayName ?? serverName).trim()
      const url = String(overrides?.url ?? wizard?.url ?? draft.url).trim()
      const credentialKey = overrides?.credentialKey ?? wizard?.credentialKey
      const hasClientIdOverride = overrides !== undefined && Object.hasOwn(overrides, 'clientId') && overrides.clientId !== undefined
      const hasScopeOverride = overrides !== undefined && Object.hasOwn(overrides, 'scope') && overrides.scope !== undefined
      const clientId = (hasClientIdOverride ? overrides.clientId!.trim() : wizard?.clientId?.trim()) || undefined
      const scope = (hasScopeOverride ? overrides.scope!.trim() : wizard?.scope?.trim()) || undefined
      if (!serverName || !url) {
        const msg = '请先试探远端地址再启动授权。'
        bridge.patchState({ hostActionError: msg, hostActionStatus: { kind: 'err', action: 'oauth-stage', code: 'INVALID_OAUTH_STAGE' } })
        return { ok: false, code: 'INVALID_OAUTH_STAGE', message: msg }
      }
      if ((clientId && detectPlaintextSecret(clientId)) || (scope && detectPlaintextSecret(scope))) {
        const msg = '已在本地拦下疑似明文密钥（零字节发出），Client ID 请仅填写应用公开标识。'
        bridge.patchState({ hostActionError: msg, hostActionStatus: { kind: 'err', action: 'oauth-stage', code: 'PLAINTEXT_SECRET' } })
        return { ok: false, code: 'PLAINTEXT_SECRET', message: msg }
      }
      const myWizardEpoch = bridge.bumpWizardEpoch()
      bridge.bumpRuntimeEpoch()
      bridge.patchState({ hostActionPending: 'oauth-stage', hostActionError: null, hostActionMessage: null, hostActionStatus: null })
      try {
        const res = await postConnectorOAuthStage({
          serverName,
          displayName,
          url,
          ...(credentialKey ? { credentialKey } : {}),
          ...(clientId ? { clientId } : {}),
          ...(scope ? { scope } : {}),
        })
        bridge.bumpRuntimeEpoch()
        if (myWizardEpoch !== bridge.getWizardEpoch()) {
          if (bridge.getPending() === 'oauth-stage') bridge.patchState({ hostActionPending: null })
          return res
        }
        if (res.ok && res.runtime) bridge.applyRuntime(res.runtime)
        const nextWizard: OAuthWizardStageState | null = res.ok
          ? {
              step: 'staged',
              serverName: res.server?.serverName ?? serverName,
              displayName: res.server?.displayName ?? displayName,
              url: res.server?.url ?? url,
              accountKey: res.accountKey ?? `mcp:${serverName}`,
              ...(res.server?.oauth?.credentialKey ?? credentialKey
                ? { credentialKey: res.server?.oauth?.credentialKey ?? credentialKey }
                : {}),
              ...(wizard?.suggestedCallbackPath ? { suggestedCallbackPath: wizard.suggestedCallbackPath } : {}),
              ...(res.server?.oauth?.clientId ?? clientId
                ? { clientId: res.server?.oauth?.clientId ?? clientId }
                : {}),
              ...(res.server?.oauth?.scope ?? scope
                ? { scope: res.server?.oauth?.scope ?? scope }
                : {}),
              ...(wizard?.oauthDiscovery ? { oauthDiscovery: wizard.oauthDiscovery } : {}),
            }
          : wizard
        bridge.patchState({
          hostActionPending: null,
          oauthWizard: nextWizard,
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'OAuth stage failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'oauth-stage' }
            : { kind: 'err', action: 'oauth-stage', ...(res.code ? { code: res.code } : {}) },
        })
        return res
      } catch (err) {
        if (myWizardEpoch !== bridge.getWizardEpoch()) {
          if (bridge.getPending() === 'oauth-stage') bridge.patchState({ hostActionPending: null })
          return { ok: false, code: 'STALE_RESPONSE', message: 'Superseded by a newer wizard change' }
        }
        const msg = bridge.normalizeError(err)
        bridge.patchState({
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'oauth-stage', code: 'NETWORK_ERROR' },
        })
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },

    async inspectLiveWizardServer(overrides?: {
      readonly serverName?: string
      readonly displayName?: string
    }): Promise<HostProbeResult> {
      const pending = bridge.getPending()
      if (pending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${pending}" is already running` }
      }
      const wizard = bridge.getOAuthWizard()
      const draft = bridge.getDraft()
      const serverName = String(overrides?.serverName ?? wizard?.serverName ?? draft.serverName).trim()
      const displayName = String(overrides?.displayName ?? wizard?.displayName ?? draft.displayName ?? serverName).trim()
      const myWizardEpoch = bridge.bumpWizardEpoch()
      bridge.patchState({ hostActionPending: 'inspect-live', hostActionError: null, hostActionMessage: null, hostActionStatus: null })
      try {
        const res = await postConnectorInspectLive({ serverName, displayName })
        if (myWizardEpoch !== bridge.getWizardEpoch()) {
          if (bridge.getPending() === 'inspect-live') bridge.patchState({ hostActionPending: null })
          return res
        }
        const nextWizard: OAuthWizardStageState | null = res.ok && wizard
          ? {
              ...wizard,
              step: 'inspected',
              ...(res.toolLoading ? { toolLoading: res.toolLoading } : {}),
            }
          : wizard
        const hasValidMappingDraft = Boolean(
          res.ok
          && res.mappingDraft
          && typeof res.mappingDraft === 'object'
          && res.mappingDraft.fields
          && typeof res.mappingDraft.fields === 'object'
          && res.mappingDraft.fields.amount
          && typeof res.mappingDraft.fields.amount === 'object',
        )
        bridge.patchState({
          hostActionPending: null,
          liveProbeResult: res.ok ? { ...res, url: wizard?.url ?? draft.url } : res,
          ...(nextWizard ? { oauthWizard: nextWizard } : {}),
          ...(hasValidMappingDraft ? { mapping: res.mappingDraft } : {}),
          hostActionError: res.ok ? null : (res.message ?? 'Live inspection failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'inspect-live' }
            : { kind: 'err', action: 'inspect-live', ...(res.code ? { code: res.code } : {}) },
        })
        return res
      } catch (err) {
        if (myWizardEpoch !== bridge.getWizardEpoch()) {
          if (bridge.getPending() === 'inspect-live') bridge.patchState({ hostActionPending: null })
          return { ok: false, code: 'STALE_RESPONSE', message: 'Superseded by a newer wizard change' }
        }
        const msg = bridge.normalizeError(err)
        const failed: HostProbeResult = { ok: false, code: 'NETWORK_ERROR', message: msg }
        bridge.patchState({
          hostActionPending: null,
          liveProbeResult: failed,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'inspect-live', code: 'NETWORK_ERROR' },
        })
        return failed
      }
    },
  }
}
