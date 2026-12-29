/**
 * Owner-only Backstage Charter Studio override persistence & rollback store.
 * Consolidated inside `engine/policy/lib/` sharing `hasForbiddenDeepKey`,
 * `MAX_OVERRIDE_BYTES`, `MAX_HISTORY_SNAPSHOT_BYTES`, and `readSlugHistorySummary`.
 */
import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { DealArchetypeId } from '../../deal-economics-core.ts'
import { assertPathInside, confineRootDir, confineToDirectory, isPathInside, realpathInside, type ConfinedPath } from '../../safe-path.ts'
import { createNullProtoDict } from '../../schema-boundary.ts'
import { hasSymlinkSegmentSync, readSlugHistorySummary } from './blueprint-fs.ts'
import { loadArchetypeBlueprints, type ArchetypeRegistryLike } from './blueprint-merge.ts'
import {
  OVERRIDE_FILENAMES,
  OVERRIDE_SCHEMA_VERSION,
  nonEmptyOverrideJsonOrNull,
  validateEconomicsPayload,
  validateExperiencePayload,
  validateWorkflowsPayload,
} from './override-validators.ts'
import {
  ARCHETYPE_DIR_SLUGS,
  MAX_HISTORY_SNAPSHOT_BYTES,
  MAX_OVERRIDE_BYTES,
  hasForbiddenDeepKey,
  isPlainRecord,
} from './types-and-aliases.ts'

export const OVERRIDE_HISTORY_LIMIT = 10
export const MAX_STUDIO_OVERRIDE_FILE_BYTES = MAX_OVERRIDE_BYTES
export { OVERRIDE_SCHEMA_VERSION }

const OVERLAY_DIR_NAME = '定制叠加'
const OVERLAY_ARCHETYPES_REL = join(OVERLAY_DIR_NAME, 'archetypes')
const OVERLAY_HISTORY_REL = join(OVERLAY_DIR_NAME, '.history')

class SymlinkRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SymlinkRejectedError'
  }
}

const slugLocks = new Map<string, Promise<unknown>>()

async function withSlugLock<T>(dataDir: string, slug: string, fn: () => Promise<T>): Promise<T> {
  const key = `${resolve(dataDir)}\u0000${slug}`
  const prev = slugLocks.get(key) ?? Promise.resolve()
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  const chained = prev.then(() => gate, () => gate)
  slugLocks.set(key, chained)
  await prev.catch(() => {
    // Earlier lock holder already handled or propagated its own failure.
  })
  try {
    return await fn()
  } finally {
    release()
    if (slugLocks.get(key) === chained) slugLocks.delete(key)
  }
}

export interface ArchetypeOverrideHistorySummary {
  readonly hasOverrides: boolean
  readonly canUndo: boolean
  readonly historyCount: number
  readonly lastSavedAt: string | null
}

export type SaveOverrideResult =
  | {
    readonly ok: true
    readonly message: string
    readonly archetypeId: DealArchetypeId
    readonly savedFiles?: readonly string[]
    readonly history?: ArchetypeOverrideHistorySummary
  }
  | {
    readonly ok: false
    readonly code: string
    readonly message: string
  }

interface SnapshotRecord {
  readonly schemaVersion?: number
  readonly savedAt: string
  readonly reason: 'save' | 'reset'
  readonly files: Readonly<Record<string, string | null>>
}

