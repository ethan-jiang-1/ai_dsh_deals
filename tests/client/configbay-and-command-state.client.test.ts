import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createConfigBayView } from '../../packages/dsh-deals-butler/src/client/config-bay-view.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { registerDealCommandUi } from '../../packages/dsh-deals-butler/src/client/deal-command-ui.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'

const require = createRequire(import.meta.url)
const React = require('react')
const ui = createUiPrimitives(React)

function makeT(lang: 'zh' | 'en') {
  const dict: Record<string, unknown> = lang === 'en' ? en : zh
  return (key: string) => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) {
      cur = (cur && typeof cur === 'object') ? (cur as Record<string, unknown>)[p] : undefined
    }
    return typeof cur === 'string' ? cur : key
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function findByTestId(node: any, testid: string): any {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findByTestId(child, testid)
      if (hit) return hit
    }
    return null
  }
  if (node.props?.['data-testid'] === testid) return node
  return findByTestId(node.props?.children, testid)
}

test('BUG-446 guard: ConfigBayView decouples configured enabled state from runtime phase including undefined enabled and failed-while-disabled', () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  const calls: Array<[string, boolean]> = []
  const spyStore = {
    ...store,
    setCustomMcpEnabledLive(id: string, enabled: boolean) {
      calls.push([id, enabled])
      return Promise.resolve({ ok: true })
    },
  }
  const reactStub = {
    ...React,
    useState: (init: any) => [typeof init === 'function' ? init() : init, () => {}],
  }
  const BayTree = createConfigBayView(reactStub, ui, spyStore)
  const baseState = store.getSnapshot()
  const state = {
    ...baseState,
    configPerspective: 'it',
    configTab: 'systems',
    custom: [
      { id: 'legacy-failed', serverName: 'legacy_srv', displayName: 'legacy_srv', transport: 'streamable-http', url: 'https://x.local/mcp', phase: 'failed', error: 'ECONNREFUSED', inherited: true, enabledForTurn: false, tools: [] },
      { id: 'conn-srv', serverName: 'conn_srv', displayName: 'conn_srv', transport: 'streamable-http', url: 'https://a.local/mcp', phase: 'connecting', enabled: true, inherited: false, enabledForTurn: false, tools: [] },
      { id: 'off-srv', serverName: 'off_srv', displayName: 'off_srv', transport: 'streamable-http', url: 'https://b.local/mcp', phase: 'disconnected', enabled: false, inherited: false, enabledForTurn: false, tools: [] },
    ],
  } as any
  const tree = BayTree({ t: makeT('en'), state, snapshot: null })
  const legacyBtn = findByTestId(tree, 'mcp-toggle-legacy_srv')
  const connBtn = findByTestId(tree, 'mcp-toggle-conn_srv')
  const offBtn = findByTestId(tree, 'mcp-toggle-off_srv')
  assert.ok(legacyBtn && connBtn && offBtn)
  assert.equal(legacyBtn.props.children, 'Disable')
  assert.equal(connBtn.props.children, 'Disable')
  assert.equal(offBtn.props.children, 'Enable')
  legacyBtn.props.onClick()
  connBtn.props.onClick()
  offBtn.props.onClick()
  assert.deepEqual(calls, [
    ['legacy-failed', false],
    ['conn-srv', false],
    ['off-srv', true],
  ])

  const Bay = createConfigBayView(React, ui, spyStore)
  const html = renderToStaticMarkup(React.createElement(Bay, { t: makeT('en'), state, snapshot: null }))
  assert.match(html, /Connection failed/)
  assert.match(html, /Connecting…/)
  assert.match(html, /Disabled/)
  assert.equal(/[\u4e00-\u9fff]/.test(stripTags(html)), false, 'EN ConfigBayView systems badges must not leak CJK')
})

