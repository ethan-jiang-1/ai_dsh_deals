import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyAgentNotes } from '../../checks/rules/agent-notes.ts'

const NOTE = `# Agent Note: Fixture decision

Status: implemented

## Problem

fixture

## Decision

fixture

## Alternatives considered

fixture

## Consequences

fixture
`

function makeNotes(note = NOTE, { className = 'architecture', lifecycle = 'implemented', fileName = '2026-12-17-fixture.md' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'deals-notes-fixture-'))
  for (const name of ['proposed', 'implemented', 'rejected']) mkdirSync(join(root, 'notes', name), { recursive: true })
  const dir = join(root, 'notes', lifecycle, className)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, fileName), note)
  return root
}

function errors(root: any) {
  return verifyAgentNotes(root).errors
}

test('Agent Note fixture accepts a valid implemented note', () => {
  const root = makeNotes()
  try {
    assert.deepEqual(errors(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Agent Note gate rejects a missing Alternatives considered section', () => {
  const root = makeNotes(NOTE.replace('## Alternatives considered\n\nfixture\n\n', ''))
  try {
    assert.ok(errors(root).some((error) => error.includes('missing `## Alternatives considered`')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Agent Note gate rejects an implemented note with proposal-era headings', () => {
  const root = makeNotes(NOTE.replace('## Decision', '## Proposal'))
  try {
    assert.ok(errors(root).some((error) => error.includes('proposal-era heading')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Agent Note gate rejects an unknown class folder', () => {
  const root = makeNotes(NOTE, { className: 'unknown' })
  try {
    assert.ok(errors(root).some((error) => error.includes('unknown class folder')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-309: Agent Note gate does not treat single-line closed backticks as an open fence', () => {
  const note = [
    '# Agent Note: Inline backtick span check',
    '',
    'Status: implemented',
    '',
    '## Problem',
    '```inline```',
    '',
    'Status: proposed',
    '',
    '## Proposal',
    'Banned section after inline triple backticks.',
    '',
    '## Decision',
    'fixture',
    '',
    '## Alternatives considered',
    'fixture',
    '',
    '## Consequences',
    'fixture',
  ].join('\n')
  const root = makeNotes(note)
  try {
    const found = errors(root)
    assert.ok(found.some((error) => error.includes('proposal-era heading')), JSON.stringify(found))
    assert.ok(found.some((error) => error.includes('only Status line')), JSON.stringify(found))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Agent Note gate accepts a compact note without blank-line or fixed-line typography', () => {
  const compact = [
    '# Agent Note: Compact layout decision',
    'Status: implemented',
    '## Problem',
    'fixture',
    '## Decision',
    'fixture',
    '## Alternatives considered',
    'fixture',
    '## Consequences',
    'fixture',
    '',
  ].join('\n')
  const root = makeNotes(compact)
  try {
    assert.deepEqual(errors(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  const reordered = [
    'Status: implemented',
    '## Problem',
    'fixture',
    '## Decision',
    'fixture',
    '## Alternatives considered',
    'fixture',
    '## Consequences',
    'fixture',
    '# Agent Note: Title may live after the body',
    '',
  ].join('\n')
  const reorderedRoot = makeNotes(reordered)
  try {
    assert.deepEqual(errors(reorderedRoot), [])
  } finally {
    rmSync(reorderedRoot, { recursive: true, force: true })
  }
})
