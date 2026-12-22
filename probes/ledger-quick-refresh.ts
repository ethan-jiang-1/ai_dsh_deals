#!/usr/bin/env node
/**
 * Repro: the standalone ledger dock's quick-refresh button only refreshes the
 * fusion snapshot, never the HomeView's own `state.data`. Clicking the
 * sidebar-footer refresh after the data changed leaves the three-question
 * answers on the old snapshot (while the top-bar "刷新" button does update).
 *
 * Run: node runtime/hunt2/page-e2e/repro-ledger-quick-refresh.ts
 * Exit 1 when the bug is present (the page text still has the old data after
 * clicking the ledger quick refresh).
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { REPO_ROOT, findChromePath, stopProcessTree, tailRedacted } from './runtime-fixture.ts'
import { redactToken } from './page-diagnostics.ts'

const repoRoot = REPO_ROOT
const harnessTool = join(repoRoot, 'tools', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const root = mkdtempSync(join(repoRoot, 'runtime', 'hunt2', 'page-e2e', 'tmp-quick-refresh-'))
const home = join(root, 'home')
const dataDir = join(root, 'data')
const chromeDir = join(root, 'chrome')
const profile = 'page-e2e-hunt'
cpSync(demoDataDir, dataDir, { recursive: true })

const env = {
  ...process.env,
  DSH_HOME: home,
  DEALS_DATA_DIR: dataDir,
  DEALS_DEMO: '0',
}

let server: any
let chrome: any
let serverText = ''
const cleanup = async () => {
  await stopProcessTree(server)
  if (chrome) { try { chrome.kill('SIGTERM') } catch {} }
  try { rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }) } catch {}
}

function must(condition: any, message: any) {
  if (!condition) throw new Error(message)
}

async function main() {
  const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile], { cwd: repoRoot, env, encoding: 'utf8' })
  if (setup.status !== 0) throw new Error(`harness setup failed:\n${tailRedacted(`${setup.stdout}\n${setup.stderr}`)}`)
  server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile], {
    cwd: repoRoot, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (chunk: string) => { serverText += chunk })
  server.stderr.on('data', (chunk: string) => { serverText += chunk })
  let url: string | undefined
  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
    if (match !== null) { url = match[1]; break }
    if (server.exitCode !== null || server.signalCode !== null) throw new Error(`harness exited before start:\n${tailRedacted(serverText)}`)
    await sleep(250)
  }
  must(url !== undefined, `timed out waiting for harness URL:\n${tailRedacted(serverText)}`)

  const chromeBinary = findChromePath()
  must(chromeBinary !== null, 'Chrome not found')
  chrome = spawn(chromeBinary as string, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ''
  chrome.stderr.setEncoding('utf8')
  chrome.stderr.on('data', (chunk: string) => { chromeErr += chunk })
  let browserWs: string | undefined
  for (let i = 0; i < 100 && browserWs === undefined; i += 1) {
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
    if (match !== null) browserWs = match[1]
    else await sleep(100)
  }
  must(browserWs !== undefined, `Chrome did not expose DevTools:\n${tailRedacted(chromeErr)}`)
  const port = new URL(browserWs as string).port
  const targets: any = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((target: any) => target.type === 'page')
  must(page !== undefined, 'no Chrome page target')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolvePromise, rejectPromise) => { ws.onopen = resolvePromise; ws.onerror = rejectPromise })
  let nextId = 0
  const pending = new Map<number, (message: any) => void>()
  const exceptions: any[] = []
  ws.onmessage = (event: any) => {
    const message = JSON.parse(event.data)
    if (message.id !== undefined && pending.has(message.id)) {
      pending.get(message.id)?.(message)
      pending.delete(message.id)
      return
    }
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params?.exceptionDetails?.text ?? 'unknown exception')
  }
  const send = (method: string, params: any = {}) => new Promise<any>((resolvePromise) => {
    const id = ++nextId
    pending.set(id, resolvePromise)
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression: any) => {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.result?.exceptionDetails) throw new Error(JSON.stringify(response.result.exceptionDetails))
    return response.result?.result?.value
  }
  const bodyText = () => evaluate('document.body?.innerText ?? ""')
  const homeText = () => evaluate('document.querySelector(".dbt-page")?.innerText ?? ""')
  const dismissWelcome = async () => {
    for (let i = 0; i < 40; i += 1) {
      const state = await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('button')];
        const button = buttons.find((element) => ['Continue', '继续'].includes((element.textContent || '').trim()) && !element.disabled && element.getClientRects().length > 0);
        const present = (document.body?.innerText ?? '').includes('Preview Notice');
        if (!button) return { present, clicked: false };
        button.click();
        return { present, clicked: true };
      })()`)
      if (state.present !== true) return
      await sleep(state.clicked ? 300 : 200)
    }
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  for (let i = 0; i < 120; i += 1) {
    await sleep(250)
    const text = await bodyText().catch(() => '')
    if (text.includes('本周三问') || text.includes("This week's three questions")) break
  }
  await dismissWelcome()
  await sleep(800)
  await dismissWelcome()
  for (let i = 0; i < 80; i += 1) {
    const text = await bodyText().catch(() => '')
    if (!text.includes('正在读取本地数据') && !text.includes('Reading local data')) break
    await sleep(250)
  }

  const initial = await bodyText()
  must(initial.includes('本周三问'), `page did not reach the home brief:\n${tailRedacted(initial)}`)
  const dock = await evaluate(`(() => {
    const button = document.querySelector('[data-testid="deals-ledger-quick-refresh"]');
    return button ? { present: true, label: button.getAttribute('aria-label'), disabled: button.disabled } : { present: false };
  })()`)
  must(dock.present === true, `ledger quick refresh button is not on the page: ${JSON.stringify(dock)}`)
  const topbar = await evaluate(`(() => {
    const button = document.querySelector('button.dbt-refresh');
    return button ? { present: true, label: (button.textContent || '').trim() } : { present: false };
  })()`)
  must(topbar.present === true, 'top-bar refresh button is not on the page')

  // Change the data on disk after the page loaded: a unique opportunity name
  // that the page does not currently show.
  const marker = '快刷新哨兵-名'
  const oppFile = join(dataDir, '销售', '商机表.csv')
  const before = readFileSync(oppFile, 'utf8')
  must(before.includes('江北机场智慧运维一期'), 'demo fixture changed; expected 江北机场智慧运维一期')
  writeFileSync(oppFile, before.replace('江北机场智慧运维一期', marker), 'utf8')
  must(!initial.includes(marker), 'marker unexpectedly already on the page')

  const beforeText = await homeText()
  await evaluate(`document.querySelector('[data-testid="deals-ledger-quick-refresh"]').click(); true`)
  await sleep(1500)
  const afterQuick = await homeText()
  const afterQuickBody = await bodyText()
  const quickChanged = afterQuick.includes(marker)
  console.log(`ledger quick refresh: marker visible in .dbt-page after click = ${quickChanged} (whole body: ${afterQuickBody.includes(marker)})`)
  if (!quickChanged) {
    console.log('after quick refresh still shows old name:', afterQuick.includes('江北机场智慧运维一期'))
    console.log('exceptions:', JSON.stringify(exceptions))
    console.log(`FAIL: the ledger dock quick-refresh button (aria-label=${JSON.stringify(dock.label)}) left the three-question answers on the stale snapshot`)
    console.log(`repro: node runtime/hunt2/page-e2e/repro-ledger-quick-refresh.ts → exit 1: AssertionError: quick refresh did not update HomeView (marker "${marker}" absent)`)
    process.exitCode = 1
    ws.close()
    return
  }
  // Control: the top-bar refresh button updates the same view.
  await evaluate(`document.querySelector('button.dbt-refresh').click(); true`)
  await sleep(1500)
  const afterTop = await homeText()
  console.log(`topbar refresh after quick: marker visible = ${afterTop.includes(marker)}`)
  ws.close()
  console.log('PASS: quick refresh updated the three-question answers')
}

try {
  await main()
} catch (error) {
  console.error(`repro-ledger-quick-refresh: failed — ${redactToken(error instanceof Error ? error.message : String(error))}`)
  process.exitCode = 1
} finally {
  await cleanup()
}
