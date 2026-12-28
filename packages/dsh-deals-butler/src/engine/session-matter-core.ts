/**
 * Zero-dependency shared session matter helpers for Host projection, Tools,
 * and Client Intent Launcher / Paste-to-Anchor / Drift detection.
 *
 * Uses pure integer/BigInt arithmetic via `./quote-core.ts` — zero Node APIs,
 * zero external npm packages, zero hardcoded demo entity IDs.
 */
import { parseIsoDate } from './dates.ts'
import { verdictToCode, type VerdictCode } from './i18n-codes.ts'
import { redactErrorText } from './schema-boundary.ts'
import {
  evaluateHistoryDeviationBps,
  evaluateSingleQuote,
  formatBpsBig,
  formatCentsBig,
  formatWanFromCents,
  parsePercentInputToBps,
  parseStrictInt,
  parseWanInputToCents,
  SANDBOX_INPUT_BOUNDS,
  type QuoteCalcInput,
  type QuoteOverlaySpec,
  type QuoteRules,
} from './quote-core.ts'

export type MatterKind = 'overview' | 'deal' | 'quote' | 'rhythm' | 'general'
export type AnchorType = 'opportunity' | 'quote' | 'contract' | 'week' | 'none'

export interface AnchorOption {
  id: string
  type: AnchorType
  kind: MatterKind
  label: string
  shortLabel: string
  meta: string
  keywords: string[]
  tone: 'danger' | 'warn' | 'neutral' | 'success'
}

export interface PreflightQuotePreview {
  quoteId: string
  baseMarginBps: number | null
  baseMargin: string
  baseVerdict: '能接' | '有条件接' | '不能接'
  baseVerdictCode: VerdictCode
  simAmountLabel: string
  simWarrantyYears: number
  simFundingDays: number
  simMarginBps: number | null
  simMargin: string
  simVerdict: '能接' | '有条件接' | '不能接'
  simVerdictCode: VerdictCode
  stressMarginBps: number | null
  stressMargin: string
  stressVerdict: '能接' | '有条件接' | '不能接'
  stressVerdictCode: VerdictCode
  stressLow: boolean
}

export interface DealsMatterState {
  matterKind: MatterKind
  anchorType: AnchorType
  anchorId: string
  anchorLabel: string
  lastAsOf: string
  lastLedgerSignature: string
  lastVerdict: string
  lastHeadline: string
  evidenceRouteCompatible: boolean
  pendingAsk: boolean
  pendingAskCallId: string
  hasTurns: boolean
}

export type DealsMatterView = DealsMatterState

export const INITIAL_DEALS_MATTER: DealsMatterState = Object.freeze({
  matterKind: 'general',
  anchorType: 'none',
  anchorId: '',
  anchorLabel: '',
  lastAsOf: '',
  lastLedgerSignature: '',
  lastVerdict: '',
  lastHeadline: '',
  evidenceRouteCompatible: true,
  pendingAsk: false,
  pendingAskCallId: '',
  hasTurns: false,
})

const MATTER_KINDS = new Set<MatterKind>(['overview', 'deal', 'quote', 'rhythm', 'general'])
const ANCHOR_TYPES = new Set<AnchorType>(['opportunity', 'quote', 'contract', 'week', 'none'])
/** Closed set of schemaVersion 2 presentation kinds that dealsMatter folds. */
const V2_MATTER_META_KINDS = new Set(['deal-canvas', 'workflow-audit'])
const MAX_TEXT_FIELD = 160

function clipStr(value: unknown, maxLen = MAX_TEXT_FIELD): string {
  const raw = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return raw.length <= maxLen ? raw : `${raw.slice(0, maxLen - 1)}…`
}

