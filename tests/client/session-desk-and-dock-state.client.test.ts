import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { createSessionDeskView } from '../../packages/dsh-deals-butler/src/client/session-desk-view.ts'
import { createCockpitDock, DOSSIER_TAB_ID } from '../../packages/dsh-deals-butler/src/client/cockpit-dock.ts'
import { buildHeroDecisionCards } from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import {
  buildCollectionFollowupPrompt,
  buildDealRiskHandoffPrompt,
  buildDriftFollowupPrompt,
  buildQuoteDeskPrompt,
  buildSandboxDraftPrompt,
  isEnglishTranslator,
} from '../../packages/dsh-deals-butler/src/client/handoff-prompts.ts'
import { find, findAll, hookReact, html, loadPlugin, mount } from '../helpers/client-hooks.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const flatEn = flattenLocale(en)
const flatZh = flattenLocale(zh)
const tEn = (k: string) => flatEn[k] ?? k
const tZh = (k: string) => flatZh[k] ?? k

const CJK_OR_FULLWIDTH_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/

const EV_ID_QUOTE = `ev_${'1'.repeat(20)}`
const EV_ID_DEAL = `ev_${'2'.repeat(20)}`
const EV_ID_COL = `ev_${'3'.repeat(20)}`
const EV_ID_AUDIT = `ev_${'4'.repeat(20)}`
const EV_ID_CANVAS = `ev_${'5'.repeat(20)}`

function makeMultiInstallmentSnapshot(overrides: Record<string, any> = {}) {
  return {
    ok: true,
    shellMode: 'standalone',
    quarter: '2026Q4',
    asOf: '2026-12-21',
    generatedAt: '2026-12-21T08:00:00Z',
    overview: {
      figures: {
        targetCents: 100_000_000,
        signedCents: 60_000_000,
        highConfidenceCents: 20_000_000,
        gapCents: 20_000_000,
      },
      gapCoverage: { deals: [] },
      collections: {
        dueCents: 3_500_000,
        receivedCents: 1_000_000,
        outstandingCents: 2_500_000,
        overdueCents: 2_500_000,
        items: [
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-11-30',
            dueCents: 1_000_000,
            receivedCents: 1_000_000,
            outstandingCents: 0,
            overdue: false,
            overdueDays: 0,
            evidence: [{ evidenceId: EV_ID_COL, file: 'collections.csv', locator: 'row 1', verified: true }],
          },
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-12-10',
            dueCents: 2_000_000,
            receivedCents: 0,
            outstandingCents: 2_000_000,
            overdue: true,
            overdueDays: 11,
            evidence: [{ evidenceId: EV_ID_COL, file: 'collections.csv', locator: 'row 2', verified: true }],
          },
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-12-12',
            dueCents: 500_000,
            receivedCents: 0,
            outstandingCents: 500_000,
            overdue: true,
            overdueDays: 9,
            evidence: [{ evidenceId: EV_ID_COL, file: 'collections.csv', locator: 'row 3', verified: true }],
          },
        ],
      },
    },
    health: {
      flaggedDealCount: 1,
      attention: [
        {
          opportunityId: 'OPP-01',
          name: 'Apex Expansion',
          customer: 'Apex Corp',
          stage: 'Proposal',
          amountCents: 5_000_000,
          health: { label: '危险' },
          risks: [
            {
              id: 'r1',
              label: 'Single contact',
              state: '已发现',
              confidence: '已证实',
              detail: 'Only one contact replied.',
              evidence: [{ evidenceId: EV_ID_DEAL, file: 'notes/apex.md', locator: 'p1', verified: true }],
            },
            {
              id: 'r2',
              label: 'Budget sign-off',
              state: '待核实',
              confidence: '缺失',
              detail: 'No budget approval found.',
              evidence: [],
            },
          ],
        },
      ],
      needsVerification: [],
      opportunities: [
        {
          opportunityId: 'OPP-01',
          name: 'Apex Expansion',
          customer: 'Apex Corp',
          stage: 'Proposal',
          amountCents: 5_000_000,
          health: { label: '危险' },
          risks: [
            {
              id: 'r1',
              label: 'Single contact',
              state: '已发现',
              confidence: '已证实',
              detail: 'Only one contact replied.',
              evidence: [{ evidenceId: EV_ID_DEAL, file: 'notes/apex.md', locator: 'p1', verified: true }],
            },
            {
              id: 'r2',
              label: 'Budget sign-off',
              state: '待核实',
              confidence: '缺失',
              detail: 'No budget approval found.',
              evidence: [],
            },
          ],
        },
      ],
    },
    quotes: {
      quotes: [
        {
          quoteId: 'BJ-101',
          customer: 'Northwind Ltd',
          project: 'Platform Rollout',
          projectType: 'Fixed',
          verdict: '不能接',
          confidence: '已证实',
          trueMarginBps: 886,
          floorMarginBps: 1500,
          targetMarginBps: 2500,
          floorPriceCents: 12_000_000,
          targetPriceCents: 14_000_000,
          inputs: { quoteAmountCents: 10_000_000 },
          mustNegotiate: [],
          evidence: [{ evidenceId: EV_ID_QUOTE, file: 'quotes.csv', locator: 'row 1', verified: true }],
        },
      ],
    },
    ...overrides,
  }
}

function makeAudit(over: Record<string, any> = {}) {
  return {
    schemaVersion: 2,
    kind: 'workflow-audit',
    callId: 'call-aud-1',
    workflowId: 'wf-test',
    title: 'Audit Review',
    dealTitle: 'Audit Review',
    mode: 'live',
    status: 'degraded',
    verdict: '待核实',
    asOf: '2026-12-19',
    quarter: '2026Q4',
    ledgerSignature: '0123456789abcdef',
    dataDir: '/demo',
    evidenceRouteCompatible: true,
    headline: '',
    humanApprovalNeeded: false,
    steps: [],
    gateSummary: { total: 0, passed: 0, retried: 0, downgraded: 0, escalated: 0, blocked: 0, invariantTotal: 0, policyTotal: 0 },
    clarifyQuestions: [],
    evidenceChips: [{
      evidenceId: EV_ID_AUDIT,
      kind: 'document',
      file: 'notes/auth.md',
      locator: 'p1',
      excerpt: 'Authorization letter',
      verified: false,
    }],
    ...over,
  }
}

