/**
 * Filesystem-First Declarative Archetype Blueprint Loader (Layer 0 -> Layer 1).
 *
 * - Layer 0 (trusted, packaged): `packages/dsh-deals-butler/archetypes/`
 * - Layer 1 (strict data-only, fail-closed): `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`
 *   plus backward-compatible `<dataDir>/规则.json` (`quote.*`).
 * - Hard-rejects `.md`, `.js`, `.mjs`, `.cjs`, `.ts`, non-regular files, >5 MiB,
 *   and symlink escapes inside Layer 1 (Hard Constraint 9).
 */
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { lstat, readdir, readFile, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDealAnalyzeInput, type DealAnalyzeInput, type DealArchetypeId, type DealVerdict } from './deal-economics-core.ts'
import {
  ALLOWED_OVERRIDE_FILES,
  ARCHETYPE_DIR_SLUGS,
  ARCHETYPE_THRESHOLD_LIMITS,
  MAX_OVERRIDE_BYTES,
  SLUG_TO_ARCHETYPE_ID,
  isBlueprintCustomized,
  isPlainRecord,
  sanitizeShortLabel,
  validateBuiltinClauseCatalogEntry,
  validateClauseRule,
  validateCostAdjuster,
  type ArchetypeProjection,
  type ArchetypeProjectionItem,
  type ArchetypeRoleSummarySpec,
  type ClarificationCardSpec,
  type DealArchetypeBlueprintRecord,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type ExampleDealSpec,
  type FormulaStepSpec,
  type ParameterCatalogItem,
  type WorkflowExecutorKind,
  type WorkflowProjectionItem,
  type WorkflowSpec,
  type WorkflowStageId,
  type WorkflowStageSpec,
} from './declarative-eval.ts'
import {
  MAX_ROLE_MD_BYTES,
  MAX_WORKFLOW_MD_BYTES,
  WORKFLOW_V2_SCHEMA_VERSION,
  applyWorkflowOverride,
  buildWorkflowSummaryProjection,
  validateMultiRoleWorkflowSpec,
  isMultiRoleWorkflowSpec,
  type MultiRoleWorkflowSpec,
  type WorkflowOverrideEntry,
} from './workflow-gate-core.ts'
import { loadRules } from './rules.ts'
import { confineRootDir, confineRootDirSync, isPathInside, realpathInside, realpathInsideSync } from './safe-path.ts'
import { createNullProtoDict, redactErrorText } from './schema-boundary.ts'

const OVERLAY_REL_DIR = join('定制叠加', 'archetypes')

/**
 * Return true if any segment of `relPath` beneath `rootDir` is a symlink.
 * Used identically by `loadArchetypeBlueprints`, `computeArchetypeOverlayStamp`,
 * and `ArchetypeSkillProvider.ensureWatcher` to match `computeLedgerSignature`.
 */
export function hasSymlinkSegmentSync(rootDir: string, relPath: string): boolean {
  const parts = relPath.split(/[\\/]/).filter(Boolean)
  let current = rootDir
  for (const part of parts) {
    current = join(current, part)
    if (!isPathInside(rootDir, current)) return true
    try {
      if (lstatSync(current).isSymbolicLink()) return true
    } catch {
      return false
    }
  }
  return false
}

export function resolveSafeOverlayDirSync(dataDir: string): string | null {
  if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) return null
  try {
    const realRoot = confineRootDirSync(dataDir)
    const abs = join(realRoot, OVERLAY_REL_DIR)
    if (!isPathInside(realRoot, abs)) return null
    const lst = lstatSync(abs)
    if (lst.isSymbolicLink() || !lst.isDirectory()) return null
    return realpathInsideSync(realRoot, abs)
  } catch {
    return null
  }
}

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

interface Layer0Cache {
  readonly dir: string
  readonly stages: readonly WorkflowStageSpec[]
  readonly sharedRoles: ReadonlyMap<string, string>
  readonly workflows: readonly WorkflowSpec[]
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly warnings: readonly string[]
}

const FORBIDDEN_DICT_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const SAFE_WF_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

function readSafeContainedFileSync(realRoot: string, targetPath: string, maxBytes: number): string | null {
  if (!isPathInside(realRoot, targetPath)) {
    throw new Error(`文件路径越界：${redactErrorText(targetPath)}`)
  }
  let lst
  try {
    lst = lstatSync(targetPath)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
    if (code === 'ENOENT') return null
    throw error
  }
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw new Error(`文件必须是非符号链接的普通文件：${redactErrorText(targetPath)}`)
  }
  const realFile = realpathInsideSync(realRoot, targetPath)
  const info = statSync(realFile)
  if (!info.isFile() || info.size > maxBytes) {
    throw new Error(`文件超过 ${maxBytes} 字节上限：${redactErrorText(targetPath)}`)
  }
  return readFileSync(realFile, 'utf8')
}

