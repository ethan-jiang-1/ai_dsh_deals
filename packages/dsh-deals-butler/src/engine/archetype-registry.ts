/**
 * Host-side Layer 2 companion Bundle registry (`ctx.dealsArchetypes`).
 *
 * Strictly trusted admin-installed Bundles only (Hard Constraint 9). Layer 1
 * `<dataDir>/定制叠加/archetypes/` remains pure-data `*.override.json`.
 *
 * Every custom pure-BigInt kernel registered here MUST pass the fail-closed
 * `finalizeDealEvaluation()` 4/4 accounting conservation gate plus the
 * `能接 ⇒ 无必谈条款` check against Layer 0 example deals before activation.
 */
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadLayer0ExampleDeals } from './blueprint-loader.ts'
import {
  ARCHETYPE_DIR_SLUGS,
  ARCHETYPE_THRESHOLD_LIMITS,
  MAX_OVERRIDE_BYTES,
  SLUG_TO_ARCHETYPE_ID,
  assertValidEvaluationResult,
  isPlainRecord,
  sanitizeShortLabel,
  validateClauseRule,
  validateCostAdjuster,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type ExampleDealSpec,
  type WorkflowExecutorKind,
  type WorkflowSpec,
  type WorkflowStageId,
} from './declarative-eval.ts'
import {
  DEAL_ARCHETYPE_IDS,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealEvaluationResult,
  type DealLeverPatch,
} from './deal-economics-core.ts'
import { isPathInside } from './safe-path.ts'

export type CustomDealKernel = (
  input: DealAnalyzeInput,
  patch: DealLeverPatch,
  overlay?: DealBlueprintOverlay,
) => DealEvaluationResult

export interface Layer2ArchetypeOverride {
  readonly thresholds?: Readonly<Record<string, number>>
  readonly costAdjusters?: readonly DeclarativeCostAdjuster[]
  readonly disabledClauses?: readonly string[]
  readonly customClauses?: readonly DeclarativeClauseRule[]
  readonly attachWorkflows?: readonly string[]
  readonly detachWorkflows?: readonly string[]
  readonly skillMarkdown?: string
}

export interface Layer2CompanionRegistration {
  readonly id: string
  readonly label?: string
  readonly archetypesDir?: string
  readonly overrides?: Partial<Record<DealArchetypeId, Layer2ArchetypeOverride>>
  readonly workflows?: readonly WorkflowSpec[]
  readonly kernels?: Partial<Record<DealArchetypeId, CustomDealKernel>>
}

export interface RegisteredCompanionSummary {
  readonly id: string
  readonly label: string
  readonly archetypes: readonly DealArchetypeId[]
  readonly workflows: readonly string[]
  readonly kernels: readonly DealArchetypeId[]
}

export interface Layer2RegistryEntrySnapshot {
  readonly id: string
  readonly label: string
  readonly overrides: ReadonlyMap<DealArchetypeId, Layer2ArchetypeOverride>
  readonly workflows: readonly WorkflowSpec[]
  readonly warnings: readonly string[]
}

export interface Layer2RegistrySnapshot {
  readonly version: number
  readonly entries: readonly Layer2RegistryEntrySnapshot[]
  readonly activeKernels: ReadonlyMap<DealArchetypeId, { readonly registrationId: string; readonly kernel: CustomDealKernel }>
  readonly warnings: readonly string[]
}

export interface DealsArchetypeRegistry {
  readonly version: number
  register(registration: Layer2CompanionRegistration): () => void
  list(): readonly RegisteredCompanionSummary[]
  getWarnings(): readonly string[]
  getKernel(archetypeId: DealArchetypeId): { readonly registrationId: string; readonly kernel: CustomDealKernel } | undefined
  getSignatureDigest(): string
  getSnapshot(): Layer2RegistrySnapshot
  subscribe(listener: () => void): () => void
}

