/**
 * V6.1 Compact Canonical Wire Contract (`schemaVersion: 2`) & Zero-Dep `dealsCanvas`
 * Session Projection (`wire: { summary: false }`).
 *
 * Design invariants:
 * - Strictly <= 8 KiB UTF-8 per tool result meta (zero `fullText`, zero pre-baked UI prose).
 * - Ships canonical integer `input` payload so the Browser Client can run 0ms BigInt
 *   interactive lever recalculation + 100% EN/ZH bilingual rendering identically to Host.
 * - Zero external dependencies (no zod) & zero Node built-ins.
 */
import {
  DEAL_ARCHETYPE_IDS,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealConfidence,
  type DealEvaluationResult,
  type DealEvidenceRef,
  type DealUnknown,
  type DealVerdict,
} from './deal-economics-core.ts'
import { safeBigToNumber, utf8ByteLength } from './deal-finance-core.ts'
import { verdictToCode, type VerdictCode } from './i18n-codes.ts'

export const CANVAS_SCHEMA_VERSION = 2
export const MAX_CANVAS_ENTRIES = 5
export const MAX_CANVAS_META_BYTES = 8192
export const MAX_CANVAS_EVIDENCE_REFS = 8
export const MAX_CANVAS_UNKNOWNS = 8
export const MAX_CANVAS_EXCERPT_CHARS = 160

export interface DealCanvasSummaryMetrics {
  readonly revExVatCents: number | null
  readonly netProfitCents: number | null
  readonly peakCashOutCents: number | null
  readonly primaryUnit: 'bps' | 'tenths-month'
  readonly primaryDirection: 'higher-better' | 'lower-better'
  readonly primaryValueBps: number | null
  readonly primaryValueTenthsMonth: number | null
  readonly floorVal: number
  readonly targetVal: number
  readonly uncertainUpperBoundOnly: boolean
  readonly clauseCount: number
}

export interface DealCanvasMeta {
  readonly schemaVersion: 2
  readonly kind: 'deal-canvas'
  readonly callId: string
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly archetypeId: DealArchetypeId
  readonly verdict: DealVerdict
  readonly verdictCode?: VerdictCode
  readonly confidence: DealConfidence
  readonly ledgerSignature: string
  readonly dataDir: string
  readonly evidenceRouteCompatible: boolean
  readonly anchorType: 'quote' | 'opportunity' | 'none'
  readonly anchorId: string
  readonly anchorLabel: string
  readonly summary: DealCanvasSummaryMetrics
  /** Absent when the canonical input itself cannot fit the 8 KiB budget (degraded summary-only meta). */
  readonly input?: DealAnalyzeInput
  /** Optional minimal blueprint overlay (alert thresholds, adjusters, custom/disabled clauses, childOverlays). Dropped atomically with `input` over 8 KiB. */
  readonly blueprintOverlay?: DealBlueprintOverlay
  readonly unknowns: readonly DealUnknown[]
  readonly evidenceRefs: readonly DealEvidenceRef[]
  /** True when the host evaluated with a Layer-2 custom kernel; client must not recompute with the builtin kernel. */
  readonly kernelApplied?: boolean
  /** Present when the bounded serialization had to drop unknowns/evidence or the input. */
  readonly truncated?: {
    readonly unknowns: number
    readonly evidence: number
    readonly input: boolean
  }
}

export interface DealsCanvasState {
  readonly entries: readonly DealCanvasMeta[]
  readonly latestCallId: string | null
}

export const INITIAL_DEALS_CANVAS: DealsCanvasState = Object.freeze({
  entries: Object.freeze([]),
  latestCallId: null,
})

const VALID_ARCHETYPES = new Set<string>(DEAL_ARCHETYPE_IDS)
const VALID_VERDICTS = new Set<string>(['能接', '有条件接', '不能接', '待核实'])
const VALID_CONFIDENCES = new Set<string>(['已证实', '推断', '缺失'])

