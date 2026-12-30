import type { ClientChild, ClientElement, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import {
  confidenceToCode,
  healthToCode,
  inferEvidenceScopeCode,
  inferSourceCodeFromPath,
  riskStateToCode,
  verdictToCode,
  type EvidenceScopeCode,
  type SourceCode,
} from '../engine/i18n-codes.ts'
import type { EvidenceLocator } from '../engine/ledger/contract.ts'
import { formatWanFromCents } from '../engine/quote-core.ts'
import { createPortalTooltip, type PortalTooltipComponent } from './interaction-primitives.ts'
import {
  en,
  formatEvidenceLocatorObject,
  formatEvidenceScopeByCode,
  formatFriendlySourceByCode,
  zh,
} from './locales.ts'

export const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" fill="none" data-brand="minke"><defs><linearGradient id="mk-fav" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B82F6"/><stop offset="62%" stop-color="#1D4ED8"/><stop offset="100%" stop-color="#0F766E"/></linearGradient></defs><rect x="2" y="2" width="32" height="32" rx="9" fill="url(#mk-fav)"/><path d="M7.2 21.8C9.8 13.4 18.4 11.4 24.3 16.2C25.8 14.0 28.2 12.0 30.2 11.5C29.4 14.0 28.6 15.9 27.7 17.3C29.0 18.7 29.8 20.3 30.1 21.8C27.9 21.5 25.9 20.4 24.6 19.2C20.2 23.0 13.1 24.1 7.2 21.8Z" fill="#FFFFFF"/><path d="M14.2 19.6L18.8 17.3" stroke="#14B8A6" stroke-width="2.3" stroke-linecap="round"/><circle cx="11.2" cy="18.6" r="1.15" fill="#1D4ED8"/><path d="M8.5 27.2C14.2 25.4 21.8 25.4 27.5 27.2" stroke="#5EEAD4" stroke-width="2.0" stroke-linecap="round"/></svg>'
export const FAVICON_URL = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`

export function safeIntOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null
}

export function formatWanOrMissing(cents: unknown, missingLabel: string): string {
  if (typeof cents === 'bigint') return formatWanFromCents(cents)
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents)) {
    return missingLabel
  }
  return formatWanFromCents(cents)
}

export function formatCompactMoney(cents: unknown, missingLabel: string, style: string): string {
  if (typeof cents !== 'bigint' && (typeof cents !== 'number' || !Number.isSafeInteger(cents))) {
    return missingLabel
  }
  const big = typeof cents === 'bigint' ? cents : BigInt(cents)
  const neg = big < 0n
  const abs = neg ? -big : big
  if (style === 'zh') {
    if (abs >= 1_000_000n) {
      const tenthsWan = (abs + 50_000n) / 100_000n
      const whole = tenthsWan / 10n
      const frac = tenthsWan % 10n
      return `${neg ? '-¥' : '¥'}${whole.toString()}${frac === 0n ? '' : `.${frac.toString()}`}万`
    }
    return formatMoney(cents)
  }
  if (abs >= 100_000_000n) {
    const tenthsM = (abs + 5_000_000n) / 10_000_000n
    const whole = tenthsM / 10n
    const frac = tenthsM % 10n
    return `${neg ? '-¥' : '¥'}${whole.toString()}${frac === 0n ? '' : `.${frac.toString()}`}M`
  }
  if (abs >= 100_000n) {
    const wholeK = (abs + 50_000n) / 100_000n
    return `${neg ? '-¥' : '¥'}${wholeK.toString()}K`
  }
  return formatMoney(cents)
}

export function formatCollectionRatio(receivedCents: unknown, dueCents: unknown): { pct: number | null; label: string } {
  const received = safeIntOrNull(receivedCents)
  const due = safeIntOrNull(dueCents)
  if (received === null || due === null || due <= 0) return { pct: null, label: '—' }
  const rBig = BigInt(received)
  const dBig = BigInt(due)
  const rawPct = Number((rBig * 100n + (rBig >= 0n ? dBig / 2n : -dBig / 2n)) / dBig)
  const pct = Math.max(0, Math.min(100, rawPct))
  return { pct, label: `${pct}%` }
}

/** Pure BigInt formatter for hundredths (e.g. person-days: 12050 -> "120.5", 12000 -> "120"). */
export function formatHundredthsDecimal(raw: bigint | number): string {
  if (typeof raw === 'number' && !Number.isSafeInteger(raw)) return '—'
  const big = typeof raw === 'bigint' ? raw : BigInt(raw)
  const neg = big < 0n
  const abs = neg ? -big : big
  const whole = abs / 100n
  const frac = abs % 100n
  const fracStr = frac === 0n ? '' : `.${frac.toString().padStart(2, '0').replace(/0+$/, '')}`
  return `${neg ? '-' : ''}${whole.toString()}${fracStr}`
}

/** Pure BigInt half-away-from-zero rounded whole percentage from basis points (e.g. 3050 -> "31%"). */
export function formatBpsRoundedPct(bps: bigint | number): string {
  if (typeof bps === 'number' && !Number.isSafeInteger(bps)) return '—'
  const big = typeof bps === 'bigint' ? bps : BigInt(bps)
  const neg = big < 0n
  const abs = neg ? -big : big
  const rounded = (abs + 50n) / 100n
  return `${neg && rounded !== 0n ? '-' : ''}${rounded.toString()}%`
}

/** Pure BigInt integer rounded from hundredths (e.g. 10050 -> 101); returns null for non-safe numbers. */
export function roundHundredthsToInt(raw: bigint | number): number | null {
  if (typeof raw === 'number' && !Number.isSafeInteger(raw)) return null
  const big = typeof raw === 'bigint' ? raw : BigInt(raw)
  const neg = big < 0n
  const abs = neg ? -big : big
  const rounded = (abs + 50n) / 100n
  const signed = neg ? -rounded : rounded
  const max = BigInt(Number.MAX_SAFE_INTEGER)
  if (signed > max || signed < -max) return null
  return Number(signed)
}

/** Pure BigInt formatter for basis points omitting trailing `.00` (e.g. 1500 -> "15%", 1525 -> "15.25%"). */
export function formatBpsCompactPct(bps: bigint | number): string {
  if (typeof bps === 'number' && !Number.isSafeInteger(bps)) return '—'
  const big = typeof bps === 'bigint' ? bps : BigInt(bps)
  const neg = big < 0n
  const abs = neg ? -big : big
  const whole = abs / 100n
  const frac = abs % 100n
  if (frac === 0n) return `${neg && whole !== 0n ? '-' : ''}${whole.toString()}%`
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}%`
}

