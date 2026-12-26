/**
 * Single owner for deterministic read-only ledger signatures shared between
 * Host `/deals-butler/snapshot` and Tool `output.presentationMeta`.
 *
 * Hashes `asOf`, `quarter`, and the content digests of key table/rule/cache files
 * strictly within `dataDir` containment (fail-closed on symlinks/escapes) so
 * same-day edits trigger a non-destructive drift warning without leaking
 * out-of-sandbox files.
 */
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, join, posix, resolve } from 'node:path'
import { ALLOWED_OVERRIDE_FILES, MAX_OVERRIDE_BYTES, SLUG_TO_ARCHETYPE_ID } from './declarative-eval.ts'
import { isPathInside } from './safe-path.ts'
import { MAX_REMOTE_CACHE_FILE_BYTES, parseRemoteFrontmatter } from './remote-cache.ts'
import { quarterOfDate } from './dates.ts'

const SIGNATURE_FILES = [
  '规则.json',
  '销售/目标.csv',
  '销售/目标.xlsx',
  '销售/商机表.csv',
  '销售/商机表.xlsx',
  '销售/合同.csv',
  '销售/合同.xlsx',
  '销售/回款计划.csv',
  '销售/回款计划.xlsx',
  '销售/互动态.csv',
  '销售/互动态.xlsx',
  '销售/信号.csv',
  '销售/信号.xlsx',
  '报价/报价单.csv',
  '报价/报价单.xlsx',
  '报价/历史项目.csv',
  '报价/历史项目.xlsx',
  '财务/应收对账.csv',
  '财务/应收对账.xlsx',
  '原始资料/L1/来源状态.json',
  '数据源映射.json',
  'readonly-guard-policy.json',
  '缓存/L0/商机表.csv',
  '缓存/L0/来源元数据.json',
]

const REMOTE_L1_DIR = '缓存/L1'
const LOCAL_L1_DIR = '原始资料/L1'
const OVERLAY_ARCHETYPES_DIR = '定制叠加/archetypes'
const REMOTE_L1_EXTS = new Set(['.md', '.markdown', '.txt'])
const MAX_REMOTE_L1_DEPTH = 2
const MAX_REMOTE_L1_FILES = 50
const MAX_LOCAL_L1_DEPTH = 5
const MAX_LOCAL_L1_FILES = 100
const MAX_LOCAL_L1_FILE_BYTES = 2 * 1024 * 1024
const MAX_OVERLAY_OVERRIDE_FILES = 64

