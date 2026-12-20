/**
 * REPRO: the rules editor latches `editedRef` on the first keystroke and never
 * clears it when the text goes back to the loaded value. After a data refresh
 * that changes the effective rule (here highConfidenceMinBps 6250 -> 7000), the
 * three inputs stay at the old values with no dirty/stale indicator even though
 * the user has no pending edit (input equals the previously loaded 62.5). The
 * rule JSON preview also still exports 6250, silently overriding the refreshed
 * rule.
 *
 * Run: node runtime/hunt/client-ui-state/repro-rules-editor-stale-after-refresh.ts
 * Exit 1 = bug reproduced.
 */
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { find, loadPlugin, mount, hookReact } from './harness.ts'

const DEMO = new URL('../../../../deals-workspace/生意管家', import.meta.url).pathname
const snapshot: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
const t = (key: string) => key

const dataA = {
  ...snapshot,
  effectiveRules: { ...snapshot.effectiveRules, highConfidenceMinBps: 6250 },
  rulesOverrides: { ...snapshot.rulesOverrides, highConfidenceMinBps: 6250 },
}
const dataB = {
  ...snapshot,
  effectiveRules: { ...snapshot.effectiveRules, highConfidenceMinBps: 7000 },
  rulesOverrides: { ...snapshot.rulesOverrides, highConfidenceMinBps: 7000 },
}
const dataC = {
  ...snapshot,
  effectiveRules: { ...snapshot.effectiveRules, highConfidenceMinBps: 7500 },
  rulesOverrides: { ...snapshot.rulesOverrides, highConfidenceMinBps: 7500 },
}

const plugin: any = loadPlugin(hookReact)
const root = mount(plugin.components.CustomizationStudio, { t, data: dataA, initialTab: 'rules' })

const threshold = () => find(root.element, (el: any) => el.props?.id === 'dbt-rule-th')
const preview = () => find(root.element, (el: any) => el.props?.['data-testid'] === 'rules-json-preview')

console.log('initial loaded value:', threshold().props.value)
// User clicks in the field and types, then changes the text back to the loaded value.
root.act(() => threshold().props.onChange({ target: { value: '63' } }))
root.act(() => threshold().props.onChange({ target: { value: '62.5' } }))
console.log('after edit + revert to loaded value:', threshold().props.value)

// Externally edited 规则.json is picked up by the next refresh.
root.setProps({ t, data: dataB, initialTab: 'rules' })
console.log('after refresh (new effective highConfidenceMinBps = 7000): input =', threshold().props.value)
console.log('preview still contains 6250 override:', preview().props.children.includes('6250'))

// Control: a fresh mount with dataC (loaded 7500) does show 75.
const control = mount(plugin.components.CustomizationStudio, { t, data: dataC, initialTab: 'rules' })
console.log('fresh mount control value:', find(control.element, (el: any) => el.props?.id === 'dbt-rule-th').props.value)

if (threshold().props.value !== '70') {
  console.log('\nREPRO FAIL: after edit-and-revert the rules inputs ignore the refreshed effective value and silently keep the stale 6250 override.')
  process.exitCode = 1
} else {
  console.log('\nno repro')
}
