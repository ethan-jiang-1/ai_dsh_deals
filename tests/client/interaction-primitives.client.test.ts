import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  focusInitialInsideDialog,
  handleStackedDialogKeyDown,
  registerStackedDialog,
  resetStackedDialogRegistry,
} from '../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PRIMITIVES_PATH = resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/interaction-primitives.ts')

test('interaction-primitives.ts exists and provides real-await clipboard, IME guard, draft preservation, and rightbar navigation helper', async () => {
  assert.equal(existsSync(PRIMITIVES_PATH), true, 'interaction-primitives.ts must exist')
  const prims = await import('../../packages/dsh-deals-butler/src/client/interaction-primitives.ts')
  for (const fnName of [
    'copyTextWithFeedback',
    'isImeEnter',
    'createInstanceIdHook',
    'insertDraftWithFeedback',
    'createRightbarNavigationHelper',
    'createPortalPopover',
    'createRightbarScrollPane',
  ]) {
    assert.equal(typeof (prims as Record<string, unknown>)[fnName], 'function', `missing export ${fnName}`)
  }

  // copyTextWithFeedback awaits real rejection and never lies ok: true
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => { throw new Error('NotAllowedError') },
        },
      },
    })
    const denied = await prims.copyTextWithFeedback('secret-brief')
    assert.equal(denied.ok, false)
    assert.match(String(denied.error ?? ''), /NotAllowedError/)

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => {},
        },
      },
    })
    const ok = await prims.copyTextWithFeedback('secret-brief')
    assert.equal(ok.ok, true)
  } finally {
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav)
    else Reflect.deleteProperty(globalThis, 'navigator')
  }

  // isImeEnter rejects composing Enter & keyCode 229, allows regular Enter
  assert.equal(prims.isImeEnter({ key: 'Enter', isComposing: true }), false)
  assert.equal(prims.isImeEnter({ key: 'Enter', nativeEvent: { isComposing: true } }), false)
  assert.equal(prims.isImeEnter({ key: 'Enter', keyCode: 229 }), false)
  assert.equal(prims.isImeEnter({ key: 'Enter', isComposing: false }), true)
  assert.equal(prims.isImeEnter({ key: 'Escape' }), false)

  // insertDraftWithFeedback never silently overwrites non-empty draft in safe mode
  let storedDraft = 'existing boss draft'
  const conflictRes = prims.insertDraftWithFeedback(
    {
      get: (name: string) => {
        if (name === 'sessions') return { scope: () => ({ id: 'actx' }) }
        if (name === 'conversation') {
          return {
            input: {
              for: () => ({
                getDraft: () => storedDraft,
                setDraft: (next: string) => { storedDraft = next },
              }),
            },
          }
        }
        return undefined
      },
    },
    { setPendingSeedPrompt: () => {} },
    { sessionId: 's-1', text: 'new follow-up', mode: 'safe' },
  )
  assert.equal(conflictRes.status, 'conflict')
  assert.equal(storedDraft, 'existing boss draft', 'safe mode must preserve non-empty existing draft')

  const appendRes = prims.insertDraftWithFeedback(
    {
      get: (name: string) => {
        if (name === 'sessions') return { scope: () => ({ id: 'actx' }) }
        if (name === 'conversation') {
          return {
            input: {
              for: () => ({
                getDraft: () => storedDraft,
                setDraft: (next: string) => { storedDraft = next },
              }),
            },
          }
        }
        return undefined
      },
    },
    { setPendingSeedPrompt: () => {} },
    { sessionId: 's-1', text: 'new follow-up', mode: 'append' },
  )
  assert.equal(appendRes.status, 'appended')
  assert.equal(storedDraft.includes('existing boss draft') && storedDraft.includes('new follow-up'), true)
})

