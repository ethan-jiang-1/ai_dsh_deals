#!/usr/bin/env node
/**
 * Repeatable installation / startup / preset-mount probe.
 *
 * It creates a throwaway DSH_HOME under the system temp directory, creates a
 * dedicated profile through tools/harness.ts, installs this repo's bundle and
 * probes/harness-preset-probe, checks the composed config, starts the Web app
 * on a random port, and waits for the live Host preset roster plus the skill
 * catalog in the deals generation scope. It never touches the repository
 * runtime home or a user's DSH profile.
 *
 *   pnpm probe:harness
 *   pnpm probe:harness -- --keep
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

import { repoPnpmStoreEnv } from '../tools/pnpm-store.ts'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const harnessTool = join(repoRoot, 'tools', 'harness.ts')
const probePlugin = join(repoRoot, 'probes', 'harness-preset-probe')
const sourceSkillsDir = join(repoRoot, 'packages', 'dsh-deals-butler', 'presets', 'deals', 'skills')
const profile = 'business-butler-smoke'
const keep = process.argv.includes('--keep')
const timeoutMs = Number(process.env.HARNESS_SMOKE_TIMEOUT_MS ?? 60000)
const root = mkdtempSync(join(tmpdir(), 'deals-harness-smoke-'))
const home = join(root, 'home')
const workspace = join(home, 'workspace')
const agentsHome = join(home, 'agents')
const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home, ...repoPnpmStoreEnv(repoRoot) }
const decoys = [
  { name: 'deals-decoy-dsh-user', file: join(home, 'skills', 'deals-decoy-dsh-user', 'SKILL.md') },
  { name: 'deals-decoy-agents-user', file: join(agentsHome, 'skills', 'deals-decoy-agents-user', 'SKILL.md') },
  { name: 'deals-decoy-project-dsh', file: join(workspace, '.dsh', 'skills', 'deals-decoy-project-dsh', 'SKILL.md') },
  { name: 'deals-decoy-project-agents', file: join(workspace, '.agents', 'skills', 'deals-decoy-project-agents', 'SKILL.md') },
]

let server: any
let stdoutText = ''
let stderrText = ''
let failure = null
let expectedSkillCount = 0
let projectionInfo: any

function redact(text: any) {
  return String(text).replace(/token=[^\s&]+/g, 'token=<redacted>')
}

function tail(text: any, lines = 30) {
  return redact(String(text)).split('\n').slice(-lines).join('\n')
}

function latestJsonLine(text: string, prefix: string): any {
  const lines = String(text).split('\n').filter((line) => line.startsWith(`${prefix} `))
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      return JSON.parse(lines[index].slice(prefix.length + 1))
    } catch {
      // An incomplete final line while the probe is writing is ignored.
    }
  }
  return undefined
}

function run(label: any, command: any, args: any) {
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
  const expectedSkills = readdirSync(sourceSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  if (expectedSkills.length === 0) throw new Error('源 skill 目录为空，无法验证 DSH skill 发现')
  expectedSkillCount = expectedSkills.length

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

  // Default-root decoys prove that the preset's includeDefaultRoots:false
  // really excludes project and user skills; if any appear when the registered
  // skill catalog is read for the deals scope, isolation is broken.
  mkdirSync(join(workspace, '.git'), { recursive: true })
  for (const decoy of decoys) {
    mkdirSync(dirname(decoy.file), { recursive: true })
    writeFileSync(decoy.file, `---\nname: ${decoy.name}\ndescription: Smoke-test decoy skill that must not leak into the deals preset.\n---\n\nDecoy skill body.\n`)
  }
  env.DSH_AGENTS_HOME = agentsHome
  env.DEALS_PROBE_WORKSPACE = workspace

  server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8')
  server.stderr.setEncoding('utf8')
  server.stdout.on('data', (chunk: any) => { stdoutText += chunk })
  server.stderr.on('data', (chunk: any) => { stderrText += chunk })

  const deadline = Date.now() + timeoutMs
  let deals
  let skillRows
  let toolRows
  let agentToolRows
  while (Date.now() < deadline) {
    const presets = latestJsonLine(stdoutText, 'PRESET_PROBE')
    if (Array.isArray(presets)) {
      deals = presets.find((candidate) => candidate?.id === 'deals')
    }
    const skills = latestJsonLine(stdoutText, 'SKILL_PROBE')
    if (Array.isArray(skills)) skillRows = skills
    const tools = latestJsonLine(stdoutText, 'TOOL_PROBE')
    if (Array.isArray(tools)) toolRows = tools
    const agentTools = latestJsonLine(stdoutText, 'AGENT_TOOL_PROBE')
    if (Array.isArray(agentTools)) agentToolRows = agentTools
    const proj = latestJsonLine(stdoutText, 'PROJECTION_PROBE')
    if (proj !== undefined) projectionInfo = proj
    if (deals !== undefined && skillRows !== undefined && toolRows !== undefined && agentToolRows !== undefined && projectionInfo !== undefined && stdoutText.includes('dsh web:')) {
      break
    }
    if (!serverRunning()) {
      const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
      throw new Error(`harness 进程在 preset/skill 就绪前退出：\n${tail(detail)}`)
    }
    await sleep(250)
  }
  if (deals === undefined || skillRows === undefined || toolRows === undefined || agentToolRows === undefined || projectionInfo === undefined) {
    const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
    const missing = deals === undefined ? 'preset roster'
      : skillRows === undefined ? 'deals skill discovery'
        : toolRows === undefined ? 'deals tool visibility'
          : agentToolRows === undefined ? 'real deals agent tool visibility'
            : 'dealsMatter live projection'
    throw new Error(`等待 ${missing} 超时（${timeoutMs}ms）：\n${tail(detail)}`)
  }
  if (projectionInfo.missing) throw new Error('sessionProjections 服务缺失，无法验证 dealsMatter')
  if (projectionInfo.threw) throw new Error(`dealsMatter 投影运行抛出异常：${String(projectionInfo.threw)}`)
  if (!projectionInfo.hasDealsMatterSummary || !projectionInfo.registered || projectionInfo.error !== null) {
    throw new Error(`dealsMatter 投影未正确注册或运行出错：${JSON.stringify(projectionInfo)}`)
  }
  if (!projectionInfo.canvasRegistered || projectionInfo.hasDealsCanvasSummary) {
    throw new Error(`dealsCanvas 投影注册或 summary:false 配置不符：${JSON.stringify(projectionInfo)}`)
  }
  if (deals.broken !== null) throw new Error(`preset deals 挂载失败：${String(deals.broken)}`)
  if (deals.name !== '生意管家') throw new Error(`preset deals 名称不符：期望 生意管家，实际 ${String(deals.name)}`)
  const skillList = skillRows as any[]
  const discovered = new Map(skillList.map((skill: any) => [skill.name, skill]))
  const customNames = skillList.filter((skill: any) => skill.source === 'custom').map((skill: any) => skill.name).sort()
  if (JSON.stringify(customNames) !== JSON.stringify(expectedSkills)) {
    throw new Error(`deals preset 的 custom skill 集合不符：期望 ${expectedSkills.join('、')}，实际 ${customNames.join('、') || '无'}`)
  }
  for (const decoy of decoys) {
    if (discovered.has(decoy.name)) throw new Error(`deals preset 泄漏了默认 root 的诱饵 skill：${decoy.name}`)
  }
  for (const name of expectedSkills) {
    const skill = discovered.get(name)
    if (skill === undefined) throw new Error(`deals preset 没有发现 skill：${name}；实际发现：${[...discovered.keys()].join('、') || '无'}`)
    if (skill.source !== 'custom' || skill.provider !== 'filesystem') {
      throw new Error(`skill ${name} 来自错误来源：${String(skill.source)}/${String(skill.provider)}`)
    }
  }
  const visibleTools = new Set(toolRows)
  const requiredTools = [
    'deals_scan', 'deals_overview', 'deals_health', 'deals_quote', 'deals_analyze_deal', 'deals_snapshot',
    'read', 'glob', 'grep', 'skill',
    'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view', 'ask_user_question',
  ]
  const forbiddenTools = [
    'write', 'edit', 'apply_patch', 'read_image', 'bash', 'run_code',
    'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource',
  ]
  for (const name of requiredTools) {
    if (!visibleTools.has(name)) throw new Error(`deals preset 缺少工具：${name}；实际工具：${toolRows.join('、') || '无'}`)
  }
  for (const name of forbiddenTools) {
    if (visibleTools.has(name)) throw new Error(`deals preset 不应暴露工具：${name}`)
  }
  const agentVisibleTools = new Set(agentToolRows as any[])
  for (const name of requiredTools) {
    if (!agentVisibleTools.has(name)) throw new Error(`真实 deals agent 的模型可见工具缺少：${name}；实际工具：${agentToolRows.join('、') || '无'}`)
  }
  for (const name of forbiddenTools) {
    if (agentVisibleTools.has(name)) throw new Error(`真实 deals agent 不应暴露工具：${name}`)
  }
  if (!stdoutText.includes('dsh web:')) {
    throw new Error(`没有观察到 dsh web: 启动横幅：\n${tail(stdoutText + '\n' + stderrText)}`)
  }
  if (/did not activate|ERR_MODULE_NOT_FOUND/.test(stdoutText + stderrText)) {
    throw new Error('启动输出包含激活或模块加载错误')
  }
}

try {
  await main()
  console.log(`harness-smoke: ok — isolated setup, dump-config, Web startup, preset mount, live skill discovery, preset and model-visible agent tool visibility, dealsMatter projection (kind=${projectionInfo.matterKind}) and default-root isolation (deals broken:null, ${expectedSkillCount} skills)`)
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
