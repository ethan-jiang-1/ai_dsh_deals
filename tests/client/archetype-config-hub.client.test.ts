import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DATA_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DATA_DIR, { asOf: '2026-12-21', demo: true })
const STANDALONE_SNAPSHOT: Record<string, unknown> = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: DEMO_DATA_DIR,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(DEMO_DATA_DIR),
    autoCreateAllowed: true,
  },
}

function loadClient(lang: 'zh' | 'en') {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const dict: Record<string, unknown> = lang === 'en' ? en : zh
  const t = (key: string) => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) {
      cur = (cur && typeof cur === 'object') ? (cur as Record<string, unknown>)[p] : undefined
    }
    return typeof cur === 'string' ? cur : key
  }
  let definition: { factory: (req: (n: string) => unknown) => Record<string, unknown> } | undefined
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: typeof definition) { definition = value } }, innerWidth: 1440, innerHeight: 900 },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition!.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  }) as {
    apply: (ctx: Record<string, unknown>) => void
    fusionStore: { setSnapshotData: (s: unknown) => void }
    connectorStore: { openConfigHub: (tab: string) => void; setHubTab: (tab: string) => void }
    connectorApi: { BOSS_BANNED_JARGON: string[] }
  }
  const regs: Array<{ opts: { name: string; key?: string }; comp: unknown; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  let activePanelId: string | null = 'deals'
  const ctx = {
    effect(fn: () => unknown) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get() { return undefined },
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(opts: { name: string; key?: string }, comp: unknown) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId }),
        subscribe: () => () => {},
      },
      selectPanel(id: string | null) { activePanelId = id },
    },
  }
  plugin.apply(ctx)
  return {
    plugin,
    t,
    hubComp: () => regs.find((r) => !r.disposed && r.opts.name === 'main' && r.opts.key === 'deals-config-hub')?.comp,
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

function stripConsultantDrawer(html: string): string {
  return html.replace(/<details[^>]*data-testid="archetype-consultant-drawer"[\s\S]*?<\/details>/g, '')
}

function extractSection(html: string, testId: string): string {
  const start = html.indexOf(`data-testid="${testId}"`)
  if (start < 0) return ''
  const after = html.slice(start)
  const endMarker = 'data-testid="archetype-hub-end"'
  const end = after.indexOf(endMarker)
  return end > 0 ? after.slice(0, end) : after
}

test('Config Hub Tab 3 renders 6+1 archetype hub, workflow slots, consultant drawer, and preserves legacy RulesStudioView controls', () => {
  const env = loadClient('zh')
  try {
    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    env.plugin.connectorStore.openConfigHub('rules')
    const hub = env.hubComp()
    assert.ok(hub)
    const html = renderToStaticMarkup(React.createElement(hub, { t: env.t }))

    assert.match(html, /data-testid="archetype-hub-view"/)
    for (const id of [
      'fixed-delivery',
      'trade-epc',
      'recurring-saas',
      'time-material',
      'milestone-mfg',
      'composite',
      'general-fallback',
    ]) {
      assert.match(html, new RegExp(`data-testid="archetype-card-${id}"`), `missing archetype card ${id}`)
    }
    assert.match(html, /data-testid="archetype-detail-panel"/)
    assert.match(html, /data-testid="archetype-workflow-stages"/)
    assert.match(html, /data-testid="archetype-consultant-drawer"/)
    // Consultant drawer must default to collapsed (no `open` attr)
    const drawerTag = /<details[^>]*data-testid="archetype-consultant-drawer"[^>]*>/.exec(html)?.[0] ?? ''
    assert.equal(/\bopen(?:=|\s|>)/.test(drawerTag), false, 'consultant drawer must default to collapsed for boss view')

    // Legacy 3-field RulesStudioView controls preserved
    assert.match(html, /id="dbt-rule-th"/)
    assert.match(html, /id="dbt-rule-fl"/)
    assert.match(html, /id="dbt-rule-tg"/)
    assert.match(html, /data-testid="copy-rules-btn"/)
    assert.match(html, /data-testid="download-rules-btn"/)
    assert.match(html, /data-testid="rules-json-preview"/)

    // 21-term BOSS_BANNED_JARGON gate on boss-visible archetype-hub-view (excluding collapsed consultant drawer)
    const archSection = stripConsultantDrawer(extractSection(html, 'archetype-hub-view'))
    assert.ok(archSection.length > 0)
    const visibleText = archSection.replace(/<[^>]+>/g, ' ').toLowerCase()
    for (const term of env.plugin.connectorApi.BOSS_BANNED_JARGON) {
      assert.equal(visibleText.includes(term.toLowerCase()), false, `boss archetype view leaked banned jargon "${term}"`)
    }
  } finally {
    env.disposeAll()
  }
})

test('Config Hub Tab 3 archetype-hub-view in EN mode leaks zero CJK characters', () => {
  const env = loadClient('en')
  try {
    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    env.plugin.connectorStore.openConfigHub('rules')
    const hub = env.hubComp()
    assert.ok(hub)
    const html = renderToStaticMarkup(React.createElement(hub, { t: env.t }))
    const archSection = stripConsultantDrawer(extractSection(html, 'archetype-hub-view'))
    assert.ok(archSection.length > 0, 'archetype-hub-view must render in EN mode')
    const visibleText = archSection.replace(/<[^>]+>/g, ' ')
    assert.equal(
      /[\u4e00-\u9fff]/.test(visibleText),
      false,
      `EN archetype-hub-view leaked CJK: ${visibleText.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`,
    )
  } finally {
    env.disposeAll()
  }
})
