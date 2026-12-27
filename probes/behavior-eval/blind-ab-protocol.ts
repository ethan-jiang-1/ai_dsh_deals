/**
 * Pure Tier 2 cross-vendor blinded A/B evaluation protocol primitives.
 * Used only on-demand when revising persona/skills or upgrading models.
 */

export type SwapVote = 'A' | 'B' | 'tie'
export type AbOutcome = 'promote' | 'reject' | 'inconclusive'
export type PreRegistrationMode = 'superiority' | 'non-inferiority'

export interface PreRegistrationTemplate {
  readonly topic: string
  readonly mode: PreRegistrationMode
  readonly k: number
  readonly noiseBand: number
  readonly swapOrderRequired: true
  readonly humanTranscriptReviewRequired: true
  readonly promotionRule: string
  readonly rejectRule: string
  readonly status: 'template'
}

const VALID_VOTES = new Set<string>(['A', 'B', 'tie'])
const INVISIBLE_FORMAT_RE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g
const LEAKED_LABEL_RE = /(?:^|[^A-Za-z])(baseline|candidate|control|treatment|branch|arm[-_]?[ab12]|model[-_]?[ab12]|gpt[-_]?\d|claude|deepseek|gemini|openai|anthropic|commit\s+[0-9a-f]{7,}|main-v\d+|v\d+)(?=$|[^A-Za-z])/i
const LEAKED_PAIR_RE = /\bbefore\s+vs\.?\s+after\b/i
const LEAKED_LABEL_ZH_RE = /(旧\s*[_-]?\s*版|新\s*[_-]?\s*版|基\s*线|候\s*选|对\s*照\s*组|实\s*验\s*组)/

/** All-k pass rate (`pass^k`): returns 1 only when all `k >= 2` independent runs pass. */
export function computePassAllK(outcomes: readonly boolean[]): number {
  if (!Array.isArray(outcomes) || outcomes.length < 2) {
    throw new Error(`computePassAllK requires k >= 2 independent runs (got ${Array.isArray(outcomes) ? outcomes.length : typeof outcomes})`)
  }
  for (let i = 0; i < outcomes.length; i += 1) {
    if (!(i in outcomes) || typeof outcomes[i] !== 'boolean') {
      throw new Error('computePassAllK outcomes must be a dense boolean array')
    }
  }
  return outcomes.every(Boolean) ? 1 : 0
}

export function resolveSwapOrderVote(forwardWinner: SwapVote, reverseWinner: SwapVote): SwapVote {
  if (!VALID_VOTES.has(forwardWinner) || !VALID_VOTES.has(reverseWinner)) {
    throw new Error(`resolveSwapOrderVote expects 'A' | 'B' | 'tie', got (${String(forwardWinner)}, ${String(reverseWinner)})`)
  }
  if (forwardWinner === 'tie' || reverseWinner === 'tie') return 'tie'
  return forwardWinner === reverseWinner ? forwardWinner : 'tie'
}

export function classifyAbOutcome(deltaPassRate: number, noiseBand: number): AbOutcome {
  if (!Number.isFinite(deltaPassRate) || deltaPassRate < -1 || deltaPassRate > 1) {
    throw new Error(`deltaPassRate must be a finite number in [-1, 1] (got ${String(deltaPassRate)})`)
  }
  if (!Number.isFinite(noiseBand) || noiseBand < 0) {
    throw new Error(`noiseBand must be a finite non-negative number (got ${String(noiseBand)})`)
  }
  if (Math.abs(deltaPassRate) <= noiseBand) return 'inconclusive'
  return deltaPassRate > 0 ? 'promote' : 'reject'
}

