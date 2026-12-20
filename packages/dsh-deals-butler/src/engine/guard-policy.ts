/**
 * Zero-dependency default-deny read-only tool guard policy, inherited-tool
 * restriction helper, and DSH 0.3.0-rc.4 Cordis overlay YAML generator.
 */

/** Exact tools verified in `packages/dsh-deals-butler/presets/deals.patch.yml` (+ `read_image`). */
export const PRESET_BUILTIN_ALLOWLIST: readonly string[] = Object.freeze([
  'deals_scan',
  'deals_overview',
  'deals_health',
  'deals_quote',
  'deals_snapshot',
  'read',
  'read_image',
  'glob',
  'grep',
  'skill',
  'schedule_create',
  'schedule_edit',
  'schedule_list',
  'schedule_view',
  'ask_user_question',
])

export const STOCK_PRESET_IDS: readonly string[] = Object.freeze([
  'preset-standard',
  'preset-chat',
  'preset-ptc',
  'preset-minimal',
  'preset-cordis',
])

const BUILTIN_ALLOW_SET = new Set(PRESET_BUILTIN_ALLOWLIST)
const MCP_RESOURCE_TOOLS = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource'])
const WRITE_VERB_PATTERN = /(?:^|[._\-\/:])(?:write|edit|delete|remove|drop|create|update|upsert|patch|send|post|put|submit|approve|reject|close|cancel|archive|exec|eval|bash|shell|run|modify|set|clear|truncate|insert|grant|revoke|invite|transfer|pay|refund|voucher|reply|forward|trigger|push|sign|move|rename|copy|upload|append|save)(?:$|[._\-\/:])/i
const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const MCP_TOOL_NAME_PATTERN = /^mcp__([A-Za-z0-9_-]{1,32})__([A-Za-z0-9_.-]{1,128})$/
const MCP_LOADER_TOOL_PATTERN = /^mcp__([A-Za-z0-9_-]{1,32})__load_tools$/
const CREDENTIAL_REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/

export interface ReadonlyGuardPolicy {
  allowedMcpTools?: readonly string[]
  allowedMcpResourceServers?: readonly string[]
}

export interface McpHttpOverlaySpec {
  transport: 'streamable-http'
  serverName: string
  url: string
  headerName?: string
  credentialRef?: string
}

export interface McpStdioOverlaySpec {
  transport: 'stdio'
  serverName: string
  command: string
  args?: readonly string[]
  env?: Readonly<Record<string, string>>
}

export type McpServerOverlaySpec = McpHttpOverlaySpec | McpStdioOverlaySpec

export function isWriteVerbToolName(name: string): boolean {
  const raw = String(name ?? '').trim()
  const mcpMatch = MCP_TOOL_NAME_PATTERN.exec(raw)
  const target = mcpMatch ? mcpMatch[2] : raw
  const split = target
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  if (WRITE_VERB_PATTERN.test(split)) return true
  const compact = split.replace(/[^a-z0-9]/gi, '').toLowerCase()
  const verbs = ['write', 'edit', 'delete', 'remove', 'drop', 'create', 'update', 'upsert', 'patch', 'send', 'post', 'put',
    'submit', 'approve', 'reject', 'close', 'cancel', 'archive', 'exec', 'eval', 'bash', 'shell', 'run', 'modify',
    'set', 'clear', 'truncate', 'insert', 'grant', 'revoke', 'invite', 'transfer', 'pay', 'refund', 'voucher', 'reply',
    'forward', 'trigger', 'push', 'sign', 'move', 'rename', 'copy', 'upload', 'append', 'save']
  for (const verb of verbs) {
    if (!compact.startsWith(verb)) continue
    if (compact === verb) return true
    const suffix = compact.slice(verb.length)
    if (/^\d+$/.test(suffix)
      || /^(?:file|files|dir|directory|folder|path|paths|object|objects|record|records|entry|entries|bucket|buckets|item|items|link|links|name|names|list|all)$/.test(suffix)) return true
  }
  return false
}

