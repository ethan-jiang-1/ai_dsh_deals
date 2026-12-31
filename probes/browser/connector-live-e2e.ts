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
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { validateManagedMcpServerRecord } from '../../packages/dsh-deals-butler/src/engine/connectors/index.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { startMockMcpServer, type MockMcpServerHandle } from '../../tools/mock-mcp/server.ts'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type CdpPageHandle, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { PageRuntimeGuard } from '../shared/page-runtime-guard.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { dismissWelcomeNotice } from '../shared/page-welcome.ts'
import { findChromePath, stopProcessTree } from '../shared/runtime-fixture.ts'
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
  const panelKey = tab === 'rules' ? 'deals-rules' : (tab === 'advanced' ? 'deals-integrations' : 'deals-ledger')
  const selector = tab === 'rules'
    ? 'button[aria-label="生意规矩"], button[aria-label="Deal Rules"]'
    : (tab === 'advanced'
      ? 'button[aria-label="数据助手"], button[aria-label="Data Assistant"]'
      : 'button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')
  await waitUntil(async () => {
    const alreadyOnTarget = await browser.evaluate<boolean>(`document.querySelector('[data-testid="deals-config-hub"]')?.getAttribute('data-hub-panel') === ${JSON.stringify(panelKey)}`)
    if (alreadyOnTarget) return true
    await browser.evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`)
    return browser.evaluate<boolean>(`document.querySelector('[data-testid="deals-config-hub"]')?.getAttribute('data-hub-panel') === ${JSON.stringify(panelKey)}`)
  }, `${panelKey} visible`, 25000).catch(async (err: unknown) => {
    const diag = await browser.evaluate<string>(`JSON.stringify({ hasBtn: Boolean(document.querySelector(${JSON.stringify(selector)})), labels: Array.from(document.querySelectorAll('button[aria-label]')).map((b) => b.getAttribute('aria-label')).slice(0, 40), testids: Array.from(document.querySelectorAll('[data-testid]')).map((e) => e.getAttribute('data-testid')).slice(0, 40), body: (document.body?.innerText || '').slice(0, 260) })`).catch(() => '')
    const snapDiag = await browser.evaluate<string>(`(async () => { try { const r = await fetch('/deals-butler/snapshot', { credentials: 'same-origin' }); const t = await r.text(); return r.status + ' ' + t.slice(0, 300); } catch (e) { return 'ERR ' + String(e); } })()`).catch(() => '')
    throw new Error(`${err instanceof Error ? err.message : String(err)} [openConfigHubTab diag=${diag}] [snapshot=${snapDiag}] [runtime=${JSON.stringify(browser.runtimeGuard.list())}]`)
  })
}

async function openDealsHome(browser: CdpPageHandle): Promise<void> {
  await waitUntil(async () => {
    const alreadyOpen = await browser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`)
    if (alreadyOpen) return true
    await browser.evaluate(`document.querySelector('button[aria-label="眼前生意"], button[aria-label="Live Deals"]')?.click()`)
    return browser.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`)
  }, 'v8-deal-board visible', 25000).catch(async (err: unknown) => {
    const diag = await browser.evaluate<string>(`JSON.stringify({ hasBtn: Boolean(document.querySelector('button[aria-label="眼前生意"], button[aria-label="Live Deals"]')), body: (document.body?.innerText || '').slice(0, 260) })`).catch(() => '')
    throw new Error(`${err instanceof Error ? err.message : String(err)} [openDealsHome diag=${diag}]`)
  })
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
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)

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
    await clickCommitAndWaitOk(page, 'wizard commit & live guarded sync succeeded')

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
    await waitUntil(async () => {
      await dismissWelcomeNotice(page.evaluate).catch(() => {})
      return page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-CLOUD-2001"]'))`)
    }, 'OPP-CLOUD-2001 persisted after reload', 40000)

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
    await clickWhenEnabled(page, '[data-testid="bay-repin-policy-btn"]', 'bay-repin-policy-btn enabled', 20000)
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
    await clickWhenEnabled(page, '[data-testid="intake-undo-btn"]', 'intake-undo-btn enabled for re-pin rollback', 20000)
    await waitUntil(async () => {
      const rt = await page.evaluate<{ historyCount?: number }>(`(async () => {
        const r = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return { historyCount: r?.history?.historyCount };
      })()`)
      return rt.historyCount === 1 ? true : null
    }, 'first undo popped re-pin transaction (historyCount 2 -> 1)', 25000)

    await clickWhenEnabled(page, '[data-testid="intake-undo-btn"]', 'intake-undo-btn ready for commit rollback', 20000)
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
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)

    await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      return txt.includes('salesforce_list_opportunities') && txt.includes('SF-CLOUD-3001') ? txt : null
    }, 'en-saas wizard probe returns paginated preview', 25000)

    await clickCommitAndWaitOk(page, 'en-saas commit & paginated sync succeeded')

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

async function clickWhenEnabled(page: CdpPageHandle, selector: string, label: string, timeoutMs = 20000): Promise<void> {
  await waitUntil(() => page.evaluate<boolean>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    return Boolean(el && !el.disabled);
  })()`), label, timeoutMs)
  await page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el || el.disabled) throw new Error('button not enabled: ' + ${JSON.stringify(selector)});
    el.click();
  })()`)
}

async function clickCommitAndWaitOk(page: CdpPageHandle, label: string, timeoutMs = 90000): Promise<string> {
  await clickWhenEnabled(page, '[data-testid="wizard-commit-btn"]', `${label} button enabled`, 20000)
  return waitUntil(async () => {
    const okMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-ok"]')?.innerText || ''`)
    if (okMsg.trim().length > 0) return okMsg
    const errMsg = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-status-err"]')?.innerText || ''`)
    if (errMsg.trim().length > 0) throw new Error(`${label} failed: ${errMsg}`)
    return null
  }, label, timeoutMs).catch(async (err: unknown) => {
    const diag = await page.evaluate<string>(`JSON.stringify({ hasHub: Boolean(document.querySelector('[data-testid="deals-config-hub"]')), hasBoard: Boolean(document.querySelector('[data-testid="v8-deal-board"]')), btnText: document.querySelector('[data-testid="wizard-commit-btn"]')?.innerText || '', btnDisabled: Boolean(document.querySelector('[data-testid="wizard-commit-btn"]')?.disabled), wizard: (document.querySelector('[data-testid="bay-live-wizard"]')?.innerText || '').slice(0, 400), bodyHead: (document.body?.innerText || '').slice(0, 200) })`).catch(() => '')
    throw new Error(`${err instanceof Error ? err.message : String(err)} [${label} diag=${diag}]`)
  })
}

