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
  probe: () => Promise<T | null | undefined | false>,
  options: WaitForOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 10_000
  const intervalMs = options.intervalMs ?? 100
  const label = options.label ?? 'condition'
  const pause = options.pause ?? sleep
  const started = Date.now()
  for (;;) {
    const value = await probe()
    if (value) return value
    if (Date.now() - started >= timeoutMs) {
      throw new Error(`waitFor: ${label} did not become ready within ${timeoutMs}ms`)
    }
    await pause(intervalMs)
  }
}
