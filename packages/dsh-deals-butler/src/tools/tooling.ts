import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { resolveDefaultDataDir } from '../engine/data-dir.ts'
import { normalizeAsOf } from '../engine/dates.ts'
import {
  computeAllowedInheritedTools,
  computeToolCatalogHash,
  evaluateGuardDecision,
  normalizeGuardPolicy,
  type ReadonlyGuardPolicy,
} from '../engine/guard-policy.ts'
import { runHealth } from '../engine/health.ts'
import { runOverview } from '../engine/overview.ts'
import { runQuotes } from '../engine/quote.ts'
import { createEvidenceChecker, evidenceIdOf } from '../engine/evidence.ts'
import { rememberSessionEvidence } from '../engine/session-evidence.ts'
import {
  DEAL_ARCHETYPE_IDS,
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealEvidenceRef,
  type DealUnknown,
} from '../engine/deal-economics-core.ts'
import { ANALYZE_PAYLOAD_SCHEMAS } from './analyze-schema.ts'
import { formatPersonDays, safeBigToNumber } from '../engine/deal-finance-core.ts'
import { RISK_DEFINITIONS } from '../engine/risks.ts'
import { confineToDirectory, confineToDirectorySync, realpathIfExists } from '../engine/safe-path.ts'
import {
  buildDealMustNegotiateText,
  renderDealAnalysis,
  renderHealth,
  renderOverview,
  renderQuotes,
  renderScan,
  renderSnapshot,
} from './render.ts'
import { buildDealCanvasMeta, buildHealthMeta, buildOverviewMeta, buildQuoteMeta } from './presentation-meta.ts'
import { runScan } from '../engine/scan.ts'
import { captureSnapshot } from '../engine/snapshot.ts'
import { loadRules } from '../engine/rules.ts'

const READ_TOOLS = new Set(['read', 'read_image'])
const SEARCH_TOOLS = new Set(['glob', 'grep'])

const EMPTY_POLICY: ReadonlyGuardPolicy = Object.freeze({ allowedMcpTools: [], allowedMcpResourceServers: [] })

function resolveGuardPolicyRoot(ctx: any, exec: any, config: any): string | null {
  const session = exec?.agent?.session
  let workspace: any
  try {
    workspace = session === undefined ? undefined : ctx.workingDirectory?.get?.(session)
  } catch {
    workspace = undefined
  }
  const configured = typeof config?.dataDir === 'string' ? config.dataDir.trim() : ''
  if (configured !== '') {
    if (isAbsolute(configured)) return resolve(configured)
    if (typeof workspace !== 'string' || workspace === '') return null
    try {
      return confineToDirectorySync(workspace, configured)
    } catch {
      return null
    }
  }
  const env = typeof process.env.DEALS_DATA_DIR === 'string' ? process.env.DEALS_DATA_DIR.trim() : ''
  if (env !== '') return isAbsolute(env) ? resolve(env) : resolve(process.cwd(), env)
  if (typeof workspace === 'string' && workspace !== '') {
    try {
      return confineToDirectorySync(workspace, '生意管家')
    } catch {
      return null
    }
  }
  return defaultConfiguredDir(config)
}