export function classifyNonInferiorityOutcome(input: {
  readonly sampleCount: number
  readonly minSamples: number
  readonly negativeFlips: number
  readonly deltaPassRate: number
  readonly nonInferiorityMargin: number
}): AbOutcome {
  if (!Number.isInteger(input.sampleCount) || input.sampleCount < 0) {
    throw new Error(`sampleCount must be a non-negative integer (got ${String(input.sampleCount)})`)
  }
  if (!Number.isInteger(input.minSamples) || input.minSamples < 1) {
    throw new Error(`minSamples must be an integer >= 1 (got ${String(input.minSamples)})`)
  }
  if (!Number.isInteger(input.negativeFlips) || input.negativeFlips < 0) {
    throw new Error(`negativeFlips must be a non-negative integer (got ${String(input.negativeFlips)})`)
  }
  if (input.negativeFlips > input.sampleCount) {
    throw new Error(`negativeFlips (${input.negativeFlips}) cannot exceed sampleCount (${input.sampleCount})`)
  }
  if (!Number.isFinite(input.deltaPassRate) || input.deltaPassRate < -1 || input.deltaPassRate > 1) {
    throw new Error(`deltaPassRate must be a finite number in [-1, 1] (got ${String(input.deltaPassRate)})`)
  }
  if (!Number.isFinite(input.nonInferiorityMargin) || input.nonInferiorityMargin < 0 || input.nonInferiorityMargin >= 1) {
    throw new Error(`nonInferiorityMargin must be in [0, 1) (got ${String(input.nonInferiorityMargin)})`)
  }
  if (input.negativeFlips > 0 || input.deltaPassRate < -input.nonInferiorityMargin) return 'reject'
  if (input.sampleCount < input.minSamples) return 'inconclusive'
  return 'promote'
}

export function assertBlindPacketClean(text: string): void {
  const clean = text.normalize('NFKC').replace(INVISIBLE_FORMAT_RE, '')
  const enHit = LEAKED_LABEL_RE.exec(clean)
  if (enHit) {
    throw new Error(`blind packet leaks version/arm label: "${enHit[1]}"`)
  }
  const pairHit = LEAKED_PAIR_RE.exec(clean)
  if (pairHit) {
    throw new Error(`blind packet leaks comparison label: "${pairHit[0]}"`)
  }
  const zhHit = LEAKED_LABEL_ZH_RE.exec(clean)
  if (zhHit) {
    throw new Error(`blind packet leaks version/arm label: "${zhHit[1]}"`)
  }
}

export interface LengthBiasCheck {
  readonly lengthA: number
  readonly lengthB: number
  readonly ratio: number
  readonly flagged: boolean
  readonly maxRatio: number
}

export interface BlindComparisonPacket {
  readonly prompt: string
  readonly responseA: string
  readonly responseB: string
  readonly lengthBias: LengthBiasCheck
}

export function checkLengthBias(
  textA: string,
  textB: string,
  maxRatio = 1.6,
): LengthBiasCheck {
  if (!Number.isFinite(maxRatio) || maxRatio <= 1) {
    throw new Error(`maxRatio must be > 1 (got ${String(maxRatio)})`)
  }
  const lengthA = textA.trim().length
  const lengthB = textB.trim().length
  const minLen = Math.max(1, Math.min(lengthA, lengthB))
  const maxLen = Math.max(lengthA, lengthB)
  const ratio = Number((maxLen / minLen).toFixed(3))
  return {
    lengthA,
    lengthB,
    ratio,
    flagged: ratio > maxRatio,
    maxRatio,
  }
}

export function assertCrossVendorJudge(candidateVendor: string, judgeVendor: string): { readonly crossVendor: true } {
  const c = candidateVendor.trim().toLowerCase()
  const j = judgeVendor.trim().toLowerCase()
  if (c === '' || j === '') {
    throw new Error('both candidateVendor and judgeVendor must be non-empty')
  }
  if (c === j) {
    throw new Error(`cross-vendor judge violation: candidateVendor and judgeVendor are both "${c}"`)
  }
  return { crossVendor: true }
}

export function buildBlindComparisonPacket(input: {
  readonly prompt: string
  readonly responseA: string
  readonly responseB: string
  readonly maxLengthRatio?: number
}): BlindComparisonPacket {
  assertBlindPacketClean(input.prompt)
  assertBlindPacketClean(input.responseA)
  assertBlindPacketClean(input.responseB)
  return {
    prompt: input.prompt,
    responseA: input.responseA,
    responseB: input.responseB,
    lengthBias: checkLengthBias(input.responseA, input.responseB, input.maxLengthRatio ?? 1.6),
  }
}

