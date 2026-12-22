import { mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
export const DEMO = join(REPO, 'deals-workspace', '生意管家')

export function tempRoot(prefix = 'hunt2-engine-'): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

export function copyDemo(): { root: string; dataDir: string; cleanup: () => void } {
  const root = tempRoot()
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  return { root, dataDir, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

/** Build a data dir from a relative-path -> content map. */
export function writeData(files: Record<string, string>): { root: string; dataDir: string; cleanup: () => void } {
  const root = tempRoot()
  const dataDir = join(root, '生意管家')
  mkdirSync(dataDir, { recursive: true })
  for (const [rel, content] of Object.entries(files)) {
    const target = join(dataDir, rel)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return { root, dataDir, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

export function readDemo(rel: string): string {
  return readFileSync(join(DEMO, rel), 'utf8')
}

export function assert(cond: unknown, message: string): void {
  if (!cond) throw new Error(message)
}