function safeParsePriorRecord(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainRecord(parsed) || hasForbiddenDeepKey(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

async function assertNoSymlinkChain(dataDir: string, relDir: string): Promise<{ readonly ok: true; readonly absDir: ConfinedPath; readonly realRoot: ConfinedPath } | { readonly ok: false; readonly message: string }> {
  let realRoot: ConfinedPath
  try {
    realRoot = await confineRootDir(dataDir)
  } catch {
    return { ok: false, message: '数据目录不存在或不可访问' }
  }
  if (hasSymlinkSegmentSync(dataDir, relDir)) {
    return { ok: false, message: '目标路径包含符号链接，已按安全策略拒绝' }
  }
  try {
    const confined = await confineToDirectory(realRoot, relDir)
    const parts = relDir.split(/[\\/]/).filter(Boolean)
    for (let i = 0; i < parts.length; i += 1) {
      try {
        const confinedCur = await confineToDirectory(realRoot, parts.slice(0, i + 1).join('/'))
        const lst = await lstat(confinedCur)
        if (lst.isSymbolicLink() || !lst.isDirectory()) {
          return { ok: false, message: '目标目录不是受控普通目录，已拒绝' }
        }
        await realpathInside(realRoot, confinedCur)
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
        if (code !== 'ENOENT') return { ok: false, message: '无法校验目标目录安全性' }
      }
    }
    return { ok: true, absDir: confined, realRoot }
  } catch {
    return { ok: false, message: '目标路径越界或包含符号链接，已拒绝' }
  }
}

async function ensureSafeDir(dataDir: string, relDir: string): Promise<{ readonly ok: true; readonly absDir: ConfinedPath; readonly realRoot: ConfinedPath } | { readonly ok: false; readonly message: string }> {
  const checked = await assertNoSymlinkChain(dataDir, relDir)
  if (!checked.ok) return checked
  await mkdir(assertPathInside(checked.realRoot, checked.absDir), { recursive: true })
  return assertNoSymlinkChain(dataDir, relDir)
}

async function assertTargetFileSafe(realRoot: ConfinedPath, dirPath: ConfinedPath, fileName: string): Promise<ConfinedPath> {
  const targetPath = resolve(dirPath, fileName)
  if (!isPathInside(realRoot, targetPath)) {
    throw new SymlinkRejectedError('目标文件路径越界，已按安全策略拒绝')
  }
  try {
    const existing = await lstat(targetPath)
    if (existing.isSymbolicLink() || !existing.isFile()) {
      throw new SymlinkRejectedError('目标文件是符号链接或非普通文件，已按安全策略拒绝')
    }
    await realpathInside(realRoot, targetPath)
  } catch (err) {
    if (err instanceof SymlinkRejectedError) throw err
    const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
    if (code !== 'ENOENT') throw err
  }
  return targetPath as ConfinedPath
}

async function atomicWriteUtf8(realRoot: ConfinedPath, dirPath: ConfinedPath, fileName: string, content: string, maxBytes = MAX_STUDIO_OVERRIDE_FILE_BYTES): Promise<void> {
  if (Buffer.byteLength(content, 'utf8') > maxBytes) {
    throw new Error('配置文件超过安全上限')
  }
  const targetPath = await assertTargetFileSafe(realRoot, dirPath, fileName)
  const tmpName = `.${fileName}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`
  const tmpPath = await confineToDirectory(dirPath, tmpName)
  await writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 })
  try {
    await rename(tmpPath, targetPath)
  } catch (err) {
    await unlink(tmpPath).catch(() => {
      // Best-effort temp cleanup; rethrow the rename error.
    })
    throw err
  }
}

async function safeUnlinkOverride(realRoot: ConfinedPath, absTarget: ConfinedPath): Promise<void> {
  if (!isPathInside(realRoot, absTarget)) {
    throw new SymlinkRejectedError('目标配置文件路径越界，已拒绝删除')
  }
  try {
    const lst = await lstat(absTarget)
    if (lst.isSymbolicLink() || !lst.isFile()) {
      throw new SymlinkRejectedError('目标配置文件是符号链接或非普通文件，已拒绝删除')
    }
    const realFile = await realpathInside(realRoot, absTarget)
    await unlink(realFile)
  } catch (err) {
    if (err instanceof SymlinkRejectedError) throw err
    const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
    if (code !== 'ENOENT') throw err
  }
}

