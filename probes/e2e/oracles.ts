/**
 * Pure helpers for E2E dual-track oracles. They live outside runner.ts so the
 * "EN chrome has no Chinese" and "data may itself be Chinese" rules can be
 * tested without launching a browser.
 */

const CJK_RUN = /[\u4e00-\u9fff]+/g
const CJK_TEST = /[\u4e00-\u9fff]/

export function cjkTokens(text: string): string[] {
  return text.match(CJK_RUN) ?? []
}

/**
 * Business data (deal names, customers, notes) is allowed to be Chinese in an
 * English UI. Mask those observed data values before counting UI chrome leaks.
 */
export function residualCjkTokens(text: string, dataValues: Iterable<string | null | undefined>): string[] {
  const values = [...new Set(
    [...dataValues].filter((value): value is string =>
      typeof value === 'string' && value.trim() !== '' && CJK_TEST.test(value)),
  )].sort((a, b) => b.length - a.length)
  let masked = text
  for (const value of values) masked = masked.split(value).join(' ')
  return cjkTokens(masked)
}

export interface ParsedDisplayedMoney {
  readonly cents: number
  readonly slackCents: number
}

export function parseDisplayedMoneyToCents(text: string): ParsedDisplayedMoney | null {
  const raw = text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  if (raw === '' || /暂未接入|Not loaded yet|^—$/.test(raw)) return null

  const wan = raw.match(/(-)?¥?\s*([\d,]+(?:\.\d+)?)\s*万/)
  if (wan) {
    const negative = Boolean(wan[1]) || raw.startsWith('-')
    const amount = Number(wan[2]!.replace(/,/g, ''))
    if (!Number.isFinite(amount)) return null
    const cents = Math.round(amount * 1_000_000) * (negative ? -1 : 1)
    const decimals = (wan[2]!.split('.')[1] ?? '').length
    const compact = raw.includes('¥') && !/\s万/.test(raw)
    const slackCents = compact || decimals <= 1 ? 50_000 : 5_000
    return { cents, slackCents }
  }

  const yuan = raw.match(/(-)?¥\s*([\d,]+)(?:\.(\d{1,2}))?/)
  if (!yuan) return null
  const negative = Boolean(yuan[1]) || raw.trim().startsWith('-')
  const whole = Number(yuan[2]!.replace(/,/g, ''))
  if (!Number.isFinite(whole)) return null
  const fen = yuan[3] ? Number(yuan[3].padEnd(2, '0')) : 0
  if (!Number.isFinite(fen)) return null
  return { cents: (whole * 100 + fen) * (negative ? -1 : 1), slackCents: 0 }
}

export interface PaymentDomRow {
  readonly dueDateText: string
  readonly dueText: string
  readonly receivedText: string
  readonly outstandingText: string
}

export interface PaymentBackendRow {
  readonly dueDate: string
  readonly dueCents: number
  readonly receivedCents: number
  readonly outstandingCents: number
}

export function evaluatePaymentRowsMatch(
  domRows: readonly PaymentDomRow[],
  payments: readonly PaymentBackendRow[],
  formatMoney: (cents: number) => string,
): { readonly ok: boolean; readonly summary: string } {
  if (domRows.length !== payments.length) {
    return { ok: false, summary: `payRows=${domRows.length}/${payments.length}` }
  }
  for (let i = 0; i < payments.length; i += 1) {
    const backend = payments[i]!
    const dom = domRows[i]!
    if (!dom.dueDateText.includes(backend.dueDate)) {
      return { ok: false, summary: `row ${i} dueDate DOM=${JSON.stringify(dom.dueDateText)} backend=${backend.dueDate}` }
    }
    const expectedDue = formatMoney(backend.dueCents)
    const expectedReceived = formatMoney(backend.receivedCents)
    const expectedOutstanding = formatMoney(backend.outstandingCents)
    if (dom.dueText.trim() !== expectedDue) {
      return { ok: false, summary: `row ${i} due DOM=${JSON.stringify(dom.dueText)} backend=${expectedDue}` }
    }
    if (dom.receivedText.trim() !== expectedReceived) {
      return { ok: false, summary: `row ${i} received DOM=${JSON.stringify(dom.receivedText)} backend=${expectedReceived}` }
    }
    if (dom.outstandingText.trim() !== expectedOutstanding) {
      return { ok: false, summary: `row ${i} outstanding DOM=${JSON.stringify(dom.outstandingText)} backend=${expectedOutstanding}` }
    }
  }
  return { ok: true, summary: `payRows=${domRows.length} amounts match backend` }
}

