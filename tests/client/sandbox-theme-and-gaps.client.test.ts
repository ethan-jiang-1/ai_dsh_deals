import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en } from '../../packages/dsh-deals-butler/src/client/locales.ts'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const render = ReactDOMServer.renderToStaticMarkup

function flatten(obj: any, prefix = '', out: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else flatten(v, key, out)
  }
  return out
}
const enDict = flatten(en)
const tEn = (key: string) => enDict[key] ?? key

function loadPlugin() {
  let definition: any
  const window = {
    __ModuleLoader__: {
      load(value: any) {
        definition = value
      },
    },
  }
  vm.runInNewContext(source, {
    window,
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  return definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

test('Gap 1: QuoteSandboxPanel accepts fractional person-days (12.5) without dirty deadlock', async () => {
  const plugin = loadPlugin()
  const { QuoteSandboxPanel } = plugin.components
  const data = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const quote = { ...data.quotes.quotes[0], inputs: { ...data.quotes.quotes[0].inputs, personDaysHundredths: 1250 } }
  const html = render(React.createElement(QuoteSandboxPanel, { t: tEn, quote, effectiveRules: data.effectiveRules }))
  assert.match(html, /value="12\.5"/)
  assert.doesNotMatch(html, /data-testid="sandbox-dirty-banner"/, '12.5 person-days must NOT trigger dirty banner')
  assert.doesNotMatch(html, /dbt-sandbox-results stale/, '12.5 person-days must NOT mark results stale')
})

test('Gap 2: launchDealsSession blocks auto-create when binding.autoCreateAllowed is false', async () => {
  const plugin = loadPlugin()
  let createCalled = 0
  const res = await plugin.viewModel.launchDealsSession({
    workspaces: {
      list: { getSnapshot: () => ({ items: [] }) },
      create: async () => { createCalled += 1; return { workspaceId: 'ws-bad' } },
    },
    uiWorkspace: { startSession: () => {} },
    binding: { dataDir: '/Users/boss/生意管家', sharedViaEnv: true, expectedWorkspaceDir: '/Users/boss', autoCreateAllowed: false },
    prompt: 'check',
  })
  assert.equal(res.ok, false)
  assert.equal(createCalled, 0, 'must not auto-create workspace for unsafe root/home directory')
})

test('Gap 5: toolview uses reactive ctx.inject([sidebarRightTabs]) and registers sidebar.right.pane.tab.title', () => {
  const plugin = loadPlugin()
  const regs: any[] = []
  const tabDefs: any[] = []
  const injectCallbacks: Array<(sub: any) => void> = []
  const ctx = {
    effect: (fn: any) => fn(),
    inject(deps: string[], fn: (sub: any) => void) {
      if (deps.includes('sidebarRightTabs')) injectCallbacks.push(fn)
      return () => {}
    },
    get: () => undefined,
    locale: { register: () => () => {}, bind: () => tEn },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  }
  plugin.apply(ctx)
  assert.ok(injectCallbacks.length >= 1, 'must register sidebarRightTabs via ctx.inject')
  assert.equal(tabDefs.length, 0, 'not yet registered before sidebarRightTabs arrives')

  // Now simulate late arrival of sidebarRightTabs
  for (const cb of injectCallbacks) {
    cb({
      effect: (fn: any) => fn(),
      sidebarRightTabs: { register: (def: any) => { tabDefs.push(def); return () => {} } },
    })
  }
  assert.ok(tabDefs.some((d) => d.kind === 'deals-evidence'))
  assert.ok(tabDefs.some((d) => d.kind === 'deals-dossier'))
  assert.ok(tabDefs.some((d) => d.kind === 'deals-sandbox' && d.keepMounted === true))
  const evDef = tabDefs.find((d) => d.kind === 'deals-evidence')
  assert.ok(regs.some((r) => r.opts.name === 'sidebar.right.pane.tab.title' && r.opts.key === evDef.id))
})

test('Gap 6 & 7: HomeView has no topbar theme toggle, Boss Data view removes dev YAML/MCP editor, and English UI chrome leaks zero Chinese', async () => {
  const plugin = loadPlugin()
  const { HomeView, CustomizationStudio, RhythmView } = plugin.components
  assert.equal(typeof CustomizationStudio, 'function', 'components must export CustomizationStudio for testing')
  assert.equal(typeof RhythmView, 'function', 'components must export RhythmView for testing')

  const data = {
    ok: true,
    ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })),
    effectiveRules: {
      stageProbabilitiesBps: { 商务谈判: 7500 },
      highConfidenceMinBps: 6250,
      risk: { stagnationDays: 30, signalWindowDays: 90, promiseBubbleDays: 14, pipelineIncreaseBps: 1500, healthRiskMinRisks: 3 },
      quote: { floorMarginBps: 1225, targetMarginBps: 1850, maxStandardWarrantyYears: 3, minAdvanceRatioBps: 3000, fundingDaysAlert: 90, historyDeviationThresholdBps: 1500, minHistoricalSamples: 2 },
    },
    rulesOverrides: {
      stageProbabilitiesBps: { 商务谈判: 7500 },
      highConfidenceMinBps: 6250,
      risk: { stagnationDays: 30 },
      quote: { floorMarginBps: 1225, targetMarginBps: 1850, maxStandardWarrantyYears: 3, fundingDaysAlert: 90 },
    },
  }

  // Gap 6: No theme toggle button in HomeView topbar
  const homeHtml = render(React.createElement(HomeView, { t: tEn, data, error: null, loading: false, onRefresh: () => {} }))
  assert.doesNotMatch(homeHtml, /themeToggleAria|Switch color theme|切换浅色/, 'topbar must not render global theme toggle')

  // Gap 6: RhythmView rendered in English leaks zero hardcoded Chinese UI text
  const rhythmHtml = render(React.createElement(RhythmView, {
    t: tEn,
    data,
    onLaunchPrompt: () => {},
    draftMode: 'keep',
    onDraftModeChange: () => {},
    bridgeStatus: null,
  }))
  assert.doesNotMatch(rhythmHtml, /[\u4e00-\u9fff]/, `RhythmView in English leaked Chinese: ${rhythmHtml}`)

  // Gap 4, 6, 7: CustomizationStudio in rules tab shows exact 62.5 / 12.25, preserves custom fields, has copy/download, NO dev MCP/YAML, zero Chinese chrome
  const rulesTabHtml = render(React.createElement(CustomizationStudio, {
    t: tEn,
    data,
    initialTab: 'rules',
  }))
  assert.match(rulesTabHtml, /value="62\.5"/, 'highConfidenceMinBps 6250 must display as 62.5 without rounding')
  assert.match(rulesTabHtml, /value="12\.25"/, 'floorMarginBps 1225 must display as 12.25 without rounding')
  assert.match(rulesTabHtml, /stagnationDays/, 'incremental rules JSON must preserve existing risk.stagnationDays')
  assert.match(rulesTabHtml, /maxStandardWarrantyYears/, 'incremental rules JSON must preserve existing quote.maxStandardWarrantyYears')
  assert.doesNotMatch(rulesTabHtml, /llm-deepseek|overlay-yaml-preview|dbt-mcp-allow/, 'boss UI must not embed dev Cordis YAML or MCP allowlist editor')
  assert.match(rulesTabHtml, /data-testid="copy-rules-btn"/)
  assert.match(rulesTabHtml, /data-testid="download-rules-btn"/)
  // Strip JSON <pre> (contains Chinese stage keys from rulesOverrides) and literal contract filename `规则.json`, then verify UI chrome has zero Chinese
  const chromeOnly = rulesTabHtml.replace(/<pre[\s\S]*?<\/pre>/g, '').replaceAll('规则.json', '')
  assert.doesNotMatch(chromeOnly, /[\u4e00-\u9fff]/, `CustomizationStudio rules tab in English leaked Chinese chrome: ${chromeOnly}`)

  // QuoteSandboxPanel in English with stress guard triggered, invalid quoteWan/advancePct, and fractional chips leaks zero hardcoded Chinese
  const { QuoteSandboxPanel, OverviewSection } = plugin.components
  const quoteHtml = render(React.createElement(QuoteSandboxPanel, {
    t: tEn,
    quote: { ...data.quotes.quotes[0], inputs: { ...data.quotes.quotes[0].inputs, personDaysHundredths: 1250 } },
    effectiveRules: data.effectiveRules,
    initialDraft: { quoteWan: 'abc', personDays: '12.5', warrantyYears: '2', fundingDays: '120', advancePct: '150' },
  }))
  assert.doesNotMatch(quoteHtml, /[\u4e00-\u9fff]/, `QuoteSandboxPanel invalid errors in English leaked Chinese: ${quoteHtml}`)
  assert.match(quoteHtml, />12\.5<\/button>/, 'P2-3: fractional person-days chip must preserve 12.5 without truncating to 12')

  // P1-5: OverviewSection weekOverWeek amount change uses t('amount') instead of hardcoded 金额
  const overviewHtml = render(React.createElement(OverviewSection, {
    t: tEn,
    open: true,
    onToggle: () => {},
    onOpenEvidence: () => {},
    onOpenData: () => {},
    value: {
      ...data.overview,
      weekOverWeek: {
        available: true,
        baselineFile: '快照/2026-12-11.json',
        changes: [{ opportunityId: 'O-1', name: 'Alpha', field: '金额', fromCents: 10000000, toCents: 15000000, deltaCents: 5000000, reason: 'Scope expanded' }],
      },
    },
  }))
  assert.doesNotMatch(overviewHtml, /金额 ¥/, 'P1-5: OverviewSection must use t("amount") instead of hardcoded 金额')

  // P2-1: launchDealsSession returns WORKSPACE_UNSAFE_ROOT for `/` root path
  const rootRes = await plugin.viewModel.launchDealsSession({
    workspaces: { list: { getSnapshot: () => ({ items: [] }) }, create: async () => ({ workspaceId: 'ws' }) },
    uiWorkspace: { startSession: () => {} },
    binding: { dataDir: '/生意管家', sharedViaEnv: true, expectedWorkspaceDir: '/', autoCreateAllowed: false },
    prompt: 'check',
  })
  assert.equal(rootRes.ok, false)
  assert.equal(rootRes.code, 'WORKSPACE_UNSAFE_ROOT')

  // P1-5: RhythmView localizes bridgeStatus by code in English without leaking Chinese
  const rhythmErrHtml = render(React.createElement(RhythmView, {
    t: tEn,
    data,
    onLaunchPrompt: () => {},
    draftMode: 'keep',
    onDraftModeChange: () => {},
    bridgeStatus: { ok: false, code: 'WORKSPACE_UNSAFE_ROOT', message: '高危目录' },
  }))
  assert.doesNotMatch(rhythmErrHtml, /[\u4e00-\u9fff]/, `RhythmView bridgeStatus in English leaked Chinese: ${rhythmErrHtml}`)
})
