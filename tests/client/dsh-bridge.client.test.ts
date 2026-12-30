import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { CSS, SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const BRIDGE_PATH = resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/dsh-bridge.ts')
const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const tZh = (key: string): string => flatZh[key] ?? key

function createFakeStorage(seed: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(seed))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, String(value)) },
    removeItem: (key: string) => { map.delete(key) },
    dump: () => Object.fromEntries(map.entries()),
  }
}

function loadClientBundle(opts: {
  initialPanelId?: string | null
  storageSeed?: Record<string, string>
  title?: string
  iconHref?: string
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>
} = {}) {
  const bundleSource = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/lib/client/index.js'), 'utf8')
  const storage = createFakeStorage(opts.storageSeed)
  const linkEl = {
    attrs: { rel: 'icon', href: opts.iconHref ?? '/dsh.svg' } as Record<string, string>,
    getAttribute(name: string) { return this.attrs[name] ?? null },
    setAttribute(name: string, val: string) { this.attrs[name] = val },
    removeAttribute(name: string) { delete this.attrs[name] },
  }
  const appendedStyles: Array<{ textContent: string; remove(): void }> = []
  const fakeDoc = {
    title: opts.title ?? 'DeepSeek Harness',
    head: { appendChild(el: { textContent: string; remove(): void }) { appendedStyles.push(el) } },
    createElement() {
      return {
        textContent: '',
        setAttribute() {},
        remove() {},
      }
    },
    querySelectorAll(sel: string) {
      return sel === 'link[rel="icon"]' ? [linkEl] : []
    },
    querySelector() { return null },
    addEventListener() {},
    removeEventListener() {},
  }
  let definition: { factory: (req: (n: string) => unknown) => Record<string, unknown> } | undefined
  vm.runInNewContext(bundleSource, {
    window: {
      __ModuleLoader__: { load(value: typeof definition) { definition = value } },
      innerWidth: 1440,
      innerHeight: 900,
      localStorage: storage,
    },
    document: fakeDoc,
    localStorage: storage,
    fetch: opts.fetchImpl ?? (async () => new Response('{}', { status: 200 })),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition!.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  }) as {
    apply(ctx: Record<string, unknown>): void
    fusionStore: {
      setSnapshotData(next: unknown): void
      getSnapshot(): { shellMode?: string; snapshot?: unknown }
      ensureLoaded(fetchFn: (url: string, init?: RequestInit) => Promise<Response>, url: string, signal?: AbortSignal): Promise<void>
    }
    components: Record<string, React.ComponentType<Record<string, unknown>>>
  }

  let activePanelId: string | null = opts.initialPanelId === undefined ? null : opts.initialPanelId
  const panelListeners = new Set<() => void>()
  const selectPanelCalls: Array<string | null> = []
  const regs: Array<{ opts: Record<string, unknown>; comp: React.ComponentType<Record<string, unknown>>; disposed: boolean }> = []
  const disposers: Array<() => void> = []

  const sidebarRightCalls: Array<{ method: string; args: unknown[] }> = []
  const sidebarRight = {
    mounted: { getSnapshot: () => ({ id: 'sr' }) },
    isExpanded: () => true,
    toggleExpanded: () => { sidebarRightCalls.push({ method: 'toggleExpanded', args: [] }) },
    openTab: (kind: string, o?: unknown) => { sidebarRightCalls.push({ method: 'openTab', args: [kind, o] }) },
    openContent: (kind: string, p?: unknown, o?: unknown) => { sidebarRightCalls.push({ method: 'openContent', args: [kind, p, o] }) },
    openResource: (addr: string, o?: unknown) => { sidebarRightCalls.push({ method: 'openResource', args: [addr, o] }) },
  }

  const ctx: Record<string, unknown> = {
    effect(fn: () => unknown) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get(key: string) {
      if (key === 'sidebarRight') return sidebarRight
      return undefined
    },
    sidebarRight,
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => tZh, subscribe: () => () => {} },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(o: Record<string, unknown>, comp: React.ComponentType<Record<string, unknown>>) {
        const entry = { opts: o, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId }),
        subscribe: (fn: () => void) => { panelListeners.add(fn); return () => { panelListeners.delete(fn) } },
      },
      selectPanel(next: string | null) {
        selectPanelCalls.push(next)
        activePanelId = next
        for (const fn of panelListeners) fn()
      },
    },
  }
  plugin.apply(ctx)
  return {
    plugin,
    fakeDoc,
    linkEl,
    storage,
    selectPanelCalls,
    sidebarRightCalls,
    activeRegs: () => regs.filter((r) => !r.disposed),
    setPanel(next: string | null) {
      activePanelId = next
      for (const fn of panelListeners) fn()
    },
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('dsh-bridge.ts exists and exposes real-DSH-aligned helpers without phantom sidebarRight APIs', async () => {
  assert.equal(existsSync(BRIDGE_PATH), true, 'dsh-bridge.ts must exist as the single host boundary')
  const bridge = await import('../../packages/dsh-deals-butler/src/client/dsh-bridge.ts')
  for (const fnName of [
    'isRightbarMounted',
    'isRightbarExpanded',
    'collapseRightbar',
    'toggleRightbar',
    'openRightbarTab',
    'openRightbarContent',
    'openRightbarResourceSplit',
    'replaceGuideTab',
    'resolveInitializedWorkspaceId',
    'formatRemoteCommandError',
    'createStandaloneSlotController',
    'createMainViewPersistenceController',
  ]) {
    assert.equal(typeof (bridge as Record<string, unknown>)[fnName], 'function', `missing export ${fnName}`)
  }

  let splitOpts: Record<string, unknown> | undefined
  const resSplit = bridge.openRightbarResourceSplit(
    {
      get: () => ({
        mounted: { getSnapshot: () => ({ id: 'sr' }) },
        openResource: (_addr: string, opts?: Record<string, unknown>) => { splitOpts = opts },
      }),
    },
    'dsh-file://session/a.csv',
  )
  assert.equal(resSplit.ok, true)
  assert.equal(splitOpts?.preferNewPane, true)
  assert.equal('destination' in (splitOpts ?? {}), false, 'openResource split must NOT pass conflicting destination')

  let tabActionCalls: Array<{ kind: string; opts: unknown }> = []
  let closeCalls = 0
  const guideRes = bridge.replaceGuideTab(
    {
      tab: {
        actions: {
          openTab: (kind: string, opts?: unknown) => { tabActionCalls.push({ kind, opts }) },
          close: () => { closeCalls += 1 },
        },
      },
    },
    null,
    'deals-sandbox',
  )
  assert.equal(guideRes.ok, true)
  assert.deepEqual(tabActionCalls, [{ kind: 'deals-sandbox', opts: { replaceTab: true } }])
  assert.equal(closeCalls, 1)

  assert.equal(bridge.resolveInitializedWorkspaceId({ workspaceId: 'ws-real' }), 'ws-real')
  assert.equal(bridge.formatRemoteCommandError({ code: 'BAD', message: 'bad deal' }), 'BAD: bad deal')
  assert.equal(bridge.formatRemoteCommandError(new Error('boom')).includes('[object Object]'), false)
})

test('shared mode isolation: 27 static slots only, zero brand/title/favicon/whale/landing hijacks; standalone activates 40 and cleans up', () => {
  const env = loadClientBundle({ initialPanelId: null, title: 'DeepSeek Harness', iconHref: '/dsh.svg' })
  try {
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'shared' })
    const sharedSlots = env.activeRegs().map((r) => r.opts.name)
    assert.equal(sharedSlots.length, 27, `shared mode must register only 27 static slots, got ${sharedSlots.length}: ${sharedSlots.join(',')}`)
    for (const forbidden of [
      'sidebar.brand.mark',
      'sidebar.brand.name',
      'conversation.hero.brand.mark',
      'sidebar.right.tab.guide',
      'conversation.input.permission',
      'conversation.view',
    ]) {
      assert.equal(sharedSlots.includes(forbidden), false, `shared mode must not register ${forbidden}`)
    }
    assert.equal(env.activeRegs().some((r) => r.opts.name === 'main' && (r.opts.key === 'deals-ledger' || r.opts.key === 'deals-rules' || r.opts.key === 'deals-integrations')), false)
    assert.equal(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), true, 'shared mode keeps settings.section summary')
    assert.equal(env.fakeDoc.title, 'DeepSeek Harness', 'shared mode must not mutate document.title')
    assert.equal(env.linkEl.getAttribute('href'), '/dsh.svg', 'shared mode must not replace favicon')
    assert.deepEqual(env.selectPanelCalls, [], 'shared mode must never auto-select deals home panel')

    // Switching to standalone unmounts settings.section (-1) and registers 14 standalone slots (27 - 1 + 14 = 40)
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    assert.equal(env.activeRegs().length, 40, `standalone mode must register 40 active slots, got ${env.activeRegs().length}`)
    assert.equal(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), false)
    assert.equal(env.fakeDoc.title, 'Minke 生意管家')
    assert.notEqual(env.linkEl.getAttribute('href'), '/dsh.svg')

    // Returning to shared disposes all standalone slots, restores settings.section, document title & favicon
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'shared' })
    assert.equal(env.activeRegs().length, 27)
    assert.equal(env.activeRegs().some((r) => r.opts.name === 'settings.section' && r.opts.id === 'deals-butler'), true)
    assert.equal(env.fakeDoc.title, 'DeepSeek Harness')
    assert.equal(env.linkEl.getAttribute('href'), '/dsh.svg')
  } finally {
    env.disposeAll()
  }
})

