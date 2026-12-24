import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateDealEconomics, type DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { evaluateQuoteSandbox } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { hydrateCanvasInput, type DealCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { computeSandboxPresets } from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import {
  INITIAL_DEALS_MATTER,
  foldDealsMatterEvent,
  isSessionDrifted,
} from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH, HOME_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { createDealCanvasComponents } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const DEMO_SOURCE = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
const AS_OF = '2026-12-18'
const QUARTER = '2026Q4'

interface RegisteredRoute {
  path: string
  resource: (req: Request, meta: { principal: { kind: string } }) => Promise<Response>
}

interface RegisteredProjection {
  key: string
  init?: () => unknown
  apply?: (state: unknown, event: unknown) => unknown
}

interface RegisteredTool {
  name: string
  execute: (args: Record<string, unknown>, ctx: Record<string, unknown>) => Promise<Record<string, unknown>>
  output: {
    render: (args: Record<string, unknown>, value: Record<string, unknown>) => Array<{ type: string; text: string }>
    presentationMeta?: (args: Record<string, unknown>, value: Record<string, unknown>) => Record<string, unknown>
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), 'expected plain object')
  return value as Record<string, unknown>
}

function asArray(value: unknown): Array<Record<string, unknown>> {
  assert.ok(Array.isArray(value), 'expected array')
  return value as Array<Record<string, unknown>>
}

