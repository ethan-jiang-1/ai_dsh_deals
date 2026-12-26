import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  computeToolCatalogHash,
  detectPlaintextSecret,
  evaluateGuardDecision,
  isWriteVerbToolName,
  normalizeGuardPolicy,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { confineToDirectorySync } from '../../packages/dsh-deals-butler/src/engine/safe-path.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const EXPORT_OVERLAY_CLI = join(REPO_ROOT, 'tools', 'deals', 'export-overlay.ts')

const WRITE_VERB_VECTORS: ReadonlyArray<{ name: string; shouldBlock: boolean }> = [
  { name: 'mcp__crm__execute_sql', shouldBlock: true },
  { name: 'mcp__crm__execute_command', shouldBlock: true },
  { name: 'mcp__crm__batchdelete', shouldBlock: true },
  { name: 'mcp__crm__READDELETE', shouldBlock: true },
  { name: 'mcp__crm__deleteproject', shouldBlock: true },
  { name: 'mcp__crm__update_deal', shouldBlock: true },
  { name: 'mcp__crm__createRecord', shouldBlock: true },
  { name: 'mcp__crm__send_email', shouldBlock: true },
  { name: 'mcp__crm__post_invoice', shouldBlock: true },
  { name: 'mcp__crm__drop_table', shouldBlock: true },
  { name: 'mcp__crm__write_note', shouldBlock: true },
  { name: 'mcp__crm__query_deals', shouldBlock: false },
  { name: 'mcp__crm__list_contacts', shouldBlock: false },
  { name: 'mcp__crm__get_report', shouldBlock: false },
  { name: 'mcp__crm__search_notes', shouldBlock: false },
]

const MALFORMED_POLICY_VECTORS: ReadonlyArray<{ label: string; raw: any; tool: string; ctx: any }> = [
  {
    label: 'non-hex toolCatalogHashes value fails closed',
    raw: {
      allowedMcpTools: ['mcp__crm__query_deals'],
      toolCatalogHashes: { mcp__crm__query_deals: 'not-a-valid-hash' },
    },
    tool: 'mcp__crm__query_deals',
    ctx: { liveToolHash: computeToolCatalogHash({ name: 'mcp__crm__query_deals', description: 'read', parameters: {} }) },
  },
  {
    label: 'short toolCatalogHashes value fails closed',
    raw: {
      allowedMcpTools: ['mcp__crm__query_deals'],
      toolCatalogHashes: { mcp__crm__query_deals: 'abcdef1234' },
    },
    tool: 'mcp__crm__query_deals',
    ctx: { liveToolHash: computeToolCatalogHash({ name: 'mcp__crm__query_deals', description: 'read', parameters: {} }) },
  },
  {
    label: 'non-string toolCatalogHashes value fails closed',
    raw: {
      allowedMcpTools: ['mcp__crm__query_deals'],
      toolCatalogHashes: { mcp__crm__query_deals: 12345 },
    },
    tool: 'mcp__crm__query_deals',
    ctx: { liveToolHash: computeToolCatalogHash({ name: 'mcp__crm__query_deals', description: 'read', parameters: {} }) },
  },
  {
    label: 'non-array sessionConnectorScopes value fails closed for unregistered session',
    raw: {
      allowedMcpTools: ['mcp__crm__query_deals'],
      sessionConnectorScopes: { s1: 'mcp__crm__query_deals' },
    },
    tool: 'mcp__crm__query_deals',
    ctx: { sessionId: 'other-session' },
  },
]

const SECRET_LEAK_VECTORS: ReadonlyArray<string> = [
  'sk-test-secret-1234567890abcdef',
  'github_pat_11ABCDEF1234567890xyz',
  '密钥sk-test1234567890abcdef',
]

test('security matrix: write-verb classifier blocks mutations and permits read-only controls', () => {
  for (const vector of WRITE_VERB_VECTORS) {
    assert.equal(
      isWriteVerbToolName(vector.name),
      vector.shouldBlock,
      `expected isWriteVerbToolName(${vector.name}) === ${vector.shouldBlock}`,
    )
  }
})

test('security matrix: malformed hash pins and session scopes fail closed', () => {
  for (const vector of MALFORMED_POLICY_VECTORS) {
    const policy = normalizeGuardPolicy(vector.raw)
    const denial = evaluateGuardDecision(vector.tool, {}, policy, vector.ctx)
    assert.equal(typeof denial, 'string', `${vector.label}: expected fail-closed denial string`)
  }
})

test('security matrix: confineToDirectorySync blocks traversal, symlink escape, root, and sibling prefix', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-sec-matrix-'))
  const base = join(scratch, 'workspace')
  const sibling = join(scratch, 'workspace-evil')
  const outside = join(scratch, 'outside')
  try {
    mkdirSync(join(base, 'sub'), { recursive: true })
    mkdirSync(sibling, { recursive: true })
    mkdirSync(join(outside, 'nested'), { recursive: true })
    writeFileSync(join(base, 'sub', 'ok.txt'), 'safe')
    writeFileSync(join(outside, 'secret.txt'), 'secret')
    writeFileSync(join(sibling, 'evil.txt'), 'evil')
    symlinkSync(join(outside, 'nested'), join(base, 'link'))
    symlinkSync(join(outside, 'missing-target.txt'), join(base, 'dangling'))

    const escapeVectors = [
      '../outside/secret.txt',
      'link/../secret.txt',
      'dangling',
      '/',
      resolve(sibling, 'evil.txt'),
      resolve(outside, 'secret.txt'),
      '   ',
    ]
    for (const bad of escapeVectors) {
      assert.throws(() => confineToDirectorySync(base, bad), `expected escape blocked: ${bad}`)
    }
    const safe = confineToDirectorySync(base, 'sub/ok.txt')
    assert.ok(safe.endsWith('ok.txt'))
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('security matrix: plaintext secrets are detected and never echoed by export-overlay CLI', () => {
  for (const secret of SECRET_LEAK_VECTORS) {
    assert.equal(detectPlaintextSecret(secret), true, `expected secret detected: ${secret.slice(0, 10)}...`)
    const res = spawnSync(
      process.execPath,
      [
        EXPORT_OVERLAY_CLI,
        '--mcp-http', 'crm=https://crm.example.com/mcp',
        '--mcp-http-cred', `missing=${secret}`,
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    )
    assert.notEqual(res.status, 0, 'export-overlay must reject unmatched secret cred key')
    const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`
    assert.equal(combined.includes(secret), false, 'stderr/stdout must never echo plaintext secret')
  }
})
