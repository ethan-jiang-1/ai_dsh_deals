/**
 * Repro: 粘贴预演认「1,250 万」，但「打开沙盒」预填却只取逗号后的 250 万。
 * 合同：BUG-106 已确立 1,250 万 = 1,250 万（previewPastedQuote 已修，见 engine/session-matter-core.ts:416-423）。
 * 同一份 draft 同一屏上的 preview pill 与沙盒预填必须同口径。
 * 缺陷存在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { find, hookReact, html, loadPlugin, mount } from '../../../../tests/helpers/client-hooks.ts'

const DEMO = fileURLToPath(new URL('../../../../deals-workspace/生意管家/', import.meta.url))
const t = (k: string) => k
const snap: any = { ok: true, shellMode: 'standalone', ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }

const plugin: any = loadPlugin(hookReact)
const regs: any[] = []
const ctx: any = {
  effect: (fn: any) => fn(),
  locale: { register: () => () => {}, bind: () => t },
  slots: { inject: (_name: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
  layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  get: () => undefined,
}
plugin.apply(ctx)
await new Promise((r) => setTimeout(r, 0)) // let the apply()-time ensureLoaded fetch (relative URL in Node) settle first
plugin.fusionStore.setSnapshotData(snap)

const slot = regs.find((r) => r.opts.name === 'conversation.input.dock')
assert.ok(slot, 'conversation.input.dock slot registered')
const useSessions = (sel: any) => sel({ ids: ['s-deals'], byId: { 's-deals': { id: 's-deals', blank: true, running: false, projectionValues: { agentPreset: 'deals' } } } })
const useSession = (sel: any) => sel({ sessionId: 's-deals', blank: true, running: false })
const draft = '客户想压到 1,250 万、质保 3 年、垫资 150 天，江北机场'
const root = mount(slot.comp, {
  sessionId: 's-deals', t, useSessions, useSession,
  useInput: (sel: any) => sel({ draft, attachmentIds: [] }),
  inputActions: { setDraft: () => {} },
})

const preview = find(root.element, (el: any) => el.props?.['data-testid'] === 'deals-preflight-preview')
assert.ok(preview, 'preflight pill rendered for the comma-form amount')
const previewText = html(preview)
assert.match(previewText, /1,250/, `preflight pill must read 1,250 万, got: ${previewText}`)

const btn = find(root.element, (el: any) => el.props?.['data-testid'] === 'deals-paste-to-sandbox-btn')
assert.ok(btn, 'paste-to-sandbox button rendered')
root.act(() => btn.props.onClick())
const prefill = plugin.fusionStore.getSnapshot().pendingSandboxPrefill
assert.ok(prefill, 'clicking must stage a sandbox prefill')
assert.equal(
  prefill.quoteWan,
  '1250',
  `preflight pill says 1,250 万 but sandbox prefill quoteWan=${JSON.stringify(prefill.quoteWan)} (regex captured digits after the comma)`,
)
console.log('OK: sandbox prefill uses the same 1,250 万 as the preflight pill')
