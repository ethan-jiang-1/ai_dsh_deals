import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { documentEvidence } from '../../packages/dsh-deals-butler/src/engine/evidence.ts'
import { loadArchetypeBlueprints, loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import type { DealCustomKernelFn } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildOverviewMeta } from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'
import { validateMultiRoleWorkflowSpec } from '../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'

const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const DEMO_DIR = join(REPO_ROOT, 'deals-workspace', '生意管家')
const AS_OF = '2026-12-17'

function isWellFormedString(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = text.charCodeAt(i + 1)
      if (next < 0xDC00 || next > 0xDFFF) return false
      i += 1
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      return false
    }
  }
  return true
}

test('BUG-493: clipped document evidence never ends in a lone UTF-16 surrogate', () => {
  const source = `${'a'.repeat(699)}😀`
  const evidence = documentEvidence({ file: '原始资料/emoji.md', excerpt: source, verified: true })
  assert.equal(isWellFormedString(evidence.excerpt), true, 'excerpt must stay well-formed at the 700-unit boundary')
  assert.equal(evidence.excerpt, `${'a'.repeat(699)}…`, 'the dangling high surrogate must be dropped, not left before the ellipsis')
  assert.equal(evidence.excerpt.endsWith('\ud83d'), false)

  const long = documentEvidence({ file: '原始资料/emoji.md', excerpt: `${'a'.repeat(158)}😀${'b'.repeat(600)}`, verified: true })
  const meta = buildOverviewMeta(undefined, {
    asOf: AS_OF,
    quarter: '2026Q4',
    headline: 'x',
    figures: { targetCents: 0, signedCents: 0, highConfidenceCents: 0, gapCents: 0 },
    figureEvidence: [long],
  }, DEMO_DIR, DEMO_DIR)
  assert.ok(meta.evidenceChips.length > 0)
  assert.ok(meta.evidenceChips.every((chip) => isWellFormedString(chip.excerpt)), 'presentationMeta chips must also stay well-formed')

  const exact = buildOverviewMeta(undefined, {
    asOf: AS_OF,
    quarter: '2026Q4',
    headline: 'x',
    figures: { targetCents: 0, signedCents: 0, highConfidenceCents: 0, gapCents: 0 },
    figureEvidence: [{ kind: 'document', file: 'x.md', excerpt: 'x'.repeat(160), verified: true }],
  }, DEMO_DIR, DEMO_DIR)
  assert.equal(exact.evidenceChips[0]?.excerpt, 'x'.repeat(160), 'an excerpt at the 160 limit must not be truncated')
  const exactEmoji = buildOverviewMeta(undefined, {
    asOf: AS_OF,
    quarter: '2026Q4',
    headline: 'x',
    figures: { targetCents: 0, signedCents: 0, highConfidenceCents: 0, gapCents: 0 },
    figureEvidence: [{ kind: 'document', file: 'x.md', excerpt: `${'a'.repeat(158)}😀`, verified: true }],
  }, DEMO_DIR, DEMO_DIR)
  assert.equal(exactEmoji.evidenceChips[0]?.excerpt, `${'a'.repeat(158)}😀`, 'a well-formed 160-unit excerpt must be kept exactly')
})

test('BUG-499: composite child custom-kernel fallback carries a visible reason', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_DIR)
  const byId = new Map(loaded.blueprints.map((b) => [b.id, b] as const))
  const composite = loaded.blueprints.find((b) => b.id === 'composite')
  assert.ok(composite)
  const sample = loadLayer0ExampleDeals('composite')[0]?.sampleDeal
  assert.ok(sample)
  const throwing: DealCustomKernelFn = () => { throw new Error('intentional invalid kernel output') }
  const outcome = evaluateDealWithBlueprint(sample, composite, {}, {
    blueprintById: byId,
    customKernels: new Map([['trade-epc', throwing]]),
  })
  assert.ok(outcome.customKernelFallbackReason, 'composite sub-kernel fallback must not be silent')
  assert.match(outcome.customKernelFallbackReason, /intentional invalid kernel output/)
  assert.equal(outcome.result.verdict, evaluateDealWithBlueprint(sample, composite, {}, { blueprintById: byId }).result.verdict)

  const dirty = evaluateDealWithBlueprint(sample, composite, {}, {
    blueprintById: byId,
    customKernels: new Map([['trade-epc', () => { throw new Error('<b>boom</b>\nline\u0007') }]]),
  })
  assert.ok(dirty.customKernelFallbackReason)
  assert.match(dirty.customKernelFallbackReason, /boom line/)
  assert.equal(/[<>\u0007]/.test(dirty.customKernelFallbackReason), false)
})

test('BUG-502: crossBrief evidenceIds follow the canonical renamed dealBoard deal', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-b502-'))
  try {
    cpSync(DEMO_DIR, root, { recursive: true })
    const quoteFile = join(root, '报价', '报价单.csv')
    writeFileSync(quoteFile, `${readFileSync(quoteFile, 'utf8').trimEnd()}\n${[
      'OPP-1102', '完全无关的孤立报价', '其他客户', '工程', '9000000', '9%', '5000000',
      '1000', '1800', '2', '1.5%', '3000000', '6%', '120', '12%', '30%', '否', '150', '2026-12-08',
    ].join(',')}\n`)
    const snap = await buildHomeSnapshot(root, { asOf: AS_OF })
    const boardDeal = snap.dealBoard?.deals.find((d) => d.sourceId === 'OPP-1102' && d.id.startsWith('opp:'))
    assert.ok(boardDeal, 'the duplicate OPP-1102 opportunity must still be renamed to opp:OPP-1102')
    const alert = snap.crossBrief?.priorityAlerts.find((a) => a.targetOpportunityId === 'OPP-1102')
    assert.ok(alert, 'gap-hero must still target the canonical opportunity')
    const boardIds = new Set(snap.dealBoard?.deals.flatMap((d) => d.evidences.map((e) => e.evidenceId)) ?? [])
    for (const id of alert.evidenceIds) {
      assert.ok(boardIds.has(id), `crossBrief evidenceId ${id} must exist in dealBoard evidence`)
    }
    assert.ok(alert.evidenceIds.length > 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-504: EVIDENCE.md says ledgerSignature covers the 原始资料 evidence tree', () => {
  const doc = readFileSync(join(REPO_ROOT, 'docs', 'design', 'EVIDENCE.md'), 'utf8')
  assert.match(doc, /原始资料\/` 下全部可校验/)
  assert.match(doc, /不受层数或文件数上限/)
  assert.equal(doc.includes('不含 `原始资料/` 下除'), false, 'the stale exclusion sentence must be gone')
})


test('BUG-503: validateMultiRoleWorkflowSpec reports one duplicate stepId issue, not a duplicate diagnostic', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_DIR)
  const wf = loaded.workflows.find((w) => w.id === 'wf-fixed-delivery-sow-audit')
  assert.ok(wf?.v2)
  const dup = { ...wf.v2, steps: [...wf.v2.steps] }
  dup.steps.push(structuredClone(dup.steps[0]))
  const res = validateMultiRoleWorkflowSpec(dup)
  assert.equal(res.issues.filter((i) => i.message.includes('duplicate stepId')).length, 1)
})
