import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { parse as parseYaml } from 'yaml'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')

function loadModule() {
  let definition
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
  assert.equal(definition!.id, '@local/dsh-deals-butler')
  const react = {
    createElement: () => null,
    useCallback: (fn: any) => fn,
    useEffect: () => {},
    useState: (initial: any) => [initial, () => {}],
  }
  const plugin = definition!.factory((name: any) => {
    if (name === 'react') return react
    throw new Error(`unexpected client module: ${name}`)
  })
  return plugin
}

test('client module registers the panel and sidebar entry and uses the configured locale namespace', () => {
  const plugin = loadModule()
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'layout'])
  const registrations: any[] = []
  const selectedPanels: any[] = []
  const registeredMain = new Set()
  let localeDicts
  const ctx = {
    effect(fn: any) {
      fn()
    },
    locale: {
      register(ns: any, dicts: any) {
        assert.equal(ns, 'dealsButler')
        localeDicts = dicts
        return () => {}
      },
      bind() {
        return (key: any) => key
      },
    },
    slots: {
      inject(name: any, fn: any) {
        fn()
      },
      register(options: any) {
        registrations.push(options)
        if (options.name === 'main') registeredMain.add(options.key)
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel(id: any) {
        assert.ok(registeredMain.has(id), 'the selected panel must already be registered')
        selectedPanels.push(id)
      },
    },
  }
  plugin.apply(ctx)
  // Initial/shared mode registers only the 27 shared-safe static slots (zero brand or landing hijack)
  assert.deepEqual(registrations.map((item) => [item.name, item.key ?? item.id ?? '']).sort(), [
    ['conversation.composer.dock', 'deals-composer-dock'],
    ['conversation.hero.frame', 'deals-hero-frame'],
    ['conversation.input.dock', 'deals-intent-dock'],
    ['conversation.input.placeholder', ''],
    ['conversation.input.right', 'deals-companion-btn'],
    ['conversation.session.header.actions', 'deals-anchor-capsule'],
    ['conversation.session.panel.section', 'deals-ledger'],
    ['main', 'deals'],
    ['settings.section', 'deals-butler'],
    ['shell.overlay', 'deals-connector-overlay'],
    ['sidebar.panellist', 'deals'],
    ['sidebar.panellist.trailing', 'deals'],
    ['sidebar.right.pane.tab', '@local/dsh-deals-butler/dossier'],
    ['sidebar.right.pane.tab', '@local/dsh-deals-butler/evidence'],
    ['sidebar.right.pane.tab', '@local/dsh-deals-butler/sandbox'],
    ['sidebar.right.pane.tab.title', '@local/dsh-deals-butler/dossier'],
    ['sidebar.right.pane.tab.title', '@local/dsh-deals-butler/evidence'],
    ['sidebar.right.pane.tab.title', '@local/dsh-deals-butler/sandbox'],
    ['sidebar.session.action', 'deals-new-session'],
    ['sidebar.session.row.hover', 'deals-matter-digest'],
    ['sidebar.session.row.leading', 'deals-matter-glyph'],
    ['sidebar.session.row.trailing', 'deals-matter-drift'],
    ['tool.call.toolview', 'deals_analyze_deal'],
    ['tool.call.toolview', 'deals_audit_workflow'],
    ['tool.call.toolview', 'deals_health'],
    ['tool.call.toolview', 'deals_overview'],
    ['tool.call.toolview', 'deals_quote'],
  ])
  assert.deepEqual(selectedPanels, [], 'initial/shared mode must NOT hijack active panel')

  // Switching to standalone mounts the 14 dynamic standalone slots (27 static + 14 dynamic = 41 register calls; settings.section unmounts leaving 40 active) and lands on deals
  plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
  assert.equal(registrations.length, 41, 'standalone mode must make 27 static + 14 dynamic register calls (40 active after settings.section unmounts)')
  const placeholderReg = registrations.find((item) => item.name === 'conversation.input.placeholder')
  assert.equal(typeof placeholderReg?.select, 'function', 'chain slot conversation.input.placeholder must provide select()')
  assert.equal(placeholderReg?.priority, -1)
  const panelSection = registrations.find((item) => item.name === 'conversation.session.panel.section')
  assert.equal(typeof panelSection?.label, 'function', 'session panel section must provide a label thunk')
  const brandMark = registrations.find((item) => item.name === 'sidebar.brand.mark')
  const brandName = registrations.find((item) => item.name === 'sidebar.brand.name')
  assert.ok(brandMark && brandMark.priority < 0, 'the brand mark must outrank the official brand occupant in standalone')
  assert.ok(brandName && brandName.priority < 0, 'the brand name must outrank the official brand occupant in standalone')
  assert.deepEqual(selectedPanels, ['deals'], 'the home panel is the landing view in standalone when no panel is active')
  assert.ok(localeDicts)
  const en = (localeDicts as any).en
  const zh = (localeDicts as any).zh
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  assert.equal(typeof en.title, 'string')
  assert.equal(en['confidence.confirmed'], 'Confirmed')
  assert.equal(zh['questions.money'], '钱够不够')
  assert.equal(en['quoteTrueMargin'], 'True gross margin')
  for (const key of Object.keys(en)) {
    assert.equal(typeof en[key], 'string', `en[${key}] must be a string`)
    assert.equal(typeof zh[key], 'string', `zh[${key}] must be a string`)
  }
})

