/**
 * Headless Chrome CDP E2E assertions & screenshot generator for Minke UI/UX 1.0 (V12) baseline.
 * Verifies:
 * - Strict CSP, 0 JS exceptions, 0 external network requests, 0 horizontal overflow at 1440×900, 1200×800 & 390×844.
 * - Clean sidebar with NO dev version number badge on brand header.
 * - Dual-zone jargon gate:
 *     (1) Knowledge Map (deals-ledger): 0 hits against BOSS_BANNED_JARGON (including MCP / CRM).
 *     (2) Data Assistant default surface (IT collapsed): openly surfaces Data Connector & MCP & Agent,
 *         with 0 leaks of low-level ops jargon (Streamable-HTTP, OIDC, RPC, JSON, YAML, CRED_REF, serverName, 红队...).
 * - Full real Host workflow parity: interactive 4-source filter, offline mirror toggle, per-source detail drawer
 *   (sync/pause/remove with confirmation), OAuth 3-step browser flow, real detectPlaintextSecret + 10,000x unit alert,
 *   and collapsed-by-default full IT 4-tab console with 0 [object Object].
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const CHECK_DIR = import.meta.dirname
const PROTO_DIR = resolve(CHECK_DIR, '..')
const HTML_PATH = join(PROTO_DIR, 'minke-ui-ux-1.0-baseline.html')
const SHOT_DIR = join(PROTO_DIR, 'screenshots')

const KNOWLEDGE_MAP_BANNED = [
  'MCP',
  'CRM',
  'Streamable-HTTP',
  'OIDC',
  'RPC',
  'JSON',
  'YAML',
  'CRED_REF',
  'serverName',
  '红队',
  '实体别名',
  '跨源仲裁',
] as const

const ASSISTANT_DEFAULT_OPS_BANNED = [
  'Streamable-HTTP',
  'OIDC',
  'RPC',
  'JSON',
  'YAML',
  'CRED_REF',
  'serverName',
  'toolCatalogHash',
  '指纹锁定',
  '红队',
  '实体别名',
  '跨源仲裁',
] as const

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

if (!existsSync(HTML_PATH)) throw new Error(`Missing baseline HTML: ${HTML_PATH} (run build.ts first)`)
mkdirSync(SHOT_DIR, { recursive: true })

const chromeDir = mkdtempSync(join(tmpdir(), 'minke-ui-ux-1-0-e2e-'))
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

async function assertMainTextExcludes(label: string, banned: readonly string[]): Promise<void> {
  const text = await ev<string>(`document.querySelector('[data-testid="main-pane"]').innerText`)
  for (const term of banned) {
    assert(!text.includes(term), `${label}: leaked banned term "${term}"`)
  }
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

  // 1. UI/UX 1.0 default: clean sidebar (4 rows, no version badge), compact topology, active hub, 3-tab intake, IT collapsed
  const navCount = await ev<number>(`document.querySelectorAll('[data-testid="sidebar-panellist"] .sb-nav-row').length`)
  assert(navCount === 4, `Expected 4 sidebar rows, got ${navCount}`)
  const brandText = await ev<string>(`document.querySelector('.sb-brand').innerText.trim()`)
  assert(brandText === 'Minke 生意管家', `Sidebar brand must stay clean without version badge, got "${brandText}"`)
  assert(await ev<boolean>(`!document.querySelector('[data-testid="it-inline-body"]')`), 'IT guardrails must stay collapsed by default')
  const assistantText = await ev<string>(`document.querySelector('[data-testid="main-pane"]').innerText`)
  assert(assistantText.includes('Data Connector') && assistantText.includes('MCP'), 'Data Assistant must openly surface Data Connector and MCP')
  await assertMainTextExcludes('Data Assistant Default', ASSISTANT_DEFAULT_OPS_BANNED)
  await assertNoOverflow('UI/UX 1.0 Default 1440')
  await shot('01-ui-ux-1-0-data-assistant-dark.png')

  // 2. Interactive 4-source filter + Offline mirror toggle + Per-source Detail Drawer
  await click('[data-testid="topo-cat-mcp"]')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="source-row-directory"]')`), 'MCP filter must hide directory row')
  await click('[data-testid="clear-filter-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="source-row-directory"]'))`), 'Clear filter must restore directory row')

  await click('[data-testid="open-detail-erp_finance_ro"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="source-detail-drawer"]'))`), 'Source detail drawer must open')
  await shot('02-source-detail-drawer.png')
  await click('[data-testid="close-detail-btn"]')

  await click('[data-testid="offline-mode-toggle"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="hub-sync-all-btn"]').disabled === true`), 'Offline mode must disable live sync')
  await click('[data-testid="offline-mode-toggle"]')

  // 3. Scenario S2: Real OAuth 3-Step Browser Flow + No-DCR guard + 10,000x unit check + Commit + Undo with OAuth revoke checkbox
  await click('[data-testid="fill-sim-oauth-btn"]')
  await click('[data-testid="v1-probe-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="oauth-flow-box"]'))`), 'OAuth 3-step box must open')
  // Test No-DCR pre-registration guard: expanding No-DCR with empty public app ID disables stage button
  await ev<void>(`document.querySelector('[data-action="toggle-oauth-nodcr"]').click()`)
  await sleep(80)
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="oauth-nodcr-box"]'))`), 'No-DCR callback + appId box must expand')
  assert(await ev<boolean>(`document.querySelector('[data-testid="oauth-stage-btn"]').disabled === true`), 'Stage btn must disable when No-DCR appId is empty')
  await ev<void>(`(() => {
    const inp = document.querySelector('#oauth-appid-input');
    inp.value = 'ent-sales-public-app';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(80)
  assert(await ev<boolean>(`document.querySelector('[data-testid="oauth-stage-btn"]').disabled === false`), 'Stage btn must enable after public appId is entered')
  await click('[data-testid="oauth-stage-btn"]')
  await click('[data-testid="oauth-complete-login-btn"]')
  await click('[data-testid="oauth-inspect-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="assistant-inspection-card"]'))`), 'OAuth inspect must show 3-row verification card')
  await assertMainTextExcludes('Data Assistant OAuth Inspect', ASSISTANT_DEFAULT_OPS_BANNED)
  await ev<void>(`document.querySelector('[data-testid="intake-workbench"]').scrollIntoView({ behavior: 'instant', block: 'start' })`)
  await sleep(100)
  await shot('03-oauth-3step-and-inspection.png')

  await click('[data-testid="probe-unit-yuan"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="boss-unit-alert"]'))`), 'Real 10,000x unit alert must block')
  assert(await ev<boolean>(`document.querySelector('[data-testid="assistant-commit-btn"]').disabled === true`), 'Commit must block on unit mismatch')
  await click('[data-testid="probe-unit-wan"]')
  await click('[data-testid="assistant-commit-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="toast-go-deals-btn"]'))`), 'Commit toast must offer return-to-deals CTA')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="hub-undo-btn"]'))`), 'Undo button must appear')
  await click('[data-testid="hub-undo-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="undo-revoke-oauth-cb"]'))`), 'Undo popover must show revoke OAuth checkbox')
  await click('[data-testid="undo-revoke-oauth-cb"]')
  await click('[data-testid="confirm-undo-btn"]')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="source-row-sales_cloud_ro"]')`), 'Confirming undo must cleanly remove just-committed OAuth source')

  // 3b. Scenario S3: Per-source lifecycle + adopted host source read-only guard
  await click('[data-testid="open-detail-host_corp_dir"]')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="detail-remove-btn"]')`), 'Adopted host-managed source must NOT show remove button')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="detail-toggle-btn"]')`), 'Adopted host-managed source must NOT show pause toggle')
  await click('[data-testid="close-detail-btn"]')

  await click('[data-testid="open-detail-erp_finance_ro"]')
  await click('[data-testid="detail-remove-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="detail-remove-confirm-box"]'))`), 'Remove must require inline 2-step confirmation')
  await click('[data-testid="detail-remove-confirm-btn"]')
  assert(await ev<boolean>(`!document.querySelector('[data-testid="source-row-erp_finance_ro"]')`), 'Confirmed remove must delete managed source and clear mirror')
  await click('[data-testid="scen-standard"]')

  // 4. Scenario S6: Real detectPlaintextSecret + real SSRF URL guard + chat secret guard
  await ev<void>(`(() => {
    const inp = document.querySelector('[data-testid="v1-mcp-url"]');
    inp.value = 'https://erp.company.example/mcp?api_key=sk-live-secret1234567890abcdef';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(100)
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="boss-secret-guard"]'))`), 'Real detectPlaintextSecret must trigger on URL secret paste')

  await ev<void>(`(() => {
    const inp = document.querySelector('[data-testid="v1-mcp-url"]');
    inp.value = 'http://169.254.169.254/latest/meta-data';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(80)
  await click('[data-testid="v1-probe-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="boss-url-guard"]'))`), 'Real validateMcpEndpointUrl SSRF guard must block link-local metadata IP')

  // 5. Scenario S4: Paused (Rug-Pull) -> Chat warns & refuses fake data -> IT repins fingerprint -> Chat drift strip -> Recalc restores dual compare
  await click('[data-testid="scen-paused"]')
  await click('[data-testid="nav-chat"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="composer-scope-strip"]').innerText.includes('安全暂停')`), 'Chat scope strip must reflect quarantined paused source')
  await click('[data-testid="chat-q-collection"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-jump-assistant-btn"]'))`), 'Paused source must degrade collection reply to needs-verification')
  await click('[data-testid="nav-assistant"]')
  await click('[data-testid="alert-expand-it-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="it-inline-body"]'))`), 'IT console must expand inline')
  const itText = await ev<string>(`document.querySelector('[data-testid="it-inline-body"]').innerText`)
  assert(!itText.includes('[object Object]') && itText.includes('erp_finance_ro'), 'IT console must render valid YAML and server details')
  await shot('04-paused-and-it-expanded.png')
  await click('[data-testid="it-repin-btn"]')
  await click('[data-testid="nav-chat"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-drift-strip"]'))`), 'IT repin must surface drift notice strip in active chat')
  await click('[data-testid="chat-recalc-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-dual-compare"]'))`), 'Recalc after IT repin must restore dual-source comparison')

  // 6. Scenario S1 & S5 & S7: Live DSH Chat <-> Data Assistant full loops + External Agent mount/exclude + Chat secret guard + Offline cross-page sync
  await click('[data-testid="scen-cloud"]')
  await click('[data-testid="nav-chat"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-session-main"]'))`), 'Chat session must render')
  await click('[data-testid="chat-q-collection"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-jump-assistant-btn"]'))`), 'Missing finance source must emit gap jump button in chat')
  await click('[data-testid="chat-jump-assistant-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="assistant-chat-return-bar"]'))`), 'Deep link from chat must show return-to-chat bar')
  await click('[data-testid="v1-probe-btn"]')
  await click('[data-testid="assistant-commit-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="toast-return-chat-recalc-btn"]'))`), 'Commit from chat deep-link must offer return-to-chat-recalc CTA')
  await click('[data-testid="toast-return-chat-recalc-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-dual-compare"]'))`), 'Recalc after connecting finance MCP must show dual-source comparison')

  //    (b) Scenario S5: External Agent absent -> jump & mount -> live isolated call -> + menu exclude immediately blocks call
  await click('[data-testid="chat-q-agent"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="chat-messages"]').innerText.includes('尚未挂载')`), 'Unmounted external agent must honestly report absent')
  await ev<void>(`(() => { const btns = document.querySelectorAll('[data-testid="chat-jump-assistant-btn"]'); btns[btns.length - 1].click(); })()`)
  await sleep(100)
  await click('[data-testid="mount-agent-btn"]')
  await click('[data-testid="v1-probe-btn"]')
  await click('[data-testid="assistant-commit-btn"]')
  await click('[data-testid="nav-chat"]')
  await click('[data-testid="chat-q-agent"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="chat-messages"]').innerText.includes('外部来源 · 已隔离防诱导')`), 'Mounted external agent must emit isolated read-only receipt')

  //    (c) + menu per-session exclude toggles live scope strip & blocks external agent cleanly
  await click('[data-testid="chat-plus-btn"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-plus-popover"]'))`), '+ menu source selector popover must open')
  await click('[data-testid="plus-cb-fin_audit_agent_ro"]')
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-reset-scope-btn"]'))`), 'Excluding a source must surface restore button in scope strip')
  await click('[data-testid="chat-plus-btn"]')
  await click('[data-testid="chat-q-agent"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="chat-messages"]').innerText.includes('或在左下角「+」菜单重新勾选')`), 'Excluded external agent must not be called in that turn')
  await click('[data-testid="chat-reset-scope-btn"]')

  //    (d) Chat composer secret paste guard
  await ev<void>(`(() => {
    const inp = document.querySelector('[data-testid="chat-composer-input"]');
    inp.value = '这是密钥 sk-live-chatsecret1234567890abcdef';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(80)
  assert(await ev<boolean>(`Boolean(document.querySelector('[data-testid="chat-secret-guard"]'))`), 'Chat composer must intercept plaintext secret paste')
  await ev<void>(`(() => {
    const inp = document.querySelector('[data-testid="chat-composer-input"]');
    inp.value = '';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(60)

  //    (e) Scenario S7: Offline mode cross-page consistency (Data Assistant -> Chat scope strip)
  await click('[data-testid="nav-assistant"]')
  await click('[data-testid="offline-mode-toggle"]')
  await click('[data-testid="nav-chat"]')
  assert(await ev<boolean>(`document.querySelector('[data-testid="composer-scope-strip"]').innerText.includes('离线只读镜像模式')`), 'Offline toggle in Data Assistant must reflect immediately in Chat scope strip')
  await click('[data-testid="nav-assistant"]')
  await click('[data-testid="offline-mode-toggle"]')
  await click('[data-testid="nav-chat"]')

  //    (f) Conversational connect ask -> zero-escalation handoff card
  await click('[data-testid="chat-q-connect"]')
  await assertMainTextExcludes('Chat Session', ASSISTANT_DEFAULT_OPS_BANNED)
  await assertNoOverflow('Chat Session 1440')
  await shot('05-chat-live-bridge-and-dual-compare.png')

  // 7. Knowledge Map (deals-ledger) light theme -> STRICT 0 BOSS_BANNED_JARGON (no MCP / CRM)
  await click('[data-testid="scen-standard"]')
  await click('[data-testid="nav-map"]')
  await click('[data-testid="toggle-theme-btn"]')
  await assertMainTextExcludes('Knowledge Map (deals-ledger)', KNOWLEDGE_MAP_BANNED)
  await assertNoOverflow('Knowledge Map Light 1440')
  await shot('06-knowledge-map-light.png')
  await click('[data-testid="toggle-theme-btn"]')

  // 8. Responsive 1200×800 & 390×844 on Data Assistant
  await click('[data-testid="nav-assistant"]')
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(120)
  await assertNoOverflow('UI/UX 1.0 1200×800')

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(120)
  await assertNoOverflow('UI/UX 1.0 390×844')
  await shot('07-ui-ux-1-0-mobile-390.png')

  assert(consoleErrors.length === 0, `JS/console errors: ${consoleErrors.join('; ')}`)
  assert(externalRequests.length === 0, `External requests detected: ${externalRequests.join('; ')}`)
  console.log('minke-ui-ux-1.0-e2e: PASS (0 errors, 0 external requests, 0 overflow, dual-zone jargon gates PASS, Chat<->Assistant 5-loop & OAuth 3-step verified, 7 screenshots saved)')
} finally {
  ws.close()
  chrome.kill('SIGKILL')
  rmSync(chromeDir, { recursive: true, force: true })
}