function validateDealsMatterObject(value: unknown): DealsMatterState {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('dealsMatter: expected plain object')
  }
  const obj = value as Record<string, unknown>
  if (typeof obj.matterKind !== 'string' || !MATTER_KINDS.has(obj.matterKind as MatterKind)) {
    throw new Error('dealsMatter: invalid matterKind')
  }
  if (typeof obj.anchorType !== 'string' || !ANCHOR_TYPES.has(obj.anchorType as AnchorType)) {
    throw new Error('dealsMatter: invalid anchorType')
  }
  for (const key of ['anchorId', 'anchorLabel', 'lastAsOf', 'lastLedgerSignature', 'lastVerdict', 'lastHeadline', 'pendingAskCallId']) {
    if (typeof obj[key] !== 'string') throw new Error(`dealsMatter: ${redactErrorText(key)} must be string`)
  }
  if (typeof obj.evidenceRouteCompatible !== 'boolean') {
    throw new Error('dealsMatter: evidenceRouteCompatible must be boolean')
  }
  if (typeof obj.pendingAsk !== 'boolean') {
    throw new Error('dealsMatter: pendingAsk must be boolean')
  }
  if (typeof obj.hasTurns !== 'boolean') {
    throw new Error('dealsMatter: hasTurns must be boolean')
  }
  return {
    matterKind: obj.matterKind as MatterKind,
    anchorType: obj.anchorType as AnchorType,
    anchorId: clipStr(obj.anchorId, 64),
    anchorLabel: clipStr(obj.anchorLabel, 120),
    lastAsOf: clipStr(obj.lastAsOf, 16),
    lastLedgerSignature: clipStr(obj.lastLedgerSignature, 64),
    lastVerdict: clipStr(obj.lastVerdict, 32),
    lastHeadline: clipStr(obj.lastHeadline, MAX_TEXT_FIELD),
    evidenceRouteCompatible: obj.evidenceRouteCompatible,
    pendingAsk: obj.pendingAsk,
    pendingAskCallId: clipStr(obj.pendingAskCallId, 64),
    hasTurns: obj.hasTurns,
  }
}

/** Zero-dependency Zod-compatible `{ parse }` schemas accepted by DSH `sessionProjections`. */
export const dealsMatterStateSchema = { parse: validateDealsMatterObject }
export const dealsMatterViewSchema = { parse: validateDealsMatterObject }

interface MatterEventDataLike {
  readonly source?: { readonly kind?: unknown; readonly callId?: unknown; readonly name?: unknown }
  readonly content?: unknown
  readonly name?: unknown
  readonly callId?: unknown
  readonly reason?: { readonly kind?: unknown }
  readonly message?: { readonly toolCallId?: unknown; readonly source?: { readonly callId?: unknown; readonly name?: unknown } }
  readonly meta?: Record<string, unknown>
}

interface MatterEventLike {
  readonly type?: unknown
  readonly data?: MatterEventDataLike
}

function extractUserText(eventData: MatterEventDataLike | undefined): string {
  const content = Array.isArray(eventData?.content) ? eventData.content : []
  let out = ''
  for (const part of content) {
    if (part && typeof part === 'object' && (part as { readonly type?: unknown }).type === 'text') {
      const text = (part as { readonly text?: unknown }).text
      if (typeof text === 'string') {
        out += (out ? ' ' : '') + text
        if (out.length >= 240) break
      }
    }
  }
  return out.trim()
}

/** Keep a verdict only when the incoming meta still owns the same matter identity. */
function resolveFoldedLastVerdict(
  meta: Record<string, unknown>,
  state: DealsMatterState,
  nextMatterKind: MatterKind,
  nextAnchorType: AnchorType,
  nextAnchorId: string,
): string {
  if (typeof meta.verdict === 'string') return clipStr(meta.verdict, 32)
  const identityChanged =
    nextMatterKind !== state.matterKind
    || nextAnchorType !== state.anchorType
    || nextAnchorId !== state.anchorId
  return identityChanged ? '' : state.lastVerdict
}

