/**
 * 从仓库真实演示工作区与真实确定性引擎提取快照、全部已验证原件、规则与真实文件树预览，
 * 生成零手抄假数字、零绝对路径泄漏的 prototype/generated-data.ts。
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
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
const AS_OF = '2026-12-18'
const MAX_PREVIEW_CHARS = 4000

const { buildHomeSnapshot } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/home.ts')).href
)
const { readOriginalEvidence } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/evidence-view.ts')).href
)
const { loadRules } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/rules.ts')).href
)

export interface EvidenceRef {
  kind: string
  file: string
  locator?: string
  excerpt: string
  verified: boolean
  reason?: string
  origin?: string
  sourceType?: string
  format?: string
  sheet?: string
  row?: number
  columns?: string[]
  evidenceId: string
}

export interface WorkspaceFileEntry {
  path: string
  dir: string
  name: string
  ext: string
  bytes: number
  lines: number
  truncated: boolean
  preview: string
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
    if (!out.has(record.evidenceId)) {
      out.set(record.evidenceId, record as unknown as EvidenceRef)
    }
  }
  for (const child of Object.values(record)) {
    collectEvidences(child, out, seen)
  }
}

function collectWorkspaceFiles(rootDir: string, currentDir = rootDir, out: WorkspaceFileEntry[] = []): WorkspaceFileEntry[] {
  const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const abs = join(currentDir, entry.name)
    if (entry.isDirectory()) {
      collectWorkspaceFiles(rootDir, abs, out)
      continue
    }
    if (!entry.isFile()) continue
    const rel = relative(rootDir, abs).replace(/\\/g, '/')
    const dotIdx = entry.name.lastIndexOf('.')
    const ext = dotIdx >= 0 ? entry.name.slice(dotIdx).toLowerCase() : ''
    if (!['.md', '.csv', '.json', '.txt'].includes(ext)) continue
    const st = statSync(abs)
    const raw = readFileSync(abs, 'utf8')
    const lines = raw === '' ? 0 : raw.split(/\r?\n/).length
    const truncated = raw.length > MAX_PREVIEW_CHARS
    const preview = truncated ? raw.slice(0, MAX_PREVIEW_CHARS) : raw
    const slashIdx = rel.lastIndexOf('/')
    out.push({
      path: rel,
      dir: slashIdx >= 0 ? rel.slice(0, slashIdx) : '',
      name: entry.name,
      ext,
      bytes: st.size,
      lines,
      truncated,
      preview,
    })
  }
  return out
}

export async function extractSnapshotFile(): Promise<{
  evidenceCount: number
  fileCount: number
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
    const ev = evidenceMap.get(id)!
    const orig = await readOriginalEvidence(DATA_DIR, ev)
    originalsById[id] = orig
  }

  const readByFile = new Map<string, Record<string, unknown>>()
  const skippedList: Record<string, unknown>[] = []
  const skippedSeen = new Set<string>()
  for (const section of [snapshot.overview, snapshot.health, snapshot.quotes]) {
    for (const entry of section?.sources?.read ?? []) {
      const key = String(entry.file ?? '')
      if (key && !readByFile.has(key)) readByFile.set(key, entry)
    }
    for (const entry of section?.sources?.skipped ?? []) {
      const key = `${String(entry.file ?? '')}|${String(entry.reason ?? '')}`
      if (!skippedSeen.has(key)) {
        skippedSeen.add(key)
        skippedList.push(entry)
      }
    }
  }

  const workspaceFiles = collectWorkspaceFiles(DATA_DIR).sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))

  const sanitizedSnapshot = {
    ...snapshot,
    dataDir: 'deals-workspace/生意管家',
  }

  const effectiveRules = {
    ...loadedRules.rules,
    quote: { ...loadedRules.rules.quote },
    risk: { ...loadedRules.rules.risk },
    stageProbabilitiesBps: { ...loadedRules.rules.stageProbabilitiesBps },
  }

  const sourceManifest = {
    read: [...readByFile.values()].sort((a, b) => String(a.file).localeCompare(String(b.file))),
    skipped: skippedList,
    rulesSource: loadedRules.source ?? null,
    rulesWarnings: [...(loadedRules.warnings ?? [])],
    rulesOverrides: loadedRules.overrides ?? {},
    effectiveRules,
  }

  const content = [
    '// AUTO-GENERATED from deals-workspace/生意管家 via buildHomeSnapshot, readOriginalEvidence & loadRules.',
    '// Do not edit by hand; rerun `node _backlog/research/executive-shell-and-workbench-ux/prototype/extract-snapshot.ts` or `build.ts`.',
    `export const REAL_SNAPSHOT = ${JSON.stringify(sanitizedSnapshot, null, 2)} as const;`,
    `export const REAL_ORIGINALS: Record<string, Record<string, unknown>> = ${JSON.stringify(originalsById, null, 2)};`,
    `export const REAL_SOURCES = ${JSON.stringify(sourceManifest, null, 2)} as const;`,
    `export const REAL_FILES = ${JSON.stringify(workspaceFiles, null, 2)} as const;`,
    '',
  ].join('\n')

  writeFileSync(OUT_FILE, content, 'utf8')
  const bytes = Buffer.byteLength(content, 'utf8')
  return { evidenceCount: sortedIds.length, fileCount: workspaceFiles.length, bytes, outFile: OUT_FILE }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = await extractSnapshotFile()
  process.stdout.write(
    `Extracted ${result.evidenceCount} originals & ${result.fileCount} files → ${result.outFile} (${result.bytes} bytes)\n`,
  )
}
