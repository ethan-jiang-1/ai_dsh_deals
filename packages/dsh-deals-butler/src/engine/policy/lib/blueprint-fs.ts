/**
 * Filesystem containment, Layer 0 `archetypes/` loader (with `cachedLayer0`),
 * `loadLayer0ExampleDeals`, and lightweight overlay stamp helper.
 */
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDealAnalyzeInput, type DealArchetypeId, type DealVerdict } from '../../deal-economics-core.ts'
import {
  ALLOWED_OVERRIDE_FILES,
  ARCHETYPE_DIR_SLUGS,
  MAX_OVERRIDE_BYTES,
  SLUG_TO_ARCHETYPE_ID,
  isPlainRecord,
  sanitizeShortLabel,
  validateBuiltinClauseCatalogEntry,
  type ClarificationCardSpec,
  type DealArchetypeBlueprintRecord,
  type DeclarativeClauseRule,
  type ExampleDealSpec,
  type FormulaStepSpec,
  type ParameterCatalogItem,
  type WorkflowExecutorKind,
  type WorkflowSpec,
  type WorkflowStageId,
  type WorkflowStageSpec,
} from './types-and-aliases.ts'
import { MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES, WORKFLOW_V2_SCHEMA_VERSION, isMultiRoleWorkflowSpec, validateMultiRoleWorkflowSpec } from '../../workflow/waves.ts'
import { buildWorkflowSummaryProjection } from '../../workflow/override.ts'
import { confineRootDirSync, isPathInside, realpathInsideSync } from '../../safe-path.ts'
import { createNullProtoDict, redactErrorText } from '../../schema-boundary.ts'

export const OVERLAY_REL_DIR = join('定制叠加', 'archetypes')
export const VALID_STAGES: ReadonlySet<string> = new Set([
  'intake-clarify',
  'pre-analyze',
  'analyze-review',
  'post-verdict',
  'cadence-followup',
])
export const VALID_EXECUTORS: ReadonlySet<string> = new Set([
  'guided-sop',
  'host-pipeline',
  'dsh-workflow',
  'schedule-template',
])

export interface Layer0Cache {
  readonly dir: string
  readonly stages: readonly WorkflowStageSpec[]
  readonly sharedRoles: ReadonlyMap<string, string>
  readonly workflows: readonly WorkflowSpec[]
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly warnings: readonly string[]
}

let cachedLayer0: Layer0Cache | null = null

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

export function resolveLayer0ArchetypesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  // policy/lib/ -> policy/ -> engine/ -> src/ -> packages/dsh-deals-butler/archetypes
  return resolve(here, '..', '..', '..', '..', 'archetypes')
}

export function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
}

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

function readJsonFileSync(realRoot: string, absPath: string): unknown {
  const realFile = realpathInsideSync(realRoot, absPath)
  return JSON.parse(readFileSync(realFile, 'utf8'))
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

export function loadLayer0Sync(dir: string): Layer0Cache {
  if (cachedLayer0 !== null && cachedLayer0.dir === dir) return cachedLayer0
  const warnings: string[] = []
  const realLayer0Dir = confineRootDirSync(dir)
  const sharedRoles = loadSharedRolesSync(realLayer0Dir, warnings)
  const registryRaw = readJsonFileSync(realLayer0Dir, join(realLayer0Dir, 'registry.json'))
  const stagesRaw = readJsonFileSync(realLayer0Dir, join(realLayer0Dir, 'stages.json'))
  if (!isPlainRecord(registryRaw) || !Array.isArray(registryRaw.entries)) {
    throw new Error('archetypes/registry.json 格式非法')
  }
  if (!isPlainRecord(stagesRaw) || !Array.isArray(stagesRaw.stages)) {
    throw new Error('archetypes/stages.json 格式非法')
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

export function loadLayer0ExampleDeals(
  archetypeId: DealArchetypeId,
  layer0Dir: string = resolveLayer0ArchetypesDir(),
): readonly ExampleDealSpec[] {
  const base = loadLayer0Sync(layer0Dir)
  const bp = base.blueprints.find((item) => item.id === archetypeId)
  return bp ? bp.examples : []
}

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
