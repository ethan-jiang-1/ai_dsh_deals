import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const HARNESS = fileURLToPath(new URL('../../tools/harness/harness.ts', import.meta.url))
const PLUGIN_PACKAGE = fileURLToPath(new URL('../../packages/dsh-deals-butler/package.json', import.meta.url))

function mockContext() {
  const tools: any[] = []
  const ctx = {
    tools: {
      register(tool: any) {
        tools.push(tool)
        return () => {}
      },
      guard() {
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return WORKSPACE
      },
    },
  }
  registerTools(ctx, {})
  return tools
}

test('BUG-021: an explicit absolute dataDir is rejected even when it points inside the workspace', async () => {
  const scan = mockContext().find((tool) => tool.name === 'deals_scan')
  await assert.rejects(
    () => scan.execute({ dataDir: join(WORKSPACE, '生意管家') }, { agent: {}, signal: new AbortController().signal }),
    /相对路径/,
  )
})

test('BUG-024: a symlinked default harness home is refused before setup can touch an external profile', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bugfix-harness-'))
  const bin = join(root, 'bin')
  const externalHome = join(root, 'external-home')
  const log = join(root, 'calls.txt')
  try {
    mkdirSync(join(root, 'tools', 'harness'), { recursive: true })
    mkdirSync(join(root, 'tools', 'test'), { recursive: true })
    mkdirSync(join(root, 'tools', 'build'), { recursive: true })
    mkdirSync(join(root, 'packages', 'dsh-deals-butler'), { recursive: true })
    mkdirSync(join(root, 'runtime'), { recursive: true })
    mkdirSync(join(externalHome, 'profiles', 'business-butler'), { recursive: true })
    mkdirSync(bin, { recursive: true })
    cpSync(HARNESS, join(root, 'tools', 'harness', 'harness.ts'))
    cpSync(fileURLToPath(new URL('../../tools/harness/pnpm-store.ts', import.meta.url)), join(root, 'tools', 'harness', 'pnpm-store.ts'))
    cpSync(fileURLToPath(new URL('../../tools/harness/inherit-policy.ts', import.meta.url)), join(root, 'tools', 'harness', 'inherit-policy.ts'))
    cpSync(fileURLToPath(new URL('../../tools/test/compile-cache.ts', import.meta.url)), join(root, 'tools', 'test', 'compile-cache.ts'))
    cpSync(PLUGIN_PACKAGE, join(root, 'packages', 'dsh-deals-butler', 'package.json'))
    writeFileSync(join(externalHome, 'profiles', 'business-butler', 'package.json'), '{"name":"external-profile"}\n')
    symlinkSync(externalHome, join(root, 'runtime', 'harness-home'), 'dir')
    const fakeDsh = join(bin, 'dsh')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FAKE_DSH_LOG"\n')
    chmodSync(fakeDsh, 0o755)
    const result = spawnSync(process.execPath, [join(root, 'tools', 'harness', 'harness.ts'), 'setup'], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, FAKE_DSH_LOG: log },
      encoding: 'utf8',
    })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, /符号链接/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-020: the release README template uses TypeScript paths and no stale hard-coded test count', () => {
  const template = readFileSync(fileURLToPath(new URL('../../tools/build/dist-readme.template', import.meta.url)), 'utf8')
  assert.doesNotMatch(template, /\.mjs\b/)
  assert.doesNotMatch(template, /__TEST_COUNT__/)
  assert.doesNotMatch(template, /passing|107 项/)
  assert.match(template, /checks\/verify\.ts/)
  assert.match(template, /tools\/build\/build-dist\.ts/)
})

