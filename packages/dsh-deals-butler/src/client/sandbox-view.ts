import type { ClientEventLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'
import {
  SANDBOX_INPUT_BOUNDS,
  evaluateQuoteSandbox,
  formatBpsAsPercentInput,
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  parsePercentInputToBps,
  parsePersonDaysInputToHundredths,
  parseStrictInt,
  parseWanInputToCents,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
} from '../engine/quote-core.ts'
import { verdictToCode } from '../engine/i18n-codes.ts'
import { DEFAULT_RULES } from '../engine/rules-core.ts'
import { computeCostBreakdownBars, computeSandboxPresets, normalizeQuoteCalcInput } from './cockpit-seams.ts'
import { VERDICT, formatHundredthsDecimal, formatPct, formatTenths, rulerLayout } from './helpers.ts'
import { buildSandboxDraftPrompt, isEnglishTranslator, type SandboxDraftChange } from './handoff-prompts.ts'
import { copyTextWithFeedback, createInstanceIdHook } from './interaction-primitives.ts'

export const SANDBOX_PREFILL_FIELDS = [
  'quoteWan',
  'personDays',
  'warrantyYears',
  'fundingDays',
  'advancePct',
] as const

export type SandboxPrefillField = (typeof SANDBOX_PREFILL_FIELDS)[number]

export type QuoteSandboxPrefill = {
  readonly quoteId?: string
} & {
  readonly [K in SandboxPrefillField]?: string
}

function formatWanDraft(raw: unknown): string {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw)) return ''
  const cents = BigInt(raw)
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const wholeWan = abs / 1_000_000n
  const fracWan = (abs % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  const body = fracWan === '' ? wholeWan.toString() : `${wholeWan.toString()}.${fracWan}`
  return neg ? `-${body}` : body
}

function formatHundredthsDraft(raw: unknown): string {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw)) return ''
  return formatHundredthsDecimal(raw)
}

interface QuoteDraft {
  quoteWan: string
  personDays: string
  warrantyYears: string
  fundingDays: string
  advancePct: string
}

interface QuoteRecord extends UnknownRecord {
  readonly quoteId?: string
  readonly project?: string
  readonly projectType?: string
  readonly floorMarginBps?: number
  readonly targetMarginBps?: number
  readonly inputs?: UnknownRecord
  readonly quoteRules?: UnknownRecord
  readonly blueprintOverlay?: Parameters<typeof evaluateQuoteSandbox>[4]
  readonly historyDeviation?: {
    readonly available?: boolean
    readonly projectType?: string
    readonly sampleSize?: number
    readonly thresholdBps?: number
    readonly baseline?: {
      readonly personDaysHundredths?: number | null
      readonly dayRateCents?: number | null
      readonly durationDays?: number | null
    }
  }
}

export interface SandboxProps {
  t: TranslatorFn
  quote?: QuoteRecord | null
  quotes?: readonly QuoteRecord[]
  effectiveRules?: object | null
  onSelectQuote?: (quoteId: string) => void
  onLaunchAsk?: (quote: QuoteRecord | null | undefined, evalResult: unknown) => void
  initialDraft?: QuoteDraft
  prefillParams?: UnknownRecord | null
  onPrefillConsumed?: () => void
  onSandboxStateChange?: (state: unknown) => void
  onInsertDraft?: (text: string) => void
  sessionAction?: ((ctx: { readonly dirty: boolean; readonly evalResult: unknown; readonly draft: QuoteDraft }) => unknown) | null
  portfolioCashContext?: UnknownRecord | null
  estimatedMode?: boolean
  enableBattleCard?: boolean
}

function draftFromQuote(quote: QuoteRecord | null | undefined): QuoteDraft {
  const inputs = (quote?.inputs ?? {}) as Record<string, unknown>
  return {
    quoteWan: formatWanDraft(inputs.quoteAmountCents),
    personDays: formatHundredthsDraft(inputs.personDaysHundredths),
    warrantyYears: typeof inputs.warrantyYears === 'number' && Number.isFinite(inputs.warrantyYears) ? String(inputs.warrantyYears) : '',
    fundingDays: typeof inputs.fundingDays === 'number' && Number.isFinite(inputs.fundingDays) ? String(inputs.fundingDays) : '',
    advancePct: formatHundredthsDraft(inputs.advanceRatioBps),
  }
}

function rulesFromProps(quote: QuoteRecord | null | undefined, effectiveRules: object | null | undefined): QuoteRules {
  const effRec = effectiveRules as UnknownRecord | null | undefined
  const effQuote = effRec?.quote && typeof effRec.quote === 'object' ? effRec.quote as UnknownRecord : null
  const rq = (quote?.quoteRules ?? effQuote ?? DEFAULT_RULES.quote) as Record<string, unknown>
  return {
    floorMarginBps: typeof quote?.floorMarginBps === 'number' ? quote.floorMarginBps : Number(rq.floorMarginBps ?? DEFAULT_RULES.quote.floorMarginBps),
    targetMarginBps: typeof quote?.targetMarginBps === 'number' ? quote.targetMarginBps : Number(rq.targetMarginBps ?? DEFAULT_RULES.quote.targetMarginBps),
    maxStandardWarrantyYears: typeof rq.maxStandardWarrantyYears === 'number' ? rq.maxStandardWarrantyYears : DEFAULT_RULES.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: typeof rq.minAdvanceRatioBps === 'number' ? rq.minAdvanceRatioBps : DEFAULT_RULES.quote.minAdvanceRatioBps,
    fundingDaysAlert: typeof rq.fundingDaysAlert === 'number' ? rq.fundingDaysAlert : DEFAULT_RULES.quote.fundingDaysAlert,
    minHistoricalSamples: typeof rq.minHistoricalSamples === 'number' ? rq.minHistoricalSamples : DEFAULT_RULES.quote.minHistoricalSamples,
    historyDeviationThresholdBps: typeof rq.historyDeviationThresholdBps === 'number'
      ? rq.historyDeviationThresholdBps
      : DEFAULT_RULES.quote.historyDeviationThresholdBps,
  }
}

