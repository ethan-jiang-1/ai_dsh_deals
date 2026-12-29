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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stopProcessTree } from '../shared/runtime-fixture.ts'
import { waitFor } from '../shared/wait-for.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import {
  findInternalAgentDocs,
  findMissingArchetypeDistFiles,
  listRequiredArchetypeDistFiles,
} from '../shared/dist-diagnostics.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'
import { compileCacheEnv } from '../../tools/test/compile-cache.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const distDir = join(repoRoot, '_dist')
const distPackage = join(distDir, 'dsh-deals-butler')
const manifest = JSON.parse(readFileSync(join(distPackage, 'package.json'), 'utf8'))
const shortName = manifest.name.replace(/^@[^/]+\//, '')
const tgzPath = join(distDir, `${shortName}-${manifest.version}.tgz`)
const profile = 'business-butler-dist-smoke'
const timeoutMs = Number(process.env.DIST_SMOKE_TIMEOUT_MS ?? 150_000)
const root = mkdtempSync(join(tmpdir(), 'deals-dist-smoke-'))
const home = join(root, 'home')
const dataDir = join(repoRoot, 'deals-workspace', '生意管家')
const env: NodeJS.ProcessEnv = {
  ...process.env,
  ...compileCacheEnv(),
  DSH_HOME: home,
  DEALS_DATA_DIR: dataDir,
  DEALS_DEMO: '1',
  ...repoPnpmStoreEnv(repoRoot),
}

const EXPECTED_ARCHETYPE_IDS = [
  'fixed-delivery',
  'trade-epc',
  'recurring-saas',
  'time-material',
  'milestone-mfg',
  'composite',
  'general-fallback',
] as const

const EXPECTED_ARCHETYPE_SKILL_NAMES = [
  'archetype-composite',
  'archetype-fixed-delivery',
  'archetype-general-fallback',
  'archetype-milestone-mfg',
  'archetype-recurring-saas',
  'archetype-time-material',
  'archetype-trade-epc',
  'wf-fixed-sow-check',
  'wf-general-clarify-gate',
  'wf-post-boss-negotiation-brief',
] as const

interface SkillProbeRow {
  readonly name?: unknown
  readonly source?: unknown
  readonly provider?: unknown
  readonly resourceBaseKind?: unknown
}

interface PresetProbeRow {
  readonly id?: unknown
  readonly broken?: unknown
}

let server: ReturnType<typeof spawn> | undefined
let serverText = ''
let serverError = ''
let failure: unknown = null

function redact(text: unknown) {
  return redactToken(String(text))
}

function tail(text: unknown, lines = 25) {
  return redact(text).split('\n').slice(-lines).join('\n')
}

function sameStringArray(actual: unknown, expected: readonly string[]): boolean {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false
  return actual.every((item, idx) => item === expected[idx])
}

function latestJsonLine(text: string, prefix: string): unknown {
  const lines = String(text).split('\n').filter((line) => line.startsWith(`${prefix} `))
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      return JSON.parse(lines[index].slice(prefix.length + 1))
    } catch {
      // Ignore partial line while child stdout is still flushing.
    }
  }
  return undefined
}

function run(label: string, args: string[]) {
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
  await stopProcessTree(server)
}

