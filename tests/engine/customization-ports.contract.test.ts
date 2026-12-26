import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { mergeRules } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { generateCordisOverlayYaml } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('V2-04 optional 财务/应收对账.csv and 原始资料/L1/来源状态.json drive dual-book reconciliation and lag days without polluting gap/outstanding', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-imperfect-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const baseline = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })

    mkdirSync(join(dir, '财务'), { recursive: true })
    writeFileSync(
      join(dir, '财务', '应收对账.csv'),
      '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,含跨期未核销\n',
      'utf8',
    )
    mkdirSync(join(dir, '原始资料', 'L1'), { recursive: true })
    writeFileSync(
      join(dir, '原始资料', 'L1', '来源状态.json'),
      JSON.stringify({ source: '企业邮箱与会议纪要导出', lastSyncAt: '2026-12-09T09:00:00Z', lastCoveredDate: '2026-12-09' }),
      'utf8',
    )

    const next = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(next.overview.figures.gapCents, baseline.overview.figures.gapCents, 'dual-book recon must never mutate gapCents')
    assert.equal(next.overview.collections.available, true)
    assert.equal(baseline.overview.collections.available, true)
    assert.equal(next.overview.collections.outstandingCents, baseline.overview.collections.outstandingCents, 'dual-book recon must never mutate outstandingCents')
    assert.equal(next.overview.collections.reconciliation?.available, true)
    assert.equal(next.overview.collections.reconciliation?.items?.[0]?.accountingArCents, 245000000)
    assert.equal(next.overview.collections.reconciliation?.items?.[0]?.sourceSystem, '金蝶云星空')

    assert.equal(next.freshness?.available, true)
    assert.equal(next.freshness?.lagDays, 9)
    assert.equal(next.freshness?.lastCoveredDate, '2026-12-09')
    assert.ok(Array.isArray(next.overview.thresholdPreviewPool) && next.overview.thresholdPreviewPool.length > 0)

    // Missing opportunity table sets thresholdPreviewPool to null instead of fabricating []
    rmSync(join(dir, '销售', '商机表.csv'), { force: true })
    rmSync(join(dir, '销售', '商机表.xlsx'), { force: true })
    const noOpp = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(noOpp.overview.thresholdPreviewPool, null)

    // Standalone 财务/应收对账.csv does not satisfy Host hasReadableData (must return DATA_EMPTY)
    const { apply: applyHost, HOME_PATH } = await import('../../packages/dsh-deals-butler/src/host/index.ts')
    const reconOnlyDir = mkdtempSync(join(tmpdir(), 'deals-recon-only-'))
    try {
      mkdirSync(join(reconOnlyDir, '财务'), { recursive: true })
      writeFileSync(join(reconOnlyDir, '财务', '应收对账.csv'), '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶,100000,\n', 'utf8')
      const routes = new Map<string, any>()
      applyHost({
        effect: (fn: any) => fn(),
        webServer: { register: (opts: any) => { routes.set(opts.path, opts); return () => {} } },
      }, { dataDir: reconOnlyDir })
      const res = await routes.get(HOME_PATH).resource(new Request('http://127.0.0.1/deals-butler/snapshot'), { principal: { kind: 'owner' } })
      const body = await res.json() as any
      assert.equal(body.ok, false)
      assert.equal(body.code, 'DATA_EMPTY')
    } finally {
      rmSync(reconOnlyDir, { recursive: true, force: true })
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('V2-04 rules export merges with zero warnings and Cordis overlay YAML rejects plaintext sk-* secrets with zero echo', () => {
  const merged = mergeRules({ highConfidenceMinBps: 7000, quote: { floorMarginBps: 1500, targetMarginBps: 2000 } })
  assert.deepEqual(merged.warnings, [])
  assert.equal(merged.rules.highConfidenceMinBps, 7000)

  const okYaml = generateCordisOverlayYaml({
    provider: 'deepseek',
    model: 'deepseek-chat',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
  })
  assert.equal(okYaml.ok, true)
  if (okYaml.ok) {
    assert.match(okYaml.yaml, /id: llm-deepseek/)
    assert.match(okYaml.yaml, /apiKeyEnv: "DEEPSEEK_API_KEY"/)
    assert.match(okYaml.yaml, /models:\n\s+- id: "deepseek-chat"/)
  }

  const secretAttempt = 'sk-leak-1234567890secret'
  const badYaml = generateCordisOverlayYaml({
    provider: 'deepseek',
    model: 'deepseek-chat',
    apiKeyEnv: secretAttempt,
  })
  assert.equal(badYaml.ok, false)
  if (!badYaml.ok) {
    assert.equal(badYaml.reason.includes(secretAttempt), false, 'error must not echo plaintext secret')
  }

  for (const leak of [
    { provider: 'deepseek' as const, model: 'xoxb-1234567890-abcdef', apiKeyEnv: 'DEEPSEEK_API_KEY' },
    { provider: 'deepseek' as const, model: 'deepseek-chat', apiKeyEnv: 'DEEPSEEK_API_KEY', baseUrl: 'https://example.com/sk-leak-123' },
    { provider: 'deepseek' as const, model: 'deepseek-chat', apiKeyEnv: 'DEEPSEEK_API_KEY', baseUrl: 'https://example.com/ghp_12345678901234567890' },
  ]) {
    const res = generateCordisOverlayYaml(leak)
    assert.equal(res.ok, false, `expected rejection for ${JSON.stringify(leak)}`)
    if (!res.ok) {
      assert.equal(res.reason.includes('xoxb-'), false)
      assert.equal(res.reason.includes('sk-leak-123'), false)
      assert.equal(res.reason.includes('ghp_12345678901234567890'), false)
    }
  }
})