export function normalizeGuardPolicy(raw: unknown): ReadonlyGuardPolicy {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { allowedMcpTools: [], allowedMcpResourceServers: [] }
  }
  const obj = raw as Record<string, unknown>
  const tools = Array.isArray(obj.allowedMcpTools)
    ? obj.allowedMcpTools.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
    : []
  const servers = Array.isArray(obj.allowedMcpResourceServers)
    ? obj.allowedMcpResourceServers.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
    : []
  return {
    allowedMcpTools: [...new Set(tools)],
    allowedMcpResourceServers: [...new Set(servers)],
  }
}

/**
 * Compute the subset of inherited (global/parent-scope) tool names that
 * `ctx.tools.restrict({ allow })` should admit into `preset-deals`.
 *
 * `ctx.tools.restrict` only filters inherited tools (own preset registrations
 * stay exempt) and throws if any name in `allow` is not currently inherited, so
 * we intersect with `inheritedNames` and monotonically exclude write verbs.
 */
export function computeAllowedInheritedTools(
  rawPolicy: ReadonlyGuardPolicy | null | undefined,
  inheritedNames: Iterable<string>,
): string[] {
  const inheritedSet = new Set<string>()
  for (const name of inheritedNames) {
    if (typeof name === 'string' && name.trim() !== '' && name !== 'run_code') {
      inheritedSet.add(name.trim())
    }
  }
  const policy = normalizeGuardPolicy(rawPolicy)
  const admitted = new Set<string>()

  // The preset's own tools become inherited in the child Agent scope, where a
  // preset-scope restriction applies too; keep the explicitly read-only preset
  // built-ins visible there.
  for (const name of PRESET_BUILTIN_ALLOWLIST) {
    if (inheritedSet.has(name)) admitted.add(name)
  }

  if ((policy.allowedMcpResourceServers?.length ?? 0) > 0) {
    for (const resTool of MCP_RESOURCE_TOOLS) {
      if (inheritedSet.has(resTool)) admitted.add(resTool)
    }
  }

  const serversWithReadTools = new Set<string>()
  for (const toolName of policy.allowedMcpTools ?? []) {
    if (MCP_LOADER_TOOL_PATTERN.test(toolName)) continue
    const match = MCP_TOOL_NAME_PATTERN.exec(toolName)
    if (!match) continue
    if (match[2] === 'load_tools') continue
    if (isWriteVerbToolName(match[2])) continue
    serversWithReadTools.add(match[1])
    if (inheritedSet.has(toolName)) admitted.add(toolName)
  }

  for (const server of serversWithReadTools) {
    const loaderName = `mcp__${server}__load_tools`
    if (inheritedSet.has(loaderName)) admitted.add(loaderName)
  }

  return [...admitted].sort()
}

/**
 * Evaluate whether a tool invocation is allowed under the monotonic default-deny
 * read-only policy. Returns `null` when allowed, or a non-empty denial reason.
 */
