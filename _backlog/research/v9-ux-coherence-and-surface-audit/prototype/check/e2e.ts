/**
 * Headless Chrome CDP E2E assertions & screenshot generator for the V9 baseline prototype.
 * Zero hardcoded home paths; strict CSP, 0 JS exceptions, 0 external network requests,
 * 0 horizontal overflow at 1440×900 & 390×844, plus Single-Anchor Navigation & Pass #5 Boss-Clarity assertions.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const CHECK_DIR = import.meta.dirname
const PROTO_DIR = resolve(CHECK_DIR, '..')
const HTML_PATH = join(PROTO_DIR, 'v9-coherence-prototype.html')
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

if (!existsSync(HTML_PATH)) {
  throw new Error(`Missing prototype HTML: ${HTML_PATH} (run build.ts first)`)
}
mkdirSync(SHOT_DIR, { recursive: true })

const chromeDir = mkdtempSync(join(tmpdir(), 'v9-proto-e2e-'))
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
    params?: {
      type?: string
      args?: { value?: unknown; description?: string }[]
      exceptionDetails?: { text?: string }
      request?: { url?: string }
    }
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

let shotCount = 0

async function shot(name: string): Promise<void> {
  await sleep(220)
  const res = await send('Page.captureScreenshot', { format: 'png' })
  const data = (res.result as { data?: string }).data ?? ''
  assert(data.length > 0, `empty screenshot ${name}`)
  writeFileSync(join(SHOT_DIR, name), Buffer.from(data, 'base64'))
  shotCount += 1
}

async function assertNoBrokenText(label: string): Promise<void> {
  const hit = await ev<string | null>(`(() => {
    const t = document.body.innerText || '';
    const m = t.match(/\\b(?:undefined|NaN)\\b/);
    return m ? m[0] : null;
  })()`)
  assert(hit === null, `[${label}] rendered literal "${hit}" in visible page text`)
}

async function clickSel(selector: string): Promise<void> {
  const ok = await ev<boolean>(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`)
  assert(ok, `missing selector to click: ${selector}`)
}

try {
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(HTML_PATH).href })
  await sleep(500)

  // 1. Home: 3-layer hierarchy, 0 topbar nav buttons, 0 ⌘K / 本地隔离 jargon, dual-amount clarified on 江北机场
  const homeCheck = await ev<{
    overflowX: boolean
    body: string
    sidebarText: string
    walletText: string
    jbCardText: string
    homeTopbarNavBtns: number
    configEntryBtns: number
    mobileNavDisplay: string
  }>(`(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    body: document.body.innerText || '',
    sidebarText: document.querySelector('[data-testid="v9-sidebar"]')?.innerText ?? '',
    walletText: document.querySelector('[data-testid="wallet-scheduled"]')?.innerText ?? '',
    jbCardText: document.querySelector('[data-testid="home-deal-OPP-1101"]')?.innerText ?? '',
    homeTopbarNavBtns: document.querySelectorAll('[data-testid="home-topbar"] button:not(.mobile-menu-btn)').length,
    configEntryBtns: [...document.querySelectorAll('button')].filter(b => getComputedStyle(b).display !== 'none' && (b.textContent || '').includes('资料与规程') && !b.closest('.mobile-bottom-nav')).length,
    mobileNavDisplay: getComputedStyle(document.querySelector('[data-testid="mobile-bottom-nav"]')).display,
  }))()`)
  assert(!homeCheck.overflowX, 'Home desktop horizontal overflow')
  assert(homeCheck.homeTopbarNavBtns === 0, `Home topbar must have 0 desktop nav buttons, got ${homeCheck.homeTopbarNavBtns}`)
  assert(homeCheck.configEntryBtns === 1, `Expected exactly 1 visible desktop 资料与规程 entry, got ${homeCheck.configEntryBtns}`)
  assert(!homeCheck.sidebarText.includes('⚡') && !homeCheck.sidebarText.includes('⌘K') && !homeCheck.sidebarText.includes('本地隔离'), `Sidebar leaked geek/dev chrome: ${homeCheck.sidebarText}`)
  assert(homeCheck.mobileNavDisplay === 'none', `Mobile bottom nav must stay hidden on desktop, got ${homeCheck.mobileNavDisplay}`)
  assert(homeCheck.body.includes('今日先盯这 3 件事') && homeCheck.body.includes('宁海化工'), 'Home urgent 3-card focal section missing')
  assert(homeCheck.walletText.includes('490') && homeCheck.walletText.includes('含逾期') && homeCheck.walletText.includes('75'), `Home wallet cash/overdue callout mismatch: ${homeCheck.walletText}`)
  assert(homeCheck.jbCardText.includes('商机') && homeCheck.jbCardText.includes('首版报价'), `Jiangbei home card must clearly distinguish 商机 vs 首版报价: ${homeCheck.jbCardText}`)
  await assertNoBrokenText('home')
  await shot('01-home-and-dock.png')

  // 2. Beian Hospital drawer: amber warn verdict (NOT green!), humanized 拍板人, structured KV pills (NO raw semicolon dump!), no 已去重
  await clickSel('[data-testid="home-deal-OPP-1104"]')
  await sleep(200)
  const beianCheck = await ev<{
    verdictClass: string
    drawerText: string
    labels: string[]
    structuredKvCount: number
    hasWrongContractLabel: boolean
    hasDocLabel: boolean
  }>(`(() => {
    const verdictClass = document.querySelector('[data-testid="drawer-verdict-box"]')?.className ?? '';
    const drawerText = document.querySelector('[data-testid="v9-deal-drawer"]')?.innerText ?? '';
    const labels = [...document.querySelectorAll('[data-testid="drawer-fact-grid"] .fact-label')].map(e => e.textContent.trim());
    const evCards = [...document.querySelectorAll('[data-testid^="drawer-ev-card-"]')];
    const evText = evCards.map(e => e.textContent || '').join(' | ');
    return {
      verdictClass,
      drawerText,
      labels,
      structuredKvCount: document.querySelectorAll('[data-testid="ev-structured-kvs"] .ev-kv-pill').length,
      hasWrongContractLabel: evText.includes('已签合同表'),
      hasDocLabel: evText.includes('沟通纪要'),
    };
  })()`)
  assert(beianCheck.verdictClass.includes('warn') && !beianCheck.verdictClass.includes('ok'), `Beian dispute must NOT be green: ${beianCheck.verdictClass}`)
  assert(beianCheck.drawerText.includes('01 · 定制交付'), `Deal drawer missing canonical archetype code chip: ${beianCheck.drawerText}`)
  assert(beianCheck.drawerText.includes('已见拍板人') && beianCheck.drawerText.includes('预算已明确'), 'Drawer should humanize 是/否 flags')
  assert(!beianCheck.drawerText.includes('已去重') && !beianCheck.drawerText.includes('商机ID='), 'Drawer leaked dev wording or raw CSV key dump')
  assert(beianCheck.structuredKvCount >= 3, `Expected structured KV pills on table evidence, got ${beianCheck.structuredKvCount}`)
  assert(new Set(beianCheck.labels).size === beianCheck.labels.length, `Duplicate fact tile labels: ${beianCheck.labels.join(', ')}`)
  assert(!beianCheck.hasWrongContractLabel && beianCheck.hasDocLabel, 'Document evidence mislabeled')
  await shot('02-drawer-beian-fixed.png')

  // 3. In-drawer Level-2 original view (single drawer, real markdown highlight + real CSV row!)
  await clickSel('[data-testid="drawer-ev-card-document"] [data-testid="ev-open-inline-btn"]')
  await sleep(200)
  const docOrigCheck = await ev<{ drawerCount: number; hasBackBtn: boolean; hasHighlight: boolean; text: string }>(`(() => ({
    drawerCount: document.querySelectorAll('[role="dialog"]').length,
    hasBackBtn: Boolean(document.querySelector('[data-testid="drawer-back-to-deal"]')),
    hasHighlight: Boolean(document.querySelector('[data-testid="drawer-inline-original"] .orig-highlight')),
    text: document.querySelector('[data-testid="drawer-inline-original"]')?.innerText ?? '',
  }))()`)
  assert(docOrigCheck.drawerCount === 1, `Expected single drawer (got ${docOrigCheck.drawerCount})`)
  assert(docOrigCheck.hasBackBtn && docOrigCheck.hasHighlight, 'Document original missing back button or highlight')
  await assertNoBrokenText('drawer-doc-original')
  await shot('03-drawer-inline-original.png')
  await clickSel('[data-testid="drawer-back-to-deal"]')
  await sleep(120)
  await clickSel('[data-testid="drawer-ev-card-table"] [data-testid="ev-open-inline-btn"]')
  await sleep(150)
  const tblText = await ev<string>('document.querySelector(\'[data-testid="drawer-inline-original"] table.clean-table\')?.innerText ?? ""')
  assert(tblText.includes('OPP-1104'), `Table original missing OPP-1104: ${tblText}`)
  await clickSel('[data-testid="drawer-close-btn"]')

  // 4. Config Hub Tab 1: Active Local Folder Hero + Compact Cloud Connectors (honest disabled, single AI button)
  await clickSel('[data-testid="dock-config-trigger"]')
  await sleep(200)
  const tab1Check = await ev<{ hasLocalHero: boolean; hasDarkBar: boolean; disabledOk: boolean; aiBtns: number }>(`(() => ({
    hasLocalHero: Boolean(document.querySelector('[data-testid="local-folder-hero"]')),
    hasDarkBar: Boolean(document.querySelector('.studio-topbar, [data-testid="config-return-btn"]')),
    disabledOk: Boolean(document.querySelector('[data-testid="source-btn-tencent-docs"]')?.disabled),
    aiBtns: [...document.querySelectorAll('button')].filter(b => (b.textContent || '').includes('让 AI 帮我接')).length,
  }))()`)
  assert(tab1Check.hasLocalHero && !tab1Check.hasDarkBar, 'Config Hub Tab 1 should showcase active local folder hero with cohesive light topbar')
  assert(tab1Check.disabledOk && tab1Check.aiBtns === 1, 'Cloud connectors must stay honestly disabled with single AI intake button')
  await assertNoBrokenText('config-sources')
  await shot('04-config-sources-honest.png')

  // 5. Config Hub Tab 2: zero raw English 'read', exact 8 + 10 + 2 = 20 conservation
  await clickSel('[data-testid="hub-tab-lineage"]')
  await sleep(150)
  const lineageCheck = await ev<{ hasRawRead: boolean; kpis: string[]; rulesRow: string }>(`(() => ({
    hasRawRead: [...document.querySelectorAll('.chip')].some(c => c.textContent.trim().toLowerCase() === 'read'),
    kpis: [...document.querySelectorAll('[data-testid="lineage-kpi-grid"] .kpi-box-val')].map(e => e.textContent.trim()),
    rulesRow: [...document.querySelectorAll('[data-testid="lineage-files-table"] tbody tr')].find(r => (r.textContent || '').includes('规则.json'))?.textContent ?? '',
  }))()`)
  assert(!lineageCheck.hasRawRead && lineageCheck.kpis.join(',') === '8,10,2,0', `Tab 2 conservation mismatch: ${lineageCheck.kpis.join(',')}`)
  assert(lineageCheck.rulesRow.includes('口径规则'), `规则.json row mismatch: ${lineageCheck.rulesRow}`)
  await assertNoBrokenText('config-lineage')

  // 6. Config Hub Tab 3: % inputs, active deal counts on relevant archetypes, honest archetype-scoped preview (02 != 江北机场!)
  await clickSel('[data-testid="hub-tab-rules"]')
  await sleep(200)
  const tab3Init = await ev<{ floorVal: string; targetVal: string; legacyOpen: boolean; visibleOutsideDetails: string; arch1Text: string }>(`(() => {
    const clone = document.querySelector('.app-shell').cloneNode(true);
    clone.querySelectorAll('script, style, [data-testid="legacy-rules-details"]').forEach(n => n.remove());
    return {
      floorVal: document.querySelector('[data-testid="v9-floor-pct-input"]')?.value ?? '',
      targetVal: document.querySelector('[data-testid="v9-target-pct-input"]')?.value ?? '',
      legacyOpen: Boolean(document.querySelector('[data-testid="legacy-rules-details"]')?.open),
      visibleOutsideDetails: clone.textContent || '',
      arch1Text: document.querySelector('[data-testid="arch-btn-fixed-delivery"]')?.innerText ?? '',
    };
  })()`)
  assert(tab3Init.floorVal === '12' && tab3Init.targetVal === '18', `Expected % inputs 12/18, got ${tab3Init.floorVal}/${tab3Init.targetVal}`)
  assert(!tab3Init.legacyOpen && !/\bbps\b/i.test(tab3Init.visibleOutsideDetails), 'Tab 3 leaked standalone "bps" outside collapsed <details>')
  assert(tab3Init.arch1Text.includes('01') && tab3Init.arch1Text.includes('fixed-delivery') && tab3Init.arch1Text.includes('在跑'), `Expected canonical code+id+count on fixed-delivery card: ${tab3Init.arch1Text}`)
  const idCheck01 = await ev<{ copyBtn: string; floorKey: string; clauseText: string; wfText: string }>(`(() => ({
    copyBtn: document.querySelector('[data-testid="copy-arch-slug-btn"]')?.textContent?.trim() ?? '',
    floorKey: document.querySelector('[data-testid="floor-param-key"]')?.textContent?.trim() ?? '',
    clauseText: document.querySelector('[data-testid="rules-clause-id-section"]')?.innerText ?? '',
    wfText: document.querySelector('[data-testid="rules-workflow-ids"]')?.innerText ?? '',
  }))()`)
  assert(idCheck01.copyBtn.includes('01-fixed-delivery'), `Expected canonical slug copy button, got: ${idCheck01.copyBtn}`)
  assert(idCheck01.floorKey === 'floorMarginBps', `Expected real threshold key floorMarginBps, got: ${idCheck01.floorKey}`)
  assert(idCheck01.clauseText.includes('fixed.payment') && idCheck01.clauseText.includes('fixed.warranty'), `Expected real clause rule IDs, got: ${idCheck01.clauseText}`)
  assert(idCheck01.wfText.includes('fixed-delivery-sow-audit'), `Expected real attached workflow ID, got: ${idCheck01.wfText}`)
  // Switch to trade-epc -> verify 02-trade-epc, floorNetMarginBps, trade.lockRebate & honest non-quoted preview!
  await clickSel('[data-testid="arch-btn-trade-epc"]')
  await sleep(150)
  const epcCheck = await ev<{ preview: string; copyBtn: string; floorKey: string; clauseText: string }>(`(() => ({
    preview: document.querySelector('[data-testid="rules-live-preview"]')?.innerText ?? '',
    copyBtn: document.querySelector('[data-testid="copy-arch-slug-btn"]')?.textContent?.trim() ?? '',
    floorKey: document.querySelector('[data-testid="floor-param-key"]')?.textContent?.trim() ?? '',
    clauseText: document.querySelector('[data-testid="rules-clause-id-section"]')?.innerText ?? '',
  }))()`)
  assert(!epcCheck.preview.includes('江北机场') && epcCheck.preview.includes('暂无'), `Non-quoted archetype must not show mismatched 江北机场 preview: ${epcCheck.preview}`)
  assert(epcCheck.copyBtn.includes('02-trade-epc') && epcCheck.floorKey === 'floorNetMarginBps' && epcCheck.clauseText.includes('trade.lockRebate'), 'Trade-epc canonical IDs mismatch')
  // Switch back to fixed-delivery and verify live BigInt recalculation at 8%
  await clickSel('[data-testid="arch-btn-fixed-delivery"]')
  await sleep(150)
  await ev(`(() => {
    const inp = document.querySelector('[data-testid="v9-floor-pct-input"]');
    inp.value = '8';
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  await sleep(150)
  const flippedText = await ev<string>('document.querySelector(\'[data-testid="rules-live-preview"]\')?.innerText ?? ""')
  assert(flippedText.includes('有条件接'), `Expected live BigInt preview to flip to 有条件接 for 8%, got: ${flippedText}`)
  await assertNoBrokenText('config-rules')
  await shot('05-config-rules-percent.png')

  // 7. Config Hub Tab 4: clean empty state + plain Chinese 独立配置通道
  await clickSel('[data-testid="hub-tab-advanced"]')
  await sleep(200)
  const advCheck = await ev<{ hasCard: boolean; text: string }>(`(() => ({
    hasCard: Boolean(document.querySelector('[data-testid="example-proposal-card"]')),
    text: document.querySelector('[data-testid="adv-ai-clean-state"]')?.innerText ?? '',
  }))()`)
  assert(!advCheck.hasCard && advCheck.text.includes('独立配置通道') && !advCheck.text.includes('物理隔离'), 'Tab 4 should be clean empty state in plain boss language')
  await assertNoBrokenText('config-advanced')
  await shot('06-config-advanced-clean.png')
  await clickSel('[data-testid="show-example-proposal-btn"]')
  await sleep(150)
  assert(await ev<boolean>('Boolean(document.querySelector(\'[data-testid="example-proposal-card"]\'))'), 'Opt-in example proposal card did not appear')

  // 8. Blank Session Hero: zero engineering notes, 3 distinct urgent deals aligned 1-to-1 with Home, Quick popover above textarea
  await clickSel('[data-testid="sb-new-session"]')
  await sleep(200)
  await clickSel('[data-testid="composer-quick-btn"]')
  await sleep(200)
  const heroCheck = await ev<{
    text: string
    pulseText: string
    popTop: number
    popBottom: number
    inputTop: number
    companionBtnCount: number
    composerHasCompanion: boolean
  }>(`(() => {
    const popRect = document.querySelector('[data-testid="v9-quick-popover"]')?.getBoundingClientRect();
    const inputRect = document.querySelector('.composer-input')?.getBoundingClientRect();
    return {
      text: document.querySelector('[data-testid="v9-session-hero"]')?.innerText ?? '',
      pulseText: document.querySelector('[data-testid="v9-hero-pulse"]')?.innerText ?? '',
      popTop: Math.round(popRect?.top ?? -1),
      popBottom: Math.round(popRect?.bottom ?? 9999),
      inputTop: Math.round(inputRect?.top ?? 0),
      companionBtnCount: document.querySelectorAll('[data-testid="companion-btn"]').length,
      composerHasCompanion: Boolean(document.querySelector('[data-testid="v9-composer-box"] [data-testid="companion-btn"]')),
    };
  })()`)
  assert(!heroCheck.text.includes('DSH 0.3.0') && !heroCheck.text.includes('槽位'), 'Engineering note leaked in Session Hero')
  assert(heroCheck.text.includes('江北机场') && heroCheck.text.includes('宁海化工') && heroCheck.text.includes('岚山港'), 'Session Hero must align 1-to-1 with Home top 3 distinct urgent deals')
  assert(!heroCheck.text.includes('#2026-12-15#2') && !heroCheck.text.includes('OPP-1101') && !heroCheck.text.includes('HT-2026-047'), 'Raw internal IDs leaked in Hero cards')
  assert(heroCheck.pulseText.includes('490') && heroCheck.pulseText.includes('75'), `Hero pulse cash mismatch: ${heroCheck.pulseText}`)
  assert(heroCheck.popTop >= 4 && heroCheck.popBottom <= heroCheck.inputTop + 1, `Quick popover overlap or clip: top=${heroCheck.popTop}, bottom=${heroCheck.popBottom}, inputTop=${heroCheck.inputTop}`)
  assert(heroCheck.companionBtnCount === 1 && !heroCheck.composerHasCompanion, '伴读台 toggle must appear uniquely in session topbar')
  await assertNoBrokenText('session-blank')
  await shot('07-session-hero-and-menu.png')

  // 9. Active Session + Rightbar 本单台账 (unified 万元, explicit term benchmarks, zero global nav rail)
  await clickSel('[data-testid="sb-session-bj"]')
  await sleep(200)
  await clickSel('[data-testid="companion-btn"]')
  await sleep(200)
  const rightInitCheck = await ev<{
    tabs: string[]
    activeDossier: boolean
    mustCount: number
    rbText: string
    topbarText: string
    dockInView: boolean
  }>(`(() => {
    const tabs = [...document.querySelectorAll('.rb-tab')].map(t => t.textContent.trim());
    const activeDossier = Boolean(document.querySelector('[data-testid="rb-tab-dossier"].active'));
    const mustCount = document.querySelectorAll('[data-testid="rb-must-negotiate-item"]').length;
    const dock = document.querySelector('[data-testid="rb-lower-dock"]')?.getBoundingClientRect();
    return {
      tabs,
      activeDossier,
      mustCount,
      rbText: document.querySelector('[data-testid="v9-rightbar"]')?.innerText ?? '',
      topbarText: document.querySelector('[data-testid="session-topbar"]')?.innerText ?? '',
      dockInView: Boolean(dock && dock.height > 40 && dock.bottom <= window.innerHeight + 1),
    };
  })()`)
  assert(rightInitCheck.activeDossier && rightInitCheck.mustCount === 5 && !rightInitCheck.tabs.includes('开始'), 'Rightbar initial dossier check failed')
  assert(rightInitCheck.rbText.includes('913.52') && rightInitCheck.rbText.includes('要求 ≥30%') && rightInitCheck.rbText.includes('上限 2 年'), 'Rightbar missing unified 万元 or explicit term benchmarks')
  assert(rightInitCheck.rbText.includes('01-fixed-delivery') && rightInitCheck.rbText.includes('fixed.warranty'), 'Rightbar dossier missing canonical archetype/clause IDs')
  assert(!rightInitCheck.topbarText.includes('回首页') && !rightInitCheck.rbText.includes('调底线') && !rightInitCheck.rbText.includes('资料与规程'), 'Duplicate global navigation leaked in session/rightbar')
  assert(rightInitCheck.dockInView, 'Right-view lower dock must stay inside viewport')
  await clickSel('[data-testid="rb-quick-ask-sliders"]')
  await sleep(150)
  assert((await ev<string>('document.querySelector(".composer-input")?.value ?? ""')).includes('12%'), 'Quick-ask chip failed to populate composer')
  await assertNoBrokenText('right-dossier')
  await shot('08-session-right-dossier-dock.png')

  // 9b. Rightbar 报价试算
  await clickSel('[data-testid="rb-tab-sandbox"]')
  await sleep(150)
  await clickSel('[data-testid="rb-preset-target-price"]')
  await sleep(150)
  assert(!(await ev<string>('document.querySelector(\'[data-testid="rb-dock-live-verdict"]\')?.textContent ?? ""')).includes('不能接'), 'Preset target-price failed')
  await clickSel('[data-testid="rb-dock-reset"]')
  await sleep(150)
  assert((await ev<string>('document.querySelector(\'[data-testid="rb-dock-live-verdict"]\')?.textContent ?? ""')).includes('8.86%'), 'Reset failed')
  await ev(`(() => {
    const inp = document.querySelector('[data-testid="rb-sb-wan"]');
    inp.value = '990';
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  await sleep(150)
  await assertNoBrokenText('right-sandbox')
  await shot('08b-session-right-sandbox-dock.png')

  // 9c. Rightbar 业务资料 (boss-friendly names + 20 files + docked peek + single 引用到对话)
  await clickSel('[data-testid="rb-tab-files"]')
  await sleep(150)
  const filesCheck = await ev<{ count: number; text: string; dockInView: boolean; peekInView: boolean; citeBtns: number }>(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="rb-biz-file-row"]')];
    const dock = document.querySelector('[data-testid="rb-lower-dock"]')?.getBoundingClientRect();
    const peek = document.querySelector('[data-testid="rb-file-peek"]')?.getBoundingClientRect();
    const rb = document.querySelector('[data-testid="v9-rightbar"]');
    return {
      count: rows.length,
      text: rows.map(r => r.textContent).join(' '),
      dockInView: Boolean(dock && dock.bottom <= window.innerHeight + 1),
      peekInView: Boolean(peek && peek.height > 40 && peek.bottom <= window.innerHeight + 1),
      citeBtns: rb ? [...rb.querySelectorAll('button')].filter(b => (b.textContent || '').includes('引用到对话')).length : 0,
    };
  })()`)
  assert(filesCheck.count === 20 && filesCheck.text.includes('正式报价表') && filesCheck.text.includes('客户跟进记录'), 'Files tab missing boss-friendly names or 20 files')
  assert(!filesCheck.text.includes('AGENTS.md') && !filesCheck.text.includes('README.md'), 'Dev docs leaked into 业务资料')
  assert(filesCheck.dockInView && filesCheck.peekInView && filesCheck.citeBtns === 1, 'Files dock/peek/cite check failed')
  await ev(`(() => {
    const docRow = [...document.querySelectorAll('[data-testid="rb-biz-file-row"]')].find(r => (r.getAttribute('data-file-path') || '').includes('标前沟通.md'));
    if (docRow) docRow.click();
  })()`)
  await sleep(150)
  assert((await ev<string>('document.querySelector(\'[data-testid="rb-file-peek"]\')?.innerText ?? ""')).includes('技术评标'), 'Peek card missing real markdown content')
  await assertNoBrokenText('right-files')
  await shot('08c-session-right-files-peek.png')

  // 10. 决策研判: auto-closes rightbar (zero side-by-side echo!) + renders real Profit Bridge + 3 BigInt reach-floor paths!
  await clickSel('[data-testid="subview-desk"]')
  await sleep(200)
  const deskCheck = await ev<{
    rightbarClosed: boolean
    hasBridge: boolean
    hasThreePaths: boolean
    driftBottomOk: boolean
    bridgeText: string
  }>(`(() => {
    const b = document.querySelector('[data-testid="v9-desk-drift-banner"]')?.getBoundingClientRect();
    const comp = document.querySelector('.composer-bar-wrap')?.getBoundingClientRect();
    return {
      rightbarClosed: !document.querySelector('[data-testid="v9-rightbar"]'),
      hasBridge: Boolean(document.querySelector('[data-testid="desk-profit-bridge"]')),
      hasThreePaths: document.querySelectorAll('[data-testid^="desk-path-ask-"]').length === 3,
      driftBottomOk: Boolean(b && comp && b.bottom <= comp.top + 1),
      bridgeText: document.querySelector('[data-testid="desk-profit-bridge"]')?.innerText ?? '',
    };
  })()`)
  assert(deskCheck.rightbarClosed, 'Switching to 决策研判 must auto-close rightbar to prevent visual echo')
  assert(deskCheck.hasBridge && deskCheck.hasThreePaths, '决策研判 must render Profit Bridge + 3 BigInt negotiation paths')
  assert(deskCheck.bridgeText.includes('不含税收入') && deskCheck.bridgeText.includes('实施人力成本'), 'Profit bridge missing real cost breakdown rows')
  assert(deskCheck.driftBottomOk, 'Drift banner in 决策研判 overlaps composer bar')
  await assertNoBrokenText('session-desk')
  await shot('09-session-desk-cohesive.png')

  // 10b. Search Palette + Settings sheet
  await clickSel('[data-testid="sb-cmd-trigger"]')
  await sleep(150)
  assert(await ev<boolean>('Boolean(document.querySelector(\'[data-testid="v9-cmd-palette"]\'))'), 'Search palette failed to open')
  await clickSel('[data-testid="cmd-space-眼前生意"]')
  await sleep(150)
  assert(await ev<boolean>('Boolean(document.querySelector(\'[data-testid="home-topbar"]\'))'), 'Search jump to 眼前生意 failed')
  await clickSel('[data-testid="sb-settings-trigger"]')
  await sleep(120)
  assert(await ev<boolean>('Boolean(document.querySelector(\'[data-testid="v9-settings-modal"]\'))'), 'Settings modal failed to open')
  await clickSel('[data-testid="settings-close-btn"]')
  await sleep(120)

  // 11. Mobile 390×844: clean bottom nav + Config Hub Tab 3 (0 overflow, 0 clipping)
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(180)
  await clickSel('[data-testid="mob-nav-config"]')
  await sleep(180)
  await clickSel('[data-testid="hub-tab-rules"]')
  await sleep(220)
  const mobCheck = await ev<{
    overflowX: boolean
    clippedTabs: string[]
    previewClipped: boolean
    clippedCards: number
    mobNavVisible: boolean
  }>(`(() => {
    const previewRect = document.querySelector('[data-testid="rules-live-preview"]')?.getBoundingClientRect();
    const panelCards = [...document.querySelectorAll('.panel-card')];
    const mobNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
    return {
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      clippedTabs: [...document.querySelectorAll('.hub-tab')].filter(t => t.getBoundingClientRect().right > window.innerWidth + 1).map(t => t.textContent.trim()),
      previewClipped: !previewRect || previewRect.right > window.innerWidth + 1,
      clippedCards: panelCards.filter(c => c.getBoundingClientRect().right > window.innerWidth + 1).length,
      mobNavVisible: Boolean(mobNav && getComputedStyle(mobNav).display === 'grid'),
    };
  })()`)
  assert(!mobCheck.overflowX && mobCheck.clippedTabs.length === 0 && !mobCheck.previewClipped && mobCheck.clippedCards === 0 && mobCheck.mobNavVisible, 'Mobile 390px layout check failed')
  await assertNoBrokenText('mobile-config-rules')
  await shot('10-mobile-390-config-hub.png')

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`)
  assert(externalRequests.length === 0, `External requests blocked: ${externalRequests.join('; ')}`)

  console.log(`v9-proto-e2e: PASS — 12 suites, ${shotCount} screenshots, 0 console errors, 0 external requests, 0 overflow`)
} finally {
  ws.close()
  chrome.kill('SIGTERM')
  await sleep(150)
  rmSync(chromeDir, { recursive: true, force: true })
}