export interface ProfitBridgeDomRow {
  readonly label: string
  readonly amountText: string
}

export function evaluateProfitBridgeConservation(
  rows: readonly ProfitBridgeDomRow[],
): { readonly ok: boolean; readonly summary: string } {
  if (rows.length !== 5) {
    return { ok: false, summary: `bridgeRows=${rows.length} (expect 5)` }
  }
  const parsed = rows.map((row) => parseDisplayedMoneyToCents(row.amountText))
  if (parsed.some((item) => item === null)) {
    return { ok: false, summary: `unparsed bridge amounts=${JSON.stringify(rows.map((row) => row.amountText))}` }
  }
  const [rev, direct, labor, other, net] = parsed as ParsedDisplayedMoney[]
  const otherCredit = /^\s*\+/.test(rows[3]!.label)
  const signedOther = otherCredit ? -other!.cents : other!.cents
  const delta = rev!.cents - direct!.cents - labor!.cents - signedOther - net!.cents
  const slack = rev!.slackCents + direct!.slackCents + labor!.slackCents + other!.slackCents + net!.slackCents
  const ok = Math.abs(delta) <= slack
  return {
    ok,
    summary: `conservation delta=${delta} slack=${slack} rev=${rev!.cents} direct=${direct!.cents} labor=${labor!.cents} other=${signedOther} net=${net!.cents}`,
  }
}

export type PartialTableFixtureId = 'v8-contracts-only' | 'v8-quotes-only' | 'v8-opps-only'

export interface PartialTableAvailability {
  readonly targets: boolean
  readonly opportunities: boolean
  readonly contracts: boolean
  readonly receivables: boolean
  readonly quotes: boolean
  readonly history: boolean
}

export interface PartialTableCashSummary {
  readonly receivedCents: number | null
  readonly scheduledOutstandingCents: number | null
  readonly overdueCents: number | null
  readonly unscheduledCents: number | null
  readonly negotiatingTotalCents: number | null
  readonly exploringTotalCents: number | null
  readonly activeContractTotalCents: number | null
}

const PARTIAL_TABLE_EXPECTED: Record<PartialTableFixtureId, PartialTableAvailability> = {
  'v8-contracts-only': {
    targets: false, opportunities: false, contracts: true, receivables: false, quotes: false, history: false,
  },
  'v8-quotes-only': {
    targets: false, opportunities: false, contracts: false, receivables: false, quotes: true, history: false,
  },
  'v8-opps-only': {
    targets: false, opportunities: true, contracts: false, receivables: false, quotes: false, history: false,
  },
}

