/**
 * Bounded `output.presentationMeta` builders for `deals_overview`,
 * `deals_health`, and `deals_quote`.
 *
 * Persisted into `ToolResultNode.meta` (which DSH's `tool-result-pruner` does
 * not truncate), so row counts, chip counts, and excerpt lengths are strictly
 * capped and share `evidenceIdOf` with `home.ts` / `/deals-butler/evidence`.
 */
import { realpathSync } from 'node:fs'
import { basename, dirname, posix, resolve } from 'node:path'
import { clipUtf16Safe, evidenceIdOf } from '../engine/evidence.ts'
import { computeLedgerSignature } from '../engine/ledger-signature.ts'
import { formatBpsBig, formatCentsBig } from '../engine/quote-core.ts'
import { quarterOfDate } from '../engine/dates.ts'
import { serializeBoundedCanvasMeta } from '../engine/deal-canvas-core.ts'
import { evaluateDealEconomics, type DealAnalyzeInput, type DealBlueprintOverlay } from '../engine/deal-economics-core.ts'

const MAX_ROWS = 8
const MAX_CHIPS = 12
const MAX_EXCERPT = 160

interface EvidenceChip {
  readonly evidenceId: string
  readonly kind: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
}

interface MetaRow {
  readonly label: string
  readonly value: string
  readonly tone?: string
}

interface OverviewMetaValue {
  readonly asOf?: unknown
  readonly quarter?: unknown
  readonly headline?: unknown
  readonly figures?: {
    readonly targetCents?: number | null
    readonly signedCents?: number | null
    readonly highConfidenceCents?: number | null
    readonly gapCents?: number | null
    readonly confidence?: { readonly gap?: unknown }
  }
  readonly gapCoverage?: {
    readonly deals?: ReadonlyArray<{ readonly name?: unknown; readonly stage?: unknown; readonly amountCents?: number | null }>
  }
  readonly collections?: {
    readonly items?: ReadonlyArray<{ readonly overdue?: unknown; readonly contractId?: unknown; readonly customer?: unknown }>
    readonly evidence?: unknown
    readonly reconciliation?: { readonly items?: unknown }
  }
  readonly figureEvidence?: unknown
  readonly weekOverWeek?: { readonly changes?: unknown }
}

interface HealthDealLike {
  readonly opportunityId?: unknown
  readonly name?: unknown
  readonly health?: {
    readonly label?: unknown
    readonly flaggedCount?: unknown
    readonly unknownCount?: unknown
  }
}

interface HealthMetaValue {
  readonly asOf?: unknown
  readonly quarter?: unknown
  readonly headline?: unknown
  readonly opportunityTableRead?: unknown
  readonly attention?: readonly HealthDealLike[]
  readonly needsVerification?: readonly HealthDealLike[]
  readonly opportunities?: readonly HealthDealLike[]
}

interface QuoteItemMetaLike {
  readonly quoteId?: unknown
  readonly project?: unknown
  readonly customer?: unknown
  readonly verdict?: unknown
  readonly inputs?: { readonly quoteAmountCents?: number | null }
  readonly trueMarginBps?: number | null
  readonly floorMarginBps?: number | null
  readonly targetMarginBps?: number | null
  readonly floorPriceCents?: number | null
  readonly targetPriceCents?: number | null
  readonly mustNegotiate?: readonly unknown[]
  readonly evidence?: unknown
  readonly historyDeviation?: { readonly evidence?: unknown }
}

interface QuoteMetaValue {
  readonly asOf?: unknown
  readonly quarter?: unknown
  readonly headline?: unknown
  readonly confidence?: unknown
  readonly quotes?: readonly QuoteItemMetaLike[]
}

interface DealCanvasMetaValue {
  readonly callId?: unknown
  readonly asOf?: unknown
  readonly quarter?: unknown
  readonly title?: unknown
  readonly anchorType?: unknown
  readonly anchorId?: unknown
  readonly anchorLabel?: unknown
  readonly canonicalInput: DealAnalyzeInput
  readonly blueprintOverlay?: DealBlueprintOverlay
}

interface MetaArgsLike {
  readonly dataDir?: unknown
  readonly asOf?: unknown
  readonly quarter?: unknown
  readonly opportunityId?: unknown
}

