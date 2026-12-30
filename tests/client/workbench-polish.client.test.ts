import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildCoverageCounts, buildLedgerSources } from '../../packages/dsh-deals-butler/src/client/cockpit-seams.ts'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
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

const flatZh = flattenLocale(zh)
const flatEn = flattenLocale(en)
const tZh = (k: string) => flatZh[k] ?? k
const tEn = (k: string) => flatEn[k] ?? k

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

test('DealsDossierTab renders rich overview, deal details with collapsed clean checks, quote, and HT-2026-047 collection', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const dossierReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.pane.tab' && r.opts.key === '@local/dsh-deals-butler/dossier')
  assert.ok(dossierReg)

  const overviewHtml = render(React.createElement(dossierReg.comp, {
    sessionId: 's-ov',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-ov': { projectionValues: { agentPreset: 'deals', dealsMatter: null } } } }),
  }))
  assert.match(overviewHtml, /BJ-2026-1201/, 'overview dossier must show clickable priority quote')
  assert.match(overviewHtml, /HT-2026-047/, 'overview dossier must show overdue collection')

  const colHtml = render(React.createElement(dossierReg.comp, {
    sessionId: 's-col',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-col': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: 'HT-2026-047' } } } } }),
  }))
  assert.match(colHtml, /宁海化工/)
  assert.match(colHtml, /HT-2026-047/)
  assert.match(colHtml, /逾期/)

  const dealId = SAMPLE_SNAPSHOT.health.attention[0].opportunityId
  const dealHtml = render(React.createElement(dossierReg.comp, {
    sessionId: 's-deal',
    t: tZh,
    useSessions: (sel: any) => sel({ byId: { 's-deal': { projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId: dealId } } } } }),
  }))
  assert.match(dealHtml, /<details/, 'clean risk checks should be collapsed into details')
  assert.match(dealHtml, /已发现/)
})

test('DealsCompanionGuide shows live KPI pulse pills, enriched counts, and clickable priority items', () => {
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData({ ...SAMPLE_SNAPSHOT, shellMode: 'standalone' })
  const guideReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.right.tab.guide')
  assert.ok(guideReg)
  const html = render(React.createElement(guideReg.comp, { t: tZh }))
  assert.match(html, /data-testid="deals-companion-guide"/)
  assert.match(html, /850/)
  assert.match(html, /BJ-2026-1201/)
  assert.match(html, /HT-2026-047/)
})

test('buildLedgerSources and buildCoverageCounts count ALL read documents (not only origin=l1)', () => {
  const sources = buildLedgerSources(SAMPLE_SNAPSHOT, null, [], tZh)
  const counts = buildCoverageCounts(SAMPLE_SNAPSHOT)
  assert.ok(sources[0].tableCount! >= 8, `expected >= 8 tables, got ${sources[0].tableCount}`)
  assert.ok(counts.l1 >= 9, `expected >= 9 read docs on demo workspace, got ${counts.l1}`)
})

test('SHELL_CSS defines global body --dbt-* tokens (no :root freeze) and includes shared ruler/sandbox/badge/dossier/lineage styles', () => {
  assert.equal(/:root\s*\{[^}]*--dbt-/.test(SHELL_CSS), false, 'SHELL_CSS must not freeze --dbt-* on :root')
  assert.match(SHELL_CSS, /body\s*\{[^}]*--dbt-ink:/)
  assert.match(SHELL_CSS, /body\s*\{[^}]*--dbt-line:/)
  assert.match(SHELL_CSS, /body\s*\{[^}]*--dbt-raised:/)
  for (const selector of [
    '.dbt-ruler-wrap',
    '.dbt-sandbox-grid',
    '.dbt-field',
    '.dbt-input',
    '.dbt-tag',
    '.dbt-companion-guide',
    '.dbt-dossier',
    '.dbt-sidebar-sandbox',
    '.dbt-lineage-grid',
  ]) {
    assert.ok(SHELL_CSS.includes(selector), `SHELL_CSS must include ${selector}`)
  }
  assert.ok(SHELL_CSS.includes('ol.dbt-must-list > li'), 'must-list grid rule must be scoped to ol.dbt-must-list > li')
  assert.equal(/\.dbt-must-list li\s*\{/.test(SHELL_CSS), false, 'must not leave unscoped .dbt-must-list li grid rule')
})

test('QuoteSandboxPanel warranty quick-chips use realistic values [1, 2, 3, 5] without 58', () => {
  const env = loadClientPlugin()
  const quote = SAMPLE_SNAPSHOT.quotes.quotes[0]
  const html = render(React.createElement(env.plugin.components.QuoteSandboxPanel, {
    t: tZh,
    quote,
    quotes: SAMPLE_SNAPSHOT.quotes.quotes,
    effectiveRules: SAMPLE_SNAPSHOT.effectiveRules,
    onSelectQuote: () => {},
  }))
  assert.equal(html.includes('>58</button>'), false, 'warranty quick-chip must not show unrealistic 58')
  assert.equal(html.includes('>5</button>'), true, 'warranty quick-chip must include 5')
})

test('V10 hub & command strings avoid L0/L1/BOSS_BANNED_JARGON and EN/ZH locale keys stay 100% identical with no Chinese leakage in EN', () => {
  assert.deepEqual(Object.keys(flatEn).sort(), Object.keys(flatZh).sort())
  const env = loadClientPlugin()
  const store = env.plugin.fusionStore
  store.setSnapshotData(SAMPLE_SNAPSHOT)
  const trailingReg = env.activeRegs().find((r) => r.opts.name === 'sidebar.panellist.trailing' && r.opts.id === 'deals-ledger')!
  assert.ok(trailingReg, 'V11 panellist trailing slot must register in standalone mode')
  for (const k of ['navLedgerTitle', 'navRulesTitle', 'navIntegrationsTitle', 'ledgerConnectMoreBtn', 'cmdWeeklyLabel', 'cmdSandboxLabel', 'cmdAnchorLabel', 'dockCovTables', 'dockCovL1', 'dockPopoverTitle', 'dockTablesUnit', 'dockDocsUnit', 'companionToggleLabel', 'menuOpenAria']) {
    assert.doesNotMatch(tZh(k), /\bL0\b|\bL1\b/, `ZH key ${k} must not leak L0/L1`)
    assert.doesNotMatch(tEn(k), /\bL0\b|\bL1\b/, `EN key ${k} must not leak L0/L1`)
    for (const term of BOSS_BANNED_JARGON) {
      assert.equal(tZh(k).toLowerCase().includes(term.toLowerCase()), false, `ZH key ${k} leaked banned jargon "${term}"`)
    }
    assert.equal(/[\u4e00-\u9fff]/.test(tEn(k)), false, `EN key ${k} must not contain Chinese characters: ${tEn(k)}`)
  }
})