export function evaluatePartialTableOracle(input: {
  readonly fixtureId: PartialTableFixtureId
  readonly snapshotOk: boolean
  readonly tableAvailability: PartialTableAvailability | Record<string, boolean> | undefined
  readonly cashSummary: PartialTableCashSummary | undefined
  readonly walletText: string
  readonly missingLabel: string
}): { readonly ok: boolean; readonly summary: string } {
  const expected = PARTIAL_TABLE_EXPECTED[input.fixtureId]
  const avail = input.tableAvailability
  const cash = input.cashSummary
  if (!input.snapshotOk || !avail || !cash) {
    return { ok: false, summary: `snapshotOk=${input.snapshotOk} avail=${JSON.stringify(avail)} cash=${JSON.stringify(cash)}` }
  }
  const availOk = (Object.keys(expected) as (keyof PartialTableAvailability)[])
    .every((key) => avail[key] === expected[key])
  const cashMissing =
    cash.receivedCents === null
    && cash.scheduledOutstandingCents === null
    && cash.overdueCents === null
    && cash.unscheduledCents === null
  const contractsOk = expected.contracts
    ? typeof cash.activeContractTotalCents === 'number'
    : cash.activeContractTotalCents === null
  const negotiatingOk = expected.opportunities || expected.quotes
    ? typeof cash.negotiatingTotalCents === 'number'
    : cash.negotiatingTotalCents === null
  const exploringOk = expected.opportunities
    ? typeof cash.exploringTotalCents === 'number'
    : cash.exploringTotalCents === null
  const walletHonest = input.walletText.includes(input.missingLabel) && !/(^|\s)¥0(\s|$)/.test(input.walletText)
  const ok = availOk && cashMissing && contractsOk && negotiatingOk && exploringOk && walletHonest
  return {
    ok,
    summary: `availOk=${availOk} cashMissing=${cashMissing} contractsOk=${contractsOk} negotiatingOk=${negotiatingOk} exploringOk=${exploringOk} walletHonest=${walletHonest} avail=${JSON.stringify(avail)} cash=${JSON.stringify(cash)} wallet=${JSON.stringify(input.walletText.slice(0, 120))}`,
  }
}

export interface ArchetypeDetailVisit {
  readonly id: string
  readonly clicked: boolean
  readonly detailReady: boolean
  readonly detailText: string
}

export function evaluateArchetypeDetailCycle(
  visits: readonly ArchetypeDetailVisit[],
  expectedIds: readonly string[],
): { readonly ok: boolean; readonly summary: string } {
  if (visits.length !== expectedIds.length) {
    return { ok: false, summary: `visited=${visits.length}/${expectedIds.length}` }
  }
  for (let i = 0; i < expectedIds.length; i += 1) {
    const expected = expectedIds[i]!
    const visit = visits[i]!
    if (visit.id !== expected || !visit.clicked || !visit.detailReady || visit.detailText.trim() === '') {
      return {
        ok: false,
        summary: `archetype ${expected} clicked=${visit.clicked} detailReady=${visit.detailReady} detailText=${JSON.stringify(visit.detailText.slice(0, 80))}`,
      }
    }
  }
  return { ok: true, summary: `rendered=${visits.length}/${expectedIds.length}` }
}

export interface ScrollabilitySample {
  readonly selector: string
  readonly scrollHeight: number
  readonly clientHeight: number
  readonly before: number
  readonly afterDown: number
  readonly afterUp: number
}

export function evaluateScrollabilityOracle(
  samples: readonly ScrollabilitySample[],
  minOverflowPx = 8,
  opts?: { readonly requireChecked?: boolean; readonly requireOverflow?: boolean },
): { readonly ok: boolean; readonly summary: string } {
  if (opts?.requireChecked && samples.length === 0) {
    return { ok: false, summary: 'scrollability audit checked 0 containers' }
  }
  const failures: string[] = []
  let checkedOverflowing = 0
  for (const s of samples) {
    if (s.scrollHeight <= s.clientHeight + minOverflowPx) continue
    checkedOverflowing += 1
    if (s.afterDown <= s.before) {
      failures.push(`${s.selector} did not scroll down (${s.before}->${s.afterDown}, ${s.scrollHeight}/${s.clientHeight})`)
    } else if (s.afterUp >= s.afterDown) {
      failures.push(`${s.selector} did not scroll back up (${s.afterDown}->${s.afterUp})`)
    }
  }
  if (opts?.requireOverflow && checkedOverflowing === 0) {
    return { ok: false, summary: `scrollability expected at least 1 overflowing container (checked ${samples.length})` }
  }
  return {
    ok: failures.length === 0,
    summary: failures.length === 0
      ? `scrollability ok (${checkedOverflowing}/${samples.length} overflowing container(s) moved down and back)`
      : failures.join('; '),
  }
}

export interface ViewportAndClipSample {
  readonly selector: string
  readonly present: boolean
  readonly width: number
  readonly height: number
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly viewportWidth: number
  readonly viewportHeight: number
  readonly clippedBy: string | null
}

