import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startMockMcpServer, type MockMcpServerHandle } from '../../tools/mock-mcp/server.ts'
import { buildDealBoard } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'
import { readOriginalEvidence } from '../../packages/dsh-deals-butler/src/engine/evidence-view.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { buildHomeSnapshot, findEvidenceById } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { runScan } from '../../packages/dsh-deals-butler/src/engine/scan.ts'
import {
  autoDraftDomainBindings,
  syncConnectorDomains,
  type ConnectorToolInvoker,
} from '../../packages/dsh-deals-butler/src/engine/connectors/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function createMockInvoker(server: MockMcpServerHandle, serverName: string): ConnectorToolInvoker {
  let sessionId: string | null = null
  return async (qualifiedToolName, args, signal) => {
    const rawName = qualifiedToolName.slice(`mcp__${serverName}__`.length)
    if (!sessionId) {
      const init = await fetch(server.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'hybrid-test', version: '0.1.0' } },
        }),
      })
      sessionId = init.headers.get('mcp-session-id') ?? 's1'
    }
    const res = await fetch(server.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': sessionId },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name: rawName, arguments: args } }),
      signal,
    })
    const payload = await res.json() as { result?: unknown }
    return payload.result
  }
}

async function syncAllCnErp(dir: string, server: MockMcpServerHandle): Promise<void> {
  const invoker = createMockInvoker(server, 'sim_erp')
  const drafted = autoDraftDomainBindings('sim_erp', [
    { qualifiedName: 'mcp__sim_erp__crm_query_deals', samplePayload: await invoker('mcp__sim_erp__crm_query_deals', {}) },
    { qualifiedName: 'mcp__sim_erp__erp_query_contracts', samplePayload: await invoker('mcp__sim_erp__erp_query_contracts', {}) },
    { qualifiedName: 'mcp__sim_erp__erp_query_receivables', samplePayload: await invoker('mcp__sim_erp__erp_query_receivables', {}) },
    { qualifiedName: 'mcp__sim_erp__crm_query_quotes', samplePayload: await invoker('mcp__sim_erp__crm_query_quotes', {}) },
    { qualifiedName: 'mcp__sim_erp__docs_list_meeting_notes', samplePayload: await invoker('mcp__sim_erp__docs_list_meeting_notes', {}) },
  ])
  const res = await syncConnectorDomains(dir, {
    sourceId: 'sim_erp',
    providerLabel: '企业销售系统（模拟只读 MCP）',
    readOnlyVerified: true,
    bindings: drafted.bindings,
    mapping: drafted.mappingConfig,
  }, invoker)
  assert.equal(res.ok, true, `sync failed: ${!res.ok ? res.message : ''}`)
}

