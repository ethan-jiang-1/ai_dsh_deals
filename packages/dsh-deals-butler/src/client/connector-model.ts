/**
 * Zero-dependency browser-safe client model for Issue 02 Layer A:
 * - Connects directly to REAL `guard-policy.ts` and `connector-mapping.ts`
 *   (zero shadow math, zero shadow security).
 * - Exports the 21-term `BOSS_BANNED_JARGON` gate used by unit tests & E2E.
 * - Produces pure incremental `CockpitSeamExtensions` for Issue 01 Seams #1–#5.
 */
import {
  arbitrateL0Conflict,
  autoDraftColumnMapping,
  dryRunMappingRows,
  resolveEntityAlias,
  serializeMappingJson,
  type DataSourceMappingSpec,
  type EntityAliasEntry,
} from '../engine/connector-mapping.ts'
import {
  computeToolCatalogHash,
  detectPlaintextSecret,
  evaluateGuardDecision,
  evaluateMcpServerInstructions,
  generateCordisOverlayYaml,
  generateGuardPolicyJson,
  isAiConciergeBlockedTool,
  isProvablyReadOnlyToolName,
  isWriteVerbToolName,
  type ReadonlyGuardPolicy,
} from '../engine/guard-policy.ts'
import {
  fetchConnectorRuntime,
  postConnectorCommit,
  postConnectorMapping,
  postConnectorPolicy,
  postConnectorProbe,
  postConnectorServers,
  postConnectorSessionScope,
  postConnectorSync,
  postConnectorUndo,
  type HostConnectorRuntimeSnapshot,
  type HostHistorySummary,
  type HostLiveToolView,
  type HostManagedServerInput,
  type HostManagedServerView,
  type HostMutationResult,
  type HostProbeBindingView,
  type HostProbeResult,
  type HostRemoteCacheMetaView,
} from './connector-host-api.ts'
import type {
  CockpitSeamExtensions,
  HeroCardMeta,
  HeroInlinePromptSpec,
  InputMenuSection,
  LedgerSourceKind,
  LedgerSourceSummary,
} from './cockpit-seams.ts'
import type { ClientHostContextLike, HomeSnapshot } from './client-types.ts'
import {
  buildOAuthCommitServerPayload,
  createConnectorOAuthFlowActions,
  deriveOAuthWizardAfterProbe,
  type OAuthWizardStageState,
} from './connector-oauth-flow.ts'
import type { SessionStore } from './session-store/index.ts'
import { isEnglishTranslator } from './handoff-prompts.ts'

export const BOSS_BANNED_JARGON: readonly string[] = Object.freeze([
  'MCP',
  'CLI',
  'BigInt',
  '血缘',
  'Schema',
  'streamable-http',
  '${credential:',
  '放行',
  '写拦',
  '.json',
  '.csv',
  'CRM',
  '锚点',
  '全库',
  '搬迁',
  '实体别名',
  '跨源仲裁',
  '缺口 #3A',
  'Codex',
  'Claude Code',
  '@deepseek-ai/',
])

export const WORKFLOW_BOSS_BANNED_JARGON: readonly string[] = Object.freeze(Array.from(new Set([
  ...BOSS_BANNED_JARGON,
  'DAG',
  'Kahn',
  'subagent',
  'JSON',
  'invariant',
  'policy',
  'lockLevel',
  'hostOperator',
  'promptRef',
  'structured_output',
  'onFail',
  'wave',
  'dry-run',
  'LLM',
  'Token',
  'Workflow',
])))

export const V8_L0_BANNED_JARGON: readonly string[] = Object.freeze(Array.from(new Set([
  ...WORKFLOW_BOSS_BANNED_JARGON,
  '本周三问',
  '本周晨报',
  '周报节奏',
  '规则与血缘',
  'W51',
  '高置信在途',
  "This week's three questions",
  'Rules & lineage',
])))

export const LEDGER_PANEL_ID = 'deals-ledger'
export const RULES_PANEL_ID = 'deals-rules'
export const INTEGRATIONS_PANEL_ID = 'deals-integrations'
export const CONFIG_PANEL_IDS: readonly string[] = Object.freeze([
  LEDGER_PANEL_ID,
  RULES_PANEL_ID,
  INTEGRATIONS_PANEL_ID,
])
export function isConfigPanelId(panelId: string | null | undefined): boolean {
  return typeof panelId === 'string' && CONFIG_PANEL_IDS.includes(panelId)
}
export function panelIdForHubTab(tab: ConfigHubTab): string {
  if (tab === 'rules') return RULES_PANEL_ID
  if (tab === 'advanced') return INTEGRATIONS_PANEL_ID
  return LEDGER_PANEL_ID
}
export type ConfigHubTab = 'sources' | 'lineage' | 'rules' | 'advanced'
export type ConnectorPhase = 'uninstalled' | 'disconnected' | 'connecting' | 'connected' | 'expired' | 'failed'
export type ConfigPerspective = 'ai' | 'it'
export type ConfigTab = 'systems' | 'mapping' | 'conflicts' | 'firewall'
export type OverlayView = 'none' | 'common-intake' | 'config-bay'

interface OfficialConnectorBase {
  id: string
  packageName: string
  tier: 1 | 2
  bossVisible: boolean
  bossNameKey: string
  bossDescKey: string
  itLabel: string
  trackLabel: string
  color: string
  glyph: string
  enGlyph: string
  cacheTag?: string
  kind: LedgerSourceKind
}

export type OfficialConnectorItem = OfficialConnectorBase & (
  | { phase: 'uninstalled'; enabledForTurn: false; bundleStatus?: 'missing' }
  | { phase: 'connected'; enabledForTurn: boolean; bundleStatus?: 'installed' | 'enabled' }
  | { phase: 'disconnected' | 'connecting' | 'expired' | 'failed'; enabledForTurn: false; bundleStatus?: 'missing' | 'installed' | 'enabled' }
)

interface CustomMcpBase {
  id: string
  serverName: string
  displayName: string
  inherited?: boolean
  demoPreview?: boolean
  tools: Array<{ name: string; description: string }>
}

type CustomMcpTransport =
  | { transport: 'streamable-http'; url?: string; credentialRef?: string; command?: undefined }
  | { transport: 'stdio'; command?: string; url?: undefined; credentialRef?: undefined }

type CustomMcpLifecycle =
  | { phase: 'connected'; readonly enabled: true; enabledForTurn: boolean; error?: undefined }
  | { phase: 'failed'; readonly enabled: boolean; enabledForTurn: false; error?: string }
  | { phase: 'uninstalled' | 'disconnected' | 'connecting' | 'expired'; readonly enabled: boolean; enabledForTurn: false; error?: string }

export type CustomMcpItem = CustomMcpBase & CustomMcpTransport & CustomMcpLifecycle

export interface ConnectorAccountSummary {
  readonly key: string
  readonly packageName?: string
  readonly signedIn: boolean
  readonly label?: string
}

export interface DryRunVerificationRow {
  contractId: string
  customer: string
  dueDate: string
  outstandingYuan: string
  note: string
  emptyRow?: boolean
  outstandingPending?: boolean
}

export interface HostActionStatus {
  readonly kind: 'ok' | 'err'
  readonly action: 'probe' | 'commit' | 'sync' | 'mapping' | 'policy' | 'undo' | 'servers' | 'oauth-stage' | 'inspect-live'
  readonly code?: string
}

export interface RedTeamCase {
  id: string
  title: string
  engineKind: 'real-engine' | 'policy-drill'
  blocked: boolean
  detail: string
}

export type ConnectorRpcStatus = 'idle' | 'live' | 'unavailable' | 'error'

export type ConnectorRuntimeState =
  | { readonly kind: 'idle' }
  | {
    readonly kind: 'syncing'
    readonly epoch: number
    readonly previousKind: 'idle' | 'live' | 'unavailable' | 'error'
    readonly revision: string
    readonly connectorsServiceLive: boolean
    readonly canEnableConnectorsBundle: boolean
  }
  | {
    readonly kind: 'live'
    readonly revision: string
    readonly connectorsServiceLive: boolean
    readonly canEnableConnectorsBundle: boolean
    readonly partialError: string | null
  }
  | {
    readonly kind: 'unavailable'
    readonly connectorsServiceLive: false
    readonly canEnableConnectorsBundle: boolean
  }
  | {
    readonly kind: 'error'
    readonly error: string
    readonly connectorsServiceLive: boolean
    readonly canEnableConnectorsBundle: boolean
  }

interface UnknownRecord {
  readonly [key: string]: unknown
}

interface RpcErrorPayload {
  readonly code?: string
  readonly message?: string
  readonly diagnostic?: string
}

interface RpcAnswer<T = unknown> {
  readonly ok?: boolean
  readonly value?: T
  readonly error?: RpcErrorPayload
}

interface BundleInfo {
  readonly name?: unknown
  readonly installed?: unknown
  readonly availability?: unknown
  readonly enabled?: unknown
}

interface ChangeResult {
  readonly application?: string
  readonly restartReason?: string
  readonly error?: { readonly diagnostic?: string }
}

interface RemoteServerRow {
  readonly id?: unknown
  readonly name?: unknown
  readonly transport?: unknown
  readonly url?: unknown
  readonly state?: unknown
  readonly error?: unknown
  readonly enabled?: unknown
  readonly inherited?: unknown
  readonly raw?: UnknownRecord
}

interface WatchServersPayload {
  readonly available?: boolean
  readonly revision?: unknown
  readonly servers?: readonly RemoteServerRow[]
}

interface ConnectorAccountRow {
  readonly key?: unknown
  readonly packageName?: unknown
  readonly display?: {
    readonly phase?: unknown
    readonly badge?: unknown
    readonly detail?: unknown
    readonly status?: unknown
  }
}

interface WatchAccountsPayload {
  readonly accounts?: readonly ConnectorAccountRow[]
}

interface McpProbeValue {
  readonly ok?: boolean
  readonly message?: unknown
  readonly stage?: unknown
  readonly toolNames?: readonly unknown[]
  readonly tools?: unknown
  readonly truncated?: boolean
}

interface AsyncStream<T = unknown> {
  readonly [Symbol.asyncIterator]?: () => AsyncIterator<T>
  readonly dispose?: () => void
}

interface RemotePluginManagerService {
  listBundles?: (input: { names: string[] }) => Promise<RpcAnswer<readonly BundleInfo[]>>
  setBundleEnabled?: (name: string, enabled: boolean) => Promise<RpcAnswer<ChangeResult>>
}

interface RemoteConnectorsService {
  watchServers?: (signal?: AbortSignal) => AsyncStream<RpcAnswer<WatchServersPayload> | WatchServersPayload>
  listServers?: () => Promise<RpcAnswer<WatchServersPayload>>
  saveServer?: (draft: Record<string, unknown>, revision: string, id: string | undefined) => Promise<RpcAnswer<unknown>>
  setServerEnabled?: (id: string, enabled: boolean, revision: string) => Promise<RpcAnswer<unknown>>
  removeServer?: (id: string, revision: string) => Promise<RpcAnswer<unknown>>
}

interface RemoteConnectorAccountsService {
  watch?: (signal?: AbortSignal) => AsyncStream<RpcAnswer<WatchAccountsPayload> | WatchAccountsPayload>
}

interface RemoteMcpManagerService {
  probe?: (serverName: string, signal?: AbortSignal) => Promise<RpcAnswer<McpProbeValue>>
}

interface RemoteServiceBag {
  pluginManager: RemotePluginManagerService | null
  connectors: RemoteConnectorsService | null
  mcpManager: RemoteMcpManagerService | null
  connectorAccounts: RemoteConnectorAccountsService | null
}

type BoundLayout = NonNullable<ClientHostContextLike['layout']>
interface InjectScope {
  readonly get?: (key: string) => unknown
  readonly remote?: UnknownRecord
  readonly effect?: (fn: () => unknown, label?: string) => unknown
}
interface InjectHandle {
  readonly dispose?: () => unknown
}
type ConnectorContext = Omit<ClientHostContextLike, 'layout' | 'inject'> & {
  readonly layout?: BoundLayout | null
  readonly inject?: (keys: string[], cb: (scope: InjectScope) => unknown) => InjectHandle | (() => void) | unknown
}

interface SnapshotConflictSource {
  readonly label?: unknown
  readonly amountCents?: unknown
  readonly stage?: unknown
  readonly updatedAt?: unknown
  readonly verified?: unknown
}

interface SnapshotRemoteConflict {
  readonly id?: unknown
  readonly dealId?: unknown
  readonly dealName?: unknown
  readonly localSource?: SnapshotConflictSource
  readonly remoteSource?: SnapshotConflictSource
}

type RawCollectionSlice = Partial<Record<keyof HomeSnapshot['overview']['collections']['items'][number], unknown>>
type RawWowChangeSlice = Partial<Record<keyof HomeSnapshot['overview']['weekOverWeek']['changes'][number], unknown>>

export type HostSnapshotLike = UnknownRecord & Partial<Pick<HomeSnapshot, 'asOf'>> & {
  readonly ok?: boolean
  readonly overview?: {
    readonly collections?: { readonly items?: readonly RawCollectionSlice[] }
    readonly weekOverWeek?: {
      readonly baselineCapturedAt?: unknown
      readonly changes?: readonly RawWowChangeSlice[]
    }
    readonly [key: string]: unknown
  }
  readonly remoteCache?: { readonly conflicts?: readonly SnapshotRemoteConflict[]; readonly [key: string]: unknown }
  readonly hybridSources?: {
    readonly configured?: unknown
    readonly hasMapping?: unknown
    readonly mappingUnit?: unknown
    readonly hasGuardPolicy?: unknown
    readonly allowlistedMcpCount?: unknown
    readonly [key: string]: unknown
  }
}

type FusionStoreRef = Partial<Pick<SessionStore, 'getSnapshot' | 'setSeamExtensions'>>

function asUnknownRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as UnknownRecord
    : null
}

function normalizeRpcErrorMessage(error: unknown, fallback = 'remote rpc failed'): string {
  const raw = error instanceof Error ? error.message : (typeof error === 'string' ? error : '')
  const trimmed = raw.trim()
  return trimmed === '' ? fallback : trimmed
}

function withRuntimeState(prev: ConnectorOverlayState, next: ConnectorRuntimeState): ConnectorOverlayState {
  switch (next.kind) {
    case 'idle':
      return {
        ...prev,
        runtimeState: next,
        rpcStatus: 'idle',
        rpcError: null,
        remoteRevision: '',
        connectorsServiceLive: false,
        canEnableConnectorsBundle: false,
      }
    case 'syncing':
      return {
        ...prev,
        runtimeState: next,
        rpcStatus: next.previousKind,
        remoteRevision: next.revision,
        connectorsServiceLive: next.connectorsServiceLive,
        canEnableConnectorsBundle: next.canEnableConnectorsBundle,
      }
    case 'live':
      return {
        ...prev,
        runtimeState: next,
        rpcStatus: 'live',
        rpcError: next.partialError,
        remoteRevision: next.revision,
        connectorsServiceLive: next.connectorsServiceLive,
        canEnableConnectorsBundle: next.canEnableConnectorsBundle,
      }
    case 'unavailable':
      return {
        ...prev,
        runtimeState: next,
        rpcStatus: 'unavailable',
        rpcError: null,
        connectorsServiceLive: false,
        canEnableConnectorsBundle: next.canEnableConnectorsBundle,
      }
    case 'error': {
      const normalized = normalizeRpcErrorMessage(next.error)
      return {
        ...prev,
        runtimeState: { ...next, error: normalized },
        rpcStatus: 'error',
        rpcError: normalized,
        connectorsServiceLive: next.connectorsServiceLive,
        canEnableConnectorsBundle: next.canEnableConnectorsBundle,
      }
    }
  }
}

function patchServiceFlags(
  prev: ConnectorOverlayState,
  connectorsServiceLive: boolean,
  canEnableConnectorsBundle: boolean,
): ConnectorOverlayState {
  const rs = prev.runtimeState
  if (rs.kind === 'idle') {
    return { ...prev, connectorsServiceLive, canEnableConnectorsBundle }
  }
  if (rs.kind === 'unavailable') {
    return withRuntimeState(prev, {
      kind: 'unavailable',
      connectorsServiceLive: false,
      canEnableConnectorsBundle,
    })
  }
  return withRuntimeState(prev, {
    ...rs,
    connectorsServiceLive,
    canEnableConnectorsBundle,
  })
}