test('the bundle defaults every deployment to Chinese without blocking a user language choice', () => {
  const patch = parseYaml(readFileSync(new URL('../../packages/dsh-deals-butler/cordis.patch.yml', import.meta.url), 'utf8')) as any[]
  const locale = patch.find((entry) => entry && entry.id === 'locale')
  assert.deepEqual(locale.config?.['preference'], 'zh', 'locale.preference must default to Chinese in the bundle layer')
})

test('literal t() keys and dynamic badge keys exist in both dictionaries', () => {
  const plugin = loadModule()
  let localeDicts
  const ctx = {
    effect(fn: any) {
      fn()
    },
    locale: {
      register(_ns: any, dicts: any) {
        localeDicts = dicts
        return () => {}
      },
      bind() {
        return (key: any) => key
      },
    },
    slots: {
      inject(_name: any, fn: any) {
        fn()
      },
      register() {
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel() {},
    },
  }
  plugin.apply(ctx)
  const literalKeys = [...source.matchAll(/\bt\('([^']+)'/g)].map((match) => match[1])
  const dynamicKeys = [
    'confidence.confirmed',
    'confidence.inferred',
    'confidence.missing',
    'verdict.accept',
    'verdict.conditional',
    'verdict.reject',
    'health.danger',
    'health.watch',
    'health.healthy',
    'health.unverified',
    'evidenceKind.table',
    'evidenceKind.tableUnverified',
    'evidenceKind.documentVerified',
    'evidenceKind.documentUnverified',
    'evidenceKind.snapshot',
    'evidenceKind.snapshotUnverified',
  ]
  for (const key of [...literalKeys, ...dynamicKeys]) {
    assert.ok(Object.hasOwn(localeDicts!.en, key), `missing en key: ${key}`)
    assert.ok(Object.hasOwn(localeDicts!.zh, key), `missing zh key: ${key}`)
  }
})

test('client module leaves an already active panel alone', () => {
  const plugin = loadModule()
  let selected = 0
  const ctx = {
    effect(fn: any) {
      fn()
    },
    locale: {
      register() {
        return () => {}
      },
      bind() {
        return (key: any) => key
      },
    },
    slots: {
      inject(_name: any, fn: any) {
        fn()
      },
      register() {
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: 'plugins' }) },
      selectPanel() {
        selected += 1
      },
    },
  }
  plugin.apply(ctx)
  assert.equal(selected, 0, 'plugin reload must not take over the panel the user opened')
})

