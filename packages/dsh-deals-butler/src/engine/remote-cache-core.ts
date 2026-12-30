/**
 * Browser-safe, zero-dependency leaf contract for remote cache paths,
 * frontmatter parsing, UTF-8 byte truncation, and SSRF host filtering.
 *
 * Deliberately imports zero Node built-ins and zero `ledger/` modules so both
 * `ledger/lib/signature.ts` and `remote-cache.ts` (plus browser client code)
 * share one acyclic source of truth.
 */
import { stripYamlInlineComment } from './values.ts'

export const REMOTE_CACHE_L0_DIR = '缓存/L0'
export const REMOTE_CACHE_L1_DIR = '缓存/L1'
export const REMOTE_CACHE_L0_TABLE = '缓存/L0/商机表.csv'
export const REMOTE_CACHE_L0_META = '缓存/L0/来源元数据.json'

export const REMOTE_CACHE_L0_FILES = Object.freeze({
  opportunities: '缓存/L0/商机表.csv',
  contracts: '缓存/L0/合同.csv',
  receivables: '缓存/L0/回款计划.csv',
  quotes: '缓存/L0/报价单.csv',
} as const)

export type RemoteCacheDomain = keyof typeof REMOTE_CACHE_L0_FILES

export const REMOTE_CACHE_L0_DOMAIN_BY_FILE: Readonly<Record<string, RemoteCacheDomain>> = Object.freeze({
  '缓存/L0/商机表.csv': 'opportunities',
  '缓存/L0/合同.csv': 'contracts',
  '缓存/L0/回款计划.csv': 'receivables',
  '缓存/L0/报价单.csv': 'quotes',
})

export const MAX_REMOTE_CACHE_FILE_BYTES = 2 * 1024 * 1024
export const MAX_REMOTE_EVIDENCE_BYTES = 32 * 1024

export interface RemoteProvenanceHeader {
  readonly providerLabel: string
  readonly fetchedAt: string
  readonly sourceUri?: string
  readonly cacheTag?: string
  readonly readOnlyVerified: boolean
  readonly untrustedExternal: true
  readonly truncated?: boolean
}

export function parseReadOnlyVerified(value: unknown): boolean {
  if (value === true) return true
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return normalized === 'true' || normalized === 'yes' || normalized === '是'
  }
  return false
}

/** Detect link-local / cloud-metadata / ULA / unspecified hosts (IPv4, IPv6, IPv4-mapped IPv6). */
export function isBlockedSsrfHost(rawHostname: string): boolean {
  const host = String(rawHostname ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (host === '') return true
  if (host === '0.0.0.0' || host === '::' || host === '0:0:0:0:0:0:0:0') return true
  if (host.startsWith('169.254.') || host === '100.100.100.200') return true
  if (host.startsWith('0.')) return true
  // Link-local IPv6 fe80::/10 (fe80..febf) and ULA fc00::/7 (covers AWS IPv6 IMDS fd00:ec2::254)
  if (/^fe[89ab][0-9a-f]:/i.test(host) || /^fe[89ab][0-9a-f]$/i.test(host)) return true
  if (/^f[cd][0-9a-f]{2}:/i.test(host) || /^f[cd][0-9a-f]{2}$/i.test(host)) return true
  // IPv4-mapped IPv6 (dotted or WHATWG URL canonical hex form ::ffff:hi:lo)
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice('::ffff:'.length)
    if (mapped.startsWith('169.254.') || mapped === '100.100.100.200' || mapped === '0.0.0.0' || mapped.startsWith('0.')) return true
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped)
    if (hexMatch) {
      const hi = Number.parseInt(hexMatch[1]!, 16)
      const lo = Number.parseInt(hexMatch[2]!, 16)
      const o1 = (hi >> 8) & 0xff
      const o2 = hi & 0xff
      const o3 = (lo >> 8) & 0xff
      const o4 = lo & 0xff
      if (o1 === 0 || (o1 === 169 && o2 === 254) || (o1 === 100 && o2 === 100 && o3 === 100 && o4 === 200)) return true
    }
  }
  // Cloud metadata hostnames (trailing dots already stripped above)
  if (host === 'metadata.google.internal' || host === 'metadata.goog' || host === 'instance-data') return true
  return false
}

export function isLoopbackHost(rawHostname: string): boolean {
  const host = String(rawHostname ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (host === 'localhost' || host === '::1' || host === '0:0:0:0:0:0:0:1') return true
  if (/^127(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(host)) return true
  return false
}

export function sanitizeSourceUri(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    if (parsed.username !== '' || parsed.password !== '') return undefined
    if (isBlockedSsrfHost(parsed.hostname)) return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!
    bytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4
    i += cp > 0xffff ? 2 : 1
  }
  return bytes
}

/** Deterministic UTF-8 byte truncation that never splits a surrogate pair or multi-byte code point. */
export function truncateUtf8Bytes(text: string, maxBytes = MAX_REMOTE_EVIDENCE_BYTES): { text: string; truncated: boolean } {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n')
  if (utf8ByteLength(normalized) <= maxBytes) {
    return { text: normalized, truncated: false }
  }
  let used = 0
  let end = 0
  for (let i = 0; i < normalized.length;) {
    const cp = normalized.codePointAt(i)!
    const step = cp > 0xffff ? 2 : 1
    const bytes = cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4
    if (used + bytes > maxBytes) break
    used += bytes
    i += step
    end = i
  }
  return { text: normalized.slice(0, end), truncated: true }
}

export function parseRemoteFrontmatter(rawText: string): { data: Record<string, string>; body: string } {
  const normalized = String(rawText ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0]?.trim() !== '---') return { data: Object.create(null) as Record<string, string>, body: normalized }
  const end = lines.findIndex((line, idx) => idx > 0 && line.trim() === '---')
  if (end === -1) return { data: Object.create(null) as Record<string, string>, body: normalized }
  const data: Record<string, string> = Object.create(null)
  for (let i = 1; i < end; i += 1) {
    const line = lines[i].trim()
    if (line === '' || line.startsWith('#')) continue
    const colon = line.indexOf(':')
    if (colon === -1) continue
    const key = line.slice(0, colon).trim()
    const rawVal = stripYamlInlineComment(line.slice(colon + 1).trim())
    let value = rawVal
    if (rawVal.startsWith('"') && rawVal.endsWith('"') && rawVal.length >= 2) {
      try {
        const unescaped: unknown = JSON.parse(rawVal)
        value = typeof unescaped === 'string' ? unescaped : rawVal.slice(1, -1)
      } catch {
        value = rawVal.slice(1, -1)
      }
    } else if (rawVal.startsWith("'") && rawVal.endsWith("'") && rawVal.length >= 2) {
      value = rawVal.slice(1, -1)
    }
    if (key !== '' && key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
      data[key] = value
    }
  }
  return { data, body: lines.slice(end + 1).join('\n').trim() }
}