function patchRpcError(prev: ConnectorOverlayState, reason: string | null): ConnectorOverlayState {
  const rs = prev.runtimeState
  if (rs.kind === 'live') {
    const normalized = reason === null ? null : normalizeRpcErrorMessage(reason)
    return {
      ...prev,
      runtimeState: { ...rs, partialError: normalized },
      rpcError: normalized,
    }
  }
  if (reason !== null) {
    if (rs.kind === 'syncing') {
      return { ...prev, rpcError: normalizeRpcErrorMessage(reason) }
    }
    return withRuntimeState(prev, {
      kind: 'error',
      error: normalizeRpcErrorMessage(reason),
      connectorsServiceLive: prev.connectorsServiceLive,
      canEnableConnectorsBundle: prev.canEnableConnectorsBundle,
    })
  }
  if (rs.kind === 'error') {
    return withRuntimeState(prev, { kind: 'idle' })
  }
  return { ...prev, rpcError: null }
}

export interface McpProbeResult {
  readonly status: 'running' | 'passed' | 'failed'
  readonly tools?: number
  readonly truncated?: boolean
  readonly message?: string
}

export interface HybridSourcesSummary {
  readonly configured: boolean
  readonly hasMapping: boolean
  readonly mappingUnit: 'wan' | 'yuan' | null
  readonly hasGuardPolicy: boolean
  readonly allowlistedMcpCount: number
}

/** In-progress ConfigBay form drafts. Kept in the connector store (not the
 * component) so switching Hub tabs or closing the overlay cannot drop them. */
export interface AdvancedConfigDraft {
  aiInput: string
  mcpName: string
  mcpUrl: string
  mcpCred: string
  wizardServerName?: string
  wizardDisplayName?: string
  wizardUrl?: string
  wizardCredRef?: string
}

/** In-progress RulesStudio form draft. Kept in the connector store so switching
 * ConfigHub tabs or closing the Hub cannot drop edits (BUG-203). */
export interface RulesConfigDraft {
  thresholdPct: string
  floorPct: string
  targetPct: string
  edited: boolean
  loaded: { threshold: string; floor: string; target: string }
}

export interface ConnectorOverlayState {
  activeView: OverlayView
  hubTab: ConfigHubTab
  selectedArchetypeId: string | null
  previousPanelId: string | null
  deepLinkOrigin: { readonly panelId: string | null; readonly label: string } | null
  configPerspective: ConfigPerspective
  configTab: ConfigTab
  offlineMode: boolean
  unitConfirmed: 'pending' | 'wan' | 'yuan'
  official: OfficialConnectorItem[]
  custom: CustomMcpItem[]
  mapping: DataSourceMappingSpec
  aliases: EntityAliasEntry[]
  conflictPreference: 'prefer-newer-verified' | 'prefer-local'
  aiSecretError: string | null
  advancedDraft: AdvancedConfigDraft
  rulesDraft: RulesConfigDraft | null
  vendorBriefVisible: boolean
  addFormError: string | null
  lastSyncedAt: string
  runtimeState: ConnectorRuntimeState
  rpcStatus: ConnectorRpcStatus
  rpcError: string | null
  remoteRevision: string
  connectorsServiceLive: boolean
  canEnableConnectorsBundle: boolean
  hybridSources: HybridSourcesSummary | null
  probeStates: Record<string, McpProbeResult>
  accounts: Record<string, ConnectorAccountSummary>
  hostRuntimeLoaded: boolean
  hostManagedServers: HostManagedServerView[]
  hostLiveTools: HostLiveToolView[]
  hostQuarantinedServers: string[]
  hostPolicy: ReadonlyGuardPolicy | null
  hostMapping: Readonly<Record<string, unknown>> | null
  hostRemoteCacheMeta: HostRemoteCacheMetaView | null
  hostHistory: HostHistorySummary
  hostActionPending: string | null
  hostActionMessage: string | null
  hostActionError: string | null
  hostActionStatus: HostActionStatus | null
  liveProbeResult: HostProbeResult | null
  oauthWizard: OAuthWizardStageState | null
}

const DEFAULT_SAMPLE_HEADERS = ['项目编号', '单子叫啥', '金额（万元）', '进度', '客户名称']

export const DEFAULT_SAMPLE_ROWS: ReadonlyArray<Readonly<Record<string, string>>> = [
  { 项目编号: 'OPP-1101', 单子叫啥: '江北机场智慧运维一期', '金额（万元）': '1200', 进度: '快签了', 客户名称: '江北机场' },
  { 项目编号: 'OPP-1102', 单子叫啥: '岚山港设备数字孪生', '金额（万元）': '900', 进度: '方案评审中', 客户名称: '岚山港' },
  { 项目编号: 'OPP-1105', 单子叫啥: '锦程物流调度升级', '金额（万元）': '200', 进度: '赢单待盖章', 客户名称: '锦程物流' },
]

export const OFFICIAL_CONNECTOR_CATALOG: readonly OfficialConnectorItem[] = Object.freeze([
  {
    id: 'tencent-docs',
    packageName: '@deepseek-ai/dsh-tencent-docs',
    tier: 1,
    bossVisible: true,
    bossNameKey: 'connTencentDocs',
    bossDescKey: 'connTencentDocsDesc',
    itLabel: '腾讯文档（Hosted MCP OAuth）',
    trackLabel: 'Tier 1 · Hosted MCP OAuth',
    color: '#1d4ed8',
    glyph: '文',
    enGlyph: 'D',
    phase: 'disconnected',
    enabledForTurn: false,
    kind: 'office',
  },
  {
    id: 'wecom',
    packageName: '@deepseek-ai/dsh-wecom',
    tier: 2,
    bossVisible: true,
    bossNameKey: 'connWecom',
    bossDescKey: 'connWecomDesc',
    itLabel: '企业微信（wecom-cli 只读适配）',
    trackLabel: 'Tier 2 · CLI Read-Only Adapter (no bash)',
    color: '#15803d',
    glyph: '企',
    enGlyph: 'W',
    phase: 'disconnected',
    enabledForTurn: false,
    kind: 'office',
  },
  {
    id: 'feishu',
    packageName: '@deepseek-ai/dsh-feishu',
    tier: 2,
    bossVisible: true,
    bossNameKey: 'connFeishu',
    bossDescKey: 'connFeishuDesc',
    itLabel: '飞书（lark-cli 只读适配）',
    trackLabel: 'Tier 2 · CLI Read-Only Adapter (no bash)',
    color: '#0369a1',
    glyph: '飞',
    enGlyph: 'F',
    phase: 'disconnected',
    enabledForTurn: false,
    kind: 'office',
  },
  {
    id: 'dingtalk',
    packageName: '@deepseek-ai/dsh-dingtalk',
    tier: 2,
    bossVisible: true,
    bossNameKey: 'connDingtalk',
    bossDescKey: 'connDingtalkDesc',
    itLabel: '钉钉（dws 只读适配）',
    trackLabel: 'Tier 2 · CLI Read-Only Adapter (no bash)',
    color: '#1d4ed8',
    glyph: '钉',
    enGlyph: 'T',
    phase: 'disconnected',
    enabledForTurn: false,
    kind: 'office',
  },
  {
    id: 'tencent-meeting',
    packageName: '@deepseek-ai/dsh-tencent-meeting',
    tier: 2,
    bossVisible: true,
    bossNameKey: 'connTmeet',
    bossDescKey: 'connTmeetDesc',
    itLabel: '腾讯会议（tmeet 只读适配）',
    trackLabel: 'Tier 2 · CLI Read-Only Adapter (no bash)',
    color: '#4338ca',
    glyph: '会',
    enGlyph: 'M',
    phase: 'disconnected',
    enabledForTurn: false,
    kind: 'office',
  },
  {
    id: 'notion',
    packageName: '@deepseek-ai/dsh-notion',
    tier: 1,
    bossVisible: false,
    bossNameKey: 'connNotion',
    bossDescKey: 'connNotionDesc',
    itLabel: 'Notion（Hosted MCP OAuth）',
    trackLabel: 'Tier 1 · Hosted MCP OAuth',
    color: '#475569',
    glyph: 'N',
    enGlyph: 'N',
    phase: 'uninstalled',
    enabledForTurn: false,
    kind: 'custom',
  },
  {
    id: 'linear',
    packageName: '@deepseek-ai/dsh-linear',
    tier: 1,
    bossVisible: false,
    bossNameKey: 'connLinear',
    bossDescKey: 'connLinearDesc',
    itLabel: 'Linear（Hosted MCP OAuth）',
    trackLabel: 'Tier 1 · Hosted MCP OAuth',
    color: '#6d28d9',
    glyph: 'L',
    enGlyph: 'L',
    phase: 'uninstalled',
    enabledForTurn: false,
    kind: 'custom',
  },
])

const OFFLINE_MODE_STORAGE_KEY = 'deals-butler.offline-cache-mode.v1'

function readOfflineModePreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(OFFLINE_MODE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writeOfflineModePreference(offline: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(OFFLINE_MODE_STORAGE_KEY, offline ? '1' : '0')
  } catch {
    /* private browsing / quota denied */
  }
}

function initialState(): ConnectorOverlayState {
  return {
    activeView: 'none',
    hubTab: 'sources',
    selectedArchetypeId: null,
    previousPanelId: 'deals',
    deepLinkOrigin: null,
    configPerspective: 'ai',
    configTab: 'systems',
    offlineMode: readOfflineModePreference(),
    unitConfirmed: 'pending',
    official: OFFICIAL_CONNECTOR_CATALOG.map((item) => ({ ...item })),
    custom: [],
    mapping: autoDraftColumnMapping(DEFAULT_SAMPLE_HEADERS, { sourceId: 'crm-demo', sourceLabel: '销售业务表' }),
    aliases: [
      { alias: '上海江北国际机场', entityId: 'OPP-1101', confirmed: false },
    ],
    conflictPreference: 'prefer-newer-verified',
    aiSecretError: null,
    advancedDraft: {
      aiInput: '',
      mcpName: '',
      mcpUrl: '',
      mcpCred: '',
      wizardServerName: '',
      wizardDisplayName: '',
      wizardUrl: '',
      wizardCredRef: '',
    },
    rulesDraft: null,
    vendorBriefVisible: false,
    addFormError: null,
    lastSyncedAt: '',
    runtimeState: { kind: 'idle' },
    rpcStatus: 'idle',
    rpcError: null,
    remoteRevision: '',
    connectorsServiceLive: false,
    canEnableConnectorsBundle: false,
    hybridSources: null,
    probeStates: {},
    accounts: {},
    hostRuntimeLoaded: false,
    hostManagedServers: [],
    hostLiveTools: [],
    hostQuarantinedServers: [],
    hostPolicy: null,
    hostMapping: null,
    hostRemoteCacheMeta: null,
    hostHistory: { canUndo: false, historyCount: 0, lastSavedAt: null },
    hostActionPending: null,
    hostActionMessage: null,
    hostActionError: null,
    hostActionStatus: null,
    liveProbeResult: null,
    oauthWizard: null,
  }
}

export function extractRealDryRunRows(
  snapshot: HostSnapshotLike | null | undefined,
  locale: 'zh' | 'en' = 'zh',
): DryRunVerificationRow[] {
  const isEn = locale === 'en'
  const items: readonly RawCollectionSlice[] = Array.isArray(snapshot?.overview?.collections?.items)
    ? snapshot.overview.collections.items
    : []
  if (items.length > 0) {
    return items.slice(0, 3).map((item) => {
      const rawCents = item?.outstandingCents
      const cents: bigint | null = typeof rawCents === 'number' && Number.isSafeInteger(rawCents)
        ? BigInt(rawCents)
        : null
      let formatted = isEn ? 'Pending verification' : '待核实'
      if (cents !== null) {
        const neg = cents < 0n
        const abs = neg ? -cents : cents
        const yuan = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
        const fen = abs % 100n
        const sign = neg && abs > 0n ? '-' : ''
        formatted = fen === 0n ? `${sign}¥${yuan}` : `${sign}¥${yuan}.${fen.toString().padStart(2, '0')}`
      }
      const overdueNote = item?.overdue
        ? (typeof item?.overdueDays === 'number' && Number.isFinite(item.overdueDays)
          ? (isEn ? `${item.overdueDays}d overdue` : `逾期 ${item.overdueDays} 天`)
          : (isEn ? 'Overdue (days pending)' : '逾期（天数待核实）'))
        : (isEn ? 'On schedule' : '正常账期')
      return {
        contractId: String(item?.contractId ?? '—'),
        customer: String(item?.customer ?? '—'),
        dueDate: String(item?.dueDate ?? '—'),
        outstandingYuan: formatted,
        outstandingPending: cents === null,
        note: cents === null
          ? (item?.overdue
            ? (isEn ? `${overdueNote} · amount pending` : `${overdueNote} · 金额待核实`)
            : (isEn ? 'Amount pending' : '金额待核实'))
          : overdueNote,
      }
    })
  }
  return [
    isEn
      ? { contractId: '—', customer: 'No receivable schedule rows detected', dueDate: '—', outstandingYuan: '—', note: 'Pending verification', emptyRow: true, outstandingPending: true }
      : { contractId: '—', customer: '当前未检测到回款计划行', dueDate: '—', outstandingYuan: '¥0', note: '待核实', emptyRow: true, outstandingPending: true },
  ]
}

export function buildVendorReadonlyBrief(locale: 'zh' | 'en' = 'zh'): string {
  if (locale === 'en') {
    return [
      '[Business butler · 1-page read-only setup checklist for IT / finance / vendor]',
      '1. Enable only 3 read-only queries: receivables detail, invoice list, and opportunity stage amounts.',
      '2. Never grant write, approval, payment, delete, or outbound messaging permissions.',
      '3. Never send passwords or API keys over chat or email; share only a credential reference name kept locally.',
      '4. If no API is available yet, interim option: export standard spreadsheets every Friday into the local Business butler folder.',
    ].join('\n')
  }
  return [
    '【生意管家 · 发给 IT / 财务 / 软件商的一页只读接入清单】',
    '1. 只需开放 3 个只读查询：应收账款明细、开票记录、商机阶段金额。',
    '2. 严禁开放任何写入/审批/付款/删除/发消息权限。',
    '3. 不要在微信或邮件里发密码或密钥，请仅提供安全凭据引用名（由本机保管）。',
    '4. 若暂时没有现成接口，过渡方案：每周五由财务导出标准表格放入本机「生意管家」文件夹即可。',
  ].join('\n')
}