function makeCanvas(over: Record<string, any> = {}) {
  return {
    callId: 'call-cv-1',
    dealId: 'DEAL-CV-1',
    title: 'Canvas Deal',
    asOf: '2026-12-18',
    quarter: '2026Q4',
    evidence: [{ evidenceId: EV_ID_CANVAS, file: 'notes/canvas.md', locator: 'p2', verified: false }],
    ...over,
  }
}

function makeDraftCaptureCtx() {
  const drafts: string[] = []
  const ctx: any = {
    get: (key: string) => {
      if (key === 'conversation') {
        return {
          input: {
            for: () => ({ setDraft: (text: string) => drafts.push(text) }),
          },
        }
      }
      if (key === 'sessions') {
        return { scope: (sid: string) => ({ sessionId: sid }) }
      }
      return undefined
    },
    layout: { selectPanel() {} },
  }
  return { ctx, drafts }
}

function createDeskHarness(options: {
  snapshot?: any
  t?: (k: string) => string
  withCanvasPanel?: boolean
  ctx?: any
} = {}) {
  const t = options.t ?? tZh
  const ui = createUiPrimitives(hookReact)
  const store = createSessionFusionStore()
  if (options.snapshot !== undefined && options.snapshot !== null) {
    store.setSnapshotData(options.snapshot)
  }
  const canvasPanel = options.withCanvasPanel
    ? (props: any) => React.createElement('button', {
      type: 'button',
      'data-testid': 'stub-canvas-ev-btn',
      onClick: () => props.onOpenEvidence(props.meta.evidence[0]),
    }, 'Open canvas evidence')
    : undefined
  const desk = createSessionDeskView(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    DealCanvasPanel: canvasPanel,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = desk.makeSessionDeskComponent(options.ctx ?? { layout: { selectPanel() {} } }, t)
  return { Desk, store }
}

function createDossierHarness(snapshot: any, t: (k: string) => string) {
  const ui = createUiPrimitives(hookReact)
  const store = createSessionFusionStore()
  store.setSnapshotData(snapshot)
  const drafts: string[] = []
  const registered: Array<{ opts: any; comp: any }> = []
  const ctx: any = {
    get: (key: string) => {
      if (key === 'conversation') {
        return { input: { for: () => ({ setDraft: (text: string) => drafts.push(text) }) } }
      }
      if (key === 'sessions') {
        return { scope: (sid: string) => ({ sessionId: sid }) }
      }
      if (key === 'sidebarRight') {
        return { mounted: { getSnapshot: () => true }, openTab() {}, openContent() {} }
      }
      return undefined
    },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => {
        registered.push({ opts, comp })
        return () => {}
      },
    },
    effect: (fn: any) => fn(),
    layout: { selectPanel() {} },
  }
  const dock = createCockpitDock(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    CustomizationStudio: () => null,
    OriginalContent: () => null,
    SNAPSHOT_URL: '/deals-butler/snapshot',
    PANEL_ID: 'deals',
    launchDealsSession: () => {},
  })
  dock.registerCompanionTabs(ctx, 'deals', t)
  const dossierReg = registered.find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === DOSSIER_TAB_ID)
  assert.ok(dossierReg, 'DealsDossierTab must register under DOSSIER_TAB_ID')
  return { Dossier: dossierReg.comp, store, drafts }
}

function makeDeskProps(anchorId: string | null, opts: {
  t?: (k: string) => string
  auditEntries?: any[]
  canvasEntries?: any[]
  viewRequest?: any
} = {}) {
  return {
    t: opts.t ?? tZh,
    sessionId: 's1',
    viewRequest: opts.viewRequest,
    useSessions: (sel: any) => sel({
      byId: {
        s1: {
          projectionValues: {
            agentPreset: 'deals',
            dealsMatter: anchorId ? { anchorId } : null,
            dealsAudit: { entries: opts.auditEntries ?? [] },
            dealsCanvas: { entries: opts.canvasEntries ?? [] },
          },
        },
      },
    }),
  }
}

function findDuplicateKeys(elements: any[]): string[] {
  const seen = new Set<string>()
  const dups: string[] = []
  for (const el of elements) {
    if (el?.key === null || el?.key === undefined) continue
    const k = String(el.key)
    if (seen.has(k)) dups.push(k)
    seen.add(k)
  }
  return dups
}

/* =========================== BUG-443 =========================== */

