/**
 * Zero-dependency, browser-safe boundary parsing and branded domain types.
 *
 * Eliminates raw `any` / unvalidated primitives at engine, host, and client edges:
 * - Branded integer money (`Cents`) and basis-point (`Bps`) types
 * - Branded calendar-verified ISO date (`IsoDateString`)
 * - Prototype-pollution-safe null-prototype dictionaries (`createNullProtoDict`)
 * - Secret-redacting error constructor reusing `detectPlaintextSecret` from `guard-policy.ts`
 */
import { detectPlaintextSecret } from './guard-policy.ts'

declare const centsBrand: unique symbol
declare const bpsBrand: unique symbol
declare const isoDateBrand: unique symbol
declare const confinedPathBrand: unique symbol
declare const safeErrorTextBrand: unique symbol

export type Cents = number & { readonly [centsBrand]: true }
export type Bps = number & { readonly [bpsBrand]: true }
export type IsoDateString = string & { readonly [isoDateBrand]: true }
export type ConfinedPath = string & { readonly [confinedPathBrand]: true }
export type SafeErrorText = string & { readonly [safeErrorTextBrand]: true }

export interface IntBounds {
  readonly min?: number
  readonly max?: number
}

const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function parseSafeInt(raw: unknown, label = 'value', bounds?: IntBounds): number {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw)) {
    throw new Error(`${label} 必须是安全整数`)
  }
  if (bounds?.min !== undefined && raw < bounds.min) {
    throw new Error(`${label} 不能小于 ${bounds.min}`)
  }
  if (bounds?.max !== undefined && raw > bounds.max) {
    throw new Error(`${label} 不能大于 ${bounds.max}`)
  }
  return raw === 0 ? 0 : raw
}

export function parseCents(raw: unknown, bounds?: IntBounds): Cents {
  return parseSafeInt(raw, 'cents', bounds) as Cents
}

export function asCents(value: number): Cents {
  return parseCents(value)
}

export function parseBps(raw: unknown, bounds?: IntBounds): Bps {
  return parseSafeInt(raw, 'bps', bounds) as Bps
}

export function asBps(value: number): Bps {
  return parseBps(value)
}

export function parseStrictEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  label = 'value',
): T {
  if (typeof raw !== 'string' || !allowed.includes(raw as T)) {
    throw new Error(`${label} 必须是允许的枚举值之一（${allowed.join(' | ')}）`)
  }
  return raw as T
}

export function parseIsoDateBoundary(raw: unknown, label = 'date'): IsoDateString {
  if (typeof raw !== 'string') {
    throw new Error(`${label} 必须是 YYYY-MM-DD 字符串`)
  }
  const match = ISO_DATE_ONLY_RE.exec(raw)
  if (match === null) {
    throw new Error(`${label} 必须是合法的 YYYY-MM-DD 日期`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1) {
    throw new Error(`${label} 年份必须 >= 1`)
  }
  const dt = new Date(0)
  dt.setUTCHours(0, 0, 0, 0)
  dt.setUTCFullYear(year, month - 1, day)
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    throw new Error(`${label} 不是有效的日历日期`)
  }
  return raw as IsoDateString
}

export function createNullProtoDict<V = unknown>(): Record<string, V> {
  return Object.create(null) as Record<string, V>
}

export function hasDictEntry(dict: object, key: string): boolean {
  return Object.hasOwn(dict, key)
}

export function getDictEntry<V>(dict: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.hasOwn(dict, key) ? dict[key] : undefined
}

export function setDictEntry<V>(dict: Record<string, V>, key: string, value: V): void {
  Object.defineProperty(dict, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  })
}

export function redactErrorText(message: string, rawValues?: readonly unknown[]): SafeErrorText {
  let out = String(message ?? '')
  // Pattern-redact full secret tokens first so shorter prefixes in rawValues never clip tails.
  if (detectPlaintextSecret(out)) {
    out = out
      .replace(/(?:sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gh[ousr]_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{8,})/g, '[REDACTED_SECRET]')
      .replace(/\bBearer\s+[A-Za-z0-9._+/=-]{16,}/gi, 'Bearer [REDACTED_SECRET]')
      .replace(/([?&](?:api[_-]?key|token|access[_-]?token|secret|client[_-]?secret|password|key)=)[^&\s#]+/gi, '$1[REDACTED_SECRET]')
  }
  if (rawValues) {
    for (const val of rawValues) {
      if (typeof val === 'string' && val.length > 0 && detectPlaintextSecret(val)) {
        out = out.replaceAll(val, '[REDACTED_SECRET]')
      }
    }
  }
  if (detectPlaintextSecret(out)) {
    out = '[REDACTED_SECRET]'
  }
  return out as SafeErrorText
}

export function createSafeError(message: string, rawValues?: readonly unknown[]): Error {
  return new Error(redactErrorText(message, rawValues))
}

/**
 * Descending comparator for nullable numeric values (e.g. cents/bps).
 * Finite numbers always sort before missing/null/undefined/NaN entries so
 * negative values never sink beneath absent rows.
 */
export function compareNullableNumericDesc(
  a: number | null | undefined,
  b: number | null | undefined,
): number {
  const aValid = typeof a === 'number' && Number.isFinite(a)
  const bValid = typeof b === 'number' && Number.isFinite(b)
  if (aValid && bValid) return b - a
  if (aValid) return -1
  if (bValid) return 1
  return 0
}
