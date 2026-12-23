/**
 * Zero-dependency, browser-safe hybrid ledger mapping, unit guard (10,000x),
 * explicit entity alias resolver, cross-source conflict arbitration, SWR/offline
 * freshness evaluator, and L1 fetch-cap enforcement.
 *
 * Strictly zero Node built-ins and zero floating-point money calculations.
 */

export type AmountUnit = 'wan' | 'yuan'

export interface FieldMappingEntry {
  canonicalField: string
  canonicalLabel: string
  required: boolean
  sourceColumn: string | null
  status: 'mapped' | 'unmapped'
  degradeBehavior: 'degrade-to-unknown'
}

export interface DataSourceMappingSpec {
  schemaVersion: 1
  sourceId: string
  sourceLabel: string
  targetTable: '销售/商机表'
  unit: AmountUnit
  amountMultiplierToCents: number
  unmappedBehavior: 'degrade-to-unknown'
  fields: Record<'id' | 'name' | 'customer' | 'amount' | 'stage' | 'budgetSeen' | 'decisionMakerSeen', FieldMappingEntry>
  stageMap: Record<string, string>
}

export interface UnitMismatchAlert {
  code: 'UNIT_MISMATCH_10000X' | 'UNIT_PARSE_ERROR'
  severity: 'block' | 'warn'
  message: string
}

export interface MappingDryRunRow {
  rowIndex: number
  id: string
  name: string
  customer: string
  rawAmount: string
  amountCents: bigint | null
  stage: string
  budgetSeen: string | null
  decisionMakerSeen: string | null
}

export interface MappingDryRunResult {
  ok: boolean
  unitAlert: UnitMismatchAlert | null
  missingColumns: string[]
  previewRows: MappingDryRunRow[]
}

export interface EntityRef {
  id: string
  name?: string
  customer?: string
}

export interface EntityAliasEntry {
  alias: string
  entityId: string
  confirmed: boolean
}

export type AliasResolutionResult =
  | { status: 'matched'; entityId: string; via: 'exact' | 'alias' }
  | { status: 'ambiguous'; candidates: string[] }
  | { status: 'unmatched' }

export interface ConflictSide {
  label: string
  amountCents: bigint
  stage: string
  updatedAt: string
  verified?: boolean
}

export interface ConflictArbitrationInput {
  id: string
  dealId: string
  dealName: string
  localSource: ConflictSide
  remoteSource: ConflictSide
  preference: 'prefer-newer-verified' | 'prefer-local'
}

export interface ConflictArbitrationResult {
  id: string
  dealId: string
  dealName: string
  localAmountCents: bigint
  remoteAmountCents: bigint
  deltaCents: bigint
  selectedSide: 'local' | 'remote'
  selectedAmountCents: bigint
  selectedStage: string
  conflictNote: string
  compareMarkdown: string
}

export type SourcePlane = 'hybrid-ledger' | 'live-cloud-query'

export interface SwrSourceInput {
  id: string
  plane: SourcePlane
  lastSyncAt: string | null
  error: string | null
}

export interface SwrSourceState {
  id: string
  plane: SourcePlane
  usable: boolean
  liveQueryAllowed: boolean
  state: 'fresh' | 'stale-cache' | 'offline-cache' | 'unavailable'
}

export const L1_FETCH_LIMITS = Object.freeze({
  maxDays: 30,
  maxSegmentsPerDeal: 5,
  maxBytesPerDeal: 2 * 1024 * 1024,
})

const FIELD_CANDIDATES: ReadonlyArray<{
  key: keyof DataSourceMappingSpec['fields']
  label: string
  required: boolean
  hints: readonly string[]
}> = [
  { key: 'id', label: '商机ID', required: true, hints: ['商机ID', '项目编号', '编号', 'ID', 'id'] },
  { key: 'name', label: '商机名称', required: true, hints: ['商机名称', '单子叫啥', '项目名称', '项目', '名称'] },
  { key: 'customer', label: '客户', required: true, hints: ['客户名称', '客户', '甲方', '公司名'] },
  { key: 'amount', label: '金额', required: true, hints: ['金额（万元）', '金额(万元)', '金额（元）', '金额(元)', '金额', '预估金额', '商机金额'] },
  { key: 'stage', label: '阶段', required: true, hints: ['阶段', '进度', '商机阶段', '当前阶段'] },
  { key: 'budgetSeen', label: '已见预算口', required: false, hints: ['已见预算口', '预算确认', '预算口'] },
  { key: 'decisionMakerSeen', label: '已见决策人', required: false, hints: ['已见决策人', '决策人确认', '决策人'] },
]

