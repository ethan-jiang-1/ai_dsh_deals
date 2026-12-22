/**
 * Round-2 candidate: for a mapped heterogeneous .xlsx table, tableEvidence()
 * resolves requested canonical header names against table.headers, which are
 * the SOURCE column names. So only the one unmapped canonical column gets a
 * letter and the 5 mapped source columns are silently dropped from `columns`.
 * DATA-CONTRACT: xlsx evidence adds `columns` = "所用列字母".
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-mapped-xlsx-evidence-columns.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildXlsx, inlineRow, worksheetXml } from '../../../../tests/helpers/xlsx.ts'
import { loadTable } from '../../../../packages/dsh-deals-butler/src/engine/data.ts'
import { runHealth } from '../../../../packages/dsh-deals-butler/src/engine/health.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-map-xlsx-evidence-'))
try {
  mkdirSync(join(root, '销售'), { recursive: true })
  writeFileSync(join(root, '数据源映射.json'), JSON.stringify({
    schemaVersion: 1, unit: 'wan',
    fields: {
      id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' }, customer: { sourceColumn: 'account_name' },
      amount: { sourceColumn: 'amount_wan' }, stage: { sourceColumn: 'deal_stage' },
      budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
    },
    stageMap: { Negotiation: '商务谈判' },
  }))
  const xml = worksheetXml(
    inlineRow(1, ['deal_code', 'deal_title', 'account_name', 'amount_wan', 'deal_stage', '预计签约日'])
    + inlineRow(2, ['OPP-X', '智慧港口', '岚山港务', '960.5', 'Negotiation', '2026-12-28']))
  writeFileSync(join(root, '销售', '商机表.xlsx'), buildXlsx({ sheets: [{ name: '商机表', xml }] }))

  const table = await loadTable(root, 'opportunities')
  assert.equal(table.status, 'read', table.reason)
  const health = await runHealth(root, { asOf: '2026-12-18' })
  const evidence: any = health.opportunities[0].evidence[0]
  assert.equal(evidence.format, 'xlsx')
  assert.deepEqual(evidence.columns, ['A', 'B', 'C', 'D', 'E', 'F'],
    `evidence.columns must cover the 5 mapped source columns it cites; got ${JSON.stringify(evidence.columns)}`)
  assert.match(evidence.excerpt, /商机ID=OPP-X/)
} finally {
  rmSync(root, { recursive: true, force: true })
}
