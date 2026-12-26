import { createHash, randomBytes } from 'node:crypto'
import { link, lstat, mkdir, open, readFile, readdir, realpath, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { parseIsoDate } from './dates.ts'
import { loadTable } from './data.ts'
import { parseMoneyToCents } from './money.ts'
import { dedupeById } from './records.ts'
import { isPathInside, realpathIfExists } from './safe-path.ts'

export const SNAPSHOT_DIR = '快照'

export interface SnapshotOpportunityEntry {
  readonly amountCents: number
  readonly stage: string
}

export interface SnapshotRecord {
  readonly file: string
  readonly capturedAt: string
  readonly entries: Record<string, SnapshotOpportunityEntry>
  readonly bytes: number
  readonly sha256: string
  readonly modifiedAt: string
}

function errnoCode(error: unknown): string | undefined {
  return error !== null && typeof error === 'object' ? (error as { readonly code?: string }).code : undefined
}

function sourceOfSnapshot(snapshot: SnapshotRecord) {
  return {
    file: snapshot.file,
    kind: 'snapshot',
    capturedAt: snapshot.capturedAt,
    opportunities: Object.keys(snapshot.entries).length,
    bytes: snapshot.bytes,
    sha256: snapshot.sha256,
    modifiedAt: snapshot.modifiedAt,
  }
}

/**
 * Read and validate all weekly snapshots. Malformed files are reported as
 * skipped; they never silently become an empty baseline.
 *
 * @param {string} rootDir
 * @returns {Promise<{ snapshots: { file: string, capturedAt: string, entries: Record<string, { amountCents: number, stage: string }>, bytes: number, sha256: string, modifiedAt: string }[], skipped: { file: string, reason: string }[] }>}
 */
export async function listSnapshots(rootDir: string): Promise<{ snapshots: SnapshotRecord[]; skipped: { file: string; reason: string }[] }> {
  let rootReal: string
  try {
    rootReal = await realpath(rootDir)
  } catch (error) {
    if (errnoCode(error) === 'ENOENT') return { snapshots: [], skipped: [] }
    return { snapshots: [], skipped: [{ file: SNAPSHOT_DIR, reason: `无法解析数据目录：${error instanceof Error ? error.message : String(error)}` }] }
  }
  let dir: string
  try {
    dir = await realpath(join(rootReal, SNAPSHOT_DIR))
  } catch (error) {
    if (errnoCode(error) === 'ENOENT') return { snapshots: [], skipped: [] }
    return { snapshots: [], skipped: [{ file: SNAPSHOT_DIR, reason: `无法解析快照目录：${error instanceof Error ? error.message : String(error)}` }] }
  }
  if (!isPathInside(rootReal, dir)) {
    return { snapshots: [], skipped: [{ file: SNAPSHOT_DIR, reason: '快照目录经符号链接指向数据目录之外' }] }
  }
  let names: string[]
  try {
    names = (await readdir(dir))
      .filter((name) => name.endsWith('.json'))
      .sort()
  } catch (error) {
    if (errnoCode(error) === 'ENOENT') return { snapshots: [], skipped: [] }
    return { snapshots: [], skipped: [{ file: SNAPSHOT_DIR, reason: `无法读取快照目录：${error instanceof Error ? error.message : String(error)}` }] }
  }

  const snapshots: SnapshotRecord[] = []
  const skipped: { file: string; reason: string }[] = []
  for (const name of names) {
    const file = `${SNAPSHOT_DIR}/${name}`
    let realFile
    try {
      realFile = await realpath(join(dir, name))
    } catch {
      skipped.push({ file, reason: '无法解析快照文件真实路径' })
      continue
    }
    if (!isPathInside(rootReal, realFile)) {
      skipped.push({ file, reason: '快照文件经符号链接指向数据目录之外' })
      continue
    }
    let fileInfo
    try {
      fileInfo = await stat(realFile)
    } catch {
      skipped.push({ file, reason: '无法读取文件信息' })
      continue
    }
    if (!fileInfo.isFile()) {
      skipped.push({ file, reason: '快照路径不是普通文件' })
      continue
    }
    let raw
    try {
      raw = await readFile(realFile, 'utf8')
    } catch (error) {
      skipped.push({ file, reason: `读取失败：${error instanceof Error ? error.message : String(error)}` })
      continue
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      skipped.push({ file, reason: '不是合法 JSON' })
      continue
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      skipped.push({ file, reason: '快照根节点必须是 JSON 对象' })
      continue
    }
    if (parsed.format !== 1) {
      skipped.push({ file, reason: `快照 format 版本不受支持（仅支持 format: 1，实际 ${String(parsed.format ?? '缺失')}）` })
      continue
    }
    if (typeof parsed.capturedAt !== 'string' || parseIsoDate(parsed.capturedAt) === null) {
      skipped.push({ file, reason: '缺少有效的 capturedAt' })
      continue
    }
    if (parsed.opportunities === null || typeof parsed.opportunities !== 'object' || Array.isArray(parsed.opportunities)) {
      skipped.push({ file, reason: '缺少 opportunities 对象' })
      continue
    }
    const entries: Record<string, SnapshotOpportunityEntry> = Object.create(null)
    let valid = true
    for (const [id, rawEntry] of Object.entries(parsed.opportunities)) {
      if (rawEntry === null || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
        valid = false
        break
      }
      const entry = rawEntry as { readonly amountCents?: unknown; readonly stage?: unknown }
      if (!Number.isSafeInteger(entry.amountCents) || typeof entry.stage !== 'string') {
        valid = false
        break
      }
      entries[id] = { amountCents: entry.amountCents as number, stage: entry.stage }
    }
    if (!valid) {
      skipped.push({ file, reason: 'opportunities 中有金额或阶段无效的记录' })
      continue
    }
    const capturedAt = parsed.capturedAt.trim()
    snapshots.push({
      file,
      capturedAt,
      entries,
      bytes: Buffer.byteLength(raw, 'utf8'),
      sha256: createHash('sha256').update(raw, 'utf8').digest('hex'),
      modifiedAt: fileInfo.mtime.toISOString(),
    })
  }
  snapshots.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt) || a.file.localeCompare(b.file))
  return { snapshots, skipped }
}

