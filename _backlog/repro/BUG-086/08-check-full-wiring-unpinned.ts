#!/usr/bin/env node
/**
 * 08 — the `check:full` / CI wiring is not pinned: `check:runtime` may drop
 * probe:harness, probe:page, probe:v2, probe:overlay and probe:schedule (the
 * only contract test checks page:states), and `.github/workflows/verify.yml`
 * may stop running check:full entirely. `pnpm verify` and the keyless test
 * that guards check:runtime stay green.
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, runNode, verify } from './repro-common.ts'

const root = makeFixture('08-check-full-wiring')
const pkgFile = join(root, 'package.json')
const workflowFile = join(root, '.github', 'workflows', 'verify.yml')
const pkgOrig = readFileSync(pkgFile, 'utf8')
const wfOrig = readFileSync(workflowFile, 'utf8')

const pkg = JSON.parse(pkgOrig)
console.log('original check:runtime:', pkg.scripts['check:runtime'])
pkg.scripts['check:runtime'] = 'pnpm probe:page:states'
writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`)
const test = runNode(root, ['--test', 'tests/checks/page-states.contract.test.ts'])
const v1 = verify(root)
console.log(`check:runtime shrunk to page:states only -> contract test exit ${test.status}, verify exit ${v1.status}`)

writeFileSync(workflowFile, wfOrig.replace('run: pnpm check:full', 'run: echo "skipped"'))
const v2 = verify(root)
console.log(`workflow no longer runs check:full -> verify exit ${v2.status}`)
console.log(`workflow mentions check:full: ${readFileSync(workflowFile, 'utf8').includes('check:full')}`)

// restore pkg for a clean final statement
writeFileSync(pkgFile, pkgOrig)

if (test.status === 0 && v1.status === 0 && v2.status === 0) {
  console.error('REPRO 08: check:runtime may lose 5 probe segments and CI may stop running check:full without any keyless gate going red')
  console.error('REPRO RESULT: exit 1 — bug reproduced (check:full / CI wiring is not pinned)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
