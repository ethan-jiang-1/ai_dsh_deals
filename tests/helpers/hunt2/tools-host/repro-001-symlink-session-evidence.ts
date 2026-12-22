/**
 * Repro: config.dataDir 经符号链接（macOS /tmp → /private/tmp 的常见形态）时，
 * deals_analyze_deal 的会话级证据芯片标 evidenceRouteCompatible=true，但
 * GET /deals-butler/evidence 返回 404 EVIDENCE_NOT_FOUND。
 *
 * BUG-095 修复登记了 session evidence（key = 工具 dataRoot 的 realpath），
 * 但 Host 路由用 resolveDataDir(config) 的未 realpath 路径查 registry —— 两边 key 不同。
 *
 * Run: node runtime/hunt2/tools-host/repro-001-symlink-session-evidence.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2）。
 */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH } from '../../../../packages/dsh-deals-butler/src/host/index.ts'

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))
const DEMO = join(REPO, 'deals-workspace', '生意管家')

const realParent = mkdtempSync(join(tmpdir(), 'hunt2-symlink-real-'))
const realData = join(realParent, '生意管家')
cpSync(DEMO, realData, { recursive: true })
const linkParent = mkdtempSync(join(tmpdir(), 'hunt2-symlink-link-'))
const linkRoot = join(linkParent, 'data-link')
symlinkSync(realParent, linkRoot)
const configDataDir = join(linkRoot, '生意管家')

try {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => realParent, ensure: async () => realParent },
  } as any, { dataDir: configDataDir })
  const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
  const args = {
    asOf: '2026-12-21', dealId: 'HUNT2-SYMLINK', title: 'symlink evidence repro', customer: '测试',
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
  const value = await analyze.execute(args, { agent: {}, callId: 'call_hunt2_symlink', signal: new AbortController().signal })
  const meta = analyze.output.presentationMeta(args, value)
  assert.equal(meta.evidenceRouteCompatible, true, 'precondition: 工具认为芯片可打开')
  const evidenceId = meta.evidenceRefs[0].evidenceId

  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(route: any) { routes.set(route.path, route); return () => {} } } } as any, { dataDir: configDataDir })
  const response = await routes.get(EVIDENCE_PATH).resource(
    new Request(`http://localhost${EVIDENCE_PATH}?id=${evidenceId}&asOf=2026-12-21`),
    { principal: { kind: 'owner' } },
  )
  const body = await response.json()
  assert.equal(
    response.status,
    200,
    `evidenceRouteCompatible=true 但证据路由 ${response.status} ${body.code}: ${body.message}（tool dataRoot 为 realpath，Host 用未 realpath 的 config 路径查 session registry）`,
  )
} finally {
  rmSync(realParent, { recursive: true, force: true })
  rmSync(linkParent, { recursive: true, force: true })
}
console.log('ok: symlinked config dataDir evidence route returned 200')
