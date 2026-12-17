#!/usr/bin/env node
/**
 * Repeatable installation / startup / preset-mount probe.
 *
 * It creates a throwaway DSH_HOME under the system temp directory, creates a
 * dedicated profile through tools/harness.mjs, installs this repo's bundle and
 * probes/harness-preset-probe, checks the composed config, starts the Web app
 * on a random port, and waits for the live Host preset roster. It never touches
 * the repository runtime home or a user's DSH profile.
 *
 *   pnpm probe:harness
 *   pnpm probe:harness -- --keep
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const harnessTool = join(repoRoot, 'tools', 'harness.mjs')
const probePlugin = join(repoRoot, 'probes', 'harness-preset-probe')
const profile = 'business-butler-smoke'
const keep = process.argv.includes('--keep')
const timeoutMs = Number(process.env.HARNESS_SMOKE_TIMEOUT_MS ?? 60000)
const root = mkdtempSync(join(tmpdir(), 'deals-harness-smoke-'))
const home = join(root, 'home')
const env = { ...process.env, DSH_HOME: home }

let server
let stdoutText = ''
let stderrText = ''
let failure = null

function redact(text) {
  return String(text).replace(/token=[^\s&]+/g, 'token=<redacted>')
}

function tail(text, lines = 30) {
  return redact(String(text)).split('\n').slice(-lines).join('\n')
}

function run(label, command, args) {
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
  if (!serverRunning()) return
  if (process.platform !== 'win32') {
    try {
      process.kill(-server.pid, 'SIGTERM')
    } catch {
      server.kill('SIGTERM')
    }
  } else {
    server.kill('SIGTERM')
  }
  for (let index = 0; index < 30 && serverRunning(); index += 1) await sleep(100)
  if (serverRunning()) {
    if (process.platform !== 'win32') {
      try {
        process.kill(-server.pid, 'SIGKILL')
      } catch {
        server.kill('SIGKILL')
      }
    } else {
      server.kill('SIGKILL')
    }
    await sleep(200)
  }
}

async function main() {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('HARNESS_SMOKE_TIMEOUT_MS 必须是正数毫秒')
  if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
  if (!existsSync(probePlugin)) throw new Error(`缺少 ${probePlugin}`)

  run('创建临时 harness', process.execPath, [
    harnessTool,
    'setup',
    '--home',
    home,
    '--profile',
    profile,
  ])
  run('安装 preset 探针', 'dsh', ['plugin', '--profile', profile, 'add', `file:${probePlugin}`])

  const dumped = run('导出配置', 'dsh', ['--profile', profile, '--dump-config'])
  for (const required of ['deals-butler', 'preset-deals', 'deals-tools', 'deals-harness-preset-probe']) {
    if (!dumped.stdout.includes(required)) throw new Error(`--dump-config 缺少 ${required}`)
  }

  const installed = join(home, 'profiles', profile, 'node_modules', '@local', 'dsh-deals-butler')
  if (!existsSync(join(installed, 'presets', 'deals', 'skills'))) {
    throw new Error('安装副本缺少 presets/deals/skills')
  }

  server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (chunk) => { stdoutText += chunk })
  server.stderr.on('data', (chunk) => { stderrText += chunk })

  const deadline = Date.now() + timeoutMs
  let deals
  while (Date.now() < deadline) {
    const line = stdoutText
      .split('\n')
      .find((candidate) => candidate.startsWith('PRESET_PROBE '))
    if (line !== undefined) {
      let rows
      try {
        rows = JSON.parse(line.slice('PRESET_PROBE '.length))
      } catch {
        rows = undefined
      }
      if (Array.isArray(rows)) {
        const row = rows.find((candidate) => candidate?.id === 'deals')
        if (row !== undefined) {
          deals = row
          break
        }
      }
    }
    if (!serverRunning()) {
      const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
      throw new Error(`harness 进程在 preset 就绪前退出：\n${tail(detail)}`)
    }
    await sleep(250)
  }
  if (deals === undefined) {
    const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
    throw new Error(`等待 preset 就绪超时（${timeoutMs}ms）：\n${tail(detail)}`)
  }
  if (deals.broken !== null) throw new Error(`preset deals 挂载失败：${String(deals.broken)}`)
  if (deals.name !== '生意管家') throw new Error(`preset deals 名称不符：期望 生意管家，实际 ${String(deals.name)}`)
  if (!stdoutText.includes('dsh web:')) throw new Error('没有观察到 dsh web: 启动横幅')
  if (/did not activate|ERR_MODULE_NOT_FOUND/.test(stdoutText + stderrText)) {
    throw new Error('启动输出包含激活或模块加载错误')
  }
}

try {
  await main()
  console.log('harness-smoke: ok — isolated setup, dump-config, Web startup and preset mount (deals broken:null)')
} catch (error) {
  failure = error
  console.error(`harness-smoke: failed — ${redact(error instanceof Error ? error.message : String(error))}`)
} finally {
  await stopServer()
  if (keep) {
    console.error(`harness-smoke: kept temp home at ${root}`)
  } else {
    rmSync(root, { recursive: true, force: true })
  }
  if (failure !== null) process.exitCode = 1
}
