/**
 * REPRO: the "看证据" button on the gap-hero alert opens the evidence drawer with
 * `focusEvidenceId` set to the alert's primary evidence, but the client's own
 * `findEvidenceGroupsForIds` enumerates only figureEvidence / collections /
 * health / quotes evidence. The gap deal row evidence (built by overview with a
 * different `columns` set, therefore a different excerpt and evidenceId) is
 * never included, so the primary evidence is missing from the drawer and the
 * automatically opened/expanded item is not the one the alert pointed at.
 *
 * Run: node runtime/hunt/client-ui-state/repro-alert-evidence-missing.ts
 * Exit 1 = bug reproduced.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { loadPlugin, mount, find, hookReact } from './harness.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DEMO = resolve(here, '../../../../deals-workspace/生意管家')
const t = (key: string) => key

const snapshot: any = { ok: true, ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
const alert = snapshot.crossBrief.priorityAlerts.find((a: any) => a.id === 'gap-hero-danger')
if (!alert) throw new Error('demo snapshot no longer has the gap-hero-danger alert')

const plugin: any = loadPlugin(hookReact)
const root = mount(plugin.components.HomeView, {
  t,
  data: snapshot,
  error: null,
  loading: false,
  onRefresh: () => {},
  onLaunchPrompt: () => {},
  draftMode: 'keep',
  onDraftModeChange: () => {},
  bridgeStatus: null,
})

const alertStrip = find(root.element, (el: any) => typeof el.type === 'function' && el.type.name === 'AlertStrip')
if (!alertStrip) throw new Error('AlertStrip not rendered')
const alertTree = alertStrip.type(alertStrip.props)
const button = find(alertTree, (el: any) => el.type === 'button' && el.props?.id === 'dbt-alert-btn-gap-hero-danger')
if (!button) throw new Error('gap alert evidence button not rendered')

root.act(() => button.props.onClick())

const shell = find(root.element, (el: any) => typeof el.type === 'function' && el.type.name === 'DrawerShell')
if (!shell) throw new Error('drawer did not open')
const drawer = shell.props.drawer
const groupIds = new Set<string>()
for (const group of drawer.groups ?? []) {
  for (const ev of group.evidence ?? []) if (ev?.evidenceId) groupIds.add(ev.evidenceId)
}
const alertIds: string[] = alert.evidenceIds ?? []
const missing = alertIds.filter((id) => !groupIds.has(id))
const focus = alert.primaryAction?.evidenceId ?? null
const focusPresent = focus !== null && groupIds.has(focus)

console.log('alert:', alert.id)
console.log('alert evidenceIds:', alertIds.length)
console.log('drawer group evidence ids:', [...groupIds].length)
console.log('focusEvidenceId present in groups:', focusPresent, focus && focus.slice(0, 24))
console.log('missing alert evidence ids:', missing.map((id) => id.slice(0, 24)))
console.log('missing primary evidence:', focus && missing.includes(focus))
console.log('groups:', (drawer.groups ?? []).map((g: any) => g.label))
assertEqualMissing: {
  if (missing.length === 0 && focusPresent) {
    console.log('\nno repro')
    break assertEqualMissing
  }
  console.log('\nREPRO FAIL: alert evidence drawer loses the primary gap-deal evidence.')
  process.exitCode = 1
}
