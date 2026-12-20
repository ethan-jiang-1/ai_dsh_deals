import { parseIsoDate } from './dates.ts'
import { parseMoneyToCents } from './money.ts'
import { parseBoolean } from './values.ts'

/**
 * Parse one 商机表 row. Missing business values are represented as null plus an
 * error string; the caller decides whether that blocks a conclusion.
 *
 * @param {{ rowNumber: number, raw: Record<string, string>, fields: Record<string, string> }} record
 * @param {{ stageProbabilitiesBps: Record<string, number> }} rules
 */
export function parseOpportunityRecord(record: any, rules: any) {
  const fields = record.fields
  const errors = []
  const amount = parseMoneyToCents(fields.amount)
  if (!amount.ok) errors.push(`金额无法解析：${amount.reason}`)
  if (fields.id === '') errors.push('缺少商机ID')
  if (fields.stage === '') errors.push('缺少阶段')
  const probability = Object.hasOwn(rules.stageProbabilitiesBps, fields.stage)
    ? rules.stageProbabilitiesBps[fields.stage]
    : undefined
  if (fields.stage !== '' && probability === undefined) errors.push(`阶段不在规则中：${fields.stage}`)
  const expectedMs = parseIsoDate(fields.expectedClose)
  if (expectedMs === null) errors.push('预计签约日不是有效的 YYYY-MM-DD 日期')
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

/**
 * @param {{ rowNumber: number, raw: Record<string, string>, fields: Record<string, string> }} record
 */
export function parseInteractionRecord(record: any) {
  const fields = record.fields
  const errors = []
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

/**
 * @param {{ rowNumber: number, raw: Record<string, string>, fields: Record<string, string> }} record
 */
export function parseSignalRecord(record: any) {
  const fields = record.fields
  const errors = []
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
 *
 * @template T
 * @param {T[]} items
 * @param {(item: T) => string} [idOf]
 * @returns {{ unique: T[], duplicates: { id: string, first: T, duplicate: T }[] }}
 */
export function dedupeById(items: any, idOf: any = (item: any) => item.id) {
  const seen = new Map()
  const unique = []
  const duplicates = []
  for (const item of items) {
    const id = idOf(item)
    if (typeof id !== 'string' || id === '') {
      unique.push(item)
      continue
    }
    if (seen.has(id)) {
      duplicates.push({ id, first: seen.get(id), duplicate: item })
      continue
    }
    seen.set(id, item)
    unique.push(item)
  }
  return { unique, duplicates }
}