function clipStr(raw: unknown, maxLen: number): string {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim()
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1)}…`
}

function sanitizeEvidenceRefs(refs: readonly DealEvidenceRef[] | undefined): DealEvidenceRef[] {
  if (!Array.isArray(refs)) return []
  const out: DealEvidenceRef[] = []
  const seen = new Set<string>()
  for (const r of refs) {
    if (!r || typeof r !== 'object') continue
    const id = clipStr(r.evidenceId, 64)
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push({
      evidenceId: id,
      kind: r.kind === 'table' || r.kind === 'snapshot' ? r.kind : 'document',
      file: clipStr(r.file, 160),
      locator: clipStr(r.locator, 80),
      excerpt: clipStr(r.excerpt, MAX_CANVAS_EXCERPT_CHARS),
      verified: Boolean(r.verified),
    })
  }
  // Keep verified evidence first so budget trimming never drops the only verified proof.
  out.sort((a, b) => Number(b.verified) - Number(a.verified))
  return out
}

function sanitizeUnknowns(unknowns: readonly DealUnknown[] | undefined): DealUnknown[] {
  if (!Array.isArray(unknowns)) return []
  return unknowns.map((u) => ({
    item: clipStr(u?.item, 80),
    reason: clipStr(u?.reason, 140),
    needed: clipStr(u?.needed, 120),
    ...(u?.impactsEconomics === false ? { impactsEconomics: false } : {}),
  }))
}

/** Merge time-material roles with identical months/rate/cost (same totals, same maxMonths) to fit the budget. */
function compactCanvasInput(input: DealAnalyzeInput): DealAnalyzeInput {
  const tm = input.timeMaterial
  if (!tm || !Array.isArray(tm.roles) || tm.roles.length < 2) return input
  const groups = new Map<string, { role: string; count: number; months: number; monthlyRateCents: number; monthlyCostCents: number }>()
  for (const r of tm.roles) {
    const key = `${r.months}|${r.monthlyRateCents}|${r.monthlyCostCents}`
    const prev = groups.get(key)
    if (prev) {
      if (prev.count + r.count > 10_000) return input
      prev.count += r.count
    } else {
      groups.set(key, { role: r.role, count: r.count, months: r.months, monthlyRateCents: r.monthlyRateCents, monthlyCostCents: r.monthlyCostCents })
    }
  }
  if (groups.size === tm.roles.length) return input
  return { ...input, timeMaterial: { ...tm, roles: [...groups.values()] } }
}

export function serializeBoundedCanvasMeta(params: {
  callId: string
  asOf: string
  ledgerSignature: string
  dataDir: string
  evidenceRouteCompatible: boolean
  anchorType?: 'quote' | 'opportunity' | 'none'
  anchorId?: string
  anchorLabel?: string
  input: DealAnalyzeInput
  evaluated: DealEvaluationResult
  blueprintOverlay?: DealBlueprintOverlay
  kernelApplied?: boolean
}): DealCanvasMeta {
  const { input, evaluated, blueprintOverlay } = params
  let evidenceRefs = sanitizeEvidenceRefs(input.evidence)
  let unknowns = sanitizeUnknowns(input.unknowns)

  // Canonical input kept lean (evidence/unknowns live at top level to avoid duplication)
  let leanInput: DealAnalyzeInput = {
    archetypeId: input.archetypeId,
    dealId: clipStr(input.dealId, 64),
    title: clipStr(input.title, 120),
    customer: clipStr(input.customer, 80),
    asOf: clipStr(params.asOf || input.asOf, 32),
    ...(input.fixedDelivery ? { fixedDelivery: input.fixedDelivery } : {}),
    ...(input.tradeEpc ? { tradeEpc: input.tradeEpc } : {}),
    ...(input.recurringSaas ? { recurringSaas: input.recurringSaas } : {}),
    ...(input.timeMaterial ? { timeMaterial: input.timeMaterial } : {}),
    ...(input.milestoneMfg ? { milestoneMfg: input.milestoneMfg } : {}),
    ...(input.composite ? { composite: input.composite } : {}),
    ...(input.generalFallback ? { generalFallback: input.generalFallback } : {}),
    unknowns: [],
    evidence: [],
  }

  let droppedEvidence = 0
  let droppedUnknowns = 0
  let inputDropped = false
  const truncation = () => (droppedEvidence > 0 || droppedUnknowns > 0 || inputDropped)
    ? { unknowns: droppedUnknowns, evidence: droppedEvidence, input: inputDropped }
    : undefined

  const build = (
    ev: DealEvidenceRef[],
    unks: DealUnknown[],
    inp: DealAnalyzeInput | undefined,
    ovr: DealBlueprintOverlay | undefined,
  ): DealCanvasMeta => ({
    schemaVersion: CANVAS_SCHEMA_VERSION,
    kind: 'deal-canvas',
    callId: clipStr(params.callId, 120),
    dealId: leanInput.dealId,
    title: leanInput.title,
    customer: leanInput.customer,
    asOf: leanInput.asOf,
    archetypeId: input.archetypeId,
    verdict: evaluated.verdict,
    verdictCode: verdictToCode(evaluated.verdict),
    confidence: evaluated.confidence,
    ledgerSignature: clipStr(params.ledgerSignature, 32),
    dataDir: clipStr(params.dataDir, 240),
    evidenceRouteCompatible: Boolean(params.evidenceRouteCompatible),
    anchorType: params.anchorType ?? 'none',
    anchorId: clipStr(params.anchorId ?? '', 64),
    anchorLabel: clipStr(params.anchorLabel ?? '', 120),
    summary: {
      revExVatCents: safeBigToNumber(evaluated.revExVatCents),
      netProfitCents: safeBigToNumber(evaluated.netProfitCents),
      peakCashOutCents: safeBigToNumber(evaluated.peakCashOutCents),
      primaryUnit: evaluated.primaryMetric.unit,
      primaryDirection: evaluated.primaryMetric.direction,
      primaryValueBps: evaluated.primaryMetric.valueBps === null ? null : safeBigToNumber(evaluated.primaryMetric.valueBps),
      primaryValueTenthsMonth: evaluated.primaryMetric.valueTenthsMonth === null ? null : safeBigToNumber(evaluated.primaryMetric.valueTenthsMonth),
      floorVal: evaluated.primaryMetric.floorVal,
      targetVal: evaluated.primaryMetric.targetVal,
      uncertainUpperBoundOnly: evaluated.primaryMetric.uncertainUpperBoundOnly,
      clauseCount: evaluated.clauses.length,
    },
    ...(params.kernelApplied === true ? { kernelApplied: true } : {}),
    ...(inp === undefined ? {} : { input: inp }),
    ...(inp === undefined || ovr === undefined ? {} : { blueprintOverlay: ovr }),
    unknowns: unks,
    evidenceRefs: ev,
    ...(truncation() === undefined ? {} : { truncated: truncation() }),
  })

  const over = (m: DealCanvasMeta) => utf8ByteLength(JSON.stringify(m)) > MAX_CANVAS_META_BYTES
  let meta = build(evidenceRefs, unknowns, leanInput, blueprintOverlay)
  // Confidence 已证实 hinges on at least one verified evidence ref surviving hydration.
  const keepVerified = evaluated.confidence === '已证实'
  while (over(meta) && evidenceRefs.length > 0) {
    const next = evidenceRefs.slice(0, evidenceRefs.length - 1)
    if (keepVerified && evidenceRefs.some((e) => e.verified) && !next.some((e) => e.verified)) break
    evidenceRefs = next
    droppedEvidence += 1
    meta = build(evidenceRefs, unknowns, leanInput, blueprintOverlay)
  }
  while (over(meta) && unknowns.length > 0) {
    const last = unknowns[unknowns.length - 1]
    const lastIsEconomic = last.impactsEconomics !== false
    if (lastIsEconomic && unknowns.length === 1) break
    unknowns = unknowns.slice(0, unknowns.length - 1)
    droppedUnknowns += 1
    if (lastIsEconomic && !unknowns.some((u) => u.impactsEconomics !== false)) {
      // Never lose the anti-self-deception semantics of a dropped economic unknown.
      unknowns[unknowns.length - 1] = { ...unknowns[unknowns.length - 1], impactsEconomics: true }
    }
    meta = build(evidenceRefs, unknowns, leanInput, blueprintOverlay)
  }
  if (over(meta) && evidenceRefs.some((e) => e.verified)) {
    // Keep the verified ref but shorten its excerpt to fit, instead of flipping confidence.
    const original = evidenceRefs
    let lo = 0
    let hi = MAX_CANVAS_EXCERPT_CHARS - 1
    let bestCap = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const candidate = original.map((e) => ({ ...e, excerpt: e.excerpt.slice(0, mid) }))
      if (!over(build(candidate, unknowns, leanInput, blueprintOverlay))) {
        bestCap = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    if (bestCap >= 0) {
      evidenceRefs = original.map((e) => ({ ...e, excerpt: e.excerpt.slice(0, bestCap) }))
      meta = build(evidenceRefs, unknowns, leanInput, blueprintOverlay)
    }
  }
  if (over(meta)) {
    const compact = compactCanvasInput(leanInput)
    if (compact !== leanInput) {
      leanInput = compact
      meta = build(evidenceRefs, unknowns, leanInput, blueprintOverlay)
    }
  }
  if (over(meta)) {
    // Atomic degradation invariant: NEVER ship naked `input` without its matching `blueprintOverlay`.
    inputDropped = true
    meta = build(evidenceRefs, unknowns, undefined, undefined)
  }
  while (over(meta) && evidenceRefs.length > 0) {
    const next = evidenceRefs.slice(0, evidenceRefs.length - 1)
    if (keepVerified && evidenceRefs.some((e) => e.verified) && !next.some((e) => e.verified)) break
    evidenceRefs = next
    droppedEvidence += 1
    meta = build(evidenceRefs, unknowns, undefined, undefined)
  }
  while (over(meta) && unknowns.length > 0) {
    unknowns = unknowns.slice(0, unknowns.length - 1)
    droppedUnknowns += 1
    meta = build(evidenceRefs, unknowns, undefined, undefined)
  }
  if (over(meta)) {
    throw new Error(`dealsCanvas meta 超出 ${MAX_CANVAS_META_BYTES} 字节预算`)
  }
  return meta
}

function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw)
}

const VALID_ADJUSTER_KINDS = new Set(['cost', 'credit'])
const VALID_ADJUSTER_BASES = new Set(['revExVat', 'quoteGross', 'directCost', 'bomExVat', 'fixedCents'])
const VALID_CLAUSE_SEVERITIES = new Set(['danger', 'warn', 'info'])
const VALID_PREDICATE_OPS = new Set(['gt', 'gte', 'lt', 'lte', 'eq'])
const VALID_ALERT_THRESHOLD_KEYS = new Set(['cashTrapAlertDays', 'discountAlertBps', 'billingAlertDays', 'scrapAlertBps'])
const MAX_ADJUSTER_RATE_BPS = 10_000
const MAX_ADJUSTER_FIXED_CENTS = 100_000_000_000_000

function isValidClausePredicate(raw: unknown, depth = 0): boolean {
  if (!isPlainObject(raw) || depth > 8) return false
  if (raw.op === 'and' || raw.op === 'or') {
    return Array.isArray(raw.items) && raw.items.every((item) => isValidClausePredicate(item, depth + 1))
  }
  if (typeof raw.op !== 'string' || !VALID_PREDICATE_OPS.has(raw.op)) return false
  if (typeof raw.metric !== 'string' || raw.metric.trim() === '') return false
  const valType = typeof raw.value
  return valType === 'boolean' || valType === 'string' || (valType === 'number' && Number.isFinite(raw.value))
}

function isValidOverlayCostAdjuster(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false
  if (typeof raw.id !== 'string' || typeof raw.label !== 'string') return false
  if (typeof raw.kind !== 'string' || !VALID_ADJUSTER_KINDS.has(raw.kind)) return false
  if (typeof raw.basis !== 'string' || !VALID_ADJUSTER_BASES.has(raw.basis)) return false
  if (typeof raw.enabled !== 'boolean') return false
  if (raw.basis === 'fixedCents') {
    return typeof raw.fixedCents === 'number'
      && Number.isSafeInteger(raw.fixedCents)
      && raw.fixedCents >= 0
      && raw.fixedCents <= MAX_ADJUSTER_FIXED_CENTS
  }
  return typeof raw.rateBps === 'number'
    && Number.isSafeInteger(raw.rateBps)
    && raw.rateBps >= 0
    && raw.rateBps <= MAX_ADJUSTER_RATE_BPS
}

function isValidOverlayClauseRule(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false
  if (typeof raw.id !== 'string' || typeof raw.label !== 'string') return false
  if (typeof raw.severity !== 'string' || !VALID_CLAUSE_SEVERITIES.has(raw.severity)) return false
  if (typeof raw.negotiationScript !== 'string') return false
  if (typeof raw.enabled !== 'boolean') return false
  return isValidClausePredicate(raw.when)
}

function isValidOverlayItem(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false
  if (raw.alertThresholds !== undefined) {
    if (!isPlainObject(raw.alertThresholds)) return false
    for (const [k, v] of Object.entries(raw.alertThresholds)) {
      if (!VALID_ALERT_THRESHOLD_KEYS.has(k)) return false
      if (v !== undefined && (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0)) return false
    }
  }
  if (raw.costAdjusters !== undefined) {
    if (!Array.isArray(raw.costAdjusters) || !raw.costAdjusters.every(isValidOverlayCostAdjuster)) return false
  }
  if (raw.customClauses !== undefined) {
    if (!Array.isArray(raw.customClauses) || !raw.customClauses.every(isValidOverlayClauseRule)) return false
  }
  if (raw.disabledClauseIds !== undefined && (!Array.isArray(raw.disabledClauseIds) || raw.disabledClauseIds.some((id) => typeof id !== 'string'))) return false
  return true
}

function isValidBlueprintOverlay(raw: unknown): boolean {
  if (!isValidOverlayItem(raw)) return false
  const obj = raw as Record<string, unknown>
  if (obj.childOverlays !== undefined) {
    if (!isPlainObject(obj.childOverlays)) return false
    for (const [k, v] of Object.entries(obj.childOverlays)) {
      if (!VALID_ARCHETYPES.has(k) || k === 'composite') return false
      if (v !== undefined && !isValidOverlayItem(v)) return false
    }
  }
  return true
}

const VALID_ANCHOR_TYPES = new Set<string>(['quote', 'opportunity', 'none'])
const VALID_EVIDENCE_KINDS = new Set<string>(['document', 'table', 'snapshot'])

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function isValidCanvasSummary(raw: unknown): raw is DealCanvasSummaryMetrics {
  if (!isPlainObject(raw)) return false
  if (!isNullableFiniteNumber(raw.revExVatCents)) return false
  if (!isNullableFiniteNumber(raw.netProfitCents)) return false
  if (!isNullableFiniteNumber(raw.peakCashOutCents)) return false
  if (raw.primaryUnit !== 'bps' && raw.primaryUnit !== 'tenths-month') return false
  if (raw.primaryDirection !== 'higher-better' && raw.primaryDirection !== 'lower-better') return false
  if (!isNullableFiniteNumber(raw.primaryValueBps)) return false
  if (!isNullableFiniteNumber(raw.primaryValueTenthsMonth)) return false
  if (typeof raw.floorVal !== 'number' || !Number.isFinite(raw.floorVal)) return false
  if (typeof raw.targetVal !== 'number' || !Number.isFinite(raw.targetVal)) return false
  if (typeof raw.uncertainUpperBoundOnly !== 'boolean') return false
  if (typeof raw.clauseCount !== 'number' || !Number.isSafeInteger(raw.clauseCount) || raw.clauseCount < 0) return false
  return true
}

function isValidCanvasUnknown(raw: unknown): raw is DealUnknown {
  if (!isPlainObject(raw)) return false
  if (typeof raw.item !== 'string' || typeof raw.reason !== 'string' || typeof raw.needed !== 'string') return false
  if (raw.impactsEconomics !== undefined && typeof raw.impactsEconomics !== 'boolean') return false
  return true
}

function isValidCanvasEvidenceRef(raw: unknown): raw is DealEvidenceRef {
  if (!isPlainObject(raw)) return false
  if (typeof raw.evidenceId !== 'string' || typeof raw.file !== 'string' || typeof raw.locator !== 'string' || typeof raw.excerpt !== 'string') return false
  if (typeof raw.verified !== 'boolean') return false
  if (typeof raw.kind !== 'string' || !VALID_EVIDENCE_KINDS.has(raw.kind)) return false
  return true
}

export function isDealCanvasMeta(raw: unknown): raw is DealCanvasMeta {
  if (!isPlainObject(raw)) return false
  if (raw.schemaVersion !== CANVAS_SCHEMA_VERSION || raw.kind !== 'deal-canvas') return false
  if (typeof raw.callId !== 'string' || typeof raw.dealId !== 'string' || typeof raw.title !== 'string') return false
  if (typeof raw.customer !== 'string' || typeof raw.asOf !== 'string') return false
  if (typeof raw.archetypeId !== 'string' || !VALID_ARCHETYPES.has(raw.archetypeId)) return false
  if (typeof raw.verdict !== 'string' || !VALID_VERDICTS.has(raw.verdict)) return false
  if (typeof raw.confidence !== 'string' || !VALID_CONFIDENCES.has(raw.confidence)) return false
  if (typeof raw.ledgerSignature !== 'string' || typeof raw.dataDir !== 'string') return false
  if (typeof raw.evidenceRouteCompatible !== 'boolean') return false
  if (typeof raw.anchorType !== 'string' || !VALID_ANCHOR_TYPES.has(raw.anchorType)) return false
  if (typeof raw.anchorId !== 'string' || typeof raw.anchorLabel !== 'string') return false
  if (!isValidCanvasSummary(raw.summary)) return false
  if (!Array.isArray(raw.unknowns) || !raw.unknowns.every(isValidCanvasUnknown)) return false
  if (!Array.isArray(raw.evidenceRefs) || !raw.evidenceRefs.every(isValidCanvasEvidenceRef)) return false
  if (raw.kernelApplied !== undefined && typeof raw.kernelApplied !== 'boolean') return false
  if (raw.truncated !== undefined) {
    if (!isPlainObject(raw.truncated)) return false
    if (typeof raw.truncated.unknowns !== 'number' || !Number.isSafeInteger(raw.truncated.unknowns) || raw.truncated.unknowns < 0) return false
    if (typeof raw.truncated.evidence !== 'number' || !Number.isSafeInteger(raw.truncated.evidence) || raw.truncated.evidence < 0) return false
    if (typeof raw.truncated.input !== 'boolean') return false
  }
  const degraded = Boolean(raw.truncated && (raw.truncated as { input?: unknown }).input === true)
  if (!degraded && !isPlainObject(raw.input)) return false
  if (raw.input !== undefined && !isPlainObject(raw.input)) return false
  if (raw.blueprintOverlay !== undefined && !isValidBlueprintOverlay(raw.blueprintOverlay)) return false
  return true
}

export function parseDealsCanvasState(raw: unknown): DealsCanvasState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('dealsCanvas state must be an object')
  }
  const obj = raw as Record<string, unknown>
  if (!Array.isArray(obj.entries)) {
    throw new Error('dealsCanvas.entries must be an array')
  }
  const entries: DealCanvasMeta[] = []
  for (const item of obj.entries) {
    if (entries.length >= MAX_CANVAS_ENTRIES) break
    if (isDealCanvasMeta(item)) entries.push(item)
  }
  const latestCallId = typeof obj.latestCallId === 'string' && obj.latestCallId !== ''
    ? obj.latestCallId
    : (entries[0]?.callId ?? null)
  return { entries, latestCallId }
}

/** Zero-dep `{ parse }` duck-type schema accepted by DSH `ctx.sessionProjections`. */
export const dealsCanvasStateSchema = {
  parse: parseDealsCanvasState,
}

export const dealsCanvasViewSchema = {
  parse: parseDealsCanvasState,
}

export function foldDealsCanvasEvent(state: DealsCanvasState, event: unknown): DealsCanvasState {
  if (!event || typeof event !== 'object') {
    return state
  }
  const ev = event as {
    readonly type?: unknown
    readonly data?: {
      readonly isError?: unknown
      readonly meta?: unknown
      readonly toolCallId?: unknown
      readonly source?: { readonly callId?: unknown }
      readonly message?: {
        readonly isError?: unknown
        readonly toolCallId?: unknown
        readonly source?: { readonly callId?: unknown }
      }
    }
  }
  if (ev.type !== 'tool/result') {
    return state
  }
  const data = ev.data
  if (!data || typeof data !== 'object' || data.isError === true || data.message?.isError === true) {
    return state
  }
  const meta = data.meta
  if (!isDealCanvasMeta(meta)) {
    return state
  }
  const eventCallId = typeof data.message?.toolCallId === 'string' && data.message.toolCallId !== ''
    ? data.message.toolCallId
    : typeof data.message?.source?.callId === 'string' && data.message.source.callId !== ''
      ? data.message.source.callId
      : typeof data.toolCallId === 'string' && data.toolCallId !== ''
        ? data.toolCallId
        : typeof data.source?.callId === 'string' && data.source.callId !== ''
          ? data.source.callId
          : meta.callId || `${meta.dealId}-${state.entries.length + 1}`

  const entry: DealCanvasMeta = meta.callId === eventCallId
    ? meta
    : { ...meta, callId: eventCallId }

  const filtered = state.entries.filter((e) => e.callId !== entry.callId)
  const nextEntries = [entry, ...filtered].slice(0, MAX_CANVAS_ENTRIES)
  return {
    entries: nextEntries,
    latestCallId: entry.callId,
  }
}

/** Rehydrate a DealAnalyzeInput with top-level unknowns & evidenceRefs for client 0ms evaluation. */
export function hydrateCanvasInput(meta: DealCanvasMeta): DealAnalyzeInput {
  if (!meta.input) {
    throw new Error('dealsCanvas meta 缺少可重算的 canonical input（降级摘要模式）')
  }
  return {
    ...meta.input,
    unknowns: meta.unknowns,
    evidence: meta.evidenceRefs,
  }
}
