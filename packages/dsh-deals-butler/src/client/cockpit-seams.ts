/**
 * Zero-dependency seam contracts and pure builders bridging Issue 01
 * (Executive Shell Cockpit) and Issue 02 (Connector Intake, Hybrid Ledger &
 * Dual-Perspective Config Bay).
 *
 * Strictly zero top-level React imports and zero Node built-ins so
 * `tools/build/build-plugin.ts` bundles it cleanly into `lib/client/index.js`.
 */
import {
  riskStateToCode,
  verdictToCode,
  type VerdictCode,
} from '../engine/i18n-codes.ts'
import {
  SANDBOX_INPUT_BOUNDS,
  computeQuoteCostsWithAdjustersBig,
  evaluateQuoteSandbox,
  evaluateQuoteVerdictOnly,
  evaluateSingleQuote,
  formatBpsAsPercentInput,
  formatBpsBig,
  formatCentsBig,
  formatWanFromCents,
  type EvaluatedQuote,
  type QuoteCalcInput,
  type QuoteCostAdjusterSpec,
  type QuoteRules,
} from '../engine/quote-core.ts'
import { DEFAULT_RULES } from '../engine/rules-core.ts'
import type { UnknownRecord } from './client-types.ts'
import { compareNullableNumericDesc } from '../engine/schema-boundary.ts'
import {
  buildHeroDealPrompt,
  buildHeroOverduePrompt,
  buildHeroQuotePrompt,
} from './handoff-prompts.ts'
import { RISK_LABEL_KEYS } from './locales.ts'

export interface CollectionInstallmentLike {
  readonly contractId?: string | null
  readonly dueDate?: string | null
  readonly overdue?: boolean | null
  readonly overdueDays?: number | null
  readonly outstandingCents?: number | null
}

/**
 * Deterministic composite key for a collection installment row (BUG-443).
 * Pass the item's index in the ORIGINAL `collections` array so filtered or
 * sorted lists keep identical keys matching `resolveCollectionInstallment`.
 */
export function collectionInstallmentKey(item: CollectionInstallmentLike | null | undefined, idx: number): string {
  return `${item?.contractId ?? ''}#${item?.dueDate ?? ''}#${idx}`
}

/** Strip internal composite suffix (`HT-2026-047#2026-12-15#2` -> `HT-2026-047`) for human display. */
export function formatAnchorDisplayId(raw: string | null | undefined): string {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  const hash = s.indexOf('#')
  return hash > 0 ? s.slice(0, hash) : s
}

export type LedgerSourceKind = 'local' | 'office' | 'crm' | 'finance' | 'mail' | 'custom'
export type LedgerSourceStatus = 'ok' | 'demo' | 'lag' | 'expired' | 'offline' | 'missing' | 'error'

/** Seam #1: `sidebar.footer.action` renders an array of sources (1 local in Issue 01; multi-source in Issue 02). */
export interface LedgerSourceSummary {
  id: string
  kind: LedgerSourceKind
  label: string
  status: LedgerSourceStatus
  detail: string
  readOnly: boolean
  tableCount?: number
  l1Count?: number
  snapshotCount?: number
  skippedCount?: number
  cacheTag?: string
  reconnectAction?: () => void
}

/** Seam #2: Hero inline confirmation slot (defaults to null in Issue 01; 1 plain-language unit confirm in Issue 02). */
export interface HeroInlinePromptSpec {
  id: string
  text: string
  confirmLabel: string
  rejectLabel: string
  onConfirm: () => void
  onReject: () => void
}

/** Seam #2: Optional connector-derived annotations on Hero decision cards. */
export interface HeroCardMeta {
  cacheTag?: string
  conflictNote?: string
  reconnectLabel?: string
  reconnectAction?: () => void
}

export interface HeroDecisionCard {
  id: string
  kind: 'quote' | 'deal' | 'collection'
  anchorId: string
  metric: string
  severity: 'critical' | 'warn' | 'info'
  badge: string
  title: string
  subtitle: string
  prompt: string
  rightTabKind: 'deals-sandbox' | 'deals-dossier'
  rightActionLabel: string
  meta?: HeroCardMeta
}

/** Seam #2: Segmented composer `+` menu (`[sources?, commands, anchors]`). */
export interface InputMenuItem {
  id: string
  label: string
  description?: string
  badge?: string
  checked?: boolean
  isCheckedForSession?: (sessionId?: string) => boolean
  disabled?: boolean
  onSelect: (sessionId?: string) => void
}

export interface InputMenuSection {
  id: 'sources' | 'commands' | 'anchors'
  title: string
  items: InputMenuItem[]
  footerAction?: { label: string; onSelect: () => void }
}

/** Paste-to-Sandbox 4-parameter handoff passed from Hero preflight into `deals-sandbox`. */
export interface SandboxPrefillParams {
  quoteId: string
  quoteWan?: string
  warrantyYears?: string
  fundingDays?: string
  advancePct?: string
}

/** Seam #3: Quick-launch popover groups attached to `sidebar.session.action` split button. */
export interface QuickLaunchItem {
  id: string
  label: string
  detail?: string
  prompt?: string
  actionKind: 'quote' | 'weekly' | 'paste' | 'draft'
  draftId?: string
  anchorId?: string
  hasDot?: boolean
}

export interface QuickLaunchGroup {
  id: 'quote' | 'weekly' | 'paste' | 'drafts'
  title: string
  items: QuickLaunchItem[]
}

/** Seam #4: Optional remote provenance header & dual-tab switcher on `deals-evidence`. */
export interface EvidenceRemoteProvenance {
  providerLabel: string
  fetchedAt: string
  readOnlyVerified: boolean
  untrustedExternal?: boolean
  sourceUri?: string
  cacheTag?: string
}

export interface EvidenceTabSpec {
  id: string
  label: string
  content?: string
}

/** Seam #4: Optional reconnect hook on unverified rows inside `deals-dossier`. */
export interface DossierReconnectHook {
  sourceLabel: string
  actionLabel: string
  onReconnect: () => void
}

/** Seam #5: Extension card mounted inside native Settings `settings.section` ("生意管家"). */
export interface SettingsDataSourcesEntrySpec {
  title: string
  subtitle: string
  actionLabel: string
  badge?: string
  onOpen: () => void
}

export interface ChatConnectorStatusSpec {
  readonly offlineMode: boolean
  readonly lastSyncedAt: string
  readonly quarantinedCount: number
  readonly needsAuthCount: number
  readonly onOpenAssistant: (perspective?: 'ai' | 'it', originLabel?: string) => void
}

