/**
 * Durable session-matter invariant guards for the round-2 hunt P1s (BUG-536..538).
 *
 * BUG-536 is a regular test() after the fold fix. BUG-537/538 are promoted to
 * regular test() so the red/green repair can land.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import {
  INITIAL_DEALS_MATTER,
  foldDealsMatterEvent,
  isSessionDrifted,
  previewPastedQuote,
} from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import {
  INITIAL_DEALS_AUDIT,
  foldDealsAuditEvent,
} from '../../packages/dsh-deals-butler/src/engine/workflow-audit-core.ts'
import {
  SANDBOX_INPUT_BOUNDS,
  formatWanFromCents,
  parsePercentInputToBps,
  parseStrictInt,
  parseWanInputToCents,
} from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  buildHealthMeta,
  buildOverviewMeta,
  buildQuoteMeta,
} from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'
import { buildWorkflowAuditMeta } from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'
import { find, hookReact, loadPlugin, mount } from '../helpers/client-hooks.ts'
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

test('BUG-536: schemaVersion 2 workflow-audit results fold into dealsMatter and a changed ledger signature can drift', () => {
  // Real v2 workflow-audit presentation meta (the exact producer the tool uses).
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
  assert.equal(
    next.hasTurns,
    true,
    'BUG-536 schemaVersion 2 workflow-audit result must fold into dealsMatter (hasTurns stayed false)',
  )
  assert.equal(
    next.lastAsOf,
    auditMeta.asOf,
    'BUG-536 schemaVersion 2 workflow-audit result must fold lastAsOf into dealsMatter',
  )
  assert.equal(
    next.lastLedgerSignature,
    auditMeta.ledgerSignature,
    'BUG-536 schemaVersion 2 workflow-audit result must fold lastLedgerSignature into dealsMatter',
  )
  assert.equal(
    isSessionDrifted(next, { asOf: String(auditMeta.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
    'BUG-536 a dealsMatter projected from a v2 workflow-audit must report drift when the ledger signature changes',
  )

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
  assert.equal(v1.matterKind, 'quote', 'v1 quote meta must still fold')
  assert.equal(v1.hasTurns, true)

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
  assert.equal(v2Canvas.matterKind, 'deal', 'v2 deal-canvas must still fold')
  assert.equal(v2Canvas.anchorId, 'OPP-1102')

  const unknown = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: {
      meta: {
        schemaVersion: 2,
        kind: 'unknown-kind',
        asOf: '2026-12-18',
        ledgerSignature: 'sig-unknown',
        verdict: '不能接',
      },
    },
  })
  assert.equal(unknown, INITIAL_DEALS_MATTER, 'unknown schemaVersion 2 kind must not fold into dealsMatter')
})

test('BUG-536: mixed sessions keep a consistent dealsMatter anchor after workflow-audit', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteMeta: any = buildQuoteMeta({ asOf: '2026-12-18' }, snap.quotes, DEMO, DEMO)
  const overviewMeta: any = buildOverviewMeta({ asOf: '2026-12-18' }, snap.overview, DEMO, DEMO)
  const auditWithDeal: any = buildWorkflowAuditMeta(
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
  const auditWithoutDeal: any = buildWorkflowAuditMeta(
    { workflowId: 'wf-fixed-delivery-sow-audit', asOf: '2026-12-18' },
    {
      workflowId: 'wf-fixed-delivery-sow-audit',
      title: '固定包干范围与毛利双岗核查',
      mode: 'dry-run',
      status: 'completed',
      verdict: '不能接',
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

  const quoted = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_quote_536_guard' }, meta: quoteMeta },
  })
  const overview = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_overview_536_guard' }, meta: overviewMeta },
  })

  const quoteThenDeal = foldDealsMatterEvent(quoted, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_audit_536_guard_quote_deal' }, meta: auditWithDeal },
  })
  assert.equal(quoteThenDeal.anchorType, 'opportunity')
  assert.equal(quoteThenDeal.anchorId, 'OPP-1101')
  assert.equal(quoteThenDeal.anchorLabel, '江北机场智慧运维一期')

  const overviewThenDeal = foldDealsMatterEvent(overview, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_audit_536_guard_overview_deal' }, meta: auditWithDeal },
  })
  assert.equal(overviewThenDeal.anchorType, 'opportunity')
  assert.equal(overviewThenDeal.anchorId, 'OPP-1101')

  const quoteThenNoDeal = foldDealsMatterEvent(quoted, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_audit_536_guard_quote_nodeal' }, meta: auditWithoutDeal },
  })
  assert.equal(quoteThenNoDeal.anchorType, quoted.anchorType)
  assert.equal(quoteThenNoDeal.anchorId, quoted.anchorId)
  assert.equal(quoteThenNoDeal.anchorLabel, quoted.anchorLabel)
  assert.equal(quoteThenNoDeal.lastLedgerSignature, auditWithoutDeal.ledgerSignature)
  assert.equal(
    isSessionDrifted(quoteThenNoDeal, { asOf: String(auditWithoutDeal.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
  )

  const initialNoDeal = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_audit_536_guard_initial_nodeal' }, meta: auditWithoutDeal },
  })
  assert.equal(initialNoDeal.anchorType, 'none')
  assert.equal(initialNoDeal.anchorId, '')
  assert.equal(initialNoDeal.anchorLabel, '')
  assert.equal(initialNoDeal.hasTurns, true)
  assert.equal(
    isSessionDrifted(initialNoDeal, { asOf: String(auditWithoutDeal.asOf), ledgerSignature: 'other-signature-0000' }),
    true,
  )
})

test('BUG-537: v1 quote→overview and quote→health clear lastVerdict so hover never pairs it with the new anchor', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteMeta: any = buildQuoteMeta({ asOf: '2026-12-18' }, snap.quotes, DEMO, DEMO)
  const overviewMeta: any = buildOverviewMeta({ asOf: '2026-12-18' }, snap.overview, DEMO, DEMO)
  const healthMeta: any = buildHealthMeta({ opportunityId: 'OPP-1102', asOf: '2026-12-17' }, snap.health, DEMO, DEMO)

  const quoted = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_quote_537' }, meta: quoteMeta },
  })
  assert.equal(quoted.anchorId, 'BJ-2026-1201')
  assert.equal(quoted.lastVerdict, '不能接')

  const overview = foldDealsMatterEvent(quoted, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_overview_537' }, meta: overviewMeta },
  })
  assert.equal(overview.matterKind, 'overview')
  assert.equal(overview.anchorType, 'contract')
  assert.equal(overview.anchorId, 'HT-2026-047')

  // The sidebar hover digest is `lastVerdict · lastHeadline` next to anchorLabel.
  const plugin: any = loadPlugin()
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    get: () => undefined,
    locale: { register: () => () => {}, bind: () => (k: string) => k },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  })
  plugin.fusionStore.setSnapshotData({ ...snap, ok: true, shellMode: 'standalone' })
  const hover = regs.find((entry: any) =>
    entry.opts.name === 'sidebar.session.row.hover' && entry.opts.id === 'deals-matter-digest')
  assert.ok(hover, 'fixture: the sidebar.session.row.hover digest slot must be registered')
  const session = {
    id: 's-537',
    blank: false,
    running: false,
    projectionValues: { agentPreset: 'deals', dealsMatter: overview },
  }
  const html = renderToStaticMarkup(React.createElement(hover.comp, {
    sessionId: 's-537',
    t: (key: string) => key,
    useSessions: (selector: any) => selector({ ids: ['s-537'], byId: { 's-537': session } }),
  }))
  assert.match(html, /宁海化工（HT-2026-047）/, 'fixture: the hover digest must render the overview contract anchor')
  assert.doesNotMatch(
    html,
    /不能接/,
    'BUG-537 v1 quote→overview hover digest must not show the stale quote verdict 不能接 on the new contract anchor 宁海化工（HT-2026-047）',
  )

  assert.equal(
    overview.lastVerdict,
    '',
    'BUG-537 v1 quote→overview must clear lastVerdict instead of pairing it with the new contract anchor',
  )

  const health = foldDealsMatterEvent(quoted, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_health_537' }, meta: healthMeta },
  })
  assert.equal(health.anchorId, 'OPP-1102')
  assert.equal(
    health.lastVerdict,
    '',
    'BUG-537 v1 quote→health must clear lastVerdict instead of pairing it with the new opportunity anchor',
  )
})

test('BUG-538: out-of-bounds pasted terms either refuse a preview or prefill a sandbox-valid draft that matches it', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const quoteId: string = snap.quotes.quotes[0].quoteId

  interface OutOfBoundsPasteCase {
    readonly label: string
    readonly text: string
    readonly previewValue: ((preview: any) => string) | null
    readonly validate: (prefill: any) => { ok: boolean; value?: number; reason?: string }
    readonly actualValue: (value: number) => string
  }

  const cases: OutOfBoundsPasteCase[] = [
    {
      label: '质保 101 年',
      text: '江北机场 质保 101 年',
      previewValue: (preview: any) => String(preview.simWarrantyYears),
      validate: (prefill: any) => parseStrictInt(
        String(prefill?.warrantyYears ?? ''),
        SANDBOX_INPUT_BOUNDS.warrantyYearsMin,
        SANDBOX_INPUT_BOUNDS.warrantyYearsMax,
        '质保年数',
      ),
      actualValue: (value: number) => String(value),
    },
    {
      label: '垫资 36501 天',
      text: '江北机场 垫资 36501 天',
      previewValue: (preview: any) => String(preview.simFundingDays),
      validate: (prefill: any) => parseStrictInt(
        String(prefill?.fundingDays ?? ''),
        SANDBOX_INPUT_BOUNDS.fundingDaysMin,
        SANDBOX_INPUT_BOUNDS.fundingDaysMax,
        '垫资天数',
      ),
      actualValue: (value: number) => String(value),
    },
    {
      label: '首付 150%',
      text: '江北机场 首付 150%',
      previewValue: null,
      validate: (prefill: any) => parsePercentInputToBps(String(prefill?.advancePct ?? '')),
      actualValue: (value: number) => `${value} bps`,
    },
    {
      label: '金额 100000000 万',
      text: '江北机场 客户出 100000000 万',
      previewValue: (preview: any) => String(preview.simAmountLabel),
      validate: (prefill: any) => parseWanInputToCents(String(prefill?.quoteWan ?? '')),
      actualValue: (value: number) => formatWanFromCents(value),
    },
  ]

  for (const item of cases) {
    const preview: any = previewPastedQuote(item.text, snap, quoteId)
    // Refusing to show a conclusion for an out-of-bounds term is a valid fix.
    if (preview === null) continue

    const prefill = readPasteToSandboxPrefill(item.text, snap)
    const parsed = item.validate(prefill)
    assert.ok(
      parsed.ok,
      `BUG-538 out-of-bounds paste prefill diverges: "${item.label}" preview shows ${preview.simVerdict} but the sandbox parser rejects its Paste-to-Sandbox prefill ${JSON.stringify(prefill)} (${String(parsed.reason)})`,
    )
    if (item.previewValue !== null) {
      assert.equal(
        item.actualValue(Number(parsed.value)),
        item.previewValue(preview),
        `BUG-538 out-of-bounds paste prefill diverges: "${item.label}" preview value does not match the sandbox-validated prefill value`,
      )
    }
  }

  // Boundary control: the legal maximum stays previewable.
  const atMax: any = previewPastedQuote('质保 100 年', snap, quoteId)
  assert.ok(atMax, 'boundary control: 质保 100 年 must still produce a preview')
  assert.equal(atMax.simWarrantyYears, SANDBOX_INPUT_BOUNDS.warrantyYearsMax)

  const legalPrefill = readPasteToSandboxPrefill('江北机场 质保 100 年', snap)
  assert.equal(
    String(legalPrefill?.warrantyYears ?? ''),
    '100',
    'BUG-538 legal paste prefill must use the same sandbox-valid warranty years as the preview',
  )
})

/**
 * Drive the real Paste-to-Sandbox button on `conversation.input.dock` and return
 * the pending sandbox prefill it hands to the sandbox tab.
 */
