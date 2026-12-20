import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
function toolsForTest() {
  const tools: any[] = []
  const ctx = {
    tools: {
      register(tool: any) { tools.push(tool); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: { async ensure() { return WORKSPACE }, get() { return WORKSPACE } },
  }
  registerTools(ctx, {})
  return tools
}
function execute(tool: any, args: any = {}) {
  return tool.execute(args, { agent: {}, signal: new AbortController().signal })
}

test('BUG-076 explicit blank optional selectors are rejected instead of widening the result', async () => {
  const tools = toolsForTest()
  const overview = tools.find((tool) => tool.name === 'deals_overview')
  const health = tools.find((tool) => tool.name === 'deals_health')
  const quote = tools.find((tool) => tool.name === 'deals_quote')
  await assert.rejects(() => execute(health, { asOf: '2026-12-17', opportunityId: '   ' }), /不能为空/)
  await assert.rejects(() => execute(quote, { asOf: '2026-12-17', quoteId: '' }), /不能为空/)
  await assert.rejects(() => execute(overview, { asOf: '' }), /不能为空/)
  await assert.rejects(() => execute(overview, { asOf: '2026-12-17', quarter: ' ' }), /不能为空/)
  const valid = await execute(health, { asOf: '2026-12-17', opportunityId: 'OPP-1102' })
  assert.equal(valid.opportunities.length, 1)
})
