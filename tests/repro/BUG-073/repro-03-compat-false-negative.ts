/**
 * Candidate 03 (P2) — evidenceRouteCompatible is a string-shape check, not a
 * resolved-path comparison. Valid spellings of the Host-default data directory
 * ('生意管家/.', 'x/../生意管家'), an explicit path that is a symlink to the
 * default, and a config.dataDir whose default is itself reached by symlink are
 * all marked incompatible even though /deals-butler/evidence would resolve the
 * chip. The UI degrades every chip to plain text for these valid setups.
 *
 * Root cause: packages/dsh-deals-butler/src/tools/presentation-meta.ts:60-71
 *   (normalizedReq string check at :66-68 + `normResolved === normDefault` at :70,
 *    while tools resolve through realpath: tooling.ts:176/167-169 and confineToDirectory)
 * Contract anchor: docs/design/EVIDENCE.md:25 and notes/implemented/architecture/
 *   2026-12-19-session-bridge-and-toolview-evidence.md (non-default dir => false;
 *   a default dir must stay openable).
 *
 * Exit 1 == reproduced.
 */
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { registerTools } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/host/index.ts'
import { DEMO, WORKSPACE, REPO } from './lib.ts'

let failures = 0
function makeTools(config: any) {
  const tools = new Map<string, any>()
  registerTools({
    tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
    workingDirectory: { async ensure() { return WORKSPACE }, get() { return WORKSPACE } },
  }, config)
  return tools
}
function routesFor(config: any) {
  const routes = new Map<string, any>()
  apply({ effect(fn: any) { fn() }, webServer: { register(v: any) { routes.set(v.path, v); return () => {} } } }, config)
  return routes
}
const owner = { principal: { kind: 'owner' } }

// --- A) explicit dataDir spellings that resolve to the Host-default directory.
const tools = makeTools({ dataDir: DEMO })
const q = { asOf: '2026-12-17', quarter: '2026Q4' }
const routes = routesFor({ dataDir: DEMO })
for (const dataDir of ['生意管家', './生意管家', '生意管家/.', 'x/../生意管家']) {
  const args = { ...q, dataDir }
  const value = await tools.get('deals_overview').execute(args, { agent: {} })
  const meta = tools.get('deals_overview').output.presentationMeta(args, value)
  console.log(`explicit dataDir=${JSON.stringify(dataDir)} -> compatible=${meta.evidenceRouteCompatible} dataDir=${meta.dataDir}`)
  // The tool read the Host default, so the evidence route must resolve these chips.
  const chip = meta.evidenceChips[0]
  const r = chip
    ? await routes.get('/deals-butler/evidence').resource(new Request(`http://localhost/deals-butler/evidence?id=${chip.evidenceId}&asOf=2026-12-17&quarter=2026Q4`), owner)
    : null
  console.log('   evidence route would return:', r?.status)
  if (r?.status === 200 && meta.evidenceRouteCompatible === false) {
    failures++
    console.log('   FAIL: route resolves the chip but evidenceRouteCompatible=false (chips become non-clickable)')
  }
}

// --- B) config.dataDir is a symlink to the default: tools return realpath while
// resolveDefaultDataDir keeps the lexical symlink path.
const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-link-'))
try {
  const link = join(root, 'data-link')
  symlinkSync(DEMO, link, 'dir')
  const t2 = makeTools({ dataDir: link })
  const r2 = routesFor({ dataDir: link })
  const args = { asOf: '2026-12-17', quarter: '2026Q4' }
  const value = await t2.get('deals_overview').execute(args, { agent: {} })
  const meta = t2.get('deals_overview').output.presentationMeta(args, value)
  const snapRes = await r2.get('/deals-butler/snapshot').resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)
  const snap = await snapRes.json()
  console.log('\nsymlinked config.dataDir: meta.dataDir=', meta.dataDir, 'compatible=', meta.evidenceRouteCompatible)
  console.log('Host snapshot through same config: ok=', snap.ok, 'dataDir=', snap.dataDir)
  if (snap.ok === true && meta.evidenceRouteCompatible === false) {
    failures++
    console.log('   FAIL: the Host default is a symlink; every chip is marked incompatible although the route works')
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: evidenceRouteCompatible=false for dataDir inputs that resolve to the Host-default data dir.')
  process.exitCode = 1
} else {
  console.log('\nOK: all default-dir spellings are compatible.')
}