test('BUG-443 (SessionDesk): bare contractId opens highest-overdue unpaid installment instead of paid first row, with unique keys and single selected tab', () => {
  const snap = makeMultiInstallmentSnapshot()
  const { Desk } = createDeskHarness({ snapshot: snap, t: tZh })

  // 1. Bare contractId opens idx 1 (2026-12-10, 11 days overdue, ¥20,000), NOT idx 0 (2026-11-30, 100%, ¥0)
  const view = mount(Desk, makeDeskProps('HT-2026-041', { t: tZh }))
  const html = renderToStaticMarkup(view.element)
  assert.match(html, /2026-12-10/, 'must open the most overdue unpaid installment (2026-12-10)')
  assert.doesNotMatch(html, /HT-2026-041 · 2026-11-30/, 'must NOT open settled first installment')
  assert.match(html, /11 天逾期|逾期 11 天逾期/, 'must show 11 days overdue')
  assert.match(html, /¥20,000/, 'must show outstanding amount ¥20,000')
  assert.doesNotMatch(html, />100%<\/strong>/, 'must NOT show settled 100% ratio')

  const tabs = findAll(view.element, (n) => n.type === 'button' && n.props?.role === 'tab')
  assert.deepEqual(findDuplicateKeys(tabs), [], 'switcher tabs must have globally unique keys')
  const selectedTabs = tabs.filter((tab) => tab.props?.['aria-selected'] === true)
  assert.equal(selectedTabs.length, 1, 'exactly one tab must be aria-selected=true')
  assert.equal(String(selectedTabs[0].key), 'HT-2026-041#2026-12-10#1')

  // 2. Overview overdue list keeps original collection index in composite keys and has zero duplicates
  const ovView = mount(Desk, makeDeskProps('overview', { t: tZh }))
  const overdueButtons = findAll(
    ovView.element,
    (n) => n.type === 'button' && n.props?.className === 'dbt-desk-list-row' && String(n.key ?? '').startsWith('HT-2026-041'),
  )
  assert.equal(overdueButtons.length, 2)
  assert.deepEqual(
    overdueButtons.map((b) => String(b.key)),
    ['HT-2026-041#2026-12-10#1', 'HT-2026-041#2026-12-12#2'],
    'overdue list keys must preserve original index within collections array',
  )
  assert.deepEqual(findDuplicateKeys(overdueButtons), [])

  // 3. Clicking second overdue installment opens 2026-12-12 (¥5,000, 9 days overdue) and highlights only that tab
  ovView.act(() => overdueButtons[1].props.onClick())
  const secondHtml = renderToStaticMarkup(ovView.element)
  assert.match(secondHtml, /HT-2026-041 · 2026-12-12/)
  assert.match(secondHtml, /¥5,000/)
  const afterTabs = findAll(ovView.element, (n) => n.type === 'button' && n.props?.role === 'tab')
  const afterSelected = afterTabs.filter((tab) => tab.props?.['aria-selected'] === true)
  assert.equal(afterSelected.length, 1)
  assert.equal(String(afterSelected[0].key), 'HT-2026-041#2026-12-12#2')

  // 4. Exact composite key for settled first installment opens it intentionally with unique tab key
  const settledView = mount(Desk, makeDeskProps('HT-2026-041#2026-11-30#0', { t: tZh }))
  const settledHtml = renderToStaticMarkup(settledView.element)
  assert.match(settledHtml, /HT-2026-041 · 2026-11-30/)
  assert.match(settledHtml, />100%<\/strong>/)
  const settledTabs = findAll(settledView.element, (n) => n.type === 'button' && n.props?.role === 'tab')
  assert.deepEqual(findDuplicateKeys(settledTabs), [])
  const settledSelected = settledTabs.filter((tab) => tab.props?.['aria-selected'] === true)
  assert.equal(settledSelected.length, 1)
  assert.equal(String(settledSelected[0].key), 'HT-2026-041#2026-11-30#0')
})

test('BUG-443 (adjacent & fallback): tied overdueDays, non-overdue unpaid, contradictory settled-overdue, and all-settled fallback', () => {
  const mkDesk = (items: any[]) => {
    const snap = makeMultiInstallmentSnapshot({
      overview: {
        figures: {},
        gapCoverage: { deals: [] },
        collections: { dueCents: 0, receivedCents: 0, outstandingCents: 0, overdueCents: 0, items },
      },
    })
    const { Desk } = createDeskHarness({ snapshot: snap, t: tZh })
    return mount(Desk, makeDeskProps('HT-ADJ', { t: tZh }))
  }

  // Tied overdueDays -> earliest dueDate wins
  const tied = mkDesk([
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-12-15', dueCents: 1000, receivedCents: 0, outstandingCents: 1000, overdue: true, overdueDays: 5 },
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-12-10', dueCents: 2000, receivedCents: 0, outstandingCents: 2000, overdue: true, overdueDays: 5 },
  ])
  assert.match(renderToStaticMarkup(tied.element), /HT-ADJ · 2026-12-10/)

  // Contradictory overdue:true with outstandingCents:0 must NOT beat real overdue unpaid row
  const contradictory = mkDesk([
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-12-01', dueCents: 1000, receivedCents: 1000, outstandingCents: 0, overdue: true, overdueDays: 20 },
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-12-14', dueCents: 3000, receivedCents: 0, outstandingCents: 3000, overdue: true, overdueDays: 7 },
  ])
  assert.match(renderToStaticMarkup(contradictory.element), /HT-ADJ · 2026-12-14/)

  // Non-overdue unpaid beats settled first row
  const unpaid = mkDesk([
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-11-30', dueCents: 1000, receivedCents: 1000, outstandingCents: 0, overdue: false, overdueDays: 0 },
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-12-28', dueCents: 4000, receivedCents: 0, outstandingCents: 4000, overdue: false, overdueDays: 0 },
  ])
  assert.match(renderToStaticMarkup(unpaid.element), /HT-ADJ · 2026-12-28/)

  // All settled -> falls back to first row
  const allSettled = mkDesk([
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-11-01', dueCents: 1000, receivedCents: 1000, outstandingCents: 0, overdue: false, overdueDays: 0 },
    { contractId: 'HT-ADJ', customer: 'Co', dueDate: '2026-11-15', dueCents: 2000, receivedCents: 2000, outstandingCents: 0, overdue: false, overdueDays: 0 },
  ])
  assert.match(renderToStaticMarkup(allSettled.element), /HT-ADJ · 2026-11-01/)
})

