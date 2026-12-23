import { lstatSync, realpathSync } from 'node:fs'
import { lstat, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

/**
 * @param {string} root
 * @param {string} target
 */
export function isPathInside(root: any, target: any) {
  const resolvedRoot = resolve(root)
  const resolvedTarget = resolve(target)
  if (resolvedTarget === resolvedRoot) return true
  const rel = relative(resolvedRoot, resolvedTarget)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * @param {string} value
 * @returns {Promise<string | null>} null only when the path does not exist
 */
export async function realpathIfExists(value: any) {
  try {
    return await realpath(value)
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') return null
    throw error
  }
}

/**
 * @param {string} value
 * @returns {Promise<string | null>}
 */
export async function nearestExistingRealpath(value: any) {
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
 *
 * @param {string} baseDir
 * @param {string} requested
 */
export async function confineToDirectory(baseDir: any, requested: any) {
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
      if (error && typeof error === 'object' && (error as any).code === 'ENOENT') {
        try {
          if ((await lstat(current)).isSymbolicLink()) {
            throw new Error('路径经符号链接指向允许目录之外')
          }
        } catch (statError) {
          if (!(statError && typeof statError === 'object' && (statError as any).code === 'ENOENT')) {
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
    return current === candidate ? real : target
  }
}

export function realpathIfExistsSync(value: any): string | null {
  try {
    return realpathSync(value)
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') return null
    throw error
  }
}

export function nearestExistingRealpathSync(value: any): string | null {
  let current = resolve(value)
  while (true) {
    const real = realpathIfExistsSync(current)
    if (real !== null) return real
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

function expandHomePath(value: any) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return resolve(homedir(), value.slice(2))
  return value
}

/**
 * Synchronous counterpart used by the tool execution guard. It permits paths
 * inside `baseDir` but refuses traversal, absolute paths outside it, and
 * symlinks whose nearest existing ancestor escapes the real base.
 *
 * @param {string} baseDir
 * @param {string} requested
 */
export function confineToDirectorySync(baseDir: any, requested: any) {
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
      if (error && typeof error === 'object' && (error as any).code === 'ENOENT') {
        try {
          if (lstatSync(current).isSymbolicLink()) {
            throw new Error('路径经符号链接指向允许目录之外')
          }
        } catch (statError) {
          if (!(statError && typeof statError === 'object' && (statError as any).code === 'ENOENT')) {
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
    return current === candidate ? real : lexical
  }
}
