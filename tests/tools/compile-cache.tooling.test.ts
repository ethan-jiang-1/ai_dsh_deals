import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import {
  COMPILE_CACHE_SUBDIR,
  compileCacheEnv,
  resolveDefaultCompileCacheDir,
} from '../../tools/test/compile-cache.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))

interface WorkflowStep {
  readonly name?: string
  readonly uses?: string
  readonly run?: string
}

interface WorkflowFile {
  readonly jobs?: Record<string, { readonly steps?: readonly WorkflowStep[] }>
}

function listFilesRecursive(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFilesRecursive(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

test('compileCacheEnv honors explicit env, opt-outs, ephemeralDir, XDG_CACHE_HOME, and homedir fallback', () => {
  const syntheticHome = join(tmpdir(), 'deals-cc-home')
  const syntheticXdg = join(tmpdir(), 'deals-cc-xdg')
  const syntheticEphemeral = join(tmpdir(), 'deals-cc-ephemeral')
  const ciTemp = join(tmpdir(), 'deals-cc-ci-temp')

  assert.deepEqual(
    compileCacheEnv({ env: { NODE_COMPILE_CACHE: ciTemp }, ephemeralDir: syntheticEphemeral, homedir: () => syntheticHome }),
    {},
    'must never override explicit NODE_COMPILE_CACHE (including CI runner.temp)',
  )
  assert.deepEqual(
    compileCacheEnv({ env: { NODE_COMPILE_CACHE: '' }, ephemeralDir: syntheticEphemeral, homedir: () => syntheticHome }),
    {},
    'must respect empty NODE_COMPILE_CACHE="" opt-out',
  )
  assert.deepEqual(
    compileCacheEnv({ env: { NODE_DISABLE_COMPILE_CACHE: '1' }, ephemeralDir: syntheticEphemeral, homedir: () => syntheticHome }),
    {},
    'must respect NODE_DISABLE_COMPILE_CACHE=1 opt-out even when ephemeralDir is provided',
  )
  assert.equal(
    resolveDefaultCompileCacheDir({ env: { XDG_CACHE_HOME: syntheticXdg }, homedir: () => syntheticHome }),
    join(syntheticXdg, COMPILE_CACHE_SUBDIR),
  )
  assert.equal(
    resolveDefaultCompileCacheDir({ env: { XDG_CACHE_HOME: 'relative/cache' }, homedir: () => syntheticHome }),
    join(syntheticHome, '.cache', COMPILE_CACHE_SUBDIR),
  )
  assert.equal(
    resolveDefaultCompileCacheDir({ env: {}, ephemeralDir: syntheticEphemeral, homedir: () => syntheticHome }),
    syntheticEphemeral,
  )
  assert.deepEqual(
    compileCacheEnv({
      env: {},
      homedir: () => { throw new Error('no home') },
    }),
    {},
  )
  assert.deepEqual(
    compileCacheEnv({ env: {}, homedir: () => '' }),
    {},
  )
  assert.deepEqual(
    compileCacheEnv({ env: {}, homedir: () => 'relative/home' }),
    {},
  )
})

test('CI workflow redirects NODE_COMPILE_CACHE to runner.temp before pnpm/node calls without actions/cache', () => {
  const raw = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'verify.yml'), 'utf8')
  const parsed = parseYaml(raw) as WorkflowFile
  const steps = parsed.jobs?.verify?.steps ?? []
  assert.ok(steps.length > 0, 'verify job must define steps')

  const redirectIndex = steps.findIndex((step) =>
    typeof step.run === 'string'
    && step.run.includes('NODE_COMPILE_CACHE=${{ runner.temp }}/node-compile-cache')
    && step.run.includes('GITHUB_ENV'),
  )
  assert.ok(redirectIndex >= 0, 'verify.yml must redirect NODE_COMPILE_CACHE to runner.temp via GITHUB_ENV')

  const pnpmSetupIndex = steps.findIndex((step) => typeof step.uses === 'string' && step.uses.startsWith('pnpm/action-setup'))
  const npmInstallIndex = steps.findIndex((step) => typeof step.run === 'string' && step.run.includes('npm install'))
  const pnpmInstallIndex = steps.findIndex((step) => typeof step.run === 'string' && step.run.includes('pnpm install'))
  const checkFullIndex = steps.findIndex((step) => typeof step.run === 'string' && step.run.includes('pnpm check:full'))

  assert.ok(pnpmSetupIndex > redirectIndex, 'redirect must precede pnpm/action-setup')
  assert.ok(npmInstallIndex > redirectIndex, 'redirect must precede npm install')
  assert.ok(pnpmInstallIndex > redirectIndex, 'redirect must precede pnpm install')
  assert.ok(checkFullIndex > redirectIndex, 'redirect must precede pnpm check:full')

  const hasCompileCacheAction = steps.some((step) =>
    typeof step.uses === 'string'
    && step.uses.startsWith('actions/cache')
    && JSON.stringify(step).includes('node-compile-cache'),
  )
  assert.equal(hasCompileCacheAction, false, 'must not persist node-compile-cache with actions/cache')
  assert.match(raw, /node-version:\s*"24\.23\.0"/, 'CI must remain on Node 24.x')
})

