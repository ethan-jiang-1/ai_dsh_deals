import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startMockMcpServer, type MockMcpServerHandle } from '../../tools/mock-mcp/server.ts'
import { computeToolCatalogHash } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import {
  autoDraftDomainBindings,
  commitConnectorWizardBundle,
  loadConnectorHistorySummary,
  loadManagedMcpServers,
  loadSessionConnectorScopes,
  neutralizeCsvCell,
  safeL1Filename,
  saveManagedMcpServers,
  saveSessionConnectorScope,
  syncConnectorDomains,
  undoConnectorTransaction,
  type ConnectorToolInvoker,
  type DomainSyncBinding,
} from '../../packages/dsh-deals-butler/src/engine/connectors/index.ts'

function createDirectMockInvoker(server: MockMcpServerHandle, serverName: string): {
  invoker: ConnectorToolInvoker
  listRawTools: () => Promise<Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>>
} {
  let sessionId: string | null = null
  async function ensureInit(): Promise<string> {
    if (sessionId) return sessionId
    const res = await fetch(server.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'wave2-test', version: '0.1.0' } },
      }),
    })
    sessionId = res.headers.get('mcp-session-id') ?? 's1'
    return sessionId
  }

  return {
    async listRawTools() {
      const sid = await ensureInit()
      const res = await fetch(server.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': sid },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      })
      const payload = await res.json() as { result?: { tools?: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> } }
      return payload.result?.tools ?? []
    },
    async invoker(qualifiedToolName, args, signal) {
      const prefix = `mcp__${serverName}__`
      if (!qualifiedToolName.startsWith(prefix)) {
        throw new Error(`unexpected server prefix for ${qualifiedToolName}`)
      }
      const rawName = qualifiedToolName.slice(prefix.length)
      const sid = await ensureInit()
      const res = await fetch(server.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': sid },
        body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name: rawName, arguments: args } }),
        signal,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const payload = await res.json() as { result?: unknown; error?: { message?: string } }
      if (payload.error) throw new Error(payload.error.message ?? 'MCP error')
      return payload.result
    },
  }
}