test('standalone reload preservation: active conversation is not hijacked back to deals home on reload', () => {
  const reloaded = loadClientBundle({
    initialPanelId: null,
    storageSeed: {
      'dsh.deals.lastMainView': 'conversation',
      'dsh.sessions.current': 'sess-123',
    },
  })
  try {
    reloaded.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    assert.deepEqual(reloaded.selectPanelCalls, [], 'reloading an active conversation must not hijack to Home')
    // User switches to Home and back to conversation -> persisted accurately
    reloaded.setPanel('deals')
    assert.equal(reloaded.storage.getItem('dsh.deals.lastMainView'), 'panel:deals')
    reloaded.setPanel(null)
    assert.equal(reloaded.storage.getItem('dsh.deals.lastMainView'), 'conversation')
  } finally {
    reloaded.disposeAll()
  }

  const coldStart = loadClientBundle({ initialPanelId: null })
  try {
    coldStart.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    assert.deepEqual(coldStart.selectPanelCalls, ['deals'], 'cold start in standalone must land on deals panel')
    // Switching across V11 Scheme A panels persists each panel id
    for (const panelId of ['deals-ledger', 'deals-rules', 'deals-integrations'] as const) {
      coldStart.setPanel(panelId)
      assert.equal(coldStart.storage.getItem('dsh.deals.lastMainView'), `panel:${panelId}`)
    }
  } finally {
    coldStart.disposeAll()
  }

  for (const panelId of ['deals-ledger', 'deals-rules', 'deals-integrations'] as const) {
    const restored = loadClientBundle({
      initialPanelId: null,
      storageSeed: { 'dsh.deals.lastMainView': `panel:${panelId}` },
    })
    try {
      restored.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
      assert.deepEqual(restored.selectPanelCalls, [panelId], `reload must restore persisted ${panelId} panel`)
    } finally {
      restored.disposeAll()
    }
  }

  // Legacy V10 panel:deals-config-hub upgrades cleanly to deals-ledger
  const legacyUpgrade = loadClientBundle({
    initialPanelId: null,
    storageSeed: { 'dsh.deals.lastMainView': 'panel:deals-config-hub' },
  })
  try {
    legacyUpgrade.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    assert.deepEqual(legacyUpgrade.selectPanelCalls, ['deals-ledger'], 'legacy panel:deals-config-hub must upgrade to deals-ledger')
  } finally {
    legacyUpgrade.disposeAll()
  }
})

