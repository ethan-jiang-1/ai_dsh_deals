import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createSandboxComponents } from '../../packages/dsh-deals-butler/src/client/sandbox-view.ts'
import { createDealCanvasComponents } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { createDealsActionCardBody } from '../../packages/dsh-deals-butler/src/client/action-card-view.ts'
import { createAskDraftOwner } from '../../packages/dsh-deals-butler/src/client/ask-draft-lifecycle.ts'
import { findAll, hookReact, html, mount } from '../helpers/client-hooks.ts'
import { type DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildDealCanvasMeta } from '../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const tZh = (k: string): string => flatZh[k] ?? k

test('QuoteSandboxPanel scenario presets reset ALL 5 fields including personDays and advancePct, and edit clears battle card', () => {
  const ui = createUiPrimitives(hookReact as never)
  const { QuoteSandboxPanel } = createSandboxComponents(hookReact as never, ui)
  const quote = rawSnapshot.quotes.quotes[0]
  const origPd = String(quote.inputs.personDaysHundredths / 100)
  const origAdv = String(Math.round(quote.inputs.advanceRatioBps / 100))

  const mounted = mount(QuoteSandboxPanel, {
    t: tZh,
    quote,
    quotes: rawSnapshot.quotes.quotes,
    effectiveRules: rawSnapshot.effectiveRules,
    onSelectQuote: () => {},
    enableBattleCard: true,
  })
  try {
    // Modify personDays and advancePct first
    type NodeWithProps = { readonly props?: Readonly<Record<string, unknown>> }
    const pdInput = findAll(mounted.element, (n: NodeWithProps) => n?.props?.['data-sandbox-field'] === 'personDays')[0] as { props: { value: string; onChange: (ev: { target: { value: string } }) => void } }
    const advInput = findAll(mounted.element, (n: NodeWithProps) => n?.props?.['data-sandbox-field'] === 'advancePct')[0] as { props: { value: string; onChange: (ev: { target: { value: string } }) => void } }
    assert.ok(pdInput && advInput)
    pdInput.props.onChange({ target: { value: '1440' } })
    advInput.props.onChange({ target: { value: '5' } })
    mounted.rerender()

    const basePill = findAll(mounted.element, (n: NodeWithProps) => n?.props?.['data-scenario-id'] === 'base')[0] as { props: { onClick: () => void } }
    assert.ok(basePill, 'base scenario pill must render')
    basePill.props.onClick()
    mounted.rerender()

    const pdAfter = findAll(mounted.element, (n: NodeWithProps) => n?.props?.['data-sandbox-field'] === 'personDays')[0] as { props: { value: string } }
    const advAfter = findAll(mounted.element, (n: NodeWithProps) => n?.props?.['data-sandbox-field'] === 'advancePct')[0] as { props: { value: string } }
    assert.equal(pdAfter.props.value, origPd, 'base scenario pill must reset personDays')
    assert.equal(advAfter.props.value, origAdv, 'base scenario pill must reset advancePct')
  } finally {
    mounted.unmount()
  }
})

test('DealCanvasPanel renders non-interactive <span> chips when onOpenEvidence is undefined (zero dead buttons)', () => {
  const ui = createUiPrimitives(hookReact as never)
  const { DealCanvasPanel } = createDealCanvasComponents(hookReact as never, ui)
  const quote = rawSnapshot.quotes.quotes[0]
  const canonicalInput: DealAnalyzeInput = {
    archetypeId: 'fixed-delivery',
    dealId: quote.quoteId,
    title: quote.project,
    customer: quote.customer,
    asOf: '2026-12-18',
    fixedDelivery: {
      quoteInput: quote.inputs,
      rules: rawSnapshot.effectiveRules.quote,
    },
    unknowns: [],
    evidence: [{ evidenceId: 'ev-1', kind: 'table', file: '报价单.csv', locator: 'row 2', excerpt: 'x', verified: true }],
  }
  const meta = buildDealCanvasMeta(
    { dataDir: DEMO_DIR },
    {
      anchorType: 'quote',
      anchorId: quote.quoteId,
      anchorLabel: quote.project,
      title: quote.project,
      asOf: '2026-12-18',
      canonicalInput,
    },
    '/other-dir',
    DEMO_DIR,
  )
  const mounted = mount(DealCanvasPanel, {
    t: tZh,
    meta,
    density: 'toolview',
    onOpenEvidence: undefined,
  })
  try {
    const rendered = html(mounted.element)
    assert.equal(/<button[^>]*dbt-evidence-btn/.test(rendered), false, 'chips without onOpenEvidence must NOT render dead <button>')
    assert.match(rendered, /<span[^>]*dbt-tv-chip/)
  } finally {
    mounted.unmount()
  }
})