/**
 * Latest snapshot captured strictly before `asOf`. A snapshot from the same day
 * is not a previous-week baseline.
 *
 * @param {string} rootDir
 * @param {string} asOf
 */
export async function latestSnapshotBefore(rootDir: string, asOf: string) {
  if (parseIsoDate(asOf) === null) throw new Error('asOf 必须是有效的 YYYY-MM-DD 日期')
  const { snapshots, skipped } = await listSnapshots(rootDir)
  const candidates = snapshots.filter((snapshot) => snapshot.capturedAt < asOf)
  const latest = candidates.at(-1)
  if (latest === undefined) return { snapshot: null, skipped }
  const tied = candidates.filter((snapshot) => snapshot.capturedAt === latest.capturedAt)
  if (tied.length > 1) {
    // Two valid snapshots share the latest capturedAt: taking the filename-last
    // one silently would make the week-over-week baseline depend on file names.
    const reason = `快照 capturedAt 相同（${latest.capturedAt}）：${tied.map((snapshot) => snapshot.file).join('、')}；无法确定周环比基线`
    return {
      snapshot: null,
      skipped: [...skipped, ...tied.map((snapshot) => ({ file: snapshot.file, reason }))],
      reason,
    }
  }
  return { snapshot: latest, skipped }
}

/**
 * Record the current opportunity amounts/stages as the week's local baseline.
 * This is the only write in V0.1 and stays inside `<data>/快照/`.
 *
 * @param {string} rootDir
 * @param {string} asOf
 */
