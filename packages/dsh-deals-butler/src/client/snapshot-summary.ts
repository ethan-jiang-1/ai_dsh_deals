/**
 * Single snapshot provenance & unknowns aggregator shared by `DataDrawer` and
 * `LineageCardView` (L1 fix for `v8-cross-module-seam-drift`, BUG-448).
 *
 * Browser-safe: zero `node:*` imports, zero top-level `react` imports, zero `any`.
 * Combines legacy V1 sections (`overview`, `health`, `quotes`) WITH V8
 * `dealBoard.unknowns` and contract-level L1 document evidences so no unknown
 * or contract document is silently hidden from provenance drawers.
 */

export interface SnapshotSourceEntry {
  readonly kind?: string
  readonly file: string
  readonly origin?: string
  readonly sourceType?: string
  readonly format?: string
  readonly sheet?: string
  readonly rows?: number
  readonly reason?: string
  readonly warnings?: readonly string[]
}

export interface SnapshotUnknownEntry {
  readonly item: string
  readonly reason: string
  readonly needed?: string
}

export interface SnapshotRulesSourceEntry {
  readonly file: string
  readonly status?: string
  readonly reason?: string
  readonly overlayApplied?: boolean
}

export interface SnapshotSectionLike {
  readonly sources?: {
    readonly read?: readonly SnapshotSourceEntry[]
    readonly skipped?: readonly SnapshotSourceEntry[]
  }
  readonly unknowns?: readonly SnapshotUnknownEntry[]
  readonly assumptions?: readonly string[]
  readonly rulesSource?: SnapshotRulesSourceEntry | null
}

export interface SnapshotSummaryInput {
  readonly overview?: SnapshotSectionLike | null
  readonly health?: SnapshotSectionLike | null
  readonly quotes?: SnapshotSectionLike | null
  readonly dealBoard?: {
    readonly unknowns?: readonly SnapshotUnknownEntry[]
    readonly deals?: readonly {
      readonly evidences?: readonly SnapshotSourceEntry[]
    }[]
  } | null
}

export interface CollectedSnapshotSources {
  readonly read: readonly SnapshotSourceEntry[]
  readonly skipped: readonly SnapshotSourceEntry[]
  readonly tables: readonly SnapshotSourceEntry[]
  readonly docs: readonly SnapshotSourceEntry[]
  readonly snapshots: readonly SnapshotSourceEntry[]
}

export interface UnknownGroup {
  readonly label: string
  readonly items: readonly SnapshotUnknownEntry[]
}

function addReadSource(
  item: SnapshotSourceEntry,
  read: Map<string, SnapshotSourceEntry>,
  tables: Map<string, SnapshotSourceEntry>,
  docs: Map<string, SnapshotSourceEntry>,
  snapshots: Map<string, SnapshotSourceEntry>,
): void {
  if (!item || typeof item.file !== 'string' || item.file === '') return
  const key = `${item.kind ?? ''}|${item.file}`
  if (!read.has(key)) read.set(key, item)
  if (item.kind === 'table' && !tables.has(key)) tables.set(key, item)
  else if (item.kind === 'document' && !docs.has(key)) docs.set(key, item)
  else if (item.kind === 'snapshot' && !snapshots.has(key)) snapshots.set(key, item)
}

export function collectSnapshotSources(data: SnapshotSummaryInput | null | undefined): CollectedSnapshotSources {
  const read = new Map<string, SnapshotSourceEntry>()
  const skipped = new Map<string, SnapshotSourceEntry>()
  const tables = new Map<string, SnapshotSourceEntry>()
  const docs = new Map<string, SnapshotSourceEntry>()
  const snapshots = new Map<string, SnapshotSourceEntry>()

  for (const part of [data?.overview, data?.health, data?.quotes]) {
    for (const item of part?.sources?.read ?? []) {
      addReadSource(item, read, tables, docs, snapshots)
    }
    for (const item of part?.sources?.skipped ?? []) {
      if (!item || typeof item.file !== 'string') continue
      const key = `${item.kind ?? ''}|${item.file}|${item.reason ?? ''}`
      if (!skipped.has(key)) skipped.set(key, item)
    }
  }

  // Merge contract-level L1 documents attached on dealBoard deals (even if absent from V1 sections).
  for (const deal of data?.dealBoard?.deals ?? []) {
    for (const ev of deal?.evidences ?? []) {
      if (ev && ev.kind === 'document' && ev.origin === 'l1') {
        addReadSource(ev, read, tables, docs, snapshots)
      }
    }
  }

  return {
    read: [...read.values()],
    skipped: [...skipped.values()],
    tables: [...tables.values()],
    docs: [...docs.values()],
    snapshots: [...snapshots.values()],
  }
}

export function collectSnapshotUnknownGroups(
  data: SnapshotSummaryInput | null | undefined,
  labels: {
    readonly money: string
    readonly risk: string
    readonly quote: string
    readonly dealBoard: string
  },
): readonly UnknownGroup[] {
  const groups: readonly { readonly label: string; readonly items: readonly SnapshotUnknownEntry[] | undefined }[] = [
    { label: labels.money, items: data?.overview?.unknowns },
    { label: labels.risk, items: data?.health?.unknowns },
    { label: labels.quote, items: data?.quotes?.unknowns },
    { label: labels.dealBoard, items: data?.dealBoard?.unknowns },
  ]
  return groups
    .map((group) => ({
      label: group.label,
      items: Array.isArray(group.items) ? group.items : [],
    }))
    .filter((group) => group.items.length > 0)
}

/**
 * Resolve the effective rulesSource across overview/health/quotes so Layer 1
 * `定制叠加/` recorded on `quotes.rulesSource` is never shadowed by `overview.rulesSource`.
 */
export function resolveDisplayRulesSource(
  data: SnapshotSummaryInput | null | undefined,
): SnapshotRulesSourceEntry | null {
  const candidates = [
    data?.quotes?.rulesSource,
    data?.overview?.rulesSource,
    data?.health?.rulesSource,
  ].filter((entry): entry is SnapshotRulesSourceEntry => Boolean(entry && typeof entry.file === 'string' && entry.file.trim() !== ''))
  if (candidates.length === 0) return null
  const overlayPreferred = candidates.find((entry) => entry.overlayApplied === true || entry.file.includes(' + '))
  if (overlayPreferred) return overlayPreferred
  const distinctFiles = [...new Set(candidates.map((entry) => entry.file.trim()))]
  if (distinctFiles.length === 1) return candidates[0]!
  return {
    ...candidates[0]!,
    file: distinctFiles.join(' + '),
  }
}
