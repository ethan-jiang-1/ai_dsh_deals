import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createReadBoundaryGuard } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

function makeGuard(workspace: string, config: any = {}) {
  return createReadBoundaryGuard({
    workingDirectory: { get: () => workspace },
  }, config)
}

test('V2-04 default-deny guard blocks external MCP, bash, run_code, team_task_create, and unapproved mcp resources', () => {
  const ws = mkdtempSync(join(tmpdir(), 'deals-guard-ws-'))
  try {
    const guard = makeGuard(ws)
    const denied = [
      { name: 'mcp__kingdee__unknown_op', arguments: {} },
      { name: 'mcp__mail__send_email', arguments: { to: 'a@b.com' } },
      { name: 'mcp__feishu__delete_doc', arguments: { id: '1' } },
      { name: 'mcp__erp__submit_approval', arguments: { id: '1' } },
      { name: 'bash', arguments: { command: 'rm -rf /' } },
      { name: 'run_code', arguments: { code: '1+1' } },
      { name: 'team_task_create', arguments: { title: 'x' } },
      { name: 'read_mcp_resource', arguments: { server: 'kingdee', uri: 'erp://ar' } },
      { name: 'list_mcp_resources', arguments: { server: 'kingdee' } },
      { name: 'mcp__kingdee__load_tools', arguments: { names: ['erp_query_receivables', 'erp_create_voucher'] } },
      { name: 'mcp__kingdee__load_tools', arguments: { names: ['erp_query_receivables'] } },
    ]
    for (const call of denied) {
      const reason = guard({ ...call, agent: { session: {} } })
      assert.equal(typeof reason, 'string', `${call.name}(${JSON.stringify(call.arguments)}) must be denied by default`)
    }
  } finally {
    rmSync(ws, { recursive: true, force: true })
  }
} )

test('V2-04 guard allows the 14 exact deals preset tools plus read_image and allowlisted read-only MCP calls, while monotonically denying write verbs', () => {
  const ws = mkdtempSync(join(tmpdir(), 'deals-guard-allow-'))
  try {
    writeFileSync(join(ws, 'ok.txt'), 'hi', 'utf8')
    const guard = makeGuard(ws, {
      readonlyGuardPolicy: {
        allowedMcpTools: ['mcp__kingdee__erp_query_receivables', 'mcp__mail__send_email'],
        allowedMcpResourceServers: ['kingdee'],
      },
    })
    const exactAllowed = [
      { name: 'deals_scan', arguments: {} },
      { name: 'deals_overview', arguments: {} },
      { name: 'deals_health', arguments: {} },
      { name: 'deals_quote', arguments: {} },
      { name: 'deals_snapshot', arguments: {} },
      { name: 'read', arguments: { file_path: 'ok.txt' } },
      { name: 'read_image', arguments: { file_path: 'ok.txt' } },
      { name: 'glob', arguments: { path: '.' } },
      { name: 'grep', arguments: { path: '.' } },
      { name: 'skill', arguments: { name: 'deals-weekly' } },
      { name: 'schedule_create', arguments: {} },
      { name: 'schedule_edit', arguments: {} },
      { name: 'schedule_list', arguments: {} },
      { name: 'schedule_view', arguments: {} },
      { name: 'ask_user_question', arguments: {} },
      { name: 'mcp__kingdee__erp_query_receivables', arguments: {} },
      { name: 'mcp__kingdee__load_tools', arguments: { names: ['erp_query_receivables'] } },
      { name: 'read_mcp_resource', arguments: { server: 'kingdee', uri: 'erp://ar' } },
    ]
    for (const call of exactAllowed) {
      const reason = guard({ ...call, agent: { session: {} } })
      assert.equal(reason, undefined, `${call.name} should be allowed, got: ${reason}`)
    }
    // Monotonic deny: write-verb tool denied EVEN IF misconfigured into allowlist!
    assert.equal(
      typeof guard({ name: 'mcp__mail__send_email', arguments: {}, agent: { session: {} } }),
      'string',
      'write-verb tool must stay denied even when present in allowedMcpTools',
    )
    // Mixed loader batch denied atomically
    assert.equal(
      typeof guard({ name: 'mcp__kingdee__load_tools', arguments: { names: ['erp_query_receivables', 'erp_delete_row'] }, agent: { session: {} } }),
      'string',
      'load_tools batch with any unauthorized/write tool must be denied',
    )

    // Adversarial bypass vectors: extra write verbs and camelCase/no-separator names
    const bypassVectors = [
      'mcp__slack__reply_message',
      'mcp__mail__forward_email',
      'mcp__flow__trigger_job',
      'mcp__git__push_branch',
      'mcp__doc__sign_contract',
      'mcp__erp__sendEmail',
      'mcp__erp__deleteDoc',
      'mcp__erp__createVoucher',
      'mcp__erp__readAndDelete',
    ]
    const poisonedGuard = makeGuard(ws, {
      readonlyGuardPolicy: {
        allowedMcpTools: bypassVectors,
        allowedMcpResourceServers: [],
      },
    })
    for (const toolName of bypassVectors) {
      assert.equal(
        typeof poisonedGuard({ name: toolName, arguments: {}, agent: { session: {} } }),
        'string',
        `monotonic deny must block ${toolName} even if listed in allowedMcpTools`,
      )
    }
    assert.equal(
      typeof poisonedGuard({ name: 'mcp__erp__load_tools', arguments: { names: ['sendEmail'] }, agent: { session: {} } }),
      'string',
      'load_tools must block camelCase write verb even if allowlisted',
    )
  } finally {
    rmSync(ws, { recursive: true, force: true })
  }
})
