/**
 * Zero-dependency, browser-safe hybrid ledger mapping, unit guard (10,000x),
 * explicit entity alias resolver, cross-source conflict arbitration, SWR/offline
 * freshness evaluator, and L1 fetch-cap enforcement.
 *
 * Strictly zero Node built-ins and zero floating-point money calculations.
 */

import { normalizeGroupedDecimalText } from './money.ts'
import { createNullProtoDict } from './schema-boundary.ts'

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
  code: 'UNIT_MISMATCH_10000X' | 'UNIT_PARSE_ERROR' | 'UNSUPPORTED_UNIT_MULTIPLIER' | 'FOREIGN_CURRENCY_UNSUPPORTED'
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
export function parseDecimalToScaledBigInt(raw: string, scaleDecimals: number, unit?: AmountUnit): bigint | null {
  let cleaned = String(raw ?? '').trim()
  if (cleaned === '') return null
  // Reject percent signs anywhere in amount strings.
  if (cleaned.includes('%')) return null

  // Parse optional leading sign and at most one leading CNY currency symbol.
  let sign = 1n
  let hasSign = false
  if (cleaned.startsWith('-') || cleaned.startsWith('+')) {
    sign = cleaned.startsWith('-') ? -1n : 1n
    hasSign = true
    cleaned = cleaned.slice(1).trimStart()
  }
  if (cleaned.startsWith('¥') || cleaned.startsWith('￥')) {
    cleaned = cleaned.slice(1).trimStart()
    if (!hasSign && (cleaned.startsWith('-') || cleaned.startsWith('+'))) {
      sign = cleaned.startsWith('-') ? -1n : 1n
      hasSign = true
      cleaned = cleaned.slice(1).trimStart()
    }
  }

  // Enforce explicit trailing unit compatibility (never strip bare 元 under unit:'wan' or 万 under unit:'yuan').
  if (cleaned.endsWith('万元')) {
    if (unit === 'yuan') return null
    cleaned = cleaned.slice(0, -2).trimEnd()
  } else if (cleaned.endsWith('元')) {
    if (unit === 'wan') return null
    cleaned = cleaned.slice(0, -1).trimEnd()
  } else if (cleaned.endsWith('万')) {
    if (unit === 'yuan') return null
    cleaned = cleaned.slice(0, -1).trimEnd()
  }

  // Reject any remaining currency or unit markers inside the numeric core.
  if (/[¥￥元万]/.test(cleaned)) return null
  // Allow only valid thousands groupings; malformed commas (1,2,3) and whitespace are rejected.
  const grouped = normalizeGroupedDecimalText(cleaned)
  if (grouped === null) return null
  cleaned = grouped
  if (cleaned.startsWith('-') || cleaned.startsWith('+')) {
    if (hasSign) return null
    sign = cleaned.startsWith('-') ? -1n : 1n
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

const UNSUPPORTED_UNIT_MULTIPLIER_RE = /(?:万亿|亿|千万|百万|十万|(?:金额|价格|报价|款|费用|收入)[千百十]|(?:^|[:：.·_\s/-])[千百十](?:元)?(?:$|[:：.·_\s/-])|[千百十]元)/
const RAW_AMOUNT_PARTS_RE = /^[+-]?\s*(?:[¥￥]\s*)?[+-]?\s*\d[\d,，]*(?:\.\d+)?(?:[eE][+-]?\d+)?\s*(.*)$/
const RAW_UNSUPPORTED_SCALE_SUFFIX_RE = /^(?:万亿|亿|千万|百万|十万|千|百|十|k|m|b|bn|mn|thousand|million|billion)(?:元)?(?:人民币|CNY|RMB)?$/i
const RAW_WAN_SUFFIX_RE = /^(?:万元|万)(?:人民币|CNY|RMB)?$/i
const RAW_YUAN_SUFFIX_RE = /^元(?:人民币|CNY|RMB)?$/i
const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g
const SCALE_TOKEN_RE = /(?:万亿|亿|千万|百万|十万|千|百|十)|^(?:k|m|b|bn|mn|thousand|million|billion)$/i
const VALID_QUALIFIER_TOKEN_RE = /^(?:(?:人民币|RMB|CNY|¥|￥)(?:万元?|元)?|万元?|元|万元?人民币)$/i
// Descriptive qualifiers carry no currency or magnitude. Keep this vocabulary
// separate from unit tokens so adding one cannot alter scale inference, and
// continue to reject every unknown token rather than assuming it is CNY.
const NEUTRAL_AMOUNT_QUALIFIERS = new Set(['含税', '不含税', '未税', '含税价', '预估', '实际'])
const FORBIDDEN_STAGE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const NEUTRAL_HEADER_WORDS = new Set([
  'amount', 'amt', 'deal', 'quote', 'est', 'estimated', 'total', 'value', 'price',
  'revenue', 'cny', 'rmb', 'wan', 'yuan', 'contract', 'opportunity', 'opp',
  'budget', 'sales', 'sum', 'net', 'gross',
  'due', 'paid', 'received', 'receivable', 'direct', 'cost', 'avg', 'funded',
  'day', 'rate', 'invoice', 'outstanding',
])

const FOREIGN_CURRENCY_SYMBOL_RE = /(?:R\$|S\$|HK\$|A\$|C\$|NZ\$|NT\$|US\$|\$|€|£|₩|₹|₫|₱|฿|₽|₪|₴|₸|₺|₦|₲|₡|₵|₭|₮|ƒ)/

const FOREIGN_CURRENCY_ISO_RE = /(?<![A-Za-z])(?:USD|EUR|GBP|JPY|KRW|HKD|SGD|AUD|CAD|CHF|NZD|TWD|MOP|MYR|THB|VND|IDR|PHP|INR|RUB|BRL|MXN|ZAR|AED|SAR|SEK|NOK|DKK|PLN|TRY|HUF|CZK|ILS|CLP|COP|PEN|ARS|EGP|NGN|KES|PKR|BDT|LKR|KZT|UAH|RON|BGN|HRK|ISK|QAR|KWD|BHD|OMR|JOD|MMK|KHR|LAK|BND|FJD)(?![A-Za-z])/i

const FOREIGN_CURRENCY_CN_RE = /(?:美元|美金|美刀|万刀|港纸|坡币|欧元|日元|日币|英镑|港币|港元|新加坡元|新币|新元|澳元|澳币|韩元|韩币|加元|加币|新西兰元|纽币|新台币|台币|澳门元|葡币|马币|越南盾|印尼盾|泰铢|卢比|卢布|瑞士法郎|瑞郎|林吉特|巴西雷亚尔|雷亚尔|比索|兰特|迪拉姆|克朗|里拉|谢克尔|福林|兹罗提|里亚尔)/

// BUG-361: instead of an ever-growing hand-written denylist, derive Chinese currency-name suffixes
// from the runtime's own ICU data (Intl.DisplayNames) and accept only CNY wording. Falls back to
// the explicit regex when Intl currency data is unavailable.
const INTL_CURRENCY_SUFFIX_RE: RegExp | null = (() => {
  try {
    const supported = Intl.supportedValuesOf
    const DisplayNamesCtor = Intl.DisplayNames
    if (typeof supported !== 'function' || typeof DisplayNamesCtor !== 'function') return null
    const dn = new DisplayNamesCtor(['zh-CN'], { type: 'currency' })
    const suffixes = new Set<string>()
    for (const code of supported('currency')) {
      if (code === 'CNY') continue
      const name = dn.of(code)
      if (typeof name !== 'string') continue
      const cleaned = name.replace(/（.*）|\(.*\)/g, '').trim()
      if (cleaned.length < 2) continue
      for (const len of [2, 3, 4]) {
        if (cleaned.length >= len) suffixes.add(cleaned.slice(-len))
      }
    }
    for (const extra of ['立特', '荷兰盾', '德国马克', '法国法郎', '意大利里拉', '西班牙比塞塔', '葡萄牙埃斯库多', '奥地利先令', '芬兰马克', '希腊德拉克马', '爱尔兰磅', '比利时法郎', '卢森堡法郎', '马耳他里拉', '塞浦路斯镑', '斯洛伐克克朗', '斯洛文尼亚托拉尔', '爱沙尼亚克朗', '拉脱维亚拉特', '泰铢', '韩元', '新台币', '港币', '澳门元', '盾', '铢']) suffixes.add(extra)
    const sorted = [...suffixes].filter((x) => x.length >= 2).sort((a, b) => b.length - a.length)
    return new RegExp(sorted.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
  } catch {
    return null
  }
})()

export type AmountHeaderKind =
  | 'empty'
  | 'valid-yuan'
  | 'valid-wan'
  | 'valid-unspecified'
  | 'foreign-currency'
  | 'unsupported-scale'

function hasUnbalancedBrackets(text: string): boolean {
  const stack: string[] = []
  const openToClose: Record<string, string> = {
    '(': ')',
    '（': '）',
    '[': ']',
    '【': '】',
    '{': '}',
    '<': '>',
    '「': '」',
    '『': '』',
    '《': '》',
    '〈': '〉',
    '〔': '〕',
  }
  const closes = new Set(Object.values(openToClose))
  for (const ch of text) {
    if (Object.hasOwn(openToClose, ch)) {
      stack.push(openToClose[ch])
    } else if (closes.has(ch)) {
      if (stack.pop() !== ch) return true
    }
  }
  return stack.length > 0
}

/**
 * Strict CNY/unit allowlist classifier for amount column headers.
 * Normalizes NFKC + strips zero-width chars, inspects all bracket styles,
 * and fails closed to `foreign-currency` or `unsupported-scale`.
 */
export function classifyAmountHeader(header: string | null | undefined): { kind: AmountHeaderKind } {
  const raw = String(header ?? '').replace(ZERO_WIDTH_RE, '').normalize('NFKC').trim()
  if (raw === '') return { kind: 'empty' }
  if (hasUnbalancedBrackets(raw)) return { kind: 'foreign-currency' }

  const qualifierTokens: string[] = []
  const bracketRe = /[（(【\[{<「『《〈〔]([^）)】\]}>」』》〉〕]*)[）)】\]}>」』》〉〕]/g
  let m: RegExpExecArray | null
  while ((m = bracketRe.exec(raw)) !== null) {
    const inner = m[1].trim()
    if (inner === '') return { kind: 'foreign-currency' }
    const tokens = inner.split(/[/／,，、|;；:：·+\s]+/).filter(Boolean)
    if (tokens.length === 0) return { kind: 'foreign-currency' }
    for (const token of tokens) {
      if (NEUTRAL_AMOUNT_QUALIFIERS.has(token)) continue
      if (!VALID_QUALIFIER_TOKEN_RE.test(token)) {
        if (SCALE_TOKEN_RE.test(token)) return { kind: 'unsupported-scale' }
        return { kind: 'foreign-currency' }
      }
      qualifierTokens.push(token)
    }
  }

  const outer = raw.replace(bracketRe, ' ').trim()
  if (
    FOREIGN_CURRENCY_SYMBOL_RE.test(outer)
    || FOREIGN_CURRENCY_ISO_RE.test(outer)
    || FOREIGN_CURRENCY_CN_RE.test(outer)
  ) {
    return { kind: 'foreign-currency' }
  }
  if (UNSUPPORTED_UNIT_MULTIPLIER_RE.test(outer)) {
    return { kind: 'unsupported-scale' }
  }
  // Catch any Chinese currency word not in the legacy regex denylist (澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅 …):
  // a Chinese token ending with a currency character is foreign unless it is an explicitly accepted CNY form.
  for (const match of outer.matchAll(/[\u4e00-\u9fff]{0,8}(?:元|圆|幣|币|磅|镑|法郎|先令|第纳尔|瑞尔|基普|坚戈|德拉姆|列弗|奈拉|塔卡|苏姆|索姆|马纳特|拉里|列伊|列克|库纳|比尔|塞地|宽扎|梅蒂卡尔|索尔|瓜拉尼|玻利瓦尔|基那|瓦图|塔拉|潘加|图格里克|盾|铢)/g)) {
    const word = match[0]
    if (word === '元' || word === '万元' || word.includes('人民币')) continue
    return { kind: 'foreign-currency' }
  }
  if (INTL_CURRENCY_SUFFIX_RE !== null && INTL_CURRENCY_SUFFIX_RE.test(outer)) return { kind: 'foreign-currency' }
  const outerWords = outer.match(/[A-Za-z]+/g) ?? []
  for (const word of outerWords) {
    const lower = word.toLowerCase()
    if (!NEUTRAL_HEADER_WORDS.has(lower)) {
      if (SCALE_TOKEN_RE.test(word)) return { kind: 'unsupported-scale' }
      return { kind: 'foreign-currency' }
    }
  }

  // Collect scale declarations from both planes before choosing one. 万元 is
  // one wan token, not separate 万 and 元 declarations; a separate 元 or
  // yuan alongside it is genuinely ambiguous and must never be rescaled.
  const hasWan = qualifierTokens.some((tok) => tok.includes('万'))
    || outer.includes('万') || outerWords.some((w) => w.toLowerCase() === 'wan')
  const hasYuan = qualifierTokens.some((tok) => tok.includes('元') && !tok.includes('万'))
    || outer.replace(/万元?/g, '').includes('元') || outerWords.some((w) => w.toLowerCase() === 'yuan')
  if (hasWan && hasYuan) return { kind: 'unsupported-scale' }
  if (hasWan) return { kind: 'valid-wan' }
  if (hasYuan) return { kind: 'valid-yuan' }
  return { kind: 'valid-unspecified' }
}

