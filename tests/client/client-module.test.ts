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
  assert.deepEqual(registrations.map((item) => [item.name, item.key ?? item.id ?? '']).sort(), [
    ['main', 'deals'],
    ['sidebar.brand.mark', ''],
    ['sidebar.brand.name', ''],
    ['sidebar.panellist', 'deals'],
    ['sidebar.right.pane.tab', '@local/dsh-deals-butler/evidence'],
    ['sidebar.right.pane.tab.title', '@local/dsh-deals-butler/evidence'],
    ['tool.call.toolview', 'deals_health'],
    ['tool.call.toolview', 'deals_overview'],
    ['tool.call.toolview', 'deals_quote'],
  ])
  const brandMark = registrations.find((item) => item.name === 'sidebar.brand.mark')
  const brandName = registrations.find((item) => item.name === 'sidebar.brand.name')
  assert.ok(brandMark && brandMark.priority < 0, 'the brand mark must outrank the official brand occupant')
  assert.ok(brandName && brandName.priority < 0, 'the brand name must outrank the official brand occupant')
  assert.deepEqual(selectedPanels, ['deals'], 'the home panel is the landing view when no panel is active')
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
  assert.equal(slots, 9, 'panel, sidebar entry, brand mark/name, sidebarRight tab + title, and 3 toolviews each register once')
  for (const dispose of disposers.splice(0)) dispose()
  assert.equal(locales, 0)
  assert.equal(slots, 0)
  plugin.apply(ctx)
  assert.equal(locales, 1)
  assert.equal(slots, 9, 'reapplying must not double-register any slot')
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
