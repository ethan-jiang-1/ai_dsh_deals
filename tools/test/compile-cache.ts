/**
 * Shared project-level `NODE_COMPILE_CACHE` resolver for multi-spawn runners.
 *
 * Node 22.1+ persists V8 code caches per Node version, arch, and uid when
 * `NODE_COMPILE_CACHE` points to a writable directory, silently falling back to
 * normal compilation if creation or writes fail. Respects CI redirection,
 * explicit user paths, and explicit opt-outs (`NODE_DISABLE_COMPILE_CACHE=1`
 * or `NODE_COMPILE_CACHE=""`).
 */
import os from 'node:os'
import { isAbsolute, join } from 'node:path'

export const COMPILE_CACHE_SUBDIR = 'node-compile-cache'

export interface ResolveCompileCacheOptions {
  readonly env?: NodeJS.ProcessEnv
  readonly homedir?: () => string
  readonly ephemeralDir?: string
}

export function resolveDefaultCompileCacheDir(options?: ResolveCompileCacheOptions): string | null {
  const env = options?.env ?? process.env
  if (env.NODE_DISABLE_COMPILE_CACHE === '1') return null
  if (env.NODE_COMPILE_CACHE !== undefined) return null

  const ephemeralDir = options?.ephemeralDir
  if (ephemeralDir !== undefined && ephemeralDir !== '' && isAbsolute(ephemeralDir)) {
    return ephemeralDir
  }

  const xdgCacheHome = env.XDG_CACHE_HOME?.trim()
  if (xdgCacheHome !== undefined && xdgCacheHome !== '' && isAbsolute(xdgCacheHome)) {
    return join(xdgCacheHome, COMPILE_CACHE_SUBDIR)
  }

  let home: string
  try {
    home = (options?.homedir ?? os.homedir)()
  } catch {
    return null
  }
  const trimmedHome = home.trim()
  if (trimmedHome === '' || !isAbsolute(trimmedHome)) return null
  return join(trimmedHome, '.cache', COMPILE_CACHE_SUBDIR)
}

export function compileCacheEnv(options?: ResolveCompileCacheOptions): NodeJS.ProcessEnv {
  const dir = resolveDefaultCompileCacheDir(options)
  if (dir === null) return {}
  return { NODE_COMPILE_CACHE: dir }
}
