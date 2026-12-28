import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  DEALS_ACTION_CARD_ACTION,
  DEALS_ACTION_CARD_VERBS,
} from '../../packages/dsh-deals-butler/src/engine/action-card-contract.ts'
import { createDealsActionCardBody } from '../../packages/dsh-deals-butler/src/client/action-card-view.ts'
import { registerDealCommandUi } from '../../packages/dsh-deals-butler/src/client/deal-command-ui.ts'
import { BOSS_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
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

function collectStrings(obj: unknown, out: string[] = []): string[] {
  if (typeof obj === 'string') out.push(obj)
  else if (obj && typeof obj === 'object') {
    for (const val of Object.values(obj as Record<string, unknown>)) collectStrings(val, out)
  }
  return out
}

interface DecorationLike {
  readonly name: string
  readonly available: (session: { readonly sessionId: string }) => boolean
  readonly ui: {
    readonly kind: string
    readonly searchLabels: () => { readonly placeholder: string; readonly empty: string; readonly noResults: string }
    readonly options: (session: { readonly sessionId: string }, signal: AbortSignal) => Promise<readonly { readonly id: string; readonly label: string; readonly group?: { readonly name: string; readonly label: string } }[]>
    readonly onSelect: (option: { readonly id: string; readonly label: string }, session: { readonly sessionId: string }) => Promise<void>
  }
}

test('Client /deal decoration uses commandUi.decorate (never register), hides in shared/standard, and picks up Layer 2 workflows', async () => {
  const t = makeT('zh')
  const decorations: DecorationLike[] = []
  let registerCalled = false
  const executed: Array<{ sessionId: string; line: string }> = []
  const dismissed: string[] = []
  let shellMode: 'standalone' | 'shared' = 'shared'

  const store = {
    getSnapshot() {
      return {
        shellMode,
        snapshot: {
          ok: true,
          archetypes: {
            blueprints: [
              { id: 'fixed-delivery', code: '01', nameZh: '固定包干交付', nameEn: 'Fixed delivery', summaryZh: '包干', summaryEn: 'Fixed', customized: false },
              { id: 'trade-epc', code: '02', nameZh: '设备集成贸易', nameEn: 'Trade & EPC', summaryZh: '返点与垫资', summaryEn: 'Rebates', customized: true },
            ],
            workflows: [
              { id: 'wf-l2-demo', title: '伴生回款快检', summary: '核查回款节奏' },
            ],
          },
        },
      }
    },
  }

  const fakeCtx = {
    get(key: string) {
      if (key === 'sessions') {
        return {
          list: {
            getSnapshot: () => ({
              byId: {
                's-deals': { projectionValues: { agentPreset: 'deals' } },
                's-std': { projectionValues: { agentPreset: 'standard' } },
              },
            }),
          },
        }
      }
      if (key === 'remote') {
        return {
          commands: {
            execute: async (sessionId: string, line: string) => {
              executed.push({ sessionId, line })
              return { kind: 'success' }
            },
          },
        }
      }
      return undefined
    },
    inject(services: string[], cb: (sub: Record<string, unknown>) => void) {
      if (services.length === 1 && services[0] === 'commandUi') {
        cb({
          commandUi: {
            register() { registerCalled = true; return () => {} },
            decorate(dec: DecorationLike) { decorations.push(dec); return () => {} },
            dismiss(name: string) { dismissed.push(name) },
          },
          effect(fn: () => unknown) { fn() },
        })
      }
    },
  }

  registerDealCommandUi(fakeCtx, store, t)
  assert.equal(registerCalled, false, 'must use decorate(), never register()')
  assert.equal(decorations.length, 1)
  const dec = decorations[0]
  assert.equal(dec.name, 'deal')
  assert.equal(dec.ui.kind, 'popupSelect')

  // Shared mode hides /deal decoration completely
  assert.equal(dec.available({ sessionId: 's-deals' }), false)
  assert.equal(dec.available({ sessionId: 's-std' }), false)

  // Standalone mode enables ONLY for deals sessions
  shellMode = 'standalone'
  assert.equal(dec.available({ sessionId: 's-deals' }), true)
  assert.equal(dec.available({ sessionId: 's-std' }), false)

  const opts = await dec.ui.options({ sessionId: 's-deals' }, new AbortController().signal)
  assert.ok(opts.some((o) => o.id === 'arch:trade-epc' && o.group?.name === 'archetypes'))
  assert.ok(opts.some((o) => o.id === 'wf:wf-l2-demo' && o.group?.name === 'workflows'))
  const labels = dec.ui.searchLabels()
  assert.ok(labels.placeholder.length > 0)

  await dec.ui.onSelect({ id: 'arch:trade-epc', label: '设备集成贸易' }, { sessionId: 's-deals' })
  assert.deepEqual(executed, [{ sessionId: 's-deals', line: '/deal trade-epc' }])
  assert.deepEqual(dismissed, [], 'onSelect must not call commandUi.dismiss so PopupSelectController consumes the token')
})

test('BUG-455: EN /deal command popupSelect localizes built-in workflows with zero CJK', async () => {
  const enT = makeT('en')
  const decorations: DecorationLike[] = []
  const store = {
    getSnapshot() {
      return {
        shellMode: 'standalone' as const,
        snapshot: {
          ok: true,
          archetypes: {
            blueprints: [
              { id: 'fixed-delivery', code: '01', nameZh: '固定包干交付', nameEn: 'Fixed delivery', summaryZh: '总价包干', summaryEn: 'Fixed-price delivery' },
            ],
            workflows: [
              { id: 'wf-fixed-delivery-sow-audit', title: '固定包干范围与毛利双岗核查', summary: '核查范围与毛利' },
              { id: 'wf-general-clarify-gate', title: '关键未知项澄清门禁', summary: '先追问关键口径' },
            ],
          },
        },
      }
    },
  }
  registerDealCommandUi({
    commandUi: {
      decorate(dec: DecorationLike) { decorations.push(dec); return () => {} },
      dismiss() {},
    },
  }, store, enT)
  assert.equal(decorations.length, 1)
  const opts = await decorations[0].ui.options({ sessionId: 's-deals' }, new AbortController().signal)
  const wfOpts = opts.filter((o) => o.group?.name === 'workflows')
  assert.equal(wfOpts.length, 2)
  for (const o of wfOpts) {
    assert.equal(/[\u4e00-\u9fff]/.test(o.label), false, `EN workflow label leaked CJK: ${o.label}`)
    const detail = (o as { detail?: string }).detail ?? ''
    assert.equal(/[\u4e00-\u9fff]/.test(detail), false, `EN workflow detail leaked CJK: ${detail}`)
  }
  assert.equal(wfOpts[0].label, enT('dealCommand.workflows.wf-fixed-delivery-sow-audit.label'))
})

test('Client action card body renders both kinds, falls back on invalid details, and enforces zero jargon / EN zero-CJK', () => {
  const Body = createDealsActionCardBody(React, ui)
  const zhT = makeT('zh')
  const enT = makeT('en')

  const fallbackEl = React.createElement('div', { 'data-testid': 'dismiss-only-fallback' }, 'fallback')
  const badHtml = renderToStaticMarkup(React.createElement(Body, {
    proposal: {
      cardId: 'c-bad',
      turn: 1,
      action: DEALS_ACTION_CARD_ACTION,
      title: '坏卡',
      brief: '坏载荷',
      details: { kind: 'collect-missing-evidence', archetypeId: 'unknown-type', missingItems: [] },
    },
    decision: undefined,
    sessionId: 's1',
    summary: React.createElement('div', null, 'summary'),
    fallback: fallbackEl,
    act: async () => ({ status: 'accepted' }),
    t: zhT,
  }))
  assert.ok(badHtml.includes('dismiss-only-fallback'))

  const goodZhHtml = renderToStaticMarkup(React.createElement(Body, {
    proposal: {
      cardId: 'c-ok',
      turn: 1,
      action: DEALS_ACTION_CARD_ACTION,
      title: '待补关键依据',
      brief: '请先补充两项依据',
      details: {
        kind: 'collect-missing-evidence',
        archetypeId: 'trade-epc',
        dealTitle: '医院设备单',
        missingItems: ['确认返点书面承诺', '确认质保金账期'],
        ownerHint: '售前团队',
      },
    },
    decision: undefined,
    sessionId: 's1',
    summary: React.createElement('div', null, 'summary'),
    fallback: fallbackEl,
    act: async (verb: string) => {
      assert.equal(verb, DEALS_ACTION_CARD_VERBS.ackChecklist)
      return { status: 'accepted' }
    },
    t: zhT,
  }))
  assert.ok(goodZhHtml.includes('确认返点书面承诺'))
  for (const banned of BOSS_BANNED_JARGON) {
    assert.ok(!goodZhHtml.includes(banned), `ZH action card leaked banned jargon: ${banned}`)
  }

  const reminderEnHtml = renderToStaticMarkup(React.createElement(Body, {
    proposal: {
      cardId: 'c-rem',
      turn: 2,
      action: DEALS_ACTION_CARD_ACTION,
      title: 'Confirm reminder template',
      brief: 'Weekly check-in',
      details: {
        kind: 'confirm-schedule-template',
        archetypeId: 'milestone-mfg',
        workflowId: 'wf-oem-moq-stress',
        scheduleLabel: 'Monday MOQ review',
        cadenceSummary: 'Every Monday 09:00',
      },
    },
    decision: { cardId: 'c-rem', action: DEALS_ACTION_CARD_ACTION, phase: 'confirmed' },
    sessionId: 's1',
    summary: React.createElement('div', null, 'summary'),
    fallback: fallbackEl,
    act: async () => ({ status: 'accepted' }),
    t: enT,
  }))
  assert.ok(!/[\u4e00-\u9fff]/.test(reminderEnHtml), `EN action card leaked CJK: ${reminderEnHtml}`)

  // Locale keys for dealCommand and actionCard must pass jargon + zero-CJK gates
  const zhDealCmd = (zh as Record<string, unknown>).dealCommand
  const zhActionCard = (zh as Record<string, unknown>).actionCard
  const enDealCmd = (en as Record<string, unknown>).dealCommand
  const enActionCard = (en as Record<string, unknown>).actionCard
  assert.ok(zhDealCmd && zhActionCard && enDealCmd && enActionCard, 'locales must define dealCommand and actionCard namespaces')
  for (const s of [...collectStrings(zhDealCmd), ...collectStrings(zhActionCard)]) {
    for (const banned of BOSS_BANNED_JARGON) {
      assert.ok(!s.includes(banned), `ZH locale leaked banned jargon "${banned}": ${s}`)
    }
  }
  for (const s of [...collectStrings(enDealCmd), ...collectStrings(enActionCard)]) {
    assert.ok(!/[\u4e00-\u9fff]/.test(s), `EN locale leaked CJK: ${s}`)
  }
})
