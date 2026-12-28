#!/usr/bin/env node
/**
 * Repeatable installation / startup / preset-mount probe.
 *
 * It creates a throwaway DSH_HOME under the system temp directory, creates a
 * dedicated profile through tools/harness/harness.ts, installs this repo's bundle and
 * probes/bundles/harness-preset-probe, checks the composed config, starts the Web app
 * on a random port, and waits for the live Host preset roster plus the skill
 * catalog in the deals generation scope. It never touches the repository
 * runtime home or a user's DSH profile.
 *
 *   pnpm probe:harness
 *   pnpm probe:harness -- --keep
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { redactToken } from '../shared/page-diagnostics.ts'
import { REPO_ROOT as repoRoot, runChecked, stopProcessTree, tailRedacted } from '../shared/runtime-fixture.ts'
import { waitFor } from '../shared/wait-for.ts'
import { repoPnpmStoreEnv } from '../../tools/harness/pnpm-store.ts'

const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const probePlugin = join(repoRoot, 'probes', 'bundles', 'harness-preset-probe')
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

let server: ChildProcess | undefined
let stdoutText = ''
let stderrText = ''
let failure: unknown = null
let expectedSkillCount = 0
let projectionInfo: {
  readonly missing?: boolean
  readonly threw?: unknown
  readonly hasDealsMatterSummary?: boolean
  readonly registered?: boolean
  readonly error?: unknown
  readonly canvasRegistered?: boolean
  readonly hasDealsCanvasSummary?: boolean
  readonly matterKind?: unknown
} | undefined

function redact(text: unknown): string {
  return redactToken(String(text))
}

function tail(text: unknown, lines = 30): string {
  return tailRedacted(String(text), lines)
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
].sort()

function sameStringArray(actual: unknown, expected: readonly string[]): boolean {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false
  return actual.every((item, idx) => item === expected[idx])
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
  return runChecked(label, command, args, env)
}

function serverRunning() {
  return server !== undefined && server.exitCode === null && server.signalCode === null
}

async function stopServer() {
  await stopProcessTree(server)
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
  if (!existsSync(join(installed, 'archetypes', 'MAP.md')) || !existsSync(join(installed, 'archetypes', 'registry.json'))) {
    throw new Error('安装副本缺少随包声明式目录 archetypes/（MAP.md / registry.json）')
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
  env.DEALS_COMPANION_ARCHETYPES_DIR = join(repoRoot, 'packages', 'dsh-deals-companion-template', 'archetypes')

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

  let deals: { readonly id?: unknown; readonly name?: unknown; readonly broken?: unknown } | undefined
  let skillRows: ReadonlyArray<{ readonly name?: unknown; readonly provider?: unknown; readonly source?: unknown; readonly resourceBaseKind?: unknown }> | undefined
  let stdSkillRows: ReadonlyArray<{ readonly name?: unknown; readonly provider?: unknown }> | undefined
  let getProbe: { readonly found?: unknown; readonly resourceBaseKind?: unknown; readonly bytes?: number; readonly hasFloorToken?: unknown } | undefined
  let toolRows: readonly string[] | undefined
  let agentToolRows: readonly string[] | undefined
  let archExecInfo: Record<string, unknown> | undefined
  let phase2Info: Record<string, unknown> | undefined
  let multiRoleInfo: Record<string, unknown> | undefined
  let skillsAfterAgent: unknown
  try {
    await waitFor(
      () => {
        const presets = latestJsonLine<ReadonlyArray<{ readonly id?: unknown; readonly name?: unknown; readonly broken?: unknown }>>(stdoutText, 'PRESET_PROBE')
        if (Array.isArray(presets)) {
          deals = presets.find((candidate) => candidate?.id === 'deals')
        }
        const skills = latestJsonLine<NonNullable<typeof skillRows>>(stdoutText, 'SKILL_PROBE')
        if (Array.isArray(skills)) skillRows = skills
        const multiRoleStart = stdoutText.lastIndexOf('MULTI_ROLE_WORKFLOW_PROBE ')
        skillsAfterAgent = multiRoleStart >= 0
          ? latestJsonLine<NonNullable<typeof skillRows>>(stdoutText.slice(multiRoleStart), 'SKILL_PROBE')
          : undefined
        if (Array.isArray(skillsAfterAgent)) skillRows = skillsAfterAgent as NonNullable<typeof skillRows>
        const stdSkills = latestJsonLine<NonNullable<typeof stdSkillRows>>(stdoutText, 'STANDARD_SKILL_PROBE')
        if (Array.isArray(stdSkills)) stdSkillRows = stdSkills
        const gp = latestJsonLine<NonNullable<typeof getProbe>>(stdoutText, 'ARCHETYPE_SKILL_GET_PROBE')
        if (gp !== undefined) getProbe = gp
        const tools = latestJsonLine<readonly string[]>(stdoutText, 'TOOL_PROBE')
        if (Array.isArray(tools)) toolRows = tools
        const agentTools = latestJsonLine<readonly string[]>(stdoutText, 'AGENT_TOOL_PROBE')
        if (Array.isArray(agentTools)) agentToolRows = agentTools
        const archExec = latestJsonLine<Record<string, unknown>>(stdoutText, 'ARCHETYPE_TOOL_EXEC_PROBE')
        if (archExec !== undefined) archExecInfo = archExec
        const proj = latestJsonLine<NonNullable<typeof projectionInfo>>(stdoutText, 'PROJECTION_PROBE')
        if (proj !== undefined) projectionInfo = proj
        const p2 = latestJsonLine<Record<string, unknown>>(stdoutText, 'PHASE2_NATIVE_PROBE')
        if (p2 !== undefined) phase2Info = p2
        const mr = latestJsonLine<Record<string, unknown>>(stdoutText, 'MULTI_ROLE_WORKFLOW_PROBE')
        if (mr !== undefined) multiRoleInfo = mr
        const dynamicSkillRows = Array.isArray(skillRows)
          ? skillRows.filter((skill) => skill.provider === 'deals-archetypes')
          : []
        const dynamicSkillsReady = EXPECTED_ARCHETYPE_SKILL_NAMES.every((name) => dynamicSkillRows.some((skill) => skill.name === name))
        if (deals !== undefined && skillRows !== undefined && Array.isArray(skillsAfterAgent) && dynamicSkillsReady && stdSkillRows !== undefined && getProbe !== undefined && toolRows !== undefined && agentToolRows !== undefined && archExecInfo !== undefined && projectionInfo !== undefined && phase2Info !== undefined && multiRoleInfo !== undefined && stdoutText.includes('dsh web:')) {
          return true
        }
        if (!serverRunning()) {
          const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
          throw new Error(`harness 进程在 preset/skill 就绪前退出：\n${tail(detail)}`)
        }
        return false
      },
      { timeoutMs, intervalMs: 250, label: 'harness preset/skill/tool probes' },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.startsWith('waitFor:')) throw error
  }
  if (deals === undefined || skillRows === undefined || stdSkillRows === undefined || getProbe === undefined || toolRows === undefined || agentToolRows === undefined || archExecInfo === undefined || projectionInfo === undefined || phase2Info === undefined || multiRoleInfo === undefined) {
    const detail = [stdoutText, stderrText].filter(Boolean).join('\n')
    const missing = deals === undefined ? 'preset roster'
      : skillRows === undefined ? 'deals skill discovery'
        : toolRows === undefined ? 'deals tool visibility'
          : agentToolRows === undefined ? 'real deals agent tool visibility'
            : archExecInfo === undefined ? 'deals_archetypes live execution'
              : phase2Info === undefined ? 'Phase 2 native probe'
                : multiRoleInfo === undefined ? 'multi-role workflow probe'
                  : 'dealsMatter live projection'
    throw new Error(`等待 ${missing} 超时（${timeoutMs}ms）：\n${tail(detail)}`)
  }
  if (
    multiRoleInfo.error !== null
    || multiRoleInfo.hostSubagentsVisible !== true
    || multiRoleInfo.agentSubagentsVisible !== true
    || multiRoleInfo.spawnProviderContinuable !== true
    || multiRoleInfo.auditToolVisible !== true
    || multiRoleInfo.auditGuardAllowed !== true
    || multiRoleInfo.auditDryRunOk !== true
    || multiRoleInfo.guardSubagentChecks !== true
    || multiRoleInfo.parentHasBossPersona !== true
    || multiRoleInfo.subHasIsolatedPersona !== true
    || multiRoleInfo.subLacksDealsScanCue !== true
    || multiRoleInfo.parentCleanAfterSubDispose !== true
  ) {
    throw new Error(`多角色工作流运行态探针失败：${JSON.stringify(multiRoleInfo)}`)
  }
  if (
    phase2Info.error !== null
    || phase2Info.registryVisible !== true
    || phase2Info.actionCardsVisible !== true
    || phase2Info.actionCardRefusedUnknown !== true
    || phase2Info.dealsHasDealCmd !== true
    || phase2Info.dealCmdOk !== true
    || phase2Info.dealCmdTextHasSlug !== true
    || phase2Info.stdHasDealCmd !== false
    || phase2Info.l2FloorBps !== 900
    || phase2Info.l2HasWf !== true
    || phase2Info.l2SkillHasToken !== true
    || phase2Info.l2BrokenKernelRejected !== true
    || phase2Info.l2RolledBackFloorBps === 900
  ) {
    throw new Error(`Phase 2 原生扩展校验失败：${JSON.stringify(phase2Info)}`)
  }
  if (
    archExecInfo.found !== true
    || archExecInfo.error !== null
    || archExecInfo.guardAllowed !== true
    || archExecInfo.renderedHasAllDirs !== true
    || archExecInfo.getFound !== true
    || archExecInfo.getSlug !== '02-trade-epc'
    || !sameStringArray(archExecInfo.listIds, EXPECTED_ARCHETYPE_IDS)
  ) {
    throw new Error(`deals_archetypes 实机执行或守卫校验失败：${JSON.stringify(archExecInfo)}`)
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
  const skillList = skillRows
  const discovered = new Map(skillList.map((skill) => [String(skill.name ?? ''), skill]))
  const customNames = skillList.filter((skill) => skill.source === 'custom').map((skill) => String(skill.name ?? '')).sort()
  if (!sameStringArray(customNames, expectedSkills)) {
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
  const archetypeSkills = skillList.filter((skill) => skill.provider === 'deals-archetypes')
  const actualArchetypeSkillNames = archetypeSkills.map((s) => String(s.name ?? '')).sort()
  if (!sameStringArray(actualArchetypeSkillNames, EXPECTED_ARCHETYPE_SKILL_NAMES)) {
    throw new Error(`deals-archetypes 动态 skill 集合不符：期望 ${EXPECTED_ARCHETYPE_SKILL_NAMES.join('、')}，实际 ${actualArchetypeSkillNames.join('、') || '无'}`)
  }
  for (const skill of archetypeSkills) {
    if (skill.source !== 'bundled' || skill.resourceBaseKind !== 'opaque') {
      throw new Error(`deals-archetypes skill ${String(skill.name ?? '')} 来源或 resourceBase 非法：${String(skill.source)}/${String(skill.resourceBaseKind)}`)
    }
  }
  const leakedStdSkills = stdSkillRows.filter((s) => s.provider === 'deals-archetypes' || s.provider === 'deals-action-cards')
  if (leakedStdSkills.length > 0) {
    throw new Error(`deals-archetypes / deals-action-cards 动态 skill 泄漏到了 standard/全局层：${leakedStdSkills.map((s) => String(s.name ?? '')).join('、')}`)
  }
  const actionCardSkills = skillList.filter((s) => s.provider === 'deals-action-cards')
  if (actionCardSkills.length !== 1 || actionCardSkills[0].name !== 'deals-review-action-card' || actionCardSkills[0].source !== 'bundled' || actionCardSkills[0].resourceBaseKind !== 'opaque') {
    throw new Error(`deals-action-cards skill 注册异常：${JSON.stringify(actionCardSkills)}`)
  }
  if (!getProbe.found || getProbe.resourceBaseKind !== 'opaque' || (getProbe.bytes ?? Infinity) > 6144) {
    throw new Error(`archetype-trade-epc 初次 get() 校验失败：${JSON.stringify(getProbe)}`)
  }
  // Live Layer 1 overlay hot-reload verification inside the isolated smoke workspace.
  const liveOverlayDir = join(workspace, '生意管家', '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(liveOverlayDir, { recursive: true })
  writeFileSync(
    join(liveOverlayDir, 'economics.override.json'),
    JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 875 } }),
  )
  let reloadedProbe: { readonly hasFloorToken?: unknown; readonly resourceBaseKind?: unknown; readonly bytes?: number } | null = null
  await waitFor(
    () => {
      const latest = latestJsonLine<{ readonly hasFloorToken?: unknown; readonly resourceBaseKind?: unknown; readonly bytes?: number }>(stdoutText, 'ARCHETYPE_SKILL_GET_PROBE')
      if (latest && latest.hasFloorToken === true) {
        reloadedProbe = latest
        return true
      }
      return false
    },
    { timeoutMs: 10_000, intervalMs: 250, label: 'Layer 1 hot-reload skill probe' },
  )
  if (!reloadedProbe || (reloadedProbe as { readonly resourceBaseKind?: unknown }).resourceBaseKind !== 'opaque' || ((reloadedProbe as { readonly bytes?: number }).bytes ?? Infinity) > 6144) {
    throw new Error(`Layer 1 热改后 archetype-trade-epc 未刷新或超限：${JSON.stringify(reloadedProbe ?? getProbe)}`)
  }
  const visibleTools = new Set(toolRows)
  const requiredTools = [
    'deals_scan', 'deals_overview', 'deals_health', 'deals_quote', 'deals_analyze_deal', 'deals_archetypes', 'deals_audit_workflow', 'deals_snapshot',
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
  const agentVisibleTools = new Set(agentToolRows)
  for (const name of requiredTools) {
    if (!agentVisibleTools.has(name)) throw new Error(`真实 deals agent 的模型可见工具缺少：${name}；实际工具：${agentToolRows.join('、') || '无'}`)
  }
  for (const name of forbiddenTools) {
    if (agentVisibleTools.has(name)) throw new Error(`真实 deals agent 不应暴露工具：${name}`)
  }
  // BUG-235: DSH's dsh-cua provider registers `cua_run_code` directly in the
  // agent's own scope on darwin/win32, which `tools.restrict` cannot hide.
  // Verify the execution guard denies it unconditionally whenever present.
  if (agentVisibleTools.has('cua_run_code')) {
    const { evaluateGuardDecision } = await import('../../packages/dsh-deals-butler/src/engine/guard-policy.ts')
    const denial = evaluateGuardDecision('cua_run_code', {}, { allowedMcpTools: [], allowedMcpResourceServers: [] })
    if (denial === null) {
      throw new Error('真实 deals agent 暴露了 cua_run_code 且执行期只读守卫未拒绝它')
    }
    console.log(`harness-smoke: note — DSH dsh-cua injected cua_run_code into agent scope (platform boundary); execution guard denies it: ${denial}`)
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
  console.log(`harness-smoke: ok — isolated setup, dump-config, Web startup, preset mount, live skill discovery, preset and model-visible agent tool visibility, dealsMatter projection (kind=${String(projectionInfo?.matterKind ?? '')}) and default-root isolation (deals broken:null, ${expectedSkillCount} skills)`)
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