const DEFAULT_STAGE_MAP: Record<string, string> = {
  快签了: '商务谈判',
  商务谈判: '商务谈判',
  方案评审中: '方案报价',
  方案报价: '方案报价',
  赢单待盖章: '已中标待签约',
  已中标待签约: '已中标待签约',
}

/** Own-property stage lookup: prototype keys (constructor, __proto__, ...) stay raw. */
function mapStage(stageMap: Record<string, string> | undefined, rawStage: string): string {
  return stageMap && Object.hasOwn(stageMap, rawStage) ? stageMap[rawStage] : rawStage
}

/** Exact BigInt decimal parser multiplying by `10^scale` without any floating point. */
function parseDecimalToScaledBigInt(raw: string, scaleDecimals: number): bigint | null {
  let cleaned = String(raw ?? '').trim().replace(/[¥￥元,\s，]/g, '')
  if (cleaned === '') return null
  let sign = 1n
  if (cleaned.startsWith('-')) {
    sign = -1n
    cleaned = cleaned.slice(1)
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1)
  }
  const exponent = /^(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(cleaned)
  if (exponent !== null) {
    const expVal = Number(exponent[3])
    if (!Number.isInteger(expVal) || Math.abs(expVal) > 1000) return null
    const wholePart = exponent[1]
    const fracPart = exponent[2] ?? ''
    const digits = `${wholePart}${fracPart}`
    const point = wholePart.length + expVal
    if (point <= 0) cleaned = `0.${'0'.repeat(-point)}${digits}`
    else if (point >= digits.length) cleaned = `${digits}${'0'.repeat(point - digits.length)}`
    else cleaned = `${digits.slice(0, point)}.${digits.slice(point)}`
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(cleaned)
  if (!match) return null
  const whole = match[1]
  const fracRaw = match[2] ?? ''
  const fracPadded = (fracRaw + '0'.repeat(scaleDecimals + 1)).slice(0, scaleDecimals + 1)
  const mainPart = BigInt(whole + fracPadded.slice(0, scaleDecimals))
  const roundDigit = Number(fracPadded[scaleDecimals] ?? '0')
  const rounded = roundDigit >= 5 ? mainPart + 1n : mainPart
  return sign * rounded
}

function formatCentsComma(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const yuan = abs / 100n
  const fen = abs % 100n
  const grouped = yuan.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const sign = neg && abs > 0n ? '-' : ''
  return fen === 0n ? `${sign}¥${grouped}` : `${sign}¥${grouped}.${fen.toString().padStart(2, '0')}`
}

function formatWanComma(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const roundedHundredths = (abs + 5_000n) / 10_000n
  const whole = roundedHundredths / 100n
  const fracNum = roundedHundredths % 100n
  const sign = neg && roundedHundredths > 0n ? '-' : ''
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  if (fracNum === 0n) return `${sign}${grouped}万`
  const frac = fracNum.toString().padStart(2, '0').replace(/0+$/, '')
  return `${sign}${grouped}.${frac}万`
}

const FOREIGN_CURRENCY_HEADER_RE = /(?:美元|美金|欧元|日元|英镑|港币|港元|新加坡元|新币|新元|澳元|韩元|加元|台币|越南盾|泰铢|卢比|卢布|瑞士法郎|瑞郎|林吉特|比索|USD|EUR|JPY|GBP|HKD|SGD|AUD|KRW|CAD|TWD|VND|THB|INR|RUB|CHF|MYR|PHP)/i

function isForeignCurrencyHeader(header: string | null | undefined): boolean {
  return Boolean(header && FOREIGN_CURRENCY_HEADER_RE.test(header))
}

export function autoDraftColumnMapping(
  headers: readonly string[],
  meta: { sourceId: string; sourceLabel: string },
): DataSourceMappingSpec {
  const normalizedHeaders = headers.map((h) => String(h ?? '').trim()).filter((h) => h !== '')
  const fields = {} as DataSourceMappingSpec['fields']
  let detectedUnit: AmountUnit = 'yuan'
  const used = new Set<string>()
  const matchedByKey = new Map<string, string | null>()
  const exactFound = new Set<string>()

  // Exact matches win over partial hints: a later field's exact column must
  // never be stolen by an earlier field's substring fallback.
  for (const spec of FIELD_CANDIDATES) {
    let matched: string | null = null
    for (const hint of spec.hints) {
      const exact = normalizedHeaders.find((h) => h === hint && !used.has(h))
      if (exact) { matched = exact; break }
    }
    if (matched !== null) exactFound.add(spec.key)
    if (spec.key === 'amount' && matched !== null && isForeignCurrencyHeader(matched)) {
      // Foreign-currency columns must not be silently scaled as CNY 万元/元.
      matchedByKey.set(spec.key, null)
      continue
    }
    matchedByKey.set(spec.key, matched)
    if (matched !== null) used.add(matched)
  }
  for (const spec of FIELD_CANDIDATES) {
    if (matchedByKey.get(spec.key) || exactFound.has(spec.key)) continue
    let partial: string | null = null
    for (const hint of spec.hints) {
      const found = normalizedHeaders.find((h) => !used.has(h) && h.includes(hint))
      if (found) { partial = found; break }
    }
    if (spec.key === 'amount' && partial !== null && isForeignCurrencyHeader(partial)) partial = null
    matchedByKey.set(spec.key, partial)
    if (partial !== null) used.add(partial)
  }
  for (const spec of FIELD_CANDIDATES) {
    const matched = matchedByKey.get(spec.key) ?? null
    if (spec.key === 'amount' && matched && matched.includes('万')) {
      detectedUnit = 'wan'
    }
    fields[spec.key] = {
      canonicalField: spec.key,
      canonicalLabel: spec.label,
      required: spec.required,
      sourceColumn: matched,
      status: matched ? 'mapped' : 'unmapped',
      degradeBehavior: 'degrade-to-unknown',
    }
  }

  return {
    schemaVersion: 1,
    sourceId: meta.sourceId,
    sourceLabel: meta.sourceLabel,
    targetTable: '销售/商机表',
    unit: detectedUnit,
    amountMultiplierToCents: detectedUnit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown',
    fields,
    stageMap: { ...DEFAULT_STAGE_MAP },
  }
}

export function dryRunMappingRows(
  mapping: DataSourceMappingSpec,
  rows: readonly Readonly<Record<string, unknown>>[],
): MappingDryRunResult {
  const amountCol = mapping.fields.amount.sourceColumn
  const isForeignCurrency = isForeignCurrencyHeader(amountCol)
  const headerSuggestsWan = Boolean(amountCol && amountCol.includes('万') && !isForeignCurrency)
  const headerSuggestsYuan = Boolean(amountCol && amountCol.includes('元') && !amountCol.includes('万') && !isForeignCurrency)
  const missingColumns = Object.values(mapping.fields)
    .filter((f) => f.sourceColumn === null)
    .map((f) => f.canonicalLabel)

  const scale = mapping.unit === 'wan' ? 6 : 2
  const previewRows: MappingDryRunRow[] = []
  let parseErrors = 0
  let maxRawAbs = 0n

  for (let i = 0; i < Math.min(3, rows.length); i += 1) {
    const row = rows[i] ?? {}
    const pick = (key: keyof DataSourceMappingSpec['fields']): string | null => {
      const col = mapping.fields[key].sourceColumn
      if (!col || !Object.hasOwn(row, col)) return null
      const v = String(row[col] ?? '').trim()
      return v === '' ? null : v
    }
    const rawAmount = pick('amount') ?? ''
    const amountCents = rawAmount === '' ? null : parseDecimalToScaledBigInt(rawAmount, scale)
    if (rawAmount !== '' && amountCents === null) parseErrors += 1
    const rawInt = parseDecimalToScaledBigInt(rawAmount, 0)
    if (rawInt !== null) {
      const abs = rawInt < 0n ? -rawInt : rawInt
      if (abs > maxRawAbs) maxRawAbs = abs
    }
    const rawStage = pick('stage') ?? ''
    previewRows.push({
      rowIndex: i + 1,
      id: pick('id') ?? '',
      name: pick('name') ?? '',
      customer: pick('customer') ?? '',
      rawAmount,
      amountCents,
      stage: mapStage(mapping.stageMap, rawStage),
      budgetSeen: pick('budgetSeen'),
      decisionMakerSeen: pick('decisionMakerSeen'),
    })
  }

  let unitAlert: UnitMismatchAlert | null = null
  if (parseErrors > 0) {
    unitAlert = {
      code: 'UNIT_PARSE_ERROR',
      severity: 'block',
      message: `前 3 行中有 ${parseErrors} 行金额无法解析为数字，请检查源列与单位。`,
    }
  } else if (!isForeignCurrency && mapping.unit === 'yuan' && (headerSuggestsWan || (!headerSuggestsYuan && maxRawAbs > 0n && maxRawAbs < 50_000n))) {
    unitAlert = {
      code: 'UNIT_MISMATCH_10000X',
      severity: 'block',
      message: '检测到 10,000 倍单位错配：表头或量级像是「万元」，当前却选了「元」，已阻断保存。',
    }
  } else if (!isForeignCurrency && mapping.unit === 'wan' && (headerSuggestsYuan || (!headerSuggestsWan && maxRawAbs >= 100_000n))) {
    unitAlert = {
      code: 'UNIT_MISMATCH_10000X',
      severity: 'block',
      message: '检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。',
    }
  }

  return {
    ok: unitAlert === null,
    unitAlert,
    missingColumns,
    previewRows,
  }
}

export function serializeMappingJson(mapping: DataSourceMappingSpec): string {
  const normalized: DataSourceMappingSpec = {
    ...mapping,
    amountMultiplierToCents: mapping.unit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown',
  }
  return `${JSON.stringify(normalized, null, 2)}\n`
}

export function parseMappingJson(
  rawJson: string,
): { ok: true; mapping: DataSourceMappingSpec } | { ok: false; reason: string } {
  let obj: any
  try {
    obj = JSON.parse(rawJson)
  } catch {
    return { ok: false, reason: '数据源映射.json 无法解析。' }
  }
  if (!obj || typeof obj !== 'object' || obj.schemaVersion !== 1) {
    return { ok: false, reason: '数据源映射.json 缺少有效的 schemaVersion: 1。' }
  }
  if (obj.unit !== 'wan' && obj.unit !== 'yuan') {
    return { ok: false, reason: '数据源映射.json unit 必须是 wan 或 yuan。' }
  }
  if (!obj.fields || typeof obj.fields !== 'object' || Array.isArray(obj.fields)) {
    return { ok: false, reason: '数据源映射.json 缺少有效的 fields 对象。' }
  }
  for (const spec of FIELD_CANDIDATES) {
    const entry = obj.fields[spec.key]
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, reason: `数据源映射.json 缺少字段映射定义：${spec.key}。` }
    }
    if (entry.sourceColumn !== null && typeof entry.sourceColumn !== 'string') {
      return { ok: false, reason: `数据源映射.json 字段 ${spec.key} 的 sourceColumn 必须是字符串或 null。` }
    }
  }
  const stageMap = obj.stageMap && typeof obj.stageMap === 'object' && !Array.isArray(obj.stageMap)
    ? obj.stageMap
    : {}
  return { ok: true, mapping: { ...obj, stageMap } as DataSourceMappingSpec }
}

