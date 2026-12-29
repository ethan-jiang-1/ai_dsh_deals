/**
 * Durable known-bug regressions from the 2026-12-27 hunt (BUG-457..513).
 *
 * Each case asserts the *expected* contract. While the active bug exists the
 * assertion fails and `knownBug()` reports XFAIL; the moment the product is
 * fixed the assertion passes and knownBug throws XPASS to force promotion.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseInteger, parseMoneyToCents, parsePercentToBps } from '../../packages/dsh-deals-butler/src/engine/money.ts'
import { normalizeAsOf } from '../../packages/dsh-deals-butler/src/engine/dates.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { readSourceFile } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { computeWorkflowWaves } from '../../packages/dsh-deals-butler/src/engine/workflow/waves.ts'
import { runHostDeterministicOperator } from '../../packages/dsh-deals-butler/src/engine/workflow/runtime.ts'
import type { WorkflowStepSpec } from '../../packages/dsh-deals-butler/src/engine/workflow/contract.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadRemoteCache } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'
import { loadArchetypeBlueprints, loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { knownBug } from '../helpers/xfail.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const AS_OF = '2026-12-17'

function tempDataDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

function writeText(root: string, rel: string, content: string): void {
  const abs = join(root, rel)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}

test('BUG-492: lax money, percent and integer grouping is rejected', () => {
  for (const raw of ['1,2,3', '1 2 3', '1\n000', '12,34', '1 000.5']) {
    const parsed = parseMoneyToCents(raw)
    assert.equal(
      parsed.ok,
      false,
      `BUG-492 lax numeric grouping was accepted for money ${JSON.stringify(raw)}: ${JSON.stringify(parsed)}`,
    )
  }
  for (const raw of ['9 5%', '12,34%', '1,2,3%', '1 2%']) {
    const parsed = parsePercentToBps(raw)
    assert.equal(
      parsed.ok,
      false,
      `BUG-492 lax numeric grouping was accepted for percent ${JSON.stringify(raw)}: ${JSON.stringify(parsed)}`,
    )
  }
  assert.equal(parseInteger('1 2').ok, false, 'BUG-492 lax numeric grouping was accepted for integer "1 2"')
})

test('BUG-494: empty asOf is an argument error, not today', () => {
  assert.throws(
    () => normalizeAsOf(''),
    Error,
    'BUG-494 empty asOf accepted and silently replaced with today instead of being an argument error',
  )
  assert.equal(typeof normalizeAsOf(undefined), 'string', 'omitted asOf must still default to today')
})

test('BUG-500: ledgerSignature covers evidence below depth 6', async () => {
  const root = tempDataDir('deals-known-bug-500-')
  try {
    const rel = '原始资料/a/b/c/d/e/f/g/deep-evidence.md'
    writeText(root, rel, '第一版：竞品报价 100 万，客户要求降价 30%。\n')
    const before = computeLedgerSignature(root, { asOf: AS_OF })
    const source = await readSourceFile(root, rel)
    assert.equal(source.ok, true, 'BUG-500 fixture: the deep evidence file must be readable by readSourceFile')
    writeText(root, rel, '第二版：竞品报价 88 万，客户已接受。\n')
    const after = computeLedgerSignature(root, { asOf: AS_OF })
    assert.notEqual(after, before, 'BUG-500 deep evidence edit left ledgerSignature unchanged')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-501: ledgerSignature covers evidence beyond the 100-file cap', async () => {
  const root = tempDataDir('deals-known-bug-501-')
  try {
    const dirRel = '原始资料/批量证据'
    for (let i = 0; i < 110; i += 1) {
      writeText(root, `${dirRel}/e${String(i).padStart(3, '0')}.md`, `证据版本 1，编号 ${i}\n`)
    }
    const target = `${dirRel}/e109.md`
    const before = computeLedgerSignature(root, { asOf: AS_OF })
    const source = await readSourceFile(root, target)
    assert.equal(source.ok, true, 'BUG-501 fixture: the 110th evidence file must be readable by readSourceFile')
    writeText(root, target, '证据版本 2，编号 109（目标）\n')
    const after = computeLedgerSignature(root, { asOf: AS_OF })
    assert.notEqual(after, before, 'BUG-501 evidence beyond the 100-file cap left ledgerSignature unchanged')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-503: duplicate stepId is reported as duplicate, not accepted or called a cycle', async () => {
  const simpleDuplicate = [
    { stepId: 'a', dependsOn: [] },
    { stepId: 'a', dependsOn: [] },
  ] as unknown as WorkflowStepSpec[]
  const simple = computeWorkflowWaves(simpleDuplicate)
  assert.equal(simple.ok, false, 'BUG-503 duplicate stepId was not reported for a simple graph')
  assert.ok(
    simple.issues.some((issue) => /duplicate stepId/i.test(issue.message)),
    `BUG-503 duplicate stepId must be reported as duplicate, got: ${simple.issues.map((issue) => issue.message).join(' | ')}`,
  )

  const chainDuplicate = [
    { stepId: 'a', dependsOn: [] },
    { stepId: 'b', dependsOn: ['a'] },
    { stepId: 'c', dependsOn: ['b'] },
    { stepId: 'a', dependsOn: [] },
  ] as unknown as WorkflowStepSpec[]
  const chain = computeWorkflowWaves(chainDuplicate)
  assert.equal(chain.ok, false, 'BUG-503 duplicate stepId was not reported for a dependent graph')
  assert.ok(
    chain.issues.some((issue) => /duplicate stepId/i.test(issue.message)),
    `BUG-503 duplicate stepId must be reported as duplicate, not as a cycle: ${chain.issues.map((issue) => issue.message).join(' | ')}`,
  )
})

test('BUG-491: standard remote ledger is not rescaled by data-source mapping', async () => {
  const root = tempDataDir('deals-known-bug-491-')
  try {
    const header = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口'
    const row = 'OPP-1,测试单,客户甲,120,商务谈判,2026-12-31,是,是'
    writeText(root, '销售/商机表.csv', `${header}\n${row}\n`)
    writeText(root, '缓存/L0/商机表.csv', `${header}\n${row}\n`)

    const mkField = (label: string, col: string | null) => ({
      canonicalField: label,
      canonicalLabel: label,
      required: true,
      sourceColumn: col,
      status: col ? 'mapped' : 'unmapped',
      degradeBehavior: 'degrade-to-unknown',
    })
    const mapping = {
      schemaVersion: 1,
      sourceId: 's',
      sourceLabel: 's',
      targetTable: '销售/商机表',
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      unmappedBehavior: 'degrade-to-unknown',
      fields: {
        id: mkField('id', '商机ID'),
        name: mkField('name', '商机名称'),
        customer: mkField('customer', '客户'),
        amount: mkField('amount', '金额'),
        stage: mkField('stage', '阶段'),
        budgetSeen: mkField('budgetSeen', null),
        decisionMakerSeen: mkField('decisionMakerSeen', null),
      },
      stageMap: {},
    }
    writeText(root, '数据源映射.json', JSON.stringify(mapping))

    const local = await loadTable(root, 'opportunities')
    assert.equal(local.status, 'read', 'BUG-491 fixture: the local standard opportunity table must load')
    assert.notEqual(local.mappingApplied, true, 'BUG-491 fixture: mapping must not apply to a complete standard table')

    const remote = await loadRemoteCache(root, {
      asOf: AS_OF,
      localOpportunities: [{ opportunityId: 'OPP-1', amountCents: 12000, stage: '商务谈判', name: '测试单' }],
    })
    assert.equal(
      remote.conflicts.length,
      0,
      `BUG-491 standard remote ledger was rescaled by the data-source mapping: ${JSON.stringify(
        remote.conflicts.map((conflict) => ({
          dealId: conflict.dealId,
          localCents: conflict.localSource.amountCents,
          remoteCents: conflict.remoteSource.amountCents,
          deltaCents: conflict.deltaCents,
        })),
      )}`,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-498: host moq-stress-sweep enforces the Layer 1 floor', async () => {
  const root = tempDataDir('deals-known-bug-498-')
  try {
    cpSync(DEMO_DIR, root, { recursive: true })
    writeText(
      root,
      '定制叠加/archetypes/05-milestone-mfg/economics.override.json',
      JSON.stringify({ schemaVersion: 1, thresholds: { floorMarginBps: 9000, targetMarginBps: 9500 } }, null, 2),
    )
    const loaded = await loadArchetypeBlueprints(root)
    const blueprint = loaded.blueprints.find((item) => item.id === 'milestone-mfg')
    assert.ok(blueprint, 'BUG-498 fixture: the milestone-mfg blueprint must load from the overridden dataDir')
    const sampleDeal = loadLayer0ExampleDeals('milestone-mfg')[0]?.sampleDeal
    assert.ok(sampleDeal, 'BUG-498 fixture: the milestone-mfg sample deal must exist')
    assert.equal(blueprint.thresholds.floorMarginBps, 9000, 'BUG-498 fixture: the Layer 1 floor override must load')

    const canonical = evaluateDealWithBlueprint(sampleDeal, blueprint).result
    assert.equal(canonical.verdict, '不能接', 'BUG-498 fixture: the canonical evaluator must enforce the 9000 bps floor')
    const host = runHostDeterministicOperator('moq-stress-sweep', {
      dealInput: sampleDeal,
      blueprint,
      // P1 #7: caller explicitly omitting thresholds inherits Layer 1 floor=9000; explicit 1500/2400 overrides it.
      explicitThresholdKeys: new Set<string>(),
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.equal(
      host.verdict,
      canonical.verdict,
      `BUG-498 host moq-stress-sweep ignored the Layer 1 floor: canonical=${canonical.verdict} host=${host.verdict}`,
    )
    for (const [label, explicitThresholdKeys] of [
      ['empty explicit set', new Set<string>()],
      ['partial explicit set with valid target >= floor', new Set<string>(['targetMarginBps'])],
    ] as const) {
      const nextDeal = label.includes('partial')
        ? { ...sampleDeal, milestoneMfg: { ...sampleDeal.milestoneMfg!, targetMarginBps: 9500 } }
        : sampleDeal
      const res = runHostDeterministicOperator('moq-stress-sweep', {
        dealInput: nextDeal,
        blueprint,
        explicitThresholdKeys,
        stepOutputs: {},
        gateReceipts: [],
        stepStatuses: {},
      })
      assert.equal(
        res.verdict,
        canonical.verdict,
        `BUG-498 ${label} must still enforce the Layer 1 floor: canonical=${canonical.verdict} host=${res.verdict}`,
      )
    }
    assert.throws(
      () => runHostDeterministicOperator('moq-stress-sweep', {
        dealInput: sampleDeal,
        blueprint,
        explicitThresholdKeys: new Set<string>(['targetMarginBps']),
        stepOutputs: {},
        gateReceipts: [],
        stepStatuses: {},
      }),
      /threshold invariant failed/,
      'P0 #6: mixing Layer 1 floor=9000 with explicit target=2400 must fail loud',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
