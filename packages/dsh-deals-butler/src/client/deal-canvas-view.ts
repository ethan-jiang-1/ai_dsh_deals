/**
 * V6.1 Bilingual 6-Widget Adaptive Deal Decision Canvas (Zero External Deps):
 * - Consumes compact canonical `DealCanvasMeta` (`schemaVersion: 2`) and runs
 *   0ms pure BigInt recalculation via `evaluateDealEconomics`.
 * - 100% localized through `t(...)` (EN/ZH parity, zero Layer 1 dev jargon).
 * - Strictly zero top-level React imports (`createDealCanvasComponents(React, ui)`).
 */
import {
  evaluateDealEconomics,
  type DealClause,
  type DealEvaluationResult,
  type DealLeverPatch,
} from '../engine/deal-economics-core.ts'
import {
  hydrateCanvasInput,
  type DealCanvasMeta,
} from '../engine/deal-canvas-core.ts'
import {
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatTenthsMonths,
  formatWanFromCents,
} from '../engine/deal-finance-core.ts'
import { VERDICT } from './helpers.ts'

export type CanvasDensity = 'full' | 'toolview' | 'sidebar'

function clampPct(val: number, min: number, max: number): number {
  if (!Number.isFinite(val) || max <= min) return 50
  const raw = ((val - min) / (max - min)) * 100
  return Math.max(2, Math.min(98, Math.round(raw)))
}

function verdictTone(verdict: string): 'success' | 'warn' | 'danger' | 'neutral' {
  if (verdict === '能接') return 'success'
  if (verdict === '不能接') return 'danger'
  if (verdict === '有条件接') return 'warn'
  return 'neutral'
}

function archetypeTitleKey(archetypeId: string): string {
  switch (archetypeId) {
    case 'fixed-delivery': return 'canvasArchFixed'
    case 'trade-epc': return 'canvasArchTrade'
    case 'recurring-saas': return 'canvasArchSaas'
    case 'time-material': return 'canvasArchTm'
    case 'milestone-mfg': return 'canvasArchMfg'
    case 'composite': return 'canvasArchComposite'
    default: return 'canvasArchGeneral'
  }
}

function breakdownLabelKey(key: string): string {
  switch (key) {
    case 'directCost': return 'canvasItemDirectCost'
    case 'laborCost': return 'canvasItemLaborCost'
    case 'warrantyCost': return 'canvasItemWarranty'
    case 'financingCost': return 'canvasItemFinancing'
    case 'taxSurcharge': return 'canvasItemTax'
    case 'grossProfit': return 'canvasItemGrossProfit'
    case 'bomCost': return 'canvasItemBom'
    case 'logisticsCost': return 'canvasItemLogistics'
    case 'vendorRebate': return 'canvasItemRebate'
    case 'netProfit': return 'canvasItemNetProfit'
    case 'upfrontCost': return 'canvasItemUpfront'
    case 'cloudOpsCost': return 'canvasItemCloudOps'
    case 'taxAndFinancing': return 'canvasItemTaxFinancing'
    case 'lockedProfit': return 'canvasItemLockedProfit'
    case 'directPayroll': return 'canvasItemPayroll'
    case 'idleLeak': return 'canvasItemIdleLeak'
    case 'batchMaterial': return 'canvasItemBatchMaterial'
    case 'nreCost': return 'canvasItemNre'
    case 'stressReserve': return 'canvasItemStressReserve'
    case 'upperBoundProfit': return 'canvasItemUpperBound'
    default: return key
  }
}

function formatClauseLocalized(clause: DealClause, t: (k: string) => string): string {
  const p = clause.params ?? {}
  if (clause.key.startsWith('fixed.') && typeof p.label === 'string' && typeof p.demand === 'string') {
    const isEn = t('canvasClauseLocale') === 'en'
    return isEn ? `${t(`canvasClause.${clause.key}`)}` : `${p.label}：${p.demand}`
  }
  const tpl = t(`canvasClause.${clause.key}`)
  return tpl
    .replace('{rebate}', formatBpsBig(Number(p.rebateRateBps ?? 0)))
    .replace('{custDays}', String(p.customerPayDays ?? '—'))
    .replace('{supDays}', String(p.supplierPayDays ?? '—'))
    .replace('{ret}', formatBpsBig(Number(p.retentionBps ?? 0)))
    .replace('{target}', formatBpsBig(Number(p.targetNetMarginBps ?? 0)))
    .replace('{years}', String(p.contractYears ?? '—'))
    .replace('{fee}', formatCentsBig(Number(p.minFeeCents ?? 0), true))
    .replace('{disc}', formatBpsBig(Number(p.discountBps ?? 0)))
    .replace('{days}', String(p.billingCycleDays ?? '—'))
    .replace('{idle}', formatBpsBig(Number(p.idleRateBps ?? 0)))
    .replace('{qty}', String(p.orderQty ?? '—'))
    .replace('{moq}', String(p.breakEvenQty ?? '—'))
    .replace('{share}', formatBpsBig(Number(p.customerNreShareBps ?? 0)))
    .replace('{scrap}', formatBpsBig(Number(p.scrapRateBps ?? 0)))
}

export function buildSendToChatText(meta: DealCanvasMeta, res: DealEvaluationResult, t: (k: string) => string): string {
  const isEn = t('canvasClauseLocale') === 'en'
  const verdictKey = VERDICT[res.verdict]?.key ?? 'needsVerification'
  const verdictLabel = t(verdictKey)
  const primaryText = res.primaryMetric.unit === 'tenths-month'
    ? `${formatTenthsMonths(res.primaryMetric.valueTenthsMonth)} ${t('canvasUnitMonths')}`
    : res.primaryMetric.uncertainUpperBoundOnly
      ? `${t('needsVerification')} (${t('canvasUpperBoundLabel')} ≤ ${formatBpsBig(res.primaryMetric.valueBps)})`
      : formatBpsBig(res.primaryMetric.valueBps)
  if (isEn) {
    return `${meta.title} (${meta.dealId}) ${t('canvasChatSummaryPrefix')}: ${verdictLabel}, ${primaryText}. ${t('canvasChatSummarySuffix')}`
  }
  return `${meta.title}（${meta.dealId}）${t('canvasChatSummaryPrefix')}：${verdictLabel}，${primaryText}。${t('canvasChatSummarySuffix')}`
}

