/**
 * Owner-only Backstage Charter Studio override persistence & rollback store.
 *
 * Security invariants:
 * - Strictly confined to `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`
 *   and bounded backup history under `<dataDir>/定制叠加/.history/<slug>/` (max 10 snapshots).
 * - Never exposed as an AI/LLM tool; only reachable from owner-authenticated,
 *   same-origin CSRF-checked Host POST routes.
 * - Reuses the REAL `ARCHETYPE_DIR_SLUGS`, `ARCHETYPE_THRESHOLD_LIMITS`,
 *   `validateCostAdjuster`, `validateClauseRule`, and `applyWorkflowOverride`
 *   validators (zero shadow schema); fails closed on symlinks, non-whitelisted
 *   keys/filenames, cross-archetype overrides, out-of-range or inverted thresholds,
 *   and ANY attempt to disable core v2 workflows or relax `invariant` locks.
 * - Surgical Layer-1 merge preserves untouched `costAdjusters`, `customClauses`,
 *   and workflow override fields; per-slug serialization + staged temp-write +
 *   rename + validated undo prevent lost history and partial/tampered restores.
 */
import { randomBytes } from 'node:crypto'
import { mkdir, lstat, readdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { DealArchetypeId } from './deal-economics-core.ts'
import { ARCHETYPE_DIR_SLUGS, ARCHETYPE_THRESHOLD_LIMITS, isPlainRecord, validateClauseRule, validateCostAdjuster } from './policy/values.ts'
import { type DealArchetypeBlueprintRecord } from './policy/types.ts'
import { loadArchetypeBlueprints, hasSymlinkSegmentSync } from './policy/loader.ts'
type LoadedArchetypes = Awaited<ReturnType<typeof loadArchetypeBlueprints>>
import type { DealsArchetypeRegistry } from './archetype-registry.ts'
import { assertPathInside, confineRootDir, confineToDirectory, isPathInside, realpathInside, type ConfinedPath } from './safe-path.ts'
import { createNullProtoDict, redactErrorText } from './schema-boundary.ts'
import { applyWorkflowOverride } from './workflow/override.ts'
import { type WorkflowOverrideEntry } from './workflow/index.ts'

export const OVERRIDE_HISTORY_LIMIT = 10
export const MAX_STUDIO_OVERRIDE_FILE_BYTES = 5 * 1024 * 1024
const MAX_HISTORY_SNAPSHOT_BYTES = MAX_STUDIO_OVERRIDE_FILE_BYTES * 8

const OVERLAY_DIR_NAME = '定制叠加'
const OVERLAY_ARCHETYPES_REL = join(OVERLAY_DIR_NAME, 'archetypes')
const OVERLAY_HISTORY_REL = join(OVERLAY_DIR_NAME, '.history')
const OVERRIDE_FILENAMES = ['economics.override.json', 'experience.override.json', 'workflows.override.json'] as const
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const ALLOWED_WF_OVERRIDE_KEYS = new Set([
  'enabled',
  'humanApprovalBeforeStart',
  'humanApprovalBeforeEscalation',
  'stepOverrides',
])
const ALLOWED_STEP_OVERRIDE_KEYS = new Set(['enabled', 'maxRetries', 'extraEntryChecks', 'extraExitChecks', 'disabledCheckIds', 'checkOverrides'])
const ALLOWED_CHECK_OVERRIDE_KEYS = new Set(['enabled', 'onFail', 'severity', 'params'])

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
  await prev.catch(() => {})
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

export const OVERRIDE_SCHEMA_VERSION = 1 as const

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

function hasForbiddenDeepKey(raw: unknown, depth = 0): boolean {
  if (raw === null || typeof raw !== 'object') return false
  if (depth > 10) return true
  if (Array.isArray(raw)) return raw.some((item) => hasForbiddenDeepKey(item, depth + 1))
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) return true
    if (hasForbiddenDeepKey(v, depth + 1)) return true
  }
  return false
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
    let cur = realRoot as string
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i]
      cur = join(cur, part)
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
    const realFile = await realpathInside(realRoot, targetPath)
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
    await unlink(tmpPath).catch(() => {})
    throw err
  }
}

