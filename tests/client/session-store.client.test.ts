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
  assert.equal(store.getEvidence('sA', ev1, undefined, '2026-12-20', '2026Q4')?.kind, 'ready')
  assert.equal(store.getEvidence('sA', ev1), null, 'missing asOf/quarter must NOT collide with keyed entry')
  assert.equal(store.getEvidence('sB', ev1, undefined, '2026-12-20', '2026Q4'), null, 'evidence cache must be isolated per session')
  assert.ok(store.getSnapshot().sessions.sA?.evidenceByKey[evidenceCacheKey(v1, ev1, undefined, '2026-12-20', '2026Q4')])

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
  assert.equal(store.getSnapshot().pendingSeedPrompts.sA, 'carry me')
  assert.equal(store.getSnapshot().sessions.sB, undefined)

  // Cancel preserves the parked draft
  store.cancelPendingSeedPrompt('sA')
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

test('P1 #10 / P2 #5: cache key normalizes scope and includes asOf/quarter; abort rolls back loading', async () => {
  const store = createSessionStore()
  store.setSnapshotData(snap({ asOf: '2026-12-20', ledgerSignature: 'sig-1' }))
  const v1 = store.getSnapshot().snapshotVersion
  const ev = 'ev_55555555555555555555'

  assert.equal(
    evidenceCacheKey(v1, ev, '  session  ', '2026-12-20', '2026Q4'),
    evidenceCacheKey(v1, ev, 'session', '2026-12-20', '2026Q4'),
  )
  assert.notEqual(
    evidenceCacheKey(v1, ev, 'session', '2026-12-20', '2026Q4'),
    evidenceCacheKey(v1, ev, 'session', '2026-12-21', '2026Q4'),
  )
  assert.notEqual(
    evidenceCacheKey(v1, ev, 'session', '2026-12-20', '2026Q4'),
    evidenceCacheKey(v1, ev, 'session', '2026-12-20', '2026Q3'),
  )

  let calls = 0
  const ok20 = await store.loadEvidence('sA', {
    evidenceId: ev,
    scope: '  session  ',
    asOf: '2026-12-20',
    quarter: '2026Q4',
    fetchFn: async () => {
      calls += 1
      return { ok: true, status: 200, json: async () => ({ ok: true, evidenceId: ev, text: 'd20' }) }
    },
  })
  assert.equal(ok20?.kind, 'ready')
  const ok21 = await store.loadEvidence('sA', {
    evidenceId: ev,
    scope: 'session',
    asOf: '2026-12-21',
    quarter: '2026Q4',
    fetchFn: async () => {
      calls += 1
      return { ok: true, status: 200, json: async () => ({ ok: true, evidenceId: ev, text: 'd21' }) }
    },
  })
  assert.equal(ok21?.kind, 'ready')
  assert.equal(calls, 2, 'different asOf must NOT collide in evidence cache')

  // Abort must roll back loading immediately (never stuck in loading).
  const evAbort = 'ev_66666666666666666666'
  const gate = deferred<FetchResponseLike>()
  const ac = new AbortController()
  const abortedLoad = store.loadEvidence('sA', {
    evidenceId: evAbort,
    scope: 'session',
    signal: ac.signal,
    fetchFn: () => gate.promise,
  })
  assert.equal(store.getEvidence('sA', evAbort, 'session')?.kind, 'loading')
  ac.abort()
  assert.equal(store.getEvidence('sA', evAbort, 'session'), null, 'abort must clear stuck loading entry immediately')
  gate.resolve({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: evAbort }) })
  assert.equal(await abortedLoad, null)
  assert.equal(store.getEvidence('sA', evAbort, 'session'), null)
})

