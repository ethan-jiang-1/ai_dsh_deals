import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateQuoteSandbox, evaluateSingleQuote } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  buildAnchorOptions,
  detectPasteAnchors,
  foldDealsMatterEvent,
  INITIAL_DEALS_MATTER,
  isSessionDrifted,
  isAnchorClosedInSnapshot,
  parseWanToCents,
  previewPastedQuote,
  summarizeSessionActivity,
  dealsMatterStateSchema,
  dealsMatterViewSchema,
} from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import {
  buildHealthMeta,
  buildOverviewMeta,
  buildQuoteMeta,
} from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'
import { buildWorkflowAuditMeta } from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'
import {
  INITIAL_DEALS_AUDIT,
  foldDealsAuditEvent,
} from '../../packages/dsh-deals-butler/src/engine/workflow-audit-core.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

test('parseWanToCents parses exact BigInt integer cents and rejects malformed inputs without float error', () => {
  assert.equal(parseWanToCents('880'), 880_000_000)
  assert.equal(parseWanToCents('935.125'), 935_125_000)
  assert.equal(parseWanToCents('0.000001'), 1)
  assert.equal(parseWanToCents('12.345678'), 12_345_678)
  assert.equal(parseWanToCents('0'), null)
  assert.equal(parseWanToCents('-50'), null)
  assert.equal(parseWanToCents('12.3456789'), null)
  assert.equal(parseWanToCents('12万34'), null)
  assert.equal(parseWanToCents(''), null)
  assert.equal(parseWanToCents('9999999999999'), null)
})

test('detectPasteAnchors derives anchors dynamically from snapshot with quote priority and zero demo hardcoding', async () => {
  const snap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteHits = detectPasteAnchors('江北机场 BJ-2026-1201 压价到 935 万', snap)
  assert.ok(quoteHits.length >= 1)
  assert.equal(quoteHits[0].type, 'quote')
  assert.equal(quoteHits[0].id, 'BJ-2026-1201')

  const dealHits = detectPasteAnchors('岚山港立项还没消息', snap)
  assert.ok(dealHits.length >= 1)
  assert.equal(dealHits[0].type, 'opportunity')
  assert.equal(dealHits[0].id, 'OPP-1102')

  const overdueHits = detectPasteAnchors('宁海化工 HT-2026-047 逾期怎么办', snap)
  assert.ok(overdueHits.length >= 1)
  assert.equal(overdueHits[0].type, 'contract')
  assert.equal(overdueHits[0].id, 'HT-2026-047')

  assert.deepEqual(detectPasteAnchors('江北机场 岚山港', { ok: false, code: 'DATA_EMPTY' }), [])
  assert.deepEqual(buildAnchorOptions(null), [])
})

test('previewPastedQuote delegates directly to quote-core.ts with exact BigInt parity', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quote = snap.quotes.quotes[0]
  const preview = previewPastedQuote('客户要求含税压到 935 万、质保 3 年、垫资 150 天', snap, quote.quoteId)
  assert.ok(preview)
  const expectedSim = evaluateSingleQuote(
    { ...quote.inputs, quoteAmountCents: 935_000_000, warrantyYears: 3, fundingDays: 150 },
    snap.effectiveRules.quote,
  )
  const expectedStress = evaluateSingleQuote(
    { ...quote.inputs, quoteAmountCents: 935_000_000, warrantyYears: 3, fundingDays: 150, personDaysHundredths: 160000 },
    snap.effectiveRules.quote,
  )
  assert.equal(preview.simMarginBps, Number(expectedSim.costs.grossMarginBps))
  assert.equal(preview.simVerdict, expectedSim.verdict)
  assert.equal(preview.stressMarginBps, Number(expectedStress.costs.grossMarginBps))
  assert.equal(preview.stressVerdict, expectedStress.verdict)
  assert.equal(preview.stressLow, true)
  assert.equal(previewPastedQuote('今天天气不错', snap, quote.quoteId), null)
})