async function rollbackFileBatch(
  realRoot: ConfinedPath,
  dirPath: ConfinedPath,
  touched: readonly string[],
  priorFiles: Readonly<Record<string, string | null>>,
): Promise<unknown[]> {
  const errors: unknown[] = []
  for (const fileName of [...touched].reverse()) {
    try {
      const prior = priorFiles[fileName] ?? null
      if (prior === null) {
        await safeUnlinkOverride(realRoot, await confineToDirectory(dirPath, fileName))
      } else {
        await atomicWriteUtf8(realRoot, dirPath, fileName, prior)
      }
    } catch (error) {
      errors.push(error)
    }
  }
  return errors
}

async function applyFileBatchAtomically(
  realRoot: ConfinedPath,
  dirPath: ConfinedPath,
  writes: ReadonlyMap<string, string | null>,
  priorFiles: Readonly<Record<string, string | null>>,
  renameFile: (oldPath: string, newPath: string) => Promise<void> = rename,
): Promise<string[]> {
  const targetPaths = new Map<string, ConfinedPath>()
  for (const [fileName, content] of writes.entries()) {
    if (content !== null && Buffer.byteLength(content, 'utf8') > MAX_STUDIO_OVERRIDE_FILE_BYTES) {
      throw new Error('配置文件超过 5 MiB 安全上限')
    }
    targetPaths.set(fileName, await assertTargetFileSafe(realRoot, dirPath, fileName))
  }
  const staged: Array<{ readonly fileName: string; readonly tmpPath: ConfinedPath; readonly targetPath: ConfinedPath }> = []
  try {
    for (const [fileName, content] of writes.entries()) {
      if (content === null) continue
      const tmpName = `.${fileName}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`
      const tmpPath = await confineToDirectory(dirPath, tmpName)
      await writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 })
      staged.push({ fileName, tmpPath, targetPath: targetPaths.get(fileName)! })
    }
  } catch (err) {
    for (const s of staged) {
      await unlink(assertPathInside(dirPath, s.tmpPath)).catch(() => {
        // Best-effort temp cleanup; rethrow the write error.
      })
    }
    throw err
  }
  const savedFiles: string[] = []
  const touched: string[] = []
  let renamedCount = 0
  try {
    for (const s of staged) {
      await renameFile(assertPathInside(dirPath, s.tmpPath), assertPathInside(realRoot, s.targetPath))
      renamedCount += 1
      savedFiles.push(s.fileName)
      touched.push(s.fileName)
    }
    for (const [fileName, content] of writes.entries()) {
      if (content === null) {
        await safeUnlinkOverride(realRoot, targetPaths.get(fileName)!)
        touched.push(fileName)
      }
    }
  } catch (err) {
    for (const s of staged.slice(renamedCount)) {
      await unlink(assertPathInside(dirPath, s.tmpPath)).catch(() => {
        // Best-effort temp cleanup for staged files not yet renamed.
      })
    }
    const rollbackErrors = await rollbackFileBatch(realRoot, dirPath, touched, priorFiles)
    if (rollbackErrors.length > 0) {
      throw new AggregateError(
        [err, ...rollbackErrors],
        `批量保存失败且回滚不完整：${err instanceof Error ? err.message : String(err)}`,
      )
    }
    throw err
  }
  return savedFiles
}

async function readCurrentOverrideFiles(realRoot: ConfinedPath, slugDir: ConfinedPath): Promise<Record<string, string | null>> {
  const out = createNullProtoDict<string | null>()
  for (const name of OVERRIDE_FILENAMES) {
    const abs = join(slugDir, name)
    if (!isPathInside(realRoot, abs)) {
      throw new SymlinkRejectedError(`配置文件 ${name} 路径越界，已按安全策略拒绝`)
    }
    try {
      const lst = await lstat(abs)
      if (lst.isSymbolicLink() || !lst.isFile()) {
        throw new SymlinkRejectedError(`配置文件 ${name} 是符号链接或非普通文件，已按安全策略拒绝`)
      }
      const realFile = await realpathInside(realRoot, abs)
      out[name] = await readFile(realFile, 'utf8')
    } catch (err) {
      if (err instanceof SymlinkRejectedError) throw err
      const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
      if (code === 'ENOENT' || code === 'ENOTDIR') out[name] = null
      else throw err
    }
  }
  return out
}