/** Fold a workflow-audit tool/result (schemaVersion 1 or 2) into the shared matter projection. */
function foldWorkflowAuditMatter(
  state: DealsMatterState,
  meta: Record<string, unknown>,
  clearsAsk: boolean,
): DealsMatterState {
  const lastAsOf = typeof meta.asOf === 'string' ? clipStr(meta.asOf, 16) : state.lastAsOf
  const lastLedgerSignature = typeof meta.ledgerSignature === 'string'
    ? clipStr(meta.ledgerSignature, 64)
    : state.lastLedgerSignature
  const dealId = typeof meta.dealId === 'string' ? clipStr(meta.dealId, 64) : ''
  const dealTitle = typeof meta.dealTitle === 'string' && meta.dealTitle !== ''
    ? clipStr(meta.dealTitle, 120)
    : ''
  // A dealId is an opportunity identity. Never keep a previous quote/contract/week
  // type with a new opportunity id, and never invent an opportunity from the
  // workflow title when the audit carries no dealId.
  const anchorType: AnchorType = dealId !== '' ? 'opportunity' : state.anchorType
  const anchorId = dealId !== '' ? dealId : state.anchorId
  const anchorLabel = dealId !== ''
    ? (dealTitle !== ''
      ? dealTitle
      : (state.anchorType === 'opportunity' && state.anchorId === dealId ? state.anchorLabel : ''))
    : state.anchorLabel
  const nextMatterKind: MatterKind = 'deal'
  const lastVerdict = resolveFoldedLastVerdict(meta, state, nextMatterKind, anchorType, anchorId)
  const lastHeadline = typeof meta.headline === 'string' && meta.headline !== ''
    ? clipStr(meta.headline, MAX_TEXT_FIELD)
    : clipStr(`${meta.title ?? ''} · ${lastVerdict}`, MAX_TEXT_FIELD)
  const evidenceRouteCompatible = typeof meta.evidenceRouteCompatible === 'boolean'
    ? meta.evidenceRouteCompatible
    : state.evidenceRouteCompatible
  const same =
    !clearsAsk
    && state.matterKind === nextMatterKind
    && anchorType === state.anchorType
    && anchorId === state.anchorId
    && anchorLabel === state.anchorLabel
    && lastAsOf === state.lastAsOf
    && lastLedgerSignature === state.lastLedgerSignature
    && lastHeadline === state.lastHeadline
    && lastVerdict === state.lastVerdict
    && evidenceRouteCompatible === state.evidenceRouteCompatible
  if (same) return state
  return {
    ...state,
    matterKind: nextMatterKind,
    anchorType,
    anchorId,
    anchorLabel,
    lastAsOf,
    lastLedgerSignature,
    lastHeadline,
    lastVerdict,
    evidenceRouteCompatible,
    pendingAsk: clearsAsk ? false : state.pendingAsk,
    pendingAskCallId: clearsAsk ? '' : state.pendingAskCallId,
    hasTurns: true,
  }
}