test('sidebar.panellist icon renders non-empty svg, DealsHeroFrame unwraps active phase, and Decision Desk declares overlay attr', () => {
  const env = loadClientBundle({ initialPanelId: 'deals' })
  try {
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    const panellist = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist')
    assert.ok(panellist)
    const iconHtml = renderToStaticMarkup(React.createElement(panellist.comp, { size: 16, active: true }))
    assert.match(iconHtml, /<(path|rect|circle)\b/, `sidebar.panellist icon must not be empty <svg>: ${iconHtml}`)

    const heroFrame = env.activeRegs().find((r) => r.opts.name === 'conversation.hero.frame')
    assert.ok(heroFrame)
    const activeHtml = renderToStaticMarkup(React.createElement(heroFrame.comp, { hero: false }, React.createElement('div', { id: 'scroll-body' }, 'hi')))
    assert.equal(activeHtml.includes('dbt-hero-calm-frame'), false, 'non-hero active phase must not wrap scrollBody in dbt-hero-calm-frame')
    const homeHtml = renderToStaticMarkup(React.createElement(heroFrame.comp, { hero: true }, React.createElement('div', { id: 'scroll-body' }, 'hi')))
    assert.equal(homeHtml.includes('dbt-hero-calm-frame'), true, 'blank hero phase must mount dbt-hero-calm-frame')
    assert.equal(homeHtml.includes('dbt-hero-calm-bg'), true, 'blank hero phase must render decorative background layer')

    const desk = env.activeRegs().find((r) => r.opts.name === 'conversation.view')
    assert.ok(desk)
    const deskHtml = renderToStaticMarkup(React.createElement(desk.comp, { t: tZh, sessionId: 's-1' }))
    assert.match(deskHtml, /data-conversation-composer-overlay=""/, 'Decision Desk root must declare data-conversation-composer-overlay=""')
  } finally {
    env.disposeAll()
  }
})

