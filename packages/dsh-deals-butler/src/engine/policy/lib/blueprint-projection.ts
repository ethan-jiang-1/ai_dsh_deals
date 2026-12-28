/**
 * Host snapshot projection builder for archetypes, boss-safe role summaries,
 * and Layer-1 override history metadata.
 */
import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ALLOWED_OVERRIDE_FILES,
  type ArchetypeProjection,
  type ArchetypeProjectionItem,
  type ArchetypeRoleSummarySpec,
  type WorkflowProjectionItem,
  type WorkflowStageId,
} from './types-and-aliases.ts'
import { isBlueprintCustomized } from './effective-policy.ts'
import { OVERLAY_REL_DIR, hasSymlinkSegmentSync } from './blueprint-fs.ts'
import { loadArchetypeBlueprints, type LoadArchetypeOptions, type LoadedArchetypesBundle } from './blueprint-merge.ts'
import { confineRootDir, isPathInside, realpathInside } from '../../safe-path.ts'

const ROLE_SUMMARY_TECH_RE = /`[^`]*(?:[A-Za-z0-9_.\/[\]{}:<>-])[^`]*`|\b[a-z][a-z0-9_-]*\b|\b[a-z]+[A-Z][A-Za-z0-9]*\b|\b[A-Za-z]+_[A-Za-z0-9_]+\b|\b\d{2}[a-z]?-[a-z][a-z-]*\b|\[\]|\{|\}|→/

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
    let used = 2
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
  const serializedBytes = () => Buffer.byteLength(JSON.stringify({ duty, checks, bans }), 'utf8')
  while (serializedBytes() > 512 && checks.length > 1) checks.pop()
  while (serializedBytes() > 512 && bans.length > 1) bans.pop()
  if (serializedBytes() > 512) {
    const restBytes = Buffer.byteLength(JSON.stringify({ duty: '', checks, bans }), 'utf8')
    duty = clipJsonString(duty, Math.max(2, 512 - restBytes + 2))
  }
  while (serializedBytes() > 512 && bans.length > 0) bans.pop()
  while (serializedBytes() > 512 && checks.length > 0) checks.pop()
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
  options: LoadArchetypeOptions & { readonly loaded?: LoadedArchetypesBundle } = {},
): Promise<ArchetypeProjection> {
  const loaded = options.loaded ?? await loadArchetypeBlueprints(dataDir, options)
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
