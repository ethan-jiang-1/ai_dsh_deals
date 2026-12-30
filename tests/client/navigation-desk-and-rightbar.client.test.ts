import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import * as cockpitSeams from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const STANDALONE_SNAPSHOT: Record<string, unknown> = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: DEMO_DIR,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(DEMO_DIR),
    autoCreateAllowed: true,
  },
}

const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (k: string): string => flatZh[k] ?? k
const tEn = (k: string): string => flatEn[k] ?? k

function loadBundledClient(options: {
  lang?: 'zh' | 'en'
  reactImpl?: unknown
  sidebarRight?: Record<string, unknown>
} = {}) {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const t = options.lang === 'en' ? tEn : tZh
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
    if (name === 'react') return options.reactImpl ?? React
    throw new Error(`unexpected module: ${name}`)
  }) as Record<string, any>
  const regs: Array<{ opts: Record<string, any>; comp: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const sidebarRight = options.sidebarRight ?? {
    mounted: { getSnapshot: () => ({ id: 'sr' }) },
    isExpanded: () => false,
    toggleExpanded() {},
    openTab() {},
    openContent() {},
  }
  const ctx: Record<string, any> = {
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
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(opts: Record<string, any>, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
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
    ctx,
    t,
    activeRegs: () => regs.filter((r) => !r.disposed),
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

test('Wave C-1: Single-anchor navigation hides duplicate Home topbar studio btn in standalone, renders Home 3-layer focus cards + wallet callouts + dual amounts, and cleans HomeActivityBar', () => {
  const env = loadBundledClient({ lang: 'zh' })
  try {
    // 27 static shared-safe slots (shared keeps 1 panellist; standalone mounts 管家设置 + trailing + main + suppresses settings.section = 35 active)
    assert.equal(env.activeRegs().length, 27, 'static shared-safe slot count must stay exactly 27')
    assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 1)

    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    assert.equal(env.activeRegs().length, 40, 'standalone active slot count must be 27 - 1 + 14 = 40')
    assert.equal(env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist').length, 4)
    const HomeView = env.plugin.components.HomeView
    const homeHtml = renderToStaticMarkup(React.createElement(HomeView, {
      t: tZh,
      data: STANDALONE_SNAPSHOT,
      error: null,
      loading: false,
      onRefresh: () => {},
      onOpenConfigHub: () => {},
      dealsSessions: [{
        id: 's-1',
        running: false,
        projectionValues: {
          agentPreset: 'deals',
          dealsMatter: { anchorId: 'BJ-2026-1201', lastAsOf: '2026-12-18', lastLedgerSignature: 'sig-test', pendingAsk: false },
        },
      }],
    }))

    // Standalone Home topbar must have 0 duplicate studio/config-hub button
    assert.doesNotMatch(homeHtml, /data-testid="v8-open-studio-btn"/, 'standalone Home topbar must not duplicate left-sidebar 资料与规程 entry')
    // 3-layer Home clarity: urgent focus action cards + wallet overdue & gap badges + dual amounts
    assert.match(homeHtml, /data-testid="v8-urgent-focus-cards"/, 'Home must render Top-3 urgent focus action cards')
    assert.match(homeHtml, /含逾期/, 'Wallet 1 must highlight overdue amount callout')
    assert.match(homeHtml, /距本季目标差/, 'Wallet 2 must highlight quarter target gap callout')
    assert.match(homeHtml, /首版报价/, 'Jiangbei deal card must clarify 商机 vs 首版报价 dual amounts')
    // HomeActivityBar must NOT print "0 条待拍板" or collide with 在谈待拍板
    assert.equal(homeHtml.includes('待拍板 ·'), false, 'HomeActivityBar must not collide with 在谈待拍板')
    assert.equal(homeHtml.includes('0 条等我回复'), false, 'HomeActivityBar must hide zero pending count')
  } finally {
    env.disposeAll()
  }
})

test('Wave C-2: Session Hero & quick menu align to V8 vocabulary and strip internal #YYYY-MM-DD#N composite keys', () => {
  const env = loadBundledClient({ lang: 'zh' })
  try {
    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    assert.equal(zh.fusionPanelTitle, '关联会话', 'session panel section must rename 本单账本 -> 关联会话')
    assert.equal(zh.fusionPulseOpenHome, '看眼前生意', 'pulse link must align to V8 看眼前生意')

    const dockReg = env.activeRegs().find((r) => r.opts.name === 'conversation.input.dock' && r.opts.id === 'deals-intent-dock')!
    const heroHtml = renderToStaticMarkup(React.createElement(dockReg.comp, {
      sessionId: 's-blank',
      t: tZh,
      useSessions: (sel: (s: unknown) => unknown) => sel({ byId: { 's-blank': { blank: true, projectionValues: { agentPreset: 'deals' } } } }),
      useSession: (sel: (s: unknown) => unknown) => sel({ blank: true }),
      useInput: (sel: (s: unknown) => unknown) => sel({ draft: '' }),
    }))
    assert.doesNotMatch(heroHtml, /#\d{4}-\d{2}-\d{2}#\d+/, 'Hero cards must never display internal composite keys like #2026-12-15#2')
    assert.equal(heroHtml.includes('Pipeline 虚高'), false, 'Hero cards must humanize Pipeline 虚高')
    assert.equal(heroHtml.includes('本周三问'), false, 'Hero pulse strip must not say 本周三问')

    // Session header capsule in standalone mode must not print duplicate ↗ 回首页
    const headerReg = env.activeRegs().find((r) => r.opts.name === 'conversation.session.header.actions' && r.opts.id === 'deals-anchor-capsule')!
    const capsuleHtml = renderToStaticMarkup(React.createElement(headerReg.comp, {
      sessionId: 's-active',
      t: tZh,
      useSessions: (sel: (s: unknown) => unknown) => sel({
        byId: { 's-active': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'BJ-2026-1201', anchorType: 'quote', anchorLabel: '江北机场' } } } },
      }),
    }))
    assert.equal(capsuleHtml.includes('回首页'), false, 'standalone session header capsule must not duplicate 回首页 nav')
  } finally {
    env.disposeAll()
  }
})

test('Wave C-3: Decision Desk computes deterministic BigInt Profit Waterfall Bridge + 3 Reach-Floor Paths and auto-collapses rightbar', () => {
  const builder = (cockpitSeams as unknown as {
    buildQuoteDecisionBrief?: (quote: unknown, rules: unknown) => {
      readonly bridge: {
        readonly revenueExVatCents: bigint
        readonly directCostCents: bigint
        readonly laborCostCents: bigint
        readonly otherCostsCents: bigint
        readonly grossProfitCents: bigint
        readonly grossMarginBps: bigint | null
      }
      readonly paths: readonly { readonly id: string; readonly verdict: string; readonly marginBps: bigint | null }[]
    } | null
  }).buildQuoteDecisionBrief
  assert.equal(typeof builder, 'function', 'cockpit-seams.ts must export buildQuoteDecisionBrief')

  const quote = rawSnapshot.quotes.quotes[0]!
  const brief = builder!(quote, rawSnapshot.effectiveRules)!
  assert.ok(brief, 'buildQuoteDecisionBrief must compute for Jiangbei quote')
  // Strict BigInt accounting identity: revExVat - direct - labor - other === grossProfit
  assert.equal(
    brief.bridge.revenueExVatCents - brief.bridge.directCostCents - brief.bridge.laborCostCents - brief.bridge.otherCostsCents,
    brief.bridge.grossProfitCents,
    'Profit waterfall bridge must satisfy exact BigInt accounting conservation',
  )
  assert.equal(brief.paths.length, 3, 'Decision Desk must compute 3 deterministic negotiation paths')

  let expanded = true
  let collapsedCalls = 0
  const env = loadBundledClient({
    lang: 'zh',
    reactImpl: hookReact,
    sidebarRight: {
      mounted: { getSnapshot: () => ({ id: 'sr' }) },
      isExpanded: () => expanded,
      toggleExpanded() {
        if (expanded) {
          expanded = false
          collapsedCalls += 1
        }
      },
      openTab() {},
      openContent() {},
    },
  })
  try {
    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    const deskReg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')!
    assert.ok(deskReg)
    const mounted = mount(deskReg.comp, {
      sessionId: 's-quote',
      t: tZh,
      useSessions: (sel: (s: unknown) => unknown) => sel({
        byId: { 's-quote': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: quote.quoteId, anchorType: 'quote' } } } },
      }),
    })
    assert.ok(find(mounted.element, (n: any) => n?.props?.['data-testid'] === 'desk-profit-bridge'), 'Decision Desk quote view must render Profit Waterfall Bridge')
    assert.ok(find(mounted.element, (n: any) => n?.props?.['data-testid'] === 'desk-three-paths'), 'Decision Desk quote view must render 3 Reach-Floor Paths')
    assert.ok(collapsedCalls >= 1, 'Entering Decision Desk must auto-collapse expanded rightbar to prevent echo')
    mounted.unmount()

    // Also verify full SSR markup with real React (including QuoteSandboxPanel + bridge + 3 paths)
    const ssrEnv = loadBundledClient({ lang: 'zh' })
    try {
      ssrEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
      const ssrDesk = ssrEnv.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')!
      const deskHtml = renderToStaticMarkup(React.createElement(ssrDesk.comp, {
        sessionId: 's-quote',
        t: tZh,
        useSessions: (sel: (s: unknown) => unknown) => sel({
          byId: { 's-quote': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: quote.quoteId, anchorType: 'quote' } } } },
        }),
      }))
      assert.match(deskHtml, /data-testid="desk-profit-bridge"/, 'SSR Decision Desk must render Profit Waterfall Bridge')
      assert.match(deskHtml, /data-testid="desk-three-paths"/, 'SSR Decision Desk must render 3 Reach-Floor Paths')
    } finally {
      ssrEnv.disposeAll()
    }
  } finally {
    env.disposeAll()
  }
})