test('DSH CustomServerView wire contract: state=off without enabled field maps to enabled=false while state=failed stays enabled=true', async () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  store.bindContext({
    inject(deps: string[], fn: (scope: any) => void) {
      if (deps.includes('remote.connectors')) {
        fn({
          get(k: string) {
            if (k !== 'remote.connectors') return null
            return {
              listServers: async () => ({
                ok: true,
                value: {
                  available: true,
                  revision: 'rev-off-1',
                  servers: [
                    { id: 'srv-off', name: 'mock_off', transport: 'streamable-http', url: 'https://off.local/mcp', state: 'off' },
                    { id: 'srv-fail', name: 'mock_fail', transport: 'streamable-http', url: 'https://fail.local/mcp', state: 'failed', error: 'timeout' },
                    { id: 'srv-on', name: 'mock_on', transport: 'streamable-http', url: 'https://on.local/mcp', state: 'on' },
                  ],
                },
              }),
            }
          },
        })
      }
      return () => {}
    },
  })
  await store.syncRemoteRuntime()
  const byName = new Map(store.getSnapshot().custom.map((c) => [c.serverName, c]))
  assert.equal(byName.get('mock_off')?.enabled, false, 'DSH state=off without enabled field must map to enabled=false')
  assert.equal(byName.get('mock_off')?.phase, 'disconnected')
  assert.equal(byName.get('mock_fail')?.enabled, true, 'DSH state=failed must stay enabled=true so user can disable it')
  assert.equal(byName.get('mock_fail')?.phase, 'failed')
  assert.equal(byName.get('mock_on')?.enabled, true)
  assert.equal(byName.get('mock_on')?.phase, 'connected')
})

test('BUG-446 guard: offline custom MCP helpers always maintain explicit enabled boolean', async () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)

  type CustomRow = { serverName: string; enabled: boolean; phase: string; demoPreview?: boolean }
  const findCustom = (name: string): CustomRow | undefined =>
    store.getSnapshot().custom.find((c: CustomRow) => c.serverName === name)

  const addRes = store.addCustomMcp({ serverName: 'erp_ro', url: 'https://erp.example.com/mcp' })
  assert.equal(addRes.ok, true)
  assert.equal(findCustom('erp_ro')?.enabled, true)

  const saveRes = await store.saveCustomMcpLive({ serverName: 'fin_ro', url: 'https://fin.example.com/mcp' })
  assert.equal(saveRes.ok, true)
  assert.equal(findCustom('fin_ro')?.enabled, true)

  await store.setCustomMcpEnabledLive('custom-fin_ro', false)
  const finOff = findCustom('fin_ro')
  assert.equal(finOff?.enabled, false)
  assert.equal(finOff?.phase, 'disconnected')

  await store.setCustomMcpEnabledLive('custom-fin_ro', true)
  const finOn = findCustom('fin_ro')
  assert.equal(finOn?.enabled, true)
  assert.equal(finOn?.phase, 'connected')

  store.loadDemoProposal()
  store.confirmPendingProposal()
  const yonyou = findCustom('yonyou_fin')
  assert.equal(yonyou?.enabled, false, 'demo preview proposal must NOT fake-enable a live connection')
  assert.equal(yonyou?.phase, 'disconnected')
  assert.equal(yonyou?.demoPreview, true)
})

test('BUG-455 guard: ConfigBayView AI setup assistant renders zero CJK in EN even if store initialized before locale switch, and keeps ZH in ZH mode', () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  // Simulate initializing / binding ZH first, then explicitly loading demo proposal and switching UI render to EN
  store.bindTranslator(makeT('zh'))
  store.loadDemoProposal()
  store.openConfigBay('ai')
  const Bay = createConfigBayView(React, ui, store)

  const enHtml = renderToStaticMarkup(React.createElement(Bay, { t: makeT('en'), state: store.getSnapshot(), snapshot: null, inline: true }))
  const enText = stripTags(enHtml)
  const enCjk = enText.match(/[\u4e00-\u9fff]+/g) ?? []
  assert.deepEqual(enCjk, [], `EN ConfigBayView AI pane leaked CJK: ${enCjk.join('|')}`)
  assert.ok(enText.includes(en.bayAiProposalTitle))
  assert.ok(enText.includes('Static setup wizard preview'))

  // Expanding vendor brief in EN must also emit zero CJK
  store.toggleVendorBrief()
  const enBriefHtml = renderToStaticMarkup(React.createElement(Bay, { t: makeT('en'), state: store.getSnapshot(), snapshot: null, inline: true }))
  const enBriefCjk = stripTags(enBriefHtml).match(/[\u4e00-\u9fff]+/g) ?? []
  assert.deepEqual(enBriefCjk, [], `EN vendor brief leaked CJK: ${enBriefCjk.join('|')}`)

  // Switching back to ZH preserves Chinese copy
  const zhHtml = renderToStaticMarkup(React.createElement(Bay, { t: makeT('zh'), state: store.getSnapshot(), snapshot: null, inline: true }))
  assert.ok(zhHtml.includes(zh.bayAiProposalTitle))
  assert.ok(zhHtml.includes('配置向导预览（演示样例）'))

  // Binding EN translator also updates default store state directly
  store.bindTranslator(makeT('en'))
  assert.equal(/[\u4e00-\u9fff]/.test(store.getSnapshot().aiMessages[0]?.text ?? ''), false)
  assert.equal(/[\u4e00-\u9fff]/.test(store.getSnapshot().pendingProposal?.title ?? ''), false)
  assert.equal(/[\u4e00-\u9fff]/.test(store.getSnapshot().pendingProposal?.summary ?? ''), false)
})

