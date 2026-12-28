/**
 * Browser-safe canonical entity identity helpers (`OPP <-> BJ <-> HT`) shared
 * by `home.ts`, `deal-board.ts`, `records.ts`, and `src/client/session-fusion.ts`.
 *
 * Zero `node:*` imports.
 */

export type CanonicalEntityKind = 'opp' | 'quote' | 'contract' | 'history'

export interface EntityIdentityRecord {
  readonly id: string
  readonly sourceId?: string | null
  readonly quoteId?: string | null
  readonly oppId?: string | null
  readonly opportunityId?: string | null
  readonly contractId?: string | null
  readonly contracts?: readonly { readonly id?: string | null }[] | null
  readonly payments?: readonly { readonly contractId?: string | null }[] | null
  readonly alternateQuoteIds?: readonly string[] | null
}

/**
 * Keep the first record for each non-empty ID and report later duplicates.
 * Records without an ID are kept (their parser already reports the missing ID).
 */
export function dedupeById<T>(
  items: readonly T[],
  idOf: (item: T) => unknown = (item) => (
    item !== null && typeof item === 'object' ? (item as { readonly id?: unknown }).id : undefined
  ),
): { unique: T[]; duplicates: { id: string; first: T; duplicate: T }[] } {
  const seen = new Map<string, T>()
  const unique: T[] = []
  const duplicates: { id: string; first: T; duplicate: T }[] = []
  for (const item of items) {
    const id = idOf(item)
    if (typeof id !== 'string' || id === '') {
      unique.push(item)
      continue
    }
    const existing = seen.get(id)
    if (existing !== undefined) {
      duplicates.push({ id, first: existing, duplicate: item })
      continue
    }
    seen.set(id, item)
    unique.push(item)
  }
  return { unique, duplicates }
}

/**
 * Resolve a quote row's linked opportunity ID by explicit ID first, falling
 * back to an unambiguous exact `(project, customer)` match.
 */
export function resolveQuoteOpportunityId(
  quote: { readonly opportunityId?: string | null; readonly project?: string; readonly customer?: string },
  opportunities: readonly { readonly opportunityId?: string; readonly name?: string; readonly customer?: string }[],
): string | null {
  const byId = new Map<string, { readonly opportunityId?: string; readonly name?: string; readonly customer?: string }>(
    opportunities
      .filter((o): o is { readonly opportunityId: string; readonly name?: string; readonly customer?: string } => typeof o.opportunityId === 'string')
      .map((o) => [o.opportunityId, o]),
  )
  if (typeof quote.opportunityId === 'string' && quote.opportunityId !== '') {
    return byId.has(quote.opportunityId) ? quote.opportunityId : null
  }
  const project = typeof quote.project === 'string' ? quote.project.trim() : ''
  const customer = typeof quote.customer === 'string' ? quote.customer.trim() : ''
  if (project === '') return null
  const exactMatches = opportunities.filter((opp) => {
    const oppName = typeof opp.name === 'string' ? opp.name.trim() : ''
    const oppCustomer = typeof opp.customer === 'string' ? opp.customer.trim() : ''
    if (oppName !== project) return false
    if (customer !== '' && oppCustomer !== customer) return false
    return true
  })
  return exactMatches.length === 1 && typeof exactMatches[0].opportunityId === 'string'
    ? exactMatches[0].opportunityId
    : null
}

/**
 * Assign deterministic collision-free display/board IDs while preserving the
 * raw `sourceId` when multiple entities (`opp` / `quote` / `contract`) share
 * the same raw identifier.
 */
export function disambiguateEntityIds<T extends { readonly id: string }>(
  entries: readonly {
    readonly entityKind: CanonicalEntityKind
    readonly sourceRowNumber: number
    readonly deal: T
  }[],
): Array<T & { readonly id: string; readonly sourceId: string }> {
  const rawCounts = new Map<string, number>()
  const entityRawCounts = new Map<string, number>()
  for (const entry of entries) {
    const rawId = entry.deal.id
    rawCounts.set(rawId, (rawCounts.get(rawId) ?? 0) + 1)
    const ek = `${entry.entityKind}\0${rawId}`
    entityRawCounts.set(ek, (entityRawCounts.get(ek) ?? 0) + 1)
  }
  const assignedIds = new Set<string>()
  for (const [rawId, count] of rawCounts.entries()) {
    if (count === 1) assignedIds.add(rawId)
  }
  return entries.map((entry) => {
    const rawId = entry.deal.id
    if ((rawCounts.get(rawId) ?? 0) === 1) {
      return { ...entry.deal, sourceId: rawId }
    }
    const ek = `${entry.entityKind}\0${rawId}`
    const base = (entityRawCounts.get(ek) ?? 0) === 1
      ? `${entry.entityKind}:${rawId}`
      : `${entry.entityKind}:${rawId}#r${entry.sourceRowNumber}`
    let candidate = base
    let seq = 2
    while (assignedIds.has(candidate)) {
      candidate = `${base}-${seq}`
      seq += 1
    }
    assignedIds.add(candidate)
    return { ...entry.deal, id: candidate, sourceId: rawId }
  })
}

