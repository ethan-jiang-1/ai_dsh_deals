#!/usr/bin/env node
/**
 * 07 — `checks/verify.ts` never checks that the bundle's `files` allowlist
 * actually contains the runtime assets (presets, locale, cordis.patch.yml)
 * or that `main` points somewhere real. Dropping them keeps `pnpm verify`
 * green; the staged package would then not define the preset or ship its
 * locale/patch rows (only probe:dist would notice later).
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, verify } from './repro-common.ts'

const root = makeFixture('07-package-files-coverage')
const manifestFile = join(root, 'packages', 'dsh-deals-butler', 'package.json')
const original = readFileSync(manifestFile, 'utf8')

function mutate(label: string, change: (json: any) => void) {
  const json = JSON.parse(original)
  change(json)
  writeFileSync(manifestFile, `${JSON.stringify(json, null, 2)}\n`)
  const v = verify(root)
  console.log(`[${label}] files=${JSON.stringify(json.files)} main=${json.main} -> verify exit ${v.status}`)
  writeFileSync(manifestFile, original)
  return v.status === 0
}

const a = mutate('drop runtime assets from files', (json) => {
  json.files = json.files.filter((entry: string) => entry === 'lib' || entry === 'icon.svg' || entry === 'README.md')
})
const b = mutate('main points at a missing file', (json) => { json.main = './lib/host/does-not-exist.js' })
const c = mutate('drop exports["./client"]', (json) => { delete json.exports['./client'] })

console.log('verify calls checkManifest for required bundle files (which exist), but never that files[] covers them, nor main/exports existence beyond the ones present')
if (a && b && c) {
  console.error('REPRO 07: verify stays green after files[] drops presets/locale/cordis, after main points at a missing file, and after exports["./client"] is deleted')
  console.error('REPRO RESULT: exit 1 — bug reproduced (package files/main/exports coverage gate)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
