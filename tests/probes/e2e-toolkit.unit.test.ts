import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { STORY_CHARTERS, validateStoryCharters } from '../../probes/e2e/charters.ts'
import { freezeFixtureToBundle, materializeFixture, restoreFixtureFromBundle } from '../../probes/e2e/fixtures.ts'
import { E2eRecorder, validateE2eReceipt } from '../../probes/e2e/recorder.ts'
import {
  buildLocaleOverlayYaml,
  compositeRgbaLayers,
  extractStallLogEntries,
  summarizeCordisTree,
  wcagContrastRatio,
} from '../../probes/e2e/session.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'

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
    requests_observed: 5,
    runtime_issues: 0,
    dual_track_failures: 0,
    bare_sleep_count: 0,
    run_meta: { no_claim: ['real-llm'], live_smoke: 'probes/browser/page-smoke.ts' },
    scenarios: [{ id: 'S1', status: 'passed', steps: 3, bare_sleep_count: 0 }],
  }
  assert.deepEqual(validateE2eReceipt(good), [])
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
      url: secretUrl,
      viewport: { width: 1440, height: 960 },
      bodyExcerpt: `body ${secretUrl}`,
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
