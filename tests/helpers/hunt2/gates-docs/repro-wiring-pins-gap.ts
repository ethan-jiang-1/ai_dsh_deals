#!/usr/bin/env node
/**
 * repro-wiring-pins-gap.ts — BUG candidate (gates-docs, round 2)
 *
 * `package.json` check:runtime was extended in 5fef2c2 with
 * `pnpm probe:dsh-contract`, but the only pin for check:runtime wiring
 * (tests/checks/page-states.contract.test.ts) lists six probe names and does
 * NOT include probe:dsh-contract. Removing that segment leaves every gate
 * green: the new real-DSH output-contract probe silently stops running.
 *
 * Same pin test uses only `assert.match(workflow, /run:\s*pnpm check:full/)`,
 * so `.github/workflows/verify.yml` can be changed to
 * `run: pnpm check:full || true` (CI always "passes" the full gate) and the
 * pin still passes.
 *
 * The repro copies only the four files the pin test reads into /tmp, mutates
 * them, and runs the real pin test (`node --test`). Exit 1 = mutation was not
 * caught (bug present); exit 0 = pins now catch it.
 */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'hunt2-gates-docs-wiring-'))
const PIN = 'tests/checks/page-states.contract.test.ts'

function runPin() {
  return spawnSync(process.execPath, ['--test', PIN], { cwd: temp, encoding: 'utf8' })
}

try {
  for (const file of [PIN, 'package.json', '.github/workflows/verify.yml', 'probes/browser/page-states.ts', 'probes/browser/page-inspect.ts', 'probes/shared/page-diagnostics.ts', 'probes/shared/runtime-fixture.ts', 'probes/shared/page-welcome.ts', 'tests/engine/page-state-data-oracle.contract.test.ts']) {
    mkdirSync(join(temp, file, '..'), { recursive: true })
    cpSync(join(ROOT, file), join(temp, file))
  }

  assert.equal(runPin().status, 0, 'fixture: baseline pin test must pass in the copy')

  const pkgPath = join(temp, 'package.json')
  const originalPkg = readFileSync(pkgPath, 'utf8')
  const pkg = JSON.parse(originalPkg)
  const runtime = String(pkg.scripts['check:runtime'])
  assert.ok(runtime.includes('pnpm probe:dsh-contract'), 'fixture: check:runtime should currently call probe:dsh-contract')
  pkg.scripts['check:runtime'] = runtime.replace('pnpm probe:dsh-contract && ', '')
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  const pinWithoutDshContract = runPin()
  writeFileSync(pkgPath, originalPkg)

  assert.notEqual(
    pinWithoutDshContract.status,
    0,
    'check-runtime-pin-gap: deleting the new `pnpm probe:dsh-contract` segment from check:runtime still leaves the wiring pin test green; the real-DSH snapshotJsonValue probe is now unpinned',
  )

  const workflowPath = join(temp, '.github/workflows/verify.yml')
  const originalWorkflow = readFileSync(workflowPath, 'utf8')
  writeFileSync(workflowPath, originalWorkflow.replace('run: pnpm check:full', 'run: pnpm check:full || true'))
  const pinWithFailOpenCi = runPin()
  writeFileSync(workflowPath, originalWorkflow)

  assert.notEqual(
    pinWithFailOpenCi.status,
    0,
    'ci-fail-open-pin-gap: `.github/workflows/verify.yml` with `run: pnpm check:full || true` still satisfies the page-states wiring pin (substring match only); CI can be silently made non-failing',
  )

  console.log('ok: wiring pins catch probe removal and CI fail-open mutation')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
