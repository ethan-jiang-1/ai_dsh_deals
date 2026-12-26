#!/usr/bin/env node
/**
 * Repro: the standalone ledger dock's quick-refresh button only refreshes the
 * fusion snapshot, never the HomeView's own `state.data`. Clicking the
 * sidebar-footer refresh after the data changed leaves the three-question
 * answers on the old snapshot (while the top-bar "刷新" button does update).
 *
 * Run: node probes/browser/ledger-quick-refresh.ts
 * Exit 1 when the bug is present (the page text still has the old data after
 * clicking the ledger quick refresh).
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT, findChromePath, stopProcessTree, tailRedacted } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'

const repoRoot = REPO_ROOT
const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const probeScratchParent = join(repoRoot, 'runtime', 'probes')
mkdirSync(probeScratchParent, { recursive: true })
const root = mkdtempSync(join(probeScratchParent, 'tmp-quick-refresh-'))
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
  await stopProcessTree(chrome)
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
  const url = await waitFor<string>(
    () => {
      const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
      if (match !== null) return match[1]
      if (server.exitCode !== null || server.signalCode !== null) throw new Error(`harness exited before start:\n${tailRedacted(serverText)}`)
      return false
    },
    { timeoutMs: 120_000, intervalMs: 250, label: 'harness URL' },
  )
  must(url !== undefined, `timed out waiting for harness URL:\n${tailRedacted(serverText)}`)

  const chromeBinary = findChromePath()
  must(chromeBinary !== null, 'Chrome not found')
  chrome = spawn(chromeBinary as string, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ''
  chrome.stderr.setEncoding('utf8')
  chrome.stderr.on('data', (chunk: string) => { chromeErr += chunk })
  const browserWs = await waitFor<string>(
    () => {
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
      return match ? match[1] : false
    },
    { timeoutMs: 10_000, intervalMs: 100, label: 'Chrome DevTools URL' },
  )
  must(browserWs !== undefined, `Chrome did not expose DevTools:\n${tailRedacted(chromeErr)}`)
  const port = new URL(browserWs as string).port
  const targets: any = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((target: any) => target.type === 'page')
  must(page !== undefined, 'no Chrome page target')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolvePromise, rejectPromise) => { ws.onopen = resolvePromise; ws.onerror = rejectPromise })
  let nextId = 0
  const pending = new Map<number, (message: any) => void>()
  const runtimeGuard = new PageRuntimeGuard({
    consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text),
    httpErrorFilter: (url) => url.includes('/deals-butler/'),
    redact: redactToken,
  })
  ws.onmessage = (event: any) => {
    const message = JSON.parse(event.data)
    if (message.id !== undefined && pending.has(message.id)) {
      pending.get(message.id)?.(message)
      pending.delete(message.id)
      return
    }
    runtimeGuard.observe(message)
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
    await dismissWelcomeNotice(evaluate, { acknowledged: () => welcomeNoticeAcknowledged(home, profile) })
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  await waitForDom(
    evaluate,
    `(() => { const text = document.body?.innerText ?? ''; return text.includes('眼前生意盘') || text.includes('Deals at a glance') || text.includes('本周三问') || text.includes("This week's three questions"); })()`,
    { timeoutMs: 30_000, intervalMs: 250, label: 'home heading' },
  ).catch(() => {})
  await dismissWelcome()
  await waitForFrames(evaluate, 3)
  await dismissWelcome()
  await waitForDom(
    evaluate,
    `(() => { const text = document.body?.innerText ?? ''; return !text.includes('正在读取本地数据') && !text.includes('Reading local data'); })()`,
    { timeoutMs: 20_000, intervalMs: 250, label: 'initial snapshot loaded' },
  ).catch(() => {})

  const initial = await bodyText()
  must(initial.includes('眼前生意盘') || initial.includes('Deals at a glance'), `page did not reach the V8.2 home deal board:\n${tailRedacted(initial)}`)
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
  await waitFor(
    async () => (await homeText()).includes(marker),
    { timeoutMs: 15_000, intervalMs: 250, label: `quick refresh marker ${marker}` },
  ).catch(() => {})
  const afterQuick = await homeText()
  const afterQuickBody = await bodyText()
  const quickChanged = afterQuick.includes(marker)
  console.log(`ledger quick refresh: marker visible in .dbt-page after click = ${quickChanged} (whole body: ${afterQuickBody.includes(marker)})`)
  if (!quickChanged) {
    console.log('after quick refresh still shows old name:', afterQuick.includes('江北机场智慧运维一期'))
    console.log('runtime issues:', JSON.stringify(runtimeGuard.list()))
    console.log(`FAIL: the ledger dock quick-refresh button (aria-label=${JSON.stringify(dock.label)}) left the three-question answers on the stale snapshot`)
    console.log(`repro: node probes/browser/ledger-quick-refresh.ts → exit 1: AssertionError: quick refresh did not update HomeView (marker "${marker}" absent)`)
    process.exitCode = 1
    ws.close()
    return
  }
  // Control: the top-bar refresh button updates the same view.
  await evaluate(`document.querySelector('button.dbt-refresh').click(); true`)
  await waitFor(
    async () => (await homeText()).includes(marker),
    { timeoutMs: 15_000, intervalMs: 250, label: `topbar refresh marker ${marker}` },
  ).catch(() => {})
  const afterTop = await homeText()
  console.log(`topbar refresh after quick: marker visible = ${afterTop.includes(marker)}`)
  runtimeGuard.assertClean('ledger-quick-refresh')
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