function readPasteToSandboxPrefill(text: string, snap: any): any {
  const plugin: any = loadPlugin(hookReact)
  const regs: any[] = []
  const t = (key: string) => key
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  plugin.fusionStore.setSnapshotData(snap)
  const slot = regs.find((entry: any) => entry.opts.name === 'conversation.input.dock')
  assert.ok(slot, 'fixture: conversation.input.dock must be registered')
  const useSessions = (selector: any) => selector({
    ids: ['s-538'],
    byId: { 's-538': { id: 's-538', blank: true, running: false, projectionValues: { agentPreset: 'deals' } } },
  })
  const useSession = (selector: any) => selector({ sessionId: 's-538', blank: true, running: false })
  const view = mount(slot.comp, {
    sessionId: 's-538',
    t,
    useSessions,
    useSession,
    useInput: (selector: any) => selector({ draft: text, attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  })
  try {
    const preview = find(view.element, (el: any) => el.props?.['data-testid'] === 'deals-preflight-preview')
    assert.ok(preview, 'fixture: the out-of-bounds paste must expose the preflight preview')
    const button = find(view.element, (el: any) => el.props?.['data-testid'] === 'deals-paste-to-sandbox-btn')
    assert.ok(button, 'fixture: the preflight preview must expose the Paste-to-Sandbox button')
    view.act(() => button.props.onClick())
    const prefill = plugin.fusionStore.getSnapshot().pendingSandboxPrefill
    assert.ok(prefill, 'fixture: clicking Paste-to-Sandbox must set pendingSandboxPrefill')
    return prefill
  } finally {
    view.unmount()
  }
}
