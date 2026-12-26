import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createReadBoundaryGuard, registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import * as guardPolicy from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const CLI_PATH = join(REPO_ROOT, 'tools', 'deals', 'export-overlay.ts')

test('Gap 3 / BUG-025: registerTools restricts at agent scope and hides unapproved inherited tools', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-restrict-'))
  try {
    const restrictions: any[] = []
    const listeners = new Map<string, ((...args: any[]) => void)[]>()
    const inheritedTools = [
      { name: 'deals_overview' },
      { name: 'read' },
      { name: 'list_mcp_resources' },
      { name: 'read_mcp_resource' },
      { name: 'team_task_create' },
      { name: 'mcp__kingdee__erp_query_receivables' },
      { name: 'mcp__kingdee__erp_delete_row' },
    ]
    const ctx = {
      workingDirectory: { get: () => dir, ensure: async () => dir },
      on(event: string, fn: any) {
        const list = listeners.get(event) ?? []
        list.push(fn)
        listeners.set(event, list)
        return () => {}
      },
      effect(fn: any) { return fn() },
      tools: {
        register: () => () => {},
        guard: () => () => {},
        getAll: () => inheritedTools,
        restrict(filter: any) {
          restrictions.push(filter)
          return () => {}
        },
      },
    }

    registerTools(ctx, { dataDir: dir })
    assert.equal(restrictions.length, 0, 'no preset-scope restrict (it would also filter the preset own tools)')
    const created = listeners.get('agent/created') ?? []
    assert.equal(created.length, 1, 'registerTools must listen for agent/created')
    const agent = {
      session: {},
      ctx: {
        tools: { getAll: () => inheritedTools, restrict: (filter: any) => { restrictions.push(filter); return () => {} } },
        effect: (fn: any) => fn(),
      },
    }
    for (const fn of created) fn({ agent })
    assert.equal(restrictions.length, 1, 'agent creation applies the inherited tool restriction')
    assert.deepEqual([...restrictions[0].allow].sort(), ['deals_overview', 'read'])

    writeFileSync(join(dir, 'readonly-guard-policy.json'), JSON.stringify({
      allowedMcpTools: ['mcp__kingdee__erp_query_receivables', 'mcp__kingdee__erp_delete_row'],
      allowedMcpResourceServers: ['kingdee'],
    }), 'utf8')
    for (const fn of created) fn({ agent })
    assert.equal(restrictions.length, 2, 'a newly created agent reads the current policy')
    assert.equal(restrictions[1].allow.includes('deals_overview'), true)
    assert.equal(restrictions[1].allow.includes('read'), true)
    assert.equal(restrictions[1].allow.includes('mcp__kingdee__erp_query_receivables'), true)
    assert.equal(restrictions[1].allow.includes('list_mcp_resources'), true)
    assert.equal(restrictions[1].allow.includes('mcp__kingdee__erp_delete_row'), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Gap 3: createReadBoundaryGuard hot-reloads readonly-guard-policy.json and fails closed when corrupted', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-hot-policy-'))
  try {
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => dir } }, { dataDir: dir })
    const call = { name: 'mcp__kingdee__erp_query_receivables', arguments: {}, agent: { session: {} } }

    assert.equal(typeof guard(call), 'string', 'denied before policy file exists')

    const policyFile = join(dir, 'readonly-guard-policy.json')
    writeFileSync(policyFile, JSON.stringify({ allowedMcpTools: ['mcp__kingdee__erp_query_receivables'] }), 'utf8')
    assert.equal(guard(call), undefined, 'allowed after policy file is written without restart')

    // Corrupt policy JSON -> must fail closed immediately
    writeFileSync(policyFile, '{ broken json', 'utf8')
    assert.equal(typeof guard(call), 'string', 'corrupted policy file must fail closed')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Gap 3 & 7: overlay generator and export-overlay CLI emit DSH 0.3.0-rc.4 MCP overlay with stock presets disabled and reject secrets/write verbs', () => {
  const genPolicy = (guardPolicy as any).generateGuardPolicyJson
  assert.equal(typeof genPolicy, 'function', 'guard-policy must export generateGuardPolicyJson')

  const badPolicy = genPolicy({ allowedMcpTools: ['mcp__erp__delete_row'], allowedMcpResourceServers: [] })
  assert.equal(badPolicy.ok, false)

  const okPolicy = genPolicy({ allowedMcpTools: ['mcp__kingdee__erp_query_receivables'], allowedMcpResourceServers: ['kingdee'] })
  assert.equal(okPolicy.ok, true)

  const outDir = mkdtempSync(join(tmpdir(), 'deals-export-cli-'))
  try {
    const overlayPath = join(outDir, 'company-overlay.yml')
    const policyPath = join(outDir, 'readonly-guard-policy.json')
    const okRun = spawnSync(process.execPath, [
      CLI_PATH,
      '--provider', 'deepseek',
      '--model', 'deepseek-chat',
      '--api-key-env', 'DEEPSEEK_API_KEY',
      '--mcp-http', 'kingdee=https://erp.example.com/v1/items:search',
      '--mcp-http-cred', 'kingdee=kingdee_readonly_token',
      '--allow-mcp-tool', 'mcp__kingdee__erp_query_receivables',
      '--allow-mcp-server', 'kingdee',
      '--out', overlayPath,
      '--policy-out', policyPath,
    ], { cwd: REPO_ROOT, encoding: 'utf8' })
    assert.equal(okRun.status, 0, `CLI failed: ${okRun.stderr}`)

    const yml = readFileSync(overlayPath, 'utf8')
    assert.match(yml, /id: llm-deepseek/)
    assert.match(yml, /id: preset-standard[\s\S]*disabled: true/)
    assert.match(yml, /@deepseek-ai\/dsh-mcp-client/)
    assert.match(yml, /serverName: "kingdee"/)
    assert.match(yml, /url: "https:\/\/erp\.example\.com\/v1\/items:search"/)
    assert.match(yml, /toolLoading: on-demand/)
    assert.match(yml, /maxInstructionBytes: 1/)
    assert.match(yml, /expandTemplates: true/)
    assert.match(yml, /failOnStartupError: false/)
    assert.match(yml, /\$\{credential:kingdee_readonly_token\}/)

    // Opt-in manager-server row mode emits @deepseek-ai/dsh-mcp-manager/server with explicit warning comment
    const managerOverlayPath = join(outDir, 'company-manager-server.yml')
    const managerRun = spawnSync(process.execPath, [
      CLI_PATH,
      '--provider', 'deepseek',
      '--model', 'deepseek-chat',
      '--api-key-env', 'DEEPSEEK_API_KEY',
      '--mcp-row-mode', 'manager-server',
      '--mcp-http', 'kingdee=https://erp.example.com/v1/items:search',
      '--mcp-http-cred', 'kingdee=kingdee_readonly_token',
      '--out', managerOverlayPath,
    ], { cwd: REPO_ROOT, encoding: 'utf8' })
    assert.equal(managerRun.status, 0, `CLI manager-server failed: ${managerRun.stderr}`)
    const managerYml = readFileSync(managerOverlayPath, 'utf8')
    assert.match(managerYml, /@deepseek-ai\/dsh-mcp-manager\/server/)
    assert.doesNotMatch(managerYml, /\benabled:/)
    assert.doesNotMatch(managerYml, /expandTemplates:/)
    assert.doesNotMatch(managerYml, /failOnStartupError:/)
    assert.match(managerYml, /maxInstructionBytes/)

    const pol = JSON.parse(readFileSync(policyPath, 'utf8'))
    assert.deepEqual(pol.allowedMcpTools, ['mcp__kingdee__erp_query_receivables'])
    assert.deepEqual(pol.allowedMcpResourceServers, ['kingdee'])

    // Reject plaintext secret with zero echo
    const secret = 'sk-cli-leak-9876543210'
    const badSecret = spawnSync(process.execPath, [
      CLI_PATH, '--provider', 'deepseek', '--model', 'deepseek-chat', '--api-key-env', secret,
    ], { cwd: REPO_ROOT, encoding: 'utf8' })
    assert.notEqual(badSecret.status, 0)
    assert.equal((badSecret.stdout + badSecret.stderr).includes(secret), false)

    // Reject write verb in --allow-mcp-tool (including dot-delimited P0-1 and load_tools P0-2)
    for (const badTool of ['mcp__mail__sendEmail', 'mcp__erp__order.delete', 'mcp__crm__deal.update', 'mcp__kingdee___load_tools', 'mcp__kingdee__load_tools']) {
      const badWrite = spawnSync(process.execPath, [
        CLI_PATH, '--provider', 'deepseek', '--model', 'deepseek-chat', '--api-key-env', 'DEEPSEEK_API_KEY',
        '--allow-mcp-tool', badTool,
      ], { cwd: REPO_ROOT, encoding: 'utf8' })
      assert.notEqual(badWrite.status, 0, `expected CLI to reject ${badTool}`)
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})