test('dealsMatter projection folds user/message and tool/result meta, validates via zero-dep parse schemas, and detects drift', () => {
  const s0 = {
    matterKind: 'general' as const,
    anchorType: 'none' as const,
    anchorId: '',
    anchorLabel: '',
    lastAsOf: '',
    lastLedgerSignature: '',
    lastVerdict: '',
    lastHeadline: '',
    evidenceRouteCompatible: true,
    pendingAsk: false,
    pendingAskCallId: '',
    hasTurns: false,
  }
  const s1 = foldDealsMatterEvent(s0, {
    type: 'user/message',
    data: { source: { kind: 'user' }, content: [{ type: 'text', text: '/deals-weekly 周一晨检' }] },
  })
  assert.equal(s1.matterKind, 'rhythm')
  assert.equal(s1.hasTurns, true)
  assert.equal(dealsMatterStateSchema.parse(s1).matterKind, 'rhythm')

  const s2 = foldDealsMatterEvent(s1, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 1,
        kind: 'quote',
        asOf: '2026-12-17',
        ledgerSignature: 'sig-old-12345678',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
        headline: '8.86% 不能接',
        evidenceRouteCompatible: true,
      },
    },
  })
  assert.equal(s2.matterKind, 'quote')
  assert.equal(s2.anchorId, 'BJ-2026-1201')
  assert.equal(s2.lastLedgerSignature, 'sig-old-12345678')
  const view = dealsMatterViewSchema.parse(s2)
  assert.equal(isSessionDrifted(view, { asOf: '2026-12-18', ledgerSignature: 'sig-new-87654321' }), true)
  assert.equal(isSessionDrifted(view, { asOf: '2026-12-17', ledgerSignature: 'sig-old-12345678' }), false)
  assert.equal(isSessionDrifted({ ...view, evidenceRouteCompatible: false }, { asOf: '2026-12-18', ledgerSignature: 'sig-new-87654321' }), false)
  assert.throws(() => dealsMatterStateSchema.parse({ bad: true }))

  const summary = summarizeSessionActivity([
    { id: '1', archived: false, running: false, pendingAsk: true, matter: view },
    { id: '2', archived: false, running: true, pendingAsk: false, matter: s0 },
    { id: '3', archived: true, running: false, pendingAsk: true, matter: view },
  ], { asOf: '2026-12-18', ledgerSignature: 'sig-new-87654321' })
  assert.equal(summary.activeCount, 2)
  assert.equal(summary.pendingCount, 1)
  assert.equal(summary.runningCount, 1)
  assert.equal(summary.driftedCount, 1)

  // ask_user_question tool/call -> tool/result matching real DSH toolCallId clears pendingAsk
  const sAsked = foldDealsMatterEvent(s2, {
    type: 'tool/call',
    data: { name: 'ask_user_question', callId: 'call-ask-1' },
  })
  assert.equal(sAsked.pendingAsk, true)
  assert.equal(sAsked.pendingAskCallId, 'call-ask-1')
  const sOtherResult = foldDealsMatterEvent(sAsked, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call-other', source: { kind: 'tool', callId: 'call-other' } } },
  })
  assert.equal(sOtherResult.pendingAsk, true, 'unrelated tool/result must not clear pendingAsk')
  assert.equal(sOtherResult, sAsked, 'unchanged fold must preserve reference identity')
  const sAnswered = foldDealsMatterEvent(sAsked, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call-ask-1', source: { kind: 'tool', callId: 'call-ask-1' } } },
  })
  assert.equal(sAnswered.pendingAsk, false)
  assert.equal(sAnswered.pendingAskCallId, '')

  // turn/end aborted clears pendingAsk
  const sAborted = foldDealsMatterEvent(sAsked, {
    type: 'turn/end',
    data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } },
  })
  assert.equal(sAborted.pendingAsk, false)
  assert.equal(sAborted.pendingAskCallId, '')

  // user/message clears pendingAsk
  const sUserReply = foldDealsMatterEvent(sAsked, {
    type: 'user/message',
    data: { source: { kind: 'user' }, content: [{ type: 'text', text: '继续按 925 万算' }] },
  })
  assert.equal(sUserReply.pendingAsk, false)
  assert.equal(sUserReply.pendingAskCallId, '')
})

