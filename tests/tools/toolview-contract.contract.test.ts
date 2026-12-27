import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { createToolviewModule, EVIDENCE_TAB_KIND } from '../../packages/dsh-deals-butler/src/client/toolview.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function collectTools() {
  const registered = new Map<string, any>()
  const ctx = {
    workingDirectory: {
      get: () => WORKSPACE,
      ensure: async () => WORKSPACE,
    },
    tools: {
      guard() {},
      register(tool: any) {
        registered.set(tool.name, tool)
        return () => registered.delete(tool.name)
      },
    },
  }
  registerTools(ctx, { dataDir: DEMO })
  return registered
}

test('V2-03 deals_overview, deals_health, deals_quote emit bounded schemaVersion 1 presentationMeta with shared evidenceId', async () => {
  const tools = collectTools()
  const snapshot = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const snapshotEvidenceIds = new Set<string>()
  const collectIds = (val: any) => {
    if (Array.isArray(val)) return val.forEach(collectIds)
    if (!val || typeof val !== 'object') return
    if (typeof val.evidenceId === 'string') snapshotEvidenceIds.add(val.evidenceId)
    Object.values(val).forEach(collectIds)
  }
  collectIds(snapshot)

  for (const name of ['deals_overview', 'deals_health', 'deals_quote']) {
    const tool = tools.get(name)
    assert.ok(tool, `missing tool ${name}`)
    assert.equal(typeof tool.output?.presentationMeta, 'function', `${name} must declare output.presentationMeta`)
    const args = name === 'deals_overview' ? { asOf: '2026-12-18', quarter: '2026Q4' } : { asOf: '2026-12-18' }
    const value = await tool.execute(args, { agent: { session: {} } })
    const meta = tool.output.presentationMeta(args, value)
    assert.equal(meta.schemaVersion, 1)
    assert.equal(typeof meta.asOf, 'string')
    assert.equal(typeof meta.dataDir, 'string')
    assert.equal(typeof meta.evidenceRouteCompatible, 'boolean')
    assert.ok(Array.isArray(meta.rows) && meta.rows.length <= 8, `${name} rows must be <= 8`)
    assert.ok(Array.isArray(meta.evidenceChips) && meta.evidenceChips.length <= 12, `${name} evidenceChips must be <= 12`)
    for (const chip of meta.evidenceChips) {
      assert.match(chip.evidenceId, /^ev_[0-9a-f]{20}$/)
      assert.ok(chip.excerpt.length <= 160, `${name} excerpt must be <= 160 chars`)
      if (meta.evidenceRouteCompatible) {
        assert.ok(snapshotEvidenceIds.has(chip.evidenceId), `${name} chip ${chip.evidenceId} must exist in home snapshot`)
      }
    }
    // output.render remains unchanged text block
    const rendered = tool.output.render(args, value)
    assert.ok(Array.isArray(rendered) && rendered[0]?.type === 'text')
  }
})

test('V2-03 presentationMeta marks explicit non-default dataDir as evidenceRouteCompatible=false when mismatched', async () => {
  const tools = collectTools()
  const quoteTool = tools.get('deals_quote')
  assert.equal(typeof quoteTool.output?.presentationMeta, 'function')
  const args = { dataDir: '生意管家', asOf: '2026-12-18' }
  const value = await quoteTool.execute(args, { agent: { session: {} } })
  const meta = quoteTool.output.presentationMeta(args, value)
  assert.equal(meta.evidenceRouteCompatible, true)

  const mismatchArgs = { dataDir: 'other-dir', asOf: '2026-12-18' }
  const mismatchMeta = quoteTool.output.presentationMeta(mismatchArgs, value)
  assert.equal(mismatchMeta.evidenceRouteCompatible, false)
})

