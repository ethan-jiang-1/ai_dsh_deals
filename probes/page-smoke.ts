#!/usr/bin/env node
/**
 * Repeatable real-page probe against the isolated harness.
 *
 * It creates a throwaway DSH_HOME/profile with tools/harness.ts, starts it
 * through the same start command as the owner (tools/harness.ts start), opens
 * the printed URL in a throwaway headless Chrome profile, dismisses the preview
 * notice, and asserts that the Business butler panel is already the landing
 * view without clicking the sidebar and without a credentials onboarding modal
 * blocking it. It then checks that the panel renders the demo snapshot. It
 * never uses the user's browser profile or a shared/global DSH profile, and it
 * redacts the harness token from logs. It proves "the page opens and renders";
 * it is not a visual design or usability acceptance.
 *
 * With --url <url> it does not create or start a harness: it verifies that
 * already-running URL's landing page (the start-page checks, data drawer and
 * snapshot API; the risk/evidence fixture walkthrough stays with the isolated
 * run). The URL's token is never written down; output still redacts it.
 *
 *   pnpm probe:page
 *   pnpm probe:page --url 'http://127.0.0.1:<port>/?token=...'   # verify a live harness URL
 *   pnpm probe:page --url '<url>' --screenshot-dir /tmp/shots   # + PNG evidence for the live page
 *   pnpm probe:page -- --keep
 */
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { diagnoseAccessFailure, isClientAbortedRequest, parsePageProbeOptions, redactToken } from './page-diagnostics.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs, findChromePath, REPO_ROOT as repoRoot, runChecked, stopProcessTree, tailRedacted, type CapturedScratchDir } from './runtime-fixture.ts'

const harnessTool = join(repoRoot, 'tools', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const explicitDataDir = process.env.PAGE_SMOKE_DATA_DIR?.trim()
const profile = 'business-butler-page-smoke'
const options = parsePageProbeOptions(process.argv.slice(2))
const keep = options.keep
const liveUrl = options.url
const screenshotDir = options.screenshotDir ?? (process.env.PAGE_SMOKE_SCREENSHOT_DIR?.trim() || null)
const timeoutMs = Number(process.env.PAGE_SMOKE_TIMEOUT_MS ?? 90000)
const root = mkdtempSync(join(tmpdir(), 'deals-page-smoke-'))
const home = join(root, 'home')
// Copy demo fixtures into a throwaway temp dir for isolated runs so live Studio
// Save/Reset assertions NEVER mutate the repository's tracked demo workspace.
const tempDataDir = join(root, 'data')
const dataDir = explicitDataDir || (liveUrl === undefined ? tempDataDir : demoDataDir)
if (!explicitDataDir && liveUrl === undefined) {
  cpSync(demoDataDir, tempDataDir, { recursive: true })
}
const env = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: '1' }

let server: any
let chrome
let failure = null
let serverText = ''
const savedScreenshots: string[] = []
let capturedScratches: CapturedScratchDir[] = captureScratchDirs([root])

function redact(text: any) {
  return redactToken(String(text))
}

function tail(text: any, lines = 30) {
  return tailRedacted(String(text), lines)
}

function chromePath() {
  return findChromePath()
}

function run(label: any, command: any, args: any, commandEnv = env) {
  return runChecked(label, command, args, commandEnv)
}

function serverRunning() {
  return server !== undefined && server.exitCode === null && server.signalCode === null
}

async function stopServer() {
  await stopProcessTree(server)
}

