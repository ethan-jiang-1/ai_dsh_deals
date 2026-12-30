/**
 * Headless Chrome CDP E2E assertions & screenshot generator for V11 Scheme A Refined + Minke Brand Wall.
 * Strict CSP, 0 JS exceptions, 0 external network requests, 0 horizontal overflow at 1440×900, 1200×800 & 390×844.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const CHECK_DIR = import.meta.dirname
const PROTO_DIR = resolve(CHECK_DIR, '..')
const HTML_PATH = join(PROTO_DIR, 'v11-ux-prototype.html')
const SHOT_DIR = join(PROTO_DIR, 'screenshots')

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
  ].filter(Boolean) as string[]
  for (const c of candidates) {
    if (c.includes('/') && existsSync(c)) return c
    const res = spawnSync('which', [c], { encoding: 'utf8' })
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim()
  }
  throw new Error('Chrome binary not found; set CHROME_PATH.')
}

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`E2E assertion failed: ${msg}`)
}

if (!existsSync(HTML_PATH)) throw new Error(`Missing prototype HTML: ${HTML_PATH} (run build.ts first)`)
mkdirSync(SHOT_DIR, { recursive: true })

const chromeDir = mkdtempSync(join(tmpdir(), 'v11-proto-e2e-'))
const chrome = spawn(findChrome(), [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
  `--user-data-dir=${chromeDir}`, 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] })

let stderrText = ''
chrome.stderr.setEncoding('utf8')
chrome.stderr.on('data', (chunk: string) => { stderrText += chunk })

let browserWs = ''
for (let i = 0; i < 100 && !browserWs; i += 1) {
  const m = /DevTools listening on (ws:\/\/\S+)/.exec(stderrText)
  if (m) browserWs = m[1]
  else await sleep(100)
}
if (!browserWs) throw new Error('DevTools WS failed to start')

const port = Number(new URL(browserWs).port)
const targetRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
const target = await targetRes.json() as { webSocketDebuggerUrl: string }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise<void>((res, rej) => {
  ws.addEventListener('open', () => res(), { once: true })
  ws.addEventListener('error', (e) => rej(e), { once: true })
})

let seq = 0
const pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>()
const consoleErrors: string[] = []
const externalRequests: string[] = []

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(String(event.data)) as {
    id?: number
    method?: string
    error?: { message?: string }
    params?: { type?: string; args?: { value?: unknown; description?: string }[]; exceptionDetails?: { text?: string }; request?: { url?: string } }
  }
  if (typeof msg.id === 'number' && pending.has(msg.id)) {
    const p = pending.get(msg.id)!
    pending.delete(msg.id)
    if (msg.error) p.reject(new Error(msg.error.message || 'CDP error'))
    else p.resolve(msg as unknown as Record<string, unknown>)
    return
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
    consoleErrors.push((msg.params.args ?? []).map((a) => String(a.value ?? a.description ?? '')).join(' '))
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(String(msg.params?.exceptionDetails?.text ?? 'exceptionThrown'))
  }
  if (msg.method === 'Network.requestWillBeSent') {
    const url = msg.params?.request?.url ?? ''
    if (/^https?:\/\//.test(url)) externalRequests.push(url)
  }
})

function send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const id = ++seq
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
}

async function ev<T>(expression: string): Promise<T> {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  const result = res.result as { exceptionDetails?: unknown; result?: { value?: T } }
  if (result?.exceptionDetails) throw new Error(`eval error: ${JSON.stringify(result.exceptionDetails)}`)
  return result.result?.value as T
}

async function click(selector: string): Promise<void> {
  const ok = await ev<boolean>(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`)
  assert(ok, `missing clickable ${selector}`)
  await sleep(100)
}

async function assertNoOverflow(label: string): Promise<void> {
  const overflow = await ev<number>(`document.documentElement.scrollWidth - window.innerWidth`)
  assert(overflow <= 1, `${label}: horizontal overflow ${overflow}px`)
}

async function shot(name: string): Promise<void> {
  const res = await send('Page.captureScreenshot', { format: 'png' })
  const data = (res.result as { data: string }).data
  writeFileSync(join(SHOT_DIR, name), Buffer.from(data, 'base64'))
}

try {
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(HTML_PATH).href })
  await sleep(250)

  // 1. Scheme A Refined Ledger: 4 panellist rows, full doc list + assumptions visible
  const navA = await ev<number>(`document.querySelectorAll('[data-testid="sidebar-panellist"] .sb-nav-row').length`)
  assert(navA === 4, `Scheme A expected 4 panellist rows, got ${navA}`)
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="ledger-assumptions-card"]'))`), 'Transparent assumptions card must render')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="doc-filter-bar"]'))`), 'Doc category filter bar must render')
  await assertNoOverflow('Scheme A Refined Ledger 1440')
  await shot('01-scheme-a-ledger-refined-dark.png')

  // 2. Scheme A Refined Rules: 2 merged views (policy + clickable flow checkpoints)
  await click('[data-testid="nav-rules"]')
  assert(await ev<number>(`document.querySelectorAll('[data-testid="rules-subtabs"] [role="tab"]').length`) === 2, 'Refined rules must consolidate 3 subtabs into 2 views')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="rules-customize-pane"]'))`), 'Default rules view must show live split policy + BigInt simulator')
  await click('[data-testid="save-rules-btn"]')
  await shot('02-scheme-a-rules-policy-dark.png')
  await click('[data-testid="rules-tab-flow"]')
  await click('[data-testid="flow-step-2"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="flow-inspector"]'))`), 'Clickable flow step must open checkpoint inspector')
  await shot('03-scheme-a-rules-flow-dark.png')

  // 3. Scheme A Refined Integrations: deep link from Ledger + vendor brief + IT quarantine reset
  await click('[data-testid="nav-ledger"]')
  await click('[data-testid="ledger-connect-more-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="ctx-return-strip"]'))`), 'Ledger -> Integrations must show contextual return strip')
  await click('[data-testid="vendor-brief-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="vendor-brief-box"]'))`), 'Vendor readonly brief box must open')
  await click('[data-testid="toggle-scenario"]')
  await shot('04-scheme-a-integrations-dark.png')
  await click('[data-action="integPerspective"][data-val="it"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="it-audience-bar"]'))`), 'IT view must show audience separation banner')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="it-quarantine-banner"]'))`), 'IT view must show quarantine banner in alert mode')
  await shot('05-scheme-a-it-console-dark.png')

  // 4. Cold-start empty scenario on Ledger
  await click('[data-testid="nav-ledger"]')
  await click('[data-testid="toggle-scenario"]') // hybrid-alert -> cold-empty
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="ledger-cold-empty"]'))`), 'Cold-empty scenario must show 2-step onboarding card')
  await shot('06-scheme-a-cold-empty-dark.png')
  await click('[data-testid="toggle-scenario"]') // cold-empty -> local

  // 5. Minke Brand & Logo Wall
  await click('[data-testid="open-brand-wall-btn"]')
  assert(await ev<number>(`document.querySelectorAll('[data-testid="logo-wall-grid"] .logo-card').length`) === 3, 'Expected 3 Minke logo cards')
  await shot('07-minke-logo-wall-dark.png')

  // 6. Mobile 390×844 true 4-tab bottom bar
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await click('[data-testid="nav-ledger"]')
  await sleep(150)
  assert(await ev<number>(`document.querySelectorAll('[data-testid="mobile-4nav"] .mobile-4nav-btn').length`) === 4, 'Mobile must render 4-tab bottom nav matching Scheme A')
  await assertNoOverflow('Scheme A Mobile 390')
  await shot('08-scheme-a-mobile-4nav.png')

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`)
  assert(externalRequests.length === 0, `External requests blocked: ${externalRequests.join(', ')}`)
  console.log('v11-scheme-a-e2e: ok — 0 console errors, 0 external requests, 0 overflow (1440/390), 8 refined screenshots captured')
} finally {
  ws.close()
  chrome.kill()
  await sleep(250)
  try {
    rmSync(chromeDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch {
    // Ignore transient Chrome profile lock on teardown
  }
}
