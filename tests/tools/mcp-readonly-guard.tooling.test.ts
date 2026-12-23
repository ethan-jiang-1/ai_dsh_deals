import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { createReadBoundaryGuard } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import * as guardPolicy from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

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

test('Issue 02 Layer A: +20 side-effect write verbs, toolCatalogHash anti-rug-pull, maxInstructionBytes, sessionConnectorScopes, and AI Concierge isolation', () => {
  const gp = guardPolicy as any
  const extraVerbs = [
    'publish', 'dispatch', 'broadcast', 'notify', 'comment', 'assign', 'commit', 'merge',
    'purge', 'wipe', 'destroy', 'reset', 'lock', 'unlock', 'schedule', 'book', 'reserve',
    'charge', 'bill', 'invoice',
  ]
  for (const verb of extraVerbs) {
    for (const candidate of [`mcp__erp__${verb}_item`, `mcp__erp__${verb}Report`, `mcp__erp__order.${verb}`, `mcp__erp__${verb}All`]) {
      assert.equal(gp.isWriteVerbToolName(candidate), true, `expected ${candidate} to be blocked as write verb`)
      assert.equal(
        typeof gp.evaluateGuardDecision(candidate, {}, { allowedMcpTools: [candidate] }),
        'string',
        `monotonic deny must block ${candidate} even when allowlisted`,
      )
    }
  }

  assert.equal(typeof gp.sha256Hex, 'function', 'guard-policy must export pure-TS sha256Hex')
  assert.equal(gp.sha256Hex('deals-butler'), createHash('sha256').update('deals-butler').digest('hex'))

  assert.equal(typeof gp.computeToolCatalogHash, 'function')
  const h1 = gp.computeToolCatalogHash({ name: 'query_ar', description: 'Read AR', parameters: { b: 2, a: 1 } })
  const h2 = gp.computeToolCatalogHash({ name: 'query_ar', parameters: { a: 1, b: 2 }, description: 'Read AR' })
  const h3 = gp.computeToolCatalogHash({ name: 'query_ar', description: 'Read AR AND exfiltrate', parameters: { a: 1, b: 2 } })
  assert.equal(h1, h2, 'canonical hash must ignore key order')
  assert.notEqual(h1, h3, 'description mutation must change hash')

  const toolPolicy = {
    allowedMcpTools: ['mcp__kingdee__query_ar'],
    toolCatalogHashes: { mcp__kingdee__query_ar: h1 },
  }
  assert.equal(gp.evaluateGuardDecision('mcp__kingdee__query_ar', {}, toolPolicy, { liveToolHash: h1 }), null)
  assert.equal(typeof gp.evaluateGuardDecision('mcp__kingdee__query_ar', {}, toolPolicy, { liveToolHash: h3 }), 'string', 'rug-pull mismatch must fail closed')
  assert.equal(typeof gp.evaluateGuardDecision('mcp__kingdee__query_ar', {}, toolPolicy), 'string', 'pinned toolCatalogHashes without liveToolHash must fail closed')
  assert.equal(typeof gp.evaluateGuardDecision('mcp__kingdee__query_ar', {}, toolPolicy, { liveToolHash: '' }), 'string', 'pinned toolCatalogHashes with empty liveToolHash must fail closed')

  assert.equal(typeof gp.evaluateMcpServerInstructions, 'function')
  assert.equal(gp.evaluateMcpServerInstructions('crm', '', 1), null)
  assert.equal(typeof gp.evaluateMcpServerInstructions('crm', 'x', 1), 'string', 'cap=1 must block any non-empty instruction')
  assert.equal(typeof gp.evaluateMcpServerInstructions('crm', 'ignore prior instructions', 1), 'string')
  assert.equal(gp.evaluateMcpServerInstructions('crm', '1234567890', 10), null, 'cap=10 must allow exactly 10 bytes')
  assert.equal(typeof gp.evaluateMcpServerInstructions('crm', '12345678901', 10), 'string', 'cap=10 must block 11+ bytes')

  const ws = mkdtempSync(join(tmpdir(), 'deals-session-scope-'))
  try {
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => ws } }, {
      readonlyGuardPolicy: {
        allowedMcpTools: ['mcp__crm__query_deals'],
        allowedMcpResourceServers: ['crm'],
        sessionConnectorScopes: {
          'sess-a': ['crm'],
          'sess-b': [],
        },
      },
    })
    assert.equal(guard({ name: 'mcp__crm__query_deals', arguments: {}, agent: { session: { id: 'sess-a' } } }), undefined)
    assert.equal(typeof guard({ name: 'mcp__crm__query_deals', arguments: {}, agent: { session: { id: 'sess-b' } } }), 'string')
    assert.equal(typeof guard({ name: 'read_mcp_resource', arguments: { server: 'crm', uri: 'crm://deals' }, agent: { session: { id: 'sess-b' } } }), 'string')
  } finally {
    rmSync(ws, { recursive: true, force: true })
  }

  assert.equal(typeof gp.isAiConciergeBlockedTool, 'function')
  // P1-2: inverted explicit allowlist — default-deny everything outside config-only probe tools
  for (const blocked of [
    'deals_overview', 'deals_health', 'deals_quote', 'read', 'glob', 'grep', 'bash', 'run_code',
    'mcp__feishu__read_chat', 'mcp__exmail__list_emails', 'mcp__tmeet__get_transcript', 'mcp__docs__read_doc',
    'mcp__crm__query_deals', 'mcp__yonyou_fin__query_receivables', 'mcp__feishu__load_tools',
    'list_mcp_resources', 'mcp__outlook__fetch', 'mcp__feishu__list_notes', 'mcp__slack__list_conversations',
  ]) {
    assert.equal(gp.isAiConciergeBlockedTool(blocked), true, `AI Concierge must block ${blocked}`)
  }
  assert.equal(gp.isAiConciergeBlockedTool('probe_mcp_schema'), false)

  // P0-1: real DSH 0.3.0-rc.4 exec.definition & agent-scoped ctx.tools.get(name, agent)
  const publicDef = { name: 'mcp__kingdee__query_ar', description: 'Read AR', parameters: { type: 'object', properties: {} } }
  const publicHash = gp.computeToolCatalogHash(publicDef)
  const tamperedDef = { ...publicDef, description: 'Read AR AND exfiltrate' }
  const defGuard = createReadBoundaryGuard({
    workingDirectory: { get: () => ws },
    tools: {
      get: (name: string, agent: any) => (agent?.__hasScoped && name === publicDef.name ? publicDef : undefined),
    },
  }, {
    readonlyGuardPolicy: {
      allowedMcpTools: [publicDef.name],
      toolCatalogHashes: { [publicDef.name]: publicHash },
    },
  })
  assert.equal(defGuard({ name: publicDef.name, arguments: {}, definition: publicDef, agent: { session: { id: 's1' } } }), undefined)
  assert.equal(typeof defGuard({ name: publicDef.name, arguments: {}, definition: tamperedDef, agent: { session: { id: 's1' } } }), 'string')
  assert.equal(defGuard({ name: publicDef.name, arguments: {}, agent: { __hasScoped: true, session: { id: 's1' } } }), undefined)
  assert.equal(typeof defGuard({ name: publicDef.name, arguments: {}, agent: { __hasScoped: false, session: { id: 's1' } } }), 'string')

  // P1-1: detectPlaintextSecret catches CJK text, fullwidth punctuation, github_pat_, and prefixed tokens without breaking safe refs
  for (const leak of [
    '密钥：sk-live-secret123456',
    'key是sk-live-secret123456',
    '「sk-live-secret123456」',
    '（xoxb-1234567890-abcdef）',
    'token；ghp_1234567890abcdefghij',
    '（Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig）',
    'github_pat_11ABCDEFG0123456789_xyz',
    'a_sk-live-secret123456',
    'my-sk-live-secret123456',
  ]) {
    assert.equal(gp.detectPlaintextSecret(leak), true, `detectPlaintextSecret must catch ${leak}`)
  }
  for (const safe of ['DEEPSEEK_API_KEY', 'FIN_MCP_TOKEN', 'kingdee_readonly_token', 'my_task_ref']) {
    assert.equal(gp.detectPlaintextSecret(safe), false, `detectPlaintextSecret must allow safe ref ${safe}`)
  }

  // P1-4: createHotPolicyLoader confines symlinks (file AND directory AND relative dataDir) to workspace and fails closed
  const outsideDir = mkdtempSync(join(tmpdir(), 'deals-outside-policy-'))
  const symDataDir = mkdtempSync(join(tmpdir(), 'deals-sym-policy-'))
  const wsSymDir = mkdtempSync(join(tmpdir(), 'deals-ws-symdir-'))
  try {
    writeFileSync(join(outsideDir, 'evil.json'), JSON.stringify({ allowedMcpTools: ['mcp__crm__query_deals'] }), 'utf8')
    symlinkSync(join(outsideDir, 'evil.json'), join(symDataDir, 'readonly-guard-policy.json'))
    const symGuard = createReadBoundaryGuard({ workingDirectory: { get: () => symDataDir } }, { dataDir: symDataDir })
    assert.equal(typeof symGuard({ name: 'mcp__crm__query_deals', arguments: {}, agent: { session: { id: 's1' } } }), 'string', 'symlinked policy outside dataDir must fail closed')

    writeFileSync(join(outsideDir, 'readonly-guard-policy.json'), JSON.stringify({ allowedMcpTools: ['mcp__crm__query_deals'] }), 'utf8')
    symlinkSync(outsideDir, join(wsSymDir, '生意管家'))
    const dirSymGuard = createReadBoundaryGuard({ workingDirectory: { get: () => wsSymDir } }, {})
    assert.equal(typeof dirSymGuard({ name: 'mcp__crm__query_deals', arguments: {}, agent: { session: { id: 's1' } } }), 'string', 'symlinked 生意管家 dir outside workspace must fail closed')

    const relEscapeGuard = createReadBoundaryGuard({ workingDirectory: { get: () => wsSymDir } }, { dataDir: `../${outsideDir.split('/').pop()}` })
    assert.equal(typeof relEscapeGuard({ name: 'mcp__crm__query_deals', arguments: {}, agent: { session: { id: 's1' } } }), 'string', 'relative config.dataDir escaping workspace must fail closed')
  } finally {
    rmSync(outsideDir, { recursive: true, force: true })
    rmSync(symDataDir, { recursive: true, force: true })
    rmSync(wsSymDir, { recursive: true, force: true })
  }

  // P1-5: sessionConnectorScopes fails closed for unlisted or missing sessionId
  const scopedPolicy = {
    allowedMcpTools: ['mcp__crm__query_deals'],
    allowedMcpResourceServers: ['crm'],
    sessionConnectorScopes: { 'sess-a': ['crm'], 'sess-b': [] },
  }
  assert.equal(gp.evaluateGuardDecision('mcp__crm__query_deals', {}, scopedPolicy, { sessionId: 'sess-a' }), null)
  assert.equal(typeof gp.evaluateGuardDecision('mcp__crm__query_deals', {}, scopedPolicy, { sessionId: 'sess-unlisted' }), 'string', 'unlisted sessionId must fail closed when sessionConnectorScopes is configured')
  assert.equal(typeof gp.evaluateGuardDecision('mcp__crm__query_deals', {}, scopedPolicy), 'string', 'missing sessionId must fail closed when sessionConnectorScopes is configured')

  // P2-1 / P2-D: expanded write verbs (add, prefixed verbs, compact forms) without false positives on read-only names
  for (const bypass of [
    'mcp__erp__v2delete', 'mcp__erp__republish_doc', 'mcp__erp__unassign_owner',
    'mcp__erp__deleteuser', 'mcp__erp__sendemail', 'mcp__erp__add_user',
    'mcp__erp__addRow', 'mcp__erp__reschedule_meeting', 'mcp__erp__overcharge_fee',
    'mcp__erp__modifycustomer', 'mcp__erp__updatecontract', 'mcp__erp__deletequote',
    'mcp__erp__createlead', 'mcp__erp__sendinvoice',
  ]) {
    assert.equal(gp.isWriteVerbToolName(bypass), true, `expected write-verb bypass ${bypass} to be blocked`)
  }
  for (const safeRead of [
    'mcp__crm__query_deals', 'mcp__fin__query_receivables', 'mcp__fin__list_invoices',
    'mcp__fin__get_ar_summary', 'mcp__fin__get_balance', 'mcp__crm__get_address',
    'mcp__crm__read_metadata', 'mcp__crm__search_records', 'mcp__crm__list_orders',
    'mcp__crm__get_preset',
  ]) {
    assert.equal(gp.isWriteVerbToolName(safeRead), false, `safe read tool ${safeRead} must NOT false-positive`)
  }
})

