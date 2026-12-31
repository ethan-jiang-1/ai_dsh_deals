import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, formatRawCentsCell, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import { createDealBoardViews } from '../../packages/dsh-deals-butler/src/client/deal-board-view.ts'
import * as interactionPrimitives from '../../packages/dsh-deals-butler/src/client/interaction-primitives.ts'
import {
  focusInitialInsideDialog,
  handleEscapeDismissibleKeyDown,
  handleStackedDialogKeyDown,
  registerEscapeDismissible,
  registerStackedDialog,
  resetStackedDialogRegistry,
} from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (key: string): string => flatZh[key] ?? key
const tEn = (key: string): string => flatEn[key] ?? key

test('FIX-01: sun-shaped settings icon path and redundant dockConfigGear key are removed', () => {
  const ui = createUiPrimitives(React as never)
  const settingsSvg = renderToStaticMarkup(React.createElement(ui.Icon as React.ComponentType<{ name: string; size?: number }>, { name: 'settings', size: 13 }))
  assert.equal(/<path|<circle|<rect/.test(settingsSvg), false, 'sun-shaped settings icon must be removed')
  assert.equal(Object.hasOwn(zh, 'dockConfigGear'), false, 'zh.dockConfigGear must be removed')
  assert.equal(Object.hasOwn(en, 'dockConfigGear'), false, 'en.dockConfigGear must be removed')
})

test('FIX-02: Icon("check") renders a visible SVG path instead of an empty svg', () => {
  const ui = createUiPrimitives(React as never)
  const checkSvg = renderToStaticMarkup(React.createElement(ui.Icon as React.ComponentType<{ name: string; size?: number }>, { name: 'check', size: 13 }))
  assert.match(checkSvg, /<path\b/, 'Icon("check") must render a non-empty SVG checkmark path')
})

