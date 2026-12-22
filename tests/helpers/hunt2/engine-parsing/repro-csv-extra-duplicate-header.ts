/**
 * Round-2 candidate: CSV path rejects an otherwise-readable contract table when
 * an EXTRA (non-contract) header name is duplicated (or two extra columns have
 * empty names), even though DATA-CONTRACT says "额外列会被忽略" and the same
 * workbook as xlsx is read fine (xlsx filters columns before duplicate check).
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-csv-extra-duplicate-header.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../../../packages/dsh-deals-butler/src/engine/data.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../../../../tests/helpers/xlsx.ts'

const header = ['商机ID', '商机名称', '客户', '金额', '阶段', '预计签约日', '已见决策人', '已见预算口']
const row = ['OPP-1', '项目甲', '客户甲', '1000', '方案报价', '2026-12-30', '是', '是']
const root = mkdtempSync(join(tmpdir(), 'hunt2-csv-extra-dup-'))
try {
  mkdirSync(join(root, '销售'), { recursive: true })
  writeFileSync(join(root, '销售', '商机表.csv'),
    [[...header, '额外列', '额外列'].join(','), [...row, 'a', 'b'].join(','), ''].join('\n'))
  const csv = await loadTable(root, 'opportunities')
  // Contract: the extra columns are ignored; required columns are complete.
  assert.equal(csv.status, 'read', `CSV rejected: ${csv.reason}`)

  // Control: the equivalent xlsx (same headers, same rows) is read successfully.
  rmSync(join(root, '销售', '商机表.csv'))
  const xml = worksheetXml([inlineRow(1, [...header, '额外列', '额外列']), inlineRow(2, [...row, 'a', 'b'])].join(''))
  writeFileSync(join(root, '销售', '商机表.xlsx'), buildXlsx({ sheets: [{ name: '商机表', xml }] }))
  const xlsx = await loadTable(root, 'opportunities')
  assert.equal(xlsx.status, 'read', `xlsx rejected: ${xlsx.reason}`)
  assert.equal(xlsx.rows.length, 1)
} finally {
  rmSync(root, { recursive: true, force: true })
}