test('Wave C-4: Companion toggle skips mirror guide straight to 本单台账, renders pinned pure-deal dock + canonical IDs + plugin-owned read-only 业务资料 (zero AGENTS.md)', () => {
  const openedTabs: Array<{ kind: string; opts?: unknown }> = []
  const env = loadBundledClient({
    lang: 'zh',
    reactImpl: hookReact,
    sidebarRight: {
      mounted: { getSnapshot: () => ({ id: 'sr' }) },
      isExpanded: () => false,
      toggleExpanded() { throw new Error('companion toggle must call openTab(deals-dossier) when collapsed instead of mirror guide') },
      openTab(kind: string, opts?: unknown) { openedTabs.push({ kind, opts }) },
      openContent() {},
    },
  })
  try {
    env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    // 1. Companion toggle opens deals-dossier directly when collapsed
    const toggleReg = env.activeRegs().find((r) => r.opts.name === 'conversation.input.right' && r.opts.id === 'deals-companion-btn')!
    const toggleMount = mount(toggleReg.comp, {
      sessionId: 's-1',
      t: tZh,
      useSessions: (sel: (s: unknown) => unknown) => sel({ byId: { 's-1': { projectionValues: { agentPreset: 'deals' } } } }),
    })
    const toggleBtn = find(toggleMount.element, (n: any) => n?.props?.['data-testid'] === 'deals-companion-toggle-btn') as { props: { onClick: () => void } }
    toggleMount.act(() => toggleBtn.props.onClick())
    assert.equal(openedTabs[0]?.kind, 'deals-dossier', '伴读台 button must open deals-dossier directly skipping 开始 guide')
    toggleMount.unmount()

    // 2. DealsDossierTab renders unified Wan readout, term benchmarks, canonical IDs, pure-deal bottom dock, and read-only 业务资料 subview
    const dossierReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')!
    const dossierMount = mount(dossierReg.comp, {
      sessionId: 's-q',
      t: tZh,
      useSessions: (sel: (s: unknown) => unknown) => sel({
        byId: { 's-q': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'BJ-2026-1201', anchorType: 'quote' } } } },
      }),
    })
    const ledgerHtml = html(dossierMount.element)
    assert.match(ledgerHtml, /data-testid="dossier-subtab-ledger"/, 'Rightbar dossier must have 本单台账 subview tab')
    assert.match(ledgerHtml, /data-testid="dossier-subtab-files"/, 'Rightbar dossier must have 业务资料 subview tab')
    assert.match(ledgerHtml, /data-testid="dossier-bottom-dock"/, 'Rightbar dossier must have pinned pure-deal bottom CTA dock')
    assert.match(ledgerHtml, /01-fixed-delivery/, 'Rightbar dossier must show canonical archetype slug')
    assert.match(ledgerHtml, /fixed\.payment|fixed\.warranty|fixed\.price/, 'Rightbar dossier must show canonical clause IDs')
    assert.match(ledgerHtml, /要求 ≥|上限|警戒/, 'Rightbar dossier must show explicit term benchmarks')

    // Switch to plugin-owned 业务资料 subview: only 生意管家/ business files, zero AGENTS.md / README.md
    const filesTabBtn = find(dossierMount.element, (n: any) => n?.props?.['data-testid'] === 'dossier-subtab-files') as { props: { onClick: () => void } }
    assert.ok(filesTabBtn)
    dossierMount.act(() => filesTabBtn.props.onClick())
    const filesHtml = html(dossierMount.element)
    assert.match(filesHtml, /data-testid="dossier-business-files"/, '业务资料 subview must render')
    assert.match(filesHtml, /正式报价表/, '业务资料 must display boss-friendly business file titles')
    assert.equal(filesHtml.includes('AGENTS.md'), false, '业务资料 must NEVER expose workspace root AGENTS.md')
    assert.equal(filesHtml.includes('README.md'), false, '业务资料 must NEVER expose workspace root README.md')
    dossierMount.unmount()
  } finally {
    env.disposeAll()
  }
})

