/**
 * Node-only blueprint loader entrypoint for the `policy` deep module.
 * Kept separate from `store.ts` so `archetype-override-store.ts` stays strictly acyclic.
 */
export {
  computeArchetypeOverlayStamp,
  hasSymlinkSegmentSync,
  loadLayer0ExampleDeals,
  resolveLayer0ArchetypesDir,
  resolveSafeOverlayDirSync,
} from './lib/blueprint-fs.ts'

export {
  loadArchetypeBlueprints,
  type ArchetypeRegistryLike,
  type ArchetypeRegistrySnapshotLike,
  type Layer2ArchetypeOverride,
  type LoadArchetypeOptions,
  type LoadedArchetypesBundle,
} from './lib/blueprint-merge.ts'

export {
  buildArchetypeProjection,
} from './lib/blueprint-projection.ts'
