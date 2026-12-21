/**
 * V5 single-file offline HTML baseline E2E assertions (headless Chrome CDP)
 * + 8 reference screenshots saved to `prototype/screenshots/`.
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'decision-desk-v5.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  assert.ok(fs.existsSync(HTML_FILE), `Missing built baseline HTML: ${HTML_FILE}`)
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-v5-desk-e2e-'))
  chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-background-networking',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )

  const endpoint = await new Promise<string>((resolve, reject) => {
    let buf = ''
    chrome!.stderr!.on('data', (d) => {
      buf += String(d)
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) resolve(m[1])
    })
    chrome!.once('error', reject)
    setTimeout(() => reject(new Error('Chrome 启动超时')), 10_000)
  })

  const port = new URL(endpoint).port
  const info = (await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()) as {
    webSocketDebuggerUrl: string
  }
  ws = new WebSocket(info.webSocketDebuggerUrl)
  await once(ws, 'open')

  let seq = 0
  const pending = new Map<number, (f: Record<string, unknown>) => void>()
  const errors: string[] = []
  const remoteRequests: string[] = []

  ws.addEventListener('message', (event) => {
    const f = JSON.parse(String(event.data)) as Record<string, unknown>
    if (typeof f.id === 'number') {
      pending.get(f.id)?.(f)
      pending.delete(f.id)
    } else if (f.method === 'Runtime.exceptionThrown') {
      const params = f.params as { exceptionDetails?: { exception?: { description?: string }; text?: string } }
      errors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'Unknown exception')
    } else if (f.method === 'Network.requestWillBeSent') {
      const params = f.params as { request?: { url?: string } }
      const url = params.request?.url ?? ''
      if (url && !url.startsWith('file:') && !url.startsWith('data:')) remoteRequests.push(url)
    }
  })

  const cmd = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = ++seq
      pending.set(id, (f) => {
        if (f.error) reject(new Error(JSON.stringify(f.error)))
        else resolve(f)
      })
      ws!.send(JSON.stringify({ id, method, params }))
    })

  const evaluate = async <T>(expression: string): Promise<T> => {
    const res = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    const exc = (res.result as { exceptionDetails?: { exception?: { description?: string } } })?.exceptionDetails
    if (exc) throw new Error(`JS evaluation error: ${JSON.stringify(exc)}`)
    return (res.result as { result?: { value?: T } })?.result?.value as T
  }

  const shot = async (name: string) => {
    await sleep(220)
    const res = await cmd('Page.captureScreenshot', { format: 'png' })
    const data = (res.result as { data?: string })?.data
    assert.ok(data, `Missing screenshot data for ${name}`)
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(data, 'base64'))
  }

  const assertNoOverflow = async (label: string) => {
    const check = await evaluate<{ ok: boolean; detail: string }>(`(() => {
      const bad = [];
      for (const el of document.querySelectorAll('.v5-center, .dbt-desk-root, .dbt-desk-inner, .dbt-desk-kpi, .dbt-desk-priority-card, .dbt-desk-card, .dbt-sandbox')) {
        if (el.getBoundingClientRect().width === 0) continue;
        if (el.scrollWidth > el.clientWidth + 2) {
          bad.push(el.className + ':' + el.scrollWidth + '>' + el.clientWidth);
        }
      }
      return { ok: bad.length === 0, detail: bad.join(', ') };
    })()`)
    assert.ok(check.ok, `Horizontal overflow in ${label}: ${check.detail}`)
  }

  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(350)

  // 1. Desk overview (narrow center pane — both sidebars open)
  const headerTabs = await evaluate<string[]>(`[...document.querySelectorAll('.v5-tab-btn')].map(el => (el.textContent || '').trim())`)
  assert.ok(headerTabs.includes('决策研判'), 'Header must include 决策研判')
  assert.ok(!headerTabs.some((t) => t.includes('轨迹')), 'Header must NOT include 轨迹')
  await assertNoOverflow('desk-overview-narrow')
  const gapRowCount = await evaluate<number>(`document.querySelectorAll('.dbt-desk-list-row').length`)
  assert.ok(gapRowCount >= 4, `Expected gap candidates + overdue rows >= 4, got ${gapRowCount}`)
  await shot('01-desk-overview-narrow.png')

  // 2. Desk overview (wide canvas — rightbar collapsed)
  await evaluate(`document.querySelector('[data-action="toggle-width"]').click()`)
  await assertNoOverflow('desk-overview-wide')
  await shot('02-desk-overview-wide.png')

  // 3. Desk quote drill + real quote-core sandbox (narrow mode)
  await evaluate(`document.querySelector('[data-action="toggle-width"]').click()`)
  await evaluate(`document.querySelector('[data-desk-pill="BJ-2026-1201"]').click()`)
  await sleep(150)
  const sandboxAudit = await evaluate<{
    rulerOverlap: boolean
    strongWidths: number[]
    warrantyChips: string[]
  }>(`(() => {
    const spans = [...document.querySelectorAll('.dbt-ruler-labels-bottom > span')].map(s => s.getBoundingClientRect());
    let rulerOverlap = false;
    for (let i = 0; i < spans.length; i++) {
      for (let j = i + 1; j < spans.length; j++) {
        const a = spans[i], b = spans[j];
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 1 && overlapY > 1) rulerOverlap = true;
      }
    }
    const strongWidths = [...document.querySelectorAll('div.dbt-must-list ul li strong')].map(el => el.getBoundingClientRect().width);
    const warrantyChips = [...document.querySelectorAll('[data-warranty-chip]')].map(el => (el.textContent || '').trim());
    return { rulerOverlap, strongWidths, warrantyChips };
  })()`)
  assert.equal(sandboxAudit.rulerOverlap, false, 'Margin ruler bottom labels must not overlap')
  assert.deepEqual(sandboxAudit.warrantyChips, ['1', '2', '3', '5'], 'Warranty chips must be 1,2,3,5 without 58')
  for (const w of sandboxAudit.strongWidths) {
    assert.ok(w > 40, `Expected inline must-negotiate label width > 40px, got ${w}`)
  }
  await assertNoOverflow('desk-quote-narrow')
  await shot('03-desk-quote-sandbox-narrow.png')

  // 4. Dark theme + inline evidence
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-desk-pill="overview"]').click()`)
  await evaluate(`document.querySelector('[data-action="toggle-width"]').click()`)
  await evaluate(`const evBtn = document.querySelector('[data-evidence-open]'); if (evBtn) evBtn.click();`)
  await assertNoOverflow('desk-dark-evidence')
  await shot('04-desk-dark-theme.png')

  // 5. New session hero (Orchestrator (Neon) + 快捷) + Companion guide (light)
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-surface="session"]').click()`)
  await evaluate(`const tw = document.querySelector('[data-action="toggle-width"]'); if (document.querySelector('.v5-shell.with-right') === null) tw.click();`)
  const heroCheck = await evaluate<string>(`document.body.innerText`)
  assert.ok(heroCheck.includes('Orchestrator (Neon)'), 'Inherited model must show Orchestrator (Neon)')
  assert.ok(heroCheck.includes('快捷'), 'Composer must show 快捷 pill')
  assert.ok(!heroCheck.includes('请选择模型'), 'Inherited state must not show 请选择模型')
  await shot('05-new-session-and-guide.png')

  // 6. Rightbar Dossier focused on HT-2026-047 collection
  await evaluate(`document.querySelector('[data-rtab="dossier"]').click()`)
  await evaluate(`document.querySelector('[data-dossier-pill="HT-2026-047"]').click()`)
  await shot('06-rightbar-dossier-collection.png')

  // 7. Home lineage + left dock passport popover (zero L0/L1 jargon)
  await evaluate(`document.querySelector('[data-surface="home"]').click()`)
  await evaluate(`document.querySelector('[data-home-tab="lineage"]').click()`)
  await evaluate(`document.querySelector('[data-action="toggle-passport"]').click()`)
  const popText = await evaluate<string>(`document.querySelector('[data-testid="v5-passport"]')?.innerText ?? ''`)
  assert.ok(popText.includes('经营账表') && popText.includes('沟通纪要'), 'Passport must use boss-friendly labels')
  assert.equal(/\bL0\b|\bL1\b/.test(popText), false, 'Passport must not expose L0/L1 jargon')
  await shot('07-home-lineage-and-passport.png')

  // 8. Empty cold start (zero demo leakage)
  await evaluate(`document.querySelector('[data-action="toggle-passport"]').click()`)
  await evaluate(`document.querySelector('[data-surface="coldstart"]').click()`)
  const coldText = await evaluate<string>(`document.querySelector('.v5-shell')?.innerText ?? ''`)
  for (const tok of ['江北机场', '岚山港', 'BJ-2026-1201', 'HT-2026-047']) {
    assert.equal(coldText.includes(tok), false, `Cold start leaked demo token: ${tok}`)
  }
  await shot('08-coldstart-empty.png')

  assert.deepEqual(errors, [], `JS exceptions found: ${errors.join(' | ')}`)
  assert.deepEqual(remoteRequests, [], `Unexpected external requests: ${remoteRequests.join(' | ')}`)
  console.log('v5-e2e: ok — 0 JS exceptions, 0 external requests, 8 screenshots written to prototype/screenshots/')
} finally {
  try { ws?.close() } catch {}
  if (chrome && chrome.exitCode === null) {
    chrome.kill('SIGTERM')
    await Promise.race([once(chrome, 'exit'), sleep(2000)])
    if (chrome.exitCode === null) chrome.kill('SIGKILL')
  }
  await sleep(250)
  if (profile) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
  }
}
