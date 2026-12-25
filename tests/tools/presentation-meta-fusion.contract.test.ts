import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { INITIAL_DEALS_MATTER, foldDealsMatterEvent, isSessionDrifted } from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup

test('computeLedgerSignature is deterministic, 16-char hex, and detects same-day table mutations', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'deals-sig-test-'))
  try {
    cpSync(DEMO, tmp, { recursive: true })
    const sig1 = computeLedgerSignature(tmp, { asOf: '2026-12-18', quarter: '2026Q4' })
    const sig2 = computeLedgerSignature(tmp, { asOf: '2026-12-18', quarter: '2026Q4' })
    assert.match(sig1, /^[0-9a-f]{16}$/)
    assert.equal(sig1, sig2)

    const quoteFile = join(tmp, '报价', '报价单.csv')
    const raw = readFileSync(quoteFile, 'utf8')
    writeFileSync(quoteFile, raw.replace('8800000', '9250000'), 'utf8')
    const sig3 = computeLedgerSignature(tmp, { asOf: '2026-12-18', quarter: '2026Q4' })
    assert.notEqual(sig3, sig1, 'same-day edit to quote CSV must immediately change ledgerSignature')
    assert.equal(computeLedgerSignature(join(tmp, 'does-not-exist'), { asOf: '2026-12-18' }).length, 16)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('deals_quote, deals_health, deals_overview presentationMeta emit anchorType, anchorId, anchorLabel, and matching ledgerSignature', async () => {
  const registered = new Map<string, any>()
  const ctx = {
    workingDirectory: { get: () => fileURLToPath(new URL('../../deals-workspace/', import.meta.url)), ensure: async () => fileURLToPath(new URL('../../deals-workspace/', import.meta.url)) },
    tools: { guard() {}, register: (tool: any) => { registered.set(tool.name, tool); return () => {} } },
  }
  registerTools(ctx, { dataDir: DEMO })
  const expectedSig = computeLedgerSignature(DEMO, { asOf: '2026-12-18', quarter: '2026Q4' })

  const ovArgs = { asOf: '2026-12-18', quarter: '2026Q4' }
  const ovVal = await registered.get('deals_overview').execute(ovArgs, { agent: { session: {} } })
  const ovMeta = registered.get('deals_overview').output.presentationMeta(ovArgs, ovVal)
  assert.equal(ovMeta.ledgerSignature, expectedSig)
  assert.equal(ovMeta.anchorType, 'contract')

  const hArgs = { asOf: '2026-12-18', opportunityId: 'OPP-1102' }
  const hVal = await registered.get('deals_health').execute(hArgs, { agent: { session: {} } })
  const hMeta = registered.get('deals_health').output.presentationMeta(hArgs, hVal)
  assert.equal(hMeta.anchorType, 'opportunity')
  assert.equal(hMeta.anchorId, 'OPP-1102')
  assert.ok(hMeta.anchorLabel.includes('OPP-1102'))

  const qArgs = { asOf: '2026-12-18', quoteId: 'BJ-2026-1201' }
  const qVal = await registered.get('deals_quote').execute(qArgs, { agent: { session: {} } })
  const qMeta = registered.get('deals_quote').output.presentationMeta(qArgs, qVal)
  assert.equal(qMeta.anchorType, 'quote')
  assert.equal(qMeta.anchorId, 'BJ-2026-1201')
  assert.equal(qMeta.verdict, '不能接')
  const quarterSnap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18' })
  assert.equal(hMeta.quarter, quarterSnap.quarter, 'deals_health meta.quarter must match the host snapshot quarter')
  assert.equal(qMeta.quarter, quarterSnap.quarter, 'deals_quote meta.quarter must match the host snapshot quarter')
  assert.ok(hMeta.quarter !== '' && qMeta.quarter !== '')
})

test('toolview renders legacy meta safely and renders bounded compareRows delta strip when present', () => {
  const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  const plugin = def.factory((name: string) => { if (name === 'react') return React; throw new Error(name) })
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => (k: string) => k },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  })
  const QuoteView = regs.find((r) => r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_quote').comp
  const legacyHtml = render(React.createElement(QuoteView, {
    phase: 'result',
    t: (k: string) => k,
    block: { meta: { schemaVersion: 1, kind: 'quote', asOf: '2026-12-17', headline: 'Legacy', rows: [{ label: 'Margin', value: '8.86%' }] } },
  }))
  assert.match(legacyHtml, /Legacy/)
  assert.doesNotMatch(legacyHtml, /dbt-delta-strip/)

  const deltaHtml = render(React.createElement(QuoteView, {
    phase: 'result',
    t: (k: string) => k,
    block: {
      meta: {
        schemaVersion: 1,
        kind: 'quote',
        asOf: '2026-12-20',
        headline: 'Delta',
        rows: [{ label: 'Margin', value: '13.31%' }],
        compareRows: [
          { label: 'Price', before: '880 万', after: '925 万', delta: '+45 万' },
          { label: 'Margin', before: '8.86%', after: '13.31%', delta: '+4.45%' },
        ],
      },
    },
  }))
  assert.match(deltaHtml, /dbt-delta-strip/)
  assert.match(deltaHtml, /880 万/)
  assert.match(deltaHtml, /13\.31%/)
})

test('health/quote/analyze ledgerSignature equals the host snapshot signature and does not flag drift (BUG-093)', async () => {
  const registered = new Map<string, any>()
  const ctx = {
    workingDirectory: { get: () => fileURLToPath(new URL('../../deals-workspace/', import.meta.url)), ensure: async () => fileURLToPath(new URL('../../deals-workspace/', import.meta.url)) },
    tools: { guard() {}, register: (tool: any) => { registered.set(tool.name, tool); return () => {} } },
  }
  registerTools(ctx, { dataDir: DEMO })
  const snap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18' })
  const hostSig = computeLedgerSignature(DEMO, { asOf: snap.asOf, quarter: snap.quarter })
  const cases: Array<[string, any]> = [
    ['deals_health', { asOf: '2026-12-18', opportunityId: 'OPP-1102' }],
    ['deals_quote', { asOf: '2026-12-18', quoteId: 'BJ-2026-1201' }],
    ['deals_analyze_deal', {
      asOf: '2026-12-18', dealId: 'DEAL-SIG-1', title: '签名守卫', archetypeId: 'general-fallback',
      generalFallback: { grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200, knownCosts: [], knownFundingDays: 30, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false },
      unknowns: [], evidence: [],
    }],
  ]
  for (const [name, args] of cases) {
    const value = await registered.get(name).execute(args, { agent: { session: {} } })
    const meta = registered.get(name).output.presentationMeta(args, value)
    assert.equal(meta.ledgerSignature, hostSig, `${name} must share the host snapshot ledgerSignature`)
  }
  const hVal = await registered.get('deals_health').execute(cases[0][1], { agent: { session: {} } })
  const hMeta = registered.get('deals_health').output.presentationMeta(cases[0][1], hVal)
  const matter = foldDealsMatterEvent(INITIAL_DEALS_MATTER, { type: 'tool/result', data: { meta: hMeta } })
  assert.equal(isSessionDrifted(matter, { asOf: snap.asOf, ledgerSignature: hostSig }), false)
})