/** Single extension registry consumed by Issue 02 without modifying Issue 01 components. */
export interface CockpitSeamExtensions {
  extraSources?: readonly LedgerSourceSummary[]
  heroInlinePrompt?: HeroInlinePromptSpec | null
  heroCardMetaByAnchor?: Readonly<Record<string, HeroCardMeta>>
  inputMenuSourcesSection?: InputMenuSection | null
  dossierReconnectByAnchor?: Readonly<Record<string, DossierReconnectHook>>
  settingsDataSourcesEntry?: SettingsDataSourcesEntrySpec | null
  chatConnectorStatus?: ChatConnectorStatusSpec | null
  onOpenCommonIntake?: (() => void) | null
  onOpenConfigBay?: (() => void) | null
  onSessionViewed?: ((sessionId: string) => void) | null
}

export interface SandboxScenarioPreset {
  id: 'base' | 'floor' | 'target' | 'stress'
  label: string
  labelKey?: string
  pctLabel?: string
  amountLabel?: string
  quoteAmountCents: bigint | null
  fundingDays: number
  warrantyYears: number
  grossMarginBps: bigint | null
  verdict: '能接' | '有条件接' | '不能接'
  verdictCode: VerdictCode
  unsolvable?: boolean
}

export interface CostBreakdownSegment {
  key: 'direct' | 'labor' | 'warranty' | 'fundingAndTax' | 'adjuster' | 'profit'
  labelKey: string
  cents: bigint
  pctTenths: number
  tone: 'direct' | 'labor' | 'warranty' | 'tax' | 'adjuster' | 'credit' | 'profit' | 'loss'
}

function asRec(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as UnknownRecord : {}
}

function asRecList(value: unknown): UnknownRecord[] {
  return Array.isArray(value) ? value.filter((item): item is UnknownRecord => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : []
}

function rulesFromQuote(quote: UnknownRecord | null | undefined, effectiveRules: UnknownRecord | null | undefined): QuoteRules {
  const quoteRules = quote?.quoteRules && typeof quote.quoteRules === 'object' ? quote.quoteRules as UnknownRecord : null
  const effQuote = effectiveRules?.quote && typeof effectiveRules.quote === 'object' ? effectiveRules.quote as UnknownRecord : null
  const rq = quoteRules ?? effQuote ?? (DEFAULT_RULES.quote as UnknownRecord) ?? effectiveRules ?? {}
  const pick = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isSafeInteger(v) ? v : fallback
  return {
    floorMarginBps: pick(quote?.floorMarginBps, pick(rq.floorMarginBps, DEFAULT_RULES.quote.floorMarginBps)),
    targetMarginBps: pick(quote?.targetMarginBps, pick(rq.targetMarginBps, DEFAULT_RULES.quote.targetMarginBps)),
    maxStandardWarrantyYears: pick(rq.maxStandardWarrantyYears, DEFAULT_RULES.quote.maxStandardWarrantyYears),
    minAdvanceRatioBps: pick(rq.minAdvanceRatioBps, DEFAULT_RULES.quote.minAdvanceRatioBps),
    fundingDaysAlert: pick(rq.fundingDaysAlert, DEFAULT_RULES.quote.fundingDaysAlert),
  }
}

/**
 * Strictly validate quote calculation inputs from snapshot quote rows.
 * Never invent missing financial defaults or round floats — return null if
 * any required integer field is missing or unsafe.
 */
export function normalizeQuoteCalcInput(quote: UnknownRecord | null | undefined, _effectiveRules?: object | null): QuoteCalcInput | null {
  const raw = quote?.inputs && typeof quote.inputs === 'object' && !Array.isArray(quote.inputs) ? quote.inputs as UnknownRecord : null
  if (!raw) return null
  const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
  if (!isNonNegInt(raw.quoteAmountCents) || !isNonNegInt(raw.personDaysHundredths)) return null
  if (
    !isNonNegInt(raw.vatRateBps)
    || !isNonNegInt(raw.directCostCents)
    || !isNonNegInt(raw.dayRateCents)
    || !isNonNegInt(raw.warrantyYears)
    || !isNonNegInt(raw.warrantyRateBps)
    || !isNonNegInt(raw.avgFundedCents)
    || !isNonNegInt(raw.annualCapitalRateBps)
    || !isNonNegInt(raw.fundingDays)
    || !isNonNegInt(raw.surchargeRateBps)
    || !isNonNegInt(raw.advanceRatioBps)
    || !isNonNegInt(raw.plannedDurationDays)
  ) {
    return null
  }
  if (raw.scopeDefined !== null && typeof raw.scopeDefined !== 'boolean') return null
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
    scopeDefined: raw.scopeDefined,
    plannedDurationDays: raw.plannedDurationDays,
  }
}

function localeFromT(t?: (key: string) => string): 'zh' | 'en' {
  if (typeof t === 'function' && t('readonly') === 'Read-only') return 'en'
  return 'zh'
}

function tr(t: ((key: string) => string) | undefined, key: string, fallback: string): string {
  if (typeof t !== 'function') return fallback
  const val = t(key)
  return val && val !== key ? val : fallback
}

/** Cold-start missing-data payloads returned by Host when a user hasn't populated the folder yet (not a refresh error). */
export function isColdStartMissingError(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as UnknownRecord).code ?? '') : ''
  return code === 'DATA_EMPTY' || code === 'DATA_DIR_NOT_FOUND'
}