/** Pure synchronous event fold for `ctx.sessionProjections` (returns same ref when unchanged). */
export function foldDealsMatterEvent(state: DealsMatterState, rawEvent: unknown): DealsMatterState {
  if (!rawEvent || typeof rawEvent !== 'object') return state
  const event = rawEvent as MatterEventLike
  if (event.type === 'user/message') {
    if (event.data?.source?.kind !== 'user') return state
    const text = extractUserText(event.data)
    let nextKind = state.matterKind
    let nextAnchorType = state.anchorType
    if (!state.hasTurns && text.startsWith('/deals-weekly')) {
      nextKind = 'rhythm'
      nextAnchorType = state.anchorType === 'none' ? 'week' : state.anchorType
    }
    if (state.hasTurns && nextKind === state.matterKind && nextAnchorType === state.anchorType && !state.pendingAsk && state.pendingAskCallId === '') {
      return state
    }
    return {
      ...state,
      matterKind: nextKind,
      anchorType: nextAnchorType,
      pendingAsk: false,
      pendingAskCallId: '',
      hasTurns: true,
    }
  }
  if (event.type === 'tool/call') {
    const name = event.data?.name
    if (name === 'ask_user_question') {
      const nextCallId = clipStr(event.data?.callId ?? '', 64)
      if (state.pendingAsk && state.pendingAskCallId === nextCallId) return state
      return { ...state, pendingAsk: true, pendingAskCallId: nextCallId }
    }
    return state
  }
  if (event.type === 'turn/end') {
    const reasonKind = event.data?.reason?.kind
    if (state.pendingAsk && (reasonKind === 'aborted' || reasonKind === 'error' || reasonKind === 'interrupted')) {
      return { ...state, pendingAsk: false, pendingAskCallId: '' }
    }
    return state
  }
  if (event.type === 'tool/result') {
    const resultCallId = clipStr(event.data?.message?.toolCallId ?? event.data?.message?.source?.callId ?? '', 64)
    const clearsAsk = state.pendingAsk && (
      (state.pendingAskCallId !== '' && resultCallId === state.pendingAskCallId)
      || event.data?.message?.source?.name === 'ask_user_question'
    )
    const meta = event.data?.meta
    if (
      meta && typeof meta === 'object'
      && meta.schemaVersion === 2
      && typeof meta.kind === 'string'
      && V2_MATTER_META_KINDS.has(meta.kind)
      && meta.kind === 'deal-canvas'
    ) {
      const anchorType = typeof meta.anchorType === 'string' && ANCHOR_TYPES.has(meta.anchorType as AnchorType)
        ? (meta.anchorType as AnchorType)
        : state.anchorType
      // v1 semantics: anchorType 'none' clears anchorId/label (never keep a stale anchor).
      const anchorId = anchorType === 'none'
        ? ''
        : (typeof meta.anchorId === 'string' ? clipStr(meta.anchorId, 64) : state.anchorId)
      const anchorLabel = anchorType === 'none'
        ? ''
        : (typeof meta.anchorLabel === 'string' && meta.anchorLabel !== ''
          ? clipStr(meta.anchorLabel, 120)
          : clipStr(meta.title ?? state.anchorLabel, 120))
      // A schemaVersion 2 deal-canvas is a deal matter for every anchor except
      // an explicit quote anchor (anchorType 'none' is deals_analyze_deal's default).
      const nextMatterKind: MatterKind = anchorType === 'quote' ? 'quote' : 'deal'
      const lastAsOf = typeof meta.asOf === 'string' ? clipStr(meta.asOf, 16) : state.lastAsOf
      const lastLedgerSignature = typeof meta.ledgerSignature === 'string'
        ? clipStr(meta.ledgerSignature, 64)
        : state.lastLedgerSignature
      const lastVerdict = resolveFoldedLastVerdict(meta, state, nextMatterKind, anchorType, anchorId)
      const lastHeadline = clipStr(`${meta.title ?? ''} · ${lastVerdict}`, MAX_TEXT_FIELD)
      const evidenceRouteCompatible = typeof meta.evidenceRouteCompatible === 'boolean'
        ? meta.evidenceRouteCompatible
        : state.evidenceRouteCompatible
      const same =
        !clearsAsk
        && state.matterKind === nextMatterKind
        && anchorType === state.anchorType
        && anchorId === state.anchorId
        && anchorLabel === state.anchorLabel
        && lastAsOf === state.lastAsOf
        && lastLedgerSignature === state.lastLedgerSignature
        && lastHeadline === state.lastHeadline
        && lastVerdict === state.lastVerdict
        && evidenceRouteCompatible === state.evidenceRouteCompatible
      if (same) return state
      return {
        ...state,
        matterKind: nextMatterKind,
        anchorType,
        anchorId,
        anchorLabel,
        lastAsOf,
        lastLedgerSignature,
        lastHeadline,
        lastVerdict,
        evidenceRouteCompatible,
        pendingAsk: clearsAsk ? false : state.pendingAsk,
        pendingAskCallId: clearsAsk ? '' : state.pendingAskCallId,
        hasTurns: true,
      }
    }
    if (
      meta && typeof meta === 'object'
      && meta.kind === 'workflow-audit'
      && (
        meta.schemaVersion === 1
        || (meta.schemaVersion === 2 && V2_MATTER_META_KINDS.has(meta.kind))
      )
    ) {
      return foldWorkflowAuditMatter(state, meta, clearsAsk)
    }
    if (meta && typeof meta === 'object' && meta.schemaVersion === 1) {
      const normalizedKind = meta.kind === 'health' ? 'deal' : meta.kind
      const kind = typeof normalizedKind === 'string' && MATTER_KINDS.has(normalizedKind as MatterKind)
        ? (normalizedKind as MatterKind)
        : state.matterKind
      const anchorType = typeof meta.anchorType === 'string' && ANCHOR_TYPES.has(meta.anchorType as AnchorType)
        ? (meta.anchorType as AnchorType)
        : state.anchorType
      const anchorId = typeof meta.anchorId === 'string' ? clipStr(meta.anchorId, 64) : state.anchorId
      const anchorLabel = typeof meta.anchorLabel === 'string' ? clipStr(meta.anchorLabel, 120) : state.anchorLabel
      const lastAsOf = typeof meta.asOf === 'string' ? clipStr(meta.asOf, 16) : state.lastAsOf
      const lastLedgerSignature = typeof meta.ledgerSignature === 'string'
        ? clipStr(meta.ledgerSignature, 64)
        : state.lastLedgerSignature
      const lastHeadline = typeof meta.headline === 'string' ? clipStr(meta.headline, MAX_TEXT_FIELD) : state.lastHeadline
      const evidenceRouteCompatible = typeof meta.evidenceRouteCompatible === 'boolean'
        ? meta.evidenceRouteCompatible
        : state.evidenceRouteCompatible
      const lastVerdict = resolveFoldedLastVerdict(meta, state, kind, anchorType, anchorId)
      const same =
        !clearsAsk
        && kind === state.matterKind
        && anchorType === state.anchorType
        && anchorId === state.anchorId
        && anchorLabel === state.anchorLabel
        && lastAsOf === state.lastAsOf
        && lastLedgerSignature === state.lastLedgerSignature
        && lastHeadline === state.lastHeadline
        && lastVerdict === state.lastVerdict
        && evidenceRouteCompatible === state.evidenceRouteCompatible
      if (same) return state
      return {
        ...state,
        matterKind: kind,
        anchorType,
        anchorId,
        anchorLabel,
        lastAsOf,
        lastLedgerSignature,
        lastHeadline,
        lastVerdict,
        evidenceRouteCompatible,
        pendingAsk: clearsAsk ? false : state.pendingAsk,
        pendingAskCallId: clearsAsk ? '' : state.pendingAskCallId,
        hasTurns: true,
      }
    }
    if (clearsAsk) {
      return { ...state, pendingAsk: false, pendingAskCallId: '' }
    }
    return state
  }
  return state
}

