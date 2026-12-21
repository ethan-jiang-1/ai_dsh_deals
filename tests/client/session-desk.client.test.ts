import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')

const rawRealSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-21', demo: true })
const SAMPLE_SNAPSHOT: any = {
  ...rawRealSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

const EMPTY_SNAPSHOT: any = {
  ok: false,
  code: 'DATA_EMPTY',
  shellMode: 'standalone',
  dataDir: '/tmp/empty/生意管家',
  message: '没有找到可读的生意数据',
}

const flatZh = flattenLocale(zh)
const tZh = (k: string) => flatZh[k] ?? k

function loadClientPlugin(serviceOverrides: Record<string, any> = {}) {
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

  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const services: Record<string, any> = {
    sidebarRight: {
      mounted: { getSnapshot: () => true },
      opened: [] as any[],
      openTab(kind: string, opts?: any) { this.opened.push({ kind, opts }) },
      openContent(kind: string, params?: any, opts?: any) { this.opened.push({ kind, params, opts }) },
    },
    ...serviceOverrides,
  }
  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get(key: string) { return services[key] },
    inject(names: string[], cb: any) {
      if (names.every((n) => n in services)) {
        const subDisposers: Array<() => void> = []
        const ret = cb({ ...ctx, effect(fn: any) { const d = fn(); if (typeof d === 'function') subDisposers.push(d) } })
        if (typeof ret === 'function') subDisposers.push(ret)
        disposers.push(() => { for (const d of subDisposers.splice(0)) d() })
      }
    },
    locale: { register: () => () => {}, bind: () => tZh },
    slots: {
      inject(_name: string, fn: any) {
        const ret = fn()
        if (typeof ret === 'function') disposers.push(ret)
      },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    ...services,
  }

  plugin.apply(ctx)
  return {
    plugin,
    ctx,
    regs,
    activeRegs: () => regs.filter((r) => !r.disposed),
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
    services,
  }
}

function render(node: any) {
  return renderToStaticMarkup(node)
}

test('conversation.view deals-session-desk is standalone-only and disposes cleanly on mode switch or unload', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  // Initially shared mode: must NOT register deals-session-desk
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), false)

  // Switch to standalone: must register
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const reg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(reg, 'standalone mode must register conversation.view id deals-session-desk')
  assert.equal(typeof reg.opts.label, 'function')
  assert.ok(reg.opts.label().length > 0)

  // Switch back to shared: must dispose
  store.setSnapshotData({ ...structuredClone(SAMPLE_SNAPSHOT), shellMode: 'shared' })
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), false)

  // Re-enter standalone then full unload
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  assert.equal(env.activeRegs().some((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk'), true)
  env.disposeAll()
  assert.equal(env.activeRegs().length, 0)
})

test('DealsSessionDeskView renders overview, quote, deal, collection, and empty cold-start with isolation: isolate', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const reg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')
  assert.ok(reg, 'deals-session-desk must be registered')

  // 1. Overview mode
  const overviewHtml = render(React.createElement(reg.comp, {
    sessionId: 's-ov',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-ov': { projectionValues: { agentPreset: 'deals', dealsMatter: null } } } }),
    openView: () => {},
  }))
  assert.match(overviewHtml, /data-testid="deals-session-desk"/)
  assert.match(overviewHtml, /isolation:isolate/)
  assert.match(overviewHtml, /850/)
  assert.match(overviewHtml, /BJ-2026-1201/)

  // 2. Quote mode (anchored)
  const quoteHtml = render(React.createElement(reg.comp, {
    sessionId: 's-q',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-q': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'BJ-2026-1201' } } } } }),
    openView: () => {},
  }))
  assert.match(quoteHtml, /data-testid="quote-sandbox"/)
  assert.match(quoteHtml, /BJ-2026-1201/)
  assert.match(quoteHtml, /8\.86%/)
  assert.match(quoteHtml, /必须谈的条款/)

  // 3. Deal mode (anchored)
  const dealId = SAMPLE_SNAPSHOT.health.attention[0].opportunityId
  const dealHtml = render(React.createElement(reg.comp, {
    sessionId: 's-d',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-d': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: dealId } } } } }),
    openView: () => {},
  }))
  assert.match(dealHtml, new RegExp(dealId))
  assert.match(dealHtml, /已发现/)
  assert.match(dealHtml, /<details/)

  // 4. Collection mode (anchored HT-2026-047)
  const colHtml = render(React.createElement(reg.comp, {
    sessionId: 's-c',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-c': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'HT-2026-047' } } } } }),
    openView: () => {},
  }))
  assert.match(colHtml, /HT-2026-047/)
  assert.match(colHtml, /宁海化工/)
  assert.match(colHtml, /逾期/)

  // 5. Cold-start empty snapshot: no demo tokens leaked
  store.setSnapshotError(EMPTY_SNAPSHOT)
  const emptyHtml = render(React.createElement(reg.comp, {
    sessionId: 's-empty',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-empty': { projectionValues: { agentPreset: 'deals', dealsMatter: null } } } }),
    openView: () => {},
  }))
  assert.equal(emptyHtml.includes('江北机场'), false)
  assert.equal(emptyHtml.includes('BJ-2026-1201'), false)
  assert.equal(emptyHtml.includes('HT-2026-047'), false)
})


test('SHELL_CSS configures container-type: inline-size and auto-fit grids on Decision Desk', () => {
  assert.ok(SHELL_CSS.includes('.dbt-desk-root'), 'SHELL_CSS must include .dbt-desk-root')
  assert.ok(SHELL_CSS.includes('container-type: inline-size'), 'dbt-desk-root must declare container-type: inline-size')
  assert.match(SHELL_CSS, /\.dbt-desk-kpi-grid\s*\{[^}]*auto-fit/)
  assert.match(SHELL_CSS, /\.dbt-desk-priority-grid\s*\{[^}]*auto-fit/)
  assert.match(SHELL_CSS, /\.dbt-desk-two-col\s*\{[^}]*auto-fit/)
})
