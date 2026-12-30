import { buildArchetypeProjection, loadArchetypeBlueprints } from './policy/loader.ts'
import { daysBetween, normalizeAsOf, parseIsoDate, quarterOfDate } from './dates.ts'
import { buildDealBoard } from './deal-board.ts'
import { decorateEvidenceIds, evidenceIdOf } from './ledger/evidence.ts'
import { readSourceFile } from './ledger/context.ts'
import { loadWorkspaceLedger } from './ledger/workspace.ts'
import { EVIDENCE_ID_PATTERN, resolveQuoteOpportunityId } from './ledger/contract.ts'
import { runHealth } from './health.ts'
import { formatBpsBig, formatCentsBig, formatWanFromCents } from './quote-core.ts'
import { runOverview } from './overview.ts'
import { runQuotes } from './quote.ts'
import { loadRemoteCache } from './remote-cache.ts'
import { compareNullableNumericDesc } from './schema-boundary.ts'

export { EVIDENCE_ID_PATTERN, decorateEvidenceIds, evidenceIdOf }

interface EvidenceNode {
  kind?: string
  file?: string
  excerpt?: string
  verified?: boolean
  evidenceId?: string
  sheet?: string
  locator?: string
}

interface HomeRiskLike {
  readonly id?: string
  readonly state?: string
  readonly label?: string
  readonly evidence?: readonly EvidenceNode[]
}

interface HomeOpportunityLike {
  readonly opportunityId: string
  readonly name?: string
  readonly customer?: string
  readonly owner?: string
  readonly amountCents?: number | null
  readonly stage?: string
  readonly expectedCloseDate?: string
  readonly evidence?: readonly EvidenceNode[]
  readonly risks?: readonly HomeRiskLike[]
  readonly health?: {
    readonly label?: string
    readonly flaggedCount?: number
    readonly unknownCount?: number
  }
}

interface HomeQuoteLike {
  readonly quoteId: string
  readonly opportunityId?: string
  readonly project?: string
  readonly customer?: string
  readonly verdict?: string
  readonly verdictReason?: string
  readonly trueMarginBps?: number | null
  readonly floorMarginBps?: number
  readonly floorPriceCents?: number | null
  readonly mustNegotiate?: readonly unknown[]
  readonly inputs: { readonly quoteAmountCents: number }
  readonly evidence?: readonly EvidenceNode[]
  readonly historyDeviation?: {
    readonly available?: boolean
    readonly items: readonly { readonly key?: string; readonly flagged?: boolean; readonly direction?: string; readonly deviationBps: number }[]
    readonly evidence?: readonly EvidenceNode[]
  }
}

interface HomeGapDealLike {
  readonly opportunityId: string
  readonly name?: string
  readonly amountCents: number
  readonly stage?: string
  readonly probabilityBps?: number | null
  readonly missingCondition?: string
  readonly evidence?: readonly EvidenceNode[]
}

interface HomeCollectionItemLike {
  readonly overdue?: boolean
  readonly contractId?: string
  readonly customer?: string
  readonly dueDate: string
  readonly dueCents: number
  readonly receivedCents: number
  readonly outstandingCents: number | null
  readonly overdueDays?: number
  readonly evidence?: readonly EvidenceNode[]
}

interface HomeWowChangeLike {
  readonly field?: string
  readonly opportunityId: string
  readonly deltaCents?: number
  readonly fromCents?: number
  readonly toCents?: number
  readonly reason?: string
}

interface HomeOverviewLike {
  readonly quarter: string
  readonly figures?: { readonly gapCents: number | null }
  readonly weekOverWeek?: { readonly changes?: readonly HomeWowChangeLike[] }
  readonly gapCoverage?: { readonly deals?: readonly HomeGapDealLike[] }
  readonly collections?: { readonly items?: readonly HomeCollectionItemLike[] }
}

interface HomeHealthLike {
  readonly opportunities?: readonly HomeOpportunityLike[]
}

interface HomeQuotesLike {
  readonly quotes?: readonly HomeQuoteLike[]
}

interface HomeDealBoardLike {
  readonly deals?: readonly { readonly id: string; readonly sourceId?: string; readonly evidences?: readonly EvidenceNode[] }[]
}

