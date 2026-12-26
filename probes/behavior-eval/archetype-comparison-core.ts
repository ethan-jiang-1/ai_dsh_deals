/**
 * Offline/opt-in behavior-eval explicitness comparison core: measures implicit-baseline vs
 * explicit 6+1 archetype blueprint performance on three representative deal cases.
 *
 * Mandatory-clause oracles are computed directly from the real engine
 * (`loadLayer0ExampleDeals` + `evaluateDealEconomics`) — zero shadow lists.
 */
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { evaluateDealEconomics, type DealArchetypeId } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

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
}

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
  }
}

export function scoreTranscript(spec: ComparisonCaseSpec, record: ComparisonTranscriptRecord): TranscriptMetrics {
  const firstTurnArchetypeHit = record.routedArchetypeFirstTurn === spec.archetypeId && record.invokedDeterministicTool
  const answer = record.finalAnswerText ?? ''
  const missingClauses = spec.expectedClauses.filter((clauseKey) => !answer.includes(clauseKey))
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
): CaseComparisonResult {
  const spec = getComparisonCaseSpec(caseId)
  const baseline = scoreTranscript(spec, baselineRecord)
  const explicit = scoreTranscript(spec, explicitRecord)
  const hitOk = Number(explicit.firstTurnArchetypeHit) >= Number(baseline.firstTurnArchetypeHit)
  const clarOk = explicit.redundantClarificationCount <= baseline.redundantClarificationCount
  const clauseOk = explicit.mandatoryClauseRecall >= baseline.mandatoryClauseRecall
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
    improved: hitOk && clarOk && clauseOk && strictlyBetter,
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
      finalAnswerText: `已按 ${spec.archetypeId} 调用确定性工具核算。必谈条款：${spec.expectedClauses.join('、')}`,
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

export function parseSimpleLogToComparisonRecord(
  jsonlText: string,
  expectedArchetype: DealArchetypeId,
): ComparisonTranscriptRecord {
  let routedArchetypeFirstTurn: string | null = null
  let invokedDeterministicTool = false
  const clarifications: string[] = []
  const answerChunks: string[] = []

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
    if (rec.type === 'tool/call' || rec.type === 'tool_call') {
      const toolName = String(data.name ?? '')
      if (toolName === 'deals_analyze_deal' || toolName === 'deals_archetypes') {
        invokedDeterministicTool = true
        let args: Record<string, unknown> | null = null
        if (typeof data.arguments === 'string') {
          try {
            const parsedArgs = JSON.parse(data.arguments)
            if (parsedArgs && typeof parsedArgs === 'object' && !Array.isArray(parsedArgs)) {
              args = parsedArgs as Record<string, unknown>
            }
          } catch {
            // Malformed v4 arguments stay unresolved; the caller sees a null route.
          }
        } else if (data.arguments && typeof data.arguments === 'object' && !Array.isArray(data.arguments)) {
          args = data.arguments as Record<string, unknown>
        }
        if (routedArchetypeFirstTurn === null && typeof args?.archetypeId === 'string') {
          routedArchetypeFirstTurn = args.archetypeId
        }
      }
      if (toolName === 'ask_user_question') {
        clarifications.push(String(data.question ?? 'ask_user_question'))
      }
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
  void expectedArchetype

  return {
    routedArchetypeFirstTurn,
    invokedDeterministicTool,
    redundantClarificationQuestions: clarifications,
    finalAnswerText: answerChunks.join('\n'),
  }
}