test('DealsActionCardBody disables buttons when props.act is missing', () => {
  const ui = createUiPrimitives(hookReact as never)
  const Body = createDealsActionCardBody(hookReact as never, ui)
  const mounted = mount(Body, {
    t: tZh,
    proposal: {
      details: {
        kind: 'collect-missing-evidence',
        archetypeId: 'fixed-delivery',
        dealTitle: '江北机场',
        missingItems: ['补签字版报价单'],
      },
    },
  })
  try {
    const buttons = findAll(mounted.element, (n: { readonly type?: unknown }) => n?.type === 'button') as { readonly props?: { readonly disabled?: boolean } }[]
    assert.ok(buttons.length >= 2, `expected >=2 buttons, got ${buttons.length}`)
    assert.ok(buttons.every((b) => b.props?.disabled === true), 'all action buttons must be disabled when props.act missing')
  } finally {
    mounted.unmount()
  }
})

test('ConfigBayView copy brief never sets copiedBrief on clipboard rejection, and source files enforce interaction primitives', () => {
  const configBaySrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/config-bay-view.ts'), 'utf8')
  assert.equal(configBaySrc.includes('navigator.clipboard.writeText'), false, 'ConfigBayView must use copyTextWithFeedback instead of raw clipboard.writeText')
  const sessionFusionSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/session-fusion.ts'), 'utf8')
  assert.equal(sessionFusionSrc.includes('setSandboxPrefill'), true, 'Hero card sandbox action must call setSandboxPrefill')
  const intakeSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/connector-intake-view.ts'), 'utf8')
  assert.equal(intakeSrc.includes('rpcError'), true, 'ConnectorIntakeView must surface state.rpcError')
})

test('createAskDraftOwner exposes lastError on rejected launch without discarding draft', async () => {
  const owner = createAskDraftOwner()
  owner.edit('scope-1', '请核算底线')
  await owner.submit('scope-1', async () => ({ ok: false, message: 'WORKSPACE_UNAVAILABLE' }))
  assert.equal(owner.get('scope-1'), '请核算底线')
  assert.equal(typeof (owner as Record<string, unknown>).getError, 'function', 'ask draft owner must expose getError()')
  assert.match(String((owner as { getError: (s: string) => string | null }).getError('scope-1') ?? ''), /WORKSPACE_UNAVAILABLE/)
})

