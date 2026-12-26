/**
 * Zero-dependency, browser-safe boundary primitives shared across engine, host,
 * client, and tools:
 * - Prototype-pollution-safe null-prototype dictionaries (`createNullProtoDict`)
 * - Secret-redacting error constructors reusing `detectPlaintextSecret` from `guard-policy.ts`
 * - Nullable finite-number descending comparator (`compareNullableNumericDesc`)
 */
import { detectPlaintextSecret } from './guard-policy.ts'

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

export function redactErrorText(message: string, rawValues?: readonly unknown[]): string {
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
  return out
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
