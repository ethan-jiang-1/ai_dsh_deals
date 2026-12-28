/**
 * Full Node-only policy store entrypoint combining blueprint loading,
 * projection, and unified atomic `mutateCompanyOverlay()`.
 */
import type { DealsArchetypeRegistry } from '../archetype-registry.ts'
import {
  resetArchetypeOverride,
  saveArchetypeOverride,
  type SaveOverrideResult,
} from '../archetype-override-store.ts'

export {
  buildArchetypeProjection,
  computeArchetypeOverlayStamp,
  hasSymlinkSegmentSync,
  loadArchetypeBlueprints,
  loadLayer0ExampleDeals,
  resolveLayer0ArchetypesDir,
  resolveSafeOverlayDirSync,
  type ArchetypeRegistryLike,
  type ArchetypeRegistrySnapshotLike,
  type Layer2ArchetypeOverride,
  type LoadArchetypeOptions,
  type LoadedArchetypesBundle,
} from './loader.ts'

export type CompanyOverlayMutation =
  | { readonly action: 'save'; readonly payload: unknown }
  | { readonly action: 'reset'; readonly payload: unknown }

export async function mutateCompanyOverlay(
  dataDir: string,
  mutation: CompanyOverlayMutation,
  options: { readonly registry?: DealsArchetypeRegistry } = {},
): Promise<SaveOverrideResult> {
  if (mutation.action === 'save') {
    return await saveArchetypeOverride(dataDir, mutation.payload, options)
  }
  return await resetArchetypeOverride(dataDir, mutation.payload, options)
}
