#!/usr/bin/env node
/**
 * 09 — the TypeScript-only and tracked-file hygiene gates both skip
 * `packages/dsh-deals-butler/lib/`: verify's walk() drops every directory
 * named lib, and hygiene's TRACKED_FORBIDDEN list has no entry for build
 * output. A force-added hand-written .js file (or the whole generated lib)
 * therefore passes verify (incl. verifyTrackedHygiene) even though lib/ is
 * supposed to be generated-only and gitignored.
 *
 * exit 1 = bug reproduced.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, verify } from './repro-common.ts'

const root = makeFixture('09-ts-only-lib')
const jsFile = join(root, 'packages', 'dsh-deals-butler', 'lib', 'handwritten-source.js')
mkdirSync(join(root, 'packages', 'dsh-deals-butler', 'lib'), { recursive: true })
writeFileSync(jsFile, 'export const handwritten = true\n')

execFileSync('git', ['init', '-q'], { cwd: root })
execFileSync('git', ['add', '-f', 'packages/dsh-deals-butler/lib/handwritten-source.js'], { cwd: root })
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).trim().split('\n')
console.log('git ls-files:', tracked.join(', '))

const hygiene = execFileSync(process.execPath, ['--input-type=module', '-e',
  "import { verifyTrackedHygiene } from './checks/hygiene.ts'; console.log(JSON.stringify(verifyTrackedHygiene({ root: process.cwd() })))",
], { cwd: root, encoding: 'utf8' }).trim()
console.log('hygiene result:', hygiene)
const v = verify(root)
console.log(`verify exit: ${v.status}; ${(v.stdout + v.stderr).trim().split('\n').slice(-1)[0]}`)

if (JSON.parse(hygiene).problems.length === 0 && v.status === 0) {
  console.error('REPRO 09: a force-tracked hand-written .js inside packages/dsh-deals-butler/lib passes both TypeScript-only and tracked-hygiene gates')
  console.error('REPRO RESULT: exit 1 — bug reproduced (lib/ escaped both gates)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