function clipExcerpt(text: unknown): string {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (raw.length <= MAX_EXCERPT) return raw
  return clipUtf16Safe(raw, MAX_EXCERPT - 1)
}

function collectChips(source: unknown, out: EvidenceChip[] = [], seen = new Set<string>()): EvidenceChip[] {
  if (out.length >= MAX_CHIPS || source === null || source === undefined) return out
  if (Array.isArray(source)) {
    for (const item of source) {
      if (out.length >= MAX_CHIPS) break
      collectChips(item, out, seen)
    }
    return out
  }
  if (typeof source !== 'object') return out
  const obj = source as Record<string, unknown>
  if (
    typeof obj.kind === 'string'
    && typeof obj.file === 'string'
    && typeof obj.excerpt === 'string'
    && typeof obj.verified === 'boolean'
  ) {
    const evidenceId = evidenceIdOf(obj)
    if (!seen.has(evidenceId)) {
      seen.add(evidenceId)
      out.push({
        evidenceId,
        kind: obj.kind,
        file: obj.file,
        locator: String(obj.locator ?? ''),
        excerpt: clipExcerpt(obj.excerpt),
        verified: obj.verified,
      })
    }
    return out
  }
  for (const child of Object.values(obj)) {
    if (out.length >= MAX_CHIPS) break
    collectChips(child, out, seen)
  }
  return out
}

