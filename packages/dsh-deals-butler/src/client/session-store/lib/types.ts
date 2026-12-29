/**
 * Browser-safe state & contract types for the `session-store` deep module.
 * Zero `node:*` imports, zero explicit `any`, zero global `focusAnchorId`/`focusAnchorOwner`.
 */
import type { CockpitSeamExtensions, SandboxPrefillParams } from '../../cockpit-seams.ts'
import type { ClientSnapshotLike, UnknownRecord } from '../../client-types.ts'

export interface DealsDraftNote {
  id: string
  anchorId: string
  anchorLabel: string
  anchorType: string
  text: string
  savedAt: string
}

export interface DealsRouterPrompt {
  anchorId: string
  anchorLabel: string
  prompt: string
  existingSessionId: string
  existingTitle: string
  existingUpdatedAt?: number
  existingAsOf?: string
  existingVerdict?: string
  existingSessions?: readonly {
    readonly id: string
    readonly title: string
    readonly updatedAt?: number
    readonly asOf?: string
    readonly verdict?: string
  }[]
  autoParkedDraftId?: string
}

export type SnapshotLoadState =
  | { status: 'idle' }
  | { status: 'loading'; epoch: number }
  | { status: 'ready'; loadedAt: number }
  | { status: 'stale'; loadedAt: number; error: unknown }
  | { status: 'error'; error: unknown }

export interface FetchResponseLike {
  readonly ok: boolean
  readonly status: number
  readonly json: () => Promise<unknown>
}

export type SessionFetchFn = (url: string, init?: RequestInit) => Promise<FetchResponseLike>

export type EvidenceCacheEntry =
  | {
    readonly kind: 'loading'
    readonly snapshotVersion: string
    readonly evidenceId: string
    readonly scope?: string
    readonly asOf?: string
    readonly quarter?: string
    readonly requestId: number
  }
  | {
    readonly kind: 'ready'
    readonly snapshotVersion: string
    readonly evidenceId: string
    readonly scope?: string
    readonly asOf?: string
    readonly quarter?: string
    readonly data: unknown
  }
  | {
    readonly kind: 'error'
    readonly snapshotVersion: string
    readonly evidenceId: string
    readonly scope?: string
    readonly asOf?: string
    readonly quarter?: string
    readonly error: string
    readonly errorCode?: string
  }

export interface LoadEvidenceOptions {
  readonly evidenceId: string
  readonly asOf?: string
  readonly quarter?: string
  readonly scope?: string
  readonly fetchFn?: SessionFetchFn
  readonly force?: boolean
  readonly signal?: AbortSignal
}

export interface SessionScopedState {
  readonly focusAnchorId: string | null
  readonly focusAnchorVersion: string
  readonly rightbarSubView: 'ledger' | 'files'
  readonly pendingSeedDraftId: string | null
  readonly evidenceByKey: Readonly<Record<string, EvidenceCacheEntry>>
}

export interface SessionStoreState {
  shellMode: 'standalone' | 'shared'
  snapshot: ClientSnapshotLike | null
  snapshotError: ClientSnapshotLike | string | null
  loadState: SnapshotLoadState
  lastLoadedAt: number
  snapshotSettledSeq: number
  snapshotVersion: string
  pendingHomeRevealAnchor: string | null
  sessions: Readonly<Record<string, SessionScopedState>>
  sharedEvidenceByKey: Readonly<Record<string, EvidenceCacheEntry>>
  drafts: DealsDraftNote[]
  pendingSeedPrompts: Record<string, string>
  pendingSandboxPrefill: SandboxPrefillParams | null
  seamExtensions: CockpitSeamExtensions
  rightbarSubView: 'ledger' | 'files'
  routerPrompt: DealsRouterPrompt | null
}

export interface StoreAccess {
  getState: () => SessionStoreState
  updateState: (next: SessionStoreState) => void
}

export function isRecord(value: unknown): value is UnknownRecord {
  return value !== null && typeof value === 'object'
}
