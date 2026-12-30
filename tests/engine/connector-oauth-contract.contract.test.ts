import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CONNECTOR_SERVERS_REL,
  commitConnectorWizardBundle,
  loadConnectorHistorySummary,
  loadManagedMcpServers,
  saveManagedMcpServers,
  undoConnectorTransaction,
  validateManagedMcpServerRecord,
} from '../../packages/dsh-deals-butler/src/engine/connectors/index.ts'

const DSH_CREDENTIAL_KEY_RE = /^mcp-client\/[a-z][a-z0-9-]*$/

test('OAuth server validation infers legacy authMode from servers.json without dropping records', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-oauth-legacy-'))
  try {
    const serversPath = join(dir, CONNECTOR_SERVERS_REL)
    mkdirSync(join(dir, '定制叠加', 'connectors'), { recursive: true })
    writeFileSync(serversPath, JSON.stringify({
      schemaVersion: 1,
      servers: [
        {
          serverName: 'legacy_none',
          displayName: 'Legacy None',
          transport: 'streamable-http',
          url: 'https://crm.example.com/mcp',
          enabled: true,
        },
        {
          serverName: 'legacy_bearer',
          displayName: 'Legacy Bearer',
          transport: 'streamable-http',
          url: 'https://erp.example.com/mcp',
          headerName: 'Authorization',
          credentialRef: 'ERP_TOKEN',
          enabled: true,
        },
      ],
    }, null, 2))

    const loaded = await loadManagedMcpServers(dir)
    assert.equal(loaded.servers.length, 2)
    assert.equal(loaded.servers[0]?.authMode, 'none')
    assert.equal(loaded.servers[1]?.authMode, 'bearer-ref')
    assert.equal(loaded.servers[1]?.credentialRef, 'ERP_TOKEN')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('OAuth credentialKey generation is injective and satisfies DSH parseCredentialKey grammar', () => {
  const names = ['sim_erp', 'sim-erp', 'SIM_ERP', '123_erp', '___']
  const keys = new Set<string>()
  for (const serverName of names) {
    const res = validateManagedMcpServerRecord({
      serverName,
      displayName: 'OAuth Server',
      transport: 'streamable-http',
      url: 'https://docs.example.com/mcp',
      authMode: 'oauth',
      enabled: true,
    })
    assert.equal(res.ok, true, `expected ok for ${serverName}, got ${!res.ok ? res.message : ''}`)
    assert.equal(res.record.authMode, 'oauth')
    assert.ok(res.record.oauth?.credentialKey)
    assert.match(res.record.oauth.credentialKey, DSH_CREDENTIAL_KEY_RE)
    assert.equal(keys.has(res.record.oauth.credentialKey), false, `collision detected for ${serverName}`)
    keys.add(res.record.oauth.credentialKey)
  }

  // Explicit valid key preserved
  const validExplicit = validateManagedMcpServerRecord({
    serverName: 'docs',
    displayName: 'Docs',
    transport: 'streamable-http',
    url: 'https://docs.example.com/mcp',
    authMode: 'oauth',
    oauth: { credentialKey: 'mcp-client/custom-docs-1', clientId: 'public-client-abc', scope: 'docs:read profile' },
    enabled: true,
  })
  assert.equal(validExplicit.ok, true)
  assert.equal(validExplicit.record.oauth?.credentialKey, 'mcp-client/custom-docs-1')

  // Invalid explicit keys rejected (underscore, uppercase, wrong prefix, trailing space)
  for (const badKey of ['mcp-client/deals_sim_erp', 'mcp-client/Deals-Sim', 'other/docs', 'mcp-client/1bad', 'mcp-client/bad_key']) {
    const res = validateManagedMcpServerRecord({
      serverName: 'docs',
      displayName: 'Docs',
      transport: 'streamable-http',
      url: 'https://docs.example.com/mcp',
      authMode: 'oauth',
      oauth: { credentialKey: badKey },
      enabled: true,
    })
    assert.equal(res.ok, false, `expected reject for explicit key ${badKey}`)
  }
})

test('OAuth contract rejects conflicting auth headers, plaintext secrets, control chars, and duplicate credentialKeys', async () => {
  // oauth + credentialRef rejected
  assert.equal(validateManagedMcpServerRecord({
    serverName: 'docs',
    displayName: 'Docs',
    transport: 'streamable-http',
    url: 'https://docs.example.com/mcp',
    authMode: 'oauth',
    credentialRef: 'DOCS_TOKEN',
    enabled: true,
  }).ok, false)

  // oauth + Authorization header (case-insensitive) rejected
  for (const hdr of ['Authorization', 'authorization', 'AUTHORIZATION', 'X-API-Key']) {
    assert.equal(validateManagedMcpServerRecord({
      serverName: 'docs',
      displayName: 'Docs',
      transport: 'streamable-http',
      url: 'https://docs.example.com/mcp',
      authMode: 'oauth',
      headerName: hdr,
      enabled: true,
    }).ok, false, `expected reject for oauth + header ${hdr}`)
  }

  // none + credentialRef / oauth rejected; bearer-ref missing credentialRef rejected
  assert.equal(validateManagedMcpServerRecord({
    serverName: 's1',
    displayName: 'S1',
    transport: 'streamable-http',
    url: 'https://crm.example.com/mcp',
    authMode: 'none',
    credentialRef: 'TOK',
    enabled: true,
  }).ok, false)
  assert.equal(validateManagedMcpServerRecord({
    serverName: 's2',
    displayName: 'S2',
    transport: 'streamable-http',
    url: 'https://crm.example.com/mcp',
    authMode: 'bearer-ref',
    enabled: true,
  }).ok, false)

  // Plaintext secrets in clientId / scope / displayName and control chars in scope rejected
  assert.equal(validateManagedMcpServerRecord({
    serverName: 'docs',
    displayName: 'Docs',
    transport: 'streamable-http',
    url: 'https://docs.example.com/mcp',
    authMode: 'oauth',
    oauth: { credentialKey: 'mcp-client/docs-a', clientId: 'sk-live-1234567890abcdef' },
    enabled: true,
  }).ok, false)
  assert.equal(validateManagedMcpServerRecord({
    serverName: 'docs',
    displayName: 'Docs',
    transport: 'streamable-http',
    url: 'https://docs.example.com/mcp',
    authMode: 'oauth',
    oauth: { credentialKey: 'mcp-client/docs-a', scope: 'docs:read\r\nevil:write' },
    enabled: true,
  }).ok, false)
  assert.equal(validateManagedMcpServerRecord({
    serverName: 'docs',
    displayName: 'Docs',
    transport: 'streamable-http',
    url: 'https://docs.example.com/mcp',
    authMode: 'oauth',
    oauth: { credentialKey: 'mcp-client/docs-a', scope: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def' },
    enabled: true,
  }).ok, false)

  // Duplicate oauth.credentialKey rejected on saveManagedMcpServers and commitConnectorWizardBundle
  const dir = mkdtempSync(join(tmpdir(), 'deals-oauth-dup-'))
  try {
    const dupServers = [
      {
        serverName: 'docs_a',
        displayName: 'Docs A',
        transport: 'streamable-http',
        url: 'https://docs-a.example.com/mcp',
        authMode: 'oauth',
        oauth: { credentialKey: 'mcp-client/shared-key' },
        enabled: true,
      },
      {
        serverName: 'docs_b',
        displayName: 'Docs B',
        transport: 'streamable-http',
        url: 'https://docs-b.example.com/mcp',
        authMode: 'oauth',
        oauth: { credentialKey: 'mcp-client/shared-key' },
        enabled: true,
      },
    ]
    const saveRes = await saveManagedMcpServers(dir, dupServers)
    assert.equal(saveRes.ok, false)
    const commitRes = await commitConnectorWizardBundle(dir, { servers: dupServers })
    assert.equal(commitRes.ok, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('commitConnectorWizardBundle reuseLatestHistory folds stage + commit into a single undo snapshot', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-oauth-history-'))
  try {
    const stageRes = await saveManagedMcpServers(dir, [{
      serverName: 'oauth_docs',
      displayName: 'OAuth Docs',
      transport: 'streamable-http',
      url: 'https://docs.example.com/mcp',
      authMode: 'oauth',
      enabled: true,
    }])
    assert.equal(stageRes.ok, true)
    assert.equal((await loadConnectorHistorySummary(dir)).historyCount, 1)

    const commitRes = await commitConnectorWizardBundle(dir, {
      servers: [{
        serverName: 'oauth_docs',
        displayName: 'OAuth Docs Ready',
        transport: 'streamable-http',
        url: 'https://docs.example.com/mcp',
        authMode: 'oauth',
        oauth: stageRes.servers[0]?.oauth,
        enabled: true,
      }],
    }, { reuseLatestHistory: true })
    assert.equal(commitRes.ok, true)
    assert.equal(commitRes.history.historyCount, 1, 'stage + commit should share exactly 1 history snapshot')

    const undoRes = await undoConnectorTransaction(dir)
    assert.equal(undoRes.ok, true)
    assert.equal(undoRes.history.historyCount, 0)
    assert.equal((await loadManagedMcpServers(dir)).servers.length, 0)
    assert.throws(() => readFileSync(join(dir, CONNECTOR_SERVERS_REL), 'utf8'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
