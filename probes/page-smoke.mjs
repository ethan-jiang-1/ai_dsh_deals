#!/usr/bin/env node
/**
 * Repeatable real-page probe against the isolated harness.
 *
 * It creates a throwaway DSH_HOME/profile with tools/harness.mjs, starts the
 * Web app on a random port, opens it in a throwaway headless Chrome profile,
 * dismisses the preview notice, opens the Business butler sidebar panel, and
 * checks that the panel renders the demo snapshot. It never uses the user's
 * browser profile or a shared/global DSH profile, and it redacts the harness
 * token from logs. It proves "the page opens and renders"; it is not a visual
 * design or usability acceptance.
 *
 *   pnpm probe:page
 *   pnpm probe:page -- --keep
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const harnessTool = join(repoRoot, 'tools', 'harness.mjs')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const profile = 'business-butler-page-smoke'
const keep = process.argv.includes('--keep')
const timeoutMs = Number(process.env.PAGE_SMOKE_TIMEOUT_MS ?? 90000)
const root = mkdtempSync(join(tmpdir(), 'deals-page-smoke-'))
const home = join(root, 'home')
const env = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: demoDataDir }

let server
let chrome
let failure = null
let serverText = ''

function redact(text) {
  return String(text).replace(/token=[^\s&]+/g, 'token=<redacted>')
}

function tail(text, lines = 30) {
  return redact(String(text)).split('\n').slice(-lines).join('\n')
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
    'chromium-browser',
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (candidate.includes('/') && existsSync(candidate)) return candidate
    const found = spawnSync('which', [candidate], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim() !== '') return found.stdout.trim()
  }
  return null
}

function run(label, command, args, commandEnv = env) {
  const result = spawnSync(command, args, { cwd: repoRoot, env: commandEnv, encoding: 'utf8' })
  if (result.error) throw new Error(`${label}：无法启动命令 (${result.error.message})`)
  if (result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join('\n')
    throw new Error(`${label} 失败（exit ${result.status}）：\n${tail(detail)}`)
  }
  return result
}

function serverRunning() {
  return server !== undefined && server.exitCode === null && server.signalCode === null
}

async function stopServer() {
  if (!serverRunning()) return
  try {
    process.kill(-server.pid, 'SIGTERM')
  } catch {
    server.kill('SIGTERM')
  }
  for (let index = 0; index < 30 && serverRunning(); index += 1) await sleep(100)
  if (serverRunning()) {
    try {
      process.kill(-server.pid, 'SIGKILL')
    } catch {
      server.kill('SIGKILL')
    }
    await sleep(200)
  }
}

async function main() {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('PAGE_SMOKE_TIMEOUT_MS 必须是正数毫秒')
  if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
  const chromeBinary = chromePath()
  if (chromeBinary === null) throw new Error('找不到 Chrome；设置 CHROME_PATH 后重试')

  run('创建临时 harness', process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile])

  server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (chunk) => { serverText += chunk })
  server.stderr.on('data', (chunk) => { serverText += chunk })

  const deadline = Date.now() + timeoutMs
  let url
  while (Date.now() < deadline) {
    const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
    if (match !== null) { url = match[1]; break }
    if (!serverRunning()) throw new Error(`harness 在启动完成前退出：\n${tail(serverText)}`)
    await sleep(250)
  }
  if (url === undefined) throw new Error(`等待 dsh web 启动超时（${timeoutMs}ms）：\n${tail(serverText)}`)

  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-page-chrome-'))
  chrome = spawn(chromeBinary, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ''
  chrome.stderr.setEncoding('utf8')
  chrome.stderr.on('data', (chunk) => { chromeErr += chunk })
  let browserWs
  for (let index = 0; index < 100 && browserWs === undefined; index += 1) {
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
    if (match !== null) browserWs = match[1]
    else await sleep(100)
  }
  if (browserWs === undefined) throw new Error(`Chrome 没有暴露 DevTools：\n${tail(chromeErr)}`)

  const port = new URL(browserWs).port
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  if (page === undefined) throw new Error('Chrome 没有 page target')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let id = 0
  const pending = new Map()
  const consoleErrors = []
  const exceptions = []
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
      return
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params?.exceptionDetails?.text ?? 'unknown exception')
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
      const text = (message.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ')
      consoleErrors.push(text)
    }
  }
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const messageId = ++id
      pending.set(messageId, resolve)
      ws.send(JSON.stringify({ id: messageId, method, params }))
    })
  }
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.result?.exceptionDetails) throw new Error(JSON.stringify(response.result.exceptionDetails))
    return response.result?.result?.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Page.navigate', { url })

  let body = ''
  for (let index = 0; index < 60; index += 1) {
    await sleep(500)
    body = await evaluate('document.body?.innerText ?? ""').catch(() => '')
    if (body.includes('Continue') || body.includes('Business butler') || body.includes('生意管家')) break
  }
  await evaluate(`(() => {
    const button = [...document.querySelectorAll('button, a, [role="button"]')]
      .find((element) => (element.textContent || '').trim() === 'Continue')
    if (button) button.click()
    return true
  })()`)
  await sleep(1000)

  const opened = await evaluate(`(() => {
    const button = document.querySelector('button[aria-label="Business butler"], button[aria-label="生意管家"]')
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!opened) throw new Error('没有找到 Business butler 侧栏入口')

  let panelText = ''
  for (let index = 0; index < 40; index += 1) {
    await sleep(500)
    panelText = await evaluate('document.body?.innerText ?? ""').catch(() => '')
    if (panelText.includes('Is the quarter covered?') || panelText.includes('钱够不够')) break
  }
  if (!panelText.includes('Is the quarter covered?') && !panelText.includes('钱够不够')) {
    throw new Error(`首页面板没有渲染：\n${tail(panelText, 15)}`)
  }
  if (!panelText.includes('2026Q4')) throw new Error('首页面板没有显示演示数据的季度')
  if (!panelText.includes('Read-only') && !panelText.includes('只读')) throw new Error('首页面板没有显示只读边界')

  const pageErrorText = ['Could not load the local data.', '无法加载本地数据', 'did not activate', 'ERR_MODULE_NOT_FOUND']
  for (const marker of pageErrorText) {
    if (panelText.includes(marker)) throw new Error(`首页出现错误文本：${marker}`)
  }
  if (exceptions.length > 0) throw new Error(`页面出现未捕获异常：\n${tail(exceptions.join('\n'))}`)
  const relevantConsoleErrors = consoleErrors.filter((line) => /deals-butler|dsh-deals-butler|ERR_MODULE_NOT_FOUND|slot|Cannot read properties/i.test(line))
  if (relevantConsoleErrors.length > 0) throw new Error(`页面控制台错误：\n${tail(relevantConsoleErrors.join('\n'))}`)

  ws.close()
  console.log('page-smoke: ok — isolated harness page opened, Business butler panel rendered, demo snapshot loaded (page render only; visual design still needs a human/browser checklist)')
  try {
    rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  } catch {
    // Chrome may still hold a lock; the OS temp area is the fallback.
  }
}

try {
  await main()
} catch (error) {
  failure = error
  console.error(`page-smoke: failed — ${redact(error instanceof Error ? error.message : String(error))}`)
} finally {
  await stopServer()
  if (chrome !== undefined) chrome.kill('SIGTERM')
  if (keep) {
    console.error(`page-smoke: kept temp home at ${root}`)
  } else {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // Leave the OS temp directory if a child still holds it.
    }
  }
  if (failure !== null) process.exitCode = 1
}
