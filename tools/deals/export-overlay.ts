#!/usr/bin/env node
/**
 * Admin CLI: generate DSH 0.3.0-rc.4 Cordis overlay YAML (LLM + optional
 * read-only MCP servers with unguarded stock presets disabled) and validated
 * `readonly-guard-policy.json`.
 *
 * Read-only with respect to DSH profiles: never modifies any DSH profile or
 * accepts/echoes plaintext secrets.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  detectPlaintextSecret,
  generateCordisOverlayYaml,
  generateGuardPolicyJson,
  type McpServerOverlaySpec,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

function redactSecret(value: string): string {
  return detectPlaintextSecret(value) ? '[REDACTED_SECRET]' : value
}

function usage() {
  console.log([
    '用法：node tools/deals/export-overlay.ts [选项]',
    '',
    '选项：',
    '  --provider <deepseek|openai-compatible>   模型提供方（默认 deepseek）',
    '  --model <name>                            模型名（默认 deepseek-chat）',
    '  --api-key-env <ENV_NAME>                  API Key 环境变量名（默认 DEEPSEEK_API_KEY，禁填明文）',
    '  --base-url <https://...>                  可选 HTTPS 网关地址',
    '  --mcp-http <name=https://url>             可重复；挂载只读 streamable-http MCP（不重载 URL 冒号）',
    '  --mcp-http-cred <name=CRED_REF>           可重复；为对应 HTTP MCP 绑定 ${credential:REF} 凭据引用',
    '  --mcp-http-header <name=Header-Name>      可重复；自定义对应 HTTP MCP 的认证 Header 名（默认 X-Api-Token）',
    '  --mcp-stdio <name=command>                可重复；挂载只读 stdio MCP 命令',
    '  --mcp-stdio-arg <name=arg>                可重复；为对应 stdio MCP 追加单个参数（安全保留逗号与空格）',
    '  --mcp-row-mode <mcp-client|manager-server> MCP 声明行格式（默认 mcp-client，强制 maxInstructionBytes: 1）',
    '  --keep-stock-presets                      挂载 MCP 时不禁用 DSH 内置无守卫 preset（默认禁用）',
    '  --allow-mcp-tool <mcp__srv__tool>         可重复；写入 readonly-guard-policy.json 的只读工具名',
    '  --allow-mcp-server <serverName>           可重复；允许只读访问资源的 MCP serverName',
    '  --out <path>                              将生成的 Cordis overlay YAML 写入指定路径（否则输出到 stdout）',
    '  --policy-out <path>                       将校验通过的 readonly-guard-policy.json 写入指定路径',
    '  -h, --help                                显示帮助',
  ].join('\n'))
}

const KNOWN_KV_FLAGS = new Set(['--mcp-http-cred', '--mcp-http-header', '--mcp-stdio-arg', '--mcp-http', '--mcp-stdio'])

const SAFE_SERVER_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/

function formatServerTag(name: string): string {
  if (detectPlaintextSecret(name)) return '[REDACTED_SECRET]'
  if (!SAFE_SERVER_NAME_RE.test(name)) return '[INVALID_SERVER]'
  return `[redacted-len:${name.length}]`
}

function parseKeyValue(raw: string, flag: string): [string, string] {
  const eq = raw.indexOf('=')
  if (eq <= 0) throw new Error(`${redactSecret(KNOWN_KV_FLAGS.has(flag) ? flag : '未知参数')} 格式必须为 <serverName>=<value>`)
  return [raw.slice(0, eq).trim(), raw.slice(eq + 1)]
}

function main() {
  const parsed = parseArgs({
    options: {
      provider: { type: 'string', default: 'deepseek' },
      model: { type: 'string', default: 'deepseek-chat' },
      'api-key-env': { type: 'string', default: 'DEEPSEEK_API_KEY' },
      'base-url': { type: 'string', default: '' },
      'mcp-http': { type: 'string', multiple: true, default: [] },
      'mcp-http-cred': { type: 'string', multiple: true, default: [] },
      'mcp-http-header': { type: 'string', multiple: true, default: [] },
      'mcp-stdio': { type: 'string', multiple: true, default: [] },
      'mcp-stdio-arg': { type: 'string', multiple: true, default: [] },
      'mcp-row-mode': { type: 'string', default: 'mcp-client' },
      'keep-stock-presets': { type: 'boolean', default: false },
      'allow-mcp-tool': { type: 'string', multiple: true, default: [] },
      'allow-mcp-server': { type: 'string', multiple: true, default: [] },
      out: { type: 'string' },
      'policy-out': { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  })

  if (parsed.values.help) {
    usage()
    return
  }

  const providerRaw = parsed.values.provider
  if (providerRaw !== 'deepseek' && providerRaw !== 'openai-compatible') {
    throw new Error('--provider 只能是 deepseek 或 openai-compatible')
  }

  const credMap = new Map<string, string>()
  for (const item of parsed.values['mcp-http-cred'] ?? []) {
    const [k, v] = parseKeyValue(item, '--mcp-http-cred')
    const trimmed = v.trim()
    if (trimmed === '') {
      throw new Error(`--mcp-http-cred 凭据引用名不能为空（server=${formatServerTag(k)}）`)
    }
    if (credMap.has(k)) {
      throw new Error(`--mcp-http-cred 重复声明（server=${formatServerTag(k)}）`)
    }
    credMap.set(k, trimmed)
  }
  const headerMap = new Map<string, string>()
  for (const item of parsed.values['mcp-http-header'] ?? []) {
    const [k, v] = parseKeyValue(item, '--mcp-http-header')
    if (/[\r\n]/.test(v)) {
      throw new Error(`--mcp-http-header 包含非法换行符（server=${formatServerTag(k)}）`)
    }
    const trimmed = v.trim()
    if (trimmed === '') {
      throw new Error(`--mcp-http-header Header 名称不能为空（server=${formatServerTag(k)}）`)
    }
    if (headerMap.has(k)) {
      throw new Error(`--mcp-http-header 重复声明（server=${formatServerTag(k)}）`)
    }
    headerMap.set(k, trimmed)
  }
  const stdioArgsMap = new Map<string, string[]>()
  for (const item of parsed.values['mcp-stdio-arg'] ?? []) {
    const [k, v] = parseKeyValue(item, '--mcp-stdio-arg')
    const list = stdioArgsMap.get(k) ?? []
    list.push(v)
    stdioArgsMap.set(k, list)
  }

  const mcpServers: McpServerOverlaySpec[] = []
  for (const item of parsed.values['mcp-http'] ?? []) {
    const [serverName, urlRaw] = parseKeyValue(item, '--mcp-http')
    const url = urlRaw.trim()
    const credentialRef = credMap.get(serverName)
    const headerName = headerMap.get(serverName)
    mcpServers.push({
      transport: 'streamable-http',
      serverName,
      url,
      ...(credentialRef !== undefined ? { credentialRef } : {}),
      ...(headerName !== undefined ? { headerName } : {}),
    })
  }
  for (const item of parsed.values['mcp-stdio'] ?? []) {
    const [serverName, cmdRaw] = parseKeyValue(item, '--mcp-stdio')
    const command = cmdRaw.trim()
    if (command === '') throw new Error(`--mcp-stdio 缺少可执行命令（server=${formatServerTag(serverName)}）`)
    mcpServers.push({
      transport: 'stdio',
      serverName,
      command,
      args: stdioArgsMap.get(serverName) ?? [],
    })
  }

  const declaredServers = new Set(mcpServers.map((server) => server.serverName))
  const httpServers = new Set(mcpServers.filter((server) => server.transport === 'streamable-http').map((server) => server.serverName))
  const stdioServers = new Set(mcpServers.filter((server) => server.transport === 'stdio').map((server) => server.serverName))
  const unmatched = [...new Set([
    ...credMap.keys(),
    ...headerMap.keys(),
    ...stdioArgsMap.keys(),
  ])].filter((serverName) => !declaredServers.has(serverName))
  if (unmatched.length > 0) {
    // Never echo the offending key: it may itself be a secret-looking value (zero-echo rule).
    throw new Error(`--mcp-http-cred/--mcp-http-header/--mcp-stdio-arg 指向未声明的 MCP server（${unmatched.length} 个）；请核对 server 名是否与 --mcp-http/--mcp-stdio 一致。`)
  }
  const credTransportMismatch = [...credMap.keys(), ...headerMap.keys()]
    .filter((serverName) => declaredServers.has(serverName) && !httpServers.has(serverName))
  if (credTransportMismatch.length > 0) {
    throw new Error(`--mcp-http-cred/--mcp-http-header 只能用于 --mcp-http 声明的 HTTP server（不匹配 ${credTransportMismatch.length} 个）。`)
  }
  const argTransportMismatch = [...stdioArgsMap.keys()]
    .filter((serverName) => declaredServers.has(serverName) && !stdioServers.has(serverName))
  if (argTransportMismatch.length > 0) {
    throw new Error(`--mcp-stdio-arg 只能用于 --mcp-stdio 声明的 stdio server（不匹配 ${argTransportMismatch.length} 个）。`)
  }

  const policyResult = generateGuardPolicyJson({
    allowedMcpTools: parsed.values['allow-mcp-tool'] ?? [],
    allowedMcpResourceServers: parsed.values['allow-mcp-server'] ?? [],
  })
  if (!policyResult.ok) {
    throw new Error(policyResult.reason)
  }

  const mcpRowModeRaw = parsed.values['mcp-row-mode']
  if (mcpRowModeRaw !== 'manager-server' && mcpRowModeRaw !== 'mcp-client') {
    throw new Error('--mcp-row-mode 只能是 manager-server 或 mcp-client')
  }
  const overlayResult = generateCordisOverlayYaml({
    provider: providerRaw,
    model: parsed.values.model ?? 'deepseek-chat',
    apiKeyEnv: parsed.values['api-key-env'] ?? 'DEEPSEEK_API_KEY',
    baseUrl: parsed.values['base-url'] ?? '',
    mcpServers,
    mcpRowMode: mcpRowModeRaw,
    disableStockPresets: parsed.values['keep-stock-presets'] ? false : mcpServers.length > 0,
  })
  if (!overlayResult.ok) {
    throw new Error(overlayResult.reason)
  }

  if (parsed.values['policy-out']) {
    const dest = resolve(parsed.values['policy-out'])
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, policyResult.json, 'utf8')
    console.error(`wrote guard policy: ${dest}`)
  }

  if (parsed.values.out) {
    const dest = resolve(parsed.values.out)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, overlayResult.yaml, 'utf8')
    console.error(`wrote overlay yaml: ${dest}`)
  } else {
    process.stdout.write(overlayResult.yaml)
  }
}

try {
  main()
} catch (err) {
  const message = err instanceof Error ? err.message : String(err)
  const safeMessage = detectPlaintextSecret(message)
    ? '检测到疑似明文密钥，已拒绝并隐藏错误详情。'
    : /^Unknown option '/.test(message)
      ? '存在未识别的命令行选项（已隐藏原始选项名）。'
      : message
  console.error(`export-overlay: ${safeMessage}`)
  process.exit(1)
}
