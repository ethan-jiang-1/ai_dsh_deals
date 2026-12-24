import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { MAX_CANVAS_META_BYTES } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'

const DEMO_SOURCE = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

/**
 * Mirror DSH 0.3.0-rc.4 `dsh-util-values` `snapshotJsonValue` contract:
 * every own key must be an enumerable string; no symbols, BigInts, functions,
 * undefined values, NaN/Infinity, class instances, or cycles.
 */
function isLosslessJsonValue(value: unknown, seen = new WeakSet<object>()): { ok: boolean; reason?: string } {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return { ok: true }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { ok: true } : { ok: false, reason: `non-finite number: ${value}` }
  }
  if (typeof value === 'bigint' || typeof value === 'undefined' || typeof value === 'function' || typeof value === 'symbol') {
    return { ok: false, reason: `unsupported type: ${typeof value}` }
  }
  if (typeof value !== 'object') return { ok: false, reason: `unsupported value: ${String(value)}` }
  if (seen.has(value as object)) return { ok: false, reason: 'circular reference' }
  seen.add(value as object)

  const keys = Reflect.ownKeys(value as object)
  if (Array.isArray(value)) {
    for (const key of keys) {
      if (key === 'length') continue
      if (typeof key !== 'string') return { ok: false, reason: `symbol key on array: ${String(key)}` }
      if (!Object.prototype.propertyIsEnumerable.call(value, key)) {
        return { ok: false, reason: `non-enumerable array key: ${key}` }
      }
    }
    for (let i = 0; i < value.length; i += 1) {
      const check = isLosslessJsonValue(value[i], seen)
      if (!check.ok) return { ok: false, reason: `[${i}]: ${check.reason}` }
    }
    seen.delete(value as object)
    return { ok: true }
  }

  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    return { ok: false, reason: `non-plain object prototype: ${proto?.constructor?.name ?? 'unknown'}` }
  }
  for (const key of keys) {
    if (typeof key !== 'string') return { ok: false, reason: `symbol own key: ${String(key)}` }
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) {
      return { ok: false, reason: `non-enumerable own key: ${key}` }
    }
    const check = isLosslessJsonValue((value as Record<string, unknown>)[key], seen)
    if (!check.ok) return { ok: false, reason: `.${key}: ${check.reason}` }
  }
  seen.delete(value as object)
  return { ok: true }
}

function makeTempWorkspace() {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-tool-contract-'))
  const dataDir = join(workspace, '生意管家')
  cpSync(DEMO_SOURCE, dataDir, { recursive: true })
  return { workspace, dataDir }
}

function mockRegisterTools(workspace: string) {
  const tools: any[] = []
  registerTools({
    tools: {
      register(tool: any) { tools.push(tool); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
  }, {})
  return tools
}

const VALID_TOOL_ARGS: Record<string, Record<string, unknown>> = {
  deals_scan: {},
  deals_overview: { asOf: '2026-12-17' },
  deals_health: { asOf: '2026-12-17' },
  deals_quote: { asOf: '2026-12-17' },
  deals_archetypes: { action: 'list' },
  deals_audit_workflow: { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' },
  deals_snapshot: { asOf: '2026-12-22' },
  deals_analyze_deal: {
    asOf: '2026-12-21',
    dealId: 'CONTRACT-EPC-01',
    title: '契约不变量测试单',
    customer: '测试客户',
    archetypeId: 'trade-epc',
    tradeEpc: {
      quoteAmountCents: 1_000_000_000,
      vatRateBps: 1300,
      bomCostCents: 800_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 20_000_000,
      logisticsVatRateBps: 600,
      surchargeRateBps: 1200,
      rebateRateBps: 200,
      rebateLocked: true,
      customerAdvanceBps: 2000,
      retentionBps: 1000,
      upstreamPrepayBps: 5000,
      supplierPayDays: 30,
      customerPayDays: 90,
      retentionExtraDays: 30,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 500_000_000,
    },
    unknowns: [],
    evidence: [],
  },
}

test('lossless-JSON oracle self-check rejects hidden keys (BUG-092), BigInt, Symbol keys, and NaN', () => {
  const hidden: Record<string, unknown> = { ok: true }
  Object.defineProperty(hidden, '_evaluated', { value: { x: 1n }, enumerable: false })
  assert.equal(isLosslessJsonValue(hidden).ok, false)
  assert.match(isLosslessJsonValue(hidden).reason ?? '', /non-enumerable/)
  assert.equal(isLosslessJsonValue({ n: 10n }).ok, false)
  assert.equal(isLosslessJsonValue({ [Symbol('s')]: 1 }).ok, false)
  assert.equal(isLosslessJsonValue({ x: Number.NaN }).ok, false)
  assert.equal(isLosslessJsonValue({ ok: true, list: [1, 'two', null, false] }).ok, true)
})

test('universal DSH tool contract invariant holds for EVERY registered tool', async () => {
  const { workspace } = makeTempWorkspace()
  try {
    const tools = mockRegisterTools(workspace)
    assert.ok(tools.length >= 7, 'expected at least 7 deals tools registered')

    for (const tool of tools) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(VALID_TOOL_ARGS, tool.name),
        `tool ${tool.name} is missing from VALID_TOOL_ARGS invariant map`,
      )
      const args = VALID_TOOL_ARGS[tool.name]
      const exec = { agent: {}, callId: `call_${tool.name}`, signal: new AbortController().signal }

      // 1. Unknown parameter must fail loud.
      await assert.rejects(
        () => tool.execute({ __unknownInvariantKey: 1 }, exec),
        /未知参数/,
        `${tool.name}: must reject unknown parameter`,
      )

      // 2. Whitespace-only optional selector must not crash with an unhandled error.
      if (tool.parameters?.properties?.asOf) {
        try {
          await tool.execute({ ...args, asOf: '   ' }, exec)
        } catch (err: any) {
          assert.match(String(err?.message ?? err), /不能为空|asOf|日期/, `${tool.name}: unexpected whitespace asOf error`)
        }
      }

      // 3. Valid call result must be lossless JSON.
      const value = await tool.execute(args, exec)
      const valueCheck = isLosslessJsonValue(value)
      assert.equal(valueCheck.ok, true, `${tool.name}: execute() value not lossless JSON: ${valueCheck.reason}`)

      // 4. Detached clone round-trip.
      const serialized = JSON.stringify(value)
      const detached = JSON.parse(serialized)
      assert.equal(JSON.stringify(detached), serialized, `${tool.name}: JSON round-trip lost data`)

      // 5. render() succeeds on detached clone.
      const blocks = tool.output.render(args, detached)
      assert.ok(Array.isArray(blocks) && blocks.length > 0, `${tool.name}: render() returned no blocks`)
      assert.ok(blocks.every((b: any) => b?.type === 'text' && typeof b?.text === 'string' && b.text.length > 0))

      // 6. presentationMeta() (when present) succeeds on detached clone, is lossless JSON, and stays bounded.
      if (typeof tool.output.presentationMeta === 'function') {
        const meta = tool.output.presentationMeta(args, detached)
        const metaCheck = isLosslessJsonValue(meta)
        assert.equal(metaCheck.ok, true, `${tool.name}: presentationMeta not lossless JSON: ${metaCheck.reason}`)
        const cap = tool.name === 'deals_analyze_deal' ? MAX_CANVAS_META_BYTES : 32_768
        const metaBytes = Buffer.byteLength(JSON.stringify(meta), 'utf8')
        assert.ok(metaBytes <= cap, `${tool.name}: presentationMeta ${metaBytes} bytes exceeds ${cap}`)
      }
    }
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
