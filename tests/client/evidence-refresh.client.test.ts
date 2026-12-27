import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { createSessionDeskView } from '../../packages/dsh-deals-butler/src/client/session-desk-view.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { handleStackedDialogKeyDown } from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'
import { find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
const t = (key: string) => key
const OriginalContent = ({ result }: any) => hookReact.createElement('span', null, result.text)

for (const [label, returnedId] of [['missing', undefined], ['wrong', 'ev_other'], ['non-string', 42]] as const) {
  test(`desk rejects a successful response with ${label} evidence identity`, async () => {
    const previous = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, evidenceId: returnedId, text: 'UNTRUSTED BODY' }))) as typeof fetch
    try {
      const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), createSessionFusionStore(), { OriginalContent, QuoteSandboxPanel: () => null, DealCanvasPanel: () => null, PANEL_ID: 'deals' })
      const root = mount(desk.InlineEvidenceViewer, { t, item: { evidenceId: 'ev_a', file: 'a.md' }, asOf: '2026-12-18', quarter: '2026Q4', onClose() {} })
      await flush()
      assert.doesNotMatch(html(root.element), /UNTRUSTED BODY/)
      assert.match(html(root.element), /originalFailed/)
      root.unmount()
    } finally { globalThis.fetch = previous }
  })
}

test('drawer refresh keeps evidence identity and version aligned and ignores late responses', async () => {
  const snapshot = await buildHomeSnapshot(resolve('deals-workspace/生意管家'), { asOf: '2026-12-18', demo: true })
  const base = snapshot.dealBoard.deals.find((d) => d.evidences.some((e) => e.evidenceId))!
  const old = { ...base.evidences.find((e) => e.evidenceId)!, file: 'old.md' }
  const newer = { ...old, evidenceId: 'ev_new', file: 'new.md' }
  const pending: Array<{ url: string; resolve: (value: Response) => void }> = []
  const previous = globalThis.fetch
  const previousDocument = globalThis.document
  Object.assign(globalThis, { document: { activeElement: null, addEventListener() {}, removeEventListener() {}, getElementById() { return null } } })
  globalThis.fetch = ((url: string) => new Promise<Response>((resolve) => pending.push({ url, resolve }))) as typeof fetch
  const answer = (index: number, text: string) => pending[index].resolve(new Response(JSON.stringify({ ok: true, evidenceId: new URL(pending[index].url, 'http://localhost').searchParams.get('id'), text }), { status: 200 }))
  try {
    const ui = createUiPrimitives(hookReact)
    const { DealBriefDrawer } = createDealBriefDrawer(hookReact as never, ui, { QuoteSandboxPanel: () => null, OriginalContent })
    const deal = { ...base, evidences: [old] }
    let closed = 0
    const props = { t, deal, allDeals: [deal], data: { ...snapshot, ledgerSignature: 'v1' }, qualifyOverrides: {}, onToggleQualify() {}, onSelectDeal() {}, onClose() { closed++ }, onOpenEvidence() {} }
    const root = mount(DealBriefDrawer, props)
    root.act(() => find(root.element, (n) => n.props?.['data-testid'] === 'v8-open-evidence-btn').props.onClick())
    answer(0, 'OLD BODY'); await flush()
    assert.match(html(root.element), /OLD BODY/)
    const changed = { ...deal, evidences: [newer] }
    root.setProps({ ...props, deal: changed, allDeals: [changed], data: { ...props.data, ledgerSignature: 'v2' } })
    assert.doesNotMatch(html(root.element), /OLD BODY/)
    assert.equal(pending.length, 2)
    assert.match(pending[1].url, /id=ev_new/)
    answer(1, 'NEW BODY'); await flush()
    assert.match(html(root.element), /NEW BODY/)
    // Even an unchanged signature cannot make a newly received snapshot reuse old text.
    root.setProps({ ...props, deal: changed, allDeals: [changed], data: { ...props.data, ledgerSignature: 'v2' } })
    assert.doesNotMatch(html(root.element), /NEW BODY/)
    assert.equal(pending.length, 3)
    root.setProps({ ...props, deal: { ...deal, evidences: [] }, data: { ...props.data, ledgerSignature: 'v4' } })
    answer(2, 'LATE BODY'); await flush()
    assert.doesNotMatch(html(root.element), /LATE BODY|v8-drawer-original-view/)
    root.act(() => { handleStackedDialogKeyDown('v8-deal-drawer', { key: 'Escape' }) })
    assert.equal(closed, 1, 'one Escape closes the drawer when refreshed evidence is empty')
    root.setProps({ ...props, deal, data: { ...props.data, ledgerSignature: 'v5' } })
    root.act(() => find(root.element, (n) => n.props?.['data-testid'] === 'v8-open-evidence-btn').props.onClick())
    const other = { ...deal, id: `${deal.id}-other`, evidences: [newer] }
    root.setProps({ ...props, deal: other, allDeals: [other], data: { ...props.data, ledgerSignature: 'v6' } })
    answer(3, 'WRONG DEAL'); await flush()
    assert.doesNotMatch(html(root.element), /WRONG DEAL|v8-drawer-original-view/)
    root.unmount()
  } finally { globalThis.fetch = previous; Object.assign(globalThis, { document: previousDocument }) }
})

