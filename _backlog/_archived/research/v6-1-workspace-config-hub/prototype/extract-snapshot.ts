/**
 * 从仓库真实演示工作区与真实确定性引擎提取 V6.1 全幅配置中心 HTML 底站所需真实快照，
 * 输出零绝对路径泄漏的 `prototype/generated-data.ts`。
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
const { loadRules } = await import(
  pathToFileURL(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/rules.ts')).href
)

export async function extractSnapshotFile(): Promise<{
  tableCount: number
  docCount: number
  snapshotCount: number
  skippedCount: number
}> {
  const loadedRules = await loadRules(DATA_DIR)
  const snapshot = await buildHomeSnapshot(DATA_DIR, { asOf: AS_OF, demo: true })

  const tables = new Map<string, { file: string; format: string; rows: number | null; sheet?: string }>()
  const docs = new Map<string, { file: string; sourceType: string }>()
  const snapshots = new Map<string, { file: string }>()
  const skipped = new Map<string, { file: string; reason: string }>()

  for (const part of [snapshot.overview, snapshot.health, snapshot.quotes]) {
    for (const item of part?.sources?.read ?? []) {
      const f = String(item.file ?? '')
      if (!f) continue
      if (item.kind === 'table' && !tables.has(f)) {
        tables.set(f, {
          file: f,
          format: String(item.format ?? 'csv'),
          rows: Number.isInteger(item.rows) ? Number(item.rows) : null,
          ...(item.sheet ? { sheet: String(item.sheet) } : {}),
        })
      } else if (item.kind === 'document' && !docs.has(f)) {
        docs.set(f, { file: f, sourceType: String(item.sourceType ?? 'document') })
      } else if (item.kind === 'snapshot' && !snapshots.has(f)) {
        snapshots.set(f, { file: f })
      }
    }
    for (const item of part?.sources?.skipped ?? []) {
      const f = String(item.file ?? '')
      const r = String(item.reason ?? '')
      const key = `${f}|${r}`
      if (!skipped.has(key)) skipped.set(key, { file: f, reason: r })
    }
  }

  const payload = {
    asOf: snapshot.asOf,
    quarter: snapshot.quarter,
    generatedAt: snapshot.generatedAt,
    demo: true,
    rulesSource: snapshot.overview?.rulesSource ?? { file: '规则.json', status: 'read' },
    effectiveRules: loadedRules.rules,
    rulesOverrides: loadedRules.overrides,
    overview: {
      figures: snapshot.overview?.figures ?? {},
      thresholdPreviewPool: snapshot.overview?.thresholdPreviewPool ?? [],
      collections: snapshot.overview?.collections ?? { items: [] },
      weekOverWeek: snapshot.overview?.weekOverWeek ?? { changes: [] },
      unknowns: snapshot.overview?.unknowns ?? [],
      assumptions: snapshot.overview?.assumptions ?? [],
    },
    health: {
      attentionCount: Array.isArray(snapshot.health?.attention) ? snapshot.health.attention.length : 0,
      unknowns: snapshot.health?.unknowns ?? [],
      assumptions: snapshot.health?.assumptions ?? [],
    },
    quotes: {
      rejectCount: Array.isArray(snapshot.quotes?.quotes)
        ? snapshot.quotes.quotes.filter((q: any) => q.verdict === '不能接').length
        : 0,
      unknowns: snapshot.quotes?.unknowns ?? [],
      assumptions: snapshot.quotes?.assumptions ?? [],
    },
    lineage: {
      tables: [...tables.values()],
      docs: [...docs.values()],
      snapshots: [...snapshots.values()],
      skipped: [...skipped.values()],
    },
  }

  const out = [
    '// Auto-generated from deals-workspace/生意管家 via real engine.',
    '// Do not edit by hand; rerun `node _backlog/research/v6-1-workspace-config-hub/prototype/build.ts`.',
    `export const V61_SNAPSHOT = ${JSON.stringify(payload, null, 2)} as const;`,
    '',
  ].join('\n')
  writeFileSync(OUT_FILE, out, 'utf8')

  return {
    tableCount: tables.size,
    docCount: docs.size,
    snapshotCount: snapshots.size,
    skippedCount: skipped.size,
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const res = await extractSnapshotFile()
  process.stdout.write(`Extracted V6.1 snapshot: ${JSON.stringify(res)}\n`)
}
