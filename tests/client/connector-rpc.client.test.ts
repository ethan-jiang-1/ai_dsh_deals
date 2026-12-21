import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'

const require = createRequire(import.meta.url)
const React = require('react')

function loadClient(remoteOverride?: any) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let definition: any
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: any) { definition = value } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })
  const disposers: Array<() => void> = []
  const flatZh = flattenLocale(zh)
  const remoteMap: Record<string, any> = {}
  if (remoteOverride?.pluginManager) remoteMap['remote.pluginManager'] = remoteOverride.pluginManager
  if (remoteOverride?.connectors) remoteMap['remote.connectors'] = remoteOverride.connectors
  if (remoteOverride?.mcpManager) remoteMap['remote.mcpManager'] = remoteOverride.mcpManager

  // Enforce Cordis strict-inject semantics: un-injected access to ctx.remote.* MUST throw
  const strictRemoteProxy = new Proxy({}, {
    get(_target, prop) {
      throw new Error(`cannot get property "remote.${String(prop)}" without inject`)
    },
  })

  const ctx: any = {
    effect(fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    get(key: string) {
      if (key === 'remote') return strictRemoteProxy
      return undefined
    },
    inject(names: string[], cb: any) {
      if (!Array.isArray(names) || !names.every((n) => n in remoteMap)) return { dispose() {} }
      const scopedRemote: Record<string, any> = {}
      for (const n of names) {
        if (n.startsWith('remote.')) scopedRemote[n.slice('remote.'.length)] = remoteMap[n]
      }
      const subDisposers: Array<() => void> = []
      const scope = {
        ...ctx,
        remote: scopedRemote,
        get(key: string) { return names.includes(key) ? remoteMap[key] : undefined },
        effect(fn: any) { const d = fn(); if (typeof d === 'function') subDisposers.push(d) },
      }
      const ret = cb(scope)
      if (typeof ret === 'function') subDisposers.push(ret)
      const dispose = () => { for (const d of subDisposers.splice(0)) d() }
      disposers.push(dispose)
      return { dispose }
    },
    locale: { register: () => () => {}, bind: () => (k: string) => flatZh[k] ?? k },
    slots: { inject(_n: string, fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) }, register: () => () => {} },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    remote: strictRemoteProxy,
  }
  plugin.apply(ctx)
  return {
    plugin,
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('Phase B1 client: connectorStore hydrates snapshot.hybridSources and gracefully degrades to rpcStatus=unavailable when remote services are absent', async () => {
  const env = loadClient(undefined)
  const store = env.plugin.connectorStore
  env.plugin.fusionStore.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-21',
    quarter: '2026Q4',
    hybridSources: {
      configured: true,
      hasMapping: true,
      mappingUnit: 'wan',
      hasGuardPolicy: true,
      allowlistedMcpCount: 3,
    },
  })
  await store.syncRemoteRuntime()
  const snap = store.getSnapshot()
  assert.equal(snap.rpcStatus, 'unavailable')
  assert.equal(snap.hybridSources?.hasMapping, true)
  assert.equal(snap.hybridSources?.allowlistedMcpCount, 3)
  assert.equal(snap.mapping.unit, 'wan')
  env.disposeAll()
})

test('Phase B1 client: connectorStore wires real DSH pluginManager (availability: installation), connectors.watchServers (CustomServerView), and mcpManager.probe (toolNames & ok:false)', async () => {
  const probeCalls: string[] = []
  const switchCalls: Array<{ name: string; enabled: boolean }> = []
  let watchAborted = false
  const fakeRemote = {
    pluginManager: {
      async listBundles() {
        return {
          ok: true,
          value: [
            { name: '@deepseek-ai/dsh-tencent-docs', availability: 'installation', installed: false, enabled: true },
            { name: '@deepseek-ai/dsh-feishu', availability: 'installation', installed: false, enabled: false },
          ],
        }
      },
      async setBundleEnabled(name: string, enabled: boolean) {
        switchCalls.push({ name, enabled })
        return { ok: false, error: { code: 'refused', message: 'read-only policy denied switch' } }
      },
    },
    connectors: {
      watchServers(signal?: AbortSignal) {
        signal?.addEventListener('abort', () => { watchAborted = true })
        return {
          async *[Symbol.asyncIterator]() {
            yield {
              value: {
                available: true,
                revision: 'rev-42',
                servers: [
                  {
                    id: 'srv-1',
                    name: 'kingdee_ro',
                    state: 'on',
                    raw: { transport: 'streamable-http', url: 'https://erp.example.com/mcp' },
                    inherited: false,
                  },
                  {
                    id: 'srv-2',
                    name: 'legacy_erp',
                    state: 'off',
                    raw: { transport: 'stdio', command: 'legacy-mcp' },
                    inherited: false,
                  },
                ],
              },
            }
          },
        }
      },
    },
    mcpManager: {
      async probe(name: string) {
        probeCalls.push(name)
        if (name === 'legacy_erp') {
          return { ok: true, value: { ok: false, stage: 'connect', message: 'ECONNREFUSED' } }
        }
        return { ok: true, value: { ok: true, toolNames: ['list_deals', 'get_ar', 'list_invoices', 'get_summary'], truncated: false } }
      },
    },
  }

  const env = loadClient(fakeRemote)
  const store = env.plugin.connectorStore
  await store.syncRemoteRuntime()
  const snap = store.getSnapshot()
  assert.equal(snap.rpcStatus, 'live')
  assert.equal(snap.remoteRevision, 'rev-42')
  assert.equal(watchAborted, true, 'watchServers stream must be aborted cleanly after initial snapshot')

  const td = snap.official.find((c: any) => c.id === 'tencent-docs')
  const fs = snap.official.find((c: any) => c.id === 'feishu')
  assert.equal(td?.bundleStatus, 'enabled')
  assert.equal(td?.phase, 'connected')
  assert.equal(fs?.bundleStatus, 'installed')
  assert.equal(fs?.phase, 'disconnected')

  assert.ok(snap.custom.some((c: any) => c.serverName === 'kingdee_ro' && c.phase === 'connected' && c.url === 'https://erp.example.com/mcp'))
  assert.ok(snap.custom.some((c: any) => c.serverName === 'legacy_erp' && c.phase === 'disconnected' && c.transport === 'stdio'))

  // Live probe parses real DSH McpProbeResult toolNames length and value.ok === false
  await store.probeCustomMcp('kingdee_ro')
  assert.equal(store.getSnapshot().probeStates.kingdee_ro?.status, 'passed')
  assert.equal(store.getSnapshot().probeStates.kingdee_ro?.tools, 4)

  await store.probeCustomMcp('legacy_erp')
  assert.equal(store.getSnapshot().probeStates.legacy_erp?.status, 'failed')
  assert.match(String(store.getSnapshot().probeStates.legacy_erp?.message ?? ''), /ECONNREFUSED/)
  assert.deepEqual(probeCalls, ['kingdee_ro', 'legacy_erp'])

  // Live refusal surfaces error honestly without silently faking success
  const toggled = await store.toggleOfficialConnectLive('tencent-docs', '@deepseek-ai/dsh-tencent-docs')
  assert.equal(toggled.ok, false)
  assert.equal(switchCalls.length, 1)
  assert.match(String(store.getSnapshot().rpcError ?? ''), /denied/i)
  env.disposeAll()
})
