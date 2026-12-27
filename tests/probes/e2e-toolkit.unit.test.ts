import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { STORY_CHARTERS, validateCharterRunnerCoverage, validateStoryCharters } from '../../probes/e2e/charters.ts'
import { evaluateWonNoContractOracle, freezeFixtureToBundle, materializeFixture, restoreFixtureFromBundle } from '../../probes/e2e/fixtures.ts'
import { cjkTokens, residualCjkTokens } from '../../probes/e2e/oracles.ts'
import {
  E2eRecorder,
  finalizeValidatedE2eRun,
  validateE2eReceipt,
  validateE2eRunArtifacts,
} from '../../probes/e2e/recorder.ts'
import {
  buildLocaleOverlayYaml,
  CdpCommandQueue,
  compositeRgbaLayers,
  e2eConsoleErrorFilter,
  e2eHttpErrorFilter,
  evaluateContrastOracle,
  evaluateDay0SubmitOracle,
  evaluateStaticLocaleOracle,
  extractStallLogEntries,
  isDay0SessionCreateRequest,
  isDay0SubmitWaitReady,
  shouldCountE2eLoadingFailed,
  summarizeCordisTree,
  validateInspectorOracle,
  wcagContrastRatio,
} from '../../probes/e2e/session.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../../probes/shared/page-runtime-guard.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { buildDealBoard } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'

const FAKE_USER_PATH = ['', 'Users', 'alice', 'private'].join('/')

test('RE-61 Gate 01 accepts all 16 repository Story Charters', () => {
  assert.equal(STORY_CHARTERS.length, 16)
  const errors = validateStoryCharters(STORY_CHARTERS)
  assert.deepEqual(errors, [])
})

test('RE-61 Gate 01 rejects vague oracles, duplicate IDs, single steps, and SUT-derived charters', () => {
  const red = [{
    id: 'US-BAD-01',
    persona: 'buyer',
    preconditions: [],
    steps: ['open checkout'],
    user_visible_oracle: 'looks fine.',
    backend_state_oracle: 'ok',
    misuse_variants: [],
    derived_from_sut_code: true,
  }]
  const redErrors = validateStoryCharters(red)
  assert.ok(redErrors.some((e) => e.includes('vague user_visible_oracle')))
  assert.ok(redErrors.some((e) => e.includes('vague backend_state_oracle')))
  assert.ok(redErrors.some((e) => e.includes('>=2 distinct')))
  assert.ok(redErrors.some((e) => e.includes('derived_from_sut_code=false')))

  const dupIds = [
    { ...STORY_CHARTERS[0], id: 'US-DUP' },
    { ...STORY_CHARTERS[1], id: ' us-dup ' },
  ]
  assert.ok(validateStoryCharters(dupIds).some((e) => e.includes('duplicate story id')))

  const dupSteps = { ...STORY_CHARTERS[0], steps: ['open board', ' open  board '] }
  assert.ok(validateStoryCharters(dupSteps).some((e) => e.includes('>=2 distinct')))

  assert.ok(validateStoryCharters([]).length > 0)
})

test('EN oracle hides observed business data but still flags untranslated UI chrome', () => {
  const data = ['江北机场智慧运维一期', '江北机场', '预算口未确认；方案范围未锁定；决策人未见']
  assert.deepEqual(residualCjkTokens('Negotiating 江北机场智慧运维一期 · 江北机场', data), [])
  assert.deepEqual(residualCjkTokens('Negotiating 真实毛利率', data), ['真实毛利率'])
  assert.deepEqual(cjkTokens('EN only'), [])
  assert.deepEqual(residualCjkTokens('Only data 江北机场 in EN', data), [])
})

