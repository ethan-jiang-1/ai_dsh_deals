import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import {
  handleStackedDialogKeyDown,
  registerStackedDialog,
  resetStackedDialogRegistry,
} from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { WORKFLOW_BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { hookReact, mount } from '../helpers/client-hooks.ts'

const require = createRequire(import.meta.url)
const React = require('react')

function createMockDocument(initialTitle = 'DeepSeek Harness', initialHref = '/orig.ico') {
  const listeners = new Map<string, Array<{ fn: (ev: any) => void; capture: boolean }>>()
  const iconEl = {
    attrs: new Map<string, string>([['rel', 'icon'], ['href', initialHref]]),
    getAttribute(name: string) { return this.attrs.get(name) ?? null },
    setAttribute(name: string, val: string) { this.attrs.set(name, val) },
    removeAttribute(name: string) { this.attrs.delete(name) },
  }
  const headChildren: any[] = []
  const doc: any = {
    title: initialTitle,
    body: { tagName: 'BODY' },
    activeElement: null as any,
    head: {
      appendChild(el: any) { headChildren.push(el); return el },
      removeChild(el: any) {
        const idx = headChildren.indexOf(el)
        if (idx >= 0) headChildren.splice(idx, 1)
      },
    },
    createElement(tag: string) {
      return {
        tagName: tag.toUpperCase(),
        textContent: '',
        attrs: new Map<string, string>(),
        setAttribute(k: string, v: string) { this.attrs.set(k, v) },
        getAttribute(k: string) { return this.attrs.get(k) ?? null },
        remove() {
          const idx = headChildren.indexOf(this)
          if (idx >= 0) headChildren.splice(idx, 1)
        },
      }
    },
    querySelector(sel: string) {
      if (sel === 'title') return null
      if (sel.includes('deals-common-intake') || sel.includes('deals-config-bay')) {
        return doc.__overlayDialog ?? null
      }
      return null
    },
    querySelectorAll(sel: string) {
      if (sel === 'link[rel="icon"]') return [iconEl]
      return []
    },
    getElementById() { return null },
    addEventListener(type: string, fn: (ev: any) => void, capture = false) {
      const list = listeners.get(type) ?? []
      list.push({ fn, capture: Boolean(capture) })
      listeners.set(type, list)
    },
    removeEventListener(type: string, fn: (ev: any) => void, capture = false) {
      const list = listeners.get(type) ?? []
      const idx = list.findIndex((item) => item.fn === fn && item.capture === Boolean(capture))
      if (idx >= 0) list.splice(idx, 1)
      listeners.set(type, list)
    },
    dispatchKeydown(key: string) {
      const ev = {
        key,
        shiftKey: false,
        defaultPrevented: false,
        propagationStopped: false,
        immediateStopped: false,
        preventDefault() { this.defaultPrevented = true },
        stopPropagation() { this.propagationStopped = true },
        stopImmediatePropagation() { this.immediateStopped = true },
      }
      const list = [...(listeners.get('keydown') ?? [])]
      for (const item of list) {
        if (ev.immediateStopped) break
        item.fn(ev)
      }
      return ev
    },
    __iconEl: iconEl,
    __headChildren: headChildren,
    __overlayDialog: null as any,
  }
  doc.activeElement = doc.body
  return doc
}

function loadClientBundle(doc: any, fetchImpl: (url: string, init?: any) => Promise<Response>, timers?: { setTimeout: any; clearTimeout: any }) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let definition: any
  const windowObj = {
    __ModuleLoader__: { load(value: any) { definition = value } },
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 1440,
    innerHeight: 900,
    document: doc,
  }
  vm.runInNewContext(bundleSource, {
    window: windowObj,
    document: doc,
    fetch: fetchImpl,
    AbortController,
    console,
    setTimeout: timers?.setTimeout ?? setTimeout,
    clearTimeout: timers?.clearTimeout ?? clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return hookReact
    throw new Error(`unexpected client module: ${name}`)
  })
  const regs: Array<{ opts: any; comp: any }> = []
  const disposers: Array<() => void> = []
  const t = (key: string) => {
    const val = (zh as Record<string, unknown>)[key]
    return typeof val === 'string' ? val : key
  }
  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get() { return undefined },
    inject() {},
    locale: { register: () => () => {}, bind: () => t, subscribe: () => () => {} },
    slots: {
      inject(_name: string, fn: any) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
      },
      register(opts: any, comp: any) {
        regs.push({ opts, comp })
        return () => {}
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  }
  plugin.apply(ctx)
  return {
    plugin,
    regs,
    disposeAll: () => {
      for (const d of disposers.splice(0).reverse()) d()
    },
  }
}

