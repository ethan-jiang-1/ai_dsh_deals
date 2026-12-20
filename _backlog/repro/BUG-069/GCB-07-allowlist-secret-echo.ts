/**
 * GCB-07: `tools/export-overlay.ts` promises to reject plaintext secrets with
 * zero echo, but an invalid `--allow-mcp-tool` / `--allow-mcp-server` value is
 * interpolated verbatim into generateGuardPolicyJson's error message and echoed
 * on stderr. A suspected secret accidentally passed to these flags leaks to
 * logs despite the documented zero-echo guarantee.
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-07-allowlist-secret-echo.ts
 * Exit 1 = the CLI writes the supplied secret-shaped value back to stderr.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const cli = join(repoRoot, 'tools', 'export-overlay.ts')
const secret = 'sk-gcb07-secret-abcdef12345678901234'
const cases = [
  ['--allow-mcp-tool', secret],
  ['--allow-mcp-server', secret],
]
let leaked = false
for (const [flag, value] of cases) {
  const result = spawnSync(process.execPath, [cli, flag, value], { cwd: repoRoot, encoding: 'utf8' })
  const combined = `${result.stdout}\n${result.stderr}`
  const hit = combined.includes(secret)
  console.log(`${flag}: exit=${result.status} leakedSecret=${hit}`)
  if (hit) console.log(`  stderr: ${result.stderr.trim().split('\n')[0]}`)
  if (hit) leaked = true
}
if (leaked) {
  console.error('REPRO GCB-07: export-overlay echoes the suspected plaintext secret from an allowlist argument on stderr')
  process.exitCode = 1
} else {
  console.log('NOT REPRODUCED under this environment')
}
