/**
 * Browser-safe zero-dependency Workflow Audit v2 Wire Contract, v1->v2
 * normalizer, `dealsAudit` Session Projection (`wire: { summary: false }`),
 * and live `mintSubagentName()` matching helpers.
 *
 * Strictly zero `node:*` imports, zero external packages (no zod), zero explicit `any`.
 */
import { utf8ByteLength } from './deal-finance-core.ts'
import { verdictToCode, type VerdictCode } from './i18n-codes.ts'

export const WORKFLOW_AUDIT_V2_SCHEMA_VERSION = 2
export const MAX_AUDIT_ENTRIES = 5
export const MAX_WORKFLOW_AUDIT_META_BYTES = 16_384

export type WorkflowAuditStatus =
  | 'completed'
  | 'dry-run'
  | 'clarified'
  | 'approval-required'
  | 'degraded'
  | 'escalated'
  | 'blocked'
  | 'aborted'
  | 'error'

export interface AuditCheckItem {
  readonly checkId: string
  readonly phase: 'entry' | 'exit'
  readonly labelZh: string
  readonly labelEn: string
  readonly lockLevel: 'invariant' | 'policy'
  readonly severity: 'blocker' | 'warn'
  readonly passed: boolean
  readonly action: string
  readonly detail?: string
}

export interface AuditRetryStory {
  readonly firstAttemptIssueZh: string
  readonly firstAttemptIssueEn: string
  readonly retriedNoteZh: string
  readonly retriedNoteEn: string
  readonly finalAction: string
}

export interface AuditStepRecord {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly status: string
  readonly attempts: number
  readonly skipReasonZh?: string
  readonly skipReasonEn?: string
  readonly allowedEvidenceScopes: readonly string[]
  readonly checks: readonly AuditCheckItem[]
  readonly retryStory?: AuditRetryStory
}

export interface AuditEvidenceChip {
  readonly evidenceId: string
  readonly kind: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
}

export interface AuditGateSummary {
  readonly total: number
  readonly passed: number
  readonly retried: number
  readonly downgraded: number
  readonly escalated: number
  readonly blocked: number
  readonly invariantTotal: number
  readonly policyTotal: number
}

export interface AuditDeltaSummary {
  readonly preVerdict: string
  readonly postVerdict: string
  readonly preNetProfitCents: string
  readonly postNetProfitCents: string
  readonly preventedOverstatementCents: string
  readonly primaryUnit: 'bps' | 'tenths-month'
  readonly prePrimaryValue: string | null
  readonly postPrimaryValue: string | null
  readonly flippedLocks: readonly string[]
}

export interface WorkflowAuditClarifyQuestion {
  readonly id: string
  readonly header: string
  readonly question: string
  readonly fieldPath: string
}

export interface NormalizedWorkflowAuditMeta {
  readonly schemaVersion: 1 | 2
  readonly kind: 'workflow-audit'
  readonly callId: string
  readonly workflowId: string
  readonly title: string
  readonly mode: string
  readonly status: string
  readonly verdict: string
  readonly verdictCode: VerdictCode
  readonly archetypeId?: string
  readonly dealId?: string
  readonly dealTitle?: string
  readonly customer?: string
  readonly asOf: string
  readonly quarter: string
  readonly ledgerSignature: string
  readonly dataDir: string
  readonly evidenceRouteCompatible: boolean
  readonly headline: string
  readonly humanApprovalNeeded: boolean
  readonly humanApprovalPrompt?: string
  /** Failure reason for an aborted/blocked audit run (BUG-400). */
  readonly error?: string
  readonly steps: readonly AuditStepRecord[]
  readonly gateSummary: AuditGateSummary
  readonly auditDelta?: AuditDeltaSummary
  readonly clarifyQuestions: readonly WorkflowAuditClarifyQuestion[]
  readonly evidenceChips: readonly AuditEvidenceChip[]
}

export interface DealsAuditState {
  readonly entries: readonly NormalizedWorkflowAuditMeta[]
  readonly latestCallId: string | null
}

export const INITIAL_DEALS_AUDIT: DealsAuditState = Object.freeze({
  entries: Object.freeze([]),
  latestCallId: null,
})

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw)
}

