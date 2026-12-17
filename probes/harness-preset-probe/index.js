export const name = 'deals-harness-preset-probe'
export const inject = ['agentPresets']

/**
 * Printing the roster from the live Host proves that the preset declarations
 * survived Loader mounting. This package is installed only into the temporary
 * profile created by probes/harness-smoke.mjs.
 */
export function apply(ctx) {
  const timer = setInterval(async () => {
    try {
      const presets = await ctx.agentPresets.list()
      const rows = presets.map((preset) => ({ id: preset.id, name: preset.name ?? null, broken: preset.broken ?? null }))
      console.log(`PRESET_PROBE ${JSON.stringify(rows)}`)
    } catch (error) {
      console.log(`PRESET_PROBE_ERROR ${error instanceof Error ? error.message : String(error)}`)
    }
  }, 1500)
  ctx.effect(() => () => clearInterval(timer))
}