test('BUG-443 (CockpitDock Dossier): multi-installment overdue selection, unique chip/list keys, and single active chip', () => {
  const snap = makeMultiInstallmentSnapshot()
  const { Dossier } = createDossierHarness(snap, tZh)

  const makeProps = (anchorId: string) => ({
    sessionId: 's1',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { dealsMatter: { anchorId } } } } }),
  })

  // 1. Bare contractId opens overdue idx 1 (¥20,000, 11 days overdue), NOT settled idx 0 (¥0, 100%)
  const view = mount(Dossier, makeProps('HT-2026-041'))
  const html = renderToStaticMarkup(view.element)
  assert.match(html, /¥20,000/)
  assert.match(html, /11/)
  assert.doesNotMatch(html, /\(100%\)/)

  const chips = findAll(view.element, (n) => n.type === 'button' && String(n.props?.className ?? '').includes('dbt-dossier-chip'))
  assert.deepEqual(findDuplicateKeys(chips), [], 'dossier switcher chips must have unique keys')
  const activeChips = chips.filter((c) => String(c.props?.className ?? '').includes('is-active'))
  assert.equal(activeChips.length, 1, 'exactly one dossier switcher chip must be active')
  assert.equal(String(activeChips[0].key), 'HT-2026-041#2026-12-10#1')

  // 2. Clicking the second installment chip highlights ONLY that chip and shows ¥5,000
  const secondChip = chips.find((c) => String(c.key) === 'HT-2026-041#2026-12-12#2')
  assert.ok(secondChip, 'second installment chip must exist with composite key')
  view.act(() => secondChip.props.onClick())
  assert.match(renderToStaticMarkup(view.element), /¥5,000/)
  const chipsAfter = findAll(view.element, (n) => n.type === 'button' && String(n.props?.className ?? '').includes('dbt-dossier-chip'))
  const activeAfter = chipsAfter.filter((c) => String(c.props?.className ?? '').includes('is-active'))
  assert.equal(activeAfter.length, 1)
  assert.equal(String(activeAfter[0].key), 'HT-2026-041#2026-12-12#2')

  // 3. Overview overdue list keys preserve original collection index with zero duplicates
  const ovView = mount(Dossier, makeProps('overview'))
  const ovButtons = findAll(
    ovView.element,
    (n) => n.type === 'button' && n.props?.className === 'dbt-dossier-list-btn' && String(n.key ?? '').startsWith('HT-2026-041'),
  )
  assert.deepEqual(
    ovButtons.map((b) => String(b.key)),
    ['HT-2026-041#2026-12-10#1', 'HT-2026-041#2026-12-12#2'],
  )
  ovView.act(() => ovButtons[1].props.onClick())
  assert.match(renderToStaticMarkup(ovView.element), /¥5,000/)
})

/* =========================== BUG-444 =========================== */

function findInlineEvidenceViewer(tree: any) {
  return find(tree, (n) => typeof n.type === 'function' && n.props?.item && typeof n.props?.onClose === 'function')
}

test('BUG-444: InlineEvidenceViewer scope is undefined on Quote/Deal/Collection snapshot tabs and "session" on Audit/Canvas tabs (with activeAudit.asOf fallback)', () => {
  const snap = makeMultiInstallmentSnapshot()

  // 1. Quote tab -> scope === undefined
  {
    const { Desk } = createDeskHarness({ snapshot: snap, withCanvasPanel: true })
    const view = mount(Desk, makeDeskProps('BJ-101'))
    const evBtn = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
    assert.ok(evBtn)
    view.act(() => evBtn.props.onClick())
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, undefined, 'Quote tab must omit scope so host prefers snapshotEvidence')
    assert.equal(viewer.props.asOf, '2026-12-21')
  }

  // 2. Deal tab -> scope === undefined
  {
    const { Desk } = createDeskHarness({ snapshot: snap, withCanvasPanel: true })
    const view = mount(Desk, makeDeskProps('OPP-01'))
    const evBtn = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
    assert.ok(evBtn)
    view.act(() => evBtn.props.onClick())
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, undefined, 'Deal tab must omit scope so host prefers snapshotEvidence')
    assert.equal(viewer.props.asOf, '2026-12-21')
  }

  // 3. Collection tab -> scope === undefined
  {
    const { Desk } = createDeskHarness({ snapshot: snap, withCanvasPanel: true })
    const view = mount(Desk, makeDeskProps('HT-2026-041#2026-12-10#1'))
    const evBtn = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
    assert.ok(evBtn)
    view.act(() => evBtn.props.onClick())
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, undefined, 'Collection tab must omit scope so host prefers snapshotEvidence')
    assert.equal(viewer.props.asOf, '2026-12-21')
  }

  // 4. Audit tab (with null snapshot) -> scope === 'session' and asOf falls back to activeAudit.asOf
  {
    const { Desk } = createDeskHarness({ snapshot: null, withCanvasPanel: true })
    const audit = makeAudit({ asOf: '2026-12-19' })
    const view = mount(Desk, makeDeskProps(null, {
      auditEntries: [audit],
      viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: audit.callId } },
    }))
    const evBtn = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
    assert.ok(evBtn)
    view.act(() => evBtn.props.onClick())
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, 'session', 'Audit tab must request session-scoped evidence')
    assert.equal(viewer.props.asOf, '2026-12-19', 'Audit tab must fall back to activeAudit.asOf when snapshot is null')
  }

  // 5. Canvas tab (with DealCanvasPanel and null snapshot) -> scope === 'session' and asOf falls back to activeCanvas.asOf
  {
    const { Desk } = createDeskHarness({ snapshot: null, withCanvasPanel: true })
    const canvas = makeCanvas({ asOf: '2026-12-18' })
    const view = mount(Desk, makeDeskProps(null, {
      canvasEntries: [canvas],
      viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: canvas.callId } },
    }))
    const canvasEl = find(view.element, (n) => typeof n.type === 'function' && n.props?.meta?.callId === canvas.callId)
    assert.ok(canvasEl, 'DealCanvasPanel element must be mounted')
    view.act(() => canvasEl.props.onOpenEvidence(canvas.evidence[0]))
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, 'session', 'Canvas tab must request session-scoped evidence')
    assert.equal(viewer.props.asOf, '2026-12-18', 'Canvas tab must fall back to activeCanvas.asOf when snapshot is null')
  }

  // 6. Negative case: activeCanvas present but DealCanvasPanel absent -> renders snapshot Quote tab -> scope === undefined
  {
    const { Desk } = createDeskHarness({ snapshot: snap, withCanvasPanel: false })
    const canvas = makeCanvas()
    const view = mount(Desk, makeDeskProps('BJ-101', { canvasEntries: [canvas] }))
    const evBtn = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
    assert.ok(evBtn)
    view.act(() => evBtn.props.onClick())
    const viewer = findInlineEvidenceViewer(view.element)
    assert.ok(viewer)
    assert.equal(viewer.props.scope, undefined, 'when DealCanvasPanel is absent, snapshot Quote tab must omit scope')
  }
})

