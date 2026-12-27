/**
 * Date-only helpers. Business dates are YYYY-MM-DD strings; comparisons use
 * UTC midnight so host time zones cannot move a date into another quarter.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

/**
 * UTC midnight without Date.UTC's special handling of years 0..99 (which maps
 * them to 1900..1999).
 */
function utcMidnight(year: number, monthIndex: number, day: number): number {
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, monthIndex, day)
  return date.getTime()
}

/** Parse an ISO YYYY-MM-DD date string to UTC midnight epoch milliseconds, or null when invalid. */
export function parseIsoDate(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const match = DATE_RE.exec(value.trim())
  if (match === null) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = utcMidnight(year, month - 1, day)
  const date = new Date(ms)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return ms
}

/** Format a `Date` as local `YYYY-MM-DD`. */
export function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Today's local `YYYY-MM-DD` date. */
export function todayIso() {
  return formatLocalDate(new Date())
}

/**
 * Normalize a caller-supplied `asOf` date. An omitted value means today in the
 * host time zone; an invalid explicit value is an argument error.
 */
export function normalizeAsOf(value: unknown): string {
  if (value === undefined || value === null) return todayIso()
  if (typeof value !== 'string' || parseIsoDate(value) === null) {
    throw new Error('asOf 必须是有效的 YYYY-MM-DD 日期')
  }
  return value.trim()
}

/** Parse a quarter label such as `2026Q4` into UTC start/end bounds. */
export function parseQuarter(label: unknown): { label: string; startMs: number; endMs: number } {
  if (typeof label !== 'string') throw new Error('季度格式必须是 YYYYQ1..YYYYQ4')
  const match = /^(\d{4})Q([1-4])$/.exec(label.trim())
  if (match === null) throw new Error('季度格式必须是 YYYYQ1..YYYYQ4')
  const year = Number(match[1])
  const quarter = Number(match[2])
  return {
    label: `${String(year).padStart(4, '0')}Q${quarter}`,
    startMs: utcMidnight(year, (quarter - 1) * 3, 1),
    endMs: utcMidnight(year, quarter * 3, 1),
  }
}

/** Derive UTC quarter bounds from epoch milliseconds. */
export function quarterOfMs(ms: number): { label: string; startMs: number; endMs: number } {
  const date = new Date(ms)
  const year = date.getUTCFullYear()
  const quarter = Math.floor(date.getUTCMonth() / 3) + 1
  return parseQuarter(`${String(year).padStart(4, '0')}Q${quarter}`)
}

/** Derive the quarter bounds containing an ISO YYYY-MM-DD date. */
export function quarterOfDate(isoDate: unknown): { label: string; startMs: number; endMs: number } {
  const ms = parseIsoDate(isoDate)
  if (ms === null) throw new Error('无效日期，无法计算季度')
  return quarterOfMs(ms)
}

export function isInQuarter(ms: number, quarter: { readonly startMs: number; readonly endMs: number }): boolean {
  return ms >= quarter.startMs && ms < quarter.endMs
}

/** Whole days from earlier to later; negative when later is before earlier. */
export function daysBetween(earlierIso: unknown, laterIso: unknown): number | null {
  const earlier = parseIsoDate(earlierIso)
  const later = parseIsoDate(laterIso)
  if (earlier === null || later === null) return null
  return Math.floor((later - earlier) / DAY_MS)
}

/** Compare two ISO YYYY-MM-DD dates; returns -1, 0, 1, or null when either input is invalid. */
export function compareIsoDates(left: unknown, right: unknown): number | null {
  const l = parseIsoDate(left)
  const r = parseIsoDate(right)
  if (l === null || r === null) return null
  return l === r ? 0 : l < r ? -1 : 1
}

export { DAY_MS }