test('RE-61 Gate 03 receipt validator catches E2E_TWIN_UNUSED, bool spoofing, and missing no_claim', () => {
  const bad = {
    requests_observed: 0,
    runtime_issues: 1,
    dual_track_failures: 1,
    bare_sleep_count: 0,
    run_meta: { no_claim: [], live_smoke: '' },
    scenarios: [{ id: 'S1', status: 'passed', steps: 4, bare_sleep_count: 0 }],
  }
  const badErrors = validateE2eReceipt(bad)
  assert.ok(badErrors.some((e) => e.includes('E2E_TWIN_UNUSED')))
  assert.ok(badErrors.some((e) => e.includes('RUNTIME_ISSUES')))
  assert.ok(badErrors.some((e) => e.includes('DUAL_TRACK_FAILURE')))
  assert.ok(badErrors.some((e) => e.includes('MISSING_NO_CLAIM')))
  assert.ok(badErrors.some((e) => e.includes('MISSING_LIVE_SMOKE')))

  const boolSpoof = {
    requests_observed: true,
    runtime_issues: 0,
    dual_track_failures: 0,
    bare_sleep_count: 0,
    run_meta: { no_claim: ['real-llm'], live_smoke: 'probes/browser/page-smoke.ts' },
    scenarios: [{ id: 'S1', status: 'passed', steps: 3, bare_sleep_count: 0 }],
  }
  assert.ok(validateE2eReceipt(boolSpoof).some((e) => e.includes('E2E_TWIN_UNUSED')))

  const good = {
    schema: 1,
    scenario_id: 'S1',
    fixture_id: 'v8-demo',
    status: 'passed',
    requests_observed: 5,
    deals_api_requests: 2,
    runtime_issues: 0,
    steps: 3,
    bare_sleep_count: 0,
    dual_track_checks: 2,
    dual_track_failures: 0,
    duration_ms: 1234,
    run_meta: { no_claim: ['real-llm'], live_smoke: 'probes/browser/page-smoke.ts', inspector_enabled: false },
    scenarios: [{ id: 'S1', status: 'passed', steps: 3, bare_sleep_count: 0 }],
  }
  assert.deepEqual(validateE2eReceipt(good), [])

  const forged = [
    { ...good, schema: 999 },
    { ...good, status: 'failed' },
    { ...good, scenario_id: 'OTHER' },
    { ...good, duration_ms: -1 },
    { ...good, steps: 0, dual_track_checks: 0, scenarios: [{ id: 'S1', status: 'passed', steps: 0, bare_sleep_count: 0 }] },
    { ...good, dual_track_checks: 0 },
    { ...good, status: 'failed', scenarios: [{ id: 'S1', status: 'passed', steps: 3, bare_sleep_count: 0 }] },
    { ...good, deals_api_requests: 99 },
  ]
  const forgedErrors = forged.map((receipt) => validateE2eReceipt(receipt))
  assert.ok(forgedErrors[0].some((e) => e.includes('INVALID_SCHEMA')))
  assert.ok(forgedErrors[1].some((e) => e.includes('RUN_FAILED')))
  assert.ok(forgedErrors[2].some((e) => e.includes('SCENARIO_ID_MISMATCH')))
  assert.ok(forgedErrors[3].some((e) => e.includes('INVALID_DURATION')))
  assert.ok(forgedErrors[4].some((e) => e.includes('INVALID_STEPS')))
  assert.ok(forgedErrors[4].some((e) => e.includes('INVALID_DUAL_TRACK_CHECKS')))
  assert.ok(forgedErrors[5].some((e) => e.includes('INVALID_DUAL_TRACK_CHECKS')))
  assert.ok(forgedErrors[6].some((e) => e.includes('SCENARIO_STATUS_MISMATCH')))
  assert.ok(forgedErrors[7].some((e) => e.includes('INVALID_DEALS_API_REQUESTS')))
  for (const errors of forgedErrors) assert.ok(errors.length > 0, 'a forged receipt must never validate green')
})

