import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot, findEvidenceById } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function collectEvidence(value: any, found: any[] = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidence(item, found)
    return found
  }
  if (value === null || typeof value !== 'object') return found
  if (typeof value.kind === 'string' && typeof value.file === 'string'
    && typeof value.excerpt === 'string' && typeof value.verified === 'boolean') {
    found.push((value as any))
  }
  for (const child of Object.values(value)) collectEvidence(child, found)
  return found
}

test('home snapshot carries the host-provided demo fact and no unsupported most-likely wording', async () => {
  const plain = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  assert.equal(plain.demo, false, 'demo must not be guessed from the data path')
  assert.doesNotMatch(plain.overview.headline, /最可能/)

  const shown = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17', demo: true })
  assert.equal(shown.demo, true)
})

test('home snapshot evidence carries stable opaque ids used by the evidence reader', async () => {
  const first = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  const evidence = collectEvidence(first)
  assert.ok(evidence.length > 0)
  assert.ok(evidence.every((item) => /^ev_[0-9a-f]{20}$/.test((item as any).evidenceId)))
  assert.equal(findEvidenceById(first, (evidence[0] as any).evidenceId), evidence[0])
  assert.equal(findEvidenceById(first, 'ev_00000000000000000000'), null)

  const second = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  assert.deepEqual(collectEvidence(second).map((item) => (item as any).evidenceId), evidence.map((item) => (item as any).evidenceId))
})
