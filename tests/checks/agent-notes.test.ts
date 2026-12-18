import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyAgentNotes } from '../../checks/agent-notes.ts'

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
