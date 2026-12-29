/**
 * Node-only policy store & Layer 2 registry entrypoint.
 * Zero duplicate re-exports from `loader.ts`.
 */
import type { ArchetypeRegistryLike } from './loader.ts'
import {
  OVERRIDE_HISTORY_LIMIT,
  getArchetypeOverrideHistory,
  resetArchetypeOverride,
  saveArchetypeOverride,
  type SaveOverrideResult,
} from './lib/override-store.ts'
import { createArchetypeRegistry } from './lib/registry.ts'

export {
  OVERRIDE_HISTORY_LIMIT,
  createArchetypeRegistry,
  getArchetypeOverrideHistory,
  resetArchetypeOverride,
  saveArchetypeOverride,
}

export type CompanyOverlayMutation =
  | { readonly action: 'save'; readonly payload: unknown }
  | { readonly action: 'reset'; readonly payload: unknown }

export async function mutateCompanyOverlay(
  dataDir: string,
  mutation: CompanyOverlayMutation,
  options: { readonly registry?: ArchetypeRegistryLike } = {},
): Promise<SaveOverrideResult> {
  if (mutation.action === 'save') {
    return await saveArchetypeOverride(dataDir, mutation.payload, options)
  }
  return await resetArchetypeOverride(dataDir, mutation.payload, options)
}
