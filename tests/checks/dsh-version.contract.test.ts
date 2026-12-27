import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))

function json(path: any) {
  return JSON.parse(readFileSync(join(root, path), 'utf8'))
}

test('the current verified DSH version has one machine-readable source', () => {
  const current = json('docs/verification/current-dsh.json')
  assert.match(current.verified, /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/)
  assert.match(current.node, /^(?:\^|>=)\d+\.\d+\.\d+(?:\s*\|\|\s*(?:\^|>=)\d+\.\d+\.\d+)*$/)
  assert.equal(json('package.json').engines?.node, current.node)
  assert.equal(json('packages/dsh-deals-butler/package.json').engines.dsh, `^${current.verified}`)
  assert.equal(json('packages/dsh-deals-butler/package.json').engines.node, current.node)
  for (const path of [
    'probes/bundles/harness-preset-probe/package.json',
    'probes/bundles/schedule-probe/package.json',
    'probes/bundles/session-replay-probe/package.json',
  ]) {
    assert.equal(json(path).engines.dsh, `^${current.verified}`)
    assert.equal(json(path).engines.node, current.node)
  }
})

test('active handoff docs do not hand-copy the previous verified DSH version', () => {
  const files = [
    'README.md',
    'docs/operations/OPERATIONS.md',
    'docs/design/ARCHITECTURE.md',
    'docs/verification/VERIFICATION.md',
    'probes/README.md',
    'probes/bundles/harness-preset-probe/index.ts',
    '_backlog/triggers.md',
    'tools/build/dist-readme.template',
  ]
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8')
    assert.doesNotMatch(text, /0\.3\.0-rc\.[0-3]/, `${file} still states a previous verified DSH version`)
  }
})
