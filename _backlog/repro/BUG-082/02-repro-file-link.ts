#!/usr/bin/env node
/**
 * 02 — `bug:new --repro-file` writes an unescaped Markdown link for a file
 * name containing a space (and, with '#', makes `pnpm verify` red while
 * bug:new itself already exited 0).
 *
 * Space: card line is `- [repro with space.ts](repro/BUG-0NN/repro with space.ts)`;
 * the repo's own Markdown-link scanners stop at the whitespace, so the broken
 * link is silently never validated and `checks/verify.ts` stays green.
 * Hash: the link destination is split on '#' by the same scanner, so verify
 * immediately fails on the freshly created card (`bug:new` returned 0 first).
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { backlogVerify, makeFixture, verify } from './repro-common.ts'

async function importCreateBug(root: string) {
  const mod = await import(pathToFileURL(join(root, 'tools', 'bugs.ts')).href)
  return mod.createBug as (options: Record<string, unknown>, root?: string) => { id: string; file: string }
}

let reproduced = false
let detail = ''

// --- space ---------------------------------------------------------------
{
  const root = makeFixture('02-repro-space')
  const createBug = await importCreateBug(root)
  const source = join(root, 'repro with space.ts')
  writeFileSync(source, 'console.log("repro")\n')
  const result = createBug({
    title: 'repro file with space',
    severity: 'P2',
    source: 'toolchain',
    how: 'h',
    symptom: 's',
    slug: 'repro-space',
    'repro-file': source,
  }, root)
  const card = readFileSync(result.file, 'utf8')
  const link = /- \[repro with space\.ts\]\(([^)]*)\)/.exec(card)?.[1] ?? '(no link)'
  const v = verify(root)
  console.log(`[space] card link destination: ${link}`)
  console.log(`[space] verify exit: ${v.status} (${(v.stdout + v.stderr).trim().split('\n').slice(-1)[0]})`)
  if (v.status === 0 && link.includes(' ')) {
    reproduced = true
    detail += `space: bug:new succeeded, wrote raw-space link "${link}", verify exit 0 (link never checked).\n`
  }
}

// --- hash ----------------------------------------------------------------
{
  const root = makeFixture('02-repro-hash')
  const createBug = await importCreateBug(root)
  const source = join(root, 'repro#hash.ts')
  writeFileSync(source, 'console.log("repro")\n')
  let createExit = 0
  try {
    createBug({
      title: 'repro file with hash',
      severity: 'P2',
      source: 'toolchain',
      how: 'h',
      symptom: 's',
      slug: 'repro-hash',
      'repro-file': source,
    }, root)
  } catch (error) {
    createExit = 1
    console.log('[hash] createBug threw:', error instanceof Error ? error.message : String(error))
  }
  const v = verify(root)
  const out = `${v.stdout}\n${v.stderr}`.trim().split('\n').slice(-3).join('\n')
  console.log(`[hash] bug:new create exit: ${createExit}; verify exit: ${v.status}`)
  console.log(out)
  if (createExit === 0 && v.status !== 0) {
    reproduced = true
    detail += `hash: bug:new succeeded, then verify exit ${v.status} on its own new card (link split at '#').\n`
  }
  console.log(`[hash] backlog:verify exit: ${backlogVerify(root).status}`)
}

if (reproduced) {
  console.error('REPRO 02: --repro-file filename is interpolated into Markdown without escaping; spaces are silently unchecked and # breaks verify')
  console.error(detail)
  console.error('REPRO RESULT: exit 1 — bug reproduced (repro link escaping)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
