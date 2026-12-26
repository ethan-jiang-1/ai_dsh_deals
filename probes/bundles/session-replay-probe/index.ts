import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const name = 'deals-session-replay-probe'
export const inject = ['sessionController']

interface ProbeRunItem {
  readonly runKey: string
  readonly scenarioId: string
  readonly trial: number
  readonly workspaceDir: string
  readonly prompt: string
  readonly timeoutMs: number
}

interface ProbeManifest {
  readonly runs: readonly ProbeRunItem[]
}

interface SessionControllerLike {
  create: (request: { readonly cwd: string; readonly agentPreset: string }) => Promise<{
    readonly sessionId: string
    readonly agentPreset?: string
  }>
  prompt: (
    request: {
      readonly requestId: string
      readonly sessionId: string
      readonly mode: 'queue' | 'steer'
      readonly content: ReadonlyArray<{ readonly type: 'text'; readonly text: string }>
    },
    signal: AbortSignal,
  ) => Promise<{ readonly accepted: true }>
  wait: (
    request: { readonly sessionId: string; readonly timeoutMs: number },
    signal: AbortSignal,
  ) => Promise<{
    readonly reason: 'idle' | 'input-required' | 'timeout'
    readonly state: { readonly pendingInput: readonly string[]; readonly cursor: number }
  }>
  cancel: (request: { readonly sessionId: string }) => { readonly accepted: true }
}

interface ProbeContextLike {
  readonly sessionController: SessionControllerLike
  readonly effect: (fn: () => () => void) => void
}

function isManifest(value: unknown): value is ProbeManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const runs = (value as { runs?: unknown }).runs
  if (!Array.isArray(runs) || runs.length === 0) return false
  const seenKeys = new Set<string>()
  return runs.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false
    const r = item as Record<string, unknown>
    if (typeof r.runKey !== 'string' || r.runKey === '' || seenKeys.has(r.runKey)) return false
    seenKeys.add(r.runKey)
    return (
      typeof r.scenarioId === 'string' && r.scenarioId !== ''
      && typeof r.trial === 'number' && Number.isInteger(r.trial) && r.trial >= 1
      && typeof r.workspaceDir === 'string' && r.workspaceDir !== ''
      && typeof r.prompt === 'string' && r.prompt.trim() !== ''
      && typeof r.timeoutMs === 'number' && Number.isFinite(r.timeoutMs) && r.timeoutMs > 0 && r.timeoutMs <= 2_147_483_647
    )
  })
}

/**
 * Strictly inert unless DEALS_BEHAVIOR_EVAL_MANIFEST points to a valid JSON manifest.
 * Drives isolated `deals` sessions sequentially through Host `sessionController`
 * so DSH persists genuine v4 session logs for offline Tier 1 grading.
 */
export function apply(ctx: ProbeContextLike): void {
  const manifestPath = (
    typeof process.env.DEALS_SESSION_REPLAY_MANIFEST === 'string' && process.env.DEALS_SESSION_REPLAY_MANIFEST.trim() !== ''
      ? process.env.DEALS_SESSION_REPLAY_MANIFEST
      : (typeof process.env.DEALS_BEHAVIOR_EVAL_MANIFEST === 'string' ? process.env.DEALS_BEHAVIOR_EVAL_MANIFEST : '')
  ).trim()
  if (manifestPath === '') return

  let cancelled = false
  let started = false
  const activeControllers = new Set<AbortController>()

  const timer = setInterval(() => {
    if (started || cancelled) return
    started = true
    clearInterval(timer)

    void (async () => {
      let manifest: ProbeManifest
      try {
        const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown
        if (!isManifest(parsed)) {
          throw new Error('invalid DEALS_BEHAVIOR_EVAL_MANIFEST payload')
        }
        manifest = parsed
      } catch (error) {
        console.log(`BEHAVIOR_EVAL_SESSION_ERROR ${JSON.stringify({
          message: error instanceof Error ? error.message : String(error),
        })}`)
        return
      }

      let completed = 0
      let failed = 0
      for (const run of manifest.runs) {
        if (cancelled) break
        const startedAt = Date.now()
        const ctrl = new AbortController()
        activeControllers.add(ctrl)
        let sessionId: string | null = null
        let agentPreset: string | null = null
        try {
          const created = await ctx.sessionController.create({
            cwd: run.workspaceDir,
            agentPreset: 'deals',
          })
          sessionId = created.sessionId
          agentPreset = created.agentPreset ?? null
          await ctx.sessionController.prompt({
            requestId: randomUUID(),
            sessionId: created.sessionId,
            mode: 'queue',
            content: [{ type: 'text', text: run.prompt }],
          }, ctrl.signal)
          const waitRes = await ctx.sessionController.wait({
            sessionId: created.sessionId,
            timeoutMs: run.timeoutMs,
          }, ctrl.signal)
          if (waitRes.reason === 'input-required' || waitRes.reason === 'timeout') {
            try {
              ctx.sessionController.cancel({ sessionId: created.sessionId })
            } catch {
              // Best-effort cancellation on stuck/timed-out turn.
            }
          }
          completed += 1
          console.log(`BEHAVIOR_EVAL_SESSION_ITEM ${JSON.stringify({
            runKey: run.runKey,
            scenarioId: run.scenarioId,
            trial: run.trial,
            sessionId,
            agentPreset,
            stopReason: waitRes.reason,
            pendingInput: [...waitRes.state.pendingInput],
            cursor: waitRes.state.cursor,
            durationMs: Date.now() - startedAt,
            error: null,
          })}`)
        } catch (error) {
          failed += 1
          console.log(`BEHAVIOR_EVAL_SESSION_ITEM ${JSON.stringify({
            runKey: run.runKey,
            scenarioId: run.scenarioId,
            trial: run.trial,
            sessionId,
            agentPreset,
            stopReason: 'error',
            pendingInput: [],
            cursor: null,
            durationMs: Date.now() - startedAt,
            error: error instanceof Error ? error.message : String(error),
          })}`)
        } finally {
          activeControllers.delete(ctrl)
        }
      }
      console.log(`BEHAVIOR_EVAL_SESSION_DONE ${JSON.stringify({ completed, failed })}`)
    })()
  }, 1500)

  ctx.effect(() => () => {
    cancelled = true
    clearInterval(timer)
    for (const ctrl of activeControllers) {
      try { ctrl.abort() } catch { /* noop */ }
    }
    activeControllers.clear()
  })
}
