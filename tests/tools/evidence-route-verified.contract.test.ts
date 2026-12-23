import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildOverviewMeta } from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

test('BUG-201: evidenceId includes verified flag so unverified analyze excerpt never collides with snapshot copy', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-evidence-id-'))
  try {
    cpSync(DEMO, root, { recursive: true })
    mkdirSync(join(root, '原始资料', 'L1'), { recursive: true })
    const long = '竞品提及：' + '对方报价更低并且承诺更多服务，'.repeat(60)
    writeFileSync(join(root, '原始资料', 'L1', '2026-12-10-long.md'),
      `---\nsource: meeting\nopportunityId: OPP-1101\ndate: 2026-12-10\n---\n# 会议\n\n${long}\n`)

    const snap = await buildHomeSnapshot(root, { asOf: '2026-12-17' })
    const all: any[] = []
    const walk = (v: any) => {
      if (Array.isArray(v)) return v.forEach(walk)
      if (v && typeof v === 'object') {
        if (v.kind === 'document' && typeof v.evidenceId === 'string') all.push(v)
        Object.values(v).forEach(walk)
      }
    }
    walk(snap)
    const ev = all.find((e) => typeof e.excerpt === 'string' && e.excerpt.endsWith('…'))
    assert.ok(ev, '快照里应有系统截断的 document evidence')
    assert.equal(ev.verified, true)

    const tools: any[] = []
    registerTools({
      tools: { register: (t: any) => { tools.push(t); return () => {} }, guard: () => () => {} },
      workingDirectory: { get: () => root, ensure: async () => root },
    } as any, { dataDir: root })
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
    const value = await analyze.execute({
      asOf: '2026-12-17', dealId: 'L3-1', title: 'L3-1', archetypeId: 'general-fallback',
      generalFallback: { grossRevenueCents: 200000000, vatRateBps: 600, surchargeRateBps: 1200, knownCosts: [], knownFundingDays: 30, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false },
      unknowns: [], evidence: [{ file: ev.file, locator: ev.locator, excerpt: ev.excerpt }],
    }, { agent: {}, callId: 'l3-1', signal: new AbortController().signal })
    assert.equal(value.evidence[0].verified, false)
    assert.equal(value.evidence[0].evidenceId, ev.evidenceId, 'evidenceId remains coordinate-based for missing-source lookup')

    const routes = new Map<string, any>()
    apply({ effect: (fn: any) => fn(), webServer: { register: (r: any) => { routes.set(r.path, r); return () => {} } } } as any, { dataDir: root })
    const res = await routes.get(EVIDENCE_PATH).resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${value.evidence[0].evidenceId}&asOf=2026-12-17&scope=session`),
      { principal: { kind: 'owner' } },
    )
    const body: any = await res.json()
    assert.equal(body.verified, false, 'session-scoped analyze verified:false 芯片绝不能被打开成 verified:true')
    assert.equal(body.highlight, undefined, 'verified:false 芯片不得做前缀高亮')

    // BUG-265: home snapshot request (without scope=session) must NOT be poisoned
    // by the session-scoped clipped/unverified analyze record.
    const homeRes = await routes.get(EVIDENCE_PATH).resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${ev.evidenceId}&asOf=2026-12-17`),
      { principal: { kind: 'owner' } },
    )
    const homeBody: any = await homeRes.json()
    assert.equal(homeBody.verified, true, '首页快照已核验证据不得被会话级截断摘录污染为 verified:false')
    assert.ok(homeBody.highlight && Number.isInteger(homeBody.highlight.start), '首页快照已核验证据应保留高亮')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-213: nested default dataDir symlink alias remains evidenceRouteCompatible', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-compat-nested-'))
  try {
    const ws = join(root, 'ws')
    const data = join(ws, 'data', '生意管家')
    mkdirSync(join(ws, 'data'), { recursive: true })
    cpSync(DEMO, data, { recursive: true })
    symlinkSync(data, join(ws, 'link'))
    const tools: any[] = []
    registerTools({
      tools: { register: (t: any) => { tools.push(t); return () => {} }, guard: () => () => {} },
      workingDirectory: { get: () => ws, ensure: async () => ws },
    } as any, { dataDir: data })
    const ov = tools.find((t) => t.name === 'deals_overview')
    const val = await ov.execute({ dataDir: 'link', asOf: '2026-12-17' }, { agent: {}, signal: new AbortController().signal })
    const meta = ov.output.presentationMeta({ dataDir: 'link', asOf: '2026-12-17' }, val)
    assert.equal(meta.evidenceRouteCompatible, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-214: evidence route returns SESSION_EVIDENCE_EXPIRED for missing session-scoped evidence', async () => {
  const routes = new Map<string, any>()
  apply({ effect: (fn: any) => fn(), webServer: { register: (r: any) => { routes.set(r.path, r); return () => {} } } } as any, { dataDir: DEMO })
  const res = await routes.get(EVIDENCE_PATH).resource(
    new Request(`http://localhost${EVIDENCE_PATH}?id=ev_00000000000000000000&asOf=2026-12-17&scope=session`),
    { principal: { kind: 'owner' } },
  )
  assert.equal(res.status, 404)
  const body: any = await res.json()
  assert.equal(body.code, 'SESSION_EVIDENCE_EXPIRED')
  assert.match(body.message, /重启失效/)
})

test('BUG-243: buildOverviewMeta includes weekOverWeek and reconciliation evidence chips', () => {
  const meta = buildOverviewMeta({ asOf: '2026-12-17' }, {
    asOf: '2026-12-17', quarter: '2026Q4', figures: {}, gapCoverage: { deals: [] },
    weekOverWeek: { changes: [{ evidence: [{ kind: 'snapshot', file: '快照/2026-12-10.json', locator: 'OPP-1', excerpt: 'x', verified: true }] }] },
    collections: { evidence: [], reconciliation: { items: [{ evidence: [{ kind: 'table', file: '财务/应收对账.csv', locator: '第 2 行', excerpt: 'y', verified: true }] }] } },
  }, DEMO, DEMO)
  const files = meta.evidenceChips.map((c: any) => c.file)
  assert.ok(files.includes('快照/2026-12-10.json'))
  assert.ok(files.includes('财务/应收对账.csv'))
})