test('P1 #10 / P2 #5: shared inflight abort isolation, retry after error, forceRefresh URL change, focusAnchorVersion, and single pendingSeedDraftId', async () => {
  // 1. Shared inflight abort isolation
  const store1 = createSessionStore()
  const gate1 = deferred<FetchResponseLike>()
  const c1 = new AbortController()
  const c2 = new AbortController()
  const p1 = store1.ensureLoaded(() => gate1.promise, '/deals-butler/snapshot', c1.signal)
  const p2 = store1.ensureLoaded(() => gate1.promise, '/deals-butler/snapshot', c2.signal)
  c1.abort()
  await p1
  gate1.resolve({ ok: true, status: 200, json: async () => snap({ asOf: '2026-12-22' }) })
  await p2
  assert.equal(store1.getSnapshot().snapshot?.asOf, '2026-12-22', 'caller 1 abort must NOT poison caller 2')

  // 2. setSnapshotError must NOT permanently lock out ensureLoaded
  const store2 = createSessionStore()
  store2.setSnapshotError({ ok: false, code: 'TEMP_FAIL', message: 'boom' })
  let ensureCalls = 0
  await store2.ensureLoaded(async () => {
    ensureCalls += 1
    return { ok: true, status: 200, json: async () => snap({ asOf: '2026-12-23' }) }
  }, '/deals-butler/snapshot')
  assert.equal(ensureCalls, 1, 'ensureLoaded must retry after setSnapshotError')
  assert.equal(store2.getSnapshot().snapshot?.asOf, '2026-12-23')

  // 3. forceRefresh must honor changed snapshotUrl and fence out the older URL response
  const store3 = createSessionStore()
  const oldGate = deferred<FetchResponseLike>()
  const newGate = deferred<FetchResponseLike>()
  const seenUrls: string[] = []
  const rOld = store3.forceRefresh(async (url) => {
    seenUrls.push(url)
    return oldGate.promise
  }, '/deals-butler/snapshot?asOf=2026-12-01')
  await Promise.resolve()
  const rNew = store3.forceRefresh(async (url) => {
    seenUrls.push(url)
    return newGate.promise
  }, '/deals-butler/snapshot?asOf=2026-12-29')
  await Promise.resolve()
  assert.deepEqual(seenUrls, ['/deals-butler/snapshot?asOf=2026-12-01', '/deals-butler/snapshot?asOf=2026-12-29'])
  newGate.resolve({ ok: true, status: 200, json: async () => snap({ asOf: '2026-12-29' }) })
  await rNew
  oldGate.resolve({ ok: true, status: 200, json: async () => snap({ asOf: '2026-12-01' }) })
  await rOld
  assert.equal(store3.getSnapshot().snapshot?.asOf, '2026-12-29')

  // 4. focusAnchorForSession validates focusAnchorVersion
  const store4 = createSessionStore()
  store4.setSnapshotData(snap({ ledgerSignature: 'sig-v1' }))
  store4.setFocusAnchor('OPP-1101', 'sA')
  assert.equal(store4.focusAnchorForSession('sA'), 'OPP-1101')
  store4.setSnapshotData(snap({ ledgerSignature: 'sig-v2' }))
  assert.equal(store4.focusAnchorForSession('sA'), null, 'stale focusAnchorVersion must return null')

  // 5. pendingSeedDraftId single source of truth; consecutive call without draft must NOT delete old draft
  const store5 = createSessionStore()
  assert.equal(Object.prototype.hasOwnProperty.call(store5.getSnapshot(), 'pendingSeedDraftIds'), false)
  const d1 = store5.parkDraft({ anchorId: 'BJ-1', anchorLabel: 'Old', anchorType: 'quote', text: 'unrelated old draft' })!
  store5.setPendingSeedPrompt('sA', 'first prompt', d1.id)
  store5.setPendingSeedPrompt('sA', 'second prompt without draft')
  assert.equal(store5.consumePendingSeedPrompt('sA'), 'second prompt without draft')
  assert.equal(store5.getSnapshot().drafts.some((d) => d.id === d1.id), true, 'consuming prompt without draft must preserve unrelated old draft')
})

