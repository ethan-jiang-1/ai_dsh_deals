import { daysBetween, isInQuarter, parseIsoDate } from './dates.ts'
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

const MAX_SAFE_RECORD_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_RECORD_BIG = -MAX_SAFE_RECORD_BIG

function toSafeRecordNumber(value: bigint): number | null {
  return value <= MAX_SAFE_RECORD_BIG && value >= MIN_SAFE_RECORD_BIG ? Number(value) : null
}

export interface ContractQuarterWindow {
  readonly label: string
  readonly startMs: number
  readonly endMs: number
}

export interface SummarizedValidContract {
  readonly id: string
  readonly oppId: string
  readonly customer: string
  readonly name: string
  readonly signedDate: string
  readonly signedMs: number
  readonly amountBig: bigint
  readonly amountCents: number | null
  readonly overflow: boolean
  readonly record: RawTableRecord
}

export interface SummarizedInvalidAmountContract {
  readonly id: string
  readonly oppId: string
  readonly customer: string
  readonly name: string
  readonly signedDate: string
  readonly signedMs: number
  readonly amountReason: string
  readonly record: RawTableRecord
}

export interface ContractSummary {
  readonly uniqueValid: readonly SummarizedValidContract[]
  readonly uniqueInvalidAmountWithDate: readonly SummarizedInvalidAmountContract[]
  readonly duplicates: readonly { readonly id: string; readonly firstRow: number; readonly duplicateRow: number }[]
  readonly missingIdRows: readonly { readonly rowNumber: number }[]
  readonly invalidRows: readonly {
    readonly rowNumber: number
    readonly id: string
    readonly signedDateInvalid: boolean
    readonly amountInvalid: boolean
    readonly amountReason: string
  }[]
  readonly customerById: ReadonlyMap<string, string>
  readonly knownContractIds: ReadonlySet<string>
  readonly totals: {
    readonly allBig: bigint
    readonly allOverflow: boolean
    readonly quarterBig: bigint
    readonly quarterOverflow: boolean
    readonly priorBig: bigint
    readonly priorOverflow: boolean
    readonly futureBig: bigint
    readonly futureOverflow: boolean
  }
}

/**
 * Single owner for contract table identity reservation, deduplication, customer
 * lookup, and BigInt quarter-split aggregation shared by `overview.ts` and `deal-board.ts`.
 */
export function summarizeContractRecords(
  rows: readonly RawTableRecord[],
  options: { readonly quarter?: ContractQuarterWindow } = {},
): ContractSummary {
  const parsed = parseContractRecords(rows)
  const uniqueValid: SummarizedValidContract[] = []
  const uniqueInvalidAmountWithDate: SummarizedInvalidAmountContract[] = []
  const duplicates = parsed.duplicates.map((dup) => ({
    id: dup.id,
    firstRow: dup.first.record.rowNumber,
    duplicateRow: dup.duplicate.record.rowNumber,
  }))
  const missingIdRows: { rowNumber: number }[] = []
  const invalidRows: {
    rowNumber: number
    id: string
    signedDateInvalid: boolean
    amountInvalid: boolean
    amountReason: string
  }[] = []
  const customerById = new Map<string, string>()
  const knownContractIds = new Set<string>()
  for (const record of rows) {
    const cid = String(record.fields.id ?? '').trim()
    if (cid === '') continue
    const label = String(record.fields.customer || record.fields.name || cid).trim()
    if (label !== '' && !customerById.has(cid)) customerById.set(cid, label)
  }

  let allBig = 0n
  let allOverflow = false
  let quarterBig = 0n
  let quarterOverflow = false
  let priorBig = 0n
  let priorOverflow = false
  let futureBig = 0n
  let futureOverflow = false
  const quarter = options.quarter

  for (const contract of parsed.unique) {
    const { record, id, signedDate, signedMs, amount } = contract
    if (id === '') {
      missingIdRows.push({ rowNumber: record.rowNumber })
      continue
    }
    const signedDateInvalid = signedMs === null
    const amountInvalid = !amount.ok || amount.value === undefined
    if (signedDateInvalid || amountInvalid) {
      invalidRows.push({
        rowNumber: record.rowNumber,
        id,
        signedDateInvalid,
        amountInvalid,
        amountReason: amount.ok ? '' : (amount.reason ?? ''),
      })
      if (!signedDateInvalid && amountInvalid && signedMs !== null) {
        knownContractIds.add(id)
        const name = String(record.fields.name || record.fields.customer || id).trim()
        const customer = String(record.fields.customer || '').trim()
        const oppId = String(record.fields.oppId ?? '').trim()
        uniqueInvalidAmountWithDate.push({
          id,
          oppId,
          customer,
          name,
          signedDate,
          signedMs,
          amountReason: amount.ok ? '' : (amount.reason ?? ''),
          record,
        })
      }
      continue
    }
    knownContractIds.add(id)
    const name = String(record.fields.name || record.fields.customer || id).trim()
    const customer = String(record.fields.customer || '').trim()
    const oppId = String(record.fields.oppId ?? '').trim()
    const amountBig = typeof amount.value === 'bigint' ? amount.value : BigInt(amount.value!)
    const amountCents = toSafeRecordNumber(amountBig)
    const overflow = amountCents === null
    uniqueValid.push({ id, oppId, customer, name, signedDate, signedMs, amountBig, amountCents, overflow, record })
    allBig += amountBig
    if (overflow) allOverflow = true
    if (quarter) {
      if (isInQuarter(signedMs, quarter)) {
        quarterBig += amountBig
        if (overflow) quarterOverflow = true
      } else if (signedMs < quarter.startMs) {
        priorBig += amountBig
        if (overflow) priorOverflow = true
      } else {
        futureBig += amountBig
        if (overflow) futureOverflow = true
      }
    }
  }

  return {
    uniqueValid,
    uniqueInvalidAmountWithDate,
    duplicates,
    missingIdRows,
    invalidRows,
    customerById,
    knownContractIds,
    totals: {
      allBig,
      allOverflow: allOverflow || toSafeRecordNumber(allBig) === null,
      quarterBig,
      quarterOverflow: quarterOverflow || toSafeRecordNumber(quarterBig) === null,
      priorBig,
      priorOverflow: priorOverflow || toSafeRecordNumber(priorBig) === null,
      futureBig,
      futureOverflow: futureOverflow || toSafeRecordNumber(futureBig) === null,
    },
  }
}

