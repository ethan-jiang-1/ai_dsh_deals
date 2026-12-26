/**
 * Shared repository filesystem traversal rules for `checks/`.
 * Only top-level `lib/` or package/probe generated `lib/` directories and the
 * repo-root `runtime/` directory are skipped; source subdirectories like
 * `packages/<pkg>/src/lib/`, `tests/lib/`, `packages/<pkg>/src/runtime/`, and
 * symlinked files/dirs (with cycle protection) are always scanned.
 */
import { readdirSync, realpathSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const GENERATED_LIB_RE = /^(?:packages\/[^/]+\/lib|probes\/bundles\/[^/]+\/lib|lib)$/

export const DEFAULT_SKIPPED_DIRS: ReadonlySet<string> = new Set([
  '.git',
  'node_modules',
  '.pnpm-store',
  '.harness',
  '_dist',
])

const ROOT_ONLY_SKIPPED_DIRS: ReadonlySet<string> = new Set([
  'runtime',
])

export function isGeneratedLibPath(relPath: string): boolean {
  return GENERATED_LIB_RE.test(relPath.replaceAll('\\', '/'))
}

function statSafe(path: string) {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

export interface WalkRepoOptions {
  readonly skippedDirs?: ReadonlySet<string>
  readonly rootSkippedDirs?: ReadonlySet<string>
  readonly sort?: boolean
  readonly predicate?: (absolutePath: string, relativePath: string) => boolean
}

export function walkRepoFiles(
  root: string,
  startDir: string = root,
  options: WalkRepoOptions = {},
): string[] {
  const skipped = options.skippedDirs ?? DEFAULT_SKIPPED_DIRS
  const rootSkipped = options.rootSkippedDirs ?? ROOT_ONLY_SKIPPED_DIRS
  const out: string[] = []
  const visitedDirs = new Set<string>()

  const visit = (dir: string) => {
    const dirStat = statSafe(dir)
    if (!dirStat?.isDirectory()) return
    let realDir = dir
    try {
      realDir = realpathSync(dir)
    } catch {
      return
    }
    if (visitedDirs.has(realDir)) return
    visitedDirs.add(realDir)

    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    if (options.sort) entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (skipped.has(entry.name)) continue
      const full = join(dir, entry.name)
      const rel = relative(root, full).replaceAll('\\', '/')
      if (rootSkipped.has(rel)) continue
      const targetStat = entry.isSymbolicLink() ? statSafe(full) : null
      const isDirEntry = entry.isDirectory() || targetStat?.isDirectory() === true
      const isFileEntry = entry.isFile() || targetStat?.isFile() === true
      if (isDirEntry) {
        if (isGeneratedLibPath(rel)) continue
        visit(full)
      } else if (isFileEntry) {
        if (!options.predicate || options.predicate(full, rel)) out.push(full)
      }
    }
  }
  visit(startDir)
  return out
}

export function walkTsFiles(
  root: string,
  startDir: string = root,
): string[] {
  return walkRepoFiles(root, startDir, {
    sort: true,
    predicate: (file) => /\.[cm]?tsx?$/i.test(file),
  })
}
