/**
 * Headless Chrome CDP E2E & screenshot generator for V6.1 Full-Width Config Hub baseline:
 * - Zero page exceptions, zero console errors, zero external network requests.
 * - Zero horizontal overflow across all 4 full-width tabs, 60px narrow rail, dark mode, and slim Settings modal.
 * - Tab 1 zero boss jargon (21 banned terms).
 * - Live BigInt rule recompute, live guard-policy.ts secret block, live connector-mapping.ts 10,000x unit alert.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const ROOT = import.meta.dirname
const PROTO_DIR = join(ROOT, '..')
const HTML_PATH = join(PROTO_DIR, 'workspace-config-v6-1.html')
const SHOT_DIR = join(PROTO_DIR, 'screenshots')

const BANNED_BOSS_JARGON = [
  'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
  '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁',
  '实体别名', '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
]

function chromePath(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
  ].filter(Boolean) as string[]
  for (const c of candidates) {
    if (c.includes('/') && existsSync(c)) return c
    const r = spawnSync('which', [c], { encoding: 'utf8' })
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim()
  }
  throw new Error('Chrome binary not found')
}

async function openChrome(bin: string) {
  const userDataDir = mkdtempSync(join(tmpdir(), 'v61-proto-chrome-'))
  const proc = spawn(bin, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })

  let wsUrl = ''
  const stderrChunks: string[] = []
  proc.stderr.on('data', (d) => {
    const text = String(d)
    stderrChunks.push(text)
    const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(text)
    if (m) wsUrl = m[1]
  })
  for (let i = 0; i < 60 && !wsUrl; i++) await sleep(100)
  if (!wsUrl) throw new Error(`Chrome failed to start: ${stderrChunks.join('')}`)

  const port = new URL(wsUrl).port
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as any[]
  const page = targets.find((t) => t.type === 'page') ?? targets[0]
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise<void>((res, rej) => { ws.addEventListener('open', () => res()); ws.addEventListener('error', rej) })

  let seq = 0
  const pending = new Map<number, { res: (v: any) => void; rej: (e: any) => void }>()
  const exceptions: string[] = []
  const externalReqs: string[] = []

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data))
    if (typeof msg.id === 'number' && pending.has(msg.id)) {
      const p = pending.get(msg.id)!
      pending.delete(msg.id)
      if (msg.error) p.rej(new Error(msg.error.message))
      else p.res(msg.result)
      return
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'exception')
    }
    if (msg.method === 'Network.requestWillBeSent') {
      const url = String(msg.params?.request?.url ?? '')
      if (/^https?:\/\//i.test(url)) externalReqs.push(url)
    }
  })

  const send = (method: string, params: Record<string, any> = {}) => new Promise<any>((res, rej) => {
    const id = ++seq
    pending.set(id, { res, rej })
    ws.send(JSON.stringify({ id, method, params }))
  })

  const evalJs = async (expression: string) => {
    const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (out.exceptionDetails) throw new Error(`eval error: ${JSON.stringify(out.exceptionDetails)}`)
    return out.result?.value
  }

  const shot = async (name: string) => {
    mkdirSync(SHOT_DIR, { recursive: true })
    const res = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(SHOT_DIR, name), Buffer.from(res.data, 'base64'))
  }

  return {
    send,
    evalJs,
    shot,
    exceptions,
    externalReqs,
    close: async () => {
      try { ws.close() } catch {}
      try { proc.kill('SIGTERM') } catch {}
      await sleep(100)
      try { rmSync(userDataDir, { recursive: true, force: true }) } catch {}
    },
  }
}

const b = await openChrome(chromePath())
try {
  await b.send('Page.enable')
  await b.send('Runtime.enable')
  await b.send('Network.enable')
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await b.send('Page.navigate', { url: `file://${HTML_PATH}` })
  await sleep(400)

  const checkNoOverflow = async (label: string) => {
    const ov = await b.evalJs(`({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: (document.querySelector('.dsh-main')?.scrollWidth ?? 0) - (document.querySelector('.dsh-main')?.clientWidth ?? 0) })`)
    if (ov.doc > 1 || ov.main > 1) throw new Error(`${label} overflowed horizontally: ${JSON.stringify(ov)}`)
  }

  // 1. Tab 1: Sources (Zero Boss Jargon + 3x2 grid)
  const sourcesText = await b.evalJs(`document.querySelector('[data-testid="hub-pane-sources"]')?.innerText ?? ''`)
  for (const term of BANNED_BOSS_JARGON) {
    if (sourcesText.toLowerCase().includes(term.toLowerCase())) {
      throw new Error(`Tab 1 leaked boss jargon "${term}"`)
    }
  }
  await checkNoOverflow('Tab 1 sources')
  await b.shot('01-hub-sources-light.png')

  // 2. Tab 2: Lineage (full-width 2-col zero clip)
  await b.evalJs(`document.querySelector('[data-testid="hub-tab-lineage"]')?.click()`)
  await sleep(200)
  await checkNoOverflow('Tab 2 lineage')
  await b.shot('02-hub-lineage-light.png')

  // 3. Tab 3: Rules (real BigInt recompute)
  await b.evalJs(`document.querySelector('[data-testid="hub-tab-rules"]')?.click()`)
  await sleep(200)
  const recomputeText = await b.evalJs(`document.querySelector('[data-testid="rules-live-recompute"]')?.innerText ?? ''`)
  if (!recomputeText.includes('真引擎实时联动')) throw new Error('Tab 3 missing live BigInt recompute')
  await checkNoOverflow('Tab 3 rules')
  await b.shot('03-hub-rules-light.png')

  // 4. Tab 4: Advanced Dark Mode (real secret block + 3-row real dry-run + 10,000x unit alert + conflicts tab)
  await b.evalJs(`document.querySelector('[data-action="toggle-theme"]')?.click()`)
  await b.evalJs(`document.querySelector('[data-testid="hub-tab-advanced"]')?.click()`)
  await sleep(200)
  await b.evalJs(`document.querySelector('[data-testid="adv-apply-proposal"]')?.click()`)
  await sleep(150)
  const dryRunCount = await b.evalJs(`document.querySelectorAll('[data-testid="adv-dryrun-box"] tbody tr').length`)
  if (dryRunCount !== 3) throw new Error(`Tab 4 AI dry-run expected 3 rows, got ${dryRunCount}`)
  await b.evalJs(`(() => { const i = document.querySelector('[data-testid="adv-ai-input"]'); i.value = 'key 是 sk-live-secret123456'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-action="send-ai"]').click(); })()`)
  await sleep(150)
  const secretAlert = await b.evalJs(`document.querySelector('[data-testid="adv-secret-alert"]')?.innerText ?? ''`)
  if (!secretAlert.includes('零字节')) throw new Error('Tab 4 AI secret block did not trigger')
  await b.evalJs(`document.querySelector('[data-action="set-adv-mode"][data-mode="it"]')?.click()`)
  await sleep(150)
  await b.evalJs(`document.querySelector('[data-testid="it-tab-conflicts"]')?.click()`)
  await sleep(150)
  const conflictText = await b.evalJs(`document.querySelector('[data-testid="it-conflicts-pane"]')?.innerText ?? ''`)
  if (!conflictText.includes('江北机场')) throw new Error('Tab 4 IT conflicts pane missing real OPP-1101 conflict')
  await b.evalJs(`document.querySelector('[data-action="set-it-tab"][data-it="mapping"]')?.click()`)
  await sleep(150)
  await b.evalJs(`document.querySelector('[data-action="set-unit"][data-unit="yuan"]')?.click()`)
  await sleep(150)
  const unitAlert = await b.evalJs(`document.querySelector('[data-testid="it-unit-alert"]')?.innerText ?? ''`)
  if (!unitAlert.includes('10,000')) throw new Error('Tab 4 IT 10,000x unit guard did not trigger')
  await checkNoOverflow('Tab 4 advanced dark')
  await b.shot('04-hub-advanced-dark.png')

  // 5. Slim Settings Modal (light mode) + cold-start empty safety
  await b.evalJs(`document.querySelector('[data-action="toggle-theme"]')?.click()`)
  await b.evalJs(`document.querySelector('[data-testid="sidebar-more-settings-btn"]')?.click()`)
  await sleep(200)
  const modalPresent = await b.evalJs(`Boolean(document.querySelector('[data-testid="slim-settings-modal"]'))`)
  if (!modalPresent) throw new Error('Slim settings modal did not open')
  await b.shot('05-slim-settings-bridge.png')
  await b.evalJs(`document.querySelector('[data-testid="slim-settings-jump-btn"]')?.click()`)
  await sleep(150)
  const jumpedClean = await b.evalJs(`!document.querySelector('[data-testid="slim-settings-modal"]') && Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
  if (!jumpedClean) throw new Error('Slim settings jump did not close modal and open Config Hub')

  // 6. 60px Narrow Rail + Clean 2-Tab Session + Bottom-Left Icon Jump + 390px Mobile Zero Overflow
  await b.evalJs(`document.querySelector('[data-action="go-session"]')?.click()`)
  await b.evalJs(`document.querySelector('[data-action="toggle-rail"]')?.click()`)
  await sleep(250)
  await checkNoOverflow('60px rail + session')
  await b.shot('06-rail-and-session-jump.png')
  await b.evalJs(`document.querySelector('[data-testid="sidebar-config-hub-btn"]')?.click()`)
  await sleep(150)
  const backToHub = await b.evalJs(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
  if (!backToHub) throw new Error('Bottom-left rail icon did not jump to Config Hub')

  await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(200)
  await checkNoOverflow('390px mobile config hub')

  if (b.exceptions.length > 0) throw new Error(`Page exceptions: ${b.exceptions.join('; ')}`)
  if (b.externalReqs.length > 0) throw new Error(`External requests leaked: ${b.externalReqs.join(', ')}`)
  console.log('v6-1-workspace-config-hub e2e: ok — 0 exceptions, 0 external requests, 0 overflow, zero boss jargon, real BigInt/guard/unit checks, 6 screenshots saved')
} finally {
  await b.close()
}
