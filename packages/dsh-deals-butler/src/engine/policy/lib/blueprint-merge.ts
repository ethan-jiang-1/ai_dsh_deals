/**
 * 3-layer blueprint merge: Layer 0 (`archetypes/`) -> Layer 1 (`定制叠加/` +
 * legacy `规则.json`) -> Layer 2 (`ctx.dealsArchetypes`).
 */
import { lstat, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { DealArchetypeId } from '../../deal-economics-core.ts'
import {
  ALLOWED_OVERRIDE_FILES,
  ARCHETYPE_THRESHOLD_LIMITS,
  FORBIDDEN_DICT_KEYS,
  MAX_OVERRIDE_BYTES,
  SAFE_POLICY_ID_RE,
  SLUG_TO_ARCHETYPE_ID,
  hasForbiddenDeepKey,
  isCoreAnalyzeWorkflow,
  isPlainRecord,
  mergeWorkflowOverrideEntry,
  sanitizePlainValue,
  sanitizeShortLabel,
  validateClauseRule,
  validateCostAdjuster,
  validateThresholdOrdering,
  workflowAppliesToArchetype,
  type DealArchetypeBlueprintRecord,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type WorkflowSpec,
  type WorkflowStageSpec,
} from './types-and-aliases.ts'
import {
  OVERLAY_REL_DIR,
  asStringArray,
  hasSymlinkSegmentSync,
  loadLayer0Sync,
  resolveLayer0ArchetypesDir,
} from './blueprint-fs.ts'
import { applyWorkflowOverride, buildWorkflowSummaryProjection } from '../../workflow/override.ts'
import { type WorkflowOverrideEntry } from '../../workflow/contract.ts'
import { loadRules, type LoadRulesResult } from '../../rules.ts'
import { confineRootDir, isPathInside, realpathInside } from '../../safe-path.ts'

export interface LoadedArchetypesBundle {
  readonly layer0Dir: string
  readonly stages: readonly WorkflowStageSpec[]
  readonly sharedRoles: ReadonlyMap<string, string>
  readonly workflows: readonly WorkflowSpec[]
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly warnings: readonly string[]
  readonly overlayFileCount: number
  readonly overlayStatus: 'none' | 'applied' | 'warning'
}

export interface Layer2ArchetypeOverride {
  readonly thresholds?: Readonly<Record<string, number>>
  readonly costAdjusters?: readonly DeclarativeCostAdjuster[]
  readonly disabledClauses?: readonly string[]
  readonly customClauses?: readonly DeclarativeClauseRule[]
  readonly attachWorkflows?: readonly string[]
  readonly detachWorkflows?: readonly string[]
  readonly workflowOverrides?: Readonly<Record<string, WorkflowOverrideEntry>>
  readonly skillMarkdown?: string
}

export interface ArchetypeRegistrySnapshotLike {
  readonly warnings: readonly string[]
  readonly activeKernels: ReadonlyMap<DealArchetypeId, unknown>
  readonly entries: readonly {
    readonly id: string
    readonly overrides: ReadonlyMap<DealArchetypeId, Layer2ArchetypeOverride>
    readonly workflows: readonly WorkflowSpec[]
  }[]
}

export interface ArchetypeRegistryLike {
  getSnapshot(): ArchetypeRegistrySnapshotLike
}

export interface LoadArchetypeOptions {
  readonly registry?: ArchetypeRegistryLike
  readonly skipLayer1?: boolean
  readonly includeLegacyRules?: boolean
  /** Reuse a rules.json result already loaded by the caller (avoids a second read). */
  readonly legacyRules?: LoadRulesResult
}

const SAFE_WF_ID_RE = SAFE_POLICY_ID_RE

function cloneBlueprint(bp: DealArchetypeBlueprintRecord) {
  return {
    defaultThresholds: bp.defaultThresholds,
    thresholds: { ...bp.defaultThresholds },
    overriddenKeys: new Set<string>(),
    costAdjusters: [] as DeclarativeCostAdjuster[],
    clauseRules: bp.clauseRules.map((c) => ({ ...c })),
    disabledClauseIds: [] as string[],
    attachedWorkflowIds: [...bp.defaultWorkflowIds],
    skillMarkdown: bp.skillMarkdown,
    overlayFileCount: 0,
    overlayWarningCount: 0,
    origin: 'builtin' as 'builtin' | 'company-config',
  }
}

export async function loadArchetypeBlueprints(
  dataDir: string,
  options: LoadArchetypeOptions = {},
): Promise<LoadedArchetypesBundle> {
  const layer0Dir = resolveLayer0ArchetypesDir()
  const base = loadLayer0Sync(layer0Dir)
  const warnings: string[] = [...base.warnings]
  const mergedWorkflows: WorkflowSpec[] = [...base.workflows]
  const knownWorkflowIds = new Set(base.workflows.map((w) => w.id))
  const mutable = new Map(base.blueprints.map((bp) => [bp.id, cloneBlueprint(bp)]))
  const defaultWorkflowIdsByArch = new Map(
    base.blueprints.map((bp) => [bp.id, new Set(bp.defaultWorkflowIds)]),
  )
  const checkWfApplies = (archId: DealArchetypeId, workflowId: string): boolean => {
    const wf = mergedWorkflows.find((w) => w.id === workflowId)
    return workflowAppliesToArchetype(archId, wf, defaultWorkflowIdsByArch.get(archId))
  }
  const checkCoreAnalyzeWf = (archId: DealArchetypeId, workflowId: string): boolean => {
    const wf = mergedWorkflows.find((w) => w.id === workflowId)
    return isCoreAnalyzeWorkflow(wf, defaultWorkflowIdsByArch.get(archId))
  }
  const l1WorkflowOverrides: Array<{ readonly sourceLabel: string; readonly workflowId: string; readonly override: WorkflowOverrideEntry; readonly archId: DealArchetypeId }> = []
  let overlayFileCount = 0
  let hasLayer2Applied = false

  const applyWfOverrideToMerged = (
    sourceLabel: string,
    workflowId: string,
    override: WorkflowOverrideEntry,
    archId?: DealArchetypeId,
    options: { readonly allowDisableCore?: boolean } = {},
  ): { readonly applied: boolean; readonly warningCount: number } => {
    const idx = mergedWorkflows.findIndex((w) => w.id === workflowId)
    if (idx < 0) {
      warnings.push(`${sourceLabel}: 工作流 ${sanitizeShortLabel(workflowId, 48)} 未注册，已忽略 workflowOverrides`)
      return { applied: false, warningCount: 1 }
    }
    const targetWf = mergedWorkflows[idx]
    if (!targetWf.v2) {
      warnings.push(`${sourceLabel}: 工作流 ${sanitizeShortLabel(workflowId, 48)} 不是 v2 多角色工作流，已忽略 workflowOverrides`)
      return { applied: false, warningCount: 1 }
    }
    if (archId !== undefined && !workflowAppliesToArchetype(archId, targetWf, defaultWorkflowIdsByArch.get(archId))) {
      warnings.push(`${sourceLabel}: 工作流 ${sanitizeShortLabel(workflowId, 48)} 不适用于本生意，已拒绝修改`)
      return { applied: false, warningCount: 1 }
    }
    const cleanOverride = sanitizePlainValue(override) as WorkflowOverrideEntry
    if (
      !options.allowDisableCore
      && cleanOverride.enabled === false
      && archId !== undefined
      && isCoreAnalyzeWorkflow(targetWf, defaultWorkflowIdsByArch.get(archId))
    ) {
      warnings.push(`${sourceLabel}: 不允许停用核心多角色核查流程 ${sanitizeShortLabel(workflowId, 48)}`)
      return { applied: false, warningCount: 1 }
    }
    const applied = applyWorkflowOverride(targetWf.v2, cleanOverride)
    for (const w of applied.warnings) warnings.push(`${sourceLabel}: ${w}`)
    const mergedAuditOverride = mergeWorkflowOverrideEntry(targetWf.workflowOverridesApplied, cleanOverride)
    mergedWorkflows[idx] = {
      ...targetWf,
      v2: applied.workflow,
      v2Summary: buildWorkflowSummaryProjection(applied.workflow),
      workflowOverridesApplied: mergedAuditOverride,
      disabledByOverride: cleanOverride.enabled !== undefined
        ? !applied.enabled
        : (targetWf.disabledByOverride === true || !applied.enabled),
      requiredApproval: applied.workflow.humanApprovalGate?.requiredBeforeStart === true,
    }
    return { applied: true, warningCount: applied.warnings.length }
  }

  const l2Snapshot = options.registry?.getSnapshot()
  if (l2Snapshot) {
    for (const w of l2Snapshot.warnings) warnings.push(w)
    if (l2Snapshot.activeKernels.size > 0) hasLayer2Applied = true
    for (const archId of l2Snapshot.activeKernels.keys()) {
      const kernelState = mutable.get(archId)
      if (kernelState) kernelState.origin = 'company-config'
    }
    for (const entry of l2Snapshot.entries) {
      for (const wf of entry.workflows) {
        let hydratedWf = wf
        if (wf.v2) {
          const roleMap: Record<string, string> = Object.create(null)
          if (wf.roleMarkdownById) {
            for (const [k, v] of Object.entries(wf.roleMarkdownById)) {
              if (!FORBIDDEN_DICT_KEYS.has(k)) roleMap[k] = v
            }
          }
          for (const step of wf.v2.steps) {
            if (step.roleRef && !Object.hasOwn(roleMap, step.stepId) && !Object.hasOwn(roleMap, step.roleId)) {
              const shared = base.sharedRoles.get(step.roleRef.replace(/\\/g, '/'))
              if (shared !== undefined) {
                roleMap[step.stepId] = shared
                roleMap[step.roleId] = shared
              }
            }
          }
          if (Object.keys(roleMap).length > 0) {
            hydratedWf = { ...wf, roleMarkdownById: roleMap }
          }
        }
        const idx = mergedWorkflows.findIndex((existing) => existing.id === hydratedWf.id)
        if (idx >= 0) mergedWorkflows[idx] = hydratedWf
        else mergedWorkflows.push(hydratedWf)
        knownWorkflowIds.add(hydratedWf.id)
        hasLayer2Applied = true
      }
    }
  }

  if (!options.skipLayer1 || options.includeLegacyRules) {
    try {
      const legacyRules = options.legacyRules ?? await loadRules(dataDir)
      if (Array.isArray(legacyRules.warnings)) warnings.push(...legacyRules.warnings)
      const quoteOverrides = isPlainRecord(legacyRules.overrides) && isPlainRecord(legacyRules.overrides.quote)
        ? legacyRules.overrides.quote
        : null
      if (quoteOverrides) {
        const fixedState = mutable.get('fixed-delivery')
        const limits = ARCHETYPE_THRESHOLD_LIMITS['fixed-delivery']
        if (fixedState) {
          const prevThresholds = { ...fixedState.thresholds }
          const prevOverridden = new Set(fixedState.overriddenKeys)
          let changed = false
          for (const [k, v] of Object.entries(quoteOverrides)) {
            const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
            if (!lim || typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) continue
            fixedState.thresholds[k] = v
            if (v !== fixedState.defaultThresholds[k]) {
              fixedState.overriddenKeys.add(k)
              changed = true
            }
          }
          const orderErr = validateThresholdOrdering(fixedState.thresholds)
          if (orderErr) {
            fixedState.thresholds = prevThresholds
            fixedState.overriddenKeys = prevOverridden
            warnings.push(`规则.json: ${orderErr}，已拒绝 quote 阈值覆盖`)
          } else if (changed) {
            fixedState.origin = 'company-config'
          }
        }
      }
    } catch {
      // loadRules already reports warnings to its own callers.
    }
  }

  let overlayDir = join(dataDir, OVERLAY_REL_DIR)
  let realRoot: string | null = null
  let hasOverlayDir = false
  if (!options.skipLayer1) {
    if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) {
      warnings.push('硬约束 9：定制叠加/archetypes 路径含符号链接，已拒绝加载')
    } else {
      try {
        realRoot = await confineRootDir(dataDir)
        overlayDir = join(realRoot, OVERLAY_REL_DIR)
        if (!isPathInside(realRoot, overlayDir)) {
          warnings.push('定制叠加/archetypes 真实路径越出数据目录，已拒绝加载')
        } else {
          const lst = await lstat(overlayDir)
          if (lst.isSymbolicLink()) {
            warnings.push('定制叠加/archetypes 为符号链接，已按硬约束 9 拒绝加载')
          } else if (!lst.isDirectory()) {
            warnings.push('定制叠加/archetypes 不是目录，已跳过')
          } else {
            await realpathInside(realRoot, overlayDir)
            hasOverlayDir = true
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error)
        const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
        if (msg.includes('允许目录之外')) {
          warnings.push('定制叠加/archetypes 真实路径越出数据目录，已拒绝加载')
        } else if (code !== 'ENOENT') {
          warnings.push(`无法读取 定制叠加/archetypes：${msg}`)
        }
      }
    }
  }

  if (hasOverlayDir && realRoot !== null && isPathInside(realRoot, overlayDir)) {
    let slugs: string[] = []
    try {
      slugs = (await readdir(overlayDir)).sort()
    } catch {
      slugs = []
    }
    for (const slug of slugs) {
      const archId = SLUG_TO_ARCHETYPE_ID.get(slug)
      const slugDir = join(overlayDir, slug)
      if (!isPathInside(realRoot, slugDir)) {
        warnings.push(`定制叠加/archetypes/${slug} 真实路径越出数据目录，已拒绝`)
        continue
      }
      let slugStat
      try {
        slugStat = await lstat(slugDir)
      } catch {
        continue
      }
      if (slugStat.isSymbolicLink()) {
        warnings.push(`定制叠加/archetypes/${slug} 是符号链接，已拒绝`)
        continue
      }
      if (!slugStat.isDirectory()) {
        warnings.push(`定制叠加/archetypes/${slug} 非目录，已忽略`)
        continue
      }
      if (!archId) {
        warnings.push(`定制叠加/archetypes/${slug} 不是已知单型目录，已忽略`)
        continue
      }
      let realSlugDir: string
      try {
        realSlugDir = await realpathInside(realRoot, slugDir)
      } catch {
        warnings.push(`定制叠加/archetypes/${slug} 真实路径越出数据目录，已拒绝`)
        continue
      }
      const state = mutable.get(archId)
      if (!state) continue
      const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
      const files = (await readdir(realSlugDir)).sort()

      for (const fileName of files) {
        const relLabel = `定制叠加/archetypes/${slug}/${fileName}`
        const filePath = join(realSlugDir, fileName)
        const pushSlugWarning = (msg: string) => {
          warnings.push(msg)
          state.overlayWarningCount += 1
        }
        if (!ALLOWED_OVERRIDE_FILES.has(fileName)) {
          pushSlugWarning(`硬约束 9：${relLabel} 不在 *.override.json 纯数据白名单内，已拒绝加载`)
          continue
        }
        if (!isPathInside(realRoot, filePath)) {
          pushSlugWarning(`硬约束 9：${relLabel} 指向数据目录之外（符号链接越界），已拒绝加载`)
          continue
        }
        let fileLst
        try {
          fileLst = await lstat(filePath)
        } catch {
          pushSlugWarning(`${relLabel} 无法读取状态，已跳过`)
          continue
        }
        if (fileLst.isSymbolicLink()) {
          pushSlugWarning(`硬约束 9：${relLabel} 是符号链接，已拒绝加载`)
          continue
        }
        let realFile: string
        try {
          realFile = await realpathInside(realRoot, filePath)
        } catch {
          pushSlugWarning(`硬约束 9：${relLabel} 指向数据目录之外（符号链接越界），已拒绝加载`)
          continue
        }
        const fileInfo = await stat(realFile)
        if (!fileInfo.isFile()) {
          pushSlugWarning(`${relLabel} 不是普通文件，已拒绝`)
          continue
        }
        if (fileInfo.size > MAX_OVERRIDE_BYTES) {
          pushSlugWarning(`${relLabel} 超过 5 MiB 上限，已跳过`)
          continue
        }
        let parsed: unknown
        try {
          const text = await readFile(realFile, 'utf8')
          parsed = JSON.parse(text)
        } catch (error) {
          pushSlugWarning(`${relLabel} 不是合法 JSON，已跳过：${error instanceof Error ? error.message : String(error)}`)
          continue
        }
        if (!isPlainRecord(parsed) || hasForbiddenDeepKey(parsed)) {
          pushSlugWarning(`${relLabel} 顶层必须是安全的 JSON 对象（拒绝原型键或过深嵌套），已跳过`)
          continue
        }
        if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== 1) {
          pushSlugWarning(`${relLabel} 的 schemaVersion 不受支持（仅支持 1），已跳过`)
          continue
        }
        if (parsed.archetypeId !== undefined && parsed.archetypeId !== archId) {
          pushSlugWarning(`${relLabel} 的 archetypeId 与目录 ${slug} 不一致，已跳过`)
          continue
        }

        overlayFileCount += 1
        state.overlayFileCount += 1
        state.origin = 'company-config'

        if (fileName === 'economics.override.json') {
          if (parsed.thresholds !== undefined) {
            if (!isPlainRecord(parsed.thresholds)) {
              pushSlugWarning(`${relLabel}: thresholds 必须是对象，已忽略`)
            } else {
              const prevThresholds = { ...state.thresholds }
              const prevOverridden = new Set(state.overriddenKeys)
              for (const [k, v] of Object.entries(parsed.thresholds)) {
                const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
                if (!lim) {
                  pushSlugWarning(`${relLabel}: 未知阈值键 ${k}，已忽略`)
                  continue
                }
                if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) {
                  pushSlugWarning(`${relLabel}: 阈值 ${k} 越界（要求 ${lim.min}..${lim.max} 整数），保留默认`)
                  continue
                }
                state.thresholds[k] = v
                state.overriddenKeys.add(k)
              }
              const orderErr = validateThresholdOrdering(state.thresholds)
              if (orderErr) {
                state.thresholds = prevThresholds
                state.overriddenKeys = prevOverridden
                pushSlugWarning(`${relLabel}: ${orderErr}，已拒绝本文件阈值覆盖`)
              }
            }
          }
          if (parsed.costAdjusters !== undefined) {
            if (!Array.isArray(parsed.costAdjusters)) {
              pushSlugWarning(`${relLabel}: costAdjusters 必须是数组，已忽略`)
            } else {
              for (const rawAdj of parsed.costAdjusters) {
                const res = validateCostAdjuster(rawAdj, relLabel)
                if (res.warning) pushSlugWarning(res.warning)
                if (res.value) {
                  const idx = state.costAdjusters.findIndex((a) => a.id === res.value!.id)
                  if (idx >= 0) state.costAdjusters[idx] = res.value
                  else state.costAdjusters.push(res.value)
                }
              }
            }
          }
        } else if (fileName === 'experience.override.json') {
          if (Array.isArray(parsed.disabledClauses)) {
            for (const rawId of parsed.disabledClauses) {
              if (typeof rawId === 'string' && rawId.trim() && !state.disabledClauseIds.includes(rawId.trim())) {
                state.disabledClauseIds.push(rawId.trim())
              }
            }
          }
          if (parsed.customClauses !== undefined) {
            if (!Array.isArray(parsed.customClauses)) {
              pushSlugWarning(`${relLabel}: customClauses 必须是数组，已忽略`)
            } else {
              for (const rawClause of parsed.customClauses) {
                const res = validateClauseRule(rawClause, relLabel, 'company-config')
                if (res.warning) pushSlugWarning(res.warning)
                if (res.value) {
                  const idx = state.clauseRules.findIndex((c) => c.id === res.value!.id)
                  if (idx >= 0) state.clauseRules[idx] = res.value
                  else state.clauseRules.push(res.value)
                }
              }
            }
          }
        } else if (fileName === 'workflows.override.json') {
          for (const id of asStringArray(parsed.detach)) {
            if (!checkWfApplies(archId, id)) {
              pushSlugWarning(`${relLabel}: 工作流 ${id} 不适用于本生意，已拒绝解绑`)
              continue
            }
            if (checkCoreAnalyzeWf(archId, id)) {
              pushSlugWarning(`${relLabel}: 不允许解绑本生意的核心多角色核查流程 ${id}`)
              continue
            }
            state.attachedWorkflowIds = state.attachedWorkflowIds.filter((x) => x !== id)
          }
          for (const id of asStringArray(parsed.attach)) {
            if (!knownWorkflowIds.has(id)) {
              pushSlugWarning(`${relLabel}: 工作流 ${id} 未在可信 Layer 0 目录注册，已拒绝挂接`)
              continue
            }
            if (!checkWfApplies(archId, id)) {
              pushSlugWarning(`${relLabel}: 工作流 ${id} 不适用于本生意，已拒绝挂接`)
              continue
            }
            if (!state.attachedWorkflowIds.includes(id)) state.attachedWorkflowIds.push(id)
          }
          if (parsed.workflowOverrides !== undefined) {
            if (!isPlainRecord(parsed.workflowOverrides)) {
              pushSlugWarning(`${relLabel}: workflowOverrides 必须是对象，已忽略`)
            } else {
              for (const [rawWfId, rawEntry] of Object.entries(parsed.workflowOverrides)) {
                const wfId = rawWfId.trim()
                if (!SAFE_WF_ID_RE.test(wfId) || FORBIDDEN_DICT_KEYS.has(wfId) || !isPlainRecord(rawEntry)) {
                  pushSlugWarning(`${relLabel}: 非法 workflowOverrides 条目 ${sanitizeShortLabel(rawWfId, 48)}，已忽略`)
                  continue
                }
                l1WorkflowOverrides.push({
                  sourceLabel: relLabel,
                  workflowId: wfId,
                  override: rawEntry as WorkflowOverrideEntry,
                  archId,
                })
              }
            }
          }
        }
      }
    }
  }

  for (const item of l1WorkflowOverrides) {
    const ovRes = applyWfOverrideToMerged(item.sourceLabel, item.workflowId, item.override, item.archId)
    const state = mutable.get(item.archId)
    if (state) {
      if (!ovRes.applied) state.overlayWarningCount += 1
      else if (ovRes.warningCount > 0) state.overlayWarningCount += ovRes.warningCount
    }
  }

  if (l2Snapshot) {
    for (const entry of l2Snapshot.entries) {
      for (const [archId, ov] of entry.overrides.entries()) {
        const state = mutable.get(archId)
        if (!state) continue
        const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
        const label = `Layer 2 (${entry.id}) ${archId}`
        if (ov.thresholds) {
          const prevThresholds = { ...state.thresholds }
          const prevOverridden = new Set(state.overriddenKeys)
          let changed = false
          for (const [k, v] of Object.entries(ov.thresholds)) {
            const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
            if (!lim || typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) continue
            state.thresholds[k] = v
            state.overriddenKeys.add(k)
            changed = true
          }
          const orderErr = validateThresholdOrdering(state.thresholds)
          if (orderErr) {
            state.thresholds = prevThresholds
            state.overriddenKeys = prevOverridden
            state.overlayWarningCount += 1
            warnings.push(`${label}: ${orderErr}，已拒绝 Layer 2 阈值覆盖`)
          } else if (changed) {
            state.origin = 'company-config'
            hasLayer2Applied = true
          }
        }
        if (ov.costAdjusters) {
          for (const rawAdj of ov.costAdjusters) {
            const res = validateCostAdjuster(rawAdj, label)
            if (res.warning) warnings.push(res.warning)
            if (res.value) {
              const idx = state.costAdjusters.findIndex((a) => a.id === res.value!.id)
              if (idx >= 0) state.costAdjusters[idx] = res.value
              else state.costAdjusters.push(res.value)
              state.origin = 'company-config'
              hasLayer2Applied = true
            }
          }
        }
        if (ov.disabledClauses) {
          for (const rawId of ov.disabledClauses) {
            if (typeof rawId === 'string' && rawId.trim() && !state.disabledClauseIds.includes(rawId.trim())) {
              state.disabledClauseIds.push(rawId.trim())
              state.origin = 'company-config'
              hasLayer2Applied = true
            }
          }
        }
        if (ov.customClauses) {
          for (const rawClause of ov.customClauses) {
            const res = validateClauseRule(rawClause, label, 'company-config')
            if (res.warning) warnings.push(res.warning)
            if (res.value) {
              const idx = state.clauseRules.findIndex((c) => c.id === res.value!.id)
              if (idx >= 0) state.clauseRules[idx] = res.value
              else state.clauseRules.push(res.value)
              state.origin = 'company-config'
              hasLayer2Applied = true
            }
          }
        }
        if (ov.detachWorkflows) {
          for (const id of ov.detachWorkflows) {
            if (!checkWfApplies(archId, id)) {
              state.overlayWarningCount += 1
              warnings.push(`${label}: 工作流 ${sanitizeShortLabel(id, 48)} 不适用于本生意，已拒绝解绑`)
              continue
            }
            if (checkCoreAnalyzeWf(archId, id)) {
              state.overlayWarningCount += 1
              warnings.push(`${label}: 不允许解绑核心多角色核查流程 ${sanitizeShortLabel(id, 48)}`)
              continue
            }
            state.attachedWorkflowIds = state.attachedWorkflowIds.filter((x) => x !== id)
            state.origin = 'company-config'
            hasLayer2Applied = true
          }
        }
        if (ov.attachWorkflows) {
          for (const id of ov.attachWorkflows) {
            if (!knownWorkflowIds.has(id)) {
              state.overlayWarningCount += 1
              warnings.push(`${label}: 工作流 ${sanitizeShortLabel(id, 48)} 未注册，已拒绝挂接`)
              continue
            }
            if (!checkWfApplies(archId, id)) {
              state.overlayWarningCount += 1
              warnings.push(`${label}: 工作流 ${sanitizeShortLabel(id, 48)} 不适用于本生意，已拒绝挂接`)
              continue
            }
            if (!state.attachedWorkflowIds.includes(id)) state.attachedWorkflowIds.push(id)
            state.origin = 'company-config'
            hasLayer2Applied = true
          }
        }
        if (ov.workflowOverrides) {
          for (const [wfId, wfOv] of Object.entries(ov.workflowOverrides)) {
            const ovRes = applyWfOverrideToMerged(label, wfId, wfOv, archId, { allowDisableCore: true })
            if (ovRes.applied) {
              state.origin = 'company-config'
              hasLayer2Applied = true
            }
            if (ovRes.warningCount > 0) state.overlayWarningCount += ovRes.warningCount
          }
        }
        if (typeof ov.skillMarkdown === 'string' && ov.skillMarkdown.trim() !== '') {
          state.skillMarkdown = ov.skillMarkdown
          state.origin = 'company-config'
          hasLayer2Applied = true
        }
      }
    }
  }

  const mergedBlueprints: DealArchetypeBlueprintRecord[] = base.blueprints.map((bp) => {
    const st = mutable.get(bp.id)!
    return {
      ...bp,
      origin: st.origin,
      thresholds: st.thresholds,
      overriddenThresholdKeys: [...st.overriddenKeys],
      costAdjusters: st.costAdjusters,
      clauseRules: st.clauseRules,
      disabledClauseIds: st.disabledClauseIds,
      attachedWorkflowIds: st.attachedWorkflowIds,
      skillMarkdown: st.skillMarkdown,
      overlayFileCount: st.overlayFileCount,
      overlayWarningCount: st.overlayWarningCount,
    }
  })

  const overlayStatus: 'none' | 'applied' | 'warning' = warnings.length > 0
    ? 'warning'
    : (overlayFileCount > 0 || hasLayer2Applied) ? 'applied' : 'none'
  return { layer0Dir, stages: base.stages, sharedRoles: base.sharedRoles, workflows: mergedWorkflows, blueprints: mergedBlueprints, warnings, overlayFileCount, overlayStatus }
}
