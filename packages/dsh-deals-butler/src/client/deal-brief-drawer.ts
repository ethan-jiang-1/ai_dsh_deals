/**
 * V8.2 L1 Deal Brief Drawer + L2 Progressive Depth (`DealBriefDrawer`).
 *
 * Strictly zero top-level React imports (initialized inside `factory(require)`).
 * Strictly zero explicit `any` and zero nullable money coercion.
 * Preserves 100% of V6.1/V7.2 capabilities:
 * - L2-A: Real `QuoteSandboxPanel` (dual-ruler stress marker, portfolio cash context, battle card)
 *         or transparent rough-estimation sandbox for unquoted negotiating deals.
 * - L2-B: Explicit bridge to V7.2 multi-role `deals_audit_workflow` & Backstage Studio (`archetypeId`).
 * - L2-C: Local-only 4-item qualify checklist (`localStorage`, zero disk write).
 * - L2-D: Full cross-quarter payment milestones & read-only copyable follow-up draft.
 */
import type { DealBoardEvidenceItem, DealBoardItem, DealBoardProjection } from '../engine/deal-board.ts'
import {
  evaluateQuoteSandbox,
  formatBpsBig,
  type QuoteCalcInput,
  type QuoteOverlaySpec,
  type QuoteRules,
} from '../engine/quote-core.ts'
import { DEFAULT_RULES } from '../engine/rules-core.ts'
import {
  focusInitialInsideDialog,
  handleStackedDialogKeyDown,
  isTopStackedDialog,
  registerStackedDialog,
  type DialogContainerLike,
  type DialogFocusableLike,
} from './dialog-focus-trap.ts'
import { VERDICT, formatCompactMoney, formatMoney, formatPct } from './helpers.ts'
import {
  formatLocalizedDealName,
  localizeStageText,
  type QualifyOverridesMap,
} from './deal-board-view.ts'
import type { QuoteSandboxPrefill } from './sandbox-view.ts'

type TranslateFn = (key: string) => string
type CreateElementFn = (
  type: unknown,
  props?: Record<string, unknown> | null,
  ...children: unknown[]
) => unknown

interface ReactLike {
  readonly createElement: CreateElementFn
  readonly useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => void
  readonly useState: <T>(init: T | (() => T)) => [T, (next: T | ((prev: T) => T)) => void]
  readonly useRef?: <T>(init: T) => { current: T }
}

interface UiLike {
  readonly h: CreateElementFn
  readonly Badge: unknown
  readonly Icon: unknown
}

export type L2Mode = 'none' | 'sandbox' | 'qualify' | 'collections'

interface InlineReply {
  readonly question: string
  readonly answer: string
  readonly prefill?: QuoteSandboxPrefill
}

interface QuoteRecordLike {
  readonly quoteId?: string
  readonly project?: string
  readonly customer?: string
  readonly floorMarginBps?: number
  readonly targetMarginBps?: number
  readonly quoteRules?: Partial<QuoteRules>
  readonly blueprintOverlay?: QuoteOverlaySpec
  readonly inputs?: Partial<QuoteCalcInput>
  readonly historyDeviation?: unknown
}

interface SnapshotDataLike {
  readonly asOf?: string
  readonly quarter?: string
  readonly ledgerSignature?: string
  readonly effectiveRules?: {
    readonly quote?: Partial<QuoteRules>
  }
  readonly quotes?: {
    readonly quotes?: readonly QuoteRecordLike[]
  }
  readonly dealBoard?: DealBoardProjection
}

interface EvidenceDrawerPayload {
  readonly kicker: string
  readonly title: string
  readonly sub: string
  readonly triggerId?: string
  readonly focusEvidenceId?: string | null
  readonly groups: readonly {
    readonly label: string
    readonly detail?: string
    readonly evidence: readonly DealBoardEvidenceItem[]
  }[]
}

interface DealBriefDrawerProps {
  readonly t: TranslateFn
  readonly deal: DealBoardItem
  readonly allDeals: readonly DealBoardItem[]
  readonly data: SnapshotDataLike
  readonly initialL2Mode?: L2Mode
  readonly qualifyOverrides: QualifyOverridesMap
  readonly outerDrawerOpen?: boolean
  readonly onToggleQualify: (dealId: string, itemId: string, checked: boolean) => void
  readonly onSelectDeal: (dealId: string) => void
  readonly onClose: () => void
  readonly onOpenEvidence: (payload: EvidenceDrawerPayload) => void
  readonly onLaunchPrompt?: (
    prompt: string,
    anchorMeta?: { anchorId?: string; anchorLabel?: string; autoParkedText?: string },
  ) => void
  readonly onOpenStudioArchetype?: (archetypeId: string) => void
}

function safeBigIntToNumber(v: bigint): number | null {
  const max = BigInt(Number.MAX_SAFE_INTEGER)
  if (v > max || v < -max) return null
  return Number(v)
}

