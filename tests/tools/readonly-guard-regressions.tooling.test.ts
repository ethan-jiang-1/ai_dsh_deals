import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeAllowedInheritedTools, evaluateGuardDecision, generateGuardPolicyJson, isWriteVerbToolName, PRESET_BUILTIN_ALLOWLIST } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { isPathInside } from '../../packages/dsh-deals-butler/src/engine/safe-path.ts'
import { createReadBoundaryGuard, registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { buildOverviewMeta } from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'

const REPO = fileURLToPath(new URL('../../', import.meta.url))
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('BUG-025 the preset tool allowlist keeps the preset built-ins visible in a child agent scope', () => {
  const allow = computeAllowedInheritedTools({}, [...PRESET_BUILTIN_ALLOWLIST, 'write', 'run_code'])
  for (const name of ['deals_scan', 'deals_overview', 'deals_health', 'deals_quote', 'deals_snapshot', 'read', 'glob', 'grep', 'skill', 'schedule_create', 'ask_user_question']) {
    assert.equal(allow.includes(name), true, name)
  }
  assert.equal(allow.includes('write'), false)
  assert.equal(allow.includes('run_code'), false)
})

test('BUG-063 the read guard rejects a raw symlink + dotdot path the OS would resolve outside the workspace', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hunt-063-'))
  try {
    const ws = join(root, 'ws')
    const outside = join(root, 'outside')
    mkdirSync(join(outside, 'dir'), { recursive: true })
    mkdirSync(ws, { recursive: true })
    symlinkSync(join(outside, 'dir'), join(ws, 'link'))
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => ws } }, {})
    const decision = guard({ name: 'grep', arguments: { pattern: 'x', path: 'link/..' }, agent: { session: {} } })
    assert.equal(typeof decision, 'string')
    assert.match(decision!, /工作区/)
    const normal = guard({ name: 'glob', arguments: { pattern: '*', path: '.' }, agent: { session: {} } })
    assert.equal(normal, undefined)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-064 load_tools validation accepts the real DSH tools argument and still rejects writes', () => {
  const policy = { allowedMcpTools: ['mcp__erp__erp_query_receivables'] }
  assert.equal(evaluateGuardDecision('mcp__erp__load_tools', { tools: ['erp_query_receivables'] }, policy), null)
  assert.equal(evaluateGuardDecision('mcp__erp__load_tools', { names: ['erp_query_receivables'] }, policy), null)
  const denied = evaluateGuardDecision('mcp__erp__load_tools', { tools: ['erp_query_receivables', 'erp_delete_row'] }, policy)
  assert.equal(typeof denied, 'string')
})

test('BUG-065 the guard reads readonly-guard-policy.json from the session data directory, not the repo demo default', () => {
  const previous = process.env.DEALS_DATA_DIR
  delete process.env.DEALS_DATA_DIR
  const root = mkdtempSync(join(tmpdir(), 'deals-hunt-065-'))
  try {
    const ws = join(root, 'ws')
    const data = join(ws, '生意管家')
    mkdirSync(data, { recursive: true })
    writeFileSync(join(data, 'readonly-guard-policy.json'), JSON.stringify({ allowedMcpTools: ['mcp__erp__get_balance'] }))
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => ws } }, {})
    const decision = guard({ name: 'mcp__erp__get_balance', arguments: {}, agent: { session: {} } })
    assert.equal(decision, undefined)
  } finally {
    if (previous === undefined) delete process.env.DEALS_DATA_DIR
    else process.env.DEALS_DATA_DIR = previous
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-067 isPathInside treats a root workspace correctly and the guard accepts paths under /', () => {
  assert.equal(isPathInside('/', '/tmp'), true)
  assert.equal(isPathInside('/a/b', '/a/bc'), false)
  assert.equal(isPathInside('/a/b', '/a/b/c'), true)
  const guard = createReadBoundaryGuard({ workingDirectory: { get: () => '/' } }, {})
  assert.equal(guard({ name: 'glob', arguments: { pattern: '*', path: 'tmp' }, agent: { session: {} } }), undefined)
})