test('dialog-focus-trap includes <summary> and skips descendants inside closed <details> or [hidden]', () => {
  resetStackedDialogRegistry()
  const focused: string[] = []
  const closedDetails = { tagName: 'DETAILS', hasAttribute: (a: string) => a === 'open' ? false : false }
  const summaryInClosed = {
    tagName: 'SUMMARY',
    disabled: false,
    tabIndex: 0,
    parentElement: closedDetails,
    getAttribute: () => null,
    closest: (sel: string) => (sel === '[hidden]' ? null : sel === 'details' ? closedDetails : null),
    focus: () => focused.push('summary'),
  }
  const hiddenInsideClosedDetails = {
    tagName: 'BUTTON',
    disabled: false,
    tabIndex: 0,
    parentElement: closedDetails,
    getAttribute: () => null,
    closest: (sel: string) => (sel === '[hidden]' ? null : sel === 'details' ? closedDetails : null),
    focus: () => focused.push('inside-closed'),
  }
  const hiddenBtn = {
    tagName: 'BUTTON',
    disabled: false,
    tabIndex: 0,
    getAttribute: (a: string) => (a === 'hidden' ? '' : null),
    hasAttribute: (a: string) => a === 'hidden',
    closest: () => ({ tagName: 'DIV' }),
    focus: () => focused.push('hidden'),
  }
  const visibleBtn = {
    tagName: 'BUTTON',
    disabled: false,
    tabIndex: 0,
    getAttribute: () => null,
    hasAttribute: () => false,
    closest: () => null,
    focus: () => focused.push('visible'),
  }
  const container = {
    querySelectorAll: () => [hiddenInsideClosedDetails, hiddenBtn, summaryInClosed, visibleBtn],
    contains: () => true,
  }
  const handle = registerStackedDialog({
    id: 'test-trap',
    getContainer: () => container,
    onEscape: () => {},
  })
  try {
    focusInitialInsideDialog({ id: 'test-trap', getContainer: () => container, onEscape: () => {} })
    assert.deepEqual(focused, ['summary'], 'must focus <summary> inside closed <details> and skip hidden descendants')
    const res = handleStackedDialogKeyDown(
      'test-trap',
      { key: 'Tab', shiftKey: true },
      { activeElement: summaryInClosed },
    )
    assert.equal(res, 'tab-wrapped')
    assert.equal(focused.at(-1), 'visible', 'Shift+Tab from first focusable must wrap to visible button, skipping closed/hidden')
  } finally {
    handle.unregister()
    resetStackedDialogRegistry()
  }
})

test('PortalPopover re-measures above placement after mount via requestAnimationFrame (P2 #12)', async () => {
  const { createPortalPopover } = await import('../../packages/dsh-deals-butler/src/client/interaction-primitives.ts')
  const origRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame
  const origCancelRaf = (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame
  const origWindow = (globalThis as { window?: unknown }).window
  const origDoc = (globalThis as { document?: unknown }).document
  const rafQueue: Array<() => void> = []
  ;(globalThis as { window?: unknown }).window = {
    innerWidth: 1200,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  }
  ;(globalThis as { document?: unknown }).document = {
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  }
  ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: () => void) => {
    rafQueue.push(cb)
    return rafQueue.length
  }
  ;(globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = () => {}

  try {
    let refObj: { current: { offsetHeight: number; contains: () => boolean; querySelectorAll: () => unknown[]; querySelector: () => null } | null } = { current: null }
    let effectCleanup: (() => void) | undefined
    const states: unknown[] = []
    let stateIdx = 0
    const miniReact = {
      createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: props ?? {}, children }),
      useState: <T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] => {
        const idx = stateIdx++
        if (!(idx in states)) states[idx] = typeof init === 'function' ? (init as () => T)() : init
        const setState = (next: T | ((prev: T) => T)) => {
          states[idx] = typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next
        }
        return [states[idx] as T, setState]
      },
      useRef: <T>(init: T) => {
        if (init === null && refObj) return refObj as unknown as { current: T }
        return { current: init }
      },
      useEffect: (fn: () => void | (() => void)) => {
        effectCleanup = fn() || undefined
      },
    }
    const PortalPopover = createPortalPopover(miniReact as never)
    const anchorRef = {
      current: {
        getBoundingClientRect: () => ({ left: 100, right: 200, top: 500, bottom: 532 }),
      } as unknown as HTMLElement,
    }
    const renderOnce = () => {
      stateIdx = 0
      return PortalPopover({
        id: 'test-pop',
        open: true,
        anchorRef,
        placement: 'above',
        width: 280,
        onClose: () => {},
      }) as { readonly props: { readonly style: { readonly top: string } } }
    }
    renderOnce()
    // Simulate DOM mount with real short popover height (120px vs fallback 320px).
    refObj.current = {
      offsetHeight: 120,
      contains: () => false,
      querySelectorAll: () => [],
      querySelector: () => null,
    }
    const topBeforeRaf = (states[0] as { top: number }).top
    assert.equal(topBeforeRaf, 500 - 320 - 6, 'initial pass uses fallback height before mount')
    assert.ok(rafQueue.length > 0, 'PortalPopover must schedule requestAnimationFrame to re-measure post-mount height')
    for (const cb of rafQueue.splice(0)) cb()
    const topAfterRaf = (states[0] as { top: number }).top
    assert.equal(topAfterRaf, 500 - 120 - 6, 'rAF re-measure must align above anchor using actual offsetHeight=120')
    effectCleanup?.()
  } finally {
    ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = origRaf
    ;(globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = origCancelRaf
    ;(globalThis as { window?: unknown }).window = origWindow
    ;(globalThis as { document?: unknown }).document = origDoc
  }
})
