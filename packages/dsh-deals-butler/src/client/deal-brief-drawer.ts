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
import { ARCHETYPE_DIR_SLUGS } from '../engine/declarative-eval.ts'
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
import { VERDICT, formatCompactMoney, formatMoney, formatPct, localizeEvidenceLocator, parseTableExcerptKvs } from './helpers.ts'
import { copyTextWithFeedback, isImeEnter } from './interaction-primitives.ts'
import {
  formatLocalizedDealName,
  localizeStageText,
  type QualifyOverridesMap,
} from './deal-board-view.ts'
import type { QuoteSandboxPrefill } from './sandbox-view.ts'
import { useAskDraftLifecycle } from './ask-draft-lifecycle.ts'
import { createEvidenceLoader } from './evidence-load.ts'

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
  readonly restoreFocusTargetId?: string | null
  readonly askDraft?: string
  readonly onAskDraftChange?: (value: string) => void
  readonly onAskDraftSubmit?: (launch: (text: string) => unknown) => Promise<void>
  readonly onToggleQualify: (dealId: string, itemId: string, checked: boolean) => void
  readonly onSelectDeal: (dealId: string) => void
  readonly onClose: () => void
  readonly onOpenEvidence: (payload: EvidenceDrawerPayload) => void
  readonly onLaunchPrompt?: (
    prompt: string,
    anchorMeta?: { anchorId?: string; anchorLabel?: string; autoParkedText?: string },
  ) => unknown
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
  // Always honor document/snapshot kind BEFORE keyword matching on filenames
  // so e.g. `2026-12-15-北岸医院-合同沟通.md` never gets mislabeled as `已签合同表`.
  if (kind === 'document' || /\.(md|txt)$/i.test(file)) return t('v8.sourceFriendly.document')
  if (kind === 'snapshot') return t('originalSnapshot')
  if (file.includes('商机表')) return t('v8.sourceFriendly.opportunities')
  if (file.includes('合同')) return t('v8.sourceFriendly.contracts')
  if (file.includes('回款计划')) return t('v8.sourceFriendly.receivables')
  if (file.includes('报价单')) return t('v8.sourceFriendly.quotes')
  if (file.includes('历史项目')) return t('v8.sourceFriendly.history')
  if (file.includes('目标')) return t('v8.sourceFriendly.targets')
  if (file.includes('互动态')) return t('v8.sourceFriendly.interactions')
  if (file.includes('信号')) return t('v8.sourceFriendly.signals')
  return file
}

function archetypeCodeOf(archetypeId: string): string {
  const slug = Object.hasOwn(ARCHETYPE_DIR_SLUGS, archetypeId)
    ? ARCHETYPE_DIR_SLUGS[archetypeId as keyof typeof ARCHETYPE_DIR_SLUGS]
    : ''
  const dash = slug.indexOf('-')
  return dash > 0 ? slug.slice(0, dash) : ''
}