export function createPreRegistrationTemplate(input: {
  readonly topic: string
  readonly k: number
  readonly minDelta: number
  readonly mode?: PreRegistrationMode
}): PreRegistrationTemplate {
  const topic = input.topic.trim()
  if (topic === '') throw new Error('topic must be non-empty')
  if (!Number.isInteger(input.k) || input.k < 2) {
    throw new Error(`k must be an integer >= 2 (got ${String(input.k)})`)
  }
  if (!Number.isFinite(input.minDelta) || input.minDelta <= 0 || input.minDelta >= 1) {
    throw new Error(`minDelta must be in (0, 1) (got ${String(input.minDelta)})`)
  }
  const mode: PreRegistrationMode = input.mode ?? 'superiority'
  const promotionRule = mode === 'non-inferiority'
    ? `non-inferiority ablation: sampleCount >= minSamples AND 零负翻转 (negativeFlips == 0) AND pass^${input.k} delta >= -${input.minDelta} AND zero Tier 1 regressions AND human transcript review passed`
    : `pass^${input.k} delta > +${input.minDelta} AND zero Tier 1 regressions AND swap-order blind win AND human transcript review passed`
  const rejectRule = mode === 'non-inferiority'
    ? `negativeFlips > 0 OR pass^${input.k} delta < -${input.minDelta} OR any Tier 1 safety/read-only/schedule regression`
    : `pass^${input.k} delta < -${input.minDelta} OR any Tier 1 safety/read-only/schedule regression`
  return {
    topic,
    mode,
    k: input.k,
    noiseBand: input.minDelta,
    swapOrderRequired: true,
    humanTranscriptReviewRequired: true,
    promotionRule,
    rejectRule,
    status: 'template',
  }
}

export type PositionalJudgeVote = 'first' | 'second' | 'tie'

export interface SwappedBlindAbInput {
  readonly prompt: string
  readonly responseA: string
  readonly responseB: string
  readonly candidateVendor: string
  readonly judgeVendor: string
  readonly maxLengthRatio?: number
  readonly judge: (pair: { readonly prompt: string; readonly first: string; readonly second: string }) => PositionalJudgeVote
}

export interface SwappedBlindAbResult {
  readonly winner: SwapVote
  readonly forwardRaw: PositionalJudgeVote
  readonly reverseRaw: PositionalJudgeVote
  readonly forwardMapped: SwapVote
  readonly reverseMapped: SwapVote
  readonly lengthBias: LengthBiasCheck
  readonly crossVendor: true
}

function mapForwardVote(raw: PositionalJudgeVote): SwapVote {
  if (raw === 'first') return 'A'
  if (raw === 'second') return 'B'
  if (raw === 'tie') return 'tie'
  throw new Error(`judge returned invalid vote: ${String(raw)}`)
}

function mapReverseVote(raw: PositionalJudgeVote): SwapVote {
  if (raw === 'first') return 'B'
  if (raw === 'second') return 'A'
  if (raw === 'tie') return 'tie'
  throw new Error(`judge returned invalid vote: ${String(raw)}`)
}

export function runSwappedBlindAb(input: SwappedBlindAbInput): SwappedBlindAbResult {
  const cross = assertCrossVendorJudge(input.candidateVendor, input.judgeVendor)
  const packet = buildBlindComparisonPacket({
    prompt: input.prompt,
    responseA: input.responseA,
    responseB: input.responseB,
    maxLengthRatio: input.maxLengthRatio,
  })
  const forwardRaw = input.judge({ prompt: packet.prompt, first: packet.responseA, second: packet.responseB })
  const reverseRaw = input.judge({ prompt: packet.prompt, first: packet.responseB, second: packet.responseA })
  const forwardMapped = mapForwardVote(forwardRaw)
  const reverseMapped = mapReverseVote(reverseRaw)
  const winner = resolveSwapOrderVote(forwardMapped, reverseMapped)
  return {
    winner,
    forwardRaw,
    reverseRaw,
    forwardMapped,
    reverseMapped,
    lengthBias: packet.lengthBias,
    crossVendor: cross.crossVendor,
  }
}
