import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { createSessionFusion, createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { find, hookReact, mount } from '../helpers/client-hooks.ts'

const data: any = { ok: true, ...(await buildHomeSnapshot(fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url)), { asOf: '2026-12-17', demo: true })) }
const ui = createUiPrimitives(hookReact as any)
const { HomeQuickAskBar } = createSessionFusion(hookReact as any, ui, createSessionFusionStore())
const { DealBriefDrawer } = createDealBriefDrawer(hookReact as any, ui, { QuoteSandboxPanel: () => null })
const t = (key: string) => key
let clientDefinition: any
;(globalThis as any).window = { __ModuleLoader__: { load(value: any) { clientDefinition = value } }, innerWidth: 1440, innerHeight: 900 }
await import('../../packages/dsh-deals-butler/src/client/index.ts')
const sourcePlugin = clientDefinition.factory((name: string) => {
  if (name === 'react') return hookReact
  throw new Error(name)
})
function deferred() {
  let resolve!: (value: any) => void
  let reject!: (error: Error) => void
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
function make(kind: 'home' | 'drawer', launch: () => Promise<any>) {
  const deal = data.dealBoard.deals[0]
  const props: any = kind === 'home' ? { t, data, onLaunchPrompt: launch } : {
    t, data, deal, allDeals: data.dealBoard.deals, qualifyOverrides: {}, onToggleQualify() {}, onSelectDeal() {}, onClose() {}, onOpenEvidence() {}, onLaunchPrompt: launch,
  }
  const root = mount(kind === 'home' ? HomeQuickAskBar : DealBriefDrawer, props)
  const input = () => find(root.element, (el: any) => el?.type === 'input' && (kind === 'home' || el.props.placeholder === 'v8.inlineAskPlaceholder'))
  const edit = (value: string) => root.act(() => input().props.onChange({ target: { value } }))
  const send = () => root.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
  return { root, input, edit, send, props }
}
async function settle() { await new Promise<void>((resolve) => setImmediate(resolve)) }

for (const kind of ['home', 'drawer'] as const) {
  test(`${kind}: failed and rejected launches preserve the submitted draft`, async () => {
    for (const outcome of ['failed', 'reject'] as const) {
      const pending = deferred()
      const view = make(kind, () => pending.promise)
      try {
        view.edit('原始问题')
        view.send()
        assert.equal(view.input().props.value, '原始问题', 'pending must retain draft')
        if (outcome === 'failed') pending.resolve({ ok: false })
        else pending.reject(new Error('offline'))
        await settle()
        assert.equal(view.input().props.value, '原始问题', outcome)
      } finally { view.root.unmount() }
    }
  })
  test(`${kind}: success clears only the submitted unchanged draft`, async () => {
    for (const changed of [false, true]) {
      const pending = deferred()
      const view = make(kind, () => pending.promise)
      try {
        view.edit('原始问题')
        view.send()
        if (changed) view.edit('在途新问题')
        pending.resolve({ ok: true })
        await settle()
        assert.equal(view.input().props.value, changed ? '在途新问题' : '')
      } finally { view.root.unmount() }
    }
  })
  test(`${kind}: repeated submit while pending starts only one launch`, async () => {
    const pending = deferred()
    let calls = 0
    const view = make(kind, () => { calls++; return pending.promise })
    try {
      view.edit('原始问题')
      view.send()
      view.edit('在途新问题')
      view.send()
      assert.equal(calls, 1)
      pending.resolve({ ok: true })
      await settle()
      assert.equal(view.input().props.value, '在途新问题')
    } finally { view.root.unmount() }
  })
  test(`${kind}: edit then restore the same text is still a new draft`, async () => {
    const pending = deferred()
    const view = make(kind, () => pending.promise)
    try {
      view.edit('原始问题')
      view.send()
      view.edit('中间编辑')
      view.edit('原始问题')
      pending.resolve({ ok: true })
      await settle()
      assert.equal(view.input().props.value, '原始问题')
    } finally { view.root.unmount() }
  })
  test(`${kind}: a failed launch releases the transaction for retry`, async () => {
    const first = deferred()
    const second = deferred()
    let calls = 0
    const view = make(kind, () => (++calls === 1 ? first.promise : second.promise))
    try {
      view.edit('原始问题')
      view.send()
      first.resolve({ ok: false })
      await settle()
      view.send()
      assert.equal(calls, 2)
      second.resolve({ ok: true })
      await settle()
      assert.equal(view.input().props.value, '')
    } finally { view.root.unmount() }
  })
}

test('drawer: old deal completion never clears the new deal draft', async () => {
  const pending = deferred()
  const view = make('drawer', () => pending.promise)
  try {
    view.edit('旧单问题')
    view.send()
    view.root.setProps({ ...view.props, deal: data.dealBoard.deals[1] })
    view.edit('新单问题')
    pending.resolve({ ok: true })
    await settle()
    assert.equal(view.input().props.value, '新单问题')
  } finally { view.root.unmount() }
})

test('home: controlled draft remains editable while pending and survives success', async () => {
  const pending = deferred()
  let draft = ''
  let root: ReturnType<typeof mount>
  const props: any = { t, data, onLaunchPrompt: () => pending.promise, draft, onDraftChange: (value: string) => {
    draft = value
    root.setProps({ ...root.props, draft })
  } }
  root = mount(HomeQuickAskBar, props)
  const input = () => find(root.element, (el: any) => el?.type === 'input')
  try {
    root.act(() => input().props.onChange({ target: { value: '原始问题' } }))
    root.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    assert.equal(draft, '原始问题')
    root.act(() => input().props.onChange({ target: { value: '新问题' } }))
    pending.resolve({ ok: true })
    await settle()
    assert.equal(draft, '新问题')
  } finally { root.unmount() }
})

test('home: unmounted submission cannot clear a retained controlled draft', async () => {
  const pending = deferred()
  let draft = '原始问题'
  const root = mount(HomeQuickAskBar, { t, data, draft, onDraftChange: (value: string) => { draft = value }, onLaunchPrompt: () => pending.promise })
  const input = find(root.element, (el: any) => el?.type === 'input')
  root.act(() => input.props.onKeyDown({ key: 'Enter', preventDefault() {} }))
  root.unmount()
  pending.resolve({ ok: true })
  await settle()
  assert.equal(draft, '原始问题')
})

test('HomeView keeps one quick-ask transaction across studio navigation', async () => {
  const pending = deferred()
  let calls = 0
  const home = mount(sourcePlugin.components.HomeView, { t, data, error: null, loading: false, onRefresh() {}, onLaunchPrompt: () => { calls++; return pending.promise } })
  const quickElement = () => find(home.element, (el: any) => typeof el?.type === 'function' && el.type.name === 'HomeQuickAskBar')
  let quick = mount(quickElement().type, quickElement().props)
  const input = () => find(quick.element, (el: any) => el?.type === 'input')
  try {
    quick.act(() => input().props.onChange({ target: { value: '首页在途问题' } }))
    quick.setProps(quickElement().props)
    quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    const studioButton = find(home.element, (el: any) => el?.props?.['data-testid'] === 'v8-open-studio-btn')
    home.act(() => studioButton.props.onClick())
    quick.unmount()
    assert.equal(quickElement(), null)
    const back = find(home.element, (el: any) => el?.type === 'button' && el.props.children === '← title')
    home.act(() => back.props.onClick())
    quick = mount(quickElement().type, quickElement().props)
    assert.equal(input().props.value, '首页在途问题')
    quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    assert.equal(calls, 1, 'returning to the home view must not launch again while the first submission is pending')
    pending.resolve({ ok: false })
    await settle()
    quick.setProps(quickElement().props)
    assert.equal(input().props.value, '首页在途问题')
  } finally { quick.unmount(); home.unmount() }
})

test('HomeView settles quick-ask success while the bar is unmounted', async () => {
  const pending = deferred()
  const home = mount(sourcePlugin.components.HomeView, { t, data, error: null, loading: false, onRefresh() {}, onLaunchPrompt: () => pending.promise })
  const quickElement = () => find(home.element, (el: any) => typeof el?.type === 'function' && el.type.name === 'HomeQuickAskBar')
  let quick = mount(quickElement().type, quickElement().props)
  const input = () => find(quick.element, (el: any) => el?.type === 'input')
  try {
    quick.act(() => input().props.onChange({ target: { value: '首页在途问题' } }))
    quick.setProps(quickElement().props)
    quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    home.act(() => find(home.element, (el: any) => el?.props?.['data-testid'] === 'v8-open-studio-btn').props.onClick())
    quick.unmount()
    pending.resolve({ ok: true })
    await settle()
    home.act(() => find(home.element, (el: any) => el?.type === 'button' && el.props.children === '← title').props.onClick())
    quick = mount(quickElement().type, quickElement().props)
    assert.equal(input().props.value, '', 'the submitted draft must clear after success even when the bar was absent')
  } finally { quick.unmount(); home.unmount() }
})

test('HomeView isolates quick-ask transactions across data directories', async () => {
  const pending = deferred()
  const props: any = { t, data: { ...data, workspaceBinding: { dataDir: 'workspace-a' } }, error: null, loading: false, onRefresh() {}, onLaunchPrompt: () => pending.promise }
  const home = mount(sourcePlugin.components.HomeView, props)
  const quickElement = () => find(home.element, (el: any) => typeof el?.type === 'function' && el.type.name === 'HomeQuickAskBar')
  const quick = mount(quickElement().type, quickElement().props)
  const input = () => find(quick.element, (el: any) => el?.type === 'input')
  try {
    quick.act(() => input().props.onChange({ target: { value: '甲的问题' } }))
    quick.setProps(quickElement().props)
    quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    home.setProps({ ...props, data: { ...data, workspaceBinding: { dataDir: 'workspace-b' } } })
    quick.setProps(quickElement().props)
    assert.equal(input().props.value, '')
    quick.act(() => input().props.onChange({ target: { value: '乙的问题' } }))
    quick.setProps(quickElement().props)
    pending.resolve({ ok: true })
    await settle()
    quick.setProps(quickElement().props)
    assert.equal(input().props.value, '乙的问题')
  } finally { quick.unmount(); home.unmount() }
})

for (const departure of ['switch', 'close'] as const) {
  for (const outcome of ['failed', 'reject'] as const) {
    test(`home drawer: ${departure} then ${outcome} retains original deal draft on return`, async () => {
      const pending = deferred()
      const home = mount(sourcePlugin.components.HomeView, { t, data, error: null, loading: false, onRefresh() {}, onLaunchPrompt: () => pending.promise })
      const board = () => find(home.element, (el: any) => typeof el?.type === 'function' && el.type.name === 'DealBoardHome')
      const drawerElement = () => find(home.element, (el: any) => el?.type === sourcePlugin.components.DealBriefDrawer)
      const first = data.dealBoard.deals[0].id
      const second = data.dealBoard.deals[1].id
      home.act(() => board().props.onSelectDeal(first))
      let drawer = mount(drawerElement().type, drawerElement().props)
      const input = () => find(drawer.element, (el: any) => el?.type === 'input' && el.props.placeholder === 'v8.inlineAskPlaceholder')
      try {
        drawer.act(() => input().props.onChange({ target: { value: '旧单在途问题' } }))
        drawer.setProps(drawerElement().props)
        drawer.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
        if (departure === 'switch') {
          home.act(() => drawerElement().props.onSelectDeal(second))
          drawer.setProps(drawerElement().props)
        } else {
          home.act(() => drawerElement().props.onClose())
          drawer.unmount()
        }
        if (outcome === 'failed') pending.resolve({ ok: false })
        else pending.reject(new Error('offline'))
        await settle()
        home.act(() => board().props.onSelectDeal(first))
        if (departure === 'switch') drawer.setProps(drawerElement().props)
        else drawer = mount(drawerElement().type, drawerElement().props)
        assert.equal(input().props.value, '旧单在途问题')
      } finally { drawer.unmount(); home.unmount() }
    })
  }
  test(`home drawer: ${departure} preserves in-flight ownership and later edits on success`, async () => {
    const pending = deferred()
    let calls = 0
    const home = mount(sourcePlugin.components.HomeView, { t, data, error: null, loading: false, onRefresh() {}, onLaunchPrompt: () => { calls++; return pending.promise } })
    const board = () => find(home.element, (el: any) => typeof el?.type === 'function' && el.type.name === 'DealBoardHome')
    const drawerElement = () => find(home.element, (el: any) => el?.type === sourcePlugin.components.DealBriefDrawer)
    const first = data.dealBoard.deals[0].id
    home.act(() => board().props.onSelectDeal(first))
    let drawer = mount(drawerElement().type, drawerElement().props)
    const input = () => find(drawer.element, (el: any) => el?.type === 'input' && el.props.placeholder === 'v8.inlineAskPlaceholder')
    try {
      drawer.act(() => input().props.onChange({ target: { value: '旧单在途问题' } }))
      drawer.setProps(drawerElement().props)
      drawer.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
      if (departure === 'switch') {
        home.act(() => drawerElement().props.onSelectDeal(data.dealBoard.deals[1].id))
        drawer.setProps(drawerElement().props)
      } else {
        home.act(() => drawerElement().props.onClose())
        drawer.unmount()
      }
      home.act(() => board().props.onSelectDeal(first))
      if (departure === 'switch') drawer.setProps(drawerElement().props)
      else drawer = mount(drawerElement().type, drawerElement().props)
      assert.equal(input().props.value, '旧单在途问题')
      drawer.act(() => input().props.onChange({ target: { value: '更新后的问题' } }))
      drawer.setProps(drawerElement().props)
      drawer.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
      assert.equal(calls, 1, 'reopening must not allow a second in-flight submit')
      pending.resolve({ ok: true })
      await settle()
      drawer.setProps(drawerElement().props)
      assert.equal(input().props.value, '更新后的问题')
    } finally { drawer.unmount(); home.unmount() }
  })
}

for (const kind of ['home', 'drawer'] as const) test(`real Home launch routes ${kind} anchored question to a parked draft without claiming it was sent`, async () => {
  const plugin = clientDefinition.factory((name: string) => { if (name === 'react') return hookReact; throw new Error(name) })
  const regs: any[] = []
  const ctx: any = {
    effect() {}, get() { return undefined }, inject() {},
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject(_name: string, fn: () => unknown) { return fn() }, register(opts: any, component: any) { regs.push({ opts, component }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel() {} },
  }
  plugin.apply(ctx)
  plugin.fusionStore.setSnapshotData(data)
  const anchorId = data.quotes.quotes[0].quoteId
  const session: any = { id: 'existing', blank: false, running: false, projectionValues: { agentPreset: 'deals', dealsMatter: { anchorId, hasTurns: true } } }
  const main = regs.find((r) => r.opts.name === 'main' && r.opts.key === 'deals')
  const oldFetch = globalThis.fetch
  globalThis.fetch = (() => new Promise(() => {})) as typeof fetch
  const home = mount(main.component, { t, useSessions: (sel: any) => sel({ ids: ['existing'], byId: { existing: session } }), useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }) })
  const deal = data.dealBoard.deals.find((item: any) => item.quoteId === anchorId)
  assert.ok(deal)
  const quick = kind === 'home'
    ? mount(HomeQuickAskBar, { t, data, onLaunchPrompt: home.element.props.onLaunchPrompt })
    : mount(sourcePlugin.components.DealBriefDrawer, { t, data, deal, allDeals: data.dealBoard.deals, qualifyOverrides: {}, onToggleQualify() {}, onSelectDeal() {}, onClose() {}, onOpenEvidence() {}, onLaunchPrompt: home.element.props.onLaunchPrompt })
  const input = () => find(quick.element, (el: any) => el?.type === 'input' && (kind === 'home' || el.props.placeholder === 'v8.inlineAskPlaceholder'))
  try {
    quick.act(() => input().props.onChange({ target: { value: `${anchorId} 请再核算` } }))
    quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
    await settle()
    const state = plugin.fusionStore.getSnapshot()
    assert.ok(state.routerPrompt?.autoParkedDraftId)
    assert.equal(state.drafts.length, 1)
    assert.equal(input().props.value, '', 'the ownership transfer to a parked draft must consume the submitted input')
    const modal = mount(plugin.components.SmartRouterModal, { t, onLaunchPrompt: home.element.props.onLaunchPrompt })
    try {
      const cancel = find(modal.element, (el: any) => el?.type === 'button' && el.props.children === 'fusionRouterCancel')
      modal.act(() => cancel.props.onClick())
      assert.equal(plugin.fusionStore.getSnapshot().routerPrompt, null)
      assert.equal(plugin.fusionStore.getSnapshot().drafts[0].text, `${anchorId} 请再核算`)
      quick.act(() => input().props.onKeyDown({ key: 'Enter', preventDefault() {} }))
      await settle()
      assert.equal(plugin.fusionStore.getSnapshot().drafts.length, 1, 'cancel and empty retry must not park a duplicate')
    } finally { modal.unmount() }
    assert.equal(plugin.fusionStore.getSnapshot().pendingSeedPrompts.existing, undefined, 'routing must not claim to send or seed a session')
  } finally { quick.unmount(); home.unmount(); globalThis.fetch = oldFetch }
})
