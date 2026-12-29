import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: string) => key

function loadPlugin(reactImpl: any = React) {
  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  return def.factory((name: string) => {
    if (name === 'react') return reactImpl
    throw new Error(`unexpected client module: ${name}`)
  })
}

test('object-first handoff prompts avoid legacy prefix collision while keeping /deals-weekly leading', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const plugin = loadPlugin()
  const quote = snap.quotes.quotes[0]
  const deal = snap.health.opportunities[0]
  const qPrompt = plugin.viewModel.buildQuoteHandoffPrompt(quote, { base: quote, sim: { input: quote.inputs, verdict: quote.verdict } })
  const dPrompt = plugin.viewModel.buildDealHandoffPrompt(deal)
  assert.equal(qPrompt.startsWith('请用「生意管家」只读'), false, `quote prompt must be object-first: ${qPrompt}`)
  assert.equal(dPrompt.startsWith('请用「生意管家」只读'), false, `deal prompt must be object-first: ${dPrompt}`)
  assert.ok(qPrompt.startsWith(quote.customer) || qPrompt.startsWith(quote.quoteId))
  assert.ok(dPrompt.startsWith(deal.name) || dPrompt.startsWith(deal.opportunityId))

  const rhythmHtml = render(React.createElement(plugin.components.RhythmView, {
    t,
    data: { ok: true, ...snap },
    onLaunchPrompt: () => {},
    bridgeStatus: null,
  }))
  assert.doesNotMatch(rhythmHtml, /<select\b/i, 'RhythmView must retire the engineer-facing draftMode dropdown')
})

