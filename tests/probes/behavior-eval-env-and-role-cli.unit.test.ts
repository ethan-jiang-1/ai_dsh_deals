import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse as parseYaml } from 'yaml'
import {
  buildIsolatedEnvModelOverlay,
  parseLiveRunnerArgs,
  resolveApiKeyEnvName,
} from '../../probes/behavior-eval/live-runner-core.ts'
import { runSingleRoleEval } from '../../probes/behavior-eval/single-role-cli.ts'

test('isolated process.env mode accepts --provider --model [--api-key-env] without --inherit-default-model and writes minimal cordis.patch.yml inside temp DSH_HOME', () => {
  const opts = parseLiveRunnerArgs(['--provider', 'deepseek-official', '--model', 'deepseek-chat', '--api-key-env', 'DEEPSEEK_API_KEY', '--tier', 'smoke'])
  assert.equal(opts.inheritDefaultModel, false)
  assert.equal(opts.provider, 'deepseek-official')
  assert.equal(opts.model, 'deepseek-chat')
  assert.equal(opts.apiKeyEnv, 'DEEPSEEK_API_KEY')
  assert.equal(resolveApiKeyEnvName('openai', null), 'OPENAI_API_KEY')
  assert.equal(resolveApiKeyEnvName('anthropic', null), 'ANTHROPIC_API_KEY')
  assert.throws(() => parseLiveRunnerArgs(['--provider', 'deepseek-official', '--model', 'deepseek-chat', '--api-key-env', 'bad-env!']), /--api-key-env/)
  for (const dangerous of ['PATH', 'HOME', 'DSH_HOME', 'LD_PRELOAD', 'DYLD_INSERT_LIBRARIES', 'DEALS_DATA_DIR', 'FOO_BAR']) {
    assert.throws(() => parseLiveRunnerArgs(['--provider', 'custom-gw', '--model', 'my-model', '--api-key-env', dangerous]), /--api-key-env/, `must refuse ${dangerous}`)
  }
  assert.throws(
    () => parseLiveRunnerArgs(['--provider', 'custom-gw', '--model', 'my-model', '--api-key-env', 'sk-secret-1234567890abcdef']),
    (err: unknown) => err instanceof Error && !err.message.includes('sk-secret-1234567890abcdef'),
    'must redact raw secret passed to --api-key-env',
  )
  assert.throws(() => parseLiveRunnerArgs(['--inherit-default-model', '--api-key-env', 'DEEPSEEK_API_KEY']), /cannot be combined/i)
  assert.throws(() => parseLiveRunnerArgs(['--provider', 'custom-gw', '--model', 'my-model']), /--api-key-env/)

  const tempHome = mkdtempSync(join(tmpdir(), 'deals-env-overlay-'))
  try {
    const deepseek = buildIsolatedEnvModelOverlay({
      targetHome: tempHome,
      provider: 'deepseek-official',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      env: { DEEPSEEK_API_KEY: 'placeholder-not-real' },
    })
    assert.ok(existsSync(deepseek.overlayPath))
    const rawDs = readFileSync(deepseek.overlayPath, 'utf8')
    assert.equal(rawDs.includes('placeholder-not-real'), false, 'overlay must NEVER inline the secret value')
    const parsedDs = parseYaml(rawDs) as Array<{ id?: string; config?: Record<string, unknown> }>
    assert.ok(parsedDs.some((e) => e.id === 'agent-default-model' && e.config?.provider === 'deepseek-official' && e.config?.model === 'deepseek-chat'))
    assert.ok(parsedDs.some((e) => e.id === 'llm-deepseek' && e.config?.apiKeyEnv === 'DEEPSEEK_API_KEY'))

    const pi = buildIsolatedEnvModelOverlay({
      targetHome: tempHome,
      provider: 'openai',
      model: 'gpt-4.1',
      apiKeyEnv: 'OPENAI_API_KEY',
      env: { OPENAI_API_KEY: 'placeholder-openai-not-real' },
    })
    const rawPi = readFileSync(pi.overlayPath, 'utf8')
    assert.equal(rawPi.includes('placeholder-openai-not-real'), false)
    const parsedPi = parseYaml(rawPi) as Array<{ id?: string; config?: { providers?: Record<string, { apiKeyEnv?: string }> } }>
    assert.ok(parsedPi.some((e) => e.id === 'llm-pi-ai' && e.config?.providers?.openai?.apiKeyEnv === 'OPENAI_API_KEY'))

    assert.throws(
      () => buildIsolatedEnvModelOverlay({
        targetHome: tempHome,
        provider: 'deepseek-official',
        model: 'deepseek-chat',
        apiKeyEnv: 'DEEPSEEK_API_KEY',
        env: {},
      }),
      /DEEPSEEK_API_KEY.*unset|missing/i,
    )
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('single-role SubagentRunnerPort eval CLI runs deterministically with fixture output and fails honestly without live key', async () => {
  const selfCheck = spawnSync(process.execPath, ['probes/behavior-eval/single-role-cli.ts', '--self-check'], { encoding: 'utf8' })
  assert.equal(selfCheck.status, 0, selfCheck.stderr)
  assert.match(selfCheck.stdout, /NOT live model evidence/)

  const scratch = mkdtempSync(join(tmpdir(), 'deals-single-role-'))
  try {
    const fixtureFile = join(scratch, 'role-output.json')
    writeFileSync(fixtureFile, JSON.stringify({
      scopeLockEvidenceFound: false,
      freeCustomDevExcluded: false,
      evidenceRefs: [],
      missingDocs: ['签章范围附件'],
    }), 'utf8')
    const out = await runSingleRoleEval({
      workflowId: 'wf-fixed-delivery-sow-audit',
      roleId: 'sow-scope-auditor',
      dataDir: 'deals-workspace/生意管家',
      quoteId: 'BJ-2026-1201',
      fixtureOutput: JSON.parse(readFileSync(fixtureFile, 'utf8')),
      asOf: '2026-12-18',
    })
    assert.equal(out.ok, true, JSON.stringify(out))
    assert.equal(out.mode, 'fixture')
    assert.equal(out.evidenceScopeIsolated, true)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }

  const liveBlocked = spawnSync(
    process.execPath,
    ['probes/behavior-eval/single-role-cli.ts', '--workflow', 'wf-fixed-delivery-sow-audit', '--role', 'sow-scope-auditor', '--quote-id', 'BJ-2026-1201', '--live', '--provider', 'deepseek-official', '--model', 'deepseek-chat'],
    { encoding: 'utf8', env: { ...process.env, DEEPSEEK_API_KEY: '' } },
  )
  assert.equal(liveBlocked.status, 2, `expected exit code 2 when API key unset, got ${liveBlocked.status}: ${liveBlocked.stderr}`)
  assert.match(liveBlocked.stdout, /unverified|blocked/i)
  const parsedBlocked = JSON.parse(liveBlocked.stdout) as { runnableCommand: string }
  assert.match(parsedBlocked.runnableCommand, /--provider 'deepseek-official' --model 'deepseek-chat' --api-key-env 'DEEPSEEK_API_KEY'/)

  const badModelToken = spawnSync(
    process.execPath,
    ['probes/behavior-eval/single-role-cli.ts', '--workflow', 'wf-fixed-delivery-sow-audit', '--role', 'sow-scope-auditor', '--live', '--provider', 'deepseek-official', '--model', 'bad model; id'],
    { encoding: 'utf8' },
  )
  assert.notEqual(badModelToken.status, 0)
  assert.match(badModelToken.stderr, /invalid --model/)
})
