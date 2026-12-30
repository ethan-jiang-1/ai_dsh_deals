import test from 'node:test'
import assert from 'node:assert/strict'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { sanitizeMcpSystemPromptAssembly } from '../../packages/dsh-deals-butler/src/tools/connector-guard-hooks.ts'

interface ContextProvider {
  readonly name: string
  readonly order: number
  readonly required?: boolean
  readonly text: string | (() => string)
}

interface PromptLayer {
  readonly contexts: Map<string, ContextProvider>
}

function createFakeSystemPromptService() {
  const globalLayer: PromptLayer = { contexts: new Map() }
  const scopedLayers = new Map<object, PromptLayer>()

  function getOrCreateLayer(scope?: object): PromptLayer {
    if (!scope) return globalLayer
    let layer = scopedLayers.get(scope)
    if (!layer) {
      layer = { contexts: new Map() }
      scopedLayers.set(scope, layer)
    }
    return layer
  }

  function mergeContexts(scope?: object): Map<string, ContextProvider> {
    const merged = new Map<string, ContextProvider>(globalLayer.contexts)
    if (scope) {
      const scoped = scopedLayers.get(scope)
      if (scoped) {
        for (const [k, v] of scoped.contexts.entries()) merged.set(k, v)
      }
    }
    return merged
  }

  function resolveText(provider: ContextProvider): string {
    return typeof provider.text === 'function' ? provider.text() : provider.text
  }

  function makeScopedApi(scope?: object) {
    return {
      context(provider: ContextProvider): () => void {
        const layer = getOrCreateLayer(scope)
        layer.contexts.set(provider.name, provider)
        return () => {
          if (layer.contexts.get(provider.name) === provider) {
            layer.contexts.delete(provider.name)
          }
        }
      },
      // Faithful replica of @deepseek-ai/dsh-system-prompt/src/index.ts refreshContext()
      refreshContext(assembly: { sections: Array<{ name: string; text: string }>; contexts: Array<{ name: string; text: string }> }, ctx?: { scope?: object }) {
        const providers = mergeContexts(ctx?.scope)
        const required = new Map([...providers].filter(([, entry]) => entry.required === true))
        const contexts: Array<{ name: string; text: string }> = []
        for (const accepted of assembly.contexts) {
          const provider = providers.get(accepted.name)
          required.delete(accepted.name)
          contexts.push(provider === undefined ? accepted : { name: provider.name, text: resolveText(provider) })
        }
        for (const provider of required.values()) {
          const index = contexts.findIndex((entry) => {
            const next = providers.get(entry.name)
            return next !== undefined && next.order > provider.order
          })
          contexts.splice(index < 0 ? contexts.length : index, 0, { name: provider.name, text: resolveText(provider) })
        }
        return { ...assembly, contexts }
      },
      snapshotContexts(scope?: object) {
        const merged = mergeContexts(scope)
        return [...merged.values()].sort((a, b) => a.order - b.order).map((p) => ({ name: p.name, text: resolveText(p) }))
      },
      scopedApi: makeScopedApi,
      hasScopedOverride(targetScope: object, name: string) {
        return scopedLayers.get(targetScope)?.contexts.has(name) === true
      },
    }
  }

  return makeScopedApi(undefined)
}