test('Wave 2 Pure-Cloud Mode (0 local CSVs): all 9 exits (scan/overview/health/quote/dealBoard/home/evidence) work seamlessly with verified remote L1', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-pure-cloud-'))
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    await syncAllCnErp(dir, server)

    const scan = await runScan(dir, { asOf: '2026-12-17' })
    const oppTable = scan.tables.find((t) => t.name === 'opportunities')
    const contractTable = scan.tables.find((t) => t.name === 'contracts')
    const recvTable = scan.tables.find((t) => t.name === 'receivables')
    const quoteTable = scan.tables.find((t) => t.name === 'quotes')
    assert.equal(oppTable?.status, 'read')
    assert.equal(contractTable?.status, 'read')
    assert.equal(recvTable?.status, 'read')
    assert.equal(quoteTable?.status, 'read')
    assert.equal(scan.ready.risk, true, 'pure-cloud L1 must make risk ready')

    const overview = await runOverview(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(overview.figures.signedCents, 620_000_000, 'HT-CLOUD-099 signed ¥6,200,000')
    assert.equal(overview.collections.available, true)
    if (overview.collections.available) {
      assert.equal(overview.collections.overdueCents, 126_000_000, 'HT-CLOUD-099 overdue ¥1,260,000')
    }

    const health = await runHealth(dir, { asOf: '2026-12-17' })
    const opp1101 = health.opportunities.find((o) => o.opportunityId === 'OPP-1101')
    const oppCloud = health.opportunities.find((o) => o.opportunityId === 'OPP-CLOUD-2001')
    assert.ok(opp1101, 'OPP-1101 must appear in pure-cloud health')
    assert.ok(oppCloud, 'OPP-CLOUD-2001 must appear in pure-cloud health')
    const compRisk = oppCloud.risks.find((r) => r.id === 'competitor')
    assert.equal(compRisk?.state, '已发现', `expected verified remote L1 competitor risk, got ${JSON.stringify(compRisk)}`)
    const compEv = compRisk?.evidence?.[0] as { kind?: string; verified?: boolean; provenanceHeader?: { untrustedExternal?: boolean } } | undefined
    assert.equal(compEv?.verified, true)
    assert.equal(compEv?.kind, 'remote-document')
    assert.equal(compEv?.provenanceHeader?.untrustedExternal, true)

    const quotes = await runQuotes(dir, { asOf: '2026-12-17' })
    assert.ok(quotes.quotes.some((q) => q.quoteId === 'QT-CLOUD-301'), 'cloud quote QT-CLOUD-301 must evaluate')

    const board = await buildDealBoard(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.ok(board.deals.some((d) => d.id === 'OPP-CLOUD-2001'), 'cloud deal must appear on 眼前生意 dealBoard')
    assert.ok(board.deals.some((d) => d.id === 'HT-CLOUD-099' || d.sourceId === 'HT-CLOUD-099' || d.sourceId === 'OPP-CLOUD-2001'))

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snap.remoteCache.configured, true)
    // Open remote-table evidence for BOTH 商机表.csv AND 合同.csv / 报价单.csv
    const cloudDeal = snap.dealBoard.deals.find((d) => d.id === 'OPP-CLOUD-2001')
    assert.ok(cloudDeal, 'home snapshot dealBoard must include OPP-CLOUD-2001')
    const tableEvId = cloudDeal.evidences.find((e) => e.kind === 'remote-table' && e.evidenceId)?.evidenceId
    assert.ok(tableEvId, 'cloud deal must carry verifiable remote-table evidenceId')
    const evNode = findEvidenceById(snap, tableEvId)
    assert.ok(evNode)
    const opened = await readOriginalEvidence(dir, { ...evNode })
    assert.equal(opened.ok, true)
    assert.equal((opened as { provenanceHeader?: { untrustedExternal?: boolean } }).provenanceHeader?.untrustedExternal, true)

    // Remote contract table evidence opens cleanly (no longer restricted to 商机表.csv only)
    const contractEv = overview.figureEvidence.signed.find((e) => e.file === '缓存/L0/合同.csv')
    assert.ok(contractEv, 'overview must carry remote 合同.csv evidence')
    const openedContract = await readOriginalEvidence(dir, { ...contractEv })
    assert.equal(openedContract.ok, true, `remote contract evidence failed to open: ${JSON.stringify(openedContract)}`)
  } finally {
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Wave 2 Hybrid Mode: zero split-brain between DealBoard & Agent tools, prefer-newer-verified vs prefer-local conflict disclosure, and cloud-only deals', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-hybrid-'))
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    cpSync(DEMO, dir, { recursive: true })
    // Sync right now (fetchedAt >= local mtime, readOnlyVerified = true)
    await syncAllCnErp(dir, server)

    const snapNewer = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    const healthNewer = await runHealth(dir, { asOf: '2026-12-17' })
    const opp1101Health = healthNewer.opportunities.find((o) => o.opportunityId === 'OPP-1101')
    const opp1101Board = snapNewer.dealBoard.deals.find((d) => d.id === 'OPP-1101')
    const oppCloudBoard = snapNewer.dealBoard.deals.find((d) => d.id === 'OPP-CLOUD-2001')
    const oppCloudHealth = healthNewer.opportunities.find((o) => o.opportunityId === 'OPP-CLOUD-2001')

    // Cloud-only deal appears identically on DealBoard and deals_health
    assert.ok(oppCloudBoard, 'OPP-CLOUD-2001 must appear on 眼前生意')
    assert.ok(oppCloudHealth, 'OPP-CLOUD-2001 must appear in deals_health')
    assert.equal(oppCloudBoard.amountCents, 880_000_000)
    assert.equal(oppCloudHealth.amountCents, 880_000_000)

    // Overlapping OPP-1101 under default prefer-newer-verified: primary is 1350万 AND conflict discloses local 1200万 vs remote 1350万 (+150万)
    assert.equal(opp1101Health?.amountCents, 1_350_000_000, 'prefer-newer-verified must select fresher verified remote 1350万')
    assert.equal(opp1101Board?.amountCents, 1_350_000_000, 'DealBoard and deals_health must agree on OPP-1101 primary amount')
    const conflict = snapNewer.remoteCache.conflicts.find((c) => c.dealId === 'OPP-1101')
    assert.ok(conflict, 'OPP-1101 conflict must be disclosed side-by-side')
    assert.equal(conflict.localSource.amountCents, 1_200_000_000)
    assert.equal(conflict.remoteSource.amountCents, 1_350_000_000)
    assert.equal(conflict.deltaCents, 150_000_000)
    assert.equal(opp1101Board?.remoteConflict?.deltaCents, 150_000_000)
    assert.equal(opp1101Board?.remoteConflict?.localSource.amountCents, 1_200_000_000)
    assert.equal(opp1101Board?.remoteConflict?.remoteSource.amountCents, 1_350_000_000)

    // Switch 数据源映射.json preference to prefer-local -> primary becomes local 1200万 while conflict stays disclosed!
    writeFileSync(join(dir, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      sourceId: 'sim_erp',
      sourceLabel: '企业销售系统',
      targetTable: '销售/商机表',
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      unmappedBehavior: 'degrade-to-unknown',
      conflictPreference: 'prefer-local',
      fields: {
        id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '商机ID', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '商机名称', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '金额', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: '已见预算口', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: '已见决策人', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
      },
      stageMap: { 商务谈判: '商务谈判' },
    }, null, 2), 'utf8')
    const snapLocal = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    const opp1101LocalBoard = snapLocal.dealBoard.deals.find((d) => d.id === 'OPP-1101')
    assert.equal(opp1101LocalBoard?.amountCents, 1_200_000_000, 'prefer-local must keep local 1200万 as primary')
    assert.equal(snapLocal.remoteCache.conflicts.find((c) => c.dealId === 'OPP-1101')?.deltaCents, 150_000_000, 'conflict must remain disclosed under prefer-local')
  } finally {
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Post-review P1-1/P2-2 guards: home preserves provenanceHeader on remote L1 risk evidence, frontmatter fallback hydrates header & verified=false, and alias match does NOT swallow new deals for existing customer', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-postrev-hybrid-'))
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    cpSync(DEMO, dir, { recursive: true })
    await syncAllCnErp(dir, server)

    // 1. P1-1: home.ts preserves provenanceHeader on remote L1 risk evidence attached to OPP-CLOUD-2001
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    const cloudDeal = snap.dealBoard.deals.find((d) => d.id === 'OPP-CLOUD-2001')
    assert.ok(cloudDeal, 'OPP-CLOUD-2001 must exist on dealBoard')
    const remoteDocEv = cloudDeal.evidences.find((e) => e.kind === 'remote-document')
    assert.ok(remoteDocEv, 'OPP-CLOUD-2001 must expose remote-document risk evidence on dealBoard')
    assert.equal(remoteDocEv.provenanceHeader?.untrustedExternal, true, 'home.ts must preserve provenanceHeader on remote L1 evidence')
    assert.ok((remoteDocEv.provenanceHeader?.providerLabel ?? '').length > 0)

    // 2. P1-1: readOriginalEvidence hydrates provenanceHeader from frontmatter when omitted & respects verified: false
    const openedFallback = await readOriginalEvidence(dir, {
      kind: 'remote-document',
      file: remoteDocEv.file,
      locator: '远端纪要',
      excerpt: '竞品',
      verified: false,
    }) as { ok?: boolean; verified?: boolean; provenanceHeader?: { providerLabel?: string; untrustedExternal?: boolean } }
    assert.equal(openedFallback.ok, true)
    assert.equal(openedFallback.verified, false, 'readOriginalEvidence must preserve verified: false')
    assert.equal(openedFallback.provenanceHeader?.untrustedExternal, true)
    assert.equal(
      openedFallback.provenanceHeader?.providerLabel,
      remoteDocEv.provenanceHeader?.providerLabel,
      'must hydrate providerLabel from L1 frontmatter',
    )

    // 2b. >32 KiB remote L1 document emits BOTH top-level truncated:true AND provenanceHeader.truncated:true
    const bigRel = '缓存/L1/big-truncated-note.md'
    writeFileSync(join(dir, bigRel), `---\nproviderLabel: "企业会议纪要"\nfetchedAt: "2026-12-30T10:00:00Z"\nreadOnlyVerified: true\n---\n\n${'长会议纪要内容。'.repeat(2500)}\n`, 'utf8')
    const openedBig = await readOriginalEvidence(dir, {
      kind: 'remote-document',
      file: bigRel,
      locator: '远端长纪要',
      excerpt: '长会议纪要内容',
      verified: true,
    }) as { ok?: boolean; truncated?: boolean; provenanceHeader?: { truncated?: boolean } }
    assert.equal(openedBig.ok, true)
    assert.equal(openedBig.truncated, true, 'real >32 KiB remote L1 must emit top-level truncated:true')
    assert.equal(openedBig.provenanceHeader?.truncated, true, 'real >32 KiB remote L1 must emit provenanceHeader.truncated:true')

    // 3. P2-2: Confirmed alias aligns alias match, but a brand-new deal for the SAME customer stays distinct (not swallowed into OPP-1101)
    writeFileSync(join(dir, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      sourceId: 'sim_erp',
      sourceLabel: '企业销售系统',
      targetTable: '销售/商机表',
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      unmappedBehavior: 'degrade-to-unknown',
      conflictPreference: 'prefer-newer-verified',
      aliases: [{ alias: '上海江北国际机场', entityId: 'OPP-1101', confirmed: true }],
      fields: {
        id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '商机ID', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '商机名称', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '金额', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
      },
      stageMap: { 商务谈判: '商务谈判' },
    }, null, 2), 'utf8')
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-NEW-999,江北机场二期扩容,江北机场,周敏,5000000,商务谈判,2027-03-31,是,是',
    ].join('\n') + '\n', 'utf8')
    const snapAlias = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.ok(snapAlias.dealBoard.deals.some((d) => d.id === 'OPP-1101'), 'local OPP-1101 preserved')
    assert.ok(snapAlias.dealBoard.deals.some((d) => d.id === 'OPP-NEW-999'), 'brand-new deal for same customer must NOT be swallowed into OPP-1101')
  } finally {
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