async function applyFileBatchAtomically(
  realRoot: ConfinedPath,
  dirPath: ConfinedPath,
  writes: ReadonlyMap<string, string | null>,
): Promise<string[]> {
  // Phase 1: preflight every target path before touching disk
  const targetPaths = new Map<string, ConfinedPath>()
  for (const [fileName, content] of writes.entries()) {
    if (content !== null && Buffer.byteLength(content, 'utf8') > MAX_STUDIO_OVERRIDE_FILE_BYTES) {
      throw new Error('配置文件超过 5 MiB 安全上限')
    }
    targetPaths.set(fileName, await assertTargetFileSafe(realRoot, dirPath, fileName))
  }
  // Phase 2: stage all temporary files first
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
    for (const s of staged) await unlink(assertPathInside(dirPath, s.tmpPath)).catch(() => {})
    throw err
  }
  // Phase 3: rename staged files and unlink cleared files
  const savedFiles: string[] = []
  for (const s of staged) {
    await rename(assertPathInside(dirPath, s.tmpPath), assertPathInside(realRoot, s.targetPath))
    savedFiles.push(s.fileName)
  }
  for (const [fileName, content] of writes.entries()) {
    if (content === null) {
      await safeUnlinkOverride(realRoot, targetPaths.get(fileName)!)
    }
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
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        out[name] = null
      } else {
        throw err
      }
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

async function pushHistorySnapshot(dataDir: string, slug: string, reason: 'save' | 'reset', files: Record<string, string | null>): Promise<void> {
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
      await rm(oldestPath, { force: true })
    }
  }
}

export async function getArchetypeOverrideHistory(
  dataDir: string,
): Promise<Partial<Record<DealArchetypeId, ArchetypeOverrideHistorySummary>>> {
  const out: Partial<Record<DealArchetypeId, ArchetypeOverrideHistorySummary>> = createNullProtoDict()
  const entries = Object.entries(ARCHETYPE_DIR_SLUGS) as Array<[DealArchetypeId, string]>
  for (const [archId, slug] of entries) {
    let hasOverrides = false
    const archCheck = await assertNoSymlinkChain(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
    if (archCheck.ok) {
      for (const f of OVERRIDE_FILENAMES) {
        try {
          const target = await confineToDirectory(archCheck.absDir, f)
          const lst = await lstat(target)
          if (!lst.isSymbolicLink() && lst.isFile()) {
            hasOverrides = true
            break
          }
        } catch {
          // ignore ENOENT
        }
      }
    }
    let historyCount = 0
    let lastSavedAt: string | null = null
    const histCheck = await assertNoSymlinkChain(dataDir, join(OVERLAY_HISTORY_REL, slug))
    if (histCheck.ok) {
      const snaps = await listHistoryFiles(histCheck.absDir)
      historyCount = snaps.length
      if (snaps.length > 0) {
        try {
          const snapAbs = await confineToDirectory(histCheck.absDir, snaps[snaps.length - 1])
          const sLst = await lstat(snapAbs)
          if (!sLst.isSymbolicLink() && sLst.isFile() && sLst.size <= MAX_HISTORY_SNAPSHOT_BYTES) {
            const snapReal = await realpathInside(histCheck.realRoot, snapAbs)
            const latestRaw = await readFile(snapReal, 'utf8')
            const parsed = JSON.parse(latestRaw) as { savedAt?: unknown }
            if (typeof parsed?.savedAt === 'string') lastSavedAt = parsed.savedAt
          }
        } catch {
          lastSavedAt = null
        }
      }
    }
    out[archId] = {
      hasOverrides,
      canUndo: historyCount > 0,
      historyCount,
      lastSavedAt,
    }
  }
  return out
}

function validateThresholdOrdering(merged: Readonly<Record<string, number>>): string | null {
  if (
    typeof merged.floorMarginBps === 'number'
    && typeof merged.targetMarginBps === 'number'
    && merged.floorMarginBps > merged.targetMarginBps
  ) {
    return '底线毛利率不能高于目标毛利率'
  }
  if (
    typeof merged.floorNetMarginBps === 'number'
    && typeof merged.targetNetMarginBps === 'number'
    && merged.floorNetMarginBps > merged.targetNetMarginBps
  ) {
    return '净利率底线不能高于净利率目标'
  }
  if (
    typeof merged.targetPaybackMonthsTenths === 'number'
    && typeof merged.maxPaybackMonthsTenths === 'number'
    && merged.targetPaybackMonthsTenths > merged.maxPaybackMonthsTenths
  ) {
    return '目标回本周期不能高于上限回本周期'
  }
  return null
}

function nonEmptyOverrideJsonOrNull(json: string): string | null {
  const parsed = JSON.parse(json) as Record<string, unknown>
  const payloadKeys = Object.keys(parsed).filter((k) => k !== 'archetypeId' && k !== 'schemaVersion')
  return payloadKeys.length > 0 ? json : null
}

function validateOptionalSchemaVersion(raw: Record<string, unknown>, label: string): string | null {
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== OVERRIDE_SCHEMA_VERSION) {
    return `${label} 的 schemaVersion 不受支持（仅支持 ${OVERRIDE_SCHEMA_VERSION}）`
  }
  return null
}

