/**
 * Browser-safe public entrypoint for the `policy` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2: each public entry <=15 exports. Main entry exposes the policy
 * effective/evaluator API (15); values/types live on narrow sibling entries.
 */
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
