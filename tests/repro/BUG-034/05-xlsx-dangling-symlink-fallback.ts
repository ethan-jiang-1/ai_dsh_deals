// A dangling 销售/目标.xlsx symlink still "exists" in the directory, but stat()
// returns ENOENT so fileInfo says exists:false and loadTable silently falls
// back to 销售/目标.csv. DATA-CONTRACT: xlsx exists but unreadable => no fallback.
import { lstatSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')
const root = tempData('hunt-05-')
try {
  writeDataFile(root, '销售/目标.csv', '季度,目标金额\n2026Q4,100\n')
  symlinkSync('missing.xlsx', join(root, '销售', '目标.xlsx'))
  console.log(`lstat xlsx exists=${lstatSync(join(root, '销售', '目标.xlsx'), { throwIfNoEntry: false }) !== undefined}`)
  const table = await loadTable(root, 'targets')
  console.log(`status=${table.status} file=${table.file} reason=${table.reason ?? ''} target=${JSON.stringify(table.rows?.[0]?.fields?.target)}`)
  const ok = table.status === 'error' && table.file === '销售/目标.xlsx'
  finish(ok, `expected xlsx entry to be reported unreadable without CSV fallback, got status=${table.status} file=${table.file}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