test('unified stylesheet moves --dbt-* to body, uses body[data-ds-dark-theme], and removes ghost tokens', () => {
  assert.equal(CSS, SHELL_CSS, 'CSS and SHELL_CSS must share a single unified stylesheet')
  assert.equal(/:root\s*\{[^}]*--dbt-/.test(SHELL_CSS), false, 'styles.ts must not freeze --dbt-* on :root')
  assert.match(SHELL_CSS, /body\s*\{[^}]*--dbt-ink:/, 'styles.ts must anchor --dbt-* on body')
  assert.equal(SHELL_CSS.includes('[data-theme="dark"]'), false, 'styles.ts must not use fake [data-theme="dark"]')
  assert.equal(SHELL_CSS.includes('body[data-ds-dark-theme]'), true, 'styles.ts must target real DSH body[data-ds-dark-theme]')
  for (const ghost of ['--dsw-alias-state-warning-primary', '--dsw-alias-state-warn-strong', '--dsw-alias-button-info-text']) {
    assert.equal(SHELL_CSS.includes(ghost), false, `styles.ts must not reference ghost DSH token ${ghost}`)
  }
  assert.match(SHELL_CSS, /\.dbt-hero-calm-frame\s*\{[^}]*display:\s*contents/)
  assert.match(SHELL_CSS, /\.dbt-rb-scroll-pane[\s\S]*?\{[^}]*overflow-y:\s*auto/)
})

test('consolidated modal-stack-and-lifecycle: LIFO dialog stack Escape handling, apply(ctx) dispose cleanup, and zero jargon in studioRulesNote', async () => {
  const { handleStackedDialogKeyDown, registerStackedDialog, resetStackedDialogRegistry } = await import('../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts')
  const { en, zh } = await import('../../packages/dsh-deals-butler/src/client/locales.ts')
  const { WORKFLOW_BOSS_BANNED_JARGON } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')

  // LIFO Escape closes only topmost dialog
  resetStackedDialogRegistry()
  const closed: string[] = []
  const h1 = registerStackedDialog({ id: 'outer-drawer', getContainer: () => null, onEscape: () => closed.push('outer') })
  const h2 = registerStackedDialog({ id: 'inner-overlay', getContainer: () => null, onEscape: () => closed.push('inner') })
  try {
    let immediateStopped = false
    handleStackedDialogKeyDown('inner-overlay', {
      key: 'Escape',
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() { immediateStopped = true },
    })
    assert.deepEqual(closed, ['inner'])
    assert.equal(immediateStopped, true)
    h2.unregister()
    handleStackedDialogKeyDown('outer-drawer', { key: 'Escape', preventDefault() {}, stopPropagation() {} })
    assert.deepEqual(closed, ['inner', 'outer'])
  } finally {
    h2.unregister()
    h1.unregister()
    resetStackedDialogRegistry()
  }

  // apply(ctx) dispose restores document.title, favicon href, and aborts its own initial fetch (no manual abort).
  let capturedSignal: AbortSignal | undefined
  let resolveFetch: ((res: Response) => void) | undefined
  const env = loadClientBundle({
    initialPanelId: null,
    title: 'DeepSeek Harness',
    iconHref: '/orig.ico',
    fetchImpl: (_url, init) => new Promise<Response>((resolve) => {
      capturedSignal = init?.signal ?? undefined
      resolveFetch = resolve
    }),
  })
  try {
    assert.equal(env.fakeDoc.title, 'DeepSeek Harness')
    // Flush microtasks so apply(ctx)'s own initial ensureLoaded invokes fetchImpl.
    await new Promise<void>((r) => setImmediate(r))
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    assert.equal(env.fakeDoc.title, zh.brandName)
    assert.notEqual(env.linkEl.getAttribute('href'), '/orig.ico')
    const snapBeforeDispose = env.plugin.fusionStore.getSnapshot().snapshot
    env.disposeAll()
    assert.equal(env.fakeDoc.title, 'DeepSeek Harness')
    assert.equal(env.linkEl.getAttribute('href'), '/orig.ico')
    assert.ok(capturedSignal, 'apply(ctx) must have triggered an initial fetch with an AbortSignal')
    assert.equal(capturedSignal.aborted, true, 'env.disposeAll() itself must abort the pending initial fetch')
    resolveFetch?.(new Response(JSON.stringify({ ok: true, shellMode: 'standalone', fromAborted: true }), { status: 200 }))
    await new Promise<void>((r) => setImmediate(r))
    assert.equal(env.plugin.fusionStore.getSnapshot().snapshot, snapBeforeDispose, 'aborted fetch must not overwrite fusionStore snapshot')
  } finally {
    env.disposeAll()
  }

  // studioRulesNote zero banned jargon in both EN and ZH
  for (const [lang, note] of [['en', en.studioRulesNote], ['zh', zh.studioRulesNote]] as const) {
    assert.equal(/export-overlay\.ts|\bMCP\b|\bCLI\b/i.test(note), false, `${lang}.studioRulesNote leaked technical term: ${note}`)
    for (const term of WORKFLOW_BOSS_BANNED_JARGON) {
      assert.equal(note.toLowerCase().includes(term.toLowerCase()), false, `${lang}.studioRulesNote leaked banned jargon "${term}": ${note}`)
    }
  }
})
