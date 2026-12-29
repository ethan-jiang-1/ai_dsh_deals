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
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadLayer0ExampleDeals, type ArchetypeRegistryLike, type Layer2ArchetypeOverride } from './policy/loader.ts'
export type { Layer2ArchetypeOverride }
import { ARCHETYPE_DIR_SLUGS, ARCHETYPE_THRESHOLD_LIMITS, MAX_OVERRIDE_BYTES, SLUG_TO_ARCHETYPE_ID, assertValidEvaluationResult, isPlainRecord, sanitizeShortLabel, validateClauseRule, validateCostAdjuster } from './policy/values.ts'
import { type DeclarativeClauseRule, type DeclarativeCostAdjuster, type ExampleDealSpec, type WorkflowExecutorKind, type WorkflowSpec, type WorkflowStageId } from './policy/types.ts'
import {
  DEAL_ARCHETYPE_IDS,
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealEvaluationResult,
  type DealLeverPatch,
} from './deal-economics-core.ts'
import { MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES, WORKFLOW_V2_SCHEMA_VERSION, validateMultiRoleWorkflowSpec, isMultiRoleWorkflowSpec } from './workflow/waves.ts'
import { buildWorkflowSummaryProjection } from './workflow/override.ts'
import { type MultiRoleWorkflowSpec, type WorkflowOverrideEntry } from './workflow/index.ts'
import { assertNonSymlinkDirSync, isPathInside, realpathInsideSync } from './safe-path.ts'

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

const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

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
  if (!isPathInside(realBase, targetPath)) {
    throw new Error(`Layer 2 文件路径越界：${label}`)
  }
  const lst = lstatSync(targetPath)
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw new Error(`Layer 2 文件必须是非符号链接的普通文件：${label}`)
  }
  const realFile = realpathInsideSync(realBase, targetPath)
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

function sanitizeOverrideTree(raw: unknown, depth = 0): unknown {
  if (depth > 8 || raw === null || typeof raw !== 'object') return raw
  if (Array.isArray(raw)) return raw.map((item) => sanitizeOverrideTree(item, depth + 1))
  const out: Record<string, unknown> = Object.create(null)
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_RECORD_KEYS.has(k)) continue
    out[k] = sanitizeOverrideTree(v, depth + 1)
  }
  return out
}