async function listHistoryFiles(histDir: ConfinedPath): Promise<string[]> {
  try {
    const lst = await lstat(histDir)
    if (lst.isSymbolicLink() || !lst.isDirectory()) return []
    const files = await readdir(histDir)
    return files.filter((f) => /^[0-9]{13}-[a-f0-9]{6}\.json$/.test(f)).sort()
  } catch {
    return []
  }
}

interface HistorySnapshotHandle {
  readonly realRoot: ConfinedPath
  readonly dir: ConfinedPath
  readonly name: string
}

async function pushHistorySnapshot(dataDir: string, slug: string, reason: 'save' | 'reset', files: Record<string, string | null>): Promise<HistorySnapshotHandle> {
  const histCheck = await ensureSafeDir(dataDir, join(OVERLAY_HISTORY_REL, slug))
  if (!histCheck.ok) throw new SymlinkRejectedError(histCheck.message)
  const record: SnapshotRecord = {
    schemaVersion: OVERRIDE_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    reason,
    files,
  }
  const snapName = `${String(Date.now()).padStart(13, '0')}-${randomBytes(3).toString('hex')}.json`
  await atomicWriteUtf8(histCheck.realRoot, histCheck.absDir, snapName, JSON.stringify(record, null, 2), MAX_HISTORY_SNAPSHOT_BYTES)
  const all = await listHistoryFiles(histCheck.absDir)
  while (all.length > OVERRIDE_HISTORY_LIMIT) {
    const oldest = all.shift()
    if (oldest) {
      const oldestPath = await confineToDirectory(histCheck.absDir, oldest)
      await safeUnlinkOverride(histCheck.realRoot, oldestPath)
    }
  }
  return { realRoot: histCheck.realRoot, dir: histCheck.absDir, name: snapName }
}

async function discardHistorySnapshot(handle: HistorySnapshotHandle): Promise<void> {
  const path = await confineToDirectory(handle.dir, handle.name)
  await safeUnlinkOverride(handle.realRoot, path)
}

export async function getArchetypeOverrideHistory(
  dataDir: string,
): Promise<Partial<Record<DealArchetypeId, ArchetypeOverrideHistorySummary>>> {
  const out: Partial<Record<DealArchetypeId, ArchetypeOverrideHistorySummary>> = createNullProtoDict()
  const entries = Object.entries(ARCHETYPE_DIR_SLUGS) as Array<[DealArchetypeId, string]>
  for (const [archId, slug] of entries) {
    out[archId] = await readSlugHistorySummary(dataDir, slug)
  }
  return out
}