test('client plugin registration unwinds on dispose and reapplies without duplicate locale or slot entries', () => {
  const plugin = loadModule()
  let locales = 0
  let slots = 0
  const disposers: any[] = []
  const ctx = {
    effect(fn: any) {
      const dispose = fn()
      assert.equal(typeof dispose, 'function', 'locale registration must return a disposer')
      disposers.push(dispose)
    },
    locale: {
      register() {
        locales += 1
        return () => { locales -= 1 }
      },
      bind() {
        return (key: any) => key
      },
    },
    slots: {
      inject(_name: any, fn: any) {
        const dispose = fn()
        assert.equal(typeof dispose, 'function', 'slot injection must return a disposer')
        const wrapped = () => {
          dispose()
          slots -= 1
        }
        disposers.push(wrapped)
      },
      register() {
        slots += 1
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel() {},
    },
  }

  plugin.apply(ctx)
  assert.equal(locales, 1)
  assert.equal(slots, 27, 'initial/shared mode registers 27 shared-safe static slots once')
  for (const dispose of disposers.splice(0)) dispose()
  assert.equal(locales, 0)
  assert.equal(slots, 0)
  plugin.apply(ctx)
  assert.equal(locales, 1)
  assert.equal(slots, 27, 'reapplying must not double-register any slot')
})

test('view model does not call missing/empty or unverified risk data a clean bill of health', () => {
  const plugin = loadModule()
  const { healthNoRisksMessageKey, primaryRiskOf } = plugin.viewModel
  assert.equal(typeof healthNoRisksMessageKey, 'function')
  assert.equal(typeof primaryRiskOf, 'function')

  // The opportunity table was missing, empty, or has not been assessed.
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: false, checkedCount: 0, attention: [], needsVerification: [] }), null)
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 0, attention: [], needsVerification: [] }), null)
  // Unknown deals exist; the headline + verification list carry that truth instead of a reassuring line.
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [], needsVerification: [{ opportunityId: 'OPP-X' }] }), null)
  // Flagged deals exist, so the no-risk sentence is not applicable.
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [{ opportunityId: 'OPP-X' }], needsVerification: [] }), null)
  // Every readable opportunity was assessed and none is flagged or unverified.
  assert.equal(healthNoRisksMessageKey({ opportunityTableRead: true, checkedCount: 3, attention: [], needsVerification: [] }), 'noRisks')

  const unknown = { id: 'stagnation', state: '待核实', confidence: '缺失' }
  const inferred = { id: 'competitor', state: '已发现', confidence: '推断' }
  const confirmed = { id: 'promiseBubble', state: '已发现', confidence: '已证实' }
  const another = { id: 'decisionChain', state: '已发现', confidence: '推断' }
  assert.equal(primaryRiskOf([unknown, inferred, confirmed, another]), confirmed)
  assert.equal(primaryRiskOf([unknown, inferred, another]), inferred)
  assert.equal(primaryRiskOf([unknown]), null)
  assert.equal(primaryRiskOf([]), null)
})