test('P1 #2 / P2 #2 / P2 #5: health meta folds to deal with drift, unmatched quoteId returns null, and non-ISO dates do not false-drift', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const healthMeta = buildHealthMeta({ opportunityId: 'OPP-1102', asOf: '2026-12-17' }, snap.health, DEMO, DEMO)
  assert.equal(healthMeta.kind, 'health')
  const folded = foldDealsMatterEvent(INITIAL_DEALS_MATTER, { type: 'tool/result', data: { meta: healthMeta } })
  assert.equal(folded.matterKind, 'deal', 'deals_health meta.kind=health must normalize to matterKind=deal')
  assert.equal(folded.anchorId, 'OPP-1102')
  assert.equal(isSessionDrifted(folded, { asOf: '2026-12-18', ledgerSignature: 'different-sig-00' }), true)

  // Non-ISO lastAsOf must not trigger bogus lexicographical drift
  assert.equal(isSessionDrifted({ ...folded, lastAsOf: '2026/12/18', lastLedgerSignature: 'same' }, { asOf: '2026-12-18', ledgerSignature: 'same' }), false)
  assert.equal(isSessionDrifted({ ...folded, lastAsOf: '2026-2-01', lastLedgerSignature: 'same' }, { asOf: '2026-12-18', ledgerSignature: 'same' }), false)

  // Explicit missing quoteId must return null instead of silently falling back to quotes[0]
  assert.equal(previewPastedQuote('客户压到 935 万', snap, 'BJ-DOES-NOT-EXIST'), null)
  // Non-quote revenue 0 must not coerce null grossMarginBps to 0%
  const zeroRevSnap = {
    ...snap,
    quotes: {
      ...snap.quotes,
      quotes: [{ ...snap.quotes.quotes[0], inputs: { ...snap.quotes.quotes[0].inputs, quoteAmountCents: 0 } }],
    },
  }
  const zeroPreview = previewPastedQuote('质保 3 年', zeroRevSnap, snap.quotes.quotes[0].quoteId)
  assert.ok(zeroPreview)
  assert.equal(zeroPreview.baseMargin, '—')
})

test('previewPastedQuote parses comma-grouped 万 amounts as the whole number (BUG-106)', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quote = snap.quotes.quotes[0]
  const p = previewPastedQuote('客户预算 1,250 万，质保 3 年、垫资 150 天', snap, quote.quoteId)
  assert.ok(p)
  assert.equal(p.simAmountLabel, '1,250 万')
})

