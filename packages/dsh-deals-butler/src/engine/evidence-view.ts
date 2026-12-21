import { loadTable } from './data.ts'
import { createEvidenceChecker, readSourceFile } from './evidence.ts'
import { readRemoteCachedEvidence } from './remote-cache.ts'
import { TABLE_SPECS, xlsxFileOf } from './table-specs.ts'

function failure(code: any, message: any) {
  return { ok: false, code, message }
}

function rowNumberFor(evidence: any) {
  if (Number.isInteger(evidence.row)) return evidence.row
  const match = /第\s*(\d+)\s*行/.exec(evidence.locator ?? '')
  return match === null ? null : Number.parseInt(match[1], 10)
}

/**
 * Read the original material behind one home-snapshot evidence item. The caller
 * must resolve the evidence from the current snapshot; this function never
 * accepts a request path of its own.
 *
 * @param {string} rootDir
 * @param {{ kind?: string, file?: string, locator?: string, excerpt?: string, row?: number }} evidence
 */
export async function readOriginalEvidence(rootDir: string, evidence: any): Promise<any> {
  if (evidence === null || typeof evidence !== 'object' || typeof evidence.file !== 'string') {
    return failure('EVIDENCE_INVALID', '证据缺少来源文件')
  }

  if (evidence.kind === 'document') {
    const checker = createEvidenceChecker(rootDir)
    const result = await checker.inspect(evidence, { allowClippedPrefix: evidence.verified === true })
    if (result.content === undefined) {
      return failure('EVIDENCE_SOURCE_UNAVAILABLE', result.reason ?? '原文文件不可读取')
    }
    return {
      ok: true,
      kind: 'document',
      file: evidence.file,
      locator: evidence.locator ?? '',
      excerpt: evidence.excerpt ?? '',
      verified: result.verified === true,
      ...(result.reason === undefined ? {} : { reason: result.reason }),
      ...(result.verified ? { highlight: { start: result.matchStart, end: result.matchEnd } } : {}),
      text: result.content,
    }
  }

  if (evidence.kind === 'table') {
    const specEntry = Object.entries(TABLE_SPECS).find(([, spec]) => spec.file === evidence.file || xlsxFileOf(spec) === evidence.file)
    if (specEntry === undefined) {
      return failure('EVIDENCE_SOURCE_UNAVAILABLE', '表格证据没有对应的数据表契约')
    }
    const [tableName] = specEntry
    const table = await loadTable(rootDir, tableName)
    if (table.status !== 'read') {
      return failure('EVIDENCE_SOURCE_UNAVAILABLE', `表格无法读取：${table.reason ?? '未知原因'}`)
    }
    const rowNumber = rowNumberFor(evidence)
    const record = rowNumber === null ? undefined : table.rows.find((row: any) => row.rowNumber === rowNumber)
    if (record === undefined) {
      return failure('EVIDENCE_ROW_NOT_FOUND', `表格里找不到定位行：${evidence.locator ?? '未提供'}`)
    }
    return {
      ok: true,
      kind: 'table',
      file: evidence.file,
      locator: evidence.locator ?? '',
      excerpt: evidence.excerpt ?? '',
      verified: true,
      ...(table.format === undefined ? {} : { format: table.format }),
      ...(table.sheet === undefined ? {} : { sheet: table.sheet }),
      row: {
        headers: table.headers,
        values: table.headers.map((header: any) => record.raw[header] ?? ''),
        rowNumber: record.rowNumber,
      },
    }
  }

  if (evidence.kind === 'snapshot') {
    const result = await readSourceFile(rootDir, evidence.file, {
      allowIntermediate: true,
      maxBytes: 2 * 1024 * 1024,
    })
    if (!result.ok) return failure('EVIDENCE_SOURCE_UNAVAILABLE', result.reason)
    let text = result.content
    let note
    try {
      const parsed = JSON.parse(result.content)
      const opportunityId = (evidence.locator ?? '').replace(/^opportunities\./, '')
      const entry = parsed?.opportunities?.[opportunityId]
      if (entry !== undefined) {
        text = JSON.stringify(entry, null, 2)
      } else {
        note = '快照文件里找不到该商机条目，显示完整快照。'
      }
    } catch {
      note = '快照文件无法解析，显示原始文本。'
    }
    return {
      ok: true,
      kind: 'snapshot',
      file: evidence.file,
      locator: evidence.locator ?? '',
      excerpt: evidence.excerpt ?? '',
      verified: true,
      text,
      ...(note === undefined ? {} : { note }),
    }
  }

  if (evidence.kind === 'remote-table' || evidence.kind === 'remote-document') {
    return readRemoteCachedEvidence(rootDir, evidence)
  }

  return failure('EVIDENCE_KIND_UNSUPPORTED', `暂不支持打开该证据类型：${evidence.kind ?? '未知'}`)
}