export function applyConfirmedMappingDeterministic(
  mapping: DataSourceMappingSpec,
  rows: readonly Readonly<Record<string, unknown>>[],
): { rows: MappingDryRunRow[]; skippedCount: number } {
  const scale = mapping.unit === 'wan' ? 6 : 2
  const out: MappingDryRunRow[] = []
  let skippedCount = 0
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {}
    const pick = (key: keyof DataSourceMappingSpec['fields']): string | null => {
      const col = mapping.fields[key]?.sourceColumn
      if (!col || !Object.hasOwn(row, col)) return null
      const v = String(row[col] ?? '').trim()
      return v === '' ? null : v
    }
    const id = pick('id') ?? ''
    // Keep empty-id rows as records: the standard table path reports them as
    // invalid rows in unknowns (缺少商机ID) instead of silently dropping them.
    if (!id) skippedCount += 1
    const rawAmount = pick('amount') ?? ''
    const amountCents = rawAmount === '' ? null : parseDecimalToScaledBigInt(rawAmount, scale)
    const rawStage = pick('stage') ?? ''
    out.push({
      rowIndex: i + 1,
      id,
      name: pick('name') ?? '',
      customer: pick('customer') ?? '',
      rawAmount,
      amountCents,
      stage: mapStage(mapping.stageMap, rawStage),
      budgetSeen: pick('budgetSeen'),
      decisionMakerSeen: pick('decisionMakerSeen'),
    })
  }
  return { rows: out, skippedCount }
}

