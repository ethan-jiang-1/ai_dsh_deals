/**
 * Shared headless Chrome CDP driver, isolated harness starter, and WCAG
 * contrast utilities for `probes/browser/` and `probes/e2e/`.
 * Zero `any`; every CDP command carries a bounded deadline via CdpCommandQueue.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { redactToken } from './page-diagnostics.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from './page-runtime-guard.ts'
import {
  assertEvidenceSurvivedCleanup,
  captureScratchDirs,
  findChromePath,
  REPO_ROOT,
  stopProcessTree,
  tailRedacted,
} from './runtime-fixture.ts'
import { waitFor } from './wait-for.ts'

export const CDP_COMMAND_TIMEOUT_MS = 30_000
const HARNESS_TOOL = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')

export interface CdpMessage {
  readonly [key: string]: unknown
  readonly id?: number
  readonly method?: string
  readonly params?: Record<string, unknown>
  readonly result?: Record<string, unknown>
  readonly error?: { readonly code?: number; readonly message?: string }
}

/**
 * Pending-command table for one CDP websocket. Owns per-command deadlines and
 * connection-close rejection so a dead Chrome tab cannot hang a waiter.
 */
export class CdpCommandQueue {
  private readonly pending = new Map<number, {
    readonly resolve: (value: CdpMessage) => void
    readonly reject: (reason: Error) => void
    readonly timer: ReturnType<typeof setTimeout>
  }>()

  private readonly defaultTimeoutMs: number

  constructor(defaultTimeoutMs: number = CDP_COMMAND_TIMEOUT_MS) {
    this.defaultTimeoutMs = defaultTimeoutMs
  }

  get size(): number {
    return this.pending.size
  }

  send(id: number, method: string, transmit: () => void, timeoutMs = this.defaultTimeoutMs): Promise<CdpMessage> {
    return new Promise<CdpMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`CDP command timeout after ${timeoutMs}ms: ${method}`))
        }
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try {
        transmit()
      } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  settle(id: number, message: CdpMessage): boolean {
    const entry = this.pending.get(id)
    if (entry === undefined) return false
    clearTimeout(entry.timer)
    this.pending.delete(id)
    if (message.error) entry.reject(new Error(message.error.message || JSON.stringify(message.error)))
    else entry.resolve(message)
    return true
  }

  failAll(reason: string): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(new Error(reason))
    }
    this.pending.clear()
  }
}

export function compositeRgbaLayers(
  layers: readonly (readonly [number, number, number, number])[],
  canvasRgb: readonly [number, number, number] = [255, 255, 255],
): readonly [number, number, number] {
  let out: [number, number, number] = [canvasRgb[0], canvasRgb[1], canvasRgb[2]]
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const [r, g, b, a] = layers[i]
    const alpha = Math.max(0, Math.min(1, a))
    out = [
      r * alpha + out[0] * (1 - alpha),
      g * alpha + out[1] * (1 - alpha),
      b * alpha + out[2] * (1 - alpha),
    ]
  }
  return [Math.round(out[0]), Math.round(out[1]), Math.round(out[2])]
}

function srgbChannelLuminance(value: number): number {
  const x = value / 255
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}