function buildRoughQuote(deal: DealBoardItem, data: SnapshotDataLike): QuoteRecordLike | null {
  const baseAmt = typeof deal.amountCents === 'number' && deal.amountCents > 0 ? deal.amountCents : 500_000_000
  const amtBig = BigInt(baseAmt)
  const directCents = safeBigIntToNumber(amtBig / 2n)
  const avgFundedCents = safeBigIntToNumber((amtBig * 4n) / 10n)
  const dayRateCents = 190_000
  const laborBudgetBig = (amtBig * 22n) / 100n
  const rawEstDays = safeBigIntToNumber(laborBudgetBig / BigInt(dayRateCents))
  if (directCents === null || avgFundedCents === null || rawEstDays === null) return null
  // Keep estimated effort proportional for small deals (min 1 day, never forcing 100 pd onto a ¥10万 deal).
  const estDays = Math.max(1, rawEstDays)
  const rq = data.effectiveRules?.quote ?? DEFAULT_RULES.quote
  return {
    quoteId: `EST-${deal.id}`,
    project: deal.name,
    customer: deal.customer,
    floorMarginBps: typeof rq.floorMarginBps === 'number' ? rq.floorMarginBps : DEFAULT_RULES.quote.floorMarginBps,
    targetMarginBps: typeof rq.targetMarginBps === 'number' ? rq.targetMarginBps : DEFAULT_RULES.quote.targetMarginBps,
    inputs: {
      quoteAmountCents: baseAmt,
      vatRateBps: 900,
      directCostCents: directCents,
      personDaysHundredths: estDays * 100,
      dayRateCents,
      warrantyYears: 2,
      warrantyRateBps: 150,
      avgFundedCents,
      annualCapitalRateBps: 600,
      fundingDays: 90,
      surchargeRateBps: 1200,
      advanceRatioBps: 3000,
      scopeDefined: false,
      plannedDurationDays: 120,
    },
  }
}

function friendlySourceLabel(file: string, kind: string, t: TranslateFn): string {
  if (file.includes('商机表')) return t('v8.sourceFriendly.opportunities')
  if (file.includes('合同')) return t('v8.sourceFriendly.contracts')
  if (file.includes('回款计划')) return t('v8.sourceFriendly.receivables')
  if (file.includes('报价单')) return t('v8.sourceFriendly.quotes')
  if (file.includes('历史项目')) return t('v8.sourceFriendly.history')
  if (file.includes('目标')) return t('v8.sourceFriendly.targets')
  if (file.includes('互动态')) return t('v8.sourceFriendly.interactions')
  if (file.includes('信号')) return t('v8.sourceFriendly.signals')
  if (kind === 'document') return t('v8.sourceFriendly.document')
  return file
}

function localizeVerdict(verdict: string, t: TranslateFn): string {
  const entry = VERDICT[verdict]
  return entry ? t(entry.key) : verdict
}

function formatReadableExcerpt(excerpt: string, t: TranslateFn, kind?: string): string {
  // Snapshot excerpts already store amounts in cents ("金额=1000000000 分"); never multiply them by 100 again.
  if (kind === 'snapshot') {
    return excerpt.replace(/(金额|报价|直接成本|垫资额|合同金额|应回款金额|已回款金额)=([0-9]+)\s*分/g, (_m, key: string, numStr: string) => {
      try {
        const cents = BigInt(numStr)
        if (cents <= BigInt(Number.MAX_SAFE_INTEGER)) {
          return `${key} ${formatCompactMoney(Number(cents), t('v8.walletTableMissing'), t('v8.moneyStyle'))}`
        }
        return `${key} ${numStr}`
      } catch {
        return `${key} ${numStr}`
      }
    })
  }
  const missing = t('v8.walletTableMissing')
  const style = t('v8.moneyStyle')
  return excerpt.replace(/(金额|报价|直接成本|垫资额|合同金额|应回款金额|已回款金额)=([0-9]{5,})(?![0-9.]|\s*分)/g, (_m, key: string, numStr: string) => {
    try {
      const cents = BigInt(numStr) * 100n
      if (cents <= BigInt(Number.MAX_SAFE_INTEGER)) {
        return `${key} ${formatCompactMoney(Number(cents), missing, style)}`
      }
      return `${key} ¥${numStr}`
    } catch {
      return `${key} ${numStr}`
    }
  })
}

function localizeBool(value: string, t: TranslateFn): string {
  if (value === '是') return t('v8.boolYes')
  if (value === '否') return t('v8.boolNo')
  if (value === '未知') return t('v8.boolUnknown')
  return value
}

function humanizeRiskLabel(label: string, t: TranslateFn): string {
  if (/pipeline/i.test(label)) return t('v8.riskPipelineLabel')
  return label
}

function humanizeRiskDetail(detail: string): string {
  return detail.replace(/([+-]?\d+)\s*bps/gi, (_m, raw: string) => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return _m
    const pct = n / 100
    return `${n > 0 ? '+' : ''}${Number.isInteger(pct) ? String(pct) : pct.toFixed(1)}%`
  })
}

