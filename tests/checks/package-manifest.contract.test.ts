import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const manifest = JSON.parse(readFileSync(new URL('../../packages/dsh-deals-butler/package.json', import.meta.url), 'utf8'))
const companionManifest = JSON.parse(readFileSync(new URL('../../packages/dsh-deals-companion-template/package.json', import.meta.url), 'utf8'))

test('packing the source package builds the gitignored runtime entrypoints first', () => {
  assert.match(manifest.scripts?.prepack ?? '', /build/, 'package must not pack a source checkout without lib/')
  assert.ok(Array.isArray(manifest.files))
  assert.ok(manifest.files.includes('lib'))
  assert.ok(!manifest.files.includes('content'), 'zero-consumer placeholder directory must not be in the tarball')
  assert.equal(manifest.exports?.['./presets/deals.patch.yml'], './presets/deals.patch.yml', 'exports must expose ./presets/deals.patch.yml declared in dsh.bundle.patch')
})

test('the package manifest keeps the current verified DSH version in its engine requirement', () => {
  const current = JSON.parse(readFileSync(new URL('../../docs/verification/current-dsh.json', import.meta.url), 'utf8'))
  assert.equal(manifest.engines.dsh, `^${current.verified}`)
  assert.equal(manifest.engines.node, current.node)
  assert.ok(manifest.private === true, 'this package is private and has no npm release claim')
  assert.equal(manifest.license, 'UNLICENSED')
})

test('companion template manifest declares prepack build, lib files, engine parity, and UNLICENSED private status', () => {
  const current = JSON.parse(readFileSync(new URL('../../docs/verification/current-dsh.json', import.meta.url), 'utf8'))
  assert.match(companionManifest.scripts?.prepack ?? '', /build/, 'companion template must build before packing on a cold tree')
  assert.ok(Array.isArray(companionManifest.files) && companionManifest.files.includes('lib'))
  assert.equal(companionManifest.engines.dsh, `^${current.verified}`)
  assert.equal(companionManifest.engines.node, current.node)
  assert.equal(companionManifest.private, true)
  assert.equal(companionManifest.license, 'UNLICENSED')
})
