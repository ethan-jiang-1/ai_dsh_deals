import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.js'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function mockContext() {
  const tools = []
  const ctx = {
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return WORKSPACE
      },
    },
  }
  registerTools(ctx, {})
  return tools
}

function execute(tool, args = {}) {
  return tool.execute(args, { agent: {}, signal: new AbortController().signal })
}

test('registers the five preset-scoped tools with renderable outputs', async () => {
  const tools = mockContext()
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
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
