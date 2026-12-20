/**
 * GCB-04: the BUG-024 symlink defence checks the default harness home and the
 * profile directory itself, but not the intervening `profiles/` directory.
 * When <default-home>/profiles is a symlink to an external directory and the
 * target profile does not exist yet, setup still treats the home as isolated
 * and lets the initialized profile be created outside the repository.
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-04-harness-profiles-symlink-escape.ts
 * Exit 1 = default setup proceeds through the profiles symlink and writes a profile outside the home.
 */
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const root = mkdtempSync(join(tmpdir(), 'deals-gcb04-'))
const home = join(root, 'runtime', 'harness-home')
const externalProfiles = join(root, 'external-profiles')
const bin = join(root, 'bin')
const log = join(root, 'calls.txt')
try {
  mkdirSync(join(root, 'tools'), { recursive: true })
  mkdirSync(join(root, 'packages', 'dsh-deals-butler'), { recursive: true })
  copyFileSync(join(repoRoot, 'tools', 'harness.ts'), join(root, 'tools', 'harness.ts'))
  copyFileSync(join(repoRoot, 'packages', 'dsh-deals-butler', 'package.json'), join(root, 'packages', 'dsh-deals-butler', 'package.json'))
  mkdirSync(home, { recursive: true })
  mkdirSync(externalProfiles, { recursive: true })
  mkdirSync(bin, { recursive: true })
  symlinkSync(externalProfiles, join(home, 'profiles'), 'dir')

  const fakeDsh = join(bin, 'dsh')
  writeFileSync(fakeDsh, [
    '#!/bin/sh',
    'printf "%s\\n" "$*" >> "$FAKE_DSH_LOG"',
    'printf "%s\\n" "$DSH_HOME" >> "$FAKE_DSH_LOG"',
    'if [ "$1" = "--profile" ]; then',
    '  mkdir -p "$DSH_HOME/profiles/$2"',
    '  printf \'{"name":"fake-profile"}\\n\' > "$DSH_HOME/profiles/$2/package.json"',
    '  printf "WROTE_OUTSIDE\\n" > "$DSH_HOME/profiles/$2/external-marker.txt"',
    'fi',
    'exit 0',
    '',
  ].join('\n'), 'utf8')
  chmodSync(fakeDsh, 0o755)

  const env = { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, FAKE_DSH_LOG: log }
  const result = spawnSync(process.execPath, [join(root, 'tools', 'harness.ts'), 'setup'], {
    cwd: root, env, encoding: 'utf8',
  })
  console.log('setup exit:', result.status)
  console.log('stdout:', result.stdout.trim().split('\n').slice(0, 6).join(' | '))
  console.log('stderr:', result.stderr.trim().slice(0, 400))
  console.log('calls:\n' + (existsSync(log) ? readFileSync(log, 'utf8') : '(none)'))
  console.log('home/profiles is symlink:', (() => { try { return realpathSync(join(home, 'profiles')) === realpathSync(externalProfiles) } catch { return false } })())
  const escapedProfile = join(externalProfiles, 'business-butler', 'external-marker.txt')
  console.log('profile was written outside isolated home:', existsSync(escapedProfile), escapedProfile)

  if (result.status === 0 && existsSync(escapedProfile)) {
    console.error('REPRO GCB-04: default setup treats the home as isolated and writes a profile through <home>/profiles symlink to an external directory')
    process.exitCode = 1
  } else {
    console.log('NOT REPRODUCED under this environment')
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}
