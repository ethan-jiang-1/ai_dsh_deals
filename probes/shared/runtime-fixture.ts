/**
 * Shared L2 runtime probe fixture base.
 * Zero hardcoded user paths; token output is always redacted via page-diagnostics.
 */
import { spawnSync, type ChildProcess, type SpawnSyncReturns } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { redactToken } from './page-diagnostics.ts'
import { waitFor } from './wait-for.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { resolveInstalledDshPackageDir } from '../../tools/harness/dsh-install.ts'
import { compileCacheEnv } from '../../tools/test/compile-cache.ts'

export { resolveInstalledDshPackageDir } from '../../tools/harness/dsh-install.ts'
export { findChromePath } from '../../tools/harness/chrome.ts'

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export async function loadDshSnapshotJsonValue(): Promise<((value: unknown) => unknown) | null> {
  const pkgDir = resolveInstalledDshPackageDir()
  if (!pkgDir) return null
  const candidate = join(pkgDir, 'node_modules', '@deepseek-ai', 'dsh-util-values', 'lib', 'index.js')
  if (!existsSync(candidate)) return null
  const mod = await import(pathToFileURL(candidate).href)
  return typeof mod.snapshotJsonValue === 'function' ? mod.snapshotJsonValue : null
}

export interface DshToolSchemaOracle {
  assertObjectJsonSchema: (schema: unknown, label?: string) => void
  validateJsonSchemaValue: (schema: unknown, value: unknown) => string[]
}

export async function loadDshToolSchemaOracle(): Promise<DshToolSchemaOracle | null> {
  const pkgDir = resolveInstalledDshPackageDir()
  if (!pkgDir) return null
  const candidate = join(pkgDir, 'node_modules', '@deepseek-ai', 'dsh-tools', 'lib', 'index.js')
  if (!existsSync(candidate)) return null
  const mod = await import(pathToFileURL(candidate).href) as Partial<DshToolSchemaOracle>
  if (
    typeof mod.assertObjectJsonSchema !== 'function'
    || typeof mod.validateJsonSchemaValue !== 'function'
  ) {
    return null
  }
  return {
    assertObjectJsonSchema: mod.assertObjectJsonSchema,
    validateJsonSchemaValue: mod.validateJsonSchemaValue,
  }
}

export interface CapturedScratchDir {
  readonly lex: string
  readonly real: string
}

/** Capture both lexical and real paths BEFORE scratch dirs are removed. */
export function captureScratchDirs(scratchDirs: readonly string[]): CapturedScratchDir[] {
  return scratchDirs.map((dir) => {
    const lex = resolve(dir)
    let real = lex
    try { real = realpathSync(dir) } catch { /* already gone or dangling */ }
    return { lex, real }
  })
}

function isInsideDir(baseDir: string, targetPath: string): boolean {
  const rel = relative(baseDir, targetPath)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

/**
 * Verify evidence files survived scratch cleanup: none may live inside any
 * deleted scratch dir, and each must exist as a non-empty regular file.
 */
export function assertEvidenceSurvivedCleanup(
  evidenceFiles: readonly string[],
  scratchDirs: readonly (string | CapturedScratchDir)[],
): void {
  const resolvedScratches: CapturedScratchDir[] = scratchDirs.map((item) => {
    if (typeof item !== 'string') return item
    const lex = resolve(item)
    let real = lex
    try { real = realpathSync(item) } catch { /* scratch dir may already be removed */ }
    return { lex, real }
  })
  for (const rawFile of evidenceFiles) {
    const lexFile = resolve(rawFile)
    for (const scratch of resolvedScratches) {
      if (isInsideDir(scratch.lex, lexFile) || isInsideDir(scratch.real, lexFile)) {
        throw new Error(`证据文件位于临时清理目录内，清理后会丢失：${rawFile} (scratch=${scratch.lex})`)
      }
    }
    if (!existsSync(lexFile)) {
      throw new Error(`证据文件在清理后不存在（missing）：${rawFile}`)
    }
    const realFile = realpathSync(lexFile)
    for (const scratch of resolvedScratches) {
      if (isInsideDir(scratch.lex, realFile) || isInsideDir(scratch.real, realFile)) {
        throw new Error(`证据文件经符号链接指向临时清理目录内：${rawFile}`)
      }
    }
    const st = statSync(realFile)
    if (!st.isFile() || st.size <= 0) {
      throw new Error(`证据文件在清理后为空或不是普通文件（size=${st.size}）：${rawFile}`)
    }
  }
}

export function tailRedacted(text: string, lines = 30): string {
  return redactToken(String(text)).split('\n').slice(-lines).join('\n')
}

export async function stopProcessTree(proc: ChildProcess | null | undefined): Promise<void> {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return
  const sendSig = (sig: NodeJS.Signals) => {
    try {
      if (process.platform !== 'win32' && proc.pid !== undefined) {
        try { process.kill(-proc.pid, sig) } catch { proc.kill(sig) }
      } else {
        proc.kill(sig)
      }
    } catch {
      // Process may already have exited.
    }
  }
  sendSig('SIGTERM')
  try {
    await waitFor(() => proc.exitCode !== null || proc.signalCode !== null, {
      timeoutMs: 3000,
      intervalMs: 50,
      label: 'process exit after SIGTERM',
    })
  } catch {
    sendSig('SIGKILL')
    try {
      await waitFor(() => proc.exitCode !== null || proc.signalCode !== null, {
        timeoutMs: 1500,
        intervalMs: 50,
        label: 'process exit after SIGKILL',
      })
    } catch {
      // Best-effort shutdown; caller continues teardown.
    }
  }
}

/**
 * Remove a temporary scratch directory with bounded retry on transient Windows/OS
 * file locks (EBUSY/ENOTEMPTY/EPERM) without masking any caller error.
 */
export async function safeRemoveScratch(dir: string): Promise<void> {
  if (!existsSync(dir)) return
  try {
    await waitFor(
      () => {
        try {
          rmSync(dir, { recursive: true, force: true })
          return !existsSync(dir)
        } catch (error) {
          const code = (error as NodeJS.ErrnoException | undefined)?.code
          if (code === 'EBUSY' || code === 'ENOTEMPTY' || code === 'EPERM') return false
          throw error
        }
      },
      { timeoutMs: 3000, intervalMs: 100, label: `remove scratch ${dir}` },
    )
  } catch {
    // Never mask a primary failure during cleanup.
  }
}

export function createIsolatedHarnessDir(prefix: string): {
  root: string
  home: string
  env: NodeJS.ProcessEnv
} {
  const root = mkdtempSync(join(tmpdir(), prefix))
  const home = join(root, 'home')
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...compileCacheEnv(),
    DSH_HOME: home,
    ...repoPnpmStoreEnv(REPO_ROOT),
  }
  return { root, home, env }
}

export function runChecked(
  label: string,
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): SpawnSyncReturns<string> {
  const result = spawnSync(command, args, { cwd: REPO_ROOT, env, encoding: 'utf8' })
  if (result.error) throw new Error(`${label}：无法启动命令 (${result.error.message})`)
  if (result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join('\n')
    throw new Error(`${label} 失败（exit ${result.status}）：\n${tailRedacted(detail)}`)
  }
  return result
}