test('RE-61 Gate 03 artifacts require trace/network ledgers that agree with the receipt', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-artifacts-test-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'test-artifacts-run',
      scenarioId: 'US-V8-01',
      fixtureId: 'v8-demo',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    recorder.recordRequest({ method: 'GET', url: 'http://127.0.0.1/deals-butler/snapshot', status: 200, dealsApi: true })
    recorder.recordStep({
      stepId: 's1',
      action: 'load page',
      startedAt: new Date().toISOString(),
      durationMs: 42,
      status: 'pass',
      dualTrackOracle: { ok: true, summary: 'ready' },
    })
    const finalized = finalizeValidatedE2eRun(recorder, {
      status: 'passed',
      runtimeIssues: 0,
      noClaim: ['real-llm'],
    })
    assert.deepEqual([...finalized.errors], [])
    assert.deepEqual(validateE2eRunArtifacts(root), [])

    const tracePath = join(root, 'trace.jsonl')
    const savedTrace = readFileSync(tracePath, 'utf8')
    rmSync(tracePath)
    assert.ok(
      validateE2eRunArtifacts(root).some((e) => e.includes('MISSING_TRACE')),
      'a receipt without trace.jsonl must not prove an executed run',
    )

    writeFileSync(tracePath, savedTrace)
    writeFileSync(join(root, 'receipt.json'), JSON.stringify({
      ...JSON.parse(readFileSync(join(root, 'receipt.json'), 'utf8')) as Record<string, unknown>,
      steps: 99,
    }))
    assert.ok(
      validateE2eRunArtifacts(root).some((e) => e.includes('TRACE_STEP_MISMATCH')),
      'receipt steps must match the trace ledger',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('RE-61 Gate 03 rejects an empty run instead of manufacturing one step', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-empty-run-test-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'test-empty-run',
      scenarioId: 'US-V8-01',
      fixtureId: 'v8-demo',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    const finalized = finalizeValidatedE2eRun(recorder, {
      status: 'passed',
      runtimeIssues: 0,
      noClaim: ['real-llm'],
    })
    assert.equal(finalized.receipt.steps, 0)
    assert.equal(finalized.receipt.scenarios[0]?.steps, 0)
    assert.ok(finalized.errors.some((e) => e.includes('INVALID_STEPS')))
    assert.ok(finalized.errors.some((e) => e.includes('INVALID_DUAL_TRACK_CHECKS')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('RE-61 Gate 03 Inspector oracle requires real sampling, host fibers, and a stall count', () => {
  assert.ok(validateInspectorOracle({ enabled: false, mounted: false, reason: 'not requested' }).some((e) => e.includes('INSPECTOR_NOT_REQUESTED')))
  assert.ok(validateInspectorOracle({ enabled: true, mounted: false, reason: 'package missing' }).some((e) => e.includes('INSPECTOR_NOT_MOUNTED')))
  assert.ok(validateInspectorOracle({ enabled: true, mounted: true, cordisSummary: { hostFiberCount: 0 }, stallCount: 0 }).some((e) => e.includes('INSPECTOR_NO_HOST_FIBERS')))
  assert.ok(validateInspectorOracle({ enabled: true, mounted: true, cordisSummary: { hostFiberCount: 3 }, stallCount: null }).some((e) => e.includes('INSPECTOR_NO_STALL_COUNT')))
  assert.deepEqual(validateInspectorOracle({ enabled: true, mounted: true, cordisSummary: { hostFiberCount: 3 }, stallCount: 0 }), [])
})

test('CDP pending commands time out, settle, and reject all waiters when the websocket closes', async () => {
  const queue = new CdpCommandQueue(25)
  await assert.rejects(
    queue.send(1, 'Runtime.evaluate', () => {}),
    /CDP command timeout after 25ms: Runtime\.evaluate/,
  )
  assert.equal(queue.size, 0)

  const settled = queue.send(2, 'Page.enable', () => {}, 1000)
  assert.equal(queue.settle(2, { id: 2, result: { ok: true } }), true)
  assert.deepEqual(await settled, { id: 2, result: { ok: true } })
  assert.equal(queue.size, 0)

  const pending = queue.send(3, 'Page.reload', () => {}, 1000)
  queue.failAll('CDP websocket closed')
  await assert.rejects(pending, /CDP websocket closed/)
  assert.equal(queue.size, 0)
  assert.equal(queue.settle(3, { id: 3, result: {} }), false)
})

test('fixture factory materializes isolated fixtures and freeze/restore handles symlinks safely', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-fixture-test-'))
  try {
    const emptyDir = join(root, 'empty')
    const emptyFx = materializeFixture('v8-empty', emptyDir)
    assert.equal(emptyFx.demo, false)
    assert.equal(existsSync(emptyDir), true)

    const advDir = join(root, 'adv')
    materializeFixture('v8-adversarial-edge', advDir)
    assert.equal(existsSync(join(advDir, '销售', '合同.csv')), true)
    assert.equal(existsSync(join(advDir, '销售', '回款计划.csv')), true)
    assert.equal(existsSync(join(advDir, '规则.json')), true, 'BUG-514 adversarial fixture must ship fixture-local 规则.json')

    const bundleDir = join(root, 'bundle')
    freezeFixtureToBundle(advDir, bundleDir)
    // Freeze must NOT copy symlink targets into the bundle.
    assert.equal(existsSync(join(bundleDir, '原始资料', 'L1', 'decoy-escape.md')), false)
    assert.equal(existsSync(join(bundleDir, '.e2e-symlinks.json')), true)
    assert.equal(existsSync(join(bundleDir, '规则.json')), true, 'BUG-514 freeze must keep fixture-local 规则.json')

    const restoredDir = join(root, 'restored')
    restoreFixtureFromBundle(bundleDir, restoredDir)
    assert.equal(existsSync(join(restoredDir, '销售', '合同.csv')), true)
    assert.equal(existsSync(join(restoredDir, '规则.json')), true, 'BUG-514 restore must keep fixture-local 规则.json')
    const decoyStat = lstatSync(join(restoredDir, '原始资料', 'L1', 'decoy-escape.md'))
    assert.equal(decoyStat.isSymbolicLink(), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('recorder artifacts never persist absolute local paths and manifest paths stay portable', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-portable-test-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'portable-run',
      scenarioId: 'US-V8-01',
      fixtureId: 'v8-demo',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    recorder.recordRequest({ method: 'GET', url: 'http://127.0.0.1/deals-butler/snapshot', status: 200, dealsApi: true })
    recorder.recordStep({
      stepId: 's1',
      action: 'load page',
      startedAt: new Date().toISOString(),
      durationMs: 1,
      status: 'pass',
      dualTrackOracle: { ok: true, summary: `read ${FAKE_USER_PATH}/workspace` },
    })
    recorder.writeFailureDump({
      scenarioId: 'US-V8-01',
      stepId: 's1',
      action: 'load page',
      error: `boom at ${FAKE_USER_PATH}/workspace/app.ts`,
      stack: `Error: boom at ${FAKE_USER_PATH}/workspace/app.ts`,
      url: `file://${FAKE_USER_PATH}/index.html`,
      viewport: { width: 1440, height: 960 },
      bodyExcerpt: 'no local path here',
      snapshotMeta: { status: 200, ok: true, dataDir: `${FAKE_USER_PATH}/workspace`, tmpDataDir: join(tmpdir(), 'deals-e2e-secret') },
      durationMs: 1,
      console: recorder.consoleTail(),
      network: recorder.networkTail(),
      runtimeIssues: [{ kind: 'console-error', text: `at ${FAKE_USER_PATH}/workspace` }],
    })
    recorder.writeServerLog(`server log ${FAKE_USER_PATH}/workspace`)
    recorder.recordConsole('error', `console ${FAKE_USER_PATH}/workspace`)
    const receipt = recorder.finalize({ status: 'passed', runtimeIssues: 0, noClaim: ['real-llm'] })
    assert.deepEqual(validateE2eReceipt(receipt), [])

    const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')) as { readonly fixtureDir: string; readonly replayCommand: string }
    assert.equal(manifest.fixtureDir, 'fixture')
    const replayArg = manifest.replayCommand.split(' --replay ')[1] ?? ''
    assert.equal(isAbsolute(replayArg), false, `manifest replayCommand must not embed an absolute run dir, got ${replayArg}`)
    assert.equal(manifest.replayCommand.includes(FAKE_USER_PATH), false, 'manifest replayCommand must not leak a home path')
    new E2eRecorder({
      runDir: join(root, 'inspected'),
      runId: 'inspected-run',
      scenarioId: 'US-V8-16',
      fixtureId: 'v8-scale-stress',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: true,
      demo: true,
    })
    const inspectedManifest = JSON.parse(readFileSync(join(root, 'inspected', 'manifest.json'), 'utf8')) as { readonly replayCommand: string }
    assert.match(inspectedManifest.replayCommand, / --inspector$/, 'inspector-enabled replayCommand must carry --inspector')

    const shot = recorder.saveScreenshot('02-shot.png', Buffer.from([1, 2, 3]))
    assert.equal(shot.startsWith('/'), false, `screenshot path must be run-relative, got ${shot}`)

    for (const file of ['manifest.json', 'report.md', 'trace.jsonl', 'failure-dump.json', 'console.jsonl', 'server.log']) {
      assert.equal(readFileSync(join(root, file), 'utf8').includes(FAKE_USER_PATH), false, `${file} leaked an absolute user path`)
    }
    assert.equal(
      readFileSync(join(root, 'failure-dump.json'), 'utf8').includes(tmpdir()),
      false,
      'failure-dump snapshotMeta must not leak the OS temp directory either',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('recorder redacts tokens across logs, traces, failure dumps, and emits valid receipt', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-recorder-test-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'test-run',
      scenarioId: 'US-V8-01',
      fixtureId: 'v8-demo',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    const secretUrl = 'http://127.0.0.1:4123/?token=SUPER_SECRET_TOKEN_XYZ'
    recorder.recordRequest({ method: 'GET', url: secretUrl, status: 200, dealsApi: true })
    recorder.recordConsole('error', `failed fetching ${secretUrl}`)
    recorder.writeServerLog(`dsh web: ${secretUrl}\n`)
    recorder.recordStep({
      stepId: 's1',
      action: 'load page',
      startedAt: new Date().toISOString(),
      durationMs: 42,
      status: 'pass',
      dualTrackOracle: { ok: true, summary: `checked ${secretUrl}` },
    })
    recorder.writeFailureDump({
      scenarioId: 'US-V8-01',
      stepId: 's1',
      action: 'load page',
      error: `boom at ${secretUrl}`,
      stack: `Error: boom at ${secretUrl}`,
      url: secretUrl,
      viewport: { width: 1440, height: 960 },
      bodyExcerpt: `body ${secretUrl}`,
      durationMs: 42,
      console: recorder.consoleTail(),
      network: recorder.networkTail(),
      runtimeIssues: [{ kind: 'console-error', text: `err ${secretUrl}` }],
    })
    const receipt = recorder.finalize({
      status: 'passed',
      runtimeIssues: 0,
      noClaim: ['real-llm'],
    })
    assert.deepEqual(validateE2eReceipt(receipt), [])
    for (const file of ['network.jsonl', 'console.jsonl', 'server.log', 'trace.jsonl', 'failure-dump.json', 'report.md', 'receipt.json']) {
      const content = readFileSync(join(root, file), 'utf8')
      assert.equal(content.includes('SUPER_SECRET_TOKEN_XYZ'), false, `${file} leaked token`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('failure dump carries stack, console, network, full snapshot and screenshot failure reason', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-failure-dump-test-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'failure-dump-run',
      scenarioId: 'US-V8-01',
      fixtureId: 'v8-demo',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    recorder.recordRequest({ method: 'GET', url: 'http://127.0.0.1/deals-butler/snapshot', status: 200, dealsApi: true })
    recorder.recordConsole('error', 'console context before failure')
    recorder.writeFailureDump({
      scenarioId: 'US-V8-01',
      stepId: 's1',
      action: 'load page',
      error: 'oracle failed',
      stack: 'Error: oracle failed\n    at check (/repo/tests/probes/x.test.ts:1:1)',
      url: 'http://127.0.0.1/',
      viewport: { width: 1440, height: 960 },
      bodyExcerpt: 'body excerpt',
      snapshotMeta: { status: 200, ok: true, dealBoard: { deals: [{ id: 'OPP-1101' }] } },
      screenshotError: 'Page.captureScreenshot timed out',
      durationMs: 123,
      console: recorder.consoleTail(),
      network: recorder.networkTail(),
      runtimeIssues: [],
    })
    const dump = JSON.parse(readFileSync(join(root, 'failure-dump.json'), 'utf8')) as Record<string, unknown>
    assert.match(String(dump.stack), /oracle failed/)
    assert.equal(Array.isArray(dump.console) && dump.console.length, 1)
    assert.equal(Array.isArray(dump.network) && dump.network.length, 1)
    assert.deepEqual(dump.snapshotMeta, { status: 200, ok: true, dealBoard: { deals: [{ id: 'OPP-1101' }] } })
    assert.equal(dump.screenshotError, 'Page.captureScreenshot timed out')
    assert.equal(dump.durationMs, 123)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Round 2 fixtures materialize valid mapped XLSX, rules override, seeded receivables, and 120-deal scale data', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-r2-fixtures-'))
  try {
    const xlsxDir = join(root, 'xlsx')
    materializeFixture('v8-xlsx-mapped', xlsxDir)
    const oppBuf = readFileSync(join(xlsxDir, '销售', '商机表.xlsx'))
    const parsed = readXlsxTable(oppBuf, { sheetName: '商机表' })
    assert.deepEqual(parsed.headers, ['项目编号', '单子叫啥', '客户名称', '预估金额', '阶段'])
    assert.equal(parsed.records.length, 3)
    assert.equal(existsSync(join(xlsxDir, '数据源映射.json')), true)
    assert.equal(existsSync(join(xlsxDir, '缓存', 'L0', '商机表.csv')), true)
    assert.equal(existsSync(join(xlsxDir, '缓存', 'L1', '2026-12-16-remote-email.md')), true)

    const seededDir = join(root, 'seeded')
    materializeFixture('v8-seeded-session', seededDir)
    const payCsv = readFileSync(join(seededDir, '销售', '回款计划.csv'), 'utf8')
    const ht41Rows = payCsv.split('\n').filter((l) => l.startsWith('HT-2026-041,'))
    assert.equal(ht41Rows.length, 3)

    const rulesDir = join(root, 'rules')
    materializeFixture('v8-studio-rules-override', rulesDir)
    const rulesJson = JSON.parse(readFileSync(join(rulesDir, '规则.json'), 'utf8')) as { quote: { floorMarginBps: number; targetMarginBps: number } }
    assert.equal(rulesJson.quote.floorMarginBps, 1500)
    assert.equal(rulesJson.quote.targetMarginBps, 2200)

    const scaleDir = join(root, 'scale')
    materializeFixture('v8-scale-stress', scaleDir)
    const oppRows = readFileSync(join(scaleDir, '销售', '商机表.csv'), 'utf8').trim().split('\n')
    const contractRows = readFileSync(join(scaleDir, '销售', '合同.csv'), 'utf8').trim().split('\n')
    const payRows = readFileSync(join(scaleDir, '销售', '回款计划.csv'), 'utf8').trim().split('\n')
    assert.equal(oppRows.length - 1, 60)
    assert.equal(contractRows.length - 1, 40)
    assert.equal(payRows.length - 1, 120)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('locale overlay YAML and Inspector Cordis/stall telemetry helpers parse cleanly', () => {
  const enYaml = buildLocaleOverlayYaml('en')
  assert.match(enYaml, /- id: locale/)
  assert.match(enYaml, /preference: en/)
  const zhYaml = buildLocaleOverlayYaml('zh')
  assert.match(zhYaml, /preference: zh/)

  const emptySummary = summarizeCordisTree(null)
  assert.deepEqual(emptySummary, {
    hostNodeCount: 0,
    hostFiberCount: 0,
    clientCount: 0,
    clientNodeCount: 0,
    clientFiberCount: 0,
    truncated: false,
  })

  const sampleTree = {
    tree: {
      host: {
        kind: 'context',
        children: [
          { kind: 'fiber', uid: 1, children: [] },
          { kind: 'fiber', uid: 2, truncated: true, children: [{ kind: 'context' }] },
        ],
      },
      clients: [
        { kind: 'context', children: [{ kind: 'fiber', uid: 10 }] },
      ],
    },
  }
  const summary = summarizeCordisTree(sampleTree)
  assert.equal(summary.hostNodeCount, 4)
  assert.equal(summary.hostFiberCount, 2)
  assert.equal(summary.clientCount, 1)
  assert.equal(summary.clientNodeCount, 2)
  assert.equal(summary.clientFiberCount, 1)
  assert.equal(summary.truncated, true)

  const stalls = extractStallLogEntries([
    { entry: { text: 'Host stall detected (310ms)', url: 'http://127.0.0.1:9230/inspector/stall-profiles/1.cpuprofile?token=SECRET123' } },
    { entry: { text: 'Unrelated info log' } },
  ])
  assert.equal(stalls.length, 1)
  assert.equal(stalls[0]!.includes('SECRET123'), false)
  assert.match(stalls[0]!, /stall/i)
})

test('auditContrast RGBA compositing accurately resolves translucent dark-mode button layers', () => {
  const composited = compositeRgbaLayers([
    [255, 255, 255, 0.12],
    [15, 23, 42, 1],
  ])
  assert.deepEqual(composited, [44, 51, 68])
  assert.ok(wcagContrastRatio([248, 250, 252, 1], composited) > 10)
  // Genuinely low contrast combinations must still fail WCAG 4.5:1.
  assert.ok(wcagContrastRatio([100, 116, 139, 1], [30, 41, 59]) < 4.5)
  // Semi-transparent foreground is composited over background.
  const semiFgRatio = wcagContrastRatio([248, 250, 252, 0.3], [15, 23, 42])
  assert.ok(semiFgRatio < 4.5)
})

test('every E2E finalize site goes through the single validated receipt gate', () => {
  const source = readFileSync(new URL('../../probes/e2e/runner.ts', import.meta.url), 'utf8')
  assert.equal(/\.finalize\s*\(/.test(source), false, 'runner must not call recorder.finalize directly (BUG-459 gate bypass)')
  assert.ok(
    (source.match(/finalizeValidatedE2eRun\(/g) ?? []).length >= 5,
    'main + four side checks must all call finalizeValidatedE2eRun',
  )
})

test('E2E asset map line counts match the working tree (BUG-464)', () => {
  const mapUrl = new URL('../../docs/verification/E2E-ASSET-MAP.md', import.meta.url)
  const map = readFileSync(mapUrl, 'utf8')
  let checked = 0
  let checkedDir = false
  for (const line of map.split('\n')) {
    if (!line.startsWith('| [')) continue
    const cells = line.split('|').map((cell) => cell.trim())
    const links = [...cells[1]!.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]!)
    if (links.length === 0 || !links.every((href) => href.startsWith('../../probes/'))) continue
    if (links.length === 1 && links[0]!.endsWith('/')) {
      const dirUrl = new URL(links[0]!, mapUrl)
      const tsFiles = readdirSync(dirUrl).filter((name: string) => name.endsWith('.ts')).sort()
      const totalMatch = /^(\d+)/.exec(cells[2]!)
      assert.ok(totalMatch, `directory probe row must start with integer total line count: ${cells[2]}`)
      const listedNames = [...cells[1]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!.replace(/\.ts$/, '')).sort()
      const actualNames = tsFiles.map((name: string) => name.replace(/\.ts$/, '')).sort()
      assert.deepEqual(listedNames, actualNames, `E2E asset map directory row must list every .ts file under ${links[0]}`)
      const fileCounts = tsFiles.map((name: string) => (readFileSync(new URL(name, dirUrl), 'utf8').match(/\n/g) ?? []).length)
      const sum = fileCounts.reduce((acc, n) => acc + n, 0)
      assert.equal(Number(totalMatch[1]), sum, `E2E asset map total line count is stale for ${links[0]}`)
      const breakdownMatch = /\(([^)]+)\)/.exec(cells[2]!)
      assert.ok(breakdownMatch, `directory probe row must carry per-file breakdown: ${cells[2]}`)
      const parts = breakdownMatch[1]!.split('+').map((part) => Number(part.trim()))
      assert.deepEqual(parts, fileCounts, `per-file breakdown must match sorted files (${tsFiles.join(', ')}) for ${links[0]}`)
      checkedDir = true
      checked += tsFiles.length
      continue
    }
    const counts = cells[2]!.split('+').map((part) => Number(part.trim()))
    if (counts.length !== links.length || counts.some((n) => !Number.isInteger(n))) continue
    for (let i = 0; i < links.length; i += 1) {
      const abs = new URL(links[i]!, mapUrl)
      const actual = (readFileSync(abs, 'utf8').match(/\n/g) ?? []).length
      assert.equal(counts[i], actual, `E2E asset map line count is stale for ${links[i]}`)
      checked += 1
    }
  }
  assert.equal(checkedDir, true, 'expected directory row check for ../../probes/e2e/ to run (no silent skip)')
  assert.ok(checked >= 18, `expected at least 18 per-probe line counts in the asset map, checked ${checked}`)
})

test('BUG-514 won-no-contract oracle fails closed when the target deal is missing', () => {
  const missing = evaluateWonNoContractOracle(undefined)
  assert.equal(missing.ok, false, 'BUG-514 missing OPP-WON-NOCONTRACT must FAIL, not wash green via undefined')
  assert.match(missing.summary, /missing|absent|undefined|OPP-WON-NOCONTRACT/i)

  const wrongDirection = evaluateWonNoContractOracle({ id: 'OPP-WON-NOCONTRACT', receivedCents: 0 })
  assert.equal(wrongDirection.ok, false, 'BUG-514 charter requires receivedCents==null, not a numeric fallback')

  const missingStage = evaluateWonNoContractOracle({
    id: 'OPP-WON-NOCONTRACT',
    receivedCents: null,
    missingContractRecord: true,
  })
  assert.equal(missingStage.ok, false, 'BUG-514 present deal must carry stageCode=won-pending-contract')

  const missingFlag = evaluateWonNoContractOracle({
    id: 'OPP-WON-NOCONTRACT',
    receivedCents: null,
    missingContractRecord: false,
    stageCode: 'won-pending-contract',
  })
  assert.equal(missingFlag.ok, false, 'BUG-514 present deal must still carry missingContractRecord')

  const honest = evaluateWonNoContractOracle({
    id: 'OPP-WON-NOCONTRACT',
    receivedCents: null,
    missingContractRecord: true,
    stageCode: 'won-pending-contract',
  })
  assert.equal(honest.ok, true, 'BUG-514 present won-no-contract deal with receivedCents==null is the complementary pass')
})

test('BUG-514 adversarial fixture keeps OPP-WON-NOCONTRACT on the deal board', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-e2e-won-nocontract-'))
  try {
    const fixture = materializeFixture('v8-adversarial-edge', dir)
    const board = await buildDealBoard(fixture.dataDir, { asOf: '2026-12-27' })
    const deal = board.deals.find((entry) => entry.id === 'OPP-WON-NOCONTRACT')
    assert.ok(deal, 'BUG-514 OPP-WON-NOCONTRACT must appear in dealBoard.deals')
    assert.equal(deal?.stageCode, 'won-pending-contract')
    assert.equal(deal?.missingContractRecord, true)
    assert.equal(deal?.receivedCents, null)
    assert.equal(
      board.unknowns.some((item) => item.reason.includes('阶段不在规则中：已赢单')),
      false,
      'fixture-local 规则.json must admit 已赢单 without changing product DEFAULT_RULES',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('BUG-515 Day0 submit oracle fails closed on a no-op submit', () => {
  const noop = evaluateDay0SubmitOracle({
    hasWorkspaceBinding: true,
    alertText: '',
    draftRemainingLen: 34,
    leftDay0: false,
    sessionStarted: false,
  })
  assert.equal(noop.ok, false, 'BUG-515 submit no-op with leftover draft must FAIL')

  const mismatch = evaluateDay0SubmitOracle({
    hasWorkspaceBinding: true,
    alertText: 'WORKSPACE_MISMATCH 工作区不匹配',
    draftRemainingLen: 34,
    leftDay0: false,
    sessionStarted: false,
  })
  assert.equal(mismatch.ok, false, 'BUG-515 workspace mismatch must FAIL')

  const worked = evaluateDay0SubmitOracle({
    hasWorkspaceBinding: true,
    alertText: '',
    draftRemainingLen: 0,
    leftDay0: true,
    sessionStarted: true,
  })
  assert.equal(worked.ok, true, 'BUG-515 real state transition is the complementary pass')

  const leftoverWithList = evaluateDay0SubmitOracle({
    hasWorkspaceBinding: true,
    alertText: '',
    draftRemainingLen: 34,
    leftDay0: false,
    sessionStarted: true,
  })
  assert.equal(leftoverWithList.ok, false, 'BUG-515 leftover draft must FAIL even if a session URL was observed')

  assert.equal(isDay0SessionCreateRequest('http://127.0.0.1:9/api/session/create', 200), true)
  assert.equal(isDay0SessionCreateRequest('http://127.0.0.1:9/api/session/list', 200), false)
  assert.equal(isDay0SessionCreateRequest('http://127.0.0.1:9/api/session/create', 500), false)

  assert.equal(isDay0SubmitWaitReady({
    alertText: '',
    draftRemainingLen: 0,
    leftDay0: false,
    sessionStarted: false,
  }), false, 'BUG-515 draft clear alone must not settle the wait before session/create')
  assert.equal(isDay0SubmitWaitReady({
    alertText: '',
    draftRemainingLen: 0,
    leftDay0: false,
    sessionStarted: true,
  }), true, 'BUG-515 wait settles once draft is cleared and session/create succeeded')
})

test('BUG-516 e2e runtime filters count ordinary console.error and same-origin /api HTTP failures', () => {
  const ordinary = 'Encountered two children with the same key, `deal-row`.'
  const resource = 'Failed to load resource: the server responded with a status of 500'
  const typed = 'Uncaught TypeError: Cannot read properties of undefined (reading id)'
  assert.equal(RELEVANT_CONSOLE_ERROR_RE.test(ordinary), false, 'shared guard relevance bar still drops ordinary console.error')
  assert.equal(e2eConsoleErrorFilter(ordinary), true)
  assert.equal(e2eConsoleErrorFilter(resource), true)
  assert.equal(e2eConsoleErrorFilter(typed), true)

  assert.equal(e2eHttpErrorFilter('http://127.0.0.1:9/api/session/create', 500), true)
  assert.equal(e2eHttpErrorFilter('http://127.0.0.1:9/deals-butler/snapshot', 404), true)
  assert.equal(e2eHttpErrorFilter('http://127.0.0.1:9/favicon.ico', 404), false)

  const shared = new PageRuntimeGuard({
    consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text),
    httpErrorFilter: (url) => url.includes('/deals-butler/'),
  })
  shared.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: ordinary }] },
  })
  shared.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: resource }] },
  })
  shared.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: typed }] },
  })
  assert.equal(shared.list().length, 1, 'shared default/relevance path stays narrow')

  const e2e = new PageRuntimeGuard({
    consoleErrorFilter: e2eConsoleErrorFilter,
    httpErrorFilter: e2eHttpErrorFilter,
  })
  e2e.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: ordinary }] },
  })
  e2e.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: resource }] },
  })
  e2e.observe({
    method: 'Runtime.consoleAPICalled',
    params: { type: 'error', args: [{ value: typed }] },
  })
  e2e.recordResponse('http://127.0.0.1:9/api/session/create', 500)
  assert.equal(e2e.list().filter((issue) => issue.kind === 'console-error').length, 3)
  assert.equal(e2e.list().some((issue) => issue.kind === 'http-error' && issue.status === 500), true)

  assert.equal(shouldCountE2eLoadingFailed('http://127.0.0.1:9/api/session/create', false), true)
  assert.equal(shouldCountE2eLoadingFailed('http://127.0.0.1:9/deals-butler/snapshot', false), true)
  assert.equal(shouldCountE2eLoadingFailed('http://127.0.0.1:9/favicon.ico', false), false)
  assert.equal(shouldCountE2eLoadingFailed('http://127.0.0.1:9/api/session/create', true), false)
  assert.equal(
    shouldCountE2eLoadingFailed('http://127.0.0.1:9/deals-butler/snapshot', false, {
      offline: true,
      errorText: 'net::ERR_INTERNET_DISCONNECTED',
    }),
    false,
    'BUG-516 intentional offline disconnect must not count as a runtime issue',
  )
  assert.equal(
    shouldCountE2eLoadingFailed('http://127.0.0.1:9/deals-butler/snapshot', false, {
      offline: false,
      errorText: 'net::ERR_INTERNET_DISCONNECTED',
    }),
    true,
    'BUG-516 the same disconnect while online must still count',
  )
  assert.equal(
    shouldCountE2eLoadingFailed('network://failed', false),
    true,
    'BUG-516 loadingFailed with an unresolved URL must fail closed',
  )
})

