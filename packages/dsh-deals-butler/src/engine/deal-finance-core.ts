/**
 * Shared zero-dependency BigInt financial primitives & input guards for all V6.1
 * deal archetypes. Runs identically in Node Host and Browser Client bundles.
 */
import {
  ceilDivBig,
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  formatWanFromCents,
  mulDivRoundBig,
  roundedDivBig,
} from './quote-core.ts'

export {
  ceilDivBig,
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  formatWanFromCents,
  mulDivRoundBig,
  roundedDivBig,
}

export const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
export const MIN_SAFE_BIG = BigInt(Number.MIN_SAFE_INTEGER)

export function safeBigToNumber(value: bigint): number | null {
  if (value > MAX_SAFE_BIG || value < MIN_SAFE_BIG) return null
  return Number(value)
}

export function assertSafeInt(
  value: unknown,
  field: string,
  bounds: { min: number; max: number },
): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${field} 必须是安全整数`)
  }
  if (value < bounds.min || value > bounds.max) {
    throw new Error(`${field} 超出允许范围 [${bounds.min}, ${bounds.max}]`)
  }
  return value
}

export function assertBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${field} 必须是布尔值`)
  }
  return value
}

export function stripVatBig(
  grossCents: bigint,
  vatRateBps: bigint,
): { exVatCents: bigint; vatCents: bigint } {
  if (vatRateBps < 0n || vatRateBps > 5000n) {
    throw new Error(`vatRateBps 超出允许范围 [0, 5000]`)
  }
  const exVatCents = roundedDivBig(grossCents * 10000n, 10000n + vatRateBps)
  return { exVatCents, vatCents: grossCents - exVatCents }
}

export function vatSurchargeBig(netVatCents: bigint, surchargeRateBps: bigint): bigint {
  if (netVatCents <= 0n || surchargeRateBps <= 0n) return 0n
  return mulDivRoundBig(netVatCents, surchargeRateBps, 10000n)
}

export function capitalCostBig(
  principalCents: bigint,
  annualRateBps: bigint,
  days: bigint,
): bigint {
  if (principalCents <= 0n || annualRateBps <= 0n || days <= 0n) return 0n
  return mulDivRoundBig(principalCents * annualRateBps, days, 365n * 10000n)
}

export function marginBpsBig(profitCents: bigint, revExVatCents: bigint): bigint | null {
  if (revExVatCents <= 0n) return null
  return roundedDivBig(profitCents * 10000n, revExVatCents)
}

export function formatTenthsMonths(tenths: bigint | number | null): string {
  if (tenths === null || tenths === undefined) return '—'
  const v = typeof tenths === 'bigint' ? tenths : BigInt(Math.round(tenths))
  if (v < 0n) return '0'
  const whole = v / 10n
  const rem = v % 10n
  return rem === 0n ? whole.toString() : `${whole.toString()}.${rem.toString()}`
}

export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code <= 0x7f) {
      bytes += 1
    } else if (code <= 0x7ff) {
      bytes += 2
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4
        i++
      } else {
        bytes += 3
      }
    } else {
      bytes += 3
    }
  }
  return bytes
}
