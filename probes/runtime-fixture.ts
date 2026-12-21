/**
 * Shared L2 runtime probe fixture base.
 * Zero hardcoded user paths; token output is always redacted via page-diagnostics.
 */
import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { redactToken } from './page-diagnostics.ts'
import { repoPnpmStoreEnv } from '../tools/pnpm-store.ts'

export const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

export function findChromePath(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
    'chromium-browser',
  ].filter(Boolean) as string[]
  for (const candidate of candidates) {
    if (candidate.includes('/') && existsSync(candidate)) return candidate
    const found = spawnSync('which', [candidate], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim() !== '') return found.stdout.trim()
  }
  return null
}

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

export async function loadDshSnapshotJsonValue(): Promise<((value: unknown) => unknown) | null> {
  const pkgDir = resolveInstalledDshPackageDir()
  if (!pkgDir) return null
  const candidate = join(pkgDir, 'node_modules', '@deepseek-ai', 'dsh-util-values', 'lib', 'index.js')
  if (!existsSync(candidate)) return null
  const mod = await import(pathToFileURL(candidate).href)
  return typeof mod.snapshotJsonValue === 'function' ? mod.snapshotJsonValue : null
}

export function tailRedacted(text: string, lines = 30): string {
  return redactToken(String(text)).split('\n').slice(-lines).join('\n')
}

export async function stopProcessTree(proc: any): Promise<void> {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return
  if (process.platform !== 'win32') {
    try { process.kill(-proc.pid, 'SIGTERM') } catch { proc.kill('SIGTERM') }
  } else {
    proc.kill('SIGTERM')
  }
  for (let i = 0; i < 30 && proc.exitCode === null && proc.signalCode === null; i += 1) {
    await sleep(100)
  }
  if (proc.exitCode === null && proc.signalCode === null) {
    if (process.platform !== 'win32') {
      try { process.kill(-proc.pid, 'SIGKILL') } catch { proc.kill('SIGKILL') }
    } else {
      proc.kill('SIGKILL')
    }
    await sleep(200)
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