function isDisallowedAmountHeader(header: string | null | undefined): boolean {
  const kind = classifyAmountHeader(header).kind
  return kind === 'foreign-currency' || kind === 'unsupported-scale'
}

export function autoDraftColumnMapping(
  headers: readonly string[],
  meta: { sourceId: string; sourceLabel: string },
): DataSourceMappingSpec {
  const normalizedHeaders = headers.map((h) => String(h ?? '').trim()).filter((h) => h !== '')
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
    if (spec.key === 'amount' && matched !== null && isDisallowedAmountHeader(matched)) {
      // Foreign-currency or unsupported-multiplier columns must not be silently scaled as CNY 万元/元.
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
    if (spec.key === 'amount' && partial !== null && isDisallowedAmountHeader(partial)) partial = null
    matchedByKey.set(spec.key, partial)
    if (partial !== null) used.add(partial)
  }

  const buildFieldEntry = (key: keyof DataSourceMappingSpec['fields'], label: string, required: boolean): FieldMappingEntry => {
    const matched = matchedByKey.get(key) ?? null
    return {
      canonicalField: key,
      canonicalLabel: label,
      required,
      sourceColumn: matched,
      status: matched ? 'mapped' : 'unmapped',
      degradeBehavior: 'degrade-to-unknown',
    }
  }
  const fields: DataSourceMappingSpec['fields'] = {
    id: buildFieldEntry('id', '商机ID', true),
    name: buildFieldEntry('name', '商机名称', true),
    customer: buildFieldEntry('customer', '客户', true),
    amount: buildFieldEntry('amount', '金额', true),
    stage: buildFieldEntry('stage', '阶段', true),
    budgetSeen: buildFieldEntry('budgetSeen', '已见预算口', false),
    decisionMakerSeen: buildFieldEntry('decisionMakerSeen', '已见决策人', false),
  }
  const detectedUnit: AmountUnit = fields.amount.sourceColumn && classifyAmountHeader(fields.amount.sourceColumn).kind === 'valid-wan'
    ? 'wan'
    : 'yuan'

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

export function classifyRawAmountConflict(
  raw: string,
  unit: AmountUnit,
): 'FOREIGN_CURRENCY_UNSUPPORTED' | 'UNSUPPORTED_UNIT_MULTIPLIER' | 'UNIT_MISMATCH_10000X' | null {
  const cleaned = String(raw ?? '').replace(ZERO_WIDTH_RE, '').normalize('NFKC').trim()
  if (cleaned === '') return null
  if (
    FOREIGN_CURRENCY_SYMBOL_RE.test(cleaned)
    || FOREIGN_CURRENCY_ISO_RE.test(cleaned)
    || FOREIGN_CURRENCY_CN_RE.test(cleaned)
  ) {
    return 'FOREIGN_CURRENCY_UNSUPPORTED'
  }
  const parts = RAW_AMOUNT_PARTS_RE.exec(cleaned)
  if (!parts) return null
  const suffix = parts[1].trim()
  if (suffix === '') return null
  if (RAW_UNSUPPORTED_SCALE_SUFFIX_RE.test(suffix)) {
    return 'UNSUPPORTED_UNIT_MULTIPLIER'
  }
  if (RAW_WAN_SUFFIX_RE.test(suffix) && unit === 'yuan') {
    return 'UNIT_MISMATCH_10000X'
  }
  if (RAW_YUAN_SUFFIX_RE.test(suffix) && unit === 'wan') {
    return 'UNIT_MISMATCH_10000X'
  }
  return null
}

export function dryRunMappingRows(
  mapping: DataSourceMappingSpec,
  rows: readonly Readonly<Record<string, unknown>>[],
): MappingDryRunResult {
  const amountCol = mapping.fields.amount.sourceColumn
  const headerKind = classifyAmountHeader(amountCol).kind
  const isForeignCurrency = headerKind === 'foreign-currency'
  const hasUnsupportedMultiplier = headerKind === 'unsupported-scale'
  const headerSuggestsWan = headerKind === 'valid-wan'
  const headerSuggestsYuan = headerKind === 'valid-yuan'
  const missingColumns = Object.values(mapping.fields)
    .filter((f) => f.sourceColumn === null)
    .map((f) => f.canonicalLabel)

  const scale = mapping.unit === 'wan' ? 6 : 2
  const previewRows: MappingDryRunRow[] = []
  let parseErrors = 0
  let maxRawAbs = 0n
  let rawForeignSample: string | null = null
  let rawUnsupportedSample: string | null = null
  let rawUnitMismatchSample: string | null = null

  for (let i = 0; i < Math.min(3, rows.length); i += 1) {
    const row = rows[i] ?? {}
    const pick = (key: keyof DataSourceMappingSpec['fields']): string | null => {
      const col = mapping.fields[key].sourceColumn
      if (!col || !Object.hasOwn(row, col)) return null
      const v = String(row[col] ?? '').trim()
      return v === '' ? null : v
    }
    const rawAmount = pick('amount') ?? ''
    if (rawAmount !== '') {
      const conflict = classifyRawAmountConflict(rawAmount, mapping.unit)
      if (conflict === 'FOREIGN_CURRENCY_UNSUPPORTED' && rawForeignSample === null) rawForeignSample = rawAmount
      else if (conflict === 'UNSUPPORTED_UNIT_MULTIPLIER' && rawUnsupportedSample === null) rawUnsupportedSample = rawAmount
      else if (conflict === 'UNIT_MISMATCH_10000X' && rawUnitMismatchSample === null) rawUnitMismatchSample = rawAmount
    }
    const amountCents = rawAmount === '' ? null : parseDecimalToScaledBigInt(rawAmount, scale, mapping.unit)
    if (rawAmount !== '' && amountCents === null) parseErrors += 1
    const rawInt = parseDecimalToScaledBigInt(rawAmount, 0, mapping.unit)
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
  if (isForeignCurrency || rawForeignSample !== null) {
    unitAlert = {
      code: 'FOREIGN_CURRENCY_UNSUPPORTED',
      severity: 'block',
      message: isForeignCurrency
        ? `检测到外币金额列（${amountCol}），当前仅支持人民币「元」与「万元」，已阻断保存。`
        : `检测到外币金额（${rawForeignSample}），当前仅支持人民币「元」与「万元」，已阻断保存。`,
    }
  } else if (hasUnsupportedMultiplier || rawUnsupportedSample !== null) {
    unitAlert = {
      code: 'UNSUPPORTED_UNIT_MULTIPLIER',
      severity: 'block',
      message: hasUnsupportedMultiplier
        ? `检测到不支持的金额量级单位（${amountCol}），当前仅支持「元」与「万元」，已阻断保存。`
        : `检测到不支持的金额量级单位（${rawUnsupportedSample}），当前仅支持「元」与「万元」，已阻断保存。`,
    }
  } else if (rawUnitMismatchSample !== null) {
    unitAlert = {
      code: 'UNIT_MISMATCH_10000X',
      severity: 'block',
      message: `检测到 10,000 倍单位错配：金额值（${rawUnitMismatchSample}）与当前所选单位「${mapping.unit === 'yuan' ? '元' : '万元'}」冲突，已阻断保存。`,
    }
  } else if (mapping.unit === 'yuan' && (headerSuggestsWan || (!headerSuggestsYuan && maxRawAbs > 0n && maxRawAbs < 50_000n))) {
    unitAlert = {
      code: 'UNIT_MISMATCH_10000X',
      severity: 'block',
      message: '检测到 10,000 倍单位错配：表头或量级像是「万元」，当前却选了「元」，已阻断保存。',
    }
  } else if (mapping.unit === 'wan' && (headerSuggestsYuan || (!headerSuggestsWan && maxRawAbs >= 100_000n) || maxRawAbs >= 1_000_000n)) {
    unitAlert = {
      code: 'UNIT_MISMATCH_10000X',
      severity: 'block',
      message: '检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。',
    }
  } else if (parseErrors > 0) {
    unitAlert = {
      code: 'UNIT_PARSE_ERROR',
      severity: 'block',
      message: `前 3 行中有 ${parseErrors} 行金额无法解析为数字，请检查源列与单位。`,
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
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { ok: false, reason: '数据源映射.json 无法解析。' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: '数据源映射.json 缺少有效的 schemaVersion: 1。' }
  }
  const obj = parsed as Record<string, unknown>
  if (obj.schemaVersion !== 1) {
    return { ok: false, reason: '数据源映射.json 缺少有效的 schemaVersion: 1。' }
  }
  if (obj.unit !== 'wan' && obj.unit !== 'yuan') {
    return { ok: false, reason: '数据源映射.json unit 必须是 wan 或 yuan。' }
  }
  if (!obj.fields || typeof obj.fields !== 'object' || Array.isArray(obj.fields)) {
    return { ok: false, reason: '数据源映射.json 缺少有效的 fields 对象。' }
  }
  const fieldsObj = obj.fields as Record<string, unknown>
  const expectedMultiplier = obj.unit === 'wan' ? 1_000_000 : 100
  if (obj.amountMultiplierToCents !== undefined && obj.amountMultiplierToCents !== expectedMultiplier) {
    return { ok: false, reason: `数据源映射.json amountMultiplierToCents 与 unit=${obj.unit} 不一致（期望 ${expectedMultiplier}）。` }
  }
  for (const spec of FIELD_CANDIDATES) {
    const rawEntry = fieldsObj[spec.key]
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      return { ok: false, reason: `数据源映射.json 缺少字段映射定义：${spec.key}。` }
    }
    const entry = rawEntry as Record<string, unknown>
    if (entry.sourceColumn !== null && (typeof entry.sourceColumn !== 'string' || entry.sourceColumn.trim() === '')) {
      return { ok: false, reason: `数据源映射.json 字段 ${spec.key} 的 sourceColumn 必须是非空字符串或 null。` }
    }
  }
  const amountEntry = fieldsObj.amount as Record<string, unknown>
  const amountCol = amountEntry.sourceColumn
  if (typeof amountCol === 'string') {
    const kind = classifyAmountHeader(amountCol).kind
    if (kind === 'foreign-currency') {
      return { ok: false, reason: `数据源映射.json 金额列包含不支持的外币或未识别币种：${amountCol}。` }
    }
    if (kind === 'unsupported-scale') {
      return { ok: false, reason: `数据源映射.json 金额列包含不支持的量级单位：${amountCol}。` }
    }
    if ((kind === 'valid-wan' && obj.unit === 'yuan') || (kind === 'valid-yuan' && obj.unit === 'wan')) {
      return { ok: false, reason: `数据源映射.json 金额列（${amountCol}）与 unit=${obj.unit} 单位矛盾。` }
    }
  }
  const stageMap = createNullProtoDict<string>()
  if (obj.stageMap && typeof obj.stageMap === 'object' && !Array.isArray(obj.stageMap)) {
    for (const [key, val] of Object.entries(obj.stageMap)) {
      if (FORBIDDEN_STAGE_KEYS.has(key)) {
        return { ok: false, reason: '数据源映射.json stageMap 禁止使用原型污染键名。' }
      }
      if (typeof val === 'string') stageMap[key] = val
    }
  }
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
    const amountCents = rawAmount === '' ? null : parseDecimalToScaledBigInt(rawAmount, scale, mapping.unit)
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

function parseConflictTimestampMs(raw: string): number | null {
  const text = String(raw ?? '').trim()
  const dayMs = parseUtcDayMs(text)
  if (dayMs !== null) return dayMs
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))?$/.exec(text)
  if (!m) return null
  const hh = Number(m[4])
  const mm = Number(m[5])
  const ss = m[6] === undefined ? 0 : Number(m[6])
  const msPart = m[7] === undefined ? 0 : Number(m[7].padEnd(3, '0'))
  if (hh > 23 || mm > 59 || ss > 59) return null
  const baseDay = parseUtcDayMs(`${m[1]}-${m[2]}-${m[3]}`)
  if (baseDay === null) return null
  let offsetMs = 0
  if (m[8] && m[8] !== 'Z') {
    const oh = Number(m[10])
    const om = Number(m[11])
    if (oh > 23 || om > 59) return null
    const sign = m[9] === '+' ? 1 : -1
    offsetMs = sign * (oh * 60 + om) * 60_000
  }
  return baseDay + ((hh * 60 + mm) * 60 + ss) * 1000 + msPart - offsetMs
}

/** L0 cross-source conflict arbitration: never silently overwrite or average. */
export function arbitrateL0Conflict(input: ConflictArbitrationInput): ConflictArbitrationResult {
  const localCents = input.localSource.amountCents
  const remoteCents = input.remoteSource.amountCents
  const deltaCents = remoteCents - localCents
  const remoteMs = parseConflictTimestampMs(input.remoteSource.updatedAt)
  const localMs = parseConflictTimestampMs(input.localSource.updatedAt)
  const remoteIsNewerVerified = Boolean(input.remoteSource.verified)
    && remoteMs !== null
    && localMs !== null
    && remoteMs >= localMs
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
  const maxDays = Number.isSafeInteger(options.maxDays) && (options.maxDays as number) >= 0 ? (options.maxDays as number) : L1_FETCH_LIMITS.maxDays
  const maxSegs = Number.isSafeInteger(options.maxSegmentsPerDeal) && (options.maxSegmentsPerDeal as number) >= 0 ? (options.maxSegmentsPerDeal as number) : L1_FETCH_LIMITS.maxSegmentsPerDeal
  const maxBytes = Number.isSafeInteger(options.maxBytesPerDeal) && (options.maxBytesPerDeal as number) >= 0 ? (options.maxBytesPerDeal as number) : L1_FETCH_LIMITS.maxBytesPerDeal
  const asOfMs = parseUtcDayMs(options.asOf)
  if (asOfMs === null) {
    return {
      kept: [],
      dropped: items.map((item) => ({ id: item.id, reason: '基准日期无效，拒绝放宽 L1 拉取窗口' })),
    }
  }

  const sorted = [...items].sort((a, b) => {
    const aMs = parseUtcDayMs(a.date)
    const bMs = parseUtcDayMs(b.date)
    if (aMs !== null && bMs !== null) return bMs - aMs
    if (aMs !== null) return -1
    if (bMs !== null) return 1
    return String(b.date ?? '').trim().localeCompare(String(a.date ?? '').trim())
  })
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
