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
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../shared/page-runtime-guard.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const redactToken = (s: string) => s.replace(/([?&]token=)[^&\s"'`]+/gi, '$1<redacted>')
const tail = (s: string, n = 40) => redactToken(s).split('\n').slice(-n).join('\n')

function findChrome(): string {
  const candidates = [
    process.env.DEALS_CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean) as string[]
  const found = candidates.find((p) => existsSync(p))
  if (!found) throw new Error('Chrome/Chromium binary not found; set DEALS_CHROME_BIN')
  return found
}

async function stopProc(proc: any) {
  if (!proc || proc.exitCode !== null) return
  const sendSig = (sig: NodeJS.Signals) => {
    try {
      if (process.platform !== 'win32' && proc.pid) {
        try { process.kill(-proc.pid, sig) } catch { proc.kill(sig) }
      } else {
        proc.kill(sig)
      }
    } catch {}
  }
  sendSig('SIGTERM')
  for (let i = 0; i < 40 && proc.exitCode === null; i += 1) await sleep(100)
  if (proc.exitCode === null) {
    sendSig('SIGKILL')
    for (let i = 0; i < 20 && proc.exitCode === null; i += 1) await sleep(50)
  }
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
      let body: any = null
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { body = null }
      const method = String(body?.method ?? '')
      probeHits.push(method)
      if (method === 'notifications/initialized' || body?.id === undefined) {
        res.writeHead(202, { 'mcp-session-id': sessionId }).end()
        return
      }
      let result: any = {}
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
  const addr = server.address() as any
  return {
    url: `http://127.0.0.1:${addr.port}/mcp`,
    probeHits,
    close: () => new Promise<void>((resolve) => {
      server.closeAllConnections?.()
      server.close(() => resolve())
    }),
  }
}

async function waitForUrl(getText: () => string, isExited: () => boolean, pattern: RegExp, timeoutMs = 45000): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const m = pattern.exec(getText())
    if (m) return m[1]
    if (isExited()) throw new Error(`harness exited early:\n${tail(getText())}`)
    await sleep(250)
  }
  throw new Error(`harness timed out:\n${tail(getText())}`)
}

async function openChrome(chromeBinary: string) {
  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-conn-chrome-'))
  const chrome = spawn(chromeBinary, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  let ws: WebSocket | null = null
  try {
    let chromeErr = ''
    chrome.stderr.setEncoding('utf8')
    chrome.stderr.on('data', (c: string) => { chromeErr += c })
    let browserWs: string | undefined
    for (let i = 0; i < 100 && !browserWs; i += 1) {
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
      if (m) browserWs = m[1]
      else await sleep(100)
    }
    if (!browserWs) throw new Error('Chrome DevTools WS did not start')

    const port = Number(new URL(browserWs).port)
    const targetRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
    const target = await targetRes.json() as any
    ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise<void>((resolve, reject) => {
      ws!.addEventListener('open', () => resolve(), { once: true })
      ws!.addEventListener('error', (err) => reject(err), { once: true })
    })

    let seq = 0
    const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
    const runtimeGuard = new PageRuntimeGuard({
      consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text),
      httpErrorFilter: (url) => url.includes('/deals-butler/'),
      redact: redactToken,
    })
    ws.addEventListener('message', (event: any) => {
      const msg = JSON.parse(String(event.data))
      if (typeof msg.id === 'number' && pending.has(msg.id)) {
        const p = pending.get(msg.id)!
        pending.delete(msg.id)
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
        else p.resolve(msg)
        return
      }
      runtimeGuard.observe(msg)
    })
    const send = (method: string, params: Record<string, any> = {}) => new Promise<any>((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      ws!.send(JSON.stringify({ id, method, params }))
    })
    const evaluate = async (expression: string) => {
      const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (res.result?.exceptionDetails) {
        throw new Error(`page eval error: ${JSON.stringify(res.result.exceptionDetails)}`)
      }
      return res.result?.result?.value
    }
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Network.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

    return {
      send,
      evaluate,
      runtimeGuard,
      async close() {
        try { ws?.close() } catch {}
        await stopProc(chrome)
        try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
      },
    }
  } catch (err) {
    try { ws?.close() } catch {}
    await stopProc(chrome)
    try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    throw err
  }
}

async function dismissWelcome(evaluate: (expr: string) => Promise<any>) {
  for (let i = 0; i < 40; i += 1) {
    const st = await evaluate(`(() => {
      const btns = [...document.querySelectorAll('button')].filter((el) => ['Continue', '继续'].includes((el.textContent || '').trim()));
      const btn = btns.find((el) => !el.disabled && el.getBoundingClientRect().width > 0);
      if (btn) { btn.click(); return 'clicked'; }
      if (document.querySelector('[data-testid="deals-ledger-dock"]')) return 'ready';
      return 'wait';
    })()`)
    if (st === 'ready') return
    await sleep(300)
  }
}

