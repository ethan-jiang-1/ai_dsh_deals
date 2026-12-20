#!/usr/bin/env node
/**
 * 01 — concurrent `bug:new` allocates the same BUG id twice.
 *
 * 20 workers load tools/bugs.ts, wait on a shared "go" file, then call
 * createBug() at the same moment (different titles/slugs, as the CLI would).
 * nextBugId() is a scan-then-write with no atomic reservation, so two cards
 * can both claim the same number; `backlog:verify` then goes red for the
 * whole repo.
 *
 * exit 1 = bug reproduced.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { WORK_ROOT, makeFixture, verify, backlogVerify } from './repro-common.ts'

const WORKERS = 20

function workerSource(index: number, go: string) {
  return [
    `import { existsSync } from 'node:fs'`,
    `import { createBug } from './tools/bugs.ts'`,
    `while (!existsSync(${JSON.stringify(go)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2)`,
    `try {`,
    `  createBug({ title: 'race test ${index}', severity: 'P2', source: 'toolchain', how: 'race', symptom: 's', slug: 'race-${index}' }, process.cwd())`,
    `  console.log('created ${index}')`,
    `} catch (error) {`,
    `  console.error('worker ${index} failed:', error instanceof Error ? error.message : String(error))`,
    `  process.exit(2)`,
    `}`,
  ].join('\n')
}

function runWorker(cwd: string, index: number, go: string): Promise<{ index: number; code: number | null; stderr: string }> {
  return new Promise((resolve) => {
    writeFileSync(join(cwd, `race-worker-${index}.ts`), workerSource(index, go))
    const child = spawn(process.execPath, [`race-worker-${index}.ts`], { cwd, env: { ...process.env, RACE_GO: go } })
    let stderr = ''
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.stdout.on('data', () => {})
    child.on('close', (code) => resolve({ index, code, stderr }))
  })
}

async function attempt(round: number): Promise<{ duplicate: string | null; created: number }> {
  const root = makeFixture(`01-concurrency-${round}`)
  const before = new Set(readdirSync(join(root, '_backlog', 'bugs')))
  const go = join(WORK_ROOT, `01-go-${round}`)
  rmSync(go, { force: true })
  const children = Array.from({ length: WORKERS }, (_, i) => runWorker(root, i + 1, go))
  // Give every worker time to import + reach the barrier, then release them together.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  writeFileSync(go, 'go\n')
  const results = await Promise.all(children)
  const failed = results.filter((r) => r.code !== 0)
  const files = readdirSync(join(root, '_backlog', 'bugs')).filter((name) => name.endsWith('.md') && !before.has(name))
  const byId = new Map<string, string[]>()
  for (const name of files) {
    const id = /^(BUG-\d+)-/.exec(name)?.[1] ?? name
    const list = byId.get(id) ?? []
    list.push(name)
    byId.set(id, list)
  }
  const dupes = [...byId.entries()].filter(([, list]) => list.length > 1)
  const backlog = backlogVerify(root).stdout + backlogVerify(root).stderr
  if (dupes.length > 0) {
    const first = dupes[0]
    console.log(`round ${round}: ${files.length} cards created by ${WORKERS} simultaneous bug:new, ${dupes.length} duplicated id(s)`)
    for (const [id, list] of dupes) console.log(`  ${id}: ${list.join(' , ')}`)
    console.log('  backlog:verify ->', (backlogVerify(root).stdout + backlogVerify(root).stderr).trim().split('\n').slice(-2).join(' | '))
    console.log(`  worker failures: ${failed.map((f) => f.index).join(',') || '(none)'}`)
    return { duplicate: first[0], created: files.length }
  }
  console.log(`round ${round}: no duplicate (${files.length} cards created, failures ${failed.length})`)
  return { duplicate: null, created: files.length }
}

let found: { duplicate: string | null; created: number } | null = null
for (let round = 1; round <= 3 && found === null; round += 1) {
  const result = await attempt(round)
  if (result.duplicate !== null) found = result
  else if (round === 3) found = result
}

if (found !== null && found.duplicate !== null) {
  console.error(`REPRO 01: duplicate BUG id ${found.duplicate} allocated concurrently (${found.created} cards created)`)
  console.error('REPRO RESULT: exit 1 — bug reproduced (concurrent bug:new id collision)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — no duplicate id observed in 3 rounds')
process.exit(0)