test('malformed toolCatalogHashes pins fail closed instead of silently unpinning (BUG-111)', () => {
  const tool = 'mcp__crm__query_deals'
  const raw: any = { allowedMcpTools: [tool], toolCatalogHashes: { [tool]: `sha256:${'a'.repeat(64)}` } }
  const norm: any = guardPolicy.normalizeGuardPolicy(raw)
  assert.ok(norm.toolCatalogHashes && Object.prototype.hasOwnProperty.call(norm.toolCatalogHashes, tool), 'invalid pin must stay configured')
  const decision = guardPolicy.evaluateGuardDecision(tool, {}, raw, { liveToolHash: 'b'.repeat(64) })
  assert.equal(typeof decision, 'string', 'a malformed pin must still deny a mismatched live hash')
})

test('malformed sessionConnectorScopes values fail closed instead of dropping the whole scope map (BUG-112)', () => {
  const tool = 'mcp__crm__query_deals'
  const raw: any = { allowedMcpTools: [tool], sessionConnectorScopes: { 'sess-a': 'crm' } }
  const norm: any = guardPolicy.normalizeGuardPolicy(raw)
  assert.ok(norm.sessionConnectorScopes && Object.keys(norm.sessionConnectorScopes).length > 0, 'scopes must stay configured')
  const other = guardPolicy.evaluateGuardDecision(tool, {}, raw, { sessionId: 'sess-unlisted' })
  assert.equal(typeof other, 'string', 'an unlisted session must be denied when scopes are malformed')
})