function toFullQuoteInput(raw: Partial<QuoteCalcInput> | undefined): QuoteCalcInput | null {
  if (!raw) return null
  if (
    typeof raw.quoteAmountCents !== 'number'
    || typeof raw.vatRateBps !== 'number'
    || typeof raw.directCostCents !== 'number'
    || typeof raw.personDaysHundredths !== 'number'
    || typeof raw.dayRateCents !== 'number'
    || typeof raw.warrantyYears !== 'number'
    || typeof raw.warrantyRateBps !== 'number'
    || typeof raw.avgFundedCents !== 'number'
    || typeof raw.annualCapitalRateBps !== 'number'
    || typeof raw.fundingDays !== 'number'
    || typeof raw.surchargeRateBps !== 'number'
    || typeof raw.advanceRatioBps !== 'number'
    || typeof raw.plannedDurationDays !== 'number'
  ) {
    return null
  }
  return {
    quoteAmountCents: raw.quoteAmountCents,
    vatRateBps: raw.vatRateBps,
    directCostCents: raw.directCostCents,
    personDaysHundredths: raw.personDaysHundredths,
    dayRateCents: raw.dayRateCents,
    warrantyYears: raw.warrantyYears,
    warrantyRateBps: raw.warrantyRateBps,
    avgFundedCents: raw.avgFundedCents,
    annualCapitalRateBps: raw.annualCapitalRateBps,
    fundingDays: raw.fundingDays,
    surchargeRateBps: raw.surchargeRateBps,
    advanceRatioBps: raw.advanceRatioBps,
    scopeDefined: raw.scopeDefined === true ? true : raw.scopeDefined === false ? false : null,
    plannedDurationDays: raw.plannedDurationDays,
  }
}