function asString(raw: unknown, fallback = ''): string {
  return typeof raw === 'string' ? raw : fallback
}

function asSafeNonNegInt(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const item of raw) {
    if (typeof item === 'string' && item !== '') out.push(item)
  }
  return out
}

export function isWorkflowAuditMetaV1(raw: unknown): raw is Record<string, unknown> {
  if (!isRecord(raw)) return false
  return raw.schemaVersion === 1
    && raw.kind === 'workflow-audit'
    && typeof raw.workflowId === 'string'
}

export function isWorkflowAuditMetaV2(raw: unknown): raw is Record<string, unknown> {
  if (!isRecord(raw)) return false
  return raw.schemaVersion === WORKFLOW_AUDIT_V2_SCHEMA_VERSION
    && raw.kind === 'workflow-audit'
    && typeof raw.workflowId === 'string'
    && Array.isArray(raw.steps)
}

function parseGateSummary(raw: unknown, steps: readonly AuditStepRecord[]): AuditGateSummary {
  const g = isRecord(raw) ? raw : {}
  let invariantFromSteps = 0
  let policyFromSteps = 0
  for (const s of steps) {
    for (const c of s.checks) {
      if (c.lockLevel === 'invariant') invariantFromSteps += 1
      else policyFromSteps += 1
    }
  }
  return {
    total: asSafeNonNegInt(g.total),
    passed: asSafeNonNegInt(g.passed),
    retried: asSafeNonNegInt(g.retried),
    downgraded: asSafeNonNegInt(g.downgraded),
    escalated: asSafeNonNegInt(g.escalated),
    blocked: asSafeNonNegInt(g.blocked),
    invariantTotal: g.invariantTotal !== undefined ? asSafeNonNegInt(g.invariantTotal) : invariantFromSteps,
    policyTotal: g.policyTotal !== undefined ? asSafeNonNegInt(g.policyTotal) : policyFromSteps,
  }
}

function parseEvidenceChips(raw: unknown): AuditEvidenceChip[] {
  if (!Array.isArray(raw)) return []
  const out: AuditEvidenceChip[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    out.push({
      evidenceId: asString(item.evidenceId),
      kind: asString(item.kind, 'document'),
      file: asString(item.file),
      locator: asString(item.locator),
      excerpt: asString(item.excerpt),
      verified: item.verified === true,
    })
  }
  return out
}

function parseAuditDelta(raw: unknown): AuditDeltaSummary | undefined {
  if (!isRecord(raw)) return undefined
  if (typeof raw.preNetProfitCents !== 'string' || typeof raw.postNetProfitCents !== 'string') return undefined
  const flippedLocks = asStringArray(raw.flippedLocks)
  if (flippedLocks.length === 0) return undefined
  return {
    preVerdict: asString(raw.preVerdict, '待核实'),
    postVerdict: asString(raw.postVerdict, '待核实'),
    preNetProfitCents: raw.preNetProfitCents,
    postNetProfitCents: raw.postNetProfitCents,
    preventedOverstatementCents: asString(raw.preventedOverstatementCents, '0'),
    primaryUnit: raw.primaryUnit === 'tenths-month' ? 'tenths-month' : 'bps',
    prePrimaryValue: typeof raw.prePrimaryValue === 'string' ? raw.prePrimaryValue : null,
    postPrimaryValue: typeof raw.postPrimaryValue === 'string' ? raw.postPrimaryValue : null,
    flippedLocks,
  }
}

function parseChecks(raw: unknown): AuditCheckItem[] {
  if (!Array.isArray(raw)) return []
  const out: AuditCheckItem[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    out.push({
      checkId: asString(item.checkId),
      phase: item.phase === 'entry' ? 'entry' : 'exit',
      labelZh: asString(item.labelZh),
      labelEn: asString(item.labelEn),
      lockLevel: item.lockLevel === 'policy' ? 'policy' : 'invariant',
      severity: item.severity === 'warn' ? 'warn' : 'blocker',
      passed: item.passed === true,
      action: asString(item.action, 'pass'),
      ...(typeof item.detail === 'string' && item.detail !== '' ? { detail: item.detail } : {}),
    })
  }
  return out
}

