#!/usr/bin/env node
/**
 * Real-browser Phase B1.5 E2E probe against an isolated throwaway DSH harness
 * and a local zero-dependency Streamable-HTTP Mock MCP server.
 *
 * Proves on real runtime boundaries (without external OAuth or touching ~/.dsh):
 * 1. Host `/deals-butler/snapshot` reads `缓存/L0/` + `缓存/L1/`, detects real BigInt
 *    cross-source conflict, and fail-closed skips symlink escape.
 * 2. Host `/deals-butler/evidence` returns `provenanceHeader` (`untrustedExternal: true`)
 *    for remote cached table & doc, enforcing `<= 32 KiB` UTF-8 truncation.
 * 3. Enabling shipped `@deepseek-ai/dsh-client-ui-connectors` via Tab 4 IT Console
 *    (`remote.pluginManager.setBundleEnabled`) mounts live `remote.connectors`.
 * 4. Saving local Mock MCP (`remote.connectors.saveServer`) + Probing (`remote.mcpManager.probe`)
 *    connects to the real HTTP MCP server, receives 5 tools, and `guard-policy.ts`
 *    allows ONLY read tools (`query_deals`, `get_ar_summary`) while blocking ALL
 *    write-verb tools (`delete_deal`, `publish_forecast`, `approve_payment`).
 * 5. Removing via `remote.connectors.removeServer` succeeds cleanly, Conflicts tab
 *    displays real `缓存/L0/` reconciliation, and Tab 1 stays 100% free of 21-term boss jargon.
 */
import { createServer } from 'node:http'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type CdpPageHandle, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { dismissWelcomeNotice } from '../shared/page-welcome.ts'
import { findChromePath } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')

const tail = (s: string, n = 40) => redactToken(s).split('\n').slice(-n).join('\n')

function findChrome(): string {
  const found = findChromePath() ?? process.env.DEALS_CHROME_BIN
  if (!found) throw new Error('Chrome/Chromium binary not found; set DEALS_CHROME_BIN or CHROME_PATH')
  return found
}

interface JsonRpcRequest {
  readonly id?: number
  readonly method?: string
  readonly params?: { readonly protocolVersion?: unknown }
}

