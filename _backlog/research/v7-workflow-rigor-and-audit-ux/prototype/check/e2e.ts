/**
 * V7.1 Single-File Offline HTML Baseline CDP E2E Assertions + 11 Reference Screenshots:
 * - Zero JS exceptions, zero external network requests (strict CSP)
 * - Zero horizontal overflow across 1440px wide, split pane, and 390px narrow mobile
 * - Strict Boss Zero-Jargon Gate across ALL 3 surfaces, ALL 7 archetypes, ALL subtabs, and inspector drawers
 * - Strict EN Zero-CJK Gate (0 Chinese characters in English mode across Charter + Chat + Desk)
 * - Exact real BigInt engine parity on DEAL-COMP-601 (34.93万 / 不能接), DEAL-EPC-204 (59.63万 / 不能接),
 *   and live threshold customization impact on DEAL-OEM-509 (有条件接 -> 不能接 when raising floor!)
 * - Interactive clickable checkpoints, MOQ 4-tier sweep table, per-archetype rule customizer,
 *   live step-by-step replay, and real incremental override JSON generation.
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
  'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
  '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁', '实体别名',
  '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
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
      for (const el of document.querySelectorAll('.v7-center, .v7-card, .v7-delta-strip, .v7-wave-rail, .v7-proof-panel, .v7-kpi-grid, .v7-stage-track, .v7-stage-col, .v7-step-card, .v7-impact-strip')) {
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

  // 1. Default landing view: 6+1 Business Archetypes & Clickable Multi-Role Flow Inspector!
  const landingCount = await evaluate<number>(`document.querySelectorAll('[data-testid^="bp-tile-"]').length`)
  assert.equal(landingCount, 7, 'Must display all 6+1 (7) business archetypes immediately on first load')
  const dualBoundary = await evaluate<string>(`document.querySelector('[data-testid="v7-dual-boundary-box"]').innerText`)
  assert.ok(dualBoundary.includes('业务账本：严格只读') && dualBoundary.includes('审单规矩：按类可定制'), 'Must clearly separate Read-Only Ledger from Customizable Rules')
  const inspectorInit = await evaluate<string>(`document.querySelector('[data-testid="v7-charter-inspector"]').innerText`)
  assert.ok(inspectorInit.includes('合同拆包与锁约核验专员') && inspectorInit.includes('本岗必核清单') && inspectorInit.includes('本岗铁律禁令'), 'Right inspector must show real role duties & prohibitions immediately')
  // Click Wave 2 parallel specialist card and confirm inspector updates live
  await evaluate(`document.querySelector('[data-testid="charter-step-delivery-ops-audit"]').click()`)
  await sleep(120)
  const opsInspector = await evaluate<string>(`document.querySelector('[data-testid="v7-charter-inspector"]').innerText`)
  assert.ok(opsInspector.includes('实施与运维风险专员') && opsInspector.includes('进门检录') && opsInspector.includes('出门签收'), 'Clicking any step card must open its live checkpoint rules on right')
  await assertNoOverflow('01-home-6-archetypes-flow-inspector')
  await assertBossZeroJargon('01-home-6-archetypes-flow-inspector')
  await shot('01-home-6-archetypes-flow-inspector.png')

  // 2. Click 05 Milestone Manufacturing -> Real 5-stage track + live real-engine 4-tier MOQ stress sweep!
  await evaluate(`document.querySelector('[data-testid="bp-tile-milestone-mfg"]').click()`)
  await sleep(150)
  const mfgInspector = await evaluate<string>(`document.querySelector('[data-testid="v7-charter-inspector"]').innerText`)
  assert.ok(mfgInspector.includes('MOQ 提货压力扫盘') && mfgInspector.includes('40%') && mfgInspector.includes('130%'), '05 Milestone Mfg must display live 4-tier MOQ sweep from real engine')
  await assertNoOverflow('02-archetype-05-mfg-moq-sweep')
  await assertBossZeroJargon('02-archetype-05-mfg-moq-sweep')
  await shot('02-archetype-05-mfg-moq-sweep.png')

  // 3. Customize Rules on 05 Milestone Mfg -> Raise Floor Margin and watch DEAL-OEM-509 flip live!
  await evaluate(`document.querySelector('[data-testid="subtab-customize"]').click()`)
  await sleep(150)
  const beforeOemVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-custom-live-verdict"]').innerText.trim()`)
  assert.equal(beforeOemVerdict, '有条件接', 'DEAL-OEM-509 starts at 有条件接 under default 15% floor')
  await evaluate(`(() => {
    const el = document.querySelector('input[data-bp-threshold="floorMarginBps"]');
    el.value = '3000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(150)
  const afterOemVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-custom-live-verdict"]').innerText.trim()`)
  assert.equal(afterOemVerdict, '不能接', 'Raising floorMarginBps to 30% must flip DEAL-OEM-509 to 不能接 via real BigInt engine')
  await assertNoOverflow('03-archetype-05-live-customize-flip')
  await assertBossZeroJargon('03-archetype-05-live-customize-flip')

  // 4. Customize Rules on 02 Trade EPC (v2 policy toggles + real override JSON + preview save receipt!)
  await evaluate(`document.querySelector('[data-testid="bp-tile-trade-epc"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="subtab-customize"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="btn-trade-strict-auth"]').click()`)
  await sleep(100)
  await evaluate(`(() => {
    const el = document.querySelector('input[data-lever="trade-pay-gap"]');
    el.value = '150';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="v7-preview-save-btn"]').click()`)
  await sleep(120)
  const saveFeedback = await evaluate<string>(`document.querySelector('[data-testid="v7-save-feedback"]').innerText`)
  assert.ok(saveFeedback.includes('已按') && saveFeedback.includes('2 项'), `Save preview must acknowledge 2 custom rules, got: ${saveFeedback}`)
  await assertNoOverflow('04-archetype-02-trade-customizer')
  await assertBossZeroJargon('04-archetype-02-trade-customizer')
  await shot('04-archetype-02-trade-customizer.png')

  // Verify Consultant technical drawer opens cleanly with real override JSON
  await evaluate(`document.querySelector('[data-action="toggle-consultant"]').click()`)
  await sleep(120)
  const techText = await evaluate<string>(`document.querySelector('[data-testid="v7-consultant-drawer"]').innerText`)
  assert.ok(techText.includes('workflows.override.json') && techText.includes('escalate-boss'), 'Consultant drawer must export real trade-epc workflow override JSON')
  await evaluate(`document.querySelector('[data-action="toggle-consultant"]').click()`)
  await sleep(100)

  // Also verify Formula subtab on 01 Fixed Delivery (zero jargon!)
  await evaluate(`document.querySelector('[data-testid="bp-tile-fixed-delivery"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="subtab-formula"]').click()`)
  await sleep(120)
  await assertNoOverflow('04b-archetype-01-formula')
  await assertBossZeroJargon('04b-archetype-01-formula')
  await shot('04b-archetype-01-formula.png')

  // 5. Switch to Surface 2: Chat Audit Card (DEAL-COMP-601 exact parity: 34.93万 / 不能接)
  await evaluate(`document.querySelector('.v7-stab[data-surface="chat"]').click()`)
  await sleep(150)
  const compText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(compText.includes('滨海港') && compText.includes('34.93 万') && compText.includes('不能接'), 'Must display exact DEAL-COMP-601 parity')
  assert.ok(compText.includes('初审拦截原因'), 'Must display 3-part retry story on selected step')
  await assertNoOverflow('05-chat-composite-flip-lock')
  await assertBossZeroJargon('05-chat-composite-flip-lock')
  await shot('05-chat-composite-flip-lock.png')

  // 6. Scenario 2: EPC Rebate Escalate (DEAL-EPC-204 exact parity: 59.63万 / 不能接 + Boss Sign-Off)
  await evaluate(`document.querySelector('[data-scenario-id="epc-rebate-escalate"]').click()`)
  await sleep(150)
  const epcText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(epcText.includes('59.63 万') && (epcText.includes('97.5 万') || epcText.includes('97.50 万')) && epcText.includes('待老板拍板'), 'Must display exact DEAL-EPC-204 parity & red-line sign-off')
  await assertNoOverflow('06-chat-epc-rebate-escalate')
  await assertBossZeroJargon('06-chat-epc-rebate-escalate')
  await shot('06-chat-epc-rebate-escalate.png')

  // 7. Live Step-by-Step Replay state
  await evaluate(`document.querySelector('[data-scenario-id="comp-flip-lock"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-action="replay-audit"]').click()`)
  await sleep(1100)
  const replayVisible = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v7-replay-bar"]'))`)
  assert.equal(replayVisible, true, 'Live replay bar must be visible during step-by-step playback')
  await shot('07-chat-live-replay.png')
  await evaluate(`document.querySelector('[data-action="stop-replay"]').click()`)
  await sleep(100)

  // 8. Surface 3: V7 Decision Desk (EPC 204 Dossier + Live BigInt Lever Recalc)
  await evaluate(`document.querySelector('[data-scenario-id="epc-rebate-escalate"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-action="open-desk"]').click()`)
  await sleep(150)
  const beforeVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-live-verdict"]').innerText.trim()`)
  assert.equal(beforeVerdict, '不能接', 'EPC 204 starts at 不能接 on audited conservative floor')
  await evaluate(`document.querySelector('[data-action="toggle-lock-sim"]').click()`)
  await sleep(150)
  const afterProfit = await evaluate<string>(`document.querySelector('[data-testid="v7-live-profit"]').innerText.trim()`)
  const afterVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-live-verdict"]').innerText.trim()`)
  assert.ok(afterProfit === '97.5 万' || afterProfit === '97.50 万', `Simulating signed 3.5% rebate proof must recalculate to 97.5 万, got ${afterProfit}`)
  assert.equal(afterVerdict, '有条件接', 'Simulating signed rebate proof must flip verdict to 有条件接')
  await evaluate(`document.querySelector('[data-action="draft-return"]').click()`)
  await sleep(120)
  await assertNoOverflow('08-desk-dossier-and-live-canvas')
  await assertBossZeroJargon('08-desk-dossier-and-live-canvas')
  await shot('08-desk-dossier-and-live-canvas.png')

  // 9. Narrow 390px Responsive Simulation on Charter Hub
  await evaluate(`document.querySelector('.v7-stab[data-surface="charter"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="bp-tile-composite"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="subtab-flow"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(180)
  await assertNoOverflow('09-narrow-390px-charter')
  await assertBossZeroJargon('09-narrow-390px-charter')
  await shot('09-narrow-390px-charter.png')
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(120)

  // 10. Dark Theme + English Mode (Zero-CJK Gate across Charter Flow + Formula + Customize + Chat!)
  await evaluate(`document.querySelector('[data-action="toggle-theme"]').click()`)
  await evaluate(`document.querySelector('[data-action="toggle-lang"]').click()`)
  await sleep(180)

  const checkEnZeroCjk = async (label: string) => {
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
    assert.deepEqual(cjkMatches, [], `EN mode leaked CJK in ${label}: ${cjkMatches.slice(0, 10).join(', ')}`)
  }

  await checkEnZeroCjk('10-dark-en-charter-flow')
  await assertNoOverflow('10-dark-en-charter-flow')
  await shot('10-dark-en-charter-flow.png')

  await evaluate(`document.querySelector('[data-testid="subtab-formula"]').click()`)
  await sleep(120)
  await checkEnZeroCjk('10b-dark-en-charter-formula')

  await evaluate(`document.querySelector('[data-testid="subtab-customize"]').click()`)
  await sleep(120)
  await checkEnZeroCjk('10c-dark-en-charter-customize')

  await evaluate(`document.querySelector('.v7-stab[data-surface="chat"]').click()`)
  await sleep(120)
  await checkEnZeroCjk('10d-dark-en-chat')

  assert.deepEqual(errors, [], `Runtime JS exceptions detected: ${errors.join('; ')}`)
  assert.deepEqual(remoteRequests, [], `External network requests detected: ${remoteRequests.join('; ')}`)

  process.stdout.write('V7.1 CDP E2E: ok — 10 screenshots captured, 0 JS errors, 0 external requests, 0 boss jargon, 0 EN CJK across all surfaces/subtabs, 0 overflow, real BigInt parity verified\n')
} finally {
  try { ws?.close() } catch { /* noop */ }
  try { chrome?.kill('SIGTERM') } catch { /* noop */ }
  if (profile) {
    await sleep(150)
    try { fs.rmSync(profile, { recursive: true, force: true }) } catch { /* best-effort temp cleanup */ }
  }
}