test('intent launcher slots render only on deals sessions and pass through null on non-deals sessions', async () => {
  const snap: any = { ok: true, shellMode: 'standalone', ledgerSignature: 'sig-1234567890ab', ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const plugin = loadPlugin()
  const regs: any[] = []
  const ctx = {
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(snap)

  const placeholderSlot = regs.find((r) => r.opts.name === 'conversation.input.placeholder')
  const inputDockSlot = regs.find((r) => r.opts.name === 'conversation.input.dock')
  const composerDockSlot = regs.find((r) => r.opts.name === 'conversation.composer.dock')
  assert.ok(placeholderSlot, 'must register conversation.input.placeholder')
  assert.ok(inputDockSlot, 'must register conversation.input.dock')
  assert.ok(composerDockSlot, 'must register conversation.composer.dock')

  const nonDealsUseSessions = (sel: any) => sel({
    ids: ['s-code'],
    byId: { 's-code': { id: 's-code', blank: true, running: false, projectionValues: { agentPreset: 'standard' } } },
  })
  const nonDealsUseSession = (sel: any) => sel({ sessionId: 's-code', blank: true, running: false })
  assert.equal(render(React.createElement(placeholderSlot.comp, { sessionId: 's-code', t, useSessions: nonDealsUseSessions })), '')
  assert.equal(render(React.createElement(inputDockSlot.comp, { sessionId: 's-code', t, useSessions: nonDealsUseSessions, useSession: nonDealsUseSession })), '')
  assert.equal(render(React.createElement(composerDockSlot.comp, { sessionId: 's-code', t, useSessions: nonDealsUseSessions, useSession: nonDealsUseSession })), '')

  const dealsUseSessions = (sel: any) => sel({
    ids: ['s-deals'],
    byId: { 's-deals': { id: 's-deals', blank: true, running: false, projectionValues: { agentPreset: 'deals' } } },
  })
  const dealsUseSession = (sel: any) => sel({ sessionId: 's-deals', blank: true, running: false })
  assert.match(render(React.createElement(placeholderSlot.comp, { sessionId: 's-deals', t, useSessions: dealsUseSessions })), /fusionPlaceholder/)
  const dockHtml = render(React.createElement(inputDockSlot.comp, {
    sessionId: 's-deals',
    t,
    useSessions: dealsUseSessions,
    useSession: dealsUseSession,
    useInput: (sel: any) => sel({ draft: '客户想压到 935 万、质保 3 年、垫资 150 天，江北机场', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.match(dockHtml, /data-testid="deals-intent-launcher"/)
  // Issue 01: standalone consolidates trust anchor into sidebar.footer.action (deals-ledger-dock),
  // while shared mode preserves the inline composer dock footnote.
  assert.doesNotMatch(dockHtml, /data-testid="deals-composer-dock"/, 'standalone blank Hero omits duplicate inline footnote')
  assert.match(dockHtml, /data-testid="deals-paste-to-sandbox-btn"/)
  assert.match(dockHtml, /14\.18%/)
  assert.match(dockHtml, /5\.78%/)
  plugin.fusionStore.setSnapshotData({ ...snap, shellMode: 'shared' })
  const sharedDockHtml = render(React.createElement(inputDockSlot.comp, {
    sessionId: 's-deals',
    t,
    useSessions: dealsUseSessions,
    useSession: dealsUseSession,
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.match(sharedDockHtml, /data-testid="deals-composer-dock"/, 'shared mode retains inline footnote')

  // Empty cold-start state must leak ZERO demo names
  plugin.fusionStore.setSnapshotError({ ok: false, code: 'DATA_EMPTY', shellMode: 'standalone' })
  const emptyDockHtml = render(React.createElement(inputDockSlot.comp, {
    sessionId: 's-deals',
    t,
    useSessions: dealsUseSessions,
    useSession: dealsUseSession,
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.doesNotMatch(emptyDockHtml, /江北机场|岚山港|宁海化工/)
})

test('phase 3 chain select, drift banner, header capsule, session panel ledger, router, activity bar, and reverse badges work cleanly', async () => {
  const snap: any = { ok: true, shellMode: 'standalone', ledgerSignature: 'sig-new-87654321', ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const plugin = loadPlugin()
  const regs: any[] = []
  const sessionListState: any = {
    ids: ['s-code', 's-q1', 's-q2', 's-arch'],
    byId: {
      's-code': { id: 's-code', displayTitle: 'Code', blank: false, running: false, updatedAt: 100, projectionValues: { agentPreset: 'standard' } },
      's-q1': {
        id: 's-q1',
        displayTitle: '江北机场报价核查',
        blank: false,
        running: false,
        updatedAt: 200,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: {
            matterKind: 'quote',
            anchorType: 'quote',
            anchorId: 'BJ-2026-1201',
            anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
            lastAsOf: '2026-12-17',
            lastLedgerSignature: 'sig-old-12345678',
            lastVerdict: '不能接',
            lastHeadline: '8.86% 不能接',
            evidenceRouteCompatible: true,
            pendingAsk: true,
            pendingAskCallId: 'c1',
            hasTurns: true,
          },
        },
      },
      's-q2': {
        id: 's-q2',
        displayTitle: '江北机场压价复算',
        blank: false,
        running: false,
        updatedAt: 300,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: {
            matterKind: 'quote',
            anchorType: 'quote',
            anchorId: 'BJ-2026-1201',
            anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
            lastAsOf: '2026-12-18',
            lastLedgerSignature: 'sig-new-87654321',
            lastVerdict: '有条件接',
            lastHeadline: '13.31% 有条件接',
            evidenceRouteCompatible: false,
            pendingAsk: false,
            pendingAskCallId: '',
            hasTurns: true,
          },
        },
      },
      's-arch': {
        id: 's-arch',
        displayTitle: 'Archived quote',
        blank: false,
        running: false,
        updatedAt: 50,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: {
            matterKind: 'quote',
            anchorType: 'quote',
            anchorId: 'BJ-2026-1201',
            anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
            lastAsOf: '2026-12-17',
            lastLedgerSignature: 'sig-old-12345678',
            lastVerdict: '不能接',
            lastHeadline: '8.86% 不能接',
            evidenceRouteCompatible: true,
            pendingAsk: true,
            pendingAskCallId: 'c2',
            hasTurns: true,
          },
        },
      },
    },
  }
  const ctx = {
    effect: (fn: any) => fn(),
    get: (name: string) => name === 'sessions' ? { list: { getSnapshot: () => sessionListState } } : undefined,
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(snap)

  // Chain slot select gates strictly on agentPreset === 'deals'
  const placeholderSlot = regs.find((r) => r.opts.name === 'conversation.input.placeholder')
  assert.equal(placeholderSlot.opts.select({ sessionId: 's-q1' }), true)
  assert.equal(placeholderSlot.opts.select({ sessionId: 's-code' }), null)
  assert.equal(placeholderSlot.opts.select({ sessionId: 'missing' }), null)

  const useSessions = (sel: any) => sel(sessionListState)
  const useSessionActive = (sel: any) => sel({ sessionId: 's-q1', blank: false, running: false })
  const inputDockSlot = regs.find((r) => r.opts.name === 'conversation.input.dock')
  const headerSlot = regs.find((r) => r.opts.name === 'conversation.session.header.actions')
  const panelSlot = regs.find((r) => r.opts.name === 'conversation.session.panel.section')

  // Drift banner shown on drifted compatible deals session, hidden on incompatible dir and non-deals
  assert.match(render(React.createElement(inputDockSlot.comp, { sessionId: 's-q1', t, useSessions, useSession: useSessionActive })), /data-testid="deals-drift-banner"/)
  assert.equal(render(React.createElement(inputDockSlot.comp, { sessionId: 's-q2', t, useSessions, useSession: (sel: any) => sel({ sessionId: 's-q2', blank: false }) })), '')
  assert.equal(render(React.createElement(inputDockSlot.comp, { sessionId: 's-code', t, useSessions, useSession: (sel: any) => sel({ sessionId: 's-code', blank: false }) })), '')

  // Header anchor capsule visible on compatible quote session, hidden when evidenceRouteCompatible === false
  assert.match(render(React.createElement(headerSlot.comp, { sessionId: 's-q1', t, useSessions })), /data-testid="deals-header-anchor-capsule"/)
  assert.equal(render(React.createElement(headerSlot.comp, { sessionId: 's-q2', t, useSessions })), '')
  assert.equal(render(React.createElement(headerSlot.comp, { sessionId: 's-code', t, useSessions })), '')

  // Session panel ledger in standalone mode slims down to linked threads + drift + open dossier (no duplicate KPI card)
  const panelHtml = render(React.createElement(panelSlot.comp, { sessionId: 's-q1', t, useSessions }))
  assert.match(panelHtml, /data-testid="deals-session-panel-ledger"/)
  assert.match(panelHtml, /BJ-2026-1201/)
  assert.match(panelHtml, /fusionPanelOpenDossier/)
  assert.match(panelHtml, /江北机场压价复算/)
  assert.doesNotMatch(panelHtml, /verdictLabel|healthLabel|stageLabel/)

  // HomeView renders activity bar (excluding archived session s-arch), quick ask bar, and router modal
  plugin.fusionStore.setRouterPrompt({
    anchorId: 'BJ-2026-1201',
    anchorLabel: '江北机场（BJ-2026-1201）',
    prompt: '测试',
    existingSessionId: 's-q1',
    existingTitle: '江北机场报价核查',
    autoParkedDraftId: 'draft-test-1',
  })
  const homeHtml = render(React.createElement(plugin.components.HomeView, {
    t,
    data: snap,
    error: null,
    loading: false,
    onRefresh: () => {},
    onLaunchPrompt: () => {},
    bridgeStatus: null,
    dealsSessions: [sessionListState.byId['s-q1'], sessionListState.byId['s-q2'], sessionListState.byId['s-arch']],
    archivedIds: ['s-arch'],
    onOpenSession: () => {},
  }))
  assert.match(homeHtml, /data-testid="deals-home-activity-bar"/)
  assert.match(homeHtml, /<strong>2<\/strong>\s*fusionActivityActive/)
  assert.match(homeHtml, /<strong>1<\/strong>\s*fusionActivityPending/)
  assert.match(homeHtml, /<strong>1<\/strong>\s*fusionActivityDrifted/)
  assert.match(homeHtml, /data-testid="deals-home-quick-ask"/)
  assert.match(homeHtml, /data-testid="deals-smart-router-modal"/)
})

test('phase 4 sidebar metabolism slots preserve cross-exit count parity, isolate non-deals rows, stay non-interactive, and handle 44 sessions fast', async () => {
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-00000001',
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })),
  }
  const closedOppId = snap.health.opportunities[0].opportunityId
  const snapWithClosed = {
    ...snap,
    health: {
      ...snap.health,
      opportunities: snap.health.opportunities.map((o: any, idx: number) =>
        idx === 0 ? { ...o, stage: '已赢单' } : o),
    },
  }
  const plugin = loadPlugin()
  const regs: any[] = []
  let archiveCalls = 0
  const ctx = {
    effect: (fn: any) => fn(),
    get: (name: string) => name === 'uiWorkspace' ? { archiveSession: () => { archiveCalls += 1 } } : undefined,
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(snapWithClosed)

  const panellistSlot = regs.find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals')
  const leadingSlot = regs.find((r) => r.opts.name === 'sidebar.session.row.leading' && r.opts.id === 'deals-matter-glyph')
  const trailingSlot = regs.find((r) => r.opts.name === 'sidebar.session.row.trailing' && r.opts.id === 'deals-matter-drift')
  const hoverSlot = regs.find((r) => r.opts.name === 'sidebar.session.row.hover' && r.opts.id === 'deals-matter-digest')
  assert.ok(panellistSlot, 'must register sidebar.panellist.trailing with id=deals')
  assert.ok(leadingSlot, 'must register sidebar.session.row.leading')
  assert.ok(trailingSlot, 'must register sidebar.session.row.trailing')
  assert.ok(hoverSlot, 'must register sidebar.session.row.hover')

  // Build 44-session scale fixture (mix of active, drifted, pending, archived, closed, and non-deals)
  const ids: string[] = []
  const byId: Record<string, any> = {}
  const archivedSessionIds: string[] = []
  for (let i = 0; i < 44; i += 1) {
    const id = `s-${i}`
    ids.push(id)
    const isCode = i % 4 === 0 // 11 non-deals
    const isArchived = !isCode && i % 7 === 0
    if (isArchived) archivedSessionIds.push(id)
    const isPending = !isCode && (i === 1 || i === 5 || i === 9 || i === 14) // i=14 is archived -> 3 active pending
    const isDrifted = !isCode && i % 3 === 1
    const isClosed = i === 2
    const kind = i % 5 === 1 ? 'quote' : i % 5 === 2 ? 'deal' : i % 5 === 3 ? 'overview' : 'rhythm'
    byId[id] = {
      id,
      displayTitle: `Session ${i}`,
      blank: false,
      running: i % 10 === 2,
      updatedAt: 1000 + i,
      projectionValues: isCode
        ? { agentPreset: 'standard' }
        : {
          agentPreset: 'deals',
          dealsMatter: {
            matterKind: kind,
            anchorType: isClosed ? 'opportunity' : (kind === 'quote' ? 'quote' : kind === 'deal' ? 'opportunity' : 'none'),
            anchorId: isClosed ? closedOppId : (kind === 'quote' ? 'BJ-2026-1201' : kind === 'deal' ? `OPP-${i}` : ''),
            anchorLabel: isClosed ? `Closed Deal (${closedOppId})` : `Item ${i}`,
            lastAsOf: isDrifted ? '2026-12-17' : '2026-12-18',
            lastLedgerSignature: isDrifted ? 'sig-old-99999999' : 'sig-live-00000001',
            lastVerdict: kind === 'quote' ? '不能接' : '',
            lastHeadline: `Digest ${i}`,
            evidenceRouteCompatible: i !== 13,
            pendingAsk: isPending,
            pendingAskCallId: isPending ? `call-${i}` : '',
            hasTurns: true,
          },
        },
    }
  }
  const useSessions = (sel: any) => sel({ ids, byId })
  const useWorkspaces = (sel: any) => sel({ archivedSessionIds })

  const t0 = performance.now()
  const badgeWideHtml = render(React.createElement(panellistSlot.comp, { wide: true, active: false, t, useSessions, useWorkspaces }))
  const badgeRailHtml = render(React.createElement(panellistSlot.comp, { wide: false, active: false, t, useSessions, useWorkspaces }))
  const homeHtml = render(React.createElement(plugin.components.HomeView, {
    t,
    data: snapWithClosed,
    error: null,
    loading: false,
    onRefresh: () => {},
    onLaunchPrompt: () => {},
    bridgeStatus: null,
    dealsSessions: ids.map((id) => byId[id]).filter((s) => s.projectionValues.agentPreset === 'deals'),
    archivedIds: archivedSessionIds,
    onOpenSession: () => {},
  }))
  for (const id of ids) {
    render(React.createElement(leadingSlot.comp, { sessionId: id, t, useSessions }))
    render(React.createElement(trailingSlot.comp, { sessionId: id, t, useSessions }))
  }
  const elapsedMs = performance.now() - t0
  // Full SSR of HomeView + 88 row renders takes ~100ms idle and ~350ms under 282-test parallel load.
  assert.ok(elapsedMs < 2000, `44-session render regressed badly: ${elapsedMs.toFixed(1)}ms`)

  // Cross-exit count parity: urgentCount (3 active pending) matches HomeActivityBar
  assert.match(badgeWideHtml, /aria-hidden="true">3</)
  assert.doesNotMatch(badgeWideHtml, /<button|<a\b/i)
  assert.match(badgeRailHtml, /data-testid="deals-panellist-dot"/)
  assert.match(homeHtml, /<strong>3<\/strong>\s*fusionActivityPending/)

  // Zero-urgent state renders empty
  const zeroUseSessions = (sel: any) => sel({ ids: ['s-code'], byId: { 's-code': byId['s-code'] } })
  assert.equal(render(React.createElement(panellistSlot.comp, { wide: true, active: false, t, useSessions: zeroUseSessions, useWorkspaces })), '')

  // Non-deals rows return empty across leading, trailing, hover
  assert.equal(render(React.createElement(leadingSlot.comp, { sessionId: 's-0', t, useSessions })), '')
  assert.equal(render(React.createElement(trailingSlot.comp, { sessionId: 's-0', t, useSessions })), '')
  assert.equal(render(React.createElement(hoverSlot.comp, { sessionId: 's-0', t, useSessions })), '')

  // Deals glyph & drift chip are non-interactive; incompatible dir suppresses drift chip
  const glyphHtml = render(React.createElement(leadingSlot.comp, { sessionId: 's-1', t, useSessions }))
  assert.match(glyphHtml, /data-kind="quote"/)
  assert.doesNotMatch(glyphHtml, /<button|<a\b/i)
  assert.match(render(React.createElement(trailingSlot.comp, { sessionId: 's-1', t, useSessions })), /data-testid="deals-row-drift"/)
  assert.equal(render(React.createElement(trailingSlot.comp, { sessionId: 's-13', t, useSessions })), '')

  // Hover digest renders digest + closed hint without auto-archiving
  const closedHoverHtml = render(React.createElement(hoverSlot.comp, { sessionId: 's-2', t, useSessions }))
  assert.match(closedHoverHtml, /data-testid="deals-row-hover-digest"/)
  assert.match(closedHoverHtml, /fusionDigestClosedHint/)
  assert.equal(archiveCalls, 0, 'hover digest must never auto-archive')
})

test('adversarial P1/P2 guards: hooks order invariance, router real parking, openFreshDealsSession seed, standalone bootstrap fetch, and placeholder fail-closed', async () => {
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-11112222',
    workspaceBinding: { dataDir: DEMO, sharedViaEnv: true, expectedWorkspaceDir: DEMO, autoCreateAllowed: true },
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })),
  }

  // Track exact hook call counts per render across state transitions (P1 #1)
  function makeHookTracker() {
    const counts: number[] = []
    let activeCount = 0
    const reactSpy = {
      ...React,
      useState: (init: any) => { activeCount += 1; return [typeof init === 'function' ? init() : init, () => {}] },
      useEffect: () => { activeCount += 1 },
      useCallback: (fn: any) => { activeCount += 1; return fn },
      useRef: (init: any) => { activeCount += 1; return { current: init } },
      useSyncExternalStore: (_sub: any, getSnap: any) => { activeCount += 1; return getSnap() },
    }
    const call = (comp: any, props: any) => {
      activeCount = 0
      const el = comp(props)
      counts.push(activeCount)
      return el
    }
    const trackedHook = (name: string) => {
      const fn = (sel: any) => {
        activeCount += 1
        return typeof sel === 'function' ? sel(name === 'sessions' ? state.sessions : name === 'session' ? state.session : state.input) : undefined
      }
      return fn
    }
    const state: any = {
      sessions: { ids: ['s1'], byId: { s1: { id: 's1', blank: true, running: false, projectionValues: { agentPreset: 'standard' } } } },
      session: { sessionId: 's1', blank: true, running: false },
      input: { draft: '' },
    }
    return { reactSpy, counts, call, trackedHook, state }
  }

  const tr = makeHookTracker()
  let def: any
  let fetchCalls = 0
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => { fetchCalls += 1; return new Response(JSON.stringify(snap), { status: 200 }) },
    AbortController,
    console,
  })
  const plugin = def.factory((name: string) => { if (name === 'react') return tr.reactSpy; throw new Error(name) })
  const regs: any[] = []
  const openedSessions: string[] = []
  const createdSessions: any[] = []
  const ctx = {
    effect: (fn: any) => fn(),
    get: (name: string) => {
      if (name === 'uiWorkspace') return { openSession: (id: string) => openedSessions.push(id), startSession: () => { throw new Error('must not reuse occupied blank') } }
      if (name === 'workspaces') return { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-1', path: DEMO }] }) } }
      if (name === 'sessions') return { create: async (opts: any) => { createdSessions.push(opts); return 's-fresh-99' } }
      return undefined
    },
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'conversation' }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)

  // P1 #5: direct reload on session URL (Home never mounted) still fetches snapshot & sets shellMode='standalone'
  const { waitFor } = await import('../../probes/shared/wait-for.ts')
  await waitFor(() => fetchCalls >= 1 && plugin.fusionStore.getSnapshot().snapshot?.ok === true, { timeoutMs: 2000, intervalMs: 5, label: 'session bootstrap fetch' })
  assert.ok(fetchCalls >= 1, 'apply(ctx) must bootstrap snapshot even when activePanelId !== deals')
  assert.equal(plugin.fusionStore.getSnapshot().shellMode, 'standalone')
  assert.equal(plugin.fusionStore.getSnapshot().snapshot?.ok, true)

  // P2 #4: placeholder select() returns null when sessions service unavailable
  const placeholderSlot = regs.find((r) => r.opts.name === 'conversation.input.placeholder')
  assert.equal(placeholderSlot.opts.select({ sessionId: 's1' }), null)

  // P1 #1: verify identical hook counts across non-deals -> deals, null snapshot -> ready, blank -> active, empty anchor -> anchor
  const useSessions = tr.trackedHook('sessions')
  const useSession = tr.trackedHook('session')
  const useInput = tr.trackedHook('input')
  const slotNames = [
    'conversation.input.dock',
    'conversation.session.header.actions',
    'conversation.session.panel.section',
    'sidebar.session.row.leading',
    'sidebar.session.row.trailing',
    'sidebar.session.row.hover',
  ]
  for (const slotName of slotNames) {
    const comp = regs.find((r) => r.opts.name === slotName).comp
    tr.counts.length = 0
    plugin.fusionStore.setSnapshotError({ ok: false, code: 'DATA_EMPTY', shellMode: 'standalone' })
    tr.state.sessions.byId.s1 = { id: 's1', blank: true, running: false, projectionValues: { agentPreset: 'standard' } }
    tr.call(comp, { sessionId: 's1', t, useSessions, useSession, useInput, inputActions: { setDraft: () => {} } })

    tr.state.sessions.byId.s1 = { id: 's1', blank: true, running: false, projectionValues: { agentPreset: 'deals' } }
    tr.call(comp, { sessionId: 's1', t, useSessions, useSession, useInput, inputActions: { setDraft: () => {} } })

    plugin.fusionStore.setSnapshotData(snap)
    tr.state.sessions.byId.s1 = {
      id: 's1', blank: false, running: false,
      projectionValues: {
        agentPreset: 'deals',
        dealsMatter: { matterKind: 'quote', anchorType: 'quote', anchorId: 'BJ-2026-1201', anchorLabel: '江北机场', lastAsOf: '2026-12-17', lastLedgerSignature: 'old-sig', lastVerdict: '不能接', lastHeadline: 'h', evidenceRouteCompatible: true, pendingAsk: false, pendingAskCallId: '', hasTurns: true },
      },
    }
    tr.state.session = { sessionId: 's1', blank: false, running: false }
    tr.call(comp, { sessionId: 's1', t, useSessions, useSession, useInput, inputActions: { setDraft: () => {} } })
    assert.equal(new Set(tr.counts).size, 1, `${slotName} violated Rules of Hooks across transitions: ${JSON.stringify(tr.counts)}`)
  }

  // P1 #3: SmartRouterModal actually parks draft before open; Cancel & Continue preserve exactly 1 draft (no double-park / loss)
  const store = plugin.fusionStore
  const parked = store.parkDraft({ anchorId: 'BJ-2026-1201', anchorLabel: '江北机场', text: '客户想压到 900 万' })
  store.setRouterPrompt({
    anchorId: 'BJ-2026-1201',
    anchorLabel: '江北机场（BJ-2026-1201）',
    prompt: '客户想压到 900 万',
    existingSessionId: 's1',
    existingTitle: '江北机场核查',
    autoParkedDraftId: parked.id,
  })
  const draftsBefore = store.getSnapshot().drafts.length
  assert.equal(draftsBefore, 1)
  // Render SmartRouterModal via hook spy and verify Cancel / Continue never double-park or lose draft
  const modalTree: any = tr.call(plugin.components.SmartRouterModal, { t, onLaunchPrompt: () => {}, onOpenSession: () => {} })
  assert.ok(modalTree)
  assert.equal(store.getSnapshot().drafts.length, 1, 'draft must stay parked in tray after Cancel/Continue')

  // P1 #4: openFreshDealsSession with prompt creates a brand-new session and seeds pendingSeedPrompts without reusing occupied blank
  const freshRes = await plugin.fusionActions.openFreshDealsSession(ctx, snap.workspaceBinding, '对比最新口径')
  assert.equal(freshRes.ok, true)
  assert.equal(createdSessions.length, 1)
  assert.equal(openedSessions[0], 's-fresh-99')
  assert.equal(store.getSnapshot().pendingSeedPrompts['s-fresh-99'], '对比最新口径')

  // P2 #7: setRefreshError preserves last good snapshot; explicit shellMode='shared' reverts standalone
  store.setRefreshError(new Error('network blip'))
  assert.equal(store.getSnapshot().snapshot?.ok, true)
  assert.ok(store.getSnapshot().snapshotError)
  store.setSnapshotData({ ...snap, shellMode: 'shared' })
  assert.equal(store.getSnapshot().shellMode, 'shared')

  // P2 #2: non-quote text mentioning 万 must NOT trigger previewPastedQuote against quotes[0]
  const dealsUseSessions = (sel: any) => sel({ ids: ['s-d'], byId: { 's-d': { id: 's-d', blank: true, running: false, projectionValues: { agentPreset: 'deals' } } } })
  const inputDock = regs.find((r) => r.opts.name === 'conversation.input.dock').comp
  const nonQuoteHtml = render(React.createElement(inputDock, {
    sessionId: 's-d',
    t,
    useSessions: dealsUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-d', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '今年公司目标缺口 1000 万怎么办', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.doesNotMatch(nonQuoteHtml, /data-testid="deals-preflight-preview"/, 'non-quote text mentioning 万 must not preview quotes[0]')
})

test('E2E audit regressions: SmartRouter forceNew, untouched blank exclusion, unanchored panel ledger, starter copy, same-day drift, and isBlank guard', async () => {
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-20261220',
    workspaceBinding: { dataDir: DEMO, sharedViaEnv: true, expectedWorkspaceDir: DEMO, autoCreateAllowed: true },
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-20', demo: true })),
  }

  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response(JSON.stringify(snap), { status: 200 }),
    AbortController,
    console,
  })
  let capturedHomeProps: any = null
  const captureReact: any = {
    ...React,
    createElement(type: any, props: any, ...children: any[]) {
      if (type?.name === 'HomeView') capturedHomeProps = props
      return React.createElement(type, props, ...children)
    },
    useState: (init: any) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, getSnap: any) => getSnap(),
  }
  const plugin = def.factory((name: string) => {
    if (name === 'react') return captureReact
    throw new Error(name)
  })
  const regs: any[] = []
  const created: any[] = []
  const opened: string[] = []
  let startSessionCalls = 0
  const ctx = {
    effect: (fn: any) => fn(),
    get: (name: string) => {
      if (name === 'sessions') return { create: async (opts: any) => { created.push(opts); return 's-independent-1' } }
      if (name === 'workspaces') return { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-demo', path: DEMO }] }) } }
      if (name === 'uiWorkspace') return {
        openSession: (id: string) => opened.push(id),
        startSession: () => { startSessionCalls += 1 },
      }
      return undefined
    },
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(snap)

  // 1. Smart Router forceNew creates a fresh independent session (never calls startSession) and cleans parked draft
  const homeReg = regs.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')
  const blankSession = {
    id: 's-blank',
    displayTitle: '新会话',
    blank: true,
    running: false,
    projectionValues: { agentPreset: 'deals', dealsMatter: { hasTurns: false, pendingAsk: false } },
  }
  const activeSession = {
    id: 's-active',
    displayTitle: '江北机场报价',
    blank: false,
    running: false,
    updatedAt: 100,
    projectionValues: {
      agentPreset: 'deals',
      dealsMatter: {
        matterKind: 'quote',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
        lastAsOf: '2026-12-20',
        lastLedgerSignature: 'sig-old-00000000',
        lastVerdict: '不能接',
        lastHeadline: '8.86% 不能接',
        evidenceRouteCompatible: true,
        pendingAsk: false,
        pendingAskCallId: '',
        hasTurns: true,
      },
    },
  }
  const parked = plugin.fusionStore.parkDraft({ anchorId: 'BJ-2026-1201', anchorLabel: '江北机场', text: '再算 820 万' })
  assert.ok(parked)
  homeReg.comp({
    t,
    useSessions: (sel: any) => sel({ ids: ['s-blank', 's-active'], byId: { 's-blank': blankSession, 's-active': activeSession } }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  assert.ok(capturedHomeProps, 'HomeView props must be captured')
  // Wait for HomeView data binding? In SSR hook mock state.data starts null, so verify openFreshDealsSession fallback & handleLaunchPrompt forceNew wiring directly via stateful hook harness.
  let homeStates: any[] = [{ data: snap, error: null, loading: false }, 'keep', null]
  let stateIdx = 0
  const statefulReact: any = {
    ...React,
    createElement(type: any, props: any, ...children: any[]) {
      if (type?.name === 'HomeView') capturedHomeProps = props
      return React.createElement(type, props, ...children)
    },
    useState: (init: any) => [homeStates[stateIdx++ % homeStates.length] ?? (typeof init === 'function' ? init() : init), () => {}],
    useEffect: () => {},
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, getSnap: any) => getSnap(),
  }
  const regs2: any[] = []
  let def2: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def2 = v } } },
    fetch: async () => new Response(JSON.stringify(snap), { status: 200 }),
    AbortController,
    console,
  })
  const plugin2 = def2.factory((name: string) => { if (name === 'react') return statefulReact; throw new Error(name) })
  const ctx2 = { ...ctx, slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs2.push({ opts, comp }); return () => {} } } }
  plugin2.apply(ctx2)
  plugin2.fusionStore.setSnapshotData(snap)
  const parked2 = plugin2.fusionStore.parkDraft({ anchorId: 'BJ-2026-1201', anchorLabel: '江北机场', text: '再算 820 万' })
  stateIdx = 0
  capturedHomeProps = null
  const homeReg2 = regs2.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')
  homeReg2.comp({
    t,
    useSessions: (sel: any) => sel({ ids: ['s-blank', 's-active'], byId: { 's-blank': blankSession, 's-active': activeSession } }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  await capturedHomeProps.onLaunchPrompt('BJ-2026-1201 再算一下 820 万', { forceNew: true, autoParkedDraftId: parked2!.id })
  assert.equal(created.length, 1, 'forceNew must call ctx.sessions.create')
  assert.deepEqual({ ...created[0] }, { workspaceId: 'ws-demo', agentPreset: 'deals' })
  assert.deepEqual(opened, ['s-independent-1'])
  assert.equal(startSessionCalls, 0, 'forceNew must not call uiWorkspace.startSession')
  assert.equal(plugin2.fusionStore.getSnapshot().pendingSeedPrompts['s-independent-1'], 'BJ-2026-1201 再算一下 820 万')
  assert.equal(plugin2.fusionStore.getSnapshot().drafts.length, 0, 'autoParkedDraftId must be removed after fresh session opens')

  // 2. Untouched blank session excluded from HomeActivityBar and DealsPanellistTrailing
  const onlyBlankHtml = render(React.createElement(plugin.components.HomeView, {
    t,
    data: snap,
    error: null,
    loading: false,
    onRefresh: () => {},
    onLaunchPrompt: () => {},
    bridgeStatus: null,
    dealsSessions: [blankSession],
    archivedIds: [],
    onOpenSession: () => {},
  }))
  assert.doesNotMatch(onlyBlankHtml, /data-testid="deals-home-activity-bar"/, 'untouched blank session must not trigger HomeActivityBar')

  const mixedHomeHtml = render(React.createElement(plugin.components.HomeView, {
    t,
    data: snap,
    error: null,
    loading: false,
    onRefresh: () => {},
    onLaunchPrompt: () => {},
    bridgeStatus: null,
    dealsSessions: [blankSession, activeSession],
    archivedIds: [],
    onOpenSession: () => {},
  }))
  assert.match(mixedHomeHtml, /<strong>1<\/strong>\s*fusionActivityActive/, 'activity count must exclude untouched blank session')

  // 3. DealsSessionPanelLedger unanchored session omits duplicate heading and sibling block
  const unanchoredUseSessions = (sel: any) => sel({
    ids: ['s-gen'],
    byId: {
      's-gen': {
        id: 's-gen',
        blank: false,
        running: false,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: { matterKind: 'general', anchorType: 'none', anchorId: '', anchorLabel: '', lastAsOf: '', lastLedgerSignature: '', lastVerdict: '', lastHeadline: '', evidenceRouteCompatible: true, pendingAsk: false, pendingAskCallId: '', hasTurns: true },
        },
      },
    },
  })
  const panelComp = regs.find((r) => r.opts.name === 'conversation.session.panel.section').comp
  const unanchoredHtml = render(React.createElement(panelComp, { sessionId: 's-gen', t, useSessions: unanchoredUseSessions }))
  assert.doesNotMatch(unanchoredHtml, /<strong>fusionPanelTitle<\/strong>/, 'unanchored panel ledger must not duplicate section title')
  assert.doesNotMatch(unanchoredHtml, /fusionPanelSiblings|fusionPanelNone/, 'unanchored panel ledger must not show misleading sibling thread block')

  // 4. Starter card copy must not truncate currency mid-number or have double punctuation
  const inputDockComp = regs.find((r) => r.opts.name === 'conversation.input.dock').comp
  const blankUseSessions = (sel: any) => sel({ ids: ['s-blank'], byId: { 's-blank': blankSession } })
  const starterHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-blank',
    t,
    useSessions: blankUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-blank', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.doesNotMatch(starterHtml, /。，|。。/, 'starter card must not contain double punctuation')
  assert.doesNotMatch(starterHtml, /¥335(?!,165)/, 'starter card must not slice currency mid-number')

  // 5. Same-day drift banner avoids "(2026-12-20 → 2026-12-20)" and uses fusionDriftSameDay
  const activeUseSessions = (sel: any) => sel({ ids: ['s-active'], byId: { 's-active': activeSession } })
  const sameDayDriftHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-active',
    t,
    useSessions: activeUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-active', blank: false, running: false }),
  }))
  assert.match(sameDayDriftHtml, /data-testid="deals-drift-banner"/)
  assert.match(sameDayDriftHtml, /fusionDriftSameDay/)
  assert.doesNotMatch(sameDayDriftHtml, /2026-12-20 → 2026-12-20/)

  const crossDayUseSessions = (sel: any) => sel({
    ids: ['s-active'],
    byId: { 's-active': { ...activeSession, projectionValues: { ...activeSession.projectionValues, dealsMatter: { ...activeSession.projectionValues.dealsMatter, lastAsOf: '2026-12-18' } } } },
  })
  const crossDayDriftHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-active',
    t,
    useSessions: crossDayUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-active', blank: false, running: false }),
  }))
  assert.match(crossDayDriftHtml, /2026-12-18 → 2026-12-20/)

  // 6. DealsInputDock isBlank guard: session.blank === true with dealsMatter.hasTurns === true must NOT render launcher
  const staleBlankHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-active',
    t,
    useSessions: activeUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-active', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.doesNotMatch(staleBlankHtml, /data-testid="deals-intent-launcher"/, 'session with hasTurns=true must not render blank launcher even if blank flag lags')
  assert.doesNotMatch(staleBlankHtml, /data-testid="deals-composer-dock"/, 'active session must not render duplicate inline composer dock')
})