test('desk evidence refresh invalidates old body even for same ID and ignores late requests', async () => {
  const pending: Array<{ url: string; resolve: (value: Response) => void }> = []
  const previous = globalThis.fetch
  globalThis.fetch = ((url: string) => new Promise<Response>((resolve) => pending.push({ url, resolve }))) as typeof fetch
  const answer = (index: number, text: string) => pending[index].resolve(new Response(JSON.stringify({ ok: true, evidenceId: new URL(pending[index].url, 'http://localhost').searchParams.get('id'), text }), { status: 200 }))
  try {
    const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), createSessionFusionStore(), { OriginalContent, QuoteSandboxPanel: () => null, DealCanvasPanel: () => null, PANEL_ID: 'deals' })
    const props = { t, item: { evidenceId: 'ev_a', file: 'old.md' }, asOf: '2026-12-18', quarter: '2026Q4', version: 'v1', onClose() {} }
    const root = mount(desk.InlineEvidenceViewer, props)
    answer(0, 'OLD BODY'); await flush()
    assert.match(html(root.element), /OLD BODY/)
    root.setProps({ ...props, item: { ...props.item, file: 'new.md' }, version: 'v2' })
    assert.doesNotMatch(html(root.element), /OLD BODY/)
    assert.equal(pending.length, 2)
    root.setProps({ ...props, item: { evidenceId: 'ev_b', file: 'b.md' }, version: 'v3' })
    answer(1, 'LATE BODY'); await flush()
    assert.doesNotMatch(html(root.element), /LATE BODY/)
    answer(2, 'NEW BODY'); await flush()
    assert.match(html(root.element), /NEW BODY/)
    root.setProps({ ...props, scope: 'session' })
    assert.doesNotMatch(html(root.element), /NEW BODY/)
    assert.equal(pending.length, 4, 'scope changes trigger a fresh request')
    root.unmount()
  } finally { globalThis.fetch = previous }
})

function deskSessionProps(sessionId: string, sessions: Record<string, any>, extra: Record<string, any> = {}) {
  return {
    t,
    sessionId,
    useSessions: (sel: any) => sel({ byId: sessions }),
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'same' } },
    completeViewRequest() {},
    ...extra,
  }
}

function auditSession(file: string, excerpt: string) {
  return {
    projectionValues: {
      dealsMatter: { anchorId: 'overview' },
      dealsAudit: {
        entries: [{
          schemaVersion: 2, kind: 'workflow-audit', callId: 'same', workflowId: 'wf-test', title: '联审',
          mode: 'live', status: 'degraded', verdict: '待核实', asOf: '2026-12-18', quarter: '2026Q4',
          ledgerSignature: '0123456789abcdef', dataDir: '/demo', evidenceRouteCompatible: true, headline: '',
          humanApprovalNeeded: false, steps: [],
          gateSummary: { total: 0, passed: 0, retried: 0, downgraded: 0, escalated: 0, blocked: 0, invariantTotal: 0, policyTotal: 0 },
          clarifyQuestions: [],
          evidenceChips: [{ evidenceId: 'ev_same', kind: 'document', file, locator: 'p1', excerpt, verified: false }],
        }],
      },
      dealsCanvas: { entries: [] },
    },
  }
}

function canvasSession(file: string, excerpt: string) {
  return {
    projectionValues: {
      dealsMatter: { anchorId: 'overview' },
      dealsAudit: { entries: [] },
      dealsCanvas: {
        entries: [{
          callId: 'same', title: '画布', dealId: 'OPP-1', asOf: '2026-12-18',
          evidenceChips: [{ evidenceId: 'ev_same', kind: 'document', file, locator: 'p1', excerpt, verified: false }],
        }],
      },
    },
  }
}

