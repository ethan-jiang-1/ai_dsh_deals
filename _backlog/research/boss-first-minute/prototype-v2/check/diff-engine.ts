/**
 * 全量差分验证：
 * 1. 验证 generated-data.ts 中 M1 / M2 / M5 核心指标与实时 buildHomeSnapshot 100% 一致；
 * 2. 对 28 组多样及极端参数（含负毛利舍入、0 人天、超高人天大底线、分母 <= 0 无有限解、
 *    垫资 450/1095 天、1 分钱精确阈值边界）逐字段比对 quote-engine.ts 与真实 engine/quote.ts。
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { buildSessionScenarios, extractOverdueItems } from '../cross-links.ts'
import {
  LLM_PRESETS,
  allowedReasoningEfforts,
  buildCordisOverlayYaml,
  buildExportedRulesJson,
  computeLiveOverviewFigures,
  createDefaultConnectors,
  evaluateReadOnlyGuard,
  getDefaultRulesOverride,
  routeFreeformQuery,
  toQuoteRules,
  validateCredentialRef,
  validateLlmDraft,
  validateServerName,
} from '../extensibility.ts'
import { REAL_SNAPSHOT, REAL_SOURCES } from '../generated-data.ts'
import {
  computeQuoteCostsBig,
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  formatBps,
  formatCents,
  parseMoneyYuanToCents,
  parsePercentInputToBps,
  parseStrictInt,
  parseWanInputToCents,
  roundedDivBig,
  type QuoteCalcInput,
  type QuoteRules,
} from '../quote-engine.ts'

function findRepoRoot(start: string): string {
  let dir = path.resolve(start)
  while (true) {
    if (fs.existsSync(path.join(dir, 'packages/dsh-deals-butler/package.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error(`Cannot locate repository root from ${start}`)
    dir = parent
  }
}

const REPO_ROOT = findRepoRoot(import.meta.dirname)
const DATA_DIR = path.join(REPO_ROOT, 'deals-workspace/生意管家')

const { buildHomeSnapshot } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/home.ts')).href
)
const { computeQuote, computeQuoteCosts } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/quote.ts')).href
)
const { roundedDiv } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/money.ts')).href
)
const { mergeRules } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/rules.ts')).href
)

const RULES: QuoteRules = {
  floorMarginBps: REAL_SOURCES.effectiveRules.quote.floorMarginBps,
  targetMarginBps: REAL_SOURCES.effectiveRules.quote.targetMarginBps,
  maxStandardWarrantyYears: REAL_SOURCES.effectiveRules.quote.maxStandardWarrantyYears,
  minAdvanceRatioBps: REAL_SOURCES.effectiveRules.quote.minAdvanceRatioBps,
  fundingDaysAlert: REAL_SOURCES.effectiveRules.quote.fundingDaysAlert,
}

const BASE: QuoteCalcInput = {
  quoteAmountCents: REAL_SNAPSHOT.quotes.quotes[0].inputs.quoteAmountCents,
  vatRateBps: REAL_SNAPSHOT.quotes.quotes[0].inputs.vatRateBps,
  directCostCents: REAL_SNAPSHOT.quotes.quotes[0].inputs.directCostCents,
  personDaysHundredths: REAL_SNAPSHOT.quotes.quotes[0].inputs.personDaysHundredths,
  dayRateCents: REAL_SNAPSHOT.quotes.quotes[0].inputs.dayRateCents,
  warrantyYears: REAL_SNAPSHOT.quotes.quotes[0].inputs.warrantyYears,
  warrantyRateBps: REAL_SNAPSHOT.quotes.quotes[0].inputs.warrantyRateBps,
  avgFundedCents: REAL_SNAPSHOT.quotes.quotes[0].inputs.avgFundedCents,
  annualCapitalRateBps: REAL_SNAPSHOT.quotes.quotes[0].inputs.annualCapitalRateBps,
  fundingDays: REAL_SNAPSHOT.quotes.quotes[0].inputs.fundingDays,
  surchargeRateBps: REAL_SNAPSHOT.quotes.quotes[0].inputs.surchargeRateBps,
  advanceRatioBps: REAL_SNAPSHOT.quotes.quotes[0].inputs.advanceRatioBps,
  scopeDefined: REAL_SNAPSHOT.quotes.quotes[0].inputs.scopeDefined,
  plannedDurationDays: REAL_SNAPSHOT.quotes.quotes[0].inputs.plannedDurationDays,
}

function makeFakeParsedQuote(input: QuoteCalcInput) {
  return {
    quoteId: 'DIFF-TEST',
    project: '差分验证样本',
    customer: '测试客户',
    projectType: '工程',
    values: { ...input, quoteDate: '2026-12-18' },
    record: { rowNumber: 2, fields: {}, raw: {} },
  }
}

function makeEngineContext() {
  return {
    rules: {
      ...REAL_SOURCES.effectiveRules,
      quote: { ...REAL_SOURCES.effectiveRules.quote },
    },
    history: { status: 'missing', file: '报价/历史项目.csv', reason: 'test' },
    historyRows: [],
    asOf: '2026-12-18',
    quotesTable: { status: 'read', file: '报价/报价单.csv', headers: [] },
  }
}

test('generated-data.ts 与实时 buildHomeSnapshot 核心 M1/M2/M5 指标 100% 一致', async () => {
  const live = await buildHomeSnapshot(DATA_DIR, { asOf: '2026-12-18', demo: true })
  assert.deepEqual(REAL_SNAPSHOT.overview.figures, live.overview.figures)
  assert.deepEqual(REAL_SNAPSHOT.overview.collections.overdueCents, live.overview.collections.overdueCents)
  assert.deepEqual(REAL_SNAPSHOT.overview.collections.outstandingCents, live.overview.collections.outstandingCents)
  assert.equal(REAL_SNAPSHOT.health.flaggedDealCount, live.health.flaggedDealCount)
  assert.equal(REAL_SNAPSHOT.health.unknownDealCount, live.health.unknownDealCount)
  assert.equal(REAL_SNAPSHOT.health.attention.length, live.health.attention.length)
  for (let i = 0; i < live.health.attention.length; i++) {
    assert.equal(REAL_SNAPSHOT.health.attention[i].opportunityId, live.health.attention[i].opportunityId)
    assert.equal(REAL_SNAPSHOT.health.attention[i].health.flaggedCount, live.health.attention[i].health.flaggedCount)
    assert.equal(REAL_SNAPSHOT.health.attention[i].health.label, live.health.attention[i].health.label)
  }
  assert.equal(REAL_SNAPSHOT.quotes.quotes[0].trueMarginBps, live.quotes.quotes[0].trueMarginBps)
  assert.equal(REAL_SNAPSHOT.quotes.quotes[0].floorPriceCents, live.quotes.quotes[0].floorPriceCents)
  assert.equal(REAL_SNAPSHOT.quotes.quotes[0].targetPriceCents, live.quotes.quotes[0].targetPriceCents)
  assert.equal(REAL_SNAPSHOT.quotes.quotes[0].verdict, live.quotes.quotes[0].verdict)
})

test('负毛利与半数边界舍入与 engine/money.ts roundedDiv 对称一致', () => {
  for (const [n, d] of [
    [-1n, 2n],
    [-3n, 2n],
    [-5n, 2n],
    [1n, 2n],
    [3n, 2n],
    [-7n, 4n],
    [-10n, 4n],
    [-11n, 4n],
    [10n, -4n],
    [-10n, -4n],
  ] as const) {
    assert.equal(roundedDivBig(n, d), roundedDiv(n, d), `roundedDiv mismatch for ${n}/${d}`)
  }
  assert.equal(formatCents(-123456n, true), '-¥1,234.56')
  assert.equal(formatCents(-5n, true), '-¥0.05')
  assert.equal(formatCents(null, true), '—')
  assert.equal(formatBps(-345n), '-3.45%')
  assert.equal(formatBps(null), '—')
})

const DIFF_CASES: { name: string; patch: Partial<QuoteCalcInput> }[] = [
  { name: '原报价基准 BJ-2026-1201', patch: {} },
  { name: '刚好压至底线价', patch: { quoteAmountCents: 913_516_565 } },
  { name: '底线价减 1 分', patch: { quoteAmountCents: 913_516_564 } },
  { name: '刚好压至目标价', patch: { quoteAmountCents: 985_235_235 } },
  { name: '目标价减 1 分', patch: { quoteAmountCents: 985_235_234 } },
  { name: '实施人天提至历史中位数 1600 天', patch: { personDaysHundredths: 160_000 } },
  { name: '质保压至 2 年', patch: { warrantyYears: 2 } },
  { name: '质保压至 1 年', patch: { warrantyYears: 1 } },
  { name: '质保 0 年', patch: { warrantyYears: 0 } },
  { name: '垫资压至 120 天', patch: { fundingDays: 120 } },
  { name: '垫资 0 天', patch: { fundingDays: 0 } },
  { name: '垫资 450 天（超 1 年真实账期）', patch: { fundingDays: 450 } },
  { name: '垫资 1095 天（3 年极端账期）', patch: { fundingDays: 1095 } },
  { name: '首付提至 30%', patch: { advanceRatioBps: 3000 } },
  { name: '首付 100% + 范围明确 + 高价能接', patch: { quoteAmountCents: 1_100_000_000, warrantyYears: 2, fundingDays: 90, advanceRatioBps: 10000, scopeDefined: true } },
  { name: '0 人天边界', patch: { personDaysHundredths: 0 } },
  { name: '小数人天 1234.56 天', patch: { personDaysHundredths: 123_456 } },
  { name: '深度负毛利（报价远低于成本）', patch: { quoteAmountCents: 200_000_000 } },
  { name: '极低报价触发 -100%+ 负毛利半入边界', patch: { quoteAmountCents: 100_001, directCostCents: 150_000 } },
  { name: '超高人天 5000 天（大底线价远超旧 +1.024亿 上界）', patch: { personDaysHundredths: 500_000 } },
  { name: '质保 18 年 + 150bp → target 分母 < 0 无解但 floor 有解? 核对', patch: { warrantyYears: 18, warrantyRateBps: 500 } },
  { name: '质保 15 年 × 6% = 90% → floor/target 均无有限解', patch: { warrantyYears: 15, warrantyRateBps: 600 } },
  { name: '质保 55 年 × 1.5% = 82.5% → 目标 18% 无有限解', patch: { warrantyYears: 55, warrantyRateBps: 150 } },
  { name: '高质保 58 年 × 1.5% = 87% → 底线/目标均无有限解', patch: { warrantyYears: 58, warrantyRateBps: 150 } },
  { name: '分母接近 0 正数边界', patch: { warrantyYears: 1, warrantyRateBps: 8100, vatRateBps: 900, surchargeRateBps: 1200 } },
  { name: '零增值税 + 零附加税 + 零垫资', patch: { vatRateBps: 0, surchargeRateBps: 0, avgFundedCents: 0, fundingDays: 0 } },
  { name: '分母恰好接近 0（82% 质保 + 18% 目标）', patch: { warrantyYears: 1, warrantyRateBps: 8200, vatRateBps: 0, surchargeRateBps: 0 } },
  { name: '含税报价 = 1 分钱', patch: { quoteAmountCents: 1 } },
]

test(`28 组正常与极端报价样本与 engine/quote.ts 零误差差分一致`, () => {
  const ctx = makeEngineContext()
  for (const tc of DIFF_CASES) {
    const input: QuoteCalcInput = { ...BASE, ...tc.patch }
    const v2Costs = computeQuoteCostsBig(input)
    const engCosts = computeQuoteCosts(input)

    assert.equal(v2Costs.revenueExVatCents, BigInt(engCosts.revenueExVatCents), `${tc.name} revenue`)
    assert.equal(v2Costs.vatCents, BigInt(engCosts.vatCents), `${tc.name} vat`)
    assert.equal(v2Costs.laborCostCents, BigInt(engCosts.laborCostCents), `${tc.name} labor`)
    assert.equal(v2Costs.warrantyCostCents, BigInt(engCosts.warrantyCostCents), `${tc.name} warranty`)
    assert.equal(v2Costs.financingCostCents, BigInt(engCosts.financingCostCents), `${tc.name} financing`)
    assert.equal(v2Costs.taxSurchargeCents, BigInt(engCosts.taxSurchargeCents), `${tc.name} surcharge`)
    assert.equal(v2Costs.totalCostCents, BigInt(engCosts.totalCostCents), `${tc.name} total`)
    assert.equal(v2Costs.grossProfitCents, BigInt(engCosts.grossProfitCents), `${tc.name} profit`)
    assert.equal(
      v2Costs.grossMarginBps,
      engCosts.grossMarginBps === null ? null : BigInt(engCosts.grossMarginBps),
      `${tc.name} margin`,
    )

    const v2Eval = evaluateSingleQuote(input, RULES)
    const engEval = computeQuote(makeFakeParsedQuote(input), ctx)

    assert.equal(
      v2Eval.floor.priceCents,
      engEval.floorPriceCents === null ? null : BigInt(engEval.floorPriceCents),
      `${tc.name} floorPriceCents`,
    )
    assert.equal(
      v2Eval.target.priceCents,
      engEval.targetPriceCents === null ? null : BigInt(engEval.targetPriceCents),
      `${tc.name} targetPriceCents`,
    )
    assert.equal(v2Eval.verdict, engEval.verdict, `${tc.name} verdict`)
    assert.equal(v2Eval.mustNegotiate.length, engEval.mustNegotiate.length, `${tc.name} mustNegotiate count`)
    for (let i = 0; i < engEval.mustNegotiate.length; i++) {
      assert.equal(v2Eval.mustNegotiate[i].key, engEval.mustNegotiate[i].key, `${tc.name} term key ${i}`)
    }

    // Verify 1-fen boundary optimality for solvable thresholds
    for (const [price, bps] of [
      [v2Eval.floor.priceCents, RULES.floorMarginBps],
      [v2Eval.target.priceCents, RULES.targetMarginBps],
    ] as const) {
      if (price !== null && price > 0n) {
        const at = computeQuoteCosts({ ...input, quoteAmountCents: Number(price) }).grossMarginBps
        const below = computeQuoteCosts({ ...input, quoteAmountCents: Number(price - 1n) }).grossMarginBps
        assert.ok(at !== null && at >= bps, `${tc.name}: at ${price} margin ${at} < ${bps}`)
        assert.ok(below === null || below < bps, `${tc.name}: below ${price - 1n} margin ${below} >= ${bps}`)
      }
    }
  }
})

test('防自欺历史偏差护栏与输入校验边界', () => {
  const baseline = {
    projectType: '工程',
    sampleSize: 3,
    personDaysHundredths: 160_000,
    dayRateCents: 200_000,
    durationDays: 230,
    thresholdBps: 1500,
  }
  const ev = evaluateQuoteSandbox(BASE, { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 }, RULES, baseline)
  assert.equal(ev.isModified, true)
  assert.ok(ev.historyStress !== null && ev.historyStress.triggered)
  assert.ok(ev.historyStress!.stressMarginBps! < ev.sim.costs.grossMarginBps!)

  const stressed = evaluateQuoteSandbox(BASE, { personDaysHundredths: 160_000 }, RULES, baseline)
  assert.equal(stressed.historyStress, null)

  assert.equal(parseWanInputToCents('-10').ok, false)
  assert.equal(parseWanInputToCents('abc').ok, false)
  assert.equal(parseWanInputToCents('0').ok, false)
  assert.equal(parseWanInputToCents('913.52').ok, true)
  assert.deepEqual(parseWanInputToCents('913.516565'), { ok: true, value: 913_516_565 })
  assert.equal(parseWanInputToCents('913.5165651').ok, false)
  assert.equal(parseStrictInt('1.5', 1, 100, '人天').ok, false)
  assert.equal(parseStrictInt('-3', 0, 20, '质保').ok, false)
  assert.equal(parseStrictInt('450', 0, 1095, '垫资').ok, true)
  assert.equal(parsePercentInputToBps('20').ok, true)
  assert.equal(parsePercentInputToBps('101').ok, false)
})

test('纯 BigInt 元转分解析、逾期合计对齐与会话剧本动态/现实态联动', () => {
  assert.equal(parseMoneyYuanToCents('1750000'), 175_000_000)
  assert.equal(parseMoneyYuanToCents('1,750,000.5'), 175_000_050)
  assert.equal(parseMoneyYuanToCents('¥12.345'), 1235)
  assert.equal(parseMoneyYuanToCents('-0.05'), -5)
  assert.equal(parseMoneyYuanToCents('-12.345'), -1235)
  assert.equal(parseMoneyYuanToCents(''), 0)
  assert.throws(() => parseMoneyYuanToCents('abc'))

  const overdueTotal = extractOverdueItems()
    .filter((i) => i.overdue)
    .reduce((sum, i) => sum + i.outstandingCents, 0)
  assert.equal(overdueTotal, REAL_SNAPSHOT.overview.collections.overdueCents)

  const devScenarios = buildSessionScenarios({ personDaysHundredths: 130_000 }, 'complete').scenarios
  const jbDev = devScenarios.find((s) => s.id === 'quote-jiangbei')!
  assert.ok(jbDev.answerLead.includes('18.75%'), `应动态显示 18.75%，实际：${jbDev.answerLead}`)
  assert.ok(!jbDev.answerLead.includes('25% 以上'), '不应再硬编码 25% 以上')

  const unsolvableScenarios = buildSessionScenarios({ warrantyYears: 58 }, 'complete').scenarios
  const jbUnsolvable = unsolvableScenarios.find((s) => s.id === 'quote-jiangbei')!
  assert.ok(jbUnsolvable.answerLead.includes('无有限报价解'), `58 年质保应提示无有限报价解：${jbUnsolvable.answerLead}`)

  const imperfectScenarios = buildSessionScenarios({}, 'imperfect').scenarios
  const cashImp = imperfectScenarios.find((s) => s.id === 'cash-overdue')!
  const cashJoined = JSON.stringify(cashImp)
  assert.ok(cashJoined.includes('滞后 9 天'), '滞后态 cash-overdue 应透传滞后 9 天')
  assert.ok(cashJoined.includes('¥2,450,000'), '滞后态 cash-overdue 应透传好业财模拟余额 ¥2,450,000')
  const lsImp = imperfectScenarios.find((s) => s.id === 'risk-lanshan')!
  assert.ok(JSON.stringify(lsImp).includes('滞后 9 天'), '滞后态 risk-lanshan 应透传滞后 9 天')
  const jbImp = imperfectScenarios.find((s) => s.id === 'quote-jiangbei')!
  assert.ok(JSON.stringify(jbImp).includes('滞后 9 天'), '滞后态 quote-jiangbei 应透传滞后 9 天')
})

test('4 个定制扩展口子：规则导出零告警回环、只读守卫裁剪、YAML 零明文与自由追问确定性路由', () => {
  // 1) Exported 规则.json round-trips cleanly through real engine mergeRules()
  const customOverride = {
    ...getDefaultRulesOverride(),
    floorMarginBps: 800,
    targetMarginBps: 1600,
    maxStandardWarrantyYears: 3,
    stagnationDays: 14,
  }
  const exportedJson = buildExportedRulesJson(customOverride)
  const merged = mergeRules(JSON.parse(exportedJson))
  assert.deepEqual(merged.warnings, [], `导出的 规则.json 经真实 mergeRules() 应零告警: ${JSON.stringify(merged.warnings)}`)
  assert.equal(merged.rules.quote.floorMarginBps, 800)
  assert.equal(merged.rules.quote.targetMarginBps, 1600)
  assert.equal(merged.rules.quote.maxStandardWarrantyYears, 3)
  assert.equal(merged.rules.risk.stagnationDays, 14)

  // 2) ServerName & CredentialRef validation + read-only guard partition
  assert.equal(validateServerName('kingdee_star').ok, true)
  assert.equal(validateServerName('invalid name!').ok, false)
  assert.equal(validateCredentialRef('KINGDEE_READ_TOKEN').ok, true)
  assert.equal(validateCredentialRef('sk-plaintext-secret').ok, false)
  const guard = evaluateReadOnlyGuard([
    'erp_query_receivables',
    'lark_doc_read',
    'lark_im_send_message',
    'erp_create_voucher',
    'ding_approve_process',
    'erp_submit_order',
    'custom_mystery_op',
  ])
  assert.deepEqual(guard.allowed, ['erp_query_receivables', 'lark_doc_read'])
  assert.equal(guard.denied.length, 5)
  assert.equal(guard.denied.find((d) => d.tool === 'erp_submit_order')?.kind, 'write-verb')
  assert.equal(guard.denied.find((d) => d.tool === 'custom_mystery_op')?.kind, 'default-deny')

  // Live M1 overview figures parity with REAL_SNAPSHOT & highConfidenceMinBps reaction
  const figDefault = computeLiveOverviewFigures(6000)
  assert.equal(figDefault.highConfidenceCents, REAL_SNAPSHOT.overview.figures.highConfidenceCents)
  assert.equal(figDefault.gapCents, REAL_SNAPSHOT.overview.figures.gapCents)
  const fig80 = computeLiveOverviewFigures(8000)
  assert.equal(fig80.highConfidenceCents, 200_000_000)
  assert.equal(fig80.gapCents, 2_650_000_000)

  // Protocol-specific reasoning efforts & secret rejection in validateLlmDraft
  assert.ok(!allowedReasoningEfforts('deepseek-api').includes('medium'))
  assert.ok(!allowedReasoningEfforts('google-generative-ai').includes('off'))
  const badLlm = {
    ...LLM_PRESETS.find((p) => p.providerId === 'corp-gateway')!,
    apiKeyEnv: 'sk-test-secret',
  }
  assert.ok(Boolean(validateLlmDraft(badLlm).apiKeyEnv), '应拒绝把明文密钥填入 apiKeyEnv')
  const blockedYaml = buildCordisOverlayYaml([], badLlm)
  assert.ok(blockedYaml.includes('已阻断导出'), '含明文密钥时应阻断导出模型段')
  assert.ok(!blockedYaml.includes('sk-test-secret'), '阻断导出中绝不得回显明文密钥')

  // 3) Cordis overlay YAML uses DSH 0.3.0-rc.4 real patch semantics (comments for uninstalled connectors, top-level LLM patches)
  const connectors = createDefaultConnectors('complete').map((c) =>
    c.id === 'l1-feishu' ? { ...c, enabled: true, simStatus: 'connected' as const } : c,
  )
  connectors.push({
    id: 'custom-kingdee',
    layer: 'L2',
    name: '金蝶云星辰只读',
    adapterKind: 'mcp-http',
    serverName: 'kingdee_star',
    enabled: true,
    simStatus: 'connected',
    endpointOrCommand: 'https://kingdee-ro.internal.example/mcp',
    credentialRef: 'KINGDEE_READ_TOKEN',
    toolLoading: 'on-demand',
    discoveredTools: ['erp_query_receivables', 'erp_create_voucher'],
    reconciliationMode: 'separate-books',
    notes: 'test',
    isCustom: true,
  })
  const gatewayPreset = LLM_PRESETS.find((p) => p.providerId === 'corp-gateway')!
  const yaml = buildCordisOverlayYaml(connectors, gatewayPreset)
  assert.ok(yaml.includes('dsh plugin --profile <profile> add @deepseek-ai/dsh-feishu'))
  assert.ok(yaml.includes('@deepseek-ai/dsh-mcp-client'))
  assert.ok(yaml.includes('kingdee_star'))
  assert.ok(yaml.includes('${credential:KINGDEE_READ_TOKEN}'))
  assert.ok(yaml.includes('\n- id: llm-pi-ai\n'), 'llm-pi-ai 必须作为顶层目标补丁，不能嵌套在 insert 里')
  assert.ok(yaml.includes('openai-completions'))

  // Custom connector name/serverName routes directly in freeform simulator
  const customConnRes = routeFreeformQuery('查看 kingdee_star 状态', {
    sandboxPatch: {},
    quoteRules: RULES,
    connectors,
    reality: 'complete',
  })
  assert.equal(customConnRes.kind, 'scenario')
  if (customConnRes.kind === 'scenario') {
    assert.ok(JSON.stringify(customConnRes.scenario).includes('kingdee_star'))
  }

  // 4) Freeform deterministic query router
  const quoteRes = routeFreeformQuery('如果江北机场报价 960 万、质保 2 年能接吗？', {
    sandboxPatch: {},
    quoteRules: RULES,
    connectors,
    reality: 'complete',
  })
  assert.equal(quoteRes.kind, 'scenario')
  const expectedQuote = evaluateQuoteSandbox(BASE, { quoteAmountCents: 960_000_000, warrantyYears: 2 }, RULES, null)
  const expectedMargin = formatBps(expectedQuote.sim.costs.grossMarginBps)
  if (quoteRes.kind === 'scenario') {
    assert.ok(quoteRes.scenario.answerTitle.includes(expectedMargin), `自由追问应给出精确毛利 ${expectedMargin}，实际：${quoteRes.scenario.answerTitle}`)
  }

  const oppRes = routeFreeformQuery('海川新材有什么风险？', {
    sandboxPatch: {},
    quoteRules: RULES,
    connectors,
    reality: 'complete',
  })
  assert.equal(oppRes.kind, 'scenario')
  if (oppRes.kind === 'scenario') {
    assert.ok(oppRes.scenario.contextTag.includes('OPP-1103'))
  }

  const blockedRes = routeFreeformQuery('帮我给宁海化工发一封催款邮件', {
    sandboxPatch: {},
    quoteRules: RULES,
    connectors,
    reality: 'complete',
  })
  assert.equal(blockedRes.kind, 'guard-blocked')

  const fallbackRes = routeFreeformQuery('今天北京天气怎么样', {
    sandboxPatch: {},
    quoteRules: RULES,
    connectors,
    reality: 'complete',
  })
  assert.equal(fallbackRes.kind, 'fallback')
  assert.equal(fallbackRes.suggestions.length, 3)

  // Verify custom rules flow through toQuoteRules without drift
  assert.equal(toQuoteRules(customOverride).floorMarginBps, 800)
})

test('导出 YAML 经真实 DSH 0.3.0-rc.4 CLI --dump-config 只读校验通过（零告警/零跳过）', { timeout: 20_000 }, () => {
  const connectors = createDefaultConnectors('complete')
  connectors.push({
    id: 'custom-kingdee',
    layer: 'L2',
    name: '金蝶云星辰只读',
    adapterKind: 'mcp-http',
    serverName: 'kingdee_star',
    enabled: true,
    simStatus: 'connected',
    endpointOrCommand: 'https://kingdee-ro.internal.example/mcp',
    credentialRef: 'KINGDEE_READ_TOKEN',
    toolLoading: 'on-demand',
    discoveredTools: ['erp_query_receivables', 'erp_create_voucher'],
    reconciliationMode: 'separate-books',
    notes: 'test',
    isCustom: true,
  })

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-v2-patch-verify-'))
  try {
    // (a) MCP insert + corp-gateway top-level llm-pi-ai patch
    const gwFile = path.join(tmpDir, 'gateway.cordis.yml')
    const gwYaml = buildCordisOverlayYaml(connectors, LLM_PRESETS.find((p) => p.providerId === 'corp-gateway')!)
    fs.writeFileSync(gwFile, gwYaml, 'utf8')
    const gwOut = execFileSync('dsh', ['--profile', 'web', '--patch', gwFile, '--dump-config'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    assert.ok(gwOut.includes('id: mcp-server-kingdee_star'), 'DSH dump-config 应挂载 mcp-server-kingdee_star')
    assert.ok(gwOut.includes('corp-gateway'), 'DSH dump-config 应合入 corp-gateway provider')

    // (b) DeepSeek API top-level llm-deepseek patch
    const dsFile = path.join(tmpDir, 'deepseek.cordis.yml')
    const dsYaml = buildCordisOverlayYaml([], LLM_PRESETS.find((p) => p.providerId === 'deepseek-api')!)
    fs.writeFileSync(dsFile, dsYaml, 'utf8')
    const dsOut = execFileSync('dsh', ['--profile', 'web', '--patch', dsFile, '--dump-config'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    assert.ok(dsOut.includes('apiKeyEnv: DEEPSEEK_API_KEY'))
    assert.ok(dsOut.includes('baseURL: https://api.deepseek.com/anthropic'))
    assert.ok(dsOut.includes('reasoningEffort: high'))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