export function wcagContrastRatio(
  fg: readonly [number, number, number, number],
  bg: readonly [number, number, number],
): number {
  const effectiveFg = fg[3] < 1 ? compositeRgbaLayers([fg], bg) : ([fg[0], fg[1], fg[2]] as const)
  const lum = (rgb: readonly [number, number, number]) =>
    0.2126 * srgbChannelLuminance(rgb[0]) + 0.7152 * srgbChannelLuminance(rgb[1]) + 0.0722 * srgbChannelLuminance(rgb[2])
  const l1 = lum(effectiveFg)
  const l2 = lum(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

export function parseCssRgb(color: string): [number, number, number] | null {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  const srgb = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(color)
  if (srgb) return [Math.round(Number(srgb[1]) * 255), Math.round(Number(srgb[2]) * 255), Math.round(Number(srgb[3]) * 255)]
  return null
}

export function parseCssRgbLuminance(color: string): number | null {
  const rgb = parseCssRgb(color)
  if (!rgb) return null
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
}

export function cssContrastRatio(fg: string, bg: string): number | null {
  const fgRgb = parseCssRgb(fg)
  const bgRgb = parseCssRgb(bg)
  if (!fgRgb || !bgRgb) return null
  return wcagContrastRatio([fgRgb[0], fgRgb[1], fgRgb[2], 1], bgRgb)
}

export interface CdpPageOptions {
  readonly chromeBinary?: string
  readonly chromeDirPrefix?: string
  readonly chromeDir?: string
  readonly keepChromeDir?: boolean
  readonly locale?: 'zh' | 'en'
  readonly width?: number
  readonly height?: number
  readonly enableDomains?: boolean
  readonly runtimeGuard?: PageRuntimeGuard
  readonly consoleErrorFilter?: (text: string) => boolean
  readonly httpErrorFilter?: (url: string, status: number) => boolean
  readonly onEvent?: (message: CdpMessage) => void
  readonly commandTimeoutMs?: number
  readonly screenshotDir?: string | null
  readonly checkScreenshotSurvival?: boolean
  readonly forbiddenScratchDirs?: readonly string[]
}

export interface CdpPageHandle {
  readonly chrome: ChildProcess
  readonly chromeDir: string
  readonly ws: WebSocket
  readonly runtimeGuard: PageRuntimeGuard
  readonly capturedScreenshots: string[]
  readonly send: (method: string, params?: Record<string, unknown>, timeoutMs?: number) => Promise<CdpMessage>
  readonly evaluate: <T = unknown>(expression: string) => Promise<T>
  readonly screenshot: (name: string) => Promise<string | undefined>
  readonly close: () => Promise<void>
}

export async function createCdpPage(options: CdpPageOptions = {}): Promise<CdpPageHandle> {
  const chromeBinary = options.chromeBinary ?? findChromePath()
  if (chromeBinary === null) {
    throw new Error('找不到 Chrome；设置 CHROME_PATH 后重试')
  }
  const ownChromeDir = options.chromeDir === undefined
  const chromeDir = options.chromeDir ?? mkdtempSync(join(tmpdir(), options.chromeDirPrefix ?? 'deals-chrome-'))
  const chromeArgs = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=0',
    `--user-data-dir=${chromeDir}`,
    ...(options.locale ? [`--lang=${options.locale === 'en' ? 'en-US' : 'zh-CN'}`] : []),
    'about:blank',
  ]
  const chrome = spawn(chromeBinary, chromeArgs, {
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let chromeErr = ''
  chrome.stderr?.setEncoding('utf8')
  chrome.stderr?.on('data', (chunk: string) => { chromeErr += chunk })

  let ws: WebSocket | null = null
  const pending = new CdpCommandQueue(options.commandTimeoutMs ?? CDP_COMMAND_TIMEOUT_MS)
  try {
    const browserWs = await waitFor<string>(
      () => {
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
        if (match) return match[1]
        if (chrome.exitCode !== null) throw new Error(`Chrome exited early:\n${tailRedacted(chromeErr)}`)
        return false
      },
      { timeoutMs: 15_000, intervalMs: 100, label: 'Chrome DevTools WS' },
    )
    const port = Number(new URL(browserWs).port)
    const targetRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: 'PUT',
      signal: AbortSignal.timeout(10_000),
    })
    if (!targetRes.ok) {
      throw new Error(`Chrome /json/new failed: HTTP ${targetRes.status}`)
    }
    const targetRaw: unknown = await targetRes.json()
    const targetWsUrl = (typeof targetRaw === 'object' && targetRaw !== null && typeof (targetRaw as { webSocketDebuggerUrl?: unknown }).webSocketDebuggerUrl === 'string')
      ? (targetRaw as { webSocketDebuggerUrl: string }).webSocketDebuggerUrl
      : ''
    if (targetWsUrl === '') throw new Error('Chrome did not expose page webSocketDebuggerUrl')

    ws = new WebSocket(targetWsUrl)
    const connectingWs = ws
    await new Promise<void>((resolveOpen, rejectOpen) => {
      const timer = setTimeout(() => rejectOpen(new Error('CDP websocket open timeout (10000ms)')), 10_000)
      connectingWs.addEventListener('open', () => { clearTimeout(timer); resolveOpen() }, { once: true })
      connectingWs.addEventListener('error', (err) => { clearTimeout(timer); rejectOpen(new Error(String(err))) }, { once: true })
    })
    ws.addEventListener('close', () => pending.failAll('CDP websocket closed'))
    ws.addEventListener('error', () => pending.failAll('CDP websocket error'))

    const runtimeGuard = options.runtimeGuard ?? new PageRuntimeGuard({
      consoleErrorFilter: options.consoleErrorFilter ?? ((text) => RELEVANT_CONSOLE_ERROR_RE.test(text)),
      httpErrorFilter: options.httpErrorFilter ?? ((url) => url.includes('/deals-butler/')),
      redact: redactToken,
    })

    let seq = 0
    ws.addEventListener('message', (event) => {
      let parsed: unknown
      try {
        parsed = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (typeof parsed !== 'object' || parsed === null) return
      const msg = parsed as CdpMessage
      if (typeof msg.id === 'number' && pending.settle(msg.id, msg)) return
      runtimeGuard.observe(msg)
      options.onEvent?.(msg)
    })

    const activeWs = ws
    const send = (method: string, params: Record<string, unknown> = {}, timeoutMs?: number): Promise<CdpMessage> => {
      const id = ++seq
      return pending.send(id, method, () => {
        activeWs.send(JSON.stringify({ id, method, params }))
      }, timeoutMs)
    }

    const evaluate = async <T = unknown>(expression: string): Promise<T> => {
      const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      const details = res.result?.exceptionDetails
      if (details) throw new Error(`page eval error: ${JSON.stringify(details)}`)
      const inner = res.result?.result
      const value = (typeof inner === 'object' && inner !== null)
        ? (inner as { value?: unknown }).value
        : undefined
      return value as T
    }

    const capturedScreenshots: string[] = []
    const screenshot = async (name: string): Promise<string | undefined> => {
      const dir = options.screenshotDir
      if (!dir) return undefined
      const forbidden = [...(options.forbiddenScratchDirs ?? []), chromeDir]
      const lexDir = resolve(dir)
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
      for (const sc of captureScratchDirs(forbidden)) {
        if (
          lexDir === sc.lex || lexDir.startsWith(`${sc.lex}${sep}`)
          || realDir === sc.real || realDir.startsWith(`${sc.real}${sep}`)
        ) {
          throw new Error(`screenshotDir 不能位于临时清理目录内：${dir}`)
        }
      }
      const captured = await send('Page.captureScreenshot', { format: 'png' })
      const data = captured.result?.data
      if (typeof data !== 'string' || data === '') throw new Error(`截图失败：${name}`)
      mkdirSync(dir, { recursive: true })
      const targetPath = join(dir, name)
      writeFileSync(targetPath, Buffer.from(data, 'base64'))
      capturedScreenshots.push(targetPath)
      return targetPath
    }

    if (options.enableDomains !== false) {
      await send('Page.enable')
      await send('Runtime.enable')
      await send('Network.enable')
    }
    if (options.width !== undefined && options.height !== undefined) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: options.width,
        height: options.height,
        deviceScaleFactor: 1,
        mobile: false,
      })
    }

    return {
      chrome,
      chromeDir,
      ws: activeWs,
      runtimeGuard,
      capturedScreenshots,
      send,
      evaluate,
      screenshot,
      close: async () => {
        pending.failAll('CDP session closing')
        try { activeWs.close() } catch { /* ignore */ }
        const shouldRemove = ownChromeDir && options.keepChromeDir !== true
        const scratchSnapshot = shouldRemove && options.checkScreenshotSurvival !== false
          ? captureScratchDirs([chromeDir])
          : []
        try {
          await stopProcessTree(chrome)
        } finally {
          if (shouldRemove) {
            try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* temp cleanup fallback */ }
          }
          if (capturedScreenshots.length > 0 && scratchSnapshot.length > 0) {
            assertEvidenceSurvivedCleanup(capturedScreenshots, scratchSnapshot)
          }
        }
      },
    }
  } catch (err) {
    pending.failAll('CDP startup failed')
    try { ws?.close() } catch { /* ignore */ }
    await stopProcessTree(chrome)
    if (ownChromeDir && options.keepChromeDir !== true) {
      try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* temp cleanup fallback */ }
    }
    throw err
  }
}