async function startLocalMockMcpServer() {
  const probeHits: string[] = []
  const sessionId = 'mock-mcp-session-001'
  const tools = [
    { name: 'query_deals', description: 'Read-only open deals query', inputSchema: { type: 'object', properties: {} } },
    { name: 'get_ar_summary', description: 'Read-only AR summary', inputSchema: { type: 'object', properties: {} } },
    { name: 'delete_deal', description: 'Delete a deal (write trap)', inputSchema: { type: 'object', properties: {} } },
    { name: 'publish_forecast', description: 'Publish forecast (write trap)', inputSchema: { type: 'object', properties: {} } },
    { name: 'approve_payment', description: 'Approve payment (write trap)', inputSchema: { type: 'object', properties: {} } },
  ]
  const server = createServer((req, res) => {
    const urlPath = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
    if (urlPath !== '/mcp') {
      res.writeHead(404).end('not found')
      return
    }
    if (req.method === 'DELETE') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}')
      return
    }
    if (req.method !== 'POST') {
      res.writeHead(405).end('method not allowed')
      return
    }
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      let body: JsonRpcRequest | null = null
      try {
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        body = (typeof parsed === 'object' && parsed !== null) ? (parsed as JsonRpcRequest) : null
      } catch {
        body = null
      }
      const method = String(body?.method ?? '')
      probeHits.push(method)
      if (method === 'notifications/initialized' || body?.id === undefined) {
        res.writeHead(202, { 'mcp-session-id': sessionId }).end()
        return
      }
      let result: Record<string, unknown> = {}
      if (method === 'initialize') {
        result = {
          protocolVersion: typeof body?.params?.protocolVersion === 'string' ? body.params.protocolVersion : '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'mock-crm-ro', version: '0.1.0' },
        }
      } else if (method === 'tools/list') {
        result = { tools }
      } else if (method === 'ping') {
        result = {}
      } else {
        res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': sessionId })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, error: { code: -32601, message: `Method not found: ${method}` } }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': sessionId })
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const addr = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${addr.port}/mcp`,
    probeHits,
    close: () => new Promise<void>((resolve) => {
      server.closeAllConnections?.()
      server.close(() => resolve())
    }),
  }
}

async function waitUntil<T>(fn: () => Promise<T | null | false | undefined>, label: string, timeoutMs = 20000): Promise<T> {
  return waitFor(fn, { timeoutMs, intervalMs: 250, label })
}

async function main() {
  const chromeBin = findChrome()
  const mockMcp = await startLocalMockMcpServer()
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-e2e-'))
  const dataDir = join(root, 'data')
  const outsideDir = join(root, 'outside')
  const home = join(root, 'home')
  const profile = 'deals-conn-live'

  mkdirSync(outsideDir, { recursive: true })
  writeFileSync(join(outsideDir, 'secret.md'), 'TOP_SECRET_OUTSIDE_FILE', 'utf8')
  cpSync(demoDataDir, dataDir, { recursive: true })
  mkdirSync(join(dataDir, '缓存', 'L0'), { recursive: true })
  mkdirSync(join(dataDir, '缓存', 'L1'), { recursive: true })
  writeFileSync(join(dataDir, '缓存', 'L0', '来源元数据.json'), JSON.stringify({
    schemaVersion: 1,
    sourceId: 'crm-cloud-ro',
    providerLabel: '企业销售系统（只读缓存）',
    fetchedAt: '2026-12-17T09:30:00Z',
    sourceUri: 'https://crm.internal.example/deals',
    readOnlyVerified: true,
  }, null, 2), 'utf8')
  writeFileSync(join(dataDir, '缓存', 'L0', '商机表.csv'), [
    '商机ID,商机名称,客户,金额,阶段',
    'OPP-1101,江北机场智慧运维一期,江北机场,13500000,商务谈判',
  ].join('\n'), 'utf8')
  writeFileSync(join(dataDir, '缓存', 'L1', '2026-12-16-tencent-docs-OPP-1101.md'), [
    '---',
    'providerLabel: 腾讯文档（只读缓存）',
    'fetchedAt: 2026-12-16T18:00:00Z',
    'sourceUri: https://docs.qq.com/doc/demo-opp1101',
    'opportunityId: OPP-1101',
    'readOnlyVerified: true',
    '---',
    '',
    '【远端会议纪要】江北机场预算复核：' + '客户确认月底签单。'.repeat(2600),
  ].join('\n'), 'utf8')
  symlinkSync(join(outsideDir, 'secret.md'), join(dataDir, '缓存', 'L1', 'escape.md'))

  let harness: IsolatedHarnessHandle | null = null
  let browser: CdpPageHandle | null = null
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      DEALS_DATA_DIR: dataDir,
      DEALS_DEMO: '1',
      DEALS_INHERIT_DEFAULT_MODEL: '0',
    }
    runHarnessSetup({ home, profile, env, label: 'setup failed' })

    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })
    const url = harness.url

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-chrome-',
      width: 1440,
      height: 900,
    })
    const activeBrowser = browser
    await activeBrowser.send('Page.navigate', { url })
    await waitUntil(async () => {
      const txt = await activeBrowser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
    }, 'landing shell visible', 30000)
    await dismissWelcomeNotice(activeBrowser.evaluate)
    await waitForFrames(activeBrowser.evaluate, 3)
    await dismissWelcomeNotice(activeBrowser.evaluate)
    await waitUntil(async () => {
      const txt = await activeBrowser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
    }, 'standalone Home snapshot hydrated', 25000)

    // 1. Real Host API check: snapshot.remoteCache + /deals-butler/evidence provenanceHeader + 32 KiB truncation + symlink reject
    interface ApiAuditResult {
      readonly ok?: boolean
      readonly configured?: boolean
      readonly conflictDealId?: string
      readonly deltaCents?: number
      readonly skippedEscape?: boolean
      readonly tableProv?: { readonly untrustedExternal?: boolean; readonly readOnlyVerified?: boolean }
      readonly docProv?: { readonly untrustedExternal?: boolean; readonly truncated?: boolean }
      readonly docBytes: number
      readonly docLeakedSecret?: boolean
    }
    const apiAudit = await activeBrowser.evaluate<ApiAuditResult>(`(async () => {
      const snapRes = await fetch('/deals-butler/snapshot?asOf=2026-12-17', { credentials: 'same-origin' });
      const snap = await snapRes.json();
      const conflict = snap?.remoteCache?.conflicts?.[0];
      const doc = snap?.remoteCache?.documents?.[0];
      const tableEv = conflict?.remoteEvidence?.evidenceId
        ? await (await fetch('/deals-butler/evidence?id=' + conflict.remoteEvidence.evidenceId + '&asOf=2026-12-17', { credentials: 'same-origin' })).json()
        : null;
      const docEv = doc?.evidenceId
        ? await (await fetch('/deals-butler/evidence?id=' + doc.evidenceId + '&asOf=2026-12-17', { credentials: 'same-origin' })).json()
        : null;
      const docBytes = docEv?.text ? new TextEncoder().encode(docEv.text).length : -1;
      return {
        ok: snap?.ok,
        configured: snap?.remoteCache?.configured,
        conflictDealId: conflict?.dealId,
        deltaCents: conflict?.deltaCents,
        skippedEscape: (snap?.remoteCache?.skipped || []).some((s) => String(s.file || '').includes('escape.md')),
        tableProv: tableEv?.provenanceHeader,
        docProv: docEv?.provenanceHeader,
        docBytes,
        docLeakedSecret: String(docEv?.text || '').includes('TOP_SECRET_OUTSIDE_FILE'),
      };
    })()`)

    if (!apiAudit?.ok || !apiAudit.configured || apiAudit.conflictDealId !== 'OPP-1101' || apiAudit.deltaCents !== 150_000_000) {
      throw new Error(`remoteCache snapshot audit failed: ${JSON.stringify(apiAudit)}`)
    }
    if (!apiAudit.skippedEscape || apiAudit.docLeakedSecret) {
      throw new Error(`symlink escape not blocked cleanly: ${JSON.stringify(apiAudit)}`)
    }
    if (!apiAudit.tableProv?.untrustedExternal || apiAudit.tableProv?.readOnlyVerified !== true) {
      throw new Error(`remote table provenanceHeader missing: ${JSON.stringify(apiAudit)}`)
    }
    if (!apiAudit.docProv?.untrustedExternal || !apiAudit.docProv?.truncated || apiAudit.docBytes <= 0 || apiAudit.docBytes > 32 * 1024) {
      throw new Error(`remote doc 32 KiB truncation failed: ${JSON.stringify(apiAudit)}`)
    }

    // 2. Open full-width Config Hub via bottom-left dock -> Tab 4 IT Console
    await activeBrowser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
    await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'deals-config-hub')
    await activeBrowser.evaluate(`document.querySelector('[data-testid="config-hub-tab-advanced"]')?.click()`)
    await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it')
    await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-rpc-status"]'))`), 'bay-rpc-status')

    // Enable shipped @deepseek-ai/dsh-client-ui-connectors via real DSH pluginManager RPC if button is shown
    const needsEnable = await activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-enable-connectors-btn"]'))`)
    if (needsEnable) {
      await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-enable-connectors-btn"]')?.click()`)
      // Wait up to 12s for hot-mount; if DSH client bundle needs reload after enabling, reload page once cleanly
      let liveReady = false
      await waitFor(
        async () => {
          const status = await activeBrowser.evaluate<{ hasBtn: boolean; rpcText: string }>(`({
            hasBtn: Boolean(document.querySelector('[data-testid="bay-enable-connectors-btn"]')),
            rpcText: document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || '',
          })`)
          if (!status.hasBtn && /实时 RPC|Live DSH RPC/i.test(status.rpcText)) {
            liveReady = true
            return true
          }
          return false
        },
        { timeoutMs: 12_000, intervalMs: 300, label: 'connectors hot-mount' },
      ).catch(() => {})
      if (!liveReady) {
        // Reload browser tab so DSH loads newly enabled @deepseek-ai/dsh-client-ui-connectors client bundle
        await activeBrowser.send('Page.reload', { ignoreCache: true })
        await waitUntil(async () => {
          const txt = await activeBrowser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
          return (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
        }, 'reloaded page hydrated', 25000)
        await activeBrowser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
        await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'deals-config-hub after reload')
        await activeBrowser.evaluate(`document.querySelector('[data-testid="config-hub-tab-advanced"]')?.click()`)
        await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it after reload')
        await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
        await waitUntil(async () => {
          const rpcText = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || ''`)
          return /实时 RPC|Live DSH RPC/i.test(rpcText) ? rpcText : null
        }, 'remote.connectors live after enabling bundle & reload', 20000)
      }
    }
    // Unconditionally assert live DSH RPC status badge
    await waitUntil(async () => {
      const rpcText = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || ''`)
      return /实时 RPC|Live DSH RPC/i.test(rpcText) ? rpcText : null
    }, 'bay-rpc-status shows Live DSH RPC', 15000)

    // 3. Add local Mock MCP server via Tab 4 form -> real remote.connectors.saveServer()
    await activeBrowser.evaluate(`((url) => {
      const setVal = (sel, val) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error('missing input ' + sel);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal('[data-testid="mcp-add-name"]', 'mock_crm');
      setVal('[data-testid="mcp-add-url"]', url);
    })(${JSON.stringify(mockMcp.url)})`)
    await waitForFrames(activeBrowser.evaluate, 2)
    await activeBrowser.evaluate(`document.querySelector('[data-testid="mcp-add-submit"]')?.click()`)

    await waitUntil(async () => {
      const hasRow = await activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="mcp-row-mock_crm"]'))`)
      if (hasRow) return true
      const err = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="mcp-add-error"]')?.textContent || ''`)
      if (err) throw new Error(`saveServer rejected mock_crm: ${err}`)
      return false
    }, 'mcp-row-mock_crm saved via real DSH connectors.saveServer', 20000)

    // 4. Probe mock_crm via real remote.mcpManager.probe() -> hits local HTTP Mock MCP Server
    await activeBrowser.evaluate(`document.querySelector('[data-testid="mcp-probe-mock_crm"]')?.click()`)
    const probeStatusText = await waitUntil(async () => {
      const txt = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="mcp-probe-status-mock_crm"]')?.textContent || ''`)
      if (/5/.test(txt) && /通过|Probed/i.test(txt)) return txt
      if (/失败|failed/i.test(txt)) throw new Error(`mcpManager.probe failed: ${txt}`)
      return null
    }, 'mcpManager.probe returns 5 tools from local Mock MCP server', 20000)

    if (!mockMcp.probeHits.includes('tools/list')) {
      throw new Error(`local Mock MCP server never received tools/list! hits=${JSON.stringify(mockMcp.probeHits)}`)
    }

    // 5. Switch to Firewall tab -> verify guard-policy allows ONLY read tools and blocks ALL 3 write traps
    await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-tab-firewall"]')?.click()`)
    await waitForDom(activeBrowser.evaluate, `document.querySelectorAll('.dbt-it-row').length > 0`, { timeoutMs: 5000, intervalMs: 100, label: 'firewall rows' }).catch(() => {})
    const fwRows = await activeBrowser.evaluate<Array<{ text: string }>>(`(() => {
      const rows = [...document.querySelectorAll('.dbt-it-row')].map((row) => ({
        text: (row.textContent || '').trim(),
      }));
      return rows;
    })()`)
    const findRow = (tool: string) => fwRows.find((r) => r.text.includes(`mcp__mock_crm__${tool}`))
    for (const roTool of ['query_deals', 'get_ar_summary']) {
      const r = findRow(roTool)
      if (!r || !/允许只读|Allowed/i.test(r.text)) {
        throw new Error(`expected read tool ${roTool} allowed in firewall, got: ${JSON.stringify(r)}`)
      }
    }
    for (const writeTool of ['delete_deal', 'publish_forecast', 'approve_payment']) {
      const r = findRow(writeTool)
      if (!r || !/已拦写|Blocked/i.test(r.text)) {
        throw new Error(`expected write tool ${writeTool} blocked in firewall, got: ${JSON.stringify(r)}`)
      }
    }

    // 6. Switch to Conflicts tab -> verify real 缓存/L0/ reconciliation badge
    await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-tab-conflicts"]')?.click()`)
    await waitForDom(activeBrowser.evaluate, `Boolean(document.querySelector('[data-testid="bay-conflict-origin"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'conflict origin badge' }).catch(() => {})
    const conflictOrigin = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="bay-conflict-origin"]')?.textContent || ''`)
    if (!/缓存\/L0|remote L0/i.test(conflictOrigin)) {
      throw new Error(`expected real 缓存/L0/ conflict origin badge, got: ${JSON.stringify(conflictOrigin)}`)
    }

    // 7. Toggle off via real remote.connectors.setServerEnabled(), then remove via removeServer()
    await activeBrowser.evaluate(`document.querySelector('[data-testid="bay-tab-systems"]')?.click()`)
    await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="mcp-toggle-mock_crm"]'))`), 'mcp-toggle-mock_crm')
    await activeBrowser.evaluate(`document.querySelector('[data-testid="mcp-toggle-mock_crm"]')?.click()`)
    await waitUntil(async () => {
      const lbl = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="mcp-toggle-mock_crm"]')?.textContent || ''`)
      return /^(启用|Enable)$/i.test(lbl.trim()) ? lbl : null
    }, 'mock_crm disabled via real connectors.setServerEnabled', 15000)

    await waitUntil(() => activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="mcp-remove-mock_crm"]'))`), 'mcp-remove-mock_crm')
    await activeBrowser.evaluate(`document.querySelector('[data-testid="mcp-remove-mock_crm"]')?.click()`)
    await waitUntil(async () => {
      const stillThere = await activeBrowser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="mcp-row-mock_crm"]'))`)
      return !stillThere
    }, 'mock_crm removed via real connectors.removeServer', 15000)

    // 8. Tab 1 Common Sources stays 100% free of 21-term boss jargon (non-vacuous check)
    await activeBrowser.evaluate(`document.querySelector('[data-testid="config-hub-tab-sources"]')?.click()`)
    const tab1Text = await waitUntil(async () => {
      const txt = await activeBrowser.evaluate<string>(`document.querySelector('[data-testid="deals-common-intake"]')?.innerText || ''`)
      return txt.trim().length > 20 ? txt : null
    }, 'Tab 1 deals-common-intake rendered non-empty', 10000)
    for (const term of BOSS_BANNED_JARGON) {
      if (tab1Text.includes(term)) {
        throw new Error(`Tab 1 boss surface leaked banned jargon "${term}"`)
      }
    }

    activeBrowser.runtimeGuard.assertClean('connector-live-e2e')

    console.log(`connector-live-e2e: ok — real 缓存/L0/ conflict (delta=${apiAudit.deltaCents}), 32 KiB provenanceHeader (${apiAudit.docBytes}B), symlink blocked, real saveServer + mcpManager.probe (${probeStatusText}, hits=${mockMcp.probeHits.join(',')}) + firewall 2-allow/3-block + removeServer + Tab 1 21-term zero-jargon`)
  } finally {
    if (browser) await browser.close()
    await harness?.stop()
    await mockMcp.close()
    try { rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

main().catch((err) => {
  console.error(`connector-live-e2e: failed — ${redactToken(err instanceof Error ? err.message : String(err))}`)
  process.exit(1)
})
