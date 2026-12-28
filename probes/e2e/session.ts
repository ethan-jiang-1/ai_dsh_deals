/**
 * Reusable isolated DSH harness + Chrome CDP session driver for `probes/e2e/`.
 *
 * Key capabilities:
 * - Profile reuse: `createReusableProfile()` runs `tools/harness/harness.ts setup` once per suite,
 *   letting scenarios boot fresh `dsh` processes with distinct data dirs in ~2-4s each.
 * - Optional DSH native Inspector bridge (`--inspector`): mounts
 *   `@deepseek-ai/dsh-experimental-inspector`, `@deepseek-ai/dsh-experimental-session-inspector`,
 *   and `@deepseek-ai/dsh-client-ui-slot-inspector` via a temp `--patch` overlay and dumps
 *   target/Cordis/stall diagnostics into `inspector.json`.
 * - Step-level tracing, bounded polling (`waitFor`), dual-track oracle accounting,
 *   and automatic `FAIL-<stepId>.png` + `failure-dump.json` capture on throw.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { diagnoseAccessFailure, redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard, type PageRuntimeIssue } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import {
  assertEvidenceSurvivedCleanup,
  captureScratchDirs,
  findChromePath,
  REPO_ROOT,
  resolveInstalledDshPackageDir,
  stopProcessTree,
  tailRedacted,
} from '../shared/runtime-fixture.ts'
import { waitFor, waitForFrames, withDeadline } from '../shared/wait-for.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { E2eRecorder } from './recorder.ts'

const HARNESS_TOOL = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')
const HARNESS_OVERLAY = join(REPO_ROOT, 'tools', 'harness', 'harness.patch.yml')
export const CDP_COMMAND_TIMEOUT_MS = 30_000
export const E2E_STEP_TIMEOUT_MS = 120_000

/**
 * The pending-command table for one CDP websocket. It owns the per-command
 * deadline and the "connection closed" rejection path so a dead Chrome tab
 * cannot leave any waiter hanging forever.
 */
export class CdpCommandQueue {
  private readonly pending = new Map<number, {
    readonly resolve: (value: Record<string, unknown>) => void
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

  send(id: number, method: string, transmit: () => void, timeoutMs = this.defaultTimeoutMs): Promise<Record<string, unknown>> {
    return new Promise<Record<string, unknown>>((resolve, reject) => {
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

  settle(id: number, message: Record<string, unknown>): boolean {
    const entry = this.pending.get(id)
    if (entry === undefined) return false
    clearTimeout(entry.timer)
    this.pending.delete(id)
    if (message.error) entry.reject(new Error(JSON.stringify(message.error)))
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

export interface ReusableProfile {
  readonly root: string
  readonly home: string
  readonly profile: string
  readonly env: NodeJS.ProcessEnv
  readonly cleanup: () => void
}

export function createReusableProfile(prefix = 'deals-e2e-suite-', profileName = 'deals-e2e'): ReusableProfile {
  const root = mkdtempSync(join(tmpdir(), prefix))
  const home = join(root, 'home')
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DSH_HOME: home,
    ...repoPnpmStoreEnv(REPO_ROOT),
  }
  const setup = spawnSync(process.execPath, [HARNESS_TOOL, 'setup', '--home', home, '--profile', profileName], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
  })
  if (setup.status !== 0) {
    rmSync(root, { recursive: true, force: true })
    throw new Error(`Failed to prepare reusable harness profile:\n${tailRedacted(`${setup.stdout}\n${setup.stderr}`)}`)
  }
  return {
    root,
    home,
    profile: profileName,
    env,
    cleanup: () => {
      try {
        rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 })
      } catch {
        // OS temp cleanup fallback
      }
    },
  }
}

export function createSharedWebProfile(prefix = 'deals-e2e-shared-'): ReusableProfile {
  const root = mkdtempSync(join(tmpdir(), prefix))
  const home = join(root, 'home')
  const profile = 'deals-shared-e2e'
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DSH_HOME: home,
    ...repoPnpmStoreEnv(REPO_ROOT),
  }
  mkdirSync(home, { recursive: true })
  const pluginDir = join(REPO_ROOT, 'packages', 'dsh-deals-butler')
  const initRes = spawnSync('dsh', ['--profile', profile, '--from-default-profile', 'web', '--dump-default-config'], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
  })
  if (initRes.status !== 0) {
    rmSync(root, { recursive: true, force: true })
    throw new Error(`Failed to create shared web profile:\n${tailRedacted(`${initRes.stdout}\n${initRes.stderr}`)}`)
  }
  const addRes = spawnSync('dsh', ['plugin', '--profile', profile, 'add', `file:${pluginDir}`], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
  })
  if (addRes.status !== 0) {
    rmSync(root, { recursive: true, force: true })
    throw new Error(`Failed to install plugin into shared profile:\n${tailRedacted(`${addRes.stdout}\n${addRes.stderr}`)}`)
  }
  return {
    root,
    home,
    profile,
    env,
    cleanup: () => {
      try {
        rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 })
      } catch {
        // OS temp cleanup fallback
      }
    },
  }
}

export function buildLocaleOverlayYaml(locale: 'zh' | 'en'): string {
  return [
    '- id: locale',
    '  config:',
    `    preference: ${locale}`,
    '',
  ].join('\n')
}

/** E2E counts every console.error; shared probes keep their own relevance bar. */
export function e2eConsoleErrorFilter(_text: string): boolean {
  return true
}

/** Same-origin E2E HTTP failures: /api/* and /deals-butler/*. */
export function e2eHttpErrorFilter(url: string, _status: number): boolean {
  return url.includes('/deals-butler/') || url.includes('/api/')
}

/** Day0 submit must observe a real session create, not session/list or a URL containing "session". */
export function isDay0SessionCreateRequest(url: string, status?: number): boolean {
  if (!url.includes('/api/session/create')) return false
  return status === undefined || status < 400
}

/** Count same-origin loadingFailed, ignoring canceled navigations and intentional offline disconnects. */
export function shouldCountE2eLoadingFailed(
  url: string,
  canceled: boolean,
  options?: { readonly offline?: boolean; readonly errorText?: string },
): boolean {
  if (canceled) return false
  if (
    options?.offline === true
    && /ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|ERR_ADDRESS_UNREACHABLE|ERR_NAME_NOT_RESOLVED/i.test(options.errorText ?? '')
  ) {
    return false
  }
  if (url === '' || url === 'network://failed') return true
  return e2eHttpErrorFilter(url, 0)
}

export function evaluateDay0SubmitOracle(input: {
  readonly hasWorkspaceBinding: boolean
  readonly alertText: string
  readonly draftRemainingLen: number
  readonly leftDay0: boolean
  readonly sessionStarted: boolean
}): { readonly ok: boolean; readonly summary: string } {
  const mismatch = /工作区|mismatch|不匹配/i.test(input.alertText)
  const draftCleared = input.draftRemainingLen === 0
  const transitioned = draftCleared || input.leftDay0 || input.sessionStarted
  const ok = input.hasWorkspaceBinding
    && input.alertText === ''
    && !mismatch
    && transitioned
    && (draftCleared || input.leftDay0)
    && (input.sessionStarted || input.leftDay0)
  return {
    ok,
    summary: `hasWorkspaceBinding=${input.hasWorkspaceBinding}, alert=${JSON.stringify(input.alertText.slice(0, 50))}, draftRemainingLen=${input.draftRemainingLen}, leftDay0=${input.leftDay0}, sessionStarted=${input.sessionStarted}`,
  }
}