interface HomeEffectiveRulesLike {
  readonly stageProbabilitiesBps?: Record<string, number>
  readonly quote?: Record<string, number>
}

interface HomePriorityAlert {
  readonly id: string
  readonly severity: 'critical' | 'warning'
  readonly eyebrow: string
  readonly title: string
  readonly summary: string
  readonly ruleLabel: string
  readonly linkedBadges: string[]
  readonly targetQuoteId?: string
  readonly targetOpportunityId?: string | null
  readonly evidenceIds: string[]
  readonly primaryAction:
    | { readonly kind: 'sandbox'; readonly quoteId: string }
    | { readonly kind: 'evidence'; readonly evidenceId: string | null; readonly opportunityId?: string }
}

import type { DealsArchetypeRegistry } from './archetype-registry.ts'

export interface BuildHomeSnapshotOptions {
  readonly asOf?: string
  readonly quarter?: string
  readonly demo?: boolean
  readonly quoteId?: string
  readonly archetypeRegistry?: DealsArchetypeRegistry
}

/**
 * Find the evidence object a home snapshot exposes under an opaque id.
 */
export function findEvidenceById(snapshot: unknown, id: unknown): EvidenceNode | null {
  if (typeof id !== 'string' || !EVIDENCE_ID_PATTERN.test(id)) return null
  let found: EvidenceNode | null = null
  const seen = new WeakSet<object>()
  const visit = (value: unknown): void => {
    if (found !== null || value === null || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    const record = value as Record<string, unknown>
    if (
      typeof record.kind === 'string' && typeof record.file === 'string'
      && typeof record.excerpt === 'string' && typeof record.verified === 'boolean'
      && record.evidenceId === id
    ) {
      found = record as EvidenceNode
      return
    }
    for (const child of Object.values(record)) visit(child)
  }
  visit(snapshot)
  return found
}

function deriveCrossBrief({
  overview,
  health,
  quotes,
  asOf,
  effectiveRules,
  dealBoard,
}: {
  readonly overview?: HomeOverviewLike
  readonly health?: HomeHealthLike
  readonly quotes?: HomeQuotesLike
  readonly asOf: string
  readonly effectiveRules?: HomeEffectiveRulesLike
  readonly dealBoard?: HomeDealBoardLike
}) {
  const opportunities: readonly HomeOpportunityLike[] = Array.isArray(health?.opportunities) ? health.opportunities : []
  const oppById = new Map<string, HomeOpportunityLike>(opportunities.map((o) => [o.opportunityId, o]))
  const boardDeals = Array.isArray(dealBoard?.deals) ? dealBoard.deals : []
  const boardDealById = new Map<string, { readonly id: string; readonly evidences?: readonly EvidenceNode[] }>(
    boardDeals.map((d) => [d.id, d]),
  )
  const boardDealBySourceId = new Map<string, { readonly id: string; readonly evidences?: readonly EvidenceNode[] }>()
  for (const deal of boardDeals) {
    const sourceId = typeof deal.sourceId === 'string' && deal.sourceId !== '' ? deal.sourceId : null
    if (sourceId === null) continue
    const previous = boardDealBySourceId.get(sourceId)
    // After a duplicate ID is disambiguated, the same sourceId can be shared by
    // an opportunity and a quote. gapCoverage.opportunityId always names the
    // opportunity side, so prefer its canonical `opp:` entry.
    if (previous === undefined || (deal.id.startsWith('opp:') && !previous.id.startsWith('opp:'))) {
      boardDealBySourceId.set(sourceId, deal)
    }
  }
  const boardDealForOpportunity = (opportunityId: string) =>
    boardDealById.get(opportunityId) ?? boardDealBySourceId.get(opportunityId)
  const wowById = new Map<string, { deltaCents: number; fromCents: number | null; toCents: number | null; reason: string | null }>()
  for (const change of overview?.weekOverWeek?.changes ?? []) {
    if (change.field === '金额' && typeof change.deltaCents === 'number') {
      wowById.set(change.opportunityId, {
        deltaCents: change.deltaCents,
        fromCents: typeof change.fromCents === 'number' ? change.fromCents : null,
        toCents: typeof change.toCents === 'number' ? change.toCents : null,
        reason: change.reason ?? null,
      })
    }
  }

  const quoteOpportunityLinksMap = new Map<string, string | null>()
  for (const quote of quotes?.quotes ?? []) {
    quoteOpportunityLinksMap.set(quote.quoteId, resolveQuoteOpportunityId(quote, opportunities))
  }
  const quoteOpportunityLinks: Record<string, string | null> = Object.fromEntries(quoteOpportunityLinksMap)

  const gapDealsJoined = (overview?.gapCoverage?.deals ?? []).map((deal) => {
    const h = oppById.get(deal.opportunityId)
    const w = wowById.get(deal.opportunityId)
    const flaggedRisks = (h?.risks ?? []).filter((r) => r.state === '已发现')
    const boardDeal = boardDealForOpportunity(deal.opportunityId)
    const canonicalTableEvId = new Map<string, string>()
    for (const ev of boardDeal?.evidences ?? []) {
      if (ev?.kind === 'table' && typeof ev.evidenceId === 'string' && ev.evidenceId !== '') {
        canonicalTableEvId.set(`${ev.kind}\0${ev.file ?? ''}\0${ev.sheet ?? ''}\0${ev.locator ?? ''}`, ev.evidenceId)
      }
    }
    const resolveEvId = (e: EvidenceNode | null | undefined): string | null => {
      if (e?.kind === 'table') {
        const canonical = canonicalTableEvId.get(`${e.kind}\0${e.file ?? ''}\0${e.sheet ?? ''}\0${e.locator ?? ''}`)
        if (canonical) return canonical
      }
      return typeof e?.evidenceId === 'string' && e.evidenceId !== '' ? e.evidenceId : null
    }
    const riskEvidenceIds = flaggedRisks
      .flatMap((r) => (r.evidence ?? []).map(resolveEvId))
      .filter((evId): evId is string => evId !== null)
    return {
      opportunityId: deal.opportunityId,
      name: deal.name,
      amountCents: deal.amountCents,
      stage: deal.stage,
      probabilityBps: deal.probabilityBps,
      missingCondition: deal.missingCondition,
      healthLabel: h?.health?.label ?? '待核实',
      flaggedCount: h?.health?.flaggedCount ?? 0,
      unknownCount: h?.health?.unknownCount ?? 0,
      wowDeltaCents: w?.deltaCents ?? null,
      wowReason: w?.reason ?? null,
      evidenceIds: [...new Set([
        ...(deal.evidence ?? []).map(resolveEvId).filter((evId): evId is string => evId !== null),
        ...riskEvidenceIds,
      ])],
    }
  })

  const stageProbs: Record<string, number> = effectiveRules?.stageProbabilitiesBps ?? {}
  const closingSoonDeals = opportunities
    .flatMap((opp) => {
      if (typeof opp.expectedCloseDate !== 'string') return []
      const prob = Object.hasOwn(stageProbs, opp.stage ?? '') ? stageProbs[opp.stage ?? ''] : 0
      if (prob <= 0 || prob >= 10000) return []
      const left = daysBetween(asOf, opp.expectedCloseDate)
      if (left === null || left < 0 || left > 2) return []
      return [{
        opportunityId: opp.opportunityId,
        name: opp.name,
        customer: opp.customer,
        owner: opp.owner,
        amountCents: opp.amountCents,
        stage: opp.stage,
        expectedCloseDate: opp.expectedCloseDate,
        daysLeft: left,
        evidenceId: opp.evidence?.[0]?.evidenceId ?? null,
      }]
    })
    .sort((a, b) => a.expectedCloseDate.localeCompare(b.expectedCloseDate) || a.opportunityId.localeCompare(b.opportunityId))

  const priorityAlerts: HomePriorityAlert[] = []

  // Rule 1: Worst quote breaching floor margin (or conditional accept).
  const quoteList: HomeQuoteLike[] = Array.isArray(quotes?.quotes) ? [...quotes.quotes] : []
  const alertableQuotes = quoteList
    .filter((q) => q.verdict === '不能接' || q.verdict === '有条件接')
    .sort((a, b) => {
      const rank = (v: string | undefined) => (v === '不能接' ? 0 : 1)
      return rank(a.verdict) - rank(b.verdict)
        || (a.trueMarginBps ?? Number.POSITIVE_INFINITY) - (b.trueMarginBps ?? Number.POSITIVE_INFINITY)
        || a.quoteId.localeCompare(b.quoteId)
    })
  if (alertableQuotes.length > 0) {
    const topQuote = alertableQuotes[0]
    const linkedOppId = quoteOpportunityLinks[topQuote.quoteId] ?? null
    const linkedOpp = linkedOppId ? oppById.get(linkedOppId) : null
    const pipeRisk = linkedOpp?.risks?.find((r) => r.id === 'pipelineInflation' && r.state === '已发现')
    const pdDev = topQuote.historyDeviation?.available
      ? topQuote.historyDeviation.items.find((i) => i.key === 'personDays' && i.flagged)
      : null
    const linkedBadges: string[] = []
    if (pipeRisk) linkedBadges.push('商机 Pipeline 虚高')
    if (pdDev) {
      const direction = pdDev.direction === '低于' || pdDev.deviationBps < 0
        ? '偏低'
        : pdDev.direction === '高于' || pdDev.deviationBps > 0 ? '偏高' : '偏差'
      linkedBadges.push(`人天${direction} ${formatBpsBig(pdDev.deviationBps)}`)
    }
    const evIds = [
      ...(topQuote.evidence ?? []).map((e) => e.evidenceId),
      ...(pipeRisk?.evidence ?? []).map((e) => e.evidenceId),
      ...(topQuote.historyDeviation?.evidence ?? []).map((e) => e.evidenceId),
    ].filter((evId): evId is string => typeof evId === 'string' && evId !== '')
    const isReject = topQuote.verdict === '不能接'
    const baseReason = String(topQuote.verdictReason ?? '').replace(/[。，；\s]+$/, '')
    const floorBps = typeof topQuote.floorMarginBps === 'number' ? topQuote.floorMarginBps : null
    const marginGap = floorBps !== null && topQuote.trueMarginBps !== null && topQuote.trueMarginBps !== undefined && isReject
      ? `，距底线差 ${formatBpsBig(BigInt(floorBps) - BigInt(topQuote.trueMarginBps))}`
      : ''
    const floorDiff = topQuote.floorPriceCents !== null && topQuote.floorPriceCents !== undefined && isReject
      ? `（差 ${formatCentsBig(BigInt(topQuote.floorPriceCents) - BigInt(topQuote.inputs.quoteAmountCents), true)}）`
      : ''
    const summaryTail = `${baseReason}${marginGap}${floorDiff}`
    priorityAlerts.push({
      id: 'quote-breach',
      severity: isReject ? 'critical' : 'warning',
      eyebrow: `${isReject ? '报价跌破底线' : '报价有条件接'} · ${topQuote.quoteId}`,
      title: `${topQuote.customer || topQuote.project} ${formatWanFromCents(topQuote.inputs.quoteAmountCents)}报价毛利 ${formatBpsBig(topQuote.trueMarginBps ?? null)}，${topQuote.verdict}`,
      summary: summaryTail ? `${summaryTail}。` : '',
      ruleLabel: isReject
        ? (topQuote.trueMarginBps === null || floorBps === null ? '真实毛利率无法计算（不含税收入为 0 或超界）' : `真实毛利 < ${formatBpsBig(floorBps)} 底线`)
        : `未达目标毛利或存在 ${topQuote.mustNegotiate?.length ?? 0} 项必谈条款`,
      linkedBadges,
      targetQuoteId: topQuote.quoteId,
      targetOpportunityId: linkedOppId,
      evidenceIds: [...new Set(evIds)],
      primaryAction: { kind: 'sandbox', quoteId: topQuote.quoteId },
    })
  }

  // Rule 2: Highest-amount gap coverage candidate in Danger health.
  const dangerCandidates = gapDealsJoined
    .filter((deal) => deal.healthLabel === '危险')
    .sort((a, b) => b.amountCents - a.amountCents || a.opportunityId.localeCompare(b.opportunityId))
  if (dangerCandidates.length > 0) {
    const hero = dangerCandidates[0]
    const opp = oppById.get(hero.opportunityId)
    const activeRiskLabels = (opp?.risks ?? [])
      .filter((r) => r.state === '已发现')
      .map((r) => r.label ?? r.id ?? '')
    const gapCents = overview?.figures?.gapCents ?? null
    priorityAlerts.push({
      id: 'gap-hero-danger',
      severity: 'critical',
      eyebrow: `缺口候选高危 · ${hero.opportunityId}`,
      title: `${hero.name}（${formatWanFromCents(hero.amountCents)}）已亮 ${hero.flaggedCount} 项红灯`,
      summary: gapCents !== null && gapCents > 0
        ? `补齐本季 ${formatWanFromCents(gapCents)} 缺口的重要候选，但存在已发现风险：${activeRiskLabels.join('、')}。`
        : `该重点商机存在 ${hero.flaggedCount} 项已发现风险：${activeRiskLabels.join('、')}。`,
      ruleLabel: '缺口候选 × 健康度=危险',
      linkedBadges: activeRiskLabels,
      targetOpportunityId: hero.opportunityId,
      evidenceIds: hero.evidenceIds,
      primaryAction: { kind: 'evidence', evidenceId: hero.evidenceIds[0] ?? null, opportunityId: hero.opportunityId },
    })
  }

  // Rule 3: Overdue receivables combined with closing-soon opportunities.
  const overdueItems = (overview?.collections?.items ?? [])
    .filter((item) => item.overdue)
    .sort((a, b) => compareNullableNumericDesc(a.outstandingCents, b.outstandingCents) || a.dueDate.localeCompare(b.dueDate))
  if (overdueItems.length > 0) {
    const primary = overdueItems[0]
    const closingText = closingSoonDeals.length > 0
      ? `另有 ${closingSoonDeals.length} 单 48h 内临期签约。`
      : ''
    priorityAlerts.push({
      id: 'cash-overdue-closing',
      severity: 'warning',
      eyebrow: primary.contractId ? `回款逾期 · ${primary.contractId}` : '回款逾期',
      title: `${primary.customer}已逾期 ${formatCentsBig(primary.outstandingCents)}`,
      summary: `应于 ${primary.dueDate} 回款 ${formatCentsBig(primary.dueCents)}，已回 ${formatCentsBig(primary.receivedCents)}。${closingText}`,
      ruleLabel: '应回款日 < 今日且未回 > 0',
      linkedBadges: [
        `逾期 ${primary.overdueDays} 天`,
        ...closingSoonDeals.map((d) => `${d.customer || d.name} ${d.stage}`),
      ],
      evidenceIds: [
        ...(primary.evidence ?? []).map((e) => e.evidenceId),
        ...closingSoonDeals.map((d) => d.evidenceId),
      ].filter((evId): evId is string => typeof evId === 'string' && evId !== ''),
      primaryAction: { kind: 'evidence', evidenceId: primary.evidence?.[0]?.evidenceId ?? null },
    })
  } else if (closingSoonDeals.length > 0) {
    const primary = closingSoonDeals[0]
    const deadlineText = primary.daysLeft === 0 ? '今日' : `${primary.daysLeft} 天内`
    const moreText = closingSoonDeals.length > 1 ? `另有 ${closingSoonDeals.length - 1} 单同在 48h 内临期签约。` : ''
    priorityAlerts.push({
      id: 'closing-soon-deadline',
      severity: 'warning',
      eyebrow: `临期签约 · ${primary.opportunityId}`,
      title: `${primary.customer || primary.name}（${primary.amountCents !== null && primary.amountCents !== undefined ? formatWanFromCents(primary.amountCents) : '—'}）将在 ${deadlineText} 预计签约`,
      summary: `当前阶段为「${primary.stage}」，预计签约日 ${primary.expectedCloseDate}，请确认合同盖章与卡点。${moreText}`,
      ruleLabel: '48h 内预计签约且尚未签约',
      linkedBadges: closingSoonDeals.map((d) => `${d.customer || d.name} · ${d.stage}`),
      targetOpportunityId: primary.opportunityId,
      evidenceIds: closingSoonDeals.map((d) => d.evidenceId).filter((evId): evId is string => typeof evId === 'string' && evId !== ''),
      primaryAction: { kind: 'evidence', evidenceId: primary.evidenceId, opportunityId: primary.opportunityId },
    })
  }

  return {
    quoteOpportunityLinks,
    gapDealsJoined,
    closingSoonDeals,
    priorityAlerts: priorityAlerts.slice(0, 3),
  }
}

/**
 * The three-question snapshot read by the home panel. Every section is
 * computed by the same engine functions the agent tools call.
 */
async function loadL1Freshness(rootDir: string, asOf: string) {
  const relFile = '原始资料/L1/来源状态.json'
  const checked = await readSourceFile(rootDir, relFile)
  if (!checked.ok) return { available: false as const, file: relFile, lagDays: 0 }
  try {
    const raw = JSON.parse(checked.content)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { available: false as const, file: relFile, lagDays: 0, reason: '格式不是 JSON 对象' }
    }
    const lastCoveredDate = typeof raw.lastCoveredDate === 'string' ? raw.lastCoveredDate.trim() : ''
    if (parseIsoDate(lastCoveredDate) === null) {
      return { available: false as const, file: relFile, lagDays: 0, reason: 'lastCoveredDate 必须是 YYYY-MM-DD' }
    }
    const diff = daysBetween(lastCoveredDate, asOf)
    return {
      available: true as const,
      file: relFile,
      source: typeof raw.source === 'string' ? raw.source.trim() : 'L1 导出',
      lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt.trim() : '',
      lastCoveredDate,
      lagDays: typeof diff === 'number' && diff > 0 ? diff : 0,
    }
  } catch {
    return { available: false as const, file: relFile, lagDays: 0, reason: '无法解析来源状态.json' }
  }
}

