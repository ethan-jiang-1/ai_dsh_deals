/**
 * Shared CPU-sharing budget for `node:test` and gate subprocess trees.
 *
 * Node 24's `node --test` defaults `--test-concurrency` to
 * `availableParallelism() - 1` (9 parallel file workers on a 10-core host).
 * Because many suites in this repo spawn `node`, `tsc`, `checks/verify.ts`,
 * `tar`, or `git`, uncapped runs contend badly when multiple repos run on the
 * same machine. Cap workers at `max(2, min(MAX_TEST_WORKERS, floor(cores * 0.6)))`
 * (`1` when `cores <= 2`) and lower scheduling priority idempotently via
 * `os.setPriority()` only when opted in (`DEALS_LOW_PRIORITY=1` or explicit
 * `DEALS_TEST_NICE`) so nested runners never stack nice values.
 */
import os from 'node:os'

/** Hard ceiling for adaptive worker count (override anytime with DEALS_TEST_WORKERS). */
export const MAX_TEST_WORKERS = 8

/** POSIX/OS priority applied only when DEALS_LOW_PRIORITY=1 or DEALS_TEST_NICE is set. */
export const DEFAULT_PROCESS_NICE = os.constants.priority.PRIORITY_BELOW_NORMAL

export type ProcessNiceReason =
  | 'applied'
  | 'already-lower-or-equal'
  | 'disabled'
  | 'unsupported'

export interface ProcessNiceResult {
  readonly target: number | null
  readonly before: number | null
  readonly after: number | null
  readonly applied: boolean
  readonly reason: ProcessNiceReason
}

export interface ApplyProcessNiceOptions {
  readonly env?: NodeJS.ProcessEnv
  readonly getPriority?: (pid?: number) => number
  readonly setPriority?: (pid: number, priority: number) => void
}

const POSITIVE_INT_RE = /^\d+$/
const NICE_OPT_OUT_RE = /^(?:off|false|none)$/i

export function testWorkerBudget(
  env: NodeJS.ProcessEnv = process.env,
  parallelism: number = os.availableParallelism(),
): number {
  const raw = env.DEALS_TEST_WORKERS?.trim()
  if (raw && POSITIVE_INT_RE.test(raw)) {
    const override = Number(raw)
    if (Number.isSafeInteger(override) && override >= 1) return override
  }
  const cores = Number.isFinite(parallelism) ? Math.max(1, Math.floor(parallelism)) : 1
  if (cores <= 2) return 1
  return Math.max(2, Math.min(MAX_TEST_WORKERS, Math.floor(cores * 0.6)))
}

export function hasExplicitConcurrencyFlag(argv: readonly string[]): boolean {
  for (const arg of argv) {
    if (arg === '--') return false
    if (arg === '--test-concurrency' || arg.startsWith('--test-concurrency=')) return true
  }
  return false
}

export function resolveProcessNice(env: NodeJS.ProcessEnv = process.env): number | null {
  const raw = env.DEALS_TEST_NICE?.trim()
  if (raw) {
    if (raw === '0' || NICE_OPT_OUT_RE.test(raw)) return null
    if (POSITIVE_INT_RE.test(raw)) {
      const value = Number(raw)
      if (Number.isInteger(value) && value >= 1 && value <= 19) return value
    }
    return DEFAULT_PROCESS_NICE
  }
  const lowPrio = env.DEALS_LOW_PRIORITY?.trim()
  if (lowPrio === '1' || /^true$/i.test(lowPrio ?? '')) return DEFAULT_PROCESS_NICE
  return null
}

export function applyProcessNice(options?: ApplyProcessNiceOptions): ProcessNiceResult {
  const target = resolveProcessNice(options?.env ?? process.env)
  if (target === null) {
    return { target: null, before: null, after: null, applied: false, reason: 'disabled' }
  }
  const getPrio: (pid?: number) => number = options?.getPriority ?? os.getPriority
  const setPrio: (pid: number, priority: number) => void = options?.setPriority ?? os.setPriority

  let before: number
  try {
    before = getPrio(0)
  } catch {
    return { target, before: null, after: null, applied: false, reason: 'unsupported' }
  }

  if (before >= target) {
    return { target, before, after: before, applied: false, reason: 'already-lower-or-equal' }
  }

  try {
    setPrio(0, target)
  } catch {
    return { target, before, after: before, applied: false, reason: 'unsupported' }
  }

  let after = target
  try {
    after = getPrio(0)
  } catch {
    // Keep target as best-effort reported priority if re-reading fails.
  }
  return { target, before, after, applied: true, reason: 'applied' }
}
