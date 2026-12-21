/**
 * The isolated harness must never read the user's daily DSH credentials by
 * default. Inheritance is an explicit opt-in from either the CLI flag or the
 * environment, with explicit no-inherit switches winning.
 */
export interface ModelInheritancePolicyInput {
  readonly explicitFlag: boolean
  readonly noInheritFlag: boolean
  readonly envValue?: string
}

const ENABLED = new Set(['1', 'true', 'yes', 'on'])
const DISABLED = new Set(['0', 'false', 'no', 'off'])

export function shouldInheritDefaultModel(input: ModelInheritancePolicyInput): boolean {
  if (input.noInheritFlag === true) return false
  const envValue = (input.envValue ?? '').trim().toLowerCase()
  if (DISABLED.has(envValue)) return false
  return input.explicitFlag === true || ENABLED.has(envValue)
}
