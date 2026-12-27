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
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, posix, resolve } from 'node:path'
import { ALLOWED_OVERRIDE_FILES, MAX_OVERRIDE_BYTES, SLUG_TO_ARCHETYPE_ID } from './declarative-eval.ts'
import { confineRootDirSync, isPathInside, realpathInsideSync } from './safe-path.ts'
import { MAX_SOURCE_BYTES, VERIFIABLE_EXTENSIONS } from './evidence.ts'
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

const SIGNATURE_FILES_SET = new Set(SIGNATURE_FILES)
const REMOTE_L1_DIR = '缓存/L1'
const LOCAL_EVIDENCE_DIR = '原始资料'
const LOCAL_L1_DIR = '原始资料/L1'
const OVERLAY_ARCHETYPES_DIR = '定制叠加/archetypes'
const REMOTE_L1_EXTS = new Set(['.md', '.markdown', '.txt'])
const MAX_REMOTE_L1_DEPTH = 2
const MAX_REMOTE_L1_FILES = 50
// readSourceFile has no depth or file-count cap: any readable original evidence
// can change a verdict or highlight, so the signature must cover the whole tree.
const MAX_LOCAL_L1_DEPTH = Number.POSITIVE_INFINITY
const MAX_LOCAL_L1_FILES = Number.POSITIVE_INFINITY
const MAX_LOCAL_ROOT_EVIDENCE_DEPTH = Number.POSITIVE_INFINITY
const MAX_LOCAL_ROOT_EVIDENCE_FILES = Number.POSITIVE_INFINITY
const MAX_OVERLAY_OVERRIDE_FILES = 64

function collectLocalEvidenceTree(
  rootDir: string,
  realRoot: string,
  startRel: string,
  maxDepth: number,
  maxFiles: number,
  skipRelDir?: string,
): string[] {
  const out: string[] = []
  if (hasSymlinkComponent(rootDir, startRel)) return out

  function walk(relDir: string, depth: number): void {
    if (depth > maxDepth || out.length >= maxFiles) return
    const absDir = resolve(realRoot, relDir)
    if (!isPathInside(realRoot, absDir)) return
    let lst
    try {
      lst = lstatSync(absDir)
    } catch {
      return
    }
    if (lst.isSymbolicLink() || !lst.isDirectory()) return
    let realDir: string
    try {
      realDir = realpathInsideSync(realRoot, absDir)
    } catch {
      return
    }
    let entries
    try {
      entries = readdirSync(realDir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const entry of entries) {
      if (out.length >= maxFiles) break
      if (entry.isSymbolicLink()) continue
      const childRel = posix.join(relDir, entry.name)
      if (entry.isDirectory()) {
        if (skipRelDir !== undefined && childRel === skipRelDir) continue
        walk(childRel, depth + 1)
      } else if (entry.isFile() && VERIFIABLE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        if (SIGNATURE_FILES_SET.has(childRel)) continue
        try {
          const abs = resolve(realRoot, childRel)
          if (!isPathInside(realRoot, abs)) continue
          const fileLst = lstatSync(abs)
          if (fileLst.isSymbolicLink() || !fileLst.isFile() || fileLst.size > MAX_SOURCE_BYTES) continue
          out.push(childRel)
        } catch {
          continue
        }
      }
    }
  }

  walk(startRel, 0)
  return out
}

function collectLocalEvidenceFiles(rootDir: string, realRoot: string): string[] {
  // Reserve independent budgets so root/sibling evidence files cannot starve 原始资料/L1/ (and vice versa).
  const l1Files = collectLocalEvidenceTree(rootDir, realRoot, LOCAL_L1_DIR, MAX_LOCAL_L1_DEPTH, MAX_LOCAL_L1_FILES)
  const rootFiles = collectLocalEvidenceTree(
    rootDir,
    realRoot,
    LOCAL_EVIDENCE_DIR,
    MAX_LOCAL_ROOT_EVIDENCE_DEPTH,
    MAX_LOCAL_ROOT_EVIDENCE_FILES,
    LOCAL_L1_DIR,
  )
  return [...new Set([...l1Files, ...rootFiles])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

function collectArchetypeOverlayFiles(rootDir: string, realRoot: string): string[] {
  const out: string[] = []
  if (hasSymlinkComponent(rootDir, OVERLAY_ARCHETYPES_DIR)) return out
  const absBase = resolve(realRoot, OVERLAY_ARCHETYPES_DIR)
  if (!isPathInside(realRoot, absBase)) return out
  let baseLst
  try {
    baseLst = lstatSync(absBase)
  } catch {
    return out
  }
  if (baseLst.isSymbolicLink() || !baseLst.isDirectory()) return out
  let realBase: string
  try {
    realBase = realpathInsideSync(realRoot, absBase)
  } catch {
    return out
  }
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
    const slugAbs = resolve(realRoot, slugRel)
    if (!isPathInside(realRoot, slugAbs)) continue
    try {
      const slst = lstatSync(slugAbs)
      if (slst.isSymbolicLink() || !slst.isDirectory()) continue
      const realSlug = realpathInsideSync(realRoot, slugAbs)
      const files = readdirSync(realSlug).filter((name) => ALLOWED_OVERRIDE_FILES.has(name)).sort()
      for (const file of files) {
        if (out.length >= MAX_OVERLAY_OVERRIDE_FILES) break
        const childRel = posix.join(slugRel, file)
        const childAbs = resolve(realRoot, childRel)
        if (!isPathInside(realRoot, childAbs)) continue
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
    if (!isPathInside(rootDir, current)) return true
    try {
      const lst = lstatSync(current)
      if (lst.isSymbolicLink()) return true
    } catch {
      return false
    }
  }
  return false
}

function hashContainedFile(
  hash: ReturnType<typeof createHash>,
  rootDir: string,
  realRoot: string,
  rel: string,
  maxBytes?: number,
): void {
  const abs = resolve(rootDir, rel)
  try {
    const realFile = realpathInsideSync(realRoot, abs)
    const info = statSync(realFile)
    if (!info.isFile()) return
    if (maxBytes !== undefined && info.size > maxBytes) return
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
    realDir = realpathInsideSync(realRoot, resolve(rootDir, SNAPSHOT_DIR))
  } catch {
    return []
  }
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
    const absDir = resolve(realRoot, relDir)
    if (!isPathInside(realRoot, absDir)) return
    let lst
    try {
      lst = lstatSync(absDir)
    } catch {
      return
    }
    if (lst.isSymbolicLink() || !lst.isDirectory()) return
    let realDir: string
    try {
      realDir = realpathInsideSync(realRoot, absDir)
    } catch {
      return
    }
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
          const abs = resolve(realRoot, childRel)
          if (!isPathInside(realRoot, abs)) continue
          const fileLst = lstatSync(abs)
          if (fileLst.isSymbolicLink() || !fileLst.isFile() || fileLst.size > MAX_REMOTE_CACHE_FILE_BYTES) continue
          const realFile = realpathInsideSync(realRoot, abs)
          const { body } = parseRemoteFrontmatter(readFileSync(realFile, 'utf8'))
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
    realRoot = confineRootDirSync(dataDir)
  } catch {
    return hash.digest('hex').slice(0, 16)
  }
  for (const rel of SIGNATURE_FILES) {
    hashContainedFile(hash, dataDir, realRoot, rel)
  }
  for (const rel of collectLocalEvidenceFiles(dataDir, realRoot)) {
    hashContainedFile(hash, dataDir, realRoot, rel, MAX_SOURCE_BYTES)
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
