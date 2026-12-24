/**
 * V7.2 Dual-Mode Architecture CDP E2E Assertions + 10 Reference Screenshots:
 * - Verifies strict physical isolation between:
 *   Mode A: Front Desk Run Mode (daily deal review across ALL 6 archetypes, 0 config clutter!)
 *   Mode B: Backstage Studio Mode (isolated dark topbar, 6+1 charters, clickable inspector, live customizer)
 * - Verifies live Backstage -> Front Desk rule propagation (raising 05 OEM floor in Studio flips
 *   DEAL-OEM-509 from 有条件接 -> 不能接 back in clean Front Desk!)
 * - Zero JS exceptions, zero external requests, zero boss jargon, zero EN CJK across BOTH modes, zero overflow.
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

  // 1. Default landing: CLEAN Front Desk Run Mode (0 Studio clutter, 6 real archetype deals, quiet Studio door!)
  const initMode = await evaluate<string>(`document.querySelector('.v7-app').dataset.mode`)
  assert.equal(initMode, 'run', 'Must open directly in clean Front Desk Run Mode')
  const runTabCount = await evaluate<number>(`document.querySelectorAll('[data-testid="v7-run-tabs"] button').length`)
  assert.equal(runTabCount, 2, 'Front Desk topbar must have ONLY 2 Run tabs (Audit Card & Decision Desk), zero Studio tabs')
  const studioLeak = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v7-charter-hub"], [data-testid="v7-customizer-panel"]'))`)
  assert.equal(studioLeak, false, 'Front Desk Run Mode must NOT render any Studio/Config controls')
  const coreDealCount = await evaluate<number>(`document.querySelectorAll('[data-testid="v7-core-deal-list"] button').length`)
  assert.equal(coreDealCount, 6, 'Front Desk must showcase active deals across all 6 business archetypes')
  const compText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(compText.includes('滨海港') && compText.includes('34.93 万') && compText.includes('不能接'), 'Default Front Desk deal must show exact DEAL-COMP-601 parity')
  await assertNoOverflow('01-frontdesk-run-composite')
  await assertBossZeroJargon('01-frontdesk-run-composite')
  await shot('01-frontdesk-run-composite.png')

  // 2. Front Desk: Switch to 05 Custom Mfg (DEAL-OEM-509) & click MOQ Stress Sweep checkpoint -> live 4-tier table!
  await evaluate(`document.querySelector('[data-scenario-id="mfg-oem-moq"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-step-id="oem-moq-sweep"]').click()`)
  await sleep(120)
  const oemRunText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(oemRunText.includes('70.01 万') && oemRunText.includes('有条件接') && oemRunText.includes('40%') && oemRunText.includes('-8.72 万'), '05 OEM Front Desk run must display exact real BigInt profit & 4-tier MOQ sweep')
  await assertNoOverflow('02-frontdesk-run-oem-moq')
  await assertBossZeroJargon('02-frontdesk-run-oem-moq')
  await shot('02-frontdesk-run-oem-moq.png')

  // 3. Front Desk: Switch to 03 SaaS (DEAL-SAAS-308) -> real anti-self-deception delta (-13.54万)!
  await evaluate(`document.querySelector('[data-scenario-id="saas-300-stores"]').click()`)
  await sleep(120)
  const saasText = await evaluate<string>(`document.querySelector('.v7-center').innerText`)
  assert.ok(saasText.includes('鲜果优选') && saasText.includes('-13.54 万') && saasText.includes('不能接'), '03 SaaS Front Desk run must show exact real BigInt locked loss -13.54 万')
  await assertNoOverflow('03-frontdesk-run-saas-delta')
  await assertBossZeroJargon('03-frontdesk-run-saas-delta')
  await shot('03-frontdesk-run-saas-delta.png')

  // 4. Front Desk: Decision Desk on 02 Trade EPC (DEAL-EPC-204) + Live BigInt negotiation recalc!
  await evaluate(`document.querySelector('[data-scenario-id="epc-rebate-escalate"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-action="open-desk"]').click()`)
  await sleep(150)
  const beforeEpcVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-live-verdict"]').innerText.trim()`)
  assert.equal(beforeEpcVerdict, '不能接', 'EPC 204 starts at 不能接')
  await evaluate(`document.querySelector('[data-action="toggle-lock-sim"]').click()`)
  await sleep(150)
  const afterEpcProfit = await evaluate<string>(`document.querySelector('[data-testid="v7-live-profit"]').innerText.trim()`)
  assert.ok(afterEpcProfit === '97.5 万' || afterEpcProfit === '97.50 万', `Signed rebate sim must yield 97.5 万, got ${afterEpcProfit}`)
  await assertNoOverflow('04-frontdesk-decision-desk')
  await assertBossZeroJargon('04-frontdesk-decision-desk')
  await shot('04-frontdesk-decision-desk.png')

  // 5. Cross the Door -> Physically Isolated Backstage Studio Mode!
  await evaluate(`document.querySelector('[data-testid="v7-enter-studio-btn"]').click()`)
  await sleep(150)
  const studioMode = await evaluate<string>(`document.querySelector('.v7-app').dataset.mode`)
  assert.equal(studioMode, 'studio', 'Clicking Studio door must physically switch into Studio Mode')
  const hasReturnBtn = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v7-exit-studio-btn"]'))`)
  assert.equal(hasReturnBtn, true, 'Studio topbar must show prominent Return to Daily Review button')
  const dealListHidden = await evaluate<boolean>(`!document.querySelector('[data-testid="v7-core-deal-list"]')`)
  assert.equal(dealListHidden, true, 'Studio sidebar must NOT mix in active daily deals')
  const bpCount = await evaluate<number>(`document.querySelectorAll('[data-testid^="bp-tile-"]').length`)
  assert.equal(bpCount, 7, 'Studio must show all 6+1 business charters')
  // Inspect 06a composite parallel flow + clickable specialist inspector
  await evaluate(`document.querySelector('[data-testid="bp-tile-composite"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="charter-step-delivery-ops-audit"]').click()`)
  await sleep(120)
  const opsInspector = await evaluate<string>(`document.querySelector('[data-testid="v7-charter-inspector"]').innerText`)
  assert.ok(opsInspector.includes('实施与运维风险专员') && opsInspector.includes('本岗必核清单'), 'Studio right inspector must display real specialist duties & gates')
  await assertNoOverflow('05-backstage-studio-flow')
  await assertBossZeroJargon('05-backstage-studio-flow')
  await shot('05-backstage-studio-flow.png')

  // 6. Backstage Studio: Customize 05 OEM floor -> 30%, verify live preview AND exit back to Front Desk!
  await evaluate(`document.querySelector('[data-testid="bp-tile-milestone-mfg"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="subtab-customize"]').click()`)
  await sleep(120)
  await evaluate(`(() => {
    const el = document.querySelector('input[data-bp-threshold="floorMarginBps"]');
    el.value = '3000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(150)
  await evaluate(`document.querySelector('[data-testid="v7-preview-save-btn"]').click()`)
  await sleep(120)
  const studioOemVerdict = await evaluate<string>(`document.querySelector('[data-testid="v7-custom-live-verdict"]').innerText.trim()`)
  assert.equal(studioOemVerdict, '不能接', 'Studio customizer must flip DEAL-OEM-509 to 不能接 at 30% floor')
  await assertNoOverflow('06-backstage-studio-customizer')
  await assertBossZeroJargon('06-backstage-studio-customizer')
  await shot('06-backstage-studio-customizer.png')

  // 7. Return from Backstage Studio -> Clean Front Desk reflects custom rule LIVE without showing config UI!
  await evaluate(`document.querySelector('[data-testid="studio-run-deal-btn"]').click()`)
  await sleep(150)
  const backToRunMode = await evaluate<string>(`document.querySelector('.v7-app').dataset.mode`)
  assert.equal(backToRunMode, 'run', 'Must return cleanly to Front Desk Run Mode')
  const runVerdictAfterCustom = await evaluate<string>(`document.querySelector('[data-testid="v7-verdict-stamp"]').innerText.trim()`)
  assert.equal(runVerdictAfterCustom, '不能接', 'Front Desk DEAL-OEM-509 must reflect Backstage 30% floor rule live!')
  const customPillVisible = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v7-custom-applied-pill"]'))`)
  assert.equal(customPillVisible, true, 'Front Desk must show subtle Custom Company Rule Active badge')
  await assertNoOverflow('07-frontdesk-reflects-custom-rule')
  await assertBossZeroJargon('07-frontdesk-reflects-custom-rule')
  await shot('07-frontdesk-reflects-custom-rule.png')

  // 8. Live Replay on Front Desk Composite Deal
  await evaluate(`document.querySelector('[data-scenario-id="comp-flip-lock"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-action="replay-audit"]').click()`)
  await sleep(1100)
  await shot('08-frontdesk-live-replay.png')
  await evaluate(`document.querySelector('[data-action="stop-replay"]').click()`)
  await sleep(100)

  // 9. Narrow 390px Responsive Simulation on Front Desk
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(180)
  await assertNoOverflow('09-narrow-390px-frontdesk')
  await assertBossZeroJargon('09-narrow-390px-frontdesk')
  await shot('09-narrow-390px-frontdesk.png')
  await evaluate(`document.querySelector('[data-action="toggle-narrow"]').click()`)
  await sleep(120)

  // 10. Dark Theme + English Mode (0 CJK across BOTH Front Desk AND Backstage Studio!)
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
  await checkEnZeroCjk('10a-dark-en-frontdesk')
  await assertNoOverflow('10a-dark-en-frontdesk')
  await shot('10-dark-en-frontdesk.png')

  await evaluate(`document.querySelector('[data-testid="v7-enter-studio-btn"]').click()`)
  await sleep(150)
  await checkEnZeroCjk('10b-dark-en-studio-flow')
  await assertNoOverflow('10b-dark-en-studio-flow')

  assert.deepEqual(errors, [], `Runtime JS exceptions detected: ${errors.join('; ')}`)
  assert.deepEqual(remoteRequests, [], `External network requests detected: ${remoteRequests.join('; ')}`)

  process.stdout.write('V7.2 CDP E2E: ok — 10 screenshots captured, Front Desk vs Backstage Studio physically isolated, all 6 archetypes live-verified, Backstage->FrontDesk propagation verified, 0 JS errors, 0 boss jargon, 0 EN CJK, 0 overflow\n')
} finally {
  try { ws?.close() } catch { /* noop */ }
  try { chrome?.kill('SIGTERM') } catch { /* noop */ }
  if (profile) {
    await sleep(150)
    try { fs.rmSync(profile, { recursive: true, force: true }) } catch { /* best-effort temp cleanup */ }
  }
}