/* =========================== BUG-456 =========================== */

test('BUG-456 (handoff-prompts.ts): all 5 builders emit zero CJK/fullwidth chars in EN mode and preserve ZH in ZH mode', () => {
  assert.equal(isEnglishTranslator(tEn), true)
  assert.equal(isEnglishTranslator(tZh), false)
  assert.equal(isEnglishTranslator(undefined), false)

  const enOutputs = [
    buildQuoteDeskPrompt(tEn, {
      subject: 'Northwind Ltd',
      quoteId: 'BJ-101',
      trueMarginText: '8.86%',
      verdictText: tEn('verdict.reject'),
    }),
    buildDealRiskHandoffPrompt(tEn, {
      name: 'Apex Expansion',
      opportunityId: 'OPP-01',
      confirmedRiskCount: 2,
    }),
    buildCollectionFollowupPrompt(tEn, {
      customer: 'Acme Corp',
      contractId: 'HT-2026-041',
      dueText: '¥20,000',
      receivedText: '¥0',
      outstandingText: '¥20,000',
      overdueDaysLabel: 11,
    }),
    buildCollectionFollowupPrompt(tEn, {
      customer: 'Acme Corp',
      contractId: 'HT-2026-041',
      outstandingText: '¥20,000',
      overdueDaysLabel: 11,
    }),
    buildSandboxDraftPrompt(tEn, {
      title: 'Northwind Ltd (BJ-101)',
      quoteAmountText: '¥100,000',
      personDaysText: '50',
      advanceText: '30%',
      warrantyYears: 2,
      fundingDays: 60,
      trueMarginText: '12.50%',
      verdictText: tEn('verdict.conditional'),
      changes: [
        { kind: 'amount', from: '¥90,000', to: '¥100,000' },
        { kind: 'personDays', from: '60', to: '50' },
        { kind: 'advance', from: '20%', to: '30%' },
        { kind: 'warranty', from: '3', to: '2' },
        { kind: 'funding', from: '90', to: '60' },
      ],
    }),
    buildSandboxDraftPrompt(tEn, {
      title: 'Northwind Ltd (BJ-101)',
      quoteAmountText: '¥100,000',
      personDaysText: '50',
      advanceText: '30%',
      warrantyYears: 2,
      fundingDays: 60,
      trueMarginText: '12.50%',
      verdictText: tEn('verdict.conditional'),
      changes: [],
    }),
    buildDriftFollowupPrompt(tEn, {
      anchorLabel: 'Acme Corp (HT-2026-041)',
      sameDay: true,
      lastAsOf: '2026-12-20',
      liveAsOf: '2026-12-21',
    }),
    buildDriftFollowupPrompt(tEn, {
      anchorLabel: 'Acme Corp (HT-2026-041)',
      sameDay: false,
      lastAsOf: '2026-12-20',
      liveAsOf: '2026-12-21',
    }),
  ]

  for (const [idx, text] of enOutputs.entries()) {
    assert.doesNotMatch(text, CJK_OR_FULLWIDTH_RE, `EN handoff builder output #${idx} leaked CJK/fullwidth: ${text}`)
    assert.ok(text.trim().length > 20, `EN handoff builder output #${idx} must be non-empty`)
  }

  // Complementary ZH parity: ZH builders still emit Chinese chrome
  assert.match(buildQuoteDeskPrompt(tZh, { subject: 'Northwind', quoteId: 'BJ-1', trueMarginText: '8.86%', verdictText: '不能接' }), /决策研判/)
  assert.match(buildDealRiskHandoffPrompt(tZh, { name: 'Apex', opportunityId: 'OPP-1', confirmedRiskCount: 1 }), /风险复核/)
  assert.match(buildCollectionFollowupPrompt(tZh, { customer: 'Acme', contractId: 'HT-1', outstandingText: '¥100', overdueDaysLabel: 3 }), /回款跟进/)
  assert.match(buildSandboxDraftPrompt(tZh, {
    title: 'BJ-1', quoteAmountText: '¥100', personDaysText: '10', advanceText: '30%', warrantyYears: 1, fundingDays: 30,
    trueMarginText: '10%', verdictText: '有条件接', changes: [{ kind: 'amount', from: '¥90', to: '¥100' }],
  }), /试算结果/)
  assert.match(buildDriftFollowupPrompt(tZh, { anchorLabel: 'HT-1', sameDay: false, lastAsOf: '2026-12-20', liveAsOf: '2026-12-21' }), /新口径/)
})

test('BUG-456 (SessionDesk EN buttons): Quote, Deal, and Collection draft prompts emit zero CJK/fullwidth chars in EN mode', () => {
  const snap = makeMultiInstallmentSnapshot()

  for (const [mode, anchorId, expectSubstring] of [
    ['quote', 'BJ-101', 'Do not accept'],
    ['deal', 'OPP-01', 'OPP-01'],
    ['collection', 'HT-2026-041#2026-12-10#1', 'HT-2026-041'],
  ] as const) {
    const { ctx, drafts } = makeDraftCaptureCtx()
    const { Desk } = createDeskHarness({ snapshot: snap, t: tEn, ctx })
    const view = mount(Desk, makeDeskProps(anchorId, { t: tEn }))
    const sendBtn = find(view.element, (n) => n.props?.['data-testid'] === 'desk-send-to-chat-btn')
    assert.ok(sendBtn, `SessionDesk ${mode} tab must render send-to-chat button`)
    view.act(() => sendBtn.props.onClick())
    assert.equal(drafts.length, 1, `SessionDesk ${mode} tab must write one draft`)
    assert.doesNotMatch(drafts[0], CJK_OR_FULLWIDTH_RE, `SessionDesk ${mode} EN draft leaked CJK: ${drafts[0]}`)
    assert.ok(drafts[0].includes(expectSubstring), `SessionDesk ${mode} EN draft must include "${expectSubstring}": ${drafts[0]}`)
  }
})

