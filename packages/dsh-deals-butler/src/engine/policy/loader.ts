/**
 * Node-only blueprint loader entrypoint for the `policy` deep module.
 */
export {
  computeArchetypeOverlayStamp,
  loadLayer0ExampleDeals,
  resolveLayer0ArchetypesDir,
  resolveSafeOverlayDirSync,
} from './lib/blueprint-fs.ts'

export {
  loadArchetypeBlueprints,
  type ArchetypeRegistryLike,
  type Layer2ArchetypeOverride,
  type LoadArchetypeOptions,
  type LoadedArchetypesBundle,
} from './lib/blueprint-merge.ts'

export {
  buildArchetypeProjection,
} from './lib/blueprint-projection.ts'