test('consolidated focus-anchor isolation: session A/B dossier and desk stay isolated under real React 19 SSR', async () => {
  const ReactMod = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { buildHomeSnapshot } = await import('../../packages/dsh-deals-butler/src/engine/home.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { createCockpitDock } = await import('../../packages/dsh-deals-butler/src/client/cockpit-dock.ts')
  const { createSandboxComponents } = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  const { fileURLToPath } = await import('node:url')
  const { computeLedgerSignature } = await import('../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts')
  const demoDir = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
  const snap = await buildHomeSnapshot(demoDir, { asOf: '2026-12-18', demo: true })
  const sig = computeLedgerSignature(demoDir, { asOf: '2026-12-18' })
  const store = createSessionStore()
  store.setSnapshotData({ ...snap, ok: true, shellMode: 'standalone', ledgerSignature: sig } as never)
  store.setFocusAnchor('BJ-2026-1201', 'sA')
  assert.equal(store.focusAnchorForSession('sA'), 'BJ-2026-1201')
  assert.equal(store.focusAnchorForSession('sB'), null)

  store.requestHomeReveal('BJ-2026-1201')
  assert.equal(store.focusAnchorForSession('sB'), null, 'Home reveal handoff must never leak into session B')

  const ui = createUiPrimitives(ReactMod as never)
  const { QuoteSandboxPanel } = createSandboxComponents(ReactMod as never, ui)
  const dock = createCockpitDock(ReactMod as never, ui, store, {
    QuoteSandboxPanel: QuoteSandboxPanel as never,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
    SNAPSHOT_URL: '/deals-butler/snapshot',
  })
  const regs: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
  const disposers: Array<() => void> = []
  dock.registerCompanionTabs({
    effect: (fn: () => unknown) => {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get: () => undefined,
    inject: () => ({ dispose() {} }),
    slots: {
      inject: (_n: string, fn: () => unknown) => {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register: (opts: Record<string, unknown>, comp: unknown) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    sidebarRight: { mounted: { getSnapshot: () => true }, isExpanded: () => false, toggleExpanded() {}, openTab() {}, openContent() {} },
  }, 'dealsButler', (k: string) => k)
  try {
    const dossierSlot = regs.find((entry) => entry.opts.name === 'sidebar.right.pane.tab' && entry.opts.key === '@local/dsh-deals-butler/dossier')
    assert.ok(dossierSlot)
    const Dossier = dossierSlot.comp as React.FC<Record<string, unknown>>
    const makeSessionsHook = (id: string, anchorId: string) => (sel: (s: Record<string, unknown>) => unknown) =>
      sel({ ids: [id], byId: { [id]: { id, blank: false, running: false, projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId, lastLedgerSignature: sig, hasTurns: true } } } } })
    const htmlA = renderToStaticMarkup(ReactMod.createElement(Dossier, { sessionId: 'sA', t: (k: string) => k, useSessions: makeSessionsHook('sA', 'BJ-2026-1201') }))
    const htmlB = renderToStaticMarkup(ReactMod.createElement(Dossier, { sessionId: 'sB', t: (k: string) => k, useSessions: makeSessionsHook('sB', '') }))
    assert.match(htmlA, /BJ-2026-1201/)
    assert.match(htmlB, /dossierOverviewFallback/)
    assert.equal(htmlB.includes('dbt-quote-ledger'), false)
  } finally {
    for (const d of disposers.splice(0)) d()
  }
})

test('consolidated evidence-refresh & session-state-guards: identity mismatch rejection, scope/session isolation, snapshotSettledSeq, normalizeQuoteCalcInput, and priority alignment', async () => {
  const { createUseEvidence } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')
  const { normalizeQuoteCalcInput, buildHeroDecisionCards } = await import('../../packages/dsh-deals-butler/src/client/cockpit-seams.ts')
  const { buildHomeSnapshot } = await import('../../packages/dsh-deals-butler/src/engine/home.ts')
  const { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const ReactMod = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')

  // Evidence identity mismatch rejection (missing, wrong, non-string)
  for (const returnedId of [undefined, 'ev_other', 42]) {
    const store = createSessionStore()
    store.setSnapshotData(snap())
    const res = await store.loadEvidence('s1', {
      evidenceId: 'ev_a',
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: returnedId, text: 'UNTRUSTED' }) }),
    })
    assert.equal(res?.kind, 'error')
    if (res?.kind === 'error') assert.equal(res.errorCode, 'EVIDENCE_FAILED')
  }

  // Late response from old snapshotVersion discarded; scope='session' isolated from default scope
  const store = createSessionStore()
  store.setSnapshotData(snap({ ledgerSignature: 'v1' }))
  const late = deferred<FetchResponseLike>()
  const pOld = store.loadEvidence('s1', { evidenceId: 'ev_same', scope: 'session', fetchFn: () => late.promise })
  store.setSnapshotData(snap({ ledgerSignature: 'v2' }))
  late.resolve({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: 'ev_same', text: 'LATE' }) })
  assert.equal(await pOld, null)
  assert.equal(store.getEvidence('s1', 'ev_same', 'session'), null)

  // Anonymous board scope stored outside state.sessions
  await store.loadEvidence(undefined, {
    evidenceId: 'ev_board',
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: 'ev_board', text: 'BOARD' }) }),
  })
  assert.equal(store.getEvidence(null, 'ev_board')?.kind, 'ready')
  assert.equal(store.getSnapshot().sessions[''], undefined)

  // createUseEvidence runs unconditionally in React 19 SSR with and without sessionId
  const useEvidence = createUseEvidence(ReactMod as never, store)
  const Probe = ({ sessionId, evidenceId }: { readonly sessionId?: string; readonly evidenceId?: string }) => {
    const state = useEvidence({ sessionId, evidenceId })
    return ReactMod.createElement('span', { 'data-kind': state.kind }, state.kind)
  }
  assert.match(renderToStaticMarkup(ReactMod.createElement(Probe, { evidenceId: 'ev_board' })), /data-kind="ready"/)
  assert.match(renderToStaticMarkup(ReactMod.createElement(Probe, { sessionId: 's1', evidenceId: 'ev_x' })), /data-kind="loading"/)
  assert.match(renderToStaticMarkup(ReactMod.createElement(Probe, {})), /data-kind="idle"/)

  // BUG-204: snapshotSettledSeq advances even when refresh error repeats
  store.setRefreshError('upstream down')
  const seq1 = store.getSnapshot().snapshotSettledSeq
  store.setRefreshError('upstream down')
  assert.ok(store.getSnapshot().snapshotSettledSeq > seq1)

  // BUG-240: normalizeQuoteCalcInput accepts legal 0 amounts and person-days
  const norm = normalizeQuoteCalcInput({
    inputs: {
      quoteAmountCents: 0, personDaysHundredths: 0, vatRateBps: 600, directCostCents: 0,
      dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0, avgFundedCents: 0,
      annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0, advanceRatioBps: 0,
      plannedDurationDays: 0, scopeDefined: true,
    },
  })
  assert.ok(norm !== null)
  assert.equal(norm.quoteAmountCents, 0)
  assert.equal(norm.personDaysHundredths, 0)

  // BUG-241: priorityAlerts and buildHeroDecisionCards agree on top urgent quote with null-margin row present
  const root = mkdtempSync(join(tmpdir(), 'deals-241-'))
  try {
    const demoDir = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
    cpSync(demoDir, root, { recursive: true })
    const qPath = join(root, '报价', '报价单.csv')
    writeFileSync(qPath, `${readFileSync(qPath, 'utf8')}BJ-2026-9999,零元报价,甲,工程,0,9%,0,0,0,0,0,0,0,0,0,0,是,10\n`)
    const homeSnap = await buildHomeSnapshot(root, { asOf: '2026-12-17' })
    const alert = (homeSnap.crossBrief?.priorityAlerts ?? []).find((a) => a.id === 'quote-breach')
    const hero = buildHeroDecisionCards(homeSnap)[0]
    assert.ok(alert && hero)
    assert.equal(alert.targetQuoteId, hero.anchorId)
    assert.equal(alert.targetQuoteId, 'BJ-2026-1201')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('consolidated ask-draft-lifecycle: createAskDraftOwner preserves drafts on failure/edit/restore, deduplicates in-flight, and isolates scopes', async () => {
  const { createAskDraftOwner } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')
  const owner = createAskDraftOwner()

  // Failed & rejected preserve draft and release transaction for retry
  owner.edit('home', '原始问题')
  await owner.submit('home', async () => ({ ok: false, message: 'busy' }))
  assert.equal(owner.get('home'), '原始问题')
  assert.equal(owner.getError('home'), 'busy')

  await owner.submit('home', async () => { throw new Error('offline') })
  assert.equal(owner.get('home'), '原始问题')
  assert.equal(owner.getError('home'), 'offline')

  // Repeated submit while pending starts only one launch; edit then restore same text keeps new draft
  const pending = deferred<{ ok: boolean }>()
  let calls = 0
  const inFlight = owner.submit('home', () => { calls += 1; return pending.promise })
  owner.edit('home', '中间编辑')
  await owner.submit('home', async () => { calls += 1; return { ok: true } })
  assert.equal(calls, 1)
  owner.edit('home', '原始问题')
  pending.resolve({ ok: true })
  await inFlight
  assert.equal(owner.get('home'), '原始问题', 'edit then restore same text must still be treated as a new draft')

  // Unchanged draft clears on ok=true or status='parked' with draftId
  await owner.submit('home', async () => ({ ok: true }))
  assert.equal(owner.get('home'), '')
  owner.edit('drawer:d1', '抽屉问题')
  await owner.submit('drawer:d1', async () => ({ status: 'parked', draftId: 'draft-1' }))
  assert.equal(owner.get('drawer:d1'), '')

  // Scopes stay strictly isolated across deals and data dirs
  const pDeal1 = deferred<{ ok: boolean }>()
  owner.edit('drawer:d1', '旧单')
  owner.edit('drawer:d2', '新单')
  const d1Sub = owner.submit('drawer:d1', () => pDeal1.promise)
  pDeal1.resolve({ ok: true })
  await d1Sub
  assert.equal(owner.get('drawer:d1'), '')
  assert.equal(owner.get('drawer:d2'), '新单')
})

test('consolidated session-state-guards: BUG-205/206 missing gap, BUG-215 truncated canvas, BUG-236/242 SSR output, and BUG-220 out-of-window anchor', async () => {
  const ReactMod = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createDealCanvasComponents } = await import('../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts')
  const ui = createUiPrimitives(ReactMod as never)

  const store = createSessionStore()
  const opps = ['OPP-1', 'OPP-2', 'OPP-3', 'OPP-4'].map((id) => ({ opportunityId: id, customer: id, name: id, health: { label: '危险' }, risks: [] }))
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-17',
    quarter: '2026Q4',
    overview: { figures: { targetCents: null, signedCents: 0, highConfidenceCents: 0, gapCents: null }, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { flaggedDealCount: 6, attention: opps, needsVerification: [], opportunities: opps },
    quotes: { quotes: [{ quoteId: 'Q-NULL', customer: '甲', verdict: '待核实', trueMarginBps: null, costs: { grossMarginBps: null }, inputs: {} }] },
  })
  const { makeSessionDeskComponent } = createSessionDeskView(ReactMod as never, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent({}, (k: string) => k) as React.FC<Record<string, unknown>>
  const deskHtml = renderToStaticMarkup(ReactMod.createElement(Desk, {
    t: (k: string) => k,
    sessionId: 's1',
    useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ byId: { s1: { projectionValues: { dealsMatter: { anchorId: 'OPP-4' }, dealsCanvas: { entries: [] } } } } }),
  }))
  assert.match(deskHtml, /aria-selected="true"[^>]*>OPP-4</, 'out-of-window session anchor must be selected in desk switcher')
  assert.equal(deskHtml.includes('byAmount'), false, 'desk must not duplicate byAmount')

  const overviewDesk = renderToStaticMarkup(ReactMod.createElement(Desk, { t: (k: string) => k, sessionId: 's1' }))
  assert.match(overviewDesk, /confidence\.missing/)
  assert.match(overviewDesk, />6</)
  assert.equal(overviewDesk.includes('0.00%'), false, 'null trueMarginBps must never coerce to 0.00%')

  const { DealCanvasPanel } = createDealCanvasComponents(ReactMod as never, ui)
  const canvasHtml = renderToStaticMarkup(ReactMod.createElement(DealCanvasPanel as (p: Parameters<typeof DealCanvasPanel>[0]) => React.ReactNode, {
    t: (k: string) => k,
    density: 'full',
    meta: {
      schemaVersion: 2, kind: 'deal-canvas', callId: 'c1', dealId: 'D1', title: 'T', customer: 'C',
      asOf: '2026-12-17', ledgerSignature: '0123456789abcdef', evidenceRouteCompatible: false,
      archetypeId: 'general-fallback', verdict: '待核实', confidence: '缺失',
      input: {
        archetypeId: 'general-fallback', dealId: 'D1', title: 'T', customer: 'C', asOf: '2026-12-17',
        generalFallback: { grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200, knownCosts: [], knownFundingDays: null, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: true },
        unknowns: [], evidence: [],
      },
      evidenceRefs: [],
      unknowns: [{ item: 'u1', reason: 'r1', needed: 'n1' }],
      truncated: { unknowns: 41, evidence: 2, input: false },
    } as never,
  }))
  assert.match(canvasHtml, /data-testid="canvas-truncated-unknowns"/)
  assert.match(canvasHtml, /data-testid="canvas-truncated-evidence"/)
})

