/**
 * Shared runtime guard for the real-page probes.
 *
 * Every browser probe observes the same Chrome DevTools Protocol events for
 * uncaught exceptions, unhandled promise rejections, console errors, and
 * failed HTTP responses. This module keeps that classification in one place so
 * a probe cannot quietly drop one of the four signals.
 *
 * Pure data in / pure errors out: the probes call `observe(message)` for every
 * CDP event and `assertClean(label)` before reporting success. No browser or
 * network is needed to unit-test the guard.
 */

/** Console errors that point at the deals plugin (the probes' relevance bar). */
export const RELEVANT_CONSOLE_ERROR_RE = /deals-butler|dsh-deals-butler|ERR_MODULE_NOT_FOUND|slot|Cannot read properties|Minified React error|Hooks/i

export type PageRuntimeIssueKind = 'uncaught-exception' | 'unhandled-rejection' | 'console-error' | 'http-error'

export interface PageRuntimeIssue {
  readonly kind: PageRuntimeIssueKind
  readonly text: string
  readonly url?: string
  readonly status?: number
}

export interface PageRuntimeGuardOptions {
  /** Keep only console errors that matter to the probe; default keeps all. */
  readonly consoleErrorFilter?: (text: string) => boolean
  /** Keep only HTTP failures that matter; default keeps every >= 400 response. */
  readonly httpErrorFilter?: (url: string, status: number) => boolean
  /** Redact secrets before storing issue text (default: identity). */
  readonly redact?: (text: string) => string
  /** Maximum issues rendered in one thrown error (default 10). */
  readonly maxSamples?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function exceptionText(details: unknown): string {
  if (!isRecord(details)) return 'unknown exception'
  const exception = details.exception
  if (isRecord(exception) && typeof exception.description === 'string' && exception.description.trim() !== '') {
    return exception.description
  }
  const text = details.text
  return typeof text === 'string' && text.trim() !== '' ? text : 'unknown exception'
}

function isUnhandledRejection(details: unknown): boolean {
  if (!isRecord(details)) return false
  const text = typeof details.text === 'string' ? details.text : ''
  const exception = details.exception
  const description = isRecord(exception) && typeof exception.description === 'string' ? exception.description : ''
  return /Uncaught \(in promise\)|unhandled promise/i.test(`${text} ${description}`)
}

/**
 * Collect the four page-runtime signals from CDP messages and fail loud when
 * any remain. Each probe creates one guard and feeds it every message event.
 */
export class PageRuntimeGuard {
  private readonly issues: PageRuntimeIssue[] = []
  private readonly consoleErrorFilter: (text: string) => boolean
  private readonly httpErrorFilter: (url: string, status: number) => boolean
  private readonly redact: (text: string) => string
  private readonly maxSamples: number

  constructor(options: PageRuntimeGuardOptions = {}) {
    this.consoleErrorFilter = options.consoleErrorFilter ?? (() => true)
    this.httpErrorFilter = options.httpErrorFilter ?? (() => true)
    this.redact = options.redact ?? ((text) => text)
    this.maxSamples = options.maxSamples ?? 10
  }

  /** Observe one Chrome DevTools Protocol message (id replies are ignored). */
  observe(message: unknown): void {
    if (!isRecord(message)) return
    const method = message.method
    const params = isRecord(message.params) ? message.params : undefined
    if (method === 'Runtime.exceptionThrown') {
      const details = params?.exceptionDetails
      this.issues.push({
        kind: isUnhandledRejection(details) ? 'unhandled-rejection' : 'uncaught-exception',
        text: this.redact(exceptionText(details)),
      })
      return
    }
    if (method === 'Runtime.consoleAPICalled' && params?.type === 'error') {
      const rawArgs = Array.isArray(params.args) ? params.args : []
      const text = rawArgs
        .map((arg: unknown) => {
          if (!isRecord(arg)) return ''
          if (arg.value !== undefined) return String(arg.value)
          return typeof arg.description === 'string' ? arg.description : ''
        })
        .join(' ')
      if (this.consoleErrorFilter(text)) {
        this.issues.push({ kind: 'console-error', text: this.redact(text) })
      }
      return
    }
    if (method === 'Network.responseReceived') {
      const response = params?.response
      if (isRecord(response) && typeof response.url === 'string' && typeof response.status === 'number') {
        this.recordResponse(response.url, response.status)
      }
    }
  }

  /** Record an observed HTTP response (4xx/5xx become issues). */
  recordResponse(url: string, status: number): void {
    if (!Number.isFinite(status) || status < 400) return
    if (!this.httpErrorFilter(url, status)) return
    const safeUrl = this.redact(url)
    this.issues.push({ kind: 'http-error', text: `HTTP ${status} ${safeUrl}`, url: safeUrl, status })
  }

  /** All issues collected so far (copy). */
  list(): PageRuntimeIssue[] {
    return [...this.issues]
  }

  /** Counts by kind, for probe summaries. */
  counts(): Record<PageRuntimeIssueKind, number> {
    const counts: Record<PageRuntimeIssueKind, number> = {
      'uncaught-exception': 0,
      'unhandled-rejection': 0,
      'console-error': 0,
      'http-error': 0,
    }
    for (const issue of this.issues) counts[issue.kind] += 1
    return counts
  }

  /** Throw when any observed runtime issue remains. */
  assertClean(label = 'page'): void {
    if (this.issues.length === 0) return
    const detail = this.issues
      .slice(0, this.maxSamples)
      .map((issue) => `- [${issue.kind}] ${issue.text}`)
      .join('\n')
    throw new Error(`${label}: page runtime is not clean (${this.issues.length} issue(s)):\n${detail}`)
  }
}
