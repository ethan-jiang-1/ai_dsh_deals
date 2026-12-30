import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { BOSS_BANNED_JARGON, createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createConnectorIntakeView } from '../../packages/dsh-deals-butler/src/client/connector-intake-view.ts'
import { createConfigBayView } from '../../packages/dsh-deals-butler/src/client/config-bay-view.ts'
import { createDealBoardViews } from '../../packages/dsh-deals-butler/src/client/deal-board-view.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { createEvidenceWorkbench } from '../../packages/dsh-deals-butler/src/client/evidence-workbench.ts'
import { createSessionStore } from '../../packages/dsh-deals-butler/src/client/session-store/index.ts'
import type { DealBoardItem, DealBoardProjection } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'

const require = createRequire(import.meta.url)
const React = require('react')

function makeT(lang: 'zh' | 'en') {
  const dict: Record<string, unknown> = lang === 'en' ? en : zh
  return (key: string): string => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) {
      cur = cur && typeof cur === 'object' && Object.hasOwn(cur, p) ? (cur as Record<string, unknown>)[p] : undefined
    }
    return typeof cur === 'string' ? cur : key
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

function assertNoBannedJargon(text: string, label: string): void {
  const lower = text.toLowerCase()
  for (const term of BOSS_BANNED_JARGON) {
    assert.equal(lower.includes(term.toLowerCase()), false, `${label} leaked banned boss jargon "${term}"`)
  }
}

