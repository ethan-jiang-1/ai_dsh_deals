import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

test('check:runtime consumes the BUG-132 ledger quick-refresh page guard', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const segments = String(pkg.scripts['check:runtime']).split('&&').map((part: string) => part.trim())
  assert.ok(
    segments.includes('pnpm probe:ledger-refresh') || segments.includes('node probes/browser/ledger-quick-refresh.ts'),
    'check:runtime must run probe:ledger-refresh or node probes/browser/ledger-quick-refresh.ts',
  )
  assert.match(String(pkg.scripts['probe:ledger-refresh']), /probes\/browser\/ledger-quick-refresh\.ts/)
})

test('the ledger quick-refresh probe is documented as a live gate', () => {
  const readme = readFileSync(new URL('../../probes/README.md', import.meta.url), 'utf8')
  assert.match(readme, /ledger-quick-refresh\.ts/)
  assert.match(readme, /probe:ledger-refresh/)
})
