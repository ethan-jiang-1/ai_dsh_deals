#!/usr/bin/env node
/**
 * Inspect the real Business butler page in a throwaway harness or an existing
 * harness URL. This is the exploration companion to page-smoke: it does not
 * assume demo data, lets the caller pick a built-in failure fixture or a custom
 * data directory, prints the rendered body text, optionally takes screenshots,
 * and can exercise the real offline Refresh path.
 *
 *   node probes/browser/page-inspect.ts --fixture empty-dir --expect "No business data"
 *   node probes/browser/page-inspect.ts --fixture missing-opportunities --expect "No amount or stage changes"
 *   node probes/browser/page-inspect.ts --fixture missing-opportunities --expand-all --expect "No amount or stage changes"
 *   node probes/browser/page-inspect.ts --data-dir /tmp/custom-data --screenshot-dir /tmp/shots
 *   node probes/browser/page-inspect.ts --url 'http://127.0.0.1:<port>/?token=...' --json
 *   node probes/browser/page-inspect.ts --fixture missing-dir --offline-refresh --expect-after "Could not"
 *
 * Built-in fixtures: demo, empty-dir, missing-dir, missing-opportunities,
 * missing-quotes. Fixtures other than demo are copies/empty directories under
 * a temp root; the repository fixture is never modified. `--demo` forces the
 * demo fact for a custom data directory; it is off by default for customs.
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { diagnoseAccessFailure, redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs, stopProcessTree } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const profile = 'page-inspect'

const parsed = parseArgs({
  args: process.argv.slice(2),
  options: {
    fixture: { type: 'string' },
    'data-dir': { type: 'string' },
    demo: { type: 'boolean' },
    url: { type: 'string' },
    'screenshot-dir': { type: 'string' },
    expect: { type: 'string', multiple: true },
    reject: { type: 'string', multiple: true },
    'expect-after': { type: 'string', multiple: true },
    'reject-after': { type: 'string', multiple: true },
    'expand-all': { type: 'boolean' },
    'offline-refresh': { type: 'boolean' },
    'timeout-ms': { type: 'string' },
    json: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
  allowPositionals: false,
})

if (parsed.values.help === true) {
  console.log('用法：node probes/browser/page-inspect.ts [--fixture <demo|empty-dir|missing-dir|missing-opportunities|missing-quotes|imperfect-reality> | --data-dir <dir> | --url <url>] [--demo] [--expand-all] [--expect <text>]... [--reject <text>]... [--offline-refresh] [--expect-after <text>]... [--screenshot-dir <dir>] [--json]')
  process.exit(0)
}

const values = parsed.values
if (values.url !== undefined && (values.fixture !== undefined || values['data-dir'] !== undefined || values.demo === true)) {
  console.error('--url 不能和 --fixture/--data-dir/--demo 同时使用')
  process.exit(2)
}
if (values.fixture !== undefined && values['data-dir'] !== undefined) {
  console.error('--fixture 不能和 --data-dir 同时使用')
  process.exit(2)
}
if (values['expect-after'] !== undefined || values['reject-after'] !== undefined) {
  if (values['offline-refresh'] !== true) {
    console.error('--expect-after/--reject-after 需要配合 --offline-refresh')
    process.exit(2)
  }
}
const timeoutMs = Number(values['timeout-ms'] ?? 120000)
if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
  console.error('--timeout-ms 必须是正数毫秒')
  process.exit(2)
}
const fixtureNames = new Set(['demo', 'empty-dir', 'missing-dir', 'missing-opportunities', 'missing-quotes', 'imperfect-reality'])
const fixtureName = values.fixture ?? (values['data-dir'] === undefined && values.url === undefined ? 'demo' : undefined)
if (fixtureName !== undefined && !fixtureNames.has(fixtureName)) {
  console.error(`未知 fixture：${fixtureName}（可用：${[...fixtureNames].join(', ')}）`)
  process.exit(2)
}

const root = mkdtempSync(join(tmpdir(), 'deals-page-inspect-'))
const home = join(root, 'home')
const chromeDir = join(root, 'chrome')
const dataRoot = join(root, 'data')
let server: any
let chrome
let serverText = ''

function tail(text: any, lines = 30) {
  return redactToken(String(text)).split('\n').slice(-lines).join('\n')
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
    if (candidate!.includes('/') && existsSync((candidate as any))) return candidate
    const found = spawnSync('which', [(candidate as any)], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim() !== '') return found.stdout.trim()
  }
  return null
}

function prepareFixture(name: any) {
  if (name === 'demo') return { dataDir: demoDataDir, demo: true }
  if (name === 'empty-dir') {
    mkdirSync(dataRoot, { recursive: true })
    return { dataDir: dataRoot, demo: false }
  }
  if (name === 'missing-dir') return { dataDir: join(root, 'missing', '生意管家'), demo: false }
  cpSync(demoDataDir, dataRoot, { recursive: true })
  if (name === 'imperfect-reality') {
    mkdirSync(join(dataRoot, '财务'), { recursive: true })
    writeFileSync(
      join(dataRoot, '财务', '应收对账.csv'),
      '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,双轨对账演示\n',
      'utf8',
    )
    mkdirSync(join(dataRoot, '原始资料', 'L1'), { recursive: true })
    writeFileSync(
      join(dataRoot, '原始资料', 'L1', '来源状态.json'),
      JSON.stringify({ source: '邮箱与会议纪要导出', lastSyncAt: '2026-12-09T09:00:00Z', lastCoveredDate: '2026-12-09' }),
      'utf8',
    )
    return { dataDir: dataRoot, demo: false }
  }
  const remove = name === 'missing-opportunities'
    ? ['销售/商机表.csv', '销售/商机表.xlsx']
    : ['报价/报价单.csv', '报价/报价单.xlsx']
  for (const file of remove) rmSync(join(dataRoot, file), { force: true })
  return { dataDir: dataRoot, demo: false }
}

async function stopServer() {
  await stopProcessTree(server)
}

async function main() {
  const fixture = fixtureName === undefined
    ? (values['data-dir'] === undefined ? null : { dataDir: resolve(String(values['data-dir'])), demo: values.demo === true })
    : prepareFixture(fixtureName)
  const dataDir = fixture?.dataDir
  const demo = fixture?.demo === true
  const environment = {
    ...process.env,
    DSH_HOME: home,
    ...(dataDir === undefined ? {} : { DEALS_DATA_DIR: dataDir }),
    ...(dataDir === undefined ? {} : { DEALS_DEMO: demo ? '1' : '0' }),
  }

  let url = values.url
  if (url === undefined) {
    if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
    const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile], { cwd: repoRoot, env: environment, encoding: 'utf8' })
    if (setup.status !== 0) throw new Error(`创建临时 harness 失败：\n${tail(`${setup.stdout}\n${setup.stderr}`)}`)
    server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile], {
      cwd: repoRoot,
      env: environment,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout.setEncoding('utf8')
    server.stderr.setEncoding('utf8')
    server.stdout.on('data', (chunk: any) => { serverText += chunk })
    server.stderr.on('data', (chunk: any) => { serverText += chunk })
    const matchedUrl = await waitFor<string>(
      () => {
        const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
        if (match !== null) return match[1]
        if (server.exitCode !== null || server.signalCode !== null) throw new Error(`harness 在启动前退出：\n${tail(serverText)}`)
        return false
      },
      { timeoutMs, intervalMs: 250, label: 'dsh web URL' },
    ).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.startsWith('waitFor:')) throw new Error(`等待 dsh web 启动超时（${timeoutMs}ms）：\n${tail(serverText)}`)
      throw err
    })
    url = matchedUrl
  }

  const chromeBinary = chromePath()
  if (chromeBinary === null) throw new Error('找不到 Chrome；设置 CHROME_PATH 后重试')
  chrome = spawn((chromeBinary as any), [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ('' as any)
  ;(chrome as any).stderr.setEncoding('utf8')
  ;(chrome as any).stderr.on('data', (chunk: any) => { chromeErr += chunk })
  const browserWs = await waitFor<string>(
    () => {
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
      return match ? match[1] : false
    },
    { timeoutMs: 10_000, intervalMs: 100, label: 'Chrome DevTools WS' },
  ).catch(() => undefined)
  if (browserWs === undefined) throw new Error(`Chrome 没有暴露 DevTools：\n${tail(chromeErr)}`)
  const port = new URL(browserWs).port
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((target: any) => target.type === 'page')
  if (page === undefined) throw new Error('Chrome 没有 page target')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolvePromise, rejectPromise) => { ws.onopen = resolvePromise; ws.onerror = rejectPromise })
  let nextId = 0
  const pending = new Map<number, (message: any) => void>()
  let expectingOfflineFailure = false
  const runtimeGuard = new PageRuntimeGuard({
    consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text),
    httpErrorFilter: (reqUrl) => !expectingOfflineFailure && reqUrl.includes('/deals-butler/'),
    redact: redactToken,
  })
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id !== undefined && pending.has(message.id)) {
      (pending.get(message.id) as any)(message)
      pending.delete(message.id)
      return
    }
    runtimeGuard.observe(message)
  }
  function send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    return new Promise((resolvePromise) => {
      const id = ++nextId
      pending.set(id, resolvePromise)
      ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async function evaluate(expression: any) {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.result?.exceptionDetails) throw new Error(JSON.stringify(response.result.exceptionDetails))
    return response.result?.result?.value
  }
  async function dismissWelcome() {
    await dismissWelcomeNotice(evaluate, values.url === undefined
      ? { acknowledged: () => welcomeNoticeAcknowledged(home, profile) }
      : {})
  }
  async function screenshot(name: any) {
    const screenshotDir = values['screenshot-dir'] === undefined ? undefined : resolve(String(values['screenshot-dir']))
    if (screenshotDir === undefined) return undefined
    mkdirSync(screenshotDir, { recursive: true })
    const captured = await send('Page.captureScreenshot', { format: 'png' })
    const data = captured.result?.data
    if (typeof data !== 'string' || data === '') throw new Error(`截图失败：${name}`)
    const path = join(screenshotDir, name)
    writeFileSync(path, Buffer.from(data, 'base64'))
    return path
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  const navigation = await send('Page.navigate', { url })
  if (typeof navigation.result?.errorText === 'string' && navigation.result.errorText !== '') {
    throw new Error(`打开 URL 失败：${navigation.result.errorText}`)
  }
  let text = ''
  await waitFor(
    async () => {
      text = await evaluate('document.body?.innerText ?? ""').catch(() => '')
      const diagnosis = diagnoseAccessFailure(text)
      if (diagnosis !== undefined) throw new Error(diagnosis)
      return text.includes('Business butler') || text.includes("This week's three questions") || text.includes('生意管家')
    },
    { timeoutMs: 30_000, intervalMs: 250, label: '生意管家 page load' },
  ).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err)
    if (!msg.startsWith('waitFor:')) throw err
  })
  if (!text.includes('Business butler') && !text.includes('This week\'s three questions') && !text.includes('生意管家')) {
    throw new Error(`页面没有进入生意管家：\n${tail(text)}`)
  }
  await dismissWelcome()
  await waitForFrames(evaluate, 3)
  await dismissWelcome()
  await waitForDom(
    evaluate,
    `(() => {
      const body = document.body?.innerText ?? '';
      return !body.includes('正在读取本地数据') && !body.includes('Reading local data')
        && !body.includes('读取中…') && !body.includes('Loading…');
    })()`,
    { timeoutMs: 20_000, intervalMs: 250, label: 'page-inspect loading settle' },
  ).catch(() => {})
  if (values['expand-all'] === true) {
    await evaluate(`(() => {
      for (const button of document.querySelectorAll('button.dbt-expand-btn[aria-expanded="false"]')) button.click();
      for (const details of document.querySelectorAll('details')) details.open = true;
      return true;
    })()`)
    await waitForFrames(evaluate, 3)
  }
  if (values.expect !== undefined && values.expect.length > 0) {
    const expectedJson = JSON.stringify(values.expect)
    await waitForDom(
      evaluate,
      `(() => { const body = document.body?.innerText ?? ''; return ${expectedJson}.every((n) => body.includes(n)); })()`,
      { timeoutMs: 20_000, intervalMs: 250, label: 'expected text' },
    ).catch(() => {})
  }
  const initialText = await evaluate('document.body?.innerText ?? ""')
  const screenshots = []
  const homeShot = await screenshot('home.png')
  if (homeShot !== undefined) screenshots.push(homeShot)
  let afterText = null
  if (values['offline-refresh'] === true) {
    expectingOfflineFailure = true
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
    await waitForFrames(evaluate, 2)
    const clicked = await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find((element) => ['Refresh', '重新读取'].includes((element.textContent || '').trim()));
      if (!button) return false;
      button.click();
      return true;
    })()`)
    if (clicked !== true) throw new Error('页面没有找到 Refresh 按钮')
    await waitForDom(
      evaluate,
      `(() => {
        const body = document.body?.innerText ?? '';
        const expected = ${JSON.stringify(values['expect-after'] ?? [])};
        if (expected.length > 0 && expected.every((n) => body.includes(n))) return true;
        return /Could not|刷新失败|未读取|离线|连接失败|network|fetch/i.test(body);
      })()`,
      { timeoutMs: 10_000, intervalMs: 150, label: 'offline refresh outcome' },
    ).catch(() => {})
    await dismissWelcome()
    afterText = await evaluate('document.body?.innerText ?? ""')
    const afterShot = await screenshot('after-refresh.png')
    if (afterShot !== undefined) screenshots.push(afterShot)
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    expectingOfflineFailure = false
  }
  ws.close()

  const runtimeIssues = runtimeGuard.list().map((issue) => `${issue.kind}: ${issue.text}`)
  const failures = []
  for (const needle of values.expect ?? []) if (!initialText.includes(needle)) failures.push(`缺少期望文本：${needle}`)
  for (const needle of values.reject ?? []) if (initialText.includes(needle)) failures.push(`出现了禁止文本：${needle}`)
  for (const needle of values['expect-after'] ?? []) if (afterText === null || !afterText.includes(needle)) failures.push(`操作后缺少期望文本：${needle}`)
  for (const needle of values['reject-after'] ?? []) if (afterText !== null && afterText.includes(needle)) failures.push(`操作后出现禁止文本：${needle}`)
  if (runtimeIssues.length > 0) failures.push(`页面运行态异常：${runtimeIssues.join('; ')}`)

  const report = {
    fixture: values.url === undefined ? (fixtureName ?? 'custom-data-dir') : 'live-url',
    demo,
    expandedAll: values['expand-all'] === true,
    action: values['offline-refresh'] === true ? 'offline-refresh' : null,
    expectationsFailed: failures,
    initialText,
    afterText,
    screenshots,
    exceptions: runtimeIssues,
  }
  capturedEvidenceFiles.push(...screenshots)
  if (values.json === true) console.log(JSON.stringify(report, null, 2))
  else {
    console.log(`page-inspect: ${report.fixture}${report.action === null ? '' : ` (${report.action})`}; expectations ${failures.length === 0 ? 'ok' : 'FAILED'}`)
    console.log('=== initial body ===')
    console.log(initialText)
    if (afterText !== null) {
      console.log('=== after action body ===')
      console.log(afterText)
    }
    if (screenshots.length > 0) console.log(`screenshots: ${screenshots.join(', ')}`)
    for (const failure of failures) console.error(`✗ ${failure}`)
  }
  if (failures.length > 0) process.exitCode = 1
}

const capturedEvidenceFiles: string[] = []
try {
  await main()
} catch (error) {
  console.error(`page-inspect: failed — ${redactToken(error instanceof Error ? error.message : String(error))}`)
  process.exitCode = 1
} finally {
  await stopServer()
  await stopProcessTree(chrome)
  const scratchSnapshot = captureScratchDirs([root, chromeDir])
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  } catch {
    // Chrome may still hold a lock; the OS temp area is the fallback.
  }
  if (capturedEvidenceFiles.length > 0) {
    assertEvidenceSurvivedCleanup(capturedEvidenceFiles, scratchSnapshot)
  }
}
