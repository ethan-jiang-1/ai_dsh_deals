import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  OVERRIDE_HISTORY_LIMIT,
  getArchetypeOverrideHistory,
  resetArchetypeOverride,
  saveArchetypeOverride,
} from '../../packages/dsh-deals-butler/src/engine/archetype-override-store.ts'
import { buildArchetypeProjection, loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_SRC = join(REPO_ROOT, 'deals-workspace', '生意管家')

function makeTempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'deals-ov-store-'))
  cpSync(DEMO_SRC, dir, { recursive: true })
  return dir
}

test('archetype-override-store saves atomically, updates blueprints & ledgerSignature, maintains bounded history, undoes and resets cleanly', async () => {
  const dataDir = makeTempDataDir()
  try {
    const baseSig = computeLedgerSignature(dataDir, { asOf: '2026-12-24' })

    const save1 = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      economics: { thresholds: { floorMarginBps: 1800 } },
      experience: { disabledClauses: ['mfg.yieldStandard'] },
      workflows: {
        workflowOverrides: {
          'wf-mfg-moq-tooling-audit': {
            stepOverrides: {
              'moq-tooling-audit': {
                checkOverrides: {
                  'mfg-moq-exit-nre': { onFail: 'escalate-boss' },
                },
              },
            },
          },
        },
      },
    })
    assert.equal(save1.ok, true, JSON.stringify(save1))

    // Layer 1 load picks up all saved files with zero warnings and .history/ is ignored
    const loaded1 = await loadArchetypeBlueprints(dataDir)
    assert.equal(loaded1.warnings.length, 0, `unexpected warnings: ${loaded1.warnings.join('; ')}`)
    const mfg1 = loaded1.blueprints.find((b) => b.id === 'milestone-mfg')!
    assert.equal(mfg1.thresholds.floorMarginBps, 1800)
    assert.ok(mfg1.disabledClauseIds.includes('mfg.yieldStandard'))
    const wf1 = loaded1.workflows.find((w) => w.id === 'wf-mfg-moq-tooling-audit')!
    const moqStep = wf1.v2!.steps.find((s) => s.stepId === 'moq-tooling-audit')!
    assert.equal(moqStep.exitGate.checks.find((c) => c.id === 'mfg-moq-exit-nre')?.onFail, 'escalate-boss')
    assert.notEqual(computeLedgerSignature(dataDir, { asOf: '2026-12-24' }), baseSig)

    // Save a second time so undo restores save1
    const save2 = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      economics: { thresholds: { floorMarginBps: 2100 } },
    })
    assert.equal(save2.ok, true)
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'milestone-mfg')!.thresholds.floorMarginBps, 2100)

    const hist = await getArchetypeOverrideHistory(dataDir)
    assert.equal(hist['milestone-mfg']?.hasOverrides, true)
    assert.equal(hist['milestone-mfg']?.canUndo, true)

    // Undo restores save1 (floorMarginBps=1800)
    const undoRes = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'undo' })
    assert.equal(undoRes.ok, true)
    const afterUndo = await loadArchetypeBlueprints(dataDir)
    assert.equal(afterUndo.blueprints.find((b) => b.id === 'milestone-mfg')!.thresholds.floorMarginBps, 1800)

    // Reset restores factory defaults and backs up prior state so reset itself can be undone
    const resetRes = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'reset' })
    assert.equal(resetRes.ok, true)
    const afterReset = await loadArchetypeBlueprints(dataDir)
    const mfgDefault = afterReset.blueprints.find((b) => b.id === 'milestone-mfg')!
    assert.equal(mfgDefault.thresholds.floorMarginBps, mfgDefault.defaultThresholds.floorMarginBps)

    const undoResetRes = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'undo' })
    assert.equal(undoResetRes.ok, true)
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'milestone-mfg')!.thresholds.floorMarginBps, 1800)

    // History stays strictly bounded to OVERRIDE_HISTORY_LIMIT
    for (let i = 0; i < OVERRIDE_HISTORY_LIMIT + 4; i += 1) {
      await saveArchetypeOverride(dataDir, {
        archetypeId: 'milestone-mfg',
        economics: { thresholds: { floorMarginBps: 1500 + i * 50 } },
      })
    }
    const histDir = join(dataDir, '定制叠加', '.history', '05-milestone-mfg')
    assert.ok(existsSync(histDir))
    const snaps = readdirSync(histDir).filter((f) => f.endsWith('.json'))
    assert.ok(snaps.length <= OVERRIDE_HISTORY_LIMIT, `expected <= ${OVERRIDE_HISTORY_LIMIT} backups, got ${snaps.length}`)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('archetype-override-store fails closed on unknown archetypes, symlink escapes, out-of-range thresholds, and invariant lock relaxation', async () => {
  const dataDir = makeTempDataDir()
  const outsideDir = mkdtempSync(join(tmpdir(), 'deals-ov-outside-'))
  try {
    // 1. Unknown archetype / traversal
    const badArch = await saveArchetypeOverride(dataDir, {
      archetypeId: '../etc/passwd',
      economics: { thresholds: { floorMarginBps: 1500 } },
    })
    assert.equal(badArch.ok, false)

    // 2. Out-of-range threshold
    const badRange = await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      economics: { thresholds: { floorNetMarginBps: 99999 } },
    })
    assert.equal(badRange.ok, false)

    // 3. Unknown workflow / attempting to weaken invariant lock MUST be rejected
    const relaxInvariant = await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: {
        workflowOverrides: {
          'wf-trade-compliance-cashflow-audit': {
            stepOverrides: {
              'evidence-collect': {
                checkOverrides: {
                  'epc-ev-exit-rebate-verified': { enabled: false },
                },
              },
            },
          },
        },
      },
    })
    assert.equal(relaxInvariant.ok, false, 'weakening an invariant lock must be rejected fail-closed')
    assert.equal(existsSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'workflows.override.json')), false)

    // 4. Symlink escape at 定制叠加/archetypes/<slug>
    const slugParent = join(dataDir, '定制叠加', 'archetypes')
    mkdirSync(slugParent, { recursive: true })
    symlinkSync(outsideDir, join(slugParent, '02-trade-epc'))
    const symSave = await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      economics: { thresholds: { floorNetMarginBps: 950 } },
    })
    assert.equal(symSave.ok, false, 'symlinked archetype override dir must be rejected')
    assert.equal(readdirSync(outsideDir).length, 0, 'nothing may be written outside dataDir')

    // 5. Rejects unknown extra properties / script injection fields
    const badClause = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      experience: {
        customClauses: [{ id: 'bad', label: 'bad', severity: 'invalid', when: { op: 'eval', metric: 'x', value: 1 }, negotiationScript: 'x' }],
      },
    })
    assert.equal(badClause.ok, false)
    assert.equal(readFileSync(join(dataDir, '规则.json'), 'utf8').length > 0, true, 'business/legacy files untouched')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(outsideDir, { recursive: true, force: true })
  }
})

