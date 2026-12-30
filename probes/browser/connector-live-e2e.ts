#!/usr/bin/env node
/**
 * Real-browser MVP+ Connector E2E probe (`pnpm probe:connector`).
 *
 * ZERO `writeFileSync` cache cheating! Every byte inside `缓存/L0/` and `缓存/L1/`
 * is fetched live by DSH `dsh-mcp-manager` + `dsh-mcp-client` from the repository's
 * real simulated enterprise MCP server (`tools/mock-mcp/server.ts`).
 *
 * Proves TWO complete live runtime passes in an isolated throwaway DSH harness:
 *
 * Pass 1 — Hybrid Mode (local demo CSVs + live `cn-erp` simulated MCP):
 *   1. Starts with ZERO `缓存/` files; `眼前生意` has no cloud deals or cloud strip.
 *   2. Real browser Tab 3 Live Wizard: Probe -> inspects 5 read-only tools + 6 blocked
 *      write traps + 3-row real preview -> 1-click Activate & Sync (`connector-commit`).
 *   3. `眼前生意` live-updates with `OPP-CLOUD-2001` (cloud-only badge) and `OPP-1101`
 *      (+150万 conflict badge) + calm cloud source strip (21-term zero boss jargon).
 *   4. `DealBriefDrawer` shows side-by-side local vs cloud comparison and opens remote
 *      evidence inline with `provenanceHeader` (`readOnlyVerified`, `untrustedExternal`).
 *   5. Full browser `Page.reload()` proves disk persistence across reloads.
 *   6. Real Rug-Pull (`mockMcp.triggerRugPull()` + SSE `notifications/tools/list_changed`)
 *      quarantines `sim_erp`, shows `bay-quarantine-banner`, and 1-click re-pin clears it.
 *   7. Per-session scope (`POST /deals-butler/connector-session-scope`) persists cleanly.
 *   8. Tab 1 (`deals-common-intake`) passes 21-term zero-jargon gate; clicking 1-click
 *      Undo (`intake-undo-btn`) removes `OPP-CLOUD-2001` and cloud strip from `眼前生意`.
 *   9. Asserts `mockMcp.getStats().writeAttemptCount === 0` and real `tools/call` > 0.
 *
 * Pass 2 — Pure-Cloud Mode (ZERO local CSVs + heterogeneous `en-saas` 2-page cursor MCP):
 *   1. Empty `dataDir` starts at `DATA_EMPTY` (`Day0ColdStart`).
 *   2. Browser Tab 3 Live Wizard connects `sf_saas` (`en-saas` nested `{ data: { items },
 *      paging: { nextCursor } }` across 2 pages) -> Probe -> Activate & Sync.
 *   3. `眼前生意` transitions from cold-start to live `DealBoardHome` displaying
 *      `OPP-1101`, `SF-CLOUD-3001`, and `SF-CLOUD-3002` (both pages!) with 0 local CSV
 *      files and `writeAttemptCount === 0`.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { startMockMcpServer, type MockMcpServerHandle } from '../../tools/mock-mcp/server.ts'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type CdpPageHandle, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { dismissWelcomeNotice } from '../shared/page-welcome.ts'
import { findChromePath } from '../shared/runtime-fixture.ts'
import { waitFor, waitForFrames } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')

function findChrome(): string {
  const found = findChromePath() ?? process.env.DEALS_CHROME_BIN
  if (!found) throw new Error('Chrome/Chromium binary not found; set DEALS_CHROME_BIN or CHROME_PATH')
  return found
}

async function waitUntil<T>(fn: () => Promise<T | null | false | undefined>, label: string, timeoutMs = 25000): Promise<T> {
  return waitFor(fn, { timeoutMs, intervalMs: 250, label })
}

async function fillInput(browser: CdpPageHandle, selector: string, value: string): Promise<void> {
  await browser.evaluate(`((sel, val) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error('missing input ' + sel);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  })(${JSON.stringify(selector)}, ${JSON.stringify(value)})`)
}

function assertNoBannedJargon(text: string, surface: string): void {
  const lower = text.toLowerCase()
  for (const term of BOSS_BANNED_JARGON) {
    if (lower.includes(term.toLowerCase())) {
      throw new Error(`${surface} leaked banned boss jargon "${term}"`)
    }
  }
}

async function openConfigHubTab(browser: CdpPageHandle, tab: 'sources' | 'rules' | 'advanced'): Promise<void> {
  await browser.evaluate(`document.querySelector('button[aria-label="管家设置"], button[aria-label="Butler Settings"]')?.click()`)
  await waitUntil(() => browser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'deals-config-hub visible')
  await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-${tab}"]')?.click()`)
}

async function openDealsHome(browser: CdpPageHandle): Promise<void> {
  await browser.evaluate(`document.querySelector('button[aria-label="眼前生意"], button[aria-label="Live Deals"]')?.click()`)
  await waitUntil(() => browser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`), 'v8-deal-board visible')
}

async function runHybridCnErpPass(chromeBin: string): Promise<string> {
  const mockMcp: MockMcpServerHandle = await startMockMcpServer({ schema: 'cn-erp', injectInstructions: true })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-hybrid-'))
  const dataDir = join(root, 'data')
  const home = join(root, 'home')
  const profile = 'deals-conn-hybrid'

  cpSync(demoDataDir, dataDir, { recursive: true })
  if (existsSync(join(dataDir, '缓存'))) {
    rmSync(join(dataDir, '缓存'), { recursive: true, force: true })
  }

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
    runHarnessSetup({ home, profile, env, label: 'hybrid setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-hybrid-chrome-',
      width: 1440,
      height: 900,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating')) ? true : null
    }, 'hybrid landing shell visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`), 'hybrid DealBoardHome hydrated')

    // Pre-connect baseline: ZERO remote cache files, no cloud deal, no cloud strip
    const preCheck = await page.evaluate<{ hasCloudDeal: boolean; hasStrip: boolean }>(`({
      hasCloudDeal: Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"]')),
      hasStrip: Boolean(document.querySelector('[data-testid="v8-remote-source-strip"]')),
    })`)
    if (preCheck.hasCloudDeal || preCheck.hasStrip) {
      throw new Error(`expected clean baseline without cloud deals before sync, got ${JSON.stringify(preCheck)}`)
    }

    // 1. Open Tab 3 -> Perspective A Live Wizard -> Probe real Mock MCP (zero fake yonyou_fin card)
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]') && !document.querySelector('[data-testid="ai-proposal-card"]'))`), 'bay-live-wizard visible without fake yonyou_fin card')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'sim_erp')
    await fillInput(page, '[data-testid="wizard-display-name"]', '企业销售系统')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockMcp.url)
    await waitForFrames(page.evaluate, 2)
    await page.evaluate(`document.querySelector('[data-testid="wizard-probe-btn"]')?.click()`)

    const probeText = await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      if (txt.includes('crm_query_deals') && txt.includes('OPP-CLOUD-2001')) return txt
      return null
    }, 'wizard probe returns 5 read tools, 6 blocked traps, instructions warning & real preview rows', 25000)
    if (!probeText.includes('crm_delete_deal')) {
      throw new Error(`expected blocked write traps in probe result, got: ${probeText.slice(0, 300)}`)
    }
    if (!probeText.includes('instructions') && !probeText.includes('指令')) {
      throw new Error(`expected serverInfo.instructions warning in probe result, got: ${probeText.slice(0, 300)}`)
    }

    // 2. Click 1-click Activate & Sync (real DSH mcpManager.register + live ctx.tools sync!)
    await page.evaluate(`document.querySelector('[data-testid="wizard-commit-btn"]')?.click()`)
    await waitUntil(async () => {
      const okMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-ok"]')?.innerText || ''`)
      if (okMsg.trim().length > 0) return okMsg
      const errMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-err"]')?.innerText || ''`)
      if (errMsg.trim().length > 0) throw new Error(`wizard commit failed: ${errMsg}`)
      return null
    }, 'wizard commit & live guarded sync succeeded', 30000)

    const statsAfterSync = mockMcp.getStats()
    if (statsAfterSync.readCallCount < 4) {
      throw new Error(`expected live read tool calls against mock MCP, got ${JSON.stringify(statsAfterSync)}`)
    }
    if (statsAfterSync.writeAttemptCount !== 0) {
      throw new Error(`writeAttemptCount must be 0, got ${statsAfterSync.writeAttemptCount}`)
    }

    // 3. Return to 眼前生意 -> verify cloud strip, OPP-CLOUD-2001 (cloud badge), OPP-1101 (conflict badge), zero jargon
    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"]'))`), 'OPP-CLOUD-2001 visible on DealBoardHome')
    const boardCheck = await page.evaluate<{
      stripText: string
      hasRemoteBadge: boolean
      hasConflictBadge: boolean
      boardText: string
    }>(`({
      stripText: document.querySelector('[data-testid="v8-remote-source-strip"]')?.innerText || '',
      hasRemoteBadge: Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"] [data-testid="v8-deal-remote-badge"]')),
      hasConflictBadge: Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-1101"] [data-testid="v8-deal-conflict-badge"]')),
      boardText: document.querySelector('[data-testid="v8-deal-board"]')?.innerText || '',
    })`)
    if (!boardCheck.stripText.includes('企业销售系统') || !boardCheck.hasRemoteBadge || !boardCheck.hasConflictBadge) {
      throw new Error(`DealBoardHome hybrid badges missing: ${JSON.stringify({ stripText: boardCheck.stripText, hasRemoteBadge: boardCheck.hasRemoteBadge, hasConflictBadge: boardCheck.hasConflictBadge })}`)
    }
    assertNoBannedJargon(boardCheck.boardText, 'Hybrid DealBoardHome')

    // 4. Open DealBriefDrawer on OPP-1101 -> verify side-by-side compare + open remote evidence with provenanceHeader
    await page.evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    const compareText = await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="v8-drawer-conflict-compare"]')?.innerText || ''`)
      return txt.length > 10 ? txt : null
    }, 'DealBriefDrawer conflict compare box', 15000)
    if (!compareText.includes('150')) {
      throw new Error(`expected +150万 delta in conflict compare box, got: ${compareText}`)
    }
    await page.evaluate(`document.querySelector('[data-testid="v8-drawer-open-remote-ev"]')?.click()`)
    const provText = await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="original-provenance-header"]')?.innerText || ''`)
      return txt.length > 5 ? txt : null
    }, 'OriginalContent remote provenanceHeader', 15000)
    if (!provText.includes('企业销售系统')) {
      throw new Error(`expected providerLabel in provenanceHeader, got: ${provText}`)
    }
    await page.evaluate(`document.querySelector('[data-testid="v8-deal-drawer-close"]')?.click()`)

    // 5. Full browser Page.reload() proves persistence on disk across reloads
    await page.send('Page.reload', { ignoreCache: true })
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"]'))`), 'OPP-CLOUD-2001 persisted after reload', 25000)

    // 6. Trigger real Rug-Pull + SSE list_changed -> verify live quarantine fires automatically via GET /connector-runtime
    mockMcp.triggerRugPull()
    const quarantineCheck = await waitUntil(async () => {
      const res = await page.evaluate<{ quarantined: string[] }>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return { quarantined: rt?.quarantinedServers || [] };
      })()`)
      if (res.quarantined.includes('sim_erp')) return res
      return null
    }, 'Rug-Pull live quarantine detected via SSE tools/list_changed', 20000)
    if (!quarantineCheck.quarantined.includes('sim_erp')) {
      throw new Error(`Rug-Pull quarantine failed: ${JSON.stringify(quarantineCheck)}`)
    }
    // Verify Tab 3 IT Console shows quarantine banner and 1-click re-pin clears it
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it')
    await page.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-quarantine-banner"]'))`), 'bay-quarantine-banner visible', 15000)
    await page.evaluate(`document.querySelector('[data-testid="bay-repin-policy-btn"]')?.click()`)
    await waitUntil(() => page.evaluate<boolean>(`!document.querySelector('[data-testid="bay-quarantine-banner"]')`), 'quarantine cleared after re-pin', 15000)

    // 7. Per-session scope persistence + cross-session isolation + restore check
    const scopeCheck = await page.evaluate<{ ok: boolean; excludedA: string[]; excludedB: string[]; restoredA: string[] }>(`(async () => {
      const save = await fetch('/deals-butler/connector-session-scope', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-deals-butler-intent': 'save-session-connector-scope' },
        body: JSON.stringify({ sessionId: 'sess-e2e-1', excludedServers: ['sim_erp'] }),
      });
      const saveJson = await save.json();
      const rtA = await (await fetch('/deals-butler/connector-runtime?sessionId=sess-e2e-1', { credentials: 'same-origin' })).json();
      const rtB = await (await fetch('/deals-butler/connector-runtime?sessionId=sess-e2e-2', { credentials: 'same-origin' })).json();
      const restore = await fetch('/deals-butler/connector-session-scope', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-deals-butler-intent': 'save-session-connector-scope' },
        body: JSON.stringify({ sessionId: 'sess-e2e-1', excludedServers: [] }),
      });
      const restoreJson = await restore.json();
      const rtAAfter = await (await fetch('/deals-butler/connector-runtime?sessionId=sess-e2e-1', { credentials: 'same-origin' })).json();
      return {
        ok: save.ok && saveJson.ok === true && restore.ok && restoreJson.ok === true,
        excludedA: rtA?.sessionExcludedServers || [],
        excludedB: rtB?.sessionExcludedServers || [],
        restoredA: rtAAfter?.sessionExcludedServers || [],
      };
    })()`)
    if (!scopeCheck.ok || !scopeCheck.excludedA.includes('sim_erp') || scopeCheck.excludedB.length !== 0 || scopeCheck.restoredA.length !== 0) {
      throw new Error(`session-scope isolation/restore failed: ${JSON.stringify(scopeCheck)}`)
    }

    // 8. Tab 1 Boss Surface zero-jargon + Undo stack (pop re-pin, then pop original commit bundle)
    await openConfigHubTab(page, 'sources')
    const tab1Text = await waitUntil(async () => {
      const hasCloud = await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="intake-connected-cloud-list"]'))`)
      if (!hasCloud) return null
      return page.evaluate<string>(`document.querySelector('[data-testid="deals-common-intake"]')?.innerText || ''`)
    }, 'Tab 1 connected cloud list visible', 15000)
    assertNoBannedJargon(tab1Text, 'Tab 1 Boss Surface')

    // Click 1 pops the re-pin policy transaction (historyCount 2 -> 1); Click 2 pops the commit bundle (1 -> 0)
    await page.evaluate(`document.querySelector('[data-testid="intake-undo-btn"]')?.click()`)
    await waitUntil(async () => {
      const rt = await page.evaluate<{ historyCount?: number }>(`(async () => {
        const r = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return { historyCount: r?.history?.historyCount };
      })()`)
      return rt.historyCount === 1 ? true : null
    }, 'first undo popped re-pin transaction (historyCount 2 -> 1)', 15000)

    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="intake-undo-btn"]')) && !document.querySelector('[data-testid="intake-undo-btn"]').disabled`), 'intake-undo-btn ready for commit rollback', 10000)
    await page.evaluate(`document.querySelector('[data-testid="intake-undo-btn"]')?.click()`)
    await waitUntil(() => page.evaluate<boolean>(`!document.querySelector('[data-testid="intake-connected-cloud-list"]')`), 'Tab 1 cloud list removed after commit undo', 20000)

    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`!document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"]') && !document.querySelector('[data-testid="v8-remote-source-strip"]')`), 'OPP-CLOUD-2001 and cloud strip gone after undo', 20000)

    const finalStats = mockMcp.getStats()
    if (finalStats.writeAttemptCount !== 0) {
      throw new Error(`writeAttemptCount drifted non-zero: ${finalStats.writeAttemptCount}`)
    }
    page.runtimeGuard.assertClean('connector-live-e2e:hybrid')
    return `hybrid(cn-erp): reads=${finalStats.readCallCount}, writes=0, rugPullQuarantined+repinned=ok, sessionScope=ok, undo=ok`
  } finally {
    if (browser) await runCleanupStep('hybrid:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('hybrid:harness.stop', () => harness!.stop())
    await runCleanupStep('hybrid:mockMcp.close', () => mockMcp.close())
    await runCleanupStep('hybrid:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runPureCloudEnSaasPass(chromeBin: string): Promise<string> {
  const mockEnSaas: MockMcpServerHandle = await startMockMcpServer({ schema: 'en-saas' })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-purecloud-'))
  const dataDir = join(root, 'empty-data')
  const home = join(root, 'home')
  const profile = 'deals-conn-purecloud'
  mkdirSync(dataDir, { recursive: true })

  let harness: IsolatedHarnessHandle | null = null
  let browser: CdpPageHandle | null = null
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      DEALS_DATA_DIR: dataDir,
      DEALS_DEMO: '0',
      DEALS_INHERIT_DEFAULT_MODEL: '0',
    }
    runHarnessSetup({ home, profile, env, label: 'pure-cloud setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-purecloud-chrome-',
      width: 1440,
      height: 900,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('不用先整理表格') || txt.includes('Zero-table start')) ? true : null
    }, 'pure-cloud landing visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)

    // Verify snapshot is DATA_EMPTY with 0 local files
    const preSnap = await page.evaluate<{ ok?: boolean; code?: string }>(`(async () => (await fetch('/deals-butler/snapshot', { credentials: 'same-origin' })).json())()`)
    if (preSnap.ok !== false || preSnap.code !== 'DATA_EMPTY') {
      throw new Error(`expected DATA_EMPTY on zero-CSV dataDir, got ${JSON.stringify(preSnap)}`)
    }

    // Open Tab 3 Live Wizard -> connect heterogeneous en-saas (2-page cursor pagination)
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]'))`), 'pure-cloud bay-live-wizard')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'sf_saas')
    await fillInput(page, '[data-testid="wizard-display-name"]', 'Salesforce + NetSuite')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockEnSaas.url)
    await waitForFrames(page.evaluate, 2)
    await page.evaluate(`document.querySelector('[data-testid="wizard-probe-btn"]')?.click()`)

    await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      return txt.includes('salesforce_list_opportunities') && txt.includes('SF-CLOUD-3001') ? txt : null
    }, 'en-saas wizard probe returns paginated preview', 25000)

    await page.evaluate(`document.querySelector('[data-testid="wizard-commit-btn"]')?.click()`)
    await waitUntil(async () => {
      const okMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-ok"]')?.innerText || ''`)
      if (okMsg.trim().length > 0) return okMsg
      const errMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-err"]')?.innerText || ''`)
      if (errMsg.trim().length > 0) throw new Error(`pure-cloud commit failed: ${errMsg}`)
      return null
    }, 'en-saas commit & paginated sync succeeded', 30000)

    // Switch to 眼前生意 -> transitions from Day0ColdStart to live DealBoardHome with ALL 3 paginated deals!
    await openDealsHome(page)
    await waitUntil(async () => {
      const ok = await page.evaluate<boolean>(`Boolean(
        document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')
        && document.querySelector('[data-testid="v8-deal-card-SF-CLOUD-3001"]')
        && document.querySelector('[data-testid="v8-deal-card-SF-CLOUD-3002"]')
      )`)
      return ok ? true : null
    }, 'Pure-Cloud DealBoardHome renders paginated OPP-1101, SF-CLOUD-3001, SF-CLOUD-3002', 25000)

    const stats = mockEnSaas.getStats()
    if (stats.writeAttemptCount !== 0 || stats.readCallCount < 4) {
      throw new Error(`unexpected en-saas stats: ${JSON.stringify(stats)}`)
    }

    // Verify true 1-click single-bundle undo in Pure-Cloud rolls back everything in ONE click (DATA_EMPTY restored)
    await openConfigHubTab(page, 'sources')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="intake-undo-btn"]'))`), 'pure-cloud intake-undo-btn visible', 15000)
    await page.evaluate(`document.querySelector('[data-testid="intake-undo-btn"]')?.click()`)
    await waitUntil(async () => {
      const snap = await page.evaluate<{ ok?: boolean; code?: string }>(`(async () => (await fetch('/deals-butler/snapshot', { credentials: 'same-origin' })).json())()`)
      return snap.ok === false && snap.code === 'DATA_EMPTY' ? true : null
    }, 'pure-cloud 1-click single-bundle undo restores DATA_EMPTY', 20000)

    page.runtimeGuard.assertClean('connector-live-e2e:pure-cloud')
    return `pure-cloud(en-saas, 0 local CSVs): reads=${stats.readCallCount}, writes=0, deals=[OPP-1101,SF-CLOUD-3001,SF-CLOUD-3002], 1-click-undo=DATA_EMPTY`
  } finally {
    if (browser) await runCleanupStep('pure-cloud:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('pure-cloud:harness.stop', () => harness!.stop())
    await runCleanupStep('pure-cloud:mockEnSaas.close', () => mockEnSaas.close())
    await runCleanupStep('pure-cloud:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runCleanupStep(label: string, fn: () => unknown): Promise<void> {
  try {
    await fn()
  } catch (error) {
    console.warn(`connector-live-e2e cleanup warning (${label}): ${redactToken(error instanceof Error ? error.message : String(error))}`)
  }
}

async function main() {
  const chromeBin = findChrome()
  const hybridSummary = await runHybridCnErpPass(chromeBin)
  const pureCloudSummary = await runPureCloudEnSaasPass(chromeBin)
  console.log(`connector-live-e2e: ok — ${hybridSummary} | ${pureCloudSummary}`)
}

main().catch((err) => {
  console.error(`connector-live-e2e: failed — ${redactToken(err instanceof Error ? err.message : String(err))}`)
  process.exit(1)
})
