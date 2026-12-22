#!/usr/bin/env node
/**
 * Clean-profile check for the staged distribution.
 *
 * It installs the generated TGZ into a throwaway DSH_HOME, checks the installed
 * files and composed config, starts the web server from that profile, and hands
 * the printed URL to the existing live page probe. It never uses the repository
 * harness home or a user's profile.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { redactToken } from './page-diagnostics.ts'
import { findInternalAgentDocs } from './dist-diagnostics.ts'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const distDir = join(repoRoot, '_dist')
const distPackage = join(distDir, 'dsh-deals-butler')
const manifest = JSON.parse(readFileSync(join(distPackage, 'package.json'), 'utf8'))
const shortName = manifest.name.replace(/^@[^/]+\//, '')
const tgzPath = join(distDir, `${shortName}-${manifest.version}.tgz`)
const profile = 'business-butler-dist-smoke'
const timeoutMs = Number(process.env.DIST_SMOKE_TIMEOUT_MS ?? 90000)
const root = mkdtempSync(join(tmpdir(), 'deals-dist-smoke-'))
const home = join(root, 'home')
const dataDir = join(repoRoot, 'deals-workspace', '生意管家')
const env = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: '1' }

let server: any
let serverText = ''
let serverError = ''
let failure = null

function redact(text: any) {
  return redactToken(String(text))
}

function tail(text: any, lines = 25) {
  return redact(text).split('\n').slice(-lines).join('\n')
}

function run(label: any, args: any) {
  const result = spawnSync('dsh', args, { cwd: repoRoot, env, encoding: 'utf8' })
  if (result.error) throw new Error(`${label}：无法启动 dsh (${result.error.message})`)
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
  if (!existsSync(tgzPath)) throw new Error(`缺少发布暂存 TGZ：${tgzPath}；先运行 pnpm build:dist`)
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('DIST_SMOKE_TIMEOUT_MS 必须是正数毫秒')

  run('创建临时 dist profile', ['--profile', profile, '--from-default-profile', 'web', '--dump-default-config'])
  run('安装 TGZ 到临时 profile', ['plugin', '--profile', profile, 'add', `file:${tgzPath}`])
  const dumped = run('导出安装后的配置', ['--profile', profile, '--dump-config'])
  for (const required of ['deals-butler', 'preset-deals', 'deals-tools']) {
    if (!dumped.stdout.includes(required)) throw new Error(`TGZ 安装后的 --dump-config 缺少 ${required}`)
  }
  const installed = join(home, 'profiles', profile, 'node_modules', '@local', 'dsh-deals-butler')
  for (const relative of ['lib/host/index.js', 'lib/client/index.js', 'lib/tools/index.js', 'presets/deals/skills/deals-weekly/SKILL.md']) {
    if (!existsSync(join(installed, relative))) throw new Error(`TGZ 安装副本缺少 ${relative}`)
  }
  const internalAgentDocs = findInternalAgentDocs(installed)
  if (internalAgentDocs.length > 0) {
    throw new Error(`TGZ 安装副本包含内部 AGENTS 文档：${internalAgentDocs.join('、')}`)
  }

  const harnessOverlay = join(repoRoot, 'tools', 'harness.patch.yml')
  server = spawn('dsh', ['--profile', profile, '--patch', harnessOverlay, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (chunk: any) => { serverText += chunk })
  server.stderr.on('data', (chunk: any) => { serverError += chunk })

  const deadline = Date.now() + timeoutMs
  let url
  while (Date.now() < deadline) {
    const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
    if (match !== null) {
      url = match[1]
      break
    }
    if (!serverRunning()) throw new Error(`TGZ profile 的 Web 进程提前退出：\n${tail(serverText + serverError)}`)
    await sleep(250)
  }
  if (url === undefined) throw new Error(`等待 TGZ profile 的 dsh web 启动超时：\n${tail(serverText + serverError)}`)

  const pageProbe = spawnSync(process.execPath, ['probes/page-smoke.ts', '--url', url], {
    cwd: repoRoot,
    env: { ...process.env, DSH_HOME: home },
    encoding: 'utf8',
    timeout: timeoutMs,
  })
  if (pageProbe.error) throw new Error(`TGZ 页面探针无法启动：${pageProbe.error.message}`)
  if (pageProbe.status !== 0) {
    throw new Error(`TGZ 页面探针失败（exit ${pageProbe.status}）：\n${tail(pageProbe.stdout + pageProbe.stderr)}`)
  }
}

try {
  await main()
  console.log('dist-smoke: ok — staged TGZ installs in a clean profile, its web boots, and the real page renders')
} catch (error) {
  failure = error
  console.error(`dist-smoke: failed — ${redact(error instanceof Error ? error.message : String(error))}`)
} finally {
  await stopServer()
  rmSync(root, { recursive: true, force: true })
  if (failure !== null) process.exitCode = 1
}
