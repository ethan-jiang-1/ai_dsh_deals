#!/usr/bin/env node
/**
 * Real-browser V2 E2E probe against an isolated throwaway DSH harness.
 * Never touches user/global profiles or browser state; redacts harness tokens.
 *
 * Checks:
 * - assertIconsBounded: every SVG bounding box <= 48x48
 * - assertTopbarNoClip: with docked evidence workbench open at 1440x900, topbar does not clip
 * - assertRulerNoOverlap: MarginRuler tags do not overlap
 * - 58-year warranty sandbox triggers unsolvable-notice with zero NaN/Infinity/¥0.00
 * - dirty input (-50 person-days) triggers sandbox-dirty-banner and .stale
 * - Escape closes evidence workbench and returns focus to triggering button
 * - 390x844 mobile viewport has zero horizontal overflow
 * - empty-dir coldstart hides demo badge, quarter, date, and demo entries
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { redactToken } from './page-diagnostics.ts'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const harnessTool = join(repoRoot, 'tools', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const timeoutMs = Number(process.env.V2_E2E_TIMEOUT_MS ?? 90000)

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
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return
  try { process.kill(-proc.pid, 'SIGTERM') } catch { proc.kill('SIGTERM') }
  for (let i = 0; i < 30 && proc.exitCode === null && proc.signalCode === null; i += 1) await sleep(100)
  if (proc.exitCode === null && proc.signalCode === null) {
    try { process.kill(-proc.pid, 'SIGKILL') } catch { proc.kill('SIGKILL') }
    await sleep(150)
  }
}

async function startHarness(dataDir: string, demo: boolean, profile: string) {
  const root = mkdtempSync(join(tmpdir(), 'deals-v2-e2e-'))
  const home = join(root, 'home')
  const env = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: demo ? '1' : '0' }
  const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile], {
    cwd: repoRoot, env, encoding: 'utf8',
  })
  if (setup.status !== 0) throw new Error(`setup failed:\n${tail(setup.stdout + '\n' + setup.stderr)}`)

  let serverText = ''
  const server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile], {
    cwd: repoRoot, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (c: string) => { serverText += c })
  server.stderr.on('data', (c: string) => { serverText += c })

  let url: string | undefined
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const m = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
    if (m) { url = m[1]; break }
    if (server.exitCode !== null) throw new Error(`harness exited early:\n${tail(serverText)}`)
    await sleep(250)
  }
  if (!url) throw new Error(`harness timed out:\n${tail(serverText)}`)
  return { root, server, url }
}

async function openChrome(chromeBinary: string) {
  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-v2-chrome-'))
  const chrome = spawn(chromeBinary, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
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
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true })
    ws.addEventListener('error', (err) => reject(err), { once: true })
  })

  let seq = 0
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
  ws.addEventListener('message', (event: any) => {
    const msg = JSON.parse(String(event.data))
    if (typeof msg.id === 'number' && pending.has(msg.id)) {
      const p = pending.get(msg.id)!
      pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
      else p.resolve(msg)
    }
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
  return {
    chrome, chromeDir, ws, send, evaluate,
    close: async () => {
      try { ws.close() } catch {}
      try { chrome.kill('SIGTERM') } catch {}
      await sleep(150)
      try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    },
  }
}

async function dismissWelcome(evaluate: (expr: string) => Promise<any>) {
  for (let i = 0; i < 40; i += 1) {
    const st = await evaluate(`(() => {
      const btns = [...document.querySelectorAll('button')].filter((el) => ['Continue', '继续'].includes((el.textContent || '').trim()));
      const btn = btns.find((el) => !el.disabled && el.getClientRects().length > 0);
      const present = (document.body?.innerText ?? '').includes('Preview Notice');
      if (!btn) return { present, clicked: false };
      btn.click();
      return { present, clicked: true };
    })()`)
    if (!st.present) return
    await sleep(st.clicked ? 300 : 200)
  }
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
    for (let i = 0; i < 60; i += 1) {
      await sleep(500)
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (txt.includes('Continue') || txt.includes('钱够不够') || txt.includes('Is the quarter covered?')) break
    }
    await dismissWelcome(browser.evaluate)
    await sleep(900)
    await dismissWelcome(browser.evaluate)

    for (let i = 0; i < 40; i += 1) {
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (txt.includes('钱够不够') || txt.includes('Is the quarter covered?')) { ready = true; break }
      await sleep(400)
    }
    if (!ready) throw new Error('demo landing page did not render')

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

    // 2. Priority alert opens sandbox; check ruler no overlap
    const clickedSandbox = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('.dbt-alert-actions button')].find((b) => /沙盒|sandbox/i.test(b.textContent || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedSandbox) throw new Error('priority alert sandbox button not found')
    await sleep(300)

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
    await sleep(250)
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
    await sleep(250)
    const dirtyCheck = await browser.evaluate(`(() => ({
      hasBanner: Boolean(document.querySelector('[data-testid="sandbox-dirty-banner"]')),
      hasStale: Boolean(document.querySelector('.dbt-sandbox-results.stale')),
    }))()`)
    if (!dirtyCheck.hasBanner || !dirtyCheck.hasStale) {
      throw new Error(`dirty input guard failed: ${JSON.stringify(dirtyCheck)}`)
    }

    // 5. Open docked evidence workbench, check topbar no clip, then Escape focus recovery
    const triggerCheck = await browser.evaluate(`(() => {
      const btn = document.getElementById('dbt-alert-btn-gap-hero-danger')
        || [...document.querySelectorAll('.dbt-alert-actions button')].find((b) => /证据|original/i.test(b.textContent || ''));
      if (!btn) return null;
      btn.focus();
      btn.click();
      return btn.id || null;
    })()`)
    if (!triggerCheck) throw new Error('evidence trigger button not found')
    await sleep(300)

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
        hasWorkbench: Boolean(document.querySelector('.dbt-workbench-dock')),
      };
    })()`)
    if (topbarClip.missing || !topbarClip.hasWorkbench || topbarClip.overflow || topbarClip.clippedButtons.length > 0) {
      throw new Error(`assertTopbarNoClip failed: ${JSON.stringify(topbarClip)}`)
    }

    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    await sleep(250)
    const focusAfterEsc = await browser.evaluate(`({
      drawerStillOpen: Boolean(document.querySelector('.dbt-workbench-dock, .dbt-drawer')),
      activeId: document.activeElement?.id || null,
    })`)
    if (focusAfterEsc.drawerStillOpen) throw new Error('Escape did not close evidence workbench')
    if (focusAfterEsc.activeId !== triggerCheck) {
      throw new Error(`Escape focus recovery failed: expected ${triggerCheck}, got ${focusAfterEsc.activeId}`)
    }

    // 6. Optional session-bridge handoff probe (only when button is rendered in V2-03+)
    const hasSessionBtn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="session-bridge-btn"]'))`)
    if (hasSessionBtn) {
      // Restore valid sandbox inputs so the handoff button is enabled again.
      await browser.evaluate(`(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const pd = document.querySelector('[data-sandbox-field="personDays"]');
        const war = document.querySelector('[data-sandbox-field="warrantyYears"]');
        if (pd) { setter.call(pd, '1200'); pd.dispatchEvent(new Event('input', { bubbles: true })); }
        if (war) { setter.call(war, '2'); war.dispatchEvent(new Event('input', { bubbles: true })); }
      })()`)
      await sleep(250)
      await browser.evaluate(`document.querySelector('[data-testid="session-bridge-btn"]').click()`)
      let draftCheck = ''
      for (let i = 0; i < 20; i += 1) {
        await sleep(300)
        draftCheck = await browser.evaluate(`(() => {
          const els = [...document.querySelectorAll('[data-composer-input], textarea')];
          return els.map((el) => (el.value ?? el.innerText ?? el.textContent ?? '').trim()).filter(Boolean).join('\\n');
        })()`)
        if (draftCheck.includes('BJ-2026-1201')) break
      }
      if (!draftCheck.includes('BJ-2026-1201')) {
        throw new Error('session-bridge click did not fill composer draft with BJ-2026-1201: ' + draftCheck.slice(0, 200))
      }
    }

    // 7. Mobile 390x844 horizontal overflow check (reload demo home cleanly)
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await browser.send('Page.navigate', { url: h.url })
    for (let i = 0; i < 40; i += 1) {
      await sleep(300)
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (txt.includes('钱够不够') || txt.includes('Is the quarter covered?')) break
    }
    await sleep(400)
    const mobileOverflow = await browser.evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rootScrollWidth: document.querySelector('.dbt-scroll')?.scrollWidth ?? 0,
      rootClientWidth: document.querySelector('.dbt-scroll')?.clientWidth ?? 0,
    })`)
    if (mobileOverflow.scrollWidth > 392 || mobileOverflow.rootScrollWidth > mobileOverflow.rootClientWidth + 2) {
      throw new Error(`mobile 390x844 horizontal overflow: ${JSON.stringify(mobileOverflow)}`)
    }

    console.log(`v2-page-e2e: ok — demo (icons bounded, ruler no overlap, 58yr unsolvable, dirty .stale, topbar no clip, Escape focus -> ${triggerCheck}, 390px no overflow${hasSessionBtn ? ', session-bridge draft filled' : ''})`)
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
    for (let i = 0; i < 60; i += 1) {
      await sleep(400)
      const txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (txt.includes('Continue') || txt.includes('还没有读到生意数据') || txt.includes('No business data')) break
    }
    await dismissWelcome(browser.evaluate)
    let txt = ''
    for (let i = 0; i < 30; i += 1) {
      await sleep(300)
      txt = await browser.evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (txt.includes('还没有读到生意数据') || txt.includes('No business data')) break
    }
    const leaked = ['演示数据', '2026Q4', '2026-12-18', 'BJ-2026-1201', 'OPP-1102'].filter((s) => txt.includes(s))
    if (leaked.length > 0) throw new Error(`empty-dir leaked demo strings: ${leaked.join(', ')}`)
    if (!txt.includes('还没有读到生意数据') && !txt.includes('No business data')) {
      throw new Error(`empty-dir did not render coldstart state: ${tail(txt, 15)}`)
    }
    console.log('v2-page-e2e: ok — empty-dir coldstart has zero demo leakage')
  } finally {
    await browser.close()
    await stopProc(h.server)
    try { rmSync(h.root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
    try { rmSync(emptyDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch {}
  }
}

async function main() {
  const chromeBinary = chromePath()
  if (!chromeBinary) throw new Error('Chrome not found; set CHROME_PATH')
  await runDemoAssertions(chromeBinary)
  await runEmptyColdstartAssertions(chromeBinary)
}

main().catch((err) => {
  console.error(`v2-page-e2e: failed — ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
})