/** Explicit single-match entity alias resolution (never guesses ambiguous or unconfirmed entries). */
export function resolveEntityAlias(
  query: string,
  entities: readonly EntityRef[],
  aliases: readonly EntityAliasEntry[] = [],
): AliasResolutionResult {
  const q = String(query ?? '').trim()
  if (q === '') return { status: 'unmatched' }

  const exactIds = entities
    .filter((e) => e.id === q || (e.customer && e.customer === q) || (e.name && e.name === q))
    .map((e) => e.id)
  const uniqExact = [...new Set(exactIds)]
  if (uniqExact.length === 1) return { status: 'matched', entityId: uniqExact[0], via: 'exact' }
  if (uniqExact.length > 1) return { status: 'ambiguous', candidates: uniqExact }

  const validEntityIds = new Set(entities.map((e) => e.id))
  const aliasIds = aliases
    .filter((a) => a.confirmed && a.alias.trim() === q && validEntityIds.has(a.entityId))
    .map((a) => a.entityId)
  const uniqAlias = [...new Set(aliasIds)]
  if (uniqAlias.length === 1) return { status: 'matched', entityId: uniqAlias[0], via: 'alias' }
  if (uniqAlias.length > 1) return { status: 'ambiguous', candidates: uniqAlias }

  return { status: 'unmatched' }
}