test('consolidated cockpit-dock archetypeId resolution: non-fixed quote maps clauses to its real archetype from dealBoard instead of fixed.terms', async () => {
  const ReactMod = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { createCockpitDock } = await import('../../packages/dsh-deals-butler/src/client/cockpit-dock.ts')
  const store = createSessionStore()
  store.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-18',
    quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: {
      quotes: [{
        quoteId: 'BJ-SAAS-1',
        customer: 'CloudCo',
        project: 'SaaS Deal',
        verdict: '有条件接',
        verdictCode: 'conditional',
        mustNegotiate: [{ key: 'customLock', label: 'Lock-in', demand: '24m' }],
        inputs: {},
      }],
    },
    dealBoard: {
      deals: [{ id: 'BJ-SAAS-1', sourceId: 'BJ-SAAS-1', quoteId: 'BJ-SAAS-1', archetypeId: 'recurring-saas', stage: 'negotiating' }],
    },
    archetypes: {
      blueprints: [
        { id: 'fixed-delivery', code: '01', slug: 'fixed-delivery', clauseRules: [{ id: 'fixed.terms' }] },
        { id: 'recurring-saas', code: '03', slug: 'recurring-saas', clauseRules: [{ id: 'saas.customLock' }] },
      ],
    },
  })
  store.setFocusAnchor('BJ-SAAS-1', 's-saas')
  const ui = createUiPrimitives(ReactMod as never)
  const dock = createCockpitDock(ReactMod as never, ui, store, { QuoteSandboxPanel: () => null, OriginalContent: () => null, PANEL_ID: 'deals', SNAPSHOT_URL: '/deals-butler/snapshot' })
  const regs: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
  dock.registerCompanionTabs({
    effect: (fn: () => unknown) => { fn() },
    get: () => undefined,
    inject: () => ({ dispose() {} }),
    slots: { inject: (_n: string, fn: () => unknown) => { fn() }, register: (opts: Record<string, unknown>, comp: unknown) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    sidebarRight: { mounted: { getSnapshot: () => true }, isExpanded: () => false, toggleExpanded() {}, openTab() {}, openContent() {} },
  }, 'dealsButler', (k: string) => k)
  const dossier = regs.find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')!
  const dossierHtml = renderToStaticMarkup(ReactMod.createElement(dossier.comp as React.FC<Record<string, unknown>>, {
    sessionId: 's-saas',
    t: (k: string) => k,
    useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ ids: ['s-saas'], byId: { 's-saas': { id: 's-saas', blank: false, running: false, projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'BJ-SAAS-1' } } } } }),
  }))
  assert.match(dossierHtml, /recurring-saas/)
  assert.equal(dossierHtml.includes('fixed.terms'), false, 'non-fixed quote must NOT fall back to fixed.terms')
  assert.match(dossierHtml, /saas\.terms/)

  // Verify BUG-242 on cockpit-dock too: null trueMarginBps must never render as 0.00%
  // Also verify every canonical DEAL_ARCHETYPE_IDS entry maps to its real prefix even with empty clauseRules.
  const archPrefixExpect: ReadonlyArray<readonly [string, string]> = [
    ['recurring-saas', 'saas.terms'],
    ['time-material', 'tm.terms'],
    ['milestone-mfg', 'mfg.terms'],
    ['trade-epc', 'trade.terms'],
    ['composite', 'composite.terms'],
    ['general-fallback', 'general.terms'],
  ]
  for (const [archId, expectedClause] of archPrefixExpect) {
    store.setSnapshotData({
      ok: true,
      shellMode: 'standalone',
      asOf: '2026-12-18',
      quarter: '2026Q4',
      overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
      health: { attention: [], needsVerification: [], opportunities: [] },
      quotes: {
        quotes: [{
          quoteId: 'Q-CANON',
          customer: 'TestCo',
          project: archId,
          verdict: '有条件接',
          verdictCode: 'conditional',
          trueMarginBps: null,
          mustNegotiate: [{ key: 'customRule', label: 'Rule', demand: 'check' }],
          inputs: {},
        }],
      },
      dealBoard: { deals: [{ id: 'Q-CANON', sourceId: 'Q-CANON', quoteId: 'Q-CANON', archetypeId: archId, stage: 'negotiating' }] },
      archetypes: { blueprints: [{ id: 'fixed-delivery', code: '01', slug: 'fixed-delivery', clauseRules: [] }, { id: archId, code: '02', slug: archId, clauseRules: [] }] },
    })
    store.setFocusAnchor('Q-CANON', 's-canon')
    const out = renderToStaticMarkup(ReactMod.createElement(dossier.comp as React.FC<Record<string, unknown>>, {
      sessionId: 's-canon',
      t: (k: string) => k,
      useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ ids: ['s-canon'], byId: { 's-canon': { id: 's-canon', blank: false, running: false, projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'Q-CANON' } } } } }),
    }))
    assert.ok(out.includes(expectedClause), `${archId} must map to ${expectedClause}, got: ${out.slice(0, 600)}`)
    assert.equal(out.includes('fixed.terms'), false, `${archId} must NOT fall back to fixed.terms`)
    assert.equal(/(?<!\d)0\.00%/.test(out), false, `BUG-242 cockpit-dock must never coerce null trueMarginBps to 0.00%, got: ${out.slice(0, 600)}`)
  }
})

