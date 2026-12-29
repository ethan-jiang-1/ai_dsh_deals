/**
 * Browser-safe public entrypoint for the `session-store` deep module.
 * Zero `node:*` imports, zero `export *` barrels, zero explicit `any`,
 * zero global `focusAnchorId` or `focusAnchorOwner` state.
 */
import type { ReactLike } from '../client-types.ts'
import { createStoreHook } from '../store-hook.ts'
import { createDraftsAndPrefill } from './lib/drafts-and-prefill.ts'
import { createSessionSlices, evidenceCacheKey } from './lib/session-slices.ts'
import { computeSnapshotVersion, createSnapshotLifecycle } from './lib/snapshot-lifecycle.ts'
import {
  createUseEvidence,
  type EvidenceStoreHandle,
  type UseEvidenceOptions,
  type UseEvidenceResult,
} from './lib/use-evidence.ts'
import type {
  DealsDraftNote,
  DealsRouterPrompt,
  EvidenceCacheEntry,
  FetchResponseLike,
  LoadEvidenceOptions,
  SessionFetchFn,
  SessionScopedState,
  SessionStoreState,
  SnapshotLoadState,
  StoreAccess,
} from './lib/types.ts'

export { createAskDraftOwner } from '../ask-draft-lifecycle.ts'
export { computeSnapshotVersion, createUseEvidence, evidenceCacheKey }
export type {
  DealsDraftNote,
  DealsRouterPrompt,
  EvidenceCacheEntry,
  EvidenceStoreHandle,
  FetchResponseLike,
  LoadEvidenceOptions,
  SessionFetchFn,
  SessionScopedState,
  SessionStoreState,
  SnapshotLoadState,
  UseEvidenceOptions,
  UseEvidenceResult,
}

export function createSessionStore() {
  let state: SessionStoreState = {
    shellMode: 'shared',
    snapshot: null,
    snapshotError: null,
    loadState: { status: 'idle' },
    lastLoadedAt: 0,
    snapshotSettledSeq: 0,
    snapshotVersion: 'empty@0',
    pendingHomeRevealAnchor: null,
    sessions: {},
    sharedEvidenceByKey: {},
    drafts: [],
    pendingSeedPrompts: {},
    pendingSandboxPrefill: null,
    seamExtensions: {},
    rightbarSubView: 'ledger',
    routerPrompt: null,
  }
  const listeners = new Set<() => void>()
  const access: StoreAccess = {
    getState: () => state,
    updateState: (next) => {
      state = next
      for (const listener of listeners) listener()
    },
  }

  const snapshotLifecycle = createSnapshotLifecycle(access)
  const sessionSlices = createSessionSlices(access)
  const draftsAndPrefill = createDraftsAndPrefill(access)

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    ...snapshotLifecycle,
    ...sessionSlices,
    ...draftsAndPrefill,
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>

export function createSessionStoreHook(React: ReactLike, store: Pick<SessionStore, 'subscribe' | 'getSnapshot'>): () => SessionStoreState {
  return createStoreHook(React, store)
}
