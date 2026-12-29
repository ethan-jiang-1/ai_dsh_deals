/**
 * Bounded (<= 16 KiB UTF-8) `WorkflowAuditMetaV2` serializer with 5-level
 * deterministic byte-budget trimming and ledger signature binding.
 */
import { resolve } from 'node:path'
import { quarterOfDate } from '../../dates.ts'
import { computeLedgerSignature } from '../../ledger/workspace.ts'
import { isPlainRecord } from '../../deal-economics-core.ts'
import { sanitizeShortLabel } from '../../policy/values.ts'
import { realpathIfExistsSync } from '../../safe-path.ts'
import { MAX_META_CHIPS, MAX_META_EXCERPT, type VerifiedChip } from './workspace-sources.ts'

export const MAX_WORKFLOW_AUDIT_META_BYTES = 16_384
const MAX_META_ROLES = 6

export function buildWorkflowAuditMeta(
  args: Record<string, unknown> | undefined,
  value: Record<string, unknown>,
  resolvedDataDir: string,
  defaultDataDir: string,
  registryDigest = '',
): Record<string, unknown> {
  const asOf = sanitizeShortLabel(String(value.asOf ?? args?.asOf ?? ''), 32)
  let quarter = ''
  try {
    quarter = asOf ? quarterOfDate(asOf).label : ''
  } catch {
    quarter = ''
  }
  const actual = (p: string) => realpathIfExistsSync(p) ?? resolve(p)
  const evidenceRouteCompatible = actual(resolvedDataDir) === actual(defaultDataDir)
  const rawSteps = Array.isArray(value.steps) ? value.steps : []
  const rawReceipts = Array.isArray(value.gateReceipts) ? value.gateReceipts : []
  const rawChips = Array.isArray(value.evidenceChips) ? value.evidenceChips : []
  const rawQuestions = Array.isArray(value.askUserQuestions) ? value.askUserQuestions : []

  const receiptsByStep = new Map<string, Record<string, unknown>[]>()
  let invariantTotal = 0
  let policyTotal = 0
  for (const r of rawReceipts) {
    if (!isPlainRecord(r)) continue
    const sid = String(r.stepId ?? '')
    const list = receiptsByStep.get(sid) ?? []
    list.push(r)
    receiptsByStep.set(sid, list)
    if (Array.isArray(r.checks)) {
      for (const c of r.checks) {
        if (!isPlainRecord(c)) continue
        if (c.lockLevel === 'policy') policyTotal += 1
        else invariantTotal += 1
      }
    }
  }

  const stepsForMeta = rawSteps.length <= MAX_META_ROLES
    ? rawSteps
    : [...rawSteps.slice(0, MAX_META_ROLES - 1), rawSteps[rawSteps.length - 1]]
  let stepsV2 = stepsForMeta.map((raw) => {
    const s = isPlainRecord(raw) ? raw : {}
    const stepId = sanitizeShortLabel(String(s.stepId ?? ''), 48)
    const stepReceipts = receiptsByStep.get(String(s.stepId ?? '')) ?? []
    const checks: Array<{
      checkId: string
      phase: 'entry' | 'exit'
      labelZh: string
      labelEn: string
      lockLevel: 'invariant' | 'policy'
      severity: 'blocker' | 'warn'
      passed: boolean
      action: string
      detail?: string
    }> = []
    let retryStory: {
      firstAttemptIssueZh: string
      firstAttemptIssueEn: string
      retriedNoteZh: string
      retriedNoteEn: string
      finalAction: string
    } | undefined
    let firstRetryDiff = ''
    let firstRetryCheckLabelsEn: string[] = []
    for (const r of stepReceipts) {
      const phase: 'entry' | 'exit' = r.phase === 'entry' ? 'entry' : 'exit'
      if (r.action === 'retry' && !firstRetryDiff) {
        firstRetryDiff = sanitizeShortLabel(Array.isArray(r.failureDiffs) ? r.failureDiffs.join('；') : '', 140)
        if (Array.isArray(r.checks)) {
          firstRetryCheckLabelsEn = r.checks
            .filter((c): c is Record<string, unknown> => isPlainRecord(c) && c.passed !== true)
            .map((c) => sanitizeShortLabel(String(c.labelEn ?? ''), 80))
            .filter((lbl) => lbl !== '' && !/[\u4e00-\u9fff]/.test(lbl))
            .slice(0, 2)
        }
      }
      if (Array.isArray(r.checks)) {
        for (const c of r.checks) {
          if (!isPlainRecord(c)) continue
          checks.push({
            checkId: sanitizeShortLabel(String(c.checkId ?? ''), 48),
            phase,
            labelZh: sanitizeShortLabel(String(c.labelZh ?? ''), 80),
            labelEn: sanitizeShortLabel(String(c.labelEn ?? c.labelZh ?? ''), 80),
            lockLevel: c.lockLevel === 'policy' ? 'policy' : 'invariant',
            severity: c.severity === 'warn' ? 'warn' : 'blocker',
            passed: c.passed === true,
            action: sanitizeShortLabel(String(c.passed === true ? 'pass' : (c.onFail ?? r.action ?? 'pass')), 28),
            ...(typeof c.detail === 'string' && c.detail.trim() !== ''
              ? { detail: sanitizeShortLabel(c.detail, 120) }
              : {}),
          })
        }
      }
    }
    if (firstRetryDiff) {
      const lastExit = [...stepReceipts].reverse().find((r) => r.phase === 'exit')
      const finalAction = sanitizeShortLabel(String(lastExit?.action ?? s.exitAction ?? 'pass'), 28)
      retryStory = {
        firstAttemptIssueZh: firstRetryDiff,
        firstAttemptIssueEn: firstRetryCheckLabelsEn.length > 0
          ? `Failed verification gate: ${firstRetryCheckLabelsEn.join('; ')}`
          : 'Initial output failed verification gate; retried automatically.',
        retriedNoteZh: finalAction === 'pass' ? '补检重查已通过并附核验依据。' : '重查仍未见合格原件，已按保守底线处理。',
        retriedNoteEn: finalAction === 'pass' ? 'Retry passed with verified proof.' : 'Retry confirmed gap; downgraded conservatively.',
        finalAction,
      }
    }
    const skipRaw = typeof s.skipReason === 'string' ? s.skipReason : ''
    const skipZh = skipRaw === 'disabled-by-override'
      ? '已按公司规程停用本关'
      : skipRaw === 'runWhen-false'
        ? '本单不含该类子包，已自动跳过'
        : ''
    const skipEn = skipRaw === 'disabled-by-override'
      ? 'Disabled by company policy'
      : skipRaw === 'runWhen-false'
        ? 'Not applicable to this deal; skipped'
        : ''
    return {
      stepId,
      roleId: sanitizeShortLabel(String(s.roleId ?? ''), 48),
      titleZh: sanitizeShortLabel(String(s.titleZh ?? ''), 48),
      titleEn: sanitizeShortLabel(String(s.titleEn ?? s.titleZh ?? ''), 48),
      kind: sanitizeShortLabel(String(s.kind ?? 'llm-subagent'), 32),
      wave: typeof s.wave === 'number' && Number.isFinite(s.wave) ? s.wave : 0,
      status: sanitizeShortLabel(String(s.status ?? 'completed'), 32),
      attempts: typeof s.attempts === 'number' && Number.isFinite(s.attempts) ? s.attempts : 0,
      ...(skipZh ? { skipReasonZh: skipZh, skipReasonEn: skipEn } : {}),
      allowedEvidenceScopes: Array.isArray(s.allowedEvidenceScopes)
        ? s.allowedEvidenceScopes.map((x) => sanitizeShortLabel(String(x), 32)).filter(Boolean)
        : [],
      checks,
      ...(retryStory ? { retryStory } : {}),
    }
  })

  const roles = stepsV2.map((s) => ({
    stepId: s.stepId,
    roleId: s.roleId,
    titleZh: s.titleZh,
    kind: s.kind,
    wave: s.wave,
    status: s.status,
    attempts: s.attempts,
  }))

  const gateSummary = {
    total: rawReceipts.length,
    passed: rawReceipts.filter((r) => isPlainRecord(r) && r.action === 'pass').length,
    retried: rawReceipts.filter((r) => isPlainRecord(r) && r.action === 'retry').length,
    downgraded: rawReceipts.filter((r) => isPlainRecord(r) && r.action === 'downgrade-unverified').length,
    escalated: rawReceipts.filter((r) => isPlainRecord(r) && r.action === 'escalate-boss').length,
    blocked: rawReceipts.filter((r) => isPlainRecord(r) && r.action === 'block').length,
    invariantTotal,
    policyTotal,
  }

  let chips: VerifiedChip[] = rawChips.slice(0, MAX_META_CHIPS).filter(isPlainRecord).map((c) => ({
    evidenceId: sanitizeShortLabel(String(c.evidenceId ?? ''), 48),
    kind: sanitizeShortLabel(String(c.kind ?? 'document'), 24),
    file: sanitizeShortLabel(String(c.file ?? ''), 160),
    locator: sanitizeShortLabel(String(c.locator ?? ''), 48),
    excerpt: sanitizeShortLabel(String(c.excerpt ?? ''), MAX_META_EXCERPT),
    verified: c.verified === true,
  }))
  const clarifyQuestions = rawQuestions.slice(0, 6).filter(isPlainRecord).map((q, idx) => ({
    id: sanitizeShortLabel(String(q.id ?? `q-${idx + 1}`), 48),
    header: sanitizeShortLabel(String(q.header ?? ''), 48),
    question: sanitizeShortLabel(String(q.question ?? ''), 160),
    fieldPath: sanitizeShortLabel(String(q.fieldPath ?? ''), 80),
  }))
  let headlineText = sanitizeShortLabel(String(value.headline ?? ''), 160)
  let safeDataDir = sanitizeShortLabel(String(resolvedDataDir), 256)
  const rawDealInput = isPlainRecord(args?.dealInput) ? args.dealInput : null
  const archetypeId = sanitizeShortLabel(String(value.archetypeId ?? rawDealInput?.archetypeId ?? ''), 32)
  const dealId = sanitizeShortLabel(String(value.dealId ?? rawDealInput?.dealId ?? ''), 64)
  const dealTitle = sanitizeShortLabel(String(value.dealTitle ?? rawDealInput?.title ?? ''), 96)
  const customer = sanitizeShortLabel(String(value.customer ?? rawDealInput?.customer ?? ''), 64)
  const humanApprovalPrompt = typeof value.humanApprovalPrompt === 'string'
    ? sanitizeShortLabel(value.humanApprovalPrompt, 160)
    : ''
  const safeSignedIntStr = (raw: unknown, maxDigits: number): string | null => {
    if (typeof raw !== 'string') return null
    const trimmed = raw.trim()
    return new RegExp(`^-?\\d{1,${maxDigits}}$`).test(trimmed) ? trimmed : null
  }
  const cleanFlippedLocks = isPlainRecord(value.auditDelta) && Array.isArray(value.auditDelta.flippedLocks)
    ? value.auditDelta.flippedLocks.map((f) => sanitizeShortLabel(String(f), 80)).filter(Boolean).slice(0, 8)
    : []
  const auditDelta = isPlainRecord(value.auditDelta) && cleanFlippedLocks.length > 0
    ? {
      preVerdict: sanitizeShortLabel(String(value.auditDelta.preVerdict ?? '待核实'), 24),
      postVerdict: sanitizeShortLabel(String(value.auditDelta.postVerdict ?? '待核实'), 24),
      preNetProfitCents: safeSignedIntStr(value.auditDelta.preNetProfitCents, 32) ?? '0',
      postNetProfitCents: safeSignedIntStr(value.auditDelta.postNetProfitCents, 32) ?? '0',
      preventedOverstatementCents: safeSignedIntStr(value.auditDelta.preventedOverstatementCents, 32) ?? '0',
      primaryUnit: value.auditDelta.primaryUnit === 'tenths-month' ? 'tenths-month' : 'bps',
      prePrimaryValue: safeSignedIntStr(value.auditDelta.prePrimaryValue, 20),
      postPrimaryValue: safeSignedIntStr(value.auditDelta.postPrimaryValue, 20),
      flippedLocks: cleanFlippedLocks,
    }
    : undefined

  const buildPayload = (
    chipList: VerifiedChip[],
    stepList: typeof stepsV2,
    roleList: typeof roles,
  ) => ({
    schemaVersion: 2,
    kind: 'workflow-audit',
    workflowId: sanitizeShortLabel(String(value.workflowId ?? args?.workflowId ?? ''), 64),
    title: sanitizeShortLabel(String(value.title ?? ''), 80),
    mode: sanitizeShortLabel(String(value.mode ?? args?.mode ?? 'dry-run'), 24),
    status: sanitizeShortLabel(String(value.status ?? 'error'), 32),
    verdict: sanitizeShortLabel(String(value.verdict ?? '待核实'), 24),
    ...(archetypeId ? { archetypeId } : {}),
    ...(dealId ? { dealId } : {}),
    ...(dealTitle ? { dealTitle } : {}),
    ...(customer ? { customer } : {}),
    asOf,
    quarter,
    ledgerSignature: computeLedgerSignature(resolvedDataDir, {
      asOf,
      quarter,
      ...(registryDigest ? { registryDigest } : {}),
    }),
    dataDir: safeDataDir,
    evidenceRouteCompatible,
    headline: headlineText,
    humanApprovalNeeded: value.humanApprovalNeeded === true,
    ...(humanApprovalPrompt ? { humanApprovalPrompt } : {}),
    roles: roleList,
    steps: stepList,
    gateSummary,
    ...(auditDelta ? { auditDelta } : {}),
    clarifyQuestions,
    evidenceChips: chipList,
  })

  // 5-level deterministic byte-budget trimming to guarantee <= 16 KiB UTF-8
  let meta = buildPayload(chips, stepsV2, roles)
  if (Buffer.byteLength(JSON.stringify(meta), 'utf8') > MAX_WORKFLOW_AUDIT_META_BYTES) {
    stepsV2 = stepsV2.map((s) => ({ ...s, checks: s.checks.map(({ detail: _d, ...rest }) => rest) }))
    meta = buildPayload(chips, stepsV2, roles)
  }
  if (Buffer.byteLength(JSON.stringify(meta), 'utf8') > MAX_WORKFLOW_AUDIT_META_BYTES) {
    stepsV2 = stepsV2.map(({ retryStory: _r, ...rest }) => rest)
    meta = buildPayload(chips, stepsV2, roles)
  }
  while (Buffer.byteLength(JSON.stringify(meta), 'utf8') > MAX_WORKFLOW_AUDIT_META_BYTES && chips.length > 0) {
    chips = chips.slice(0, chips.length - 1)
    meta = buildPayload(chips, stepsV2, roles)
  }
  while (Buffer.byteLength(JSON.stringify(meta), 'utf8') > MAX_WORKFLOW_AUDIT_META_BYTES && stepsV2.length > 0) {
    stepsV2 = stepsV2.slice(0, stepsV2.length - 1)
    meta = buildPayload(chips, stepsV2, roles.slice(0, stepsV2.length))
  }
  if (Buffer.byteLength(JSON.stringify(meta), 'utf8') > MAX_WORKFLOW_AUDIT_META_BYTES) {
    headlineText = ''
    safeDataDir = ''
    meta = buildPayload([], [], [])
  }
  return meta
}
