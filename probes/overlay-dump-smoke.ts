#!/usr/bin/env node
/**
 * Read-only DSH 0.3.0-rc.4 overlay smoke check.
 * Generates a Cordis overlay patch via `generateCordisOverlayYaml`, writes it
 * to a temp file, runs `dsh --profile web --patch <tmp> --dump-config` (never
 * mutating any profile), and asserts exit 0 and zero secret echo.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateCordisOverlayYaml } from '../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const exportCli = join(repoRoot, 'tools', 'export-overlay.ts')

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

const okVariants = [
  { id: 'llm-deepseek', input: { provider: 'deepseek' as const, model: 'deepseek-chat', apiKeyEnv: 'DEEPSEEK_API_KEY' } },
  { id: 'llm-pi-ai', input: { provider: 'openai-compatible' as const, model: 'gpt-4.1-mini', apiKeyEnv: 'OPENAI_API_KEY', baseUrl: 'https://api.example.com/v1' } },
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
      env: { ...process.env, DSH_HOME: join(root, 'dsh-home') },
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
  }

  // Also test export-overlay CLI generating LLM + read-only streamable-http MCP + disabled stock presets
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
  const mcpDump = spawnSync('dsh', ['--profile', 'web', '--patch', mcpOverlayPath, '--dump-config'], {
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: join(root, 'dsh-home') },
  })
  if (mcpDump.status !== 0) {
    throw new Error(`dsh --dump-config (mcp overlay) exited ${mcpDump.status}:\n${(mcpDump.stdout + '\n' + mcpDump.stderr).slice(-1200)}`)
  }
  if (!mcpDump.stdout.includes('mcp-deals-kingdee') || !mcpDump.stdout.includes('${credential:kingdee_readonly_token}')) {
    throw new Error('dsh --dump-config (mcp overlay) missing mcp-deals-kingdee or credential template')
  }
  console.log('overlay-dump-smoke: ok — generated DSH 0.3.0-rc.4 llm-deepseek, llm-pi-ai, and read-only MCP + stock-preset-disabled overlays parsed by dsh --profile web --patch --dump-config with zero secret echo')
} finally {
  rmSync(root, { recursive: true, force: true })
}
