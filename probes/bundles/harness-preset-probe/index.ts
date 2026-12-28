import { randomUUID } from 'node:crypto'

export const name = 'deals-harness-preset-probe'
export const inject = ['agentPresets', 'skills', 'tools', 'agents']

/**
 * Printing the roster from the live Host proves that the preset declarations
 * survived Loader mounting. Printing the skills visible in the deals
 * generation's scope proves that skill-filesystem discovered the packaged
 * skill directories, not merely that a directory exists. This package is
 * installed only into the temporary profile created by
 * probes/dsh/harness-smoke.ts; it is not part of the product preset.
 */
interface ProbeToolEntry {
  readonly name?: unknown
  readonly execute?: (args: unknown, exec: { readonly agent: unknown; readonly signal: AbortSignal }) => Promise<unknown>
  readonly output?: {
    readonly render?: (args: unknown, value: unknown) => ReadonlyArray<{ readonly text?: unknown }>
  }
}

interface ProbeToolsService {
  readonly getAll: (scope: unknown) => readonly ProbeToolEntry[]
  readonly checkGuards?: (input: {
    readonly name: string
    readonly arguments: Record<string, unknown>
    readonly agent: unknown
    readonly definition?: unknown
  }) => unknown
}

interface ProbeAgentInstance {
  readonly ctx: {
    readonly tools: ProbeToolsService
    readonly get?: (name: string) => unknown
    readonly systemPrompt?: {
      readonly assemble?: (input: unknown) => Promise<{
        readonly sections?: ReadonlyArray<{ readonly name?: unknown; readonly text?: unknown }>
      }>
    }
  }
  readonly session?: {
    readonly header?: { readonly id?: unknown }
  }
}

interface ProbeAgentHandle {
  readonly agent: ProbeAgentInstance
  readonly dispose: () => Promise<void>
}

interface ProbePresetEntry {
  readonly id?: unknown
  readonly name?: unknown
  readonly broken?: unknown
}

interface ProbeSkillEntry {
  readonly name?: unknown
  readonly source?: unknown
  readonly provider?: unknown
  readonly resourceBase?: { readonly kind?: unknown }
  readonly content?: unknown
}

interface ProbeContext {
  readonly agentPresets: {
    readonly mount: (agentCtx: unknown, presetId: string) => Promise<void>
    readonly list: () => Promise<readonly ProbePresetEntry[]>
    readonly definitions?: {
      readonly get?: (id: string) => { readonly generation?: { readonly key?: unknown } } | undefined
    }
  }
  readonly agents: {
    readonly create: (input: {
      readonly sessionId: string
      readonly meta: Record<string, unknown>
      readonly setup: (agentCtx: unknown) => Promise<void>
    }) => Promise<ProbeAgentHandle>
  }
  readonly skills: {
    readonly list: (input: { readonly scope?: unknown; readonly cwd?: string }) => Promise<readonly ProbeSkillEntry[]>
    readonly get: (name: string, input: { readonly scope?: unknown; readonly cwd?: string }) => Promise<ProbeSkillEntry | undefined>
  }
  readonly tools: ProbeToolsService
  readonly get?: (name: string) => unknown
  readonly sessionProjections?: unknown
  readonly effect: (fn: () => () => Promise<void> | void) => void
}

