/**
 * V6 Single-File Offline HTML Baseline CDP E2E Assertions + 10 Reference Screenshots:
 * - Zero JS exceptions, zero external network requests, zero horizontal overflow (narrow & wide)
 * - Verifies real `quote-core.ts` parity on `BJ-2026-1201` (8.86%, 不能接)
 * - Verifies all 6 orthogonal archetypes + 1 unknown long-tail deal guarantee 100% match
 * - Verifies fluid ruler legend (zero overlap) and inline clause tags (zero vertical char wrap)
 * - Verifies interactive BigInt recalculation (OEM cut order, Composite cross-subsidy toggle, ad-hoc Chat paste + ToolView jump)
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'presentation-engine-v6.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  assert.ok(fs.existsSync(HTML_FILE), `Missing built V6 HTML baseline: ${HTML_FILE}`)
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-v6-engine-e2e-'))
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

  const assertLayoutInvariants = async (label: string) => {
    const audit = await evaluate<{
      overflows: string[]
      rulerOverlap: boolean
      narrowClauseTags: number[]
    }>(`(() => {
      const overflows = [];
      for (const el of document.querySelectorAll('.v6-center, .v6-canvas-root, .v6-card, .v6-kpi-cell, .v6-lever-item')) {
        if (el.getBoundingClientRect().width === 0) continue;
        if (el.scrollWidth > el.clientWidth + 2) {
          overflows.push(el.className + ':' + el.scrollWidth + '>' + el.clientWidth);
        }
      }
      const spans = [...document.querySelectorAll('.v6-ruler-legend > span')].map(s => s.getBoundingClientRect());
      let rulerOverlap = false;
      for (let i = 0; i < spans.length; i++) {
        for (let j = i + 1; j < spans.length; j++) {
          const a = spans[i], b = spans[j];
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
            rulerOverlap = true;
          }
        }
      }
      const narrowClauseTags = [...document.querySelectorAll('.v6-clause-tag')]
        .map(el => Math.round(el.getBoundingClientRect().width))
        .filter(w => w > 0 && w < 36);
      return { overflows, rulerOverlap, narrowClauseTags };
    })()`)
    assert.deepEqual(audit.overflows, [], `Horizontal overflow in ${label}: ${audit.overflows.join(', ')}`)
    assert.equal(audit.rulerOverlap, false, `Ruler legend overlap in ${label}`)
    assert.deepEqual(audit.narrowClauseTags, [], `Clause tag stacked vertically in ${label}`)
  }

  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(350)

  // 1. Real BJ-2026-1201 parity check (narrow dual-sidebar pane)
  const bjText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(bjText.includes('江北机场智慧运维一期'), 'Must load real BJ-2026-1201 deal')
  assert.ok(bjText.includes('8.86%'), 'Must compute exact 8.86% via real quote-core.ts')
  assert.ok(bjText.includes('不能接'), 'Must show real verdict 不能接')
  assert.ok(bjText.includes('定制交付'), 'Must route BJ-2026-1201 to 定制交付')
  await assertLayoutInvariants('01-fixed-delivery-narrow')
  await shot('01-fixed-delivery-real-bj1201.png')

  // Collapse right rail for wide canvas checks across archetypes #2..#6
  await evaluate(`document.querySelector('[data-action="toggle-right"]').click()`)
  await sleep(100)

  // 2. Trade / Back-to-Back EPC
  await evaluate(`document.querySelector('[data-deal-id="DEAL-EPC-204"]').click()`)
  await sleep(150)
  const tradeText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(tradeText.includes('设备分销 / 背靠背贸易'), 'Must match trade-epc')
  assert.ok(tradeText.includes('峰值净垫资') && tradeText.includes('敏感度热力矩阵'), 'Trade must render cashflow + sensitivity matrix')
  assert.equal(tradeText.includes('实施人天'), false, 'Trade deal must NOT show irrelevant 实施人天')
  await assertLayoutInvariants('02-trade-epc')
  await shot('02-trade-epc-cashflow-matrix.png')

  // 3. Recurring SaaS
  await evaluate(`document.querySelector('[data-deal-id="DEAL-SAAS-308"]').click()`)
  await sleep(150)
  const saasText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(saasText.includes('静态回本周期') && saasText.includes('假 3 年真 1 年'), 'SaaS must show payback ruler & renewal lock trap')
  await assertLayoutInvariants('03-recurring-saas')
  await shot('03-recurring-saas-payback.png')

  // 4. Time & Material (verify dangerWhenOn toggle is red `is-off` when trap exists!)
  await evaluate(`document.querySelector('[data-deal-id="DEAL-TM-412"]').click()`)
  await sleep(150)
  const tmText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(tmText.includes('综合人月毛利率') && tmText.includes('闲置'), 'T&M must show blended staffing margin & idle leakage')
  const otIsDanger = await evaluate<boolean>(`document.querySelector('[data-lever-id="overtimeCappedFree"]').classList.contains('is-off')`)
  assert.equal(otIsDanger, true, 'overtimeCappedFree=true trap must render danger (is-off), not green')
  await assertLayoutInvariants('04-time-material')
  await shot('04-time-material-staffing.png')

  // 5. Milestone OEM: starts as 有条件接 at 2000 units -> Cut-Order 800 units flips verdict to 不能接
  await evaluate(`document.querySelector('[data-deal-id="DEAL-OEM-509"]').click()`)
  await sleep(120)
  const oemBaseVerdict = await evaluate<string>(`document.querySelector('[data-testid="v6-verdict"]').innerText.trim()`)
  assert.equal(oemBaseVerdict, '有条件接', `OEM at 2000 units should start as 有条件接, got ${oemBaseVerdict}`)
  await evaluate(`document.querySelector('[data-preset-id="cut-order"]').click()`)
  await sleep(150)
  const oemText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(oemText.includes('800 台') && oemText.includes('不能接') && oemText.includes('盈亏平衡起订量'), 'OEM cut-order must trigger BigInt recalc to 不能接')
  await assertLayoutInvariants('05-milestone-oem')
  await shot('05-milestone-oem-cut-order.png')

  // 6. Composite Mega Deal — verify Cross-Subsidy Trap & toggle lock
  await evaluate(`document.querySelector('[data-deal-id="DEAL-COMP-601"]').click()`)
  await sleep(150)
  const compTrapText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(compTrapText.includes('交叉补贴') && compTrapText.includes('不能接'), 'Composite must flag cross-subsidy trap when O&M unlocked')
  await assertLayoutInvariants('06-composite-trap')
  await shot('06-composite-cross-subsidy-trap.png')
  // Verify toggling lock switches verdict out of 不能接
  await evaluate(`document.querySelector('[data-lever-id="omLocked"]').click()`)
  await sleep(120)
  const compLockedVerdict = await evaluate<string>(`document.querySelector('[data-testid="v6-verdict"]').innerText.trim()`)
  assert.notEqual(compLockedVerdict, '不能接', `Locking O&M subpackage should rescue verdict, got ${compLockedVerdict}`)
  await evaluate(`document.querySelector('[data-action="lever-reset"]').click()`)

  // 7. Unknown Long-Tail Deal — Guaranteed Fallback Match #6
  await evaluate(`document.querySelector('[data-action="toggle-right"]').click()`) // reopen right rail to show telemetry
  await evaluate(`document.querySelector('[data-deal-id="DEAL-TAIL-999"]').click()`)
  await sleep(150)
  const tailText = await evaluate<string>(`document.querySelector('.v6-center').innerText`)
  assert.ok(tailText.includes('第6类保底命中 (100% Match)'), 'Unknown long-tail deal must trigger Guaranteed Fallback Match')
  assert.ok(tailText.includes('待核实'), 'Sparse long-tail deal must show 待核实 instead of fake 0')
  await assertLayoutInvariants('07-longtail-fallback')
  await shot('07-longtail-guaranteed-fallback.png')

  // 8. Chat ToolView surface — paste unknown ad-hoc deal, run deals_analyze_deal, verify Guaranteed Match + jump button
  await evaluate(`document.querySelector('[data-surface="chat"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="v6-run-paste-btn"]').click()`)
  await sleep(180)
  const chatText = await evaluate<string>(`document.querySelector('[data-testid="v6-chat-surface"]').innerText`)
  assert.ok(chatText.includes('deals_analyze_deal') && chatText.includes('在「决策研判」展开完整沙盒'), 'Chat surface must render ToolView with Desk jump CTA')
  assert.ok(chatText.includes('第6类保底命中'), 'Ad-hoc livestream deal must hit Guaranteed Fallback #6')
  await shot('08-chat-toolview-adhoc-paste.png')

  // Verify 1-click jump from ToolView into Decision Desk
  await evaluate(`document.querySelector('[data-action="jump-to-desk"]').click()`)
  await sleep(120)
  const jumpedTitle = await evaluate<string>(`document.querySelector('.v6-deal-title').innerText`)
  assert.ok(jumpedTitle.includes('新形态长尾单'), `Expected jump to ad-hoc deal in Desk, got: ${jumpedTitle}`)

  // 9. Dark Theme + Side-by-Side Comparison surface
  await evaluate(`document.querySelector('[data-deal-id="BJ-2026-1201"]').click()`)
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-surface="compare"]').click()`)
  await sleep(180)
  await assertLayoutInvariants('09-compare-dark')
  await shot('09-compare-sidebar-dark.png')

  // 10. Spec Inspector + Blueprint Export modal (back to light Desk)
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-surface="desk"]').click()`)
  await evaluate(`document.querySelector('[data-action="open-spec-modal"]').click()`)
  await sleep(180)
  const modalText = await evaluate<string>(`document.querySelector('[data-testid="v6-spec-modal"]').innerText`)
  assert.ok(modalText.includes('✓ 通过 (8 积木白名单)') && modalText.includes('dealArchetypes'), 'Spec modal must show whitelist pass + read-only blueprint snippet')
  await shot('10-spec-inspector-and-blueprint.png')

  assert.deepEqual(errors, [], `JS exceptions found: ${errors.join(' | ')}`)
  assert.deepEqual(remoteRequests, [], `Unexpected external requests: ${remoteRequests.join(' | ')}`)
  console.log('v6-e2e: ok — 0 JS exceptions, 0 external requests, 7 deals (6 archetypes + guaranteed fallback) verified, 10 screenshots written to prototype/screenshots/')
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