/** Day0 wait must not settle on draft-clear alone: startSession returns before /api/session/create. */
export function isDay0SubmitWaitReady(input: {
  readonly alertText: string
  readonly draftRemainingLen: number
  readonly leftDay0: boolean
  readonly sessionStarted: boolean
}): boolean {
  if (input.alertText !== '') return true
  if (input.leftDay0) return true
  return input.draftRemainingLen === 0 && input.sessionStarted
}

export function evaluateContrastOracle(input: {
  readonly lightItems: readonly { readonly selector: string; readonly ratio: number }[]
  readonly darkItems: readonly { readonly selector: string; readonly ratio: number }[]
  readonly requireLight?: boolean
  readonly missingSelectors?: readonly string[]
}): { readonly ok: boolean; readonly summary: string } {
  const requireLight = input.requireLight !== false
  if (input.missingSelectors === undefined) {
    return {
      ok: false,
      summary: 'missingSelectors omitted; contrast oracle fails closed',
    }
  }
  const missingSelectors = input.missingSelectors
  if (missingSelectors.length > 0) {
    return {
      ok: false,
      summary: `missing contrast selectors: ${missingSelectors.join(',')}`,
    }
  }
  if ((requireLight && input.lightItems.length === 0) || input.darkItems.length === 0) {
    return {
      ok: false,
      summary: `zero-sample contrast lightChecked=${input.lightItems.length}, darkChecked=${input.darkItems.length}`,
    }
  }
  const isLow = (item: { readonly selector: string; readonly ratio: number }) => {
    const threshold = item.selector.includes('pill') ? 3.0 : 4.5
    return item.ratio < threshold
  }
  const lightLow = input.lightItems.filter(isLow)
  const darkLow = input.darkItems.filter(isLow)
  const ok = lightLow.length === 0 && darkLow.length === 0
  return {
    ok,
    summary: ok
      ? `lightChecked=${input.lightItems.length}, darkChecked=${input.darkItems.length}, all pass WCAG (4.5 text / 3.0 pill)`
      : `lightLow=${lightLow.length}, darkLow=${darkLow.length}`,
  }
}

export function evaluateStaticLocaleOracle(input: {
  readonly locale: 'zh' | 'en'
  readonly lang: string
  readonly boardText: string
  readonly hardcodedDisambig: boolean
}): { readonly ok: boolean; readonly summary: string } {
  const lang = input.lang.toLowerCase()
  const isEnUi = input.boardText.includes('Negotiating')
    || input.boardText.includes('Scheduled to collect')
    || input.boardText.includes('Active / waiting on cash')
  if (input.locale === 'en') {
    const ok = lang.startsWith('en') && isEnUi && !input.hardcodedDisambig
    return {
      ok,
      summary: `locale=en, lang=${input.lang}, isEnUi=${isEnUi}, hardcodedDisambig=${input.hardcodedDisambig}`,
    }
  }
  const ok = (lang.startsWith('zh') || lang === '') && !isEnUi
  return {
    ok,
    summary: `locale=zh, lang=${input.lang}, isEnUi=${isEnUi}, hardcodedDisambig=${input.hardcodedDisambig}`,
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
  const effectiveFg = fg[3] < 1 ? compositeRgbaLayers([fg], bg) : [fg[0], fg[1], fg[2]] as const
  const lum = (rgb: readonly [number, number, number]) =>
    0.2126 * srgbChannelLuminance(rgb[0]) + 0.7152 * srgbChannelLuminance(rgb[1]) + 0.0722 * srgbChannelLuminance(rgb[2])
  const l1 = lum(effectiveFg)
  const l2 = lum(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

export interface CordisTreeSummary {
  readonly hostNodeCount: number
  readonly hostFiberCount: number
  readonly clientCount: number
  readonly clientNodeCount: number
  readonly clientFiberCount: number
  readonly truncated: boolean
}

function countCordisSubtree(node: unknown, state: { count: number; fibers: number; truncated: boolean }, seen: WeakSet<object>): void {
  if (node === null || node === undefined || typeof node !== 'object') return
  if (seen.has(node)) return
  seen.add(node)
  if (Array.isArray(node)) {
    for (const item of node) countCordisSubtree(item, state, seen)
    return
  }
  const obj = node as Record<string, unknown>
  state.count += 1
  if (obj.kind === 'fiber') state.fibers += 1
  if (obj.truncated === true) state.truncated = true
  for (const childKey of ['children', 'fibers', 'contexts', 'root', 'tree', 'nodes']) {
    if (childKey in obj) countCordisSubtree(obj[childKey], state, seen)
  }
}

export function summarizeCordisTree(tree: unknown): CordisTreeSummary {
  if (tree === null || typeof tree !== 'object') {
    return { hostNodeCount: 0, hostFiberCount: 0, clientCount: 0, clientNodeCount: 0, clientFiberCount: 0, truncated: false }
  }
  const rootObj = tree as Record<string, unknown>
  const treeObj = (rootObj.tree && typeof rootObj.tree === 'object') ? rootObj.tree as Record<string, unknown> : rootObj
  const hostState = { count: 0, fibers: 0, truncated: false }
  const seen = new WeakSet<object>()
  countCordisSubtree(treeObj.host, hostState, seen)
  const clientsRaw = Array.isArray(treeObj.clients) ? treeObj.clients : []
  const clientState = { count: 0, fibers: 0, truncated: false }
  for (const client of clientsRaw) {
    countCordisSubtree(client, clientState, seen)
  }
  return {
    hostNodeCount: hostState.count,
    hostFiberCount: hostState.fibers,
    clientCount: clientsRaw.length,
    clientNodeCount: clientState.count,
    clientFiberCount: clientState.fibers,
    truncated: hostState.truncated || clientState.truncated || rootObj.truncated === true,
  }
}

export function extractStallLogEntries(entries: readonly unknown[]): readonly string[] {
  const out: string[] = []
  for (const item of entries) {
    if (item === null || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const entry = (obj.entry && typeof obj.entry === 'object') ? obj.entry as Record<string, unknown> : obj
    const text = typeof entry.text === 'string'
      ? entry.text
      : (typeof entry.message === 'string' ? entry.message : '')
    const url = typeof entry.url === 'string' ? entry.url : ''
    const combined = `${text} ${url}`.trim()
    if (combined !== '' && /stall|cpuprofile|heartbeat/i.test(combined)) {
      out.push(redactToken(combined).slice(0, 240))
    }
  }
  return out
}

function buildInspectorOverlayYaml(outputPath: string): { readonly available: boolean; readonly slotInspectorMounted: boolean } {
  const dshDir = resolveInstalledDshPackageDir()
  if (!dshDir) return { available: false, slotInspectorMounted: false }
  const inspectorPkg = join(dshDir, 'node_modules', '@deepseek-ai', 'dsh-experimental-inspector')
  if (!existsSync(inspectorPkg)) return { available: false, slotInspectorMounted: false }
  const slotInspectorPkg = join(dshDir, 'node_modules', '@deepseek-ai', 'dsh-client-ui-slot-inspector')
  const hasSlotInspector = existsSync(slotInspectorPkg)
  // Mount the DSH native inspector plugin (and slot inspector if present) via --patch overlay.
  const lines = [
    '- insert:',
    '    - id: e2e-experimental-inspector',
    "      name: '@deepseek-ai/dsh-experimental-inspector'",
    '      disabled: false',
    '      config:',
    '        captureFetch: true',
    '        profileStalls: true',
    '        port: 0',
    '        traceSkill: false',
  ]
  if (hasSlotInspector) {
    lines.push(
      '    - id: e2e-slot-inspector',
      "      name: '@deepseek-ai/dsh-client-ui-slot-inspector'",
      '      disabled: false',
    )
  }
  lines.push('')
  writeFileSync(outputPath, lines.join('\n'), 'utf8')
  return { available: true, slotInspectorMounted: hasSlotInspector }
}

async function queryInspectorTargetWs(
  wsUrl: string,
  timeoutMs = 5_000,
): Promise<{
  readonly cordisSummary: CordisTreeSummary | null
  readonly stallCount: number | null
  readonly stalls: readonly string[]
  readonly queryError?: string
}> {
  let ws: WebSocket | null = null
  const logEntries: unknown[] = []
  try {
    ws = new WebSocket(wsUrl)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('inspector WS connect timeout')), timeoutMs)
      ws!.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
      ws!.addEventListener('error', (err) => { clearTimeout(timer); reject(new Error(String(err))) }, { once: true })
    })

    let seq = 0
    const pending = new CdpCommandQueue(timeoutMs)
    ws.addEventListener('message', (event) => {
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>
      } catch {
        return
      }
      if (typeof msg.id === 'number' && pending.settle(msg.id, msg)) return
      if (msg.method === 'Log.entryAdded' && msg.params) {
        logEntries.push(msg.params)
      }
    })
    ws.addEventListener('close', () => pending.failAll('inspector websocket closed'))
    ws.addEventListener('error', () => pending.failAll('inspector websocket error'))

    const sendCmd = (method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
      const id = ++seq
      return pending.send(id, method, () => ws!.send(JSON.stringify({ id, method, params })), timeoutMs)
    }

    let cordisSummary: CordisTreeSummary | null = null
    let queryError: string | undefined
    try {
      const treeRes = await sendCmd('DSHInspector.getCordisTree')
      cordisSummary = summarizeCordisTree(treeRes.result)
    } catch (error) {
      queryError = `DSHInspector.getCordisTree failed: ${error instanceof Error ? error.message : String(error)}`
    }

    try {
      await sendCmd('Log.enable')
      await waitFor(() => logEntries.length > 0, { timeoutMs: 350, intervalMs: 50, label: 'inspector log entries' }).catch(() => {})
    } catch (error) {
      const logErr = `Log.enable failed: ${error instanceof Error ? error.message : String(error)}`
      queryError = queryError ? `${queryError}; ${logErr}` : logErr
    }

    const stalls = extractStallLogEntries(logEntries)
    return {
      cordisSummary,
      stallCount: stalls.length,
      stalls,
      ...(queryError ? { queryError } : {}),
    }
  } catch (error) {
    return {
      cordisSummary: null,
      stallCount: null,
      stalls: [],
      queryError: error instanceof Error ? error.message : String(error),
    }
  } finally {
    try { ws?.close() } catch { /* ignore */ }
  }
}

