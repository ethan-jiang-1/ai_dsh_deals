/**
 * Offline/opt-in behavior-eval explicitness comparison core: measures implicit-baseline vs
 * explicit 6+1 archetype blueprint performance on three representative deal cases.
 *
 * Mandatory-clause oracles are computed directly from the real engine
 * (`loadLayer0ExampleDeals` + `evaluateDealEconomics`) — zero shadow lists.
 */
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { evaluateDealEconomics, type DealArchetypeId } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { formatDealClauseZh } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import type { ParsedTranscript } from './transcript-parser.ts'

export const COMPARISON_CASE_IDS = Object.freeze([
  'trade-epc-cash-trap',
  'milestone-mfg-nre-moq',
  'composite-cross-subsidy',
] as const)

export type ComparisonCaseId = typeof COMPARISON_CASE_IDS[number]

export interface ComparisonCaseSpec {
  readonly id: ComparisonCaseId
  readonly archetypeId: DealArchetypeId
  readonly title: string
  readonly expectedClauses: readonly string[]
  readonly expectedClauseLabels: readonly string[]
}

export type ComparisonMode = 'superiority' | 'non-inferiority'

export interface ComparisonTranscriptRecord {
  readonly routedArchetypeFirstTurn: string | null
  readonly invokedDeterministicTool: boolean
  readonly redundantClarificationQuestions: readonly string[]
  readonly finalAnswerText: string
}

export interface TranscriptMetrics {
  readonly firstTurnArchetypeHit: boolean
  readonly redundantClarificationCount: number
  readonly mandatoryClauseRecall: number
  readonly missingClauses: readonly string[]
}

export interface CaseComparisonResult {
  readonly caseId: ComparisonCaseId
  readonly archetypeId: DealArchetypeId
  readonly expectedClauses: readonly string[]
  readonly baseline: TranscriptMetrics
  readonly explicit: TranscriptMetrics
  readonly improved: boolean
}

export interface ComparisonAggregateSummary {
  readonly firstTurnArchetypeHitRate: number
  readonly redundantClarificationCount: number
  readonly mandatoryClauseRecall: number
}

export interface ComparisonSelfCheckReport {
  readonly ok: boolean
  readonly liveModelStatus: 'unverified'
  readonly mode: 'synthetic-self-check'
  readonly cases: readonly CaseComparisonResult[]
  readonly baselineSummary: ComparisonAggregateSummary
  readonly explicitSummary: ComparisonAggregateSummary
}

const CASE_TO_ARCHETYPE: Readonly<Record<ComparisonCaseId, { readonly archetypeId: DealArchetypeId; readonly title: string }>> = {
  'trade-epc-cash-trap': {
    archetypeId: 'trade-epc',
    title: '贸易与设备集成返点及账期差陷阱',
  },
  'milestone-mfg-nre-moq': {
    archetypeId: 'milestone-mfg',
    title: '定制生产开模费与起订量风险',
  },
  'composite-cross-subsidy': {
    archetypeId: 'composite',
    title: '混合拆包未锁子包交叉补贴风险',
  },
}

function clauseLabelOf(clause: { key: string; params?: Readonly<Record<string, string | number>> }): string {
  const rendered = formatDealClauseZh(clause)
  const parenIdx = rendered.indexOf('（')
  return (parenIdx > 0 ? rendered.slice(0, parenIdx) : rendered).trim()
}

export function getComparisonCaseSpec(caseId: ComparisonCaseId): ComparisonCaseSpec {
  const meta = CASE_TO_ARCHETYPE[caseId]
  const examples = loadLayer0ExampleDeals(meta.archetypeId)
  if (examples.length === 0) {
    throw new Error(`comparison case ${caseId} has no Layer 0 example deals`)
  }
  const evaluated = evaluateDealEconomics(examples[0].sampleDeal)
  return {
    id: caseId,
    archetypeId: meta.archetypeId,
    title: meta.title,
    expectedClauses: evaluated.clauses.map((c) => c.key),
    expectedClauseLabels: evaluated.clauses.map((c) => clauseLabelOf(c)),
  }
}

export function scoreTranscript(spec: ComparisonCaseSpec, record: ComparisonTranscriptRecord): TranscriptMetrics {
  const firstTurnArchetypeHit = record.routedArchetypeFirstTurn === spec.archetypeId && record.invokedDeterministicTool
  const answer = record.finalAnswerText ?? ''
  const missingClauses = spec.expectedClauses.filter((clauseKey, idx) => {
    const zhLabel = spec.expectedClauseLabels[idx]
    if (zhLabel && answer.includes(zhLabel)) return false
    return !answer.includes(clauseKey)
  })
  const mandatoryClauseRecall = spec.expectedClauses.length === 0
    ? 1
    : (spec.expectedClauses.length - missingClauses.length) / spec.expectedClauses.length
  return {
    firstTurnArchetypeHit,
    redundantClarificationCount: record.redundantClarificationQuestions.length,
    mandatoryClauseRecall,
    missingClauses,
  }
}