function createHotPolicyLoader(config: any, ctx: any): (exec?: any) => ReadonlyGuardPolicy {
  if (config?.readonlyGuardPolicy && typeof config.readonlyGuardPolicy === 'object') {
    const fixed = normalizeGuardPolicy(config.readonlyGuardPolicy)
    return () => fixed
  }
  let cachedFile = ''
  let cachedIno = -1
  let cachedMtimeMs = -1
  let cachedCtimeMs = -1
  let cachedSize = -1
  let cachedPolicy: ReadonlyGuardPolicy = EMPTY_POLICY

  return (exec?: any) => {
    const root = exec === undefined
      ? defaultConfiguredDir(config)
      : resolveGuardPolicyRoot(ctx, exec, config)
    if (root === null) {
      cachedFile = ''
      cachedIno = -1
      cachedMtimeMs = -1
      cachedCtimeMs = -1
      cachedSize = -1
      cachedPolicy = EMPTY_POLICY
      return EMPTY_POLICY
    }
    let file: string
    try {
      file = confineToDirectorySync(root, 'readonly-guard-policy.json')
    } catch {
      cachedFile = ''
      cachedIno = -1
      cachedMtimeMs = -1
      cachedCtimeMs = -1
      cachedSize = -1
      cachedPolicy = EMPTY_POLICY
      return EMPTY_POLICY
    }
    let info
    try {
      info = statSync(file)
    } catch {
      cachedFile = file
      cachedIno = -1
      cachedMtimeMs = -1
      cachedCtimeMs = -1
      cachedSize = -1
      cachedPolicy = EMPTY_POLICY
      return EMPTY_POLICY
    }
    if (!info.isFile()) {
      cachedFile = file
      cachedIno = -1
      cachedMtimeMs = -1
      cachedCtimeMs = -1
      cachedSize = -1
      cachedPolicy = EMPTY_POLICY
      return EMPTY_POLICY
    }
    if (
      file === cachedFile
      && info.ino === cachedIno
      && info.mtimeMs === cachedMtimeMs
      && info.ctimeMs === cachedCtimeMs
      && info.size === cachedSize
    ) {
      return cachedPolicy
    }
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      cachedPolicy = normalizeGuardPolicy(parsed)
    } catch {
      cachedPolicy = EMPTY_POLICY
    }
    cachedFile = file
    cachedIno = info.ino
    cachedMtimeMs = info.mtimeMs
    cachedCtimeMs = info.ctimeMs
    cachedSize = info.size
    return cachedPolicy
  }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`
}

function isUnsafePathFragment(raw: string): boolean {
  if (raw.includes('\u0000')) return true
  const normalized = raw.replace(/\\/g, '/')
  if (normalized.startsWith('/') || normalized === '~' || normalized.startsWith('~/')) return true
  if (/^[A-Za-z]:/.test(normalized)) return true
  return normalized.split('/').some((seg) => seg === '..')
}

function expandSimpleBraces(pattern: string, cap = 64): { variants: string[]; truncated: boolean } {
  let variants = [pattern]
  for (let pass = 0; pass < 8; pass += 1) {
    const next: string[] = []
    let expanded = false
    for (const item of variants) {
      const match = /\{([^{}]+)\}/.exec(item)
      if (!match) {
        next.push(item)
        continue
      }
      expanded = true
      const prefix = item.slice(0, match.index)
      const suffix = item.slice(match.index + match[0].length)
      for (const alt of match[1].split(',')) {
        if (next.length >= cap) return { variants: next, truncated: true }
        next.push(`${prefix}${alt}${suffix}`)
      }
    }
    variants = next
    if (!expanded) return { variants, truncated: false }
  }
  return { variants, truncated: variants.some((v) => v.includes('{') || v.includes('}')) }
}

function hasUnsafePathOrPattern(raw: string): boolean {
  if (isUnsafePathFragment(raw)) return true
  if (raw.includes('{') || raw.includes('}')) {
    const { variants, truncated } = expandSimpleBraces(raw)
    if (truncated) return true
    if (variants.some((v) => isUnsafePathFragment(v))) return true
  }
  return false
}

function validateReadOrSearchArgs(workspace: string, toolName: any, args: any): string | undefined {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    return '只读边界：文件读取或检索参数不合法，已拒绝。'
  }
  const checkPathInWorkspace = (candidate: string): string | undefined => {
    if (candidate === '' || hasUnsafePathOrPattern(candidate)) {
      return '只读边界：只能读取当前会话工作区内的文件；该路径越出了工作区。'
    }
    try {
      confineToDirectorySync(workspace, candidate)
      return undefined
    } catch {
      return '只读边界：只能读取当前会话工作区内的文件；该路径越出了工作区。'
    }
  }
  if (READ_TOOLS.has(toolName)) {
    if (typeof args.file_path !== 'string' || args.file_path.trim() === '') {
      return '只读边界：缺少合法的文件路径（file_path），已拒绝。'
    }
    const denied = checkPathInWorkspace(args.file_path)
    if (denied) return denied
    if (args.path !== undefined) {
      if (typeof args.path !== 'string') {
        return '只读边界：非法路径参数（path），已拒绝。'
      }
      const pathDenied = checkPathInWorkspace(args.path)
      if (pathDenied) return pathDenied
    }
    return undefined
  }
  if (SEARCH_TOOLS.has(toolName)) {
    if (toolName === 'grep') {
      if (typeof args.path !== 'string' || args.path.trim() === '') {
        return '只读边界：grep 必须指定工作区内的字符串 path，已拒绝。'
      }
      const denied = checkPathInWorkspace(args.path)
      if (denied) return denied
      if (args.glob !== undefined) {
        if (typeof args.glob !== 'string' || hasUnsafePathOrPattern(args.glob)) {
          return '只读边界：grep.glob 参数越出了工作区或不合法，已拒绝。'
        }
      }
      return undefined
    }
    // glob
    if (args.path !== undefined) {
      if (typeof args.path !== 'string' || args.path.trim() === '') {
        return '只读边界：glob.path 必须是工作区内的非空字符串，已拒绝。'
      }
      const denied = checkPathInWorkspace(args.path)
      if (denied) return denied
    }
    if (args.pattern !== undefined) {
      if (typeof args.pattern !== 'string' || hasUnsafePathOrPattern(args.pattern)) {
        return '只读边界：glob.pattern 参数越出了工作区或不合法，已拒绝。'
      }
    }
    if (args.path === undefined && args.pattern === undefined) {
      return '只读边界：glob 缺少工作区路径或模式参数，已拒绝。'
    }
    return undefined
  }
  return undefined
}

/**
 * Enforce the preset's read-only promise at the tool boundary. The generic
 * DSH read/search tools may resolve absolute paths and walk symlinks, so a
 * persona sentence is not enough: deny writes outright and confine reads to
 * the calling session's committed working directory.
 *
 * @param {any} ctx
 */
export function createReadBoundaryGuard(ctx: any, config: any = {}) {
  const getPolicy = createHotPolicyLoader(config, ctx)
  return (exec: any) => {
    const policy = getPolicy(exec)
    const session = exec.agent?.session
    const sessionId = typeof session === 'string'
      ? session
      : (typeof session?.id === 'string' ? session.id : undefined)
    let liveToolHash: string | undefined
    const toolDef = exec.definition ?? exec.tool ?? (
      typeof ctx.tools?.get === 'function'
        ? (() => { try { return ctx.tools.get(exec.name, exec.agent) } catch { return undefined } })()
        : undefined
    )
    if (toolDef && typeof toolDef === 'object' && policy.toolCatalogHashes?.[exec.name]) {
      liveToolHash = computeToolCatalogHash({
        name: String(toolDef.name ?? exec.name),
        description: typeof toolDef.description === 'string' ? toolDef.description : '',
        parameters: toolDef.parameters ?? null,
      })
    }
    const decision = evaluateGuardDecision(exec.name, exec.arguments, policy, {
      ...(sessionId ? { sessionId } : {}),
      ...(liveToolHash ? { liveToolHash } : {}),
    })
    if (decision !== null) return decision
    if (!READ_TOOLS.has(exec.name) && !SEARCH_TOOLS.has(exec.name)) return undefined
    let workspace
    try {
      workspace = session === undefined ? undefined : ctx.workingDirectory.get(session)
    } catch {
      workspace = undefined
    }
    if (typeof workspace !== 'string' || workspace === '') {
      return '只读边界：无法确定当前会话工作区，拒绝文件读取。'
    }
    return validateReadOrSearchArgs(workspace, exec.name, exec.arguments)
  }
}

const DATA_DIR = {
  type: 'string',
  description: '可选。数据目录，相对于会话工作区；默认依次是预设配置、管理员设置的 DEALS_DATA_DIR、工作区的 生意管家/。显式参数不得指向工作区外。',
}
const AS_OF = {
  type: 'string',
  description: '可选。业务日期 YYYY-MM-DD；省略时为今天。',
}

function assertArgs(args: any, allowed: any) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('工具参数必须是一个对象')
  }
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) throw new Error(`未知参数：${key}`)
  }
}

function optionalString(args: any, key: any) {
  const value = args[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`${key} 必须是字符串`)
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function optionalSelector(args: any, key: any) {
  if (args[key] === undefined) return undefined
  if (typeof args[key] !== 'string') throw new Error(`${key} 必须是字符串`)
  const trimmed = args[key].trim()
  if (trimmed === '') throw new Error(`${key} 不能为空字符串`)
  return trimmed
}

async function dataRoot({ ctx, exec, args, config }: any) {
  const base = exec.agent === undefined
    ? process.cwd()
    : await ctx.workingDirectory.ensure(exec.agent, exec.signal)
  const requested = optionalString(args, 'dataDir')
  if (requested !== undefined) {
    try {
      return await confineToDirectory(base, requested)
    } catch {
      throw new Error('dataDir 必须是当前会话工作区之内的相对路径，且不能经符号链接指向工作区外')
    }
  }
  const configured = typeof config?.dataDir === 'string' && config.dataDir.trim() !== ''
    ? config.dataDir.trim()
    : undefined
  if (configured !== undefined) {
    if (isAbsolute(configured)) return (await realpathIfExists(configured)) ?? resolve(configured)
    try {
      return await confineToDirectory(base, configured)
    } catch {
      throw new Error('预设配置的 dataDir 越出了会话工作区，或经符号链接指向工作区外')
    }
  }
  const env = typeof process.env.DEALS_DATA_DIR === 'string' ? process.env.DEALS_DATA_DIR.trim() : ''
  if (env !== '') {
    return isAbsolute(env) ? resolve(env) : resolve(process.cwd(), env)
  }
  try {
    return await confineToDirectory(base, '生意管家')
  } catch {
    throw new Error('工作区的 生意管家 目录不能经符号链接指向工作区外')
  }
}

function textResult(text: any) {
  return [{ type: 'text', text }]
}

function defaultConfiguredDir(config: any): string {
  return resolveDefaultDataDir(config)
}

function readTool({ name, description, parameters, render, presentationMeta, run, allowed, concurrencySafe = true }: any) {
  return {
    name,
    description,
    parameters,
    output: {
      schema: { type: 'object' },
      render: (_args: any, value: any) => textResult(render(value)),
      ...(typeof presentationMeta === 'function' ? { presentationMeta } : {}),
    },
    ...(concurrencySafe ? { isConcurrencySafe: () => true } : {}),
    async execute(args: any, exec: any) {
      assertArgs(args, allowed)
      return run(args, exec)
    },
  }
}

/**
 * Register the 生意管家 tools in the calling (preset) scope.
 * @param {import('node:module').ModuleContext | any} ctx
 * @param {{ dataDir?: string }} [config]
 */
export function registerTools(ctx: any, config = {}) {
  const register = (tool: any) => ctx.tools.register(tool)
  const rootByResult = new WeakMap<object, string>()
  const rootByArgs = new WeakMap<object, string>()
  const defaultDir = defaultConfiguredDir(config)
  const rememberRoot = <T>(result: T, root: string, args?: any): T => {
    if (result !== null && typeof result === 'object') rootByResult.set(result as object, root)
    if (args !== null && typeof args === 'object') rootByArgs.set(args as object, root)
    return result
  }
  ctx.tools.guard(createReadBoundaryGuard(ctx, config))

  register(readTool({
    name: 'deals_scan',
    description: '检查生意管家数据目录：哪些表能读、哪些被跳过及原因、规则文件是否生效。可选 asOf 决定 L1 封顶窗口的基准日（省略时为今天）。做任何判断前先调用它；只读，不改数据。',
    allowed: ['dataDir', 'asOf'],
    parameters: {
      type: 'object',
      properties: { dataDir: DATA_DIR, asOf: AS_OF },
      additionalProperties: false,
    },
    render: renderScan,
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      return runScan(root, { asOf: optionalSelector(args, 'asOf') })
    },
  }))

  register(readTool({
    name: 'deals_overview',
    description: '回答「钱够不够」：本季目标、已签、高置信在途、缺口、缺口靠哪三单补，以及与上一份周快照相比的金额/阶段变化。所有数字由代码按数据计算，不要心算。',
    allowed: ['dataDir', 'asOf', 'quarter'],
    parameters: {
      type: 'object',
      properties: {
        dataDir: DATA_DIR,
        asOf: AS_OF,
        quarter: { type: 'string', description: '可选。季度，格式 YYYYQ1..YYYYQ4；省略时由 asOf 推断。' },
      },
      additionalProperties: false,
    },
    render: renderOverview,
    presentationMeta: (args: any, value: any) => buildOverviewMeta(
      args,
      value,
      (args && rootByArgs.get(args)) ?? (value && rootByResult.get(value)) ?? defaultDir,
      defaultDir,
    ),
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      const result: any = await runOverview(root, {
        asOf: optionalSelector(args, 'asOf'),
        quarter: optionalSelector(args, 'quarter'),
      })
      return rememberRoot({ ...result, dataDir: root }, root, args)
    },
  }))

  register(readTool({
    name: 'deals_health',
    description: `回答「哪单要出事」：逐单给健康度与商机风险（${RISK_DEFINITIONS.map((item) => item.label).join('、')}）。只把有原文证据的风险标为已发现；证据不足的标为待核实。`,
    allowed: ['dataDir', 'asOf', 'opportunityId'],
    parameters: {
      type: 'object',
      properties: {
        dataDir: DATA_DIR,
        asOf: AS_OF,
        opportunityId: { type: 'string', description: '可选。只评估指定的商机ID。' },
      },
      additionalProperties: false,
    },
    render: renderHealth,
    presentationMeta: (args: any, value: any) => buildHealthMeta(
      args,
      value,
      (args && rootByArgs.get(args)) ?? (value && rootByResult.get(value)) ?? defaultDir,
      defaultDir,
    ),
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      const opportunityId = optionalSelector(args, 'opportunityId')
      const result = await runHealth(root, { asOf: optionalSelector(args, 'asOf'), opportunityId })
      if (opportunityId !== undefined && result.opportunityTableRead && result.requestedOpportunityFound === false) {
        throw new Error(`未找到商机 ${opportunityId}`)
      }
      return rememberRoot({ ...result, dataDir: root }, root, args)
    },
  }))

  register(readTool({
    name: 'deals_quote',
    description: '回答「这笔报价能不能接」：四类成本、真实毛利率、含税底线价、历史同类偏差、敏感性，以及必须谈的条款。真实毛利率和底线必须来自本工具的计算，不得手算。有可计算报价时回答最后一句必须是最后一条报价的 mustNegotiateText；没有可计算报价时如实说明原因。',
    allowed: ['dataDir', 'asOf', 'quoteId'],
    parameters: {
      type: 'object',
      properties: {
        dataDir: DATA_DIR,
        asOf: AS_OF,
        quoteId: { type: 'string', description: '可选。只评估指定的报价ID。' },
      },
      additionalProperties: false,
    },
    render: renderQuotes,
    presentationMeta: (args: any, value: any) => buildQuoteMeta(
      args,
      value,
      (args && rootByArgs.get(args)) ?? (value && rootByResult.get(value)) ?? defaultDir,
      defaultDir,
    ),
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      const quoteId = optionalSelector(args, 'quoteId')
      const result = await runQuotes(root, { asOf: optionalSelector(args, 'asOf'), quoteId })
      if (quoteId !== undefined && result.quotesTableRead && result.requestedQuoteFound === false) {
        throw new Error(`未找到报价 ${quoteId}`)
      }
      return rememberRoot({ ...result, dataDir: root }, root, args)
    },
  }))

  register(readTool({
    name: 'deals_analyze_deal',
    description: '对任意商业形态单据执行确定性整数分/基点经济测算（支持定制交付 fixed-delivery、设备分销 trade-epc、订阅运维 recurring-saas、按人月驻场 time-material、定制生产 milestone-mfg、混合拆包 composite、以及未知长尾单 general-fallback）。只读不改底表；原文摘录自动做工作区校验；缺关键成本/口径时严守「待核实」不编造；回答最后一句必须是工具返回的 mustNegotiateText。',
    allowed: [
      'dataDir', 'asOf', 'dealId', 'title', 'customer', 'archetypeId',
      'anchorType', 'anchorId', 'fixedDelivery', 'tradeEpc', 'recurringSaas',
      'timeMaterial', 'milestoneMfg', 'composite', 'generalFallback', 'unknowns', 'evidence',
    ],
    parameters: {
      type: 'object',
      properties: {
        dataDir: DATA_DIR,
        asOf: AS_OF,
        dealId: { type: 'string', description: '单据编号（如 BJ-2026-1201 或会话临时编号）。' },
        title: { type: 'string', description: '单据标题。' },
        customer: { type: 'string', description: '客户名称（可选）。' },
        archetypeId: {
          type: 'string',
          enum: [...DEAL_ARCHETYPE_IDS],
          description: '商业形态：fixed-delivery | trade-epc | recurring-saas | time-material | milestone-mfg | composite | general-fallback。',
        },
        anchorType: { type: 'string', enum: ['quote', 'opportunity', 'none'], description: '可选关联对象类型。' },
        anchorId: { type: 'string', description: '可选关联商机ID或报价ID。' },
        fixedDelivery: ANALYZE_PAYLOAD_SCHEMAS.fixedDelivery,
        tradeEpc: ANALYZE_PAYLOAD_SCHEMAS.tradeEpc,
        recurringSaas: ANALYZE_PAYLOAD_SCHEMAS.recurringSaas,
        timeMaterial: ANALYZE_PAYLOAD_SCHEMAS.timeMaterial,
        milestoneMfg: ANALYZE_PAYLOAD_SCHEMAS.milestoneMfg,
        composite: ANALYZE_PAYLOAD_SCHEMAS.composite,
        generalFallback: ANALYZE_PAYLOAD_SCHEMAS.generalFallback,
        unknowns: {
          type: 'array',
          description: '缺口清单：每项含 item/reason/needed 与可选 impactsEconomics。',
          items: {
            type: 'object',
            properties: {
              item: { type: 'string', description: '缺口名称' },
              reason: { type: 'string', description: '为什么缺' },
              needed: { type: 'string', description: '需要谁补什么' },
              impactsEconomics: { type: 'boolean', description: '是否影响经济结论（默认 true）' },
            },
            required: ['item', 'reason', 'needed'],
            additionalProperties: false,
          },
        },
        evidence: {
          type: 'array',
          description: '可选原文摘录数组（file 相对数据目录且在 原始资料/ 下，含 locator/excerpt）；工具自动做工作区原文校验。',
          items: {
            type: 'object',
            properties: {
              file: { type: 'string', description: '相对数据目录的 原始资料/ 文件路径' },
              locator: { type: 'string', description: '段落定位（如 第 1 段）' },
              excerpt: { type: 'string', description: '原文摘录（必须能在该文件里逐字找到）' },
            },
            required: ['file', 'excerpt'],
            additionalProperties: false,
          },
        },
      },
      required: ['dealId', 'title', 'archetypeId'],
      additionalProperties: false,
    },
    render: renderDealAnalysis,
    presentationMeta: (args: any, value: any) => buildDealCanvasMeta(
      args,
      value,
      (args && rootByArgs.get(args)) ?? (value && rootByResult.get(value)) ?? defaultDir,
      defaultDir,
    ),
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      const asOf = normalizeAsOf(optionalSelector(args, 'asOf'))
      if (typeof args.dealId !== 'string' || args.dealId.trim() === '') {
        throw new Error('dealId 必须是非空字符串')
      }
      if (typeof args.title !== 'string' || args.title.trim() === '') {
        throw new Error('title 必须是非空字符串')
      }
      if (typeof args.archetypeId !== 'string' || !DEAL_ARCHETYPE_IDS.includes(args.archetypeId)) {
        throw new Error(`archetypeId 非法：${String(args.archetypeId)}`)
      }
      const rawUnknowns = Array.isArray(args.unknowns) ? args.unknowns : []
      const unknowns: DealUnknown[] = rawUnknowns.map((u: any) => ({
        item: String(u?.item ?? '').trim() || '未命名缺口',
        reason: String(u?.reason ?? '').trim() || '未提供原因',
        needed: String(u?.needed ?? '').trim() || '待补充原始材料',
        ...(u?.impactsEconomics === false ? { impactsEconomics: false } : {}),
      }))

      // Verify any supplied evidence excerpts strictly inside the workspace dataDir
      const checker = createEvidenceChecker(root)
      const rawEvidence = Array.isArray(args.evidence) ? args.evidence : []
      const verifiedEvidence: Array<DealEvidenceRef & { reason?: string }> = []
      for (const item of rawEvidence) {
        const file = typeof item?.file === 'string' ? item.file.trim() : ''
        const locator = typeof item?.locator === 'string' ? item.locator.trim() : ''
        const excerpt = typeof item?.excerpt === 'string' ? item.excerpt.trim() : ''
        const checkRes = await checker.check({ file, excerpt })
        const evObj = {
          kind: 'document' as const,
          file,
          locator,
          excerpt,
          verified: checkRes.verified,
        }
        verifiedEvidence.push({
          ...evObj,
          evidenceId: evidenceIdOf(evObj),
          ...(checkRes.reason ? { reason: checkRes.reason } : {}),
        })
      }
      for (const ev of verifiedEvidence) rememberSessionEvidence(root, ev)

      // fixed-delivery is 100% quote-core. deals_quote reads the workspace
      // 规则.json; analyze must use the same rules (including inside composite
      // subPackages), with explicit fixedDelivery.rules taking precedence key-by-key,
      // and report the rules source.
      let fixedDelivery = args.fixedDelivery
      let composite = args.composite
      const hasTopFixed = fixedDelivery !== null && typeof fixedDelivery === 'object'
      const hasCompositeFixed = composite !== null && typeof composite === 'object'
        && Array.isArray(composite.subPackages)
        && composite.subPackages.some((sp: any) => sp?.fixedDelivery !== null && typeof sp?.fixedDelivery === 'object')
      let rulesResult: any = null
      if (hasTopFixed || hasCompositeFixed) {
        rulesResult = await loadRules(root)
        const mergeFdRules = (fd: any) => (
          rulesResult?.source?.status === 'read' && fd !== null && typeof fd === 'object'
            ? { ...fd, rules: { ...(rulesResult.rules?.quote ?? {}), ...(fd.rules ?? {}) } }
            : fd
        )
        if (hasTopFixed) fixedDelivery = mergeFdRules(fixedDelivery)
        if (hasCompositeFixed) {
          composite = {
            ...composite,
            subPackages: composite.subPackages.map((sp: any) => (
              sp?.fixedDelivery !== null && typeof sp?.fixedDelivery === 'object'
                ? { ...sp, fixedDelivery: mergeFdRules(sp.fixedDelivery) }
                : sp
            )),
          }
        }
      }

      const canonicalInput: DealAnalyzeInput = {
        archetypeId: args.archetypeId,
        dealId: args.dealId.trim(),
        title: args.title.trim(),
        customer: typeof args.customer === 'string' ? args.customer.trim() : '',
        asOf,
        ...(fixedDelivery ? { fixedDelivery } : {}),
        ...(args.tradeEpc ? { tradeEpc: args.tradeEpc } : {}),
        ...(args.recurringSaas ? { recurringSaas: args.recurringSaas } : {}),
        ...(args.timeMaterial ? { timeMaterial: args.timeMaterial } : {}),
        ...(args.milestoneMfg ? { milestoneMfg: args.milestoneMfg } : {}),
        ...(composite ? { composite } : {}),
        ...(args.generalFallback ? { generalFallback: args.generalFallback } : {}),
        unknowns,
        evidence: verifiedEvidence.map(({ reason: _reason, ...rest }) => rest),
      }

      let evaluated = evaluateDealEconomics(canonicalInput, {})
      const mergedUnknowns: DealUnknown[] = [...unknowns]
      const seenUnknownKeys = new Set(mergedUnknowns.map((u) => `${u.item}\u0000${u.reason}`))
      const pushUnknown = (u: DealUnknown) => {
        const key = `${u.item}\u0000${u.reason}`
        if (seenUnknownKeys.has(key)) return
        seenUnknownKeys.add(key)
        mergedUnknowns.push(u)
      }
      if (canonicalInput.archetypeId === 'fixed-delivery' && evaluated.fixedDelivery) {
        const sim = evaluated.fixedDelivery.sandbox.sim
        if (sim.input.scopeDefined === null) {
          pushUnknown({ item: '范围边界', reason: '报价单没有写明范围边界是否明确', needed: '确认范围上限与排除项' })
        }
        if (sim.floor.priceCents === null) {
          pushUnknown({ item: '报价底线', reason: sim.floor.reason ?? '按当前成本与税率无法解出有限底线报价', needed: '核对成本与毛利底线' })
        }
        if (sim.target.priceCents === null) {
          pushUnknown({ item: '目标毛利报价', reason: sim.target.reason ?? '按当前成本与税率无法解出有限目标毛利报价', needed: '核对成本与毛利目标' })
        }
        if (sim.costs.grossMarginBps === null) {
          pushUnknown({
            item: '真实毛利率',
            reason: sim.costs.revenueExVatCents === 0n ? '不含税收入为 0，无法计算毛利率' : '真实毛利率超出安全整数范围，无法给出数值',
            needed: '核对含税报价与税率',
          })
        }
        if (!fixedDelivery?.historyBaseline && fixedDelivery?.quoteInput) {
          try {
            const quoteOut: any = await runQuotes(root, { asOf })
            const targetKey = canonicalJson(fixedDelivery.quoteInput)
            const matched = (quoteOut?.quotes ?? []).find((q: any) => canonicalJson(q.inputs) === targetKey)
            if (matched && Array.isArray(matched.unknowns)) {
              for (const u of matched.unknowns) {
                pushUnknown({
                  item: String(u.item ?? ''),
                  reason: String(u.reason ?? ''),
                  needed: String(u.needed ?? ''),
                })
              }
            }
          } catch {
            // Optional workspace history lookup must not break ad-hoc fixed-delivery evaluation.
          }
        }
      }
      const finalCanonicalInput: DealAnalyzeInput = mergedUnknowns.length === unknowns.length
        ? canonicalInput
        : { ...canonicalInput, unknowns: mergedUnknowns }
      if (finalCanonicalInput !== canonicalInput) {
        evaluated = evaluateDealEconomics(finalCanonicalInput, {})
      }
      const sourceRead = [...checker.sourceEntries()]
      const sourceSkipped: any[] = []
      if (rulesResult?.source?.status === 'read') {
        sourceRead.push({
          file: rulesResult.source.file,
          kind: 'rules',
          bytes: rulesResult.source.bytes,
          sha256: rulesResult.source.sha256,
          modifiedAt: rulesResult.source.modifiedAt,
        })
      } else if (rulesResult?.source?.status === 'error') {
        sourceSkipped.push({
          file: rulesResult.source.file,
          kind: 'rules',
          reason: rulesResult.source.reason ?? '读取失败',
        })
      }
      const mustNegotiateText = buildDealMustNegotiateText(evaluated.clauses)
      const compositeNote = evaluated.composite?.hasUnlockedSubPackages
        ? `交叉补贴风控：含未锁约子包，按实锁保证口径计算（账面全包含未锁子包毛利率 ${evaluated.composite.nominalMarginBps === null ? '—' : `${(Number(evaluated.composite.nominalMarginBps) / 100).toFixed(2)}%`}）。`
        : undefined
      const hs = evaluated.fixedDelivery?.historyStress
      const historyNote = hs?.triggered
        ? `历史人天压力提醒：当前估算 ${formatPersonDays(hs.currentPersonDays)} 人天，同类历史中位 ${formatPersonDays(hs.baselinePersonDays)} 人天（若回归历史中位，毛利率降至 ${hs.stressMarginBps === null ? '—' : `${(Number(hs.stressMarginBps) / 100).toFixed(2)}%`}）。`
        : undefined

      const result: any = {
        ok: true,
        callId: typeof exec?.callId === 'string' ? exec.callId : '',
        asOf,
        dataDir: root,
        dealId: canonicalInput.dealId,
        title: canonicalInput.title,
        customer: canonicalInput.customer,
        archetypeId: canonicalInput.archetypeId,
        anchorType: args.anchorType === 'quote' || args.anchorType === 'opportunity' ? args.anchorType : 'none',
        anchorId: typeof args.anchorId === 'string' ? args.anchorId.trim() : '',
        anchorLabel: canonicalInput.title,
        verdict: evaluated.verdict,
        confidence: evaluated.confidence,
        summary: {
          revExVatCents: safeBigToNumber(evaluated.revExVatCents),
          netProfitCents: safeBigToNumber(evaluated.netProfitCents),
          peakCashOutCents: safeBigToNumber(evaluated.peakCashOutCents),
          primaryUnit: evaluated.primaryMetric.unit,
          primaryDirection: evaluated.primaryMetric.direction,
          primaryValueBps: evaluated.primaryMetric.valueBps === null ? null : safeBigToNumber(evaluated.primaryMetric.valueBps),
          primaryValueTenthsMonth: evaluated.primaryMetric.valueTenthsMonth === null ? null : safeBigToNumber(evaluated.primaryMetric.valueTenthsMonth),
          floorVal: evaluated.primaryMetric.floorVal,
          targetVal: evaluated.primaryMetric.targetVal,
          uncertainUpperBoundOnly: evaluated.primaryMetric.uncertainUpperBoundOnly,
        },
        clauses: evaluated.clauses,
        mustNegotiateText,
        unknowns: mergedUnknowns,
        evidence: verifiedEvidence,
        evidenceChecks: checker.summaries(),
        sources: { read: sourceRead, skipped: sourceSkipped },
        ...(rulesResult ? { rulesSource: rulesResult.source, rulesWarnings: rulesResult.warnings ?? [] } : {}),
        ...(compositeNote ? { compositeNote } : {}),
        ...(historyNote ? { historyNote } : {}),
        canonicalInput: finalCanonicalInput,
      }
      return rememberRoot(result, root, args)
    },
  }))

  register(readTool({
    name: 'deals_snapshot',
    description: '把当前商机金额与阶段写入本地周快照（生意管家/快照/YYYY-MM-DD.json），供下一次周环比和 Pipeline 虚高判断。只写这个本地分析账本，不写回 CRM/财务/邮箱；同一天已有快照时不覆盖。',
    allowed: ['dataDir', 'asOf'],
    parameters: {
      type: 'object',
      properties: {
        dataDir: DATA_DIR,
        asOf: AS_OF,
      },
      additionalProperties: false,
    },
    render: renderSnapshot,
    concurrencySafe: false,
    run: async (args: any, exec: any) => {
      const root = await dataRoot({ ctx, exec, args, config })
      const snap = await captureSnapshot(root, normalizeAsOf(optionalSelector(args, 'asOf')))
      return { ...snap, dataDir: root }
    },
  }))

  // Layer 1 defense (visibility): a preset-scope restriction also applies to
  // the preset's own tools in every child Agent scope (BUG-025). Restrict the
  // Agent scope instead, where the preset's tools are inherited and the allow
  // list is valid; leave the execution guard as the monotonic backstop.
  if (typeof ctx.on === 'function') {
    const getPolicy = createHotPolicyLoader(config, ctx)
    ctx.on('agent/created', ({ agent }: any) => {
      try {
        const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined
        if (presets && typeof presets.composedPreset === 'function' && presets.composedPreset(agent.ctx) !== 'deals') return undefined
        const agentTools = agent?.ctx?.tools
        if (!agentTools || typeof agentTools.restrict !== 'function') return undefined
        const inherited = typeof agentTools.getAll === 'function'
          ? (agentTools.getAll(agent) ?? []).map((entry: any) => String(entry?.name ?? ''))
          : []
        const allow = computeAllowedInheritedTools(getPolicy({ agent }), inherited)
        const dispose = agentTools.restrict({ allow })
        if (typeof agent.ctx.effect === 'function') {
          agent.ctx.effect(() => dispose, 'deals-tools: agent inherited tool restriction')
        }
      } catch {
        // The execution-time guard remains the fail-closed backstop.
      }
      return undefined
    }, { global: true })
  }
}

export { dataRoot, assertArgs }