/** Pure BigInt formatter for tenths (e.g. 24 -> "2.4", 20 -> "2" when trimZero=true). */
export function formatTenths(tenths: bigint | number, trimZero = false): string {
  if (typeof tenths === 'number' && !Number.isSafeInteger(tenths)) return '—'
  const big = typeof tenths === 'bigint' ? tenths : BigInt(tenths)
  const neg = big < 0n
  const abs = neg ? -big : big
  const whole = abs / 10n
  const frac = abs % 10n
  if (trimZero && frac === 0n) return `${neg && whole !== 0n ? '-' : ''}${whole.toString()}`
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString()}`
}

export const CONFIDENCE: Record<string, { key: string; tone: string }> = {
  confirmed: { key: 'confidence.confirmed', tone: 'success' },
  inferred: { key: 'confidence.inferred', tone: 'brand' },
  missing: { key: 'confidence.missing', tone: 'muted' },
}

export const VERDICT: Record<string, { key: string; tone: string }> = {
  accept: { key: 'verdict.accept', tone: 'success' },
  conditional: { key: 'verdict.conditional', tone: 'warn' },
  reject: { key: 'verdict.reject', tone: 'danger' },
  unverified: { key: 'needsVerification', tone: 'warn' },
}

export const HEALTH: Record<string, { key: string; tone: string }> = {
  danger: { key: 'health.danger', tone: 'danger' },
  watch: { key: 'health.watch', tone: 'warn' },
  healthy: { key: 'health.healthy', tone: 'success' },
  unverified: { key: 'health.unverified', tone: 'muted' },
}

export function formatMoney(cents: unknown): string {
  if (typeof cents !== 'bigint' && (typeof cents !== 'number' || !Number.isSafeInteger(cents))) return '—'
  const big = typeof cents === 'bigint' ? cents : BigInt(cents)
  const sign = big < 0n ? '-' : ''
  const abs = big < 0n ? -big : big
  const yuan = abs / 100n
  const fen = abs % 100n
  const grouped = yuan.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}¥${grouped}${fen === 0n ? '' : `.${fen.toString().padStart(2, '0')}`}`
}