export function historyBaselineFromQuote(quote: { readonly projectType?: string; readonly historyDeviation?: unknown } | null | undefined, effectiveRules: object | null | undefined): HistoryBaseline | null {
  const effRec = effectiveRules as UnknownRecord | null | undefined
  const dev = quote?.historyDeviation as {
    readonly available?: boolean
    readonly projectType?: string
    readonly sampleSize?: number
    readonly thresholdBps?: number
    readonly baseline?: { readonly personDaysHundredths?: unknown; readonly dayRateCents?: unknown; readonly durationDays?: unknown }
  } | null | undefined
  if (!dev?.available || !dev?.baseline) return null
  const pd = dev.baseline.personDaysHundredths
  const dayRateCents = dev.baseline.dayRateCents
  const durationDays = dev.baseline.durationDays
  if (
    typeof pd !== 'number' || !Number.isSafeInteger(pd) || pd <= 0
    || typeof dayRateCents !== 'number' || !Number.isSafeInteger(dayRateCents) || dayRateCents < 0
    || typeof durationDays !== 'number' || !Number.isSafeInteger(durationDays) || durationDays < 0
  ) {
    return null
  }
  const effQuote = effRec?.quote && typeof effRec.quote === 'object' ? effRec.quote as UnknownRecord : null
  const effThresh = typeof effQuote?.historyDeviationThresholdBps === 'number' ? effQuote.historyDeviationThresholdBps : undefined
  return {
    projectType: String(dev.projectType ?? quote?.projectType ?? ''),
    sampleSize: Number.isInteger(dev.sampleSize) ? (dev.sampleSize ?? 0) : 0,
    personDaysHundredths: pd,
    dayRateCents,
    durationDays,
    thresholdBps: Number.isSafeInteger(dev.thresholdBps)
      ? (dev.thresholdBps ?? DEFAULT_RULES.quote.historyDeviationThresholdBps)
      : (effThresh ?? DEFAULT_RULES.quote.historyDeviationThresholdBps),
  }
}

function tagStyleForPercent(pct: number, staggerBottom = false) {
  const clamped = Math.max(0, Math.min(100, pct))
  if (clamped <= 14) return { left: '0%', transform: 'none', top: staggerBottom ? '20px' : '0', maxWidth: '100%' }
  if (clamped >= 86) return { right: '0%', transform: 'none', top: staggerBottom ? '20px' : '0', maxWidth: '100%' }
  return { left: `${Math.max(4, Math.min(96, clamped))}%`, transform: 'translateX(-50%)', top: staggerBottom ? '20px' : '0', maxWidth: '100%' }
}

