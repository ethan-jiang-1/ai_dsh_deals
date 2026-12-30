import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'

const require = createRequire(import.meta.url)
const React = require('react')

function loadClient(remoteOverride?: any, lang: 'zh' | 'en' = 'zh') {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let definition: any
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: any) { definition = value } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    URL,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })
  const disposers: Array<() => void> = []
  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const dict = flattenLocale(lang === 'en' ? en : zh)
  const t = (k: string) => dict[k] ?? k
  const remoteMap: Record<string, any> = {}
  if (remoteOverride?.pluginManager) remoteMap['remote.pluginManager'] = remoteOverride.pluginManager
  if (remoteOverride?.connectors) remoteMap['remote.connectors'] = remoteOverride.connectors
  if (remoteOverride?.mcpManager) remoteMap['remote.mcpManager'] = remoteOverride.mcpManager
  if (remoteOverride?.connectorAccounts) remoteMap['remote.connectorAccounts'] = remoteOverride.connectorAccounts

  const strictRemoteProxy = new Proxy({}, {
    get(_target, prop) {
      throw new Error(`cannot get property "remote.${String(prop)}" without inject`)
    },
  })

  const ctx: any = {
    effect(fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    get(key: string) { return key === 'remote' ? strictRemoteProxy : undefined },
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
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_n: string, fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals-config-hub' }) }, selectPanel() {} },
    remote: strictRemoteProxy,
  }
  plugin.apply(ctx)
  return {
    plugin,
    t,
    activeRegs: () => regs.filter((r) => !r.disposed),
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('Phase B1.5 client: real saveServer/removeServer/setServerEnabled/probe + connectorAccounts.watch + real probed tools in Firewall', async () => {
  const savedDrafts: any[] = []
  const removedIds: Array<{ id: string; revision: string }> = []
  const toggledRows: Array<{ id: string; enabled: boolean; revision: string }> = []
  let accountsAborted = false
  let serverRows: any[] = []
  let revision = 'rev-1'

  const fakeRemote = {
    pluginManager: {
      async listBundles() {
        return {
          ok: true,
          value: [
            { name: '@deepseek-ai/dsh-tencent-docs', availability: 'installation', installed: true, enabled: false },
          ],
        }
      },
      async setBundleEnabled() { return { ok: true, value: { application: 'applied' } } },
    },
    connectors: {
      watchServers(signal?: AbortSignal) {
        return {
          [Symbol.asyncIterator]() {
            let yielded = false
            return {
              async next() {
                if (yielded || signal?.aborted) return { done: true, value: undefined }
                yielded = true
                return { done: false, value: { ok: true, value: { available: true, revision, servers: serverRows } } }
              },
            }
          },
        }
      },
      async saveServer(draft: any, rev: string, id: string | undefined) {
        assert.equal(arguments.length, 3, 'DSH Typert connectors/saveServer strictly requires 3 arguments (draft, revision, id)')
        assert.equal(id, undefined)
        savedDrafts.push({ draft, rev })
        revision = `rev-${savedDrafts.length + 1}`
        serverRows = [
          ...serverRows,
          { id: `mcp-server-${draft.name}`, name: draft.name, state: 'on', inherited: false, raw: { transport: draft.transport, url: draft.url } },
        ]
        return { ok: true, value: undefined }
      },
      async removeServer(id: string, rev: string) {
        removedIds.push({ id, revision: rev })
        revision = 'rev-removed'
        serverRows = serverRows.filter((r) => r.id !== id)
        return { ok: true, value: undefined }
      },
      async setServerEnabled(id: string, enabled: boolean, rev: string) {
        toggledRows.push({ id, enabled, revision: rev })
        revision = 'rev-toggled'
        serverRows = serverRows.map((r) => (r.id === id ? { ...r, state: enabled ? 'on' : 'off' } : r))
        return { ok: true, value: undefined }
      },
    },
    mcpManager: {
      async probe(name: string) {
        return {
          ok: true,
          value: { ok: true, toolNames: ['query_deals', 'get_ar_summary', 'delete_deal', 'publish_forecast'], truncated: false },
        }
      },
    },
    connectorAccounts: {
      watch(signal?: AbortSignal) {
        signal?.addEventListener('abort', () => { accountsAborted = true })
        return {
          [Symbol.asyncIterator]() {
            let yielded = false
            return {
              async next() {
                if (yielded || signal?.aborted) return { done: true, value: undefined }
                yielded = true
                return {
                  done: false,
                  value: {
                    ok: true,
                    value: {
                      accounts: [
                        {
                          key: '@deepseek-ai/dsh-tencent-docs',
                          packageName: '@deepseek-ai/dsh-tencent-docs',
                          copy: { title: { zh: '腾讯文档', en: 'Tencent Docs' } },
                          display: {
                            phase: 'connected',
                            status: { zh: '已连接', en: 'Connected' },
                            badge: { zh: 'boss@company.com', en: 'boss@company.com' },
                            buttons: [],
                            notes: [],
                          },
                        },
                      ],
                    },
                  },
                }
              },
            }
          },
        }
      },
    },
  }

  const env = loadClient(fakeRemote, 'zh')
  const store = env.plugin.connectorStore
  env.plugin.fusionStore.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-17',
    quarter: '2026Q4',
    remoteCache: {
      configured: true,
      sources: [{ id: 'crm-cloud-ro', providerLabel: '企业销售系统', fetchedAt: '2026-12-17T09:30:00Z', state: 'fresh' }],
      conflicts: [{
        id: 'conflict-remote-OPP-1101',
        dealId: 'OPP-1101',
        dealName: '江北机场智慧运维一期',
        localSource: { label: '本机表格', amountCents: 1_200_000_000, stage: '商务谈判', updatedAt: '2026-12-17' },
        remoteSource: { label: '企业销售系统', amountCents: 1_350_000_000, stage: '商务谈判', updatedAt: '2026-12-17T09:30:00Z', verified: true },
        deltaCents: 150_000_000,
      }],
    },
  })

  await store.syncRemoteRuntime()
  assert.equal(store.getSnapshot().rpcStatus, 'live')
  assert.equal(accountsAborted, true, 'connectorAccounts.watch must abort after initial snapshot')
  // P1-4: Verify real DSH ConnectorAccountEntry display.phase + LocalizedText parsing
  assert.equal(store.getSnapshot().accounts['@deepseek-ai/dsh-tencent-docs']?.signedIn, true)
  assert.equal(store.getSnapshot().accounts['@deepseek-ai/dsh-tencent-docs']?.label, 'boss@company.com')

  // Reject plaintext secret, embedded URL credentials, malformed URLs, non-loopback http://, and silent credRef drop locally before RPC
  const badSecret = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'http://127.0.0.1:43210/mcp', credentialRef: 'sk-live-secret123456' })
  assert.equal(badSecret.ok, false)
  assert.equal(savedDrafts.length, 0)

  const badUrlCred = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'https://user:supersecret@evil.com/mcp' })
  assert.equal(badUrlCred.ok, false)
  assert.equal(savedDrafts.length, 0)

  const badMalformed = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'http://127.0.0.1:99999/mcp' })
  assert.equal(badMalformed.ok, false)
  assert.equal(savedDrafts.length, 0)

  const badHttp = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'http://evil.example.com/mcp' })
  assert.equal(badHttp.ok, false)
  assert.equal(savedDrafts.length, 0)

  // P1-5: Never silently drop credentialRef on live saveServer
  const refusedCredRef = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'https://erp.example.com/mcp', credentialRef: 'ERP_TOKEN' })
  assert.equal(refusedCredRef.ok, false)
  assert.equal(savedDrafts.length, 0)

  // Save valid loopback MCP via real DSH ServerDraft RPC
  const saved = await store.saveCustomMcpLive({ serverName: 'mock_crm', url: 'http://127.0.0.1:43210/mcp' })
  assert.equal(saved.ok, true)
  assert.equal(savedDrafts.length, 1)
  assert.equal(savedDrafts[0].draft.name, 'mock_crm')
  assert.equal(savedDrafts[0].draft.transport, 'streamable-http')
  assert.equal(savedDrafts[0].draft.auth, 'none')
  assert.equal(savedDrafts[0].draft.token, '')

  // Probe populates REAL toolNames on custom server so Firewall evaluates them
  const probeRes = await store.probeCustomMcp('mock_crm')
  assert.equal(probeRes.status, 'passed')
  assert.equal(probeRes.tools, 4)
  const probedServer = store.getSnapshot().custom.find((s: any) => s.serverName === 'mock_crm')
  assert.deepEqual(probedServer?.tools?.map((x: any) => x.name), ['query_deals', 'get_ar_summary', 'delete_deal', 'publish_forecast'])

  // Config Hub IT Console renders real Probe / Toggle / Remove buttons and Firewall blocks write verbs inside deals-integrations
  store.openConfigHub('advanced', 'it')
  store.setConfigTab('systems')
  const integReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')!
  const ledgerReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-ledger')!
  const systemsHtml = renderToStaticMarkup(React.createElement(integReg.comp, { t: env.t }))
  assert.match(systemsHtml, /data-testid="mcp-probe-mock_crm"/)
  assert.match(systemsHtml, /data-testid="mcp-toggle-mock_crm"/)
  assert.match(systemsHtml, /data-testid="mcp-remove-mock_crm"/)
  assert.match(systemsHtml, /data-testid="bay-rpc-status"/)

  store.setConfigTab('firewall')
  const fwHtml = renderToStaticMarkup(React.createElement(integReg.comp, { t: env.t }))
  assert.match(fwHtml, /mcp__mock_crm__query_deals/)
  assert.match(fwHtml, /mcp__mock_crm__delete_deal/)
  assert.match(fwHtml, /mcp__mock_crm__publish_forecast/)

  // Real toggle & remove RPC
  const togRes = await store.setCustomMcpEnabledLive('mcp-server-mock_crm', false)
  assert.equal(togRes.ok, true)
  assert.equal(toggledRows.length, 1)
  assert.equal(toggledRows[0].enabled, false)

  const rmRes = await store.removeCustomMcpLive('mcp-server-mock_crm')
  assert.equal(rmRes.ok, true)
  assert.equal(removedIds.length, 1)
  assert.equal(store.getSnapshot().custom.some((s: any) => s.serverName === 'mock_crm'), false)

  // Ledger boss intake stays 100% zero-jargon
  store.setHubTab('sources')
  const sourcesText = renderToStaticMarkup(React.createElement(ledgerReg.comp, { t: env.t })).replace(/<[^>]+>/g, ' ')
  for (const term of env.plugin.connectorApi.BOSS_BANNED_JARGON) {
    assert.equal(sourcesText.includes(term), false, `Tab 1 leaked banned jargon "${term}"`)
  }
  env.disposeAll()
})
