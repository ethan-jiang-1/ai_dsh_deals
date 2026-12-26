/**
 * Extracts real V9 prototype data from `deals-workspace/生意管家/` using the real
 * repository engine (`buildHomeSnapshot`, `readOriginalEvidence`, `loadRules`).
 *
 * Guarantees:
 * - Zero private home paths in generated output (verified before write).
 * - Deduplicates table evidence rows by `(kind, file, sheet, locator)` keeping
 *   the widest-column excerpt (single-source V9 fix preview).
 * - Computes honest `customized` parity for archetypes (compares against Layer 0 defaults).
 */
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function findRepoRoot(start: string): string {
  let dir = resolve(start)
  while (true) {
    if (existsSync(resolve(dir, 'packages/dsh-deals-butler/package.json'))) return dir
    const parent = dirname(dir)
    if (parent === dir) throw new Error(`Cannot locate repository root from ${start}`)
    dir = parent
  }
}

const PROTO_DIR = import.meta.dirname
const REPO_ROOT = findRepoRoot(PROTO_DIR)
const DATA_DIR = resolve(REPO_ROOT, 'deals-workspace/生意管家')
const OUT_FILE = resolve(PROTO_DIR, 'generated-data.ts')
const AS_OF = '2026-12-26'

const { buildHomeSnapshot } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/home.ts')).href
)
const { readOriginalEvidence } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/evidence-view.ts')).href
)
const { loadRules } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/rules.ts')).href
)

interface RawEvidence {
  readonly kind: string
  readonly file: string
  readonly locator?: string
  readonly excerpt: string
  readonly verified: boolean
  readonly format?: string
  readonly sheet?: string
  readonly row?: number
  readonly columns?: readonly string[]
  readonly reason?: string
  readonly origin?: string
  readonly sourceType?: string
  readonly evidenceId?: string
}

interface RawDeal {
  readonly id: string
  readonly sourceId?: string | null
  readonly quoteId?: string | null
  readonly name: string
  readonly displayName?: string
  readonly customer: string
  readonly owner: string
  readonly stage: string
  readonly stageCode?: string
  readonly stageText?: string
  readonly tone: string
  readonly archetypeId: string
  readonly disambiguationTag?: string | null
  readonly amountCents: number | null
  readonly quoteAmountCents: number | null
  readonly receivedCents: number | null
  readonly scheduledOutstandingCents: number | null
  readonly unscheduledCents: number | null
  readonly overdueCents: number | null
  readonly maxOverdueDays: number
  readonly missingContractRecord?: boolean
  readonly missingCondition: string
  readonly decisionMakerSeen: string
  readonly budgetSeen: string
  readonly expectedDate: string | null
  readonly signedDate: string | null
  readonly healthLabel?: string | null
  readonly flaggedRiskCount?: number
  readonly primaryWorkflowId?: string | null
  readonly quoteSummary: Record<string, unknown> | null
  readonly pastMeta: Record<string, unknown> | null
  readonly risks: readonly Record<string, unknown>[]
  readonly qualification: readonly Record<string, unknown>[]
  readonly payments: readonly Record<string, unknown>[]
  readonly evidences: readonly RawEvidence[]
}

function dedupeDealEvidences(items: readonly RawEvidence[]): RawEvidence[] {
  const out: RawEvidence[] = []
  const indexByKey = new Map<string, number>()
  for (const item of items) {
    const key = item.kind === 'table'
      ? `${item.kind}\0${item.file}\0${item.sheet ?? ''}\0${item.locator ?? ''}`
      : `${item.kind}\0${item.file}\0${item.locator ?? ''}\0${item.excerpt}`
    const existingIdx = indexByKey.get(key)
    if (existingIdx === undefined) {
      indexByKey.set(key, out.length)
      out.push(item)
      continue
    }
    if (item.kind === 'table') {
      const prev = out[existingIdx]
      const prevCols = prev.columns?.length ?? 0
      const curCols = item.columns?.length ?? 0
      if (curCols > prevCols || (curCols === prevCols && item.excerpt.length > prev.excerpt.length)) {
        out[existingIdx] = item
      }
    }
  }
  return out
}