/** Build `LedgerSourceSummary[]` for Seam #1 (single local source in Issue 01; appends Issue 02 sources cleanly). */
export function buildLedgerSources(
  snapshot: UnknownRecord | null | undefined,
  snapshotError: unknown,
  extraSources: readonly LedgerSourceSummary[] = [],
  t?: (key: string) => string,
): LedgerSourceSummary[] {
  const list: LedgerSourceSummary[] = []
  const localLabel = tr(t, 'localFolderLabel', '本机资料目录')
  if (!snapshot || snapshot.ok === false) {
    const isRealError = Boolean(snapshotError) && !isColdStartMissingError(snapshotError)
    list.push({
      id: 'local-folder',
      kind: 'local',
      label: localLabel,
      status: isRealError ? 'error' : 'missing',
      detail: isRealError
        ? tr(t, 'dockStatusRefreshFail', '刷新失败 · 待重试')
        : tr(t, 'dockStatusMissing', '尚未检测到可读账本'),
      readOnly: true,
      tableCount: 0,
      l1Count: 0,
      snapshotCount: 0,
      skippedCount: 0,
    })
    return extraSources.length > 0 ? [...list, ...extraSources] : list
  }
  const readSet = new Set<string>()
  const l1Set = new Set<string>()
  const snapSet = new Set<string>()
  const skippedSet = new Set<string>()
  for (const rawSec of [snapshot.overview, snapshot.health, snapshot.quotes]) {
    const sec = rawSec && typeof rawSec === 'object' ? rawSec as { readonly sources?: { readonly read?: readonly UnknownRecord[]; readonly skipped?: readonly UnknownRecord[] } } : null
    for (const src of Array.isArray(sec?.sources?.read) ? sec.sources.read : []) {
      const f = String(src?.file ?? '')
      if (!f) continue
      if (src?.kind === 'table') readSet.add(f)
      else if (src?.kind === 'document') l1Set.add(f)
      else if (src?.kind === 'snapshot') snapSet.add(f)
    }
    for (const sk of Array.isArray(sec?.sources?.skipped) ? sec.sources.skipped : []) {
      if (sk?.file) skippedSet.add(String(sk.file))
    }
  }
  const freshness = snapshot?.freshness && typeof snapshot.freshness === 'object'
    ? snapshot.freshness as { readonly lagDays?: unknown; readonly l1Count?: unknown }
    : null
  const rawLag = freshness?.lagDays
  const lagDays = typeof rawLag === 'number' && Number.isFinite(rawLag) ? rawLag : null
  const isLagging = lagDays !== null && lagDays > 0
  const errMsg = snapshotError
    ? (typeof snapshotError === 'string'
      ? snapshotError
      : String((snapshotError as { readonly message?: unknown })?.message ?? '')).trim()
    : ''
  const status: LedgerSourceStatus = snapshotError
    ? 'error'
    : isLagging
      ? 'lag'
      : snapshot.demo
        ? 'demo'
        : 'ok'
  const demoLbl = tr(t, 'dockStatusDemo', '演示账本')
  const liveLbl = tr(t, 'dockStatusLive', '实时账本')
  const lagLbl = tr(t, 'dockStatusLag', 'L1 滞后')
  const daysUnit = tr(t, 'dockDaysUnit', '天')
  const failPrefix = tr(t, 'dockStatusRefreshFailPrefix', '刷新失败')
  const detail = snapshotError
    ? (errMsg ? `${failPrefix} · ${errMsg.slice(0, 28)}` : tr(t, 'dockStatusRefreshFail', '刷新失败 · 沿用旧账'))
    : isLagging
      ? (snapshot.demo
        ? `${demoLbl} · ${lagLbl} ${lagDays} ${daysUnit}`
        : `${lagLbl} ${lagDays} ${daysUnit} · ${String(snapshot.asOf ?? '').slice(5)}`)
      : snapshot.demo
        ? `${demoLbl} · ${String(snapshot.asOf ?? '').slice(5)}`
        : `${liveLbl} · ${String(snapshot.asOf ?? '').slice(5)}`
  list.push({
    id: 'local-folder',
    kind: 'local',
    label: localLabel,
    status,
    detail,
    readOnly: true,
    tableCount: readSet.size,
    l1Count: l1Set.size || Number(freshness?.l1Count ?? 0),
    snapshotCount: snapSet.size,
    skippedCount: skippedSet.size,
  })
  return extraSources.length > 0 ? [...list, ...extraSources] : list
}

export function buildCoverageCounts(snapshot: UnknownRecord | null | undefined): {
  tables: number
  l1: number
  snapshots: number
  rulesOk: boolean
  skipped: number
} {
  const local = buildLedgerSources(snapshot, null)[0]
  return {
    tables: local?.tableCount ?? 0,
    l1: local?.l1Count ?? 0,
    snapshots: local?.snapshotCount ?? 0,
    rulesOk: Boolean(snapshot && snapshot.ok !== false && snapshot.effectiveRules),
    skipped: local?.skippedCount ?? 0,
  }
}

export function compactWanLabel(cents: number | bigint | null | undefined, locale: 'zh' | 'en' = 'zh'): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  const big = typeof cents === 'bigint' ? cents : BigInt(cents)
  const neg = big < 0n
  const abs = neg ? -big : big
  if (locale === 'en') {
    if (abs >= 100_000_000n) {
      const scaled = (abs + 500_000n) / 1_000_000n
      const whole = scaled / 100n
      const fracNum = scaled % 100n
      const sign = neg && scaled > 0n ? '-' : ''
      if (fracNum === 0n) return `${sign}¥${whole.toLocaleString('en-US')}M`
      return `${sign}¥${whole.toLocaleString('en-US')}.${fracNum.toString().padStart(2, '0').replace(/0+$/, '')}M`
    }
    if (abs >= 100_000n) {
      const k = (abs + 50_000n) / 100_000n
      const sign = neg && k > 0n ? '-' : ''
      return `${sign}¥${k.toLocaleString('en-US')}k`
    }
    const yuan = (abs + 50n) / 100n
    const sign = neg && yuan > 0n ? '-' : ''
    return `${sign}¥${yuan.toLocaleString('en-US')}`
  }
  const roundedHundredths = (abs + 5_000n) / 10_000n
  const whole = roundedHundredths / 100n
  const fracNum = roundedHundredths % 100n
  const sign = neg && roundedHundredths > 0n ? '-' : ''
  if (fracNum === 0n) return `${sign}${whole.toLocaleString('en-US')}万`
  const frac = fracNum.toString().padStart(2, '0').replace(/0+$/, '')
  return `${sign}${whole.toLocaleString('en-US')}.${frac}万`
}