async function runPageProbeAsync(url: string, pageProbeTimeoutMs: number, outerTimeoutMs: number): Promise<void> {
  // Keep parent event loop live so the running TGZ dsh web server's stdout/stderr pipes never block.
  const child = spawn(process.execPath, ['probes/browser/page-smoke.ts', '--url', url], {
    cwd: repoRoot,
    env: {
      ...process.env,
      ...compileCacheEnv(),
      DSH_HOME: home,
      PAGE_SMOKE_TIMEOUT_MS: String(pageProbeTimeoutMs),
    },
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  let errOut = ''
  child.stdout?.setEncoding('utf8')
  child.stderr?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => { out += chunk })
  child.stderr?.on('data', (chunk: string) => { errOut += chunk })
  let timedOut = false
  const outcome = await new Promise<{ status: number | null; signal: NodeJS.Signals | null; error?: Error }>((resolvePromise) => {
    const timer = setTimeout(() => {
      timedOut = true
      void stopProcessTree(child)
    }, outerTimeoutMs)
    child.once('error', (err) => {
      clearTimeout(timer)
      resolvePromise({ status: null, signal: null, error: err })
    })
    child.once('close', (status, signal) => {
      clearTimeout(timer)
      resolvePromise({ status, signal })
    })
  })
  if (outcome.error) throw new Error(`TGZ 页面探针无法启动：${outcome.error.message}`)
  if (timedOut) {
    throw new Error(`TGZ 页面探针超时（${outerTimeoutMs}ms）：\n${tail(out + errOut)}\n--- server ---\n${tail(serverText + serverError)}`)
  }
  if (outcome.status !== 0) {
    throw new Error(`TGZ 页面探针失败（exit ${outcome.status}, signal ${String(outcome.signal)}）：\n${tail(out + errOut)}`)
  }
}

async function main() {
  if (!existsSync(tgzPath)) throw new Error(`缺少发布暂存 TGZ：${tgzPath}；先运行 pnpm build:dist`)
  if (!Number.isFinite(timeoutMs) || timeoutMs < 10_000) throw new Error('DIST_SMOKE_TIMEOUT_MS 必须是 >= 10000 的有限正数毫秒')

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
  const requiredArchetypeFiles = listRequiredArchetypeDistFiles(join(repoRoot, 'packages', 'dsh-deals-butler', 'archetypes'))
  const missingArchetypeFiles = findMissingArchetypeDistFiles(installed, requiredArchetypeFiles)
  if (missingArchetypeFiles.length > 0) {
    throw new Error(`TGZ 安装副本缺少 archetypes 必需文件：${missingArchetypeFiles.join('、')}`)
  }
  const internalAgentDocs = findInternalAgentDocs(installed)
  if (internalAgentDocs.length > 0) {
    throw new Error(`TGZ 安装副本包含内部 AGENTS 文档：${internalAgentDocs.join('、')}`)
  }

  // Phase A: pure TGZ profile (zero extra plugins) -> web boot + real page smoke
  const harnessOverlay = join(repoRoot, 'tools', 'harness', 'harness.patch.yml')
  server = spawn('dsh', ['--profile', profile, '--patch', harnessOverlay, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout?.setEncoding('utf8')
  server.stderr?.setEncoding('utf8')
  server.stdout?.on('data', (chunk: string) => { serverText += chunk })
  server.stderr?.on('data', (chunk: string) => { serverError += chunk })

  const url = await waitFor<string>(
    () => {
      const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
      if (match !== null) return match[1]
      if (!serverRunning()) throw new Error(`TGZ profile 的 Web 进程提前退出：\n${tail(serverText + serverError)}`)
      return false
    },
    { timeoutMs, intervalMs: 250, label: 'TGZ profile dsh web URL' },
  ).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    if (message.startsWith('waitFor:')) throw new Error(`等待 TGZ profile 的 dsh web 启动超时：\n${tail(serverText + serverError)}`)
    throw error
  })

  const pageProbeTimeoutMs = Math.max(1_000, timeoutMs - Math.min(10_000, Math.floor(timeoutMs * 0.2)))
  await runPageProbeAsync(url, pageProbeTimeoutMs, timeoutMs)

  await stopServer()
  server = undefined

  // Phase B: live TGZ agent tool execution & dynamic skill isolation proof
  const probePlugin = join(repoRoot, 'probes', 'bundles', 'harness-preset-probe')
  run('安装 preset 探针到临时 TGZ profile', ['plugin', '--profile', profile, 'add', `file:${probePlugin}`])
  serverText = ''
  serverError = ''
  server = spawn('dsh', ['--profile', profile, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env: { ...env, DEALS_PROBE_WORKSPACE: join(repoRoot, 'deals-workspace') },
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout?.setEncoding('utf8')
  server.stderr?.setEncoding('utf8')
  server.stdout?.on('data', (chunk: string) => { serverText += chunk })
  server.stderr?.on('data', (chunk: string) => { serverError += chunk })

  let deals: PresetProbeRow | undefined
  let skillRows: readonly SkillProbeRow[] | undefined
  let stdSkillRows: readonly SkillProbeRow[] | undefined
  let toolRows: readonly string[] | undefined
  let agentToolRows: readonly string[] | undefined
  let archExecInfo: Record<string, unknown> | undefined
  try {
    await waitFor(
      () => {
        const presets = latestJsonLine(serverText, 'PRESET_PROBE')
        if (Array.isArray(presets)) {
          deals = (presets as readonly PresetProbeRow[]).find((candidate) => candidate?.id === 'deals')
        }
        const skills = latestJsonLine(serverText, 'SKILL_PROBE')
        if (Array.isArray(skills)) skillRows = skills as readonly SkillProbeRow[]
        const stdSkills = latestJsonLine(serverText, 'STANDARD_SKILL_PROBE')
        if (Array.isArray(stdSkills)) stdSkillRows = stdSkills as readonly SkillProbeRow[]
        const tools = latestJsonLine(serverText, 'TOOL_PROBE')
        if (Array.isArray(tools)) toolRows = tools as readonly string[]
        const agentTools = latestJsonLine(serverText, 'AGENT_TOOL_PROBE')
        if (Array.isArray(agentTools)) agentToolRows = agentTools as readonly string[]
        const archExec = latestJsonLine(serverText, 'ARCHETYPE_TOOL_EXEC_PROBE')
        if (archExec && typeof archExec === 'object' && !Array.isArray(archExec)) {
          archExecInfo = archExec as Record<string, unknown>
        }
        if (
          deals !== undefined
          && skillRows !== undefined
          && stdSkillRows !== undefined
          && toolRows !== undefined
          && agentToolRows !== undefined
          && archExecInfo !== undefined
        ) {
          return true
        }
        if (!serverRunning()) {
          throw new Error(`TGZ Phase B 探针进程提前退出：\n${tail(serverText + serverError)}`)
        }
        return false
      },
      { timeoutMs, intervalMs: 250, label: 'TGZ Phase B agent/skill probes' },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.startsWith('waitFor:')) throw error
  }
  if (
    deals === undefined
    || skillRows === undefined
    || stdSkillRows === undefined
    || toolRows === undefined
    || agentToolRows === undefined
    || archExecInfo === undefined
  ) {
    throw new Error(`等待 TGZ Phase B agent/skill 探针超时（${timeoutMs}ms）：\n${tail(serverText + serverError)}`)
  }
  if (deals.broken !== null) throw new Error(`TGZ deals preset 挂载失败：${String(deals.broken)}`)
  for (const requiredTool of ['deals_archetypes', 'deals_analyze_deal']) {
    if (!toolRows.includes(requiredTool)) throw new Error(`TGZ TOOL_PROBE 缺少 ${requiredTool}：${toolRows.join('、')}`)
    if (!agentToolRows.includes(requiredTool)) throw new Error(`TGZ AGENT_TOOL_PROBE 缺少 ${requiredTool}：${agentToolRows.join('、')}`)
  }
  if (
    archExecInfo.found !== true
    || archExecInfo.guardAllowed !== true
    || archExecInfo.error !== null
    || !sameStringArray(archExecInfo.listIds, EXPECTED_ARCHETYPE_IDS)
    || archExecInfo.renderedHasAllDirs !== true
    || archExecInfo.getFound !== true
    || archExecInfo.getSlug !== '02-trade-epc'
  ) {
    throw new Error(`TGZ deals_archetypes 实机执行或守卫校验失败：${JSON.stringify(archExecInfo)}`)
  }
  const archetypeSkills = skillRows.filter((skill) => skill.provider === 'deals-archetypes')
  const actualArchetypeSkillNames = archetypeSkills
    .map((skill) => (typeof skill.name === 'string' ? skill.name : ''))
    .filter(Boolean)
    .sort()
  if (!sameStringArray(actualArchetypeSkillNames, EXPECTED_ARCHETYPE_SKILL_NAMES)) {
    throw new Error(`TGZ deals-archetypes 动态 skill 集合不符：期望 ${EXPECTED_ARCHETYPE_SKILL_NAMES.join('、')}，实际 ${actualArchetypeSkillNames.join('、') || '无'}`)
  }
  for (const skill of archetypeSkills) {
    if (skill.source !== 'bundled' || skill.resourceBaseKind !== 'opaque') {
      throw new Error(`TGZ deals-archetypes skill ${String(skill.name)} 来源或 resourceBase 非法：${String(skill.source)}/${String(skill.resourceBaseKind)}`)
    }
  }
  const leakedStdSkills = stdSkillRows.filter((skill) => skill.provider === 'deals-archetypes')
  if (leakedStdSkills.length > 0) {
    throw new Error(`TGZ deals-archetypes 动态 skill 泄漏到了 standard/全局层：${leakedStdSkills.map((skill) => String(skill.name)).join('、')}`)
  }

  // Phase C: stop Phase B server, then pack and install the Layer 2 companion template into the same isolated profile.
  await stopServer()
  server = undefined
  const companionDir = join(repoRoot, 'packages', 'dsh-deals-companion-template')
  const packDest = join(root, 'companion-pack')
  mkdirSync(packDest, { recursive: true })
  const packRes = spawnSync('npm', ['pack', '--ignore-scripts', '--pack-destination', packDest], {
    cwd: companionDir,
    env,
    encoding: 'utf8',
  })
  if (packRes.error || packRes.status !== 0) {
    throw new Error(`伴生模板 npm pack 失败：${tail(packRes.stdout + packRes.stderr + (packRes.error?.message ?? ''))}`)
  }
  const companionTgzName = packRes.stdout.trim().split('\n').pop() ?? ''
  const companionTgzPath = join(packDest, companionTgzName)
  if (!companionTgzName.endsWith('.tgz') || !existsSync(companionTgzPath)) {
    throw new Error(`伴生模板 TGZ 不存在：${companionTgzPath}`)
  }
  const tarList = spawnSync('tar', ['-tzf', companionTgzPath], { encoding: 'utf8' })
  if (tarList.status !== 0) throw new Error(`读取伴生模板 TGZ 失败：${tarList.stderr}`)
  for (const requiredEntry of ['package/lib/index.js', 'package/cordis.patch.yml', 'package/package.json']) {
    if (!tarList.stdout.includes(requiredEntry)) {
      throw new Error(`伴生模板 TGZ 缺少 ${requiredEntry}：${tarList.stdout}`)
    }
  }
  if (/AGENTS\.md/i.test(tarList.stdout)) {
    throw new Error(`伴生模板 TGZ 不得包含 AGENTS.md：${tarList.stdout}`)
  }
  run('安装伴生模板 TGZ 到临时 profile', ['plugin', '--profile', profile, 'add', `file:${companionTgzPath}`])
  const dumpedWithCompanion = run('导出叠加伴生模板后的配置', ['--profile', profile, '--dump-config'])
  for (const required of ['deals-companion-template', 'deals-butler', 'preset-deals']) {
    if (!dumpedWithCompanion.stdout.includes(required)) {
      throw new Error(`叠加伴生模板后的 --dump-config 缺少 ${required}`)
    }
  }
  // Boot the profile once more with the companion template mounted and verify
  // its trade-epc override, custom kernel, and custom workflows serve live on /deals-butler/snapshot.
  serverText = ''
  serverError = ''
  server = spawn('dsh', ['--profile', profile, '--patch', harnessOverlay, '--no-open', '--port', '0'], {
    cwd: repoRoot,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout?.setEncoding('utf8')
  server.stderr?.setEncoding('utf8')
  server.stdout?.on('data', (chunk: string) => { serverText += chunk })
  server.stderr?.on('data', (chunk: string) => { serverError += chunk })
  const companionUrl = await waitFor<string>(
    () => {
      const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
      if (match !== null) return match[1]
      if (!serverRunning()) throw new Error(`伴生模板运行态 Web 进程提前退出：\n${tail(serverText + serverError)}`)
      return false
    },
    { timeoutMs, intervalMs: 250, label: 'companion profile dsh web URL' },
  ).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    if (message.startsWith('waitFor:')) throw new Error(`等待伴生模板 dsh web 启动超时：\n${tail(serverText + serverError)}`)
    throw error
  })
  const loginRes = await fetch(companionUrl, { redirect: 'manual' })
  const setCookies = typeof loginRes.headers.getSetCookie === 'function'
    ? loginRes.headers.getSetCookie()
    : (loginRes.headers.get('set-cookie') ? [loginRes.headers.get('set-cookie') as string] : [])
  const cookieHeader = setCookies.map((c) => c.split(';', 1)[0]).filter(Boolean).join('; ')
  if (cookieHeader === '') {
    throw new Error(`伴生模板运行态未返回登录 cookie（status ${loginRes.status}）`)
  }
  const companionOrigin = new URL(companionUrl).origin
  const snapRes = await fetch(`${companionOrigin}/deals-butler/snapshot`, {
    headers: { cookie: cookieHeader },
  })
  if (snapRes.status !== 200) {
    throw new Error(`伴生模板运行态 /deals-butler/snapshot 返回 ${snapRes.status}`)
  }
  const snap = await snapRes.json() as {
    readonly ok?: unknown
    readonly archetypes?: {
      readonly customKernelArchetypeIds?: readonly string[]
      readonly blueprints?: ReadonlyArray<{
        readonly id?: unknown
        readonly thresholds?: { readonly floorNetMarginBps?: unknown }
        readonly costAdjusters?: ReadonlyArray<{ readonly id?: unknown }>
      }>
      readonly workflows?: ReadonlyArray<{ readonly id?: unknown }>
    }
  }
  if (snap.ok !== true) {
    throw new Error(`伴生模板运行态 snapshot ok!==true：${JSON.stringify(snap).slice(0, 300)}`)
  }
  const customKernels = snap.archetypes?.customKernelArchetypeIds ?? []
  if (!customKernels.includes('trade-epc')) {
    throw new Error(`伴生模板运行态未挂载 trade-epc custom kernel：${JSON.stringify(customKernels)}`)
  }
  const tradeBp = snap.archetypes?.blueprints?.find((bp) => bp.id === 'trade-epc')
  if (tradeBp?.thresholds?.floorNetMarginBps !== 900) {
    throw new Error(`伴生模板 trade-epc floorNetMarginBps 未生效：期望 900，实际 ${String(tradeBp?.thresholds?.floorNetMarginBps)}`)
  }
  if (!tradeBp?.costAdjusters?.some((adj) => adj.id === 'companion-freight-insurance')) {
    throw new Error(`伴生模板 trade-epc costAdjusters 缺少 companion-freight-insurance`)
  }
  const wfIds = new Set((snap.archetypes?.workflows ?? []).map((wf) => String(wf.id ?? '')))
  for (const requiredWf of ['wf-companion-med-compliance-audit', 'wf-companion-epc-margin-guard']) {
    if (!wfIds.has(requiredWf)) {
      throw new Error(`伴生模板运行态缺少工作流 ${requiredWf}；实际：${[...wfIds].join('、')}`)
    }
  }
  await stopServer()
  server = undefined
}

try {
  await main()
  console.log('dist-smoke: ok — staged TGZ + companion template install & serve live in a clean profile (7 archetypes, trade-epc override/kernel/workflows, deals_archetypes live, 10 dynamic skills isolated)')
} catch (error) {
  failure = error
  console.error(`dist-smoke: failed — ${redact(error instanceof Error ? error.message : String(error))}`)
} finally {
  await stopServer()
  rmSync(root, { recursive: true, force: true })
  if (failure !== null) process.exitCode = 1
}
