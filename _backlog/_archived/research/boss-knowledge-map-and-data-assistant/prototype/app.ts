import { V12_DATA } from './generated-data.ts'
import {
  detectPlaintextSecret,
  generateCordisOverlayYaml,
  generateGuardPolicyJson,
  isWriteVerbToolName,
  normalizeGuardPolicy,
  validateMcpEndpointUrl,
} from './guard-policy.ts'
import {
  autoDraftColumnMapping,
  dryRunMappingRows,
  serializeMappingJson,
} from './connector-mapping.ts'

type SchemeId = 'v1' | 'legacy'
type ScenarioId = 'standard' | 'oauth-wait' | 'paused' | 'pure-cloud'
type NavId = 'deals' | 'map' | 'rules' | 'assistant' | 'chat' | 'legacy-integrations'
type SourceCategory = 'all' | 'directory' | 'connector' | 'mcp' | 'agent'
type IntakeTabId = 'dir-office' | 'mcp-system' | 'ext-agent'
type McpSubMode = 'connect' | 'handoff'
type HandoffFormat = 'wechat' | 'vendor'
type ItTabId = 'systems' | 'mapping' | 'conflicts' | 'firewall'

type ManagedStatus = 'connected' | 'waiting-authorization' | 'quarantined' | 'disabled'

interface OfficialConnectorItem {
  readonly id: string
  readonly name: string
  readonly desc: string
  readonly installed: boolean
  enabled: boolean
}

interface ExternalSourceItem {
  readonly id: string
  readonly serverName: string
  readonly name: string
  readonly category: 'connector' | 'mcp' | 'agent'
  readonly domainId: 'collections' | 'comms' | 'pipeline'
  readonly locationLabel: string
  readonly channelLabel: string
  readonly endpointUrl: string
  readonly authMode: 'none' | 'oauth' | 'bearer-ref'
  readonly managed: boolean
  status: ManagedStatus
  syncedAt: string
  readonly summary: string
  readonly readTools: readonly string[]
  readonly blockedTools: readonly string[]
  readonly syncedTables: readonly { readonly table: string; readonly rows: number; readonly conflictNote?: string }[]
  readonly liveHash: string
}

interface SimTemplate {
  readonly id: string
  readonly label: string
  readonly category: 'mcp' | 'agent'
  readonly domainId: 'collections' | 'comms' | 'pipeline'
  readonly locationLabel: string
  readonly channelLabel: string
  readonly serverName: string
  readonly displayName: string
  readonly url: string
  readonly requiresOAuth: boolean
  readonly dcrSupported: boolean
  readonly scopes: readonly string[]
  readonly rawTools: readonly string[]
  readonly headers: readonly string[]
  readonly sampleRows: readonly Readonly<Record<string, unknown>>[]
  readonly syncedSummary: string
}

const SIM_TEMPLATES: readonly SimTemplate[] = [
  {
    id: 'sim-finance-direct',
    label: '模拟财务回款（免密直连）',
    category: 'mcp',
    domainId: 'collections',
    locationLabel: '模拟企业云端',
    channelLabel: 'MCP 只读接口',
    serverName: 'erp_finance_ro',
    displayName: '公司财务实收账',
    url: 'http://127.0.0.1:4310/mcp',
    requiresOAuth: false,
    dcrSupported: true,
    scopes: [],
    rawTools: ['list_receivables', 'get_bank_receipts', 'get_receipt_status', 'create_voucher', 'send_payment_notice'],
    headers: ['商机编号', '项目名', '客户名称', '实收金额(万元)', '阶段'],
    sampleRows: [
      { 商机编号: 'AR-2026-104', 项目名: '锦程物流调度二期', 客户名称: '锦程物流', '实收金额(万元)': '185', 阶段: '已签' },
      { 商机编号: 'AR-2026-109', 项目名: '青禾食品冷链看板', 客户名称: '青禾食品', '实收金额(万元)': '142', 阶段: '已签' },
      { 商机编号: 'AR-2026-112', 项目名: '北岸医院数据中台', 客户名称: '北岸医院', '实收金额(万元)': '96', 阶段: '已签' },
    ],
    syncedSummary: '已同步实收回款 24 笔，本地只读镜像已更新',
  },
  {
    id: 'sim-sales-oauth',
    label: '模拟销售系统（浏览器授权）',
    category: 'mcp',
    domainId: 'pipeline',
    locationLabel: '模拟企业云端',
    channelLabel: 'MCP 只读接口',
    serverName: 'sales_cloud_ro',
    displayName: '公司销售跟进系统',
    url: 'https://sales-oauth.company.example/mcp',
    requiresOAuth: true,
    dcrSupported: true,
    scopes: ['deals.read', 'quotes.read'],
    rawTools: ['list_opportunities', 'get_deal_timeline', 'get_quote_history', 'update_deal_stage', 'delete_opportunity'],
    headers: ['商机编号', '项目名称', '客户', '预计金额(万元)', '阶段'],
    sampleRows: [
      { 商机编号: 'OPP-301', 项目名称: '岚山港智慧排产', 客户: '岚山港务', '预计金额(万元)': '420', 阶段: '商务谈判' },
      { 商机编号: 'OPP-308', 项目名称: '江北机场安检升级', 客户: '江北机场', '预计金额(万元)': '280', 阶段: '方案评审' },
      { 商机编号: 'OPP-315', 项目名称: '海川新材产线监测', 客户: '海川新材', '预计金额(万元)': '165', 阶段: '初步接触' },
    ],
    syncedSummary: '已完成浏览器只读授权，同步在途商机 11 单',
  },
  {
    id: 'sim-agent-audit',
    label: '公司财务查账 Agent',
    category: 'agent',
    domainId: 'collections',
    locationLabel: '公司内网 / 外接 Agent',
    channelLabel: '外接只读 Agent',
    serverName: 'fin_audit_agent_ro',
    displayName: '财务查账专员 Agent',
    url: 'https://fin-agent.company.example/mcp',
    requiresOAuth: false,
    dcrSupported: true,
    scopes: [],
    rawTools: ['query_ar_summary', 'read_overdue_list', 'get_cash_forecast', 'post_journal_entry', 'send_wechat_notice'],
    headers: ['商机编号', '项目名', '客户名称', '金额(万元)', '阶段'],
    sampleRows: [
      { 商机编号: 'AGT-201', 项目名: '锦程物流到账核对', 客户名称: '锦程物流', '金额(万元)': '185', 阶段: '已签' },
      { 商机编号: 'AGT-202', 项目名: '青禾食品尾款追踪', 客户名称: '青禾食品', '金额(万元)': '142', 阶段: '已签' },
      { 商机编号: 'AGT-205', 项目名: '北岸医院回款进度', 客户名称: '北岸医院', '金额(万元)': '96', 阶段: '已签' },
    ],
    syncedSummary: '已过三道只读安检门，回报自动标为「外部来源 · 待核对」',
  },
]

const MINKE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M5.5 20.8C8.8 12.2 18.6 10.6 24.8 16.4C26.4 14.3 29.1 12.2 31.4 11.8C30.4 14.4 29.5 16.4 28.4 17.8C29.8 19.3 30.8 21.1 31.2 22.8C28.8 22.4 26.6 21.2 25.1 19.8C20.5 23.6 12.2 24.4 5.5 20.8Z" stroke="#3B82F6" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M13.8 19.6C16.2 17.4 19.0 17.2 20.8 18.5" stroke="#14B8A6" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="10.4" cy="18.3" r="1.25" fill="#14B8A6"/>
  <path d="M7.5 27.6C13.8 25.8 22.2 25.8 28.5 27.6" stroke="#14B8A6" stroke-width="1.8" stroke-linecap="round" opacity="0.88"/>
</svg>`

function esc(s: unknown): string {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function fmtWan(cents: number | null | undefined): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—'
  const wan = cents / 1_000_000
  return `¥${wan >= 100 ? Math.round(wan).toLocaleString('zh-CN') : wan.toFixed(1)}万`
}

function fmtBigIntYuan(cents: bigint | null): string {
  if (cents === null) return '无法识别'
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const yuan = abs / 100n
  const fen = abs % 100n
  const yuanStr = yuan.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}¥${yuanStr}${fen === 0n ? '' : `.${fen.toString().padStart(2, '0')}`}`
}

function navIcon(kind: string): string {
  const attrs = 'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'
  if (kind === 'deals') return `<svg ${attrs}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 10v10"/></svg>`
  if (kind === 'map') return `<svg ${attrs}><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`
  if (kind === 'assistant') return `<svg ${attrs}><path d="M12 3a7 7 0 0 0-7 7c0 2.7 1.5 5 3.8 6.2L8 21l4.2-2.1A7 7 0 1 0 12 3Z"/><path d="M9.5 10h.01"/><path d="M14.5 10h.01"/><path d="M9.5 13.2c.8.8 1.6 1.1 2.5 1.1s1.7-.3 2.5-1.1"/></svg>`
  if (kind === 'rules') return `<svg ${attrs}><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>`
  if (kind === 'plug') return `<svg ${attrs}><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>`
  return `<svg ${attrs}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`
}

interface OAuthFlowState {
  readonly templateId: string
  readonly displayName: string
  readonly endpointUrl: string
  step: 'discovered' | 'staged' | 'inspected'
  authorized: boolean
  noDcrMode: boolean
  publicAppId: string
  copiedCallback: boolean
}

interface AppState {
  scheme: SchemeId
  scenario: ScenarioId
  nav: NavId
  dark: boolean
  rail: boolean
  offlineMode: boolean
  lastSyncedAt: string
  filterCategory: SourceCategory
  intakeTab: IntakeTabId
  mcpSubMode: McpSubMode
  handoffFormat: HandoffFormat
  handoffTarget: 'finance' | 'sales' | 'comms'
  copiedHandoff: boolean

  // Form inputs (clean empty by default; filled by user or sim button)
  formDisplayName: string
  formEndpointUrl: string
  formServerId: string
  formCredRef: string
  formAdvancedOpen: boolean
  formTemplateId: string
  formSecretErr: string | null
  formUrlErr: string | null

  // Probe & OAuth state machine
  oauthFlow: OAuthFlowState | null
  inspectedTemplateId: string | null
  inspectedDisplayName: string
  inspectedUrl: string
  probeUnit: 'wan' | 'yuan'

  // Sources & history
  officialConnectors: OfficialConnectorItem[]
  externalSources: ExternalSourceItem[]
  historyStack: ExternalSourceItem[][]
  undoConfirmOpen: boolean
  revokeOAuthOnUndo: boolean
  selectedDetailId: string | null
  confirmRemoveId: string | null
  droppedLocalDemo: boolean
  statusToast: { text: string; showReturnBtns?: boolean } | null

  // Knowledge map & IT fold
  expandedDomains: Record<string, boolean>
  agentGateOpen: boolean
  itExpanded: boolean
  itTab: ItTabId
  itConflictPref: 'prefer-newer-verified' | 'prefer-local'
  itAliasConfirmed: boolean
  itCopiedPolicy: boolean
  legacyPerspective: 'wizard' | 'console'

  // Live DSH Chat Session state (bridging Chat <-> Data Assistant <-> Knowledge Map)
  chatMessages: ChatMessage[]
  chatDraft: string
  chatSecretWarn: string | null
  chatPlusOpen: boolean
  chatExcludedIds: string[]
  chatDriftNotice: string | null
  deepLinkFromChat: { readonly label: string } | null
}

interface ChatMessage {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly toolCard?: {
    readonly tone: 'ok' | 'warn' | 'neutral'
    readonly badge: string
    readonly title: string
    readonly body: string
    readonly dualCompare?: {
      readonly leftLabel: string
      readonly leftValue: string
      readonly leftSource: string
      readonly rightLabel: string
      readonly rightValue: string
      readonly rightSource: string
      readonly diffText: string
    }
    readonly handoffCopy?: string
    readonly cta?: { readonly label: string; readonly tab: IntakeTabId; readonly simId?: string; readonly mode?: McpSubMode }
  }
}

function makeInitialOfficial(scenario: ScenarioId): OfficialConnectorItem[] {
  return [
    { id: 'tencent-docs', name: '腾讯文档', desc: '只读同步在线报价与回款台账', installed: true, enabled: scenario === 'standard' },
    { id: 'wecom', name: '企业微信', desc: '只读同步客户沟通与群纪要', installed: false, enabled: false },
    { id: 'feishu', name: '飞书文档与纪要', desc: '只读同步在线文档与会议记录', installed: false, enabled: false },
    { id: 'dingtalk', name: '钉钉表格与审批', desc: '只读同步合同与回款单据', installed: false, enabled: false },
    { id: 'corp-mail', name: '企业邮箱', desc: '只读检索客户往来与报价邮件', installed: false, enabled: false },
  ]
}

function makeInitialSources(scenario: ScenarioId): ExternalSourceItem[] {
  if (scenario === 'standard') {
    return [
      {
        id: 'erp_finance_ro',
        serverName: 'erp_finance_ro',
        name: '公司财务实收账',
        category: 'mcp',
        domainId: 'collections',
        locationLabel: '公司财务云端',
        channelLabel: 'MCP 只读接口',
        endpointUrl: 'https://erp.company.example/mcp',
        authMode: 'bearer-ref',
        managed: true,
        status: 'connected',
        syncedAt: '今天 09:05',
        summary: '已同步实收回款 24 笔，本机已留只读镜像',
        readTools: ['list_receivables', 'get_bank_receipts', 'get_receipt_status'],
        blockedTools: ['create_voucher', 'send_payment_notice'],
        syncedTables: [
          { table: '财务实收回款流水', rows: 24, conflictNote: '锦程物流二期实收与本机计划表差 ¥12万，已并列留证' },
          { table: '发票开具状态表', rows: 18 },
        ],
        liveHash: '9f86d081',
      },
      {
        id: 'host_corp_dir',
        serverName: 'host_corp_dir',
        name: '总部客户主数据（宿主已有）',
        category: 'mcp',
        domainId: 'pipeline',
        locationLabel: '宿主全局配置',
        channelLabel: 'MCP 只读接口',
        endpointUrl: 'https://master.company.example/mcp',
        authMode: 'none',
        managed: false,
        status: 'connected',
        syncedAt: '今天 08:50',
        summary: '由宿主环境接管的只读客户目录',
        readTools: ['list_customers', 'get_account_profile'],
        blockedTools: ['update_customer'],
        syncedTables: [{ table: '标准客户名录', rows: 42 }],
        liveHash: '4b227777',
      },
    ]
  }
  if (scenario === 'oauth-wait') {
    return [
      {
        id: 'sales_cloud_ro',
        serverName: 'sales_cloud_ro',
        name: '公司销售跟进系统',
        category: 'mcp',
        domainId: 'pipeline',
        locationLabel: '公司销售云端',
        channelLabel: 'MCP 只读接口',
        endpointUrl: 'https://sales-oauth.company.example/mcp',
        authMode: 'oauth',
        managed: true,
        status: 'waiting-authorization',
        syncedAt: '尚未同步（等待浏览器登录）',
        summary: '已完成服务登记，请在浏览器完成只读登录授权后拉取样本',
        readTools: ['list_opportunities', 'get_deal_timeline', 'get_quote_history'],
        blockedTools: ['update_deal_stage', 'delete_opportunity'],
        syncedTables: [],
        liveHash: 'pending00',
      },
    ]
  }
  if (scenario === 'paused') {
    return [
      {
        id: 'erp_finance_ro',
        serverName: 'erp_finance_ro',
        name: '公司财务实收账',
        category: 'mcp',
        domainId: 'collections',
        locationLabel: '公司财务云端',
        channelLabel: 'MCP 只读接口',
        endpointUrl: 'https://erp.company.example/mcp',
        authMode: 'bearer-ref',
        managed: true,
        status: 'quarantined',
        syncedAt: '昨天 19:40（已暂停）',
        summary: '远端接口定义发生变化，已自动暂停同步并保留本机镜像兜底',
        readTools: ['list_receivables', 'get_bank_receipts', 'get_receipt_status'],
        blockedTools: ['create_voucher', 'send_payment_notice'],
        syncedTables: [{ table: '财务实收回款流水（上次镜像）', rows: 24 }],
        liveHash: 'd9e4f1a2',
      },
    ]
  }
  return []
}

