/**
 * REPRO: a quote that the engine accepts from CSV (within CSV bounds) opens in
 * the client sandbox already "dirty": the initial draft from `draftFromQuote`
 * contains values outside SANDBOX_INPUT_BOUNDS, so the sandbox marks the valid
 * quote as invalid and disables the session handoff button.
 *
 * Run: node runtime/hunt/client-ui-state/repro-wide-quote-dirty.ts
 * Exit 1 = bug reproduced.
 */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { loadPlugin } from './harness.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DEMO = resolve(here, '../../../../deals-workspace/生意管家')
const dir = mkdtempSync(join(here, 'tmp-wide-quote-'))
const render = ReactDOMServer.renderToStaticMarkup
const t = (key: string) => key

try {
  cpSync(DEMO, dir, { recursive: true })
  writeFileSync(join(dir, '报价', '报价单.csv'), [
    '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
    'Q-WIDE,极限表行,甲,工程,10000000,9%,4000000,0,1800,85,1%,1000000,6%,5000,12%,20%,是,200,2026-12-18',
  ].join('\n'), 'utf8')

  const snapshot: any = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
  const quote = snapshot.quotes.quotes[0]
  assert.equal(snapshot.quotes.invalidQuotes.length, 0, 'engine parsed the wide CSV quote')
  assert.equal(quote.inputs.personDaysHundredths, 0)
  assert.equal(quote.inputs.warrantyYears, 85)
  assert.equal(quote.inputs.fundingDays, 5000)

  const plugin: any = loadPlugin()
  const html = render(React.createElement(plugin.components.QuoteSection, {
    t,
    value: snapshot.quotes,
    effectiveRules: snapshot.effectiveRules,
    open: true,
    onToggle: () => {},
    selectedQuoteId: null,
    onSelectQuote: () => {},
    onOpenEvidence: () => {},
    onOpenData: () => {},
    onLaunchPrompt: () => {},
    freshness: snapshot.freshness,
  }))

  const dirty = html.includes('data-testid="sandbox-dirty-banner"')
  const stale = /dbt-sandbox-results stale/.test(html)
  const sessionBtn = html.match(/<button[^>]*data-testid="session-bridge-btn"[^>]*>/)
  const sessionDisabled = sessionBtn === null ? null : /disabled=""/.test(sessionBtn[0])
  console.log('valid quote from CSV: personDays=0 warrantyYears=85 fundingDays=5000')
  console.log('sandbox dirty banner on first open:', dirty)
  console.log('sandbox results marked stale:', stale)
  console.log('session handoff button:', sessionBtn ? (sessionDisabled ? 'DISABLED' : 'enabled') : 'absent')

  if (dirty && stale && sessionDisabled) {
    console.log('\nREPRO FAIL: a valid CSV quote opens dirty and cannot be handed to a session.')
    process.exitCode = 1
  } else {
    console.log('\nno repro')
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