test('BUG-455 guard: /deal popupSelect localizes all 10 built-in workflows in EN, supports titleEn/summaryEn, falls back safely, and preserves ZH', async () => {
  const wfIds = Object.keys(en.dealCommand.workflows)
  assert.deepEqual(wfIds.sort(), Object.keys(zh.dealCommand.workflows).sort(), 'EN and ZH workflow locale maps must match')
  assert.equal(wfIds.length, 10)

  const workflows = [
    ...wfIds.map((id) => ({ id, title: `中文标题-${id}`, summary: `中文摘要-${id}` })),
    { id: 'wf-custom-bilingual', title: '自定义中文', summary: '自定义摘要', titleEn: 'Custom bilingual flow', summaryEn: 'Runs custom check' },
    { id: 'wf-custom-zh-only', title: '仅中文流程', summary: '仅中文说明' },
  ]

  let captured: any = null
  const store = {
    getSnapshot: () => ({
      shellMode: 'standalone' as const,
      snapshot: { ok: true, archetypes: { blueprints: [], workflows } },
    }),
  }

  registerDealCommandUi({
    commandUi: {
      decorate(dec: any) { captured = dec; return () => {} },
      dismiss() {},
    },
  }, store, makeT('en'))
  const enOpts = await captured.ui.options({ sessionId: 's1' }, new AbortController().signal)
  const enWfOpts = enOpts.filter((o: any) => o.group?.name === 'workflows')

  for (const id of wfIds) {
    const opt = enWfOpts.find((o: any) => o.id === `wf:${id}`)
    assert.ok(opt, `missing option for ${id}`)
    assert.equal(opt.label, (en.dealCommand.workflows as Record<string, { label: string; detail: string }>)[id].label)
    assert.equal(opt.detail, (en.dealCommand.workflows as Record<string, { label: string; detail: string }>)[id].detail)
    assert.equal(/[\u4e00-\u9fff]/.test(opt.label), false)
    assert.equal(/[\u4e00-\u9fff]/.test(opt.detail ?? ''), false)
  }

  const bilingual = enWfOpts.find((o: any) => o.id === 'wf:wf-custom-bilingual')
  assert.equal(bilingual.label, 'Custom bilingual flow')
  assert.equal(bilingual.detail, 'Runs custom check')

  const zhOnly = enWfOpts.find((o: any) => o.id === 'wf:wf-custom-zh-only')
  assert.equal(zhOnly.label, '仅中文流程', 'unknown workflow key must not echo verbatim locale key')
  assert.equal(zhOnly.detail, '仅中文说明')

  // ZH mode preserves host workflow titles/summaries
  captured = null
  registerDealCommandUi({
    commandUi: {
      decorate(dec: any) { captured = dec; return () => {} },
      dismiss() {},
    },
  }, store, makeT('zh'))
  const zhOpts = await captured.ui.options({ sessionId: 's1' }, new AbortController().signal)
  const zhFirst = zhOpts.find((o: any) => o.id === `wf:${wfIds[0]}`)
  assert.equal(zhFirst.label, `中文标题-${wfIds[0]}`)
  assert.equal(zhFirst.detail, `中文摘要-${wfIds[0]}`)
})