test('P0-1 & P0-2 & P1-2 & P2-2: dot-delimited write verbs, load_tools bypass, getAll() throw fail-closed, and same-mtime policy swap', async () => {
  // P0-1: dot/colon/slash delimited write verbs blocked everywhere; server name does not false-positive
  for (const bad of ['mcp__erp__order.delete', 'mcp__crm__deal.update', 'mcp__mail__message.send', 'mcp__erp__delete.order']) {
    assert.equal(guardPolicy.generateGuardPolicyJson({ allowedMcpTools: [bad] }).ok, false, `policy json must reject ${bad}`)
    assert.equal(
      typeof guardPolicy.evaluateGuardDecision(bad, {}, { allowedMcpTools: [bad] }),
      'string',
      `direct call must deny ${bad} even if allowlisted`,
    )
    assert.equal(
      typeof guardPolicy.evaluateGuardDecision('mcp__erp__load_tools', { names: [bad.split('__')[2]] }, { allowedMcpTools: [bad] }),
      'string',
      `load_tools must deny ${bad}`,
    )
  }
  // Server name containing a write-like word (e.g. pay_ro) with read-only tool get_balance works consistently
  assert.equal(
    guardPolicy.evaluateGuardDecision('mcp__pay_ro__get_balance', {}, { allowedMcpTools: ['mcp__pay_ro__get_balance'] }),
    null,
  )

  // P0-2: load_tools cannot be allowlisted directly and trailing/leading underscore server names still go through atomic check
  assert.equal(guardPolicy.generateGuardPolicyJson({ allowedMcpTools: ['mcp__kingdee___load_tools'] }).ok, false)
  assert.equal(
    typeof guardPolicy.evaluateGuardDecision('mcp__kingdee___load_tools', { names: ['delete_all'] }, { allowedMcpTools: ['mcp__kingdee___load_tools'] }),
    'string',
    'must block mcp__kingdee___load_tools bypass',
  )
  assert.equal(
    guardPolicy.evaluateGuardDecision('mcp___kingdee__load_tools', { names: ['query_ar'] }, { allowedMcpTools: ['mcp___kingdee__query_ar'] }),
    null,
    'valid leading-underscore DSH server name must pass atomic load_tools check for allowlisted read tool',
  )

  // P1-2 / BUG-025: a failing agent-scope getAll must not throw out of agent/created.
  const dir = mkdtempSync(join(tmpdir(), 'deals-restrict-failclosed-'))
  try {
    const restrictions: any[] = []
    let listeners: ((...args: any[]) => void)[] = []
    registerTools({
      workingDirectory: { get: () => dir, ensure: async () => dir },
      on: (_ev: string, fn: any) => { listeners.push(fn); return () => {} },
      effect: (fn: any) => fn(),
      tools: {
        register: () => () => {},
        guard: () => () => {},
        getAll: () => { throw new Error('ToolRegistryUnavailableError') },
        restrict: (f: any) => { restrictions.push(f); return () => {} },
      },
    }, { dataDir: dir })
    assert.equal(restrictions.length, 0, 'no preset-scope restrict on init')
    const agent = { session: {}, ctx: { tools: { getAll: () => { throw new Error('ToolRegistryUnavailableError') }, restrict: (f: any) => { restrictions.push(f); return () => {} } }, effect: (fn: any) => fn() } }
    assert.doesNotThrow(() => { for (const fn of listeners) fn({ agent }) })
    assert.equal(restrictions.length, 0, 'a failed agent-scope restriction leaves the execution guard as backstop')

    // P2-2: same-mtime + same-size policy swap still hot-reloads
    const { statSync, utimesSync } = await import('node:fs')
    const pFile = join(dir, 'readonly-guard-policy.json')
    writeFileSync(pFile, JSON.stringify({ allowedMcpTools: ['mcp__erp__get_a'] }), 'utf8')
    const st = statSync(pFile)
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => dir } }, { dataDir: dir })
    assert.equal(guard({ name: 'mcp__erp__get_a', arguments: {}, agent: { session: {} } }), undefined)
    writeFileSync(pFile, JSON.stringify({ allowedMcpTools: ['mcp__erp__get_b'] }), 'utf8')
    utimesSync(pFile, st.atime, st.mtime)
    assert.equal(typeof guard({ name: 'mcp__erp__get_a', arguments: {}, agent: { session: {} } }), 'string', 'revoked tool must be denied even when mtime & size match')
    assert.equal(guard({ name: 'mcp__erp__get_b', arguments: {}, agent: { session: {} } }), undefined, 'new tool must be allowed even when mtime & size match')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('BUG-299: export-overlay redacts secret-like serverName in stdio empty command and duplicate server errors', () => {
  const cases: Array<{ label: string; args: string[]; secret: string }> = [
    {
      label: 'stdio empty command with sk- key',
      args: ['--mcp-stdio', 'sk-1234567890abcdef='],
      secret: 'sk-1234567890abcdef',
    },
    {
      label: 'stdio empty command with Bearer token',
      args: ['--mcp-stdio', 'Bearer abcdef1234567890='],
      secret: 'Bearer abcdef1234567890',
    },
    {
      label: 'stdio empty command with ghp_ token',
      args: ['--mcp-stdio', 'ghp_12345678901234567890='],
      secret: 'ghp_12345678901234567890',
    },
    {
      label: 'duplicate mcp-http serverName with sk- key',
      args: [
        '--mcp-http', 'sk-1234567890abcdef=https://a.example.com',
        '--mcp-http', 'sk-1234567890abcdef=https://b.example.com',
      ],
      secret: 'sk-1234567890abcdef',
    },
  ]

  for (const tc of cases) {
    const res = spawnSync(process.execPath, [CLI_PATH, ...tc.args], { cwd: REPO_ROOT, encoding: 'utf8' })
    assert.notEqual(res.status, 0, `${tc.label}: expected non-zero exit`)
    const combined = `${res.stdout}\n${res.stderr}`
    assert.equal(combined.includes(tc.secret), false, `${tc.label}: leaked secret in output: ${combined}`)
    assert.match(combined, /REDACTED_SECRET/, `${tc.label}: expected redacted placeholder in output: ${combined}`)
  }
})