function parseRetryStory(raw: unknown): AuditRetryStory | undefined {
  if (!isRecord(raw)) return undefined
  const firstZh = asString(raw.firstAttemptIssueZh)
  const retriedZh = asString(raw.retriedNoteZh)
  if (!firstZh && !retriedZh) return undefined
  return {
    firstAttemptIssueZh: firstZh,
    firstAttemptIssueEn: asString(raw.firstAttemptIssueEn, firstZh),
    retriedNoteZh: retriedZh,
    retriedNoteEn: asString(raw.retriedNoteEn, retriedZh),
    finalAction: asString(raw.finalAction, 'pass'),
  }
}

function parseClarifyQuestions(raw: unknown): WorkflowAuditClarifyQuestion[] {
  if (!Array.isArray(raw)) return []
  const out: WorkflowAuditClarifyQuestion[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const question = asString(item.question)
    if (!question) continue
    out.push({
      id: asString(item.id, `q-${out.length + 1}`),
      header: asString(item.header),
      question,
      fieldPath: asString(item.fieldPath),
    })
  }
  return out
}

/**
 * Normalize either a legacy `schemaVersion: 1` or current `schemaVersion: 2`
 * `workflow-audit` meta record into a single unified client view model.
 */
export function normalizeWorkflowAuditMeta(raw: unknown): NormalizedWorkflowAuditMeta | null {
  if (!isWorkflowAuditMetaV1(raw) && !isWorkflowAuditMetaV2(raw)) return null
  const isV2 = raw.schemaVersion === WORKFLOW_AUDIT_V2_SCHEMA_VERSION
  const rawSteps = isV2 && Array.isArray(raw.steps)
    ? raw.steps
    : (Array.isArray(raw.roles) ? raw.roles : [])

  const steps: AuditStepRecord[] = []
  for (const item of rawSteps) {
    if (!isRecord(item)) continue
    const titleZh = asString(item.titleZh, asString(item.stepId))
    const retryStory = parseRetryStory(item.retryStory)
    steps.push({
      stepId: asString(item.stepId),
      roleId: asString(item.roleId),
      titleZh,
      titleEn: asString(item.titleEn, titleZh),
      kind: item.kind === 'host-deterministic' ? 'host-deterministic' : 'llm-subagent',
      wave: asSafeNonNegInt(item.wave),
      status: asString(item.status, 'completed'),
      attempts: asSafeNonNegInt(item.attempts),
      ...(typeof item.skipReasonZh === 'string' && item.skipReasonZh !== '' ? { skipReasonZh: item.skipReasonZh } : {}),
      ...(typeof item.skipReasonEn === 'string' && item.skipReasonEn !== '' ? { skipReasonEn: item.skipReasonEn } : {}),
      allowedEvidenceScopes: asStringArray(item.allowedEvidenceScopes),
      checks: parseChecks(item.checks),
      ...(retryStory ? { retryStory } : {}),
    })
  }

  const auditDelta = parseAuditDelta(raw.auditDelta)
  const verdict = asString(raw.verdict, '待核实')
  const verdictCode: VerdictCode = typeof raw.verdictCode === 'string'
    ? verdictToCode(raw.verdictCode)
    : verdictToCode(verdict)
  return {
    schemaVersion: isV2 ? 2 : 1,
    kind: 'workflow-audit',
    callId: asString(raw.callId),
    workflowId: asString(raw.workflowId),
    title: asString(raw.title),
    mode: asString(raw.mode, 'dry-run'),
    status: asString(raw.status, 'completed'),
    verdict,
    verdictCode,
    ...(typeof raw.archetypeId === 'string' && raw.archetypeId !== '' ? { archetypeId: raw.archetypeId } : {}),
    ...(typeof raw.dealId === 'string' && raw.dealId !== '' ? { dealId: raw.dealId } : {}),
    ...(typeof raw.dealTitle === 'string' && raw.dealTitle !== '' ? { dealTitle: raw.dealTitle } : {}),
    ...(typeof raw.customer === 'string' && raw.customer !== '' ? { customer: raw.customer } : {}),
    asOf: asString(raw.asOf),
    quarter: asString(raw.quarter),
    ledgerSignature: asString(raw.ledgerSignature),
    dataDir: asString(raw.dataDir),
    evidenceRouteCompatible: raw.evidenceRouteCompatible === true,
    headline: asString(raw.headline),
    humanApprovalNeeded: raw.humanApprovalNeeded === true,
    ...(typeof raw.humanApprovalPrompt === 'string' && raw.humanApprovalPrompt !== ''
      ? { humanApprovalPrompt: raw.humanApprovalPrompt }
      : {}),
    ...(typeof raw.error === 'string' && raw.error !== '' ? { error: raw.error } : {}),
    steps,
    gateSummary: parseGateSummary(raw.gateSummary, steps),
    ...(auditDelta ? { auditDelta } : {}),
    clarifyQuestions: parseClarifyQuestions(raw.clarifyQuestions),
    evidenceChips: parseEvidenceChips(raw.evidenceChips),
  }
}