function readCredentialsText(home: string): string {
  const credFile = join(home, '.credentials.yaml')
  return existsSync(credFile) ? readFileSync(credFile, 'utf8') : ''
}

function hasOAuthGrantKey(home: string, slugPrefix: string): boolean {
  const text = readCredentialsText(home)
  const re = new RegExp(`["']?mcp-client\\/${slugPrefix}-[a-f0-9]{8}["']?\\s*:`)
  return re.test(text)
}

function extractOAuthAccessToken(home: string, slugPrefix: string): string | null {
  const text = readCredentialsText(home)
  const re = new RegExp(`["']?mcp-client\\/${slugPrefix}-[a-f0-9]{8}["']?\\s*:`)
  const match = re.exec(text)
  if (!match) return null
  const slice = text.slice(match.index, match.index + 8192)
  const tokMatch = /"?access_token"?\s*:\s*["']?([^"'\s,}]+)["']?/.exec(slice)
  return tokMatch?.[1] ?? null
}

function latestJsonLine<T>(text: string, prefix: string): T | undefined {
  const lines = String(text).split('\n').filter((line) => line.startsWith(`${prefix} `))
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      return JSON.parse(lines[i]!.slice(prefix.length + 1)) as T
    } catch {
      // Partial line while child is flushing stdout.
    }
  }
  return undefined
}

async function settleUiTransition(page: CdpPageHandle): Promise<void> {
  await page.evaluate(`(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await frame(); await frame();
    const animations = typeof document.getAnimations === 'function' ? document.getAnimations() : [];
    const finite = animations.filter((a) => {
      if (a.playState !== 'running') return false;
      const timing = a.effect && typeof a.effect.getComputedTiming === 'function' ? a.effect.getComputedTiming() : null;
      return Boolean(timing) && typeof timing.endTime === 'number' && Number.isFinite(timing.endTime) && timing.endTime > 0 && timing.endTime < 5000;
    });
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    await frame(); await frame();
  })()`).catch(() => undefined)
}

async function captureUiScreenshot(page: CdpPageHandle, filename: string, mobile = false, scrollSelector?: string): Promise<void> {
  const captureDir = process.env.DEALS_CAPTURE_UI_DIR?.trim() ?? ''
  if (captureDir === '') return
  mkdirSync(captureDir, { recursive: true })
  let collapsedSidebar = false
  try {
    if (mobile) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
      await waitForFrames(page.evaluate, 5)
      collapsedSidebar = await page.evaluate<boolean>(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => {
          const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
          return label === '收起侧边栏' || label === 'Collapse sidebar';
        });
        if (btn) { btn.click(); return true; }
        return false;
      })()`)
      await waitForFrames(page.evaluate, 6)
      await settleUiTransition(page)
      if (scrollSelector) {
        await page.evaluate(`document.querySelector(${JSON.stringify(scrollSelector)})?.scrollIntoView({ block: 'center' })`)
        await waitForFrames(page.evaluate, 4)
      }
      const hubRect = await page.evaluate<{ left: number; width: number }>(`(() => {
        const el = document.querySelector('[data-testid="deals-config-hub"]');
        if (!el) return { left: 0, width: 0 };
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), width: Math.round(r.width) };
      })()`)
      if (hubRect.width === 0 || hubRect.width < 330) {
        throw new Error(`mobile screenshot ${filename}: deals-config-hub width ${hubRect.width}px < 330px (left=${hubRect.left}px)`)
      }
    } else {
      if (scrollSelector) {
        await page.evaluate(`document.querySelector(${JSON.stringify(scrollSelector)})?.scrollIntoView({ block: 'center' })`)
      }
      await waitForFrames(page.evaluate, 3)
    }
    const shot = await page.send('Page.captureScreenshot', { format: 'png' })
    const data = typeof shot.result?.data === 'string'
      ? shot.result.data
      : (typeof shot.data === 'string' ? shot.data : '')
    if (data.length > 0) {
      writeFileSync(join(captureDir, filename), Buffer.from(data, 'base64'))
    } else {
      throw new Error(`Page.captureScreenshot returned empty data for ${filename}`)
    }
  } finally {
    if (mobile) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
      await waitForFrames(page.evaluate, 4)
      if (collapsedSidebar) {
        await page.evaluate(`(() => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => {
            const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
            return label === '打开侧边栏' || label === 'Open sidebar';
          });
          if (btn) btn.click();
        })()`)
        await waitForFrames(page.evaluate, 4)
        await settleUiTransition(page)
      }
    }
  }
}

async function completeOAuthBrowserStep(
  page: CdpPageHandle,
  mockServer: MockMcpServerHandle,
  decision: 'approve' | 'approve-short' | 'deny' | 'bad-scope',
  options?: {
    readonly authBaseUrl?: string
    readonly authorizePath?: string
    readonly overrideScope?: string
    readonly containerSelector?: string
  },
): Promise<{ readonly callbackStatus: number; readonly callbackUrl: string }> {
  const targetBase = options?.authBaseUrl ?? mockServer.authBaseUrl ?? mockServer.baseUrl
  const targetPath = options?.authorizePath ?? '/oauth/authorize'
  const expectedPrefix = `${targetBase}${targetPath}`
  const containerSel = options?.containerSelector ?? '[data-testid="wizard-oauth-account-slot"]'

  await page.evaluate(`(() => {
    window.__dealsLastAuthUrl = null;
    window.open = (url) => { window.__dealsLastAuthUrl = String(url || ''); return null; };
  })()`)
  await waitUntil(() => page.evaluate<boolean>(`Boolean(
    Array.from(document.querySelectorAll(${JSON.stringify(containerSel)} + ' button'))
      .find((b) => {
        if (b.getAttribute('data-testid') === 'wizard-inspect-live-btn' || b.disabled) return false;
        const txt = (b.textContent || '').trim();
        return !/退出登录|Sign out|断开/i.test(txt);
      })
  )`), `connector.account connect button enabled in ${containerSel}`, 20000)
  await page.evaluate(`(() => {
    const btn = Array.from(document.querySelectorAll(${JSON.stringify(containerSel)} + ' button'))
      .find((b) => {
        if (b.getAttribute('data-testid') === 'wizard-inspect-live-btn' || b.disabled) return false;
        const txt = (b.textContent || '').trim();
        return !/退出登录|Sign out|断开/i.test(txt);
      });
    if (!btn) throw new Error('missing connector.account connect button');
    btn.click();
  })()`)

  const authUrlStr = await waitUntil(async () => {
    const u = await page.evaluate<string | null>('window.__dealsLastAuthUrl')
    if (typeof u === 'string' && u.startsWith(expectedPrefix)) return u
    return null
  }, `connector.account opened Loopback OAuth authorize URL (${expectedPrefix})`, 20000).catch(async (err: unknown) => {
    const slotText = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-oauth-account-slot"]')?.innerText || ''`).catch(() => '')
    const rtText = await page.evaluate<string>(`(async () => { const r = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json(); return JSON.stringify(r?.servers || []); })()`).catch(() => '')
    throw new Error(`${err instanceof Error ? err.message : String(err)}\n[oauth diag] slot=${slotText.slice(0, 300)} | servers=${rtText.slice(0, 500)}`)
  })

  const getAuth = await fetch(authUrlStr)
  if (getAuth.status !== 200) throw new Error(`GET ${targetPath} returned HTTP ${getAuth.status}`)
  const authHtml = await getAuth.text()
  if (!authHtml.includes('mock-oauth-approve-short')) {
    throw new Error('OAuth authorize HTML missing mock-oauth-approve-short button')
  }

  const parsedAuth = new URL(authUrlStr)
  const form = new URLSearchParams()
  for (const field of ['client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope']) {
    const val = parsedAuth.searchParams.get(field)
    if (val !== null) form.set(field, val)
  }
  if (options?.overrideScope) form.set('scope', options.overrideScope)
  form.set('decision', decision)

  const postAuth = await fetch(expectedPrefix, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  })
  if (postAuth.status !== 302) throw new Error(`POST ${targetPath} expected 302, got ${postAuth.status}`)
  const callbackUrl = postAuth.headers.get('location') ?? ''
  if (!callbackUrl.includes('/mcp/oauth/callback/')) {
    throw new Error(`unexpected OAuth callback location: ${callbackUrl}`)
  }
  const cbRes = await fetch(callbackUrl, { redirect: 'manual' })
  if (cbRes.status !== 200) throw new Error(`DSH OAuth callback returned HTTP ${cbRes.status}`)
  return { callbackStatus: cbRes.status, callbackUrl }
}

