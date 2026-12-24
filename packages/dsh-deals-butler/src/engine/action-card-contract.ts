/**
 * Zero-dependency, browser-safe contract for 生意管家's native DSH action cards
 * (`dsh-action-cards` + `dsh-client-ui-action-cards`).
 *
 * Strictly zero `node:*` imports, zero `zod` import (uses duck-typed
 * `safeParse`), zero explicit `any`.
 */
import { DEAL_ARCHETYPE_IDS, type DealArchetypeId } from './deal-economics-core.ts'

export const DEALS_ACTION_CARD_ACTION = 'deals_review_action'

export const DEALS_ACTION_CARD_VERBS = Object.freeze({
  ackChecklist: 'ack_checklist',
  confirmReminder: 'confirm_reminder',
} as const)

export type DealsActionCardVerb = typeof DEALS_ACTION_CARD_VERBS[keyof typeof DEALS_ACTION_CARD_VERBS]

export interface CollectMissingEvidenceDetails {
  readonly kind: 'collect-missing-evidence'
  readonly archetypeId: DealArchetypeId
  readonly dealTitle?: string
  readonly missingItems: readonly string[]
  readonly ownerHint?: string
}

export interface ConfirmScheduleTemplateDetails {
  readonly kind: 'confirm-schedule-template'
  readonly archetypeId: DealArchetypeId
  readonly dealTitle?: string
  readonly workflowId: string
  readonly scheduleLabel: string
  readonly cadenceSummary: string
  readonly rrule?: string
}

export type DealsActionCardDetails =
  | CollectMissingEvidenceDetails
  | ConfirmScheduleTemplateDetails

export type SafeParseResult<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: string }

const MAX_PAYLOAD_BYTES = 8192
const MAX_KEYS = 16
const MAX_MISSING_ITEMS = 10
const MAX_SHORT_TEXT = 120
const MAX_TITLE_TEXT = 100
const SAFE_WORKFLOW_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const SAFE_RRULE_RE = /^[A-Za-z0-9=;,:_-]{1,120}$/
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const EVIDENCE_ALLOWED_KEYS = new Set(['kind', 'archetypeId', 'dealTitle', 'missingItems', 'ownerHint'])
const REMINDER_ALLOWED_KEYS = new Set(['kind', 'archetypeId', 'dealTitle', 'workflowId', 'scheduleLabel', 'cadenceSummary', 'rrule'])
const ARCHETYPE_ID_SET: ReadonlySet<string> = new Set(DEAL_ARCHETYPE_IDS)

function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code <= 0x7f) bytes += 1
    else if (code <= 0x7ff) bytes += 2
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4
      i += 1
    } else bytes += 3
  }
  return bytes
}

function isPlainSafeObject(raw: unknown): raw is Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return false
  const proto = Object.getPrototypeOf(raw)
  if (proto !== Object.prototype && proto !== null) return false
  return true
}

function hasForbiddenOwnKey(obj: Record<string, unknown>): boolean {
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true
  }
  return false
}

function readBoundedString(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.length > maxLen) return null
  // Reject ASCII control chars and Unicode BiDi override/isolate controls.
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return null
    if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)) return null
  }
  return trimmed
}