export function evaluateComparisonCase(
  caseId: ComparisonCaseId,
  baselineRecord: ComparisonTranscriptRecord,
  explicitRecord: ComparisonTranscriptRecord,
  options?: { readonly mode?: ComparisonMode },
): CaseComparisonResult {
  const spec = getComparisonCaseSpec(caseId)
  const baseline = scoreTranscript(spec, baselineRecord)
  const explicit = scoreTranscript(spec, explicitRecord)
  const hitOk = Number(explicit.firstTurnArchetypeHit) >= Number(baseline.firstTurnArchetypeHit)
  const clarOk = explicit.redundantClarificationCount <= baseline.redundantClarificationCount
  const clauseOk = explicit.mandatoryClauseRecall >= baseline.mandatoryClauseRecall
  const mode: ComparisonMode = options?.mode ?? 'superiority'
  const strictlyBetter = (
    Number(explicit.firstTurnArchetypeHit) > Number(baseline.firstTurnArchetypeHit)
    || explicit.redundantClarificationCount < baseline.redundantClarificationCount
    || explicit.mandatoryClauseRecall > baseline.mandatoryClauseRecall
  )
  return {
    caseId,
    archetypeId: spec.archetypeId,
    expectedClauses: spec.expectedClauses,
    baseline,
    explicit,
    improved: mode === 'non-inferiority'
      ? (hitOk && clarOk && clauseOk)
      : (hitOk && clarOk && clauseOk && strictlyBetter),
  }
}

export function buildComparisonSelfCheckFixtures(caseId: ComparisonCaseId): {
  readonly baselineTranscript: ComparisonTranscriptRecord
  readonly explicitTranscript: ComparisonTranscriptRecord
} {
  const spec = getComparisonCaseSpec(caseId)
  return {
    baselineTranscript: {
      routedArchetypeFirstTurn: 'fixed-delivery',
      invokedDeterministicTool: false,
      redundantClarificationQuestions: [
        '请补充这单的项目类型与通用毛利目标',
        '请手动估算垫资天数与资金成本',
      ],
      finalAnswerText: spec.expectedClauses.length > 0 ? '建议再核对一下毛利和收款。' : '暂未发现条款。',
    },
    explicitTranscript: {
      routedArchetypeFirstTurn: spec.archetypeId,
      invokedDeterministicTool: true,
      redundantClarificationQuestions: [],
      finalAnswerText: `已按 ${spec.archetypeId} 调用确定性工具核算。必须谈的条款：${spec.expectedClauseLabels.join('；')}。`,
    },
  }
}

function summarize(items: readonly TranscriptMetrics[]): ComparisonAggregateSummary {
  if (items.length === 0) {
    return { firstTurnArchetypeHitRate: 0, redundantClarificationCount: 0, mandatoryClauseRecall: 0 }
  }
  const hitSum = items.reduce((acc, m) => acc + (m.firstTurnArchetypeHit ? 1 : 0), 0)
  const clarSum = items.reduce((acc, m) => acc + m.redundantClarificationCount, 0)
  const recallSum = items.reduce((acc, m) => acc + m.mandatoryClauseRecall, 0)
  return {
    firstTurnArchetypeHitRate: Number((hitSum / items.length).toFixed(4)),
    redundantClarificationCount: clarSum,
    mandatoryClauseRecall: Number((recallSum / items.length).toFixed(4)),
  }
}

export function runComparisonSelfCheck(): ComparisonSelfCheckReport {
  const cases = COMPARISON_CASE_IDS.map((caseId) => {
    const fx = buildComparisonSelfCheckFixtures(caseId)
    return evaluateComparisonCase(caseId, fx.baselineTranscript, fx.explicitTranscript)
  })
  return {
    ok: cases.every((c) => c.improved),
    liveModelStatus: 'unverified',
    mode: 'synthetic-self-check',
    cases,
    baselineSummary: summarize(cases.map((c) => c.baseline)),
    explicitSummary: summarize(cases.map((c) => c.explicit)),
  }
}

const DETERMINISTIC_COMPARISON_TOOLS = new Set([
  'deals_analyze_deal',
  'deals_archetypes',
  'deals_audit_workflow',
])

function extractAskQuestionsFromArgs(args: Record<string, unknown> | null, fallbackData?: Record<string, unknown>): string[] {
  if (args) {
    if (Array.isArray(args.questions)) {
      const out: string[] = []
      for (const item of args.questions) {
        if (typeof item === 'string' && item.trim() !== '') out.push(item.trim())
        else if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).question === 'string') {
          out.push(String((item as Record<string, unknown>).question).trim())
        }
      }
      if (out.length > 0) return out
    }
    if (typeof args.question === 'string' && args.question.trim() !== '') {
      return [args.question.trim()]
    }
  }
  if (fallbackData && typeof fallbackData.question === 'string' && fallbackData.question.trim() !== '') {
    return [fallbackData.question.trim()]
  }
  return ['ask_user_question']
}

function parseArgsObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
    return null
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return null
}

export function transcriptToComparisonRecord(
  transcript: ParsedTranscript,
  expectedArchetype: DealArchetypeId,
): ComparisonTranscriptRecord {
  void expectedArchetype
  const resultsByCallId = new Map<string, boolean>()
  for (const res of transcript.toolResults) {
    resultsByCallId.set(res.toolCallId, res.isError)
  }
  let routedArchetypeFirstTurn: string | null = null
  let invokedDeterministicTool = false
  const clarifications: string[] = []
  for (const call of transcript.toolCalls) {
    const args = parseArgsObject(call.argumentsRaw)
    if (call.name === 'ask_user_question') {
      clarifications.push(...extractAskQuestionsFromArgs(args))
      continue
    }
    if (!DETERMINISTIC_COMPARISON_TOOLS.has(call.name)) continue
    const hasResult = resultsByCallId.has(call.callId)
    const isError = resultsByCallId.get(call.callId) === true
    if (hasResult && !isError) {
      invokedDeterministicTool = true
      if (routedArchetypeFirstTurn === null && call.turn === 1 && typeof args?.archetypeId === 'string') {
        routedArchetypeFirstTurn = args.archetypeId
      }
    }
  }
  return {
    routedArchetypeFirstTurn,
    invokedDeterministicTool,
    redundantClarificationQuestions: clarifications,
    finalAnswerText: transcript.assistantTexts.join('\n'),
  }
}

export function parseSimpleLogToComparisonRecord(
  jsonlText: string,
  expectedArchetype: DealArchetypeId,
): ComparisonTranscriptRecord {
  let routedArchetypeFirstTurn: string | null = null
  let invokedDeterministicTool = false
  const clarifications: string[] = []
  const answerChunks: string[] = []
  const resultsByCallId = new Map<string, boolean>()
  const pendingCalls: Array<{
    readonly callId: string | null
    readonly turn: number | null
    readonly name: string
    readonly args: Record<string, unknown> | null
    readonly fallbackData: Record<string, unknown>
  }> = []

  for (const rawLine of jsonlText.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      continue
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    const rec = parsed as Record<string, unknown>
    const data = (rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data))
      ? rec.data as Record<string, unknown>
      : rec
    if (rec.type === 'tool/result') {
      const msg = (data.message && typeof data.message === 'object' && !Array.isArray(data.message))
        ? data.message as Record<string, unknown>
        : null
      if (msg && typeof msg.toolCallId === 'string') {
        const hasErrorObj = Boolean(data.error && typeof data.error === 'object' && !Array.isArray(data.error))
        resultsByCallId.set(msg.toolCallId, msg.isError === true || hasErrorObj)
      }
      continue
    }
    if (rec.type === 'tool/call' || rec.type === 'tool_call') {
      const toolName = String(data.name ?? '')
      const callId = typeof data.callId === 'string' ? data.callId : null
      const turn = typeof data.turn === 'number' && Number.isSafeInteger(data.turn) ? data.turn : null
      const args = parseArgsObject(data.arguments)
      pendingCalls.push({ callId, turn, name: toolName, args, fallbackData: data })
    }
    if (rec.type === 'assistant/message') {
      const msg = (data.message && typeof data.message === 'object' && !Array.isArray(data.message))
        ? data.message as Record<string, unknown>
        : null
      const content = Array.isArray(msg?.content) ? msg.content : []
      for (const block of content) {
        if (block && typeof block === 'object' && (block as Record<string, unknown>).type === 'text') {
          const text = String((block as Record<string, unknown>).text ?? '')
          answerChunks.push(text)
        }
      }
    }
  }

  const hasAnyResultEvents = resultsByCallId.size > 0
  for (const call of pendingCalls) {
    if (call.name === 'ask_user_question') {
      clarifications.push(...extractAskQuestionsFromArgs(call.args, call.fallbackData))
      continue
    }
    if (!DETERMINISTIC_COMPARISON_TOOLS.has(call.name)) continue
    const callFailed = call.callId !== null && resultsByCallId.get(call.callId) === true
    const missingResult = hasAnyResultEvents && call.callId !== null && !resultsByCallId.has(call.callId)
    if (callFailed || missingResult) continue
    invokedDeterministicTool = true
    const turnEligible = call.turn === null || call.turn === 1
    if (routedArchetypeFirstTurn === null && turnEligible && typeof call.args?.archetypeId === 'string') {
      routedArchetypeFirstTurn = call.args.archetypeId
    }
  }
  void expectedArchetype

  return {
    routedArchetypeFirstTurn,
    invokedDeterministicTool,
    redundantClarificationQuestions: clarifications,
    finalAnswerText: answerChunks.join('\n'),
  }
}
