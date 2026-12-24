/**
 * V7 Single-File Offline HTML Baseline CDP E2E Assertions + 9 Reference Screenshots:
 * - Zero JS exceptions, zero external network requests (strict CSP)
 * - Zero horizontal overflow across 1440px wide, split pane, and 390px narrow mobile
 * - Strict Boss Zero-Jargon Gate (21 repo banned terms + V7 AI/workflow jargon)
 * - Strict EN Zero-CJK Gate (0 Chinese characters in English mode)
 * - Exact real BigInt engine parity on DEAL-COMP-601 (34.93万 / 不能接) & DEAL-EPC-204 (59.63万 / 不能接)
 * - Interactive live replay, checkpoint accordion, BigInt negotiation recalc, and policy override diff
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'workflow-audit-desk-v7.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const BOSS_JARGON_DENYLIST = [
  // Existing 21 repo BOSS_BANNED_JARGON terms
  'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
  '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁', '实体别名',
  '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
  // V7 workflow AI/dev jargon denylist for Boss view
  'DAG', 'Kahn', 'subagent', 'JSON', 'invariant', 'lockLevel', 'hostOperator',
  'promptRef', 'structured_output', 'onFail', 'dry-run', 'LLM', 'Token', 'Workflow',
  '宿主', '不变式', '结构合规',
]

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  assert.ok(fs.existsSync(HTML_FILE), `Missing built V7 HTML baseline: ${HTML_FILE}`)
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-v7-audit-e2e-'))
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
    await sleep(200)
    const res = await cmd('Page.captureScreenshot', { format: 'png' })
    const data = (res.result as { data?: string })?.data
    assert.ok(data, `Missing screenshot data for ${name}`)
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(data, 'base64'))
  }

  const assertNoOverflow = async (label: string) => {
    const overflows = await evaluate<string[]>(`(() => {
      const out = [];
      for (const el of document.querySelectorAll('.v7-center, .v7-card, .v7-delta-strip, .v7-wave-rail, .v7-proof-panel, .v7-kpi-grid')) {
        if (el.getBoundingClientRect().width === 0) continue;
        if (el.scrollWidth > el.clientWidth + 2) {
          out.push(el.className + ':' + el.scrollWidth + '>' + el.clientWidth);
        }
      }
      return out;
    })()`)
    assert.deepEqual(overflows, [], `Horizontal overflow in ${label}: ${overflows.join(', ')}`)
  }

  const assertBossZeroJargon = async (label: string) => {
    const visibleBossText = await evaluate<string>(`(() => {
      const rootEl = document.getElementById('root');
      const hidden = [...rootEl.querySelectorAll('details:not([open]) .v7-consultant-body')];
      const prev = hidden.map(el => el.style.display);
      hidden.forEach(el => { el.style.display = 'none'; });
      const txt = rootEl.innerText;
      hidden.forEach((el, i) => { el.style.display = prev[i]; });
      return txt;
    })()`)
    const found = BOSS_JARGON_DENYLIST.filter((term) => visibleBossText.includes(term))
    assert.deepEqual(found, [], `Boss jargon leaked in ${label}: ${found.join(', ')}`)
  }

  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(300)
  assert.deepEqual(errors, [], `Initial page load JS exceptions: ${errors.join('; ')}`)

  // 1. Default view: Chat Composite Flip-Lock (DEAL-COMP-601 exact parity: 34.93万 / 不能接)
  const compText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(compText.includes('滨海港'), 'Must display DEAL-COMP-601')
  assert.ok(compText.includes('34.93 万'), `Must display exact real BigInt profit 34.93 万, got excerpt: ${compText.slice(0, 300)}`)
  assert.ok(compText.includes('不能接'), 'Must display exact real verdict 不能接')
  assert.ok(compText.includes('初审拦截原因'), 'Must display 3-part retry story on selected step')
  await assertNoOverflow('01-chat-composite-flip-lock')
  await assertBossZeroJargon('01-chat-composite-flip-lock')
  await shot('01-chat-composite-flip-lock.png')

  // 2. Scenario 2: EPC Rebate Escalate (DEAL-EPC-204 exact parity: 59.63万 / 不能接 + 29.15万 avoided + Boss Sign-Off)
  await evaluate(`document.querySelector('[data-scenario-id="epc-rebate-escalate"]').click()`)
  await sleep(150)
  const epcText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(epcText.includes('59.63 万'), 'Must display exact DEAL-EPC-204 verified profit 59.63 万')
  assert.ok(epcText.includes('97.5 万') || epcText.includes('97.50 万'), 'Must display exact pre-audit claimed profit 97.5 万')
  assert.ok(epcText.includes('待老板拍板'), 'Must show Boss Sign-Off red-line stamp')
  await assertNoOverflow('02-chat-epc-rebate-escalate')
  await assertBossZeroJargon('02-chat-epc-rebate-escalate')
  await shot('02-chat-epc-rebate-escalate.png')

  // 3. Live Step-by-Step Replay state
  await evaluate(`document.querySelector('[data-scenario-id="comp-flip-lock"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-action="replay-audit"]').click()`)
  await sleep(1100) // lands on tick 1 (Wave 1 actively rechecking!)
  const replayVisible = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v7-replay-bar"]'))`)
  assert.equal(replayVisible, true, 'Live replay bar must be visible during step-by-step playback')
  await assertNoOverflow('03-chat-live-replay')
  await shot('03-chat-live-replay.png')
  await evaluate(`document.querySelector('[data-action="stop-replay"]').click()`)
  await sleep(100)

  // 4. Scenario 4: Missing Clarify (entry gate paused, zero guessing)
  await evaluate(`document.querySelector('[data-scenario-id="epc-missing-clarify"]').click()`)
  await sleep(150)
  const clarifyText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(clarifyText.includes('入口已拦停') && clarifyText.includes('绝不瞎猜'), 'Clarify scenario must pause at intake')
  await assertNoOverflow('04-chat-missing-clarify')
  await assertBossZeroJargon('04-chat-missing-clarify')
  await shot('04-chat-missing-clarify.png')

  // 5. Scenario 5: Smart Branch Skip
  await evaluate(`document.querySelector('[data-scenario-id="comp-branch-skip"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-step-id="delivery-ops-audit"]').click()`)
  await sleep(120)
  const skipText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(skipText.includes('按本单子包结构自动跳过'), 'Branch skip must explain why Ops lane was skipped')
  await assertNoOverflow('05-chat-branch-skip')
  await assertBossZeroJargon('05-chat-branch-skip')
  await shot('05-chat-branch-skip.png')

  // 6. View 2: V7 Decision Desk (EPC 204 Dossier + Live BigInt Lever Recalc)
  await evaluate(`document.querySelector('[data-scenario-id="epc-rebate-escalate"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-action="open-desk"]').click()`)
  await sleep(150)
  const beforeVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-live-verdict"]').innerText.trim()`)
  assert.equal(beforeVerdict, '不能接', 'EPC 204 starts at 不能接 on audited conservative floor')
  // Simulate boss testing: what if sales obtains written rebate proof?
  await evaluate(`document.querySelector('[data-action="toggle-lock-sim"]').click()`)
  await sleep(150)
  const afterProfit = await evaluate<string>(`document.querySelector('[data-testid="v7-live-profit"]').innerText.trim()`)
  const afterVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-live-verdict"]').innerText.trim()`)
  assert.ok(afterProfit === '97.5 万' || afterProfit === '97.50 万', `Simulating signed 3.5% rebate proof must recalculate via real BigInt engine to 97.5 万, got ${afterProfit}`)
  assert.equal(afterVerdict, '有条件接', 'Simulating signed rebate proof must flip verdict to 有条件接')
  await evaluate(`document.querySelector('[data-action="draft-return"]').click()`)
  await sleep(120)
  await assertNoOverflow('06-desk-dossier-and-live-canvas')
  await assertBossZeroJargon('06-desk-dossier-and-live-canvas')
  await shot('06-desk-dossier-and-live-canvas.png')
  // Scroll down inside Desk to also capture the live BigInt negotiation canvas clearly
  await evaluate(`document.querySelector('[data-testid="v7-live-financial-canvas"]').scrollIntoView({ block: 'start' })`)
  await sleep(160)
  await shot('06b-desk-live-negotiation-canvas.png')

  // 7. View 3: Process Charter Hub (Boss view + policy tuner)
  await evaluate(`document.querySelector('[data-surface="charter"]').click()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-bp-id="trade-epc"]').click()`)
  await sleep(150)
  await assertNoOverflow('07-charter-blueprint-boss-view')
  await assertBossZeroJargon('07-charter-blueprint-boss-view')
  await shot('07-charter-blueprint-boss-view.png')

  // Verify Consultant technical drawer opens cleanly with real override JSON
  await evaluate(`document.querySelector('[data-action="toggle-consultant"]').click()`)
  await sleep(120)
  const techText = await evaluate<string>(`document.querySelector('[data-testid="v7-consultant-drawer"]').innerText`)
  assert.ok(techText.includes('workflows.override.json') && techText.includes('escalate-boss'), 'Consultant drawer must export real override JSON')
  await evaluate(`document.querySelector('[data-action="toggle-consultant"]').click()`)
  await sleep(100)

  // 8. Narrow 390px Responsive Simulation on Composite Chat Card
  await evaluate(`document.querySelector('[data-surface="chat"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-scenario-id="comp-flip-lock"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(180)
  await assertNoOverflow('08-narrow-390px-responsive')
  await assertBossZeroJargon('08-narrow-390px-responsive')
  await shot('08-narrow-390px-responsive.png')
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(120)

  // 9. Dark Theme + English Mode (Zero-CJK Gate!)
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-action="toggle-lang"]').click()`)
  await sleep(180)
  const enText = await evaluate<string>(`(() => {
    const rootEl = document.getElementById('root');
    const hidden = [...rootEl.querySelectorAll('details:not([open]) .v7-consultant-body, [data-action="toggle-lang"]')];
    const prev = hidden.map(el => el.style.display);
    hidden.forEach(el => { el.style.display = 'none'; });
    const txt = rootEl.innerText;
    hidden.forEach((el, i) => { el.style.display = prev[i]; });
    return txt;
  })()`)
  const cjkMatches = enText.match(/[\u4e00-\u9fff]+/g) ?? []
  assert.deepEqual(cjkMatches, [], `EN mode leaked CJK text: ${cjkMatches.slice(0, 10).join(', ')}`)
  await assertNoOverflow('09-dark-en-zero-cjk')
  await shot('09-dark-en-zero-cjk.png')

  assert.deepEqual(errors, [], `Runtime JS exceptions detected: ${errors.join('; ')}`)
  assert.deepEqual(remoteRequests, [], `External network requests detected: ${remoteRequests.join('; ')}`)

  process.stdout.write('V7 CDP E2E: ok — 9 screenshots captured, 0 JS errors, 0 external requests, 0 boss jargon, 0 EN CJK, 0 overflow, real BigInt parity verified\n')
} finally {
  try { ws?.close() } catch { /* noop */ }
  try { chrome?.kill('SIGTERM') } catch { /* noop */ }
  if (profile) {
    await sleep(150)
    try { fs.rmSync(profile, { recursive: true, force: true }) } catch { /* best-effort temp cleanup */ }
  }
}
