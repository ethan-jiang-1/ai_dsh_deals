/**
 * Single owner for deterministic read-only ledger signatures shared between
 * Host `/deals-butler/snapshot` and Tool `output.presentationMeta`.
 *
 * Hashes `asOf`, `quarter`, and the content digests of key table/rule files
 * so even same-day edits trigger a non-destructive drift warning in older
 * sessions without mutating historical messages.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const SIGNATURE_FILES = [
  '规则.json',
  '销售/目标.csv',
  '销售/目标.xlsx',
  '销售/商机表.csv',
  '销售/商机表.xlsx',
  '销售/合同.csv',
  '销售/合同.xlsx',
  '销售/回款计划.csv',
  '销售/回款计划.xlsx',
  '销售/互动态.csv',
  '销售/互动态.xlsx',
  '销售/信号.csv',
  '销售/信号.xlsx',
  '报价/报价单.csv',
  '报价/报价单.xlsx',
  '报价/历史项目.csv',
  '报价/历史项目.xlsx',
  '财务/应收对账.csv',
  '财务/应收对账.xlsx',
  '原始资料/L1/来源状态.json',
  '数据源映射.json',
  'readonly-guard-policy.json',
]

export function computeLedgerSignature(
  dataDir: string,
  meta: { asOf?: string; quarter?: string } = {},
): string {
  const hash = createHash('sha256')
  hash.update(`v1\0asOf=${String(meta.asOf ?? '')}\0quarter=${String(meta.quarter ?? '')}\n`)
  for (const rel of SIGNATURE_FILES) {
    const abs = resolve(dataDir, rel)
    try {
      if (!existsSync(abs)) continue
      const st = statSync(abs)
      if (!st.isFile()) continue
      hash.update(`file=${rel}\0size=${st.size}\0`)
      if (st.size <= 2 * 1024 * 1024) {
        const body = readFileSync(abs)
        hash.update(body)
      } else {
        hash.update(`mtime=${st.mtimeMs}`)
      }
      hash.update('\n')
    } catch {
      hash.update(`unreadable=${rel}\n`)
    }
  }
  return hash.digest('hex').slice(0, 16)
}