test('BUG-536: schemaVersion 2 workflow-audit result folds into dealsMatter and a changed ledger signature can drift', () => {
  const auditMeta: any = buildWorkflowAuditMeta(
    { workflowId: 'wf-fixed-delivery-sow-audit', asOf: '2026-12-18' },
    {
      workflowId: 'wf-fixed-delivery-sow-audit',
      title: '固定包干范围与毛利双岗核查',
      mode: 'dry-run',
      status: 'completed',
      verdict: '不能接',
      dealId: 'OPP-1101',
      dealTitle: '江北机场智慧运维一期',
      customer: '江北机场',
      asOf: '2026-12-18',
      headline: '固定包干范围核查完成',
      steps: [],
      gateReceipts: [],
      evidenceChips: [],
      askUserQuestions: [],
    },
    DEMO,
    DEMO,
  )
  assert.equal(auditMeta.schemaVersion, 2)
  assert.equal(auditMeta.kind, 'workflow-audit')
  const event = { type: 'tool/result', data: { message: { toolCallId: 'call_audit_536' }, meta: auditMeta } }
  assert.equal(
    foldDealsAuditEvent(INITIAL_DEALS_AUDIT, event).entries.length,
    1,
    'fixture: the real v2 workflow-audit meta must already reach the dealsAudit projection',
  )

  const next = foldDealsMatterEvent(INITIAL_DEALS_MATTER, event)
  assert.notEqual(next, INITIAL_DEALS_MATTER, 'BUG-536 schemaVersion 2 workflow-audit result must change dealsMatter')
  assert.equal(next.hasTurns, true, 'BUG-536 schemaVersion 2 workflow-audit result must fold hasTurns')
  assert.equal(next.lastAsOf, auditMeta.asOf, 'BUG-536 schemaVersion 2 workflow-audit result must fold lastAsOf')
  assert.equal(
    next.lastLedgerSignature,
    auditMeta.ledgerSignature,
    'BUG-536 schemaVersion 2 workflow-audit result must fold lastLedgerSignature',
  )
  assert.equal(
    isSessionDrifted(next, { asOf: String(auditMeta.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
    'BUG-536 a dealsMatter projected from a v2 workflow-audit must report drift when the ledger signature changes',
  )
})

test('BUG-536: v1 quote and v2 deal-canvas still fold; unknown v2 kind stays unchanged', () => {
  const v1 = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 1,
        kind: 'quote',
        asOf: '2026-12-18',
        ledgerSignature: 'sig-v1-quote',
        anchorType: 'quote',
        anchorId: 'BJ-2026-1201',
        anchorLabel: '江北机场',
        headline: '8.86% 不能接',
        verdict: '不能接',
        evidenceRouteCompatible: true,
      },
    },
  })
  assert.equal(v1.matterKind, 'quote')
  assert.equal(v1.hasTurns, true)
  assert.equal(v1.lastLedgerSignature, 'sig-v1-quote')

  const v2Canvas = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 2,
        kind: 'deal-canvas',
        anchorType: 'opportunity',
        anchorId: 'OPP-1102',
        anchorLabel: '岚山港',
        title: '岚山港设备数字孪生',
        asOf: '2026-12-18',
        ledgerSignature: 'sig-v2-canvas',
        verdict: '不能接',
        evidenceRouteCompatible: true,
      },
    },
  })
  assert.equal(v2Canvas.matterKind, 'deal')
  assert.equal(v2Canvas.anchorId, 'OPP-1102')
  assert.equal(v2Canvas.hasTurns, true)
  assert.equal(v2Canvas.lastLedgerSignature, 'sig-v2-canvas')

  const unknown = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 2,
        kind: 'unknown-kind',
        asOf: '2026-12-18',
        ledgerSignature: 'sig-unknown',
        verdict: '不能接',
        headline: 'should-not-fold',
      },
    },
  })
  assert.equal(unknown, INITIAL_DEALS_MATTER, 'unknown schemaVersion 2 kind must not fold into dealsMatter')

  const v1Audit = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 1,
        kind: 'workflow-audit',
        workflowId: 'wf-fixed-delivery-sow-audit',
        title: '固定包干范围与毛利双岗核查',
        asOf: '2026-12-18',
        ledgerSignature: 'sig-v1-audit',
        verdict: '不能接',
        headline: '固定包干范围核查完成',
        dealId: 'OPP-1101',
        dealTitle: '江北机场智慧运维一期',
        evidenceRouteCompatible: true,
      },
    },
  })
  assert.equal(v1Audit.hasTurns, true, 'v1 workflow-audit must fold hasTurns')
  assert.equal(v1Audit.lastAsOf, '2026-12-18')
  assert.equal(v1Audit.lastLedgerSignature, 'sig-v1-audit')
  assert.equal(
    isSessionDrifted(v1Audit, { asOf: '2026-12-18', ledgerSignature: 'other-signature-0000' }),
    true,
    'v1 workflow-audit projection must report drift when the ledger signature changes',
  )
})

function foldToolResult(state: typeof INITIAL_DEALS_MATTER, meta: unknown, callId: string) {
  return foldDealsMatterEvent(state, {
    type: 'tool/result',
    data: { message: { toolCallId: callId }, meta },
  })
}

function buildAuditMeta(opts: { dealId?: string; dealTitle?: string }) {
  return buildWorkflowAuditMeta(
    { workflowId: 'wf-fixed-delivery-sow-audit', asOf: '2026-12-18' },
    {
      workflowId: 'wf-fixed-delivery-sow-audit',
      title: '固定包干范围与毛利双岗核查',
      mode: 'dry-run',
      status: 'completed',
      verdict: '不能接',
      ...(opts.dealId ? { dealId: opts.dealId } : {}),
      ...(opts.dealTitle ? { dealTitle: opts.dealTitle } : {}),
      customer: '江北机场',
      asOf: '2026-12-18',
      headline: '固定包干范围核查完成',
      steps: [],
      gateReceipts: [],
      evidenceChips: [],
      askUserQuestions: [],
    },
    DEMO,
    DEMO,
  )
}

