/**
 * 面向下游定制与接入的 4 个标准扩展口子（零 Node 依赖，严格对齐 DSH 0.3.0-rc.4 契约）：
 * 1. L0 / L1 / L2 连接器与自定义只读 MCP 槽位（对齐 @deepseek-ai/dsh-feishu / dsh-dingtalk / dsh-mcp-client / ctx.tools.guard）；
 * 2. 业务规则 规则.json 定制与校验（对齐 packages/dsh-deals-butler/src/engine/rules.ts）；
 * 3. 可直接复制的 DSH overlay YAML（dsh --patch）与只读守卫策略导出（零明文密钥，全走 ${credential:...}）；
 * 4. 模型提供商口子（llm-pi-ai / DeepSeek API / 自定义网关）+ 诚实的本地确定性自然语言路由模拟器。
 */
import {
  IMPERFECT_OVERLAY,
  buildEvidenceIndex,
  buildSessionScenarios,
  getPrimaryHistoryBaseline,
  getPrimaryQuote,
  getPrimaryQuoteInput,
  type DataRealityMode,
  type EvidenceChipRef,
  type SessionScenario,
} from './cross-links.ts'
import { REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  INPUT_BOUNDS,
  evaluateQuoteSandbox,
  formatBps,
  formatCents,
  formatPersonDays,
  formatSignedBps,
  formatSignedCents,
  formatWanFromCents,
  parsePercentInputToBps,
  parseStrictInt,
  parseWanInputToCents,
  type QuoteRules,
  type SandboxPatch,
} from './quote-engine.ts'

export type ConnectorLayer = 'L0' | 'L1' | 'L2'
export type ConnectorAdapterKind = 'builtin-l0' | 'dsh-connector' | 'mcp-stdio' | 'mcp-http'
export type ConnectorSimStatus = 'connected' | 'lagging' | 'disabled'

export interface ConnectorSpec {
  id: string
  layer: ConnectorLayer
  name: string
  adapterKind: ConnectorAdapterKind
  dshPackage?: string
  serverName: string
  enabled: boolean
  simStatus: ConnectorSimStatus
  lagDays?: number
  lastSync?: string
  endpointOrCommand: string
  args?: string[]
  credentialRef: string
  toolLoading: 'on-demand' | 'eager'
  discoveredTools: string[]
  reconciliationMode?: 'separate-books'
  notes: string
  isCustom?: boolean
}

export interface GuardPartition {
  allowed: string[]
  denied: { tool: string; kind: 'write-verb' | 'default-deny'; reason: string }[]
}

export interface ConnectorProbeResult {
  ok: boolean
  connectorId: string
  simulatedLatencyLabel: string
  allowed: string[]
  denied: { tool: string; kind: 'write-verb' | 'default-deny'; reason: string }[]
  summary: string
  warnings: string[]
}

export interface LiveOverviewFigures {
  targetCents: number
  signedCents: number
  highConfidenceCents: number
  gapCents: number
  includedDealCount: number
  includedCustomers: string[]
}

export type ReasoningEffort = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type LlmProtocol =
  | 'local-deterministic-sim'
  | 'deepseek-api'
  | 'openai-completions'
  | 'openai-responses'
  | 'anthropic-messages'
  | 'google-generative-ai'

export interface LlmProviderDraft {
  mode: 'local-sim' | 'custom-provider'
  providerId: string
  displayName: string
  protocol: LlmProtocol
  baseURL: string
  apiKeyEnv: string
  modelId: string
  reasoningEffort: ReasoningEffort
}

export interface CustomRulesOverride {
  floorMarginBps: number
  targetMarginBps: number
  maxStandardWarrantyYears: number
  minAdvanceRatioBps: number
  fundingDaysAlert: number
  stagnationDays: number
  promiseBubbleDays: number
  highConfidenceMinBps: number
}

export type FreeformRouteResult =
  | { kind: 'scenario'; intentLabel: string; routeBadge: string; scenario: SessionScenario }
  | {
      kind: 'guard-blocked'
      intentLabel: string
      routeBadge: string
      blockedTool: string
      reason: string
      safeAlternative: string
    }
  | { kind: 'fallback'; routeBadge: string; notice: string; suggestions: string[] }

const BUILTIN_ALLOWED_TOOLS = new Set([
  'deals_scan',
  'deals_overview',
  'deals_health',
  'deals_quote',
  'deals_snapshot',
])

const WRITE_TOOL_PATTERN =
  /(^|_)(send|create|update|delete|remove|edit|write|post|approve|reject|pay|reply|patch|set|modify|submit|cancel|issue|transfer|trigger|exec|run|push|upload|archive|close|sign|revoke)(_|$)/i

const READ_ALLOWLIST_PATTERN =
  /(^|_)(read|list|get|fetch|search|query|find|lookup|describe|inspect|stat|count|check|verify|preview|readonly)(_|$)/i

const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const CREDENTIAL_REF_PATTERN = /^[A-Z_][A-Z0-9_]*$/
const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/

/** 校验 DSH mcp-client 的 serverName 规则：`[A-Za-z0-9_-]{1,32}`。 */
export function validateServerName(raw: string): { ok: true; value: string } | { ok: false; reason: string } {
  const value = raw.trim()
  if (!SERVER_NAME_PATTERN.test(value)) {
    return { ok: false, reason: 'serverName 须为 1–32 位字母、数字、下划线或连字符' }
  }
  return { ok: true, value }
}

/** 校验 DSH CredentialRef（POSIX 环境变量引用名，拒绝明文密钥值）。 */
export function validateCredentialRef(raw: string): { ok: true; value: string } | { ok: false; reason: string } {
  const value = raw.trim()
  if (value === '') return { ok: true, value: '' }
  if (!CREDENTIAL_REF_PATTERN.test(value)) {
    return { ok: false, reason: '凭据引用须为 POSIX 大写环境变量名（如 KINGDEE_READ_TOKEN），绝不能粘贴明文密钥' }
  }
  return { ok: true, value }
}

/** 模拟 DSH `ctx.tools.guard()` 的默认拒绝（default-deny）只读白名单裁剪。 */
export function evaluateReadOnlyGuard(tools: string[]): GuardPartition {
  const allowed: string[] = []
  const denied: { tool: string; kind: 'write-verb' | 'default-deny'; reason: string }[] = []
  const seen = new Set<string>()
  for (const raw of tools) {
    const tool = raw.trim()
    if (!tool || seen.has(tool)) continue
    seen.add(tool)
    if (BUILTIN_ALLOWED_TOOLS.has(tool)) {
      allowed.push(tool)
      continue
    }
    if (WRITE_TOOL_PATTERN.test(tool)) {
      denied.push({ tool, kind: 'write-verb', reason: 'ctx.tools.guard() 单调拒绝写/发/删/审批工具' })
      continue
    }
    if (READ_ALLOWLIST_PATTERN.test(tool)) {
      allowed.push(tool)
      continue
    }
    denied.push({
      tool,
      kind: 'default-deny',
      reason: '未列入只读白名单，默认拒绝（需管理员核准为只读后放行）',
    })
  }
  return { allowed, denied }
}