/** Pure BigInt parser converting Chinese 万元 decimal text (up to 6 fraction digits) to positive integer cents. */
export function parseWanToCents(rawWan: string): number | null {
  const s = String(rawWan ?? '').trim()
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(s)
  if (!m) return null
  const whole = BigInt(m[1])
  const frac = BigInt((m[2] ?? '').padEnd(6, '0').slice(0, 6))
  const cents = whole * 1_000_000n + frac
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null
  return Number(cents)
}

function addKeyword(set: Set<string>, raw: unknown) {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (s.length >= 2) set.add(s)
}

interface MatterSnapshotQuoteItem {
  readonly quoteId?: string
  readonly customer?: string
  readonly project?: string
  readonly verdict?: string
  readonly trueMarginBps?: number | null
  readonly inputs?: QuoteCalcInput
  readonly blueprintOverlay?: QuoteOverlaySpec
  readonly historyDeviation?: {
    readonly thresholdBps?: number
    readonly baseline?: { readonly personDaysHundredths?: number }
    readonly items?: readonly { readonly key?: string; readonly baseline?: number }[]
  }
}

interface MatterSnapshotOppItem {
  readonly opportunityId?: string
  readonly name?: string
  readonly amountCents?: number | null
  readonly stage?: string
  readonly health?: { readonly label?: string }
}

interface MatterSnapshotCollectionItem {
  readonly contractId?: string
  readonly customer?: string
  readonly overdue?: boolean
  readonly outstandingCents?: number | null
  readonly overdueDays?: number | null
}

interface MatterSnapshotLike {
  readonly ok?: boolean
  readonly effectiveRules?: { readonly quote?: QuoteRules & { readonly historyDeviationThresholdBps?: number } }
  readonly quotes?: { readonly quotes?: readonly MatterSnapshotQuoteItem[] }
  readonly health?: { readonly opportunities?: readonly MatterSnapshotOppItem[] }
  readonly overview?: { readonly collections?: { readonly items?: readonly MatterSnapshotCollectionItem[] } }
}

function asMatterSnapshot(value: unknown): MatterSnapshotLike | null {
  if (!value || typeof value !== 'object') return null
  const snap = value as MatterSnapshotLike
  if (snap.ok === false) return null
  return snap
}

