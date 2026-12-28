/**
 * Pure-Node unit tests for `src/client/session-store/index.ts`.
 * Strictly zero `client-hooks.ts`, zero `hookReact`, zero `mount`, zero `lib/` bundle.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSnapshotVersion,
  createSessionStore,
  evidenceCacheKey,
  type FetchResponseLike,
} from '../../packages/dsh-deals-butler/src/client/session-store/index.ts'

function snap(over: Record<string, unknown> = {}) {
  return {
    ok: true,
    asOf: '2026-12-20',
    quarter: '2026Q4',
    ledgerSignature: 'sig-v1',
    ...over,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('SessionStoreState has zero global focusAnchorId/focusAnchorOwner/focusAnchors slots', () => {
  const store = createSessionStore()
  const initial = store.getSnapshot()
  assert.equal(Object.prototype.hasOwnProperty.call(initial, 'focusAnchorId'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(initial, 'focusAnchorOwner'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(initial, 'focusAnchors'), false)
  assert.equal(initial.snapshotVersion, 'empty@0')
  assert.equal(initial.pendingHomeRevealAnchor, null)
  assert.deepEqual(initial.sessions, {})
})

test('focus anchors stay strictly isolated between session A and session B; empty sessionId is a strict no-op', () => {
  const store = createSessionStore()
  let notifications = 0
  store.subscribe(() => { notifications += 1 })

  store.setFocusAnchor('BJ-2026-1201', '')
  store.setFocusAnchor('BJ-2026-1201', '   ')
  assert.equal(notifications, 0, 'empty/whitespace sessionId must be a strict no-op with zero emit')
  assert.equal(store.focusAnchorForSession(''), null)
  assert.equal(store.focusAnchorForSession(null), null)
  assert.equal(store.focusAnchorForSession(undefined), null)
  assert.equal(store.focusAnchorForSession('sA'), null)
  assert.deepEqual(store.getSnapshot().sessions, {})

  store.setSnapshotData(snap())
  store.setFocusAnchor('BJ-2026-1201', 'sA')
  assert.equal(store.focusAnchorForSession('sA'), 'BJ-2026-1201')
  assert.equal(store.focusAnchorForSession('sB'), null)
  assert.equal(store.focusAnchorForSession(''), null)
  assert.equal(store.getSnapshot().sessions.sA?.focusAnchorVersion, store.getSnapshot().snapshotVersion)

  store.setFocusAnchor('OPP-1102', 'sB')
  assert.equal(store.focusAnchorForSession('sA'), 'BJ-2026-1201')
  assert.equal(store.focusAnchorForSession('sB'), 'OPP-1102')

  store.setFocusAnchor(null, 'sA')
  assert.equal(store.focusAnchorForSession('sA'), null)
  assert.equal(store.focusAnchorForSession('sB'), 'OPP-1102')

  const after = store.getSnapshot()
  assert.equal(Object.prototype.hasOwnProperty.call(after, 'focusAnchorId'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(after, 'focusAnchorOwner'), false)
})

test('requestHomeReveal / consumeHomeReveal handoff never leaks into any session focus anchor', () => {
  const store = createSessionStore()
  store.setFocusAnchor('OPP-1101', 'sA')

  store.requestHomeReveal('BJ-2026-1201')
  assert.equal(store.getSnapshot().pendingHomeRevealAnchor, 'BJ-2026-1201')
  assert.equal(store.focusAnchorForSession('sA'), 'OPP-1101')
  assert.equal(store.focusAnchorForSession('sB'), null)
  assert.equal(store.focusAnchorForSession(''), null)

  assert.equal(store.consumeHomeReveal(), 'BJ-2026-1201')
  assert.equal(store.getSnapshot().pendingHomeRevealAnchor, null)
  assert.equal(store.consumeHomeReveal(), null)
  assert.equal(store.focusAnchorForSession('sA'), 'OPP-1101')
})

test('rightbar subview scopes cleanly per session when sessionId is passed', () => {
  const store = createSessionStore()
  store.setRightbarSubView('files', 'sA')
  assert.equal(store.rightbarSubViewForSession('sA'), 'files')
  assert.equal(store.rightbarSubViewForSession('sB'), 'ledger')
  assert.equal(store.getSnapshot().rightbarSubView, 'ledger')

  store.setRightbarSubView('files')
  assert.equal(store.rightbarSubViewForSession('sB'), 'files')

  // Switching after a session slice exists (e.g. setFocusAnchor) must still update that session when sessionId is passed.
  store.setFocusAnchor('OPP-1101', 'sC')
  assert.equal(store.rightbarSubViewForSession('sC'), 'ledger')
  store.setRightbarSubView('files', 'sC')
  assert.equal(store.rightbarSubViewForSession('sC'), 'files')
  store.setRightbarSubView('ledger', 'sC')
  assert.equal(store.rightbarSubViewForSession('sC'), 'ledger')
})

test('computeSnapshotVersion advances on every setSnapshotData commit including same-asOf refresh', () => {
  assert.equal(computeSnapshotVersion(null, 0), 'empty@0')
  assert.equal(computeSnapshotVersion({ ok: false }, 3), 'empty@3')
  assert.equal(computeSnapshotVersion({ ok: true, asOf: '2026-12-20', quarter: '2026Q4' }, 4), '2026-12-20:2026Q4@4')
  assert.equal(computeSnapshotVersion(snap({ ledgerSignature: 'sig-abc' }), 5), 'sig-abc@5')

  const store = createSessionStore()
  store.setSnapshotData(snap({ ledgerSignature: 'sig-same', asOf: '2026-12-20' }))
  const v1 = store.getSnapshot().snapshotVersion
  store.setSnapshotData(snap({ ledgerSignature: 'sig-same', asOf: '2026-12-20' }))
  const v2 = store.getSnapshot().snapshotVersion
  assert.notEqual(v1, v2, 'same-asOf and same-signature refresh must still advance snapshotVersion')
})

test('evidence cache keys by (snapshotVersion, evidenceId), invalidates on same-asOf refresh, discards stale responses, and preserves errorCode', async () => {
  const store = createSessionStore()
  store.setSnapshotData(snap({ asOf: '2026-12-20', ledgerSignature: 'sig-same' }))
  const v1 = store.getSnapshot().snapshotVersion

  const ev1 = 'ev_11111111111111111111'
  let calls = 0
  const entry1 = await store.loadEvidence('sA', {
    evidenceId: ev1,
    asOf: '2026-12-20',
    quarter: '2026Q4',
    fetchFn: async () => {
      calls += 1
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, evidenceId: ev1, text: 'v1 body' }),
      }
    },
  })
  assert.equal(entry1?.kind, 'ready')
  assert.equal(calls, 1)
  assert.equal(store.getEvidence('sA', ev1)?.kind, 'ready')
  assert.equal(store.getEvidence('sB', ev1), null, 'evidence cache must be isolated per session')
  assert.ok(store.getSnapshot().sessions.sA?.evidenceByKey[evidenceCacheKey(v1, ev1)])

  // Cache hit within same snapshotVersion
  const cached = await store.loadEvidence('sA', {
    evidenceId: ev1,
    asOf: '2026-12-20',
    quarter: '2026Q4',
    fetchFn: async () => {
      calls += 1
      return { ok: true, status: 200, json: async () => ({ ok: true, evidenceId: ev1 }) }
    },
  })
  assert.equal(cached?.kind, 'ready')
  assert.equal(calls, 1)

  // Start an in-flight load for v1, then commit a same-asOf refresh before it resolves
  const ev2 = 'ev_22222222222222222222'
  const gate = deferred<FetchResponseLike>()
  const stalePromise = store.loadEvidence('sA', {
    evidenceId: ev2,
    fetchFn: () => gate.promise,
  })
  assert.equal(store.getEvidence('sA', ev2)?.kind, 'loading')

  store.setSnapshotData(snap({ asOf: '2026-12-20', ledgerSignature: 'sig-same' }))
  const v2 = store.getSnapshot().snapshotVersion
  assert.notEqual(v1, v2)
  assert.equal(store.getEvidence('sA', ev1), null, 'same-asOf refresh must invalidate cached ev1')
  assert.equal(store.getEvidence('sA', ev2), null, 'same-asOf refresh must hide in-flight ev2')

  gate.resolve({
    ok: true,
    status: 200,
    json: async () => ({ ok: true, evidenceId: ev2, text: 'stale v1 response' }),
  })
  const staleResult = await stalePromise
  assert.equal(staleResult, null, 'stale response from prior snapshotVersion must be discarded')
  assert.equal(store.getEvidence('sA', ev2), null)
  assert.equal(store.getSnapshot().sessions.sA?.evidenceByKey[evidenceCacheKey(v2, ev2)], undefined)

  // Preserves explicit backend errorCode and HTTP_${status}
  const ev404 = 'ev_33333333333333333333'
  const errExplicit = await store.loadEvidence('sA', {
    evidenceId: ev404,
    fetchFn: async () => ({
      ok: false,
      status: 404,
      json: async () => ({ ok: false, code: 'EVIDENCE_NOT_FOUND', message: 'missing' }),
    }),
  })
  assert.equal(errExplicit?.kind, 'error')
  if (errExplicit?.kind === 'error') {
    assert.equal(errExplicit.errorCode, 'EVIDENCE_NOT_FOUND')
  }

  const evHttp = 'ev_44444444444444444444'
  const errHttp = await store.loadEvidence('sA', {
    evidenceId: evHttp,
    fetchFn: async () => ({
      ok: false,
      status: 404,
      json: async () => ({ message: 'not found' }),
    }),
  })
  assert.equal(errHttp?.kind, 'error')
  if (errHttp?.kind === 'error') {
    assert.equal(errHttp.errorCode, 'HTTP_404')
  }
})

test('draft tray and pending seed prompt transactions work atomically across sessions', () => {
  const store = createSessionStore()
  const note = store.parkDraft({ anchorId: 'BJ-1', anchorLabel: 'Alpha', anchorType: 'quote', text: '  keep this draft  ' })
  assert.ok(note)
  assert.equal(note.text, 'keep this draft')
  assert.equal(store.getSnapshot().drafts.length, 1)

  store.setPendingSeedPrompt('sA', 'carry me', note.id)
  assert.equal(store.getSnapshot().sessions.sA?.pendingSeedPrompt, 'carry me')
  assert.equal(store.getSnapshot().pendingSeedPrompts.sA, 'carry me')
  assert.equal(store.getSnapshot().sessions.sB, undefined)

  // Cancel preserves the parked draft
  store.cancelPendingSeedPrompt('sA')
  assert.equal(store.getSnapshot().sessions.sA?.pendingSeedPrompt, null)
  assert.equal(store.getSnapshot().pendingSeedPrompts.sA, undefined)
  assert.equal(store.getSnapshot().drafts.length, 1)

  // Consume removes the linked auto-parked draft
  store.setPendingSeedPrompt('sA', 'carry again', note.id)
  assert.equal(store.consumePendingSeedPrompt('sA'), 'carry again')
  assert.equal(store.getSnapshot().drafts.length, 0)
  assert.equal(store.consumePendingSeedPrompt('sA'), null)

  store.setSandboxPrefill({ quoteId: 'BJ-1' })
  assert.deepEqual(store.consumeSandboxPrefill(), { quoteId: 'BJ-1' })
  assert.equal(store.consumeSandboxPrefill(), null)
})
