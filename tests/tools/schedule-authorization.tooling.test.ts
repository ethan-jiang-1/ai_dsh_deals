import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

interface CapturedListener {
  readonly listener: (...args: unknown[]) => unknown
  readonly options?: { readonly prepend?: boolean; readonly global?: boolean }
}

test('schedule_create and schedule_edit require a per-call user confirmation before execution', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-schedule-gate-'))
  const listeners = new Map<string, CapturedListener[]>()
  const ctx = {
    workingDirectory: { get: () => dir, ensure: async () => dir },
    tools: {
      register: () => () => {},
      guard: () => () => {},
      getAll: () => [],
    },
    on(
      event: string,
      listener: (...args: unknown[]) => unknown,
      options?: { readonly prepend?: boolean; readonly global?: boolean },
    ) {
      if (this !== ctx) throw new Error('ctx.on must keep its context receiver')
      const list = listeners.get(event) ?? []
      list.push({ listener, ...(options === undefined ? {} : { options }) })
      listeners.set(event, list)
      return () => {}
    },
    effect(fn: () => unknown) {
      return fn()
    },
    get: () => undefined,
  }
  try {
    registerTools(ctx as never, { dataDir: dir })
    const gates = listeners.get('tools/pre-execute') ?? []
    assert.equal(gates.length, 1, 'registerTools must install exactly one tools/pre-execute gate')
    assert.equal(gates[0]?.options?.prepend, true, 'the confirmation gate must run before other pre-execute policy')

    let nextCalls = 0
    const next = async () => {
      nextCalls += 1
      return { kind: 'allow' }
    }
    for (const name of ['schedule_create', 'schedule_edit']) {
      const decision = await gates[0]!.listener({ name, arguments: {}, agent: { session: { id: 's1' } } }, next)
      assert.equal((decision as { readonly kind?: unknown }).kind, 'ask', name)
      const rendered = JSON.stringify(decision)
      assert.match(rendered, /确认/)
      assert.match(rendered, new RegExp(name))
    }
    assert.equal(nextCalls, 0, 'a schedule call must not fall through to the next policy listener')

    const ordinary = await gates[0]!.listener({ name: 'read', arguments: { file_path: 'README.md' } }, next)
    assert.deepEqual(ordinary, { kind: 'allow' })
    assert.equal(nextCalls, 1, 'non-schedule tools must preserve the existing waterfall')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