test('.envrc configures project-level NODE_COMPILE_CACHE under XDG/HOME cache only', () => {
  const envrc = readFileSync(join(REPO_ROOT, '.envrc'), 'utf8')
  assert.match(
    envrc,
    /^export NODE_COMPILE_CACHE="\$\{XDG_CACHE_HOME:-\$HOME\/\.cache\}\/node-compile-cache"$/m,
  )
  assert.doesNotMatch(envrc, /\/tmp\b/, '.envrc must not point at /tmp')
  assert.doesNotMatch(envrc, /ai_dsh_deals/, '.envrc must not point inside the workspace')
  assert.doesNotMatch(envrc, /\/Users\/|\/home\//, '.envrc must not hardcode private user paths')
})

test('multi-spawn runners wire compileCacheEnv from tools/test/compile-cache.ts', () => {
  for (const rel of [
    'tools/test/run-tests.ts',
    'checks/gate-negative.ts',
    'tools/harness/harness.ts',
    'probes/shared/runtime-fixture.ts',
  ]) {
    const content = readFileSync(join(REPO_ROOT, rel), 'utf8')
    assert.match(content, /compile-cache\.ts/, `${rel} must import compile-cache.ts`)
    assert.match(content, /compileCacheEnv\(/, `${rel} must call compileCacheEnv()`)
  }
})

test('real Node subprocess writes compile cache, respects disable flag, and falls back silently on unwritable path', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-compile-cache-proc-'))
  try {
    const scriptPath = join(scratch, 'sample.ts')
    const cacheEnabled = join(scratch, 'enabled-cache')
    const cacheDisabled = join(scratch, 'disabled-cache')
    writeFileSync(
      scriptPath,
      'const add = (a: number, b: number): number => a + b;\nconsole.log(`sum=${add(19, 23)}`);\n',
      'utf8',
    )

    const baseEnv: NodeJS.ProcessEnv = { ...process.env }
    delete baseEnv.NODE_COMPILE_CACHE
    delete baseEnv.NODE_DISABLE_COMPILE_CACHE

    const uncached = spawnSync(process.execPath, [scriptPath], { env: baseEnv, encoding: 'utf8' })
    assert.equal(uncached.status, 0, uncached.stderr)

    const cached = spawnSync(process.execPath, [scriptPath], {
      env: { ...baseEnv, NODE_COMPILE_CACHE: cacheEnabled },
      encoding: 'utf8',
    })
    assert.equal(cached.status, 0, cached.stderr)
    assert.equal(cached.stdout, uncached.stdout)
    assert.ok(listFilesRecursive(cacheEnabled).length >= 1, 'expected NODE_COMPILE_CACHE to persist at least one cache file')

    const disabled = spawnSync(process.execPath, [scriptPath], {
      env: { ...baseEnv, NODE_COMPILE_CACHE: cacheDisabled, NODE_DISABLE_COMPILE_CACHE: '1' },
      encoding: 'utf8',
    })
    assert.equal(disabled.status, 0, disabled.stderr)
    assert.equal(disabled.stdout, uncached.stdout)
    assert.throws(() => readdirSync(cacheDisabled), 'NODE_DISABLE_COMPILE_CACHE=1 must not populate cache dir')

    const unwritable = spawnSync(process.execPath, [scriptPath], {
      env: { ...baseEnv, NODE_COMPILE_CACHE: '/dev/null/cannot-create' },
      encoding: 'utf8',
    })
    assert.equal(unwritable.status, 0)
    assert.equal(unwritable.stdout, uncached.stdout)
    assert.equal(unwritable.stderr, '')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