test('Wave C-5: EN mode leaks zero CJK characters in Decision Desk bridge/paths and Rightbar dossier chrome', () => {
  const env = loadBundledClient({ lang: 'en', reactImpl: hookReact })
  try {
    env.plugin.fusionStore.setSnapshotData({
      ...STANDALONE_SNAPSHOT,
      quotes: {
        ...rawSnapshot.quotes,
        quotes: rawSnapshot.quotes.quotes.map((q: any) => ({
          ...q,
          customer: 'Jiangbei Airport',
          project: 'Smart Ops Phase 1',
          projectType: 'Fixed Delivery',
          verdictReason: 'Below floor margin',
          historyDeviation: q.historyDeviation ? { ...q.historyDeviation, projectType: 'Fixed Delivery' } : undefined,
          mustNegotiate: q.mustNegotiate.map((m: any) => ({ ...m, label: 'Advance payment', demand: 'Raise to 30%' })),
          evidence: [],
        })),
      },
      health: { ...rawSnapshot.health, attention: [], needsVerification: [], opportunities: [] },
      overview: { ...rawSnapshot.overview, gapCoverage: { deals: [] }, collections: { items: [], overdueCents: 0 } },
    })
    const deskReg = env.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')!
    const ssrEnv = loadBundledClient({ lang: 'en' })
    try {
      ssrEnv.plugin.fusionStore.setSnapshotData(env.plugin.fusionStore.getSnapshot().snapshot)
      const ssrDesk = ssrEnv.activeRegs().find((r) => r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')!
      const quoteId = rawSnapshot.quotes.quotes[0]!.quoteId
      const deskHtml = renderToStaticMarkup(React.createElement(ssrDesk.comp, {
        sessionId: 's-en',
        t: tEn,
        useSessions: (sel: (s: unknown) => unknown) => sel({
          byId: { 's-en': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: quoteId, anchorType: 'quote' } } } },
        }),
      }))
      assert.match(deskHtml, /data-testid="desk-profit-bridge"/)
      assert.match(deskHtml, /data-testid="desk-three-paths"/)
      const bridgeIdx = deskHtml.indexOf('data-testid="desk-profit-bridge"')
      const sandboxIdx = deskHtml.indexOf('data-testid="quote-sandbox"', bridgeIdx)
      const v9DeskSlice = deskHtml.slice(bridgeIdx, sandboxIdx > bridgeIdx ? sandboxIdx : undefined)
      const cjkLeaks = v9DeskSlice.match(/.{0,25}[\u4e00-\u9fff]+.{0,25}/g) ?? []
      assert.deepEqual(cjkLeaks, [], 'EN Decision Desk Profit Bridge and 3 Paths must leak zero CJK')

      // Also verify EN Rightbar Dossier chrome + Business files subview leak zero CJK
      const ssrDossier = ssrEnv.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')!
      const dossierHtml = renderToStaticMarkup(React.createElement(ssrDossier.comp, {
        sessionId: 's-en',
        t: tEn,
        useSessions: (sel: (s: unknown) => unknown) => sel({
          byId: { 's-en': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: quoteId, anchorType: 'quote' } } } },
        }),
      }))
      const dossierCjk = dossierHtml.match(/.{0,25}[\u4e00-\u9fff]+.{0,25}/g) ?? []
      assert.deepEqual(dossierCjk, [], 'EN Rightbar Dossier chrome must leak zero CJK')

      // Adversarial P1 #5: EN Decision Desk overview, EN Rightbar Dossier overview & deal, EN Companion Guide must leak zero CJK (no 万 / 已发现)
      const ovDeskHtml = renderToStaticMarkup(React.createElement(ssrDesk.comp, {
        sessionId: 's-en-ov',
        t: tEn,
        useSessions: (sel: (s: unknown) => unknown) => sel({
          byId: { 's-en-ov': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'overview', anchorType: 'overview' } } } },
        }),
      }))
      assert.deepEqual(ovDeskHtml.match(/.{0,25}[\u4e00-\u9fff]+.{0,25}/g) ?? [], [], 'EN Decision Desk overview must leak zero CJK')

      const ovDossierHtml = renderToStaticMarkup(React.createElement(ssrDossier.comp, {
        sessionId: 's-en-ov',
        t: tEn,
        useSessions: (sel: (s: unknown) => unknown) => sel({
          byId: { 's-en-ov': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'overview', anchorType: 'overview' } } } },
        }),
      }))
      assert.deepEqual(ovDossierHtml.match(/.{0,25}[\u4e00-\u9fff]+.{0,25}/g) ?? [], [], 'EN Rightbar Dossier overview must leak zero CJK')

      const guideReg = ssrEnv.activeRegs().find((r) => r.opts.name === 'sidebar.right.tab.guide')!
      const guideHtml = renderToStaticMarkup(React.createElement(guideReg.comp, { t: tEn }))
      assert.deepEqual(guideHtml.match(/.{0,25}[\u4e00-\u9fff]+.{0,25}/g) ?? [], [], 'EN Companion Guide must leak zero CJK')
    } finally {
      ssrEnv.disposeAll()
    }
    assert.ok(deskReg)
  } finally {
    env.disposeAll()
  }
})