test('DealsConnectorOverlay uses shared LIFO modal stack so Escape closes only overlay, not underlying DrawerShell', () => {
  resetStackedDialogRegistry()
  const doc = createMockDocument()
  const overlayBtn = { disabled: false, focus() {}, getAttribute: () => null }
  doc.__overlayDialog = {
    contains: (node: unknown) => node === overlayBtn,
    querySelectorAll: () => [overlayBtn],
    querySelector: () => overlayBtn,
  }
  const env = loadClientBundle(doc, async () => new Response(JSON.stringify({ ok: false, code: 'DATA_EMPTY', shellMode: 'standalone' }), { status: 200 }))

  try {
    env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
    // Simulate legacy overlay mode (when config hub main panel is not mounted)
    env.plugin.connectorStore.setConfigHubMounted(false)
    const overlayReg = env.regs.find((r) => r.opts.name === 'shell.overlay' && r.opts.id === 'deals-connector-overlay')!
    env.plugin.connectorStore.openCommonIntake()
    assert.equal(env.plugin.connectorStore.getSnapshot().activeView, 'common-intake', 'precondition: overlay must be open')
    const mounted = mount(overlayReg.comp, { t: (k: string) => k })
    let siblingFired = false
    const onSiblingKey = () => { siblingFired = true }
    // Registered after overlay mounts so we verify stopImmediatePropagation() blocks sibling capture listeners.
    doc.addEventListener('keydown', onSiblingKey, true)
    try {
      const ev = doc.dispatchKeydown('Escape')
      assert.equal(env.plugin.connectorStore.getSnapshot().activeView, 'none', 'overlay must close on Escape')
      assert.equal(ev.immediateStopped, true, 'DealsConnectorOverlay must call stopImmediatePropagation via dialog-focus-trap')
      assert.equal(siblingFired, false, 'sibling capture listener must not fire after DealsConnectorOverlay handles Escape')
    } finally {
      doc.removeEventListener('keydown', onSiblingKey, true)
      mounted.unmount?.()
    }
  } finally {
    env.disposeAll()
    resetStackedDialogRegistry()
  }
})

test('client apply(ctx) dispose restores document.title, favicon href, and aborts pending initial fetch', async () => {
  const doc = createMockDocument('DeepSeek Harness', '/orig.ico')
  let capturedSignal: AbortSignal | undefined
  let resolveFetch: ((res: Response) => void) | undefined
  const fetchImpl = (_url: string, init?: any) => new Promise<Response>((resolve) => {
    capturedSignal = init?.signal
    resolveFetch = resolve
  })
  const env = loadClientBundle(doc, fetchImpl)

  assert.equal(doc.title, 'DeepSeek Harness', 'initial pre-standalone/shared state must preserve host document.title')
  assert.equal(doc.__iconEl.getAttribute('href'), '/orig.ico', 'initial pre-standalone/shared state must preserve host favicon href')

  // Let the initial ensureLoaded microtask fire fetchImpl before disposing
  await Promise.resolve()
  env.plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
  assert.equal(doc.title, zh.brandName, 'standalone mode should replace title with brandName')
  assert.notEqual(doc.__iconEl.getAttribute('href'), '/orig.ico', 'standalone mode should replace favicon href')

  const snapBeforeDispose = env.plugin.fusionStore.getSnapshot().snapshot
  env.disposeAll()

  assert.equal(doc.title, 'DeepSeek Harness', 'dispose must restore original document.title')
  assert.equal(doc.__iconEl.getAttribute('href'), '/orig.ico', 'dispose must restore original favicon href')
  assert.equal(capturedSignal?.aborted, true, 'dispose must abort in-flight initial ensureLoaded fetch')

  resolveFetch?.(new Response(JSON.stringify({ ok: true, shellMode: 'standalone', fromAborted: true }), { status: 200 }))
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(env.plugin.fusionStore.getSnapshot().snapshot, snapBeforeDispose, 'aborted fetch after dispose must not mutate fusionStore')
})

test('studioRulesNote in both EN and ZH contains zero banned boss jargon, MCP, CLI, or export-overlay.ts', () => {
  for (const [lang, note] of [['en', en.studioRulesNote], ['zh', zh.studioRulesNote]] as const) {
    assert.equal(/export-overlay\.ts|\bMCP\b|\bCLI\b/i.test(note), false, `${lang}.studioRulesNote leaked technical term: ${note}`)
    for (const term of WORKFLOW_BOSS_BANNED_JARGON) {
      assert.equal(note.toLowerCase().includes(term.toLowerCase()), false, `${lang}.studioRulesNote leaked banned jargon "${term}": ${note}`)
    }
  }
})