export function evaluateGuardDecision(
  toolName: string,
  args: unknown,
  rawPolicy: ReadonlyGuardPolicy | null | undefined,
): string | null {
  const name = String(toolName ?? '').trim()
  if (name === '') return '只读守卫：拒绝空工具名。'

  // Exact built-in deals preset tools are explicitly allowed.
  if (BUILTIN_ALLOW_SET.has(name)) return null

  const policy = normalizeGuardPolicy(rawPolicy)
  const allowSet = new Set(policy.allowedMcpTools ?? [])
  const serverAllowSet = new Set(policy.allowedMcpResourceServers ?? [])

  // MCP resource inspection/read requires an explicitly allowlisted server.
  if (MCP_RESOURCE_TOOLS.has(name)) {
    const server = args && typeof args === 'object' && !Array.isArray(args)
      ? String((args as Record<string, unknown>).server ?? '').trim()
      : ''
    if (server !== '' && serverAllowSet.has(server)) return null
    return `只读守卫：默认拒绝未授权的 MCP 资源访问（${name} / server=${server || '未指定'}）。`
  }

  // On-demand MCP tool loader: validate every requested raw tool name atomically.
  const loaderMatch = MCP_LOADER_TOOL_PATTERN.exec(name)
  if (loaderMatch) {
    const server = loaderMatch[1]
    const argsObject = args && typeof args === 'object' && !Array.isArray(args)
      ? args as Record<string, unknown>
      : undefined
    // DSH 0.3.0-rc.4's MCP loader declares the required argument as `tools`.
    // Keep `names` as a legacy alias for older callers.
    const names = argsObject !== undefined ? (argsObject.tools ?? argsObject.names) : undefined
    if (!Array.isArray(names) || names.length === 0) {
      return `只读守卫：拒绝参数不明确的 ${name} 调用。`
    }
    for (const rawItem of names) {
      if (typeof rawItem !== 'string' || rawItem.trim() === '') {
        return `只读守卫：${name} 包含非法工具名，整批拒绝。`
      }
      const trimmedItem = rawItem.trim()
      if (trimmedItem === 'load_tools') {
        return `只读守卫：${name} 禁止递归加载 load_tools，整批拒绝。`
      }
      const qualified = `mcp__${server}__${trimmedItem}`
      if (isWriteVerbToolName(trimmedItem) || !allowSet.has(qualified)) {
        return `只读守卫：${name} 请求加载未授权或含写动作动词的工具（${qualified}），整批拒绝。`
      }
    }
    return null
  }

  // Direct MCP tool call: monotonic write-verb deny even if misconfigured in allowlist.
  if (name.startsWith('mcp__')) {
    if (name.endsWith('__load_tools')) {
      return `只读守卫：非法 MCP loader 名称 ${name}，已拒绝。`
    }
    const parsedMcp = MCP_TOOL_NAME_PATTERN.exec(name)
    if (!parsedMcp || isWriteVerbToolName(parsedMcp[2])) {
      return `只读守卫：工具 ${name} 命中写动作/高危动词拦截（即使在白名单中仍强制拒绝）。`
    }
    if (allowSet.has(name)) return null
    return `只读守卫：默认拒绝未列入只读白名单的 MCP 工具 ${name}。`
  }

  // Default deny for everything else (bash, run_code, team_task_*, write/edit/apply_patch, etc.).
  return `只读守卫：此 preset 默认拒绝非授权工具 ${name}。`
}

/**
 * Validate and serialize `readonly-guard-policy.json` for administrators.
 * Rejects write-verb MCP tools and malformed server/tool names up front.
 */
export function generateGuardPolicyJson(input: ReadonlyGuardPolicy):
  | { ok: true; policy: ReadonlyGuardPolicy; json: string }
  | { ok: false; reason: string } {
  const normalized = normalizeGuardPolicy(input)
  for (const toolName of normalized.allowedMcpTools ?? []) {
    if (MCP_LOADER_TOOL_PATTERN.test(toolName) || toolName.endsWith('__load_tools')) {
      return { ok: false, reason: '禁止将 MCP 按需加载器直接写入白名单（请仅列出具体只读工具）。' }
    }
    const parsed = MCP_TOOL_NAME_PATTERN.exec(toolName)
    if (!parsed) {
      return { ok: false, reason: '非法 MCP 工具名（必须符合 mcp__<server>__<tool>）。' }
    }
    if (isWriteVerbToolName(parsed[2])) {
      return { ok: false, reason: '拒绝将含写动作动词的工具写入白名单。' }
    }
  }
  for (const server of normalized.allowedMcpResourceServers ?? []) {
    if (!SERVER_NAME_PATTERN.test(server)) {
      return { ok: false, reason: '非法 MCP 服务名（仅允许字母/数字/_/-，最长 32 位）。' }
    }
  }
  return {
    ok: true,
    policy: normalized,
    json: `${JSON.stringify(normalized, null, 2)}\n`,
  }
}

const SECRET_PATTERN = /(?:^|[\s=:,"'/?&#])(?:sk-[a-zA-Z0-9_-]{8,}|ghp_[a-zA-Z0-9]{20,}|xox[baprs]-[a-zA-Z0-9-]{8,}|AKIA[0-9A-Z]{16}|Bearer\s+[a-zA-Z0-9._-]{16,})/i
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/
const HTTPS_URL_PATTERN = /^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*)?$/
const HEADER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9-]{0,63}$/

