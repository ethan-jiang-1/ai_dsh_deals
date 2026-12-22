/**
 * Repro: 用指向默认数据目录的「符号链接别名」作为显式 dataDir（工作区内相对路径合法）时，
 * presentationMeta.evidenceRouteCompatible 被误判为 false，尽管同一 evidenceId 的
 * /deals-butler/evidence 返回 200（BUG-073 的符号链接别名残留变体）。
 *
 * isEvidenceRouteCompatible 先按字符串形状比对 dataDir 与 defaultDataDir 的 basename/
 * 后缀，别名 'alias' 不匹配就直接 false，未走到后面的 realpath 比较。
 *
 * Run: node runtime/hunt2/tools-host/repro-002-symlink-alias-compat.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2）。
 */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH } from '../../../../packages/dsh-deals-butler/src/host/index.ts'

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))
const DEMO = join(REPO, 'deals-workspace', '生意管家')

const root = mkdtempSync(join(tmpdir(), 'hunt2-alias-'))
const data = join(root, '生意管家')
cpSync(DEMO, data, { recursive: true })
symlinkSync('生意管家', join(root, 'alias'))

try {
  const tools: any[] = []
  registerTools({
    tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
    workingDirectory: { get: () => root, ensure: async () => root },
  } as any, { dataDir: data })
  const overview = tools.find((tool) => tool.name === 'deals_overview')
  const args = { dataDir: 'alias', asOf: '2026-12-17' }
  const value = await overview.execute(args, { agent: {}, signal: new AbortController().signal })
  const meta = overview.output.presentationMeta(args, value)

  // 同一快照证据确实能经 Host 路由打开（反证：不是路径越界或证据失效）。
  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(route: any) { routes.set(route.path, route); return () => {} } } } as any, { dataDir: data })
  const chip = meta.evidenceChips[0]
  assert.ok(chip?.evidenceId, 'precondition: overview meta 有证据芯片')
  const response = await routes.get(EVIDENCE_PATH).resource(
    new Request(`http://localhost${EVIDENCE_PATH}?id=${chip.evidenceId}&asOf=2026-12-17`),
    { principal: { kind: 'owner' } },
  )
  assert.equal(response.status, 200, 'precondition: 该 evidenceId 经 Host 路由可打开')
  assert.equal(meta.dataDir, (await import('node:fs')).realpathSync(data), 'precondition: 工具读到的就是默认目录')

  assert.equal(
    meta.evidenceRouteCompatible,
    true,
    `符号链接别名 dataDir 解析到同一默认目录、证据路由 200，但 evidenceRouteCompatible=${meta.evidenceRouteCompatible}`,
  )
} finally {
  rmSync(root, { recursive: true, force: true })
}
console.log('ok: symlink alias dataDir kept evidenceRouteCompatible=true')
