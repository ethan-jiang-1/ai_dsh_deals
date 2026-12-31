import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const HARNESS = fileURLToPath(new URL('../../tools/harness/harness.ts', import.meta.url))
const OVERLAY = fileURLToPath(new URL('../../tools/harness/harness.patch.yml', import.meta.url))
const PLUGIN_DIR = fileURLToPath(new URL('../../packages/dsh-deals-butler', import.meta.url))
const DEMO_DATA_DIR = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function runHarness(args: any) {
  return spawnSync(process.execPath, [HARNESS, ...args], { encoding: 'utf8' })
}

test('the harness overlay removes generic DSH navigation and developer trajectory from the Business butler sidebar', () => {
  const rows = parseYaml(readFileSync(OVERLAY, 'utf8')) as any[]
  for (const id of ['ui-plugin-manager', 'ui-schedule', 'entry-customization', 'ui-trajectory']) {
    const row = rows.find((entry) => entry && entry.id === id)
    assert.equal(row?.disabled, true, `${id} must disappear from the Business butler harness`)
  }
  const models = rows.find((entry: any) => entry && entry.id === 'ui-settings-models')
  assert.equal(models?.config?.credentialOnboarding, false, 'the existing onboarding suppression stays in place')
})

test('harness start skips inheriting ~/.dsh when --no-inherit-model or DEALS_INHERIT_DEFAULT_MODEL=0 is set and for custom isolated --home', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-no-inherit-'))
  const home = join(root, 'home')
  const fakeUserHome = join(root, 'user-home')
  const profile = 'preview-no-inherit'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const argsFile = join(root, 'args.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(join(fakeUserHome, '.dsh', 'profiles', 'web'), { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"preview"}\n')
    writeFileSync(join(fakeUserHome, '.dsh', 'profiles', 'web', 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
    writeFileSync(join(fakeUserHome, '.dsh', '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-harness-test\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE_DSH_ARGS"\n')
    chmodSync(fakeDsh, 0o755)

    const baseEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: fakeUserHome,
      PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
      FAKE_DSH_ARGS: argsFile,
    }
    delete baseEnv.DEALS_INHERIT_DEFAULT_MODEL

    const customHomeRun = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(customHomeRun.status, 0)
    assert.deepEqual(readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '--profile', profile, '--patch', OVERLAY, '--port', '3087', '--no-open',
    ])

    const explicitOptIn = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--inherit-default-model'], {
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(explicitOptIn.status, 0)
    const optInArgs = readFileSync(argsFile, 'utf8').trim().split('\n')
    assert.ok(optInArgs.includes(join(home, 'inherited-model.patch.yml')), 'explicit --inherit-default-model must append inherited overlay')
    assert.match(explicitOptIn.stdout, /Inherited default model: deepseek-official \/ deepseek-flash/)
    assert.match(explicitOptIn.stdout, /refs 1, records 0/)

    const disabledByFlag = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--inherit-default-model', '--no-inherit-model'], {
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(disabledByFlag.status, 0)
    assert.equal(readFileSync(argsFile, 'utf8').includes('inherited-model.patch.yml'), false)

    const disabledByEnv = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--inherit-default-model'], {
      env: { ...baseEnv, DEALS_INHERIT_DEFAULT_MODEL: '0' },
      encoding: 'utf8',
    })
    assert.equal(disabledByEnv.status, 0)
    assert.equal(readFileSync(argsFile, 'utf8').includes('inherited-model.patch.yml'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness start reports external CLI auth without warning when inheriting dsh-agy-link with no matching credentials', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-agy-cli-auth-'))
  const home = join(root, 'home')
  const fakeUserHome = join(root, 'user-home')
  const profile = 'preview-agy'
  const profileDir = join(home, 'profiles', profile)
  const webDir = join(fakeUserHome, '.dsh', 'profiles', 'web')
  const agyPkgDir = join(webDir, 'node_modules', 'dsh-agy-link')
  const agyDistDir = join(agyPkgDir, 'dist')
  const fakeBin = join(root, 'bin')
  const argsFile = join(root, 'args.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(agyDistDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"preview"}\n')
    writeFileSync(join(webDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-web',
      dependencies: { 'dsh-agy-link': '0.6.200' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-agy-link'] } },
    }, null, 2))
    writeFileSync(join(agyPkgDir, 'package.json'), JSON.stringify({
      name: 'dsh-agy-link',
      version: '0.6.200',
      description: 'Google Antigravity (agy CLI) models for DeepSeek Harness',
      exports: { '.': './dist/index.js', './client': './dist/client.js' },
      peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { inject: ['slots', 'locale'], platform: 'web' } },
    }, null, 2))
    writeFileSync(join(agyDistDir, 'index.js'), 'export const name = "antigravity"; export function apply() {}\n')
    writeFileSync(join(agyPkgDir, 'cordis.patch.yml'), '- insert:\n    - id: agy-link\n      name: dsh-agy-link\n      config:\n        enabled: "true"\n')
    writeFileSync(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeFileSync(join(fakeUserHome, '.dsh', '.credentials.yaml'), 'version: 1\nrefs:\n  OPENROUTER_API_KEY: sk-unrelated\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE_DSH_ARGS"\n')
    chmodSync(fakeDsh, 0o755)

    const baseEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: fakeUserHome,
      PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
      FAKE_DSH_ARGS: argsFile,
    }
    delete baseEnv.DEALS_INHERIT_DEFAULT_MODEL

    const run = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--inherit-default-model'], {
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, /external CLI auth/)
    assert.equal(run.stderr.includes('no credentials were copied'), false, `unexpected stderr: ${run.stderr}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness start inherits ~/.dsh automatically for the default repository home unless explicitly disabled', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-default-home-inherit-'))
  const fakeUserHome = join(root, 'user-home')
  const fakeRepo = join(root, 'repo')
  const fakeHome = join(fakeRepo, 'runtime', 'harness-home')
  const profileDir = join(fakeHome, 'profiles', 'business-butler')
  const fakeBin = join(root, 'bin')
  const argsFile = join(root, 'args.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(join(fakeRepo, 'tools', 'harness'), { recursive: true })
    mkdirSync(join(fakeRepo, 'tools', 'test'), { recursive: true })
    mkdirSync(join(fakeRepo, 'packages', 'dsh-deals-butler'), { recursive: true })
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(join(fakeUserHome, '.dsh', 'profiles', 'web'), { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'harness.ts'), readFileSync(HARNESS, 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'inherit-policy.ts'), readFileSync(join(repoRoot, 'tools/harness/inherit-policy.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'pnpm-store.ts'), readFileSync(join(repoRoot, 'tools/harness/pnpm-store.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'default-model-inherit.ts'), readFileSync(join(repoRoot, 'tools/harness/default-model-inherit.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'test', 'compile-cache.ts'), readFileSync(join(repoRoot, 'tools/test/compile-cache.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'packages', 'dsh-deals-butler', 'package.json'), readFileSync(join(repoRoot, 'packages/dsh-deals-butler/package.json'), 'utf8'))
    writeFileSync(join(profileDir, 'package.json'), '{"name":"business-butler"}\n')
    writeFileSync(join(fakeUserHome, '.dsh', 'profiles', 'web', 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
    writeFileSync(join(fakeUserHome, '.dsh', '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-default-home-test\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE_DSH_ARGS"\n')
    chmodSync(fakeDsh, 0o755)

    const baseEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: fakeUserHome,
      PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
      FAKE_DSH_ARGS: argsFile,
    }
    delete baseEnv.DEALS_INHERIT_DEFAULT_MODEL

    // Link node_modules so the temporary copy can resolve yaml in ESM
    symlinkSync(join(repoRoot, 'node_modules'), join(fakeRepo, 'node_modules'), 'dir')
    const autoRun = spawnSync(process.execPath, [join(fakeRepo, 'tools', 'harness', 'harness.ts'), 'start'], {
      cwd: repoRoot,
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(autoRun.status, 0, autoRun.stderr)
    assert.equal(readFileSync(argsFile, 'utf8').includes('inherited-model.patch.yml'), true, 'default repository home must inherit ~/.dsh model automatically')
    assert.match(autoRun.stdout, /Inherited default model: deepseek-official \/ deepseek-flash/)

    const noInheritFlag = spawnSync(process.execPath, [join(fakeRepo, 'tools', 'harness', 'harness.ts'), 'start', '--no-inherit-model'], {
      cwd: repoRoot,
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(noInheritFlag.status, 0, noInheritFlag.stderr)
    assert.equal(readFileSync(argsFile, 'utf8').includes('inherited-model.patch.yml'), false, '--no-inherit-model must disable default-home inheritance')

    const noInheritEnv = spawnSync(process.execPath, [join(fakeRepo, 'tools', 'harness', 'harness.ts'), 'start'], {
      cwd: repoRoot,
      env: { ...baseEnv, DEALS_INHERIT_DEFAULT_MODEL: '0' },
      encoding: 'utf8',
    })
    assert.equal(noInheritEnv.status, 0, noInheritEnv.stderr)
    assert.equal(readFileSync(argsFile, 'utf8').includes('inherited-model.patch.yml'), false, 'DEALS_INHERIT_DEFAULT_MODEL=0 must disable default-home inheritance')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness start prefers built-in deepseek-official over antigravity plugin when DEEPSEEK_API_KEY exists in ~/.dsh', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-prefer-ds-'))
  const fakeUserHome = join(root, 'user-home')
  const fakeRepo = join(root, 'repo')
  const fakeHome = join(fakeRepo, 'runtime', 'harness-home')
  const profileDir = join(fakeHome, 'profiles', 'business-butler')
  const webDir = join(fakeUserHome, '.dsh', 'profiles', 'web')
  const agyPkgDir = join(webDir, 'node_modules', 'dsh-agy-link')
  const agyDistDir = join(agyPkgDir, 'dist')
  const fakeBin = join(root, 'bin')
  const argsFile = join(root, 'args.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(join(fakeRepo, 'tools', 'harness'), { recursive: true })
    mkdirSync(join(fakeRepo, 'tools', 'test'), { recursive: true })
    mkdirSync(join(fakeRepo, 'packages', 'dsh-deals-butler'), { recursive: true })
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(agyDistDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'harness.ts'), readFileSync(HARNESS, 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'inherit-policy.ts'), readFileSync(join(repoRoot, 'tools/harness/inherit-policy.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'pnpm-store.ts'), readFileSync(join(repoRoot, 'tools/harness/pnpm-store.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'harness', 'default-model-inherit.ts'), readFileSync(join(repoRoot, 'tools/harness/default-model-inherit.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'tools', 'test', 'compile-cache.ts'), readFileSync(join(repoRoot, 'tools/test/compile-cache.ts'), 'utf8'))
    writeFileSync(join(fakeRepo, 'packages', 'dsh-deals-butler', 'package.json'), readFileSync(join(repoRoot, 'packages/dsh-deals-butler/package.json'), 'utf8'))
    writeFileSync(join(profileDir, 'package.json'), '{"name":"business-butler"}\n')
    writeFileSync(join(webDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-web',
      dependencies: { 'dsh-agy-link': '0.6.200' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-agy-link'] } },
    }, null, 2))
    writeFileSync(join(agyPkgDir, 'package.json'), JSON.stringify({
      name: 'dsh-agy-link',
      version: '0.6.200',
      description: 'Google Antigravity (agy CLI) models for DeepSeek Harness',
      exports: { '.': './dist/index.js' },
      peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    }, null, 2))
    writeFileSync(join(agyDistDir, 'index.js'), 'export const name = "antigravity"; export function apply() {}\n')
    writeFileSync(join(agyPkgDir, 'cordis.patch.yml'), '- insert:\n    - id: agy-link\n      name: dsh-agy-link\n      config:\n        enabled: "true"\n')
    writeFileSync(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeFileSync(join(fakeUserHome, '.dsh', '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-ds-only\n  OPENROUTER_API_KEY: sk-skip-or\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE_DSH_ARGS"\n')
    chmodSync(fakeDsh, 0o755)
    symlinkSync(join(repoRoot, 'node_modules'), join(fakeRepo, 'node_modules'), 'dir')

    const baseEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: fakeUserHome,
      PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
      FAKE_DSH_ARGS: argsFile,
    }
    delete baseEnv.DEALS_INHERIT_DEFAULT_MODEL

    const run = spawnSync(process.execPath, [join(fakeRepo, 'tools', 'harness', 'harness.ts'), 'start'], {
      cwd: repoRoot,
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, /Inherited default model: deepseek-official \/ deepseek-flash \(refs 1, records 0; read-only from ~\/\.dsh\)/)
    const overlayText = readFileSync(join(fakeHome, 'inherited-model.patch.yml'), 'utf8')
    assert.equal(overlayText.includes('agy-link'), false)
    assert.equal(overlayText.includes('insert:'), false)
    assert.equal(existsSync(join(profileDir, '.inherited-providers')), false)
    const creds = parseYaml(readFileSync(join(fakeHome, '.credentials.yaml'), 'utf8')) as { refs: Record<string, string> }
    assert.deepEqual(Object.keys(creds.refs), ['DEEPSEEK_API_KEY'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness refuses shipped profile names before touching a DSH home', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-reserved-'))
  const home = join(root, 'home')
  try {
    for (const profile of ['web', 'Desktop', 'sdk', 'cua-mcp']) {
      const result = runHarness(['setup', '--home', home, '--profile', profile])
      assert.equal(result.status, 1)
      assert.match(result.stderr, /Refusing to use the shipped profile/)
    }
    assert.equal(existsSync(home), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness refuses to reuse an existing non-isolated profile without --reuse-existing', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-existing-'))
  const profileDir = join(root, 'profiles', 'existing-preview')
  const manifest = join(profileDir, 'package.json')
  try {
    mkdirSync(profileDir, { recursive: true })
    writeFileSync(manifest, '{"name":"preexisting"}\n')
    const before = readFileSync(manifest, 'utf8')
    const result = runHarness(['setup', '--home', root, '--profile', 'existing-preview'])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Refusing to modify existing profile/)
    assert.match(result.stderr, /--reuse-existing/)
    assert.equal(readFileSync(manifest, 'utf8'), before)
    assert.equal(existsSync(join(profileDir, 'node_modules')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness refuses to overwrite a partial profile directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-partial-'))
  const profileDir = join(root, 'profiles', 'partial-profile')
  try {
    mkdirSync(profileDir, { recursive: true })
    writeFileSync(join(profileDir, 'notes.txt'), 'do not replace\n')
    const result = runHarness(['setup', '--home', root, '--profile', 'partial-profile'])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /not a DSH profile/)
    assert.equal(readFileSync(join(profileDir, 'notes.txt'), 'utf8'), 'do not replace\n')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness start defaults the home-panel data folder but respects an explicit DEALS_DATA_DIR', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-start-'))
  const home = join(root, 'home')
  const profile = 'preview-start'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const output = join(root, 'captured.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"preview"}\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n%s" "$DEALS_DATA_DIR" "${DEALS_DEMO-unset}" > "$FAKE_DSH_OUT"\n')
    chmodSync(fakeDsh, 0o755)

    const baseEnv: NodeJS.ProcessEnv = { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ''}`, FAKE_DSH_OUT: output }
    delete baseEnv.DEALS_DATA_DIR
    delete baseEnv.DEALS_DEMO
    const inherited = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], { env: baseEnv })
    assert.equal(inherited.status, 0)
    assert.equal(readFileSync(output, 'utf8'), `${DEMO_DATA_DIR.replace(/\/$/, '')}\n1`)

    const explicit = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
      env: { ...baseEnv, DEALS_DATA_DIR: '/tmp/company/生意管家' },
    })
    assert.equal(explicit.status, 0)
    assert.equal(readFileSync(output, 'utf8'), '/tmp/company/生意管家\nunset')

    const explicitDemo = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
      env: { ...baseEnv, DEALS_DATA_DIR: '/tmp/company/生意管家', DEALS_DEMO: '0' },
    })
    assert.equal(explicitDemo.status, 0)
    assert.equal(readFileSync(output, 'utf8'), '/tmp/company/生意管家\n0')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness start keeps the browser closed, applies the harness overlay, and uses the 3087 default port with env and flag overrides', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-port-'))
  const home = join(root, 'home')
  const profile = 'preview-port'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const argsFile = join(root, 'args.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"preview"}\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE_DSH_ARGS"\n')
    chmodSync(fakeDsh, 0o755)

    const baseEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
      FAKE_DSH_ARGS: argsFile,
    }
    delete baseEnv.DEALS_DATA_DIR
    delete baseEnv.DEALS_DEMO
    delete baseEnv.DEALS_RUN_PORT

    const automatic = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
      env: baseEnv,
      encoding: 'utf8',
    })
    assert.equal(automatic.status, 0)
    assert.deepEqual(readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '--profile', profile, '--patch', OVERLAY, '--port', '3087', '--no-open',
    ])

    const fromEnv = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
      env: { ...baseEnv, DEALS_RUN_PORT: '3198' },
      encoding: 'utf8',
    })
    assert.equal(fromEnv.status, 0)
    assert.deepEqual(readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '--profile', profile, '--patch', OVERLAY, '--port', '3198', '--no-open',
    ])

    const explicit = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--port', '3199', '--open'], {
      env: { ...baseEnv, DEALS_RUN_PORT: '3198' },
      encoding: 'utf8',
    })
    assert.equal(explicit.status, 0)
    assert.deepEqual(readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '--profile', profile, '--patch', OVERLAY, '--port', '3199',
    ])

    const automaticPort = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile, '--port', '0'], {
      env: { ...baseEnv, DEALS_RUN_PORT: '3198' },
      encoding: 'utf8',
    })
    assert.equal(automaticPort.status, 0)
    assert.deepEqual(readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '--profile', profile, '--patch', OVERLAY, '--port', '0', '--no-open',
    ])

    for (const bad of ['-1', '65536', 'not-a-port']) {
      writeFileSync(argsFile, '')
      const invalid = spawnSync(process.execPath, [HARNESS, 'start', '--home', home, '--profile', profile], {
        env: { ...baseEnv, DEALS_RUN_PORT: bad },
        encoding: 'utf8',
      })
      assert.notEqual(invalid.status, 0, `DEALS_RUN_PORT=${bad} must be rejected`)
      assert.match(invalid.stderr, /DEALS_RUN_PORT/)
      assert.equal(readFileSync(argsFile, 'utf8'), '', `DEALS_RUN_PORT=${bad} must not launch dsh`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness setup refreshes an already installed local plugin so changed files reach the profile', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-refresh-'))
  const home = join(root, 'home')
  const profile = 'preview-refresh'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const logFile = join(root, 'calls.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), `${JSON.stringify({
      name: 'dsh-profile-preview-refresh',
      dependencies: { '@local/dsh-deals-butler': `file:${PLUGIN_DIR}` },
    })}\n`)
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FAKE_DSH_LOG"\n')
    chmodSync(fakeDsh, 0o755)

    const env = { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ''}`, FAKE_DSH_LOG: logFile }
    const result = spawnSync(process.execPath, [
      HARNESS, 'setup', '--home', home, '--profile', profile, '--reuse-existing',
    ], { env, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(readFileSync(logFile, 'utf8').trim().split('\n'), [
      `plugin --profile ${profile} remove @local/dsh-deals-butler`,
      `plugin --profile ${profile} add file:${PLUGIN_DIR}`,
    ])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness setup only installs when the profile has no local plugin yet', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-install-'))
  const home = join(root, 'home')
  const profile = 'preview-install'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const logFile = join(root, 'calls.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"dsh-profile-preview-install"}\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FAKE_DSH_LOG"\n')
    chmodSync(fakeDsh, 0o755)

    const env = { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ''}`, FAKE_DSH_LOG: logFile }
    const result = spawnSync(process.execPath, [
      HARNESS, 'setup', '--home', home, '--profile', profile, '--reuse-existing',
    ], { env, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(readFileSync(logFile, 'utf8').trim().split('\n'), [
      `plugin --profile ${profile} add file:${PLUGIN_DIR}`,
    ])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('harness pins the pnpm store inside the repo so a workspace-write sandbox cannot pick another store for plugin installs', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-harness-store-'))
  const home = join(root, 'home')
  const profile = 'preview-store'
  const profileDir = join(home, 'profiles', profile)
  const fakeBin = join(root, 'bin')
  const storeFile = join(root, 'store-dir.txt')
  const fakeDsh = join(fakeBin, 'dsh')
  try {
    mkdirSync(profileDir, { recursive: true })
    mkdirSync(fakeBin, { recursive: true })
    writeFileSync(join(profileDir, 'package.json'), '{"name":"dsh-profile-preview-store"}\n')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s" "$pnpm_config_store_dir" > "$FAKE_DSH_STORE"\n')
    chmodSync(fakeDsh, 0o755)

    const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ''}`, FAKE_DSH_STORE: storeFile }
    delete env.pnpm_config_store_dir
    const result = spawnSync(process.execPath, [
      HARNESS, 'setup', '--home', home, '--profile', profile, '--reuse-existing',
    ], { env, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readFileSync(storeFile, 'utf8'), join(fileURLToPath(new URL('../..', import.meta.url)), '.pnpm-store'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