export function createDealCanvasComponents(React: any, ui: any) {
  const { h, Badge, ConfidenceBadge, VerdictBadge, Icon } = ui
  const { useState } = React
  const useEffect = React.useEffect ?? (() => {})
  const useMemo = React.useMemo ?? ((fn: any) => fn())

  function DealCanvasPanel({
    t,
    meta,
    density = 'full',
    onOpenEvidence,
    onSendToChat,
    onInspect,
  }: {
    t: (k: string) => string
    meta: DealCanvasMeta
    density?: CanvasDensity
    onOpenEvidence?: (ev: any) => void
    onSendToChat?: (prompt: string) => void
    onInspect?: () => void
  }) {
    const [patch, setPatch] = useState({} as DealLeverPatch)
    useEffect(() => { setPatch({}) }, [meta.callId])
    const hydrated = useMemo(() => (meta.input ? hydrateCanvasInput(meta) : null), [meta])
    const evalState = useMemo(() => {
      if (hydrated === null) return { ok: true as const, res: null as DealEvaluationResult | null, error: null }
      try {
        return { ok: true as const, res: evaluateDealEconomics(hydrated, patch), error: null }
      } catch (err) {
        return { ok: false as const, res: null, error: err instanceof Error ? err.message : String(err) }
      }
    }, [hydrated, patch])

    if (!evalState.ok) {
      return h('div', { className: 'dbt-desk-card', 'data-testid': 'deal-canvas-error' },
        h('strong', null, meta.title),
        h('p', { className: 'dbt-detail-note' }, evalState.error ?? t('loadFailed')),
      )
    }

    if (!evalState.res) {
      // Degraded summary-only meta: the canonical input did not fit the 8 KiB budget, so the
      // host verdict/confidence are authoritative and slider recalculation is unavailable.
      const s = meta.summary
      const isEnDegraded = t('canvasClauseLocale') === 'en'
      const degradedMoney = (cents: number | null) => (cents === null || cents === undefined ? '—' : (isEnDegraded ? formatCentsBig(cents, true) : formatWanFromCents(cents)))
      const degradedPrimary = s.primaryUnit === 'tenths-month'
        ? `${formatTenthsMonths(s.primaryValueTenthsMonth)} ${t('canvasUnitMonths')}`
        : s.uncertainUpperBoundOnly
          ? `${t('needsVerification')} (${t('canvasUpperBoundLabel')} ≤ ${formatBpsBig(s.primaryValueBps)})`
          : formatBpsBig(s.primaryValueBps)
      const degradedKpis = [
        { label: s.primaryUnit === 'tenths-month' ? t('canvasKpiPayback') : t('canvasKpiTrueMargin'), value: degradedPrimary, tone: verdictTone(meta.verdict) },
        { label: t('canvasKpiNetProfit'), value: degradedMoney(s.netProfitCents), tone: 'neutral' },
      ]
      return h('div', {
        className: `dbt-canvas-root is-${density}`,
        'data-testid': 'deal-canvas-degraded',
        'data-archetype': meta.archetypeId,
      },
        h('section', { className: 'dbt-canvas-card', 'data-widget': 'verdict-hero' },
          h('div', { className: 'dbt-desk-card-head' },
            h('div', null,
              h('div', { className: 'dbt-desk-item-eyebrow' }, `${t(archetypeTitleKey(meta.archetypeId))} · ${meta.dealId}`),
              h('h3', { className: 'dbt-desk-item-title' }, meta.title),
            ),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              h(VerdictBadge, { value: meta.verdict, t }),
              h(ConfidenceBadge, { value: meta.confidence, t }),
            ),
          ),
          h('p', { className: 'dbt-detail-note', 'data-testid': 'canvas-degraded-note' }, t('canvasDegradedNote')),
          h('div', { className: 'dbt-canvas-kpi-grid dbt-tabular' },
            degradedKpis.map((k, idx) => h('div', { key: `dkpi-${idx}`, className: 'dbt-desk-kpi' },
              h('span', { className: 'dbt-desk-kpi-label' }, k.label),
              h('strong', { className: `dbt-desk-kpi-val dbt-canvas-val-${k.tone ?? 'neutral'}` }, k.value),
            )),
          ),
        ),
        meta.unknowns.length > 0
          ? h('section', { className: 'dbt-canvas-card', 'data-widget': 'clause-and-evidence' },
              h('div', { className: 'dbt-desk-card-head' }, h('strong', null, `${t('needsVerification')} (${meta.unknowns.length})`)),
              meta.unknowns.map((u, idx) => h('div', { key: `u-${idx}`, className: 'dbt-detail-note' },
                h('strong', null, isEnDegraded ? `${u.item}: ` : `${u.item}：`),
                isEnDegraded ? `${u.reason} (${u.needed})` : `${u.reason}（${u.needed}）`,
              )),
            )
          : null,
        meta.evidenceRefs.length > 0
          ? h('section', { className: 'dbt-canvas-card', 'data-widget': 'clause-and-evidence' },
              h('div', { className: 'dbt-desk-card-head' }, h('strong', null, `${t('mustNegotiate')} / ${t('evidence')}`)),
              h('div', { className: 'dbt-chip-row' },
                meta.evidenceRefs.map((ev, idx) => h('button', {
                  key: ev.evidenceId ?? idx,
                  type: 'button',
                  className: 'dbt-evidence-btn',
                  onClick: () => onOpenEvidence?.(ev),
                }, h(Icon, { name: 'doc', size: 12 }), `${ev.file}${ev.locator ? ` · ${ev.locator}` : ''}`)),
              ),
            )
          : null,
      )
    }

    const res: DealEvaluationResult = evalState.res
    const vTone = verdictTone(res.verdict)
    const setLever = (key: string, val: number) => setPatch((prev: DealLeverPatch) => ({ ...prev, [key]: val }))
    const resetLevers = () => setPatch({})
    const isEn = t('canvasClauseLocale') === 'en'
    const moneyText = (cents: bigint | number | null) => {
      if (cents === null || cents === undefined) return '—'
      return isEn ? formatCentsBig(cents, true) : formatWanFromCents(cents)
    }

    // 1. Hero KPIs (strictly honest on uncertain general-fallback)
    const kpis: Array<{ label: string; value: string; sub?: string; tone?: string }> = []
    if (res.primaryMetric.unit === 'tenths-month') {
      kpis.push({
        label: t('canvasKpiPayback'),
        value: `${formatTenthsMonths(res.primaryMetric.valueTenthsMonth)} ${t('canvasUnitMonths')}`,
        sub: `${t('canvasFloorShort')} ≤${formatTenthsMonths(res.primaryMetric.floorVal)}`,
        tone: vTone,
      })
      kpis.push({
        label: t('canvasKpiLockedMargin'),
        value: formatBpsBig(res.primaryMetric.valueBps),
        sub: `${res.recurringSaas?.effectiveYears ?? 1} ${t('canvasUnitYears')}`,
        tone: vTone,
      })
    } else if (res.primaryMetric.uncertainUpperBoundOnly) {
      kpis.push({
        label: t('canvasKpiTrueMargin'),
        value: t('needsVerification'),
        sub: `${t('canvasUpperBoundLabel')} ≤ ${formatBpsBig(res.primaryMetric.valueBps)}`,
        tone: 'warn',
      })
      kpis.push({
        label: t('canvasKpiUnknownCount'),
        value: String(meta.unknowns.length),
        sub: t('canvasVerifyBeforeDecision'),
        tone: 'warn',
      })
    } else {
      kpis.push({
        label: res.archetypeId === 'composite' && res.composite?.hasUnlockedSubPackages
          ? t('canvasKpiLockedMargin')
          : t('canvasKpiTrueMargin'),
        value: formatBpsBig(res.primaryMetric.valueBps),
        sub: `${t('canvasFloorShort')} ${formatBpsBig(res.primaryMetric.floorVal)} / ${t('canvasTargetShort')} ${formatBpsBig(res.primaryMetric.targetVal)}`,
        tone: vTone,
      })
      if (res.archetypeId === 'milestone-mfg' && res.milestoneMfg) {
        kpis.push({
          label: t('canvasKpiBreakEvenMoq'),
          value: res.milestoneMfg.breakEvenQty === null ? '—' : String(res.milestoneMfg.breakEvenQty),
          sub: `${t('canvasCurrentQty')} ${res.milestoneMfg.orderQty}`,
          tone: vTone,
        })
      } else {
        kpis.push({
          label: t('canvasKpiNetProfit'),
          value: moneyText(res.netProfitCents),
          sub: `${t('canvasKpiRevExVat')} ${moneyText(res.revExVatCents)}`,
          tone: res.netProfitCents < 0n ? 'danger' : 'neutral',
        })
      }
    }
    kpis.push({
      label: t('canvasKpiPeakCash'),
      value: moneyText(res.peakCashOutCents),
      sub: res.archetypeId === 'composite' && res.composite?.hasUnlockedSubPackages
        ? `${t('canvasNominalLabel')} ${formatBpsBig(res.composite.nominalMarginBps)}`
        : `${t('canvasKpiRevExVat')} ${moneyText(res.revExVatCents)}`,
      tone: res.peakCashOutCents > 0n ? 'warn' : 'success',
    })
    const visibleKpis = density === 'toolview' ? kpis.slice(0, 3) : kpis

    // 2. Threshold Ruler Geometry
    const pm = res.primaryMetric
    const isMonths = pm.unit === 'tenths-month'
    const minVal = isMonths ? 0 : -1000
    const maxVal = isMonths ? Math.max(240, pm.floorVal * 2) : Math.max(3500, pm.targetVal + 1200)
    const curVal = isMonths
      ? (pm.valueTenthsMonth === null ? maxVal : Number(pm.valueTenthsMonth))
      : (pm.valueBps === null ? minVal : Number(pm.valueBps))
    const curPct = clampPct(curVal, minVal, maxVal)
    const floorPct = clampPct(pm.floorVal, minVal, maxVal)
    const targetPct = clampPct(pm.targetVal, minVal, maxVal)

    const rulerWidget = h('section', { className: 'dbt-canvas-card', 'data-widget': 'threshold-ruler' },
      h('div', { className: 'dbt-desk-card-head' },
        h('strong', null, isMonths ? t('canvasRulerPayback') : t('canvasRulerMargin')),
        h('span', { className: `dbt-tabular dbt-canvas-val-${vTone}` },
          pm.uncertainUpperBoundOnly
            ? `${t('needsVerification')} (≤ ${formatBpsBig(pm.valueBps)})`
            : isMonths
              ? `${formatTenthsMonths(pm.valueTenthsMonth)} ${t('canvasUnitMonths')}`
              : formatBpsBig(pm.valueBps)),
      ),
      h('div', {
        className: `dbt-canvas-ruler-track${pm.uncertainUpperBoundOnly ? ' is-uncertain' : ''}`,
        role: 'img',
        'aria-label': t('canvasRulerMargin'),
      },
        pm.uncertainUpperBoundOnly
          ? h('span', { className: 'dbt-canvas-ruler-uncertain-band', style: { left: '0%', width: `${curPct}%` } })
          : pm.direction === 'higher-better'
            ? [
                h('span', { key: 'z1', className: 'dbt-canvas-zone is-danger', style: { left: '0%', width: `${floorPct}%` } }),
                h('span', { key: 'z2', className: 'dbt-canvas-zone is-warn', style: { left: `${floorPct}%`, width: `${Math.max(0, targetPct - floorPct)}%` } }),
                h('span', { key: 'z3', className: 'dbt-canvas-zone is-success', style: { left: `${targetPct}%`, width: `${Math.max(0, 100 - targetPct)}%` } }),
              ]
            : [
                h('span', { key: 'z1', className: 'dbt-canvas-zone is-success', style: { left: '0%', width: `${targetPct}%` } }),
                h('span', { key: 'z2', className: 'dbt-canvas-zone is-warn', style: { left: `${targetPct}%`, width: `${Math.max(0, floorPct - targetPct)}%` } }),
                h('span', { key: 'z3', className: 'dbt-canvas-zone is-danger', style: { left: `${floorPct}%`, width: `${Math.max(0, 100 - floorPct)}%` } }),
              ],
        h('span', { className: 'dbt-canvas-tick is-floor', style: { left: `${floorPct}%` } }),
        h('span', { className: 'dbt-canvas-tick is-target', style: { left: `${targetPct}%` } }),
        h('span', { className: `dbt-canvas-dot is-${pm.uncertainUpperBoundOnly ? 'warn' : vTone}`, style: { left: `${curPct}%` } }),
      ),
      h('div', { className: 'dbt-canvas-ruler-legend dbt-tabular' },
        h('span', null, `${t('canvasFloorShort')} ${isMonths ? `≤${formatTenthsMonths(pm.floorVal)}` : formatBpsBig(pm.floorVal)}`),
        h('span', null, `${t('canvasTargetShort')} ${isMonths ? `≤${formatTenthsMonths(pm.targetVal)}` : formatBpsBig(pm.targetVal)}`),
        pm.uncertainUpperBoundOnly ? h('span', { className: 'dbt-canvas-val-warn' }, t('canvasUncertainRulerNote')) : null,
      ),
    )

    // Compact ToolView Density
    if (density === 'toolview') {
      const chips = meta.evidenceRefs.slice(0, 3)
      return h('div', {
        className: 'dbt-tv-card dbt-canvas-tv',
        'data-toolview': 'deals_analyze_deal',
        'data-archetype': meta.archetypeId,
      },
        h('div', { className: 'dbt-tv-head' },
          h(VerdictBadge, { value: res.verdict, t }),
          h(Badge, { tone: 'neutral' }, t(archetypeTitleKey(meta.archetypeId))),
          h(ConfidenceBadge, { value: res.confidence, t }),
          typeof onInspect === 'function'
            ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'canvas-inspect-jump',
              style: { marginLeft: 'auto' },
              onClick: onInspect,
            }, t('canvasOpenFullSandbox'))
            : null,
        ),
        h('div', { className: 'dbt-canvas-tv-title' },
          h('strong', null, meta.title),
          meta.dealId ? h('span', { className: 'dbt-tv-meta dbt-tabular' }, ` · ${meta.dealId}`) : null,
        ),
        h('div', { className: 'dbt-canvas-kpi-grid is-compact dbt-tabular' },
          visibleKpis.map((k, idx) => h('div', { key: `kpi-${idx}`, className: 'dbt-desk-kpi' },
            h('span', { className: 'dbt-desk-kpi-label' }, k.label),
            h('strong', { className: `dbt-desk-kpi-val dbt-canvas-val-${k.tone ?? 'neutral'}` }, k.value),
            k.sub ? h('span', { className: 'dbt-desk-kpi-meta' }, k.sub) : null,
          )),
        ),
        rulerWidget,
        chips.length > 0 ? h('div', { className: 'dbt-chip-row', style: { marginTop: 6 } },
          chips.map((ev, idx) => h('button', {
            key: ev.evidenceId ?? idx,
            type: 'button',
            className: 'dbt-evidence-btn dbt-tv-chip',
            onClick: () => onOpenEvidence?.(ev),
          }, h(Icon, { name: 'doc', size: 12 }), `${ev.file}${ev.locator ? ` · ${ev.locator}` : ''}`)),
        ) : null,
      )
    }

    // 3. Lever Sandbox Controls (purely derived from canonical input)
    const renderLevers = () => {
      const controls: any[] = []
      const addRange = (id: string, label: string, current: number, min: number, max: number, step: number, displayText: string) => {
        controls.push(h('div', { key: id, className: 'dbt-canvas-lever' },
          h('div', { className: 'dbt-canvas-lever-head' },
            h('label', { htmlFor: `lever-${id}` }, label),
            h('strong', { className: 'dbt-tabular' }, displayText),
          ),
          h('input', {
            id: `lever-${id}`,
            type: 'range',
            className: 'dbt-canvas-range',
            min,
            max,
            step,
            value: current,
            onChange: (e: any) => setLever(id, Number(e.target.value)),
          }),
        ))
      }
      const addToggle = (id: string, label: string, currentBool: boolean, onLabel: string, offLabel: string) => {
        controls.push(h('div', { key: id, className: 'dbt-canvas-lever is-toggle' },
          h('span', null, label),
          h('button', {
            type: 'button',
            className: `dbt-btn${currentBool ? ' dbt-btn-primary' : ''}`,
            'aria-pressed': currentBool ? 'true' : 'false',
            onClick: () => setLever(id, currentBool ? 0 : 1),
          }, currentBool ? onLabel : offLabel),
        ))
      }

      if (meta.archetypeId === 'fixed-delivery' && hydrated.fixedDelivery) {
        const q = hydrated.fixedDelivery.quoteInput
        const curQuote = patch.quoteAmountCents ?? q.quoteAmountCents
        const curPd = patch.personDaysHundredths ?? q.personDaysHundredths
        const curWar = patch.warrantyYears ?? q.warrantyYears
        const curFund = patch.fundingDays ?? q.fundingDays
        const minQ = Math.max(100_000, Math.round(q.quoteAmountCents * 0.7))
        const maxQ = Math.max(minQ + 1_000_000, Math.round(q.quoteAmountCents * 1.35))
        addRange('quoteAmountCents', t('quoteAmount'), curQuote, minQ, maxQ, Math.max(100_000, Math.round((maxQ - minQ) / 40)), moneyText(curQuote))
        addRange('personDaysHundredths', t('sandboxPersonDays'), curPd, Math.max(0, Math.round(q.personDaysHundredths * 0.5)), Math.max(1000, Math.round(q.personDaysHundredths * 1.8)), 500, formatPersonDays(curPd))
        addRange('warrantyYears', t('sandboxWarrantyYears'), curWar, 0, 8, 1, `${curWar}`)
        addRange('fundingDays', t('sandboxFundingDays'), curFund, 0, 365, 15, `${curFund}`)
      } else if (meta.archetypeId === 'trade-epc' && hydrated.tradeEpc) {
        const tr = hydrated.tradeEpc
        const curQuote = patch.quoteAmountCents ?? tr.quoteAmountCents
        const curCust = patch.customerPayDays ?? tr.customerPayDays
        const curSup = patch.supplierPayDays ?? tr.supplierPayDays
        const curLock = typeof patch.rebateLocked === 'number' ? patch.rebateLocked === 1 : tr.rebateLocked
        const minQ = Math.max(100_000, Math.round(tr.quoteAmountCents * 0.85))
        const maxQ = Math.max(minQ + 1_000_000, Math.round(tr.quoteAmountCents * 1.2))
        addRange('quoteAmountCents', t('quoteAmount'), curQuote, minQ, maxQ, Math.max(100_000, Math.round((maxQ - minQ) / 35)), moneyText(curQuote))
        addRange('customerPayDays', t('canvasLeverCustDays'), curCust, 0, 360, 15, `${curCust} ${t('canvasUnitDays')}`)
        addRange('supplierPayDays', t('canvasLeverSupDays'), curSup, 0, 180, 15, `${curSup} ${t('canvasUnitDays')}`)
        addToggle('rebateLocked', t('canvasLeverRebateLock'), curLock, t('canvasStateLocked'), t('canvasStateUnlocked'))
      } else if (meta.archetypeId === 'recurring-saas' && hydrated.recurringSaas) {
        const s = hydrated.recurringSaas
        const curDisc = patch.discountBps ?? s.discountBps
        const curYrs = patch.contractYears ?? s.contractYears
        const curFee = patch.onboardingFeeCents ?? s.onboardingFeeCents
        const curLock = typeof patch.renewalLocked === 'number' ? patch.renewalLocked === 1 : s.renewalLocked
        addRange('discountBps', t('canvasLeverDiscount'), curDisc, 0, 5000, 250, formatBpsBig(curDisc))
        addRange('contractYears', t('canvasLeverYears'), curYrs, 1, 5, 1, `${curYrs} ${t('canvasUnitYears')}`)
        addRange('onboardingFeeCents', t('canvasLeverOnboardFee'), curFee, 0, Math.max(50_000_000, s.onboardingCostCents), 5_000_000, moneyText(curFee))
        addToggle('renewalLocked', t('canvasLeverRenewalLock'), curLock, t('canvasStateLocked'), t('canvasStateUnlocked'))
      } else if (meta.archetypeId === 'time-material' && hydrated.timeMaterial) {
        const tm = hydrated.timeMaterial
        const curDisc = patch.discountBps ?? tm.discountBps
        const curIdle = patch.idleRateBps ?? tm.idleRateBps
        const curBill = patch.billingCycleDays ?? tm.billingCycleDays
        const curScale = patch.scaleBps ?? (tm.scaleBps ?? 10000)
        addRange('discountBps', t('canvasLeverDiscount'), curDisc, 0, 3000, 250, formatBpsBig(curDisc))
        addRange('idleRateBps', t('canvasLeverIdleRate'), curIdle, 0, 2500, 200, formatBpsBig(curIdle))
        addRange('billingCycleDays', t('canvasLeverBillingDays'), curBill, 15, 180, 15, `${curBill} ${t('canvasUnitDays')}`)
        // Engine legal domain for base and patch scaleBps is 1000..50000
        // (deal-economics-core.ts assertSafeInt/clampInt) — the slider must
        // cover it or Chrome silently clamps value=50000 down to max.
        addRange('scaleBps', t('canvasLeverScale'), curScale, 1000, 50000, 1000, formatBpsBig(curScale))
      } else if (meta.archetypeId === 'milestone-mfg' && hydrated.milestoneMfg) {
        const m = hydrated.milestoneMfg
        const curQty = patch.orderQty ?? m.orderQty
        const curPrice = patch.unitPriceCents ?? m.unitPriceCents
        const curNre = patch.customerNreShareBps ?? m.customerNreShareBps
        const curMoq = typeof patch.moqBindingClause === 'number' ? patch.moqBindingClause === 1 : m.moqBindingClause
        const minPrice = Math.max(100, Math.round(m.unitPriceCents * 0.7))
        const maxPrice = Math.max(minPrice + 1000, Math.round(m.unitPriceCents * 1.4))
        addRange('orderQty', t('canvasLeverOrderQty'), curQty, Math.max(1, Math.round(m.orderQty * 0.25)), Math.max(10, Math.round(m.orderQty * 2)), Math.max(1, Math.round(m.orderQty * 0.05)), String(curQty))
        addRange('unitPriceCents', t('canvasLeverUnitPrice'), curPrice, minPrice, maxPrice, Math.max(100, Math.round((maxPrice - minPrice) / 30)), formatCentsBig(curPrice, true))
        addRange('customerNreShareBps', t('canvasLeverNreShare'), curNre, 0, 10000, 500, formatBpsBig(curNre))
        addToggle('moqBindingClause', t('canvasLeverMoqLock'), curMoq, t('canvasStateLocked'), t('canvasStateUnlocked'))
      } else if (meta.archetypeId === 'composite' && hydrated.composite) {
        for (const sub of hydrated.composite.subPackages) {
          const lockKey = `lock:${sub.id}`
          const priceKey = `priceDeltaBps:${sub.id}`
          const curLock = typeof patch[lockKey] === 'number' ? patch[lockKey] === 1 : sub.lockedByContract
          const curDelta = patch[priceKey] ?? 0
          addToggle(lockKey, `${sub.label} · ${t('canvasLeverContractLock')}`, curLock, t('canvasStateLocked'), t('canvasStateUnlocked'))
          addRange(priceKey, `${sub.label} · ${t('canvasLeverPriceAdj')}`, curDelta, -1500, 2000, 100, `${curDelta >= 0 ? '+' : ''}${formatBpsBig(curDelta)}`)
        }
      } else if (hydrated.generalFallback) {
        const gf = hydrated.generalFallback
        const curRev = patch.grossRevenueCents ?? gf.grossRevenueCents
        const curRes = patch.stressReserveCents ?? 0
        const hasBaseDays = gf.knownFundingDays !== null
        const hasPatchedDays = patch.fundingDays !== undefined
        const curDays = patch.fundingDays ?? (gf.knownFundingDays ?? 0)
        const daysLabel = hasPatchedDays || hasBaseDays
          ? `${curDays} ${t('canvasUnitDays')}${!hasBaseDays ? ` (${t('confidence.missing')})` : ''}`
          : t('confidence.missing')
        const minR = Math.max(100_000, Math.round(gf.grossRevenueCents * 0.5))
        const maxR = Math.max(minR + 1_000_000, Math.round(gf.grossRevenueCents * 1.5))
        addRange('grossRevenueCents', t('canvasLeverEstRevenue'), curRev, minR, maxR, Math.max(100_000, Math.round((maxR - minR) / 30)), moneyText(curRev))
        addRange('stressReserveCents', t('canvasLeverStressReserve'), curRes, 0, Math.max(10_000_000, Math.round(gf.grossRevenueCents * 0.6)), 5_000_000, moneyText(curRes))
        addRange('fundingDays', t('sandboxFundingDays'), curDays, 0, 240, 15, daysLabel)
      }

      return h('section', { className: 'dbt-canvas-card', 'data-widget': 'lever-sandbox' },
        h('div', { className: 'dbt-desk-card-head' },
          h('strong', null, t('canvasLeversTitle')),
          h('div', { style: { display: 'flex', gap: 6 } },
            res.isModified
              ? h('button', { type: 'button', className: 'dbt-btn dbt-btn-ghost', onClick: resetLevers }, t('sandboxReset'))
              : h(Badge, { tone: 'neutral' }, t('canvasBaselineTag')),
          ),
        ),
        h('div', { className: 'dbt-canvas-lever-grid' }, controls),
      )
    }

    // 4. Structure Breakdown + TRUE Signed Zero-Axis Cashflow Chart
    const renderStructureAndCashflow = () => {
      const revDen = res.revExVatCents > 0n ? res.revExVatCents : 1n
      const maxAbsCf = res.cashflow.reduce((m, n) => {
        const a = n.cumulativeCents < 0n ? -n.cumulativeCents : n.cumulativeCents
        return a > m ? a : m
      }, 1n)

      return h('section', { className: 'dbt-canvas-card', 'data-widget': 'structure-and-cashflow' },
        h('div', { className: 'dbt-desk-card-head' },
          h('strong', null, res.archetypeId === 'composite' ? t('canvasSubpackageTitle') : t('canvasBreakdownTitle')),
          h('span', { className: 'dbt-tv-meta dbt-tabular' }, `${t('canvasKpiPeakCash')} ${moneyText(res.peakCashOutCents)}`),
        ),
        h('div', { className: 'dbt-canvas-bars' },
          res.breakdown.map((item, idx) => {
            const absAmt = item.amountCents < 0n ? -item.amountCents : item.amountCents
            const pctWidth = Math.max(4, Math.min(100, Number((absAmt * 100n) / revDen)))
            const label = item.label ?? t(breakdownLabelKey(item.key))
            return h('div', { key: `${item.key}-${idx}`, className: `dbt-canvas-bar-row${item.locked === false ? ' is-unlocked' : ''}` },
              h('div', { className: 'dbt-canvas-bar-meta' },
                h('span', null, label, item.locked === false ? ` (${t('canvasStateUnlocked')})` : ''),
                h('span', { className: `dbt-tabular dbt-canvas-val-${item.tone}` },
                  `${moneyText(item.amountCents)} · ${formatBpsBig(item.shareBps)}`),
              ),
              h('div', { className: 'dbt-canvas-bar-track' },
                h('span', { className: `dbt-canvas-bar-fill is-${item.tone}`, style: { width: `${pctWidth}%` } }),
              ),
            )
          }),
        ),
        res.cashflow.length > 0 ? h('div', { className: 'dbt-cf-signed-wrap', 'data-testid': 'signed-cashflow-chart' },
          h('div', { className: 'dbt-cf-signed-head' },
            h('span', null, t('canvasCashflowTitle')),
            h('span', { className: 'dbt-tv-meta' }, t('canvasZeroAxisLegend')),
          ),
          h('div', { className: 'dbt-cf-signed-grid' },
            res.cashflow.map((node, idx) => {
              const isNeg = node.cumulativeCents < 0n
              const absVal = isNeg ? -node.cumulativeCents : node.cumulativeCents
              const pct = Math.max(8, Math.min(100, Number((absVal * 100n) / maxAbsCf)))
              return h('div', { key: `${node.dayLabel}-${idx}`, className: 'dbt-cf-col' },
                h('div', { className: 'dbt-cf-half is-top' },
                  !isNeg ? h('div', { className: 'dbt-cf-bar is-pos', style: { height: `${pct}%` } }) : null,
                ),
                h('div', { className: 'dbt-cf-zero-axis' }),
                h('div', { className: 'dbt-cf-half is-bottom' },
                  isNeg ? h('div', { className: 'dbt-cf-bar is-neg', style: { height: `${pct}%` } }) : null,
                ),
                h('strong', { className: `dbt-cf-val dbt-tabular ${isNeg ? 'dbt-canvas-val-danger' : 'dbt-canvas-val-success'}` }, moneyText(node.cumulativeCents)),
                h('span', { className: 'dbt-cf-day dbt-tabular' }, node.dayLabel),
              )
            }),
          ),
        ) : null,
      )
    }

    // 5. Collapsible 2D Sensitivity Matrix (full density only; preserves current lock state!)
    const renderSensitivityMatrix = () => {
      if (density !== 'full') return null
      let colHeaders: string[] = []
      let rows: Array<{ label: string; cells: Array<{ text: string; tone: string }> }> = []

      if (meta.archetypeId === 'trade-epc' && hydrated.tradeEpc) {
        const daysList = [60, 120, 180, 240]
        const rebList = [0, 200, 400]
        colHeaders = rebList.map((r) => formatBpsBig(r))
        rows = daysList.map((d) => ({
          label: `${d} ${t('canvasUnitDays')}`,
          cells: rebList.map((r) => {
            const sim = evaluateDealEconomics(hydrated, { ...patch, customerPayDays: d, rebateRateBps: r })
            return { text: formatBpsBig(sim.primaryMetric.valueBps), tone: verdictTone(sim.verdict) }
          }),
        }))
      } else if (meta.archetypeId === 'recurring-saas' && hydrated.recurringSaas) {
        const discList = [0, 1500, 3000, 4000]
        const yrsList = [1, 2, 3]
        colHeaders = yrsList.map((y) => `${y} ${t('canvasUnitYears')}`)
        rows = discList.map((d) => ({
          label: formatBpsBig(d),
          cells: yrsList.map((y) => {
            // Strictly preserves current renewalLocked state (never silently overrides lock!)
            const sim = evaluateDealEconomics(hydrated, { ...patch, discountBps: d, contractYears: y })
            return { text: `${formatTenthsMonths(sim.primaryMetric.valueTenthsMonth)} ${t('canvasUnitMonths')}`, tone: verdictTone(sim.verdict) }
          }),
        }))
      } else if (meta.archetypeId === 'milestone-mfg' && hydrated.milestoneMfg) {
        const baseQty = hydrated.milestoneMfg.orderQty
        const basePrice = hydrated.milestoneMfg.unitPriceCents
        const qtys = [Math.max(1, Math.round(baseQty * 0.5)), Math.max(1, Math.round(baseQty * 0.75)), baseQty, Math.round(baseQty * 1.5)]
        const prices = [Math.max(100, Math.round(basePrice * 0.9)), basePrice, Math.round(basePrice * 1.1)]
        colHeaders = prices.map((p) => formatCentsBig(p, true))
        rows = qtys.map((q) => ({
          label: String(q),
          cells: prices.map((p) => {
            // Strictly preserves current moqBindingClause state!
            const sim = evaluateDealEconomics(hydrated, { ...patch, orderQty: q, unitPriceCents: p })
            return { text: formatBpsBig(sim.primaryMetric.valueBps), tone: verdictTone(sim.verdict) }
          }),
        }))
      } else if (meta.archetypeId === 'time-material' && hydrated.timeMaterial) {
        const discs = [0, 500, 1000, 1500]
        const idles = [400, 800, 1200, 1600]
        colHeaders = idles.map((i) => formatBpsBig(i))
        rows = discs.map((d) => ({
          label: formatBpsBig(d),
          cells: idles.map((i) => {
            const sim = evaluateDealEconomics(hydrated, { ...patch, discountBps: d, idleRateBps: i })
            return { text: formatBpsBig(sim.primaryMetric.valueBps), tone: verdictTone(sim.verdict) }
          }),
        }))
      }
      if (rows.length === 0) return null

      return h('details', { className: 'dbt-subdetails dbt-canvas-card', 'data-widget': 'sensitivity-matrix' },
        h('summary', null,
          h('span', null, t('canvasMatrixTitle')),
          h(Icon, { name: 'chevron', size: 14 }),
        ),
        h('div', { className: 'dbt-canvas-matrix-wrap' },
          h('table', { className: 'dbt-canvas-matrix dbt-tabular' },
            h('thead', null, h('tr', null, h('th', null, ''), colHeaders.map((c, idx) => h('th', { key: `ch-${idx}` }, c)))),
            h('tbody', null, rows.map((r, rIdx) => h('tr', { key: `r-${rIdx}` },
              h('th', null, r.label),
              r.cells.map((cell, cIdx) => h('td', { key: `c-${cIdx}`, className: `is-${cell.tone}` }, cell.text)),
            ))),
          ),
        ),
      )
    }

    // 6. Clauses + Evidence + Unknowns Clarification
    const renderClausesAndEvidence = () => h('section', { className: 'dbt-canvas-card', 'data-widget': 'clause-and-evidence' },
      h('div', { className: 'dbt-desk-card-head' },
        h('strong', null, `${t('mustNegotiate')} (${res.clauses.length})`),
      ),
      res.clauses.length === 0
        ? h('p', { className: 'dbt-detail-note' }, t('mustNone'))
        : h('ol', { className: 'dbt-must-list' },
          res.clauses.map((c, idx) => h('li', { key: `${c.key}-${idx}` },
            h('span', { className: 'dbt-must-num' }, String(idx + 1)),
            h('span', null, formatClauseLocalized(c, t)),
          )),
        ),
      meta.evidenceRefs.length > 0 ? h('div', { className: 'dbt-chip-row', style: { marginTop: 10 } },
        meta.evidenceRefs.map((ev, idx) => h('button', {
          key: ev.evidenceId ?? idx,
          type: 'button',
          className: 'dbt-evidence-btn',
          onClick: () => onOpenEvidence?.(ev),
        }, h(Icon, { name: 'doc', size: 12 }), `${ev.file}${ev.locator ? ` · ${ev.locator}` : ''}`)),
      ) : null,
      (meta.truncated?.evidence ?? 0) > 0 ? h('p', { className: 'dbt-detail-note', 'data-testid': 'canvas-truncated-evidence' },
        isEn
          ? `${meta.truncated!.evidence} more evidence reference(s) omitted due to display limit.`
          : `另有 ${meta.truncated!.evidence} 条证据因展示上限已裁掉，当前仅展示 ${meta.evidenceRefs.length} 条。`,
      ) : null,
      meta.unknowns.length > 0 || (meta.truncated?.unknowns ?? 0) > 0 ? h('div', { className: 'dbt-canvas-unknowns', 'data-testid': 'canvas-unknowns-box' },
        h('div', { className: 'dbt-desk-card-head' },
          h('strong', null, `${t('needsVerification')} (${meta.unknowns.length + (meta.truncated?.unknowns ?? 0)})`),
          typeof onSendToChat === 'function'
            ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              onClick: () => onSendToChat(isEn
                ? `${meta.title} (${meta.dealId}): ${meta.unknowns.map((u) => u.item).join(', ')} - ${t('canvasClarifyPromptSuffix')}`
                : `${meta.title}（${meta.dealId}）：${meta.unknowns.map((u) => u.item).join('、')} — ${t('canvasClarifyPromptSuffix')}`),
            }, t('canvasAskToClarify'))
            : null,
        ),
        meta.unknowns.map((u, idx) => h('div', { key: `u-${idx}`, className: 'dbt-detail-note' },
          h('strong', null, isEn ? `${u.item}: ` : `${u.item}：`),
          isEn ? `${u.reason} (${u.needed})` : `${u.reason}（${u.needed}）`,
        )),
        (meta.truncated?.unknowns ?? 0) > 0 ? h('p', { className: 'dbt-detail-note', 'data-testid': 'canvas-truncated-unknowns' },
          isEn
            ? `${meta.truncated!.unknowns} more open item(s) omitted due to display limit (showing ${meta.unknowns.length}).`
            : `已裁掉 ${meta.truncated!.unknowns} 条（因展示上限，当前仅展示 ${meta.unknowns.length} 条）。`,
        ) : null,
      ) : null,
    )

    // Full / Sidebar Density Layout
    return h('div', {
      className: `dbt-canvas-root is-${density}`,
      'data-testid': 'deal-canvas-panel',
      'data-archetype': meta.archetypeId,
    },
      h('section', { className: 'dbt-canvas-card', 'data-widget': 'verdict-hero' },
        h('div', { className: 'dbt-desk-card-head' },
          h('div', null,
            h('div', { className: 'dbt-desk-item-eyebrow' }, `${t(archetypeTitleKey(meta.archetypeId))} · ${meta.dealId}`),
            h('h3', { className: 'dbt-desk-item-title' }, meta.title),
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
            h(VerdictBadge, { value: res.verdict, t }),
            h(ConfidenceBadge, { value: res.confidence, t }),
            typeof onSendToChat === 'function'
              ? h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                'data-testid': 'canvas-send-to-chat',
                onClick: () => onSendToChat(buildSendToChatText(meta, res, t)),
              }, t('deskSendBackToChat'))
              : null,
          ),
        ),
        res.fixedDelivery?.historyStress?.triggered ? h('div', { className: 'dbt-bay-alert is-danger', style: { marginTop: 8 } },
          `${t('canvasHistoryStressPrefix')} ${formatPersonDays(res.fixedDelivery.historyStress.currentPersonDays)} → ${formatPersonDays(res.fixedDelivery.historyStress.baselinePersonDays)} (${formatBpsBig(res.fixedDelivery.historyStress.stressMarginBps)})`,
        ) : null,
        h('div', { className: 'dbt-canvas-kpi-grid dbt-tabular' },
          visibleKpis.map((k, idx) => h('div', { key: `fkpi-${idx}`, className: 'dbt-desk-kpi' },
            h('span', { className: 'dbt-desk-kpi-label' }, k.label),
            h('strong', { className: `dbt-desk-kpi-val dbt-canvas-val-${k.tone ?? 'neutral'}` }, k.value),
            k.sub ? h('span', { className: 'dbt-desk-kpi-meta' }, k.sub) : null,
          )),
        ),
      ),
      rulerWidget,
      renderLevers(),
      renderStructureAndCashflow(),
      renderSensitivityMatrix(),
      renderClausesAndEvidence(),
    )
  }

  return { DealCanvasPanel }
}