function collectEvidences(value: unknown, out: Map<string, RawEvidence>, seen = new WeakSet<object>()): void {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidences(item, out, seen)
    return
  }
  if (value === null || typeof value !== 'object') return
  if (seen.has(value)) return
  seen.add(value)
  const record = value as Record<string, unknown>
  if (
    typeof record.evidenceId === 'string' &&
    typeof record.kind === 'string' &&
    typeof record.file === 'string' &&
    typeof record.excerpt === 'string' &&
    typeof record.verified === 'boolean'
  ) {
    if (!out.has(record.evidenceId)) {
      out.set(record.evidenceId, record as unknown as RawEvidence)
    }
  }
  for (const child of Object.values(record)) {
    collectEvidences(child, out, seen)
  }
}

function stripAbsolutePaths(val: unknown): unknown {
  if (typeof val === 'string') {
    return val.replaceAll(DATA_DIR, 'deals-workspace/生意管家').replaceAll(REPO_ROOT, '.')
  }
  if (Array.isArray(val)) return val.map(stripAbsolutePaths)
  if (val !== null && typeof val === 'object') {
    const res: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (k === 'dataDir' || k === 'expectedWorkspaceDir' || k === 'workspaceBinding') continue
      res[k] = stripAbsolutePaths(v)
    }
    return res
  }
  return val
}

function serializeBigIntSafe(value: unknown): string {
  return JSON.stringify(
    value,
    (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v),
    2,
  )
}