test('BUG-068 common write verbs and concatenated delete variants are blocked even when allowlisted', () => {
  for (const name of ['mcp__fs__move_file', 'mcp__fs__rename_file', 'mcp__fs__copy_file', 'mcp__fs__upload_file', 'mcp__fs__append_file', 'mcp__fs__save_file', 'mcp__fs__deletefile', 'mcp__fs__delete2']) {
    assert.equal(isWriteVerbToolName(name), true, name)
    assert.equal(generateGuardPolicyJson({ allowedMcpTools: [name] }).ok, false, name)
    assert.equal(typeof evaluateGuardDecision(name, {}, { allowedMcpTools: [name] }), 'string', name)
  }
})

test('BUG-069 export-overlay does not echo a secret-looking allowlist argument on validation failure', () => {
  const secret = 'sk-gcb07-secret-abcdef12345678901234'
  const result = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', '--allow-mcp-tool', secret], { cwd: REPO, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.equal(`${result.stdout}${result.stderr}`.includes(secret), false)
})

test('BUG-070 export-overlay fails when a credential/header/arg map names an undeclared server', () => {
  const result = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', '--mcp-http', 'kingdee=https://example.com/mcp', '--mcp-http-cred', 'kindee=REF'], { cwd: REPO, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}${result.stderr}`, /未声明/)
})

test('BUG-071 presentationMeta keeps the resolved data directory when DSH detaches the result value', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hunt-071-'))
  try {
    const ws = join(root, 'ws')
    cpSync(DEMO, join(ws, '生意管家'), { recursive: true })
    const tools: any[] = []
    const ctx: any = {
      tools: { register(tool: any) { tools.push(tool); return () => {} }, guard() { return () => {} } },
      workingDirectory: { async ensure() { return ws }, get() { return ws } },
    }
    registerTools(ctx, {})
    const overview = tools.find((tool) => tool.name === 'deals_overview')
    const args = { dataDir: '生意管家', asOf: '2026-12-17' }
    const value = await overview.execute(args, { agent: {}, signal: new AbortController().signal })
    const detached = JSON.parse(JSON.stringify(value))
    const meta = overview.output.presentationMeta(args, detached)
    assert.equal(meta.dataDir, realpathSync(join(ws, '生意管家')))
    assert.equal(meta.evidenceRouteCompatible, false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-073 equivalent path spellings to the default data dir stay evidence-route compatible', () => {
  const meta = buildOverviewMeta({ dataDir: '生意管家/.' }, {
    asOf: '2026-12-17', quarter: '2026Q4', figures: {}, gapCoverage: { deals: [] },
  }, realpathSync(DEMO), DEMO)
  assert.equal(meta.evidenceRouteCompatible, true)
})

test('BUG-115 export-overlay does not echo a secret-looking unmatched credential server key', () => {
  const secret = 'sk-live-secret1234567890'
  const r = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', '--provider', 'deepseek', '--model', 'deepseek-chat',
    '--api-key-env', 'DEEPSEEK_API_KEY', '--mcp-http-cred', `${secret}=SOME_REF`], { cwd: REPO, encoding: 'utf8' })
  assert.notEqual(r.status, 0)
  assert.equal(`${r.stdout}${r.stderr}`.includes(secret), false)
})

test('BUG-116 export-overlay rejects credential/arg maps whose transport does not match the declared server', () => {
  const r1 = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', '--provider', 'deepseek', '--model', 'deepseek-chat',
    '--api-key-env', 'DEEPSEEK_API_KEY', '--mcp-stdio', 'localmcp=npx', '--mcp-http-cred', 'localmcp=MY_REF'], { cwd: REPO, encoding: 'utf8' })
  assert.notEqual(r1.status, 0, 'http credential for a stdio server must fail loud')
  const r2 = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', '--provider', 'deepseek', '--model', 'deepseek-chat',
    '--api-key-env', 'DEEPSEEK_API_KEY', '--mcp-http', 'localmcp=https://example.com/mcp', '--mcp-stdio-arg', 'localmcp=--flag'], { cwd: REPO, encoding: 'utf8' })
  assert.notEqual(r2.status, 0, 'stdio arg for an HTTP server must fail loud')
})
