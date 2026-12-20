/**
 * Candidate 08 (P2, medium confidence) — Host /deals-butler/snapshot collapses
 * every data state with no readable table into DATA_EMPTY. When files DO exist
 * but fail validation (e.g. 商机表.csv is missing required columns), the route
 * returns DATA_EMPTY with a "put a 生意管家 folder here" message and DROPS the
 * actual parse/skip reasons (they exist in deals_scan / sources.skipped). The
 * owner is told there is no data / wrong folder instead of which column is bad,
 * so the single screen cannot route the fix (DATA_EMPTY does not carry
 * `sources` or `unknowns`).
 *
 * Root cause: packages/dsh-deals-butler/src/host/index.ts:103-114
 *   (hasReadableData only checks sources.read; the error response carries only
 *    code/message/dataDir, not payload.sources/unknowns/skipped)
 * Contract anchors: docs/operations/OPERATIONS.md:127 ("目录存在但没有任何可读业务表
 *   时，Host 返回 DATA_EMPTY…") read with docs/design/EVIDENCE.md:82 (数据不全
 *   要回答「需要谁补/缺什么」) and docs/design/ARCHITECTURE.md:208.
 *
 * Exit 1 == reproduced.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { apply } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/host/index.ts'
import { runScan } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/engine/scan.ts'
import { REPO } from './lib.ts'

const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-data-empty-'))
const data = join(root, '生意管家')
let failures = 0
try {
  mkdirSync(join(data, '销售'), { recursive: true })
  // Existing file, broken contract columns: the table is skipped with a reason.
  writeFileSync(join(data, '销售/商机表.csv'), '商机ID,商机名称\nOPP-1,项目一\n')
  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(v: any) { routes.set(v.path, v); return () => {} } } }, { dataDir: data })
  const owner = { principal: { kind: 'owner' } }
  const r = await routes.get('/deals-butler/snapshot').resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)
  const body = await r.json()
  const scan = await runScan(data)
  const reason = scan.tables.find((t: any) => t.name === 'opportunities')?.reason
  console.log('Host response:', r.status, JSON.stringify(body))
  console.log('deals_scan reason:', reason)
  console.log('response keys:', Object.keys(body), '| carries sources?', 'sources' in body, '| carries unknowns?', 'unknowns' in body, '| carries reason?', /缺少必需列/.test(JSON.stringify(body)))
  if (body.code === 'DATA_EMPTY' && !/缺少必需列/.test(JSON.stringify(body))) {
    failures++
    console.log('  FAIL: existing-but-malformed file is presented as "no readable data / check the folder"; the real reason is dropped')
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: Host DATA_EMPTY hides the reasons why existing business tables were skipped.')
  process.exitCode = 1
} else {
  console.log('\nOK: DATA_EMPTY carries the skip reasons.')
}