test('SHELL_CSS carries shared session/sidebar/toolview styles, real DSH blue accent, hovercard contrast, and mobile capsule clamp', () => {
  const stylesSource = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/styles.ts', import.meta.url), 'utf8')
  const marker = 'export const SHELL_CSS = `'
  const start = stylesSource.indexOf(marker)
  assert.ok(start >= 0, 'SHELL_CSS export missing')
  const shellCss = stylesSource.slice(start + marker.length)

  for (const selector of [
    '.dbt-tv-card',
    '.dbt-tv-head',
    '.dbt-kv',
    '.dbt-btn',
    '.dbt-btn-primary',
    '.dbt-danger-text',
    '.dbt-sidebar-evidence',
    '.dbt-original',
  ]) {
    assert.ok(shellCss.includes(selector), `SHELL_CSS must include ${selector} so active sessions/toolviews/right-sidebar tabs stay styled outside .dbt-root`)
  }

  const hoverMatch = /\.dbt-sb-hover-digest\s*\{[^}]*\}/.exec(shellCss)
  assert.ok(hoverMatch, '.dbt-sb-hover-digest rule missing from SHELL_CSS')
  assert.match(hoverMatch[0], /--dsw-alias-hovercard-label-/, '.dbt-sb-hover-digest must use DSH hovercard label token for dark-on-dark readability')

  const bodyBrandText = /--dbt-brand-text\s*:\s*color-mix\(in srgb,\s*var\(--dsw-alias-button-info-fill/.exec(shellCss)
  assert.ok(bodyBrandText, 'body --dbt-brand-text must derive from --dsw-alias-button-info-fill for WCAG AA contrast')
  for (const selector of ['.dbt-anchor-pill', '.dbt-matter-badge', '.dbt-pulse-link']) {
    const rule = new RegExp(`\\${selector}\\s*\\{[^}]*\\}`).exec(shellCss)
    assert.ok(rule, `${selector} rule missing from SHELL_CSS`)
    assert.match(rule[0], /--dsw-alias-button-info-fill|--dsw-alias-trajectory-accent|--dbt-brand-text/, `${selector} must use DSH real blue accent token or --dbt-brand-text`)
    assert.doesNotMatch(rule[0], /--dsw-alias-brand-primary/, `${selector} must not use #0f1115 --dsw-alias-brand-primary`)
  }

  const capsuleRule = /\.dbt-header-anchor-capsule\s*\{[^}]*\}/.exec(shellCss)
  assert.ok(capsuleRule, '.dbt-header-anchor-capsule rule missing from SHELL_CSS')
  assert.match(capsuleRule[0], /max-width\s*:/, '.dbt-header-anchor-capsule must clamp max-width')
  assert.match(capsuleRule[0], /overflow\s*:\s*hidden/, '.dbt-header-anchor-capsule must set overflow: hidden')
  assert.match(capsuleRule[0], /text-overflow\s*:\s*ellipsis/, '.dbt-header-anchor-capsule must set text-overflow: ellipsis')
})

test('CSS and SHELL_CSS share a unified body-anchored stylesheet with dark-mode WCAG contrast on primary buttons', async () => {
  const { CSS, SHELL_CSS } = await import('../../packages/dsh-deals-butler/src/client/styles.ts')
  assert.equal(CSS, SHELL_CSS, 'CSS and SHELL_CSS must be unified')
  const bodyRule = /body\s*\{[^}]*\}/.exec(SHELL_CSS)
  assert.ok(bodyRule, 'body token rule missing from unified stylesheet')
  assert.match(bodyRule[0], /--dbt-brand\s*:\s*var\(--dsw-alias-button-info-fill/, 'body --dbt-brand must use --dsw-alias-button-info-fill (never #f9fafb dark-mode --dsw-alias-brand-primary)')
  assert.doesNotMatch(bodyRule[0], /--dbt-brand\s*:\s*var\(--dsw-alias-brand-primary/, 'body --dbt-brand must not point at --dsw-alias-brand-primary')

  const primaryMatches = [...SHELL_CSS.matchAll(/\.dbt-btn-primary\s*\{([^}]*)\}/g)]
  assert.ok(primaryMatches.length >= 1, 'SHELL_CSS must define .dbt-btn-primary')
  for (const match of primaryMatches) {
    assert.match(match[1], /--dsw-alias-label-primary-inverted/, 'SHELL_CSS .dbt-btn-primary must use --dsw-alias-label-primary-inverted for dark-mode AAA contrast')
    assert.doesNotMatch(match[1], /color\s*:\s*#fff\b/i, 'SHELL_CSS .dbt-btn-primary must not hardcode color: #fff')
    assert.match(match[1], /--dsw-alias-button-info-fill|--dbt-brand/, 'SHELL_CSS .dbt-btn-primary must use blue info fill or --dbt-brand background')
  }

  for (const selector of ['.dbt-starter-head', '.dbt-starter-eyebrow', '.dbt-starter-arrow', '.dbt-anchor-action-btn']) {
    assert.ok(SHELL_CSS.includes(selector), `SHELL_CSS must include ${selector}`)
  }
})
