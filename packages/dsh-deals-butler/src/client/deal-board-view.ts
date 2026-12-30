/**
 * V8.2 Owner Deal Desk (`DealBoardHome` + `Day0ColdStart`).
 *
 * Strictly zero top-level React imports (initialized inside `factory(require)`).
 * Strictly zero explicit `any` and zero nullable money coercion.
 * Consumes Host `snapshot.dealBoard` as the single source of truth.
 */
import type {
  DealBoardCashSummary,
  DealBoardCashTimelineItem,
  DealBoardDisambiguationTag,
  DealBoardItem,
  DealBoardProjection,
  DealBoardStage,
  DealBoardTone,
} from '../engine/deal-board.ts'
import type { BoolCode } from '../engine/i18n-codes.ts'
import { isEnglishTranslator } from './handoff-prompts.ts'
import { isImeEnter } from './interaction-primitives.ts'
import type { ReactLike, TranslatorFn } from './client-types.ts'
import { formatBpsRoundedPct, formatCompactMoney, formatMoney, formatPct, safeIntOrNull, type UiPrimitives } from './helpers.ts'

type TranslateFn = TranslatorFn
type UiLike = Pick<UiPrimitives, 'h' | 'Badge' | 'Icon'> & { readonly Tooltip?: UiPrimitives['Tooltip'] }

export type QualifyOverridesMap = Readonly<Record<string, Readonly<Record<string, boolean>>>>

export interface BoardFilterState {
  readonly stageFilter: 'all' | DealBoardStage
  readonly searchQuery: string
  readonly pastExpanded: boolean
}

export function groupAndFilterBoardDeals(
  board: DealBoardProjection,
  searchQuery: string,
): {
  readonly q: string
  readonly byStage: Record<DealBoardStage, DealBoardItem[]>
} {
  const q = searchQuery.trim().toLowerCase()
  const matchesSearch = (d: DealBoardItem): boolean => {
    if (!q) return true
    return d.displayName.toLowerCase().includes(q)
      || d.name.toLowerCase().includes(q)
      || d.customer.toLowerCase().includes(q)
      || d.owner.toLowerCase().includes(q)
      || d.id.toLowerCase().includes(q)
      || (d.sourceId ? d.sourceId.toLowerCase().includes(q) : false)
  }
  const filteredDeals = board.deals.filter(matchesSearch)
  return {
    q,
    byStage: {
      negotiating: filteredDeals.filter((d) => d.stage === 'negotiating'),
      active: filteredDeals.filter((d) => d.stage === 'active'),
      exploring: filteredDeals.filter((d) => d.stage === 'exploring'),
      past: filteredDeals.filter((d) => d.stage === 'past'),
    },
  }
}

export function computeVisibleBoardDeals(
  board: DealBoardProjection | null,
  state: BoardFilterState,
  viewMode: 'list' | 'kanban' = 'list',
): DealBoardItem[] {
  if (!board) return []
  const { q, byStage } = groupAndFilterBoardDeals(board, state.searchQuery)
  const order: readonly DealBoardStage[] = ['negotiating', 'active', 'exploring', 'past']
  const visibleStages = state.stageFilter === 'all' ? order : order.filter((s) => s === state.stageFilter)
  const out: DealBoardItem[] = []
  for (const stage of visibleStages) {
    const isPast = stage === 'past'
    const isOpen = viewMode === 'kanban' || !isPast || state.pastExpanded || state.stageFilter === 'past' || q !== ''
    if (!isOpen) continue
    out.push(...byStage[stage])
  }
  return out
}

export function localizeStageText(
  deal: Pick<DealBoardItem, 'stageCode' | 'stageText'>,
  t: TranslateFn,
): string {
  if (deal.stageCode && deal.stageCode !== 'opp-stage') {
    const key = `v8.stageCode.${deal.stageCode}`
    const translated = t(key)
    if (translated && translated !== key) return translated
  }
  if (deal.stageText) {
    const oppKey = `v8.oppStageText.${deal.stageText}`
    const translated = t(oppKey)
    if (translated && translated !== oppKey) return translated
  }
  return deal.stageText
}

export function formatLocalizedDealName(
  item: {
    readonly name: string
    readonly disambiguationTag?: DealBoardDisambiguationTag
    readonly signedMonth?: string | null
  },
  t: TranslateFn,
): string {
  if (item.disambiguationTag === 'add-on') {
    return `${item.name}${t('v8.disambigAddOn')}`
  }
  if (item.disambiguationTag === 'signed-prior') {
    const month = item.signedMonth ?? ''
    if (month) {
      return `${item.name}${t('v8.disambigSignedPriorPrefix')}${month}${t('v8.disambigSignedPriorSuffix')}`
    }
    return `${item.name} · ${t('v8.tagSignedPrior')}`
  }
  return item.name
}

interface DealBoardHomeProps {
  readonly t: TranslateFn
  readonly board: DealBoardProjection
  readonly snapshotData: Record<string, unknown>
  readonly viewMode?: 'list' | 'kanban'
  readonly onViewModeChange?: (mode: 'list' | 'kanban') => void
  readonly stageFilter?: 'all' | DealBoardStage
  readonly onStageFilterChange?: (stage: 'all' | DealBoardStage) => void
  readonly searchQuery?: string
  readonly onSearchQueryChange?: (query: string) => void
  readonly pastExpanded?: boolean
  readonly onPastExpandedChange?: (next: boolean) => void
  readonly qualifyOverrides?: QualifyOverridesMap
  readonly onSelectDeal: (dealId: string, triggerId?: string) => void
  readonly dealsSessions?: readonly unknown[]
  readonly archivedIds?: readonly string[]
  readonly onOpenSession?: (sessionId: string) => void
  readonly MatterReverseBadges?: unknown
}