export async function saveArchetypeOverride(
  dataDir: string,
  payload: unknown,
  options: { readonly registry?: ArchetypeRegistryLike; readonly renameFile?: (oldPath: string, newPath: string) => Promise<void> } = {},
): Promise<SaveOverrideResult> {
  if (!isPlainRecord(payload) || hasForbiddenDeepKey(payload)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: '请求格式无效或包含禁止的原型键' }
  }
  const rawArchId = typeof payload.archetypeId === 'string' ? payload.archetypeId.trim() : ''
  if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, rawArchId)) {
    return { ok: false, code: 'UNKNOWN_ARCHETYPE', message: '未知的生意类型' }
  }
  const archId = rawArchId as DealArchetypeId
  const slug = ARCHETYPE_DIR_SLUGS[archId]
  const allowedTop = new Set(['archetypeId', 'economics', 'experience', 'workflows'])
  for (const k of Object.keys(payload)) {
    if (!allowedTop.has(k)) return { ok: false, code: 'DISALLOWED_FIELD', message: '请求包含未允许的字段' }
  }

  return withSlugLock(dataDir, slug, async () => {
    try {
      const targetCheck = await assertNoSymlinkChain(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
      if (!targetCheck.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: targetCheck.message }

      const priorFiles = await readCurrentOverrideFiles(targetCheck.realRoot, targetCheck.absDir)
      const economicsBaselineLoaded = await loadArchetypeBlueprints(dataDir, {
        skipLayer1: true,
        includeLegacyRules: true,
      })
      const baseLoaded = options.registry
        ? await loadArchetypeBlueprints(dataDir, {
          skipLayer1: true,
          includeLegacyRules: true,
          registry: options.registry,
        })
        : economicsBaselineLoaded
      const economicsBaselineBp = economicsBaselineLoaded.blueprints.find((b) => b.id === archId)
      const baseBp = baseLoaded.blueprints.find((b) => b.id === archId)
      const validClauseIds = new Set((baseBp?.clauseRules ?? []).map((c) => c.id))

      if (payload.workflows === undefined) {
        const priorWf = safeParsePriorRecord(priorFiles['workflows.override.json'])
        if (priorWf !== null) {
          const priorRes = validateWorkflowsPayload(archId, {}, baseBp, baseLoaded, priorWf)
          if (!priorRes.ok) return { ok: false, code: 'VALIDATION_FAILED', message: priorRes.message }
        }
      }

      const writes = new Map<string, string | null>()
      if (payload.economics !== undefined) {
        if (payload.economics === null) {
          writes.set('economics.override.json', null)
        } else {
          const res = validateEconomicsPayload(
            archId,
            payload.economics,
            safeParsePriorRecord(priorFiles['economics.override.json']),
            economicsBaselineBp?.thresholds ?? economicsBaselineBp?.defaultThresholds ?? {},
          )
          if (!res.ok) return { ok: false, code: 'VALIDATION_FAILED', message: res.message }
          writes.set('economics.override.json', nonEmptyOverrideJsonOrNull(res.json))
        }
      }
      if (payload.experience !== undefined) {
        if (payload.experience === null) {
          writes.set('experience.override.json', null)
        } else {
          const res = validateExperiencePayload(
            archId,
            payload.experience,
            validClauseIds,
            safeParsePriorRecord(priorFiles['experience.override.json']),
          )
          if (!res.ok) return { ok: false, code: 'VALIDATION_FAILED', message: res.message }
          writes.set('experience.override.json', nonEmptyOverrideJsonOrNull(res.json))
        }
      }
      if (payload.workflows !== undefined) {
        if (payload.workflows === null) {
          writes.set('workflows.override.json', null)
        } else {
          const res = validateWorkflowsPayload(
            archId,
            payload.workflows,
            baseBp,
            baseLoaded,
            safeParsePriorRecord(priorFiles['workflows.override.json']),
          )
          if (!res.ok) return { ok: false, code: 'VALIDATION_FAILED', message: res.message }
          writes.set('workflows.override.json', nonEmptyOverrideJsonOrNull(res.json))
        }
      }
      if (writes.size === 0) {
        return { ok: false, code: 'EMPTY_SAVE', message: '未提供可保存的配置变更' }
      }

      const dirCheck = await ensureSafeDir(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
      if (!dirCheck.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: dirCheck.message }

      const snapshot = await pushHistorySnapshot(dataDir, slug, 'save', priorFiles)
      let savedFiles: string[]
      try {
        savedFiles = await applyFileBatchAtomically(dirCheck.realRoot, dirCheck.absDir, writes, priorFiles, options.renameFile)
      } catch (err) {
        if (!(err instanceof AggregateError)) {
          await discardHistorySnapshot(snapshot).catch(() => {
            // Best-effort cleanup after a rolled-back save; keep the original error.
          })
        }
        throw err
      }

      const histMap = await getArchetypeOverrideHistory(dataDir)
      return {
        ok: true,
        message: '规矩已保存并立即生效',
        archetypeId: archId,
        savedFiles,
        history: histMap[archId],
      }
    } catch (err) {
      if (err instanceof SymlinkRejectedError) {
        return { ok: false, code: 'SYMLINK_REJECTED', message: err.message }
      }
      throw err
    }
  })
}

export async function resetArchetypeOverride(
  dataDir: string,
  payload: unknown,
  options: { readonly registry?: ArchetypeRegistryLike; readonly renameFile?: (oldPath: string, newPath: string) => Promise<void> } = {},
): Promise<SaveOverrideResult> {
  if (!isPlainRecord(payload) || hasForbiddenDeepKey(payload)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: '请求格式无效' }
  }
  const rawArchId = typeof payload.archetypeId === 'string' ? payload.archetypeId.trim() : ''
  if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, rawArchId)) {
    return { ok: false, code: 'UNKNOWN_ARCHETYPE', message: '未知的生意类型' }
  }
  if (payload.mode !== 'undo' && payload.mode !== 'reset') {
    return { ok: false, code: 'INVALID_MODE', message: '操作模式仅支持 undo 或 reset' }
  }
  const archId = rawArchId as DealArchetypeId
  const slug = ARCHETYPE_DIR_SLUGS[archId]
  const mode = payload.mode

  return withSlugLock(dataDir, slug, async () => {
    try {
      const dirCheck = await assertNoSymlinkChain(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
      if (!dirCheck.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: dirCheck.message }

      if (mode === 'undo') {
        const histCheck = await assertNoSymlinkChain(dataDir, join(OVERLAY_HISTORY_REL, slug))
        if (!histCheck.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: histCheck.message }
        const snaps = await listHistoryFiles(histCheck.absDir)
        if (snaps.length === 0) {
          return { ok: false, code: 'NO_HISTORY', message: '没有可撤销的历史保存记录' }
        }
        const latestSnapName = snaps[snaps.length - 1]
        const snapAbs = await confineToDirectory(histCheck.absDir, latestSnapName)
        const snapLst = await lstat(snapAbs)
        if (snapLst.isSymbolicLink() || !snapLst.isFile()) {
          return { ok: false, code: 'SYMLINK_REJECTED', message: '历史快照是符号链接或非普通文件，已拒绝回退' }
        }
        const snapReal = await realpathInside(histCheck.realRoot, snapAbs)
        let parsed: SnapshotRecord
        try {
          parsed = JSON.parse(await readFile(snapReal, 'utf8')) as SnapshotRecord
        } catch {
          return { ok: false, code: 'CORRUPT_HISTORY', message: '历史记录已损坏，未执行回退' }
        }
        if (!parsed || !isPlainRecord(parsed.files) || hasForbiddenDeepKey(parsed)) {
          return { ok: false, code: 'CORRUPT_HISTORY', message: '历史记录已损坏，未执行回退' }
        }
        if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== OVERRIDE_SCHEMA_VERSION) {
          return { ok: false, code: 'CORRUPT_HISTORY', message: '历史记录 schemaVersion 不受支持，未执行回退' }
        }

        const economicsBaselineLoaded = await loadArchetypeBlueprints(dataDir, {
          skipLayer1: true,
          includeLegacyRules: true,
        })
        const baseLoaded = options.registry
          ? await loadArchetypeBlueprints(dataDir, {
            skipLayer1: true,
            includeLegacyRules: true,
            registry: options.registry,
          })
          : economicsBaselineLoaded
        const economicsBaselineBp = economicsBaselineLoaded.blueprints.find((b) => b.id === archId)
        const baseBp = baseLoaded.blueprints.find((b) => b.id === archId)
        const validClauseIds = new Set((baseBp?.clauseRules ?? []).map((c) => c.id))
        const restoreWrites = new Map<string, string | null>()

        for (const fileName of OVERRIDE_FILENAMES) {
          const content = parsed.files[fileName]
          if (content === null || content === undefined) {
            restoreWrites.set(fileName, null)
            continue
          }
          if (typeof content !== 'string') {
            return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照字段非法，未执行回退' }
          }
          let fileObj: unknown
          try {
            fileObj = JSON.parse(content)
          } catch {
            return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照 JSON 损坏，未执行回退' }
          }
          if (!isPlainRecord(fileObj) || hasForbiddenDeepKey(fileObj)) {
            return { ok: false, code: 'CORRUPT_HISTORY', message: '历史快照未通过安全校验，未执行回退' }
          }
          if (fileName === 'economics.override.json') {
            const v = validateEconomicsPayload(
              archId,
              fileObj,
              null,
              economicsBaselineBp?.thresholds ?? economicsBaselineBp?.defaultThresholds ?? {},
            )
            if (!v.ok) return { ok: false, code: 'CORRUPT_HISTORY', message: `历史快照未通过安全校验：${v.message}` }
            restoreWrites.set(fileName, nonEmptyOverrideJsonOrNull(v.json))
          } else if (fileName === 'experience.override.json') {
            const v = validateExperiencePayload(archId, fileObj, validClauseIds, null)
            if (!v.ok) return { ok: false, code: 'CORRUPT_HISTORY', message: `历史快照未通过安全校验：${v.message}` }
            restoreWrites.set(fileName, nonEmptyOverrideJsonOrNull(v.json))
          } else {
            const v = validateWorkflowsPayload(archId, fileObj, baseBp, baseLoaded, null)
            if (!v.ok) return { ok: false, code: 'CORRUPT_HISTORY', message: `历史快照未通过安全校验：${v.message}` }
            restoreWrites.set(fileName, nonEmptyOverrideJsonOrNull(v.json))
          }
        }

        const priorFiles = await readCurrentOverrideFiles(dirCheck.realRoot, dirCheck.absDir)
        const ensured = await ensureSafeDir(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
        if (!ensured.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: ensured.message }
        await applyFileBatchAtomically(ensured.realRoot, ensured.absDir, restoreWrites, priorFiles, options.renameFile)
        await rm(snapReal, { force: true })
        const histMap = await getArchetypeOverrideHistory(dataDir)
        return {
          ok: true,
          message: '已撤销上次保存并恢复上一版规矩',
          archetypeId: archId,
          history: histMap[archId],
        }
      }

      const priorFiles = await readCurrentOverrideFiles(dirCheck.realRoot, dirCheck.absDir)
      const hadAny = Object.values(priorFiles).some((v) => typeof v === 'string')
      if (hadAny) {
        const ensured = await ensureSafeDir(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
        if (!ensured.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: ensured.message }
        const snapshot = await pushHistorySnapshot(dataDir, slug, 'reset', priorFiles)
        const clears = new Map<string, string | null>(OVERRIDE_FILENAMES.map((f) => [f, null]))
        try {
          await applyFileBatchAtomically(ensured.realRoot, ensured.absDir, clears, priorFiles, options.renameFile)
        } catch (err) {
          if (!(err instanceof AggregateError)) {
            await discardHistorySnapshot(snapshot).catch(() => {
              // Best-effort cleanup after a rolled-back reset; keep the original error.
            })
          }
          throw err
        }
      }
      const histMap = await getArchetypeOverrideHistory(dataDir)
      return {
        ok: true,
        message: hadAny ? '已恢复出厂默认规矩（可随时点撤销找回）' : '当前已是出厂默认规矩',
        archetypeId: archId,
        history: histMap[archId],
      }
    } catch (err) {
      if (err instanceof SymlinkRejectedError) {
        return { ok: false, code: 'SYMLINK_REJECTED', message: err.message }
      }
      throw err
    }
  })
}