test('evidence coalescing, refcount abort isolation, stale cache pruning, and inline fetchFn loop guard', async () => {
  const { createUseEvidence } = await import('../../packages/dsh-deals-butler/src/client/session-store/index.ts')
  // 1. Two concurrent callers coalesce to 1 fetchFn call; caller 1 aborting does NOT cancel caller 2
  const store = createSessionStore()
  store.setSnapshotData(snap({ ledgerSignature: 'sig-c1' }))
  const v1 = store.getSnapshot().snapshotVersion
  const gate = deferred<FetchResponseLike>()
  let fetches = 0
  const fetchFn = () => { fetches += 1; return gate.promise }
  const c1 = new AbortController()
  const c2 = new AbortController()
  const p1 = store.loadEvidence('sA', { evidenceId: 'ev_coal', scope: 'session', signal: c1.signal, fetchFn })
  const p2 = store.loadEvidence('sA', { evidenceId: 'ev_coal', scope: 'session', signal: c2.signal, fetchFn })
  assert.equal(fetches, 1, 'concurrent identical evidence requests must coalesce')
  c1.abort()
  assert.equal(await p1, null)
  assert.equal(store.getEvidence('sA', 'ev_coal', 'session')?.kind, 'loading', 'aborting caller 1 must keep caller 2 loading')
  gate.resolve({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: 'ev_coal', text: 'OK' }) })
  const r2 = await p2
  assert.equal(r2?.kind, 'ready')
  assert.equal(store.getEvidence('sA', 'ev_coal', 'session')?.kind, 'ready')

  // 2. Stale entries in BOTH sharedEvidenceByKey and sessions[sid].evidenceByKey are pruned on version bump
  await store.loadEvidence(null, {
    evidenceId: 'ev_shared_old',
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, evidenceId: 'ev_shared_old' }) }),
  })
  assert.equal(Object.keys(store.getSnapshot().sharedEvidenceByKey).length, 1)
  assert.equal(Object.keys(store.getSnapshot().sessions.sA?.evidenceByKey ?? {}).length, 1)
  store.setSnapshotData(snap({ ledgerSignature: 'sig-c2' }))
  assert.notEqual(store.getSnapshot().snapshotVersion, v1)
  assert.equal(Object.keys(store.getSnapshot().sharedEvidenceByKey).length, 0, 'stale sharedEvidenceByKey entries must be pruned')
  assert.equal(Object.keys(store.getSnapshot().sessions.sA?.evidenceByKey ?? {}).length, 0, 'stale session evidenceByKey entries must be pruned')

  // 3. Inline fetchFn passed across re-renders after error must NOT loop infinitely
  const slots: unknown[] = []
  const refs: Array<{ current: unknown }> = []
  const cleanups: Array<(() => void) | undefined> = []
  let prevDeps: readonly unknown[] | undefined
  const pendingEffects: Array<() => void | (() => void)> = []
  let hookIdx = 0
  let refIdx = 0
  const miniReact = {
    createElement: () => null,
    useState<T>(init: T | (() => T)): [T, (v: T | ((p: T) => T)) => void] {
      const i = hookIdx++
      if (!(i in slots)) slots[i] = typeof init === 'function' ? (init as () => T)() : init
      return [slots[i] as T, (v) => { slots[i] = typeof v === 'function' ? (v as (p: T) => T)(slots[i] as T) : v }]
    },
    useRef<T>(init: T): { current: T } {
      const i = refIdx++
      if (!refs[i]) refs[i] = { current: init }
      return refs[i] as { current: T }
    },
    useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
      const changed = !prevDeps || !deps || deps.length !== prevDeps.length || deps.some((d, k) => !Object.is(d, prevDeps![k]))
      if (changed) {
        prevDeps = deps
        pendingEffects.push(fn)
      }
    },
    useSyncExternalStore<T>(_sub: () => () => void, getSnap: () => T): T { return getSnap() },
  }
  const useEvidence = createUseEvidence(miniReact as never, store)
  let errFetchCount = 0
  const renderOnce = () => {
    hookIdx = 0; refIdx = 0; pendingEffects.length = 0
    const res = useEvidence({
      sessionId: 'sLoop',
      evidenceId: 'ev_err',
      fetchFn: async () => {
        errFetchCount += 1
        return { ok: false, status: 500, json: async () => ({ ok: false, code: 'BOOM', message: 'boom' }) }
      },
    })
    while (pendingEffects.length > 0) {
      cleanups[0]?.()
      const c = pendingEffects.shift()!()
      cleanups[0] = typeof c === 'function' ? c : undefined
    }
    return res
  }
  renderOnce()
  await new Promise<void>((r) => setImmediate(r))
  await new Promise<void>((r) => setImmediate(r))
  renderOnce()
  renderOnce()
  renderOnce()
  await new Promise<void>((r) => setImmediate(r))
  assert.equal(errFetchCount, 1, 'inline fetchFn identity changes must NOT re-trigger fetches or infinite-loop on error')
  cleanups[0]?.()
})

