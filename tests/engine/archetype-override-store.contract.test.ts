import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { rename as renameFileFromFs } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  OVERRIDE_HISTORY_LIMIT,
  getArchetypeOverrideHistory,
  resetArchetypeOverride,
  saveArchetypeOverride,
} from '../../packages/dsh-deals-butler/src/engine/archetype-override-store.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { buildArchetypeProjection, loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'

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

test('BUG-442: saveArchetypeOverride persists Layer-0 default value over 规则.json, prunes only when matching effective pre-Layer-1 baseline, and preserves ordering checks against 规则.json', async () => {
  const dataDir = makeTempDataDir()
  const econPath = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery', 'economics.override.json')
  try {
    // Seed 规则.json raising floorMarginBps from Layer-0 default 1200 to 1500, targetMarginBps from 1800 to 2200
    writeFileSync(join(dataDir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1500, targetMarginBps: 2200 },
    }))

    // Negative control: skipLayer1 without includeLegacyRules still returns pure Layer-0 defaults
    const pureL0 = await loadArchetypeBlueprints(dataDir, { skipLayer1: true })
    assert.equal(pureL0.blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 1200)

    // (a) Saving Layer-0 default 1200 while 规则.json has 1500 MUST persist 1200 in Layer 1
    const saveDefault = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1200 } },
    })
    assert.equal(saveDefault.ok, true, JSON.stringify(saveDefault))
    assert.deepEqual(saveDefault.savedFiles, ['economics.override.json'])
    assert.equal(existsSync(econPath), true, 'economics.override.json must be written when overriding 规则.json back to Layer-0 default')
    const disk = JSON.parse(readFileSync(econPath, 'utf8')) as { thresholds?: Record<string, number> }
    assert.equal(disk.thresholds?.floorMarginBps, 1200)

    const loaded = await loadArchetypeBlueprints(dataDir)
    const fixed = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.equal(fixed.thresholds.floorMarginBps, 1200)
    assert.equal(fixed.defaultThresholds.floorMarginBps, 1200, 'defaultThresholds stays pure Layer-0 built-in default')
    const snap: any = await buildHomeSnapshot(dataDir, { asOf: '2026-12-18' })
    assert.equal(snap.effectiveRules.quote.floorMarginBps, 1200)

    // Undo path also must NOT prune 1200 back to 1500
    const saveNext = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1800 } },
    })
    assert.equal(saveNext.ok, true)
    const undoRes = await resetArchetypeOverride(dataDir, { archetypeId: 'fixed-delivery', mode: 'undo' })
    assert.equal(undoRes.ok, true, JSON.stringify(undoRes))
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 1200)

    // (d) Ordering validation checks against 规则.json targetMarginBps (2200)
    const badOrder = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 2300 } },
    })
    assert.equal(badOrder.ok, false, '2300 > 规则.json targetMarginBps 2200 must be rejected')
    assert.equal(badOrder.code, 'VALIDATION_FAILED')

    // (b) Saving 1500 (equal to 规则.json pre-Layer-1 baseline) prunes the override cleanly
    const saveRulesVal = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1500 } },
    })
    assert.equal(saveRulesVal.ok, true, JSON.stringify(saveRulesVal))
    assert.equal(existsSync(econPath), false, 'key matching pre-Layer-1 规则.json baseline should be pruned')
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 1500)

    // Adjacent variant: when 规则.json raises targetMarginBps to 2500, saving floorMarginBps=2300 alone succeeds
    writeFileSync(join(dataDir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1500, targetMarginBps: 2500 },
    }))
    const saveAboveL0Target = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 2300 } },
    })
    assert.equal(saveAboveL0Target.ok, true, JSON.stringify(saveAboveL0Target))
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 2300)

    // (c) Negative control: without 规则.json, saving Layer-0 default 1200 prunes cleanly
    rmSync(join(dataDir, '规则.json'), { force: true })
    const savePureDefault = await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1200 } },
    })
    assert.equal(savePureDefault.ok, true, JSON.stringify(savePureDefault))
    assert.equal(existsSync(econPath), false, 'key matching Layer-0 default with no 规则.json should be pruned')
    assert.equal((await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 1200)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-442 R2 P1-1: Layer 2 companion overrides do not leak into Layer 1 prune or threshold-ordering baseline', async () => {
  const dataDir = makeTempDataDir()
  const econPath = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery', 'economics.override.json')
  try {
    const registry = createArchetypeRegistry()
    registry.register({
      id: 'companion-test',
      overrides: {
        'fixed-delivery': {
          thresholds: { floorMarginBps: 2000, targetMarginBps: 2600 },
        },
      },
    })

    // (a) 规则.json has 1500/2200 while Layer 2 has 2000/2600: saving floor=2300 MUST fail against 规则.json 2200 (not Layer 2's 2600)
    writeFileSync(join(dataDir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1500, targetMarginBps: 2200 },
    }))
    const badOrder = await saveArchetypeOverride(
      dataDir,
      { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 2300 } } },
      { registry },
    )
    assert.equal(badOrder.ok, false, 'ordering must validate against 规则.json targetMarginBps 2200, not Layer 2 targetMarginBps 2600')
    assert.equal(badOrder.code, 'VALIDATION_FAILED')

    // (b) No 规则.json + Layer 2 has 2000/2600:
    // - saving floor=2000 alone rejects against Layer-0 target=1800 (not Layer 2's 2600)
    // - saving 2000/2600 persists both (not pruned against Layer 2)
    // - undo with Layer 2 preserves 2000/2600 (not pruned against Layer 2)
    // - saving Layer-0 defaults 1200/1800 prunes cleanly
    rmSync(join(dataDir, '规则.json'), { force: true })
    const badFloorOnly = await saveArchetypeOverride(
      dataDir,
      { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 2000 } } },
      { registry },
    )
    assert.equal(badFloorOnly.ok, false, 'ordering with no 规则.json must check Layer-0 targetMarginBps 1800, not Layer 2 targetMarginBps 2600')
    assert.equal(badFloorOnly.code, 'VALIDATION_FAILED')

    const saveL2Val = await saveArchetypeOverride(
      dataDir,
      { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 2000, targetMarginBps: 2600 } } },
      { registry },
    )
    assert.equal(saveL2Val.ok, true, JSON.stringify(saveL2Val))
    assert.deepEqual(saveL2Val.savedFiles, ['economics.override.json'])
    assert.equal(existsSync(econPath), true, 'saving Layer 2 values must persist in Layer 1 rather than pruning against Layer 2')
    assert.deepEqual(
      (JSON.parse(readFileSync(econPath, 'utf8')) as { thresholds?: Record<string, number> }).thresholds,
      { floorMarginBps: 2000, targetMarginBps: 2600 },
    )

    assert.equal((await saveArchetypeOverride(
      dataDir,
      { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1900, targetMarginBps: 2600 } } },
      { registry },
    )).ok, true)
    const undoL2 = await resetArchetypeOverride(dataDir, { archetypeId: 'fixed-delivery', mode: 'undo' }, { registry })
    assert.equal(undoL2.ok, true, JSON.stringify(undoL2))
    assert.equal(existsSync(econPath), true, 'undo must not prune values against Layer 2')
    assert.deepEqual(
      (JSON.parse(readFileSync(econPath, 'utf8')) as { thresholds?: Record<string, number> }).thresholds,
      { floorMarginBps: 2000, targetMarginBps: 2600 },
    )

    const saveL0Default = await saveArchetypeOverride(
      dataDir,
      { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1200, targetMarginBps: 1800 } } },
      { registry },
    )
    assert.equal(saveL0Default.ok, true, JSON.stringify(saveL0Default))
    assert.deepEqual(saveL0Default.savedFiles, [])
    assert.equal(existsSync(econPath), false, 'saving Layer-0 defaults with no 规则.json must prune cleanly even when Layer 2 sets 2000/2600')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-442 R2 P1-2: undo deletes pruned override files instead of leaving empty archetypeId stubs', async () => {
  const dataDir = makeTempDataDir()
  const econPath = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery', 'economics.override.json')
  try {
    writeFileSync(join(dataDir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1500, targetMarginBps: 1800 },
    }))
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1200 } },
    })).ok, true)
    assert.equal((await saveArchetypeOverride(dataDir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1800 } },
    })).ok, true)

    // Now align 规则.json with the history snapshot value (1200) and Layer-0 target (1800);
    // undo prunes the key and must delete the file cleanly.
    writeFileSync(join(dataDir, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 1200, targetMarginBps: 1800 },
    }))
    const undoRes = await resetArchetypeOverride(dataDir, { archetypeId: 'fixed-delivery', mode: 'undo' })
    assert.equal(undoRes.ok, true, JSON.stringify(undoRes))
    assert.equal(existsSync(econPath), false, 'undo must not leave an empty { archetypeId } stub file')

    const loaded = await loadArchetypeBlueprints(dataDir)
    assert.equal(loaded.overlayFileCount, 0)
    const fixedLoaded = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.equal(fixedLoaded.overlayFileCount, 0)
    const proj = await buildArchetypeProjection(dataDir)
    const fixedProj = proj.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.equal(fixedProj.overrideHistory?.hasOverrides, false)
    const hist = await getArchetypeOverrideHistory(dataDir)
    assert.equal(hist['fixed-delivery']?.hasOverrides, false)
    // Note: blueprint-loader.ts sets origin='company-config' whenever 规则.json contains any quote.* key
    // (even matching Layer-0 defaults); removing 规则.json clears customized to false as well.
    rmSync(join(dataDir, '规则.json'), { force: true })
    assert.equal(
      (await buildArchetypeProjection(dataDir)).blueprints.find((b) => b.id === 'fixed-delivery')!.customized,
      false,
    )
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('archetype-override-store leaves every override file unchanged when a later rename fails', async () => {
  const dataDir = makeTempDataDir()
  const slugDir = join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg')
  const historyDir = join(dataDir, '定制叠加', '.history', '05-milestone-mfg')
  const names = ['economics.override.json', 'experience.override.json', 'workflows.override.json'] as const
  try {
    const first = await saveArchetypeOverride(dataDir, {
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
    assert.equal(first.ok, true, JSON.stringify(first))
    const before = Object.fromEntries(names.map((name) => [name, readFileSync(join(slugDir, name), 'utf8')]))
    const historyBefore = readdirSync(historyDir).filter((name) => name.endsWith('.json')).length
    let injected = false
    await assert.rejects(
      () => saveArchetypeOverride(dataDir, {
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
      }, {
        renameFile: async (from, to) => {
          if (!injected && to.endsWith('experience.override.json')) {
            injected = true
            throw new Error('injected rename failure')
          }
          await renameFileFromFs(from, to)
        },
      }),
      /injected rename failure/,
    )
    assert.equal(injected, true)
    for (const name of names) {
      assert.equal(readFileSync(join(slugDir, name), 'utf8'), before[name], `${name} must stay at the prior committed state`)
    }
    assert.equal(readdirSync(historyDir).filter((name) => name.endsWith('.json')).length, historyBefore, 'failed save must not leave a history snapshot')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('archetype-override-store keeps current files and history when an undo rename fails', async () => {
  const dataDir = makeTempDataDir()
  const slugDir = join(dataDir, '定制叠加', 'archetypes', '05-milestone-mfg')
  const historyDir = join(dataDir, '定制叠加', '.history', '05-milestone-mfg')
  const names = ['economics.override.json', 'experience.override.json', 'workflows.override.json'] as const
  const payload = (floorMarginBps: number) => ({
    archetypeId: 'milestone-mfg' as const,
    economics: { thresholds: { floorMarginBps } },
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
  try {
    assert.equal((await saveArchetypeOverride(dataDir, payload(1800))).ok, true)
    assert.equal((await saveArchetypeOverride(dataDir, payload(1900))).ok, true)
    const before = Object.fromEntries(names.map((name) => [name, readFileSync(join(slugDir, name), 'utf8')]))
    const historyBefore = readdirSync(historyDir).filter((name) => name.endsWith('.json')).length
    let injected = false
    await assert.rejects(
      () => resetArchetypeOverride(dataDir, { archetypeId: 'milestone-mfg', mode: 'undo' }, {
        renameFile: async (from, to) => {
          if (!injected && to.endsWith('experience.override.json')) {
            injected = true
            throw new Error('injected undo rename failure')
          }
          await renameFileFromFs(from, to)
        },
      }),
      /injected undo rename failure/,
    )
    assert.equal(injected, true)
    for (const name of names) {
      assert.equal(readFileSync(join(slugDir, name), 'utf8'), before[name], `${name} must stay at the current committed state`)
    }
    assert.equal(readdirSync(historyDir).filter((name) => name.endsWith('.json')).length, historyBefore, 'failed undo must keep its snapshot')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
