import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { STORY_CHARTERS, validateStoryCharters } from '../../probes/e2e/charters.ts'
import { freezeFixtureToBundle, materializeFixture, restoreFixtureFromBundle } from '../../probes/e2e/fixtures.ts'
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
  extractStallLogEntries,
  summarizeCordisTree,
  validateInspectorOracle,
  wcagContrastRatio,
} from '../../probes/e2e/session.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'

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

    const bundleDir = join(root, 'bundle')
    freezeFixtureToBundle(advDir, bundleDir)
    // Freeze must NOT copy symlink targets into the bundle.
    assert.equal(existsSync(join(bundleDir, '原始资料', 'L1', 'decoy-escape.md')), false)
    assert.equal(existsSync(join(bundleDir, '.e2e-symlinks.json')), true)

    const restoredDir = join(root, 'restored')
    restoreFixtureFromBundle(bundleDir, restoredDir)
    assert.equal(existsSync(join(restoredDir, '销售', '合同.csv')), true)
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
  const map = readFileSync(new URL('../../docs/verification/E2E-ASSET-MAP.md', import.meta.url), 'utf8')
  let checked = 0
  for (const line of map.split('\n')) {
    if (!line.startsWith('| [')) continue
    const cells = line.split('|').map((cell) => cell.trim())
    const links = [...cells[1]!.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]!)
    if (links.length === 0 || !links.every((href) => href.startsWith('../../probes/'))) continue
    const counts = cells[2]!.split('+').map((part) => Number(part.trim()))
    if (counts.length !== links.length || counts.some((n) => !Number.isInteger(n))) continue
    for (let i = 0; i < links.length; i += 1) {
      const abs = new URL(links[i]!, new URL('../../docs/verification/E2E-ASSET-MAP.md', import.meta.url))
      const actual = (readFileSync(abs, 'utf8').match(/\n/g) ?? []).length
      assert.equal(counts[i], actual, `E2E asset map line count is stale for ${links[i]}`)
      checked += 1
    }
  }
  assert.ok(checked >= 10, `expected at least 10 per-probe line counts in the asset map, checked ${checked}`)
})
