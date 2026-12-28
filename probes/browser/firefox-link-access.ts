#!/usr/bin/env node
/**
 * Firefox end-to-end probe for the "chat link → 403 forbidden" failure class.
 *
 * It reproduces the path a user takes in the DSH Web chat: another local page
 * holds a link to the harness URL and the link is clicked with real user
 * activation (WebDriver BiDi script.evaluate userActivation). In Firefox that
 * navigation runs into DSH's Host/Origin fence and returns the bare 403
 * `forbidden` page; navigating the same URL directly (as `pnpm start --open`
 * does) must reach the 生意管家 landing page. It then saves screenshots of
 * both outcomes when --screenshot-dir is given.
 *
 * Use it after `pnpm start --open` with the URL that start printed. It is a
 * manual evidence probe, not a gate: it needs a local Firefox and never touches
 * the user's Firefox profile (throwaway --profile). The token stays out of the
 * logs; errors run through redactToken.
 *
 *   pnpm probe:firefox-link --url 'http://127.0.0.1:<port>/?token=...'
 *   pnpm probe:firefox-link --url '<url>' --screenshot-dir /tmp/firefox-shots
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { classifyLinkAccessPage, isLoadedLandingPage, parseLinkAccessProbeOptions, type LinkAccessPageKind } from '../shared/link-access-diagnostics.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { waitFor } from '../shared/wait-for.ts'

const options = parseLinkAccessProbeOptions(process.argv.slice(2))
const url = options.url as string
const target = new URL(url)
const firefoxBinary = options.firefoxPath
  ?? process.env.FIREFOX_PATH?.trim()
  ?? (process.platform === 'darwin' ? '/Applications/Firefox.app/Contents/MacOS/firefox' : 'firefox')
const profile = mkdtempSync(join(tmpdir(), 'deals-firefox-link-'))
const screenshotDir = options.screenshotDir === undefined ? null : options.screenshotDir

let firefox: ChildProcess | undefined
let server: Server | undefined
let socket: WebSocket | undefined
let sessionStarted = false
let nextId = 0
interface BidiMessage {
  readonly id?: number
  readonly type?: string
  readonly message?: string
  readonly error?: string
  readonly __error?: string
  readonly result?: {
    readonly type?: string
    readonly data?: unknown
    readonly contexts?: BidiContext[]
    readonly result?: { readonly value?: unknown }
  }
}

interface BidiContext {
  readonly context: string
  readonly url?: string
  readonly children?: BidiContext[]
}

const pending = new Map<number, (message: BidiMessage) => void>()

/** Send one BiDi command; reject on an error response or its own deadline. */
function send(method: string, params: Record<string, unknown> = {}, timeoutMs = 15000): Promise<BidiMessage> {
  return new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, resolve)
    setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      reject(new Error(`WebDriver BiDi 命令超时：${method}`))
    }, timeoutMs)
    socket!.send(JSON.stringify({ id, method, params }))
  })
}

function flatten(contexts: readonly BidiContext[]): BidiContext[] {
  const out: BidiContext[] = []
  for (const entry of contexts) {
    out.push(entry)
    if (Array.isArray(entry.children)) out.push(...flatten(entry.children))
  }
  return out
}

async function getTree(): Promise<BidiContext[]> {
  return flatten((await send('browsingContext.getTree', {})).result?.contexts ?? [])
}

/** Run an expression in a browsing context and return its string value. */
async function evaluate(context: string, expression: string, userActivation = false): Promise<string> {
  const response = await send('script.evaluate', {
    expression, target: { context }, awaitPromise: true, resultOwnership: 'none', userActivation,
  }, 30000)
  const inner = response.result
  if (inner?.type !== 'success') throw new Error(`script.evaluate 失败：${JSON.stringify(inner).slice(0, 500)}`)
  return String(inner.result?.value ?? '')
}

async function pageText(context: string): Promise<string> {
  return evaluate(context, 'document.body ? document.body.innerText : ""')
}

