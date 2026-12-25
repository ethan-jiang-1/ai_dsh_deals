import { execFileSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Resolve the installed `@deepseek-ai/dsh` package root dynamically from `PATH`
 * without hardcoding any user home directory or Node version manager path.
 */
export function resolveInstalledDshPackageDir(): string | null {
  try {
    const rawBin = execFileSync('which', ['dsh'], { encoding: 'utf8' }).trim()
    if (!rawBin) return null
    const realBin = realpathSync(rawBin)
    // <pkg>/lib/bin.js -> <pkg>
    let dir = dirname(realBin)
    for (let i = 0; i < 4; i += 1) {
      const pkgJson = join(dir, 'package.json')
      if (existsSync(pkgJson)) return dir
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
    return null
  } catch {
    return null
  }
}