test('BUG-456 (CockpitDock Dossier EN buttons): Deal and Collection draft prompts emit zero CJK/fullwidth chars in EN mode', () => {
  const snap = makeMultiInstallmentSnapshot()

  for (const [mode, anchorId, expectSubstring] of [
    ['deal', 'OPP-01', 'OPP-01'],
    ['collection', 'HT-2026-041#2026-12-10#1', 'HT-2026-041'],
  ] as const) {
    const { Dossier, drafts } = createDossierHarness(snap, tEn)
    const view = mount(Dossier, {
      sessionId: 's1',
      t: tEn,
      useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { dealsMatter: { anchorId } } } } }),
    })
    const askBtn = find(
      view.element,
      (n) => n.type === 'button' && String(n.props?.className ?? '').includes('dbt-btn-primary') && n.props?.children === tEn('sessionAskBtn'),
    )
    assert.ok(askBtn, `CockpitDock Dossier ${mode} body must render sessionAskBtn`)
    view.act(() => askBtn.props.onClick())
    assert.equal(drafts.length, 1, `CockpitDock Dossier ${mode} body must write one draft`)
    assert.doesNotMatch(drafts[0], CJK_OR_FULLWIDTH_RE, `CockpitDock Dossier ${mode} EN draft leaked CJK: ${drafts[0]}`)
    assert.ok(drafts[0].includes(expectSubstring), `CockpitDock Dossier ${mode} EN draft must include "${expectSubstring}": ${drafts[0]}`)
  }
})

