/**
 * Custom `node:test` reporter that collects per-test durations, XFAIL counts,
 * and the top 5 slowest leaf tests into a single trailing JSON line.
 */
const XFAIL_DIAG_RE = /XFAIL BUG-\d{3,5}:/

export default async function* testTelemetryReporter(source: AsyncIterable<{
  readonly type?: string
  readonly data?: {
    readonly message?: unknown
    readonly name?: unknown
    readonly file?: unknown
    readonly nesting?: number
    readonly details?: { readonly type?: unknown; readonly duration_ms?: unknown }
    readonly duration_ms?: unknown
    readonly counts?: Record<string, unknown>
  }
}>) {
  const leafTests: Array<{ name: string; file: string; durationMs: number; status: 'pass' | 'fail' }> = []
  const hollowFiles: string[] = []
  let xfailCount = 0
  let total = 0
  let passed = 0
  let failed = 0
  let skipped = 0
  let todo = 0
  let cancelled = 0
  let durationMs = 0

  for await (const event of source) {
    if (event.type === 'test:diagnostic' && typeof event.data?.message === 'string') {
      if (XFAIL_DIAG_RE.test(event.data.message)) xfailCount += 1
    } else if (event.type === 'test:pass' || event.type === 'test:fail') {
      const details = event.data?.details ?? {}
      if (details.type !== 'suite') {
        const name = String(event.data?.name ?? '')
        const file = String(event.data?.file ?? '')
        if (event.type === 'test:pass' && event.data?.nesting === 0 && file !== '' && name === file) {
          hollowFiles.push(file)
        }
        const dur = Number(details.duration_ms ?? 0)
        leafTests.push({
          name,
          file,
          durationMs: Number.isFinite(dur) ? dur : 0,
          status: event.type === 'test:pass' ? 'pass' : 'fail',
        })
      }
    } else if (event.type === 'test:summary') {
      const counts = event.data?.counts ?? {}
      total = Number(counts.tests ?? leafTests.length)
      passed = Number(counts.passed ?? 0)
      failed = Number(counts.failed ?? 0)
      skipped = Number(counts.skipped ?? 0)
      todo = Number(counts.todo ?? 0)
      cancelled = Number(counts.cancelled ?? 0)
      durationMs = Number(event.data?.duration_ms ?? 0)
    }
  }

  const slowest = [...leafTests]
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 5)

  const payload = {
    total: total || leafTests.length,
    passed,
    failed,
    skipped,
    todo,
    cancelled,
    xfailCount,
    durationMs,
    hollowFiles,
    slowest,
  }
  yield `${JSON.stringify(payload)}\n`
}
