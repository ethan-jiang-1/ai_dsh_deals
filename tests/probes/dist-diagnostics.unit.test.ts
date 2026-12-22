import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findInternalAgentDocs } from '../../probes/dist-diagnostics.ts'

test('installed package tree must contain no internal AGENTS documents', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-dist-agents-'))
  try {
    mkdirSync(join(root, 'presets'), { recursive: true })
    assert.deepEqual(findInternalAgentDocs(root), [])
    writeFileSync(join(root, 'presets', 'AGENTS.md'), 'internal\n')
    assert.deepEqual(findInternalAgentDocs(root), ['presets/AGENTS.md'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