test('Wave 2 static guard: no unconditional scope="session" and handoff prompts routed via handoff-prompts.ts', () => {
  const deskSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/session-desk-view.ts', import.meta.url), 'utf8')
  const dockSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/cockpit-dock.ts', import.meta.url), 'utf8')
  const seamsSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/cockpit-seams.ts', import.meta.url), 'utf8')

  assert.doesNotMatch(deskSrc, /InlineEvidenceViewer[\s\S]{0,400}\n\s*scope:\s*'session'/, 'must not hardcode unconditional scope: session in InlineEvidenceViewer')
  assert.match(deskSrc, /from\s+['"]\.\/handoff-prompts\.ts['"]/, 'session-desk-view.ts must import handoff-prompts.ts')
  assert.match(dockSrc, /from\s+['"]\.\/handoff-prompts\.ts['"]/, 'cockpit-dock.ts must import handoff-prompts.ts')
  assert.match(seamsSrc, /from\s+['"]\.\/handoff-prompts\.ts['"]/, 'cockpit-seams.ts must import handoff-prompts.ts')
  assert.doesNotMatch(deskSrc, /决策研判：真实毛利|决策研判：请按只读口径复核|回款跟进：应回/)
  assert.doesNotMatch(dockSrc, /风险复核：请按只读口径核查|回款跟进：未回|\/deals-weekly 请按本周只读巡检口径|请按只读口径核查当前最急破底线报价/)
})

/* =========================== Round 2: P1-1 & P1-2 =========================== */

test('BUG-443 (Round 2 P1-1): Hero Overdue card emits exact composite key matching sorted installment so click opens 2026-12-12 (¥20,000 / 9d), not 2026-12-10 (¥5,000 / 11d)', () => {
  const snap = makeMultiInstallmentSnapshot({
    overview: {
      figures: { targetCents: 100_000_000, signedCents: 60_000_000, highConfidenceCents: 20_000_000, gapCents: 20_000_000 },
      gapCoverage: { deals: [] },
      collections: {
        dueCents: 3_500_000,
        receivedCents: 1_000_000,
        outstandingCents: 2_500_000,
        overdueCents: 2_500_000,
        items: [
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-11-30',
            dueCents: 1_000_000,
            receivedCents: 1_000_000,
            outstandingCents: 0,
            overdue: false,
            overdueDays: 0,
          },
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-12-10',
            dueCents: 500_000,
            receivedCents: 0,
            outstandingCents: 500_000,
            overdue: true,
            overdueDays: 11,
          },
          {
            contractId: 'HT-2026-041',
            customer: 'Acme Corp',
            dueDate: '2026-12-12',
            dueCents: 2_000_000,
            receivedCents: 0,
            outstandingCents: 2_000_000,
            overdue: true,
            overdueDays: 9,
          },
        ],
      },
    },
  })

  const cards = buildHeroDecisionCards(snap, { 'HT-2026-041': { cacheTag: 'cached' } }, tZh)
  const overdueCard = cards.find((c) => c.kind === 'collection')
  assert.ok(overdueCard, 'Hero overdue card must be emitted')
  assert.equal(overdueCard.metric, '2万', 'Hero overdue card must rank highest outstandingCents (¥20,000)')
  assert.match(overdueCard.subtitle, /9/)
  assert.equal(overdueCard.anchorId, 'HT-2026-041#2026-12-12#2', 'anchorId must preserve original collections index as composite key')
  assert.equal(overdueCard.id, 'hero-overdue-HT-2026-041#2026-12-12#2')
  assert.equal(overdueCard.meta?.cacheTag, 'cached', 'metaByAnchor lookup must fall back to bare contractId')

  // Clicking the Hero Overdue card inside SessionDesk overview opens 2026-12-12 (¥20,000 / 9d), NOT 2026-12-10 (¥5,000 / 11d)
  const { Desk } = createDeskHarness({ snapshot: snap, t: tZh })
  const ovView = mount(Desk, makeDeskProps('overview', { t: tZh }))
  const heroBtn = find(
    ovView.element,
    (n) => n.type === 'button' && n.props?.className === 'dbt-desk-priority-card' && String(n.key ?? '') === overdueCard.id,
  )
  assert.ok(heroBtn, 'overview must render Hero Overdue priority card')
  ovView.act(() => heroBtn.props.onClick())
  const openedHtml = renderToStaticMarkup(ovView.element)
  assert.match(openedHtml, /HT-2026-041 · 2026-12-12/, 'clicking Hero Overdue card must open 2026-12-12')
  assert.match(openedHtml, /¥20,000/)
  assert.doesNotMatch(openedHtml, /HT-2026-041 · 2026-12-10/, 'must NOT misopen the 2026-12-10 installment')
})

test('BUG-456 (Round 2 P1-2): Hero cards, composer + menu, and slash triggers emit zero CJK/fullwidth chars in EN mode', async () => {
  const snap = makeMultiInstallmentSnapshot()

  // 1. All 3 buildHeroDecisionCards prompts in EN mode
  const enCards = buildHeroDecisionCards(snap, {}, tEn)
  assert.equal(enCards.length, 3, 'must produce quote, deal, and collection hero cards')
  for (const card of enCards) {
    assert.doesNotMatch(card.prompt, CJK_OR_FULLWIDTH_RE, `Hero ${card.kind} EN prompt leaked CJK/fullwidth: ${card.prompt}`)
    assert.ok(card.prompt.length > 20)
  }
  const overdueCard = enCards.find((c) => c.kind === 'collection')!
  assert.match(overdueCard.prompt, /¥20k/, 'EN Hero Overdue prompt must format outstandingLabel in EN locale')

  // 2. Composer `+` menu (`cmd-weekly` and `@anchor`) in EN mode
  const drafts: string[] = []
  const registeredSlots: Array<{ opts: any; comp: any }> = []
  const triggerSources: any[] = []
  const ui = createUiPrimitives(hookReact)
  const store = createSessionFusionStore()
  store.setSnapshotData(snap)
  const ctx: any = {
    get: (key: string) => {
      if (key === 'sessions') {
        return {
          list: {
            getSnapshot: () => ({
              byId: { s1: { projectionValues: { agentPreset: 'deals' } } },
            }),
          },
        }
      }
      if (key === 'sidebarRight') {
        return { mounted: { getSnapshot: () => true }, openTab() {}, openContent() {} }
      }
      return undefined
    },
    inject: (names: string[], cb: any) => {
      if (names.includes('inputTriggers')) {
        cb({
          effect: (fn: any) => fn(),
          inputTriggers: {
            registerSource: (src: any) => {
              triggerSources.push(src)
              return () => {}
            },
          },
        })
      }
    },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => {
        registeredSlots.push({ opts, comp })
        return () => {}
      },
    },
    effect: (fn: any) => fn(),
    layout: { selectPanel() {} },
  }
  const dock = createCockpitDock(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    CustomizationStudio: () => null,
    OriginalContent: () => null,
    SNAPSHOT_URL: '/deals-butler/snapshot',
    PANEL_ID: 'deals',
    launchDealsSession: () => {},
  })
  dock.registerComposerControls(ctx, 'deals')
  dock.registerOptionalServices(ctx, tEn)

  const quickMenuReg = registeredSlots.find((r) => r.opts.id === 'deals-quick-menu')
  assert.ok(quickMenuReg, 'deals-quick-menu must be registered')
  const menuView = mount(quickMenuReg.comp, {
    sessionId: 's1',
    t: tEn,
    input: { draft: '' },
    inputActions: { setDraft: (text: string) => drafts.push(text) },
    useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals' } } } }),
  })
  const triggerBtn = find(menuView.element, (n) => n.props?.['data-testid'] === 'deals-input-plus-btn')
  assert.ok(triggerBtn)
  menuView.act(() => triggerBtn.props.onClick())
  const menuItems = findAll(menuView.element, (n) => n.type === 'button' && n.props?.role === 'menuitem')
  const weeklyItem = menuItems.find((b) => String(b.key) === 'cmd-weekly')
  const anchorItem = menuItems.find((b) => String(b.key).startsWith('anc-'))
  assert.ok(weeklyItem, 'cmd-weekly menu item must exist')
  assert.ok(anchorItem, 'anchor menu item must exist')

  menuView.act(() => weeklyItem.props.onClick())
  assert.equal(drafts.length, 1)
  assert.doesNotMatch(drafts[0], CJK_OR_FULLWIDTH_RE, `EN + menu cmd-weekly leaked CJK/fullwidth: ${drafts[0]}`)

  menuView.act(() => triggerBtn.props.onClick())
  const menuItems2 = findAll(menuView.element, (n) => n.type === 'button' && n.props?.role === 'menuitem')
  const anchorItem2 = menuItems2.find((b) => String(b.key).startsWith('anc-'))
  assert.ok(anchorItem2)
  menuView.act(() => anchorItem2.props.onClick())
  assert.equal(drafts.length, 2)
  assert.doesNotMatch(drafts[1], CJK_OR_FULLWIDTH_RE, `EN + menu @anchor leaked CJK/fullwidth: ${drafts[1]}`)

  // 3. Slash trigger source `/weekly` and `/quote` in EN mode
  const slashSrc = triggerSources.find((s) => s.trigger === '/')
  assert.ok(slashSrc, 'slash trigger source must be registered')
  const weeklyPick = slashSrc.onPick({ candidate: { value: 'weekly' } })
  const quotePick = slashSrc.onPick({ candidate: { value: 'quote' } })
  assert.ok(weeklyPick?.text)
  assert.ok(quotePick?.text)
  assert.doesNotMatch(weeklyPick.text, CJK_OR_FULLWIDTH_RE, `EN slash /weekly leaked CJK/fullwidth: ${weeklyPick.text}`)
  assert.doesNotMatch(quotePick.text, CJK_OR_FULLWIDTH_RE, `EN slash /quote leaked CJK/fullwidth: ${quotePick.text}`)

  // Complementary ZH check for slash triggers & Hero card
  const zhCards = buildHeroDecisionCards(snap, {}, tZh)
  assert.match(zhCards.find((c) => c.kind === 'collection')!.prompt, /逾期回款/)
  assert.match(zhCards.find((c) => c.kind === 'quote')!.prompt, /真实毛利/)
  assert.match(zhCards.find((c) => c.kind === 'deal')!.prompt, /风险复核/)
})

test('input dock switches unroutable session model to catalog default and clears recovery banner', async () => {
  interface ModelSelectionTest {
    provider: string
    model: string
    reasoningEffort?: string
  }
  interface ModelDirStateTest {
    status: string
    routable: boolean
    current: ModelSelectionTest | null
    groups: Array<{
      id: string
      name: string
      models: Array<{ id: string; name: string; reasoning?: { defaultEffort: string } }>
    }>
    failures: unknown[]
    pending: null
    error: null
  }
  let dirState: ModelDirStateTest = {
    status: 'ready',
    routable: false,
    current: { provider: 'deepseek-official', model: 'deepseek-flash' },
    groups: [{
      id: 'antigravity',
      name: 'Antigravity',
      models: [
        { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
        { id: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)', reasoning: { defaultEffort: 'high' } },
      ],
    }],
    failures: [],
    pending: null,
    error: null,
  }
  const listeners = new Set<() => void>()
  const selected: ModelSelectionTest[] = []
  const directory = {
    store: {
      getSnapshot: () => dirState,
      subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    },
    async select(sel: ModelSelectionTest) {
      selected.push(sel)
      dirState = { ...dirState, current: sel, routable: true }
      for (const fn of listeners) fn()
      return { ok: true, value: undefined }
    },
  }
  const plugin = loadPlugin(hookReact) as {
    apply: (ctx: Record<string, unknown>) => void
    fusionStore: { setSnapshotData: (snap: Record<string, unknown>) => void }
  }
  interface RegisteredSlot {
    opts: { name?: string }
    comp: (props: Record<string, unknown>) => unknown
  }
  const regs: RegisteredSlot[] = []
  const rawCtx: Record<string, unknown> = {
    effect: (fn: () => unknown) => fn(),
    locale: { register: () => () => {}, bind: () => tZh },
    slots: {
      inject: (_name: string, fn: () => unknown) => fn(),
      register: (opts: { name?: string }, comp: (props: Record<string, unknown>) => unknown) => {
        regs.push({ opts, comp })
        return () => {}
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
    get: (service: string) => {
      if (service === 'modelDirectories') return { directoryFor: () => directory }
      if (service === 'remote') {
        return new Proxy({}, {
          get(_t, prop) {
            if (prop === 'models') throw new Error('cannot get property "remote.models" without inject')
            return undefined
          },
        })
      }
      if (service === 'remote.models') {
        return {
          catalog: async () => ({
            ok: true,
            value: { default: { provider: 'antigravity', model: 'gemini-pro-orchestrator-neon' } },
          }),
        }
      }
      return undefined
    },
  }
  const cordisProxyCtx = new Proxy(rawCtx, {
    get(target, prop) {
      if (prop === 'remote' || prop === 'modelDirectories') {
        throw new Error(`cannot get property "${String(prop)}" without inject`)
      }
      return Reflect.get(target, prop)
    },
  })
  plugin.apply(cordisProxyCtx)
  plugin.fusionStore.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-29',
    ledgerSignature: 'sig-live-20261229',
    overview: { figures: { gapCents: 0 } },
    health: { flaggedDealCount: 0, opportunities: [] },
    quotes: { quotes: [] },
  })
  const dockSlot = regs.find((r) => r.opts.name === 'conversation.input.dock')
  assert.ok(dockSlot, 'must register conversation.input.dock')
  const activeSession = {
    id: 's-active',
    blank: false,
    running: false,
    projectionValues: {
      agentPreset: 'deals',
      dealsMatter: {
        matterKind: 'quote',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
        lastAsOf: '2026-12-21',
        lastLedgerSignature: 'sig-old-20261221',
        hasTurns: true,
      },
    },
  }
  const mounted = mount(dockSlot.comp, {
    sessionId: 's-active',
    t: tZh,
    useSessions: (sel: (s: { ids: string[]; byId: Record<string, unknown> }) => unknown) => sel({ ids: ['s-active'], byId: { 's-active': activeSession } }),
    useSession: (sel: (s: { sessionId: string; blank: boolean; running: boolean }) => unknown) => sel({ sessionId: 's-active', blank: false, running: false }),
    useInput: (sel: (s: { draft: string }) => unknown) => sel({ draft: '' }),
    inputActions: { setDraft: () => {} },
  })
  await new Promise((resolve) => setImmediate(resolve))
  mounted.rerender()
  const switchHtml = html(mounted.element)
  assert.match(switchHtml, /data-testid="deals-model-recovery-banner"/)
  assert.match(switchHtml, /data-testid="deals-drift-banner"/)
  assert.match(switchHtml, /data-testid="deals-model-switch-btn"/)
  assert.match(switchHtml, /Orchestrator \(Neon\)/)
  const switchBtn = find(mounted.element, (el: { props?: Record<string, unknown> }) => el.props?.['data-testid'] === 'deals-model-switch-btn') as { props: { onClick: () => void } } | null
  assert.ok(switchBtn, 'switch button must be rendered')
  switchBtn.props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  mounted.rerender()
  assert.deepEqual(JSON.parse(JSON.stringify(selected)), [{
    provider: 'antigravity',
    model: 'gemini-pro-orchestrator-neon',
    reasoningEffort: 'high',
  }])
  assert.doesNotMatch(html(mounted.element), /data-testid="deals-model-recovery-banner"/, 'banner clears once routable')
  mounted.unmount()
})