test('BUG-302: build-plugin cleans stale files/empty dirs in lib/host|engine|tools before tsc runs', () => {
  const repoRoot = fileURLToPath(new URL('../../', import.meta.url))
  const root = mkdtempSync(join(tmpdir(), 'deals-bug302-build-plugin-'))
  try {
    const pkgDir = join(root, 'packages', 'dsh-deals-butler')
    mkdirSync(join(root, 'tools', 'harness'), { recursive: true })
    mkdirSync(join(root, 'tools', 'build'), { recursive: true })
    mkdirSync(join(pkgDir, 'src', 'host'), { recursive: true })
    mkdirSync(join(pkgDir, 'src', 'client'), { recursive: true })
    mkdirSync(join(pkgDir, 'lib', 'host'), { recursive: true })
    mkdirSync(join(pkgDir, 'lib', 'engine'), { recursive: true })
    mkdirSync(join(pkgDir, 'lib', 'tools', 'empty-stale-dir'), { recursive: true })
    const outsideSentinel = join(root, 'outside-keep.js')
    writeFileSync(outsideSentinel, '// must survive\n')
    writeFileSync(join(pkgDir, 'lib', 'host', 'stale-temp-probe.js'), '// stale\n')
    writeFileSync(join(pkgDir, 'lib', 'engine', 'stale-temp.d.ts'), 'export declare const x: number\n')

    cpSync(join(repoRoot, 'tools', 'build', 'build-plugin.ts'), join(root, 'tools', 'build', 'build-plugin.ts'))
    symlinkSync(join(repoRoot, 'node_modules'), join(root, 'node_modules'), 'dir')
    writeFileSync(join(pkgDir, 'tsconfig.build.json'), JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        outDir: 'lib',
        rootDir: 'src',
        declaration: true,
        strict: true,
        skipLibCheck: true,
        types: [],
      },
      include: ['src/**/*.ts'],
    }, null, 2))
    writeFileSync(join(pkgDir, 'src', 'host', 'index.ts'), 'export const ok = true\n')
    writeFileSync(join(pkgDir, 'src', 'client', 'index.ts'), 'export const clientOk = true\n')

    const res = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(res.status, 0, `build-plugin failed:\n${res.stdout}\n${res.stderr}`)
    assert.equal(existsSync(join(pkgDir, 'lib', 'host', 'stale-temp-probe.js')), false, 'stale lib/host/*.js must be removed')
    assert.equal(existsSync(join(pkgDir, 'lib', 'engine', 'stale-temp.d.ts')), false, 'stale lib/engine/*.d.ts must be removed')
    assert.equal(existsSync(join(pkgDir, 'lib', 'tools', 'empty-stale-dir')), false, 'stale empty dir in lib/tools must be removed')
    assert.equal(existsSync(join(pkgDir, 'lib', 'host', 'index.js')), true, 'current host entry must be built')
    assert.equal(existsSync(outsideSentinel), true, 'files outside packages/dsh-deals-butler/lib must remain untouched')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-302: build-dist rejects symlinks during staging/walking instead of omitting them from SHA256SUMS', () => {
  const repoRoot = fileURLToPath(new URL('../../', import.meta.url))
  const root = mkdtempSync(join(tmpdir(), 'deals-bug302-build-dist-'))
  try {
    const pkgDir = join(root, 'packages', 'dsh-deals-butler')
    mkdirSync(join(root, 'tools', 'harness'), { recursive: true })
    mkdirSync(join(root, 'tools', 'build'), { recursive: true })
    mkdirSync(join(pkgDir, 'lib', 'host'), { recursive: true })
    mkdirSync(join(pkgDir, 'presets'), { recursive: true })
    mkdirSync(join(pkgDir, 'locale'), { recursive: true })
    mkdirSync(join(root, 'notes'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'issues'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'bugs'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'methods'), { recursive: true })

    cpSync(join(repoRoot, 'tools', 'build', 'build-dist.ts'), join(root, 'tools', 'build', 'build-dist.ts'))
    cpSync(join(repoRoot, 'tools', 'build', 'dist-readme.template'), join(root, 'tools', 'build', 'dist-readme.template'))
    writeFileSync(join(root, 'tools', 'build', 'build-plugin.ts'), 'process.exit(0)\n')
    writeFileSync(join(pkgDir, 'lib', 'host', 'index.js'), 'export const ok = true\n')
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({
      name: '@local/dsh-deals-butler',
      version: '0.1.0',
      files: ['lib', 'presets', 'locale/*.json'],
    }, null, 2))
    writeFileSync(join(pkgDir, 'locale', 'zh.json'), '{}\n')
    const outsideSecret = join(root, 'outside-secret.md')
    writeFileSync(outsideSecret, 'SECRET\n')
    symlinkSync(outsideSecret, join(pkgDir, 'presets', 'leaked-link.md'))

    const res = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-dist.ts')], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.notEqual(res.status, 0, 'build-dist must fail loud on symlinked package file')
    assert.match(`${res.stdout}\n${res.stderr}`, /符号链接|symlink/i)
    assert.equal(existsSync(join(root, '_dist', 'dsh-deals-butler-0.1.0.tgz')), false, 'must not emit TGZ containing symlink')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