export function evaluateViewportAndClipOracle(
  samples: readonly ViewportAndClipSample[],
): { readonly ok: boolean; readonly summary: string } {
  const failures: string[] = []
  for (const s of samples) {
    if (!s.present) {
      failures.push(`${s.selector} missing`)
      continue
    }
    if (s.width <= 0 || s.height <= 0) {
      failures.push(`${s.selector} zero area (${s.width}x${s.height})`)
      continue
    }
    const outOfViewport = s.left < -1
      || s.top < -1
      || s.right > s.viewportWidth + 1
      || s.bottom > s.viewportHeight + 1
    if (outOfViewport) {
      failures.push(`${s.selector} outside viewport ([${Math.round(s.left)},${Math.round(s.top)},${Math.round(s.right)},${Math.round(s.bottom)}] vs ${s.viewportWidth}x${s.viewportHeight})`)
    }
    if (s.clippedBy !== null) {
      failures.push(`${s.selector} clipped by ${s.clippedBy}`)
    }
  }
  return {
    ok: failures.length === 0,
    summary: failures.length === 0
      ? `viewport+clip ok (${samples.length} element(s) visible and unclipped)`
      : failures.join('; '),
  }
}

export interface SvgIconSample {
  readonly label: string
  readonly width: number
  readonly height: number
  readonly primitiveCount: number
}

export function evaluateEmptySvgOracle(
  samples: readonly SvgIconSample[],
): { readonly ok: boolean; readonly summary: string } {
  const failures: string[] = []
  for (const s of samples) {
    if (s.primitiveCount <= 0) {
      failures.push(`empty svg: ${s.label} (0 primitives)`)
    } else if (s.width <= 0 || s.height <= 0) {
      failures.push(`zero-area svg: ${s.label} (${s.width}x${s.height})`)
    }
  }
  return {
    ok: failures.length === 0,
    summary: failures.length === 0
      ? `svgs ok (${samples.length} icon(s) non-empty)`
      : failures.join('; '),
  }
}

export interface ContrastThresholdSample {
  readonly selector: string
  readonly text: string
  readonly fg: string
  readonly bg: string
  readonly ratio: number
}

export function evaluateContrastThresholdOracle(
  samples: readonly ContrastThresholdSample[],
  minRatio = 4.5,
): { readonly ok: boolean; readonly summary: string } {
  if (samples.length === 0) {
    return { ok: false, summary: 'contrast audit sampled 0 elements' }
  }
  const low = samples.filter((s) => !Number.isFinite(s.ratio) || s.ratio < minRatio)
  if (low.length > 0) {
    const detail = low
      .slice(0, 6)
      .map((s) => `${s.selector}("${s.text}")=${s.ratio}:1 (${s.fg} on ${s.bg})`)
      .join(', ')
    return { ok: false, summary: `contrast < ${minRatio}:1 (${low.length}/${samples.length}): ${detail}` }
  }
  const worst = Math.min(...samples.map((s) => s.ratio))
  return { ok: true, summary: `contrast ok (${samples.length} samples, min=${worst}:1 >= ${minRatio}:1)` }
}

export function evaluateHorizontalOverflowOracle(input: {
  readonly scrollWidth: number
  readonly clientWidth: number
  readonly mobileDrawerZ?: number | null
  readonly mobileNavZ?: number | null
}): { readonly ok: boolean; readonly summary: string } {
  const failures: string[] = []
  if (input.scrollWidth > input.clientWidth + 1) {
    failures.push(`horizontal overflow ${input.scrollWidth} > ${input.clientWidth}`)
  }
  if (
    typeof input.mobileDrawerZ === 'number'
    && typeof input.mobileNavZ === 'number'
    && input.mobileDrawerZ <= input.mobileNavZ
  ) {
    failures.push(`mobile drawer z-index ${input.mobileDrawerZ} <= mobile bottom nav z-index ${input.mobileNavZ}`)
  }
  return {
    ok: failures.length === 0,
    summary: failures.length === 0
      ? `overflow ok (${input.scrollWidth}/${input.clientWidth})`
      : failures.join('; '),
  }
}