/**
 * 纯整数分/基点计算 M1 高置信在途与缺口（严格对齐 engine/overview.ts 口径，绝不 clamp 负缺口）。
 */
export function computeLiveOverviewFigures(highConfidenceMinBps: number): LiveOverviewFigures {
  const targetCents = REAL_SNAPSHOT.overview.figures.targetCents
  const signedCents = REAL_SNAPSHOT.overview.figures.signedCents
  const qMatch = REAL_SNAPSHOT.quarter.match(/^(\d{4})Q([1-4])$/)
  const year = qMatch ? Number(qMatch[1]) : 2026
  const qNum = qMatch ? Number(qMatch[2]) : 4
  const startMonth = (qNum - 1) * 3 + 1
  const endMonth = startMonth + 2
  const endDay = endMonth === 3 || endMonth === 12 ? 31 : 30
  const startDate = `${year}-${String(startMonth).padStart(2, '0')}-01`
  const endDate = `${year}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`
  const stageProbs = REAL_SOURCES.effectiveRules.stageProbabilitiesBps as Record<string, number>

  let highConfidenceBig = 0n
  let includedDealCount = 0
  const includedCustomers: string[] = []
  for (const opp of REAL_SNAPSHOT.health.opportunities) {
    if (opp.expectedCloseDate < startDate || opp.expectedCloseDate > endDate) continue
    const probBps = stageProbs[opp.stage] ?? 0
    if (probBps > 0 && probBps < 10000 && probBps >= highConfidenceMinBps) {
      highConfidenceBig += BigInt(opp.amountCents)
      includedDealCount += 1
      includedCustomers.push(opp.customer)
    }
  }
  const gapBig = BigInt(targetCents) - BigInt(signedCents) - highConfidenceBig
  return {
    targetCents,
    signedCents,
    highConfidenceCents: Number(highConfidenceBig),
    gapCents: Number(gapBig),
    includedDealCount,
    includedCustomers,
  }
}

/** 各协议合法推理等级（严格对齐 DSH 0.3.0-rc.4 dsh-llm-deepseek 与 dsh-llm-pi-ai）。 */
export function allowedReasoningEfforts(protocol: LlmProtocol): readonly ReasoningEffort[] {
  if (protocol === 'deepseek-api') return ['off', 'low', 'high', 'max']
  if (protocol === 'google-generative-ai') return ['minimal', 'low', 'medium', 'high', 'xhigh']
  return ['off', 'low', 'medium', 'high']
}

