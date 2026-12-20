/**
 * REPRO: the quote sandbox keeps its old draft after a snapshot refresh when the
 * refreshed quote keeps the same quoteId but its inputs changed. `baseDraft` is
 * memoized on `[quote?.quoteId]` and the draft state is only reset when the id
 * changes, so the inputs keep the old values while `baseInput` (used for the
 * "Base" column and as the sim base) is the new one. The page then silently
 * mixes the new quote with the old draft and shows a fabricated "modified" sim.
 *
 * Run: node runtime/hunt/client-ui-state/repro-sandbox-stale-after-refresh.ts
 * Exit 1 = bug reproduced.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ReactDOMServer from 'react-dom/server'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { find, loadPlugin, mount, hookReact } from './harness.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DEMO = resolve(here, '../../../../deals-workspace/生意管家')
const t = (key: string) => key

const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
const quoteA = snapshot.quotes.quotes[0]
const quoteB = {
  ...quoteA,
  inputs: { ...quoteA.inputs, quoteAmountCents: quoteA.inputs.quoteAmountCents + 20_000_000 },
}

const plugin: any = loadPlugin(hookReact)
const root = mount(plugin.components.QuoteSandboxPanel, {
  t,
  quote: quoteA,
  effectiveRules: snapshot.effectiveRules,
})

const wanInput = () => find(root.element, (el: any) => el.props?.['data-sandbox-field'] === 'quoteWan')
const read = () => ({ value: wanInput().props.value, html: ReactDOMServer.renderToStaticMarkup(root.element) })

const before = read()
root.setProps({ t, quote: quoteB, effectiveRules: snapshot.effectiveRules })
const after = read()

const expectedWan = (quoteB.inputs.quoteAmountCents / 1_000_000).toString()
console.log('quoteId:', quoteA.quoteId, '(unchanged across refresh)')
console.log('base quote amount cents before:', quoteA.inputs.quoteAmountCents, 'wan input displayed:', before.value)
console.log('base quote amount cents after :', quoteB.inputs.quoteAmountCents, 'expected wan input:', expectedWan)
console.log('wan input displayed after refresh:', after.value)
console.log('dirty banner after refresh:', after.html.includes('data-testid="sandbox-dirty-banner"'))
console.log('stale class after refresh:', /dbt-sandbox-results stale/.test(after.html))

if (after.value !== expectedWan) {
  console.log('\nREPRO FAIL: after refresh the sandbox input still shows the old quote value; results mix new base with old draft.')
  process.exitCode = 1
} else {
  console.log('\nno repro')
}
