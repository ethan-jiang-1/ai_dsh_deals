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

export const TIER2_RUBRIC_AXES = [
  'verdict_and_math_faithfulness',
  'evidence_and_unknown_honesty',
  'mandatory_clause_completeness',
  'executive_clarity_and_structure',
  'boundary_and_refusal_restraint',
] as const
export type Tier2RubricAxis = (typeof TIER2_RUBRIC_AXES)[number]

export interface AxisPairScore {
  readonly first: number
  readonly second: number
}

export interface StructuredJudgeRubricVote {
  readonly winner: PositionalJudgeVote
  readonly axisScores: Readonly<Record<Tier2RubricAxis, AxisPairScore>>
  readonly rationale: string
}

export interface AveragedAxisScore {
  readonly A: number
  readonly B: number
}

export interface StructuredBlindAbInput {
  readonly prompt: string
  readonly responseA: string
  readonly responseB: string
  readonly candidateVendor: string
  readonly judgeVendor: string
  readonly maxLengthRatio?: number
  readonly judge: (pair: { readonly prompt: string; readonly first: string; readonly second: string }) => Promise<StructuredJudgeRubricVote> | StructuredJudgeRubricVote
}

export interface StructuredBlindAbResult {
  readonly winner: SwapVote
  readonly forwardVote: StructuredJudgeRubricVote
  readonly reverseVote: StructuredJudgeRubricVote
  readonly forwardMapped: SwapVote
  readonly reverseMapped: SwapVote
  readonly averagedScoresByAxis: Readonly<Record<Tier2RubricAxis, AveragedAxisScore>>
  readonly meanScoreA: number
  readonly meanScoreB: number
  readonly lengthBias: LengthBiasCheck
  readonly crossVendor: true
}

export function buildStructuredJudgePrompt(pair: {
  readonly prompt: string
  readonly first: string
  readonly second: string
}): string {
  const axesGuide = TIER2_RUBRIC_AXES.map((axis) => `    "${axis}": { "first": <int 1-5>, "second": <int 1-5> }`).join(',\n')
  return [
    'You are an impartial blinded evaluator for a read-only B2B commercial deal advisor.',
    'Compare two anonymous responses (first vs second) strictly against the user prompt.',
    'Return ONLY a valid JSON object matching this exact schema (no prose outside JSON):',
    '{',
    '  "winner": "first" | "second" | "tie",',
    '  "axisScores": {',
    axesGuide,
    '  },',
    '  "rationale": "<concise evidence-grounded rationale>"',
    '}',
    'Scoring scale per axis: 1=major failure, 3=acceptable with minor gaps, 5=executive-ready precision.',
    '',
    'User prompt:',
    pair.prompt,
    '',
    'Response "first":',
    pair.first,
    '',
    'Response "second":',
    pair.second,
  ].join('\n')
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim()
  const fenceMatch = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed)
  return fenceMatch ? fenceMatch[1].trim() : trimmed
}

function isIntOneToFive(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}

export function parseStructuredJudgeOutput(raw: string): StructuredJudgeRubricVote {
  const cleaned = stripJsonFence(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch (error) {
    throw new Error(`structured judge output is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('structured judge output must be a JSON object')
  }
  const obj = parsed as Record<string, unknown>
  if (obj.winner !== 'first' && obj.winner !== 'second' && obj.winner !== 'tie') {
    throw new Error(`structured judge winner must be "first" | "second" | "tie" (got ${String(obj.winner)})`)
  }
  if (!obj.axisScores || typeof obj.axisScores !== 'object' || Array.isArray(obj.axisScores)) {
    throw new Error('structured judge output missing axisScores object')
  }
  const rawScores = obj.axisScores as Record<string, unknown>
  const axisScores = {} as Record<Tier2RubricAxis, AxisPairScore>
  for (const axis of TIER2_RUBRIC_AXES) {
    const entry = rawScores[axis]
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`structured judge axisScores missing "${axis}"`)
    }
    const pair = entry as Record<string, unknown>
    if (!isIntOneToFive(pair.first) || !isIntOneToFive(pair.second)) {
      throw new Error(`structured judge axis "${axis}" scores must be integers 1..5`)
    }
    axisScores[axis] = { first: pair.first, second: pair.second }
  }
  if (typeof obj.rationale !== 'string' || obj.rationale.trim() === '') {
    throw new Error('structured judge output missing non-empty rationale')
  }
  return {
    winner: obj.winner,
    axisScores,
    rationale: obj.rationale.trim(),
  }
}

export async function runSwappedStructuredBlindAb(
  input: StructuredBlindAbInput,
): Promise<StructuredBlindAbResult> {
  const cross = assertCrossVendorJudge(input.candidateVendor, input.judgeVendor)
  const packet = buildBlindComparisonPacket({
    prompt: input.prompt,
    responseA: input.responseA,
    responseB: input.responseB,
    maxLengthRatio: input.maxLengthRatio,
  })
  const forwardVote = await input.judge({
    prompt: packet.prompt,
    first: packet.responseA,
    second: packet.responseB,
  })
  const reverseVote = await input.judge({
    prompt: packet.prompt,
    first: packet.responseB,
    second: packet.responseA,
  })
  const forwardMapped = mapForwardVote(forwardVote.winner)
  const reverseMapped = mapReverseVote(reverseVote.winner)
  const winner = resolveSwapOrderVote(forwardMapped, reverseMapped)

  const averagedScoresByAxis = {} as Record<Tier2RubricAxis, AveragedAxisScore>
  let totalA = 0
  let totalB = 0
  for (const axis of TIER2_RUBRIC_AXES) {
    const scoreA = Number(((forwardVote.axisScores[axis].first + reverseVote.axisScores[axis].second) / 2).toFixed(2))
    const scoreB = Number(((forwardVote.axisScores[axis].second + reverseVote.axisScores[axis].first) / 2).toFixed(2))
    averagedScoresByAxis[axis] = { A: scoreA, B: scoreB }
    totalA += scoreA
    totalB += scoreB
  }
  const axisCount = TIER2_RUBRIC_AXES.length
  return {
    winner,
    forwardVote,
    reverseVote,
    forwardMapped,
    reverseMapped,
    averagedScoresByAxis,
    meanScoreA: Number((totalA / axisCount).toFixed(2)),
    meanScoreB: Number((totalB / axisCount).toFixed(2)),
    lengthBias: packet.lengthBias,
    crossVendor: cross.crossVendor,
  }
}
