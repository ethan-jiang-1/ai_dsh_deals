#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { linesOutsideFences } from '../lib/shared-markdown.ts'

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
const NOTES_DIR = 'notes'
type NoteLifecycle = 'proposed' | 'implemented' | 'rejected'
interface AgentNoteEntry {
  readonly lifecycle: NoteLifecycle
  readonly className: string
  readonly rel: string
}
const LIFECYCLES: readonly NoteLifecycle[] = ['proposed', 'implemented', 'rejected']
const CLASSES = ['feature', 'bug-fix', 'simplification', 'architecture', 'process', 'testing']
const REQUIRED_SECTIONS: Record<NoteLifecycle, readonly string[]> = {
  proposed: ['## Proposal', '## Acceptance criteria', '## Risks'],
  implemented: ['## Decision', '## Consequences'],
  rejected: ['## Proposal', '## 重启条件'],
}
const STATUS_GRAMMAR: Record<NoteLifecycle, RegExp> = {
  proposed: /^Status: proposed$/,
  implemented: /^Status: implemented$/,
  rejected: /^Status: rejected — .+$/,
}
const BANNED_IMPLEMENTED = /^## (?:Proposal\b|Plan\b|Migration plan\b|Acceptance criteria\b)/i
const NOTE_FILE = /^\d{4}-\d{2}-\d{2}-.+\.md$/

function checkLifecycleDirectory(notesRoot: string, lifecycle: NoteLifecycle, errors: string[]): AgentNoteEntry[] {
  const lifecycleDir = join(notesRoot, lifecycle)
  if (!existsSync(lifecycleDir) || !statSync(lifecycleDir).isDirectory()) {
    errors.push(`notes: missing lifecycle directory ${lifecycle}/`)
    return []
  }
  const notes: AgentNoteEntry[] = []
  for (const entry of readdirSync(lifecycleDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'AGENTS.md' && entry.isFile()) continue
    if (!entry.isDirectory()) {
      errors.push(`notes: unexpected file ${lifecycle}/${entry.name}`)
      continue
    }
    if (!CLASSES.includes(entry.name)) {
      errors.push(`notes: unknown class folder ${lifecycle}/${entry.name} (allowed: ${CLASSES.join(', ')})`)
      continue
    }
    const classDir = join(lifecycleDir, entry.name)
    for (const child of readdirSync(classDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = `${lifecycle}/${entry.name}/${child.name}`
      if (!child.isFile()) {
        errors.push(`notes: directories are not allowed inside a class folder (${rel})`)
        continue
      }
      if (!NOTE_FILE.test(child.name)) {
        errors.push(`notes: note filename must be yyyy-mm-dd-topic.md (${rel})`)
        continue
      }
      notes.push({ lifecycle, className: entry.name, rel })
    }
  }
  return notes
}

export function verifyAgentNotes(root = repoRoot) {
  const errors: string[] = []
  const notesRoot = join(root, NOTES_DIR)
  const notes: AgentNoteEntry[] = []
  if (!existsSync(notesRoot) || !statSync(notesRoot).isDirectory()) {
    return { errors: [`notes: missing ${NOTES_DIR}/`], notes }
  }
  for (const entry of readdirSync(notesRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if ((entry.name === 'README.md' || entry.name === 'AGENTS.md') && entry.isFile()) continue
    if (entry.isDirectory() && LIFECYCLES.includes(entry.name as NoteLifecycle)) continue
    errors.push(`notes: unexpected root entry ${NOTES_DIR}/${entry.name}`)
  }
  for (const lifecycle of LIFECYCLES) {
    notes.push(...checkLifecycleDirectory(notesRoot, lifecycle, errors))
  }
  for (const note of notes) {
    const file = join(notesRoot, note.rel)
    const text = readFileSync(file, 'utf8')
    const lines = text.split('\n')
    const prose = linesOutsideFences(text)
    const fail = (message: string) => errors.push(`notes: ${NOTES_DIR}/${note.rel} — ${message}`)
    if (!/^# Agent Note: \S/.test(lines[0] ?? '')) fail('line 1 must be `# Agent Note: <title>`')
    if (lines[1] !== '') fail('line 2 must be blank')
    const status = STATUS_GRAMMAR[note.lifecycle]
    if (!status.test(lines[2] ?? '')) fail(`line 3 must match the ${note.lifecycle} status grammar`)
    if (lines[3] !== '') fail('line 4 must be blank')
    const statusLines = prose.filter((line) => line.startsWith('Status:'))
    if (statusLines.length !== 1 || statusLines[0] !== lines[2]) fail('the line-3 Status line must be the only Status line in the note')
    const headings = prose.filter((line) => line.startsWith('## ')).map((line) => line.trimEnd())
    if (headings[0] !== '## Problem') fail('the first section must be `## Problem`')
    for (const required of REQUIRED_SECTIONS[note.lifecycle]) {
      if (!headings.includes(required)) fail(`missing required section \`${required}\``)
    }
    if (note.lifecycle === 'implemented') {
      for (const heading of headings.filter((item) => BANNED_IMPLEMENTED.test(item))) {
        fail(`\`${heading}\` is a proposal-era heading in an implemented note`)
      }
    }
    if (!headings.includes('## Alternatives considered')) fail('missing `## Alternatives considered`')
  }
  return { errors, notes, root: notesRoot }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = verifyAgentNotes()
  if (result.errors.length > 0) {
    console.error('notes: violations found:')
    for (const error of result.errors) console.error(`- ${error}`)
    process.exit(1)
  }
  const counts = LIFECYCLES.map((lifecycle) => `${lifecycle} ${result.notes.filter((note) => note.lifecycle === lifecycle).length}`).join(', ')
  console.log(`notes: ok — ${result.notes.length} Agent Note(s) checked (${counts})`)
}
