import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: string) => key

function loadPlugin() {
  let definition: any
  const window = {
    __ModuleLoader__: {
      load(value: any) {
        definition = value
      },
    },
  }
  vm.runInNewContext(source, {
    window,
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  return definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

test('V2-03 client registers tool.call.toolview for 3 tools plus sidebarRight evidence tab and degrades safely on invalid meta', () => {
  const plugin = loadPlugin()
  const regs: any[] = []
  const tabDefs: any[] = []
  const openedContents: any[] = []
  const ctx = {
    effect(fn: any) {
      return fn()
    },
    get(name: string) {
      if (name === 'sidebarRight') {
        return { openContent: (...args: any[]) => openedContents.push(args) }
      }
      if (name === 'sidebarRightTabs') {
        return { register: (def: any) => { tabDefs.push(def); return () => {} } }
      }
      return undefined
    },
    locale: {
      register: () => () => {},
      bind: () => t,
    },
    slots: {
      inject(_name: string, fn: any) {
        return fn()
      },
      register(opts: any, comp: any) {
        regs.push({ opts, comp })
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel() {},
    },
  }
  plugin.apply(ctx)

  const toolViews = regs.filter((r) => r.opts.name === 'tool.call.toolview').map((r) => r.opts.key).sort()
  assert.deepEqual(toolViews, ['deals_analyze_deal', 'deals_audit_workflow', 'deals_health', 'deals_overview', 'deals_quote'])
  assert.ok(tabDefs.some((d) => d.kind === 'deals-evidence'))
  assert.ok(tabDefs.some((d) => d.kind === 'deals-dossier'))
  assert.ok(tabDefs.some((d) => d.kind === 'deals-sandbox' && d.keepMounted === true))
  const evDef = tabDefs.find((d) => d.kind === 'deals-evidence')
  assert.ok(regs.some((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === evDef.id))

  // Degradation on unknown schemaVersion, isError, missing meta
  const QuoteView = regs.find((r) => r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_quote').comp
  const badVersionHtml = render(React.createElement(QuoteView, {
    phase: 'result',
    block: { isError: false, meta: { schemaVersion: 99, headline: 'future' }, content: [{ type: 'text', text: 'fallback body' }] },
    toolName: 'deals_quote',
    t,
  }))
  assert.match(badVersionHtml, /fallback|toolviewFallback/)

  const errHtml = render(React.createElement(QuoteView, {
    phase: 'result',
    block: { isError: true, meta: { schemaVersion: 1, headline: 'ok?' }, content: [{ type: 'text', text: 'boom' }] },
    toolName: 'deals_quote',
    t,
  }))
  assert.doesNotMatch(errHtml, /dbt-tv-chip/)

  const compatFalseHtml = render(React.createElement(QuoteView, {
    phase: 'result',
    block: {
      isError: false,
      meta: {
        schemaVersion: 1,
        kind: 'quote',
        asOf: '2026-12-18',
        quarter: '2026Q4',
        evidenceRouteCompatible: false,
        headline: 'cannot accept',
        confidence: '推断',
        rows: [{ label: '真实毛利率', value: '8.86%' }],
        evidenceChips: [{ evidenceId: 'ev_1234567890abcdef1234', file: '报价/报价单.csv', locator: '第 2 行', excerpt: 'row text' }],
      },
      content: [],
    },
    toolName: 'deals_quote',
    t,
  }))
  assert.doesNotMatch(compatFalseHtml, /<button[^>]*data-evidence-chip/)
  assert.match(compatFalseHtml, /8\.86%/)
})

test('V2-03 session bridge helper blocks workspace mismatch and supports keep/append/replace with deals preset', async () => {
  const plugin = loadPlugin()
  assert.equal(typeof plugin.viewModel?.launchDealsSession, 'function')

  const calls: any[] = []
  const created: any[] = []
  const mockWorkspaces = {
    list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-other', path: '/tmp/other' }] }) },
    create: async (input: any) => {
      created.push(input)
      return { workspaceId: 'ws-created', path: input.path }
    },
  }
  const mockUiWorkspace = {
    startSession: (wsId: string, opts: any) => calls.push({ wsId, opts }),
  }

  // Non-shared mismatch must block
  const blocked = await plugin.viewModel.launchDealsSession({
    workspaces: mockWorkspaces,
    uiWorkspace: mockUiWorkspace,
    binding: { dataDir: '/tmp/company/生意管家', sharedViaEnv: false, expectedWorkspaceDir: '/tmp/company' },
    prompt: 'check quote',
    whenDraftExists: 'append',
  })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'WORKSPACE_MISMATCH')
  assert.equal(calls.length, 0)

  // Empty / missing binding must NOT match root `/` workspace
  const rootBlocked = await plugin.viewModel.launchDealsSession({
    workspaces: { list: { getSnapshot: () => ({ items: [{ id: 'ws-root', path: '/' }] }) } },
    uiWorkspace: mockUiWorkspace,
    binding: null,
    prompt: 'hello',
  })
  assert.equal(rootBlocked.ok, false)
  assert.equal(rootBlocked.code, 'WORKSPACE_MISMATCH')

  // Null result from workspaces.create must degrade cleanly instead of throwing TypeError
  const nullCreate = await plugin.viewModel.launchDealsSession({
    workspaces: {
      list: { getSnapshot: () => ({ items: [] }) },
      create: async () => null,
    },
    uiWorkspace: mockUiWorkspace,
    binding: { dataDir: '/tmp/demo/生意管家', sharedViaEnv: true, expectedWorkspaceDir: '/tmp/demo' },
    prompt: 'hello',
  })
  assert.equal(nullCreate.ok, false)
  assert.equal(nullCreate.code, 'WORKSPACE_CREATE_FAILED')

  // Shared via DEALS_DATA_DIR creates workspace if missing and calls startSession(wsId, { agentPreset: 'deals', prompt, whenDraftExists })
  const okRes = await plugin.viewModel.launchDealsSession({
    workspaces: mockWorkspaces,
    uiWorkspace: mockUiWorkspace,
    binding: { dataDir: '/tmp/demo/生意管家', sharedViaEnv: true, expectedWorkspaceDir: '/tmp/demo' },
    prompt: 'analyze BJ-2026-1201',
    whenDraftExists: 'replace',
  })
  assert.equal(okRes.ok, true)
  assert.deepEqual(JSON.parse(JSON.stringify(created)), [{ path: '/tmp/demo' }])
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{
    wsId: 'ws-created',
    opts: { agentPreset: 'deals', prompt: 'analyze BJ-2026-1201', whenDraftExists: 'replace' },
  }])
})