async function waitUntil<T>(fn: () => Promise<T | null | false | undefined>, label: string, timeoutMs = 20000): Promise<T> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const v = await fn()
    if (v) return v
    await sleep(250)
  }
  throw new Error(`Timed out waiting for: ${label}`)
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

  let server: any = null
  let browser: any = null
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      DEALS_DATA_DIR: dataDir,
      DEALS_DEMO: '1',
      DEALS_INHERIT_DEFAULT_MODEL: '0',
    }
    const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile], {
      cwd: repoRoot, env, encoding: 'utf8',
    })
    if (setup.status !== 0) throw new Error(`setup failed:\n${tail(setup.stdout + '\n' + setup.stderr)}`)

    let serverText = ''
    server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile, '--no-inherit-model'], {
      cwd: repoRoot, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout.setEncoding('utf8')
    server.stderr.setEncoding('utf8')
    server.stdout.on('data', (c: string) => { serverText += c })
    server.stderr.on('data', (c: string) => { serverText += c })

    const url = await waitForUrl(
      () => serverText,
      () => server.exitCode !== null,
      /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/,
    )

    browser = await openChrome(chromeBin)
    await browser.send('Page.navigate', { url })
    await waitUntil(async () => {
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
    }, 'landing shell visible', 30000)
    await dismissWelcome(browser.evaluate)
    await sleep(600)
    await dismissWelcome(browser.evaluate)
    await waitUntil(async () => {
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
    }, 'standalone Home snapshot hydrated', 25000)

    // 1. Real Host API check: snapshot.remoteCache + /deals-butler/evidence provenanceHeader + 32 KiB truncation + symlink reject
    const apiAudit = await browser.evaluate(`(async () => {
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
    await browser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
    await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'deals-config-hub')
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-advanced"]')?.click()`)
    await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it')
    await browser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="bay-rpc-status"]'))`), 'bay-rpc-status')

    // Enable shipped @deepseek-ai/dsh-client-ui-connectors via real DSH pluginManager RPC if button is shown
    const needsEnable = await browser.evaluate(`Boolean(document.querySelector('[data-testid="bay-enable-connectors-btn"]'))`)
    if (needsEnable) {
      await browser.evaluate(`document.querySelector('[data-testid="bay-enable-connectors-btn"]')?.click()`)
      // Wait up to 8s for hot-mount; if DSH client bundle needs reload after enabling, reload page once cleanly
      let liveReady = false
      for (let i = 0; i < 30; i += 1) {
        const status = await browser.evaluate(`({
          hasBtn: Boolean(document.querySelector('[data-testid="bay-enable-connectors-btn"]')),
          rpcText: document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || '',
          err: document.querySelector('[data-testid="bay-rpc-status"]')?.parentElement?.textContent || '',
        })`)
        if (!status.hasBtn && /实时 RPC|Live DSH RPC/i.test(status.rpcText)) {
          liveReady = true
          break
        }
        await sleep(300)
      }
      if (!liveReady) {
        // Reload browser tab so DSH loads newly enabled @deepseek-ai/dsh-client-ui-connectors client bundle
        await browser.send('Page.reload', { ignoreCache: true })
        await waitUntil(async () => {
          const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
          return (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) ? true : null
        }, 'reloaded page hydrated', 25000)
        await browser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
        await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'deals-config-hub after reload')
        await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-advanced"]')?.click()`)
        await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it after reload')
        await browser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
        await waitUntil(async () => {
          const rpcText = await browser.evaluate(`document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || ''`)
          return /实时 RPC|Live DSH RPC/i.test(rpcText) ? rpcText : null
        }, 'remote.connectors live after enabling bundle & reload', 20000)
      }
    }
    // Unconditionally assert live DSH RPC status badge
    await waitUntil(async () => {
      const rpcText = await browser.evaluate(`document.querySelector('[data-testid="bay-rpc-status"]')?.textContent || ''`)
      return /实时 RPC|Live DSH RPC/i.test(rpcText) ? rpcText : null
    }, 'bay-rpc-status shows Live DSH RPC', 15000)

    // 3. Add local Mock MCP server via Tab 4 form -> real remote.connectors.saveServer()
    await browser.evaluate(`((url) => {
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
    await sleep(150)
    await browser.evaluate(`document.querySelector('[data-testid="mcp-add-submit"]')?.click()`)

    await waitUntil(async () => {
      const hasRow = await browser.evaluate(`Boolean(document.querySelector('[data-testid="mcp-row-mock_crm"]'))`)
      if (hasRow) return true
      const err = await browser.evaluate(`document.querySelector('[data-testid="mcp-add-error"]')?.textContent || ''`)
      if (err) throw new Error(`saveServer rejected mock_crm: ${err}`)
      return false
    }, 'mcp-row-mock_crm saved via real DSH connectors.saveServer', 20000)

    // 4. Probe mock_crm via real remote.mcpManager.probe() -> hits local HTTP Mock MCP Server
    await browser.evaluate(`document.querySelector('[data-testid="mcp-probe-mock_crm"]')?.click()`)
    const probeStatusText = await waitUntil(async () => {
      const txt = await browser.evaluate(`document.querySelector('[data-testid="mcp-probe-status-mock_crm"]')?.textContent || ''`)
      if (/5/.test(txt) && /通过|Probed/i.test(txt)) return txt
      if (/失败|failed/i.test(txt)) throw new Error(`mcpManager.probe failed: ${txt}`)
      return null
    }, 'mcpManager.probe returns 5 tools from local Mock MCP server', 20000)

    if (!mockMcp.probeHits.includes('tools/list')) {
      throw new Error(`local Mock MCP server never received tools/list! hits=${JSON.stringify(mockMcp.probeHits)}`)
    }

    // 5. Switch to Firewall tab -> verify guard-policy allows ONLY read tools and blocks ALL 3 write traps
    await browser.evaluate(`document.querySelector('[data-testid="bay-tab-firewall"]')?.click()`)
    await sleep(250)
    const fwRows = await browser.evaluate(`(() => {
      const rows = [...document.querySelectorAll('.dbt-it-row')].map((row) => ({
        text: (row.textContent || '').trim(),
      }));
      return rows;
    })()`)
    const findRow = (tool: string) => (fwRows as Array<{ text: string }>).find((r) => r.text.includes(`mcp__mock_crm__${tool}`))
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
    await browser.evaluate(`document.querySelector('[data-testid="bay-tab-conflicts"]')?.click()`)
    await sleep(200)
    const conflictOrigin = await browser.evaluate(`document.querySelector('[data-testid="bay-conflict-origin"]')?.textContent || ''`)
    if (!/缓存\/L0|remote L0/i.test(conflictOrigin)) {
      throw new Error(`expected real 缓存/L0/ conflict origin badge, got: ${JSON.stringify(conflictOrigin)}`)
    }

    // 7. Toggle off via real remote.connectors.setServerEnabled(), then remove via removeServer()
    await browser.evaluate(`document.querySelector('[data-testid="bay-tab-systems"]')?.click()`)
    await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="mcp-toggle-mock_crm"]'))`), 'mcp-toggle-mock_crm')
    await browser.evaluate(`document.querySelector('[data-testid="mcp-toggle-mock_crm"]')?.click()`)
    await waitUntil(async () => {
      const lbl = await browser.evaluate(`document.querySelector('[data-testid="mcp-toggle-mock_crm"]')?.textContent || ''`)
      return /^(启用|Enable)$/i.test(lbl.trim()) ? lbl : null
    }, 'mock_crm disabled via real connectors.setServerEnabled', 15000)

    await waitUntil(() => browser.evaluate(`Boolean(document.querySelector('[data-testid="mcp-remove-mock_crm"]'))`), 'mcp-remove-mock_crm')
    await browser.evaluate(`document.querySelector('[data-testid="mcp-remove-mock_crm"]')?.click()`)
    await waitUntil(async () => {
      const stillThere = await browser.evaluate(`Boolean(document.querySelector('[data-testid="mcp-row-mock_crm"]'))`)
      return !stillThere
    }, 'mock_crm removed via real connectors.removeServer', 15000)

    // 8. Tab 1 Common Sources stays 100% free of 21-term boss jargon (non-vacuous check)
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-sources"]')?.click()`)
    const tab1Text = await waitUntil(async () => {
      const txt = await browser.evaluate(`document.querySelector('[data-testid="deals-common-intake"]')?.innerText || ''`)
      return String(txt).trim().length > 20 ? String(txt) : null
    }, 'Tab 1 deals-common-intake rendered non-empty', 10000)
    for (const term of BOSS_BANNED_JARGON) {
      if (tab1Text.includes(term)) {
        throw new Error(`Tab 1 boss surface leaked banned jargon "${term}"`)
      }
    }

    browser.runtimeGuard.assertClean('connector-live-e2e')

    console.log(`connector-live-e2e: ok — real 缓存/L0/ conflict (delta=${apiAudit.deltaCents}), 32 KiB provenanceHeader (${apiAudit.docBytes}B), symlink blocked, real saveServer + mcpManager.probe (${probeStatusText}, hits=${mockMcp.probeHits.join(',')}) + firewall 2-allow/3-block + removeServer + Tab 1 21-term zero-jargon`)
  } finally {
    if (browser) await browser.close()
    await stopProc(server)
    await mockMcp.close()
    try { rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

main().catch((err) => {
  console.error(`connector-live-e2e: failed — ${redactToken(err instanceof Error ? err.message : String(err))}`)
  process.exit(1)
})