const MAX_SKILL_OVERRIDE_BYTES = 64 * 1024
const SAFE_BUNDLE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const ALLOWED_L2_FILES = new Set([
  'economics.override.json',
  'experience.override.json',
  'workflows.override.json',
  'SKILL.override.md',
])
const VALID_STAGES: ReadonlySet<string> = new Set([
  'intake-clarify',
  'pre-analyze',
  'analyze-review',
  'post-verdict',
  'cadence-followup',
])
const VALID_EXECUTORS: ReadonlySet<string> = new Set([
  'guided-sop',
  'host-pipeline',
  'dsh-workflow',
  'schedule-template',
])

function asTrimmedStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim())
}

function isArchetypeId(value: string): value is DealArchetypeId {
  return (DEAL_ARCHETYPE_IDS as readonly string[]).includes(value)
}

function readContainedRegularFile(realBase: string, targetPath: string, maxBytes: number, label: string): string {
  const lst = lstatSync(targetPath)
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw new Error(`Layer 2 文件必须是非符号链接的普通文件：${label}`)
  }
  const realFile = realpathSync(targetPath)
  if (!isPathInside(realBase, realFile)) {
    throw new Error(`Layer 2 文件路径越界：${label}`)
  }
  const info = statSync(realFile)
  if (!info.isFile() || info.size > maxBytes) {
    throw new Error(`Layer 2 文件大小超限或非普通文件：${label}`)
  }
  return readFileSync(realFile, 'utf8')
}

interface ParsedOverrideResult {
  readonly thresholds: Record<string, number>
  readonly costAdjusters: DeclarativeCostAdjuster[]
  readonly disabledClauses: string[]
  readonly customClauses: DeclarativeClauseRule[]
  readonly attachWorkflows: string[]
  readonly detachWorkflows: string[]
  skillMarkdown?: string
}

function emptyParsedOverride(): ParsedOverrideResult {
  return {
    thresholds: {},
    costAdjusters: [],
    disabledClauses: [],
    customClauses: [],
    attachWorkflows: [],
    detachWorkflows: [],
  }
}

function mergeOverrideInto(
  target: ParsedOverrideResult,
  archId: DealArchetypeId,
  source: Layer2ArchetypeOverride,
  label: string,
  warnings: string[],
): void {
  const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
  if (source.thresholds) {
    for (const [k, v] of Object.entries(source.thresholds)) {
      const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
      if (!lim) {
        warnings.push(`${label}: 未知阈值键 ${sanitizeShortLabel(k, 40)}，已忽略`)
        continue
      }
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) {
        warnings.push(`${label}: 阈值 ${sanitizeShortLabel(k, 40)} 越界，已忽略`)
        continue
      }
      target.thresholds[k] = v
    }
  }
  if (source.costAdjusters) {
    for (const rawAdj of source.costAdjusters) {
      const res = validateCostAdjuster(rawAdj, label)
      if (res.warning) warnings.push(res.warning)
      if (res.value) {
        const idx = target.costAdjusters.findIndex((a) => a.id === res.value!.id)
        if (idx >= 0) target.costAdjusters[idx] = res.value
        else target.costAdjusters.push(res.value)
      }
    }
  }
  if (source.disabledClauses) {
    for (const rawId of source.disabledClauses) {
      if (typeof rawId !== 'string') continue
      const cleaned = rawId.trim()
      if (cleaned && !target.disabledClauses.includes(cleaned)) target.disabledClauses.push(cleaned)
    }
  }
  if (source.customClauses) {
    for (const rawClause of source.customClauses) {
      const res = validateClauseRule(rawClause, label, 'company-config')
      if (res.warning) warnings.push(res.warning)
      if (res.value) {
        const idx = target.customClauses.findIndex((c) => c.id === res.value!.id)
        if (idx >= 0) target.customClauses[idx] = res.value
        else target.customClauses.push(res.value)
      }
    }
  }
  if (source.attachWorkflows) {
    for (const id of source.attachWorkflows) {
      const cleaned = id.trim()
      if (cleaned && !target.attachWorkflows.includes(cleaned)) target.attachWorkflows.push(cleaned)
    }
  }
  if (source.detachWorkflows) {
    for (const id of source.detachWorkflows) {
      const cleaned = id.trim()
      if (cleaned && !target.detachWorkflows.includes(cleaned)) target.detachWorkflows.push(cleaned)
    }
  }
  if (typeof source.skillMarkdown === 'string') {
    if (Buffer.byteLength(source.skillMarkdown, 'utf8') > MAX_SKILL_OVERRIDE_BYTES) {
      warnings.push(`${label}: SKILL.override.md 超过 64 KiB 上限，已拒绝`)
    } else if (source.skillMarkdown.trim() !== '') {
      target.skillMarkdown = source.skillMarkdown
    }
  }
}