export interface IsolatedHarnessOptions {
  readonly command?: string
  readonly args?: readonly string[]
  readonly home: string
  readonly profile: string
  readonly env: NodeJS.ProcessEnv
  readonly timeoutMs?: number
  readonly urlPattern?: RegExp
  readonly inheritModelFlag?: boolean
}

export interface ClonedHarnessProfile {
  readonly root: string
  readonly home: string
  readonly profile: string
  readonly env: NodeJS.ProcessEnv
  readonly cleanup: () => void
}

export function runHarnessSetup(options: {
  readonly home: string
  readonly profile: string
  readonly env: NodeJS.ProcessEnv
  readonly label?: string
}): void {
  const setup = spawnSync(process.execPath, [HARNESS_TOOL, 'setup', '--home', options.home, '--profile', options.profile], {
    cwd: REPO_ROOT,
    env: options.env,
    encoding: 'utf8',
  })
  if (setup.status !== 0) {
    throw new Error(`${options.label ?? '创建临时 harness 失败'}：\n${tailRedacted(`${setup.stdout}\n${setup.stderr}`)}`)
  }
}

export function cloneReusableProfile(
  template: { readonly home: string; readonly profile: string; readonly env: NodeJS.ProcessEnv },
  prefix = 'deals-profile-clone-',
): ClonedHarnessProfile {
  const root = mkdtempSync(join(tmpdir(), prefix))
  const home = join(root, 'home')
  cpSync(template.home, home, { recursive: true })
  return {
    root,
    home,
    profile: template.profile,
    env: { ...template.env, DSH_HOME: home },
    cleanup: () => {
      try {
        rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 })
      } catch {
        // OS temp cleanup fallback
      }
    },
  }
}