test('quote session then workflow-audit with a dealId writes a consistent opportunity anchor', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteMeta: any = buildQuoteMeta({ asOf: '2026-12-18' }, snap.quotes, DEMO, DEMO)
  const quoted = foldToolResult(INITIAL_DEALS_MATTER, quoteMeta, 'call_quote_536_mix')
  assert.equal(quoted.matterKind, 'quote')
  assert.equal(quoted.anchorType, 'quote')
  assert.equal(quoted.anchorId, 'BJ-2026-1201')

  const auditMeta: any = buildAuditMeta({ dealId: 'OPP-1101', dealTitle: '江北机场智慧运维一期' })
  assert.equal(auditMeta.schemaVersion, 2)
  assert.equal(auditMeta.kind, 'workflow-audit')
  assert.equal(auditMeta.dealId, 'OPP-1101')
  assert.equal(auditMeta.anchorType, undefined, 'fixture: real workflow-audit meta currently has no anchorType')

  const audited = foldToolResult(quoted, auditMeta, 'call_audit_536_quote_deal')
  assert.equal(audited.matterKind, 'deal')
  assert.equal(audited.anchorType, 'opportunity', 'quote then audit with dealId must not keep the quote type on an opportunity id')
  assert.equal(audited.anchorId, 'OPP-1101')
  assert.equal(audited.anchorLabel, '江北机场智慧运维一期')
  assert.equal(audited.lastLedgerSignature, auditMeta.ledgerSignature)
  assert.equal(
    isSessionDrifted(audited, { asOf: String(auditMeta.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
  )
})

test('overview session then workflow-audit with a dealId writes a consistent opportunity anchor', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const overviewMeta: any = buildOverviewMeta({ asOf: '2026-12-18' }, snap.overview, DEMO, DEMO)
  const overview = foldToolResult(INITIAL_DEALS_MATTER, overviewMeta, 'call_overview_536_mix')
  assert.equal(overview.matterKind, 'overview')
  assert.equal(overview.anchorType, 'contract')
  assert.equal(overview.anchorId, 'HT-2026-047')

  const auditMeta: any = buildAuditMeta({ dealId: 'OPP-1101', dealTitle: '江北机场智慧运维一期' })
  const audited = foldToolResult(overview, auditMeta, 'call_audit_536_overview_deal')
  assert.equal(audited.matterKind, 'deal')
  assert.equal(audited.anchorType, 'opportunity', 'overview then audit with dealId must not keep the contract type on an opportunity id')
  assert.equal(audited.anchorId, 'OPP-1101')
  assert.equal(audited.anchorLabel, '江北机场智慧运维一期')
})

test('quote session then workflow-audit without a dealId keeps the quote anchor and still updates drift fields', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteMeta: any = buildQuoteMeta({ asOf: '2026-12-18' }, snap.quotes, DEMO, DEMO)
  const quoted = foldToolResult(INITIAL_DEALS_MATTER, quoteMeta, 'call_quote_536_keep')
  const quoteLabel = quoted.anchorLabel

  const auditMeta: any = buildAuditMeta({})
  assert.equal(auditMeta.dealId, undefined, 'fixture: audit without a deal must omit dealId')
  assert.equal(auditMeta.title, '固定包干范围与毛利双岗核查')

  const audited = foldToolResult(quoted, auditMeta, 'call_audit_536_quote_nodeal')
  assert.equal(audited.matterKind, 'deal')
  assert.equal(audited.anchorType, 'quote', 'audit without dealId must not replace the existing quote type')
  assert.equal(audited.anchorId, 'BJ-2026-1201')
  assert.equal(audited.anchorLabel, quoteLabel, 'audit without dealId must not overwrite the quote label with the workflow title')
  assert.equal(audited.lastAsOf, auditMeta.asOf)
  assert.equal(audited.lastLedgerSignature, auditMeta.ledgerSignature)
  assert.equal(audited.lastVerdict, auditMeta.verdict)
  assert.equal(audited.lastHeadline, auditMeta.headline)
  assert.equal(
    isSessionDrifted(audited, { asOf: String(auditMeta.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
  )
})

test('initial session then workflow-audit without a dealId does not invent an opportunity anchor', () => {
  const auditMeta: any = buildAuditMeta({})
  assert.equal(auditMeta.dealId, undefined)

  const audited = foldToolResult(INITIAL_DEALS_MATTER, auditMeta, 'call_audit_536_initial_nodeal')
  assert.equal(audited.hasTurns, true)
  assert.equal(audited.matterKind, 'deal')
  assert.equal(audited.anchorType, 'none', 'audit-only session without dealId must keep anchorType none')
  assert.equal(audited.anchorId, '')
  assert.equal(audited.anchorLabel, '', 'audit-only session without dealId must not invent a label from the workflow title')
  assert.equal(audited.lastAsOf, auditMeta.asOf)
  assert.equal(audited.lastLedgerSignature, auditMeta.ledgerSignature)
  assert.equal(audited.lastVerdict, auditMeta.verdict)
  assert.equal(audited.lastHeadline, auditMeta.headline)
  assert.equal(
    isSessionDrifted(audited, { asOf: String(auditMeta.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
    'audit-only session without dealId must still drift when the ledger signature changes',
  )
})

test('v1 workflow-audit after a quote follows the same mixed-session anchor rules', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteMeta: any = buildQuoteMeta({ asOf: '2026-12-18' }, snap.quotes, DEMO, DEMO)
  const quoted = foldToolResult(INITIAL_DEALS_MATTER, quoteMeta, 'call_quote_536_v1')
  const quoteLabel = quoted.anchorLabel

  const withDeal = foldToolResult(quoted, {
    schemaVersion: 1,
    kind: 'workflow-audit',
    workflowId: 'wf-fixed-delivery-sow-audit',
    title: '固定包干范围与毛利双岗核查',
    asOf: '2026-12-18',
    ledgerSignature: 'sig-v1-audit-deal',
    verdict: '不能接',
    headline: '固定包干范围核查完成',
    dealId: 'OPP-1101',
    dealTitle: '江北机场智慧运维一期',
    evidenceRouteCompatible: true,
  }, 'call_audit_536_v1_deal')
  assert.equal(withDeal.anchorType, 'opportunity')
  assert.equal(withDeal.anchorId, 'OPP-1101')
  assert.equal(withDeal.anchorLabel, '江北机场智慧运维一期')

  const withoutDeal = foldToolResult(quoted, {
    schemaVersion: 1,
    kind: 'workflow-audit',
    workflowId: 'wf-fixed-delivery-sow-audit',
    title: '固定包干范围与毛利双岗核查',
    asOf: '2026-12-18',
    ledgerSignature: 'sig-v1-audit-nodeal',
    verdict: '不能接',
    headline: '固定包干范围核查完成',
    evidenceRouteCompatible: true,
  }, 'call_audit_536_v1_nodeal')
  assert.equal(withoutDeal.anchorType, 'quote')
  assert.equal(withoutDeal.anchorId, 'BJ-2026-1201')
  assert.equal(withoutDeal.anchorLabel, quoteLabel)
  assert.equal(withoutDeal.lastLedgerSignature, 'sig-v1-audit-nodeal')
  assert.equal(
    isSessionDrifted(withoutDeal, { asOf: '2026-12-18', ledgerSignature: 'other-signature-0000' }),
    true,
  )
})

test('schemaVersion 2 deal-canvas with anchorType none clears stale anchorId and label (BUG-107)', () => {
  const s0 = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { meta: { schemaVersion: 1, kind: 'quote', anchorType: 'quote', anchorId: 'BJ-2026-1201', anchorLabel: '江北机场', asOf: '2026-12-18', ledgerSignature: 'sig', headline: 'h', evidenceRouteCompatible: true, verdict: '不能接' } },
  })
  assert.equal(s0.anchorId, 'BJ-2026-1201')
  const s1 = foldDealsMatterEvent(s0, {
    type: 'tool/result',
    data: { meta: { schemaVersion: 2, kind: 'deal-canvas', anchorType: 'none', anchorId: '', anchorLabel: '', title: '某长尾单测算', asOf: '2026-12-18', ledgerSignature: 'sig', verdict: '待核实', confidence: '推断', evidenceRouteCompatible: true } },
  })
  assert.equal(s1.anchorType, 'none')
  assert.equal(s1.anchorId, '')
  assert.equal(s1.anchorLabel, '')
})

test('previewPastedQuote stressLow follows the configured historyDeviationThresholdBps (BUG-119)', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const q = snap.quotes.quotes[0]
  q.historyDeviation.thresholdBps = 3000
  snap.effectiveRules.quote.historyDeviationThresholdBps = 3000
  const p = previewPastedQuote('质保 3 年', snap, q.quoteId)
  assert.ok(p)
  assert.equal(p.stressLow, false)
})

test('isAnchorClosedInSnapshot treats default terminal stage 已签约 as closed (BUG-120)', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const opp = snap.health.opportunities[0]
  const won = { ...snap, health: { ...snap.health, opportunities: snap.health.opportunities.map((o: any, i: number) => i === 0 ? { ...o, stage: '已签约' } : o) } }
  assert.equal(isAnchorClosedInSnapshot(opp.opportunityId, won), true)
})

test('schemaVersion 2 deal-canvas anchored to an opportunity folds to matterKind deal (BUG-121)', () => {
  const s1 = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { meta: { schemaVersion: 2, kind: 'deal-canvas', anchorType: 'opportunity', anchorId: 'OPP-1102', anchorLabel: '岚山港', title: '岚山港设备数字孪生', asOf: '2026-12-18', ledgerSignature: 'sig', verdict: '不能接', confidence: '推断', evidenceRouteCompatible: true } },
  })
  assert.equal(s1.anchorType, 'opportunity')
  assert.equal(s1.matterKind, 'deal')
})

