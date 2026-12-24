/**
 * Filesystem-First Declarative Archetype Blueprint Loader (Layer 0 -> Layer 1).
 *
 * - Layer 0 (trusted, packaged): `packages/dsh-deals-butler/archetypes/`
 * - Layer 1 (strict data-only, fail-closed): `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`
 *   plus backward-compatible `<dataDir>/规则.json` (`quote.*`).
 * - Hard-rejects `.md`, `.js`, `.mjs`, `.cjs`, `.ts`, non-regular files, >5 MiB,
 *   and symlink escapes inside Layer 1 (Hard Constraint 9).
 */
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DealAnalyzeInput, DealArchetypeId, DealVerdict } from './deal-economics-core.ts'
import {
  ALLOWED_OVERRIDE_FILES,
  ARCHETYPE_DIR_SLUGS,
  ARCHETYPE_THRESHOLD_LIMITS,
  MAX_OVERRIDE_BYTES,
  SLUG_TO_ARCHETYPE_ID,
  isBlueprintCustomized,
  isPlainRecord,
  sanitizeShortLabel,
  validateClauseRule,
  validateCostAdjuster,
  type ArchetypeProjection,
  type ArchetypeProjectionItem,
  type ClarificationCardSpec,
  type DealArchetypeBlueprintRecord,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type ExampleDealSpec,
  type FormulaStepSpec,
  type ParameterCatalogItem,
  type WorkflowExecutorKind,
  type WorkflowSpec,
  type WorkflowStageId,
  type WorkflowStageSpec,
} from './declarative-eval.ts'
import type { DealsArchetypeRegistry } from './archetype-registry.ts'
import { loadRules } from './rules.ts'
import { isPathInside } from './safe-path.ts'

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
  const abs = join(dataDir, OVERLAY_REL_DIR)
  try {
    const realRoot = realpathSync(dataDir)
    const lst = lstatSync(abs)
    if (lst.isSymbolicLink() || !lst.isDirectory()) return null
    const realOverlay = realpathSync(abs)
    return isPathInside(realRoot, realOverlay) ? realOverlay : null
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
  readonly workflows: readonly WorkflowSpec[]
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly warnings: readonly string[]
  readonly overlayFileCount: number
  readonly overlayStatus: 'none' | 'applied' | 'warning'
}

