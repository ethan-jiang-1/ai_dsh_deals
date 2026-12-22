import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('check:runtime wires the non-demo page-state gate and it covers two fixtures', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.ok(pkg.scripts['check:runtime'].includes('probe:page:states'), 'check:runtime must include probe:page:states')
  assert.ok(pkg.scripts['probe:page:states'].includes('probes/page-states.ts'), 'probe:page:states must run probes/page-states.ts')
  const segments = String(pkg.scripts['check:runtime']).split('&&').map((part) => part.trim())
  for (const required of ['probe:dsh-contract', 'probe:harness', 'probe:page', 'probe:page:states', 'probe:v2', 'probe:overlay', 'probe:schedule']) {
    assert.ok(segments.includes(`pnpm ${required}`), `check:runtime must run ${required}`)
  }
  const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'verify.yml'), 'utf8')
  assert.match(
    workflow,
    /^\s*-\s+run:\s*pnpm check:full\s*$/m,
    'CI must run pnpm check:full as a standalone step (no fail-open suffix)',
  )

  const probe = readFileSync(join(ROOT, 'probes', 'page-states.ts'), 'utf8')
  assert.match(probe, /'missing-opportunities'/)
  assert.match(probe, /'empty-dir'/)
  assert.match(probe, /未读到商机表/)
  assert.match(probe, /还没有读到生意数据/)
})
