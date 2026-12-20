/**
 * GCB-03: the hot policy file path is resolved through resolveDefaultDataDir(),
 * which prefers the repo demo directory (or process.cwd) rather than the
 * session workspace's data directory that `deals_*` uses when DEALS_DATA_DIR
 * and config.dataDir are unset. A valid readonly-guard-policy.json placed in
 * <workspace>/生意管家 is never read; the guard sees its empty policy and denies
 * an explicitly allowlisted MCP tool.
 *
 * Run from repo root (DEALS_DATA_DIR unset): node runtime/hunt/guard-config-boundary/GCB-03-policy-file-data-dir-mismatch.ts
 * Exit 1 = policy in the real tool data directory is ignored.
 */
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createReadBoundaryGuard } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { resolveDefaultDataDir } from '../../../../packages/dsh-deals-butler/src/engine/data-dir.ts'

delete process.env.DEALS_DATA_DIR
delete process.env.DEALS_DEMO

const root = mkdtempSync(join(tmpdir(), 'deals-gcb03-'))
const ws = join(root, 'workspace')
const workspaceDataDir = join(ws, '生意管家')
try {
  mkdirSync(workspaceDataDir, { recursive: true })
  writeFileSync(join(workspaceDataDir, 'readonly-guard-policy.json'), JSON.stringify({
    allowedMcpTools: ['mcp__erp__get_balance'],
    allowedMcpResourceServers: [],
  }), 'utf8')

  const guard = createReadBoundaryGuard({ workingDirectory: { get: () => ws } }, {})
  const decision = guard({ name: 'mcp__erp__get_balance', arguments: {}, agent: { session: {} } })
  const policyPathTheGuardReads = join(resolveDefaultDataDir({}), 'readonly-guard-policy.json')
  console.log('workspace (session) =', ws)
  console.log('deals_* default dataDir =', workspaceDataDir, '| policy file exists there: true')
  console.log('guard policy path =', policyPathTheGuardReads, '| exists there:', existsSync(policyPathTheGuardReads))
  console.log('guard decision for allowlisted mcp__erp__get_balance:', JSON.stringify(decision))
  console.log('resolveDefaultDataDir({}) =', resolveDefaultDataDir({}))

  if (decision !== undefined) {
    console.error('REPRO GCB-03: a readonly-guard-policy.json in the tool data directory is ignored because the guard resolves the policy path through the Host demo/cwd instead of the session data dir')
    process.exitCode = 1
  } else {
    console.log('NOT REPRODUCED under this environment')
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}