interface Layer0Cache {
  readonly dir: string
  readonly stages: readonly WorkflowStageSpec[]
  readonly workflows: readonly WorkflowSpec[]
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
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

function readJsonFileSync(absPath: string): unknown {
  return JSON.parse(readFileSync(absPath, 'utf8'))
}

function loadWorkflowDirSync(baseDir: string, warnings: string[]): WorkflowSpec[] {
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
    try {
      if (!statSync(wfDir).isDirectory() || !statSync(wfJsonPath).isFile()) continue
    } catch {
      continue
    }
    try {
      const parsed = readJsonFileSync(wfJsonPath)
      if (!isPlainRecord(parsed)) continue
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
      const skillPath = join(wfDir, 'SKILL.md')
      let skillMarkdown: string | undefined
      try {
        if (statSync(skillPath).isFile()) skillMarkdown = readFileSync(skillPath, 'utf8')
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
  const registryRaw = readJsonFileSync(join(dir, 'registry.json'))
  const stagesRaw = readJsonFileSync(join(dir, 'stages.json'))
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

  const workflows: WorkflowSpec[] = [...loadWorkflowDirSync(join(dir, '_shared', 'workflows'), warnings)]
  const blueprints: DealArchetypeBlueprintRecord[] = []

  for (const entry of registryRaw.entries) {
    if (!isPlainRecord(entry)) continue
    const idRaw = typeof entry.id === 'string' ? entry.id : ''
    const slug = typeof entry.dir === 'string' ? entry.dir : ''
    if (!Object.hasOwn(ARCHETYPE_DIR_SLUGS, idRaw) || !slug) {
      throw new Error(`registry.json 包含非法单型条目: ${idRaw}/${slug}`)
    }
    const id = idRaw as DealArchetypeId
    const archDir = join(dir, slug)
    const bpRaw = readJsonFileSync(join(archDir, 'blueprint.json'))
    const econRaw = readJsonFileSync(join(archDir, 'economics.json'))
    const expRaw = readJsonFileSync(join(archDir, 'experience.json'))
    const wfRaw = readJsonFileSync(join(archDir, 'workflows.json'))
    if (!isPlainRecord(bpRaw) || !isPlainRecord(econRaw) || !isPlainRecord(expRaw) || !isPlainRecord(wfRaw)) {
      throw new Error(`archetypes/${slug}/ 声明文件顶层必须是 JSON 对象`)
    }

    const skillMarkdown = readFileSync(join(archDir, 'SKILL.md'), 'utf8')
    const primaryMetric = isPlainRecord(bpRaw.primaryMetric) ? bpRaw.primaryMetric : {}
    const thresholdsObj: Record<string, number> = {}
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
        const res = validateClauseRule(rawClause, `${slug}/experience.json`, 'builtin')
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

    const localWfs = loadWorkflowDirSync(join(archDir, 'workflows'), warnings)
    for (const w of localWfs) {
      if (!workflows.some((existing) => existing.id === w.id)) workflows.push(w)
    }

    const examples: ExampleDealSpec[] = []
    const examplesDir = join(archDir, 'examples')
    try {
      for (const fileName of readdirSync(examplesDir).filter((n) => n.endsWith('.json')).sort()) {
        const exRaw = readJsonFileSync(join(examplesDir, fileName))
        if (!isPlainRecord(exRaw) || !isPlainRecord(exRaw.sampleDeal)) continue
        const deal = exRaw.sampleDeal as unknown as DealAnalyzeInput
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

  cachedLayer0 = { dir, stages, workflows, blueprints }
  return cachedLayer0
}

export interface LoadArchetypeOptions {
  readonly registry?: DealsArchetypeRegistry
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
  const pushStat = (label: string, absPath: string) => {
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
  pushStat('rules', join(dataDir, '规则.json'))
  if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) {
    parts.push('overlay:symlink')
    return parts.join('|')
  }
  const overlayRoot = resolveSafeOverlayDirSync(dataDir)
  if (overlayRoot === null) {
    parts.push('overlay:none')
    return parts.join('|')
  }
  try {
    const slugs = readdirSync(overlayRoot).sort()
    for (const slug of slugs) {
      if (!SLUG_TO_ARCHETYPE_ID.has(slug)) continue
      const dir = join(overlayRoot, slug)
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
  const warnings: string[] = []
  const mergedWorkflows: WorkflowSpec[] = [...base.workflows]
  const knownWorkflowIds = new Set(base.workflows.map((w) => w.id))
  const mutable = new Map(base.blueprints.map((bp) => [bp.id, cloneBlueprint(bp)]))
  let overlayFileCount = 0
  let hasLayer2Applied = false

  // Backward compatibility: legacy <dataDir>/规则.json quote.* overrides apply to fixed-delivery
  try {
    const legacyRules = await loadRules(dataDir)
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
          fixedState.overriddenKeys.add(k)
          fixedState.origin = 'company-config'
        }
      }
    }
  } catch {
    // loadRules already reports warnings to its own callers.
  }

  // Layer 1: strict data-only <dataDir>/定制叠加/archetypes/<slug>/*.override.json
  const overlayDir = join(dataDir, OVERLAY_REL_DIR)
  let realRoot: string | null = null
  let hasOverlayDir = false
  if (hasSymlinkSegmentSync(dataDir, OVERLAY_REL_DIR)) {
    warnings.push(`硬约束 9：定制叠加/archetypes 路径含符号链接，已拒绝加载`)
  } else {
    try {
      realRoot = await realpath(dataDir)
      const lst = await lstat(overlayDir)
      if (lst.isSymbolicLink()) {
        warnings.push(`定制叠加/archetypes 为符号链接，已按硬约束 9 拒绝加载`)
      } else if (!lst.isDirectory()) {
        warnings.push(`定制叠加/archetypes 不是目录，已跳过`)
      } else {
        const realOverlay = await realpath(overlayDir)
        if (!isPathInside(realRoot, realOverlay)) {
          warnings.push(`定制叠加/archetypes 真实路径越出数据目录，已拒绝加载`)
        } else {
          hasOverlayDir = true
        }
      }
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
      if (code !== 'ENOENT') {
        warnings.push(`无法读取 定制叠加/archetypes：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  if (hasOverlayDir && realRoot !== null) {
    let slugs: string[] = []
    try {
      slugs = (await readdir(overlayDir)).sort()
    } catch {
      slugs = []
    }
    for (const slug of slugs) {
      const archId = SLUG_TO_ARCHETYPE_ID.get(slug)
      const slugDir = join(overlayDir, slug)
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
      const realSlugDir = await realpath(slugDir)
      if (!isPathInside(realRoot, realSlugDir)) {
        warnings.push(`定制叠加/archetypes/${slug} 真实路径越出数据目录，已拒绝`)
        continue
      }
      const state = mutable.get(archId)
      if (!state) continue
      const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
      const files = (await readdir(slugDir)).sort()

      for (const fileName of files) {
        const relLabel = `定制叠加/archetypes/${slug}/${fileName}`
        const filePath = join(slugDir, fileName)
        const pushSlugWarning = (msg: string) => {
          warnings.push(msg)
          state.overlayWarningCount += 1
        }
        if (!ALLOWED_OVERRIDE_FILES.has(fileName)) {
          pushSlugWarning(`硬约束 9：${relLabel} 不在 *.override.json 纯数据白名单内，已拒绝加载`)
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
        const realFile = await realpath(filePath)
        if (!isPathInside(realRoot, realFile)) {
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
            if (!state.attachedWorkflowIds.includes(id)) state.attachedWorkflowIds.push(id)
          }
        }
      }
    }
  }

  // Layer 2: trusted companion Bundle registrations (`ctx.dealsArchetypes`).
  const l2Snapshot = options.registry?.getSnapshot()
  if (l2Snapshot) {
    for (const w of l2Snapshot.warnings) warnings.push(w)
    if (l2Snapshot.activeKernels.size > 0) hasLayer2Applied = true
    for (const entry of l2Snapshot.entries) {
      for (const wf of entry.workflows) {
        const idx = mergedWorkflows.findIndex((existing) => existing.id === wf.id)
        if (idx >= 0) mergedWorkflows[idx] = wf
        else mergedWorkflows.push(wf)
        knownWorkflowIds.add(wf.id)
        hasLayer2Applied = true
      }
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
            if (!state.attachedWorkflowIds.includes(id)) state.attachedWorkflowIds.push(id)
            state.origin = 'company-config'
            hasLayer2Applied = true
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
    workflows: mergedWorkflows,
    blueprints: mergedBlueprints,
    warnings,
    overlayFileCount,
    overlayStatus,
  }
}

export async function buildArchetypeProjection(
  dataDir: string,
  options: LoadArchetypeOptions = {},
): Promise<ArchetypeProjection> {
  const loaded = await loadArchetypeBlueprints(dataDir, options)
  const items: ArchetypeProjectionItem[] = loaded.blueprints.map((bp) => {
    const customized = isBlueprintCustomized(bp)
    return {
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
      defaultWorkflowIds: bp.defaultWorkflowIds,
      attachedWorkflowIds: bp.attachedWorkflowIds,
    }
  })

  return {
    schemaVersion: 1,
    stages: loaded.stages,
    blueprints: items,
    workflows: loaded.workflows.map(({ skillMarkdown: _omitted, ...rest }) => rest),
    warnings: loaded.warnings,
    overlayStatus: loaded.overlayStatus,
    overlayFileCount: loaded.overlayFileCount,
  }
}