test('BUG-455 Round 2 guard: key-echo translator (k) => k is NOT misclassified as EN in deal-command-ui', async () => {
  let captured: any = null
  const store = {
    getSnapshot: () => ({
      shellMode: 'standalone' as const,
      snapshot: {
        ok: true,
        archetypes: {
          blueprints: [
            { id: 'fixed-delivery', code: '01', nameZh: '固定包干交付', nameEn: 'Fixed delivery', summaryZh: '总价包干', summaryEn: 'Fixed-price delivery' },
          ],
          workflows: [
            { id: 'wf-fixed-delivery-sow-audit', title: '固定包干范围与毛利双岗核查', summary: '核查范围与毛利' },
          ],
        },
      },
    }),
  }
  registerDealCommandUi({
    commandUi: {
      decorate(dec: any) { captured = dec; return () => {} },
      dismiss() {},
    },
  }, store, (k) => k)

  const opts = await captured.ui.options({ sessionId: 's1' }, new AbortController().signal)
  const bpOpt = opts.find((o: any) => o.id === 'arch:fixed-delivery')
  const wfOpt = opts.find((o: any) => o.id === 'wf:wf-fixed-delivery-sow-audit')
  assert.equal(bpOpt.label, '01 固定包干交付', 'key-echo translator must not trigger EN mode')
  assert.equal(bpOpt.detail, '总价包干')
  assert.equal(wfOpt.label, '固定包干范围与毛利双岗核查')
  assert.equal(wfOpt.detail, '核查范围与毛利')
})

test('BUG-455 Round 2 guard: bindTranslator notifies subscribers when default copy changes and stays quiet when unchanged', () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  store.loadDemoProposal()
  let notified = 0
  store.subscribe(() => { notified += 1 })

  store.bindTranslator(makeT('en'))
  assert.ok(notified > 0, 'bindTranslator(en) must emit when ai-welcome / pendingProposal change')
  assert.equal(store.getSnapshot().aiMessages[0]?.text, en.bayAiWelcome)
  assert.equal(store.getSnapshot().pendingProposal?.title, en.bayAiProposalTitle)
  assert.equal(store.getSnapshot().pendingProposal?.summary, en.bayAiProposalSummary)

  const afterEn = notified
  store.bindTranslator(makeT('en'))
  assert.equal(notified, afterEn, 'binding identical EN translator must not emit spuriously')

  store.bindTranslator(makeT('zh'))
  assert.ok(notified > afterEn, 'switching back to ZH must emit')
  assert.equal(store.getSnapshot().aiMessages[0]?.text, zh.bayAiWelcome)
})

