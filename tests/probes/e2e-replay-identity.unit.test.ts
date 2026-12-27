import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getCharterById } from '../../probes/e2e/charters.ts'
import { resolveReplayIdentity } from '../../probes/e2e/replay-identity.ts'

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const RUNNER = join(REPO_ROOT, 'probes/e2e/runner.ts')
const E2E_RUNS = join(REPO_ROOT, 'runtime/e2e-runs')

const SUBCHECK_IDS = [
  'US-V8-07-v8-contracts-only',
  'US-V8-07-v8-quotes-only',
  'US-V8-07-v8-opps-only',
  'US-V8-06-shared',
  'US-V8-12-shared',
  'US-V8-11-en-empty',
] as const

const SUBCHECK_FIXTURE: Record<(typeof SUBCHECK_IDS)[number], string> = {
  'US-V8-07-v8-contracts-only': 'v8-contracts-only',
  'US-V8-07-v8-quotes-only': 'v8-quotes-only',
  'US-V8-07-v8-opps-only': 'v8-opps-only',
  'US-V8-06-shared': 'v8-shared-profile',
  'US-V8-12-shared': 'v8-shared-profile',
  'US-V8-11-en-empty': 'v8-empty',
}

interface ReplayResult {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  readonly text: string
}

function replay(runDir: string, extraArgs: readonly string[] = []): ReplayResult {
  const res = spawnSync(process.execPath, [RUNNER, '--replay', runDir, ...extraArgs], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 15_000,
  })
  const stdout = res.stdout ?? ''
  const stderr = res.stderr ?? ''
  return { status: res.status, stdout, stderr, text: `${stdout}\n${stderr}` }
}

function writeManifest(runDir: string, scenarioId: string, fixtureId: string, locale: 'zh' | 'en' = 'zh'): void {
  mkdirSync(runDir, { recursive: true })
  writeFileSync(join(runDir, 'manifest.json'), `${JSON.stringify({
    schema: 1,
    runId: 'replay-identity',
    scenarioId,
    fixtureId,
    startedAt: '2026-12-27T00:00:00.000Z',
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale,
    inspectorEnabled: false,
    demo: fixtureId === 'v8-shared-profile' || fixtureId === 'v8-demo',
    replayCommand: `pnpm e2e:run --replay ${runDir}`,
    fixtureDir: 'fixture',
  }, null, 2)}\n`, 'utf8')
}

function latestRuntimeRun(scenarioId: string): string | undefined {
  if (!existsSync(E2E_RUNS)) return undefined
  const matches = readdirSync(E2E_RUNS)
    .filter((name) => name.endsWith(`-${scenarioId.toLowerCase()}`))
    .sort()
  const latest = matches.at(-1)
  return latest === undefined ? undefined : join(E2E_RUNS, latest)
}

