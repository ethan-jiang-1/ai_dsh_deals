import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { loadHybridIntakeConfig } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { isDealCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { computeQuoteAdjusterDeltaBig } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { runScan } from '../../packages/dsh-deals-butler/src/engine/scan.ts'
import { captureSnapshot, listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'

function withTempDir(fn: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'deals-boundary-integrity-'))
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => rmSync(dir, { recursive: true, force: true }))
}

describe('Wave 1 left-side boundary integrity contracts', () => {
  it('snapshot listSnapshots rejects unsupported or missing format versions', async () => {
    await withTempDir(async (dir) => {
      mkdirSync(join(dir, '快照'), { recursive: true })
      writeFileSync(
        join(dir, '快照', '2026-12-01.json'),
        JSON.stringify({ capturedAt: '2026-12-01', opportunities: { 'OPP-1': { amountCents: 100, stage: '线索' } } }),
      )
      writeFileSync(
        join(dir, '快照', '2026-12-02.json'),
        JSON.stringify({ format: 2, capturedAt: '2026-12-02', opportunities: { 'OPP-1': { amountCents: 100, stage: '线索' } } }),
      )
      writeFileSync(
        join(dir, '快照', '2026-12-03.json'),
        JSON.stringify({ format: 1, capturedAt: '2026-12-03', opportunities: { 'OPP-1': { amountCents: 100, stage: '线索' } } }),
      )

      const res = await listSnapshots(dir)
      assert.equal(res.snapshots.length, 1, 'only format === 1 snapshot should be accepted')
      assert.equal(res.snapshots[0]?.capturedAt, '2026-12-03')
      assert.equal(res.skipped.length, 2, 'missing and unsupported format snapshots must be reported as skipped')
      assert.ok(res.skipped.every((item) => item.reason.includes('format')), `unexpected reasons: ${JSON.stringify(res.skipped)}`)
    })
  })

  it('snapshot captureSnapshot publishes atomically without leftover temp files and preserves non-overwrite', async () => {
    await withTempDir(async (dir) => {
      mkdirSync(join(dir, '销售'), { recursive: true })
      writeFileSync(
        join(dir, '销售', '商机表.csv'),
        '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-1,测试项目,客户A,100000,商务谈判,2026-12-30,是,是\n',
      )

      const first = await captureSnapshot(dir, '2026-12-10')
      assert.equal(first.status, 'written')
      assert.equal(first.count, 1)

      const filesAfterWrite = readdirSync(join(dir, '快照'))
      assert.deepEqual(filesAfterWrite, ['2026-12-10.json'], 'atomic publish must not leave temp files')

      const second = await captureSnapshot(dir, '2026-12-10')
      assert.equal(second.status, 'exists')
      assert.equal(second.count, 1)
    })
  })

  it('loadHybridIntakeConfig & runScan surface malformed or symlink-escaped 数据源映射.json instead of silently swallowing', async () => {
    await withTempDir(async (dir) => {
      writeFileSync(join(dir, '数据源映射.json'), '{ broken json')
      const loaded = await loadHybridIntakeConfig(dir)
      assert.equal(loaded.mapping, null)
      assert.ok(loaded.skipped, 'malformed 数据源映射.json must return a skipped diagnostic')
      assert.equal(loaded.skipped?.file, '数据源映射.json')

      const scan = await runScan(dir, { asOf: '2026-12-26' })
      const mappingSkip = scan.filesSkipped.find((s: { file?: string }) => s.file === '数据源映射.json')
      assert.ok(mappingSkip, `runScan must report malformed 数据源映射.json in filesSkipped, got: ${JSON.stringify(scan.filesSkipped)}`)
    })

    await withTempDir(async (dir) => {
      const outside = mkdtempSync(join(tmpdir(), 'deals-outside-map-'))
      try {
        const outsideFile = join(outside, 'escape.json')
        writeFileSync(outsideFile, '{}')
        symlinkSync(outsideFile, join(dir, '数据源映射.json'))
        const loaded = await loadHybridIntakeConfig(dir)
        assert.equal(loaded.mapping, null)
        assert.ok(loaded.skipped?.reason.includes('符号链接'), `expected symlink rejection diagnostic, got: ${JSON.stringify(loaded.skipped)}`)
      } finally {
        rmSync(outside, { recursive: true, force: true })
      }
    })
  })

  it('isDealCanvasMeta rejects array summary and missing required DealCanvasMeta contract fields', () => {
    const minimalBroken = {
      schemaVersion: 2,
      kind: 'deal-canvas',
      dealId: 'D-1',
      title: 'Test',
      archetypeId: 'fixed-delivery',
      verdict: '能接',
      confidence: '已证实',
      summary: [],
      truncated: { unknowns: 0, evidence: 0, input: true },
    }
    assert.equal(isDealCanvasMeta(minimalBroken), false, 'array summary and missing fields must fail isDealCanvasMeta')

    const missingContractFields = {
      schemaVersion: 2,
      kind: 'deal-canvas',
      dealId: 'D-1',
      title: 'Test',
      archetypeId: 'fixed-delivery',
      verdict: '能接',
      confidence: '已证实',
      summary: { revExVatCents: 100 },
      truncated: { unknowns: 0, evidence: 0, input: true },
    }
    assert.equal(isDealCanvasMeta(missingContractFields), false, 'missing callId/customer/asOf/unknowns/evidenceRefs/summary fields must fail')

    const validDegraded = {
      schemaVersion: 2,
      kind: 'deal-canvas',
      callId: 'call-1',
      dealId: 'D-1',
      title: 'Test',
      customer: 'Acme',
      asOf: '2026-12-26',
      archetypeId: 'fixed-delivery',
      verdict: '能接',
      confidence: '已证实',
      ledgerSignature: '0123456789abcdef',
      dataDir: '生意管家',
      evidenceRouteCompatible: true,
      anchorType: 'quote',
      anchorId: 'Q-1',
      anchorLabel: 'Q-1',
      summary: {
        revExVatCents: 100_000,
        netProfitCents: 20_000,
        peakCashOutCents: 30_000,
        primaryUnit: 'bps',
        primaryDirection: 'higher-better',
        primaryValueBps: 2000,
        primaryValueTenthsMonth: null,
        floorVal: 1200,
        targetVal: 1800,
        uncertainUpperBoundOnly: false,
        clauseCount: 0,
      },
      unknowns: [],
      evidenceRefs: [],
      truncated: { unknowns: 0, evidence: 0, input: true },
    }
    assert.equal(isDealCanvasMeta(validDegraded), true, 'fully valid degraded DealCanvasMeta must pass')
  })

  it('computeQuoteAdjusterDeltaBig rejects adjusters missing string id or label', () => {
    const res = computeQuoteAdjusterDeltaBig(
      [
        { kind: 'cost', basis: 'fixedCents', fixedCents: 5000 } as never,
        { id: '', label: '空ID', kind: 'cost', basis: 'fixedCents', fixedCents: 5000 } as never,
        { id: 'adj-ok', label: '合理加项', kind: 'cost', basis: 'fixedCents', fixedCents: 1000, enabled: true },
      ],
      { revExVatCents: 100_000n, quoteGrossCents: 109_000n, directCostCents: 40_000n },
    )
    assert.equal(res.items.length, 1, 'adjusters without non-empty string id/label must be ignored')
    assert.equal(res.items[0]?.id, 'adj-ok')
    assert.equal(res.totalAdjusterCostCents, 1000n)
  })

  it('loadL1Sources ignores prototype-pollution keys in frontmatter safely', async () => {
    await withTempDir(async (dir) => {
      mkdirSync(join(dir, '原始资料', 'L1'), { recursive: true })
      writeFileSync(
        join(dir, '原始资料', 'L1', '2026-12-10-客户A-纪要.md'),
        [
          '---',
          '__proto__: polluted',
          'constructor: bad',
          'prototype: bad',
          'source: meeting',
          'date: 2026-12-10',
          'opportunityId: OPP-1',
          '---',
          '客户确认技术方案，提及竞品报价较低。',
        ].join('\n'),
      )
      const opportunities = {
        status: 'read',
        rows: [{ fields: { id: 'OPP-1', name: '项目A', customer: '客户A' } }],
      }
      const res = await loadL1Sources(dir, { opportunities })
      assert.equal(({} as Record<string, unknown>).polluted, undefined)
      assert.equal(res.interactions.length, 1)
      assert.equal(res.signals.length, 1)
    })
  })

  it('runHealth surfaces malformed 数据源映射.json in sources.skipped', async () => {
    await withTempDir(async (dir) => {
      writeFileSync(join(dir, '数据源映射.json'), '{ malformed')
      const health = await runHealth(dir, { asOf: '2026-12-26' })
      assert.ok(
        health.sources.skipped.some((s: { file: string }) => s.file === '数据源映射.json'),
        `runHealth must surface malformed 数据源映射.json in sources.skipped, got: ${JSON.stringify(health.sources.skipped)}`,
      )
    })
  })
})
