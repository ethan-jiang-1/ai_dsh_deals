import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { MAX_CANVAS_META_BYTES } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'

function writeSyntheticWorkspace(root: string, opps: number, quotes: number, l1Notes: number) {
  const dataDir = join(root, '生意管家')
  mkdirSync(join(dataDir, '销售'), { recursive: true })
  mkdirSync(join(dataDir, '报价'), { recursive: true })
  mkdirSync(join(dataDir, '原始资料', 'L1'), { recursive: true })

  writeFileSync(join(dataDir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,50000000\n')

  const oppHeader = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
  const oppLines = [oppHeader]
  for (let i = 1; i <= opps; i += 1) {
    const stage = i % 3 === 0 ? '商务谈判' : i % 3 === 1 ? '方案评估' : '初步接触'
    oppLines.push(`OPP-${i},合成商机-${i},客户-${i % 25},王五,${100000 + i * 1000},${stage},2026-12-28,${i % 2 === 0 ? '是' : '否'},是,,,`)
  }
  writeFileSync(join(dataDir, '销售', '商机表.csv'), `${oppLines.join('\n')}\n`)
  writeFileSync(join(dataDir, '销售', '合同.csv'), '合同ID,商机ID,客户,合同名称,签约日,合同金额\nCT-1,OPP-1,客户-1,合成合同,2026-11-10,500000\n')
  writeFileSync(join(dataDir, '销售', '回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\nCT-1,2026-12-01,200000,50000\n')

  const quoteHeader = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'
  const quoteLines = [quoteHeader]
  for (let i = 1; i <= quotes; i += 1) {
    quoteLines.push(`QT-${i},合成报价-${i},客户-${i % 25},软件,${500000 + i * 1000},6%,200000,20,2000,1,2%,100000,6%,60,12%,30%,是,45,2026-12-10`)
  }
  writeFileSync(join(dataDir, '报价', '报价单.csv'), `${quoteLines.join('\n')}\n`)
  writeFileSync(join(dataDir, '报价', '历史项目.csv'), '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\nHIS-1,软件,22,2000,50,35%\n')

  for (let i = 1; i <= l1Notes; i += 1) {
    const oppId = `OPP-${((i - 1) % opps) + 1}`
    writeFileSync(
      join(dataDir, '原始资料', 'L1', `2026-12-10-${oppId}-note-${i}.md`),
      `---\noppId: ${oppId}\ndate: 2026-12-10\nkind: 纪要\n---\n\n预算确认中，客户要求加快推进。\n`,
    )
  }
  return dataDir
}

function registerToolsFor(workspace: string) {
  const tools = new Map<string, any>()
  registerTools({
    tools: {
      register(t: any) { tools.set(t.name, t); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
  }, {})
  return tools
}

function jsonBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)), 'utf8')
}

test('performance budget: 10x workspace payload caps and sub-quadratic snapshot scaling', async () => {
  const root1x = mkdtempSync(join(tmpdir(), 'deals-perf-1x-'))
  const root10x = mkdtempSync(join(tmpdir(), 'deals-perf-10x-'))
  try {
    const data1x = writeSyntheticWorkspace(root1x, 50, 20, 10)
    const data10x = writeSyntheticWorkspace(root10x, 500, 200, 100)

    const snap1x = await buildHomeSnapshot(data1x, { asOf: '2026-12-17' })
    const snap10x = await buildHomeSnapshot(data10x, { asOf: '2026-12-17' })

    const bytes1x = jsonBytes(snap1x)
    const bytes10x = jsonBytes(snap10x)
    const ratio = bytes10x / Math.max(1, bytes1x)
    assert.ok(ratio <= 15, `snapshot payload scaled super-linearly: 1x=${bytes1x}B, 10x=${bytes10x}B, ratio=${ratio.toFixed(2)}`)

    // Verify tool render + presentationMeta caps under 10x scale.
    const tools = registerToolsFor(root10x)
    const exec = { agent: {}, callId: 'perf_10x', signal: new AbortController().signal }
    for (const [name, args] of [
      ['deals_scan', {}],
      ['deals_overview', { asOf: '2026-12-17' }],
      ['deals_health', { asOf: '2026-12-17' }],
      ['deals_quote', { asOf: '2026-12-17' }],
    ] as const) {
      const tool = tools.get(name)!
      const val = await tool.execute(args, exec)
      const rendered = tool.output.render(args, val)
      const chars = rendered.reduce((sum: number, b: any) => sum + String(b?.text ?? '').length, 0)
      assert.ok(chars <= 120_000, `${name}: rendered text ${chars} chars exceeded 120000`)
      if (typeof tool.output.presentationMeta === 'function') {
        const meta = tool.output.presentationMeta(args, JSON.parse(JSON.stringify(val)))
        const metaBytes = jsonBytes(meta)
        assert.ok(metaBytes <= 32_768, `${name}: presentationMeta ${metaBytes}B exceeded 32768B`)
      }
    }

    // deals_analyze_deal stays <= MAX_CANVAS_META_BYTES across all 6 core archetypes.
    const analyze = tools.get('deals_analyze_deal')!
    const samples: Array<Record<string, unknown>> = [
      {
        archetypeId: 'fixed-delivery',
        fixedDelivery: {
          quoteInput: {
            quoteAmountCents: 800_000_000, vatRateBps: 900, directCostCents: 300_000_000,
            personDaysHundredths: 100_000, dayRateCents: 180_000, warrantyYears: 2, warrantyRateBps: 150,
            avgFundedCents: 200_000_000, annualCapitalRateBps: 600, fundingDays: 120,
            surchargeRateBps: 1200, advanceRatioBps: 2000, scopeDefined: true, plannedDurationDays: 120,
          },
        },
      },
      {
        archetypeId: 'trade-epc',
        tradeEpc: {
          quoteAmountCents: 1_000_000_000, vatRateBps: 1300, bomCostCents: 750_000_000, bomVatRateBps: 1300,
          logisticsAndInstallCents: 20_000_000, logisticsVatRateBps: 600, surchargeRateBps: 1200,
          rebateRateBps: 200, rebateLocked: true, customerAdvanceBps: 2000, retentionBps: 1000,
          upstreamPrepayBps: 5000, supplierPayDays: 30, customerPayDays: 90, retentionExtraDays: 30,
          annualCapitalRateBps: 600, floorNetMarginBps: 600, targetNetMarginBps: 1200, peakCashCapCents: 500_000_000,
        },
      },
      {
        archetypeId: 'recurring-saas',
        recurringSaas: {
          seats: 200, listAnnualPriceCents: 360_000, discountBps: 1000, contractYears: 3, renewalLocked: true,
          onboardingFeeCents: 5_000_000, onboardingCostCents: 15_000_000, cacCents: 20_000_000,
          variableCloudOpsBps: 1500, vatRateBps: 600, surchargeRateBps: 1200, billingFrequency: 'annual',
          annualCapitalRateBps: 600, maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 80,
          floorMarginBps: 2000, targetMarginBps: 4000,
        },
      },
      {
        archetypeId: 'time-material',
        timeMaterial: {
          roles: [{ role: '开发', count: 5, months: 6, monthlyRateCents: 3_000_000, monthlyCostCents: 1_900_000 }],
          scaleBps: 10000, discountBps: 500, idleRateBps: 1000, billingCycleDays: 60,
          vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600, overtimeCappedFree: false,
          floorMarginBps: 2000, targetMarginBps: 3000,
        },
      },
      {
        archetypeId: 'milestone-mfg',
        milestoneMfg: {
          orderQty: 1000, unitPriceCents: 200_000, unitMaterialProcessCostCents: 100_000, scrapRateBps: 300,
          nreCostCents: 30_000_000, customerNreShareBps: 5000, vatRateBps: 1300, surchargeRateBps: 1200,
          customerAdvanceBps: 3000, prepayMaterialDays: 45, annualCapitalRateBps: 600, moqBindingClause: true,
          floorMarginBps: 1500, targetMarginBps: 2400,
        },
      },
      {
        archetypeId: 'general-fallback',
        generalFallback: {
          grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
          knownCosts: [{ label: '基础成本', amountCents: 60_000_000, verified: true }],
          knownFundingDays: 30, annualCapitalRateBps: 600, floorMarginBps: 1000, targetMarginBps: 2000,
          hasCriticalCostUnknown: false,
        },
      },
    ]
    for (const sample of samples) {
      const args = { dealId: `PERF-${sample.archetypeId}`, title: '载荷预算测试', customer: '客户', asOf: '2026-12-22', ...sample }
      const val = await analyze.execute(args, exec)
      const meta = analyze.output.presentationMeta(args, JSON.parse(JSON.stringify(val)))
      const bytes = jsonBytes(meta)
      assert.ok(bytes <= MAX_CANVAS_META_BYTES, `deals_analyze_deal(${sample.archetypeId}): ${bytes}B > ${MAX_CANVAS_META_BYTES}B`)
    }
  } finally {
    rmSync(root1x, { recursive: true, force: true })
    rmSync(root10x, { recursive: true, force: true })
  }
})

test('performance budget: connector store notifications remain linear with zero feedback loops', async () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  const map: Record<string, any> = {
    'remote.pluginManager': {
      async listBundles() {
        return { ok: true, value: [{ name: '@deepseek-ai/dsh-tencent-docs', availability: 'installation', installed: true, enabled: true, official: true, optional: true, removable: false, rows: [], overrides: [], meta: {} }] }
      },
    },
    'remote.connectors': {
      async watchServers() {
        return { [Symbol.asyncIterator]: () => ({ async next() { return { done: true, value: undefined } } }) }
      },
    },
  }
  const disposers: Array<() => void> = []
  store.bindContext({
    effect(fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    get() { return undefined },
    inject(names: string[], cb: any) {
      if (!names.every((n) => map[n])) return { dispose() {} }
      const scoped: Record<string, any> = {}
      for (const n of names) scoped[n.slice('remote.'.length)] = map[n]
      const ret = cb({ effect() {}, remote: scoped, get: (k: string) => map[k] })
      return { dispose() { if (typeof ret === 'function') ret() } }
    },
    locale: { register: () => () => {}, bind: (k: string) => k },
    slots: { inject: (_n: string, fn: any) => { fn() }, register: () => () => {} },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  })
  store.bindTranslator((k: string) => k)
  let syncing = false
  fusionStore.subscribe(() => {
    if (!syncing) {
      syncing = true
      try { store.syncWithShell() } finally { syncing = false }
    }
  })

  try {
    fusionStore.setSnapshotData({
      ok: true,
      shellMode: 'standalone',
      asOf: '2026-12-22',
      quarter: '2026Q4',
      snapshot: null,
      hybridSources: { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 },
    })
    await store.syncRemoteRuntime()

    let count = 0
    store.subscribe(() => { count += 1 })
    for (let i = 0; i < 50; i += 1) await store.syncRemoteRuntime()
    assert.ok(count <= 100, `50 syncRemoteRuntime calls emitted ${count} notifications (expected linear <= 100)`)

    count = 0
    for (let i = 0; i < 50; i += 1) {
      fusionStore.setSnapshotData({
        ok: true,
        shellMode: 'standalone',
        asOf: '2026-12-22',
        quarter: '2026Q4',
        snapshot: null,
        hybridSources: { configured: true, hasMapping: true, mappingUnit: i % 2 === 0 ? 'yuan' : 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 },
      })
    }
    assert.ok(count <= 100, `50 unit toggles emitted ${count} notifications (expected linear <= 100)`)
  } finally {
    for (const d of disposers.splice(0)) d()
  }
})