/** Build up to 3 concise, non-truncated hero decision cards strictly from real snapshot data. */
export function buildHeroDecisionCards(
  snapshot: UnknownRecord | null | undefined,
  metaByAnchor: Readonly<Record<string, HeroCardMeta>> = {},
  t?: (key: string) => string,
): HeroDecisionCard[] {
  if (!snapshot || snapshot.ok === false) return []
  const locale = localeFromT(t)
  const cards: HeroDecisionCard[] = []

  // 1. Most urgent below-floor quote
  const quotes = asRecList(asRec(snapshot.quotes).quotes)
  const quoteVerdictCode = (q: UnknownRecord): VerdictCode => (
    typeof q.verdictCode === 'string'
      ? verdictToCode(q.verdictCode)
      : verdictToCode(typeof q.verdict === 'string' ? q.verdict : undefined)
  )
  const rankedQuotes = [...quotes].sort((a, b) => {
    const rank = (vc: VerdictCode) => (vc === 'reject' ? 0 : vc === 'conditional' ? 1 : 2)
    const am = typeof a.trueMarginBps === 'number' ? a.trueMarginBps : Number(asRec(a.costs).grossMarginBps ?? 999999)
    const bm = typeof b.trueMarginBps === 'number' ? b.trueMarginBps : Number(asRec(b.costs).grossMarginBps ?? 999999)
    return rank(quoteVerdictCode(a)) - rank(quoteVerdictCode(b)) || am - bm || String(a.quoteId ?? '').localeCompare(String(b.quoteId ?? ''))
  })
  const topQuote = rankedQuotes[0]
  if (topQuote?.quoteId) {
    const costsMargin = asRec(topQuote.costs).grossMarginBps
    const rawBps = typeof topQuote.trueMarginBps === 'number'
      ? BigInt(topQuote.trueMarginBps)
      : typeof costsMargin === 'number'
        ? BigInt(costsMargin)
        : null
    const marginText = rawBps === null ? '—' : formatBpsBig(rawBps)
    const shortName = String(topQuote.customer || topQuote.project || topQuote.quoteId).slice(0, 10)
    const verdict = String(topQuote.verdict ?? '')
    const isReject = quoteVerdictCode(topQuote) === 'reject'
    cards.push({
      id: `hero-quote-${topQuote.quoteId}`,
      kind: 'quote',
      anchorId: String(topQuote.quoteId),
      metric: marginText,
      severity: isReject ? 'critical' : 'warn',
      badge: isReject ? tr(t, 'heroBadgeReject', '低于底线 · 不可接') : (verdict || tr(t, 'heroBadgeReview', '报价复核')),
      title: `${shortName} · ${tr(t, 'heroTitleQuoteSuffix', '报价核查')}`,
      subtitle: `${topQuote.quoteId} · ${tr(t, 'heroSubQuote', '点此核算底线与必谈条款')}`,
      prompt: buildHeroQuotePrompt(t, { shortName, quoteId: String(topQuote.quoteId), marginText }),
      rightTabKind: 'deals-sandbox',
      rightActionLabel: tr(t, 'heroActionSandbox', '试算 →'),
      meta: metaByAnchor[String(topQuote.quoteId)],
    })
  }

  // 2. Highest-amount flagged deal
  const healthRec = asRec(snapshot.health)
  const attention = asRecList(healthRec.attention)
  const topDeal = [...attention].sort((a, b) => compareNullableNumericDesc(a.amountCents as number | null | undefined, b.amountCents as number | null | undefined))[0]
  if (topDeal?.opportunityId) {
    const isFlaggedRisk = (r: UnknownRecord): boolean => (
      r.stateCode !== undefined
        ? r.stateCode === 'flagged'
        : (typeof r.state === 'string' && riskStateToCode(r.state) === 'flagged')
    )
    const topRisks = asRecList(topDeal.risks)
    const flaggedRisks = topRisks.filter(isFlaggedRisk)
    const riskCount = Array.isArray(topDeal.risks)
      ? flaggedRisks.length
      : Number(topDeal.riskCount ?? 0)
    const primaryRisk = flaggedRisks[0]
    const primaryRiskId = typeof primaryRisk?.id === 'string' ? primaryRisk.id : ''
    const riskLabelKey = primaryRiskId && Object.hasOwn(RISK_LABEL_KEYS, primaryRiskId) ? RISK_LABEL_KEYS[primaryRiskId] : undefined
    const rawFirstRisk = typeof primaryRisk?.label === 'string' ? primaryRisk.label : undefined
    const firstRisk = riskLabelKey
      ? tr(t, riskLabelKey, rawFirstRisk ?? primaryRiskId)
      : rawFirstRisk
    const shortName = String(topDeal.customer || topDeal.name || topDeal.opportunityId).slice(0, 10)
    cards.push({
      id: `hero-deal-${topDeal.opportunityId}`,
      kind: 'deal',
      anchorId: String(topDeal.opportunityId),
      metric: topDeal.amountCents === null || topDeal.amountCents === undefined ? tr(t, 'confidence.missing', '缺失') : compactWanLabel(topDeal.amountCents as number | bigint, locale),
      severity: 'warn',
      badge: riskCount > 0
        ? `${riskCount} ${tr(t, 'heroBadgeRisksSuffix', '项风险')}`
        : tr(t, 'heroBadgeNeedsCheck', '需重点核查'),
      title: `${shortName} · ${tr(t, 'heroTitleDealSuffix', '风险体检')}`,
      subtitle: firstRisk
        ? `${firstRisk} · ${tr(t, 'heroSubDealFallback', '核查关键证据与推进卡点')}`
        : tr(t, 'heroSubDealFallback', '核查推进卡点与原文证据'),
      prompt: buildHeroDealPrompt(t, { name: String(topDeal.name || shortName), opportunityId: String(topDeal.opportunityId) }),
      rightTabKind: 'deals-dossier',
      rightActionLabel: tr(t, 'heroActionDossier', '台账 →'),
      meta: metaByAnchor[String(topDeal.opportunityId)],
    })
  }

  // 3. Overdue collection (or fallback unverified deal)
  const collectionItems = asRecList(asRec(asRec(snapshot.overview).collections).items)
  const overdueItems = collectionItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.overdue === true)
    .sort((a, b) => compareNullableNumericDesc(a.item.outstandingCents as number | null | undefined, b.item.outstandingCents as number | null | undefined))
  const topOverdueEntry = overdueItems[0]
  if (topOverdueEntry) {
    const { item: topOverdue, idx: topOverdueIdx } = topOverdueEntry
    const anchorKey = collectionInstallmentKey(topOverdue, topOverdueIdx)
    const shortName = String(topOverdue.customer || topOverdue.contractId || 'AR').slice(0, 10)
    const outstanding = topOverdue.outstandingCents
    const outstandingLabel = outstanding === null || outstanding === undefined ? tr(t, 'confidence.missing', '缺失') : compactWanLabel(outstanding as number | bigint, locale)
    const overdueDaysLabel = topOverdue.overdueDays ?? '—'
    cards.push({
      id: `hero-overdue-${anchorKey}`,
      kind: 'collection',
      anchorId: anchorKey,
      metric: outstandingLabel,
      severity: 'warn',
      badge: overdueItems.length > 1
        ? `${tr(t, 'heroBadgeOverdueMultiPrefix', '逾期 · 共')}${overdueItems.length}${tr(t, 'heroBadgeOverdueMultiSuffix', '笔')}`
        : tr(t, 'heroBadgeOverdue', '回款逾期'),
      title: `${shortName} · ${tr(t, 'heroTitleOverdueSuffix', '回款跟进')}`,
      subtitle: `${topOverdue.contractId ? `${topOverdue.contractId} · ` : ''}${tr(t, 'heroSubOverduePrefix', '逾期')} ${String(overdueDaysLabel)} ${tr(t, 'heroSubOverdueSuffix', '天待核实')}`,
      prompt: buildHeroOverduePrompt(t, { shortName, contractId: String(topOverdue.contractId ?? ''), outstandingLabel }),
      rightTabKind: 'deals-dossier',
      rightActionLabel: tr(t, 'heroActionDossier', '台账 →'),
      meta: metaByAnchor[anchorKey] ?? metaByAnchor[String(topOverdue.contractId ?? '')],
    })
  } else {
    const unverified = asRecList(healthRec.needsVerification)[0] ?? null
    if (unverified?.opportunityId) {
      const shortName = String(unverified.customer || unverified.name || unverified.opportunityId).slice(0, 10)
      cards.push({
        id: `hero-unv-${unverified.opportunityId}`,
        kind: 'deal',
        anchorId: String(unverified.opportunityId),
        metric: unverified.amountCents === null || unverified.amountCents === undefined ? tr(t, 'confidence.missing', '缺失') : compactWanLabel(unverified.amountCents as number | bigint, locale),
        severity: 'info',
        badge: tr(t, 'heroBadgeUnverified', '材料待核实'),
        title: `${shortName} · ${tr(t, 'heroTitleUnverifiedSuffix', '补齐线索')}`,
        subtitle: tr(t, 'heroSubUnverified', '关键证据不足，建议核对原表与纪要'),
        prompt: `${unverified.name || shortName}（${unverified.opportunityId}）目前材料不足待核实：请列出缺失证据与本周需确认项。`,
        rightTabKind: 'deals-dossier',
        rightActionLabel: tr(t, 'heroActionDossier', '台账 →'),
        meta: metaByAnchor[String(unverified.opportunityId)],
      })
    }
  }

  return cards.slice(0, 3)
}

