import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'

const source = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/index.js', import.meta.url), 'utf8')
const render = ReactDOMServer.renderToStaticMarkup
const t = (key) => key

function loadPlugin() {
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
  return definition.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

const plugin = loadPlugin()
const { HomeView, HealthCard } = plugin.components

const confirmed = {
  id: 'promiseBubble',
  label: '承诺泡沫',
  state: '已发现',
  confidence: '已证实',
  detail: 'confirmed detail text',
  evidence: [],
}
const inferred = {
  id: 'competitor',
  label: '竞品渗透',
  state: '已发现',
  confidence: '推断',
  detail: 'inferred detail text',
  evidence: [],
}
const unknown = {
  id: 'stagnation',
  label: '进度停滞',
  state: '待核实',
  confidence: '缺失',
  detail: 'unknown detail text',
  evidence: [],
}

function healthValue(overrides = {}) {
  return {
    headline: 'risk headline',
    attention: [],
    needsVerification: [],
    unknowns: [],
    assumptions: [],
    sources: null,
    opportunityTableRead: true,
    checkedCount: 3,
    ...overrides,
  }
}

test('HomeView renders a failed refresh without claiming data is loading', () => {
  const html = render(React.createElement(HomeView, {
    t,
    data: null,
    error: 'HTTP 500',
    loading: false,
    onRefresh: () => {},
  }))
  assert.match(html, /loadFailed/)
  assert.match(html, /HTTP 500/)
  assert.match(html, /refresh/)
  assert.doesNotMatch(html, /refreshing/)
})

test('HomeView maps an invalid snapshot error to its localized message and renders an empty data directory', () => {
  const invalid = render(React.createElement(HomeView, {
    t,
    data: null,
    error: 'INVALID_SNAPSHOT',
    loading: false,
    onRefresh: () => {},
  }))
  assert.match(invalid, /invalidSnapshot/)
  assert.doesNotMatch(invalid, />INVALID_SNAPSHOT</)

  const empty = render(React.createElement(HomeView, {
    t,
    data: { ok: false, message: '没有找到数据目录', dataDir: '/tmp/empty-data' },
    error: null,
    loading: false,
    onRefresh: () => {},
  }))
  assert.match(empty, /没有找到数据目录/)
  assert.match(empty, /\/tmp\/empty-data/)
})

test('HealthCard does not say no risk when the opportunity table was missing or empty', () => {
  const html = render(React.createElement(HealthCard, {
    t,
    value: healthValue({ opportunityTableRead: false, checkedCount: 0, headline: 'table missing headline' }),
  }))
  assert.match(html, /table missing headline/)
  assert.doesNotMatch(html, /noRisks/)
})

test('HealthCard distinguishes unknown deals from a clean bill of health', () => {
  const html = render(React.createElement(HealthCard, {
    t,
    value: healthValue({
      needsVerification: [{
        opportunityId: 'OPP-UNKNOWN',
        name: '待核实商机',
        stage: '需求确认',
        amountCents: 100000,
        risks: [unknown],
      }],
    }),
  }))
  assert.match(html, /alsoUnverified/)
  assert.match(html, /待核实商机/)
  assert.match(html, /unknown detail text/)
  assert.doesNotMatch(html, /noRisks/)
})

test('HealthCard shows the no-risk line only after all readable opportunities were assessed', () => {
  const html = render(React.createElement(HealthCard, { t, value: healthValue() }))
  assert.match(html, /noRisks/)

  const empty = render(React.createElement(HealthCard, {
    t,
    value: healthValue({ checkedCount: 0 }),
  }))
  assert.doesNotMatch(empty, /noRisks/)
})

test('HealthCard renders the confirmed risk as the primary risk ahead of inferred and unknown risks', () => {
  const html = render(React.createElement(HealthCard, {
    t,
    value: healthValue({
      attention: [{
        opportunityId: 'OPP-RISK',
        name: '有风险商机',
        stage: '方案报价',
        amountCents: 420000,
        health: { label: '观察' },
        risks: [inferred, confirmed, unknown],
      }],
    }),
  }))
  const primarySection = html.split('otherRisks')[0]
  assert.match(primarySection, /confirmed detail text/)
  assert.doesNotMatch(primarySection, /inferred detail text/)
  assert.match(html, /inferred detail text/)
  assert.match(html, /unknown detail text/)
})
