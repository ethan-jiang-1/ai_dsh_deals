#!/usr/bin/env node
/**
 * repro-knownbug-scan-gap.ts — BUG candidate (gates-docs, round 2)
 *
 * checks/test-architecture.ts claims every `knownBug(...)` call must bind an
 * active bug card, but KNOWN_BUG_CALL_RE only matches a call that begins a line
 * with an optional `await` and a literal quoted id:
 *
 *   /^\s*(?:await\s+)?knownBug\s*\(\s*['"](BUG-\d{3,5})['"]/gm
 *
 * So the same live binding written as an expression (`const x = knownBug(...)`),
 * or with the id held in a constant (`knownBug(BUG_ID, ...)`), or any wrapper
 * helper, is invisible: verifyTestArchitecture reports xfail 0 and no stale
 * problem even though `_backlog/bugs/` has no such card. tools/bugs.ts archive
 * uses the same scanner, so it also fails to block archiving while such a
 * knownBug remains.
 *
 * Exit 1 while the scanner misses these calls; exit 0 after a fix.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyTestArchitecture } from '../../../../checks/rules/test-architecture.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-gates-docs-knownbug-'))
try {
  for (const dir of ['_backlog/bugs', '_backlog/_archived/fixed_bugs', 'tests/engine', 'tests/helpers', 'probes']) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  writeFileSync(join(root, 'tests/engine/sample.contract.test.ts'), [
    "import { knownBug } from '../helpers/xfail.ts'",
    "const BUG_ID = 'BUG-999'",
    "const escaped = knownBug('BUG-999', () => { throw new Error('boom') })",
    "knownBug(BUG_ID, () => { throw new Error('boom') })",
    '',
  ].join('\n'))

  const result = verifyTestArchitecture(root)
  const bound = [...result.xfailBugIds].includes('BUG-999')
  assert.equal(
    bound,
    true,
    `knownbug-scan-gap: two knownBug('BUG-999') bindings (expression form, and a const id) with no active card were NOT seen (xfailCount=${result.xfailCount}, problems=${result.problems.length}) — gate only accepts a line-leading literal call`,
  )
  console.log('ok: non-line-leading / const-id knownBug calls are detected')
} finally {
  rmSync(root, { recursive: true, force: true })
}
