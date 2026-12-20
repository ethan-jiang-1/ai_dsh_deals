/**
 * Bounded `output.presentationMeta` builders for `deals_overview`,
 * `deals_health`, and `deals_quote`.
 *
 * Persisted into `ToolResultNode.meta` (which DSH's `tool-result-pruner` does
 * not truncate), so row counts, chip counts, and excerpt lengths are strictly
 * capped and share `evidenceIdOf` with `home.ts` / `/deals-butler/evidence`.
 */
import { realpathSync } from 'node:fs'
import { basename, posix, resolve } from 'node:path'
import { evidenceIdOf } from '../engine/evidence.ts'
import { formatBpsBig, formatCentsBig } from '../engine/quote-core.ts'

const MAX_ROWS = 8
const MAX_CHIPS = 12
const MAX_EXCERPT = 160

function clipExcerpt(text: unknown): string {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim()
  return raw.length <= MAX_EXCERPT ? raw : `${raw.slice(0, MAX_EXCERPT - 1)}…`
}

function collectChips(source: unknown, out: any[] = [], seen = new Set<string>()): any[] {
  if (out.length >= MAX_CHIPS || source === null || source === undefined) return out
  if (Array.isArray(source)) {
    for (const item of source) {
      if (out.length >= MAX_CHIPS) break
      collectChips(item, out, seen)
    }
    return out
  }
  if (typeof source !== 'object') return out
  const obj = source as Record<string, any>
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

function isEvidenceRouteCompatible(args: any, resolvedDataDir: string, defaultDataDir: string): boolean {
  const actual = (value: string) => {
    try {
      return realpathSync(value)
    } catch {
      return resolve(value)
    }
  }
  const req = typeof args?.dataDir === 'string' ? args.dataDir.trim() : ''
  if (req !== '') {
    const normalizedReq = posix.normalize(req.replace(/\\/g, '/')).replace(/^\.\//, '').replace(/\/+$/, '')
    const normDefault = resolve(defaultDataDir)
    const base = basename(normDefault)
    if (normalizedReq !== base && !normDefault.endsWith(`/${normalizedReq}`)) return false
  }
  return actual(resolvedDataDir) === actual(defaultDataDir)
}

export function buildOverviewMeta(args: any, value: any, resolvedDataDir: string, defaultDataDir: string) {
  const fig = value?.figures ?? {}
  const rows: { label: string; value: string; tone?: string }[] = [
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
      label: `${deal.name}（${deal.stage}）`,
      value: formatCentsBig(deal.amountCents),
    })
  }
  return {
    schemaVersion: 1,
    kind: 'overview',
    asOf: String(value?.asOf ?? args?.asOf ?? ''),
    quarter: String(value?.quarter ?? args?.quarter ?? ''),
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: String(fig.confidence?.gap ?? '缺失'),
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips([value?.figureEvidence, value?.gapCoverage?.deals, value?.collections?.evidence]),
  }
}

export function buildHealthMeta(args: any, value: any, resolvedDataDir: string, defaultDataDir: string) {
  const rows: { label: string; value: string; tone?: string }[] = []
  for (const deal of (value?.attention ?? []).slice(0, MAX_ROWS)) {
    rows.push({
      label: `${deal.name}（${deal.opportunityId}）`,
      value: `${deal.health?.label ?? '待核实'} · ${deal.health?.flaggedCount ?? 0} 项`,
      tone: deal.health?.label === '危险' ? 'danger' : 'warn',
    })
  }
  for (const deal of (value?.needsVerification ?? []).slice(0, MAX_ROWS - rows.length)) {
    rows.push({
      label: `${deal.name}（${deal.opportunityId}）`,
      value: `待核实 · ${deal.health?.unknownCount ?? 0} 项`,
      tone: 'muted',
    })
  }
  return {
    schemaVersion: 1,
    kind: 'health',
    asOf: String(value?.asOf ?? args?.asOf ?? ''),
    quarter: '',
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: value?.opportunityTableRead === true ? '推断' : '缺失',
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips([value?.attention, value?.needsVerification]),
  }
}

export function buildQuoteMeta(args: any, value: any, resolvedDataDir: string, defaultDataDir: string) {
  const quotes = Array.isArray(value?.quotes) ? value.quotes : []
  const rows: { label: string; value: string; tone?: string }[] = []
  if (quotes.length === 1) {
    const q = quotes[0]
    rows.push(
      { label: '报价', value: `${q.quoteId} · ${formatCentsBig(q.inputs?.quoteAmountCents, true)}` },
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
        label: `${q.quoteId} · ${q.project}`,
        value: `${q.verdict} · ${formatBpsBig(q.trueMarginBps)}`,
        tone: q.verdict === '不能接' ? 'danger' : q.verdict === '能接' ? 'success' : 'warn',
      })
    }
  }
  return {
    schemaVersion: 1,
    kind: 'quote',
    asOf: String(value?.asOf ?? args?.asOf ?? ''),
    quarter: '',
    dataDir: String(resolvedDataDir),
    evidenceRouteCompatible: isEvidenceRouteCompatible(args, resolvedDataDir, defaultDataDir),
    headline: String(value?.headline ?? ''),
    confidence: String(value?.confidence ?? '缺失'),
    rows: rows.slice(0, MAX_ROWS),
    evidenceChips: collectChips(quotes.map((q: any) => [q.evidence, q.historyDeviation?.evidence])),
  }
}
