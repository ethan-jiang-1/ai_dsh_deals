import { setTimeout as sleep } from 'node:timers/promises'

export interface WaitForOptions {
  readonly timeoutMs?: number
  readonly intervalMs?: number
  readonly label?: string
  readonly pause?: (ms: number) => Promise<void>
}

/**
 * Poll a readiness probe until it returns a truthy value, with a hard deadline.
 * Use this before assertions instead of a fixed sleep: a slow host then waits,
 * and a permanently missing state fails with the label and elapsed time.
 */
export async function waitFor<T>(
  probe: () => Promise<T | null | undefined | false> | T | null | undefined | false,
  options: WaitForOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 10_000
  const intervalMs = options.intervalMs ?? 100
  const label = options.label ?? 'condition'
  const pause = options.pause ?? sleep
  const started = Date.now()
  for (;;) {
    const value = await probe()
    if (value) return value as T
    const elapsed = Date.now() - started
    if (elapsed >= timeoutMs) {
      throw new Error(`waitFor: ${label} did not become ready within ${timeoutMs}ms (elapsed=${elapsed}ms)`)
    }
    await pause(intervalMs)
  }
}

/**
 * Poll an in-browser expression until it evaluates to a truthy value.
 */
export async function waitForDom<T = unknown>(
  evaluate: (expression: string) => Promise<T>,
  expression: string,
  options: WaitForOptions = {},
): Promise<T> {
  return waitFor(() => evaluate(expression), {
    intervalMs: 100,
    timeoutMs: 10_000,
    label: options.label ?? expression.slice(0, 80),
    ...options,
  })
}

/**
 * Wait for `frames` animation frames inside the browser page to flush layout/paint
 * without a hardcoded wall-clock sleep.
 */
export async function waitForFrames(
  evaluate: (expression: string) => Promise<unknown>,
  frames = 2,
): Promise<void> {
  const count = Math.max(1, Math.floor(frames))
  await evaluate(
    `new Promise((resolve) => { let left = ${count}; const tick = () => { if (--left <= 0) resolve(true); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })`,
  )
}

/**
 * Poll a synchronous predicate until true.
 */
export async function waitForCondition(
  check: () => boolean,
  options: WaitForOptions = {},
): Promise<true> {
  return waitFor(() => (check() ? true : false), options)
}

/**
 * Pause briefly (used only by explicit retry/backoff helpers inside wait-for consumers).
 */
export async function pauseMs(ms: number): Promise<void> {
  await sleep(ms)
}