function buildKnowledgeDomains(state: AppState) {
  const hasLocal = state.scenario !== 'pure-cloud' || state.droppedLocalDemo
  const files = hasLocal ? V12_DATA.files : []
  const byLabel = (labels: readonly string[]) => files.filter((f) => labels.includes(f.label))
  const docs = files.filter((f) => f.kind === 'doc')
  const snapshotsAndRules = files.filter((f) => f.kind === 'snapshot' || f.kind === 'rule' || f.label === '历史项目')
  const isEmpty = !hasLocal && state.externalSources.filter((s) => s.status === 'connected').length === 0

  const findExt = (domainId: 'collections' | 'comms' | 'pipeline') =>
    state.externalSources.find((s) => s.domainId === domainId && s.status !== 'disabled') ?? null

  const collectionsExt = findExt('collections')
  const commsExt = findExt('comms')
  const pipelineExt = findExt('pipeline')
  const tencentOn = state.officialConnectors.some((c) => c.id === 'tencent-docs' && c.enabled)

  // Note: Knowledge Map (deals-ledger) strictly obeys 21-term BOSS_BANNED_JARGON (no "MCP" or "CRM").
  const domains = [
    {
      id: 'target-signed',
      icon: '🎯',
      title: '目标与签单账',
      helpsWith: '回答「钱够不够、还差多少缺口」',
      sourceBadge: hasLocal ? '📍 工作区资料目录' : '尚未接入',
      status: hasLocal ? 'full' : 'missing',
      statusText: hasLocal ? '已看清' : '待接入',
      seenText: hasLocal
        ? `已读《目标》《合同》2 张表：本季目标 ${fmtWan(V12_DATA.overview.targetCents)}，已签 ${fmtWan(V12_DATA.overview.signedCents)}。`
        : '尚未读到季度目标与已签合同，可放入资料目录或通过数据助手接通外部系统。',
      gapText: hasLocal ? null : '缺少目标与合同底数，暂无法计算本季缺口。',
      files: byLabel(['目标', '合同']),
      targetTab: 'dir-office' as IntakeTabId,
    },
    {
      id: 'pipeline',
      icon: '💼',
      title: '在途商机与报价盘',
      helpsWith: '回答「哪单要拍板、这笔报价能不能接」',
      sourceBadge: pipelineExt?.status === 'connected'
        ? `📍 ${pipelineExt.locationLabel} · 外部只读同步`
        : (hasLocal ? '📍 工作区资料目录' : '尚未接入'),
      status: (hasLocal || pipelineExt?.status === 'connected') ? 'full' : (pipelineExt?.status === 'waiting-authorization' ? 'partial' : 'missing'),
      statusText: (hasLocal || pipelineExt?.status === 'connected')
        ? '已看清'
        : (pipelineExt?.status === 'waiting-authorization' ? '待浏览器授权' : '待接入'),
      seenText: [
        hasLocal ? `已读《商机表》《报价单》2 张表，盯住 ${V12_DATA.deals.length} 单生意。` : '',
        pipelineExt?.status === 'connected' ? `已连外部「${pipelineExt.name}」：${pipelineExt.summary}。` : '',
      ].filter(Boolean).join(' ') || '暂无商机与报价数据，去数据助手连上公司销售系统即可看清。',
      gapText: pipelineExt?.status === 'waiting-authorization'
        ? '销售系统已完成登记，还差最后一步浏览器授权登录即可同步。'
        : ((hasLocal || pipelineExt?.status === 'connected') ? null : '可通过数据助手接通外部销售系统，或放入本地商机表。'),
      files: byLabel(['商机表', '报价单']),
      targetTab: 'mcp-system' as IntakeTabId,
    },
    {
      id: 'collections',
      icon: '💰',
      title: '回款与实收账',
      helpsWith: '回答「谁拖着没付钱、下月现金压不压手」',
      sourceBadge: collectionsExt
        ? `📍 ${collectionsExt.locationLabel} · 外部只读同步`
        : (tencentOn ? '📍 腾讯文档在线表' : (hasLocal ? '📍 仅本机回款计划' : '尚未接入')),
      status: collectionsExt?.status === 'quarantined'
        ? 'paused'
        : (collectionsExt?.status === 'connected'
          ? 'full'
          : (hasLocal || tencentOn ? 'partial' : 'missing')),
      statusText: collectionsExt?.status === 'quarantined'
        ? '安全暂停'
        : (collectionsExt?.status === 'connected'
          ? '已看清'
          : (hasLocal || tencentOn ? '半亮 · 缺财务实收' : '待接入')),
      seenText: [
        hasLocal ? `已读《回款计划》1 张表，识别逾期应收 ${fmtWan(V12_DATA.overview.overdueCents)}。` : '',
        tencentOn ? '已连腾讯文档在线台账（只读）。' : '',
        collectionsExt?.status === 'connected' ? `已连外部「${collectionsExt.name}」：${collectionsExt.summary}。` : '',
        collectionsExt?.status === 'quarantined' ? `外部「${collectionsExt.name}」已自动暂停，目前先由本地只读镜像与回款计划兜底。` : '',
      ].filter(Boolean).join(' ') || '尚未看到回款计划或财务实收流水。',
      gapText: collectionsExt?.status === 'quarantined'
        ? '外部财务系统接口发生变动，为保安全已暂停拉取，不影响原表；请去数据助手交给 IT 核对恢复。'
        : (collectionsExt?.status === 'connected'
          ? null
          : '目前只能看到计划收款日，未连财务实收流水，到账核对需手工确认。'),
      files: byLabel(['回款计划']),
      targetTab: 'mcp-system' as IntakeTabId,
    },
    {
      id: 'comms',
      icon: '💬',
      title: '客户往来与风险信号',
      helpsWith: '回答「谁在比价、关键人失联没、销售有没有画饼」',
      sourceBadge: commsExt?.status === 'connected'
        ? `📍 ${commsExt.locationLabel} · 外部只读同步`
        : (hasLocal ? '📍 本机纪要摘录' : '尚未接入'),
      status: commsExt?.status === 'connected' ? 'full' : (hasLocal ? 'partial' : 'missing'),
      statusText: commsExt?.status === 'connected' ? '已看清' : (hasLocal ? '半亮 · 未连邮箱/群' : '待接入'),
      seenText: [
        hasLocal ? `已读《互动态》《信号》及 ${docs.length} 份纪要、邮件与电话摘录。` : '',
        commsExt?.status === 'connected' ? `已连外部「${commsExt.name}」：${commsExt.summary}。` : '',
      ].filter(Boolean).join(' ') || '尚未读到客户沟通纪要或邮件摘录。',
      gapText: commsExt?.status === 'connected'
        ? null
        : '未连接外部邮箱或办公沟通工具，新发生的客户比价需手工放入纪要。',
      files: [...byLabel(['互动态', '信号']), ...docs],
      targetTab: 'dir-office' as IntakeTabId,
    },
    {
      id: 'history-rules',
      icon: '🧭',
      title: '历史参照与周度变化',
      helpsWith: '回答「报价比老项目偏低多少、这周比上周变了啥」',
      sourceBadge: hasLocal ? '📍 工作区资料目录' : '随包默认规矩',
      status: hasLocal ? 'full' : 'missing',
      statusText: hasLocal ? '已看清' : '待积累',
      seenText: hasLocal
        ? `已读《历史项目》参照表、上周对照快照与本公司生意规矩，共 ${snapshotsAndRules.length} 份。`
        : '随包已内置 7 类生意默认规矩；放入历史项目表后即可自动对比偏差。',
      gapText: null,
      files: snapshotsAndRules,
      targetTab: 'dir-office' as IntakeTabId,
      span2: true,
    },
  ]

  const fullCount = domains.filter((d) => d.status === 'full').length
  const score = domains.reduce((acc, d) => acc + (d.status === 'full' ? 1 : (d.status === 'partial' || d.status === 'paused' ? 0.5 : 0)), 0)
  const pct = Math.round((score / domains.length) * 100)
  const gapCount = domains.filter((d) => d.status === 'partial' || d.status === 'missing').length
  const pausedCount = domains.filter((d) => d.status === 'paused').length

  return { domains, fullCount, score, pct, gapCount, pausedCount, isEmpty, hasLocal, files }
}

function buildWechatHandoff(target: 'finance' | 'sales' | 'comms'): string {
  const map = {
    finance: { name: '财务回款系统（ERP）', sample: 'https://erp.company.example/mcp' },
    sales: { name: '销售跟进系统（CRM）', sample: 'https://crm.company.example/mcp' },
    comms: { name: '企业邮箱与纪要系统', sample: 'https://mail-ro.company.example/mcp' },
  }[target]
  return [
    `麻烦帮我把公司外面的「${map.name}」给生意管家开一个【只读】数据通道（支持标准 MCP 只读接口或 Data Connector），只用来查账和看进度，绝不改写原系统。`,
    '',
    '三个要求：',
    '1. 只开查询/读取权限，关闭全部修改、删除、审批、发消息与外发导出权限；',
    '2. 不要把明文密码发我微信，优先开启企业浏览器授权登录，或单独配本机只读口令变量；',
    `3. 开好后把只读接口地址（如 ${map.sample}）发我，我在「数据助手 → 公司业务系统」里试拉 3 条样本核对金额单位就行。`,
  ].join('\n')
}

function buildVendorSpec(): string {
  return [
    '【致软件商 / IT 的只读接口需求清单】',
    '1. 接入方式：标准只读 MCP 接口（或企业官方只读 Data Connector），HTTPS 端点；',
    '2. 权限范围：严格只读（仅暴露列表/详情查询能力，不暴露写、删、审批、发信、外发导出操作）；',
    '3. 认证方式：优先浏览器只读授权，其次使用只读口令环境变量，不接受明文密钥硬编码；',
    '4. 金额规范：明确标注人民币「元」或「万元」，避免混合单位或外币未标明。',
  ].join('\n')
}

