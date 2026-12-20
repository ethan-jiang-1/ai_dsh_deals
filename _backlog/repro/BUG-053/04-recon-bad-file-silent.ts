// Hunt EMQ-04: an existing but unreadable optional 财务/应收对账.csv is removed
// from sources.skipped and never reaches unknowns (silently treated as "file
// absent"), although DATA-CONTRACT says only a missing optional file is silent.
// Exit 1 = defect reproduced.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const overview = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/overview.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-04-recon-silent-'))
try {
  const demo = join(repoRoot, 'deals-workspace/生意管家')
  cpSync(demo, dir, { recursive: true })
  mkdirSync(join(dir, '财务'), { recursive: true })
  // Existing file with wrong required headers: loadTable reports a skipped table
  // ("缺少必需列：期间、来源系统、会计应收余额"), but runOverview deletes that record.
  writeFileSync(join(dir, '财务/应收对账.csv'), '错误表头,另一列\n1,2\n')

  const result = await overview.runOverview(dir, { asOf: '2026-12-17' })
  const data = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/data.ts')).href)
  const rawTable = await data.loadTable(dir, 'arReconciliation')
  console.log('raw loadTable status/reason:', rawTable.status, '|', rawTable.reason)
  const skippedRecon = (result.sources.skipped ?? []).filter((item: any) => String(item.file ?? '').startsWith('财务/应收对账.'))
  const unknownRecon = (result.unknowns ?? []).filter((item: any) => String(item.item ?? '').includes('财务应收对账'))
  console.log(JSON.stringify({
    reconciliation: result.collections.reconciliation ?? null,
    skippedRecon,
    unknownRecon,
    readFiles: (result.sources.read ?? []).map((item: any) => item.file).filter((f: string) => f.includes('应收对账')),
  }, null, 2))
  if (skippedRecon.length === 0 && unknownRecon.length === 0 && result.collections.reconciliation === undefined) {
    console.log('DEFECT EMQ-04: malformed 财务/应收对账.csv is completely silent (no source skip reason, no unknown, no reconciliation section).')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
