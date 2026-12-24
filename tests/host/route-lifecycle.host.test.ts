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
      assert.equal(typeof dispose, 'function', 'webServer.register must return a disposer through ctx.effect')
      const wrapped = () => {
        dispose()
        activeRoutes -= 1
      }
      disposers.push(wrapped)
    },
    webServer: {
      register() {
        activeRoutes += 1
        return () => {}
      },
    },
  }

  apply(ctx, { dataDir: DEMO })
  assert.equal(activeRoutes, 4, 'snapshot, evidence, archetype-override save, and reset routes are all registered')
  for (const dispose of disposers.splice(0)) dispose()
  assert.equal(activeRoutes, 0, 'scope disposal must remove all four host routes')

  apply(ctx, { dataDir: DEMO })
  assert.equal(activeRoutes, 4, 'reapplying registers the four routes once, not eight')
  assert.equal(disposers.length, 4)
})
