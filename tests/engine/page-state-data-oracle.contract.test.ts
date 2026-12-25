import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

async function snapshotWithout(files: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'deals-page-state-oracle-'))
  try {
    const dataDir = join(root, 'data')
    cpSync(DEMO, dataDir, { recursive: true })
    for (const file of files) rmSync(join(dataDir, file), { force: true })
    return await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('missing opportunities: snapshot says it cannot judge and week-over-week is unavailable (fast oracle for the page-state gate)', async () => {
  const snap: any = await snapshotWithout(['销售/商机表.csv', '销售/商机表.xlsx'])
  assert.equal(snap.health.opportunityTableRead, false)
  assert.equal(snap.health.headline, '未读到商机表，无法判断哪单要出事。')
  assert.equal(snap.overview.weekOverWeek.available, false)
  assert.match(snap.overview.weekOverWeek.reason, /未读到 销售\/商机表\.csv/)
  assert.equal(JSON.stringify(snap).includes('金额和阶段没有变化'), false)
})

test('missing quotes: snapshot says the quote table was not read instead of claiming there is no computable quote (fast oracle for the page-state gate)', async () => {
  const snap: any = await snapshotWithout(['报价/报价单.csv', '报价/报价单.xlsx'])
  assert.equal(snap.quotes.quotesTableRead, false)
  assert.match(snap.quotes.headline, /^未读到 报价\/报价单\.csv/)
  assert.ok(snap.quotes.unknowns.some((item: any) => item.item === '报价单'))
  assert.equal(JSON.stringify(snap.quotes).includes('没有可计算的报价'), false)
})
