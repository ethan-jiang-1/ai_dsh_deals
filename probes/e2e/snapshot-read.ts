/**
 * Shared read-only adapters for e2e snapshot payloads.
 *
 * The snapshot's `sources` is `{ read, skipped }` (DATA-CONTRACT). The V10
 * runner spread it as an array and `US-V8-11` died on
 * "((intermediate value) ?? []) is not iterable" for two releases.
 * Every e2e snapshot source read goes through here so the shape lives in one
 * place; a non-array `read` is a hard error instead of a silent [].
 */

export interface E2eSnapshotSource {
  readonly file?: string
  readonly sheet?: string
  readonly kind?: string
  readonly reason?: string
}

export interface E2eSnapshotSources {
  readonly read: readonly E2eSnapshotSource[]
  readonly skipped: readonly E2eSnapshotSource[]
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function sourceRows(value: unknown): readonly E2eSnapshotSource[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('snapshot sources.read / skipped 必须是数组')
  return value.filter((item): item is E2eSnapshotSource => recordOf(item) !== null)
}

export function readSnapshotSources(section: unknown): E2eSnapshotSources {
  const root = recordOf(section)
  const sources = root === null ? undefined : root.sources
  if (sources === undefined || sources === null) return { read: [], skipped: [] }
  if (Array.isArray(sources)) {
    throw new Error('snapshot sources 形状漂移：期望 {read, skipped}，收到数组')
  }
  const grouped = recordOf(sources)
  if (grouped === null) throw new Error('snapshot sources 必须是 {read, skipped} 对象')
  return { read: sourceRows(grouped.read), skipped: sourceRows(grouped.skipped) }
}

/**
 * Every string carried by the snapshot payload (provider labels, file names,
 * deal names, …) so boss-jargon gates can mask DATA the same way the CJK
 * oracle does. Static chrome text is never in this list.
 */
/**
 * Data values that the boss view actually renders from snapshot metadata
 * (today: remoteCache provider labels). Chrome jargon is judged against the
 * occurrence count of these, not every string in the payload: unrelated
 * payload strings must not excuse a chrome leak.
 */
export function snapshotJargonDataStrings(payload: unknown): readonly string[] {
  const root = recordOf(payload)
  const remote = root === null ? null : recordOf(root.remoteCache)
  if (remote === null || !Array.isArray(remote.sources)) return []
  const out = new Set<string>()
  for (const raw of remote.sources) {
    const source = recordOf(raw)
    if (source === null) continue
    if (typeof source.providerLabel === 'string' && source.providerLabel.trim() !== '') out.add(source.providerLabel.trim())
  }
  return [...out]
}

function occurrences(haystack: string, needle: string): number {
  let count = 0
  let from = 0
  while (needle.length > 0) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) break
    count += 1
    from = at + needle.length
  }
  return count
}

/**
 * Boss-jargon leaks in chrome text after accounting for DATA occurrences.
 * We compare occurrence counts instead of deleting data strings, so a data
 * value equal to a banned term cannot silently hide a chrome leak.
 */
export function snapshotJargonLeaks(text: string, payload: unknown, banned: readonly string[]): readonly string[] {
  const dataText = snapshotJargonDataStrings(payload).join('\n')
  return banned.filter((term) => term.length > 0 && occurrences(text, term) > occurrences(dataText, term))
}