/** Build 4 structured quick-launch groups for Seam #3 (`sidebar.session.action` split trigger). */
export function buildQuickLaunchGroups(
  snapshot: UnknownRecord | null | undefined,
  drafts: readonly { id: string; anchorId?: string; anchorLabel?: string; text: string }[] = [],
  t?: (key: string) => string,
): QuickLaunchGroup[] {
  const hasData = Boolean(snapshot && snapshot.ok !== false)
  const quotes = hasData ? asRecList(asRec(snapshot?.quotes).quotes) : []
  const topQuote = [...quotes].sort((a, b) => {
    const am = typeof a.trueMarginBps === 'number' ? a.trueMarginBps : Number(asRec(a.costs).grossMarginBps ?? 999999)
    const bm = typeof b.trueMarginBps === 'number' ? b.trueMarginBps : Number(asRec(b.costs).grossMarginBps ?? 999999)
    return am - bm
  })[0]

  const groups: QuickLaunchGroup[] = [
    {
      id: 'quote',
      title: tr(t, 'qlGroupQuote', '报价速算'),
      items: topQuote?.quoteId
        ? [{
          id: 'ql-top-quote',
          label: `${String(topQuote.customer || topQuote.project || topQuote.quoteId)} · ${tr(t, 'qlQuoteLabelSuffix', '压价核查')}`,
          detail: `${topQuote.quoteId}`,
          prompt: `${String(topQuote.customer || topQuote.project || topQuote.quoteId)}（${topQuote.quoteId}）客户压价核查：请按只读口径给出毛利底线与必谈条款。`,
          actionKind: 'quote',
          anchorId: String(topQuote.quoteId),
        }]
        : [{
          id: 'ql-quote-generic',
          label: tr(t, 'qlQuoteGenericLabel', '粘贴报价单即查'),
          detail: tr(t, 'qlQuoteGenericDetail', '先放入账本表或直接贴入数字'),
          prompt: '',
          actionKind: 'quote',
        }],
    },
    {
      id: 'weekly',
      title: tr(t, 'qlGroupWeekly', '经营速查'),
      items: [{
        id: 'ql-weekly-check',
        label: tr(t, 'qlWeeklyLabel', '全盘经营只读巡检'),
        detail: hasData && snapshot
          ? `${snapshot.quarter ?? ''} · ${tr(t, 'qlWeeklyDetailPrefix', '账本')} ${snapshot.asOf ?? ''}`
          : tr(t, 'qlWeeklyDetailEmpty', '接入资料后可自动对账'),
        prompt: '/deals-weekly 请按全盘只读巡检口径，先调用 deals_scan，再给资金、风险、报价摘要与待拍板事项。',
        actionKind: 'weekly',
      }],
    },
    {
      id: 'paste',
      title: tr(t, 'qlGroupPaste', '粘贴即查'),
      items: [{
        id: 'ql-paste-note',
        label: tr(t, 'qlPasteLabel', '粘贴微信 / 会议纪要'),
        detail: tr(t, 'qlPasteDetail', '打开空白议题并聚焦输入框'),
        prompt: '',
        actionKind: 'paste',
      }],
    },
  ]

  if (drafts.length > 0) {
    groups.push({
      id: 'drafts',
      title: tr(t, 'qlGroupDrafts', '待发便签'),
      items: drafts.slice(0, 4).map((d) => ({
        id: `ql-draft-${d.id}`,
        label: `${d.anchorLabel ? `${d.anchorLabel}: ` : ''}${d.text.slice(0, 20)}${d.text.length > 20 ? '…' : ''}`,
        actionKind: 'draft' as const,
        draftId: d.id,
        anchorId: d.anchorId || undefined,
        prompt: d.text,
        hasDot: true,
      })),
    })
  }
  return groups
}

/**
 * Pure integer solver guarantee: find the lowest quote amount (in integer cents)
 * whose `evaluateSingleQuote` result strictly meets `grossMarginBps >= targetBps`.
 */