test('Wave C-6 (Adversarial P0/P1/P2 guards): SHELL_CSS owns mobile bottom nav + .dbt-canonical-id, Decision Desk Path A/B/C edge cases & credit double-negation guard, and deterministic formatDateTime', async () => {
  const { CSS, SHELL_CSS } = await import('../../packages/dsh-deals-butler/src/client/styles.ts')
  const { formatDateTime } = await import('../../packages/dsh-deals-butler/src/client/helpers.ts')

  // P0 #1: SHELL_CSS must hide .dbt-mobile-bottom-nav on desktop & style it on mobile; CSS must stack .dbt-root column <=720px
  assert.match(SHELL_CSS, /\.dbt-mobile-bottom-nav\s*\{\s*display:\s*none;\s*\}/, 'SHELL_CSS must hide .dbt-mobile-bottom-nav on desktop ConfigHubView')
  assert.match(CSS, /@media\s*\(max-width:\s*720px\)\s*\{[\s\S]*?\.dbt-root\s*\{\s*flex-direction:\s*column;\s*\}/, 'CSS <=720px must switch .dbt-root to column so mobile nav sits at bottom')
  // P2 #8: SHELL_CSS must style .dbt-canonical-id and use --dbt-success (not undefined --dbt-ok)
  assert.match(SHELL_CSS, /\.dbt-canonical-id\s*\{/, 'SHELL_CSS must style .dbt-canonical-id chips')
  assert.equal(SHELL_CSS.includes('--dbt-ok'), false, 'SHELL_CSS must not reference undefined --dbt-ok')

  // P1 #3: buildQuoteDecisionBrief edge cases
  const baseQ = rawSnapshot.quotes.quotes[0]!
  // 1) Small personDaysHundredths=50 must NOT inflate to 100 in Path B
  const smallPdQuote = { ...baseQ, inputs: { ...baseQ.inputs, personDaysHundredths: 50 } }
  const briefSmall = cockpitSeams.buildQuoteDecisionBrief(smallPdQuote, rawSnapshot.effectiveRules)!
  const pathBSmall = briefSmall.paths.find((p) => p.id === 'effort')!
  assert.ok(pathBSmall.personDaysHundredths <= 50, `Path B must never inflate small personDaysHundredths (got ${pathBSmall.personDaysHundredths})`)
  // 2) Already-profitable quote must NOT have Path A slash its price below base quote
  const profitableQuote = { ...baseQ, inputs: { ...baseQ.inputs, quoteAmountCents: 2_000_000_000 } }
  const briefProf = cockpitSeams.buildQuoteDecisionBrief(profitableQuote, rawSnapshot.effectiveRules)!
  const pathAProf = briefProf.paths.find((p) => p.id === 'price')!
  assert.ok(pathAProf.quoteAmountCents >= 2_000_000_000n, `Path A must not cut price on already-profitable quote (got ${pathAProf.quoteAmountCents})`)

  // P2 #7: formatDateTime must not depend on OS locale AM/PM strings
  const dt = formatDateTime('2026-12-26T09:05:00.000Z')
  assert.doesNotMatch(dt, /\b(?:AM|PM)\b/, `formatDateTime must format deterministically without OS AM/PM drift (got ${dt})`)
  assert.match(dt, /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/, `formatDateTime must match YYYY-MM-DD HH:mm (got ${dt})`)
})
