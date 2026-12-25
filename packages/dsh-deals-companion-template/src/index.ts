/**
 * Standalone Layer 2 companion Bundle template (`@local/dsh-deals-companion-template`).
 *
 * Strictly zero external npm dependencies. It registers mirrored `archetypes/`
 * overrides, a trusted `SKILL.override.md`, a custom workflow, and a trade-epc
 * kernel through Host `ctx.dealsArchetypes`, reverting cleanly on dispose.
 *
 * The kernel delegates arithmetic to the Host's single `evaluateBaseDeal()`
 * gateway. It must not copy a second numeric kernel: BUG-255 -> BUG-372 was a
 * recurrence caused by a forked trade-epc calculation drifting from the Host.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'deals-companion-template'
export const inject = ['dealsArchetypes']

type CompanionRecord = Readonly<Record<string, unknown>>
type CompanionKernel = (
  input: unknown,
  patch: Readonly<Record<string, unknown>>,
  overlay?: unknown,
) => CompanionRecord
type EvaluateBaseDeal = (
  input: unknown,
  patch: Readonly<Record<string, unknown>>,
  overlay?: unknown,
) => unknown

interface CompanionRegistryLike {
  // The host gateway's concrete parameter types are narrower than this local
  // structural interface; `never[]` makes the Host registry assignable without
  // importing (or copying) the Host engine's type graph into this bundle.
  readonly evaluateBaseDeal?: (...args: never[]) => unknown
  register(registration: {
    readonly id: string
    readonly label?: string
    readonly archetypesDir?: string
    readonly kernels?: Readonly<Record<string, CompanionKernel>>
  }): () => void
}

interface CompanionHostContextLike {
  readonly dealsArchetypes?: CompanionRegistryLike
  readonly effect?: (fn: () => (() => void) | void, label?: string) => unknown
}

function createCompanionTradeEpcKernel(registry: CompanionRegistryLike): CompanionKernel {
  return (input, patch, overlay) => {
    const evaluateBaseDeal = registry.evaluateBaseDeal as unknown as EvaluateBaseDeal | undefined
    if (typeof evaluateBaseDeal !== 'function') {
      throw new Error('companion trade-epc kernel requires host dealsArchetypes.evaluateBaseDeal')
    }
    return evaluateBaseDeal(input, patch, overlay) as CompanionRecord
  }
}

export function apply(ctx: CompanionHostContextLike): void {
  const registry = ctx?.dealsArchetypes
  if (!registry || typeof registry.register !== 'function') return
  const here = dirname(fileURLToPath(import.meta.url))
  const archetypesDir = join(here, '..', 'archetypes')
  const doRegister = () => registry.register({
    id: 'deals-companion-template',
    label: '伴生模板（贸易集成示例）',
    archetypesDir,
    kernels: {
      'trade-epc': createCompanionTradeEpcKernel(registry),
    },
  })
  if (typeof ctx.effect === 'function') {
    ctx.effect(doRegister, 'deals-companion-template: register archetypes')
  } else {
    doRegister()
  }
}