export function detectPlaintextSecret(value: string): boolean {
  return SECRET_PATTERN.test(String(value ?? ''))
}

/**
 * Generate a read-only DSH 0.3.0-rc.4 Cordis overlay YAML snippet using
 * top-level `- id: llm-deepseek` / `- id: llm-pi-ai` entries and optional
 * `@deepseek-ai/dsh-mcp-client` rows (using DSH `${credential:REF}` templates
 * with `expandTemplates: true`, `toolLoading: on-demand`, and disabling
 * unguarded stock presets by default). Never accepts or echoes plaintext secrets.
 */
export function generateCordisOverlayYaml(input: {
  provider: 'deepseek' | 'openai-compatible'
  model: string
  apiKeyEnv: string
  baseUrl?: string
  mcpServers?: readonly McpServerOverlaySpec[]
  disableStockPresets?: boolean
}): { ok: true; yaml: string } | { ok: false; reason: string } {
  const provider = input.provider === 'openai-compatible' ? 'openai-compatible' : 'deepseek'
  const model = String(input.model ?? '').trim()
  const apiKeyEnv = String(input.apiKeyEnv ?? '').trim()
  const baseUrl = String(input.baseUrl ?? '').trim()
  const mcpServers = Array.isArray(input.mcpServers) ? input.mcpServers : []
  const disableStockPresets = input.disableStockPresets ?? mcpServers.length > 0

  if (detectPlaintextSecret(apiKeyEnv) || detectPlaintextSecret(model) || detectPlaintextSecret(baseUrl)) {
    return { ok: false, reason: '检测到疑似明文密钥，已拒绝生成；请仅填写环境变量名（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!ENV_NAME_PATTERN.test(apiKeyEnv)) {
    return { ok: false, reason: 'API Key 环境变量名须为大写字母、数字与下划线（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!/^[a-zA-Z0-9._:/-]{2,80}$/.test(model)) {
    return { ok: false, reason: '模型名称包含非法字符。' }
  }
  if (baseUrl !== '' && !HTTPS_URL_PATTERN.test(baseUrl)) {
    return { ok: false, reason: '自定义网关地址必须使用 https:// 协议。' }
  }

  const seenServers = new Set<string>()
  const mcpLines: string[] = []
  for (const server of mcpServers) {
    const serverName = String(server?.serverName ?? '').trim()
    if (!SERVER_NAME_PATTERN.test(serverName)) {
      return { ok: false, reason: 'MCP serverName 仅允许字母、数字、下划线或连字符（1–32 位）。' }
    }
    if (seenServers.has(serverName)) {
      return { ok: false, reason: `MCP serverName 重复：${serverName}` }
    }
    seenServers.add(serverName)

    if (server.transport === 'streamable-http') {
      const url = String(server.url ?? '').trim()
      if (detectPlaintextSecret(url)) {
        return { ok: false, reason: '检测到 MCP URL 含疑似明文密钥，已拒绝生成。' }
      }
      if (!HTTPS_URL_PATTERN.test(url)) {
        return { ok: false, reason: `MCP streamable-http 地址必须使用 https:// 协议（server=${serverName}）。` }
      }
      const credRef = typeof server.credentialRef === 'string' ? server.credentialRef.trim() : ''
      const headerName = typeof server.headerName === 'string' && server.headerName.trim() !== ''
        ? server.headerName.trim()
        : 'X-Api-Token'
      if (credRef !== '') {
        if (detectPlaintextSecret(credRef) || !CREDENTIAL_REF_PATTERN.test(credRef)) {
          return { ok: false, reason: 'MCP 凭据引用名仅允许字母/下划线开头及字母数字下划线（禁填明文密钥）。' }
        }
        if (!HEADER_NAME_PATTERN.test(headerName)) {
          return { ok: false, reason: 'MCP HTTP Header 名称非法。' }
        }
      }
      mcpLines.push(
        `    - id: mcp-deals-${serverName}`,
        `      name: "@deepseek-ai/dsh-mcp-client"`,
        `      config:`,
        `        transport: streamable-http`,
        `        serverName: ${JSON.stringify(serverName)}`,
        `        url: ${JSON.stringify(url)}`,
        `        toolLoading: on-demand`,
        `        failOnStartupError: false`,
        `        expandTemplates: ${credRef !== '' ? 'true' : 'false'}`,
      )
      if (credRef !== '') {
        mcpLines.push(
          `        headers:`,
          `          ${headerName}: "\${credential:${credRef}}"`,
        )
      }
    } else if (server.transport === 'stdio') {
      const command = String(server.command ?? '').trim()
      if (command === '' || detectPlaintextSecret(command) || /[\r\n]/.test(command)) {
        return { ok: false, reason: `MCP stdio command 非法或含疑似密钥（server=${serverName}）。` }
      }
      const args = Array.isArray(server.args) ? server.args.map((a: unknown) => String(a)) : []
      for (const a of args) {
        if (detectPlaintextSecret(a) || /[\r\n]/.test(a)) {
          return { ok: false, reason: `MCP stdio args 含疑似明文密钥或换行符（server=${serverName}）。` }
        }
      }
      const envEntries: [string, string][] = Object.entries(server.env ?? {}).map(([k, v]) => [k, String(v ?? '')])
      for (const [k, v] of envEntries) {
        if (!ENV_NAME_PATTERN.test(k) || detectPlaintextSecret(v) || !CREDENTIAL_REF_PATTERN.test(v)) {
          return { ok: false, reason: `MCP stdio env 仅接受大写变量名与凭据引用名（禁填明文密钥，server=${serverName}）。` }
        }
      }
      mcpLines.push(
        `    - id: mcp-deals-${serverName}`,
        `      name: "@deepseek-ai/dsh-mcp-client"`,
        `      config:`,
        `        transport: stdio`,
        `        serverName: ${JSON.stringify(serverName)}`,
        `        command: ${JSON.stringify(command)}`,
        `        args: ${JSON.stringify(args)}`,
        `        toolLoading: on-demand`,
        `        failOnStartupError: false`,
        `        expandTemplates: ${envEntries.length > 0 ? 'true' : 'false'}`,
      )
      if (envEntries.length > 0) {
        mcpLines.push('        env:')
        for (const [k, v] of envEntries) {
          mcpLines.push(`          ${k}: "\${credential:${v}}"`)
        }
      }
    } else {
      return { ok: false, reason: '不支持的 MCP transport 类型（仅支持 streamable-http 或 stdio）。' }
    }
  }

  const lines: string[] = [
    '# DSH 0.3.0-rc.4 Cordis overlay patch (generated by 生意管家 · 只读草稿)',
    '# Apply with: dsh --profile <your-isolated-profile> --patch <this-file.yml>',
  ]
  if (provider === 'deepseek') {
    lines.push(
      '- id: llm-deepseek',
      '  config:',
      `    apiKeyEnv: ${JSON.stringify(apiKeyEnv)}`,
      '    models:',
      `      - id: ${JSON.stringify(model)}`,
      `        name: ${JSON.stringify(model)}`,
    )
    if (baseUrl !== '') lines.push(`    baseURL: ${JSON.stringify(baseUrl)}`)
  } else {
    lines.push(
      '- id: llm-pi-ai',
      '  config:',
      '    providers:',
      '      openai-compatible:',
      '        displayName: 自定义网关',
      `        apiKeyEnv: ${JSON.stringify(apiKeyEnv)}`,
      '        api: openai-completions',
      ...(baseUrl !== '' ? [`        baseURL: ${JSON.stringify(baseUrl)}`] : []),
      '        models:',
      `          - id: ${JSON.stringify(model)}`,
      `            name: ${JSON.stringify(model)}`,
    )
  }

  if (disableStockPresets) {
    lines.push('# Disable unguarded stock presets so only preset-deals (with restrict + guard) can reach mounted MCP servers')
    for (const presetId of STOCK_PRESET_IDS) {
      lines.push(`- id: ${presetId}`, '  disabled: true')
    }
  }

  if (mcpLines.length > 0) {
    lines.push('- insert:', ...mcpLines)
  }

  return { ok: true, yaml: `${lines.join('\n')}\n` }
}
