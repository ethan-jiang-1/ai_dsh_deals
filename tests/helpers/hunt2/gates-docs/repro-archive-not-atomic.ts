#!/usr/bin/env node
/**
 * repro-archive-not-atomic.ts — BUG candidate (gates-docs, round 2)
 *
 * Fact: `pnpm bug:archive` is advertised as an "原子归档" command (notes
 * 2026-12-22 / tools/README / usage), but it moves the card, appends the
 * archive index and rewrites the active index BEFORE running `backlog:verify`.
 * If the 已修 card is still missing any required section, archive throws
 * `归档后 backlog:verify 失败`, yet the card is already gone from
 * `_backlog/bugs/` and the active index. The repo is left red; a rerun says
 * "活跃区未找到".
 *
 * Reproduction: build an isolated copy of the backlog in /tmp, create a real
 * BUG card, set it to 已修 with everything except `## 根因`, then run
 * archiveBug(). The archive is expected to leave the active card in place if
 * it fails (atomic), but the observed post-failure state is "moved".
 *
 * Exit 1 while the bug exists (assertion fails); exit 0 after a fix.
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createBug, archiveBug } from '../../../../tools/governance/bugs.ts'
import { verifyBacklog } from '../../../../checks/rules/backlog.ts'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'hunt2-gates-docs-archive-'))

try {
  cpSync(join(ROOT, '_backlog'), join(temp, '_backlog'), { recursive: true })
  // Copy guard-target trees so symlink containment checks in backlog.ts see real paths inside temp.
  for (const name of ['tests', 'docs', 'probes', 'README.md']) {
    if (existsSync(join(ROOT, name))) cpSync(join(ROOT, name), join(temp, name), { recursive: true })
  }
  // Mirror the rest of the repo so relative links inside _backlog resolve.
  for (const name of readdirSync(ROOT)) {
    if (['_backlog', '.git', 'node_modules', 'runtime', '_dist', 'tests', 'docs', 'probes', 'README.md'].includes(name)) continue
    symlinkSync(join(ROOT, name), join(temp, name))
  }

  const baseline = verifyBacklog({ root: temp })
  if (baseline.problems.length > 0) {
    console.error('fixture baseline is not clean (cannot judge the archive result):')
    for (const p of baseline.problems.slice(0, 10)) console.error(` - ${p}`)
    process.exit(2)
  }

  const created = createBug({
    title: 'Hunt2 gates-docs archive atomicity fixture',
    severity: 'P2',
    source: 'toolchain',
    how: 'fixture',
    symptom: 'fixture symptom',
    slug: 'hunt2-archive-atomicity-fixture',
    opened: '2026-12-22',
  }, temp)
  const id = created.id

  // A 已修 card that satisfies archive's cheap pre-check (fix-evidence +
  // 审查) but is still missing a required section (`## 根因`). This is the
  // normal half-finished card state during the 修复落地 step.
  writeFileSync(created.file, [
    '---',
    'status: 已修',
    'severity: P2',
    'opened: 2026-12-22',
    'source: toolchain',
    '---',
    '',
    `# ${id}：Hunt2 gates-docs archive atomicity fixture`,
    '',
    '> 严重级别：P2｜发现：2026-12-22｜状态：已修',
    '',
    '授权：fixture',
    '',
    '审查：通过 — fixture',
    '',
    '去向：none',
    '',
    '## 复现',
    'x',
    '',
    '## 修法',
    'x',
    '',
    '## 牵出的失败类',
    'x',
    '',
    '## 修复判据',
    'x',
    '',
    '## 修复落地',
    'x',
    '',
    '```json fix-evidence',
    '{"changes":["x.ts"],"red":{"command":"cmd","exit":1},"green":{"command":"cmd","exit":0},"guard":{"path":"tests/helpers/xfail.ts"}}',
    '```',
    '',
  ].join('\n'))

  let failure = ''
  try {
    archiveBug({ id, to: 'fixed', date: '2026-12-22' }, temp)
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
  }
  assert.ok(failure !== '', 'fixture: the incomplete 已修 card should have been rejected by backlog:verify')
  assert.ok(failure.includes('归档后 backlog:verify 失败'), `unexpected failure: ${failure.slice(0, 200)}`)

  const archived = join(temp, '_backlog', '_archived', 'fixed_bugs', basename(created.file))
  const moved = !existsSync(created.file) && existsSync(archived)

  assert.equal(
    moved,
    false,
    `archive-not-atomic: archiveBug exited 1 (${failure.split('\n')[0]}) but had already moved ${id} to ${archived.split('/').slice(-1)[0]}; active copy gone=${!existsSync(created.file)}. A failed 原子归档 must leave the active card/index untouched (rollback).`,
  )
  console.log('ok: failed archive left the active card in place')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