export interface InspectorSummary {
  readonly enabled: boolean
  readonly mounted: boolean
  readonly slotInspectorMounted?: boolean
  readonly reason?: string
  readonly devtoolsUrl?: string
  readonly targets?: readonly unknown[]
  readonly cordisSummary?: CordisTreeSummary | null
  readonly stallCount?: number | null
  readonly stalls?: readonly string[]
}

/**
 * The Inspector oracle stated by a charter is not documentation: it must be
 * sampled (`--inspector`) and contain real Cordis fibers plus a stall count.
 */
export function validateInspectorOracle(summary: unknown): string[] {
  if (summary === null || typeof summary !== 'object' || Array.isArray(summary)) {
    return ['INSPECTOR_MISSING: no inspector summary was collected']
  }
  const s = summary as Record<string, unknown>
  const errors: string[] = []
  if (s.enabled !== true) {
    errors.push('INSPECTOR_NOT_REQUESTED: the charter requires --inspector sampling; rerun with --inspector')
  }
  if (s.mounted !== true) {
    const reason = typeof s.reason === 'string' && s.reason.trim() !== '' ? s.reason : 'inspector summary has mounted=false'
    errors.push(`INSPECTOR_NOT_MOUNTED: ${reason}`)
  }
  const cordis = s.cordisSummary
  const hostFiberCount = cordis !== null && typeof cordis === 'object' && !Array.isArray(cordis)
    ? (cordis as Record<string, unknown>).hostFiberCount
    : null
  if (typeof hostFiberCount !== 'number' || !Number.isInteger(hostFiberCount) || hostFiberCount <= 0) {
    errors.push(`INSPECTOR_NO_HOST_FIBERS: cordisSummary.hostFiberCount must be a positive integer (got ${String(hostFiberCount)})`)
  }
  if (typeof s.stallCount !== 'number' || !Number.isFinite(s.stallCount) || s.stallCount < 0) {
    errors.push(`INSPECTOR_NO_STALL_COUNT: stallCount must be a non-negative number (got ${String(s.stallCount)})`)
  }
  return errors
}

export interface StartedServer {
  readonly url: string
  readonly getLog: () => string
  readonly inspect: () => Promise<InspectorSummary>
  readonly stop: () => Promise<void>
}