/** L0 cross-source conflict arbitration: never silently overwrite or average. */
export function arbitrateL0Conflict(input: ConflictArbitrationInput): ConflictArbitrationResult {
  const localCents = input.localSource.amountCents
  const remoteCents = input.remoteSource.amountCents
  const deltaCents = remoteCents - localCents
  const remoteIsNewerVerified = Boolean(input.remoteSource.verified)
    && input.remoteSource.updatedAt >= input.localSource.updatedAt
  const selectedSide: 'local' | 'remote' = input.preference === 'prefer-local'
    ? 'local'
    : (remoteIsNewerVerified ? 'remote' : 'local')
  const selected = selectedSide === 'remote' ? input.remoteSource : input.localSource
  const deltaAbs = deltaCents < 0n ? -deltaCents : deltaCents
  const deltaPrefix = deltaCents > 0n ? '+' : (deltaCents < 0n ? '-' : '')

  const conflictNote = `${input.remoteSource.label} ${formatWanComma(remoteCents)} vs ${input.localSource.label} ${formatWanComma(localCents)}（差 ${deltaPrefix}${formatWanComma(deltaAbs)}）`
  const compareMarkdown = [
    `### ${input.dealName}（${input.dealId}）口径对比`,
    '',
    `- **${input.remoteSource.label}**（${input.remoteSource.updatedAt}）：${formatCentsComma(remoteCents)}（${formatWanComma(remoteCents)}）· ${input.remoteSource.stage}${input.remoteSource.verified ? ' · 已核验' : ''}`,
    `- **${input.localSource.label}**（${input.localSource.updatedAt}）：${formatCentsComma(localCents)}（${formatWanComma(localCents)}）· ${input.localSource.stage}`,
    `- **差异**：${deltaPrefix}${formatWanComma(deltaAbs)}（不覆盖原表、不求平均）`,
    `- **当前采用口径**：${selected.label}（${formatWanComma(selected.amountCents)}）`,
  ].join('\n')

  return {
    id: input.id,
    dealId: input.dealId,
    dealName: input.dealName,
    localAmountCents: localCents,
    remoteAmountCents: remoteCents,
    deltaCents,
    selectedSide,
    selectedAmountCents: selected.amountCents,
    selectedStage: selected.stage,
    conflictNote,
    compareMarkdown,
  }
}

