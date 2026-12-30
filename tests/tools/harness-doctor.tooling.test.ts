import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runHarnessDoctor, satisfiesNodeEngine } from '../../tools/harness/doctor.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const HARNESS_CLI = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')

test('satisfiesNodeEngine matches caret, >=, and || branches and rejects non-LTS Node 25.x', () => {
  const engine = '^24.22.3 || >=26.13.1'
  for (const ok of ['24.22.3', '24.23.0', 'v24.99.0', '26.13.1', '27.0.0']) {
    assert.equal(satisfiesNodeEngine(ok, engine), true, `expected ${ok} to satisfy ${engine}`)
  }
  for (const bad of ['24.22.2', '22.15.0', '25.0.0', '25.9.9', '26.13.0', '', 'bogus']) {
    assert.equal(satisfiesNodeEngine(bad, engine), false, `expected ${bad} to be rejected by ${engine}`)
  }
  assert.equal(satisfiesNodeEngine('24.22.3', '>=24.22.3'), true)
  assert.equal(satisfiesNodeEngine('25.0.0', '>=24.22.3'), true)
  assert.equal(satisfiesNodeEngine('24.22.2', '>=24.22.3'), false)
  for (const malformed of ['', '^24.22.3 || ', '~24.22.3', '>=abc']) {
    assert.equal(satisfiesNodeEngine('24.23.0', malformed), false, `expected malformed spec ${JSON.stringify(malformed)} to fail closed`)
  }
})