function mergeWorkflowOverrideEntry(
  existing: WorkflowOverrideEntry | undefined,
  incoming: WorkflowOverrideEntry,
): WorkflowOverrideEntry {
  const cleanIncoming = sanitizeOverrideTree(incoming) as WorkflowOverrideEntry
  if (!existing) return cleanIncoming
  const mergedSteps: Record<string, NonNullable<WorkflowOverrideEntry['stepOverrides']>[string]> = Object.create(null)
  if (existing.stepOverrides) {
    for (const [k, v] of Object.entries(existing.stepOverrides)) {
      if (!FORBIDDEN_RECORD_KEYS.has(k)) mergedSteps[k] = v
    }
  }
  if (cleanIncoming.stepOverrides) {
    for (const [k, v] of Object.entries(cleanIncoming.stepOverrides)) {
      if (FORBIDDEN_RECORD_KEYS.has(k)) continue
      const prev = mergedSteps[k]
      if (!prev) {
        mergedSteps[k] = v
      } else {
        const mergedCheckOv: Record<string, NonNullable<typeof v.checkOverrides>[string]> = Object.create(null)
        if (prev.checkOverrides) {
          for (const [ck, cv] of Object.entries(prev.checkOverrides)) {
            if (!FORBIDDEN_RECORD_KEYS.has(ck)) mergedCheckOv[ck] = cv
          }
        }
        if (v.checkOverrides) {
          for (const [ck, cv] of Object.entries(v.checkOverrides)) {
            if (!FORBIDDEN_RECORD_KEYS.has(ck)) mergedCheckOv[ck] = cv
          }
        }
        const nextStep: Record<string, unknown> = Object.create(null)
        for (const [sk, sv] of Object.entries(prev)) {
          if (!FORBIDDEN_RECORD_KEYS.has(sk)) nextStep[sk] = sv
        }
        for (const [sk, sv] of Object.entries(v)) {
          if (!FORBIDDEN_RECORD_KEYS.has(sk)) nextStep[sk] = sv
        }
        if (prev.disabledCheckIds || v.disabledCheckIds) {
          nextStep.disabledCheckIds = [...new Set([...(prev.disabledCheckIds ?? []), ...(v.disabledCheckIds ?? [])])]
        }
        if (prev.extraEntryChecks || v.extraEntryChecks) {
          nextStep.extraEntryChecks = [...(prev.extraEntryChecks ?? []), ...(v.extraEntryChecks ?? [])]
        }
        if (prev.extraExitChecks || v.extraExitChecks) {
          nextStep.extraExitChecks = [...(prev.extraExitChecks ?? []), ...(v.extraExitChecks ?? [])]
        }
        if (Object.keys(mergedCheckOv).length > 0) nextStep.checkOverrides = mergedCheckOv
        mergedSteps[k] = nextStep as NonNullable<WorkflowOverrideEntry['stepOverrides']>[string]
      }
    }
  }
  const mergedTop: Record<string, unknown> = Object.create(null)
  for (const [tk, tv] of Object.entries(existing)) {
    if (!FORBIDDEN_RECORD_KEYS.has(tk)) mergedTop[tk] = tv
  }
  for (const [tk, tv] of Object.entries(cleanIncoming)) {
    if (!FORBIDDEN_RECORD_KEYS.has(tk)) mergedTop[tk] = tv
  }
  if (Object.keys(mergedSteps).length > 0) mergedTop.stepOverrides = mergedSteps
  return mergedTop as WorkflowOverrideEntry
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
  if (source.workflowOverrides && isPlainRecord(source.workflowOverrides)) {
    for (const [rawWfId, rawEntry] of Object.entries(source.workflowOverrides)) {
      const wfId = rawWfId.trim()
      if (!SAFE_BUNDLE_ID_RE.test(wfId) || FORBIDDEN_RECORD_KEYS.has(wfId) || !isPlainRecord(rawEntry)) {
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

function loadL2SharedRolesFromDir(
  realBase: string,
  sharedDir: string,
  regId: string,
  warnings: string[],
): Map<string, string> {
  const roles = new Map<string, string>()
  const rolesDir = join(sharedDir, 'roles')
  if (!isPathInside(realBase, rolesDir)) {
    warnings.push(`Layer 2 (${regId}): _shared/roles 越界，已拒绝`)
    return roles
  }
  let dirStat
  try {
    dirStat = lstatSync(rolesDir)
  } catch {
    return roles
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    warnings.push(`Layer 2 (${regId}): _shared/roles 不是普通目录，已拒绝`)
    return roles
  }
  let realRolesDir: string
  try {
    realRolesDir = realpathInsideSync(realBase, rolesDir)
  } catch {
    warnings.push(`Layer 2 (${regId}): _shared/roles 越界，已拒绝`)
    return roles
  }
  for (const name of readdirSync(realRolesDir).sort()) {
    if (!name.endsWith('.md')) continue
    try {
      const text = readContainedRegularFile(realBase, join(realRolesDir, name), MAX_ROLE_MD_BYTES, `${regId}/_shared/roles/${name}`)
      roles.set(`_shared/roles/${name}`, text)
    } catch (error) {
      warnings.push(`Layer 2 (${regId}): 共享角色卡 ${sanitizeShortLabel(name, 48)} 被拒载：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return roles
}

function loadL2WorkflowDirEntries(
  realBase: string,
  wfRoot: string,
  sharedRoles: ReadonlyMap<string, string>,
  regId: string,
  scopeLabel: string,
  warnings: string[],
): WorkflowSpec[] {
  if (!isPathInside(realBase, wfRoot)) {
    warnings.push(`Layer 2 (${regId}): ${scopeLabel} 越界，已拒绝`)
    return []
  }
  let rootStat
  try {
    rootStat = lstatSync(wfRoot)
  } catch {
    return []
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    warnings.push(`Layer 2 (${regId}): ${scopeLabel} 不是普通目录，已拒绝`)
    return []
  }
  let realWfRoot: string
  try {
    realWfRoot = realpathInsideSync(realBase, wfRoot)
  } catch {
    warnings.push(`Layer 2 (${regId}): ${scopeLabel} 越界，已拒绝`)
    return []
  }
  const out: WorkflowSpec[] = []
  for (const name of readdirSync(realWfRoot).sort()) {
    const wfDir = join(realWfRoot, name)
    if (!isPathInside(realBase, wfDir)) {
      warnings.push(`Layer 2 (${regId}): 工作流目录越界，已拒绝`)
      continue
    }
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
    let realWfDir: string
    try {
      realWfDir = realpathInsideSync(realBase, wfDir)
    } catch {
      warnings.push(`Layer 2 (${regId}): 工作流目录越界，已拒绝`)
      continue
    }
    const wfJsonPath = join(realWfDir, 'workflow.json')
    try {
      const parsed: unknown = JSON.parse(
        readContainedRegularFile(realBase, wfJsonPath, MAX_OVERRIDE_BYTES, `${regId}/${name}/workflow.json`),
      )
      if (!isPlainRecord(parsed)) continue
      if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== WORKFLOW_V2_SCHEMA_VERSION && parsed.schemaVersion !== '1.0.0') {
        warnings.push(`Layer 2 (${regId}): workflow.json schemaVersion 不受支持 (${sanitizeShortLabel(name, 48)}): ${String(parsed.schemaVersion)}`)
        continue
      }
      if (parsed.schemaVersion === WORKFLOW_V2_SCHEMA_VERSION) {
        const validation = validateMultiRoleWorkflowSpec(parsed)
        if (!validation.ok || !isMultiRoleWorkflowSpec(parsed)) {
          warnings.push(`Layer 2 (${regId}): v2 工作流 ${sanitizeShortLabel(name, 48)} 校验失败：${validation.issues.slice(0, 2).map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
          continue
        }
        const v2 = parsed
        let workflowMarkdown: string | undefined
        const wfMdPath = join(realWfDir, 'WORKFLOW.md')
        try {
          workflowMarkdown = readContainedRegularFile(realBase, wfMdPath, MAX_WORKFLOW_MD_BYTES, `${regId}/${name}/WORKFLOW.md`)
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
          if (code !== 'ENOENT') {
            warnings.push(`Layer 2 (${regId}): 工作流 ${sanitizeShortLabel(name, 48)}/WORKFLOW.md 被拒载：${error instanceof Error ? error.message : String(error)}`)
          }
        }
        const roleMarkdownById: Record<string, string> = Object.create(null)
        for (const step of v2.steps) {
          if (step.roleRef) {
            const norm = step.roleRef.replace(/\\/g, '/')
            const fromShared = sharedRoles.get(norm)
            if (fromShared !== undefined) {
              roleMarkdownById[step.stepId] = fromShared
              roleMarkdownById[step.roleId] = fromShared
            } else {
              try {
                const txt = readContainedRegularFile(
                  realBase,
                  join(realBase, norm),
                  MAX_ROLE_MD_BYTES,
                  `${regId}/${norm}`,
                )
                roleMarkdownById[step.stepId] = txt
                roleMarkdownById[step.roleId] = txt
              } catch (error) {
                warnings.push(`Layer 2 (${regId}): roleRef ${sanitizeShortLabel(norm, 64)} 缺失或被拒载：${error instanceof Error ? error.message : String(error)}`)
              }
            }
          } else if (step.promptRef) {
            const norm = step.promptRef.replace(/\\/g, '/')
            try {
              const txt = readContainedRegularFile(
                realWfDir,
                join(realWfDir, norm),
                MAX_ROLE_MD_BYTES,
                `${regId}/${name}/${norm}`,
              )
              roleMarkdownById[step.stepId] = txt
              roleMarkdownById[step.roleId] = txt
            } catch (error) {
              warnings.push(`Layer 2 (${regId}): promptRef ${sanitizeShortLabel(norm, 64)} 缺失或被拒载：${error instanceof Error ? error.message : String(error)}`)
            }
          }
        }
        const applicable = asTrimmedStrings(v2.applicableArchetypes).filter(isArchetypeId)
        out.push({
          schemaVersion: '2.0.0',
          id: v2.id,
          title: sanitizeShortLabel(v2.title, 80),
          stage: v2.stage,
          executor: v2.executor,
          summary: sanitizeShortLabel(v2.summary || v2.title, 200),
          ...(typeof v2.slashTrigger === 'string' ? { slashTrigger: v2.slashTrigger.trim() } : {}),
          needsPresetAuth: v2.needsPresetAuth === true,
          readonlyGuarantee: sanitizeShortLabel(v2.readonlyGuarantee || '只读', 120),
          inputContract: v2.inputContract.qualityNotes || v2.inputContract.requiredKeys.join(', '),
          outputContract: v2.outputContract.qualityNotes || v2.outputContract.requiredKeys.join(', '),
          steps: v2.steps.map((s) => sanitizeShortLabel(`${s.titleZh}：${s.mission}`, 140)),
          applicableArchetypes: applicable,
          ...(v2.humanApprovalGate?.requiredBeforeStart === true ? { requiredApproval: true } : {}),
          ...(workflowMarkdown !== undefined ? { workflowMarkdown } : {}),
          ...(Object.keys(roleMarkdownById).length > 0 ? { roleMarkdownById } : {}),
          v2,
          v2Summary: buildWorkflowSummaryProjection(v2),
          origin: 'company-config',
        })
        continue
      }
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
  const sharedRoles = loadL2SharedRolesFromDir(realBase, sharedDir, regId, warnings)
  const workflows = loadL2WorkflowDirEntries(realBase, wfRoot, sharedRoles, regId, '_shared/workflows', warnings)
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
  const sharedWfDir = join(sharedDir, 'workflows')
  const sharedLoaded = loadL2SharedFromDir(realBase, sharedDir, sharedWfDir, regId, warnings)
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
        const localWfs = loadL2WorkflowDirEntries(
          realBase,
          join(realSlugDir, 'workflows'),
          sharedLoaded.sharedRoles,
          regId,
          `${slug}/workflows`,
          warnings,
        )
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
