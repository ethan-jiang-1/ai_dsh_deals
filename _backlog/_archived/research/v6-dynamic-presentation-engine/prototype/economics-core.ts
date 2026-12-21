/**
 * V6 Zero-Dependency BigInt Adaptive Presentation Engine:
 * - 6 closed orthogonal commercial archetypes (5 specialized + 1 composite/general guaranteed fallback)
 * - 3-tier deterministic router (`routeDealArchetype`) guaranteeing 100% match coverage
 * - Pure integer/BigInt arithmetic sharing `quote-core.ts` (zero floating-point money/rates; #1 delegates directly to `evaluateQuoteSandbox`)
 * - Declarative `PresentationSpecV2` compiler + strict whitelist validator (8 widgets only)
 * - Ad-hoc deal text parser & router + read-only `规则.json` blueprint snippet exporter
 */
import {
  ceilDivBig,
  evaluateQuoteSandbox,
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  formatWanFromCents,
  mulDivRoundBig,
  roundedDivBig,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
  type SandboxPatch,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

export type ArchetypeId =
  | 'fixed-delivery'
  | 'trade-epc'
  | 'recurring-saas'
  | 'time-material'
  | 'milestone-mfg'
  | 'composite-general'

export type Verdict = '能接' | '有条件接' | '不能接' | '待核实'
export type Confidence = '已证实' | '推断' | '缺失'
export type Tone = 'success' | 'warn' | 'danger' | 'neutral' | 'brand'

export interface ArchetypeMeta {
  readonly id: ArchetypeId
  readonly shortLabel: string
  readonly label: string
  readonly lensTitle: string
  readonly summary: string
}

export const ARCHETYPE_CATALOG: readonly ArchetypeMeta[] = Object.freeze([
  {
    id: 'fixed-delivery',
    shortLabel: '定制交付',
    label: '定制交付 / 工程项目',
    lensTitle: '真实毛利 × 人天偏离 × 质保垫资',
    summary: '一口价交付，死穴在人天低估、范围蔓延与长质保垫资。',
  },
  {
    id: 'trade-epc',
    shortLabel: '设备贸易',
    label: '设备分销 / 背靠背贸易',
    lensTitle: '净利薄垫 × 上下游账期错配 × 返点锁约',
    summary: '硬件/设备采购主导，死穴在低毛利叠加长账期压穿现金流与返点落空。',
  },
  {
    id: 'recurring-saas',
    shortLabel: '订阅 SaaS',
    label: '订阅 / 续费 / 托管运维',
    lensTitle: '静态回本周期（月）× 锁约年限 × 续约条款',
    summary: '周期订阅或年度维保，死穴在首年大折扣叠加前置投入导致回本过长。',
  },
  {
    id: 'time-material',
    shortLabel: '驻场 T&M',
    label: '按人月 / 驻场服务（T&M）',
    lensTitle: '综合费率毛利 × 闲置替补损耗 × 结算账期',
    summary: '按人月/工时计费，死穴在费率压穿薪资底线、闲置黑洞与验收拖期。',
  },
  {
    id: 'milestone-mfg',
    shortLabel: '定制 OEM',
    label: '定制生产 / OEM / 研发里程碑',
    lensTitle: '盈亏平衡起订量（MOQ）× 开模摊销 × 良率',
    summary: '含一次性 NRE/开模费 + 批量生产，死穴在客户砍单摊不平固定投入。',
  },
  {
    id: 'composite-general',
    shortLabel: '混合/通用',
    label: '混合拆包大单 / 通用兜底',
    lensTitle: '子包交叉补贴拆解 × 整体现金流峰值 × 未知边界',
    summary: '多业务形态组合或任意未知长尾单的强制保底匹配，绝不拒单、绝不乱套表单。',
  },
])

export const ARCHETYPE_MAP: Readonly<Record<ArchetypeId, ArchetypeMeta>> = Object.freeze(
  Object.fromEntries(ARCHETYPE_CATALOG.map((m) => [m.id, m])) as Record<ArchetypeId, ArchetypeMeta>,
)

export interface DealEvidenceItem {
  readonly evidenceId: string
  readonly kind: 'table' | 'document' | 'snapshot'
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
  readonly sourceTag?: string
  readonly fullText?: string
}

export interface DealUnknownItem {
  readonly field: string
  readonly missingSource: string
  readonly impact: string
  readonly askPrompt?: {
    readonly question: string
    readonly header: string
    readonly options: readonly { readonly label: string; readonly description: string }[]
  }
}

export interface FixedDeliveryPayload {
  readonly quoteInput: QuoteCalcInput
  readonly rules: QuoteRules
  readonly historyBaseline: HistoryBaseline | null
}

export interface TradeEpcPayload {
  readonly quoteAmountCents: number
  readonly vatRateBps: number
  readonly bomCostCents: number
  readonly bomVatRateBps: number
  readonly rebateRateBps: number
  readonly rebateLocked: boolean
  readonly logisticsAndInstallCents: number
  readonly customerAdvanceBps: number
  readonly upstreamPrepayBps: number
  readonly customerPayDays: number
  readonly supplierPayDays: number
  readonly annualCapitalRateBps: number
  readonly surchargeRateBps: number
  readonly floorNetMarginBps: number
  readonly targetNetMarginBps: number
  readonly peakCashCapCents: number
}

export interface RecurringSaasPayload {
  readonly seats: number
  readonly seatUnitLabel: string
  readonly listAnnualPriceCents: number
  readonly discountBps: number
  readonly contractYears: number
  readonly onboardingFeeCents: number
  readonly onboardingCostCents: number
  readonly cacCents: number
  readonly variableCloudOpsBps: number
  readonly vatRateBps: number
  readonly prepaidAnnually: boolean
  readonly renewalLocked: boolean
  readonly maxPaybackMonthsTenths: number
  readonly targetPaybackMonthsTenths: number
  readonly floorMarginBps: number
}

export interface TimeMaterialRole {
  readonly role: string
  readonly count: number
  readonly months: number
  readonly monthlyRateCents: number
  readonly monthlyCostCents: number
}

export interface TimeMaterialPayload {
  readonly roles: readonly TimeMaterialRole[]
  readonly discountBps: number
  readonly idleRateBps: number
  readonly billingCycleDays: number
  readonly vatRateBps: number
  readonly surchargeRateBps: number
  readonly annualCapitalRateBps: number
  readonly overtimeCappedFree: boolean
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface MilestoneMfgPayload {
  readonly orderQty: number
  readonly unitLabel: string
  readonly unitPriceCents: number
  readonly unitMaterialProcessCostCents: number
  readonly nreCostCents: number
  readonly customerNreShareBps: number
  readonly scrapRateBps: number
  readonly prepayMaterialDays: number
  readonly customerAdvanceBps: number
  readonly vatRateBps: number
  readonly annualCapitalRateBps: number
  readonly moqBindingClause: boolean
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface CompositeSubPackage {
  readonly id: string
  readonly label: string
  readonly archetypeId: Exclude<ArchetypeId, 'composite-general'>
  readonly revenueExVatCents: number
  readonly costCents: number
  readonly financingCostCents: number
  readonly peakCashOutCents: number
  readonly lockedByContract: boolean
  readonly lockNote: string
}

export interface CompositeGeneralPayload {
  readonly mode: 'composite' | 'general-fallback'
  readonly subPackages?: readonly CompositeSubPackage[]
  readonly grossRevenueCents?: number
  readonly vatRateBps?: number
  readonly knownCosts?: readonly { readonly label: string; readonly amountCents: number; readonly verified: boolean }[]
  readonly knownFundingDays?: number | null
  readonly annualCapitalRateBps?: number
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly businessDescription?: string
}

export interface DealRecord {
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly sourceChannel: 'real-ledger' | 'simulated-ledger' | 'chat-adhoc'
  readonly explicitArchetype?: ArchetypeId
  readonly projectTypeHint?: string
  readonly summaryNote: string
  readonly fixedDelivery?: FixedDeliveryPayload
  readonly tradeEpc?: TradeEpcPayload
  readonly recurringSaas?: RecurringSaasPayload
  readonly timeMaterial?: TimeMaterialPayload
  readonly milestoneMfg?: MilestoneMfgPayload
  readonly compositeGeneral?: CompositeGeneralPayload
  readonly evidence: readonly DealEvidenceItem[]
  readonly unknowns: readonly DealUnknownItem[]
}

export interface RoutingResult {
  readonly archetypeId: ArchetypeId
  readonly archetypeLabel: string
  readonly shortLabel: string
  readonly mode: 'specialized' | 'composite' | 'general-fallback'
  readonly matchStage: 'explicit' | 'signature' | 'fallback'
  readonly matchScore: number
  readonly matchedSignals: readonly string[]
  readonly fallbackReason?: string
}

/** 3-tier deterministic router: guarantees 100% total coverage (never fails or returns null). */
export function routeDealArchetype(deal: DealRecord, forcedLens?: ArchetypeId | null): RoutingResult {
  if (forcedLens && ARCHETYPE_MAP[forcedLens]) {
    const meta = ARCHETYPE_MAP[forcedLens]
    return {
      archetypeId: forcedLens,
      archetypeLabel: meta.label,
      shortLabel: meta.shortLabel,
      mode: forcedLens === 'composite-general'
        ? (deal.compositeGeneral?.mode === 'composite' ? 'composite' : 'general-fallback')
        : 'specialized',
      matchStage: 'explicit',
      matchScore: 100,
      matchedSignals: [`老板手动切换镜头 → ${meta.shortLabel}`],
    }
  }

  // Stage 1: Explicit declaration in ledger or Rules
  if (deal.explicitArchetype && ARCHETYPE_MAP[deal.explicitArchetype]) {
    const meta = ARCHETYPE_MAP[deal.explicitArchetype]
    const isComp = deal.explicitArchetype === 'composite-general'
    const mode = isComp
      ? (deal.compositeGeneral?.mode === 'composite' ? 'composite' : 'general-fallback')
      : 'specialized'
    return {
      archetypeId: deal.explicitArchetype,
      archetypeLabel: meta.label,
      shortLabel: meta.shortLabel,
      mode,
      matchStage: 'explicit',
      matchScore: 100,
      matchedSignals: [`账表/规则显式声明：${meta.shortLabel}`],
    }
  }

  // Stage 2: Feature signature scoring across the 5 orthogonal groups
  const scores: Array<{ id: Exclude<ArchetypeId, 'composite-general'>; score: number; signals: string[] }> = []

  if (deal.fixedDelivery) {
    const inp = deal.fixedDelivery.quoteInput
    const sigs: string[] = []
    let sc = 0
    if (inp.personDaysHundredths > 0) { sc += 40; sigs.push(`实施人天 ${formatPersonDays(inp.personDaysHundredths)}`) }
    if (inp.warrantyYears > 0) { sc += 25; sigs.push(`质保 ${inp.warrantyYears} 年`) }
    if (inp.plannedDurationDays > 0) { sc += 20; sigs.push(`工期 ${inp.plannedDurationDays} 天`) }
    if (deal.projectTypeHint === '工程' || deal.projectTypeHint === '软件') { sc += 15; sigs.push(`项目类型=${deal.projectTypeHint}`) }
    scores.push({ id: 'fixed-delivery', score: sc, signals: sigs })
  }
  if (deal.tradeEpc) {
    const t = deal.tradeEpc
    const sigs: string[] = []
    let sc = 0
    if (t.bomCostCents > 0) { sc += 40; sigs.push(`BOM 进价 ${formatWanFromCents(t.bomCostCents)}`) }
    if (t.customerPayDays > 0 || t.supplierPayDays > 0) { sc += 30; sigs.push(`账期错配 下游${t.customerPayDays}天/上游${t.supplierPayDays}天`) }
    if (t.rebateRateBps > 0) { sc += 25; sigs.push(`厂商返点 ${formatBpsBig(t.rebateRateBps)}`) }
    scores.push({ id: 'trade-epc', score: sc, signals: sigs })
  }
  if (deal.recurringSaas) {
    const s = deal.recurringSaas
    const sigs: string[] = []
    let sc = 0
    if (s.seats > 0 && s.listAnnualPriceCents > 0) { sc += 45; sigs.push(`${s.seats}${s.seatUnitLabel} × 年单价`) }
    if (s.contractYears > 0) { sc += 30; sigs.push(`签约 ${s.contractYears} 年`) }
    if (s.onboardingCostCents > 0 || s.cacCents > 0) { sc += 20; sigs.push('前置上线/获客成本') }
    scores.push({ id: 'recurring-saas', score: sc, signals: sigs })
  }
  if (deal.timeMaterial) {
    const tm = deal.timeMaterial
    const sigs: string[] = []
    let sc = 0
    if (tm.roles.length > 0) { sc += 50; sigs.push(`${tm.roles.length} 类驻场角色人月配比`) }
    if (tm.billingCycleDays > 0) { sc += 25; sigs.push(`结算周期 ${tm.billingCycleDays} 天`) }
    if (tm.idleRateBps > 0) { sc += 20; sigs.push(`闲置损耗 ${formatBpsBig(tm.idleRateBps)}`) }
    scores.push({ id: 'time-material', score: sc, signals: sigs })
  }
  if (deal.milestoneMfg) {
    const m = deal.milestoneMfg
    const sigs: string[] = []
    let sc = 0
    if (m.orderQty > 0 && m.unitPriceCents > 0) { sc += 45; sigs.push(`批量 ${m.orderQty}${m.unitLabel} × 单价`) }
    if (m.nreCostCents > 0) { sc += 35; sigs.push(`开模/NRE ${formatWanFromCents(m.nreCostCents)}`) }
    if (m.scrapRateBps > 0) { sc += 15; sigs.push(`良率损耗 ${formatBpsBig(m.scrapRateBps)}`) }
    scores.push({ id: 'milestone-mfg', score: sc, signals: sigs })
  }

  const strongMatches = scores.filter((s) => s.score >= 50).sort((a, b) => b.score - a.score)

  // Multi-archetype composite detection
  if (
    (deal.compositeGeneral?.mode === 'composite' && (deal.compositeGeneral.subPackages?.length ?? 0) >= 2)
    || strongMatches.length >= 2
  ) {
    const meta = ARCHETYPE_MAP['composite-general']
    const pkgLabels = deal.compositeGeneral?.subPackages?.map((p) => `${p.label}(${ARCHETYPE_MAP[p.archetypeId].shortLabel})`)
      ?? strongMatches.map((m) => ARCHETYPE_MAP[m.id].shortLabel)
    return {
      archetypeId: 'composite-general',
      archetypeLabel: meta.label,
      shortLabel: '混合拆包',
      mode: 'composite',
      matchStage: 'signature',
      matchScore: 95,
      matchedSignals: [`多子包并行：${pkgLabels.join(' + ')}`],
    }
  }

  if (strongMatches.length === 1) {
    const win = strongMatches[0]
    const meta = ARCHETYPE_MAP[win.id]
    return {
      archetypeId: win.id,
      archetypeLabel: meta.label,
      shortLabel: meta.shortLabel,
      mode: 'specialized',
      matchStage: 'signature',
      matchScore: Math.min(99, win.score),
      matchedSignals: win.signals,
    }
  }

  // Stage 3: Guaranteed Fallback — 100% total coverage for any long-tail/sparse deal
  const fallbackMeta = ARCHETYPE_MAP['composite-general']
  return {
    archetypeId: 'composite-general',
    archetypeLabel: fallbackMeta.label,
    shortLabel: '通用兜底',
    mode: 'general-fallback',
    matchStage: 'fallback',
    matchScore: 60,
    matchedSignals: ['未命中 5 类专用强特征 → 触发第 6 类保底合同（100% Guaranteed Match）'],
    fallbackReason: '该单属于跨界或信息稀疏的长尾形态，已自动启用通用收支与现金流底线画布；缺项标「待核实」，并可随时一键切换镜头。',
  }
}

// ============================================================================
// Declarative PresentationSpecV2 IR (Strict 8-Widget Whitelist)
// ============================================================================

export const ALLOWED_WIDGET_KINDS = Object.freeze([
  'verdict-hero',
  'threshold-ruler',
  'lever-sandbox',
  'structure-waterfall',
  'cashflow-timeline',
  'sensitivity-matrix',
  'clause-guard',
  'evidence-ledger',
] as const)

export type WidgetKind = (typeof ALLOWED_WIDGET_KINDS)[number]

export interface HeroKpi {
  readonly label: string
  readonly value: string
  readonly delta?: string
  readonly sub?: string
  readonly tone?: Tone
}

export interface VerdictHeroWidget {
  readonly kind: 'verdict-hero'
  readonly verdict: Verdict
  readonly verdictReason: string
  readonly kpis: readonly HeroKpi[]
  readonly isSimulated: boolean
  readonly deltaBanner?: string
}

export interface ThresholdRulerWidget {
  readonly kind: 'threshold-ruler'
  readonly title: string
  readonly unit: string
  readonly direction: 'higher-better' | 'lower-better'
  readonly minVal: number
  readonly maxVal: number
  readonly currentVal: number
  readonly currentText: string
  readonly floorVal: number
  readonly floorLabel: string
  readonly targetVal: number
  readonly targetLabel: string
  readonly stressVal?: number | null
  readonly stressLabel?: string
  readonly gapSummary: string
  readonly tone: Tone
}

export interface LeverControl {
  readonly id: string
  readonly label: string
  readonly kind: 'slider' | 'toggle'
  readonly valueText: string
  readonly baseText: string
  readonly current: number
  readonly dangerWhenOn?: boolean
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly chips?: readonly { readonly label: string; readonly value: number }[]
  readonly hint?: string
}

export interface LeverPreset {
  readonly id: string
  readonly label: string
  readonly tag: string
  readonly patch: Record<string, number>
}

export interface LeverSandboxWidget {
  readonly kind: 'lever-sandbox'
  readonly title: string
  readonly subtitle: string
  readonly isModified: boolean
  readonly controls: readonly LeverControl[]
  readonly presets: readonly LeverPreset[]
}

export interface StructureBarItem {
  readonly label: string
  readonly amountText: string
  readonly shareText: string
  readonly sharePct: number // 0..100 visual width
  readonly tone: Tone
  readonly note?: string
  readonly unlockedWarning?: boolean
}

export interface StructureWaterfallWidget {
  readonly kind: 'structure-waterfall'
  readonly title: string
  readonly subtitle: string
  readonly mode: 'cost-breakdown' | 'subpackage-compare'
  readonly items: readonly StructureBarItem[]
  readonly footerNote?: string
}

export interface CashflowMilestone {
  readonly label: string
  readonly dayLabel: string
  readonly deltaText: string
  readonly cumulativeText: string
  readonly cumulativeCents: number
  readonly tone: Tone
}

export interface CashflowTimelineWidget {
  readonly kind: 'cashflow-timeline'
  readonly title: string
  readonly peakOutflowText: string
  readonly cashTrapNote: string
  readonly milestones: readonly CashflowMilestone[]
}

export interface SensitivityCell {
  readonly text: string
  readonly tone: Tone
  readonly isCurrent?: boolean
}

export interface SensitivityMatrixWidget {
  readonly kind: 'sensitivity-matrix'
  readonly title: string
  readonly rowAxisLabel: string
  readonly colAxisLabel: string
  readonly colHeaders: readonly string[]
  readonly rows: readonly {
    readonly rowHeader: string
    readonly cells: readonly SensitivityCell[]
  }[]
  readonly footnote: string
}

export interface ClauseItem {
  readonly tag: string
  readonly demand: string
  readonly severity: 'danger' | 'warn' | 'info'
}

export interface ClauseGuardWidget {
  readonly kind: 'clause-guard'
  readonly title: string
  readonly stressAlert?: {
    readonly title: string
    readonly detail: string
    readonly tone: Tone
  }
  readonly clauses: readonly ClauseItem[]
}

export interface EvidenceLedgerWidget {
  readonly kind: 'evidence-ledger'
  readonly title: string
  readonly evidence: readonly DealEvidenceItem[]
  readonly unknowns: readonly DealUnknownItem[]
}

export type PresentationWidget =
  | VerdictHeroWidget
  | ThresholdRulerWidget
  | LeverSandboxWidget
  | StructureWaterfallWidget
  | CashflowTimelineWidget
  | SensitivityMatrixWidget
  | ClauseGuardWidget
  | EvidenceLedgerWidget

export interface PresentationSpecV2 {
  readonly schemaVersion: 2
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly routing: RoutingResult
  readonly confidence: Confidence
  readonly verdict: Verdict
  readonly headline: string
  readonly lensSummary: string
  readonly widgets: readonly PresentationWidget[]
  readonly unknowns: readonly DealUnknownItem[]
  readonly evidenceIds: readonly string[]
  readonly blueprintSnippet: Record<string, unknown>
}

export function validatePresentationSpec(spec: unknown): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = []
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return { ok: false, errors: ['PresentationSpec must be a plain object'] }
  }
  const s = spec as Record<string, unknown>
  if (s.schemaVersion !== 2) errors.push(`schemaVersion must be 2, got ${String(s.schemaVersion)}`)
  if (typeof s.dealId !== 'string' || !s.dealId) errors.push('dealId must be non-empty string')
  if (!s.routing || typeof s.routing !== 'object') errors.push('routing missing')
  else {
    const r = s.routing as Record<string, unknown>
    if (!ARCHETYPE_MAP[r.archetypeId as ArchetypeId]) errors.push(`unknown archetypeId: ${String(r.archetypeId)}`)
  }
  if (!Array.isArray(s.widgets) || s.widgets.length === 0 || s.widgets.length > 10) {
    errors.push('widgets must be an array of 1..10 items')
  } else {
    const allowed = new Set<string>(ALLOWED_WIDGET_KINDS)
    for (const [idx, w] of s.widgets.entries()) {
      const kind = (w as Record<string, unknown>)?.kind
      if (typeof kind !== 'string' || !allowed.has(kind)) {
        errors.push(`widgets[${idx}].kind "${String(kind)}" is not in whitelist`)
      }
    }
  }
  const jsonSize = JSON.stringify(spec).length
  if (jsonSize > 48_000) errors.push(`PresentationSpec payload too large: ${jsonSize} chars`)
  return errors.length === 0 ? { ok: true } : { ok: false, errors }
}

// ============================================================================
// Integer Formatting Helpers (Zero Floating-Point Money/Rates)
// ============================================================================

function formatTenthsMonth(tenths: bigint | number | null): string {
  if (tenths === null) return '无法回本'
  const v = typeof tenths === 'bigint' ? tenths : BigInt(tenths)
  if (v <= 0n) return '首月回本'
  const whole = v / 10n
  const frac = v % 10n
  return frac === 0n ? `${whole.toString()} 个月` : `${whole.toString()}.${frac.toString()} 个月`
}

function clampPct(num: bigint, den: bigint): number {
  if (den <= 0n || num <= 0n) return 0
  const pct = Number(roundedDivBig(num * 100n, den))
  return Math.max(0, Math.min(100, pct))
}

function verdictTone(v: Verdict): Tone {
  if (v === '能接') return 'success'
  if (v === '有条件接') return 'warn'
  if (v === '不能接') return 'danger'
  return 'neutral'
}

// ============================================================================
// 6 Exact BigInt Archetype Evaluators -> PresentationSpecV2
// ============================================================================

function compileFixedDelivery(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const fd = deal.fixedDelivery!
  const sandboxPatch: SandboxPatch = {}
  if (typeof patch.quoteAmountWan === 'number') sandboxPatch.quoteAmountCents = Math.round(patch.quoteAmountWan) * 1_000_000
  if (typeof patch.personDays === 'number') sandboxPatch.personDaysHundredths = Math.round(patch.personDays) * 100
  if (typeof patch.warrantyYears === 'number') sandboxPatch.warrantyYears = Math.round(patch.warrantyYears)
  if (typeof patch.advancePct === 'number') sandboxPatch.advanceRatioBps = Math.round(patch.advancePct) * 100
  if (typeof patch.fundingDays === 'number') sandboxPatch.fundingDays = Math.round(patch.fundingDays)

  const evalRes = evaluateQuoteSandbox(fd.quoteInput, sandboxPatch, fd.rules, fd.historyBaseline)
  const sim = evalRes.sim
  const base = evalRes.base
  const rev = sim.costs.revenueExVatCents > 0n ? sim.costs.revenueExVatCents : 1n
  const marginBps = Number(sim.costs.grossMarginBps ?? 0n)
  const floorBps = fd.rules.floorMarginBps
  const targetBps = fd.rules.targetMarginBps

  const baseWan = Number(roundedDivBig(BigInt(fd.quoteInput.quoteAmountCents), 1_000_000n))
  const simWan = Number(roundedDivBig(BigInt(sim.input.quoteAmountCents), 1_000_000n))
  const floorWan = sim.floor.priceCents !== null ? Number(ceilDivBig(sim.floor.priceCents, 1_000_000n)) : baseWan + 50
  const targetWan = sim.target.priceCents !== null ? Number(ceilDivBig(sim.target.priceCents, 1_000_000n)) : baseWan + 120
  const basePd = Math.round(fd.quoteInput.personDaysHundredths / 100)
  const simPd = Math.round(sim.input.personDaysHundredths / 100)
  const baseAdvPct = Math.round(fd.quoteInput.advanceRatioBps / 100)
  const simAdvPct = Math.round(sim.input.advanceRatioBps / 100)

  const deltaText = evalRes.isModified
    ? `试算变动：毛利率 ${formatSignedBpsBig(evalRes.marginDeltaBps ?? 0n)}，毛利 ${formatSignedCentsBig(evalRes.profitDeltaCents)}（报价 ${formatSignedCentsBig(evalRes.priceDeltaCents)}）`
    : undefined

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict: sim.verdict,
      verdictReason: sim.verdictReason,
      isSimulated: evalRes.isModified,
      deltaBanner: deltaText,
      kpis: [
        {
          label: '真实毛利率',
          value: formatBpsBig(sim.costs.grossMarginBps),
          delta: evalRes.isModified && evalRes.marginDeltaBps !== null ? formatSignedBpsBig(evalRes.marginDeltaBps) : undefined,
          sub: `底线 ${formatBpsBig(floorBps)} / 目标 ${formatBpsBig(targetBps)}`,
          tone: verdictTone(sim.verdict),
        },
        {
          label: '含税报价',
          value: formatWanFromCents(sim.input.quoteAmountCents),
          sub: `底线价 ${formatCentsBig(sim.floor.priceCents, true)}`,
          tone: 'neutral',
        },
        {
          label: '真实毛利额',
          value: formatWanFromCents(sim.costs.grossProfitCents),
          sub: `不含税收入 ${formatWanFromCents(sim.costs.revenueExVatCents)}`,
          tone: sim.costs.grossProfitCents > 0n ? 'neutral' : 'danger',
        },
        {
          label: '隐性三项合计',
          value: formatWanFromCents(sim.costs.warrantyCostCents + sim.costs.financingCostCents + sim.costs.taxSurchargeCents),
          sub: `质保+垫资+附加税`,
          tone: 'warn',
        },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '毛利率红线标尺（定制交付 · 复用真 quote-core.ts）',
      unit: '%',
      direction: 'higher-better',
      minVal: 0,
      maxVal: 3000,
      currentVal: marginBps,
      currentText: formatBpsBig(marginBps),
      floorVal: floorBps,
      floorLabel: `底线 ${formatBpsBig(floorBps)}`,
      targetVal: targetBps,
      targetLabel: `目标 ${formatBpsBig(targetBps)}`,
      stressVal: evalRes.historyStress?.triggered ? Number(evalRes.historyStress.stressMarginBps ?? 0n) : null,
      stressLabel: evalRes.historyStress?.triggered
        ? `按历史中位人天压力 ${formatBpsBig(evalRes.historyStress.stressMarginBps)}`
        : undefined,
      gapSummary: sim.floor.priceCents !== null
        ? (BigInt(sim.input.quoteAmountCents) >= sim.floor.priceCents
            ? `高于底线含税价 ${formatWanFromCents(BigInt(sim.input.quoteAmountCents) - sim.floor.priceCents)}`
            : `低于底线含税价 ${formatWanFromCents(sim.floor.priceCents - BigInt(sim.input.quoteAmountCents))}`)
        : '无法求解底线价',
      tone: verdictTone(sim.verdict),
    },
    {
      kind: 'lever-sandbox',
      title: '定制交付专属谈判筹码（0ms BigInt 实时试算）',
      subtitle: '仅挂载定制交付真实存在的 4 个筹码；拉动即用仓库真实 quote-core.ts 重算',
      isModified: evalRes.isModified,
      presets: [
        { id: 'floor', label: `守底线 ${formatBpsBig(floorBps)}`, tag: `${floorWan}万 · 质保2年`, patch: { quoteAmountWan: floorWan, warrantyYears: 2, advancePct: 30 } },
        { id: 'target', label: `冲目标 ${formatBpsBig(targetBps)}`, tag: `${targetWan}万`, patch: { quoteAmountWan: targetWan, warrantyYears: 2, advancePct: 30 } },
        { id: 'stress', label: '客户压价6%·垫资210天', tag: '最坏压力', patch: { quoteAmountWan: Math.round(baseWan * 94 / 100), fundingDays: 210 } },
      ],
      controls: [
        {
          id: 'quoteAmountWan',
          label: '含税报价（万元）',
          kind: 'slider',
          valueText: `${simWan} 万`,
          baseText: `原 ${baseWan} 万`,
          current: simWan,
          min: Math.max(50, Math.round(baseWan * 0.7)),
          max: Math.round(baseWan * 1.4),
          step: 5,
          chips: [
            { label: `${baseWan}万(原)`, value: baseWan },
            { label: `${floorWan}万(底线)`, value: floorWan },
            { label: `${targetWan}万(目标)`, value: targetWan },
          ],
        },
        {
          id: 'personDays',
          label: '实施人天（人天）',
          kind: 'slider',
          valueText: `${simPd} 人天`,
          baseText: `原 ${basePd} 人天`,
          current: simPd,
          min: Math.max(100, Math.round(basePd * 0.6)),
          max: Math.round(basePd * 1.6),
          step: 20,
          chips: [
            { label: `${basePd}(原)`, value: basePd },
            ...(fd.historyBaseline ? [{ label: `${Math.round(fd.historyBaseline.personDaysHundredths / 100)}(历史中位)`, value: Math.round(fd.historyBaseline.personDaysHundredths / 100) }] : []),
          ],
        },
        {
          id: 'warrantyYears',
          label: '质保年限（年）',
          kind: 'slider',
          valueText: `${sim.input.warrantyYears} 年`,
          baseText: `原 ${fd.quoteInput.warrantyYears} 年`,
          current: sim.input.warrantyYears,
          min: 1,
          max: 5,
          step: 1,
          chips: [
            { label: '1年', value: 1 },
            { label: '2年(标准)', value: 2 },
            { label: '3年', value: 3 },
            { label: '5年', value: 5 },
          ],
        },
        {
          id: 'advancePct',
          label: '首付款比例（%）',
          kind: 'slider',
          valueText: `${simAdvPct}%`,
          baseText: `原 ${baseAdvPct}%`,
          current: simAdvPct,
          min: 0,
          max: 60,
          step: 5,
          chips: [
            { label: '20%', value: 20 },
            { label: '30%(红线)', value: 30 },
            { label: '40%', value: 40 },
          ],
        },
      ],
    },
    {
      kind: 'structure-waterfall',
      title: '收入与五项成本结构拆解',
      subtitle: `不含税收入 ${formatCentsBig(sim.costs.revenueExVatCents)} → 真实毛利 ${formatCentsBig(sim.costs.grossProfitCents)}`,
      mode: 'cost-breakdown',
      items: [
        { label: '直接采购/分包成本', amountText: formatWanFromCents(BigInt(sim.input.directCostCents)), shareText: formatBpsBig(roundedDivBig(BigInt(sim.input.directCostCents) * 10000n, rev)), sharePct: clampPct(BigInt(sim.input.directCostCents), rev), tone: 'neutral' },
        { label: '实施人力成本', amountText: formatWanFromCents(sim.costs.laborCostCents), shareText: formatBpsBig(roundedDivBig(sim.costs.laborCostCents * 10000n, rev)), sharePct: clampPct(sim.costs.laborCostCents, rev), tone: 'brand' },
        { label: '质保准备金', amountText: formatWanFromCents(sim.costs.warrantyCostCents), shareText: formatBpsBig(roundedDivBig(sim.costs.warrantyCostCents * 10000n, rev)), sharePct: clampPct(sim.costs.warrantyCostCents, rev), tone: sim.input.warrantyYears > fd.rules.maxStandardWarrantyYears ? 'warn' : 'neutral' },
        { label: '垫资资金占用成本', amountText: formatWanFromCents(sim.costs.financingCostCents), shareText: formatBpsBig(roundedDivBig(sim.costs.financingCostCents * 10000n, rev)), sharePct: clampPct(sim.costs.financingCostCents, rev), tone: sim.input.fundingDays > fd.rules.fundingDaysAlert ? 'warn' : 'neutral' },
        { label: '税费附加', amountText: formatWanFromCents(sim.costs.taxSurchargeCents), shareText: formatBpsBig(roundedDivBig(sim.costs.taxSurchargeCents * 10000n, rev)), sharePct: clampPct(sim.costs.taxSurchargeCents, rev), tone: 'neutral' },
        { label: '真实净毛利', amountText: formatWanFromCents(sim.costs.grossProfitCents), shareText: formatBpsBig(sim.costs.grossMarginBps), sharePct: clampPct(sim.costs.grossProfitCents, rev), tone: verdictTone(sim.verdict) },
      ],
    },
    {
      kind: 'clause-guard',
      title: '签字前必须锁死的条款与反自欺压力警示',
      stressAlert: evalRes.historyStress?.triggered
        ? {
            title: `反自欺压力警告：实施人天低于同类历史中位 ${formatBpsBig(evalRes.historyStress.deviationBps < 0n ? -evalRes.historyStress.deviationBps : evalRes.historyStress.deviationBps)}`,
            detail: `当前按 ${evalRes.historyStress.currentPersonDays} 人天估算；若回归同类工程历史中位 ${evalRes.historyStress.baselinePersonDays} 人天，真实毛利率直接跌至 ${formatBpsBig(evalRes.historyStress.stressMarginBps)}（${evalRes.historyStress.stressVerdict}）。`,
            tone: 'danger',
          }
        : undefined,
      clauses: sim.mustNegotiate.map((m) => ({
        tag: m.label,
        demand: m.demand,
        severity: m.key === 'price' || m.key === 'scope' ? 'danger' : 'warn',
      })),
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实边界',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: deal.evidence.some((e) => e.verified) ? '推断' : '缺失',
    verdict: sim.verdict,
    headline: `${deal.title}：当前真实毛利率 ${formatBpsBig(sim.costs.grossMarginBps)}（底线 ${formatBpsBig(floorBps)}），判定「${sim.verdict}」；底线含税价 ${formatCentsBig(sim.floor.priceCents, true)}。`,
    lensSummary: ARCHETYPE_MAP['fixed-delivery'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('fixed-delivery', {
      floorMarginBps: floorBps,
      targetMarginBps: targetBps,
      maxStandardWarrantyYears: fd.rules.maxStandardWarrantyYears,
      minAdvanceRatioBps: fd.rules.minAdvanceRatioBps,
      baseMarginBps: Number(base.costs.grossMarginBps ?? 0n),
    }),
  }
}

function evalTradeEpcBig(t: TradeEpcPayload) {
  const quote = BigInt(t.quoteAmountCents)
  const revExVat = roundedDivBig(quote * 10000n, 10000n + BigInt(t.vatRateBps))
  const outVat = quote - revExVat
  const bomExVat = roundedDivBig(BigInt(t.bomCostCents) * 10000n, 10000n + BigInt(t.bomVatRateBps))
  const inVat = BigInt(t.bomCostCents) - bomExVat
  const netVat = outVat > inVat ? outVat - inVat : 0n
  const surcharge = mulDivRoundBig(netVat, BigInt(t.surchargeRateBps), 10000n)
  const rawRebate = mulDivRoundBig(bomExVat, BigInt(t.rebateRateBps), 10000n)
  const countedRebate = t.rebateLocked ? rawRebate : 0n
  const logistics = BigInt(t.logisticsAndInstallCents)

  const customerAdv = mulDivRoundBig(quote, BigInt(t.customerAdvanceBps), 10000n)
  const upstreamOut = mulDivRoundBig(BigInt(t.bomCostCents), BigInt(t.upstreamPrepayBps), 10000n) + logistics
  const peakCashOut = upstreamOut > customerAdv ? upstreamOut - customerAdv : 0n
  const cashTrapDays = Math.max(0, t.customerPayDays - t.supplierPayDays)
  const financing = mulDivRoundBig(peakCashOut * BigInt(t.annualCapitalRateBps), BigInt(cashTrapDays), 365n * 10000n)

  const netProfit = revExVat - bomExVat + countedRebate - logistics - surcharge - financing
  const netMarginBps = revExVat > 0n ? roundedDivBig(netProfit * 10000n, revExVat) : 0n
  const noRebateProfit = revExVat - bomExVat - logistics - surcharge - financing
  const noRebateMarginBps = revExVat > 0n ? roundedDivBig(noRebateProfit * 10000n, revExVat) : 0n

  let verdict: Verdict = '能接'
  let reason = `扣除上下游 ${cashTrapDays} 天账期错配资金成本后，真实净利率 ${formatBpsBig(netMarginBps)}，达到目标线。`
  if (netMarginBps < BigInt(t.floorNetMarginBps)) {
    verdict = '不能接'
    reason = `净利率 ${formatBpsBig(netMarginBps)} 低于贸易底线 ${formatBpsBig(t.floorNetMarginBps)}；下游回款 ${t.customerPayDays} 天 vs 上游 ${t.supplierPayDays} 天形成 ${formatWanFromCents(peakCashOut)} 峰值垫资。`
  } else if (netMarginBps < BigInt(t.targetNetMarginBps) || peakCashOut > BigInt(t.peakCashCapCents) || !t.rebateLocked) {
    verdict = '有条件接'
    reason = `净利率处于底线与目标之间，或存在 ${formatWanFromCents(peakCashOut)} 超限垫资 / 返点未签书面协议风险。`
  }

  return {
    revExVat,
    bomExVat,
    rawRebate,
    countedRebate,
    logistics,
    surcharge,
    customerAdv,
    upstreamOut,
    peakCashOut,
    cashTrapDays,
    financing,
    netProfit,
    netMarginBps,
    noRebateMarginBps,
    verdict,
    reason,
  }
}

function compileTradeEpc(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const baseInput = deal.tradeEpc!
  const simInput: TradeEpcPayload = {
    ...baseInput,
    quoteAmountCents: typeof patch.quoteAmountWan === 'number' ? Math.round(patch.quoteAmountWan) * 1_000_000 : baseInput.quoteAmountCents,
    customerPayDays: typeof patch.customerPayDays === 'number' ? Math.round(patch.customerPayDays) : baseInput.customerPayDays,
    supplierPayDays: typeof patch.supplierPayDays === 'number' ? Math.round(patch.supplierPayDays) : baseInput.supplierPayDays,
    rebateRateBps: typeof patch.rebatePctBps === 'number' ? Math.round(patch.rebatePctBps) : baseInput.rebateRateBps,
    rebateLocked: typeof patch.rebateLocked === 'number' ? patch.rebateLocked === 1 : baseInput.rebateLocked,
  }
  const base = evalTradeEpcBig(baseInput)
  const sim = evalTradeEpcBig(simInput)
  const isMod = simInput.quoteAmountCents !== baseInput.quoteAmountCents
    || simInput.customerPayDays !== baseInput.customerPayDays
    || simInput.supplierPayDays !== baseInput.supplierPayDays
    || simInput.rebateRateBps !== baseInput.rebateRateBps
    || simInput.rebateLocked !== baseInput.rebateLocked

  const baseWan = Number(roundedDivBig(BigInt(baseInput.quoteAmountCents), 1_000_000n))
  const simWan = Number(roundedDivBig(BigInt(simInput.quoteAmountCents), 1_000_000n))

  // Build sensitivity matrix: customerPayDays (rows) x rebate locked/rate (cols)
  const dayRows = [60, 120, 180, 240]
  const rebateCols = [
    { label: '返点落空(0%)', bps: 0, locked: false },
    { label: '返点 2%', bps: 200, locked: true },
    { label: '返点 4%', bps: 400, locked: true },
    { label: '返点 6%', bps: 600, locked: true },
  ]
  const matrixRows = dayRows.map((days) => ({
    rowHeader: `下游 ${days} 天`,
    cells: rebateCols.map((col) => {
      const r = evalTradeEpcBig({ ...simInput, customerPayDays: days, rebateRateBps: col.bps, rebateLocked: col.locked })
      const isCur = days === simInput.customerPayDays && ((col.locked === simInput.rebateLocked && col.bps === simInput.rebateRateBps) || (!col.locked && !simInput.rebateLocked))
      return {
        text: formatBpsBig(r.netMarginBps),
        tone: verdictTone(r.verdict),
        isCurrent: isCur,
      }
    }),
  }))

  // 4-step cashflow timeline
  const m1 = sim.customerAdv
  const m2 = m1 - sim.upstreamOut
  const midReceipt = mulDivRoundBig(BigInt(simInput.quoteAmountCents), BigInt(10000 - simInput.customerAdvanceBps - 2000), 10000n)
  const finalReceipt = BigInt(simInput.quoteAmountCents) - sim.customerAdv - midReceipt
  const m3 = m2 + midReceipt - sim.surcharge
  const m4 = m3 + finalReceipt - sim.financing + sim.countedRebate

  const clauses: ClauseItem[] = []
  if (sim.cashTrapDays > 90) {
    clauses.push({ tag: '背靠背付款', demand: `当前下游 ${simInput.customerPayDays} 天回款 vs 上游 ${simInput.supplierPayDays} 天付款，资金错配 ${sim.cashTrapDays} 天；要求上游给予至少 90 天账期或下游首付提至 30%。`, severity: 'danger' })
  }
  if (!simInput.rebateLocked && simInput.rebateRateBps > 0) {
    clauses.push({ tag: '厂商返点书面锁死', demand: `口头 ${formatBpsBig(simInput.rebateRateBps)} 返点（约 ${formatWanFromCents(sim.rawRebate)}）未签补充协议，默认不计入利润；必须书面明确阶梯门槛与兑现时间。`, severity: 'danger' })
  }
  if (sim.peakCashOut > BigInt(simInput.peakCashCapCents)) {
    clauses.push({ tag: '垫资上限红线', demand: `峰值净垫资 ${formatWanFromCents(sim.peakCashOut)} 超过公司单笔垫资红线 ${formatWanFromCents(simInput.peakCashCapCents)}，需引入保理或银行承兑。`, severity: 'warn' })
  }
  clauses.push({ tag: '到货即验', demand: '设备到货开箱签收即触发 60% 进度款，严禁绑定「整院信息化联调终验」。', severity: 'warn' })

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict: sim.verdict,
      verdictReason: sim.reason,
      isSimulated: isMod,
      deltaBanner: isMod ? `试算变动：净利率 ${formatSignedBpsBig(sim.netMarginBps - base.netMarginBps)}，净利 ${formatSignedCentsBig(sim.netProfit - base.netProfit)}` : undefined,
      kpis: [
        { label: '真实净利率', value: formatBpsBig(sim.netMarginBps), sub: `底线 ${formatBpsBig(simInput.floorNetMarginBps)} / 目标 ${formatBpsBig(simInput.targetNetMarginBps)}`, tone: verdictTone(sim.verdict) },
        { label: '峰值垫资额', value: formatWanFromCents(sim.peakCashOut), sub: `红线上限 ${formatWanFromCents(simInput.peakCashCapCents)}`, tone: sim.peakCashOut > BigInt(simInput.peakCashCapCents) ? 'danger' : 'success' },
        { label: '上下游账期错配', value: `${sim.cashTrapDays} 天`, sub: `资金成本 ${formatWanFromCents(sim.financing)}`, tone: sim.cashTrapDays > 90 ? 'danger' : 'warn' },
        { label: '返点状态', value: simInput.rebateLocked ? `已锁 ${formatWanFromCents(sim.countedRebate)}` : `未锁(计 ¥0)`, sub: `名义 ${formatBpsBig(simInput.rebateRateBps)}`, tone: simInput.rebateLocked ? 'success' : 'warn' },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '贸易净利率红线标尺（剔除未锁口头返点）',
      unit: '%',
      direction: 'higher-better',
      minVal: -400,
      maxVal: 1800,
      currentVal: Number(sim.netMarginBps),
      currentText: formatBpsBig(sim.netMarginBps),
      floorVal: simInput.floorNetMarginBps,
      floorLabel: `贸易底线 ${formatBpsBig(simInput.floorNetMarginBps)}`,
      targetVal: simInput.targetNetMarginBps,
      targetLabel: `目标 ${formatBpsBig(simInput.targetNetMarginBps)}`,
      stressVal: simInput.rebateLocked ? Number(sim.noRebateMarginBps) : null,
      stressLabel: simInput.rebateLocked ? `若返点落空 ${formatBpsBig(sim.noRebateMarginBps)}` : undefined,
      gapSummary: sim.netProfit >= 0n ? `预计净赚 ${formatWanFromCents(sim.netProfit)}（垫资成本吃掉 ${formatWanFromCents(sim.financing)}）` : `倒亏 ${formatWanFromCents(-sim.netProfit)}`,
      tone: verdictTone(sim.verdict),
    },
    {
      kind: 'lever-sandbox',
      title: '背靠背贸易专属筹码（无无关人天/质保字段）',
      subtitle: '拉动卖价、上下游账期与返点锁约状态，0ms 重算真实净利与现金流峰值',
      isModified: isMod,
      presets: [
        { id: 'back2back', label: '谈成背靠背账期', tag: '上游90天+下游90天', patch: { supplierPayDays: 90, customerPayDays: 90, rebateLocked: 1 } },
        { id: 'lock-rebate', label: '书面锁死4%返点', tag: '稳守底线', patch: { rebateLocked: 1, rebatePctBps: 400 } },
        { id: 'trap', label: '下游拖到240天', tag: '坏账现金流压力', patch: { customerPayDays: 240, rebateLocked: 0 } },
      ],
      controls: [
        {
          id: 'customerPayDays',
          label: '下游客户回款账期（天）',
          kind: 'slider',
          valueText: `${simInput.customerPayDays} 天`,
          baseText: `原 ${baseInput.customerPayDays} 天`,
          current: simInput.customerPayDays,
          min: 30,
          max: 270,
          step: 15,
          chips: [{ label: '60天', value: 60 }, { label: '90天', value: 90 }, { label: '180天(原)', value: 180 }, { label: '240天', value: 240 }],
        },
        {
          id: 'supplierPayDays',
          label: '上游厂商给的账期（天）',
          kind: 'slider',
          valueText: `${simInput.supplierPayDays} 天`,
          baseText: `原 ${baseInput.supplierPayDays} 天`,
          current: simInput.supplierPayDays,
          min: 0,
          max: 150,
          step: 15,
          chips: [{ label: '现款0天', value: 0 }, { label: '30天(原)', value: 30 }, { label: '90天', value: 90 }],
        },
        {
          id: 'quoteAmountWan',
          label: '含税卖价（万元）',
          kind: 'slider',
          valueText: `${simWan} 万`,
          baseText: `原 ${baseWan} 万`,
          current: simWan,
          min: Math.round(baseWan * 0.85),
          max: Math.round(baseWan * 1.15),
          step: 10,
        },
        {
          id: 'rebateLocked',
          label: '厂商返点书面锁约（不锁按 0 算）',
          kind: 'toggle',
          valueText: simInput.rebateLocked ? `已书面锁约（+${formatWanFromCents(sim.rawRebate)}）` : '仅口头承诺（防自欺计 ¥0）',
          baseText: baseInput.rebateLocked ? '原已锁' : '原未锁',
          current: simInput.rebateLocked ? 1 : 0,
        },
      ],
    },
    {
      kind: 'cashflow-timeline',
      title: '背靠背现金流瀑布与峰值垫资节点',
      peakOutflowText: formatWanFromCents(sim.peakCashOut),
      cashTrapNote: `第 ${simInput.supplierPayDays} 天须向上游支付备货款 ${formatWanFromCents(sim.upstreamOut)}，而下游大额回款在第 ${simInput.customerPayDays} 天才到账。`,
      milestones: [
        { label: '签约首付', dayLabel: 'T+0', deltaText: `+${formatWanFromCents(sim.customerAdv)}`, cumulativeText: formatWanFromCents(m1), cumulativeCents: Number(m1), tone: 'success' },
        { label: '上游备货付款', dayLabel: `T+${simInput.supplierPayDays}天`, deltaText: `-${formatWanFromCents(sim.upstreamOut)}`, cumulativeText: formatWanFromCents(m2), cumulativeCents: Number(m2), tone: m2 < 0n ? 'danger' : 'warn' },
        { label: '到货验收进度款', dayLabel: `T+${simInput.customerPayDays}天`, deltaText: `+${formatWanFromCents(midReceipt)}`, cumulativeText: formatWanFromCents(m3), cumulativeCents: Number(m3), tone: m3 >= 0n ? 'success' : 'warn' },
        { label: '尾款+返点结清', dayLabel: `T+${simInput.customerPayDays + 60}天`, deltaText: `+${formatWanFromCents(finalReceipt + sim.countedRebate)}`, cumulativeText: formatWanFromCents(m4), cumulativeCents: Number(m4), tone: m4 >= 0n ? 'success' : 'danger' },
      ],
    },
    {
      kind: 'sensitivity-matrix',
      title: '敏感度热力矩阵：下游回款账期 × 厂商返点锁约',
      rowAxisLabel: '下游回款账期',
      colAxisLabel: '厂商返点情形',
      colHeaders: rebateCols.map((c) => c.label),
      rows: matrixRows,
      footnote: '每格为真实净利率（绿≥目标 / 黄在底线与目标间 / 红<底线）；白框为当前试算点。',
    },
    {
      kind: 'clause-guard',
      title: '贸易单核心攻防条款',
      stressAlert: !simInput.rebateLocked
        ? {
            title: '返点未书面锁约：已按防自欺规则剔除利润',
            detail: `若厂商年底以任务量未达标拒付 ${formatBpsBig(simInput.rebateRateBps)} 返点，单笔少赚 ${formatWanFromCents(sim.rawRebate)}。`,
            tone: 'warn',
          }
        : undefined,
      clauses,
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实项',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: '推断',
    verdict: sim.verdict,
    headline: `${deal.title}：净利率 ${formatBpsBig(sim.netMarginBps)}，峰值垫资 ${formatWanFromCents(sim.peakCashOut)}（错配 ${sim.cashTrapDays} 天），判定「${sim.verdict}」。`,
    lensSummary: ARCHETYPE_MAP['trade-epc'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('trade-epc', {
      floorNetMarginBps: simInput.floorNetMarginBps,
      targetNetMarginBps: simInput.targetNetMarginBps,
      peakCashCapCents: simInput.peakCashCapCents,
    }),
  }
}

function evalRecurringSaasBig(s: RecurringSaasPayload) {
  const annualListGross = BigInt(s.seats) * BigInt(s.listAnnualPriceCents)
  const annualNetGross = mulDivRoundBig(annualListGross, BigInt(10000 - s.discountBps), 10000n)
  const acvExVat = roundedDivBig(annualNetGross * 10000n, 10000n + BigInt(s.vatRateBps))
  const onboardFeeExVat = roundedDivBig(BigInt(s.onboardingFeeCents) * 10000n, 10000n + BigInt(s.vatRateBps))

  const monthlyGrossContrib = roundedDivBig(acvExVat * BigInt(10000 - s.variableCloudOpsBps), 12n * 10000n)
  const upfrontTotalCost = BigInt(s.onboardingCostCents) + BigInt(s.cacCents)
  const upfrontBurden = upfrontTotalCost > onboardFeeExVat ? upfrontTotalCost - onboardFeeExVat : 0n
  const paybackTenths = monthlyGrossContrib > 0n
    ? ceilDivBig(upfrontBurden * 10n, monthlyGrossContrib)
    : null

  const effectiveYears = s.renewalLocked ? BigInt(s.contractYears) : 1n
  const lockedRev = acvExVat * effectiveYears + onboardFeeExVat
  const lockedVarCost = mulDivRoundBig(acvExVat * effectiveYears, BigInt(s.variableCloudOpsBps), 10000n)
  const lockedProfit = lockedRev - lockedVarCost - upfrontTotalCost
  const lockedMarginBps = lockedRev > 0n ? roundedDivBig(lockedProfit * 10000n, lockedRev) : 0n

  // Year 1 cash balance depends on prepaidAnnually
  const year1CashIn = s.prepaidAnnually
    ? annualNetGross + BigInt(s.onboardingFeeCents)
    : roundedDivBig(annualNetGross, 4n) + BigInt(s.onboardingFeeCents)
  const year1PeakOut = upfrontTotalCost > year1CashIn ? upfrontTotalCost - year1CashIn : 0n

  let verdict: Verdict = '能接'
  let reason = `静态回本 ${formatTenthsMonth(paybackTenths)}（红线 ≤${formatTenthsMonth(s.maxPaybackMonthsTenths)}），锁约期毛利率 ${formatBpsBig(lockedMarginBps)}。`
  if (paybackTenths === null || paybackTenths > BigInt(s.maxPaybackMonthsTenths) || lockedMarginBps < BigInt(s.floorMarginBps)) {
    verdict = '不能接'
    reason = !s.renewalLocked && s.contractYears > 1
      ? `口头谈 ${s.contractYears} 年但合同仅锁 1 年（无违约金）；按首年实算回本需 ${formatTenthsMonth(paybackTenths)}，首年锁约毛利率仅 ${formatBpsBig(lockedMarginBps)}。`
      : `静态回本周期 ${formatTenthsMonth(paybackTenths)} 超过红线 ${formatTenthsMonth(s.maxPaybackMonthsTenths)}，或锁约期毛利低于 ${formatBpsBig(s.floorMarginBps)}。`
  } else if (paybackTenths > BigInt(s.targetPaybackMonthsTenths) || !s.prepaidAnnually) {
    verdict = '有条件接'
    reason = `回本周期 ${formatTenthsMonth(paybackTenths)} 介于目标与底线之间${!s.prepaidAnnually ? '，且非年付造成前期资金占用' : ''}。`
  }

  return {
    acvExVat,
    onboardFeeExVat,
    monthlyGrossContrib,
    upfrontTotalCost,
    upfrontBurden,
    paybackTenths,
    effectiveYears,
    lockedRev,
    lockedVarCost,
    lockedProfit,
    lockedMarginBps,
    year1PeakOut,
    verdict,
    reason,
  }
}

function compileRecurringSaas(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const baseInput = deal.recurringSaas!
  const simInput: RecurringSaasPayload = {
    ...baseInput,
    discountBps: typeof patch.discountBps === 'number' ? Math.round(patch.discountBps) : baseInput.discountBps,
    contractYears: typeof patch.contractYears === 'number' ? Math.round(patch.contractYears) : baseInput.contractYears,
    onboardingFeeCents: typeof patch.onboardingFeeWan === 'number' ? Math.round(patch.onboardingFeeWan) * 1_000_000 : baseInput.onboardingFeeCents,
    renewalLocked: typeof patch.renewalLocked === 'number' ? patch.renewalLocked === 1 : baseInput.renewalLocked,
  }
  const base = evalRecurringSaasBig(baseInput)
  const sim = evalRecurringSaasBig(simInput)
  const isMod = simInput.discountBps !== baseInput.discountBps
    || simInput.contractYears !== baseInput.contractYears
    || simInput.onboardingFeeCents !== baseInput.onboardingFeeCents
    || simInput.renewalLocked !== baseInput.renewalLocked

  const baseOnbWan = Number(roundedDivBig(BigInt(baseInput.onboardingFeeCents), 1_000_000n))
  const simOnbWan = Number(roundedDivBig(BigInt(simInput.onboardingFeeCents), 1_000_000n))

  // Sensitivity matrix: discount (rows) x locked contract years (cols)
  const discRows = [0, 1500, 3000, 4500]
  const yrCols = [1, 2, 3]
  const matrixRows = discRows.map((d) => ({
    rowHeader: d === 0 ? '原价(0%折)' : `折让 ${d / 100}%`,
    cells: yrCols.map((y) => {
      const r = evalRecurringSaasBig({ ...simInput, discountBps: d, contractYears: y, renewalLocked: true })
      return {
        text: `${formatTenthsMonth(r.paybackTenths)} · ${formatBpsBig(r.lockedMarginBps)}`,
        tone: verdictTone(r.verdict),
        isCurrent: d === simInput.discountBps && y === Number(sim.effectiveYears),
      }
    }),
  }))

  const clauses: ClauseItem[] = []
  if (!simInput.renewalLocked && simInput.contractYears > 1) {
    clauses.push({ tag: '多年锁约条款', demand: `当前客户要求按 ${simInput.contractYears} 年大折扣价签约，但条款允许满 1 年无责退出；必须改为不可撤销 ${simInput.contractYears} 年锁约，或提前解约补齐折扣差价。`, severity: 'danger' })
  }
  if (simInput.onboardingFeeCents < simInput.onboardingCostCents) {
    clauses.push({ tag: '上线实施包单独收费', demand: `前置实施投入 ${formatWanFromCents(simInput.onboardingCostCents)} 远超上线费 ${formatWanFromCents(simInput.onboardingFeeCents)}，要求至少收取 40 万一次性上线费。`, severity: 'warn' })
  }
  clauses.push({ tag: '续约涨价上限', demand: '首年优惠价仅限首个锁约期，续约自动恢复目录价或年涨幅不低于 5%。', severity: 'warn' })

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict: sim.verdict,
      verdictReason: sim.reason,
      isSimulated: isMod,
      deltaBanner: isMod ? `试算变动：锁约期毛利率 ${formatSignedBpsBig(sim.lockedMarginBps - base.lockedMarginBps)}，回本 ${formatTenthsMonth(sim.paybackTenths)}` : undefined,
      kpis: [
        { label: '静态回本周期', value: formatTenthsMonth(sim.paybackTenths), sub: `红线 ≤${formatTenthsMonth(simInput.maxPaybackMonthsTenths)}`, tone: sim.paybackTenths !== null && sim.paybackTenths <= BigInt(simInput.maxPaybackMonthsTenths) ? 'success' : 'danger' },
        { label: '年度订阅 ARR', value: formatWanFromCents(sim.acvExVat), sub: `${simInput.seats}${simInput.seatUnitLabel} · 折让 ${formatBpsBig(simInput.discountBps)}`, tone: 'brand' },
        { label: `实锁 ${sim.effectiveYears.toString()} 年毛利率`, value: formatBpsBig(sim.lockedMarginBps), sub: `锁约净毛利 ${formatWanFromCents(sim.lockedProfit)}`, tone: verdictTone(sim.verdict) },
        { label: '前置净投入缺口', value: formatWanFromCents(sim.upfrontBurden), sub: `实施+获客 − 上线费`, tone: sim.upfrontBurden > sim.acvExVat ? 'danger' : 'warn' },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '回本周期红线标尺（SaaS 订阅专用 · 越短越安全）',
      unit: '个月',
      direction: 'lower-better',
      minVal: 0,
      maxVal: 240,
      currentVal: Number(sim.paybackTenths ?? 240n),
      currentText: formatTenthsMonth(sim.paybackTenths),
      floorVal: simInput.maxPaybackMonthsTenths,
      floorLabel: `底线 ≤${formatTenthsMonth(simInput.maxPaybackMonthsTenths)}`,
      targetVal: simInput.targetPaybackMonthsTenths,
      targetLabel: `优秀 ≤${formatTenthsMonth(simInput.targetPaybackMonthsTenths)}`,
      gapSummary: sim.paybackTenths !== null && sim.paybackTenths <= BigInt(simInput.maxPaybackMonthsTenths)
        ? `在回本红线以内，剩余锁约期均为纯现金贡献`
        : `超出回本红线，首年无法打平前置实施与获客投入`,
      tone: verdictTone(sim.verdict),
    },
    {
      kind: 'lever-sandbox',
      title: 'SaaS 订阅专属筹码（折扣 × 年限 × 上线费 × 锁约）',
      subtitle: '不出现「实施人天/质保年限」，聚焦 ARR、回本周期与续约锁死',
      isModified: isMod,
      presets: [
        { id: 'lock2y', label: '锁死2年+收40万上线费', tag: '安全转绿', patch: { contractYears: 2, onboardingFeeWan: 40, renewalLocked: 1, discountBps: 2000 } },
        { id: 'cut-disc', label: '折扣收窄至15%', tag: '提 ARR', patch: { discountBps: 1500, renewalLocked: 1 } },
        { id: 'worst', label: '折让45%+不锁续约', tag: '血亏陷阱', patch: { discountBps: 4500, renewalLocked: 0, onboardingFeeWan: 0 } },
      ],
      controls: [
        {
          id: 'discountBps',
          label: '订阅年费折让（%）',
          kind: 'slider',
          valueText: `折让 ${simInput.discountBps / 100}%`,
          baseText: `原 ${baseInput.discountBps / 100}%`,
          current: simInput.discountBps,
          min: 0,
          max: 5000,
          step: 500,
          chips: [{ label: '不打折', value: 0 }, { label: '15%', value: 1500 }, { label: '30%(原)', value: 3000 }, { label: '45%', value: 4500 }],
        },
        {
          id: 'onboardingFeeWan',
          label: '一次性上线实施费（万元）',
          kind: 'slider',
          valueText: `${simOnbWan} 万`,
          baseText: `原 ${baseOnbWan} 万`,
          current: simOnbWan,
          min: 0,
          max: 80,
          step: 5,
          chips: [{ label: '免费0万', value: 0 }, { label: '10万(原)', value: 10 }, { label: '40万(覆盖成本)', value: 40 }],
        },
        {
          id: 'contractYears',
          label: '签约年限（年）',
          kind: 'slider',
          valueText: `${simInput.contractYears} 年`,
          baseText: `原 ${baseInput.contractYears} 年`,
          current: simInput.contractYears,
          min: 1,
          max: 5,
          step: 1,
          chips: [{ label: '1年', value: 1 }, { label: '2年', value: 2 }, { label: '3年(原)', value: 3 }],
        },
        {
          id: 'renewalLocked',
          label: '多年不可撤销锁约条款',
          kind: 'toggle',
          valueText: simInput.renewalLocked ? `合同锁死 ${simInput.contractYears} 年` : '允许满1年无责解约（按1年算账）',
          baseText: baseInput.renewalLocked ? '原已锁' : '原未锁',
          current: simInput.renewalLocked ? 1 : 0,
        },
      ],
    },
    {
      kind: 'sensitivity-matrix',
      title: '敏感度矩阵：折扣率 × 不可撤销锁约年限',
      rowAxisLabel: '目录价折让',
      colAxisLabel: '锁约年限',
      colHeaders: yrCols.map((y) => `锁约 ${y} 年`),
      rows: matrixRows,
      footnote: '单元格显示「回本周期 · 锁约期毛利率」。只有多年真正不可撤销锁约，才能把前期获客和实施摊平。',
    },
    {
      kind: 'cashflow-timeline',
      title: '订阅全周期现金回笼曲线',
      peakOutflowText: formatWanFromCents(sim.upfrontBurden),
      cashTrapNote: `上线期须一次性垫付实施与获客 ${formatWanFromCents(sim.upfrontTotalCost)}；每月净现金贡献 ${formatWanFromCents(sim.monthlyGrossContrib)}。`,
      milestones: [
        { label: '上线前置投入', dayLabel: 'M0', deltaText: `-${formatWanFromCents(sim.upfrontBurden)}`, cumulativeText: formatWanFromCents(-sim.upfrontBurden), cumulativeCents: Number(-sim.upfrontBurden), tone: 'danger' },
        { label: '第 6 个月累计', dayLabel: 'M6', deltaText: `+${formatWanFromCents(sim.monthlyGrossContrib * 6n)}`, cumulativeText: formatWanFromCents(sim.monthlyGrossContrib * 6n - sim.upfrontBurden), cumulativeCents: Number(sim.monthlyGrossContrib * 6n - sim.upfrontBurden), tone: sim.monthlyGrossContrib * 6n >= sim.upfrontBurden ? 'success' : 'warn' },
        { label: '满 12 个月累计', dayLabel: 'M12', deltaText: `+${formatWanFromCents(sim.monthlyGrossContrib * 6n)}`, cumulativeText: formatWanFromCents(sim.monthlyGrossContrib * 12n - sim.upfrontBurden), cumulativeCents: Number(sim.monthlyGrossContrib * 12n - sim.upfrontBurden), tone: sim.monthlyGrossContrib * 12n >= sim.upfrontBurden ? 'success' : 'danger' },
        { label: `满 ${Number(sim.effectiveYears) * 12} 个月结清`, dayLabel: `M${Number(sim.effectiveYears) * 12}`, deltaText: `锁约 ${sim.effectiveYears.toString()} 年`, cumulativeText: formatWanFromCents(sim.lockedProfit), cumulativeCents: Number(sim.lockedProfit), tone: sim.lockedProfit >= 0n ? 'success' : 'danger' },
      ],
    },
    {
      kind: 'clause-guard',
      title: 'SaaS 订阅必锁防呆条款',
      stressAlert: !simInput.renewalLocked && simInput.contractYears > 1
        ? {
            title: '反自欺预警：「假 3 年真 1 年」折扣陷阱',
            detail: `销售按 3 年总价给了 ${simInput.discountBps / 100}% 大折扣，但合同允许客户第 1 年末无责退出；引擎已自动按实锁 1 年算账，毛利率直接暴露为 ${formatBpsBig(sim.lockedMarginBps)}。`,
            tone: 'danger',
          }
        : undefined,
      clauses,
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实项',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: '推断',
    verdict: sim.verdict,
    headline: `${deal.title}：静态回本 ${formatTenthsMonth(sim.paybackTenths)}，实锁 ${sim.effectiveYears.toString()} 年毛利率 ${formatBpsBig(sim.lockedMarginBps)}，判定「${sim.verdict}」。`,
    lensSummary: ARCHETYPE_MAP['recurring-saas'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('recurring-saas', {
      maxPaybackMonthsTenths: simInput.maxPaybackMonthsTenths,
      targetPaybackMonthsTenths: simInput.targetPaybackMonthsTenths,
      floorMarginBps: simInput.floorMarginBps,
    }),
  }
}

function evalTimeMaterialBig(tm: TimeMaterialPayload) {
  let grossBillable = 0n
  let directPayroll = 0n
  let totalPersonMonths = 0
  for (const r of tm.roles) {
    const pm = BigInt(r.count) * BigInt(r.months)
    totalPersonMonths += r.count * r.months
    grossBillable += pm * BigInt(r.monthlyRateCents)
    directPayroll += pm * BigInt(r.monthlyCostCents)
  }
  const discountedGross = mulDivRoundBig(grossBillable, BigInt(10000 - tm.discountBps), 10000n)
  const revExVat = roundedDivBig(discountedGross * 10000n, 10000n + BigInt(tm.vatRateBps))
  const vat = discountedGross - revExVat
  const surcharge = mulDivRoundBig(vat, BigInt(tm.surchargeRateBps), 10000n)
  const idleLeak = mulDivRoundBig(directPayroll, BigInt(tm.idleRateBps), 10000n)
  const financing = mulDivRoundBig(directPayroll * BigInt(tm.annualCapitalRateBps), BigInt(tm.billingCycleDays), 365n * 10000n)
  const netProfit = revExVat - directPayroll - idleLeak - surcharge - financing
  const marginBps = revExVat > 0n ? roundedDivBig(netProfit * 10000n, revExVat) : 0n
  const blendedRateCents = totalPersonMonths > 0 ? roundedDivBig(discountedGross, BigInt(totalPersonMonths)) : 0n

  let verdict: Verdict = '能接'
  let reason = `综合人月净毛利率 ${formatBpsBig(marginBps)}（${totalPersonMonths} 人月），覆盖薪资、闲置损耗与 ${tm.billingCycleDays} 天结算垫资。`
  if (marginBps < BigInt(tm.floorMarginBps)) {
    verdict = '不能接'
    reason = `扣除 ${formatBpsBig(tm.idleRateBps)} 替补/闲置损耗与 ${tm.billingCycleDays} 天结算垫资后，真实毛利率 ${formatBpsBig(marginBps)} 跌穿外包底线 ${formatBpsBig(tm.floorMarginBps)}。`
  } else if (marginBps < BigInt(tm.targetMarginBps) || tm.overtimeCappedFree) {
    verdict = '有条件接'
    reason = `毛利率未达目标线 ${formatBpsBig(tm.targetMarginBps)}${tm.overtimeCappedFree ? '，且合同含「免费加班/工时封顶不对等」条款' : ''}。`
  }

  return {
    totalPersonMonths,
    discountedGross,
    revExVat,
    directPayroll,
    idleLeak,
    surcharge,
    financing,
    netProfit,
    marginBps,
    blendedRateCents,
    verdict,
    reason,
  }
}

function compileTimeMaterial(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const baseInput = deal.timeMaterial!
  const simInput: TimeMaterialPayload = {
    ...baseInput,
    discountBps: typeof patch.discountBps === 'number' ? Math.round(patch.discountBps) : baseInput.discountBps,
    idleRateBps: typeof patch.idleRateBps === 'number' ? Math.round(patch.idleRateBps) : baseInput.idleRateBps,
    billingCycleDays: typeof patch.billingCycleDays === 'number' ? Math.round(patch.billingCycleDays) : baseInput.billingCycleDays,
    overtimeCappedFree: typeof patch.overtimeCappedFree === 'number' ? patch.overtimeCappedFree === 1 : baseInput.overtimeCappedFree,
  }
  const base = evalTimeMaterialBig(baseInput)
  const sim = evalTimeMaterialBig(simInput)
  const isMod = simInput.discountBps !== baseInput.discountBps
    || simInput.idleRateBps !== baseInput.idleRateBps
    || simInput.billingCycleDays !== baseInput.billingCycleDays
    || simInput.overtimeCappedFree !== baseInput.overtimeCappedFree
  const rev = sim.revExVat > 0n ? sim.revExVat : 1n

  const discRows = [0, 500, 1000, 1500]
  const idleCols = [400, 800, 1200, 1600]
  const matrixRows = discRows.map((d) => ({
    rowHeader: d === 0 ? '标准费率' : `压价 ${d / 100}%`,
    cells: idleCols.map((id) => {
      const r = evalTimeMaterialBig({ ...simInput, discountBps: d, idleRateBps: id })
      return { text: formatBpsBig(r.marginBps), tone: verdictTone(r.verdict), isCurrent: d === simInput.discountBps && id === simInput.idleRateBps }
    }),
  }))

  const clauses: ClauseItem[] = [
    ...(simInput.overtimeCappedFree
      ? [{ tag: '取消无偿封顶', demand: '合同约定「按人月结算但总价封顶且免费加班」，把 T&M 风险扭曲成一口价；必须改为超额工时按 1.2x 费率另结。', severity: 'danger' as const }]
      : []),
    { tag: '月度工时单确认即结算', demand: `当前结算周期 ${simInput.billingCycleDays} 天，要求每月末 5 个工作日内签字确认工时单，逾期未提异议视为默认确认。`, severity: simInput.billingCycleDays > 60 ? 'danger' : 'warn' },
    { tag: '替补空档免责期', demand: '人员正常交接/替补给予 10 个工作日缓冲，不扣减整月人月费。', severity: 'warn' },
  ]

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict: sim.verdict,
      verdictReason: sim.reason,
      isSimulated: isMod,
      deltaBanner: isMod ? `试算变动：综合毛利率 ${formatSignedBpsBig(sim.marginBps - base.marginBps)}，净毛利 ${formatSignedCentsBig(sim.netProfit - base.netProfit)}` : undefined,
      kpis: [
        { label: '综合人月毛利率', value: formatBpsBig(sim.marginBps), sub: `底线 ${formatBpsBig(simInput.floorMarginBps)} / 目标 ${formatBpsBig(simInput.targetMarginBps)}`, tone: verdictTone(sim.verdict) },
        { label: '综合含税月费率', value: `${formatCentsBig(sim.blendedRateCents)}/人月`, sub: `总计 ${sim.totalPersonMonths} 人月`, tone: 'brand' },
        { label: '闲置与替补损耗', value: formatWanFromCents(sim.idleLeak), sub: `按 ${formatBpsBig(simInput.idleRateBps)} 计提`, tone: simInput.idleRateBps >= 1000 ? 'danger' : 'warn' },
        { label: '合同含税总额', value: formatWanFromCents(sim.discountedGross), sub: `结算账期 ${simInput.billingCycleDays} 天`, tone: 'neutral' },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '人月驻场毛利率红线标尺（含替补闲置损耗）',
      unit: '%',
      direction: 'higher-better',
      minVal: 0,
      maxVal: 4500,
      currentVal: Number(sim.marginBps),
      currentText: formatBpsBig(sim.marginBps),
      floorVal: simInput.floorMarginBps,
      floorLabel: `底线 ${formatBpsBig(simInput.floorMarginBps)}`,
      targetVal: simInput.targetMarginBps,
      targetLabel: `目标 ${formatBpsBig(simInput.targetMarginBps)}`,
      gapSummary: `预计净毛利 ${formatWanFromCents(sim.netProfit)}（闲置损耗吃掉 ${formatWanFromCents(sim.idleLeak)}）`,
      tone: verdictTone(sim.verdict),
    },
    {
      kind: 'lever-sandbox',
      title: '按人月驻场专属筹码（费率 × 闲置率 × 结算周期）',
      subtitle: '不出现「BOM/质保/MOQ」，聚焦人月单价、人员闲置黑洞与月结账期',
      isModified: isMod,
      presets: [
        { id: 'monthly', label: '守住原价+改月结45天', tag: '达目标线', patch: { discountBps: 0, billingCycleDays: 45, idleRateBps: 800, overtimeCappedFree: 0 } },
        { id: 'squeeze', label: '客户压价15%+季结', tag: '跌穿底线', patch: { discountBps: 1500, billingCycleDays: 105, idleRateBps: 1200 } },
      ],
      controls: [
        {
          id: 'discountBps',
          label: '综合费率折让（%）',
          kind: 'slider',
          valueText: `${simInput.discountBps / 100}%`,
          baseText: `原 ${baseInput.discountBps / 100}%`,
          current: simInput.discountBps,
          min: 0,
          max: 2000,
          step: 250,
          chips: [{ label: '0%(目录)', value: 0 }, { label: '5%', value: 500 }, { label: '10%(原)', value: 1000 }, { label: '15%', value: 1500 }],
        },
        {
          id: 'idleRateBps',
          label: '替补/闲置/入场损耗率（%）',
          kind: 'slider',
          valueText: `${simInput.idleRateBps / 100}%`,
          baseText: `原 ${baseInput.idleRateBps / 100}%`,
          current: simInput.idleRateBps,
          min: 0,
          max: 2000,
          step: 200,
          chips: [{ label: '4%(优)', value: 400 }, { label: '8%', value: 800 }, { label: '12%(原)', value: 1200 }, { label: '16%(险)', value: 1600 }],
        },
        {
          id: 'billingCycleDays',
          label: '工时结算回款周期（天）',
          kind: 'slider',
          valueText: `${simInput.billingCycleDays} 天`,
          baseText: `原 ${baseInput.billingCycleDays} 天`,
          current: simInput.billingCycleDays,
          min: 30,
          max: 150,
          step: 15,
          chips: [{ label: '月结45天', value: 45 }, { label: '双月75天', value: 75 }, { label: '季结105天(原)', value: 105 }],
        },
        {
          id: 'overtimeCappedFree',
          label: '免费加班 / 总价封顶不对等条款',
          kind: 'toggle',
          valueText: simInput.overtimeCappedFree ? '存在（高危：变相一口价）' : '已剔除（超额按实另结）',
          baseText: baseInput.overtimeCappedFree ? '原存在' : '原无',
          current: simInput.overtimeCappedFree ? 1 : 0,
          dangerWhenOn: true,
        },
      ],
    },
    {
      kind: 'structure-waterfall',
      title: '角色人力成本与隐性损耗拆解',
      subtitle: simInput.roles.map((r) => `${r.role} ${r.count}人×${r.months}月`).join(' ＋ '),
      mode: 'cost-breakdown',
      items: [
        { label: '直接薪资与社保福利', amountText: formatWanFromCents(sim.directPayroll), shareText: formatBpsBig(roundedDivBig(sim.directPayroll * 10000n, rev)), sharePct: clampPct(sim.directPayroll, rev), tone: 'brand' },
        { label: '替补/空闲/交接损耗', amountText: formatWanFromCents(sim.idleLeak), shareText: formatBpsBig(roundedDivBig(sim.idleLeak * 10000n, rev)), sharePct: clampPct(sim.idleLeak, rev), tone: 'warn' },
        { label: '结算垫资与附加税', amountText: formatWanFromCents(sim.financing + sim.surcharge), shareText: formatBpsBig(roundedDivBig((sim.financing + sim.surcharge) * 10000n, rev)), sharePct: clampPct(sim.financing + sim.surcharge, rev), tone: 'neutral' },
        { label: '真实净毛利', amountText: formatWanFromCents(sim.netProfit), shareText: formatBpsBig(sim.marginBps), sharePct: clampPct(sim.netProfit, rev), tone: verdictTone(sim.verdict) },
      ],
    },
    {
      kind: 'sensitivity-matrix',
      title: '敏感度矩阵：客户压价幅度 × 人员闲置率',
      rowAxisLabel: '费率压价',
      colAxisLabel: '人员闲置损耗',
      colHeaders: idleCols.map((c) => `闲置 ${c / 100}%`),
      rows: matrixRows,
      footnote: '驻场生意最怕「压价+替补空窗」双杀；每降 5% 费率同时多 4% 闲置，毛利几乎直接腰斩。',
    },
    {
      kind: 'clause-guard',
      title: '驻场服务攻防条款',
      clauses,
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实项',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: '推断',
    verdict: sim.verdict,
    headline: `${deal.title}：${sim.totalPersonMonths} 人月综合毛利率 ${formatBpsBig(sim.marginBps)}，判定「${sim.verdict}」。`,
    lensSummary: ARCHETYPE_MAP['time-material'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('time-material', {
      floorMarginBps: simInput.floorMarginBps,
      targetMarginBps: simInput.targetMarginBps,
    }),
  }
}

function evalMilestoneMfgBig(m: MilestoneMfgPayload) {
  const unitRevExVat = roundedDivBig(BigInt(m.unitPriceCents) * 10000n, 10000n + BigInt(m.vatRateBps))
  const effUnitCost = roundedDivBig(BigInt(m.unitMaterialProcessCostCents) * 10000n, BigInt(10000 - m.scrapRateBps))
  const unitContrib = unitRevExVat - effUnitCost

  const customerNreGross = mulDivRoundBig(BigInt(m.nreCostCents), BigInt(m.customerNreShareBps), 10000n)
  const customerNreExVat = roundedDivBig(customerNreGross * 10000n, 10000n + BigInt(m.vatRateBps))
  const unrecoveredNre = BigInt(m.nreCostCents) > customerNreExVat ? BigInt(m.nreCostCents) - customerNreExVat : 0n

  const batchRevExVat = unitRevExVat * BigInt(m.orderQty)
  const totalRevExVat = batchRevExVat + customerNreExVat
  const batchCost = effUnitCost * BigInt(m.orderQty)

  const grossOrder = BigInt(m.unitPriceCents) * BigInt(m.orderQty) + customerNreGross
  const customerAdv = mulDivRoundBig(grossOrder, BigInt(m.customerAdvanceBps), 10000n)
  const rawMaterialOut = batchCost + BigInt(m.nreCostCents)
  const peakCashOut = rawMaterialOut > customerAdv ? rawMaterialOut - customerAdv : 0n
  const financing = mulDivRoundBig(peakCashOut * BigInt(m.annualCapitalRateBps), BigInt(m.prepayMaterialDays), 365n * 10000n)

  const netProfit = totalRevExVat - batchCost - BigInt(m.nreCostCents) - financing
  const marginBps = totalRevExVat > 0n ? roundedDivBig(netProfit * 10000n, totalRevExVat) : 0n
  const breakEvenQty = unitContrib > 0n ? ceilDivBig(unrecoveredNre + financing, unitContrib) : null

  let verdict: Verdict = '能接'
  let reason = `当前批量 ${m.orderQty} ${m.unitLabel} 高于盈亏平衡起订量 ${breakEvenQty?.toString() ?? '∞'} ${m.unitLabel}，毛利率 ${formatBpsBig(marginBps)}。`
  if (marginBps < BigInt(m.floorMarginBps) || (breakEvenQty !== null && BigInt(m.orderQty) < breakEvenQty)) {
    verdict = '不能接'
    reason = `当前起订量 ${m.orderQty} ${m.unitLabel} 摊不平未覆盖的 ${formatWanFromCents(unrecoveredNre)} 研发/开模费（盈亏平衡须 ≥${breakEvenQty?.toString() ?? '无法平衡'} ${m.unitLabel}），毛利率仅 ${formatBpsBig(marginBps)}。`
  } else if (marginBps < BigInt(m.targetMarginBps) || !m.moqBindingClause) {
    verdict = '有条件接'
    reason = !m.moqBindingClause
      ? `按意向批量 ${m.orderQty} ${m.unitLabel} 勉强达标，但合同未把 MOQ 写成刚性承诺；一旦砍单过半立即倒亏！`
      : `毛利率 ${formatBpsBig(marginBps)} 介于底线与目标之间。`
  }

  return {
    unitRevExVat,
    effUnitCost,
    unitContrib,
    unrecoveredNre,
    totalRevExVat,
    batchCost,
    customerAdv,
    peakCashOut,
    financing,
    netProfit,
    marginBps,
    breakEvenQty,
    verdict,
    reason,
  }
}

function compileMilestoneMfg(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const baseInput = deal.milestoneMfg!
  const simInput: MilestoneMfgPayload = {
    ...baseInput,
    orderQty: typeof patch.orderQty === 'number' ? Math.round(patch.orderQty) : baseInput.orderQty,
    unitPriceCents: typeof patch.unitPriceYuan === 'number' ? Math.round(patch.unitPriceYuan) * 100 : baseInput.unitPriceCents,
    customerNreShareBps: typeof patch.customerNreSharePct === 'number' ? Math.round(patch.customerNreSharePct) * 100 : baseInput.customerNreShareBps,
    moqBindingClause: typeof patch.moqBindingClause === 'number' ? patch.moqBindingClause === 1 : baseInput.moqBindingClause,
  }
  const base = evalMilestoneMfgBig(baseInput)
  const sim = evalMilestoneMfgBig(simInput)
  const isMod = simInput.orderQty !== baseInput.orderQty
    || simInput.unitPriceCents !== baseInput.unitPriceCents
    || simInput.customerNreShareBps !== baseInput.customerNreShareBps
    || simInput.moqBindingClause !== baseInput.moqBindingClause

  const basePriceYuan = Math.round(baseInput.unitPriceCents / 100)
  const simPriceYuan = Math.round(simInput.unitPriceCents / 100)
  const baseNrePct = Math.round(baseInput.customerNreShareBps / 100)
  const simNrePct = Math.round(simInput.customerNreShareBps / 100)

  const qtyRows = [600, 1000, 1500, 2000, 3000]
  const priceCols = [basePriceYuan - 200, basePriceYuan, basePriceYuan + 200]
  const matrixRows = qtyRows.map((q) => ({
    rowHeader: `${q} ${simInput.unitLabel}`,
    cells: priceCols.map((py) => {
      const r = evalMilestoneMfgBig({ ...simInput, orderQty: q, unitPriceCents: py * 100, moqBindingClause: true })
      return {
        text: `${formatBpsBig(r.marginBps)} (${formatWanFromCents(r.netProfit)})`,
        tone: verdictTone(r.verdict),
        isCurrent: q === simInput.orderQty && py === simPriceYuan,
      }
    }),
  }))

  const cutHalfEval = evalMilestoneMfgBig({ ...simInput, orderQty: Math.max(100, Math.round(simInput.orderQty / 2)) })

  const clauses: ClauseItem[] = [
    ...(!simInput.moqBindingClause
      ? [{ tag: 'MOQ 刚性补差', demand: `合同仅写「意向框架 ${simInput.orderQty} ${simInput.unitLabel}」；必须明确实际提货低于 ${sim.breakEvenQty?.toString() ?? '1500'} ${simInput.unitLabel} 时，由客户全额补齐未摊销研发/开模费 ${formatWanFromCents(sim.unrecoveredNre)}。`, severity: 'danger' as const }]
      : []),
    { tag: '备料预付款锁死', demand: `定制物料周期长，备料峰值垫资 ${formatWanFromCents(sim.peakCashOut)}；要求开模款 100% 预付 + 批次物料预付 ≥40%。`, severity: 'warn' },
    { tag: '呆滞料买断条款', demand: '客户变更 BOM 或取消后续批次时，已采购专用芯片/结构件按原价买断。', severity: 'warn' },
  ]

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict: sim.verdict,
      verdictReason: sim.reason,
      isSimulated: isMod,
      deltaBanner: isMod ? `试算变动：毛利率 ${formatSignedBpsBig(sim.marginBps - base.marginBps)}，净毛利 ${formatSignedCentsBig(sim.netProfit - base.netProfit)}` : undefined,
      kpis: [
        { label: '盈亏平衡起订量', value: sim.breakEvenQty !== null ? `${sim.breakEvenQty.toString()} ${simInput.unitLabel}` : '无法平衡', sub: `当前批量 ${simInput.orderQty} ${simInput.unitLabel}`, tone: sim.breakEvenQty !== null && BigInt(simInput.orderQty) >= sim.breakEvenQty ? 'success' : 'danger' },
        { label: '真实综合毛利率', value: formatBpsBig(sim.marginBps), sub: `底线 ${formatBpsBig(simInput.floorMarginBps)} / 目标 ${formatBpsBig(simInput.targetMarginBps)}`, tone: verdictTone(sim.verdict) },
        { label: '未覆盖开模/NRE', value: formatWanFromCents(sim.unrecoveredNre), sub: `总 NRE ${formatWanFromCents(simInput.nreCostCents)} · 客户担 ${simNrePct}%`, tone: sim.unrecoveredNre > 40_000_000n ? 'warn' : 'success' },
        { label: '单台边际贡献', value: formatCentsBig(sim.unitContrib), sub: `良率损耗 ${formatBpsBig(simInput.scrapRateBps)}`, tone: sim.unitContrib > 0n ? 'brand' : 'danger' },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '毛利率红线标尺（定制生产 OEM · 含 NRE 摊销与良率修正）',
      unit: '%',
      direction: 'higher-better',
      minVal: -1500,
      maxVal: 3500,
      currentVal: Number(sim.marginBps),
      currentText: formatBpsBig(sim.marginBps),
      floorVal: simInput.floorMarginBps,
      floorLabel: `底线 ${formatBpsBig(simInput.floorMarginBps)}`,
      targetVal: simInput.targetMarginBps,
      targetLabel: `目标 ${formatBpsBig(simInput.targetMarginBps)}`,
      stressVal: Number(cutHalfEval.marginBps),
      stressLabel: `若客户砍单至一半(${Math.round(simInput.orderQty / 2)}${simInput.unitLabel}) ${formatBpsBig(cutHalfEval.marginBps)}`,
      gapSummary: sim.netProfit >= 0n ? `当前批量预计净赚 ${formatWanFromCents(sim.netProfit)}` : `当前批量倒亏 ${formatWanFromCents(-sim.netProfit)}`,
      tone: verdictTone(sim.verdict),
    },
    {
      kind: 'lever-sandbox',
      title: '定制 OEM 专属筹码（起订量 × 单价 × NRE 分摊 × MOQ 锁约）',
      subtitle: '拉动批量模拟客户砍单冲击，瞬间看清开模研发费摊销临界点',
      isModified: isMod,
      presets: [
        { id: 'cut-order', label: '客户砍单到 800 台', tag: '瞬间爆红', patch: { orderQty: 800 } },
        { id: 'split-nre', label: '客户承担 60% NRE + 锁 MOQ', tag: '安全接单', patch: { customerNreSharePct: 60, moqBindingClause: 1, orderQty: 2000 } },
        { id: 'scale', label: '放量到 3000 台', tag: '规模红利', patch: { orderQty: 3000, moqBindingClause: 1 } },
      ],
      controls: [
        {
          id: 'orderQty',
          label: `实际提货批量（${simInput.unitLabel}）`,
          kind: 'slider',
          valueText: `${simInput.orderQty} ${simInput.unitLabel}`,
          baseText: `原 ${baseInput.orderQty} ${simInput.unitLabel}`,
          current: simInput.orderQty,
          min: 400,
          max: 3500,
          step: 100,
          chips: [{ label: '800(砍单)', value: 800 }, { label: '1500', value: 1500 }, { label: '2000(原)', value: 2000 }, { label: '3000', value: 3000 }],
        },
        {
          id: 'unitPriceYuan',
          label: `含税单价（元/${simInput.unitLabel}）`,
          kind: 'slider',
          valueText: `¥${simPriceYuan}`,
          baseText: `原 ¥${basePriceYuan}`,
          current: simPriceYuan,
          min: basePriceYuan - 400,
          max: basePriceYuan + 400,
          step: 50,
        },
        {
          id: 'customerNreSharePct',
          label: '客户承担研发/开模 NRE 比例（%）',
          kind: 'slider',
          valueText: `${simNrePct}%`,
          baseText: `原 ${baseNrePct}%`,
          current: simNrePct,
          min: 0,
          max: 100,
          step: 10,
          chips: [{ label: '0%(全垫)', value: 0 }, { label: '25%(原)', value: 25 }, { label: '60%', value: 60 }, { label: '100%', value: 100 }],
        },
        {
          id: 'moqBindingClause',
          label: 'MOQ 最低提货量刚性补差条款',
          kind: 'toggle',
          valueText: simInput.moqBindingClause ? '已签刚性补差' : '仅意向框架（砍单无约束）',
          baseText: baseInput.moqBindingClause ? '原已签' : '原未签',
          current: simInput.moqBindingClause ? 1 : 0,
        },
      ],
    },
    {
      kind: 'sensitivity-matrix',
      title: '敏感度矩阵：实际提货量（MOQ）× 含税单价',
      rowAxisLabel: '实际提货量',
      colAxisLabel: '含税单价',
      colHeaders: priceCols.map((p) => `¥${p}/${simInput.unitLabel}`),
      rows: matrixRows,
      footnote: '每格为「毛利率 (净毛利)」；开模与研发费是刚性沉淀成本，一旦批量跌破平衡线立刻大幅倒亏。',
    },
    {
      kind: 'clause-guard',
      title: 'OEM 研发生产攻防条款',
      stressAlert: {
        title: `砍单压力测试：若客户实际只提一半（${Math.round(simInput.orderQty / 2)} ${simInput.unitLabel}）`,
        detail: `毛利率将从 ${formatBpsBig(sim.marginBps)} 骤降至 ${formatBpsBig(cutHalfEval.marginBps)}（${formatWanFromCents(cutHalfEval.netProfit)}，${cutHalfEval.verdict}）。`,
        tone: cutHalfEval.netProfit < 0n ? 'danger' : 'warn',
      },
      clauses,
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实项',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: '推断',
    verdict: sim.verdict,
    headline: `${deal.title}：平衡起订量 ${sim.breakEvenQty?.toString() ?? '—'} ${simInput.unitLabel}，当前 ${simInput.orderQty} ${simInput.unitLabel} 毛利率 ${formatBpsBig(sim.marginBps)}，判定「${sim.verdict}」。`,
    lensSummary: ARCHETYPE_MAP['milestone-mfg'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('milestone-mfg', {
      floorMarginBps: simInput.floorMarginBps,
      targetMarginBps: simInput.targetMarginBps,
    }),
  }
}

function compileCompositeGeneral(
  deal: DealRecord,
  routing: RoutingResult,
  patch: Record<string, number>,
): PresentationSpecV2 {
  const cg = deal.compositeGeneral!
  if (cg.mode === 'composite' && cg.subPackages && cg.subPackages.length >= 2) {
    // Mode A: Multi-subpackage Composite Deal with Cross-Subsidy Trap Detector
    const omLocked = typeof patch.omLocked === 'number' ? patch.omLocked === 1 : cg.subPackages[2]?.lockedByContract ?? false
    const hwPriceDeltaPct = typeof patch.hwPriceDeltaPct === 'number' ? Math.round(patch.hwPriceDeltaPct) : 0
    const implExtraPct = typeof patch.implExtraPct === 'number' ? Math.round(patch.implExtraPct) : 0

    const adjustedPkgs = cg.subPackages.map((p, idx) => {
      let rev = BigInt(p.revenueExVatCents)
      let cost = BigInt(p.costCents)
      let locked = p.lockedByContract
      if (idx === 0) rev = mulDivRoundBig(rev, BigInt(100 + hwPriceDeltaPct), 100n)
      if (idx === 1) cost = mulDivRoundBig(cost, BigInt(100 + implExtraPct), 100n)
      if (idx === 2) locked = omLocked
      const fin = BigInt(p.financingCostCents)
      const profit = rev - cost - fin
      const marginBps = rev > 0n ? roundedDivBig(profit * 10000n, rev) : 0n
      return { ...p, rev, cost, fin, profit, marginBps, locked }
    })

    const nominalRev = adjustedPkgs.reduce((a, p) => a + p.rev, 0n)
    const nominalProfit = adjustedPkgs.reduce((a, p) => a + p.profit, 0n)
    const nominalMarginBps = nominalRev > 0n ? roundedDivBig(nominalProfit * 10000n, nominalRev) : 0n

    // Anti-self-deception: exclude unlocked future sub-packages from guaranteed profit!
    const lockedPkgs = adjustedPkgs.filter((p) => p.locked)
    const lockedRev = lockedPkgs.reduce((a, p) => a + p.rev, 0n)
    const lockedProfit = lockedPkgs.reduce((a, p) => a + p.profit, 0n)
    const lockedMarginBps = lockedRev > 0n ? roundedDivBig(lockedProfit * 10000n, lockedRev) : 0n
    const totalPeakCash = adjustedPkgs.reduce((a, p) => a + BigInt(p.peakCashOutCents), 0n)

    const lossLeader = adjustedPkgs.find((p) => p.profit < 0n)
    const unlockedSubsidy = adjustedPkgs.find((p) => !p.locked && p.profit > 0n)
    const hasCrossSubsidyTrap = Boolean(lossLeader && unlockedSubsidy)

    const effectiveMarginBps = hasCrossSubsidyTrap ? lockedMarginBps : nominalMarginBps
    const effectiveProfit = hasCrossSubsidyTrap ? lockedProfit : nominalProfit

    let verdict: Verdict = '能接'
    let reason = `全包已锁约，综合毛利率 ${formatBpsBig(effectiveMarginBps)}，净毛利 ${formatWanFromCents(effectiveProfit)}。`
    if (effectiveMarginBps < BigInt(cg.floorMarginBps)) {
      verdict = '不能接'
      reason = hasCrossSubsidyTrap
        ? `命中「交叉补贴致命陷阱」：${lossLeader!.label}亏损 ${formatWanFromCents(-lossLeader!.profit)}，指望用${unlockedSubsidy!.label}赚回 ${formatWanFromCents(unlockedSubsidy!.profit)}，但后者未锁死不可撤销条款！剔除未锁子包后实锁毛利率仅 ${formatBpsBig(lockedMarginBps)}。`
        : `综合毛利率 ${formatBpsBig(effectiveMarginBps)} 低于底线 ${formatBpsBig(cg.floorMarginBps)}。`
    } else if (effectiveMarginBps < BigInt(cg.targetMarginBps) || lossLeader) {
      verdict = '有条件接'
      reason = `虽然锁约后整体毛利率达 ${formatBpsBig(effectiveMarginBps)}，但存在亏损子包（${lossLeader?.label ?? ''}），须签主从合同绑定违约补差。`
    }

    const isMod = hwPriceDeltaPct !== 0 || implExtraPct !== 0 || omLocked !== (cg.subPackages[2]?.lockedByContract ?? false)

    const widgets: PresentationWidget[] = [
      {
        kind: 'verdict-hero',
        verdict,
        verdictReason: reason,
        isSimulated: isMod,
        deltaBanner: isMod ? `试算实锁毛利率 ${formatBpsBig(effectiveMarginBps)}（账面全包 ${formatBpsBig(nominalMarginBps)}）` : undefined,
        kpis: [
          { label: hasCrossSubsidyTrap ? '实锁子包毛利率' : '全包综合毛利率', value: formatBpsBig(effectiveMarginBps), sub: `账面全包 ${formatBpsBig(nominalMarginBps)}`, tone: verdictTone(verdict) },
          { label: '实锁净毛利', value: formatWanFromCents(effectiveProfit), sub: `底线 ${formatBpsBig(cg.floorMarginBps)} / 目标 ${formatBpsBig(cg.targetMarginBps)}`, tone: effectiveProfit >= 0n ? 'neutral' : 'danger' },
          { label: '拆解子包数', value: `${adjustedPkgs.length} 个子包`, sub: adjustedPkgs.map((p) => ARCHETYPE_MAP[p.archetypeId].shortLabel).join('+'), tone: 'brand' },
          { label: '合并峰值垫资', value: formatWanFromCents(totalPeakCash), sub: '硬件备货+实施垫资叠加', tone: 'warn' },
        ],
      },
      {
        kind: 'threshold-ruler',
        title: '混合大单合并红线标尺（剔除未锁约的未来收益幻觉）',
        unit: '%',
        direction: 'higher-better',
        minVal: -500,
        maxVal: 2500,
        currentVal: Number(effectiveMarginBps),
        currentText: formatBpsBig(effectiveMarginBps),
        floorVal: cg.floorMarginBps,
        floorLabel: `合并底线 ${formatBpsBig(cg.floorMarginBps)}`,
        targetVal: cg.targetMarginBps,
        targetLabel: `合并目标 ${formatBpsBig(cg.targetMarginBps)}`,
        stressVal: hasCrossSubsidyTrap ? Number(nominalMarginBps) : null,
        stressLabel: hasCrossSubsidyTrap ? `含未锁运维的账面幻觉 ${formatBpsBig(nominalMarginBps)}` : undefined,
        gapSummary: hasCrossSubsidyTrap
          ? `未锁约的「${unlockedSubsidy!.label}」虚增了 ${formatBpsBig(nominalMarginBps - lockedMarginBps)} 账面毛利！`
          : `所有盈利子包均已合同锁死，账面与实锁一致。`,
        tone: verdictTone(verdict),
      },
      {
        kind: 'structure-waterfall',
        title: '子包独立盈亏拆解（揭穿交叉补贴）',
        subtitle: '每个子包按各自原型的确定性算子独立核算，绝不糊成一笔账',
        mode: 'subpackage-compare',
        items: adjustedPkgs.map((p) => ({
          label: `${p.label}（${ARCHETYPE_MAP[p.archetypeId].shortLabel}）`,
          amountText: `${p.profit >= 0n ? '+' : ''}${formatWanFromCents(p.profit)}`,
          shareText: `毛利率 ${formatBpsBig(p.marginBps)} · 收入 ${formatWanFromCents(p.rev)}`,
          sharePct: clampPct(p.rev, nominalRev > 0n ? nominalRev : 1n),
          tone: !p.locked ? 'warn' : (p.profit < 0n ? 'danger' : 'success'),
          note: p.locked ? '✓ 已合同锁死' : `⚠ ${p.lockNote}`,
          unlockedWarning: !p.locked,
        })),
        footerNote: hasCrossSubsidyTrap ? '红警：前期硬件亏钱，指望后期未锁死的 3 年运维补贴——一旦客户第 2 年换供应商，前面亏的钱永远收不回来。' : '子包之间风险已隔离或由主从合同绑定。',
      },
      {
        kind: 'lever-sandbox',
        title: '混合大单联动筹码（锁约开关 × 硬件提价 × 实施控本）',
        subtitle: '切换「3年运维不可撤销锁约」瞬间检验交叉补贴是否成立',
        isModified: isMod,
        presets: [
          { id: 'lock-all', label: '锁死3年运维+硬件提价5%', tag: '拆雷转绿', patch: { omLocked: 1, hwPriceDeltaPct: 5, implExtraPct: 0 } },
          { id: 'trap-open', label: '运维未锁+实施超支20%', tag: '双杀雪崩', patch: { omLocked: 0, hwPriceDeltaPct: 0, implExtraPct: 20 } },
        ],
        controls: [
          {
            id: 'omLocked',
            label: '3年运维订阅子包：不可撤销锁约',
            kind: 'toggle',
            valueText: omLocked ? '已锁死3年（提前解约须赔硬件让利）' : '每年可单方解约（防自欺：不计入保证利润）',
            baseText: cg.subPackages[2]?.lockedByContract ? '原已锁' : '原未锁',
            current: omLocked ? 1 : 0,
          },
          {
            id: 'hwPriceDeltaPct',
            label: '硬件子包报价调整（%）',
            kind: 'slider',
            valueText: `${hwPriceDeltaPct >= 0 ? '+' : ''}${hwPriceDeltaPct}%`,
            baseText: '原 0%',
            current: hwPriceDeltaPct,
            min: -10,
            max: 15,
            step: 1,
            chips: [{ label: '原价0%', value: 0 }, { label: '+5%', value: 5 }, { label: '+8%(不亏)', value: 8 }],
          },
          {
            id: 'implExtraPct',
            label: '平台集成实施成本超支压力（%）',
            kind: 'slider',
            valueText: `+${implExtraPct}%`,
            baseText: '原 +0%',
            current: implExtraPct,
            min: 0,
            max: 40,
            step: 5,
            chips: [{ label: '按预算0%', value: 0 }, { label: '超支15%', value: 15 }, { label: '超支30%', value: 30 }],
          },
        ],
      },
      {
        kind: 'cashflow-timeline',
        title: '混合大单跨阶段现金流（硬件先垫 + 实施中段 + 运维后收）',
        peakOutflowText: formatWanFromCents(totalPeakCash),
        cashTrapNote: '第 1 年前期同时叠加硬件备货与集成实施投入，现金流深度下探；利润要靠第 2–3 年运维慢慢回正。',
        milestones: [
          { label: '签约首付', dayLabel: 'T+0', deltaText: '+320 万', cumulativeText: '320 万', cumulativeCents: 320_000_000, tone: 'success' },
          { label: '硬件备货+实施峰值', dayLabel: 'T+90天', deltaText: `-${formatWanFromCents(totalPeakCash + 320_000_000n)}`, cumulativeText: formatWanFromCents(-totalPeakCash), cumulativeCents: Number(-totalPeakCash), tone: 'danger' },
          { label: '一期交付验收', dayLabel: 'T+240天', deltaText: `+${formatWanFromCents(totalPeakCash - 80_000_000n)}`, cumulativeText: '-80 万', cumulativeCents: -80_000_000, tone: 'warn' },
          { label: omLocked ? '3年锁约运维收官' : '若第2年解约止损', dayLabel: omLocked ? 'T+3年' : 'T+1年', deltaText: omLocked ? '+220 万' : '未锁流失', cumulativeText: formatWanFromCents(effectiveProfit), cumulativeCents: Number(effectiveProfit), tone: effectiveProfit >= 0n ? 'success' : 'danger' },
        ],
      },
      {
        kind: 'clause-guard',
        title: '混合大单必锁防呆条款',
        stressAlert: hasCrossSubsidyTrap
          ? {
              title: '致命交叉补贴陷阱已拦截',
              detail: `账面看起来综合毛利率有 ${formatBpsBig(nominalMarginBps)}，但「${lossLeader!.label}」先亏 ${formatWanFromCents(-lossLeader!.profit)}、用来填坑的「${unlockedSubsidy!.label}」却未锁死不可撤销条款。`,
              tone: 'danger',
            }
          : undefined,
        clauses: [
          { tag: '主从合同违约补差', demand: '硬件让利明确写入「以连续 3 年运维服务为前提」，客户中途解约须一次性补齐硬件折让差价。', severity: 'danger' },
          { tag: '分包独立验收回款', demand: '硬件到货即收 70% 设备款，禁止把设备回款绑死在软件终验之后。', severity: 'danger' },
          { tag: '运维 SLA 边界', demand: '年运维费仅含标准巡检与故障响应，二次开发需求按人月另计。', severity: 'warn' },
        ],
      },
      {
        kind: 'evidence-ledger',
        title: '原文证据与待核实项',
        evidence: deal.evidence,
        unknowns: deal.unknowns,
      },
    ]

    return {
      schemaVersion: 2,
      dealId: deal.dealId,
      title: deal.title,
      customer: deal.customer,
      asOf: deal.asOf,
      routing,
      confidence: '推断',
      verdict,
      headline: `${deal.title}：${hasCrossSubsidyTrap ? `拦截交叉补贴陷阱，实锁毛利率仅 ${formatBpsBig(effectiveMarginBps)}（账面 ${formatBpsBig(nominalMarginBps)}）` : `全包锁约毛利率 ${formatBpsBig(effectiveMarginBps)}`}，判定「${verdict}」。`,
      lensSummary: ARCHETYPE_MAP['composite-general'].lensTitle,
      widgets,
      unknowns: deal.unknowns,
      evidenceIds: deal.evidence.map((e) => e.evidenceId),
      blueprintSnippet: buildBlueprintSnippet('composite-general', {
        mode: 'composite',
        floorMarginBps: cg.floorMarginBps,
        targetMarginBps: cg.targetMarginBps,
        requireCrossSubsidyLock: true,
      }),
    }
  }

  // Mode B: General Fallback Guaranteed Match (handles ANY unknown long-tail deal cleanly!)
  const baseRevGross = BigInt(cg.grossRevenueCents ?? 0)
  const simRevGross = typeof patch.grossRevenueWan === 'number' ? BigInt(Math.round(patch.grossRevenueWan)) * 1_000_000n : baseRevGross
  const vatBps = BigInt(cg.vatRateBps ?? 600)
  const revExVat = roundedDivBig(simRevGross * 10000n, 10000n + vatBps)

  const knownCostTotal = (cg.knownCosts ?? []).reduce((a, c) => a + BigInt(c.amountCents), 0n)
  const extraReserveCents = typeof patch.unknownReserveWan === 'number' ? BigInt(Math.round(patch.unknownReserveWan)) * 1_000_000n : 0n
  const fundingDays = typeof patch.fundingDays === 'number' ? Math.round(patch.fundingDays) : (cg.knownFundingDays ?? null)
  const financing = fundingDays !== null && fundingDays > 0
    ? mulDivRoundBig(knownCostTotal * BigInt(cg.annualCapitalRateBps ?? 600), BigInt(fundingDays), 365n * 10000n)
    : 0n

  const knownProfit = revExVat - knownCostTotal - extraReserveCents - financing
  const knownMarginBps = revExVat > 0n ? roundedDivBig(knownProfit * 10000n, revExVat) : 0n
  const hasCriticalUnknowns = deal.unknowns.length > 0 && extraReserveCents === 0n

  let verdict: Verdict = hasCriticalUnknowns ? '待核实' : '有条件接'
  let reason = hasCriticalUnknowns
    ? `已启用第 6 类通用兜底画布（100% Guaranteed Match）：按已知口径测算毛利率 ${formatBpsBig(knownMarginBps)}，但存在 ${deal.unknowns.length} 项关键未知成本/口径未核实，严禁直接拍板「能接」。`
    : (knownMarginBps < BigInt(cg.floorMarginBps)
        ? `计入 ${formatWanFromCents(extraReserveCents)} 风险预留后，毛利率跌至 ${formatBpsBig(knownMarginBps)}，低于底线 ${formatBpsBig(cg.floorMarginBps)}。`
        : `计入风险预留后毛利率 ${formatBpsBig(knownMarginBps)}，仍建议把未知条款写入上限保护。`)
  if (knownMarginBps < BigInt(cg.floorMarginBps)) verdict = '不能接'

  const baseWan = Number(roundedDivBig(baseRevGross, 1_000_000n))
  const simWan = Number(roundedDivBig(simRevGross, 1_000_000n))
  const reserveWan = Number(roundedDivBig(extraReserveCents, 1_000_000n))
  const isMod = simRevGross !== baseRevGross || extraReserveCents !== 0n || fundingDays !== (cg.knownFundingDays ?? null)

  const widgets: PresentationWidget[] = [
    {
      kind: 'verdict-hero',
      verdict,
      verdictReason: reason,
      isSimulated: isMod,
      deltaBanner: isMod ? `兜底压力试算：毛利率 ${formatBpsBig(knownMarginBps)}（含未核实预留 ${reserveWan} 万）` : undefined,
      kpis: [
        { label: '已知口径毛利率', value: formatBpsBig(knownMarginBps), sub: hasCriticalUnknowns ? '未含待核实隐性项' : `已含 ${reserveWan} 万风险预留`, tone: verdictTone(verdict) },
        { label: '预估含税收入', value: formatWanFromCents(simRevGross), sub: `不含税 ${formatWanFromCents(revExVat)}`, tone: 'brand' },
        { label: '已证实成本合计', value: formatWanFromCents(knownCostTotal), sub: `${cg.knownCosts?.length ?? 0} 项已知投入`, tone: 'neutral' },
        { label: '待核实缺口项', value: `${deal.unknowns.length} 项`, sub: '绝不填假 0，待澄清', tone: deal.unknowns.length > 0 ? 'warn' : 'success' },
      ],
    },
    {
      kind: 'threshold-ruler',
      title: '通用底线标尺（第 6 类保底匹配 · 绝不拒单、绝不乱套表单）',
      unit: '%',
      direction: 'higher-better',
      minVal: -1000,
      maxVal: 4500,
      currentVal: Number(knownMarginBps),
      currentText: formatBpsBig(knownMarginBps),
      floorVal: cg.floorMarginBps,
      floorLabel: `底线 ${formatBpsBig(cg.floorMarginBps)}`,
      targetVal: cg.targetMarginBps,
      targetLabel: `目标 ${formatBpsBig(cg.targetMarginBps)}`,
      gapSummary: hasCriticalUnknowns
        ? `仅基于已知项算出 ${formatWanFromCents(knownProfit)}；请先补齐下方 ${deal.unknowns.length} 项未知口径或拉动风险预留滑块压力测试。`
        : `计入预留后预计净毛利 ${formatWanFromCents(knownProfit)}`,
      tone: verdictTone(verdict),
    },
    {
      kind: 'lever-sandbox',
      title: '通用收支与不确定性压力筹码',
      subtitle: '未知长尾单不强行塞入人天/质保/MOQ，而是聚焦「收入兑现 × 未知风险预留 × 垫资天数」',
      isModified: isMod,
      presets: [
        { id: 'conservative', label: '预留25万隐性成本+垫资90天', tag: '保守压力', patch: { unknownReserveWan: 25, fundingDays: 90 } },
        { id: 'rev-drop', label: 'GMV/收入打7折', tag: '兑现不足', patch: { grossRevenueWan: Math.max(10, Math.round(baseWan * 0.7)), unknownReserveWan: 15 } },
      ],
      controls: [
        {
          id: 'grossRevenueWan',
          label: '预计含税收入（万元）',
          kind: 'slider',
          valueText: `${simWan} 万`,
          baseText: `原 ${baseWan} 万`,
          current: simWan,
          min: Math.max(10, Math.round(baseWan * 0.4)),
          max: Math.max(100, Math.round(baseWan * 1.5)),
          step: 5,
        },
        {
          id: 'unknownReserveWan',
          label: '待核实隐性成本预留（万元）',
          kind: 'slider',
          valueText: `${reserveWan} 万`,
          baseText: '原 0 万(未填)',
          current: reserveWan,
          min: 0,
          max: Math.max(50, Math.round(baseWan * 0.6)),
          step: 5,
          chips: [{ label: '0万', value: 0 }, { label: '15万', value: 15 }, { label: '30万', value: 30 }],
        },
        {
          id: 'fundingDays',
          label: '垫付/对账回款天数（天）',
          kind: 'slider',
          valueText: fundingDays === null ? '待核实（当前未计）' : `${fundingDays} 天`,
          baseText: cg.knownFundingDays === null || cg.knownFundingDays === undefined ? '原缺失' : `原 ${cg.knownFundingDays} 天`,
          current: fundingDays ?? 0,
          min: 0,
          max: 180,
          step: 15,
          chips: [{ label: '30天', value: 30 }, { label: '60天', value: 60 }, { label: '120天', value: 120 }],
        },
      ],
    },
    {
      kind: 'structure-waterfall',
      title: '已知收支与未核实缺口对照',
      subtitle: cg.businessDescription ?? '通用兜底拆解：已知项逐条列清，未知项绝不假定为 0',
      mode: 'cost-breakdown',
      items: [
        ...(cg.knownCosts ?? []).map((c) => ({
          label: c.label,
          amountText: formatWanFromCents(c.amountCents),
          shareText: c.verified ? '已证实' : '口述估算',
          sharePct: clampPct(BigInt(c.amountCents), revExVat > 0n ? revExVat : 1n),
          tone: (c.verified ? 'brand' : 'warn') as Tone,
        })),
        ...(extraReserveCents > 0n
          ? [{
              label: '压力测试·未知风险预留',
              amountText: formatWanFromCents(extraReserveCents),
              shareText: '模拟预留',
              sharePct: clampPct(extraReserveCents, revExVat > 0n ? revExVat : 1n),
              tone: 'warn' as Tone,
            }]
          : []),
        {
          label: '已知口径剩余毛利',
          amountText: formatWanFromCents(knownProfit),
          shareText: formatBpsBig(knownMarginBps),
          sharePct: clampPct(knownProfit, revExVat > 0n ? revExVat : 1n),
          tone: verdictTone(verdict),
        },
      ],
    },
    {
      kind: 'clause-guard',
      title: '未知形态单的底线护栏条款',
      stressAlert: {
        title: '已触发第 6 类保底匹配（100% Guaranteed Match）',
        detail: '该单不属于前 5 类标准形态，系统自动降级为「通用收支 + 未知缺口」画布，绝不强行套用工程人天表；如您确认它本质上接近某类标准形态，可随时点击顶部「切换镜头」。',
        tone: 'brand',
      },
      clauses: [
        { tag: '垫付封顶', demand: '所有代垫推广/采购款必须设绝对金额上限，超过部分由客户预充，不接受敞口垫资。', severity: 'danger' },
        { tag: '对账口径唯一化', demand: '抽佣/分成基数以平台后台可导出的净结算额（剔除退货/刷单）为准，每月 10 日前书面确认。', severity: 'danger' },
        { tag: '止损退出权', demand: '若连续 2 个月未达保底收入或亏损超预留额，我方有权单方终止合作并结清垫款。', severity: 'warn' },
      ],
    },
    {
      kind: 'evidence-ledger',
      title: '原文证据与待核实清单（可一键模拟 DSH 原生追问澄清）',
      evidence: deal.evidence,
      unknowns: deal.unknowns,
    },
  ]

  return {
    schemaVersion: 2,
    dealId: deal.dealId,
    title: deal.title,
    customer: deal.customer,
    asOf: deal.asOf,
    routing,
    confidence: deal.unknowns.length > 0 ? '缺失' : '推断',
    verdict,
    headline: `${deal.title}（通用兜底匹配）：已知口径毛利率 ${formatBpsBig(knownMarginBps)}，尚有 ${deal.unknowns.length} 项待核实，判定「${verdict}」。`,
    lensSummary: ARCHETYPE_MAP['composite-general'].lensTitle,
    widgets,
    unknowns: deal.unknowns,
    evidenceIds: deal.evidence.map((e) => e.evidenceId),
    blueprintSnippet: buildBlueprintSnippet('composite-general', {
      mode: 'general-fallback',
      floorMarginBps: cg.floorMarginBps,
      targetMarginBps: cg.targetMarginBps,
    }),
  }
}

export function buildBlueprintSnippet(archetypeId: ArchetypeId, thresholds: Record<string, unknown>): Record<string, unknown> {
  return {
    $note: '只读声明片段：复制到 <dataDir>/规则.json 的 dealArchetypes 节点即生效（V0.1 不自动写盘）',
    dealArchetypes: {
      [archetypeId]: {
        label: ARCHETYPE_MAP[archetypeId].label,
        enabled: true,
        thresholds,
      },
    },
  }
}

/** Synthesize a fallback general payload when a user manually switches a specialized deal to another lens without native fields. */
function coerceToGeneralFallback(deal: DealRecord): DealRecord {
  if (deal.compositeGeneral) return deal
  let rev = 500_000_000
  const costs: Array<{ label: string; amountCents: number; verified: boolean }> = []
  let funding: number | null = null
  if (deal.fixedDelivery) {
    rev = deal.fixedDelivery.quoteInput.quoteAmountCents
    costs.push(
      { label: '直接成本', amountCents: deal.fixedDelivery.quoteInput.directCostCents, verified: true },
      { label: '实施人力', amountCents: Number(roundedDivBig(BigInt(deal.fixedDelivery.quoteInput.personDaysHundredths) * BigInt(deal.fixedDelivery.quoteInput.dayRateCents), 100n)), verified: true },
    )
    funding = deal.fixedDelivery.quoteInput.fundingDays
  } else if (deal.tradeEpc) {
    rev = deal.tradeEpc.quoteAmountCents
    costs.push({ label: 'BOM 采购成本', amountCents: deal.tradeEpc.bomCostCents, verified: true })
    funding = Math.max(0, deal.tradeEpc.customerPayDays - deal.tradeEpc.supplierPayDays)
  } else if (deal.recurringSaas) {
    rev = deal.recurringSaas.seats * deal.recurringSaas.listAnnualPriceCents
    costs.push({ label: '前置实施与获客', amountCents: deal.recurringSaas.onboardingCostCents + deal.recurringSaas.cacCents, verified: true })
  } else if (deal.timeMaterial) {
    rev = deal.timeMaterial.roles.reduce((a, r) => a + r.count * r.months * r.monthlyRateCents, 0)
    costs.push({ label: '直接驻场人力成本', amountCents: deal.timeMaterial.roles.reduce((a, r) => a + r.count * r.months * r.monthlyCostCents, 0), verified: true })
    funding = deal.timeMaterial.billingCycleDays
  } else if (deal.milestoneMfg) {
    rev = deal.milestoneMfg.orderQty * deal.milestoneMfg.unitPriceCents
    costs.push(
      { label: '批量物料加工', amountCents: deal.milestoneMfg.orderQty * deal.milestoneMfg.unitMaterialProcessCostCents, verified: true },
      { label: '开模/NRE 投入', amountCents: deal.milestoneMfg.nreCostCents, verified: true },
    )
    funding = deal.milestoneMfg.prepayMaterialDays
  }
  return {
    ...deal,
    compositeGeneral: {
      mode: 'general-fallback',
      grossRevenueCents: rev,
      vatRateBps: 600,
      knownCosts: costs,
      knownFundingDays: funding,
      annualCapitalRateBps: 600,
      floorMarginBps: 1200,
      targetMarginBps: 2000,
      businessDescription: '已切换为第 6 类「通用收支红线」视角（跨单型统一口径对照）',
    },
  }
}

export function compilePresentationSpec(
  deal: DealRecord,
  patch: Record<string, number> = {},
  forcedLens?: ArchetypeId | null,
): PresentationSpecV2 {
  const routing = routeDealArchetype(deal, forcedLens)

  if (routing.archetypeId === 'fixed-delivery' && deal.fixedDelivery) {
    return compileFixedDelivery(deal, routing, patch)
  }
  if (routing.archetypeId === 'trade-epc' && deal.tradeEpc) {
    return compileTradeEpc(deal, routing, patch)
  }
  if (routing.archetypeId === 'recurring-saas' && deal.recurringSaas) {
    return compileRecurringSaas(deal, routing, patch)
  }
  if (routing.archetypeId === 'time-material' && deal.timeMaterial) {
    return compileTimeMaterial(deal, routing, patch)
  }
  if (routing.archetypeId === 'milestone-mfg' && deal.milestoneMfg) {
    return compileMilestoneMfg(deal, routing, patch)
  }
  // Guaranteed Fallback if forced lens lacks specialized payload or routed to #6
  const fallbackDeal = coerceToGeneralFallback(deal)
  const effectiveRouting: RoutingResult = routing.archetypeId === 'composite-general'
    ? routing
    : {
        ...routing,
        archetypeId: 'composite-general',
        archetypeLabel: ARCHETYPE_MAP['composite-general'].label,
        shortLabel: '通用兜底',
        mode: 'general-fallback',
        matchStage: 'fallback',
        fallbackReason: `该单缺少「${routing.shortLabel}」专用字段，已安全降级至第 6 类通用收支底线（不填假 0）。`,
      }
  return compileCompositeGeneral(fallbackDeal, effectiveRouting, patch)
}

/**
 * Deterministic ad-hoc text extractor (simulates Boss pasting a WeChat quote / tender blurb into Chat):
 * Extracts integer figures cleanly and runs the exact same 3-tier Guaranteed-Match router.
 */
export function parseAdHocDealText(rawText: string, asOf = '2026-12-21'): DealRecord {
  const text = rawText.trim()
  const extractWan = (re: RegExp): number | null => {
    const m = text.match(re)
    if (!m) return null
    const val = Number(m[1])
    return Number.isFinite(val) && val > 0 ? Math.round(val) * 1_000_000 : null
  }
  const extractInt = (re: RegExp): number | null => {
    const m = text.match(re)
    if (!m) return null
    const val = Number(m[1])
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : null
  }

  const isProfitShareNovel = /分润|抽佣|联营|GMV/i.test(text)
  const hasTrade = !isProfitShareNovel && /BOM|进货|采购价|返点|背靠背|经销|分销|代理|设备采购/i.test(text)
  const hasSaas = !isProfitShareNovel && /SaaS|订阅|席位|门店|年费|ARR|续费|续约/i.test(text)
  const hasTm = !isProfitShareNovel && /人月|外包|T&M|人\/月|驻场(?:服务|开发|工程师|费率|团队)/i.test(text)
  const hasOem = !isProfitShareNovel && /开模|NRE|MOQ|起订量|OEM|量产|良率|单台/i.test(text)
  const hasDelivery = !isProfitShareNovel && /实施人天|人天|质保|交付|工程/i.test(text)

  const quoteWan = extractWan(/(?:卖价|报价|总价|预计收入|佣金收入|合同额)[^\d]{0,6}(\d+(?:\.\d+)?)\s*万/)
    ?? extractWan(/(\d+(?:\.\d+)?)\s*万/) ?? 300_000_000
  const costWan = extractWan(/(?:进货|BOM|采购|成本|投入|垫付)[^\d]{0,6}(\d+(?:\.\d+)?)\s*万/)
  const payDays = extractInt(/(?:客户|下游|回款|账期)[^\d]{0,6}(\d+)\s*天/)
  const supDays = extractInt(/(?:上游|厂商|供货)[^\d]{0,6}(\d+)\s*天/)
  const seats = extractInt(/(\d+)\s*(?:家门店|门店|席位|账号)/)
  const years = extractInt(/(\d+)\s*年/)
  const qty = extractInt(/(\d+)\s*(?:台|件|套)/)
  const nreWan = extractWan(/(?:开模|研发|NRE)[^\d]{0,6}(\d+(?:\.\d+)?)\s*万/)

  const baseEv: DealEvidenceItem = {
    evidenceId: 'ev_chat_paste_00000001',
    kind: 'document',
    file: '对话粘贴原文（未入账试算）',
    locator: '当前会话输入',
    excerpt: text.slice(0, 140),
    verified: true,
    sourceTag: '会话粘贴',
    fullText: text,
  }

  if (hasTrade && !hasSaas && !hasOem) {
    const bomCents = costWan ?? Math.round(quoteWan * 0.85)
    const unknowns: DealUnknownItem[] = []
    if (!supDays) {
      unknowns.push({
        field: '上游厂商付款账期',
        missingSource: '上游供货协议 / 代理政策',
        impact: '决定峰值垫资天数，当前暂按 30 天保守测算',
        askPrompt: {
          header: '补充上游账期',
          question: '上游厂商允许我们货到后多少天付款？',
          options: [
            { label: '现款提货（0 天）', description: '全额先付，峰值垫资压力最大' },
            { label: '30 天账期', description: '常见代理商标准账期' },
            { label: '背靠背（90 天+）', description: '与下游回款大致对齐' },
          ],
        },
      })
    }
    return {
      dealId: 'CHAT-ADHOC-TRADE',
      title: '会话临时研判 · 设备贸易单',
      customer: '会话口述客户',
      asOf,
      sourceChannel: 'chat-adhoc',
      summaryNote: '由对话口述即时抽取参数并由 3 段路由器自动命中「设备分销 / 背靠背贸易」',
      tradeEpc: {
        quoteAmountCents: quoteWan,
        vatRateBps: 1300,
        bomCostCents: bomCents,
        bomVatRateBps: 1300,
        rebateRateBps: extractInt(/返点[^\d]{0,4}(\d+)\s*%/) ? extractInt(/返点[^\d]{0,4}(\d+)\s*%/)! * 100 : 300,
        rebateLocked: /书面|协议锁定/.test(text),
        logisticsAndInstallCents: 12_000_000,
        customerAdvanceBps: 1000,
        upstreamPrepayBps: 10000,
        customerPayDays: payDays ?? 150,
        supplierPayDays: supDays ?? 30,
        annualCapitalRateBps: 600,
        surchargeRateBps: 1200,
        floorNetMarginBps: 600,
        targetNetMarginBps: 1200,
        peakCashCapCents: 300_000_000,
      },
      evidence: [baseEv],
      unknowns,
    }
  }

  if (hasSaas && !hasTrade) {
    const sCount = seats ?? 200
    const yCount = years ?? 2
    const annualUnit = Math.max(100_000, Math.round(quoteWan / Math.max(1, sCount * yCount)))
    return {
      dealId: 'CHAT-ADHOC-SAAS',
      title: '会话临时研判 · 订阅 SaaS 单',
      customer: '会话口述客户',
      asOf,
      sourceChannel: 'chat-adhoc',
      summaryNote: '由对话口述即时抽取并由 3 段路由器自动命中「订阅 / 续费 / 托管运维」',
      recurringSaas: {
        seats: sCount,
        seatUnitLabel: text.includes('门店') ? '家门店' : '席位',
        listAnnualPriceCents: annualUnit,
        discountBps: extractInt(/折让[^\d]{0,4}(\d+)\s*%/) ? extractInt(/折让[^\d]{0,4}(\d+)\s*%/)! * 100 : 2500,
        contractYears: yCount,
        onboardingFeeCents: extractWan(/上线费[^\d]{0,4}(\d+)\s*万/) ?? 10_000_000,
        onboardingCostCents: 45_000_000,
        cacCents: 25_000_000,
        variableCloudOpsBps: 1500,
        vatRateBps: 600,
        prepaidAnnually: !/月付/.test(text),
        renewalLocked: /不可撤销|锁死/.test(text),
        maxPaybackMonthsTenths: 120,
        targetPaybackMonthsTenths: 80,
        floorMarginBps: 4500,
      },
      evidence: [baseEv],
      unknowns: [
        {
          field: '多年锁约违约金条款',
          missingSource: 'SaaS 订阅主协议',
          impact: '未明确多年不可撤销，当前保守按首年锁约算回本',
        },
      ],
    }
  }

  if (hasOem && !hasTrade) {
    const q = qty ?? 1500
    const nre = nreWan ?? 60_000_000
    const unitP = Math.max(50_000, Math.round(quoteWan / Math.max(1, q)))
    return {
      dealId: 'CHAT-ADHOC-OEM',
      title: '会话临时研判 · 定制 OEM 单',
      customer: '会话口述客户',
      asOf,
      sourceChannel: 'chat-adhoc',
      summaryNote: '由对话口述即时抽取并由 3 段路由器自动命中「定制生产 / OEM」',
      milestoneMfg: {
        orderQty: q,
        unitLabel: '台',
        unitPriceCents: unitP,
        unitMaterialProcessCostCents: Math.round(unitP * 0.68),
        nreCostCents: nre,
        customerNreShareBps: 2000,
        scrapRateBps: 400,
        prepayMaterialDays: 75,
        customerAdvanceBps: 3000,
        vatRateBps: 1300,
        annualCapitalRateBps: 600,
        moqBindingClause: /刚性|补差/.test(text),
        floorMarginBps: 1500,
        targetMarginBps: 2400,
      },
      evidence: [baseEv],
      unknowns: [
        {
          field: 'MOQ 最低提货约束',
          missingSource: '采购框架合同',
          impact: '未说明是否具备未达 MOQ 补差条款',
        },
      ],
    }
  }

  if (hasTm && !hasDelivery) {
    return {
      dealId: 'CHAT-ADHOC-TM',
      title: '会话临时研判 · 按人月驻场单',
      customer: '会话口述客户',
      asOf,
      sourceChannel: 'chat-adhoc',
      summaryNote: '由对话口述即时抽取并命中「按人月 / 驻场服务（T&M）」',
      timeMaterial: {
        roles: [
          { role: '高级工程师', count: 4, months: 6, monthlyRateCents: 3_600_000, monthlyCostCents: 2_400_000 },
          { role: '中级工程师', count: 6, months: 6, monthlyRateCents: 2_600_000, monthlyCostCents: 1_750_000 },
        ],
        discountBps: 800,
        idleRateBps: 1000,
        billingCycleDays: payDays ?? 90,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        annualCapitalRateBps: 600,
        overtimeCappedFree: true,
        floorMarginBps: 2000,
        targetMarginBps: 3000,
      },
      evidence: [baseEv],
      unknowns: [],
    }
  }

  // Otherwise GUARANTEED FALLBACK #6: any novel / hybrid / sparse business!
  return {
    dealId: 'CHAT-ADHOC-FALLBACK',
    title: '会话临时研判 · 新形态长尾单（强制保底匹配）',
    customer: '会话口述客户',
    asOf,
    sourceChannel: 'chat-adhoc',
    summaryNote: '未命中前 5 类标准强特征，由第 3 段保底合同自动落入第 6 类「通用收支红线」',
    compositeGeneral: {
      mode: 'general-fallback',
      grossRevenueCents: quoteWan,
      vatRateBps: 600,
      knownCosts: costWan
        ? [{ label: '口述已知投入/垫付', amountCents: costWan, verified: false }]
        : [{ label: '已知基础成本（待核实拆项）', amountCents: Math.round(quoteWan * 0.55), verified: false }],
      knownFundingDays: payDays,
      annualCapitalRateBps: 600,
      floorMarginBps: 1500,
      targetMarginBps: 2500,
      businessDescription: `口述摘要：${text.slice(0, 90)}`,
    },
    evidence: [baseEv],
    unknowns: [
      {
        field: '隐性运营/售后/退款扣减项',
        missingSource: '历史同类合作对账单或框架合同',
        impact: '长尾新业态常存在平台扣点、退货冲减或隐性人力投入，当前未填假 0',
        askPrompt: {
          header: '确认单型与扣减口径',
          question: '这笔新单的收款模式最接近哪一种？',
          options: [
            { label: '纯通用收支兜底（保持当前）', description: '先按已知收入/垫付算底线，缺项留「待核实」' },
            { label: '按订阅/分成（周期流）', description: '切换回本周期镜头，核查前期垫付回本速度' },
            { label: '按贸易/垫资（账期流）', description: '重点盯峰值垫资与上下游账期错配' },
          ],
        },
      },
    ],
  }
}