function loadL2WorkflowsFromDir(
  realBase: string,
  sharedDir: string,
  wfRoot: string,
  regId: string,
  warnings: string[],
): WorkflowSpec[] {
  try {
    const sharedStat = lstatSync(sharedDir)
    if (sharedStat.isSymbolicLink() || !sharedStat.isDirectory()) {
      warnings.push(`Layer 2 (${regId}): _shared 不是普通目录，已拒绝`)
      return []
    }
    const realShared = realpathSync(sharedDir)
    if (!isPathInside(realBase, realShared)) {
      warnings.push(`Layer 2 (${regId}): _shared 越界，已拒绝`)
      return []
    }
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
    if (code !== 'ENOENT') warnings.push(`Layer 2 (${regId}): 读取 _shared 失败`)
    return []
  }
  let rootStat
  try {
    rootStat = lstatSync(wfRoot)
  } catch {
    return []
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    warnings.push(`Layer 2 (${regId}): _shared/workflows 不是普通目录，已拒绝`)
    return []
  }
  const realWfRoot = realpathSync(wfRoot)
  if (!isPathInside(realBase, realWfRoot)) {
    warnings.push(`Layer 2 (${regId}): _shared/workflows 越界，已拒绝`)
    return []
  }
  const out: WorkflowSpec[] = []
  for (const name of readdirSync(realWfRoot).sort()) {
    const wfDir = join(realWfRoot, name)
    let dirStat
    try {
      dirStat = lstatSync(wfDir)
    } catch {
      continue
    }
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      warnings.push(`Layer 2 (${regId}): 工作流目录 ${sanitizeShortLabel(name, 48)} 非普通目录，已跳过`)
      continue
    }
    const realWfDir = realpathSync(wfDir)
    if (!isPathInside(realBase, realWfDir)) {
      warnings.push(`Layer 2 (${regId}): 工作流目录越界，已拒绝`)
      continue
    }
    const wfJsonPath = join(realWfDir, 'workflow.json')
    try {
      const parsed: unknown = JSON.parse(
        readContainedRegularFile(realBase, wfJsonPath, MAX_OVERRIDE_BYTES, `${regId}/${name}/workflow.json`),
      )
      if (!isPlainRecord(parsed)) continue
      const id = typeof parsed.id === 'string' ? parsed.id.trim() : ''
      const title = typeof parsed.title === 'string' ? sanitizeShortLabel(parsed.title, 80) : ''
      const stage = typeof parsed.stage === 'string' && VALID_STAGES.has(parsed.stage)
        ? (parsed.stage as WorkflowStageId)
        : null
      const executor = typeof parsed.executor === 'string' && VALID_EXECUTORS.has(parsed.executor)
        ? (parsed.executor as WorkflowExecutorKind)
        : null
      if (!id || !SAFE_BUNDLE_ID_RE.test(id) || !title || stage === null || executor === null) {
        warnings.push(`Layer 2 (${regId}): workflow.json 缺少合法必填字段`)
        continue
      }
      let skillMarkdown: string | undefined
      const skillPath = join(realWfDir, 'SKILL.md')
      try {
        skillMarkdown = readContainedRegularFile(realBase, skillPath, MAX_SKILL_OVERRIDE_BYTES, `${regId}/${name}/SKILL.md`)
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
        if (code !== 'ENOENT') {
          warnings.push(`Layer 2 (${regId}): 工作流 ${sanitizeShortLabel(name, 48)}/SKILL.md 被拒载：${error instanceof Error ? error.message : String(error)}`)
        }
        skillMarkdown = undefined
      }
      const applicable = asTrimmedStrings(parsed.applicableArchetypes).filter(isArchetypeId)
      out.push({
        id,
        title,
        stage,
        executor,
        summary: typeof parsed.summary === 'string' ? sanitizeShortLabel(parsed.summary, 200) : title,
        ...(typeof parsed.slashTrigger === 'string' ? { slashTrigger: parsed.slashTrigger.trim() } : {}),
        needsPresetAuth: parsed.needsPresetAuth === true,
        readonlyGuarantee: typeof parsed.readonlyGuarantee === 'string' ? sanitizeShortLabel(parsed.readonlyGuarantee, 120) : '只读',
        inputContract: typeof parsed.inputContract === 'string' ? parsed.inputContract : '{}',
        outputContract: typeof parsed.outputContract === 'string' ? parsed.outputContract : '{}',
        steps: asTrimmedStrings(parsed.steps),
        applicableArchetypes: applicable,
        ...(typeof parsed.scheduleRrule === 'string' ? { scheduleRrule: parsed.scheduleRrule } : {}),
        ...(parsed.requiredApproval === true ? { requiredApproval: true } : {}),
        ...(skillMarkdown !== undefined ? { skillMarkdown } : {}),
        origin: 'company-config',
      })
    } catch (error) {
      warnings.push(`Layer 2 (${regId}): 读取工作流 ${sanitizeShortLabel(name, 48)} 失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return out
}

function loadL2ArchetypesDir(
  archetypesDir: string,
  regId: string,
  overrides: Map<DealArchetypeId, ParsedOverrideResult>,
  workflows: WorkflowSpec[],
  warnings: string[],
): void {
  const dirLst = lstatSync(archetypesDir)
  if (dirLst.isSymbolicLink() || !dirLst.isDirectory()) {
    throw new Error(`Layer 2 (${regId}) archetypesDir 必须是非符号链接的普通目录`)
  }
  const realBase = realpathSync(archetypesDir)

  const sharedDir = join(realBase, '_shared')
  const sharedWfDir = join(sharedDir, 'workflows')
  for (const wf of loadL2WorkflowsFromDir(realBase, sharedDir, sharedWfDir, regId, warnings)) {
    if (!workflows.some((existing) => existing.id === wf.id)) workflows.push(wf)
  }

  for (const slug of readdirSync(realBase).sort()) {
    if (slug === '_shared') continue
    const archId = SLUG_TO_ARCHETYPE_ID.get(slug)
    if (!archId) continue
    const slugDir = join(realBase, slug)
    let sLst
    try {
      sLst = lstatSync(slugDir)
    } catch {
      continue
    }
    if (sLst.isSymbolicLink() || !sLst.isDirectory()) {
      warnings.push(`Layer 2 (${regId}): ${slug} 不是普通目录，已跳过`)
      continue
    }
    const realSlugDir = realpathSync(slugDir)
    if (!isPathInside(realBase, realSlugDir)) {
      throw new Error(`Layer 2 (${regId}) 目录路径越界：${slug}`)
    }
    const target = overrides.get(archId) ?? emptyParsedOverride()
    overrides.set(archId, target)

    for (const fileName of readdirSync(realSlugDir).sort()) {
      if (!ALLOWED_L2_FILES.has(fileName)) {
        warnings.push(`Layer 2 (${regId}): ${slug}/${sanitizeShortLabel(fileName, 48)} 不在伴生白名单内，已忽略`)
        continue
      }
      const label = `Layer 2 (${regId}) ${slug}/${fileName}`
      const filePath = join(realSlugDir, fileName)
      try {
        if (fileName === 'SKILL.override.md') {
          const text = readContainedRegularFile(realBase, filePath, MAX_SKILL_OVERRIDE_BYTES, label)
          mergeOverrideInto(target, archId, { skillMarkdown: text }, label, warnings)
          continue
        }
        const parsed: unknown = JSON.parse(readContainedRegularFile(realBase, filePath, MAX_OVERRIDE_BYTES, label))
        if (!isPlainRecord(parsed)) {
          warnings.push(`${label}: 顶层必须是 JSON 对象，已忽略`)
          continue
        }
        if (parsed.archetypeId !== undefined && parsed.archetypeId !== archId) {
          warnings.push(`${label}: archetypeId 与目录 ${slug} 不一致，已忽略`)
          continue
        }
        if (fileName === 'economics.override.json') {
          mergeOverrideInto(target, archId, {
            ...(isPlainRecord(parsed.thresholds) ? { thresholds: parsed.thresholds as Readonly<Record<string, number>> } : {}),
            ...(Array.isArray(parsed.costAdjusters) ? { costAdjusters: parsed.costAdjusters as readonly DeclarativeCostAdjuster[] } : {}),
          }, label, warnings)
        } else if (fileName === 'experience.override.json') {
          mergeOverrideInto(target, archId, {
            ...(Array.isArray(parsed.disabledClauses) ? { disabledClauses: asTrimmedStrings(parsed.disabledClauses) } : {}),
            ...(Array.isArray(parsed.customClauses) ? { customClauses: parsed.customClauses as readonly DeclarativeClauseRule[] } : {}),
          }, label, warnings)
        } else if (fileName === 'workflows.override.json') {
          mergeOverrideInto(target, archId, {
            attachWorkflows: asTrimmedStrings(parsed.attach),
            detachWorkflows: asTrimmedStrings(parsed.detach),
          }, label, warnings)
        }
      } catch (error) {
        warnings.push(`${label}: 加载失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
}

export function validateCustomKernel(
  archetypeId: DealArchetypeId,
  kernel: CustomDealKernel,
  exampleDeals: readonly ExampleDealSpec[] = loadLayer0ExampleDeals(archetypeId),
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (typeof kernel !== 'function') {
    return { ok: false, reason: 'kernel must be a function' }
  }
  if (exampleDeals.length === 0) {
    return { ok: false, reason: 'no Layer 0 example deals available for verification' }
  }
  for (const ex of exampleDeals) {
    let raw: unknown
    try {
      raw = kernel(ex.sampleDeal, {}, undefined)
    } catch (error) {
      return { ok: false, reason: `kernel threw on ${ex.dealId}: ${error instanceof Error ? error.message : String(error)}` }
    }
    try {
      assertValidEvaluationResult(archetypeId, raw, `kernel(${ex.dealId})`)
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) }
    }
  }
  return { ok: true }
}