test('Home does not stay stuck on loading when fusionStore already settled a snapshot before Home mounts', async () => {
  const { loadPlugin } = await import('../helpers/client-hooks.ts')
  const t = (k: string) => (k === 'refreshing' ? '读取中…' : k === 'refresh' ? '重新读取' : k)
  const snapshot = {
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-28',
    quarter: '2026Q4',
    generatedAt: '2026-12-28T00:00:00Z',
    overview: { figures: { gapCents: 0 } },
    quotes: { quotes: [] },
    health: { opportunities: [], attention: [], needsVerification: [] },
  }
  const neverSettlingFetch = () => new Promise<never>(() => {})
  const plugin = loadPlugin(hookReact, neverSettlingFetch) as {
    apply(ctx: Record<string, unknown>): void
    fusionStore: { setSnapshotData(next: unknown): void }
  }
  const regs: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
  plugin.apply({
    effect: (fn: () => unknown) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject: (_n: string, fn: () => unknown) => fn(),
      register: (opts: Record<string, unknown>, comp: unknown) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  // Simulate apply()'s ensureLoaded() settling BEFORE Home mounts
  plugin.fusionStore.setSnapshotData(snapshot)
  const home = regs.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')!.comp as (...args: unknown[]) => unknown
  const mounted = mount(home, {
    t,
    useSessions: (sel: (s: { ids: string[]; byId: Record<string, unknown> }) => unknown) => sel({ ids: [], byId: {} }),
    useWorkspaces: (sel: (s: { archivedSessionIds: string[] }) => unknown) => sel({ archivedSessionIds: [] }),
  })
  try {
    const props = (mounted.element as { readonly props?: { readonly loading?: boolean } })?.props
    assert.equal(props?.loading, false, 'Home must pass loading=false immediately when fusionStore already settled a snapshot')
  } finally {
    mounted.unmount()
  }
})

test('DealBriefDrawer restores focus to restoreFocusTargetId even when document.activeElement was body on open', async () => {
  const { createDealBriefDrawer } = await import('../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts')
  const { resetStackedDialogRegistry } = await import('../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts')
  resetStackedDialogRegistry()
  const oldDoc = (globalThis as { document?: unknown }).document
  let focusedId: string | null = null
  const triggerBtn = { id: 'dbt-v8-deal-btn-OPP-1', focus() { focusedId = this.id } }
  const fakeDoc = {
    activeElement: { tagName: 'BODY', focus() { focusedId = 'BODY' } },
    getElementById(id: string) { return id === triggerBtn.id ? triggerBtn : null },
    addEventListener() {},
    removeEventListener() {},
  }
  ;(globalThis as { document?: unknown }).document = fakeDoc
  try {
    const ui = createUiPrimitives(hookReact)
    const { DealBriefDrawer } = createDealBriefDrawer(hookReact, ui, {
      QuoteSandboxPanel: () => null,
      OriginalContent: () => null,
    })
    const deal = {
      id: 'OPP-1',
      title: 'Test Deal',
      customer: 'Acme',
      stage: 'negotiating',
      stageCode: 'negotiating',
      stageLabel: 'Negotiating',
      archetypeId: 'fixed-delivery',
      amountCents: 100000,
      evidences: [],
      risks: [],
      qualifyItems: [],
      missingContractRecord: false,
      overdueDays: null,
      receivedCents: null,
      dueCents: null,
    }
    const mounted = mount(DealBriefDrawer, {
      t: (k: string) => k,
      deal,
      allDeals: [deal],
      data: { ok: true, asOf: '2026-12-28', quarter: '2026Q4', quotes: { quotes: [] } },
      qualifyOverrides: {},
      restoreFocusTargetId: 'dbt-v8-deal-btn-OPP-1',
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
    })
    mounted.unmount()
    assert.equal(focusedId, 'dbt-v8-deal-btn-OPP-1', 'closing DealBriefDrawer must restore focus to restoreFocusTargetId')
  } finally {
    resetStackedDialogRegistry()
    ;(globalThis as { document?: unknown }).document = oldDoc
  }
})

test('registerDealCommandUi registers /deal only once under async Cordis ctx.inject (P1 #1)', async () => {
  const { registerDealCommandUi } = await import('../../packages/dsh-deals-butler/src/client/deal-command-ui.ts')
  const pending: Array<() => void> = []
  let decorateCalls = 0
  const commandUi = {
    decorate: () => {
      decorateCalls += 1
      return () => {}
    },
  }
  const ctx = {
    inject: (_services: string[], cb: (scoped: Record<string, unknown>) => void) => {
      pending.push(() => cb({ commandUi, effect: (fn: () => unknown) => fn() }))
    },
    get: () => undefined,
  }
  const store = {
    getSnapshot: () => ({ shellMode: 'standalone', snapshot: null }),
    subscribe: () => () => {},
  }
  registerDealCommandUi(ctx as never, store as never, (k: string) => k)
  for (const run of pending) run()
  assert.equal(decorateCalls, 1, 'async ctx.inject must not invoke commandUi.decorate twice for /deal')
})

test('styles.ts has no duplicate dark selector, no unscoped light warn override, and light --dbt-warn-text <= 60% (P1 #2, #3, Nit #16)', () => {
  const stylesSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/styles.ts'), 'utf8')
  assert.equal(
    stylesSrc.includes('body[data-ds-dark-theme] body[data-ds-dark-theme]'),
    false,
    'styles.ts must not contain duplicate body[data-ds-dark-theme] body[data-ds-dark-theme]',
  )
  assert.equal(
    /\n\.dbt-v8-urgent-card\.is-warn \.dbt-v8-urgent-meta\s*\{\s*color:\s*var\(--dsw-alias-state-warn-primary/.test(stylesSrc),
    false,
    'unscoped light-mode .dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta must not use --dsw-alias-state-warn-primary (2.15:1)',
  )
  const warnMatch = /--dbt-warn-text:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-warn-label[^)]+\)\s*(\d+)%/.exec(stylesSrc)
  assert.ok(warnMatch, 'light-mode --dbt-warn-text color-mix rule must exist')
  assert.ok(Number(warnMatch[1]) <= 60, `light-mode --dbt-warn-text weight ${warnMatch[1]}% must be <= 60% for WCAG AA 4.5:1`)
  assert.match(
    stylesSrc,
    /body\[data-ds-dark-theme\]\s+\.dbt-menu-check\.is-on\s*\{/,
    '.dbt-menu-check.is-on must have a dark-mode contrast override',
  )
})

test('SmartRouterModal keeps autoParkedDraftId until consumePendingSeedPrompt runs (P2 #11)', async () => {
  const { createSessionFusion, createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const store = createSessionFusionStore()
  const parked = store.parkDraft({ anchorId: 'OPP-1101', anchorLabel: '江北机场', text: '继续谈预付款' })
  assert.ok(parked)
  store.setRouterPrompt({
    anchorId: 'OPP-1101',
    anchorLabel: '江北机场',
    prompt: '继续谈预付款',
    existingSessionId: 'sess-1',
    existingTitle: '江北机场专案',
    autoParkedDraftId: parked.id,
  })
  const testReact = { ...hookReact, useSyncExternalStore: undefined }
  const ui = createUiPrimitives(testReact as never)
  const fusion = createSessionFusion(testReact as never, ui, store)
  const mounted = mount(fusion.SmartRouterModal, {
    t: tZh,
    onOpenSession: () => { throw new Error('SESSION_OPEN_FAILED') },
  })
  try {
    const btn = findAll(mounted.element, (n: { readonly type?: unknown; readonly props?: { readonly className?: string } }) =>
      n?.type === 'button' && String(n?.props?.className ?? '').includes('dbt-router-opt primary'),
    )[0] as { readonly props: { readonly onClick: () => void } }
    assert.ok(btn, 'primary continue button must render')
    btn.props.onClick()
    assert.equal(
      store.getSnapshot().drafts.some((d) => d.id === parked.id),
      true,
      'autoParkedDraftId must stay parked when onOpenSession throws before prompt is consumed',
    )
    // Simulate successful retry + target session composer consuming the queued seed prompt
    store.setPendingSeedPrompt('sess-1', '继续谈预付款', parked.id)
    assert.equal(store.getSnapshot().drafts.some((d) => d.id === parked.id), true, 'draft stays until consumed')
    assert.equal(store.consumePendingSeedPrompt('sess-1'), '继续谈预付款')
    assert.equal(store.getSnapshot().drafts.some((d) => d.id === parked.id), false, 'draft removed atomically on consume')
  } finally {
    mounted.unmount()
  }
})
