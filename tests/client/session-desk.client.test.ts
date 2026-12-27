import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import { findAll, find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')

const rawRealSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-21', demo: true })
const SAMPLE_SNAPSHOT: any = {
  ...rawRealSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

const EMPTY_SNAPSHOT: any = {
  ok: false,
  code: 'DATA_EMPTY',
  shellMode: 'standalone',
  dataDir: '/tmp/empty/生意管家',
  message: '没有找到可读的生意数据',
}

const flatZh = flattenLocale(zh)
const tZh = (k: string) => flatZh[k] ?? k

function loadClientPlugin(serviceOverrides: Record<string, any> = {}) {
  let definition: any
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: any) { definition = value } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })

  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const services: Record<string, any> = {
    sidebarRight: {
      mounted: { getSnapshot: () => true },
      opened: [] as any[],
      openTab(kind: string, opts?: any) { this.opened.push({ kind, opts }) },
      openContent(kind: string, params?: any, opts?: any) { this.opened.push({ kind, params, opts }) },
    },
    ...serviceOverrides,
  }
  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get(key: string) { return services[key] },
    inject(names: string[], cb: any) {
      if (names.every((n) => n in services)) {
        const subDisposers: Array<() => void> = []
        const ret = cb({ ...ctx, effect(fn: any) { const d = fn(); if (typeof d === 'function') subDisposers.push(d) } })
        if (typeof ret === 'function') subDisposers.push(ret)
        disposers.push(() => { for (const d of subDisposers.splice(0)) d() })
      }
    },
    locale: { register: () => () => {}, bind: () => tZh },
    slots: {
      inject(_name: string, fn: any) {
        const ret = fn()
        if (typeof ret === 'function') disposers.push(ret)
      },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    ...services,
  }

  plugin.apply(ctx)
  return {
    plugin,
    ctx,
    regs,
    activeRegs: () => regs.filter((r) => !r.disposed),
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
    services,
  }
}

function render(node: any) {
  return renderToStaticMarkup(node)
}

test('conversation.view deals-session-desk is standalone-only and disposes cleanly on mode switch or unload', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  // Initially shared mode: must NOT register deals-session-desk
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), false)

  // Switch to standalone: must register
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const reg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(reg, 'standalone mode must register conversation.view id deals-session-desk')
  assert.equal(typeof reg.opts.label, 'function')
  assert.ok(reg.opts.label().length > 0)

  // Switch back to shared: must dispose
  store.setSnapshotData({ ...structuredClone(SAMPLE_SNAPSHOT), shellMode: 'shared' })
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), false)

  // Re-enter standalone then full unload
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), true)
  env.disposeAll()
  assert.equal(env.activeRegs().length, 0)
})

test('DealsSessionDeskView renders overview, quote, deal, collection, and empty cold-start with isolation: isolate', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const reg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(reg, 'deals-session-desk must be registered')

  // 1. Overview mode
  const overviewHtml = render(React.createElement(reg.comp, {
    sessionId: 's-ov',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-ov': { projectionValues: { agentPreset: 'deals', dealsMatter: null } } } }),
    openView: () => {},
  }))
  assert.match(overviewHtml, /data-testid="deals-session-desk"/)
  assert.match(overviewHtml, /isolation:isolate/)
  assert.match(overviewHtml, /850/)
  assert.match(overviewHtml, /BJ-2026-1201/)

  // 2. Quote mode (anchored)
  const quoteHtml = render(React.createElement(reg.comp, {
    sessionId: 's-q',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-q': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'BJ-2026-1201' } } } } }),
    openView: () => {},
  }))
  assert.match(quoteHtml, /data-testid="quote-sandbox"/)
  assert.match(quoteHtml, /BJ-2026-1201/)
  assert.match(quoteHtml, /8\.86%/)
  assert.match(quoteHtml, /必须谈的条款/)

  // 3. Deal mode (anchored)
  const dealId = SAMPLE_SNAPSHOT.health.attention[0].opportunityId
  const dealHtml = render(React.createElement(reg.comp, {
    sessionId: 's-d',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-d': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: dealId } } } } }),
    openView: () => {},
  }))
  assert.match(dealHtml, new RegExp(dealId))
  assert.match(dealHtml, /已发现/)
  assert.match(dealHtml, /<details/)

  // 4. Collection mode (anchored HT-2026-047)
  const colHtml = render(React.createElement(reg.comp, {
    sessionId: 's-c',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-c': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'HT-2026-047' } } } } }),
    openView: () => {},
  }))
  assert.match(colHtml, /HT-2026-047/)
  assert.match(colHtml, /宁海化工/)
  assert.match(colHtml, /逾期/)

  // 5. Cold-start empty snapshot: no demo tokens leaked
  store.setSnapshotError(EMPTY_SNAPSHOT)
  const emptyHtml = render(React.createElement(reg.comp, {
    sessionId: 's-empty',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-empty': { projectionValues: { agentPreset: 'deals', dealsMatter: null } } } }),
    openView: () => {},
  }))
  assert.equal(emptyHtml.includes('江北机场'), false)
  assert.equal(emptyHtml.includes('BJ-2026-1201'), false)
  assert.equal(emptyHtml.includes('HT-2026-047'), false)
})


