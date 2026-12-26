/**
 * Durable known-bug regressions on the client/SSR surface from the 2026-12-27
 * hunt (BUG-457..513). Every case asserts the expected contract and relies on
 * `knownBug()` to report XFAIL while the bug is live and XPASS once it is fixed.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildArchetypeProjection } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { buildQuoteDecisionBrief } from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createArchetypeHubView, parseThresholdInputDisplay } from '../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts'
import { find, findAll, hookReact, html, mount } from '../helpers/client-hooks.ts'
import { knownBug } from '../helpers/xfail.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const projection = await buildArchetypeProjection(DEMO_DIR)

const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (key: string): string => flatZh[key] ?? key
const tEn = (key: string): string => flatEn[key] ?? key

function textOf(node: any): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node !== null && typeof node === 'object' && node.props) return textOf(node.props.children)
  return ''
}

interface ShippedClientEnv {
  readonly plugin: Record<string, any>
  readonly regs: Array<{ readonly opts: Record<string, any>; readonly comp: any }>
  readonly opened: Array<Record<string, any>>
  dispose(): void
}

/** Load the shipped client bundle in a vm context with the hook runtime. */
function loadShippedClient(t: (key: string) => string): ShippedClientEnv {
  const bundleSource = readFileSync(
    new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url),
    'utf8',
  )
  let definition: { factory: (req: (name: string) => unknown) => Record<string, any> } | undefined
  vm.runInNewContext(bundleSource, {
    window: {
      __ModuleLoader__: { load(value: typeof definition) { definition = value } },
      innerWidth: 1440,
      innerHeight: 900,
    },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition!.factory((name: string) => {
    if (name === 'react') return hookReact
    throw new Error(`unexpected client module: ${name}`)
  })
  const regs: Array<{ opts: Record<string, any>; comp: any }> = []
  const disposers: Array<() => void> = []
  const opened: Array<Record<string, any>> = []
  const sidebarRight = {
    mounted: { getSnapshot: () => ({ id: 'sr' }) },
    isExpanded: () => false,
    toggleExpanded() {},
    openTab() {},
    openContent(kind: string, content: any, opts: any) {
      opened.push({ kind, content, opts })
    },
  }
  const ctx: Record<string, any> = {
    effect(fn: () => unknown) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get(key: string) {
      return key === 'sidebarRight' ? sidebarRight : undefined
    },
    sidebarRight,
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(opts: Record<string, any>, comp: any) {
        regs.push({ opts, comp })
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }), subscribe: () => () => {} },
      selectPanel() {},
    },
  }
  plugin.apply(ctx)
  return {
    plugin,
    regs,
    opened,
    dispose: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('BUG-484: EN ArchetypeHub leaks no fullwidth colon', async () => {
  const ui = createUiPrimitives(React as never)
  const ArchetypeHub = createArchetypeHubView(React as never, ui)
  const markup = renderToStaticMarkup(React.createElement(ArchetypeHub as React.ComponentType<Record<string, unknown>>, {
    t: tEn,
    projection,
    dealBoard: rawSnapshot.dealBoard,
    canPersistOverrides: true,
  }))
  const hits = markup.match(/：/g) ?? []
  assert.equal(
    hits.length,
    0,
    `BUG-484 EN ArchetypeHub leaked fullwidth colon U+FF1A ${hits.length} time(s) into EN copy`,
  )
})

test('BUG-480: OPP-1104 business-file peek shows only OPP-1104', async () => {
  const env = loadShippedClient(tZh)
  try {
    env.plugin.fusionStore.setSnapshotData({ ...rawSnapshot, shellMode: 'standalone' })
    env.plugin.fusionStore.setRightbarSubView('files')
    const registration = env.regs.find((entry) =>
      entry.opts.name === 'sidebar.right.pane.tab' && entry.opts.key === '@local/dsh-deals-butler/dossier')
    assert.ok(registration, 'BUG-480 fixture: the shipped dossier tab must be registered')
    const view = mount(registration.comp, {
      sessionId: 's-opp-1104',
      t: tZh,
      useSessions: (selector: any) => selector({
        byId: {
          's-opp-1104': {
            projectionValues: {
              agentPreset: 'deals',
              dealsMatter: { anchorId: 'OPP-1104', anchorType: 'deal' },
            },
          },
        },
      }),
    })
    try {
      const buttons = findAll(view.element, (node: any) => node?.type === 'button')
      const fileButton = buttons.find((button: any) => textOf(button).includes('客户商机台账'))
      assert.ok(fileButton, 'BUG-480 fixture: the OPP-1104 客户商机台账 business-file button must exist')
      view.act(() => fileButton.props.onClick())
      const peek = find(view.element, (node: any) => node?.props?.['data-testid'] === 'dossier-file-peek')
      assert.ok(peek, 'BUG-480 fixture: clicking the business file must open a peek')
      const peekText = textOf(peek)
      assert.match(
        peekText,
        /OPP-1104/,
        'BUG-480 business-file peek for anchor OPP-1104 must show this deal, not OPP-1101',
      )
      assert.doesNotMatch(
        peekText,
        /OPP-1101/,
        'BUG-480 business-file peek for anchor OPP-1104 leaked OPP-1101 evidence',
      )
    } finally {
      view.unmount()
    }
  } finally {
    env.dispose()
  }
})

test('BUG-482: zero-active archetype cards show the 暂无在跑 badge', async () => {
  const ui = createUiPrimitives(hookReact)
  const ArchetypeHub = createArchetypeHubView(hookReact as never, ui)
  const view = mount(ArchetypeHub, {
    t: tZh,
    projection,
    dealBoard: rawSnapshot.dealBoard,
    canPersistOverrides: true,
  })
  try {
    for (const id of ['trade-epc', 'recurring-saas', 'time-material', 'composite', 'general-fallback']) {
      const card = find(view.element, (node: any) => node?.props?.['data-testid'] === `archetype-card-${id}`)
      assert.ok(card, `BUG-482 fixture: archetype card ${id} must render`)
      const cardHtml = html(card)
      assert.match(
        cardHtml,
        /暂无在跑/,
        `BUG-482 zero-active archetype card ${id} is missing the 暂无在跑 badge`,
      )
    }
  } finally {
    view.unmount()
  }
})

test('BUG-485: lax percent threshold input is rejected', () => {
  const range = { min: 0, max: 10000, unit: 'bps' as const, labelZh: '底线毛利率', labelEn: 'Floor margin' }
  for (const raw of ['1 2', '1,5', '1 . 2', '5%%']) {
    const parsed = parseThresholdInputDisplay(raw, range)
    assert.equal(
      parsed,
      null,
      `BUG-485 lax threshold input ${JSON.stringify(raw)} was accepted as ${String(parsed)} bps`,
    )
  }
})

test('BUG-483: decision brief Path C reaches the 1200 bps floor', () => {
  const quote = rawSnapshot.quotes.quotes[0]
  assert.ok(quote, 'BUG-483 fixture: the main demo quote must exist')
  const brief = buildQuoteDecisionBrief(quote, rawSnapshot.effectiveRules)
  assert.ok(brief, 'BUG-483 fixture: the decision brief must compute for the main demo quote')
  const pathC = brief.paths.find((path) => path.id === 'terms')
  assert.ok(pathC, 'BUG-483 fixture: the terms-only negotiation path must exist')
  assert.equal(
    pathC.reachesFloor,
    true,
    `BUG-483 decision brief Path C does not reach the floor (margin ${String(pathC.marginBps)} bps)`,
  )
  assert.ok(brief.paths.every((path) => path.reachesFloor), 'all three stated negotiation paths must reach the floor')
})

test('BUG-480: collection anchor business-file peek uses that installment evidence, not another deal', async () => {
  const env = loadShippedClient(tZh)
  try {
    env.plugin.fusionStore.setSnapshotData({ ...rawSnapshot, shellMode: 'standalone' })
    env.plugin.fusionStore.setRightbarSubView('files')
    const registration = env.regs.find((entry) =>
      entry.opts.name === 'sidebar.right.pane.tab' && entry.opts.key === '@local/dsh-deals-butler/dossier')
    assert.ok(registration)
    const view = mount(registration.comp, {
      sessionId: 's-collection',
      t: tZh,
      useSessions: (selector: any) => selector({
        byId: {
          's-collection': {
            projectionValues: {
              agentPreset: 'deals',
              dealsMatter: { anchorId: 'HT-2026-047#2026-12-15#2', anchorType: 'contract' },
            },
          },
        },
      }),
    })
    try {
      const buttons = findAll(view.element, (node: any) => node?.type === 'button')
      const fileButton = buttons.find((button: any) => textOf(button).includes('合同回款排期表'))
      assert.ok(fileButton, 'collection anchor must expose the receivable schedule business file')
      view.act(() => fileButton.props.onClick())
      const peek = find(view.element, (node: any) => node?.props?.['data-testid'] === 'dossier-file-peek')
      assert.ok(peek, 'collection anchor business-file peek must render')
      const peekText = textOf(peek)
      assert.match(peekText, /HT-2026-047/)
      assert.match(peekText, /2026-12-15/)
      assert.doesNotMatch(peekText, /2027-01-15/, 'the peek must follow the anchored installment, not another due date')
    } finally {
      view.unmount()
    }
  } finally {
    env.dispose()
  }
})