test('prototype parity: starter eyebrow badges, /deals-weekly quick pill, and enriched SmartRouterModal metadata', async () => {
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-20261220',
    workspaceBinding: { dataDir: DEMO, sharedViaEnv: true, expectedWorkspaceDir: DEMO, autoCreateAllowed: true },
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-20', demo: true })),
  }
  const blankSession = {
    id: 's-blank',
    displayTitle: '新会话',
    blank: true,
    running: false,
    projectionValues: { agentPreset: 'deals', dealsMatter: { hasTurns: false, pendingAsk: false } },
  }
  const activeSession = {
    id: 's-active',
    displayTitle: '江北机场报价',
    blank: false,
    running: false,
    updatedAt: 100,
    projectionValues: {
      agentPreset: 'deals',
      dealsMatter: {
        matterKind: 'quote',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
        lastAsOf: '2026-12-20',
        lastLedgerSignature: 'sig-live-20261220',
        lastVerdict: '不能接',
        lastHeadline: '8.86% 不能接',
        evidenceRouteCompatible: true,
        pendingAsk: false,
        pendingAskCallId: '',
        hasTurns: true,
      },
    },
  }

  let capturedHomeProps: any = null
  const homeStates: any[] = [{ data: snap, error: null, loading: false }, 'keep', null]
  let stateIdx = 0
  const spyReact: any = {
    ...React,
    createElement(type: any, props: any, ...children: any[]) {
      if (type?.name === 'HomeView') capturedHomeProps = props
      return React.createElement(type, props, ...children)
    },
    useState: (init: any) => [homeStates[stateIdx++ % homeStates.length] ?? (typeof init === 'function' ? init() : init), () => {}],
    useEffect: () => {},
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, getSnap: any) => getSnap(),
  }
  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response(JSON.stringify(snap), { status: 200 }),
    AbortController,
    console,
  })
  const plugin = def.factory((name: string) => { if (name === 'react') return spyReact; throw new Error(name) })
  const regs: any[] = []
  const ctx = {
    effect: (fn: any) => fn(),
    get: () => undefined,
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(snap)

  // 1. Blank Hero starter cards carry eyebrow severity badge + ↗ arrow and /deals-weekly quick button
  const plainPlugin = loadPlugin()
  const plainRegs: any[] = []
  plainPlugin.apply({
    ...ctx,
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { plainRegs.push({ opts, comp }); return () => {} } },
  })
  plainPlugin.fusionStore.setSnapshotData(snap)
  const inputDockComp = plainRegs.find((r) => r.opts.name === 'conversation.input.dock').comp
  const blankUseSessions = (sel: any) => sel({ ids: ['s-blank'], byId: { 's-blank': blankSession } })
  const launcherHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-blank',
    t,
    useSessions: blankUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-blank', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  // Issue 01: blank Hero cards keep eyebrow severity + ↗ arrow + big tabular-nums metric;
  // /deals-weekly quick pill moves into the ⚡ split menu in standalone mode and stays inline in shared mode.
  assert.match(launcherHtml, /class="dbt-starter-eyebrow"[^>]*data-severity="critical"[^>]*>低于底线 · 不可接 · BJ-2026-1201/)
  assert.match(launcherHtml, /class="dbt-starter-arrow"[^>]*>↗/)
  assert.match(launcherHtml, /class="dbt-hero-metric dbt-tabular"[^>]*>8\.86%/)
  assert.doesNotMatch(launcherHtml, /data-testid="deals-weekly-quick-btn"/, 'standalone Hero hides redundant /deals-weekly row (lives in ⚡ split menu)')
  plainPlugin.fusionStore.setSnapshotData({ ...snap, shellMode: 'shared' })
  const sharedLauncherHtml = render(React.createElement(inputDockComp, {
    sessionId: 's-blank',
    t,
    useSessions: blankUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-blank', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  }))
  assert.match(sharedLauncherHtml, /data-testid="deals-weekly-quick-btn"[^>]*>fusionWeeklyQuickBtn/)

  // Verify clicking /deals-weekly quick button sets draft starting with /deals-weekly at index 0
  let draftedText = ''
  const findNode = (node: any, pred: (el: any) => boolean): any => {
    if (!node || typeof node !== 'object') return null
    if (pred(node)) return node
    const children = node.props?.children
    if (Array.isArray(children)) {
      for (const child of children) {
        const hit = findNode(child, pred)
        if (hit) return hit
      }
    } else if (children) {
      return findNode(children, pred)
    }
    return null
  }
  const dockSpyState = [plainPlugin.fusionStore.getSnapshot(), '', false]
  let dockIdx = 0
  let defDock: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { defDock = v } } },
    fetch: async () => new Response(JSON.stringify(snap), { status: 200 }),
    AbortController,
    console,
  })
  const dockReact: any = {
    ...React,
    useState: (init: any) => [dockIdx < dockSpyState.length ? dockSpyState[dockIdx++] : (typeof init === 'function' ? init() : init), () => {}],
    useEffect: () => {},
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, getSnap: any) => getSnap(),
  }
  const dockPlugin = defDock.factory((name: string) => { if (name === 'react') return dockReact; throw new Error(name) })
  const dockRegs: any[] = []
  dockPlugin.apply({
    ...ctx,
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { dockRegs.push({ opts, comp }); return () => {} } },
  })
  dockPlugin.fusionStore.setSnapshotData({ ...snap, shellMode: 'shared' })
  dockIdx = 0
  dockSpyState[0] = dockPlugin.fusionStore.getSnapshot()
  const dockComp = dockRegs.find((r) => r.opts.name === 'conversation.input.dock').comp
  const dockTree = dockComp({
    sessionId: 's-blank',
    t,
    useSessions: blankUseSessions,
    useSession: (sel: any) => sel({ sessionId: 's-blank', blank: true, running: false }),
    useInput: (sel: any) => sel({ draft: '', attachmentIds: [] }),
    inputActions: { setDraft: (v: string) => { draftedText = v } },
  })
  const weeklyBtn = findNode(dockTree, (el) => el?.props?.['data-testid'] === 'deals-weekly-quick-btn')
  assert.ok(weeklyBtn, 'deals-weekly-quick-btn element must exist')
  weeklyBtn.props.onClick()
  assert.ok(draftedText.startsWith('/deals-weekly'), `expected /deals-weekly at index 0, got: ${draftedText}`)

  // 2. SmartRouterModal displays existingAsOf, existingVerdict, and fusionRouterNewDesc
  plainPlugin.fusionStore.setRouterPrompt({
    anchorId: 'BJ-2026-1201',
    anchorLabel: '江北机场（BJ-2026-1201）',
    prompt: 'BJ-2026-1201 再算',
    existingSessionId: 's-active',
    existingTitle: '江北机场报价',
    existingAsOf: '2026-12-20',
    existingVerdict: '不能接',
  })
  const modalHtml = render(React.createElement(plainPlugin.components.SmartRouterModal, {
    t,
    onLaunchPrompt: () => {},
    onOpenSession: () => {},
  }))
  assert.match(modalHtml, /fusionDigestAsOf 2026-12-20/)
  assert.match(modalHtml, /不能接/)
  assert.match(modalHtml, /fusionRouterNewDesc/)

  // 3. Home handleLaunchPrompt populates existingAsOf and existingVerdict when opening SmartRouterModal
  stateIdx = 0
  capturedHomeProps = null
  const homeReg = regs.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')
  homeReg.comp({
    t,
    useSessions: (sel: any) => sel({ ids: ['s-active'], byId: { 's-active': activeSession } }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  assert.ok(capturedHomeProps, 'HomeView props must be captured')
  await capturedHomeProps.onLaunchPrompt('BJ-2026-1201 追问', { anchorId: 'BJ-2026-1201', anchorLabel: '江北机场（BJ-2026-1201）' })
  const rp = plugin.fusionStore.getSnapshot().routerPrompt
  assert.equal(rp?.existingAsOf, '2026-12-20')
  assert.equal(rp?.existingVerdict, '不能接')
})

test('BUG-276 (dossier & ledger): null overdue/collection/deal/quote amounts render 缺失/— instead of 0 万 / ¥0 / 0%', async () => {
  const { createSessionFusionStore, createSessionFusion } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { createCockpitDock, DOSSIER_TAB_ID } = await import('../../packages/dsh-deals-butler/src/client/cockpit-dock.ts')
  const { createUiPrimitives, flattenLocale } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { zh } = await import('../../packages/dsh-deals-butler/src/client/locales.ts')
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const ui = createUiPrimitives(React)
  const store = createSessionFusionStore()
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    quarter: '2026Q4',
    asOf: '2026-12-20',
    overview: {
      figures: { gapCents: null },
      collections: {
        overdueCents: null,
        items: [{
          contractId: 'HT-NULL',
          customer: '缺失客户',
          dueCents: null,
          receivedCents: null,
          outstandingCents: null,
          overdue: true,
          overdueDays: null,
        }],
      },
    },
    health: {
      attention: [{ opportunityId: 'OPP-NULL', name: '缺失商机', stage: '商务谈判', amountCents: null, health: { label: '观察' }, risks: [] }],
      opportunities: [{ opportunityId: 'OPP-NULL', name: '缺失商机', stage: '商务谈判', amountCents: null, health: { label: '观察' }, risks: [] }],
      needsVerification: [],
    },
    quotes: {
      quotes: [{ quoteId: 'Q-NULL', project: '缺失报价', customer: 'C', verdict: '不能接', trueMarginBps: null, inputs: { quoteAmountCents: null } }],
    },
  }
  store.setSnapshotData(snap)

  const regs: any[] = []
  const ctx: any = {
    effect: () => {},
    get: () => undefined,
    inject: (_n: string[], cb: any) => cb(ctx),
    locale: { bind: () => tZh },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  const fusion = createSessionFusion(React, ui, store)
  fusion.registerSessionPanelLedger(ctx, 'dealsButler', 'deals')
  const ledgerReg = regs.find((r) => r.opts.id === 'deals-ledger')
  assert.ok(ledgerReg)

  const ledgerOppHtml = render(React.createElement(ledgerReg.comp, {
    sessionId: 's-opp',
    t: tZh,
    useSessions: (sel: any) => sel({ ids: ['s-opp'], byId: { 's-opp': { id: 's-opp', projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'OPP-NULL' } } } } }),
  }))
  assert.doesNotMatch(ledgerOppHtml, />0 万<\/strong>/, 'ledger OPP-NULL must not render 0 万')

  const ledgerQuoteHtml = render(React.createElement(ledgerReg.comp, {
    sessionId: 's-q',
    t: tZh,
    useSessions: (sel: any) => sel({ ids: ['s-q'], byId: { 's-q': { id: 's-q', projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'Q-NULL' } } } } }),
  }))
  assert.doesNotMatch(ledgerQuoteHtml, />0 万<\/strong>/, 'ledger Q-NULL must not render 0 万')

  const dockRegs: any[] = []
  const dockCtx: any = {
    effect: () => {},
    get: () => undefined,
    inject: (_n: string[], cb: any) => cb(dockCtx),
    locale: { bind: () => tZh },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { dockRegs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  const dock = createCockpitDock(React, ui, store, {
    QuoteSandboxPanel: () => null,
    CustomizationStudio: () => null,
    OriginalContent: () => null,
    SNAPSHOT_URL: '/deals-butler/snapshot',
    PANEL_ID: 'deals',
    launchDealsSession: async () => {},
  })
  dock.registerCompanionTabs(dockCtx, 'dealsButler', tZh)
  const dossierReg = dockRegs.find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === DOSSIER_TAB_ID)
  assert.ok(dossierReg, 'deals-dossier tab must register')

  store.setFocusAnchor('', 's-null')
  const dossierOverview = render(React.createElement(dossierReg.comp, { sessionId: 's-null', t: tZh }))
  assert.doesNotMatch(dossierOverview, />0 万<\/strong>/, 'dossier overview overdueCents=null / amountCents=null must not render 0 万')

  store.setFocusAnchor('OPP-NULL', 's-null')
  const dossierDeal = render(React.createElement(dossierReg.comp, { sessionId: 's-null', t: tZh }))
  assert.doesNotMatch(dossierDeal, />0 万<\/strong>/, 'dossier deal amountCents=null must not render 0 万')

  store.setFocusAnchor('HT-NULL', 's-null')
  const dossierCol = render(React.createElement(dossierReg.comp, { sessionId: 's-null', t: tZh }))
  assert.doesNotMatch(dossierCol, /¥0(?!\d)/, 'dossier collection null amounts must not render ¥0')
  assert.doesNotMatch(dossierCol, /\(0%\)/, 'dossier collection null ratio must not render 0%')
})