test('SHELL_CSS configures container-type: inline-size and auto-fit grids on Decision Desk', () => {
  assert.ok(SHELL_CSS.includes('.dbt-desk-root'), 'SHELL_CSS must include .dbt-desk-root')
  assert.ok(SHELL_CSS.includes('container-type: inline-size'), 'dbt-desk-root must declare container-type: inline-size')
  assert.match(SHELL_CSS, /\.dbt-desk-kpi-grid\s*\{[^}]*auto-fit/)
  assert.match(SHELL_CSS, /\.dbt-desk-priority-grid\s*\{[^}]*auto-fit/)
  assert.match(SHELL_CSS, /\.dbt-desk-two-col\s*\{[^}]*auto-fit/)
})

test('BUG-276 (desk): missing overdue/collection amounts render 缺失/— instead of 0 万 / ¥0 / 0%', async () => {
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const ui = createUiPrimitives(React)
  const store = createSessionFusionStore()
  const flatZh = flattenLocale(zh)
  const tZh = (k: string) => flatZh[k] ?? k
  const desk = createSessionDeskView(React, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const DeskComp = desk.makeSessionDeskComponent({ layout: { selectPanel() {} } }, tZh)
  store.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    quarter: '2026Q4',
    asOf: '2026-12-20',
    generatedAt: '2026-12-20T08:00:00Z',
    overview: {
      figures: { gapCents: null, targetCents: null, signedCents: null, highConfidenceCents: null },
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
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: { quotes: [] },
  })
  const overviewHtml = renderToStaticMarkup(React.createElement(DeskComp, {
    sessionId: 's1',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { s1: { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'overview' } } } } }),
  }))
  assert.doesNotMatch(overviewHtml, /0 万/, 'overview overdueCents=null must not render 0 万')

  const colHtml = renderToStaticMarkup(React.createElement(DeskComp, {
    sessionId: 's2',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { s2: { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'HT-NULL' } } } } }),
  }))
  assert.doesNotMatch(colHtml, /¥0(?!\d)/, 'collection null amounts must not render ¥0')
  assert.doesNotMatch(colHtml, />0%<\/strong>/, 'collection null ratio must not render 0%')
})

test('BUG-286: InlineEvidenceViewer refetches when scope changes with same evidenceId/asOf/quarter', async () => {
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const { createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const previous = globalThis.fetch
  const pending: Array<{ url: string; resolve: (value: Response) => void; reject: (error: Error) => void }> = []
  globalThis.fetch = ((url: string) => new Promise<Response>((resolve, reject) => pending.push({ url, resolve, reject }))) as typeof fetch
  const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
  try {
    const desk = createSessionDeskView(hookReact, createUiPrimitives(hookReact), createSessionFusionStore(), {
      OriginalContent: ({ result }: any) => hookReact.createElement('span', null, result.text), QuoteSandboxPanel: () => null, DealCanvasPanel: () => null, PANEL_ID: 'deals',
    })
    const props = { t: (key: string) => key, item: { evidenceId: 'ev_1', file: 'a.md' }, asOf: '2026-12-21', quarter: '2026Q4', onClose() {} }
    const root = mount(desk.InlineEvidenceViewer, props)
    pending[0].resolve(new Response(JSON.stringify({ ok: true, evidenceId: 'ev_1', text: 'SNAPSHOT BODY' }))); await flush()
    assert.match(html(root.element), /SNAPSHOT BODY/)
    root.setProps({ ...props, scope: 'session' })
    assert.doesNotMatch(html(root.element), /SNAPSHOT BODY/)
    assert.match(pending[1].url, /scope=session/)
    pending[1].reject(new Error('scope failed')); await flush()
    assert.match(html(root.element), /scope failed/)
    root.setProps({ ...props, scope: 'session-2' })
    root.setProps({ ...props, scope: 'session-3' })
    pending[2].resolve(new Response(JSON.stringify({ ok: true, evidenceId: 'ev_1', text: 'LATE BODY' }))); await flush()
    assert.doesNotMatch(html(root.element), /LATE BODY/)
    pending[3].resolve(new Response(JSON.stringify({ ok: true, evidenceId: 'ev_1', text: 'CURRENT BODY' }))); await flush()
    assert.match(html(root.element), /CURRENT BODY/)
    root.unmount()
  } finally { globalThis.fetch = previous }
})

function makeAuditEntry(over: Record<string, any> = {}) {
  return {
    schemaVersion: 2,
    kind: 'workflow-audit',
    callId: 'call-a',
    workflowId: 'wf-test',
    title: '联审 A',
    mode: 'live',
    status: 'degraded',
    verdict: '待核实',
    asOf: '2026-12-20',
    quarter: '2026Q4',
    ledgerSignature: '0123456789abcdef',
    dataDir: '/demo',
    evidenceRouteCompatible: true,
    headline: '',
    humanApprovalNeeded: false,
    steps: [],
    gateSummary: { total: 0, passed: 0, retried: 0, downgraded: 0, escalated: 0, blocked: 0, invariantTotal: 0, policyTotal: 0 },
    clarifyQuestions: [],
    evidenceChips: [],
    ...over,
  }
}

async function makeDeskHarness(ctx: Record<string, any> = {}) {
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const ui = createUiPrimitives(hookReact)
  const store = createSessionFusionStore()
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-20',
    quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: { quotes: [{ quoteId: 'BJ-1', customer: '甲', verdict: '不能接', inputs: {} }] },
  })
  const { makeSessionDeskComponent } = createSessionDeskView(hookReact, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent(ctx, (k: string) => k)
  return { Desk, store, ui }
}

