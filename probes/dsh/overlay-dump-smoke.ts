#!/usr/bin/env node
/**
 * Read-only DSH 0.3.0-rc.4 overlay smoke check.
 * Generates a Cordis overlay patch via `generateCordisOverlayYaml`, writes it
 * to a temp file, runs `dsh --profile web --patch <tmp> --dump-config` (never
 * mutating any profile), and asserts exit 0 and zero secret echo.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { generateCordisOverlayYaml } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { compileCacheEnv } from '../../tools/test/compile-cache.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const exportCli = join(repoRoot, 'tools', 'deals', 'export-overlay.ts')
const whichDsh = spawnSync('which', ['dsh'], { encoding: 'utf8' })
if (whichDsh.status !== 0) throw new Error('overlay-dump-smoke: dsh not on PATH')
const dshRoot = dirname(dirname(realpathSync(whichDsh.stdout.trim())))
const piAiConfig = (await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-pi-ai', 'lib', 'index.js')).href)).Config
const deepseekConfig = (await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'index.js')).href)).Config

interface OverlayPatchRow {
  readonly id?: string
  readonly name?: string
  readonly disabled?: boolean
  readonly config?: Record<string, unknown>
  readonly insert?: readonly OverlayPatchRow[]
}

function asOverlayRows(value: unknown): readonly OverlayPatchRow[] {
  return Array.isArray(value) ? (value as readonly OverlayPatchRow[]) : []
}

function findOverlayEntry(value: unknown, id: string): OverlayPatchRow | undefined {
  return asOverlayRows(value).find((candidate) => candidate?.id === id)
}

function findOverlayInsertEntry(value: unknown, id: string): OverlayPatchRow | undefined {
  const insertBlock = asOverlayRows(value).find((r) => Array.isArray(r?.insert))?.insert ?? []
  return insertBlock.find((r) => r?.id === id)
}

function assertEffectiveLlmConfig(
  id: 'llm-deepseek' | 'llm-pi-ai',
  input: { readonly apiKeyEnv: string; readonly model: string; readonly baseUrl?: string },
  yaml: string,
) {
  const entry = findOverlayEntry(parse(yaml), id)
  if (entry === undefined) throw new Error(`schema probe: generated overlay has no ${id} entry`)
  if (id === 'llm-deepseek') {
    const config = deepseekConfig(entry.config)
    if (config.apiKeyEnv.get() !== input.apiKeyEnv) {
      throw new Error(`schema probe: llm-deepseek apiKeyEnv is ${config.apiKeyEnv.get()} instead of ${input.apiKeyEnv}`)
    }
    const modelIds = (config.models.get() as ReadonlyArray<{ readonly id: string }>).map((model) => model.id)
    if (!modelIds.includes(input.model)) throw new Error(`schema probe: llm-deepseek models missing ${input.model}`)
  } else {
    const config = piAiConfig(entry.config)
    const providers = config.providers.get()
    const provider = providers['openai-compatible']
    if (provider === undefined) throw new Error('schema probe: llm-pi-ai has no openai-compatible provider')
    if (provider.apiKeyEnv !== input.apiKeyEnv) throw new Error(`schema probe: llm-pi-ai apiKeyEnv mismatch`)
    if (provider.baseURL !== input.baseUrl) throw new Error(`schema probe: llm-pi-ai baseURL mismatch`)
    if (!(provider.models as ReadonlyArray<{ readonly id: string }>).some((model) => model.id === input.model)) throw new Error(`schema probe: llm-pi-ai models missing ${input.model}`)
    if (config.apiKey !== undefined || config.model !== undefined) throw new Error('schema probe: llm-pi-ai still has top-level apiKey/model')
  }
}

const secretProbe = 'sk-overlay-secret-do-not-echo-999'
const badCases = [
  { provider: 'deepseek' as const, model: 'deepseek-chat', apiKeyEnv: secretProbe },
  { provider: 'deepseek' as const, model: 'xoxb-1234567890-abcdef', apiKeyEnv: 'DEEPSEEK_API_KEY' },
  { provider: 'deepseek' as const, model: 'deepseek-chat', apiKeyEnv: 'DEEPSEEK_API_KEY', baseUrl: `https://example.com/${secretProbe}` },
]
for (const c of badCases) {
  const rejected = generateCordisOverlayYaml(c)
  if (rejected.ok || rejected.reason.includes(secretProbe) || rejected.reason.includes('xoxb-')) {
    throw new Error(`overlay-dump-smoke: plaintext secret was not rejected cleanly without echo for ${JSON.stringify(c)}`)
  }
}

const okVariants: ReadonlyArray<{
  readonly id: 'llm-deepseek' | 'llm-pi-ai'
  readonly input:
    | { readonly provider: 'deepseek'; readonly model: string; readonly apiKeyEnv: string }
    | { readonly provider: 'openai-compatible'; readonly model: string; readonly apiKeyEnv: string; readonly baseUrl: string }
}> = [
  { id: 'llm-deepseek', input: { provider: 'deepseek', model: 'deepseek-chat', apiKeyEnv: 'CUSTOM_DS_KEY' } },
  { id: 'llm-pi-ai', input: { provider: 'openai-compatible', model: 'gpt-4.1-mini', apiKeyEnv: 'CUSTOM_GATEWAY_KEY', baseUrl: 'https://api.example.com/v1' } },
]
const root = mkdtempSync(join(tmpdir(), 'deals-overlay-smoke-'))
try {
  for (const variant of okVariants) {
    const generated = generateCordisOverlayYaml(variant.input)
    if (!generated.ok) throw new Error(`overlay-dump-smoke: failed to generate ${variant.id} YAML: ${generated.reason}`)
    const patchPath = join(root, `${variant.id}-overlay.yml`)
    writeFileSync(patchPath, generated.yaml, 'utf8')
    const result = spawnSync('dsh', ['--profile', 'web', '--patch', patchPath, '--dump-config'], {
      encoding: 'utf8',
      env: { ...process.env, ...compileCacheEnv(), DSH_HOME: join(root, 'dsh-home') },
    })
    if (result.error) throw result.error
    if (result.status !== 0) {
      throw new Error(`dsh --dump-config (${variant.id}) exited ${result.status}:\n${(result.stdout + '\n' + result.stderr).slice(-1200)}`)
    }
    const combined = `${result.stdout}\n${result.stderr}`
    if (combined.includes(secretProbe) || combined.includes('xoxb-1234567890-abcdef')) {
      throw new Error(`overlay-dump-smoke: leaked plaintext secret probe in ${variant.id} output`)
    }
    if (!combined.includes(variant.id)) {
      throw new Error(`overlay-dump-smoke: dump-config output missing ${variant.id} row`)
    }
    assertEffectiveLlmConfig(variant.id, variant.input, generated.yaml)
  }

  // Also test export-overlay CLI generating LLM + hardened read-only streamable-http MCP (default mcp-client with maxInstructionBytes: 1, plus opt-in manager-server)
  const managerServerConfig = (await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-mcp-manager', 'lib', 'server-row.js')).href)).Config
  const mcpClientConfig = (await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-mcp-client', 'lib', 'index.js')).href)).Config

  const mcpOverlayPath = join(root, 'company-mcp-overlay.yml')
  const mcpPolicyPath = join(root, 'readonly-guard-policy.json')
  const cliRes = spawnSync(process.execPath, [
    exportCli,
    '--provider', 'deepseek',
    '--model', 'deepseek-chat',
    '--api-key-env', 'DEEPSEEK_API_KEY',
    '--mcp-http', 'kingdee=https://erp.example.com/mcp',
    '--mcp-http-cred', 'kingdee=kingdee_readonly_token',
    '--allow-mcp-tool', 'mcp__kingdee__erp_query_receivables',
    '--allow-mcp-server', 'kingdee',
    '--out', mcpOverlayPath,
    '--policy-out', mcpPolicyPath,
  ], { cwd: repoRoot, encoding: 'utf8' })
  if (cliRes.status !== 0) {
    throw new Error(`export-overlay CLI failed: ${cliRes.stderr}`)
  }
  const policyText = readFileSync(mcpPolicyPath, 'utf8')
  if (!policyText.includes('mcp__kingdee__erp_query_receivables')) {
    throw new Error('export-overlay CLI did not write allowlisted read-only tool')
  }
  const defaultClientRow = findOverlayInsertEntry(parse(readFileSync(mcpOverlayPath, 'utf8')), 'mcp-deals-kingdee')
  if (defaultClientRow?.name !== '@deepseek-ai/dsh-mcp-client') {
    throw new Error(`expected default @deepseek-ai/dsh-mcp-client row, got ${String(defaultClientRow?.name)}`)
  }
  const validatedClient = mcpClientConfig(defaultClientRow.config)
  const effectiveMaxBytes = typeof validatedClient?.maxInstructionBytes?.get === 'function'
    ? validatedClient.maxInstructionBytes.get()
    : validatedClient?.maxInstructionBytes
  if (effectiveMaxBytes !== 1) {
    throw new Error(`schema probe: expected maxInstructionBytes === 1, got ${String(effectiveMaxBytes)}`)
  }
  const clientDump = spawnSync('dsh', ['--profile', 'web', '--patch', mcpOverlayPath, '--dump-config'], {
    encoding: 'utf8',
    env: { ...process.env, ...compileCacheEnv(), DSH_HOME: join(root, 'dsh-home') },
  })
  if (clientDump.status !== 0) {
    throw new Error(`dsh --dump-config (default mcp-client overlay) exited ${clientDump.status}:\n${(clientDump.stdout + '\n' + clientDump.stderr).slice(-1200)}`)
  }
  if (!clientDump.stdout.includes('mcp-deals-kingdee') || !clientDump.stdout.includes('${credential:kingdee_readonly_token}')) {
    throw new Error('dsh --dump-config (default mcp-client overlay) missing mcp-deals-kingdee or credential template')
  }

  // Also validate opt-in manager-server row mode against real DSH Config schema
  const managerOverlayPath = join(root, 'company-manager-server.yml')
  const managerCliRes = spawnSync(process.execPath, [
    exportCli,
    '--provider', 'deepseek',
    '--model', 'deepseek-chat',
    '--api-key-env', 'DEEPSEEK_API_KEY',
    '--mcp-row-mode', 'manager-server',
    '--mcp-http', 'kingdee=https://erp.example.com/mcp',
    '--mcp-http-cred', 'kingdee=kingdee_readonly_token',
    '--out', managerOverlayPath,
  ], { cwd: repoRoot, encoding: 'utf8' })
  if (managerCliRes.status !== 0) {
    throw new Error(`export-overlay CLI (manager-server) failed: ${managerCliRes.stderr}`)
  }
  const managerRow = findOverlayInsertEntry(parse(readFileSync(managerOverlayPath, 'utf8')), 'mcp-deals-kingdee')
  if (managerRow?.name !== '@deepseek-ai/dsh-mcp-manager/server') {
    throw new Error(`expected @deepseek-ai/dsh-mcp-manager/server row, got ${String(managerRow?.name)}`)
  }
  managerServerConfig(managerRow.config)
  const mcpDump = spawnSync('dsh', ['--profile', 'web', '--patch', managerOverlayPath, '--dump-config'], {
    encoding: 'utf8',
    env: { ...process.env, ...compileCacheEnv(), DSH_HOME: join(root, 'dsh-home') },
  })
  if (mcpDump.status !== 0) {
    throw new Error(`dsh --dump-config (mcp manager-server overlay) exited ${mcpDump.status}:\n${(mcpDump.stdout + '\n' + mcpDump.stderr).slice(-1200)}`)
  }

  // Also verify tools/harness/harness.patch.yml standalone shell defaults against real DSH 0.3.0-rc.4
  const harnessPatch = join(repoRoot, 'tools', 'harness', 'harness.patch.yml')
  const harnessDump = spawnSync('dsh', ['--profile', 'web', '--patch', harnessPatch, '--dump-config'], {
    encoding: 'utf8',
    env: { ...process.env, ...compileCacheEnv(), DSH_HOME: join(root, 'dsh-home') },
  })
  if (harnessDump.status !== 0) {
    throw new Error(`dsh --dump-config (tools/harness/harness.patch.yml) exited ${harnessDump.status}:\n${(harnessDump.stdout + '\n' + harnessDump.stderr).slice(-1200)}`)
  }
  if (!harnessDump.stdout.includes('default: deals') || !harnessDump.stdout.includes('openAt: first-search')) {
    throw new Error('dsh --dump-config (tools/harness/harness.patch.yml) missing default: deals or openAt: first-search')
  }
  const harnessRows = parse(readFileSync(harnessPatch, 'utf8'))
  const uiTerminal = findOverlayEntry(harnessRows, 'ui-sidebar-terminal')
  const terminalCtrl = findOverlayEntry(harnessRows, 'terminal-controller')
  const permRow = findOverlayEntry(harnessRows, 'permission')
  if (uiTerminal?.disabled !== true || terminalCtrl?.disabled !== true) {
    throw new Error('tools/harness/harness.patch.yml must disable ui-sidebar-terminal and terminal-controller')
  }
  if (permRow?.config?.defaultPreset !== 'read-only') {
    throw new Error('tools/harness/harness.patch.yml must set permission.config.defaultPreset to read-only')
  }
  const permMod = await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-permission-presets', 'lib', 'index.js')).href)
  if (typeof permMod?.Config === 'function') {
    const validated = permMod.Config(permRow.config)
    const effectiveDefault = typeof validated?.defaultPreset?.get === 'function' ? validated.defaultPreset.get() : validated?.defaultPreset
    if (effectiveDefault !== 'read-only') {
      throw new Error(`schema probe: permission defaultPreset is ${String(effectiveDefault)} instead of read-only`)
    }
  }
  if (!harnessDump.stdout.includes('defaultPreset: read-only')) {
    throw new Error('dsh --dump-config (tools/harness/harness.patch.yml) missing defaultPreset: read-only')
  }
  console.log('overlay-dump-smoke: ok — generated DSH 0.3.0-rc.4 llm-deepseek, llm-pi-ai, read-only MCP, and tools/harness/harness.patch.yml standalone defaults (no terminal, read-only permission) parsed by dsh --profile web --patch --dump-config with zero secret echo')
} finally {
  rmSync(root, { recursive: true, force: true })
}
