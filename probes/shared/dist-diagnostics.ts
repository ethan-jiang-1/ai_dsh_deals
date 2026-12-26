import { existsSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export { listRequiredArchetypeDistFiles } from '../../tools/build/build-dist.ts'

/**
 * Return sorted relative paths missing from an installed/staged package tree.
 */
export function findMissingArchetypeDistFiles(
  packageRoot: string,
  requiredRelativePaths: readonly string[],
): string[] {
  return [...requiredRelativePaths]
    .filter((rel) => !existsSync(join(packageRoot, rel)))
    .sort()
}

/**
 * Internal AGENTS.md files are development instructions, not distribution
 * content. The package `files` negation keeps them out; this helper is the
 * negative assertion the dist smoke uses after installing the TGZ.
 */
export function findInternalAgentDocs(root: string): string[] {
  if (!existsSync(root)) return []
  const found: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'lib' || entry.name === '.git') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && entry.name === 'AGENTS.md') {
        found.push(relative(root, full).split(sep).join('/'))
      }
    }
  }
  walk(root)
  return found.sort()
}
