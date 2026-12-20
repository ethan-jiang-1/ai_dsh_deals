/**
 * Shared helpers for the toolchain/gates bug-hunt repros.
 *
 * Every repro works on a throwaway copy of the repository under
 * runtime/hunt/toolchain-gates/work/ (never on the checkout itself), so the
 * tracked files of /Users/bowhead/ai_dsh_deals stay untouched. The copy
 * excludes node_modules/.git/runtime/_dist; node_modules is symlinked back to
 * the checkout so the gates can import `yaml` from their devDependencies.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

export const HUNT_DIR = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(HUNT_DIR, '..', '..', '..', '..')
export const WORK_ROOT = join(tmpdir(), 'deals-toolchain-hunt-work')

export interface FixtureOptions {
  withLib?: boolean
  label?: string
}

export function makeFixture(name: string, options: FixtureOptions = {}): string {
  mkdirSync(WORK_ROOT, { recursive: true })
  const dest = join(WORK_ROOT, options.label ?? name)
  rmSync(dest, { recursive: true, force: true })
  const withLib = options.withLib === true
  // dest lives inside runtime/, which the archive excludes, so the copy can be
  // made without recursively copying the whole runtime/hunt directory.
  const archive = join(WORK_ROOT, `.fixture-${process.pid}.tgz`)
  const excludes = ['./node_modules', './.git', './runtime', './_dist']
  if (!withLib) excludes.push('./packages/dsh-deals-butler/lib')
  const tarArgs = ['-czf', archive, ...excludes.flatMap((pattern) => ['--exclude', pattern]), '.']
  const tar = spawnSync('tar', tarArgs, { cwd: REPO_ROOT, encoding: 'utf8' })
  if (tar.status !== 0) throw new Error(`tar create failed: ${tar.stderr}`)
  mkdirSync(dest, { recursive: true })
  const untar = spawnSync('tar', ['-xzf', archive, '-C', dest], { encoding: 'utf8' })
  rmSync(archive, { force: true })
  if (untar.status !== 0) throw new Error(`tar extract failed: ${untar.stderr}`)
  mkdirSync(join(dest, 'runtime'), { recursive: true })
  cpFile(join(REPO_ROOT, 'runtime', 'README.md'), join(dest, 'runtime', 'README.md'))
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(dest, 'node_modules'), 'dir')
  return dest
}

export function cleanupFixture(root: string) {
  rmSync(root, { recursive: true, force: true })
}

function cpFile(from: string, to: string) {
  if (existsSync(from)) writeFileSync(to, readFileSync(from))
}

export function runNode(root: string, args: string[], env: NodeJS.ProcessEnv = process.env) {
  return spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env })
}

export const verify = (root: string) => runNode(root, ['checks/verify.ts'])
export const backlogVerify = (root: string) => runNode(root, ['checks/backlog.ts', 'verify'])

export function report(label: string, detail: string) {
  console.error(`REPRO ${label}: ${detail}`)
}

export function finish(reproduced: boolean, ids: string[], detail: string): never {
  if (reproduced) {
    console.error(`REPRO RESULT: exit 1 — bug reproduced (${ids.join(', ')})`)
    console.error(detail)
    process.exit(1)
  }
  console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
  process.exit(0)
}

/** Append a byte-identical copy of a mutation report file (optional for reviewers). */
export function saveRaw(name: string, content: string) {
  mkdirSync(join(HUNT_DIR, 'raw'), { recursive: true })
  writeFileSync(join(HUNT_DIR, 'raw', name), content)
}
