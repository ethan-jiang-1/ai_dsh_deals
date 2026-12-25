import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  INITIAL_DEALS_AUDIT,
  MAX_AUDIT_ENTRIES,
  MAX_WORKFLOW_AUDIT_META_BYTES,
  dealsAuditStateSchema,
  dealsAuditViewSchema,
  foldDealsAuditEvent,
  isWorkflowAuditMetaV1,
  isWorkflowAuditMetaV2,
  matchLiveWorkflowSubagents,
  normalizeWorkflowAuditMeta,
  parseSubagentRunName,
} from '../../packages/dsh-deals-butler/src/engine/workflow-audit-core.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

test('workflow-audit-core is strictly browser-safe (zero node:* imports, zero zod, zero explicit any)', () => {
  const src = readFileSync(join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/workflow-audit-core.ts'), 'utf8')
  assert.doesNotMatch(src, /from\s+['"]node:/, 'must have zero node:* imports')
  assert.doesNotMatch(src, /from\s+['"]zod['"]/, 'must have zero zod imports')
  assert.doesNotMatch(src, /\bas\s+any\b|:\s*any\b/, 'must have zero explicit any')
  assert.equal(MAX_WORKFLOW_AUDIT_META_BYTES, 16_384)
  assert.equal(MAX_AUDIT_ENTRIES, 5)
})

test('parseSubagentRunName and matchLiveWorkflowSubagents match mintSubagentName nonce format and exclude stale history', () => {
  const parsedA0 = parseSubagentRunName('w2-a3f9-sow-scope-auditor-a0')
  assert.deepEqual(parsedA0, { seq: 2, nonce: 'a3f9', roleSlug: 'sow-scope-auditor', attempt: 0 })

  const parsedA1 = parseSubagentRunName('w3-0f1c-trade-subpkg-aud-a1')
  assert.deepEqual(parsedA1, { seq: 3, nonce: '0f1c', roleSlug: 'trade-subpkg-aud', attempt: 1 })

  assert.equal(parseSubagentRunName('lead'), null)
  assert.equal(parseSubagentRunName('random-agent-name'), null)
  assert.equal(parseSubagentRunName('w1-ZZZZ-role-a0'), null)

  const matched = matchLiveWorkflowSubagents(
    [
      { stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor' },
      { stepId: 'delivery-payment-review', roleId: 'delivery-payment-reviewer' },
    ],
    [
      // Historical run BEFORE this tool call started — must be ignored!
      { name: 'w1-1111-sow-scope-auditor-a0', state: 'completed', createdAt: 1000 },
      // Current run attempt 0 (superseded by attempt 1)
      { name: 'w2-2222-sow-scope-auditor-a0', state: 'completed', createdAt: 2000 },
      // Current run attempt 1 (retrying!)
      { name: 'w3-3333-sow-scope-auditor-a1', state: 'running', createdAt: 2500 },
      // Current run truncated slug match for delivery-payment-reviewer (w4-4444- = 8, -a0 = 3, room = 21)
      { name: 'w4-4444-delivery-payment-revi-a0', state: 'completed', createdAt: 2100 },
    ],
    2000,
  )
  assert.equal(matched['sow-scope-audit']?.phase, 'retrying')
  assert.equal(matched['sow-scope-audit']?.attempt, 1)
  assert.equal(matched['delivery-payment-review']?.phase, 'completed')
  assert.equal(matched['delivery-payment-review']?.attempt, 0)
})

test('normalizeWorkflowAuditMeta supports both v1 legacy and v2 full audit cards, and foldDealsAuditEvent keeps bounded latest 5', () => {
  const v1 = {
    schemaVersion: 1,
    kind: 'workflow-audit',
    workflowId: 'wf-trade-compliance-cashflow-audit',
    title: '贸易资质返点采证与账期风险复核',
    mode: 'live',
    status: 'degraded',
    verdict: '待核实',
    asOf: '2026-12-24',
    quarter: '2026Q4',
    ledgerSignature: '0123456789abcdef',
    dataDir: '/demo',
    evidenceRouteCompatible: true,
    headline: '已完成 3 步核查',
    humanApprovalNeeded: false,
    roles: [
      { stepId: 'evidence-collect', roleId: 'trade-evidence-collector', titleZh: '资质与返点采证', kind: 'llm-subagent', wave: 0, status: 'degraded', attempts: 1 },
    ],
    gateSummary: { total: 4, passed: 3, retried: 0, downgraded: 1, escalated: 0, blocked: 0 },
    evidenceChips: [],
  }
  assert.equal(isWorkflowAuditMetaV1(v1), true)
  assert.equal(isWorkflowAuditMetaV2(v1), false)
  const normV1 = normalizeWorkflowAuditMeta(v1)
  assert.ok(normV1)
  assert.equal(normV1.workflowId, 'wf-trade-compliance-cashflow-audit')
  assert.equal(normV1.steps.length, 1)
  assert.equal(normV1.steps[0].stepId, 'evidence-collect')
  assert.equal(normV1.gateSummary.downgraded, 1)

  const v2 = {
    ...v1,
    schemaVersion: 2,
    callId: 'call-1',
    archetypeId: 'trade-epc',
    dealId: 'DEAL-EPC-204',
    dealTitle: '华南智慧港口硬件集成',
    customer: '华南港务',
    steps: [
      {
        stepId: 'evidence-collect',
        roleId: 'trade-evidence-collector',
        titleZh: '资质与返点采证',
        titleEn: 'Authorization & rebate evidence',
        kind: 'llm-subagent',
        wave: 0,
        status: 'degraded',
        attempts: 2,
        allowedEvidenceScopes: ['原始资料/', '报价/'],
        checks: [
          {
            checkId: 'epc-ev-exit-rebate-verified',
            phase: 'exit',
            labelZh: '返点锁约声明必须具备原文核验',
            labelEn: 'Rebate lock requires verified excerpt',
            lockLevel: 'invariant',
            severity: 'blocker',
            passed: false,
            action: 'downgrade-unverified',
            detail: '未见返点函原文',
          },
        ],
        retryStory: {
          firstAttemptIssueZh: '初审未附原文页码',
          firstAttemptIssueEn: 'First pass lacked verbatim locator',
          retriedNoteZh: '重查确认仍无盖章返点函，按未锁处理',
          retriedNoteEn: 'Retry confirmed no stamped rebate letter',
          finalAction: 'downgrade-unverified',
        },
      },
    ],
    gateSummary: {
      total: 4, passed: 3, retried: 1, downgraded: 1, escalated: 0, blocked: 0,
      invariantTotal: 3, policyTotal: 1,
    },
    auditDelta: {
      preVerdict: '能接',
      postVerdict: '不能接',
      preNetProfitCents: '88780000',
      postNetProfitCents: '59630000',
      preventedOverstatementCents: '29150000',
      primaryUnit: 'bps',
      prePrimaryValue: '1020',
      postPrimaryValue: '685',
      flippedLocks: ['tradeEpc.rebateLocked'],
    },
    clarifyQuestions: [],
  }
  assert.equal(isWorkflowAuditMetaV2(v2), true)
  const normV2 = normalizeWorkflowAuditMeta(v2)
  assert.ok(normV2)
  assert.equal(normV2.auditDelta?.preventedOverstatementCents, '29150000')
  assert.equal(normV2.steps[0].checks[0].lockLevel, 'invariant')

  // Fold bounded max 5 entries, ignoring errors & unrelated tool results
  let state = INITIAL_DEALS_AUDIT
  state = foldDealsAuditEvent(state, { type: 'tool/result', data: { isError: true, meta: v2 } })
  assert.equal(state.entries.length, 0)
  state = foldDealsAuditEvent(state, { type: 'tool/result', data: { meta: { kind: 'deal-canvas' } } })
  assert.equal(state.entries.length, 0)
  for (let i = 1; i <= 7; i += 1) {
    state = foldDealsAuditEvent(state, {
      type: 'tool/result',
      data: {
        toolCallId: `call-${i}`,
        meta: { ...v2, callId: `call-${i}`, dealId: `DEAL-${i}` },
      },
    })
  }
  assert.equal(state.entries.length, 5)
  assert.equal(state.latestCallId, 'call-7')
  assert.equal(state.entries[0].callId, 'call-7')
  assert.equal(state.entries[4].callId, 'call-3')
  // Round-trip through zero-dep schemas
  assert.equal(dealsAuditStateSchema.parse(state).entries.length, 5)
  assert.equal(dealsAuditViewSchema.parse(state).latestCallId, 'call-7')
})

test('Wave 5 review P1-6: matchLiveWorkflowSubagents fails closed without callStartedAtMs/createdAt and honors expectedNonce', () => {
  const steps = [{ stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor' }]
  const catalog = [
    { name: 'w1-aaaa-sow-scope-auditor-a0', state: 'running', createdAt: 5000 },
    { name: 'w2-bbbb-sow-scope-auditor-a0', state: 'running' }, // missing createdAt
    { name: 'w3-cccc-sow-scope-auditor-a0', state: 'running', createdAt: 'not-a-date' }, // invalid createdAt
  ]
  // Without callStartedAtMs, must fail closed (all waiting)
  const noStart = matchLiveWorkflowSubagents(steps, catalog, null)
  assert.equal(noStart['sow-scope-audit']?.phase, 'waiting')

  // With callStartedAtMs, entries missing/invalid createdAt are ignored
  const withStart = matchLiveWorkflowSubagents(steps, [catalog[1], catalog[2]], 2000)
  assert.equal(withStart['sow-scope-audit']?.phase, 'waiting')

  // With expectedNonce, only matching nonce lights up
  const wrongNonce = (matchLiveWorkflowSubagents as (
    s: typeof steps,
    c: typeof catalog,
    t: number | null,
    nonce?: string | null,
  ) => ReturnType<typeof matchLiveWorkflowSubagents>)(steps, catalog, 2000, 'dddd')
  assert.equal(wrongNonce['sow-scope-audit']?.phase, 'waiting')

  const rightNonce = (matchLiveWorkflowSubagents as (
    s: typeof steps,
    c: typeof catalog,
    t: number | null,
    nonce?: string | null,
  ) => ReturnType<typeof matchLiveWorkflowSubagents>)(steps, catalog, 2000, 'aaaa')
  assert.equal(rightNonce['sow-scope-audit']?.phase, 'running')
})

test('BUG-368: catalog entries without an explicit state stay waiting (fail-closed)', () => {
  const steps = [{ stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor' }]
  // Real DSH 0.3.0-rc.4 subagentCatalog entries have no state/status field.
  const noState = matchLiveWorkflowSubagents(
    steps,
    [{ name: 'w1-aaaa-sow-scope-auditor-a0', createdAt: 5000 }],
    2000,
  )
  assert.equal(noState['sow-scope-audit']?.phase, 'waiting', 'missing explicit state must not light up as running')
  assert.equal(noState['sow-scope-audit']?.attempt, 0)

  const explicit = matchLiveWorkflowSubagents(
    steps,
    [{ name: 'w1-aaaa-sow-scope-auditor-a0', state: 'running', createdAt: 5000 }],
    2000,
  )
  assert.equal(explicit['sow-scope-audit']?.phase, 'running', 'an explicit state plus timestamp still lights up')
  const retry = matchLiveWorkflowSubagents(
    steps,
    [{ name: 'w2-bbbb-sow-scope-auditor-a1', status: 'running', createdAt: 5000 }],
    2000,
  )
  assert.equal(retry['sow-scope-audit']?.phase, 'retrying')
})