test('harness doctor CLI is read-only and emits structured checks for clean repo', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-doctor-clean-'))
  try {
    const freshHome = join(scratch, 'does-not-exist-home')
    const res = spawnSync(
      process.execPath,
      [HARNESS_CLI, 'doctor', '--home', freshHome, '--json'],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    )
    assert.equal(res.status, 0, `doctor failed:\n${res.stdout}\n${res.stderr}`)
    assert.equal(existsSync(freshHome), false, 'doctor must never create --home directory')
    const report = JSON.parse(res.stdout) as { ok: boolean; checks: Array<{ name: string; status: string }> }
    assert.equal(report.ok, true)
    const names = report.checks.map((c) => c.name)
    for (const required of ['node', 'dsh', 'bundle', 'harnessHome', 'demoData', 'chrome']) {
      assert.ok(names.includes(required), `missing doctor check: ${required}`)
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('harness doctor fails loud on partial profile, symlinked home/profiles, and missing bundle artifacts', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-doctor-bad-'))
  try {
    // 1. Partial/corrupted profile dir (missing package.json)
    const partialHome = join(scratch, 'partial-home')
    mkdirSync(join(partialHome, 'profiles', 'business-butler'), { recursive: true })
    const partialRes = spawnSync(
      process.execPath,
      [HARNESS_CLI, 'doctor', '--home', partialHome, '--json'],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    )
    assert.notEqual(partialRes.status, 0, 'partial profile must fail doctor')
    const partialReport = JSON.parse(partialRes.stdout) as { ok: boolean; checks: Array<{ name: string; status: string; detail: string }> }
    assert.equal(partialReport.ok, false)
    assert.equal(partialReport.checks.find((c) => c.name === 'harnessHome')?.status, 'fail')

    // 2. Symlinked profiles/ directory inside home
    const realTarget = join(scratch, 'real-profiles')
    const symHome = join(scratch, 'sym-home')
    mkdirSync(realTarget, { recursive: true })
    mkdirSync(symHome, { recursive: true })
    symlinkSync(realTarget, join(symHome, 'profiles'))
    const symRes = spawnSync(
      process.execPath,
      [HARNESS_CLI, 'doctor', '--home', symHome, '--json'],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    )
    assert.notEqual(symRes.status, 0, 'symlinked profiles/ must fail doctor')
    const symReport = JSON.parse(symRes.stdout) as { checks: Array<{ name: string; status: string; detail: string }> }
    assert.equal(symReport.checks.find((c) => c.name === 'harnessHome')?.status, 'fail')

    // 3. Missing bundle outputs in synthetic repoRoot
    const fakeRepo = join(scratch, 'fake-repo')
    mkdirSync(join(fakeRepo, 'docs', 'verification'), { recursive: true })
    writeFileSync(join(fakeRepo, 'docs', 'verification', 'current-dsh.json'), JSON.stringify({ verified: '0.3.0-rc.4', node: '>=24.22.3' }))
    const bundleReport = runHarnessDoctor({ repoRoot: fakeRepo, home: join(scratch, 'empty-home') })
    assert.equal(bundleReport.ok, false)
    assert.equal(bundleReport.checks.find((c) => c.name === 'bundle')?.status, 'fail')
    assert.equal(bundleReport.checks.find((c) => c.name === 'demoData')?.status, 'fail')

    // 4. Wave 3 interrogate regressions: dangling symlinks, file profiles/, malformed/missing-dep/symlinked profile package.json, corrupt JS bundle, symlinked lib/host, non-default in-repo symlinked parent, symlinked repoRoot.
    const danglingHome = join(scratch, 'dangling-home')
    symlinkSync(join(scratch, 'does-not-exist-target'), danglingHome)
    assert.equal(runHarnessDoctor({ repoRoot: REPO_ROOT, home: danglingHome }).ok, false, 'dangling symlink home must fail')

    const fileProfilesHome = join(scratch, 'file-profiles-home')
    mkdirSync(fileProfilesHome, { recursive: true })
    writeFileSync(join(fileProfilesHome, 'profiles'), 'not a dir')
    assert.equal(runHarnessDoctor({ repoRoot: REPO_ROOT, home: fileProfilesHome }).ok, false, 'regular file profiles/ must fail')

    for (const badPkg of ['[]', 'null', '{}', '{"dependencies":{"other":"1.0.0"}}']) {
      const badPkgHome = join(scratch, `bad-pkg-${badPkg.length}`)
      const profDir = join(badPkgHome, 'profiles', 'business-butler')
      mkdirSync(profDir, { recursive: true })
      writeFileSync(join(profDir, 'package.json'), badPkg)
      assert.equal(runHarnessDoctor({ repoRoot: REPO_ROOT, home: badPkgHome, requireProfile: true }).ok, false, `bad profile package.json ${badPkg} must fail`)
    }

    const symPkgHome = join(scratch, 'sym-pkg-home')
    const symProfDir = join(symPkgHome, 'profiles', 'business-butler')
    mkdirSync(symProfDir, { recursive: true })
    const extPkg = join(scratch, 'ext-pkg.json')
    writeFileSync(extPkg, '{"dependencies":{"@local/dsh-deals-butler":"file:."}}')
    symlinkSync(extPkg, join(symProfDir, 'package.json'))
    assert.equal(runHarnessDoctor({ repoRoot: REPO_ROOT, home: symPkgHome, requireProfile: true }).ok, false, 'symlinked profile package.json must fail')

    // Corrupt JS bundle and symlinked lib/host must fail.
    const badBundleRepo = join(scratch, 'bad-bundle-repo')
    for (const sub of ['host', 'client', 'tools']) {
      mkdirSync(join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', sub), { recursive: true })
      writeFileSync(join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', sub, 'index.js'), 'export const ok = 1;\n')
    }
    mkdirSync(join(badBundleRepo, 'docs', 'verification'), { recursive: true })
    writeFileSync(join(badBundleRepo, 'docs', 'verification', 'current-dsh.json'), JSON.stringify({ verified: '0.3.0-rc.4', node: '>=24.22.3' }))
    writeFileSync(join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js'), 'function broken( {')
    assert.equal(runHarnessDoctor({ repoRoot: badBundleRepo, home: join(scratch, 'h1') }).checks.find((c) => c.name === 'bundle')?.status, 'fail', 'invalid JS bundle must fail')

    writeFileSync(join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js'), 'var ok = 1;\n')
    rmSync(join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', 'host'), { recursive: true, force: true })
    const extHost = join(scratch, 'ext-host')
    mkdirSync(extHost, { recursive: true })
    writeFileSync(join(extHost, 'index.js'), 'export const ok = 1;\n')
    symlinkSync(extHost, join(badBundleRepo, 'packages', 'dsh-deals-butler', 'lib', 'host'))
    assert.equal(runHarnessDoctor({ repoRoot: badBundleRepo, home: join(scratch, 'h2') }).checks.find((c) => c.name === 'bundle')?.status, 'fail', 'symlinked lib/host dir must fail')

    // Non-default in-repo home under symlinked parent must fail.
    mkdirSync(join(badBundleRepo, 'runtime', 'real-sub'), { recursive: true })
    symlinkSync(join(badBundleRepo, 'runtime', 'real-sub'), join(badBundleRepo, 'runtime', 'sym-sub'))
    assert.equal(runHarnessDoctor({ repoRoot: badBundleRepo, home: join(badBundleRepo, 'runtime', 'sym-sub', 'h') }).checks.find((c) => c.name === 'harnessHome')?.status, 'fail', 'non-default in-repo symlinked parent must fail')

    // Symlinked repoRoot itself must not trigger false harnessHome failure.
    const symRepoLink = join(scratch, 'bad-bundle-repo-sym')
    symlinkSync(badBundleRepo, symRepoLink)
    assert.notEqual(runHarnessDoctor({ repoRoot: symRepoLink, home: join(symRepoLink, 'runtime', 'clean-home') }).checks.find((c) => c.name === 'harnessHome')?.status, 'fail', 'symlinked repoRoot itself must not false-fail')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('harness doctor detects stale lib/ output older than src/ TypeScript files', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-doctor-stale-'))
  try {
    for (const sub of ['host', 'client', 'tools']) {
      mkdirSync(join(scratch, 'packages', 'dsh-deals-butler', 'src', sub), { recursive: true })
      mkdirSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', sub), { recursive: true })
      writeFileSync(join(scratch, 'packages', 'dsh-deals-butler', 'src', sub, 'index.ts'), 'export const ok = 1\n')
      writeFileSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', sub, 'index.js'), 'export const ok = 1;\n')
    }
    mkdirSync(join(scratch, 'docs', 'verification'), { recursive: true })
    writeFileSync(join(scratch, 'docs', 'verification', 'current-dsh.json'), JSON.stringify({ verified: '0.3.0-rc.4', node: '>=24.22.3' }))

    const oldTime = new Date(Date.now() - 60_000)
    const newTime = new Date(Date.now())
    // Make lib/host/index.js older than src/host/index.ts
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', 'host', 'index.js'), oldTime, oldTime)
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'src', 'host', 'index.ts'), newTime, newTime)
    const staleHost = runHarnessDoctor({ repoRoot: scratch, home: join(scratch, 'h') })
    const hostCheck = staleHost.checks.find((c) => c.name === 'bundle')
    assert.equal(hostCheck?.status, 'fail', `expected stale host lib to fail, got ${JSON.stringify(hostCheck)}`)
    assert.match(hostCheck?.detail ?? '', /host\/index\.ts/)

    // Refresh host, then make client src newer than lib/client/index.js
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', 'host', 'index.js'), newTime, newTime)
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js'), oldTime, oldTime)
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'src', 'client', 'index.ts'), newTime, newTime)
    const staleClient = runHarnessDoctor({ repoRoot: scratch, home: join(scratch, 'h') })
    const clientCheck = staleClient.checks.find((c) => c.name === 'bundle')
    assert.equal(clientCheck?.status, 'fail', `expected stale client lib to fail, got ${JSON.stringify(clientCheck)}`)
    assert.match(clientCheck?.detail ?? '', /client\/index\.ts/)

    // Refresh client -> bundle ok
    utimesSync(join(scratch, 'packages', 'dsh-deals-butler', 'lib', 'client', 'index.js'), newTime, newTime)
    const fresh = runHarnessDoctor({ repoRoot: scratch, home: join(scratch, 'h') })
    assert.equal(fresh.checks.find((c) => c.name === 'bundle')?.status, 'ok')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