function isEvidenceRouteCompatible(args: MetaArgsLike | undefined, resolvedDataDir: string, defaultDataDir: string): boolean {
  const actual = (value: string) => {
    try {
      return realpathSync(value)
    } catch {
      return resolve(value)
    }
  }
  const resolvedActual = actual(resolvedDataDir)
  if (resolvedActual !== actual(defaultDataDir)) return false
  const req = typeof args?.dataDir === 'string' ? args.dataDir.trim() : ''
  if (req === '') return true
  // A symlink alias (or another equivalent spelling) that resolves to the
  // default data directory is route-compatible. Resolve the requested path
  // against the likely workspace parent as well as the process cwd; only when
  // it really resolves to the default dir do we accept it.
  const candidates = [resolve(req)]
  let cursor = dirname(defaultDataDir)
  for (let i = 0; i < 6; i += 1) {
    candidates.push(resolve(cursor, req))
    const parent = dirname(cursor)
    if (parent === cursor) break
    cursor = parent
  }
  const resolvedParent = dirname(resolvedDataDir)
  if (!candidates.includes(resolve(resolvedParent, req))) candidates.push(resolve(resolvedParent, req))
  if (candidates.some((candidate) => actual(candidate) === resolvedActual)) return true
  // Keep the historical literal spelling guard for non-existing spellings.
  const normalizedReq = posix.normalize(req.replace(/\\/g, '/')).replace(/^\.\//, '').replace(/\/+$/, '')
  const normDefault = resolve(defaultDataDir)
  return normalizedReq === basename(normDefault) || normDefault.endsWith(`/${normalizedReq}`)
}


/** Same quarter basis the host snapshot feeds into computeLedgerSignature. */
function quarterForSignature(value: { readonly quarter?: unknown } | undefined, args: MetaArgsLike | undefined, asOf: string): string {
  const explicit = typeof value?.quarter === 'string' && value.quarter !== ''
    ? value.quarter
    : (typeof args?.quarter === 'string' && args.quarter !== '' ? args.quarter : '')
  if (explicit !== '') return explicit
  try {
    return quarterOfDate(asOf).label
  } catch {
    return ''
  }
}

export function buildOverviewMeta(
  args: MetaArgsLike | undefined,
  value: OverviewMetaValue,
  resolvedDataDir: string,
  defaultDataDir: string,
  registryDigest = '',
) {
  const fig = value?.figures ?? {}
  const rows: MetaRow[] = [
    { label: '本季目标', value: formatCentsBig(fig.targetCents) },
    { label: '已签', value: formatCentsBig(fig.signedCents) },
    { label: '高置信在途', value: formatCentsBig(fig.highConfidenceCents) },
    {
      label: '缺口',
      value: formatCentsBig(fig.gapCents),
      tone: typeof fig.gapCents === 'number' && fig.gapCents > 0 ? 'danger' : 'success',
    },
  ]
  for (const deal of (value?.gapCoverage?.deals ?? []).slice(0, MAX_ROWS - rows.length)) {
    rows.push({
      label: `${String(deal.name ?? '')}（${String(deal.stage ?? '')}）`,
      value: formatCentsBig(deal.amountCents),
    })
  }
  const overdueItem = (value?.collections?.items ?? []).find((item) => item?.overdue && item?.contractId)
  const anchorType = overdueItem ? 'contract' : 'none'
  const anchorId = overdueItem ? String(overdueItem.contractId) : ''
  const anchorLabel = overdueItem ? `${String(overdueItem.customer ?? '')}（${String(overdueItem.contractId)}）` : ''
  const asOf = String(value?.asOf ?? args?.asOf ?? '')
  const quarter = String(value?.quarter ?? args?.quarter ?? '')
  return {
    schemaVersion: 1,
    kind: 'overview',
    asOf,
    quarter,
    ledgerSignature: computeLedgerSignature(resolvedDataDir, { asOf, quarter, ...(registryDigest ? { registryDigest } : {}) }),
    anchorType,
    anchorId,
    anchorLabel,
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: String(fig.confidence?.gap ?? '缺失'),
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips([
      value?.figureEvidence,
      value?.gapCoverage?.deals,
      value?.collections?.evidence,
      value?.weekOverWeek?.changes,
      value?.collections?.reconciliation?.items,
    ]),
  }
}

export function buildHealthMeta(
  args: MetaArgsLike | undefined,
  value: HealthMetaValue,
  resolvedDataDir: string,
  defaultDataDir: string,
  registryDigest = '',
) {
  const rows: MetaRow[] = []
  for (const deal of (value?.attention ?? []).slice(0, MAX_ROWS)) {
    rows.push({
      label: `${String(deal.name ?? '')}（${String(deal.opportunityId ?? '')}）`,
      value: `${String(deal.health?.label ?? '待核实')} · ${String(deal.health?.flaggedCount ?? 0)} 项`,
      tone: deal.health?.label === '危险' ? 'danger' : 'warn',
    })
  }
  for (const deal of (value?.needsVerification ?? []).slice(0, MAX_ROWS - rows.length)) {
    rows.push({
      label: `${String(deal.name ?? '')}（${String(deal.opportunityId ?? '')}）`,
      value: `待核实 · ${String(deal.health?.unknownCount ?? 0)} 项`,
      tone: 'muted',
    })
  }
  const reqOppId = typeof args?.opportunityId === 'string' ? args.opportunityId.trim() : ''
  const primaryOpp = reqOppId
    ? [...(value?.attention ?? []), ...(value?.needsVerification ?? []), ...(value?.opportunities ?? [])]
        .find((o) => o?.opportunityId === reqOppId)
    : (value?.attention ?? [])[0]
  const anchorType = primaryOpp?.opportunityId ? 'opportunity' : 'none'
  const anchorId = primaryOpp?.opportunityId ? String(primaryOpp.opportunityId) : ''
  const anchorLabel = primaryOpp?.opportunityId ? `${String(primaryOpp.name ?? '')}（${String(primaryOpp.opportunityId)}）` : ''
  const asOf = String(value?.asOf ?? args?.asOf ?? '')
  return {
    schemaVersion: 1,
    kind: 'health',
    asOf,
    quarter: quarterForSignature(value, args, asOf),
    ledgerSignature: computeLedgerSignature(resolvedDataDir, { asOf, quarter: quarterForSignature(value, args, asOf), ...(registryDigest ? { registryDigest } : {}) }),
    anchorType,
    anchorId,
    anchorLabel,
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: value?.opportunityTableRead === true ? '推断' : '缺失',
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips([value?.attention, value?.needsVerification]),
  }
}

export function buildQuoteMeta(
  args: MetaArgsLike | undefined,
  value: QuoteMetaValue,
  resolvedDataDir: string,
  defaultDataDir: string,
  registryDigest = '',
) {
  const quotes = Array.isArray(value?.quotes) ? value.quotes : []
  const rows: MetaRow[] = []
  if (quotes.length === 1) {
    const q = quotes[0]
    rows.push(
      { label: '报价', value: `${String(q.quoteId ?? '')} · ${formatCentsBig(q.inputs?.quoteAmountCents, true)}` },
      { label: '真实毛利率', value: formatBpsBig(q.trueMarginBps), tone: q.verdict === '不能接' ? 'danger' : q.verdict === '能接' ? 'success' : 'warn' },
      { label: '底线毛利率', value: formatBpsBig(q.floorMarginBps) },
      { label: '目标毛利率', value: formatBpsBig(q.targetMarginBps) },
      { label: '含税底线', value: formatCentsBig(q.floorPriceCents, true) },
      { label: '含税目标价', value: formatCentsBig(q.targetPriceCents, true) },
      { label: '必谈条款', value: `${q.mustNegotiate?.length ?? 0} 条` },
    )
  } else {
    for (const q of quotes.slice(0, MAX_ROWS)) {
      rows.push({
        label: `${String(q.quoteId ?? '')} · ${String(q.project ?? '')}`,
        value: `${String(q.verdict ?? '')} · ${formatBpsBig(q.trueMarginBps)}`,
        tone: q.verdict === '不能接' ? 'danger' : q.verdict === '能接' ? 'success' : 'warn',
      })
    }
  }
  const primaryQuote = quotes.length >= 1 ? quotes[0] : null
  const anchorType = primaryQuote?.quoteId ? 'quote' : 'none'
  const anchorId = primaryQuote?.quoteId ? String(primaryQuote.quoteId) : ''
  const anchorLabel = primaryQuote?.quoteId ? `${String(primaryQuote.project ?? primaryQuote.customer ?? '')}（${String(primaryQuote.quoteId)}）` : ''
  const verdict = primaryQuote?.verdict ? String(primaryQuote.verdict) : ''
  const asOf = String(value?.asOf ?? args?.asOf ?? '')
  return {
    schemaVersion: 1,
    kind: 'quote',
    asOf,
    quarter: quarterForSignature(value, args, asOf),
    ledgerSignature: computeLedgerSignature(resolvedDataDir, { asOf, quarter: quarterForSignature(value, args, asOf), ...(registryDigest ? { registryDigest } : {}) }),
    anchorType,
    anchorId,
    anchorLabel,
    verdict,
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: String(value?.confidence ?? '缺失'),
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips(quotes.map((q) => [q.evidence, q.historyDeviation?.evidence])),
  }
}

export function buildDealCanvasMeta(
  args: MetaArgsLike | undefined,
  value: DealCanvasMetaValue,
  resolvedDataDir: string,
  defaultDataDir: string,
  registryDigest = '',
  customKernels?: Parameters<typeof evaluateDealEconomics>[3],
) {
  const asOf = String(value?.asOf ?? args?.asOf ?? '')
  const anchorType = value?.anchorType === 'quote' || value?.anchorType === 'opportunity' ? value.anchorType : 'none'
  const anchorId = typeof value?.anchorId === 'string' ? value.anchorId : ''
  const anchorLabel = typeof value?.anchorLabel === 'string' ? value.anchorLabel : String(value?.title ?? '')
  // DSH hands presentationMeta a detached JSON snapshot: no hidden BigInt carrier can ride
  // along. Recompute the same pure evaluation from the canonical JSON input + blueprintOverlay instead.
  const customKernelFallback = (value && typeof value === 'object' && 'customKernelFallbackReason' in value)
    ? value.customKernelFallbackReason
    : undefined
  const customKernelApplied = (() => {
    if (typeof customKernelFallback === 'string' && customKernelFallback !== '') return false
    if (!customKernels || customKernels.size === 0) return false
    const input = value.canonicalInput
    if (customKernels.has(input.archetypeId)) return true
    if (input.archetypeId === 'composite' && input.composite && Array.isArray(input.composite.subPackages)) {
      return input.composite.subPackages.some((sp) => customKernels.has(sp.archetypeId))
    }
    return false
  })()
  const evaluated = evaluateDealEconomics(value.canonicalInput, {}, value.blueprintOverlay, customKernels)
  return serializeBoundedCanvasMeta({
    callId: String(value?.callId ?? ''),
    asOf,
    ledgerSignature: computeLedgerSignature(resolvedDataDir, { asOf, quarter: quarterForSignature(value, args, asOf), ...(registryDigest ? { registryDigest } : {}) }),
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    anchorType,
    anchorId,
    anchorLabel,
    input: value.canonicalInput,
    evaluated,
    ...(value.blueprintOverlay ? { blueprintOverlay: value.blueprintOverlay } : {}),
    ...(customKernelApplied ? { kernelApplied: true } : {}),
  })
}