function validateEconomicsPayload(
  archId: DealArchetypeId,
  raw: unknown,
  prior: Record<string, unknown> | null,
  // Effective pre-Layer-1 baseline when a key is omitted from economics.override.json (Layer 0 + legacy 规则.json; never Layer 2).
  pruneBaseline: Readonly<Record<string, number>>,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'economics 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'economics')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'thresholds', 'costAdjusters'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'economics 包含未允许的字段' }
  }
  const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  // Merge thresholds surgically onto existing Layer-1 thresholds when present
  const mergedTh: Record<string, number> = createNullProtoDict()
  if (prior && isPlainRecord(prior.thresholds)) {
    for (const [k, v] of Object.entries(prior.thresholds)) {
      const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
      if (lim && typeof v === 'number' && Number.isSafeInteger(v) && v >= lim.min && v <= lim.max) {
        mergedTh[k] = v
      }
    }
  }
  if (raw.thresholds !== undefined) {
    if (!isPlainRecord(raw.thresholds)) return { ok: false, message: 'thresholds 必须是对象' }
    // Replace keys provided explicitly; preserve prior keys not mentioned (unless caller sets default value, which prunes it)
    for (const [k, v] of Object.entries(raw.thresholds)) {
      const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
      if (!lim) return { ok: false, message: '包含未知阈值键' }
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) {
        return { ok: false, message: '阈值超出允许的整数区间' }
      }
      if (v === pruneBaseline[k]) {
        delete mergedTh[k]
      } else {
        mergedTh[k] = v
      }
    }
  }
  const orderingErr = validateThresholdOrdering({ ...pruneBaseline, ...mergedTh })
  if (orderingErr) return { ok: false, message: orderingErr }
  if (Object.keys(mergedTh).length > 0) out.thresholds = mergedTh

  // Preserve prior Layer-1 costAdjusters when caller omits costAdjusters
  if (raw.costAdjusters !== undefined) {
    if (!Array.isArray(raw.costAdjusters)) return { ok: false, message: 'costAdjusters 必须是数组' }
    const cleanAdj = []
    for (const item of raw.costAdjusters) {
      const res = validateCostAdjuster(item, 'studio-save')
      if (res.warning || !res.value) return { ok: false, message: res.warning ?? 'costAdjuster 校验未通过' }
      cleanAdj.push(res.value)
    }
    if (cleanAdj.length > 0) out.costAdjusters = cleanAdj
  } else if (prior && Array.isArray(prior.costAdjusters) && prior.costAdjusters.length > 0) {
    const cleanAdj = []
    for (const item of prior.costAdjusters) {
      const res = validateCostAdjuster(item, 'studio-preserve')
      if (!res.warning && res.value) cleanAdj.push(res.value)
    }
    if (cleanAdj.length > 0) out.costAdjusters = cleanAdj
  }

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_STUDIO_OVERRIDE_FILE_BYTES) {
    return { ok: false, message: 'economics 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
}

function validateExperiencePayload(
  archId: DealArchetypeId,
  raw: unknown,
  validClauseIds: ReadonlySet<string>,
  prior: Record<string, unknown> | null,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'experience 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'experience')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'disabledClauses', 'customClauses'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'experience 包含未允许的字段' }
  }
  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  if (raw.disabledClauses !== undefined) {
    if (!Array.isArray(raw.disabledClauses)) return { ok: false, message: 'disabledClauses 必须是数组' }
    const cleanDisabled: string[] = []
    for (const item of raw.disabledClauses) {
      if (typeof item !== 'string' || !SAFE_ID_RE.test(item.trim())) {
        return { ok: false, message: 'disabledClauses 含非法条款 ID' }
      }
      const id = item.trim()
      if (!validClauseIds.has(id)) return { ok: false, message: 'disabledClauses 引用了不存在的条款' }
      if (!cleanDisabled.includes(id)) cleanDisabled.push(id)
    }
    if (cleanDisabled.length > 0) out.disabledClauses = cleanDisabled
  } else if (prior && Array.isArray(prior.disabledClauses)) {
    const preserved = prior.disabledClauses
      .filter((x): x is string => typeof x === 'string' && validClauseIds.has(x.trim()))
      .map((x) => x.trim())
    if (preserved.length > 0) out.disabledClauses = [...new Set(preserved)]
  }

  if (raw.customClauses !== undefined) {
    if (!Array.isArray(raw.customClauses)) return { ok: false, message: 'customClauses 必须是数组' }
    const cleanClauses = []
    for (const item of raw.customClauses) {
      const res = validateClauseRule(item, 'studio-save', 'company-config')
      if (res.warning || !res.value) return { ok: false, message: res.warning ?? 'customClause 校验未通过' }
      cleanClauses.push(res.value)
    }
    if (cleanClauses.length > 0) out.customClauses = cleanClauses
  } else if (prior && Array.isArray(prior.customClauses) && prior.customClauses.length > 0) {
    const cleanClauses = []
    for (const item of prior.customClauses) {
      const res = validateClauseRule(item, 'studio-preserve', 'company-config')
      if (!res.warning && res.value) cleanClauses.push(res.value)
    }
    if (cleanClauses.length > 0) out.customClauses = cleanClauses
  }

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_STUDIO_OVERRIDE_FILE_BYTES) {
    return { ok: false, message: 'experience 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
}

function validateAndMergeWorkflowEntry(
  wfSpec: NonNullable<LoadedArchetypes['workflows'][number]['v2']>,
  rawEntry: Record<string, unknown>,
  priorEntry: Record<string, unknown> | null,
): { readonly ok: true; readonly entry: WorkflowOverrideEntry | null } | { readonly ok: false; readonly message: string } {
  for (const k of Object.keys(rawEntry)) {
    if (!ALLOWED_WF_OVERRIDE_KEYS.has(k)) {
      return { ok: false, message: `workflowOverrides 包含未允许的字段：${redactErrorText(k)}` }
    }
  }
  if (rawEntry.enabled === false) {
    return { ok: false, message: '不允许停用核心多角色核查流程' }
  }
  const merged: Record<string, unknown> = createNullProtoDict()
  if (priorEntry) {
    for (const [k, v] of Object.entries(priorEntry)) {
      if (ALLOWED_WF_OVERRIDE_KEYS.has(k) && k !== 'stepOverrides') merged[k] = v
    }
  }
  if (merged.enabled === false) {
    return { ok: false, message: '已有的 workflowOverrides 不允许停用核心多角色核查流程，请先撤销该手写覆盖' }
  }
  if (rawEntry.enabled !== undefined) {
    if (typeof rawEntry.enabled !== 'boolean') return { ok: false, message: 'enabled 必须是布尔值' }
    if (rawEntry.enabled === false) return { ok: false, message: '不允许停用核心多角色核查流程' }
    merged.enabled = rawEntry.enabled
  }
  if (rawEntry.humanApprovalBeforeStart !== undefined) {
    if (typeof rawEntry.humanApprovalBeforeStart !== 'boolean') return { ok: false, message: 'humanApprovalBeforeStart 必须是布尔值' }
    merged.humanApprovalBeforeStart = rawEntry.humanApprovalBeforeStart
  }
  if (rawEntry.humanApprovalBeforeEscalation !== undefined) {
    if (typeof rawEntry.humanApprovalBeforeEscalation !== 'boolean') return { ok: false, message: 'humanApprovalBeforeEscalation 必须是布尔值' }
    merged.humanApprovalBeforeEscalation = rawEntry.humanApprovalBeforeEscalation
  }

  const stepMap = new Map(wfSpec.steps.map((s) => [s.stepId, s]))
  const mergedStepOverrides: Record<string, Record<string, unknown>> = createNullProtoDict()
  if (priorEntry && isPlainRecord(priorEntry.stepOverrides)) {
    for (const [sid, sVal] of Object.entries(priorEntry.stepOverrides)) {
      if (stepMap.has(sid) && isPlainRecord(sVal)) {
        const clone: Record<string, unknown> = { ...sVal }
        if (isPlainRecord(sVal.checkOverrides)) {
          clone.checkOverrides = { ...sVal.checkOverrides }
        }
        mergedStepOverrides[sid] = clone
      }
    }
  }

  if (rawEntry.stepOverrides !== undefined) {
    if (!isPlainRecord(rawEntry.stepOverrides)) return { ok: false, message: 'stepOverrides 必须是对象' }
    for (const [stepId, rawStepOv] of Object.entries(rawEntry.stepOverrides)) {
      const stepSpec = stepMap.get(stepId)
      if (!stepSpec || !isPlainRecord(rawStepOv)) {
        return { ok: false, message: `stepOverrides 引用了不存在的步骤：${stepId}` }
      }
      for (const sk of Object.keys(rawStepOv)) {
        if (!ALLOWED_STEP_OVERRIDE_KEYS.has(sk)) {
          return { ok: false, message: `stepOverrides 包含未允许的字段：${sk}` }
        }
      }
      const nextStepOv = createNullProtoDict<unknown>()
      const priorStepOv = mergedStepOverrides[stepId]
      if (priorStepOv) {
        for (const [pk, pv] of Object.entries(priorStepOv)) {
          if (!FORBIDDEN_KEYS.has(pk)) nextStepOv[pk] = pv
        }
      }
      if (rawStepOv.enabled !== undefined) {
        if (typeof rawStepOv.enabled !== 'boolean') return { ok: false, message: 'step enabled 必须是布尔值' }
        nextStepOv.enabled = rawStepOv.enabled
      }
      if (rawStepOv.maxRetries !== undefined) {
        if (typeof rawStepOv.maxRetries !== 'number' || !Number.isSafeInteger(rawStepOv.maxRetries) || rawStepOv.maxRetries < 0 || rawStepOv.maxRetries > 1) {
          return { ok: false, message: 'step maxRetries 必须是 0..1 的整数' }
        }
        nextStepOv.maxRetries = rawStepOv.maxRetries
      }
      for (const extraKey of ['extraEntryChecks', 'extraExitChecks'] as const) {
        if (rawStepOv[extraKey] !== undefined) {
          if (!Array.isArray(rawStepOv[extraKey])) return { ok: false, message: `${extraKey} 必须是数组` }
          nextStepOv[extraKey] = rawStepOv[extraKey]
        }
      }
      if (rawStepOv.disabledCheckIds !== undefined) {
        if (!Array.isArray(rawStepOv.disabledCheckIds) || !rawStepOv.disabledCheckIds.every((v) => typeof v === 'string')) {
          return { ok: false, message: 'disabledCheckIds 必须是字符串数组' }
        }
        nextStepOv.disabledCheckIds = rawStepOv.disabledCheckIds
      }
      const baseChecks = new Map<string, { readonly onFail: string; readonly severity: string }>()
      for (const chk of [...stepSpec.entryGate.checks, ...stepSpec.exitGate.checks]) {
        baseChecks.set(chk.id, { onFail: chk.onFail, severity: chk.severity })
      }
          const nextCheckOvs = createNullProtoDict<unknown>()
          if (isPlainRecord(nextStepOv.checkOverrides)) {
            for (const [ck, cv] of Object.entries(nextStepOv.checkOverrides)) {
              if (!FORBIDDEN_KEYS.has(ck)) nextCheckOvs[ck] = cv
            }
          }

      if (rawStepOv.checkOverrides !== undefined) {
        if (!isPlainRecord(rawStepOv.checkOverrides)) return { ok: false, message: 'checkOverrides 必须是对象' }
        for (const [checkId, rawChkOv] of Object.entries(rawStepOv.checkOverrides)) {
          const baseChk = baseChecks.get(checkId)
          if (!baseChk || !isPlainRecord(rawChkOv)) {
            return { ok: false, message: `checkOverrides 引用了不存在的核查项：${checkId}` }
          }
          for (const ck of Object.keys(rawChkOv)) {
            if (!ALLOWED_CHECK_OVERRIDE_KEYS.has(ck)) {
              return { ok: false, message: `checkOverrides 包含未允许的字段：${ck}` }
            }
          }
          const priorChk = isPlainRecord(nextCheckOvs[checkId]) ? nextCheckOvs[checkId] as Record<string, unknown> : {}
          const mergedChk: Record<string, unknown> = { ...priorChk }
          if (rawChkOv.enabled !== undefined) {
            if (typeof rawChkOv.enabled !== 'boolean') return { ok: false, message: 'checkOverrides.enabled 必须是布尔值' }
            mergedChk.enabled = rawChkOv.enabled
          }
          if (rawChkOv.onFail !== undefined) mergedChk.onFail = rawChkOv.onFail
          if (rawChkOv.severity !== undefined) {
            if (rawChkOv.severity !== 'blocker' && rawChkOv.severity !== 'warn') {
              return { ok: false, message: 'checkOverrides.severity 必须是 blocker 或 warn' }
            }
            mergedChk.severity = rawChkOv.severity
          }
          if (rawChkOv.params !== undefined) {
            if (!isPlainRecord(rawChkOv.params)) return { ok: false, message: 'checkOverrides.params 必须是对象' }
            mergedChk.params = rawChkOv.params
          }
          // Validate the MERGED override against real applyWorkflowOverride BEFORE deciding whether to prune back to default
          const probe = applyWorkflowOverride(wfSpec, {
            stepOverrides: { [stepId]: { checkOverrides: { [checkId]: mergedChk as Record<string, never> } } },
          })
          if (probe.warnings.length > 0) {
            return { ok: false, message: `硬底线保护拦截：${probe.warnings[0]}` }
          }
          // Per-field default pruning: only the field restored to its base value is dropped; sibling tightenings stay.
          const pruned: Record<string, unknown> = { ...mergedChk }
          if (pruned.enabled === true) delete pruned.enabled
          if (pruned.onFail === baseChk.onFail) delete pruned.onFail
          if (pruned.severity === baseChk.severity) delete pruned.severity
          if (Object.keys(pruned).length === 0) {
            delete nextCheckOvs[checkId]
          } else {
            nextCheckOvs[checkId] = pruned
          }
        }
      }

      if (Object.keys(nextCheckOvs).length > 0) nextStepOv.checkOverrides = nextCheckOvs
      else delete nextStepOv.checkOverrides

      if (Object.keys(nextStepOv).length > 0) mergedStepOverrides[stepId] = nextStepOv
      else delete mergedStepOverrides[stepId]
    }
  }

  if (Object.keys(mergedStepOverrides).length > 0) {
    merged.stepOverrides = mergedStepOverrides
  }
  if (Object.keys(merged).length === 0) {
    return { ok: true, entry: null }
  }
  const applied = applyWorkflowOverride(wfSpec, merged as WorkflowOverrideEntry)
  if (applied.warnings.length > 0) {
    return { ok: false, message: `硬底线保护拦截：${applied.warnings[0]}` }
  }
  return { ok: true, entry: merged as WorkflowOverrideEntry }
}

function validateWorkflowsPayload(
  archId: DealArchetypeId,
  raw: unknown,
  baseBp: DealArchetypeBlueprintRecord | undefined,
  baseLoaded: LoadedArchetypes,
  prior: Record<string, unknown> | null,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'workflows 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'workflows')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'attach', 'detach', 'workflowOverrides'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'workflows 包含未允许的字段' }
  }
  const wfById = new Map(baseLoaded.workflows.map((w) => [w.id, w]))
  const defaultWfSet = new Set(baseBp?.defaultWorkflowIds ?? [])
  const belongsToArchetype = (wfId: string): boolean => {
    const wf = wfById.get(wfId)
    if (!wf) return false
    return defaultWfSet.has(wfId) || wf.applicableArchetypes.includes(archId)
  }

  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  // detach: preserve prior unless explicitly provided; forbid detaching default v2 analyze-review workflows
  const rawDetach = raw.detach !== undefined ? raw.detach : prior?.detach
  if (rawDetach !== undefined) {
    if (!Array.isArray(rawDetach)) return { ok: false, message: 'detach 必须是数组' }
    const detach: string[] = []
    for (const item of rawDetach) {
      if (typeof item !== 'string' || !SAFE_ID_RE.test(item.trim())) return { ok: false, message: 'detach 含非法工作流 ID' }
      const id = item.trim()
      const wf = wfById.get(id)
      if (!wf || !belongsToArchetype(id)) {
        return { ok: false, message: `detach 引用了不属于本生意的流程：${id}` }
      }
      if (wf.v2 && defaultWfSet.has(id) && wf.stage === 'analyze-review') {
        return { ok: false, message: '不允许解绑本生意的核心多角色核查流程' }
      }
      if (!detach.includes(id)) detach.push(id)
    }
    if (detach.length > 0) out.detach = detach
  }

  // attach: preserve prior unless explicitly provided; enforce archetype applicability
  const rawAttach = raw.attach !== undefined ? raw.attach : prior?.attach
  if (rawAttach !== undefined) {
    if (!Array.isArray(rawAttach)) return { ok: false, message: 'attach 必须是数组' }
    const attach: string[] = []
    for (const item of rawAttach) {
      if (typeof item !== 'string' || !SAFE_ID_RE.test(item.trim()) || !wfById.has(item.trim())) {
        return { ok: false, message: 'attach 引用了未注册的工作流' }
      }
      const id = item.trim()
      if (!belongsToArchetype(id)) {
        return { ok: false, message: `attach 引用了不适用于本生意的流程：${id}` }
      }
      if (!attach.includes(id)) attach.push(id)
    }
    if (attach.length > 0) out.attach = attach
  }

  // workflowOverrides: merge per workflowId preserving untouched prior workflow entries
  const cleanOverrides: Record<string, WorkflowOverrideEntry> = createNullProtoDict()
  const priorWfOvs = prior && isPlainRecord(prior.workflowOverrides) ? prior.workflowOverrides : null
  if (priorWfOvs) {
    for (const [rawWfId, rawEntry] of Object.entries(priorWfOvs)) {
      const wfId = rawWfId.trim()
      const targetWf = wfById.get(wfId)
      if (targetWf?.v2 && belongsToArchetype(wfId) && isPlainRecord(rawEntry)) {
        // Revalidate prior hand-written entries through the same merger (no prior bypass for enabled:false/loosened invariants).
        const priorCheck = validateAndMergeWorkflowEntry(targetWf.v2, rawEntry, null)
        if (!priorCheck.ok) return priorCheck
        if (priorCheck.entry !== null) cleanOverrides[wfId] = priorCheck.entry
      }
    }
  }
  if (raw.workflowOverrides !== undefined) {
    if (!isPlainRecord(raw.workflowOverrides)) return { ok: false, message: 'workflowOverrides 必须是对象' }
    for (const [rawWfId, rawEntry] of Object.entries(raw.workflowOverrides)) {
      const wfId = rawWfId.trim()
      if (!SAFE_ID_RE.test(wfId) || FORBIDDEN_KEYS.has(wfId) || !isPlainRecord(rawEntry)) {
        return { ok: false, message: 'workflowOverrides 包含非法条目' }
      }
      const targetWf = wfById.get(wfId)
      if (!targetWf || !targetWf.v2) {
        return { ok: false, message: 'workflowOverrides 引用了不存在或非 v2 的工作流' }
      }
      if (!belongsToArchetype(wfId)) {
        return { ok: false, message: `不允许跨生意修改其他流派的工作流：${wfId}` }
      }
      const priorEntry = priorWfOvs && isPlainRecord(priorWfOvs[wfId]) ? priorWfOvs[wfId] : null
      const mergedRes = validateAndMergeWorkflowEntry(targetWf.v2, rawEntry, priorEntry)
      if (!mergedRes.ok) return mergedRes
      if (mergedRes.entry === null) {
        delete cleanOverrides[wfId]
      } else {
        cleanOverrides[wfId] = mergedRes.entry
      }
    }
  }
  if (Object.keys(cleanOverrides).length > 0) out.workflowOverrides = cleanOverrides

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_STUDIO_OVERRIDE_FILE_BYTES) {
    return { ok: false, message: 'workflows 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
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

export async function saveArchetypeOverride(
  dataDir: string,
  payload: unknown,
  options: { readonly registry?: DealsArchetypeRegistry } = {},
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

      // Read prior files first (rejects symlinked target files before writing anything)
      const priorFiles = await readCurrentOverrideFiles(targetCheck.realRoot, targetCheck.absDir)

      // Keep Layer 2 registry in `baseLoaded` for workflow/clause validation, while deriving
      // Layer-1 economics prune & ordering strictly from Layer 0 + legacy 规则.json (no Layer 2 leak).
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

      // Hand-written prior workflows.override.json is revalidated on every save, even when this
      // payload only touches economics/experience (no prior bypass for enabled:false / loosened locks).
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

      await pushHistorySnapshot(dataDir, slug, 'save', priorFiles)
      const savedFiles = await applyFileBatchAtomically(dirCheck.realRoot, dirCheck.absDir, writes)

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
  options: { readonly registry?: DealsArchetypeRegistry } = {},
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

        // Re-validate every file in the snapshot before touching any live file; keep economics
        // prune/ordering baseline strictly Layer 0 + legacy 规则.json (no Layer 2 leak).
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

        const ensured = await ensureSafeDir(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
        if (!ensured.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: ensured.message }
        await applyFileBatchAtomically(ensured.realRoot, ensured.absDir, restoreWrites)
        await rm(snapReal, { force: true })
        const histMap = await getArchetypeOverrideHistory(dataDir)
        return {
          ok: true,
          message: '已撤销上次保存并恢复上一版规矩',
          archetypeId: archId,
          history: histMap[archId],
        }
      }

      // mode === 'reset': inspect prior files first so symlinks are rejected loud
      const priorFiles = await readCurrentOverrideFiles(dirCheck.realRoot, dirCheck.absDir)
      const hadAny = Object.values(priorFiles).some((v) => typeof v === 'string')
      if (hadAny) {
        const ensured = await ensureSafeDir(dataDir, join(OVERLAY_ARCHETYPES_REL, slug))
        if (!ensured.ok) return { ok: false, code: 'SYMLINK_REJECTED', message: ensured.message }
        await pushHistorySnapshot(dataDir, slug, 'reset', priorFiles)
        const clears = new Map<string, string | null>(OVERRIDE_FILENAMES.map((f) => [f, null]))
        await applyFileBatchAtomically(ensured.realRoot, ensured.absDir, clears)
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
