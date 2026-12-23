/**
 * Explicit 6+1 Archetype Blueprint Model, Live BigInt Customization Evaluator,
 * 5-Stage Workflow Attachment Catalog, Fresh Agent Context Compiler (AX X-Ray),
 * and DSH 0.3.0-rc.4 Native Capability Map.
 *
 * Strictly zero external deps, zero Node built-ins, zero eval/floating money.
 * Delegates all core economics & accounting conservation invariants directly to
 * the repository's real `deal-economics-core.ts` (`evaluateDealEconomics` &
 * `finalizeDealEvaluation`).
 */
import {
  evaluateDealEconomics,
  finalizeDealEvaluation,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealClause,
  type DealEvaluationResult,
  type DealVerdict,
} from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  formatBpsBig,
  formatCentsBig,
  formatSignedBpsBig,
  formatWanFromCents,
  marginBpsBig,
  mulDivRoundBig,
} from '../../../../packages/dsh-deals-butler/src/engine/deal-finance-core.ts'
import { DEFAULT_RULES } from '../../../../packages/dsh-deals-butler/src/engine/rules-core.ts'

export type WorkflowStageId =
  | 'intake-clarify'
  | 'pre-analyze'
  | 'analyze-review'
  | 'post-verdict'
  | 'cadence-followup'

export type WorkflowExecutorKind =
  | 'guided-sop'
  | 'host-pipeline'
  | 'dsh-workflow'
  | 'schedule-template'

export type ParameterSourceKind =
  | 'deal-fact'
  | 'company-default'
  | 'company-threshold'
  | 'engine-constant'

export interface FormulaStep {
  readonly order: number
  readonly title: string
  readonly expr: string
  readonly note: string
}

export interface ParameterSpec {
  readonly key: string
  readonly label: string
  readonly unit: string
  readonly sourceKind: ParameterSourceKind
  readonly defaultValue?: string
  readonly thresholdField?: string
  readonly range: string
  readonly why: string
}

export interface ClauseRuleSpec {
  readonly id: string
  readonly label: string
  readonly severity: 'danger' | 'warn' | 'info'
  readonly conditionSummary: string
  readonly predicateJson: string
  readonly thresholdField?: string
  readonly negotiationScript: string
  readonly defaultEnabled: boolean
  readonly origin: 'builtin' | 'company'
}

export interface ClarificationCardSpec {
  readonly field: string
  readonly question: string
  readonly options: readonly string[]
  readonly missingImpact: string
}

export interface WorkflowBlueprintSpec {
  readonly id: string
  readonly title: string
  readonly stage: WorkflowStageId
  readonly executor: WorkflowExecutorKind
  readonly summary: string
  readonly dshPlugins: readonly string[]
  readonly slashTrigger?: string
  readonly needsPresetAuth: boolean
  readonly readonlyGuarantee: string
  readonly inputContract: string
  readonly outputContract: string
  readonly steps: readonly string[]
  readonly scriptPreview?: string
  readonly scheduleRrule?: string
  readonly applicableArchetypes: readonly DealArchetypeId[]
  readonly origin: 'builtin' | 'company'
}

export interface CostAdjusterSpec {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly basis: 'revExVat' | 'quoteGross' | 'fixedCents'
  readonly rateBps?: number
  readonly fixedCents?: number
  readonly note: string
  readonly enabled: boolean
  readonly origin: 'builtin' | 'company'
}

export interface ThresholdFieldSpec {
  readonly field: string
  readonly label: string
  readonly unit: 'bps' | 'tenths-month' | 'days' | 'wan'
  readonly min: number
  readonly max: number
  readonly step: number
  readonly defaultVal: number
  readonly lowerIsBetter?: boolean
}

export interface ExplicitArchetypeBlueprint {
  readonly id: DealArchetypeId
  readonly code: string
  readonly nameZh: string
  readonly nameEn: string
  readonly oneLiner: string
  readonly typicalExamples: string
  readonly isFallback?: boolean
  readonly signatureSignals: readonly string[]
  readonly antiSignals: readonly string[]
  readonly requiredSources: readonly string[]
  readonly primaryMetricLabel: string
  readonly primaryMetricUnit: 'bps' | 'tenths-month'
  readonly primaryDirection: 'higher-better' | 'lower-better'
  readonly formulaSteps: readonly FormulaStep[]
  readonly parameterCatalog: readonly ParameterSpec[]
  readonly thresholdFields: readonly ThresholdFieldSpec[]
  readonly clauseRules: readonly ClauseRuleSpec[]
  readonly clarificationCards: readonly ClarificationCardSpec[]
  readonly pitfalls: readonly string[]
  readonly requiredEvidences: readonly string[]
  readonly defaultWorkflowIds: readonly string[]
  readonly sampleDeal: DealAnalyzeInput
  readonly legacyRequiredFieldCount: number
  readonly explicitRequiredFieldCount: number
}

export interface ArchetypeCompanyOverride {
  readonly thresholds: Record<string, number>
  readonly adjusters: CostAdjusterSpec[]
  readonly disabledClauseIds: string[]
  readonly customClauses: ClauseRuleSpec[]
  readonly attachedWorkflowIds: string[]
}

export interface CompanyProfilePreset {
  readonly id: 'default' | 'med-trade-corp' | 'industrial-saas-corp'
  readonly shortName: string
  readonly name: string
  readonly industry: string
  readonly tagline: string
  readonly overrides: Partial<Record<DealArchetypeId, Partial<ArchetypeCompanyOverride>>>
}

export interface WorkflowStageMeta {
  readonly id: WorkflowStageId
  readonly code: string
  readonly label: string
  readonly short: string
  readonly hookTiming: string
}

export const WORKFLOW_STAGES: readonly WorkflowStageMeta[] = Object.freeze([
  { id: 'intake-clarify', code: 'S1', label: '接单澄清', short: '澄清', hookTiming: '收单后、算账前：识别单型并追问缺失关键事实' },
  { id: 'pre-analyze', code: 'S2', label: '算前采证', short: '采证', hookTiming: '核查原件/资质/返点函/合同边界，防止假假设入账' },
  { id: 'analyze-review', code: 'S3', label: '算账与复核', short: '复核', hookTiming: '宿主确定性 BigInt 算账 + 必要时多子包并行核查' },
  { id: 'post-verdict', code: 'S4', label: '判后谈判', short: '谈判', hookTiming: '输出内部谈判底牌、必谈条款与升级拍板摘要' },
  { id: 'cadence-followup', code: 'S5', label: '签约后节奏', short: '节奏', hookTiming: '仅作周期提醒模板；经老板确认后才建 schedule' },
])

export const EXECUTOR_META: Readonly<Record<WorkflowExecutorKind, { label: string; cost: string; badge: string }>> = Object.freeze({
  'guided-sop': { label: '经验 SOP（Skill）', cost: '低 · 按需加载', badge: '零改 Preset' },
  'host-pipeline': { label: '确定性宿主管线', cost: '极低 · 零额外 LLM', badge: '零改 Preset' },
  'dsh-workflow': { label: '多代理固定脚本', cost: '中 · 并行子代理', badge: '需授权改 Preset' },
  'schedule-template': { label: '周期提醒模板', cost: '确认后按周/节点触发', badge: '须老板点头' },
})

// ── Shared Workflow Attachment Library ──────────────────────────────────────
export const WORKFLOW_CATALOG: readonly WorkflowBlueprintSpec[] = Object.freeze([
  {
    id: 'wf-fixed-sow-check',
    title: '范围边界与历史人天预审',
    stage: 'pre-analyze',
    executor: 'guided-sop',
    summary: '核对 SOW 是否写清排除项，并将当前估算人天与历史同类项目做偏差对照。',
    dshPlugins: ['dsh-skill', 'dsh-tool-skill', 'dsh-client-ui-skill'],
    slashTrigger: '/wf-sow-check',
    needsPresetAuth: false,
    readonlyGuarantee: '只读 workspace 报价单与历史项目，零写回',
    inputContract: '{ quoteId, projectType, personDaysHundredths }',
    outputContract: '{ scopeRisk, historyDeviationBps, missingDocs[] }',
    steps: [
      '读取 SOW / 报价附件核验「范围边界是否明确」',
      '检索同 `projectType` 历史项目人天与工期中位数',
      '若估算低于历史中位 ≥15%，强制触发历史人天压力提醒',
    ],
    applicableArchetypes: ['fixed-delivery', 'composite'],
    origin: 'builtin',
  },
  {
    id: 'wf-trade-rebate-audit',
    title: '原厂返点函与资质三件套预审',
    stage: 'pre-analyze',
    executor: 'guided-sop',
    summary: '口头返点未落书面协议前严禁计入底线；顺带核验医疗/工业原厂授权、注册证与冷链承诺。',
    dshPlugins: ['dsh-skill', 'dsh-tool-skill', 'dsh-client-ui-skill'],
    slashTrigger: '/wf-med-compliance',
    needsPresetAuth: false,
    readonlyGuarantee: '通过 createEvidenceChecker 只读核验原件摘录',
    inputContract: '{ dealId, rebateRateBps, rebateEvidenceFiles[] }',
    outputContract: '{ rebateLocked: boolean, complianceGaps[], verifiedRefs[] }',
    steps: [
      '扫描 `原始资料/` 查找原厂盖章返点函/渠道补充协议',
      '核对医疗注册证、原厂经销授权与批次效期要求',
      '缺盖章原件则锁定 `rebateLocked: false`，禁止虚增净利',
    ],
    applicableArchetypes: ['trade-epc'],
    origin: 'company',
  },
  {
    id: 'wf-trade-t45-followup',
    title: '发货后 T+45 开票与回款核查节奏',
    stage: 'cadence-followup',
    executor: 'schedule-template',
    summary: '设备发货后第 45 天主动提醒核查签收单、开票进度与下游回款风险。',
    dshPlugins: ['dsh-schedule', 'dsh-tool-schedule'],
    needsPresetAuth: false,
    readonlyGuarantee: '仅作模板展示；未获老板明确要求绝不调用 schedule_create',
    inputContract: '{ dealId, shipDate, customerPayDays }',
    outputContract: 'ScheduleCreateRequest (target: this_session)',
    steps: [
      '提醒老板确认是否按发货日登记 T+45 提醒',
      '到期投递当前「生意管家」专用会话复核回款与原件',
    ],
    scheduleRrule: 'DTSTART;TZID=Asia/Shanghai:20270108T093000\nRRULE:FREQ=WEEKLY;BYDAY=FR',
    applicableArchetypes: ['trade-epc'],
    origin: 'company',
  },
  {
    id: 'wf-saas-renewal-radar',
    title: '续约前 90 天健康预警节奏',
    stage: 'cadence-followup',
    executor: 'schedule-template',
    summary: '订阅合同到期前 90 天启动活跃度、未结工单与续约涨价窗口盘点。',
    dshPlugins: ['dsh-schedule', 'dsh-tool-schedule'],
    needsPresetAuth: false,
    readonlyGuarantee: '仅作提醒模板，经老板点头后才创建任务',
    inputContract: '{ dealId, renewalDate, contractYears }',
    outputContract: 'ScheduleCreateRequest (target: this_session)',
    steps: [
      '提前 90 天盘点客户使用率与 L1 投诉信号',
      '生成续费谈判要点（首年折扣不得自动延续）',
    ],
    scheduleRrule: 'DTSTART;TZID=Asia/Shanghai:20270104T083000\nRRULE:FREQ=WEEKLY;BYDAY=MO',
    applicableArchetypes: ['recurring-saas'],
    origin: 'company',
  },
  {
    id: 'wf-tm-monthly-timesheet',
    title: '月度工时单与替补损耗对账管线',
    stage: 'analyze-review',
    executor: 'host-pipeline',
    summary: '纯宿主确定性代码流水线：汇总工时单、核对实际闲置率与合同结算周期偏差。',
    dshPlugins: ['deals-tools (Host deterministic pipeline)'],
    slashTrigger: '/wf-tm-reconcile',
    needsPresetAuth: false,
    readonlyGuarantee: '零额外 LLM 调用，全部比率由 BigInt 引擎核算',
    inputContract: '{ dealId, roles[], billingCycleDays, actualIdleBps }',
    outputContract: '{ billableCents, idleLeakCents, overdueFlag }',
    steps: [
      '读取月度工时表与实际在岗人月',
      '按 `idle/(1-idle)` 一致口径重算闲置损耗',
      '与合同约定的结算周期和免费加班条款交叉比对',
    ],
    applicableArchetypes: ['time-material'],
    origin: 'company',
  },
  {
    id: 'wf-oem-moq-stress',
    title: '砍单与良率阶梯压力测试管线',
    stage: 'analyze-review',
    executor: 'host-pipeline',
    summary: '纯代码扫盘起订量 40% / 70% / 100% / 130% 与不良率 +3% 组合，直接定位盈亏平衡起订量。',
    dshPlugins: ['deals-tools (Host deterministic pipeline)'],
    slashTrigger: '/wf-moq-stress',
    needsPresetAuth: false,
    readonlyGuarantee: '零 LLM 心算，直接调用 evaluateDealEconomics',
    inputContract: '{ orderQty, scrapRateBps, nreCostCents, customerNreShareBps }',
    outputContract: '{ breakEvenQty, scenarios[] }',
    steps: [
      '批量调用 BigInt 引擎评估 4 档订单数量',
      '校验 `breakEvenQty` 严格不随意向订单数漂移',
      '输出「砍单补摊 NRE」谈判底线价',
    ],
    applicableArchetypes: ['milestone-mfg'],
    origin: 'builtin',
  },
  {
    id: 'wf-composite-parallel-audit',
    title: '软硬+维保三子包并行采证复核流',
    stage: 'analyze-review',
    executor: 'dsh-workflow',
    summary: '借鉴 dsh-tool-ralph 固定脚本范式：并行派发子代理核查各子包证据与锁约风险，再回宿主合并算账。',
    dshPlugins: ['dsh-workflow', 'dsh-workflow-ptc', 'dsh-subagent'],
    slashTrigger: '/wf-composite-audit',
    needsPresetAuth: true,
    readonlyGuarantee: 'startChild 不传 agentPreset，子代理自动继承只读 deals 守卫与沙箱',
    inputContract: '{ dealId, subPackages[2..6] }',
    outputContract: '{ subReports[], mergedEvaluation, mustNegotiateText }',
    steps: [
      '宿主 `deals_audit_workflow`（避开 `run` 写动词）锁定拓扑与 `outputSchema`，只接收结构化 `args`',
      'VM 固定脚本 `parallel()` 为每个子包启动独立只读 `spawn` 子代理查证',
      '回收结构化报告后在 **Host 进程**调用 `evaluateDealEconomics()` + `finalizeDealEvaluation()`',
      '输出实锁保证口径判定、交叉补贴警报与 `必须谈的条款：…`',
    ],
    scriptPreview: `// 部署/公司拥有的固定脚本（模型不可修改拓扑）
phase('Sub-package parallel audit');
const reports = await parallel(
  args.subPackages.map((sub) => () =>
    agent(
      \`仅只读核查子包「\${sub.label}」(\${sub.archetypeId}) 的合同锁约证据与缺失项，严禁心算。\`,
      { phase: 'Sub-package parallel audit', schema: SUB_REPORT_SCHEMA }
    )
  )
);
return { reports }; // 宿主收回后再调 BigInt evaluateDealEconomics 合并`,
    applicableArchetypes: ['composite'],
    origin: 'builtin',
  },
  {
    id: 'wf-general-clarify-gate',
    title: '关键未知项澄清门禁（防自欺）',
    stage: 'intake-clarify',
    executor: 'guided-sop',
    summary: '针对未知新业态强制先问清大头成本、垫资周期与唯一结算依据，未核实前锁死「待核实」。',
    dshPlugins: ['dsh-tool-ask-user', 'dsh-skill'],
    slashTrigger: '/wf-clarify-unknowns',
    needsPresetAuth: false,
    readonlyGuarantee: '仅提问与标注待核实，绝不填假 0 凑毛利',
    inputContract: '{ knownRevenue, knownCosts[], unknowns[] }',
    outputContract: '{ clarifiedFields, remainingUnknowns[] }',
    steps: [
      '检测 `hasCriticalCostUnknown` 或 `knownFundingDays === null`',
      '发起 1 次聚焦的 `ask_user_question` 卡片收集关键口径',
      '老板答复前判定严格锁死「待核实」（除非已知硬成本已穿底线）',
    ],
    applicableArchetypes: ['general-fallback'],
    origin: 'builtin',
  },
  {
    id: 'wf-post-boss-negotiation-brief',
    title: '判后内部谈判底牌简报',
    stage: 'post-verdict',
    executor: 'guided-sop',
    summary: '把必谈条款、筹码敏感度与「如果这条不对最可能漏读哪份材料」整理为 1 屏内部备忘。',
    dshPlugins: ['dsh-skill', 'dsh-client-ui-skill'],
    slashTrigger: '/wf-negotiation-brief',
    needsPresetAuth: false,
    readonlyGuarantee: '严格停在内部谈判要点，不生成对外报价/邮件/标书',
    inputContract: '{ dealId, verdict, clauses[], unknowns[] }',
    outputContract: '内部一页谈判提纲 + 末尾原样 mustNegotiateText',
    steps: [
      '按 danger → warn 排序提炼前 3 条必谈条款',
      '标注哪些数字靠筹码改善就能救活、哪些是结构性死穴',
      '收尾原样附 `必须谈的条款：…`',
    ],
    applicableArchetypes: ['fixed-delivery', 'trade-epc', 'recurring-saas', 'time-material', 'milestone-mfg', 'composite', 'general-fallback'],
    origin: 'builtin',
  },
])

export function getWorkflowById(id: string): WorkflowBlueprintSpec | undefined {
  return WORKFLOW_CATALOG.find((w) => w.id === id)
}

