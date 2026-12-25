import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  createArchetypeRegistry,
  type CustomDealKernel,
} from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import {
  buildArchetypeProjection,
  loadArchetypeBlueprints,
  loadLayer0ExampleDeals,
} from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import {
  evaluateDealWithBlueprint,
} from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealEvaluationResult,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { createArchetypeSkillProvider } from '../../packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts'
import { apply as applyCompanionTemplate } from '../../packages/dsh-deals-companion-template/src/index.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_SRC = join(REPO_ROOT, 'deals-workspace', '生意管家')

function makeTempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'deals-arch-reg-'))
  cpSync(DEMO_SRC, dir, { recursive: true })
  return dir
}

test('Layer 2 registry merges overrides, trusted SKILL.override.md, workflows, and custom kernel across all exits, and rolls back cleanly on dispose', async () => {
  const dataDir = makeTempDataDir()
  const extDir = mkdtempSync(join(tmpdir(), 'deals-arch-l2-'))
  try {
    const epcDir = join(extDir, '02-trade-epc')
    mkdirSync(epcDir, { recursive: true })
    writeFileSync(join(epcDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'trade-epc',
      thresholds: { floorNetMarginBps: 910 },
      costAdjusters: [
        {
          id: 'l2-export-insurance',
          label: '出口信用险',
          kind: 'cost',
          basis: 'revExVat',
          rateBps: 100,
          enabled: true,
        },
      ],
    }))
    writeFileSync(join(epcDir, 'SKILL.override.md'), '---\nname: archetype-trade-epc\n---\n\n# L2 贸易集成覆写口径\n必须核验出口信用险 l2-export-insurance。\n')

    const wfDir = join(extDir, '_shared', 'workflows', 'wf-l2-epc-check')
    mkdirSync(wfDir, { recursive: true })
    writeFileSync(join(wfDir, 'workflow.json'), JSON.stringify({
      id: 'wf-l2-epc-check',
      title: '伴生出口险复核',
      stage: 'post-verdict',
      executor: 'guided-sop',
      summary: '核查出口信用险锁价',
      needsPresetAuth: false,
      readonlyGuarantee: '只读',
      inputContract: '{}',
      outputContract: '{}',
      steps: ['确认信用险费率', '确认赔付上限'],
      applicableArchetypes: ['trade-epc'],
    }))
    writeFileSync(join(wfDir, 'SKILL.md'), '---\nname: wf-l2-epc-check\n---\n\n# 伴生出口险复核\n确认赔付上限。\n')
    writeFileSync(join(epcDir, 'workflows.override.json'), JSON.stringify({
      archetypeId: 'trade-epc',
      attach: ['wf-l2-epc-check'],
    }))

    const registry = createArchetypeRegistry()
    let notifyCount = 0
    const offSub = registry.subscribe(() => { notifyCount += 1 })
    let providerInvalidated = 0
    const provider = createArchetypeSkillProvider({
      dataDir,
      registry,
      invalidate: () => { providerInvalidated += 1 },
    })

    const baseSig = computeLedgerSignature(dataDir, { asOf: '2026-12-21', registryDigest: registry.getSignatureDigest() })
    const customKernel: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        clauses: [...res.clauses, { key: 'l2.customKernelChecked', severity: 'info' }],
      }
    }

    const dispose = registry.register({
      id: 'test-l2-bundle',
      label: '测试伴生包',
      archetypesDir: extDir,
      kernels: { 'trade-epc': customKernel },
    })

    assert.equal(registry.version, 1)
    assert.ok(notifyCount >= 1)
    assert.ok(providerInvalidated >= 1)
    assert.notEqual(
      computeLedgerSignature(dataDir, { asOf: '2026-12-21', registryDigest: registry.getSignatureDigest() }),
      baseSig,
    )

    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    const epc = loaded.blueprints.find((b) => b.id === 'trade-epc')
    assert.ok(epc)
    assert.equal(loaded.overlayStatus, 'applied')
    assert.equal(epc.thresholds.floorNetMarginBps, 910)
    assert.ok(epc.costAdjusters.some((a) => a.id === 'l2-export-insurance'))
    assert.ok(epc.attachedWorkflowIds.includes('wf-l2-epc-check'))
    assert.ok(loaded.workflows.some((w) => w.id === 'wf-l2-epc-check'))
    assert.ok(epc.skillMarkdown.includes('l2-export-insurance'))

    const projection = await buildArchetypeProjection(dataDir, { registry })
    assert.equal(projection.overlayStatus, 'applied')
    assert.ok(projection.workflows.some((w) => w.id === 'wf-l2-epc-check'))

    const snapshot = await buildHomeSnapshot(dataDir, { asOf: '2026-12-21', archetypeRegistry: registry })
    const snapProj = snapshot.archetypes as { blueprints: Array<{ id: string; thresholds: Record<string, number> }> }
    assert.equal(snapProj.blueprints.find((b) => b.id === 'trade-epc')?.thresholds.floorNetMarginBps, 910)

    const quotesRes = await runQuotes(dataDir, { asOf: '2026-12-21', archetypeRegistry: registry })
    assert.equal(typeof quotesRes.quotes.length, 'number')

    const epcExamples = loadLayer0ExampleDeals('trade-epc')
    assert.ok(epcExamples.length > 0)
    const outcome = evaluateDealWithBlueprint(epcExamples[0].sampleDeal, epc, {}, {
      customKernel: registry.getKernel('trade-epc')?.kernel,
    })
    assert.ok(outcome.result.clauses.some((c) => c.key === 'l2.customKernelChecked'))
    assert.ok(outcome.adjusterDeltas.some((d) => d.id === 'l2-export-insurance'))

    const skillsBefore = await provider.list({ cwd: dataDir })
    const epcCand = skillsBefore.find((c) => c.name === 'archetype-trade-epc')
    assert.ok(epcCand)
    assert.ok(skillsBefore.some((c) => c.name === 'wf-l2-epc-check'))
    const epcDef = await provider.get(epcCand, { cwd: dataDir })
    assert.ok(epcDef?.content.includes('l2-export-insurance'))

    // Idempotent rollback
    dispose()
    dispose()
    assert.equal(registry.version, 2)
    assert.equal(registry.list().length, 0)
    assert.equal(registry.getKernel('trade-epc'), undefined)

    const reverted = await loadArchetypeBlueprints(dataDir, { registry })
    const revertedEpc = reverted.blueprints.find((b) => b.id === 'trade-epc')
    assert.ok(revertedEpc)
    assert.equal(revertedEpc.thresholds.floorNetMarginBps, revertedEpc.defaultThresholds.floorNetMarginBps)
    assert.ok(!revertedEpc.costAdjusters.some((a) => a.id === 'l2-export-insurance'))
    assert.ok(!reverted.workflows.some((w) => w.id === 'wf-l2-epc-check'))
    assert.ok(!revertedEpc.skillMarkdown.includes('l2-export-insurance'))

    const skillsAfter = await provider.list({ cwd: dataDir })
    assert.ok(!skillsAfter.some((c) => c.name === 'wf-l2-epc-check'))
    offSub()
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(extDir, { recursive: true, force: true })
  }
})