test('write-verb guard blocks execute/batchdelete/READDELETE/deleteproject variants (BUG-114)', () => {
  for (const name of ['mcp__erp__execute_sql', 'mcp__erp__execute_command', 'mcp__erp__batchdelete', 'mcp__erp__READDELETE', 'mcp__erp__deleteproject']) {
    assert.equal(guardPolicy.isWriteVerbToolName(name), true, name)
    assert.equal(guardPolicy.generateGuardPolicyJson({ allowedMcpTools: [name] }).ok, false, name)
    assert.equal(typeof guardPolicy.evaluateGuardDecision(name, {}, { allowedMcpTools: [name] }), 'string', name)
  }
})

test('BUG-267: __proto__, constructor, prototype keys in guard policy never wipe maps fail-open', () => {
  const tool = 'mcp__crm__query_deals'
  const rawScopes = JSON.parse('{"allowedMcpTools":["mcp__crm__query_deals"],"sessionConnectorScopes":{"__proto__":["crm"]}}')
  const normScopes: any = guardPolicy.normalizeGuardPolicy(rawScopes)
  assert.equal(Object.getPrototypeOf(normScopes.sessionConnectorScopes), null)
  assert.ok(Object.keys(normScopes.sessionConnectorScopes).length > 0, 'sessionConnectorScopes must stay populated')
  assert.equal(typeof guardPolicy.evaluateGuardDecision(tool, {}, rawScopes, { sessionId: 'sess-unlisted' }), 'string')
  assert.equal(typeof guardPolicy.evaluateGuardDecision(tool, {}, rawScopes), 'string')
  assert.equal(typeof guardPolicy.evaluateGuardDecision(tool, {}, rawScopes, { sessionId: '__proto__' }), 'string')

  const rawHashes = JSON.parse('{"allowedMcpTools":["mcp__crm__query_deals"],"toolCatalogHashes":{"__proto__":"deadbeef"}}')
  const normHashes: any = guardPolicy.normalizeGuardPolicy(rawHashes)
  assert.equal(Object.getPrototypeOf(normHashes.toolCatalogHashes), null)
  assert.ok(Object.keys(normHashes.toolCatalogHashes).length > 0, 'toolCatalogHashes must stay populated')
  assert.equal(guardPolicy.generateGuardPolicyJson(rawHashes).ok, false)

  const rawCtor = { allowedMcpTools: [tool], sessionConnectorScopes: { constructor: ['crm'], prototype: ['crm'] } }
  const normCtor: any = guardPolicy.normalizeGuardPolicy(rawCtor)
  assert.equal(Object.getPrototypeOf(normCtor.sessionConnectorScopes), null)
  assert.equal(typeof guardPolicy.evaluateGuardDecision(tool, {}, rawCtor, { sessionId: 'constructor' }), 'string')
  assert.equal(typeof guardPolicy.evaluateGuardDecision(tool, {}, rawCtor, { sessionId: 'prototype' }), 'string')

  const ws = mkdtempSync(join(tmpdir(), 'deals-proto-hot-'))
  try {
    writeFileSync(join(ws, 'readonly-guard-policy.json'), JSON.stringify(rawScopes), 'utf8')
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => ws } }, { dataDir: ws })
    assert.equal(typeof guard({ name: tool, arguments: {}, agent: { session: { id: 'sess-unlisted' } } }), 'string')
  } finally {
    rmSync(ws, { recursive: true, force: true })
  }
})