test('BUG-266: DealsAnalyzeToolView passes scope=session and EvidenceSidebarTab forwards scope to /deals-butler/evidence', async () => {
  const registeredSlots = new Map<string, any>()
  const opened: any[] = []
  const fetchedUrls: string[] = []
  const prevFetch = globalThis.fetch
  const prevUseEffect = React.useEffect
  const h = React.createElement
  const ui = {
    h,
    Badge: (p: any) => h('span', null, p.children),
    ConfidenceBadge: (p: any) => h('span', null, p.value),
    Icon: () => h('i', null),
  }
  const DealCanvasPanel = (p: any) => {
    if (typeof p.onOpenEvidence === 'function') {
      p.onOpenEvidence({ evidenceId: 'ev_11111111111111111111', file: '原始资料/a.md', locator: '第 1 段', excerpt: '摘录' })
    }
    return h('div', { 'data-testid': 'canvas' })
  }
  const fakeReact = {
    ...React,
    createElement(type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): unknown {
      return (React.createElement as (...args: any[]) => unknown)(type, props, ...children)
    },
    useState: <S,>(init: S | (() => S)): [S, (v: S | ((p: S) => S)) => void] => [typeof init === 'function' ? (init as () => S)() : init, () => {}],
    useEffect: (fn: () => void | (() => void)): void => { const cleanup = fn(); if (typeof cleanup === 'function') cleanup() },
  }
  const mod = createToolviewModule(fakeReact, ui, () => null, undefined, undefined, DealCanvasPanel)
  const fakeCtx = {
    get: (name: string) => name === 'sidebarRight'
      ? { openContent: (kind: string, params: any, opts: any) => opened.push({ kind, params, opts }) }
      : undefined,
    effect: (fn: any) => fn(),
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { registeredSlots.set(`${opts.name}:${opts.key}`, comp); return () => {} },
    },
  }
  mod.registerToolviews(fakeCtx, 'deals', (k: string) => k)
  const AnalyzeView = registeredSlots.get('tool.call.toolview:deals_analyze_deal')
  assert.ok(AnalyzeView)
  ReactDOMServer.renderToStaticMarkup(h(AnalyzeView, {
    phase: 'result',
    t: (k: string) => k,
    block: {
      meta: {
        schemaVersion: 2,
        kind: 'deal-canvas',
        callId: 'call_bug266',
        dealId: 'D1',
        title: 'T1',
        customer: '',
        archetypeId: 'general-fallback',
        verdict: '待核实',
        confidence: '推断',
        asOf: '2026-12-21',
        ledgerSignature: '0123456789abcdef',
        dataDir: '生意管家',
        evidenceRouteCompatible: true,
        anchorType: 'none',
        anchorId: '',
        anchorLabel: '',
        summary: { primaryUnit: 'bps', primaryDirection: 'higher-better', primaryValueBps: 1000, primaryValueTenthsMonth: null, floorVal: 1000, targetVal: 2000, uncertainUpperBoundOnly: true, revExVatCents: 100, netProfitCents: 10, peakCashOutCents: 0, clauseCount: 0 },
        input: { archetypeId: 'general-fallback', dealId: 'D1', title: 'T1', customer: '', asOf: '2026-12-21', unknowns: [], evidence: [] },
        unknowns: [],
        evidenceRefs: [],
      },
    },
  }))
  assert.equal(opened.length, 1)
  assert.equal(opened[0].kind, EVIDENCE_TAB_KIND)
  assert.equal(opened[0].params.scope, 'session', 'DealsAnalyzeToolView must pass scope=session')

  globalThis.fetch = (async (url: any) => {
    fetchedUrls.push(String(url))
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }) as any
  try {
    ReactDOMServer.renderToStaticMarkup(h(mod.EvidenceSidebarTab as any, {
      t: (k: string) => k,
      params: { evidenceId: 'ev_11111111111111111111', asOf: '2026-12-21', scope: 'session' },
    }))
    ReactDOMServer.renderToStaticMarkup(h(mod.EvidenceSidebarTab as any, {
      t: (k: string) => k,
      params: { evidenceId: 'ev_22222222222222222222', asOf: '2026-12-21' },
    }))
  } finally {
    globalThis.fetch = prevFetch
    void prevUseEffect
  }
  assert.match(fetchedUrls[0] ?? '', /scope=session/, 'EvidenceSidebarTab must append scope=session when passed')
  assert.doesNotMatch(fetchedUrls[1] ?? '', /scope=/, 'EvidenceSidebarTab must omit scope when absent')
})
