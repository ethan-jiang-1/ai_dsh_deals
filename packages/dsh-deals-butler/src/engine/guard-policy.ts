/**
 * Zero-dependency default-deny read-only tool guard policy and DSH 0.3.0-rc.4
 * Cordis overlay YAML generator (shared by Host tool guard and Client studio).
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

const BUILTIN_ALLOW_SET = new Set(PRESET_BUILTIN_ALLOWLIST)
const MCP_RESOURCE_TOOLS = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource'])
const WRITE_VERB_PATTERN = /(?:^|[_-])(?:write|edit|delete|remove|drop|create|update|upsert|patch|send|post|put|submit|approve|reject|close|cancel|archive|exec|eval|bash|shell|run|modify|set|clear|truncate|insert|grant|revoke|invite|transfer|pay|refund|voucher|reply|forward|trigger|push|sign)(?:$|[_-])/i

export interface ReadonlyGuardPolicy {
  allowedMcpTools?: readonly string[]
  allowedMcpResourceServers?: readonly string[]
}

export function isWriteVerbToolName(name: string): boolean {
  const split = String(name ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  return WRITE_VERB_PATTERN.test(split)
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
  const loaderMatch = /^mcp__([^_]+(?:_[^_]+)*)__load_tools$/.exec(name)
  if (loaderMatch) {
    const server = loaderMatch[1]
    const names = args && typeof args === 'object' && !Array.isArray(args)
      ? (args as Record<string, unknown>).names
      : undefined
    if (!Array.isArray(names) || names.length === 0) {
      return `只读守卫：拒绝参数不明确的 ${name} 调用。`
    }
    for (const rawItem of names) {
      if (typeof rawItem !== 'string' || rawItem.trim() === '') {
        return `只读守卫：${name} 包含非法工具名，整批拒绝。`
      }
      const qualified = `mcp__${server}__${rawItem.trim()}`
      if (isWriteVerbToolName(rawItem) || !allowSet.has(qualified)) {
        return `只读守卫：${name} 请求加载未授权或含写动作动词的工具（${qualified}），整批拒绝。`
      }
    }
    return null
  }

  // Direct MCP tool call: monotonic write-verb deny even if misconfigured in allowlist.
  if (name.startsWith('mcp__')) {
    if (isWriteVerbToolName(name)) {
      return `只读守卫：工具 ${name} 命中写动作/高危动词拦截（即使在白名单中仍强制拒绝）。`
    }
    if (allowSet.has(name)) return null
    return `只读守卫：默认拒绝未列入只读白名单的 MCP 工具 ${name}。`
  }

  // Default deny for everything else (bash, run_code, team_task_*, write/edit/apply_patch, etc.).
  return `只读守卫：此 preset 默认拒绝非授权工具 ${name}。`
}

const SECRET_PATTERN = /(?:^|[\s=:,"'/?&#])(?:sk-[a-zA-Z0-9_-]{8,}|ghp_[a-zA-Z0-9]{20,}|xox[baprs]-[a-zA-Z0-9-]{8,}|AKIA[0-9A-Z]{16}|Bearer\s+[a-zA-Z0-9._-]{16,})/i
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/

export function detectPlaintextSecret(value: string): boolean {
  return SECRET_PATTERN.test(String(value ?? ''))
}

/**
 * Generate a read-only DSH 0.3.0-rc.4 Cordis overlay YAML snippet using
 * top-level `- id: llm-deepseek` / `- id: llm-pi-ai` entries and environment
 * variable placeholders only. Never accepts or echoes plaintext API keys.
 */
export function generateCordisOverlayYaml(input: {
  provider: 'deepseek' | 'openai-compatible'
  model: string
  apiKeyEnv: string
  baseUrl?: string
}): { ok: true; yaml: string } | { ok: false; reason: string } {
  const provider = input.provider === 'openai-compatible' ? 'openai-compatible' : 'deepseek'
  const model = String(input.model ?? '').trim()
  const apiKeyEnv = String(input.apiKeyEnv ?? '').trim()
  const baseUrl = String(input.baseUrl ?? '').trim()

  if (detectPlaintextSecret(apiKeyEnv) || detectPlaintextSecret(model) || detectPlaintextSecret(baseUrl)) {
    return { ok: false, reason: '检测到疑似明文密钥，已拒绝生成；请仅填写环境变量名（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!ENV_NAME_PATTERN.test(apiKeyEnv)) {
    return { ok: false, reason: 'API Key 环境变量名须为大写字母、数字与下划线（例如 DEEPSEEK_API_KEY）。' }
  }
  if (!/^[a-zA-Z0-9._:/-]{2,80}$/.test(model)) {
    return { ok: false, reason: '模型名称包含非法字符。' }
  }
  if (baseUrl !== '' && !/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*)?$/.test(baseUrl)) {
    return { ok: false, reason: '自定义网关地址必须使用 https:// 协议。' }
  }

  const lines: string[] = [
    '# DSH 0.3.0-rc.4 Cordis overlay patch (generated by 生意管家 · 只读草稿)',
    '# Apply with: dsh --profile <your-isolated-profile> --patch <this-file.yml>',
  ]
  if (provider === 'deepseek') {
    lines.push(
      '- id: llm-deepseek',
      '  config:',
      `    apiKey: "\${${apiKeyEnv}}"`,
      `    model: ${JSON.stringify(model)}`,
    )
    if (baseUrl !== '') lines.push(`    baseURL: ${JSON.stringify(baseUrl)}`)
  } else {
    lines.push(
      '- id: llm-pi-ai',
      '  config:',
      `    apiKey: "\${${apiKeyEnv}}"`,
      `    model: ${JSON.stringify(model)}`,
      ...(baseUrl !== '' ? [`    baseURL: ${JSON.stringify(baseUrl)}`] : []),
    )
  }
  return { ok: true, yaml: `${lines.join('\n')}\n` }
}
