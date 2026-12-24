import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply as applyHost, resolveDataDir } from '../../packages/dsh-deals-butler/src/host/index.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function mockContext(config = {}) {
  const tools: any[] = []
  const ctx = {
    tools: {
      register(tool: any) {
        tools.push(tool)
        return () => {}
      },
      guard() {
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return WORKSPACE
      },
    },
  }
  registerTools(ctx, config)
  return tools
}

function execute(tool: any, args = {}) {
  return tool.execute(args, { agent: {}, signal: new AbortController().signal })
}

test('registers the eight preset-scoped tools with renderable outputs', async () => {
  const tools = mockContext()
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    'deals_analyze_deal',
    'deals_archetypes',
    'deals_audit_workflow',
    'deals_health',
    'deals_overview',
    'deals_quote',
    'deals_scan',
    'deals_snapshot',
  ])
  assert.ok(tools.every((tool) => typeof tool.output.render === 'function'))
  assert.ok(tools.every((tool) => tool.parameters.type === 'object'))
  assert.equal(tools.find((tool) => tool.name === 'deals_snapshot').isConcurrencySafe, undefined)

  const scan = tools.find((tool) => tool.name === 'deals_scan')
  const scanValue = await execute(scan)
  assert.equal(scanValue.ready.money, true)
  assert.match(scan.output.render({}, scanValue)[0].text, /数据可用性/)

  const overview = tools.find((tool) => tool.name === 'deals_overview')
  const overviewValue = await execute(overview, { asOf: '2026-12-17' })
  assert.equal(overviewValue.figures.gapCents, 850000000)

  const health = tools.find((tool) => tool.name === 'deals_health')
  const healthValue = await execute(health, { asOf: '2026-12-17', opportunityId: 'OPP-1102' })
  assert.equal(healthValue.opportunities.length, 1)
  assert.equal(healthValue.requestedOpportunityFound, true)

  const quote = tools.find((tool) => tool.name === 'deals_quote')
  const quoteValue = await execute(quote, { asOf: '2026-12-17' })
  assert.equal(quoteValue.quotes[0].verdict, '不能接')
  const quoteText = quote.output.render({}, quoteValue)[0].text
  assert.match(quoteText, /必须谈的条款：/)
  assert.ok(quoteText.endsWith(quoteValue.quotes[0].mustNegotiateText))
})

test('tool input validation rejects unknown keys and escaping data directories', async () => {
  const tools = mockContext()
  const scan = tools.find((tool) => tool.name === 'deals_scan')
  await assert.rejects(() => execute(scan, { nope: 1 }), /未知参数/)
  await assert.rejects(() => execute(scan, { dataDir: '../outside' }), /工作区之内/)
  await assert.rejects(() => execute(scan, { dataDir: 1 }), /必须是字符串/)
})

function minimalDataDir(root: any) {
  const dataDir = join(root, 'company')
  mkdirSync(join(dataDir, '销售'), { recursive: true })
  writeFileSync(join(dataDir, '销售/目标.csv'), '季度,目标金额\n2026Q4,123456789\n')
  return dataDir
}

test('DEALS_DATA_DIR is the shared admin default between the Host route and session tools', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-tool-env-'))
  const dataDir = minimalDataDir(root)
  const previous = process.env.DEALS_DATA_DIR
  process.env.DEALS_DATA_DIR = dataDir
  try {
    const tools = mockContext()
    const scan = tools.find((tool) => tool.name === 'deals_scan')
    const value = await execute(scan)
    assert.equal(value.dataDir, dataDir)
    assert.equal(value.tables.find((table: any) => table.name === 'targets').status, 'read')
    assert.equal(resolveDataDir({}), dataDir)

    const routes = new Map()
    applyHost({
      effect(fn: any) { fn() },
      webServer: { register(value: any) { routes.set(value.path, value); return () => {} } },
    }, {})
    const response = await routes.get('/deals-butler/snapshot').resource(new Request('http://localhost/deals-butler/snapshot'), { principal: { kind: 'owner' } })
    const payload = await response.json()
    assert.equal(payload.ok, true)
    assert.equal(payload.dataDir, value.dataDir)
  } finally {
    if (previous === undefined) delete process.env.DEALS_DATA_DIR
    else process.env.DEALS_DATA_DIR = previous
    rmSync(root, { recursive: true, force: true })
  }
})

test('preset config beats DEALS_DATA_DIR and an explicit in-workspace dataDir beats both', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-tool-precedence-'))
  const envDir = minimalDataDir(join(root, 'env-root'))
  const configRoot = join(root, 'config-root')
  mkdirSync(configRoot, { recursive: true })
  const configDir = minimalDataDir(configRoot)
  const previous = process.env.DEALS_DATA_DIR
  process.env.DEALS_DATA_DIR = envDir
  try {
    const configured = mockContext({ dataDir: configDir })
    const values = await execute(configured.find((tool) => tool.name === 'deals_scan'))
    assert.equal(values.dataDir, realpathSync(configDir))

    const explicit = await execute(configured.find((tool) => tool.name === 'deals_scan'), { dataDir: '生意管家' })
    assert.notEqual(explicit.dataDir, realpathSync(configDir))
    assert.equal(explicit.tables.find((table: any) => table.name === 'targets').status, 'read')
  } finally {
    if (previous === undefined) delete process.env.DEALS_DATA_DIR
    else process.env.DEALS_DATA_DIR = previous
    rmSync(root, { recursive: true, force: true })
  }
})
