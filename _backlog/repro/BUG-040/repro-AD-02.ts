/** Per-card repro wrapper for AD-02 (reads the shared drift probe emitted next to this file). */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
let root = here
for (let i = 0; i < 12 && !existsSync(join(root, 'tools', 'harness.ts')); i += 1) root = dirname(root)
const probe = join(here, 'audit-repro-doc-drift.ts')
if (!existsSync(probe)) { console.error('missing sibling audit-repro-doc-drift.ts'); process.exit(2) }
const run = spawnSync(process.execPath, [probe], { cwd: root, encoding: 'utf8' })
const output = String(run.stdout ?? '') + String(run.stderr ?? '')
const lines = output.split('\n').filter((line) => line.includes('AD-02'))
const drift = lines.some((line) => line.startsWith('DRIFT'))
for (const line of lines) console.log(line)
console.log(drift ? 'FAIL: AD-02 reproduced' : 'PASS: AD-02 not reproduced')
process.exit(drift ? 1 : 0)