/** Dynamically build selectable/matchable anchors solely from the live snapshot. */
export function buildAnchorOptions(rawSnapshot: unknown): AnchorOption[] {
  const snapshot = asMatterSnapshot(rawSnapshot)
  if (!snapshot) return []
  const options: AnchorOption[] = []
  const seen = new Set<string>()

  for (const q of snapshot.quotes?.quotes ?? []) {
    if (!q?.quoteId || seen.has(q.quoteId)) continue
    seen.add(q.quoteId)
    const kws = new Set<string>()
    addKeyword(kws, q.quoteId)
    addKeyword(kws, q.customer)
    addKeyword(kws, q.project)
    if (typeof q.project === 'string' && q.project.length >= 4) addKeyword(kws, q.project.slice(0, 4))
    const quoteAmountText = typeof q.inputs?.quoteAmountCents === 'number' && Number.isSafeInteger(q.inputs.quoteAmountCents)
      ? formatWanFromCents(q.inputs.quoteAmountCents)
      : '—'
    const marginText = typeof q.trueMarginBps === 'number' ? formatBpsBig(BigInt(q.trueMarginBps)) : '—'
    options.push({
      id: String(q.quoteId),
      type: 'quote',
      kind: 'quote',
      label: `${q.project ?? q.customer ?? q.quoteId}（${q.quoteId}）`,
      shortLabel: String(q.customer || q.project || q.quoteId),
      meta: `${quoteAmountText} · ${marginText} · ${q.verdict ?? '—'}`,
      keywords: [...kws],
      tone: q.verdict === '不能接' ? 'danger' : q.verdict === '有条件接' ? 'warn' : 'success',
    })
  }

  for (const opp of snapshot.health?.opportunities ?? []) {
    if (!opp?.opportunityId || seen.has(opp.opportunityId)) continue
    seen.add(opp.opportunityId)
    const kws = new Set<string>()
    addKeyword(kws, opp.opportunityId)
    addKeyword(kws, opp.name)
    if (typeof opp.name === 'string' && opp.name.length >= 4) addKeyword(kws, opp.name.slice(0, 4))
    if (typeof opp.name === 'string' && opp.name.length >= 3) addKeyword(kws, opp.name.slice(0, 3))
    const oppAmountText = typeof opp.amountCents === 'number' && Number.isSafeInteger(opp.amountCents)
      ? formatWanFromCents(opp.amountCents)
      : '—'
    const healthLabel = opp.health?.label ?? '待核实'
    options.push({
      id: String(opp.opportunityId),
      type: 'opportunity',
      kind: 'deal',
      label: `${opp.name ?? opp.opportunityId}（${opp.opportunityId}）`,
      shortLabel: String(opp.name ?? opp.opportunityId).slice(0, 6),
      meta: `${oppAmountText} · ${opp.stage ?? '—'} · ${healthLabel}`,
      keywords: [...kws],
      tone: healthLabel === '危险' ? 'danger' : healthLabel === '观察' ? 'warn' : healthLabel === '健康' ? 'success' : 'neutral',
    })
  }

  for (const item of snapshot.overview?.collections?.items ?? []) {
    if (!item?.overdue) continue
    const id = String(item.contractId || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    const kws = new Set<string>()
    addKeyword(kws, id)
    addKeyword(kws, item.customer)
    const outstandingText = typeof item.outstandingCents === 'number' && Number.isSafeInteger(item.outstandingCents)
      ? formatCentsBig(item.outstandingCents)
      : '—'
    const overdueDaysText = typeof item.overdueDays === 'number' && Number.isSafeInteger(item.overdueDays)
      ? `${item.overdueDays}d`
      : '—'
    options.push({
      id,
      type: 'contract',
      kind: 'overview',
      label: `${item.customer ?? id}（${id}）`,
      shortLabel: String(item.customer || id),
      meta: `${outstandingText} · ${overdueDaysText}`,
      keywords: [...kws],
      tone: 'warn',
    })
  }

  return options
}

/** Match pasted text against live snapshot anchors (quote beats same-name opportunity). */
export function detectPasteAnchors(text: string, snapshot: unknown): AnchorOption[] {
  const raw = String(text ?? '').trim()
  if (raw.length < 2) return []
  const lower = raw.toLowerCase()
  const matched: AnchorOption[] = []
  for (const opt of buildAnchorOptions(snapshot)) {
    if (opt.keywords.some((kw) => kw && lower.includes(kw.toLowerCase()))) {
      matched.push(opt)
    }
  }
  return matched
    .sort((a, b) => (a.type === 'quote' ? -1 : b.type === 'quote' ? 1 : 0))
    .slice(0, 2)
}

/** Single overlay-aware evaluator so pasted-quote preflight never falls back to a naked default calculation. */
function evaluateSnapshotQuote(
  quote: { readonly blueprintOverlay?: QuoteOverlaySpec },
  input: QuoteCalcInput,
  rules: QuoteRules,
) {
  return evaluateSingleQuote(input, rules, quote.blueprintOverlay)
}

/** Real `quote-core.ts` BigInt pre-flight preview when pasted text cites quote parameters. */
export interface PastedQuoteTerms {
  readonly quoteWan?: string
  readonly quoteAmountCents?: number
  readonly warrantyYears?: number
  readonly fundingDays?: number
  readonly advancePct?: string
  readonly advanceRatioBps?: number
}

/**
 * Parse pasted quote terms with the same sandbox parsers and bounds.
 * Returns null when no term is present, or when any present term is out of bounds.
 */
export function parsePastedQuoteTerms(text: string): PastedQuoteTerms | null {
  const wanMatch = text.match(/(?:^|[^\d.,-])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?)\s*万/)
  const warrantyMatch = text.match(/质保\s*(\d+)\s*年/)
  const fundingMatch = text.match(/(?:垫资|账期)\s*(\d+)\s*天/)
  const advanceMatch = text.match(/(?:首付|预付)\s*(\d+(?:\.\d{1,2})?)\s*%/)
  if (!wanMatch && !warrantyMatch && !fundingMatch && !advanceMatch) return null

  const terms: {
    quoteWan?: string
    quoteAmountCents?: number
    warrantyYears?: number
    fundingDays?: number
    advancePct?: string
    advanceRatioBps?: number
  } = {}

  if (wanMatch) {
    const quoteWan = wanMatch[1].replace(/,/g, '')
    const parsed = parseWanInputToCents(quoteWan)
    if (!parsed.ok) return null
    terms.quoteWan = quoteWan
    terms.quoteAmountCents = parsed.value
  }
  if (warrantyMatch) {
    const parsed = parseStrictInt(
      warrantyMatch[1],
      SANDBOX_INPUT_BOUNDS.warrantyYearsMin,
      SANDBOX_INPUT_BOUNDS.warrantyYearsMax,
      '质保年数',
    )
    if (!parsed.ok) return null
    terms.warrantyYears = parsed.value
  }
  if (fundingMatch) {
    const parsed = parseStrictInt(
      fundingMatch[1],
      SANDBOX_INPUT_BOUNDS.fundingDaysMin,
      SANDBOX_INPUT_BOUNDS.fundingDaysMax,
      '垫资天数',
    )
    if (!parsed.ok) return null
    terms.fundingDays = parsed.value
  }
  if (advanceMatch) {
    const parsed = parsePercentInputToBps(advanceMatch[1])
    if (!parsed.ok) return null
    terms.advancePct = advanceMatch[1]
    terms.advanceRatioBps = parsed.value
  }
  return terms
}

