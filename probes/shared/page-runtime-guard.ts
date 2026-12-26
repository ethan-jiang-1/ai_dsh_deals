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

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null
}

function exceptionText(details: any): string {
  const description = details?.exception?.description
  if (typeof description === 'string' && description.trim() !== '') return description
  const text = details?.text
  return typeof text === 'string' && text.trim() !== '' ? text : 'unknown exception'
}

function isUnhandledRejection(details: any): boolean {
  return /Uncaught \(in promise\)|unhandled promise/i.test(`${details?.text ?? ''} ${details?.exception?.description ?? ''}`)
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
    if (method === 'Runtime.exceptionThrown') {
      const details = message.params?.exceptionDetails
      this.issues.push({
        kind: isUnhandledRejection(details) ? 'unhandled-rejection' : 'uncaught-exception',
        text: this.redact(exceptionText(details)),
      })
      return
    }
    if (method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
      const text = (message.params.args ?? [])
        .map((arg: any) => (arg?.value !== undefined ? arg.value : arg?.description ?? ''))
        .join(' ')
      if (this.consoleErrorFilter(String(text))) {
        this.issues.push({ kind: 'console-error', text: this.redact(String(text)) })
      }
      return
    }
    if (method === 'Network.responseReceived') {
      const response = message.params?.response
      if (typeof response?.url === 'string' && typeof response?.status === 'number') {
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