function deskProps(entries: any[], extra: Record<string, any> = {}) {
  return {
    t: (k: string) => k,
    sessionId: 's1',
    useSessions: (sel: any) => sel({
      byId: {
        s1: {
          projectionValues: {
            dealsMatter: { anchorId: 'BJ-1' },
            dealsAudit: { entries },
            dealsCanvas: { entries: [] },
          },
        },
      },
    }),
    ...extra,
  }
}

test('BUG-383: a new audit arriving at head does not reset the audit tab the user picked', async () => {
  const { Desk } = await makeDeskHarness()
  const auditA = makeAuditEntry({ callId: 'call-A', title: '联审 A', dealTitle: '联审 A' })
  const auditB = makeAuditEntry({ callId: 'call-B', title: '联审 B', dealTitle: '联审 B' })
  const view = mount(Desk, deskProps([auditA]))
  const auditTab = find(view.element, (n) => n.type === 'button' && n.props?.role === 'tab' && n.props.children === '联审 A')
  assert.ok(auditTab, 'audit tab must exist')
  view.act(() => auditTab.props.onClick())
  assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'desk-audit-dossier'))

  view.setProps(deskProps([auditB, auditA]))
  assert.ok(
    find(view.element, (n) => n.props?.['data-testid'] === 'desk-audit-dossier'),
    'a background audit head update must not steal the user-selected tab',
  )
  const selected = findAll(view.element, (n) => n.type === 'button' && n.props?.role === 'tab' && n.props?.['aria-selected'] === true)
  assert.equal(selected.length, 1)
  assert.equal(selected[0].props.children, '联审 A')
})

test('BUG-384: viewRequest focus waits for the dealsAudit projection instead of being consumed early', async () => {
  const { Desk } = await makeDeskHarness()
  let completed = 0
  const audit = makeAuditEntry({ callId: 'call-focus', title: '聚焦联审', dealTitle: '聚焦联审' })
  const viewRequest = { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call-focus' } }
  const makeProps = (entries: any[], vr: any) => deskProps(entries, {
    viewRequest: vr,
    completeViewRequest: () => { completed += 1 },
  })
  const view = mount(Desk, makeProps([], viewRequest))
  assert.equal(completed, 0, 'focus must not be acknowledged before its target projection arrives')
  view.setProps(makeProps([audit], viewRequest))
  assert.equal(completed, 1, 'focus must be acknowledged once the audit entry arrives')
  assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'desk-audit-dossier'))
  view.setProps(makeProps([audit], null))
  assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'desk-audit-dossier'), 'clearing viewRequest must keep the consumed focus')
})

async function makeSsrDesk() {
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const { createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { createUiPrimitives } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')
  const ui = createUiPrimitives(React)
  const store = createSessionFusionStore()
  store.setSnapshotData({
    ok: true,
    asOf: '2026-12-20',
    quarter: '2026Q4',
    overview: { figures: {}, gapCoverage: { deals: [] }, collections: { items: [] } },
    health: { attention: [], needsVerification: [], opportunities: [] },
    quotes: { quotes: [{ quoteId: 'BJ-1', customer: '甲', verdict: '不能接', inputs: {} }] },
  })
  const { makeSessionDeskComponent } = createSessionDeskView(React, ui, store, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
    PANEL_ID: 'deals',
  })
  const Desk = makeSessionDeskComponent({}, (k: string) => k)
  return { Desk, store, ui }
}

