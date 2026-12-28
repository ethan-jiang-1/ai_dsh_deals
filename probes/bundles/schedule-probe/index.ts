export const name = 'deals-schedule-probe'
export const inject = ['schedule', 'sessionController']

const SPECS = [
  {
    key: 'money',
    title: '钱够不够',
    rrule: 'DTSTART;TZID=Asia/Shanghai:20260105T083000\nRRULE:FREQ=WEEKLY;BYDAY=MO',
    prompt: '按 deals-weekly skill 执行周一的钱够不够：先 deals_scan，再 deals_overview。只回答钱够不够，先给判断和关键数字，附出处/置信度；缺数据或读不到就说明哪一问受影响，不要编造。',
  },
  {
    key: 'risk',
    title: '哪单要出事',
    rrule: 'DTSTART;TZID=Asia/Shanghai:20260107T083000\nRRULE:FREQ=WEEKLY;BYDAY=WE',
    prompt: '按 deals-weekly skill 执行周三的哪单要出事：先 deals_scan，再 deals_health。按工具顺序最多挑 5 单，每单一句原因和一条证据；待核实/读不到要说明，不要把未见异常说成一定安全。',
  },
  {
    key: 'quote',
    title: '报价与条款回看',
    rrule: 'DTSTART;TZID=Asia/Shanghai:20260102T163000\nRRULE:FREQ=WEEKLY;BYDAY=FR',
    prompt: '按 deals-weekly skill 执行周五的报价与条款回看：先 deals_scan，再 deals_quote；没有可计算报价就说明原因；有报价时最后一句必须是 mustNegotiateText。',
  },
]

/**
 * Test-only probe: create one dedicated deals session, create three weekly
 * RRULE schedules targeting that session, print their records, then delete the
 * schedules. It never runs when DEALS_SCHEDULE_PROBE is not exactly "1".
 */
interface ScheduleProbeContext {
  readonly sessionController: {
    readonly create: (input: { readonly cwd: string | undefined; readonly agentPreset: string }) => Promise<{
      readonly sessionId: string
      readonly agentPreset?: string
    }>
  }
  readonly schedule: {
    readonly create: (input: {
      readonly title: string
      readonly prompt: string
      readonly timing: { readonly kind: 'rrule'; readonly rrule: string }
      readonly target: { readonly kind: 'session'; readonly sessionId: string }
    }) => Promise<Record<string, unknown> & { readonly id: string }>
    readonly edit: (input: { readonly id: string; readonly action: 'delete' }) => Promise<unknown>
    readonly list: (input: { readonly active: boolean }) => Promise<{ readonly total: number }>
  }
  readonly effect: (fn: () => () => void) => void
}

export function apply(ctx: ScheduleProbeContext) {
  if (process.env.DEALS_SCHEDULE_PROBE !== '1') return
  let done = false
  const timer = setInterval(async () => {
    if (done) return
    done = true
    clearInterval(timer)
    try {
      const workspace = process.env.DEALS_PROBE_WORKSPACE
      const session = await ctx.sessionController.create({ cwd: workspace, agentPreset: 'deals' })
      const sessionId = session.sessionId
      const tasks = []
      for (const spec of SPECS) {
        const task = await ctx.schedule.create({
          title: spec.title,
          prompt: spec.prompt,
          timing: { kind: 'rrule', rrule: spec.rrule },
          target: { kind: 'session', sessionId },
        })
        tasks.push({
          key: spec.key,
          id: task.id,
          title: task.title,
          prompt: task.prompt,
          kind: task.kind,
          rrule: task.rrule,
          scheduledAt: task.scheduledAt,
          target: task.target,
          status: task.status,
          involvedSessionIds: task.involvedSessionIds,
        })
      }
      console.log(`SCHEDULE_PROBE ${JSON.stringify({ sessionId, agentPreset: session.agentPreset ?? null, tasks })}`)
      for (const task of tasks) await ctx.schedule.edit({ id: task.id, action: 'delete' })
      const remaining = await ctx.schedule.list({ active: true })
      console.log(`SCHEDULE_PROBE_DONE ${JSON.stringify({ remainingActive: remaining.total })}`)
    } catch (error) {
      console.log(`SCHEDULE_PROBE_ERROR ${JSON.stringify({
        message: error instanceof Error ? error.message : String(error),
        code: error && typeof error === 'object' && 'code' in error ? error.code : null,
      })}`)
    }
  }, 1500)
  ctx.effect(() => () => clearInterval(timer))
}