function humanizeQualStatus(kind: 'dm' | 'budget', raw: string, t: TranslateFn): string {
  if (kind === 'dm') {
    if (raw === '是') return t('v8.qualDmYes')
    if (raw === '否') return t('v8.qualDmNo')
    return t('v8.qualDmUnknown')
  }
  if (raw === '是') return t('v8.qualBudgetYes')
  if (raw === '否') return t('v8.qualBudgetNo')
  return t('v8.qualBudgetUnknown')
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

function formatTableKvValue(key: string, value: string, t: TranslateFn): string {
  const moneyKeys = new Set(['金额', '报价', '直接成本', '垫资额', '合同金额', '应回款金额', '已回款金额'])
  if (moneyKeys.has(key) && /^[0-9]{5,}$/.test(value.trim())) {
    try {
      const cents = BigInt(value.trim()) * 100n
      if (cents <= BigInt(Number.MAX_SAFE_INTEGER)) {
        return formatCompactMoney(Number(cents), t('v8.walletTableMissing'), t('v8.moneyStyle'))
      }
      return `¥${value.trim()}`
    } catch {
      return value
    }
  }
  return value
}

function localizeBool(value: string, t: TranslateFn): string {
  if (value === '是') return t('v8.boolYes')
  if (value === '否') return t('v8.boolNo')
  if (value === '未知') return t('v8.boolUnknown')
  return value
}

function humanizeRiskLabel(label: string, t: TranslateFn): string {
  if (/pipeline/i.test(label)) return t('v8.riskPipelineLabel')
  if (label === '进度停滞') return t('v8.riskStagnationLabel')
  if (label === '竞品渗透') return t('v8.riskCompetitorLabel')
  if (label === '关键人失联') return t('v8.riskKeyContactLabel')
  if (label === '承诺泡沫') return t('v8.riskPromiseBubbleLabel')
  if (label === '决策链缺口') return t('v8.riskDecisionChainLabel')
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

function localizeStageName(stage: string, t: TranslateFn): string {
  const key = `v8.oppStageText.${stage}`
  const translated = t(key)
  return translated && translated !== key ? translated : stage
}

/** Engine verdict reasons are Chinese by contract; EN drawer must not leak them (BUG-507). */
function localizeVerdictReason(reason: string, t: TranslateFn): string {
  if (t('archLocale') !== 'en' || reason === '') return reason
  if (reason === '真实毛利率无法计算，不能下结论。') return t('v8.verdictReasonMarginUnavailable')
  if (reason === '真实毛利率超出安全整数范围，无法给出数值，按不能接处理。') return t('v8.verdictReasonMarginOutOfRange')
  if (reason === '真实毛利率达到目标，但仍有必须谈的条款。') return t('v8.verdictReasonTargetButTerms')
  let match = /^真实毛利率 (.+?)，低于底线 (.+?)。$/.exec(reason)
  if (match) return t('v8.verdictReasonBelowFloor').replace('{margin}', match[1]).replace('{floor}', match[2])
  match = /^真实毛利率 (.+?)，高于底线 (.+?) 但低于目标 (.+?)。$/.exec(reason)
  if (match) return t('v8.verdictReasonAboveFloorBelowTarget').replace('{margin}', match[1]).replace('{floor}', match[2]).replace('{target}', match[3])
  match = /^真实毛利率 (.+?) 达到目标 (.+?)，且没有必须谈的条款。$/.exec(reason)
  if (match) return t('v8.verdictReasonAtTarget').replace('{margin}', match[1]).replace('{target}', match[2])
  return reason
}

/** Translate the engine's Chinese risk-detail sentence for the EN drawer; unknown text is omitted rather than leaked. */
function localizeRiskDetail(detail: string, t: TranslateFn): string {
  const humanized = humanizeRiskDetail(detail)
  if (t('archLocale') !== 'en') return humanized
  let match = /^金额从 (.+?) 变为 (.+?)（(.+?)），阶段从「(.+?)」到「(.+?)」。$/.exec(humanized)
  if (match) {
    return `Amount changed from ${match[1]} to ${match[2]} (${match[3]}), stage from "${localizeStageName(match[4], t)}" to "${localizeStageName(match[5], t)}".`
  }
  match = /^最近一次实质接触在 (.+?)，距 (.+?) 已 (\d+) 天（阈值 (\d+) 天）。$/.exec(humanized)
  if (match) {
    return `Last substantive contact was on ${match[1]}, ${match[3]} days before ${match[2]} (threshold ${match[4]} days).`
  }
  match = /^最新销售承诺在 (.+?)（「(.+?)」），之后未见事实进展；距 (.+?) 已 (\d+) 天（阈值 (\d+) 天）。$/.exec(humanized)
  if (match) {
    return `Latest sales promise on ${match[1]} ("${match[2]}"), no factual progress since; ${match[4]} days from ${match[3]} (threshold ${match[5]} days).`
  }
  const signalText = (text: string): string => text
    .replace(/竞品提及/g, 'competitor mention')
    .replace(/比价/g, 'price comparison')
    .replace(/关键人失联/g, 'key contact lost')
  match = /^出现友商提及或比价：(.+)。$/.exec(humanized)
  if (match) return `Competitor mention or price comparison: ${signalText(match[1])}.`
  match = /^出现关键人失联信号：(.+)。$/.exec(humanized)
  if (match) return `Key contact lost signal: ${signalText(match[1])}.`
  match = /^尚未见到：(.+?)。$/.exec(humanized)
  if (match) {
    const missing = match[1].split('、').map((part) => part.replace('拍板人', 'decision maker').replace('预算口', 'budget owner'))
    return `Not yet seen: ${missing.join(', ')}.`
  }
  return ''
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
  deps: {
    readonly QuoteSandboxPanel: unknown
    readonly OriginalContent?: unknown
  },
) {
  const { h, Badge, Icon } = ui
  const { useEffect, useState } = React
  const useRef = React.useRef ?? (<T,>(init: T) => ({ current: init }))
  const QuoteSandboxComp = deps.QuoteSandboxPanel as (props: Record<string, unknown>) => unknown
  const OriginalContentComp = deps.OriginalContent as ((props: Record<string, unknown>) => unknown) | undefined
  const useEvidenceLoad = createEvidenceLoader(React)

  function DealBriefDrawer({
    t,
    deal,
    allDeals,
    data,
    initialL2Mode = 'none',
    qualifyOverrides,
    outerDrawerOpen = false,
    restoreFocusTargetId = null,
    onToggleQualify,
    onSelectDeal,
    onClose,
    onOpenEvidence,
    onLaunchPrompt,
    onOpenStudioArchetype,
    askDraft: controlledAskDraft,
    onAskDraftChange,
    onAskDraftSubmit,
  }: DealBriefDrawerProps) {
    const [l2Mode, setL2Mode] = useState<L2Mode>(initialL2Mode)
    const [localAskDraft, setLocalAskDraft] = useState('')
    const isAskControlled = typeof onAskDraftChange === 'function' && typeof onAskDraftSubmit === 'function'
    const askDraft = isAskControlled ? controlledAskDraft ?? '' : localAskDraft
    const askLifecycle = useAskDraftLifecycle({ useRef, useEffect }, deal.id, askDraft, setLocalAskDraft)
    const [replies, setReplies] = useState<readonly InlineReply[]>([])
    const [prefill, setPrefill] = useState<QuoteSandboxPrefill | null>(null)
    const [outlineCopied, setOutlineCopied] = useState<'idle' | 'ok' | 'err'>('idle')
    const [originalEvId, setOriginalEvId] = useState<string | null>(null)
    const originalDealRef = useRef(deal.id)
    const sortedEvidences = [...deal.evidences].sort((a, b) => {
      const rank = (ev: DealBoardEvidenceItem) => (ev.kind === 'document' ? 0 : ev.kind === 'snapshot' ? 2 : 1)
      return rank(a) - rank(b)
    })
    const activeOriginalEv = originalEvId && originalDealRef.current === deal.id
      ? sortedEvidences.find((ev) => ev.evidenceId === originalEvId) ?? sortedEvidences.find((ev) => ev.evidenceId) ?? null
      : null
    const originalFetch = useEvidenceLoad(activeOriginalEv?.evidenceId, data.asOf, data.quarter, undefined, data, deal.id)
    const drawerRef = useRef<DialogContainerLike | null>(null)
    const closeBtnRef = useRef<DialogFocusableLike | null>(null)
    const bodyRef = useRef<HTMLElement | null>(null)
    const backBtnRef = useRef<DialogFocusableLike | null>(null)
    const briefScrollRef = useRef(0)
    const onCloseRef = useRef(onClose)
    const originalEvIdRef = useRef(originalEvId)
    const restoreFocusIdRef = useRef<string | null>(restoreFocusTargetId)
    onCloseRef.current = onClose
    originalEvIdRef.current = activeOriginalEv ? originalEvId : null
    restoreFocusIdRef.current = restoreFocusTargetId

    const dealIndex = allDeals.findIndex((d) => d.id === deal.id)
    const prevDeal = dealIndex > 0 ? allDeals[dealIndex - 1] : null
    const nextDeal = dealIndex >= 0 && dealIndex < allDeals.length - 1 ? allDeals[dealIndex + 1] : null

    useEffect(() => {
      setL2Mode(initialL2Mode)
      setReplies([])
      if (!isAskControlled) setLocalAskDraft('')
      setPrefill(null)
      setOutlineCopied('idle')
      setOriginalEvId(null)
      briefScrollRef.current = 0
      if (bodyRef.current !== null) bodyRef.current.scrollTop = 0
    }, [deal.id, initialL2Mode])

    useEffect(() => {
      if (originalEvId && !activeOriginalEv) setOriginalEvId(null)
    }, [originalEvId, activeOriginalEv?.evidenceId, deal.id])

    const prevOrigEvRef = useRef<string | null>(null)
    useEffect(() => {
      const prev = prevOrigEvRef.current
      prevOrigEvRef.current = originalEvId
      if (typeof document === 'undefined') return
      if (prev === null && originalEvId !== null) {
        if (bodyRef.current !== null) bodyRef.current.scrollTop = 0
        // Entering the single-layer original view must move focus into it
        // (BUG-489); Esc still returns to the brief trigger.
        const back = backBtnRef.current
        if (back && typeof back.focus === 'function') back.focus()
        return
      }
      if (prev !== null && originalEvId === null) {
        if (bodyRef.current !== null) bodyRef.current.scrollTop = briefScrollRef.current
        const trigger = document.getElementById(`dbt-v8-ev-trigger-${deal.id}`)
        if (trigger && typeof trigger.focus === 'function') trigger.focus()
      }
    }, [originalEvId, deal.id])

    useEffect(() => {
      if (typeof document === 'undefined') return undefined
      const prevActive = (document.activeElement as DialogFocusableLike | null) ?? null
      const entry = {
        id: 'v8-deal-drawer',
        getContainer: () => drawerRef.current,
        getInitialFocus: () => closeBtnRef.current,
        onEscape: () => {
          if (originalEvIdRef.current !== null) {
            setOriginalEvId(null)
          } else {
            onCloseRef.current()
          }
        },
        restoreFocusTarget: {
          focus: () => {
            const byId = restoreFocusIdRef.current ? document.getElementById(restoreFocusIdRef.current) : null
            const target = (byId ?? prevActive) as DialogFocusableLike | null
            target?.focus?.()
          },
        },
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
        setReplies((prev) => {
          const next = { question, answer: t('v8.inlineAskNoFormalQuote') }
          return [...prev.filter((r) => r.question !== question), next]
        })
        return
      }
      const evalRes = evaluateQuoteSandbox(fullInput, patch, calcRules, null, formalQuote?.blueprintOverlay)
      const marginText = formatBpsBig(evalRes.sim.costs.grossMarginBps)
      const verdictText = localizeVerdict(evalRes.sim.verdict, t)
      setReplies((prev) => {
        const next = {
          question,
          answer: `${t('v8.inlineAskResultPrefix')} ${marginText} (${verdictText})`,
          prefill: {
            quoteId: formalQuote?.quoteId,
            ...(patch.personDaysHundredths !== undefined ? { personDays: String(patch.personDaysHundredths / 100) } : {}),
            ...(patch.advanceRatioBps !== undefined ? { advancePct: String(Math.round(patch.advanceRatioBps / 100)) } : {}),
            ...(patch.fundingDays !== undefined ? { fundingDays: String(patch.fundingDays) } : {}),
          },
        }
        return [...prev.filter((r) => r.question !== question), next]
      })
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
      if (!onLaunchPrompt) return
      const submit = isAskControlled ? onAskDraftSubmit : askLifecycle.submit
      void submit((trimmed) => onLaunchPrompt(
        isEn ? `${deal.name} (${anchorDisplayId}): ${trimmed}` : `${deal.name}（${anchorDisplayId}）：${trimmed}`,
        {
          anchorId: deal.quoteId ?? deal.id,
          anchorLabel: `${localizedTitle} (${anchorDisplayId})`,
          autoParkedText: trimmed,
        },
      ))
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
    const archCode = archetypeCodeOf(deal.archetypeId)
    const hasUnresolvedCondition = deal.stage !== 'past' && Boolean(deal.missingCondition && deal.missingCondition.trim() !== '')
    const effectiveTone = deal.tone === 'ok' && hasUnresolvedCondition ? 'warn' : deal.tone
    const toneClass = effectiveTone === 'danger' ? 'is-danger' : effectiveTone === 'warn' ? 'is-warn' : effectiveTone === 'ok' ? 'is-ok' : 'is-neutral'
    const rawHeadline = deal.quoteSummary?.verdictReason
      || (typeof deal.overdueCents === 'number' && deal.overdueCents > 0
        ? `${t('v8.badgeOverdue')} ${formatCompactMoney(deal.overdueCents, missing, moneyStyle)} (${deal.maxOverdueDays}${t('v8.daysUnit')})`
        : deal.missingCondition || localizedStage)
    const headline = localizeVerdictReason(rawHeadline, t)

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
          label: t('v8.drawerFactQualify'),
          main: humanizeQualStatus('dm', deal.decisionMakerSeen, t),
          sub: humanizeQualStatus('budget', deal.budgetSeen, t),
        })
      }
      const activeRisks = deal.risks.filter((r) => r.state === '已发现')
      if (activeRisks.length > 0 || deal.missingCondition) {
        factItems.push({
          label: t('v8.drawerFactStatus'),
          main: activeRisks[0] ? humanizeRiskLabel(activeRisks[0].label, t) : deal.missingCondition,
          sub: activeRisks[0]?.detail ? (localizeRiskDetail(activeRisks[0].detail, t) || undefined) : undefined,
        })
      }
    }

    const openOriginalInDrawer = (evId: string | null) => {
      const targetId = evId ?? sortedEvidences[0]?.evidenceId ?? null
      if (OriginalContentComp && targetId) {
        originalDealRef.current = deal.id
        briefScrollRef.current = bodyRef.current?.scrollTop ?? 0
        setOriginalEvId(targetId)
        return
      }
      onOpenEvidence({
        kicker: t('evidence'),
        title: localizedTitle,
        sub: `${displayId} · ${deal.customer}`,
        triggerId: `dbt-v8-ev-trigger-${deal.id}`,
        focusEvidenceId: targetId,
        groups: [{
          label: localizedTitle,
          evidence: deal.evidences,
        }],
      })
    }

    const basePdHundredths = typeof formalQuote?.inputs?.personDaysHundredths === 'number' && formalQuote.inputs.personDaysHundredths > 0
      ? formalQuote.inputs.personDaysHundredths
      : 120_000
    const reducedPdHundredths = Math.min(basePdHundredths, Math.max(1, Math.floor((basePdHundredths * 5) / 6)))
    const reducedPdDays = Math.max(1, Math.round(reducedPdHundredths / 100))
    const dynamicCutDaysLabel = `${t('v8.inlineAskCutDaysPrefix')}${reducedPdDays}${t('v8.inlineAskCutDaysSuffix')}`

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
              h('span', { className: 'dbt-v8-arch-pill' }, archCode ? `${archCode} · ${archName}` : archName),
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

        activeOriginalEv && OriginalContentComp
          ? h('div', { ref: bodyRef, className: 'dbt-v8-drawer-body', 'data-testid': 'v8-drawer-original-view' },
            h('div', { className: 'dbt-v8-orig-bar' },
              h('button', {
                ref: backBtnRef,
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'v8-drawer-back-brief',
                onClick: () => setOriginalEvId(null),
              }, t('v8.drawerBackToBrief')),
              h('span', { className: 'dbt-v8-orig-heading' }, t('v8.drawerOriginalHeading')),
            ),
            sortedEvidences.length > 1
              ? h('div', { className: 'dbt-v8-orig-tabs', role: 'tablist' },
                sortedEvidences.map((ev, idx) => {
                  const evId = ev.evidenceId ?? String(idx)
                  const isActive = ev.evidenceId === activeOriginalEv.evidenceId
                  return h('button', {
                    key: `${evId}-${idx}`,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': isActive,
                    'data-evidence-id': ev.evidenceId ?? undefined,
                    className: `dbt-chip-btn${isActive ? ' is-active' : ''}`,
                    onClick: () => { if (ev.evidenceId) setOriginalEvId(ev.evidenceId) },
                  }, `${friendlySourceLabel(ev.file, ev.kind, t)}${ev.locator ? ` · ${localizeEvidenceLocator(ev.locator, t)}` : ''}`)
                }),
              )
              : h('div', { className: 'dbt-v8-ev-meta', 'data-evidence-id': activeOriginalEv.evidenceId ?? undefined },
                h('span', null, friendlySourceLabel(activeOriginalEv.file, activeOriginalEv.kind, t)),
                activeOriginalEv.locator ? h('span', null, ` · ${localizeEvidenceLocator(activeOriginalEv.locator, t)}`) : null,
              ),
            h('div', { className: 'dbt-v8-orig-card' },
              h('div', { className: 'dbt-v8-ev-meta' },
                h('span', null, activeOriginalEv.file),
                activeOriginalEv.locator ? h('span', null, ` · ${localizeEvidenceLocator(activeOriginalEv.locator, t)}`) : null,
              ),
              originalFetch.kind === 'loading'
                ? h('p', { className: 'dbt-detail-note' }, t('originalLoading'))
                : originalFetch.kind === 'error'
                  ? h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}${isEn ? ': ' : '：'}${originalFetch.error}`)
                  : originalFetch.kind === 'ready'
                    ? h(OriginalContentComp, { t, result: originalFetch.data })
                    : h('div', { className: 'dbt-v8-ev-excerpt' }, formatReadableExcerpt(activeOriginalEv.excerpt, t, activeOriginalEv.kind)),
            ),
          )
          : h('div', { ref: bodyRef, className: 'dbt-v8-drawer-body' },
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
                ? h('div', { className: 'dbt-table-scroll' },
                  h('table', { className: 'dbt-v8-pay-table' },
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
                      void copyTextWithFeedback(text).then((res) => setOutlineCopied(res.ok ? 'ok' : 'err'))
                    },
                  }, outlineCopied === 'err' ? t('copyFailed') : (outlineCopied === 'ok' ? t('v8.copied') : t('v8.copyOutlineBtn'))),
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
                  onClick: () => runInlinePreset(dynamicCutDaysLabel, { personDaysHundredths: reducedPdHundredths }),
                }, dynamicCutDaysLabel),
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
                      onClick: () => {
                        setPrefill(r.prefill ?? null)
                        setL2Mode('sandbox')
                        if (bodyRef.current !== null) bodyRef.current.scrollTop = 0
                      },
                    }, t('v8.inlineAskApplySandbox'))
                    : null,
                )),
              )
              : null,
            h('div', { className: 'dbt-v8-ask-row' },
              h('input', {
                type: 'text',
                className: 'dbt-input',
                'aria-label': t('drawerAskAria'),
                value: askDraft,
                placeholder: t('v8.inlineAskPlaceholder'),
                onChange: (ev: { target?: { value?: string } }) => {
                  const value = String(ev?.target?.value ?? '')
                  if (isAskControlled) onAskDraftChange(value)
                  else askLifecycle.edit(value)
                },
                onKeyDown: (ev: { key?: string; isComposing?: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean; keyCode?: number }; preventDefault?: () => void }) => {
                  if (isImeEnter(ev)) {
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

          // Readable evidence list -> opens single-layer inline original view inside DealBriefDrawer
          h('section', { className: 'dbt-v8-ev-section' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('v8.drawerEvidenceHeading')),
              sortedEvidences.length > 0
                ? h('button', {
                  id: `dbt-v8-ev-trigger-${deal.id}`,
                  type: 'button',
                  className: 'dbt-evidence-btn',
                  'data-testid': 'v8-open-evidence-btn',
                  onClick: () => openOriginalInDrawer(sortedEvidences[0]?.evidenceId ?? null),
                }, h(Icon, { name: 'doc', size: 14 }), t('v8.drawerOpenOriginal'))
                : null,
            ),
            sortedEvidences.length > 0
              ? h('ul', { className: 'dbt-v8-ev-list' },
                sortedEvidences
                  .slice(0, 4)
                  .map((ev, idx) => {
                    const rawKvs = ev.kind === 'table' ? parseTableExcerptKvs(ev.excerpt) : []
                    const kvs = rawKvs.map((kv) => ({ key: kv.key, value: formatTableKvValue(kv.key, kv.value, t) }))
                    const formatted = kvs.length > 0 ? '' : formatReadableExcerpt(ev.excerpt, t, ev.kind)
                    return h('li', { key: ev.evidenceId ?? idx, className: 'dbt-v8-ev-item' },
                      h('div', { className: 'dbt-v8-ev-meta' },
                        h('span', null, friendlySourceLabel(ev.file, ev.kind, t)),
                        ev.locator ? h('span', null, ` · ${localizeEvidenceLocator(ev.locator, t)}`) : null,
                      ),
                      kvs.length > 0
                        ? h('div', { className: 'dbt-v8-ev-kvs' },
                          kvs.slice(0, 8).map((kv, kvIdx) => h('span', { key: kvIdx, className: 'dbt-v8-ev-kv' },
                            kv.key ? h('em', null, kv.key) : null,
                            h('strong', null, kv.value),
                          )),
                        )
                        : h('div', { className: 'dbt-v8-ev-excerpt' }, formatted),
                    )
                  }),
              )
              : h('p', { className: 'dbt-detail-note' }, t('v8.drawerNoEvidence')),
          ),
        ),
      ),
    )
  }

  return { DealBriefDrawer }
}