export interface SummarizedValidReceivable {
  readonly contractId: string
  readonly customer: string
  readonly dueDate: string
  readonly dueMs: number
  readonly dueBig: bigint
  readonly recBig: bigint
  readonly outBig: bigint
  readonly overpaidBig: bigint
  readonly dueCents: number
  readonly receivedCents: number
  readonly outstandingCents: number
  readonly overdue: boolean
  readonly overdueDays: number | null
  readonly inQuarter: boolean
  readonly rowNumber: number
  readonly record: RawTableRecord
}

export interface ReceivableSummary {
  readonly valid: readonly SummarizedValidReceivable[]
  readonly rejected: readonly {
    readonly rowNumber: number
    readonly contractId: string
    readonly reason: ReceivableRejectionReason | 'overflow'
    readonly detail: string
  }[]
  readonly overpaid: readonly {
    readonly rowNumber: number
    readonly contractId: string
    readonly dueDate: string
    readonly overpaidBig: bigint
  }[]
  readonly unmatchedContractIds: readonly string[]
  readonly totals: {
    readonly dueBig: bigint
    readonly recBig: bigint
    readonly outBig: bigint
    readonly overdueBig: bigint
  }
}

/**
 * Single owner for receivable validation, overpayment clamping/warning, overdue
 * days calculation, unmatched-contract detection, and BigInt aggregation.
 */
export function summarizeReceivableRecords(
  rows: readonly RawTableRecord[],
  options: {
    readonly asOf: string
    readonly quarter?: ContractQuarterWindow
    readonly contractCustomerById?: ReadonlyMap<string, string>
    readonly knownContractIds?: ReadonlySet<string>
  },
): ReceivableSummary {
  const valid: SummarizedValidReceivable[] = []
  const rejected: {
    rowNumber: number
    contractId: string
    reason: ReceivableRejectionReason | 'overflow'
    detail: string
  }[] = []
  const overpaid: { rowNumber: number; contractId: string; dueDate: string; overpaidBig: bigint }[] = []
  const unmatchedSet = new Set<string>()
  let dueBig = 0n
  let recBig = 0n
  let outBig = 0n
  let overdueBig = 0n

  for (const record of rows) {
    const parsed = parseReceivableRecord(record)
    if (!parsed.ok) {
      rejected.push({ rowNumber: record.rowNumber, contractId: parsed.contractId, reason: parsed.reason, detail: parsed.detail })
      continue
    }
    const dueCents = toSafeRecordNumber(parsed.dueBig)
    const receivedCents = toSafeRecordNumber(parsed.recBig)
    const outstandingCents = toSafeRecordNumber(parsed.outBig)
    if (dueCents === null || receivedCents === null || outstandingCents === null) {
      rejected.push({
        rowNumber: record.rowNumber,
        contractId: parsed.contractId,
        reason: 'overflow',
        detail: '金额超出安全整数范围，已跳过',
      })
      continue
    }
    if (parsed.overpaidBig > 0n) {
      overpaid.push({
        rowNumber: record.rowNumber,
        contractId: parsed.contractId,
        dueDate: parsed.dueDate,
        overpaidBig: parsed.overpaidBig,
      })
    }
    const inQuarter = options.quarter ? isInQuarter(parsed.dueMs, options.quarter) : true
    const overdue = parsed.dueDate < options.asOf && parsed.outBig > 0n
    const overdueDays = overdue ? daysBetween(parsed.dueDate, options.asOf) : 0
    const customer = parsed.contractId !== ''
      ? (options.contractCustomerById?.get(parsed.contractId) ?? parsed.contractId)
      : '未关联客户'
    if (options.knownContractIds !== undefined && (parsed.contractId === '' || !options.knownContractIds.has(parsed.contractId))) {
      unmatchedSet.add(parsed.contractId || '(空合同ID)')
    }
    if (inQuarter) {
      dueBig += parsed.dueBig
      recBig += parsed.recBig
      outBig += parsed.outBig
      if (overdue) overdueBig += parsed.outBig
    }
    valid.push({
      contractId: parsed.contractId,
      customer,
      dueDate: parsed.dueDate,
      dueMs: parsed.dueMs,
      dueBig: parsed.dueBig,
      recBig: parsed.recBig,
      outBig: parsed.outBig,
      overpaidBig: parsed.overpaidBig,
      dueCents,
      receivedCents,
      outstandingCents,
      overdue,
      overdueDays,
      inQuarter,
      rowNumber: record.rowNumber,
      record,
    })
  }

  return {
    valid,
    rejected,
    overpaid,
    unmatchedContractIds: [...unmatchedSet],
    totals: { dueBig, recBig, outBig, overdueBig },
  }
}