export function formatPct(bps: unknown): string {
  if (typeof bps !== 'bigint' && (typeof bps !== 'number' || !Number.isSafeInteger(bps))) return '—'
  const big = typeof bps === 'bigint' ? bps : BigInt(bps)
  const sign = big < 0n ? '-' : ''
  const abs = big < 0n ? -big : big
  return `${sign}${(abs / 100n).toString()}.${(abs % 100n).toString().padStart(2, '0')}%`
}

export function formatDateTime(value: unknown): string {
  if (!value) return '—'
  const date = new Date(value as string | number | Date)
  if (Number.isNaN(date.getTime())) return String(value)
  const y = date.getFullYear()
  const mo = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const mi = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${mo}-${d} ${h}:${mi}`
}

export function flattenLocale(source: Record<string, unknown>, prefix = '', target: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(source)) {
    const full = prefix === '' ? key : `${prefix}.${key}`
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) flattenLocale(value as Record<string, unknown>, full, target)
    else target[full] = String(value)
  }
  return target
}

/** Pure UTC ISO-8601 week label (e.g. `2026-12-18` -> `W51`). */
export function isoWeekOf(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate ?? ''))
  if (match === null) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7)
  return `W${String(weekNo).padStart(2, '0')}`
}

/** Map margin basis points onto a `-10%..30%` 4-segment ruler with overflow flags. */
export function rulerLayout({
  baseMarginBps,
  simMarginBps,
  floorMarginBps,
  targetMarginBps,
}: {
  baseMarginBps: number | null
  simMarginBps: number | null
  floorMarginBps: number
  targetMarginBps: number
}) {
  const MIN = -1000
  const MAX = 3000
  const SPAN = MAX - MIN
  const toPct = (bps: number) => Math.max(0, Math.min(100, ((bps - MIN) * 100) / SPAN))
  const place = (bps: number | null) => {
    if (bps === null || !Number.isFinite(bps)) return { present: false, percent: 0, clamped: null as 'low' | 'high' | null }
    if (bps < MIN) return { present: true, percent: 0, clamped: 'low' as const }
    if (bps > MAX) return { present: true, percent: 100, clamped: 'high' as const }
    return { present: true, percent: toPct(bps), clamped: null as 'low' | 'high' | null }
  }
  return {
    minBps: MIN,
    maxBps: MAX,
    zeroPercent: toPct(0),
    floorPercent: toPct(floorMarginBps),
    targetPercent: toPct(targetMarginBps),
    base: place(baseMarginBps),
    sim: place(simMarginBps),
  }
}

export function healthNoRisksMessageKey(value: unknown) {
  if (value === null || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  if (rec.opportunityTableRead !== true || !Number.isInteger(rec.checkedCount) || (rec.checkedCount as number) <= 0) return null
  if (Array.isArray(rec.attention) && rec.attention.length > 0) return null
  if (Array.isArray(rec.needsVerification) && rec.needsVerification.length > 0) return null
  return 'noRisks'
}

let cachedFlatZh: Record<string, string> | null = null
let cachedFlatEn: Record<string, string> | null = null

function localeTranslator(isEn: boolean): (key: string) => string {
  if (isEn) {
    if (!cachedFlatEn) cachedFlatEn = flattenLocale(en)
    const table = cachedFlatEn
    return (key: string) => table[key] ?? key
  }
  if (!cachedFlatZh) cachedFlatZh = flattenLocale(zh)
  const table = cachedFlatZh
  return (key: string) => table[key] ?? key
}

export function primaryRiskOf(risks: unknown) {
  const isFlagged = (risk: Record<string, unknown>): boolean => (
    risk.stateCode !== undefined
      ? risk.stateCode === 'flagged'
      : (typeof risk.state === 'string' && riskStateToCode(risk.state) === 'flagged')
  )
  const isConfirmed = (risk: Record<string, unknown>): boolean => (
    risk.confidenceCode !== undefined
      ? risk.confidenceCode === 'confirmed'
      : (typeof risk.confidence === 'string' && confidenceToCode(risk.confidence) === 'confirmed')
  )
  const flagged = (Array.isArray(risks) ? risks : []).filter((risk): risk is Record<string, unknown> => (
    risk !== null && typeof risk === 'object' && isFlagged(risk as Record<string, unknown>)
  ))
  return flagged.find(isConfirmed) ?? flagged[0] ?? null
}

export function formatEvidenceScopeLabel(raw: string, isEn: boolean, scopeCode?: EvidenceScopeCode): string {
  const norm = raw.replace(/\\/g, '/').replace(/\/+$/g, '')
  if (!isEn) return norm || raw
  const code = scopeCode ?? inferEvidenceScopeCode(norm)
  if (code === 'other' && scopeCode === undefined && norm !== '' && !/[^\x00-\x7f]/.test(norm)) {
    return norm
  }
  return formatEvidenceScopeByCode(code, localeTranslator(true))
}

export function localizeEvidenceLocator(locator: EvidenceLocator | string, t: (key: string) => string): string {
  if (locator && typeof locator === 'object' && typeof locator.kind === 'string') {
    return formatEvidenceLocatorObject(locator, t)
  }
  return typeof locator === 'string' ? locator : ''
}

export function friendlyFileTitle(file: string, kind: string | undefined, isEn: boolean, sourceCode?: SourceCode): string {
  const code = sourceCode ?? inferSourceCodeFromPath(file, kind)
  return formatFriendlySourceByCode(code, file, localeTranslator(isEn))
}

export function parseTableExcerptKvs(excerpt: string): ReadonlyArray<{ readonly key: string; readonly value: string }> {
  const text = String(excerpt ?? '').trim()
  if (!text) return []
  const chunks = text.split(/[;；]\s*/)
  const out: Array<{ key: string; value: string }> = []
  for (const raw of chunks) {
    const piece = raw.trim()
    if (!piece) continue
    const eqIdx = piece.indexOf('=')
    if (eqIdx > 0) {
      const key = piece.slice(0, eqIdx).trim()
      const value = piece.slice(eqIdx + 1).trim()
      if (key) {
        out.push({ key, value: value || '—' })
        continue
      }
    }
    if (out.length > 0) {
      out[out.length - 1]!.value = `${out[out.length - 1]!.value}；${piece}`
    } else {
      out.push({ key: '', value: piece })
    }
  }
  return out
}

export function countPhrase(t: (key: string) => string, count: number, manyKey: string, oneKey: string) {
  return `${count} ${t(count === 1 ? oneKey : manyKey)}`
}

export function evidenceKindKey(item: unknown) {
  const rec = item && typeof item === 'object' ? item as Record<string, unknown> : {}
  const kind = rec.kind
  const verified = rec.verified !== false
  if (kind === 'table') return verified ? 'evidenceKind.table' : 'evidenceKind.tableUnverified'
  if (kind === 'snapshot') return verified ? 'evidenceKind.snapshot' : 'evidenceKind.snapshotUnverified'
  return verified ? 'evidenceKind.documentVerified' : 'evidenceKind.documentUnverified'
}

export function coverageSegments(value: unknown) {
  const rec = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const figures = rec.figures && typeof rec.figures === 'object' ? rec.figures as Record<string, unknown> : {}
  const target = figures.targetCents
  const signed = figures.signedCents
  const high = figures.highConfidenceCents
  if (typeof target !== 'number' || target <= 0 || typeof signed !== 'number' || typeof high !== 'number') return null
  const signedPart = Math.max(0, Math.min(target, signed))
  const likelyPart = Math.max(0, Math.min(target - signedPart, high))
  return {
    target,
    signed: signedPart,
    likely: likelyPart,
    gap: Math.max(0, target - signedPart - likelyPart),
  }
}

export function createUiPrimitives(React: ReactLike) {
  const h = React.createElement

  function Badge({ tone = 'neutral', children, ...rest }: { tone?: string; children?: ClientChild; [key: string]: unknown }) {
    return h('span', { className: 'dbt-tag', 'data-tone': tone, ...rest }, children)
  }

  function ConfidenceBadge({ value, t }: { value: string; t: TranslatorFn }) {
    const item = typeof value === 'string' && value !== ''
      ? CONFIDENCE[Object.hasOwn(CONFIDENCE, value) ? value : confidenceToCode(value)]
      : undefined
    return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
  }

  function HealthBadge({ value, t }: { value: string; t: TranslatorFn }) {
    const item = typeof value === 'string' && value !== ''
      ? HEALTH[Object.hasOwn(HEALTH, value) ? value : healthToCode(value)]
      : undefined
    return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
  }

  function VerdictBadge({ value, t }: { value: string; t: TranslatorFn }) {
    const item = typeof value === 'string' && value !== ''
      ? VERDICT[Object.hasOwn(VERDICT, value) ? value : verdictToCode(value)]
      : undefined
    return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
  }

  function Icon({ name, size = 16 }: { name: string; size?: number }) {
    const paths: Record<string, [string, Record<string, string | number>][]> = {
      book: [
        ['path', { d: 'M10 6.5h15.5A2.5 2.5 0 0 1 28 9v18a2.5 2.5 0 0 1-2.5 2.5H10A2.5 2.5 0 0 1 7.5 27V9A2.5 2.5 0 0 1 10 6.5Z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }],
        ['path', { d: 'M12.5 6.5v23', stroke: 'currentColor', strokeWidth: 1.8 }],
        ['path', { d: 'M16.5 13h7.5M16.5 18h7.5M16.5 23h5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }],
      ],
      lock: [
        ['rect', { x: 8, y: 16, width: 20, height: 15, rx: 3, stroke: 'currentColor', strokeWidth: 2 }],
        ['path', { d: 'M12 16v-4a6 6 0 0 1 12 0v4', stroke: 'currentColor', strokeWidth: 2 }],
      ],
      info: [
        ['circle', { cx: 18, cy: 18, r: 11, stroke: 'currentColor', strokeWidth: 2 }],
        ['path', { d: 'M18 16v8M18 11.5v.5', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }],
      ],
      chevron: [
        ['path', { d: 'm12 14 6 6 6-6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
      ],
      doc: [
        ['path', { d: 'M10 7h10l6 6v17H10z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', fill: 'none' }],
        ['path', { d: 'M20 7v6h6M14 19h10M14 23h7', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', fill: 'none' }],
      ],
      x: [
        ['path', { d: 'm11 11 14 14M25 11 11 25', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }],
      ],
      arrow: [
        ['path', { d: 'M8 18h18M20 12l6 6-6 6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }],
      ],
      calendar: [
        ['rect', { x: 7, y: 9, width: 22, height: 20, rx: 3, stroke: 'currentColor', strokeWidth: 2 }],
        ['path', { d: 'M12 6v6M24 6v6M7 16h22', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }],
      ],
      shield: [
        ['path', { d: 'M18 5 7 9.5V17c0 6.5 4.7 11.7 11 14 6.3-2.3 11-7.5 11-14V9.5L18 5Z', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round', fill: 'none' }],
        ['path', { d: 'm13.5 18 3 3 6-6.5', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
      ],
      refresh: [
        ['path', { d: 'M27 14a9.5 9.5 0 0 0-16.7-2.5L8 14', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }],
        ['path', { d: 'M8 9v5h5', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
        ['path', { d: 'M9 22a9.5 9.5 0 0 0 16.7 2.5L28 22', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }],
        ['path', { d: 'M28 27v-5h-5', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
      ],
      check: [
        ['path', { d: 'm9.5 18.5 5.8 5.8L26.5 12.5', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
      ],
      sidebar: [
        ['rect', { x: 6, y: 8, width: 24, height: 20, rx: 3, stroke: 'currentColor', strokeWidth: 2 }],
        ['path', { d: 'M22 8v20', stroke: 'currentColor', strokeWidth: 2 }],
      ],
      calc: [
        ['rect', { x: 8, y: 6, width: 20, height: 24, rx: 3, stroke: 'currentColor', strokeWidth: 2 }],
        ['path', { d: 'M12 11h12M13 17h3M20 17h3M13 22h3M20 22h3', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }],
      ],
      folder: [
        ['path', { d: 'M6 11a2 2 0 0 1 2-2h7l3 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V11Z', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round', fill: 'none' }],
      ],
      sliders: [
        ['path', { d: 'M7 11h22M7 18h22M7 25h22', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }],
        ['circle', { cx: 14, cy: 11, r: 2.8, fill: 'currentColor' }],
        ['circle', { cx: 23, cy: 18, r: 2.8, fill: 'currentColor' }],
        ['circle', { cx: 16, cy: 25, r: 2.8, fill: 'currentColor' }],
      ],
      scale: [
        ['path', { d: 'M18 7v22M11 29h14M9 12h18', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', fill: 'none' }],
        ['path', { d: 'm9 12-4 9h8l-4-9ZM27 12l-4 9h8l-4-9Z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', fill: 'none' }],
      ],
      minke: [
        ['path', { d: 'M5.5 20.8C8.8 12.2 18.6 10.6 24.8 16.4C26.4 14.3 29.1 12.2 31.4 11.8C30.4 14.4 29.5 16.4 28.4 17.8C29.8 19.3 30.8 21.1 31.2 22.8C28.8 22.4 26.6 21.2 25.1 19.8C20.5 23.6 12.2 24.4 5.5 20.8Z', stroke: '#3B82F6', strokeWidth: 2.1, strokeLinejoin: 'round', strokeLinecap: 'round', fill: 'none' }],
        ['path', { d: 'M13.8 19.6C16.2 17.4 19.0 17.2 20.8 18.5', stroke: '#14B8A6', strokeWidth: 2.2, strokeLinecap: 'round', fill: 'none' }],
        ['circle', { cx: 10.4, cy: 18.3, r: 1.25, fill: '#14B8A6' }],
        ['path', { d: 'M7.5 27.6C13.8 25.8 22.2 25.8 28.5 27.6', stroke: '#14B8A6', strokeWidth: 1.8, strokeLinecap: 'round', fill: 'none' }],
      ],
      plug: [
        ['path', { d: 'M18 30v-6.5M14 12.5V6.5M22 12.5V6.5M25.5 12.5v6a5.5 5.5 0 0 1-5.5 5.5h-4a5.5 5.5 0 0 1-5.5-5.5v-6h15Z', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
      ],
    }
    const children = (paths[name] ?? []).map(([tag, attrs], index) => h(tag, { key: index, ...attrs }))
    return h('svg', {
      className: 'dbt-icon',
      'data-icon': name,
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 36 36',
      fill: 'none',
      'aria-hidden': true,
      focusable: 'false',
    }, children)
  }

  function MinkeBadgeIcon({ size = 34 }: { readonly size?: number }) {
    const gradId = `dbt-minke-badge-${size}`
    return h('svg', {
      className: 'dbt-icon',
      'data-brand': 'minke-badge',
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 36 36',
      fill: 'none',
      'aria-hidden': true,
      focusable: 'false',
    },
      h('defs', null,
        h('linearGradient', { id: gradId, x1: 2, y1: 2, x2: 34, y2: 34, gradientUnits: 'userSpaceOnUse' },
          h('stop', { offset: '0%', stopColor: '#3B82F6' }),
          h('stop', { offset: '62%', stopColor: '#1D4ED8' }),
          h('stop', { offset: '100%', stopColor: '#0F766E' }),
        ),
      ),
      h('rect', { x: 2, y: 2, width: 32, height: 32, rx: 9, fill: `url(#${gradId})` }),
      h('path', { d: 'M7.2 21.8C9.8 13.4 18.4 11.4 24.3 16.2C25.8 14.0 28.2 12.0 30.2 11.5C29.4 14.0 28.6 15.9 27.7 17.3C29.0 18.7 29.8 20.3 30.1 21.8C27.9 21.5 25.9 20.4 24.6 19.2C20.2 23.0 13.1 24.1 7.2 21.8Z', fill: '#FFFFFF' }),
      h('path', { d: 'M14.2 19.6L18.8 17.3', stroke: '#14B8A6', strokeWidth: 2.3, strokeLinecap: 'round' }),
      h('circle', { cx: 11.2, cy: 18.6, r: 1.15, fill: '#1D4ED8' }),
      h('path', { d: 'M8.5 27.2C14.2 25.4 21.8 25.4 27.5 27.2', stroke: '#5EEAD4', strokeWidth: 2, strokeLinecap: 'round' }),
    )
  }

  const Tooltip: PortalTooltipComponent = createPortalTooltip(React)
  return { h, Badge, ConfidenceBadge, HealthBadge, VerdictBadge, Icon, MinkeBadgeIcon, Tooltip }
}

export type UiPrimitives = ReturnType<typeof createUiPrimitives>