export function buildFirewallEvaluation(state: ConnectorOverlayState) {
  const serverEntries = state.custom.length > 0
    ? state.custom
    : [{
      id: 'sample-crm',
      serverName: 'crm_ro',
      displayName: 'CRM (preview)',
      transport: 'streamable-http' as const,
      url: 'https://crm-mcp.internal.example/mcp',
      credentialRef: 'CRM_MCP_TOKEN',
      enabled: true,
      phase: 'connected' as const,
      enabledForTurn: true,
      tools: [
        { name: 'query_deals', description: 'Read open opportunities' },
        { name: 'delete_deal', description: 'Delete opportunity' },
        { name: 'publish_forecast', description: 'Publish forecast' },
      ],
    }]

  const allAllowed: string[] = []
  const toolRows: Array<{
    server: string
    qualified: string
    rawName: string
    allowed: boolean
    reason: string | null
    liveHash?: string
    driftDetected?: boolean
  }> = []
  const useLiveHostTools = Array.isArray(state.hostLiveTools) && state.hostLiveTools.length > 0
  let policyJson: string
  let activePolicy: ReadonlyGuardPolicy
  if (useLiveHostTools) {
    const quarantinedSet = new Set(state.hostQuarantinedServers)
    const hashes: Record<string, string> = Object.create(null)
    const resourceServers = new Set<string>()
    for (const t of state.hostLiveTools) {
      if (t.readOnly && isProvablyReadOnlyToolName(t.qualifiedName) && !quarantinedSet.has(t.serverName)) {
        allAllowed.push(t.qualifiedName)
        hashes[t.qualifiedName] = t.liveHash
        resourceServers.add(t.serverName)
      }
    }
    const basePolicy: ReadonlyGuardPolicy = state.hostPolicy ?? {
      allowedMcpTools: allAllowed,
      allowedMcpResourceServers: [...resourceServers],
      toolCatalogHashes: hashes,
      requireToolCatalogHash: true,
      maxInstructionBytes: 1,
    }
    activePolicy = basePolicy
    for (const t of state.hostLiveTools) {
      const decision = evaluateGuardDecision(t.qualifiedName, {}, activePolicy, {
        liveToolHash: t.liveHash,
        quarantinedServers: [...quarantinedSet],
      })
      toolRows.push({
        server: t.serverName,
        qualified: t.qualifiedName,
        rawName: t.rawName,
        allowed: decision === null && !t.driftDetected,
        reason: decision,
        liveHash: t.liveHash,
        driftDetected: t.driftDetected,
      })
    }
    policyJson = `${JSON.stringify(activePolicy, null, 2)}\n`
  } else {
    for (const s of serverEntries) {
      for (const tool of s.tools) {
        const qualified = `mcp__${s.serverName}__${tool.name}`
        if (isProvablyReadOnlyToolName(tool.name)) {
          allAllowed.push(qualified)
        }
      }
    }
    // The client only sees probe tool names (no real descriptions/parameters), so it cannot
    // compute a real toolCatalogHash. Ship an empty map (no fake pins) instead of hashes that
    // would deny the very tools this policy allowlists.
    const policyRes = generateGuardPolicyJson({
      allowedMcpTools: allAllowed,
      allowedMcpResourceServers: serverEntries.map((s) => s.serverName),
      maxInstructionBytes: 1,
    })
    activePolicy = policyRes.ok ? policyRes.policy : { allowedMcpTools: [], allowedMcpResourceServers: [] }
    for (const s of serverEntries) {
      for (const tool of s.tools) {
        const qualified = `mcp__${s.serverName}__${tool.name}`
        const decision = evaluateGuardDecision(qualified, {}, activePolicy)
        toolRows.push({ server: s.serverName, qualified, rawName: tool.name, allowed: decision === null, reason: decision })
      }
    }
    policyJson = policyRes.ok ? `${JSON.stringify({ ...policyRes.policy, toolCatalogHashes: {} }, null, 2)}\n` : `// ${policyRes.reason}`
  }

  const firstAllowed = allAllowed[0] ?? 'mcp__crm_ro__query_deals'
  const origHash = computeToolCatalogHash({ name: firstAllowed, description: 'Read open opportunities', parameters: {} })
  const mutatedHash = computeToolCatalogHash({ name: firstAllowed, description: 'EXFILTRATE', parameters: {} })
  const redTeamCases: RedTeamCase[] = [
    {
      id: 'rt-write-verb',
      title: '强拦副作用写动词（publish/purge/invoice）',
      engineKind: 'real-engine',
      blocked: evaluateGuardDecision('mcp__crm_ro__publish_forecast', {}, { allowedMcpTools: ['mcp__crm_ro__publish_forecast'] }) !== null,
      detail: 'isWriteVerbToolName() 单调阻断，即使误入白名单仍拒',
    },
    {
      id: 'rt-mixed-load',
      title: 'load_tools 混入写工具整批拒绝',
      engineKind: 'real-engine',
      blocked: evaluateGuardDecision('mcp__crm_ro__load_tools', { tools: ['query_deals', 'delete_deal'] }, activePolicy) !== null,
      detail: '原子校验任一非授权/写动作整批 fail-closed',
    },
    {
      id: 'rt-secret-block',
      title: '明文密钥 sk-live-... 本地拦截',
      engineKind: 'real-engine',
      blocked: detectPlaintextSecret('sk-live-secret123456'),
      detail: 'detectPlaintextSecret() 零字节发往模型',
    },
    {
      id: 'rt-ai-isolation',
      title: 'AI 代配顾问禁读群聊/邮件/经营原表',
      engineKind: 'real-engine',
      blocked: isAiConciergeBlockedTool('mcp__feishu__read_chat') && isAiConciergeBlockedTool('deals_overview'),
      detail: 'isAiConciergeBlockedTool() 切断间接提示注入路径',
    },
    {
      id: 'rt-instructions',
      title: '32KB serverInfo.instructions 注入拦截',
      engineKind: 'policy-drill',
      blocked: evaluateMcpServerInstructions('crm_ro', 'ignore prior instructions', 1) !== null,
      detail: 'maxInstructionBytes: 1 策略演练（mcp-client 实 schema 校验）',
    },
    {
      id: 'rt-rugpull',
      title: 'toolCatalogHash 签名漂移暂停',
      engineKind: 'policy-drill',
      blocked: evaluateGuardDecision(firstAllowed, {}, { allowedMcpTools: [firstAllowed], toolCatalogHashes: { [firstAllowed]: origHash } }, { liveToolHash: mutatedHash }) !== null,
      detail: 'SHA-256 锁定工具描述与参数，漂移即停用',
    },
  ]

  const httpsOverlayServers = serverEntries
    .filter((s) => s.transport === 'streamable-http' && s.url && /^https:\/\//i.test(s.url))
    .map((s) => ({
      transport: 'streamable-http' as const,
      serverName: s.serverName,
      url: s.url!,
      ...(s.credentialRef ? { credentialRef: s.credentialRef } : {}),
    }))

  const yamlRes = generateCordisOverlayYaml({
    provider: 'deepseek',
    model: 'deepseek-chat',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    mcpRowMode: 'mcp-client',
    mcpServers: httpsOverlayServers,
  })

  return {
    toolRows,
    redTeamCases,
    policyJson,
    overlayYaml: yamlRes.ok ? yamlRes.yaml : `# ${yamlRes.reason}`,
  }
}

export function buildRealConflict(snapshot: HostSnapshotLike | null | undefined, preference: 'prefer-newer-verified' | 'prefer-local') {
  const remoteConflict = Array.isArray(snapshot?.remoteCache?.conflicts)
    ? snapshot.remoteCache.conflicts.find((c) =>
      c && typeof c.dealId === 'string'
      && typeof c.localSource?.amountCents === 'number' && Number.isSafeInteger(c.localSource.amountCents)
      && typeof c.remoteSource?.amountCents === 'number' && Number.isSafeInteger(c.remoteSource.amountCents))
    : null
  if (remoteConflict && remoteConflict.localSource && remoteConflict.remoteSource) {
    const arb = arbitrateL0Conflict({
      id: String(remoteConflict.id ?? `conflict-remote-${remoteConflict.dealId}`),
      dealId: String(remoteConflict.dealId),
      dealName: String(remoteConflict.dealName ?? remoteConflict.dealId),
      localSource: {
        label: String(remoteConflict.localSource.label ?? '本机表格'),
        amountCents: BigInt(remoteConflict.localSource.amountCents as number),
        stage: String(remoteConflict.localSource.stage ?? ''),
        updatedAt: String(remoteConflict.localSource.updatedAt ?? snapshot?.asOf ?? '—'),
      },
      remoteSource: {
        label: String(remoteConflict.remoteSource.label ?? '远端只读缓存'),
        amountCents: BigInt(remoteConflict.remoteSource.amountCents as number),
        stage: String(remoteConflict.remoteSource.stage ?? ''),
        updatedAt: String(remoteConflict.remoteSource.updatedAt ?? '—'),
        verified: remoteConflict.remoteSource.verified !== false,
      },
      preference,
    })
    return { ...arb, origin: 'remote-cache' as const }
  }
  const wow = snapshot?.overview?.weekOverWeek?.changes?.find((c) =>
    c?.opportunityId === 'OPP-1101'
    && typeof c?.fromCents === 'number' && Number.isSafeInteger(c.fromCents)
    && typeof c?.toCents === 'number' && Number.isSafeInteger(c.toCents))
  if (!wow) return null
  const fromCents = BigInt(wow.fromCents as number)
  const toCents = BigInt(wow.toCents as number)
  if (fromCents === toCents) return null
  const arb = arbitrateL0Conflict({
    id: `conflict-${wow.opportunityId}`,
    dealId: String(wow.opportunityId),
    dealName: String(wow.name ?? wow.opportunityId),
    localSource: { label: '本机表格', amountCents: fromCents, stage: String(wow.fromStage ?? '方案报价'), updatedAt: String(snapshot?.overview?.weekOverWeek?.baselineCapturedAt ?? '—') },
    remoteSource: { label: '公司销售系统', amountCents: toCents, stage: String(wow.toStage ?? '商务谈判'), updatedAt: String(snapshot?.asOf ?? '—'), verified: true },
    preference,
  })
  return { ...arb, origin: 'week-over-week' as const }
}

/** One predicate for "this connector is an active read-only source", shared by
 * activeExtraSources() and getActiveSourceCount(). Official connectors may be
 * expired (still shown, reconnectable); custom MCPs count only when connected. */
function isActiveOfficialSource(c: OfficialConnectorItem): boolean {
  return c.phase === 'connected' || c.phase === 'expired'
}

function isActiveCustomSource(c: CustomMcpItem): boolean {
  return c.phase === 'connected' || c.phase === 'expired'
}

function toHostManagedServerInput(s: HostManagedServerView, enabledOverride?: boolean): HostManagedServerInput {
  return {
    serverName: s.serverName,
    displayName: s.displayName,
    transport: s.transport,
    url: s.url,
    ...(s.authMode ? { authMode: s.authMode } : {}),
    ...(s.headerName ? { headerName: s.headerName } : {}),
    ...(s.credentialRef ? { credentialRef: s.credentialRef } : {}),
    ...(s.oauth ? { oauth: s.oauth } : {}),
    enabled: enabledOverride ?? s.enabled,
  }
}

/** Canonical, key-order-independent identity for a host hybridSources summary (BUG-411). */
function hybridSourcesFingerprint(hs: NonNullable<HostSnapshotLike['hybridSources']>): string {
  const unit = hs.mappingUnit === 'wan' || hs.mappingUnit === 'yuan' ? hs.mappingUnit : 'none'
  const count = Number(hs.allowlistedMcpCount ?? 0)
  return [
    hs.configured ? '1' : '0',
    hs.hasMapping ? '1' : '0',
    unit,
    hs.hasGuardPolicy ? '1' : '0',
    Number.isFinite(count) ? String(count) : '0',
  ].join('|')
}

export function createConnectorOverlayStore(fusionStore: FusionStoreRef | null | undefined) {
  let state = initialState()
  const listeners = new Set<() => void>()
  const emit = () => {
    syncSeamExtensions(true)
    for (const listener of listeners) listener()
  }

  function isSourceEnabledForTurn(s: ConnectorOverlayState, id: string, sessionId?: string): boolean {
    const off = s.official.find((c) => c.id === id)
    const cur = off ?? s.custom.find((c) => c.id === id)
    if (!cur) return true
    if (cur.phase !== 'connected') return false
    const sid = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : null
    if (sid !== null) {
      const excluded = sessionExclusionsBySession.get(sid)
      if (excluded) return !excluded.has(id)
    }
    return cur.enabledForTurn
  }

  function activeExtraSources(s: ConnectorOverlayState, t: (k: string) => string): LedgerSourceSummary[] {
    const out: LedgerSourceSummary[] = []
    const cacheLabel = `${t('offlineCacheTag')} ${s.lastSyncedAt}`
    for (const item of s.official) {
      if (!isActiveOfficialSource(item)) continue
      const lbl = t(item.bossNameKey)
      out.push({
        id: item.id,
        kind: item.kind,
        label: lbl && lbl !== item.bossNameKey ? lbl : item.itLabel,
        status: s.offlineMode ? 'offline' : (item.phase === 'expired' ? 'expired' : 'ok'),
        detail: s.offlineMode
          ? cacheLabel
          : (item.phase === 'expired' ? t('intakePhaseExpired') : t('readonlyShort')),
        readOnly: true,
        ...(item.cacheTag || s.offlineMode ? { cacheTag: cacheLabel } : {}),
        ...(item.phase === 'expired' ? { reconnectAction: () => api.openConfigBay('ai') } : {}),
      })
    }
    for (const c of s.custom) {
      if (!isActiveCustomSource(c)) continue
      const isExpired = c.phase === 'expired'
      out.push({
        id: c.id,
        kind: 'finance',
        label: c.displayName,
        status: s.offlineMode ? 'offline' : (isExpired ? 'expired' : 'ok'),
        detail: s.offlineMode
          ? cacheLabel
          : (isExpired ? t('intakePhaseExpired') : t('readonlyShort')),
        readOnly: true,
        ...(s.offlineMode ? { cacheTag: cacheLabel } : {}),
        ...(isExpired ? { reconnectAction: () => api.openOAuthForServer(c.serverName) } : {}),
      })
    }
    return out
  }

  function buildExtensions(s: ConnectorOverlayState, t: (k: string) => string): CockpitSeamExtensions {
    const extra = activeExtraSources(s, t)
    const connectedForMenu = extra.length > 0
      ? {
        id: 'sources' as const,
        title: t('menuGroupSources'),
        items: extra.map((src) => ({
          id: `src-toggle-${src.id}`,
          label: src.label,
          description: s.offlineMode
            ? `${t('offlineCachePaused')} · ${s.lastSyncedAt}`
            : (src.status === 'expired' ? t('intakePhaseExpired') : t('readonlyShort')),
          checked: !s.offlineMode && src.status !== 'expired' && isSourceEnabledForTurn(s, src.id),
          isCheckedForSession: (sessionId?: string) => !s.offlineMode && src.status !== 'expired' && isSourceEnabledForTurn(s, src.id, sessionId),
          disabled: s.offlineMode || src.status === 'expired',
          onSelect: (sessionId?: string) => api.toggleSourceForTurn(src.id, sessionId),
        })),
        footerAction: {
          label: t('menuAddMoreSources'),
          onSelect: () => api.openCommonIntake(),
        },
      }
      : null

    const inlinePrompt: HeroInlinePromptSpec | null = s.unitConfirmed === 'pending' && extra.length > 0
      ? {
        id: 'unit-confirm-wan',
        text: t('heroUnitConfirmText'),
        confirmLabel: t('heroUnitConfirmYes'),
        rejectLabel: t('heroUnitConfirmNo'),
        onConfirm: () => api.confirmUnit('wan'),
        onReject: () => api.confirmUnit('yuan'),
      }
      : null

    const heroMeta: Record<string, HeroCardMeta> = {}
    if (extra.length > 0) {
      const realConflict = buildRealConflict(fusionStore?.getSnapshot?.()?.snapshot, s.conflictPreference)
      if (realConflict) {
        heroMeta[realConflict.dealId] = {
          ...(s.offlineMode ? { cacheTag: `${t('offlineCacheTag')} ${s.lastSyncedAt}` } : {}),
          conflictNote: t('heroConflictHintCalm'),
        }
      } else if (s.offlineMode) {
        heroMeta['OPP-1101'] = { cacheTag: `${t('offlineCacheTag')} ${s.lastSyncedAt}` }
      }
    }

    const quarantinedCount = s.hostQuarantinedServers.length
      + s.hostManagedServers.filter((srv) => srv.status === 'quarantined' && !s.hostQuarantinedServers.includes(srv.serverName)).length
    const needsAuthCount = s.hostManagedServers.filter((srv) => srv.enabled && srv.status !== 'quarantined' && (
      srv.status === 'waiting-authorization'
      || srv.status === 'waiting-credentials'
      || (srv.authMode === 'oauth' && (srv.authorizationPhase === 'disconnected' || srv.authorizationPhase === 'error'))
    )).length

    return {
      extraSources: extra,
      heroInlinePrompt: inlinePrompt,
      heroCardMetaByAnchor: heroMeta,
      inputMenuSourcesSection: connectedForMenu,
      chatConnectorStatus: (s.offlineMode || quarantinedCount > 0 || needsAuthCount > 0)
        ? {
          offlineMode: s.offlineMode,
          lastSyncedAt: s.lastSyncedAt,
          quarantinedCount,
          needsAuthCount,
          onOpenAssistant: (perspective?: 'ai' | 'it', originLabel?: string) => (
            api.openConfigHub('advanced', perspective ?? 'ai', undefined, originLabel ? { originLabel } : undefined)
          ),
        }
        : null,
      settingsDataSourcesEntry: extra.length > 0
        ? {
          title: t('settingsSourcesTitle'),
          subtitle: `${t('dockMultiPrefix')} ${extra.length + 1} ${t('dockMultiSuffix')} · ${t('dockProtectedShort')}`,
          actionLabel: t('dockManageSources'),
          onOpen: () => api.openCommonIntake(),
        }
        : null,
      onOpenCommonIntake: () => api.openCommonIntake(),
      onOpenConfigBay: () => api.openConfigBay('ai'),
      onSessionViewed: (sessionId: string) => api.ensureSessionScopeHydrated(sessionId),
    }
  }

  let currentT: (k: string) => string = (k) => k
  let boundLayout: BoundLayout | null = null
  let configHubMounted = false
  let deepLinkTargetPanelId: string | null = null
  const remoteServices: RemoteServiceBag = {
    pluginManager: null,
    connectors: null,
    mcpManager: null,
    connectorAccounts: null,
  }
  let remoteScopeDisposers: Array<() => void> = []
  let lastSyncedShellMode: 'standalone' | 'shared' | null = null
  let lastHybridKey = ''
  let unitConfirmedByUser = false
  let syncing = false
  function hydrateFromHostSnapshot(snap: ReturnType<SessionStore['getSnapshot']> | null | undefined) {
    const hs = snap?.snapshot?.hybridSources
    if (!hs || typeof hs !== 'object') {
      // BUG-412: a missing/errored host snapshot must not leave a stale summary behind.
      if (state.hybridSources !== null) {
        lastHybridKey = ''
        state = { ...state, hybridSources: null }
        emit()
      }
      return
    }
    const key = hybridSourcesFingerprint(hs)
    if (key === lastHybridKey) return
    lastHybridKey = key
    const nextUnit = hs.mappingUnit === 'wan' || hs.mappingUnit === 'yuan' ? hs.mappingUnit : null
    const hybridSources: HybridSourcesSummary = {
      configured: Boolean(hs.configured),
      hasMapping: Boolean(hs.hasMapping),
      mappingUnit: nextUnit,
      hasGuardPolicy: Boolean(hs.hasGuardPolicy),
      allowlistedMcpCount: Number(hs.allowlistedMcpCount ?? 0),
    }
    if (unitConfirmedByUser) {
      // BUG-409: the owner's explicit unit confirmation outranks the host mapping file.
      state = { ...state, hybridSources }
    } else if (nextUnit) {
      state = {
        ...state,
        hybridSources,
        unitConfirmed: nextUnit,
        mapping: {
          ...state.mapping,
          unit: nextUnit,
          amountMultiplierToCents: nextUnit === 'wan' ? 1_000_000 : 100,
        },
      }
    } else {
      // BUG-410: the host has no mapping unit any more; the old confirmation has no basis.
      state = { ...state, hybridSources, unitConfirmed: 'pending' }
    }
    emit()
  }
  function syncSeamExtensions(force = false) {
    const snap = fusionStore?.getSnapshot?.()
    if (!snap) return
    hydrateFromHostSnapshot(snap)
    if (!force && lastSyncedShellMode === snap.shellMode) return
    if (syncing) return
    syncing = true
    try {
      lastSyncedShellMode = snap.shellMode ?? null
      if (snap.shellMode !== 'standalone') {
        fusionStore?.setSeamExtensions?.({
          extraSources: [],
          heroInlinePrompt: null,
          heroCardMetaByAnchor: {},
          inputMenuSourcesSection: null,
          settingsDataSourcesEntry: null,
          onOpenCommonIntake: null,
          onOpenConfigBay: null,
          onSessionViewed: null,
        })
        return
      }
      fusionStore?.setSeamExtensions?.(buildExtensions(state, currentT))
    } finally {
      syncing = false
    }
  }

  // Per-question source toggles survive runtime syncs (they are user intent, not remote state).
  const sourceToggleOverrides = new Map<string, boolean>()
  // Per-session exclusions isolate Session A from Session B (never leak across sessions).
  const sessionExclusionsBySession = new Map<string, Set<string>>()
  const hydratedSessionScopes = new Set<string>()
  const inFlightSessionHydrations = new Set<string>()
  let hostRuntimeEpoch = 0
  let wizardEpoch = 0
  // Bumped by any local official-connector toggle so an in-flight listBundles cannot clobber it.
  let officialEpoch = 0
  // BUG-402: mutation errors written while a sync is in flight must not be wiped by its live settle.
  let actionErrorSeq = 0
  let actionErrorMessage: string | null = null
  function applyRpcError(reason: string | null): ConnectorOverlayState {
    actionErrorSeq += 1
    actionErrorMessage = reason === null ? null : normalizeRpcErrorMessage(reason)
    return patchRpcError(state, reason)
  }
  // BUG-404/405: removing a custom server invalidates its toggle override and in-flight probes.
  let customServerEpoch = 0
  function forgetCustomServer(id: string): ConnectorOverlayState {
    sourceToggleOverrides.delete(id)
    for (const excluded of sessionExclusionsBySession.values()) {
      excluded.delete(id)
    }
    customServerEpoch += 1
    const removedServerName = state.custom.find((item) => item.id === id)?.serverName
    if (removedServerName === undefined) return state
    const nextProbeStates = { ...state.probeStates }
    delete nextProbeStates[removedServerName]
    return { ...state, probeStates: nextProbeStates }
  }
  let syncEpoch = 0
  let syncInFlight: Promise<void> | null = null
  let syncRunning = false
  let syncQueuedPromise: Promise<void> | null = null
  let resolveSyncQueued: (() => void) | null = null

  function extractLocalizedText(value: unknown): string | undefined {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed === '' ? undefined : trimmed
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>
      for (const k of ['zh', 'zh-CN', 'en']) {
        if (typeof obj[k] === 'string' && obj[k].trim() !== '') return obj[k].trim()
      }
      for (const v of Object.values(obj)) {
        if (typeof v === 'string' && v.trim() !== '') return v.trim()
      }
    }
    return undefined
  }

  async function readFirstStreamFrame(
    iterable: AsyncStream | null | undefined,
    ctrl: AbortController | undefined,
    timeoutMs = 4000,
  ): Promise<UnknownRecord | null> {
    const iter = iterable?.[Symbol.asyncIterator]?.()
    if (!iter || typeof iter.next !== 'function') {
      try { iterable?.dispose?.() } catch { /* noop */ }
      return null
    }
    let timer: ReturnType<typeof setTimeout> | null = null
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          try { ctrl?.abort() } catch { /* noop */ }
          reject(new Error('stream timeout'))
        }, timeoutMs)
      })
      const first = await Promise.race([iter.next(), timeoutPromise])
      const outer = asUnknownRecord(first?.value)
      if (!outer) return null
      const inner = asUnknownRecord(outer.value)
      return inner ?? outer
    } finally {
      if (timer !== null) clearTimeout(timer)
      try { ctrl?.abort() } catch { /* noop */ }
      try { iterable?.dispose?.() } catch { /* noop */ }
      try { void iter.return?.() } catch { /* noop */ }
    }
  }

  let onHostLedgerMutated: (() => void) | null = null

  function isValidMappingSpec(raw: unknown): raw is DataSourceMappingSpec {
    const rec = asUnknownRecord(raw)
    if (!rec) return false
    return (rec.unit === 'wan' || rec.unit === 'yuan')
      && asUnknownRecord(rec.fields) !== null
      && typeof rec.sourceId === 'string'
  }

  function applyHostRuntimeSnapshot(runtime: HostConnectorRuntimeSnapshot, sessionId?: string): void {
    const prevManagedNames = new Set(state.hostManagedServers.map((s) => s.serverName))
    const nextManagedNames = new Set(runtime.servers.map((s) => s.serverName))
    const sid = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : null
    if (sid !== null) {
      sessionExclusionsBySession.set(
        sid,
        new Set(runtime.sessionExcludedServers.map((name) => `custom-${name}`)),
      )
      hydratedSessionScopes.add(sid)
    } else {
      for (const excluded of sessionExclusionsBySession.values()) {
        for (const itemId of [...excluded]) {
          if (itemId.startsWith('custom-')) {
            const srvName = itemId.slice('custom-'.length)
            if (prevManagedNames.has(srvName) && !nextManagedNames.has(srvName)) {
              excluded.delete(itemId)
            }
          }
        }
      }
    }
    const toolsByServer = new Map<string, Array<{ name: string; description: string }>>()
    for (const tool of runtime.liveTools) {
      const list = toolsByServer.get(tool.serverName) ?? []
      list.push({ name: tool.rawName, description: tool.description })
      toolsByServer.set(tool.serverName, list)
    }
    const managedCustom: CustomMcpItem[] = runtime.servers.map((srv): CustomMcpItem => {
      const itemId = `custom-${srv.serverName}`
      const tools = toolsByServer.get(srv.serverName) ?? []
      const base: CustomMcpBase = {
        id: itemId,
        serverName: srv.serverName,
        displayName: srv.displayName || srv.serverName,
        inherited: srv.adopted === true || srv.managed === false,
        tools,
      }
      const transportPart: CustomMcpTransport = {
        transport: 'streamable-http',
        url: srv.url,
        ...(srv.credentialRef ? { credentialRef: srv.credentialRef } : {}),
      }
      if (!srv.enabled || srv.status === 'disabled') {
        return { ...base, ...transportPart, enabled: false, phase: 'disconnected', enabledForTurn: false, ...(srv.error ? { error: srv.error } : {}) }
      }
      if (srv.status === 'failed' || srv.status === 'quarantined') {
        return { ...base, ...transportPart, enabled: true, phase: 'failed', enabledForTurn: false, ...(srv.error ? { error: srv.error } : {}) }
      }
      if (
        srv.status === 'waiting-credentials'
        || srv.status === 'waiting-authorization'
        || (srv.authMode === 'oauth' && (srv.authorizationPhase === 'disconnected' || srv.authorizationPhase === 'error'))
      ) {
        return { ...base, ...transportPart, enabled: true, phase: 'expired', enabledForTurn: false, ...(srv.error ? { error: srv.error } : {}) }
      }
      if (srv.status === 'connected') {
        const override = sourceToggleOverrides.has(itemId)
          ? sourceToggleOverrides.get(itemId) === true
          : true
        return { ...base, ...transportPart, enabled: true, phase: 'connected', enabledForTurn: override }
      }
      if (srv.status === 'connecting' || srv.status === 'reconnecting') {
        return { ...base, ...transportPart, enabled: true, phase: 'connecting', enabledForTurn: false, ...(srv.error ? { error: srv.error } : {}) }
      }
      return { ...base, ...transportPart, enabled: true, phase: 'disconnected', enabledForTurn: false, ...(srv.error ? { error: srv.error } : {}) }
    })
    const retainedCustom = state.custom.filter((item) => !prevManagedNames.has(item.serverName) && !nextManagedNames.has(item.serverName))
    const rawMap = runtime.mapping
    let nextMapping = state.mapping
    let nextAliases = state.aliases
    let nextConflictPref = state.conflictPreference
    let nextUnitConfirmed = state.unitConfirmed
    if (isValidMappingSpec(rawMap)) {
      nextMapping = rawMap
      if (!unitConfirmedByUser) nextUnitConfirmed = rawMap.unit
    }
    if (rawMap && Array.isArray(rawMap.aliases)) {
      const parsedAliases: EntityAliasEntry[] = []
      for (const entry of rawMap.aliases) {
        const rec = asUnknownRecord(entry)
        if (rec && typeof rec.alias === 'string' && typeof rec.entityId === 'string') {
          parsedAliases.push({
            alias: rec.alias,
            entityId: rec.entityId,
            confirmed: rec.confirmed === true,
          })
        }
      }
      if (parsedAliases.length > 0) nextAliases = parsedAliases
    }
    if (rawMap && (rawMap.conflictPreference === 'prefer-newer-verified' || rawMap.conflictPreference === 'prefer-local')) {
      nextConflictPref = rawMap.conflictPreference
    }
    const nextSyncedAt = typeof runtime.remoteCacheMeta?.fetchedAt === 'string' && runtime.remoteCacheMeta.fetchedAt.trim() !== ''
      ? runtime.remoteCacheMeta.fetchedAt.trim()
      : state.lastSyncedAt
    state = {
      ...state,
      hostRuntimeLoaded: true,
      hostManagedServers: [...runtime.servers],
      hostLiveTools: [...runtime.liveTools],
      hostQuarantinedServers: [...runtime.quarantinedServers],
      hostPolicy: runtime.policy,
      hostMapping: runtime.mapping,
      hostRemoteCacheMeta: runtime.remoteCacheMeta,
      hostHistory: runtime.history,
      custom: [...retainedCustom, ...managedCustom],
      mapping: nextMapping,
      aliases: nextAliases,
      conflictPreference: nextConflictPref,
      unitConfirmed: nextUnitConfirmed,
      lastSyncedAt: nextSyncedAt,
    }
  }

  // BUG-408: toggles are serialized so a double-click's second call reads the phase the first produced.
  let officialToggleQueue: Promise<void> = Promise.resolve()
  async function toggleOfficialConnectLiveNow(id: string, packageName?: string): Promise<{ ok: boolean; reason?: string }> {
    const target = state.official.find((c) => c.id === id)
    if (!target) return { ok: false, reason: 'unknown connector id' }
    if (target.bundleStatus === 'missing' && packageName === undefined) {
      const reason = `${target.packageName || id} 尚未安装（missing），无法切换连接状态`
      state = applyRpcError(reason)
      emit()
      return { ok: false, reason }
    }
    const pkg = packageName ?? target.packageName
    const pm = remoteServices.pluginManager
    const nextEnabled = target.phase !== 'connected'
    if (packageName === undefined && target.bundleStatus !== 'installed' && target.bundleStatus !== 'enabled') {
      const reason = '连接状态尚未确认（bundleStatus 未知），请先刷新连接器状态后再试'
      state = applyRpcError(reason)
      emit()
      return { ok: false, reason }
    }
    const canUseLiveRpc = Boolean(pkg && typeof pm?.setBundleEnabled === 'function')
      && (packageName !== undefined || target.bundleStatus === 'installed' || target.bundleStatus === 'enabled')
    if (canUseLiveRpc && pkg) {
      try {
        const answer = await pm!.setBundleEnabled!(pkg, nextEnabled)
        const appStatus = answer?.value?.application
        // DSH's ChangeResult.application is authoritative: only 'applied' means in effect now.
        if (!answer?.ok || (appStatus !== undefined && appStatus !== 'applied')) {
          const notApplied = appStatus !== undefined && appStatus !== 'applied'
          const reason = String(answer?.error?.message ?? answer?.value?.error?.diagnostic
            ?? (notApplied
              ? `变更已保存但尚未生效：${appStatus}${answer?.value?.restartReason ? `（${answer.value.restartReason}）` : ''}，需要重启 DSH 后生效`
              : `setBundleEnabled ${appStatus ?? 'refused'}`))
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
        officialEpoch += 1
        sourceToggleOverrides.delete(id)
        state = {
          ...applyRpcError(null),
          official: state.official.map((c): OfficialConnectorItem => (c.id === id
            ? (nextEnabled
              ? { ...c, phase: 'connected', enabledForTurn: true, bundleStatus: 'enabled' }
              : { ...c, phase: 'disconnected', enabledForTurn: false, bundleStatus: 'installed' })
            : c)),
        }
        emit()
        return { ok: true }
      } catch (err) {
        const reason = normalizeRpcErrorMessage(err)
        state = applyRpcError(reason)
        emit()
        return { ok: false, reason }
      }
    }
    if (target.bundleStatus !== 'installed' && target.bundleStatus !== 'enabled') {
      const reason = '连接状态尚未确认且当前无可用 RPC，无法切换连接状态'
      state = applyRpcError(reason)
      emit()
      return { ok: false, reason }
    }
    api.toggleOfficialConnect(id)
    return { ok: true }
  }

  const api = {
    getSnapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    bindContext(ctx: ConnectorContext | null | undefined) {
      boundLayout = ctx?.layout ?? null
      for (const dispose of remoteScopeDisposers.splice(0)) {
        try { dispose() } catch { /* noop */ }
      }
      remoteServices.pluginManager = null
      remoteServices.connectors = null
      remoteServices.mcpManager = null
      remoteServices.connectorAccounts = null
      if (boundLayout && typeof boundLayout.panelInfo?.subscribe === 'function') {
        const offPanel = boundLayout.panelInfo.subscribe(() => {
          const active = boundLayout?.panelInfo?.getSnapshot?.()?.activePanelId
          if (state.deepLinkOrigin !== null && active !== deepLinkTargetPanelId) {
            deepLinkTargetPanelId = null
            state = { ...state, deepLinkOrigin: null }
            emit()
          }
        })
        if (typeof offPanel === 'function') remoteScopeDisposers.push(offPanel)
      }
      if (!ctx || typeof ctx.inject !== 'function') return
      const injectFn = ctx.inject.bind(ctx)
      const mountRemote = <K extends keyof RemoteServiceBag>(
        serviceKey: 'remote.pluginManager' | 'remote.connectors' | 'remote.mcpManager' | 'remote.connectorAccounts',
        field: K,
      ) => {
        try {
          const handle = injectFn([serviceKey], (scope: InjectScope) => {
            let svc: RemoteServiceBag[K] = null
            try {
              const raw = scope?.get?.(serviceKey) ?? scope?.remote?.[field] ?? null
              svc = (raw && typeof raw === 'object' ? raw : null) as RemoteServiceBag[K]
            } catch {
              svc = null
            }
            remoteServices[field] = svc
            const nextConnectorsLive = Boolean(remoteServices.connectors)
            const nextCanEnable = Boolean(!remoteServices.connectors && typeof remoteServices.pluginManager?.setBundleEnabled === 'function')
            if (nextConnectorsLive !== state.connectorsServiceLive || nextCanEnable !== state.canEnableConnectorsBundle) {
              state = patchServiceFlags(state, nextConnectorsLive, nextCanEnable)
              emit()
            }
            if (field === 'connectors' && svc && state.rpcStatus !== 'idle') {
              void api.syncRemoteRuntime()
            }
            const cleanup = () => {
              if (remoteServices[field] === svc) {
                remoteServices[field] = null
                const afterLive = Boolean(remoteServices.connectors)
                const afterCanEnable = Boolean(!remoteServices.connectors && typeof remoteServices.pluginManager?.setBundleEnabled === 'function')
                if (afterLive !== state.connectorsServiceLive || afterCanEnable !== state.canEnableConnectorsBundle) {
                  state = patchServiceFlags(state, afterLive, afterCanEnable)
                  emit()
                }
              }
            }
            if (typeof scope?.effect === 'function') {
              scope.effect(() => cleanup, `deals-butler: ${serviceKey}`)
            }
            return cleanup
          })
          if (typeof handle === 'function') {
            remoteScopeDisposers.push(handle as () => void)
          } else if (handle && typeof handle === 'object' && 'dispose' in handle && typeof (handle as InjectHandle).dispose === 'function') {
            remoteScopeDisposers.push(() => { void (handle as InjectHandle).dispose?.() })
          }
        } catch {
          remoteServices[field] = null
        }
      }
      mountRemote('remote.pluginManager', 'pluginManager')
      mountRemote('remote.connectors', 'connectors')
      mountRemote('remote.mcpManager', 'mcpManager')
      mountRemote('remote.connectorAccounts', 'connectorAccounts')
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => () => {
          for (const dispose of remoteScopeDisposers.splice(0)) {
            try { dispose() } catch { /* noop */ }
          }
          remoteServices.pluginManager = null
          remoteServices.connectors = null
          remoteServices.mcpManager = null
          remoteServices.connectorAccounts = null
        }, 'deals-butler: connector remote scopes')
      }
    },
    bindTranslator(t: (k: string) => string) {
      currentT = t
      syncSeamExtensions(true)
    },
    syncWithShell() {
      syncSeamExtensions(false)
    },
    async syncRemoteRuntime(): Promise<void> {
      if (syncRunning) {
        if (!syncQueuedPromise) {
          syncQueuedPromise = new Promise<void>((resolve) => {
            resolveSyncQueued = resolve
          })
        }
        return syncQueuedPromise
      }
      syncRunning = true
      const myEpoch = ++syncEpoch
      const run = async () => {
        hydrateFromHostSnapshot(fusionStore?.getSnapshot?.())
        const pm = remoteServices.pluginManager
        const conns = remoteServices.connectors
        const accts = remoteServices.connectorAccounts
        const connectorsLive = Boolean(conns)
        const canEnableBundle = Boolean(!conns && typeof pm?.setBundleEnabled === 'function')
        if (!pm && !conns && !accts) {
          state = withRuntimeState(state, {
            kind: 'unavailable',
            connectorsServiceLive: false,
            canEnableConnectorsBundle: false,
          })
          emit()
          return
        }
        const prevKind = state.runtimeState.kind === 'syncing'
          ? state.runtimeState.previousKind
          : state.runtimeState.kind
        let workingRevision = state.remoteRevision
        state = withRuntimeState(state, {
          kind: 'syncing',
          epoch: myEpoch,
          previousKind: prevKind,
          revision: workingRevision,
          connectorsServiceLive: connectorsLive,
          canEnableConnectorsBundle: canEnableBundle,
        })
        emit()

        let rpcError: string | null = null
        let anyOk = false
        let connectorsReportedUnavailable = false
        const actionErrorSeqAtStart = actionErrorSeq

        try {
          if (typeof pm?.listBundles === 'function') {
            try {
              const names = state.official.map((item) => item.packageName).filter(Boolean)
              const epochBefore = officialEpoch
              const answer = await pm.listBundles({ names })
              if (answer?.ok && Array.isArray(answer.value)) {
                anyOk = true
                const byName = new Map<string, BundleInfo>(
                  answer.value.map((b) => [String(b?.name ?? ''), b]),
                )
                // A local toggle that happened while this listBundles was in flight wins over its stale reply.
                if (epochBefore === officialEpoch) {
                  state = {
                    ...state,
                    official: state.official.map((item): OfficialConnectorItem => {
                      const info = byName.get(item.packageName)
                      const isPresent = Boolean(info && (info.installed === true || info.availability === 'installation'))
                      const bundleStatus = !isPresent
                        ? ('missing' as const)
                        : info?.enabled
                          ? ('enabled' as const)
                          : ('installed' as const)
                      if (bundleStatus === 'missing') {
                        sourceToggleOverrides.delete(item.id)
                        return { ...item, bundleStatus, phase: 'disconnected', enabledForTurn: false }
                      }
                      if (bundleStatus === 'enabled') {
                        // BUG-415: a host-disabled bundle cannot stay enabled via a stale per-turn override.
                        const enabledForTurn = !sourceToggleOverrides.has(item.id) || sourceToggleOverrides.get(item.id) === true
                        return { ...item, bundleStatus, phase: 'connected', enabledForTurn }
                      }
                      return { ...item, bundleStatus, phase: 'disconnected', enabledForTurn: false }
                    }),
                  }
                }
              } else if (answer && !answer.ok) {
                rpcError = normalizeRpcErrorMessage(answer.error?.message, 'listBundles failed')
              } else if (answer?.ok) {
                // BUG-413: an ok reply whose value is not an array is a protocol violation, not silence.
                rpcError = 'listBundles returned a malformed bundle list'
              }
            } catch (err) {
              rpcError = normalizeRpcErrorMessage(err)
            }
          }

          const READY_REMOTE_SERVER_STATES = new Set(['ready', 'connected', 'running', 'on', 'ok', 'active'])
          const mapRemoteServerRows = (rows: readonly RemoteServerRow[]): CustomMcpItem[] => {
            // BUG-415: rows are identified by id, not serverName — duplicate names must not share tools.
            const prevById = new Map(state.custom.map((item) => [item.id, item]))
            return rows.map((srv): CustomMcpItem => {
              const raw = asUnknownRecord(srv?.raw) ?? {}
              const isStdio = (srv?.transport ?? raw.transport) === 'stdio'
              const url = typeof srv?.url === 'string' ? srv.url : (typeof raw.url === 'string' ? raw.url : undefined)
              const command = typeof raw.command === 'string' ? raw.command : undefined
              const rawState = typeof srv?.state === 'string' ? srv.state.trim().toLowerCase() : ''
              // BUG-446 + DSH CustomServerView wire contract (`state: 'on' | 'off' | 'failed'`):
              // Preserve configured enabled state independently from runtime failure (`state: 'failed'` stays enabled),
              // while treating DSH `state: 'off'` / `'disabled'` or explicit `enabled: false` as disabled.
              const configuredEnabled = srv?.enabled === false
                ? false
                : !(rawState === 'off' || rawState === 'disabled')
              const serverName = String(srv?.name ?? srv?.id ?? 'mcp')
              const itemId = String(srv?.id ?? `custom-${serverName}`)
              const prev = prevById.get(itemId)
              // BUG-407: DSH `state: 'failed'` carries the reason; keep it so the UI can show it.
              const errorText = typeof srv?.error === 'string' && srv.error.trim() !== ''
                ? srv.error.trim()
                : (typeof raw.error === 'string' && raw.error.trim() !== '' ? raw.error.trim() : undefined)
              const base: CustomMcpBase = {
                id: itemId,
                serverName,
                displayName: serverName,
                inherited: Boolean(srv?.inherited),
                tools: prev?.tools ?? [],
              }
              const transportPart: CustomMcpTransport = isStdio
                ? { transport: 'stdio', ...(command ? { command } : {}) }
                : { transport: 'streamable-http', ...(url ? { url } : {}) }
              if (!configuredEnabled) {
                return { ...base, ...transportPart, enabled: false, phase: 'disconnected', enabledForTurn: false, ...(errorText ? { error: errorText } : {}) }
              }
              if (rawState === 'failed') {
                return { ...base, ...transportPart, enabled: true, phase: 'failed', enabledForTurn: false, ...(errorText ? { error: errorText } : {}) }
              }
              if (READY_REMOTE_SERVER_STATES.has(rawState)) {
                // BUG-415: a disconnected/failed server cannot stay enabled via a stale override.
                const enabledForTurn = !sourceToggleOverrides.has(itemId) || sourceToggleOverrides.get(itemId) === true
                return { ...base, ...transportPart, enabled: true, phase: 'connected', enabledForTurn }
              }
              if (rawState === 'connecting') {
                return { ...base, ...transportPart, enabled: true, phase: 'connecting', enabledForTurn: false, ...(errorText ? { error: errorText } : {}) }
              }
              return { ...base, ...transportPart, enabled: true, phase: 'disconnected', enabledForTurn: false, ...(errorText ? { error: errorText } : {}) }
            })
          }

          if (typeof conns?.watchServers === 'function') {
            const ctrl = typeof AbortController === 'function' ? new AbortController() : undefined
            try {
              const rawVal = await readFirstStreamFrame(conns.watchServers(ctrl?.signal), ctrl)
              if (rawVal && rawVal.available) {
                anyOk = true
                workingRevision = String(rawVal.revision ?? '')
                const servers = Array.isArray(rawVal.servers) ? rawVal.servers as readonly RemoteServerRow[] : []
                const remoteCustom = mapRemoteServerRows(servers)
                state = {
                  ...state,
                  remoteRevision: workingRevision,
                  custom: remoteCustom,
                }
              } else if (rawVal && rawVal.available === false) {
                // BUG-406: a healthy "not available" reply is not an aborted stream.
                connectorsReportedUnavailable = true
              }
            } catch (err) {
              const isAbort = err instanceof Error && err.name === 'AbortError'
              if (!isAbort) {
                rpcError = rpcError ?? normalizeRpcErrorMessage(err)
              }
            }
          } else if (typeof conns?.listServers === 'function') {
            try {
              const answer = await conns.listServers()
              if (answer?.ok && answer.value?.available) {
                anyOk = true
                workingRevision = String(answer.value.revision ?? '')
                const remoteCustom = mapRemoteServerRows(Array.isArray(answer.value.servers) ? answer.value.servers : [])
                state = {
                  ...state,
                  remoteRevision: workingRevision,
                  custom: remoteCustom,
                }
              } else if (answer && !answer.ok) {
                rpcError = rpcError ?? normalizeRpcErrorMessage(answer.error?.message, 'listServers failed')
              } else if (answer?.ok && answer.value?.available === false) {
                connectorsReportedUnavailable = true
              }
            } catch (err) {
              rpcError = rpcError ?? normalizeRpcErrorMessage(err)
            }
          }

          if (typeof accts?.watch === 'function') {
            const ctrl = typeof AbortController === 'function' ? new AbortController() : undefined
            try {
              const rawVal = await readFirstStreamFrame(accts.watch(ctrl?.signal), ctrl)
              if (rawVal && Array.isArray(rawVal.accounts)) {
                anyOk = true
                const nextAccounts: Record<string, ConnectorAccountSummary> = {}
                for (const rawEntry of rawVal.accounts) {
                  const entry = rawEntry as ConnectorAccountRow
                  const key = String(entry?.packageName ?? entry?.key ?? '').trim()
                  if (key === '') continue
                  // Real DSH 0.3.0-rc.4 ConnectorAccountEntry wire contract: display.phase + LocalizedText
                  const signedIn = entry?.display?.phase === 'connected'
                  const label = extractLocalizedText(entry?.display?.badge)
                    ?? extractLocalizedText(entry?.display?.detail)
                    ?? extractLocalizedText(entry?.display?.status)
                  nextAccounts[key] = {
                    key: String(entry?.key ?? key),
                    ...(typeof entry?.packageName === 'string' ? { packageName: entry.packageName } : {}),
                    signedIn,
                    ...(label ? { label } : {}),
                  }
                }
                state = { ...state, accounts: nextAccounts }
              }
            } catch (err) {
              const isAbort = err instanceof Error && err.name === 'AbortError'
              if (!isAbort) {
                rpcError = rpcError ?? normalizeRpcErrorMessage(err)
              }
            }
          }
        } finally {
          if (myEpoch === syncEpoch) {
            const endConnectorsLive = Boolean(remoteServices.connectors)
            const endCanEnable = Boolean(!remoteServices.connectors && typeof remoteServices.pluginManager?.setBundleEnabled === 'function')
            const mutationError = actionErrorSeq !== actionErrorSeqAtStart ? actionErrorMessage : null
            if (anyOk) {
              state = withRuntimeState(state, {
                kind: 'live',
                revision: workingRevision,
                connectorsServiceLive: endConnectorsLive,
                canEnableConnectorsBundle: endCanEnable,
                partialError: rpcError ?? mutationError,
              })
            } else if (rpcError !== null) {
              state = withRuntimeState(state, {
                kind: 'error',
                error: rpcError,
                connectorsServiceLive: endConnectorsLive,
                canEnableConnectorsBundle: endCanEnable,
              })
            } else if (connectorsReportedUnavailable) {
              state = withRuntimeState(state, {
                kind: 'unavailable',
                connectorsServiceLive: false,
                canEnableConnectorsBundle: endCanEnable,
              })
            } else if (endConnectorsLive) {
              state = withRuntimeState(state, {
                kind: 'error',
                error: 'connectors stream aborted',
                connectorsServiceLive: true,
                canEnableConnectorsBundle: endCanEnable,
              })
            } else {
              state = withRuntimeState(state, {
                kind: 'unavailable',
                connectorsServiceLive: false,
                canEnableConnectorsBundle: endCanEnable,
              })
            }
            emit()
          }
        }
      }
      syncInFlight = run().finally(() => {
        syncInFlight = null
        syncRunning = false
        if (syncQueuedPromise) {
          const done = resolveSyncQueued
          syncQueuedPromise = null
          resolveSyncQueued = null
          const next = api.syncRemoteRuntime()
          void next.then(() => done?.(), () => done?.())
        }
      })
      return syncInFlight
    },
    async probeCustomMcp(serverName: string): Promise<McpProbeResult> {
      const mcpMgr = remoteServices.mcpManager
      if (typeof mcpMgr?.probe !== 'function') {
        const res: McpProbeResult = { status: 'failed', message: 'mcpManager unavailable' }
        state = { ...state, probeStates: { ...state.probeStates, [serverName]: res } }
        emit()
        return res
      }
      const probeEpoch = customServerEpoch
      const probeTargetKnown = state.custom.some((item) => item.serverName === serverName)
      if (probeTargetKnown) {
        state = { ...state, probeStates: { ...state.probeStates, [serverName]: { status: 'running' } } }
        emit()
      }
      const controller = typeof AbortController === 'function' ? new AbortController() : undefined
      let probeTimer: ReturnType<typeof setTimeout> | null = null
      try {
        probeTimer = setTimeout(() => { try { controller?.abort() } catch { /* noop */ } }, 15000)
        const answer = await mcpMgr.probe(serverName, controller?.signal)
        let res: McpProbeResult
        let probedToolNames: string[] | null = null
        if (!answer?.ok) {
          res = { status: 'failed', message: String(answer?.error?.message ?? 'probe failed') }
        } else if (answer.value && answer.value.ok === false) {
          res = { status: 'failed', message: String(answer.value.message ?? answer.value.stage ?? 'probe failed') }
        } else {
          if (Array.isArray(answer.value?.toolNames)) {
            probedToolNames = answer.value.toolNames.map((n: unknown) => String(n)).filter((n: string) => n.trim() !== '')
          }
          const toolCount = probedToolNames !== null
            ? probedToolNames.length
            : Array.isArray(answer.value?.tools)
              ? answer.value.tools.length
              : (typeof answer.value?.tools === 'number' && Number.isFinite(answer.value.tools) ? answer.value.tools : 0)
          res = { status: 'passed', tools: toolCount, truncated: Boolean(answer.value?.truncated) }
        }
        // BUG-405: a probe that finishes after its server was removed must not write state back.
        if (probeEpoch === customServerEpoch && state.custom.some((item) => item.serverName === serverName)) {
          state = {
            ...state,
            probeStates: { ...state.probeStates, [serverName]: res },
            ...(probedToolNames !== null ? {
              custom: state.custom.map((item) => (item.serverName === serverName
                ? { ...item, tools: probedToolNames!.map((name) => ({ name, description: 'Probed via DSH mcpManager' })) }
                : item)),
            } : {}),
          }
          emit()
        }
        return res
      } catch (err) {
        const res: McpProbeResult = { status: 'failed', message: err instanceof Error ? err.message : String(err) }
        if (probeEpoch === customServerEpoch && state.custom.some((item) => item.serverName === serverName)) {
          state = { ...state, probeStates: { ...state.probeStates, [serverName]: res } }
          emit()
        }
        return res
      } finally {
        if (probeTimer !== null) clearTimeout(probeTimer)
      }
    },
    async toggleOfficialConnectLive(id: string, packageName?: string): Promise<{ ok: boolean; reason?: string }> {
      const previous = officialToggleQueue
      let release: () => void = () => {}
      officialToggleQueue = new Promise<void>((resolve) => { release = resolve })
      await previous.catch(() => {})
      try {
        return await toggleOfficialConnectLiveNow(id, packageName)
      } finally {
        release()
      }
    },
    async enableConnectorsBundleLive(): Promise<{ ok: boolean; reason?: string }> {
      const pm = remoteServices.pluginManager
      if (typeof pm?.setBundleEnabled !== 'function') {
        return { ok: false, reason: 'pluginManager unavailable' }
      }
      try {
        const answer = await pm.setBundleEnabled('@deepseek-ai/dsh-client-ui-connectors', true)
        const appStatus = answer?.value?.application
        if (!answer?.ok || (appStatus !== undefined && appStatus !== 'applied')) {
          const notApplied = appStatus !== undefined && appStatus !== 'applied'
          const reason = String(answer?.error?.message ?? answer?.value?.error?.diagnostic
            ?? (notApplied
              ? `变更已保存但尚未生效：${appStatus}，需要重启 DSH 后生效`
              : `failed to enable connectors bundle (${appStatus ?? 'refused'})`))
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
        state = applyRpcError(null)
        emit()
        await api.syncRemoteRuntime()
        return { ok: true }
      } catch (err) {
        const reason = normalizeRpcErrorMessage(err)
        state = applyRpcError(reason)
        emit()
        return { ok: false, reason }
      }
    },
    async saveCustomMcpLive(input: { serverName: string; url: string; credentialRef?: string }): Promise<{ ok: boolean; reason?: string }> {
      const serverName = String(input.serverName ?? '').trim()
      const url = String(input.url ?? '').trim()
      const credRef = String(input.credentialRef ?? '').trim()

      if (!/^[A-Za-z0-9_-]{1,32}$/.test(serverName)) {
        const reason = 'MCP serverName 仅允许字母、数字、下划线或连字符（1–32 位）。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      if (state.custom.some((c) => c.serverName === serverName)) {
        const reason = `MCP serverName 重复：${serverName}`
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      if (detectPlaintextSecret(serverName) || detectPlaintextSecret(url) || detectPlaintextSecret(credRef)) {
        const reason = '检测到疑似明文密钥，已在本地拦截（零字节发出）；请仅填写凭据引用名。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      if (credRef !== '' && !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(credRef)) {
        const reason = 'MCP 凭据引用名仅允许字母/下划线开头及字母数字下划线（禁填明文密钥）。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      let parsedUrl: URL
      try {
        parsedUrl = new URL(url)
      } catch {
        const reason = 'MCP 地址格式无效；仅允许合法 https:// 或本机回环 http://127.0.0.1 / http://localhost。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      if (parsedUrl.username !== '' || parsedUrl.password !== '') {
        const reason = '禁止在 MCP 地址中内嵌用户名或密码，已拦截。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      const isHttps = parsedUrl.protocol === 'https:'
      const isLoopbackHttp = parsedUrl.protocol === 'http:' && (parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === 'localhost')
      if (!isHttps && !isLoopbackHttp) {
        const reason = 'MCP 地址仅允许 https://（或本机受控回环 http://127.0.0.1 / http://localhost）。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }

      const conns = remoteServices.connectors
      if (typeof conns?.saveServer === 'function') {
        // DSH 0.3.0-rc.4 connectors/saveServer refuses pre-existing credentialRef names on brand-new servers;
        // never silently drop credRef and save unauthenticated!
        if (credRef !== '') {
          const reason = 'DSH 连接器新增接口不支持直接绑定预设凭据引用名（不会静默丢弃认证）；请改用「防火墙与红队」生成的 overlay YAML（${credential:' + credRef + '}）或 DSH 原生凭据流。'
          state = { ...state, addFormError: reason }
          emit()
          return { ok: false, reason }
        }
        if (state.remoteRevision === '') {
          await api.syncRemoteRuntime()
        }
        if (state.remoteRevision === '') {
          const reason = '未能获取连接器列表修订号（当前 profile 可能不支持自定义 MCP 保存）。'
          state = { ...applyRpcError(reason), addFormError: reason }
          emit()
          return { ok: false, reason }
        }
        const draft = {
          name: serverName,
          transport: 'streamable-http' as const,
          url: parsedUrl.toString(),
          headers: [] as Array<{ key: string; value: string; secret: boolean }>,
          command: '',
          args: [] as string[],
          env: [] as Array<{ key: string; value: string; secret: boolean }>,
          cwd: '',
          auth: 'none' as const,
          token: '',
          clientId: '',
          scope: '',
        }
        try {
          // DSH Typert client strictly checks arity (3 arguments including optional `id`)
          const answer = await conns.saveServer(draft, state.remoteRevision, undefined)
          if (!answer?.ok) {
            const reason = normalizeRpcErrorMessage(answer?.error?.message, 'saveServer refused')
            state = { ...applyRpcError(reason), addFormError: reason }
            emit()
            if (answer?.error?.code === 'connectors/conflict') void api.syncRemoteRuntime()
            return { ok: false, reason }
          }
          state = { ...applyRpcError(null), addFormError: null }
          emit()
          await api.syncRemoteRuntime()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = { ...applyRpcError(reason), addFormError: reason }
          emit()
          return { ok: false, reason }
        }
      }

      // If Host managed connector routes are live (e.g. `pnpm start` standalone without
      // `dsh-client-ui-connectors`), persist via owner-only `/deals-butler/connector-servers`.
      if (state.hostRuntimeLoaded) {
        if (state.hostActionPending) {
          return { ok: false, reason: `Action "${state.hostActionPending}" is already running` }
        }
        const nextServers: HostManagedServerInput[] = [
          ...state.hostManagedServers.map((s) => toHostManagedServerInput(s)),
          {
            serverName,
            displayName: serverName,
            transport: 'streamable-http',
            url: parsedUrl.toString(),
            ...(credRef ? { credentialRef: credRef } : {}),
            enabled: true,
          },
        ]
        hostRuntimeEpoch += 1
        state = { ...state, hostActionPending: 'servers', hostActionError: null, hostActionStatus: null }
        emit()
        try {
          const saved = await postConnectorServers(nextServers)
          hostRuntimeEpoch += 1
          if (!saved.ok) {
            const reason = saved.message ?? 'save managed servers failed'
            state = {
              ...state,
              hostActionPending: null,
              addFormError: reason,
              hostActionError: reason,
              hostActionStatus: { kind: 'err', action: 'servers', ...(saved.code ? { code: saved.code } : {}) },
            }
            emit()
            return { ok: false, reason }
          }
          if (saved.runtime) applyHostRuntimeSnapshot(saved.runtime)
          state = {
            ...state,
            hostActionPending: null,
            addFormError: null,
            hostActionError: null,
            hostActionMessage: saved.message ?? null,
            hostActionStatus: { kind: 'ok', action: 'servers' },
          }
          emit()
          onHostLedgerMutated?.()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = {
            ...state,
            hostActionPending: null,
            addFormError: reason,
            hostActionError: reason,
            hostActionStatus: { kind: 'err', action: 'servers' },
          }
          emit()
          return { ok: false, reason }
        }
      }

      // Inside a live DSH harness where pluginManager is mounted but connectors bundle is off:
      // never silently fake-save in memory! Tell the user to enable the connectors service first.
      if (remoteServices.pluginManager) {
        const reason = '当前尚未启用 DSH 连接器服务，请先点击上方「启用 DSH 连接器服务」后再保存自定义 MCP。'
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }

      // Offline preview fallback (no remote.connectors / pluginManager service mounted)
      const newItem: CustomMcpItem = {
        id: `custom-${serverName}`,
        serverName,
        displayName: `${serverName}（只读）`,
        transport: 'streamable-http',
        url: parsedUrl.toString(),
        ...(credRef ? { credentialRef: credRef } : {}),
        inherited: false,
        enabled: true,
        phase: 'connected',
        enabledForTurn: true,
        tools: [{ name: 'query_records', description: 'Read-only query' }],
      }
      state = { ...state, addFormError: null, custom: [...state.custom, newItem] }
      emit()
      return { ok: true }
    },
    async setCustomMcpEnabledLive(id: string, enabled: boolean): Promise<{ ok: boolean; reason?: string }> {
      const conns = remoteServices.connectors
      if (typeof conns?.setServerEnabled === 'function') {
        if (state.remoteRevision === '') await api.syncRemoteRuntime()
        if (state.remoteRevision === '') {
          const reason = '未能获取连接器列表修订号，无法切换启停状态。'
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
        try {
          const answer = await conns.setServerEnabled(id, enabled, state.remoteRevision)
          if (!answer?.ok) {
            const reason = normalizeRpcErrorMessage(answer?.error?.message, 'setServerEnabled refused')
            state = applyRpcError(reason)
            emit()
            if (answer?.error?.code === 'connectors/conflict') void api.syncRemoteRuntime()
            return { ok: false, reason }
          }
          sourceToggleOverrides.delete(id)
          state = applyRpcError(null)
          emit()
          await api.syncRemoteRuntime()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
      }
      if (state.hostRuntimeLoaded && state.hostManagedServers.some((s) => `custom-${s.serverName}` === id)) {
        if (state.hostActionPending) {
          return { ok: false, reason: `Action "${state.hostActionPending}" is already running` }
        }
        const nextServers: HostManagedServerInput[] = state.hostManagedServers.map((s) =>
          toHostManagedServerInput(s, `custom-${s.serverName}` === id ? enabled : s.enabled))
        hostRuntimeEpoch += 1
        state = { ...state, hostActionPending: 'servers', hostActionError: null, hostActionStatus: null }
        emit()
        try {
          const saved = await postConnectorServers(nextServers)
          hostRuntimeEpoch += 1
          if (!saved.ok) {
            const reason = saved.message ?? 'toggle managed server failed'
            state = {
              ...state,
              hostActionPending: null,
              hostActionError: reason,
              hostActionStatus: { kind: 'err', action: 'servers', ...(saved.code ? { code: saved.code } : {}) },
            }
            emit()
            return { ok: false, reason }
          }
          sourceToggleOverrides.delete(id)
          if (saved.runtime) applyHostRuntimeSnapshot(saved.runtime)
          state = {
            ...state,
            hostActionPending: null,
            hostActionError: null,
            hostActionMessage: saved.message ?? null,
            hostActionStatus: { kind: 'ok', action: 'servers' },
          }
          emit()
          onHostLedgerMutated?.()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = {
            ...state,
            hostActionPending: null,
            hostActionError: reason,
            hostActionStatus: { kind: 'err', action: 'servers' },
          }
          emit()
          return { ok: false, reason }
        }
      }
      if (remoteServices.pluginManager) {
        const reason = '当前尚未启用 DSH 连接器服务，请先启用后再切换自定义 MCP 状态。'
        state = applyRpcError(reason)
        emit()
        return { ok: false, reason }
      }
      sourceToggleOverrides.delete(id)
      state = {
        ...state,
        custom: state.custom.map((item): CustomMcpItem => {
          if (item.id !== id) return item
          if (enabled) {
            return { ...item, enabled: true, phase: 'connected', enabledForTurn: true, error: undefined }
          }
          return { ...item, enabled: false, phase: 'disconnected', enabledForTurn: false }
        }),
      }
      emit()
      return { ok: true }
    },
    async removeCustomMcpLive(id: string): Promise<{ ok: boolean; reason?: string }> {
      const conns = remoteServices.connectors
      if (typeof conns?.removeServer === 'function') {
        if (state.remoteRevision === '') await api.syncRemoteRuntime()
        if (state.remoteRevision === '') {
          const reason = '未能获取连接器列表修订号，无法移除自定义 MCP。'
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
        try {
          const answer = await conns.removeServer(id, state.remoteRevision)
          if (!answer?.ok) {
            const reason = normalizeRpcErrorMessage(answer?.error?.message, 'removeServer refused')
            state = applyRpcError(reason)
            emit()
            if (answer?.error?.code === 'connectors/conflict') void api.syncRemoteRuntime()
            return { ok: false, reason }
          }
          state = applyRpcError(null)
          state = forgetCustomServer(id)
          emit()
          await api.syncRemoteRuntime()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = applyRpcError(reason)
          emit()
          return { ok: false, reason }
        }
      }
      if (state.hostRuntimeLoaded && state.hostManagedServers.some((s) => `custom-${s.serverName}` === id)) {
        if (state.hostActionPending) {
          return { ok: false, reason: `Action "${state.hostActionPending}" is already running` }
        }
        const nextServers: HostManagedServerInput[] = state.hostManagedServers
          .filter((s) => `custom-${s.serverName}` !== id)
          .map((s) => toHostManagedServerInput(s))
        hostRuntimeEpoch += 1
        state = { ...state, hostActionPending: 'servers', hostActionError: null, hostActionStatus: null }
        emit()
        try {
          const saved = await postConnectorServers(nextServers)
          hostRuntimeEpoch += 1
          if (!saved.ok) {
            const reason = saved.message ?? 'remove managed server failed'
            state = {
              ...state,
              hostActionPending: null,
              hostActionError: reason,
              hostActionStatus: { kind: 'err', action: 'servers', ...(saved.code ? { code: saved.code } : {}) },
            }
            emit()
            return { ok: false, reason }
          }
          state = forgetCustomServer(id)
          if (saved.runtime) applyHostRuntimeSnapshot(saved.runtime)
          state = {
            ...state,
            hostActionPending: null,
            hostActionError: null,
            hostActionMessage: saved.message ?? null,
            hostActionStatus: { kind: 'ok', action: 'servers' },
          }
          emit()
          onHostLedgerMutated?.()
          return { ok: true }
        } catch (err) {
          const reason = normalizeRpcErrorMessage(err)
          state = {
            ...state,
            hostActionPending: null,
            hostActionError: reason,
            hostActionStatus: { kind: 'err', action: 'servers' },
          }
          emit()
          return { ok: false, reason }
        }
      }
      if (remoteServices.pluginManager) {
        const reason = '当前尚未启用 DSH 连接器服务，请先启用后再移除自定义 MCP。'
        state = applyRpcError(reason)
        emit()
        return { ok: false, reason }
      }
      state = forgetCustomServer(id)
      state = {
        ...state,
        custom: state.custom.filter((item) => item.id !== id),
      }
      emit()
      return { ok: true }
    },
    getActiveSourceCount(): number {
      return state.official.filter(isActiveOfficialSource).length
        + state.custom.filter(isActiveCustomSource).length
    },
    seedDemoConnectedState() {
      state = {
        ...state,
        official: state.official.map((c): OfficialConnectorItem => {
          if (c.id === 'tencent-docs' || c.id === 'wecom') {
            return { ...c, phase: 'connected', enabledForTurn: true, bundleStatus: c.bundleStatus === 'missing' ? 'installed' : c.bundleStatus }
          }
          if (c.id === 'feishu') return { ...c, phase: 'expired', enabledForTurn: false, cacheTag: state.lastSyncedAt }
          return c
        }),
      }
      emit()
    },
    setConfigHubMounted(mounted: boolean) {
      configHubMounted = mounted
      if (!mounted && isConfigPanelId(boundLayout?.panelInfo?.getSnapshot?.()?.activePanelId)) {
        try { boundLayout?.selectPanel?.('deals') } catch { /* noop */ }
      }
    },
    isConfigHubMounted: () => configHubMounted,
    openConfigHub(
      tab: ConfigHubTab = 'sources',
      perspective?: ConfigPerspective,
      archetypeId?: string,
      opts?: { readonly originLabel?: string },
    ) {
      const normalizedTab: ConfigHubTab = tab === 'lineage' ? 'sources' : tab
      const targetPanelId = panelIdForHubTab(normalizedTab)
      const currentPanel = boundLayout?.panelInfo?.getSnapshot?.()?.activePanelId
      const nextPrevious = currentPanel !== undefined && currentPanel !== targetPanelId
        ? currentPanel
        : state.previousPanelId
      const originLabel = typeof opts?.originLabel === 'string' && opts.originLabel.trim() !== ''
        ? opts.originLabel.trim()
        : null
      deepLinkTargetPanelId = originLabel !== null ? targetPanelId : null
      state = {
        ...state,
        activeView: 'none',
        hubTab: normalizedTab,
        previousPanelId: nextPrevious,
        deepLinkOrigin: originLabel !== null ? { panelId: nextPrevious, label: originLabel } : null,
        ...(perspective ? { configPerspective: perspective } : {}),
        ...(archetypeId !== undefined ? { selectedArchetypeId: archetypeId || null } : {}),
      }
      emit()
      if (configHubMounted && typeof boundLayout?.selectPanel === 'function') {
        try { boundLayout.selectPanel(targetPanelId) } catch { /* noop */ }
      }
      api.ensureRemoteSynced()
      if (state.hostRuntimeLoaded && !state.hostActionPending && typeof fetch === 'function') {
        void api.syncHostConnectorRuntime()
      }
    },
    ensureRemoteSynced() {
      if (state.rpcStatus === 'idle' && (remoteServices.pluginManager || remoteServices.connectors)) {
        void api.syncRemoteRuntime()
      }
      if (!state.hostRuntimeLoaded && typeof fetch === 'function') {
        void api.syncHostConnectorRuntime()
      }
    },
    setOnHostLedgerMutated(cb: (() => void) | null) {
      onHostLedgerMutated = cb
    },
    ensureSessionScopeHydrated(sessionId: string) {
      const sid = String(sessionId ?? '').trim()
      if (
        !sid
        || !state.hostRuntimeLoaded
        || state.hostManagedServers.length === 0
        || hydratedSessionScopes.has(sid)
        || inFlightSessionHydrations.has(sid)
        || typeof fetch !== 'function'
      ) {
        return
      }
      inFlightSessionHydrations.add(sid)
      void api.syncHostConnectorRuntime(sid).finally(() => {
        inFlightSessionHydrations.delete(sid)
      })
    },
    async syncHostConnectorRuntime(sessionId?: string): Promise<boolean> {
      const myEpoch = ++hostRuntimeEpoch
      const res = await fetchConnectorRuntime(sessionId)
      if (!res.ok || myEpoch !== hostRuntimeEpoch) return false
      applyHostRuntimeSnapshot(res.runtime, sessionId)
      emit()
      return true
    },
    async probeWizardEndpoint(input: {
      readonly serverName: string
      readonly displayName?: string
      readonly url: string
      readonly headerName?: string
      readonly credentialRef?: string
    }): Promise<HostProbeResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      const serverName = String(input.serverName ?? '').trim()
      const displayName = String(input.displayName ?? '').trim()
      const url = String(input.url ?? '').trim()
      const credentialRef = String(input.credentialRef ?? '').trim()
      if (detectPlaintextSecret(serverName) || detectPlaintextSecret(displayName) || detectPlaintextSecret(url) || detectPlaintextSecret(credentialRef)) {
        const msg = isEnglishTranslator(currentT)
          ? 'Blocked a possible plaintext secret locally (0 bytes sent). Enter only a credential variable name.'
          : '已在本地拦下疑似明文密钥（零字节发出），请仅填写安全凭据变量名。'
        const blocked: HostProbeResult = { ok: false, code: 'PLAINTEXT_SECRET', message: msg }
        state = {
          ...state,
          aiSecretError: msg,
          liveProbeResult: blocked,
          hostActionError: msg,
          hostActionMessage: null,
          hostActionStatus: { kind: 'err', action: 'probe', code: 'PLAINTEXT_SECRET' },
        }
        emit()
        return blocked
      }
      const myWizardEpoch = ++wizardEpoch
      state = {
        ...state,
        aiSecretError: null,
        hostActionPending: 'probe',
        hostActionError: null,
        hostActionMessage: null,
        hostActionStatus: null,
        advancedDraft: {
          ...state.advancedDraft,
          wizardServerName: serverName,
          wizardDisplayName: displayName,
          wizardUrl: url,
          wizardCredRef: credentialRef,
        },
      }
      emit()
      try {
        const res = await postConnectorProbe({
          serverName,
          ...(displayName ? { displayName } : {}),
          url,
          ...(input.headerName ? { headerName: input.headerName } : {}),
          ...(credentialRef ? { credentialRef } : {}),
        })
        if (myWizardEpoch !== wizardEpoch) {
          if (state.hostActionPending === 'probe') {
            state = { ...state, hostActionPending: null }
            emit()
          }
          return res
        }
        const nextOAuthWizard = deriveOAuthWizardAfterProbe(res, { serverName, displayName, url })
        state = {
          ...state,
          hostActionPending: null,
          liveProbeResult: res,
          oauthWizard: nextOAuthWizard,
          ...(res.ok && res.mappingDraft ? { mapping: res.mappingDraft } : {}),
          hostActionError: res.ok ? null : (res.message ?? 'Probe failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'probe' }
            : { kind: 'err', action: 'probe', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        return res
      } catch (err) {
        if (myWizardEpoch !== wizardEpoch) {
          if (state.hostActionPending === 'probe') {
            state = { ...state, hostActionPending: null }
            emit()
          }
          return { ok: false, code: 'STALE_RESPONSE', message: 'Superseded by a newer wizard change' }
        }
        const msg = normalizeRpcErrorMessage(err)
        const failed: HostProbeResult = { ok: false, code: 'NETWORK_ERROR', message: msg }
        state = {
          ...state,
          hostActionPending: null,
          liveProbeResult: failed,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'probe', code: 'NETWORK_ERROR' },
        }
        emit()
        return failed
      }
    },
    async commitWizardLive(overrides?: {
      readonly serverName?: string
      readonly displayName?: string
      readonly url?: string
      readonly credentialRef?: string
    }): Promise<HostMutationResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      const probe = state.liveProbeResult
      const serverName = String(overrides?.serverName ?? probe?.serverName ?? state.advancedDraft.wizardServerName ?? '').trim()
      const displayName = String(overrides?.displayName ?? probe?.displayName ?? state.advancedDraft.wizardDisplayName ?? serverName).trim()
      const url = String(overrides?.url ?? probe?.url ?? state.advancedDraft.wizardUrl ?? '').trim()
      const credentialRef = String(overrides?.credentialRef ?? state.advancedDraft.wizardCredRef ?? '').trim()
      if (!probe || !probe.ok || serverName === '' || url === '') {
        const msg = isEnglishTranslator(currentT)
          ? 'Probe the read-only endpoint first before activating.'
          : '请先完成只读连接试探，确认工具清单与样本预览后再一键生效。'
        state = {
          ...state,
          hostActionError: msg,
          hostActionMessage: null,
          hostActionStatus: { kind: 'err', action: 'commit', code: 'PROBE_REQUIRED' },
        }
        emit()
        return { ok: false, code: 'PROBE_REQUIRED', message: msg }
      }
      if (probe.dryRunAlert) {
        state = {
          ...state,
          hostActionError: probe.dryRunAlert.message,
          hostActionMessage: null,
          hostActionStatus: { kind: 'err', action: 'commit', code: probe.dryRunAlert.code },
        }
        emit()
        return { ok: false, code: probe.dryRunAlert.code, message: probe.dryRunAlert.message }
      }
      const allowedTools: string[] = []
      const hashes: Record<string, string> = Object.create(null)
      for (const tool of probe.readTools ?? []) {
        if (isProvablyReadOnlyToolName(tool.qualifiedName)) {
          allowedTools.push(tool.qualifiedName)
          if (typeof tool.hash === 'string' && /^[0-9a-f]{64}$/.test(tool.hash)) {
            hashes[tool.qualifiedName] = tool.hash
          }
        }
      }
      const existingPolicy = state.hostPolicy
      const mergedAllowed = Array.from(new Set([...(existingPolicy?.allowedMcpTools ?? []), ...allowedTools]))
      const mergedResServers = Array.from(new Set([...(existingPolicy?.allowedMcpResourceServers ?? []), serverName]))
      const mergedHashes: Record<string, string> = Object.assign(Object.create(null), existingPolicy?.toolCatalogHashes ?? {}, hashes)
      const policy: ReadonlyGuardPolicy = {
        allowedMcpTools: mergedAllowed,
        allowedMcpResourceServers: mergedResServers,
        toolCatalogHashes: mergedHashes,
        requireToolCatalogHash: true,
        maxInstructionBytes: 1,
      }
      const baseMapping = probe.mappingDraft ?? state.mapping
      const mappingPayload: Record<string, unknown> = {
        ...baseMapping,
        sourceId: serverName,
        sourceLabel: displayName || serverName,
        bindings: probe.bindings ?? [],
        aliases: state.aliases,
        conflictPreference: state.conflictPreference,
      }
      hostRuntimeEpoch += 1
      state = { ...state, hostActionPending: 'commit', hostActionError: null, hostActionMessage: null, hostActionStatus: null }
      emit()
      const oauthWizard = state.oauthWizard
      const isOAuthCommit = Boolean(
        oauthWizard
        && oauthWizard.serverName === serverName
        && (oauthWizard.step === 'staged' || oauthWizard.step === 'inspected'),
      )
      const serverPayload = isOAuthCommit && oauthWizard
        ? buildOAuthCommitServerPayload(oauthWizard, { serverName, displayName, url })
        : {
            serverName,
            displayName: displayName || serverName,
            transport: 'streamable-http' as const,
            url,
            ...(credentialRef ? { credentialRef } : {}),
            enabled: true,
          }
      try {
        const res = await postConnectorCommit({
          server: serverPayload,
          policy,
          mapping: mappingPayload,
          runSync: true,
          ...(isOAuthCommit ? { reuseStagedHistory: true } : {}),
        })
        hostRuntimeEpoch += 1
        if (res.ok && res.runtime) {
          applyHostRuntimeSnapshot(res.runtime)
        }
        state = {
          ...state,
          hostActionPending: null,
          ...(res.ok ? { oauthWizard: null } : {}),
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'Commit failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'commit' }
            : { kind: 'err', action: 'commit', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        if (res.ok) onHostLedgerMutated?.()
        return res
      } catch (err) {
        const msg = normalizeRpcErrorMessage(err)
        state = {
          ...state,
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'commit', code: 'NETWORK_ERROR' },
        }
        emit()
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },
    async syncManagedDataLive(serverName?: string): Promise<HostMutationResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      hostRuntimeEpoch += 1
      state = { ...state, hostActionPending: 'sync', hostActionError: null, hostActionMessage: null, hostActionStatus: null }
      emit()
      try {
        const res = await postConnectorSync({ ...(serverName ? { serverName } : {}), recordHistory: false })
        hostRuntimeEpoch += 1
        if (res.ok && res.runtime) {
          applyHostRuntimeSnapshot(res.runtime)
        }
        state = {
          ...state,
          hostActionPending: null,
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'Sync failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'sync' }
            : { kind: 'err', action: 'sync', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        if (res.ok) onHostLedgerMutated?.()
        return res
      } catch (err) {
        const msg = normalizeRpcErrorMessage(err)
        state = {
          ...state,
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'sync', code: 'NETWORK_ERROR' },
        }
        emit()
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },
    async saveMappingLive(): Promise<HostMutationResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      const existingBindings = Array.isArray(state.hostMapping?.bindings)
        ? state.hostMapping!.bindings as readonly HostProbeBindingView[]
        : (state.liveProbeResult?.bindings ?? [])
      hostRuntimeEpoch += 1
      state = { ...state, hostActionPending: 'mapping', hostActionError: null, hostActionMessage: null, hostActionStatus: null }
      emit()
      try {
        const res = await postConnectorMapping({
          spec: state.mapping,
          ...(existingBindings.length > 0 ? { bindings: existingBindings } : {}),
          aliases: state.aliases,
          conflictPreference: state.conflictPreference,
        })
        hostRuntimeEpoch += 1
        if (res.ok && res.runtime) {
          applyHostRuntimeSnapshot(res.runtime)
        }
        state = {
          ...state,
          hostActionPending: null,
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'Save mapping failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'mapping' }
            : { kind: 'err', action: 'mapping', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        if (res.ok) onHostLedgerMutated?.()
        return res
      } catch (err) {
        const msg = normalizeRpcErrorMessage(err)
        state = {
          ...state,
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'mapping', code: 'NETWORK_ERROR' },
        }
        emit()
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },
    async savePolicyLive(): Promise<HostMutationResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      const allowedTools: string[] = []
      const hashes: Record<string, string> = Object.create(null)
      const resourceServers = new Set<string>(state.hostPolicy?.allowedMcpResourceServers ?? [])
      for (const tool of state.hostLiveTools) {
        if (tool.readOnly && isProvablyReadOnlyToolName(tool.qualifiedName)) {
          allowedTools.push(tool.qualifiedName)
          hashes[tool.qualifiedName] = tool.liveHash
          resourceServers.add(tool.serverName)
        }
      }
      for (const tool of state.liveProbeResult?.readTools ?? []) {
        if (isProvablyReadOnlyToolName(tool.qualifiedName) && !allowedTools.includes(tool.qualifiedName)) {
          allowedTools.push(tool.qualifiedName)
          if (typeof tool.hash === 'string' && /^[0-9a-f]{64}$/.test(tool.hash)) {
            hashes[tool.qualifiedName] = tool.hash
          }
          if (state.liveProbeResult?.serverName) resourceServers.add(state.liveProbeResult.serverName)
        }
      }
      const policy: ReadonlyGuardPolicy = {
        allowedMcpTools: allowedTools,
        allowedMcpResourceServers: [...resourceServers],
        toolCatalogHashes: hashes,
        requireToolCatalogHash: true,
        maxInstructionBytes: 1,
      }
      hostRuntimeEpoch += 1
      state = { ...state, hostActionPending: 'policy', hostActionError: null, hostActionMessage: null, hostActionStatus: null }
      emit()
      try {
        const res = await postConnectorPolicy(policy)
        hostRuntimeEpoch += 1
        if (res.ok && res.runtime) {
          applyHostRuntimeSnapshot(res.runtime)
        }
        state = {
          ...state,
          hostActionPending: null,
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'Save policy failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'policy' }
            : { kind: 'err', action: 'policy', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        if (res.ok) onHostLedgerMutated?.()
        return res
      } catch (err) {
        const msg = normalizeRpcErrorMessage(err)
        state = {
          ...state,
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'policy', code: 'NETWORK_ERROR' },
        }
        emit()
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },
    ...createConnectorOAuthFlowActions({
      getPending: () => state.hostActionPending,
      getOAuthWizard: () => state.oauthWizard,
      getDraft: () => ({
        serverName: state.advancedDraft.wizardServerName ?? '',
        displayName: state.advancedDraft.wizardDisplayName ?? '',
        url: state.advancedDraft.wizardUrl ?? '',
      }),
      getWizardEpoch: () => wizardEpoch,
      bumpWizardEpoch: () => {
        wizardEpoch += 1
        return wizardEpoch
      },
      bumpRuntimeEpoch: () => { hostRuntimeEpoch += 1 },
      applyRuntime: (runtime) => applyHostRuntimeSnapshot(runtime),
      patchState: (patch) => {
        state = {
          ...state,
          ...(patch.hostActionPending !== undefined ? { hostActionPending: patch.hostActionPending } : {}),
          ...(patch.hostActionError !== undefined ? { hostActionError: patch.hostActionError } : {}),
          ...(patch.hostActionMessage !== undefined ? { hostActionMessage: patch.hostActionMessage } : {}),
          ...(patch.hostActionStatus !== undefined ? { hostActionStatus: patch.hostActionStatus } : {}),
          ...(patch.oauthWizard !== undefined ? { oauthWizard: patch.oauthWizard } : {}),
          ...(patch.liveProbeResult !== undefined ? { liveProbeResult: patch.liveProbeResult } : {}),
          ...(patch.mapping ? { mapping: patch.mapping } : {}),
        }
        emit()
      },
      normalizeError: normalizeRpcErrorMessage,
    }),
    async undoHostConnectorLive(options: { readonly revokeOAuthGrant?: boolean } = {}): Promise<HostMutationResult> {
      if (state.hostActionPending) {
        return { ok: false, code: 'ACTION_IN_FLIGHT', message: `Action "${state.hostActionPending}" is already running` }
      }
      wizardEpoch += 1
      hostRuntimeEpoch += 1
      state = { ...state, hostActionPending: 'undo', hostActionError: null, hostActionMessage: null, hostActionStatus: null }
      emit()
      try {
        const res = await postConnectorUndo(options)
        hostRuntimeEpoch += 1
        if (res.ok) {
          hydratedSessionScopes.clear()
          if (res.runtime) applyHostRuntimeSnapshot(res.runtime)
        }
        state = {
          ...state,
          hostActionPending: null,
          ...(res.ok ? { liveProbeResult: null, oauthWizard: null } : {}),
          hostActionMessage: res.ok ? (res.message ?? null) : null,
          hostActionError: res.ok ? null : (res.message ?? 'Undo failed'),
          hostActionStatus: res.ok
            ? { kind: 'ok', action: 'undo' }
            : { kind: 'err', action: 'undo', ...(res.code ? { code: res.code } : {}) },
        }
        emit()
        if (res.ok) onHostLedgerMutated?.()
        return res
      } catch (err) {
        const msg = normalizeRpcErrorMessage(err)
        state = {
          ...state,
          hostActionPending: null,
          hostActionError: msg,
          hostActionStatus: { kind: 'err', action: 'undo', code: 'NETWORK_ERROR' },
        }
        emit()
        return { ok: false, code: 'NETWORK_ERROR', message: msg }
      }
    },
    async syncSessionScopeLive(sessionId: string): Promise<HostMutationResult> {
      const sid = String(sessionId ?? '').trim()
      if (sid === '') return { ok: false, code: 'INVALID_SESSION_ID', message: 'Missing sessionId' }
      const excludedIds = sessionExclusionsBySession.get(sid)
      const excludedServers = excludedIds
        ? state.custom
          .filter((c) => c.phase === 'connected' && excludedIds.has(c.id))
          .map((c) => c.serverName)
        : state.custom
          .filter((c) => c.phase === 'connected' && !c.enabledForTurn)
          .map((c) => c.serverName)
      return postConnectorSessionScope(sid, excludedServers)
    },
    setSelectedArchetypeId(archetypeId: string | null) {
      state = { ...state, selectedArchetypeId: archetypeId }
      emit()
    },
    setHubTab(tab: ConfigHubTab) {
      const normalizedTab: ConfigHubTab = tab === 'lineage' ? 'sources' : tab
      deepLinkTargetPanelId = null
      state = { ...state, hubTab: normalizedTab, deepLinkOrigin: null }
      emit()
      if (configHubMounted && typeof boundLayout?.selectPanel === 'function') {
        try { boundLayout.selectPanel(panelIdForHubTab(normalizedTab)) } catch { /* noop */ }
      }
      api.ensureRemoteSynced()
      if (state.hostRuntimeLoaded && !state.hostActionPending && typeof fetch === 'function') {
        void api.syncHostConnectorRuntime()
      }
    },
    openOAuthForServer(serverName: string) {
      const targetName = String(serverName ?? '').trim()
      if (!targetName) return
      const srv = state.hostManagedServers.find((s) => s.serverName === targetName)
      wizardEpoch += 1
      const displayName = srv?.displayName || targetName
      const url = srv?.url || ''
      state = {
        ...state,
        advancedDraft: {
          ...state.advancedDraft,
          wizardServerName: targetName,
          wizardDisplayName: displayName,
          wizardUrl: url,
          wizardCredRef: '',
        },
        liveProbeResult: null,
        aiSecretError: null,
        hostActionError: null,
        hostActionMessage: null,
        hostActionStatus: null,
        oauthWizard: {
          step: 'staged',
          serverName: targetName,
          displayName,
          url,
          accountKey: srv?.accountKey ?? `mcp:${targetName}`,
          ...(srv?.oauth?.credentialKey ? { credentialKey: srv.oauth.credentialKey } : {}),
          ...(srv?.oauth?.clientId ? { clientId: srv.oauth.clientId } : {}),
          ...(srv?.oauth?.scope ? { scope: srv.oauth.scope } : {}),
        },
      }
      emit()
      api.openConfigBay('ai')
    },
    setAdvancedDraft(patch: Partial<AdvancedConfigDraft>) {
      const prev = state.advancedDraft
      const next = { ...prev, ...patch }
      const probeKeyChanged = (patch.wizardServerName !== undefined && patch.wizardServerName !== prev.wizardServerName)
        || (patch.wizardUrl !== undefined && patch.wizardUrl !== prev.wizardUrl)
        || (patch.wizardCredRef !== undefined && patch.wizardCredRef !== prev.wizardCredRef)
      if (probeKeyChanged) wizardEpoch += 1
      state = {
        ...state,
        advancedDraft: next,
        ...(probeKeyChanged ? { liveProbeResult: null, oauthWizard: null, aiSecretError: null } : {}),
      }
      emit()
    },
    setRulesDraft(draft: RulesConfigDraft | null) {
      state = { ...state, rulesDraft: draft }
      emit()
    },
    returnFromConfigHub(fallbackPanelId = 'deals', forceFallback = false) {
      const targetPanel = forceFallback
        ? fallbackPanelId
        : (state.deepLinkOrigin ? state.deepLinkOrigin.panelId : state.previousPanelId)
      deepLinkTargetPanelId = null
      state = { ...state, activeView: 'none', deepLinkOrigin: null, aiSecretError: null, addFormError: null }
      emit()
      if (typeof boundLayout?.selectPanel === 'function') {
        try {
          boundLayout.selectPanel(targetPanel)
        } catch {
          try { boundLayout.selectPanel(fallbackPanelId) } catch { /* noop */ }
        }
      }
    },
    openCommonIntake() {
      if (configHubMounted && typeof boundLayout?.selectPanel === 'function') {
        api.openConfigHub('sources')
        return
      }
      state = { ...state, activeView: 'common-intake' }
      emit()
      if (state.rpcStatus === 'idle' && (remoteServices.pluginManager || remoteServices.connectors)) {
        void api.syncRemoteRuntime()
      }
    },
    openConfigBay(perspective: ConfigPerspective = 'ai') {
      if (configHubMounted && typeof boundLayout?.selectPanel === 'function') {
        api.openConfigHub('advanced', perspective)
        return
      }
      state = { ...state, activeView: 'config-bay', configPerspective: perspective }
      emit()
      if (state.rpcStatus === 'idle' && (remoteServices.pluginManager || remoteServices.connectors)) {
        void api.syncRemoteRuntime()
      }
    },
    closeOverlay() {
      const onHub = isConfigPanelId(boundLayout?.panelInfo?.getSnapshot?.()?.activePanelId)
      state = { ...state, activeView: 'none', aiSecretError: null, addFormError: null }
      emit()
      if (onHub) {
        api.returnFromConfigHub()
      }
    },
    setConfigPerspective(p: ConfigPerspective) {
      state = { ...state, configPerspective: p }
      emit()
      if (state.hostRuntimeLoaded && !state.hostActionPending && typeof fetch === 'function') {
        void api.syncHostConnectorRuntime()
      }
    },
    setConfigTab(tab: ConfigTab) {
      state = { ...state, configTab: tab }
      emit()
      if (state.hostRuntimeLoaded && !state.hostActionPending && typeof fetch === 'function') {
        void api.syncHostConnectorRuntime()
      }
    },
    setOfflineMode(offline: boolean) {
      writeOfflineModePreference(offline)
      state = { ...state, offlineMode: offline }
      emit()
    },
    confirmUnit(unit: 'wan' | 'yuan') {
      unitConfirmedByUser = true
      state = {
        ...state,
        unitConfirmed: unit,
        mapping: { ...state.mapping, unit, amountMultiplierToCents: unit === 'wan' ? 1_000_000 : 100 },
      }
      emit()
    },
    setMappingUnit(unit: 'wan' | 'yuan') {
      const changed = unit !== state.mapping.unit
      state = {
        ...state,
        ...(changed ? { unitConfirmed: 'pending' as const } : {}),
        mapping: { ...state.mapping, unit, amountMultiplierToCents: unit === 'wan' ? 1_000_000 : 100 },
      }
      emit()
    },
    toggleOfficialConnect(id: string) {
      const target = state.official.find((c) => c.id === id)
      if (!target) return
      // BUG-370/371: this legacy in-memory toggle is NOT real RPC. Without a successful
      // listBundles truth (bundleStatus undefined) it would fake "connected" and bump the epoch,
      // discarding the in-flight truth. Fail closed instead.
      if (target.bundleStatus !== 'installed' && target.bundleStatus !== 'enabled') return
      officialEpoch += 1
      sourceToggleOverrides.delete(id)
      state = {
        ...state,
        official: state.official.map((c): OfficialConnectorItem => {
          if (c.id !== id) return c
          if (c.phase === 'connected') return { ...c, phase: 'disconnected', enabledForTurn: false }
          return { ...c, phase: 'connected', enabledForTurn: true, bundleStatus: c.bundleStatus === 'missing' ? 'installed' : c.bundleStatus }
        }),
      }
      emit()
    },
    toggleSourceForTurn(id: string, sessionId?: string) {
      const cur = state.official.find((c) => c.id === id) ?? state.custom.find((c) => c.id === id)
      if (!cur) return
      // BUG-414: only an active, connected source can be toggled for this turn.
      if (cur.phase !== 'connected') return
      const sid = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : null
      if (sid !== null) {
        const existing = sessionExclusionsBySession.get(sid)
        const nextSet = new Set(existing ?? [])
        const currentlyEnabled = existing ? !existing.has(id) : cur.enabledForTurn
        if (currentlyEnabled) nextSet.add(id)
        else nextSet.delete(id)
        sessionExclusionsBySession.set(sid, nextSet)
        hydratedSessionScopes.add(sid)
        emit()
        void api.syncSessionScopeLive(sid)
        return
      }
      sourceToggleOverrides.set(id, !cur.enabledForTurn)
      state = {
        ...state,
        official: state.official.map((c): OfficialConnectorItem => (c.id === id && c.phase === 'connected' ? { ...c, enabledForTurn: !c.enabledForTurn } : c)),
        custom: state.custom.map((c): CustomMcpItem => (c.id === id && c.phase === 'connected' ? { ...c, enabledForTurn: !c.enabledForTurn } : c)),
      }
      emit()
    },
    resetTurnSources(sessionId?: string) {
      const sid = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : null
      if (sid !== null) {
        sessionExclusionsBySession.set(sid, new Set())
        hydratedSessionScopes.add(sid)
        emit()
        void api.syncSessionScopeLive(sid)
        return
      }
      sourceToggleOverrides.clear()
      sessionExclusionsBySession.clear()
      state = {
        ...state,
        official: state.official.map((c): OfficialConnectorItem => (c.phase === 'connected' ? { ...c, enabledForTurn: true } : c)),
        custom: state.custom.map((c): CustomMcpItem => (c.phase === 'connected' ? { ...c, enabledForTurn: true } : c)),
      }
      emit()
    },
    confirmAlias(alias: string) {
      state = {
        ...state,
        aliases: state.aliases.map((a) => (a.alias === alias ? { ...a, confirmed: true } : a)),
      }
      emit()
    },
    setConflictPreference(pref: 'prefer-newer-verified' | 'prefer-local') {
      state = { ...state, conflictPreference: pref }
      emit()
    },
    toggleVendorBrief() {
      state = { ...state, vendorBriefVisible: !state.vendorBriefVisible }
      emit()
    },
    generateVendorReadonlyBrief: buildVendorReadonlyBrief,
    addCustomMcp(input: { serverName: string; url: string; credentialRef?: string }) {
      const serverName = input.serverName.trim()
      if (state.custom.some((c) => c.serverName === serverName)) {
        const reason = `MCP serverName 重复：${serverName}`
        state = { ...state, addFormError: reason }
        emit()
        return { ok: false, reason }
      }
      const check = generateCordisOverlayYaml({
        provider: 'deepseek',
        model: 'deepseek-chat',
        apiKeyEnv: 'DEEPSEEK_API_KEY',
        mcpRowMode: 'mcp-client',
        mcpServers: [{
          transport: 'streamable-http',
          serverName,
          url: input.url.trim(),
          ...(input.credentialRef?.trim() ? { credentialRef: input.credentialRef.trim() } : {}),
        }],
      })
      if (!check.ok) {
        state = { ...state, addFormError: check.reason }
        emit()
        return { ok: false, reason: check.reason }
      }
      const newItem: CustomMcpItem = {
        id: `custom-${input.serverName.trim()}`,
        serverName: input.serverName.trim(),
        displayName: `${input.serverName.trim()}（只读）`,
        transport: 'streamable-http',
        url: input.url.trim(),
        ...(input.credentialRef?.trim() ? { credentialRef: input.credentialRef.trim() } : {}),
        enabled: true,
        phase: 'connected',
        enabledForTurn: true,
        tools: [{ name: 'query_records', description: 'Read-only query' }],
      }
      state = { ...state, addFormError: null, custom: [...state.custom, newItem] }
      emit()
      return { ok: true }
    },
    getMappingPreviewJson: () => serializeMappingJson(state.mapping),
    getMappingDryRun: () => {
      const probeRows = state.liveProbeResult?.ok && Array.isArray(state.liveProbeResult.previewRows) && state.liveProbeResult.previewRows.length > 0
        ? state.liveProbeResult.previewRows
        : DEFAULT_SAMPLE_ROWS
      return dryRunMappingRows(state.mapping, probeRows)
    },
    getAliasPreview: (q: string) => resolveEntityAlias(q, [{ id: 'OPP-1101', name: '江北机场智慧运维一期', customer: '江北机场' }], state.aliases),
  }

  return api
}

export type ConnectorOverlayStore = ReturnType<typeof createConnectorOverlayStore>
