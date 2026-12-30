import { loadTable, readSourceFile } from './ledger/context.ts'
import { validateEvidenceLocator } from './ledger/contract.ts'
import { createEvidenceChecker } from './ledger/evidence.ts'
import { REMOTE_CACHE_L1_DIR } from './remote-cache-core.ts'
import { readRemoteCachedEvidence } from './remote-cache.ts'
import { TABLE_SPECS, xlsxFileOf } from './table-specs.ts'

export interface EvidenceViewFailure {
  readonly ok: false
  readonly code: string
  readonly message: string
}

export interface EvidenceViewInput {
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly row?: number
  readonly verified?: boolean
  readonly url?: string
  readonly [key: string]: unknown
}

export type OriginalEvidenceResult =
  | EvidenceViewFailure
  | {
    readonly ok: true
    readonly kind: 'document'
    readonly file: string
    readonly locator: string
    readonly excerpt: string
    readonly verified: boolean
    readonly reason?: string
    readonly highlight?: { readonly start: number; readonly end: number }
    readonly text: string
  }
  | {
    readonly ok: true
    readonly kind: 'table'
    readonly file: string
    readonly locator: string
    readonly excerpt: string
    readonly verified: true
    readonly format?: string
    readonly sheet?: string
    readonly row: {
      readonly headers: readonly string[]
      readonly values: readonly string[]
      readonly rowNumber: number
    }
  }
  | {
    readonly ok: true
    readonly kind: 'snapshot'
    readonly file: string
    readonly locator: string
    readonly excerpt: string
    readonly verified: true
    readonly text: string
    readonly note?: string
  }
  | {
    readonly ok: true
    readonly kind: string
    readonly [key: string]: unknown
  }

function failure(code: string, message: string): EvidenceViewFailure {
  return { ok: false, code, message }
}

function rowNumberFor(evidence: EvidenceViewInput): number | null {
  if (Number.isInteger(evidence.row)) return evidence.row ?? null
  const match = /第\s*(\d+)\s*行/.exec(evidence.locator ?? '')
  return match === null ? null : Number.parseInt(match[1], 10)
}

/**
 * Read the original material behind one home-snapshot evidence item. The caller
 * must resolve the evidence from the current snapshot; this function never
 * accepts a request path of its own.
 */
export async function readOriginalEvidence(rootDir: string, evidence: EvidenceViewInput | null | undefined): Promise<OriginalEvidenceResult> {
  if (evidence === null || evidence === undefined || typeof evidence !== 'object' || typeof evidence.file !== 'string') {
    return failure('EVIDENCE_INVALID', '证据缺少来源文件')
  }

  if (evidence.locatorMeta !== undefined) {
    const locCheck = validateEvidenceLocator(evidence.locatorMeta)
    if (!locCheck.ok) {
      return failure(locCheck.code, locCheck.reason)
    }
    if (locCheck.locator.kind === 'pdf-page') {
      return failure('EVIDENCE_KIND_UNSUPPORTED', '暂不支持打开 pdf-page 证据（需 V0.2 M3 二进制解析器）')
    }
  }

  if (evidence.kind === 'document') {
    if (evidence.file.startsWith(`${REMOTE_CACHE_L1_DIR}/`)) {
      const remote = await readRemoteCachedEvidence(rootDir, { ...evidence, kind: 'remote-document' })
      if (remote.ok === false) {
        return failure(
          typeof remote.code === 'string' ? remote.code : 'REMOTE_EVIDENCE_UNAVAILABLE',
          typeof remote.message === 'string' ? remote.message : '远端缓存证据不可读取',
        )
      }
      return { ...remote, ok: true, kind: 'document' }
    }
    const checker = createEvidenceChecker(rootDir)
    const result = await checker.inspect(evidence, { allowClippedPrefix: evidence.verified === true })
    if (result.content === undefined) {
      const code = result.verified === false ? result.code : undefined
      return failure(code ?? 'EVIDENCE_SOURCE_UNAVAILABLE', result.reason ?? '原文文件不可读取')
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
    const tableRows = table.rows as readonly { readonly rowNumber: number; readonly raw: Record<string, string> }[]
    const headers = table.headers as readonly string[]
    const record = rowNumber === null ? undefined : tableRows.find((row) => row.rowNumber === rowNumber)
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
        headers,
        values: headers.map((header) => record.raw[header] ?? ''),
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
    const remote = await readRemoteCachedEvidence(rootDir, evidence)
    if (remote.ok === false) {
      return failure(
        typeof remote.code === 'string' ? remote.code : 'REMOTE_EVIDENCE_UNAVAILABLE',
        typeof remote.message === 'string' ? remote.message : '远端缓存证据不可读取',
      )
    }
    return { ...remote, ok: true, kind: typeof remote.kind === 'string' ? remote.kind : evidence.kind }
  }

  return failure('EVIDENCE_KIND_UNSUPPORTED', `暂不支持打开该证据类型：${evidence.kind ?? '未知'}`)
}
