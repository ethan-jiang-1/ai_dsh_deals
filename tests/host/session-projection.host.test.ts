import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { apply, HOME_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

test('host snapshot includes ledgerSignature and shellMode and registers zero-dep dealsMatter projection', async () => {
  const routes = new Map<string, any>()
  const projections: any[] = []
  const ctx = {
    effect(fn: any) { return fn() },
    inject(services: string[], cb: (c: any) => void) {
      if (services.includes('sessionProjections')) cb(ctx)
    },
    sessionProjections: {
      register(def: any) {
        projections.push(def)
        return Promise.resolve({ dispose: async () => {} })
      },
    },
    webServer: {
      register(route: any) {
        routes.set(route.path, route)
        return () => routes.delete(route.path)
      },
    },
  }
  apply(ctx, { dataDir: DEMO, demo: true, standaloneShell: true } as any)
  assert.equal(projections.length, 2, 'host must register dealsMatter and dealsCanvas projections')
  const def = projections.find((p) => p.key === 'dealsMatter')
  const canvasDef = projections.find((p) => p.key === 'dealsCanvas')
  assert.ok(def, 'dealsMatter must be registered')
  assert.ok(canvasDef, 'dealsCanvas must be registered')
  assert.equal(def.wire?.summary, true)
  assert.equal(canvasDef.wire?.summary, false)
  assert.equal(typeof def.stateSchema?.parse, 'function')
  assert.equal(typeof def.wire?.viewSchema?.parse, 'function')
  assert.equal(typeof canvasDef.stateSchema?.parse, 'function')
  assert.equal(typeof canvasDef.wire?.viewSchema?.parse, 'function')

  const snapRoute = routes.get(HOME_PATH)
  const resp = await snapRoute.resource(
    new Request(`http://127.0.0.1${HOME_PATH}?asOf=2026-12-18&quarter=2026Q4`),
    { principal: { kind: 'owner' } },
  )
  const body = await resp.json()
  assert.equal(body.ok, true)
  assert.equal(body.shellMode, 'standalone')
  assert.match(String(body.ledgerSignature ?? ''), /^[0-9a-f]{16}$/)
})