test('Wave 5 review P1-3/P2-8/P2-9/P2-10: surgical merge preserves Layer-1 fields, fails closed on deep proto/floor>target/cross-arch/symlinks/invalid mode/tampered undo/concurrency', async () => {
  const dataDir = makeTempDataDir()
  const outsideDir = mkdtempSync(join(tmpdir(), 'deals-ov-outside2-'))
  try {
    const mfgDir = join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg')
    mkdirSync(mfgDir, { recursive: true })
    // Seed existing Layer 1 economics costAdjusters, experience customClauses, and workflows humanApprovalBeforeStart
    writeFileSync(join(mfgDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'milestone-mfg',
      thresholds: { scrapAlertBps: 250 },
      costAdjusters: [{ id: 'mfg.extraPack', label: '包装费', kind: 'cost', basis: 'fixedCents', fixedCents: 500000, enabled: true }],
    }, null, 2))
    writeFileSync(join(mfgDir, 'experience.override.json'), JSON.stringify({
      archetypeId: 'milestone-mfg',
      customClauses: [{
        id: 'mfg.customGuard',
        label: '定制模具款',
        severity: 'warn',
        when: { metric: 'marginBps', op: 'lt', value: 2500 },
        negotiationScript: '先收模具全款',
        enabled: true,
      }],
    }, null, 2))
    writeFileSync(join(mfgDir, 'workflows.override.json'), JSON.stringify({
      archetypeId: 'milestone-mfg',
      workflowOverrides: {
        'wf-mfg-moq-tooling-audit': {
          humanApprovalBeforeStart: true,
        },
      },
    }, null, 2))

    // P1-3: Partial save from Studio preserves costAdjusters, customClauses, and humanApprovalBeforeStart
    const mergedSave = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      economics: { thresholds: { floorMarginBps: 1900 } },
      experience: { disabledClauses: ['mfg.yieldStandard'] },
      workflows: {
        workflowOverrides: {
          'wf-mfg-moq-tooling-audit': {
            stepOverrides: {
              'moq-tooling-audit': {
                checkOverrides: {
                  'mfg-moq-exit-nre': { onFail: 'escalate-boss' },
                },
              },
            },
          },
        },
      },
    })
    assert.equal(mergedSave.ok, true, JSON.stringify(mergedSave))
    const econAfter = JSON.parse(readFileSync(join(mfgDir, 'economics.override.json'), 'utf8'))
    assert.equal(econAfter.thresholds.scrapAlertBps, 250)
    assert.equal(econAfter.thresholds.floorMarginBps, 1900)
    assert.equal(econAfter.costAdjusters?.length, 1, 'existing Layer-1 costAdjusters must be preserved')
    const expAfter = JSON.parse(readFileSync(join(mfgDir, 'experience.override.json'), 'utf8'))
    assert.equal(expAfter.customClauses?.length, 1, 'existing Layer-1 customClauses must be preserved')
    assert.deepEqual(expAfter.disabledClauses, ['mfg.yieldStandard'])
    const wfAfter = JSON.parse(readFileSync(join(mfgDir, 'workflows.override.json'), 'utf8'))
    assert.equal(wfAfter.workflowOverrides['wf-mfg-moq-tooling-audit'].humanApprovalBeforeStart, true)

    // Reverting policy check back to default prunes checkOverride/stepOverrides cleanly
    const revertPol = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: {
        workflowOverrides: {
          'wf-mfg-moq-tooling-audit': {
            stepOverrides: {
              'moq-tooling-audit': {
                checkOverrides: {
                  'mfg-moq-exit-nre': { onFail: 'downgrade-unverified' },
                },
              },
            },
          },
        },
      },
    })
    assert.equal(revertPol.ok, true)
    const wfPruned = JSON.parse(readFileSync(join(mfgDir, 'workflows.override.json'), 'utf8'))
    assert.equal(wfPruned.workflowOverrides['wf-mfg-moq-tooling-audit'].stepOverrides, undefined)
    assert.equal(wfPruned.workflowOverrides['wf-mfg-moq-tooling-audit'].humanApprovalBeforeStart, true)

    // P2-8: __proto__ nested past depth 10 fails closed
    let deep: Record<string, unknown> = JSON.parse('{"__proto__":{"polluted":true}}')
    for (let d = 0; d < 12; d += 1) deep = { nested: deep }
    const deepRes = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      economics: deep,
    })
    assert.equal(deepRes.ok, false)
    assert.equal(deepRes.code, 'INVALID_PAYLOAD')

    // P2-9: floor > target, payback target > max, cross-archetype workflow, evilKey, unknown stepId, enabled=false, core detach
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      economics: { thresholds: { floorMarginBps: 5000 } },
    })).ok, false, 'floorMarginBps > targetMarginBps must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'recurring-saas',
      economics: { thresholds: { targetPaybackMonthsTenths: 200, maxPaybackMonthsTenths: 100 } },
    })).ok, false, 'targetPayback > maxPayback must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: { workflowOverrides: { 'wf-fixed-delivery-sow-audit': { humanApprovalBeforeStart: true } } },
    })).ok, false, 'cross-archetype workflow override must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: { workflowOverrides: { 'wf-trade-compliance-cashflow-audit': { evilKey: 123 } } },
    })).ok, false, 'unknown key inside workflowOverrides must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: { workflowOverrides: { 'wf-trade-compliance-cashflow-audit': { stepOverrides: { 'no-such-step': { enabled: true } } } } },
    })).ok, false, 'unknown stepId inside stepOverrides must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: { workflowOverrides: { 'wf-trade-compliance-cashflow-audit': { enabled: false } } },
    })).ok, false, 'disabling v2 workflow must fail')
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'trade-epc',
      workflows: { detach: ['wf-trade-compliance-cashflow-audit'] },
    })).ok, false, 'detaching default v2 analyze-review workflow must fail')

    // P2-10: unknown mode rejected
    const badMode = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'oops' })
    assert.equal(badMode.ok, false)
    assert.equal(badMode.code, 'INVALID_MODE')

    // P2-10: concurrent saves do not lose intermediate snapshots
    const beforeHist = (await getArchetypeOverrideHistory(dataDir))['milestone-mfg']?.historyCount ?? 0
    const conc = await Promise.all([
      saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1600 } } }),
      saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1700 } } }),
      saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1800 } } }),
    ])
    assert.ok(conc.every((r) => r.ok))
    const afterHist = (await getArchetypeOverrideHistory(dataDir))['milestone-mfg']?.historyCount ?? 0
    assert.equal(afterHist, Math.min(OVERRIDE_HISTORY_LIMIT, beforeHist + 3))

    // P2-10: tampered history snapshot weakening invariant lock fails undo without mutating live file
    const histDir = join(dataDir, '定制叠加', '.history', '05-milestone-mfg')
    const liveBeforeTamper = readFileSync(join(mfgDir, 'workflows.override.json'), 'utf8')
    const tamperedName = `${String(Date.now() + 5000).padStart(13, '0')}-abcdef.json`
    writeFileSync(join(histDir, tamperedName), JSON.stringify({
      savedAt: new Date().toISOString(),
      reason: 'save',
      files: {
        'economics.override.json': null,
        'experience.override.json': null,
        'workflows.override.json': JSON.stringify({
          archetypeId: 'milestone-mfg',
          workflowOverrides: {
            'wf-mfg-moq-tooling-audit': {
              stepOverrides: { 'moq-tooling-audit': { checkOverrides: { 'mfg-moq-exit-verified': { enabled: false } } } },
            },
          },
        }),
      },
    }))
    const undoTampered = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'undo' })
    assert.equal(undoTampered.ok, false)
    assert.equal(undoTampered.code, 'CORRUPT_HISTORY')
    assert.equal(readFileSync(join(mfgDir, 'workflows.override.json'), 'utf8'), liveBeforeTamper)
    rmSync(join(histDir, tamperedName), { force: true })

    // P2-10: symlinked override file returns SYMLINK_REJECTED (not throw) on save AND reset
    const extTarget = join(outsideDir, 'ext.json')
    writeFileSync(extTarget, '{}')
    const tmDir = join(dataDir, '定制叠加', 'archetypes', '04-time-material')
    mkdirSync(tmDir, { recursive: true })
    symlinkSync(extTarget, join(tmDir, 'economics.override.json'))
    const symFileSave = await saveArchetypeOverride(dataDir, {
      archetypeId: 'time-material',
      economics: { thresholds: { floorMarginBps: 1500 } },
    })
    assert.equal(symFileSave.ok, false)
    assert.equal(symFileSave.code, 'SYMLINK_REJECTED')
    const symFileReset = await resetArchetypeOverride(dataDir, { archetypeId: 'time-material', mode: 'reset' })
    assert.equal(symFileReset.ok, false)
    assert.equal(symFileReset.code, 'SYMLINK_REJECTED')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(outsideDir, { recursive: true, force: true })
  }
})