test('Wave 4 Client: connectorStore executes real Host probe -> commit -> sync -> session-scope -> undo via fetch with CSRF intents', async () => {
  const calls: Array<{ url: string; method: string; intent: string | null; body: unknown }> = []
  const origFetch = globalThis.fetch
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const headers = init?.headers as Record<string, string> | undefined
    const intent = headers?.['x-deals-butler-intent'] ?? null
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null
    calls.push({ url, method, intent, body })
    if (url.includes('/deals-butler/connector-probe')) {
      return new Response(JSON.stringify({
        ok: true,
        serverName: 'sim_erp',
        displayName: '企业销售系统',
        url: 'http://127.0.0.1:4310/mcp',
        instructionsWarning: null,
        readTools: [
          { rawName: 'crm_query_deals', qualifiedName: 'mcp__sim_erp__crm_query_deals', description: 'Read deals', hash: 'a'.repeat(64) },
        ],
        blockedWriteTools: [
          { rawName: 'crm_delete_deal', qualifiedName: 'mcp__sim_erp__crm_delete_deal', description: 'Delete deal' },
        ],
        bindings: [{ domain: 'opportunities', toolName: 'mcp__sim_erp__crm_query_deals', unit: 'wan' }],
        mappingDraft: {
          schemaVersion: 1,
          sourceId: 'sim_erp',
          sourceLabel: '企业销售系统',
          targetTable: '销售/商机表',
          unit: 'wan',
          amountMultiplierToCents: 1_000_000,
          unmappedBehavior: 'degrade-to-unknown',
          fields: {
            id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '项目编号', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '单子叫啥', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '甲方', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '金额（万元）', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '进度', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
            decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
          },
          stageMap: { 快签了: '商务谈判' },
        },
        previewRows: [{ 项目编号: 'OPP-CLOUD-2001', 单子叫啥: '星河二期', 甲方: '星河数科', '金额（万元）': '880', 进度: '快签了' }],
        dryRunAlert: null,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('/deals-butler/connector-commit') || url.includes('/deals-butler/connector-sync') || url.includes('/deals-butler/connector-undo')) {
      const isUndo = url.includes('/connector-undo')
      return new Response(JSON.stringify({
        ok: true,
        message: isUndo ? '已撤销' : '已生效并同步',
        runtime: {
          servers: isUndo ? [] : [{ serverName: 'sim_erp', displayName: '企业销售系统', transport: 'streamable-http', url: 'http://127.0.0.1:4310/mcp', enabled: true, status: 'connected', managed: true, toolLoading: 'eager' }],
          liveTools: isUndo ? [] : [{ serverName: 'sim_erp', rawName: 'crm_query_deals', qualifiedName: 'mcp__sim_erp__crm_query_deals', description: 'Read deals', readOnly: true, allowedByPolicy: true, liveHash: 'a'.repeat(64), pinnedHash: 'a'.repeat(64), driftDetected: false }],
          quarantinedServers: [],
          policy: { allowedMcpTools: isUndo ? [] : ['mcp__sim_erp__crm_query_deals'], allowedMcpResourceServers: isUndo ? [] : ['sim_erp'] },
          mapping: null,
          remoteCacheMeta: isUndo ? null : { providerLabel: '企业销售系统', fetchedAt: '2026-12-30T09:30:00Z', readOnlyVerified: true },
          sessionExcludedServers: [],
          history: { canUndo: !isUndo, historyCount: isUndo ? 0 : 1, lastSavedAt: isUndo ? null : '2026-12-30T09:30:00Z' },
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('/deals-butler/connector-session-scope')) {
      return new Response(JSON.stringify({ ok: true, sessionId: 'sess-1', excludedServers: ['sim_erp'] }), { status: 200 })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }) as typeof fetch

  try {
    const fusionStore = createSessionStore()
    const cs = createConnectorOverlayStore(fusionStore) as unknown as {
      getSnapshot: () => Record<string, unknown>
      probeWizardEndpoint: (input: { serverName: string; displayName?: string; url: string; credentialRef?: string }) => Promise<{ ok: boolean }>
      commitWizardLive: () => Promise<{ ok: boolean }>
      toggleSourceForTurn: (id: string, sessionId?: string) => void
      undoHostConnectorLive: () => Promise<{ ok: boolean }>
    }
    const probeRes = await cs.probeWizardEndpoint({ serverName: 'sim_erp', displayName: '企业销售系统', url: 'http://127.0.0.1:4310/mcp' })
    assert.equal(probeRes.ok, true)
    assert.equal(calls.some((c) => c.url.includes('/deals-butler/connector-probe') && c.intent === 'probe-connector'), true)

    const commitRes = await cs.commitWizardLive()
    assert.equal(commitRes.ok, true)
    assert.equal(calls.some((c) => c.url.includes('/deals-butler/connector-commit') && c.intent === 'commit-connector-wizard'), true)
    const snapAfterCommit = cs.getSnapshot()
    assert.equal((snapAfterCommit.hostHistory as { canUndo?: boolean })?.canUndo, true)

    cs.toggleSourceForTurn('custom-sim_erp', 'sess-1')
    assert.equal(calls.some((c) => c.url.includes('/deals-butler/connector-session-scope') && c.intent === 'save-session-connector-scope'), true)

    const undoRes = await cs.undoHostConnectorLive()
    assert.equal(undoRes.ok, true)
    assert.equal(calls.some((c) => c.url.includes('/deals-butler/connector-undo') && c.intent === 'undo-connector'), true)
  } finally {
    globalThis.fetch = origFetch
  }
})

test('Wave 4 V10 Views: DealBoardHome cloud strip/conflict badges, DealBriefDrawer side-by-side compare, Tab 1 boss-language cloud card, and Tab 3 live wizard pass zero-jargon and EN zero-CJK', () => {
  const ui = createUiPrimitives(React)
  const fusionStore = createSessionStore()
  const cs = createConnectorOverlayStore(fusionStore)
  const { DealBoardHome } = createDealBoardViews(React, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(React, ui, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
  })
  const IntakeView = createConnectorIntakeView(React, ui, cs)
  const ConfigBayView = createConfigBayView(React, ui, cs)

  const hybridDeal: DealBoardItem = {
    id: 'OPP-1101',
    sourceOrigin: 'hybrid',
    remoteConflict: {
      id: 'conflict-remote-OPP-1101',
      selectedSide: 'remote',
      localSource: { label: '本机表格', amountCents: 1_200_000_000, stage: '商务谈判', updatedAt: '2026-12-17' },
      remoteSource: { label: '企业销售系统', amountCents: 1_350_000_000, stage: '商务谈判', updatedAt: '2026-12-30T09:30:00Z', verified: true },
      deltaCents: 150_000_000,
      conflictNote: '差额 +150万',
      remoteEvidenceId: 'ev_0123456789abcdef0123',
    },
    name: '江北机场智慧运维一期',
    displayName: '江北机场智慧运维一期',
    disambiguationTag: null,
    customer: '江北机场',
    owner: '周敏',
    stage: 'negotiating',
    stageCode: 'opp-stage',
    stageText: '商务谈判',
    amountCents: 1_350_000_000,
    quoteId: null,
    quoteAmountCents: null,
    expectedDate: '2026-12-31',
    signedDate: null,
    decisionMakerSeen: '是',
    decisionMakerStatus: 'yes',
    budgetSeen: '是',
    budgetStatus: 'yes',
    missingCondition: '',
    tone: 'ok',
    archetypeId: 'fixed-delivery',
    hasV2Workflow: false,
    primaryWorkflowId: null,
    healthLabel: '健康',
    healthCode: 'healthy',
    flaggedRiskCount: 0,
    unknownRiskCount: 0,
    risks: [],
    quoteSummary: null,
    payments: [],
    receivedCents: null,
    scheduledOutstandingCents: null,
    overdueCents: null,
    maxOverdueDays: 0,
    unscheduledCents: null,
    qualification: [],
    pastMeta: null,
    evidences: [],
  }
  const cloudDeal: DealBoardItem = {
    ...hybridDeal,
    id: 'OPP-CLOUD-2001',
    sourceOrigin: 'remote',
    remoteConflict: undefined,
    name: '星河数据中心二期',
    displayName: '星河数据中心二期',
    customer: '星河数科',
    amountCents: 880_000_000,
  }
  const board: DealBoardProjection = {
    asOf: '2026-12-30',
    quarter: '2026Q4',
    deals: [hybridDeal, cloudDeal],
    cashSummary: {
      receivedCents: null,
      scheduledOutstandingCents: null,
      overdueCents: null,
      unscheduledCents: null,
      activeContractTotalCents: null,
      quarterSignedCents: null,
      priorActiveContractsCents: null,
      futureSignedContractsCents: null,
      quarterGapCents: null,
      negotiatingTotalCents: 2_230_000_000,
      exploringTotalCents: 0,
      negotiatingCount: 2,
      exploringCount: 0,
      activeCount: 0,
      activeContractCount: 0,
      pastCount: 0,
      reconciliation: { available: false, items: [] },
    },
    cashTimeline: [],
    calmLead: { runningCount: 2, urgentFocus: [], quietCount: 2 },
    tableAvailability: { targets: false, opportunities: true, contracts: false, receivables: false, quotes: false, history: false },
    l1ContractSourcesRead: 0,
    unknowns: [],
  }
  const snapshotData = {
    ok: true,
    asOf: '2026-12-30',
    quarter: '2026Q4',
    dealBoard: board,
    remoteCache: {
      configured: true,
      sources: [{ id: 'sim_erp', providerLabel: '企业销售系统', fetchedAt: '2026-12-30T09:30:00Z', readOnlyVerified: true, state: 'fresh', file: '缓存/L0/商机表.csv' }],
      conflicts: [{ id: 'c1', dealId: 'OPP-1101' }],
      documents: [],
      skipped: [],
    },
  }

  // 1. DealBoardHome (ZH): shows cloud strip + conflict badge + cloud badge, ZERO banned boss jargon
  const zhT = makeT('zh')
  const boardZhHtml = renderToStaticMarkup(React.createElement(DealBoardHome, {
    t: zhT,
    board,
    snapshotData,
    onSelectDeal: () => {},
  }))
  assert.ok(boardZhHtml.includes('v8-remote-source-strip'), 'DealBoardHome must render cloud source strip')
  assert.ok(boardZhHtml.includes('v8-deal-conflict-badge'), 'DealBoardHome must render calm conflict badge on OPP-1101')
  assert.ok(boardZhHtml.includes('v8-deal-remote-badge'), 'DealBoardHome must render calm cloud badge on OPP-CLOUD-2001')
  assertNoBannedJargon(stripTags(boardZhHtml), 'DealBoardHome ZH')

  // 2. DealBriefDrawer (ZH): renders side-by-side local vs cloud comparison + open remote evidence button
  const drawerZhHtml = renderToStaticMarkup(React.createElement(DealBriefDrawer, {
    t: zhT,
    deal: hybridDeal,
    allDeals: board.deals,
    data: snapshotData,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  }))
  assert.ok(drawerZhHtml.includes('v8-drawer-conflict-compare'), 'DealBriefDrawer must render side-by-side conflict box')
  assert.ok(drawerZhHtml.includes('v8-drawer-open-remote-ev'), 'DealBriefDrawer must render open-remote-evidence button')
  assertNoBannedJargon(stripTags(drawerZhHtml), 'DealBriefDrawer ZH')

  // 3. ConfigBayView Tab 3 Perspective A renders real live wizard (wizard-server-name, wizard-endpoint-url, wizard-probe-btn)
  const bayZhHtml = renderToStaticMarkup(React.createElement(ConfigBayView, {
    t: zhT,
    state: cs.getSnapshot(),
    snapshot: snapshotData as never,
    inline: true,
  }))
  assert.ok(bayZhHtml.includes('bay-live-wizard'), 'Tab 3 Perspective A must render real live wizard')
  assert.ok(bayZhHtml.includes('wizard-probe-btn'), 'Tab 3 Perspective A must expose real probe button')

  // 4. IntakeView (Tab 1) in EN has ZERO CJK chrome when remote cloud source is connected
  const enT = makeT('en')
  const intakeState = {
    ...cs.getSnapshot(),
    hostManagedServers: [{ serverName: 'sim_erp', displayName: 'Enterprise Sales', transport: 'streamable-http', url: 'http://127.0.0.1:4310/mcp', enabled: true, status: 'connected', managed: true, toolLoading: 'eager' }],
    hostHistory: { canUndo: true, historyCount: 1, lastSavedAt: '2026-12-30T09:30:00Z' },
  }
  const intakeEnHtml = renderToStaticMarkup(React.createElement(IntakeView, {
    t: enT,
    state: intakeState,
    snapshot: { ok: true, remoteCache: { configured: true, sources: [{ id: 'sim_erp', providerLabel: 'Enterprise Sales', fetchedAt: '2026-12-30T09:30:00Z', readOnlyVerified: true, state: 'fresh', file: '缓存/L0/商机表.csv' }], conflicts: [], documents: [], skipped: [] } },
    inline: true,
  }))
  assert.ok(intakeEnHtml.includes('intake-connected-cloud-list'), 'Tab 1 must render connected cloud business system list')
  assert.ok(intakeEnHtml.includes('intake-sync-now-btn'), 'Tab 1 must render 1-click sync button')
  assert.ok(intakeEnHtml.includes('intake-undo-btn'), 'Tab 1 must render 1-click undo button')
  const enText = stripTags(intakeEnHtml)
  assert.equal(/[\u4e00-\u9fff]/.test(enText), false, `EN Tab 1 leaked CJK: ${enText.slice(0, 260)}`)
  assertNoBannedJargon(enText, 'Tab 1 EN')

  // 5. OriginalContent renders provenanceHeader and truncation notice even when truncated is only inside provenanceHeader
  const { OriginalContent } = createEvidenceWorkbench(React, ui, fusionStore)
  const origHtml = renderToStaticMarkup(React.createElement(OriginalContent, {
    t: zhT,
    result: {
      ok: true,
      verified: true,
      kind: 'document',
      text: '客户确认月底签单。',
      provenanceHeader: {
        providerLabel: '企业销售系统',
        fetchedAt: '2026-12-30T09:30:00Z',
        readOnlyVerified: true,
        untrustedExternal: true,
        truncated: true,
      },
    },
  }))
  assert.ok(origHtml.includes('original-provenance-header'), 'OriginalContent must render provenanceHeader banner')
  assert.ok(origHtml.includes('企业销售系统'))
  assert.ok(origHtml.includes('32 KiB'), 'OriginalContent must show 32 KiB truncation notice from provenanceHeader.truncated')
  assert.equal(zh.bayPerspectiveAi.includes('演示'), false, 'Perspective A tab label must not call live wizard a demo sample')
  assert.equal(en.bayPerspectiveAi.toLowerCase().includes('demo'), false, 'EN Perspective A tab label must not call live wizard a demo sample')

  // 6. Tab 3 Perspective B renders Rug-Pull quarantine banner & re-pin action
  const quarantineState = {
    ...cs.getSnapshot(),
    configPerspective: 'it' as const,
    configTab: 'firewall' as const,
    hostQuarantinedServers: ['sim_erp'],
    hostLiveTools: [{
      serverName: 'sim_erp',
      rawName: 'crm_query_deals',
      qualifiedName: 'mcp__sim_erp__crm_query_deals',
      description: 'Mutated',
      readOnly: true,
      allowedByPolicy: false,
      liveHash: 'b'.repeat(64),
      pinnedHash: 'a'.repeat(64),
      driftDetected: true,
    }],
  }
  const bayItHtml = renderToStaticMarkup(React.createElement(ConfigBayView, {
    t: zhT,
    state: quarantineState,
    snapshot: snapshotData as never,
    inline: true,
  }))
  assert.ok(bayItHtml.includes('bay-quarantine-banner'), 'Tab 3 IT must render Rug-Pull quarantine banner')
  assert.ok(bayItHtml.includes('bay-repin-policy-btn'), 'Tab 3 IT must expose 1-click re-pin button')
  assert.ok(bayItHtml.includes('bay-save-policy-btn'), 'Tab 3 Firewall tab must expose save policy button')
})

test('Post-review P1-2/P1-3/P2-1/P2-3 UI guards: EN zero-CJK on DealBoard/Drawer/Tab 1 action banner, per-session toggle isolation, draft probe invalidation, and runtime epoch safety', async () => {
  const ui = createUiPrimitives(React)
  const fusionStore = createSessionStore()
  const cs = createConnectorOverlayStore(fusionStore)
  const { DealBoardHome } = createDealBoardViews(React, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(React, ui, {
    QuoteSandboxPanel: () => null,
    OriginalContent: () => null,
  })
  const IntakeView = createConnectorIntakeView(React, ui, cs)

  // 1. EN DealBoardHome + DealBriefDrawer localize local label ('Local sheet') & stage names ('Negotiating') with zero CJK
  const enDeal: DealBoardItem = {
    id: 'OPP-1101',
    sourceOrigin: 'hybrid',
    remoteConflict: {
      id: 'conflict-remote-OPP-1101',
      selectedSide: 'remote',
      localSource: { label: '本机表格', amountCents: 1_200_000_000, stage: '商务谈判', updatedAt: '2026-12-17' },
      remoteSource: { label: 'Enterprise Sales', amountCents: 1_350_000_000, stage: '商务谈判', updatedAt: '2026-12-30T09:30:00Z', verified: true },
      deltaCents: 150_000_000,
      conflictNote: 'Delta +1.5M',
      remoteEvidenceId: 'ev_0123456789abcdef0123',
    },
    name: 'North Airport Smart Ops',
    displayName: 'North Airport Smart Ops',
    disambiguationTag: null,
    customer: 'North Airport',
    owner: 'Alex',
    stage: 'negotiating',
    stageCode: 'opp-stage',
    stageText: 'Negotiating',
    amountCents: 1_350_000_000,
    quoteId: null,
    quoteAmountCents: null,
    expectedDate: '2026-12-31',
    signedDate: null,
    decisionMakerSeen: 'Yes',
    decisionMakerStatus: 'yes',
    budgetSeen: 'Yes',
    budgetStatus: 'yes',
    missingCondition: '',
    tone: 'ok',
    archetypeId: 'fixed-delivery',
    hasV2Workflow: false,
    primaryWorkflowId: null,
    healthLabel: 'Healthy',
    healthCode: 'healthy',
    flaggedRiskCount: 0,
    unknownRiskCount: 0,
    risks: [],
    quoteSummary: null,
    payments: [],
    receivedCents: null,
    scheduledOutstandingCents: null,
    overdueCents: null,
    maxOverdueDays: 0,
    unscheduledCents: null,
    qualification: [],
    pastMeta: null,
    evidences: [],
  }
  const enBoard: DealBoardProjection = {
    asOf: '2026-12-30',
    quarter: '2026Q4',
    deals: [enDeal],
    cashSummary: {
      receivedCents: null,
      scheduledOutstandingCents: null,
      overdueCents: null,
      unscheduledCents: null,
      activeContractTotalCents: null,
      quarterSignedCents: null,
      priorActiveContractsCents: null,
      futureSignedContractsCents: null,
      quarterGapCents: null,
      negotiatingTotalCents: 1_350_000_000,
      exploringTotalCents: 0,
      negotiatingCount: 1,
      exploringCount: 0,
      activeCount: 0,
      activeContractCount: 0,
      pastCount: 0,
      reconciliation: { available: false, items: [] },
    },
    cashTimeline: [],
    calmLead: { runningCount: 1, urgentFocus: [], quietCount: 1 },
    tableAvailability: { targets: false, opportunities: true, contracts: false, receivables: false, quotes: false, history: false },
    l1ContractSourcesRead: 0,
    unknowns: [],
  }
  const enT = makeT('en')
  const enSnap = {
    ok: true,
    asOf: '2026-12-30',
    quarter: '2026Q4',
    dealBoard: enBoard,
    remoteCache: {
      configured: true,
      sources: [{ id: 'sim_erp', providerLabel: 'Enterprise Sales', fetchedAt: '2026-12-30T09:30:00Z', readOnlyVerified: true, state: 'fresh', file: '缓存/L0/商机表.csv' }],
      conflicts: [{ id: 'c1', dealId: 'OPP-1101' }],
      documents: [],
      skipped: [],
    },
  }
  const enBoardText = stripTags(renderToStaticMarkup(React.createElement(DealBoardHome, {
    t: enT,
    board: enBoard,
    snapshotData: enSnap,
    onSelectDeal: () => {},
  })))
  assert.equal(/[\u4e00-\u9fff]/.test(enBoardText), false, `EN DealBoardHome leaked CJK: ${enBoardText}`)
  assertNoBannedJargon(enBoardText, 'DealBoardHome EN')

  const enDrawerText = stripTags(renderToStaticMarkup(React.createElement(DealBriefDrawer, {
    t: enT,
    deal: enDeal,
    allDeals: [enDeal],
    data: enSnap,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })))
  assert.equal(/[\u4e00-\u9fff]/.test(enDrawerText), false, `EN DealBriefDrawer leaked CJK: ${enDrawerText}`)
  assert.ok(enDrawerText.includes('Local sheet'), 'EN DealBriefDrawer must localize 本机表格 to Local sheet')
  assertNoBannedJargon(enDrawerText, 'DealBriefDrawer EN')

  // 2. Tab 1 hostActionStatus renders localized message (zero raw Chinese / zero MCP jargon)
  for (const status of [
    { kind: 'ok' as const, action: 'sync' as const },
    { kind: 'ok' as const, action: 'undo' as const },
    { kind: 'err' as const, action: 'sync' as const, code: 'MCP_ERROR' },
  ]) {
    const intakeEnText = stripTags(renderToStaticMarkup(React.createElement(IntakeView, {
      t: enT,
      state: {
        ...cs.getSnapshot(),
        hostManagedServers: [{ serverName: 'sim_erp', displayName: 'Enterprise Sales', transport: 'streamable-http', url: 'http://127.0.0.1:4310/mcp', enabled: true, status: 'connected', managed: true, toolLoading: 'eager' }],
        hostActionMessage: '原始中文 MCP 消息不应在 Tab 1 露出',
        hostActionError: 'MCP 服务器 500 错误',
        hostActionStatus: status,
      },
      snapshot: { ok: true, remoteCache: { configured: false, sources: [], conflicts: [], documents: [], skipped: [] } },
      inline: true,
    })))
    assert.equal(/[\u4e00-\u9fff]/.test(intakeEnText), false, `Tab 1 EN action status leaked CJK: ${intakeEnText}`)
    assertNoBannedJargon(intakeEnText, `Tab 1 EN status=${status.kind}/${status.action}`)
  }

  // 3. Per-session toggle isolation (Session A vs Session B) + draft change invalidates liveProbeResult + monotonic hostRuntimeEpoch
  const origFetch = globalThis.fetch
  const slowGetRef: { resolve: ((r: Response) => void) | null } = { resolve: null }
  const scopePosts: Array<{ sessionId: string; excludedServers: string[] }> = []
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url.includes('/deals-butler/connector-runtime')) {
      return new Promise<Response>((resolve) => { slowGetRef.resolve = resolve })
    }
    if (url.includes('/deals-butler/connector-probe')) {
      return new Response(JSON.stringify({
        ok: true,
        serverName: 'sim_erp',
        displayName: 'Enterprise Sales',
        url: 'http://127.0.0.1:4310/mcp',
        readTools: [{ rawName: 'crm_query_deals', qualifiedName: 'mcp__sim_erp__crm_query_deals', description: 'Read', hash: 'a'.repeat(64) }],
        blockedWriteTools: [],
        bindings: [{ domain: 'opportunities', toolName: 'mcp__sim_erp__crm_query_deals', unit: 'wan' }],
        previewRows: [{ 项目编号: 'LIVE-999', 单子叫啥: 'Live Deal', '金额（万元）': '555', 进度: '快签了', 客户名称: 'Live Co' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('/deals-butler/connector-commit')) {
      return new Response(JSON.stringify({
        ok: true,
        message: 'committed',
        runtime: {
          servers: [{ serverName: 'sim_erp', displayName: 'Enterprise Sales', transport: 'streamable-http', url: 'http://127.0.0.1:4310/mcp', enabled: true, status: 'connected', managed: true, toolLoading: 'eager' }],
          liveTools: [],
          quarantinedServers: [],
          policy: null,
          mapping: null,
          remoteCacheMeta: null,
          sessionExcludedServers: [],
          history: { canUndo: true, historyCount: 1, lastSavedAt: '2026-12-30T10:00:00Z' },
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('/deals-butler/connector-session-scope')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { sessionId: string; excludedServers: string[] }
      scopePosts.push(body)
      return new Response(JSON.stringify({ ok: true, ...body }), { status: 200 })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }) as typeof fetch

  try {
    const f2 = createSessionStore()
    f2.setSnapshotData({ ok: true, shellMode: 'standalone' } as never)
    const store = createConnectorOverlayStore(f2)
    store.syncWithShell()

    // Probe -> getMappingDryRun prefers liveProbeResult.previewRows
    await store.probeWizardEndpoint({ serverName: 'sim_erp', url: 'http://127.0.0.1:4310/mcp' })
    const dryRun = store.getMappingDryRun()
    assert.equal(dryRun.previewRows[0]?.id, 'LIVE-999', 'getMappingDryRun must prefer liveProbeResult.previewRows')

    // Start slow GET before commit -> commit completes -> slow GET resolves late -> must NOT clobber newer commit!
    const slowGetPromise = store.syncHostConnectorRuntime()
    await store.commitWizardLive()
    assert.equal(store.getSnapshot().hostManagedServers.length, 1)
    slowGetRef.resolve?.(new Response(JSON.stringify({
      ok: true,
      servers: [],
      liveTools: [],
      quarantinedServers: [],
      policy: null,
      mapping: null,
      remoteCacheMeta: null,
      sessionExcludedServers: [],
      history: { canUndo: false, historyCount: 0, lastSavedAt: null },
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const slowApplied = await slowGetPromise
    assert.equal(slowApplied, false, 'stale GET started before commit must be ignored by hostRuntimeEpoch')
    assert.equal(store.getSnapshot().hostManagedServers.length, 1, 'stale GET must not wipe committed server')

    // Per-session isolation: toggle sim_erp OFF in sess-A -> sess-B stays checked!
    store.toggleSourceForTurn('custom-sim_erp', 'sess-A')
    const menuItems = f2.getSnapshot().seamExtensions?.inputMenuSourcesSection?.items ?? []
    const simItem = menuItems.find((i) => i.id === 'src-toggle-custom-sim_erp')
    assert.ok(simItem)
    assert.equal(simItem.isCheckedForSession?.('sess-A'), false, 'sess-A must see sim_erp excluded')
    assert.equal(simItem.isCheckedForSession?.('sess-B'), true, 'sess-B must stay unaffected by sess-A exclusion')
    assert.deepEqual(scopePosts[0], { sessionId: 'sess-A', excludedServers: ['sim_erp'] })

    // Restore via item.onSelect('sess-A') (DealsComposerDock × path)
    simItem.onSelect('sess-A')
    const simItemAfter = f2.getSnapshot().seamExtensions?.inputMenuSourcesSection?.items.find((i) => i.id === 'src-toggle-custom-sim_erp')
    assert.equal(simItemAfter?.isCheckedForSession?.('sess-A'), true)
    assert.deepEqual(scopePosts[1], { sessionId: 'sess-A', excludedServers: [] })

    // Editing wizardUrl invalidates liveProbeResult
    assert.ok(store.getSnapshot().liveProbeResult)
    store.setAdvancedDraft({ wizardUrl: 'http://127.0.0.1:4311/mcp' })
    assert.equal(store.getSnapshot().liveProbeResult, null, 'changing wizardUrl must invalidate stale liveProbeResult')

    // Switching to IT Console or Hub tab refreshes Host connector runtime so live Rug-Pull quarantine appears without reload
    let runtimeGetCount = 0
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input)
      if (url.includes('/deals-butler/connector-runtime')) {
        runtimeGetCount += 1
        return new Response(JSON.stringify({
          ok: true,
          servers: [{ serverName: 'sim_erp', displayName: 'Enterprise Sales', transport: 'streamable-http', url: 'http://127.0.0.1:4310/mcp', enabled: true, status: 'quarantined', managed: true, toolLoading: 'eager' }],
          liveTools: [],
          quarantinedServers: ['sim_erp'],
          policy: null,
          mapping: null,
          remoteCacheMeta: null,
          sessionExcludedServers: [],
          history: { canUndo: true, historyCount: 1, lastSavedAt: '2026-12-30T10:00:00Z' },
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }) as typeof fetch

    assert.equal(store.getSnapshot().hostRuntimeLoaded, true)
    assert.deepEqual(store.getSnapshot().hostQuarantinedServers, [])
    store.setConfigPerspective('it')
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(runtimeGetCount, 1, 'setConfigPerspective(it) must refresh /deals-butler/connector-runtime')
    assert.deepEqual(store.getSnapshot().hostQuarantinedServers, ['sim_erp'], 'quarantinedServers must surface immediately on IT perspective switch')

    store.setHubTab('sources')
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(runtimeGetCount, 2, 'setHubTab must refresh /deals-butler/connector-runtime')
  } finally {
    globalThis.fetch = origFetch
  }
})