test('BUG-257: previewPastedQuote stressLow matches quote-core evaluateQuoteSandbox rounding', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const q = snap.quotes.quotes[0]
  // Exact deviation = (85004 - 100000) / 100000 = -14.996% -> rounds to -1500 bps
  q.inputs = { ...q.inputs, personDaysHundredths: 85004 }
  q.historyDeviation = {
    thresholdBps: 1500,
    baseline: { personDaysHundredths: 100000 },
  }
  const sb = evaluateQuoteSandbox(q.inputs, { warrantyYears: 3 }, snap.effectiveRules.quote, {
    projectType: '工程',
    sampleSize: 3,
    personDaysHundredths: 100000,
    dayRateCents: q.inputs.dayRateCents,
    durationDays: 180,
    thresholdBps: 1500,
  })
  const preview = previewPastedQuote('质保 3 年', snap, q.quoteId)
  assert.ok(preview)
  assert.equal(sb.historyStress?.triggered, true)
  assert.equal(preview.stressLow, true)
})

test('BUG-258: previewPastedQuote preserves null margin bps instead of coercing to 0', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const q = snap.quotes.quotes[0]
  q.inputs = { ...q.inputs, quoteAmountCents: 0 }
  const preview = previewPastedQuote('质保 3 年', snap, q.quoteId)
  assert.ok(preview)
  assert.equal(preview.baseMargin, '—')
  assert.equal(preview.baseMarginBps, null)
  assert.equal(preview.simMargin, '—')
  assert.equal(preview.simMarginBps, null)
  assert.equal(preview.stressMargin, '—')
  assert.equal(preview.stressMarginBps, null)
})