test('actual subcheck replayCommand identities are accepted by --replay instead of Unknown charter id', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-e2e-replay-subcheck-'))
  try {
    for (const scenarioId of SUBCHECK_IDS) {
      const runtimeRun = latestRuntimeRun(scenarioId)
      const sourceManifest = runtimeRun === undefined
        ? undefined
        : JSON.parse(readFileSync(join(runtimeRun, 'manifest.json'), 'utf8')) as {
          readonly scenarioId: string
          readonly fixtureId: string
          readonly replayCommand: string
          readonly locale: 'zh' | 'en'
        }
      if (sourceManifest !== undefined) {
        assert.equal(sourceManifest.scenarioId, scenarioId)
        assert.match(sourceManifest.replayCommand, /--replay\s+\S+/)
        const replayArg = sourceManifest.replayCommand.split(' --replay ')[1]?.split(' --')[0] ?? ''
        assert.equal(replayArg.length > 0, true, `${scenarioId} replayCommand must carry a run dir`)
      }

      const runDir = join(scratch, scenarioId)
      writeManifest(
        runDir,
        scenarioId,
        sourceManifest?.fixtureId ?? SUBCHECK_FIXTURE[scenarioId],
        sourceManifest?.locale ?? (scenarioId === 'US-V8-11-en-empty' ? 'en' : 'zh'),
      )
      const res = replay(runDir)
      assert.equal(
        /Unknown charter id/.test(res.text),
        false,
        `${scenarioId} replay must not fail as Unknown charter id; got: ${res.text.trim()}`,
      )
      assert.notEqual(res.status, 0, `${scenarioId} without a fixture bundle must still fail closed`)
      assert.match(
        res.text,
        /Replay fixture bundle is missing/,
        `${scenarioId} must resolve replay identity before reading <run-dir>/fixture; got: ${res.text.trim()}`,
      )
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('illegal replay identities fail closed and legal main charter identities still resolve', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-e2e-replay-illegal-'))
  try {
    const illegalDir = join(scratch, 'illegal')
    writeManifest(illegalDir, 'US-V8-99-not-a-real-id', 'v8-demo')
    const illegal = replay(illegalDir)
    assert.notEqual(illegal.status, 0)
    assert.match(illegal.text, /Unknown (charter|replay) id/)

    const nearbyIllegal = join(scratch, 'nearby')
    writeManifest(nearbyIllegal, 'US-V8-07-v8-contracts-only-extra', 'v8-contracts-only')
    const nearby = replay(nearbyIllegal)
    assert.notEqual(nearby.status, 0)
    assert.match(nearby.text, /Unknown (charter|replay) id/)
    assert.equal(/Replay fixture bundle is missing/.test(nearby.text), false)

    const mainDir = join(scratch, 'main')
    writeManifest(mainDir, 'US-V8-06', 'v8-demo')
    const main = replay(mainDir)
    assert.equal(/Unknown charter id/.test(main.text), false, `legal main charter must still resolve; got: ${main.text.trim()}`)
    assert.match(main.text, /Replay fixture bundle is missing/)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('replay reads the given run directory fixture bundle and does not fall back to another path', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-e2e-replay-isolation-'))
  try {
    const original = latestRuntimeRun('US-V8-07-v8-contracts-only')
    const copyDir = join(scratch, 'copied-run')
    if (original !== undefined && existsSync(join(original, 'manifest.json'))) {
      cpSync(original, copyDir, { recursive: true })
      rmSync(join(copyDir, 'fixture'), { recursive: true, force: true })
    } else {
      writeManifest(copyDir, 'US-V8-07-v8-contracts-only', 'v8-contracts-only')
    }
    const res = replay(copyDir)
    assert.equal(/Unknown charter id/.test(res.text), false, `copied subcheck run must resolve identity; got: ${res.text.trim()}`)
    assert.notEqual(res.status, 0)
    assert.match(res.text, /Replay fixture bundle is missing/)
    assert.match(res.text, new RegExp(copyDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    if (original !== undefined) {
      assert.equal(res.text.includes(original), false, 'replay must not fall back to the original runtime run path')
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('subcheck replay identities keep original fixture and isolation instead of parent charter steps', () => {
  const expected = {
    'US-V8-07-v8-contracts-only': { kind: 'partial-table', fixtureId: 'v8-contracts-only', isolation: 'reusable', stepId: 'partial-load', parent: 'US-V8-07' },
    'US-V8-07-v8-quotes-only': { kind: 'partial-table', fixtureId: 'v8-quotes-only', isolation: 'reusable', stepId: 'partial-load', parent: 'US-V8-07' },
    'US-V8-07-v8-opps-only': { kind: 'partial-table', fixtureId: 'v8-opps-only', isolation: 'reusable', stepId: 'partial-load', parent: 'US-V8-07' },
    'US-V8-06-shared': { kind: 'shared-profile', fixtureId: 'v8-shared-profile', isolation: 'shared', stepId: 'shared-shell-mode', parent: 'US-V8-06' },
    'US-V8-12-shared': { kind: 'shared-studio', fixtureId: 'v8-shared-profile', isolation: 'shared', stepId: 'shared-studio-landing', parent: 'US-V8-12' },
    'US-V8-11-en-empty': { kind: 'en-empty', fixtureId: 'v8-empty', isolation: 'reusable', stepId: 'en-empty-day0', parent: 'US-V8-11' },
  } as const

  for (const scenarioId of SUBCHECK_IDS) {
    const identity = resolveReplayIdentity(scenarioId)
    assert.ok(identity, `${scenarioId} must resolve`)
    assert.notEqual(identity.kind, 'charter', `${scenarioId} must not remap onto a Story Charter`)
    assert.equal(identity.scenarioId, scenarioId)
    assert.equal(identity.fixtureId, expected[scenarioId].fixtureId)
    assert.equal(identity.kind, expected[scenarioId].kind)
    assert.equal(identity.isolation, expected[scenarioId].isolation)
    assert.equal(identity.stepId, expected[scenarioId].stepId)
    const parent = getCharterById(expected[scenarioId].parent)
    assert.ok(parent)
    assert.notEqual(
      identity.fixtureId,
      parent.fixtureId,
      `${scenarioId} must keep its own fixture, not parent ${parent.id} fixture ${parent.fixtureId}`,
    )
    assert.equal(getCharterById(scenarioId), undefined, `${scenarioId} is not a Story Charter id`)
  }

  const main = resolveReplayIdentity('US-V8-06')
  assert.equal(main?.kind, 'charter')
  assert.equal(main?.scenarioId, 'US-V8-06')
  assert.equal(resolveReplayIdentity('US-V8-07-v8-contracts-only-extra'), undefined)
  assert.equal(resolveReplayIdentity('US-V8-99-not-a-real-id'), undefined)
})

test('replay fails closed when a subcheck scenarioId is paired with the parent charter fixture', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-e2e-replay-mismatch-'))
  try {
    const runDir = join(scratch, 'mismatch')
    writeManifest(runDir, 'US-V8-07-v8-contracts-only', 'v8-empty')
    mkdirSync(join(runDir, 'fixture'), { recursive: true })
    const res = replay(runDir)
    assert.notEqual(res.status, 0)
    assert.match(res.text, /Replay fixture mismatch/)
    assert.equal(/Unknown charter id/.test(res.text), false)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
