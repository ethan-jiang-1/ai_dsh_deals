import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const name = 'deals-session-replay-probe'
export const inject = ['sessionController']

export interface ProbeScriptTurn {
  readonly prompt: string
  readonly timeoutMs?: number
  readonly inputRequiredReply?: string
}

interface ProbeRunItem {
  readonly runKey: string
  readonly scenarioId: string
  readonly trial: number
  readonly workspaceDir: string
  readonly prompt?: string
  readonly turns?: readonly ProbeScriptTurn[]
  readonly timeoutMs: number
}

interface ProbeTurnResult {
  readonly turnIndex: number
  readonly stopReason: 'idle' | 'input-required' | 'timeout'
  readonly pendingInput: readonly string[]
  readonly cursor: number
  readonly durationMs: number
  readonly usedInputReply: boolean
}

interface ProbeManifest {
  readonly runs: readonly ProbeRunItem[]
  readonly concurrency?: number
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

function isValidScriptTurn(value: unknown): value is ProbeScriptTurn {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const t = value as Record<string, unknown>
  if (typeof t.prompt !== 'string' || t.prompt.trim() === '') return false
  if (t.timeoutMs !== undefined) {
    if (typeof t.timeoutMs !== 'number' || !Number.isFinite(t.timeoutMs) || t.timeoutMs <= 0 || t.timeoutMs > 2_147_483_647) {
      return false
    }
  }
  if (t.inputRequiredReply !== undefined) {
    if (typeof t.inputRequiredReply !== 'string' || t.inputRequiredReply.trim() === '') {
      return false
    }
  }
  return true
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
    const hasPrompt = typeof r.prompt === 'string' && r.prompt.trim() !== ''
    const hasTurns = r.turns !== undefined
    if (r.prompt !== undefined && !hasPrompt) return false
    if (hasPrompt === hasTurns) return false
    if (hasTurns) {
      if (!Array.isArray(r.turns) || r.turns.length < 1 || r.turns.length > 20) return false
      if (!r.turns.every(isValidScriptTurn)) return false
    }
    return (
      typeof r.scenarioId === 'string' && r.scenarioId !== ''
      && typeof r.trial === 'number' && Number.isInteger(r.trial) && r.trial >= 1
      && typeof r.workspaceDir === 'string' && r.workspaceDir !== ''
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
      const runOne = async (run: ProbeRunItem): Promise<void> => {
        if (cancelled) return
        const startedAt = Date.now()
        const ctrl = new AbortController()
        activeControllers.add(ctrl)
        let sessionId: string | null = null
        let agentPreset: string | null = null
        const scriptTurns: readonly ProbeScriptTurn[] = run.turns
          ?? (run.prompt !== undefined ? [{ prompt: run.prompt }] : [])
        try {
          if (scriptTurns.length === 0) {
            throw new Error('run has no prompt or turns')
          }
          const created = await ctx.sessionController.create({
            cwd: run.workspaceDir,
            agentPreset: 'deals',
          })
          sessionId = created.sessionId
          agentPreset = created.agentPreset ?? null
          const turnResults: ProbeTurnResult[] = []
          for (let t = 0; t < scriptTurns.length; t += 1) {
            const turn = scriptTurns[t]
            const turnStartedAt = Date.now()
            const turnTimeoutMs = turn.timeoutMs ?? run.timeoutMs
            await ctx.sessionController.prompt({
              requestId: randomUUID(),
              sessionId: created.sessionId,
              mode: 'queue',
              content: [{ type: 'text', text: turn.prompt }],
            }, ctrl.signal)
            let waitRes = await ctx.sessionController.wait({
              sessionId: created.sessionId,
              timeoutMs: turnTimeoutMs,
            }, ctrl.signal)
            let usedInputReply = false
            if (waitRes.reason === 'input-required' && turn.inputRequiredReply !== undefined) {
              usedInputReply = true
              await ctx.sessionController.prompt({
                requestId: randomUUID(),
                sessionId: created.sessionId,
                mode: 'queue',
                content: [{ type: 'text', text: turn.inputRequiredReply }],
              }, ctrl.signal)
              waitRes = await ctx.sessionController.wait({
                sessionId: created.sessionId,
                timeoutMs: turnTimeoutMs,
              }, ctrl.signal)
            }
            turnResults.push({
              turnIndex: t + 1,
              stopReason: waitRes.reason,
              pendingInput: [...waitRes.state.pendingInput],
              cursor: waitRes.state.cursor,
              durationMs: Date.now() - turnStartedAt,
              usedInputReply,
            })
            if (waitRes.reason !== 'idle') {
              try {
                ctx.sessionController.cancel({ sessionId: created.sessionId })
              } catch {
                // Best-effort cancellation on stuck/timed-out turn.
              }
              break
            }
          }
          const lastTurn = turnResults[turnResults.length - 1]
          completed += 1
          console.log(`BEHAVIOR_EVAL_SESSION_ITEM ${JSON.stringify({
            runKey: run.runKey,
            scenarioId: run.scenarioId,
            trial: run.trial,
            sessionId,
            agentPreset,
            stopReason: lastTurn.stopReason,
            pendingInput: [...lastTurn.pendingInput],
            cursor: lastTurn.cursor,
            durationMs: Date.now() - startedAt,
            turnsPlanned: scriptTurns.length,
            turnsCompleted: turnResults.length,
            turnResults,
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
            turnsPlanned: scriptTurns.length,
            turnsCompleted: 0,
            turnResults: [],
            error: error instanceof Error ? error.message : String(error),
          })}`)
        } finally {
          activeControllers.delete(ctrl)
        }
      }
      const requestedConcurrency = typeof manifest.concurrency === 'number' && Number.isSafeInteger(manifest.concurrency) && manifest.concurrency > 0
        ? manifest.concurrency
        : 1
      const concurrency = Math.max(1, Math.min(requestedConcurrency, manifest.runs.length || 1))
      const queue = [...manifest.runs]
      await Promise.all(Array.from({ length: concurrency }, async () => {
        for (;;) {
          if (cancelled) return
          const next = queue.shift()
          if (next === undefined) return
          await runOne(next)
        }
      }))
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
