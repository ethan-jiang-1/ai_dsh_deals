// P1/P2 candidate: deals_scan applied 数据源映射.json l1Caps relative to TODAY
// (the tool accepted no asOf and called runScan(root) without options), while deals_health
// accepts an explicit asOf and applies the same caps relative to that asOf. With a doc
// just outside the today-window but inside the health asOf window, the two tools disagreed.
// The scan call now passes the same asOf (the missing parameter this bug is about);
// before the fix the tool rejects it as 未知参数.
// Run: node tests/helpers/hunt2/engine-analysis/repro-scan-l1caps-asof.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { runHealth } from '../../../../packages/dsh-deals-butler/src/engine/health.ts'
import { DAY_MS, parseIsoDate, todayIso } from '../../../../packages/dsh-deals-butler/src/engine/dates.ts'

function iso(ms: number) { return new Date(ms).toISOString().slice(0, 10) }
function registerToolsFor(workspace: string) {
  const tools = new Map<string, any>()
  registerTools({
    tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
    workingDirectory: { async ensure() { return workspace }, get() { return workspace } },
  }, {})
  return tools
}

const root = mkdtempSync(join(tmpdir(), 'hunt2-scan-asof-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
  const todayMs = parseIsoDate(todayIso())!
  const healthAsOf = iso(todayMs - 4 * DAY_MS)
  const docDate = iso(todayMs - 32 * DAY_MS) // >30 days before today, <=30 days before healthAsOf

  writeFileSync(join(data, '销售/商机表.csv'),
    'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日\n'
    + 'OPP-701,港口调度升级,华东客户,500,商务谈判,2026-12-29\n')
  writeFileSync(join(data, '原始资料/L1', `${docDate}-华东客户-会议.md`), '# 华东客户沟通\n\n客户提到友商已给出比价方案。\n')
  writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
    schemaVersion: 1, unit: 'wan',
    fields: {
      id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' },
      customer: { sourceColumn: 'account_name' }, amount: { sourceColumn: 'amount_wan' },
      stage: { sourceColumn: 'deal_stage' }, budgetSeen: { sourceColumn: null },
      decisionMakerSeen: { sourceColumn: null },
    },
    l1Caps: { maxDays: 30 },
  }))

  const health: any = await runHealth(data, { asOf: healthAsOf })
  assert.ok(health.sources.read.some((s: any) => s.origin === 'l1' && s.file.includes(docDate)),
    `health(${healthAsOf}) should read the ${docDate} L1 doc inside its 30-day window`)

  const tools = registerToolsFor(root)
  const scanTool = tools.get('deals_scan')!
  const scan: any = await scanTool.execute({ asOf: healthAsOf }, { agent: {}, callId: 'hunt2-scan', signal: new AbortController().signal })
  assert.equal(scan.l1.read, 1,
    `deals_scan(l1Caps maxDays=30, asOf=${healthAsOf}) read ${scan.l1.read} L1 docs while deals_health(asOf=${healthAsOf}) read 1; ` +
    `scan defaults its caps baseline to today ${todayIso()}, not the requested asOf`)
  assert.ok(scan.filesRead.some((f: any) => String(f.file).includes(docDate)),
    `deals_scan dropped the ${docDate} doc (${JSON.stringify(scan.filesSkipped)}) that deals_health read with asOf=${healthAsOf}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