test('FIX-03: PortalTooltip primitive exists and tooltip CSS defines light/dark high-contrast tokens', () => {
  const maybeFactory = (interactionPrimitives as Record<string, unknown>).createPortalTooltip
  assert.equal(typeof maybeFactory, 'function', 'interaction-primitives must export createPortalTooltip')
  assert.match(SHELL_CSS, /\.dbt-portal-tooltip\s*\{/, 'SHELL_CSS must style .dbt-portal-tooltip')
  assert.match(SHELL_CSS, /body\[data-ds-dark-theme\]\s+\.dbt-portal-tooltip/, 'SHELL_CSS must style dark .dbt-portal-tooltip')
})

test('FIX-04: .dbt-input-popover does not collide with fixed PortalPopover bottom positioning', () => {
  const rule = /\.dbt-input-popover\s*\{([^}]*)\}/.exec(SHELL_CSS)?.[1] ?? ''
  assert.equal(/position:\s*absolute/.test(rule), false, '.dbt-input-popover must not force position: absolute over fixed PortalPopover')
  assert.equal(/bottom:\s*calc\(/.test(rule), false, '.dbt-input-popover must not force bottom: calc(...) against inline top')
})

test('FIX-06: duplicate .dbt-tag block is consolidated and --dbt-success-text is defined', () => {
  const tagDefs = SHELL_CSS.match(/(?:^|\n)\.dbt-tag\s*\{/g) ?? []
  assert.equal(tagDefs.length, 1, `expected single canonical .dbt-tag definition, found ${tagDefs.length}`)
  assert.match(SHELL_CSS, /--dbt-success-text:/, 'body must define canonical --dbt-success-text')
  const warnRule = /\.dbt-tag\[data-tone="warn"\]\s*\{([^}]*)\}/.exec(SHELL_CSS)?.[1] ?? ''
  assert.match(warnRule, /var\(--dbt-warn-text/, 'warn tag text must use --dbt-warn-text')
})

test('FIX-07/08: honest naming, single-stage copy, no L1/source-file jargon, EN plural naturalization', () => {
  assert.equal(zh.hubTabAdvanced, '高级接入')
  assert.equal(en.hubTabAdvanced, 'Advanced')
  assert.equal(zh.v8.openStudioBtn, '资料与规程')
  assert.equal(zh.fusionBadgeDrifted, '底表变更')
  assert.equal(zh.lagBannerPrefix.includes('L1'), false, 'lag banner must not leak L1 code to boss')
  assert.equal(zh.archHubSubtitle.includes('显性呈现'), false, 'archHubSubtitle must use natural Chinese')
  assert.equal(en.dockTablesUnit.includes('(s)'), false, 'EN tables unit must not use mechanical (s)')
  assert.equal(en.dockDocsUnit.includes('(s)'), false, 'EN docs unit must not use mechanical (s)')
  assert.match(zh.structuredMsg.risk.detail.pipeline.change, /\{fromStage\}/)
  assert.equal(Object.hasOwn(zh.structuredMsg.risk.detail.pipeline, 'sameStage'), true, 'pipeline must have dedicated sameStage template')
  assert.equal(Object.hasOwn(en.structuredMsg.risk.detail.pipeline, 'sameStage'), true, 'EN pipeline must have dedicated sameStage template')
  assert.equal(zh.structuredMsg.risk.detail.pipeline.change.includes('bps'), false, 'boss pipeline detail must not leak bps')
  assert.equal(zh.structuredMsg.risk.detail.pipeline.sameStage.includes('bps'), false, 'boss sameStage detail must not leak bps')
})

test('FIX-11/13/14/15: toolbar single-line, empty CTA anti-stretch, true 3x2 grid, and distinct tax color', () => {
  assert.match(SHELL_CSS, /\.dbt-intake-grid\.is-compact\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/, 'intake grid must be symmetric 3x2 on desktop')
  assert.match(SHELL_CSS, /\.dbt-hub-empty\s*\{[^}]*grid-auto-rows:\s*max-content/, '.dbt-hub-empty must prevent giant stretched square CTA')
  const taxDotRule = /\.dbt-cost-item\.is-tax\s+\.dbt-cost-dot\s*\{([^}]*)\}/.exec(SHELL_CSS)?.[1] ?? ''
  assert.doesNotMatch(taxDotRule, /--dsw-alias-trajectory-accent/, 'tax legend dot must use distinct purple instead of blue trajectory-accent')
  assert.match(taxDotRule, /#7c3aed/i, 'tax legend dot should use accessible purple #7c3aed')
})

test('FIX-09/10: Day 0 coldstart wraps raw CSV error list inside collapsible details', () => {
  const ui = createUiPrimitives(React as never)
  const { Day0ColdStart } = createDealBoardViews(React as never, ui)
  const markup = renderToStaticMarkup(React.createElement(Day0ColdStart as (p: Parameters<typeof Day0ColdStart>[0]) => React.ReactNode, {
    t: tZh,
    standalone: true,
    data: { code: 'DATA_EMPTY', message: '销售/目标.csv (文件不存在); 销售/商机表.csv (文件不存在)' },
  }))
  assert.match(markup, /<details\b/, 'Day0 coldstart must fold raw CSV error text inside <details>')
})

test('FIX-03: DealBoardHome status/action elements expose PortalTooltip attributes', () => {
  const ui = createUiPrimitives(React as never)
  const { DealBoardHome } = createDealBoardViews(React as never, ui)
  const zhHtml = renderToStaticMarkup(React.createElement(DealBoardHome as (p: Parameters<typeof DealBoardHome>[0]) => React.ReactNode, {
    t: tZh,
    board: rawSnapshot.dealBoard,
    snapshotData: rawSnapshot,
    onSelectDeal: () => {},
  }))
  assert.match(zhHtml, /data-dbt-tooltip=/, 'DealBoardHome status/action elements must expose tooltip hints')
})

test('FIX-03/08/09: PortalTooltip handles Escape stopPropagation, child aria-describedby, right placement, and boss copy cleanup', () => {
  assert.equal(formatRawCentsCell('1200000000', '金额', true), '¥12,000,000')
  assert.equal(formatRawCentsCell('1200000050', 'amountCents', true), '¥12,000,000.50')
  assert.equal(formatRawCentsCell('1200000000', '金额', false), null)
  assert.equal(zh.locatorFmt.snapshot.includes('opportunities.'), false, 'zh snapshot locator must use friendly Chinese label')
  assert.equal(en.locatorFmt.snapshot, 'opportunities.{opportunityId}', 'en snapshot locator compatibility guard must stay intact')
  assert.equal(zh.structuredMsg.assumption.overview.highConfidence.includes('bps'), false, 'highConfidence assumption must use percent')
  assert.equal(zh.structuredMsg.assumption.overview.stageProbabilities.includes('bps'), false, 'stageProbabilities assumption must use percent')
  const deskSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/session-desk-view.ts'), 'utf8')
  assert.equal(/🔒|⚖️/.test(deskSrc), false, 'session-desk-view must use SVG Icon instead of raw lock/scale emojis')
  const bridgeSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/session-bridge.ts'), 'utf8')
  assert.equal(bridgeSrc.includes('L1 '), false, 'session-bridge handoff prompts must not leak L1 jargon')

  let state = false
  const listeners = new Map<string, (ev: { key: string; preventDefault?: () => void; stopPropagation?: () => void; stopImmediatePropagation?: () => void }) => void>()
  const prevDoc = (globalThis as { document?: unknown }).document
  const prevWin = (globalThis as { window?: unknown }).window
  const fakeDoc = {
    addEventListener: (type: string, fn: (ev: { key: string; preventDefault?: () => void; stopPropagation?: () => void; stopImmediatePropagation?: () => void }) => void) => { listeners.set(type, fn) },
    removeEventListener: (type: string) => { listeners.delete(type) },
  }
  const fakeWin = { innerWidth: 1440, innerHeight: 900, addEventListener: () => {}, removeEventListener: () => {} }
  Object.defineProperty(globalThis, 'document', { value: fakeDoc, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: fakeWin, configurable: true })
  try {
    const cleanups: Array<() => void> = []
    const miniReact = {
      createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: props ?? {}, children }),
      useState: (init: boolean) => [state, (next: boolean) => { state = next }],
      useRef: (init: unknown) => ({ current: init }),
      useEffect: (fn: () => void | (() => void)) => { const c = fn(); if (typeof c === 'function') cleanups.push(c) },
    }
    const Tooltip = interactionPrimitives.createPortalTooltip(miniReact as never)
    const render = () => Tooltip({ content: '测试提示', placement: 'right', children: miniReact.createElement('button', { type: 'button' }, 'X') }) as {
      props: Record<string, unknown>
      children: Array<{ props?: Record<string, unknown> }>
    }
    const closed = render()
    assert.equal(closed.props['data-dbt-tooltip'], '测试提示')
    assert.equal(closed.children[0]?.props?.['aria-describedby'], undefined)
    ;(closed.props.onFocus as () => void)()
    assert.equal(state, true, 'focus must open tooltip immediately')
    const opened = render()
    assert.equal(opened.props['aria-describedby'], undefined, 'wrapper span must not carry aria-describedby')
    assert.match(String(opened.children[0]?.props?.['aria-describedby'] ?? ''), /^dbt-tip-\d+$/, 'interactive child must receive aria-describedby')
    const keyListener = listeners.get('keydown')
    assert.ok(keyListener, 'open tooltip must register Escape listener')
    let prevented = false
    let stopped = false
    let stoppedImmediate = false
    keyListener({
      key: 'Escape',
      preventDefault: () => { prevented = true },
      stopPropagation: () => { stopped = true },
      stopImmediatePropagation: () => { stoppedImmediate = true },
    })
    assert.equal(state, false, 'Escape must dismiss tooltip')
    assert.equal(prevented && stopped && stoppedImmediate, true, 'Escape on open tooltip must not bubble to enclosing drawer/dialog')
    while (cleanups.length > 0) cleanups.pop()?.()
    let drawerClosed = false
    const drawerHandle = registerStackedDialog({
      id: 'test-drawer',
      getContainer: () => null,
      onEscape: () => { drawerClosed = true },
    })
    ;(opened.props.onFocus as () => void)()
    assert.equal(state, true)
    render()
    let firstPrevented = false
    let firstStopped = false
    let firstStoppedImmediate = false
    const firstResult = handleStackedDialogKeyDown('test-drawer', {
      key: 'Escape',
      preventDefault: () => { firstPrevented = true },
      stopPropagation: () => { firstStopped = true },
      stopImmediatePropagation: () => { firstStoppedImmediate = true },
    })
    assert.equal(firstResult, 'escape', 'dialog Escape takes precedence over a passive tooltip (a focus hint must not eat the first Escape)')
    assert.equal(firstPrevented && firstStopped && firstStoppedImmediate, true, 'dialog Escape is fully consumed')
    assert.equal(state, true, 'tooltip state stays until its anchor unmounts/closes; the Escape belongs to the dialog')
    assert.equal(drawerClosed, true, 'first Escape must invoke drawer onEscape')
    ;(opened.props.onBlur as () => void)()
    assert.equal(state, false, 'blur closes the lingering tooltip after the drawer takes the Escape')
    while (cleanups.length > 0) cleanups.pop()?.()
    drawerHandle.unregister()
    // Programmatic dialog initial focus must NOT auto-open tooltip or intercept the first Escape.
    let autoDrawerClosed = false
    const autoDrawer = registerStackedDialog({
      id: 'auto-focus-drawer',
      getContainer: () => null,
      getInitialFocus: () => ({ focus: () => { (opened.props.onFocus as () => void)() } }),
      onEscape: () => { autoDrawerClosed = true },
    })
    focusInitialInsideDialog({
      id: 'auto-focus-drawer',
      getContainer: () => null,
      getInitialFocus: () => ({ focus: () => { (opened.props.onFocus as () => void)() } }),
      onEscape: () => { autoDrawerClosed = true },
    })
    assert.equal(state, false, 'initial programmatic dialog focus must not auto-open tooltip')
    const directEsc = handleStackedDialogKeyDown('auto-focus-drawer', { key: 'Escape' })
    assert.equal(directEsc, 'escape', 'first Escape must close drawer directly when tooltip did not auto-open')
    assert.equal(autoDrawerClosed, true)
    autoDrawer.unregister()
    // Non-:focus-visible focus must keep tooltip closed; :focus-visible opens immediately.
    ;(opened.props.onFocus as (ev?: { target?: { matches?: (s: string) => boolean } }) => void)({ target: { matches: () => false } })
    assert.equal(state, false, 'non-:focus-visible focus must not open tooltip')
    ;(opened.props.onFocus as (ev?: { target?: { matches?: (s: string) => boolean } }) => void)({ target: { matches: () => true } })
    assert.equal(state, true, ':focus-visible focus must open tooltip immediately')
    ;(opened.props.onBlur as () => void)()
    assert.equal(state, false, 'blur must dismiss tooltip')
    while (cleanups.length > 0) cleanups.pop()?.()
  } finally {
    resetStackedDialogRegistry()
    Object.defineProperty(globalThis, 'document', { value: prevDoc, configurable: true })
    Object.defineProperty(globalThis, 'window', { value: prevWin, configurable: true })
  }
})