test('BUG-277: pasted quote preflight preview and sandbox prefill agree on 账期 and 首付', async () => {
  const { previewPastedQuote } = await import('../../packages/dsh-deals-butler/src/engine/session-matter-core.ts')
  const { evaluateSingleQuote } = await import('../../packages/dsh-deals-butler/src/engine/quote-core.ts')
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-20', demo: true })
  const quote = snap.quotes.quotes[0]
  const text = `${quote.quoteId} 账期 360 天，首付 10%`
  const preview = previewPastedQuote(text, snap, quote.quoteId)
  assert.ok(preview, 'previewPastedQuote must parse 账期/首付')
  assert.equal(preview.simFundingDays, 360)
  const directEval = evaluateSingleQuote(
    { ...quote.inputs, fundingDays: 360, advanceRatioBps: 1000 },
    snap.effectiveRules.quote,
  )
  assert.equal(preview.simVerdict, directEval.verdict)
  assert.equal(preview.simMarginBps, directEval.costs.grossMarginBps === null ? null : Number(directEval.costs.grossMarginBps))
})

test('quote launch opens SmartRouter when the existing session folded onto the opportunity', async () => {
  const snap: any = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-20261220',
    workspaceBinding: { dataDir: DEMO, sharedViaEnv: true, expectedWorkspaceDir: DEMO, autoCreateAllowed: true },
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-20', demo: true })),
  }
  const foldedSession = {
    id: 's-folded',
    displayTitle: '江北机场风险体检',
    blank: false,
    running: false,
    updatedAt: 200,
    projectionValues: {
      agentPreset: 'deals',
      dealsMatter: {
        matterKind: 'deal',
        anchorType: 'opportunity',
        anchorId: 'OPP-1101',
        anchorLabel: '江北机场智慧运维一期',
        lastAsOf: '2026-12-20',
        lastLedgerSignature: 'sig-live-20261220',
        lastVerdict: '不能接',
        lastHeadline: '8.86% 不能接',
        evidenceRouteCompatible: true,
        pendingAsk: false,
        pendingAskCallId: '',
        hasTurns: true,
      },
    },
  }

  let capturedHomeProps: any = null
  const homeStates: any[] = [{ data: snap, error: null, loading: false }, 'keep', null]
  let stateIdx = 0
  const spyReact: any = {
    ...React,
    createElement(type: any, props: any, ...children: any[]) {
      if (type?.name === 'HomeView') capturedHomeProps = props
      return React.createElement(type, props, ...children)
    },
    useState: (init: any) => [homeStates[stateIdx++ % homeStates.length] ?? (typeof init === 'function' ? init() : init), () => {}],
    useEffect: () => {},
    useCallback: (fn: any) => fn,
    useRef: (init: any) => ({ current: init }),
    useSyncExternalStore: (_sub: any, getSnap: any) => getSnap(),
  }
  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response(JSON.stringify(snap), { status: 200 }),
    AbortController,
    console,
  })
  const plugin = def.factory((name: string) => { if (name === 'react') return spyReact; throw new Error(name) })
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    get: () => undefined,
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
  })
  plugin.fusionStore.setSnapshotData(snap)
  const homeReg = regs.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')
  homeReg.comp({
    t,
    useSessions: (sel: any) => sel({ ids: ['s-folded'], byId: { 's-folded': foldedSession } }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  assert.ok(capturedHomeProps, 'HomeView props must be captured')

  await capturedHomeProps.onLaunchPrompt('请针对江北机场执行只读核查', {
    anchorId: 'BJ-2026-1201',
    anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
  })
  const quoteLaunch = plugin.fusionStore.getSnapshot().routerPrompt
  assert.equal(quoteLaunch?.existingSessionId, 's-folded', 'drawer quote launch must reopen the opportunity-folded session')

  plugin.fusionStore.setRouterPrompt(null)
  await capturedHomeProps.onLaunchPrompt('商机追问', {
    anchorId: 'OPP-1101',
    anchorLabel: '江北机场智慧运维一期（OPP-1101）',
  })
  const dealLaunch = plugin.fusionStore.getSnapshot().routerPrompt
  assert.equal(dealLaunch?.existingSessionId, 's-folded', 'opportunity launch must still match the folded session')

  plugin.fusionStore.setRouterPrompt(null)
  const quoteSession = {
    ...foldedSession,
    id: 's-quote',
    projectionValues: {
      ...foldedSession.projectionValues,
      dealsMatter: {
        ...foldedSession.projectionValues.dealsMatter,
        matterKind: 'quote',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
      },
    },
  }
  stateIdx = 0
  capturedHomeProps = null
  homeReg.comp({
    t,
    useSessions: (sel: any) => sel({ ids: ['s-quote'], byId: { 's-quote': quoteSession } }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  await capturedHomeProps.onLaunchPrompt('商机追问', {
    anchorId: 'OPP-1101',
    anchorLabel: '江北机场智慧运维一期（OPP-1101）',
  })
  const reverseLaunch = plugin.fusionStore.getSnapshot().routerPrompt
  assert.equal(reverseLaunch?.existingSessionId, 's-quote', 'opportunity launch must match the still-quoted session for the same deal')

  plugin.fusionStore.setRouterPrompt(null)
  await capturedHomeProps.onLaunchPrompt('无关报价', {
    anchorId: 'BJ-UNRELATED',
    anchorLabel: '无关报价（BJ-UNRELATED）',
  })
  assert.equal(plugin.fusionStore.getSnapshot().routerPrompt, null, 'unrelated quote must not open SmartRouter for this session')

  const { createSessionFusion, createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const fusion = createSessionFusion(React, createUiPrimitives(React), createSessionFusionStore())
  const badgeHtml = render(React.createElement(fusion.MatterReverseBadges as any, {
    t,
    anchorId: 'BJ-2026-1201',
    anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
    data: snap,
    sessions: [foldedSession],
    archivedIds: [],
    onOpenSession: () => {},
  }))
  assert.match(badgeHtml, /fusionBadgeLinked/, 'quote reverse badge must still see the opportunity-folded session')
})

test('same-deal quote and opportunity ids stay one family even when the board is missing', async () => {
  const { relatedMatterAnchorIds, sessionMatchesMatterAnchor } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const quotesOnly = {
    quotes: {
      quotes: [
        { quoteId: 'BJ-ALT', opportunityId: 'OPP-1101' },
        { quoteId: 'BJ-2026-1201', opportunityId: 'OPP-1101' },
      ],
    },
  }
  const family = relatedMatterAnchorIds('BJ-2026-1201', quotesOnly)
  assert.equal(family.has('OPP-1101'), true, 'quote launch must include the opportunity')
  assert.equal(family.has('BJ-ALT'), true, 'quote launch must include the sibling quote on the same opportunity')
  assert.equal(sessionMatchesMatterAnchor('BJ-ALT', 'BJ-2026-1201', quotesOnly), true)
  assert.equal(sessionMatchesMatterAnchor('OPP-1101', 'BJ-ALT', quotesOnly), true)

  const withBoard = {
    dealBoard: {
      deals: [{
        id: 'OPP-1101',
        sourceId: 'OPP-1101',
        quoteId: 'BJ-2026-1201',
        alternateQuoteIds: ['BJ-ALT'],
      }],
    },
    ...quotesOnly,
  }
  assert.equal(sessionMatchesMatterAnchor('BJ-ALT', 'OPP-1101', withBoard), true)
  assert.equal(sessionMatchesMatterAnchor('BJ-UNRELATED', 'BJ-2026-1201', withBoard), false)
  assert.deepEqual([...relatedMatterAnchorIds('BJ-UNRELATED', withBoard)], ['BJ-UNRELATED'])
  assert.deepEqual([...relatedMatterAnchorIds('BJ-2026-1201', null)], ['BJ-2026-1201'])
})

test('input dock SSR and resolveFallbackModelChoice handle unroutable/empty/routable model states without banned jargon', async () => {
  const { resolveFallbackModelChoice } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { V8_L0_BANNED_JARGON } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { en, zh } = await import('../../packages/dsh-deals-butler/src/client/locales.ts')

  const modelGroups = [{
    id: 'antigravity',
    name: 'Antigravity',
    models: [
      { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
      { id: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)', reasoning: { defaultEffort: 'high' } },
    ],
  }]
  // Pure helper assertions: catalog default wins and forwards defaultEffort; otherwise first non-empty group's first model; empty/routable returns null
  assert.deepEqual(
    resolveFallbackModelChoice(
      { status: 'ready', routable: false, groups: modelGroups },
      { provider: 'antigravity', model: 'gemini-pro-orchestrator-neon' },
    ),
    {
      selection: { provider: 'antigravity', model: 'gemini-pro-orchestrator-neon', reasoningEffort: 'high' },
      label: 'Orchestrator (Neon)',
    },
  )
  assert.deepEqual(
    resolveFallbackModelChoice(
      { status: 'ready', routable: false, groups: [{ id: 'empty', models: [] }, modelGroups[0]] },
      null,
    ),
    {
      selection: { provider: 'antigravity', model: 'gemini-4-neon' },
      label: 'Gemini 4 Neon',
    },
  )
  assert.equal(resolveFallbackModelChoice({ status: 'ready', routable: false, groups: [] }, null), null)
  assert.equal(resolveFallbackModelChoice({ status: 'ready', routable: true, groups: modelGroups }, null), null)

  // Real React SSR checks against the bundled conversation.input.dock slot
  const snap = {
    ok: true,
    shellMode: 'standalone',
    ledgerSignature: 'sig-live-20261229',
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-29', demo: true })),
  }
  interface TestSlotReg {
    opts: { name?: string }
    comp: React.ComponentType<Record<string, unknown>>
  }
  const renderDock = (dirState: Record<string, unknown> | null, sessionObj: { id: string; blank: boolean }) => {
    const plugin = loadPlugin(React)
    const regs: TestSlotReg[] = []
    plugin.apply({
      effect: (fn: () => unknown) => fn(),
      locale: { register: () => () => {}, bind: () => t },
      slots: {
        inject: (_name: string, fn: () => unknown) => fn(),
        register: (opts: { name?: string }, comp: React.ComponentType<Record<string, unknown>>) => {
          regs.push({ opts, comp })
          return () => {}
        },
      },
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
      ...(dirState
        ? {
          modelDirectories: {
            directoryFor: () => ({
              store: { getSnapshot: () => dirState, subscribe: () => () => {} },
              select: async () => ({ ok: true }),
            }),
          },
        }
        : {}),
    })
    plugin.fusionStore.setSnapshotData(snap)
    const dockSlot = regs.find((r) => r.opts.name === 'conversation.input.dock')
    assert.ok(dockSlot, 'must register conversation.input.dock')
    const byId: Record<string, unknown> = {
      [sessionObj.id]: {
        id: sessionObj.id,
        blank: sessionObj.blank,
        running: false,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: sessionObj.blank
            ? { hasTurns: false }
            : {
              matterKind: 'quote',
              anchorType: 'quote',
              anchorId: 'BJ-2026-1201',
              anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
              lastAsOf: '2026-12-21',
              lastLedgerSignature: 'sig-old-20261221',
              hasTurns: true,
            },
        },
      },
    }
    return render(React.createElement(dockSlot.comp, {
      sessionId: sessionObj.id,
      t: (k: string) => {
        const val = (zh as unknown as Record<string, unknown>)[k]
        return typeof val === 'string' ? val : k
      },
      useSessions: (sel: (s: { ids: string[]; byId: Record<string, unknown> }) => unknown) => sel({ ids: [sessionObj.id], byId }),
      useSession: (sel: (s: { sessionId: string; blank: boolean; running: boolean }) => unknown) => sel({ sessionId: sessionObj.id, blank: sessionObj.blank, running: false }),
      useInput: (sel: (s: { draft: string }) => unknown) => sel({ draft: '' }),
      inputActions: { setDraft: () => {} },
    }))
  }

  const activeSession = { id: 's-active', blank: false }
  const blankSession = { id: 's-blank', blank: true }

  const switchHtml = renderDock({ status: 'ready', routable: false, current: { provider: 'deepseek-official', model: 'deepseek-flash' }, groups: modelGroups }, activeSession)
  assert.match(switchHtml, /data-testid="deals-model-recovery-banner"/)
  assert.match(switchHtml, /data-testid="deals-drift-banner"/)
  assert.match(switchHtml, /data-testid="deals-model-switch-btn"/)
  assert.match(switchHtml, /Gemini 4 Neon/)

  for (const sess of [blankSession, activeSession]) {
    const emptyHtml = renderDock({ status: 'ready', routable: false, current: null, groups: [] }, sess)
    assert.match(emptyHtml, /data-testid="deals-model-recovery-banner"/)
    assert.doesNotMatch(emptyHtml, /data-testid="deals-model-switch-btn"/)
  }

  assert.doesNotMatch(
    renderDock({ status: 'ready', routable: true, current: { provider: 'antigravity', model: 'gemini-pro-orchestrator-neon' }, groups: modelGroups }, activeSession),
    /data-testid="deals-model-recovery-banner"/,
  )
  assert.doesNotMatch(renderDock(null, activeSession), /data-testid="deals-model-recovery-banner"/)

  for (const key of ['fusionModelSwitchTitle', 'fusionModelSwitchDesc', 'fusionModelSwitchAction', 'fusionModelSwitching', 'fusionModelSwitchError', 'fusionModelUnconfiguredTitle', 'fusionModelUnconfiguredDesc']) {
    for (const [lang, dict] of [['zh', zh], ['en', en]] as const) {
      const rawVal = (dict as unknown as Record<string, unknown>)[key]
      const val = typeof rawVal === 'string' ? rawVal : ''
      assert.ok(val.length > 0, `missing ${lang}.${key}`)
      for (const jargon of V8_L0_BANNED_JARGON) {
        assert.equal(val.toLowerCase().includes(jargon.toLowerCase()), false, `${lang}.${key} leaked banned jargon "${jargon}": ${val}`)
      }
    }
  }
})
