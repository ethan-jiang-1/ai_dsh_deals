import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeToolCatalogHash,
  evaluateGuardDecision,
  generateGuardPolicyJson,
  validateMcpEndpointUrl,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import {
  REMOTE_CACHE_L0_FILES,
  parseRemoteFrontmatter,
  sanitizeSourceUri,
  truncateUtf8Bytes,
} from '../../packages/dsh-deals-butler/src/engine/remote-cache-core.ts'

test('Wave 1 remote-cache-core: pure leaf module exports L0 file map, frontmatter parser, UTF-8 truncation, and SSRF-safe URI filter', () => {
  assert.equal(REMOTE_CACHE_L0_FILES.opportunities, '缓存/L0/商机表.csv')
  assert.equal(REMOTE_CACHE_L0_FILES.contracts, '缓存/L0/合同.csv')
  assert.equal(REMOTE_CACHE_L0_FILES.receivables, '缓存/L0/回款计划.csv')
  assert.equal(REMOTE_CACHE_L0_FILES.quotes, '缓存/L0/报价单.csv')

  assert.equal(sanitizeSourceUri('https://crm.internal.example/deals/1'), 'https://crm.internal.example/deals/1')
  assert.equal(sanitizeSourceUri('http://127.0.0.1:4310/deals/1'), 'http://127.0.0.1:4310/deals/1')
  assert.equal(sanitizeSourceUri('http://169.254.169.254/latest/meta-data/'), undefined)
  assert.equal(sanitizeSourceUri('http://[fe80::1]/secret'), undefined)
  assert.equal(sanitizeSourceUri('http://0.0.0.0/admin'), undefined)
  assert.equal(sanitizeSourceUri('http://[::ffff:169.254.169.254]/meta'), undefined)
  assert.equal(sanitizeSourceUri('javascript:alert(1)'), undefined)

  const fm = parseRemoteFrontmatter('---\nproviderLabel: "企业CRM"\nreadOnlyVerified: true\n---\n\n会议正文')
  assert.equal(fm.data.providerLabel, '企业CRM')
  assert.equal(fm.body, '会议正文')

  const trunc = truncateUtf8Bytes('中文测试内容'.repeat(20), 24)
  assert.equal(trunc.truncated, true)
  assert.ok(Buffer.byteLength(trunc.text, 'utf8') <= 24)
})

test('Wave 1 guard-policy: mandatory hash pinning, partial-map fail-closed, and strict policy generator', () => {
  const toolA = 'mcp__crm__query_deals'
  const toolB = 'mcp__crm__query_contracts'
  const hashA = computeToolCatalogHash({ name: toolA, description: 'Read deals', parameters: {} })
  const hashB = computeToolCatalogHash({ name: toolB, description: 'Read contracts', parameters: {} })

  // 1. requireToolCatalogHash: true fails closed even when toolCatalogHashes is omitted or empty
  assert.equal(
    typeof evaluateGuardDecision(toolA, {}, { allowedMcpTools: [toolA], requireToolCatalogHash: true }, { liveToolHash: hashA }),
    'string',
  )
  assert.equal(
    typeof evaluateGuardDecision(toolA, {}, { allowedMcpTools: [toolA] }, { liveToolHash: hashA, requireToolCatalogHash: true }),
    'string',
  )

  // 2. Partial toolCatalogHashes fails closed for any unpinned allowlisted tool (closes R6 missing-key loophole)
  const partialPolicy = {
    allowedMcpTools: [toolA, toolB],
    toolCatalogHashes: { [toolA]: hashA },
  }
  assert.equal(evaluateGuardDecision(toolA, {}, partialPolicy, { liveToolHash: hashA }), null)
  assert.equal(
    typeof evaluateGuardDecision(toolB, {}, partialPolicy, { liveToolHash: hashB }),
    'string',
    'unpinned toolB must fail closed when toolCatalogHashes is active',
  )

  // 3. generateGuardPolicyJson(..., { requireHashes: true }) rejects missing pin and emits requireToolCatalogHash: true
  const missingPin = generateGuardPolicyJson({ allowedMcpTools: [toolA, toolB], toolCatalogHashes: { [toolA]: hashA } }, { requireHashes: true })
  assert.equal(missingPin.ok, false)
  const fullPin = generateGuardPolicyJson(
    { allowedMcpTools: [toolA, toolB], toolCatalogHashes: { [toolA]: hashA, [toolB]: hashB } },
    { requireHashes: true },
  )
  assert.equal(fullPin.ok, true)
  if (fullPin.ok) {
    assert.equal(fullPin.policy.requireToolCatalogHash, true)
  }
})

