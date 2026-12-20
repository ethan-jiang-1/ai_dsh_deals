#!/usr/bin/env node
/**
 * 03 — a BUG title containing the generated-index HTML marker
 * `<!-- bug-index:end -->` corrupts `_backlog/bugs/README.md` on the next
 * refresh, and `backlog:verify` stays green.
 *
 * refreshBugIndex() finds the end marker with text.indexOf() — the first
 * occurrence. After the first creation the title itself carries the marker,
 * so the second refresh slices the README from inside that title row and
 * leaves a duplicated `--> injected | 排查中 |` row tail plus a second end
 * marker. The paths are allowed by bug:new's title validation (single line,
 * non-empty) and are not escaped.
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { backlogVerify, makeFixture, runNode, verify } from './repro-common.ts'

const root = makeFixture('03-index-marker-title')
const bugs = await import(pathToFileURL(join(root, 'tools', 'bugs.ts')).href)
bugs.createBug({
  title: 'alpha <!-- bug-index:end --> injected',
  severity: 'P2',
  source: 'toolchain',
  how: 'h',
  symptom: 's',
  slug: 'alpha',
}, root)

const second = runNode(root, ['tools/bugs.ts', 'new', '--title', 'second card', '--severity', 'P2', '--source', 'toolchain', '--how', 'h', '--symptom', 's', '--slug', 'second'])
console.log(`second bug:new exit: ${second.status}`)
const readme = readFileSync(join(root, '_backlog', 'bugs', 'README.md'), 'utf8')
const endMarkers = readme.split('<!-- bug-index:end -->').length - 1
const garbage = /<!-- bug-index:end --> injected \| 排查中 \|/.test(readme)
const v = backlogVerify(root)
console.log(`bug-index:end occurrences after second refresh: ${endMarkers}`)
console.log(`stale injected row residue present: ${garbage}`)
console.log(`backlog:verify exit: ${v.status}`)
const full = verify(root)
console.log(`verify exit: ${full.status}`)

if (second.status === 0 && endMarkers >= 2 && garbage && v.status === 0 && full.status === 0) {
  console.error('REPRO 03: title marker injection corrupts the generated bug index while both gates stay green')
  console.error('REPRO RESULT: exit 1 — bug reproduced (bug index end-marker injection)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