export function previewPastedQuote(
  text: string,
  rawSnapshot: unknown,
  quoteId?: string,
): PreflightQuotePreview | null {
  const snapshot = asMatterSnapshot(rawSnapshot)
  if (!snapshot) return null
  const quotes: readonly MatterSnapshotQuoteItem[] = Array.isArray(snapshot.quotes?.quotes) ? snapshot.quotes.quotes : []
  if (quotes.length === 0) return null
  const q = quoteId ? quotes.find((item) => item.quoteId === quoteId) : quotes[0]
  if (!q?.inputs || !snapshot.effectiveRules?.quote) return null

  const terms = parsePastedQuoteTerms(text)
  if (!terms) return null

  const rules: QuoteRules = snapshot.effectiveRules.quote
  const baseInput: QuoteCalcInput = q.inputs
  const parsedCents = terms.quoteAmountCents ?? baseInput.quoteAmountCents
  const warrantyYears = terms.warrantyYears ?? baseInput.warrantyYears
  const fundingDays = terms.fundingDays ?? baseInput.fundingDays
  const advanceRatioBps = terms.advanceRatioBps ?? baseInput.advanceRatioBps

  const baseEval = evaluateSnapshotQuote(q, baseInput, rules)
  const simInput: QuoteCalcInput = {
    ...baseInput,
    quoteAmountCents: parsedCents,
    warrantyYears,
    fundingDays,
    advanceRatioBps,
  }
  const simEval = evaluateSnapshotQuote(q, simInput, rules)
  const rawMedian = q.historyDeviation?.baseline?.personDaysHundredths
    ?? q.historyDeviation?.items?.find((m) => m?.key === 'personDays')?.baseline
  const medianHundredths =
    typeof rawMedian === 'number' && Number.isSafeInteger(rawMedian) && rawMedian > 0
      ? rawMedian
      : null
  const hdThreshold = q.historyDeviation?.thresholdBps
  const ruleHdThreshold = snapshot.effectiveRules?.quote?.historyDeviationThresholdBps
  const stressThresholdBps = typeof hdThreshold === 'number' && Number.isFinite(hdThreshold)
    ? Math.trunc(hdThreshold)
    : typeof ruleHdThreshold === 'number' && Number.isFinite(ruleHdThreshold)
      ? Math.trunc(ruleHdThreshold)
      : 1500
  // BUG-257: reuse quote-core's exact BigInt rounded deviation check (single source of truth).
  const deviationCheck = medianHundredths !== null
    ? evaluateHistoryDeviationBps(baseInput.personDaysHundredths, medianHundredths, stressThresholdBps)
    : null
  const stressLow = deviationCheck?.triggered === true
  const stressEval = stressLow
    ? evaluateSnapshotQuote(q, { ...simInput, personDaysHundredths: medianHundredths! }, rules)
    : simEval

  return {
    quoteId: String(q.quoteId),
    baseMarginBps: baseEval.costs.grossMarginBps === null ? null : Number(baseEval.costs.grossMarginBps),
    baseMargin: baseEval.costs.grossMarginBps === null ? '—' : formatBpsBig(baseEval.costs.grossMarginBps),
    baseVerdict: baseEval.verdict,
    baseVerdictCode: verdictToCode(baseEval.verdict),
    simAmountLabel: formatWanFromCents(parsedCents),
    simWarrantyYears: warrantyYears,
    simFundingDays: fundingDays,
    simMarginBps: simEval.costs.grossMarginBps === null ? null : Number(simEval.costs.grossMarginBps),
    simMargin: simEval.costs.grossMarginBps === null ? '—' : formatBpsBig(simEval.costs.grossMarginBps),
    simVerdict: simEval.verdict,
    simVerdictCode: verdictToCode(simEval.verdict),
    stressMarginBps: stressEval.costs.grossMarginBps === null ? null : Number(stressEval.costs.grossMarginBps),
    stressMargin: stressEval.costs.grossMarginBps === null ? '—' : formatBpsBig(stressEval.costs.grossMarginBps),
    stressVerdict: stressEval.verdict,
    stressVerdictCode: verdictToCode(stressEval.verdict),
    stressLow,
  }
}