test('dialog initial focus dismisses a leftover focus tooltip so the first Escape closes the dialog', () => {
  let dialogClosed = false
  let tooltipClosed = false
  const dialog = registerStackedDialog({
    id: 'focus-dismiss-dialog',
    getContainer: () => null,
    getInitialFocus: () => ({ focus: () => {} }),
    onEscape: () => { dialogClosed = true },
  })
  const tip = registerEscapeDismissible('focus-dismiss-tip', () => { tooltipClosed = true })
  focusInitialInsideDialog({
    id: 'focus-dismiss-dialog',
    getContainer: () => null,
    getInitialFocus: () => ({ focus: () => {} }),
    onEscape: () => { dialogClosed = true },
  })
  assert.equal(tooltipClosed, true, 'dialog initial focus must dismiss an already-open tooltip')
  assert.equal(handleStackedDialogKeyDown('focus-dismiss-dialog', { key: 'Escape' }), 'escape', 'first Escape must reach the dialog after initial focus')
  assert.equal(dialogClosed, true)
  tip.unregister()
  dialog.unregister()
})


test('tooltip Escape listener yields whenever a dialog is on the modal stack (listener-order independent)', () => {
  let dismissed = false
  const tip = registerEscapeDismissible('stack-guard-tip', () => { dismissed = true })
  const dialog = registerStackedDialog({ id: 'stack-guard-dialog', getContainer: () => null, onEscape: () => {} })
  assert.equal(handleEscapeDismissibleKeyDown('stack-guard-tip', { key: 'Escape' }), 'ignored')
  assert.equal(dismissed, false, 'a tooltip listener must not consume Escape while a dialog is open')
  dialog.unregister()
  assert.equal(handleEscapeDismissibleKeyDown('stack-guard-tip', { key: 'Escape' }), 'escape')
  assert.equal(dismissed, true)
  tip.unregister()
})
