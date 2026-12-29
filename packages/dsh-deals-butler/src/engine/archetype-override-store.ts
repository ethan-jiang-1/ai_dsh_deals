/**
 * Backwards-compatible engine facade for the canonical Layer 1 override store
 * inside `engine/policy/lib/override-store.ts`.
 */
import type { getArchetypeOverrideHistory, saveArchetypeOverride } from './policy/store.ts'
export {
  OVERRIDE_HISTORY_LIMIT,
  getArchetypeOverrideHistory,
  resetArchetypeOverride,
  saveArchetypeOverride,
} from './policy/store.ts'
export { MAX_OVERRIDE_BYTES as MAX_STUDIO_OVERRIDE_FILE_BYTES } from './policy/values.ts'

export const OVERRIDE_SCHEMA_VERSION = 1 as const
export type SaveOverrideResult = Awaited<ReturnType<typeof saveArchetypeOverride>>
export type ArchetypeOverrideHistorySummary = NonNullable<
  Awaited<ReturnType<typeof getArchetypeOverrideHistory>>['fixed-delivery']
>
