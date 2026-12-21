import { randomUUID } from 'node:crypto'

export const name = 'deals-harness-preset-probe'
export const inject = ['agentPresets', 'skills', 'tools', 'agents']

/**
 * Printing the roster from the live Host proves that the preset declarations
 * survived Loader mounting. Printing the skills visible in the deals
 * generation's scope proves that skill-filesystem discovered the packaged
 * skill directories, not merely that a directory exists. This package is
 * installed only into the temporary profile created by
 * probes/harness-smoke.ts; it is not part of the product preset.
 */
export function apply(ctx: any) {
  let agentHandle: any
  let creatingAgent = false
  const createAgent = async () => {
    if (creatingAgent || agentHandle !== undefined) return
    creatingAgent = true
    try {
      agentHandle = await ctx.agents.create({
        sessionId: `probe-deals-${randomUUID()}`,
        meta: {
          ...(process.env.DEALS_PROBE_WORKSPACE === undefined ? {} : { cwd: process.env.DEALS_PROBE_WORKSPACE }),
          agentPreset: 'deals',
        },
        setup: async (agentCtx: any) => {
          await ctx.agentPresets.mount(agentCtx, 'deals')
        },
      })
      const tools = agentHandle.agent.ctx.tools.getAll(agentHandle.agent)
      console.log(`AGENT_TOOL_PROBE ${JSON.stringify(tools.map((tool: any) => tool.name).sort())}`)
      try {
        const proj = ctx.get?.('sessionProjections') ?? ctx.sessionProjections ?? agentHandle.agent.ctx.get?.('sessionProjections')
        if (!proj) {
          console.log(`PROJECTION_PROBE ${JSON.stringify({ missing: true })}`)
        } else {
          const summaryKeys = typeof proj.summaryKeys === 'function' ? [...proj.summaryKeys()] : []
          const snap = typeof proj.getProjections === 'function'
            ? proj.getProjections(agentHandle.agent.session, ['dealsMatter', 'dealsCanvas'])
            : null
          console.log(`PROJECTION_PROBE ${JSON.stringify({
            missing: false,
            hasDealsMatterSummary: summaryKeys.includes('dealsMatter'),
            hasDealsCanvasSummary: summaryKeys.includes('dealsCanvas'),
            summaryKeys,
            registered: snap?.meta?.dealsMatter?.registered ?? false,
            canvasRegistered: snap?.meta?.dealsCanvas?.registered ?? false,
            error: snap?.error === undefined ? null : String(snap.error),
            matterKind: snap?.values?.dealsMatter?.matterKind ?? null,
          })}`)
        }
      } catch (projErr) {
        console.log(`PROJECTION_PROBE ${JSON.stringify({ missing: false, threw: projErr instanceof Error ? projErr.message : String(projErr) })}`)
      }
    } catch (error) {
      console.log(`AGENT_TOOL_PROBE_ERROR ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      creatingAgent = false
    }
  }
  const timer = setInterval(async () => {
    let presets
    try {
      presets = await ctx.agentPresets.list()
      const rows = presets.map((preset: any) => ({ id: preset.id, name: preset.name ?? null, broken: preset.broken ?? null }))
      console.log(`PRESET_PROBE ${JSON.stringify(rows)}`)
    } catch (error) {
      console.log(`PRESET_PROBE_ERROR ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    try {
      // The verified DSH (docs/verification/current-dsh.json) exposes no public
      // "skill scope for preset" read. The
      // test-only probe reads the current registry generation scope so the
      // skills are listed exactly as an agent using this preset sees them.
      const preset = ctx.agentPresets?.definitions?.get?.('deals')
      const scope = preset?.generation?.key
      if (scope === undefined) throw new Error('deals preset has no live generation scope')
      const cwd = process.env.DEALS_PROBE_WORKSPACE
      const skills = await ctx.skills.list({ scope, ...(cwd === undefined ? {} : { cwd }) })
      console.log(`SKILL_PROBE ${JSON.stringify(skills.map((skill: any) => ({
        name: skill.name,
        source: skill.source,
        provider: skill.provider,
      })))}`)
      const tools = ctx.tools.getAll(scope)
      console.log(`TOOL_PROBE ${JSON.stringify(tools.map((tool: any) => tool.name).sort())}`)
    } catch (error) {
      console.log(`SKILL_PROBE_ERROR ${error instanceof Error ? error.message : String(error)}`)
    }
    await createAgent()
  }, 1500)
  ctx.effect(() => async () => {
    clearInterval(timer)
    if (agentHandle !== undefined) {
      try {
        await agentHandle.dispose()
      } catch {
        // The probe process owns the throwaway home; disposal is best effort.
      }
    }
  })
}