export function apply(ctx: ProbeContext) {
  let agentHandle: ProbeAgentHandle | undefined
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
        setup: async (agentCtx: unknown) => {
          await ctx.agentPresets.mount(agentCtx, 'deals')
        },
      })
      const tools = agentHandle.agent.ctx.tools.getAll(agentHandle.agent)
      console.log(`AGENT_TOOL_PROBE ${JSON.stringify(tools.map((tool) => tool.name).sort())}`)
      try {
        interface ExecutableToolLike {
          readonly name?: unknown
          readonly execute?: (args: unknown, exec: { agent: unknown; signal: AbortSignal }) => Promise<unknown>
          readonly output?: {
            readonly render?: (args: unknown, value: unknown) => ReadonlyArray<{ readonly text?: unknown }>
          }
        }
        interface BlueprintRowLike {
          readonly id?: unknown
          readonly slug?: unknown
        }
        interface ListResultLike {
          readonly blueprints?: unknown
          readonly overlayStatus?: unknown
        }
        interface GetResultLike {
          readonly blueprint?: unknown
        }
        const archTool = (tools as readonly ExecutableToolLike[]).find((tool) => tool.name === 'deals_archetypes')
        if (!archTool || typeof archTool.execute !== 'function') {
          console.log(`ARCHETYPE_TOOL_EXEC_PROBE ${JSON.stringify({
            found: false,
            guardAllowed: false,
            listIds: [],
            renderedHasAllDirs: false,
            getFound: false,
            getSlug: null,
            overlayStatus: null,
            error: 'deals_archetypes missing from agent tools',
          })}`)
        } else {
          const agentTools = agentHandle.agent.ctx.tools
          const denial = typeof agentTools.checkGuards === 'function'
            ? agentTools.checkGuards({
              name: 'deals_archetypes',
              arguments: { action: 'list' },
              agent: agentHandle.agent,
              definition: archTool,
            })
            : undefined
          const guardAllowed = denial === undefined
          const signal = new AbortController().signal
          const listRes = (await archTool.execute({ action: 'list' }, { agent: agentHandle.agent, signal })) as ListResultLike | null
          const rawBlueprints = Array.isArray(listRes?.blueprints) ? (listRes.blueprints as readonly BlueprintRowLike[]) : []
          const listIds = rawBlueprints
            .map((bp) => (typeof bp?.id === 'string' ? bp.id : ''))
            .filter((id) => id !== '')
          const listSlugs = rawBlueprints
            .map((bp) => (typeof bp?.slug === 'string' ? bp.slug : ''))
            .filter((slug) => slug !== '')
          const renderedBlocks = typeof archTool.output?.render === 'function'
            ? archTool.output.render({ action: 'list' }, listRes)
            : []
          const renderedText = renderedBlocks
            .map((block) => (typeof block?.text === 'string' ? block.text : ''))
            .join('\n')
          const renderedHasAllDirs = rawBlueprints.length === 7
            && listSlugs.length === 7
            && listSlugs.every((slug) => renderedText.includes(slug))
          const getRes = (await archTool.execute(
            { action: 'get', archetypeId: 'trade-epc' },
            { agent: agentHandle.agent, signal },
          )) as GetResultLike | null
          const bpRecord = (getRes?.blueprint && typeof getRes.blueprint === 'object')
            ? (getRes.blueprint as BlueprintRowLike)
            : null
          const getFound = bpRecord?.id === 'trade-epc'
          const getSlug = typeof bpRecord?.slug === 'string' ? bpRecord.slug : null
          const overlayStatus = typeof listRes?.overlayStatus === 'string' ? listRes.overlayStatus : null
          console.log(`ARCHETYPE_TOOL_EXEC_PROBE ${JSON.stringify({
            found: true,
            guardAllowed,
            listIds,
            renderedHasAllDirs,
            getFound,
            getSlug,
            overlayStatus,
            error: null,
          })}`)
        }
      } catch (execErr) {
        console.log(`ARCHETYPE_TOOL_EXEC_PROBE ${JSON.stringify({
          found: true,
          guardAllowed: false,
          listIds: [],
          renderedHasAllDirs: false,
          getFound: false,
          getSlug: null,
          overlayStatus: null,
          error: execErr instanceof Error ? execErr.message : String(execErr),
        })}`)
      }
      try {
        const proj = (ctx.get?.('sessionProjections') ?? ctx.sessionProjections ?? agentHandle.agent.ctx.get?.('sessionProjections')) as {
          readonly summaryKeys?: () => Iterable<string>
          readonly getProjections?: (session: unknown, keys: readonly string[]) => {
            readonly meta?: { readonly dealsMatter?: { readonly registered?: boolean }; readonly dealsCanvas?: { readonly registered?: boolean } }
            readonly error?: unknown
            readonly values?: { readonly dealsMatter?: { readonly matterKind?: unknown } }
          } | null
        } | undefined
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
      try {
        const reg = (ctx.get?.('dealsArchetypes') ?? agentHandle.agent.ctx.get?.('dealsArchetypes')) as {
          readonly register?: (input: Record<string, unknown>) => () => void
          readonly getKernel?: (id: string) => unknown
          readonly getWarnings?: () => readonly unknown[]
        } | undefined
        const hostActionCards = ctx.get?.('actionCards') as {
          readonly register?: unknown
          readonly act?: (agent: unknown, cardId: string, verb: string) => Promise<{ readonly status?: unknown } | undefined>
        } | undefined
        const commandsSvc = (ctx.get?.('commands') ?? agentHandle.agent.ctx.get?.('commands')) as {
          readonly list?: (agent: unknown) => ReadonlyArray<{ readonly name?: unknown }>
          readonly execute?: (agent: unknown, cmd: string, args: readonly string[], signal: AbortSignal) => Promise<{ readonly result?: { readonly kind?: unknown; readonly text?: unknown } } | undefined>
        } | undefined
        const dealsCmdList = commandsSvc && typeof commandsSvc.list === 'function'
          ? commandsSvc.list(agentHandle.agent).map((c) => String(c.name ?? ''))
          : []
        let dealCmdOk = false
        let dealCmdTextHasSlug = false
        if (commandsSvc && typeof commandsSvc.execute === 'function') {
          const execRes = await commandsSvc.execute(
            agentHandle.agent,
            '/deal trade-epc',
            [],
            new AbortController().signal,
          )
          const r = execRes?.result
          dealCmdOk = r?.kind === 'success'
          dealCmdTextHasSlug = typeof r?.text === 'string' && r.text.includes('02-trade-epc')
        }
        let stdHasDealCmd = false
        let stdAgent: ProbeAgentHandle | undefined
        try {
          stdAgent = await ctx.agents.create({
            sessionId: `probe-std-${randomUUID()}`,
            meta: {
              ...(process.env.DEALS_PROBE_WORKSPACE === undefined ? {} : { cwd: process.env.DEALS_PROBE_WORKSPACE }),
              agentPreset: 'standard',
            },
            setup: async (stdCtx: unknown) => {
              await ctx.agentPresets.mount(stdCtx, 'standard')
            },
          })
          const stdCmds = commandsSvc && typeof commandsSvc.list === 'function'
            ? commandsSvc.list(stdAgent.agent).map((c) => String(c.name ?? ''))
            : []
          stdHasDealCmd = stdCmds.includes('deal')
        } finally {
          if (stdAgent !== undefined) {
            try { await stdAgent.dispose() } catch { /* ignore */ }
          }
        }
        let l2FloorBps: number | null = null
        let l2HasWf = false
        let l2SkillHasToken = false
        let l2BrokenKernelRejected = false
        let l2RolledBackFloorBps: number | null = null
        const preset = ctx.agentPresets?.definitions?.get?.('deals')
        const scope = preset?.generation?.key
        const cwd = process.env.DEALS_PROBE_WORKSPACE
        const archTool = tools.find((t) => t.name === 'deals_archetypes')
        const companionDir = process.env.DEALS_COMPANION_ARCHETYPES_DIR
        interface ArchGetShape {
          readonly blueprint?: {
            readonly defaultThresholds?: { readonly floorNetMarginBps?: unknown }
            readonly thresholds?: { readonly floorNetMarginBps?: unknown }
            readonly attachedWorkflowIds?: readonly unknown[]
          }
        }
        if (reg && typeof reg.register === 'function' && archTool && typeof archTool.execute === 'function' && companionDir) {
          const baseGet = (await archTool.execute({ action: 'get', archetypeId: 'trade-epc' }, { agent: agentHandle.agent, signal: new AbortController().signal })) as ArchGetShape | null
          const defaultFloor = baseGet?.blueprint?.defaultThresholds?.floorNetMarginBps ?? null
          const disposeValid = reg.register({
            id: 'probe-companion-valid',
            archetypesDir: companionDir,
          })
          const disposeBroken = reg.register({
            id: 'probe-companion-broken',
            kernels: {
              'trade-epc': () => ({ archetypeId: 'trade-epc', netProfitCents: 123 }),
            },
          })
          try {
            const afterGet = (await archTool.execute({ action: 'get', archetypeId: 'trade-epc' }, { agent: agentHandle.agent, signal: new AbortController().signal })) as ArchGetShape | null
            l2FloorBps = typeof afterGet?.blueprint?.thresholds?.floorNetMarginBps === 'number'
              ? afterGet.blueprint.thresholds.floorNetMarginBps
              : null
            l2HasWf = Array.isArray(afterGet?.blueprint?.attachedWorkflowIds)
              && afterGet.blueprint.attachedWorkflowIds.includes('wf-companion-epc-margin-guard')
            l2BrokenKernelRejected = typeof reg.getKernel === 'function'
              && reg.getKernel('trade-epc') === undefined
              && typeof reg.getWarnings === 'function'
              && Array.isArray(reg.getWarnings())
              && reg.getWarnings().some((w: unknown) => typeof w === 'string' && w.includes('probe-companion-broken'))
            if (scope !== undefined) {
              const skillAfter = await ctx.skills.get('archetype-trade-epc', { scope, ...(cwd === undefined ? {} : { cwd }) })
              l2SkillHasToken = typeof skillAfter?.content === 'string' && skillAfter.content.includes('companion-freight-insurance')
            }
          } finally {
            disposeBroken()
            disposeValid()
          }
          const rollbackGet = (await archTool.execute({ action: 'get', archetypeId: 'trade-epc' }, { agent: agentHandle.agent, signal: new AbortController().signal })) as ArchGetShape | null
          l2RolledBackFloorBps = typeof rollbackGet?.blueprint?.thresholds?.floorNetMarginBps === 'number'
            ? rollbackGet.blueprint.thresholds.floorNetMarginBps
            : null
          void defaultFloor
        }
        let actionCardRefusedUnknown = false
        if (hostActionCards && typeof hostActionCards.act === 'function') {
          const refRes = await hostActionCards.act(agentHandle.agent, 'nonexistent-card', 'bogus_verb')
          actionCardRefusedUnknown = refRes?.status === 'refused'
        }
        console.log(`PHASE2_NATIVE_PROBE ${JSON.stringify({
          registryVisible: Boolean(reg && typeof reg.register === 'function'),
          actionCardsVisible: Boolean(hostActionCards && typeof hostActionCards.register === 'function'),
          actionCardRefusedUnknown,
          dealsHasDealCmd: dealsCmdList.includes('deal'),
          dealCmdOk,
          dealCmdTextHasSlug,
          stdHasDealCmd,
          l2FloorBps,
          l2HasWf,
          l2SkillHasToken,
          l2BrokenKernelRejected,
          l2RolledBackFloorBps,
          error: null,
        })}`)
      } catch (p2Err) {
        console.log(`PHASE2_NATIVE_PROBE ${JSON.stringify({
          error: p2Err instanceof Error ? p2Err.message : String(p2Err),
        })}`)
      }
      try {
        const hostSubagents = ctx.get?.('subagents') as { readonly getProvider?: (n: string) => { readonly continuable?: boolean } | undefined } | undefined
        const agentSubagents = agentHandle.agent.ctx?.get?.('subagents')
        const spawnProv = hostSubagents?.getProvider?.('spawn')
        const auditTool = tools.find((t: { readonly name?: unknown }) => t.name === 'deals_audit_workflow')
        const agentTools = agentHandle.agent.ctx.tools
        let auditDryRunOk = false
        let auditGuardAllowed = false
        if (auditTool && typeof auditTool.execute === 'function') {
          const dryDenial = typeof agentTools.checkGuards === 'function'
            ? agentTools.checkGuards({
              name: 'deals_audit_workflow',
              arguments: { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' },
              agent: agentHandle.agent,
              definition: auditTool,
            })
            : undefined
          auditGuardAllowed = dryDenial === undefined
          const dryRes = await auditTool.execute(
            { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' },
            { agent: agentHandle.agent, signal: new AbortController().signal },
          ) as { readonly ok?: boolean; readonly dryRun?: { readonly waves?: readonly unknown[]; readonly valid?: boolean; readonly predictedAction?: string } } | null
          // No dealInput means the entry gate's required-fields now correctly answers clarify for wave 1
          // (BUG-378 fail-closed); the dry-run itself is healthy when it is valid with at least one planned wave.
          auditDryRunOk = dryRes?.ok === true
            && dryRes.dryRun?.valid === true
            && Array.isArray(dryRes.dryRun.waves)
            && dryRes.dryRun.waves.length >= 1
            && (dryRes.dryRun.predictedAction === 'clarify' || dryRes.dryRun.predictedAction === 'ready'
              || dryRes.dryRun.predictedAction === 'approval-required')
        }
        let guardSubagentChecks = false
        let rootDenyStructured = false
        let subAllowStructured = false
        let subDeniesDangerous = false
        let subVisibleNames: string[] = []
        let parentHasBossPersona = false
        let subHasIsolatedPersona = false
        let subLacksDealsScanCue = false
        let parentCleanAfterSubDispose = false
        const readPersonaPrefix = async (targetAgent: {
          readonly ctx?: {
            readonly systemPrompt?: {
              readonly assemble?: (input: unknown) => Promise<{
                readonly sections?: ReadonlyArray<{ readonly name?: unknown; readonly text?: unknown }>
              }>
            }
          }
          readonly session?: unknown
        }): Promise<string> => {
          const sp = targetAgent?.ctx?.systemPrompt
          if (!sp || typeof sp.assemble !== 'function') return ''
          const assembled = await sp.assemble({
            agent: targetAgent,
            scope: targetAgent,
            session: targetAgent.session,
            modelSelection: { provider: 'probe', model: 'probe-model' },
          })
          const sections = Array.isArray(assembled?.sections) ? assembled.sections : []
          const hit = sections.find((s) => s?.name === 'deployment:persona-prefix')
          return typeof hit?.text === 'string' ? hit.text : ''
        }
        if (typeof agentTools.checkGuards === 'function') {
          rootDenyStructured = agentTools.checkGuards({ name: 'structured_output', arguments: {}, agent: agentHandle.agent }) !== undefined
          const parentBeforeText = await readPersonaPrefix(agentHandle.agent)
          parentHasBossPersona = parentBeforeText.includes('deals_scan') && parentBeforeText.includes('生意管家')
          let subHandle: ProbeAgentHandle | undefined
          try {
            subHandle = await ctx.agents.create({
              sessionId: `probe-sub-${randomUUID()}`,
              meta: {
                ...(process.env.DEALS_PROBE_WORKSPACE === undefined ? {} : { cwd: process.env.DEALS_PROBE_WORKSPACE }),
                agentPreset: 'deals',
                parentSession: agentHandle.agent.session?.header?.id,
                origin: 'subagent',
                delegationDepth: 1,
              },
              setup: async (subCtx: unknown) => {
                await ctx.agentPresets.mount(subCtx, 'deals')
              },
            })
            const subTools = subHandle.agent.ctx.tools
            subVisibleNames = subTools.getAll(subHandle.agent).map((t) => String(t.name ?? '')).sort()
            const subPresetVisible = subVisibleNames.filter((n) => n !== 'cua_run_code')
            const subVisibilityNarrowed = subPresetVisible.length === 3
              && subPresetVisible[0] === 'glob'
              && subPresetVisible[1] === 'grep'
              && subPresetVisible[2] === 'read'
              && subTools.checkGuards?.({ name: 'cua_run_code', arguments: {}, agent: subHandle.agent }) !== undefined
            subAllowStructured = subVisibilityNarrowed
              && subTools.checkGuards?.({ name: 'structured_output', arguments: {}, agent: subHandle.agent }) !== undefined
              && subTools.checkGuards?.({ name: 'deals_overview', arguments: {}, agent: subHandle.agent }) !== undefined
            const activeSub = subHandle
            subDeniesDangerous = ['schedule_create', 'deals_snapshot', 'ask_user_question', 'deals_audit_workflow']
              .every((name) => subTools.checkGuards?.({ name, arguments: {}, agent: activeSub.agent }) !== undefined)
            const subPersonaText = await readPersonaPrefix(subHandle.agent)
            subHasIsolatedPersona = subPersonaText.includes('只读专项核查子角色')
            subLacksDealsScanCue = subPersonaText !== '' && !subPersonaText.includes('deals_scan')
          } finally {
            if (subHandle !== undefined) {
              try { await subHandle.dispose() } catch { /* ignore */ }
            }
          }
          const parentAfterText = await readPersonaPrefix(agentHandle.agent)
          parentCleanAfterSubDispose = parentAfterText.includes('deals_scan')
            && parentAfterText.includes('生意管家')
            && !parentAfterText.includes('只读专项核查子角色')
          guardSubagentChecks = rootDenyStructured && subAllowStructured && subDeniesDangerous
        }
        console.log(`MULTI_ROLE_WORKFLOW_PROBE ${JSON.stringify({
          hostSubagentsVisible: Boolean(hostSubagents),
          agentSubagentsVisible: Boolean(agentSubagents),
          spawnProviderContinuable: spawnProv?.continuable === true,
          auditToolVisible: Boolean(auditTool),
          auditGuardAllowed,
          auditDryRunOk,
          rootDenyStructured,
          subAllowStructured,
          subVisibleNames,
          subDeniesDangerous,
          guardSubagentChecks,
          parentHasBossPersona,
          subHasIsolatedPersona,
          subLacksDealsScanCue,
          parentCleanAfterSubDispose,
          error: null,
        })}`)
      } catch (mrErr) {
        console.log(`MULTI_ROLE_WORKFLOW_PROBE ${JSON.stringify({
          error: mrErr instanceof Error ? mrErr.message : String(mrErr),
        })}`)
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
      const rows = presets.map((preset) => ({ id: preset.id, name: preset.name ?? null, broken: preset.broken ?? null }))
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
      console.log(`SKILL_PROBE ${JSON.stringify(skills.map((skill) => ({
        name: skill.name,
        source: skill.source,
        provider: skill.provider,
        resourceBaseKind: skill.resourceBase?.kind ?? null,
      })))}`)
      try {
        const stdPreset = ctx.agentPresets?.definitions?.get?.('standard')
        const stdScope = stdPreset?.generation?.key
        const stdSkills = await ctx.skills.list({
          ...(stdScope === undefined ? {} : { scope: stdScope }),
          ...(cwd === undefined ? {} : { cwd }),
        })
        console.log(`STANDARD_SKILL_PROBE ${JSON.stringify(stdSkills.map((skill) => ({
          name: skill.name,
          source: skill.source,
          provider: skill.provider,
        })))}`)
      } catch (stdErr) {
        console.log(`STANDARD_SKILL_PROBE_ERROR ${stdErr instanceof Error ? stdErr.message : String(stdErr)}`)
      }
      try {
        const tradeDef = await ctx.skills.get('archetype-trade-epc', { scope, ...(cwd === undefined ? {} : { cwd }) })
        const content = typeof tradeDef?.content === 'string' ? tradeDef.content : ''
        console.log(`ARCHETYPE_SKILL_GET_PROBE ${JSON.stringify({
          found: tradeDef !== undefined,
          name: tradeDef?.name ?? null,
          resourceBaseKind: tradeDef?.resourceBase?.kind ?? null,
          hasFloorToken: content.includes('floorNetMarginBps=875'),
          bytes: Buffer.byteLength(content, 'utf8'),
        })}`)
      } catch (getErr) {
        console.log(`ARCHETYPE_SKILL_GET_PROBE_ERROR ${getErr instanceof Error ? getErr.message : String(getErr)}`)
      }
      const tools = ctx.tools.getAll(scope)
      console.log(`TOOL_PROBE ${JSON.stringify(tools.map((tool) => tool.name).sort())}`)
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
