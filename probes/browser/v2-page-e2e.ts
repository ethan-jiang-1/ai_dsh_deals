#!/usr/bin/env node
/**
 * Real-browser V2 E2E probe against isolated throwaway DSH harnesses.
 * Never touches user/global profiles or browser state; redacts harness tokens.
 *
 * Suites:
 * 1. runDemoAssertions: icons bounded, ruler no overlap, 58yr unsolvable, dirty .stale,
 *    topbar no clip, Escape focus recovery, cold-boot no false activity bar, clean starter copy,
 *    session-bridge + Paste-to-Anchor BigInt preflight, mobile 390x844 no overflow.
 * 2. runEmptyColdstartAssertions: empty-dir home + new-session launcher zero demo leakage.
 * 3. runSessionFusionE2E: v4-seeded active deals_quote session in a temp data copy verifying
 *    live SHELL_CSS styling (.dbt-tv-card/.dbt-delta-strip/.dbt-kv/.dbt-btn-primary),
 *    header capsule + 390px clamp, unanchored-free panel ledger, HoverCard dark-bg contrast,
 *    SQLite full-text body search, Home activity count=1, SmartRouter forceNew creates a real
 *    independent session, CSV mutation same-day Drift Banner & sidebar row drift chip, and
 *    390x844 mobile launcher no overflow.
 * 4. runSharedProfileAssertions: default web profile with ONLY @local/dsh-deals-butler (no
 *    harness.patch.yml, no DEALS_STANDALONE_SHELL) verifies shellMode==='shared', no new-session
 *    guard, and native New Session opens standard preset with zero deals slots.
 *
 * Optional env: V2_E2E_SCREENSHOT_DIR=/abs/dir captures PNG screenshots for visual inspection.
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import { FAVICON_URL } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs, stopProcessTree } from '../shared/runtime-fixture.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const pluginDir = join(repoRoot, 'packages', 'dsh-deals-butler')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const timeoutMs = Number(process.env.V2_E2E_TIMEOUT_MS ?? 90000)
const screenshotDir = process.env.V2_E2E_SCREENSHOT_DIR?.trim() || null
const CONSOLE_ERROR_RE = /deals-butler|dsh-deals-butler|Cannot read properties|ERR_MODULE_NOT_FOUND|Minified React error|Hooks/i

function chromePath(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
    'chromium-browser',
  ].filter(Boolean) as string[]
  for (const candidate of candidates) {
    if (candidate.includes('/') && existsSync(candidate)) return candidate
    const found = spawnSync('which', [candidate], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim() !== '') return found.stdout.trim()
  }
  return null
}

function tail(text: string, lines = 30) {
  return redactToken(String(text)).split('\n').slice(-lines).join('\n')
}

async function stopProc(proc: any) {
  await stopProcessTree(proc)
}

async function waitForUrl(getText: () => string, isExited: () => boolean, pattern: RegExp) {
  return waitFor<string>(
    () => {
      const m = pattern.exec(getText())
      if (m) return m[1]
      if (isExited()) throw new Error(`harness exited early:\n${tail(getText())}`)
      return false
    },
    { timeoutMs, intervalMs: 250, label: 'harness URL' },
  ).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.startsWith('waitFor:')) throw new Error(`harness timed out:\n${tail(getText())}`)
    throw err
  })
}

async function startHarness(
  dataDir: string,
  demo: boolean,
  profile: string,
  setupExtra?: (home: string, env: NodeJS.ProcessEnv) => void,
) {
  const root = mkdtempSync(join(tmpdir(), 'deals-v2-e2e-'))
  const home = join(root, 'home')
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: demo ? '1' : '0', ...repoPnpmStoreEnv(repoRoot) }
  const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile], {
    cwd: repoRoot, env, encoding: 'utf8',
  })
  if (setup.status !== 0) throw new Error(`setup failed:\n${tail(setup.stdout + '\n' + setup.stderr)}`)
  if (setupExtra) setupExtra(home, env)

  let serverText = ''
  const server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile], {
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
  return { root, home, server, url }
}

async function openChrome(chromeBinary: string) {
  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-v2-chrome-'))
  const chrome = spawn(chromeBinary, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ''
  chrome.stderr.setEncoding('utf8')
  chrome.stderr.on('data', (c: string) => { chromeErr += c })
  const browserWs = await waitFor<string>(
    () => {
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
      return m ? m[1] : false
    },
    { timeoutMs: 10_000, intervalMs: 100, label: 'Chrome DevTools WS' },
  )

  const port = Number(new URL(browserWs).port)
  const targetRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
  const target = await targetRes.json() as any
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true })
    ws.addEventListener('error', (err) => reject(err), { once: true })
  })

  let seq = 0
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
  const runtimeGuard = new PageRuntimeGuard({
    consoleErrorFilter: (text) => CONSOLE_ERROR_RE.test(text),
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
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression: string) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (res.result?.exceptionDetails) {
      throw new Error(`page eval error: ${JSON.stringify(res.result.exceptionDetails)}`)
    }
    return res.result?.result?.value
  }
  const capturedScreenshots: string[] = []
  const screenshot = async (name: string) => {
    if (!screenshotDir) return
    mkdirSync(screenshotDir, { recursive: true })
    const res = await send('Page.captureScreenshot', { format: 'png' })
    if (typeof res.result?.data === 'string' && res.result.data !== '') {
      const targetPath = join(screenshotDir, name)
      writeFileSync(targetPath, Buffer.from(res.result.data, 'base64'))
      capturedScreenshots.push(targetPath)
    }
  }
  const assertCleanRuntime = (suite: string) => {
    runtimeGuard.assertClean(suite)
  }
  await send('Network.enable')
  return {
    chrome, chromeDir, ws, send, evaluate, screenshot, assertCleanRuntime,
    close: async () => {
      try { ws.close() } catch {}
      await stopProcessTree(chrome)
      const scratchSnapshot = captureScratchDirs([chromeDir])
      try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
      if (capturedScreenshots.length > 0) {
        assertEvidenceSurvivedCleanup(capturedScreenshots, scratchSnapshot)
      }
    },
  }
}

async function dismissWelcome(evaluate: (expr: string) => Promise<any>, acknowledged?: () => boolean) {
  await dismissWelcomeNotice(evaluate, acknowledged ? { acknowledged } : {})
}

function parseRgb(color: string): [number, number, number] | null {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  const srgb = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(color)
  if (srgb) return [Math.round(Number(srgb[1]) * 255), Math.round(Number(srgb[2]) * 255), Math.round(Number(srgb[3]) * 255)]
  return null
}

function parseRgbLuminance(color: string): number | null {
  const rgb = parseRgb(color)
  if (!rgb) return null
  const [r, g, b] = rgb
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function wcagLuminance(rgb: [number, number, number]): number {
  const chan = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2]
}

function contrastRatio(fg: string, bg: string): number | null {
  const fgRgb = parseRgb(fg)
  const bgRgb = parseRgb(bg)
  if (!fgRgb || !bgRgb) return null
  const l1 = wcagLuminance(fgRgb)
  const l2 = wcagLuminance(bgRgb)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

async function runDemoAssertions(chromeBinary: string) {
  const h = await startHarness(demoDataDir, true, 'v2-e2e-demo')
  const browser = await openChrome(chromeBinary)
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url: h.url })

    let ready = false
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 30_000, intervalMs: 300, label: 'demo initial paint' },
    ).catch(() => {})
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, 'v2-e2e-demo'))
    await waitForFrames(browser.evaluate, 4)
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, 'v2-e2e-demo'))

    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        if (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) {
          ready = true
          return true
        }
        return false
      },
      { timeoutMs: 16_000, intervalMs: 300, label: 'demo landing ready' },
    ).catch(() => {})
    if (!ready) throw new Error('demo landing page did not render')

    // 0. Cold-boot untouched blank session must NOT produce a false HomeActivityBar
    const coldActivity = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-activity-bar"]'))`)
    if (coldActivity) throw new Error('cold-boot Home rendered false deals-home-activity-bar for untouched blank session')

    // 0.1 Alert card copy has no double punctuation
    const alertTexts: string[] = await browser.evaluate(`[...document.querySelectorAll('.dbt-alert-summary')].map((el) => el.textContent || '')`)
    for (const s of alertTexts) {
      if (/[。，]{2}|。。/.test(s)) throw new Error(`alert summary has double punctuation: ${s}`)
    }
    await browser.screenshot('01-cold-home-1440.png')

    // 1. assertIconsBounded
    const oversized = await browser.evaluate(`(() => {
      const root = document.querySelector('.dbt-root');
      if (!root) return ['missing .dbt-root'];
      return [...root.querySelectorAll('svg')]
        .map((svg) => {
          const r = svg.getBoundingClientRect();
          return r.width > 48 || r.height > 48 ? Math.round(r.width) + 'x' + Math.round(r.height) : null;
        })
        .filter(Boolean);
    })()`)
    if (oversized.length > 0) throw new Error(`assertIconsBounded failed: ${oversized.join(', ')}`)

    // 1.5 Native sidebar workspace header & search remain visible (SHELL_CSS no longer hides them)
    const sidebarHeader = await browser.evaluate(`(() => {
      const el = document.querySelector('[data-sidebar-workspace-header]');
      if (!el) return { found: false };
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { found: true, display: st.display, width: Math.round(r.width), height: Math.round(r.height) };
    })()`)
    if (!sidebarHeader.found || sidebarHeader.display === 'none' || sidebarHeader.width === 0 || sidebarHeader.height === 0) {
      throw new Error(`native sidebar workspace header hidden or missing: ${JSON.stringify(sidebarHeader)}`)
    }

    // 1.6 Home quick-ask bar visible on brief view
    const hasQuickAsk = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`)
    if (!hasQuickAsk) throw new Error('home quick-ask bar missing on brief view')

    // 2. V8.2: open OPP-1101 deal drawer -> expand L2 sandbox -> check ruler no overlap
    const clickedDeal = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-card-OPP-1101"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedDeal) throw new Error('OPP-1101 deal card not found on V8.2 board')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-toggle-sandbox-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'sandbox toggle button' }).catch(() => {})
    const clickedSandbox = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-toggle-sandbox-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedSandbox) throw new Error('v8-toggle-sandbox-btn not found in OPP-1101 drawer')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="margin-ruler"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'margin-ruler' }).catch(() => {})

    const rulerOverlap = await browser.evaluate(`(() => {
      const checkGroup = (selector) => {
        const rects = [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
        for (let i = 0; i < rects.length; i += 1) {
          for (let j = i + 1; j < rects.length; j += 1) {
            const a = rects[i], b = rects[j];
            const overlapX = a.left < b.right - 1 && a.right > b.left + 1;
            const overlapY = a.top < b.bottom - 1 && a.bottom > b.top + 1;
            if (overlapX && overlapY) return { selector, a: [a.left, a.top, a.right, a.bottom], b: [b.left, b.top, b.right, b.bottom] };
          }
        }
        return null;
      };
      return checkGroup('[data-testid="margin-ruler"] .dbt-ruler-tag')
        || checkGroup('[data-testid="margin-ruler"] .dbt-ruler-labels-bottom span');
    })()`)
    if (rulerOverlap) throw new Error(`assertRulerNoOverlap failed: ${JSON.stringify(rulerOverlap)}`)

    // 3. Sandbox 58-year warranty triggers unsolvable-notice with zero NaN/Infinity/¥0.00
    await browser.evaluate(`(() => {
      const input = document.querySelector('[data-sandbox-field="warrantyYears"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '58');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="unsolvable-notice"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'unsolvable-notice' }).catch(() => {})
    const unsolvableCheck = await browser.evaluate(`(() => {
      const box = document.querySelector('[data-testid="quote-sandbox"]');
      const notice = document.querySelector('[data-testid="unsolvable-notice"]');
      const text = box?.innerText ?? '';
      return { hasNotice: Boolean(notice), hasBad: /NaN|Infinity|¥0\\.00/.test(text), text: text.slice(0, 400) };
    })()`)
    if (!unsolvableCheck.hasNotice) throw new Error(`58-year unsolvable-notice missing: ${unsolvableCheck.text}`)
    if (unsolvableCheck.hasBad) throw new Error(`58-year sandbox showed NaN/Infinity/¥0.00: ${unsolvableCheck.text}`)

    // 4. Dirty input (-50 person-days) triggers dirty banner and .stale
    await browser.evaluate(`(() => {
      const input = document.querySelector('[data-sandbox-field="personDays"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '-50');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="sandbox-dirty-banner"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'sandbox-dirty-banner' }).catch(() => {})
    const dirtyCheck = await browser.evaluate(`(() => ({
      hasBanner: Boolean(document.querySelector('[data-testid="sandbox-dirty-banner"]')),
      hasStale: Boolean(document.querySelector('.dbt-sandbox-results.stale')),
    }))()`)
    if (!dirtyCheck.hasBanner || !dirtyCheck.hasStale) {
      throw new Error(`dirty input guard failed: ${JSON.stringify(dirtyCheck)}`)
    }

    // 4.5 V8.2 Battle card toggle inside sandbox
    const battleCardOk = await browser.evaluate(`(() => {
      const toggle = document.querySelector('[data-testid="v8-battle-card-toggle"]');
      if (!toggle) return false;
      toggle.click();
      return true;
    })()`)
    if (!battleCardOk) throw new Error('v8-battle-card-toggle missing in sandbox')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-battle-card"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-battle-card' }).catch(() => {})
    const hasBattleCard = await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-battle-card"]'))`)
    if (!hasBattleCard) throw new Error('v8-battle-card did not render after clicking toggle')

    // 5. Open single-layer inline original view inside drawer, check topbar no clip & zero stacked drawer, then Escape focus recovery
    const triggerCheck = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-open-evidence-btn"]');
      if (!btn) return null;
      btn.focus();
      btn.click();
      return btn.id || null;
    })()`)
    if (!triggerCheck) throw new Error('evidence trigger button not found')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-drawer-original-view' }).catch(() => {})

    const topbarClip = await browser.evaluate(`(() => {
      const bar = document.querySelector('.dbt-topbar');
      if (!bar) return { missing: true };
      const barRect = bar.getBoundingClientRect();
      const buttons = [...bar.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0);
      const clippedButtons = buttons.filter((b) => b.getBoundingClientRect().right > barRect.right + 2).map((b) => b.textContent);
      return {
        missing: false,
        overflow: bar.scrollWidth > bar.clientWidth + 2,
        scrollWidth: bar.scrollWidth,
        clientWidth: bar.clientWidth,
        clippedButtons,
        hasInlineOrig: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
        hasStackedDock: Boolean(document.querySelector('.dbt-workbench-dock')),
      };
    })()`)
    if (topbarClip.missing || !topbarClip.hasInlineOrig || topbarClip.hasStackedDock || topbarClip.overflow || topbarClip.clippedButtons.length > 0) {
      throw new Error(`assertTopbarNoClip failed: ${JSON.stringify(topbarClip)}`)
    }

    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    let focusAfterEsc: any = null
    await waitFor(
      async () => {
        focusAfterEsc = await browser.evaluate(`({
          origStillOpen: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
          activeId: document.activeElement?.id || null,
        })`)
        return !focusAfterEsc.origStillOpen && focusAfterEsc.activeId === triggerCheck
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'Escape focus recovery' },
    ).catch(() => {})
    if (focusAfterEsc.origStillOpen) throw new Error('Escape did not exit inline original view back to deal brief')
    if (focusAfterEsc.activeId !== triggerCheck) {
      throw new Error(`Escape focus recovery failed: expected ${triggerCheck}, got ${focusAfterEsc.activeId}`)
    }

    // Second Escape closes the single DealBriefDrawer and restores focus to the deal card.
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    const secondEscState: { value: { readonly drawerOpen: boolean; readonly activeId: string | null } | null } = { value: null }
    await waitFor(
      async () => {
        const state: { readonly drawerOpen: boolean; readonly activeId: string | null } = await browser.evaluate(`({
          drawerOpen: Boolean(document.querySelector('[data-testid="v8-deal-drawer"]')),
          activeId: document.activeElement?.id || null,
        })`)
        secondEscState.value = state
        return !state.drawerOpen && state.activeId === 'dbt-v8-deal-btn-OPP-1101'
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'second Escape closes drawer and restores deal-card focus' },
    ).catch(() => {})
    if (secondEscState.value?.drawerOpen) throw new Error('second Escape did not close the single DealBriefDrawer')
    if (secondEscState.value?.activeId !== 'dbt-v8-deal-btn-OPP-1101') {
      throw new Error(`second Escape focus recovery failed: expected dbt-v8-deal-btn-OPP-1101, got ${secondEscState.value?.activeId}`)
    }

    // Re-open the drawer for the remaining session-bridge assertions (the single drawer was closed by Esc).
    await browser.evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'reopened OPP-1101 drawer' }).catch(() => {})
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`))) {
      throw new Error('could not reopen OPP-1101 drawer after the Escape focus assertions')
    }
    await browser.evaluate(`document.querySelector('[data-testid="v8-toggle-sandbox-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="quote-sandbox"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quote-sandbox after reopen' }).catch(() => {})

    // 6. Session-bridge handoff probe + starter copy integrity + Paste-to-Anchor BigInt preflight
    const hasSessionBtn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="session-bridge-btn"]'))`)
    if (!hasSessionBtn) {
      throw new Error('session-bridge-btn missing on demo home sandbox; refusing to skip session-bridge/launcher/ConfigHub assertions')
    }
    {
      await browser.evaluate(`(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const pd = document.querySelector('[data-sandbox-field="personDays"]');
        const war = document.querySelector('[data-sandbox-field="warrantyYears"]');
        if (pd) { setter.call(pd, '1200'); pd.dispatchEvent(new Event('input', { bubbles: true })); }
        if (war) { setter.call(war, '2'); war.dispatchEvent(new Event('input', { bubbles: true })); }
      })()`)
      await waitForFrames(browser.evaluate, 3)
      await browser.evaluate(`document.querySelector('[data-testid="session-bridge-btn"]').click()`)
      let draftCheck = ''
      await waitFor(
        async () => {
          draftCheck = await browser.evaluate(`(() => {
            const els = [...document.querySelectorAll('[data-composer-input], textarea')];
            return els.map((el) => (el.value ?? el.innerText ?? el.textContent ?? '').trim()).filter(Boolean).join('\\n');
          })()`)
          return draftCheck.includes('BJ-2026-1201')
        },
        { timeoutMs: 6000, intervalMs: 150, label: 'session-bridge composer draft' },
      ).catch(() => {})
      if (!draftCheck.includes('BJ-2026-1201')) {
        throw new Error('session-bridge click did not fill composer draft with BJ-2026-1201: ' + draftCheck.slice(0, 200))
      }
      let launcherState: any = null
      await waitFor(
        async () => {
          launcherState = await browser.evaluate(`(() => ({
            hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
            hasComposerDock: Boolean(document.querySelector('[data-testid="deals-composer-dock"]')),
            hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
            hasQuickLaunch: Boolean(document.querySelector('[data-testid="deals-quick-launch-trigger"]')),
            hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
            hasAnchor: Boolean(document.querySelector('[data-testid="deals-detected-anchor"]')),
            hasPreflight: Boolean(document.querySelector('[data-testid="deals-preflight-preview"]')),
            eyebrowCount: document.querySelectorAll('.dbt-starter-eyebrow').length,
            arrowCount: document.querySelectorAll('.dbt-starter-arrow').length,
            heroCardCount: document.querySelectorAll('[data-hero-card]').length,
            starterSubs: [...document.querySelectorAll('.dbt-starter-sub')].map((el) => el.textContent || ''),
            bodyText: document.body?.innerText ?? '',
          }))()`)
          return launcherState.hasLauncher && launcherState.hasLedgerDock && launcherState.hasAnchor
        },
        { timeoutMs: 4000, intervalMs: 150, label: 'launcher and detected anchor' },
      ).catch(() => {})
      if (!launcherState?.hasLauncher || !launcherState?.hasLedgerDock || !launcherState?.hasQuickLaunch) {
        throw new Error(`intent launcher, ledger dock, or ⚡ quick-launch missing on standalone blank deals session: ${JSON.stringify(launcherState)}`)
      }
      if (launcherState.hasComposerDock) {
        throw new Error('standalone blank deals session must NOT duplicate inline composer dock footnote')
      }
      if (!launcherState.hasRoPerm) {
        throw new Error(`standalone session missing static 🔒 只读保护 badge: ${JSON.stringify(launcherState.bodyText.slice(0, 200))}`)
      }
      if (launcherState.bodyText.includes('工作区内修改') || launcherState.bodyText.includes('新建终端')) {
        throw new Error('standalone shell leaked 工作区内修改 or 新建终端')
      }
      if (!launcherState.hasAnchor) {
        throw new Error(`Paste-to-Anchor pill did not detect BJ-2026-1201: ${JSON.stringify(launcherState)}`)
      }
      if (launcherState.eyebrowCount < 1 || launcherState.arrowCount < 1 || launcherState.heroCardCount < 2) {
        throw new Error(`hero starter cards/eyebrows/arrows missing: ${JSON.stringify(launcherState)}`)
      }
      // Exercise ⚡ quick-launch popover & Escape focus return, plus bottom-left 1-click jump to full-width Config Hub & return
      await browser.evaluate(`document.querySelector('[data-testid="deals-quick-launch-trigger"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-quick-launch-popover"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quick-launch popover' }).catch(() => {})
      const hasQuickPop = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-quick-launch-popover"]'))`)
      if (!hasQuickPop) throw new Error('quick-launch ⚡ popover did not open')
      await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
      await waitForFrames(browser.evaluate, 2)
      await browser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'deals-config-hub' }).catch(() => {})
      const hasConfigHub = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
      if (!hasConfigHub) throw new Error('bottom-left footer dock did not jump directly to full-width deals-config-hub')
      await browser.evaluate(`document.querySelector('[data-testid="config-hub-return-btn"]')?.click()`)
      await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'config hub closed' }).catch(() => {})
      const hubReturned = await browser.evaluate(`!document.querySelector('[data-testid="deals-config-hub"]')`)
      if (!hubReturned) throw new Error('config-hub-return-btn did not return from deals-config-hub')
      for (const sub of launcherState.starterSubs ?? []) {
        if (/[。，]{2}|。。/.test(sub)) throw new Error(`starter card sub has double punctuation: ${sub}`)
        if (/¥335(?!,165)/.test(sub)) throw new Error(`starter card sub sliced currency mid-number: ${sub}`)
      }
      if (!launcherState.hasPreflight) {
        await browser.evaluate(`(() => {
          const el = document.querySelector('[data-composer-input], textarea');
          if (!el) return;
          el.focus();
          if (el.tagName === 'TEXTAREA') {
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
            setter.call(el, '江北机场 850万 垫资180天');
            el.dispatchEvent(new Event('input', { bubbles: true }));
          } else {
            document.execCommand('insertText', false, ' 850万 垫资180天');
          }
        })()`)
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-preflight-preview"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'preflight preview' }).catch(() => {})
        const hasPreflightAfter = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-preflight-preview"]'))`)
        if (!hasPreflightAfter) {
          throw new Error('Paste-to-Anchor BigInt pre-flight preview did not render after typing quote parameters')
        }
      }
      await browser.screenshot('02-blank-launcher-paste.png')
      // Issue 01: in standalone mode, /deals-weekly quick launch lives in the composer `+` menu (and ⚡ split menu).
      await browser.evaluate(`document.querySelector('[data-testid="deals-input-plus-btn"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-input-menu-popover"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'input menu popover' }).catch(() => {})
      const clickedPlusWeekly = await browser.evaluate(`(() => {
        const items = [...document.querySelectorAll('[data-testid="deals-input-menu-popover"] [role="menuitem"]')];
        const weekly = items.find((el) => (el.textContent || '').includes('/deals-weekly'));
        if (!weekly) return false;
        weekly.click();
        return true;
      })()`)
      if (!clickedPlusWeekly) {
        throw new Error('composer + menu did not offer /deals-weekly command item')
      }
      await waitForDom(browser.evaluate, `(() => { const els = [...document.querySelectorAll('[data-composer-input], textarea')]; return els.some((el) => ((el.value ?? el.innerText ?? el.textContent ?? '').trim()).startsWith('/deals-weekly')); })()`, { timeoutMs: 3000, intervalMs: 50, label: '/deals-weekly draft' }).catch(() => {})
      const weeklyDraft = await browser.evaluate(`(() => {
        const els = [...document.querySelectorAll('[data-composer-input], textarea')];
        return els.map((el) => (el.value ?? el.innerText ?? el.textContent ?? '').trim()).filter(Boolean).join('\\n');
      })()`)
      if (!weeklyDraft.startsWith('/deals-weekly')) {
        throw new Error(`/deals-weekly via + menu did not write leading /deals-weekly draft: ${weeklyDraft.slice(0, 120)}`)
      }
      const clickedBackHome = await browser.evaluate(`(() => {
        const btn = document.querySelector('[data-testid="deals-launcher-pulse"] .dbt-pulse-link');
        if (!btn) return false;
        btn.click();
        return true;
      })()`)
      if (clickedBackHome) {
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'back to home quick-ask' }).catch(() => {})
        const backOk = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`)
        if (!backOk) throw new Error('pulse link did not navigate back to Home panel')
      }
    }

    // 7. Mobile 390x844 horizontal overflow check
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await browser.send('Page.navigate', { url: h.url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 12_000, intervalMs: 250, label: 'mobile home load' },
    ).catch(() => {})
    await waitForFrames(browser.evaluate, 3)
    const mobileOverflow = await browser.evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rootScrollWidth: document.querySelector('.dbt-scroll')?.scrollWidth ?? 0,
      rootClientWidth: document.querySelector('.dbt-scroll')?.clientWidth ?? 0,
    })`)
    if (mobileOverflow.scrollWidth > 392 || mobileOverflow.rootScrollWidth > mobileOverflow.rootClientWidth + 2) {
      throw new Error(`mobile 390x844 horizontal overflow: ${JSON.stringify(mobileOverflow)}`)
    }

    // V9 mobile bottom nav: real DOM, real hit targets, and real navigation (not just a CSS hide rule).
    const mobileNav = await browser.evaluate(`(() => {
      const nav = document.querySelector('[data-testid="deals-mobile-bottom-nav"]');
      if (!nav) return { present: false };
      const style = getComputedStyle(nav);
      const buttons = [...nav.querySelectorAll('button')];
      const hitTestAll = buttons.every((b) => {
        const r = b.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && (hit === b || b.contains(hit)));
      });
      return {
        present: true,
        display: style.display,
        visibility: style.visibility,
        bottom: Math.round(nav.getBoundingClientRect().bottom),
        viewportHeight: window.innerHeight,
        itemCount: buttons.length,
        labels: buttons.map((b) => (b.textContent || '').trim()),
        hitTestAll,
      };
    })()`)
    if (!mobileNav.present || mobileNav.display === 'none' || mobileNav.visibility === 'hidden' || mobileNav.itemCount !== 3 || !mobileNav.hitTestAll) {
      throw new Error(`390px mobile bottom nav not rendered/clickable: ${JSON.stringify(mobileNav)}`)
    }
    if (mobileNav.bottom > mobileNav.viewportHeight + 1) {
      throw new Error(`390px mobile bottom nav is below the viewport: ${JSON.stringify(mobileNav)}`)
    }
    const mobileConfigClicked = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('[data-testid="deals-mobile-bottom-nav"] button')]
        .find((b) => (b.textContent || '').trim() === '资料与规程');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!mobileConfigClicked) throw new Error('390px mobile bottom nav had no 资料与规程 button')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'mobile bottom nav -> ConfigHub' }).catch(() => {})
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`))) {
      throw new Error('390px mobile bottom nav 资料与规程 button did not open ConfigHub')
    }
    const mobileHomeClicked = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('[data-testid="deals-mobile-bottom-nav"] button')]
        .find((b) => (b.textContent || '').trim() === '眼前生意');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!mobileHomeClicked) throw new Error('ConfigHub mobile bottom nav had no 眼前生意 button')
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 5000, intervalMs: 100, label: 'mobile bottom nav -> home' }).catch(() => {})
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`))) {
      throw new Error('ConfigHub mobile bottom nav 眼前生意 button did not return to the deal board')
    }

    browser.assertCleanRuntime('demo')
    console.log(`v2-page-e2e: ok — demo (cold-boot no false activity bar, clean alert/starter copy, icons bounded, ruler no overlap, 58yr unsolvable, dirty .stale, topbar no clip, Escape focus -> ${triggerCheck}, 390px no overflow${hasSessionBtn ? ', session-bridge draft filled' : ''})`)
  } finally {
    await browser.close()
    await stopProc(h.server)
    try { rmSync(h.root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

async function runEmptyColdstartAssertions(chromeBinary: string) {
  const emptyDir = mkdtempSync(join(tmpdir(), 'deals-v2-empty-'))
  mkdirSync(emptyDir, { recursive: true })
  const h = await startHarness(emptyDir, false, 'v2-e2e-empty')
  const browser = await openChrome(chromeBinary)
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url: h.url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('还没有读到生意数据') || txt.includes('No business data')
      },
      { timeoutMs: 24_000, intervalMs: 300, label: 'empty-dir initial paint' },
    ).catch(() => {})
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, 'v2-e2e-empty'))
    let txt = ''
    await waitFor(
      async () => {
        txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('还没有读到生意数据') || txt.includes('No business data')
      },
      { timeoutMs: 10_000, intervalMs: 250, label: 'empty-dir coldstart text' },
    ).catch(() => {})
    const leaked = ['演示数据', '2026Q4', '2026-12-18', 'BJ-2026-1201', 'OPP-1102'].filter((s) => txt.includes(s))
    if (leaked.length > 0) throw new Error(`empty-dir leaked demo strings: ${leaked.join(', ')}`)
    if (!txt.includes('还没有读到生意数据') && !txt.includes('No business data')) {
      throw new Error(`empty-dir did not render coldstart state: ${tail(txt, 15)}`)
    }
    const clickedNew = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-deals-new-session-guard="standalone"] button');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedNew) {
      throw new Error('empty-dir New Session guard button missing; refusing to skip coldstart launcher demo-leakage check')
    }
    {
      let coldLauncher = ''
      await waitFor(
        async () => {
          coldLauncher = await browser.evaluate(`document.querySelector('[data-testid="deals-launcher-coldstart"]')?.innerText ?? ''`)
          return Boolean(coldLauncher)
        },
        { timeoutMs: 6000, intervalMs: 200, label: 'coldstart launcher' },
      ).catch(() => {})
      if (!coldLauncher) throw new Error('empty-dir New Session did not show deals-launcher-coldstart')
      const coldLeaked = ['江北机场', '岚山港', '宁海化工', 'BJ-2026-1201', 'OPP-1102'].filter((s) => coldLauncher.includes(s))
      if (coldLeaked.length > 0) throw new Error(`empty-dir launcher leaked demo names: ${coldLeaked.join(', ')}`)
    }
    browser.assertCleanRuntime('empty-coldstart')
    console.log('v2-page-e2e: ok — empty-dir coldstart (home + launcher) has zero demo leakage')
  } finally {
    await browser.close()
    await stopProc(h.server)
    try { rmSync(h.root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    try { rmSync(emptyDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

async function runSessionFusionE2E(chromeBinary: string) {
  const dataRoot = mkdtempSync(join(tmpdir(), 'deals-v2-fusion-data-'))
  const dataCopy = join(dataRoot, '生意管家')
  cpSync(demoDataDir, dataCopy, { recursive: true })
  const seederDir = mkdtempSync(join(tmpdir(), 'deals-v2-seeder-'))
  writeFileSync(join(seederDir, 'package.json'), JSON.stringify({
    name: '@local/e2e-deals-seeder',
    version: '0.0.1',
    private: true,
    type: 'module',
    main: './index.js',
    exports: { '.': './index.js' },
    engines: { dsh: '^0.3.0-rc.4', node: '>=24.22.3' },
    dsh: { bundle: { patch: './cordis.patch.yml' } },
  }), 'utf8')
  writeFileSync(join(seederDir, 'cordis.patch.yml'), `- insert:\n    - id: e2e-deals-seeder\n      name: '@local/e2e-deals-seeder'\n`, 'utf8')
  writeFileSync(join(seederDir, 'index.js'), `
import { randomUUID } from 'node:crypto';
export const name = 'e2e-deals-seeder';
export const inject = ['webServer', 'sessions', 'sessionProjections'];
export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/e2e-seed',
    auth: 'required',
    resource: async (request) => {
      const url = new URL(request.url);
      const mode = url.searchParams.get('mode') || 'list';
      const list = ctx.sessions.list();
      if (mode === 'list') {
        return new Response(JSON.stringify(list.map(s => ({
          id: s.id,
          cwd: s.header?.cwd ?? null,
          proj: ctx.sessionProjections.getProjections(s, ['agentPreset', 'dealsMatter']),
        }))), { headers: { 'content-type': 'application/json' } });
      }
      const targetId = url.searchParams.get('sessionId') || list[list.length - 1]?.id;
      const session = list.find(s => s.id === targetId);
      if (!session) return new Response(JSON.stringify({ ok: false, error: 'no session' }), { status: 404, headers: { 'content-type': 'application/json' } });
      const sig = url.searchParams.get('sig') || '0000000000000000';
      const asOf = url.searchParams.get('asOf') || '2026-12-20';
      const now = Date.now();
      try {
        if (mode === 'quote_turn') {
          const callId = 'call_e2e_quote_' + randomUUID().slice(0, 6);
          session.append('turn/start', { turn: 1 });
          session.append('user/message', {
            id: 'msg_u_' + randomUUID().slice(0, 8),
            role: 'user',
            createdAt: now,
            source: { kind: 'user' },
            content: [{ type: 'text', text: '复核江北机场报价，客户想压到 850 万垫资 180 天' }],
          }, { surfaceOp: 'append' });
          session.append('step/start', { turn: 1, step: 1 });
          session.append('tool/call', {
            turn: 1, step: 1, callId, name: 'deals_quote',
            arguments: JSON.stringify({ quoteId: 'BJ-2026-1201' }),
          });
          session.append('tool/result', {
            turn: 1, step: 1,
            message: {
              id: 'msg_t_' + randomUUID().slice(0, 8),
              role: 'tool',
              createdAt: now + 10,
              source: { kind: 'tool', callId },
              toolCallId: callId,
              content: [{ type: 'text', text: 'BJ-2026-1201 真实毛利 8.86%，不能接' }],
            },
            meta: {
              schemaVersion: 1,
              kind: 'quote',
              asOf,
              quarter: '2026Q4',
              ledgerSignature: sig,
              anchorType: 'quote',
              anchorId: 'BJ-2026-1201',
              anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
              verdict: '不能接',
              headline: '江北机场报价 880 万真实毛利 8.86%，低于底线 12.00%',
              evidenceRouteCompatible: true,
              rows: [
                { label: '报价单', value: 'BJ-2026-1201' },
                { label: '真实毛利', value: '8.86%', tone: 'danger' },
                { label: '判定', value: '不能接', tone: 'danger' },
              ],
              compareRows: [
                { label: '报价金额', before: '880 万', after: '850 万', delta: '-30 万' },
                { label: '真实毛利', before: '8.86%', after: '5.84%', delta: '-3.02%' },
              ],
              evidenceChips: [],
            },
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 1, step: 1 });
          session.append('step/start', { turn: 1, step: 2 });
          session.append('assistant/message', {
            turn: 1, step: 2,
            message: {
              id: 'msg_a_' + randomUUID().slice(0, 8),
              role: 'assistant',
              createdAt: now + 20,
              source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-chat' },
              content: [{ type: 'text', text: '按只读口径核查，BJ-2026-1201 当前真实毛利 8.86% 低于底线 12.00%，压到 850 万会进一步掉到 5.84%。' }],
            },
            stream: [],
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 1, step: 2 });
          session.append('turn/end', { turn: 1, reason: { kind: 'completed' } });
          await ctx.sessions.flush(session);
        }
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: String(err) }), { status: 500, headers: { 'content-type': 'application/json' } });
      }
      const proj = ctx.sessionProjections.getProjections(session, ['agentPreset', 'dealsMatter']);
      return new Response(JSON.stringify({ ok: true, sessionId: session.id, proj }), { headers: { 'content-type': 'application/json' } });
    },
  }));
}
`, 'utf8')

  const profile = 'v2-e2e-fusion'
  const h = await startHarness(dataCopy, true, profile, (_home, env) => {
    const res = spawnSync('dsh', ['plugin', '--profile', profile, 'add', `file:${seederDir}`], {
      cwd: repoRoot, env, encoding: 'utf8',
    })
    if (res.status !== 0) throw new Error(`add seeder failed:\n${tail(res.stdout + '\n' + res.stderr)}`)
  })
  const browser = await openChrome(chromeBinary)
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url: h.url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 24_000, intervalMs: 300, label: 'fusion initial paint' },
    ).catch(() => {})
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, 'v2-e2e-fusion'))
    await waitForFrames(browser.evaluate, 4)
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, 'v2-e2e-fusion'))
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 12_000, intervalMs: 300, label: 'fusion landing ready' },
    ).catch(() => {})

    const snap1 = await browser.evaluate(`(async () => (await fetch('/deals-butler/snapshot')).json())()`)
    if (!snap1?.ok) throw new Error(`fusion snapshot failed: ${JSON.stringify(snap1)}`)

    // 1. Open blank deals session via sidebar guard and seed v4-valid completed quote turn
    const beforeList = await browser.evaluate(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)
    const beforeIds = new Set(Array.isArray(beforeList) ? beforeList.map((s: any) => s?.id).filter(Boolean) : [])
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    const createdSession = await waitFor(
      async () => {
        const arr = await browser.evaluate(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)
        if (!Array.isArray(arr) || arr.length === 0) return false
        const fresh = arr.find((s: any) => s?.id && !beforeIds.has(s.id))
        return fresh ?? false
      },
      { timeoutMs: 8000, intervalMs: 150, label: 'new session created after clicking guard' },
    )
    const s1Id = createdSession?.id
    if (!s1Id) throw new Error('no live session created after clicking New Session')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'blank session launcher mounted' }).catch(() => {})
    const seeded1 = await browser.evaluate(`(async () => (await fetch('/e2e-seed?mode=quote_turn&sessionId=${s1Id}&sig=${snap1.ledgerSignature}&asOf=${snap1.asOf}')).json())()`)
    if (!seeded1?.ok || seeded1.proj?.values?.dealsMatter?.anchorId !== 'BJ-2026-1201') {
      throw new Error(`v4 quote seed failed: ${JSON.stringify(seeded1)}`)
    }
    await waitForDom(
      browser.evaluate,
      `Boolean(!document.querySelector('[data-testid="deals-intent-launcher"]') && document.querySelector('[data-testid="deals-header-anchor-capsule"]') && document.querySelector('[data-testid="deals-session-panel-ledger"]'))`,
      { timeoutMs: 8000, intervalMs: 150, label: 'seeded quote session rendered' },
    ).catch(() => {})

    // 2. Verify active session UI & live SHELL_CSS styling outside .dbt-root
    const activeAudit = await browser.evaluate(`(() => {
      const card = document.querySelector('.dbt-tv-card');
      const head = document.querySelector('.dbt-tv-head');
      const kv = document.querySelector('.dbt-kv');
      const panelLedger = document.querySelector('[data-testid="deals-session-panel-ledger"]');
      const panelHtml = panelLedger?.innerHTML ?? '';
      return {
        hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
        composerDockCount: document.querySelectorAll('[data-testid="deals-composer-dock"]').length,
        hasHeaderCapsule: Boolean(document.querySelector('[data-testid="deals-header-anchor-capsule"]')),
        hasDeltaStrip: Boolean(document.querySelector('[data-testid="deals-delta-strip"]')),
        hasPanelLedger: Boolean(panelLedger),
        panelHasDuplicateHeading: /<strong>\\s*(本单账本|Current item ledger|关联会话|Linked threads)\\s*<\\/strong>/.test(panelHtml),
        panelText: panelLedger?.innerText ?? '',
        cardBorderTop: card ? getComputedStyle(card).borderTopWidth : null,
        headDisplay: head ? getComputedStyle(head).display : null,
        kvDisplay: kv ? getComputedStyle(kv).display : null,
      };
    })()`)
    if (activeAudit.hasLauncher) throw new Error('active session with hasTurns=true still rendered blank launcher')
    if (activeAudit.composerDockCount !== 0) throw new Error(`standalone active session should omit duplicate composer dock, got ${activeAudit.composerDockCount}`)
    if (!activeAudit.hasHeaderCapsule || !activeAudit.hasDeltaStrip || !activeAudit.hasPanelLedger) {
      throw new Error(`active session missing fusion elements: ${JSON.stringify(activeAudit)}`)
    }
    if (activeAudit.panelHasDuplicateHeading) throw new Error('panel ledger duplicated section title 本单账本/关联会话')
    if (!activeAudit.panelText.includes('BJ-2026-1201') && !activeAudit.panelText.includes('江北机场')) {
      throw new Error(`panel ledger missing anchored subject: ${activeAudit.panelText}`)
    }
    if (activeAudit.cardBorderTop === '0px' || activeAudit.headDisplay !== 'flex' || activeAudit.kvDisplay !== 'grid') {
      throw new Error(`SHELL_CSS failed to style active session toolview: ${JSON.stringify(activeAudit)}`)
    }
    await browser.screenshot('03-active-quote-session.png')

    // 3. Check mobile 390x844 header capsule right-edge clipping
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 4)
    const capsuleRect = await browser.evaluate(`document.querySelector('[data-testid="deals-header-anchor-capsule"]')?.getBoundingClientRect().toJSON() ?? null`)
    if (!capsuleRect || capsuleRect.right > 391) {
      throw new Error(`mobile 390px header capsule clipped: ${JSON.stringify(capsuleRect)}`)
    }
    await browser.screenshot('04-mobile-active-capsule-390.png')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await waitForFrames(browser.evaluate, 4)

    // 4. Hover sidebar session row -> verify HoverCard digest readable contrast on dark background
    const rowPos = await browser.evaluate(`(() => {
      const row = [...document.querySelectorAll('[data-row-key^="session:"]')].find((el) => (el.innerText || '').includes('江北机场'));
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return { x: Math.round(r.left + 60), y: Math.round(r.top + r.height / 2) };
    })()`)
    if (!rowPos) throw new Error('sidebar session row for 江北机场 not found')
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rowPos.x, y: rowPos.y })
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-row-hover-digest"]'))`, { timeoutMs: 3000, intervalMs: 100, label: 'sidebar hover digest' }).catch(() => {})
    const hoverInfo = await browser.evaluate(`(() => {
      const el = document.querySelector('[data-testid="deals-row-hover-digest"]');
      if (!el) return null;
      const strong = el.querySelector('strong');
      return {
        text: el.innerText,
        strongColor: strong ? getComputedStyle(strong).color : null,
      };
    })()`)
    if (!hoverInfo) throw new Error('sidebar hover digest did not render')
    const lum = parseRgbLuminance(hoverInfo.strongColor ?? '')
    if (lum === null || lum < 0.6) {
      throw new Error(`hover digest contrast too low on dark HoverCard: ${JSON.stringify(hoverInfo)} (luminance=${lum})`)
    }
    await browser.screenshot('05-sidebar-hover-digest.png')
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 100 })
    await waitForFrames(browser.evaluate, 3)

    // 5. SQLite full-text body search for body-only keyword "BJ-2026-1201"
    await browser.evaluate(`(() => {
      const hdr = document.querySelector('[data-sidebar-workspace-header]');
      const btn = [...(hdr?.querySelectorAll('button') || [])].find((b) => /search|搜索/i.test(b.getAttribute('aria-label') || ''));
      btn?.click();
    })()`)
    await waitForDom(browser.evaluate, `[...document.querySelectorAll('input')].some((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0)`, { timeoutMs: 4000, intervalMs: 100, label: 'sidebar search input' }).catch(() => {})
    await browser.evaluate(`(() => {
      const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0);
      if (!inp) throw new Error('sidebar search input missing');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'BJ-2026-1201');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    let searchText = ''
    await waitFor(
      async () => {
        searchText = await browser.evaluate(`(() => {
          const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || ''));
          const sb = inp?.closest('[class*="sidebar"], aside, nav') || inp?.parentElement?.parentElement?.parentElement;
          return sb?.innerText ?? '';
        })()`)
        return searchText.includes('8.86%') || searchText.includes('BJ-2026-1201')
      },
      { timeoutMs: 15_000, intervalMs: 250, label: 'SQLite full-text body search' },
    ).catch(() => {})
    if (!searchText.includes('8.86%') && !searchText.includes('BJ-2026-1201')) {
      throw new Error(`full-text body search did not return assistant snippet for BJ-2026-1201: ${searchText}`)
    }
    await browser.evaluate(`(() => {
      const clearBtn = [...document.querySelectorAll('button')].find((b) => /清除搜索|clear search/i.test(b.getAttribute('aria-label') || ''));
      clearBtn?.click();
    })()`)
    await waitFor(async () => {
      const value = await browser.evaluate(`(() => {
        const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || ''));
        return inp ? (inp.value ?? '') : null;
      })()`)
      return value === '' ? true : null
    }, { timeoutMs: 5000, label: 'sidebar search cleared' })

    // 6. V9 Single-Anchor Nav: header anchor capsule opens rightbar 本单台账 directly; left sidebar 眼前生意 returns to Home with count=1 (not 2!) and matter badge
    await browser.evaluate(`document.querySelector('[data-testid="deals-header-anchor-capsule"]')?.click()`)
    await waitFor(async () => browser.evaluate(
      `Boolean(document.querySelector('[data-testid="deals-dossier-tab"]') && document.querySelector('[data-testid="dossier-subtab-files"]'))`,
    ), { timeoutMs: 5000, label: 'rightbar dossier after header anchor click' })
    await browser.evaluate(`([...document.querySelectorAll('button, [role="button"]')].find((b) => /^(眼前生意|Deals)$/.test((b.textContent || '').trim())))?.click()`)
    await waitFor(async () => browser.evaluate(
      `Boolean(document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText.includes('1 条活跃议题'))`,
    ), { timeoutMs: 5000, label: 'home activity bar after left sidebar single-anchor return' })
    const homeLinked = await browser.evaluate(`({
      activityText: document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText ?? null,
      badgeText: document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.innerText ?? null,
    })`)
    if (!homeLinked.activityText || !homeLinked.activityText.includes('1 条活跃议题')) {
      throw new Error(`Home activity bar count mismatch (expected 1 active): ${JSON.stringify(homeLinked)}`)
    }
    if (!homeLinked.badgeText || !homeLinked.badgeText.includes('1 条核查')) {
      throw new Error(`BJ-2026-1201 reverse badge missing on Home: ${JSON.stringify(homeLinked)}`)
    }

    // 7. Home Quick-Ask -> SmartRouterModal -> forceNew ACTUALLY creates a fresh independent session
    await browser.evaluate(`(() => {
      const inp = document.querySelector('[data-testid="deals-home-quick-ask"] input');
      if (!inp) throw new Error('home quick-ask input missing');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'BJ-2026-1201 再算一下820万');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForFrames(browser.evaluate, 2)
    await browser.evaluate(`document.querySelector('[data-testid="deals-home-quick-ask"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-smart-router-modal"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'SmartRouterModal' }).catch(() => {})
    const modalText = await browser.evaluate(`document.querySelector('[data-testid="deals-smart-router-modal"]')?.innerText ?? ''`)
    if (!modalText) throw new Error('SmartRouterModal did not open for existing anchored quote')
    if (!/口径|As of/.test(modalText) || !modalText.includes('不能接') || !/不混入历史对话|Keep prior context separate/.test(modalText)) {
      throw new Error(`SmartRouterModal missing enriched metadata or secondary subtitle: ${modalText}`)
    }
    await browser.screenshot('06-smart-router-modal.png')

    const beforeNewCount = (await browser.evaluate(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)).length
    await browser.evaluate(`(() => {
      const opts = [...document.querySelectorAll('[data-testid="deals-smart-router-modal"] .dbt-router-opt')];
      opts[1]?.click();
    })()`)
    const afterForceNew = await waitFor(async () => {
      const value = await browser.evaluate(`(async () => {
        const list = await (await fetch('/e2e-seed?mode=list')).json();
        const input = document.querySelector('[data-composer-input], textarea');
        return {
          afterCount: list.length,
          draft: input ? (input.value ?? input.innerText ?? '') : '',
          hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
        };
      })()`)
      return value.afterCount > beforeNewCount && value.draft.includes('BJ-2026-1201') && value.hasLauncher ? value : null
    }, { timeoutMs: 8000, label: 'SmartRouter forceNew fresh session' })
    if (afterForceNew.afterCount <= beforeNewCount) {
      throw new Error(`SmartRouter forceNew did not create a new session: before=${beforeNewCount}, after=${afterForceNew.afterCount}`)
    }
    if (!afterForceNew.draft.includes('BJ-2026-1201') || !afterForceNew.hasLauncher) {
      throw new Error(`SmartRouter fresh blank session missing draft or launcher: ${JSON.stringify(afterForceNew)}`)
    }

    // 8. Mutate 报价单.csv -> Refresh Home -> Drift across sidebar row, matter badge, and active session banner
    const quoteCsvPath = join(dataCopy, '报价', '报价单.csv')
    writeFileSync(quoteCsvPath, readFileSync(quoteCsvPath, 'utf8').replace('8800000', '9100000'), 'utf8')
    await browser.evaluate(`([...document.querySelectorAll('button')].find((b) => /眼前生意|Deals|本周三问|This week/.test(b.textContent || '')))?.click()`)
    await waitFor(async () => browser.evaluate(`Boolean(document.querySelector('.dbt-refresh'))`), {
      timeoutMs: 5000,
      label: 'home refresh button after switching back',
    })
    await browser.evaluate(`document.querySelector('.dbt-refresh')?.click()`)
    const driftHome = await waitFor(async () => {
      const value = await browser.evaluate(`({
        rowDrift: document.querySelector('[data-testid="deals-row-drift"]')?.innerText ?? null,
        badgeText: document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.innerText ?? null,
        activityText: document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText ?? null,
      })`)
      return value.rowDrift && value.badgeText?.includes('底表变') ? value : null
    }, { timeoutMs: 8000, label: 'home drift indicators after CSV mutation' })
    if (!driftHome.rowDrift || !driftHome.badgeText?.includes('底表变')) {
      throw new Error(`CSV mutation did not trigger drift indicators on Home/sidebar: ${JSON.stringify(driftHome)}`)
    }
    await browser.screenshot('07-home-drift-sidebar.png')

    await browser.evaluate(`document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.click()`)
    const driftSession = await waitFor(async () => {
      const value = await browser.evaluate(`(() => {
        const banner = document.querySelector('[data-testid="deals-drift-banner"]');
        const primaryBtn = banner?.querySelector('.dbt-btn-primary');
        return {
          text: banner?.innerText ?? '',
          primaryBg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : null,
        };
      })()`)
      return value.text ? value : null
    }, { timeoutMs: 5000, label: 'drift banner in session' })
    if (!driftSession.text) throw new Error('drift banner missing in drifted session')
    if (driftSession.text.includes(`${snap1.asOf} → ${snap1.asOf}`)) {
      throw new Error(`same-day drift banner repeated identical dates: ${driftSession.text}`)
    }
    if (!driftSession.primaryBg || driftSession.primaryBg === 'rgba(0, 0, 0, 0)' || driftSession.primaryBg === 'transparent') {
      throw new Error(`drift banner .dbt-btn-primary lost background styling: ${JSON.stringify(driftSession)}`)
    }
    await browser.screenshot('08-drifted-session-banner.png')
    await browser.evaluate(`document.querySelector('[data-testid="deals-drift-continue-btn"]')?.click()`)
    const driftDraft = await waitFor(async () => {
      const value = await browser.evaluate(`(() => {
        const el = document.querySelector('[data-composer-input], textarea');
        return el ? (el.value ?? el.innerText ?? '') : '';
      })()`)
      return value.includes('BJ-2026-1201') ? value : null
    }, { timeoutMs: 5000, label: 'drift continue composer prefill' })
    if (!driftDraft.includes('BJ-2026-1201')) {
      throw new Error(`drift banner continue button did not fill composer: ${driftDraft}`)
    }

    // 9. Mobile 390x844 horizontal overflow check on blank deals session Intent Launcher
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'blank intent launcher' }).catch(() => {})
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 4)
    const mobileLauncher = await browser.evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
    })`)
    if (!mobileLauncher.hasLauncher || mobileLauncher.scrollWidth > 392) {
      throw new Error(`mobile 390x844 blank launcher overflow or missing: ${JSON.stringify(mobileLauncher)}`)
    }
    await browser.screenshot('09-mobile-launcher-390.png')

    // 10. Real Dark Mode pass: WCAG contrast >= 4.5 on primary buttons, expanded ToolView, and narrow-rail search focus
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.evaluate(`([...document.querySelectorAll('button')].find((b) => /眼前生意|Deals|本周三问|This week/.test(b.textContent || '')))?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('.dbt-quick-ask-bar .dbt-btn-primary'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark mode home' }).catch(() => {})
    const darkHomeButtons = await browser.evaluate(`(() => {
      const readBtn = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const st = getComputedStyle(el);
        return { fg: st.color, bg: st.backgroundColor, text: el.textContent?.trim() };
      };
      return {
        quickAskPrimary: readBtn('.dbt-quick-ask-bar .dbt-btn-primary'),
      };
    })()`)
    for (const [label, btn] of Object.entries(darkHomeButtons) as [string, any][]) {
      if (!btn) throw new Error(`dark mode Home missing ${label}`)
      const ratio = contrastRatio(btn.fg, btn.bg)
      if (ratio === null || ratio < 4.5) {
        throw new Error(`dark mode Home ${label} failed WCAG 4.5:1 contrast: ${JSON.stringify(btn)} (ratio=${ratio?.toFixed(2)})`)
      }
    }
    // Also verify dark-mode primary button inside OPP-1101 DealBriefDrawer meets WCAG >= 4.5:1
    await browser.evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'dark OPP-1101 drawer' }).catch(() => {})
    const darkDrawerBtn = await browser.evaluate(`(() => {
      const el = document.querySelector('[data-testid="v8-deal-drawer"] .dbt-btn-primary');
      if (!el) return null;
      const st = getComputedStyle(el);
      return { fg: st.color, bg: st.backgroundColor, text: el.textContent?.trim() };
    })()`)
    if (darkDrawerBtn) {
      const ratio = contrastRatio(darkDrawerBtn.fg, darkDrawerBtn.bg)
      if (ratio === null || ratio < 4.5) {
        throw new Error(`dark mode drawer .dbt-btn-primary failed WCAG 4.5:1 contrast: ${JSON.stringify(darkDrawerBtn)} (ratio=${ratio?.toFixed(2)})`)
      }
    }
    const closedDarkDrawer = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-drawer-close"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!closedDarkDrawer) throw new Error('dark mode drawer missing v8-deal-drawer-close button')
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="v8-deal-drawer"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'dark drawer closed' }).catch(() => {})
    if (await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`)) {
      throw new Error('dark mode v8-deal-drawer stayed mounted after close click')
    }
    await browser.screenshot('10-dark-home-1440.png')

    // 10.1 Dark mode Blank Launcher with quote paste, eyebrow badges, and /deals-weekly quick pill
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-composer-input], textarea'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark launcher composer' }).catch(() => {})
    await browser.evaluate(`(() => {
      const el = document.querySelector('[data-composer-input], textarea');
      if (!el) return;
      el.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, '江北机场 850万 质保3年 垫资180天');
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]') || document.querySelector('[data-testid="deals-preflight-preview"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'dark paste preflight' }).catch(() => {})
    const darkLauncherCheck = await browser.evaluate(`({
      eyebrows: document.querySelectorAll('.dbt-starter-eyebrow').length,
      hasQuickLaunch: Boolean(document.querySelector('[data-testid="deals-quick-launch-trigger"]')),
      hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
      hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
      hasPasteToSandbox: Boolean(document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]')),
    })`)
    if (darkLauncherCheck.eyebrows < 1 || !darkLauncherCheck.hasQuickLaunch || !darkLauncherCheck.hasRoPerm || !darkLauncherCheck.hasLedgerDock) {
      throw new Error(`dark mode launcher missing cockpit controls: ${JSON.stringify(darkLauncherCheck)}`)
    }
    if (darkLauncherCheck.hasPasteToSandbox) {
      await browser.evaluate(`document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-sandbox-tab"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'deals-sandbox-tab' }).catch(() => {})
      const sandboxOpen = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-sandbox-tab"]'))`)
      if (!sandboxOpen) throw new Error('Paste-to-Sandbox did not open right-sidebar deals-sandbox tab')
    }
    // 10.1b Live V6.1 Slim Settings check: open Settings modal via native sidebar trigger -> verify slim deals-butler section -> jump to full-width Config Hub & close Settings cleanly via props.close()
    const openedSettingsViaNav = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-slot="sidebar.settings"] button[aria-haspopup="menu"]')
        || document.querySelector('button[aria-haspopup="menu"][aria-label="账号菜单"], button[aria-haspopup="menu"][aria-label="Account menu"]')
        || document.querySelector('[data-slot="sidebar.settings"] button')
        || [...document.querySelectorAll('aside button, [data-slot="sidebar"] button')].find((b) => /更多|More|设置|Settings/i.test(b.textContent || b.getAttribute('aria-label') || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedSettingsViaNav) throw new Error('slim Settings check: sidebar Settings/More trigger button not found')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-shortcut-modal="settings"]') || [...document.querySelectorAll('[role="menuitem"]')].some((el) => /设置|Settings/i.test(el.textContent || '')))`, { timeoutMs: 3000, intervalMs: 100, label: 'settings menu or modal' }).catch(() => {})
    await browser.evaluate(`(() => {
      const menuItem = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /设置|Settings/i.test(el.textContent || ''))
        || [...document.querySelectorAll('button')].find((el) => /^(设置|Settings)\b/i.test((el.textContent || '').trim()));
      if (menuItem && !document.querySelector('[data-shortcut-modal="settings"]')) menuItem.click();
    })()`)
    let settingsReady = false
    await waitFor(
      async () => {
        await browser.evaluate(`(() => {
          const dlg = document.querySelector('[data-shortcut-modal="settings"]');
          if (!dlg || dlg.querySelector('[data-testid="deals-settings-section"]')) return;
          const navBtn = [...dlg.querySelectorAll('nav button, [role="tab"], button')].find((b) => /生意管家|Business butler/i.test((b.textContent || '').trim()));
          if (navBtn) navBtn.click();
        })()`)
        settingsReady = await browser.evaluate(`Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-testid="deals-settings-section"]'))`)
        return settingsReady
      },
      { timeoutMs: 4000, intervalMs: 120, label: 'deals-settings-section' },
    ).catch(() => {})
    if (!settingsReady) {
      const diag = await browser.evaluate(`({
        hasModal: Boolean(document.querySelector('[data-shortcut-modal="settings"]')),
        menuItems: [...document.querySelectorAll('[role="menuitem"]')].map((e) => (e.textContent || '').trim()),
      })`)
      throw new Error(`slim Settings check: deals-settings-section did not appear inside Settings modal: ${JSON.stringify(diag)}`)
    }
    const slimAudit = await browser.evaluate(`({
      hasJump: Boolean(document.querySelector('[data-testid="settings-open-config-hub-btn"]')),
      hasCrampedLineage: Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-testid="lineage-card-view"]')),
      hasCrampedRules: Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-testid="rules-json-preview"]')),
    })`)
    if (!slimAudit.hasJump || slimAudit.hasCrampedLineage || slimAudit.hasCrampedRules) {
      throw new Error(`slim Settings section check failed: ${JSON.stringify(slimAudit)}`)
    }
    await browser.screenshot('18-slim-settings-modal.png')
    await browser.evaluate(`document.querySelector('[data-testid="settings-open-config-hub-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-hub"]') && !document.querySelector('[data-shortcut-modal="settings"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'config hub from settings' }).catch(() => {})
    const jumpAudit = await browser.evaluate(`({
      modalClosed: !document.querySelector('[data-shortcut-modal="settings"]'),
      hubOpened: Boolean(document.querySelector('[data-testid="deals-config-hub"]')),
    })`)
    if (!jumpAudit.modalClosed || !jumpAudit.hubOpened) {
      throw new Error(`slim Settings jump did not close modal and open Config Hub: ${JSON.stringify(jumpAudit)}`)
    }
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-return-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'return from settings hub' }).catch(() => {})
    await browser.screenshot('11-dark-launcher-paste.png')

    // 10.2 Dark mode drifted active session: expand BOTH "已完成" and "已调用工具" to verify visible ToolView + DeltaStrip + Drift contrast
    await browser.evaluate(`([...document.querySelectorAll('[data-row-key^="session:"]')].find((el) => (el.innerText || '').includes('江北机场')))?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-drift-banner"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark drifted session' }).catch(() => {})
    await browser.evaluate(`(() => {
      const doneBtn = [...document.querySelectorAll('button')].find((b) => /已完成|Completed/.test(b.textContent || ''));
      doneBtn?.click();
    })()`)
    await waitForDom(browser.evaluate, `[...document.querySelectorAll('button')].some((b) => /已调用工具|Called tools/.test(b.textContent || ''))`, { timeoutMs: 4000, intervalMs: 100, label: 'called tools button' }).catch(() => {})
    await browser.evaluate(`(() => {
      const toolBtn = [...document.querySelectorAll('button')].find((b) => /已调用工具|Called tools/.test(b.textContent || ''));
      toolBtn?.click();
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('.dbt-tv-card') && document.querySelector('[data-testid="deals-delta-strip"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'expanded toolview and delta strip' }).catch(() => {})
    const expandedDark = await browser.evaluate(`(() => {
      const card = document.querySelector('.dbt-tv-card');
      const delta = document.querySelector('[data-testid="deals-delta-strip"]');
      const driftBtn = document.querySelector('[data-testid="deals-drift-banner"] .dbt-btn-primary');
      const cr = card ? card.getBoundingClientRect() : null;
      const dr = delta ? delta.getBoundingClientRect() : null;
      return {
        cardRect: cr ? { w: Math.round(cr.width), h: Math.round(cr.height) } : null,
        deltaRect: dr ? { w: Math.round(dr.width), h: Math.round(dr.height) } : null,
        driftBtn: driftBtn ? { fg: getComputedStyle(driftBtn).color, bg: getComputedStyle(driftBtn).backgroundColor } : null,
      };
    })()`)
    if (!expandedDark.driftBtn) throw new Error('dark mode drift banner .dbt-btn-primary missing')
    const driftRatio = contrastRatio(expandedDark.driftBtn.fg, expandedDark.driftBtn.bg)
    if (driftRatio === null || driftRatio < 4.5) {
      throw new Error(`dark mode drift banner button failed WCAG 4.5:1 contrast: ${JSON.stringify(expandedDark.driftBtn)} (ratio=${driftRatio?.toFixed(2)})`)
    }
    if (!expandedDark.cardRect || expandedDark.cardRect.h <= 40 || expandedDark.cardRect.w <= 200) {
      throw new Error(`dark mode expanded .dbt-tv-card not visibly open: ${JSON.stringify(expandedDark)}`)
    }
    if (!expandedDark.deltaRect || expandedDark.deltaRect.h <= 40 || expandedDark.deltaRect.w <= 200) {
      throw new Error(`dark mode expanded delta strip not visibly open: ${JSON.stringify(expandedDark)}`)
    }
    await browser.screenshot('12-dark-expanded-toolview-and-drift.png')

    // 10.3 Narrow-rail sidebar collapse & magnifying glass click expands sidebar and focuses search input (Card 01 AC #3)
    await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /收起侧边栏|collapse sidebar|toggle sidebar/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || ''));
      btn?.click();
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-ledger-dock"][data-rail="true"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'collapsed rail dock' }).catch(() => {})
    const railDockCheck = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-ledger-dock"][data-rail="true"]'))`)
    if (!railDockCheck) throw new Error('narrow-rail collapsed sidebar missing deals-ledger-dock[data-rail="true"]')
    await browser.screenshot('13-dark-collapsed-rail.png')
    const clickedRailSearch = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /搜索会话|search sessions/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedRailSearch) throw new Error('narrow-rail search button not found')
    await waitForDom(
      browser.evaluate,
      `[...document.querySelectorAll('input')].some((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0 && i === document.activeElement)`,
      { timeoutMs: 4000, intervalMs: 100, label: 'rail search expanded and focused' },
    ).catch(() => {})
    const railSearch = await browser.evaluate(`(() => {
      const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0);
      return { inputVisible: Boolean(inp), focused: inp === document.activeElement };
    })()`)
    if (!railSearch.inputVisible || !railSearch.focused) {
      throw new Error(`narrow-rail search did not expand and focus search input: ${JSON.stringify(railSearch)}`)
    }
    await browser.screenshot('14-dark-narrow-rail-search.png')

    // 10.4 Issue 02 Layer A: Zero Boss-Jargon Gate (21 terms) on Layer 1 & Layer 2 + Layer 3 AI Concierge & IT Console
    const BANNED_BOSS_JARGON = [
      'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
      '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁',
      '实体别名', '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
    ]
    const assertNoBossJargon = (text: string, label: string) => {
      const lower = text.toLowerCase()
      for (const term of BANNED_BOSS_JARGON) {
        if (lower.includes(term.toLowerCase())) {
          throw new Error(`${label} leaked banned boss jargon "${term}": ${text.slice(0, 300)}`)
        }
      }
    }
    // Open a clean standalone blank session for Layer 1 check
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'Layer 1 launcher' }).catch(() => {})
    const l1LauncherText = await browser.evaluate(`document.querySelector('[data-testid="deals-intent-launcher"]')?.innerText ?? ''`)
    assertNoBossJargon(l1LauncherText, 'Layer 1 blank cockpit launcher')

    // Check + menu zero jargon
    await browser.evaluate(`document.querySelector('[data-testid="deals-input-plus-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-input-menu-popover"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'Layer 1 + menu' }).catch(() => {})
    const l1PlusText = await browser.evaluate(`document.querySelector('[data-testid="deals-input-menu-popover"]')?.innerText ?? ''`)
    if (!l1PlusText) throw new Error('Layer 1 composer + menu did not open')
    assertNoBossJargon(l1PlusText, 'Layer 1 composer + menu')
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForFrames(browser.evaluate, 2)

    // Click bottom-left icon dock -> verify 1-click full-width deals-config-hub Tab 1 (zero jargon, 3x2 grid, zero overflow)
    const l1DockBtnText = await browser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"]')?.innerText ?? ''`)
    assertNoBossJargon(l1DockBtnText, 'Layer 1 bottom-left config dock')
    await browser.evaluate(`document.querySelector('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-trigger')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-common-intake"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'Config Hub Tab 1' }).catch(() => {})
    const l2Audit = await browser.evaluate(`(() => {
      const hub = document.querySelector('[data-testid="deals-config-hub"]');
      const el = document.querySelector('[data-testid="deals-common-intake"]');
      const cards = el ? el.querySelectorAll('[data-testid="intake-3x2-grid"] > div').length : 0;
      const overflow = hub ? (hub.scrollWidth - hub.clientWidth) : 999;
      return { hubPresent: Boolean(hub), present: Boolean(el), cards, overflow, text: hub?.innerText ?? '' };
    })()`)
    if (!l2Audit.hubPresent || !l2Audit.present || l2Audit.cards !== 6 || l2Audit.overflow > 2) {
      throw new Error(`Full-width Config Hub Tab 1 missing, overflowed, or not 3x2 grid (6 cards): ${JSON.stringify(l2Audit)}`)
    }
    assertNoBossJargon(l2Audit.text, 'Full-width Config Hub Tab 1 common intake')
    if (l2Audit.text.includes('Notion') || l2Audit.text.includes('Linear')) {
      throw new Error(`Tab 1 common intake must omit Notion/Linear: ${l2Audit.text.slice(0, 300)}`)
    }
    // Dark-mode WCAG >= 4.5 contrast guard on Config Hub secondary buttons & bottom-left dock title
    const darkHubContrast = await browser.evaluate(`(() => {
      const readStyle = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const parse = (c) => {
          if (!c || (c.indexOf('rgb(') !== 0 && c.indexOf('rgba(') !== 0)) return null;
          const open = c.indexOf('(');
          const close = c.indexOf(')', open);
          if (open < 0 || close < 0) return null;
          const p = c.slice(open + 1, close).split(',').map((v) => parseFloat(v));
          if (p.length < 3 || p.some((v) => Number.isNaN(v))) return null;
          return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
        };
        const layers = [];
        for (let cur = el; cur; cur = cur.parentElement) {
          const c = parse(getComputedStyle(cur).backgroundColor);
          if (c && c.a > 0) {
            layers.push(c);
            if (c.a >= 1) break;
          }
        }
        let out = { r: 255, g: 255, b: 255 };
        for (let i = layers.length - 1; i >= 0; i -= 1) {
          const c = layers[i];
          out = {
            r: c.r * c.a + out.r * (1 - c.a),
            g: c.g * c.a + out.g * (1 - c.a),
            b: c.b * c.a + out.b * (1 - c.a),
          };
        }
        const bg = 'rgb(' + Math.round(out.r) + ', ' + Math.round(out.g) + ', ' + Math.round(out.b) + ')';
        return { fg: getComputedStyle(el).color, bg, text: (el.textContent || '').trim() };
      };
      return {
        returnBtn: readStyle('[data-testid="config-hub-return-btn"]'),
        openItBtn: readStyle('[data-testid="intake-open-it-btn"]'),
        dockTitle: readStyle('[data-testid="deals-ledger-dock"] .dbt-ledger-dock-title'),
      };
    })()`)
    for (const [k, s] of Object.entries(darkHubContrast) as [string, any][]) {
      if (!s) throw new Error(`dark mode Config Hub contrast probe missing ${k}`)
      const r = contrastRatio(s.fg, s.bg)
      if (r === null || r < 4.5) {
        throw new Error(`dark mode Config Hub ${k} failed WCAG 4.5:1 contrast: ${JSON.stringify(s)} (ratio=${r?.toFixed(2)})`)
      }
    }
    await browser.screenshot('15-layer2-common-intake.png')

    // Verify Tab 2 (Read Ledger) & Tab 3 (Business Rules) render full-width with 0 horizontal overflow
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-lineage"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="lineage-card-view"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'lineage-card-view' }).catch(() => {})
    const lineageAudit = await browser.evaluate(`(() => {
      const hub = document.querySelector('[data-testid="deals-config-hub"]');
      return {
        present: Boolean(document.querySelector('[data-testid="lineage-card-view"]')),
        overflow: hub ? (hub.scrollWidth - hub.clientWidth) : 999,
      };
    })()`)
    if (!lineageAudit.present || lineageAudit.overflow > 2) {
      throw new Error(`Config Hub Tab 2 lineage failed or overflowed: ${JSON.stringify(lineageAudit)}`)
    }
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-rules"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="archetype-hub-view"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'archetype-hub-view' }).catch(() => {})
    const rulesAudit = await browser.evaluate(`(() => {
      const hub = document.querySelector('[data-testid="deals-config-hub"]');
      const archHub = document.querySelector('[data-testid="archetype-hub-view"]');
      const cardCount = document.querySelectorAll('[data-testid^="archetype-card-"]').length;
      const drawer = document.querySelector('[data-testid="archetype-consultant-drawer"]');
      const banned = ['mcp', 'cli', 'bigint', 'schema', '.json', '.csv', 'crm', 'oauth', 'token', '血缘', 'archetype', 'override'];
      let bossText = '';
      if (archHub) {
        const clone = archHub.cloneNode(true);
        const cloneDrawer = clone.querySelector?.('[data-testid="archetype-consultant-drawer"]');
        if (cloneDrawer && cloneDrawer.remove) cloneDrawer.remove();
        bossText = (clone.textContent || '').toLowerCase();
      }
      const leaked = banned.filter((term) => bossText.includes(term));
      return {
        present: Boolean(document.querySelector('[data-testid="rules-json-preview"]')),
        archPresent: Boolean(archHub),
        cardCount,
        drawerPresent: Boolean(drawer),
        drawerCollapsed: Boolean(drawer && drawer.open === false),
        leaked,
        overflow: hub ? (hub.scrollWidth - hub.clientWidth) : 999,
      };
    })()`)
    if (
      !rulesAudit.present
      || !rulesAudit.archPresent
      || rulesAudit.cardCount !== 7
      || !rulesAudit.drawerPresent
      || !rulesAudit.drawerCollapsed
      || rulesAudit.leaked.length > 0
      || rulesAudit.overflow > 2
    ) {
      throw new Error(`Config Hub Tab 3 rules/archetypes failed or overflowed: ${JSON.stringify(rulesAudit)}`)
    }
    await browser.evaluate(`document.querySelector('[data-testid="archetype-card-trade-epc"]')?.click()`)
    await waitForDom(browser.evaluate, `document.querySelector('[data-testid="archetype-card-trade-epc"]')?.getAttribute('aria-selected') === 'true'`, { timeoutMs: 3000, intervalMs: 50, label: 'trade-epc selected' }).catch(() => {})
    const tradeSwitchAudit = await browser.evaluate(`(() => {
      const card = document.querySelector('[data-testid="archetype-card-trade-epc"]');
      const detail = document.querySelector('[data-testid="archetype-detail-panel"]');
      const text = detail?.innerText ?? '';
      return {
        selected: card?.getAttribute('aria-selected') === 'true',
        hasTradeName: text.includes('设备分销'),
        hasCode02: text.includes('02'),
      };
    })()`)
    if (!tradeSwitchAudit.selected || !tradeSwitchAudit.hasTradeName || !tradeSwitchAudit.hasCode02) {
      throw new Error(`Config Hub Tab 3 card switch to trade-epc failed: ${JSON.stringify(tradeSwitchAudit)}`)
    }

    // Return to Tab 1 and click "让 AI 帮我接 →" -> Tab 4 AI Concierge
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-sources"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="intake-open-ai-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'intake-open-ai-btn' }).catch(() => {})
    await browser.evaluate(`document.querySelector('[data-testid="intake-open-ai-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-bay"] [data-testid="bay-ai-pane"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'bay-ai-pane' }).catch(() => {})
    const aiPresent = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-bay"] [data-testid="bay-ai-pane"]'))`)
    if (!aiPresent) throw new Error('Tab 4 AI Concierge pane did not open')

    // Secret interception test
    await browser.evaluate(`(() => {
      const inp = document.querySelector('[data-testid="ai-concierge-input"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, '帮我接财务系统，key 是 sk-live-secret123456');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForFrames(browser.evaluate, 2)
    await browser.evaluate(`document.querySelector('[data-testid="ai-concierge-send"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="ai-secret-error"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'ai-secret-error' }).catch(() => {})
    const secretBlocked = await browser.evaluate(`Boolean(document.querySelector('[data-testid="ai-secret-error"]'))`)
    if (!secretBlocked) throw new Error('AI Concierge did not block plaintext secret sk-live-secret123456 locally')

    // V9 Tab 4 clean empty default state -> explicit opt-in demo proposal -> Confirm -> 3-row real snapshot dry-run -> Undo rollback
    const emptyDefaultOk = await browser.evaluate(`Boolean(document.querySelector('[data-testid="ai-empty-proposal-state"]') && document.querySelector('[data-testid="ai-load-demo-proposal-btn"]'))`)
    if (!emptyDefaultOk) throw new Error('Tab 4 AI Concierge must render clean empty default state with explicit demo opt-in')
    await browser.evaluate(`document.querySelector('[data-testid="ai-load-demo-proposal-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="ai-confirm-proposal-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'ai-confirm-proposal-btn' }).catch(() => {})
    await browser.evaluate(`document.querySelector('[data-testid="ai-confirm-proposal-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `document.querySelectorAll('[data-testid="ai-dryrun-rows"] tbody tr').length === 3`, { timeoutMs: 3000, intervalMs: 50, label: '3 dry-run rows' }).catch(() => {})
    const dryRunRows = await browser.evaluate(`document.querySelectorAll('[data-testid="ai-dryrun-rows"] tbody tr').length`)
    if (dryRunRows !== 3) throw new Error(`AI proposal post-apply expected 3 dry-run rows, got ${dryRunRows}`)
    await browser.screenshot('16-layer3-ai-concierge.png')
    await browser.evaluate(`document.querySelector('[data-testid="ai-undo-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="ai-dryrun-rows"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'ai dry-run rolled back' }).catch(() => {})
    const afterUndoDryRun = await browser.evaluate(`Boolean(document.querySelector('[data-testid="ai-dryrun-rows"]'))`)
    if (afterUndoDryRun) throw new Error('AI Concierge Undo did not roll back dry-run verification box')

    // Switch to IT Advanced Console and verify all 4 tabs
    await browser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-tab-systems"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'IT console tabs' }).catch(() => {})
    for (const tabKey of ['systems', 'mapping', 'conflicts', 'firewall'] as const) {
      await browser.evaluate(`document.querySelector('[data-testid="bay-tab-${tabKey}"]')?.click()`)
      await waitForFrames(browser.evaluate, 3)
      const tabText = await browser.evaluate(`document.querySelector('[data-testid="bay-it-pane"]')?.innerText ?? ''`)
      if (tabKey === 'systems' && (!tabText.includes('Notion') || !tabText.includes('Linear'))) {
        throw new Error('IT Console systems tab missing Notion/Linear')
      }
      if (tabKey === 'mapping' && !tabText.includes('1,200')) {
        throw new Error('IT Console mapping tab missing formatted 1,200 dry-run row')
      }
      if (tabKey === 'conflicts' && !tabText.includes('江北机场')) {
        throw new Error('IT Console conflicts tab missing real OPP-1101 conflict')
      }
      if (tabKey === 'firewall') {
        const redteamCollapsed = await browser.evaluate(`(() => {
          const det = document.querySelector('[data-testid="bay-redteam-details"]');
          return Boolean(det && det.open === false);
        })()`)
        if (!redteamCollapsed) throw new Error('IT Console firewall 6 red-team checks must be collapsed by default')
        await browser.evaluate(`document.querySelector('[data-testid="bay-redteam-details"] > summary')?.click()`)
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-redteam-details"]')?.open)`, { timeoutMs: 2000, intervalMs: 50, label: 'redteam details open' }).catch(() => {})
        const expandedFwText = await browser.evaluate(`document.querySelector('[data-testid="bay-it-pane"]')?.innerText ?? ''`)
        if (!expandedFwText.includes('真引擎拦截') || !expandedFwText.includes('dsh-mcp-client') || !expandedFwText.includes('maxInstructionBytes: 1')) {
          throw new Error('IT Console firewall tab missing real-engine label or hardened dsh-mcp-client overlay')
        }
      }
    }
    await browser.screenshot('17-layer3-it-firewall.png')

    // Mobile 390px zero-horizontal-overflow check across all 4 Config Hub tabs (including Tab 4 IT mapping & firewall)
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 3)
    for (const tabKey of ['sources', 'lineage', 'rules', 'advanced'] as const) {
      await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-${tabKey}"]')?.click()`)
      await waitForFrames(browser.evaluate, 3)
      if (tabKey === 'advanced') {
        await browser.evaluate(`document.querySelector('[data-testid="bay-tab-mapping"]')?.click()`)
        await waitForFrames(browser.evaluate, 2)
      }
      const mobOverflow = await browser.evaluate(`(() => {
        const hub = document.querySelector('[data-testid="deals-config-hub"]');
        return {
          tab: '${tabKey}',
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          hubOverflow: hub ? (hub.scrollWidth - hub.clientWidth) : 999,
        };
      })()`)
      if (mobOverflow.docOverflow > 2 || mobOverflow.hubOverflow > 2) {
        throw new Error(`Config Hub 390px mobile overflow on tab=${tabKey}: ${JSON.stringify(mobOverflow)}`)
      }
    }
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await waitForFrames(browser.evaluate, 3)

    // Connector bundle is absent in this isolated harness (BUG-108): the intake connect button must be
    // disabled and must not fake-connect. (Offline disabled-source menu is covered by client unit tests.)
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-tab-sources"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="intake-toggle-tencent-docs"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'intake-toggle-tencent-docs' }).catch(() => {})
    const missingBundleAudit = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="intake-toggle-tencent-docs"]');
      return { disabled: Boolean(btn && btn.disabled), label: btn?.textContent ?? '' };
    })()`)
    if (!missingBundleAudit.disabled) throw new Error(`missing connector bundle connect button must be disabled (BUG-108): ${JSON.stringify(missingBundleAudit)}`)
    await browser.evaluate(`document.querySelector('[data-testid="config-hub-return-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'returned from hub' }).catch(() => {})
    const hubAfterReturn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
    if (hubAfterReturn) throw new Error('config-hub-return-btn did not return to session from deals-config-hub')
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForFrames(browser.evaluate, 2)

    browser.assertCleanRuntime('session-fusion')
    console.log('v2-page-e2e: ok — session-fusion E2E (v4 toolview CSS, capsule 390px clamp, dark hover contrast, SQLite FTS body search, activity count=1, SmartRouter forceNew + metadata, same-day drift banner, mobile launcher, dark mode WCAG>=4.5 + expanded ToolView + narrow-rail search focus + Issue 02 Layer 1/2 21-term zero-jargon + Layer 3 AI Concierge & IT 4-tab console)')
  } finally {
    await browser.close()
    await stopProc(h.server)
    try { rmSync(h.root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    try { rmSync(dataRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    try { rmSync(seederDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

async function runSharedProfileAssertions(chromeBinary: string) {
  const root = mkdtempSync(join(tmpdir(), 'deals-v2-shared-'))
  const home = join(root, 'home')
  mkdirSync(home, { recursive: true })
  const profile = 'v2-e2e-shared'
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: demoDataDir, DEALS_DEMO: '1', ...repoPnpmStoreEnv(repoRoot) }
  const init = spawnSync('dsh', ['--profile', profile, '--from-default-profile', 'web', '--dump-default-config'], {
    cwd: repoRoot, env, encoding: 'utf8',
  })
  if (init.status !== 0) throw new Error(`shared profile init failed:\n${tail(init.stdout + '\n' + init.stderr)}`)
  const add = spawnSync('dsh', ['plugin', '--profile', profile, 'add', `file:${pluginDir}`], {
    cwd: repoRoot, env, encoding: 'utf8',
  })
  if (add.status !== 0) throw new Error(`shared plugin add failed:\n${tail(add.stdout + '\n' + add.stderr)}`)
  const minimalPatch = join(root, 'no-onboard.patch.yml')
  writeFileSync(minimalPatch, `- id: ui-settings-models\n  name: '@deepseek-ai/dsh-client-ui-settings-models'\n  config:\n    credentialOnboarding: false\n`, 'utf8')

  let serverText = ''
  const server = spawn('dsh', ['--profile', profile, '--patch', minimalPatch, '--port', '0', '--no-open'], {
    cwd: repoRoot, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (c: string) => { serverText += c })
  server.stderr.on('data', (c: string) => { serverText += c })

  const browser = await openChrome(chromeBinary)
  try {
    const url = await waitForUrl(
      () => serverText,
      () => server.exitCode !== null,
      /(http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/,
    )
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('钱够不够') || txt.includes('Is the quarter covered?')
      },
      { timeoutMs: 24_000, intervalMs: 300, label: 'shared profile initial paint' },
    ).catch(() => {})
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(home, 'v2-e2e-shared'))
    await waitForFrames(browser.evaluate, 4)
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(home, 'v2-e2e-shared'))

    const snap = await browser.evaluate(`(async () => (await fetch('/deals-butler/snapshot')).json())()`)
    if (snap?.shellMode !== 'shared') throw new Error(`shared profile returned shellMode=${snap?.shellMode}`)
    const hijack = await browser.evaluate(`(() => {
      const iconHrefs = [...document.querySelectorAll('link[rel="icon"]')].map((el) => el.getAttribute('href') || '');
      const title = document.title || '';
      const hasGuard = Boolean(document.querySelector('[data-deals-new-session-guard]'));
      const dealsHomeActive = Boolean(document.querySelector('[data-testid="v8-deal-board"]'));
      const brandOverrides = Boolean(document.querySelector('[data-testid="deals-brand-mark"], [data-testid="deals-brand-name"]'));
      const bodyHeaderText = (document.querySelector('header, nav, [class*="brand"]')?.textContent || '').trim();
      return {
        title,
        iconHrefs,
        hasGuard,
        dealsHomeActive,
        brandOverrides,
        bodyHasDealsBrand: bodyHeaderText.includes('生意管家') || bodyHeaderText.includes('Business butler'),
      };
    })()`)
    if (hijack.hasGuard) throw new Error('shared profile unexpectedly mounted standalone new-session guard')
    if (hijack.title.includes('生意管家') || hijack.title.includes('Business butler')) {
      throw new Error(`shared profile hijacked document.title: ${hijack.title}`)
    }
    if (hijack.iconHrefs.includes(FAVICON_URL)) {
      throw new Error(`shared profile hijacked favicon: ${JSON.stringify(hijack.iconHrefs)}`)
    }
    if (hijack.dealsHomeActive) {
      throw new Error('shared profile forced deals home panel as initial view')
    }
    if (hijack.brandOverrides || hijack.bodyHasDealsBrand) {
      throw new Error(`shared profile leaked deals brand override: ${JSON.stringify(hijack)}`)
    }

    const clicked = await browser.evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="新建会话"], button[aria-label="New session"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clicked) throw new Error('shared profile New Session button not found')
    await waitForDom(browser.evaluate, `(() => { const t = document.body?.innerText ?? ''; return t.includes('标准模式') || t.includes('Standard'); })()`, { timeoutMs: 6000, intervalMs: 150, label: 'standard preset loaded' }).catch(() => {})
    const afterNew = await browser.evaluate(`({
      hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
      hasComposerDock: Boolean(document.querySelector('[data-testid="deals-composer-dock"]')),
      hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
      hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
      hasCommonIntake: Boolean(document.querySelector('[data-testid="deals-common-intake"]')),
      hasConfigBay: Boolean(document.querySelector('[data-testid="deals-config-bay"]')),
      hasConfigGear: Boolean(document.querySelector('[data-testid="deals-ledger-config-gear"]')),
      bodyText: document.body?.innerText ?? '',
    })`)
    if (afterNew.hasLauncher || afterNew.hasComposerDock || afterNew.hasLedgerDock || afterNew.hasRoPerm || afterNew.hasCommonIntake || afterNew.hasConfigBay || afterNew.hasConfigGear) {
      throw new Error(`shared profile leaked deals slots into non-deals session: ${JSON.stringify({ hasLauncher: afterNew.hasLauncher, hasComposerDock: afterNew.hasComposerDock, hasLedgerDock: afterNew.hasLedgerDock, hasRoPerm: afterNew.hasRoPerm, hasCommonIntake: afterNew.hasCommonIntake, hasConfigBay: afterNew.hasConfigBay, hasConfigGear: afterNew.hasConfigGear })}`)
    }
    if (!afterNew.bodyText.includes('标准模式') && !afterNew.bodyText.includes('Standard')) {
      throw new Error('shared profile New Session did not open standard preset')
    }
    browser.assertCleanRuntime('shared-profile')
    console.log('v2-page-e2e: ok — shared profile isolation (shellMode=shared, no guard, standard new session, zero deals slots)')
  } finally {
    await browser.close()
    await stopProc(server)
    try { rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

async function main() {
  const chromeBinary = chromePath()
  if (!chromeBinary) throw new Error('Chrome not found; set CHROME_PATH')
  await runDemoAssertions(chromeBinary)
  await runEmptyColdstartAssertions(chromeBinary)
  await runSessionFusionE2E(chromeBinary)
  await runSharedProfileAssertions(chromeBinary)
}

main().catch((err) => {
  console.error(`v2-page-e2e: failed — ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
})