test('Wave 1 guard-policy: server-wide quarantine blocks direct tools, load_tools, and mcp-resources for quarantined server', () => {
  const toolCrm = 'mcp__crm__query_deals'
  const toolErp = 'mcp__erp__query_ar'
  const hashCrm = computeToolCatalogHash({ name: toolCrm, description: 'Read deals', parameters: {} })
  const hashErp = computeToolCatalogHash({ name: toolErp, description: 'Read AR', parameters: {} })
  const policy = {
    allowedMcpTools: [toolCrm, toolErp],
    allowedMcpResourceServers: ['crm', 'erp'],
    toolCatalogHashes: { [toolCrm]: hashCrm, [toolErp]: hashErp },
    requireToolCatalogHash: true,
  }
  const quarantined = new Set(['crm'])

  assert.equal(typeof evaluateGuardDecision(toolCrm, {}, policy, { liveToolHash: hashCrm, quarantinedServers: quarantined }), 'string')
  assert.equal(typeof evaluateGuardDecision('mcp__crm__load_tools', { tools: ['query_deals'] }, policy, { quarantinedServers: quarantined }), 'string')
  assert.equal(typeof evaluateGuardDecision('list_mcp_resources', { server: 'crm' }, policy, { quarantinedServers: quarantined }), 'string')
  assert.equal(typeof evaluateGuardDecision('read_mcp_resource', { server: 'crm', uri: 'crm://a' }, policy, { quarantinedServers: quarantined }), 'string')

  // Unrelated healthy server stays allowed
  assert.equal(evaluateGuardDecision(toolErp, {}, policy, { liveToolHash: hashErp, quarantinedServers: quarantined }), null)
  assert.equal(evaluateGuardDecision('read_mcp_resource', { server: 'erp', uri: 'erp://ar' }, policy, { quarantinedServers: quarantined }), null)
})

test('Wave 1 guard-policy: session scopes strictly intersect (never widen) and sessionExcludedServers monotonically blocks', () => {
  const toolCrm = 'mcp__crm__query_deals'
  const toolErp = 'mcp__erp__query_ar'
  const policy = {
    allowedMcpTools: [toolCrm, toolErp],
    allowedMcpResourceServers: ['crm', 'erp'],
    sessionConnectorScopes: {
      'sess-1': ['crm'],
    },
  }

  // Runtime passing wider ['crm', 'erp'] MUST NOT widen policy's ['crm']
  assert.equal(
    typeof evaluateGuardDecision(toolErp, {}, policy, { sessionId: 'sess-1', sessionAllowedServers: ['crm', 'erp'] }),
    'string',
    'runtime sessionAllowedServers must intersect with policy sessionConnectorScopes, never widen',
  )
  // Unlisted session stays fail-closed even if runtime passes sessionAllowedServers
  assert.equal(
    typeof evaluateGuardDecision(toolCrm, {}, policy, { sessionId: 'sess-unlisted', sessionAllowedServers: ['crm'] }),
    'string',
  )
  // Runtime narrowing ['crm'] -> [] denies crm
  assert.equal(
    typeof evaluateGuardDecision(toolCrm, {}, policy, { sessionId: 'sess-1', sessionAllowedServers: [] }),
    'string',
  )
  // sessionExcludedServers monotonically excludes crm even without policy.sessionConnectorScopes
  const openPolicy = { allowedMcpTools: [toolCrm, toolErp], allowedMcpResourceServers: ['crm', 'erp'] }
  assert.equal(typeof evaluateGuardDecision(toolCrm, {}, openPolicy, { sessionExcludedServers: ['crm'] }), 'string')
  assert.equal(typeof evaluateGuardDecision('read_mcp_resource', { server: 'crm', uri: 'crm://x' }, openPolicy, { sessionExcludedServers: ['crm'] }), 'string')
  assert.equal(evaluateGuardDecision(toolErp, {}, openPolicy, { sessionExcludedServers: ['crm'] }), null)
})