export function evaluateSourceFreshnessAndSwr(
  sources: readonly SwrSourceInput[],
  options: { offline?: boolean } = {},
): { canRenderCachedHome: boolean; sources: SwrSourceState[] } {
  const offline = options.offline === true
  const states: SwrSourceState[] = sources.map((src) => {
    const hasCache = Boolean(src.lastSyncAt && src.lastSyncAt.trim() !== '')
    if (src.plane === 'live-cloud-query') {
      if (offline) {
        return { id: src.id, plane: src.plane, usable: hasCache, liveQueryAllowed: false, state: hasCache ? 'offline-cache' : 'unavailable' }
      }
      if (src.error) {
        return { id: src.id, plane: src.plane, usable: hasCache, liveQueryAllowed: false, state: hasCache ? 'stale-cache' : 'unavailable' }
      }
      return { id: src.id, plane: src.plane, usable: true, liveQueryAllowed: true, state: 'fresh' }
    }
    if (src.error) {
      return { id: src.id, plane: src.plane, usable: hasCache, liveQueryAllowed: false, state: hasCache ? 'stale-cache' : 'unavailable' }
    }
    if (offline) {
      return { id: src.id, plane: src.plane, usable: hasCache, liveQueryAllowed: false, state: hasCache ? 'offline-cache' : 'unavailable' }
    }
    return { id: src.id, plane: src.plane, usable: hasCache, liveQueryAllowed: true, state: hasCache ? 'fresh' : 'unavailable' }
  })
  return {
    canRenderCachedHome: states.some((s) => s.plane === 'hybrid-ledger' && s.usable),
    sources: states,
  }
}

export interface L1CandidateItem {
  id: string
  oppId: string
  date: string
  byteLength: number
}

function parseUtcDayMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim())
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(y, mo - 1, d)
  const ms = date.getTime()
  const check = new Date(ms)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null
  return ms
}

/** Enforce hard L1 fetch caps: 30 days / max 5 segments per deal / <= 2 MiB per deal. */
export function enforceL1FetchCaps<T extends L1CandidateItem>(
  items: readonly T[],
  options: {
    asOf: string
    maxDays?: number
    maxSegmentsPerDeal?: number
    maxBytesPerDeal?: number
  },
): { kept: T[]; dropped: Array<{ id: string; reason: string }> } {
  const maxDays = Number.isFinite(options.maxDays) && (options.maxDays as number) >= 0 ? (options.maxDays as number) : L1_FETCH_LIMITS.maxDays
  const maxSegs = Number.isFinite(options.maxSegmentsPerDeal) && (options.maxSegmentsPerDeal as number) >= 0 ? (options.maxSegmentsPerDeal as number) : L1_FETCH_LIMITS.maxSegmentsPerDeal
  const maxBytes = Number.isFinite(options.maxBytesPerDeal) && (options.maxBytesPerDeal as number) >= 0 ? (options.maxBytesPerDeal as number) : L1_FETCH_LIMITS.maxBytesPerDeal
  const asOfMs = parseUtcDayMs(options.asOf)
  if (asOfMs === null) {
    return {
      kept: [],
      dropped: items.map((item) => ({ id: item.id, reason: '基准日期无效，拒绝放宽 L1 拉取窗口' })),
    }
  }

  const sorted = [...items].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
  const segCountByDeal = new Map<string, number>()
  const bytesByDeal = new Map<string, number>()
  const kept: T[] = []
  const dropped: Array<{ id: string; reason: string }> = []

  for (const item of sorted) {
    const itemMs = parseUtcDayMs(item.date)
    if (itemMs === null) {
      dropped.push({ id: item.id, reason: '日期无效，已按 fail-closed 过滤' })
      continue
    }
    const diffDays = Math.floor((asOfMs - itemMs) / 86_400_000)
    if (diffDays < 0) {
      dropped.push({ id: item.id, reason: '未来日期超出窗口，已按 fail-closed 过滤' })
      continue
    }
    if (diffDays > maxDays) {
      dropped.push({ id: item.id, reason: `超出近 ${maxDays} 天窗口` })
      continue
    }
    if (!Number.isFinite(item.byteLength) || item.byteLength < 0) {
      dropped.push({ id: item.id, reason: '字节大小无效，已按 fail-closed 过滤' })
      continue
    }
    const itemBytes = item.byteLength
    const curBytes = bytesByDeal.get(item.oppId) ?? 0
    if (curBytes + itemBytes > maxBytes) {
      dropped.push({ id: item.id, reason: `超出单商机 ${Math.round(maxBytes / (1024 * 1024))} MiB 封顶` })
      continue
    }
    const curSegs = segCountByDeal.get(item.oppId) ?? 0
    if (curSegs >= maxSegs) {
      dropped.push({ id: item.id, reason: `超出单商机最多 ${maxSegs} 段封顶` })
      continue
    }
    segCountByDeal.set(item.oppId, curSegs + 1)
    bytesByDeal.set(item.oppId, curBytes + itemBytes)
    kept.push(item)
  }
  return { kept, dropped }
}