interface Day0ColdStartProps {
  readonly t: TranslateFn
  readonly data?: { readonly code?: string; readonly message?: string } | null
  readonly standalone?: boolean
  readonly onLaunchPrompt?: (prompt: string) => unknown
  readonly onOpenData?: () => void
  readonly onOpenConfigHub?: (tab: 'sources' | 'lineage' | 'rules' | 'advanced') => void
}

function dealToneBadge(deal: DealBoardItem, t: TranslateFn): { readonly label: string; readonly tone: string } {
  if (deal.stage === 'negotiating') {
    if (deal.quoteSummary) {
      if (deal.quoteSummary.verdictCode === 'reject') return { label: t('v8.verdictRejectShort'), tone: 'danger' }
      if (deal.quoteSummary.verdictCode === 'conditional') return { label: t('v8.verdictCondShort'), tone: 'warn' }
      return { label: t('v8.verdictOkShort'), tone: 'success' }
    }
    if (deal.healthCode === 'danger') return { label: t('v8.badgeRiskDanger'), tone: 'danger' }
    if (deal.healthCode === 'watch' || deal.flaggedRiskCount > 0) return { label: t('v8.badgeRiskWatch'), tone: 'warn' }
    return { label: t('v8.badgeNoQuote'), tone: 'neutral' }
  }
  if (deal.stage === 'active') {
    if (deal.missingContractRecord) {
      return { label: t('v8.pendingContract'), tone: 'warn' }
    }
    if (typeof deal.overdueCents === 'number' && deal.overdueCents > 0) {
      return { label: `${t('v8.badgeOverdue')} ${deal.maxOverdueDays}${t('v8.daysUnit')}`, tone: 'danger' }
    }
    if (deal.payments.length === 0 && typeof deal.unscheduledCents === 'number' && deal.unscheduledCents > 0) {
      return { label: t('v8.badgeUnscheduled'), tone: 'warn' }
    }
    return { label: t('v8.stageActiveShort'), tone: 'success' }
  }
  if (deal.stage === 'exploring') {
    if (deal.tone === 'warn' || deal.tone === 'danger') return { label: t('v8.badgeExploringWarn'), tone: 'warn' }
    return { label: t('v8.badgeExploringCalm'), tone: 'neutral' }
  }
  if (deal.pastMeta?.pastKind === 'lost') return { label: t('v8.badgePastLost'), tone: 'muted' }
  return { label: t('v8.badgePastClosed'), tone: 'muted' }
}

function localizedDealTitle(deal: DealBoardItem, t: TranslateFn): string {
  return formatLocalizedDealName(
    {
      name: deal.name,
      disambiguationTag: deal.disambiguationTag,
      signedMonth: deal.signedDate ? deal.signedDate.slice(0, 7) : null,
    },
    t,
  )
}

function localizeBool(code: BoolCode, t: TranslateFn): string {
  if (code === 'yes') return t('v8.boolYes')
  if (code === 'no') return t('v8.boolNo')
  return t('v8.boolUnknown')
}

function dealOneLineSummary(deal: DealBoardItem, t: TranslateFn): string {
  const missing = t('v8.walletTableMissing')
  const style = t('v8.moneyStyle')
  if (deal.stage === 'negotiating') {
    if (deal.quoteSummary) {
      const marginText = formatPct(deal.quoteSummary.trueMarginBps)
      const qAmt = formatCompactMoney(deal.quoteAmountCents, missing, style)
      const adv = deal.quoteSummary.advanceRatioBps !== null ? formatBpsRoundedPct(deal.quoteSummary.advanceRatioBps) : '—'
      const days = deal.quoteSummary.fundingDays !== null ? `${deal.quoteSummary.fundingDays}${t('v8.daysUnit')}` : '—'
      const quoteLabel = deal.amountCents !== null && deal.quoteAmountCents !== null && deal.quoteAmountCents !== deal.amountCents
        ? `${t('v8.quotePrefix')} ${qAmt}`
        : qAmt
      return `${quoteLabel} · ${marginText} · ${adv} / ${days}`
    }
    if (deal.missingCondition) return deal.missingCondition
    return localizeStageText(deal, t)
  }
  if (deal.stage === 'active') {
    if (deal.missingContractRecord) {
      return t('v8.pendingContract')
    }
    const rec = formatCompactMoney(deal.receivedCents, missing, style)
    const uns = typeof deal.unscheduledCents === 'number' && deal.unscheduledCents > 0
      ? ` · ${t('v8.barUnscheduled')} ${formatCompactMoney(deal.unscheduledCents, missing, style)}`
      : ''
    if (typeof deal.overdueCents === 'number' && deal.overdueCents > 0) {
      return `${t('v8.badgeOverdue')} ${formatCompactMoney(deal.overdueCents, missing, style)} · ${t('v8.walletReceivedSub')} ${rec}${uns}`
    }
    return `${t('v8.walletReceivedSub')} ${rec}${uns}`
  }
  if (deal.stage === 'exploring') {
    if (deal.missingCondition) return deal.missingCondition
    return `${t('v8.qualDm')}: ${localizeBool(deal.decisionMakerStatus, t)} · ${t('v8.qualBudget')}: ${localizeBool(deal.budgetStatus, t)}`
  }
  if (deal.pastMeta) {
    if (deal.pastMeta.pastKind === 'lost') return t('v8.badgePastLost')
    const margin = deal.pastMeta.actualMarginBps !== null ? `${t('v8.pastActualMargin')} ${formatPct(deal.pastMeta.actualMarginBps)}` : ''
    const dur = deal.pastMeta.durationDays !== null ? `${t('v8.pastDuration')} ${deal.pastMeta.durationDays}${t('v8.daysUnit')}` : ''
    return [margin, dur].filter(Boolean).join(' · ') || t('v8.badgePastClosed')
  }
  return ''
}

