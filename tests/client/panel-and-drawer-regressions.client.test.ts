import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'

const source = readFileSync(fileURLToPath(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url)), 'utf8')
const t = (key: any) => key
const render = ReactDOMServer.renderToStaticMarkup

function loadPlugin() {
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
  return definition!.factory((name: any) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
}

const plugin = loadPlugin()
const { HomeView, QuoteSection } = plugin.components

test('BUG-009: a failed refresh from the empty state shows an alert and retry instead of silence', () => {
  const html = render(React.createElement(HomeView, {
    t,
    data: { ok: false, code: 'DATA_EMPTY', message: '没有读到生意数据' },
    error: 'offline',
    loading: false,
    onRefresh: () => {},
  }))
  assert.match(html, /role="alert"/)
  assert.match(html, /loadFailed/)
  assert.match(html, /retry/)
})

test('BUG-011: the quote section names an unread quote table instead of saying no quote can be computed', () => {
  const html = render(React.createElement(QuoteSection, {
    t,
    value: {
      quotesTableRead: false,
      quotes: [],
      confidence: '缺失',
      headline: '未读到 报价/报价单.csv：文件不存在（也没有同名 .xlsx）',
      unknowns: [{ item: '报价单', reason: '未读到 报价/报价单.csv', needed: '补充报价单' }],
    },
    onOpenEvidence: () => {},
    onOpenData: () => {},
  }))
  assert.match(html, /quoteTableMissing/)
  assert.match(html, /未读到 报价\/报价单\.csv/)
  assert.doesNotMatch(html, /quoteNone/)
})
