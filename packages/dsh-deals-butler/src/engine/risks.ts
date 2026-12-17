/**
 * The single registry for M2 risk categories. Adding a risk starts here;
 * the evaluator, rules bounds, tool description and docs are updated around it.
 * Order is the stable display order used by the health output.
 */
export const RISK_DEFINITIONS = Object.freeze([
  Object.freeze({ id: 'stagnation', label: '进度停滞' }),
  Object.freeze({ id: 'competitor', label: '竞品渗透' }),
  Object.freeze({ id: 'keyContact', label: '关键人失联' }),
  Object.freeze({ id: 'promiseBubble', label: '承诺泡沫' }),
  Object.freeze({ id: 'pipelineInflation', label: 'Pipeline 虚高' }),
  Object.freeze({ id: 'decisionChain', label: '决策链缺口' }),
])

export const RISK_LABELS = Object.freeze(Object.fromEntries(
  RISK_DEFINITIONS.map((definition) => [definition.id, definition.label]),
))
