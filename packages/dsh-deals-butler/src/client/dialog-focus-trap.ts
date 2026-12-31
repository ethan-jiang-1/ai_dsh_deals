/**
 * Shared LIFO stacked dialog manager & keyboard focus-trap helper (L1 fix for
 * `modal-focus-trap-missing`, BUG-426 & BUG-445).
 *
 * Browser-safe: zero `node:*` imports, zero top-level `react` imports, zero `any`.
 * Every `aria-modal="true"` drawer/modal (`DrawerShell`, `DealBriefDrawer`,
 * `SmartRouterModal`) registers into the single LIFO stack so:
 * - Only the top-most dialog traps `Tab` / `Shift+Tab` focus inside its container.
 * - Initial focus lands inside the newly opened dialog and restores to the trigger on close.
 * - `Escape` closes ONLY the top-most dialog (`stopImmediatePropagation` + `isTopModal`),
 *   so lower drawers stay open and ignore `ArrowLeft` / `ArrowRight` underneath.
 */

export interface DialogContainerLike {
  readonly querySelectorAll?: (selectors: string) => ArrayLike<DialogFocusableLike>
  readonly contains?: (node: unknown) => boolean
  readonly focus?: () => void
}

export interface DialogFocusableLike {
  readonly focus?: () => void
  readonly disabled?: boolean
  readonly tabIndex?: number
  readonly getAttribute?: (name: string) => string | null
}

export interface StackedDialogEntry {
  readonly id: string
  readonly getContainer: () => DialogContainerLike | null
  readonly getInitialFocus?: () => DialogFocusableLike | null
  readonly onEscape: () => void
  readonly restoreFocusTarget?: DialogFocusableLike | null
}