/** 校验模型提供商配置草案（拒绝明文密钥、不安全 URL 或非法推理等级）。 */
export function validateLlmDraft(llm: LlmProviderDraft): Record<string, string> {
  if (llm.mode === 'local-sim') return {}
  const errors: Record<string, string> = {}
  if (llm.protocol !== 'deepseek-api') {
    if (!PROVIDER_ID_PATTERN.test(llm.providerId.trim())) {
      errors.providerId = 'Provider ID 须为 1–32 位小写字母、数字、下划线或连字符，且以字母或数字开头'
    }
    if (!llm.modelId.trim()) {
      errors.modelId = '请填写模型 ID'
    }
  }
  const cred = validateCredentialRef(llm.apiKeyEnv)
  if (!cred.ok) errors.apiKeyEnv = cred.reason
  const url = llm.baseURL.trim()
  if (!url) {
    errors.baseURL = '请填写 HTTPS 网关基础 URL（或本机 localhost/127.0.0.1）'
  } else if (
    !/^https:\/\/[^@\s?#]+$/.test(url) &&
    !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/[^@\s?#]*)?$/.test(url)
  ) {
    errors.baseURL = '基础 URL 须为不含账号密码/查询串/片段的 https:// 地址（或本机 http://localhost / 127.0.0.1）'
  }
  if (!allowedReasoningEfforts(llm.protocol).includes(llm.reasoningEffort)) {
    errors.reasoningEffort = `当前协议 ${llm.protocol} 不支持推理等级 "${llm.reasoningEffort}"`
  }
  return errors
}

/**
 * 5 个默认标准连接器槽位（不含任何演示公司名或演示路径，确保 empty 空态零演示残留）。
 */
export function createDefaultConnectors(reality: DataRealityMode): ConnectorSpec[] {
  const isEmpty = reality === 'empty'
  const isImperfect = reality === 'imperfect'
  return [
    {
      id: 'l0-local',
      layer: 'L0',
      name: 'L0 本地只读账本目录',
      adapterKind: 'builtin-l0',
      serverName: 'deals_local_l0',
      enabled: !isEmpty,
      simStatus: isEmpty ? 'disabled' : 'connected',
      endpointOrCommand: 'DEALS_DATA_DIR（环境变量或 Host 配置）',
      credentialRef: '',
      toolLoading: 'eager',
      discoveredTools: ['deals_scan', 'deals_overview', 'deals_health', 'deals_quote', 'deals_snapshot'],
      notes: '内置只读 CSV / 受限同名 .xlsx / Markdown 原件；唯一写入工具 deals_snapshot 仅落本地 快照/。',
    },
    {
      id: 'l1-mail-imap',
      layer: 'L1',
      name: '企业邮箱 IMAP 只读（EXAMINE）',
      adapterKind: 'mcp-stdio',
      serverName: 'corp_mail_ro',
      enabled: isImperfect,
      simStatus: isImperfect ? 'lagging' : 'disabled',
      ...(isImperfect ? { lagDays: IMPERFECT_OVERLAY.mailLagDays, lastSync: IMPERFECT_OVERLAY.mailLastSync } : {}),
      endpointOrCommand: 'node',
      args: ['./adapters/imap-readonly-mcp.js'],
      credentialRef: 'MAIL_IMAP_AUTH',
      toolLoading: 'on-demand',
      discoveredTools: ['imap_list_folders', 'imap_search_messages', 'imap_fetch_readonly', 'smtp_send_email', 'imap_delete_message'],
      notes: '强制 IMAP EXAMINE 只读（不改已读状态）；注意腾讯企业邮默认可能只同步最近 30 天。',
    },
    {
      id: 'l1-feishu',
      layer: 'L1',
      name: '飞书官方连接器',
      adapterKind: 'dsh-connector',
      dshPackage: '@deepseek-ai/dsh-feishu',
      serverName: 'feishu_ro',
      enabled: false,
      simStatus: 'disabled',
      endpointOrCommand: '@deepseek-ai/dsh-feishu（lark-cli）',
      credentialRef: 'FEISHU_USER_TOKEN',
      toolLoading: 'on-demand',
      discoveredTools: ['lark_doc_read', 'lark_bitable_list_records', 'lark_approval_get', 'lark_im_send_message', 'lark_doc_edit'],
      notes: '复用 DSH 0.3.0-rc.4 官方连接器；上线前须按只读 Scope 裁剪并由守卫拦截发消息/编辑工具。',
    },
    {
      id: 'l1-dingtalk',
      layer: 'L1',
      name: '钉钉官方连接器',
      adapterKind: 'dsh-connector',
      dshPackage: '@deepseek-ai/dsh-dingtalk',
      serverName: 'dingtalk_ro',
      enabled: false,
      simStatus: 'disabled',
      endpointOrCommand: '@deepseek-ai/dsh-dingtalk（dws）',
      credentialRef: 'DINGTALK_DWS_TOKEN',
      toolLoading: 'on-demand',
      discoveredTools: ['ding_doc_read', 'ding_notable_read', 'ding_approval_list', 'ding_robot_send', 'ding_approve_process'],
      notes: '复用 DSH 0.3.0-rc.4 官方连接器；仅启用文档/AI表格/审批读权限，隔离机器人群发与审批写工具。',
    },
    {
      id: 'l2-erp-haoyecai',
      layer: 'L2',
      name: '业财 / 应收只读适配（好业财 / 金蝶云星辰）',
      adapterKind: 'mcp-http',
      serverName: 'erp_finance_ro',
      enabled: isImperfect,
      simStatus: isImperfect ? 'connected' : 'disabled',
      endpointOrCommand: 'https://erp-readonly-mcp.internal.example/mcp',
      credentialRef: 'ERP_READONLY_TOKEN',
      toolLoading: 'on-demand',
      discoveredTools: ['erp_query_receivables', 'erp_list_contracts', 'erp_get_voucher', 'erp_create_voucher', 'erp_post_receipt'],
      reconciliationMode: 'separate-books',
      notes: '会计科目应收余额与业务合同回款计划口径不同，启用后强制并列展示、绝不混算。',
    },
  ]
}

/** 离线模拟连接器探测与只读守卫预演（零网络请求）。 */
export function simulateConnectorProbe(spec: ConnectorSpec): ConnectorProbeResult {
  const guard = evaluateReadOnlyGuard(spec.discoveredTools)
  const warnings: string[] = []
  const isDisabled = !spec.enabled || spec.simStatus === 'disabled'
  if (isDisabled) {
    warnings.push('当前处于停用态：真实环境下 DSH 不会挂载此连接器或发现其工具。')
  }
  if (spec.simStatus === 'lagging' && spec.lagDays !== undefined) {
    warnings.push(`同步已滞后 ${spec.lagDays} 天（最后成功 ${spec.lastSync ?? '未知'}），期间「未见异常」不可定论。`)
  }
  if (spec.adapterKind === 'mcp-http' && spec.endpointOrCommand.startsWith('http://')) {
    warnings.push('检测到明文 http:// 端点；生产环境仅允许内网 HTTPS 或本机回环地址。')
  }
  if (spec.reconciliationMode === 'separate-books') {
    warnings.push('业财口径隔离已开启：会计应收余额与合同回款现金流分开展示，禁止混算。')
  }
  const writeDenied = guard.denied.filter((d) => d.kind === 'write-verb').length
  const defaultDenied = guard.denied.filter((d) => d.kind === 'default-deny').length
  if (guard.denied.length > 0) {
    warnings.push(`只读守卫预演已拦截 ${guard.denied.length} 个工具（写/发/删/审批 ${writeDenied}，默认拒绝未知 ${defaultDenied}），模型不可见亦不可调用。`)
  }

  return {
    ok: !isDisabled,
    connectorId: spec.id,
    simulatedLatencyLabel: '离线模拟 · 0 ms（未发真实网络请求）',
    allowed: guard.allowed,
    denied: guard.denied,
    summary: isDisabled
      ? `离线预演（当前停用；启用后预计暴露 ${spec.discoveredTools.length} 个工具：放行 ${guard.allowed.length} 个只读，拦截 ${guard.denied.length} 个）。`
      : `共探测到 ${spec.discoveredTools.length} 个工具：放行 ${guard.allowed.length} 个只读工具，拦截 ${guard.denied.length} 个高危/未核准工具。`,
    warnings,
  }
}

export const LLM_PRESETS: readonly LlmProviderDraft[] = [
  {
    mode: 'local-sim',
    providerId: 'local-sim',
    displayName: '离线确定性路由模拟',
    protocol: 'local-deterministic-sim',
    baseURL: '',
    apiKeyEnv: '',
    modelId: 'deterministic-router-v2',
    reasoningEffort: 'off',
  },
  {
    mode: 'custom-provider',
    providerId: 'deepseek-api',
    displayName: 'DeepSeek API',
    protocol: 'deepseek-api',
    baseURL: 'https://api.deepseek.com/anthropic',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    modelId: 'deepseek-v4-pro',
    reasoningEffort: 'high',
  },
  {
    mode: 'custom-provider',
    providerId: 'corp-gateway',
    displayName: '企业自建网关 (OpenAI Compatible)',
    protocol: 'openai-completions',
    baseURL: 'https://llm-gateway.internal.example/v1',
    apiKeyEnv: 'CORP_LLM_API_KEY',
    modelId: 'qwen-max-internal',
    reasoningEffort: 'medium',
  },
  {
    mode: 'custom-provider',
    providerId: 'anthropic-custom',
    displayName: 'Anthropic Messages',
    protocol: 'anthropic-messages',
    baseURL: 'https://api.anthropic.com',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    modelId: 'claude-sonnet-4-6',
    reasoningEffort: 'high',
  },
  {
    mode: 'custom-provider',
    providerId: 'gemini-custom',
    displayName: 'Gemini API',
    protocol: 'google-generative-ai',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta',
    apiKeyEnv: 'GEMINI_API_KEY',
    modelId: 'gemini-2.5-pro',
    reasoningEffort: 'medium',
  },
] as const

export function createDefaultLlmDraft(): LlmProviderDraft {
  return { ...LLM_PRESETS[0] }
}

/** 读取仓库真实 loadRules(DATA_DIR) 产出的默认规则覆盖对象。 */
export function getDefaultRulesOverride(): CustomRulesOverride {
  const r = REAL_SOURCES.effectiveRules
  return {
    floorMarginBps: r.quote.floorMarginBps,
    targetMarginBps: r.quote.targetMarginBps,
    maxStandardWarrantyYears: r.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: r.quote.minAdvanceRatioBps,
    fundingDaysAlert: r.quote.fundingDaysAlert,
    stagnationDays: r.risk.stagnationDays,
    promiseBubbleDays: r.risk.promiseBubbleDays,
    highConfidenceMinBps: r.highConfidenceMinBps,
  }
}

export function isRulesModified(override: CustomRulesOverride): boolean {
  const def = getDefaultRulesOverride()
  return (Object.keys(def) as (keyof CustomRulesOverride)[]).some((k) => override[k] !== def[k])
}

export function toQuoteRules(override: CustomRulesOverride): QuoteRules {
  return {
    floorMarginBps: override.floorMarginBps,
    targetMarginBps: override.targetMarginBps,
    maxStandardWarrantyYears: override.maxStandardWarrantyYears,
    minAdvanceRatioBps: override.minAdvanceRatioBps,
    fundingDaysAlert: override.fundingDaysAlert,
  }
}

/** 导出与 packages/dsh-deals-butler/src/engine/rules.ts 完全兼容的 规则.json（仅白名单合法键）。 */
export function buildExportedRulesJson(override: CustomRulesOverride): string {
  const base = REAL_SOURCES.effectiveRules
  const payload = {
    highConfidenceMinBps: override.highConfidenceMinBps,
    risk: {
      stagnationDays: override.stagnationDays,
      signalWindowDays: base.risk.signalWindowDays,
      promiseBubbleDays: override.promiseBubbleDays,
      pipelineIncreaseBps: base.risk.pipelineIncreaseBps,
      healthRiskMinRisks: base.risk.healthRiskMinRisks,
    },
    quote: {
      floorMarginBps: override.floorMarginBps,
      targetMarginBps: override.targetMarginBps,
      maxStandardWarrantyYears: override.maxStandardWarrantyYears,
      minAdvanceRatioBps: override.minAdvanceRatioBps,
      fundingDaysAlert: override.fundingDaysAlert,
      historyDeviationThresholdBps: base.quote.historyDeviationThresholdBps,
      minHistoricalSamples: base.quote.minHistoricalSamples,
    },
  }
  return JSON.stringify(payload, null, 2)
}

function yamlStr(value: string): string {
  return JSON.stringify(value)
}

/**
 * 导出严格对齐 DSH 0.3.0-rc.4 真实 loader patch 语义的 `dsh --patch` overlay YAML：
 * - 官方独立连接器包（@deepseek-ai/dsh-feishu / dsh-dingtalk）不预装在主包内，以注释给出安装命令；
 * - MCP 客户端行通过顶层 `- insert:` 挂载 `@deepseek-ai/dsh-mcp-client`；
 * - 模型配置通过顶层目标行补丁（`- id: llm-deepseek` / `- id: llm-pi-ai`）覆写内置行，绝不放进 `- insert:`；
 * - 绝不含明文密钥：所有凭据引用一律走 `${credential:<ENV>}` 或 `apiKeyEnv`。
 */
export function buildCordisOverlayYaml(connectors: ConnectorSpec[], llm: LlmProviderDraft): string {
  const headerLines: string[] = [
    '# 生意管家下游定制 overlay（供 dsh --patch company-overlay.cordis.yml 使用）',
    '# 安全约定：零明文密钥；所有凭据引用均在 $DSH_HOME/.credentials.yaml 或启动环境中配置。',
    '# 只读边界：所有外部 MCP/连接器必须同时受 ctx.tools.guard() 默认拒绝只读白名单保护。',
    '# 注意：内置 L0 目录由 Host deals-butler 行的 dataDir 或环境变量 DEALS_DATA_DIR 指定。',
  ]

  const mcpLines: string[] = []
  let hasExternalConnectorComment = false
  for (const spec of connectors) {
    if (!spec.enabled || spec.adapterKind === 'builtin-l0') continue
    if (spec.adapterKind === 'dsh-connector' && spec.dshPackage) {
      hasExternalConnectorComment = true
      headerLines.push(`# 前置安装独立连接器包（未预装于主发行包）：dsh plugin --profile <profile> add ${spec.dshPackage}`)
      headerLines.push(`# 安装并在企业后台仅授予只读 Scope 后启用 ${spec.name}（serverName: ${spec.serverName}）`)
      continue
    }
    if (spec.adapterKind === 'mcp-stdio') {
      mcpLines.push(`    - id: mcp-server-${spec.serverName}`)
      mcpLines.push("      name: '@deepseek-ai/dsh-mcp-client'")
      mcpLines.push('      config:')
      mcpLines.push(`        serverName: ${yamlStr(spec.serverName)}`)
      mcpLines.push("        transport: 'stdio'")
      mcpLines.push(`        command: ${yamlStr(spec.endpointOrCommand)}`)
      const args = spec.args ?? []
      if (args.length === 0) {
        mcpLines.push('        args: []')
      } else {
        mcpLines.push('        args:')
        for (const a of args) mcpLines.push(`          - ${yamlStr(a)}`)
      }
      if (spec.credentialRef) {
        mcpLines.push('        env:')
        mcpLines.push(`          AUTH_CREDENTIAL: ${yamlStr(`\${credential:${spec.credentialRef}}`)}`)
      } else {
        mcpLines.push('        env: {}')
      }
      mcpLines.push('        cwd: !!js process.cwd()')
      mcpLines.push(`        expandTemplates: ${spec.credentialRef ? 'true' : 'false'}`)
      mcpLines.push('        failOnStartupError: false')
      mcpLines.push(`        toolLoading: ${yamlStr(spec.toolLoading)}`)
      continue
    }
    if (spec.adapterKind === 'mcp-http') {
      mcpLines.push(`    - id: mcp-server-${spec.serverName}`)
      mcpLines.push("      name: '@deepseek-ai/dsh-mcp-client'")
      mcpLines.push('      config:')
      mcpLines.push(`        serverName: ${yamlStr(spec.serverName)}`)
      mcpLines.push("        transport: 'streamable-http'")
      mcpLines.push(`        url: ${yamlStr(spec.endpointOrCommand)}`)
      if (spec.credentialRef) {
        mcpLines.push('        headers:')
        mcpLines.push(`          Authorization: ${yamlStr(`Bearer \${credential:${spec.credentialRef}}`)}`)
      } else {
        mcpLines.push('        headers: {}')
      }
      mcpLines.push(`        expandTemplates: ${spec.credentialRef ? 'true' : 'false'}`)
      mcpLines.push('        failOnStartupError: false')
      mcpLines.push(`        toolLoading: ${yamlStr(spec.toolLoading)}`)
    }
  }

  const llmLines: string[] = []
  let llmBlocked = false
  if (llm.mode === 'custom-provider') {
    const llmErrors = validateLlmDraft(llm)
    const errEntries = Object.entries(llmErrors)
    if (errEntries.length > 0) {
      llmBlocked = true
      headerLines.push('# 警告：模型口子存在校验错误，已阻断导出该模型段（绝不输出非法配置或明文密钥）：')
      for (const [k, msg] of errEntries) {
        headerLines.push(`#   - ${k}: ${msg}`)
      }
    } else if (llm.protocol === 'deepseek-api') {
      llmLines.push('# 目标补丁：覆写内置 llm-deepseek 行（非 insert）')
      llmLines.push('- id: llm-deepseek')
      llmLines.push("  name: '@deepseek-ai/dsh-llm-deepseek-api-key'")
      llmLines.push('  config:')
      llmLines.push(`    apiKeyEnv: ${yamlStr(llm.apiKeyEnv.trim() || 'DEEPSEEK_API_KEY')}`)
      llmLines.push(`    baseURL: ${yamlStr(llm.baseURL.trim())}`)
      llmLines.push(`    reasoningEffort: ${yamlStr(llm.reasoningEffort)}`)
    } else {
      const safeId = llm.providerId.trim().toLowerCase()
      llmLines.push('# 目标补丁：覆写内置 llm-pi-ai 行（Cordis 整体替换 config，手动合入已有 profile 时请保留其他 providers，或经「设置 → 模型」编辑）')
      llmLines.push('- id: llm-pi-ai')
      llmLines.push("  name: '@deepseek-ai/dsh-llm-pi-ai'")
      llmLines.push('  config:')
      llmLines.push('    providers:')
      llmLines.push(`      ${safeId}:`)
      if (llm.apiKeyEnv.trim()) {
        llmLines.push(`        apiKeyEnv: ${yamlStr(llm.apiKeyEnv.trim())}`)
      }
      llmLines.push(`        api: ${yamlStr(llm.protocol)}`)
      llmLines.push(`        baseURL: ${yamlStr(llm.baseURL.trim())}`)
      llmLines.push('        models:')
      llmLines.push(`          - id: ${yamlStr(llm.modelId.trim())}`)
      if (llm.reasoningEffort !== 'off') {
        llmLines.push('            reasoningEfforts:')
        llmLines.push(`              ${llm.reasoningEffort}: ${llm.reasoningEffort}`)
      }
    }
  }

  const sections: string[] = [...headerLines]
  if (mcpLines.length > 0) {
    sections.push('- insert:')
    sections.push(...mcpLines)
  }
  if (llmLines.length > 0) {
    sections.push(...llmLines)
  }

  if (mcpLines.length === 0 && llmLines.length === 0) {
    if (!hasExternalConnectorComment && !llmBlocked) {
      sections.push('# 当前未启用外部 MCP 连接器，且模型口子处于「离线确定性路由模拟」模式。')
      sections.push('# 在「连接器与 MCP 定制」启用至少 1 个 MCP 槽位，或在「问管家 → 模型口子」配置真实提供商后，此处会自动生成 dsh --patch YAML。')
    }
    sections.push('[]')
  }

  return sections.join('\n')
}

/** 导出所有已启用连接器的只读守卫策略摘要 JSON。 */
export function buildReadOnlyGuardPolicyJson(connectors: ConnectorSpec[]): string {
  const entries = connectors
    .filter((c) => c.enabled)
    .map((c) => {
      const guard = evaluateReadOnlyGuard(c.discoveredTools)
      return {
        connectorId: c.id,
        serverName: c.serverName,
        layer: c.layer,
        adapterKind: c.adapterKind,
        allowedReadOnlyTools: guard.allowed,
        deniedWriteOrSendTools: guard.denied,
        reconciliationMode: c.reconciliationMode ?? 'standard',
      }
    })
  return JSON.stringify(
    {
      schemaVersion: 1,
      policy: 'monotonic-readonly-guard',
      enforcementSeam: 'ctx.tools.guard()',
      note: '仅允许只读查询（deals_snapshot 仅写本地 快照/）；一切写/发/删/审批工具单调拒绝。',
      connectors: entries,
    },
    null,
    2,
  )
}

function parseQuotePatchFromText(text: string): { patch: SandboxPatch; parsedLabels: string[] } {
  const patch: SandboxPatch = {}
  const parsedLabels: string[] = []

  const wanMatch =
    text.match(/(?:报价|含税|报到|提到|改到|调到|按)\s*(\d+(?:\.\d{1,6})?)\s*万/) ??
    text.match(/(\d+(?:\.\d{1,6})?)\s*万/)
  if (wanMatch) {
    const res = parseWanInputToCents(wanMatch[1])
    if (res.ok) {
      patch.quoteAmountCents = res.value
      parsedLabels.push(`含税报价 ${formatWanFromCents(res.value)}`)
    }
  }

  const daysMatch =
    text.match(/(\d+)\s*(?:人天|个?人日)/) ??
    text.match(/人天\s*(\d+)/)
  if (daysMatch) {
    const res = parseStrictInt(daysMatch[1], INPUT_BOUNDS.personDaysMin, INPUT_BOUNDS.personDaysMax, '实施人天')
    if (res.ok) {
      patch.personDaysHundredths = res.value * 100
      parsedLabels.push(`实施人天 ${formatPersonDays(res.value * 100)}`)
    }
  }

  const warrantyMatch =
    text.match(/质保\s*(\d+)\s*年/) ??
    text.match(/(\d+)\s*年质保/)
  if (warrantyMatch) {
    const res = parseStrictInt(warrantyMatch[1], INPUT_BOUNDS.warrantyYearsMin, INPUT_BOUNDS.warrantyYearsMax, '质保年数')
    if (res.ok) {
      patch.warrantyYears = res.value
      parsedLabels.push(`质保 ${res.value} 年`)
    }
  }

  const fundingMatch = text.match(/(?:垫资|账期)\s*(\d+)\s*天/)
  if (fundingMatch) {
    const res = parseStrictInt(fundingMatch[1], INPUT_BOUNDS.fundingDaysMin, INPUT_BOUNDS.fundingDaysMax, '垫资天数')
    if (res.ok) {
      patch.fundingDays = res.value
      parsedLabels.push(`垫资 ${res.value} 天`)
    }
  }

  const advanceMatch = text.match(/首付(?:款)?(?:比例)?\s*(\d+(?:\.\d{1,2})?)\s*%/)
  if (advanceMatch) {
    const res = parsePercentInputToBps(advanceMatch[1])
    if (res.ok) {
      patch.advanceRatioBps = res.value
      parsedLabels.push(`首付 ${formatBps(res.value)}`)
    }
  }

  return { patch, parsedLabels }
}

/**
 * 诚实的本地确定性自然语言路由模拟器：
 * - 绝不伪造大模型推理或编造未在快照中的数字；
 * - 所有数值均通过 quote-engine.ts（BigInt）或 REAL_SNAPSHOT 计算；
 * - 命中写/发/删/审批红线时直接演示 ctx.tools.guard() 单调拒绝；
 * - 无法命中时诚实返回边界说明并给出可点击示例问题。
 */
export function routeFreeformQuery(
  rawQuery: string,
  opts: {
    sandboxPatch: SandboxPatch
    quoteRules: QuoteRules
    connectors: ConnectorSpec[]
    reality: DataRealityMode
  },
): FreeformRouteResult {
  const q = rawQuery.trim()
  const isMailLagging =
    opts.reality !== 'empty' &&
    opts.connectors.some((c) => c.id === 'l1-mail-imap' && c.enabled && c.simStatus === 'lagging')
  const showFinanceRecon =
    opts.reality !== 'empty' &&
    opts.connectors.some((c) => c.id === 'l2-erp-haoyecai' && c.enabled && c.simStatus === 'connected')
  const connectorFlags = {
    mailLagging: isMailLagging,
    financeRecon: showFinanceRecon,
    mailLagDays: IMPERFECT_OVERLAY.mailLagDays,
    mailLastSync: IMPERFECT_OVERLAY.mailLastSync,
  }
  const BADGE = '本地确定性路由模拟 · 零 LLM 调用'

  // 1. Write / send / approve redline — always blocked regardless of reality mode
  if (/发.{0,8}(?:邮件|微信|消息|通知|短信)|发送|发给客户|群发|代发|写回|修改\s*crm|改合同|改报价单|直接审批|自动审批|提交标书|替我发|帮我发/i.test(q)) {
    const blockedTool = /审批/.test(q)
      ? 'erp_approve_process'
      : /crm|合同|报价单/.test(q)
        ? 'erp_create_voucher'
        : 'smtp_send_email'
    return {
      kind: 'guard-blocked',
      intentLabel: '写回 / 外发红线拦截',
      routeBadge: 'ctx.tools.guard() 模拟拦截',
      blockedTool,
      reason: 'V0.1 与当前只读守卫策略严禁写回 CRM/财务/邮箱、严禁代发邮件或直接审批。即使接入真实 LLM，该工具也会被单调守卫拦截。',
      safeAlternative: '可以让我帮你先核对逾期回款、商机风险或报价底线，生成仅供内部参考的谈判/催收核对清单。',
    }
  }

  // 2. Schedule / rhythm preview
  if (/定时|晨报|周报|提醒|schedule/i.test(q)) {
    const { scenarios } = buildSessionScenarios(opts.sandboxPatch, opts.reality, opts.quoteRules, connectorFlags)
    const sc = scenarios.find((s) => s.id === 'schedule-enable')!
    return { kind: 'scenario', intentLabel: '周报节奏预览', routeBadge: BADGE, scenario: sc }
  }

  // 3. Connectors / rules / lag / customization (including any user-added custom connector name/serverName)
  const lowerQ = q.toLowerCase()
  const matchedCustomConnector = opts.connectors.find(
    (c) =>
      c.isCustom &&
      (lowerQ.includes(c.serverName.toLowerCase()) || (c.name.trim() !== '' && q.includes(c.name.trim()))),
  )
  if (/规则|阈值|连接器|mcp|飞书|钉钉|邮箱|滞后|接口|定制|数据源/i.test(q) || matchedCustomConnector) {
    const activeConnectors = opts.connectors.filter((c) => c.enabled)
    const guardSummary = activeConnectors.reduce(
      (acc, c) => {
        const g = evaluateReadOnlyGuard(c.discoveredTools)
        return { allow: acc.allow + g.allowed.length, deny: acc.deny + g.denied.length }
      },
      { allow: 0, deny: 0 },
    )
    const customRows = matchedCustomConnector
      ? (() => {
          const cg = evaluateReadOnlyGuard(matchedCustomConnector.discoveredTools)
          return [
            {
              label: `命中自定义连接器：${matchedCustomConnector.name}`,
              value: `${matchedCustomConnector.serverName} · ${matchedCustomConnector.enabled ? '模拟连通' : '已停用'} · ${matchedCustomConnector.credentialRef ? `\${credential:${matchedCustomConnector.credentialRef}}` : '无凭据引用'}`,
              tone: 'good' as const,
            },
            {
              label: `${matchedCustomConnector.serverName} 守卫裁剪`,
              value: `放行 ${cg.allowed.join(', ') || '无'} / 拦截 ${cg.denied.map((d) => d.tool).join(', ') || '无'}`,
              tone: (cg.denied.length > 0 ? 'warn' : 'good') as 'warn' | 'good',
            },
          ]
        })()
      : []
    const scenario: SessionScenario = {
      id: 'cash-overdue',
      label: '连接器与规则状态',
      shortPrompt: q,
      promptText: q,
      contextTag: '定制口子状态 · 只读',
      tools: [
        {
          toolName: 'deals_scan',
          title: '连接器与规则定制摘要',
          argsSummary: `reality="${opts.reality}" · enabled=${activeConnectors.length}/${opts.connectors.length}`,
          statusText: '本地只读核查',
          rows: [
            ...customRows,
            { label: '已启用连接器', value: activeConnectors.length > 0 ? activeConnectors.map((c) => c.serverName).join('、') : '无（空态）' },
            { label: '只读守卫放行 / 拦截工具数', value: `放行 ${guardSummary.allow} / 拦截 ${guardSummary.deny}`, tone: guardSummary.deny > 0 ? 'warn' : 'good' },
            {
              label: '邮件同步状态',
              value: isMailLagging
                ? `滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天（最后成功 ${IMPERFECT_OVERLAY.mailLastSync}）`
                : '未模拟邮箱滞后',
              tone: isMailLagging ? 'warn' : 'good',
            },
            {
              label: '当前生效报价门槛',
              value: `底线 ${formatBps(opts.quoteRules.floorMarginBps)} / 目标 ${formatBps(opts.quoteRules.targetMarginBps)} / 质保 ≤ ${opts.quoteRules.maxStandardWarrantyYears} 年`,
            },
          ],
          evidenceChips: [],
        },
      ],
      answerTitle: `当前已启用 ${activeConnectors.length} 个连接器槽位，守卫预演拦截 ${guardSummary.deny} 个写/发工具`,
      answerLead: '要增改自定义只读 MCP、切换飞书/钉钉/好业财模拟状态，或导出 dsh --patch YAML 与 规则.json，请点左栏「数据与接入」切换对应标签页。',
      answerSections: [
        {
          heading: '接入真实上游前的 2 条硬边界',
          bullets: [
            '所有凭据仅填写 POSIX 环境变量引用名（如 KINGDEE_READ_TOKEN），不存明文密钥。',
            '一切写/发/删/审批工具在上线时必须由 ctx.tools.guard() 单调拒绝。',
          ],
        },
      ],
      blindSpotNote: '本页为离线研究原型，不会对真实企业邮箱、飞书、钉钉或 ERP 发起任何网络探测。',
    }
    return { kind: 'scenario', intentLabel: '连接器与规则状态', routeBadge: BADGE, scenario }
  }

  // 4. Empty reality guard for business-data questions
  if (opts.reality === 'empty') {
    return {
      kind: 'fallback',
      routeBadge: BADGE,
      notice: '当前处于首次空态，尚未读取任何业务账本或原件，不能回答具体商机、回款或报价数字。请先载入 2026Q4 演示账本或在「数据与接入」查看 L0/L1/L2 接入清单。',
      suggestions: ['帮我预览每周三次晨报节奏', '查看连接器与规则状态', '帮我给客户发一封催款邮件'],
    }
  }

  const evIndex = buildEvidenceIndex()
  const pickEv = (ids: string[]): EvidenceChipRef[] =>
    [...new Set(ids)].map((id) => evIndex.get(id)).filter((v): v is EvidenceChipRef => Boolean(v))

  // 5. Natural-language quote simulation (e.g. "如果江北机场报价 960 万、质保 2 年能接吗？")
  if (/报价|毛利|底线|目标价|人天|质保|垫资|首付|BJ-2026-1201/i.test(q)) {
    const { patch: nlPatch, parsedLabels } = parseQuotePatchFromText(q)
    const mergedPatch: SandboxPatch = { ...opts.sandboxPatch, ...nlPatch }
    const qObj = getPrimaryQuote()
    const baseEval = evaluateQuoteSandbox(getPrimaryQuoteInput(), mergedPatch, opts.quoteRules, getPrimaryHistoryBaseline())
    const sim = baseEval.sim
    const base = baseEval.base
    const jbOpp = REAL_SNAPSHOT.health.opportunities.find((o) => o.opportunityId === 'OPP-1101')!
    const scenario: SessionScenario = {
      id: 'quote-jiangbei',
      label: '自然语言报价复算',
      shortPrompt: q,
      promptText: q,
      contextTag: parsedLabels.length > 0 ? `${qObj.quoteId} · 已解析 ${parsedLabels.length} 项` : `${qObj.quoteId} · 实时复算`,
      tools: [
        {
          toolName: 'deals_quote',
          title: parsedLabels.length > 0 ? `自由追问报价复算（${parsedLabels.join(' / ')}）` : '报价精算账本',
          argsSummary: `quoteId="${qObj.quoteId}" · asOf="${REAL_SNAPSHOT.asOf}"`,
          statusText: 'BigInt 引擎已核算',
          rows: [
            {
              label: '原报价基准毛利率 / 判定',
              value: `${formatBps(base.costs.grossMarginBps)} · ${base.verdict}`,
              tone: base.verdict === '不能接' ? 'danger' : base.verdict === '有条件接' ? 'warn' : 'good',
            },
            {
              label: baseEval.isModified ? '本次假设毛利率 / 判定' : '当前假设毛利率 / 判定',
              value: `${formatBps(sim.costs.grossMarginBps)}（${formatSignedBps(baseEval.marginDeltaBps)}）· ${sim.verdict}`,
              tone: sim.verdict === '不能接' ? 'danger' : sim.verdict === '有条件接' ? 'warn' : 'good',
            },
            {
              label: `含税底线价（${formatBps(opts.quoteRules.floorMarginBps)}）`,
              value: sim.floor.priceCents !== null ? formatCents(sim.floor.priceCents, true) : '无有限报价解',
              tone: sim.floor.priceCents === null ? 'danger' : 'neutral',
            },
            {
              label: `含税目标价（${formatBps(opts.quoteRules.targetMarginBps)}）`,
              value: sim.target.priceCents !== null ? formatCents(sim.target.priceCents, true) : '无有限报价解',
              tone: sim.target.priceCents === null ? 'danger' : 'neutral',
            },
            ...(baseEval.historyStress
              ? [{
                  label: `历史 ${formatPersonDays(baseEval.historyStress.baselinePersonDays)} 人天压力测试`,
                  value: `${formatBps(baseEval.historyStress.stressMarginBps)}（${formatCents(baseEval.historyStress.stressProfitCents, true)}）`,
                  tone: (baseEval.historyStress.stressVerdict === '不能接' ? 'danger' : 'warn') as 'danger' | 'warn',
                }]
              : []),
          ],
          evidenceChips: pickEv([qObj.evidence[0].evidenceId, ...qObj.historyDeviation.evidence.map((e) => e.evidenceId)]),
        },
      ],
      answerTitle: `结论：按该假设为「${sim.verdict}」（真实毛利率 ${formatBps(sim.costs.grossMarginBps)}）`,
      answerLead: `相对原报价 ${formatCents(base.input.quoteAmountCents, true)}，毛利额变动 ${formatSignedCents(baseEval.profitDeltaCents, true)}，报价变动 ${formatSignedCents(baseEval.priceDeltaCents, true)}。${baseEval.historyStress ? `防自欺提醒：当前人天较同类工程中位数偏低 ${formatBps(-baseEval.historyStress.deviationBps)}，按历史跑满真实毛利将回落至 ${formatBps(baseEval.historyStress.stressMarginBps)}。` : ''}`,
      answerSections: [
        {
          heading: `仍须谈判守住的条款（${sim.mustNegotiate.length} 项）`,
          bullets: sim.mustNegotiate.length > 0
            ? sim.mustNegotiate.map((m) => `${m.label}：${m.demand}`)
            : ['已满足当前目标毛利且无硬性必谈条款红线。'],
          evidenceIds: [qObj.evidence[0].evidenceId],
        },
      ],
      blindSpotNote: isMailLagging
        ? `如果这条判断不对，最可能是我没读到：① 企业邮箱滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天（最后成功同步 ${IMPERFECT_OVERLAY.mailLastSync}）；② ${jbOpp.name} 最新书面范围补充协议。`
        : `如果这条判断不对，最可能是我没读到：${jbOpp.name} 最新书面范围补充协议或已锁定的外协固定分包单。`,
    }
    return { kind: 'scenario', intentLabel: '自然语言报价试算', routeBadge: BADGE, scenario }
  }

  // 6. Specific opportunity lookup (OPP-1101..1107 or customer/name substring)
  const matchedOpp = REAL_SNAPSHOT.health.opportunities.find((opp) => {
    const idHit = q.toUpperCase().includes(opp.opportunityId.toUpperCase())
    const custHit = opp.customer && q.includes(opp.customer)
    const nameHit = opp.name && q.includes(opp.name)
    return idHit || custHit || nameHit
  })
  if (matchedOpp) {
    const flagged = matchedOpp.risks.filter((r) => r.state === '已发现')
    const unknown = matchedOpp.risks.filter((r) => r.state === '待核实')
    const wow = REAL_SNAPSHOT.overview.weekOverWeek.changes.find(
      (c) => c.opportunityId === matchedOpp.opportunityId && c.field === '金额',
    )
    const evIds = matchedOpp.risks.flatMap((r) => ('evidence' in r && Array.isArray(r.evidence) ? r.evidence.map((e) => e.evidenceId) : []))
    const scenario: SessionScenario = {
      id: 'risk-lanshan',
      label: `${matchedOpp.customer}商机体检`,
      shortPrompt: q,
      promptText: q,
      contextTag: `${matchedOpp.opportunityId} · ${matchedOpp.health.label}`,
      tools: [
        {
          toolName: 'deals_health',
          title: `商机体检（${matchedOpp.opportunityId}）`,
          argsSummary: `opportunityId="${matchedOpp.opportunityId}" · asOf="${REAL_SNAPSHOT.asOf}"`,
          statusText: `健康度：${matchedOpp.health.label}`,
          rows: [
            { label: '商机金额 / 预计签约', value: `${formatCents(matchedOpp.amountCents)} · ${matchedOpp.expectedCloseDate}` },
            { label: '阶段 / 负责人', value: `${matchedOpp.stage} · ${matchedOpp.owner}` },
            ...(wow
              ? [{ label: '上周金额变动', value: `${formatSignedCents(wow.deltaCents)}${wow.reason ? `（${wow.reason}）` : ''}`, tone: ((wow.deltaCents ?? 0) < 0 ? 'danger' : 'warn') as 'danger' | 'warn' }]
              : []),
            ...flagged.map((r) => ({ label: `已发现：${r.label}`, value: r.detail, tone: 'danger' as const })),
            ...unknown.map((r) => ({ label: `待核实：${r.label}`, value: r.detail, tone: 'warn' as const })),
            ...(isMailLagging
              ? [{
                  label: '邮件同步状态',
                  value: `滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天（最后成功 ${IMPERFECT_OVERLAY.mailLastSync}），近 ${IMPERFECT_OVERLAY.mailLagDays} 天「未见异常」不可定论`,
                  tone: 'warn' as const,
                }]
              : []),
          ],
          evidenceChips: pickEv(evIds.length > 0 ? evIds : matchedOpp.evidence.map((e) => e.evidenceId)),
        },
      ],
      answerTitle: `结论：${matchedOpp.name} 健康度为「${matchedOpp.health.label}」（${flagged.length} 项已发现 / ${unknown.length} 项待核实）`,
      answerLead:
        flagged.length > 0 || unknown.length > 0
          ? `已从真实快照取出该单全部风险与原文摘录，点击工具卡下方芯片可在右侧工作台核对原件。`
          : `在当前已读材料范围内未发现明确红灯；仍请留意预计签约日 ${matchedOpp.expectedCloseDate} 与待补材料。`,
      answerSections: [
        {
          heading: `建议向 ${matchedOpp.owner} 核实的重点`,
          bullets:
            flagged.length > 0 || unknown.length > 0
              ? [...flagged, ...unknown].map((r) => `${r.label}（${r.state}）：${r.detail}`)
              : [`确认合同签署流程与付款节点是否按 ${matchedOpp.expectedCloseDate} 推进。`],
          evidenceIds: evIds.slice(0, 4),
        },
      ],
      blindSpotNote: isMailLagging
        ? `如果这条判断不对，最可能是我没读到：企业邮箱已滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天（最后同步 ${IMPERFECT_OVERLAY.mailLastSync}）以及未归档的微信/电话沟通。`
        : '如果这条判断不对，最可能是我没读到：尚未放入 原始资料/ 的最新会议纪要或客户微信/电话沟通。',
    }
    return { kind: 'scenario', intentLabel: `商机检索 · ${matchedOpp.opportunityId}`, routeBadge: BADGE, scenario }
  }

  // 7. Cash / gap / overdue / ERP reconciliation
  if (/缺口|钱够不够|目标|已签|回款|逾期|宁海化工|好业财|金蝶|应收|对账|临期|48/i.test(q)) {
    const { scenarios } = buildSessionScenarios(opts.sandboxPatch, opts.reality, opts.quoteRules, connectorFlags)
    const sc = scenarios.find((s) => s.id === 'cash-overdue')!
    return { kind: 'scenario', intentLabel: '季度缺口与回款核对', routeBadge: BADGE, scenario: sc }
  }

  // 8. General risk summary
  if (/风险|哪单|出事|危险|停滞|竞品|待核实/i.test(q)) {
    const focus = REAL_SNAPSHOT.health.opportunities.filter((o) => o.health.flaggedCount > 0 || o.health.unknownCount > 0)
    const evIds = focus.flatMap((o) => o.evidence.map((e) => e.evidenceId)).slice(0, 4)
    const scenario: SessionScenario = {
      id: 'risk-lanshan',
      label: '重点风险汇总',
      shortPrompt: q,
      promptText: q,
      contextTag: `${REAL_SNAPSHOT.quarter} · 全盘体检`,
      tools: [
        {
          toolName: 'deals_health',
          title: '需关注商机汇总（按真实快照）',
          argsSummary: `asOf="${REAL_SNAPSHOT.asOf}" · focus=${focus.length}`,
          statusText: '只读引擎已核算',
          rows: [
            ...focus.map((o) => ({
              label: `${o.opportunityId} · ${o.customer}`,
              value: `${o.health.label} · ${formatCents(o.amountCents)} · 已发现 ${o.health.flaggedCount} / 待核实 ${o.health.unknownCount}`,
              tone: (o.health.label === '危险' ? 'danger' : o.health.label === '观察' ? 'warn' : 'neutral') as 'danger' | 'warn' | 'neutral',
            })),
            ...(isMailLagging
              ? [{
                  label: '邮件同步状态',
                  value: `滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天（最后成功 ${IMPERFECT_OVERLAY.mailLastSync}）`,
                  tone: 'warn' as const,
                }]
              : []),
          ],
          evidenceChips: pickEv(evIds),
        },
      ],
      answerTitle: `当前共 ${REAL_SNAPSHOT.health.flaggedDealCount} 单有已发现风险，${REAL_SNAPSHOT.health.unknownDealCount} 单待核实`,
      answerLead: '可直接继续输入任意客户名或商机 ID（如「海川新材有什么风险？」），系统会调出该单全部原文依据。',
      answerSections: [
        {
          heading: '优先追问顺序',
          bullets: focus.map((o) => `${o.name}（${o.health.label}，负责人 ${o.owner}）：已发现 ${o.health.flaggedCount} 项、待核实 ${o.health.unknownCount} 项。`),
        },
      ],
      blindSpotNote: isMailLagging
        ? `当前模拟邮箱滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天，近 ${IMPERFECT_OVERLAY.mailLagDays} 天邮件未覆盖，相关「未见异常」不可定论。`
        : '所有风险必须有原文摘录校验；未归档的材料一律标待核实。',
    }
    return { kind: 'scenario', intentLabel: '全盘风险汇总', routeBadge: BADGE, scenario }
  }

  // 9. Honest fallback when query is outside deterministic routes
  return {
    kind: 'fallback',
    routeBadge: BADGE,
    notice: '当前处于离线研究原型（未接真实大模型），本地确定性路由没有命中具体商机、报价参数或回款实体，绝不编造回答。你可以点上方「模型口子」预览接入 DeepSeek / 企业网关的配置，在正式 DSH 中由 LLM 处理开放式综合追问（数字仍由 deals_* 代码算）；或点下面示例直接体验：',
    suggestions: [
      '如果江北机场报价 960 万、质保 2 年能接吗？',
      '海川新材有什么风险？',
      '宁海化工逾期回款与好业财口径怎么核对？',
    ],
  }
}
