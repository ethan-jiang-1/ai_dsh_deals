/**
 * Backwards-compatible engine facade for the canonical Layer 2 companion
 * registry inside `engine/policy/lib/registry.ts`.
 */
import { createArchetypeRegistry } from './policy/store.ts'
import type { Layer2ArchetypeOverride } from './policy/loader.ts'
import type { DealCustomKernelFn } from './deal-economics-core.ts'

export { createArchetypeRegistry }
export type { Layer2ArchetypeOverride }
export type CustomDealKernel = DealCustomKernelFn
export type DealsArchetypeRegistry = ReturnType<typeof createArchetypeRegistry>
export type Layer2CompanionRegistration = Parameters<DealsArchetypeRegistry['register']>[0]
export type Layer2RegistrySnapshot = ReturnType<DealsArchetypeRegistry['getSnapshot']>
export type RegisteredCompanionSummary = ReturnType<DealsArchetypeRegistry['list']>[number]
export type Layer2RegistryEntrySnapshot = Layer2RegistrySnapshot['entries'][number]