test('BUG-277: previewPastedQuote parses 账期/首付/预付 matching session-fusion prefill', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const q = snap.quotes.quotes[0]
  const previewTerms = previewPastedQuote('账期 360 天、首付 10%', snap, q.quoteId)
  assert.ok(previewTerms)
  assert.equal(previewTerms.simFundingDays, 360)
  const expected = evaluateSingleQuote(
    { ...q.inputs, fundingDays: 360, advanceRatioBps: 1000 },
    snap.effectiveRules.quote,
  )
  assert.equal(previewTerms.simMarginBps, Number(expected.costs.grossMarginBps))
  assert.equal(previewTerms.simVerdict, expected.verdict)

  const previewPrepay = previewPastedQuote('预付 35.5%', snap, q.quoteId)
  assert.ok(previewPrepay)
  const expectedPrepay = evaluateSingleQuote(
    { ...q.inputs, advanceRatioBps: 3550 },
    snap.effectiveRules.quote,
  )
  assert.equal(previewPrepay.simMarginBps, Number(expectedPrepay.costs.grossMarginBps))
  assert.equal(previewPrepay.simVerdict, expectedPrepay.verdict)
})

test('BUG-441: previewPastedQuote forwards blueprintOverlay (costAdjusters, customClauses, disabledClauseIds) across base, sim, and stress evaluations', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-preview-overlay-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const ovDir = join(dir, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(ovDir, { recursive: true })

    // 1. costAdjusters: 10% revExVat cost matches quote trueMarginBps (-114) across base/sim/stress
    writeFileSync(join(ovDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      costAdjusters: [
        { id: 'ov.extra10', label: '通道与交付缓冲费', kind: 'cost', basis: 'revExVat', rateBps: 1000, enabled: true },
      ],
    }))
    const adjSnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: true })
    const qAdj = adjSnap.quotes.quotes[0]
    assert.ok(qAdj.blueprintOverlay, 'expected blueprintOverlay on snapshot quote')
    const basePreview = previewPastedQuote('质保 2 年', adjSnap, qAdj.quoteId)
    assert.ok(basePreview)
    assert.equal(basePreview.baseMarginBps, qAdj.trueMarginBps)
    assert.equal(basePreview.baseMarginBps, -114)
    assert.equal(basePreview.baseVerdict, qAdj.verdict)

    const simPreview = previewPastedQuote('客户要求含税压到 935 万、质保 3 年、垫资 150 天', adjSnap, qAdj.quoteId)
    assert.ok(simPreview)
    const expSim = evaluateSingleQuote(
      { ...qAdj.inputs, quoteAmountCents: 935_000_000, warrantyYears: 3, fundingDays: 150 },
      adjSnap.effectiveRules.quote,
      qAdj.blueprintOverlay,
    )
    const expStress = evaluateSingleQuote(
      { ...qAdj.inputs, quoteAmountCents: 935_000_000, warrantyYears: 3, fundingDays: 150, personDaysHundredths: 160000 },
      adjSnap.effectiveRules.quote,
      qAdj.blueprintOverlay,
    )
    assert.equal(simPreview.simMarginBps, Number(expSim.costs.grossMarginBps))
    assert.equal(simPreview.simVerdict, expSim.verdict)
    assert.equal(simPreview.stressLow, true)
    assert.equal(simPreview.stressMarginBps, Number(expStress.costs.grossMarginBps))
    assert.equal(simPreview.stressVerdict, expStress.verdict)

    // 2. customClauses + disabledClauseIds: verify overlay clause rules govern verdict (not default rules)
    rmSync(join(ovDir, 'economics.override.json'), { force: true })
    writeFileSync(join(ovDir, 'experience.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      customClauses: [
        {
          id: 'fixed.alwaysWarn',
          label: '必须额外法务会签',
          severity: 'warn',
          when: { metric: 'always', op: 'eq', value: true },
          negotiationScript: '法务审批后方可签单',
          enabled: true,
        },
      ],
    }))
    const clauseSnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: true })
    const qHigh = {
      ...clauseSnap.quotes.quotes[0],
      inputs: {
        ...clauseSnap.quotes.quotes[0].inputs,
        quoteAmountCents: 1_500_000_000,
        warrantyYears: 1,
        fundingDays: 30,
        advanceRatioBps: 5000,
        scopeDefined: true,
      },
    }
    const customClauseSnap = { ...clauseSnap, quotes: { ...clauseSnap.quotes, quotes: [qHigh] } }
    const customPreview = previewPastedQuote('质保 1 年', customClauseSnap, qHigh.quoteId)
    assert.ok(customPreview)
    assert.equal(customPreview.baseVerdict, '有条件接', 'customClauses must flip clean quote to 有条件接')
    assert.equal(customPreview.simVerdict, '有条件接')

    // Disabled clause variant: disabling warranty removes the only non-price blocker on a high-margin 3-year warranty quote
    writeFileSync(join(ovDir, 'experience.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      disabledClauses: ['fixed.warranty'],
    }))
    const disabledSnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: true })
    const qWarranty = {
      ...disabledSnap.quotes.quotes[0],
      inputs: {
        ...disabledSnap.quotes.quotes[0].inputs,
        quoteAmountCents: 1_500_000_000,
        warrantyYears: 3,
        fundingDays: 30,
        advanceRatioBps: 5000,
        scopeDefined: true,
      },
    }
    const disabledQuoteSnap = { ...disabledSnap, quotes: { ...disabledSnap.quotes, quotes: [qWarranty] } }
    const disabledPreview = previewPastedQuote('质保 3 年', disabledQuoteSnap, qWarranty.quoteId)
    assert.ok(disabledPreview)
    assert.equal(disabledPreview.baseVerdict, '能接', 'disabled warranty clause must match overlay verdict 能接')
    assert.equal(disabledPreview.simVerdict, '能接')

    // Negative control: without overlay, same quote hits warranty rule -> 有条件接
    rmSync(join(ovDir, 'experience.override.json'), { force: true })
    const plainSnap: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: true })
    assert.equal(plainSnap.quotes.quotes[0].blueprintOverlay, undefined)
    const qPlain = { ...plainSnap.quotes.quotes[0], inputs: qWarranty.inputs }
    const plainPreview = previewPastedQuote('质保 3 年', { ...plainSnap, quotes: { ...plainSnap.quotes, quotes: [qPlain] } }, qPlain.quoteId)
    assert.ok(plainPreview)
    assert.equal(plainPreview.baseVerdict, '有条件接')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