test('restored BUG-202, BUG-203, BUG-206, BUG-219 behaviors without client-hooks.ts', async () => {
  const ReactMod = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createConnectorOverlayStore } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { createConfigHubView } = await import('../../packages/dsh-deals-butler/src/client/config-hub-view.ts')
  const { createCustomizationStudio } = await import('../../packages/dsh-deals-butler/src/client/customization-view.ts')
  const { createSessionFusion } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const ui = createUiPrimitives(ReactMod as never)

  // BUG-202: consumed viewRequest focus survives clearing props.viewRequest (minimal local hook driver)
  const store202 = createSessionStore()
  store202.setSnapshotData({ ok: true, asOf: '2026-12-17', quarter: '2026Q4', overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } }, health: { attention: [], needsVerification: [], opportunities: [] }, quotes: { quotes: [{ quoteId: 'BJ-1', customer: '甲', verdict: '不能接', inputs: {} }] } })
  let completed = 0
  const canvasEntry = { callId: 'call_focus_9', dealId: 'D-9', title: '聚焦单', archetypeId: 'general-fallback', verdict: '待核实', confidence: '推断' }
  const DealCanvasPanel = () => ({ type: 'canvas-marker', props: {} })
  const state202: unknown[] = []
  const refs202: Array<{ current: unknown }> = []
  let sIdx = 0; let rIdx = 0
  const effQueue: Array<() => void | (() => void)> = []
  const miniReact = {
    createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: { ...(props ?? {}), children } }),
    useState<T>(init: T | (() => T)): [T, (v: T | ((p: T) => T)) => void] {
      const i = sIdx++
      if (!(i in state202)) state202[i] = typeof init === 'function' ? (init as () => T)() : init
      return [state202[i] as T, (v) => { state202[i] = typeof v === 'function' ? (v as (p: T) => T)(state202[i] as T) : v }]
    },
    useRef<T>(init: T): { current: T } { const i = rIdx++; if (!refs202[i]) refs202[i] = { current: init }; return refs202[i] as { current: T } },
    useEffect(fn: () => void | (() => void)) { effQueue.push(fn) },
    useSyncExternalStore<T>(_sub: () => () => void, getSnap: () => T): T { return getSnap() },
  }
  const hasType = (node: unknown, target: unknown): boolean => {
    if (!node || typeof node !== 'object') return false
    if (Array.isArray(node)) return node.some((n) => hasType(n, target))
    const rec = node as { type?: unknown; props?: { children?: unknown } }
    return rec.type === target || hasType(rec.props?.children, target)
  }
  const desk202 = createSessionDeskView(miniReact as never, createUiPrimitives(miniReact as never), store202, { QuoteSandboxPanel: () => null, DealCanvasPanel, OriginalContent: () => null, PANEL_ID: 'deals' })
  const Desk202 = desk202.makeSessionDeskComponent({}, (k) => k)
  const render202 = (viewRequest: unknown) => {
    sIdx = 0; rIdx = 0; effQueue.length = 0
    const tree = Desk202({
      t: (k) => k,
      sessionId: 's1',
      viewRequest: viewRequest as never,
      completeViewRequest: () => { completed += 1 },
      useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ byId: { s1: { projectionValues: { dealsMatter: { anchorId: 'BJ-1' }, dealsCanvas: { entries: [canvasEntry] } } } } }) as never,
    })
    while (effQueue.length > 0) effQueue.shift()!()
    return tree
  }
  const t1 = render202({ view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call_focus_9' } })
  assert.equal(completed, 1)
  assert.equal(hasType(t1, DealCanvasPanel), true)
  const t2 = render202(null)
  assert.equal(hasType(t2, DealCanvasPanel), true, 'BUG-202 consumed focus must survive clearing props.viewRequest')

  // BUG-203: rulesDraft survives ConfigHub tab switch via connectorStore
  const fusion = createSessionStore()
  const conn = createConnectorOverlayStore(fusion)
  fusion.setSnapshotData({ ok: true, shellMode: 'standalone', effectiveRules: { highConfidenceMinBps: 6000, quote: { floorMarginBps: 1200, targetMarginBps: 1800 } }, rulesOverrides: {} })
  conn.setRulesDraft({ thresholdPct: '77', floorPct: '12', targetPct: '18', warrantyYears: '2', advancePct: '30', fundingDays: '90', customJson: '{}' } as never)
  conn.setHubTab('lineage')
  conn.setHubTab('rules')
  const { RulesStudioView } = createCustomizationStudio(ReactMod as never, ui, () => null)
  const Hub = createConfigHubView(ReactMod as never, ui, { fusionStore: fusion, connectorStore: conn, ConnectorIntakeView: () => null, LineageCardView: () => null, RulesStudioView, ConfigBayView: () => null }) as React.FC<Record<string, unknown>>
  const hubHtml = renderToStaticMarkup(ReactMod.createElement(Hub, { t: (k: string) => k }))
  assert.match(hubHtml, /id="dbt-rule-th"[^>]*value="77"/)

  // BUG-206: fusion pulse counts flaggedDealCount (not attention.length)
  const { DealsInputDock } = (() => {
    const regs: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
    const f = createSessionFusion(ReactMod as never, ui, fusion)
    f.registerInputDock({ slots: { inject: (_n: string, fn: () => unknown) => { fn() }, register: (opts: Record<string, unknown>, comp: unknown) => { regs.push({ opts, comp }); return () => {} } } }, 'dealsButler', 'deals')
    return { DealsInputDock: regs.find((r) => r.opts.id === 'deals-intent-dock')?.comp }
  })()
  assert.ok(DealsInputDock, 'DealsInputDock must be registered for BUG-206 check')
  fusion.setSnapshotData({
    ok: true, shellMode: 'standalone', asOf: '2026-12-17', quarter: '2026Q4',
    overview: { figures: { gapCents: null }, collections: { items: [] } },
    health: { flaggedDealCount: 6, attention: [{ opportunityId: 'O1' }] },
    quotes: { quotes: [] },
  })
  const dockHtml = renderToStaticMarkup(ReactMod.createElement(DealsInputDock as React.FC<Record<string, unknown>>, {
    t: (k: string) => k, sessionId: 's1', session: { blank: true },
    useSessions: (sel: (s: Record<string, unknown>) => unknown) => sel({ byId: { s1: { blank: true, projectionValues: { agentPreset: 'deals', dealsMatter: { hasTurns: false } } } } }),
  }))
  assert.match(dockHtml, />6</)

  // BUG-219: controlled HomeQuickAskBar draft persists across unmount/remount
  const { HomeQuickAskBar } = createSessionFusion(ReactMod as never, ui, fusion)
  const QuickAsk = HomeQuickAskBar as React.FC<Record<string, unknown>>
  const qHtml1 = renderToStaticMarkup(ReactMod.createElement(QuickAsk, { t: (k: string) => k, data: { ok: true }, draft: '下周哪几单要出事？', onDraftChange: () => {} }))
  const qHtml2 = renderToStaticMarkup(ReactMod.createElement(QuickAsk, { t: (k: string) => k, data: { ok: true }, draft: '下周哪几单要出事？', onDraftChange: () => {} }))
  assert.match(qHtml1, /value="下周哪几单要出事？"/)
  assert.match(qHtml2, /value="下周哪几单要出事？"/)
})
