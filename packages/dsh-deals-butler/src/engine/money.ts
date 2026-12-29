/**
 * Exact money and ratio arithmetic. All stored amounts are integer cents, and
 * all stored rates are integer basis points. The only rounding happens at the
 * explicit helpers below (half away from zero).
 */

const MAX_SAFE: bigint = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE: bigint = -MAX_SAFE

type ParseResult = { ok: boolean; reason?: string; value?: number }

function fail(reason: string): ParseResult {
  return { ok: false, reason }
}

function safeBigInt(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} 必须是安全整数`)
  return BigInt(value)
}

function roundedDiv(numerator: bigint, denominator: bigint): bigint {
  const negative = (numerator < 0n) !== (denominator < 0n)
  const n = numerator < 0n ? -numerator : numerator
  const d = denominator < 0n ? -denominator : denominator
  if (d === 0n) throw new Error('不能除以 0')
  const quotient = n / d
  const remainder = n % d
  const rounded = remainder * 2n >= d ? quotient + 1n : quotient
  return negative ? -rounded : rounded
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  const negative = (numerator < 0n) !== (denominator < 0n)
  const n = numerator < 0n ? -numerator : numerator
  const d = denominator < 0n ? -denominator : denominator
  if (d === 0n) throw new Error('不能除以 0')
  const quotient = n / d
  const remainder = n % d
  const rounded = remainder === 0n ? quotient : quotient + 1n
  return negative ? -rounded : rounded
}

/**
 * Strip thousands separators only when they form a valid grouping.
 * Accepts plain digits or 3-digit groups (`1,200,000`), optionally with a
 * fraction and/or exponent. Internal whitespace and malformed groupings such
 * as `1,2,3` / `12,34` are rejected instead of being silently concatenated.
 */
export function normalizeGroupedDecimalText(input: string): string | null {
  const match = /^([+-]?)([0-9]{1,3}(?:[,，][0-9]{3})+|[0-9]+)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/.exec(input)
  if (match === null) return null
  return `${match[1]}${match[2].replace(/[,，]/g, '')}${match[3] ?? ''}${match[4] ?? ''}`
}

function toSafeNumber(value: bigint): ParseResult {
  if (value > MAX_SAFE || value < MIN_SAFE) return { ok: false, reason: '数值超出安全整数范围' }
  return { ok: true, value: Number(value) }
}

function assertSafeResult(value: bigint): number {
  if (value > MAX_SAFE || value < MIN_SAFE) throw new Error('计算结果超出安全整数范围')
  return Number(value)
}

/**
 * Parse a decimal number into an integer scaled by 10^scale. Extra digits are
 * rounded half away from zero. Currency symbols and thousands separators are
 * accepted only when requested; a bare % is accepted for percent fields.
 */
export function parseScaledDecimal(
  value: unknown,
  scale: number,
  options: { readonly currency?: boolean; readonly percent?: boolean } = {},
): ParseResult {
  if (!Number.isInteger(scale) || scale < 0 || scale > 8) return fail('无效的缩放位数')
  if (typeof value !== 'string' && typeof value !== 'number') return fail('不是数字')
  if (typeof value === 'number' && !Number.isFinite(value)) return fail('不是有限数字')
  let input = String(value).trim()
  if (input === '') return fail('空值')

  let sign = 1n
  let hasSign = false
  if (input.startsWith('-')) {
    sign = -1n
    hasSign = true
    input = input.slice(1)
  } else if (input.startsWith('+')) {
    hasSign = true
    input = input.slice(1)
  }
  // BUG-293: only strip currency/percent symbols from valid prefix/suffix positions;
  // reject mid-token or duplicated symbols (e.g. "100元200", "¥100¥200", "1%2%").
  if (options.currency) {
    if (input.startsWith('¥') || input.startsWith('￥')) {
      input = input.slice(1)
      if (!hasSign) {
        if (input.startsWith('-')) {
          sign = -1n
          input = input.slice(1)
        } else if (input.startsWith('+')) {
          input = input.slice(1)
        }
      }
    }
    if (input.endsWith('元')) {
      input = input.slice(0, -1)
    }
    if (/[¥￥元]/.test(input)) return fail('货币符号位置无效')
  }
  if (options.percent) {
    if (input.endsWith('%')) {
      input = input.slice(0, -1)
    }
    if (input.includes('%')) return fail('百分号位置无效')
  }
  input = input.trim()
  if (input === '') return fail('空值')
  if (/\s/.test(input)) return fail('数字中不能含有空白')
  const groupedInput = normalizeGroupedDecimalText(input)
  if (groupedInput === null) return fail('数字分组格式无效')
  input = groupedInput
  const exponent = /^(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(input)
  if (exponent !== null) {
    const exponentValue = Number(exponent[3])
    if (!Number.isInteger(exponentValue) || Math.abs(exponentValue) > 1000) return fail('指数超出范围')
    const whole = exponent[1]
    const fraction = exponent[2] ?? ''
    const digits = `${whole}${fraction}`
    const point = whole.length + exponentValue
    if (point <= 0) input = `0.${'0'.repeat(-point)}${digits}`
    else if (point >= digits.length) input = `${digits}${'0'.repeat(point - digits.length)}`
    else input = `${digits.slice(0, point)}.${digits.slice(point)}`
  }
  if (!/^\d+(?:\.\d+)?$/.test(input)) return fail('无法解析为数字')

  const [whole, fraction = ''] = input.split('.')
  const padded = `${fraction}${'0'.repeat(scale + 1)}`.slice(0, scale + 1)
  const kept = padded.slice(0, scale) || '0'
  const nextDigit = padded[scale] ?? '0'
  let magnitude = BigInt(whole) * 10n ** BigInt(scale) + BigInt(kept)
  if (nextDigit >= '5') magnitude += 1n
  const signed = sign * magnitude
  return toSafeNumber(signed)
}

export function parseMoneyToCents(value: unknown): ParseResult {
  return parseScaledDecimal(value, 2, { currency: true })
}

export function parsePercentToBps(value: unknown): ParseResult {
  return parseScaledDecimal(value, 2, { percent: true })
}

export function parseDecimalHundredths(value: unknown): ParseResult {
  return parseScaledDecimal(value, 2)
}

/** Parse a strict integer, optionally bounded. */
export function parseInteger(
  value: unknown,
  options: { readonly min?: number; readonly max?: number } = {},
): ParseResult {
  if (typeof value !== 'string' && typeof value !== 'number') return fail('不是整数')
  if (typeof value === 'number' && !Number.isFinite(value)) return fail('不是有限数字')
  const rawInput = String(value).trim()
  if (rawInput === '' || /\s/.test(rawInput)) return fail('不是整数')
  const input = normalizeGroupedDecimalText(rawInput)
  if (input === null || !/^[+-]?\d+$/.test(input)) return fail('不是整数')
  const number = Number(input)
  if (!Number.isSafeInteger(number)) return fail('整数超出安全范围')
  if (options.min !== undefined && number < options.min) return fail(`必须不小于 ${options.min}`)
  if (options.max !== undefined && number > options.max) return fail(`必须不大于 ${options.max}`)
  return { ok: true, value: number }
}

/** Compute `value * numerator / denominator`, rounded half away from zero. */
export function mulDivRound(value: number, numerator: number, denominator: number): number {
  const n = safeBigInt(value, 'value') * safeBigInt(numerator, 'numerator')
  const d = safeBigInt(denominator, 'denominator')
  return assertSafeResult(roundedDiv(n, d))
}

/** Compute `value * numerator / denominator`, rounded up. */
export function mulDivCeil(value: number, numerator: number, denominator: number): number {
  const n = safeBigInt(value, 'value') * safeBigInt(numerator, 'numerator')
  const d = safeBigInt(denominator, 'denominator')
  return assertSafeResult(ceilDiv(n, d))
}

/** Integer division rounded half away from zero. */
export function divRound(numerator: number, denominator: number): number {
  return assertSafeResult(roundedDiv(safeBigInt(numerator, 'numerator'), safeBigInt(denominator, 'denominator')))
}

/** Integer division rounded up. */
export function divCeil(numerator: number, denominator: number): number {
  return assertSafeResult(ceilDiv(safeBigInt(numerator, 'numerator'), safeBigInt(denominator, 'denominator')))
}

export function medianInteger(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle]
  // BUG-256: use BigInt addition so valid safe integers near MAX_SAFE_INTEGER never overflow.
  const sum = safeBigInt(sorted[middle - 1], 'values[middle - 1]') + safeBigInt(sorted[middle], 'values[middle]')
  return assertSafeResult(roundedDiv(sum, 2n))
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function toOptionalBigInt(value: bigint | number | null | undefined): bigint | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return null
    return BigInt(value)
  }
  return value
}

/** Format cents as CNY using pure BigInt math; keeps `-¥` on negative sub-yuan values and `—` for null. */
export function formatCentsBig(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  const val = toOptionalBigInt(cents)
  if (val === null) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const yuan = abs / 100n
  const fen = abs % 100n
  const tail = alwaysDecimals || fen !== 0n ? `.${fen.toString().padStart(2, '0')}` : ''
  return `${negative ? '-' : ''}¥${groupThousands(yuan.toString())}${tail}`
}

export function formatSignedCentsBig(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  const val = toOptionalBigInt(cents)
  if (val === null) return '—'
  if (val === 0n) return formatCentsBig(0n, alwaysDecimals)
  return val > 0n ? `+${formatCentsBig(val, alwaysDecimals)}` : formatCentsBig(val, alwaysDecimals)
}

export function formatWanFromCents(cents: bigint | number | null | undefined): string {
  const val = toOptionalBigInt(cents)
  if (val === null) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const hundredthsWan = roundedDiv(abs * 100n, 1_000_000n)
  const whole = hundredthsWan / 100n
  const frac = hundredthsWan % 100n
  const tail = frac === 0n ? '' : `.${frac.toString().padStart(2, '0')}`.replace(/0$/, '')
  return `${negative ? '-' : ''}${groupThousands(whole.toString())}${tail} 万`
}

export function formatBpsBig(bps: bigint | number | null | undefined): string {
  const val = toOptionalBigInt(bps)
  if (val === null) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const whole = abs / 100n
  const frac = abs % 100n
  return `${negative ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}%`
}

export function formatSignedBpsBig(bps: bigint | number | null | undefined): string {
  const val = toOptionalBigInt(bps)
  if (val === null) return '—'
  return val > 0n ? `+${formatBpsBig(val)}` : formatBpsBig(val)
}

export function formatHundredthsBig(hundredths: bigint | number | null | undefined): string {
  const val = toOptionalBigInt(hundredths)
  if (val === null) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const whole = abs / 100n
  const frac = abs % 100n
  return `${negative ? '-' : ''}${groupThousands(whole.toString())}${frac === 0n ? '' : `.${frac.toString().padStart(2, '0')}`}`
}

export function formatPersonDays(hundredths: number | null | undefined): string {
  return formatHundredthsBig(hundredths)
}

/** Exact integer bps → editable percent input string (e.g. 6250 -> '62.5', 6000 -> '60'). */
export function formatBpsAsPercentInput(bps: number | null | undefined): string {
  const val = toOptionalBigInt(bps)
  if (val === null) return '0'
  const negative = val < 0n
  const abs = negative ? -val : val
  const whole = abs / 100n
  const frac = abs % 100n
  if (frac === 0n) return `${negative ? '-' : ''}${whole.toString()}`
  return `${negative ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0').replace(/0$/, '')}`
}

/**
 * Format cents as CNY. Whole-yuan values omit the decimal tail; values with
 * fen keep two decimals.
 */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new Error('金额必须是安全整数分')
  return formatCentsBig(BigInt(cents), false)
}

/** Format basis points as a percentage with two decimals. */
export function formatBps(bps: number): string {
  if (!Number.isSafeInteger(bps)) throw new Error('比例必须是安全整数基点')
  return formatBpsBig(BigInt(bps))
}

/** Render a natural-unit decimal (hundredths) without float artifacts. */
export function formatHundredths(hundredths: number): string {
  if (!Number.isSafeInteger(hundredths)) throw new Error('小数必须是安全整数')
  return formatHundredthsBig(BigInt(hundredths))
}

export { roundedDiv, ceilDiv }