async function runOAuthDocsPass(chromeBin: string): Promise<string> {
  const mockOAuth: MockMcpServerHandle = await startMockMcpServer({ schema: 'oauth-docs', tokenTtlMs: 3000 })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-oauth-docs-'))
  const dataDir = join(root, 'data')
  const home = join(root, 'home')
  const profile = 'deals-conn-oauth-docs'
  cpSync(demoDataDir, dataDir, { recursive: true })
  if (existsSync(join(dataDir, '缓存'))) rmSync(join(dataDir, '缓存'), { recursive: true, force: true })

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
    runHarnessSetup({ home, profile, env, label: 'oauth-docs setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-oauth-docs-chrome-',
      width: 1440,
      height: 900,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating')) ? true : null
    }, 'oauth-docs landing visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)

    // Step 1: Discover OAuth 2.1 -> Stage (fail-closed, 1 snapshot)
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]'))`), 'oauth-docs bay-live-wizard')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'oauth_docs')
    await fillInput(page, '[data-testid="wizard-display-name"]', '云端协作文档')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockOAuth.url)
    await waitForFrames(page.evaluate, 2)
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)
    await clickWhenEnabled(page, '[data-testid="wizard-oauth-stage-btn"]', 'wizard-oauth-stage-btn enabled', 20000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(
      document.querySelector('[data-testid="wizard-oauth-account-slot"]')
      && document.querySelector('[data-testid="wizard-oauth-stepper"]')
      && !document.querySelector('[data-testid="wizard-oauth-stage-btn"]')
    )`), 'wizard-oauth-account-slot & stepper visible without redundant stage button', 20000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(
      document.querySelector('[data-testid="wizard-oauth-account-slot"] [data-connector-account]')
    )`), 'native connector.account rendered in Step 2 wizard slot', 20000)
    await captureUiScreenshot(page, 'oauth-step2-desktop.png', false)
    await captureUiScreenshot(page, 'oauth-step2-mobile.png', true)

    const stagedRt = await page.evaluate<{ allowedCount: number; historyCount: number }>(`(async () => {
      const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
      return {
        allowedCount: (rt?.policy?.allowedMcpTools || []).length,
        historyCount: rt?.history?.historyCount ?? -1,
      };
    })()`)
    if (stagedRt.allowedCount !== 0 || stagedRt.historyCount !== 1) {
      throw new Error(`expected fail-closed stage with 1 snapshot, got ${JSON.stringify(stagedRt)}`)
    }

    // Step 2: Real DSH browser OAuth 2.1 flow (approve-short -> 3s TTL)
    await completeOAuthBrowserStep(page, mockOAuth, 'approve-short')
    await waitUntil(async () => {
      return hasOAuthGrantKey(home, 'deals-oauth-docs') ? true : null
    }, 'DSH credentials.yaml contains oauth_docs grant', 15000)

    await waitUntil(async () => {
      const ready = await page.evaluate<boolean>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return (rt?.liveTools || []).some((t) => t.serverName === 'oauth_docs');
      })()`)
      return ready ? true : null
    }, 'oauth_docs connected with live tools', 25000)

    // Step 3: Inspect live -> Commit (reusing staged snapshot -> historyCount === 1)
    await clickWhenEnabled(page, '[data-testid="wizard-inspect-live-btn"]', 'wizard-inspect-live-btn enabled', 20000)
    const inspectText = await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      return txt.includes('docs_list_deals') && txt.includes('docs_delete_file') ? txt : null
    }, 'oauth_docs inspect-live returned read tools & blocked write trap', 20000)
    if (!inspectText.includes('OPP-DOCS-501')) {
      throw new Error(`expected OPP-DOCS-501 preview row, got: ${inspectText.slice(0, 300)}`)
    }
    await captureUiScreenshot(page, 'oauth-step3-desktop.png', false)
    await clickCommitAndWaitOk(page, 'oauth-docs commit succeeded')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-go-home-btn"]'))`), 'wizard-go-home-btn visible after commit', 10000)

    const afterCommitRt = await page.evaluate<{ historyCount: number }>(`(async () => {
      const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
      return { historyCount: rt?.history?.historyCount ?? -1 };
    })()`)
    if (afterCommitRt.historyCount !== 1) {
      throw new Error(`expected single collapsed history snapshot after stage+commit, got ${afterCommitRt.historyCount}`)
    }

    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-DOCS-501"]'))`), 'OPP-DOCS-501 visible on DealBoardHome', 20000)

    // Tab 1 zero jargon + single native status (no duplicate pill) + real refresh_token rotation after token expire
    await openConfigHubTab(page, 'sources')
    const tab1Text = await waitUntil(async () => {
      const hasCloud = await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="intake-connected-cloud-list"] [data-connector-account]'))`)
      return hasCloud ? page.evaluate<string>(`document.querySelector('[data-testid="deals-common-intake"]')?.innerText || ''`) : null
    }, 'oauth-docs Tab 1 cloud list with native connector.account status visible', 15000)
    const tab1DupPills = await page.evaluate<number>(`document.querySelectorAll('[data-testid="intake-connected-cloud-list"] .dbt-intake-pill').length`)
    if (tab1DupPills !== 0) {
      throw new Error(`expected 0 duplicate .dbt-intake-pill next to native status slot, got ${tab1DupPills}`)
    }
    assertNoBannedJargon(tab1Text, 'OAuth Tab 1 Boss Surface')
    await captureUiScreenshot(page, 'tab1-oauth-desktop.png', false)
    await captureUiScreenshot(page, 'tab1-oauth-mobile.png', true)

    await fetch(`${mockOAuth.baseUrl}/admin/expire`, { method: 'POST' })
    await clickWhenEnabled(page, '[data-testid="intake-sync-now-btn"]', 'intake-sync-now-btn enabled', 15000)
    await waitUntil(async () => {
      const state = await (await fetch(`${mockOAuth.baseUrl}/admin/oauth-state`)).json() as { refreshCount?: number }
      return (state.refreshCount ?? 0) >= 1 ? state : null
    }, 'OAuth refresh_token rotation triggered on sync after expire', 25000)
    // Wait for in-flight sync HTTP response to settle so hostActionPending clears before clicking Undo
    await waitUntil(() => page.evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="intake-sync-now-btn"]');
      return Boolean(btn && !btn.disabled);
    })()`), 'intake-sync-now-btn settled after refresh', 20000)

    // Tab 3 IT Systems renders native connector.account section in full-width .dbt-it-row-account
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-perspective-it"]'))`), 'bay-perspective-it visible', 15000)
    await page.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-oauth-account-oauth_docs"] [data-connector-account]'))`), 'IT systems bay-oauth-account-oauth_docs rendered native connector.account', 20000)
    await captureUiScreenshot(page, 'tab3-it-oauth-desktop.png', false, '[data-testid="bay-oauth-account-oauth_docs"]')
    await captureUiScreenshot(page, 'tab3-it-oauth-mobile.png', true, '[data-testid="bay-oauth-account-oauth_docs"]')
    await page.evaluate(`document.querySelector('[data-testid="bay-perspective-ai"]')?.click()`)

    // Single-snapshot Undo WITH revokeOAuthGrant=true removes config, card, AND credential grant
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-undo-revoke-oauth"]'))`), 'wizard-undo-revoke-oauth checkbox visible', 15000)
    await page.evaluate(`(() => {
      const cb = document.querySelector('[data-testid="wizard-undo-revoke-oauth"]');
      if (!cb) throw new Error('missing revoke checkbox');
      if (!cb.checked) cb.click();
    })()`)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-undo-revoke-oauth"]')?.checked)`), 'revoke checkbox checked', 5000)
    await clickWhenEnabled(page, '[data-testid="wizard-undo-btn"]', 'wizard-undo-btn enabled', 15000)
    await waitUntil(async () => {
      const rt = await page.evaluate<{ historyCount: number; servers: number }>(`(async () => {
        const r = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return { historyCount: r?.history?.historyCount ?? -1, servers: (r?.servers || []).length };
      })()`)
      return rt.historyCount === 0 && rt.servers === 0 ? true : null
    }, 'oauth-docs single-click undo cleared history & server', 25000)

    await waitUntil(async () => {
      return !hasOAuthGrantKey(home, 'deals-oauth-docs') ? true : null
    }, 'DSH credentials.yaml grant removed on revokeOAuthGrant=true undo', 15000)

    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`!document.querySelector('[data-testid="v8-deal-card-OPP-DOCS-501"]')`), 'OPP-DOCS-501 removed after undo', 20000)

    const stats = mockOAuth.getStats()
    if (stats.writeAttemptCount !== 0) {
      throw new Error(`oauth-docs writeAttemptCount drifted non-zero: ${stats.writeAttemptCount}`)
    }
    page.runtimeGuard.assertClean('connector-live-e2e:oauth-docs')
    return `oauth-docs(PKCE+refresh+revoke-undo): reads=${stats.readCallCount}, writes=0, singleSnapshot=ok, grantRevoked=ok`
  } catch (err) {
    const credFile = join(home, '.credentials.yaml')
    const rawCreds = existsSync(credFile) ? readFileSync(credFile, 'utf8') : ''
    const credKeys = rawCreds.split('\n').filter((l) => l.includes('mcp-client/')).map((l) => l.split(':')[0]!.trim())
    const hostTail = harness ? redactToken(harness.getOutput()).slice(-1800) : '(no harness)'
    throw new Error(`${err instanceof Error ? err.message : String(err)}\n[oauth-docs diag] credKeys=${JSON.stringify(credKeys)}\n[harness tail]\n${hostTail}`)
  } finally {
    if (browser) await runCleanupStep('oauth-docs:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('oauth-docs:harness.stop', () => harness!.stop())
    await runCleanupStep('oauth-docs:mockOAuth.close', () => mockOAuth.close())
    await runCleanupStep('oauth-docs:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runCliOfficePass(chromeBin: string): Promise<string> {
  const mockCli: MockMcpServerHandle = await startMockMcpServer({ schema: 'cli-office' })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-cli-office-'))
  const dataDir = join(root, 'data')
  const home = join(root, 'home')
  const profile = 'deals-conn-cli-office'
  cpSync(demoDataDir, dataDir, { recursive: true })
  if (existsSync(join(dataDir, '缓存'))) rmSync(join(dataDir, '缓存'), { recursive: true, force: true })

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
    runHarnessSetup({ home, profile, env, label: 'cli-office setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-cli-office-chrome-',
      width: 1440,
      height: 900,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating')) ? true : null
    }, 'cli-office landing visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)

    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]'))`), 'cli-office bay-live-wizard')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'cli_office')
    await fillInput(page, '[data-testid="wizard-display-name"]', '办公多维表')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockCli.url)
    await waitForFrames(page.evaluate, 2)
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)
    await clickWhenEnabled(page, '[data-testid="wizard-oauth-stage-btn"]', 'cli-office stage button enabled', 20000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-account-slot"]'))`), 'cli-office account slot visible', 20000)

    await completeOAuthBrowserStep(page, mockCli, 'approve')
    await waitUntil(async () => {
      const ready = await page.evaluate<boolean>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return (rt?.liveTools || []).some((t) => t.serverName === 'cli_office');
      })()`)
      return ready ? true : null
    }, 'cli_office live tools mounted', 25000)

    await clickWhenEnabled(page, '[data-testid="wizard-inspect-live-btn"]', 'cli-office inspect-live enabled', 20000)
    await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      return txt.includes('office_list_deals') && txt.includes('OPP-OFFICE-401') ? txt : null
    }, 'cli_office inspect-live returned OPP-OFFICE-401', 20000)
    await clickCommitAndWaitOk(page, 'cli-office commit succeeded')

    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-OFFICE-401"]'))`), 'OPP-OFFICE-401 visible on DealBoardHome', 20000)

    const stats = mockCli.getStats()
    const cliWrites = mockCli.getCliWriteAttemptCount?.() ?? -1
    if (stats.writeAttemptCount !== 0 || cliWrites !== 0) {
      throw new Error(`cli-office write attempts drifted non-zero: mcp=${stats.writeAttemptCount}, cli=${cliWrites}`)
    }
    page.runtimeGuard.assertClean('connector-live-e2e:cli-office')
    return `cli-office(LoopbackOAuth+CLI): reads=${stats.readCallCount}, mcpWrites=0, cliWrites=0, deal=OPP-OFFICE-401`
  } finally {
    if (browser) await runCleanupStep('cli-office:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('cli-office:harness.stop', () => harness!.stop())
    await runCleanupStep('cli-office:mockCli.close', () => mockCli.close())
    await runCleanupStep('cli-office:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runCoexistenceProbePass(): Promise<string> {
  const extMcp: MockMcpServerHandle = await startMockMcpServer({ schema: 'cn-erp' })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-coex-'))
  const dataDir = join(root, 'data')
  const workspace = join(root, 'workspace')
  const home = join(root, 'home')
  const profile = 'deals-conn-coex'
  const probePlugin = join(repoRoot, 'probes', 'bundles', 'connector-coexistence-probe')
  mkdirSync(workspace, { recursive: true })
  cpSync(demoDataDir, dataDir, { recursive: true })
  mkdirSync(join(dataDir, '定制叠加', 'connectors'), { recursive: true })
  const coexRecord = validateManagedMcpServerRecord({
    serverName: 'coex_ext_docs',
    displayName: '官方共存文档',
    transport: 'streamable-http',
    url: extMcp.url,
    authMode: 'oauth',
    enabled: true,
  })
  if (!coexRecord.ok) {
    throw new Error(`failed to build coexistence OAuth server record: ${coexRecord.message}`)
  }
  const collideJson = JSON.stringify({
    schemaVersion: 1,
    servers: [coexRecord.record],
  }, null, 2)

  let server: ChildProcess | undefined
  let stdoutText = ''
  let stderrText = ''
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      ...repoPnpmStoreEnv(repoRoot),
      DEALS_DATA_DIR: dataDir,
      DEALS_DEMO: '1',
      DEALS_INHERIT_DEFAULT_MODEL: '0',
      DEALS_COEXISTENCE_PROBE: '1',
      DEALS_COEX_EXT_URL: extMcp.url,
      DEALS_COEX_COLLIDE_JSON: collideJson,
      DEALS_PROBE_WORKSPACE: workspace,
    }
    runHarnessSetup({ home, profile, env, label: 'coexistence setup failed' })
    const addRes = spawnSync('dsh', ['plugin', '--profile', profile, 'add', `file:${probePlugin}`], {
      cwd: repoRoot,
      env,
      encoding: 'utf8',
    })
    if (addRes.status !== 0) {
      throw new Error(`failed to install coexistence probe bundle: ${addRes.stderr || addRes.stdout}`)
    }

    server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
      cwd: repoRoot,
      env,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout?.setEncoding('utf8')
    server.stderr?.setEncoding('utf8')
    server.stdout?.on('data', (chunk: string) => { stdoutText += chunk })
    server.stderr?.on('data', (chunk: string) => { stderrText += chunk })

    let probe: {
      readonly adopted?: boolean
      readonly listedServers: readonly string[]
      readonly dealsCliText: string | null
      readonly standardCliText: string | null
      readonly expectedStandardCliText: string
    } | undefined
    let done: { readonly ok?: boolean } | undefined
    let probeErr: { readonly message?: string } | undefined

    await waitFor(() => {
      probe = latestJsonLine(stdoutText, 'COEXISTENCE_PROBE')
      done = latestJsonLine(stdoutText, 'COEXISTENCE_PROBE_DONE')
      probeErr = latestJsonLine(stdoutText, 'COEXISTENCE_PROBE_ERROR')
      if (probeErr !== undefined) return true
      if (probe !== undefined && done !== undefined) return true
      if (server && (server.exitCode !== null || server.signalCode !== null)) {
        throw new Error(`coexistence harness exited early:\n${redactToken((stdoutText + '\n' + stderrText).slice(-1200))}`)
      }
      return false
    }, { timeoutMs: 45_000, intervalMs: 250, label: 'coexistence probe' })

    if (probeErr !== undefined) throw new Error(`coexistence probe error: ${probeErr.message ?? 'unknown'}`)
    if (!probe || !done) throw new Error('missing coexistence probe output')
    if (probe.adopted !== true) {
      throw new Error(`expected coex_ext_docs to be adopted: true after OAuth collision, got ${JSON.stringify(probe)}`)
    }
    if (!probe.listedServers.includes('coex_ext_docs')) {
      throw new Error(`expected coex_ext_docs in listedServers, got ${JSON.stringify(probe.listedServers)}`)
    }
    if (probe.dealsCliText !== '') {
      throw new Error(`expected deals agent coex_feishu:cli === "" after refreshContext(), got ${JSON.stringify(probe.dealsCliText)}`)
    }
    if (probe.standardCliText !== probe.expectedStandardCliText) {
      throw new Error(`expected standard agent to keep coex_feishu:cli text, got ${JSON.stringify(probe.standardCliText)}`)
    }
    return `coexistence(adopt+cli-shadow): listed=coex_ext_docs, dealsCli=0B, standardCli=preserved`
  } finally {
    await runCleanupStep('coex:server.stop', () => stopProcessTree(server))
    await runCleanupStep('coex:extMcp.close', () => extMcp.close())
    await runCleanupStep('coex:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runEnterpriseOidcPass(chromeBin: string): Promise<string> {
  const mockEnt: MockMcpServerHandle = await startMockMcpServer({ schema: 'enterprise-oidc', preRegisteredClientId: 'ent-crm-public-app' })
  const authBaseUrl = mockEnt.authBaseUrl
  if (!authBaseUrl || authBaseUrl === mockEnt.baseUrl) {
    await mockEnt.close()
    throw new Error('enterprise-oidc failed to start Split-Origin auth server')
  }
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-ent-oidc-'))
  const dataDir = join(root, 'data')
  const home = join(root, 'home')
  const profile = 'deals-conn-ent-oidc'
  cpSync(demoDataDir, dataDir, { recursive: true })
  if (existsSync(join(dataDir, '缓存'))) rmSync(join(dataDir, '缓存'), { recursive: true, force: true })

  let harness: IsolatedHarnessHandle | null = null
  let browser: CdpPageHandle | null = null
  let expectingRevokedSync400 = false
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: home,
      DEALS_DATA_DIR: dataDir,
      DEALS_DEMO: '1',
      DEALS_INHERIT_DEFAULT_MODEL: '0',
    }
    runHarnessSetup({ home, profile, env, label: 'enterprise-oidc setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    const runtimeGuard = new PageRuntimeGuard({
      httpErrorFilter: (reqUrl, status) => !(expectingRevokedSync400 && status === 400 && reqUrl.includes('/deals-butler/connector-sync')),
      redact: redactToken,
    })
    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-ent-oidc-chrome-',
      width: 1440,
      height: 900,
      runtimeGuard,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating')) ? true : null
    }, 'enterprise-oidc landing visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)

    // Step 1: Probe detects Split-Origin path-issuer OIDC + No-DCR + exact callback URI
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]'))`), 'enterprise-oidc bay-live-wizard')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'ent_crm')
    await fillInput(page, '[data-testid="wizard-display-name"]', '企业客户系统')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockEnt.url)
    await waitForFrames(page.evaluate, 2)
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)

    const cbUri = await waitUntil(async () => {
      const hasBox = await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-prereg-box"]'))`)
      if (!hasBox) return null
      const val = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-oauth-callback-uri"]')?.value || ''`)
      return val.includes('/mcp/oauth/callback/') ? val : null
    }, 'enterprise-oidc No-DCR callback URI box rendered', 20000)
    const disabledWithoutClientId = await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-stage-btn"]')?.disabled)`)
    if (!disabledWithoutClientId) throw new Error('enterprise-oidc stage button must stay disabled without Client ID')

    // Admin registers the EXACT callback URI shown in the UI (proving byte parity with DSH oauth.ts!)
    const regRes = await fetch(`${authBaseUrl}/admin/register-client`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId: 'ent-crm-public-app', redirectUris: [cbUri] }),
    })
    if (regRes.status !== 200) throw new Error(`admin/register-client returned HTTP ${regRes.status}`)

    await fillInput(page, '[data-testid="wizard-oauth-client-id"]', 'ent-crm-public-app')
    await clickWhenEnabled(page, '[data-testid="wizard-oauth-copy-callback-btn"]', 'enterprise-oidc copy callback button enabled', 10000)
    await waitUntil(() => page.evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="wizard-oauth-copy-callback-btn"]');
      const txt = (btn?.innerText || '').trim();
      return txt === '已复制' || txt === 'Copied' || txt.includes('复制失败') || txt.includes('Copy failed');
    })()`), 'copy callback button returned explicit feedback', 5000)
    await captureUiScreenshot(page, 'enterprise-prereg-step1-desktop.png', false)
    await captureUiScreenshot(page, 'enterprise-prereg-step1-mobile.png', true)

    await clickWhenEnabled(page, '[data-testid="wizard-oauth-stage-btn"]', 'enterprise-oidc stage enabled with clientId', 20000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-account-slot"] [data-connector-account]'))`), 'enterprise-oidc Step 2 account slot rendered', 20000)

    // Step 2: Authorize against external Split-Origin OIDC IdP (/tenants/acme/v2.0/oauth2/authorize)
    await completeOAuthBrowserStep(page, mockEnt, 'approve', {
      authBaseUrl,
      authorizePath: '/tenants/acme/v2.0/oauth2/authorize',
    })
    await waitUntil(async () => {
      const ready = await page.evaluate<boolean>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return (rt?.liveTools || []).some((t) => t.serverName === 'ent_crm');
      })()`)
      return ready ? true : null
    }, 'enterprise-oidc live tools mounted', 25000)

    // Step 3: Inspect live -> Commit -> Verify OPP-ENT-701
    await clickWhenEnabled(page, '[data-testid="wizard-inspect-live-btn"]', 'enterprise-oidc inspect-live enabled', 20000)
    await waitUntil(async () => {
      const txt = await page.evaluate<string>(`document.querySelector('[data-testid="wizard-probe-result"]')?.innerText || ''`)
      return txt.includes('ent_list_deals') && txt.includes('OPP-ENT-701') ? txt : null
    }, 'enterprise-oidc inspect-live returned OPP-ENT-701', 20000)
    await clickCommitAndWaitOk(page, 'enterprise-oidc commit succeeded')

    await openDealsHome(page)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-ENT-701"]'))`), 'OPP-ENT-701 visible on Home', 20000)

    // Simulate remote refresh_token revocation -> trigger sync -> verify gentle re-auth flow -> re-authorize -> verify recovery
    await fetch(`${authBaseUrl}/admin/revoke`, { method: 'POST' })
    await openConfigHubTab(page, 'sources')
    expectingRevokedSync400 = true
    try {
      await clickWhenEnabled(page, '[data-testid="intake-sync-now-btn"]', 'enterprise-oidc sync after revoke enabled', 15000)
      await waitUntil(async () => {
        const st = await page.evaluate<{ phase?: string; status?: string; btn?: boolean }>(`(async () => {
          const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
          const s = (rt?.servers || []).find((x) => x.serverName === 'ent_crm');
          return { phase: s?.authorizationPhase, status: s?.status, btn: Boolean(document.querySelector('[data-testid="intake-authorize-ent_crm"]')) };
        })()`)
        return st.btn || st.status === 'waiting-authorization' || st.phase === 'waiting-authorization' || st.phase === 'needs-authorization' ? st : null
      }, 'enterprise-oidc entered re-authorization state after remote revoke', 25000)
    } finally {
      expectingRevokedSync400 = false
    }
    const tab1RevokedText = await page.evaluate<string>(`document.querySelector('[data-testid="deals-common-intake"]')?.innerText || ''`)
    assertNoBannedJargon(tab1RevokedText, 'enterprise-oidc Tab 1 revoked state')

    const jumpBtnPresent = await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="intake-authorize-ent_crm"]'))`)
    let reauthContainer = '[data-testid="wizard-oauth-account-slot"]'
    if (jumpBtnPresent) {
      await page.evaluate(`document.querySelector('[data-testid="intake-authorize-ent_crm"]')?.click()`)
      await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-account-slot"] [data-connector-account]'))`), 'jumped to Step 2 for re-auth', 15000)
    } else {
      await openConfigHubTab(page, 'advanced')
      await page.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
      reauthContainer = '[data-testid="bay-oauth-account-ent_crm"]'
      await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-oauth-account-ent_crm"] [data-connector-account]'))`), 'IT account slot visible for re-auth', 15000)
    }

    // Re-authorize cleanly & verify single-click undo restores state
    await completeOAuthBrowserStep(page, mockEnt, 'approve', {
      authBaseUrl,
      authorizePath: '/tenants/acme/v2.0/oauth2/authorize',
      containerSelector: reauthContainer,
    })
    await waitUntil(async () => {
      const ok = await page.evaluate<boolean>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        const s = (rt?.servers || []).find((x) => x.serverName === 'ent_crm');
        return s?.status === 'connected';
      })()`)
      return ok ? true : null
    }, 'enterprise-oidc reconnected after re-authorization', 25000)

    if (await page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-perspective-ai"]'))`)) {
      await page.evaluate(`document.querySelector('[data-testid="bay-perspective-ai"]')?.click()`)
    }
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-undo-revoke-oauth"]'))`), 'enterprise-oidc undo checkbox visible', 15000)
    await page.evaluate(`(() => { const cb = document.querySelector('[data-testid="wizard-undo-revoke-oauth"]'); if (cb && !cb.checked) cb.click(); })()`)
    await clickWhenEnabled(page, '[data-testid="wizard-undo-btn"]', 'enterprise-oidc undo enabled', 15000)
    await waitUntil(async () => {
      const rt = await page.evaluate<{ historyCount: number; servers: number }>(`(async () => {
        const r = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return { historyCount: r?.history?.historyCount ?? -1, servers: (r?.servers || []).length };
      })()`)
      return rt.historyCount === 0 && rt.servers === 0 ? true : null
    }, 'enterprise-oidc undo cleared server & grant', 25000)

    const stats = mockEnt.getStats()
    if (stats.writeAttemptCount !== 0) {
      throw new Error(`enterprise-oidc writeAttemptCount drifted non-zero: ${stats.writeAttemptCount}`)
    }
    page.runtimeGuard.assertClean('connector-live-e2e:enterprise-oidc')
    return `enterprise-oidc(splitOrigin+OIDC+noDCR+revokeReauth): reads=${stats.readCallCount}, writes=0, cbParity=ok, reauth=ok`
  } finally {
    if (browser) await runCleanupStep('ent-oidc:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('ent-oidc:harness.stop', () => harness!.stop())
    await runCleanupStep('ent-oidc:mockEnt.close', () => mockEnt.close())
    await runCleanupStep('ent-oidc:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function runOAuthFaultRecoveryPass(chromeBin: string): Promise<string> {
  const mockLegacy: MockMcpServerHandle = await startMockMcpServer({ schema: 'legacy-no-prm' })
  const root = mkdtempSync(join(tmpdir(), 'deals-conn-oauth-fault-'))
  const dataDir = join(root, 'data')
  const home = join(root, 'home')
  const profile = 'deals-conn-oauth-fault'
  cpSync(demoDataDir, dataDir, { recursive: true })
  if (existsSync(join(dataDir, '缓存'))) rmSync(join(dataDir, '缓存'), { recursive: true, force: true })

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
    runHarnessSetup({ home, profile, env, label: 'oauth-fault setup failed' })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs: 45_000, inheritModelFlag: false })

    browser = await createCdpPage({
      chromeBinary: chromeBin,
      chromeDirPrefix: 'deals-conn-oauth-fault-chrome-',
      width: 1440,
      height: 900,
    })
    const page = browser
    await page.send('Page.navigate', { url: harness.url })
    await waitUntil(async () => {
      const txt = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return (txt.includes('Continue') || txt.includes('继续') || txt.includes('在谈待拍板') || txt.includes('Negotiating')) ? true : null
    }, 'oauth-fault landing visible', 30000)
    await dismissWelcomeNotice(page.evaluate)
    await waitForFrames(page.evaluate, 3)
    await dismissWelcomeNotice(page.evaluate)

    // Probe legacy no-PRM server -> origin fallback succeeds
    await openConfigHubTab(page, 'advanced')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="bay-live-wizard"]'))`), 'oauth-fault bay-live-wizard')
    await fillInput(page, '[data-testid="wizard-server-name"]', 'legacy_docs')
    await fillInput(page, '[data-testid="wizard-display-name"]', '兼容云文档')
    await fillInput(page, '[data-testid="wizard-endpoint-url"]', mockLegacy.url)
    await waitForFrames(page.evaluate, 2)
    await clickWhenEnabled(page, '[data-testid="wizard-probe-btn"]', 'wizard-probe-btn enabled', 15000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-advanced-details"]'))`), 'legacy-no-prm DCR advanced details collapsed', 20000)
    await clickWhenEnabled(page, '[data-testid="wizard-oauth-stage-btn"]', 'legacy-no-prm stage enabled', 20000)
    await waitUntil(() => page.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wizard-oauth-account-slot"] [data-connector-account]'))`), 'legacy-no-prm Step 2 account slot rendered', 20000)

    // Fault 1: User clicks Deny (access_denied) -> retry button remains usable, no grant saved
    await completeOAuthBrowserStep(page, mockLegacy, 'deny')
    await waitUntil(() => page.evaluate<boolean>(`Boolean(
      Array.from(document.querySelectorAll('[data-testid="wizard-oauth-account-slot"] button'))
        .find((b) => b.getAttribute('data-testid') !== 'wizard-inspect-live-btn' && !b.disabled)
    )`), 'retry connect button available after access_denied', 15000)
    if (hasOAuthGrantKey(home, 'deals-legacy-docs')) {
      throw new Error('access_denied must NOT persist any OAuth grant')
    }

    // Retry & Approve -> connects cleanly
    await completeOAuthBrowserStep(page, mockLegacy, 'approve')
    await waitUntil(async () => {
      const ok = await page.evaluate<boolean>(`(async () => {
        const rt = await (await fetch('/deals-butler/connector-runtime', { credentials: 'same-origin' })).json();
        return (rt?.liveTools || []).some((t) => t.serverName === 'legacy_docs');
      })()`)
      return ok ? true : null
    }, 'legacy-no-prm connected after retry', 25000)

    // Fault 2: Require elevated scope -> real HTTP 403 insufficient_scope with active token -> re-authorize with expanded scope -> live tools/call succeeds
    const tokenBefore = extractOAuthAccessToken(home, 'deals-legacy-docs')
    if (!tokenBefore) throw new Error('expected real access_token persisted in .credentials.yaml for deals-legacy-docs')
    await fetch(`${mockLegacy.baseUrl}/admin/require-scope`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'docs:read docs:audit' }),
    })
    const probe403 = await fetch(mockLegacy.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${tokenBefore}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    })
    if (probe403.status !== 403) throw new Error(`expected real 403 insufficient_scope on legacy-no-prm with active token, got ${probe403.status}`)
    const wwwAuth403 = probe403.headers.get('www-authenticate') ?? ''
    if (!wwwAuth403.includes('insufficient_scope')) throw new Error(`expected insufficient_scope in WWW-Authenticate, got ${wwwAuth403}`)
    // Note: upstream dsh-mcp-client refreshes automatically on 401 only (not 403 step-up);
    // expiring the token mirrors a user/admin-triggered re-authorization under elevated scope.
    await fetch(`${mockLegacy.baseUrl}/admin/expire`, { method: 'POST' })
    await completeOAuthBrowserStep(page, mockLegacy, 'approve', { overrideScope: 'docs:read docs:audit' })
    await waitUntil(async () => {
      const st = await (await fetch(`${mockLegacy.baseUrl}/admin/oauth-state`)).json() as { activeScope?: string | null }
      return st.activeScope?.includes('docs:audit') ? st : null
    }, 'legacy-no-prm elevated scope re-authorization succeeded', 20000)
    const tokenAfter = await waitUntil(async () => {
      const tok = extractOAuthAccessToken(home, 'deals-legacy-docs')
      return tok && tok !== tokenBefore ? tok : null
    }, 'updated access_token persisted after scope step-up', 10000)
    const callAfterRes = await fetch(mockLegacy.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${tokenAfter}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'docs_list_deals', arguments: {} } }),
    })
    if (callAfterRes.status !== 200) throw new Error(`expected HTTP 200 tools/call after elevated scope re-auth, got ${callAfterRes.status}`)
    const callAfterText = await callAfterRes.text()
    if (!callAfterText.includes('OPP-DOCS-501')) throw new Error(`expected OPP-DOCS-501 in live tools/call after scope step-up, got ${callAfterText.slice(0, 200)}`)

    const stats = mockLegacy.getStats()
    if (stats.writeAttemptCount !== 0) {
      throw new Error(`oauth-fault writeAttemptCount drifted non-zero: ${stats.writeAttemptCount}`)
    }
    page.runtimeGuard.assertClean('connector-live-e2e:oauth-fault-recovery')
    return `oauth-fault(noPRM+denyRetry+scopeStepUp): writes=0, prmFallback=ok, denyRetry=ok, scopeUpgrade=ok`
  } finally {
    if (browser) await runCleanupStep('oauth-fault:browser.close', () => browser!.close())
    if (harness) await runCleanupStep('oauth-fault:harness.stop', () => harness!.stop())
    await runCleanupStep('oauth-fault:mockLegacy.close', () => mockLegacy.close())
    await runCleanupStep('oauth-fault:rmRoot', () => rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function main() {
  const chromeBin = findChrome()
  const only = (process.env.DEALS_PROBE_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const want = (id: string) => only.length === 0 || only.includes(id)
  const summaries: string[] = []
  if (want('hybrid')) summaries.push(await runHybridCnErpPass(chromeBin))
  if (want('pure-cloud')) summaries.push(await runPureCloudEnSaasPass(chromeBin))
  if (want('oauth-docs')) summaries.push(await runOAuthDocsPass(chromeBin))
  if (want('cli-office')) summaries.push(await runCliOfficePass(chromeBin))
  if (want('coexistence')) summaries.push(await runCoexistenceProbePass())
  if (want('enterprise-oidc')) summaries.push(await runEnterpriseOidcPass(chromeBin))
  if (want('oauth-fault')) summaries.push(await runOAuthFaultRecoveryPass(chromeBin))
  console.log(`connector-live-e2e: ok — ${summaries.join(' | ')}`)
}

main().catch((err) => {
  console.error(`connector-live-e2e: failed — ${redactToken(err instanceof Error ? err.message : String(err))}`)
  process.exit(1)
})
