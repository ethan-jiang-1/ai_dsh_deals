/**
 * GCB-08: the independent `--mcp-http-cred <server=REF>` / `--mcp-http-header`
 * / `--mcp-stdio-arg` mappings are never checked against the servers actually
 * declared. A typo in the server name is silently discarded: the CLI exits 0
 * and emits an MCP config without the credential/header/arg the administrator
 * asked for (`expandTemplates:false` for the HTTP server).
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-08-unmatched-credential-silently-dropped.ts
 * Exit 1 = CLI exit 0 and generated YAML lacks the mapped credential/header/arg.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const cli = join(repoRoot, 'tools', 'export-overlay.ts')
const result = spawnSync(process.execPath, [
  cli,
  '--provider', 'deepseek', '--model', 'deepseek-chat', '--api-key-env', 'DEEPSEEK_API_KEY',
  '--mcp-http', 'kingdee=https://erp.example.com/mcp',
  '--mcp-http-cred', 'kindee=kingdee_readonly_token',
  '--mcp-http-header', 'kindee=Authorization',
  '--mcp-stdio', 'erp=npx',
  '--mcp-stdio-arg', 'erpp=-y',
], { cwd: repoRoot, encoding: 'utf8' })
console.log('CLI exit:', result.status)
console.log('stderr:', result.stderr.trim() || '(empty)')
console.log('contains credential template:', result.stdout.includes('${credential:kingdee_readonly_token}'))
console.log('contains requested header name:', result.stdout.includes('Authorization'))
console.log('expandTemplates:', (result.stdout.match(/expandTemplates: \w+/g) ?? []).join(', '))
console.log('contains unmatched stdio arg -y:', result.stdout.includes('-y'))
if (result.status === 0 && !result.stdout.includes('${credential:kingdee_readonly_token}') && !result.stdout.includes('Authorization')) {
  console.error('REPRO GCB-08: unmatched mapping server name is silently dropped, CLI exits 0 and the generated MCP config lacks the credential/header/arg')
  process.exitCode = 1
} else {
  console.log('NOT REPRODUCED under this environment')
}