function deskSsrProps(entries: any[], viewRequest: any) {
  return {
    t: (k: string) => k,
    sessionId: 's1',
    useSessions: (sel: any) => sel({
      byId: {
        s1: {
          projectionValues: {
            dealsMatter: { anchorId: 'BJ-1' },
            dealsAudit: { entries },
            dealsCanvas: { entries: [] },
          },
        },
      },
    }),
    viewRequest,
  }
}

test('BUG-385: desk audit dossier renders clarify questions, approval prompt, and skip reason', async () => {
  const { Desk } = await makeSsrDesk()
  const audit = makeAuditEntry({
    callId: 'call-clarify',
    status: 'clarified',
    humanApprovalNeeded: true,
    humanApprovalPrompt: '请老板确认是否继续',
    clarifyQuestions: [{ id: 'q1', header: '子包清单', question: '请补充子包清单与锁约附件', fieldPath: 'composite.subPackages' }],
    steps: [{
      stepId: 's1', roleId: 'r1', titleZh: '拆包审校', titleEn: 'Scope audit', kind: 'llm-subagent',
      wave: 0, status: 'skipped', attempts: 0,
      skipReasonZh: '已按公司规程停用本关', skipReasonEn: 'Disabled by company policy',
      allowedEvidenceScopes: [], checks: [],
    }],
  })
  const html = render(React.createElement(Desk, deskSsrProps([audit], {
    view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call-clarify' },
  })))
  assert.match(html, /请补充子包清单与锁约附件/)
  assert.match(html, /请老板确认是否继续/)
  assert.match(html, /已按公司规程停用本关/)
})

test('BUG-400: a failed audit dossier shows the error instead of an empty card', async () => {
  const { Desk } = await makeSsrDesk()
  const audit = makeAuditEntry({
    callId: 'call-error',
    status: 'error',
    verdict: '待核实',
    title: 'nope',
    workflowId: 'nope',
    error: '未找到多角色工作流 nope',
  })
  const html = render(React.createElement(Desk, deskSsrProps([audit], {
    view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call-error' },
  })))
  assert.match(html, /data-testid="desk-audit-error"/)
  assert.match(html, /未找到多角色工作流 nope/)
})

test('BUG-420: send-to-chat switches to the Chat view despite its missing accepts declaration', async () => {
  const defs: any[] = [{ target: 'chat' }, { target: 'deals-session-desk', accepts: ['tool-call'] }]
  const activated: string[] = []
  const ctx = {
    get: (key: string) => key === 'uiConversation'
      ? { views: { entries: () => defs } }
      : undefined,
  }
  const { Desk } = await makeDeskHarness(ctx)
  let completed = 0
  const openView = (view: string, focus?: any) => {
    if (!['chat', 'deals-session-desk'].includes(view)) return
    const def = defs.find((d) => d.target === view)
    if (def?.accepts?.includes(focus?.kind) !== true) return
    activated.push(view)
  }
  const view = mount(Desk, deskProps([], {
    openView,
    completeViewRequest: () => { completed += 1 },
  }))
  const send = find(view.element, (n) => n.props?.['data-testid'] === 'desk-send-to-chat-btn')
  assert.ok(send, 'quote view must expose the send-to-chat button')
  view.act(() => send.props.onClick())
  assert.deepEqual(activated, ['chat'])
  assert.equal(completed, 1, 'the one-shot chat viewRequest must be acknowledged and cleared')
  assert.equal(defs[0].accepts?.includes('tool-call'), false, 'must not hijack tool-call inspection routing')
  assert.equal(defs[0].accepts?.includes('request'), false, 'must not hijack request inspection routing')
})

test('BUG-421: audit-only desk evidence chips request session-scoped evidence', async () => {
  const { Desk } = await makeDeskHarness()
  const audit = makeAuditEntry({
    callId: 'call-ev',
    evidenceChips: [{
      evidenceId: `ev_${'0'.repeat(20)}`,
      kind: 'document',
      file: '原始资料/授权书.md',
      locator: 'p1',
      excerpt: '授权书原文',
      verified: false,
    }],
  })
  const view = mount(Desk, deskProps([audit], {
    viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call-ev' } },
  }))
  const chip = find(view.element, (n) => n.type === 'button' && n.props?.className === 'dbt-evidence-btn')
  assert.ok(chip, 'audit evidence chip must exist')
  view.act(() => chip.props.onClick())
  const viewer = find(view.element, (n) => typeof n.type === 'function' && n.props?.item && typeof n.props?.onClose === 'function')
  assert.ok(viewer, 'InlineEvidenceViewer must open for the audit chip')
  assert.equal(viewer.props.scope, 'session')
})