async function capture(context: string, name: string): Promise<void> {
  if (screenshotDir === null) return
  mkdirSync(screenshotDir, { recursive: true })
  const response = await send('browsingContext.captureScreenshot', { context }, 30000)
  const data = response.result?.data
  if (typeof data !== 'string' || data === '') throw new Error(`截图失败：${name}`)
  writeFileSync(join(screenshotDir, name), Buffer.from(data, 'base64'))
}

async function waitForLanding(context: string, attempts = 60): Promise<LinkAccessPageKind | undefined> {
  let resultKind: LinkAccessPageKind | undefined
  try {
    await waitFor(
      async () => {
        let text: string
        try {
          text = await pageText(context)
        } catch {
          return false
        }
        const kind = classifyLinkAccessPage(text)
        if (isLoadedLandingPage(text)) {
          resultKind = 'landing'
          return true
        }
        if (kind === 'forbidden' || kind === 'login') {
          resultKind = kind
          return true
        }
        return false
      },
      { timeoutMs: attempts * 250, intervalMs: 250, label: 'Firefox landing page' },
    )
  } catch {
    // Timeout is an explicit `undefined` result: the caller reports the page kind.
  }
  return resultKind
}

async function main(): Promise<void> {
  if (!existsSync(firefoxBinary) && !firefoxBinary.includes('/')) {
    throw new Error(`找不到 Firefox：设置 FIREFOX_PATH 或传 --firefox <path>（当前想用 ${firefoxBinary}）`)
  }
  if (!existsSync(firefoxBinary)) throw new Error(`找不到 Firefox：${firefoxBinary}`)

  const chatHtml = '<!doctype html><meta charset="utf-8"><title>chat-like page</title>'
    + '<h1>chat-like page</h1>'
    + `<a id="link" href="${url.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">open harness</a>`
  server = createServer((request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8')
    response.end(chatHtml)
  })
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  const pagePort = (server.address() as AddressInfo).port

  const debugPort = await new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const port = (probe.address() as AddressInfo).port
      probe.close(() => resolve(port))
    })
  })

  firefox = spawn(firefoxBinary, [
    '--headless', '--no-remote', '--profile', profile,
    '--remote-debugging-port', String(debugPort), 'about:blank',
  ], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      ...process.env,
      // This probe can run inside a sandboxed agent session where Firefox's
      // own content sandbox fails to initialize; these are throwaway profiles.
      MOZ_DISABLE_CONTENT_SANDBOX: '1',
      MOZ_DISABLE_RDD_SANDBOX: '1',
      MOZ_DISABLE_SOCKET_PROCESS_SANDBOX: '1',
      MOZ_DISABLE_UTILITY_PROCESS_SANDBOX: '1',
      MOZ_DISABLE_GMP_SANDBOX: '1',
    },
  })
  let firefoxLog = ''
  firefox.stderr?.setEncoding('utf8')
  firefox.stderr?.on('data', (chunk: string) => { firefoxLog += chunk })

  let ready = false
  try {
    await waitFor(
      async () => {
        if (firefox!.exitCode !== null) throw new Error(`Firefox 提前退出（status ${firefox!.exitCode}）`)
        try {
          const response = await fetch(`http://127.0.0.1:${debugPort}/session`)
          await response.text()
          ready = response.status !== undefined
          return ready
        } catch {
          return false
        }
      },
      { timeoutMs: 30_000, intervalMs: 200, label: 'Firefox remote agent' },
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (!msg.startsWith('waitFor:')) throw err
  }
  if (!ready) throw new Error(`Firefox remote agent 未就绪：\n${redactToken(firefoxLog.slice(-800))}`)

  socket = new WebSocket(`ws://127.0.0.1:${debugPort}/session`)
  await new Promise<void>((resolve, reject) => {
    socket!.onopen = () => resolve()
    socket!.onerror = () => reject(new Error('Firefox 远端调试 WebSocket 连接失败'))
  })
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data))
    if (typeof message.id !== 'number') return
    const waiter = pending.get(message.id)
    if (waiter === undefined) return
    pending.delete(message.id)
    if (message.type === 'error') waiter({ ...message, __error: message.message ?? message.error })
    else waiter(message)
  }
  const session = await send('session.new', { capabilities: {} }, 30000)
  if (session.__error !== undefined) throw new Error(`session.new 失败：${redactToken(String(session.__error))}`)
  sessionStarted = true
  const contexts = await waitFor(
    async () => {
      const list = await getTree()
      return list.length > 0 ? list : false
    },
    { timeoutMs: 10_000, intervalMs: 100, label: 'Firefox browsing context' },
  )
  const context = contexts[0]?.context
  if (typeof context !== 'string') throw new Error('Firefox 没有可用的 browsing context')

  await send('browsingContext.navigate', {
    context, url: `http://127.0.0.1:${pagePort}/`, wait: 'interactive',
  }, 30000)

  await evaluate(context, `document.getElementById('link').click(); 'clicked'`, true)

  let linkOutcome: { context: string; kind: LinkAccessPageKind } | undefined
  await waitFor(
    async () => {
      const tree = await getTree()
      for (const candidate of tree) {
        if (typeof candidate.url !== 'string' || new URL(candidate.url).origin !== target.origin) continue
        let text: string
        try {
          text = await pageText(candidate.context)
        } catch {
          continue
        }
        const kind = classifyLinkAccessPage(text)
        if (kind === 'forbidden' || kind === 'login') {
          linkOutcome = { context: candidate.context, kind }
          return true
        }
        if (isLoadedLandingPage(text)) {
          linkOutcome = { context: candidate.context, kind: 'landing' }
          return true
        }
      }
      return false
    },
    { timeoutMs: 30_000, intervalMs: 250, label: 'Firefox link click outcome' },
  )
  if (linkOutcome === undefined) throw new Error('点击链接后既没有 landing 也没有 403/登录页（Firefox 未按预期导航）')

  if (linkOutcome.kind === 'forbidden') await capture(linkOutcome.context, 'firefox-link-click-403.png')
  else if (linkOutcome.kind === 'landing') await capture(linkOutcome.context, 'firefox-link-click-landing.png')

  if (linkOutcome.kind !== 'landing') {
    throw new Error(`聊天式链接点击没有到达「生意管家」首屏（看到 ${linkOutcome.kind}）：跨站入口的 same-origin bootstrap 没有生效，或 token 已失效`)
  }

  await send('browsingContext.navigate', { context: linkOutcome.context, url, wait: 'interactive' }, 30000)
  const directKind = await waitForLanding(linkOutcome.context)
  if (directKind !== 'landing') {
    throw new Error(`直开同一 URL 没有到达生意管家首页（看到 ${directKind ?? '空白'}）；token 可能已失效，先重新 pnpm start --open`)
  }
  await capture(linkOutcome.context, 'firefox-direct-landing.png')

  console.log('firefox-link-access: ok — Firefox 的聊天式链接点击和直开都到达了「生意管家」首屏。')
  if (screenshotDir !== null) console.log(`firefox-link-access: screenshots in ${screenshotDir}`)
  if (options.keep) console.error(`firefox-link-access: fresh Firefox profile kept at ${profile}`)
}

let exitCode = 0
try {
  await main()
} catch (error) {
  exitCode = 1
  console.error(`firefox-link-access: failed — ${redactToken(error instanceof Error ? error.message : String(error))}`)
} finally {
  if (socket !== undefined && sessionStarted) {
    try { await send('session.end', {}, 3000) } catch { /* best effort */ }
  }
  try { socket?.close() } catch { /* ignore */ }
  if (server !== undefined) await new Promise<void>((resolve) => server!.close(() => resolve()))
  if (firefox !== undefined && firefox.exitCode === null) {
    firefox.kill('SIGTERM')
    await Promise.race([
      new Promise((resolve) => firefox!.once('exit', resolve)),
      waitFor(() => firefox!.exitCode !== null, { timeoutMs: 2000, intervalMs: 50, label: 'firefox exit' }).catch(() => {}),
    ])
    if (firefox.exitCode === null) firefox.kill('SIGKILL')
  }
  if (!options.keep) {
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }) } catch { /* temp area fallback */ }
  }
  process.exit(exitCode)
}