test('Wave 2 connectors store: validates SSRF/secrets/symlinks, persists LRU session scopes, and executes single-bundle atomic undo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-store-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-w2-outside-'))
  try {
    // Reject SSRF & plaintext secret in server save
    const badSsrf = await saveManagedMcpServers(dir, [{
      serverName: 'erp',
      displayName: 'ERP',
      transport: 'streamable-http',
      url: 'http://169.254.169.254/latest/meta-data/',
      enabled: true,
    }])
    assert.equal(badSsrf.ok, false)

    const badSecret = await saveManagedMcpServers(dir, [{
      serverName: 'erp',
      displayName: 'ERP',
      transport: 'streamable-http',
      url: 'https://crm.example.com/mcp',
      credentialRef: 'sk-live-secret1234567890',
      enabled: true,
    }])
    assert.equal(badSecret.ok, false)

    // Session scopes persist across reload and enforce LRU <= 256
    for (let i = 0; i < 260; i += 1) {
      const res = await saveSessionConnectorScope(dir, `sess-${String(i).padStart(3, '0')}`, i % 2 === 0 ? ['crm'] : [])
      assert.equal(res.ok, true)
    }
    const scopes = await loadSessionConnectorScopes(dir)
    assert.ok(Object.keys(scopes.sessions).length <= 256, `expected LRU <= 256, got ${Object.keys(scopes.sessions).length}`)
    assert.deepEqual(scopes.sessions['sess-258']?.excludedServers, ['crm'])

    // Single-bundle wizard commit + ONE click undo cleanly removes all created connector files & caches
    const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
    try {
      const { invoker, listRawTools } = createDirectMockInvoker(server, 'sim_erp')
      const rawTools = await listRawTools()
      const readTools = rawTools.filter((t) => /^(?:crm_query|erp_query|docs_list)/.test(t.name))
      const hashes: Record<string, string> = Object.create(null)
      const allowedTools: string[] = []
      for (const t of readTools) {
        const qName = `mcp__sim_erp__${t.name}`
        allowedTools.push(qName)
        hashes[qName] = computeToolCatalogHash({ name: qName, description: t.description, parameters: t.inputSchema })
      }
      const bindings = autoDraftDomainBindings('sim_erp', [
        { qualifiedName: 'mcp__sim_erp__crm_query_deals', samplePayload: await invoker('mcp__sim_erp__crm_query_deals', {}) },
        { qualifiedName: 'mcp__sim_erp__erp_query_contracts', samplePayload: await invoker('mcp__sim_erp__erp_query_contracts', {}) },
        { qualifiedName: 'mcp__sim_erp__erp_query_receivables', samplePayload: await invoker('mcp__sim_erp__erp_query_receivables', {}) },
        { qualifiedName: 'mcp__sim_erp__crm_query_quotes', samplePayload: await invoker('mcp__sim_erp__crm_query_quotes', {}) },
        { qualifiedName: 'mcp__sim_erp__docs_list_meeting_notes', samplePayload: await invoker('mcp__sim_erp__docs_list_meeting_notes', {}) },
      ])
      assert.ok(bindings.bindings.length >= 5, `expected 5 auto-drafted bindings, got ${bindings.bindings.length}`)

      const commitRes = await commitConnectorWizardBundle(dir, {
        servers: [{
          serverName: 'sim_erp',
          displayName: '模拟企业系统',
          transport: 'streamable-http',
          url: server.url,
          enabled: true,
        }],
        policy: {
          allowedMcpTools: allowedTools,
          allowedMcpResourceServers: ['sim_erp'],
          toolCatalogHashes: hashes,
          requireToolCatalogHash: true,
        },
        mapping: bindings.mappingConfig,
      }, {
        runSync: true,
        invoker,
        providerLabel: '模拟企业系统',
        sourceId: 'sim_erp',
        readOnlyVerified: true,
      })
      assert.equal(commitRes.ok, true, `commit failed: ${!commitRes.ok ? commitRes.message : ''}`)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), true)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '合同.csv')), true)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '回款计划.csv')), true)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '报价单.csv')), true)
      assert.ok(readdirSync(join(dir, '缓存', 'L1')).length >= 2)
      assert.equal((await loadManagedMcpServers(dir)).servers.length, 1)
      assert.equal((await loadConnectorHistorySummary(dir)).canUndo, true)

      // ONE undo restores everything cleanly
      const undoRes = await undoConnectorTransaction(dir)
      assert.equal(undoRes.ok, true)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), false)
      assert.equal(existsSync(join(dir, '缓存', 'L0', '合同.csv')), false)
      assert.equal(existsSync(join(dir, 'readonly-guard-policy.json')), false)
      assert.equal(existsSync(join(dir, '数据源映射.json')), false)
      assert.equal((await loadManagedMcpServers(dir)).servers.length, 0)
      assert.equal(server.getStats().writeAttemptCount, 0)
    } finally {
      await server.close()
    }

    // Symlink in 缓存/ is rejected fail-closed
    rmSync(join(dir, '缓存'), { recursive: true, force: true })
    mkdirSync(outside, { recursive: true })
    symlinkSync(outside, join(dir, '缓存'))
    const symSync = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: '模拟',
      readOnlyVerified: true,
      bindings: [],
    }, async () => ({ records: [] }))
    assert.equal(symSync.ok, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('Wave 2 sync engine: heterogeneous en-saas nested pagination, SWR partial-failure preservation, and adversarial sync hardening', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-sync-'))
  try {
    // 1. en-saas heterogeneous nested { data: { items }, paging: { nextCursor } }
    const enServer = await startMockMcpServer({ schema: 'en-saas', port: 0 })
    try {
      const { invoker } = createDirectMockInvoker(enServer, 'sf_cloud')
      const drafted = autoDraftDomainBindings('sf_cloud', [
        { qualifiedName: 'mcp__sf_cloud__salesforce_list_opportunities', samplePayload: await invoker('mcp__sf_cloud__salesforce_list_opportunities', {}) },
        { qualifiedName: 'mcp__sf_cloud__netsuite_list_invoices', samplePayload: await invoker('mcp__sf_cloud__netsuite_list_invoices', {}) },
        { qualifiedName: 'mcp__sf_cloud__netsuite_list_receivables', samplePayload: await invoker('mcp__sf_cloud__netsuite_list_receivables', {}) },
        { qualifiedName: 'mcp__sf_cloud__notion_search_notes', samplePayload: await invoker('mcp__sf_cloud__notion_search_notes', {}) },
      ])
      const res = await syncConnectorDomains(dir, {
        sourceId: 'sf_cloud',
        providerLabel: 'Global SaaS CRM',
        readOnlyVerified: true,
        bindings: drafted.bindings,
        mapping: drafted.mappingConfig,
      }, invoker)
      assert.equal(res.ok, true, `en-saas sync failed: ${!res.ok ? res.message : ''}`)
      const oppCsv = readFileSync(join(dir, '缓存', 'L0', '商机表.csv'), 'utf8')
      assert.ok(oppCsv.includes('SF-CLOUD-3001'), 'page 1 deal missing')
      assert.ok(oppCsv.includes('SF-CLOUD-3002'), 'page 2 paginated deal missing')
      assert.ok(oppCsv.includes('商务谈判'), 'Negotiation must map to 商务谈判')
      assert.ok(oppCsv.includes('方案报价'), 'Proposal must map to 方案报价')

      // SWR partial failure: receivables fails with 500 -> old 回款计划.csv preserved + status='stale-cache'
      const prevRecv = readFileSync(join(dir, '缓存', 'L0', '回款计划.csv'), 'utf8')
      assert.ok(prevRecv.includes('NS-2026-801'))
      enServer.setAdversarialModes({ failModes: { receivables: '500' } })
      const partialRes = await syncConnectorDomains(dir, {
        sourceId: 'sf_cloud',
        providerLabel: 'Global SaaS CRM',
        readOnlyVerified: true,
        bindings: drafted.bindings,
        mapping: drafted.mappingConfig,
      }, invoker)
      assert.equal(partialRes.ok, true, 'partial domain failure must succeed with SWR degradation')
      assert.equal(readFileSync(join(dir, '缓存', 'L0', '回款计划.csv'), 'utf8'), prevRecv, 'stale receivables cache must be preserved')
      const meta = JSON.parse(readFileSync(join(dir, '缓存', 'L0', '来源元数据.json'), 'utf8')) as {
        domains?: Record<string, { status?: string }>
      }
      assert.equal(meta.domains?.receivables?.status, 'stale-cache')
      assert.equal(meta.domains?.opportunities?.status, 'fresh')
    } finally {
      await enServer.close()
    }

    // 2. Adversarial cn-erp tests: traversal, frontmatter injection, CSV formula, oversized, foreign currency, bad unit
    const advDir = mkdtempSync(join(tmpdir(), 'deals-w2-adv-'))
    const cnServer = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
    try {
      writeFileSync(join(advDir, '规则.json'), '{"sentinel":true}\n', 'utf8')
      const { invoker } = createDirectMockInvoker(cnServer, 'sim_erp')
      const oppBinding: DomainSyncBinding = {
        domain: 'opportunities',
        toolName: 'mcp__sim_erp__crm_query_deals',
        recordsPath: 'records',
        unit: 'wan',
        fields: {
          id: '项目编号',
          name: '单子叫啥',
          customer: '甲方',
          owner: '负责人',
          amount: '金额（万元）',
          stage: '进度',
          expectedClose: '预计签约日',
          decisionMakerSeen: '决策人确认',
          budgetSeen: '预算确认',
        },
        stageMap: { 快签了: '商务谈判', 方案评审中: '方案报价' },
      }
      const l1Binding: DomainSyncBinding = {
        domain: 'l1',
        toolName: 'mcp__sim_erp__docs_list_meeting_notes',
        recordsPath: 'documents',
      }

      // 2a. traversal + frontmatter-inject + csv-formula
      cnServer.setAdversarialModes({
        failModes: { opportunities: 'csv-formula', l1: 'traversal' },
      })
      const r1 = await syncConnectorDomains(advDir, {
        sourceId: 'sim_erp',
        providerLabel: '模拟系统',
        readOnlyVerified: false,
        bindings: [oppBinding, l1Binding],
      }, invoker)
      assert.equal(r1.ok, true)
      assert.equal(readFileSync(join(advDir, '规则.json'), 'utf8'), '{"sentinel":true}\n', 'traversal docId MUST NEVER overwrite 规则.json')
      const l1Files = readdirSync(join(advDir, '缓存', 'L1'))
      for (const f of l1Files) {
        assert.match(f, /^[a-z0-9_-]{1,48}\.md$/, `unsafe L1 filename: ${f}`)
      }
      const csvText = readFileSync(join(advDir, '缓存', 'L0', '商机表.csv'), 'utf8')
      assert.equal(csvText.includes(',=CMD'), false, 'CSV formula = must be neutralized')
      assert.equal(csvText.includes(',+SUM'), false, 'CSV formula + must be neutralized')
      assert.equal(neutralizeCsvCell('-123.45'), '-123.45', 'negative numbers must NOT be mangled')
      assert.equal(neutralizeCsvCell('-CMD()'), "'-CMD()", 'non-numeric leading dash must be neutralized')
      assert.match(safeL1Filename('../../规则.json', 0), /^[a-z0-9_-]{1,48}\.md$/)

      // 2b. frontmatter injection cannot forge readOnlyVerified: true when Host signs false
      cnServer.setAdversarialModes({ failModes: { l1: 'frontmatter-inject' } })
      const r2 = await syncConnectorDomains(advDir, {
        sourceId: 'sim_erp',
        providerLabel: '模拟系统',
        readOnlyVerified: false,
        bindings: [l1Binding],
      }, invoker)
      assert.equal(r2.ok, true)
      for (const f of readdirSync(join(advDir, '缓存', 'L1'))) {
        const content = readFileSync(join(advDir, '缓存', 'L1', f), 'utf8')
        assert.equal(/^readOnlyVerified:\s*true$/m.test(content), false, 'untrusted payload must not forge readOnlyVerified: true')
      }

      // 2c. oversized payload (>4 MiB) blocked cleanly
      cnServer.setAdversarialModes({ failModes: { opportunities: 'oversized' } })
      const rOver = await syncConnectorDomains(advDir, {
        sourceId: 'sim_erp',
        providerLabel: '模拟系统',
        readOnlyVerified: true,
        bindings: [oppBinding],
      }, invoker)
      assert.equal(rOver.ok, false)

      // 2d. foreign currency blocked cleanly
      cnServer.reset()
      cnServer.setAdversarialModes({ foreignCurrency: true })
      const rForeign = await syncConnectorDomains(advDir, {
        sourceId: 'sim_erp',
        providerLabel: '模拟系统',
        readOnlyVerified: true,
        bindings: [{ ...oppBinding, fields: { ...oppBinding.fields, amount: '金额（USD）' } }],
      }, invoker)
      assert.equal(rForeign.ok, false)

      // 2e. 10,000x bad unit blocked cleanly
      cnServer.reset()
      cnServer.setAdversarialModes({ badUnit: true })
      const rBadUnit = await syncConnectorDomains(advDir, {
        sourceId: 'sim_erp',
        providerLabel: '模拟系统',
        readOnlyVerified: true,
        bindings: [oppBinding],
      }, invoker)
      assert.equal(rBadUnit.ok, false)
    } finally {
      await cnServer.close()
      rmSync(advDir, { recursive: true, force: true })
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Post-review P1-4/P1-5 sync guards: all-row validation, exact wan decimals, quotes.dayRate yuan preservation, atomic multi-domain sync, and commit rollback on sync failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-postrev-sync-'))
  try {
    const oppBinding: DomainSyncBinding = {
      domain: 'opportunities',
      toolName: 'mcp__sim__query_deals',
      recordsPath: 'records',
      unit: 'wan',
      fields: { id: 'id', name: 'name', customer: 'customer', amount: 'amount', stage: 'stage' },
    }
    const contractBinding: DomainSyncBinding = {
      domain: 'contracts',
      toolName: 'mcp__sim__query_contracts',
      recordsPath: 'records',
      unit: 'wan',
    }
    const quoteBinding: DomainSyncBinding = {
      domain: 'quotes',
      toolName: 'mcp__sim__query_quotes',
      recordsPath: 'records',
      unit: 'wan',
    }

    // 1. 4th-row bad-unit (10,000x) and 4th-row USD currency are caught (not skipped past row 3)
    const r4BadUnit = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding],
    }, async () => ({
      records: [
        { id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' },
        { id: 'D2', name: 'Deal 2', customer: 'C2', amount: '200', stage: '商务谈判' },
        { id: 'D3', name: 'Deal 3', customer: 'C3', amount: '300', stage: '商务谈判' },
        { id: 'D4', name: 'Deal 4', customer: 'C4', amount: '12000000', stage: '商务谈判' },
      ],
    }))
    assert.equal(r4BadUnit.ok, false, '4th-row 10,000x bad unit must be blocked')
    assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), false)

    const r4Usd = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding],
    }, async () => ({
      records: [
        { id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' },
        { id: 'D2', name: 'Deal 2', customer: 'C2', amount: '200', stage: '商务谈判' },
        { id: 'D3', name: 'Deal 3', customer: 'C3', amount: '300', stage: '商务谈判' },
        { id: 'D4', name: 'Deal 4', customer: 'C4', amount: '$500', stage: '商务谈判' },
      ],
    }))
    assert.equal(r4Usd.ok, false, '4th-row foreign currency must be blocked')

    // 2. Atomic multi-domain sync: if domain #2 (contracts) fails USD check, domain #1 (opportunities) is NOT written!
    const rAtomic = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding, contractBinding],
    }, async (toolName) => {
      if (toolName.includes('deals')) {
        return { records: [{ id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' }] }
      }
      return { records: [{ contractId: 'HT-1', customer: 'C1', amount: 'USD 500', signedDate: '2026-12-01' }] }
    })
    assert.equal(rAtomic.ok, false, 'foreign currency on contracts must block entire sync')
    assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), false, 'domain #1 must not persist when domain #2 fails validation')

    // 3. Exact wan fractional precision (1.2345 wan = 12345 yuan, zero ¥45 loss) + quotes.dayRate stays yuan!
    const rExact = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [contractBinding, quoteBinding],
    }, async (toolName) => {
      if (toolName.includes('contracts')) {
        return { records: [{ contractId: 'HT-EXACT', customer: 'C1', amount: '1.2345', signedDate: '2026-12-01' }] }
      }
      return {
        records: [{
          quote_id: 'QT-EXACT',
          customer: 'C1',
          project: 'Exact Project',
          quote_amount: '12.345',
          day_rate: '3200',
          direct_cost: '1.5',
        }],
      }
    })
    assert.equal(rExact.ok, true, `exact precision sync failed: ${!rExact.ok ? rExact.message : ''}`)
    const contractCsv = readFileSync(join(dir, '缓存', 'L0', '合同.csv'), 'utf8')
    assert.match(contractCsv, /,12345(?:\r?\n|$)/, `expected exact 12345 yuan for 1.2345 wan, got:\n${contractCsv}`)
    const quoteCsv = readFileSync(join(dir, '缓存', 'L0', '报价单.csv'), 'utf8')
    assert.ok(quoteCsv.includes(',123450,'), `expected exact 123450 yuan for 12.345 wan quoteAmount, got:\n${quoteCsv}`)
    assert.ok(quoteCsv.includes(',3200,'), `quotes.dayRate must stay 3200 yuan (NOT 32000000), got:\n${quoteCsv}`)

    // 3b. Single-source unit/currency parity (Delta Review P1-4 / Standards #6):
    //     - "500元" under unit:'wan' on contracts MUST block (never silently inflate 10,000x to 5,000,000)
    const rYuanInWanContract = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [contractBinding],
    }, async () => ({
      records: [{ contractId: 'HT-BAD', customer: 'C1', amount: '500元', signedDate: '2026-12-01' }],
    }))
    assert.equal(rYuanInWanContract.ok, false, '"500元" under unit:wan on contracts must be blocked')

    //     - "1200元" on opportunities row 4+ under unit:'wan' MUST block (never silently drop row)
    const rRow4YuanInWanOpp = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding],
    }, async () => ({
      records: [
        { id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' },
        { id: 'D2', name: 'Deal 2', customer: 'C2', amount: '200', stage: '商务谈判' },
        { id: 'D3', name: 'Deal 3', customer: 'C3', amount: '300', stage: '商务谈判' },
        { id: 'D4', name: 'Deal 4', customer: 'C4', amount: '1200元', stage: '商务谈判' },
      ],
    }))
    assert.equal(rRow4YuanInWanOpp.ok, false, '4th-row "1200元" under unit:wan must block, not silently drop')

    //     - Unspecified header + unit:'wan' + row 4 value >= 100_000 MUST block (matching dryRunMappingRows)
    const rRow4Heuristic = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding],
    }, async () => ({
      records: [
        { id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' },
        { id: 'D2', name: 'Deal 2', customer: 'C2', amount: '200', stage: '商务谈判' },
        { id: 'D3', name: 'Deal 3', customer: 'C3', amount: '300', stage: '商务谈判' },
        { id: 'D4', name: 'Deal 4', customer: 'C4', amount: '150000', stage: '商务谈判' },
      ],
    }))
    assert.equal(rRow4Heuristic.ok, false, '4th-row >= 100,000 under unspecified wan header must block')

    //     - Header-vs-unit contradiction on contracts (万元 header + yuan unit, or 元 header + wan unit) MUST block
    const rHeaderWanInYuan = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [{ domain: 'contracts', toolName: 'mcp__sim__query_contracts', recordsPath: 'records', unit: 'yuan', fields: { amount: '合同金额（万元）' } }],
    }, async () => ({
      records: [{ 合同ID: 'HT-HW', 客户: 'C1', '合同金额（万元）': '620', 签约日: '2026-12-01' }],
    }))
    assert.equal(rHeaderWanInYuan.ok, false, '万元 header with unit:yuan must block')

    const rHeaderYuanInWan = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [{ domain: 'contracts', toolName: 'mcp__sim__query_contracts', recordsPath: 'records', unit: 'wan', fields: { amount: '合同金额（元）' } }],
    }, async () => ({
      records: [{ 合同ID: 'HT-HY', 客户: 'C1', '合同金额（元）': '620000', 签约日: '2026-12-01' }],
    }))
    assert.equal(rHeaderYuanInWan.ok, false, '元 header with unit:wan must block')

    //     - Valid "1200万" suffix under unit:'wan' is accepted accurately on row 4+ and contracts!
    const rValidWanSuffix = await syncConnectorDomains(dir, {
      sourceId: 'sim',
      providerLabel: 'Sim',
      readOnlyVerified: true,
      bindings: [oppBinding, contractBinding],
    }, async (toolName) => {
      if (toolName.includes('deals')) {
        return {
          records: [
            { id: 'D1', name: 'Deal 1', customer: 'C1', amount: '100', stage: '商务谈判' },
            { id: 'D2', name: 'Deal 2', customer: 'C2', amount: '200', stage: '商务谈判' },
            { id: 'D3', name: 'Deal 3', customer: 'C3', amount: '300', stage: '商务谈判' },
            { id: 'D4', name: 'Deal 4', customer: 'C4', amount: '1200万', stage: '商务谈判' },
          ],
        }
      }
      return { records: [{ 合同ID: 'HT-WAN', 客户: 'C1', 合同金额: '88.5万元', 签约日: '2026-12-01' }] }
    })
    assert.equal(rValidWanSuffix.ok, true, `valid 万 suffix should succeed: ${!rValidWanSuffix.ok ? rValidWanSuffix.message : ''}`)
    assert.ok(readFileSync(join(dir, '缓存', 'L0', '商机表.csv'), 'utf8').includes('D4,Deal 4,C4,,12000000,'))
    assert.match(readFileSync(join(dir, '缓存', 'L0', '合同.csv'), 'utf8'), /,885000(?:\r?\n|$)/)

    // 4. commitConnectorWizardBundle rolls back ALL persisted configs if initial sync fails!
    const rbDir = mkdtempSync(join(tmpdir(), 'deals-postrev-commit-rb-'))
    try {
      const qName = 'mcp__sim__query_deals'
      const h = computeToolCatalogHash({ name: qName, description: 'Read deals', parameters: {} })
      const badCommit = await commitConnectorWizardBundle(rbDir, {
        servers: [{
          serverName: 'sim',
          displayName: 'Sim',
          transport: 'streamable-http',
          url: 'http://127.0.0.1:4310/mcp',
          enabled: true,
        }],
        policy: {
          allowedMcpTools: [qName],
          allowedMcpResourceServers: ['sim'],
          toolCatalogHashes: { [qName]: h },
          requireToolCatalogHash: true,
        },
        mapping: {
          schemaVersion: 1,
          sourceId: 'sim',
          sourceLabel: 'Sim',
          targetTable: '销售/商机表',
          unit: 'wan',
          amountMultiplierToCents: 1_000_000,
          unmappedBehavior: 'degrade-to-unknown',
          fields: {
            id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: 'id', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: 'name', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: 'customer', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: 'amount', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: 'stage', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
          },
          stageMap: {},
          bindings: [oppBinding],
        },
      }, {
        runSync: true,
        invoker: async () => ({ records: [{ id: 'D1', name: 'Bad', customer: 'C1', amount: '$999', stage: '商务谈判' }] }),
        providerLabel: 'Sim',
        sourceId: 'sim',
      })
      assert.equal(badCommit.ok, false)
      assert.equal((await loadManagedMcpServers(rbDir)).servers.length, 0, 'failed commit must roll back servers.json')
      assert.equal(existsSync(join(rbDir, 'readonly-guard-policy.json')), false, 'failed commit must roll back guard policy')
      assert.equal(existsSync(join(rbDir, '数据源映射.json')), false, 'failed commit must roll back mapping')
      assert.equal((await loadConnectorHistorySummary(rbDir)).canUndo, false, 'rolled-back commit must not leave dangling undo entry')
    } finally {
      rmSync(rbDir, { recursive: true, force: true })
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
