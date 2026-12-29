/**
 * Browser-safe public entrypoint for the `policy` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2 narrowing: 64 → 40 exported slots by deleting unimported re-exports
 * (callers still enter through this public entry; no deep imports added).
 */
export {
  ALLOWED_OVERRIDE_FILES,
  ARCHETYPE_DIR_SLUGS,
  ARCHETYPE_THRESHOLD_LIMITS,
  MAX_OVERRIDE_BYTES,
  SLUG_TO_ARCHETYPE_ID,
  assertValidEvaluationResult,
  isPlainRecord,
  normalizeCanonicalDealInput,
  resolveArchetypeIdAlias,
  sanitizeShortLabel,
  validateBuiltinClauseCatalogEntry,
  validateClauseRule,
  validateCostAdjuster,
  validatePredicate,
  type ArchetypeProjection,
  type ArchetypeProjectionItem,
  type DealArchetypeBlueprintRecord,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type ExampleDealSpec,
  type ThresholdRange,
  type WorkflowExecutorKind,
  type WorkflowProjectionItem,
  type WorkflowSpec,
  type WorkflowStageId,
} from './lib/types-and-aliases.ts'

export {
  FIXED_DELIVERY_THRESHOLD_KEYS,
  MARGIN_THRESHOLD_KEYS,
  SAAS_THRESHOLD_KEYS,
  TRADE_EPC_THRESHOLD_KEYS,
  applyEffectivePolicyToInput,
  buildArchetypeOverrideFiles,
  collectExplicitCompositeSubKeysFromDeal,
  collectExplicitThresholdKeysFromDeal,
  extractBlueprintOverlay,
  isBlueprintCustomized,
  resolveEffectivePolicy,
} from './lib/effective-policy.ts'

export {
  evaluateDealWithBlueprint,
  evaluateDealWithPolicy,
  runMoqStressSweep,
  type MoqStressScenario,
} from './lib/evaluator.ts'