function toneClass(tone: DealBoardTone): string {
  if (tone === 'danger') return 'is-danger'
  if (tone === 'warn') return 'is-warn'
  if (tone === 'ok') return 'is-ok'
  return 'is-neutral'
}

export function createDealBoardViews(React: ReactLike, ui: UiLike) {
  const { h, Badge, Icon, Tooltip } = ui
  const { useState } = React

  function renderMicroBar(deal: DealBoardItem, t: TranslateFn, qualifyOverrides: QualifyOverridesMap): unknown {
    if (deal.stage === 'active' && typeof deal.amountCents === 'number' && deal.amountCents > 0) {
      const total = deal.amountCents
      const rec = safeIntOrNull(deal.receivedCents)
      const over = safeIntOrNull(deal.overdueCents)
      const schedOut = safeIntOrNull(deal.scheduledOutstandingCents)
      const unsched = safeIntOrNull(deal.unscheduledCents)
      if (rec === null && unsched === null) return null
      const recPct = rec !== null ? Math.max(0, Math.min(100, (rec * 100) / total)) : 0
      const overPct = over !== null ? Math.max(0, Math.min(100 - recPct, (over * 100) / total)) : 0
      const upcomingVal = schedOut !== null && over !== null ? Math.max(0, schedOut - over) : 0
      const upPct = Math.max(0, Math.min(100 - recPct - overPct, (upcomingVal * 100) / total))
      const unschedPct = unsched !== null ? Math.max(0, Math.min(100 - recPct - overPct - upPct, (unsched * 100) / total)) : 0
      return h('div', { className: 'dbt-v8-micro-bar', 'aria-hidden': true },
        recPct > 0 ? h('span', { className: 'dbt-v8-seg is-received', style: { width: `${recPct}%` }, title: t('v8.barReceived') }) : null,
        overPct > 0 ? h('span', { className: 'dbt-v8-seg is-overdue', style: { width: `${overPct}%` }, title: t('v8.barOverdue') }) : null,
        upPct > 0 ? h('span', { className: 'dbt-v8-seg is-upcoming', style: { width: `${upPct}%` }, title: t('v8.barUpcoming') }) : null,
        unschedPct > 0 ? h('span', { className: 'dbt-v8-seg is-unscheduled', style: { width: `${unschedPct}%` }, title: t('v8.barUnscheduled') }) : null,
      )
    }

    if (deal.stage === 'negotiating' && deal.quoteSummary && deal.quoteSummary.trueMarginBps !== null) {
      const minBps = -1000
      const maxBps = 3000
      const pctOf = (bps: number) => Math.max(0, Math.min(100, ((bps - minBps) * 100) / (maxBps - minBps)))
      const currentPct = pctOf(deal.quoteSummary.trueMarginBps)
      const floorPct = pctOf(deal.quoteSummary.floorMarginBps)
      const isBad = deal.quoteSummary.trueMarginBps < deal.quoteSummary.floorMarginBps
      return h('div', { className: 'dbt-v8-micro-bar is-margin', 'aria-hidden': true },
        h('span', { className: `dbt-v8-margin-fill ${isBad ? 'is-danger' : 'is-ok'}`, style: { width: `${currentPct}%` } }),
        h('span', { className: 'dbt-v8-margin-floor-tick', style: { left: `${floorPct}%` } }),
      )
    }

    if (deal.stage === 'exploring' && deal.qualification.length > 0) {
      const override = qualifyOverrides[deal.id]
      const labels: Record<string, string> = {
        dm: t('v8.qualDm'),
        budget: t('v8.qualBudget'),
        blocker: t('v8.qualBlocker'),
        cap: t('v8.qualCap'),
      }
      return h('div', { className: 'dbt-v8-qual-dots' },
        deal.qualification.map((item) => {
          const checked = override && Object.hasOwn(override, item.id) ? override[item.id] === true : item.checked
          const dotLabel = labels[item.id] ?? item.id
          const dot = h('span', {
            key: item.id,
            className: `dbt-v8-qual-dot${checked ? ' is-done' : ''}`,
          },
            h('i', { className: 'dbt-v8-dot-circle', 'aria-hidden': true }),
            dotLabel,
          )
          return Tooltip
            ? h(Tooltip, { key: item.id, content: `${dotLabel}: ${checked ? t('v8.boolYes') : t('v8.boolNo')}`, placement: 'above' }, dot)
            : dot
        }),
      )
    }

    return null
  }

  function renderTimeline(
    timeline: readonly DealBoardCashTimelineItem[],
    cashSummary: DealBoardCashSummary,
    t: TranslateFn,
    onSelectDeal: (dealId: string, triggerId?: string) => void,
  ): unknown {
    const recon = cashSummary.reconciliation
    return h('div', { className: 'dbt-v8-timeline-panel', 'data-testid': 'v8-cash-timeline-panel' },
      h('div', { className: 'dbt-v8-timeline-grid' },
        timeline.map((item) => {
          const isOver = item.kind === 'overdue'
          const isUns = item.kind === 'unscheduled'
          const title = isOver
            ? `${t('v8.timelineOverdue')} ${item.overdueDays}${t('v8.daysUnit')}`
            : isUns
              ? t('v8.timelineUnscheduled')
              : `${t('v8.timelineUpcoming')} ${item.dueDate ?? ''}`
          const sub = item.customer ?? (item.contractIds.length > 0 ? item.contractIds.join(' · ') : '')
          const targetId = item.contractId
          return h('button', {
            key: item.id,
            type: 'button',
            className: `dbt-v8-tl-item ${isOver ? 'is-danger' : isUns ? 'is-warn' : 'is-ok'}`,
            disabled: !targetId,
            onClick: () => { if (targetId) onSelectDeal(targetId) },
          },
            h('span', { className: 'dbt-v8-tl-title' }, title),
            h('strong', { className: 'dbt-v8-tl-amt dbt-tabular' }, formatCompactMoney(item.amountCents, t('v8.walletTableMissing'), t('v8.moneyStyle'))),
            sub ? h('span', { className: 'dbt-v8-tl-sub' }, sub) : null,
          )
        }),
      ),
      recon.available ? h('div', { className: 'dbt-recon-card dbt-v8-recon', 'data-testid': 'ar-recon-card' },
        h('div', { className: 'dbt-detail-title' }, t('v8.reconHeading')),
        h('div', { className: 'dbt-recon-grid' },
          recon.items.map((row, idx) => h('div', { key: `${row.sourceSystem}-${row.period}-${idx}` },
            h('div', { className: 'dbt-row-name' }, `${row.sourceSystem} · ${row.period}`),
            h('div', { className: 'dbt-row-amount dbt-tabular' }, row.accountingArCents !== null ? formatMoney(row.accountingArCents) : '—'),
            row.note ? h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } }, row.note) : null,
          )),
        ),
      ) : null,
    )
  }

  function DealBoardHome({
    t,
    board,
    snapshotData,
    viewMode: controlledViewMode,
    onViewModeChange,
    stageFilter: controlledStageFilter,
    onStageFilterChange,
    searchQuery: controlledSearchQuery,
    onSearchQueryChange,
    pastExpanded: controlledPastExpanded,
    onPastExpandedChange,
    qualifyOverrides = {},
    onSelectDeal,
    dealsSessions = [],
    archivedIds = [],
    onOpenSession,
    MatterReverseBadges,
  }: DealBoardHomeProps) {
    const [localViewMode, setLocalViewMode] = useState<'list' | 'kanban'>('list')
    const [showTimeline, setShowTimeline] = useState(false)
    const [localStageFilter, setLocalStageFilter] = useState<'all' | DealBoardStage>('all')
    const [localSearchQuery, setLocalSearchQuery] = useState('')
    const [localPastExpanded, setLocalPastExpanded] = useState(false)

    const viewMode = controlledViewMode ?? localViewMode
    const setViewMode = (mode: 'list' | 'kanban') => {
      if (onViewModeChange) onViewModeChange(mode)
      else setLocalViewMode(mode)
    }
    const stageFilter = controlledStageFilter ?? localStageFilter
    const setStageFilter = (next: 'all' | DealBoardStage) => {
      if (onStageFilterChange) onStageFilterChange(next)
      else setLocalStageFilter(next)
    }
    const searchQuery = controlledSearchQuery ?? localSearchQuery
    const setSearchQuery = (next: string) => {
      if (onSearchQueryChange) onSearchQueryChange(next)
      else setLocalSearchQuery(next)
    }
    const pastExpanded = controlledPastExpanded ?? localPastExpanded
    const setPastExpanded = (next: boolean) => {
      if (onPastExpandedChange) onPastExpandedChange(next)
      else setLocalPastExpanded(next)
    }

    const { q, byStage } = groupAndFilterBoardDeals(board, searchQuery)

    const missingLabel = t('v8.walletTableMissing')
    const moneyStyle = t('v8.moneyStyle')
    const cash = board.cashSummary
    const pendingContractCount = typeof cash.activeCount === 'number'
      && typeof cash.activeContractCount === 'number'
      && cash.activeCount > cash.activeContractCount
      ? cash.activeCount - cash.activeContractCount
      : 0
    const lead = board.calmLead
    const ReverseBadgesComp = MatterReverseBadges as ((props: Record<string, unknown>) => unknown) | undefined

    const overviewObj = (snapshotData.overview && typeof snapshotData.overview === 'object')
      ? snapshotData.overview as {
        readonly figures?: { readonly gapCents?: number | null }
        readonly weekOverWeek?: { readonly available?: unknown; readonly reason?: unknown }
      }
      : null
    const quarterGapCents = typeof overviewObj?.figures?.gapCents === 'number' && overviewObj.figures.gapCents > 0
      ? overviewObj.figures.gapCents
      : null
    const remoteCacheObj = (snapshotData.remoteCache && typeof snapshotData.remoteCache === 'object')
      ? snapshotData.remoteCache as {
        readonly configured?: unknown
        readonly sources?: readonly {
          readonly id?: unknown
          readonly providerLabel?: unknown
          readonly fetchedAt?: unknown
          readonly readOnlyVerified?: unknown
          readonly state?: unknown
        }[]
        readonly conflicts?: readonly unknown[]
      }
      : null
    const remoteSources = remoteCacheObj?.configured === true && Array.isArray(remoteCacheObj.sources)
      ? remoteCacheObj.sources.filter((s) => Boolean(s && typeof s === 'object'))
      : []
    const remoteConflictCount = Array.isArray(remoteCacheObj?.conflicts) ? remoteCacheObj.conflicts.length : 0

    const renderDealCard = (deal: DealBoardItem, compact: boolean) => {
      const triggerId = `dbt-v8-deal-btn-${deal.id}`
      const badge = dealToneBadge(deal, t)
      const displayAmt = deal.amountCents !== null ? deal.amountCents : deal.quoteAmountCents
      const hasDistinctQuote = deal.stage === 'negotiating'
        && deal.amountCents !== null
        && deal.quoteAmountCents !== null
        && deal.quoteAmountCents !== deal.amountCents
      const archName = t(`v8.archLabel.${deal.archetypeId}`)
      const summary = dealOneLineSummary(deal, t)
      return h('div', {
        key: deal.id,
        className: `dbt-v8-card-wrap ${toneClass(deal.tone)}${compact ? ' is-compact' : ''}`,
      },
        h('button', {
          id: triggerId,
          type: 'button',
          className: `dbt-v8-deal-card${compact ? ' is-compact' : ''}`,
          'data-testid': `v8-deal-card-${deal.id}`,
          'data-open-deal': deal.id,
          onClick: () => onSelectDeal(deal.id, triggerId),
        },
          h('div', { className: 'dbt-v8-card-main' },
            h('div', { className: 'dbt-v8-card-top' },
              h('span', { className: 'dbt-v8-card-name' }, localizedDealTitle(deal, t)),
              Tooltip
                ? h(Tooltip, { content: `${badge.label} · ${localizeStageText(deal, t)}`, placement: 'above' },
                  h(Badge, { tone: badge.tone }, badge.label),
                )
                : h(Badge, { tone: badge.tone }, badge.label),
              deal.archetypeId !== 'fixed-delivery'
                ? h('span', { className: 'dbt-v8-arch-pill' }, archName)
                : null,
              deal.sourceOrigin === 'remote'
                ? h('span', { className: 'dbt-v8-remote-pill', 'data-testid': 'v8-deal-remote-badge' }, t('v8.remoteBadge'))
                : null,
              deal.remoteConflict
                ? h('span', { className: 'dbt-v8-conflict-pill', 'data-testid': 'v8-deal-conflict-badge' }, t('v8.conflictBadge'))
                : null,
            ),
            h('p', { className: 'dbt-v8-card-summary' }, summary),
            renderMicroBar(deal, t, qualifyOverrides),
          ),
          h('div', { className: 'dbt-v8-card-right' },
            h('strong', { className: 'dbt-v8-card-amt dbt-tabular' },
              displayAmt !== null
                ? `${hasDistinctQuote ? `${t('v8.oppBasisPrefix')} ` : ''}${formatCompactMoney(displayAmt, missingLabel, moneyStyle)}`
                : '—'),
            hasDistinctQuote
              ? h('span', { className: 'dbt-v8-card-subamt dbt-tabular' },
                `${t('v8.quotePrefix')} ${formatCompactMoney(deal.quoteAmountCents, missingLabel, moneyStyle)}`)
              : null,
            h('span', { className: 'dbt-v8-card-cta' }, t('v8.openDetailHint')),
          ),
        ),
        ReverseBadgesComp && dealsSessions.length > 0
          ? h('div', { className: 'dbt-v8-card-reverse' },
            h(ReverseBadgesComp, {
              t,
              anchorId: deal.quoteId ?? deal.id,
              anchorLabel: `${localizedDealTitle(deal, t)} (${deal.quoteId ?? deal.sourceId ?? deal.id})`,
              data: snapshotData,
              sessions: dealsSessions,
              archivedIds,
              onOpenSession,
            }),
          )
          : null,
      )
    }

    const stages: readonly { readonly id: DealBoardStage; readonly title: string }[] = [
      { id: 'negotiating', title: t('v8.groupNegotiating') },
      { id: 'active', title: t('v8.groupActive') },
      { id: 'exploring', title: t('v8.groupExploring') },
      { id: 'past', title: t('v8.groupPast') },
    ]
    const visibleStages = stageFilter === 'all' ? stages : stages.filter((s) => s.id === stageFilter)
    const anyMissingCore = !board.tableAvailability.opportunities
      || !board.tableAvailability.contracts
      || !board.tableAvailability.receivables
    const healthObj = (snapshotData.health && typeof snapshotData.health === 'object')
      ? snapshotData.health as { readonly opportunityTableRead?: unknown; readonly headline?: unknown }
      : null
    const oppTableMissing = !board.tableAvailability.opportunities || healthObj?.opportunityTableRead === false
    const wowMissingReason = overviewObj?.weekOverWeek?.available === false && typeof overviewObj.weekOverWeek.reason === 'string'
      ? overviewObj.weekOverWeek.reason
      : ''
    const missingNoteParts: string[] = []
    if (oppTableMissing) {
      missingNoteParts.push(t('risk.cannotJudge'))
      if (typeof healthObj?.headline === 'string' && healthObj.headline.trim() !== '') {
        missingNoteParts.push(healthObj.headline.trim())
      }
      if (wowMissingReason !== '') {
        missingNoteParts.push(`${t('v8.wowMissingPrefix')}${wowMissingReason}`)
      }
    } else if (anyMissingCore) {
      missingNoteParts.push(t('v8.missingTableHint'))
    }

    return h('div', { className: 'dbt-v8-board', 'data-testid': 'v8-deal-board' },
      // Layer 1: Calm lead + Top-3 Urgent Focus Action Cards
      h('section', { className: 'dbt-v8-calm-lead', 'data-testid': 'v8-calm-lead', role: 'status' },
        h('div', { className: 'dbt-v8-calm-head' },
          h('span', { className: 'dbt-v8-calm-text' },
            `${t('v8.calmPrefix')} ${lead.runningCount} ${t('v8.walletCountSuffix')}`,
            lead.urgentFocus.length > 0
              ? ` · ${t('v8.calmFocusPrefix')}`
              : ` · ${t('v8.calmAllClear')}`,
          ),
          lead.quietCount > 0 && lead.urgentFocus.length > 0
            ? h('span', { className: 'dbt-v8-calm-rest' }, `${t('v8.calmRestPrefix')} ${lead.quietCount}`)
            : null,
        ),
        lead.urgentFocus.length > 0
          ? h('div', { className: 'dbt-v8-urgent-grid', 'data-testid': 'v8-urgent-focus-cards' },
            lead.urgentFocus.slice(0, 3).map((item) => {
              const isDanger = item.kind === 'overdue' || item.kind === 'quote-breach'
              const itemMetric = item.kind === 'overdue' && item.amountCents !== null
                ? `${t('v8.badgeOverdue')} ${formatCompactMoney(item.amountCents, missingLabel, moneyStyle)}`
                : item.kind === 'quote-breach'
                  ? t('v8.verdictRejectShort')
                  : (item.amountCents !== null ? formatCompactMoney(item.amountCents, missingLabel, moneyStyle) : t('v8.badgeRiskDanger'))
              return h('button', {
                key: `${item.kind}-${item.dealId}`,
                type: 'button',
                id: `dbt-v8-focus-${item.dealId}`,
                className: `dbt-v8-urgent-card ${isDanger ? 'is-danger' : 'is-warn'}`,
                'data-testid': `v8-focus-pill-${item.dealId}`,
                onClick: () => onSelectDeal(item.dealId, `dbt-v8-focus-${item.dealId}`),
              },
                h('span', { className: 'dbt-v8-urgent-top' },
                  h('span', { className: 'dbt-v8-focus-dot', 'aria-hidden': true }),
                  h('strong', { className: 'dbt-v8-urgent-name' }, formatLocalizedDealName(
                    {
                      name: item.name,
                      disambiguationTag: item.disambiguationTag,
                      signedMonth: item.signedMonth,
                    },
                    t,
                  )),
                ),
                h('span', { className: 'dbt-v8-urgent-meta dbt-tabular' }, itemMetric),
              )
            }),
          )
          : null,
      ),

      remoteSources.length > 0
        ? h('div', { className: 'dbt-v8-remote-strip', role: 'status', 'data-testid': 'v8-remote-source-strip' },
          h('div', { className: 'dbt-v8-remote-strip-main' },
            h(Badge, { tone: 'success' }, t('v8.remoteStripBadge')),
            h('span', { className: 'dbt-v8-remote-strip-names' },
              Array.from(new Set(remoteSources.map((s) => String(s.providerLabel ?? s.id ?? '')).filter(Boolean))).join(' · ')),
            remoteSources[0]?.fetchedAt
              ? h('span', { className: 'dbt-v8-remote-strip-time' }, `${t('v8.remoteStripSyncedAt')} ${String(remoteSources[0].fetchedAt)}`)
              : null,
          ),
          remoteConflictCount > 0
            ? h(Badge, { tone: 'warn' }, `${remoteConflictCount} ${t('v8.remoteStripConflictSuffix')}`)
            : null,
        )
        : null,

      // Layer 2: 3 Money Wallets with prominent overdue & target gap callouts
      h('section', { className: 'dbt-v8-wallet', 'data-testid': 'v8-cash-wallet' },
        h('div', { className: 'dbt-v8-wallet-grid' },
          h('div', { className: 'dbt-v8-wallet-tile' },
            h('div', { className: 'dbt-v8-w-top' },
              h('span', { className: 'dbt-v8-w-label' }, t('v8.walletScheduled')),
              typeof cash.overdueCents === 'number' && cash.overdueCents > 0
                ? (Tooltip
                  ? h(Tooltip, { content: `${t('v8.walletScheduled')} · ${t('v8.walletOverdueChipPrefix')}`, placement: 'above' },
                    h(Badge, { tone: 'danger' }, `${t('v8.walletOverdueChipPrefix')} ${formatCompactMoney(cash.overdueCents, missingLabel, moneyStyle)}`),
                  )
                  : h(Badge, { tone: 'danger' }, `${t('v8.walletOverdueChipPrefix')} ${formatCompactMoney(cash.overdueCents, missingLabel, moneyStyle)}`))
                : null,
            ),
            h('strong', { className: 'dbt-v8-w-val dbt-tabular' },
              formatCompactMoney(cash.scheduledOutstandingCents, missingLabel, moneyStyle),
            ),
            h('span', { className: 'dbt-v8-w-sub dbt-tabular' },
              `${t('v8.walletReceivedSub')} ${formatCompactMoney(cash.receivedCents, missingLabel, moneyStyle)}`,
              typeof cash.unscheduledCents === 'number' && cash.unscheduledCents > 0
                ? ` · ${t('v8.walletUnscheduledPrefix')} ${formatCompactMoney(cash.unscheduledCents, missingLabel, moneyStyle)}`
                : '',
              pendingContractCount > 0 && typeof cash.activeContractCount === 'number'
                ? ` · ${cash.activeContractCount} ${t('v8.activeContractsSub')} / ${pendingContractCount} ${t('v8.pendingContractsSub')}`
                : '',
            ),
          ),
          h('div', { className: 'dbt-v8-wallet-tile' },
            h('div', { className: 'dbt-v8-w-top' },
              h('span', { className: 'dbt-v8-w-label' }, t('v8.walletNegotiating')),
              quarterGapCents !== null
                ? (Tooltip
                  ? h(Tooltip, { content: `${t('v8.walletNegotiating')} · ${t('v8.walletGapChipPrefix')}`, placement: 'above' },
                    h(Badge, { tone: 'warn' }, `${t('v8.walletGapChipPrefix')} ${formatCompactMoney(quarterGapCents, missingLabel, moneyStyle)}`),
                  )
                  : h(Badge, { tone: 'warn' }, `${t('v8.walletGapChipPrefix')} ${formatCompactMoney(quarterGapCents, missingLabel, moneyStyle)}`))
                : null,
            ),
            h('strong', { className: 'dbt-v8-w-val dbt-tabular' },
              formatCompactMoney(cash.negotiatingTotalCents, missingLabel, moneyStyle),
            ),
            h('span', { className: 'dbt-v8-w-sub dbt-tabular' },
              cash.negotiatingCount !== null ? `${cash.negotiatingCount} ${t('v8.walletCountSuffix')}` : missingLabel,
              cash.quarterSignedCents !== null ? ` · ${t('v8.walletQuarterSignedPrefix')} ${formatCompactMoney(cash.quarterSignedCents, missingLabel, moneyStyle)}` : '',
              typeof cash.priorActiveContractsCents === 'number' && cash.priorActiveContractsCents > 0
                ? ` · ${t('v8.walletPriorPrefix')} ${formatCompactMoney(cash.priorActiveContractsCents, missingLabel, moneyStyle)}`
                : '',
            ),
          ),
          h('div', { className: 'dbt-v8-wallet-tile' },
            h('span', { className: 'dbt-v8-w-label' }, t('v8.walletExploring')),
            h('strong', { className: 'dbt-v8-w-val dbt-tabular' },
              formatCompactMoney(cash.exploringTotalCents, missingLabel, moneyStyle),
            ),
            h('span', { className: 'dbt-v8-w-sub dbt-tabular' },
              cash.exploringCount !== null ? `${cash.exploringCount} ${t('v8.walletCountSuffix')}` : missingLabel,
            ),
          ),
        ),
        (board.cashTimeline.length > 0 || cash.reconciliation.available)
          ? (() => {
            const tlBtn = h('button', {
              type: 'button',
              className: 'dbt-expand-btn',
              'data-testid': 'v8-cash-timeline-toggle',
              'aria-expanded': showTimeline,
              onClick: () => setShowTimeline((prev) => !prev),
            },
              h('span', null, t('v8.timelineToggle')),
              h(Icon, { name: 'chevron', size: 14 }),
            )
            return h('div', { className: 'dbt-v8-timeline-bar' },
              Tooltip ? h(Tooltip, { content: t('v8.timelineToggle'), placement: 'above' }, tlBtn) : tlBtn,
            )
          })()
          : null,
        showTimeline ? renderTimeline(board.cashTimeline, cash, t, onSelectDeal) : null,
      ),

      missingNoteParts.length > 0 ? h('p', { className: 'dbt-v8-missing-note', role: 'status', 'data-testid': 'v8-missing-table-note' }, missingNoteParts.join(' · ')) : null,

      // Toolbar: filter pills + search + list/kanban toggle
      h('div', { className: 'dbt-v8-toolbar' },
        h('div', { className: 'dbt-v8-filter-pills' },
          h('button', {
            type: 'button',
            className: `dbt-v8-pill${stageFilter === 'all' ? ' is-active' : ''}`,
            'aria-pressed': stageFilter === 'all',
            onClick: () => setStageFilter('all'),
          }, t('v8.filterAll')),
          stages.map((s) => h('button', {
            key: s.id,
            type: 'button',
            className: `dbt-v8-pill${stageFilter === s.id ? ' is-active' : ''}`,
            'aria-pressed': stageFilter === s.id,
            onClick: () => setStageFilter(s.id),
          }, `${s.title.split(/[·/]/)[0].trim()} (${byStage[s.id].length})`)),
        ),
        h('div', { className: 'dbt-v8-toolbar-right' },
          h('input', {
            type: 'search',
            className: 'dbt-input dbt-v8-search',
            'data-testid': 'v8-search-input',
            'aria-label': t('searchDealsAria'),
            value: searchQuery,
            placeholder: t('v8.searchPlaceholder'),
            onChange: (ev: { target?: { value?: string } }) => setSearchQuery(String(ev?.target?.value ?? '')),
          }),
          h('div', { className: 'dbt-v8-view-toggle', role: 'group' },
            h('button', {
              type: 'button',
              className: `dbt-v8-view-btn${viewMode === 'list' ? ' is-active' : ''}`,
              'data-testid': 'v8-view-list',
              'aria-pressed': viewMode === 'list',
              onClick: () => setViewMode('list'),
            }, t('v8.viewList')),
            h('button', {
              type: 'button',
              className: `dbt-v8-view-btn${viewMode === 'kanban' ? ' is-active' : ''}`,
              'data-testid': 'v8-view-kanban',
              'aria-pressed': viewMode === 'kanban',
              onClick: () => setViewMode('kanban'),
            }, t('v8.viewKanban')),
          ),
        ),
      ),

      // Main 4 lifecycle groups (List or 4-column Kanban)
      viewMode === 'kanban'
        ? h('div', { className: 'dbt-v8-kanban', 'data-testid': 'v8-kanban-grid' },
          visibleStages.map((stage) => h('section', {
            key: stage.id,
            className: 'dbt-v8-kanban-col',
            'data-group': stage.id,
          },
            h('div', { className: 'dbt-v8-group-head' },
              h('h2', { className: 'dbt-v8-group-title' }, stage.title),
              h('span', { className: 'dbt-v8-group-count dbt-tabular' }, String(byStage[stage.id].length)),
            ),
            byStage[stage.id].length > 0
              ? h('div', { className: 'dbt-v8-kanban-cards' }, byStage[stage.id].map((d) => renderDealCard(d, true)))
              : h('p', { className: 'dbt-v8-empty-hint' }, t('v8.emptyGroupHint')),
          )),
        )
        : h('div', { className: 'dbt-v8-list-groups' },
          visibleStages.map((stage) => {
            const isPast = stage.id === 'past'
            const isOpen = !isPast || pastExpanded || stageFilter === 'past' || q !== ''
            return h('section', {
              key: stage.id,
              className: 'dbt-v8-group',
              'data-group': stage.id,
            },
              h('div', { className: 'dbt-v8-group-head' },
                h('h2', { className: 'dbt-v8-group-title' },
                  stage.title,
                  h('span', { className: 'dbt-v8-group-count dbt-tabular' }, String(byStage[stage.id].length)),
                ),
                isPast && stageFilter !== 'past'
                  ? h('button', {
                    type: 'button',
                    className: 'dbt-expand-btn',
                    'data-testid': 'v8-past-toggle',
                    'aria-expanded': isOpen,
                    onClick: () => setPastExpanded(!pastExpanded),
                  }, isOpen ? t('v8.pastCollapse') : t('v8.pastExpand'), h(Icon, { name: 'chevron', size: 14 }))
                  : null,
              ),
              isOpen
                ? (byStage[stage.id].length > 0
                  ? h('div', { className: 'dbt-v8-card-list' }, byStage[stage.id].map((d) => renderDealCard(d, false)))
                  : h('p', { className: 'dbt-v8-empty-hint' }, t('v8.emptyGroupHint')))
                : null,
            )
          }),
        ),
    )
  }

  function Day0ColdStart({
    t,
    data,
    standalone = false,
    onLaunchPrompt,
    onOpenData,
    onOpenConfigHub,
  }: Day0ColdStartProps) {
    const [draft, setDraft] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [launchError, setLaunchError] = useState<string | null>(null)
    const isEn = isEnglishTranslator(t)
    const friendlyMessage = data?.code === 'DATA_EMPTY'
      ? t('v8.emptyMsgDataEmpty')
      : data?.code === 'DATA_DIR_NOT_FOUND'
        ? t('v8.emptyMsgDirNotFound')
        : data?.code === 'DATA_DIR_NOT_DIRECTORY'
          ? t('v8.emptyMsgNotDir')
          : null
    const rawMsg = typeof data?.message === 'string' ? data.message.trim() : ''
    const rawDiagnostic = isEn && friendlyMessage !== null
      ? null
      : (rawMsg === '' || (friendlyMessage !== null && rawMsg === friendlyMessage.trim())
        ? null
        : (friendlyMessage !== null && rawMsg.startsWith(friendlyMessage)
          ? rawMsg.slice(friendlyMessage.length).trim()
          : rawMsg))
    const submit = async () => {
      const trimmed = draft.trim()
      if (!trimmed || !onLaunchPrompt || submitting) return
      setSubmitting(true)
      setLaunchError(null)
      try {
        const result = await onLaunchPrompt(trimmed)
        if (result !== null && typeof result === 'object' && (result as { readonly ok?: unknown }).ok === true) {
          setDraft('')
          setLaunchError(null)
        } else if (result && typeof result === 'object') {
          const msg = (result as { readonly message?: unknown; readonly code?: unknown }).message
            ?? (result as { readonly code?: unknown }).code
          setLaunchError(typeof msg === 'string' && msg.trim() ? msg.trim() : t('loadFailed'))
        }
      } catch (err) {
        // Keep the user's draft intact when launching fails or throws.
        setLaunchError(err instanceof Error ? err.message : String(err))
      } finally {
        setSubmitting(false)
      }
    }
    const starters = [
      { id: 'quote', title: t('v8.day0Starter1Title'), prompt: t('v8.day0Starter1Prompt') },
      { id: 'squeeze', title: t('v8.day0Starter2Title'), prompt: t('v8.day0Starter2Prompt') },
      { id: 'early', title: t('v8.day0Starter3Title'), prompt: t('v8.day0Starter3Prompt') },
    ]
    return h('section', { className: 'dbt-v8-day0', 'data-testid': 'v8-day0-coldstart' },
      h('div', { className: 'dbt-v8-day0-card' },
        h('div', { className: 'dbt-v8-day0-eyebrow' },
          h(Icon, { name: 'book', size: 14 }),
          h('span', null, t('v8.day0Eyebrow')),
        ),
        h('h2', { className: 'dbt-v8-day0-title' }, t('v8.day0Title')),
        h('p', { className: 'dbt-v8-day0-sub' }, t('v8.day0Subtitle')),
        h('p', { className: 'dbt-v8-day0-status' }, t('emptyTitle')),
        friendlyMessage ? h('p', { className: 'dbt-v8-day0-msg' }, friendlyMessage) : null,
        rawDiagnostic
          ? h('details', { className: 'dbt-day0-diag', 'data-testid': 'v8-day0-diag-details' },
            h('summary', null, t('coldstartDiagSummary')),
            h('p', { className: 'dbt-v8-day0-msg' }, rawDiagnostic),
          )
          : null,
        h('div', { className: 'dbt-v8-day0-composer' },
          h('textarea', {
            className: 'dbt-input dbt-v8-day0-input',
            rows: 3,
            'aria-label': t('day0InputAria'),
            value: draft,
            placeholder: t('v8.day0Placeholder'),
            onChange: (ev: { target?: { value?: string } }) => {
              setLaunchError(null)
              setDraft(String(ev?.target?.value ?? ''))
            },
            onKeyDown: (ev: { key?: string; metaKey?: boolean; ctrlKey?: boolean; isComposing?: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean; keyCode?: number }; preventDefault?: () => void }) => {
              if (isImeEnter(ev) && (ev.metaKey || ev.ctrlKey)) {
                ev.preventDefault?.()
                void submit()
              }
            },
          }),
          launchError ? h('p', { className: 'dbt-inline-error', role: 'alert' }, launchError) : null,
          h('div', { className: 'dbt-v8-day0-actions' },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              disabled: submitting || !draft.trim() || !onLaunchPrompt,
              onClick: () => submit(),
            }, t('v8.day0Submit')),
          ),
        ),
        h('div', { className: 'dbt-v8-day0-starters' },
          h('span', { className: 'dbt-v8-day0-starters-label' }, t('v8.day0StartersTitle')),
          h('div', { className: 'dbt-v8-day0-starter-grid' },
            starters.map((s) => h('button', {
              key: s.id,
              type: 'button',
              className: 'dbt-v8-day0-starter',
              disabled: !onLaunchPrompt,
              onClick: () => onLaunchPrompt?.(s.prompt),
            },
              h('span', null, s.title),
              h('span', { className: 'dbt-v8-day0-arrow', 'aria-hidden': true }, '→'),
            )),
          ),
        ),
        h('div', { className: 'dbt-v8-day0-foot' },
          standalone && onOpenConfigHub
            ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              onClick: () => onOpenConfigHub('sources'),
            }, t('v8.day0ConnectBtn'))
            : null,
          onOpenData
            ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost',
              onClick: onOpenData,
            }, t('v8.day0NeedFilesBtn'))
            : null,
        ),
      ),
    )
  }

  return { DealBoardHome, Day0ColdStart }
}
