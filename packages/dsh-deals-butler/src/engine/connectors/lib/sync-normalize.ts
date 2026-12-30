/**
 * Pure payload extraction, column/domain auto-drafting, BigInt normalization,
 * safe RFC-4180 CSV serialization (with formula neutralization), and safe
 * remote L1 frontmatter/filename serialization.
 */
import { createHash } from 'node:crypto'
import {
  applyConfirmedMappingDeterministic,
  autoDraftColumnMapping,
  classifyAmountHeader,
  classifyRawAmountConflict,
  dryRunMappingRows,
  parseDecimalToScaledBigInt,
  type AmountHeaderKind,
  type AmountUnit,
  type DataSourceMappingSpec,
} from '../../connector-mapping.ts'
import { sanitizeSourceUri, utf8ByteLength } from '../../remote-cache-core.ts'
import { createNullProtoDict } from '../../schema-boundary.ts'
import { TABLE_SPECS } from '../../table-specs.ts'
import { isPlainObject } from './store.ts'
import type { DomainSyncBinding, ExtendedMappingConfig, SyncDomain } from './types.ts'

export const MAX_SYNC_CALL_BYTES = 4 * 1024 * 1024

const FORBIDDEN_PATH_SEGS = new Set(['__proto__', 'constructor', 'prototype'])

export const EXTENDED_STAGE_MAP: Readonly<Record<string, string>> = Object.freeze({
  快签了: '商务谈判',
  商务谈判: '商务谈判',
  方案评审中: '方案报价',
  方案报价: '方案报价',
  赢单待盖章: '已中标待签约',
  已中标待签约: '已中标待签约',
  Negotiation: '商务谈判',
  negotiation: '商务谈判',
  Proposal: '方案报价',
  proposal: '方案报价',
  Discovery: '需求确认',
  discovery: '需求确认',
  Qualification: '需求确认',
  ClosedWonPending: '已中标待签约',
  'Closed Won Pending': '已中标待签约',
})

function formatCentsExactYuan(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const yuan = abs / 100n
  const fen = (abs % 100n).toString().padStart(2, '0')
  return fen === '00' ? `${neg ? '-' : ''}${yuan.toString()}` : `${neg ? '-' : ''}${yuan.toString()}.${fen}`
}

/** Neutralize spreadsheet formula triggers while preserving signed numbers like `-123.45`. */
export function neutralizeCsvCell(raw: string): string {
  const text = String(raw ?? '').replace(/\r\n?/g, '\n')
  if (text === '') return ''
  const first = text[0]!
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') {
    return `'${text}`
  }
  if (first === '-' && !/^-\d+(?:\.\d+)?$/.test(text.trim())) {
    return `'${text}`
  }
  return text
}

export function serializeSafeCsv(headers: readonly string[], rows: readonly Readonly<Record<string, string>>[]): string {
  const escapeField = (value: string): string => {
    const safe = neutralizeCsvCell(value)
    if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
      return `"${safe.replaceAll('"', '""')}"`
    }
    return safe
  }
  const lines: string[] = [headers.map((h) => escapeField(h)).join(',')]
  for (const row of rows) {
    lines.push(headers.map((h) => escapeField(Object.hasOwn(row, h) ? (row[h] ?? '') : '')).join(','))
  }
  return `${lines.join('\n')}\n`
}