export async function startScenarioServer(options: {
  readonly profile: ReusableProfile
  readonly dataDir: string
  readonly demo: boolean
  readonly shellMode: 'standalone' | 'shared'
  readonly inspector: boolean
  readonly locale?: 'zh' | 'en'
  readonly timeoutMs?: number
}): Promise<StartedServer> {
  const timeoutMs = options.timeoutMs ?? 90_000
  const env: NodeJS.ProcessEnv = {
    ...options.profile.env,
    DEALS_DATA_DIR: options.dataDir,
    DEALS_DEMO: options.demo ? '1' : '0',
    ...(options.shellMode === 'standalone' ? { DEALS_STANDALONE_SHELL: '1' } : {}),
  }
  if (options.shellMode === 'shared') {
    delete env.DEALS_STANDALONE_SHELL
  }

  let inspectorOverlayPath: string | null = null
  let inspectorAvailable = false
  let slotInspectorMounted = false
  if (options.inspector) {
    inspectorOverlayPath = join(options.profile.root, `inspector-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.patch.yml`)
    const built = buildInspectorOverlayYaml(inspectorOverlayPath)
    inspectorAvailable = built.available
    slotInspectorMounted = built.slotInspectorMounted
  }

  let localeOverlayPath: string | null = null
  if (options.locale) {
    localeOverlayPath = join(options.profile.root, `locale-${options.locale}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.patch.yml`)
    writeFileSync(localeOverlayPath, buildLocaleOverlayYaml(options.locale), 'utf8')
  }

  const args: string[] = ['--profile', options.profile.profile]
  if (options.shellMode === 'standalone') {
    args.push('--patch', HARNESS_OVERLAY)
  }
  if (localeOverlayPath) {
    args.push('--patch', localeOverlayPath)
  }
  if (inspectorAvailable && inspectorOverlayPath) {
    args.push('--patch', inspectorOverlayPath)
  }
  args.push('--port', '0', '--no-open')

  let serverText = ''
  const proc: ChildProcess = spawn('dsh', args, {
    cwd: REPO_ROOT,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  proc.stdout?.setEncoding('utf8')
  proc.stderr?.setEncoding('utf8')
  proc.stdout?.on('data', (chunk: string) => { serverText += chunk })
  proc.stderr?.on('data', (chunk: string) => { serverText += chunk })

  let url: string
  try {
    url = await waitFor(async () => {
      const m = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
      if (m) return m[1]
      if (proc.exitCode !== null || proc.signalCode !== null) {
        throw new Error(`dsh exited early (code=${String(proc.exitCode)}):\n${tailRedacted(serverText)}`)
      }
      return false
    }, { timeoutMs, intervalMs: 200, label: 'dsh web startup URL' })
  } catch (error) {
    await stopProcessTree(proc)
    if (inspectorOverlayPath) try { rmSync(inspectorOverlayPath, { force: true }) } catch { /* ignore */ }
    if (localeOverlayPath) try { rmSync(localeOverlayPath, { force: true }) } catch { /* ignore */ }
    throw error
  }

  const inspect = async (): Promise<InspectorSummary> => {
    if (!options.inspector) {
      return { enabled: false, mounted: false, reason: 'not requested' }
    }
    if (!inspectorAvailable) {
      return { enabled: true, mounted: false, reason: 'dsh-experimental-inspector package not found in installed DSH' }
    }
    const wsMatch = /devtools:\/\/devtools\/bundled\/[^\s]*ws=(127\.0\.0\.1:\d+\/devtools\/page\/[^\s&]+)/.exec(serverText)
    const httpPortMatch = /http:\/\/127\.0\.0\.1:(\d+)\/devtools\/page\//.exec(serverText)
      ?? /ws=(127\.0\.0\.1:(\d+))/.exec(serverText)
    const inspectorPort = httpPortMatch ? (httpPortMatch[2] ?? httpPortMatch[1]) : null
    if (!inspectorPort) {
      return {
        enabled: true,
        mounted: false,
        slotInspectorMounted,
        reason: 'inspector overlay mounted, but no devtools URL was printed in server log (check server.log)',
      }
    }
    const listUrl = `http://127.0.0.1:${inspectorPort}/json/list`
    try {
      const res = await fetch(listUrl)
      if (!res.ok) {
        return {
          enabled: true,
          mounted: true,
          slotInspectorMounted,
          devtoolsUrl: wsMatch ? redactToken(`ws://${wsMatch[1]}`) : undefined,
          reason: `inspector /json/list returned HTTP ${res.status}`,
        }
      }
      const targets = (await res.json()) as Record<string, unknown>[]
      const firstWsUrl = typeof targets[0]?.webSocketDebuggerUrl === 'string'
        ? targets[0].webSocketDebuggerUrl
        : (wsMatch ? `ws://${wsMatch[1]}` : null)
      const telemetry = firstWsUrl
        ? await queryInspectorTargetWs(firstWsUrl)
        : { cordisSummary: null, stallCount: null, stalls: [], queryError: 'no webSocketDebuggerUrl in /json/list' }
      return {
        enabled: true,
        mounted: true,
        slotInspectorMounted,
        devtoolsUrl: wsMatch ? redactToken(`ws://${wsMatch[1]}`) : `http://127.0.0.1:${inspectorPort}/json/list`,
        targets,
        cordisSummary: telemetry.cordisSummary,
        stallCount: telemetry.stallCount,
        stalls: telemetry.stalls,
        ...(telemetry.queryError ? { reason: telemetry.queryError } : {}),
      }
    } catch (error) {
      return {
        enabled: true,
        mounted: true,
        slotInspectorMounted,
        reason: `inspector query failed: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  return {
    url,
    getLog: () => serverText,
    inspect,
    stop: async () => {
      await stopProcessTree(proc)
      if (inspectorOverlayPath) {
        try { rmSync(inspectorOverlayPath, { force: true }) } catch { /* ignore */ }
      }
      if (localeOverlayPath) {
        try { rmSync(localeOverlayPath, { force: true }) } catch { /* ignore */ }
      }
    },
  }
}

export interface ContrastAuditItem {
  readonly selector: string
  readonly text: string
  readonly fg: string
  readonly bg: string
  readonly ratio: number
}

export interface ViewportCheckResult {
  readonly ok: boolean
  readonly present: boolean
  readonly width: number
  readonly height: number
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly viewportWidth: number
  readonly viewportHeight: number
}

export interface ClipCheckResult {
  readonly ok: boolean
  readonly clippedBy: string | null
}

export interface WheelScrollResult {
  readonly before: number
  readonly after: number
  readonly scrollHeight: number
  readonly clientHeight: number
  readonly moved: boolean
}

export interface E2eSession {
  readonly url: string
  readonly recorder: E2eRecorder
  readonly runtimeGuard: PageRuntimeGuard
  readonly send: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>
  readonly evaluate: <T = unknown>(expression: string) => Promise<T>
  readonly navigate: (targetUrl: string) => Promise<void>
  readonly reload: () => Promise<void>
  readonly dismissWelcome: () => Promise<void>
  readonly waitForReady: (timeoutMs?: number) => Promise<string>
  readonly waitForSelector: (selector: string, timeoutMs?: number) => Promise<boolean>
  readonly waitForText: (needles: readonly string[], timeoutMs?: number) => Promise<string>
  readonly click: (selector: string) => Promise<void>
  readonly realClick: (selector: string) => Promise<void>
  readonly wheelScroll: (selector: string, deltaY: number) => Promise<WheelScrollResult>
  readonly assertInViewport: (selector: string) => Promise<ViewportCheckResult>
  readonly assertNotClipped: (selector: string) => Promise<ClipCheckResult>
  readonly fillInput: (selector: string, value: string) => Promise<void>
  readonly pressKey: (key: string, options?: { readonly shift?: boolean; readonly ctrl?: boolean; readonly meta?: boolean }) => Promise<void>
  readonly setViewport: (width: number, height: number, mobile?: boolean) => Promise<void>
  readonly setColorScheme: (scheme: 'light' | 'dark') => Promise<void>
  readonly setLocale: (locale: 'zh' | 'en') => Promise<void>
  readonly setOffline: (offline: boolean) => Promise<void>
  readonly screenshot: (name: string) => Promise<string>
  readonly fetchSnapshot: <T = Record<string, unknown>>() => Promise<{ readonly status: number; readonly payload: T | null }>
  readonly fetchEvidence: (evidenceId: string, query?: string) => Promise<{ readonly status: number; readonly payload: Record<string, unknown> | null }>
  readonly checkOverflow: () => Promise<{ readonly scrollWidth: number; readonly clientWidth: number; readonly overflow: boolean }>
  readonly hitTest: (selector: string, offsetY?: number) => Promise<{ readonly ok: boolean; readonly hitTag: string | null; readonly hitClass: string | null; readonly targetZ: string | null }>
  readonly auditContrast: (selectors: readonly string[]) => Promise<ContrastAuditItem[]>
  readonly allowExpectedHttpError: (matcher: (url: string, status: number) => boolean) => () => void
  readonly step: <T>(
    stepId: string,
    action: string,
    fn: () => Promise<{ readonly value?: T; readonly oracle?: { readonly ok: boolean; readonly summary: string }; readonly screenshotName?: string }>,
    options?: { readonly timeoutMs?: number },
  ) => Promise<T | undefined>
  readonly close: () => Promise<void>
}

export async function openE2eSession(options: {
  readonly url: string
  readonly recorder: E2eRecorder
  readonly home?: string
  readonly profile?: string
  readonly locale?: 'zh' | 'en'
  readonly viewport?: { readonly width: number; readonly height: number }
}): Promise<E2eSession> {
  const chromeBinary = findChromePath()
  if (chromeBinary === null) {
    throw new Error('Chrome binary not found; set CHROME_PATH to run real-browser E2E scenarios')
  }
  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-e2e-chrome-'))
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

  let browserWs: string
  try {
    browserWs = await waitFor(async () => {
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(chromeErr)
      if (m) return m[1]
      if (chrome.exitCode !== null) throw new Error(`Chrome exited early: ${tailRedacted(chromeErr)}`)
      return false
    }, { timeoutMs: 15_000, intervalMs: 100, label: 'Chrome DevTools endpoint' })
  } catch (error) {
    chrome.kill('SIGTERM')
    rmSync(chromeDir, { recursive: true, force: true })
    throw error
  }

  const cdpPort = Number(new URL(browserWs).port)
  const targetRes = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: 'PUT' })
  const target = (await targetRes.json()) as { readonly webSocketDebuggerUrl: string }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true })
    ws.addEventListener('error', (err) => reject(new Error(String(err))), { once: true })
  })

  let seq = 0
  const pending = new CdpCommandQueue(CDP_COMMAND_TIMEOUT_MS)
  const requestMethods = new Map<string, string>()
  const requestUrls = new Map<string, string>()
  const expectedHttpFailures: { readonly match: (url: string, status: number) => boolean }[] = []
  const extraRuntimeIssues: PageRuntimeIssue[] = []
  const runtimeGuard = new PageRuntimeGuard({
    consoleErrorFilter: e2eConsoleErrorFilter,
    httpErrorFilter: (url, status) => {
      if (!e2eHttpErrorFilter(url, status)) return false
      if (expectedHttpFailures.some((rule) => rule.match(url, status))) return false
      return true
    },
    redact: redactToken,
  })
  const originalList = runtimeGuard.list.bind(runtimeGuard)
  runtimeGuard.list = () => [...originalList(), ...extraRuntimeIssues]
  let currentViewport = options.viewport ?? { width: 1440, height: 960 }
  let networkOffline = false

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data)) as Record<string, unknown>
    if (typeof msg.id === 'number' && pending.settle(msg.id, msg)) return
    runtimeGuard.observe(msg)
    const method = msg.method
    const params = msg.params as Record<string, unknown> | undefined
    if (method === 'Network.requestWillBeSent') {
      const reqId = typeof params?.requestId === 'string' ? params.requestId : ''
      const req = params?.request as Record<string, unknown> | undefined
      if (reqId && typeof req?.method === 'string') requestMethods.set(reqId, req.method)
      if (reqId && typeof req?.url === 'string') requestUrls.set(reqId, req.url)
    } else if (method === 'Network.responseReceived') {
      const reqId = typeof params?.requestId === 'string' ? params.requestId : ''
      const resp = params?.response as Record<string, unknown> | undefined
      if (typeof resp?.url === 'string' && typeof resp?.status === 'number') {
        options.recorder.recordRequest({
          method: requestMethods.get(reqId),
          url: resp.url,
          status: resp.status,
          dealsApi: resp.url.includes('/deals-butler/'),
        })
      }
    } else if (method === 'Network.loadingFailed') {
      const reqId = typeof params?.requestId === 'string' ? params.requestId : ''
      const errorText = typeof params?.errorText === 'string' ? params.errorText : 'failed'
      const canceled = params?.canceled === true
      const failedUrl = requestUrls.get(reqId) ?? 'network://failed'
      options.recorder.recordRequest({
        method: requestMethods.get(reqId),
        url: failedUrl,
        errorText,
        dealsApi: failedUrl.includes('/deals-butler/'),
      })
      if (
        shouldCountE2eLoadingFailed(failedUrl, canceled, { offline: networkOffline, errorText })
        && !expectedHttpFailures.some((rule) => rule.match(failedUrl, 0))
      ) {
        extraRuntimeIssues.push({
          kind: 'http-error',
          text: redactToken(`loadingFailed ${errorText} ${failedUrl}`),
          url: redactToken(failedUrl),
        })
      }
    } else if (method === 'Runtime.consoleAPICalled') {
      const level = typeof params?.type === 'string' ? params.type : 'log'
      const args = Array.isArray(params?.args) ? params.args as Record<string, unknown>[] : []
      const text = args.map((a) => (a.value !== undefined ? String(a.value) : String(a.description ?? ''))).join(' ')
      options.recorder.recordConsole(level, text)
    }
  })
  ws.addEventListener('close', () => pending.failAll('CDP websocket closed'))
  ws.addEventListener('error', () => pending.failAll('CDP websocket error'))

  const send = (
    method: string,
    params: Record<string, unknown> = {},
    sendOptions?: { readonly timeoutMs?: number },
  ): Promise<Record<string, unknown>> => {
    if (ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP websocket is not open (readyState=${ws.readyState}); cannot send ${method}`))
    }
    const id = ++seq
    return pending.send(id, method, () => ws.send(JSON.stringify({ id, method, params })), sendOptions?.timeoutMs)
  }

  const evaluate = async <T = unknown>(expression: string): Promise<T> => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    const resultObj = res.result as Record<string, unknown> | undefined
    if (resultObj?.exceptionDetails) {
      throw new Error(`page eval error: ${JSON.stringify(resultObj.exceptionDetails)}`)
    }
    const inner = resultObj?.result as Record<string, unknown> | undefined
    return inner?.value as T
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: currentViewport.width,
    height: currentViewport.height,
    deviceScaleFactor: 1,
    mobile: currentViewport.width <= 480,
  })

  const setViewport = async (width: number, height: number, mobile = width <= 480) => {
    currentViewport = { width, height }
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    await waitForFrames(evaluate, 2)
  }

  const setColorScheme = async (scheme: 'light' | 'dark') => {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: scheme }],
    })
    await waitFor(async () => {
      const state = await evaluate<{ readonly hasDarkAttr: boolean; readonly lum: number | null }>(`(() => {
        const hasDarkAttr = document.body.hasAttribute('data-ds-dark-theme');
        const bg = getComputedStyle(document.body).backgroundColor;
        const m = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/.exec(bg || '');
        if (!m) return { hasDarkAttr, lum: null };
        const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
        return { hasDarkAttr, lum: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 };
      })()`)
      if (state.hasDarkAttr !== (scheme === 'dark')) return false
      if (state.lum === null) return false
      return scheme === 'dark' ? state.lum < 0.35 : state.lum > 0.65
    }, { timeoutMs: 4000, intervalMs: 120, label: `real color scheme ${scheme} (body[data-ds-dark-theme])` })
  }

  const setLocale = async (locale: 'zh' | 'en') => {
    const switched = await evaluate<boolean>(`(async () => {
      const wanted = ${JSON.stringify(locale)};
      const langNow = () => (document.documentElement.lang || '').toLowerCase();
      const matches = () => wanted === 'en' ? langNow().startsWith('en') : (langNow().startsWith('zh') || langNow() === '');
      if (matches()) return true;
      const clickText = (needles) => {
        const nodes = [...document.querySelectorAll('button, [role="menuitem"], [role="option"], [role="button"], a')];
        const hit = nodes.find((el) => {
          const txt = (el.textContent || '').trim();
          const aria = (el.getAttribute('aria-label') || '').trim();
          return needles.some((n) => txt === n || aria === n || txt.includes(n) || aria.includes(n));
        });
        if (!hit) return false;
        hit.click();
        return true;
      };
      clickText(['设置', 'Settings', '账号', 'Account']);
      await new Promise((r) => setTimeout(r, 150));
      clickText(['通用设置', 'General', '通用']);
      await new Promise((r) => setTimeout(r, 150));
      clickText(['语言', 'Language']);
      await new Promise((r) => setTimeout(r, 150));
      if (wanted === 'en') clickText(['English', 'EN']);
      else clickText(['中文', '简体中文', 'Chinese']);
      await new Promise((r) => setTimeout(r, 250));
      return matches();
    })()`)
    if (!switched) {
      throw new Error(`setLocale(${locale}) failed: documentElement.lang did not switch via 设置→通用设置→语言`)
    }
    await waitForFrames(evaluate, 3)
  }

  const dismissWelcome = async () => {
    await dismissWelcomeNotice(evaluate, options.home && options.profile
      ? { acknowledged: () => welcomeNoticeAcknowledged(options.home!, options.profile!) }
      : {})
  }

  const navigate = async (targetUrl: string) => {
    const nav = await send('Page.navigate', { url: targetUrl })
    const resObj = nav.result as Record<string, unknown> | undefined
    if (typeof resObj?.errorText === 'string' && resObj.errorText !== '') {
      throw new Error(`Page.navigate failed: ${resObj.errorText}`)
    }
  }

  const reload = async () => {
    await send('Page.reload', { ignoreCache: true })
    await waitForReady()
  }

  const formatWaitTimeoutContext = async (): Promise<string> => {
    const body = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
    const excerpt = redactToken(body.replace(/\s+/g, ' ').trim()).slice(0, 240)
    return `runtimeIssues=${runtimeGuard.list().length} body=${JSON.stringify(excerpt)}`
  }

  const waitForReady = async (timeoutMs = 30_000): Promise<string> => {
    const text = await waitFor(async () => {
      const body = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      const accessFail = diagnoseAccessFailure(body)
      if (accessFail !== undefined) throw new Error(accessFail)
      if (
        body.includes('Continue')
        || body.includes('预览版说明')
        || body.includes('眼前生意盘')
        || body.includes('Deals at a glance')
        || body.includes('Business butler')
        || body.includes('生意管家')
      ) {
        return body
      }
      return false
    }, { timeoutMs, intervalMs: 250, label: 'page initial shell' }).catch(async (err: unknown) => {
      const ctx = await formatWaitTimeoutContext()
      throw new Error(`${err instanceof Error ? err.message : String(err)} (${ctx})`)
    })
    await dismissWelcome()
    await waitFor(async () => {
      const body = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      const loading = body.includes('正在读取本地数据') || body.includes('Reading local data') || body.includes('读取中…') || body.includes('Loading…')
      return !loading ? true : false
    }, { timeoutMs: 20_000, intervalMs: 200, label: 'data loading complete' }).catch(async (err: unknown) => {
      const ctx = await formatWaitTimeoutContext()
      throw new Error(`${err instanceof Error ? err.message : String(err)} (${ctx})`)
    })
    await dismissWelcome()
    return await evaluate<string>('document.body?.innerText ?? ""').catch(() => text)
  }

  const waitForSelector = async (selector: string, timeoutMs = 15_000): Promise<boolean> => {
    return await waitFor(async () => {
      const exists = await evaluate<boolean>(`Boolean(document.querySelector(${JSON.stringify(selector)}))`).catch(() => false)
      return exists ? true : false
    }, { timeoutMs, intervalMs: 120, label: `selector ${selector}` }).catch(async (err: unknown) => {
      const ctx = await formatWaitTimeoutContext()
      throw new Error(`${err instanceof Error ? err.message : String(err)} (${ctx})`)
    })
  }

  const waitForText = async (needles: readonly string[], timeoutMs = 15_000): Promise<string> => {
    return await waitFor(async () => {
      const body = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return needles.some((n) => body.includes(n)) ? body : false
    }, { timeoutMs, intervalMs: 150, label: `text [${needles.join(' | ')}]` })
  }

  const click = async (selector: string) => {
    await waitForSelector(selector)
    const ok = await evaluate<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      el.click();
      return true;
    })()`)
    if (!ok) throw new Error(`Failed to click ${selector}`)
  }

  const assertInViewport = async (selector: string): Promise<ViewportCheckResult> => {
    const res = await evaluate<ViewportCheckResult>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (!el) {
        return { ok: false, present: false, width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0, viewportWidth: vw, viewportHeight: vh };
      }
      const r = el.getBoundingClientRect();
      const inView = r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
      return {
        ok: inView,
        present: true,
        width: r.width,
        height: r.height,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        viewportWidth: vw,
        viewportHeight: vh,
      };
    })()`)
    return res
  }

  const assertNotClipped = async (selector: string): Promise<ClipCheckResult> => {
    return await evaluate<ClipCheckResult>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, clippedBy: 'missing' };
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return { ok: false, clippedBy: 'zero-area' };
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const createsFixedContainingBlock = (cs) => (
        (cs.transform && cs.transform !== 'none')
        || (cs.filter && cs.filter !== 'none')
        || (cs.perspective && cs.perspective !== 'none')
        || (cs.backdropFilter && cs.backdropFilter !== 'none')
        || /layout|paint|strict|content/.test(cs.contain || '')
        || /transform|filter|perspective/.test(cs.willChange || '')
      );
      let passedFixed = getComputedStyle(el).position === 'fixed';
      for (let cur = el.parentElement; cur && cur !== document.documentElement; cur = cur.parentElement) {
        const cs = getComputedStyle(cur);
        if (passedFixed) {
          if (!createsFixedContainingBlock(cs)) continue;
          passedFixed = false;
        }
        const clipsX = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.overflowX === 'scroll' || cs.overflowX === 'auto';
        const clipsY = cs.overflowY === 'hidden' || cs.overflowY === 'clip' || cs.overflowY === 'scroll' || cs.overflowY === 'auto';
        if (clipsX || clipsY) {
          const pr = cur.getBoundingClientRect();
          if (clipsX && (cx < pr.left - 1 || cx > pr.right + 1)) {
            return { ok: false, clippedBy: cur.tagName.toLowerCase() + (typeof cur.className === 'string' && cur.className.trim() ? '.' + cur.className.trim().split(/\\s+/)[0] : '') };
          }
          if (clipsY && (cy < pr.top - 1 || cy > pr.bottom + 1)) {
            return { ok: false, clippedBy: cur.tagName.toLowerCase() + (typeof cur.className === 'string' && cur.className.trim() ? '.' + cur.className.trim().split(/\\s+/)[0] : '') };
          }
        }
        if (cs.position === 'fixed') passedFixed = true;
      }
      return { ok: true, clippedBy: null };
    })()`)
  }

  const realClick = async (selector: string) => {
    await waitForSelector(selector)
    const vp = await assertInViewport(selector)
    if (!vp.ok) {
      throw new Error(`realClick(${selector}): element not fully in viewport (${JSON.stringify(vp)})`)
    }
    const clip = await assertNotClipped(selector)
    if (!clip.ok) {
      throw new Error(`realClick(${selector}): element clipped by ${clip.clippedBy}`)
    }
    const center = await evaluate<{ readonly ok: boolean; readonly x: number; readonly y: number; readonly hitTag: string | null; readonly hitClass: string | null }>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, x: 0, y: 0, hitTag: null, hitClass: null };
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return {
        ok: Boolean(hit && (el === hit || el.contains(hit))),
        x,
        y,
        hitTag: hit?.tagName ?? null,
        hitClass: typeof hit?.className === 'string' ? hit.className : null,
      };
    })()`)
    if (!center.ok) {
      throw new Error(`realClick(${selector}): hit-test occluded by <${center.hitTag}> (${center.hitClass}) at (${Math.round(center.x)},${Math.round(center.y)})`)
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y, button: 'none' })
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: center.x, y: center.y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: center.x, y: center.y, button: 'left', clickCount: 1 })
    await waitForFrames(evaluate, 2)
  }

  const wheelScroll = async (selector: string, deltaY: number): Promise<WheelScrollResult> => {
    await waitForSelector(selector)
    const info = await evaluate<{ readonly ok: boolean; readonly x: number; readonly y: number; readonly before: number; readonly scrollHeight: number; readonly clientHeight: number }>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, x: 0, y: 0, before: 0, scrollHeight: 0, clientHeight: 0 };
      const r = el.getBoundingClientRect();
      const visLeft = Math.max(0, r.left);
      const visRight = Math.min(window.innerWidth, r.right);
      const visTop = Math.max(0, r.top);
      const visBottom = Math.min(window.innerHeight, r.bottom);
      const x = (visLeft + visRight) / 2;
      const y = (visTop + visBottom) / 2;
      return {
        ok: visRight > visLeft && visBottom > visTop,
        x,
        y,
        before: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    })()`)
    if (!info.ok) {
      return { before: info.before, after: info.before, scrollHeight: info.scrollHeight, clientHeight: info.clientHeight, moved: false }
    }
    await send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: info.x,
      y: info.y,
      deltaX: 0,
      deltaY,
    })
    await waitForFrames(evaluate, 3)
    const after = await evaluate<{ readonly scrollTop: number; readonly scrollHeight: number; readonly clientHeight: number }>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return el ? { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight } : { scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
    })()`)
    return {
      before: info.before,
      after: after.scrollTop,
      scrollHeight: after.scrollHeight,
      clientHeight: after.clientHeight,
      moved: after.scrollTop !== info.before,
    }
  }

  const fillInput = async (selector: string, value: string) => {
    await waitForSelector(selector)
    const ok = await evaluate<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, ${JSON.stringify(value)});
      else el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    if (!ok) throw new Error(`Failed to fill ${selector}`)
  }

  const pressKey = async (
    key: string,
    mods: { readonly shift?: boolean; readonly ctrl?: boolean; readonly meta?: boolean } = {},
  ) => {
    const modifiers = (mods.shift ? 8 : 0) | (mods.ctrl ? 2 : 0) | (mods.meta ? 4 : 0)
    const codeMap: Record<string, { readonly code: string; readonly keyCode: number }> = {
      Escape: { code: 'Escape', keyCode: 27 },
      Enter: { code: 'Enter', keyCode: 13 },
      Tab: { code: 'Tab', keyCode: 9 },
      ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
      ArrowRight: { code: 'ArrowRight', keyCode: 39 },
    }
    const meta = codeMap[key] ?? { code: key, keyCode: key.charCodeAt(0) }
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code: meta.code,
      windowsVirtualKeyCode: meta.keyCode,
      modifiers,
    })
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code: meta.code,
      windowsVirtualKeyCode: meta.keyCode,
      modifiers,
    })
    await waitForFrames(evaluate, 2)
  }

  const setOffline = async (offline: boolean) => {
    networkOffline = offline
    await send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: offline ? 0 : -1,
      uploadThroughput: offline ? 0 : -1,
    })
  }

  const screenshot = async (name: string): Promise<string> => {
    const captured = await send('Page.captureScreenshot', { format: 'png' })
    const resObj = captured.result as Record<string, unknown> | undefined
    const data = resObj?.data
    if (typeof data !== 'string' || data === '') throw new Error(`Empty screenshot for ${name}`)
    return options.recorder.saveScreenshot(name, Buffer.from(data, 'base64'))
  }

  const fetchSnapshot = async <T = Record<string, unknown>>() => {
    return await evaluate<{ readonly status: number; readonly payload: T | null }>(`(async () => {
      const r = await fetch('/deals-butler/snapshot', { cache: 'no-store' });
      const payload = await r.json().catch(() => null);
      return { status: r.status, payload };
    })()`)
  }

  const fetchEvidence = async (evidenceId: string, query = '') => {
    const url = `/deals-butler/evidence?id=${encodeURIComponent(evidenceId)}${query ? `&${query}` : ''}`
    return await evaluate<{ readonly status: number; readonly payload: Record<string, unknown> | null }>(`(async () => {
      const r = await fetch(${JSON.stringify(url)}, { cache: 'no-store' });
      const payload = await r.json().catch(() => null);
      return { status: r.status, payload };
    })()`)
  }

  const allowExpectedHttpError = (matcher: (url: string, status: number) => boolean) => {
    const entry = { match: matcher }
    expectedHttpFailures.push(entry)
    return () => {
      const idx = expectedHttpFailures.indexOf(entry)
      if (idx !== -1) expectedHttpFailures.splice(idx, 1)
    }
  }

  const checkOverflow = async () => {
    return await evaluate<{ readonly scrollWidth: number; readonly clientWidth: number; readonly overflow: boolean }>(`(() => {
      const sw = document.documentElement.scrollWidth;
      const cw = document.documentElement.clientWidth;
      return { scrollWidth: sw, clientWidth: cw, overflow: sw > cw + 1 };
    })()`)
  }

  const hitTest = async (selector: string, offsetY = 80) => {
    return await evaluate<{ readonly ok: boolean; readonly hitTag: string | null; readonly hitClass: string | null; readonly targetZ: string | null }>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, hitTag: null, hitClass: null, targetZ: null };
      const r = el.getBoundingClientRect();
      const targetZ = getComputedStyle(el).zIndex;
      if (r.width <= 0 || r.height <= 0) return { ok: false, hitTag: null, hitClass: null, targetZ };
      const x = r.left + r.width / 2;
      const y = r.top + (r.height > ${JSON.stringify(offsetY)} ? ${JSON.stringify(offsetY)} : r.height / 2);
      if (x < 0 || x >= window.innerWidth || y < 0 || y >= window.innerHeight) {
        return { ok: false, hitTag: null, hitClass: null, targetZ };
      }
      const hit = document.elementFromPoint(x, y);
      return {
        ok: Boolean(hit && el.contains(hit)),
        hitTag: hit?.tagName ?? null,
        hitClass: typeof hit?.className === 'string' ? hit.className : null,
        targetZ,
      };
    })()`)
  }

  const auditContrast = async (selectors: readonly string[]): Promise<ContrastAuditItem[]> => {
    return await evaluate<ContrastAuditItem[]>(`(() => {
      const parseRgb = (c) => {
        const m = /rgba?\\((\\d+(?:\\.\\d+)?),\\s*(\\d+(?:\\.\\d+)?),\\s*(\\d+(?:\\.\\d+)?)(?:,\\s*([\\d.]+))?/.exec(c || '');
        if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
        const s = /color\\(srgb\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)(?:\\s*\\/\\s*([\\d.]+))?/.exec(c || '');
        if (s) return [Math.round(Number(s[1]) * 255), Math.round(Number(s[2]) * 255), Math.round(Number(s[3]) * 255), s[4] === undefined ? 1 : Number(s[4])];
        return null;
      };
      const composite = (layers, canvas) => {
        let out = [canvas[0], canvas[1], canvas[2]];
        for (let i = layers.length - 1; i >= 0; i -= 1) {
          const c = layers[i];
          const a = Math.max(0, Math.min(1, c[3]));
          out = [c[0] * a + out[0] * (1 - a), c[1] * a + out[1] * (1 - a), c[2] * a + out[2] * (1 - a)];
        }
        return [Math.round(out[0]), Math.round(out[1]), Math.round(out[2])];
      };
      const lum = ([r, g, b]) => {
        const ch = [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
      };
      const baseCanvas = document.body.hasAttribute('data-ds-dark-theme') ? [21, 21, 23] : [255, 255, 255];
      const effectiveBg = (el) => {
        const layers = [];
        for (let cur = el; cur; cur = cur.parentElement) {
          const parsed = parseRgb(getComputedStyle(cur).backgroundColor);
          if (parsed && parsed[3] > 0) {
            layers.push(parsed);
            if (parsed[3] >= 1) break;
          }
        }
        return composite(layers, baseCanvas);
      };
      const out = [];
      const missingSelectors = [];
      for (const sel of ${JSON.stringify(selectors)}) {
        const els = [...document.querySelectorAll(sel)].slice(0, 5);
        let sampled = 0;
        for (const el of els) {
          const text = (el.textContent || '').trim().slice(0, 40);
          if (!text) continue;
          const fg = parseRgb(getComputedStyle(el).color);
          const bg = effectiveBg(el);
          if (!fg || !bg) continue;
          const effFg = fg[3] < 1 ? composite([fg], bg) : [fg[0], fg[1], fg[2]];
          const l1 = lum(effFg);
          const l2 = lum(bg);
          const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          out.push({ selector: sel, text, fg: getComputedStyle(el).color, bg: 'rgb(' + bg[0] + ',' + bg[1] + ',' + bg[2] + ')', ratio: Math.round(ratio * 100) / 100 });
          sampled += 1;
        }
        if (sampled === 0) missingSelectors.push(sel);
      }
      out.missingSelectors = missingSelectors;
      return out;
    })()`)
  }

  const step = async <T>(
    stepId: string,
    action: string,
    fn: () => Promise<{ readonly value?: T; readonly oracle?: { readonly ok: boolean; readonly summary: string }; readonly screenshotName?: string }>,
    stepOptions?: { readonly timeoutMs?: number },
  ): Promise<T | undefined> => {
    const startedAt = new Date().toISOString()
    const t0 = Date.now()
    const timeoutMs = stepOptions?.timeoutMs ?? E2E_STEP_TIMEOUT_MS
    try {
      const result = await withDeadline(fn(), timeoutMs, `E2E step ${stepId}`)
      const shotPath = result.screenshotName ? await screenshot(result.screenshotName) : undefined
      options.recorder.recordStep({
        stepId,
        action,
        startedAt,
        durationMs: Date.now() - t0,
        status: result.oracle && !result.oracle.ok ? 'fail' : 'pass',
        ...(result.oracle ? { dualTrackOracle: result.oracle } : {}),
        ...(shotPath ? { screenshot: shotPath } : {}),
      })
      if (result.oracle && !result.oracle.ok) {
        throw new Error(`Dual-track oracle failed at ${stepId}: ${result.oracle.summary}`)
      }
      return result.value
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error)
      const stack = error instanceof Error ? (error.stack ?? error.message) : String(error)
      let failShot: string | undefined
      let screenshotError: string | undefined
      try {
        failShot = await screenshot(`FAIL-${stepId}.png`)
      } catch (shotErr) {
        screenshotError = shotErr instanceof Error ? shotErr.message : String(shotErr)
      }
      let bodyExcerpt = ''
      try { bodyExcerpt = (await evaluate<string>('document.body?.innerText ?? ""')).slice(0, 1500) } catch { /* ignore */ }
      let snapshotMeta: Record<string, unknown> | null = null
      try {
        const snap = await fetchSnapshot<Record<string, unknown>>()
        const p = snap.payload
        snapshotMeta = {
          status: snap.status,
          ...(p !== null && typeof p === 'object' && !Array.isArray(p) ? p : {}),
        }
      } catch { /* ignore */ }
      options.recorder.writeFailureDump({
        scenarioId: options.recorder.scenarioId,
        stepId,
        action,
        error: errMsg,
        stack,
        url: options.url,
        viewport: currentViewport,
        bodyExcerpt,
        snapshotMeta,
        screenshot: failShot,
        ...(screenshotError === undefined ? {} : { screenshotError }),
        durationMs: Date.now() - t0,
        console: options.recorder.consoleTail(),
        network: options.recorder.networkTail(),
        runtimeIssues: runtimeGuard.list(),
      })
      options.recorder.recordStep({
        stepId,
        action,
        startedAt,
        durationMs: Date.now() - t0,
        status: 'fail',
        ...(failShot ? { screenshot: failShot } : {}),
        error: errMsg,
      })
      throw error
    }
  }

  return {
    url: options.url,
    recorder: options.recorder,
    runtimeGuard,
    send,
    evaluate,
    navigate,
    reload,
    dismissWelcome,
    waitForReady,
    waitForSelector,
    waitForText,
    click,
    realClick,
    wheelScroll,
    assertInViewport,
    assertNotClipped,
    fillInput,
    pressKey,
    setViewport,
    setColorScheme,
    setLocale,
    setOffline,
    screenshot,
    fetchSnapshot,
    fetchEvidence,
    checkOverflow,
    hitTest,
    auditContrast,
    allowExpectedHttpError,
    step,
    close: async () => {
      try { ws.close() } catch { /* ignore */ }
      await stopProcessTree(chrome)
      const scratchSnapshot = captureScratchDirs([chromeDir])
      try { rmSync(chromeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* ignore */ }
      if (existsSync(options.recorder.runDir)) {
        const artifactFiles = readdirSync(options.recorder.runDir)
          .map((name) => join(options.recorder.runDir, name))
          .filter((p) => {
            try {
              const st = statSync(p)
              return st.isFile() && st.size > 0
            } catch {
              return false
            }
          })
        if (artifactFiles.length > 0) {
          assertEvidenceSurvivedCleanup(artifactFiles, scratchSnapshot)
        }
      }
    },
  }
}
