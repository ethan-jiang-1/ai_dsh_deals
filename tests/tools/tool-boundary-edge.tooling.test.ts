import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'
import {
  evaluateGuardDecision,
  generateGuardPolicyJson,
  isWriteVerbToolName,
  normalizeGuardPolicy,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const REPO = fileURLToPath(new URL('../../', import.meta.url))
const DEMO = join(REPO, 'deals-workspace', '生意管家')

test('BUG-139: symlinked configured dataDir keeps session evidence resolvable through the host evidence route', async () => {
  const realParent = mkdtempSync(join(tmpdir(), 'deals-bug139-real-'))
  const linkParent = mkdtempSync(join(tmpdir(), 'deals-bug139-link-'))
  try {
    const realData = join(realParent, '生意管家')
    cpSync(DEMO, realData, { recursive: true })
    const linkRoot = join(linkParent, 'data-link')
    symlinkSync(realParent, linkRoot)
    const configDataDir = join(linkRoot, '生意管家')

    const tools: any[] = []
    registerTools({
      tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
      workingDirectory: { get: () => realParent, ensure: async () => realParent },
    } as any, { dataDir: configDataDir })
    const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
    const args = {
      asOf: '2026-12-21', dealId: 'BUG139-SYMLINK', title: 'symlink evidence', customer: '测试',
      archetypeId: 'general-fallback',
      generalFallback: {
        grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
        knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
        knownFundingDays: 30, annualCapitalRateBps: 600,
        floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
      },
      evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' }],
      unknowns: [],
    }
    const value = await analyze.execute(args, { agent: {}, callId: 'call_bug139', signal: new AbortController().signal })
    const meta = analyze.output.presentationMeta(args, value)
    assert.equal(meta.evidenceRouteCompatible, true)
    const evidenceId = meta.evidenceRefs[0].evidenceId

    const routes = new Map<string, any>()
    apply({ effect(fn: any) { fn() }, webServer: { register(route: any) { routes.set(route.path, route); return () => {} } } } as any, { dataDir: configDataDir })
    const response = await routes.get(EVIDENCE_PATH).resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${evidenceId}&asOf=2026-12-21`),
      { principal: { kind: 'owner' } },
    )
    assert.equal(response.status, 200)
  } finally {
    rmSync(realParent, { recursive: true, force: true })
    rmSync(linkParent, { recursive: true, force: true })
  }
})

test('BUG-157: a symlink alias of the default dataDir stays evidenceRouteCompatible', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug157-'))
  try {
    const data = join(root, '生意管家')
    cpSync(DEMO, data, { recursive: true })
    symlinkSync('生意管家', join(root, 'alias'))

    const tools: any[] = []
    registerTools({
      tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
      workingDirectory: { get: () => root, ensure: async () => root },
    } as any, { dataDir: data })
    const overview = tools.find((tool) => tool.name === 'deals_overview')
    const args = { dataDir: 'alias', asOf: '2026-12-17' }
    const value = await overview.execute(args, { agent: {}, signal: new AbortController().signal })
    const meta = overview.output.presentationMeta(args, value)
    assert.equal(meta.dataDir, realpathSync(data))
    assert.equal(meta.evidenceRouteCompatible, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-158: the OPERATIONS tool table lists deals_analyze_deal alongside the other tools', () => {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => REPO, ensure: async () => REPO },
  } as any, {})
  assert.ok(tools.some((tool) => tool.name === 'deals_analyze_deal'))
  const operations = readFileSync(join(REPO, 'docs/operations/OPERATIONS.md'), 'utf8')
  assert.match(operations, /\|\s*`deals_analyze_deal`\s*\|/)
})

test('BUG-159: lifecycle write verbs (mark/complete/enable/disable/accept/renew/confirm/claim) are blocked even when allowlisted', () => {
  const vectors = [
    'mcp__crm__mark_deal_won',
    'mcp__crm__complete_task',
    'mcp__crm__enable_user',
    'mcp__crm__disable_user',
    'mcp__crm__accept_offer',
    'mcp__crm__renew_contract',
    'mcp__crm__confirm_order',
    'mcp__crm__claim_lead',
  ] as const
  for (const name of vectors) {
    const tool = name.slice('mcp__crm__'.length)
    assert.equal(isWriteVerbToolName(tool), true, `expected write verb classification for ${name}`)
    const policy = { allowedMcpTools: [name] }
    const generated = generateGuardPolicyJson(policy as any)
    const decision = evaluateGuardDecision(name, {}, normalizeGuardPolicy(policy))
    assert.equal(generated.ok && decision === null, false, `${name} must not pass both generator and guard`)
  }
})

test('BUG-160: deals_analyze_deal verifies and returns every supplied evidence item past the twelfth', async () => {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => REPO, ensure: async () => REPO },
  } as any, { dataDir: DEMO })
  const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
  const evidence = Array.from({ length: 13 }, (_, i) => ({
    file: '原始资料/2026-12-12-江北机场-标前沟通.md',
    locator: `第 ${i + 1} 段`,
    excerpt: '江北机场',
  }))
  const value = await analyze.execute({
    asOf: '2026-12-21', dealId: 'BUG160-EV-13', title: '13 条证据', customer: '测试',
    archetypeId: 'general-fallback',
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
    evidence,
    unknowns: [],
  }, { agent: {}, callId: 'call_bug160', signal: new AbortController().signal })
  assert.equal(value.evidence.length, 13)
  assert.ok(value.evidence.every((item: any) => item.verified === true))
})

test('BUG-175: deals_analyze_deal returns contract evidenceChecks plus source bytes and sha256', async () => {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => REPO, ensure: async () => REPO },
  } as any, { dataDir: DEMO })
  const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
  const value = await analyze.execute({
    asOf: '2026-12-21', dealId: 'BUG175-CHECKS', title: 'evidenceChecks', customer: '测试',
    archetypeId: 'general-fallback',
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
    evidence: [
      { file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' },
      { file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 2 段', excerpt: '这条摘录不存在' },
    ],
    unknowns: [],
  }, { agent: {}, callId: 'call_bug175', signal: new AbortController().signal })
  assert.ok(Array.isArray(value.evidenceChecks))
  const row = value.evidenceChecks.find((item: any) => item.file === '原始资料/2026-12-12-江北机场-标前沟通.md')
  assert.equal(row?.checks, 2)
  assert.equal(row?.verified, 1)
  assert.equal(row?.failed, 1)
  assert.ok(Array.isArray(value.sources?.read))
  assert.ok(JSON.stringify(value.sources).includes('sha256'))
})

test('BUG-176: session evidence stays resolvable after more than 512 later analyze calls', async () => {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => REPO, ensure: async () => REPO },
  } as any, { dataDir: DEMO })
  const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
  const baseArgs = {
    asOf: '2026-12-21', dealId: 'BUG176-RING', title: 'ring', customer: '测试',
    archetypeId: 'general-fallback',
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
    unknowns: [],
  }
  let firstId = ''
  for (let i = 0; i < 513; i += 1) {
    const value = await analyze.execute({
      ...baseArgs,
      evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: `bug176-loc-${i}`, excerpt: '江北机场' }],
    }, { agent: {}, callId: `call_bug176_${i}`, signal: new AbortController().signal })
    if (i === 0) firstId = value.evidence[0].evidenceId
  }
  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(route: any) { routes.set(route.path, route); return () => {} } } } as any, { dataDir: DEMO })
  const response = await routes.get(EVIDENCE_PATH).resource(
    new Request(`http://localhost${EVIDENCE_PATH}?id=${firstId}&asOf=2026-12-21`),
    { principal: { kind: 'owner' } },
  )
  assert.equal(response.status, 200)
})