/** Map any untrusted document id to a strictly safe `^[a-z0-9_-]{1,48}\.md$` filename. */
export function safeL1Filename(rawId: string, index: number): string {
  const hash = createHash('sha256').update(`${index}:${String(rawId ?? '')}`).digest('hex').slice(0, 8)
  const slug = String(rawId ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  const stem = slug !== '' ? `${slug}-${hash}` : `note-${index + 1}-${hash}`
  return `${stem.slice(0, 48)}.md`
}

function sanitizeFrontmatterScalar(raw: unknown): string {
  return String(raw ?? '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim().slice(0, 512)
}

export function serializeSafeRemoteL1Markdown(
  meta: {
    readonly providerLabel: string
    readonly fetchedAt: string
    readonly sourceUri?: string
    readonly opportunityId?: string
    readonly contractId?: string
    readonly date?: string
    readonly sourceType?: string
    readonly title?: string
    readonly substantive?: boolean
    readonly readOnlyVerified: boolean
  },
  body: string,
): string {
  const lines = ['---']
  lines.push(`providerLabel: ${JSON.stringify(sanitizeFrontmatterScalar(meta.providerLabel || '云端只读缓存'))}`)
  lines.push(`fetchedAt: ${JSON.stringify(sanitizeFrontmatterScalar(meta.fetchedAt))}`)
  const safeUri = sanitizeSourceUri(meta.sourceUri)
  if (safeUri) lines.push(`sourceUri: ${JSON.stringify(safeUri)}`)
  if (meta.opportunityId && meta.opportunityId.trim() !== '') {
    lines.push(`opportunityId: ${JSON.stringify(sanitizeFrontmatterScalar(meta.opportunityId))}`)
  }
  if (meta.contractId && meta.contractId.trim() !== '') {
    lines.push(`contractId: ${JSON.stringify(sanitizeFrontmatterScalar(meta.contractId))}`)
  }
  if (meta.date && meta.date.trim() !== '') {
    lines.push(`date: ${JSON.stringify(sanitizeFrontmatterScalar(meta.date))}`)
  }
  if (meta.sourceType && meta.sourceType.trim() !== '') {
    lines.push(`sourceType: ${JSON.stringify(sanitizeFrontmatterScalar(meta.sourceType))}`)
  }
  if (meta.title && meta.title.trim() !== '') {
    lines.push(`title: ${JSON.stringify(sanitizeFrontmatterScalar(meta.title))}`)
  }
  if (typeof meta.substantive === 'boolean') {
    lines.push(`substantive: ${meta.substantive ? 'true' : 'false'}`)
  }
  // Host-signed boolean only; never interpolated from untrusted payload strings.
  lines.push(`readOnlyVerified: ${meta.readOnlyVerified === true ? 'true' : 'false'}`)
  lines.push('---', '')
  const cleanBody = String(body ?? '').replace(/\r\n?/g, '\n').trim()
  return `${lines.join('\n')}${cleanBody}\n`
}

function getByDotPath(root: unknown, dotPath: string): unknown {
  const segments = dotPath.split('.').map((s) => s.trim()).filter(Boolean)
  let cur: unknown = root
  for (const seg of segments) {
    if (FORBIDDEN_PATH_SEGS.has(seg)) return undefined
    if (!isPlainObject(cur) || !Object.hasOwn(cur, seg)) return undefined
    cur = cur[seg]
  }
  return cur
}

export function extractJsonFromMcpToolResult(
  rawResult: unknown,
  maxBytes = MAX_SYNC_CALL_BYTES,
): { readonly ok: true; readonly payload: unknown } | { readonly ok: false; readonly message: string } {
  if (rawResult === null || rawResult === undefined) {
    return { ok: false, message: '远端工具返回空结果' }
  }
  if (typeof rawResult === 'string') {
    if (utf8ByteLength(rawResult) > maxBytes) {
      return { ok: false, message: '远端工具响应超过 4 MiB 安全上限，已拦截' }
    }
    try {
      return { ok: true, payload: JSON.parse(rawResult) }
    } catch {
      return { ok: false, message: '远端工具返回文本不是合法 JSON' }
    }
  }
  if (isPlainObject(rawResult)) {
    if (rawResult.isError === true) {
      return { ok: false, message: '远端工具返回执行错误（isError=true）' }
    }
    if (Array.isArray(rawResult.content)) {
      const textParts: string[] = []
      let totalBytes = 0
      for (const block of rawResult.content) {
        if (!isPlainObject(block) || block.type !== 'text' || typeof block.text !== 'string') continue
        totalBytes += utf8ByteLength(block.text)
        if (totalBytes > maxBytes) {
          return { ok: false, message: '远端工具响应超过 4 MiB 安全上限，已拦截' }
        }
        textParts.push(block.text)
      }
      const joined = textParts.join('\n').trim()
      if (joined === '') return { ok: false, message: '远端工具响应缺少文本内容' }
      try {
        return { ok: true, payload: JSON.parse(joined) }
      } catch {
        return { ok: false, message: '远端工具返回文本不是合法 JSON' }
      }
    }
    const serialized = JSON.stringify(rawResult)
    if (utf8ByteLength(serialized) > maxBytes) {
      return { ok: false, message: '远端工具响应超过 4 MiB 安全上限，已拦截' }
    }
    return { ok: true, payload: rawResult }
  }
  return { ok: false, message: '远端工具响应格式不受支持' }
}

export function extractRecordsFromPayload(
  payload: unknown,
  options: { readonly recordsPath?: string; readonly nextCursorPath?: string } = {},
): {
  readonly records: readonly Readonly<Record<string, unknown>>[]
  readonly nextCursor: string | null
  readonly detectedRecordsPath?: string
  readonly detectedNextCursorPath?: string
  readonly sourceLabel?: string
  readonly fetchedAt?: string
  readonly sourceUri?: string
} {
  let rawList: unknown = null
  let detectedRecordsPath = options.recordsPath
  if (options.recordsPath) {
    rawList = getByDotPath(payload, options.recordsPath)
  } else if (Array.isArray(payload)) {
    rawList = payload
  } else if (isPlainObject(payload)) {
    for (const candidate of ['records', 'documents', 'items', 'data.items', 'data.records', 'data.documents', 'results']) {
      const found = getByDotPath(payload, candidate)
      if (Array.isArray(found)) {
        rawList = found
        detectedRecordsPath = candidate
        break
      }
    }
  }
  const records: Readonly<Record<string, unknown>>[] = Array.isArray(rawList)
    ? rawList.filter((item): item is Record<string, unknown> => isPlainObject(item))
    : []

  let nextCursor: string | null = null
  let detectedNextCursorPath = options.nextCursorPath
  if (options.nextCursorPath) {
    const val = getByDotPath(payload, options.nextCursorPath)
    if (typeof val === 'string' && val.trim() !== '') nextCursor = val.trim()
  } else if (isPlainObject(payload)) {
    for (const candidate of ['paging.nextCursor', 'paging.next_cursor', 'nextCursor', 'next_cursor', 'pagination.nextCursor']) {
      const val = getByDotPath(payload, candidate)
      if (typeof val === 'string' && val.trim() !== '') {
        nextCursor = val.trim()
        detectedNextCursorPath = candidate
        break
      }
    }
  }

  const rootObj = isPlainObject(payload) ? payload : null
  return {
    records,
    nextCursor,
    ...(detectedRecordsPath ? { detectedRecordsPath } : {}),
    ...(detectedNextCursorPath ? { detectedNextCursorPath } : {}),
    ...(rootObj && typeof rootObj.sourceLabel === 'string' ? { sourceLabel: rootObj.sourceLabel } : {}),
    ...(rootObj && typeof rootObj.fetchedAt === 'string' ? { fetchedAt: rootObj.fetchedAt } : {}),
    ...(rootObj && typeof rootObj.sourceUri === 'string' ? { sourceUri: rootObj.sourceUri } : {}),
  }
}

export const DOMAIN_FIELD_HINTS: Readonly<Record<Exclude<SyncDomain, 'l1'>, Readonly<Record<string, readonly string[]>>>> = {
  opportunities: {
    id: ['商机ID', '项目编号', 'deal_code', 'opportunity_id', 'opp_id', '编号', 'id'],
    name: ['商机名称', '单子叫啥', 'deal_title', 'opportunity_name', '项目名称', 'name', 'title'],
    customer: ['客户', '甲方', 'account_name', 'customer_name', 'customer', '客户名称', '公司名'],
    owner: ['负责人', 'owner_name', 'owner', '销售'],
    amount: ['金额（万元）', '金额(万元)', '金额（元）', '金额(元)', 'amount_yuan', 'amount_wan', 'amount', '金额', '预估金额'],
    stage: ['阶段', '进度', 'stage_code', 'stage', '当前阶段'],
    expectedClose: ['预计签约日', 'close_date', 'expected_close', 'expectedClose'],
    decisionMakerSeen: ['已见决策人', '决策人确认', 'dm_confirmed', 'decision_maker_seen'],
    budgetSeen: ['已见预算口', '预算确认', 'budget_confirmed', 'budget_seen'],
    missingCondition: ['还差什么', 'gap_note', 'missing_condition'],
    amountChangeReason: ['金额变化原因', 'amount_change_reason'],
    notes: ['备注', 'notes', 'note'],
  },
  contracts: {
    id: ['合同ID', 'contract_no', 'contract_id', '合同编号', 'id'],
    oppId: ['商机ID', 'deal_code', 'opportunity_id', 'opp_id'],
    customer: ['客户', 'account_name', 'customer_name', 'customer', '甲方'],
    name: ['合同名称', 'contract_title', 'contract_name', 'name'],
    signedDate: ['签约日', 'signed_on', 'signed_date', 'date'],
    amount: ['合同金额', 'contract_amount_yuan', 'contract_amount', 'amount_yuan', 'amount'],
  },
  receivables: {
    contractId: ['合同ID', 'contract_no', 'contract_id'],
    dueDate: ['应回款日', 'due_on', 'due_date'],
    dueAmount: ['应回款金额', 'due_amount_yuan', 'due_amount'],
    receivedAmount: ['已回款金额', 'paid_amount_yuan', 'received_amount_yuan', 'received_amount'],
  },
  quotes: {
    id: ['报价ID', 'quote_id', 'id'],
    oppId: ['商机ID', 'deal_code', 'opportunity_id', 'opp_id'],
    project: ['项目', 'project', 'project_name'],
    customer: ['客户', 'account_name', 'customer'],
    projectType: ['项目类型', 'project_type'],
    quoteAmount: ['含税报价', 'quote_amount_yuan', 'quote_amount'],
    vatRate: ['增值税率', 'vat_rate'],
    directCost: ['直接成本', 'direct_cost_yuan', 'direct_cost'],
    personDays: ['实施人天', 'person_days'],
    dayRate: ['人天单价', 'day_rate_yuan', 'day_rate'],
    warrantyYears: ['质保年数', 'warranty_years'],
    warrantyRate: ['质保费率', 'warranty_rate'],
    avgFunded: ['平均垫资额', 'avg_funded_yuan', 'avg_funded'],
    annualCapitalRate: ['年化资金成本率', 'annual_capital_rate'],
    fundingDays: ['垫资天数', 'funding_days'],
    surchargeRate: ['附加税费率', 'surcharge_rate'],
    advanceRatio: ['首付款比例', 'advance_ratio'],
    scopeDefined: ['范围边界是否明确', 'scope_defined'],
    plannedDurationDays: ['计划工期天', 'planned_duration_days'],
    quoteDate: ['报价日期', 'quote_date'],
  },
}

function matchColumn(headers: readonly string[], hints: readonly string[], used: Set<string>): string | null {
  for (const hint of hints) {
    const exact = headers.find((h) => !used.has(h) && h === hint)
    if (exact) { used.add(exact); return exact }
  }
  for (const hint of hints) {
    const lower = hint.toLowerCase()
    const ci = headers.find((h) => !used.has(h) && h.toLowerCase() === lower)
    if (ci) { used.add(ci); return ci }
  }
  for (const hint of hints) {
    const partial = headers.find((h) => !used.has(h) && h.includes(hint))
    if (partial) { used.add(partial); return partial }
  }
  return null
}

function inferDomainFromProbe(qualifiedName: string, headers: readonly string[]): SyncDomain | null {
  const lower = qualifiedName.toLowerCase()
  const rawMatch = /^mcp__[a-z0-9_-]+__(.+)$/.exec(lower)
  const rawLower = rawMatch ? rawMatch[1]! : lower
  const headerSet = new Set(headers.map((h) => h.toLowerCase()))
  if (headerSet.has('content') && (headerSet.has('title') || headerSet.has('opportunityid') || headerSet.has('date'))) {
    return 'l1'
  }
  if (rawLower.includes('note') || rawLower.includes('meeting') || rawLower.includes('email') || rawLower.includes('transcript')) {
    return 'l1'
  }
  if (headerSet.has('含税报价') || headerSet.has('quote_amount') || headerSet.has('quote_amount_yuan') || rawLower.includes('quote')) {
    return 'quotes'
  }
  if (headerSet.has('应回款日') || headerSet.has('due_on') || headerSet.has('due_amount_yuan') || rawLower.includes('receivable') || rawLower.includes('_ar')) {
    return 'receivables'
  }
  if (headerSet.has('合同金额') || headerSet.has('contract_amount_yuan') || headerSet.has('contract_no') || rawLower.includes('contract') || rawLower.includes('invoice')) {
    return 'contracts'
  }
  if (headerSet.has('商机id') || headerSet.has('项目编号') || headerSet.has('deal_code') || rawLower.includes('deal') || rawLower.includes('opportunit')) {
    return 'opportunities'
  }
  if (rawLower.includes('doc')) {
    return 'l1'
  }
  return null
}

export function autoDraftDomainBindings(
  serverName: string,
  probes: readonly { readonly qualifiedName: string; readonly samplePayload: unknown }[],
  options: { readonly sourceLabel?: string; readonly conflictPreference?: 'prefer-newer-verified' | 'prefer-local' } = {},
): {
  readonly bindings: readonly DomainSyncBinding[]
  readonly mappingConfig: ExtendedMappingConfig
} {
  const bindings: DomainSyncBinding[] = []
  let oppHeaders: string[] = []
  let oppFieldMap: Record<string, string | null> | null = null
  let oppUnit: AmountUnit = 'yuan'
  let detectedLabel = options.sourceLabel ?? `${serverName}（只读连接）`
  const seenDomains = new Set<SyncDomain>()

  for (const probe of probes) {
    const unwrapped = extractJsonFromMcpToolResult(probe.samplePayload)
    if (!unwrapped.ok) continue
    const extracted = extractRecordsFromPayload(unwrapped.payload)
    if (extracted.sourceLabel) detectedLabel = extracted.sourceLabel
    const firstRow = extracted.records[0]
    const headers = firstRow ? Object.keys(firstRow) : []
    const domain = inferDomainFromProbe(probe.qualifiedName, headers)
    if (!domain || seenDomains.has(domain)) continue
    seenDomains.add(domain)

    if (domain === 'l1') {
      bindings.push({
        domain: 'l1',
        toolName: probe.qualifiedName,
        ...(extracted.detectedRecordsPath ? { recordsPath: extracted.detectedRecordsPath } : {}),
        ...(extracted.detectedNextCursorPath ? { nextCursorPath: extracted.detectedNextCursorPath, cursorParam: 'cursor' } : {}),
      })
      continue
    }

    const used = new Set<string>()
    const hintsMap = DOMAIN_FIELD_HINTS[domain]
    const fields = createNullProtoDict<string | null>()
    for (const [key, hints] of Object.entries(hintsMap)) {
      fields[key] = matchColumn(headers, hints, used)
    }
    const amountCol = domain === 'opportunities'
      ? fields.amount
      : (domain === 'contracts' ? fields.amount : (domain === 'receivables' ? fields.dueAmount : fields.quoteAmount))
    const unit: AmountUnit = amountCol && classifyAmountHeader(amountCol).kind === 'valid-wan' ? 'wan' : 'yuan'
    bindings.push({
      domain,
      toolName: probe.qualifiedName,
      ...(extracted.detectedRecordsPath ? { recordsPath: extracted.detectedRecordsPath } : {}),
      ...(extracted.detectedNextCursorPath ? { nextCursorPath: extracted.detectedNextCursorPath, cursorParam: 'cursor' } : {}),
      unit,
      fields,
      ...(domain === 'opportunities' ? { stageMap: { ...EXTENDED_STAGE_MAP } } : {}),
    })
    if (domain === 'opportunities') {
      oppHeaders = headers
      oppFieldMap = fields
      oppUnit = unit
    }
  }

  const baseSpec = autoDraftColumnMapping(oppHeaders, { sourceId: serverName, sourceLabel: detectedLabel })
  const makeEntry = (key: keyof DataSourceMappingSpec['fields'], label: string, required: boolean) => {
    const col = oppFieldMap && Object.hasOwn(oppFieldMap, key) ? oppFieldMap[key] : baseSpec.fields[key].sourceColumn
    return {
      canonicalField: key,
      canonicalLabel: label,
      required,
      sourceColumn: col ?? null,
      status: col ? ('mapped' as const) : ('unmapped' as const),
      degradeBehavior: 'degrade-to-unknown' as const,
    }
  }
  const mappingConfig: ExtendedMappingConfig = {
    schemaVersion: 1,
    sourceId: serverName,
    sourceLabel: detectedLabel,
    targetTable: '销售/商机表',
    unit: oppUnit,
    amountMultiplierToCents: oppUnit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown',
    conflictPreference: options.conflictPreference ?? 'prefer-newer-verified',
    fields: {
      id: makeEntry('id', '商机ID', true),
      name: makeEntry('name', '商机名称', true),
      customer: makeEntry('customer', '客户', true),
      amount: makeEntry('amount', '金额', true),
      stage: makeEntry('stage', '阶段', true),
      budgetSeen: makeEntry('budgetSeen', '已见预算口', false),
      decisionMakerSeen: makeEntry('decisionMakerSeen', '已见决策人', false),
    },
    stageMap: { ...EXTENDED_STAGE_MAP },
    bindings,
  }
  return { bindings, mappingConfig }
}

function pickField(record: Readonly<Record<string, unknown>>, col: string | null | undefined, fallbackKeys: readonly string[]): string {
  if (col && Object.hasOwn(record, col)) return String(record[col] ?? '').trim()
  for (const key of fallbackKeys) {
    if (Object.hasOwn(record, key)) return String(record[key] ?? '').trim()
  }
  return ''
}

function buildOpportunitySpecForBinding(binding: DomainSyncBinding, fallbackMapping?: ExtendedMappingConfig): DataSourceMappingSpec {
  const unit: AmountUnit = binding.unit ?? fallbackMapping?.unit ?? 'yuan'
  const fieldsMap = binding.fields ?? {}
  const make = (key: keyof DataSourceMappingSpec['fields'], label: string, required: boolean) => {
    const col = Object.hasOwn(fieldsMap, key)
      ? (fieldsMap[key] ?? null)
      : (fallbackMapping?.fields[key]?.sourceColumn ?? label)
    return {
      canonicalField: key,
      canonicalLabel: label,
      required,
      sourceColumn: col,
      status: col ? ('mapped' as const) : ('unmapped' as const),
      degradeBehavior: 'degrade-to-unknown' as const,
    }
  }
  return {
    schemaVersion: 1,
    sourceId: fallbackMapping?.sourceId ?? 'remote-mcp',
    sourceLabel: fallbackMapping?.sourceLabel ?? '远端只读连接',
    targetTable: '销售/商机表',
    unit,
    amountMultiplierToCents: unit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown',
    fields: {
      id: make('id', '商机ID', true),
      name: make('name', '商机名称', true),
      customer: make('customer', '客户', true),
      amount: make('amount', '金额', true),
      stage: make('stage', '阶段', true),
      budgetSeen: make('budgetSeen', '已见预算口', false),
      decisionMakerSeen: make('decisionMakerSeen', '已见决策人', false),
    },
    stageMap: { ...EXTENDED_STAGE_MAP, ...(fallbackMapping?.stageMap ?? {}), ...(binding.stageMap ?? {}) },
  }
}

function validateRawMoneyCell(
  rawVal: string,
  sourceCol: string | null,
  unit: AmountUnit,
): { readonly ok: true; readonly cents: bigint; readonly rawAbsWhole: bigint; readonly headerKind: AmountHeaderKind } | { readonly ok: false; readonly message: string } {
  const headerKind: AmountHeaderKind = sourceCol ? classifyAmountHeader(sourceCol).kind : 'empty'
  if (headerKind === 'foreign-currency') {
    return { ok: false, message: `金额列「${sourceCol}」包含外币标识，当前仅支持人民币（元/万元）只读同步` }
  }
  if (headerKind === 'unsupported-scale') {
    return { ok: false, message: `金额列「${sourceCol}」量级不受支持，当前仅支持人民币元或万元` }
  }
  if (headerKind === 'valid-wan' && unit === 'yuan') {
    return { ok: false, message: `检测到 10,000 倍单位错配：金额列「${sourceCol}」声明为「万元」，却按「元」解析，已拦截` }
  }
  if (headerKind === 'valid-yuan' && unit === 'wan') {
    return { ok: false, message: `检测到 10,000 倍单位错配：金额列「${sourceCol}」声明为「元」，却按「万元」解析，已拦截` }
  }
  const trimmed = rawVal.trim()
  const conflict = classifyRawAmountConflict(trimmed, unit)
  if (conflict === 'FOREIGN_CURRENCY_UNSUPPORTED') {
    return { ok: false, message: `检测到外币金额值「${trimmed.slice(0, 32)}」，已拦截以防汇率混算` }
  }
  if (conflict === 'UNSUPPORTED_UNIT_MULTIPLIER') {
    return { ok: false, message: `检测到不支持的金额量级「${trimmed.slice(0, 32)}」，已拦截` }
  }
  if (conflict === 'UNIT_MISMATCH_10000X') {
    return { ok: false, message: `检测到 10,000 倍单位错配：金额值「${trimmed.slice(0, 32)}」与所选单位「${unit === 'yuan' ? '元' : '万元'}」冲突，已拦截` }
  }
  const scale = unit === 'wan' ? 6 : 2
  const cents = parseDecimalToScaledBigInt(trimmed, scale, unit)
  if (cents === null) {
    return { ok: false, message: `金额字段无法按人民币整数精确解析：「${trimmed.slice(0, 32)}」` }
  }
  const rawInt = parseDecimalToScaledBigInt(trimmed, 0, unit)
  const rawAbsWhole = rawInt === null ? 0n : (rawInt < 0n ? -rawInt : rawInt)
  return { ok: true, cents, rawAbsWhole, headerKind }
}

function findSourceColumn(raw: Readonly<Record<string, unknown>>, explicit: string | null | undefined, hints: readonly string[]): { readonly col: string | null; readonly val: string } {
  if (explicit && Object.hasOwn(raw, explicit)) {
    const v = raw[explicit]
    return { col: explicit, val: v === null || v === undefined ? '' : String(v).trim() }
  }
  for (const h of hints) {
    if (Object.hasOwn(raw, h)) {
      const v = raw[h]
      return { col: h, val: v === null || v === undefined ? '' : String(v).trim() }
    }
  }
  return { col: explicit ?? null, val: '' }
}

export function normalizeL0DomainRows(
  binding: DomainSyncBinding,
  records: readonly Readonly<Record<string, unknown>>[],
  fallbackMapping?: ExtendedMappingConfig,
): { readonly ok: true; readonly headers: readonly string[]; readonly rows: readonly Readonly<Record<string, string>>[] } | { readonly ok: false; readonly message: string } {
  if (binding.domain === 'opportunities') {
    const spec = buildOpportunitySpecForBinding(binding, fallbackMapping)
    const dry = dryRunMappingRows(spec, records)
    if (!dry.ok && dry.unitAlert) {
      return { ok: false, message: dry.unitAlert.message }
    }
    // Scan ALL rows (not just the 3-row dry-run preview!) using the single-source connector-mapping validator.
    const amountCol = spec.fields.amount.sourceColumn
    const headerSuggestsWan = classifyAmountHeader(amountCol).kind === 'valid-wan'
    let maxRawAbs = 0n
    for (let i = 0; i < records.length; i += 1) {
      const raw = records[i] ?? {}
      const found = findSourceColumn(raw, amountCol, DOMAIN_FIELD_HINTS.opportunities.amount)
      if (found.val === '') continue
      const check = validateRawMoneyCell(found.val, found.col, spec.unit)
      if (!check.ok) {
        return { ok: false, message: `第 ${i + 1} 行${check.message}` }
      }
      if (check.rawAbsWhole > maxRawAbs) maxRawAbs = check.rawAbsWhole
    }
    if (records.length > 0 && spec.unit === 'wan' && ((!headerSuggestsWan && maxRawAbs >= 100_000n) || maxRawAbs >= 1_000_000n)) {
      return { ok: false, message: '检测到部分商机原始金额疑似按「元」录入，却声明为「万元」，已拦截以防 10,000 倍偏差' }
    }
    const mapped = applyConfirmedMappingDeterministic(spec, records)
    const headers = Object.values(TABLE_SPECS.opportunities.fields)
    const outRows: Record<string, string>[] = []
    const fieldsMap = binding.fields ?? {}
    for (let i = 0; i < mapped.rows.length; i += 1) {
      const m = mapped.rows[i]!
      const raw = records[i] ?? {}
      if (m.id === '') continue
      if (m.amountCents === null) {
        return { ok: false, message: `第 ${i + 1} 行商机「${m.id}」金额缺失或无法精确解析，已阻断以防静默丢行` }
      }
      const row = createNullProtoDict<string>()
      row['商机ID'] = m.id
      row['商机名称'] = m.name
      row['客户'] = m.customer
      row['负责人'] = pickField(raw, fieldsMap.owner, ['负责人', 'owner_name', 'owner'])
      row['金额'] = formatCentsExactYuan(m.amountCents)
      row['阶段'] = m.stage
      row['预计签约日'] = pickField(raw, fieldsMap.expectedClose, ['预计签约日', 'close_date', 'expected_close'])
      row['已见决策人'] = m.decisionMakerSeen ?? '未知'
      row['已见预算口'] = m.budgetSeen ?? '未知'
      row['还差什么'] = pickField(raw, fieldsMap.missingCondition, ['还差什么', 'gap_note', 'missing_condition'])
      row['金额变化原因'] = pickField(raw, fieldsMap.amountChangeReason, ['金额变化原因', 'amount_change_reason'])
      row['备注'] = pickField(raw, fieldsMap.notes, ['备注', 'notes', 'note'])
      outRows.push(row)
    }
    return { ok: true, headers, rows: outRows }
  }

  const domainKey = binding.domain as Exclude<SyncDomain, 'l1' | 'opportunities'>
  const tableSpec = TABLE_SPECS[domainKey]
  const headers = Object.values(tableSpec.fields)
  const fieldsMap = binding.fields ?? {}
  const hintsMap = DOMAIN_FIELD_HINTS[domainKey]
  const scalableMoneyKeys = new Set(['amount', 'dueAmount', 'receivedAmount', 'quoteAmount', 'directCost', 'avgFunded'])
  const yuanOnlyMoneyKeys = new Set(['dayRate'])
  const outRows: Record<string, string>[] = []

  for (let rowIdx = 0; rowIdx < records.length; rowIdx += 1) {
    const raw = records[rowIdx]!
    const row = createNullProtoDict<string>()
    for (const [canonical, header] of Object.entries(tableSpec.fields)) {
      const explicitCol = Object.hasOwn(fieldsMap, canonical) ? fieldsMap[canonical] : null
      const found = findSourceColumn(raw, explicitCol, hintsMap[canonical] ?? [header])
      let val = found.val
      const isScalable = scalableMoneyKeys.has(canonical)
      const isYuanOnly = yuanOnlyMoneyKeys.has(canonical)
      if ((isScalable || isYuanOnly) && val !== '') {
        const effectiveUnit: AmountUnit = isYuanOnly ? 'yuan' : (binding.unit ?? 'yuan')
        const check = validateRawMoneyCell(val, found.col, effectiveUnit)
        if (!check.ok) {
          return { ok: false, message: `${domainKey} 第 ${rowIdx + 1} 行${check.message}` }
        }
        const headerSuggestsWan = check.headerKind === 'valid-wan'
        if (isScalable && effectiveUnit === 'wan' && ((!headerSuggestsWan && check.rawAbsWhole >= 100_000n) || check.rawAbsWhole >= 1_000_000n)) {
          return { ok: false, message: `${domainKey} 第 ${rowIdx + 1} 行金额疑似按「元」录入，却声明为「万元」，已拦截以防 10,000 倍偏差` }
        }
        val = formatCentsExactYuan(check.cents)
      }
      row[header] = val
    }
    outRows.push(row)
  }
  return { ok: true, headers, rows: outRows }
}