export async function captureSnapshot(rootDir: string, asOf: string) {
  if (parseIsoDate(asOf) === null) throw new Error('asOf 必须是有效的 YYYY-MM-DD 日期')
  let rootReal
  try {
    rootReal = await realpath(rootDir)
  } catch {
    throw new Error('数据目录不存在，无法创建快照')
  }
  let info
  try {
    info = await stat(rootReal)
  } catch {
    throw new Error('数据目录不存在，无法创建快照')
  }
  if (!info.isDirectory()) throw new Error('数据目录不是文件夹，无法创建快照')
  const table = await loadTable(rootDir, 'opportunities')
  if (table.status !== 'read') throw new Error(`${table.file}: ${table.reason}`)

  const entries: Record<string, SnapshotOpportunityEntry> = Object.create(null)
  const skipped: { row: number; reason: string }[] = []
  const rows = table.rows as readonly { readonly rowNumber: number; readonly fields: Record<string, string> }[]
  const parsedRows = rows.map((record) => ({
    record,
    id: record.fields.id,
    amount: parseMoneyToCents(record.fields.amount),
  }))
  const deduped = dedupeById(parsedRows, (row) => row.id)
  for (const duplicate of deduped.duplicates) {
    skipped.push({
      row: duplicate.duplicate.record.rowNumber,
      reason: `重复商机ID：与第 ${duplicate.first.record.rowNumber} 行重复，保留第一行`,
    })
  }
  for (const row of deduped.unique) {
    if (row.id === '' || !row.amount.ok || row.amount.value === undefined) {
      skipped.push({ row: row.record.rowNumber, reason: row.id === '' ? '缺少商机ID' : '金额无法解析' })
      continue
    }
    entries[row.id] = { amountCents: Number(row.amount.value), stage: row.record.fields.stage }
  }
  if (Object.keys(entries).length === 0) {
    return { status: 'empty', file: `${SNAPSHOT_DIR}/${asOf}.json`, capturedAt: asOf, count: 0, skipped }
  }

  const file = `${SNAPSHOT_DIR}/${asOf}.json`
  const snapshotDirCandidate = join(rootReal, SNAPSHOT_DIR)
  const existingSnapshotDir = await realpathIfExists(snapshotDirCandidate)
  if (existingSnapshotDir !== null && !isPathInside(rootReal, existingSnapshotDir)) {
    throw new Error('快照目录经符号链接指向数据目录之外，拒绝写入')
  }
  await mkdir(existingSnapshotDir ?? snapshotDirCandidate, { recursive: true })
  const snapshotDir = (await realpathIfExists(existingSnapshotDir ?? snapshotDirCandidate)) ?? snapshotDirCandidate
  if (!isPathInside(rootReal, snapshotDir)) throw new Error('快照目录不在数据目录内，拒绝写入')
  const absolute = join(snapshotDir, `${asOf}.json`)
  const payload = {
    format: 1,
    capturedAt: asOf,
    note: '生意管家本地分析快照；不是业务系统写回',
    opportunities: entries,
  }
  const tempPath = join(snapshotDir, `.${asOf}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`)
  const serialized = `${JSON.stringify(payload, null, 2)}\n`
  try {
    const handle = await open(tempPath, 'wx', 0o600)
    try {
      await handle.writeFile(serialized, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await link(tempPath, absolute)
  } catch (error) {
    if (errnoCode(error) === 'EEXIST') {
      let count: number | null = null
      let existingError: string | null = null
      try {
        const lst = await lstat(absolute)
        if (lst.isSymbolicLink()) {
          existingError = '既有快照为符号链接，拒绝读取'
        } else {
          const existingReal = await realpath(absolute)
          if (!isPathInside(rootReal, existingReal)) {
            existingError = '既有快照经符号链接指向数据目录之外，拒绝读取'
          } else {
            const parsed = JSON.parse(await readFile(existingReal, 'utf8'))
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)
              || parsed.format !== 1
              || parsed.opportunities === null || typeof parsed.opportunities !== 'object' || Array.isArray(parsed.opportunities)) {
              existingError = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.format !== 1
                ? `既有快照 format 版本不受支持（仅支持 format: 1，实际 ${String(parsed.format ?? '缺失')}）`
                : '既有快照缺少 opportunities 对象'
            } else {
              count = Object.keys(parsed.opportunities).length
            }
          }
        }
      } catch (readError) {
        existingError = readError instanceof SyntaxError
          ? '既有快照不是合法 JSON'
          : `既有快照读取失败：${readError instanceof Error ? readError.message : String(readError)}`
      }
      return { status: 'exists', file, capturedAt: asOf, count, skipped, ...(existingError === null ? {} : { existingError }) }
    }
    throw new Error(`写入快照失败：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    await unlink(tempPath).catch(() => {})
  }
  return { status: 'written', file, capturedAt: asOf, count: Object.keys(entries).length, skipped }
}

export { sourceOfSnapshot }