async function main() {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('PAGE_SMOKE_TIMEOUT_MS 必须是正数毫秒')
  const chromeBinary = chromePath()
  if (chromeBinary === null) throw new Error('找不到 Chrome；设置 CHROME_PATH 后重试')

  let url
  if (liveUrl === undefined) {
    if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
    run('创建临时 harness', process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile])

    server = spawn(process.execPath, [harnessTool, 'start', '--home', home, '--profile', profile], {
      cwd: repoRoot,
      env,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout.setEncoding('utf8')
    server.stderr.setEncoding('utf8')
    server.stdout.on('data', (chunk: any) => { serverText += chunk })
    server.stderr.on('data', (chunk: any) => { serverText += chunk })

    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
      if (match !== null) { url = match[1]; break }
      if (!serverRunning()) throw new Error(`harness 在启动完成前退出：\n${tail(serverText)}`)
      await sleep(250)
    }
    if (url === undefined) throw new Error(`等待 dsh web 启动超时（${timeoutMs}ms）：\n${tail(serverText)}`)
  } else {
    let parsed
    try {
      parsed = new URL(liveUrl)
    } catch {
      throw new Error('--url 不是合法的 URL')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('--url 必须是 http(s) URL')
    url = liveUrl
  }

  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-page-chrome-'))
  capturedScratches = captureScratchDirs([root, chromeDir])
  chrome = spawn((chromeBinary as any), [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  let chromeErr = ('' as any)
  ;(chrome as any).stderr.setEncoding('utf8')
  ;(chrome as any).stderr.on('data', (chunk: any) => { chromeErr += chunk })
  let browserWs
  for (let index = 0; index < 100 && browserWs === undefined; index += 1) {
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
    if (match !== null) browserWs = match[1]
    else await sleep(100)
  }
  if (browserWs === undefined) throw new Error(`Chrome 没有暴露 DevTools：\n${tail(chromeErr)}`)

  const port = new URL(browserWs).port
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((target: any) => target.type === 'page')
  if (page === undefined) throw new Error('Chrome 没有 page target')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let id = 0
  const pending = new Map<number, (message: any) => void>()
  const consoleErrors: any[] = []
  const exceptions: any[] = []
  const apiResponses: any[] = []
  const networkFailures: any[] = []
  const requestUrls = new Map()
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      (pending.get(message.id) as any)(message)
      pending.delete(message.id)
      return
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params?.exceptionDetails?.text ?? 'unknown exception')
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
      const text = (message.params.args ?? []).map((arg: any) => arg.value ?? arg.description ?? '').join(' ')
      consoleErrors.push(text)
    }
    if (message.method === 'Network.requestWillBeSent') {
      const url = message.params?.request?.url
      if (typeof url === 'string' && url.includes('/deals-butler/')) requestUrls.set(message.params.requestId, url)
    }
    if (message.method === 'Network.responseReceived') {
      const url = message.params?.response?.url
      if (typeof url === 'string' && url.includes('/deals-butler/')) {
        apiResponses.push({ url, status: message.params.response.status })
      }
    }
    if (message.method === 'Network.loadingFailed') {
      const url = requestUrls.get(message.params?.requestId)
      if (typeof url === 'string' && url.includes('/deals-butler/')) {
        if (!isClientAbortedRequest(message.params?.errorText, message.params?.canceled)) {
          networkFailures.push({ url, error: message.params?.errorText ?? 'unknown' })
        }
      }
    }
  }
  function send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    return new Promise<any>((resolve) => {
      const messageId = ++id
      pending.set(messageId, resolve)
      ws.send(JSON.stringify({ id: messageId, method, params }))
    })
  }
  async function evaluate(expression: any) {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.result?.exceptionDetails) throw new Error(JSON.stringify(response.result.exceptionDetails))
    return response.result?.result?.value
  }

  async function waitForText(needles: any, attempts = 20) {
    let text = ''
    for (let index = 0; index < attempts; index += 1) {
      text = await evaluate('document.body?.innerText ?? ""').catch(() => '')
      if (needles.some((needle: any) => text.includes(needle))) return text
      await sleep(250)
    }
    return text
  }

  async function screenshot(name: any) {
    if (screenshotDir === null) return
    const lexDir = resolve(screenshotDir)
    let ancestor = lexDir
    while (!existsSync(ancestor)) {
      const parent = dirname(ancestor)
      if (parent === ancestor) break
      ancestor = parent
    }
    let realDir = lexDir
    try {
      const realAnc = realpathSync(ancestor)
      realDir = ancestor === lexDir ? realAnc : resolve(realAnc, lexDir.slice(ancestor.length + 1))
    } catch { /* fallback to lex */ }
    for (const sc of capturedScratches) {
      if (
        lexDir === sc.lex || lexDir.startsWith(`${sc.lex}${sep}`)
        || realDir === sc.real || realDir.startsWith(`${sc.real}${sep}`)
      ) {
        throw new Error(`screenshotDir 不能位于临时清理目录内：${screenshotDir}`)
      }
    }
    const captured = await send('Page.captureScreenshot', { format: 'png' })
    const data = captured.result?.data
    if (typeof data !== 'string' || data === '') throw new Error(`截图失败：${name}`)
    mkdirSync(screenshotDir, { recursive: true })
    const outPath = join(screenshotDir, name)
    writeFileSync(outPath, Buffer.from(data, 'base64'))
    savedScreenshots.push(outPath)
  }

  async function clickButton(labels: any) {
    return evaluate(`(() => {
      const labels = ${JSON.stringify(labels)};
      const button = [...document.querySelectorAll('button, a, [role="button"]')]
        .find((element) => labels.includes((element.textContent || '').trim()));
      if (!button) return false;
      button.click();
      return true;
    })()`)
  }

  async function closeDrawer() {
    return evaluate(`(() => {
      const button = [...document.querySelectorAll('button')]
        .find((element) => ['Close', '关闭'].includes((element.getAttribute('aria-label') || '').trim()));
      if (!button) return false;
      button.click();
      return true;
    })()`)
  }

  async function assertNoOnboarding() {
    const text = await evaluate('document.body?.innerText ?? ""')
    const blocked = text.includes('Sign in to your DeepSeek account or add an API Key')
      || text.includes('登录 DeepSeek 账号，或添加 API Key')
      || text.includes('Get started') && text.includes('Add API Key')
      || text.includes('开始使用') && text.includes('添加 API Key')
    if (blocked) throw new Error('启动后出现模型登录引导，挡住了生意管家启动页')
  }

  async function dismissWelcome() {
    for (let index = 0; index < 40; index += 1) {
      const state = await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('button')]
          .filter((element) => ['Continue', '继续'].includes((element.textContent || '').trim()));
        const button = buttons.find((element) => !element.disabled && element.getClientRects().length > 0);
        const present = (document.body?.innerText ?? '').includes('Preview Notice');
        if (!button) return { present, clicked: false };
        button.click();
        return { present, clicked: true };
      })()`)
      if (!state.present) return true
      await sleep(state.clicked ? 300 : 200)
    }
    const text = await evaluate('document.body?.innerText ?? ""')
    throw new Error(`Preview Notice 没有关闭：\n${tail(text, 12)}`)
  }

  // The launch URL is also clicked from another local DSH Web page (another
  // port). Firefox labels that link click same-site and the token exchange's
  // 303 cross-site, which used to hit DSH's Host/Origin fence (403 forbidden).
  // The host answers that one shape with a same-origin bootstrap; exercise it
  // in the real browser before the direct-open checks below.
  async function enterFromCrossSiteLink(targetUrl: string) {
    const escaped = targetUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    const html = '<!doctype html><meta charset="utf-8"><title>chat-like page</title>'
      + `<h1>chat-like page</h1><a id="link" href="${escaped}">open harness</a>`
    const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html)
    const navigation = await send('Page.navigate', { url: dataUrl })
    if (typeof navigation.result?.errorText === 'string' && navigation.result.errorText !== '') {
      throw new Error(`打开跨站入口测试页失败：${navigation.result.errorText}`)
    }
    let clicked = false
    for (let index = 0; index < 40 && !clicked; index += 1) {
      clicked = await evaluate(`(() => {
        const link = document.getElementById('link');
        if (!link) return false;
        link.click();
        return true;
      })()`).catch(() => false)
      if (!clicked) await sleep(100)
    }
    if (!clicked) throw new Error('跨站入口测试页没有可点击的启动链接')
    let text = ''
    for (let index = 0; index < 80; index += 1) {
      await sleep(500)
      text = await evaluate('document.body?.innerText ?? ""').catch(() => '')
      const failure = diagnoseAccessFailure(text)
      if (failure !== undefined) throw new Error(`从另一个本地页面点击启动 URL 没有进入生意管家：${failure}`)
      if (text.includes('Is the quarter covered?') || text.includes('钱够不够')) return
    }
    throw new Error(`从另一个本地页面点击启动 URL 没有到达生意管家首屏：\n${tail(text, 15)}`)
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await enterFromCrossSiteLink(url)
  const navigation = await send('Page.navigate', { url })
  if (typeof navigation.result?.errorText === 'string' && navigation.result.errorText !== '') {
    throw new Error(`打开 URL 失败：${navigation.result.errorText}`)
  }

  let body = ''
  let accessFailure
  for (let index = 0; index < 60; index += 1) {
    await sleep(500)
    body = await evaluate('document.body?.innerText ?? ""').catch(() => '')
    accessFailure = diagnoseAccessFailure(body)
    if (accessFailure !== undefined) break
    if (body.includes('Continue') || body.includes('Business butler') || body.includes('生意管家')
      || body.includes('Is the quarter covered?') || body.includes('钱够不够')) break
  }
  if (accessFailure !== undefined) throw new Error(accessFailure)
  await dismissWelcome()
  await sleep(1200)
  await dismissWelcome()
  await assertNoOnboarding()

  let panelText = ''
  for (let index = 0; index < 40; index += 1) {
    await sleep(500)
    panelText = await evaluate('document.body?.innerText ?? ""').catch(() => '')
    if (panelText.includes('Is the quarter covered?') || panelText.includes('钱够不够')) break
  }
  if (!panelText.includes('Is the quarter covered?') && !panelText.includes('钱够不够')) {
    throw new Error(`启动后首屏不是生意管家首页（没有点击侧栏）：\n${tail(panelText, 15)}`)
  }
  const snapshotProbe = await evaluate(`(async () => {
    const response = await fetch('/deals-butler/snapshot');
    const payload = await response.json().catch(() => null);
    return {
      status: response.status,
      ok: payload?.ok === true,
      demo: payload?.demo === true,
      dataDir: typeof payload?.dataDir === 'string' ? payload.dataDir : null,
      quarter: typeof payload?.quarter === 'string' ? payload.quarter : null,
      archetypeIds: Array.isArray(payload?.archetypes?.blueprints)
        ? payload.archetypes.blueprints.map((b) => b?.id).filter((id) => typeof id === 'string')
        : [],
    };
  })()`).catch((error) => ({ error: String(error) }))
  if (snapshotProbe === undefined || snapshotProbe.error !== undefined || snapshotProbe.ok !== true) {
    throw new Error(`页面没有读到可用的 /deals-butler/snapshot：${JSON.stringify(snapshotProbe ?? null)}`)
  }
  const expectedArchetypeIds = [
    'fixed-delivery',
    'trade-epc',
    'recurring-saas',
    'time-material',
    'milestone-mfg',
    'composite',
    'general-fallback',
  ]
  const actualArchetypeIds = Array.isArray(snapshotProbe.archetypeIds) ? snapshotProbe.archetypeIds : []
  if (
    actualArchetypeIds.length !== expectedArchetypeIds.length
    || !expectedArchetypeIds.every((id) => actualArchetypeIds.includes(id))
  ) {
    throw new Error(`/deals-butler/snapshot 缺少完整 6+1 类单型蓝图：期望 ${expectedArchetypeIds.join('、')}，实际 ${actualArchetypeIds.join('、') || '无'}`)
  }
  const expectedQuarter = snapshotProbe.quarter ?? '2026Q4'
  if (!panelText.includes(expectedQuarter)) throw new Error(`首页面板没有显示数据的季度 ${expectedQuarter}`)
  if (!panelText.includes('Read-only') && !panelText.includes('只读')) throw new Error('首页面板没有显示只读边界')
  if (!panelText.includes('Which deals are at risk?') && !panelText.includes('哪单要出事')) throw new Error('首页没有显示第二问')
  if (!panelText.includes('Can this quote be accepted?') && !panelText.includes('这笔报价能不能接')) throw new Error('首页没有显示第三问')
  if (snapshotProbe.demo) {
    if (!panelText.includes('Demo data') && !panelText.includes('演示数据')) throw new Error('首页没有显示演示数据标记')
    if (!panelText.includes('This is example data') && !panelText.includes('示例数据')) throw new Error('首页没有解释演示数据来自哪里')
  }
  await dismissWelcome()
  await assertNoOnboarding()
  await screenshot('01-home.png')

  const expectedDataDir = snapshotProbe.dataDir ?? dataDir
  const openedData = await clickButton(['Data & basis', '数据与口径'])
  if (!openedData) throw new Error('没有找到数据与口径入口')
  const dataText = await waitForText([expectedDataDir])
  if (!dataText.includes(expectedDataDir)) throw new Error('数据与口径抽屉没有显示当前数据目录')
  if (!dataText.includes('Read information') && !dataText.includes('读取信息')) throw new Error('数据与口径抽屉没有读取信息')
  if (process.env.PAGE_SMOKE_SCROLL_DRAWER === '1') {
    await evaluate(`(() => { const element = document.querySelector('.dbt-drawer-content'); if (!element) return false; element.scrollTop = element.scrollHeight; return true; })()`)
    await sleep(200)
  }
  await sleep(350)
  await screenshot('01-data-drawer.png')
  if (!(await closeDrawer())) throw new Error('没有找到抽屉关闭按钮')

  if (liveUrl === undefined) {
    const openedRisk = await evaluate(`(() => {
      const heading = [...document.querySelectorAll('h2')]
        .find((element) => ['Which deals are at risk?', '哪单要出事'].includes((element.textContent || '').trim()));
      if (!heading) return false;
      const button = heading.closest('section')?.querySelector('button[aria-expanded]');
      if (!button) return false;
      button.click();
      return true;
    })()`)
    if (!openedRisk) throw new Error('没有找到风险分区的展开按钮')
    await sleep(250)
    const openedEvidence = await evaluate(`(() => {
      const heading = [...document.querySelectorAll('h2')]
        .find((element) => ['Which deals are at risk?', '哪单要出事'].includes((element.textContent || '').trim()));
      if (!heading) return false;
      const article = heading.closest('section')?.querySelector('article');
      const button = article?.querySelector('button');
      if (!button) return false;
      button.click();
      return true;
    })()`)
    if (!openedEvidence) throw new Error('没有找到商机证据按钮')
    const evidenceText = await waitForText(['Table row read', '表格行已读', 'Original excerpt verified', '原文摘录已核对'])
    if (!evidenceText.includes('Table row read') && !evidenceText.includes('表格行已读')
      && !evidenceText.includes('Original excerpt verified') && !evidenceText.includes('原文摘录已核对')) {
      throw new Error(`证据抽屉没有显示来源类型：\n${tail(evidenceText, 15)}`)
    }
    if (!evidenceText.includes('Open original') && !evidenceText.includes('打开原文')) {
      throw new Error('证据抽屉没有打开原文入口')
    }
    await sleep(350)
    await screenshot('01-risk-evidence.png')

    if (!(await clickButton(['Open original', '打开原文']))) throw new Error('没有找到打开原文按钮')
    const originalText = await waitForText(['客户技术与采购参加'])
    if (!originalText.includes('客户技术与采购参加')) {
      throw new Error(`原文预览没有显示真实原文：\n${tail(originalText, 15)}`)
    }
    await sleep(350)
    await screenshot('03-evidence-original.png')
    if (!(await clickButton(['Close original', '收起原文']))) throw new Error('没有找到收起原文按钮')
    for (let index = 0; index < 20; index += 1) {
      const collapsed = await evaluate('document.body?.innerText ?? ""')
      if (!collapsed.includes('客户技术与采购参加')) break
      await sleep(150)
    }
    await closeDrawer()

    // V7.2 Dual-Mode Isolation + Live Studio Save/Reset + Responsive Overflow checks
    const frontDeskCheck = await evaluate(`(() => ({
      hasHub: Boolean(document.querySelector('[data-testid="deals-config-hub"]')),
      sliderCount: document.querySelectorAll('input[type="range"]').length,
      overflow1440: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }))()`)
    if (frontDeskCheck.hasHub) throw new Error('前台首屏不应直接暴露后台规程工作室面板')
    if (frontDeskCheck.sliderCount > 0) throw new Error('前台首屏不应泄露任何配置滑块')
    if (frontDeskCheck.overflow1440) throw new Error('前台首屏 1440px 出现横向溢出')

    const openedDock = await evaluate(`(() => {
      const btn = document.querySelector('[data-testid="deals-ledger-dock"] button');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedDock) throw new Error('没有找到左下角规程工作室入口')
    for (let i = 0; i < 30; i += 1) {
      const ready = await evaluate(`Boolean(document.querySelector('[data-testid="studio-mode-topbar"]'))`)
      if (ready) break
      await sleep(150)
    }
    const studioEntered = await evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]') && document.querySelector('[data-testid="studio-mode-topbar"]'))`)
    if (!studioEntered) throw new Error('进入后台工作室后未显示隔离深色顶栏')

    await evaluate(`document.querySelector('[data-testid="config-hub-tab-rules"]')?.click()`)
    for (let i = 0; i < 30; i += 1) {
      const ready = await evaluate(`Boolean(document.querySelector('[data-testid="archetype-hub-view"]'))`)
      if (ready) break
      await sleep(150)
    }
    const pickedMfg = await evaluate(`(() => {
      const card = document.querySelector('[data-testid="archetype-card-milestone-mfg"]');
      if (!card) return false;
      card.click();
      return true;
    })()`)
    if (!pickedMfg) throw new Error('后台工作室缺少 05-milestone-mfg 卡片')
    await sleep(200)
    const clickedStep = await evaluate(`(() => {
      const step = document.querySelector('[data-testid="studio-step-card-moq-tooling-audit"]');
      if (!step) return false;
      step.click();
      return true;
    })()`)
    if (!clickedStep) throw new Error('后台工作室 05 缺少可点击岗位卡片 moq-tooling-audit')
    await sleep(150)
    const inspectorOpen = await evaluate(`Boolean(document.querySelector('[data-testid="studio-step-inspector"]'))`)
    if (!inspectorOpen) throw new Error('点击岗位卡后未展开关卡详情检视器')

    await evaluate(`document.querySelector('[data-testid="studio-subtab-customize"]')?.click()`)
    for (let i = 0; i < 20; i += 1) {
      const ready = await evaluate(`Boolean(document.querySelector('[data-testid="studio-save-btn"]'))`)
      if (ready) break
      await sleep(150)
    }
    const adjusted = await evaluate(`(() => {
      const input = document.querySelector('[data-testid="arch-input-milestone-mfg-floorMarginBps"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(input, '1900');
      else input.value = '1900';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    if (!adjusted) throw new Error('未找到 05 毛利率底线输入框')
    await sleep(150)
    await evaluate(`document.querySelector('[data-testid="studio-save-btn"]')?.click()`)
    let savedOk = false
    for (let i = 0; i < 40; i += 1) {
      savedOk = await evaluate(`(() => {
        const b = document.querySelector('[data-testid="studio-persist-banner"]');
        return Boolean(b && b.className.includes('ok'));
      })()`)
      if (savedOk) break
      await sleep(150)
    }
    if (!savedOk) throw new Error('后台工作室点击保存未成功生效')

    // Confirm real snapshot reflects saved override
    const afterSaveSnap = await evaluate(`(async () => {
      const r = await fetch('/deals-butler/snapshot');
      const p = await r.json();
      const bp = p?.archetypes?.blueprints?.find((b) => b.id === 'milestone-mfg');
      return bp?.thresholds?.floorMarginBps ?? null;
    })()`)
    if (afterSaveSnap !== 1900) throw new Error(`保存后重拉快照未见 floorMarginBps=1900，实际=${afterSaveSnap}`)

    // Reset back to factory default and verify clean restoration
    await evaluate(`document.querySelector('[data-testid="studio-reset-btn"]')?.click()`)
    let resetOk = false
    for (let i = 0; i < 40; i += 1) {
      resetOk = await evaluate(`(() => {
        const b = document.querySelector('[data-testid="studio-persist-banner"]');
        return Boolean(b && b.className.includes('ok') && (b.textContent || '').includes('默认'));
      })()`)
      if (resetOk) break
      await sleep(150)
    }
    if (!resetOk) throw new Error('后台工作室点击恢复出厂默认未成功')

    const studioOverflow = await evaluate(`document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`)
    if (studioOverflow) throw new Error('后台工作室 1440px 出现横向溢出')
    await screenshot('04-backstage-studio.png')

    // Exit Studio cleanly back to Front-Desk
    await evaluate(`document.querySelector('[data-testid="config-hub-return-btn"]')?.click()`)
    await sleep(250)
    const exitedClean = await evaluate(`!document.querySelector('[data-testid="studio-mode-topbar"]')`)
    if (!exitedClean) throw new Error('点击返回日常审单后未退出后台工作室')

    // 390px narrow mobile check
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await sleep(250)
    const narrowOverflow = await evaluate(`document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`)
    if (narrowOverflow) throw new Error('前台 390px 窄屏出现横向溢出')
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  }

  const pageErrorText = ['Could not load the local data.', '无法加载本地数据', 'did not activate', 'ERR_MODULE_NOT_FOUND']
  for (const marker of pageErrorText) {
    if (panelText.includes(marker)) throw new Error(`首页出现错误文本：${marker}`)
  }
  if (exceptions.length > 0) throw new Error(`页面出现未捕获异常：\n${tail(exceptions.join('\n'))}`)
  const relevantConsoleErrors = consoleErrors.filter((line) => /deals-butler|dsh-deals-butler|ERR_MODULE_NOT_FOUND|slot|Cannot read properties/i.test(line))
  if (relevantConsoleErrors.length > 0) throw new Error(`页面控制台错误：\n${tail(relevantConsoleErrors.join('\n'))}`)
  const apiErrors = apiResponses.filter((item) => item.status >= 400)
  if (apiErrors.length > 0) throw new Error(`/deals-butler/ API 返回错误：\n${tail(JSON.stringify(apiErrors))}`)
  if (networkFailures.length > 0) throw new Error(`/deals-butler/ 网络请求失败：\n${tail(JSON.stringify(networkFailures))}`)
  if (!apiResponses.some((item) => item.url.includes('/deals-butler/snapshot') && item.status === 200)) {
    throw new Error('没有观察到 /deals-butler/snapshot 200')
  }
  if (liveUrl === undefined && !apiResponses.some((item) => item.url.includes('/deals-butler/evidence') && item.status === 200)) {
    throw new Error('没有观察到 /deals-butler/evidence 200')
  }

  ws.close()
  if (liveUrl === undefined) {
    console.log('page-smoke: ok — isolated harness started through the owner start command; the Business butler panel was the landing view without a sidebar click or credentials onboarding; brief, demo banner, data drawer, risk evidence drawer and original evidence preview rendered; console/exceptions and /deals-butler/ API 200 monitored (page render only; visual design still needs a human/browser checklist)')
  } else {
    console.log('page-smoke: ok (live URL) — the already-running harness landing view rendered without a sidebar click or credentials onboarding; brief, data drawer and /deals-butler/snapshot 200 monitored with no console exceptions or /deals-butler/ API errors (start-page verification only; the isolated probe keeps the full fixture walkthrough; visual design still needs a human/browser checklist)')
  }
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
  if (chrome !== undefined) (chrome as any).kill('SIGTERM')
  if (keep && liveUrl === undefined) {
    console.error(`page-smoke: kept temp home at ${root}`)
  } else {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // Leave the OS temp directory if a child still holds it.
    }
  }
  if (failure === null && savedScreenshots.length > 0) {
    try {
      assertEvidenceSurvivedCleanup(savedScreenshots, capturedScratches)
    } catch (err) {
      failure = err
      console.error(`page-smoke: failed — ${redact(err instanceof Error ? err.message : String(err))}`)
    }
  }
  if (failure !== null) process.exitCode = 1
}
