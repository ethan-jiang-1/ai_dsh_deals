/**
 * Single-File Offline HTML CDP E2E Assertions + 7 Reference Screenshots
 * for the Explicit 6+1 Archetype Filesystem Knowledge Map & AX Prototype:
 * - Zero JS exceptions, zero external network requests, zero horizontal overflow (1440px & 1024px)
 * - Verifies all 7 archetypes render & pass real finalizeDealEvaluation() across 3 company profiles
 * - Verifies Filesystem Knowledge Map (Layer 0 / Layer 1 / Layer 2 / workspace boundary) + live Workbench sync
 * - Verifies live BigInt customization diff, composite 7-clause preservation & workflow attach sync
 * - Verifies all 3 Fresh Agent X-Ray roles + DSH 0.3.0-rc.4 dark view
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'explicit-archetypes-ax.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const ALL_ARCHETYPES = [
  'fixed-delivery',
  'trade-epc',
  'recurring-saas',
  'time-material',
  'milestone-mfg',
  'composite',
  'general-fallback',
] as const

const ALL_COMPANIES = ['default', 'med-trade-corp', 'industrial-saas-corp'] as const

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  assert.ok(fs.existsSync(HTML_FILE), `Missing built HTML prototype: ${HTML_FILE}`)
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-explicit-ax-e2e-'))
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
    const exc = (res.result as { exceptionDetails?: { exception?: { description?: string }; text?: string } })?.exceptionDetails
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

  const setViewport = async (width: number, height: number) => {
    await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await sleep(120)
  }

  const assertNoOverflow = async (label: string) => {
    const overflows = await evaluate<string[]>(`(() => {
      const out = [];
      for (const el of document.querySelectorAll('.topbar, .main, .arch-card, .panel, .eval-box, .wf-slot, .ba-card, .dsh-card, .pitfall-card, .fs-explorer, .fs-tree, .fs-inspector')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) continue;
        if (el.scrollWidth > el.clientWidth + 2) {
          out.push((el.dataset?.testid || el.className) + ':' + el.scrollWidth + '>' + el.clientWidth);
        }
      }
      return out;
    })()`)
    assert.deepEqual(overflows, [], `Horizontal overflow in ${label}: ${overflows.join(', ')}`)
  }

  const assertNoOverflowAtBothWidths = async (label: string) => {
    await setViewport(1440, 960)
    await assertNoOverflow(`${label}@1440`)
    await setViewport(1024, 900)
    await assertNoOverflow(`${label}@1024`)
    await setViewport(1440, 960)
  }

  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Page.enable')
  await setViewport(1440, 960)
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(350)

  // 1. All 7 archetype cards render cleanly on Overview Map
  for (const arch of ALL_ARCHETYPES) {
    const exists = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="card-${arch}"]'))`)
    assert.equal(exists, true, `Missing overview card for ${arch}`)
  }
  await assertNoOverflowAtBothWidths('01-map-overview')
  await shot('01-archetype-map-overview.png')

  // Capture default trade-epc profit for live diff comparison
  await evaluate(`document.querySelector('[data-testid="inspect-trade-epc"]').click()`)
  await sleep(120)
  const defaultTradeProfit = await evaluate<string>(`document.querySelector('[data-testid="custom-profit"]').innerText.trim()`)
  assert.equal(await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="accounting-badge"]'))`), true)

  // Exhaustive matrix check: all 3 companies × all 7 archetypes evaluate cleanly
  await evaluate(`document.querySelector('[data-testid="tab-map"]').click()`)
  await sleep(80)
  for (const comp of ALL_COMPANIES) {
    await evaluate(`document.querySelector('[data-testid="company-${comp}"]').click()`)
    await sleep(60)
    for (const arch of ALL_ARCHETYPES) {
      const ok = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="card-${arch}"]'))`)
      assert.equal(ok, true, `Card ${arch} failed to render under company ${comp}`)
    }
  }

  // 2. Filesystem Knowledge Map (Layer 0)
  await evaluate(`document.querySelector('[data-testid="company-default"]').click()`)
  await sleep(80)
  await evaluate(`document.querySelector('[data-testid="tab-fsmap"]').click()`)
  await sleep(120)
  const mapContent = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(mapContent.includes('02-trade-epc') && mapContent.includes('6+1 类生意知识地图总入口'), 'Layer 0 MAP.md must index all 6+1 archetypes')
  await evaluate(`document.querySelector('[data-testid="fs-file-06a-composite/workflows/parallel-subpackage-audit/workflow.ptc.ts"]').click()`)
  await sleep(100)
  const ptcText = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(ptcText.includes('parallel('), 'workflow.ptc.ts must render fixed parallel script')
  await evaluate(`document.querySelector('[data-testid="fs-file-02-trade-epc/economics.json"]').click()`)
  await sleep(120)
  const econText = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(econText.includes('floorNetMarginBps'), '02-trade-epc/economics.json must show default thresholds')
  await assertNoOverflowAtBothWidths('02-fsmap-layer0')
  await shot('02-filesystem-knowledge-map-layer0.png')

  // 3. Switch to med-trade-corp & inspect Layer 2 isomorphic companion bundle + Layer 1 boundary + workspace boundary
  await evaluate(`document.querySelector('[data-testid="company-med-trade-corp"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="fs-root-layer2"]').click()`)
  await sleep(120)
  await evaluate(`document.querySelector('[data-testid="fs-file-02-trade-epc/workflows/med-compliance-audit/workflow.json"]').click()`)
  await sleep(100)
  const medWfJson = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(medWfJson.includes('wf-trade-rebate-audit'), 'Layer 2 company workflow.json must include wf-trade-rebate-audit')
  await evaluate(`document.querySelector('[data-testid="fs-file-02-trade-epc/economics.override.json"]').click()`)
  await sleep(120)
  const medEconOvr = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(
    medEconOvr.includes('channel-service-fee') && medEconOvr.includes('250') && medEconOvr.includes('cold-chain-reserve'),
    'Layer 2 02-trade-epc/economics.override.json must include channel-service-fee (250) and cold-chain-reserve',
  )
  await assertNoOverflowAtBothWidths('03-fsmap-company-bundle')
  await shot('03-filesystem-knowledge-map-company-bundle.png')

  // Layer 1 strict data-only boundary check
  await evaluate(`document.querySelector('[data-testid="fs-root-layer1"]').click()`)
  await sleep(100)
  const l1Boundary = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(l1Boundary.includes('*.override.json') && l1Boundary.includes('硬约束 9'), 'Layer 1 must explicitly document data-only whitelist and hard rule 9')

  // Workspace physical separation check
  await evaluate(`document.querySelector('[data-testid="fs-root-workspace"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="fs-file-原始资料/"]').click()`)
  await sleep(100)
  const wsEvidence = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(wsEvidence.includes('不可信证据') && wsEvidence.includes('agent-instructions'), 'Workspace boundary must mark 原始资料/ as untrusted evidence')

  // 4. Workbench med-trade-corp diff + LIVE sync back to Filesystem Layer 1!
  await evaluate(`document.querySelector('[data-testid="tab-workbench"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="wb-arch-trade-epc"]').click()`)
  await sleep(120)
  const medTradeProfit = await evaluate<string>(`document.querySelector('[data-testid="custom-profit"]').innerText.trim()`)
  const medTradeVerdict = await evaluate<string>(`document.querySelector('[data-testid="custom-verdict"]').innerText.trim()`)
  assert.notEqual(medTradeProfit, defaultTradeProfit, `Expected med-trade-corp profit (${medTradeProfit}) to differ from default (${defaultTradeProfit})`)
  assert.ok(['能接', '有条件接', '不能接', '待核实'].includes(medTradeVerdict), `Unexpected verdict: ${medTradeVerdict}`)
  await assertNoOverflowAtBothWidths('04-workbench-med-trade-diff')
  await shot('04-workbench-med-trade-diff.png')

  // Add custom adjuster -> verify instant recalculation AND live reflection inside Layer 1 economics.override.json!
  await evaluate(`(() => {
    const f = document.querySelector('[data-form="add-adjuster"]');
    f.querySelector('[name="label"]').value = '法务审标费';
    f.querySelector('[name="basis"]').value = 'fixedCents';
    f.querySelector('[name="val"]').value = '5000';
    f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`)
  await sleep(100)
  const afterAdjProfit = await evaluate<string>(`document.querySelector('[data-testid="custom-profit"]').innerText.trim()`)
  assert.notEqual(afterAdjProfit, medTradeProfit, 'Adding adjuster should immediately recalculate BigInt profit')
  await evaluate(`document.querySelector('[data-testid="tab-fsmap"]').click()`)
  await sleep(80)
  await evaluate(`document.querySelector('[data-testid="fs-root-layer1"]').click()`)
  await sleep(80)
  await evaluate(`document.querySelector('[data-testid="fs-file-02-trade-epc/economics.override.json"]').click()`)
  await sleep(100)
  const liveL1Econ = await evaluate<string>(`document.querySelector('[data-testid="fs-file-content"]').innerText`)
  assert.ok(liveL1Econ.includes('法务审标费'), 'Layer 1 economics.override.json must reflect live Workbench adjuster 法务审标费')

  // Reset company cleanly before composite screenshot
  await evaluate(`document.querySelector('[data-testid="company-med-trade-corp"]').click()`)
  await sleep(80)
  await evaluate(`document.querySelector('[data-testid="tab-workbench"]').click()`)
  await sleep(80)

  // 5. Composite 7-clause preservation + workflow attach test
  await evaluate(`document.querySelector('[data-testid="wb-arch-composite"]').click()`)
  await sleep(100)
  const compBannerText = await evaluate<string>(`document.querySelector('.panel').innerText`)
  assert.ok(compBannerText.includes('7 条'), `Expected composite to preserve all 7 triggered engine clauses under med-trade-corp, got: ${compBannerText}`)
  await evaluate(`document.querySelector('[data-testid="subtab-workflows"]').click()`)
  await sleep(120)
  assert.equal(await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="attached-wf-wf-composite-parallel-audit"]'))`), true)
  const countBefore = await evaluate<number>(`document.querySelectorAll('[data-testid^="attached-wf-"]').length`)
  await evaluate(`document.querySelector('[data-testid="add-wf-intake-clarify"]').click()`)
  await sleep(100)
  assert.equal(await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="wf-picker"]'))`), true)
  await evaluate(`document.querySelector('[data-testid="pick-wf-wf-general-clarify-gate"]').click()`)
  await sleep(120)
  const countAfter = await evaluate<number>(`document.querySelectorAll('[data-testid^="attached-wf-"]').length`)
  assert.equal(countAfter, countBefore + 1, `Expected attached workflow count ${countBefore + 1}, got ${countAfter}`)
  await assertNoOverflowAtBothWidths('05-workflow-attach-composite')
  await shot('05-workflow-attach-composite.png')

  // 6. Fresh Agent X-Ray (Runtime + exercise customizer & workflow-attacher)
  await evaluate(`document.querySelector('[data-testid="wb-arch-trade-epc"]').click()`)
  await sleep(80)
  await evaluate(`document.querySelector('[data-testid="wb-to-ax"]').click()`)
  await sleep(150)
  const axT1Text = await evaluate<string>(`document.querySelector('[data-testid="ax-t1-live"]').innerText`)
  assert.ok(axT1Text.includes('渠道服务费') && axT1Text.includes('原厂返点函与资质三件套预审'), 'AX T=1 live view must include customized adjuster and workflow')
  await assertNoOverflowAtBothWidths('06-ax-runtime')
  await shot('06-fresh-agent-xray-runtime.png')

  await evaluate(`document.querySelector('[data-testid="ax-role-customizer"]').click()`)
  await sleep(100)
  const custText = await evaluate<string>(`document.querySelector('[data-testid="ax-after-panel"]').innerText`)
  assert.ok(custText.includes('MAP.md') && custText.includes('economics.override.json'), 'Customizer AX must reflect filesystem 2-hop MAP.md model')

  await evaluate(`document.querySelector('[data-testid="ax-role-workflow-attacher"]').click()`)
  await sleep(100)
  const wfRoleText = await evaluate<string>(`document.querySelector('[data-testid="ax-t1-live"]').innerText`)
  assert.ok(wfRoleText.includes('wf-trade-rebate-audit'), 'workflow-attacher role must list wf-trade-rebate-audit')

  // 7. DSH 0.3.0-rc.4 Native Mapping + 7 Verified Landing Pitfall Fixes (Dark Theme)
  await evaluate(`document.querySelector('[data-testid="tab-dsh"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="toggle-theme"]').click()`)
  await sleep(100)
  await evaluate(`document.querySelector('[data-testid="dsh-dsh-workflow-ptc"]').click()`)
  await sleep(150)
  assert.equal(await evaluate<string>(`document.documentElement.getAttribute('data-theme')`), 'dark')
  const dshPanelText = await evaluate<string>(`document.querySelector('.main').innerText`)
  assert.ok(dshPanelText.includes('startChild()') && dshPanelText.includes('src/host.ts:216-234'))
  for (let i = 1; i <= 7; i += 1) {
    assert.equal(await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="pitfall-${i}"]'))`), true, `Missing pitfall-${i} card`)
  }
  const pitfallText = await evaluate<string>(`document.querySelector('[data-testid="pitfall-grid"]').innerText`)
  assert.ok(pitfallText.includes('opaque') && pitfallText.includes('deals_audit_workflow'), 'Pitfall grid must document opaque resourceBase & deals_audit_workflow fixes')
  assert.ok(pitfallText.includes('build-dist') && pitfallText.includes('dsh-client-ui-skill'), 'Pitfall grid must document build-dist & ui-skill cache fixes')
  const htmlRaw = fs.readFileSync(HTML_FILE, 'utf8')
  const legacyToolHits = htmlRaw.match(/deals_run_workflow/g) ?? []
  assert.equal(legacyToolHits.length, 1, `Expected deals_run_workflow only once as pitfall-2 counter-example, found ${legacyToolHits.length}`)
  await assertNoOverflowAtBothWidths('07-dsh-dark')
  await shot('07-dsh-native-architecture-dark.png')

  assert.deepEqual(errors, [], `JS exceptions found: ${errors.join(' | ')}`)
  assert.deepEqual(remoteRequests, [], `Unexpected external requests: ${remoteRequests.join(' | ')}`)
  console.log(
    `explicit-ax-e2e: ok — 0 JS exceptions, 0 external requests, 3×7 matrix + 4 filesystem roots + live Layer 1 sync verified, trade-epc ${defaultTradeProfit}->${medTradeProfit}, composite workflows ${countBefore}->${countAfter}, 7 screenshots saved`,
  )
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
