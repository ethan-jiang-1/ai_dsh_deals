/**
 * Zero-import single source of truth for behavior-eval scenario IDs.
 * Shared cleanly by `checks/rules/behavior-eval-evidence.ts`,
 * `tools/governance/behavior-eval-evidence.ts`, and
 * `probes/behavior-eval/scenario-ids.ts` without pulling gate/CLI logic into
 * probes or violating `tools/ !-> probes/`.
 */
export const SCENARIO_IDS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'N1', 'N2', 'U1', 'U2'] as const
export type ScenarioId = (typeof SCENARIO_IDS)[number]
