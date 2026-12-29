/**
 * Headless Chrome CDP E2E assertions & screenshot generator for the V10 UX prototype.
 * Strict CSP, 0 JS exceptions, 0 external network requests, 0 horizontal overflow at 1440×900 & 390×844.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const CHECK_DIR = import.meta.dirname
const PROTO_DIR = resolve(CHECK_DIR, '..')
const HTML_PATH = join(PROTO_DIR, 'v10-ux-prototype.html')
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

const chromeDir = mkdtempSync(join(tmpdir(), 'v10-proto-e2e-'))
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
  await sleep(120)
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
  await sleep(300)

  // 1. V10 session view assertions
  const navCountV10 = await ev<number>(`document.querySelectorAll('[data-testid="sidebar-panellist"] .sb-nav-item').length`)
  assert(navCountV10 === 2, `V10 sidebar panellist expected 2 items, got ${navCountV10}`)
  assert(await ev<boolean>(`!document.querySelector('[data-testid="v9-dead-readonly"]')`), 'V10 must NOT show dead readonly pill')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="v9-quick-btn"]')`), 'V10 must NOT show duplicate quick button')

  // Open unified (+) menu & screenshot
  await click('[data-testid="composer-plus-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="v10-plus-menu"]'))`), 'V10 (+) menu must open')
  await shot('01-v10-session-plus-menu-dark.png')

  // Action inside (+) menu opens rightbar
  await click('[data-testid="plus-action-sandbox"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="rightbar-companion"]'))`), 'Sandbox action must open rightbar')
  await click('[data-action="closeRightbar"]')

  // 2. V10 Hub view (3 tab recommended)
  await click('[data-testid="nav-config-hub"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`), 'Hub must mount')
  assert(await ev<number>(`document.querySelectorAll('[data-testid="hub-tablist"] [role="tab"]').length`) === 3, 'Recommended tab mode must render 3 tabs')
  await shot('02-v10-hub-3tabs-dark.png')

  // Switch to 4 tabs and verify
  await click('[data-action="tabMode"][data-val="4"]')
  assert(await ev<number>(`document.querySelectorAll('[data-testid="hub-tablist"] [role="tab"]').length`) === 4, '4-tab mode must render 4 tabs')
  await click('[data-action="tabMode"][data-val="3"]')

  // Deep link from Home -> contextual return strip
  await click('[data-testid="nav-home"]')
  await click('[data-action="deepLinkRule"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="context-return-strip"]'))`), 'Deep-link must show contextual return strip')

  // 3. Clean Settings modal in V10
  await click('[data-testid="sidebar-settings-btn"]')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="settings-nav-butler"]')`), 'V10 Settings modal must NOT have 生意管家 row')
  await shot('03-v10-clean-settings-dark.png')
  await click('[data-action="closeSettings"]')

  // 4. Multi-source Plan A vs Plan B
  await click('[data-action="jump"][data-val="session"]')
  await click('[data-action="multiSource"][data-val="1"]')
  await click('[data-testid="composer-plus-btn"]')
  await click('[data-action="toggleSource"][data-val="yonyou"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="v10-excluded-chips"]'))`), 'Unchecking source in Plan A must show excluded chip')
  await shot('04-v10-multisource-plan-a-dark.png')
  await click('[data-action="multiPlan"][data-val="planB"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="v10-source-ghost-btn"]'))`), 'Plan B must render ghost source button when multi-source')

  // 5. V9 comparison view
  await click('[data-action="mode"][data-val="v9"]')
  assert(await ev<number>(`document.querySelectorAll('[data-testid="sidebar-panellist"] .sb-nav-item').length`) === 1, 'V9 panellist expected 1 item')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="v9-redbox"]'))`), 'V9 comparison must show redbox')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="v9-ledger-dock"]'))`), 'V9 comparison must show bottom ledger dock')
  await shot('05-v9-comparison-redbox-dark.png')

  // 6. V10 light theme hub + overflow check
  await click('[data-action="mode"][data-val="v10"]')
  await click('[data-action="toggleTheme"]')
  await click('[data-testid="nav-config-hub"]')
  await shot('06-v10-hub-light.png')
  const overflow1440 = await ev<boolean>(`document.documentElement.scrollWidth > document.documentElement.clientWidth`)
  assert(!overflow1440, 'No horizontal overflow allowed at 1440×900')

  // Mobile 390×844 check
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await sleep(150)
  const overflow390 = await ev<boolean>(`document.documentElement.scrollWidth > document.documentElement.clientWidth`)
  assert(!overflow390, 'No horizontal overflow allowed at 390×844')

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`)
  assert(externalRequests.length === 0, `External requests forbidden: ${externalRequests.join(' | ')}`)
  console.log('v10-proto-e2e: ok — 6 shots saved, 0 JS errors, 0 external requests, 0 overflow (1440×900 & 390×844)')
} catch (err) {
  if (consoleErrors.length > 0) console.error('Captured console errors:', consoleErrors)
  if (externalRequests.length > 0) console.error('Captured external requests:', externalRequests)
  throw err
} finally {
  try { ws.close() } catch { /* noop */ }
  chrome.kill()
  await Promise.race([
    new Promise<void>((res) => chrome.once('exit', () => res())),
    sleep(2000),
  ])
  try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* noop */ }
}