export function parseDealsAuditState(raw: unknown): DealsAuditState {
  if (!isRecord(raw)) {
    throw new Error('dealsAudit state must be an object')
  }
  if (!Array.isArray(raw.entries)) {
    throw new Error('dealsAudit.entries must be an array')
  }
  const entries: NormalizedWorkflowAuditMeta[] = []
  for (const item of raw.entries) {
    if (entries.length >= MAX_AUDIT_ENTRIES) break
    const normalized = normalizeWorkflowAuditMeta(item)
    if (normalized) entries.push(normalized)
  }
  const latestCallId = typeof raw.latestCallId === 'string' && raw.latestCallId !== ''
    ? raw.latestCallId
    : (entries[0]?.callId || null)
  return { entries, latestCallId }
}

export const dealsAuditStateSchema = {
  parse: parseDealsAuditState,
}

export const dealsAuditViewSchema = {
  parse: parseDealsAuditState,
}

export function foldDealsAuditEvent(state: DealsAuditState, event: unknown): DealsAuditState {
  if (!isRecord(event) || event.type !== 'tool/result') return state
  const data = isRecord(event.data) ? event.data : null
  if (!data || data.isError === true) return state
  const msg = isRecord(data.message) ? data.message : null
  if (msg && msg.isError === true) return state

  const normalized = normalizeWorkflowAuditMeta(data.meta)
  if (!normalized) return state

  const msgSource = msg && isRecord(msg.source) ? msg.source : null
  const dataSource = isRecord(data.source) ? data.source : null
  const eventCallId = asString(msg?.toolCallId)
    || asString(msgSource?.callId)
    || asString(data.toolCallId)
    || asString(dataSource?.callId)
    || normalized.callId
    || `${normalized.workflowId}-${state.entries.length + 1}`

  const entry: NormalizedWorkflowAuditMeta = normalized.callId === eventCallId
    ? normalized
    : { ...normalized, callId: eventCallId }

  const filtered = state.entries.filter((item) => item.callId !== entry.callId)
  const nextEntries = [entry, ...filtered].slice(0, MAX_AUDIT_ENTRIES)
  return {
    entries: nextEntries,
    latestCallId: entry.callId,
  }
}

export interface ParsedSubagentRunName {
  readonly seq: number
  readonly nonce: string
  readonly roleSlug: string
  readonly attempt: number
}

const MINTED_SUBAGENT_RE = /^w(\d+)-([0-9a-f]{4})-([a-z0-9-]+)-a(\d+)$/

/**
 * Match the exact `mintSubagentName()` format emitted by `workflow/runner.ts`:
 * `w<seq>-<4hex>-<truncatedRoleSlug>-a<attempt>` (max 32 chars).
 */
export function parseSubagentRunName(rawName: unknown): ParsedSubagentRunName | null {
  if (typeof rawName !== 'string') return null
  const m = MINTED_SUBAGENT_RE.exec(rawName.trim())
  if (!m) return null
  const seq = Number(m[1])
  const attempt = Number(m[4])
  if (!Number.isSafeInteger(seq) || !Number.isSafeInteger(attempt)) return null
  return {
    seq,
    nonce: m[2],
    roleSlug: m[3],
    attempt,
  }
}

export interface SubagentCatalogEntryLike {
  readonly name?: string
  readonly state?: string
  readonly status?: string
  readonly createdAt?: number | string
  readonly updatedAt?: number | string
}