test('Wave 1 guard-policy: validateMcpEndpointUrl permits https and loopback http while blocking SSRF metadata, non-loopback http, userinfo, and secrets', () => {
  for (const good of [
    'https://crm.enterprise.example/mcp',
    'https://mcp.internal.corp:8443/v1/mcp',
    'http://127.0.0.1:4310/mcp',
    'http://localhost:4310/mcp',
    'http://[::1]:4310/mcp',
  ]) {
    assert.equal(validateMcpEndpointUrl(good).ok, true, `expected valid MCP endpoint: ${good}`)
  }
  for (const bad of [
    'http://169.254.169.254/latest/meta-data/',
    'https://169.254.169.254/mcp',
    'http://metadata.google.internal./mcp',
    'https://metadata.google.internal./mcp',
    'https://[fe80::1]/mcp',
    'http://0.0.0.0:4310/mcp',
    'http://[::ffff:169.254.169.254]/mcp',
    'http://[::ffff:a9fe:a9fe]/mcp',
    'http://[::ffff:0:1]/mcp',
    'http://[::ffff:0.1.2.3]/mcp',
    'https://[fd00:ec2::254]/mcp',
    'https://100.100.100.200/mcp',
    'https://[fc00::1]/mcp',
    'http://[::ffff:100.100.100.200]/mcp',
    'http://[::ffff:6464:64c8]/mcp',
    'http://crm.enterprise.example/mcp',
    'file:///etc/passwd',
    'https://user:pass@crm.enterprise.example/mcp',
    'https://crm.enterprise.example/mcp?token=sk-live-secret123456',
  ]) {
    assert.equal(validateMcpEndpointUrl(bad).ok, false, `expected blocked MCP endpoint: ${bad}`)
  }
  assert.equal(sanitizeSourceUri('https://metadata.google.internal./computeMetadata/v1/'), undefined)
  assert.equal(sanitizeSourceUri('http://[::ffff:a9fe:a9fe]/meta'), undefined)
  assert.equal(sanitizeSourceUri('http://[::ffff:0:1]/admin'), undefined)
  assert.equal(sanitizeSourceUri('https://[fd00:ec2::254]/latest/meta-data/'), undefined)
  assert.equal(sanitizeSourceUri('https://100.100.100.200/latest/meta-data/'), undefined)
  assert.equal(sanitizeSourceUri('https://[fc00::1]/internal'), undefined)
  assert.equal(sanitizeSourceUri('http://[::ffff:6464:64c8]/meta'), undefined)
})

test('sessionScopeFailClosed denies all MCP tools, loader, and resources while keeping built-in deals tools allowed', () => {
  const toolCrm = 'mcp__crm__query_deals'
  const hashCrm = computeToolCatalogHash({ name: toolCrm, description: 'Read deals', parameters: {} })
  const policy = {
    allowedMcpTools: [toolCrm],
    allowedMcpResourceServers: ['crm'],
    toolCatalogHashes: { [toolCrm]: hashCrm },
    requireToolCatalogHash: true,
  }
  assert.equal(
    evaluateGuardDecision('deals_scan', {}, policy, { sessionScopeFailClosed: true }),
    null,
    'built-in deals_scan must stay allowed when MCP session scope is fail-closed',
  )
  assert.match(
    evaluateGuardDecision(toolCrm, {}, policy, { liveToolHash: hashCrm, sessionScopeFailClosed: true }) ?? '',
    /fail-closed|损坏|不可信/,
  )
  assert.match(
    evaluateGuardDecision('mcp__crm__load_tools', { tools: ['query_deals'] }, policy, { sessionScopeFailClosed: true }) ?? '',
    /fail-closed|损坏|不可信/,
  )
  assert.match(
    evaluateGuardDecision('list_mcp_resources', { server: 'crm' }, policy, { sessionScopeFailClosed: true }) ?? '',
    /fail-closed|损坏|不可信/,
  )
  assert.match(
    evaluateGuardDecision('read_mcp_resource', { server: 'crm', uri: 'crm://a' }, policy, { sessionScopeFailClosed: true }) ?? '',
    /fail-closed|损坏|不可信/,
  )
})