test('BUG-358: projection overrideHistory ignores a symlinked slug just like the store history read', async () => {
  const dataDir = makeTempDataDir()
  const outsideDir = mkdtempSync(join(tmpdir(), 'deals-ov-symlink-history-'))
  try {
    writeFileSync(
      join(outsideDir, 'economics.override.json'),
      JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 900 } }),
    )
    const slugParent = join(dataDir, '定制叠加', 'archetypes')
    mkdirSync(slugParent, { recursive: true })
    symlinkSync(outsideDir, join(slugParent, '02-trade-epc'))

    const proj = await buildArchetypeProjection(dataDir)
    const item = proj.blueprints.find((b) => b.id === 'trade-epc')!
    const storeHistory = (await getArchetypeOverrideHistory(dataDir))['trade-epc']!
    assert.equal(storeHistory.hasOverrides, false, 'store must reject the symlinked slug')
    assert.equal(item.overrideHistory!.hasOverrides, storeHistory.hasOverrides, 'projection and store must agree on override history')
    assert.equal(item.overrideHistory!.hasOverrides, false)
    assert.ok(proj.warnings.some((w) => w.includes('符号链接')), 'loader must warn about the rejected symlink')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(outsideDir, { recursive: true, force: true })
  }
})

test('BUG-394: Layer1 workflows.override attach enforces the same applicability rule as Studio save', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'deals-ov-attach-applicable-'))
  try {
    const ovDir = join(dataDir, '定制叠加', 'archetypes', '06b-general-fallback')
    mkdirSync(ovDir, { recursive: true })
    writeFileSync(
      join(ovDir, 'workflows.override.json'),
      JSON.stringify({ archetypeId: 'general-fallback', attach: ['wf-fixed-delivery-sow-audit'] }),
    )
    const loaded = await loadArchetypeBlueprints(dataDir)
    const bp = loaded.blueprints.find((b) => b.id === 'general-fallback')!
    assert.equal(bp.attachedWorkflowIds.includes('wf-fixed-delivery-sow-audit'), false, 'inapplicable Layer1 attach must be rejected')
    assert.ok(loaded.warnings.some((w) => w.includes('不适用')), `loader must explain the rejected attach: ${loaded.warnings.join(' | ')}`)

    const saved = await saveArchetypeOverride(dataDir, {
      archetypeId: 'general-fallback',
      workflows: { attach: ['wf-fixed-delivery-sow-audit'] },
    })
    assert.equal(saved.ok, false, 'Studio save rejects the same payload')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

// ---- 第五轮 Batch B1：override-store 尺寸/合并/白名单/类型/prior 回归 ----

test('BUG-317: a large valid override save no longer locks out later save and reset via the history snapshot limit', async () => {
  const dataDir = makeTempDataDir()
  try {
    const adjusters = Array.from({ length: 400 }, (_, i) => ({
      id: `bulk.adj${i}`, label: `批量费用${i}`, kind: 'cost', basis: 'fixedCents', fixedCents: 100, enabled: true,
    }))
    const big = await saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { costAdjusters: adjusters } })
    assert.equal(big.ok, true, JSON.stringify(big))
    const econPath = join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg', 'economics.override.json')
    assert.ok(readFileSync(econPath, 'utf8').length > 64_000, 'payload must exceed the old 64 KiB cap')
    const histAfterBig = await getArchetypeOverrideHistory(dataDir)
    assert.ok(histAfterBig['milestone-mfg']?.lastSavedAt, 'history lastSavedAt must survive a >256KiB snapshot')
    const next = await saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1800 } } })
    assert.equal(next.ok, true, JSON.stringify(next))
    const reset = await resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'reset' })
    assert.equal(reset.ok, true, JSON.stringify(reset))
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-318: a partial checkOverrides save preserves sibling fields from the prior override', async () => {
  const dataDir = makeTempDataDir()
  try {
    const wfId = 'wf-mfg-moq-tooling-audit'
    const stepId = 'moq-tooling-audit'
    const checkId = 'mfg-moq-exit-nre'
    const s1 = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: { workflowOverrides: { [wfId]: { stepOverrides: { [stepId]: { checkOverrides: { [checkId]: { severity: 'blocker' } } } } } } },
    })
    assert.equal(s1.ok, true, JSON.stringify(s1))
    const s2 = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: { workflowOverrides: { [wfId]: { stepOverrides: { [stepId]: { checkOverrides: { [checkId]: { onFail: 'escalate-boss' } } } } } } },
    })
    assert.equal(s2.ok, true, JSON.stringify(s2))
    const loaded = await loadArchetypeBlueprints(dataDir)
    const chk = loaded.workflows.find((w) => w.id === wfId)!.v2!.steps.find((s) => s.stepId === stepId)!.exitGate.checks.find((c) => c.id === checkId)!
    assert.equal(chk.severity, 'blocker')
    assert.equal(chk.onFail, 'escalate-boss')
    // restoring onFail to its base value prunes only that field; severity stays blocker
    const s3 = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: { workflowOverrides: { [wfId]: { stepOverrides: { [stepId]: { checkOverrides: { [checkId]: { onFail: 'downgrade-unverified' } } } } } } },
    })
    assert.equal(s3.ok, true, JSON.stringify(s3))
    const loaded3 = await loadArchetypeBlueprints(dataDir)
    const chk3 = loaded3.workflows.find((w) => w.id === wfId)!.v2!.steps.find((s) => s.stepId === stepId)!.exitGate.checks.find((c) => c.id === checkId)!
    assert.equal(chk3.severity, 'blocker')
    assert.equal(chk3.onFail, 'downgrade-unverified')
    const disk3 = JSON.parse(readFileSync(join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg', 'workflows.override.json'), 'utf8')) as { workflowOverrides?: Record<string, unknown> }
    assert.ok(!JSON.stringify(disk3).includes('"onFail"'), 'onFail restored to base must be pruned from disk')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-341: workflow-level extra checks are rejected while step-level schema keys are accepted and applied', async () => {
  const dataDir = makeTempDataDir()
  try {
    const bad = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: { workflowOverrides: { 'wf-mfg-moq-tooling-audit': { extraEntryChecks: [] } } },
    })
    assert.equal(bad.ok, false)
    const extra = {
      id: 'mfg-extra-pred', kind: 'predicate', labelZh: '追加策略门禁', labelEn: 'Extra policy gate',
      severity: 'warn', lockLevel: 'policy', onFail: 'block',
      params: { when: { op: 'eq', metric: 'always', value: false } },
    }
    const good = await saveArchetypeOverride(dataDir, {
      archetypeId: 'milestone-mfg',
      workflows: {
        workflowOverrides: {
          'wf-mfg-moq-tooling-audit': {
            stepOverrides: { 'moq-tooling-audit': { maxRetries: 0, extraEntryChecks: [extra] } },
          },
        },
      },
    } as never)
    assert.equal(good.ok, true, JSON.stringify(good))
    const loaded = await loadArchetypeBlueprints(dataDir)
    const step = loaded.workflows.find((w) => w.id === 'wf-mfg-moq-tooling-audit')!.v2!.steps.find((s) => s.stepId === 'moq-tooling-audit')!
    assert.ok(step.entryGate.checks.some((c) => c.id === 'mfg-extra-pred'))
    assert.equal(step.exitGate.maxRetries, 0)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-342: invalid checkOverride field types/enums are rejected instead of persisted', async () => {
  const dataDir = makeTempDataDir()
  try {
    for (const badOv of [{ enabled: 'false' }, { severity: 'banana' }, { enabled: 1 }]) {
      const res = await saveArchetypeOverride(dataDir, {
        archetypeId: 'milestone-mfg',
        workflows: {
          workflowOverrides: {
            'wf-mfg-moq-tooling-audit': { stepOverrides: { 'moq-tooling-audit': { checkOverrides: { 'mfg-moq-exit-nre': badOv } } } },
          },
        },
      } as never)
      assert.equal(res.ok, false, `must reject ${JSON.stringify(badOv)}`)
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-343: a hand-written enabled:false prior workflowOverride is revalidated and rejected on studio save', async () => {
  const dataDir = makeTempDataDir()
  try {
    const dir = join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'workflows.override.json'), JSON.stringify({
      archetypeId: 'milestone-mfg',
      workflowOverrides: { 'wf-mfg-moq-tooling-audit': { enabled: false } },
    }))
    const res = await saveArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1800 } } })
    assert.equal(res.ok, false)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