test('BUG-516 receipt turns red when console.jsonl recorded an ordinary console.error', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-e2e-console-receipt-'))
  try {
    const recorder = new E2eRecorder({
      runDir: root,
      runId: 'console-receipt-run',
      scenarioId: 'US-V8-13',
      fixtureId: 'v8-seeded-session',
      viewport: { width: 1440, height: 960 },
      theme: 'light',
      locale: 'zh',
      inspectorEnabled: false,
      demo: true,
    })
    recorder.recordRequest({ method: 'GET', url: 'http://127.0.0.1/deals-butler/snapshot', status: 200, dealsApi: true })
    recorder.recordConsole('error', 'Encountered two children with the same key, `deal-row`.')
    recorder.recordStep({
      stepId: 's1',
      action: 'load page',
      startedAt: new Date().toISOString(),
      durationMs: 12,
      status: 'pass',
      dualTrackOracle: { ok: true, summary: 'ready' },
    })
    const washed = finalizeValidatedE2eRun(recorder, {
      status: 'passed',
      runtimeIssues: 0,
      noClaim: ['real-llm'],
    })
    assert.ok(
      washed.errors.some((error) => error.includes('CONSOLE_ERROR') || error.includes('RUNTIME_ISSUES') || error.includes('runtime_issues')),
      'ordinary console.error must make the receipt/artifacts fail closed',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-517 contrast oracle fails closed on zero samples and runner drops the dead focus-pill selector', () => {
  const empty = evaluateContrastOracle({ lightItems: [], darkItems: [], missingSelectors: [] })
  assert.equal(empty.ok, false, 'BUG-517 zero contrast samples must FAIL')

  const missingDark = evaluateContrastOracle({
    lightItems: [{ selector: '.dbt-v8-card-name', ratio: 7.2 }],
    darkItems: [],
    missingSelectors: [],
  })
  assert.equal(missingDark.ok, false, 'BUG-517 a missing scheme sample set must FAIL')

  const pass = evaluateContrastOracle({
    lightItems: [{ selector: '.dbt-v8-card-name', ratio: 7.2 }],
    darkItems: [{ selector: '.dbt-v8-card-name', ratio: 8.1 }],
    missingSelectors: [],
  })
  assert.equal(pass.ok, true)

  const omittedMissing = evaluateContrastOracle({
    lightItems: [{ selector: '.dbt-v8-card-name', ratio: 7.2 }],
    darkItems: [{ selector: '.dbt-v8-card-name', ratio: 8.1 }],
  })
  assert.equal(omittedMissing.ok, false, 'BUG-517 omitted missingSelectors must FAIL closed')

  const runnerSrc = readFileSync(new URL('../../probes/e2e/runner.ts', import.meta.url), 'utf8')
  assert.equal(runnerSrc.includes('.dbt-v8-focus-pill'), false, 'dead .dbt-v8-focus-pill selector must be removed')
  assert.equal(runnerSrc.includes('.dbt-arch-hub h2'), false, 'US-V8-12 must not require unrendered .dbt-arch-hub h2')
  assert.equal(runnerSrc.includes('.dbt-studio-return-btn'), false, 'US-V8-12 must not require the conditional studio return button')

  const missingSelector = evaluateContrastOracle({
    lightItems: [{ selector: '.dbt-v8-card-name', ratio: 7.2 }],
    darkItems: [{ selector: '.dbt-v8-card-name', ratio: 8.1 }],
    missingSelectors: ['.dbt-v8-urgent-meta'],
  })
  assert.equal(missingSelector.ok, false, 'BUG-517 a requested selector with zero hits must FAIL even if other samples exist')

  const sessionSrc = readFileSync(new URL('../../probes/e2e/session.ts', import.meta.url), 'utf8')
  assert.match(sessionSrc, /missingSelectors/, 'auditContrast must surface unmatched selectors instead of silently continuing')
})

test('BUG-533 US-V8-01 EN check is a static locale oracle, not an in-run setLocale switch', () => {
  const pinnedZh = evaluateStaticLocaleOracle({
    locale: 'zh',
    lang: 'zh-CN',
    boardText: '在谈 已排期回款',
    hardcodedDisambig: false,
  })
  assert.equal(pinnedZh.ok, true, 'zh static run must not require an EN switch')

  const failedSwitch = evaluateStaticLocaleOracle({
    locale: 'en',
    lang: 'zh-CN',
    boardText: '在谈 新中标增补',
    hardcodedDisambig: true,
  })
  assert.equal(failedSwitch.ok, false, 'EN static run must FAIL when the page is still zh')

  const enOk = evaluateStaticLocaleOracle({
    locale: 'en',
    lang: 'en',
    boardText: 'Negotiating Scheduled to collect',
    hardcodedDisambig: false,
  })
  assert.equal(enOk.ok, true)

  const runnerSrc = readFileSync(new URL('../../probes/e2e/runner.ts', import.meta.url), 'utf8')
  const usV801 = runnerSrc.slice(runnerSrc.indexOf("if (id === 'US-V8-01')"), runnerSrc.indexOf("if (id === 'US-V8-02')"))
  assert.equal(usV801.includes('setLocale('), false, 'US-V8-01 must not call setLocale inside a locale-pinned run')
  assert.match(runnerSrc, /localeOverride:\s*'en'/, 'BUG-533 --scenario all must also run US-V8-01 as a static --locale en check')
})

test('BUG-518: every repository charter declares runnerStepIds that exist in runner.ts', () => {
  const runnerSrc = readFileSync(new URL('../../probes/e2e/runner.ts', import.meta.url), 'utf8')
  assert.deepEqual(validateCharterRunnerCoverage(STORY_CHARTERS, runnerSrc), [])

  const missingStepErrors = validateCharterRunnerCoverage(
    [{ ...STORY_CHARTERS[0], runnerStepIds: ['non-existent-step'] }],
    runnerSrc,
  )
  assert.ok(missingStepErrors.some((e) => e.includes('non-existent-step')))

  const emptyStepErrors = validateCharterRunnerCoverage(
    [{ ...STORY_CHARTERS[0], runnerStepIds: [] }],
    runnerSrc,
  )
  assert.ok(emptyStepErrors.some((e) => e.includes('missing non-empty runnerStepIds')))
})
