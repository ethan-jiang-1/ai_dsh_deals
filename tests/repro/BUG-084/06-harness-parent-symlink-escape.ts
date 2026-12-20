#!/usr/bin/env node
/**
 * 06 — default harness setup escapes the repository through a symlinked
 * ANCESTOR of the default home when the leaf `runtime/harness-home` does not
 * exist yet.
 *
 * BUG-024 added a guard that lstat()s the default home path itself and
 * realpath()s existing profiles. With `runtime` (a tracked directory) replaced
 * by a symlink to an external directory and no `harness-home` leaf, lstat of
 * the leaf throws ENOENT → `defaultHomeUsesSymlink` is false; the first
 * `pnpm harness setup` then mkdirs the home OUTSIDE the repository and runs
 * `dsh --profile business-butler --from-default-profile web …` and
 * `plugin add` with DSH_HOME on the external path. The fake dsh here proves
 * the exact commands; a real dsh would create the profile externally.
 *
 * exit 1 = bug reproduced.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, runNode, WORK_ROOT } from './repro-common.ts'

const root = makeFixture('06-harness-parent-symlink')
const runtime = join(root, 'runtime')
renameSync(runtime, join(root, 'runtime-real'))
const external = join(WORK_ROOT, '06-external-home')
rmSync(external, { recursive: true, force: true })
mkdirSync(external, { recursive: true })
// Deliberately no harness-home leaf yet: lstat(defaultHome) throws ENOENT.
symlinkSync(external, runtime, 'dir')

const bin = join(WORK_ROOT, '06-fakebin')
rmSync(bin, { recursive: true, force: true })
mkdirSync(bin, { recursive: true })
const log = join(WORK_ROOT, '06-dsh-calls.txt')
rmSync(log, { force: true })
const fakeDsh = join(bin, 'dsh')
writeFileSync(fakeDsh, `#!/bin/sh\nprintf '%s\\n' "$*" >> "$FAKE_DSH_LOG"\nexit 0\n`)
chmodSync(fakeDsh, 0o755)

const env = { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, FAKE_DSH_LOG: log }
const result = runNode(root, ['tools/harness.ts', 'setup'], env)
const out = `${result.stdout}\n${result.stderr}`
console.log(`setup exit: ${result.status}`)
console.log(out.split('\n').filter((l) => /isolated|Refusing|Creating dedicated|Harness home/.test(l)).join('\n'))
const calls = existsSync(log) ? readFileSync(log, 'utf8').trim() : ''
console.log('fake dsh calls:\n' + calls.split('\n').map((l) => '  ' + l).join('\n'))
const escapedHome = join(external, 'harness-home')
const created = existsSync(escapedHome)
console.log(`created external home ${escapedHome}: ${created}`)
console.log('outside repository dirs:', created ? readdirSync(escapedHome).join(', ') : '(none)')

if (result.status === 0 && created && calls.includes('plugin --profile business-butler add') && calls.includes('--from-default-profile web')) {
  console.error('REPRO 06: default setup escapes the repo via a symlinked runtime/ ancestor and creates a DSH profile outside the repository')
  console.error('REPRO RESULT: exit 1 — bug reproduced (harness home ancestor-symlink escape)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
