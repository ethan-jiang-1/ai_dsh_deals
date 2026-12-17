import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { apply, resolveDataDir } from '../../packages/dsh-deals-butler/src/host/index.js'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function captureRoute(config = {}) {
  let route
  const ctx = {
    effect(fn) {
      fn()
    },
    webServer: {
      register(value) {
        route = value
        return () => {}
      },
    },
  }
  apply(ctx, config)
  return route
}

test('Host route is an owner-only exact read-only resource that returns the three-question snapshot', async () => {
  const route = captureRoute({ dataDir: DEMO })
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, '/deals-butler/snapshot')
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.resource, 'function')

  const owner = { principal: { kind: 'owner' } }
  const response = await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /application\/json/)
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.overview.figures.gapCents, 850000000)
  assert.equal(payload.health.attention.length, 4)
  assert.equal(payload.quotes.quotes[0].verdict, '不能接')

  const forbidden = await route.resource(new Request('http://localhost/deals-butler/snapshot'), { principal: { kind: 'user' } })
  assert.equal(forbidden.status, 403)

  const badDate = await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=not-a-date'), owner)
  assert.equal(badDate.status, 400)
  assert.equal((await badDate.json()).code, 'INVALID_AS_OF')
})

test('Host route reports a missing configured data directory without crashing', async () => {
  const route = captureRoute({ dataDir: fileURLToPath(new URL('./does-not-exist/', import.meta.url)) })
  const response = await route.resource(new Request('http://localhost/deals-butler/snapshot'), { principal: { kind: 'owner' } })
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.ok, false)
  assert.equal(payload.code, 'DATA_DIR_NOT_FOUND')
})

test('resolveDataDir honors an explicit config path before the demo fallback', () => {
  assert.equal(resolveDataDir({ dataDir: DEMO }), DEMO.replace(/\/$/, ''))
})