function ensureStrictMarginPrice(
  baseInput: QuoteCalcInput,
  rules: QuoteRules,
  targetBps: number,
  seedCents: bigint | null,
  adjusters?: readonly QuoteCostAdjusterSpec[],
): bigint {
  const target = BigInt(targetBps)
  const safeBase = seedCents !== null && seedCents > 0n
    ? seedCents
    : BigInt(Math.max(100, baseInput.quoteAmountCents))
  let candidate = safeBase
  // Step upward by 10,000 cents (100 CNY) if rounding left margin 1 bps below target.
  const evalAt = (cents: bigint): bigint | null => {
    return computeQuoteCostsWithAdjustersBig({ ...baseInput, quoteAmountCents: Number(cents) }, adjusters).grossMarginBps
  }
  let m = evalAt(candidate)
  if (m !== null && m >= target) {
    return candidate
  }
  let step = 10_000n
  for (let i = 0; i < 40; i += 1) {
    const next = candidate + step
    if (next > BigInt(Number.MAX_SAFE_INTEGER)) break
    const nm = evalAt(next)
    if (nm !== null && nm >= target) {
      let lo = candidate
      let hi = next
      while (hi - lo > 1n) {
        const mid = lo + (hi - lo) / 2n
        const mm = evalAt(mid)
        if (mm !== null && mm >= target) hi = mid
        else lo = mid
      }
      return hi
    }
    candidate = next
    step *= 2n
  }
  return safeBase
}

/** Compute 4 negotiation scenario presets via real `quote-core.ts` BigInt arithmetic. */
export function computeSandboxPresets(quote: UnknownRecord | null | undefined, effectiveRules: object | null | undefined): SandboxScenarioPreset[] {
  const baseInput = normalizeQuoteCalcInput(quote, effectiveRules)
  if (!baseInput) return []
  const effRec = effectiveRules as UnknownRecord | null | undefined
  const rules = rulesFromQuote(quote, effRec)
  const rawOverlay = quote?.blueprintOverlay
  const overlay = Array.isArray(rawOverlay) || (rawOverlay && typeof rawOverlay === 'object')
    ? rawOverlay as readonly QuoteCostAdjusterSpec[] | { readonly costAdjusters?: readonly QuoteCostAdjusterSpec[] }
    : undefined
  const adjusters: readonly QuoteCostAdjusterSpec[] | undefined = Array.isArray(overlay)
    ? overlay as readonly QuoteCostAdjusterSpec[]
    : (overlay && 'costAdjusters' in overlay ? overlay.costAdjusters : undefined)
  const baseEval = evaluateSingleQuote(baseInput, rules, overlay)

  const floorUnsolvable = baseEval.floor.priceCents === null
  const floorCents = floorUnsolvable
    ? null
    : ensureStrictMarginPrice(baseInput, rules, rules.floorMarginBps, baseEval.floor.priceCents, adjusters)
  const floorEval = floorCents === null
    ? null
    : evaluateQuoteVerdictOnly({ ...baseInput, quoteAmountCents: Number(floorCents) }, rules, overlay)

  const targetUnsolvable = baseEval.target.priceCents === null
  const targetCents = targetUnsolvable
    ? null
    : ensureStrictMarginPrice(baseInput, rules, rules.targetMarginBps, baseEval.target.priceCents, adjusters)
  const targetEval = targetCents === null
    ? null
    : evaluateQuoteVerdictOnly({ ...baseInput, quoteAmountCents: Number(targetCents) }, rules, overlay)

  // Realistic stress: ~6% haircut + +30 funding days (capped cleanly at engine max)
  const stressCents = (BigInt(baseInput.quoteAmountCents) * 94n) / 100n
  const stressFunding = Math.min(SANDBOX_INPUT_BOUNDS.fundingDaysMax, Math.max(baseInput.fundingDays + 30, 150))
  const stressEval = evaluateQuoteVerdictOnly({
    ...baseInput,
    quoteAmountCents: Number(stressCents > 0n ? stressCents : 100n),
    fundingDays: stressFunding,
  }, rules, overlay)

  const pct = (bps: number) => `${formatBpsAsPercentInput(bps)}%`
  return [
    {
      id: 'base',
      label: '原报价',
      labelKey: 'sandboxScenarioBase',
      quoteAmountCents: BigInt(baseInput.quoteAmountCents),
      fundingDays: baseInput.fundingDays,
      warrantyYears: baseInput.warrantyYears,
      grossMarginBps: baseEval.costs.grossMarginBps,
      verdict: baseEval.verdict,
      verdictCode: verdictToCode(baseEval.verdict),
    },
    {
      id: 'floor',
      label: `守 ${pct(rules.floorMarginBps)} 底线价`,
      labelKey: 'sandboxScenarioFloor',
      pctLabel: pct(rules.floorMarginBps),
      quoteAmountCents: floorCents,
      fundingDays: baseInput.fundingDays,
      warrantyYears: baseInput.warrantyYears,
      grossMarginBps: floorEval?.costs.grossMarginBps ?? null,
      verdict: floorEval?.verdict ?? '不能接',
      verdictCode: verdictToCode(floorEval?.verdict),
      ...(floorUnsolvable ? { unsolvable: true } : {}),
    },
    {
      id: 'target',
      label: `冲 ${pct(rules.targetMarginBps)} 目标价`,
      labelKey: 'sandboxScenarioTarget',
      pctLabel: pct(rules.targetMarginBps),
      quoteAmountCents: targetCents,
      fundingDays: baseInput.fundingDays,
      warrantyYears: baseInput.warrantyYears,
      grossMarginBps: targetEval?.costs.grossMarginBps ?? null,
      verdict: targetEval?.verdict ?? '不能接',
      verdictCode: verdictToCode(targetEval?.verdict),
      ...(targetUnsolvable ? { unsolvable: true } : {}),
    },
    {
      id: 'stress',
      label: `压价${compactWanLabel(stressCents)}+${stressFunding}天`,
      labelKey: 'sandboxScenarioStress',
      amountLabel: compactWanLabel(stressCents),
      quoteAmountCents: stressCents > 0n ? stressCents : 100n,
      fundingDays: stressFunding,
      warrantyYears: baseInput.warrantyYears,
      grossMarginBps: stressEval.costs.grossMarginBps,
      verdict: stressEval.verdict,
      verdictCode: verdictToCode(stressEval.verdict),
    },
  ]
}