test('BUG-300: export-overlay rejects empty cred, uncoupled/CRLF header, duplicate cred/header, and URL query secrets loudly', () => {
  const cases: Array<{ label: string; args: string[]; forbidden?: string }> = [
    {
      label: 'empty --mcp-http-cred',
      args: ['--mcp-http', 'crm=https://erp.example.com/v1', '--mcp-http-cred', 'crm='],
    },
    {
      label: 'malformed header without cred (CRLF injection)',
      args: ['--mcp-http', 'crm=https://erp.example.com/v1', '--mcp-http-header', 'crm=X-Bad: injected\r\nfoo: bar'],
    },
    {
      label: 'header with trailing CRLF without cred',
      args: ['--mcp-http', 'crm=https://erp.example.com/v1', '--mcp-http-header', 'crm=X-Api-Token\r\n'],
    },
    {
      label: 'duplicate --mcp-http-cred where first is secret-like',
      args: [
        '--mcp-http', 'crm=https://erp.example.com/v1',
        '--mcp-http-cred', 'crm=sk-1234567890abcdef',
        '--mcp-http-cred', 'crm=VALID_REF',
      ],
      forbidden: 'sk-1234567890abcdef',
    },
    {
      label: 'duplicate --mcp-http-header',
      args: [
        '--mcp-http', 'crm=https://erp.example.com/v1',
        '--mcp-http-header', 'crm=X-One',
        '--mcp-http-header', 'crm=X-Two',
      ],
    },
    {
      label: 'URL query secret parameter',
      args: ['--mcp-http', 'crm=https://erp.example.com/v1?api_key=abc123def4567890'],
      forbidden: 'abc123def4567890',
    },
  ]

  for (const tc of cases) {
    const res = spawnSync(process.execPath, [CLI_PATH, ...tc.args], { cwd: REPO_ROOT, encoding: 'utf8' })
    assert.notEqual(res.status, 0, `${tc.label}: expected non-zero exit, got stdout=${res.stdout}`)
    if (tc.forbidden) {
      assert.equal(`${res.stdout}\n${res.stderr}`.includes(tc.forbidden), false, `${tc.label}: leaked secret value`)
    }
  }
})