/**
 * Extract a 万-denominated amount from pasted draft text. Moved here from
 * `src/client/session-fusion.ts` so non-locale client files hold zero Chinese regexes.
 */
export function matchWanAmount(text: string): string | undefined {
  const match = String(text ?? '').match(/(?:^|[^\d.,-])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?)\s*万/)
  return match === null ? undefined : match[1].replace(/,/g, '')
}

export function isSessionDrifted(
  matter: Partial<DealsMatterView> | null | undefined,
  live: { asOf?: string; ledgerSignature?: string } | null | undefined,
): boolean {
  if (!matter || !live) return false
  if (matter.evidenceRouteCompatible === false) return false
  if (matter.matterKind !== 'quote' && matter.matterKind !== 'deal' && matter.matterKind !== 'overview') return false
  if (matter.lastLedgerSignature && live.ledgerSignature && matter.lastLedgerSignature !== live.ledgerSignature) {
    return true
  }
  if (
    matter.lastAsOf
    && live.asOf
    && parseIsoDate(matter.lastAsOf) !== null
    && parseIsoDate(live.asOf) !== null
    && matter.lastAsOf < live.asOf
  ) {
    return true
  }
  return false
}

export interface SessionActivityEntry {
  id: string
  archived?: boolean
  running?: boolean
  pendingAsk?: boolean
  unread?: boolean
  matter?: Partial<DealsMatterView> | null
}

export interface SessionActivitySummary {
  activeCount: number
  pendingCount: number
  runningCount: number
  unreadCount: number
  driftedCount: number
  urgentCount: number
}

/** Single shared derivation used by Home activity bar AND sidebar `panellist.trailing` badge. */
export function summarizeSessionActivity(
  entries: readonly SessionActivityEntry[],
  live: { asOf?: string; ledgerSignature?: string } | null | undefined,
): SessionActivitySummary {
  let activeCount = 0
  let pendingCount = 0
  let runningCount = 0
  let unreadCount = 0
  let driftedCount = 0
  for (const entry of entries) {
    if (entry.archived) continue
    activeCount += 1
    const pending = Boolean(entry.pendingAsk || entry.matter?.pendingAsk)
    if (pending) pendingCount += 1
    if (entry.running) runningCount += 1
    if (entry.unread) unreadCount += 1
    if (isSessionDrifted(entry.matter, live)) driftedCount += 1
  }
  return {
    activeCount,
    pendingCount,
    runningCount,
    unreadCount,
    driftedCount,
    urgentCount: pendingCount + unreadCount,
  }
}

export function isAnchorClosedInSnapshot(anchorId: string, rawSnapshot: unknown): boolean {
  const snapshot = asMatterSnapshot(rawSnapshot)
  if (!anchorId || !snapshot) return false
  const opp = (snapshot.health?.opportunities ?? []).find((o) => o.opportunityId === anchorId)
  if (opp && typeof opp.stage === 'string' && /赢单|丢单|结案|关闭|放弃|已签约/.test(opp.stage)) return true
  return false
}