export function createSandboxComponents(React: ReactLike, ui: UiPrimitives) {
  const { h, Badge, VerdictBadge } = ui
  const { useEffect, useState } = React
  const useInstanceId = createInstanceIdHook(React)
  const useMemo: <T>(factory: () => T, deps: readonly unknown[]) => T = React.useMemo
    ? (<T,>(factory: () => T, deps: readonly unknown[]) => React.useMemo!(factory, deps))
    : (<T,>(factory: () => T) => factory())
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))

  function MarginRuler({ t, baseMarginBps, simMarginBps, stressMarginBps = null, floorMarginBps, targetMarginBps }: {
    t: TranslatorFn
    baseMarginBps: number | null
    simMarginBps: number | null
    stressMarginBps?: number | null
    floorMarginBps: number
    targetMarginBps: number
  }) {
    const layout = rulerLayout({ baseMarginBps, simMarginBps, floorMarginBps, targetMarginBps })
    const stressLayout = rulerLayout({ baseMarginBps: stressMarginBps, simMarginBps: null, floorMarginBps, targetMarginBps }).base
    const segNeg = layout.zeroPercent
    const segLow = Math.max(0, layout.floorPercent - layout.zeroPercent)
    const segCond = Math.max(0, layout.targetPercent - layout.floorPercent)
    const segGood = Math.max(0, 100 - layout.targetPercent)
    const markersClose = layout.base.present && layout.sim.present
      && Math.abs(layout.base.percent - layout.sim.percent) < 18

    const baseLabel = layout.base.present
      ? `${layout.base.clamped === 'low' ? '← ' : ''}${t('rulerBase')} ${formatPct(baseMarginBps)}${layout.base.clamped === 'high' ? ' →' : ''}`
      : null
    const simLabel = layout.sim.present
      ? `${layout.sim.clamped === 'low' ? '← ' : ''}${t('rulerSim')} ${formatPct(simMarginBps)}${layout.sim.clamped === 'high' ? ' →' : ''}`
      : null

    return h('div', { className: 'dbt-ruler-wrap', 'data-testid': 'margin-ruler' },
      h('div', {
        className: 'dbt-ruler-labels-top',
        style: markersClose ? { height: '42px' } : undefined,
      },
        baseLabel ? h('span', {
          className: 'dbt-ruler-tag dbt-ruler-tag-base',
          style: tagStyleForPercent(layout.base.percent, false),
        }, baseLabel) : null,
        simLabel ? h('span', {
          className: 'dbt-ruler-tag dbt-ruler-tag-sim',
          style: tagStyleForPercent(layout.sim.percent, markersClose),
        }, simLabel) : null,
      ),
      h('div', { className: 'dbt-ruler-track', role: 'img', 'aria-label': `${t('quoteTrueMargin')} ${formatPct(simMarginBps)}` },
        h('span', { className: 'dbt-ruler-seg-neg', style: { width: `${segNeg}%` } }),
        h('span', { className: 'dbt-ruler-seg-low', style: { width: `${segLow}%` } }),
        h('span', { className: 'dbt-ruler-seg-cond', style: { width: `${segCond}%` } }),
        h('span', { className: 'dbt-ruler-seg-good', style: { width: `${segGood}%` } }),
        h('span', { className: 'dbt-ruler-marker', style: { left: `${layout.zeroPercent}%`, opacity: 0.45 } }),
        h('span', { className: 'dbt-ruler-marker', style: { left: `${layout.floorPercent}%`, opacity: 0.65 } }),
        h('span', { className: 'dbt-ruler-marker', style: { left: `${layout.targetPercent}%`, opacity: 0.65 } }),
        stressLayout.present ? h('span', {
          className: 'dbt-ruler-marker dbt-ruler-marker-stress',
          'data-testid': 'margin-ruler-stress',
          'aria-label': `${t('v8.stressMarker')} ${formatPct(stressMarginBps)}`,
          style: { left: `${stressLayout.percent}%` },
        }) : null,
        layout.base.present ? h('span', { className: 'dbt-ruler-marker', style: { left: `${layout.base.percent}%` } }) : null,
        layout.sim.present ? h('span', { className: 'dbt-ruler-marker dbt-ruler-marker-sim', style: { left: `${layout.sim.percent}%` } }) : null,
      ),
      h('div', { className: 'dbt-ruler-labels-bottom' },
        ui.Tooltip ? h(ui.Tooltip, { content: `${t('rulerBreakEven')} (0%)`, placement: 'below' }, t('rulerBreakEven')) : h('span', null, t('rulerBreakEven')),
        ui.Tooltip ? h(ui.Tooltip, { content: `${t('rulerFloor')} ${formatPct(floorMarginBps)}`, placement: 'below' }, `${t('rulerFloor')} ${formatPct(floorMarginBps)}`) : h('span', null, `${t('rulerFloor')} ${formatPct(floorMarginBps)}`),
        ui.Tooltip ? h(ui.Tooltip, { content: `${t('rulerTarget')} ${formatPct(targetMarginBps)}`, placement: 'below' }, `${t('rulerTarget')} ${formatPct(targetMarginBps)}`) : h('span', null, `${t('rulerTarget')} ${formatPct(targetMarginBps)}`),
      ),
      h('div', { className: 'dbt-ruler-ticks' },
        h('span', null, '-10%'),
        h('span', null, '0%'),
        h('span', null, '10%'),
        h('span', null, '20%'),
        h('span', null, '30%'),
      ),
      layout.base.clamped === 'low' || layout.sim.clamped === 'low'
        ? h('div', { className: 'dbt-detail-note' }, t('rulerClampedLow'))
        : null,
      layout.base.clamped === 'high' || layout.sim.clamped === 'high'
        ? h('div', { className: 'dbt-detail-note' }, t('rulerClampedHigh'))
        : null,
    )
  }

  function QuoteSandboxPanel({
    t,
    quote,
    quotes,
    onSelectQuote,
    effectiveRules,
    initialDraft,
    prefillParams,
    onPrefillConsumed,
    onSandboxStateChange,
    onInsertDraft,
    sessionAction,
    portfolioCashContext,
    estimatedMode = false,
    enableBattleCard = false,
  }: SandboxProps) {
    const quoteInputKey = JSON.stringify(quote?.inputs ?? null)
    const instanceId = useInstanceId('dbt-sb')
    const baseDraft = useMemo(() => draftFromQuote(quote), [quote?.quoteId, quoteInputKey])
    const [draft, setDraft] = useState<QuoteDraft>(() => initialDraft ?? baseDraft)
    const [showBattleCard, setShowBattleCard] = useState(false)
    const [battleCopied, setBattleCopied] = useState<'idle' | 'ok' | 'err'>('idle')
    const [draftFeedback, setDraftFeedback] = useState<string | null>(null)
    const lastGoodRef = useRef<ReturnType<typeof evaluateQuoteSandbox> | null>(null)
    const lastQuoteIdRef = useRef(quote?.quoteId)
    const lastQuoteInputRef = useRef(quoteInputKey)

    useEffect(() => {
      if (initialDraft !== undefined) return
      if (lastQuoteIdRef.current !== quote?.quoteId || lastQuoteInputRef.current !== quoteInputKey) {
        lastQuoteIdRef.current = quote?.quoteId
        lastQuoteInputRef.current = quoteInputKey
        setDraft(draftFromQuote(quote))
        setShowBattleCard(false)
        setBattleCopied('idle')
        setDraftFeedback(null)
        lastGoodRef.current = null
      }
    }, [quote?.quoteId, quoteInputKey, initialDraft])

    useEffect(() => {
      if (!prefillParams || (prefillParams.quoteId && prefillParams.quoteId !== quote?.quoteId)) return
      const prefill = prefillParams as QuoteSandboxPrefill
      const patch: Partial<Record<SandboxPrefillField, string>> = {}
      for (const field of SANDBOX_PREFILL_FIELDS) {
        const value = prefill[field]
        if (value !== undefined && value !== null && String(value) !== '') {
          patch[field] = String(value)
        }
      }
      if (Object.keys(patch).length > 0) {
        setDraft((prev) => ({ ...prev, ...patch }))
      }
      if (typeof onPrefillConsumed === 'function') onPrefillConsumed()
    }, [prefillParams, quote?.quoteId])

    const baseInput = useMemo(
      () => normalizeQuoteCalcInput(quote, effectiveRules),
      [quote, effectiveRules],
    )
    const rules = rulesFromProps(quote, effectiveRules)
    const quoteOverlay = quote?.blueprintOverlay
    const historyBaseline = historyBaselineFromQuote(quote, effectiveRules)
    const scenarioPresets = useMemo(() => computeSandboxPresets(quote, effectiveRules), [quote, effectiveRules])

    const validation = useMemo(() => {
      if (!baseInput) return { ok: false, errors: [{ field: 'quote', message: t('quoteNone') }], patch: null }
      const errors: { field: string; message: string }[] = []
      const quoteRes = parseWanInputToCents(draft.quoteWan)
      if (!quoteRes.ok) errors.push({ field: 'quoteWan', message: t('sandboxErrQuoteWan') })
      const pdRes = parsePersonDaysInputToHundredths(draft.personDays)
      if (!pdRes.ok) errors.push({ field: 'personDays', message: t('sandboxErrPersonDays') })
      const warRes = parseStrictInt(draft.warrantyYears, SANDBOX_INPUT_BOUNDS.warrantyYearsMin, SANDBOX_INPUT_BOUNDS.warrantyYearsMax, t('sandboxWarrantyYears'))
      if (!warRes.ok) errors.push({ field: 'warrantyYears', message: t('sandboxErrWarranty') })
      const fundRes = parseStrictInt(draft.fundingDays, SANDBOX_INPUT_BOUNDS.fundingDaysMin, SANDBOX_INPUT_BOUNDS.fundingDaysMax, t('sandboxFundingDays'))
      if (!fundRes.ok) errors.push({ field: 'fundingDays', message: t('sandboxErrFunding') })
      const advRes = parsePercentInputToBps(draft.advancePct)
      if (!advRes.ok) errors.push({ field: 'advancePct', message: t('sandboxErrAdvancePct') })

      if (errors.length > 0 || !quoteRes.ok || !pdRes.ok || !warRes.ok || !fundRes.ok || !advRes.ok) {
        return { ok: false, errors, patch: null }
      }
      return {
        ok: true,
        errors: [],
        patch: {
          quoteAmountCents: quoteRes.value,
          personDaysHundredths: pdRes.value,
          warrantyYears: warRes.value,
          fundingDays: fundRes.value,
          advanceRatioBps: advRes.value,
        },
      }
    }, [baseInput, draft])

    const evalResult = useMemo(() => {
      if (!baseInput) return null
      if (!validation.ok || !validation.patch) {
        if (lastGoodRef.current) return lastGoodRef.current
        return evaluateQuoteSandbox(baseInput, {}, rules, historyBaseline, quoteOverlay)
      }
      const next = evaluateQuoteSandbox(baseInput, validation.patch, rules, historyBaseline, quoteOverlay)
      lastGoodRef.current = next
      return next
    }, [baseInput, validation, rules, historyBaseline, quoteOverlay])

    useEffect(() => {
      if (typeof onSandboxStateChange !== 'function') return
      onSandboxStateChange({
        dirty: !validation.ok,
        isModified: Boolean(evalResult?.isModified),
        quoteId: quote?.quoteId ?? null,
        patch: validation.ok ? validation.patch : null,
        draft,
        summary: evalResult ? {
          simVerdict: evalResult.sim.verdict,
          simMarginText: formatBpsBig(evalResult.sim.costs.grossMarginBps),
          baseMarginText: formatBpsBig(evalResult.base.costs.grossMarginBps),
          simPriceText: formatCentsBig(evalResult.sim.input.quoteAmountCents, true),
        } : null,
      })
    }, [validation.ok, evalResult, quote?.quoteId, draft])

    if (!quote || !baseInput || !evalResult) return null

    const errMap = new Map(validation.errors.map((e) => [e.field, e.message]))
    const isDirty = !validation.ok
    const unsolvable = evalResult.sim.floor.priceCents === null || evalResult.sim.target.priceCents === null
    const setField = (key: keyof QuoteDraft, value: string) => {
      setBattleCopied('idle')
      setDraftFeedback(null)
      setDraft((prev) => ({ ...prev, [key]: value }))
    }
    const baseMarginNum = evalResult.base.costs.grossMarginBps === null ? null : Number(evalResult.base.costs.grossMarginBps)
    const simMarginNum = evalResult.sim.costs.grossMarginBps === null ? null : Number(evalResult.sim.costs.grossMarginBps)
    const stressMarginNum = evalResult.historyStress?.triggered && evalResult.historyStress.stressMarginBps !== null
      ? Number(evalResult.historyStress.stressMarginBps)
      : null
    const cashCtx = portfolioCashContext && typeof portfolioCashContext === 'object' ? portfolioCashContext : null
    const overdueCash = typeof cashCtx?.overdueCents === 'number' && cashCtx.overdueCents > 0 ? cashCtx.overdueCents : null
    const unscheduledCash = typeof cashCtx?.unscheduledCents === 'number' && cashCtx.unscheduledCents > 0 ? cashCtx.unscheduledCents : null
    const quoteList = Array.isArray(quotes) ? quotes : []
    const buildBattleCardText = (): string => {
      const simIn = evalResult.sim.input
      const lines = [
        `${quote.customer || quote.project || quote.quoteId} · ${t('v8.battleCardTitle')}`,
        `${t('v8.battleAnchorPrice')}: ${evalResult.sim.target.priceCents === null ? '—' : formatCentsBig(evalResult.sim.target.priceCents, true)}`,
        `${t('v8.battleFloorLine')}: ${evalResult.sim.floor.priceCents === null ? '—' : formatCentsBig(evalResult.sim.floor.priceCents, true)}`,
        `${t('v8.battleCurrentSim')}: ${formatCentsBig(simIn.quoteAmountCents, true)} · ${formatBpsBig(evalResult.sim.costs.grossMarginBps)} (${(() => { const code = evalResult.sim.verdictCode ?? verdictToCode(evalResult.sim.verdict); return VERDICT[code] ? t(VERDICT[code].key) : evalResult.sim.verdict })()})`,
        `${t('v8.battleTerms')}: ${formatBpsBig(BigInt(simIn.advanceRatioBps))} / ${simIn.fundingDays}${t('v8.daysUnit')} / ${simIn.warrantyYears}${t('v8.yearsUnit')}`,
      ]
      if (evalResult.historyStress?.triggered) {
        lines.push(`${t('sandboxStressTitle')}: ${formatBpsBig(evalResult.historyStress.stressMarginBps)}`)
      }
      if (evalResult.sim.mustNegotiate.length > 0) {
        lines.push(`${t('mustNegotiate')}:`)
        for (const item of evalResult.sim.mustNegotiate) {
          lines.push(`- ${item.label}: ${item.demand}`)
        }
      }
      lines.push(t('v8.battleReadonlyNote'))
      return lines.join('\n')
    }

    return h('div', { className: 'dbt-sandbox', 'data-testid': 'quote-sandbox' },
      estimatedMode ? h('div', { className: 'dbt-v8-rough-banner', role: 'note', 'data-testid': 'v8-rough-sandbox-badge' },
        h('strong', null, t('v8.roughBadge')),
        ' ',
        t('v8.roughNote'),
      ) : null,
      overdueCash !== null || unscheduledCash !== null ? h('div', { className: 'dbt-v8-cash-pressure', role: 'note', 'data-testid': 'v8-portfolio-cash-note' },
        h('strong', null, t('v8.portfolioCashTitle')),
        ' ',
        overdueCash !== null
          ? `${t('v8.portfolioOverduePrefix')} ${formatCentsBig(overdueCash, true)}`
          : null,
        overdueCash !== null && unscheduledCash !== null
          ? ' · '
          : null,
        unscheduledCash !== null
          ? `${t('v8.portfolioUnscheduledPrefix')} ${formatCentsBig(unscheduledCash, true)}`
          : null,
      ) : null,
      h('div', { className: 'dbt-sandbox-head' },
        h('div', null,
          h('h4', { className: 'dbt-sandbox-title' }, t('sandboxTitle')),
          h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } }, t('sandboxHint')),
        ),
        h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
          quoteList.length > 1 && typeof onSelectQuote === 'function'
            ? h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 'var(--dbt-fs-11)', color: 'var(--dbt-muted)' } },
              t('sandboxSelectQuote'),
              h('select', {
                className: 'dbt-input',
                style: { width: 'auto', padding: '3px 6px', fontSize: 'var(--dbt-fs-11)' },
                value: quote.quoteId,
                onChange: (e: ClientEventLike) => onSelectQuote?.(String(e.target?.value ?? '')),
              }, quoteList.map((q) => h('option', { key: q.quoteId, value: q.quoteId }, `${q.quoteId} · ${q.project}`))),
            )
            : null,
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            onClick: () => setDraft(draftFromQuote(quote)),
          }, t('sandboxReset')),
          enableBattleCard ? h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'v8-battle-card-toggle',
            'aria-expanded': showBattleCard,
            onClick: () => { setShowBattleCard((v: boolean) => !v); setBattleCopied('idle') },
          }, t('v8.battleCardToggle')) : null,
          sessionAction ? sessionAction({ dirty: isDirty, evalResult, draft }) : null,
        ),
      ),

      h(MarginRuler, {
        t,
        baseMarginBps: baseMarginNum,
        simMarginBps: simMarginNum,
        stressMarginBps: stressMarginNum,
        floorMarginBps: rules.floorMarginBps,
        targetMarginBps: rules.targetMarginBps,
      }),
      enableBattleCard && showBattleCard ? h('div', { className: 'dbt-v8-battle-card', 'data-testid': 'v8-battle-card' },
        h('div', { className: 'dbt-v8-battle-head' },
          h('strong', null, t('v8.battleCardTitle')),
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            onClick: () => {
              const text = buildBattleCardText()
              void copyTextWithFeedback(text).then((res) => setBattleCopied(res.ok ? 'ok' : 'err'))
            },
          }, battleCopied === 'ok' ? t('v8.copied') : (battleCopied === 'err' ? t('copyFailed') : t('v8.copyBtn'))),
        ),
        h('pre', { className: 'dbt-v8-battle-pre' }, buildBattleCardText()),
        h('p', { className: 'dbt-detail-note' }, t('v8.battleReadonlyNote')),
      ) : null,

      scenarioPresets.length > 0 ? h('div', { className: 'dbt-scenario-row', 'data-testid': 'sandbox-scenario-pills' },
        scenarioPresets.map((preset) => {
          const scenarioLabel = preset.id === 'base'
            ? t('sandboxScenarioBase')
            : preset.id === 'floor'
              ? `${t('sandboxScenarioFloor')} ${preset.pctLabel ?? ''}`
              : preset.id === 'target'
                ? `${t('sandboxScenarioTarget')} ${preset.pctLabel ?? ''}`
                : `${t('sandboxScenarioStress')} · ${preset.fundingDays}${t('fusionPreflightDays')}`
          return h('button', {
            key: preset.id,
            type: 'button',
            disabled: Boolean(preset.unsolvable || preset.quoteAmountCents === null),
            className: `dbt-scenario-pill${preset.verdictCode === 'reject' ? ' is-bad' : ''}`,
            'data-scenario-id': preset.id,
            onClick: () => {
              if (preset.unsolvable || preset.quoteAmountCents === null) return
              const wholeWan = preset.quoteAmountCents / 1_000_000n
              const fracWan = (preset.quoteAmountCents % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
              setBattleCopied('idle')
              setDraftFeedback(null)
              setDraft({
                ...baseDraft,
                quoteWan: fracWan === '' ? wholeWan.toString() : `${wholeWan.toString()}.${fracWan}`,
                warrantyYears: String(preset.warrantyYears),
                fundingDays: String(preset.fundingDays),
              })
            },
          },
            h('span', null, scenarioLabel),
            h('strong', { className: 'dbt-tabular' }, preset.unsolvable || preset.grossMarginBps === null ? t('sandboxUnsolvableTitle') : formatBpsBig(preset.grossMarginBps)),
          )
        }),
      ) : null,

      h('div', { className: 'dbt-detail-title' }, t('sandboxFormulaGroup')),
      h('div', { className: 'dbt-sandbox-grid' },
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: `${instanceId}-wan-${quote.quoteId}` }, t('sandboxQuoteWan')),
          h('input', {
            id: `${instanceId}-wan-${quote.quoteId}`,
            type: 'text',
            inputMode: 'decimal',
            className: 'dbt-input',
            'data-sandbox-field': 'quoteWan',
            'aria-invalid': errMap.has('quoteWan') ? 'true' : undefined,
            value: draft.quoteWan,
            onChange: (e: ClientEventLike) => setField('quoteWan', String(e.target?.value ?? '')),
          }),
          h('div', { className: 'dbt-chip-row' },
            (() => {
              const baseWanBig = BigInt(baseInput.quoteAmountCents) / 1_000_000n
              const safeBase = baseWanBig > 0n ? baseWanBig : 1n
              const candidates = [
                (safeBase * 95n) / 100n,
                safeBase,
                (safeBase * 105n + 99n) / 100n,
              ].map((v) => String(v > 0n ? v : 1n))
              return [...new Set(candidates)]
            })().map((preset) => {
              const btn = h('button', {
                key: preset,
                type: 'button',
                className: 'dbt-chip-btn',
                onClick: () => setField('quoteWan', preset),
              }, `${preset}`)
              return ui.Tooltip ? h(ui.Tooltip, { key: preset, content: `${t('sandboxPresetTip')}: ${preset}`, placement: 'above' }, btn) : btn
            }),
          ),
          errMap.has('quoteWan') ? h('span', { className: 'dbt-field-err' }, errMap.get('quoteWan')) : null,
        ),
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: `${instanceId}-pd-${quote.quoteId}` }, t('sandboxPersonDays')),
          h('input', {
            id: `${instanceId}-pd-${quote.quoteId}`,
            type: 'text',
            inputMode: 'decimal',
            className: 'dbt-input',
            'data-sandbox-field': 'personDays',
            'aria-invalid': errMap.has('personDays') ? 'true' : undefined,
            value: draft.personDays,
            onChange: (e: ClientEventLike) => setField('personDays', String(e.target?.value ?? '')),
          }),
          h('div', { className: 'dbt-chip-row' },
            (() => {
              const baseHundredths = Math.max(1, baseInput.personDaysHundredths)
              const plus20Hundredths = Math.max(1, Number((BigInt(baseHundredths) * 120n + 50n) / 100n))
              const list = [formatBpsAsPercentInput(baseHundredths), formatBpsAsPercentInput(plus20Hundredths)]
              if (historyBaseline && historyBaseline.personDaysHundredths > 0) {
                list.push(formatBpsAsPercentInput(historyBaseline.personDaysHundredths))
              }
              return [...new Set(list)]
            })().map((preset) => {
              const btn = h('button', {
                key: preset,
                type: 'button',
                className: 'dbt-chip-btn',
                onClick: () => setField('personDays', preset),
              }, preset)
              return ui.Tooltip ? h(ui.Tooltip, { key: preset, content: `${t('sandboxPresetTip')}: ${preset}`, placement: 'above' }, btn) : btn
            }),
          ),
          errMap.has('personDays') ? h('span', { className: 'dbt-field-err' }, errMap.get('personDays')) : null,
        ),
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: `${instanceId}-war-${quote.quoteId}` }, t('sandboxWarrantyYears')),
          h('input', {
            id: `${instanceId}-war-${quote.quoteId}`,
            type: 'text',
            inputMode: 'numeric',
            className: 'dbt-input',
            'data-sandbox-field': 'warrantyYears',
            'aria-invalid': errMap.has('warrantyYears') ? 'true' : undefined,
            value: draft.warrantyYears,
            onChange: (e: ClientEventLike) => setField('warrantyYears', String(e.target?.value ?? '')),
          }),
          h('div', { className: 'dbt-chip-row' },
            ['1', '2', '3', '5'].map((preset) => {
              const btn = h('button', {
                key: preset,
                type: 'button',
                className: 'dbt-chip-btn',
                onClick: () => setField('warrantyYears', preset),
              }, `${preset}`)
              return ui.Tooltip ? h(ui.Tooltip, { key: preset, content: `${t('sandboxPresetTip')}: ${preset}`, placement: 'above' }, btn) : btn
            }),
          ),
          errMap.has('warrantyYears') ? h('span', { className: 'dbt-field-err' }, errMap.get('warrantyYears')) : null,
        ),
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: `${instanceId}-fund-${quote.quoteId}` }, t('sandboxFundingDays')),
          h('input', {
            id: `${instanceId}-fund-${quote.quoteId}`,
            type: 'text',
            inputMode: 'numeric',
            className: 'dbt-input',
            'data-sandbox-field': 'fundingDays',
            'aria-invalid': errMap.has('fundingDays') ? 'true' : undefined,
            value: draft.fundingDays,
            onChange: (e: ClientEventLike) => setField('fundingDays', String(e.target?.value ?? '')),
          }),
          h('div', { className: 'dbt-chip-row' },
            ['60', '120', '180'].map((preset) => {
              const btn = h('button', {
                key: preset,
                type: 'button',
                className: 'dbt-chip-btn',
                onClick: () => setField('fundingDays', preset),
              }, `${preset}`)
              return ui.Tooltip ? h(ui.Tooltip, { key: preset, content: `${t('sandboxPresetTip')}: ${preset}`, placement: 'above' }, btn) : btn
            }),
          ),
          errMap.has('fundingDays') ? h('span', { className: 'dbt-field-err' }, errMap.get('fundingDays')) : null,
        ),
      ),

      h('div', { className: 'dbt-cashflow-group', 'data-testid': 'sandbox-cashflow-group' },
        h('span', { className: 'dbt-cashflow-label' }, t('sandboxCashflowGroup')),
        h('div', { className: 'dbt-field', style: { maxWidth: 260 } },
          h('label', { htmlFor: `${instanceId}-adv-${quote.quoteId}` }, t('sandboxAdvancePct')),
          h('input', {
            id: `${instanceId}-adv-${quote.quoteId}`,
            type: 'text',
            inputMode: 'decimal',
            className: 'dbt-input',
            'data-sandbox-field': 'advancePct',
            'aria-invalid': errMap.has('advancePct') ? 'true' : undefined,
            value: draft.advancePct,
            onChange: (e: ClientEventLike) => setField('advancePct', String(e.target?.value ?? '')),
          }),
          errMap.has('advancePct') ? h('span', { className: 'dbt-field-err' }, errMap.get('advancePct')) : null,
        ),
      ),

      isDirty ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'sandbox-dirty-banner' },
        h('strong', null, t('sandboxDirtyBanner')),
        ' ',
        validation.errors.map((err) => err.message).join('；'),
      ) : null,

      unsolvable ? h('div', { className: 'dbt-sandbox-banner unsolvable', role: 'status', 'data-testid': 'unsolvable-notice' },
        h('strong', null, t('sandboxUnsolvableTitle')),
        '：',
        evalResult.sim.floor.reason ?? evalResult.sim.target.reason ?? '',
      ) : null,

      evalResult.historyStress?.triggered ? h('div', { className: 'dbt-sandbox-banner stress', role: 'status', 'data-testid': 'history-stress-guard' },
        h('strong', null, t('sandboxStressTitle')),
        ' · ',
        `${t('sandboxStressNote')} ${formatPersonDays(evalResult.historyStress.baselinePersonDays)} ${t('sandboxStressPersonDaysUnit')} (${t('sandboxStressDeviation')} ${formatBpsBig(evalResult.historyStress.deviationBps)}) → ${t('sandboxStressMargin')} ${formatBpsBig(evalResult.historyStress.stressMarginBps)} · ${t('sandboxStressVerdict')}: `,
        h(VerdictBadge, { value: evalResult.historyStress.stressVerdict, t }),
      ) : null,

      h('div', { className: `dbt-sandbox-results${isDirty ? ' stale' : ''}` },
        h('div', { className: 'dbt-sandbox-compare' },
          h('div', null,
            h('div', { className: 'dbt-metric-label' }, `${t('sandboxBaseCol')} · ${t('quoteTrueMargin')}`),
            h('div', { className: 'dbt-metric-value' }, formatBpsBig(evalResult.base.costs.grossMarginBps)),
            h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } },
              h(VerdictBadge, { value: evalResult.base.verdict, t }),
            ),
          ),
          h('div', null,
            h('div', { className: 'dbt-metric-label' }, `${t('sandboxSimCol')} · ${t('quoteTrueMargin')}`),
            h('div', { className: `dbt-metric-value${evalResult.sim.verdictCode === 'reject' ? ' negative' : ''}` }, formatBpsBig(evalResult.sim.costs.grossMarginBps)),
            h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } },
              h(VerdictBadge, { value: evalResult.sim.verdict, t }),
            ),
          ),
          h('div', null,
            h('div', { className: 'dbt-metric-label' }, `${t('sandboxDeltaCol')}`),
            h('div', { className: 'dbt-metric-value' }, formatSignedBpsBig(evalResult.marginDeltaBps)),
            h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } },
              `${t('sandboxProfitDelta')} ${formatSignedCentsBig(evalResult.profitDeltaCents, true)}`,
            ),
          ),
        ),
        h('div', { className: 'dbt-quote-prices', style: { marginTop: 8 } },
          `${t('exactFloorPriceNote')} · ${t('quoteFloorPrice')} `,
          h('strong', null, evalResult.sim.floor.priceCents === null ? '—' : formatCentsBig(evalResult.sim.floor.priceCents, true)),
          ` · ${t('quoteTargetPrice')} `,
          h('strong', null, evalResult.sim.target.priceCents === null ? '—' : formatCentsBig(evalResult.sim.target.priceCents, true)),
          evalResult.sim.mustNegotiate.length > 0
            ? h(Badge, { tone: 'warn' }, `${evalResult.sim.mustNegotiate.length} ${t('mustCount')}`)
            : null,
        ),
        (() => {
          const bars = computeCostBreakdownBars(evalResult.sim)
          if (bars.length === 0) return null
          const hasLoss = bars.some((seg) => seg.tone === 'loss')
          return h('div', { className: 'dbt-cost-bars', 'data-testid': 'sandbox-cost-bars' },
            h('div', { className: `dbt-cost-track${hasLoss ? ' is-loss' : ''}` },
              bars.filter((seg) => seg.cents > 0n && seg.tone !== 'loss').map((seg) => h('span', {
                key: seg.key,
                className: `dbt-cost-seg is-${seg.tone}`,
                style: { width: `${formatTenths(Math.max(20, seg.pctTenths))}%` },
                title: `${t(seg.labelKey)} ${formatCentsBig(seg.cents, true)}`,
              })),
            ),
            h('div', { className: 'dbt-cost-legend' },
              bars.map((seg) => h('span', { key: seg.key, className: `dbt-cost-item is-${seg.tone}` },
                h('i', { className: 'dbt-cost-dot', 'aria-hidden': true }),
                `${t(seg.labelKey)} `,
                h('strong', { className: 'dbt-tabular' }, `${seg.tone === 'loss' || seg.tone === 'credit' ? '-' : ''}${formatTenths(seg.pctTenths)}%`),
              )),
            ),
          )
        })(),
        evalResult.sim.mustNegotiate.length > 0 && typeof onInsertDraft === 'function' ? h('div', { className: 'dbt-must-list', 'data-testid': 'sandbox-must-negotiate' },
          h('div', { className: 'dbt-detail-title' }, t('mustNegotiate')),
          h('ul', null,
            evalResult.sim.mustNegotiate.map((item) => h('li', { key: item.key },
              h('strong', null, `${item.label}：`),
              item.demand,
            )),
          ),
        ) : null,
        typeof onInsertDraft === 'function' ? h('div', { className: 'dbt-sandbox-draft-row' },
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-btn-primary',
            'data-testid': 'sandbox-insert-draft-btn',
            disabled: isDirty,
            onClick: () => {
              const isEn = isEnglishTranslator(t)
              const entity = String(quote.customer || quote.project || quote.quoteId)
              const title = isEn ? `${entity} (${quote.quoteId})` : `${entity}（${quote.quoteId}）`
              const baseIn = evalResult.base.input
              const simIn = evalResult.sim.input
              const changes: SandboxDraftChange[] = []
              if (simIn.quoteAmountCents !== baseIn.quoteAmountCents) {
                changes.push({ kind: 'amount', from: formatCentsBig(baseIn.quoteAmountCents, true), to: formatCentsBig(simIn.quoteAmountCents, true) })
              }
              if (simIn.personDaysHundredths !== baseIn.personDaysHundredths) {
                changes.push({ kind: 'personDays', from: formatPersonDays(baseIn.personDaysHundredths), to: formatPersonDays(simIn.personDaysHundredths) })
              }
              if (simIn.advanceRatioBps !== baseIn.advanceRatioBps) {
                changes.push({ kind: 'advance', from: formatBpsBig(BigInt(baseIn.advanceRatioBps)), to: formatBpsBig(BigInt(simIn.advanceRatioBps)) })
              }
              if (simIn.warrantyYears !== baseIn.warrantyYears) {
                changes.push({ kind: 'warranty', from: String(baseIn.warrantyYears), to: String(simIn.warrantyYears) })
              }
              if (simIn.fundingDays !== baseIn.fundingDays) {
                changes.push({ kind: 'funding', from: String(baseIn.fundingDays), to: String(simIn.fundingDays) })
              }
              const verdictEntry = VERDICT[evalResult.sim.verdictCode ?? verdictToCode(evalResult.sim.verdict)]
              const verdictText = verdictEntry ? t(verdictEntry.key) : String(evalResult.sim.verdict)
              onInsertDraft(buildSandboxDraftPrompt(t, {
                title,
                quoteAmountText: formatCentsBig(simIn.quoteAmountCents, true),
                personDaysText: formatPersonDays(simIn.personDaysHundredths),
                advanceText: formatBpsBig(BigInt(simIn.advanceRatioBps)),
                warrantyYears: simIn.warrantyYears,
                fundingDays: simIn.fundingDays,
                trueMarginText: formatBpsBig(evalResult.sim.costs.grossMarginBps),
                verdictText,
                changes,
              }))
              setDraftFeedback(t('draftInserted'))
            },
          }, draftFeedback ? `${draftFeedback} ✓` : t('sandboxInsertDraft')),
        ) : null,
      ),
    )
  }

  return { MarginRuler, QuoteSandboxPanel }
}
