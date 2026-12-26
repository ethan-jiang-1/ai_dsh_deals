import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEALS_ACTION_CARD_ACTION,
  DEALS_ACTION_CARD_VERBS,
  dealsActionCardDetailsSchema,
  verbMatchesCardKind,
} from '../../packages/dsh-deals-butler/src/engine/action-card-contract.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_SRC = join(REPO_ROOT, 'deals-workspace', '生意管家')

interface RegisteredCommandLike {
  readonly name: string
  readonly description: string
  readonly input?: { readonly hint?: string }
  readonly handler: (inv: {
    readonly commandId: string
    readonly agent: { readonly session: string }
    readonly rawInput: string
    readonly attachments: readonly unknown[]
    readonly signal: AbortSignal
  }) => Promise<{ readonly kind: 'success' | 'error'; readonly text?: string }> | { readonly kind: 'success' | 'error'; readonly text?: string }
}

interface ActionCardDecisionLike {
  readonly cardId: string
  readonly action: string
  readonly phase: string
  readonly data?: Record<string, unknown>
}

interface RegisteredKindLike {
  readonly action: string
  readonly details: { readonly safeParse: (raw: unknown) => { readonly success: boolean; readonly data?: unknown } }
  readonly verbs: Readonly<Record<string, { readonly global?: true; readonly writes?: true }>>
  readonly statusGuidance?: string
  readonly statusFields?: readonly string[]
  readonly act: (
    agent: { readonly session: string },
    proposal: { readonly cardId: string; readonly turn: number; readonly action: string; readonly title: string; readonly brief: string; readonly details: unknown },
    verb: string,
    payload?: Record<string, unknown>,
  ) => Promise<{ readonly status: string; readonly reason?: string; readonly decision?: ActionCardDecisionLike }>
}