function setupHarnessExits(workspace: string, dataDir: string) {
  const tools = new Map<string, RegisteredTool>()
  registerTools({
    tools: {
      register(tool: RegisteredTool) {
        tools.set(tool.name, tool)
        return () => { tools.delete(tool.name) }
      },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
  }, { dataDir })

  const routes = new Map<string, RegisteredRoute>()
  const projections = new Map<string, RegisteredProjection>()
  const ctx = {
    effect(fn: () => unknown) { return fn() },
    inject(services: string[], cb: (c: unknown) => void) {
      if (services.includes('sessionProjections')) cb(ctx)
    },
    sessionProjections: {
      register(def: RegisteredProjection) {
        projections.set(def.key, def)
        return Promise.resolve({ dispose: async () => {} })
      },
    },
    webServer: {
      register(route: RegisteredRoute) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
    },
  }
  apply(ctx as Parameters<typeof apply>[0], { dataDir, demo: true })
  return { tools, routes, projections }
}

test('cross-exit oracle: overview, health, quote, analyze, projections, and evidence routes agree on single source of truth', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cross-exit-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  try {
    const { tools, routes, projections } = setupHarnessExits(workspace, dataDir)
    const snapRoute = routes.get(HOME_PATH)
    const evRoute = routes.get(EVIDENCE_PATH)
    assert.ok(snapRoute && evRoute, 'host routes must be registered')
    assert.ok(projections.has('dealsMatter') && projections.has('dealsCanvas'), 'projections must be registered')

    const snapResp = await snapRoute.resource(
      new Request(`http://127.0.0.1${HOME_PATH}?asOf=${AS_OF}&quarter=${QUARTER}`),
      { principal: { kind: 'owner' } },
    )
    assert.equal(snapResp.status, 200)
    const snap = asRecord(await snapResp.json())
    assert.equal(snap.ok, true)
    const expectedSig = computeLedgerSignature(dataDir, { asOf: AS_OF, quarter: QUARTER })
    assert.equal(snap.ledgerSignature, expectedSig)

    const execCtx = { agent: {}, callId: 'oracle_call', signal: new AbortController().signal }

    // 1. Overview parity: engine <-> tool <-> host snapshot
    const engOv = asRecord(await runOverview(dataDir, { asOf: AS_OF, quarter: QUARTER }))
    const ovTool = tools.get('deals_overview')!
    const ovArgs = { asOf: AS_OF, quarter: QUARTER }
    const toolOv = await ovTool.execute(ovArgs, execCtx)
    const hostOv = asRecord(snap.overview)
    assert.equal(asRecord(toolOv.figures).targetCents, asRecord(engOv.figures).targetCents)
    assert.equal(asRecord(hostOv.figures).targetCents, asRecord(engOv.figures).targetCents)
    assert.equal(asRecord(toolOv.figures).gapCents, asRecord(hostOv.figures).gapCents)
    const ovRendered = ovTool.output.render(ovArgs, toolOv)
    assert.ok(ovRendered.length > 0 && ovRendered[0].text.length > 0)
    const ovMeta = ovTool.output.presentationMeta!(ovArgs, toolOv)
    assert.equal(ovMeta.ledgerSignature, expectedSig)

    // 2. Health parity + host evidence resolution
    const engHealth = asRecord(await runHealth(dataDir, { asOf: AS_OF }))
    const hTool = tools.get('deals_health')!
    const hArgs = { asOf: AS_OF }
    const toolHealth = await hTool.execute(hArgs, execCtx)
    const hostHealth = asRecord(snap.health)
    const engOpps = asArray(engHealth.opportunities)
    const toolOpps = asArray(toolHealth.opportunities)
    const hostOpps = asArray(hostHealth.opportunities)
    assert.equal(toolOpps.length, engOpps.length)
    assert.equal(hostOpps.length, engOpps.length)
    assert.equal(asArray(toolHealth.attention).length, asArray(engHealth.attention).length)
    assert.equal(asArray(hostHealth.attention).length, asArray(engHealth.attention).length)
    const hMeta = hTool.output.presentationMeta!(hArgs, toolHealth)
    assert.equal(hMeta.ledgerSignature, expectedSig)
    assert.ok(hTool.output.render(hArgs, toolHealth)[0].text.length > 0)

    const firstHealthEv = asArray(toolOpps[0]?.evidence)[0]
    const hostHealthEv = asArray(hostOpps[0]?.evidence)[0]
    assert.ok(typeof hostHealthEv?.evidenceId === 'string')
    assert.equal(firstHealthEv?.file, hostHealthEv.file)
    assert.equal(firstHealthEv?.locator, hostHealthEv.locator)
    assert.equal(firstHealthEv?.excerpt, hostHealthEv.excerpt)
    const hEvResp = await evRoute.resource(
      new Request(`http://127.0.0.1${EVIDENCE_PATH}?id=${encodeURIComponent(hostHealthEv.evidenceId)}`),
      { principal: { kind: 'owner' } },
    )
    assert.equal(hEvResp.status, 200)
    assert.equal(asRecord(await hEvResp.json()).ok, true)

    // 3. Quotes parity + host evidence resolution
    const engQuotes = asRecord(await runQuotes(dataDir, { asOf: AS_OF }))
    const qTool = tools.get('deals_quote')!
    const qArgs = { asOf: AS_OF }
    const toolQuotes = await qTool.execute(qArgs, execCtx)
    const hostQuotes = asRecord(snap.quotes)
    const engQuoteList = asArray(engQuotes.quotes)
    const toolQuoteList = asArray(toolQuotes.quotes)
    const hostQuoteList = asArray(hostQuotes.quotes)
    assert.equal(toolQuoteList.length, engQuoteList.length)
    assert.equal(hostQuoteList.length, engQuoteList.length)
    for (let i = 0; i < engQuoteList.length; i += 1) {
      assert.equal(toolQuoteList[i].verdict, engQuoteList[i].verdict)
      assert.equal(hostQuoteList[i].verdict, engQuoteList[i].verdict)
      assert.equal(toolQuoteList[i].marginBps, engQuoteList[i].marginBps)
      assert.equal(hostQuoteList[i].marginBps, engQuoteList[i].marginBps)
      assert.equal(toolQuoteList[i].floorPriceCents, engQuoteList[i].floorPriceCents)
      assert.equal(hostQuoteList[i].targetPriceCents, engQuoteList[i].targetPriceCents)
    }
    const qMeta = qTool.output.presentationMeta!(qArgs, toolQuotes)
    assert.equal(qMeta.ledgerSignature, expectedSig)
    assert.ok(qTool.output.render(qArgs, toolQuotes)[0].text.length > 0)

    const firstQuoteEv = asArray(toolQuoteList[0]?.evidence)[0]
    const hostQuoteEv = asArray(hostQuoteList[0]?.evidence)[0]
    assert.ok(typeof hostQuoteEv?.evidenceId === 'string')
    assert.equal(firstQuoteEv?.file, hostQuoteEv.file)
    assert.equal(firstQuoteEv?.locator, hostQuoteEv.locator)
    assert.equal(firstQuoteEv?.excerpt, hostQuoteEv.excerpt)
    const qEvResp = await evRoute.resource(
      new Request(`http://127.0.0.1${EVIDENCE_PATH}?id=${encodeURIComponent(hostQuoteEv.evidenceId)}`),
      { principal: { kind: 'owner' } },
    )
    assert.equal(qEvResp.status, 200)
    assert.equal(asRecord(await qEvResp.json()).ok, true)

    // 4. deals_analyze_deal parity across fixed-delivery, trade-epc, and general-fallback
    const analyzeTool = tools.get('deals_analyze_deal')!
    const analyzeCases: DealAnalyzeInput[] = [
      {
        archetypeId: 'fixed-delivery',
        dealId: 'ORACLE-FD-1',
        title: '固定交付一致性',
        customer: '客户甲',
        asOf: AS_OF,
        fixedDelivery: {
          quoteInput: {
            quoteAmountCents: 200_000_000,
            vatRateBps: 600,
            directCostCents: 50_000_000,
            personDaysHundredths: 10_000,
            dayRateCents: 150_000,
            warrantyYears: 1,
            warrantyRateBps: 200,
            avgFundedCents: 20_000_000,
            annualCapitalRateBps: 600,
            fundingDays: 60,
            surchargeRateBps: 1200,
            advanceRatioBps: 3000,
            scopeDefined: true,
            plannedDurationDays: 90,
          },
          rules: DEFAULT_RULES.quote,
        },
        unknowns: [],
        evidence: [],
      },
      {
        archetypeId: 'trade-epc',
        dealId: 'ORACLE-EPC-1',
        title: '集成单一致性',
        customer: '客户乙',
        asOf: AS_OF,
        tradeEpc: {
          quoteAmountCents: 1_000_000_000,
          vatRateBps: 1300,
          bomCostCents: 800_000_000,
          bomVatRateBps: 1300,
          logisticsAndInstallCents: 20_000_000,
          logisticsVatRateBps: 600,
          surchargeRateBps: 1200,
          rebateRateBps: 300,
          rebateLocked: false,
          customerAdvanceBps: 2000,
          retentionBps: 1000,
          upstreamPrepayBps: 6000,
          supplierPayDays: 30,
          customerPayDays: 120,
          retentionExtraDays: 60,
          annualCapitalRateBps: 600,
          floorNetMarginBps: 600,
          targetNetMarginBps: 1200,
          peakCashCapCents: 500_000_000,
        },
        unknowns: [],
        evidence: [],
      },
      {
        archetypeId: 'general-fallback',
        dealId: 'ORACLE-GF-1',
        title: '待核实一致性',
        customer: '客户丙',
        asOf: AS_OF,
        generalFallback: {
          grossRevenueCents: 300_000_000,
          vatRateBps: 600,
          surchargeRateBps: 1200,
          knownCosts: [{ label: '基础成本', amountCents: 100_000_000, verified: true }],
          knownFundingDays: null,
          annualCapitalRateBps: 600,
          floorMarginBps: 1000,
          targetMarginBps: 2000,
          hasCriticalCostUnknown: true,
        },
        unknowns: [{ item: '交付边界成本', reason: '缺报价', needed: '供应商确认', impactsEconomics: true }],
        evidence: [],
      },
    ]

    let lastMeta: Record<string, unknown> | null = null
    for (const c of analyzeCases) {
      const payloadArgs: Record<string, unknown> = {
        asOf: c.asOf,
        dealId: c.dealId,
        title: c.title,
        customer: c.customer,
        archetypeId: c.archetypeId,
        unknowns: c.unknowns,
        evidence: c.evidence,
        ...(c.fixedDelivery ? { fixedDelivery: c.fixedDelivery } : {}),
        ...(c.tradeEpc ? { tradeEpc: c.tradeEpc } : {}),
        ...(c.generalFallback ? { generalFallback: c.generalFallback } : {}),
      }
      const direct = evaluateDealEconomics(c)
      const toolRes = await analyzeTool.execute(payloadArgs, { agent: {}, callId: `oracle_${c.dealId}`, signal: new AbortController().signal })
      assert.equal(toolRes.verdict, direct.verdict, `${c.archetypeId}: tool verdict diverged from engine`)
      if (c.archetypeId === 'general-fallback') {
        assert.equal(toolRes.verdict, '待核实')
      }
      const meta = analyzeTool.output.presentationMeta!(payloadArgs, toolRes)
      assert.equal(meta.verdict, direct.verdict, `${c.archetypeId}: presentationMeta verdict diverged`)
      assert.equal(meta.ledgerSignature, expectedSig, `${c.archetypeId}: ledgerSignature diverged`)
      const blocks = analyzeTool.output.render(payloadArgs, toolRes)
      assert.ok(blocks[0].text.includes('必须谈的条款：'), `${c.archetypeId}: missing trailing clauses`)
      lastMeta = meta
    }

    // Verify session-scoped analyze evidence resolves via /deals-butler/evidence?scope=session
    const sourceEvFile = join(dataDir, '原始资料', 'oracle-ev.md')
    writeFileSync(sourceEvFile, 'oracle verified excerpt: 客户已确认首期款 30%。\n', 'utf8')
    const evAnalyzeArgs: Record<string, unknown> = {
      asOf: AS_OF,
      dealId: 'ORACLE-EV-1',
      title: '证据贯通单',
      customer: '客户甲',
      archetypeId: 'general-fallback',
      generalFallback: {
        grossRevenueCents: 100_000_000,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        knownCosts: [{ label: '成本', amountCents: 20_000_000, verified: true }],
        knownFundingDays: 30,
        annualCapitalRateBps: 600,
        floorMarginBps: 1000,
        targetMarginBps: 2000,
        hasCriticalCostUnknown: false,
      },
      unknowns: [],
      evidence: [{ file: '原始资料/oracle-ev.md', locator: 'L1', excerpt: '客户已确认首期款 30%。' }],
    }
    const evAnalyzeRes = await analyzeTool.execute(evAnalyzeArgs, { agent: {}, callId: 'oracle_ev', signal: new AbortController().signal })
    const sessionEvId = String(asArray(evAnalyzeRes.evidence)[0]?.evidenceId ?? '')
    assert.match(sessionEvId, /^ev_[0-9a-f]{20}$/)
    const sEvResp = await evRoute.resource(
      new Request(`http://127.0.0.1${EVIDENCE_PATH}?id=${encodeURIComponent(sessionEvId)}&scope=session`),
      { principal: { kind: 'owner' } },
    )
    assert.equal(sEvResp.status, 200)
    const sEvBody = asRecord(await sEvResp.json())
    assert.equal(sEvBody.ok, true)
    assert.equal(sEvBody.verified, true)

    // Verify registered host projections (`dealsMatter` and `dealsCanvas`) fold via their real `apply` handlers
    const matterProj = projections.get('dealsMatter')!
    const canvasProj = projections.get('dealsCanvas')!
    assert.equal(typeof matterProj.apply, 'function', 'dealsMatter projection must expose apply()')
    assert.equal(typeof canvasProj.apply, 'function', 'dealsCanvas projection must expose apply()')
    const matterInit = matterProj.init ? matterProj.init() : INITIAL_DEALS_MATTER
    const matterFromHost = matterProj.apply!(matterInit, { type: 'tool/result', data: { meta: lastMeta } })
    const matterDirect = foldDealsMatterEvent(INITIAL_DEALS_MATTER, { type: 'tool/result', data: { meta: lastMeta } })
    assert.deepEqual(matterFromHost, matterDirect)
    assert.equal(isSessionDrifted(matterFromHost as typeof INITIAL_DEALS_MATTER, { asOf: AS_OF, ledgerSignature: expectedSig }), false)
    const canvasInit = canvasProj.init ? canvasProj.init() : { latestCallId: null, entries: [] }
    const canvasAfter = asRecord(canvasProj.apply!(canvasInit, { type: 'tool/result', data: { meta: lastMeta } }))
    assert.equal(typeof canvasAfter.latestCallId === 'string' && canvasAfter.latestCallId.length > 0, true)
    assert.equal(Array.isArray(canvasAfter.entries) && canvasAfter.entries.length === 1, true)
    const quoteCsv = join(dataDir, '报价', '报价单.csv')
    writeFileSync(quoteCsv, readFileSync(quoteCsv, 'utf8').replace('8800000', '9350000'), 'utf8')
    const driftedSig = computeLedgerSignature(dataDir, { asOf: AS_OF, quarter: QUARTER })
    assert.notEqual(driftedSig, expectedSig)
    assert.equal(isSessionDrifted(matterFromHost as typeof INITIAL_DEALS_MATTER, { asOf: AS_OF, ledgerSignature: driftedSig }), true)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('cross-exit overlay oracle: trade-epc Layer 1 flip-verdict matches across analyze, render, presentationMeta, DealCanvasPanel, and dealsCanvas checkpoint replay', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cross-exit-ovr-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  const tradeOvrDir = join(dataDir, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(tradeOvrDir, { recursive: true })
  writeFileSync(
    join(tradeOvrDir, 'economics.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      thresholds: { floorNetMarginBps: 400, cashTrapAlertDays: 200 },
      costAdjusters: [
        { id: 'channel-fee', label: '渠道服务费', kind: 'cost', basis: 'revExVat', rateBps: 250, enabled: true },
      ],
    }),
  )
  writeFileSync(
    join(tradeOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      customClauses: [
        {
          id: 'med.dealerAuth',
          label: '原厂经销授权核验',
          severity: 'danger',
          when: { op: 'eq', metric: 'always', value: true },
          negotiationScript: '未取得书面授权禁止发货',
        },
      ],
    }),
  )
  try {
    const { tools, projections } = setupHarnessExits(workspace, dataDir)
    const analyzeTool = tools.get('deals_analyze_deal')!
    const payloadArgs: Record<string, unknown> = {
      asOf: '2026-12-21',
      dealId: 'DEAL-EPC-204',
      title: '华东三甲医院 CT 影像设备集成采购',
      customer: '华东医科大学附属医院',
      archetypeId: 'trade-epc',
      tradeEpc: {
        quoteAmountCents: 1_200_000_000,
        vatRateBps: 1300,
        bomCostCents: 1_070_000_000,
        bomVatRateBps: 1300,
        logisticsAndInstallCents: 25_000_000,
        logisticsVatRateBps: 600,
        surchargeRateBps: 1200,
        rebateRateBps: 400,
        rebateLocked: false,
        customerAdvanceBps: 1000,
        retentionBps: 2000,
        upstreamPrepayBps: 10000,
        supplierPayDays: 30,
        customerPayDays: 180,
        retentionExtraDays: 60,
        annualCapitalRateBps: 600,
        peakCashCapCents: 2_000_000_000,
      },
      unknowns: [],
      evidence: [],
    }
    const toolRes = await analyzeTool.execute(payloadArgs, { agent: {}, callId: 'oracle_ovr_epc', signal: new AbortController().signal })
    assert.equal(toolRes.verdict, '不能接')
    const toolSummary = asRecord(toolRes.summary)
    assert.equal(toolSummary.netProfitCents, 33078677)
    const toolClauses = asArray(toolRes.clauses)
    assert.ok(toolClauses.some((c) => c.key === 'med.dealerAuth'))
    assert.equal(toolClauses.some((c) => c.key === 'trade.backToBackTerms'), false, 'cashTrapAlertDays=200 must suppress backToBackTerms')

    const rendered = analyzeTool.output.render(payloadArgs, toolRes)[0].text
    assert.match(rendered, /不能接/)
    assert.match(rendered, /原厂经销授权核验/)

    const meta = analyzeTool.output.presentationMeta!(payloadArgs, toolRes) as unknown as DealCanvasMeta & { blueprintOverlay?: unknown }
    assert.equal(meta.verdict, '不能接', 'presentationMeta must match analyze verdict under Layer 1 overlay')
    assert.equal(meta.summary.netProfitCents, 33078677, 'presentationMeta must match analyze netProfitCents under Layer 1 overlay')
    assert.equal(meta.summary.primaryValueBps, toolSummary.primaryValueBps)
    assert.ok(meta.blueprintOverlay, 'presentationMeta must carry compact blueprintOverlay')

    const canvasUi = createUiPrimitives(React)
    const { DealCanvasPanel } = createDealCanvasComponents(React, canvasUi)
    const flatZh = flattenLocale(zh)
    const tZh = (k: string) => flatZh[k] ?? k
    const html = renderToStaticMarkup(React.createElement(DealCanvasPanel, { t: tZh, meta, density: 'full' }))
    assert.match(html, /不能接/)
    assert.match(html, /原厂经销授权核验（未取得书面授权禁止发货）/)
    assert.doesNotMatch(html, /canvasClause\.med\.dealerAuth/)

    // Checkpoint compatibility: fold legacy entry (no blueprintOverlay) then new entry (with blueprintOverlay)
    const bareRes = evaluateDealEconomics(hydrateCanvasInput(meta), {})
    assert.equal(bareRes.verdict, '有条件接', 'bare un-overlaid call would disagree — proving overlay is what keeps exits unified')
    const canvasProj = projections.get('dealsCanvas')!
    const legacyEntry: DealCanvasMeta = {
      ...(meta as DealCanvasMeta),
      callId: 'legacy_no_overlay',
      verdict: bareRes.verdict,
    }
    delete (legacyEntry as { blueprintOverlay?: unknown }).blueprintOverlay
    const seededState = canvasProj.apply!(canvasProj.init!(), { type: 'tool/result', data: { meta: legacyEntry } })
    const afterNew = canvasProj.apply!(seededState, { type: 'tool/result', data: { meta } })
    const fromFresh = canvasProj.apply!(
      canvasProj.apply!(canvasProj.init!(), { type: 'tool/result', data: { meta: legacyEntry } }),
      { type: 'tool/result', data: { meta } },
    )
    assert.deepEqual(afterNew, fromFresh)
    assert.equal((asArray(asRecord(afterNew).entries)[0]).verdict, '不能接')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('cross-exit fixed-delivery Layer 1 oracle: deals_quote, buildHomeSnapshot, and deals_analyze_deal share 01-fixed-delivery override even without 规则.json', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cross-exit-fd-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  rmSync(join(dataDir, '规则.json'), { force: true })
  const fixedOvrDir = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery')
  mkdirSync(fixedOvrDir, { recursive: true })
  writeFileSync(
    join(fixedOvrDir, 'economics.override.json'),
    JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 2200, targetMarginBps: 2800 },
      costAdjusters: [
        { id: 'pmo-fee', label: 'PMO 管理费', kind: 'cost', basis: 'revExVat', rateBps: 300, enabled: true },
      ],
    }),
  )
  writeFileSync(
    join(fixedOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'fixed-delivery',
      customClauses: [
        {
          id: 'corp.signoff',
          label: '交付总监签核',
          severity: 'danger',
          when: { op: 'eq', metric: 'always', value: true },
          negotiationScript: '须附交付总监签字评审单',
        },
      ],
    }),
  )
  try {
    const { tools } = setupHarnessExits(workspace, dataDir)
    const qTool = tools.get('deals_quote')!
    const aTool = tools.get('deals_analyze_deal')!
    const execCtx = { agent: {}, callId: 'oracle_fd_ovr', signal: new AbortController().signal }

    const toolQuotes = await qTool.execute({ asOf: AS_OF }, execCtx)
    const snap = asRecord(await buildHomeSnapshot(dataDir, { asOf: AS_OF, quarter: QUARTER }))
    const hostQuotes = asRecord(snap.quotes)
    const qItem = asArray(toolQuotes.quotes)[0]
    const hostQItem = asArray(hostQuotes.quotes)[0]

    assert.match(String(asRecord(toolQuotes.rulesSource).file ?? ''), /archetypes\/01-fixed-delivery/, 'deals_quote must report archetypes/01-fixed-delivery when 规则.json is absent')
    assert.notEqual(asRecord(toolQuotes.rulesSource).status, 'missing')
    assert.equal(qItem.floorMarginBps, 2200)
    assert.equal(qItem.targetMarginBps, 2800)
    assert.equal(hostQItem.verdict, qItem.verdict)
    assert.equal(hostQItem.trueMarginBps, qItem.trueMarginBps)
    assert.equal(hostQItem.floorPriceCents, qItem.floorPriceCents)
    assert.match(String(qItem.mustNegotiateText), /交付总监签核/)

    const analyzeRes = await aTool.execute({
      asOf: AS_OF,
      dealId: String(qItem.quoteId),
      title: String(qItem.project),
      customer: String(qItem.customer ?? ''),
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: asRecord(qItem.inputs) },
      unknowns: [],
      evidence: [],
    }, execCtx)
    const analyzeSummary = asRecord(analyzeRes.summary)
    assert.match(String(asRecord(analyzeRes.rulesSource).file ?? ''), /archetypes\/01-fixed-delivery/, 'deals_analyze_deal must report archetypes/01-fixed-delivery when 规则.json is absent')
    assert.notEqual(asRecord(analyzeRes.rulesSource).status, 'missing')
    assert.equal(analyzeRes.verdict, qItem.verdict)
    assert.equal(analyzeSummary.primaryValueBps, qItem.trueMarginBps)
    assert.equal(analyzeSummary.floorVal, qItem.floorMarginBps)
    assert.match(String(analyzeRes.mustNegotiateText), /交付总监签核/)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('Audit P1-1: QuoteSandboxPanel/evaluateQuoteSandbox, computeSandboxPresets, and evalFixedDelivery.sandbox match customClauses and disabledClauseIds', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cross-exit-sb-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  rmSync(join(dataDir, '规则.json'), { force: true })
  const fixedOvrDir = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery')
  mkdirSync(fixedOvrDir, { recursive: true })
  writeFileSync(
    join(fixedOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'fixed-delivery',
      customClauses: [
        {
          id: 'corp.signoff',
          label: '交付总监签核',
          severity: 'danger',
          when: { op: 'eq', metric: 'always', value: true },
          negotiationScript: '须附交付总监签字评审单',
        },
      ],
    }),
  )
  try {
    const cleanInput = {
      quoteAmountCents: 1_000_000_000,
      vatRateBps: 600,
      directCostCents: 300_000_000,
      personDaysHundredths: 100_000,
      dayRateCents: 150_000,
      warrantyYears: 1,
      warrantyRateBps: 100,
      avgFundedCents: 100_000_000,
      annualCapitalRateBps: 600,
      fundingDays: 60,
      surchargeRateBps: 1200,
      advanceRatioBps: 4000,
      scopeDefined: true,
      plannedDurationDays: 90,
    }
    const overlay = {
      customClauses: [
        {
          id: 'corp.signoff',
          label: '交付总监签核',
          severity: 'danger' as const,
          when: { op: 'eq' as const, metric: 'always', value: true },
          negotiationScript: '须附交付总监签字评审单',
          enabled: true,
          origin: 'company-config' as const,
        },
      ],
    }
    const fdEval = evaluateDealEconomics({
      archetypeId: 'fixed-delivery',
      dealId: 'SB-OV-1',
      title: 'Clean Quote',
      customer: 'C',
      asOf: AS_OF,
      fixedDelivery: { quoteInput: cleanInput, rules: DEFAULT_RULES.quote },
      unknowns: [],
      evidence: [],
    }, {}, overlay)
    assert.equal(fdEval.verdict, '有条件接')
    assert.equal(fdEval.fixedDelivery!.sandbox.base.verdict, '有条件接', 'evalFixedDelivery.sandbox.base must apply customClauses')
    assert.equal(fdEval.fixedDelivery!.sandbox.sim.verdict, '有条件接', 'evalFixedDelivery.sandbox.sim must apply customClauses')
    assert.ok(fdEval.fixedDelivery!.sandbox.sim.mustNegotiate.some((m) => m.key === 'corp.signoff'))

    const quoteObj = {
      quoteId: 'SB-OV-1',
      inputs: cleanInput,
      quoteRules: DEFAULT_RULES.quote,
      blueprintOverlay: overlay,
    }
    const presets = computeSandboxPresets(quoteObj, { quote: DEFAULT_RULES.quote })
    assert.equal(presets.find((p) => p.id === 'base')?.verdict, '有条件接', 'computeSandboxPresets base must match customClauses')
    assert.equal(presets.find((p) => p.id === 'target')?.verdict, '有条件接', 'computeSandboxPresets target must match customClauses')

    const sbEval = (evaluateQuoteSandbox as (...args: unknown[]) => ReturnType<typeof evaluateQuoteSandbox>)(
      cleanInput,
      {},
      DEFAULT_RULES.quote,
      null,
      overlay,
    )
    assert.equal(sbEval.sim.verdict, '有条件接')
    assert.ok(sbEval.sim.mustNegotiate.some((m) => m.key === 'corp.signoff'))

    // Symmetrically: disabledClauseIds flips 有条件接 -> 能接 across all exits
    const quoteWithClause = { ...cleanInput, advanceRatioBps: 1000 }
    const disOverlay = { disabledClauseIds: ['fixed.payment'] }
    const fdDis = evaluateDealEconomics({
      archetypeId: 'fixed-delivery',
      dealId: 'SB-DIS-1',
      title: 'Dis Quote',
      customer: 'C',
      asOf: AS_OF,
      fixedDelivery: { quoteInput: quoteWithClause, rules: DEFAULT_RULES.quote },
      unknowns: [],
      evidence: [],
    }, {}, disOverlay)
    assert.equal(fdDis.verdict, '能接')
    assert.equal(fdDis.fixedDelivery!.sandbox.sim.verdict, '能接', 'disabledClauseIds must apply inside sandbox.sim')
    assert.equal(fdDis.fixedDelivery!.sandbox.sim.mustNegotiate.length, 0)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('Audit P2-1 & P2-2: rulesSource isolates per-archetype Layer 1 attribution, preserves warning status, and renderDealAnalysis uses overridden built-in labels', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cross-exit-src-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  rmSync(join(dataDir, '规则.json'), { force: true })
  const tradeOvrDir = join(dataDir, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(tradeOvrDir, { recursive: true })
  writeFileSync(
    join(tradeOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      customClauses: [
        {
          id: 'trade.priceFloor',
          label: '公司特批底价条款',
          severity: 'danger',
          when: { op: 'eq', metric: 'always', value: true },
          negotiationScript: '低于 12% 须总经理书面特批',
        },
      ],
    }),
  )
  try {
    const { tools } = setupHarnessExits(workspace, dataDir)
    const aTool = tools.get('deals_analyze_deal')!
    const qTool = tools.get('deals_quote')!
    const execCtx = { agent: {}, callId: 'oracle_p2_1', signal: new AbortController().signal }

    // Only 02-trade-epc override exists -> fixed-delivery must NOT claim archetypes/01-fixed-delivery
    const qRes = await qTool.execute({ asOf: AS_OF }, execCtx)
    const qItem = asArray(qRes.quotes)[0]
    const fdRes = await aTool.execute({
      asOf: AS_OF,
      dealId: String(qItem.quoteId),
      title: String(qItem.project),
      customer: String(qItem.customer ?? ''),
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: asRecord(qItem.inputs) },
      unknowns: [],
      evidence: [],
    }, execCtx)
    assert.doesNotMatch(String(asRecord(fdRes.rulesSource).file ?? ''), /archetypes\/01-fixed-delivery/, 'unrelated trade-epc override must not be attributed to 01-fixed-delivery')

    // Overridden built-in clause trade.priceFloor renders custom Chinese label & script
    const trRes = await aTool.execute({
      asOf: AS_OF,
      dealId: 'TR-OVR-LABEL',
      title: 'Trade Override Label',
      customer: 'C',
      archetypeId: 'trade-epc',
      tradeEpc: {
        quoteAmountCents: 1_000_000_000,
        vatRateBps: 1300,
        bomCostCents: 800_000_000,
        bomVatRateBps: 1300,
        logisticsAndInstallCents: 20_000_000,
        logisticsVatRateBps: 600,
        surchargeRateBps: 1200,
        rebateRateBps: 0,
        rebateLocked: true,
        customerAdvanceBps: 5000,
        retentionBps: 0,
        upstreamPrepayBps: 0,
        supplierPayDays: 30,
        customerPayDays: 30,
        retentionExtraDays: 60,
        annualCapitalRateBps: 600,
        peakCashCapCents: 2_000_000_000,
      },
      unknowns: [],
      evidence: [],
    }, execCtx)
    const trRendered = aTool.output.render({}, trRes)[0].text
    assert.match(trRendered, /公司特批底价条款（低于 12% 须总经理书面特批）/)
    assert.doesNotMatch(trRendered, /补足报价水平以达到目标净利率 —/)

    // Valid 规则.json + malformed Layer 1 override on 01-fixed-delivery -> both exits elevate status to 'warning'
    writeFileSync(join(dataDir, '规则.json'), readFileSync(join(DEMO_SOURCE, '规则.json'), 'utf8'))
    const fdOvrDir = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(fdOvrDir, { recursive: true })
    writeFileSync(join(fdOvrDir, 'economics.override.json'), '{bad json')
    const qWarn = await qTool.execute({ asOf: AS_OF }, execCtx)
    const fdWarn = await aTool.execute({
      asOf: AS_OF,
      dealId: String(qItem.quoteId),
      title: String(qItem.project),
      customer: String(qItem.customer ?? ''),
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: asRecord(qItem.inputs) },
      unknowns: [],
      evidence: [],
    }, execCtx)
    assert.equal(asRecord(qWarn.rulesSource).status, 'warning', 'deals_quote must elevate status to warning when Layer 1 has errors')
    assert.equal(asRecord(fdWarn.rulesSource).status, 'warning', 'deals_analyze_deal must elevate status to warning when Layer 1 has errors')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