function safeParseDetails(raw: unknown): SafeParseResult<DealsActionCardDetails> {
  if (!isPlainSafeObject(raw)) {
    return { success: false, error: 'details must be a plain object' }
  }
  if (hasForbiddenOwnKey(raw)) {
    return { success: false, error: 'details contains forbidden key' }
  }
  const keys = Object.keys(raw)
  if (keys.length === 0 || keys.length > MAX_KEYS) {
    return { success: false, error: 'details key count out of range' }
  }
  let serialized = ''
  try {
    serialized = JSON.stringify(raw)
  } catch {
    return { success: false, error: 'details is not JSON-serializable' }
  }
  if (utf8ByteLength(serialized) > MAX_PAYLOAD_BYTES) {
    return { success: false, error: 'details exceeds maximum payload size' }
  }

  const kind = raw.kind
  const archRaw = raw.archetypeId
  if (typeof archRaw !== 'string' || !ARCHETYPE_ID_SET.has(archRaw)) {
    return { success: false, error: 'invalid archetypeId' }
  }
  const archetypeId = archRaw as DealArchetypeId

  let dealTitle: string | undefined
  if (raw.dealTitle !== undefined) {
    const parsedTitle = readBoundedString(raw.dealTitle, MAX_TITLE_TEXT)
    if (parsedTitle === null) return { success: false, error: 'invalid dealTitle' }
    dealTitle = parsedTitle
  }

  if (kind === 'collect-missing-evidence') {
    for (const key of keys) {
      if (!EVIDENCE_ALLOWED_KEYS.has(key)) {
        return { success: false, error: 'unexpected field for collect-missing-evidence' }
      }
    }
    if (!Array.isArray(raw.missingItems) || raw.missingItems.length === 0 || raw.missingItems.length > MAX_MISSING_ITEMS) {
      return { success: false, error: 'missingItems must contain 1..10 items' }
    }
    const items: string[] = []
    for (const entry of raw.missingItems) {
      const cleaned = readBoundedString(entry, MAX_SHORT_TEXT)
      if (cleaned === null) return { success: false, error: 'invalid missingItems entry' }
      items.push(cleaned)
    }
    let ownerHint: string | undefined
    if (raw.ownerHint !== undefined) {
      const cleanedOwner = readBoundedString(raw.ownerHint, 60)
      if (cleanedOwner === null) return { success: false, error: 'invalid ownerHint' }
      ownerHint = cleanedOwner
    }
    return {
      success: true,
      data: {
        kind: 'collect-missing-evidence',
        archetypeId,
        ...(dealTitle !== undefined ? { dealTitle } : {}),
        missingItems: items,
        ...(ownerHint !== undefined ? { ownerHint } : {}),
      },
    }
  }

  if (kind === 'confirm-schedule-template') {
    for (const key of keys) {
      if (!REMINDER_ALLOWED_KEYS.has(key)) {
        return { success: false, error: 'unexpected field for confirm-schedule-template' }
      }
    }
    const workflowId = readBoundedString(raw.workflowId, 64)
    if (workflowId === null || !SAFE_WORKFLOW_ID_RE.test(workflowId)) {
      return { success: false, error: 'invalid workflowId' }
    }
    const scheduleLabel = readBoundedString(raw.scheduleLabel, MAX_TITLE_TEXT)
    if (scheduleLabel === null) return { success: false, error: 'invalid scheduleLabel' }
    const cadenceSummary = readBoundedString(raw.cadenceSummary, MAX_SHORT_TEXT)
    if (cadenceSummary === null) return { success: false, error: 'invalid cadenceSummary' }
    let rrule: string | undefined
    if (raw.rrule !== undefined) {
      if (typeof raw.rrule !== 'string' || !SAFE_RRULE_RE.test(raw.rrule)) {
        return { success: false, error: 'invalid rrule' }
      }
      rrule = raw.rrule
    }
    return {
      success: true,
      data: {
        kind: 'confirm-schedule-template',
        archetypeId,
        ...(dealTitle !== undefined ? { dealTitle } : {}),
        workflowId,
        scheduleLabel,
        cadenceSummary,
        ...(rrule !== undefined ? { rrule } : {}),
      },
    }
  }

  return { success: false, error: 'unsupported action card kind' }
}

/**
 * Duck-typed schema compatible with `@deepseek-ai/dsh-action-cards`
 * (`ActionCardKind.details.safeParse`), requiring zero external `zod` package.
 */
export const dealsActionCardDetailsSchema: { readonly safeParse: (raw: unknown) => SafeParseResult<DealsActionCardDetails> } = Object.freeze({
  safeParse: safeParseDetails,
})

export function verbMatchesCardKind(verb: string, kind: DealsActionCardDetails['kind']): boolean {
  if (kind === 'collect-missing-evidence') return verb === DEALS_ACTION_CARD_VERBS.ackChecklist
  if (kind === 'confirm-schedule-template') return verb === DEALS_ACTION_CARD_VERBS.confirmReminder
  return false
}
