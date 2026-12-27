import { parseIsoDate } from './dates.ts'
import { parseMoneyToCents } from './money.ts'
import { parseBoolean } from './values.ts'

export const MISSING_EXPECTED_CLOSE_ERROR = '预计签约日不是有效的 YYYY-MM-DD 日期'

export type ReceivableRejectionReason = 'invalid-date' | 'invalid-amount' | 'negative-amount'

export type ReceivableParseResult =
  | {
    readonly ok: true
    readonly contractId: string
    readonly dueDate: string
    readonly dueMs: number
    readonly dueBig: bigint
    readonly recBig: bigint
    readonly outBig: bigint
    readonly overpaidBig: bigint
  }
  | {
    readonly ok: false
    readonly reason: ReceivableRejectionReason
    readonly contractId: string
    readonly dueDate: string
    readonly detail: string
  }

/**
 * Validate and parse one 回款计划 row using exact BigInt cents.
 * Rejects unparseable dates/amounts and negative due/received amounts; zero is valid.
 * Overpayments clamp `outBig` to `0n` and surface `overpaidBig > 0n` for the caller to warn.
 */
export function parseReceivableRecord(record: { readonly rowNumber: number; readonly fields: Record<string, string> }): ReceivableParseResult {
  const contractId = typeof record.fields.contractId === 'string' ? record.fields.contractId.trim() : ''
  const dueDate = typeof record.fields.dueDate === 'string' ? record.fields.dueDate.trim() : ''
  const dueMs = parseIsoDate(dueDate)
  const dueRes = parseMoneyToCents(record.fields.dueAmount)
  const recRes = parseMoneyToCents(record.fields.receivedAmount)
  if (dueMs === null) {
    return { ok: false, reason: 'invalid-date', contractId, dueDate, detail: '应回款日无法解析' }
  }
  if (!dueRes.ok || !recRes.ok || dueRes.value === undefined || recRes.value === undefined) {
    return { ok: false, reason: 'invalid-amount', contractId, dueDate, detail: '应回款或已回款金额无法解析' }
  }
  const dueBig = typeof dueRes.value === 'bigint' ? dueRes.value : BigInt(dueRes.value)
  const recBig = typeof recRes.value === 'bigint' ? recRes.value : BigInt(recRes.value)
  if (dueBig < 0n || recBig < 0n) {
    const detail = dueBig < 0n && recBig < 0n
      ? '应回款与已回款金额为负'
      : dueBig < 0n
        ? '应回款金额为负'
        : '已回款金额为负'
    return { ok: false, reason: 'negative-amount', contractId, dueDate, detail }
  }
  const diffBig = dueBig - recBig
  const outBig = diffBig > 0n ? diffBig : 0n
  const overpaidBig = diffBig < 0n ? -diffBig : 0n
  return { ok: true, contractId, dueDate, dueMs, dueBig, recBig, outBig, overpaidBig }
}

export interface RawTableRecord {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
}

/** One contract identity and parsing policy for every consumer. Identity is
 * reserved before validation so an invalid first row cannot promote a duplicate. */
export function parseContractRecords(rows: readonly RawTableRecord[]) {
  const parsed = rows.map((record) => ({
    record,
    id: String(record.fields.id ?? '').trim(),
    signedDate: String(record.fields.signedDate ?? '').trim(),
    signedMs: parseIsoDate(record.fields.signedDate),
    amount: parseMoneyToCents(record.fields.amount),
  }))
  return dedupeById(parsed)
}

export interface OpportunityRulesInput {
  readonly stageProbabilitiesBps: Record<string, number>
}

/**
 * Parse one 商机表 row. Missing business values are represented as null plus an
 * error string; the caller decides whether that blocks a conclusion.
 */
export function parseOpportunityRecord(record: RawTableRecord, rules: OpportunityRulesInput) {
  const fields = record.fields
  const errors: string[] = []
  const amount = parseMoneyToCents(fields.amount)
  if (!amount.ok) errors.push(`金额无法解析：${amount.reason}`)
  if (fields.id === '') errors.push('缺少商机ID')
  if ((fields.name ?? '').trim() === '') errors.push('缺少商机名称')
  if ((fields.customer ?? '').trim() === '') errors.push('缺少客户')
  if (fields.stage === '') errors.push('缺少阶段')
  const probability = Object.hasOwn(rules.stageProbabilitiesBps, fields.stage)
    ? rules.stageProbabilitiesBps[fields.stage]
    : undefined
  if (fields.stage !== '' && probability === undefined) errors.push(`阶段不在规则中：${fields.stage}`)
  const expectedMs = parseIsoDate(fields.expectedClose)
  if (expectedMs === null) errors.push(MISSING_EXPECTED_CLOSE_ERROR)
  return {
    record,
    id: fields.id,
    name: fields.name,
    customer: fields.customer,
    owner: fields.owner,
    amountCents: amount.ok ? amount.value : null,
    stage: fields.stage,
    probabilityBps: probability ?? null,
    expectedCloseDate: fields.expectedClose,
    expectedCloseMs: expectedMs,
    decisionMakerSeen: parseBoolean(fields.decisionMakerSeen),
    budgetSeen: parseBoolean(fields.budgetSeen),
    missingCondition: fields.missingCondition,
    amountChangeReason: fields.amountChangeReason,
    notes: fields.notes,
    errors,
  }
}

export function parseInteractionRecord(record: RawTableRecord) {
  const fields = record.fields
  const errors: string[] = []
  const dateMs = parseIsoDate(fields.date)
  if (dateMs === null) errors.push('日期不是有效的 YYYY-MM-DD 日期')
  if (fields.oppId === '') errors.push('缺少商机ID')
  return {
    record,
    id: fields.id,
    oppId: fields.oppId,
    date: fields.date,
    dateMs,
    type: fields.type,
    substantive: parseBoolean(fields.substantive),
    roles: fields.roles,
    summary: fields.summary,
    sourceFile: fields.sourceFile,
    locator: fields.locator,
    excerpt: fields.excerpt,
    errors,
  }
}

export function parseSignalRecord(record: RawTableRecord) {
  const fields = record.fields
  const errors: string[] = []
  const dateMs = parseIsoDate(fields.date)
  if (dateMs === null) errors.push('日期不是有效的 YYYY-MM-DD 日期')
  if (fields.oppId === '') errors.push('缺少商机ID')
  if (fields.type === '') errors.push('缺少信号类型')
  return {
    record,
    id: fields.id,
    oppId: fields.oppId,
    date: fields.date,
    dateMs,
    type: fields.type,
    content: fields.content,
    sourceFile: fields.sourceFile,
    locator: fields.locator,
    excerpt: fields.excerpt,
    errors,
  }
}

/**
 * Keep the first record for each non-empty ID and report later duplicates.
 * Records without an ID are kept (their parser already reports the missing ID).
 */
export function dedupeById<T>(
  items: readonly T[],
  idOf: (item: T) => unknown = (item) => (item !== null && typeof item === 'object' ? (item as { readonly id?: unknown }).id : undefined),
): { unique: T[]; duplicates: { id: string; first: T; duplicate: T }[] } {
  const seen = new Map<string, T>()
  const unique: T[] = []
  const duplicates: { id: string; first: T; duplicate: T }[] = []
  for (const item of items) {
    const id = idOf(item)
    if (typeof id !== 'string' || id === '') {
      unique.push(item)
      continue
    }
    const existing = seen.get(id)
    if (existing !== undefined) {
      duplicates.push({ id, first: existing, duplicate: item })
      continue
    }
    seen.set(id, item)
    unique.push(item)
  }
  return { unique, duplicates }
}