test('BUG-455 Round 2 guard: EN interactive AI flows (secret error, prompt reply, confirm proposal & dry-run) emit zero CJK', () => {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  store.bindTranslator(makeT('en'))
  store.openConfigBay('ai')

  const blocked = store.submitAiPrompt('sk-live-secret123456')
  assert.equal(blocked.blocked, true)
  assert.equal(/[\u4e00-\u9fff]/.test(blocked.reason ?? ''), false, `EN secret error leaked CJK: ${blocked.reason}`)
  assert.equal(/[\u4e00-\u9fff]/.test(store.getSnapshot().aiSecretError ?? ''), false)

  const sent = store.submitAiPrompt('Please connect ERP receivables read-only')
  assert.equal(sent.blocked, false)
  const lastReply = store.getSnapshot().aiMessages[store.getSnapshot().aiMessages.length - 1]
  assert.equal(/[\u4e00-\u9fff]/.test(lastReply?.text ?? ''), false, `EN AI reply leaked CJK: ${lastReply?.text}`)

  // Empty snapshot dry-run row path
  store.confirmPendingProposal()
  const snapEmpty = store.getSnapshot()
  assert.equal(/[\u4e00-\u9fff]/.test(snapEmpty.undoStack[0]?.label ?? ''), false, `EN undo label leaked CJK: ${snapEmpty.undoStack[0]?.label}`)
  assert.equal(/[\u4e00-\u9fff]/.test(snapEmpty.custom[0]?.displayName ?? ''), false, `EN custom displayName leaked CJK: ${snapEmpty.custom[0]?.displayName}`)
  for (const row of snapEmpty.lastDryRunRows) {
    assert.equal(/[\u4e00-\u9fff]/.test(`${row.customer} ${row.outstandingYuan} ${row.note}`), false, `EN empty dry-run leaked CJK: ${JSON.stringify(row)}`)
  }

  const Bay = createConfigBayView(React, ui, store)
  const html = renderToStaticMarkup(React.createElement(Bay, { t: makeT('en'), state: snapEmpty, snapshot: null, inline: true }))
  const cjk = stripTags(html).match(/[\u4e00-\u9fff]+/g) ?? []
  assert.deepEqual(cjk, [], `EN AI pane after interactive flow leaked CJK: ${cjk.join('|')}`)

  // Non-empty snapshot dry-run rows (unknown + overdue + on-schedule)
  const fusion2 = createSessionFusionStore()
  fusion2.setSnapshotData({
    ok: true,
    shellMode: 'standalone',
    snapshot: {
      ok: true,
      overview: {
        collections: {
          items: [
            { contractId: 'HT-1', customer: 'Acme', dueDate: '2026-12-31', outstandingCents: null, overdue: false },
            { contractId: 'HT-2', customer: 'Beta', dueDate: '2026-11-01', outstandingCents: 123456, overdue: true, overdueDays: 12 },
            { contractId: 'HT-3', customer: 'Gamma', dueDate: '2026-12-31', outstandingCents: 50000, overdue: false },
          ],
        },
      },
    },
  })
  const store2 = createConnectorOverlayStore(fusion2)
  store2.bindTranslator(makeT('en'))
  store2.confirmPendingProposal()
  for (const row of store2.getSnapshot().lastDryRunRows) {
    assert.equal(/[\u4e00-\u9fff]/.test(`${row.customer} ${row.outstandingYuan} ${row.note}`), false, `EN populated dry-run leaked CJK: ${JSON.stringify(row)}`)
  }

  // Dynamic locale switch after confirm renders EN undo label cleanly
  const store3 = createConnectorOverlayStore(createSessionFusionStore())
  store3.bindTranslator(makeT('zh'))
  store3.confirmPendingProposal()
  const zhSwitchHtml = renderToStaticMarkup(React.createElement(Bay, { t: makeT('en'), state: store3.getSnapshot(), snapshot: null, inline: true }))
  const zhSwitchCjk = stripTags(zhSwitchHtml).match(/[\u4e00-\u9fff]+/g) ?? []
  assert.deepEqual(zhSwitchCjk, [], `EN ConfigBayView after ZH confirm leaked CJK: ${zhSwitchCjk.join('|')}`)
})

test('BUG-455 Round 2 guard: probes/e2e/runner.ts hard-gate CJK oracles fail closed on empty/missing elements', () => {
  const runnerSrc = readFileSync(new URL('../../probes/e2e/runner.ts', import.meta.url), 'utf8')
  assert.match(runnerSrc, /hubChromeText\.length > 10 && intakeText\.length > 20 && lineageText\.length > 20 && studioText\.length > 50 && bayText\.length > 50 && hubChromeCjkAll\.length === 0 && intakeCjkAll\.length === 0 && lineageResidualCjk\.length === 0 && studioCjkAll\.length === 0 && bayCjkAll\.length === 0/)
  assert.match(runnerSrc, /day0Text\.trim\(\)\.length > 20 && msgText\.trim\(\)\.length > 0 && !hasCjk && chromeCjk\.length === 0/)
})

test('BUG-455 Round 2 guard: config-bay-view and deal-command-ui reuse shared isEnglishTranslator from handoff-prompts.ts', () => {
  const baySrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/config-bay-view.ts', import.meta.url), 'utf8')
  const cmdSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/client/deal-command-ui.ts', import.meta.url), 'utf8')
  assert.match(baySrc, /import\s*\{[^}]*isEnglishTranslator[^}]*\}\s*from\s*'\.\/handoff-prompts\.ts'/)
  assert.match(cmdSrc, /import\s*\{[^}]*isEnglishTranslator[^}]*\}\s*from\s*'\.\/handoff-prompts\.ts'/)
})
