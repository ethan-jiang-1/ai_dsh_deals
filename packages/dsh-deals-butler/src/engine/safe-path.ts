import { realpathSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, resolve, sep } from 'node:path'

/**
 * @param {string} root
 * @param {string} target
 */
export function isPathInside(root: any, target: any) {
  const resolvedRoot = resolve(root)
  const resolvedTarget = resolve(target)
  return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(`${resolvedRoot}${sep}`)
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
  const target = resolve(base, requested)
  if (!isPathInside(base, target)) throw new Error('路径不在允许的目录内')
  const baseReal = await realpath(base)
  const realTarget = await realpathIfExists(target)
  if (realTarget !== null) {
    if (!isPathInside(baseReal, realTarget)) throw new Error('路径经符号链接指向允许目录之外')
    return realTarget
  }
  const ancestor = await nearestExistingRealpath(target)
  if (ancestor === null || !isPathInside(baseReal, ancestor)) {
    throw new Error('路径经符号链接指向允许目录之外')
  }
  return target
}

function realpathIfExistsSync(value: any) {
  try {
    return realpathSync(value)
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') return null
    throw error
  }
}

function nearestExistingRealpathSync(value: any) {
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
  const target = isAbsolute(expanded) ? resolve(expanded) : resolve(base, expanded)
  if (!isPathInside(base, target)) throw new Error('路径不在允许的目录内')
  const baseReal = realpathSync(base)
  const realTarget = realpathIfExistsSync(target)
  if (realTarget !== null) {
    if (!isPathInside(baseReal, realTarget)) throw new Error('路径经符号链接指向允许目录之外')
    return realTarget
  }
  const ancestor = nearestExistingRealpathSync(target)
  if (ancestor === null || !isPathInside(baseReal, ancestor)) {
    throw new Error('路径经符号链接指向允许目录之外')
  }
  return target
}
