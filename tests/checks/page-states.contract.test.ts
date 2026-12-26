import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('check:runtime wires the non-demo page-state gate; missing-table text oracles live in the fast snapshot test', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.ok(pkg.scripts['check:runtime'].includes('probe:page:states'), 'check:runtime must include probe:page:states')
  assert.ok(pkg.scripts['probe:page:states'].includes('probes/browser/page-states.ts'), 'probe:page:states must run probes/browser/page-states.ts')
  const segments = String(pkg.scripts['check:runtime']).split('&&').map((part) => part.trim())
  for (const required of ['probe:dsh-contract', 'probe:harness', 'probe:page', 'probe:page:states', 'probe:v2', 'probe:overlay', 'probe:schedule', 'probe:ledger-refresh']) {
    assert.ok(segments.includes(`pnpm ${required}`), `check:runtime must run ${required}`)
  }
  const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'verify.yml'), 'utf8')
  assert.match(
    workflow,
    /^\s*-\s+run:\s*pnpm check:full\s*$/m,
    'CI must run pnpm check:full as a standalone step (no fail-open suffix)',
  )

  const probe = readFileSync(join(ROOT, 'probes', 'browser', 'page-states.ts'), 'utf8')
  assert.match(probe, /'empty-dir'/)
  assert.match(probe, /'imperfect-reality'/)
  assert.match(probe, /还没有读到生意数据/)
  const fastOracle = readFileSync(join(ROOT, 'tests', 'engine', 'page-state-data-oracle.contract.test.ts'), 'utf8')
  assert.match(fastOracle, /未读到商机表，无法判断哪单要出事。/)
  assert.ok(fastOracle.includes('未读到 报价\\/报价单'), 'fast oracle must assert the missing-quote snapshot headline')
})

test('BUG-237 & BUG-238: page-inspect --help lists imperfect-reality and rejects conflicting --fixture with --data-dir', async () => {
  const { spawnSync } = await import('node:child_process')
  const help = spawnSync(process.execPath, ['probes/browser/page-inspect.ts', '--help'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(help.status, 0)
  assert.match(help.stdout, /imperfect-reality/)
  const conflict = spawnSync(process.execPath, ['probes/browser/page-inspect.ts', '--fixture', 'empty-dir', '--data-dir', join(ROOT, 'deals-workspace/生意管家')], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(conflict.status, 2)
  assert.match(conflict.stderr, /--fixture.*--data-dir/)
})
