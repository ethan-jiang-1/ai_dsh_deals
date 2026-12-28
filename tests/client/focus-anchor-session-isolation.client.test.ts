/**
 * Durable BUG-535 guard: a focus anchor clicked in session A must stay scoped to
 * session A. Session B (dealsMatter.anchorId === '') must keep its own overview
 * dossier and decision desk instead of rendering session A's quote anchor ledger.
 *
 * The shipped client bundle is loaded in a vm context and driven through the
 * real header capsule + dossier/desk slot components (hookReact), mirroring the
 * repro path without importing anything from /tmp.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { find, hookReact, html, loadPlugin, mount } from '../helpers/client-hooks.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
const t = (key: string) => key

const matterA: any = {
  matterKind: 'quote',
  anchorType: 'quote',
  anchorId: 'BJ-2026-1201',
  anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
  lastAsOf: '2026-12-18',
  lastLedgerSignature: '',
  lastVerdict: '不能接',
  lastHeadline: 'h',
  evidenceRouteCompatible: true,
  pendingAsk: false,
  pendingAskCallId: '',
  hasTurns: true,
}

const matterB: any = {
  ...matterA,
  matterKind: 'general',
  anchorType: 'none',
  anchorId: '',
  anchorLabel: '',
  lastVerdict: '',
  lastHeadline: '',
}

function squashHook(session: any) {
  return (selector: any) => selector({
    ids: [session.id],
    byId: { [session.id]: session },
  })
}

async function bootStandalone() {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  matterA.lastLedgerSignature = snap.ledgerSignature
  matterB.lastLedgerSignature = snap.ledgerSignature
  const plugin: any = loadPlugin(hookReact)
  const regs: any[] = []
  const disposers: any[] = []
  plugin.apply({
    effect: (fn: any) => {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    get: () => undefined,
    inject: () => ({ dispose() {} }),
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_name: string, fn: any) => {
        const dispose = fn()
        if (typeof dispose === 'function') disposers.push(dispose)
      },
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
    sidebarRight: {
      mounted: { getSnapshot: () => true },
      openTab() {},
      openContent() {},
      isExpanded: () => false,
      toggleExpanded() {},
    },
  })
  plugin.fusionStore.setSnapshotData({
    ...snap,
    ok: true,
    shellMode: 'standalone',
    workspaceBinding: {
      dataDir: DEMO,
      expectedWorkspaceDir: dirname(DEMO),
      sharedViaEnv: true,
      autoCreateAllowed: true,
    },
  })
  return { plugin, regs, disposers, snap }
}

function sessionOf(id: string, matter: any) {
  return {
    id,
    blank: false,
    running: false,
    projectionValues: { agentPreset: 'deals', dealsMatter: matter },
  }
}

function deskShowsQuote(tree: any) {
  return Boolean(find(tree, (el: any) =>
    el.props?.quote?.quoteId === 'BJ-2026-1201'
    || el.props?.['data-testid'] === 'quote-sandbox'
    || (el.props?.className === 'dbt-desk-kpi-label' && el.props?.children === 'quoteTrueMargin')))
}

function deskShowsOverview(tree: any) {
  return Boolean(find(tree, (el: any) =>
    el.props?.className === 'dbt-desk-kpi-label' && el.props?.children === 'figures.gap'))
}

function clickSessionACapsule(regs: any[], sessionA: any) {
  const capsuleSlot = regs.find((entry: any) =>
    entry.opts.name === 'conversation.session.header.actions' && entry.opts.id === 'deals-anchor-capsule')
  assert.ok(capsuleSlot, 'fixture: conversation.session.header.actions/deals-anchor-capsule must be registered')
  const capsuleView = mount(capsuleSlot.comp, {
    sessionId: 'sA',
    t,
    useSessions: squashHook(sessionA),
  })
  try {
    const capsule = find(capsuleView.element, (el: any) => el.props?.['data-testid'] === 'deals-header-anchor-capsule')
    assert.ok(capsule, 'fixture: session A must render its header anchor capsule')
    capsuleView.act(() => capsule.props.onClick())
  } finally {
    capsuleView.unmount()
  }
}

test('a focus anchor set from session A header capsule never leaks into unanchored session B dossier or desk', async () => {
  const { plugin, regs, disposers } = await bootStandalone()
  const sessionA = sessionOf('sA', matterA)
  const sessionB = sessionOf('sB', matterB)

  clickSessionACapsule(regs, sessionA)

  const dossierSlot = regs.find((entry: any) =>
    entry.opts.name === 'sidebar.right.pane.tab' && entry.opts.key === '@local/dsh-deals-butler/dossier')
  assert.ok(dossierSlot, 'fixture: the dossier tab must be registered')

  const deskSlot = regs.find((entry: any) =>
    entry.opts.name === 'conversation.view' && entry.opts.id === 'deals-session-desk')
  assert.ok(deskSlot, 'fixture: standalone snapshot must register conversation.view/deals-session-desk')

  const dossierView = mount(dossierSlot.comp, { sessionId: 'sA', t, useSessions: squashHook(sessionA) })
  try {
    assert.match(
      html(dossierView.element),
      /BJ-2026-1201/,
      'fixture: clicking the session A header capsule must keep session A focused on its own quote anchor',
    )
    dossierView.setProps({ sessionId: 'sB', t, useSessions: squashHook(sessionB) })
    const dossierB = html(dossierView.element)
    assert.match(
      dossierB,
      /dossierOverviewFallback/,
      'BUG-535 session B must keep its own overview instead of session A focus anchor (BJ-2026-1201)',
    )
    assert.doesNotMatch(
      dossierB,
      /quote-sandbox|dbt-quote-ledger/,
      'BUG-535 session B dossier must not render session A quote ledger chrome',
    )

    dossierView.setProps({ sessionId: 'sA', t, useSessions: squashHook(sessionA) })
    assert.match(
      html(dossierView.element),
      /BJ-2026-1201/,
      'returning to session A must restore session A quote anchor',
    )
  } finally {
    dossierView.unmount()
  }

  const deskView = mount(deskSlot.comp, {
    sessionId: 'sA',
    t,
    useSessions: squashHook(sessionA),
    openView: () => {},
  })
  try {
    assert.equal(
      deskShowsQuote(deskView.element),
      true,
      'fixture: session A desk must stay on its own quote after the header capsule click',
    )
    deskView.setProps({
      sessionId: 'sB',
      t,
      useSessions: squashHook(sessionB),
      openView: () => {},
    })
    assert.equal(
      deskShowsQuote(deskView.element),
      false,
      'BUG-535 session B desk must not keep session A quote sandbox after the session switch',
    )
    assert.equal(
      deskShowsOverview(deskView.element),
      true,
      'BUG-535 session B desk must return to overview instead of session A focus anchor',
    )

    deskView.setProps({
      sessionId: 'sA',
      t,
      useSessions: squashHook(sessionA),
      openView: () => {},
    })
    assert.equal(
      deskShowsQuote(deskView.element),
      true,
      'returning to session A must restore session A desk quote focus',
    )
  } finally {
    deskView.unmount()
  }

  const freshDeskB = mount(deskSlot.comp, {
    sessionId: 'sB',
    t,
    useSessions: squashHook(sessionB),
    openView: () => {},
  })
  try {
    assert.equal(
      deskShowsQuote(freshDeskB.element),
      false,
      'BUG-535 a freshly mounted unanchored session B desk must not inherit session A focus',
    )
    assert.equal(deskShowsOverview(freshDeskB.element), true, 'fresh session B desk must render overview')
  } finally {
    freshDeskB.unmount()
  }

  void plugin
  for (const dispose of disposers.splice(0)) dispose()
})

test('global focusAnchorId/focusAnchorOwner slots are absent and requestHomeReveal never leaks into a session dossier', async () => {
  const { plugin, regs, disposers } = await bootStandalone()
  const sessionB = sessionOf('sB', matterB)
  const state = plugin.fusionStore.getSnapshot()
  assert.equal('focusAnchorId' in state, false, 'SessionStoreState must not expose global focusAnchorId')
  assert.equal('focusAnchorOwner' in state, false, 'SessionStoreState must not expose global focusAnchorOwner')

  plugin.fusionStore.setFocusAnchor('BJ-2026-1201', '')
  assert.equal(plugin.fusionStore.focusAnchorForSession('sB'), null, 'empty sessionId must be a strict no-op')

  plugin.fusionStore.requestHomeReveal('BJ-2026-1201')
  assert.equal(plugin.fusionStore.getSnapshot().pendingHomeRevealAnchor, 'BJ-2026-1201')
  assert.equal(plugin.fusionStore.focusAnchorForSession('sB'), null, 'Home reveal handoff must never leak into session focus')

  const dossierSlot = regs.find((entry: any) =>
    entry.opts.name === 'sidebar.right.pane.tab' && entry.opts.key === '@local/dsh-deals-butler/dossier')
  assert.ok(dossierSlot, 'fixture: the dossier tab must be registered')
  const dossierView = mount(dossierSlot.comp, { sessionId: 'sB', t, useSessions: squashHook(sessionB) })
  try {
    assert.match(
      html(dossierView.element),
      /dossierOverviewFallback/,
      'session B dossier must stay on overview when only requestHomeReveal is set',
    )
  } finally {
    dossierView.unmount()
  }

  for (const dispose of disposers.splice(0)) dispose()
})
