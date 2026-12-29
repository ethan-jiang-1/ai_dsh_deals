/**
 * Host-side Layer 2 companion Bundle registry consolidated inside
 * `engine/policy/lib/`, reusing canonical role/workflow loaders, prototype-key
 * sanitization, and workflow override merging from `blueprint-fs.ts` and
 * `types-and-aliases.ts`.
 */
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  DEAL_ARCHETYPE_IDS,
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealEvaluationResult,
  type DealLeverPatch,
} from '../../deal-economics-core.ts'
import { assertNonSymlinkDirSync, isPathInside, realpathInsideSync } from '../../safe-path.ts'
import { redactErrorText } from '../../schema-boundary.ts'
import type { WorkflowOverrideEntry } from '../../workflow/contract.ts'
import { buildWorkflowSummaryProjection } from '../../workflow/override.ts'
import { validateMultiRoleWorkflowSpec } from '../../workflow/waves.ts'
import { loadLayer0ExampleDeals, loadSharedRolesFromDirSync, loadWorkflowDirSync, readSafeContainedFileSync } from './blueprint-fs.ts'
import type { ArchetypeRegistryLike, Layer2ArchetypeOverride } from './blueprint-merge.ts'
import {
  ARCHETYPE_DIR_SLUGS,
  ARCHETYPE_THRESHOLD_LIMITS,
  FORBIDDEN_DICT_KEYS,
  MAX_OVERRIDE_BYTES,
  MAX_SKILL_OVERRIDE_BYTES,
  SAFE_POLICY_ID_RE,
  SLUG_TO_ARCHETYPE_ID,
  VALID_EXECUTORS,
  VALID_STAGES,
  asTrimmedStrings,
  assertValidEvaluationResult,
  hasForbiddenDeepKey,
  isPlainRecord,
  mergeWorkflowOverrideEntry,
  sanitizeShortLabel,
  validateClauseRule,
  validateCostAdjuster,
  validateThresholdOrdering,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type ExampleDealSpec,
  type WorkflowSpec,
} from './types-and-aliases.ts'

export type CustomDealKernel = (
  input: DealAnalyzeInput,
  patch: DealLeverPatch,
  overlay?: DealBlueprintOverlay,
) => DealEvaluationResult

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

export interface DealsArchetypeRegistry extends ArchetypeRegistryLike {
  readonly version: number
  register(registration: Layer2CompanionRegistration): () => void
  list(): readonly RegisteredCompanionSummary[]
  getWarnings(): readonly string[]
  getKernel(archetypeId: DealArchetypeId): { readonly registrationId: string; readonly kernel: CustomDealKernel } | undefined
  evaluateBaseDeal(input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay): DealEvaluationResult
  getSignatureDigest(): string
  getSnapshot(): Layer2RegistrySnapshot
  subscribe(listener: () => void): () => void
}

const ALLOWED_L2_FILES = new Set([
  'economics.override.json',
  'experience.override.json',
  'workflows.override.json',
  'SKILL.override.md',
])

function isArchetypeId(value: string): value is DealArchetypeId {
  return (DEAL_ARCHETYPE_IDS as readonly string[]).includes(value)
}

