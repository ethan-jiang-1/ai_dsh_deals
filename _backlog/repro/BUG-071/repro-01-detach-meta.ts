/**
 * Candidate 01 (P1) — DSH detaches the tool value before calling presentationMeta,
 * so tooling.ts's WeakMap<result -> dataRoot> lookup never hits. meta.dataDir
 * reports the configured default, and evidenceRouteCompatible can turn true for
 * an explicit non-default dataDir; chips then 404 or open evidence from the
 * Host-default dataset instead of the dataset the tool just read.
 *
 * Exit 1 == bug reproduced. Exit 0 == fixed.
 *
 * DSH 0.3.0-rc.4 evidence:
 *   node_modules/@deepseek-ai/dsh-tools/src/pipeline.ts:672  const detached = snapshotToolValue(tool.name, candidate)
 *   ...:675  const value = deepFreeze(detached)
 *   ...:687  tool.output.presentationMeta(exec.arguments, value)
 *   node_modules/@deepseek-ai/dsh-util-values/src/index.ts:173 snapshotJsonValue detaches the graph
 * Root cause (repo):
 *   packages/dsh-deals-butler/src/tools/tooling.ts:227-232 (rootByResult WeakMap),
 *   ...:265-270 / 294-299 / 325-330 (root read from the WeakMap),
 *   packages/dsh-deals-butler/src/tools/presentation-meta.ts:60-71.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { registerTools } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/host/index.ts'
import { snapshotJsonValue } from '/Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-util-values/lib/index.js'
import { DEMO, REPO } from './lib.ts'

const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-detach-'))
const workspace = join(root, 'workspace')
const tmpData = join(workspace, '生意管家')
let failures = 0
try {
  mkdirSync(workspace, { recursive: true })
  cpSync(DEMO, tmpData, { recursive: true })
  // Make the secondary dataset observably different: target 40,000,000 -> 1,234,567.
  const targetFile = join(tmpData, '销售/目标.csv')
  writeFileSync(targetFile, readFileSync(targetFile, 'utf8').replace('40000000', '1234567'))

  const tools = new Map<string, any>()
  registerTools({
    tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
    workingDirectory: { async ensure() { return workspace }, get() { return workspace } },
  }, { dataDir: DEMO }) // Host default data dir
  const overview = tools.get('deals_overview')
  const args = { dataDir: '生意管家', asOf: '2026-12-17', quarter: '2026Q4' }
  const value = await overview.execute(args, { agent: { session: {} }, signal: new AbortController().signal })
  console.log('tool read targetCents =', value.figures.targetCents, '(secondary dataset; expected 123456700)')

  // Direct call: same object identity, as the unit tests call it.
  const direct = overview.output.presentationMeta(args, value)
  // Real DSH: value is detached+frozen right before presentationMeta is called.
  const dshValue = snapshotJsonValue(value)
  const viaDsh = overview.output.presentationMeta(args, dshValue)

  console.log('DIRECT   meta.dataDir =', direct.dataDir, '| evidenceRouteCompatible =', direct.evidenceRouteCompatible)
  console.log('DSH-LIKE meta.dataDir =', viaDsh.dataDir, '| evidenceRouteCompatible =', viaDsh.evidenceRouteCompatible)
  console.log('expected meta.dataDir =', tmpData, '| expected evidenceRouteCompatible = false')

  if (viaDsh.dataDir !== tmpData) {
    failures++
    console.log('  FAIL: meta.dataDir does not name the directory the tool read (it names the Host default)')
  }
  if (viaDsh.evidenceRouteCompatible !== false) {
    failures++
    console.log('  FAIL: evidenceRouteCompatible=true for an explicit dataDir that is NOT the Host default')
  }
  if (direct.dataDir !== tmpData || direct.evidenceRouteCompatible !== false) {
    console.log('  NOTE: same-object call is also wrong; root cause is not the detach path?')
    failures++
  }

  // Consequence: Host evidence route resolves those chips against the Host default dataset.
  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(v: any) { routes.set(v.path, v); return () => {} } } }, { dataDir: DEMO })
  const owner = { principal: { kind: 'owner' } }
  const evidenceRoute = routes.get('/deals-butler/evidence')
  let ok = 0, notFound = 0
  for (const chip of viaDsh.evidenceChips) {
    const r = await evidenceRoute.resource(new Request(`http://localhost/deals-butler/evidence?id=${chip.evidenceId}&asOf=${viaDsh.asOf}&quarter=${viaDsh.quarter}`), owner)
    if (r.status === 200) ok++
    else if (r.status === 404) notFound++
  }
  console.log(`chips routed with the wrong dataset root: ${ok} opened, ${notFound} EVIDENCE_NOT_FOUND, of ${viaDsh.evidenceChips.length}`)
  console.log('Host default targetCents = 4000000000, tool-visible targetCents = 123456700')
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: presentationMeta loses the resolved data root after DSH snapshotToolValue().')
  process.exitCode = 1
} else {
  console.log('\nOK: detached value still yields the actual dataDir and compatible=false.')
}