/** Build BigInt-exact cost + adjuster + profit/loss stacked bar segments conserving `revenueExVatCents`. */
export function computeCostBreakdownBars(evalResult: EvaluatedQuote | null | undefined): CostBreakdownSegment[] {
  if (!evalResult?.costs) return []
  const c = evalResult.costs
  const rev = c.revenueExVatCents
  const profit = c.grossProfitCents
  const direct = BigInt(evalResult.input.directCostCents)
  const labor = c.laborCostCents
  const warranty = c.warrantyCostCents
  const fundingAndTax = c.financingCostCents + c.taxSurchargeCents
  const adjusterCost = c.totalCostCents - (direct + labor + warranty + fundingAndTax)
  const baseDenom = profit >= 0n && rev > 0n ? rev : (c.totalCostCents > 0n ? c.totalCostCents : rev)
  const positiveTrackTotal = direct + labor + warranty + fundingAndTax
    + (adjusterCost > 0n ? adjusterCost : 0n)
    + (profit > 0n ? profit : 0n)
  // When a credit adjuster offsets costs, the positive stack includes the credit
  // (profit is larger by that amount). Scale positives + the negative credit bar
  // together so the signed legend totals 100% while the positive track never
  // overflows (BUG-386).
  const creditMagnitude = adjusterCost < 0n ? -adjusterCost : 0n
  const costDenom = creditMagnitude > 0n && positiveTrackTotal > baseDenom
    ? positiveTrackTotal + creditMagnitude
    : baseDenom
  const lossDenom = rev > 0n ? rev : costDenom
  if (costDenom <= 0n) return []
  const pctTenths = (part: bigint, denom: bigint) => {
    const absPart = part < 0n ? -part : part
    return Number((absPart * 1000n + denom / 2n) / denom)
  }
  const segments: CostBreakdownSegment[] = [
    { key: 'direct', labelKey: 'sandboxBarDirect', cents: direct, pctTenths: pctTenths(direct, costDenom), tone: 'direct' },
    { key: 'labor', labelKey: 'sandboxBarLabor', cents: labor, pctTenths: pctTenths(labor, costDenom), tone: 'labor' },
    { key: 'warranty', labelKey: 'sandboxBarWarranty', cents: warranty, pctTenths: pctTenths(warranty, costDenom), tone: 'warranty' },
    { key: 'fundingAndTax', labelKey: 'sandboxBarTaxFund', cents: fundingAndTax, pctTenths: pctTenths(fundingAndTax, costDenom), tone: 'tax' },
  ]
  if (adjusterCost !== 0n) {
    segments.push({
      key: 'adjuster',
      labelKey: adjusterCost > 0n ? 'sandboxBarAdjusterCost' : 'sandboxBarAdjusterCredit',
      cents: adjusterCost,
      pctTenths: pctTenths(adjusterCost, costDenom),
      tone: adjusterCost > 0n ? 'adjuster' : 'credit',
    })
  }
  segments.push({
    key: 'profit',
    labelKey: profit >= 0n ? 'sandboxBarProfit' : 'sandboxBarLoss',
    cents: profit,
    pctTenths: pctTenths(profit, profit >= 0n ? costDenom : lossDenom),
    tone: profit >= 0n ? 'profit' : 'loss',
  })
  return segments
}

/** Safe `dsh-resource://file/session/<sessionId>/<encodedPath>` builder matching DSH `sessionFileAddress` and blocking traversal. */
export function buildSessionFileAddress(
  sessionId: string | undefined,
  workspaceDir: string | undefined,
  relativeFile: string | undefined,
): string | null {
  const sid = String(sessionId ?? '').trim()
  const base = String(workspaceDir ?? '').trim().replace(/\\/g, '/').replace(/\/+$/, '')
  const rel = String(relativeFile ?? '').trim().replace(/\\/g, '/')
  if (!sid || !base || !rel) return null
  if (!/^[A-Za-z0-9._:-]+$/.test(sid) || sid.includes('..')) return null
  const encodedBadRe = /%2e|%2f|%5c|%00/i
  if (base.includes('\0') || rel.includes('\0')) return null
  if (encodedBadRe.test(base) || encodedBadRe.test(rel)) return null
  const baseSegments = base.split('/')
  if (baseSegments.some((p) => p === '.' || p === '..')) return null
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) return null
  const relParts = rel.split('/')
  for (const part of relParts) {
    if (part === '' || part === '.' || part === '..') return null
    try {
      const decoded = decodeURIComponent(part)
      if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\') || decoded.includes('\0')) {
        return null
      }
    } catch {
      return null
    }
  }
  const encodeSegment = (seg: string) => encodeURIComponent(seg).replace(/%3A/gi, ':')
  const fullPath = `${base}/${relParts.join('/')}`
  const encodedPath = fullPath.split('/').map(encodeSegment).join('/')
  return `dsh-resource://file/session/${encodeSegment(sid)}/${encodedPath}`
}

export function formatAmountLabel(cents: number | bigint | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  return formatCentsBig(typeof cents === 'bigint' ? cents : BigInt(cents), true)
}

export function formatWanLabel(cents: number | bigint | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  return formatWanFromCents(cents)
}

