import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { renderOverview } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const OPP_HEADER = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口'

function evidenceBackedRecordArrays(value: any) {
  const found: { path: string; rows: any[] }[] = []
  const seen = new WeakSet()
  const visit = (current: any, path: string) => {
    if (current === null || typeof current !== 'object' || seen.has(current)) return
    seen.add(current)
    if (Array.isArray(current)) {
      if (current.length > 0 && current.every((row: any) => row !== null && typeof row === 'object' && Array.isArray(row.evidence))) {
        found.push({ path, rows: current })
      }
      current.forEach((row: any, index: number) => visit(row, `${path}[${index}]`))
      return
    }
    for (const [key, child] of Object.entries(current)) visit(child, `${path}.${key}`)
  }
  visit(value, '')
  return found
}

function assertProjectedGroup(text: string, group: { path: string; rows: any[] }) {
  const lines = text.split('\n')
  for (const row of group.rows) {
    const labels = [row.opportunityId, row.contractId, row.quoteId, row.period, row.sourceSystem, row.name, row.customer]
      .filter((item: any) => typeof item === 'string' && item !== '')
    assert.ok(labels.length > 0, `${group.path} row has no stable identifier`)
    const evidenceFiles = [...new Set(row.evidence.map((evidence: any) => String(evidence.file)))]
    assert.ok(evidenceFiles.length > 0, `${group.path} row has no evidence file`)
    const projected = lines.some((_, index) => {
      // Multi-line records (gap deals) put the source on the following line;
      // a four-line block is enough for every current record and still pairs
      // the identity with its own source instead of finding them anywhere in
      // the whole document.
      const block = lines.slice(index, index + 4).join('\n')
      return labels.every((label: string) => block.includes(label))
        && evidenceFiles.every((file) => block.includes(file as string))
    })
    assert.ok(projected, `${group.path} row ${JSON.stringify(labels)} is not rendered with its own evidence`)
  }
}

function assertAllProjected(overview: any) {
  const text: string = renderOverview(overview)
  const groups = evidenceBackedRecordArrays(overview)
  for (const group of groups) assertProjectedGroup(text, group)
  return { count: groups.length, paths: groups.map((group) => group.path) }
}

test('projection oracle walks every evidence-backed overview rows into model-visible text', async () => {
  const overview = await runOverview(DEMO, { asOf: '2026-12-17' })
  const result = assertAllProjected(overview)
  assert.ok(result.paths.includes('.gapCoverage.deals'))
  assert.ok(result.paths.includes('.weekOverWeek.changes'))
  assert.ok(result.paths.includes('.collections.items'))
})

test('projection oracle covers receivable reconciliation records and their evidence', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-projection-'))
  try {
    const dir = join(root, '生意管家')
    const files: Record<string, string> = {
      '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
      '销售/合同.csv': '合同ID,签约日,合同金额\n',
      '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
      '销售/商机表.csv': `${OPP_HEADER}\nO1,单,甲,1000,线索,2026-11-01,是,是,,\n`,
      '财务/应收对账.csv': '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,对账差异\n',
    }
    for (const [relative, content] of Object.entries(files)) {
      const target = join(dir, relative)
      mkdirSync(join(target, '..'), { recursive: true })
      writeFileSync(target, content)
    }
    const overview = await runOverview(dir, { asOf: '2026-12-17' })
    const result = assertAllProjected(overview)
    assert.ok(result.paths.includes('.collections.reconciliation.items'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