test('desk session switch drops the previous session evidence title and body', async () => {
  const pending: Array<{ url: string; resolve: (value: Response) => void }> = []
  const previous = globalThis.fetch
  globalThis.fetch = ((url: string) => new Promise<Response>((resolve) => pending.push({ url, resolve }))) as typeof fetch
  const answer = (index: number, text: string) => pending[index].resolve(new Response(JSON.stringify({ ok: true, evidenceId: new URL(pending[index].url, 'http://localhost').searchParams.get('id'), text }), { status: 200 }))
  try {
    const snapshot = {
      ok: true, asOf: '2026-12-18', quarter: '2026Q4',
      overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
      health: { attention: [], needsVerification: [], opportunities: [] },
      quotes: { quotes: [] },
    }
    const store = createSessionFusionStore()
    store.setSnapshotData(snapshot)
    const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), store, {
      OriginalContent, QuoteSandboxPanel: () => null, DealCanvasPanel: ({ onOpenEvidence, meta }: any) => hookReact.createElement('button', { type: 'button', className: 'dbt-evidence-btn', onClick: () => onOpenEvidence(meta.evidenceChips[0]) }, meta.evidenceChips[0].file),
      PANEL_ID: 'deals',
    })
    const Desk = desk.makeSessionDeskComponent({}, t)
    const sessions = { s1: auditSession('first.md', 'FIRST EXCERPT'), s2: auditSession('second.md', 'SECOND EXCERPT') }
    const root = mount(Desk, deskSessionProps('s1', sessions))
    root.act(() => find(root.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn').props.onClick())
    const opened = find(root.element, (n) => n.type === desk.InlineEvidenceViewer)
    assert.ok(opened, 's1 audit chip must open the inline viewer')
    assert.equal(opened.props.item.file, 'first.md')
    const viewer = mount(desk.InlineEvidenceViewer, opened.props)
    answer(0, 'FIRST BODY'); await flush()
    assert.match(html(viewer.element), /first\.md/)
    assert.match(html(viewer.element), /FIRST BODY/)

    root.setProps(deskSessionProps('s2', sessions))
    const switched = find(root.element, (n) => n.type === desk.InlineEvidenceViewer)
    if (switched) viewer.setProps(switched.props)
    else viewer.unmount()
    assert.equal(switched, null, 'switching sessionId must drop the previous evidence selection during render')
    assert.doesNotMatch(html(root.element), /first\.md|FIRST EXCERPT|FIRST BODY/)
    if (switched) {
      assert.doesNotMatch(html(viewer.element), /first\.md|FIRST BODY/)
      viewer.unmount()
    }

    root.act(() => find(root.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn').props.onClick())
    const next = find(root.element, (n) => n.type === desk.InlineEvidenceViewer)
    assert.ok(next, 's2 can open its own evidence after the switch')
    assert.equal(next.props.item.file, 'second.md')
    assert.notEqual(next.props.owner, undefined, 'desk must bind the viewer to a session/source owner')
    const nextViewer = mount(desk.InlineEvidenceViewer, next.props)
    answer(pending.length - 1, 'SECOND BODY'); await flush()
    assert.match(html(nextViewer.element), /second\.md/)
    assert.match(html(nextViewer.element), /SECOND BODY/)
    assert.doesNotMatch(html(nextViewer.element), /first\.md|FIRST BODY/)
    nextViewer.unmount()
    root.unmount()

    const lateRoot = mount(Desk, deskSessionProps('s1', sessions))
    lateRoot.act(() => find(lateRoot.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn').props.onClick())
    const lateOpened = find(lateRoot.element, (n) => n.type === desk.InlineEvidenceViewer)
    const lateViewer = mount(desk.InlineEvidenceViewer, lateOpened.props)
    const lateIndex = pending.length - 1
    lateRoot.setProps(deskSessionProps('s2', sessions))
    const lateSwitched = find(lateRoot.element, (n) => n.type === desk.InlineEvidenceViewer)
    if (lateSwitched) lateViewer.setProps(lateSwitched.props)
    else lateViewer.unmount()
    answer(lateIndex, 'LATE FIRST BODY'); await flush()
    assert.equal(lateSwitched, null, 'an in-flight s1 body must not keep the viewer open after the session switch')
    assert.doesNotMatch(html(lateRoot.element), /first\.md|LATE FIRST BODY|FIRST BODY/)
    if (lateSwitched) {
      assert.doesNotMatch(html(lateViewer.element), /LATE FIRST BODY|first\.md/)
      lateViewer.unmount()
    }
    lateRoot.unmount()
  } finally { globalThis.fetch = previous }
})

test('desk canvas session switch drops the previous canvas evidence and ignores late bodies', async () => {
  const pending: Array<{ url: string; resolve: (value: Response) => void }> = []
  const previous = globalThis.fetch
  globalThis.fetch = ((url: string) => new Promise<Response>((resolve) => pending.push({ url, resolve }))) as typeof fetch
  const answer = (index: number, text: string) => pending[index].resolve(new Response(JSON.stringify({ ok: true, evidenceId: new URL(pending[index].url, 'http://localhost').searchParams.get('id'), text }), { status: 200 }))
  try {
    const snapshot = {
      ok: true, asOf: '2026-12-18', quarter: '2026Q4',
      overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
      health: { attention: [], needsVerification: [], opportunities: [] },
      quotes: { quotes: [] },
    }
    const store = createSessionFusionStore()
    store.setSnapshotData(snapshot)
    const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), store, {
      OriginalContent, QuoteSandboxPanel: () => null,
      DealCanvasPanel: ({ onOpenEvidence, meta }: any) => hookReact.createElement('button', { type: 'button', className: 'dbt-evidence-btn', onClick: () => onOpenEvidence(meta.evidenceChips[0]) }, meta.evidenceChips[0].file),
      PANEL_ID: 'deals',
    })
    const Desk = desk.makeSessionDeskComponent({}, t)
    const sessions = { s1: canvasSession('first.md', 'FIRST EXCERPT'), s2: canvasSession('second.md', 'SECOND EXCERPT') }
    const root = mount(Desk, deskSessionProps('s1', sessions))
    const canvas = find(root.element, (n) => typeof n.type === 'function' && n.props?.meta?.callId === 'same' && typeof n.props?.onOpenEvidence === 'function')
    assert.ok(canvas, 's1 canvas panel must expose session evidence')
    root.act(() => canvas.props.onOpenEvidence(canvas.props.meta.evidenceChips[0]))
    const opened = find(root.element, (n) => n.type === desk.InlineEvidenceViewer)
    assert.equal(opened.props.item.file, 'first.md')
    assert.equal(opened.props.scope, 'session')
    const viewer = mount(desk.InlineEvidenceViewer, opened.props)
    root.setProps(deskSessionProps('s2', sessions))
    const switched = find(root.element, (n) => n.type === desk.InlineEvidenceViewer)
    if (switched) viewer.setProps(switched.props)
    else viewer.unmount()
    assert.equal(switched, null)
    assert.doesNotMatch(html(root.element), /first\.md|FIRST EXCERPT/)
    answer(0, 'LATE FIRST BODY'); await flush()
    if (switched) {
      assert.doesNotMatch(html(viewer.element), /LATE FIRST BODY|first\.md/)
      viewer.unmount()
    }
    root.unmount()
  } finally { globalThis.fetch = previous }
})

test('decision desk drops its old evidence selection when the snapshot refreshes', () => {
  const store = createSessionFusionStore()
  const evidence = { evidenceId: 'ev_a', file: 'old.md', excerpt: 'old' }
  const snapshot = {
    ok: true, asOf: '2026-12-18', quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: { quotes: [{ quoteId: 'Q-1', customer: '甲', inputs: {}, evidence: [evidence] }] },
  }
  store.setSnapshotData(snapshot)
  const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), store, { OriginalContent, QuoteSandboxPanel: () => null, DealCanvasPanel: () => null, PANEL_ID: 'deals' })
  const Desk = desk.makeSessionDeskComponent({}, t)
  const root = mount(Desk, { t, sessionId: 's1', useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { dealsMatter: { anchorId: 'Q-1' } } } } }) })
  root.act(() => find(root.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn').props.onClick())
  assert.ok(find(root.element, (n) => n.type === desk.InlineEvidenceViewer))
  root.act(() => store.setSnapshotData({ ...snapshot, quotes: { quotes: [{ ...snapshot.quotes.quotes[0], evidence: [{ ...evidence, file: 'new.md' }] }] } }))
  assert.equal(find(root.element, (n) => n.type === desk.InlineEvidenceViewer), null)
  root.unmount()
})