function collectLocalL1Files(rootDir: string, realRoot: string): string[] {
  const out: string[] = []
  if (hasSymlinkComponent(rootDir, LOCAL_L1_DIR)) return out

  function walk(relDir: string, depth: number): void {
    if (depth > MAX_LOCAL_L1_DEPTH || out.length >= MAX_LOCAL_L1_FILES) return
    const absDir = resolve(rootDir, relDir)
    let lst
    try {
      lst = lstatSync(absDir)
    } catch {
      return
    }
    if (lst.isSymbolicLink() || !lst.isDirectory()) return
    let realDir: string
    try {
      realDir = realpathSync(absDir)
    } catch {
      return
    }
    if (!isPathInside(realRoot, realDir)) return
    let entries
    try {
      entries = readdirSync(realDir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (out.length >= MAX_LOCAL_L1_FILES) break
      if (entry.isSymbolicLink()) continue
      const childRel = posix.join(relDir, entry.name)
      if (entry.isDirectory()) {
        walk(childRel, depth + 1)
      } else if (entry.isFile() && REMOTE_L1_EXTS.has(extname(entry.name).toLowerCase())) {
        try {
          const abs = resolve(rootDir, childRel)
          const fileLst = lstatSync(abs)
          if (fileLst.isSymbolicLink() || !fileLst.isFile() || fileLst.size > MAX_LOCAL_L1_FILE_BYTES) continue
          out.push(childRel)
        } catch {
          continue
        }
      }
    }
  }

  walk(LOCAL_L1_DIR, 0)
  return out
}

function collectArchetypeOverlayFiles(rootDir: string, realRoot: string): string[] {
  const out: string[] = []
  if (hasSymlinkComponent(rootDir, OVERLAY_ARCHETYPES_DIR)) return out
  const absBase = resolve(rootDir, OVERLAY_ARCHETYPES_DIR)
  let baseLst
  try {
    baseLst = lstatSync(absBase)
  } catch {
    return out
  }
  if (baseLst.isSymbolicLink() || !baseLst.isDirectory()) return out
  let realBase: string
  try {
    realBase = realpathSync(absBase)
  } catch {
    return out
  }
  if (!isPathInside(realRoot, realBase)) return out
  let slugs: string[]
  try {
    slugs = readdirSync(realBase).sort()
  } catch {
    return out
  }
  for (const slug of slugs) {
    if (out.length >= MAX_OVERLAY_OVERRIDE_FILES) break
    if (!SLUG_TO_ARCHETYPE_ID.has(slug)) continue
    const slugRel = posix.join(OVERLAY_ARCHETYPES_DIR, slug)
    const slugAbs = resolve(rootDir, slugRel)
    try {
      const slst = lstatSync(slugAbs)
      if (slst.isSymbolicLink() || !slst.isDirectory()) continue
      const realSlug = realpathSync(slugAbs)
      if (!isPathInside(realRoot, realSlug)) continue
      const files = readdirSync(realSlug).filter((name) => ALLOWED_OVERRIDE_FILES.has(name)).sort()
      for (const file of files) {
        if (out.length >= MAX_OVERLAY_OVERRIDE_FILES) break
        const childRel = posix.join(slugRel, file)
        const childAbs = resolve(rootDir, childRel)
        const clst = lstatSync(childAbs)
        if (clst.isSymbolicLink() || !clst.isFile() || clst.size > MAX_OVERRIDE_BYTES) continue
        out.push(childRel)
      }
    } catch {
      continue
    }
  }
  return out
}

function hasSymlinkComponent(rootDir: string, relPath: string): boolean {
  const parts = relPath.split('/').filter(Boolean)
  let current = rootDir
  for (const part of parts) {
    current = join(current, part)
    try {
      const lst = lstatSync(current)
      if (lst.isSymbolicLink()) return true
    } catch {
      return false
    }
  }
  return false
}

function hashContainedFile(hash: ReturnType<typeof createHash>, rootDir: string, realRoot: string, rel: string): void {
  const abs = resolve(rootDir, rel)
  try {
    const realFile = realpathSync(abs)
    if (!isPathInside(realRoot, realFile)) return
    const info = statSync(realFile)
    if (!info.isFile()) return
    // In-root symlinks are allowed (loadTable reads them too); out-of-root
    // links were rejected above. Always hash content: legal tables reach 5 MiB
    // and a same-size edit with a restored mtime must still change the signature.
    const body = readFileSync(realFile)
    hash.update(`file=${rel}\0size=${info.size}\0`)
    hash.update(body)
    hash.update('\n')
  } catch {
    // Missing or unreadable optional file — skip cleanly without probing outside root
  }
}

const SNAPSHOT_DIR = '快照'

function collectSnapshotFiles(rootDir: string, realRoot: string): string[] {
  let realDir: string
  try {
    realDir = realpathSync(resolve(rootDir, SNAPSHOT_DIR))
  } catch {
    return []
  }
  if (!isPathInside(realRoot, realDir)) return []
  let names: string[]
  try {
    names = readdirSync(realDir).filter((name) => name.endsWith('.json')).sort()
  } catch {
    return []
  }
  return names.map((name) => posix.join(SNAPSHOT_DIR, name))
}

function collectRemoteL1Files(rootDir: string, realRoot: string): string[] {
  const out: string[] = []
  let validDocs = 0
  if (hasSymlinkComponent(rootDir, REMOTE_L1_DIR)) return out

  function walk(relDir: string, depth: number): void {
    if (depth > MAX_REMOTE_L1_DEPTH || validDocs >= MAX_REMOTE_L1_FILES) return
    const absDir = resolve(rootDir, relDir)
    let lst
    try {
      lst = lstatSync(absDir)
    } catch {
      return
    }
    if (lst.isSymbolicLink() || !lst.isDirectory()) return
    let realDir: string
    try {
      realDir = realpathSync(absDir)
    } catch {
      return
    }
    if (!isPathInside(realRoot, realDir)) return
    let entries
    try {
      entries = readdirSync(realDir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (validDocs >= MAX_REMOTE_L1_FILES) break
      if (entry.isSymbolicLink()) continue
      const childRel = posix.join(relDir, entry.name)
      if (entry.isDirectory()) {
        walk(childRel, depth + 1)
      } else if (entry.isFile() && REMOTE_L1_EXTS.has(extname(entry.name).toLowerCase())) {
        // Match loadRemoteCache's 50 *valid document* cap: empty-body docs are skipped there,
        // so they must not consume the signature's candidate budget.
        try {
          const abs = resolve(rootDir, childRel)
          if (lstatSync(abs).size > MAX_REMOTE_CACHE_FILE_BYTES) continue
          const { body } = parseRemoteFrontmatter(readFileSync(abs, 'utf8'))
          if (body.trim() === '') continue
          out.push(childRel)
          validDocs += 1
        } catch {
          continue
        }
      }
    }
  }

  walk(REMOTE_L1_DIR, 0)
  return out
}

export function computeLedgerSignature(
  dataDir: string,
  meta: { asOf?: string; quarter?: string; registryDigest?: string } = {},
): string {
  const hash = createHash('sha256')
  // The quarter component is the asOf quarter, the same basis the Host snapshot
  // uses when ?quarter is omitted. Explicit-quarter queries must not look like a
  // changed ledger: for a valid asOf, quarterOfDate(asOf) always wins; only an
  // invalid/absent asOf falls back to the caller-supplied quarter.
  let quarter = String(meta.quarter ?? '')
  try {
    quarter = quarterOfDate(meta.asOf).label
  } catch {
    // keep the supplied quarter when asOf is not a valid date
  }
  hash.update(`v1\0asOf=${String(meta.asOf ?? '')}\0quarter=${quarter}\n`)
  if (typeof meta.registryDigest === 'string' && meta.registryDigest !== '') {
    hash.update(`registryDigest=${meta.registryDigest}\n`)
  }
  let realRoot: string
  try {
    realRoot = realpathSync(dataDir)
  } catch {
    return hash.digest('hex').slice(0, 16)
  }
  for (const rel of SIGNATURE_FILES) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  for (const rel of collectLocalL1Files(dataDir, realRoot)) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  for (const rel of collectRemoteL1Files(dataDir, realRoot)) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  for (const rel of collectArchetypeOverlayFiles(dataDir, realRoot)) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  for (const rel of collectSnapshotFiles(dataDir, realRoot)) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  return hash.digest('hex').slice(0, 16)
}
