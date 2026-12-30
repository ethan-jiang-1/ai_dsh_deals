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

function parseIpv6Hextets(raw: string): readonly number[] | null {
  const withoutZone = raw.split('%')[0] ?? ''
  if (!withoutZone.includes(':')) return null
  const halves = withoutZone.split('::')
  if (halves.length > 2) return null

  const parseGroups = (part: string): number[] | null => {
    if (part === '') return []
    const tokens = part.split(':')
    const out: number[] = []
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i]!
      if (tok.includes('.')) {
        // Dotted IPv4 tail is valid only as the final group of an IPv6 address.
        if (i !== tokens.length - 1) return null
        const octets = tok.split('.')
        if (octets.length !== 4) return null
        const parsed: number[] = []
        for (const o of octets) {
          if (!/^\d{1,3}$/.test(o)) return null
          const n = Number.parseInt(o, 10)
          if (!Number.isInteger(n) || n < 0 || n > 255) return null
          parsed.push(n)
        }
        out.push((parsed[0]! << 8) | parsed[1]!, (parsed[2]! << 8) | parsed[3]!)
        continue
      }
      if (!/^[0-9a-f]{1,4}$/i.test(tok)) return null
      out.push(Number.parseInt(tok, 16))
    }
    return out
  }

  const left = parseGroups(halves[0]!)
  if (left === null) return null
  if (halves.length === 1) {
    return left.length === 8 ? left : null
  }
  const right = parseGroups(halves[1]!)
  if (right === null) return null
  const missing = 8 - left.length - right.length
  if (missing < 1) return null
  return [...left, ...Array<number>(missing).fill(0), ...right]
}

function ipv4MappedOctets(hextets: readonly number[]): readonly [number, number, number, number] | null {
  if (hextets.length !== 8) return null
  if (hextets[0] !== 0 || hextets[1] !== 0 || hextets[2] !== 0 || hextets[3] !== 0 || hextets[4] !== 0 || hextets[5] !== 0xffff) {
    return null
  }
  const hi = hextets[6]!
  const lo = hextets[7]!
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]
}

/** Detect link-local / cloud-metadata / ULA / unspecified hosts (IPv4, IPv6, IPv4-mapped IPv6). */
export function isBlockedSsrfHost(rawHostname: string): boolean {
  const host = String(rawHostname ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (host === '') return true
  if (host === '0.0.0.0' || host.startsWith('169.254.') || host === '100.100.100.200' || host.startsWith('0.')) return true
  const v6 = parseIpv6Hextets(host)
  if (v6 !== null) {
    // Unspecified ::/128
    if (v6.every((h) => h === 0)) return true
    // Link-local fe80::/10 and ULA fc00::/7 (covers AWS IPv6 IMDS fd00:ec2::254)
    if ((v6[0]! & 0xffc0) === 0xfe80 || (v6[0]! & 0xfe00) === 0xfc00) return true
    const mapped = ipv4MappedOctets(v6)
    if (mapped !== null) {
      const [o1, o2, o3, o4] = mapped
      if (o1 === 0 || (o1 === 169 && o2 === 254) || (o1 === 100 && o2 === 100 && o3 === 100 && o4 === 200)) return true
    }
  }
  // Cloud metadata hostnames (trailing dots already stripped above)
  if (host === 'metadata.google.internal' || host === 'metadata.goog' || host === 'instance-data') return true
  return false
}

export function isLoopbackHost(rawHostname: string): boolean {
  const host = String(rawHostname ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (host === 'localhost') return true
  if (/^127(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(host)) return true
  const v6 = parseIpv6Hextets(host)
  if (v6 !== null) {
    if (v6[0] === 0 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0 && v6[6] === 0 && v6[7] === 1) {
      return true
    }
    const mapped = ipv4MappedOctets(v6)
    if (mapped !== null && mapped[0] === 127) return true
  }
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
