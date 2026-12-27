import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { lstat, readFile, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

declare const CONFINED_PATH_BRAND: unique symbol
export type ConfinedPath = string & { readonly [CONFINED_PATH_BRAND]: true }

function isEnoent(error: unknown): boolean {
  return error !== null && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT'
}

export function isPathInside(root: string, target: string): boolean {
  const resolvedRoot = resolve(root)
  const resolvedTarget = resolve(target)
  if (resolvedTarget === resolvedRoot) return true
  const rel = relative(resolvedRoot, resolvedTarget)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * Returns `null` only when the path does not exist.
 */
export async function realpathIfExists(value: string): Promise<string | null> {
  try {
    return await realpath(value)
  } catch (error) {
    if (isEnoent(error)) return null
    throw error
  }
}

export async function nearestExistingRealpath(value: string): Promise<string | null> {
  let current = resolve(value)
  while (true) {
    const real = await realpathIfExists(current)
    if (real !== null) return real
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

/**
 * Resolve a path under a workspace-visible directory and refuse symlink escapes.
 * The returned path is the real target when it exists, otherwise the lexical
 * target whose nearest existing ancestor has been checked.
 */
export async function confineToDirectory(baseDir: string, requested: string): Promise<ConfinedPath> {
  const base = resolve(baseDir)
  if (isAbsolute(String(requested))) throw new Error('路径必须是允许目录内的相对路径')
  const baseReal = await realpath(base)
  const requestedText = String(requested)
  const target = resolve(base, requestedText)
  if (!isPathInside(base, target)) throw new Error('路径不在允许的目录内')
  // Do not path.resolve() before realpath: "link/.." must be resolved by the
  // filesystem (follow the symlink first, then go up), not lexically.
  const candidate = requestedText === '' ? base : (base.endsWith(sep) ? `${base}${requestedText}` : `${base}${sep}${requestedText}`)
  let current = candidate
  while (true) {
    let real: string | null = null
    try {
      real = await realpath(current)
    } catch (error) {
      if (isEnoent(error)) {
        try {
          if ((await lstat(current)).isSymbolicLink()) {
            throw new Error('路径经符号链接指向允许目录之外')
          }
        } catch (statError) {
          if (!isEnoent(statError)) {
            throw statError
          }
        }
        const parent = dirname(current)
        if (parent === current) throw new Error('路径不在允许的目录内')
        current = parent
        continue
      }
      throw error
    }
    if (!isPathInside(baseReal, real)) throw new Error('路径经符号链接指向允许目录之外')
    return (current === candidate ? real : target) as ConfinedPath
  }
}

export async function readConfinedFile(baseDir: string, requested: string): Promise<string> {
  const confined = await confineToDirectory(baseDir, requested)
  return readFile(confined, 'utf8')
}

export function realpathIfExistsSync(value: string): string | null {
  try {
    return realpathSync(value)
  } catch (error) {
    if (isEnoent(error)) return null
    throw error
  }
}

export function nearestExistingRealpathSync(value: string): string | null {
  let current = resolve(value)
  while (true) {
    const real = realpathIfExistsSync(current)
    if (real !== null) return real
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

function expandHomePath(value: string): string {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return resolve(homedir(), value.slice(2))
  return value
}

/**
 * Synchronous counterpart used by the tool execution guard. It permits paths
 * inside `baseDir` but refuses traversal, absolute paths outside it, and
 * symlinks whose nearest existing ancestor escapes the real base.
 */
export function confineToDirectorySync(baseDir: string, requested: string): ConfinedPath {
  const base = resolve(baseDir)
  const raw = String(requested ?? '')
  if (raw.trim() === '') throw new Error('路径不能为空')
  const expanded = expandHomePath(raw)
  const lexical = isAbsolute(expanded) ? resolve(expanded) : resolve(base, expanded)
  if (!isPathInside(base, lexical)) throw new Error('路径不在允许的目录内')
  const baseReal = realpathSync(base)
  // Keep the raw path for the OS-level realpath so a symlink followed by ".."
  // is interpreted like the actual read/search tool will interpret it.
  const candidate = isAbsolute(expanded)
    ? expanded
    : (base.endsWith(sep) ? `${base}${expanded}` : `${base}${sep}${expanded}`)
  let current = candidate
  while (true) {
    let real: string | null = null
    try {
      real = realpathSync.native(current)
    } catch (error) {
      if (isEnoent(error)) {
        try {
          if (lstatSync(current).isSymbolicLink()) {
            throw new Error('路径经符号链接指向允许目录之外')
          }
        } catch (statError) {
          if (!isEnoent(statError)) {
            throw statError
          }
        }
        const parent = dirname(current)
        if (parent === current) throw new Error('路径不在允许的目录内')
        current = parent
        continue
      }
      throw error
    }
    if (!isPathInside(baseReal, real)) throw new Error('路径经符号链接指向允许目录之外')
    return (current === candidate ? real : lexical) as ConfinedPath
  }
}

export function readConfinedFileSync(baseDir: string, requested: string): string {
  const confined = confineToDirectorySync(baseDir, requested)
  return readFileSync(confined, 'utf8')
}

export async function confineRootDir(dir: string): Promise<ConfinedPath> {
  return (await realpath(resolve(dir))) as ConfinedPath
}

export function confineRootDirSync(dir: string): ConfinedPath {
  return realpathSync(resolve(dir)) as ConfinedPath
}

export function assertPathInside(root: string, target: string, message = '路径不在允许的目录内'): ConfinedPath {
  if (!isPathInside(root, target)) throw new Error(message)
  return target as ConfinedPath
}

export async function realpathInside(root: string, target: string): Promise<ConfinedPath> {
  const real = await realpath(target)
  return assertPathInside(root, real, '路径经符号链接指向允许目录之外')
}

export function realpathInsideSync(root: string, target: string): ConfinedPath {
  const real = realpathSync(target)
  return assertPathInside(root, real, '路径经符号链接指向允许目录之外')
}

export async function statDirectoryIfExists(
  dir: string,
): Promise<{ readonly exists: true; readonly isDirectory: boolean; readonly realDir: ConfinedPath } | { readonly exists: false }> {
  const realDir = await realpathIfExists(dir)
  if (realDir === null) return { exists: false }
  try {
    const info = await stat(realDir)
    return { exists: true, isDirectory: info.isDirectory(), realDir: realDir as ConfinedPath }
  } catch {
    return { exists: false }
  }
}

export async function assertDirectoryExists(
  dir: string,
  missingMessage = '目录不存在',
  notDirMessage = '目标路径不是目录',
): Promise<ConfinedPath> {
  let realDir: string
  try {
    realDir = await realpath(resolve(dir))
  } catch {
    throw new Error(missingMessage)
  }
  let info
  try {
    info = await stat(realDir)
  } catch {
    throw new Error(missingMessage)
  }
  if (!info.isDirectory()) throw new Error(notDirMessage)
  return realDir as ConfinedPath
}

export function assertNonSymlinkDirSync(
  dir: string,
  message = '目标目录必须是非符号链接的普通目录',
): ConfinedPath {
  const abs = resolve(dir)
  const lst = lstatSync(abs)
  if (lst.isSymbolicLink() || !lst.isDirectory()) {
    throw new Error(message)
  }
  return realpathSync(abs) as ConfinedPath
}
