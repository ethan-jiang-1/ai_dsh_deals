#!/usr/bin/env node
/**
 * 14 — the generated release README's documented "## 重新构建" command is
 * `node tools/build-dist.ts`, but build-dist only checks that
 * lib/host/index.js exists and then packs whatever lib/*.js is on disk.
 * After a source edit it prints "build-dist: ok" and stages the OLD compiled
 * code; the staged package (and TGZ) silently drift from src. Only
 * `pnpm build:dist` happens to rebuild via pnpm build first.
 *
 * exit 1 = bug reproduced.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, runNode } from './repro-common.ts'

const root = makeFixture('14-build-dist-stale', { withLib: true })
const src = join(root, 'packages', 'dsh-deals-butler', 'src', 'engine', 'risks.ts')
const built = join(root, 'packages', 'dsh-deals-butler', 'lib', 'engine', 'risks.js')
if (!existsSync(built)) throw new Error('the copied repository has no built bundle lib/; run pnpm build first (outside this repro)')
const marker = 'staleMarkerAfterSourceEdit'
appendFileSync(src, `\nexport const ${marker} = 'staged-stale'\n`)

const build = runNode(root, ['tools/build-dist.ts'])
const out = `${build.stdout}\n${build.stderr}`.trim()
console.log(out.split('\n').slice(-2).join('\n'))
const staged = join(root, '_dist', 'dsh-deals-butler', 'lib', 'engine', 'risks.js')
const stagedText = existsSync(staged) ? readFileSync(staged, 'utf8') : ''
const hasMarker = stagedText.includes(marker)
console.log(`build-dist exit: ${build.status}; staged lib contains the new src marker: ${hasMarker}`)

if (build.status === 0 && out.includes('build-dist: ok') && !hasMarker) {
  console.error('REPRO 14: after editing src, the release-README rebuild command `node tools/build-dist.ts` reports ok but stages the stale lib/ (source and package drift)')
  console.error('REPRO RESULT: exit 1 — bug reproduced (stale staged package after documented rebuild)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
