import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import * as quoteCore from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import * as rulesCore from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { apply as applyHost, HOME_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'

test('Gap 1: parsePersonDaysInputToHundredths accepts 0..100,000 days with up to 2 decimals and rejects negative/3-decimal/overflow', () => {
  const parsePd = (quoteCore as any).parsePersonDaysInputToHundredths
  assert.equal(typeof parsePd, 'function', 'quote-core must export parsePersonDaysInputToHundredths')

  assert.deepEqual(parsePd('12.5'), { ok: true, value: 1250 })
  assert.deepEqual(parsePd('0.01'), { ok: true, value: 1 })
  assert.deepEqual(parsePd('0'), { ok: true, value: 0 })
  assert.deepEqual(parsePd('0.00'), { ok: true, value: 0 })
  assert.deepEqual(parsePd('1,200.25'), { ok: true, value: 120025 })
  assert.deepEqual(parsePd('1600'), { ok: true, value: 160000 })

  for (const bad of ['', '-50', '-0.5', '12.345', '1e3', '100000.01', 'abc']) {
    const res = parsePd(bad)
    assert.equal(res.ok, false, `expected ${JSON.stringify(bad)} to be rejected`)
  }

  const fmtPct = (quoteCore as any).formatBpsAsPercentInput
  assert.equal(typeof fmtPct, 'function', 'quote-core must export formatBpsAsPercentInput')
  assert.equal(fmtPct(6000), '60')
  assert.equal(fmtPct(6250), '62.5')
  assert.equal(fmtPct(1225), '12.25')
})

test('Gap 1: Rule 3 emits closing-soon-deadline alert even when overdue receivables are zero', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-closing-soon-'))
  try {
    mkdirSync(join(dir, '销售'), { recursive: true })
    writeFileSync(join(dir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,1000000\n', 'utf8')
    writeFileSync(
      join(dir, '销售', '商机表.csv'),
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n'
      + 'OPP-SOON,华北升级项目,华北能源,王芳,2000000,已中标待签约,2026-12-19,是,是,走盖章,,临期\n',
      'utf8',
    )
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18' })
    assert.equal(snap.crossBrief.closingSoonDeals.length, 1)
    const alert = snap.crossBrief.priorityAlerts.find((a: any) => a.id === 'closing-soon-deadline')
    assert.ok(alert, 'expected closing-soon-deadline alert when no receivables are overdue')
    assert.equal(alert.severity, 'warning')
    assert.match(alert.eyebrow, /OPP-SOON/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Gap 2: workspaceBinding never escalates non-生意管家 dataDir to parent and blocks unsafe system roots', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'deals-ws-bound-'))
  const directDir = join(parent, 'deals-custom')
  const namedDir = join(parent, '生意管家')
  try {
    for (const dir of [directDir, namedDir]) {
      mkdirSync(join(dir, '销售'), { recursive: true })
      writeFileSync(join(dir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,1000000\n', 'utf8')
    }
    const callSnapshot = async (dataDir: string) => {
      const routes = new Map<string, any>()
      applyHost({
        effect: (fn: any) => fn(),
        webServer: { register: (opts: any) => { routes.set(opts.path, opts); return () => {} } },
      }, { dataDir })
      const res = await routes.get(HOME_PATH).resource(
        new Request('http://127.0.0.1/deals-butler/snapshot?asOf=2026-12-18'),
        { principal: { kind: 'owner' } },
      )
      return await res.json() as any
    }

    const directPayload = await callSnapshot(directDir)
    assert.equal(directPayload.ok, true)
    assert.equal(directPayload.workspaceBinding.expectedWorkspaceDir, directDir, 'non-生意管家 folder must stay scoped to itself')
    assert.equal(directPayload.workspaceBinding.autoCreateAllowed, true)

    const namedPayload = await callSnapshot(namedDir)
    assert.equal(namedPayload.ok, true)
    assert.equal(namedPayload.workspaceBinding.expectedWorkspaceDir, parent, '生意管家 folder binds to its containing workspace')
    assert.equal(namedPayload.workspaceBinding.autoCreateAllowed, true)

    const dataDirMod = await import('../../packages/dsh-deals-butler/src/engine/data-dir.ts')
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir('/').autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir(homedir()).autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir(join(homedir(), '生意管家')).autoCreateAllowed, false)
    // P1-1: POSIX temp roots and symlinks to `/` or `$HOME` must also be blocked
    const { realpathSync, symlinkSync } = await import('node:fs')
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir('/tmp').autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir('/tmp/生意管家').autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir('/var/tmp').autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir(realpathSync(tmpdir())).autoCreateAllowed, false)
    const symHome = join(parent, 'sym-home')
    symlinkSync(homedir(), symHome)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir(symHome).autoCreateAllowed, false)
    assert.equal(dataDirMod.resolveExpectedWorkspaceDir(join(symHome, '生意管家')).autoCreateAllowed, false)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('Gap 4: buildIncrementalRulesExport preserves custom stageProbabilitiesBps, risk, and other quote fields with zero warnings', async () => {
  const buildInc = (rulesCore as any).buildIncrementalRulesExport
  assert.equal(typeof buildInc, 'function', 'rules-core must export buildIncrementalRulesExport')

  const existing = {
    stageProbabilitiesBps: { 商务谈判: 7500, 方案报价: 4500 },
    highConfidenceMinBps: 6250,
    risk: { stagnationDays: 30 },
    quote: {
      floorMarginBps: 1250,
      targetMarginBps: 1950,
      maxStandardWarrantyYears: 3,
      fundingDaysAlert: 90,
    },
  }
  const exported = buildInc(existing, {
    highConfidenceMinBps: 6500,
    quote: { floorMarginBps: 1300, targetMarginBps: 2000 },
  })
  assert.deepEqual(exported.stageProbabilitiesBps, { 商务谈判: 7500, 方案报价: 4500 })
  assert.deepEqual(exported.risk, { stagnationDays: 30 })
  assert.equal(exported.quote.maxStandardWarrantyYears, 3)
  assert.equal(exported.quote.fundingDaysAlert, 90)
  assert.equal(exported.highConfidenceMinBps, 6500)
  assert.equal(exported.quote.floorMarginBps, 1300)
  assert.equal(exported.quote.targetMarginBps, 2000)

  const roundtrip = rulesCore.mergeRules(exported)
  assert.deepEqual(roundtrip.warnings, [])
  assert.equal(roundtrip.rules.risk.stagnationDays, 30)
  assert.equal(roundtrip.rules.quote.maxStandardWarrantyYears, 3)

  // P1-4: out-of-range base and edit bps values must be stripped so roundtrip has zero warnings
  const clamped = buildInc(
    { highConfidenceMinBps: 99999, quote: { floorMarginBps: -10, targetMarginBps: 1800 } },
    { highConfidenceMinBps: -50, quote: { floorMarginBps: 20000 } },
  )
  assert.equal('highConfidenceMinBps' in clamped, false)
  assert.equal('floorMarginBps' in (clamped.quote ?? {}), false)
  assert.equal(clamped.quote?.targetMarginBps, 1800)
  assert.deepEqual(rulesCore.mergeRules(clamped).warnings, [])
})