export interface IsolatedHarnessHandle {
  readonly proc: ChildProcess
  readonly url: string
  readonly getOutput: () => string
  readonly stop: () => Promise<void>
}

export async function startIsolatedHarness(options: IsolatedHarnessOptions): Promise<IsolatedHarnessHandle> {
  const cmd = options.command ?? process.execPath
  const args = options.args
    ? [...options.args]
    : [
      HARNESS_TOOL,
      'start',
      '--home',
      options.home,
      '--profile',
      options.profile,
      // Isolated probes must not collide with the owner's fixed default port.
      '--port',
      '0',
      ...(options.inheritModelFlag === false ? ['--no-inherit-model'] : []),
    ]
  const proc = spawn(cmd, args, {
    cwd: REPO_ROOT,
    env: options.env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  proc.stdout?.setEncoding('utf8')
  proc.stderr?.setEncoding('utf8')
  proc.stdout?.on('data', (chunk: string) => { output += chunk })
  proc.stderr?.on('data', (chunk: string) => { output += chunk })
  const timeoutMs = options.timeoutMs ?? 120_000
  const pattern = options.urlPattern ?? /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/
  try {
    const url = await waitFor<string>(
      () => {
        const match = pattern.exec(output)
        if (match !== null) return match[1]
        if (proc.exitCode !== null || proc.signalCode !== null) {
          throw new Error(`harness 在启动前退出：\n${tailRedacted(output)}`)
        }
        return false
      },
      { timeoutMs, intervalMs: 250, label: 'dsh web URL' },
    ).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.startsWith('waitFor:')) throw new Error(`等待 dsh web 启动超时（${timeoutMs}ms）：\n${tailRedacted(output)}`)
      throw err
    })
    return {
      proc,
      url,
      getOutput: () => output,
      stop: async () => { await stopProcessTree(proc) },
    }
  } catch (err) {
    await stopProcessTree(proc)
    throw err
  }
}