test('deals agent scope shadows required *:cli context to 0 bytes even after refreshContext while sibling preset keeps original text and disposal cleans up', async () => {
  const promptSvc = createFakeSystemPromptService()
  promptSvc.context({
    name: 'feishu:cli',
    order: 220,
    required: true,
    text: 'Run /usr/local/bin/lark-cli im search to query chats',
  })

  const listeners = new Map<string, Array<Function>>()
  const presetByCtx = new WeakMap<object, string>()
  const ctx = {
    tools: {
      register: () => () => {},
      guard: () => () => {},
      getAll: () => [],
      get: () => undefined,
    },
    workingDirectory: {
      ensure: async () => '/tmp',
      get: () => '/tmp',
    },
    effect(fn: () => unknown) { fn() },
    get(key: string) {
      if (key === 'systemPrompt') return promptSvc
      if (key === 'agentPresets') {
        return { composedPreset: (target: object) => presetByCtx.get(target) ?? 'standard' }
      }
      return undefined
    },
    on(event: string, fn: Function) {
      const list = listeners.get(event) ?? []
      list.push(fn)
      listeners.set(event, list)
      return () => {}
    },
  }
  registerTools(ctx as never, {})

  const dealsCleanupFns: Array<() => void> = []
  const dealsAgentCtx = {
    tools: { getAll: () => [], restrict: () => () => {} },
    systemPrompt: promptSvc.scopedApi({ id: 'deals-scope' }),
    effect(fn: () => () => void) { dealsCleanupFns.push(fn()) },
  }
  const dealsScopeKey = { id: 'deals-scope' }
  dealsAgentCtx.systemPrompt = promptSvc.scopedApi(dealsScopeKey)
  presetByCtx.set(dealsAgentCtx, 'deals')
  const dealsAgent = { session: { id: 's-deals' }, ctx: dealsAgentCtx }

  const standardAgentCtx = {
    tools: { getAll: () => [], restrict: () => () => {} },
    systemPrompt: promptSvc.scopedApi({ id: 'std-scope' }),
    effect() {},
  }
  const stdScopeKey = { id: 'std-scope' }
  standardAgentCtx.systemPrompt = promptSvc.scopedApi(stdScopeKey)
  presetByCtx.set(standardAgentCtx, 'standard')
  const standardAgent = { session: { id: 's-std' }, ctx: standardAgentCtx }

  for (const fn of listeners.get('agent/created') ?? []) {
    fn({ agent: dealsAgent })
    fn({ agent: standardAgent })
  }

  const assembleHandlers = listeners.get('system-prompt/assemble') ?? []
  const runAssemble = async (agent: unknown, scope: object) => {
    const base = { sections: [], contexts: promptSvc.snapshotContexts(scope) }
    let idx = 0
    const next = async (): Promise<typeof base> => {
      if (idx >= assembleHandlers.length) return base
      const fn = assembleHandlers[idx++]!
      return await fn(base, { scope: agent }, next)
    }
    return await next()
  }

  // Run system-prompt/assemble then refreshContext (simulating agent.ts before LLM call)
  const dealsAssembled = await runAssemble(dealsAgent, dealsScopeKey)
  const dealsRefreshed = promptSvc.refreshContext(dealsAssembled, { scope: dealsScopeKey })
  const dealsCli = dealsRefreshed.contexts.find((c) => c.name === 'feishu:cli')
  assert.equal(dealsCli?.text, '', 'deals agent feishu:cli must remain empty (0 bytes) AFTER refreshContext()')

  const stdAssembled = await runAssemble(standardAgent, stdScopeKey)
  const stdRefreshed = promptSvc.refreshContext(stdAssembled, { scope: stdScopeKey })
  const stdCli = stdRefreshed.contexts.find((c) => c.name === 'feishu:cli')
  assert.equal(stdCli?.text, 'Run /usr/local/bin/lark-cli im search to query chats', 'sibling standard preset must retain original *:cli text')

  // Verify belt-and-suspenders sanitizeMcpSystemPromptAssembly blanks contexts too
  const direct = sanitizeMcpSystemPromptAssembly({
    sections: [],
    contexts: [{ name: 'wecom:cli', text: 'Run wecom-cli' }, { name: 'workspace:info', text: 'Keep me' }],
  }, { allowedMcpTools: [], allowedMcpResourceServers: [] }, new Set())
  assert.equal(direct.contexts?.[0]?.text, '')
  assert.equal(direct.contexts?.[1]?.text, 'Keep me')

  // Dispose deals agent -> shadow provider must be removed cleanly
  for (const fn of listeners.get('agent/disposed') ?? []) fn({ agent: dealsAgent })
  assert.equal(promptSvc.hasScopedOverride(dealsScopeKey, 'feishu:cli'), false, 'agent/disposed must clean up shadow provider')
})
