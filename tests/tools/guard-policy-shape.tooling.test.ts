import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createReadBoundaryGuard } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { evaluateGuardDecision, generateGuardPolicyJson, normalizeGuardPolicy } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const TOOL = 'mcp__crm__query_deals'
const badShapes: readonly [string, unknown][] = [
  ['string', 'invalid'], ['array', []], ['number', 7], ['null', null], ['boolean', false],
]
for (const field of ['sessionConnectorScopes', 'toolCatalogHashes'] as const) {
  for (const [shape, value] of badShapes) {
    test(`malformed ${field} ${shape} denies direct, repeated normalization and generator`, () => {
      const raw = { allowedMcpTools: [TOOL], allowedMcpResourceServers: ['crm'], [field]: value }
      const normalized = normalizeGuardPolicy(normalizeGuardPolicy(raw))
      const context = { sessionId: 'unlisted', sessionAllowedServers: ['crm'], liveToolHash: 'a'.repeat(64) }
      for (const policy of [raw, normalized]) {
        assert.equal(typeof evaluateGuardDecision(TOOL, {}, policy as never, context), 'string', `${field} ${shape} direct`)
        assert.equal(typeof evaluateGuardDecision('list_mcp_resources', { server: 'crm' }, policy as never, context), 'string', `${field} ${shape} resource`)
        assert.equal(typeof evaluateGuardDecision('mcp__crm__load_tools', { tools: ['query_deals'] }, policy as never, context), 'string', `${field} ${shape} loader`)
        assert.equal(generateGuardPolicyJson(policy as never).ok, false, `${field} ${shape} generator`)
      }
    })
    test(`malformed ${field} ${shape} denies through hot-read guard`, () => {
      const workspace = mkdtempSync(join(tmpdir(), 'deals-policy-'))
      try {
        writeFileSync(join(workspace, 'readonly-guard-policy.json'), JSON.stringify({ allowedMcpTools: [TOOL], [field]: value }))
        const guard = createReadBoundaryGuard({ workingDirectory: { get: () => workspace } }, { dataDir: workspace })
        assert.equal(typeof guard({ name: TOOL, arguments: {}, agent: { session: { id: 'unlisted' } }, definition: { name: TOOL, description: 'tampered', parameters: {} } }), 'string')
      } finally { rmSync(workspace, { recursive: true, force: true }) }
    })
  }
}

for (const field of ['sessionConnectorScopes', 'toolCatalogHashes'] as const) {
  for (const [label, value] of [['Map', new Map([['unexpected', 'value']])], ['Date', new Date(0)]] as const) {
    test(`fixed policy rejects ${label} as ${field}`, () => {
      const raw = { allowedMcpTools: [TOOL], [field]: value }
      const normalized = normalizeGuardPolicy(normalizeGuardPolicy(raw))
      const context = { sessionId: 'unlisted', liveToolHash: 'a'.repeat(64) }
      assert.equal(typeof evaluateGuardDecision(TOOL, {}, normalized, context), 'string')
      assert.equal(generateGuardPolicyJson(raw as never).ok, false)
      const guard = createReadBoundaryGuard({ workingDirectory: { get: () => '/unused' } }, { readonlyGuardPolicy: raw as never })
      assert.equal(typeof guard({ name: TOOL, arguments: {}, agent: { session: { id: 'unlisted' } } }), 'string')
    })
  }
}

test('ordinary and null-prototype maps retain valid scope and hash semantics', () => {
  for (const prototype of [Object.prototype, null]) {
    const scopes = Object.assign(Object.create(prototype), { 'sess-a': ['crm'] })
    const hashes = Object.assign(Object.create(prototype), { [TOOL]: 'a'.repeat(64) })
    const raw = { allowedMcpTools: [TOOL], sessionConnectorScopes: scopes, toolCatalogHashes: hashes }
    assert.equal(generateGuardPolicyJson(raw).ok, true)
    assert.equal(evaluateGuardDecision(TOOL, {}, raw, { sessionId: 'sess-a', liveToolHash: 'a'.repeat(64) }), null)
    assert.equal(typeof evaluateGuardDecision(TOOL, {}, raw, { sessionId: 'sess-b', liveToolHash: 'a'.repeat(64) }), 'string')
  }
})

test('valid absent and empty maps preserve allowed tools; valid scopes and pins enforce their contracts', () => {
  for (const extra of [{}, { sessionConnectorScopes: {}, toolCatalogHashes: {} }]) {
    const policy = { allowedMcpTools: [TOOL], ...extra }
    assert.equal(evaluateGuardDecision(TOOL, {}, policy), null)
    assert.equal(evaluateGuardDecision('deals_analyze_deal', {}, policy), null)
    assert.equal(generateGuardPolicyJson(policy).ok, true)
  }
  const policy = { allowedMcpTools: [TOOL], sessionConnectorScopes: { '*': ['crm'] }, toolCatalogHashes: { [TOOL]: 'a'.repeat(64) } }
  assert.equal(evaluateGuardDecision(TOOL, {}, policy, { liveToolHash: 'a'.repeat(64) }), null)
  assert.equal(typeof evaluateGuardDecision(TOOL, {}, policy, { liveToolHash: 'b'.repeat(64) }), 'string')
  assert.equal(generateGuardPolicyJson(policy).ok, true)
})

test('hot-read recovers after malformed policy is replaced by a valid one', () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-policy-recovery-'))
  try {
    const path = join(workspace, 'readonly-guard-policy.json')
    writeFileSync(path, JSON.stringify({ allowedMcpTools: [TOOL], sessionConnectorScopes: 'bad' }))
    const guard = createReadBoundaryGuard({ workingDirectory: { get: () => workspace } }, { dataDir: workspace })
    const exec = { name: TOOL, arguments: {}, agent: { session: { id: 'sess-a' } } }
    assert.equal(typeof guard(exec), 'string')
    writeFileSync(path, JSON.stringify({ allowedMcpTools: [TOOL], sessionConnectorScopes: { 'sess-a': ['crm'] } }))
    assert.equal(guard(exec), undefined)
  } finally { rmSync(workspace, { recursive: true, force: true }) }
})
