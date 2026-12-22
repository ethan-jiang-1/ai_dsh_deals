// P2 candidate (BUG-121 residual): schemaVersion 2 deal-canvas meta with anchorType
// 'none' (deals_analyze_deal's default when no anchor is given) folds to matterKind
// 'quote', so the sidebar shows the quote glyph for a general deal analysis.
// Run: node runtime/hunt2/engine-analysis/repro-v2-anchor-none-matter-kind.ts
import assert from 'node:assert/strict'
import { foldDealsMatterEvent, INITIAL_DEALS_MATTER } from '../../../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'

const s1 = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
  type: 'tool/result',
  data: {
    meta: {
      schemaVersion: 2,
      kind: 'deal-canvas',
      anchorType: 'none',
      anchorId: '',
      anchorLabel: '',
      title: '某长尾单测算',
      asOf: '2026-12-18',
      ledgerSignature: 'sig',
      verdict: '待核实',
      confidence: '推断',
      evidenceRouteCompatible: true,
    },
  },
})
// BUG-121's contract fix: a deals_analyze_deal canvas is a deal matter, not a quote.
// anchorType 'none' is the tool's default (tooling.ts:594) so this is the common path.
assert.equal(s1.matterKind, 'deal',
  `deal-canvas anchorType=none folded to matterKind='${s1.matterKind}' (sidebar renders the 报价 glyph); expected 'deal'`)
