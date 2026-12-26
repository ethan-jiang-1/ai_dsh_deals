import test from 'node:test'
import assert from 'node:assert/strict'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../../probes/shared/page-runtime-guard.ts'

test('a clean CDP sequence passes with zero issues', () => {
  const guard = new PageRuntimeGuard()
  guard.observe({ method: 'Runtime.consoleAPICalled', params: { type: 'log', args: [{ value: 'hello' }] } })
  guard.observe({ method: 'Network.responseReceived', params: { response: { url: 'http://127.0.0.1/deals-butler/snapshot', status: 200 } } })
  guard.observe({ method: 'Network.responseReceived', params: { response: { url: 'http://127.0.0.1/deals-butler/snapshot', status: 304 } } })
  guard.observe({ id: 3, result: {} })
  guard.assertClean('clean')
  assert.deepEqual(guard.counts(), { 'uncaught-exception': 0, 'unhandled-rejection': 0, 'console-error': 0, 'http-error': 0 })
})

test('an uncaught page exception is collected and fails assertClean with its text', () => {
  const guard = new PageRuntimeGuard()
  guard.observe({
    method: 'Runtime.exceptionThrown',
    params: { exceptionDetails: { text: 'Uncaught TypeError: boom', exception: { description: 'TypeError: boom' } } },
  })
  assert.equal(guard.counts()['uncaught-exception'], 1)
  assert.throws(() => guard.assertClean('page-smoke'), /page-smoke: page runtime is not clean[\s\S]*TypeError: boom/)
})

test('an unhandled promise rejection is classified separately from an uncaught exception', () => {
  const guard = new PageRuntimeGuard()
  guard.observe({
    method: 'Runtime.exceptionThrown',
    params: { exceptionDetails: { text: 'Uncaught (in promise)', exception: { description: 'Error: rejected later' } } },
  })
  assert.equal(guard.counts()['unhandled-rejection'], 1)
  assert.equal(guard.counts()['uncaught-exception'], 0)
  assert.throws(() => guard.assertClean(), /unhandled-rejection[\s\S]*rejected later/)
})

test('console errors are kept by default and can be narrowed by the relevance filter', () => {
  const all = new PageRuntimeGuard()
  all.observe({ method: 'Runtime.consoleAPICalled', params: { type: 'error', args: [{ value: 'unrelated warning' }] } })
  assert.equal(all.counts()['console-error'], 1)

  const relevant = new PageRuntimeGuard({ consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text) })
  relevant.observe({ method: 'Runtime.consoleAPICalled', params: { type: 'error', args: [{ value: 'unrelated warning' }] } })
  relevant.observe({ method: 'Runtime.consoleAPICalled', params: { type: 'error', args: [{ value: 'deals-butler: slot failed' }] } })
  assert.equal(relevant.counts()['console-error'], 1)
  assert.throws(() => relevant.assertClean('v2'), /slot failed/)
})

test('4xx/5xx responses are collected, and the http filter can scope them', () => {
  const guard = new PageRuntimeGuard()
  guard.recordResponse('http://127.0.0.1/deals-butler/evidence', 500)
  guard.observe({ method: 'Network.responseReceived', params: { response: { url: 'http://127.0.0.1/deals-butler/snapshot', status: 404 } } })
  assert.equal(guard.counts()['http-error'], 2)
  assert.throws(() => guard.assertClean('page'), /HTTP 500[\s\S]*HTTP 404/)

  const scoped = new PageRuntimeGuard({ httpErrorFilter: (url) => url.includes('/deals-butler/') })
  scoped.recordResponse('http://127.0.0.1/favicon.ico', 404)
  scoped.recordResponse('http://127.0.0.1/deals-butler/snapshot', 502)
  assert.equal(scoped.counts()['http-error'], 1)
})

test('issue text is redacted and the rendered sample count is capped', () => {
  const guard = new PageRuntimeGuard({
    redact: (text) => text.replace(/token=[^\s&]+/g, 'token=<redacted>'),
    maxSamples: 2,
  })
  for (let index = 0; index < 4; index += 1) {
    guard.observe({
      method: 'Runtime.exceptionThrown',
      params: { exceptionDetails: { text: `Uncaught Error: ${index} token=secret-${index}` } },
    })
  }
  assert.throws(() => guard.assertClean('x'), (error: any) => {
    const message = String(error?.message)
    return message.includes('(4 issue(s))')
      && message.includes('token=<redacted>')
      && !message.includes('secret-')
      && message.split('\n').filter((line: string) => line.startsWith('- [')).length === 2
  })
})

test('HTTP error text is redacted before it reaches an assertion message', () => {
  const guard = new PageRuntimeGuard({ redact: (text) => text.replace(/token=[^\s&]+/g, 'token=<redacted>') })
  guard.recordResponse('http://127.0.0.1/deals-butler/snapshot?token=secret-value', 500)
  assert.throws(() => guard.assertClean('page'), (error: any) => {
    const message = String(error?.message)
    return message.includes('token=<redacted>') && !message.includes('secret-value')
  })
})
