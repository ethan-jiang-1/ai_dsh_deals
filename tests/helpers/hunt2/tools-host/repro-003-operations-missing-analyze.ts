/**
 * Repro: docs/operations/OPERATIONS.md 的「工具」表缺 deals_analyze_deal。
 *
 * tools/AGENTS.md 要求新工具同步 docs/operations/OPERATIONS.md 工具表；V6.1 的
 * deals_analyze_deal 是注册的 6 个工具之一（tests/tools/tooling.test.ts 的精确清单），
 * 但 OPERATIONS 只列了 5 个（scan/overview/health/quote/snapshot），唯一入口文档说不到它。
 *
 * Run: node runtime/hunt2/tools-host/repro-003-operations-missing-analyze.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2）。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))

const tools: any[] = []
registerTools({
  tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
  workingDirectory: { get: () => REPO, ensure: async () => REPO },
} as any, {})
assert.ok(tools.some((tool) => tool.name === 'deals_analyze_deal'), 'precondition: 工具已注册')

const operations = readFileSync(`${REPO}/docs/operations/OPERATIONS.md`, 'utf8')
assert.match(
  operations,
  /\|\s*`deals_analyze_deal`\s*\|/,
  'docs/operations/OPERATIONS.md 的「工具」表没有 deals_analyze_deal 行（注册面 6 个工具，文档只列 5 个）',
)
console.log('ok: OPERATIONS tool table lists deals_analyze_deal')
