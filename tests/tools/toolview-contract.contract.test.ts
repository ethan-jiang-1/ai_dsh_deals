import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function collectTools() {
  const registered = new Map<string, any>()
  const ctx = {
    workingDirectory: {
      get: () => WORKSPACE,
      ensure: async () => WORKSPACE,
    },
    tools: {
      guard() {},
      register(tool: any) {
        registered.set(tool.name, tool)
        return () => registered.delete(tool.name)
      },
    },
  }
  registerTools(ctx, { dataDir: DEMO })
  return registered
}

test('V2-03 deals_overview, deals_health, deals_quote emit bounded schemaVersion 1 presentationMeta with shared evidenceId', async () => {
  const tools = collectTools()
  const snapshot = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const snapshotEvidenceIds = new Set<string>()
  const collectIds = (val: any) => {
    if (Array.isArray(val)) return val.forEach(collectIds)
    if (!val || typeof val !== 'object') return
    if (typeof val.evidenceId === 'string') snapshotEvidenceIds.add(val.evidenceId)
    Object.values(val).forEach(collectIds)
  }
  collectIds(snapshot)

  for (const name of ['deals_overview', 'deals_health', 'deals_quote']) {
    const tool = tools.get(name)
    assert.ok(tool, `missing tool ${name}`)
    assert.equal(typeof tool.output?.presentationMeta, 'function', `${name} must declare output.presentationMeta`)
    const args = name === 'deals_overview' ? { asOf: '2026-12-18', quarter: '2026Q4' } : { asOf: '2026-12-18' }
    const value = await tool.execute(args, { agent: { session: {} } })
    const meta = tool.output.presentationMeta(args, value)
    assert.equal(meta.schemaVersion, 1)
    assert.equal(typeof meta.asOf, 'string')
    assert.equal(typeof meta.dataDir, 'string')
    assert.equal(typeof meta.evidenceRouteCompatible, 'boolean')
    assert.ok(Array.isArray(meta.rows) && meta.rows.length <= 8, `${name} rows must be <= 8`)
    assert.ok(Array.isArray(meta.evidenceChips) && meta.evidenceChips.length <= 12, `${name} evidenceChips must be <= 12`)
    for (const chip of meta.evidenceChips) {
      assert.match(chip.evidenceId, /^ev_[0-9a-f]{20}$/)
      assert.ok(chip.excerpt.length <= 160, `${name} excerpt must be <= 160 chars`)
      if (meta.evidenceRouteCompatible) {
        assert.ok(snapshotEvidenceIds.has(chip.evidenceId), `${name} chip ${chip.evidenceId} must exist in home snapshot`)
      }
    }
    // output.render remains unchanged text block
    const rendered = tool.output.render(args, value)
    assert.ok(Array.isArray(rendered) && rendered[0]?.type === 'text')
  }
})

test('V2-03 presentationMeta marks explicit non-default dataDir as evidenceRouteCompatible=false when mismatched', async () => {
  const tools = collectTools()
  const quoteTool = tools.get('deals_quote')
  assert.equal(typeof quoteTool.output?.presentationMeta, 'function')
  const args = { dataDir: '生意管家', asOf: '2026-12-18' }
  const value = await quoteTool.execute(args, { agent: { session: {} } })
  const meta = quoteTool.output.presentationMeta(args, value)
  assert.equal(meta.evidenceRouteCompatible, true)

  const mismatchArgs = { dataDir: 'other-dir', asOf: '2026-12-18' }
  const mismatchMeta = quoteTool.output.presentationMeta(mismatchArgs, value)
  assert.equal(mismatchMeta.evidenceRouteCompatible, false)
})
