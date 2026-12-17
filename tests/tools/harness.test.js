import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HARNESS = fileURLToPath(new URL('../../tools/harness.mjs', import.meta.url))
const DEMO_DATA_DIR = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function runHarness(args) {
  return spawnSync(process.execPath, [HARNESS, ...args], { encoding: 'utf8' })
}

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

    const baseEnv = { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ''}`, FAKE_DSH_OUT: output }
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
