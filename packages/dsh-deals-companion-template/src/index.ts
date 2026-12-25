/**
 * Standalone Layer 2 companion Bundle template (`@local/dsh-deals-companion-template`).
 *
 * Strictly zero external npm dependencies and zero runtime imports from
 * `@local/dsh-deals-butler`. Registers mirrored `archetypes/` overrides, a
 * trusted `SKILL.override.md`, a custom workflow, and a pure-BigInt trade-epc
 * kernel into Host `ctx.dealsArchetypes`, reverting cleanly on dispose.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'deals-companion-template'
export const inject = ['dealsArchetypes']

interface TradeEpcInputLike {
  readonly quoteAmountCents: number
  readonly vatRateBps: number
  readonly bomCostCents: number
  readonly bomVatRateBps: number
  readonly logisticsAndInstallCents: number
  readonly logisticsVatRateBps?: number
  readonly surchargeRateBps: number
  readonly rebateRateBps: number
  readonly rebateLocked: boolean
  readonly customerAdvanceBps: number
  readonly retentionBps: number
  readonly upstreamPrepayBps: number
  readonly supplierPayDays: number
  readonly customerPayDays: number
  readonly retentionExtraDays?: number
  readonly annualCapitalRateBps: number
  readonly floorNetMarginBps: number
  readonly targetNetMarginBps: number
  readonly peakCashCapCents: number
}

interface CompanionInputLike {
  readonly archetypeId: string
  readonly tradeEpc?: TradeEpcInputLike
  readonly unknowns?: readonly { readonly impactsEconomics?: boolean }[]
  readonly evidence?: readonly { readonly verified?: boolean }[]
}

interface CompanionAdjusterLike {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly basis: 'revExVat' | 'quoteGross' | 'directCost' | 'bomExVat' | 'fixedCents'
  readonly rateBps?: number
  readonly fixedCents?: number
  readonly enabled: boolean
}

interface CompanionClausePredicate {
  readonly op?: string
  readonly metric?: string
  readonly value?: unknown
  readonly items?: readonly CompanionClausePredicate[]
}

interface CompanionCustomClauseLike {
  readonly id: string
  readonly label?: string
  readonly severity: 'danger' | 'warn' | 'info'
  readonly when?: CompanionClausePredicate
  readonly negotiationScript?: string
  readonly enabled?: boolean
}

interface CompanionOverlayLike {
  readonly alertThresholds?: { readonly cashTrapAlertDays?: number }
  readonly costAdjusters?: readonly CompanionAdjusterLike[]
  readonly customClauses?: readonly CompanionCustomClauseLike[]
  readonly disabledClauseIds?: readonly string[]
}

function assertSafeInt(value: number, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`companion trade-epc invalid ${label}`)
  }
  return value
}

function companionEvaluateClausePredicate(
  predicate: CompanionClausePredicate | undefined,
  metrics: ReadonlyMap<string, number | boolean | string>,
  depth = 0,
): boolean {
  if (!predicate || typeof predicate !== 'object' || depth > 8) return false
  if (Array.isArray(predicate.items)) {
    return predicate.op === 'and'
      ? predicate.items.every((item) => companionEvaluateClausePredicate(item, metrics, depth + 1))
      : predicate.items.some((item) => companionEvaluateClausePredicate(item, metrics, depth + 1))
  }
  if (typeof predicate.metric !== 'string') return false
  if (predicate.metric === 'always') return predicate.value === true
  if (!metrics.has(predicate.metric)) return false
  const actual = metrics.get(predicate.metric)
  const expected = predicate.value
  if (predicate.op === 'eq') return actual === expected
  if (typeof actual !== 'number' || typeof expected !== 'number') return false
  if (predicate.op === 'gt') return actual > expected
  if (predicate.op === 'gte') return actual >= expected
  if (predicate.op === 'lt') return actual < expected
  if (predicate.op === 'lte') return actual <= expected
  return false
}

interface CompanionRegistryLike {
  register(registration: {
    readonly id: string
    readonly label?: string
    readonly archetypesDir?: string
    readonly kernels?: Readonly<Record<string, (input: CompanionInputLike, patch: Readonly<Record<string, unknown>>, overlay?: CompanionOverlayLike) => Record<string, unknown>>>
  }): () => void
}

interface CompanionHostContextLike {
  readonly dealsArchetypes?: CompanionRegistryLike
  readonly effect?: (fn: () => (() => void) | void, label?: string) => unknown
}

function mulDivRound(num: bigint, factor: bigint, denom: bigint): bigint {
  if (denom === 0n) return 0n
  const prod = num * factor
  const neg = prod < 0n
  const abs = neg ? -prod : prod
  const q = (abs + denom / 2n) / denom
  return neg ? -q : q
}

function stripVat(gross: bigint, vatBps: bigint): { readonly exVat: bigint; readonly vat: bigint } {
  const exVat = mulDivRound(gross, 10000n, 10000n + vatBps)
  return { exVat, vat: gross - exVat }
}

function companionTradeEpcKernel(
  input: CompanionInputLike,
  patch: Readonly<Record<string, unknown>>,
  overlay?: CompanionOverlayLike,
): Record<string, unknown> {
  const base = input.tradeEpc
  if (!base) throw new Error('companion trade-epc kernel requires tradeEpc payload')
  assertSafeInt(base.quoteAmountCents, 'quoteAmountCents', 1, 100_000_000_000_000)
  assertSafeInt(base.vatRateBps, 'vatRateBps', 0, 5000)
  assertSafeInt(base.bomCostCents, 'bomCostCents', 0, 100_000_000_000_000)
  assertSafeInt(base.bomVatRateBps, 'bomVatRateBps', 0, 5000)
  assertSafeInt(base.logisticsAndInstallCents, 'logisticsAndInstallCents', 0, 100_000_000_000_000)
  assertSafeInt(base.supplierPayDays, 'supplierPayDays', 0, 730)
  assertSafeInt(base.customerPayDays, 'customerPayDays', 0, 730)
  assertSafeInt(base.customerAdvanceBps, 'customerAdvanceBps', 0, 10000)
  assertSafeInt(base.retentionBps, 'retentionBps', 0, 5000)
  assertSafeInt(base.logisticsVatRateBps ?? 600, 'logisticsVatRateBps', 0, 5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', 0, 3000)
  assertSafeInt(base.rebateRateBps, 'rebateRateBps', 0, 5000)
  assertSafeInt(base.upstreamPrepayBps, 'upstreamPrepayBps', 0, 10000)
  assertSafeInt(base.retentionExtraDays ?? 60, 'retentionExtraDays', 0, 730)
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', 0, 5000)
  assertSafeInt(base.floorNetMarginBps, 'floorNetMarginBps', -10000, 10000)
  assertSafeInt(base.targetNetMarginBps, 'targetNetMarginBps', -10000, 10000)
  assertSafeInt(base.peakCashCapCents, 'peakCashCapCents', 0, 100_000_000_000_000)
  if (typeof base.rebateLocked !== 'boolean') throw new Error('companion trade-epc invalid rebateLocked')
  if (base.customerAdvanceBps + base.retentionBps > 10000) {
    throw new Error('companion trade-epc customerAdvanceBps + retentionBps > 10000')
  }

  const clampInt = (val: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(val)))
  const quoteAmountCents = typeof patch.quoteAmountCents === 'number' && Number.isFinite(patch.quoteAmountCents)
    ? clampInt(patch.quoteAmountCents, 1, 100_000_000_000_000)
    : base.quoteAmountCents
  const customerPayDays = typeof patch.customerPayDays === 'number' && Number.isFinite(patch.customerPayDays)
    ? clampInt(patch.customerPayDays, 0, 730)
    : base.customerPayDays
  const supplierPayDays = typeof patch.supplierPayDays === 'number' && Number.isFinite(patch.supplierPayDays)
    ? clampInt(patch.supplierPayDays, 0, 730)
    : base.supplierPayDays
  const rebateRateBps = typeof patch.rebateRateBps === 'number' && Number.isFinite(patch.rebateRateBps)
    ? clampInt(patch.rebateRateBps, 0, 5000)
    : base.rebateRateBps
  const rebateLocked = typeof patch.rebateLocked === 'number'
    ? patch.rebateLocked === 1
    : base.rebateLocked
  const isModified = quoteAmountCents !== base.quoteAmountCents
    || customerPayDays !== base.customerPayDays
    || supplierPayDays !== base.supplierPayDays
    || rebateRateBps !== base.rebateRateBps
    || rebateLocked !== base.rebateLocked

  const quote = BigInt(quoteAmountCents)
  const bom = BigInt(base.bomCostCents)
  const logistics = BigInt(base.logisticsAndInstallCents)
  const rev = stripVat(quote, BigInt(base.vatRateBps))
  const bomPart = stripVat(bom, BigInt(base.bomVatRateBps))
  const logPart = stripVat(logistics, BigInt(base.logisticsVatRateBps ?? 600))
  const totalInVat = bomPart.vat + logPart.vat
  const netVat = rev.vat > totalInVat ? rev.vat - totalInVat : 0n
  const uncredited = totalInVat > rev.vat ? totalInVat - rev.vat : 0n
  const surcharge = mulDivRound(netVat, BigInt(base.surchargeRateBps), 10000n)
  const rawRebate = mulDivRound(bomPart.exVat, BigInt(rebateRateBps), 10000n)
  const rebate = rebateLocked ? rawRebate : 0n

  const custAdv = mulDivRound(quote, BigInt(base.customerAdvanceBps), 10000n)
  const retention = mulDivRound(quote, BigInt(base.retentionBps), 10000n)
  const midReceipt = quote - custAdv - retention
  const upPrepay = mulDivRound(bom, BigInt(base.upstreamPrepayBps), 10000n)
  const upBalance = bom - upPrepay
  const retExtraDays = base.retentionExtraDays ?? 60

  const events: Array<{ day: number; kind: string; delta: bigint }> = [
    { day: 0, kind: 'advance', delta: custAdv - (supplierPayDays === 0 ? bom + logistics : upPrepay) },
  ]
  if (supplierPayDays > 0) events.push({ day: supplierPayDays, kind: 'supplierPay', delta: -upBalance - logistics })
  events.push({ day: customerPayDays, kind: 'customerReceipt', delta: midReceipt - netVat - surcharge })
  events.push({ day: customerPayDays + retExtraDays, kind: 'retentionAndRebate', delta: retention + rebate + uncredited })
  events.sort((a, b) => a.day - b.day)

  const merged: Array<{ day: number; kind: string; delta: bigint }> = []
  for (const ev of events) {
    const prev = merged[merged.length - 1]
    if (prev && prev.day === ev.day) prev.delta += ev.delta
    else merged.push({ ...ev })
  }

  let cum = 0n
  let minCum = 0n
  let financing = 0n
  const cashflow: Array<{ day: number; dayLabel: string; kind: string; deltaCents: bigint; cumulativeCents: bigint }> = []
  for (let i = 0; i < merged.length; i += 1) {
    const m = merged[i]
    if (i > 0 && cum < 0n) {
      const span = BigInt(m.day - merged[i - 1].day)
      financing += mulDivRound(-cum * BigInt(base.annualCapitalRateBps) * span, 1n, 365n * 10000n)
    }
    cum += m.delta
    if (cum < minCum) minCum = cum
    cashflow.push({ day: m.day, dayLabel: `T+${m.day}d`, kind: m.kind, deltaCents: m.delta, cumulativeCents: cum })
  }

  let adjCost = 0n
  const adjItems: Array<{ key: string; label: string; amountCents: bigint; shareBps: bigint | null; tone: 'warn' | 'success' }> = []
  for (const adj of overlay?.costAdjusters ?? []) {
    if (!adj.enabled) continue
    let mag = 0n
    if (adj.basis === 'fixedCents') mag = BigInt(adj.fixedCents ?? 0)
    else if (adj.basis === 'revExVat') mag = mulDivRound(rev.exVat, BigInt(adj.rateBps ?? 0), 10000n)
    else if (adj.basis === 'quoteGross') mag = mulDivRound(quote, BigInt(adj.rateBps ?? 0), 10000n)
    else if (adj.basis === 'directCost' || adj.basis === 'bomExVat') mag = mulDivRound(bomPart.exVat, BigInt(adj.rateBps ?? 0), 10000n)
    const signed = adj.kind === 'credit' ? -mag : mag
    adjCost += signed
    adjItems.push({
      key: `adj:${adj.id}`,
      label: adj.label,
      amountCents: signed,
      shareBps: rev.exVat > 0n ? mulDivRound(signed, 10000n, rev.exVat) : null,
      tone: signed > 0n ? 'warn' : 'success',
    })
  }

  const netProfit = rev.exVat - bomPart.exVat - logPart.exVat - surcharge - financing + rebate - adjCost
  const totalOutflow = financing + adjCost
  if (totalOutflow !== 0n && cashflow.length > 0) {
    const lastIdx = cashflow.length - 1
    const last = cashflow[lastIdx]
    const nextCum = last.cumulativeCents - totalOutflow
    cashflow[lastIdx] = { ...last, deltaCents: last.deltaCents - totalOutflow, cumulativeCents: nextCum }
    if (nextCum < minCum) minCum = nextCum
  }
  const peakCashOut = minCum < 0n ? -minCum : 0n
  const netMarginBps = rev.exVat > 0n ? mulDivRound(netProfit, 10000n, rev.exVat) : null
  const cashGapDays = Math.max(0, customerPayDays - supplierPayDays)
  const cashTrapAlertDays = overlay?.alertThresholds?.cashTrapAlertDays ?? 30
  const disabledSet = new Set(overlay?.disabledClauseIds ?? [])
  const clauseMetrics = new Map<string, number | boolean | string>()
  clauseMetrics.set('always', true)
  if (netMarginBps !== null) clauseMetrics.set('marginBps', Number(netMarginBps))
  clauseMetrics.set('cashTrapDays', cashGapDays)
  clauseMetrics.set('rebateLocked', rebateLocked)
  clauseMetrics.set('retentionBps', base.retentionBps)
  const rawClauses: Array<{ key: string; severity: 'danger' | 'warn' | 'info'; params?: Record<string, unknown> }> = []
  if (rawRebate > 0n && !rebateLocked) rawClauses.push({ key: 'trade.lockRebate', severity: 'danger', params: { rebateRateBps } })
  // BUG-372 / mirror builtin BUG-255: backToBackTerms only when real cash exposure exists.
  if ((peakCashOut > 0n && base.customerAdvanceBps < 10000 && cashGapDays > cashTrapAlertDays) || peakCashOut > BigInt(base.peakCashCapCents)) {
    rawClauses.push({ key: 'trade.backToBackTerms', severity: 'danger', params: { customerPayDays, supplierPayDays } })
  }
  if (base.retentionBps > 0) rawClauses.push({ key: 'trade.arrivalAcceptance', severity: 'warn', params: { retentionBps: base.retentionBps } })
  if (netMarginBps === null || netMarginBps < BigInt(base.targetNetMarginBps)) rawClauses.push({ key: 'trade.priceFloor', severity: 'warn', params: { targetNetMarginBps: base.targetNetMarginBps } })
  for (const c of overlay?.customClauses ?? []) {
    if (c.enabled === false) continue
    if (c.when !== undefined && !companionEvaluateClausePredicate(c.when, clauseMetrics)) continue
    rawClauses.push({ key: c.id, severity: c.severity, params: { label: c.label ?? c.id, demand: c.negotiationScript ?? '', customOverride: 1 } })
  }
  const clauses = rawClauses.filter((c) => !disabledSet.has(c.key))

  let verdict: '能接' | '有条件接' | '不能接' | '待核实' = '能接'
  if (netMarginBps === null || netMarginBps < BigInt(base.floorNetMarginBps)) verdict = '不能接'
  else if (peakCashOut > BigInt(base.peakCashCapCents) || netMarginBps < BigInt(base.targetNetMarginBps) || clauses.length > 0) verdict = '有条件接'

  return {
    archetypeId: 'trade-epc',
    verdict,
    confidence: (input.unknowns?.length ?? 0) > 0 ? '推断' : ((input.evidence?.some((e) => e.verified === true)) ? '已证实' : '推断'),
    isModified,
    revExVatCents: rev.exVat,
    netProfitCents: netProfit,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: netMarginBps,
      valueTenthsMonth: null,
      floorVal: base.floorNetMarginBps,
      targetVal: base.targetNetMarginBps,
      uncertainUpperBoundOnly: false,
    },
    breakdown: [
      { key: 'bomCost', amountCents: bomPart.exVat, shareBps: rev.exVat > 0n ? mulDivRound(bomPart.exVat, 10000n, rev.exVat) : null, tone: 'brand' },
      { key: 'logisticsCost', amountCents: logPart.exVat, shareBps: rev.exVat > 0n ? mulDivRound(logPart.exVat, 10000n, rev.exVat) : null, tone: 'neutral' },
      { key: 'financingCost', amountCents: financing, shareBps: rev.exVat > 0n ? mulDivRound(financing, 10000n, rev.exVat) : null, tone: 'warn' },
      { key: 'taxSurcharge', amountCents: surcharge, shareBps: rev.exVat > 0n ? mulDivRound(surcharge, 10000n, rev.exVat) : null, tone: 'neutral' },
      ...(rawRebate > 0n
        ? [{
            key: 'vendorRebate',
            amountCents: -rebate,
            shareBps: rev.exVat > 0n ? mulDivRound(-rebate, 10000n, rev.exVat) : null,
            tone: rebateLocked ? 'success' : 'warn',
            locked: rebateLocked,
          }]
        : []),
      ...adjItems,
      { key: 'netProfit', amountCents: netProfit, shareBps: netMarginBps, tone: netProfit >= 0n ? 'success' : 'danger' },
    ],
    cashflow,
    clauses,
    tradeEpc: {
      revExVatCents: rev.exVat,
      bomExVatCents: bomPart.exVat,
      logisticsExVatCents: logPart.exVat,
      netVatCents: netVat,
      surchargeCents: surcharge,
      rawRebateCents: rawRebate,
      countedRebateCents: rebate,
      peakCashOutCents: peakCashOut,
      cashTrapDays: cashGapDays,
      financingCents: financing,
      netProfitCents: netProfit,
      netMarginBps,
      noRebateMarginBps: rev.exVat > 0n ? mulDivRound(netProfit - rebate, 10000n, rev.exVat) : null,
      uncreditedInVatCents: uncredited,
    },
  }
}

export function apply(ctx: CompanionHostContextLike): void {
  const registry = ctx?.dealsArchetypes
  if (!registry || typeof registry.register !== 'function') return
  const here = dirname(fileURLToPath(import.meta.url))
  const archetypesDir = join(here, '..', 'archetypes')
  const doRegister = () => registry.register({
    id: 'deals-companion-template',
    label: '伴生模板（贸易集成示例）',
    archetypesDir,
    kernels: {
      'trade-epc': companionTradeEpcKernel,
    },
  })
  if (typeof ctx.effect === 'function') {
    ctx.effect(doRegister, 'deals-companion-template: register archetypes')
  } else {
    doRegister()
  }
}
