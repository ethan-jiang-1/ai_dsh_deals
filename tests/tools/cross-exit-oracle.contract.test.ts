import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { evaluateDealEconomics, type DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import {
  INITIAL_DEALS_MATTER,
  foldDealsMatterEvent,
  isSessionDrifted,
} from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH, HOME_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'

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
