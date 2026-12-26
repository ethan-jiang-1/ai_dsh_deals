import test from 'node:test'
import assert from 'node:assert/strict'

const BUG_ID_RE = /^BUG-\d{3,5}$/

export interface KnownBugOptions {
  /** Required failure signature: an unrelated crash must not count as XFAIL. */
  readonly expectError: RegExp | string
  readonly summary?: string
}

export interface KnownBugResult {
  readonly status: 'xfail'
  readonly bugId: string
  readonly reason: string
}

function assertValidExpectError(bugId: string, expectError: unknown): asserts expectError is RegExp | string {
  if (expectError instanceof RegExp) return
  if (typeof expectError === 'string' && expectError.trim() !== '') return
  throw new Error(`${bugId} knownBug requires a non-empty expectError (a RegExp or non-blank string failure signature)`)
}

/**
 * Evaluate a known-bug reproduction body.
 * - While the bug exists, the body must fail (and match `expectError` if given).
 * - The instant the bug is fixed and the body stops failing, this throws `XPASS`,
 *   forcing immediate promotion to a regular permanent `test()`.
 */
export async function evaluateKnownBug(
  bugId: string,
  fn: () => unknown | Promise<unknown>,
  options: KnownBugOptions,
): Promise<KnownBugResult> {
  if (!BUG_ID_RE.test(bugId)) {
    throw new Error(`knownBug bugId 必须是 BUG-<NNN> 格式，收到：${String(bugId)}`)
  }
  assertValidExpectError(bugId, options?.expectError)
  let threw = false
  let caught: unknown
  try {
    await fn()
  } catch (error) {
    threw = true
    caught = error
  }
  if (!threw) {
    throw new assert.AssertionError({
      message: `XPASS ${bugId}: known bug passed unexpectedly — promote knownBug('${bugId}', ...) to a normal test()`,
    })
  }
  const message = caught instanceof Error ? caught.message : String(caught)
  const expected = options.expectError
  if (expected instanceof RegExp && !expected.test(message)) {
    throw new Error(`${bugId} failed for the wrong reason (不匹配 ${expected}): ${message}`)
  }
  if (typeof expected === 'string' && !message.includes(expected)) {
    throw new Error(`${bugId} failed for the wrong reason (不匹配 "${expected}"): ${message}`)
  }
  return { status: 'xfail', bugId, reason: message }
}

/** Keep more than the first line so an XFAIL diagnostic remains actionable. */
export function formatKnownBugDiagnostic(bugId: string, reason: string): string {
  return `XFAIL ${bugId}: ${String(reason).trim().slice(0, 2_000)}`
}

/**
 * Register a live, type-checked expected-failure test tied to an active BUG card.
 * `checks/rules/test-architecture.ts` rejects any `knownBug('BUG-NNN')` whose card is
 * no longer active in `_backlog/bugs/`.
 */
export function knownBug(
  bugId: string,
  optionsOrFn: KnownBugOptions | ((t: test.TestContext) => unknown | Promise<unknown>),
  maybeFn?: (t: test.TestContext) => unknown | Promise<unknown>,
): void {
  const options = typeof optionsOrFn === 'function' ? undefined : optionsOrFn
  const fn = typeof optionsOrFn === 'function' ? optionsOrFn : maybeFn
  if (typeof fn !== 'function') {
    throw new Error(`knownBug('${bugId}') 缺少测试回调`)
  }
  assertValidExpectError(bugId, options?.expectError)
  const label = options.summary ? `[XFAIL ${bugId}] ${options.summary}` : `[XFAIL ${bugId}] ${bugId}`
  test(label, async (t) => {
    const result = await evaluateKnownBug(bugId, () => fn(t), options)
    t.diagnostic(formatKnownBugDiagnostic(bugId, result.reason))
  })
}
