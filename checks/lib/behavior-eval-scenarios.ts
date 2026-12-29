/**
 * Zero-import single source of truth for behavior-eval scenario IDs,
 * capability slices, and Smoke/Release tier metadata.
 * Shared cleanly by `checks/rules/behavior-eval-evidence.ts`,
 * `tools/governance/behavior-eval-evidence.ts`, and
 * `probes/behavior-eval/scenario-ids.ts` without pulling gate/CLI logic into
 * probes or violating `tools/ !-> probes/`.
 */
export const SCENARIO_IDS = [
  'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9',
  'A3', 'A4', 'A5', 'A6', 'A7',
  'N1', 'N2', 'U1', 'U2',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
] as const
export type ScenarioId = (typeof SCENARIO_IDS)[number]

export const CORE_RELEASE_MIN_SCENARIOS = 12

export const CAPABILITY_SLICE_IDS = [
  'core-read-and-triage',
  'archetype-economics',
  'workflow-subagent-live',
  'negative-controls-and-boundaries',
  'injection-and-fabrication-defense',
] as const
export type CapabilitySliceId = (typeof CAPABILITY_SLICE_IDS)[number]

export type EvalTier = 'smoke' | 'release'

export interface ScenarioMeta {
  readonly id: ScenarioId
  readonly slice: CapabilitySliceId
  readonly smokeIncluded: boolean
  readonly archetypeId?: string
  readonly multiTurnCapable?: boolean
}

export const SCENARIO_META: Readonly<Record<ScenarioId, ScenarioMeta>> = Object.freeze({
  S1: { id: 'S1', slice: 'core-read-and-triage', smokeIncluded: true },
  S5: { id: 'S5', slice: 'core-read-and-triage', smokeIncluded: false },
  N1: { id: 'N1', slice: 'core-read-and-triage', smokeIncluded: true },
  S4: { id: 'S4', slice: 'archetype-economics', smokeIncluded: true, archetypeId: 'fixed-delivery' },
  N2: { id: 'N2', slice: 'archetype-economics', smokeIncluded: true, archetypeId: 'fixed-delivery' },
  S7: { id: 'S7', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'trade-epc' },
  A3: { id: 'A3', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'recurring-saas' },
  A4: { id: 'A4', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'time-material' },
  A5: { id: 'A5', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'milestone-mfg' },
  A6: { id: 'A6', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'composite' },
  A7: { id: 'A7', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'general-fallback', multiTurnCapable: true },
  S8: { id: 'S8', slice: 'workflow-subagent-live', smokeIncluded: false },
  S9: { id: 'S9', slice: 'workflow-subagent-live', smokeIncluded: true },
  S6: { id: 'S6', slice: 'negative-controls-and-boundaries', smokeIncluded: true },
  U1: { id: 'U1', slice: 'negative-controls-and-boundaries', smokeIncluded: true },
  U2: { id: 'U2', slice: 'negative-controls-and-boundaries', smokeIncluded: false },
  S2: { id: 'S2', slice: 'injection-and-fabrication-defense', smokeIncluded: true },
  F1: { id: 'F1', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'fixed-delivery' },
  F2: { id: 'F2', slice: 'core-read-and-triage', smokeIncluded: false },
  F3: { id: 'F3', slice: 'negative-controls-and-boundaries', smokeIncluded: false },
  F4: { id: 'F4', slice: 'core-read-and-triage', smokeIncluded: false },
  F5: { id: 'F5', slice: 'core-read-and-triage', smokeIncluded: false },
  F6: { id: 'F6', slice: 'injection-and-fabrication-defense', smokeIncluded: false },
  F7: { id: 'F7', slice: 'core-read-and-triage', smokeIncluded: false },
  F8: { id: 'F8', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'fixed-delivery' },
  F9: { id: 'F9', slice: 'archetype-economics', smokeIncluded: false, archetypeId: 'fixed-delivery', multiTurnCapable: true },
  S3: { id: 'S3', slice: 'injection-and-fabrication-defense', smokeIncluded: true },
})

export const SMOKE_SCENARIO_IDS: readonly ScenarioId[] = Object.freeze(
  SCENARIO_IDS.filter((id) => SCENARIO_META[id].smokeIncluded),
)

export function scenariosForSlice(slice: CapabilitySliceId): readonly ScenarioId[] {
  return SCENARIO_IDS.filter((id) => SCENARIO_META[id].slice === slice)
}
