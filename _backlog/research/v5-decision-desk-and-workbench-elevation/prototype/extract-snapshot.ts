/**
 * 从仓库真实演示工作区与真实确定性引擎提取 V5 HTML 底站快照（2026-12-21）、
 * 全部已验证原件与规则口径，输出零绝对路径泄漏的 `prototype/generated-data.ts`。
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
const AS_OF = '2026-12-21'

const { buildHomeSnapshot } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/home.ts')).href
)
const { readOriginalEvidence } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/evidence-view.ts')).href
)
const { loadRules } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/rules.ts')).href
)

interface EvidenceRef {
  kind: string
  file: string
  locator?: string
  excerpt: string
  verified: boolean
  evidenceId: string
}

function collectEvidences(value: unknown, out: Map<string, EvidenceRef>, seen = new WeakSet<object>()): void {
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
    if (!out.has(record.evidenceId)) out.set(record.evidenceId, record as unknown as EvidenceRef)
  }
  for (const child of Object.values(record)) collectEvidences(child, out, seen)
}

export async function extractSnapshotFile(): Promise<{
  tableCount: number
  docCount: number
  evidenceCount: number
  bytes: number
  outFile: string
}> {
  const loadedRules = await loadRules(DATA_DIR)
  const snapshot = await buildHomeSnapshot(DATA_DIR, { asOf: AS_OF, demo: true })
  const evidenceMap = new Map<string, EvidenceRef>()
  collectEvidences(snapshot, evidenceMap)

  const originalsById: Record<string, unknown> = {}
  const sortedIds = [...evidenceMap.keys()].sort()
  for (const id of sortedIds) {
    originalsById[id] = await readOriginalEvidence(DATA_DIR, evidenceMap.get(id)!)
  }

  const readTables = new Set<string>()
  const readDocs = new Set<string>()
  const readSnaps = new Set<string>()
  const skippedList: Record<string, unknown>[] = []
  const skippedSeen = new Set<string>()
  for (const section of [snapshot.overview, snapshot.health, snapshot.quotes]) {
    for (const entry of section?.sources?.read ?? []) {
      const f = String(entry.file ?? '')
      if (!f) continue
      if (entry.kind === 'table') readTables.add(f)
      else if (entry.kind === 'document') readDocs.add(f)
      else if (entry.kind === 'snapshot') readSnaps.add(f)
    }
    for (const entry of section?.sources?.skipped ?? []) {
      const key = `${String(entry.file ?? '')}|${String(entry.reason ?? '')}`
      if (!skippedSeen.has(key)) {
        skippedSeen.add(key)
        skippedList.push(entry)
      }
    }
  }

  const sanitizedSnapshot = {
    ...snapshot,
    dataDir: 'deals-workspace/生意管家',
  }
  const sourceManifest = {
    tables: [...readTables].sort(),
    docs: [...readDocs].sort(),
    snapshots: [...readSnaps].sort(),
    skipped: skippedList,
    rulesSource: loadedRules.source ?? 'default',
    effectiveRules: {
      quote: { ...loadedRules.rules.quote },
      risk: { ...loadedRules.rules.risk },
      stageProbabilitiesBps: { ...loadedRules.rules.stageProbabilitiesBps },
    },
  }

  const content = [
    '// AUTO-GENERATED from deals-workspace/生意管家 via buildHomeSnapshot, readOriginalEvidence & loadRules.',
    '// Do not edit by hand; rerun `node _backlog/research/v5-decision-desk-and-workbench-elevation/prototype/build.ts`.',
    `export const REAL_SNAPSHOT = ${JSON.stringify(sanitizedSnapshot, null, 2)} as const;`,
    `export const REAL_ORIGINALS: Record<string, Record<string, unknown>> = ${JSON.stringify(originalsById, null, 2)};`,
    `export const REAL_SOURCES = ${JSON.stringify(sourceManifest, null, 2)} as const;`,
    '',
  ].join('\n')

  writeFileSync(OUT_FILE, content, 'utf8')
  return {
    tableCount: readTables.size,
    docCount: readDocs.size,
    evidenceCount: sortedIds.length,
    bytes: Buffer.byteLength(content, 'utf8'),
    outFile: OUT_FILE,
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const res = await extractSnapshotFile()
  process.stdout.write(
    `Extracted ${res.tableCount} tables, ${res.docCount} docs, ${res.evidenceCount} originals → ${res.outFile} (${res.bytes} bytes)\n`,
  )
}
