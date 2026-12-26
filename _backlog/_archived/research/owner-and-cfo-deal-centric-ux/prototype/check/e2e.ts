/**
 * V8 Offline HTML Baseline CDP E2E Assertions + Reference Screenshots:
 * - Zero JS exceptions, zero external network requests, zero horizontal overflow (1440px & 390px)
 * - L0 zero banned jargon (no 本周三问 / 周报节奏 / 规则与血缘 / W51 / 高置信在途 / L1 滞后 / JSON / Schema / 规程工作室)
 * - Verifies all 4 lifecycle buckets (14 real deals, 江北机场 unified as 1 deal, 过去已结 collapsed by default)
 * - Verifies L0 -> L1 slide-over + real verified original evidence expansion
 * - Verifies L1 -> L2 CFO Sandbox live BigInt recalculation + historical stress alert
 * - Verifies L1 -> L2 Structured 4-gate audit, Exploration checklist, Collections detail
 * - Verifies L3 corner settings live floor-margin propagation back to L0
 * - Verifies Day 0 zero-table cold start live card creation
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'owner-deal-desk-v8.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const L0_JARGON_DENYLIST = [
  '本周三问',
  '本周晨报',
  '周报节奏',
  '规则与血缘',
  'W51',
  '高置信在途',
  'L1 原始资料',
  '多角色联审会签',
  '规程工作室',
  'BigInt',
  'JSON',
  'Schema',
  'MCP',
  'CLI',
  'CRM',
]

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  assert.ok(fs.existsSync(HTML_FILE), `Missing built V8 HTML baseline: ${HTML_FILE}`)
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-v8-ux-e2e-'))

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
    setTimeout(() => reject(new Error('Chrome startup timed out')), 10_000)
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
    await sleep(180)
    const res = await cmd('Page.captureScreenshot', { format: 'png' })
    const data = (res.result as { data?: string })?.data
    assert.ok(data, `Missing screenshot data for ${name}`)
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(data, 'base64'))
  }

  await cmd('Page.enable')
  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 2, mobile: false })

  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(600)

  // 1. L0 Board checks
  const l0Text = await evaluate<string>('document.body.innerText')
  for (const banned of L0_JARGON_DENYLIST) {
    assert.ok(!l0Text.includes(banned), `L0 contains banned jargon: ${banned}`)
  }
  assert.ok(l0Text.includes('江北机场智慧运维一期'), 'L0 missing unified 江北机场 deal')
  assert.ok(l0Text.includes('宁海化工安全培训平台'), 'L0 missing active contract 宁海化工')
  assert.ok(l0Text.includes('海川新材智能工厂'), 'L0 missing exploring deal 海川新材')
  assert.ok(l0Text.includes('过去已结（4 单）'), 'L0 past deals should be collapsed by default')
  assert.ok(l0Text.includes('另有 ¥840万 已签合同未登回款排期'), 'L0 cash pulse must reconcile unscheduled ¥840万 contracts')
  assert.ok(l0Text.includes('青禾食品产线数字化一期（新中标增补）'), 'Duplicate 青禾 deal name should be disambiguated')

  const jbCount = await evaluate<number>(
    `document.querySelectorAll('.deal-card[data-open-deal="OPP-1101"]').length`,
  )
  assert.equal(jbCount, 1, '江北机场 should appear exactly once as unified deal card')
  assert.ok(l0Text.includes('眼下 10 单在跑，先盯 2 件事'), 'Calm 1-sentence executive brief missing')
  const microBars = await evaluate<number>(`document.querySelectorAll('.micro-bar').length`)
  assert.ok(microBars >= 3, 'Micro-visual progress/margin bars missing on L0 cards')

  const overflow1440 = await evaluate<boolean>('document.documentElement.scrollWidth > window.innerWidth')
  assert.equal(overflow1440, false, 'Horizontal overflow at 1440px')
  await shot('v8-01-l0-board-light.png')

  // 1a. Expand cash inflow timeline right inside L0 cash pulse
  await evaluate(`document.querySelector('[data-toggle-timeline="1"]').click()`)
  await sleep(160)
  const tlSlots = await evaluate<number>(`document.querySelectorAll('.tl-slot').length`)
  assert.equal(tlSlots, 4, 'Cash inflow timeline should display 4 chronological slots')
  await shot('v8-10-cash-timeline.png')
  await evaluate(`document.querySelector('[data-toggle-timeline="1"]').click()`)
  await sleep(120)

  // 1b. Switch to 4-column Kanban view and verify all 4 lifecycle columns render without overflow
  await evaluate(`document.querySelector('[data-view-mode="kanban"]').click()`)
  await sleep(180)
  const kanbanCols = await evaluate<number>(`document.querySelectorAll('.kanban-col').length`)
  assert.equal(kanbanCols, 4, 'Kanban view should render 4 lifecycle columns')
  const overflowKanban = await evaluate<boolean>('document.documentElement.scrollWidth > window.innerWidth')
  assert.equal(overflowKanban, false, 'Kanban horizontal overflow at 1440px')
  await shot('v8-08-l0-kanban.png')
  await evaluate(`document.querySelector('[data-view-mode="list"]').click()`)
  await sleep(150)

  // 2. Expand past deals
  await evaluate(`document.querySelector('[data-toggle-past="1"]').click()`)
  await sleep(150)
  const withPastText = await evaluate<string>('document.body.innerText')
  assert.ok(withPastText.includes('HJ-2025-03'), 'Past project HJ-2025-03 should appear when expanded')

  // 3. L0 -> L1 slide-over for 江北机场 + open original evidence
  await evaluate(`document.querySelector('.deal-card[data-open-deal="OPP-1101"]').click()`)
  await sleep(200)
  const l1Text = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(l1Text.includes('本单简明账'), 'L1 breadcrumb missing')
  assert.ok(l1Text.includes('拉滑杆细算谈价'), 'L1 -> L2 pull button missing')
  assert.ok(l1Text.includes('已核对原文'), 'Verified original evidence missing')
  assert.ok(!l1Text.includes('Pipeline'), 'English jargon Pipeline leaked into L1')
  assert.ok(!l1Text.includes('合在一起看了'), 'Developer-centric copy should be removed from L1')
  const firstActiveId = await evaluate<string>(`document.querySelector('[data-group="active"] .deal-card')?.getAttribute('data-open-deal') || ''`)
  assert.equal(firstActiveId, 'HT-2026-047', 'Overdue deal 宁海化工 should sort first in active group')
  // Test multi-turn inline Deputy Q&A chips inside L1!
  await evaluate(`document.querySelectorAll('[data-deal-ask-chip]')[0].click()`)
  await sleep(120)
  await evaluate(`document.querySelectorAll('[data-deal-ask-chip]')[1].click()`)
  await sleep(150)
  const replyCount = await evaluate<number>(`document.querySelectorAll('[data-deal-reply]').length`)
  assert.equal(replyCount, 2, 'Multi-turn L1 Deputy Q&A should preserve both replies')
  const replyText = await evaluate<string>(`document.querySelector('.reply-thread')?.innerText || ''`)
  assert.ok(replyText.includes('1000 天') && replyText.includes('35%'), 'Both live computed replies should be visible')
  await evaluate(`const btn = document.querySelector('[data-toggle-ev]'); if (btn) btn.click()`)
  await sleep(150)
  await shot('v8-02-l1-deal-brief.png')

  // 4. L1 -> L2-A CFO Sandbox (dual ruler + portfolio cash alert + one-page battle card)
  await evaluate(`document.querySelector('[data-enter-l2="sandbox"]').click()`)
  await sleep(200)
  const l2Before = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(l2Before.includes('老账泼冷水提醒'), 'Historical stress warning missing in L2 sandbox')
  assert.ok(l2Before.includes('叠加全盘资金水位提醒'), 'Portfolio cash alert missing in L2 sandbox')
  assert.ok(l2Before.includes('毛利标尺'), 'Dual margin ruler missing in L2 sandbox')
  assert.ok(l2Before.includes('必须和客户谈下来的条款'), 'Must-negotiate clauses missing')
  const emptyClauseTitles = await evaluate<number>(
    `Array.from(document.querySelectorAll('.drawer-panel .gate-title')).filter((el) => !el.textContent.trim()).length`,
  )
  assert.equal(emptyClauseTitles, 0, 'Must-negotiate clause card has empty title')
  await evaluate(`document.querySelector('[data-toggle-battle="1"]').click()`)
  await sleep(160)
  const battleText = await evaluate<string>(`document.querySelector('[data-battle-card]')?.innerText || ''`)
  assert.ok(battleText.includes('开场锚定价') && battleText.includes('坚决不签底线'), 'One-page battle card missing key lines')
  await shot('v8-03-l2-cfo-sandbox.png')

  // Test poker-flip next deal inside drawer
  await evaluate(`document.querySelector('[data-step-deal]').click()`)
  await sleep(150)
  const steppedTitle = await evaluate<string>(`document.querySelector('.drawer-title')?.innerText || ''`)
  assert.ok(steppedTitle && steppedTitle !== '江北机场智慧运维一期', 'Drawer poker-flip should advance to next deal')
  await evaluate(`document.querySelector('[data-step-deal]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-enter-l2="sandbox"]').click()`)
  await sleep(150)

  // Click cut6 preset and verify live BigInt recalculation flips verdict to 不能接
  await evaluate(`document.querySelector('[data-sb-preset="cut6"]').click()`)
  await sleep(150)
  const l2Cut = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(l2Cut.includes('实时试算结论：不能接'), 'Cutting 6% should flip live verdict to 不能接 via real quote-core')

  // 5. Switch to L2-B Structured 4-Gate Audit + interactive owner decision toggle
  await evaluate(`document.querySelector('[data-enter-l2="audit"]').click()`)
  await sleep(150)
  const l2Audit = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(l2Audit.includes('签前四关拍板台'), 'L2-B 4-gate interactive audit missing')
  await evaluate(`document.querySelector('[data-gate-idx="0"][data-gate-val="override"]').click()`)
  await sleep(120)
  const l2AuditOverride = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(l2AuditOverride.includes('老板特批'), 'Interactive gate override decision did not update')
  await evaluate(`document.querySelector('[data-copy-note]').click()`)
  await sleep(150)
  await shot('v8-04-l2-audit-gates.png')

  // 5b. Verify non-quote negotiating deal (北岸医院) now has Estimated Rough Sandbox!
  await evaluate(`document.querySelector('[data-close-drawer="1"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('.deal-card[data-open-deal="OPP-1104"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-enter-l2="sandbox"]').click()`)
  await sleep(150)
  const estSandboxText = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(estSandboxText.includes('粗算估算模式'), 'Non-quote negotiating deal should offer estimated rough sandbox')
  await evaluate(`document.querySelector('[data-close-drawer="1"]').click()`)
  await sleep(120)

  // Open active overdue deal 宁海化工 -> L2 Collections
  await evaluate(`document.querySelector('.deal-card[data-open-deal="HT-2026-047"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-enter-l2="collections"]').click()`)
  await sleep(150)
  const colText = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(colText.includes('超期 3 天'), 'Collections overdue days mismatch')
  await shot('v8-05-l2-collections.png')
  await evaluate(`document.querySelector('[data-close-drawer="1"]').click()`)

  // 6. Exploring deal 海川新材 -> L2 Qualification checklist
  await evaluate(`document.querySelector('.deal-card[data-open-deal="OPP-1103"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-enter-l2="qualify"]').click()`)
  await sleep(150)
  const qualText = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(qualText.includes('探索摸底进度'), 'L2-C qualification checklist missing')
  await evaluate(`document.querySelector('[data-close-drawer="1"]').click()`)

  // 7. L3 Settings live rule propagation (raise floor margin to 25% -> 江北机场 flips to 低于底线 · 别接!)
  await evaluate(`document.querySelector('[data-open-settings="1"]').click()`)
  await sleep(150)
  await evaluate(`(() => {
    const el = document.querySelector('[data-rule-field="floorPct"]');
    el.value = '25';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-close-modal="1"]').click()`)
  await sleep(150)
  const afterRuleText = await evaluate<string>(`document.querySelector('.deal-card[data-open-deal="OPP-1101"]').innerText`)
  assert.ok(afterRuleText.includes('低于底线 · 别接'), 'L3 floor margin edit should immediately propagate to L0 card')

  // 8. Day 0 Zero-Table Cold Start
  await evaluate(`document.querySelector('[data-switch-scene="day0"]').click()`)
  await sleep(200)
  const day0Text = await evaluate<string>('document.body.innerText')
  assert.ok(day0Text.includes('不用先整理表格'), 'Day 0 hero missing')
  await shot('v8-06-day0-coldstart.png')

  // Click a Day 0 boss scenario -> creates deal in PURE fresh board (only 1 deal, NOT mixed with 14 demos!) & opens L1
  await evaluate(`document.querySelector('[data-day0-sample]').click()`)
  await sleep(200)
  const createdDrawer = await evaluate<string>(`document.querySelector('.drawer-panel').innerText`)
  assert.ok(createdDrawer.includes('垫资'), 'Day 0 quick triage should open L1 with prepayment risk')
  await evaluate(`document.querySelector('[data-close-drawer="1"]').click()`)
  await sleep(150)
  const freshCardCount = await evaluate<number>(`document.querySelectorAll('.deal-card').length`)
  assert.equal(freshCardCount, 1, 'Day 0 fresh board should start clean with ONLY the boss own 1 deal')
  await shot('v8-09-day0-fresh-board.png')

  // Switch back to daily board for Dark mode + Mobile 390px overflow check
  await evaluate(`document.querySelector('[data-switch-scene="daily"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-toggle-theme="1"]').click()`)
  await sleep(150)
  await shot('v8-07-l0-board-dark.png')

  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(200)
  const overflow390 = await evaluate<boolean>('document.documentElement.scrollWidth > window.innerWidth')
  assert.equal(overflow390, false, 'Horizontal overflow at 390px mobile viewport')

  assert.equal(errors.length, 0, `JS exceptions: ${errors.join('; ')}`)
  assert.equal(remoteRequests.length, 0, `Unexpected remote requests: ${remoteRequests.join('; ')}`)

  // Test immersive preview toggle hides proto-bar
  await evaluate(`document.querySelector('[data-toggle-immersive="1"]').click()`)
  await sleep(120)
  const protoBarHidden = await evaluate<boolean>(`document.querySelector('.proto-bar') === null`)
  assert.equal(protoBarHidden, true, 'Immersive mode should hide prototype bar')
  await evaluate(`document.querySelector('[data-toggle-immersive="1"]').click()`)
  await sleep(120)

  console.log('v8-e2e: ok — 0 JS errors, 0 remote requests, 0 overflow (1440/390), all V8.2 assertions passed, 10 screenshots saved')
} finally {
  try {
    ws?.close()
  } catch {}
  try {
    chrome?.kill('SIGKILL')
  } catch {}
  if (profile) {
    try {
      fs.rmSync(profile, { recursive: true, force: true })
    } catch {}
  }
}