test('Fail-closed custom kernel gate rejects conservation violations, non-BigInt money, and green-with-clauses smuggling', async () => {
  const dataDir = makeTempDataDir()
  try {
    const warnings: string[] = []
    const registry = createArchetypeRegistry({ onWarn: (msg) => warnings.push(msg) })

    const brokenBreakdownKernel: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        netProfitCents: res.netProfitCents + 1n,
      }
    }
    const greenWithClausesKernel: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        verdict: '能接',
        clauses: [{ key: 'must.negotiate', severity: 'danger' }],
      }
    }
    const floatKernel: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        netProfitCents: 123.45 as unknown as bigint,
      } as DealEvaluationResult
    }

    const d1 = registry.register({ id: 'bad-breakdown', kernels: { 'trade-epc': brokenBreakdownKernel } })
    assert.equal(registry.getKernel('trade-epc'), undefined)
    assert.ok(registry.getWarnings().length >= 1)
    assert.ok(warnings.length >= 1)

    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    assert.equal(loaded.overlayStatus, 'warning')
    assert.ok(loaded.warnings.some((w) => w.includes('bad-breakdown')))
    d1()
    assert.equal(registry.getWarnings().length, 0)

    const d2 = registry.register({ id: 'bad-verdict', kernels: { 'trade-epc': greenWithClausesKernel } })
    assert.equal(registry.getKernel('trade-epc'), undefined)
    d2()

    const d3 = registry.register({ id: 'bad-float', kernels: { 'trade-epc': floatKernel } })
    assert.equal(registry.getKernel('trade-epc'), undefined)
    d3()

    // Duplicate registration ID throws loud
    const d4 = registry.register({ id: 'dup-bundle', overrides: {} })
    assert.throws(() => registry.register({ id: 'dup-bundle', overrides: {} }), /dup-bundle|已注册/)
    d4()

    // Runtime fault in a registered kernel falls back cleanly to built-in kernel
    const examples = loadLayer0ExampleDeals('trade-epc')
    const baseLoaded = await loadArchetypeBlueprints(dataDir)
    const epc = baseLoaded.blueprints.find((b) => b.id === 'trade-epc')!
    const throwingKernel: CustomDealKernel = () => { throw new Error('boom') }
    const fallbackOut = evaluateDealWithBlueprint(
      examples[0].sampleDeal as DealAnalyzeInput,
      epc,
      {},
      { customKernel: throwingKernel },
    )
    assert.ok(fallbackOut.customKernelFallbackReason)
    assert.equal(fallbackOut.result.netProfitCents, evaluateDealEconomics(examples[0].sampleDeal).netProfitCents)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('Layer 1 pure-data boundary still hard-rejects SKILL.override.md, .js, and .ts even when Layer 2 registry is active', async () => {
  const dataDir = makeTempDataDir()
  try {
    const l1Dir = join(dataDir, '定制叠加', 'archetypes', '02-trade-epc')
    mkdirSync(l1Dir, { recursive: true })
    writeFileSync(join(l1Dir, 'SKILL.override.md'), '# untrusted')
    writeFileSync(join(l1Dir, 'kernel.ts'), 'export const x = 1')
    writeFileSync(join(l1Dir, 'hack.js'), 'module.exports = {}')

    const registry = createArchetypeRegistry()
    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    assert.equal(loaded.overlayStatus, 'warning')
    assert.ok(loaded.warnings.some((w) => w.includes('SKILL.override.md')))
    assert.ok(loaded.warnings.some((w) => w.includes('kernel.ts')))
    assert.ok(loaded.warnings.some((w) => w.includes('hack.js')))
    const epc = loaded.blueprints.find((b) => b.id === 'trade-epc')!
    assert.ok(!epc.skillMarkdown.includes('# untrusted'))
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('Companion template bundle mounts cleanly into dealsArchetypes service and rolls back to Layer 0 on dispose', async () => {
  const dataDir = makeTempDataDir()
  try {
    const registry = createArchetypeRegistry()
    const effects: Array<() => void> = []
    applyCompanionTemplate({
      dealsArchetypes: registry,
      effect(fn: () => (() => void) | void) {
        const res = fn()
        if (typeof res === 'function') effects.push(res)
      },
    })
    assert.equal(registry.list().length, 1)
    assert.equal(registry.getWarnings().length, 0)
    assert.ok(registry.getKernel('trade-epc'))

    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    const epc = loaded.blueprints.find((b) => b.id === 'trade-epc')!
    assert.equal(epc.thresholds.floorNetMarginBps, 900)
    assert.ok(epc.costAdjusters.some((a) => a.id === 'companion-freight-insurance'))
    assert.ok(epc.attachedWorkflowIds.includes('wf-companion-epc-margin-guard'))
    assert.ok(epc.skillMarkdown.includes('伴生模板'))

    for (const dispose of effects) dispose()
    assert.equal(registry.list().length, 0)
    assert.equal(registry.getKernel('trade-epc'), undefined)
    const after = await loadArchetypeBlueprints(dataDir, { registry })
    assert.ok(!after.workflows.some((w) => w.id === 'wf-companion-epc-margin-guard'))
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('Wave 2: buildArchetypeProjection emits pitfalls, workflowSlots, bounded boss-plain roleSummaryByStepId, exampleDeals, and overrideHistory', async () => {
  const dataDir = makeTempDataDir()
  try {
    const proj = await buildArchetypeProjection(dataDir)
    assert.equal(proj.blueprints.length, 7)
    for (const bp of proj.blueprints) {
      assert.ok(Array.isArray(bp.pitfalls) && bp.pitfalls.length > 0, `${bp.id} missing pitfalls`)
      assert.ok(bp.workflowSlots && typeof bp.workflowSlots === 'object', `${bp.id} missing workflowSlots`)
      assert.ok(Array.isArray(bp.exampleDeals) && bp.exampleDeals.length > 0, `${bp.id} missing exampleDeals`)
      assert.ok(bp.overrideHistory && typeof bp.overrideHistory.hasOverrides === 'boolean', `${bp.id} missing overrideHistory`)
    }
    const v2Wfs = proj.workflows.filter((w) => w.v2Summary !== undefined)
    assert.equal(v2Wfs.length, 6, 'all 6 core archetypes must project v2 workflows')
    for (const wf of v2Wfs) {
      assert.ok(wf.roleSummaryByStepId, `${wf.id} missing roleSummaryByStepId`)
      for (const [stepId, sum] of Object.entries(wf.roleSummaryByStepId!)) {
        const bytes = Buffer.byteLength(JSON.stringify(sum), 'utf8')
        assert.ok(bytes <= 512, `${wf.id}:${stepId} role summary exceeded 512B (${bytes}B)`)
        const joined = `${sum.duty} ${sum.checks.join(' ')} ${sum.bans.join(' ')}`
        assert.doesNotMatch(joined, /structured_output|roles\/[a-z0-9._-]+\.md|rebateLockEvidenceFound|scopeLockEvidenceFound/, `${wf.id}:${stepId} leaked technical identifiers`)
        assert.doesNotMatch(
          joined,
          /`|\[\]|\{|\}|→|\b[a-z][a-z0-9_-]*\b|\b[a-z]+(?:[A-Z][A-Za-z0-9]*)+\b|\b[A-Za-z]+_[A-Za-z0-9_]+\b/,
          `${wf.id}:${stepId} leaked a technical identifier into the boss-plain summary`,
        )
      }
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-346: role summaries keep the JSON-serialized 512-byte budget with NUL and lone surrogates', async () => {
  const dataDir = makeTempDataDir()
  const registry = createArchetypeRegistry()
  try {
    const workflow = JSON.parse(readFileSync(
      join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes', '02-trade-epc', 'workflows', 'trade-compliance-cashflow-audit', 'workflow.json'),
      'utf8',
    ))
    const dirtyRoleMarkdown = `## 职责\n${'核查'.repeat(10)}${'\u0000'.repeat(120)}${'\uD800'.repeat(40)}\n## 必核\n核查\u0000内容\n## 禁令\n禁止心算。`
    const dispose = registry.register({
      id: 'dirty-role-markdown',
      workflows: [{
        id: 'wf-dirty-role-markdown',
        title: '脏角色摘要',
        stage: 'analyze-review',
        executor: 'dsh-workflow',
        summary: '测试脏角色摘要',
        needsPresetAuth: false,
        readonlyGuarantee: '只读',
        inputContract: '{}',
        outputContract: '{}',
        steps: [],
        applicableArchetypes: ['trade-epc'],
        origin: 'company-config',
        v2: workflow,
        roleMarkdownById: { 'evidence-collect': dirtyRoleMarkdown },
      }],
    })
    const proj = await buildArchetypeProjection(dataDir, { registry })
    const wf = proj.workflows.find((w) => w.id === 'wf-dirty-role-markdown')
    const sum = wf?.roleSummaryByStepId?.['evidence-collect']
    assert.ok(sum, 'dirty role markdown must still produce a bounded boss-plain summary')
    const serialized = JSON.stringify(sum)
    assert.ok(Buffer.byteLength(serialized, 'utf8') <= 512, `role summary exceeded 512B (${Buffer.byteLength(serialized, 'utf8')}B)`)
    assert.doesNotMatch(serialized, /\\u0000|\\ud800/i, 'control characters / lone surrogates must not inflate JSON escapes')
    assert.doesNotMatch(serialized, /[\u0000-\u001f]/)
    dispose()
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