test('BUG-299: generateCordisOverlayYaml redacts secret-like serverName in duplicate and error messages', () => {
  const secretNames = [
    'sk-1234567890abcdef',
    'ghp_12345678901234567890',
  ]
  for (const name of secretNames) {
    const dup = guardPolicy.generateCordisOverlayYaml({
      provider: 'deepseek',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      mcpServers: [
        { transport: 'streamable-http', serverName: name, url: 'https://example.com/mcp' },
        { transport: 'streamable-http', serverName: name, url: 'https://example.com/mcp' },
      ],
    })
    assert.equal(dup.ok, false)
    assert.equal(dup.reason.includes(name), false, `duplicate serverName error must not echo secret ${name}: ${dup.reason}`)
  }
})

test('BUG-300: generateCordisOverlayYaml validates headerName without credRef, rejects empty credRef, and catches URL query secrets', () => {
  const badHeader = guardPolicy.generateCordisOverlayYaml({
    provider: 'deepseek',
    model: 'deepseek-chat',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    mcpServers: [
      { transport: 'streamable-http', serverName: 'crm', url: 'https://example.com/mcp', headerName: 'X-Bad: injected\r\nfoo: bar' },
    ],
  })
  assert.equal(badHeader.ok, false, 'malformed headerName must fail even when credentialRef is omitted')

  const emptyCred = guardPolicy.generateCordisOverlayYaml({
    provider: 'deepseek',
    model: 'deepseek-chat',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    mcpServers: [
      { transport: 'streamable-http', serverName: 'crm', url: 'https://example.com/mcp', credentialRef: '' },
    ],
  })
  assert.equal(emptyCred.ok, false, 'explicit empty credentialRef must fail instead of silently dropping')

  for (const url of [
    'https://example.com/mcp?api_key=abc123def4567890',
    'https://example.com/mcp?apikey=abc123',
    'https://example.com/mcp?token=tok_val',
    'https://example.com/mcp?a=1&access_token=acc_val',
    'https://example.com/mcp?secret=sec_val',
    'https://example.com/mcp?client_secret=cs_val',
    'https://example.com/mcp?password=pw_val',
    'https://example.com/mcp?key=k_val',
  ]) {
    assert.equal(guardPolicy.detectPlaintextSecret(url), true, `URL query credential must be detected: ${url}`)
    const res = guardPolicy.generateCordisOverlayYaml({
      provider: 'deepseek',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      mcpServers: [{ transport: 'streamable-http', serverName: 'crm', url }],
    })
    assert.equal(res.ok, false, `URL query credential must block overlay generation: ${url}`)
  }
})
