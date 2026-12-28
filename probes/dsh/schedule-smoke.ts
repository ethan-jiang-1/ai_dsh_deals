#!/usr/bin/env node
/**
 * Isolated schedule probe.
 *
 * Creates a throwaway DSH_HOME/profile, installs the schedule probe bundle,
 * starts the Web Host, and lets the probe create one dedicated deals session
 * plus three weekly RRULE schedules targeting that session. The probe prints
 * the stored records and then deletes the schedules. This verifies the Host
 * schedule service, target/session validation and next-occurrence calculation
 * without touching any real user profile or leaving active tasks behind.
 *
 *   pnpm probe:schedule
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { stopProcessTree } from '../shared/runtime-fixture.ts'
import { waitFor } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const probePlugin = join(repoRoot, 'probes', 'bundles', 'schedule-probe')
const profile = 'business-butler-schedule-smoke'
const timeoutMs = Number(process.env.SCHEDULE_SMOKE_TIMEOUT_MS ?? 60000)
const root = mkdtempSync(join(tmpdir(), 'deals-schedule-smoke-'))
const home = join(root, 'home')
const workspace = join(root, 'workspace')
const env = {
  ...process.env,
  DSH_HOME: home,
  ...repoPnpmStoreEnv(repoRoot),
  DEALS_SCHEDULE_PROBE: '1',
  DEALS_PROBE_WORKSPACE: workspace,
}
const expected = [
  { key: 'money', title: '钱够不够', weekday: 'Mon', hour: '08', minute: '30', tool: 'deals_overview', day: 'MO' },
  { key: 'risk', title: '哪单要出事', weekday: 'Wed', hour: '08', minute: '30', tool: 'deals_health', day: 'WE' },
  { key: 'quote', title: '报价与条款回看', weekday: 'Fri', hour: '16', minute: '30', tool: 'deals_quote', day: 'FR' },
]

let server: ChildProcess | undefined
let stdoutText = ''
let stderrText = ''

function redact(text: unknown): string {
  return String(text).replace(/token=[^\s&]+/g, 'token=<redacted>')
}

function tail(text: unknown, lines = 30): string {
  return redact(String(text)).split('\n').slice(-lines).join('\n')
}

function latestJsonLine<T = unknown>(text: string, prefix: string): T | undefined {
  const lines = String(text).split('\n').filter((line) => line.startsWith(`${prefix} `))
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      return JSON.parse(lines[index].slice(prefix.length + 1)) as T
    } catch {
      // An incomplete final line while the probe is writing is ignored.
    }
  }
  return undefined
}

function run(label: string, command: string, args: string[]) {
  const result = spawnSync(command, args, { cwd: repoRoot, env, encoding: 'utf8' })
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
  await stopProcessTree(server)
}

function localParts(iso: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso))
  return Object.fromEntries(parts.map((part) => [part.type, part.value]))
}

async function main() {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('SCHEDULE_SMOKE_TIMEOUT_MS 必须是正数毫秒')
  if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
  if (!existsSync(probePlugin)) throw new Error(`缺少 ${probePlugin}`)
  mkdirSync(workspace, { recursive: true })
  run('创建临时 harness', process.execPath, [harnessTool, 'setup', '--home', home, '--profile', profile])
  run('安装 schedule 探针', 'dsh', ['plugin', '--profile', profile, 'add', `file:${probePlugin}`])

  server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout?.setEncoding('utf8')
  server.stderr?.setEncoding('utf8')
  server.stdout?.on('data', (chunk: string) => { stdoutText += chunk })
  server.stderr?.on('data', (chunk: string) => { stderrText += chunk })

  let probe: {
    readonly sessionId?: string
    readonly tasks: ReadonlyArray<{
      readonly key?: string
      readonly title?: string
      readonly kind?: string
      readonly rrule: string
      readonly prompt: string
      readonly target?: { readonly kind?: string; readonly sessionId?: string }
      readonly status?: string
      readonly scheduledAt: string
    }>
  } | undefined
  let done: { readonly remainingActive?: number } | undefined
  let error: unknown
  try {
    await waitFor(
      () => {
        probe = latestJsonLine<typeof probe>(stdoutText, 'SCHEDULE_PROBE')
        done = latestJsonLine<typeof done>(stdoutText, 'SCHEDULE_PROBE_DONE')
        error = latestJsonLine(stdoutText, 'SCHEDULE_PROBE_ERROR')
        if (error !== undefined) return true
        if (probe !== undefined && done !== undefined) return true
        if (!serverRunning()) {
          const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
          throw new Error(`harness 在 schedule 探针完成前退出：\n${tail(detail)}`)
        }
        return false
      },
      { timeoutMs, intervalMs: 250, label: 'schedule probe' },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (!message.startsWith('waitFor:')) throw err
  }
  if (error !== undefined) throw new Error(`schedule 探针失败：${JSON.stringify(error)}`)
  if (probe === undefined || done === undefined) {
    const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
    throw new Error(`等待 schedule 探针超时（${timeoutMs}ms）：\n${tail(detail)}`)
  }
  if (probe.tasks.length !== 3) throw new Error(`期望 3 条任务，实际 ${probe.tasks.length}`)
  if (done.remainingActive !== 0) throw new Error(`删除后仍有 ${done.remainingActive} 条活动任务`)
  for (const spec of expected) {
    const task = probe.tasks.find((item) => item.key === spec.key)
    if (task === undefined) throw new Error(`缺少任务 ${spec.key}`)
    if (task.title !== spec.title) throw new Error(`任务 ${spec.key} 标题不符：${task.title}`)
    if (task.kind !== 'rrule') throw new Error(`任务 ${spec.key} 不是 rrule：${task.kind}`)
    if (!task.rrule.includes(`BYDAY=${spec.day}`) || !task.rrule.includes('TZID=Asia/Shanghai')) {
      throw new Error(`任务 ${spec.key} 的 rrule 不含 ${spec.day}/Asia/Shanghai：${task.rrule}`)
    }
    if (!task.prompt.includes('deals_scan') || !task.prompt.includes(spec.tool)) {
      throw new Error(`任务 ${spec.key} 的 prompt 没有引用 deals_scan/${spec.tool}`)
    }
    if (task.target?.kind !== 'session' || task.target.sessionId !== probe.sessionId) {
      throw new Error(`任务 ${spec.key} 没有投递到同一个专用会话：${JSON.stringify(task.target)}`)
    }
    if (task.status !== 'active') throw new Error(`任务 ${spec.key} 状态不是 active：${task.status}`)
    if (new Date(task.scheduledAt).getTime() <= Date.now()) throw new Error(`任务 ${spec.key} 的下一次时间不在未来：${task.scheduledAt}`)
    const parts = localParts(task.scheduledAt)
    if (parts.weekday !== spec.weekday || parts.hour !== spec.hour || parts.minute !== spec.minute) {
      throw new Error(`任务 ${spec.key} 下一次本地时间不符：${JSON.stringify(parts)}`)
    }
  }
  console.log(`schedule-smoke: ok — dedicated deals session ${probe.sessionId}; three weekly rrule schedules targeted that session, next local times matched, and all three were deleted (remaining active ${done.remainingActive})`)
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  await stopServer()
  rmSync(root, { recursive: true, force: true })
}
