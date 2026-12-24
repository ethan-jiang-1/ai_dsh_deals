import test, { mock } from 'node:test'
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
  assert.equal(projections.length, 3, 'host must register dealsMatter, dealsCanvas, and dealsAudit projections')
  const def = projections.find((p) => p.key === 'dealsMatter')
  const canvasDef = projections.find((p) => p.key === 'dealsCanvas')
  const auditDef = projections.find((p) => p.key === 'dealsAudit')
  assert.ok(def, 'dealsMatter must be registered')
  assert.ok(canvasDef, 'dealsCanvas must be registered')
  assert.ok(auditDef, 'dealsAudit must be registered')
  assert.equal(def.wire?.summary, true)
  assert.equal(canvasDef.wire?.summary, false)
  assert.equal(auditDef.wire?.summary, false)
  assert.equal(typeof def.stateSchema?.parse, 'function')
  assert.equal(typeof def.wire?.viewSchema?.parse, 'function')
  assert.equal(typeof canvasDef.stateSchema?.parse, 'function')
  assert.equal(typeof canvasDef.wire?.viewSchema?.parse, 'function')
  assert.equal(typeof auditDef.stateSchema?.parse, 'function')
  assert.equal(typeof auditDef.wire?.viewSchema?.parse, 'function')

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

test('projection registration rejection names deals-butler, the projection key and the cause instead of being swallowed', async () => {
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (message: string) => warnings.push(message) },
    effect(fn: any) { return fn() },
    inject(services: string[], cb: (c: any) => void) {
      if (services.includes('sessionProjections')) cb(ctx)
    },
    sessionProjections: {
      register(def: any) {
        if (def.key === 'dealsMatter') return Promise.reject(new Error('projection store offline'))
        return Promise.resolve({ dispose: async () => {} })
      },
    },
    webServer: {
      register() { return () => {} },
    },
  }
  apply(ctx as any, { dataDir: DEMO, demo: true } as any)
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(
    warnings.some((message) => message.includes('deals-butler') && message.includes('dealsMatter') && message.includes('projection store offline')),
    `expected a diagnostic naming plugin, key and cause; got ${JSON.stringify(warnings)}`,
  )
})

test('projection setup warns when ctx.inject is unavailable', () => {
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (message: string) => warnings.push(message) },
    effect(fn: any) { return fn() },
    webServer: { register() { return () => {} } },
  }
  apply(ctx as any, { dataDir: DEMO, demo: true } as any)
  assert.ok(warnings.some((message) => message.includes('deals-butler') && message.includes('sessionProjections')))
})

test('projection setup warns when sessionProjections.register is missing', () => {
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (message: string) => warnings.push(message) },
    effect(fn: any) { return fn() },
    inject(services: string[], cb: (c: any) => void) {
      if (services.includes('sessionProjections')) cb(ctx)
    },
    sessionProjections: {},
    webServer: { register() { return () => {} } },
  }
  apply(ctx as any, { dataDir: DEMO, demo: true } as any)
  assert.ok(warnings.some((message) => message.includes('deals-butler') && message.includes('sessionProjections') && message.includes('register')))
})

test('projection setup warns when sessionProjections never becomes available', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const warnings: string[] = []
  try {
    const ctx = {
      logger: { warn: (message: string) => warnings.push(message) },
      effect(fn: any) { return fn() },
      inject() { return undefined },
      webServer: { register() { return () => {} } },
    }
    apply(ctx as any, { dataDir: DEMO, demo: true } as any)
    mock.timers.tick(60_000)
    assert.ok(warnings.some((message) => message.includes('deals-butler') && message.includes('sessionProjections')))
  } finally {
    mock.timers.reset()
  }
})