export function createDealBriefDrawer(
  React: ReactLike,
  ui: UiLike,
  deps: { readonly QuoteSandboxPanel: unknown },
) {
  const { h, Badge, Icon } = ui
  const { useEffect, useState } = React
  const useRef = React.useRef ?? (<T,>(init: T) => ({ current: init }))
  const QuoteSandboxComp = deps.QuoteSandboxPanel as (props: Record<string, unknown>) => unknown

  function DealBriefDrawer({
    t,
    deal,
    allDeals,
    data,
    initialL2Mode = 'none',
    qualifyOverrides,
    outerDrawerOpen = false,
    onToggleQualify,
    onSelectDeal,
    onClose,
    onOpenEvidence,
    onLaunchPrompt,
    onOpenStudioArchetype,
  }: DealBriefDrawerProps) {
    const [l2Mode, setL2Mode] = useState<L2Mode>(initialL2Mode)
    const [askDraft, setAskDraft] = useState('')
    const [replies, setReplies] = useState<readonly InlineReply[]>([])
    const [prefill, setPrefill] = useState<QuoteSandboxPrefill | null>(null)
    const [outlineCopied, setOutlineCopied] = useState(false)
    const drawerRef = useRef<DialogContainerLike | null>(null)
    const closeBtnRef = useRef<DialogFocusableLike | null>(null)
    const onCloseRef = useRef(onClose)
    onCloseRef.current = onClose

    const dealIndex = allDeals.findIndex((d) => d.id === deal.id)
    const prevDeal = dealIndex > 0 ? allDeals[dealIndex - 1] : null
    const nextDeal = dealIndex >= 0 && dealIndex < allDeals.length - 1 ? allDeals[dealIndex + 1] : null

    useEffect(() => {
      setL2Mode(initialL2Mode)
      setReplies([])
      setAskDraft('')
      setPrefill(null)
      setOutlineCopied(false)
    }, [deal.id, initialL2Mode])

    useEffect(() => {
      if (typeof document === 'undefined') return undefined
      const restoreFocusTarget = (document.activeElement as DialogFocusableLike | null) ?? null
      const entry = {
        id: 'v8-deal-drawer',
        getContainer: () => drawerRef.current,
        getInitialFocus: () => closeBtnRef.current,
        onEscape: () => onCloseRef.current(),
        restoreFocusTarget,
      }
      const handle = registerStackedDialog(entry)
      focusInitialInsideDialog(entry)
      const onTrapKey = (ev: KeyboardEvent) => {
        handleStackedDialogKeyDown('v8-deal-drawer', ev)
      }
      document.addEventListener('keydown', onTrapKey, true)
      return () => {
        document.removeEventListener('keydown', onTrapKey, true)
        handle.unregister()
      }
    }, [])

    useEffect(() => {
      if (typeof document === 'undefined' || outerDrawerOpen) return undefined
      const onArrowKey = (ev: KeyboardEvent) => {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return
        if (!isTopStackedDialog('v8-deal-drawer')) return
        const target = ev.target as HTMLElement | null
        const tag = target?.tagName?.toLowerCase() ?? ''
        const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target?.isContentEditable)
        if (inField) return
        if (ev.key === 'ArrowLeft' && prevDeal) {
          ev.preventDefault()
          onSelectDeal(prevDeal.id)
        } else if (ev.key === 'ArrowRight' && nextDeal) {
          ev.preventDefault()
          onSelectDeal(nextDeal.id)
        }
      }
      document.addEventListener('keydown', onArrowKey)
      return () => document.removeEventListener('keydown', onArrowKey)
    }, [outerDrawerOpen, prevDeal?.id, nextDeal?.id, onSelectDeal])

    const formalQuote = deal.quoteId
      ? (data.quotes?.quotes ?? []).find((q) => q.quoteId === deal.quoteId) ?? null
      : null
    const roughQuote = !formalQuote && deal.stage === 'negotiating'
      ? buildRoughQuote(deal, data)
      : null
    const activeSandboxQuote = formalQuote ?? roughQuote
    const rq = formalQuote?.quoteRules ?? data.effectiveRules?.quote ?? DEFAULT_RULES.quote
    const calcRules: QuoteRules = {
      floorMarginBps: typeof formalQuote?.floorMarginBps === 'number'
        ? formalQuote.floorMarginBps
        : (typeof rq.floorMarginBps === 'number' ? rq.floorMarginBps : DEFAULT_RULES.quote.floorMarginBps),
      targetMarginBps: typeof formalQuote?.targetMarginBps === 'number'
        ? formalQuote.targetMarginBps
        : (typeof rq.targetMarginBps === 'number' ? rq.targetMarginBps : DEFAULT_RULES.quote.targetMarginBps),
      maxStandardWarrantyYears: typeof rq.maxStandardWarrantyYears === 'number'
        ? rq.maxStandardWarrantyYears
        : DEFAULT_RULES.quote.maxStandardWarrantyYears,
      minAdvanceRatioBps: typeof rq.minAdvanceRatioBps === 'number'
        ? rq.minAdvanceRatioBps
        : DEFAULT_RULES.quote.minAdvanceRatioBps,
      fundingDaysAlert: typeof rq.fundingDaysAlert === 'number'
        ? rq.fundingDaysAlert
        : DEFAULT_RULES.quote.fundingDaysAlert,
    }

    const missing = t('v8.walletTableMissing')
    const moneyStyle = t('v8.moneyStyle')
    const cashSummary = data.dealBoard?.cashSummary
    const portfolioCashContext = cashSummary
      ? {
        overdueCents: cashSummary.overdueCents,
        unscheduledCents: cashSummary.unscheduledCents,
      }
      : undefined

    const runInlinePreset = (question: string, patch: { personDaysHundredths?: number; advanceRatioBps?: number; fundingDays?: number }) => {
      const fullInput = toFullQuoteInput(formalQuote?.inputs)
      if (!fullInput) {
        setReplies((prev) => [...prev, { question, answer: t('v8.inlineAskNoFormalQuote') }])
        return
      }
      const evalRes = evaluateQuoteSandbox(fullInput, patch, calcRules, null, formalQuote?.blueprintOverlay)
      const marginText = formatBpsBig(evalRes.sim.costs.grossMarginBps)
      const verdictText = localizeVerdict(evalRes.sim.verdict, t)
      setReplies((prev) => [...prev, {
        question,
        answer: `${t('v8.inlineAskResultPrefix')} ${marginText} (${verdictText})`,
        prefill: {
          quoteId: formalQuote?.quoteId,
          ...(patch.personDaysHundredths !== undefined ? { personDays: String(patch.personDaysHundredths / 100) } : {}),
          ...(patch.advanceRatioBps !== undefined ? { advancePct: String(Math.round(patch.advanceRatioBps / 100)) } : {}),
          ...(patch.fundingDays !== undefined ? { fundingDays: String(patch.fundingDays) } : {}),
        },
      }])
    }

    const isEn = t('v8.moneyStyle') === 'en'
    const displayId = deal.sourceId ?? deal.id
    const anchorDisplayId = deal.quoteId ?? displayId
    const localizedTitle = formatLocalizedDealName(
      {
        name: deal.name,
        disambiguationTag: deal.disambiguationTag,
        signedMonth: deal.signedDate ? deal.signedDate.slice(0, 7) : null,
      },
      t,
    )
    const localizedStage = localizeStageText(deal, t)

    const submitFreeAsk = () => {
      const trimmed = askDraft.trim()
      if (!trimmed || !onLaunchPrompt) return
      setAskDraft('')
      onLaunchPrompt(
        isEn ? `${deal.name} (${anchorDisplayId}): ${trimmed}` : `${deal.name}（${anchorDisplayId}）：${trimmed}`,
        {
          anchorId: deal.quoteId ?? deal.id,
          anchorLabel: `${localizedTitle} (${anchorDisplayId})`,
          autoParkedText: trimmed,
        },
      )
    }

    const handleRunWorkflow = () => {
      if (!onLaunchPrompt) return
      const wfHint = deal.primaryWorkflowId ? ` (${deal.primaryWorkflowId})` : ''
      const prompt = isEn
        ? `Please run deals_audit_workflow${wfHint} for "${deal.name}" (ID: ${anchorDisplayId}, archetype: ${deal.archetypeId}) in read-only mode, showing gate-by-gate findings and verified evidence.`
        : `请针对「${deal.name}」（ID: ${anchorDisplayId}，类型: ${deal.archetypeId}）调用 deals_audit_workflow${wfHint} 按本类生意流程执行完整只读多角色核查，展示逐关核验结论与依据。`
      onLaunchPrompt(prompt, {
        anchorId: deal.quoteId ?? deal.id,
        anchorLabel: `${localizedTitle} (${anchorDisplayId})`,
      })
    }

    const archName = t(`v8.archLabel.${deal.archetypeId}`)
    const toneClass = deal.tone === 'danger' ? 'is-danger' : deal.tone === 'warn' ? 'is-warn' : deal.tone === 'ok' ? 'is-ok' : 'is-neutral'
    const headline = deal.quoteSummary?.verdictReason
      || (typeof deal.overdueCents === 'number' && deal.overdueCents > 0
        ? `${t('v8.badgeOverdue')} ${formatCompactMoney(deal.overdueCents, missing, moneyStyle)} (${deal.maxOverdueDays}${t('v8.daysUnit')})`
        : deal.missingCondition || localizedStage)

    const factItems: { readonly label: string; readonly main: string; readonly sub?: string }[] = []
    if (deal.stage === 'past' && deal.pastMeta) {
      factItems.push({
        label: t('v8.drawerFactPast'),
        main: deal.pastMeta.actualMarginBps !== null
          ? `${t('v8.pastActualMargin')} ${formatPct(deal.pastMeta.actualMarginBps)}`
          : t('v8.badgePastClosed'),
        sub: [
          deal.pastMeta.personDaysHundredths !== null ? `${t('v8.pastEffort')} ${deal.pastMeta.personDaysHundredths / 100}${t('v8.personDaysUnit')}` : '',
          deal.pastMeta.durationDays !== null ? `${t('v8.pastDuration')} ${deal.pastMeta.durationDays}${t('v8.daysUnit')}` : '',
          deal.pastMeta.actualCollectionDays !== null ? `${t('v8.pastCollectionDays')} ${deal.pastMeta.actualCollectionDays}${t('v8.daysUnit')}` : '',
        ].filter(Boolean).join(' · ') || undefined,
      })
    } else {
      const hasDistinctQuote = deal.amountCents !== null && deal.quoteAmountCents !== null && deal.quoteAmountCents !== deal.amountCents
      const primaryAmt = deal.amountCents !== null ? deal.amountCents : deal.quoteAmountCents
      factItems.push({
        label: t('v8.drawerFactValue'),
        main: formatCompactMoney(primaryAmt, missing, moneyStyle),
        sub: [
          hasDistinctQuote ? `${t('v8.quotePrefix')} ${formatCompactMoney(deal.quoteAmountCents, missing, moneyStyle)}` : '',
          localizedStage,
          deal.expectedDate ?? deal.signedDate ?? '',
          deal.owner,
        ].filter(Boolean).join(' · ') || undefined,
      })
      if (deal.stage === 'active') {
        factItems.push({
          label: t('v8.drawerFactCash'),
          main: deal.missingContractRecord
            ? t('v8.pendingContract')
            : `${t('v8.walletReceivedSub')} ${formatCompactMoney(deal.receivedCents, missing, moneyStyle)}`,
          sub: typeof deal.unscheduledCents === 'number' && deal.unscheduledCents > 0
            ? `${t('v8.walletUnscheduledPrefix')} ${formatCompactMoney(deal.unscheduledCents, missing, moneyStyle)}`
            : undefined,
        })
      } else if (deal.quoteSummary) {
        const adv = deal.quoteSummary.advanceRatioBps !== null ? `${Math.round(deal.quoteSummary.advanceRatioBps / 100)}%` : '—'
        const days = deal.quoteSummary.fundingDays !== null ? `${deal.quoteSummary.fundingDays}${t('v8.daysUnit')}` : '—'
        factItems.push({
          label: t('v8.drawerFactCash'),
          main: `${formatPct(deal.quoteSummary.trueMarginBps)} (${localizeVerdict(deal.quoteSummary.verdict, t)})`,
          sub: `${adv} / ${days}`,
        })
      } else {
        factItems.push({
          label: t('v8.drawerFactStatus'),
          main: deal.missingCondition || '—',
          sub: `${t('v8.qualDm')}: ${localizeBool(deal.decisionMakerSeen, t)} · ${t('v8.qualBudget')}: ${localizeBool(deal.budgetSeen, t)}`,
        })
      }
      const activeRisks = deal.risks.filter((r) => r.state === '已发现')
      if (activeRisks.length > 0 || deal.missingCondition) {
        factItems.push({
          label: t('v8.drawerFactStatus'),
          main: activeRisks[0] ? humanizeRiskLabel(activeRisks[0].label, t) : deal.missingCondition,
          sub: activeRisks[0]?.detail ? humanizeRiskDetail(activeRisks[0].detail) : undefined,
        })
      }
    }

    const qualifyOverride = qualifyOverrides[deal.id]
    const qualHints: Record<string, string> = {
      dm: t('v8.qualifyDmHint'),
      budget: t('v8.qualifyBudgetHint'),
      blocker: t('v8.qualifyBlockerHint'),
      cap: t('v8.qualifyCapHint'),
    }

    return h('div', { className: 'dbt-v8-drawer-backdrop', onClick: (ev: { target?: unknown; currentTarget?: unknown }) => { if (ev.target === ev.currentTarget) onClose() } },
      h('aside', {
        ref: drawerRef,
        className: 'dbt-v8-drawer',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': localizedTitle,
        tabIndex: -1,
        'data-testid': 'v8-deal-drawer',
      },
        h('header', { className: 'dbt-v8-drawer-head' },
          h('div', { className: 'dbt-v8-drawer-title-wrap' },
            h('div', { className: 'dbt-v8-drawer-kicker' },
              h('span', null, deal.customer || displayId),
              h('span', { className: 'dbt-v8-arch-pill' }, archName),
            ),
            h('h2', { className: 'dbt-v8-drawer-title' }, localizedTitle),
          ),
          h('div', { className: 'dbt-v8-drawer-nav' },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost dbt-v8-flip-btn',
              'data-testid': 'v8-drawer-prev',
              disabled: !prevDeal,
              onClick: () => { if (prevDeal) onSelectDeal(prevDeal.id) },
            }, t('v8.drawerPrev')),
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost dbt-v8-flip-btn',
              'data-testid': 'v8-drawer-next',
              disabled: !nextDeal,
              onClick: () => { if (nextDeal) onSelectDeal(nextDeal.id) },
            }, t('v8.drawerNext')),
            h('button', {
              ref: closeBtnRef,
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost',
              'data-testid': 'v8-deal-drawer-close',
              'aria-label': t('close'),
              onClick: onClose,
            }, h(Icon, { name: 'x', size: 16 })),
          ),
        ),

        h('div', { className: 'dbt-v8-drawer-body' },
          // Verdict box
          h('div', { className: `dbt-v8-verdict-box ${toneClass}` },
            h('strong', null, headline),
          ),

          // 3 plain facts
          h('div', { className: 'dbt-v8-facts-grid' },
            factItems.slice(0, 3).map((fact, idx) => h('div', { key: idx, className: 'dbt-v8-fact-tile' },
              h('span', { className: 'dbt-v8-fact-label' }, fact.label),
              h('strong', { className: 'dbt-v8-fact-main dbt-tabular' }, fact.main),
              fact.sub ? h('span', { className: 'dbt-v8-fact-sub' }, fact.sub) : null,
            )),
          ),

          // L2 Progressive depth action buttons
          h('div', { className: 'dbt-v8-l2-actions' },
            activeSandboxQuote
              ? h('button', {
                type: 'button',
                className: `dbt-btn${l2Mode === 'sandbox' ? ' dbt-btn-primary' : ''}`,
                'data-testid': 'v8-toggle-sandbox-btn',
                onClick: () => setL2Mode((m) => (m === 'sandbox' ? 'none' : 'sandbox')),
              }, l2Mode === 'sandbox' ? t('v8.drawerHideDetail') : (formalQuote ? t('v8.drawerModeSandbox') : t('v8.drawerModeRoughSandbox')))
              : null,
            deal.stage === 'exploring'
              ? h('button', {
                type: 'button',
                className: `dbt-btn${l2Mode === 'qualify' ? ' dbt-btn-primary' : ''}`,
                'data-testid': 'v8-toggle-qualify-btn',
                onClick: () => setL2Mode((m) => (m === 'qualify' ? 'none' : 'qualify')),
              }, l2Mode === 'qualify' ? t('v8.drawerHideDetail') : t('v8.drawerModeQualify'))
              : null,
            deal.stage === 'active'
              ? h('button', {
                type: 'button',
                className: `dbt-btn${l2Mode === 'collections' ? ' dbt-btn-primary' : ''}`,
                'data-testid': 'v8-toggle-collections-btn',
                onClick: () => setL2Mode((m) => (m === 'collections' ? 'none' : 'collections')),
              }, l2Mode === 'collections' ? t('v8.drawerHideDetail') : t('v8.drawerModeCollections'))
              : null,
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'v8-run-v7-workflow-btn',
              disabled: !onLaunchPrompt,
              title: t('v8.drawerOpenWorkflowNote'),
              onClick: handleRunWorkflow,
            }, t('v8.drawerOpenWorkflowBtn')),
            onOpenStudioArchetype
              ? h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-ghost',
                'data-testid': 'v8-open-archetype-studio-btn',
                onClick: () => onOpenStudioArchetype(deal.archetypeId),
              }, t('v8.drawerOpenStudioBtn'))
              : null,
          ),

          // L2-A Sandbox (real QuoteSandboxPanel or rough estimation sandbox)
          l2Mode === 'sandbox' && activeSandboxQuote
            ? h('div', { className: 'dbt-v8-l2-section' },
              h(QuoteSandboxComp, {
                t,
                quote: activeSandboxQuote,
                effectiveRules: data.effectiveRules,
                prefillParams: prefill,
                onPrefillConsumed: () => setPrefill(null),
                portfolioCashContext,
                estimatedMode: Boolean(roughQuote),
                enableBattleCard: true,
                sessionAction: onLaunchPrompt
                  ? ({ dirty, evalResult }: { dirty: boolean; evalResult: { sim: { input: { quoteAmountCents: number; fundingDays: number; warrantyYears: number }; verdict: string; costs: { grossMarginBps: bigint | null } } } }) => h('button', {
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    'data-testid': 'session-bridge-btn',
                    disabled: dirty,
                    onClick: () => {
                      const sim = evalResult.sim
                      const verdictText = localizeVerdict(sim.verdict, t)
                      const prompt = isEn
                        ? `${deal.name} (${activeSandboxQuote.quoteId ?? deal.id}) quote simulation: incl. tax ${formatCompactMoney(sim.input.quoteAmountCents, missing, moneyStyle)}, funding ${sim.input.fundingDays}${t('v8.daysUnit')}, warranty ${sim.input.warrantyYears}${t('v8.yearsUnit')}, true margin ${formatBpsBig(sim.costs.grossMarginBps)} (${verdictText}). Please suggest negotiation priorities in read-only mode.`
                        : `${deal.name}（${activeSandboxQuote.quoteId ?? deal.id}）报价推演：含税 ${formatCompactMoney(sim.input.quoteAmountCents, missing, moneyStyle)}，账期 ${sim.input.fundingDays} 天，质保 ${sim.input.warrantyYears} 年，真实毛利 ${formatBpsBig(sim.costs.grossMarginBps)}（${sim.verdict}）。请按只读口径给出谈判优先级与依据。`
                      onLaunchPrompt(prompt, {
                        anchorId: activeSandboxQuote.quoteId ?? deal.id,
                        anchorLabel: `${deal.name}（${activeSandboxQuote.quoteId ?? deal.id}）`,
                      })
                    },
                  }, t('sessionSandboxBtn'))
                  : undefined,
              }),
            )
            : null,

          // L2-C Qualification checklist (local only, zero disk write)
          l2Mode === 'qualify' && deal.stage === 'exploring'
            ? h('div', { className: 'dbt-v8-l2-section', 'data-testid': 'v8-qualify-list' },
              h('h3', { className: 'dbt-detail-title' }, t('v8.qualifyTitle')),
              h('div', { className: 'dbt-v8-qual-list' },
                deal.qualification.map((item) => {
                  const checked = qualifyOverride && Object.hasOwn(qualifyOverride, item.id)
                    ? qualifyOverride[item.id] === true
                    : item.checked
                  return h('label', { key: item.id, className: 'dbt-v8-qual-item' },
                    h('input', {
                      type: 'checkbox',
                      checked,
                      onChange: () => onToggleQualify(deal.id, item.id, !checked),
                    }),
                    h('span', null,
                      h('strong', null, qualHints[item.id] ?? item.id),
                      item.valueText ? h('span', { className: 'dbt-v8-qual-meta' }, ` · ${localizeBool(item.valueText, t)}`) : null,
                    ),
                  )
                }),
              ),
            )
            : null,

          // L2-D Active contract payment schedule + read-only follow-up outline
          l2Mode === 'collections' && deal.stage === 'active'
            ? h('div', { className: 'dbt-v8-l2-section', 'data-testid': 'v8-collections-detail' },
              h('h3', { className: 'dbt-detail-title' }, t('v8.collectionsTitle')),
              typeof deal.unscheduledCents === 'number' && deal.unscheduledCents > 0
                ? h('div', { className: 'dbt-v8-cash-pressure' },
                  `${t('v8.collectionsUnscheduledBanner')} ${formatCompactMoney(deal.unscheduledCents, missing, moneyStyle)}`,
                )
                : null,
              deal.payments.length > 0
                ? h('table', { className: 'dbt-v8-pay-table' },
                  h('thead', null,
                    h('tr', null,
                      h('th', null, t('v8.collectionsDueDate')),
                      h('th', null, t('v8.collectionsDue')),
                      h('th', null, t('v8.collectionsReceived')),
                      h('th', null, t('v8.collectionsRemaining')),
                    ),
                  ),
                  h('tbody', null,
                    deal.payments.map((p, idx) => h('tr', { key: `${p.dueDate}-${idx}`, className: p.overdueDays > 0 ? 'is-danger' : undefined },
                      h('td', { className: 'dbt-tabular' },
                        p.dueDate,
                        p.overdueDays > 0 ? h(Badge, { tone: 'danger', style: { marginLeft: 6 } }, `${p.overdueDays}${t('v8.daysUnit')}`) : null,
                      ),
                      h('td', { className: 'dbt-tabular' }, formatMoney(p.dueCents)),
                      h('td', { className: 'dbt-tabular' }, formatMoney(p.receivedCents)),
                      h('td', { className: 'dbt-tabular' }, formatMoney(p.outstandingCents)),
                    )),
                  ),
                )
                : h('p', { className: 'dbt-detail-note' }, t('v8.badgeUnscheduled')),
              h('div', { className: 'dbt-v8-battle-card', style: { marginTop: 12 } },
                h('div', { className: 'dbt-v8-battle-head' },
                  h('strong', null, t('v8.collectionsOutlineTitle')),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => {
                      const text = `${deal.name} (${displayId})\n${t('v8.collectionsOutlineBody')}`
                      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                        void navigator.clipboard.writeText(text).then(() => setOutlineCopied(true)).catch(() => setOutlineCopied(false))
                      } else {
                        setOutlineCopied(false)
                      }
                    },
                  }, outlineCopied ? t('v8.copied') : t('v8.copyBtn')),
                ),
                h('p', { className: 'dbt-detail-note' }, t('v8.collectionsOutlineBody')),
              ),
            )
            : null,

          // Multi-turn inline quick ask
          h('section', { className: 'dbt-v8-inline-ask', 'data-testid': 'v8-inline-ask' },
            h('h3', { className: 'dbt-detail-title' }, t('v8.inlineAskTitle')),
            formalQuote
              ? h('div', { className: 'dbt-v8-ask-chips' },
                h('button', {
                  type: 'button',
                  className: 'dbt-chip-btn',
                  onClick: () => {
                    const basePd = typeof formalQuote.inputs?.personDaysHundredths === 'number' && formalQuote.inputs.personDaysHundredths > 0
                      ? formalQuote.inputs.personDaysHundredths
                      : 120_000
                    const reduced = Math.max(100, Math.floor((basePd * 5) / 6))
                    runInlinePreset(t('v8.inlineAskCutDays'), { personDaysHundredths: reduced })
                  },
                }, t('v8.inlineAskCutDays')),
                h('button', {
                  type: 'button',
                  className: 'dbt-chip-btn',
                  onClick: () => runInlinePreset(t('v8.inlineAskBetterTerms'), { advanceRatioBps: 3500, fundingDays: 90 }),
                }, t('v8.inlineAskBetterTerms')),
              )
              : null,
            replies.length > 0
              ? h('div', { className: 'dbt-v8-replies' },
                replies.map((r, idx) => h('div', { key: idx, className: 'dbt-v8-reply-item' },
                  h('div', { className: 'dbt-v8-reply-q' }, r.question),
                  h('div', { className: 'dbt-v8-reply-a' }, r.answer),
                  r.prefill
                    ? h('button', {
                      type: 'button',
                      className: 'dbt-text-btn',
                      onClick: () => { setPrefill(r.prefill ?? null); setL2Mode('sandbox') },
                    }, t('v8.inlineAskApplySandbox'))
                    : null,
                )),
              )
              : null,
            h('div', { className: 'dbt-v8-ask-row' },
              h('input', {
                type: 'text',
                className: 'dbt-input',
                value: askDraft,
                placeholder: t('v8.inlineAskPlaceholder'),
                onChange: (ev: { target?: { value?: string } }) => setAskDraft(String(ev?.target?.value ?? '')),
                onKeyDown: (ev: { key?: string; preventDefault?: () => void }) => {
                  if (ev?.key === 'Enter') {
                    ev.preventDefault?.()
                    submitFreeAsk()
                  }
                },
              }),
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                disabled: !askDraft.trim() || !onLaunchPrompt,
                onClick: submitFreeAsk,
              }, t('v8.inlineAskBtn')),
            ),
          ),

          // Readable evidence list -> opens real EvidenceDrawer (/deals-butler/evidence)
          h('section', { className: 'dbt-v8-ev-section' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('v8.drawerEvidenceHeading')),
              deal.evidences.length > 0
                ? h('button', {
                  id: `dbt-v8-ev-trigger-${deal.id}`,
                  type: 'button',
                  className: 'dbt-evidence-btn',
                  'data-testid': 'v8-open-evidence-btn',
                  onClick: () => onOpenEvidence({
                    kicker: t('evidence'),
                    title: localizedTitle,
                    sub: `${displayId} · ${deal.customer}`,
                    triggerId: `dbt-v8-ev-trigger-${deal.id}`,
                    focusEvidenceId: deal.evidences[0]?.evidenceId ?? null,
                    groups: [{
                      label: localizedTitle,
                      evidence: deal.evidences,
                    }],
                  }),
                }, h(Icon, { name: 'doc', size: 14 }), t('v8.drawerOpenOriginal'))
                : null,
            ),
            deal.evidences.length > 0
              ? h('ul', { className: 'dbt-v8-ev-list' },
                [...deal.evidences]
                  .sort((a, b) => {
                    const rank = (ev: DealBoardEvidenceItem) => (ev.kind === 'document' ? 0 : ev.kind === 'snapshot' ? 2 : 1)
                    return rank(a) - rank(b)
                  })
                  .slice(0, 4)
                  .map((ev, idx) => h('li', { key: ev.evidenceId ?? idx, className: 'dbt-v8-ev-item' },
                    h('div', { className: 'dbt-v8-ev-meta' },
                      h('span', null, friendlySourceLabel(ev.file, ev.kind, t)),
                      ev.locator ? h('span', null, ` · ${ev.locator}`) : null,
                    ),
                    h('div', { className: 'dbt-v8-ev-excerpt' }, formatReadableExcerpt(ev.excerpt, t, ev.kind)),
                  )),
              )
              : h('p', { className: 'dbt-detail-note' }, t('v8.drawerNoEvidence')),
          ),
        ),
      ),
    )
  }

  return { DealBriefDrawer }
}