interface StoredEntry {
  readonly id: string
  readonly label: string
  readonly overrides: ReadonlyMap<DealArchetypeId, Layer2ArchetypeOverride>
  readonly workflows: readonly WorkflowSpec[]
  readonly kernels: ReadonlyMap<DealArchetypeId, CustomDealKernel>
  readonly warnings: readonly string[]
}

export function createArchetypeRegistry(options: { readonly onWarn?: (message: string) => void } = {}): DealsArchetypeRegistry {
  let version = 0
  const entries = new Map<string, StoredEntry>()
  const listeners = new Set<() => void>()

  const warn = (msg: string) => {
    try {
      options.onWarn?.(msg)
    } catch {
      // Never break registration if logger callback throws.
    }
  }

  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Isolate listener failures.
      }
    }
  }

  const getActiveKernels = (): Map<DealArchetypeId, { readonly registrationId: string; readonly kernel: CustomDealKernel }> => {
    const out = new Map<DealArchetypeId, { readonly registrationId: string; readonly kernel: CustomDealKernel }>()
    for (const entry of entries.values()) {
      for (const [archId, kernel] of entry.kernels.entries()) {
        out.set(archId, { registrationId: entry.id, kernel })
      }
    }
    return out
  }

  return {
    get version() {
      return version
    },
    register(registration: Layer2CompanionRegistration): () => void {
      if (!registration || typeof registration !== 'object') {
        throw new Error('Layer 2 companion registration must be an object')
      }
      const regId = typeof registration.id === 'string' ? registration.id.trim() : ''
      if (!SAFE_BUNDLE_ID_RE.test(regId)) {
        throw new Error('Layer 2 companion registration id is invalid')
      }
      if (entries.has(regId)) {
        throw new Error(`Layer 2 伴生包 ${regId} 已注册，拒绝重复挂载`)
      }

      const warnings: string[] = []
      const parsedOverrides = new Map<DealArchetypeId, ParsedOverrideResult>()
      const workflows: WorkflowSpec[] = []

      if (typeof registration.archetypesDir === 'string' && registration.archetypesDir.trim() !== '') {
        loadL2ArchetypesDir(registration.archetypesDir.trim(), regId, parsedOverrides, workflows, warnings)
      }

      if (registration.workflows) {
        for (const wf of registration.workflows) {
          if (!wf || typeof wf !== 'object' || typeof wf.id !== 'string' || !SAFE_BUNDLE_ID_RE.test(wf.id)) {
            warnings.push(`Layer 2 (${regId}): 非法工作流 id，已忽略`)
            continue
          }
          if (!VALID_STAGES.has(wf.stage) || !VALID_EXECUTORS.has(wf.executor)) {
            warnings.push(`Layer 2 (${regId}): 工作流 ${wf.id} stage/executor 非法，已忽略`)
            continue
          }
          const title = typeof wf.title === 'string' ? sanitizeShortLabel(wf.title, 80) : wf.id
          if (!title) {
            warnings.push(`Layer 2 (${regId}): 工作流 ${wf.id} title 为空，已忽略`)
            continue
          }
          if (typeof wf.skillMarkdown === 'string' && Buffer.byteLength(wf.skillMarkdown, 'utf8') > MAX_SKILL_OVERRIDE_BYTES) {
            warnings.push(`Layer 2 (${regId}): 工作流 ${wf.id} SKILL.md 超过 64 KiB 上限，已拒绝`)
            continue
          }
          const normalized: WorkflowSpec = {
            ...wf,
            title,
            summary: typeof wf.summary === 'string' ? sanitizeShortLabel(wf.summary, 200) : title,
            readonlyGuarantee: typeof wf.readonlyGuarantee === 'string' ? sanitizeShortLabel(wf.readonlyGuarantee, 120) : '只读',
            steps: asTrimmedStrings(wf.steps).map((s) => sanitizeShortLabel(s, 140)).filter(Boolean),
            applicableArchetypes: asTrimmedStrings(wf.applicableArchetypes).filter(isArchetypeId),
            origin: 'company-config',
          }
          const idx = workflows.findIndex((existing) => existing.id === normalized.id)
          if (idx >= 0) workflows[idx] = normalized
          else workflows.push(normalized)
        }
      }

      if (registration.overrides) {
        for (const [rawArchId, ov] of Object.entries(registration.overrides)) {
          if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, rawArchId) || !ov) continue
          const archId = rawArchId as DealArchetypeId
          const target = parsedOverrides.get(archId) ?? emptyParsedOverride()
          parsedOverrides.set(archId, target)
          mergeOverrideInto(target, archId, ov, `Layer 2 (${regId}) ${archId}`, warnings)
        }
      }

      const validatedKernels = new Map<DealArchetypeId, CustomDealKernel>()
      if (registration.kernels) {
        for (const [rawArchId, kernel] of Object.entries(registration.kernels)) {
          if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, rawArchId) || typeof kernel !== 'function') continue
          const archId = rawArchId as DealArchetypeId
          const check = validateCustomKernel(archId, kernel)
          if (!check.ok) {
            warnings.push(`Layer 2 (${regId}): 自定义算子 ${archId} 未通过守恒自检，已拒载并回退默认（${sanitizeShortLabel(check.reason, 160)}）`)
            continue
          }
          validatedKernels.set(archId, kernel)
        }
      }

      const frozenOverrides = new Map<DealArchetypeId, Layer2ArchetypeOverride>()
      for (const [archId, ov] of parsedOverrides.entries()) {
        frozenOverrides.set(archId, {
          ...(Object.keys(ov.thresholds).length > 0 ? { thresholds: { ...ov.thresholds } } : {}),
          ...(ov.costAdjusters.length > 0 ? { costAdjusters: ov.costAdjusters.map((a) => ({ ...a })) } : {}),
          ...(ov.disabledClauses.length > 0 ? { disabledClauses: [...ov.disabledClauses] } : {}),
          ...(ov.customClauses.length > 0 ? { customClauses: ov.customClauses.map((c) => ({ ...c })) } : {}),
          ...(ov.attachWorkflows.length > 0 ? { attachWorkflows: [...ov.attachWorkflows] } : {}),
          ...(ov.detachWorkflows.length > 0 ? { detachWorkflows: [...ov.detachWorkflows] } : {}),
          ...(ov.skillMarkdown !== undefined ? { skillMarkdown: ov.skillMarkdown } : {}),
        })
      }

      const stored: StoredEntry = {
        id: regId,
        label: typeof registration.label === 'string' && registration.label.trim() !== ''
          ? sanitizeShortLabel(registration.label, 80)
          : regId,
        overrides: frozenOverrides,
        workflows,
        kernels: validatedKernels,
        warnings,
      }
      entries.set(regId, stored)
      version += 1
      for (const w of warnings) warn(w)
      notify()

      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        entries.delete(regId)
        version += 1
        notify()
      }
    },
    list(): readonly RegisteredCompanionSummary[] {
      return [...entries.values()].map((entry) => ({
        id: entry.id,
        label: entry.label,
        archetypes: [...entry.overrides.keys()],
        workflows: entry.workflows.map((w) => w.id),
        kernels: [...entry.kernels.keys()],
      }))
    },
    getWarnings(): readonly string[] {
      const all: string[] = []
      for (const entry of entries.values()) all.push(...entry.warnings)
      return all
    },
    getKernel(archetypeId: DealArchetypeId) {
      return getActiveKernels().get(archetypeId)
    },
    getSignatureDigest(): string {
      if (entries.size === 0) return ''
      const sorted = [...entries.values()].sort((a, b) => a.id.localeCompare(b.id))
      const hash = createHash('sha256')
      for (const entry of sorted) {
        const overridesObj: Record<string, Layer2ArchetypeOverride> = {}
        for (const [archId, ov] of [...entry.overrides.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
          overridesObj[archId] = ov
        }
        hash.update(JSON.stringify({
          id: entry.id,
          overrides: overridesObj,
          workflows: entry.workflows.map((w) => ({ id: w.id, stage: w.stage, executor: w.executor, title: w.title })),
          kernels: [...entry.kernels.keys()].sort(),
        }))
        hash.update('\n')
      }
      return hash.digest('hex').slice(0, 16)
    },
    getSnapshot(): Layer2RegistrySnapshot {
      const allWarnings: string[] = []
      const snapshotEntries: Layer2RegistryEntrySnapshot[] = []
      for (const entry of entries.values()) {
        allWarnings.push(...entry.warnings)
        snapshotEntries.push({
          id: entry.id,
          label: entry.label,
          overrides: entry.overrides,
          workflows: [...entry.workflows],
          warnings: [...entry.warnings],
        })
      }
      return {
        version,
        entries: snapshotEntries,
        activeKernels: getActiveKernels(),
        warnings: allWarnings,
      }
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