export interface StackedDialogHandle {
  readonly id: string
  readonly isTop: () => boolean
  readonly unregister: () => void
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'summary',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

interface EscapeDismissibleEntry {
  readonly id: string
  readonly onEscape: () => void
}

const modalStack: StackedDialogEntry[] = []
const escapeDismissibles: EscapeDismissibleEntry[] = []
let programmaticDialogFocusDepth = 0

export function isProgrammaticDialogFocus(): boolean {
  return programmaticDialogFocusDepth > 0
}

function runProgrammaticDialogFocus(fn: () => void): void {
  programmaticDialogFocusDepth += 1
  try {
    fn()
  } finally {
    programmaticDialogFocusDepth -= 1
  }
}

export function registerEscapeDismissible(
  id: string,
  onEscape: () => void,
): { readonly id: string; readonly unregister: () => void } {
  const existingIdx = escapeDismissibles.findIndex((item) => item.id === id)
  if (existingIdx >= 0) escapeDismissibles.splice(existingIdx, 1)
  const entry: EscapeDismissibleEntry = { id, onEscape }
  escapeDismissibles.push(entry)
  let active = true
  return {
    id,
    unregister: () => {
      if (!active) return
      active = false
      const idx = escapeDismissibles.indexOf(entry)
      if (idx >= 0) escapeDismissibles.splice(idx, 1)
    },
  }
}

export function handleEscapeDismissibleKeyDown(
  id: string,
  event: {
    readonly key?: string
    readonly preventDefault?: () => void
    readonly stopPropagation?: () => void
    readonly stopImmediatePropagation?: () => void
  },
): 'escape' | 'ignored' {
  if (event.key !== 'Escape') return 'ignored'
  if (hasAnyStackedDialogOpen()) return 'ignored'
  const top = escapeDismissibles.length > 0 ? escapeDismissibles[escapeDismissibles.length - 1] : null
  if (!top || top.id !== id) return 'ignored'
  event.preventDefault?.()
  event.stopPropagation?.()
  event.stopImmediatePropagation?.()
  top.onEscape()
  return 'escape'
}

function getTopEntry(): StackedDialogEntry | null {
  return modalStack.length > 0 ? modalStack[modalStack.length - 1] : null
}

export function getActiveModalStackIds(): readonly string[] {
  return modalStack.map((entry) => entry.id)
}

export function isTopStackedDialog(id: string): boolean {
  const top = getTopEntry()
  return top !== null && top.id === id
}

export function hasOpenStackedDialogAbove(id: string): boolean {
  const idx = modalStack.findIndex((entry) => entry.id === id)
  return idx >= 0 && idx < modalStack.length - 1
}

export function hasAnyStackedDialogOpen(): boolean {
  return modalStack.length > 0
}

function isHiddenOrInsideClosedDetails(el: DialogFocusableLike): boolean {
  const domEl = el as {
    readonly tagName?: string
    readonly hasAttribute?: (name: string) => boolean
    readonly parentElement?: { readonly tagName?: string; readonly hasAttribute?: (name: string) => boolean } | null
    readonly closest?: (selector: string) => { readonly tagName?: string; readonly hasAttribute?: (name: string) => boolean } | null
  }
  if (typeof domEl.hasAttribute === 'function' && domEl.hasAttribute('hidden')) return true
  if (typeof domEl.closest === 'function') {
    const hiddenAnc = domEl.closest('[hidden]')
    if (hiddenAnc) return true
    const detailsAnc = domEl.closest('details')
    if (detailsAnc && typeof detailsAnc.hasAttribute === 'function' && !detailsAnc.hasAttribute('open')) {
      const isDirectSummary = String(domEl.tagName ?? '').toUpperCase() === 'SUMMARY' && domEl.parentElement === detailsAnc
      if (!isDirectSummary) return true
    }
  }
  if (typeof getComputedStyle === 'function') {
    try {
      const cs = getComputedStyle(el as Element)
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true
    } catch {
      /* non-DOM unit mock element */
    }
  }
  return false
}

function listFocusable(container: DialogContainerLike | null): DialogFocusableLike[] {
  if (!container || typeof container.querySelectorAll !== 'function') return []
  const raw = container.querySelectorAll(FOCUSABLE_SELECTOR)
  const out: DialogFocusableLike[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const el = raw[i]
    if (!el || el.disabled === true) continue
    const tabAttr = typeof el.getAttribute === 'function' ? el.getAttribute('tabindex') : null
    if (tabAttr === '-1') continue
    if (isHiddenOrInsideClosedDetails(el)) continue
    out.push(el)
  }
  return out
}

export function focusInitialInsideDialog(entry: StackedDialogEntry): void {
  try {
    const explicit = entry.getInitialFocus?.()
    if (explicit && typeof explicit.focus === 'function') {
      runProgrammaticDialogFocus(() => explicit.focus?.())
      return
    }
    const container = entry.getContainer()
    const focusables = listFocusable(container)
    if (focusables.length > 0 && typeof focusables[0].focus === 'function') {
      runProgrammaticDialogFocus(() => focusables[0].focus?.())
      return
    }
    if (container && typeof container.focus === 'function') {
      runProgrammaticDialogFocus(() => container.focus?.())
    }
  } finally {
    // A dialog's initial focus must not leave a focus tooltip armed to eat the first Escape.
    dismissEscapeDismissibles()
  }
}

/** Close every open tooltip-style dismissible without touching the dialog stack. */
function dismissEscapeDismissibles(): void {
  for (const item of [...escapeDismissibles]) item.onEscape()
  escapeDismissibles.length = 0
}

export function handleStackedDialogKeyDown(
  id: string,
  event: {
    readonly key?: string
    readonly shiftKey?: boolean
    readonly preventDefault?: () => void
    readonly stopPropagation?: () => void
    readonly stopImmediatePropagation?: () => void
  },
  doc: { readonly activeElement?: unknown } | undefined = typeof document !== 'undefined' ? document : undefined,
): 'escape' | 'tab-wrapped' | 'blocked-by-upper' | 'ignored' {
  const entry = modalStack.find((item) => item.id === id)
  if (!entry) return 'ignored'
  const top = getTopEntry()
  if (!top || top.id !== id) {
    return 'blocked-by-upper'
  }
  if (event.key === 'Escape') {
    event.preventDefault?.()
    event.stopPropagation?.()
    event.stopImmediatePropagation?.()
    entry.onEscape()
    return 'escape'
  }
  if (event.key !== 'Tab') {
    return 'ignored'
  }
  const container = entry.getContainer()
  const focusables = listFocusable(container)
  if (focusables.length === 0) {
    if (container && typeof container.focus === 'function') {
      event.preventDefault?.()
      container.focus()
      return 'tab-wrapped'
    }
    return 'ignored'
  }
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  const active = doc?.activeElement ?? null
  const inside = container && typeof container.contains === 'function' ? container.contains(active) : true
  if (event.shiftKey) {
    if (!inside || active === first) {
      event.preventDefault?.()
      last.focus?.()
      return 'tab-wrapped'
    }
  } else if (!inside || active === last) {
    event.preventDefault?.()
    first.focus?.()
    return 'tab-wrapped'
  }
  return 'ignored'
}

export function registerStackedDialog(entry: StackedDialogEntry): StackedDialogHandle {
  const existingIdx = modalStack.findIndex((item) => item.id === entry.id)
  if (existingIdx >= 0) modalStack.splice(existingIdx, 1)
  modalStack.push(entry)

  let active = true
  const isTop = (): boolean => active && isTopStackedDialog(entry.id)

  const unregister = (): void => {
    if (!active) return
    active = false
    const idx = modalStack.indexOf(entry)
    const wasTop = idx >= 0 && idx === modalStack.length - 1
    if (idx >= 0) modalStack.splice(idx, 1)
    if (wasTop && entry.restoreFocusTarget && typeof entry.restoreFocusTarget.focus === 'function') {
      runProgrammaticDialogFocus(() => entry.restoreFocusTarget?.focus?.())
    }
  }

  return { id: entry.id, isTop, unregister }
}

/**
 * Reset helper for tests only.
 */
export function resetStackedDialogRegistry(): void {
  modalStack.length = 0
  escapeDismissibles.length = 0
  programmaticDialogFocusDepth = 0
}
