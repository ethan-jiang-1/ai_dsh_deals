import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')

function loadModule() {
  let definition
  const window = {
    __ModuleLoader__: {
      load(value) {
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
  assert.equal(definition.id, '@local/dsh-deals-butler')
  const react = {
    createElement: () => null,
    useCallback: (fn) => fn,
    useEffect: () => {},
    useState: (initial) => [initial, () => {}],
  }
  const plugin = definition.factory((name) => {
    if (name === 'react') return react
    throw new Error(`unexpected client module: ${name}`)
  })
  return plugin
}

test('client module registers the panel and sidebar entry and uses the configured locale namespace', () => {
  const plugin = loadModule()
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'layout'])
  const registrations = []
  const selectedPanels = []
  const registeredMain = new Set()
  let localeDicts
  const ctx = {
    effect(fn) {
      fn()
    },
    locale: {
      register(ns, dicts) {
        assert.equal(ns, 'dealsButler')
        localeDicts = dicts
        return () => {}
      },
      bind() {
        return (key) => key
      },
    },
    slots: {
      inject(name, fn) {
        fn()
      },
      register(options) {
        registrations.push(options)
        if (options.name === 'main') registeredMain.add(options.key)
        return () => {}
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel(id) {
        assert.ok(registeredMain.has(id), 'the selected panel must already be registered')
        selectedPanels.push(id)
      },
    },
  }
  plugin.apply(ctx)
  assert.deepEqual(registrations.map((item) => [item.name, item.key ?? item.id]).sort(), [
    ['main', 'deals'],
    ['sidebar.panellist', 'deals'],
  ])
  assert.deepEqual(selectedPanels, ['deals'], 'the home panel is the landing view when no panel is active')
  assert.ok(localeDicts)
  const en = localeDicts.en
  const zh = localeDicts.zh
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

test('literal t() keys and dynamic badge keys exist in both dictionaries', () => {
  const plugin = loadModule()
  let localeDicts
  const ctx = {
    effect(fn) {
      fn()
    },
    locale: {
      register(_ns, dicts) {
        localeDicts = dicts
        return () => {}
      },
      bind() {
        return (key) => key
      },
    },
    slots: {
      inject(_name, fn) {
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
    assert.ok(Object.hasOwn(localeDicts.en, key), `missing en key: ${key}`)
    assert.ok(Object.hasOwn(localeDicts.zh, key), `missing zh key: ${key}`)
  }
})

test('client module leaves an already active panel alone', () => {
  const plugin = loadModule()
  let selected = 0
  const ctx = {
    effect(fn) {
      fn()
    },
    locale: {
      register() {
        return () => {}
      },
      bind() {
        return (key) => key
      },
    },
    slots: {
      inject(_name, fn) {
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