interface ParsedOverrideResult {
  readonly thresholds: Record<string, number>
  readonly costAdjusters: DeclarativeCostAdjuster[]
  readonly disabledClauses: string[]
  readonly customClauses: DeclarativeClauseRule[]
  readonly attachWorkflows: string[]
  readonly detachWorkflows: string[]
  readonly workflowOverrides: Record<string, WorkflowOverrideEntry>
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
    workflowOverrides: Object.create(null) as Record<string, WorkflowOverrideEntry>,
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
    const prevThresholds = { ...target.thresholds }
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
    const orderErr = validateThresholdOrdering(target.thresholds)
    if (orderErr) {
      for (const k of Object.keys(target.thresholds)) delete target.thresholds[k]
      Object.assign(target.thresholds, prevThresholds)
      warnings.push(`${label}: ${orderErr}，已拒绝阈值覆盖`)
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
  if (source.workflowOverrides && isPlainRecord(source.workflowOverrides)) {
    for (const [rawWfId, rawEntry] of Object.entries(source.workflowOverrides)) {
      const wfId = rawWfId.trim()
      if (!SAFE_POLICY_ID_RE.test(wfId) || FORBIDDEN_DICT_KEYS.has(wfId) || !isPlainRecord(rawEntry)) {
        warnings.push(`${label}: 非法 workflowOverrides 条目 ${sanitizeShortLabel(rawWfId, 48)}，已忽略`)
        continue
      }
      target.workflowOverrides[wfId] = mergeWorkflowOverrideEntry(
        Object.hasOwn(target.workflowOverrides, wfId) ? target.workflowOverrides[wfId] : undefined,
        rawEntry as WorkflowOverrideEntry,
      )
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

function loadL2SharedFromDir(
  realBase: string,
  sharedDir: string,
  wfRoot: string,
  regId: string,
  warnings: string[],
): { readonly sharedRoles: Map<string, string>; readonly workflows: WorkflowSpec[] } {
  if (!isPathInside(realBase, sharedDir)) {
    warnings.push(`Layer 2 (${regId}): _shared 越界，已拒绝`)
    return { sharedRoles: new Map(), workflows: [] }
  }
  try {
    const sharedStat = lstatSync(sharedDir)
    if (sharedStat.isSymbolicLink() || !sharedStat.isDirectory()) {
      warnings.push(`Layer 2 (${regId}): _shared 不是普通目录，已拒绝`)
      return { sharedRoles: new Map(), workflows: [] }
    }
    realpathInsideSync(realBase, sharedDir)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes('允许目录之外')) {
      warnings.push(`Layer 2 (${regId}): _shared 越界，已拒绝`)
      return { sharedRoles: new Map(), workflows: [] }
    }
    const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
    if (code !== 'ENOENT') warnings.push(`Layer 2 (${regId}): 读取 _shared 失败`)
    return { sharedRoles: new Map(), workflows: [] }
  }
  const sharedRoles = loadSharedRolesFromDirSync(realBase, join(sharedDir, 'roles'), `Layer 2 (${regId}):`, warnings)
  const workflows = loadWorkflowDirSync(realBase, wfRoot, sharedRoles, warnings, {
    origin: 'company-config',
    labelPrefix: `Layer 2 (${regId}):`,
    maxSkillBytes: MAX_SKILL_OVERRIDE_BYTES,
    requireSafeId: true,
    strictSymlinkDirs: true,
  })
  return { sharedRoles, workflows }
}

function loadL2ArchetypesDir(
  archetypesDir: string,
  regId: string,
  overrides: Map<DealArchetypeId, ParsedOverrideResult>,
  workflows: WorkflowSpec[],
  warnings: string[],
): void {
  const realBase = assertNonSymlinkDirSync(archetypesDir, `Layer 2 (${regId}) archetypesDir 必须是非符号链接的普通目录`)
  const sharedDir = join(realBase, '_shared')
  const sharedLoaded = loadL2SharedFromDir(realBase, sharedDir, join(sharedDir, 'workflows'), regId, warnings)
  for (const wf of sharedLoaded.workflows) {
    if (!workflows.some((existing) => existing.id === wf.id)) workflows.push(wf)
  }

  for (const slug of readdirSync(realBase).sort()) {
    if (slug === '_shared') continue
    const archId = SLUG_TO_ARCHETYPE_ID.get(slug)
    if (!archId) continue
    const slugDir = join(realBase, slug)
    if (!isPathInside(realBase, slugDir)) {
      throw new Error(`Layer 2 (${regId}) 目录路径越界：${slug}`)
    }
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
    let realSlugDir: string
    try {
      realSlugDir = realpathInsideSync(realBase, slugDir)
    } catch {
      throw new Error(`Layer 2 (${regId}) 目录路径越界：${slug}`)
    }
    const target = overrides.get(archId) ?? emptyParsedOverride()
    overrides.set(archId, target)

    for (const fileName of readdirSync(realSlugDir).sort()) {
      if (fileName === 'workflows') {
        const localWfs = loadWorkflowDirSync(realBase, join(realSlugDir, 'workflows'), sharedLoaded.sharedRoles, warnings, {
          origin: 'company-config',
          labelPrefix: `Layer 2 (${regId}):`,
          maxSkillBytes: MAX_SKILL_OVERRIDE_BYTES,
          requireSafeId: true,
          strictSymlinkDirs: true,
        })
        for (const wf of localWfs) {
          if (!workflows.some((existing) => existing.id === wf.id)) workflows.push(wf)
        }
        continue
      }
      if (!ALLOWED_L2_FILES.has(fileName)) {
        warnings.push(`Layer 2 (${regId}): ${slug}/${sanitizeShortLabel(fileName, 48)} 不在伴生白名单内，已忽略`)
        continue
      }
      const label = `Layer 2 (${regId}) ${slug}/${fileName}`
      const filePath = join(realSlugDir, fileName)
      try {
        if (fileName === 'SKILL.override.md') {
          const text = readSafeContainedFileSync(realBase, filePath, MAX_SKILL_OVERRIDE_BYTES)
          if (text !== null) mergeOverrideInto(target, archId, { skillMarkdown: text }, label, warnings)
          continue
        }
        const rawText = readSafeContainedFileSync(realBase, filePath, MAX_OVERRIDE_BYTES)
        if (rawText === null) continue
        const parsed: unknown = JSON.parse(rawText)
        if (!isPlainRecord(parsed) || hasForbiddenDeepKey(parsed)) {
          warnings.push(`${label}: 顶层必须是安全的 JSON 对象（拒绝原型键或过深嵌套），已忽略`)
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
            ...(isPlainRecord(parsed.workflowOverrides)
              ? { workflowOverrides: parsed.workflowOverrides as Readonly<Record<string, WorkflowOverrideEntry>> }
              : {}),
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
      return { ok: false, reason: `kernel threw on ${sanitizeShortLabel(ex.dealId, 64)}: ${redactErrorText(error instanceof Error ? error.message : String(error))}` }
    }
    try {
      assertValidEvaluationResult(archetypeId, raw, `kernel(${sanitizeShortLabel(ex.dealId, 64)})`)
    } catch (error) {
      return { ok: false, reason: redactErrorText(error instanceof Error ? error.message : String(error)) }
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

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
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
      if (!SAFE_POLICY_ID_RE.test(regId)) {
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
          if (!wf || typeof wf !== 'object' || typeof wf.id !== 'string' || !SAFE_POLICY_ID_RE.test(wf.id)) {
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
          let v2ForStore: WorkflowSpec['v2']
          let v2SummaryForStore: WorkflowSpec['v2Summary']
          if (wf.v2 !== undefined) {
            const v2Res = validateMultiRoleWorkflowSpec(wf.v2)
            if (!v2Res.ok) {
              warnings.push(`Layer 2 (${regId}): 编程式 v2 工作流 ${sanitizeShortLabel(wf.id, 48)} 校验失败：${v2Res.issues.slice(0, 2).map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
              continue
            }
            v2ForStore = wf.v2
            v2SummaryForStore = buildWorkflowSummaryProjection(wf.v2)
          }
          const normalized: WorkflowSpec = {
            ...wf,
            title,
            summary: typeof wf.summary === 'string' ? sanitizeShortLabel(wf.summary, 200) : title,
            readonlyGuarantee: typeof wf.readonlyGuarantee === 'string' ? sanitizeShortLabel(wf.readonlyGuarantee, 120) : '只读',
            steps: asTrimmedStrings(wf.steps).map((s) => sanitizeShortLabel(s, 140)).filter(Boolean),
            applicableArchetypes: asTrimmedStrings(wf.applicableArchetypes).filter(isArchetypeId),
            origin: 'company-config',
            ...(v2ForStore !== undefined ? { v2: v2ForStore, v2Summary: v2SummaryForStore } : {}),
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
          ...(Object.keys(ov.workflowOverrides).length > 0 ? { workflowOverrides: { ...ov.workflowOverrides } } : {}),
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
    evaluateBaseDeal(input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay) {
      return evaluateDealEconomics(input, patch, overlay)
    },
    getSignatureDigest(): string {
      if (entries.size === 0) return ''
      const sorted = [...entries.values()].sort((a, b) => a.id.localeCompare(b.id))
      const hash = createHash('sha256')
      for (const entry of sorted) {
        const overridesMap = new Map<string, Layer2ArchetypeOverride>()
        for (const [archId, ov] of [...entry.overrides.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
          overridesMap.set(archId, ov)
        }
        const overridesObj: Record<string, Layer2ArchetypeOverride> = Object.fromEntries(overridesMap)
        hash.update(stableStringify({
          id: entry.id,
          overrides: overridesObj,
          workflows: entry.workflows,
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
