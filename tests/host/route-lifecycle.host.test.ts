import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { apply } from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('host route registrations are effect-scoped and do not accumulate on reload', () => {
  let activeRoutes = 0
  const disposers: any[] = []
  const ctx = {
    effect(fn: any) {
      const dispose = fn()
      assert.equal(typeof dispose, 'function', 'host effects must return a disposer through ctx.effect')
      disposers.push(dispose)
    },
    webServer: {
      register() {
        activeRoutes += 1
        return () => { activeRoutes -= 1 }
      },
    },
  }

  apply(ctx, { dataDir: DEMO })
  assert.equal(activeRoutes, 15, 'snapshot, evidence, archetype-override save/reset, and 11 connector routes are all registered')
  for (const dispose of disposers.splice(0)) dispose()
  assert.equal(activeRoutes, 0, 'scope disposal must remove all 15 host routes')

  apply(ctx, { dataDir: DEMO })
  assert.equal(activeRoutes, 15, 'reapplying registers the 15 routes once, not 30')
})