export interface LiveStepMatch {
  readonly stepId: string
  readonly phase: 'waiting' | 'running' | 'retrying' | 'completed' | 'failed'
  readonly attempt: number
  readonly subagentName?: string
}

function normalizeRoleSlug(roleId: string): string {
  return roleId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'role'
}

function toTimestampMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Date.parse(raw)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/**
 * Match subagent catalog records to planned workflow steps.
 *
 * DSH `0.3.0-rc.4` note: `subagentCatalog` is creation-only (no `state`,
 * `status`, or `updatedAt`). Local `spawn` activations write the catalog even
 * with `delivery: 'caller'` (`startLocal` always calls `establishCatalogChild`);
 * only external-provider caller runs skip it. Because catalog rows carry no
 * live state, this helper reports live status only when an entry carries an
 * explicit status field, and strictly fails closed when `callStartedAtMs` or
 * `entry.createdAt` is missing/invalid (preventing cross-turn history bleed).
 * Optional `expectedNonce` narrows matching to one workflow invocation nonce.
 */
export function matchLiveWorkflowSubagents(
  steps: ReadonlyArray<{ readonly stepId: string; readonly roleId: string }>,
  catalog: readonly SubagentCatalogEntryLike[],
  callStartedAtMs: number | null,
  expectedNonce?: string | null,
): Readonly<Record<string, LiveStepMatch>> {
  const out = new Map<string, LiveStepMatch>()
  const bestByStep = new Map<string, { attempt: number; seq: number; phase: LiveStepMatch['phase']; name: string }>()

  for (const step of steps) {
    out.set(step.stepId, { stepId: step.stepId, phase: 'waiting', attempt: 0 })
  }

  if (callStartedAtMs === null || !Number.isFinite(callStartedAtMs)) {
    return Object.fromEntries(out)
  }
  const nonceFilter = typeof expectedNonce === 'string' && expectedNonce.trim() !== ''
    ? expectedNonce.trim().toLowerCase()
    : null

  for (const entry of catalog) {
    const parsed = parseSubagentRunName(entry.name)
    if (!parsed) continue
    if (nonceFilter !== null && parsed.nonce !== nonceFilter) continue
    const created = toTimestampMs(entry.createdAt)
    if (created === null || created < callStartedAtMs) continue
    const statusRaw = String(entry.state ?? entry.status ?? '').trim().toLowerCase()
    // BUG-368: real DSH 0.3.0-rc.4 catalog rows have no state/status. Without an
    // explicit status this row cannot prove liveness, so it must stay waiting.
    if (statusRaw === '') continue
    const isCompleted = statusRaw === 'completed' || statusRaw === 'done' || statusRaw === 'finished' || statusRaw === 'idle'
    const isFailed = statusRaw === 'failed' || statusRaw === 'error' || statusRaw === 'aborted' || statusRaw === 'cancelled'
    const matchedStep = steps.find((step) => {
      const fullSlug = normalizeRoleSlug(step.roleId)
      const prefix = `w${parsed.seq}-${parsed.nonce}-`
      const suffix = `-a${parsed.attempt}`
      const room = Math.max(1, 32 - prefix.length - suffix.length)
      const expectedTrunc = fullSlug.slice(0, room).replace(/-+$/g, '') || 'r'
      return parsed.roleSlug === expectedTrunc || parsed.roleSlug === fullSlug
    })
    if (!matchedStep) continue
    const phase: LiveStepMatch['phase'] = isCompleted
      ? 'completed'
      : isFailed
        ? 'failed'
        : (parsed.attempt >= 1 ? 'retrying' : 'running')
    const prev = bestByStep.get(matchedStep.stepId)
    if (!prev || parsed.attempt > prev.attempt || (parsed.attempt === prev.attempt && parsed.seq > prev.seq)) {
      bestByStep.set(matchedStep.stepId, {
        attempt: parsed.attempt,
        seq: parsed.seq,
        phase,
        name: String(entry.name ?? ''),
      })
    }
  }

  for (const [stepId, best] of bestByStep.entries()) {
    out.set(stepId, {
      stepId,
      phase: best.phase,
      attempt: best.attempt,
      subagentName: best.name,
    })
  }
  return Object.fromEntries(out)
}

export function measureUtf8Bytes(value: unknown): number {
  return utf8ByteLength(JSON.stringify(value))
}
