/**
 * The repository's own default harness (`runtime/harness-home/`) inherits the
 * user's daily DSH default model read-only by default so `pnpm start` works
 * out of the box. Explicit `--home` runs (headless probes, CI) stay isolated
 * and keyless unless opted in via CLI flag or environment variable. Explicit
 * no-inherit switches always win.
 */
export interface ModelInheritancePolicyInput {
  readonly explicitFlag: boolean
  readonly noInheritFlag: boolean
  readonly envValue?: string
  readonly defaultHome?: boolean
}

const ENABLED = new Set(['1', 'true', 'yes', 'on'])
const DISABLED = new Set(['0', 'false', 'no', 'off'])

export function shouldInheritDefaultModel(input: ModelInheritancePolicyInput): boolean {
  if (input.noInheritFlag === true) return false
  const envValue = (input.envValue ?? '').trim().toLowerCase()
  if (DISABLED.has(envValue)) return false
  if (input.explicitFlag === true || ENABLED.has(envValue)) return true
  return input.defaultHome === true
}
