import { existsSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nearestExistingRealpathSync, realpathIfExistsSync } from './safe-path.ts'

const PACKAGE_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))))

/**
 * Single source of truth for resolving the default 生意管家 data folder across
 * Host routes (`src/host/index.ts`) and Tools (`src/tools/tooling.ts`).
 */
export function resolveDefaultDataDir(config?: { dataDir?: string } | null): string {
  const configured = typeof config?.dataDir === 'string' ? config.dataDir.trim() : ''
  if (configured !== '') return isAbsolute(configured) ? resolve(configured) : resolve(process.cwd(), configured)
  const env = typeof process.env.DEALS_DATA_DIR === 'string' ? process.env.DEALS_DATA_DIR.trim() : ''
  if (env !== '') return isAbsolute(env) ? resolve(env) : resolve(process.cwd(), env)
  const demo = resolve(PACKAGE_ROOT, '..', '..', 'deals-workspace', '生意管家')
  if (existsSync(demo)) return demo
  const cwdCandidate = resolve(process.cwd(), '生意管家')
  if (existsSync(cwdCandidate)) return cwdCandidate
  return demo
}

function tryRealpath(candidate: string): string | null {
  try {
    return realpathIfExistsSync(candidate)
  } catch {
    return null
  }
}

function resolveWithNearestRealAncestor(candidate: string): string {
  const lexical = resolve(candidate)
  let current = lexical
  const tail: string[] = []
  while (true) {
    const real = tryRealpath(current)
    if (real !== null) {
      return tail.length === 0 ? real : resolve(real, ...tail.reverse())
    }
    const parent = dirname(current)
    if (parent === current) {
      return nearestExistingRealpathSync(lexical) ?? current
    }
    tail.push(basename(current))
    current = parent
  }
}

function unsafeAutoWorkspaceRoots(): Set<string> {
  const roots = new Set<string>()
  const add = (p: string | null | undefined) => {
    if (!p) return
    const lex = resolve(p)
    roots.add(lex)
    const real = tryRealpath(lex)
    if (real) roots.add(real)
  }
  const home = homedir()
  add(home)
  add(dirname(resolve(home)))
  const realHome = tryRealpath(home)
  if (realHome) add(dirname(realHome))
  add(tmpdir())
  for (const posixTmp of ['/tmp', '/private/tmp', '/var/tmp', '/private/var/tmp']) {
    add(posixTmp)
  }
  return roots
}

function isUnsafeAutoWorkspaceDir(candidate: string): boolean {
  const lexical = resolve(candidate)
  const real = resolveWithNearestRealAncestor(lexical)
  const unsafeRoots = unsafeAutoWorkspaceRoots()
  for (const pathVariant of [lexical, real]) {
    if (pathVariant === parse(pathVariant).root) return true
    if (unsafeRoots.has(pathVariant)) return true
  }
  return false
}

/**
 * Derive the DSH session workspace directory bound to `dataDir` without
 * accidentally escalating a direct business folder (e.g. `/Users/boss/deals`)
 * to its parent directory (`/Users/boss`).
 *
 * Only when `basename(dataDir) === '生意管家'` do we bind to its parent folder;
 * otherwise the workspace stays scoped to `dataDir` itself. Broad system roots
 * (`/`, `$HOME`, `$HOME` parent, `tmpdir()`, POSIX `/tmp`/`/var/tmp`, and
 * symlinks resolving to any of them) never allow auto-creation.
 */
export function resolveExpectedWorkspaceDir(dataDir: string): {
  expectedWorkspaceDir: string
  autoCreateAllowed: boolean
} {
  const resolved = resolve(dataDir)
  const expected = basename(resolved) === '生意管家' ? dirname(resolved) : resolved
  return {
    expectedWorkspaceDir: expected,
    autoCreateAllowed: !isUnsafeAutoWorkspaceDir(expected),
  }
}