export async function extractV9Data(): Promise<{
  dealsCount: number
  quotesCount: number
  sourceCount: number
  evidenceCount: number
  dedupedRemoved: number
  outFile: string
}> {
  const loadedRules = await loadRules(DATA_DIR)
  const snapshot = await buildHomeSnapshot(DATA_DIR, { asOf: AS_OF, demo: true })

  const rawDeals = (snapshot.dealBoard?.deals ?? []) as RawDeal[]
  let rawEvTotal = 0
  let dedupedEvTotal = 0
  const deals = rawDeals.map((d) => {
    const rawList = Array.isArray(d.evidences) ? d.evidences : []
    rawEvTotal += rawList.length
    const deduped = dedupeDealEvidences(rawList)
    dedupedEvTotal += deduped.length
    return {
      ...d,
      evidences: deduped,
    }
  })

  const sourceMap = new Map<string, { file: string; kind: string; rows: number | null; origin: string; sourceType: string }>()
  for (const section of [snapshot.overview, snapshot.health, snapshot.quotes]) {
    for (const entry of section?.sources?.read ?? []) {
      const file = String(entry?.file ?? '')
      if (!file) continue
      const key = `${entry?.kind ?? 'table'}|${file}`
      if (!sourceMap.has(key)) {
        sourceMap.set(key, {
          file,
          kind: String(entry?.kind ?? 'table'),
          rows: typeof entry?.rows === 'number' ? entry.rows : null,
          origin: String(entry?.origin ?? ''),
          sourceType: String(entry?.sourceType ?? ''),
        })
      }
    }
  }
  const sourceFiles = [...sourceMap.values()].sort((a, b) => a.file.localeCompare(b.file, 'zh-CN'))

  const evidenceMap = new Map<string, RawEvidence>()
  collectEvidences({ deals, quotes: snapshot.quotes?.quotes ?? [], overview: snapshot.overview }, evidenceMap)
  const originalsById: Record<string, unknown> = {}
  for (const id of [...evidenceMap.keys()].sort()) {
    const ev = evidenceMap.get(id)!
    const orig = await readOriginalEvidence(DATA_DIR, ev)
    originalsById[id] = stripAbsolutePaths(orig)
  }

  const rawArch = snapshot.archetypes as {
    overlayStatus?: string
    blueprints?: readonly {
      id: string
      slug: string
      code: string
      nameZh: string
      summaryZh: string
      primaryMetricLabelZh: string
      primaryDirection: string
      defaultThresholds: Record<string, number>
      thresholds: Record<string, number>
      formulaSteps: readonly { order: number; title: string; expr: string; note?: string }[]
      clauseRules: readonly { id: string; label: string; severity: string }[]
      pitfalls: readonly string[]
      attachedWorkflowIds: readonly string[]
      isFallback?: boolean
    }[]
    workflows?: readonly { id: string; v2Summary?: { steps: readonly { stepId: string; wave: number; titleZh: string; invariantCheckCount: number; policyCheckCount: number }[] } }[]
  } | undefined

  const wfMap = new Map<string, { id: string; v2Summary?: { steps: readonly { stepId: string; wave: number; titleZh: string; invariantCheckCount: number; policyCheckCount: number }[] } }>()
  for (const wf of rawArch?.workflows ?? []) wfMap.set(wf.id, wf)

  const archetypes = (rawArch?.blueprints ?? []).map((bp) => {
    const changedKeys = Object.keys(bp.thresholds ?? {}).filter(
      (k) => bp.thresholds[k] !== bp.defaultThresholds[k],
    )
    const attachedWf = bp.attachedWorkflowIds.map((id) => wfMap.get(id)).find((w) => w?.v2Summary !== undefined)
    return {
      id: bp.id,
      slug: bp.slug,
      code: bp.code,
      nameZh: bp.nameZh,
      summaryZh: bp.summaryZh,
      primaryMetricLabelZh: bp.primaryMetricLabelZh,
      primaryDirection: bp.primaryDirection,
      isFallback: Boolean(bp.isFallback),
      hasTrueOverride: changedKeys.length > 0,
      hasV2Workflow: Boolean(attachedWf),
      defaultThresholds: bp.defaultThresholds,
      thresholds: bp.thresholds,
      formulaSteps: bp.formulaSteps,
      clauseRules: bp.clauseRules,
      pitfalls: bp.pitfalls,
      attachedWorkflowIds: bp.attachedWorkflowIds,
      workflowSteps: attachedWf?.v2Summary?.steps ?? [],
    }
  })

  const payload = stripAbsolutePaths({
    asOf: AS_OF,
    quarter: snapshot.quarter,
    demo: true,
    dataDirLabel: 'deals-workspace/生意管家',
    rules: loadedRules.rules,
    overviewFigures: {
      targetCents: snapshot.overview?.figures?.targetCents ?? null,
      signedCents: snapshot.overview?.figures?.signedCents ?? null,
      highConfidenceCents: snapshot.overview?.figures?.highConfidenceCents ?? null,
      gapCents: snapshot.overview?.figures?.gapCents ?? null,
      overdueCents: snapshot.overview?.collections?.overdueCents ?? null,
      quarterOutstandingCents: snapshot.overview?.collections?.outstandingCents ?? null,
    },
    cashSummary: snapshot.dealBoard?.cashSummary ?? null,
    calmLead: snapshot.dealBoard?.calmLead ?? null,
    cashTimeline: snapshot.dealBoard?.cashTimeline ?? [],
    deals,
    quotes: snapshot.quotes?.quotes ?? [],
    archetypes,
    overlayStatus: rawArch?.overlayStatus ?? 'none',
    rulesSourceCombined: '规则.json + 定制叠加（当前无差异）',
    sourceFiles,
    originalsById,
  })

  const content = [
    '// Auto-generated by extract-data.ts from real deals-workspace/生意管家 & real engine.',
    '// Do not edit by hand.',
    `export const V9_DATA = ${serializeBigIntSafe(payload)};`,
    '',
  ].join('\n')

  if (/(?:[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/)(?!(?:boss|user|example|Shared)(?:[\\/]|$))/.test(content)) {
    throw new Error('Refusing to write generated-data.ts: detected private host path!')
  }

  writeFileSync(OUT_FILE, content, 'utf8')
  return {
    dealsCount: deals.length,
    quotesCount: (snapshot.quotes?.quotes ?? []).length,
    sourceCount: sourceFiles.length,
    evidenceCount: Object.keys(originalsById).length,
    dedupedRemoved: rawEvTotal - dedupedEvTotal,
    outFile: OUT_FILE,
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const res = await extractV9Data()
  console.log(
    `extract-data: ${res.dealsCount} deals, ${res.quotesCount} quotes, ${res.sourceCount} business files, ${res.evidenceCount} originals, deduped ${res.dedupedRemoved} dup table rows -> ${res.outFile}`,
  )
}
