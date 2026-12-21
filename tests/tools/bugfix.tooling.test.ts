import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const HARNESS = fileURLToPath(new URL('../../tools/harness.ts', import.meta.url))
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
    mkdirSync(join(root, 'tools'), { recursive: true })
    mkdirSync(join(root, 'packages', 'dsh-deals-butler'), { recursive: true })
    mkdirSync(join(root, 'runtime'), { recursive: true })
    mkdirSync(join(externalHome, 'profiles', 'business-butler'), { recursive: true })
    mkdirSync(bin, { recursive: true })
    cpSync(HARNESS, join(root, 'tools', 'harness.ts'))
    cpSync(fileURLToPath(new URL('../../tools/pnpm-store.ts', import.meta.url)), join(root, 'tools', 'pnpm-store.ts'))
    cpSync(fileURLToPath(new URL('../../tools/harness-inherit-policy.ts', import.meta.url)), join(root, 'tools', 'harness-inherit-policy.ts'))
    cpSync(PLUGIN_PACKAGE, join(root, 'packages', 'dsh-deals-butler', 'package.json'))
    writeFileSync(join(externalHome, 'profiles', 'business-butler', 'package.json'), '{"name":"external-profile"}\n')
    symlinkSync(externalHome, join(root, 'runtime', 'harness-home'), 'dir')
    const fakeDsh = join(bin, 'dsh')
    writeFileSync(fakeDsh, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FAKE_DSH_LOG"\n')
    chmodSync(fakeDsh, 0o755)
    const result = spawnSync(process.execPath, [join(root, 'tools', 'harness.ts'), 'setup'], {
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
  const template = readFileSync(fileURLToPath(new URL('../../tools/dist-readme.template', import.meta.url)), 'utf8')
  assert.doesNotMatch(template, /\.mjs\b/)
  assert.doesNotMatch(template, /__TEST_COUNT__/)
  assert.doesNotMatch(template, /passing|107 项/)
  assert.match(template, /checks\/verify\.ts/)
  assert.match(template, /tools\/build-dist\.ts/)
})