export type HomeSnapshot = Awaited<ReturnType<typeof buildHomeSnapshot>>

export async function buildHomeSnapshot(rootDir: string, options: BuildHomeSnapshotOptions = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : options.quarter
  // E2 single source: one ledger load feeds every view of one home snapshot
  // (tables, rules, hybrid intake, L1 and snapshot once).
  const ledger = await loadWorkspaceLedger(rootDir, { asOf, quarter, includeL1: true, includeSnapshot: true })
  const legacyRules = {
    rules: ledger.context.rules,
    overrides: ledger.context.rulesOverrides,
    warnings: ledger.context.rulesInfo.warnings,
    source: ledger.context.rulesInfo.source,
  }
  const archetypeBundle = await loadArchetypeBlueprints(rootDir, {
    ...(options.archetypeRegistry ? { registry: options.archetypeRegistry } : {}),
    legacyRules,
  })
  const [overview, health, quotes, freshness, archetypes] = await Promise.all([
    runOverview(rootDir, { asOf, quarter, ledger }),
    runHealth(rootDir, { asOf, ledger }),
    runQuotes(rootDir, {
      asOf,
      ...(options.quoteId === undefined ? {} : { quoteId: options.quoteId }),
      ...(options.archetypeRegistry === undefined ? {} : { archetypeRegistry: options.archetypeRegistry }),
      ledger,
      loadedBlueprints: archetypeBundle,
    }),
    loadL1Freshness(rootDir, asOf),
    buildArchetypeProjection(rootDir, options.archetypeRegistry
      ? { registry: options.archetypeRegistry, loaded: archetypeBundle }
      : { loaded: archetypeBundle }),
  ])
  const remoteCache = await loadRemoteCache(rootDir, {
    asOf,
    localOpportunities: Array.isArray(health?.opportunities) ? health.opportunities : [],
    localModifiedAt: ledger.context.tables.opportunities?.modifiedAt,
    conflictPreference: ledger.hybrid.conflictPreference,
    precomputedConflicts: ledger.context.tables.opportunities?.remoteConflicts,
  })
  // BUG-380 / BUG-449: snapshot.effectiveRules.quote must reflect the authoritative loaded
  // fixed-delivery archetype thresholds directly, even when 报价单.csv is missing or empty.
  const baseRules = structuredClone(ledger.context.rules)
  const fixedBp = Array.isArray(archetypes?.blueprints)
    ? archetypes.blueprints.find((b) => b.id === 'fixed-delivery')
    : undefined
  const quoteRuleOverrides = new Map<
    'floorMarginBps' | 'targetMarginBps' | 'maxStandardWarrantyYears' | 'minAdvanceRatioBps' | 'fundingDaysAlert',
    number
  >()
  if (fixedBp?.thresholds && baseRules?.quote) {
    const quoteRuleKeys = [
      'floorMarginBps',
      'targetMarginBps',
      'maxStandardWarrantyYears',
      'minAdvanceRatioBps',
      'fundingDaysAlert',
    ] as const
    for (const key of quoteRuleKeys) {
      const value = fixedBp.thresholds[key]
      if (typeof value === 'number' && Number.isSafeInteger(value)) {
        quoteRuleOverrides.set(key, value)
      }
    }
  }
  const effectiveRules = fixedBp?.thresholds && baseRules?.quote
    ? { ...baseRules, quote: { ...baseRules.quote, ...Object.fromEntries(quoteRuleOverrides) } }
    : baseRules
  const opportunitiesForLink: readonly { opportunityId?: string; name?: string; customer?: string }[] =
    Array.isArray(health?.opportunities) ? health.opportunities : []
  const quoteOpportunityLinksMap = new Map<string, string | null>()
  for (const quote of quotes?.quotes ?? []) {
    quoteOpportunityLinksMap.set(quote.quoteId, resolveQuoteOpportunityId(quote, opportunitiesForLink))
  }
  const quoteOpportunityLinks: Record<string, string | null> = Object.fromEntries(quoteOpportunityLinksMap)
  const normalizeHealthForBoard = (h: typeof health) => ({
    ...h,
    opportunities: h.opportunities.map((opp) => ({
      ...opp,
      risks: opp.risks.map((r) => {
        const { evidence, ...rest } = r
        return {
          ...rest,
          id: String(r.id),
          ...(evidence ? {
            evidence: evidence.map((ev) => ({
              kind: ev.kind ?? 'document',
              file: ev.file ?? '',
              locator: ev.locator ?? '',
              excerpt: ev.excerpt ?? '',
              verified: ev.verified === true,
              ...(ev.format === undefined ? {} : { format: ev.format }),
              ...(ev.sheet === undefined ? {} : { sheet: ev.sheet }),
              ...(ev.row === undefined ? {} : { row: ev.row }),
              ...(ev.columns === undefined ? {} : { columns: ev.columns }),
              ...(ev.reason === undefined ? {} : { reason: ev.reason }),
              ...(ev.origin === undefined ? {} : { origin: ev.origin }),
              ...(ev.sourceType === undefined ? {} : { sourceType: ev.sourceType }),
              ...(ev.evidenceId === undefined ? {} : { evidenceId: ev.evidenceId }),
              ...(ev.sourceCode === undefined ? {} : { sourceCode: ev.sourceCode }),
              ...(ev.locatorMeta === undefined ? {} : { locatorMeta: ev.locatorMeta }),
              ...(ev.structuredFields === undefined ? {} : { structuredFields: ev.structuredFields }),
              ...(ev.provenanceHeader === undefined ? {} : { provenanceHeader: ev.provenanceHeader }),
            })),
          } : {}),
        }
      }),
    })),
  })
  const normalizedHealth = normalizeHealthForBoard(health)
  const dealBoard = await buildDealBoard(rootDir, {
    asOf,
    ledger,
    quarter: overview.quarter,
    overview,
    health: normalizedHealth,
    quotes,
    crossBrief: { quoteOpportunityLinks },
    effectiveRules,
    archetypes,
  })
  const baseSnapshot = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    asOf,
    quarter: overview.quarter,
    dataDir: rootDir,
    demo: options.demo === true,
    effectiveRules,
    rulesOverrides: ledger.context.rulesOverrides ?? {},
    archetypes,
    freshness,
    remoteCache,
    overview,
    health: normalizedHealth,
    quotes,
    dealBoard,
  }
  decorateEvidenceIds(baseSnapshot)
  const crossBrief = deriveCrossBrief({
    overview: baseSnapshot.overview as HomeOverviewLike,
    health: baseSnapshot.health as HomeHealthLike,
    quotes: baseSnapshot.quotes as HomeQuotesLike,
    asOf,
    effectiveRules: baseSnapshot.effectiveRules as HomeEffectiveRulesLike,
    dealBoard: baseSnapshot.dealBoard as HomeDealBoardLike,
  })
  return { ...baseSnapshot, crossBrief }
}
