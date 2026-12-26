import { buildArchetypeProjection } from './blueprint-loader.ts'
import { daysBetween, normalizeAsOf, parseIsoDate, quarterOfDate } from './dates.ts'
import { buildDealBoard } from './deal-board.ts'
import { EVIDENCE_ID_PATTERN, decorateEvidenceIds, evidenceIdOf, readSourceFile } from './evidence.ts'
import { runHealth } from './health.ts'
import { formatBpsBig, formatCentsBig, formatWanFromCents } from './quote-core.ts'
import { runOverview } from './overview.ts'
import { runQuotes } from './quote.ts'
import { loadRemoteCache } from './remote-cache.ts'
import { loadRules } from './rules.ts'
import { compareNullableNumericDesc } from './schema-boundary.ts'

export { EVIDENCE_ID_PATTERN, decorateEvidenceIds, evidenceIdOf }

/**
 * Find the evidence object a home snapshot exposes under an opaque id.
 */
export function findEvidenceById(snapshot: any, id: any) {
  if (typeof id !== 'string' || !EVIDENCE_ID_PATTERN.test(id)) return null
  let found: any = null
  const seen = new WeakSet()
  const visit = (value: any) => {
    if (found !== null || value === null || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (
      typeof value.kind === 'string' && typeof value.file === 'string'
      && typeof value.excerpt === 'string' && typeof value.verified === 'boolean'
      && value.evidenceId === id
    ) {
      found = value
      return
    }
    for (const child of Object.values(value)) visit(child)
  }
  visit(snapshot)
  return found
}

function resolveQuoteOpportunityId(quote: any, opportunities: readonly any[]): string | null {
  const byId = new Map<string, any>(opportunities.map((o) => [o.opportunityId, o]))
  if (typeof quote.opportunityId === 'string' && quote.opportunityId !== '') {
    return byId.has(quote.opportunityId) ? quote.opportunityId : null
  }
  const project = typeof quote.project === 'string' ? quote.project.trim() : ''
  const customer = typeof quote.customer === 'string' ? quote.customer.trim() : ''
  if (project === '') return null
  const exactMatches = opportunities.filter((opp) => {
    const oppName = typeof opp.name === 'string' ? opp.name.trim() : ''
    const oppCustomer = typeof opp.customer === 'string' ? opp.customer.trim() : ''
    if (oppName !== project) return false
    if (customer !== '' && oppCustomer !== customer) return false
    return true
  })
  return exactMatches.length === 1 ? exactMatches[0].opportunityId : null
}

function deriveCrossBrief({ overview, health, quotes, asOf, effectiveRules, dealBoard }: any) {
  const opportunities: any[] = Array.isArray(health?.opportunities) ? health.opportunities : []
  const oppById = new Map<string, any>(opportunities.map((o) => [o.opportunityId, o]))
  type BoardEvLike = { readonly kind?: string; readonly file?: string; readonly sheet?: string; readonly locator?: string; readonly evidenceId?: string }
  const boardDealById = new Map<string, { readonly evidences?: readonly BoardEvLike[] }>(
    Array.isArray(dealBoard?.deals)
      ? (dealBoard.deals as readonly { readonly id: string; readonly evidences?: readonly BoardEvLike[] }[]).map((d) => [d.id, d])
      : [],
  )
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

  const quoteOpportunityLinks: Record<string, string | null> = {}
  for (const quote of quotes?.quotes ?? []) {
    quoteOpportunityLinks[quote.quoteId] = resolveQuoteOpportunityId(quote, opportunities)
  }

  const gapDealsJoined = (overview?.gapCoverage?.deals ?? []).map((deal: any) => {
    const h = oppById.get(deal.opportunityId)
    const w = wowById.get(deal.opportunityId)
    const flaggedRisks = (h?.risks ?? []).filter((r: any) => r.state === '已发现')
    const boardDeal = boardDealById.get(deal.opportunityId)
    const canonicalTableEvId = new Map<string, string>()
    for (const ev of boardDeal?.evidences ?? []) {
      if (ev?.kind === 'table' && typeof ev.evidenceId === 'string' && ev.evidenceId !== '') {
        canonicalTableEvId.set(`${ev.kind}\0${ev.file ?? ''}\0${ev.sheet ?? ''}\0${ev.locator ?? ''}`, ev.evidenceId)
      }
    }
    const resolveEvId = (e: BoardEvLike | null | undefined): string | null => {
      if (e?.kind === 'table') {
        const canonical = canonicalTableEvId.get(`${e.kind}\0${e.file ?? ''}\0${e.sheet ?? ''}\0${e.locator ?? ''}`)
        if (canonical) return canonical
      }
      return typeof e?.evidenceId === 'string' && e.evidenceId !== '' ? e.evidenceId : null
    }
    const riskEvidenceIds = flaggedRisks.flatMap((r: any) => (r.evidence ?? []).map(resolveEvId).filter(Boolean))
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
        ...(deal.evidence ?? []).map(resolveEvId).filter(Boolean),
        ...riskEvidenceIds,
      ])],
    }
  })

  const stageProbs: Record<string, number> = effectiveRules?.stageProbabilitiesBps ?? {}
  const closingSoonDeals = opportunities
    .flatMap((opp) => {
      if (typeof opp.expectedCloseDate !== 'string') return []
      const prob = Object.hasOwn(stageProbs, opp.stage) ? stageProbs[opp.stage] : 0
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

  const priorityAlerts: any[] = []

  // Rule 1: Worst quote breaching floor margin (or conditional accept).
  const quoteList: any[] = Array.isArray(quotes?.quotes) ? [...quotes.quotes] : []
  const alertableQuotes = quoteList
    .filter((q) => q.verdict === '不能接' || q.verdict === '有条件接')
    .sort((a, b) => {
      const rank = (v: string) => (v === '不能接' ? 0 : 1)
      return rank(a.verdict) - rank(b.verdict)
        || (a.trueMarginBps ?? Number.POSITIVE_INFINITY) - (b.trueMarginBps ?? Number.POSITIVE_INFINITY)
        || a.quoteId.localeCompare(b.quoteId)
    })
  if (alertableQuotes.length > 0) {
    const topQuote = alertableQuotes[0]
    const linkedOppId = quoteOpportunityLinks[topQuote.quoteId] ?? null
    const linkedOpp = linkedOppId ? oppById.get(linkedOppId) : null
    const pipeRisk = linkedOpp?.risks?.find((r: any) => r.id === 'pipelineInflation' && r.state === '已发现')
    const pdDev = topQuote.historyDeviation?.available
      ? topQuote.historyDeviation.items.find((i: any) => i.key === 'personDays' && i.flagged)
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
      ...(topQuote.evidence ?? []).map((e: any) => e.evidenceId),
      ...(pipeRisk?.evidence ?? []).map((e: any) => e.evidenceId),
      ...(topQuote.historyDeviation?.evidence ?? []).map((e: any) => e.evidenceId),
    ].filter(Boolean)
    const isReject = topQuote.verdict === '不能接'
    const baseReason = String(topQuote.verdictReason ?? '').replace(/[。，；\s]+$/, '')
    const marginGap = topQuote.trueMarginBps !== null && isReject
      ? `，距底线差 ${formatBpsBig(BigInt(topQuote.floorMarginBps) - BigInt(topQuote.trueMarginBps))}`
      : ''
    const floorDiff = topQuote.floorPriceCents !== null && isReject
      ? `（差 ${formatCentsBig(BigInt(topQuote.floorPriceCents) - BigInt(topQuote.inputs.quoteAmountCents), true)}）`
      : ''
    const summaryTail = `${baseReason}${marginGap}${floorDiff}`
    priorityAlerts.push({
      id: 'quote-breach',
      severity: isReject ? 'critical' : 'warning',
      eyebrow: `${isReject ? '报价跌破底线' : '报价有条件接'} · ${topQuote.quoteId}`,
      title: `${topQuote.customer || topQuote.project} ${formatWanFromCents(topQuote.inputs.quoteAmountCents)}报价毛利 ${formatBpsBig(topQuote.trueMarginBps)}，${topQuote.verdict}`,
      summary: summaryTail ? `${summaryTail}。` : '',
      ruleLabel: isReject
        ? (topQuote.trueMarginBps === null ? '真实毛利率无法计算（不含税收入为 0 或超界）' : `真实毛利 < ${formatBpsBig(topQuote.floorMarginBps)} 底线`)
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
    .filter((deal: any) => deal.healthLabel === '危险')
    .sort((a: any, b: any) => b.amountCents - a.amountCents || a.opportunityId.localeCompare(b.opportunityId))
  if (dangerCandidates.length > 0) {
    const hero = dangerCandidates[0]
    const opp = oppById.get(hero.opportunityId)
    const activeRiskLabels = (opp?.risks ?? [])
      .filter((r: any) => r.state === '已发现')
      .map((r: any) => r.label)
    priorityAlerts.push({
      id: 'gap-hero-danger',
      severity: 'critical',
      eyebrow: `缺口候选高危 · ${hero.opportunityId}`,
      title: `${hero.name}（${formatWanFromCents(hero.amountCents)}）已亮 ${hero.flaggedCount} 项红灯`,
      summary: overview?.figures?.gapCents !== null && overview?.figures?.gapCents > 0
        ? `补齐本季 ${formatWanFromCents(overview.figures.gapCents)} 缺口的重要候选，但存在已发现风险：${activeRiskLabels.join('、')}。`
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
    .filter((item: any) => item.overdue)
    .sort((a: any, b: any) => compareNullableNumericDesc(a.outstandingCents, b.outstandingCents) || a.dueDate.localeCompare(b.dueDate))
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
        ...(primary.evidence ?? []).map((e: any) => e.evidenceId),
        ...closingSoonDeals.map((d) => d.evidenceId),
      ].filter(Boolean),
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
      title: `${primary.customer || primary.name}（${formatWanFromCents(primary.amountCents)}）将在 ${deadlineText} 预计签约`,
      summary: `当前阶段为「${primary.stage}」，预计签约日 ${primary.expectedCloseDate}，请确认合同盖章与卡点。${moreText}`,
      ruleLabel: '48h 内预计签约且尚未签约',
      linkedBadges: closingSoonDeals.map((d) => `${d.customer || d.name} · ${d.stage}`),
      targetOpportunityId: primary.opportunityId,
      evidenceIds: closingSoonDeals.map((d) => d.evidenceId).filter(Boolean),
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

export async function buildHomeSnapshot(rootDir: any, options: any = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const quarter = options.quarter === undefined
    ? quarterOfDate(asOf).label
    : options.quarter
  const [loadedRules, overview, health, quotes, freshness, archetypes] = await Promise.all([
    loadRules(rootDir),
    runOverview(rootDir, { asOf, quarter }),
    runHealth(rootDir, { asOf }),
    runQuotes(rootDir, {
      asOf,
      ...(options.quoteId === undefined ? {} : { quoteId: options.quoteId }),
      ...(options.archetypeRegistry === undefined ? {} : { archetypeRegistry: options.archetypeRegistry }),
    }),
    loadL1Freshness(rootDir, asOf),
    buildArchetypeProjection(rootDir, options.archetypeRegistry ? { registry: options.archetypeRegistry } : {}),
  ])
  const remoteCache = await loadRemoteCache(rootDir, {
    asOf,
    localOpportunities: Array.isArray(health?.opportunities) ? health.opportunities : [],
  })
  // BUG-380 / BUG-449: snapshot.effectiveRules.quote must reflect the authoritative loaded
  // fixed-delivery archetype thresholds directly, even when 报价单.csv is missing or empty.
  const baseRules = structuredClone(loadedRules.rules)
  const fixedBp = Array.isArray(archetypes?.blueprints)
    ? archetypes.blueprints.find((b) => b.id === 'fixed-delivery')
    : undefined
  const quoteRuleOverrides: Partial<Record<
    'floorMarginBps' | 'targetMarginBps' | 'maxStandardWarrantyYears' | 'minAdvanceRatioBps' | 'fundingDaysAlert',
    number
  >> = {}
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
        quoteRuleOverrides[key] = value
      }
    }
  }
  const effectiveRules = fixedBp?.thresholds && baseRules?.quote
    ? { ...baseRules, quote: { ...baseRules.quote, ...quoteRuleOverrides } }
    : baseRules
  const opportunitiesForLink: readonly { opportunityId?: string; name?: string; customer?: string }[] =
    Array.isArray(health?.opportunities) ? health.opportunities : []
  const quoteOpportunityLinks: Record<string, string | null> = {}
  for (const quote of quotes?.quotes ?? []) {
    quoteOpportunityLinks[quote.quoteId] = resolveQuoteOpportunityId(quote, opportunitiesForLink)
  }
  const dealBoard = await buildDealBoard(rootDir, {
    asOf,
    quarter: overview.quarter,
    overview,
    health,
    quotes,
    crossBrief: { quoteOpportunityLinks },
    effectiveRules,
    archetypes,
  })
  const snapshot: any = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    asOf,
    quarter: overview.quarter,
    dataDir: rootDir,
    demo: options.demo === true,
    effectiveRules,
    rulesOverrides: loadedRules.overrides ?? {},
    archetypes,
    freshness,
    remoteCache,
    overview,
    health,
    quotes,
    dealBoard,
  }
  decorateEvidenceIds(snapshot)
  snapshot.crossBrief = deriveCrossBrief({
    overview: snapshot.overview,
    health: snapshot.health,
    quotes: snapshot.quotes,
    asOf,
    effectiveRules: snapshot.effectiveRules,
    dealBoard: snapshot.dealBoard,
  })
  return snapshot
}
