import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { apply } from '../../packages/dsh-deals-butler/src/host/index.ts'
import {
  ENTRY_BOOTSTRAP_PARAM,
  ENTRY_BOOTSTRAP_VALUE,
  buildEntryBootstrapHtml,
  sameOriginEntryTarget,
  shouldBootstrapSameOriginEntry,
} from '../../packages/dsh-deals-butler/src/host/entry-bootstrap.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const TOKEN_ENTRY = '/?token=abc_DEF-123'
const LOOPBACK = { host: '127.0.0.1:65504' }
const CROSS_SITE = { ...LOOPBACK, 'sec-fetch-site': 'cross-site' }

test('a cross-site click on the token entry gets a same-origin bootstrap instead of the 403 fence', () => {
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: CROSS_SITE }), true)
  // Firefox: the chat link click is same-site, then the token exchange's 303
  // to `/` is labelled cross-site and hits the fence. Bootstrap both.
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, 'sec-fetch-site': 'same-site' } }), true)
  assert.equal(shouldBootstrapSameOriginEntry({
    method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, origin: 'http://127.0.0.1:3080' },
  }), true)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, host: 'localhost:65504', 'sec-fetch-site': 'cross-site' } }), true)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, host: '[::1]:65504', 'sec-fetch-site': 'cross-site' } }), true)
})

test('direct open and same-origin entry requests keep the normal token exchange', () => {
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: LOOPBACK }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, 'sec-fetch-site': 'none' } }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, 'sec-fetch-site': 'same-origin' } }), false)
  assert.equal(shouldBootstrapSameOriginEntry({
    method: 'GET', url: TOKEN_ENTRY, headers: { ...LOOPBACK, origin: 'http://127.0.0.1:65504' },
  }), false)
})

test('the bootstrap never widens the fence beyond a token entry at the loopback root', () => {
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: '/', headers: CROSS_SITE }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: '/deals-butler/snapshot?token=abc', headers: CROSS_SITE }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'POST', url: TOKEN_ENTRY, headers: CROSS_SITE }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: '/?token=a&token=b', headers: CROSS_SITE }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { ...CROSS_SITE, host: 'example.test:65504' } }), false)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: TOKEN_ENTRY, headers: { 'sec-fetch-site': 'cross-site' } }), false)
  assert.equal(shouldBootstrapSameOriginEntry({
    method: 'GET', url: `${TOKEN_ENTRY}&${ENTRY_BOOTSTRAP_PARAM}=${ENTRY_BOOTSTRAP_VALUE}`, headers: CROSS_SITE,
  }), false)
})

test('the bootstrap target stays on the same origin, keeps the token and marks the retry', () => {
  const target = sameOriginEntryTarget(new URL(`http://127.0.0.1:65504${TOKEN_ENTRY}`))
  assert.equal(target.origin, 'http://127.0.0.1:65504')
  assert.equal(target.pathname, '/')
  assert.equal(target.searchParams.get('token'), 'abc_DEF-123')
  assert.equal(target.searchParams.get(ENTRY_BOOTSTRAP_PARAM), ENTRY_BOOTSTRAP_VALUE)
  assert.equal(shouldBootstrapSameOriginEntry({ method: 'GET', url: `${target.pathname}${target.search}`, headers: CROSS_SITE }), false)
})

test('the bootstrap page is a no-script-required same-origin refresh with an escaped target and a link', () => {
  const html = buildEntryBootstrapHtml(new URL('http://dsh.invalid/?token=abc&label=%22x%22'))
  assert.match(html, /<meta http-equiv="refresh" content="0; url=/)
  assert.match(html, /content="0; url=\/\?token=abc&amp;label=%22x%22&amp;deals-butler-entry=same-origin"/)
  assert.doesNotMatch(html, /dsh\.invalid/)
  assert.match(html, /deals-butler-entry=same-origin/)
  assert.match(html, /<a href="/)
  assert.match(html, /token=abc/)
  assert.match(html, /&amp;label=/)
  assert.doesNotMatch(html, /<script/i)
})

test('host applies a prepended webserver/request listener that bootstraps only the blocked token entry', async () => {
  const listeners: any[] = []
  const routes = new Map<string, any>()
  const ctx = {
    effect(fn: any) { return fn() },
    on(event: string, listener: any, options: any) {
      listeners.push({ event, listener, options })
      return () => true
    },
    webServer: {
      register(route: any) { routes.set(route.path, route); return () => {} },
    },
  }
  apply(ctx, { dataDir: DEMO })
  const entry = listeners.find((item) => item.event === 'webserver/request')
  assert.ok(entry, 'host must register a webserver/request listener')
  assert.equal(entry.options?.prepend, true, 'the listener must run before the token plugin exchange')
  assert.equal(routes.get('/deals-butler/snapshot')?.auth, 'required', 'host data routes stay owner-only')

  const written: any = { status: 0, headers: {}, body: '' }
  const response = {
    writeHead(status: number, headers: any) { written.status = status; written.headers = headers },
    end(body: string) { written.body = body },
  }
  let nextCalls = 0
  await entry.listener(
    { method: 'GET', url: TOKEN_ENTRY, headers: CROSS_SITE },
    response,
    async () => { nextCalls += 1 },
  )
  assert.equal(nextCalls, 0)
  assert.equal(written.status, 200)
  assert.match(String(written.headers['content-type']), /^text\/html; charset=utf-8/)
  assert.equal(written.headers['cache-control'], 'no-store')
  assert.equal(written.headers['referrer-policy'], 'no-referrer')
  assert.match(written.body, /deals-butler-entry=same-origin/)

  await entry.listener(
    { method: 'GET', url: TOKEN_ENTRY, headers: LOOPBACK },
    response,
    async () => { nextCalls += 1 },
  )
  assert.equal(nextCalls, 1, 'a direct open must still reach the normal token exchange')
})