export interface QuoteProfitBridge {
  readonly revenueExVatCents: bigint
  readonly directCostCents: bigint
  readonly laborCostCents: bigint
  readonly otherCostsCents: bigint
  readonly grossProfitCents: bigint
  readonly grossMarginBps: bigint | null
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface QuoteNegotiationPath {
  readonly id: 'price' | 'effort' | 'terms'
  readonly quoteAmountCents: bigint
  readonly personDaysHundredths: number
  readonly advanceRatioBps: number
  readonly warrantyYears: number
  readonly fundingDays: number
  readonly grossProfitCents: bigint
  readonly marginBps: bigint | null
  readonly verdict: '能接' | '有条件接' | '不能接'
  readonly verdictCode: VerdictCode
  readonly reachesFloor: boolean
}

export interface QuoteDecisionBrief {
  readonly bridge: QuoteProfitBridge
  readonly paths: readonly QuoteNegotiationPath[]
}

/**
 * Pure BigInt Profit Waterfall Bridge + 3 Reach-Floor Negotiation Paths
 * for `决策研判` (`DealsSessionDeskView`). Strictly invokes real `quote-core.ts`
 * arithmetic with zero floating-point money.
 */
export function buildQuoteDecisionBrief(
  quote: unknown,
  effectiveRules?: unknown,
): QuoteDecisionBrief | null {
  const qObj = quote && typeof quote === 'object' ? quote as UnknownRecord & { readonly blueprintOverlay?: Parameters<typeof evaluateQuoteSandbox>[4] } : null
  const effObj = effectiveRules && typeof effectiveRules === 'object' ? effectiveRules as UnknownRecord : null
  const baseInput = normalizeQuoteCalcInput(qObj, effObj)
  if (!baseInput) return null
  const rules = rulesFromQuote(qObj, effObj)
  const overlay = qObj?.blueprintOverlay
  const baseEval = evaluateQuoteSandbox(baseInput, {}, rules, null, overlay)
  const costs = baseEval.sim.costs
  const revenueExVatCents = costs.revenueExVatCents
  const directCostCents = BigInt(baseInput.directCostCents)
  const laborCostCents = costs.laborCostCents
  const grossProfitCents = costs.grossProfitCents
  // Accounting identity by construction: revExVat - direct - labor - other === grossProfit
  const otherCostsCents = revenueExVatCents - directCostCents - laborCostCents - grossProfitCents

  // Path A: Raise price to target margin (or floor margin / +12% fallback), never slashing an already-profitable quote
  const baseAmtBig = BigInt(baseInput.quoteAmountCents)
  const adjusters: readonly QuoteCostAdjusterSpec[] | undefined = Array.isArray(overlay)
    ? (overlay as readonly QuoteCostAdjusterSpec[])
    : (overlay && 'costAdjusters' in overlay ? overlay.costAdjusters : undefined)
  const strictTarget = baseEval.sim.target.priceCents !== null
    ? ensureStrictMarginPrice(baseInput, rules, rules.targetMarginBps, baseEval.sim.target.priceCents, adjusters)
    : null
  const strictFloor = baseEval.sim.floor.priceCents !== null
    ? ensureStrictMarginPrice(baseInput, rules, rules.floorMarginBps, baseEval.sim.floor.priceCents, adjusters)
    : null
  const solvedPrice = strictTarget ?? strictFloor ?? ((baseAmtBig * 112n) / 100n)
  const targetPriceBig = solvedPrice > baseAmtBig ? solvedPrice : baseAmtBig
  const safeTargetPrice = targetPriceBig <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(targetPriceBig)
    : baseInput.quoteAmountCents
  const evalA = evaluateQuoteSandbox(baseInput, { quoteAmountCents: safeTargetPrice }, rules, null, overlay)

  // Path B: Cut delivery scope / effort by 15% (never inflating small/zero personDaysHundredths)
  const cutPd = baseInput.personDaysHundredths <= 0
    ? 0
    : Math.min(baseInput.personDaysHundredths, Math.max(1, Number((BigInt(baseInput.personDaysHundredths) * 85n) / 100n)))
  const evalB = evaluateQuoteSandbox(baseInput, { personDaysHundredths: cutPd }, rules, null, overlay)

  // Path C: Terms-only improvement (advance >= 35%, warranty <= 2y, funding <= 90d; keep price & effort)
  const betterAdv = Math.max(baseInput.advanceRatioBps, Math.max(3500, rules.minAdvanceRatioBps))
  const betterWar = Math.min(baseInput.warrantyYears, rules.maxStandardWarrantyYears)
  const betterFund = Math.min(baseInput.fundingDays, Math.min(90, rules.fundingDaysAlert))
  const floorBps = BigInt(rules.floorMarginBps)
  const trialTerms = (advanceRatioBps: number, warrantyYears: number, fundingDays: number) =>
    evaluateQuoteSandbox(baseInput, { advanceRatioBps, warrantyYears, fundingDays }, rules, null, overlay)
  let evalC = trialTerms(betterAdv, betterWar, betterFund)
  // A path that claims 达线 must actually reach the floor. The historical constants
  // land OPP-1101 at 11.27% (<12%). Search the remaining legal term levers and pick
  // the least-concession combination that crosses the floor instead of printing a
  // "three reach-floor paths" title over a below-floor card.
  if (evalC.sim.costs.grossMarginBps === null || evalC.sim.costs.grossMarginBps < floorBps) {
    const funds = new Set<number>([0])
    for (let fund = betterFund; fund >= 0; fund -= 30) funds.add(fund)
    const candidates: { readonly score: number; readonly adv: number; readonly war: number; readonly fund: number }[] = []
    for (let adv = betterAdv; adv <= 10_000; adv += 500) {
      for (let war = betterWar; war >= Math.max(0, betterWar - 8); war -= 1) {
        for (const fund of funds) {
          const score = Math.ceil((adv - betterAdv) / 500) + (betterWar - war) * 2 + Math.ceil((betterFund - fund) / 30)
          candidates.push({ score, adv, war, fund })
        }
      }
    }
    candidates.sort((a, b) => a.score - b.score || a.adv - b.adv || b.war - a.war || b.fund - a.fund)
    // Evaluate in least-concession order and stop at the first floor-reaching trial
    // (the exhaustive 168-trial loop took ~470ms per desk render).
    for (const candidate of candidates) {
      const ev = trialTerms(candidate.adv, candidate.war, candidate.fund)
      const margin = ev.sim.costs.grossMarginBps
      if (margin !== null && margin >= floorBps) {
        evalC = ev
        break
      }
    }
  }

  const toPath = (id: 'price' | 'effort' | 'terms', ev: ReturnType<typeof evaluateQuoteSandbox>): QuoteNegotiationPath => {
    const m = ev.sim.costs.grossMarginBps
    return {
      id,
      quoteAmountCents: BigInt(ev.sim.input.quoteAmountCents),
      personDaysHundredths: ev.sim.input.personDaysHundredths,
      advanceRatioBps: ev.sim.input.advanceRatioBps,
      warrantyYears: ev.sim.input.warrantyYears,
      fundingDays: ev.sim.input.fundingDays,
      grossProfitCents: ev.sim.costs.grossProfitCents,
      marginBps: m,
      verdict: ev.sim.verdict,
      verdictCode: ev.sim.verdictCode,
      reachesFloor: m !== null && m >= BigInt(rules.floorMarginBps),
    }
  }

  return {
    bridge: {
      revenueExVatCents,
      directCostCents,
      laborCostCents,
      otherCostsCents,
      grossProfitCents,
      grossMarginBps: costs.grossMarginBps,
      floorMarginBps: rules.floorMarginBps,
      targetMarginBps: rules.targetMarginBps,
    },
    paths: [toPath('price', evalA), toPath('effort', evalB), toPath('terms', evalC)],
  }
}