function loadSharedRolesSync(realLayer0Dir: string, warnings: string[]): Map<string, string> {
  const out = new Map<string, string>()
  const rolesDir = join(realLayer0Dir, '_shared', 'roles')
  if (!isPathInside(realLayer0Dir, rolesDir)) {
    warnings.push('Layer 0 _shared/roles 越界，已跳过')
    return out
  }
  let dirStat
  try {
    dirStat = lstatSync(rolesDir)
  } catch {
    return out
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    warnings.push('Layer 0 _shared/roles 不是普通目录，已跳过')
    return out
  }
  let realRolesDir: string
  try {
    realRolesDir = realpathInsideSync(realLayer0Dir, rolesDir)
  } catch {
    warnings.push('Layer 0 _shared/roles 越界，已跳过')
    return out
  }
  for (const name of readdirSync(realRolesDir).sort()) {
    if (!name.endsWith('.md')) continue
    try {
      const text = readSafeContainedFileSync(realLayer0Dir, join(realRolesDir, name), MAX_ROLE_MD_BYTES)
      if (text !== null) out.set(`_shared/roles/${name}`, text)
    } catch (error) {
      warnings.push(`读取 Layer 0 共享角色卡失败 (${name}): ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return out
}

let cachedLayer0: Layer0Cache | null = null

export function resolveLayer0ArchetypesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  return resolve(here, '..', '..', 'archetypes')
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
}

function readJsonFileSync(realRoot: string, absPath: string): unknown {
  const realFile = realpathInsideSync(realRoot, absPath)
  return JSON.parse(readFileSync(realFile, 'utf8'))
}

function loadWorkflowDirSync(
  realLayer0Dir: string,
  baseDir: string,
  sharedRoles: ReadonlyMap<string, string>,
  warnings: string[],
): WorkflowSpec[] {
  if (!isPathInside(realLayer0Dir, baseDir)) return []
  let entries: string[]
  try {
    entries = readdirSync(baseDir).sort()
  } catch {
    return []
  }
  const out: WorkflowSpec[] = []
  for (const name of entries) {
    const wfDir = join(baseDir, name)
    const wfJsonPath = join(wfDir, 'workflow.json')
    if (!isPathInside(realLayer0Dir, wfDir) || !isPathInside(realLayer0Dir, wfJsonPath)) continue
    try {
      if (!statSync(wfDir).isDirectory() || !statSync(wfJsonPath).isFile()) continue
    } catch {
      continue
    }
    try {
      const realWfDir = realpathInsideSync(realLayer0Dir, wfDir)
      const wfJsonText = readSafeContainedFileSync(realWfDir, join(realWfDir, 'workflow.json'), MAX_OVERRIDE_BYTES)
      if (wfJsonText === null) continue
      const parsed: unknown = JSON.parse(wfJsonText)
      if (!isPlainRecord(parsed)) continue
      if (parsed.schemaVersion === WORKFLOW_V2_SCHEMA_VERSION) {
        const validation = validateMultiRoleWorkflowSpec(parsed)
        if (!validation.ok || !isMultiRoleWorkflowSpec(parsed)) {
          warnings.push(`Layer 0 v2 工作流校验失败 (${name}): ${validation.issues.slice(0, 2).map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
          continue
        }
        const v2 = parsed
        let workflowMarkdown: string | undefined
        try {
          const text = readSafeContainedFileSync(realWfDir, join(realWfDir, 'WORKFLOW.md'), MAX_WORKFLOW_MD_BYTES)
          if (text !== null) workflowMarkdown = text
        } catch (error) {
          warnings.push(`读取 Layer 0 WORKFLOW.md 失败 (${name}): ${error instanceof Error ? error.message : String(error)}`)
        }
        const roleMarkdownById: Record<string, string> = Object.create(null)
        for (const step of v2.steps) {
          if (step.roleRef) {
            const norm = step.roleRef.replace(/\\/g, '/')
            const shared = sharedRoles.get(norm)
            if (shared !== undefined) {
              roleMarkdownById[step.stepId] = shared
              roleMarkdownById[step.roleId] = shared
            } else {
              try {
                const text = readSafeContainedFileSync(realLayer0Dir, join(realLayer0Dir, norm), MAX_ROLE_MD_BYTES)
                if (text !== null) {
                  roleMarkdownById[step.stepId] = text
                  roleMarkdownById[step.roleId] = text
                } else {
                  warnings.push(`Layer 0 ${name}: roleRef 不存在 (${norm})`)
                }
              } catch (error) {
                warnings.push(`读取 Layer 0 roleRef 失败 (${norm}): ${error instanceof Error ? error.message : String(error)}`)
              }
            }
          } else if (step.promptRef) {
            const norm = step.promptRef.replace(/\\/g, '/')
            try {
              const text = readSafeContainedFileSync(realWfDir, join(realWfDir, norm), MAX_ROLE_MD_BYTES)
              if (text !== null) {
                roleMarkdownById[step.stepId] = text
                roleMarkdownById[step.roleId] = text
              } else {
                warnings.push(`Layer 0 ${name}: promptRef 不存在 (${norm})`)
              }
            } catch (error) {
              warnings.push(`读取 Layer 0 promptRef 失败 (${name}/${norm}): ${error instanceof Error ? error.message : String(error)}`)
            }
          }
        }
        const applicable = asStringArray(v2.applicableArchetypes).filter(
          (item): item is DealArchetypeId => Object.hasOwn(ARCHETYPE_DIR_SLUGS, item),
        )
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
          origin: 'builtin',
        })
        continue
      }
      if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== WORKFLOW_V2_SCHEMA_VERSION && parsed.schemaVersion !== '1.0.0') {
        warnings.push(`Layer 0 workflow.json schemaVersion 不受支持 (${name}): ${String(parsed.schemaVersion)}`)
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
      if (!id || !title || stage === null || executor === null) {
        warnings.push(`Layer 0 workflow.json 缺少必填字段: ${wfJsonPath}`)
        continue
      }
      const skillPath = join(realWfDir, 'SKILL.md')
      let skillMarkdown: string | undefined
      try {
        const text = readSafeContainedFileSync(realWfDir, skillPath, MAX_OVERRIDE_BYTES)
        if (text !== null) skillMarkdown = text
      } catch {
        skillMarkdown = undefined
      }
      const applicable = asStringArray(parsed.applicableArchetypes).filter(
        (item): item is DealArchetypeId => Object.hasOwn(ARCHETYPE_DIR_SLUGS, item),
      )
      out.push({
        id,
        title,
        stage,
        executor,
        summary: typeof parsed.summary === 'string' ? sanitizeShortLabel(parsed.summary, 200) : title,
        ...(typeof parsed.slashTrigger === 'string' ? { slashTrigger: parsed.slashTrigger.trim() } : {}),
        needsPresetAuth: parsed.needsPresetAuth === true,
        readonlyGuarantee: typeof parsed.readonlyGuarantee === 'string' ? parsed.readonlyGuarantee : '只读',
        inputContract: typeof parsed.inputContract === 'string' ? parsed.inputContract : '{}',
        outputContract: typeof parsed.outputContract === 'string' ? parsed.outputContract : '{}',
        steps: asStringArray(parsed.steps),
        applicableArchetypes: applicable,
        ...(typeof parsed.scheduleRrule === 'string' ? { scheduleRrule: parsed.scheduleRrule } : {}),
        ...(parsed.requiredApproval === true ? { requiredApproval: true } : {}),
        ...(skillMarkdown !== undefined ? { skillMarkdown } : {}),
        origin: 'builtin',
      })
    } catch (error) {
      warnings.push(`读取 Layer 0 工作流失败 (${name}): ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return out
}

function loadLayer0Sync(dir: string): Layer0Cache {
  if (cachedLayer0 !== null && cachedLayer0.dir === dir) return cachedLayer0
  const warnings: string[] = []
  const realLayer0Dir = confineRootDirSync(dir)
  const sharedRoles = loadSharedRolesSync(realLayer0Dir, warnings)
  const registryRaw = readJsonFileSync(realLayer0Dir, join(realLayer0Dir, 'registry.json'))
  const stagesRaw = readJsonFileSync(realLayer0Dir, join(realLayer0Dir, 'stages.json'))
  if (!isPlainRecord(registryRaw) || !Array.isArray(registryRaw.entries)) {
    throw new Error(`archetypes/registry.json 格式非法`)
  }
  if (!isPlainRecord(stagesRaw) || !Array.isArray(stagesRaw.stages)) {
    throw new Error(`archetypes/stages.json 格式非法`)
  }

  const stages: WorkflowStageSpec[] = []
  for (const raw of stagesRaw.stages) {
    if (!isPlainRecord(raw)) continue
    const id = typeof raw.id === 'string' && VALID_STAGES.has(raw.id) ? (raw.id as WorkflowStageId) : null
    if (id === null) continue
    stages.push({
      id,
      code: typeof raw.code === 'string' ? raw.code : id,
      label: typeof raw.label === 'string' ? raw.label : id,
      hookTiming: typeof raw.hookTiming === 'string' ? raw.hookTiming : '',
    })
  }

  const workflows: WorkflowSpec[] = [...loadWorkflowDirSync(realLayer0Dir, join(realLayer0Dir, '_shared', 'workflows'), sharedRoles, warnings)]
  const blueprints: DealArchetypeBlueprintRecord[] = []

  for (const entry of registryRaw.entries) {
    if (!isPlainRecord(entry)) continue
    const idRaw = typeof entry.id === 'string' ? entry.id : ''
    const slug = typeof entry.dir === 'string' ? entry.dir : ''
    if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, idRaw) || !slug) {
      throw new Error(`registry.json 包含非法单型条目: ${redactErrorText(idRaw)}/${redactErrorText(slug)}`)
    }
    const id = idRaw as DealArchetypeId
    const archDir = join(realLayer0Dir, slug)
    const bpRaw = readJsonFileSync(realLayer0Dir, join(archDir, 'blueprint.json'))
    const econRaw = readJsonFileSync(realLayer0Dir, join(archDir, 'economics.json'))
    const expRaw = readJsonFileSync(realLayer0Dir, join(archDir, 'experience.json'))
    const wfRaw = readJsonFileSync(realLayer0Dir, join(archDir, 'workflows.json'))
    if (!isPlainRecord(bpRaw) || !isPlainRecord(econRaw) || !isPlainRecord(expRaw) || !isPlainRecord(wfRaw)) {
      throw new Error(`archetypes/${slug}/ 声明文件顶层必须是 JSON 对象`)
    }

    const skillMarkdown = readSafeContainedFileSync(realLayer0Dir, join(archDir, 'SKILL.md'), MAX_OVERRIDE_BYTES) ?? ''
    const primaryMetric = isPlainRecord(bpRaw.primaryMetric) ? bpRaw.primaryMetric : {}
    const thresholdsObj = createNullProtoDict<number>()
    if (isPlainRecord(econRaw.thresholds)) {
      for (const [k, v] of Object.entries(econRaw.thresholds)) {
        if (typeof v === 'number' && Number.isSafeInteger(v)) thresholdsObj[k] = v
      }
    }

    const formulaSteps: FormulaStepSpec[] = Array.isArray(econRaw.formulaSteps)
      ? econRaw.formulaSteps.filter(isPlainRecord).map((s) => ({
        order: typeof s.order === 'number' ? s.order : 0,
        title: typeof s.title === 'string' ? s.title : '',
        expr: typeof s.expr === 'string' ? s.expr : '',
        note: typeof s.note === 'string' ? s.note : '',
      }))
      : []

    const parameterCatalog: ParameterCatalogItem[] = Array.isArray(econRaw.parameterCatalog)
      ? econRaw.parameterCatalog.filter(isPlainRecord).map((p) => ({
        key: typeof p.key === 'string' ? p.key : '',
        label: typeof p.label === 'string' ? p.label : '',
        unit: typeof p.unit === 'string' ? p.unit : '',
        sourceKind: (p.sourceKind === 'company-default' || p.sourceKind === 'company-threshold' || p.sourceKind === 'engine-constant')
          ? p.sourceKind
          : 'deal-fact',
        ...(typeof p.defaultValue === 'string' ? { defaultValue: p.defaultValue } : {}),
        ...(typeof p.thresholdField === 'string' ? { thresholdField: p.thresholdField } : {}),
        why: typeof p.why === 'string' ? p.why : '',
      }))
      : []

    const clauseRules: DeclarativeClauseRule[] = []
    if (Array.isArray(expRaw.clauseRules)) {
      for (const rawClause of expRaw.clauseRules) {
        const res = validateBuiltinClauseCatalogEntry(rawClause, `${slug}/experience.json`)
        if (res.value) clauseRules.push(res.value)
      }
    }

    const clarificationCards: ClarificationCardSpec[] = Array.isArray(expRaw.clarificationCards)
      ? expRaw.clarificationCards.filter(isPlainRecord).map((c) => ({
        field: typeof c.field === 'string' ? c.field : '',
        question: typeof c.question === 'string' ? c.question : '',
        options: asStringArray(c.options),
        missingImpact: typeof c.missingImpact === 'string' ? c.missingImpact : '',
      }))
      : []

    const defaultWfIds: string[] = []
    if (isPlainRecord(wfRaw.slots)) {
      for (const stageSpec of stages) {
        for (const wfId of asStringArray(wfRaw.slots[stageSpec.id])) {
          if (!defaultWfIds.includes(wfId)) defaultWfIds.push(wfId)
        }
      }
    }

    const localWfs = loadWorkflowDirSync(realLayer0Dir, join(archDir, 'workflows'), sharedRoles, warnings)
    for (const w of localWfs) {
      if (!workflows.some((existing) => existing.id === w.id)) workflows.push(w)
    }

    const examples: ExampleDealSpec[] = []
    const examplesDir = join(archDir, 'examples')
    if (isPathInside(realLayer0Dir, examplesDir)) {
    try {
      for (const fileName of readdirSync(examplesDir).filter((n) => n.endsWith('.json')).sort()) {
        const exRaw = readJsonFileSync(realLayer0Dir, join(examplesDir, fileName))
        if (!isPlainRecord(exRaw) || !isDealAnalyzeInput(exRaw.sampleDeal)) continue
        const deal = exRaw.sampleDeal
        examples.push({
          fileName,
          dealId: typeof deal.dealId === 'string' ? deal.dealId : fileName,
          title: typeof deal.title === 'string' ? deal.title : fileName,
          expectedVerdict: (typeof exRaw.expectedVerdict === 'string' ? exRaw.expectedVerdict : '待核实') as DealVerdict,
          expectedNetProfitCents: typeof exRaw.expectedNetProfitCents === 'string' ? exRaw.expectedNetProfitCents : '0',
          sampleDeal: deal,
        })
      }
    } catch {
      // Examples dir checked separately by verify.ts
    }
    }

    blueprints.push({
      id,
      slug,
      code: typeof bpRaw.code === 'string' ? bpRaw.code : slug,
      nameZh: typeof bpRaw.nameZh === 'string' ? bpRaw.nameZh : id,
      nameEn: typeof bpRaw.nameEn === 'string' ? bpRaw.nameEn : id,
      summaryZh: typeof bpRaw.summaryZh === 'string' ? bpRaw.summaryZh : '',
      summaryEn: typeof bpRaw.summaryEn === 'string' ? bpRaw.summaryEn : '',
      examplesZh: typeof bpRaw.examplesZh === 'string' ? bpRaw.examplesZh : '',
      examplesEn: typeof bpRaw.examplesEn === 'string' ? bpRaw.examplesEn : '',
      isFallback: bpRaw.isFallback === true,
      origin: 'builtin',
      primaryMetricLabelZh: typeof primaryMetric.labelZh === 'string' ? primaryMetric.labelZh : '',
      primaryMetricLabelEn: typeof primaryMetric.labelEn === 'string' ? primaryMetric.labelEn : '',
      primaryMetricUnit: primaryMetric.unit === 'tenths-month' ? 'tenths-month' : 'bps',
      primaryDirection: primaryMetric.direction === 'lower-better' ? 'lower-better' : 'higher-better',
      signatureSignals: asStringArray(bpRaw.signatureSignals),
      antiSignals: asStringArray(bpRaw.antiSignals),
      requiredSources: asStringArray(bpRaw.requiredSources),
      formulaSteps,
      parameterCatalog,
      defaultThresholds: Object.freeze({ ...thresholdsObj }),
      thresholds: { ...thresholdsObj },
      overriddenThresholdKeys: [],
      costAdjusters: [],
      clauseRules,
      disabledClauseIds: [],
      clarificationCards,
      requiredEvidences: asStringArray(expRaw.requiredEvidences),
      pitfalls: asStringArray(expRaw.pitfalls),
      defaultWorkflowIds: defaultWfIds,
      attachedWorkflowIds: [...defaultWfIds],
      overlayFileCount: 0,
      overlayWarningCount: 0,
      skillMarkdown,
      examples,
    })
  }

  cachedLayer0 = { dir, stages, sharedRoles, workflows, blueprints, warnings }
  return cachedLayer0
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
  /** Load legacy `<dataDir>/规则.json` quote.* overrides even when `skipLayer1` is true (defaults to `false` when `skipLayer1` is true). */
  readonly includeLegacyRules?: boolean
}

export function loadLayer0ExampleDeals(
  archetypeId: DealArchetypeId,
  layer0Dir: string = resolveLayer0ArchetypesDir(),
): readonly ExampleDealSpec[] {
  const base = loadLayer0Sync(layer0Dir)
  const bp = base.blueprints.find((item) => item.id === archetypeId)
  return bp ? bp.examples : []
}

function cloneBlueprint(bp: DealArchetypeBlueprintRecord): {
  defaultThresholds: Readonly<Record<string, number>>
  thresholds: Record<string, number>
  overriddenKeys: Set<string>
  costAdjusters: DeclarativeCostAdjuster[]
  clauseRules: DeclarativeClauseRule[]
  disabledClauseIds: string[]
  attachedWorkflowIds: string[]
  skillMarkdown: string
  overlayFileCount: number
  overlayWarningCount: number
  origin: 'builtin' | 'company-config'
} {
  return {
    defaultThresholds: bp.defaultThresholds,
    thresholds: { ...bp.defaultThresholds },
    overriddenKeys: new Set<string>(),
    costAdjusters: [],
    clauseRules: bp.clauseRules.map((c) => ({ ...c })),
    disabledClauseIds: [],
    attachedWorkflowIds: [...bp.defaultWorkflowIds],
    skillMarkdown: bp.skillMarkdown,
    overlayFileCount: 0,
    overlayWarningCount: 0,
    origin: 'builtin',
  }
}

/**
 * Compute a lightweight mtime/ino/size stamp over Layer 1 overlay files and
 * `规则.json` so `ArchetypeSkillProvider` can call `control.invalidate()`.
 */
export function computeArchetypeOverlayStamp(dataDir: string): string {
  const parts: string[] = []
  let realRoot: string | null = null
  try {
    realRoot = confineRootDirSync(dataDir)
  } catch {
    realRoot = null
  }
  const pushStat = (label: string, absPath: string) => {
    if (realRoot === null || !isPathInside(realRoot, absPath)) {
      parts.push(`${label}:none`)
      return
    }
    try {
      const lst = lstatSync(absPath)
      if (lst.isSymbolicLink()) {
        parts.push(`${label}:symlink`)
        return
      }
      parts.push(`${label}:${lst.ino}:${lst.size}:${lst.mtimeMs}`)
    } catch {
      parts.push(`${label}:none`)
    }
  }
  pushStat('rules', realRoot !== null ? join(realRoot, '规则.json') : join(dataDir, '规则.json'))
  if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) {
    parts.push('overlay:symlink')
    return parts.join('|')
  }
  const overlayRoot = resolveSafeOverlayDirSync(dataDir)
  if (overlayRoot === null || realRoot === null || !isPathInside(realRoot, overlayRoot)) {
    parts.push('overlay:none')
    return parts.join('|')
  }
  try {
    const slugs = readdirSync(overlayRoot).sort()
    for (const slug of slugs) {
      if (!SLUG_TO_ARCHETYPE_ID.has(slug)) continue
      const dir = join(overlayRoot, slug)
      if (!isPathInside(realRoot, dir)) continue
      try {
        const dStat = lstatSync(dir)
        if (dStat.isSymbolicLink() || !dStat.isDirectory()) continue
        const files = readdirSync(dir).filter((f) => ALLOWED_OVERRIDE_FILES.has(f)).sort()
        for (const f of files) {
          pushStat(`${slug}/${f}`, join(dir, f))
        }
      } catch {
        continue
      }
    }
  } catch {
    parts.push('overlay:none')
  }
  return parts.join('|')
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
  const workflowAppliesToArchetype = (archId: DealArchetypeId, workflowId: string): boolean => {
    const wf = mergedWorkflows.find((w) => w.id === workflowId)
    if (!wf) return false
    return defaultWorkflowIdsByArch.get(archId)?.has(workflowId) === true
      || wf.applicableArchetypes.includes(archId)
  }
  const l1WorkflowOverrides: Array<{ readonly sourceLabel: string; readonly workflowId: string; readonly override: WorkflowOverrideEntry; readonly archId: DealArchetypeId }> = []
  let overlayFileCount = 0
  let hasLayer2Applied = false

  const sanitizePlainValue = (raw: unknown, depth = 0): unknown => {
    if (depth > 8 || raw === null || typeof raw !== 'object') return raw
    if (Array.isArray(raw)) return raw.map((item) => sanitizePlainValue(item, depth + 1))
    const out: Record<string, unknown> = Object.create(null)
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (FORBIDDEN_DICT_KEYS.has(k)) continue
      out[k] = sanitizePlainValue(v, depth + 1)
    }
    return out
  }

  const applyWfOverrideToMerged = (sourceLabel: string, workflowId: string, override: WorkflowOverrideEntry): { readonly applied: boolean; readonly warningCount: number } => {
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
    const cleanOverride = sanitizePlainValue(override) as WorkflowOverrideEntry
    const applied = applyWorkflowOverride(targetWf.v2, cleanOverride)
    for (const w of applied.warnings) warnings.push(`${sourceLabel}: ${w}`)
    mergedWorkflows[idx] = {
      ...targetWf,
      v2: applied.workflow,
      v2Summary: buildWorkflowSummaryProjection(applied.workflow),
      workflowOverridesApplied: cleanOverride,
      disabledByOverride: targetWf.disabledByOverride === true || !applied.enabled,
      requiredApproval: applied.workflow.humanApprovalGate?.requiredBeforeStart === true,
    }
    return { applied: true, warningCount: applied.warnings.length }
  }

  // Pre-register trusted Layer 2 workflows into mergedWorkflows / knownWorkflowIds
  // so Layer 1 workflows.override.json can attach them without false-negative warnings.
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

  // Backward compatibility: legacy <dataDir>/规则.json quote.* overrides apply to fixed-delivery.
  // When `skipLayer1` is set (e.g., Studio override validation), callers opt into `includeLegacyRules`
  // so pruning/ordering use the exact effective baseline that applies when Layer-1 keys are omitted.
  if (!options.skipLayer1 || options.includeLegacyRules) {
  try {
    const legacyRules = await loadRules(dataDir)
    if (Array.isArray(legacyRules.warnings)) warnings.push(...legacyRules.warnings)
    const quoteOverrides = isPlainRecord(legacyRules.overrides) && isPlainRecord(legacyRules.overrides.quote)
      ? legacyRules.overrides.quote
      : null
    if (quoteOverrides) {
      const fixedState = mutable.get('fixed-delivery')
      const limits = ARCHETYPE_THRESHOLD_LIMITS['fixed-delivery']
      if (fixedState) {
        for (const [k, v] of Object.entries(quoteOverrides)) {
          const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
          if (!lim || typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) continue
          fixedState.thresholds[k] = v
          if (v !== fixedState.defaultThresholds[k]) {
            fixedState.overriddenKeys.add(k)
            fixedState.origin = 'company-config'
          }
        }
      }
    }
  } catch {
    // loadRules already reports warnings to its own callers.
  }
  }

  // Layer 1: strict data-only <dataDir>/定制叠加/archetypes/<slug>/*.override.json
  let overlayDir = join(dataDir, OVERLAY_REL_DIR)
  let realRoot: string | null = null
  let hasOverlayDir = false
  if (!options.skipLayer1) {
  if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) {
    warnings.push(`硬约束 9：定制叠加/archetypes 路径含符号链接，已拒绝加载`)
  } else {
    try {
      realRoot = await confineRootDir(dataDir)
      overlayDir = join(realRoot, OVERLAY_REL_DIR)
      if (!isPathInside(realRoot, overlayDir)) {
        warnings.push(`定制叠加/archetypes 真实路径越出数据目录，已拒绝加载`)
      } else {
        const lst = await lstat(overlayDir)
        if (lst.isSymbolicLink()) {
          warnings.push(`定制叠加/archetypes 为符号链接，已按硬约束 9 拒绝加载`)
        } else if (!lst.isDirectory()) {
          warnings.push(`定制叠加/archetypes 不是目录，已跳过`)
        } else {
          await realpathInside(realRoot, overlayDir)
          hasOverlayDir = true
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
      if (msg.includes('允许目录之外')) {
        warnings.push(`定制叠加/archetypes 真实路径越出数据目录，已拒绝加载`)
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
        if (!isPlainRecord(parsed)) {
          pushSlugWarning(`${relLabel} 顶层必须是 JSON 对象，已跳过`)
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
            state.attachedWorkflowIds = state.attachedWorkflowIds.filter((x) => x !== id)
          }
          for (const id of asStringArray(parsed.attach)) {
            if (!knownWorkflowIds.has(id)) {
              pushSlugWarning(`${relLabel}: 工作流 ${id} 未在可信 Layer 0 目录注册，已拒绝挂接`)
              continue
            }
            if (!workflowAppliesToArchetype(archId, id)) {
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

  // Layer 1 workflowOverrides must be applied BEFORE Layer 2 so the trusted companion layer wins.
  for (const item of l1WorkflowOverrides) {
    const ovRes = applyWfOverrideToMerged(item.sourceLabel, item.workflowId, item.override)
    const state = mutable.get(item.archId)
    if (state) {
      if (!ovRes.applied) state.overlayWarningCount += 1
      else if (ovRes.warningCount > 0) state.overlayWarningCount += ovRes.warningCount
    }
  }

  // Layer 2: apply trusted companion Bundle overrides (`ctx.dealsArchetypes`).
  if (l2Snapshot) {
    for (const entry of l2Snapshot.entries) {
      for (const [archId, ov] of entry.overrides.entries()) {
        const state = mutable.get(archId)
        if (!state) continue
        const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
        const label = `Layer 2 (${entry.id}) ${archId}`
        if (ov.thresholds) {
          for (const [k, v] of Object.entries(ov.thresholds)) {
            const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
            if (!lim || typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) continue
            state.thresholds[k] = v
            state.overriddenKeys.add(k)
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
            state.attachedWorkflowIds = state.attachedWorkflowIds.filter((x) => x !== id)
            state.origin = 'company-config'
            hasLayer2Applied = true
          }
        }
        if (ov.attachWorkflows) {
          for (const id of ov.attachWorkflows) {
            if (!knownWorkflowIds.has(id)) {
              warnings.push(`${label}: 工作流 ${sanitizeShortLabel(id, 48)} 未注册，已拒绝挂接`)
              continue
            }
            if (!workflowAppliesToArchetype(archId, id)) {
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
            const ovRes = applyWfOverrideToMerged(label, wfId, wfOv)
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
    : (overlayFileCount > 0 || hasLayer2Applied)
      ? 'applied'
      : 'none'

  return {
    layer0Dir,
    stages: base.stages,
    sharedRoles: base.sharedRoles,
    workflows: mergedWorkflows,
    blueprints: mergedBlueprints,
    warnings,
    overlayFileCount,
    overlayStatus,
  }
}

const ROLE_SUMMARY_TECH_RE = /`[^`]*(?:[A-Za-z0-9_.\/[\]{}:<>-])[^`]*`|\b[a-z][a-z0-9_-]*\b|\b[a-z]+[A-Z][A-Za-z0-9]*\b|\b[A-Za-z]+_[A-Za-z0-9_]+\b|\b\d{2}[a-z]?-[a-z][a-z-]*\b|\[\]|\{|\}|→/

/**
 * Strip C0 controls and lone UTF-16 surrogates before clipping. JSON escapes
 * NUL as `\u0000` (6 bytes) and a lone surrogate as `\ud800` (6 bytes), so a
 * raw-UTF-8 byte budget would otherwise be inflated past 512 bytes.
 */
function scrubRoleSummaryText(raw: string): string {
  let out = ''
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i)
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = raw.charCodeAt(i + 1)
      if (next >= 0xDC00 && next <= 0xDFFF) {
        out += raw.charAt(i) + raw.charAt(i + 1)
        i += 1
      }
      continue
    }
    if (code >= 0xDC00 && code <= 0xDFFF) continue
    if ((code < 0x20 && code !== 0x0A && code !== 0x0D) || code === 0x7F) {
      out += ' '
      continue
    }
    out += raw.charAt(i)
  }
  return out
}

function stripRoleJargonLine(raw: string): string {
  let line = raw
    .replace(/^[-*•\d.]+\s*/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim()
  // Drop parentheticals that only carry technical identifiers, then drop whole
  // clauses that still leak a field name, JSON token, path, slug or arrow.
  line = line.replace(/[（(]([^（）()]*)[）)]/g, (whole, inner: string) => ROLE_SUMMARY_TECH_RE.test(inner) ? '' : whole)
  const parts = line.split(/([，；。→])/)
  let out = ''
  for (let i = 0; i < parts.length; i += 2) {
    let clause = parts[i]
    const separator = parts[i + 1] ?? ''
    if (!clause.trim()) continue
    if (ROLE_SUMMARY_TECH_RE.test(clause)) continue
    clause = clause.replace(/`([^`]+)`/g, '$1')
    out += clause + (separator === '→' ? '' : separator)
  }
  return out
    .replace(/^[，；。→]+/, '')
    .replace(/[，；、]+。/g, '。')
    .replace(/[，；、]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function summarizeRoleMarkdown(md: string | undefined): ArchetypeRoleSummarySpec | null {
  if (!md || typeof md !== 'string') return null
  const cleanMd = scrubRoleSummaryText(md)
  const sections = new Map<string, string[]>()
  let cur = ''
  for (const rawLine of cleanMd.split(/\r?\n/)) {
    const heading = /^##\s+(.+)$/.exec(rawLine.trim())
    if (heading) {
      cur = heading[1].trim()
      if (!sections.has(cur)) sections.set(cur, [])
      continue
    }
    const line = rawLine.trim()
    if (!cur || !line) continue
    sections.get(cur)!.push(line)
  }
  const dutyRaw = (sections.get('职责') ?? []).map(stripRoleJargonLine).filter(Boolean).join(' ')
  const checksRaw = (sections.get('必核') ?? []).map(stripRoleJargonLine).filter(Boolean).slice(0, 3)
  const bansRaw = (sections.get('禁令') ?? []).map(stripRoleJargonLine).filter(Boolean).slice(0, 2)
  const clipJsonString = (text: string, maxJsonBytes: number): string => {
    if (maxJsonBytes <= 2) return ''
    let out = ''
    let used = 2 // JSON string quotes
    for (const ch of text) {
      const added = Buffer.byteLength(JSON.stringify(ch), 'utf8') - 2
      if (used + added > maxJsonBytes) break
      out += ch
      used += added
    }
    return out.trim()
  }
  let duty = clipJsonString(dutyRaw, 180)
  const checks = checksRaw.map((c) => clipJsonString(c, 96)).filter(Boolean)
  const bans = bansRaw.map((b) => clipJsonString(b, 80)).filter(Boolean)
  // Guarantee the *serialized* summary stays <= 512 UTF-8 bytes per step,
  // including JSON escape inflation for controls, quotes and backslashes.
  const serializedBytes = () => Buffer.byteLength(JSON.stringify({ duty, checks, bans }), 'utf8')
  while (serializedBytes() > 512 && checks.length > 1) {
    checks.pop()
  }
  while (serializedBytes() > 512 && bans.length > 1) {
    bans.pop()
  }
  if (serializedBytes() > 512) {
    const restBytes = Buffer.byteLength(JSON.stringify({ duty: '', checks, bans }), 'utf8')
    duty = clipJsonString(duty, Math.max(2, 512 - restBytes + 2))
  }
  while (serializedBytes() > 512 && bans.length > 0) {
    bans.pop()
  }
  while (serializedBytes() > 512 && checks.length > 0) {
    checks.pop()
  }
  if (!duty && checks.length === 0 && bans.length === 0) return null
  return { duty, checks, bans }
}

async function readSlugHistorySummary(dataDir: string, slug: string): Promise<{
  readonly hasOverrides: boolean
  readonly canUndo: boolean
  readonly historyCount: number
  readonly lastSavedAt: string | null
}> {
  let hasOverrides = false
  let realRoot: string | null = null
  try {
    realRoot = await confineRootDir(dataDir)
  } catch {
    return { hasOverrides: false, canUndo: false, historyCount: 0, lastSavedAt: null }
  }
  if (
    !hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)
    && !hasSymlinkSegmentSync(dataDir, join(OVERLAY_REL_DIR, slug))
  ) {
    const slugDir = join(realRoot, OVERLAY_REL_DIR, slug)
    for (const fileName of ALLOWED_OVERRIDE_FILES) {
      const targetFile = join(slugDir, fileName)
      if (!isPathInside(realRoot, targetFile)) continue
      try {
        const lst = await lstat(targetFile)
        if (!lst.isSymbolicLink() && lst.isFile()) {
          hasOverrides = true
          break
        }
      } catch {
        // ignore missing
      }
    }
  }
  let historyCount = 0
  let lastSavedAt: string | null = null
  const histRel = join('定制叠加', '.history', slug)
  if (!hasSymlinkSegmentSync(dataDir, histRel)) {
    try {
      const histDir = join(realRoot, histRel)
      if (isPathInside(realRoot, histDir)) {
        const hLst = await lstat(histDir)
        if (!hLst.isSymbolicLink() && hLst.isDirectory()) {
          const realHistDir = await realpathInside(realRoot, histDir)
          const snaps = (await readdir(realHistDir)).filter((f) => /^[0-9]{13}-[a-f0-9]{6}\.json$/.test(f)).sort()
          historyCount = snaps.length
          if (snaps.length > 0) {
            const snapAbs = join(realHistDir, snaps[snaps.length - 1])
            if (isPathInside(realRoot, snapAbs)) {
              const sLst = await lstat(snapAbs)
              if (!sLst.isSymbolicLink() && sLst.isFile() && sLst.size <= 64 * 1024 * 1024) {
                const snapReal = await realpathInside(realRoot, snapAbs)
                const parsed = JSON.parse(await readFile(snapReal, 'utf8')) as { savedAt?: unknown }
                if (typeof parsed?.savedAt === 'string') lastSavedAt = parsed.savedAt
              }
            }
          }
        }
      }
    } catch {
      // ignore missing history
    }
  }
  return { hasOverrides, canUndo: historyCount > 0, historyCount, lastSavedAt }
}

export async function buildArchetypeProjection(
  dataDir: string,
  options: LoadArchetypeOptions = {},
): Promise<ArchetypeProjection> {
  const loaded = await loadArchetypeBlueprints(dataDir, options)
  const wfById = new Map(loaded.workflows.map((w) => [w.id, w]))
  const items: ArchetypeProjectionItem[] = []
  for (const bp of loaded.blueprints) {
    const customized = isBlueprintCustomized(bp)
    const workflowSlots: Record<WorkflowStageId, string[]> = {
      'intake-clarify': [],
      'pre-analyze': [],
      'analyze-review': [],
      'post-verdict': [],
      'cadence-followup': [],
    }
    for (const wfId of bp.attachedWorkflowIds) {
      const wf = wfById.get(wfId)
      const stage = wf?.stage ?? 'analyze-review'
      if (!workflowSlots[stage].includes(wfId)) workflowSlots[stage].push(wfId)
    }
    const overrideHistory = await readSlugHistorySummary(dataDir, bp.slug)
    items.push({
      id: bp.id,
      slug: bp.slug,
      code: bp.code,
      nameZh: bp.nameZh,
      nameEn: bp.nameEn,
      summaryZh: bp.summaryZh,
      summaryEn: bp.summaryEn,
      examplesZh: bp.examplesZh,
      examplesEn: bp.examplesEn,
      isFallback: bp.isFallback,
      customized,
      primaryMetricLabelZh: bp.primaryMetricLabelZh,
      primaryMetricLabelEn: bp.primaryMetricLabelEn,
      primaryMetricUnit: bp.primaryMetricUnit,
      primaryDirection: bp.primaryDirection,
      thresholds: bp.thresholds,
      defaultThresholds: bp.defaultThresholds,
      overriddenThresholdKeys: bp.overriddenThresholdKeys,
      formulaSteps: bp.formulaSteps,
      costAdjusters: bp.costAdjusters,
      clauseRules: bp.clauseRules,
      disabledClauseIds: bp.disabledClauseIds,
      clarificationCards: bp.clarificationCards,
      requiredEvidences: bp.requiredEvidences,
      pitfalls: bp.pitfalls,
      workflowSlots,
      defaultWorkflowIds: bp.defaultWorkflowIds,
      attachedWorkflowIds: bp.attachedWorkflowIds,
      exampleDeals: bp.examples.map((ex) => ({
        dealId: ex.dealId,
        title: ex.title,
        expectedVerdict: ex.expectedVerdict,
        sampleDeal: ex.sampleDeal,
      })),
      overrideHistory,
    })
  }

  const projectedWorkflows: WorkflowProjectionItem[] = loaded.workflows.map(({ skillMarkdown: _s, workflowMarkdown: _w, roleMarkdownById, v2, ...rest }) => {
    const roleSummaryMap = new Map<string, ArchetypeRoleSummarySpec>()
    if (v2 && roleMarkdownById) {
      for (const step of v2.steps) {
        if (step.kind !== 'llm-subagent') continue
        const md = roleMarkdownById[step.stepId] ?? roleMarkdownById[step.roleId]
        const summary = summarizeRoleMarkdown(md)
        if (summary) roleSummaryMap.set(step.stepId, summary)
      }
    }
    return {
      ...rest,
      ...(roleSummaryMap.size > 0 ? { roleSummaryByStepId: Object.fromEntries(roleSummaryMap) } : {}),
    }
  })

  const activeKernels = options.registry?.getSnapshot?.().activeKernels
  const customKernelArchetypeIds = activeKernels ? [...activeKernels.keys()] : []
  return {
    schemaVersion: 1,
    stages: loaded.stages,
    blueprints: items,
    workflows: projectedWorkflows,
    warnings: loaded.warnings,
    overlayStatus: loaded.overlayStatus,
    overlayFileCount: loaded.overlayFileCount,
    ...(customKernelArchetypeIds.length > 0 ? { customKernelArchetypeIds } : {}),
  }
}