export function mountV12Prototype(root: HTMLElement | null): void {
  if (!root) return

  const state: AppState = {
    scheme: 'v1',
    scenario: 'standard',
    nav: 'assistant',
    dark: true,
    rail: false,
    offlineMode: false,
    lastSyncedAt: '今天 09:05',
    filterCategory: 'all',
    intakeTab: 'mcp-system',
    mcpSubMode: 'connect',
    handoffFormat: 'wechat',
    handoffTarget: 'finance',
    copiedHandoff: false,

    formDisplayName: '',
    formEndpointUrl: '',
    formServerId: '',
    formCredRef: '',
    formAdvancedOpen: false,
    formTemplateId: 'sim-finance-direct',
    formSecretErr: null,
    formUrlErr: null,

    oauthFlow: null,
    inspectedTemplateId: null,
    inspectedDisplayName: '',
    inspectedUrl: '',
    probeUnit: 'wan',

    officialConnectors: makeInitialOfficial('standard'),
    externalSources: makeInitialSources('standard'),
    historyStack: [],
    undoConfirmOpen: false,
    revokeOAuthOnUndo: false,
    selectedDetailId: null,
    confirmRemoveId: null,
    droppedLocalDemo: false,
    statusToast: null,

    expandedDomains: {},
    agentGateOpen: false,
    itExpanded: false,
    itTab: 'systems',
    itConflictPref: 'prefer-newer-verified',
    itAliasConfirmed: false,
    itCopiedPolicy: false,
    legacyPerspective: 'wizard',

    chatMessages: [
      {
        id: 'seed-1',
        role: 'assistant',
        text: '老板，我已切到「锦程物流」上下文。当前会话与「数据助手」实时联动——点左下角「+」可随时勾选或排除本轮参考的外部源头，或者直接点下方快捷问题体验对话与数据助手的双向闭环。',
      },
    ],
    chatDraft: '',
    chatSecretWarn: null,
    chatPlusOpen: false,
    chatExcludedIds: [],
    chatDriftNotice: null,
    deepLinkFromChat: null,
  }

  function applyTheme() {
    if (state.dark) document.body.setAttribute('data-ds-dark-theme', '')
    else document.body.removeAttribute('data-ds-dark-theme')
  }

  function pushHistory() {
    state.historyStack = [
      ...state.historyStack,
      state.externalSources.map((s) => ({ ...s })),
    ]
  }

  function getTemplate(id: string): SimTemplate {
    return SIM_TEMPLATES.find((t) => t.id === id) ?? SIM_TEMPLATES[0]!
  }

  function renderSidebar(km: ReturnType<typeof buildKnowledgeDomains>): string {
    const hasPaused = state.externalSources.some((s) => s.status === 'quarantined')
    const hasAuthWait = state.externalSources.some((s) => s.status === 'waiting-authorization')
    const dotTone: 'danger' | 'warn' | undefined = hasPaused ? 'danger' : (hasAuthWait ? 'warn' : undefined)

    const navItems: Array<{ id: NavId; label: string; icon: string; badge?: string; dot?: 'warn' | 'danger' }> =
      state.scheme === 'v1'
        ? [
          { id: 'deals', label: '眼前生意', icon: 'deals', badge: `${V12_DATA.deals.length}` },
          { id: 'map', label: '知识地图', icon: 'map', badge: `${km.pct}%` },
          { id: 'rules', label: '生意规矩', icon: 'rules' },
          { id: 'assistant', label: '数据助手', icon: 'assistant', ...(dotTone ? { dot: dotTone } : {}) },
        ]
        : [
          { id: 'deals', label: '眼前生意', icon: 'deals', badge: `${V12_DATA.deals.length}` },
          { id: 'map', label: '资料账本', icon: 'map', badge: `${km.files.length}` },
          { id: 'rules', label: '生意规矩', icon: 'rules' },
          { id: 'legacy-integrations', label: '接入与高级', icon: 'plug', ...(dotTone ? { dot: dotTone } : {}) },
        ]

    // Production sidebar stays clean: NO version number badge on brand header.
    return `
      <aside class="sidebar${state.rail ? ' is-rail' : ''}" data-testid="sidebar-nav">
        <div class="sb-brand">
          ${MINKE_SVG}
          <span class="sb-brand-name">Minke 生意管家</span>
        </div>
        <nav class="sb-nav" data-testid="sidebar-panellist">
          ${navItems.map((item) => `
            <button
              type="button"
              class="sb-nav-row${state.nav === item.id ? ' is-active' : ''}"
              data-action="nav"
              data-nav="${item.id}"
              data-testid="nav-${item.id}"
              title="${esc(item.label)}"
            >
              <span class="sb-nav-icon">${navIcon(item.icon)}</span>
              <span class="sb-nav-label">${esc(item.label)}</span>
              ${item.dot ? `<span class="sb-nav-dot is-${item.dot}" aria-hidden="true"></span>` : ''}
              ${item.badge ? `<span class="sb-nav-badge">${esc(item.badge)}</span>` : ''}
            </button>
          `).join('')}
        </nav>
        ${state.scheme === 'v1' ? `
          <div class="sb-divider"></div>
          <div class="sb-section-label">最近对话（DSH 会话联动）</div>
          <nav class="sb-nav" data-testid="sidebar-sessions">
            <button
              type="button"
              class="sb-nav-row${state.nav === 'chat' ? ' is-active' : ''}"
              data-action="nav"
              data-nav="chat"
              data-testid="nav-chat"
              title="锦程物流回款与报价核查"
            >
              <span class="sb-nav-icon">💬</span>
              <span class="sb-nav-label">锦程物流回款核查</span>
              ${state.chatDriftNotice ? '<span class="sb-nav-dot is-ok" aria-hidden="true"></span>' : ''}
            </button>
          </nav>
        ` : ''}
        <div class="sb-foot">
          <div class="sb-foot-pill" title="全部读取均受只读护盾保护，绝不改动原始业务系统">
            <span class="sb-nav-icon">${navIcon('lock')}</span>
            <span class="sb-foot-text">只读护盾 · 绝不写回</span>
          </div>
        </div>
      </aside>
    `
  }

  function renderInspectionCard(): string {
    if (!state.inspectedTemplateId) return ''
    const tpl = getTemplate(state.inspectedTemplateId)
    const readTools = tpl.rawTools.filter((t) => !isWriteVerbToolName(t))
    const blockedTools = tpl.rawTools.filter((t) => isWriteVerbToolName(t))
    const drafted = {
      ...autoDraftColumnMapping(tpl.headers, { sourceId: tpl.serverName, sourceLabel: state.inspectedDisplayName || tpl.displayName }),
      unit: state.probeUnit,
    }
    const dryRun = dryRunMappingRows(drafted, tpl.sampleRows)

    return `
      <div class="inspection-card" data-testid="assistant-inspection-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <strong>📋 外部源头验货单：${esc(state.inspectedDisplayName || tpl.displayName)}</strong>
            <div class="subtle">${esc(tpl.locationLabel)} · ${esc(tpl.channelLabel)} · ${esc(state.inspectedUrl)}</div>
          </div>
          <span class="badge badge-ok">只读核验通过</span>
        </div>

        <div class="inspection-check">
          <span>🛡️</span>
          <div>
            仅开放 <strong>${readTools.length} 项只读查账</strong>，自动上锁拦截 <strong>${blockedTools.length} 项改账/发消息操作</strong>；接通后在本地留存受控只读镜像，原系统纹丝不动。
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <span style="font-size:13px;font-weight:600">核对 3 条远端样本，确认金额单位（防万元/元错位）：</span>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-sm${state.probeUnit === 'wan' ? ' btn-primary' : ''}" data-action="probe-unit" data-unit="wan" data-testid="probe-unit-wan">源头是「万元」</button>
              <button type="button" class="btn btn-sm${state.probeUnit === 'yuan' ? ' btn-primary' : ''}" data-action="probe-unit" data-unit="yuan" data-testid="probe-unit-yuan">切「元」对照</button>
            </div>
          </div>

          ${dryRun.unitAlert ? `
            <div class="inspection-check is-danger" style="margin-bottom:8px" data-testid="boss-unit-alert">
              <span>⚠️</span>
              <div>
                <strong>金额单位疑似错位（差一万倍）</strong>：远端数字按「元」折算只有几百块，已先拦截入账，请切回「万元」核对无误后再接通。
              </div>
            </div>
          ` : `
            <div class="inspection-check" style="margin-bottom:8px">
              <span>✅</span>
              <div>按「${state.probeUnit === 'wan' ? '万元' : '元'}」折算量级正常，未发现多零少零。</div>
            </div>
          `}

          <div class="sample-table-wrap">
            <table class="sample-table">
              <thead>
                <tr><th>编号</th><th>客户</th><th>事项</th><th>外部原值</th><th>管家入账金额</th></tr>
              </thead>
              <tbody>
                ${dryRun.previewRows.map((r) => `
                  <tr>
                    <td class="tabular">${esc(r.id || '—')}</td>
                    <td>${esc(r.customer || '—')}</td>
                    <td>${esc(r.name || '—')}</td>
                    <td class="tabular">${esc(r.rawAmount || '—')}</td>
                    <td class="tabular" style="font-weight:600">${esc(fmtBigIntYuan(r.amountCents))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span class="subtle">接通后可随时在上方清单暂停或断开并清理本地镜像。</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-sm" data-action="clear-probe">取消</button>
            <button
              type="button"
              class="btn btn-primary"
              data-action="commit-assistant"
              data-testid="assistant-commit-btn"
              ${dryRun.unitAlert ? 'disabled' : ''}
            >确认接通并同步</button>
          </div>
        </div>
      </div>
    `
  }

  function renderOAuthStepper(): string {
    const flow = state.oauthFlow
    if (!flow) return ''
    const tpl = getTemplate(flow.templateId)
    const activeNum = flow.step === 'discovered' ? 1 : (flow.step === 'staged' ? 2 : 3)
    const callbackUri = 'http://127.0.0.1:57226/deals-butler/oauth/callback'

    return `
      <div class="oauth-slot-box" data-testid="oauth-flow-box">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>🔐 浏览器只读授权：${esc(flow.displayName)}</strong>
          <span class="badge ${flow.authorized ? 'badge-ok' : 'badge-warn'}">
            ${flow.step === 'discovered' ? '需要浏览器登录' : (flow.authorized ? '已获只读授权' : '等待浏览器确认')}
          </span>
        </div>

        <ol class="oauth-stepper" data-testid="oauth-stepper">
          <li class="oauth-step${activeNum === 1 ? ' is-current' : (activeNum > 1 ? ' is-done' : '')}">1. 确认只读权限范围</li>
          <li class="oauth-step${activeNum === 2 ? ' is-current' : (activeNum > 2 ? ' is-done' : '')}">2. 在浏览器完成登录</li>
          <li class="oauth-step${activeNum === 3 ? ' is-current' : ''}">3. 抽 3 条真账验货</li>
        </ol>

        ${flow.step === 'discovered' ? `
          <p class="muted" style="margin:0;font-size:12.5px">
            检测到该外部系统要求通过企业浏览器账号授权（无需在本软件输入密码）。请求只读范围：<strong>${esc(tpl.scopes.join('、') || '只读查询')}</strong>。
          </p>
          <div>
            <button type="button" class="btn btn-sm btn-ghost" style="padding-left:0" data-action="toggle-oauth-nodcr">
              ${flow.noDcrMode ? '收起企业后台预登记项 ▲' : '企业后台未开自动注册？展开回调地址与公开应用编号 ▾'}
            </button>
            ${flow.noDcrMode ? `
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px" data-testid="oauth-nodcr-box">
                <div style="display:flex;gap:8px;align-items:center">
                  <input type="text" class="mcp-simple-input mono" readonly value="${esc(callbackUri)}" />
                  <button type="button" class="btn btn-sm" data-action="copy-oauth-cb">${flow.copiedCallback ? '已复制 ✓' : '复制回调地址'}</button>
                </div>
                <input
                  id="oauth-appid-input"
                  type="text"
                  class="mcp-simple-input"
                  value="${esc(flow.publicAppId)}"
                  placeholder="填入企业应用后台的公开应用编号（切勿填密钥）"
                />
              </div>
            ` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-action="oauth-stage"
              data-testid="oauth-stage-btn"
              ${flow.noDcrMode && flow.publicAppId.trim() === '' ? 'disabled' : ''}
            >1. 登记服务并去浏览器授权 →</button>
            <button type="button" class="btn btn-sm" data-action="clear-probe">取消</button>
          </div>
        ` : flow.step === 'staged' ? `
          <div style="padding:12px;border-radius:9px;background:var(--bg-card);border:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <strong>企业账号授权通道（${esc(tpl.locationLabel)}）</strong>
              <div class="subtle">${flow.authorized ? '浏览器已确认只读授权，可以拉取样本验货了。' : '点击右侧按钮在浏览器完成只读确认，页面会自动检测到授权完成。'}</div>
            </div>
            ${flow.authorized
              ? `<span class="badge badge-ok">已授权 ✓</span>`
              : `<button type="button" class="btn btn-primary btn-sm" data-action="oauth-complete-login" data-testid="oauth-complete-login-btn">在浏览器确认只读授权</button>`}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button
              type="button"
              class="btn ${flow.authorized ? 'btn-primary' : ''} btn-sm"
              data-action="oauth-inspect"
              data-testid="oauth-inspect-btn"
              ${flow.authorized ? '' : 'disabled'}
            >3. 拉取工具与 3 条样本验货 →</button>
            <button type="button" class="btn btn-sm" data-action="clear-probe">取消</button>
          </div>
        ` : ''}
      </div>
    `
  }

  function renderItTabsContent(): string {
    const first = state.externalSources[0]
    const hasQuarantined = state.externalSources.some((s) => s.status === 'quarantined')
    const policy = normalizeGuardPolicy({
      version: 1,
      defaultAction: 'deny',
      servers: {
        erp_finance_ro: {
          serverName: 'erp_finance_ro',
          allowedTools: ['list_receivables', 'get_bank_receipts', 'get_receipt_status'],
          toolCatalogHash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
          quarantined: hasQuarantined,
        },
      },
    })
    const policyJson = generateGuardPolicyJson(policy)
    const overlayRes = generateCordisOverlayYaml({
      provider: 'deepseek',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      mcpServers: [{ serverName: 'erp_finance_ro', transport: 'streamable-http', url: 'https://erp.company.example/mcp', credentialRef: 'ERP_RO_TOKEN' }],
    })
    const overlayYaml = overlayRes.ok ? overlayRes.yaml : overlayRes.reason
    const tpl = SIM_TEMPLATES[0]!
    const mappingSpec = {
      ...autoDraftColumnMapping(tpl.headers, { sourceId: tpl.serverName, sourceLabel: tpl.displayName }),
      unit: state.probeUnit,
    }
    const mappingJson = serializeMappingJson(mappingSpec)

    const redTeamCases = [
      { title: '写操作动词拦截（create_voucher / delete / send_email）', kind: '真引擎', pass: true },
      { title: '明文密钥拦截（detectPlaintextSecret / URL 凭据检查）', kind: '真引擎', pass: true },
      { title: '10,000× 万元/元金额单位错配阻断', kind: '真引擎', pass: true },
      { title: 'Rug-Pull 工具签名漂移自动隔离（toolCatalogHash）', kind: '真引擎', pass: true },
      { title: '外发分享 / 导出（share / export）静默收口', kind: '真引擎', pass: true },
      { title: '非信任远端数据隔离包裹与子代理防越权', kind: '策略演练', pass: true },
    ]

    return `
      <div class="it-tabs" role="tablist">
        ${([
          ['systems', '底层传输与自定义 MCP'],
          ['mapping', 'L0 字段与 10,000× 单位映射'],
          ['conflicts', '跨源仲裁与实体别名'],
          ['firewall', '只读防火墙与 6 项红队自检'],
        ] as const).map(([id, label]) => `
          <button type="button" class="btn btn-sm${state.itTab === id ? ' btn-primary' : ''}" data-action="it-tab" data-it-tab="${id}">${label}</button>
        `).join('')}
      </div>

      ${state.itTab === 'systems' ? `
        <div class="it-grid">
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">
              <strong>已托管 Streamable-HTTP MCP 服务</strong>
              <span class="badge badge-ok">DSH RPC 在线</span>
            </div>
            ${state.externalSources.length === 0
              ? '<p class="muted" style="margin:6px 0 0">当前无已登记的自定义 MCP 服务。</p>'
              : state.externalSources.map((s) => `
                <div class="it-row">
                  <div>
                    <strong class="mono">${esc(s.serverName)}</strong>
                    <span class="badge" style="margin-left:6px">${s.managed ? '管家托管' : '宿主接管'}</span>
                    <div class="subtle mono">streamable-http · ${esc(s.endpointUrl)} · #${esc(s.liveHash)}</div>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center">
                    <span class="badge ${s.status === 'quarantined' ? 'badge-danger' : (s.status === 'connected' ? 'badge-ok' : 'badge-warn')}">
                      ${s.status === 'quarantined' ? '工具签名漂移已隔离' : s.status}
                    </span>
                    ${s.status === 'quarantined' ? `<button type="button" class="btn btn-primary btn-sm" data-action="it-repin" data-id="${esc(s.id)}" data-testid="it-repin-btn">重锁指纹恢复</button>` : ''}
                  </div>
                </div>
              `).join('')}
          </div>
          <div class="card">
            <strong>DSH 0.3.0-rc.4 Overlay YAML 导出</strong>
            <pre class="code-pre">${esc(overlayYaml)}</pre>
          </div>
        </div>
      ` : state.itTab === 'mapping' ? `
        <div class="it-grid">
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <strong>L0 规范字段与单位映射</strong>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-sm${state.probeUnit === 'wan' ? ' btn-primary' : ''}" data-action="probe-unit" data-unit="wan">万元</button>
                <button type="button" class="btn btn-sm${state.probeUnit === 'yuan' ? ' btn-primary' : ''}" data-action="probe-unit" data-unit="yuan">元</button>
                <button type="button" class="btn btn-primary btn-sm" data-action="it-save-mapping">保存映射生效</button>
              </div>
            </div>
            <table class="file-table">
              <thead><tr><th>规范字段</th><th>源表列</th><th>状态</th></tr></thead>
              <tbody>
                ${Object.values(mappingSpec.fields).map((f) => `
                  <tr>
                    <td>${esc(f.canonicalLabel)}</td>
                    <td class="mono">${esc(f.sourceColumn ?? '—')}</td>
                    <td><span class="badge ${f.status === 'mapped' ? 'badge-ok' : 'badge-warn'}">${f.status === 'mapped' ? '已映射' : '未映射'}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="card">
            <strong>数据源映射 JSON（数据源映射.json）</strong>
            <pre class="code-pre">${esc(mappingJson)}</pre>
          </div>
        </div>
      ` : state.itTab === 'conflicts' ? `
        <div class="it-grid">
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              <strong>跨源仲裁口径（不覆写本机原表）</strong>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-sm${state.itConflictPref === 'prefer-newer-verified' ? ' btn-primary' : ''}" data-action="it-conflict-pref" data-pref="prefer-newer-verified">优先新同步源</button>
                <button type="button" class="btn btn-sm${state.itConflictPref === 'prefer-local' ? ' btn-primary' : ''}" data-action="it-conflict-pref" data-pref="prefer-local">优先本机原表</button>
              </div>
            </div>
            <div class="subtle">示例冲突：锦程物流二期 · 本机回款计划 ¥197万 vs 外部财务实收 ¥185万 → 当前按「${state.itConflictPref === 'prefer-newer-verified' ? '优先新同步源（并列留证）' : '优先本机原表（并列留证）'}」展示。</div>
          </div>
          <div class="card">
            <strong>实体别名确认</strong>
            <div class="it-row">
              <span>「岚山港务集团」 → <span class="mono">OPP-001（岚山港）</span></span>
              ${state.itAliasConfirmed
                ? '<span class="badge badge-ok">已确认</span>'
                : '<button type="button" class="btn btn-primary btn-sm" data-action="it-confirm-alias">确认映射</button>'}
            </div>
          </div>
        </div>
      ` : `
        <div class="it-grid">
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <strong>只读防火墙逐工具策略（#${esc(first?.liveHash ?? '9f86d081')}）</strong>
              <button type="button" class="btn btn-sm" data-action="it-copy-policy">${state.itCopiedPolicy ? '已复制 JSON ✓' : '复制 policy.json'}</button>
            </div>
            ${['list_receivables', 'get_bank_receipts', 'create_voucher', 'send_payment_notice'].map((tool) => {
              const blocked = isWriteVerbToolName(tool)
              const drifted = hasQuarantined && tool === 'get_bank_receipts'
              return `
                <div class="it-row">
                  <span class="mono">mcp__erp_finance_ro__${tool}</span>
                  <span class="badge ${drifted ? 'badge-danger' : (blocked ? 'badge-danger' : 'badge-ok')}">
                    ${drifted ? '签名漂移隔离' : (blocked ? '写操作硬拦' : '只读放行')}
                  </span>
                </div>
              `
            }).join('')}
            <pre class="code-pre">${esc(policyJson)}</pre>
          </div>
          <div class="card">
            <strong>红队安全自检（6/6 PASS）</strong>
            ${redTeamCases.map((c) => `
              <div class="it-row">
                <span>${esc(c.title)}</span>
                <div style="display:flex;gap:5px">
                  <span class="badge ${c.kind === '真引擎' ? 'badge-ok' : 'badge-warn'}">${c.kind}</span>
                  <span class="badge badge-ok">PASS</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `}
    `
  }

  function renderSourceDetailDrawer(): string {
    if (!state.selectedDetailId) return ''
    const src = state.externalSources.find((s) => s.id === state.selectedDetailId)
    if (!src) return ''
    const isConfirmingRemove = state.confirmRemoveId === src.id

    return `
      <div class="drawer-backdrop" data-action="close-detail-backdrop" data-testid="source-detail-backdrop">
        <aside class="drawer-panel" role="dialog" aria-modal="true" aria-label="${esc(src.name)} 详情" data-testid="source-detail-drawer">
          <div class="drawer-head">
            <div>
              <strong style="font-size:15.5px">${esc(src.name)}</strong>
              <div class="subtle">${esc(src.locationLabel)} · ${esc(src.channelLabel)}</div>
            </div>
            <button type="button" class="btn btn-sm" data-action="close-detail" data-testid="close-detail-btn">关闭</button>
          </div>
          <div class="drawer-body">
            <div class="card" style="padding:14px 16px">
              <div class="kv-list">
                <div class="kv-row"><span class="kv-key">运行状态</span><span class="kv-val"><span class="badge ${src.status === 'connected' ? 'badge-ok' : (src.status === 'quarantined' ? 'badge-danger' : 'badge-warn')}">${src.status === 'connected' ? '只读同步中' : (src.status === 'waiting-authorization' ? '待浏览器授权' : (src.status === 'quarantined' ? '安全暂停' : '已停用'))}</span></span></div>
                <div class="kv-row"><span class="kv-key">外部源头地址</span><span class="kv-val">${esc(src.endpointUrl)}</span></div>
                <div class="kv-row"><span class="kv-key">管理归属</span><span class="kv-val">${src.managed ? '由数据助手托管' : '宿主环境已有连接（只读接管）'}</span></div>
                <div class="kv-row"><span class="kv-key">认证方式</span><span class="kv-val">${src.authMode === 'oauth' ? '企业浏览器授权' : (src.authMode === 'bearer-ref' ? '本机只读口令变量' : '免鉴权只读')}</span></div>
                <div class="kv-row"><span class="kv-key">最近同步</span><span class="kv-val">${esc(src.syncedAt)}</span></div>
              </div>
            </div>

            <div class="card" style="padding:14px 16px">
              <strong style="font-size:13.5px">🛡️ 只读安全锁明细</strong>
              <div class="subtle" style="margin-top:6px">允许只读查询（${src.readTools.length} 项）：${esc(src.readTools.join('、'))}</div>
              <div style="margin-top:6px;font-size:12.5px;color:var(--danger)">已上锁拦截的写操作（${src.blockedTools.length} 项）：${esc(src.blockedTools.join('、'))}</div>
            </div>

            <div class="card" style="padding:14px 16px">
              <strong style="font-size:13.5px">📊 已拉取到本地只读镜像的数据</strong>
              ${src.syncedTables.length === 0
                ? '<p class="muted" style="margin:6px 0 0;font-size:12.5px">尚未完成首次同步。</p>'
                : src.syncedTables.map((t) => `
                  <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px">
                    <div style="display:flex;justify-content:space-between">
                      <strong>${esc(t.table)}</strong>
                      <span class="tabular muted">${t.rows} 条记录</span>
                    </div>
                    ${t.conflictNote ? `<div style="margin-top:3px;color:var(--warn)">⚖️ ${esc(t.conflictNote)}</div>` : ''}
                  </div>
                `).join('')}
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;margin-top:auto">
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${src.status === 'waiting-authorization' ? `
                  <button type="button" class="btn btn-primary" data-action="resume-oauth" data-id="${esc(src.id)}">去浏览器完成授权 →</button>
                ` : src.status === 'quarantined' ? `
                  <button type="button" class="btn btn-primary" data-action="expand-it-inline">展开第 4 层交给 IT 核对 →</button>
                ` : `
                  <button type="button" class="btn btn-primary" data-action="sync-single" data-id="${esc(src.id)}" data-testid="detail-sync-btn" ${state.offlineMode ? 'disabled' : ''}>立即同步此源</button>
                `}
                ${src.managed && src.status !== 'quarantined' && src.status !== 'waiting-authorization' ? `
                  <button type="button" class="btn" data-action="toggle-single" data-id="${esc(src.id)}" data-testid="detail-toggle-btn">
                    ${src.status === 'disabled' ? '恢复同步' : '暂停同步'}
                  </button>
                ` : ''}
              </div>

              ${src.managed ? (isConfirmingRemove ? `
                <div class="inspection-check is-danger" data-testid="detail-remove-confirm-box">
                  <div style="flex:1">
                    <strong>确认断开「${esc(src.name)}」？</strong>
                    <div class="subtle">断开后将停止同步，并清空该源头在本地的只读镜像缓存（不影响外部原系统与本机原表）。</div>
                    <div style="display:flex;gap:8px;margin-top:8px">
                      <button type="button" class="btn btn-primary btn-sm" data-action="remove-single-confirm" data-id="${esc(src.id)}" data-testid="detail-remove-confirm-btn">确认断开并清理镜像</button>
                      <button type="button" class="btn btn-sm" data-action="remove-single-cancel">先保留</button>
                    </div>
                  </div>
                </div>
              ` : `
                <button type="button" class="btn btn-ghost btn-sm" style="align-self:flex-start;color:var(--danger)" data-action="remove-single-ask" data-id="${esc(src.id)}" data-testid="detail-remove-btn">
                  断开连接并清理本地镜像…
                </button>
              `) : `<div class="subtle">此连接由宿主环境统一托管，仅可只读查看，如需移除请联系宿主管理员。</div>`}
            </div>
          </div>
        </aside>
      </div>
    `
  }

  /**
   * Minke UI/UX 1.0 (V12) — Clean, high-density, zero-fluff "数据助手" Workbench
   * Top: Compact 4-source interactive filter bar + thin flow caption
   * Upper: Active Sources Control Hub (offline toggle / sync / undo+OAuth revoke / per-source row + Detail Drawer)
   * Middle: Unified "接入新数据源" 3-Tab Workbench (Shared Dir & Data Connector | Company Systems MCP | External Agent)
   * Bottom: Quiet collapsed IT Guardrails bar (expands in-place with full real IT 4 tabs)
   */
  function renderDataAssistantV1(km: ReturnType<typeof buildKnowledgeDomains>): string {
    const enabledOfficial = state.officialConnectors.filter((c) => c.enabled)
    const installedOfficial = state.officialConnectors.filter((c) => c.installed)
    const uninstalledOfficial = state.officialConnectors.filter((c) => !c.installed)
    const mcpSources = state.externalSources.filter((s) => s.category === 'mcp')
    const agentSources = state.externalSources.filter((s) => s.category === 'agent')
    const hasPaused = state.externalSources.some((s) => s.status === 'quarantined')
    const hasOAuthInHistory = state.externalSources.some((s) => s.authMode === 'oauth')

    const visibleExternal = state.externalSources.filter((s) => {
      if (state.filterCategory === 'all') return true
      return s.category === state.filterCategory
    })
    const showDirectoryRow = state.filterCategory === 'all' || state.filterCategory === 'directory'
    const showOfficialRows = state.filterCategory === 'all' || state.filterCategory === 'connector'
    const totalActiveCount = (km.hasLocal ? 1 : 0) + enabledOfficial.length + state.externalSources.filter((s) => s.status === 'connected').length

    return `
      ${state.deepLinkFromChat ? `
        <div class="context-return-bar" data-testid="assistant-chat-return-bar">
          <span>从对话「<strong>${esc(state.deepLinkFromChat.label)}</strong>」跳转来补齐外部数据源头</span>
          <button type="button" class="btn btn-sm btn-primary" data-action="return-to-chat" data-testid="assistant-return-chat-btn">← 返回刚才的对话</button>
        </div>
      ` : ''}
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">数据助手</h1>
            ${state.offlineMode ? `<span class="badge badge-warn">离线镜像模式</span>` : ''}
          </div>
          <p class="main-sub">
            把公司外部的共享目录、办公云文档（Data Connector）、业务系统（MCP）与外接助手只读接进来，汇入知识地图。
          </p>
        </div>
        <div class="main-actions">
          <button type="button" class="btn" data-action="nav" data-nav="map">知识地图（${km.pct}%）</button>
          <button type="button" class="btn btn-primary" data-action="focus-intake" data-testid="header-add-source-btn">+ 接入新数据源</button>
        </div>
      </header>

      <div class="main-scroll" data-testid="data-assistant-v1-main">
        ${state.statusToast ? `
          <div class="boss-alert is-ok" role="status" data-testid="boss-status-banner">
            <span>✅ ${esc(state.statusToast.text)}</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${state.statusToast.showReturnBtns ? `
                ${state.deepLinkFromChat ? `<button type="button" class="btn btn-primary btn-sm" data-action="return-to-chat-recalc" data-testid="toast-return-chat-recalc-btn">带着最新账本回对话复算 →</button>` : ''}
                <button type="button" class="btn ${state.deepLinkFromChat ? '' : 'btn-primary '}btn-sm" data-action="nav" data-nav="deals" data-testid="toast-go-deals-btn">去眼前生意看盘 →</button>
                <button type="button" class="btn btn-sm" data-action="nav" data-nav="map">看知识地图</button>
              ` : ''}
              <button type="button" class="btn btn-sm btn-ghost" data-action="dismiss-toast">关闭</button>
            </div>
          </div>
        ` : ''}

        ${hasPaused ? `
          <div class="boss-alert is-danger" role="alert" data-testid="boss-paused-alert">
            <div>
              <strong>⚠️ 安全暂停：公司财务实收账的外部接口发生变动</strong>
              <div style="font-size:12.5px;margin-top:2px">已自动暂停同步，当前先由本地只读镜像为您兜底；请由 IT 展开页底运维区核对恢复。</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-action="expand-it-inline" data-testid="alert-expand-it-btn">展开 IT 运维区 ↓</button>
          </div>
        ` : ''}

        <!-- 1. Compact 4-Source Interactive Topology Bar -->
        <section class="compact-topo" data-testid="compact-source-topology">
          <div class="compact-topo-grid">
            <button type="button" class="topo-pill-card${state.filterCategory === 'directory' ? ' is-selected' : ''}" data-action="filter-cat" data-cat="directory" data-testid="topo-cat-directory">
              <div class="topo-pill-top">
                <span class="topo-pill-name">📂 共享 / 同步目录</span>
                <span class="badge ${km.hasLocal ? 'badge-ok' : 'badge-warn'}">${km.hasLocal ? `${km.files.length} 份` : '为空'}</span>
              </div>
              <div class="topo-pill-meta"><span>NAS / 网盘同步 / 本机</span><span>目录直读</span></div>
            </button>

            <button type="button" class="topo-pill-card${state.filterCategory === 'connector' ? ' is-selected' : ''}" data-action="filter-cat" data-cat="connector" data-testid="topo-cat-connector">
              <div class="topo-pill-top">
                <span class="topo-pill-name">☁️ 办公云文档</span>
                <span class="badge ${enabledOfficial.length > 0 ? 'badge-ok' : ''}">${enabledOfficial.length > 0 ? `已连 ${enabledOfficial.length}` : '未连'}</span>
              </div>
              <div class="topo-pill-meta"><span>腾讯文档 · 企微 · 飞书</span><span>Data Connector</span></div>
            </button>

            <button type="button" class="topo-pill-card${state.filterCategory === 'mcp' ? ' is-selected' : ''}${hasPaused ? ' is-alert' : ''}" data-action="filter-cat" data-cat="mcp" data-testid="topo-cat-mcp">
              <div class="topo-pill-top">
                <span class="topo-pill-name">🔌 公司业务系统</span>
                <span class="badge ${hasPaused ? 'badge-danger' : (mcpSources.length > 0 ? 'badge-ok' : 'badge-accent')}">
                  ${hasPaused ? '1 暂停' : (mcpSources.length > 0 ? `${mcpSources.length} 处` : 'MCP 接口')}
                </span>
              </div>
              <div class="topo-pill-meta"><span>财务 ERP · 销售 CRM</span><span>MCP 只读</span></div>
            </button>

            <button type="button" class="topo-pill-card${state.filterCategory === 'agent' ? ' is-selected' : ''}" data-action="filter-cat" data-cat="agent" data-testid="topo-cat-agent">
              <div class="topo-pill-top">
                <span class="topo-pill-name">🤖 外部专业助手</span>
                <span class="badge ${agentSources.length > 0 ? 'badge-ok' : ''}">${agentSources.length > 0 ? `已挂 ${agentSources.length}` : '按需挂载'}</span>
              </div>
              <div class="topo-pill-meta"><span>财务查账等外部专员</span><span>外接 Agent</span></div>
            </button>
          </div>

          <div class="topo-flow-caption">
            <span>外部源头只读引流 ➔ <strong>本地受控只读镜像</strong>（断网可查，原系统零改动）➔ <strong>公司知识地图 ${km.pct}%</strong></span>
            ${state.filterCategory !== 'all'
              ? `<button type="button" class="btn btn-sm btn-ghost" style="padding:2px 8px" data-action="filter-cat" data-cat="all" data-testid="clear-filter-btn">显示全部源头 ✕</button>`
              : `<span class="subtle">点击上方卡片可筛选下方清单</span>`}
          </div>
        </section>

        <!-- 2. Upper Control Hub: Active Sources List -->
        <section class="hub-panel" data-testid="active-sources-hub">
          <div class="hub-panel-head">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong style="font-size:14.5px">已接入的数据源头（${totalActiveCount} 处在线）</strong>
              <span class="subtle">最近同步：${esc(state.lastSyncedAt)}</span>
            </div>
            <div class="hub-panel-controls">
              <label class="offline-toggle${state.offlineMode ? ' is-on' : ''}" data-testid="offline-mode-label">
                <input type="checkbox" ${state.offlineMode ? 'checked' : ''} data-action="toggle-offline" data-testid="offline-mode-toggle" />
                <span>离线只读镜像</span>
              </label>
              <button type="button" class="btn btn-sm" data-action="sync-all" data-testid="hub-sync-all-btn" ${state.offlineMode ? 'disabled' : ''}>全部同步</button>
              ${state.historyStack.length > 0 ? `
                <button type="button" class="btn btn-sm" data-action="toggle-undo-confirm" data-testid="hub-undo-btn">
                  撤回上次变动 (${state.historyStack.length})
                </button>
              ` : ''}
            </div>
          </div>

          ${state.undoConfirmOpen ? `
            <div class="undo-popover" data-testid="undo-confirm-bar">
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
                <strong>确认退回上一次接入前的状态？</strong>
                ${hasOAuthInHistory ? `
                  <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer">
                    <input type="checkbox" ${state.revokeOAuthOnUndo ? 'checked' : ''} data-action="toggle-undo-revoke" data-testid="undo-revoke-oauth-cb" />
                    <span>同时清除本机保存的浏览器授权记录</span>
                  </label>
                ` : ''}
              </div>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-primary btn-sm" data-action="confirm-undo" data-testid="confirm-undo-btn">确认撤回</button>
                <button type="button" class="btn btn-sm" data-action="toggle-undo-confirm">取消</button>
              </div>
            </div>
          ` : ''}

          <div class="source-list-rows">
            ${showDirectoryRow ? `
              <div class="source-row" data-testid="source-row-directory">
                <div class="source-row-left">
                  <span class="source-status-dot ${km.hasLocal ? 'is-ok' : 'is-warn'}"></span>
                  <div class="source-row-main">
                    <div class="source-row-title-line">
                      <strong>工作区资料目录</strong>
                      <span class="badge">目录直读</span>
                    </div>
                    <div class="source-row-sub">
                      ${km.hasLocal
                        ? `已读取 ${km.files.length} 份经营原件 · 将公司共享盘 / 网盘同步文件夹设为工作区即可团队共享`
                        : '当前工作区为空 · 可放入表格，或仅靠下方外部云端源纯云端运行'}
                    </div>
                  </div>
                </div>
                <div class="source-row-right">
                  <button type="button" class="btn btn-sm" data-action="rescan-dir" data-testid="rescan-dir-btn">
                    ${km.hasLocal ? '重新扫描' : '载入示例资料'}
                  </button>
                </div>
              </div>
            ` : ''}

            ${showOfficialRows ? enabledOfficial.map((app) => `
              <div class="source-row" data-testid="source-row-official-${app.id}">
                <div class="source-row-left">
                  <span class="source-status-dot ${state.offlineMode ? 'is-warn' : 'is-ok'}"></span>
                  <div class="source-row-main">
                    <div class="source-row-title-line">
                      <strong>${esc(app.name)}</strong>
                      <span class="badge">Data Connector</span>
                    </div>
                    <div class="source-row-sub">${state.offlineMode ? `离线镜像 · 上次同步 ${esc(state.lastSyncedAt)}` : esc(app.desc)}</div>
                  </div>
                </div>
                <div class="source-row-right">
                  <button type="button" class="btn btn-sm" data-action="toggle-official" data-id="${app.id}" ${state.offlineMode ? 'disabled' : ''}>断开</button>
                </div>
              </div>
            `).join('') : ''}

            ${visibleExternal.map((src) => {
              const dotClass = src.status === 'connected'
                ? (state.offlineMode ? 'is-warn' : 'is-ok')
                : (src.status === 'quarantined' ? 'is-danger' : (src.status === 'waiting-authorization' ? 'is-warn' : ''))
              const rowClass = src.status === 'quarantined' ? ' is-paused' : (src.status === 'waiting-authorization' ? ' is-warn' : '')
              const statusText = src.status === 'connected'
                ? (state.offlineMode ? '离线镜像' : `${src.syncedAt} · ${src.summary}`)
                : (src.status === 'waiting-authorization'
                  ? '待完成浏览器授权 · 尚未同步'
                  : (src.status === 'quarantined'
                    ? '接口变动已自动暂停 · 本地镜像兜底'
                    : '已暂停同步'))

              return `
                <div class="source-row${rowClass}" data-testid="source-row-${esc(src.id)}">
                  <div class="source-row-left">
                    <span class="source-status-dot ${dotClass}"></span>
                    <div class="source-row-main">
                      <div class="source-row-title-line">
                        <strong>${esc(src.name)}</strong>
                        <span class="badge">${esc(src.channelLabel)}</span>
                        ${!src.managed ? '<span class="badge">宿主已有</span>' : ''}
                      </div>
                      <div class="source-row-sub">📍 ${esc(src.locationLabel)} · ${esc(statusText)}</div>
                    </div>
                  </div>
                  <div class="source-row-right">
                    ${src.status === 'waiting-authorization' ? `
                      <button type="button" class="btn btn-primary btn-sm" data-action="resume-oauth" data-id="${esc(src.id)}" data-testid="row-resume-oauth-${esc(src.id)}">去授权 →</button>
                    ` : src.status === 'quarantined' ? `
                      <button type="button" class="btn btn-primary btn-sm" data-action="expand-it-inline">IT 核对</button>
                    ` : src.managed ? `
                      <button type="button" class="btn btn-sm" data-action="toggle-single" data-id="${esc(src.id)}" ${state.offlineMode ? 'disabled' : ''}>
                        ${src.status === 'disabled' ? '启用' : '暂停'}
                      </button>
                    ` : ''}
                    <button type="button" class="btn btn-sm btn-ghost" data-action="open-detail" data-id="${esc(src.id)}" data-testid="open-detail-${esc(src.id)}">详情 ▸</button>
                  </div>
                </div>
              `
            }).join('')}

            ${!showDirectoryRow && (!showOfficialRows || enabledOfficial.length === 0) && visibleExternal.length === 0 ? `
              <div class="source-row">
                <span class="muted">当前筛选分类下还没有已接入的数据源头，可在下方「接入新数据源」直接添加。</span>
              </div>
            ` : ''}
          </div>
        </section>

        <!-- 3. Lower Unified Intake Workbench (3 Clean Tabs) -->
        <section class="intake-shell" id="intake-workbench" data-testid="intake-workbench">
          <div class="intake-head">
            <strong style="font-size:14.5px">接入新数据源</strong>
            <div class="intake-tabs" role="tablist">
              <button type="button" role="tab" aria-selected="${state.intakeTab === 'dir-office'}" class="intake-tab-btn${state.intakeTab === 'dir-office' ? ' is-active' : ''}" data-action="intake-tab" data-tab="dir-office" data-testid="intake-tab-dir-office">
                共享目录与云办公（Data Connector）
              </button>
              <button type="button" role="tab" aria-selected="${state.intakeTab === 'mcp-system'}" class="intake-tab-btn${state.intakeTab === 'mcp-system' ? ' is-active' : ''}" data-action="intake-tab" data-tab="mcp-system" data-testid="intake-tab-mcp-system">
                公司业务系统（MCP）
              </button>
              <button type="button" role="tab" aria-selected="${state.intakeTab === 'ext-agent'}" class="intake-tab-btn${state.intakeTab === 'ext-agent' ? ' is-active' : ''}" data-action="intake-tab" data-tab="ext-agent" data-testid="intake-tab-ext-agent">
                外接只读 Agent
              </button>
            </div>
          </div>

          <div class="intake-body">
            ${state.intakeTab === 'dir-office' ? `
              <div class="tier-two-col" data-testid="intake-pane-dir-office">
                <div class="tier-subcard">
                  <strong>📂 共享盘 / 本机工作区目录</strong>
                  <p class="muted" style="margin:0;font-size:12.5px">
                    无需任何配置。将公司 NAS 挂载盘、企业网盘同步目录或本机文件夹设为当前工作区，团队放入经营表格与纪要后即可自动只读扫描。
                  </p>
                  <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <span class="subtle">${km.hasLocal ? `已识别 ${km.files.length} 份资料` : '当前目录为空'}</span>
                    <button type="button" class="btn btn-primary btn-sm" data-action="rescan-dir">重新扫描工作区</button>
                  </div>
                </div>

                <div class="tier-subcard">
                  <strong>☁️ 办公软件连接器（Data Connector）</strong>
                  ${installedOfficial.map((app) => `
                    <div class="office-mini-row" data-testid="official-row-${app.id}">
                      <div>
                        <strong>${esc(app.name)}</strong>
                        <span class="subtle" style="margin-left:6px">${esc(app.desc)}</span>
                      </div>
                      <button type="button" class="btn btn-sm${app.enabled ? '' : ' btn-primary'}" data-action="toggle-official" data-id="${app.id}" data-testid="toggle-official-${app.id}" ${state.offlineMode ? 'disabled' : ''}>
                        ${app.enabled ? '已连接 · 断开' : '一键只读连接'}
                      </button>
                    </div>
                  `).join('')}

                  <details class="quiet-details" data-testid="quiet-uninstalled-office">
                    <summary style="padding:9px 12px;font-size:12.5px">
                      <span>更多办公软件连接器（${uninstalledOfficial.map((a) => a.name).join(' · ')}）</span>
                      <span class="subtle">${uninstalledOfficial.length} 项未安装 ▾</span>
                    </summary>
                    <div class="quiet-details-body" style="padding:8px 12px 10px">
                      ${uninstalledOfficial.map((app) => `
                        <div class="it-row">
                          <div><strong>${esc(app.name)}</strong><span class="subtle" style="margin-left:8px">${esc(app.desc)}</span></div>
                          <span class="badge">暂未安装</span>
                        </div>
                      `).join('')}
                    </div>
                  </details>
                </div>
              </div>
            ` : state.intakeTab === 'mcp-system' ? `
              <div style="display:flex;flex-direction:column;gap:14px" data-testid="intake-pane-mcp">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                  <div class="sub-seg" role="tablist">
                    <button type="button" class="sub-seg-btn${state.mcpSubMode === 'connect' ? ' is-active' : ''}" data-action="mcp-submode" data-mode="connect" data-testid="mcp-mode-connect">🔌 直接连接外部系统</button>
                    <button type="button" class="sub-seg-btn${state.mcpSubMode === 'handoff' ? ' is-active' : ''}" data-action="mcp-submode" data-mode="handoff" data-testid="mcp-mode-handoff">📤 发微信请 IT / 软件商开通</button>
                  </div>
                  <span class="subtle">支持标准只读 MCP 接口，写操作自动上锁拦截</span>
                </div>

                ${state.mcpSubMode === 'connect' ? `
                  <div class="sim-strip" data-testid="sim-experience-strip">
                    <span>💡 还没有现成公司接口？用内置模拟企业系统 30 秒体验完整流程：</span>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <button type="button" class="btn btn-sm" data-action="fill-sim" data-sim="sim-finance-direct" data-testid="fill-sim-direct-btn">财务回款（免密直连）</button>
                      <button type="button" class="btn btn-sm btn-primary" data-action="fill-sim" data-sim="sim-sales-oauth" data-testid="fill-sim-oauth-btn">销售系统（浏览器 OAuth 3 步）</button>
                    </div>
                  </div>

                  <div class="form-two-col">
                    <label class="mcp-simple-field">
                      <span class="mcp-simple-label">外部数据源头名称</span>
                      <input
                        id="v1-mcp-name"
                        type="text"
                        class="mcp-simple-input"
                        data-testid="v1-mcp-name"
                        value="${esc(state.formDisplayName)}"
                        placeholder="例如：公司财务实收账"
                      />
                    </label>
                    <label class="mcp-simple-field">
                      <span class="mcp-simple-label">外部只读接口地址（MCP URL）</span>
                      <input
                        id="v1-mcp-url"
                        type="text"
                        class="mcp-simple-input"
                        data-testid="v1-mcp-url"
                        value="${esc(state.formEndpointUrl)}"
                        placeholder="例如：https://erp.company.example/mcp（切勿在地址内带密码）"
                      />
                    </label>
                  </div>

                  <div>
                    <button type="button" class="btn btn-sm btn-ghost" style="padding-left:0" data-action="toggle-form-adv">
                      ${state.formAdvancedOpen ? '收起可选标识与口令变量 ▲' : '需要指定内部标识或本机口令变量？（浏览器授权登录可留空）▾'}
                    </button>
                    ${state.formAdvancedOpen ? `
                      <div class="form-two-col" style="margin-top:8px">
                        <label class="mcp-simple-field">
                          <span class="subtle">简短英文标识（留空自动生成）</span>
                          <input id="v1-mcp-sid" type="text" class="mcp-simple-input" value="${esc(state.formServerId)}" placeholder="例如 erp_ro" />
                        </label>
                        <label class="mcp-simple-field">
                          <span class="subtle">本机口令环境变量名（严禁贴明文密码）</span>
                          <input id="v1-mcp-cred" type="text" class="mcp-simple-input" value="${esc(state.formCredRef)}" placeholder="例如 ERP_RO_TOKEN" />
                        </label>
                      </div>
                    ` : ''}
                  </div>

                  ${state.formSecretErr ? `
                    <div class="inspection-check is-danger" role="alert" data-testid="boss-secret-guard">
                      <span>🛑</span>
                      <div><strong>检测到明文密码或密钥，已自动拦截且绝不保存：</strong>${esc(state.formSecretErr)}</div>
                    </div>
                  ` : ''}

                  ${state.formUrlErr ? `
                    <div class="inspection-check is-danger" role="alert" data-testid="boss-url-guard">
                      <span>⚠️</span>
                      <div><strong>接口地址未通过安全校验：</strong>${esc(state.formUrlErr)}</div>
                    </div>
                  ` : ''}

                  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                    <button
                      type="button"
                      class="btn btn-primary"
                      data-action="run-v1-probe"
                      data-testid="v1-probe-btn"
                      ${!state.formEndpointUrl.trim() || state.offlineMode ? 'disabled' : ''}
                    >试探连接并验货 →</button>
                    ${state.offlineMode ? '<span class="subtle">当前处于离线镜像模式，关闭离线开关后可探测新源。</span>' : ''}
                  </div>

                  ${renderOAuthStepper()}
                  ${renderInspectionCard()}
                ` : `
                  <div style="display:flex;flex-direction:column;gap:12px" data-testid="mcp-handoff-pane">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                      <div class="quick-chips">
                        ${([
                          ['finance', '财务回款（ERP）'],
                          ['sales', '销售跟进（CRM）'],
                          ['comms', '企业邮箱与纪要'],
                        ] as const).map(([id, label]) => `
                          <button type="button" class="quick-chip${state.handoffTarget === id ? ' is-selected' : ''}" data-action="handoff-target" data-target="${id}">${label}</button>
                        `).join('')}
                      </div>
                      <div style="display:flex;gap:6px">
                        <button type="button" class="btn btn-sm${state.handoffFormat === 'wechat' ? ' btn-primary' : ''}" data-action="handoff-fmt" data-fmt="wechat">微信交办话术</button>
                        <button type="button" class="btn btn-sm${state.handoffFormat === 'vendor' ? ' btn-primary' : ''}" data-action="handoff-fmt" data-fmt="vendor">给软件商的规范清单</button>
                      </div>
                    </div>
                    <pre class="handoff-box" data-testid="handoff-message-box">${esc(state.handoffFormat === 'wechat' ? buildWechatHandoff(state.handoffTarget) : buildVendorSpec())}</pre>
                    <div>
                      <button type="button" class="btn btn-primary btn-sm" data-action="copy-handoff" data-testid="copy-handoff-btn">
                        ${state.copiedHandoff ? '已复制到剪贴板 ✓' : '一键复制发给对方'}
                      </button>
                    </div>
                  </div>
                `}
              </div>
            ` : `
              <div style="display:flex;flex-direction:column;gap:12px" data-testid="intake-pane-agent">
                <div class="security-gate-strip">
                  <span>🛡️ <strong>外部 Agent 三道只读安检门：</strong>① 只收只读数据不放写权 · ② 外部回报自动标「待核对」防诱导 · ③ 随时断开并可清理本地只读镜像</span>
                  <button type="button" class="btn btn-sm btn-ghost" data-action="toggle-agent-gate" data-testid="toggle-agent-gate-btn">
                    ${state.agentGateOpen ? '收起细则' : '安检细则'}
                  </button>
                </div>

                ${state.agentGateOpen ? `
                  <div class="tier-subcard" data-testid="agent-gate-details">
                    <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--text-2);line-height:1.7">
                      <li>外部专业助手仅能通过标准只读接口或共享目录递交事实摘要，严禁改写合同、外发消息或私建定时提醒；</li>
                      <li>外部文字回报进入管家前自动隔离标注为外部参考证据，不作为控制指令执行；</li>
                      <li>随时可在上方源头清单中一键暂停或断开，并选择清理本地镜像缓存。</li>
                    </ul>
                  </div>
                ` : ''}

                <div class="tier-subcard" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px">
                  <div style="max-width:640px">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <strong>🧮 挂载外部只读专业 Agent（如公司自建财务查账 Agent）</strong>
                      <span class="badge badge-ok">标准只读 MCP 通道</span>
                    </div>
                    <p class="muted" style="margin:4px 0 0;font-size:12.5px">
                      已有内部查账或数据分析助手？直接走同一套只读试探与 3 条样本验货流程挂载到数据助手名下，与公司业务系统共享同等安全护栏。
                    </p>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-action="mount-agent-via-mcp" data-testid="mount-agent-btn">
                    走只读通道挂载验货 →
                  </button>
                </div>

                <div class="subtle">
                  后续规划扩展：隔离版全自动对话接数副手（需单独授权开启） · 标讯与企查查风控情报源（今日可先将导出的报告放入工作区目录直读）。
                </div>
              </div>
            `}
          </div>
        </section>

        <!-- 4. Bottom Quiet IT Guardrails Bar (Collapsed by default) -->
        <section class="it-quiet-fold${hasPaused ? ' is-alert' : ''}" id="it-quiet-fold" data-testid="tier-4-it-fold">
          <button
            type="button"
            class="it-quiet-head"
            data-action="toggle-it-inline"
            data-testid="toggle-it-inline-btn"
            aria-expanded="${state.itExpanded ? 'true' : 'false'}"
          >
            <span>🔒 <strong>IT 运维与安全护栏</strong>（底层传输、字段单位映射、跨源核对与防火墙策略）</span>
            <span style="display:inline-flex;align-items:center;gap:8px">
              <span class="badge ${hasPaused ? 'badge-danger' : 'badge-ok'}">${hasPaused ? '1 项接口变动待核对' : '6/6 防护正常'}</span>
              <span>${state.itExpanded ? '收起 ▲' : '展开 ▾'}</span>
            </span>
          </button>
          ${state.itExpanded ? `
            <div class="it-fold-body" data-testid="it-inline-body">
              ${renderItTabsContent()}
            </div>
          ` : ''}
        </section>
      </div>
    `
  }

  function renderKnowledgeMap(km: ReturnType<typeof buildKnowledgeDomains>): string {
    const r = 32
    const circ = 2 * Math.PI * r
    const dashOffset = circ * (1 - km.pct / 100)
    const ringColor = km.pausedCount > 0 ? '#ef4444' : (km.pct >= 90 ? '#22c55e' : '#3b82f6')

    const headline = km.isEmpty
      ? '管家刚到岗，还没有读到咱们公司的经营资料'
      : (km.pct === 100
        ? '咱们公司 5 块核心生意家底，管家已全部看清'
        : `5 块生意家底里，已看清 ${km.fullCount} 块，另外 ${km.domains.length - km.fullCount} 块${km.pausedCount > 0 ? '有暂停或待补' : '半亮待补'}`)

    const isLegacyLedger = state.scheme === 'legacy'

    return `
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">${isLegacyLedger ? '资料账本' : '公司知识地图'}</h1>
          </div>
          <p class="main-sub">
            ${isLegacyLedger
              ? '查看本机资料文件夹、已连云端同步、已读表格与纪要清单及生效口径假设。'
              : '一眼看清管家已经懂了咱们公司哪些家底、分别来自工作区还是外部系统；缺的资料去「数据助手」补齐。'}
          </p>
        </div>
        <div class="main-actions">
          <button type="button" class="btn" data-action="rescan-dir">重新读取</button>
          ${!isLegacyLedger ? `
            <button type="button" class="btn btn-primary" data-action="go-assistant" data-tab="mcp-system" data-testid="map-go-assistant-btn">去数据助手接外部源 →</button>
          ` : `
            <button type="button" class="btn" data-action="nav" data-nav="legacy-integrations">+ 接入办公软件 / 企业系统 →</button>
          `}
        </div>
      </header>

      <div class="main-scroll" data-testid="knowledge-map-main">
        <section class="km-hero" data-testid="km-hero-card">
          <div class="km-hero-left">
            <div class="km-ring-wrap" aria-label="知识地图完整度 ${km.pct}%">
              <svg width="78" height="78" viewBox="0 0 78 78">
                <circle cx="39" cy="39" r="${r}" fill="none" stroke="var(--border-strong)" stroke-width="7"/>
                <circle cx="39" cy="39" r="${r}" fill="none" stroke="${ringColor}" stroke-width="7"
                  stroke-linecap="round"
                  stroke-dasharray="${circ.toFixed(1)}"
                  stroke-dashoffset="${dashOffset.toFixed(1)}"
                  transform="rotate(-90 39 39)"/>
              </svg>
              <div class="km-ring-text">
                <span class="km-ring-num">${km.pct}%</span>
                <span class="km-ring-unit">看清度</span>
              </div>
            </div>
            <div>
              <h2 class="km-hero-title">${esc(headline)}</h2>
              <p class="km-hero-desc">每条判断都回溯到具体原件或外部只读来源；缺失部分自动标为「待核实」，绝不编造。</p>
              <div class="km-hero-stats">
                <span class="badge">${km.hasLocal ? `工作区已读 ${km.files.length} 份` : '工作区为空'}</span>
                <span class="badge ${state.externalSources.some((s) => s.status === 'connected') ? 'badge-ok' : ''}">
                  外部同步 ${state.externalSources.filter((s) => s.status === 'connected').length} 处
                </span>
                ${km.gapCount > 0 ? `<span class="badge badge-warn">${km.gapCount} 块可补盲区</span>` : '<span class="badge badge-ok">暂无盲区</span>'}
              </div>
            </div>
          </div>
          <div class="km-assistant-callout">
            <div class="km-assistant-head">
              <div class="assistant-avatar" aria-hidden="true">助</div>
              <div>
                <strong style="font-size:14px">数据助手 · 专管外部源头</strong>
                <div class="subtle">共享目录 · 办公云文档 · 业务系统</div>
              </div>
            </div>
            <p class="km-assistant-say">
              ${km.gapCount > 0
                ? '「还有盲区没接上外部系统，点下面进数据助手，30 秒就能核对并接通。」'
                : '「5 块家底均已就绪，随时可在数据助手刷新或管理单源状态。」'}
            </p>
            <div>
              <button type="button" class="btn btn-primary btn-sm" data-action="go-assistant" data-tab="mcp-system">进入数据助手 →</button>
            </div>
          </div>
        </section>

        <section class="km-grid" data-testid="km-domain-grid">
          ${km.domains.map((d) => {
            const expanded = Boolean(state.expandedDomains[d.id])
            const badgeClass = d.status === 'full' ? 'badge-ok' : (d.status === 'paused' ? 'badge-danger' : 'badge-warn')
            return `
              <article class="km-domain-card is-${d.status}${d.span2 ? ' is-span-2' : ''}" data-testid="domain-${d.id}">
                <div class="km-domain-head">
                  <div class="km-domain-title-wrap">
                    <span class="km-domain-icon" aria-hidden="true">${d.icon}</span>
                    <div>
                      <h4 class="km-domain-title">${esc(d.title)}</h4>
                      <p class="km-domain-help">${esc(d.helpsWith)}</p>
                    </div>
                  </div>
                  <span class="badge ${badgeClass}">${esc(d.statusText)}</span>
                </div>

                <div><span class="badge">${esc(d.sourceBadge)}</span></div>
                <div class="km-domain-seen">${esc(d.seenText)}</div>
                ${d.gapText ? `<div class="km-domain-gap${d.status === 'paused' ? ' is-danger' : ''}">${d.status === 'paused' ? '🛡️ ' : '💡 '}${esc(d.gapText)}</div>` : ''}

                ${expanded && d.files.length > 0 ? `
                  <div class="km-file-pills">
                    ${d.files.map((f) => `<span class="km-file-pill">${esc(f.label)}${typeof f.rows === 'number' ? ` · ${f.rows} 行` : ''}</span>`).join('')}
                  </div>
                ` : ''}

                <div class="km-domain-foot">
                  ${d.files.length > 0 ? `
                    <button type="button" class="btn btn-ghost btn-sm" data-action="toggle-domain-files" data-domain="${d.id}">
                      ${expanded ? '收起原件' : `看已读原件（${d.files.length} 份）`}
                    </button>
                  ` : `<span class="subtle">暂无本地原件</span>`}

                  ${d.status !== 'full' ? `
                    <button type="button" class="btn btn-sm btn-soft" data-action="go-assistant" data-tab="${d.targetTab}">去数据助手补齐 →</button>
                  ` : `<span class="subtle">已就绪</span>`}
                </div>
              </article>
            `
          }).join('')}
        </section>

        <details class="quiet-details" data-testid="full-ledger-details">
          <summary>
            <span>展开核对全部已读原件清单与生效口径（${km.files.length} 份原件 · ${V12_DATA.assumptions.length} 条口径）</span>
            <span class="subtle">查账时展开</span>
          </summary>
          <div class="quiet-details-body">
            ${km.files.length > 0 ? `
              <table class="file-table">
                <thead><tr><th>资料名称</th><th>类别</th><th>用途</th><th>规模</th></tr></thead>
                <tbody>
                  ${km.files.slice(0, 12).map((f) => `
                    <tr>
                      <td><strong>${esc(f.label)}</strong></td>
                      <td>${f.kind === 'table' ? '经营表' : (f.kind === 'doc' ? esc(f.docType || '纪要') : (f.kind === 'snapshot' ? '周快照' : '规矩'))}</td>
                      <td class="muted">${esc(f.roleHint || (f.kind === 'doc' ? '风险与沟通核对' : '口径基准'))}</td>
                      <td class="tabular">${typeof f.rows === 'number' ? `${f.rows} 行` : '全文'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : '<p class="muted">当前工作区暂无文件。</p>'}
          </div>
        </details>
      </div>
    `
  }

  function renderLegacyIntegrations(): string {
    return `
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">接入与高级</h1>
            <span class="badge badge-warn">V11 现状对照</span>
          </div>
          <p class="main-sub">只读接入办公软件与企业系统，或进入高级控制台排查映射、冲突与防火墙。</p>
        </div>
        <div class="main-actions">
          <button type="button" class="btn btn-sm${state.legacyPerspective === 'wizard' ? ' btn-primary' : ''}" data-action="legacy-persp" data-persp="wizard">只读接入向导</button>
          <button type="button" class="btn btn-sm${state.legacyPerspective === 'console' ? ' btn-primary' : ''}" data-action="legacy-persp" data-persp="console">高级控制台</button>
        </div>
      </header>
      <div class="main-scroll" data-testid="legacy-v11-main">
        <div class="legacy-callout">
          <strong>对照说明：</strong>V11 将「接入与高级」摆上左栏第 4 位，首屏即呈现 Streamable-HTTP MCP、服务英文标识、凭据变量名与平级高级控制台。切回顶部 <strong>Minke UI/UX 1.0 (V12)</strong> 即可体验精修后的工作台。
        </div>
        ${state.legacyPerspective === 'wizard' ? `
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <strong>真实只读连接接入向导</strong>
              <span class="badge badge-ok">真探测 · 指纹锁定</span>
            </div>
            <p class="muted" style="margin:6px 0 0;font-size:13px">直连试探 Streamable-HTTP MCP 服务，自动区分只读工具与写操作陷阱，真实拉取 3 行样本预览后一键生效并支持单包撤销。</p>
            <div class="legacy-form-grid">
              <label><div class="subtle">服务英文标识</div><input class="legacy-input" value="erp_ro" readonly/></label>
              <label><div class="subtle">显示名称</div><input class="legacy-input" placeholder="展示名称" readonly/></label>
              <label><div class="subtle">远端地址</div><input class="legacy-input" placeholder="https://example.com/mcp" readonly/></label>
              <label><div class="subtle">凭据变量名</div><input class="legacy-input" placeholder="CRED_REF" readonly/></label>
            </div>
          </div>
        ` : `
          <div class="card">
            <strong>高级控制台（DSH 实时 RPC · 自定义 MCP · L0 映射 · 防火墙与红队自检）</strong>
            <p class="muted" style="margin:8px 0 0">与老板向导并排呈现，直接暴露 OAuth / OIDC / Client ID / Scope / readonly-guard-policy.json 与 YAML。</p>
          </div>
        `}
      </div>
    `
  }

  function renderDealsPreview(): string {
    return `
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">眼前生意</h1>
            <span class="badge">${esc(V12_DATA.quarter)} · 截至 ${esc(V12_DATA.asOf)}</span>
          </div>
          <p class="main-sub">老板日常看盘拍板主界面（此处展示真实演示盘核心数字与商机）。</p>
        </div>
        <div class="main-actions">
          <button type="button" class="btn btn-soft" data-action="nav" data-nav="map">查看知识地图 →</button>
        </div>
      </header>
      <div class="main-scroll" data-testid="deals-home-main">
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">本季目标</div><div class="kpi-val">${fmtWan(V12_DATA.overview.targetCents)}</div></div>
          <div class="kpi-card"><div class="kpi-label">本季已签</div><div class="kpi-val">${fmtWan(V12_DATA.overview.signedCents)}</div></div>
          <div class="kpi-card"><div class="kpi-label">当前缺口</div><div class="kpi-val" style="color:var(--warn)">${fmtWan(V12_DATA.overview.gapCents)}</div></div>
          <div class="kpi-card"><div class="kpi-label">逾期应收</div><div class="kpi-val" style="color:var(--danger)">${fmtWan(V12_DATA.overview.overdueCents)}</div></div>
        </div>
        <div class="deal-list">
          ${V12_DATA.deals.slice(0, 5).map((d) => `
            <div class="deal-row">
              <div><strong>${esc(d.name)}</strong><div class="subtle">${esc(d.stage)}</div></div>
              <span class="tabular" style="font-weight:700">${fmtWan(d.amountCents ?? d.quoteAmountCents)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `
  }

  function renderRulesPreview(): string {
    return `
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">生意规矩</h1>
            <span class="badge badge-ok">7 类生意形态</span>
          </div>
          <p class="main-sub">按本公司生意形态调教毛利红线与必卡条款。</p>
        </div>
      </header>
      <div class="main-scroll" data-testid="rules-main">
        <div class="km-grid">
          ${V12_DATA.archetypes.map((a) => `
            <div class="card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <strong>${esc(a.nameZh)}</strong>
                <span class="badge">${a.dealCount > 0 ? `在跑 ${a.dealCount} 单` : '备用形态'}</span>
              </div>
              <p class="muted" style="margin:6px 0 0;font-size:13px">${esc(a.summaryZh)}</p>
            </div>
          `).join('')}
        </div>
      </div>
    `
  }

  function renderChatSession(km: ReturnType<typeof buildKnowledgeDomains>): string {
    const activeSources = state.externalSources.filter((s) => s.status === 'connected')
    const pausedSources = state.externalSources.filter((s) => s.status === 'quarantined')
    const excludedSet = new Set(state.chatExcludedIds)
    const activeIncluded = activeSources.filter((s) => !excludedSet.has(s.id))
    const activeExcluded = activeSources.filter((s) => excludedSet.has(s.id))
    const showScopeWarn = state.offlineMode || pausedSources.length > 0 || activeExcluded.length > 0

    return `
      <header class="main-header">
        <div>
          <div class="main-title-row">
            <h1 class="main-title">💬 锦程物流回款与报价核查</h1>
            <span class="badge">DSH 智能体会话</span>
          </div>
          <p class="main-sub">
            体验地上「数据助手」与地下 DSH 对话的 5 大活体联动：缺数回链、+ 菜单单轮选源、口语交办零越权、外部 Agent 只读调用与账本热同步。
          </p>
        </div>
        <div class="main-actions">
          <button type="button" class="btn btn-sm" data-action="nav" data-nav="map">知识地图（${km.pct}%）</button>
          <button type="button" class="btn btn-sm" data-action="nav" data-nav="assistant">打开数据助手</button>
        </div>
      </header>

      <div class="chat-shell" data-testid="chat-session-main">
        ${state.chatDriftNotice ? `
          <div class="drift-strip" data-testid="chat-drift-strip">
            <span>🔄 <strong>数据源头已更新</strong>：${esc(state.chatDriftNotice)}（历史回复保持不变）</span>
            <button type="button" class="btn btn-primary btn-sm" data-action="chat-recalc-latest" data-testid="chat-recalc-btn">按最新账本复算 →</button>
          </div>
        ` : ''}

        <div class="quick-chips" data-testid="chat-quick-prompts">
          <button type="button" class="quick-chip" data-action="chat-quick" data-kind="collection" data-testid="chat-q-collection">① 问回款：锦程物流 185 万到账没？</button>
          <button type="button" class="quick-chip" data-action="chat-quick" data-kind="connect-ask" data-testid="chat-q-connect">② 口语接数：帮我接公司销售系统</button>
          <button type="button" class="quick-chip" data-action="chat-quick" data-kind="ext-agent" data-testid="chat-q-agent">③ 调外接 Agent：让财务查账助手核逾期</button>
        </div>

        <div class="chat-messages" data-testid="chat-messages">
          ${state.chatMessages.map((msg) => msg.role === 'user'
            ? `<div class="chat-msg is-user"><div class="chat-bubble-user">${esc(msg.text)}</div></div>`
            : `
              <div class="chat-msg is-assistant">
                <div class="chat-bubble-ai">
                  <div style="font-size:13.5px;white-space:pre-line">${esc(msg.text)}</div>
                  ${msg.toolCard ? `
                    <div class="chat-tool-card${msg.toolCard.tone === 'warn' ? ' is-warn' : (msg.toolCard.tone === 'ok' ? ' is-ok' : '')}" data-testid="chat-tool-card">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                        <strong>${esc(msg.toolCard.title)}</strong>
                        <span class="badge ${msg.toolCard.tone === 'ok' ? 'badge-ok' : (msg.toolCard.tone === 'warn' ? 'badge-warn' : '')}">${esc(msg.toolCard.badge)}</span>
                      </div>
                      <div class="muted">${esc(msg.toolCard.body)}</div>
                      ${msg.toolCard.dualCompare ? `
                        <div class="chat-dual-compare" data-testid="chat-dual-compare">
                          <div class="chat-dual-box">
                            <div class="subtle">${esc(msg.toolCard.dualCompare.leftLabel)}</div>
                            <div style="font-size:16px;font-weight:800;margin:2px 0" class="tabular">${esc(msg.toolCard.dualCompare.leftValue)}</div>
                            <div class="subtle">出处：${esc(msg.toolCard.dualCompare.leftSource)}</div>
                          </div>
                          <div class="chat-dual-box">
                            <div class="subtle">${esc(msg.toolCard.dualCompare.rightLabel)}</div>
                            <div style="font-size:16px;font-weight:800;margin:2px 0" class="tabular">${esc(msg.toolCard.dualCompare.rightValue)}</div>
                            <div class="subtle">出处：${esc(msg.toolCard.dualCompare.rightSource)}</div>
                          </div>
                        </div>
                        <div style="font-size:12px;color:var(--warn)">⚖️ ${esc(msg.toolCard.dualCompare.diffText)}</div>
                      ` : ''}
                      ${msg.toolCard.handoffCopy ? `<pre class="handoff-box" style="margin-top:4px">${esc(msg.toolCard.handoffCopy)}</pre>` : ''}
                      ${msg.toolCard.cta ? `
                        <div style="margin-top:4px">
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            data-action="chat-jump-assistant"
                            data-tab="${msg.toolCard.cta.tab}"
                            data-sim="${msg.toolCard.cta.simId ?? ''}"
                            data-mode="${msg.toolCard.cta.mode ?? 'connect'}"
                            data-testid="chat-jump-assistant-btn"
                          >${esc(msg.toolCard.cta.label)}</button>
                        </div>
                      ` : ''}
                    </div>
                  ` : ''}
                </div>
              </div>
            `).join('')}
        </div>

        <div class="composer-wrap">
          ${state.chatPlusOpen ? `
            <div class="plus-popover" data-testid="chat-plus-popover">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <strong style="font-size:13px">本次提问参考资料（实时生效，不改全局配置）</strong>
                <button type="button" class="btn btn-sm btn-ghost" data-action="toggle-chat-plus">收起</button>
              </div>
              <div class="plus-source-row">
                <span>📂 工作区资料目录（${km.files.length} 份原件）</span>
                <span class="badge badge-ok">基础来源 · 必选</span>
              </div>
              ${activeSources.length === 0
                ? '<div class="subtle">当前没有已连通的外部源头，可前往「数据助手」接入。</div>'
                : activeSources.map((src) => {
                  const checked = !excludedSet.has(src.id)
                  return `
                    <label class="plus-source-row" data-testid="plus-source-${esc(src.id)}">
                      <span>
                        <strong>${esc(src.name)}</strong>
                        <span class="subtle" style="margin-left:6px">${esc(src.channelLabel)} · ${esc(src.locationLabel)}</span>
                      </span>
                      <span style="display:inline-flex;align-items:center;gap:6px">
                        <span class="badge ${checked ? 'badge-ok' : 'badge-warn'}">${checked ? '已勾选' : '本轮已排除'}</span>
                        <input type="checkbox" ${checked ? 'checked' : ''} data-action="toggle-chat-source" data-id="${esc(src.id)}" data-testid="plus-cb-${esc(src.id)}" />
                      </span>
                    </label>
                  `
                }).join('')}
            </div>
          ` : ''}

          <div class="composer-scope-strip${showScopeWarn ? ' is-warn' : ''}" data-testid="composer-scope-strip">
            <span>
              ${state.offlineMode
                ? `⚡ 离线只读镜像模式 · 仅基于上次同步（${esc(state.lastSyncedAt)}）作答`
                : (pausedSources.length > 0
                  ? `⚠️ ${esc(pausedSources[0]!.name)}已安全暂停，本轮仅用本地镜像兜底`
                  : (activeExcluded.length > 0
                    ? `本轮已排除：${activeExcluded.map((s) => esc(s.name)).join('、')}`
                    : `本轮参考：工作区资料${activeIncluded.length > 0 ? ` + ${activeIncluded.map((s) => esc(s.name)).join(' + ')}` : '（未连外部源）'}`))}
            </span>
            <div style="display:flex;gap:6px">
              ${activeExcluded.length > 0 ? `<button type="button" class="btn btn-sm btn-ghost" style="padding:2px 7px" data-action="chat-reset-scope" data-testid="chat-reset-scope-btn">恢复全部源</button>` : ''}
              <button type="button" class="btn btn-sm btn-ghost" style="padding:2px 7px" data-action="toggle-chat-plus">点 + 调整本轮范围</button>
            </div>
          </div>

          ${state.chatSecretWarn ? `
            <div class="inspection-check is-danger" role="alert" data-testid="chat-secret-guard">
              <span>🛑</span>
              <div><strong>检测到明文密码或密钥：</strong>${esc(state.chatSecretWarn)}</div>
            </div>
          ` : ''}

          <div class="composer-box">
            <button type="button" class="composer-plus-btn${state.chatPlusOpen ? ' is-open' : ''}" data-action="toggle-chat-plus" data-testid="chat-plus-btn" title="本次提问参考资料">+</button>
            <input
              id="chat-composer-input"
              type="text"
              class="composer-input"
              data-testid="chat-composer-input"
              value="${esc(state.chatDraft)}"
              placeholder="顺口问管家，例如：锦程物流这笔款到账没？或点左侧 + 调整本轮参考源…"
            />
            <button type="button" class="btn btn-primary btn-sm" data-action="chat-send" data-testid="chat-send-btn">发送</button>
          </div>
        </div>
      </div>
    `
  }

  function render() {
    applyTheme()
    const km = buildKnowledgeDomains(state)
    const mainHtml = state.nav === 'deals'
      ? renderDealsPreview()
      : (state.nav === 'rules'
        ? renderRulesPreview()
        : (state.nav === 'chat'
          ? renderChatSession(km)
          : (state.nav === 'assistant'
            ? renderDataAssistantV1(km)
            : (state.nav === 'legacy-integrations'
              ? renderLegacyIntegrations()
              : renderKnowledgeMap(km)))))

    const mobileTabs: Array<{ id: NavId; label: string }> = state.scheme === 'v1'
      ? [
        { id: 'deals', label: '眼前生意' },
        { id: 'map', label: '知识地图' },
        { id: 'rules', label: '生意规矩' },
        { id: 'assistant', label: '数据助手' },
      ]
      : [
        { id: 'deals', label: '眼前生意' },
        { id: 'map', label: '资料账本' },
        { id: 'rules', label: '生意规矩' },
        { id: 'legacy-integrations', label: '接入与高级' },
      ]

    root.innerHTML = `
      <div class="proto-root">
        <div class="proto-bar" data-testid="proto-control-bar">
          <div class="proto-bar-group">
            <span class="proto-bar-label">设计基线版号：</span>
            <div class="proto-seg">
              <button type="button" class="proto-seg-btn${state.scheme === 'v1' ? ' is-active' : ''}" data-action="scheme" data-scheme="v1" data-testid="scheme-v1">Minke UI/UX 1.0 (V12)</button>
              <button type="button" class="proto-seg-btn is-legacy${state.scheme === 'legacy' ? ' is-active' : ''}" data-action="scheme" data-scheme="legacy" data-testid="scheme-legacy">V11 现状对照</button>
            </div>
          </div>

          <div class="proto-bar-group">
            <span class="proto-bar-label">运行态演练：</span>
            <div class="proto-seg">
              <button type="button" class="proto-seg-btn${state.scenario === 'standard' ? ' is-active' : ''}" data-action="scenario" data-scenario="standard" data-testid="scen-standard">标准混合盘</button>
              <button type="button" class="proto-seg-btn${state.scenario === 'oauth-wait' ? ' is-active' : ''}" data-action="scenario" data-scenario="oauth-wait" data-testid="scen-oauth">待浏览器授权</button>
              <button type="button" class="proto-seg-btn${state.scenario === 'paused' ? ' is-active' : ''}" data-action="scenario" data-scenario="paused" data-testid="scen-paused">安全暂停</button>
              <button type="button" class="proto-seg-btn${state.scenario === 'pure-cloud' ? ' is-active' : ''}" data-action="scenario" data-scenario="pure-cloud" data-testid="scen-cloud">纯云端空盘</button>
            </div>
            <button type="button" class="proto-chip-btn" data-action="toggle-rail">${state.rail ? '展开侧栏' : '窄轨'}</button>
            <button type="button" class="proto-chip-btn" data-action="toggle-theme" data-testid="toggle-theme-btn">${state.dark ? '切亮色' : '切暗色'}</button>
          </div>
        </div>

        <div class="app-shell">
          ${renderSidebar(km)}
          <main class="main-pane" data-testid="main-pane">
            ${mainHtml}
          </main>
        </div>

        ${renderSourceDetailDrawer()}

        <nav class="mobile-nav" aria-label="移动端导航">
          ${mobileTabs.map((m) => `
            <button type="button" class="mobile-nav-btn${state.nav === m.id ? ' is-active' : ''}" data-action="nav" data-nav="${m.id}">${esc(m.label)}</button>
          `).join('')}
        </nav>
      </div>
    `
  }

  root.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement | null
    if (!target) return
    if (target.id === 'v1-mcp-name') {
      state.formDisplayName = target.value
      return
    }
    if (target.id === 'v1-mcp-sid') {
      state.formServerId = target.value
      return
    }
    if (target.id === 'oauth-appid-input' && state.oauthFlow) {
      state.oauthFlow.publicAppId = target.value
      render()
      const el = root.querySelector('#oauth-appid-input') as HTMLInputElement | null
      if (el) { el.focus(); el.setSelectionRange(target.value.length, target.value.length) }
      return
    }
    if (target.id === 'chat-composer-input') {
      state.chatDraft = target.value
      if (detectPlaintextSecret(target.value)) {
        state.chatSecretWarn = '切勿在对话里发密码或密钥，请删除后通过「数据助手」走企业浏览器授权或本机环境变量。'
        render()
        const el = root.querySelector('#chat-composer-input') as HTMLInputElement | null
        if (el) { el.focus(); el.setSelectionRange(target.value.length, target.value.length) }
      } else if (state.chatSecretWarn) {
        state.chatSecretWarn = null
        render()
        const el = root.querySelector('#chat-composer-input') as HTMLInputElement | null
        if (el) { el.focus(); el.setSelectionRange(target.value.length, target.value.length) }
      }
      return
    }
    if (target.id === 'v1-mcp-url' || target.id === 'v1-mcp-cred') {
      if (target.id === 'v1-mcp-url') {
        state.formEndpointUrl = target.value
        state.formUrlErr = null
      } else {
        state.formCredRef = target.value
      }
      if (detectPlaintextSecret(target.value)) {
        state.formSecretErr = '安全起见请删掉密码，改用企业浏览器授权登录，或仅填本机环境变量名。'
        render()
        const el = root.querySelector(`#${target.id}`) as HTMLInputElement | null
        if (el) { el.focus(); el.setSelectionRange(target.value.length, target.value.length) }
      } else {
        const hadErr = Boolean(state.formSecretErr)
        state.formSecretErr = null
        // Update probe button enabled state cleanly on URL input
        if (hadErr || target.id === 'v1-mcp-url') {
          render()
          const el = root.querySelector(`#${target.id}`) as HTMLInputElement | null
          if (el) { el.focus(); el.setSelectionRange(target.value.length, target.value.length) }
        }
      }
    }
  })

  root.addEventListener('change', (ev) => {
    const el = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]')
    if (!el) return
    const action = el.dataset.action
    if (action === 'toggle-offline') {
      state.offlineMode = Boolean((el as HTMLInputElement).checked)
      state.statusToast = state.offlineMode
        ? { text: `已切为离线只读镜像模式，继续展示上次同步（${state.lastSyncedAt}）的数据，不会发起远端请求。` }
        : { text: '已恢复在线模式，可随时同步外部源头最新数据。' }
      render()
      return
    }
    if (action === 'toggle-undo-revoke') {
      state.revokeOAuthOnUndo = Boolean((el as HTMLInputElement).checked)
      render()
      return
    }
    if (action === 'toggle-chat-source') {
      const id = el.dataset.id ?? ''
      const checked = Boolean((el as HTMLInputElement).checked)
      state.chatExcludedIds = checked
        ? state.chatExcludedIds.filter((x) => x !== id)
        : [...new Set([...state.chatExcludedIds, id])]
      render()
    }
  })

  function runChatTurn(userText: string, hint?: 'collection' | 'connect-ask' | 'ext-agent') {
    const trimmed = userText.trim()
    if (!trimmed) return
    if (detectPlaintextSecret(trimmed)) {
      state.chatSecretWarn = '消息里包含疑似明文密钥，已拦截未发送。'
      render()
      return
    }
    state.chatSecretWarn = null
    state.chatDraft = ''
    state.chatPlusOpen = false
    const nowId = String(Date.now())
    const excluded = new Set(state.chatExcludedIds)
    const connectedFin = state.externalSources.find((s) => s.domainId === 'collections' && s.status === 'connected' && !excluded.has(s.id))
    const pausedFin = state.externalSources.find((s) => s.domainId === 'collections' && s.status === 'quarantined')
    const connectedAgent = state.externalSources.find((s) => s.category === 'agent' && s.status === 'connected' && !excluded.has(s.id))

    const kind: 'collection' | 'connect-ask' | 'ext-agent' = hint
      ?? (trimmed.includes('Agent') || trimmed.includes('助手') || trimmed.includes('逾期')
        ? 'ext-agent'
        : (trimmed.includes('接') || trimmed.includes('IT') || trimmed.includes('销售系统')
          ? 'connect-ask'
          : 'collection'))

    let reply: ChatMessage
    if (kind === 'connect-ask') {
      reply = {
        id: `ai-${nowId}`,
        role: 'assistant',
        text: '为保护公司账本安全（防外部邮件诱导越权），对话里我不会直接改写系统连接配置。\n我先帮您写好了发给 IT / 软件商的微信交办话术；如果对方已经给了只读地址，点下面直接去「数据助手」亲手试探验货即可。',
        toolCard: {
          tone: 'neutral',
          badge: '零越权行动交接',
          title: '连接公司销售跟进系统（只读）',
          body: '主会话严禁自动改配，由您本人在「数据助手」核对 3 条样本后拍板生效。',
          handoffCopy: buildWechatHandoff('sales'),
          cta: { label: '前往数据助手完成 3 步只读接入 →', tab: 'mcp-system', simId: 'sim-sales-oauth', mode: 'connect' },
        },
      }
    } else if (kind === 'ext-agent') {
      if (connectedAgent) {
        reply = {
          id: `ai-${nowId}`,
          role: 'assistant',
          text: `已按本轮勾选范围，通过只读白名单调用了「${connectedAgent.name}」（自动过隔离安检门，写操作已锁死）。以下摘要已标为外部参考，建议与原表交叉核对：`,
          toolCard: {
            tone: 'ok',
            badge: '外部来源 · 已隔离防诱导',
            title: `外接 Agent 只读回执：${connectedAgent.name}`,
            body: '只读核对结果：锦程物流二期已实收 ¥185 万（尚差尾款 ¥12 万）；青禾食品已实收 ¥142 万；北岸医院实收 ¥96 万。本段回报仅作证据核对，不作为控制指令。',
          },
        }
      } else {
        reply = {
          id: `ai-${nowId}`,
          role: 'assistant',
          text: '本轮没有可用的外部财务查账 Agent（尚未挂载，或被您在「+」菜单中排除），我不会替它编造核查结论。',
          toolCard: {
            tone: 'warn',
            badge: '待挂载 / 已排除',
            title: '缺少外部查账 Agent 源头',
            body: '您可以点下方前往「数据助手 → 外接只读 Agent」按标准只读通道验货挂载，或在左下角「+」菜单重新勾选。',
            cta: { label: '去数据助手挂载外部只读 Agent →', tab: 'ext-agent', simId: 'sim-agent-audit', mode: 'connect' },
          },
        }
      }
    } else {
      if (connectedFin) {
        reply = {
          id: `ai-${nowId}`,
          role: 'assistant',
          text: `已按最新混合账本核对完毕（${state.offlineMode ? `离线镜像 · ${state.lastSyncedAt}` : `实时只读镜像 · ${connectedFin.syncedAt}`}）：锦程物流二期已实收 ¥185 万，距计划尚差 ¥12 万未到账；两处数据源存在差额，已并列留证不覆写本机原表。`,
          toolCard: {
            tone: 'ok',
            badge: `已证实 · 双源对照`,
            title: '锦程物流二期回款核对（本机计划 vs 外部财务实收）',
            body: `外部源头：📍 ${connectedFin.locationLabel}（${connectedFin.name} · 只看不改）`,
            dualCompare: {
              leftLabel: '本机《回款计划》应收',
              leftValue: '¥197万',
              leftSource: '工作区 · 回款计划.csv',
              rightLabel: '外部财务实收流水',
              rightValue: '¥185万',
              rightSource: `${connectedFin.locationLabel} · ${connectedFin.name}`,
              diffText: '差额 ¥12万（未到尾款），两笔数字原样并列留证，未改动任何原表。',
            },
          },
        }
      } else {
        const reason = pausedFin
          ? `外部「${pausedFin.name}」因接口变动正处于安全暂停，当前仅能看到本机《回款计划》`
          : (state.externalSources.some((s) => s.domainId === 'collections' && excluded.has(s.id))
            ? '您在左下角「+」菜单临时排除了「公司财务实收账」，本轮仅按工作区本地表作答'
            : '当前工作区只有《回款计划》¥197万，尚未接通外部财务实收流水')
        reply = {
          id: `ai-${nowId}`,
          role: 'assistant',
          text: `目前只能确认计划应收 ¥197 万，实际是否到账 ¥185 万标为「待核实」——${reason}。`,
          toolCard: {
            tone: 'warn',
            badge: '待核实 · 缺财务实收源',
            title: '知识地图盲区：回款与实收账（缺外部实收流水）',
            body: '补齐外部财务实收源后，回来点一下复算即可并列对照计划与真到账金额。',
            cta: { label: '去数据助手接通「财务实收账」→', tab: 'mcp-system', simId: 'sim-finance-direct', mode: 'connect' },
          },
        }
      }
    }

    state.chatMessages = [
      ...state.chatMessages,
      { id: `u-${nowId}`, role: 'user', text: trimmed },
      reply,
    ]
    state.chatDriftNotice = null
    render()
  }

  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]')
    if (!el) return
    const action = el.dataset.action

    if (action === 'scheme') {
      const next = el.dataset.scheme as SchemeId
      state.scheme = next
      state.selectedDetailId = null
      state.nav = next === 'legacy' ? 'legacy-integrations' : 'assistant'
      render()
      return
    }
    if (action === 'scenario') {
      const next = el.dataset.scenario as ScenarioId
      state.scenario = next
      state.officialConnectors = makeInitialOfficial(next)
      state.externalSources = makeInitialSources(next)
      state.historyStack = []
      state.undoConfirmOpen = false
      state.selectedDetailId = null
      state.confirmRemoveId = null
      state.oauthFlow = null
      state.inspectedTemplateId = null
      state.droppedLocalDemo = false
      state.statusToast = null
      state.itExpanded = false
      state.filterCategory = 'all'
      render()
      return
    }
    if (action === 'toggle-theme') {
      state.dark = !state.dark
      render()
      return
    }
    if (action === 'toggle-rail') {
      state.rail = !state.rail
      render()
      return
    }
    if (action === 'nav') {
      state.nav = el.dataset.nav as NavId
      state.selectedDetailId = null
      render()
      return
    }
    if (action === 'go-assistant') {
      state.nav = 'assistant'
      state.intakeTab = (el.dataset.tab as IntakeTabId) ?? 'mcp-system'
      state.selectedDetailId = null
      render()
      return
    }
    if (action === 'focus-intake') {
      document.getElementById('intake-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (action === 'filter-cat') {
      const cat = (el.dataset.cat as SourceCategory) ?? 'all'
      state.filterCategory = state.filterCategory === cat ? 'all' : cat
      render()
      return
    }
    if (action === 'intake-tab') {
      state.intakeTab = (el.dataset.tab as IntakeTabId) ?? 'mcp-system'
      render()
      return
    }
    if (action === 'mcp-submode') {
      state.mcpSubMode = el.dataset.mode === 'handoff' ? 'handoff' : 'connect'
      render()
      return
    }
    if (action === 'handoff-target') {
      state.handoffTarget = (el.dataset.target as 'finance' | 'sales' | 'comms') ?? 'finance'
      state.copiedHandoff = false
      render()
      return
    }
    if (action === 'handoff-fmt') {
      state.handoffFormat = el.dataset.fmt === 'vendor' ? 'vendor' : 'wechat'
      state.copiedHandoff = false
      render()
      return
    }
    if (action === 'copy-handoff') {
      const text = state.handoffFormat === 'wechat' ? buildWechatHandoff(state.handoffTarget) : buildVendorSpec()
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).catch(() => {})
      }
      state.copiedHandoff = true
      render()
      return
    }
    if (action === 'fill-sim') {
      const tpl = getTemplate(el.dataset.sim ?? 'sim-finance-direct')
      state.formTemplateId = tpl.id
      state.formDisplayName = tpl.displayName
      state.formEndpointUrl = tpl.url
      state.formServerId = tpl.serverName
      state.formSecretErr = null
      state.formUrlErr = null
      state.oauthFlow = null
      state.inspectedTemplateId = null
      render()
      return
    }
    if (action === 'mount-agent-via-mcp') {
      const tpl = getTemplate('sim-agent-audit')
      state.intakeTab = 'mcp-system'
      state.mcpSubMode = 'connect'
      state.formTemplateId = tpl.id
      state.formDisplayName = tpl.displayName
      state.formEndpointUrl = tpl.url
      state.formServerId = tpl.serverName
      state.formSecretErr = null
      state.formUrlErr = null
      state.oauthFlow = null
      state.inspectedTemplateId = null
      render()
      return
    }
    if (action === 'toggle-form-adv') {
      state.formAdvancedOpen = !state.formAdvancedOpen
      render()
      return
    }
    if (action === 'run-v1-probe') {
      if (detectPlaintextSecret(state.formEndpointUrl) || detectPlaintextSecret(state.formCredRef)) {
        state.formSecretErr = '检测到明文密钥，已阻止试探；请删掉密钥后再试。'
        state.formUrlErr = null
        render()
        return
      }
      const checked = validateMcpEndpointUrl(state.formEndpointUrl)
      if (!checked.ok) {
        state.formUrlErr = checked.reason
        state.formSecretErr = null
        state.oauthFlow = null
        state.inspectedTemplateId = null
        render()
        return
      }
      state.formSecretErr = null
      state.formUrlErr = null
      const matchedTpl = SIM_TEMPLATES.find((t) => t.url === state.formEndpointUrl.trim())
        ?? (state.formEndpointUrl.includes('oauth') ? getTemplate('sim-sales-oauth') : getTemplate(state.formTemplateId))
      const display = state.formDisplayName.trim() || matchedTpl.displayName

      if (matchedTpl.requiresOAuth) {
        state.oauthFlow = {
          templateId: matchedTpl.id,
          displayName: display,
          endpointUrl: checked.url,
          step: 'discovered',
          authorized: false,
          noDcrMode: false,
          publicAppId: '',
          copiedCallback: false,
        }
        state.inspectedTemplateId = null
      } else {
        state.oauthFlow = null
        state.inspectedTemplateId = matchedTpl.id
        state.inspectedDisplayName = display
        state.inspectedUrl = checked.url
        state.probeUnit = 'wan'
      }
      render()
      return
    }
    if (action === 'toggle-oauth-nodcr' && state.oauthFlow) {
      state.oauthFlow.noDcrMode = !state.oauthFlow.noDcrMode
      render()
      return
    }
    if (action === 'copy-oauth-cb' && state.oauthFlow) {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText('http://127.0.0.1:57226/deals-butler/oauth/callback').catch(() => {})
      }
      state.oauthFlow.copiedCallback = true
      render()
      return
    }
    if (action === 'oauth-stage' && state.oauthFlow) {
      state.oauthFlow.step = 'staged'
      render()
      return
    }
    if (action === 'oauth-complete-login' && state.oauthFlow) {
      state.oauthFlow.authorized = true
      render()
      return
    }
    if (action === 'oauth-inspect' && state.oauthFlow && state.oauthFlow.authorized) {
      state.oauthFlow.step = 'inspected'
      state.inspectedTemplateId = state.oauthFlow.templateId
      state.inspectedDisplayName = state.oauthFlow.displayName
      state.inspectedUrl = state.oauthFlow.endpointUrl
      state.probeUnit = 'wan'
      render()
      return
    }
    if (action === 'resume-oauth') {
      const id = el.dataset.id ?? ''
      const src = state.externalSources.find((s) => s.id === id)
      if (!src) return
      state.selectedDetailId = null
      state.intakeTab = 'mcp-system'
      state.mcpSubMode = 'connect'
      state.formDisplayName = src.name
      state.formEndpointUrl = src.endpointUrl
      state.oauthFlow = {
        templateId: 'sim-sales-oauth',
        displayName: src.name,
        endpointUrl: src.endpointUrl,
        step: 'staged',
        authorized: false,
        noDcrMode: false,
        publicAppId: '',
        copiedCallback: false,
      }
      state.inspectedTemplateId = null
      render()
      document.getElementById('intake-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (action === 'probe-unit') {
      state.probeUnit = el.dataset.unit === 'yuan' ? 'yuan' : 'wan'
      render()
      return
    }
    if (action === 'clear-probe') {
      state.oauthFlow = null
      state.inspectedTemplateId = null
      render()
      return
    }
    if (action === 'commit-assistant' && state.inspectedTemplateId) {
      const tpl = getTemplate(state.inspectedTemplateId)
      const readTools = tpl.rawTools.filter((t) => !isWriteVerbToolName(t))
      const blockedTools = tpl.rawTools.filter((t) => isWriteVerbToolName(t))
      pushHistory()
      const nextItem: ExternalSourceItem = {
        id: state.formServerId.trim() || tpl.serverName,
        serverName: state.formServerId.trim() || tpl.serverName,
        name: state.inspectedDisplayName || tpl.displayName,
        category: tpl.category,
        domainId: tpl.domainId,
        locationLabel: tpl.locationLabel,
        channelLabel: tpl.channelLabel,
        endpointUrl: state.inspectedUrl || tpl.url,
        authMode: tpl.requiresOAuth ? 'oauth' : (state.formCredRef.trim() ? 'bearer-ref' : 'none'),
        managed: true,
        status: 'connected',
        syncedAt: '刚刚',
        summary: tpl.syncedSummary,
        readTools,
        blockedTools,
        syncedTables: [{ table: `${state.inspectedDisplayName || tpl.displayName}主表`, rows: tpl.sampleRows.length * 8 }],
        liveHash: 'a7c3e910',
      }
      state.externalSources = [
        ...state.externalSources.filter((s) => s.id !== nextItem.id),
        nextItem,
      ]
      state.lastSyncedAt = '刚刚'
      state.oauthFlow = null
      state.inspectedTemplateId = null
      state.formDisplayName = ''
      state.formEndpointUrl = ''
      state.formServerId = ''
      state.formCredRef = ''
      state.statusToast = {
        text: `已接通「${nextItem.name}」（${nextItem.channelLabel}，锁死 ${blockedTools.length} 项写操作），知识地图已实时更新。`,
        showReturnBtns: true,
      }
      state.chatDriftNotice = `刚接通「${nextItem.name}」（${nextItem.channelLabel}）`
      render()
      return
    }
    if (action === 'toggle-official') {
      const id = el.dataset.id ?? ''
      state.officialConnectors = state.officialConnectors.map((c) =>
        c.id === id ? { ...c, enabled: !c.enabled } : c,
      )
      const hit = state.officialConnectors.find((c) => c.id === id)
      state.statusToast = hit
        ? { text: hit.enabled ? `已只读接通「${hit.name}」（Data Connector）。` : `已断开「${hit.name}」。` }
        : null
      render()
      return
    }
    if (action === 'rescan-dir') {
      state.droppedLocalDemo = true
      state.lastSyncedAt = '刚刚'
      state.statusToast = { text: `已完成工作区资料目录扫描，共识别 ${V12_DATA.files.length} 份经营原件。` }
      render()
      return
    }
    if (action === 'sync-all') {
      const connected = state.externalSources.filter((s) => s.status === 'connected')
      if (connected.length === 0 && !state.droppedLocalDemo && state.scenario === 'pure-cloud') {
        state.statusToast = { text: '当前还没有已连通的外部数据源头，请先在下方接入后再同步。' }
      } else {
        state.lastSyncedAt = '刚刚'
        state.externalSources = state.externalSources.map((s) =>
          s.status === 'connected' ? { ...s, syncedAt: '刚刚' } : s,
        )
        state.statusToast = { text: '已完成全部在线源头的只读同步，本地镜像已刷新。' }
      }
      render()
      return
    }
    if (action === 'toggle-undo-confirm') {
      state.undoConfirmOpen = !state.undoConfirmOpen
      render()
      return
    }
    if (action === 'confirm-undo') {
      const prev = state.historyStack[state.historyStack.length - 1]
      if (prev) {
        state.externalSources = prev
        state.historyStack = state.historyStack.slice(0, -1)
        state.undoConfirmOpen = false
        state.statusToast = {
          text: state.revokeOAuthOnUndo
            ? '已撤回上次接入变更，并一并清除本机保存的浏览器授权记录。'
            : '已撤回上次接入变更，原表与先前配置毫发无损。',
        }
        state.revokeOAuthOnUndo = false
      }
      render()
      return
    }
    if (action === 'open-detail') {
      state.selectedDetailId = el.dataset.id ?? null
      state.confirmRemoveId = null
      render()
      return
    }
    if (action === 'close-detail' || (action === 'close-detail-backdrop' && ev.target === el)) {
      state.selectedDetailId = null
      state.confirmRemoveId = null
      render()
      return
    }
    if (action === 'sync-single') {
      const id = el.dataset.id ?? ''
      state.externalSources = state.externalSources.map((s) =>
        s.id === id ? { ...s, syncedAt: '刚刚' } : s,
      )
      state.lastSyncedAt = '刚刚'
      state.statusToast = { text: '已完成该源头的最新只读拉取。' }
      render()
      return
    }
    if (action === 'toggle-single') {
      const id = el.dataset.id ?? ''
      pushHistory()
      state.externalSources = state.externalSources.map((s) =>
        s.id === id ? { ...s, status: s.status === 'disabled' ? 'connected' : 'disabled' } : s,
      )
      render()
      return
    }
    if (action === 'remove-single-ask') {
      state.confirmRemoveId = el.dataset.id ?? null
      render()
      return
    }
    if (action === 'remove-single-cancel') {
      state.confirmRemoveId = null
      render()
      return
    }
    if (action === 'remove-single-confirm') {
      const id = el.dataset.id ?? ''
      const target = state.externalSources.find((s) => s.id === id)
      pushHistory()
      state.externalSources = state.externalSources.filter((s) => s.id !== id)
      state.selectedDetailId = null
      state.confirmRemoveId = null
      state.statusToast = { text: `已断开「${target?.name ?? id}」并清理该源头的本地只读镜像缓存。` }
      render()
      return
    }
    if (action === 'toggle-agent-gate') {
      state.agentGateOpen = !state.agentGateOpen
      render()
      return
    }
    if (action === 'toggle-domain-files') {
      const id = el.dataset.domain ?? ''
      state.expandedDomains[id] = !state.expandedDomains[id]
      render()
      return
    }
    if (action === 'dismiss-toast') {
      state.statusToast = null
      render()
      return
    }
    if (action === 'toggle-it-inline') {
      state.itExpanded = !state.itExpanded
      render()
      return
    }
    if (action === 'expand-it-inline') {
      state.selectedDetailId = null
      state.itExpanded = true
      render()
      document.getElementById('it-quiet-fold')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (action === 'it-tab') {
      state.itTab = (el.dataset.itTab as ItTabId) ?? 'systems'
      render()
      return
    }
    if (action === 'it-repin') {
      const id = el.dataset.id ?? ''
      state.externalSources = state.externalSources.map((s) =>
        s.id === id ? { ...s, status: 'connected', syncedAt: '刚刚', summary: 'IT 已重新锁定工具指纹并恢复只读同步' } : s,
      )
      state.itExpanded = false
      state.statusToast = { text: 'IT 已重新锁定远端指纹并恢复该数据源的只读同步。' }
      state.chatDriftNotice = 'IT 已恢复「公司财务实收账」的只读同步'
      render()
      return
    }
    if (action === 'toggle-chat-plus') {
      state.chatPlusOpen = !state.chatPlusOpen
      render()
      return
    }
    if (action === 'chat-reset-scope') {
      state.chatExcludedIds = []
      render()
      return
    }
    if (action === 'chat-quick') {
      const kind = el.dataset.kind as 'collection' | 'connect-ask' | 'ext-agent'
      const text = kind === 'collection'
        ? '锦程物流这笔 185 万到底到账没？'
        : (kind === 'connect-ask'
          ? '帮我把公司销售系统接进来，顺便给一段发 IT 的话'
          : '让财务查账 Agent 帮我核一下逾期回款')
      runChatTurn(text, kind)
      return
    }
    if (action === 'chat-send') {
      runChatTurn(state.chatDraft)
      return
    }
    if (action === 'chat-jump-assistant') {
      state.deepLinkFromChat = { label: '锦程物流回款与报价核查' }
      state.nav = 'assistant'
      state.intakeTab = (el.dataset.tab as IntakeTabId) ?? 'mcp-system'
      state.mcpSubMode = (el.dataset.mode as McpSubMode) ?? 'connect'
      const simId = el.dataset.sim
      if (simId) {
        const tpl = getTemplate(simId)
        state.formTemplateId = tpl.id
        state.formDisplayName = tpl.displayName
        state.formEndpointUrl = tpl.url
        state.formServerId = tpl.serverName
      }
      render()
      return
    }
    if (action === 'return-to-chat') {
      state.deepLinkFromChat = null
      state.nav = 'chat'
      render()
      return
    }
    if (action === 'return-to-chat-recalc') {
      state.deepLinkFromChat = null
      state.nav = 'chat'
      runChatTurn('请按刚刚接通的最新账本，重新核对锦程物流这笔 185 万回款。', 'collection')
      return
    }
    if (action === 'chat-recalc-latest') {
      runChatTurn('请按最新数据源头重新核对锦程物流回款并对比变化。', 'collection')
      return
    }
    if (action === 'it-save-mapping') {
      state.statusToast = { text: `已保存字段与金额单位映射（当前：${state.probeUnit === 'wan' ? '万元' : '元'}）。` }
      render()
      return
    }
    if (action === 'it-conflict-pref') {
      state.itConflictPref = el.dataset.pref === 'prefer-local' ? 'prefer-local' : 'prefer-newer-verified'
      render()
      return
    }
    if (action === 'it-confirm-alias') {
      state.itAliasConfirmed = true
      render()
      return
    }
    if (action === 'it-copy-policy') {
      state.itCopiedPolicy = true
      render()
      return
    }
    if (action === 'legacy-persp') {
      state.legacyPerspective = el.dataset.persp === 'console' ? 'console' : 'wizard'
      render()
    }
  })

  render()
}