export interface SnapshotIdentityLike {
  readonly dealBoard?: { readonly deals?: readonly (Omit<EntityIdentityRecord, 'id'> & { readonly id?: string })[] } | null
  readonly crossBrief?: { readonly quoteOpportunityLinks?: Readonly<Record<string, string | null>> } | null
  readonly quotes?: { readonly quotes?: readonly { readonly quoteId?: string; readonly opportunityId?: string | null }[] } | null
}

/**
 * Compute all canonically linked entity IDs (`OPP <-> BJ <-> HT`) for a given
 * anchor ID using the snapshot's board deals and explicit quote-opportunity links.
 */
export function relatedEntityIds(anchorId: string, snapshot?: SnapshotIdentityLike | null): Set<string> {
  const clean = typeof anchorId === 'string' ? anchorId.trim() : ''
  const ids = new Set<string>()
  if (!clean) return ids
  ids.add(clean)
  const addId = (value: unknown): boolean => {
    if (typeof value !== 'string') return false
    const trimmed = value.trim()
    if (!trimmed || ids.has(trimmed)) return false
    ids.add(trimmed)
    return true
  }
  const links = snapshot?.crossBrief?.quoteOpportunityLinks
  const linkEntries = links && typeof links === 'object' ? Object.entries(links) : []
  const quoteList = Array.isArray(snapshot?.quotes?.quotes) ? snapshot.quotes.quotes : []
  const deals = Array.isArray(snapshot?.dealBoard?.deals) ? snapshot.dealBoard.deals : []
  const dealIdSets: Set<string>[] = deals.map((deal) => {
    const dealIds = new Set<string>()
    for (const candidate of [deal.id, deal.sourceId, deal.quoteId, deal.oppId, deal.opportunityId, deal.contractId]) {
      if (typeof candidate === 'string' && candidate.trim() !== '') dealIds.add(candidate.trim())
    }
    for (const c of deal.contracts ?? []) {
      if (typeof c?.id === 'string' && c.id.trim() !== '') dealIds.add(c.id.trim())
    }
    for (const p of deal.payments ?? []) {
      if (typeof p?.contractId === 'string' && p.contractId.trim() !== '') dealIds.add(p.contractId.trim())
    }
    for (const alt of deal.alternateQuoteIds ?? []) {
      if (typeof alt === 'string' && alt.trim() !== '') dealIds.add(alt.trim())
    }
    return dealIds
  })
  // Fixed-point closure ensures order-independent OPP <-> BJ <-> HT linking.
  let grew = true
  while (grew) {
    grew = false
    for (const [qId, oppId] of linkEntries) {
      if (!oppId) continue
      if (ids.has(qId) || ids.has(oppId)) {
        if (addId(qId)) grew = true
        if (addId(oppId)) grew = true
      }
    }
    for (const q of quoteList) {
      if (q?.quoteId && q?.opportunityId && (ids.has(q.quoteId) || ids.has(q.opportunityId))) {
        if (addId(q.quoteId)) grew = true
        if (addId(q.opportunityId)) grew = true
      }
    }
    for (const dealIds of dealIdSets) {
      let touches = false
      for (const id of dealIds) {
        if (ids.has(id)) {
          touches = true
          break
        }
      }
      if (!touches) continue
      for (const id of dealIds) {
        if (addId(id)) grew = true
      }
    }
  }
  return ids
}

export function sessionMatchesMatterAnchor(
  matterAnchorId: string | null | undefined,
  sessionAnchorId: string | null | undefined,
  snapshot?: SnapshotIdentityLike | null,
): boolean {
  const m = typeof matterAnchorId === 'string' ? matterAnchorId.trim() : ''
  const s = typeof sessionAnchorId === 'string' ? sessionAnchorId.trim() : ''
  if (!m || !s) return false
  if (m === s) return true
  return relatedEntityIds(s, snapshot).has(m)
}