test('deals-tools registers zero-LLM /deal command scoped to deals-tools and reflects Layer 2 workflows', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-cmd-test-'))
  try {
    cpSync(DEMO_SRC, join(workspace, '生意管家'), { recursive: true })
    const registry = createArchetypeRegistry()
    const disposeL2 = registry.register({
      id: 'cmd-l2',
      overrides: {
        'trade-epc': {
          thresholds: { floorNetMarginBps: 935 },
          attachWorkflows: ['wf-cmd-custom'],
        },
      },
      workflows: [
        {
          id: 'wf-cmd-custom',
          title: '伴生回款快检',
          stage: 'post-verdict',
          executor: 'guided-sop',
          summary: '检查账期与返点锁定',
          needsPresetAuth: false,
          readonlyGuarantee: '只读',
          inputContract: '{}',
          outputContract: '{}',
          steps: ['核查客户账期', '确认返点书面条款'],
          applicableArchetypes: ['trade-epc'],
          origin: 'company-config',
        },
      ],
    })

    const commands: RegisteredCommandLike[] = []
    const skillProviders: Array<{ name: string; list: () => Promise<readonly { name: string; source: string; provider: string; resourceBase: { kind: string } }[]> }> = []

    registerTools({
      tools: {
        register() { return () => {} },
        guard() { return () => {} },
      },
      workingDirectory: {
        async ensure() { return workspace },
        get() { return workspace },
      },
      get(key: string) {
        if (key === 'dealsArchetypes') return registry
        return undefined
      },
      inject(services: string[], cb: (scoped: Record<string, unknown>) => void) {
        if (services.length === 1 && services[0] === 'commands') {
          cb({
            commands: {
              register(def: RegisteredCommandLike) {
                commands.push(def)
                return () => {}
              },
            },
            effect(fn: () => unknown) { fn() },
          })
        }
        if (services.length === 1 && services[0] === 'skills') {
          cb({
            skills: {
              registerProvider(create: (control: { signal: AbortSignal; invalidate: () => void }) => {
                name: string
                list: () => Promise<readonly { name: string; source: string; provider: string; resourceBase: { kind: string } }[]>
              }) {
                skillProviders.push(create({ signal: new AbortController().signal, invalidate() {} }))
                return () => {}
              },
            },
            effect(fn: () => unknown) { fn() },
          })
        }
      },
    } as never, {})

    const dealCmd = commands.find((c) => c.name === 'deal')
    assert.ok(dealCmd, 'expected /deal command to be registered')

    const signal = new AbortController().signal
    const listRes = await dealCmd.handler({ commandId: 'c1', agent: { session: 's1' }, rawInput: '', attachments: [], signal })
    assert.equal(listRes.kind, 'success')
    assert.ok(listRes.text?.includes('trade-epc'))
    assert.ok(listRes.text?.includes('wf-cmd-custom'))

    const epcRes = await dealCmd.handler({ commandId: 'c2', agent: { session: 's1' }, rawInput: ' trade-epc', attachments: [], signal })
    assert.equal(epcRes.kind, 'success')
    assert.ok(epcRes.text?.includes('02-trade-epc'))
    assert.ok(epcRes.text?.includes('935'))
    assert.ok(epcRes.text?.includes('wf-cmd-custom'))

    for (const raw of ['01', 'FIXED-DELIVERY', '01-fixed-delivery']) {
      const aliasRes = await dealCmd.handler({ commandId: `alias-${raw}`, agent: { session: 's1' }, rawInput: raw, attachments: [], signal })
      assert.equal(aliasRes.kind, 'success', `BUG-469: /deal must accept the same alias as deals_analyze_deal (${raw})`)
      assert.ok(aliasRes.text?.includes('01-fixed-delivery'), 'alias lookup must render the canonical code/slug row')
    }

    const wfRes = await dealCmd.handler({ commandId: 'c3', agent: { session: 's1' }, rawInput: 'wf:wf-cmd-custom', attachments: [], signal })
    assert.equal(wfRes.kind, 'success')
    assert.ok(wfRes.text?.includes('伴生回款快检'))
    assert.ok(wfRes.text?.includes('核查客户账期'))

    const badRes = await dealCmd.handler({ commandId: 'c4', agent: { session: 's1' }, rawInput: '<script>evil</script>', attachments: [], signal })
    assert.equal(badRes.kind, 'error')
    assert.ok(!badRes.text?.includes('<script>'))

    // Action card skill stays scoped inside deals-tools under its own provider
    const cardProvider = skillProviders.find((p) => p.name === 'deals-action-cards')
    assert.ok(cardProvider, 'expected deals-action-cards skill provider inside deals-tools')
    const cardSkills = await cardProvider.list()
    assert.equal(cardSkills.length, 1)
    assert.equal(cardSkills[0].name, 'deals-review-action-card')
    assert.equal(cardSkills[0].source, 'bundled')
    assert.equal(cardSkills[0].resourceBase.kind, 'opaque')

    disposeL2()
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('dealsActionCardDetailsSchema enforces duck-typed zero-zod validation and rejects polluted/oversized payloads', () => {
  const validEvidence = dealsActionCardDetailsSchema.safeParse({
    kind: 'collect-missing-evidence',
    archetypeId: 'trade-epc',
    dealTitle: '医院设备采购',
    missingItems: ['确认厂商返点书面承诺', '确认质保金账期'],
    ownerHint: '售前与商务',
  })
  assert.equal(validEvidence.success, true)

  const validReminder = dealsActionCardDetailsSchema.safeParse({
    kind: 'confirm-schedule-template',
    archetypeId: 'milestone-mfg',
    workflowId: 'wf-oem-moq-stress',
    scheduleLabel: '每周一复盘 MOQ 风险',
    cadenceSummary: '每周一 09:00',
    rrule: 'FREQ=WEEKLY;BYDAY=MO',
  })
  assert.equal(validReminder.success, true)

  // Reject malformed payloads
  assert.equal(dealsActionCardDetailsSchema.safeParse(null).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse([]).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse({ kind: 'collect-missing-evidence', archetypeId: 'nope', missingItems: ['a'] }).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse({ kind: 'collect-missing-evidence', archetypeId: 'trade-epc', missingItems: [] }).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse({ kind: 'collect-missing-evidence', archetypeId: 'trade-epc', missingItems: ['a'], extra: 1 }).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse(JSON.parse('{"kind":"collect-missing-evidence","archetypeId":"trade-epc","missingItems":["a"],"__proto__":{"polluted":true}}')).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse({
    kind: 'collect-missing-evidence',
    archetypeId: 'trade-epc',
    missingItems: ['x'.repeat(9000)],
  }).success, false)
  assert.equal(dealsActionCardDetailsSchema.safeParse({
    kind: 'confirm-schedule-template',
    archetypeId: 'trade-epc',
    workflowId: 'wf-ok',
    scheduleLabel: '提醒',
    cadenceSummary: '每周一',
    rrule: 'BAD RRULE WITH $(cmd)',
  }).success, false)

  assert.equal(verbMatchesCardKind(DEALS_ACTION_CARD_VERBS.ackChecklist, 'collect-missing-evidence'), true)
  assert.equal(verbMatchesCardKind(DEALS_ACTION_CARD_VERBS.ackChecklist, 'confirm-schedule-template'), false)
  assert.equal(verbMatchesCardKind(DEALS_ACTION_CARD_VERBS.confirmReminder, 'confirm-schedule-template'), true)
})

test('Host apply provides dealsArchetypes and registers read-only deals_review_action kind without writes:true', async () => {
  const provided = new Map<string, unknown>()
  const registeredKinds: RegisteredKindLike[] = []
  const decisions = new Map<string, ActionCardDecisionLike>()

  const fakeActionCards = {
    register(kind: RegisteredKindLike) {
      registeredKinds.push(kind)
      return () => {}
    },
    record(_agent: { readonly session: string }, decision: ActionCardDecisionLike) {
      decisions.set(decision.cardId, decision)
    },
    view(_session: string) {
      return {
        proposals: {},
        decisions: Object.fromEntries(decisions.entries()),
      }
    },
  }

  applyHost({
    webServer: { register: () => () => {} },
    provide(serviceName: string, value: unknown) {
      provided.set(serviceName, value)
    },
    effect(fn: () => unknown) {
      fn()
    },
    inject(services: string[], cb: (ctx: Record<string, unknown>) => void) {
      if (services.length === 1 && services[0] === 'actionCards') {
        cb({
          actionCards: fakeActionCards,
          effect(fn: () => unknown) { fn() },
        })
      }
    },
  } as never, {})

  assert.ok(provided.has('dealsArchetypes'), 'Host must provide dealsArchetypes service')
  const kind = registeredKinds.find((k) => k.action === DEALS_ACTION_CARD_ACTION)
  assert.ok(kind, 'Host must register deals_review_action kind')
  assert.equal(kind.verbs.ack_checklist?.writes, undefined)
  assert.equal(kind.verbs.confirm_reminder?.writes, undefined)

  // Kind-verb mismatch refused
  const mismatch = await kind.act(
    { session: 's1' },
    {
      cardId: 'card-1',
      turn: 1,
      action: DEALS_ACTION_CARD_ACTION,
      title: '补充证据',
      brief: '还缺两项',
      details: {
        kind: 'collect-missing-evidence',
        archetypeId: 'trade-epc',
        missingItems: ['返点承诺函'],
      },
    },
    DEALS_ACTION_CARD_VERBS.confirmReminder,
  )
  assert.equal(mismatch.status, 'refused')

  // Valid ack accepted and recorded
  const okAck = await kind.act(
    { session: 's1' },
    {
      cardId: 'card-1',
      turn: 1,
      action: DEALS_ACTION_CARD_ACTION,
      title: '补充证据',
      brief: '还缺两项',
      details: {
        kind: 'collect-missing-evidence',
        archetypeId: 'trade-epc',
        missingItems: ['返点承诺函'],
      },
    },
    DEALS_ACTION_CARD_VERBS.ackChecklist,
  )
  assert.equal(okAck.status, 'accepted')
  assert.equal(decisions.get('card-1')?.phase, 'acknowledged')

  // Second click settles idempotently
  const settled = await kind.act(
    { session: 's1' },
    {
      cardId: 'card-1',
      turn: 1,
      action: DEALS_ACTION_CARD_ACTION,
      title: '补充证据',
      brief: '还缺两项',
      details: {
        kind: 'collect-missing-evidence',
        archetypeId: 'trade-epc',
        missingItems: ['返点承诺函'],
      },
    },
    DEALS_ACTION_CARD_VERBS.ackChecklist,
  )
  assert.equal(settled.status, 'settled')
  assert.equal(settled.decision?.phase, 'acknowledged')

  // Reminder confirm accepted without calling any schedule writer
  const okRem = await kind.act(
    { session: 's1' },
    {
      cardId: 'card-2',
      turn: 2,
      action: DEALS_ACTION_CARD_ACTION,
      title: '确认提醒模板',
      brief: '每周一复盘',
      details: {
        kind: 'confirm-schedule-template',
        archetypeId: 'milestone-mfg',
        workflowId: 'wf-oem-moq-stress',
        scheduleLabel: '每周一复盘 MOQ',
        cadenceSummary: '每周一 09:00',
      },
    },
    DEALS_ACTION_CARD_VERBS.confirmReminder,
  )
  assert.equal(okRem.status, 'accepted')
  assert.equal(decisions.get('card-2')?.phase, 'confirmed')
})