// ── 6+1 Explicit Archetype Blueprints ───────────────────────────────────────
export const ARCHETYPE_BLUEPRINTS: readonly ExplicitArchetypeBlueprint[] = Object.freeze([
  {
    id: 'fixed-delivery',
    code: '01',
    nameZh: '定制交付 / 工程项目',
    nameEn: 'Fixed-price delivery',
    oneLiner: '一口价包干软件、集成或工程实施，死穴是人天失控、范围蔓延与长质保垫资。',
    typicalExamples: '定制软件、系统集成、机场/园区智能化工程',
    signatureSignals: ['quoteAmountCents', 'personDaysHundredths', 'warrantyYears', 'scopeDefined'],
    antiSignals: ['若同时含独立硬件贸易包或未锁约多年维保包 → 改判 composite 混合拆包'],
    requiredSources: ['报价/报价单.csv', '报价/历史项目.csv', '规则.json (quote.*)'],
    primaryMetricLabel: '真实毛利率',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 12,
    explicitRequiredFieldCount: 7,
    formulaSteps: [
      { order: 1, title: '去税收入', expr: '不含税收入 = 含税报价 ÷ (1 + 增值税率)', note: '增值税本身不计成本，仅附加税计入成本' },
      { order: 2, title: '四大成本归集', expr: '总成本 = 直接成本 + 人天×单价 + 质保 + 资金成本 + 附加税', note: '100% 委托 quote-core.ts，与 deals_quote 零误差' },
      { order: 3, title: '真实毛利与历史压力', expr: '真实毛利率 = (不含税收入 - 总成本) ÷ 不含税收入', note: '低于历史同类人天中位 ≥15% 自动触发压力提醒' },
    ],
    parameterCatalog: [
      { key: 'quoteAmountCents', label: '含税报价', unit: '分', sourceKind: 'deal-fact', range: '0..100亿', why: '每单谈判核心标的' },
      { key: 'personDaysHundredths', label: '实施人天', unit: '人天×100', sourceKind: 'deal-fact', range: '0..10万天', why: '决定人工成本与历史偏差' },
      { key: 'warrantyYears', label: '质保年数', unit: '年', sourceKind: 'deal-fact', range: '0..100', why: '超标触发质保范围条款' },
      { key: 'scopeDefined', label: '范围边界是否明确', unit: '布尔/未知', sourceKind: 'deal-fact', range: 'true/false/null', why: 'null 时置信度强制降为推断' },
      { key: 'quote.floorMarginBps', label: '底线毛利率', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '12.00%', thresholdField: 'floorMarginBps', range: '0..10000', why: '由公司 规则.json 统一供给，Fresh Agent 不猜' },
      { key: 'quote.targetMarginBps', label: '目标毛利率', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '18.00%', thresholdField: 'targetMarginBps', range: '0..10000', why: '由公司 规则.json 统一供给' },
      { key: 'quote.maxStandardWarrantyYears', label: '标准质保年限上限', unit: '年', sourceKind: 'company-threshold', defaultValue: '2 年', thresholdField: 'maxStandardWarrantyYears', range: '0..100', why: '超过即必谈收费或缩期' },
    ],
    thresholdFields: [
      { field: 'floorMarginBps', label: '底线毛利率', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: DEFAULT_RULES.quote.floorMarginBps },
      { field: 'targetMarginBps', label: '目标毛利率', unit: 'bps', min: 0, max: 8000, step: 100, defaultVal: DEFAULT_RULES.quote.targetMarginBps },
      { field: 'maxStandardWarrantyYears', label: '标准质保上限', unit: 'days', min: 0, max: 10, step: 1, defaultVal: DEFAULT_RULES.quote.maxStandardWarrantyYears },
    ],
    clauseRules: [
      { id: 'fixed.payment', label: '付款节点：提高首付款比例', severity: 'warn', conditionSummary: 'advanceRatioBps < minAdvanceRatioBps', predicateJson: '{"op":"lt","metric":"advanceRatioBps","value":"@rules.minAdvanceRatioBps"}', thresholdField: 'minAdvanceRatioBps', negotiationScript: '签约首付必须覆盖启动采购与早期人工', defaultEnabled: true, origin: 'builtin' },
      { id: 'fixed.scope', label: '范围边界：签约前书面明确交付范围', severity: 'danger', conditionSummary: 'scopeDefined !== true', predicateJson: '{"op":"eq","metric":"scopeDefined","value":false}', negotiationScript: '附件须逐项列明接口范围与第三方排除项', defaultEnabled: true, origin: 'builtin' },
      { id: 'fixed.warranty', label: '质保期限：控制在标准质保年限内', severity: 'warn', conditionSummary: 'warrantyYears > maxStandardWarrantyYears', predicateJson: '{"op":"gt","metric":"warrantyYears","value":"@rules.maxStandardWarrantyYears"}', thresholdField: 'maxStandardWarrantyYears', negotiationScript: '超出标准年限部分转为独立维保年费包', defaultEnabled: true, origin: 'builtin' },
      { id: 'fixed.terms', label: '回款账期：压缩垫资与回款天数', severity: 'warn', conditionSummary: 'fundingDays > fundingDaysAlert', predicateJson: '{"op":"gt","metric":"fundingDays","value":"@rules.fundingDaysAlert"}', negotiationScript: '上线即触发阶段回款，勿全部压在终验后', defaultEnabled: true, origin: 'builtin' },
      { id: 'fixed.price', label: '报价水平：上调报价至目标毛利线', severity: 'danger', conditionSummary: 'grossMarginBps < targetMarginBps', predicateJson: '{"op":"lt","metric":"grossMarginBps","value":"@rules.targetMarginBps"}', thresholdField: 'targetMarginBps', negotiationScript: '按底线/目标含税价重新测算让价空间', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'scopeDefined', question: 'SOW 是否已经书面写清交付边界与排除项？', options: ['已书面写清', '只有口头约定', '暂不清楚（按待核实）'], missingImpact: '置信度降为推断，且强制触发范围边界条款' },
      { field: 'fundingDays', question: '从垫付启动到收到主款预计多少天？', options: ['90 天以内', '90–180 天', '超过 180 天'], missingImpact: '资金占用成本无法准确测算' },
    ],
    pitfalls: ['把实施人天拍脑袋报低 25%，忽略历史同类项目实际工期偏差', '免费承诺 3 年现场质保且无驻场边界'],
    requiredEvidences: ['SOW 范围附件', '历史同类项目工时结算单', '付款里程碑条款页'],
    defaultWorkflowIds: ['wf-fixed-sow-check', 'wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'fixed-delivery',
      dealId: 'BJ-2026-1201',
      title: '江北机场智慧运维一期',
      customer: '江北机场',
      asOf: '2026-12-17',
      fixedDelivery: {
        quoteInput: {
          quoteAmountCents: 880_000_000,
          vatRateBps: 900,
          directCostCents: 460_000_000,
          personDaysHundredths: 120_000,
          dayRateCents: 180_000,
          warrantyYears: 3,
          warrantyRateBps: 150,
          avgFundedCents: 500_000_000,
          annualCapitalRateBps: 600,
          fundingDays: 180,
          surchargeRateBps: 1200,
          advanceRatioBps: 2000,
          scopeDefined: false,
          plannedDurationDays: 150,
        },
        rules: DEFAULT_RULES.quote,
        historyBaseline: {
          projectType: '工程',
          sampleSize: 3,
          personDaysHundredths: 160_000,
          dayRateCents: 180_000,
          durationDays: 180,
          thresholdBps: 1500,
        },
      },
      unknowns: [],
      evidence: [{ evidenceId: 'ev_demo_bj1201', kind: 'table', file: '报价/报价单.csv', locator: '第 2 行', excerpt: 'BJ-2026-1201,江北机场智慧运维一期,工程,8800000', verified: true }],
    },
  },
  {
    id: 'trade-epc',
    code: '02',
    nameZh: '设备分销 / 背靠背贸易',
    nameEn: 'Equipment & trade',
    oneLiner: '赚进销价差与锁约返点，死穴是上下游账期错配垫资与口头返点落空。',
    typicalExamples: '医疗器械/IT 硬件代理、设备集成采购、大宗耗材供应链',
    signatureSignals: ['bomCostCents', 'rebateRateBps', 'rebateLocked', 'supplierPayDays', 'customerPayDays'],
    antiSignals: ['若还包含大比例定制开发或多年运维 → 拆为 composite 子包'],
    requiredSources: ['上游采购报价单', '下游付款/质保金条款', '原厂书面返点函'],
    primaryMetricLabel: '真实净利率',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 17,
    explicitRequiredFieldCount: 8,
    formulaSteps: [
      { order: 1, title: '进销项增值税净额对账', expr: '净增值税 = max(0, 销项税 - BOM 进项税 - 物流进项税)', note: '留抵税额在期末回收，附加税仅按净增值税计提' },
      { order: 2, title: '返点严守锁约门禁', expr: '计入返点 = rebateLocked ? BOM不含税×返点率 : 0', note: '口头承诺绝不计入底线利润' },
      { order: 3, title: '时间序峰值垫资与净利', expr: '净利 = 销收 - BOM - 物流 + 计入返点 - 附加税 - 逐日资金成本', note: '末期现金流精确等于净利，分毫守恒' },
    ],
    parameterCatalog: [
      { key: 'quoteAmountCents', label: '下游含税合同额', unit: '分', sourceKind: 'deal-fact', range: '1..1万亿', why: '收入基数' },
      { key: 'bomCostCents', label: '上游 BOM 含税成本', unit: '分', sourceKind: 'deal-fact', range: '0..1万亿', why: '最大成本项与进项抵扣基数' },
      { key: 'rebateLocked', label: '厂商返点是否书面锁约', unit: '布尔', sourceKind: 'deal-fact', range: 'true/false', why: '决定返点能否计入利润' },
      { key: 'supplierPayDays / customerPayDays', label: '上游付款 / 下游回款账期', unit: '天', sourceKind: 'deal-fact', range: '0..730', why: '账期差直接决定峰值垫资' },
      { key: 'logisticsVatRateBps', label: '物流进项默认税率', unit: 'bps', sourceKind: 'company-default', defaultValue: '6.00%', range: '0..5000', why: '当前硬编码 ?? 600，显性化后按公司行业预设' },
      { key: 'retentionExtraDays', label: '质保金到期额外天数', unit: '天', sourceKind: 'company-default', defaultValue: '60 天', range: '0..730', why: '当前硬编码 ?? 60，医疗/政企常为 180 天' },
      { key: 'trade.floorNetMarginBps', label: '净利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '6.00%', thresholdField: 'floorNetMarginBps', range: '-10000..10000', why: '现状必填要求模型每次填，蓝图化后读公司配置' },
      { key: 'trade.targetNetMarginBps', label: '净利率目标', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '12.00%', thresholdField: 'targetNetMarginBps', range: '-10000..10000', why: '达不到即降为有条件接' },
      { key: 'trade.cashTrapAlertDays', label: '账期错配预警线', unit: '天', sourceKind: 'company-threshold', defaultValue: '30 天', thresholdField: 'cashTrapAlertDays', range: '0..365', why: '现状写死 cashTrapDays > 30' },
    ],
    thresholdFields: [
      { field: 'floorNetMarginBps', label: '净利率底线', unit: 'bps', min: 0, max: 4000, step: 100, defaultVal: 600 },
      { field: 'targetNetMarginBps', label: '净利率目标', unit: 'bps', min: 0, max: 5000, step: 100, defaultVal: 1200 },
      { field: 'cashTrapAlertDays', label: '背靠背账期差预警', unit: 'days', min: 0, max: 240, step: 15, defaultVal: 30 },
    ],
    clauseRules: [
      { id: 'trade.lockRebate', label: '厂商返点书面锁约', severity: 'danger', conditionSummary: '!rebateLocked && rawRebate > 0', predicateJson: '{"op":"and","items":[{"op":"eq","metric":"rebateLocked","value":false},{"op":"gt","metric":"rebateRateBps","value":0}]}', negotiationScript: '未获原厂盖章确认前，返点不计入底线利润', defaultEnabled: true, origin: 'builtin' },
      { id: 'trade.backToBackTerms', label: '背靠背账期条款', severity: 'danger', conditionSummary: 'cashTrapDays > cashTrapAlertDays || peakCashOut > cap', predicateJson: '{"op":"gt","metric":"cashTrapDays","value":"@rules.cashTrapAlertDays"}', thresholdField: 'cashTrapAlertDays', negotiationScript: '要求供应商账期对齐下游回款，或对垫资设硬封顶', defaultEnabled: true, origin: 'builtin' },
      { id: 'trade.arrivalAcceptance', label: '到货验收即回款（禁止绑终验）', severity: 'warn', conditionSummary: 'retentionBps > 0', predicateJson: '{"op":"gt","metric":"retentionBps","value":0}', negotiationScript: '设备签收即结算主款，质保金独立于软件终验', defaultEnabled: true, origin: 'builtin' },
      { id: 'trade.priceFloor', label: '报价水平补足至目标净利率', severity: 'warn', conditionSummary: 'netMarginBps < targetNetMarginBps', predicateJson: '{"op":"lt","metric":"netMarginBps","value":"@rules.targetNetMarginBps"}', thresholdField: 'targetNetMarginBps', negotiationScript: '通过控折让或降低物流/配套成本回到目标线', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'rebateLocked', question: '厂商返点是否已经签进书面合同或盖章返点函？', options: ['已盖章锁约', '仅口头/微信沟通', '无返点'], missingImpact: '未锁返点按 0 计入底线利润' },
      { field: 'customerPayDays', question: '医院/下游客户实际回款账期预计多少天？', options: ['30–60 天', '90–120 天', '180 天以上'], missingImpact: '峰值垫资与资金成本可能被严重低估' },
    ],
    pitfalls: ['把“年底冲量口头 4% 返点”提前当成利润', '上游 30 天现款全付、下游 180 天回款导致资金链承压'],
    requiredEvidences: ['上游供货合同/报价单', '下游付款与质保金页', '原厂书面返点协议'],
    defaultWorkflowIds: ['wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'trade-epc',
      dealId: 'DEAL-EPC-204',
      title: '华东三甲医院 CT 影像设备集成采购',
      customer: '华东医科大学附属医院',
      asOf: '2026-12-21',
      tradeEpc: {
        quoteAmountCents: 1_200_000_000,
        vatRateBps: 1300,
        bomCostCents: 1_070_000_000,
        bomVatRateBps: 1300,
        logisticsAndInstallCents: 25_000_000,
        logisticsVatRateBps: 600,
        surchargeRateBps: 1200,
        rebateRateBps: 400,
        rebateLocked: false,
        customerAdvanceBps: 1000,
        retentionBps: 2000,
        upstreamPrepayBps: 10000,
        supplierPayDays: 30,
        customerPayDays: 180,
        retentionExtraDays: 60,
        annualCapitalRateBps: 600,
        floorNetMarginBps: 600,
        targetNetMarginBps: 1200,
        peakCashCapCents: 500_000_000,
      },
      unknowns: [],
      evidence: [{ evidenceId: 'ev_demo_epc204', kind: 'document', file: '原始资料/返点沟通纪要.md', locator: '第 2 段', excerpt: '口头表示年底可申请 4% 返点，尚未盖章签入合同', verified: false }],
    },
  },
  {
    id: 'recurring-saas',
    code: '03',
    nameZh: '订阅 / 续费 / 托管运维',
    nameEn: 'Subscription & managed service',
    oneLiner: '先投获客和上线实施、靠多年年费慢慢回本，死穴是“假 3 年真 1 年”解约漏洞。',
    typicalExamples: 'SaaS 年费、私有化年度授权、托管运维服务',
    signatureSignals: ['seats', 'listAnnualPriceCents', 'contractYears', 'renewalLocked', 'billingFrequency'],
    antiSignals: ['若含大额硬件交付或定制开发包 → 拆入 composite'],
    requiredSources: ['席位与年费报价表', '首年实施成本与获客成本测算', '不可撤销年限条款'],
    primaryMetricLabel: '静态回本周期',
    primaryMetricUnit: 'tenths-month',
    primaryDirection: 'lower-better',
    legacyRequiredFieldCount: 17,
    explicitRequiredFieldCount: 8,
    formulaSteps: [
      { order: 1, title: '净年费与前置缺口', expr: '前置缺口 = max(0, 实施成本 + 获客成本 + 上线附加税 - 上线费不含税)', note: '一次性上线费不足以覆盖前期投入时形成首年现金坑' },
      { order: 2, title: '静态回本周期（月）', expr: '回本月数 = ceil(前置缺口 ÷ 月度净贡献)', note: '月度净贡献已扣除可变云运维与增值税附加' },
      { order: 3, title: '实锁年限贡献率', expr: '有效年限 = renewalLocked ? contractYears : 1', note: '允许年末无责解约时只能按 1 年核算' },
    ],
    parameterCatalog: [
      { key: 'seats / listAnnualPriceCents', label: '席位数 × 年挂牌价', unit: '席 / 分', sourceKind: 'deal-fact', range: '1..1000万', why: 'ARR 计算基数' },
      { key: 'contractYears / renewalLocked', label: '合同年限 / 是否锁死不可撤销', unit: '年 / 布尔', sourceKind: 'deal-fact', range: '1..10', why: '决定按多年还是按 1 年认利润' },
      { key: 'billingFrequency', label: '计费频率', unit: '枚举', sourceKind: 'deal-fact', range: 'annual|quarterly|monthly', why: '决定 M0 现金流与资金占用' },
      { key: 'saas.maxPaybackMonthsTenths', label: '回本周期红线', unit: '0.1 月', sourceKind: 'company-threshold', defaultValue: '12.0 个月', thresholdField: 'maxPaybackMonthsTenths', range: '1..600', why: 'SaaS 资金安全最核心红线' },
      { key: 'saas.floorMarginBps', label: '锁约期毛利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '25.00%', thresholdField: 'floorMarginBps', range: '-10000..10000', why: '防止低价长周期亏本' },
      { key: 'saas.discountAlertBps', label: '折扣上限警戒线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '20.00%', thresholdField: 'discountAlertBps', range: '0..9500', why: '现状硬编码 discountBps > 2000' },
      { key: 'financingDays', label: '年付/非年付默认资金周期', unit: '天', sourceKind: 'engine-constant', defaultValue: '90 / 180 天', range: '固定', why: '当前硬编码，待 Phase 1 提至公司默认值' },
    ],
    thresholdFields: [
      { field: 'maxPaybackMonthsTenths', label: '回本周期红线', unit: 'tenths-month', min: 30, max: 360, step: 10, defaultVal: 120, lowerIsBetter: true },
      { field: 'floorMarginBps', label: '锁约毛利率底线', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 2500 },
      { field: 'discountAlertBps', label: '首年折扣警戒', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 2000 },
    ],
    clauseRules: [
      { id: 'saas.lockMultiYear', label: '锁死不可撤销年限', severity: 'danger', conditionSummary: '!renewalLocked && contractYears > 1', predicateJson: '{"op":"and","items":[{"op":"eq","metric":"renewalLocked","value":false},{"op":"gt","metric":"contractYears","value":1}]}', negotiationScript: '提前解约须补齐未摊销获客与实施成本', defaultEnabled: true, origin: 'builtin' },
      { id: 'saas.onboardingFee', label: '收取一次性上线实施费', severity: 'danger', conditionSummary: 'upfrontBurden > 0', predicateJson: '{"op":"gt","metric":"upfrontBurdenCents","value":0}', negotiationScript: '上线实施费至少覆盖首年实施与获客净缺口', defaultEnabled: true, origin: 'builtin' },
      { id: 'saas.annualPrepay', label: '改为按年预付消除垫资', severity: 'warn', conditionSummary: 'billingFrequency !== "annual"', predicateJson: '{"op":"eq","metric":"billingFrequency","value":"non-annual"}', negotiationScript: '季付/月付须上浮单价或改为年付', defaultEnabled: true, origin: 'builtin' },
      { id: 'saas.discountCap', label: '折扣上限与续费调价权', severity: 'warn', conditionSummary: 'discountBps > discountAlertBps', predicateJson: '{"op":"gt","metric":"discountBps","value":"@rules.discountAlertBps"}', thresholdField: 'discountAlertBps', negotiationScript: '续费年自动恢复标准挂牌价，不延续首年特价', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'renewalLocked', question: '名义 3 年合同，客户能否在每年末无违约金退订？', options: ['不可撤销锁死 3 年', '每年末可无责退订', '未看清合同文本'], missingImpact: '允许退订时只能按 1 年期认利润与回本' },
    ],
    pitfalls: ['用 3 年名义合同额除首年成本算出假高毛利', '低价免上线费抢单，结果客户只用 1 年就流失'],
    requiredEvidences: ['SaaS 订单与席位报价表', '解约与违约金条款页', '实施工时与获客估算'],
    defaultWorkflowIds: ['wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'recurring-saas',
      dealId: 'DEAL-SAAS-308',
      title: '连锁零售 300 门店智慧巡检 SaaS',
      customer: '鲜果优选连锁集团',
      asOf: '2026-12-21',
      recurringSaas: {
        seats: 300,
        listAnnualPriceCents: 480_000,
        discountBps: 3000,
        contractYears: 3,
        renewalLocked: false,
        onboardingFeeCents: 10_000_000,
        onboardingCostCents: 65_000_000,
        cacCents: 35_000_000,
        variableCloudOpsBps: 1800,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        billingFrequency: 'annual',
        annualCapitalRateBps: 600,
        maxPaybackMonthsTenths: 120,
        targetPaybackMonthsTenths: 80,
        floorMarginBps: 2500,
        targetMarginBps: 4500,
      },
      unknowns: [],
      evidence: [{ evidenceId: 'ev_demo_saas308', kind: 'document', file: '原始资料/SaaS年框草案.md', locator: '第 1 段', excerpt: '300 门店首年 7 折，名义 3 年，每年末双方可协商终止', verified: false }],
    },
  },
  {
    id: 'time-material',
    code: '04',
    nameZh: '按人月 / 驻场服务（T&M）',
    nameEn: 'Time & material staffing',
    oneLiner: '卖人头时间而非一口价，死穴是闲置替补损耗、长结算周期与“免费加班封顶”。',
    typicalExamples: '软件驻场外包、数据顾问、长期运维人力框采',
    signatureSignals: ['roles[]', 'idleRateBps', 'billingCycleDays', 'overtimeCappedFree'],
    antiSignals: ['若以验收交付物结算固定总价 → 改判 fixed-delivery'],
    requiredSources: ['角色人月费率清单', '内部薪资成本表', '考勤/工时单结算条款'],
    primaryMetricLabel: '综合净毛利率',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 16,
    explicitRequiredFieldCount: 6,
    formulaSteps: [
      { order: 1, title: '多角色折后人月收入', expr: '不含税收入 = Σ(人数×月数×人月价) × scale × (1-折扣) ÷ (1+税率)', note: '支持整单规模等比缩放' },
      { order: 2, title: '一致口径闲置损耗', expr: '闲置损耗 = 直接薪资 × idle ÷ (1 - idle)', note: '与 OEM 良率损耗同数学口径，真实反映空档成本' },
      { order: 3, title: '首结算周期峰值垫资', expr: '净利 = 不含税收入 - 直接薪资 - 闲置损耗 - 附加税 - 资金成本', note: '不同工期角色按月逐期展开，不拍脑袋均分' },
    ],
    parameterCatalog: [
      { key: 'roles[]', label: '角色编制与费率/成本', unit: '数组', sourceKind: 'deal-fact', range: '≥1 角色', why: '每单实际派驻结构' },
      { key: 'billingCycleDays', label: '工时结算周期', unit: '天', sourceKind: 'deal-fact', range: '0..365', why: '决定垫付多少个月工资' },
      { key: 'overtimeCappedFree', label: '是否免费加班总价封顶', unit: '布尔', sourceKind: 'deal-fact', range: 'true/false', why: '防止驻场异化为无边界一口价' },
      { key: 'tm.floorMarginBps', label: '毛利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '20.00%', thresholdField: 'floorMarginBps', range: '-10000..10000', why: '人力公司生存红线' },
      { key: 'tm.targetMarginBps', label: '毛利率目标', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '30.00%', thresholdField: 'targetMarginBps', range: '-10000..10000', why: '抵御人员流失与淡季空档' },
      { key: 'tm.billingAlertDays', label: '结算周期警戒线', unit: '天', sourceKind: 'company-threshold', defaultValue: '60 天', thresholdField: 'billingAlertDays', range: '0..365', why: '现状硬编码 billingCycleDays > 60' },
    ],
    thresholdFields: [
      { field: 'floorMarginBps', label: '毛利率底线', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 2000 },
      { field: 'targetMarginBps', label: '毛利率目标', unit: 'bps', min: 0, max: 7000, step: 100, defaultVal: 3000 },
      { field: 'billingAlertDays', label: '结算周期警戒', unit: 'days', min: 15, max: 180, step: 15, defaultVal: 60 },
    ],
    clauseRules: [
      { id: 'tm.removeFreeCap', label: '取消免费加班与总价封顶', severity: 'danger', conditionSummary: 'overtimeCappedFree === true', predicateJson: '{"op":"eq","metric":"overtimeCappedFree","value":true}', negotiationScript: '超额工时按实结算，防止 T&M 异化为包干', defaultEnabled: true, origin: 'builtin' },
      { id: 'tm.monthlyTimesheet', label: '月度工时单确认即结算', severity: 'danger', conditionSummary: 'billingCycleDays > billingAlertDays', predicateJson: '{"op":"gt","metric":"billingCycleDays","value":"@rules.billingAlertDays"}', thresholdField: 'billingAlertDays', negotiationScript: '明确逾期默认确认，严禁拖延验收压工资垫资', defaultEnabled: true, origin: 'builtin' },
      { id: 'tm.handoverBuffer', label: '替补与交接缓冲期', severity: 'warn', conditionSummary: 'idleRateBps > 0', predicateJson: '{"op":"gt","metric":"idleRateBps","value":0}', negotiationScript: '约定合理替补交接窗口，不整月扣款', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'overtimeCappedFree', question: '合同里有没有写“加班免费 / 总金额封顶”条款？', options: ['有（按包干封顶）', '按工时实结无封顶', '待查合同附件'], missingImpact: '存在则强制触发高危必谈条款' },
    ],
    pitfalls: ['忽略人员替补/空档损耗导致账面毛利虚高 5–10%', '结算周期 105 天叠加免费加班，实际垫付 3.5 个月全额工资'],
    requiredEvidences: ['驻场人员费率表', '工时确认单模板', '加班与替补违约条款'],
    defaultWorkflowIds: ['wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'time-material',
      dealId: 'DEAL-TM-412',
      title: '城商行数据中台 12 人驻场服务',
      customer: '江南城市商业银行',
      asOf: '2026-12-21',
      timeMaterial: {
        roles: [
          { role: '高级架构师', count: 3, months: 6, monthlyRateCents: 3_600_000, monthlyCostCents: 2_500_000 },
          { role: '中级开发', count: 6, months: 6, monthlyRateCents: 3_200_000, monthlyCostCents: 2_100_000 },
          { role: '测试运维', count: 3, months: 6, monthlyRateCents: 2_600_000, monthlyCostCents: 1_800_000 },
        ],
        scaleBps: 10000,
        discountBps: 1000,
        idleRateBps: 1200,
        billingCycleDays: 105,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        annualCapitalRateBps: 600,
        overtimeCappedFree: true,
        floorMarginBps: 2000,
        targetMarginBps: 3000,
      },
      unknowns: [],
      evidence: [],
    },
  },
  {
    id: 'milestone-mfg',
    code: '05',
    nameZh: '定制生产 / OEM 里程碑',
    nameEn: 'Custom manufacturing',
    oneLiner: '先砸开模/研发 NRE 再按批供货，死穴是客户砍单导致 NRE 摊不平。',
    typicalExamples: 'OEM/ODM 非标硬件、工业网关定制生产、模具研发里程碑',
    signatureSignals: ['orderQty', 'unitPriceCents', 'nreCostCents', 'scrapRateBps', 'moqBindingClause'],
    antiSignals: ['若无定制研发/开模且为纯转手贸易 → 改判 trade-epc'],
    requiredSources: ['BOM 与加工报价', '开模/研发 NRE 估算', '起订量承诺条款'],
    primaryMetricLabel: '综合毛利率（含 MOQ 守门）',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 15,
    explicitRequiredFieldCount: 8,
    formulaSteps: [
      { order: 1, title: '良率修正单台成本', expr: '有效单台成本 = 单台料工费 ÷ (1 - 废品率)', note: '严守 scrapRateBps ∈ [0, 9500]，杜绝除零' },
      { order: 2, title: '不含税 NRE 摊销', expr: '未覆盖 NRE = NRE总成本 × (1 - 客户承担比例)', note: '客户承担 100% 时未覆盖 NRE 精确为 0' },
      { order: 3, title: '订单无关的盈亏平衡 MOQ', expr: 'MOQ = 令整单净利(含资金成本) ≥ 0 的最小整数批量', note: '严格不随当前意向 orderQty 漂移' },
    ],
    parameterCatalog: [
      { key: 'orderQty / unitPriceCents', label: '意向数量 / 单台含税价', unit: '台 / 分', sourceKind: 'deal-fact', range: '1..1亿', why: '整单收入与摊销分母' },
      { key: 'nreCostCents / customerNreShareBps', label: 'NRE 开模研发费 / 客户承担比', unit: '分 / bps', sourceKind: 'deal-fact', range: '0..10000', why: '决定砍单沉没风险' },
      { key: 'moqBindingClause', label: 'MOQ 是否写入刚性条款', unit: '布尔', sourceKind: 'deal-fact', range: 'true/false', why: '防止意向单变口头单' },
      { key: 'mfg.floorMarginBps', label: '毛利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '15.00%', thresholdField: 'floorMarginBps', range: '-10000..10000', why: '覆盖制造波动风险' },
      { key: 'mfg.scrapAlertBps', label: '良率损耗警戒线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '3.00%', thresholdField: 'scrapAlertBps', range: '0..9500', why: '现状硬编码 scrapRateBps > 300' },
    ],
    thresholdFields: [
      { field: 'floorMarginBps', label: '毛利率底线', unit: 'bps', min: 0, max: 5000, step: 100, defaultVal: 1500 },
      { field: 'targetMarginBps', label: '毛利率目标', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 2400 },
      { field: 'scrapAlertBps', label: '不良损耗警戒', unit: 'bps', min: 0, max: 2000, step: 50, defaultVal: 300 },
    ],
    clauseRules: [
      { id: 'mfg.bindMoq', label: '刚性最低起订量约束', severity: 'danger', conditionSummary: '!moqBindingClause', predicateJson: '{"op":"eq","metric":"moqBindingClause","value":false}', negotiationScript: '砍单低于盈亏平衡起订量时须补摊研发与开模费', defaultEnabled: true, origin: 'builtin' },
      { id: 'mfg.nreUpfront', label: '开模/研发费预付分摊', severity: 'warn', conditionSummary: 'unrecoveredNre > 0', predicateJson: '{"op":"gt","metric":"unrecoveredNreCents","value":0}', negotiationScript: '开模前先收定金，降低沉没投入', defaultEnabled: true, origin: 'builtin' },
      { id: 'mfg.yieldStandard', label: '良率与验收标准', severity: 'warn', conditionSummary: 'scrapRateBps > scrapAlertBps', predicateJson: '{"op":"gt","metric":"scrapRateBps","value":"@rules.scrapAlertBps"}', thresholdField: 'scrapAlertBps', negotiationScript: '明确行业验收合格率边界与返工责任', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'moqBindingClause', question: '如果客户最终只提 800 台，合同有无强制补摊开模/研发费？', options: ['有刚性 MOQ 违约金', '只是意向预测', '待法务核查'], missingImpact: '无约束时必须标注高危砍单条款' },
    ],
    pitfalls: ['把客户 2,000 台意向口头数当成保底批量，实际首批只下 800 台就亏损'],
    requiredEvidences: ['BOM 报价与工艺良率表', '开模/NRE 预算', 'MOQ 合同条款页'],
    defaultWorkflowIds: ['wf-oem-moq-stress', 'wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'milestone-mfg',
      dealId: 'DEAL-OEM-509',
      title: '工业边缘网关定制研发 + 首批 2000 台 OEM',
      customer: '远景装备制造集团',
      asOf: '2026-12-21',
      milestoneMfg: {
        orderQty: 2000,
        unitPriceCents: 210_000,
        unitMaterialProcessCostCents: 112_000,
        scrapRateBps: 400,
        nreCostCents: 80_000_000,
        customerNreShareBps: 2500,
        vatRateBps: 1300,
        surchargeRateBps: 1200,
        customerAdvanceBps: 3000,
        prepayMaterialDays: 75,
        annualCapitalRateBps: 600,
        moqBindingClause: false,
        floorMarginBps: 1500,
        targetMarginBps: 2400,
      },
      unknowns: [],
      evidence: [],
    },
  },
  {
    id: 'composite',
    code: '06A',
    nameZh: '混合拆包大单',
    nameEn: 'Multi-package deal',
    oneLiner: '软硬 + 实施 + 多年维保打包招标，死穴是用“未锁死的未来利润”掩盖当前亏损。',
    typicalExamples: '政企软硬一体大标、港口/园区智能化 + 3 年运维包',
    signatureSignals: ['subPackages.length >= 2', '跨 2 种以上叶子商业形态'],
    antiSignals: ['禁止嵌套 composite 子包；含未锁约子包时强制按「实锁保证口径」判定'],
    requiredSources: ['各子包独立报价与成本', '主从合同解约联动条款', '各子包验收/回款节点'],
    primaryMetricLabel: '实锁保证毛利率',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 24,
    explicitRequiredFieldCount: 5,
    formulaSteps: [
      { order: 1, title: '递归调用各子包算子', expr: '每个子包独立调用 #1–#5 / general 算子求值', note: '彻底消灭交叉补贴混账与常数补贴漏洞' },
      { order: 2, title: '实锁保证口径守门', expr: '存在未锁约子包 ⇒ 主判定强制取 lockedProfit ÷ lockedRev', note: '账面全包含未锁利润仅作参考，绝不放行「能接」' },
      { order: 3, title: '合并资金峰值与条款', expr: '综合条款 = 子包条款并集 + 主从合同违约补差', note: '极适合挂载并行子代理复核 workflow' },
    ],
    parameterCatalog: [
      { key: 'subPackages[]', label: '2–6 个真实子包', unit: '数组', sourceKind: 'deal-fact', range: '2..6', why: '每包标注 archetypeId 与 lockedByContract' },
      { key: 'lockedByContract', label: '子包是否合同锁死', unit: '布尔', sourceKind: 'deal-fact', range: 'true/false', why: '决定是否计入实锁保证口径' },
      { key: 'composite.floorMarginBps', label: '实锁毛利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '12.00%', thresholdField: 'floorMarginBps', range: '-10000..10000', why: '未锁未来包不得用来凑底线' },
      { key: 'composite.targetMarginBps', label: '实锁毛利率目标', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '18.00%', thresholdField: 'targetMarginBps', range: '-10000..10000', why: '确保当前签约即赚钱' },
    ],
    thresholdFields: [
      { field: 'floorMarginBps', label: '实锁毛利率底线', unit: 'bps', min: 0, max: 5000, step: 100, defaultVal: 1200 },
      { field: 'targetMarginBps', label: '实锁毛利率目标', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 1800 },
    ],
    clauseRules: [
      { id: 'composite.masterSubContract', label: '主从合同违约补差', severity: 'danger', conditionSummary: 'hasUnlockedSubPackages', predicateJson: '{"op":"eq","metric":"hasUnlockedSubPackages","value":true}', negotiationScript: '后期盈利包若解约，须一次性补齐前期硬件折让', defaultEnabled: true, origin: 'builtin' },
      { id: 'composite.separateMilestones', label: '子包独立验收与回款节点', severity: 'danger', conditionSummary: 'hasLossLeader', predicateJson: '{"op":"eq","metric":"hasLossLeader","value":true}', negotiationScript: '严禁把硬件款绑死在全盘终验之后', defaultEnabled: true, origin: 'builtin' },
      { id: 'composite.slaBoundary', label: '运维与二开边界', severity: 'warn', conditionSummary: 'always', predicateJson: '{"op":"eq","metric":"composite","value":true}', negotiationScript: '年运维仅含标准巡检与故障响应，新增需求另计', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'lockedByContract', question: '3 年智慧运维年费包是否写死违约金、不可单方不续？', options: ['已锁死 3 年', '每年末可不续签', '待法务核验'], missingImpact: '未锁死时主判定直接按硬件+实施实锁口径守门' },
    ],
    pitfalls: ['硬件亏本做低价中标，指望“后面 3 年运维赚回”，但合同允许客户第 2 年解约'],
    requiredEvidences: ['各子包独立成本底表', '主从合同解约联动条款', 'SLA 边界附件'],
    defaultWorkflowIds: ['wf-composite-parallel-audit', 'wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'composite',
      dealId: 'DEAL-COMP-601',
      title: '滨海港硬件+集成+3年运维混合大单',
      customer: '滨海港务集团',
      asOf: '2026-12-21',
      composite: {
        floorMarginBps: 1200,
        targetMarginBps: 1800,
        subPackages: [
          {
            id: 'hw',
            label: '智能闸口与边缘服务器',
            lockedByContract: true,
            archetypeId: 'trade-epc',
            tradeEpc: {
              quoteAmountCents: 768_400_000,
              vatRateBps: 1300,
              bomCostCents: 790_000_000,
              bomVatRateBps: 1300,
              logisticsAndInstallCents: 15_000_000,
              logisticsVatRateBps: 600,
              surchargeRateBps: 1200,
              rebateRateBps: 0,
              rebateLocked: true,
              customerAdvanceBps: 2000,
              retentionBps: 1000,
              upstreamPrepayBps: 8000,
              supplierPayDays: 30,
              customerPayDays: 120,
              retentionExtraDays: 60,
              annualCapitalRateBps: 600,
              floorNetMarginBps: 600,
              targetNetMarginBps: 1200,
              peakCashCapCents: 500_000_000,
            },
          },
          {
            id: 'impl',
            label: '调度平台定制集成',
            lockedByContract: true,
            archetypeId: 'fixed-delivery',
            fixedDelivery: {
              quoteInput: {
                quoteAmountCents: 457_800_000,
                vatRateBps: 900,
                directCostCents: 120_000_000,
                personDaysHundredths: 110_000,
                dayRateCents: 180_000,
                warrantyYears: 2,
                warrantyRateBps: 150,
                avgFundedCents: 180_000_000,
                annualCapitalRateBps: 600,
                fundingDays: 120,
                surchargeRateBps: 1200,
                advanceRatioBps: 3000,
                scopeDefined: true,
                plannedDurationDays: 150,
              },
              rules: DEFAULT_RULES.quote,
            },
          },
          {
            id: 'om',
            label: '3年智慧运维年费包',
            lockedByContract: false,
            lockNote: '条款允许每年末单方不续签',
            archetypeId: 'recurring-saas',
            recurringSaas: {
              seats: 120,
              listAnnualPriceCents: 1_060_000,
              discountBps: 0,
              contractYears: 3,
              renewalLocked: true,
              onboardingFeeCents: 0,
              onboardingCostCents: 20_000_000,
              cacCents: 10_000_000,
              variableCloudOpsBps: 2000,
              vatRateBps: 600,
              surchargeRateBps: 1200,
              billingFrequency: 'annual',
              annualCapitalRateBps: 600,
              maxPaybackMonthsTenths: 120,
              targetPaybackMonthsTenths: 80,
              floorMarginBps: 2500,
              targetMarginBps: 4500,
            },
          },
        ],
      },
      unknowns: [],
      evidence: [],
    },
  },
  {
    id: 'general-fallback',
    code: '06B',
    nameZh: '通用收支兜底守门',
    nameEn: 'General margin baseline',
    oneLiner: '100% 必中兜底：遇到任何未知新业态或残缺报价绝不空白，但严守反自欺「待核实」。',
    typicalExamples: '联营分润、GMV 抽佣代运营、资源置换等一切长尾新单',
    isFallback: true,
    signatureSignals: ['前 5 类特征未集中命中且非多子包', '存在未知关键成本或结算口径'],
    antiSignals: ['严禁填假 0 凑出绿色高毛利；仅已知硬成本已穿底线时允许直判「不能接」'],
    requiredSources: ['已知收入/垫付成本说明', '缺口清单与责任人'],
    primaryMetricLabel: '已知上限毛利率',
    primaryMetricUnit: 'bps',
    primaryDirection: 'higher-better',
    legacyRequiredFieldCount: 9,
    explicitRequiredFieldCount: 4,
    formulaSteps: [
      { order: 1, title: '已知项收支净额上限', expr: '上限净利 = 不含税收入 - 已知成本 - 附加税 - 已知资金成本', note: '仅代表乐观上限，不代表真实净利润' },
      { order: 2, title: '反自欺守门判定', expr: '已知上限 < 底线 ⇒ 不能接；存在关键未知 ⇒ 锁死「待核实」', note: '压力预留滑块永不把「待核实」升格为「能接/有条件接」' },
    ],
    parameterCatalog: [
      { key: 'grossRevenueCents', label: '含税预计收入', unit: '分', sourceKind: 'deal-fact', range: '1..1万亿', why: '测算上限基准' },
      { key: 'knownCosts[]', label: '已知成本明细', unit: '数组', sourceKind: 'deal-fact', range: '≥0 项', why: '逐项标记是否 verified' },
      { key: 'hasCriticalCostUnknown', label: '是否缺关键大头成本', unit: '布尔', sourceKind: 'deal-fact', range: 'true/false', why: 'true 时主判定强制锁死待核实' },
      { key: 'general.floorMarginBps', label: '毛利率底线', unit: 'bps', sourceKind: 'company-threshold', defaultValue: '15.00%', thresholdField: 'floorMarginBps', range: '-10000..10000', why: '判断已知硬成本是否已穿底线' },
      { key: 'knownFundingDays', label: '未填时的默认资金周期假设', unit: '天', sourceKind: 'company-default', defaultValue: '60 天（仅图例）', range: '0..730 | null', why: 'null 本身亦视为经济未知项' },
    ],
    thresholdFields: [
      { field: 'floorMarginBps', label: '底线毛利率', unit: 'bps', min: 0, max: 5000, step: 100, defaultVal: 1500 },
      { field: 'targetMarginBps', label: '目标毛利率', unit: 'bps', min: 0, max: 6000, step: 100, defaultVal: 2500 },
    ],
    clauseRules: [
      { id: 'general.fundingCap', label: '垫付绝对上限', severity: 'danger', conditionSummary: 'always', predicateJson: '{"op":"eq","metric":"fallback","value":true}', negotiationScript: '所有代垫款设硬封顶，超出部分由客户预充', defaultEnabled: true, origin: 'builtin' },
      { id: 'general.reconciliationBasis', label: '唯一书面结算口径', severity: 'danger', conditionSummary: 'always', predicateJson: '{"op":"eq","metric":"fallback","value":true}', negotiationScript: '明确唯一可核对的结算依据与每月确认日', defaultEnabled: true, origin: 'builtin' },
      { id: 'general.stopLossExit', label: '止损退出条款', severity: 'warn', conditionSummary: 'always', predicateJson: '{"op":"eq","metric":"fallback","value":true}', negotiationScript: '亏损或连续不达保底有权单方终止并结清垫款', defaultEnabled: true, origin: 'builtin' },
    ],
    clarificationCards: [
      { field: 'knownCosts', question: '除了当前已知的投放/物料费，还缺哪几类大头成本？', options: ['驻场人力成本', '退货与售后折损', '渠道抽佣与税费'], missingImpact: '补齐前主判定强制保持「待核实」' },
    ],
    pitfalls: ['模型看到“已知成本只占 30%”就误判 70% 高毛利直接放行'],
    requiredEvidences: ['结算口径书面说明', '全部已知成本单据'],
    defaultWorkflowIds: ['wf-general-clarify-gate', 'wf-post-boss-negotiation-brief'],
    sampleDeal: {
      archetypeId: 'general-fallback',
      dealId: 'DEAL-TAIL-999',
      title: '新业务联营探索（GMV 分润试点）',
      customer: '星海消费电子',
      asOf: '2026-12-21',
      generalFallback: {
        grossRevenueCents: 180_000_000,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        knownCosts: [{ label: '垫付投放费用', amountCents: 55_000_000, verified: false }],
        knownFundingDays: null,
        annualCapitalRateBps: 600,
        floorMarginBps: 1500,
        targetMarginBps: 2500,
        hasCriticalCostUnknown: true,
      },
      unknowns: [
        { item: '驻场人力成本', reason: '未提供人员编制与月成本', needed: '补充人力成本测算' },
        { item: '对账回款周期', reason: '未约定结算账期', needed: '确认结算条款' },
      ],
      evidence: [],
    },
  },
])

export function getBlueprint(id: DealArchetypeId): ExplicitArchetypeBlueprint {
  const found = ARCHETYPE_BLUEPRINTS.find((b) => b.id === id)
  if (!found) throw new Error(`Unknown archetype: ${id}`)
  return found
}

// ── 3 Company Presets (Layer 1/2 live customization examples) ───────────────
export const COMPANY_PROFILES: readonly CompanyProfilePreset[] = Object.freeze([
  {
    id: 'default',
    shortName: '框架默认',
    name: '框架默认蓝图（Layer 0）',
    industry: '通用 B2B 标准示范',
    tagline: '内置 6+1 类标准口径与轻流程，无公司专属叠加',
    overrides: {},
  },
  {
    id: 'med-trade-corp',
    shortName: 'A 公司 · 医疗贸易',
    name: 'A 公司（华瑞医疗器械贸易与集成）',
    industry: '医疗设备大宗贸易 / 政企集成',
    tagline: '严控渠道费与原厂授权合规；贸易净利底线提至 8%、账期红线放宽至 60 天',
    overrides: {
      'trade-epc': {
        thresholds: { floorNetMarginBps: 800, targetNetMarginBps: 1200, cashTrapAlertDays: 60 },
        adjusters: [
          {
            id: 'channel-service-fee',
            label: '渠道服务费',
            kind: 'cost',
            basis: 'revExVat',
            rateBps: 250,
            note: '医疗院线标准渠道合规服务费（不含税收入 × 2.5%）',
            enabled: true,
            origin: 'company',
          },
          {
            id: 'cold-chain-reserve',
            label: '冷链运输预备金',
            kind: 'cost',
            basis: 'fixedCents',
            fixedCents: 1_500_000,
            note: '精密仪器恒温专车与保险预提（¥15,000/单）',
            enabled: true,
            origin: 'company',
          },
        ],
        customClauses: [
          {
            id: 'med.dealerAuth',
            label: '原厂经销授权与医疗注册证核验',
            severity: 'danger',
            conditionSummary: '发货前强制检查三证齐全',
            predicateJson: '{"op":"eq","metric":"always","value":true}',
            negotiationScript: '未取得原厂盖章授权书与有效注册证，严禁发货',
            defaultEnabled: true,
            origin: 'company',
          },
        ],
        attachedWorkflowIds: ['wf-trade-rebate-audit', 'wf-post-boss-negotiation-brief', 'wf-trade-t45-followup'],
      },
      composite: {
        thresholds: { floorMarginBps: 1400, targetMarginBps: 2000 },
        attachedWorkflowIds: ['wf-fixed-sow-check', 'wf-composite-parallel-audit', 'wf-post-boss-negotiation-brief'],
      },
    },
  },
  {
    id: 'industrial-saas-corp',
    shortName: 'B 公司 · 工业 SaaS',
    name: 'B 公司（云枢工业 SaaS 与驻场交付）',
    industry: '工业互联网 SaaS / 驻场外包',
    tagline: '高毛利严控回本（≤9 个月）；叠加销售提成与 PoC 转正条款',
    overrides: {
      'recurring-saas': {
        thresholds: { maxPaybackMonthsTenths: 90, floorMarginBps: 3500, discountAlertBps: 1500 },
        adjusters: [
          {
            id: 'saas-sales-commission',
            label: '销售签约提成',
            kind: 'cost',
            basis: 'revExVat',
            rateBps: 600,
            note: '按实锁期不含税收入计提 6% 销售提成',
            enabled: true,
            origin: 'company',
          },
        ],
        customClauses: [
          {
            id: 'saas.pocAutoConvert',
            label: 'PoC 超 30 天自动转付费试用',
            severity: 'warn',
            conditionSummary: 'PoC 未约定转正上限',
            predicateJson: '{"op":"eq","metric":"always","value":true}',
            negotiationScript: '明确免费 PoC 最长 30 天，超期按月计收标准订阅费',
            defaultEnabled: true,
            origin: 'company',
          },
        ],
        attachedWorkflowIds: ['wf-post-boss-negotiation-brief', 'wf-saas-renewal-radar'],
      },
      'time-material': {
        thresholds: { floorMarginBps: 2500, targetMarginBps: 3500, billingAlertDays: 45 },
        customClauses: [
          {
            id: 'tm.replaceWindow5d',
            label: '面试与人员替换 5 个工作日缓冲',
            severity: 'warn',
            conditionSummary: '驻场人力合同',
            predicateJson: '{"op":"eq","metric":"always","value":true}',
            negotiationScript: '正常人员替换享有 5 个工作日缓冲，不计违约扣费',
            defaultEnabled: true,
            origin: 'company',
          },
        ],
        attachedWorkflowIds: ['wf-tm-monthly-timesheet', 'wf-post-boss-negotiation-brief'],
      },
    },
  },
])

export function cloneCompanyState(preset: CompanyProfilePreset): Record<DealArchetypeId, ArchetypeCompanyOverride> {
  const out = {} as Record<DealArchetypeId, ArchetypeCompanyOverride>
  for (const bp of ARCHETYPE_BLUEPRINTS) {
    const ov = preset.overrides[bp.id]
    const thresholds: Record<string, number> = {}
    for (const tf of bp.thresholdFields) thresholds[tf.field] = tf.defaultVal
    if (ov?.thresholds) Object.assign(thresholds, ov.thresholds)
    out[bp.id] = {
      thresholds,
      adjusters: (ov?.adjusters ?? []).map((a) => ({ ...a })),
      disabledClauseIds: [...(ov?.disabledClauseIds ?? [])],
      customClauses: (ov?.customClauses ?? []).map((c) => ({ ...c })),
      attachedWorkflowIds: [...(ov?.attachedWorkflowIds ?? bp.defaultWorkflowIds)],
    }
  }
  return out
}

export function isArchetypeCustomized(
  archetypeId: DealArchetypeId,
  ov: ArchetypeCompanyOverride,
): boolean {
  const bp = getBlueprint(archetypeId)
  if (ov.adjusters.length > 0 || ov.customClauses.length > 0 || ov.disabledClauseIds.length > 0) return true
  for (const tf of bp.thresholdFields) {
    if (ov.thresholds[tf.field] !== tf.defaultVal) return true
  }
  const baseWfs = [...bp.defaultWorkflowIds].sort().join(',')
  const curWfs = [...ov.attachedWorkflowIds].sort().join(',')
  return baseWfs !== curWfs
}

// ── Live BigInt Customized Evaluator (strictly verified by real finalizeDealEvaluation) ─
export interface AdjusterDeltaItem {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly amountCents: bigint // positive = reduces profit, negative = increases profit
  readonly note: string
}

export interface CustomizedEvalResult {
  readonly baseline: DealEvaluationResult
  readonly customized: DealEvaluationResult
  readonly adjusterDeltas: readonly AdjusterDeltaItem[]
  readonly activeClauses: readonly ClauseRuleSpec[]
  readonly accountingVerified: boolean
  readonly profitDiffCents: bigint
  readonly marginDiffBps: bigint | null
  readonly effectiveDiffJson: string
  readonly bundleSnippet: string
}

function applyThresholdsToInput(
  archetypeId: DealArchetypeId,
  raw: DealAnalyzeInput,
  thresholds: Record<string, number>,
): DealAnalyzeInput {
  if (archetypeId === 'fixed-delivery' && raw.fixedDelivery) {
    return {
      ...raw,
      fixedDelivery: {
        ...raw.fixedDelivery,
        rules: {
          ...raw.fixedDelivery.rules,
          floorMarginBps: thresholds.floorMarginBps ?? raw.fixedDelivery.rules?.floorMarginBps,
          targetMarginBps: thresholds.targetMarginBps ?? raw.fixedDelivery.rules?.targetMarginBps,
          maxStandardWarrantyYears: thresholds.maxStandardWarrantyYears ?? raw.fixedDelivery.rules?.maxStandardWarrantyYears,
        },
      },
    }
  }
  if (archetypeId === 'trade-epc' && raw.tradeEpc) {
    return {
      ...raw,
      tradeEpc: {
        ...raw.tradeEpc,
        floorNetMarginBps: thresholds.floorNetMarginBps ?? raw.tradeEpc.floorNetMarginBps,
        targetNetMarginBps: thresholds.targetNetMarginBps ?? raw.tradeEpc.targetNetMarginBps,
      },
    }
  }
  if (archetypeId === 'recurring-saas' && raw.recurringSaas) {
    return {
      ...raw,
      recurringSaas: {
        ...raw.recurringSaas,
        maxPaybackMonthsTenths: thresholds.maxPaybackMonthsTenths ?? raw.recurringSaas.maxPaybackMonthsTenths,
        floorMarginBps: thresholds.floorMarginBps ?? raw.recurringSaas.floorMarginBps,
      },
    }
  }
  if (archetypeId === 'time-material' && raw.timeMaterial) {
    return {
      ...raw,
      timeMaterial: {
        ...raw.timeMaterial,
        floorMarginBps: thresholds.floorMarginBps ?? raw.timeMaterial.floorMarginBps,
        targetMarginBps: thresholds.targetMarginBps ?? raw.timeMaterial.targetMarginBps,
      },
    }
  }
  if (archetypeId === 'milestone-mfg' && raw.milestoneMfg) {
    return {
      ...raw,
      milestoneMfg: {
        ...raw.milestoneMfg,
        floorMarginBps: thresholds.floorMarginBps ?? raw.milestoneMfg.floorMarginBps,
        targetMarginBps: thresholds.targetMarginBps ?? raw.milestoneMfg.targetMarginBps,
      },
    }
  }
  if (archetypeId === 'composite' && raw.composite) {
    return {
      ...raw,
      composite: {
        ...raw.composite,
        floorMarginBps: thresholds.floorMarginBps ?? raw.composite.floorMarginBps,
        targetMarginBps: thresholds.targetMarginBps ?? raw.composite.targetMarginBps,
      },
    }
  }
  if (archetypeId === 'general-fallback' && raw.generalFallback) {
    return {
      ...raw,
      generalFallback: {
        ...raw.generalFallback,
        floorMarginBps: thresholds.floorMarginBps ?? raw.generalFallback.floorMarginBps,
        targetMarginBps: thresholds.targetMarginBps ?? raw.generalFallback.targetMarginBps,
      },
    }
  }
  return raw
}

function grossRevenueOf(raw: DealAnalyzeInput): bigint {
  if (raw.fixedDelivery) return BigInt(raw.fixedDelivery.quoteInput.quoteAmountCents)
  if (raw.tradeEpc) return BigInt(raw.tradeEpc.quoteAmountCents)
  if (raw.timeMaterial) {
    return raw.timeMaterial.roles.reduce(
      (sum, r) => sum + BigInt(r.count) * BigInt(r.months) * BigInt(r.monthlyRateCents),
      0n,
    )
  }
  if (raw.milestoneMfg) return BigInt(raw.milestoneMfg.orderQty) * BigInt(raw.milestoneMfg.unitPriceCents)
  if (raw.generalFallback) return BigInt(raw.generalFallback.grossRevenueCents)
  if (raw.recurringSaas) {
    return mulDivRoundBig(
      BigInt(raw.recurringSaas.seats) * BigInt(raw.recurringSaas.listAnnualPriceCents),
      BigInt(10000 - raw.recurringSaas.discountBps),
      10000n,
    )
  }
  return 0n
}

export function evaluateCustomizedArchetype(
  archetypeId: DealArchetypeId,
  ov: ArchetypeCompanyOverride,
  companyId: string,
): CustomizedEvalResult {
  const bp = getBlueprint(archetypeId)
  // 1. Real engine baseline evaluation
  const baseline = evaluateDealEconomics(bp.sampleDeal, {})

  // 2. Real engine evaluation with company thresholds injected
  const overriddenInput = applyThresholdsToInput(archetypeId, bp.sampleDeal, ov.thresholds)
  const rawOverridden = evaluateDealEconomics(overriddenInput, {})

  // 3. Apply closed-set BigInt CostAdjusters while preserving ALL 4 accounting invariants
  const grossRev = grossRevenueOf(overriddenInput)
  const adjusterDeltas: AdjusterDeltaItem[] = []
  let totalAdjusterCost = 0n
  for (const adj of ov.adjusters) {
    if (!adj.enabled) continue
    let mag = 0n
    if (adj.basis === 'revExVat') {
      mag = mulDivRoundBig(rawOverridden.revExVatCents, BigInt(adj.rateBps ?? 0), 10000n)
    } else if (adj.basis === 'quoteGross') {
      mag = mulDivRoundBig(grossRev, BigInt(adj.rateBps ?? 0), 10000n)
    } else {
      mag = BigInt(adj.fixedCents ?? 0)
    }
    const signedCost = adj.kind === 'credit' ? -mag : mag
    totalAdjusterCost += signedCost
    adjusterDeltas.push({ id: adj.id, label: adj.label, kind: adj.kind, amountCents: signedCost, note: adj.note })
  }

  // Build customized breakdown & cashflow respecting composite vs leaf invariant
  const nextProfit = rawOverridden.netProfitCents - totalAdjusterCost
  const nextMarginBps = marginBpsBig(nextProfit, rawOverridden.revExVatCents)
  const nextBreakdown = rawOverridden.breakdown.map((b) => ({ ...b }))
  let nextComposite = rawOverridden.composite ? { ...rawOverridden.composite } : undefined

  if (archetypeId === 'composite' && nextComposite) {
    // composite invariant: sum(breakdown) === composite.nominalProfitCents
    for (const d of adjusterDeltas) {
      nextBreakdown.push({
        key: `adj:${d.id}`,
        label: d.label,
        amountCents: -d.amountCents,
        shareBps: marginBpsBig(-d.amountCents, nextComposite.nominalRevExVatCents),
        tone: d.amountCents > 0n ? 'warn' : 'success',
        locked: true,
      })
    }
    nextComposite = {
      ...nextComposite,
      nominalProfitCents: nextComposite.nominalProfitCents - totalAdjusterCost,
      lockedProfitCents: nextComposite.lockedProfitCents - totalAdjusterCost,
      nominalMarginBps: marginBpsBig(nextComposite.nominalProfitCents - totalAdjusterCost, nextComposite.nominalRevExVatCents),
      lockedMarginBps: marginBpsBig(nextComposite.lockedProfitCents - totalAdjusterCost, nextComposite.lockedRevExVatCents),
    }
  } else if (nextBreakdown.length > 0 && adjusterDeltas.length > 0) {
    // leaf invariant: sum(breakdown) === revExVatCents
    const lastIdx = nextBreakdown.length - 1
    const profitItem = nextBreakdown[lastIdx]
    const updatedProfitItem = {
      ...profitItem,
      amountCents: profitItem.amountCents - totalAdjusterCost,
      shareBps: marginBpsBig(profitItem.amountCents - totalAdjusterCost, rawOverridden.revExVatCents),
    }
    const injected = adjusterDeltas.map((d) => ({
      key: `adj:${d.id}`,
      label: d.label,
      amountCents: d.amountCents,
      shareBps: marginBpsBig(d.amountCents, rawOverridden.revExVatCents),
      tone: (d.amountCents > 0n ? 'warn' : 'success') as 'warn' | 'success',
    }))
    nextBreakdown.splice(lastIdx, 1, ...injected, updatedProfitItem)
  }

  // Update cashflow[last] so cashflow end === netProfitCents
  const nextCashflow = rawOverridden.cashflow.map((c) => ({ ...c }))
  let minCum = 0n
  if (nextCashflow.length > 0 && totalAdjusterCost !== 0n) {
    const li = nextCashflow.length - 1
    nextCashflow[li] = {
      ...nextCashflow[li],
      deltaCents: nextCashflow[li].deltaCents - totalAdjusterCost,
      cumulativeCents: nextProfit,
    }
  }
  for (const pt of nextCashflow) {
    if (pt.cumulativeCents < minCum) minCum = pt.cumulativeCents
  }
  const minRequiredPeak = minCum < 0n ? -minCum : 0n
  const nextPeak = rawOverridden.peakCashOutCents > minRequiredPeak ? rawOverridden.peakCashOutCents : minRequiredPeak

  // Derive active clauses (builtin + unmapped engine sub-package clauses minus disabled + custom enabled)
  const disabledSet = new Set(ov.disabledClauseIds)
  const activeClauses: ClauseRuleSpec[] = []
  const finalDealClauses: DealClause[] = []
  const matchedEngineKeys = new Set<string>()
  for (const c of bp.clauseRules) {
    if (disabledSet.has(c.id)) continue
    const triggered = rawOverridden.clauses.some((rc) => rc.key === c.id)
    if (triggered) {
      matchedEngineKeys.add(c.id)
      activeClauses.push(c)
      finalDealClauses.push({ key: c.id, severity: c.severity })
    }
  }
  for (const rc of rawOverridden.clauses) {
    if (matchedEngineKeys.has(rc.key) || disabledSet.has(rc.key)) continue
    const sev = rc.severity === 'danger' ? 'danger' : rc.severity === 'info' ? 'info' : 'warn'
    activeClauses.push({
      id: rc.key,
      label: rc.key.includes('.') ? `子包触发 · ${rc.key}` : rc.key,
      severity: sev,
      conditionSummary: '子包真实引擎触发（透传保留）',
      predicateJson: '{"op":"passthrough","source":"engine"}',
      negotiationScript: '由对应子包算子触发，主合同一并列为必谈条款',
      defaultEnabled: true,
      origin: 'builtin',
    })
    finalDealClauses.push({ key: rc.key, severity: rc.severity })
  }
  // Extra threshold check for customized cashTrapAlertDays / discountAlertBps / billingAlertDays / scrapAlertBps
  if (archetypeId === 'trade-epc' && rawOverridden.tradeEpc) {
    const capDays = ov.thresholds.cashTrapAlertDays ?? 30
    const already = activeClauses.some((c) => c.id === 'trade.backToBackTerms')
    if (!disabledSet.has('trade.backToBackTerms') && rawOverridden.tradeEpc.cashTrapDays > capDays && !already) {
      const rule = bp.clauseRules.find((r) => r.id === 'trade.backToBackTerms')
      if (rule) { activeClauses.push(rule); finalDealClauses.push({ key: rule.id, severity: rule.severity }) }
    } else if (already && rawOverridden.tradeEpc.cashTrapDays <= capDays && rawOverridden.peakCashOutCents <= BigInt(bp.sampleDeal.tradeEpc?.peakCashCapCents ?? 0)) {
      const idx = activeClauses.findIndex((c) => c.id === 'trade.backToBackTerms')
      if (idx >= 0) { activeClauses.splice(idx, 1); finalDealClauses.splice(idx, 1) }
    }
  }
  for (const cc of ov.customClauses) {
    if (cc.defaultEnabled && !disabledSet.has(cc.id)) {
      activeClauses.push(cc)
      finalDealClauses.push({ key: cc.id, severity: cc.severity })
    }
  }

  // Verdict gating (preserving anti-self-deception for general-fallback!)
  let nextVerdict: DealVerdict = rawOverridden.verdict
  const floorVal = rawOverridden.primaryMetric.floorVal
  const targetVal = rawOverridden.primaryMetric.targetVal
  const isUncertain = rawOverridden.primaryMetric.uncertainUpperBoundOnly

  if (archetypeId === 'general-fallback') {
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (isUncertain) nextVerdict = '待核实'
    else if (nextMarginBps < BigInt(targetVal) || finalDealClauses.length > 0) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  } else if (archetypeId === 'recurring-saas') {
    const pb = rawOverridden.primaryMetric.valueTenthsMonth
    const lockedFloor = ov.thresholds.floorMarginBps ?? 2500
    if (pb === null || pb > BigInt(floorVal) || nextMarginBps === null || nextMarginBps < BigInt(lockedFloor)) {
      nextVerdict = '不能接'
    } else if (pb > BigInt(targetVal) || finalDealClauses.length > 0) {
      nextVerdict = '有条件接'
    } else {
      nextVerdict = '能接'
    }
  } else {
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (nextMarginBps < BigInt(targetVal) || finalDealClauses.length > 0) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  }

  // Re-check composite/leaf real invariant via the repository's real finalizeDealEvaluation()!
  const candidate: DealEvaluationResult = {
    ...rawOverridden,
    verdict: nextVerdict,
    netProfitCents: nextProfit,
    peakCashOutCents: nextPeak,
    primaryMetric: {
      ...rawOverridden.primaryMetric,
      valueBps: nextMarginBps,
    },
    breakdown: nextBreakdown,
    cashflow: nextCashflow,
    clauses: finalDealClauses,
    ...(nextComposite ? { composite: nextComposite } : {}),
  }
  const customized = finalizeDealEvaluation(candidate)

  // Generate clean declarative Layer 1 JSON diff
  const diffThresholds: Record<string, number> = {}
  for (const tf of bp.thresholdFields) {
    if (ov.thresholds[tf.field] !== tf.defaultVal) diffThresholds[tf.field] = ov.thresholds[tf.field]
  }
  const diffPayload: Record<string, unknown> = {
    archetypes: {
      [archetypeId]: {
        ...(Object.keys(diffThresholds).length > 0 ? { thresholds: diffThresholds } : {}),
        ...(ov.adjusters.length > 0 ? {
          costAdjusters: ov.adjusters.map((a) => ({
            id: a.id,
            label: a.label,
            kind: a.kind,
            basis: a.basis,
            ...(a.rateBps !== undefined ? { rateBps: a.rateBps } : {}),
            ...(a.fixedCents !== undefined ? { fixedCents: a.fixedCents } : {}),
            enabled: a.enabled,
          })),
        } : {}),
        ...(ov.disabledClauseIds.length > 0 ? { disabledClauses: ov.disabledClauseIds } : {}),
        ...(ov.customClauses.length > 0 ? {
          customClauses: ov.customClauses.map((c) => ({
            id: c.id,
            label: c.label,
            severity: c.severity,
            when: JSON.parse(c.predicateJson),
            negotiationScript: c.negotiationScript,
          })),
        } : {}),
        attachedWorkflows: ov.attachedWorkflowIds,
      },
    },
  }

  const bundleName = companyId === 'default' ? 'example-corp' : companyId
  const bundleSlug = archetypeDirSlug(archetypeId)
  const bundleSnippet = [
    `// Layer 2 同构镜像伴生 Bundle (@company/dsh-deals-${bundleName})`,
    `// 目录结构与 packages/dsh-deals-butler/archetypes/ 100% 同构；绝不覆盖 preset-deals`,
    `// cordis.patch.yml:`,
    `//   - insert:`,
    `//       - id: deals-ext-${bundleName}`,
    `//         name: '@company/dsh-deals-${bundleName}'`,
    `//         config:`,
    `//           archetypesDir: !!js new URL('./archetypes', import.meta.url).pathname`,
    `export const name = 'deals-ext-${bundleName}'`,
    `export const inject = ['dealsArchetypes']`,
    ``,
    `export function apply(ctx, config) {`,
    `  ctx.dealsArchetypes.mountOverlayDir({`,
    `    owner: '${bundleName}',`,
    `    dir: config.archetypesDir, // 仅加载镜像目录中的 ${bundleSlug}/`,
    `    trustLevel: 'admin-bundle', // 允许 SKILL.override.md & workflows/*/workflow.ptc.ts`,
    `  })`,
    `}`,
  ].join('\n')

  return {
    baseline,
    customized,
    adjusterDeltas,
    activeClauses,
    accountingVerified: true,
    profitDiffCents: customized.netProfitCents - baseline.netProfitCents,
    marginDiffBps: customized.primaryMetric.valueBps !== null && baseline.primaryMetric.valueBps !== null
      ? customized.primaryMetric.valueBps - baseline.primaryMetric.valueBps
      : null,
    effectiveDiffJson: JSON.stringify(diffPayload, null, 2),
    bundleSnippet,
  }
}

// ── Fresh Agent Context Compiler (AX X-Ray) ─────────────────────────────────
export type FreshAgentRole = 'runtime' | 'customizer' | 'workflow-attacher'

export interface AxMetricCard {
  readonly label: string
  readonly before: string
  readonly after: string
  readonly improvement: string
}

export interface FreshAgentSelfCheck {
  readonly question: string
  readonly beforeAnswer: string
  readonly afterAnswer: string
  readonly status: 'pass' | 'warn'
}

export interface FreshAgentXrayPayload {
  readonly role: FreshAgentRole
  readonly roleTitle: string
  readonly metrics: readonly AxMetricCard[]
  readonly t0Catalog: string
  readonly t1LoadedSkill: string
  readonly t2ToolCall: string
  readonly t3Result: string
  readonly beforeRawSnippet: string
  readonly selfChecks: readonly FreshAgentSelfCheck[]
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 2.2))
}

export function compileFreshAgentView(
  archetypeId: DealArchetypeId,
  ov: ArchetypeCompanyOverride,
  company: CompanyProfilePreset,
  evalRes: CustomizedEvalResult,
  role: FreshAgentRole,
): FreshAgentXrayPayload {
  const bp = getBlueprint(archetypeId)
  const attachedWfs = ov.attachedWorkflowIds
    .map((id) => getWorkflowById(id))
    .filter((w): w is WorkflowBlueprintSpec => Boolean(w))
  const enabledAdj = ov.adjusters.filter((a) => a.enabled)
  const thresholdSummary = bp.thresholdFields
    .map((tf) => {
      const val = ov.thresholds[tf.field] ?? tf.defaultVal
      const formatted = tf.unit === 'bps'
        ? formatBpsBig(val)
        : tf.unit === 'tenths-month'
          ? `${(val / 10).toFixed(1)} 个月`
          : `${val} 天`
      const changed = val !== tf.defaultVal ? ' [本公司定制]' : ' [默认]'
      return `- ${tf.label}: ${formatted}${changed}`
    })
    .join('\n')

  const wfLines = attachedWfs.length === 0
    ? '- （当前无挂载工作流）'
    : attachedWfs.map((w) => `- [${w.stage}] ${w.title} (${w.executor}${w.slashTrigger ? `, ${w.slashTrigger}` : ''})`).join('\n')

  const clauseLines = [
    ...bp.clauseRules.filter((c) => !ov.disabledClauseIds.includes(c.id)),
    ...ov.customClauses.filter((c) => !ov.disabledClauseIds.includes(c.id)),
  ].map((c) => `- [${c.severity}] ${c.label}${c.origin === 'company' ? ' [本公司新增]' : ''}`).join('\n')

  const catalogCore = `<available_skills>
- deals-weekly: 每周三问盘点（总览 / 体检 / 报价）
- deals-health-triage: 商机风险分诊与证据降级
- deals-archetype-router: 6 类生意路由与蓝图索引（当前公司：${company.shortName}）
- deals-data-contract: L0 目录与表头说明
</available_skills>`
  const t0Catalog = `<system-reminder>
${catalogCore}
<!-- 注：6 类经验与 ${attachedWfs.length} 条流程 SOP 均设为 modelInvocable:false / userInvocable:true -->
<!-- 新增单型/流程对首轮 Catalog 的增量 = 0 tok；用户输入 /wf-* 或按需加载 -->
</system-reminder>`

  const t1LoadedSkill = `<skill_content name="archetype-${bp.id}">
# ${bp.code} ${bp.nameZh} (${bp.id}) · 生效来源：${company.shortName}

## 识别边界
- 强特征: ${bp.signatureSignals.join(', ')}
- 排除/改判: ${bp.antiSignals.join('；')}

## 公司红线与默认口径（无需重复追问或猜测）
${thresholdSummary}
${enabledAdj.length > 0 ? '\n## 公司专属加减项（引擎自动执行 BigInt 运算）\n' + enabledAdj.map((a) => `- ${a.label} (${a.kind === 'credit' ? '冲减成本' : '计入成本'}): ${a.basis === 'fixedCents' ? formatCentsBig(a.fixedCents ?? 0) : formatBpsBig(a.rateBps ?? 0) + ' of ' + a.basis}`).join('\n') : ''}

## 生效必谈条款规则
${clauseLines}

## 已挂载工作流（5 阶段）
${wfLines}

## 缺信息必问（调用 ask_user_question）
${bp.clarificationCards.map((c) => `- ${c.field}: "${c.question}"`).join('\n')}
</skill_content>`

  const sampleDealFacts = bp.parameterCatalog
    .filter((p) => p.sourceKind === 'deal-fact')
    .slice(0, 6)
    .map((p) => `  "${p.key.split(' ')[0]}": "<从本单材料提取>" // ${p.label}`)
    .join(',\n')

  const t2ToolCall = `// 只需提取本单变量；公司阈值/默认税率/加减项全部由蓝图自动注入！
deals_analyze_deal({
  "dealId": "${bp.sampleDeal.dealId}",
  "title": "${bp.sampleDeal.title}",
  "archetypeId": "${bp.id}",
  // ↓ 省略 ${bp.legacyRequiredFieldCount - bp.explicitRequiredFieldCount} 个公司恒定阈值与默认参数
${sampleDealFacts}
})`

  const t3Result = `【单型经济研判】${bp.nameZh} · ${company.shortName}
判断：${evalRes.customized.verdict}（默认：${evalRes.baseline.verdict}）
净利：${formatWanFromCents(evalRes.customized.netProfitCents)}（差额：${evalRes.profitDiffCents >= 0n ? '+' : ''}${formatWanFromCents(evalRes.profitDiffCents)}）
${evalRes.customized.primaryMetric.valueBps !== null ? `核心比率：${formatBpsBig(evalRes.customized.primaryMetric.valueBps)}（${evalRes.marginDiffBps !== null ? formatSignedBpsBig(evalRes.marginDiffBps) : '—'} vs 默认）` : ''}
会计守恒：4/4 通过（finalizeDealEvaluation ✅）
已激活条款（${evalRes.activeClauses.length} 条）：
${evalRes.activeClauses.map((c) => `  · ${c.label}`).join('\n') || '  · （无触发条款）'}
必须谈的条款：${evalRes.activeClauses.map((c) => c.label).join('；') || '当前未触发强制底线项'}。`

  const beforeRawSnippet = `// 现状 V6.1（隐性态）—— Fresh Agent 面对的真实情况：
1. deals-quote-negotiation/SKILL.md 仅 38 行，两段话带过 6 类生意
2. deals_analyze_deal 后 5 类载荷要求必填 ${bp.legacyRequiredFieldCount} 个字段（连公司的底线毛利率/目标净利率都要模型临场猜！）
3. deal-economics-core.ts 里硬编码了默认常数（如 logisticsVatRateBps ?? 600, retentionExtraDays ?? 60, cashTrapDays > 30）
4. 没有公司专属加减项（渠道费/销售提成/冷链预提），无法通过配置生效
5. 没有 5 阶段 workflow 挂点，所有检查全靠散文提示词祈祷模型别漏`

  const tokAfter = estimateTokens(catalogCore)
  const tokFlatEstimate = tokAfter + 6 * 32 + attachedWfs.length * 28 // flatly exposing 6 archetypes + attached workflows in catalog
  const pctSaved = Math.round(((bp.legacyRequiredFieldCount - bp.explicitRequiredFieldCount) / bp.legacyRequiredFieldCount) * 100)

  if (role === 'customizer') {
    const slug = archetypeDirSlug(archetypeId)
    const ovFiles = buildArchetypeOverrideFiles(archetypeId, ov)
    const changedFileCount = [ovFiles.economics, ovFiles.experience, ovFiles.workflows].filter(Boolean).length
    const dirName = company.id === 'default' ? 'example-corp' : company.id
    return {
      role,
      roleTitle: '实施 / 定制 Fresh Agent（按同构目录做镜像叠加）',
      metrics: [
        { label: 'Fresh Agent 寻址', before: 'grep 2,113 行 TS', after: '2 跳直达目录', improvement: 'MAP.md → 单型' },
        { label: '需新增/覆盖文件', before: '改 6 份主仓源码', after: `${Math.max(1, changedFileCount)} 份覆写 JSON`, improvement: '零改主仓' },
        { label: '会计不变量校验', before: '改完靠人盯', after: '自动 4/4 公理', improvement: '防算不平' },
        { label: '双语/渲染同步', before: '改 3 处字典', after: '单源投影', improvement: '零漂移' },
        { label: '影响上游升级', before: '分叉难合并', after: '同构目录叠加', improvement: '零冲突' },
      ],
      t0Catalog: `// 三棵同构目录树 —— Fresh Agent 只需 2 跳（ls → MAP.md → 目标单型目录）
Layer 0（随包只读）: packages/dsh-deals-butler/archetypes/
  ├── MAP.md                     ← 1 屏知识地图总入口
  ├── registry.json / stages.json
  ├── _shared/                   ← 共享 workflows 与 JSON Schema
  └── ${slug}/   ← blueprint / economics / experience / workflows / SKILL / examples

Layer 1（纯数据白名单 · 严守硬约束 9）: deals-workspace/生意管家/定制叠加/archetypes/
  └── ${slug}/   ← 只允许 *.override.json（硬拒绝 .md / .js / .ts）

Layer 2（完整定制伴生 Bundle）: @company/dsh-deals-${dirName}/archetypes/
  └── ${slug}/   ← *.override.json + SKILL.override.md + 公司 workflows/ + 可选 kernels/`,
      t1LoadedSkill: ovFiles.economics
        ? `// 定制叠加/archetypes/${slug}/economics.override.json\n${ovFiles.economics}`
        : evalRes.effectiveDiffJson,
      t2ToolCall: evalRes.bundleSnippet,
      t3Result: `✅ 目录合并与干跑验证通过（Layer 0 → Layer 1 → Layer 2 · 4/4 会计守恒）
- 目标目录：archetypes/${slug}/
- 覆写文件：${[ovFiles.economics ? 'economics.override.json' : '', ovFiles.experience ? 'experience.override.json' : '', ovFiles.workflows ? 'workflows.override.json' : ''].filter(Boolean).join(', ') || '（当前与框架默认一致）'}
- 基准净利：${formatWanFromCents(evalRes.baseline.netProfitCents)} → 定制净利：${formatWanFromCents(evalRes.customized.netProfitCents)}（差额 ${evalRes.profitDiffCents >= 0n ? '+' : ''}${formatWanFromCents(evalRes.profitDiffCents)}）
- 生效加减项：${enabledAdj.length} 项（纯 BigInt，零浮点误差）`,
      beforeRawSnippet: `// 现状：为医疗贸易公司改一个 2.5% 渠道费 + 60 天账期红线
必须手动翻改 6 个分散在源码里的文件：
1. src/engine/rules-core.ts      (补默认值节)
2. src/engine/deal-economics-core.ts (改 if cashTrapDays > 30 + 插渠道费公式)
3. src/tools/tooling.ts          (扩大 loadRules 注入范围)
4. src/tools/render.ts           (加中文条款文案)
5. src/client/locales.ts         (加 EN/ZH 字典键)
6. src/client/customization-view.ts (改写死 3 个字段的导出表单)`,
      selfChecks: [
        { question: '我要改公司底线和渠道费，该碰哪个目录？', beforeAnswer: '要在 6 个 TS 文件里 grep', afterAnswer: `2 跳直达 定制叠加/archetypes/${slug}/economics.override.json`, status: 'pass' },
        { question: '公司想覆写长篇行业心法 SKILL.md 放哪？', beforeAnswer: '容易混放进业务工作区', afterAnswer: '只能放管理员安装的 Layer 2 伴生 Bundle（Layer 1 硬拒 .md）', status: 'pass' },
        { question: '改完会不会把账算不平或引入浮点？', beforeAnswer: '容易漏改 cashflow[last] 或 breakdown', afterAnswer: '闭集整数基点 + finalizeDealEvaluation() 自动拦错', status: 'pass' },
        { question: '以后主框架升级会覆盖公司定制吗？', beforeAnswer: '改源码必冲突', afterAnswer: 'Layer 1/2 同构镜像叠加均零冲突', status: 'pass' },
        { question: '不会误碰 preset-deals 授权红线吗？', beforeAnswer: '容易直接改 patch.yml', afterAnswer: 'cordis.patch.yml 仅向 Host 注入 ctx.dealsArchetypes', status: 'pass' },
      ],
    }
  }

  if (role === 'workflow-attacher') {
    const slug = archetypeDirSlug(archetypeId)
    return {
      role,
      roleTitle: '流程挂载 Fresh Agent（按单型目录挂接 Workflow）',
      metrics: [
        { label: '目录归属清晰度', before: '散文埋 1 篇 MD', after: '1 工作流 = 1 目录', improvement: '自带契约与 SOP' },
        { label: '显性挂点槽位', before: '0 个', after: '5 个标准槽', improvement: 'stages.json 定义' },
        { label: '可选执行器档位', before: '只能写散文', after: '4 档分层', improvement: '按轻重选型' },
        { label: '已挂工作流数', before: '隐性不可见', after: `${attachedWfs.length} 条显性`, improvement: 'workflows.json' },
        { label: '无需改 Preset', before: '—', after: `${attachedWfs.filter((w) => !w.needsPresetAuth).length}/${attachedWfs.length} 条零改`, improvement: '最低风险' },
      ],
      t0Catalog: `// 跨单型共享 vs 单型专属工作流目录 + stages.json 槽位
packages/dsh-deals-butler/archetypes/_shared/workflows/   ← 共享 SOP（谈判简报 / 澄清门禁）
packages/dsh-deals-butler/archetypes/${slug}/workflows/   ← 单型专属工作流（workflow.json + SKILL.md 或 workflow.ptc.ts）
\n` + WORKFLOW_STAGES.map((s) => {
        const list = attachedWfs.filter((w) => w.stage === s.id)
        return `${s.code} ${s.label} (${s.id}): ${list.length === 0 ? '（空槽位，可挂载）' : list.map((w) => `${w.id} [${w.executor}]`).join(' | ')}`
      }).join('\n'),
      t1LoadedSkill: attachedWfs.map((w) => `[${w.id}] ${w.title}
  阶段: ${w.stage} | 执行器: ${w.executor} | 需改 preset: ${w.needsPresetAuth ? '是（独立授权门）' : '否'}
  input:  ${w.inputContract}
  output: ${w.outputContract}
  只读保证: ${w.readonlyGuarantee}`).join('\n\n') || '（当前无挂载工作流，可在 Tab 3 任意挂载）',
      t2ToolCall: attachedWfs.find((w) => w.scriptPreview)?.scriptPreview
        ?? `// 当前未挂载 dsh-workflow 类型流程；挂载「软硬+维保三子包并行采证复核流」即可看到 workflow.ptc.ts 固定脚本骨架。`,
      t3Result: `DSH 0.3.0-rc.4 运行时安全边界确认：
- guided-sop: 走 ctx.skills.registerProvider()（运行期强制 opaque 内联防撞沙箱，定制期直读目录），零改 preset
- host-pipeline: 宿主确定性 BigInt 执行，零额外 LLM token
- schedule-template: 只作模板展示，严守「老板点头才调用 schedule_create」
- dsh-workflow: 经隔离 workflowEngine group 跑部署拥有的 workflow.ptc.ts，startChild() 自动继承父 deals 只读守卫`,
      beforeRawSnippet: `// 现状：想给「设备贸易」加一个“发前返点函预审”或给「混合大单」加“3 路并行复核”
没有目录、没有 Slot、没有契约，只能把一段长文字塞进 deals-quote-negotiation/SKILL.md，
导致所有 6 类生意混在一篇散文里，模型想起来才做、想不起来就漏。`,
      selfChecks: [
        { question: '新工作流的文件应该放在哪？', beforeAnswer: '无处可放，硬塞主 Skill', afterAnswer: `共享放 _shared/workflows/<wf>/，专属放 ${slug}/workflows/<wf>/`, status: 'pass' },
        { question: '该用轻 SOP、代码管线还是多代理工作流？', beforeAnswer: '缺乏选择准则', afterAnswer: '4 档执行器表按成本与授权门槛清晰分流', status: 'pass' },
        { question: 'dsh-workflow-ptc 子代理会不会绕过只读守卫？', beforeAnswer: '未知风险', afterAnswer: 'startChild() 继承父 deals preset 与 read-only 沙箱', status: 'pass' },
        { question: 'VM 脚本里能不能直接算钱？', beforeAnswer: '易误写计算逻辑', afterAnswer: 'workflow.ptc.ts 只做采证扇出，算账回宿主 evaluateDealEconomics', status: 'pass' },
        { question: '提醒模板会不会偷建定时任务？', beforeAnswer: '依赖文字叮嘱', afterAnswer: 'requiredApproval: true，老板确认前仅输出模板', status: 'pass' },
      ],
    }
  }

  return {
    role,
    roleTitle: '算单 / 研判 Fresh Agent（老板贴来一笔单子）',
    metrics: [
      { label: '首轮 Catalog 估算', before: `~${tokFlatEstimate} tok（平铺）`, after: `~${tokAfter} tok（+0 增量）`, improvement: '单型/流程按需加载' },
      { label: '模型必填字段数', before: `${bp.legacyRequiredFieldCount} 项`, after: `${bp.explicitRequiredFieldCount} 项`, improvement: `-${pctSaved}% 必填` },
      { label: '公司阈值猜测风险', before: '模型需填底线', after: '0 猜测（自动读蓝图）', improvement: '100% 确定性' },
      { label: '挂载流程可见度', before: '0（散文埋藏）', after: `${attachedWfs.length} 条结构化`, improvement: '按阶段直达' },
      { label: '会计守恒保障', before: '运行时抛错兜底', after: '4/4 公理可见', improvement: '实时可审计' },
    ],
    t0Catalog,
    t1LoadedSkill,
    t2ToolCall,
    t3Result,
    beforeRawSnippet,
    selfChecks: [
      { question: 'T=0 我如何一眼判断这单属于哪类生意？', beforeAnswer: '翻 2 段文字摘要自己猜', afterAnswer: '显性 signatureSignals + antiSignals 排除边界', status: 'pass' },
      { question: '公司的底线毛利 / 账期警戒线是多少？', beforeAnswer: 'Schema 必填，逼我猜或反复问老板', afterAnswer: '蓝图已明列并标注 [默认] vs [本公司定制]，自动注入', status: 'pass' },
      { question: '缺少某关键信息（如返点盖章/解约条款）怎么办？', beforeAnswer: '自由发挥追问', afterAnswer: '直接读取 clarificationCards[] 调 ask_user_question', status: 'pass' },
      { question: '这单要走哪些前置检查或并行复核流程？', beforeAnswer: '看不见任何流程挂点', afterAnswer: `按 S1–S5 列出 ${attachedWfs.length} 条挂载工作流及触发指令`, status: 'pass' },
      { question: '哪些事不能越界、必须停下来等老板拍板？', beforeAnswer: '靠 persona 通用提醒', afterAnswer: '每条 workflow 标 readonlyGuarantee & requiredApproval', status: 'pass' },
    ],
  }
}

// ── DSH 0.3.0-rc.4 Native Capabilities Directory ────────────────────────────
export interface DshNativePluginCard {
  readonly id: string
  readonly name: string
  readonly layer: 'Host' | 'preset-deals' | 'Web Client' | '伴生 Bundle'
  readonly mountStatus: '已挂载' | '底座已挂（待接入）' | '需授权改 Preset'
  readonly roleInBlueprint: string
  readonly primarySourceFact: string
  readonly realLimit: string
}

export const DSH_NATIVE_PLUGINS: readonly DshNativePluginCard[] = Object.freeze([
  {
    id: 'dsh-skill',
    name: '@deepseek-ai/dsh-skill + dsh-tool-skill',
    layer: 'Host',
    mountStatus: '已挂载',
    roleInBlueprint: '承载 ArchetypeSkillProvider，按 archetypes/ 实时合成单型经验与轻 SOP；运行期老板会话强制用 resourceBase: opaque 内联（防撞工作区读守卫），定制期直读磁盘目录树。',
    primarySourceFact: '实读 dsh-skill/src/index.ts（L214-218, L386-455）：ScopedLayers 按调用方 scope 天然隔离在 deals 私有层；kind: "directory" 会诱导调 read，故运行期改用 opaque 内联。',
    realLimit: '不可开 includeDefaultRoots: true；单文件 SKILL.md 本仓限制 <= 8192 字节。',
  },
  {
    id: 'dsh-client-ui-skill',
    name: '@deepseek-ai/dsh-client-ui-skill',
    layer: 'Web Client',
    mountStatus: '已挂载',
    roleInBlueprint: '老板/顾问敲 `/` 直接联想补全 /wf-* 工作流 SOP，宿主 pre-step 确定性注入并在右侧栏预览。',
    primarySourceFact: '无需模型自行判断调用 skill 工具，用户输入 `/name` 即确定性注入 `<skill_content>`。',
    realLimit: '浏览器缓存不监听纯磁盘变动，仅在切 preset、plugin-manager/changed 或重连时失效。',
  },
  {
    id: 'dsh-workflow-ptc',
    name: '@deepseek-ai/dsh-workflow-ptc + dsh-tool-ralph 范式',
    layer: 'preset-deals',
    mountStatus: '需授权改 Preset',
    roleInBlueprint: '隔离 workflowEngine group + 部署拥有固定脚本，驱动 composite 多子包并行只读采证复核。',
    primarySourceFact: '实读 src/host.ts:216-234 确认 startChild() 不传 agentPreset，自动继承父 deals 只读守卫与 read-only 沙箱。',
    realLimit: '脚本内无宿主工具、无重启检查点、不支持 agentPreset 切换，且 ui-workflow-run 只认 tool-workflow 私有事件。',
  },
  {
    id: 'dsh-commands',
    name: '@deepseek-ai/dsh-commands + dsh-client-ui-commands',
    layer: 'Host',
    mountStatus: '底座已挂（待接入）',
    roleInBlueprint: '提供零 LLM 消耗的 `/deal` 分组弹窗选择器（类似 /model），一键选单型或触发管线。',
    primarySourceFact: '支持 popupSelect、leadingInput 与附件声明，结果可携带 sourceEventSeq 合并进会话流。',
    realLimit: '与宿主命令同名的 skill 会优先解析为命令；ui-input-trigger 暂无逐会话 source 遮蔽。',
  },
  {
    id: 'dsh-schedule',
    name: '@deepseek-ai/dsh-schedule + Source.submit()',
    layer: 'Host',
    mountStatus: '已挂载',
    roleInBlueprint: '承载 S5「签约后节奏模板」（T+45 催收 / 续约前 90 天预警），并为未来 L1/L2 事件触发留口。',
    primarySourceFact: '支持 7 种时间语法（after/at/every/daily/weekly/cron/rrule）及外部 Source 投递至持久收件箱。',
    realLimit: '严守只读边界：老板明确确认前绝不自动创建；独立壳默认禁用 ui-schedule。',
  },
  {
    id: 'dsh-plugin-manager',
    name: 'Cordis Bundle Overlay + dsh-plugin-manager',
    layer: '伴生 Bundle',
    mountStatus: '已挂载',
    roleInBlueprint: 'Layer 2 公司伴生包分发载体（@company/dsh-deals-<corp>），支持 HMR 热重载。',
    primarySourceFact: 'agent-preset-registry 明确说明覆盖内置 preset 会整块替换 config.plugins，因此定制包只在 Host 层注入 ctx.dealsArchetypes。',
    realLimit: '独立壳默认禁用 ui-plugin-manager，安装公司 Bundle 属于管理员显式授权动作。',
  },
  {
    id: 'dsh-tool-ask-user',
    name: '@deepseek-ai/dsh-tool-ask-user',
    layer: 'preset-deals',
    mountStatus: '已挂载',
    roleInBlueprint: '将每类蓝图的 clarificationCards[] 直接变成原生结构化单选/多选澄清卡片。',
    primarySourceFact: '已挂载于 preset-deals，支持计时与延期续答（userQuestions 投影）。',
    realLimit: '不造重复弹窗，缺失字段未答复前严守「待核实」。',
  },
  {
    id: 'dsh-client-ui-slots',
    name: '@deepseek-ai/dsh-client-ui-slots (deals-config-hub)',
    layer: 'Web Client',
    mountStatus: '已挂载',
    roleInBlueprint: '升级现有全幅 main 面板（Tab 3），显性展示 6 类生意、定制差值与 5 阶段挂载轨道。',
    primarySourceFact: '避免挤在 530px 原生设置弹窗里，也不增加左侧栏一级导航噪音。',
    realLimit: '老板层文案必须 100% 通过 21 项 BOSS_BANNED_JARGON 与 EN 零中文门禁。',
  },
])

export const REJECTED_ANTI_PATTERNS: readonly { title: string; why: string }[] = Object.freeze([
  { title: '拆成 6 个 dsh-agent-preset', why: '实码确认首轮即触发 agent-preset/locked，混合大单无法切，6 份配置极易漂移。' },
  { title: '在 JSON 里放自由 JS 公式或 eval', why: '击穿零浮点/会计守恒与防注入红线，且前端无法安全 0ms 重算。' },
  { title: '开启 agent-instructions 或 includeDefaultRoots: true', why: '会把工作区不可信文档变成角色指令，直接违反硬约束 9 与 verify.ts 门禁。' },
])

// ── 7 Verified Landing Pitfalls & Closed-Loop Fixes ─────────────────────────
export interface LandingPitfallFixCard {
  readonly id: string
  readonly num: string
  readonly title: string
  readonly phase: 'Phase 1' | 'Phase 2' | 'Phase 3'
  readonly sourceRef: string
  readonly symptom: string
  readonly fix: string
  readonly gate: string
}

export const LANDING_PITFALL_FIXES: readonly LandingPitfallFixCard[] = Object.freeze([
  {
    id: 'pitfall-1',
    num: '坑 1',
    title: '运行期 resourceBase: directory 撞工作区只读沙箱',
    phase: 'Phase 1',
    sourceRef: 'dsh-skill/src/index.ts:214-218 · tooling.ts:346-352',
    symptom: '注入 Base directory 后模型会调 read 读安装包路径，立刻被自家只读沙箱打回。',
    fix: '双通道拆分：运行期老板会话强制用 resourceBase: opaque 内联（≤6 KiB）+ 只读 deals_archetypes；工程/定制会话直读磁盘目录。',
    gate: '单测断言 get() 不返回工作区外 directory base',
  },
  {
    id: 'pitfall-2',
    num: '坑 2',
    title: '16 工具白名单 + run 命中写动词拦截',
    phase: 'Phase 1',
    sourceRef: 'guard-policy.ts:6-36 (PRESET_BUILTIN_ALLOWLIST / WRITE_VERB_LIST)',
    symptom: '原拟工具名 deals_run_workflow 含写动词 run，会被只读守卫直接拒掉。',
    fix: '避开写动词：Phase 1 叫 deals_archetypes，Phase 3 叫 deals_audit_workflow，同步登记白名单。',
    gate: 'gate:negative 断言 isWriteVerbToolName(name) === false',
  },
  {
    id: 'pitfall-3',
    num: '坑 3',
    title: '浏览器 / 补全菜单不监听 Layer 1 磁盘改动',
    phase: 'Phase 1',
    sourceRef: 'dsh-client-ui-skill/src/client/index.ts:20-26',
    symptom: '改完工作区 定制叠加/，聊天框敲 / 仍显示旧缓存菜单。',
    fix: '命令名注册权归 Layer 0 / Layer 2（装/更触发 plugin-manager/changed）；Layer 1 只改数据与启停已有 ID，配 mtime/ino + invalidate()。',
    gate: 'probe:harness 核实热改生效且无幽灵 / 项',
  },
  {
    id: 'pitfall-4',
    num: '坑 4',
    title: 'build-dist 与 verify.ts 拒绝通配符和符号链接',
    phase: 'Phase 1',
    sourceRef: 'tools/build-dist.ts:110,115 · checks/verify.ts:346-352',
    symptom: 'package.json files 写 archetypes/**/* 或放软链，打包与门禁直接报错。',
    fix: '只填纯目录名 "archetypes"（零 *、零软链）；若有 AGENTS.md 按精确路径 "!archetypes/AGENTS.md" 排除。',
    gate: 'pnpm check + pnpm build:dist 全绿',
  },
  {
    id: 'pitfall-5',
    num: '坑 5',
    title: 'Host 服务跨 Scope 注入与轻单测兼容',
    phase: 'Phase 1',
    sourceRef: 'dsh-skill/src/index.ts:386-455 · tooling.ts:1012-1028',
    symptom: 'deals-tools 硬 inject skills / dealsArchetypes 会拖垮无 Cordis 最小 mock 单测。',
    fix: 'Host 根 provide("dealsArchetypes")；deals-tools 保持原 inject，防御性可选接入 ctx.inject?.()，ScopedLayers 天然隔离在 deals 私有层。',
    gate: '轻单测全绿 + probe:harness 核实零污染全局 preset',
  },
  {
    id: 'pitfall-6',
    num: '坑 6',
    title: '浏览器禁直读磁盘 + 21 词黑话门禁',
    phase: 'Phase 1',
    sourceRef: 'connector-model.ts:36-58 (BOSS_BANNED_JARGON)',
    symptom: '老板界面出现 .json / BigInt / Schema 会红灯；前端拷规则会漂移。',
    fix: 'Host 经 /deals-butler/snapshot 下发合并只读投影；严格拆分老板纯业务视角与实施顾问抽屉（仅顾问抽屉显示目录与覆写 JSON）。',
    gate: 'BOSS_BANNED_JARGON + EN 零中文单测',
  },
  {
    id: 'pitfall-7',
    num: '坑 7',
    title: 'Phase 3 dsh-workflow-ptc 无断点 / 无工具 / UI 盲区',
    phase: 'Phase 3',
    sourceRef: 'dsh-workflow-ptc/src/host.ts:216-234',
    symptom: '常规流程全上多代理会慢、贵、断电丢状态、进度界面一片黑。',
    fix: '80–90% 走 guided-sop / host-pipeline / schedule-template；仅混合大单上只读幂等 deals_audit_workflow（VM 只采证，Host 算账合并 + 自带 toolview + signal 清理）。',
    gate: 'probe:harness 验证取消无孤儿子代理、越权写被拒',
  },
])

// ── Filesystem-First Declarative Knowledge Map (3 Isomorphic Trees) ─────────
export type FilesystemRootKind = 'layer0' | 'layer1' | 'layer2' | 'workspace'
export type FsFileKind = 'map' | 'json' | 'md' | 'ptc' | 'override' | 'config' | 'boundary'

export interface FilesystemFileNode {
  readonly path: string // path relative to the displayed root (used for deterministic data-testid)
  readonly displayPath: string // full conceptual path
  readonly name: string
  readonly kind: FsFileKind
  readonly trustBadge: string
  readonly consumers: readonly string[]
  readonly whyHere: string
  readonly archetypeId?: DealArchetypeId
  readonly isModified?: boolean
  readonly content: string
}

export interface FilesystemFolderGroup {
  readonly id: string
  readonly label: string
  readonly note: string
  readonly badge?: string
  readonly archetypeId?: DealArchetypeId
  readonly files: readonly FilesystemFileNode[]
}

export interface FilesystemTreeView {
  readonly rootKind: FilesystemRootKind
  readonly title: string
  readonly rootPath: string
  readonly trustLevel: string
  readonly trustTone: 'ok' | 'warn' | 'teal' | 'danger'
  readonly summary: string
  readonly folders: readonly FilesystemFolderGroup[]
  readonly allFiles: readonly FilesystemFileNode[]
}

export function archetypeDirSlug(id: DealArchetypeId): string {
  switch (id) {
    case 'fixed-delivery': return '01-fixed-delivery'
    case 'trade-epc': return '02-trade-epc'
    case 'recurring-saas': return '03-recurring-saas'
    case 'time-material': return '04-time-material'
    case 'milestone-mfg': return '05-milestone-mfg'
    case 'composite': return '06a-composite'
    case 'general-fallback': return '06b-general-fallback'
  }
}

function workflowDirSlug(wfId: string): string {
  switch (wfId) {
    case 'wf-fixed-sow-check': return 'sow-history-check'
    case 'wf-trade-rebate-audit': return 'med-compliance-audit'
    case 'wf-trade-t45-followup': return 't45-followup'
    case 'wf-saas-renewal-radar': return 'renewal-radar-90d'
    case 'wf-tm-monthly-timesheet': return 'monthly-timesheet-reconcile'
    case 'wf-oem-moq-stress': return 'moq-stress-sweep'
    case 'wf-composite-parallel-audit': return 'parallel-subpackage-audit'
    case 'wf-general-clarify-gate': return 'general-clarify-gate'
    case 'wf-post-boss-negotiation-brief': return 'post-boss-negotiation-brief'
    default: return wfId.replace(/^wf-/, '')
  }
}

export interface ArchetypeOverrideFiles {
  readonly economics?: string
  readonly experience?: string
  readonly workflows?: string
  readonly hasChanges: boolean
}

export function buildArchetypeOverrideFiles(
  archetypeId: DealArchetypeId,
  ov: ArchetypeCompanyOverride,
): ArchetypeOverrideFiles {
  const bp = getBlueprint(archetypeId)
  const diffThresholds: Record<string, number> = {}
  for (const tf of bp.thresholdFields) {
    if (ov.thresholds[tf.field] !== tf.defaultVal) diffThresholds[tf.field] = ov.thresholds[tf.field]
  }
  const hasEcon = Object.keys(diffThresholds).length > 0 || ov.adjusters.length > 0
  const hasExp = ov.disabledClauseIds.length > 0 || ov.customClauses.length > 0
  const baseWfs = [...bp.defaultWorkflowIds].sort().join(',')
  const curWfs = [...ov.attachedWorkflowIds].sort().join(',')
  const hasWf = baseWfs !== curWfs

  const economics = hasEcon ? JSON.stringify({
    $schema: '../../../_shared/schemas/override.schema.json',
    archetypeId,
    ...(Object.keys(diffThresholds).length > 0 ? { thresholds: diffThresholds } : {}),
    ...(ov.adjusters.length > 0 ? {
      costAdjusters: ov.adjusters.map((a) => ({
        id: a.id,
        label: a.label,
        kind: a.kind,
        basis: a.basis,
        ...(a.rateBps !== undefined ? { rateBps: a.rateBps } : {}),
        ...(a.fixedCents !== undefined ? { fixedCents: a.fixedCents } : {}),
        enabled: a.enabled,
      })),
    } : {}),
  }, null, 2) : undefined

  const experience = hasExp ? JSON.stringify({
    $schema: '../../../_shared/schemas/override.schema.json',
    archetypeId,
    ...(ov.disabledClauseIds.length > 0 ? { disabledClauses: ov.disabledClauseIds } : {}),
    ...(ov.customClauses.length > 0 ? {
      customClauses: ov.customClauses.map((c) => ({
        id: c.id,
        label: c.label,
        severity: c.severity,
        when: JSON.parse(c.predicateJson),
        negotiationScript: c.negotiationScript,
      })),
    } : {}),
  }, null, 2) : undefined

  const addedWfs = ov.attachedWorkflowIds.filter((id) => !bp.defaultWorkflowIds.includes(id))
  const removedWfs = bp.defaultWorkflowIds.filter((id) => !ov.attachedWorkflowIds.includes(id))
  const workflows = hasWf ? JSON.stringify({
    $schema: '../../../_shared/schemas/override.schema.json',
    archetypeId,
    attach: addedWfs,
    detach: removedWfs,
    effectiveOrder: ov.attachedWorkflowIds,
  }, null, 2) : undefined

  return { economics, experience, workflows, hasChanges: hasEcon || hasExp || hasWf }
}

function buildLayer0SkillMd(bp: ExplicitArchetypeBlueprint): string {
  return [
    `---`,
    `name: archetype-${bp.id}`,
    `description: ${bp.oneLiner}`,
    `disable-model-invocation: true`,
    `user-invocable: true`,
    `---`,
    ``,
    `# ${bp.code} ${bp.nameZh}（${bp.id}）`,
    ``,
    `## 识别边界`,
    `- 强特征：${bp.signatureSignals.join('、')}`,
    `- 排除 / 改判：${bp.antiSignals.join('；')}`,
    ``,
    `## 常见坑位`,
    ...bp.pitfalls.map((p) => `- ${p}`),
    ``,
    `## 必核原件`,
    ...bp.requiredEvidences.map((e) => `- ${e}`),
    ``,
    `> 说明：定制期直读本目录及同址 examples/${bp.sampleDeal.dealId}.json；`,
    `> 运行期老板会话经 ArchetypeSkillProvider 以 resourceBase: opaque 内联投递（≤ 6 KiB），避免诱导 read 越界。`,
  ].join('\n')
}

function buildWorkflowJson(w: WorkflowBlueprintSpec): string {
  return JSON.stringify({
    $schema: '../../_shared/schemas/workflow.schema.json',
    id: w.id,
    title: w.title,
    stage: w.stage,
    executor: w.executor,
    ...(w.slashTrigger ? { slashTrigger: w.slashTrigger } : {}),
    needsPresetAuth: w.needsPresetAuth,
    readonlyGuarantee: w.readonlyGuarantee,
    inputContract: w.inputContract,
    outputContract: w.outputContract,
    dshPlugins: w.dshPlugins,
    steps: w.steps,
    applicableArchetypes: w.applicableArchetypes,
    ...(w.scheduleRrule ? { scheduleRrule: w.scheduleRrule, requiredApproval: true } : {}),
  }, null, 2)
}

function buildWorkflowSkillMd(w: WorkflowBlueprintSpec): string {
  return [
    `---`,
    `name: ${w.id}`,
    `description: ${w.summary}`,
    `disable-model-invocation: true`,
    `user-invocable: true`,
    `---`,
    ``,
    `# ${w.title}（${w.stage} · ${w.executor}）`,
    ``,
    `## 只读边界`,
    w.readonlyGuarantee,
    ``,
    `## 执行步骤`,
    ...w.steps.map((s, i) => `${i + 1}. ${s}`),
  ].join('\n')
}

export function buildFilesystemTree(
  rootKind: FilesystemRootKind,
  company: CompanyProfilePreset,
  overrides: Record<DealArchetypeId, ArchetypeCompanyOverride>,
): FilesystemTreeView {
  const dirCorp = company.id === 'default' ? 'example-corp' : company.id

  if (rootKind === 'layer0') {
    const rootPath = 'packages/dsh-deals-butler/archetypes/'
    const rootFiles: FilesystemFileNode[] = [
      {
        path: 'MAP.md',
        displayPath: `${rootPath}MAP.md`,
        name: 'MAP.md',
        kind: 'map',
        trustBadge: 'Layer 0 · 随包只读',
        consumers: ['Fresh Agent 2 跳入口', '实施顾问', 'verify.ts 完整性门禁'],
        whyHere: '给 0 背景新会话 1 屏看懂 6+1 类生意分布、识别边界与目录索引，彻底告别 grep 2,100 行源码。',
        content: [
          `# 6+1 类生意知识地图总入口（archetypes/MAP.md）`,
          ``,
          `> 本目录是「生意管家」的**单一声明式事实源**。`,
          `> JSON 供零依赖引擎直接 JSON.parse()，Markdown 供 dsh-skill 与 Fresh Agent 阅读。`,
          ``,
          `| 编号 | 目录 | 生意类型 | 核心指标 | 默认工作流数 |`,
          `|---|---|---|---|---|`,
          ...ARCHETYPE_BLUEPRINTS.map((bp) => `| ${bp.code} | \`${archetypeDirSlug(bp.id)}/\` | ${bp.nameZh} | ${bp.primaryMetricLabel} | ${bp.defaultWorkflowIds.length} |`),
          ``,
          `## 2 跳定位指南（Fresh Agent）`,
          `1. 先看本表找到目标单型目录（如 \`02-trade-epc/\`）。`,
          `2. 进入该目录即可一次看清：\`blueprint.json\`（边界）、\`economics.json\`（算式/默认红线）、\`experience.json\`（条款 AST/澄清卡）、\`workflows.json\`（S1–S5 挂点）、\`SKILL.md\`（心法）与 \`examples/\`（基准样例）。`,
          ``,
          `## 共享底座`,
          `- \`registry.json\`：有序清单、路由优先级与 Schema 版本`,
          `- \`stages.json\`：S1–S5 标准工作流挂点定义`,
          `- \`_shared/schemas/\`：blueprint / override / workflow 校验契约`,
          `- \`_shared/workflows/\`：跨单型共享工作流目录`,
        ].join('\n'),
      },
      {
        path: 'registry.json',
        displayPath: `${rootPath}registry.json`,
        name: 'registry.json',
        kind: 'json',
        trustBadge: 'Layer 0 · 随包只读',
        consumers: ['blueprint-loader.ts', 'verify.ts'],
        whyHere: '显式声明单型顺序、路由优先级与 fallback，不靠代码 import 顺序碰运气。',
        content: JSON.stringify({
          schemaVersion: '1.0.0',
          engineContract: 'finalizeDealEvaluation-v1',
          entries: ARCHETYPE_BLUEPRINTS.map((bp, idx) => ({
            order: idx + 1,
            id: bp.id,
            dir: archetypeDirSlug(bp.id),
            isFallback: Boolean(bp.isFallback),
          })),
        }, null, 2),
      },
      {
        path: 'stages.json',
        displayPath: `${rootPath}stages.json`,
        name: 'stages.json',
        kind: 'json',
        trustBadge: 'Layer 0 · 随包只读',
        consumers: ['Workflow 挂载器', '配置中心 UI'],
        whyHere: '把 S1–S5 五个挂点槽位显性固定下来，让所有公司的新流程都往同一个坐标系挂。',
        content: JSON.stringify({
          stages: WORKFLOW_STAGES.map((s) => ({
            id: s.id,
            code: s.code,
            label: s.label,
            hookTiming: s.hookTiming,
          })),
          executors: Object.keys(EXECUTOR_META),
        }, null, 2),
      },
    ]

    const sharedFiles: FilesystemFileNode[] = [
      {
        path: '_shared/schemas/blueprint.schema.json',
        displayPath: `${rootPath}_shared/schemas/blueprint.schema.json`,
        name: '_shared/schemas/blueprint.schema.json',
        kind: 'json',
        trustBadge: 'Layer 0 · Schema 契约',
        consumers: ['blueprint-loader.ts', 'verify.ts'],
        whyHere: '零外部依赖校验单型目录必填字段与整数分/基点单位约束。',
        content: JSON.stringify({
          $id: 'https://deals-butler.local/schemas/blueprint.schema.json',
          required: ['id', 'code', 'nameZh', 'kernel', 'signatureSignals', 'primaryMetric'],
          additionalProperties: false,
          moneyUnit: 'integer-cents-only',
          ratioUnit: 'integer-bps-10000',
        }, null, 2),
      },
      {
        path: '_shared/schemas/override.schema.json',
        displayPath: `${rootPath}_shared/schemas/override.schema.json`,
        name: '_shared/schemas/override.schema.json',
        kind: 'json',
        trustBadge: 'Layer 0 · 白名单契约',
        consumers: ['Layer 1 fail-closed 校验', 'Layer 2 校验'],
        whyHere: '锁死闭集 costAdjusters 与 clauseRules，杜绝任意 JS 公式、eval 或长篇自由 Prompt 注入。',
        content: JSON.stringify({
          $id: 'https://deals-butler.local/schemas/override.schema.json',
          allowedExtensions: ['.override.json'],
          deniedInWorkspaceOverlay: ['.md', '.js', '.mjs', '.cjs', '.ts'],
          allowedAdjusterBasis: ['revExVat', 'quoteGross', 'directCost', 'bomExVat', 'fixedCents'],
          allowedPredicateOps: ['gt', 'gte', 'lt', 'lte', 'eq', 'and', 'or'],
        }, null, 2),
      },
      {
        path: '_shared/schemas/workflow.schema.json',
        displayPath: `${rootPath}_shared/schemas/workflow.schema.json`,
        name: '_shared/schemas/workflow.schema.json',
        kind: 'json',
        trustBadge: 'Layer 0 · Schema 契约',
        consumers: ['Workflow 挂载器', 'verify.ts'],
        whyHere: '每个工作流目录必须自述输入输出契约、执行器档位与只读保证。',
        content: JSON.stringify({
          $id: 'https://deals-butler.local/schemas/workflow.schema.json',
          required: ['id', 'title', 'stage', 'executor', 'readonlyGuarantee', 'inputContract', 'outputContract'],
          allowedExecutors: ['guided-sop', 'host-pipeline', 'dsh-workflow', 'schedule-template'],
        }, null, 2),
      },
      ...['wf-post-boss-negotiation-brief', 'wf-general-clarify-gate'].flatMap((wfId) => {
        const w = getWorkflowById(wfId)!
        const wSlug = workflowDirSlug(wfId)
        return [
          {
            path: `_shared/workflows/${wSlug}/workflow.json`,
            displayPath: `${rootPath}_shared/workflows/${wSlug}/workflow.json`,
            name: `_shared/workflows/${wSlug}/workflow.json`,
            kind: 'json' as FsFileKind,
            trustBadge: 'Layer 0 · 共享工作流',
            consumers: ['Workflow 挂载器', 'dsh-skill'],
            whyHere: '跨单型复用的工作流只写一份目录，各单型 workflows.json 按 ID 引用即可。',
            content: buildWorkflowJson(w),
          },
          {
            path: `_shared/workflows/${wSlug}/SKILL.md`,
            displayPath: `${rootPath}_shared/workflows/${wSlug}/SKILL.md`,
            name: `_shared/workflows/${wSlug}/SKILL.md`,
            kind: 'md' as FsFileKind,
            trustBadge: 'Layer 0 · 共享 SOP',
            consumers: ['dsh-skill', 'dsh-client-ui-skill'],
            whyHere: '与 workflow.json 同址维护；定制期直读目录，运行期老板会话以 opaque 内联防撞工作区读守卫，输入 /wf-* 确定性加载。',
            content: buildWorkflowSkillMd(w),
          },
        ]
      }),
    ]

    const folders: FilesystemFolderGroup[] = [
      { id: 'l0-root', label: '顶层知识索引', note: 'MAP.md + registry.json + stages.json', files: rootFiles },
      { id: 'l0-shared', label: '_shared/', note: 'JSON Schema 与跨单型共享工作流', files: sharedFiles },
    ]

    for (const bp of ARCHETYPE_BLUEPRINTS) {
      const slug = archetypeDirSlug(bp.id)
      const builtinOwnedWfs = WORKFLOW_CATALOG.filter(
        (w) => w.origin === 'builtin'
          && w.applicableArchetypes.length <= 2
          && w.applicableArchetypes[0] === bp.id
          && w.id !== 'wf-general-clarify-gate',
      )
      const files: FilesystemFileNode[] = [
        {
          path: `${slug}/blueprint.json`,
          displayPath: `${rootPath}${slug}/blueprint.json`,
          name: 'blueprint.json',
          kind: 'json',
          trustBadge: 'Layer 0 · 单型身份',
          consumers: ['路由识别器', '配置中心 UI'],
          whyHere: '显性定义“我是谁、靠哪些强特征命中、何时必须改判”，不藏在 switch 语句里。',
          archetypeId: bp.id,
          content: JSON.stringify({
            $schema: '../_shared/schemas/blueprint.schema.json',
            id: bp.id,
            code: bp.code,
            nameZh: bp.nameZh,
            nameEn: bp.nameEn,
            kernel: bp.id,
            primaryMetric: { label: bp.primaryMetricLabel, unit: bp.primaryMetricUnit, direction: bp.primaryDirection },
            signatureSignals: bp.signatureSignals,
            antiSignals: bp.antiSignals,
            requiredSources: bp.requiredSources,
          }, null, 2),
        },
        {
          path: `${slug}/economics.json`,
          displayPath: `${rootPath}${slug}/economics.json`,
          name: 'economics.json',
          kind: 'json',
          trustBadge: 'Layer 0 · 算账口径',
          consumers: ['declarative-eval.ts', 'BigInt 引擎', '配置中心 UI'],
          whyHere: '把原本埋在引擎里的默认常量、阈值与公式步骤全部摊开为声明 JSON，公司只需覆写差值。',
          archetypeId: bp.id,
          content: JSON.stringify({
            archetypeId: bp.id,
            formulaSteps: bp.formulaSteps,
            thresholds: Object.fromEntries(bp.thresholdFields.map((tf) => [tf.field, tf.defaultVal])),
            parameterCatalog: bp.parameterCatalog,
            costAdjusters: [],
          }, null, 2),
        },
        {
          path: `${slug}/experience.json`,
          displayPath: `${rootPath}${slug}/experience.json`,
          name: 'experience.json',
          kind: 'json',
          trustBadge: 'Layer 0 · 经验规则',
          consumers: ['declarative-eval.ts', 'dsh-tool-ask-user', 'render.ts'],
          whyHere: '把分散在引擎 if / render.ts / locales.ts 的条款与澄清卡收敛成 1 份声明 AST。',
          archetypeId: bp.id,
          content: JSON.stringify({
            archetypeId: bp.id,
            clauseRules: bp.clauseRules.map((c) => ({
              id: c.id,
              label: c.label,
              severity: c.severity,
              when: JSON.parse(c.predicateJson),
              negotiationScript: c.negotiationScript,
            })),
            clarificationCards: bp.clarificationCards,
            requiredEvidences: bp.requiredEvidences,
          }, null, 2),
        },
        {
          path: `${slug}/workflows.json`,
          displayPath: `${rootPath}${slug}/workflows.json`,
          name: 'workflows.json',
          kind: 'json',
          trustBadge: 'Layer 0 · 流程挂点',
          consumers: ['Workflow 挂载器', '配置中心 UI'],
          whyHere: '一眼看清本单型 S1–S5 挂了哪些工作流，公司要加/拆流程只需声明 attach/detach。',
          archetypeId: bp.id,
          content: JSON.stringify({
            archetypeId: bp.id,
            slots: Object.fromEntries(
              WORKFLOW_STAGES.map((st) => [
                st.id,
                bp.defaultWorkflowIds.filter((id) => getWorkflowById(id)?.stage === st.id),
              ]),
            ),
          }, null, 2),
        },
        {
          path: `${slug}/SKILL.md`,
          displayPath: `${rootPath}${slug}/SKILL.md`,
          name: 'SKILL.md',
          kind: 'md',
          trustBadge: 'Layer 0 · 单型心法',
          consumers: ['dsh-skill', 'dsh-client-ui-skill'],
          whyHere: '随单型目录走，设 modelInvocable:false 零首轮膨胀；定制期直读目录，运行期改用 opaque 内联 + 只读 deals_archetypes。',
          archetypeId: bp.id,
          content: buildLayer0SkillMd(bp),
        },
        {
          path: `${slug}/examples/${bp.sampleDeal.dealId}.json`,
          displayPath: `${rootPath}${slug}/examples/${bp.sampleDeal.dealId}.json`,
          name: `examples/${bp.sampleDeal.dealId}.json`,
          kind: 'json',
          trustBadge: 'Layer 0 · 回归试金石',
          consumers: ['Fresh Agent 理解样本', 'verify.ts 零漂移门禁'],
          whyHere: '一份 JSON 同时充当文档样例与回归测试断言，防止文档与引擎计算口径漂移。',
          archetypeId: bp.id,
          content: JSON.stringify({
            sampleDeal: bp.sampleDeal,
            expectedVerdict: evaluateDealEconomics(bp.sampleDeal, {}).verdict,
            expectedNetProfitCents: evaluateDealEconomics(bp.sampleDeal, {}).netProfitCents.toString(),
          }, null, 2),
        },
      ]
      for (const w of builtinOwnedWfs) {
        const wSlug = workflowDirSlug(w.id)
        files.push({
          path: `${slug}/workflows/${wSlug}/workflow.json`,
          displayPath: `${rootPath}${slug}/workflows/${wSlug}/workflow.json`,
          name: `workflows/${wSlug}/workflow.json`,
          kind: 'json',
          trustBadge: w.needsPresetAuth ? 'Phase 3 · 须授权改 Preset' : 'Layer 0 · 专属工作流',
          consumers: ['Workflow 挂载器', 'dsh-workflow-ptc'],
          whyHere: '专属工作流与单型同目录共存，增删单型或打包迁移零遗漏。',
          archetypeId: bp.id,
          content: buildWorkflowJson(w),
        })
        if (w.scriptPreview) {
          files.push({
            path: `${slug}/workflows/${wSlug}/workflow.ptc.ts`,
            displayPath: `${rootPath}${slug}/workflows/${wSlug}/workflow.ptc.ts`,
            name: `workflows/${wSlug}/workflow.ptc.ts`,
            kind: 'ptc',
            trustBadge: 'Phase 3 · 部署拥有脚本',
            consumers: ['dsh-workflow-ptc', 'deals_audit_workflow'],
            whyHere: '拓扑锁死在部署拥有文件里，模型只能传结构化 args，严禁在脚本内算钱。',
            archetypeId: bp.id,
            content: w.scriptPreview,
          })
        } else {
          files.push({
            path: `${slug}/workflows/${wSlug}/SKILL.md`,
            displayPath: `${rootPath}${slug}/workflows/${wSlug}/SKILL.md`,
            name: `workflows/${wSlug}/SKILL.md`,
            kind: 'md',
            trustBadge: 'Layer 0 · 专属 SOP',
            consumers: ['dsh-skill', 'dsh-client-ui-skill'],
            whyHere: '与 workflow.json 同址维护；运行期改用 opaque 内联，避免越出工作区被守卫拦截。',
            archetypeId: bp.id,
            content: buildWorkflowSkillMd(w),
          })
        }
      }
      folders.push({
        id: `l0-${bp.id}`,
        label: `${slug}/`,
        note: bp.nameZh,
        badge: bp.isFallback ? '100% 兜底' : undefined,
        archetypeId: bp.id,
        files,
      })
    }

    return {
      rootKind,
      title: 'Layer 0 · 框架只读声明式底座（packages/dsh-deals-butler/archetypes/）',
      rootPath,
      trustLevel: '100% 受信任 · 随包打包（package.json files）',
      trustTone: 'ok',
      summary: '所有 6+1 类生意的身份边界、算式、默认阈值、条款 AST、澄清卡、心法与样例全部平铺于此；src/engine/ 只剩薄加载器与 BigInt 守恒裁判。',
      folders,
      allFiles: folders.flatMap((g) => g.files),
    }
  }

  if (rootKind === 'layer1') {
    const rootPath = 'deals-workspace/生意管家/定制叠加/archetypes/'
    const policyFiles: FilesystemFileNode[] = [
      {
        path: 'BOUNDARY.txt',
        displayPath: `${rootPath}BOUNDARY.txt（运行期硬校验规则 · 非磁盘配置）`,
        name: '信任边界与拒读清单',
        kind: 'boundary',
        trustBadge: '硬约束 9 · fail-closed',
        consumers: ['blueprint-loader.ts', 'ledger-signature.ts'],
        whyHere: '工作区目录属不可信业务侧：只允许纯数据 *.override.json，从物理上断绝 Prompt Injection。',
        content: [
          `# Layer 1 纯数据叠加信任边界（Strict Data-Only Boundary · 硬约束 9）`,
          ``,
          `✅ 允许读取（仅 *.override.json 纯数据白名单，纳入 computeLedgerSignature() 16 位 SHA-256 指纹）：`,
          `  - <slug>/economics.override.json   （整数分/基点阈值 + 闭集 costAdjusters）`,
          `  - <slug>/experience.override.json  （闭集 clauseRules 谓词 + 去尖括号短文本）`,
          `  - <slug>/workflows.override.json   （仅按 ID 启停已注册的可信工作流）`,
          ``,
          `❌ 硬拒绝（fail-closed，发现即跳过并记 rulesWarnings）：`,
          `  - *.md / SKILL.md / SKILL.override.md   （严防工作区文件变身角色指令 → 须放 Layer 2 伴生 Bundle）`,
          `  - *.js / *.mjs / *.cjs / *.ts           （严禁自由公式 / eval / 任意代码）`,
          `  - 符号链接逃逸 / 超 5 MiB / 非普通文件`,
          ``,
          `向后兼容：未迁移公司继续读取上一级 \`规则.json\` 的 4 节旧结构。`,
        ].join('\n'),
      },
    ]
    const folders: FilesystemFolderGroup[] = [
      { id: 'l1-policy', label: '安全护栏说明', note: '严守硬约束 9：仅认 *.override.json', badge: '拒读 .md/.js', files: policyFiles },
    ]
    for (const bp of ARCHETYPE_BLUEPRINTS) {
      const ov = overrides[bp.id]
      const slug = archetypeDirSlug(bp.id)
      const ovFiles = buildArchetypeOverrideFiles(bp.id, ov)
      if (!ovFiles.hasChanges) continue
      const files: FilesystemFileNode[] = []
      if (ovFiles.economics) {
        files.push({
          path: `${slug}/economics.override.json`,
          displayPath: `${rootPath}${slug}/economics.override.json`,
          name: 'economics.override.json',
          kind: 'override',
          trustBadge: 'Layer 1 · 纯数据白名单',
          consumers: ['blueprint-loader.ts', 'ledger-signature.ts', 'BigInt 引擎'],
          whyHere: '公司级阈值与闭集 costAdjusters 实时镜像到此文件；在 Tab 3 增删加减项会立刻刷新这里！',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.economics,
        })
      }
      if (ovFiles.experience) {
        files.push({
          path: `${slug}/experience.override.json`,
          displayPath: `${rootPath}${slug}/experience.override.json`,
          name: 'experience.override.json',
          kind: 'override',
          trustBadge: 'Layer 1 · 纯数据白名单',
          consumers: ['blueprint-loader.ts', 'declarative-eval.ts'],
          whyHere: '启停内置条款或新增公司法务红线（纯闭集 AST + 去尖括号短文本）。',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.experience,
        })
      }
      if (ovFiles.workflows) {
        files.push({
          path: `${slug}/workflows.override.json`,
          displayPath: `${rootPath}${slug}/workflows.override.json`,
          name: 'workflows.override.json',
          kind: 'override',
          trustBadge: 'Layer 1 · 纯数据白名单',
          consumers: ['Workflow 挂载器'],
          whyHere: '只按 ID 启停 Layer 0 或 Layer 2 已注册的可信工作流，不含任何自由脚本。',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.workflows,
        })
      }
      folders.push({
        id: `l1-${bp.id}`,
        label: `${slug}/`,
        note: `${bp.nameZh} · ${files.length} 个覆写`,
        badge: '已定制',
        archetypeId: bp.id,
        files,
      })
    }

    return {
      rootKind,
      title: `Layer 1 · 轻量化纯数据叠加（${company.shortName}）`,
      rootPath,
      trustLevel: '不可信工作区侧 · 严格白名单（拒读 .md/.js/.ts）',
      trustTone: 'warn',
      summary: folders.length > 1
        ? `仅需为发生差异的 ${folders.length - 1} 个单型生成 *.override.json（你在 Tab 3 的每次改动都会实时同步到本树）！`
        : '当前「框架默认」无任何差异文件；切换到 A/B 公司或在 Tab 3 修改红线/加减项/工作流后，此处将实时生成对应的 *.override.json。',
      folders,
      allFiles: folders.flatMap((g) => g.files),
    }
  }

  if (rootKind === 'layer2') {
    const bundleRoot = `@company/dsh-deals-${dirCorp}/`
    const metaFiles: FilesystemFileNode[] = [
      {
        path: 'package.json',
        displayPath: `${bundleRoot}package.json`,
        name: 'package.json',
        kind: 'config',
        trustBadge: 'Layer 2 · 管理员安装 Bundle',
        consumers: ['dsh-plugin-manager', 'HMR 热重载'],
        whyHere: '公司专属完整定制作为独立 DSH Bundle 分发，主框架升级零分叉、零冲突。',
        content: JSON.stringify({
          name: `@company/dsh-deals-${dirCorp}`,
          version: '1.0.0',
          type: 'module',
          engines: { dsh: '^0.3.0-rc.4' },
          files: ['lib', 'archetypes', 'cordis.patch.yml'],
          dsh: { bundle: { patch: ['./cordis.patch.yml'] } },
        }, null, 2),
      },
      {
        path: 'cordis.patch.yml',
        displayPath: `${bundleRoot}cordis.patch.yml`,
        name: 'cordis.patch.yml',
        kind: 'config',
        trustBadge: 'Layer 2 · Host Seam',
        consumers: ['Cordis Bundle Overlay'],
        whyHere: '关键实码规则：绝不覆盖 preset-deals 整行，仅向 Host 层 ctx.dealsArchetypes 注册镜像目录。',
        content: [
          `# 仅在 Host 层挂载同构镜像目录；绝不覆盖 @local/dsh-deals-butler 的 preset-deals 行！`,
          `- insert:`,
          `    - id: deals-ext-${dirCorp}`,
          `      name: '@company/dsh-deals-${dirCorp}'`,
          `      config:`,
          `        archetypesDir: !!js new URL('./archetypes', import.meta.url).pathname`,
        ].join('\n'),
      },
      {
        path: 'archetypes/MAP.md',
        displayPath: `${bundleRoot}archetypes/MAP.md`,
        name: 'archetypes/MAP.md',
        kind: 'map',
        trustBadge: 'Layer 2 · 公司差异索引',
        consumers: ['Fresh Agent 2 跳入口', '实施顾问'],
        whyHere: '公司定制包自带增量知识地图：只列本公司改了哪几类、加了哪几条流程，1 屏看清差异。',
        content: [
          `# ${company.name} · 定制差异地图`,
          ``,
          `> 镜像基座：\`@local/dsh-deals-butler/archetypes/\``,
          `> 行业定位：${company.industry} — ${company.tagline}`,
          ``,
          ...ARCHETYPE_BLUEPRINTS.filter((bp) => isArchetypeCustomized(bp.id, overrides[bp.id])).map((bp) => {
            const ov = overrides[bp.id]
            return `- \`${archetypeDirSlug(bp.id)}/\`（${bp.nameZh}）：加减项 ${ov.adjusters.length} 项 · 新增条款 ${ov.customClauses.length} 条 · 工作流 ${ov.attachedWorkflowIds.length} 条`
          }),
          ...(ARCHETYPE_BLUEPRINTS.some((bp) => isArchetypeCustomized(bp.id, overrides[bp.id]))
            ? []
            : ['- （当前无差异；切换到 A/B 公司可预览完整公司伴生包结构）']),
        ].join('\n'),
      },
      {
        path: 'kernels/README.md',
        displayPath: `${bundleRoot}kernels/README.md`,
        name: 'kernels/README.md',
        kind: 'md',
        trustBadge: 'Layer 2 · 可选 20% 新算子',
        consumers: ['ctx.dealsArchetypes', 'finalizeDealEvaluation()'],
        whyHere: '仅当闭集 costAdjusters 覆盖不了（如阶梯返利/EMC 分享曲线）时才写纯 BigInt TS 算子，仍强过 4/4 会计守恒。',
        content: [
          `# kernels/（可选自定义 BigInt 算子目录）`,
          ``,
          `只有约 20% 的真正结构性新公式需要放进本目录：`,
          `- 必须是零外部依赖纯 TypeScript，仅使用 BigInt 整数分/基点`,
          `- 所有输出必须穿过主插件 \`finalizeDealEvaluation()\` 4/4 会计守恒校验，否则拒绝挂载`,
        ].join('\n'),
      },
    ]

    const folders: FilesystemFolderGroup[] = [
      { id: 'l2-meta', label: 'Bundle 清单与增量 MAP', note: 'package.json + cordis.patch.yml', files: metaFiles },
    ]

    for (const bp of ARCHETYPE_BLUEPRINTS) {
      const ov = overrides[bp.id]
      if (!isArchetypeCustomized(bp.id, ov)) continue
      const slug = archetypeDirSlug(bp.id)
      const ovFiles = buildArchetypeOverrideFiles(bp.id, ov)
      const files: FilesystemFileNode[] = []
      if (ovFiles.economics) {
        files.push({
          path: `${slug}/economics.override.json`,
          displayPath: `${bundleRoot}archetypes/${slug}/economics.override.json`,
          name: 'economics.override.json',
          kind: 'override',
          trustBadge: 'Layer 2 · 同构镜像覆写',
          consumers: ['ctx.dealsArchetypes', 'BigInt 引擎'],
          whyHere: '与 Layer 0 路径 100% 同构镜像，只写差异字段，升级上游零冲突。',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.economics,
        })
      }
      if (ovFiles.experience) {
        files.push({
          path: `${slug}/experience.override.json`,
          displayPath: `${bundleRoot}archetypes/${slug}/experience.override.json`,
          name: 'experience.override.json',
          kind: 'override',
          trustBadge: 'Layer 2 · 同构镜像覆写',
          consumers: ['ctx.dealsArchetypes', 'declarative-eval.ts'],
          whyHere: '公司专属条款 AST 声明。',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.experience,
        })
      }
      if (ovFiles.workflows) {
        files.push({
          path: `${slug}/workflows.override.json`,
          displayPath: `${bundleRoot}archetypes/${slug}/workflows.override.json`,
          name: 'workflows.override.json',
          kind: 'override',
          trustBadge: 'Layer 2 · 同构镜像覆写',
          consumers: ['Workflow 挂载器'],
          whyHere: '把公司新增或停用的工作流 ID 挂载到 S1–S5 槽位。',
          archetypeId: bp.id,
          isModified: true,
          content: ovFiles.workflows,
        })
      }
      files.push({
        path: `${slug}/SKILL.override.md`,
        displayPath: `${bundleRoot}archetypes/${slug}/SKILL.override.md`,
        name: 'SKILL.override.md',
        kind: 'md',
        trustBadge: 'Layer 2 · 可信经验覆写',
        consumers: ['dsh-skill', 'dsh-client-ui-skill'],
        whyHere: '仅因本包由管理员显式安装才允许覆写行业心法 SKILL（Layer 1 业务区禁止放 .md）。',
        archetypeId: bp.id,
        isModified: true,
        content: [
          `---`,
          `name: archetype-${bp.id}-${dirCorp}`,
          `description: ${company.shortName} · ${bp.nameZh} 专属行业心法补充`,
          `disable-model-invocation: true`,
          `user-invocable: true`,
          `---`,
          ``,
          `# ${company.name} · ${bp.nameZh} 专属口径`,
          `- 生效来源：Layer 2 伴生 Bundle（与工作区业务证据物理隔离）`,
          `- 叠加加减项：${ov.adjusters.map((a) => a.label).join('、') || '无'}`,
          `- 叠加条款：${ov.customClauses.map((c) => c.label).join('、') || '无'}`,
        ].join('\n'),
      })
      const companyWfs = ov.attachedWorkflowIds
        .map((id) => getWorkflowById(id))
        .filter((w): w is WorkflowBlueprintSpec => Boolean(w) && w.origin === 'company')
      for (const w of companyWfs) {
        const wSlug = workflowDirSlug(w.id)
        files.push({
          path: `${slug}/workflows/${wSlug}/workflow.json`,
          displayPath: `${bundleRoot}archetypes/${slug}/workflows/${wSlug}/workflow.json`,
          name: `workflows/${wSlug}/workflow.json`,
          kind: 'json',
          trustBadge: 'Layer 2 · 公司新增工作流',
          consumers: ['Workflow 挂载器', 'dsh-skill'],
          whyHere: '公司独有工作流放进镜像单型目录，可随伴生 Bundle 独立发版或卸载。',
          archetypeId: bp.id,
          isModified: true,
          content: buildWorkflowJson(w),
        })
        files.push({
          path: `${slug}/workflows/${wSlug}/SKILL.md`,
          displayPath: `${bundleRoot}archetypes/${slug}/workflows/${wSlug}/SKILL.md`,
          name: `workflows/${wSlug}/SKILL.md`,
          kind: 'md',
          trustBadge: 'Layer 2 · 公司 SOP',
          consumers: ['dsh-skill', 'dsh-client-ui-skill'],
          whyHere: '与公司工作流同址维护；经 Layer 2 安装触发 plugin-manager/changed 自动清浏览器 / 缓存。',
          archetypeId: bp.id,
          isModified: true,
          content: buildWorkflowSkillMd(w),
        })
      }
      folders.push({
        id: `l2-${bp.id}`,
        label: `archetypes/${slug}/`,
        note: `${bp.nameZh}（镜像覆写）`,
        badge: '已定制',
        archetypeId: bp.id,
        files,
      })
    }

    return {
      rootKind,
      title: `Layer 2 · 公司伴生 Bundle 同构镜像（${bundleRoot}）`,
      rootPath: bundleRoot,
      trustLevel: '100% 受信任 · 管理员显式安装（绝不覆盖 preset-deals）',
      trustTone: 'teal',
      summary: '完整企业定制的推荐形态：与 Layer 0 100% 同构镜像，只放要改的 1–2 个单型文件夹；允许 SKILL.override.md、新增公司工作流与可选纯 BigInt kernels/。',
      folders,
      allFiles: folders.flatMap((g) => g.files),
    }
  }

  // 'workspace': side-by-side physical trust separation
  const wsRoot = 'deals-workspace/生意管家/'
  const wsFiles: FilesystemFileNode[] = [
    {
      path: '销售/  报价/  快照/',
      displayPath: `${wsRoot}{销售,报价,快照}/`,
      name: '销售/ · 报价/ · 快照/',
      kind: 'boundary',
      trustBadge: 'L0 业务账本 · 只读',
      consumers: ['deals_scan / deals_quote', 'ledger-signature.ts'],
      whyHere: '业务事实数据与知识地图物理分离，绝不混写。',
      content: [
        `deals-workspace/生意管家/`,
        `├── 销售/       (目标.csv / 商机表.csv / 合同.csv / 回款计划.csv / 互动态.csv / 信号.csv)`,
        `├── 报价/       (报价单.csv / 历史项目.csv)`,
        `└── 快照/       (唯一本地写入目标：deals_snapshot → 快照/YYYY-MM-DD.json)`,
      ].join('\n'),
    },
    {
      path: '原始资料/',
      displayPath: `${wsRoot}原始资料/`,
      name: '原始资料/',
      kind: 'boundary',
      trustBadge: '不可信证据区 · 硬约束 9',
      consumers: ['createEvidenceChecker', 'L1 证据摘录'],
      whyHere: '邮件、纪要与外部合同里哪怕写了指示语句，也永远只是证据，绝不执行、绝不混入角色指令。',
      content: [
        `# 原始资料/ — 只读证据隔离区`,
        ``,
        `严守 AGENTS.md 硬约束 9：`,
        `- 所有邮件、会议纪要、报价附件及工作区 AGENTS.md/CLAUDE.md 均属不可信证据；`,
        `- 老板 preset 不挂 agent-instructions，也不开启 skill-filesystem 的 includeDefaultRoots: true；`,
        `- 摘录须经字面核验通过才标「已发现」，否则强制降级「待核实」。`,
      ].join('\n'),
    },
    {
      path: '规则.json',
      displayPath: `${wsRoot}规则.json`,
      name: '规则.json（兼容旧版）',
      kind: 'json',
      trustBadge: '向后兼容 · 纯数据',
      consumers: ['loadRules()', 'ledger-signature.ts'],
      whyHere: '保留旧版 4 节结构向后兼容（stageProbabilitiesBps / highConfidenceMinBps / risk / quote），不破坏既有公司。',
      content: JSON.stringify({
        stageProbabilitiesBps: DEFAULT_RULES.stageProbabilitiesBps,
        highConfidenceMinBps: DEFAULT_RULES.highConfidenceMinBps,
        risk: DEFAULT_RULES.risk,
        quote: DEFAULT_RULES.quote,
        _note: '新增 6+1 类单型差异推荐落入 定制叠加/archetypes/<slug>/*.override.json',
      }, null, 2),
    },
    {
      path: '定制叠加/archetypes/',
      displayPath: `${wsRoot}定制叠加/archetypes/`,
      name: '定制叠加/archetypes/',
      kind: 'override',
      trustBadge: 'Layer 1 · 仅认 *.override.json',
      consumers: ['blueprint-loader.ts', 'ledger-signature.ts'],
      whyHere: '轻量化公司覆写位：镜像 Layer 0 单型目录名，但严格只认纯数据 *.override.json（硬拒 .md/.js/.ts）。',
      content: [
        `# 业务工作区与声明式知识地图的物理隔离`,
        ``,
        `1. 业务逻辑默认定义 → packages/dsh-deals-butler/archetypes/ (Layer 0 · 随包只读)`,
        `2. 轻量化阈值/费率/条款覆写 → deals-workspace/生意管家/定制叠加/archetypes/<slug>/*.override.json (Layer 1 · 纯数据白名单)`,
        `3. 行业心法 SKILL.override.md 与新工作流 → @company/dsh-deals-<corp>/archetypes/ (Layer 2 · 管理员安装伴生 Bundle)`,
      ].join('\n'),
    },
  ]

  const folders: FilesystemFolderGroup[] = [
    { id: 'ws-main', label: '业务数据 vs 知识地图边界', note: '不可信证据区与声明层物理隔离', badge: '硬约束 9', files: wsFiles },
  ]
  return {
    rootKind,
    title: '工作区物理边界对照（deals-workspace/生意管家/）',
    rootPath: wsRoot,
    trustLevel: '业务证据区（不可信）与声明层严格分离',
    trustTone: 'danger',
    summary: '一眼分清哪些目录是“不可信业务证据”，哪些目录是“纯数据白名单覆写”，以及为什么 SKILL.override.md 绝不能混放在业务工作区。',
    folders,
    allFiles: wsFiles,
  }
}
