/**
 * Shared client interaction, feedback, portal-popover, IME, instance-ID, and
 * right-sidebar navigation primitives (single owner per cross-cutting surface).
 *
 * Strictly zero top-level React imports, zero Node built-ins, zero explicit `any`.
 * Leaf module: imports only `client-types.ts`, `dialog-focus-trap.ts`, `dsh-bridge.ts`.
 */
import type {
  ClientComponent,
  ClientDocumentPortalLike,
  ClientEventLike,
  ClientHostContextLike,
  ClientRef,
  ReactLike,
  UnknownRecord,
} from './client-types.ts'
import {
  handleEscapeDismissibleKeyDown,
  handleStackedDialogKeyDown,
  isProgrammaticDialogFocus,
  registerEscapeDismissible,
  registerStackedDialog,
  type DialogContainerLike,
  type DialogFocusableLike,
} from './dialog-focus-trap.ts'
import { openRightbarTab } from './dsh-bridge.ts'

export interface ClipboardResult {
  readonly ok: boolean
  readonly error?: string
}

/** Single owner for clipboard writes across `src/client/`. Never lies ok on rejection. */
export async function copyTextWithFeedback(text: string): Promise<ClipboardResult> {
  if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
    return { ok: false, error: 'CLIPBOARD_UNAVAILABLE' }
  }
  try {
    await navigator.clipboard.writeText(text)
    return { ok: true }
  } catch (error) {
    const msg = error instanceof Error ? (error.message || error.name) : String(error)
    return { ok: false, error: msg || 'CLIPBOARD_DENIED' }
  }
}

/** Guard Enter-key submit handlers against IME composition (Chinese/Japanese/Korean input). */
export function isImeEnter(
  ev: {
    readonly key?: string
    readonly isComposing?: boolean
    readonly keyCode?: number
    readonly nativeEvent?: { readonly isComposing?: boolean; readonly keyCode?: number }
  } | null | undefined,
): boolean {
  if (!ev || ev.key !== 'Enter') return false
  if (ev.isComposing === true || ev.nativeEvent?.isComposing === true) return false
  if (ev.keyCode === 229 || ev.nativeEvent?.keyCode === 229) return false
  return true
}

let globalInstanceCounter = 0

/** Returns a stable, mount-scoped ID helper compatible with both real React and unit `mount()`. */
export function createInstanceIdHook(React: ReactLike) {
  return function useInstanceId(prefix: string): string {
    const ref: ClientRef<string> = React.useRef
      ? React.useRef<string>('')
      : { current: '' }
    if (!ref.current) {
      globalInstanceCounter += 1
      ref.current = `${prefix}-${globalInstanceCounter}`
    }
    return ref.current
  }
}

export interface DraftInsertResult {
  readonly status: 'inserted' | 'appended' | 'queued' | 'conflict' | 'error'
  readonly existingDraft?: string
  readonly error?: string
}

export interface DraftInsertStoreLike {
  readonly setPendingSeedPrompt?: (sessionId: string, prompt: string) => void
}

interface ComposerInputFace {
  readonly getDraft?: () => unknown
  readonly setDraft?: (text: string) => void
  readonly focus?: () => void
}

function focusComposerDom(): void {
  if (typeof document === 'undefined') return
  const editor = document.querySelector<HTMLElement>(
    '[data-composer-seat] textarea, [data-composer-seat] [contenteditable="true"], [data-conversation-region="composer"] textarea, [data-conversation-region="composer"] [contenteditable="true"]',
  )
  if (!editor) return
  if (typeof editor.scrollIntoView === 'function') {
    editor.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  if (typeof editor.focus === 'function') {
    editor.focus()
  }
}

/**
 * Single owner for writing drafts from rightbar tabs, Decision Desk, or SmartRouterModal.
 * - Preserves non-empty differing drafts when `mode === 'safe'` (returns `conflict`).
 * - Focuses and scrolls the active composer into view when mounted.
 * - Switches Decision Desk back to chat via `onReturnToChat` when requested.
 * - Falls back to `store.setPendingSeedPrompt(sessionId, text)` when composer is not yet mounted.
 */
export function insertDraftWithFeedback(
  ctx: ClientHostContextLike | null | undefined,
  store: DraftInsertStoreLike | null | undefined,
  opts: {
    readonly sessionId?: string
    readonly text: string
    readonly mode?: 'safe' | 'append' | 'replace'
    readonly onReturnToChat?: () => void
  },
): DraftInsertResult {
  const text = String(opts.text ?? '')
  const mode = opts.mode ?? 'safe'
  const sid = opts.sessionId
  if (!text.trim()) return { status: 'error', error: 'EMPTY_DRAFT' }

  const conv = (typeof ctx?.get === 'function' ? ctx.get('conversation') : ctx?.conversation) as
    | { readonly input?: { readonly for?: (actx: unknown) => ComposerInputFace | null } }
    | undefined
  const sessions = (typeof ctx?.get === 'function' ? ctx.get('sessions') : ctx?.sessions) as
    | { readonly scope?: (id: string) => unknown }
    | undefined

  if (sid && typeof conv?.input?.for === 'function' && typeof sessions?.scope === 'function') {
    try {
      const actx = sessions.scope(sid)
      const face = actx ? conv.input.for(actx) : null
      if (typeof face?.setDraft === 'function') {
        const current = typeof face.getDraft === 'function' ? String(face.getDraft() ?? '') : ''
        if (mode === 'safe' && current.trim() !== '' && current.trim() !== text.trim()) {
          return { status: 'conflict', existingDraft: current }
        }
        const nextValue = mode === 'append' && current.trim() !== ''
          ? `${current.trimEnd()}\n\n${text}`
          : text
        face.setDraft(nextValue)
        if (typeof face.focus === 'function') face.focus()
        opts.onReturnToChat?.()
        focusComposerDom()
        return { status: mode === 'append' && current.trim() !== '' ? 'appended' : 'inserted' }
      }
    } catch (error) {
      if (sid && typeof store?.setPendingSeedPrompt === 'function') {
        store.setPendingSeedPrompt(sid, text)
        opts.onReturnToChat?.()
        return { status: 'queued', error: error instanceof Error ? error.message : String(error) }
      }
      return { status: 'error', error: error instanceof Error ? error.message : String(error) }
    }
  }

  if (sid && typeof store?.setPendingSeedPrompt === 'function') {
    store.setPendingSeedPrompt(sid, text)
    opts.onReturnToChat?.()
    return { status: 'queued' }
  }
  return { status: 'error', error: 'COMPOSER_UNAVAILABLE' }
}

export interface RightbarNavStoreLike {
  readonly setFocusAnchor?: (anchorId: string | null, sessionId: string) => void
  readonly setSandboxPrefill?: (prefill: { readonly quoteId: string }) => void
  readonly setRightbarSubView?: (view: 'ledger' | 'files', sessionId?: string) => void
}

/**
 * Atomic cross-surface right-sidebar navigation helper: syncs focus anchor,
 * sandbox prefill quoteId, rightbar subview, and overlay dismissal in one place.
 */
export function createRightbarNavigationHelper(
  ctx: ClientHostContextLike | null | undefined,
  store: RightbarNavStoreLike | null | undefined,
) {
  return function navigateRightbar(opts: {
    readonly sessionId?: string
    readonly anchorId?: string | null
    readonly tabKind: string
    readonly subView?: 'ledger' | 'files'
    readonly quoteId?: string | null
    readonly dismissOverlay?: () => void
  }): { readonly ok: boolean; readonly error?: string } {
    const sid = typeof opts.sessionId === 'string' ? opts.sessionId.trim() : ''
    if (opts.anchorId !== undefined && sid && typeof store?.setFocusAnchor === 'function') {
      store.setFocusAnchor(opts.anchorId, sid)
    }
    if (opts.tabKind === 'deals-sandbox' && opts.quoteId && typeof store?.setSandboxPrefill === 'function') {
      store.setSandboxPrefill({ quoteId: opts.quoteId })
    }
    if (opts.tabKind === 'deals-dossier' && typeof store?.setRightbarSubView === 'function') {
      store.setRightbarSubView(opts.subView ?? 'ledger', sid || undefined)
    }
    const res = openRightbarTab(ctx, opts.tabKind)
    if (typeof opts.dismissOverlay === 'function') {
      opts.dismissOverlay()
    }
    return res
  }
}

export function createRightbarScrollPane(React: ReactLike): ClientComponent<{
  readonly className?: string
  readonly 'data-testid'?: string
  readonly children?: unknown
}> {
  const h = React.createElement
  return function RightbarScrollPane(props) {
    const cls = props?.className ? `dbt-rb-scroll-pane ${props.className}` : 'dbt-rb-scroll-pane'
    return h('div', {
      className: cls,
      'data-testid': props?.['data-testid'],
    }, props?.children ?? null)
  }
}

function clampPopoverPosition(
  anchorRect: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number },
  preferredPlacement: 'above' | 'below' | 'right',
  width = 284,
  estHeight = 320,
): { readonly left: number; readonly top: number; readonly maxHeight: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900
  const pad = 8
  let left = anchorRect.left
  let top = anchorRect.bottom + 6
  if (preferredPlacement === 'right') {
    left = anchorRect.right + 8
    top = anchorRect.top
    if (left + width > vw - pad) {
      left = Math.max(pad, anchorRect.left - width - 8)
    }
  } else if (preferredPlacement === 'above') {
    const spaceAbove = anchorRect.top - pad - 6
    const spaceBelow = vh - anchorRect.bottom - pad - 6
    if (spaceAbove >= Math.min(estHeight, 220) || spaceAbove >= spaceBelow) {
      const mh = Math.max(120, Math.min(420, spaceAbove))
      top = Math.max(pad, anchorRect.top - Math.min(estHeight, mh) - 6)
      return { left: Math.max(pad, Math.min(left, vw - width - pad)), top, maxHeight: mh }
    }
    const mh = Math.max(120, Math.min(420, spaceBelow))
    return { left: Math.max(pad, Math.min(left, vw - width - pad)), top: anchorRect.bottom + 6, maxHeight: mh }
  }
  const clampedLeft = Math.max(pad, Math.min(left, vw - width - pad))
  const clampedTop = Math.max(pad, Math.min(top, Math.max(pad, vh - Math.min(estHeight, vh - pad * 2) - pad)))
  const maxHeight = Math.max(120, Math.min(420, vh - clampedTop - pad))
  return { left: clampedLeft, top: clampedTop, maxHeight }
}

/**
 * Shared portal popover component: escapes `.composerSeat`, `.sidebarCol`, and
 * `.overlayLayer` stacking contexts via DSH's `useDocumentPortal()`, clamps to
 * viewport on open/resize/scroll, wires LIFO Escape, and supports arrow navigation.
 */
export function createPortalPopover(React: ReactLike) {
  const { useEffect, useState, useRef } = React
  const h = React.createElement

  return function PortalPopover(props: {
    readonly id: string
    readonly open: boolean
    readonly anchorRef: ClientRef<HTMLElement | null>
    readonly placement?: 'above' | 'below' | 'right'
    readonly width?: number
    readonly role?: 'menu' | 'dialog'
    readonly className?: string
    readonly 'data-testid'?: string
    readonly useDocumentPortal?: () => ClientDocumentPortalLike
    readonly onClose: () => void
    readonly children?: unknown
  }) {
    const popRef = useRef ? useRef<HTMLElement | null>(null) : { current: null as HTMLElement | null }
    const [pos, setPos] = useState<{ readonly left: number; readonly top: number; readonly maxHeight: number }>(() => ({
      left: 12,
      top: 12,
      maxHeight: 420,
    }))
    const placement = props.placement ?? 'above'
    const width = props.width ?? 284

    useEffect(() => {
      if (!props.open) return undefined
      const recompute = () => {
        const anchor = props.anchorRef?.current
        if (!anchor || typeof anchor.getBoundingClientRect !== 'function') return
        const rect = anchor.getBoundingClientRect()
        const next = clampPopoverPosition(rect, placement, width, popRef.current?.offsetHeight || 320)
        setPos((prev) => (prev.left === next.left && prev.top === next.top && prev.maxHeight === next.maxHeight ? prev : next))
      }
      recompute()
      const rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(recompute) : null
      let resizeObserver: ResizeObserver | null = null
      if (typeof ResizeObserver === 'function' && popRef.current) {
        resizeObserver = new ResizeObserver(() => recompute())
        resizeObserver.observe(popRef.current)
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', recompute)
        window.addEventListener('scroll', recompute, true)
      }
      const entry = {
        id: props.id,
        getContainer: () => popRef.current as DialogContainerLike | null,
        onEscape: props.onClose,
        restoreFocusTarget: props.anchorRef?.current as DialogFocusableLike | null,
      }
      const handle = registerStackedDialog(entry)
      const onKey = (ev: KeyboardEvent) => {
        if (handleStackedDialogKeyDown(props.id, ev) !== 'ignored') return
        if (props.role !== 'menu' || !popRef.current) return
        if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp' && ev.key !== 'Home' && ev.key !== 'End') return
        const items = [...popRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled]), button:not([disabled])')]
        if (items.length === 0) return
        ev.preventDefault()
        const curIdx = items.indexOf(document.activeElement as HTMLElement)
        let nextIdx = 0
        if (ev.key === 'ArrowDown') nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % items.length
        else if (ev.key === 'ArrowUp') nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1
        else if (ev.key === 'End') nextIdx = items.length - 1
        items[nextIdx]?.focus?.()
      }
      const onDown = (ev: MouseEvent) => {
        const target = ev.target as Node | null
        if (!target) return
        if (popRef.current?.contains?.(target) || props.anchorRef?.current?.contains?.(target)) return
        props.onClose()
      }
      if (typeof document !== 'undefined') {
        document.addEventListener('keydown', onKey, true)
        document.addEventListener('mousedown', onDown, true)
        const timer = typeof setTimeout === 'function'
          ? setTimeout(() => {
            if (!popRef.current || props.role !== 'menu') return
            const first = popRef.current.querySelector<HTMLElement>('[role="menuitem"]:not([disabled]), button:not([disabled])')
            first?.focus?.()
          }, 0)
          : null
        return () => {
          if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
          resizeObserver?.disconnect()
          if (timer !== null) clearTimeout(timer)
          if (typeof window !== 'undefined') {
            window.removeEventListener('resize', recompute)
            window.removeEventListener('scroll', recompute, true)
          }
          document.removeEventListener('keydown', onKey, true)
          document.removeEventListener('mousedown', onDown, true)
          handle.unregister()
        }
      }
      return () => {
        if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
        resizeObserver?.disconnect()
        handle.unregister()
      }
    }, [props.open, props.id, placement, width])

    const DocumentPortal = typeof props.useDocumentPortal === 'function' ? props.useDocumentPortal() : null
    if (!props.open) return null
    const cls = props.className ? `dbt-portal-popover ${props.className}` : 'dbt-portal-popover'
    const content = h('div', {
      ref: popRef,
      role: props.role ?? 'menu',
      className: cls,
      'data-testid': props['data-testid'],
      style: {
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        bottom: 'auto',
        right: 'auto',
        width: `${width}px`,
        maxHeight: `${pos.maxHeight}px`,
      },
    }, props.children ?? null)

    if (typeof DocumentPortal === 'function') {
      return h(DocumentPortal, null, content)
    }
    return content
  }
}

export type PortalPopoverComponent = ReturnType<typeof createPortalPopover>

function clampTooltipPosition(
  anchorRect: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number },
  preferred: 'above' | 'below' | 'right',
  maxWidth = 260,
  estHeight = 44,
): { readonly left: number; readonly top: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900
  const pad = 8
  const gap = 8
  if (preferred === 'right') {
    const fitsRight = anchorRect.right + gap + maxWidth <= vw - pad
    const left = fitsRight
      ? anchorRect.right + gap
      : Math.max(pad, anchorRect.left - gap - maxWidth)
    const centerY = (anchorRect.top + anchorRect.bottom) / 2
    const top = Math.max(pad, Math.min(centerY - estHeight / 2, vh - estHeight - pad))
    return { left, top }
  }
  const centerX = (anchorRect.left + anchorRect.right) / 2
  const left = Math.max(pad, Math.min(centerX - maxWidth / 2, vw - maxWidth - pad))
  const fitsAbove = anchorRect.top - gap - estHeight >= pad
  const fitsBelow = anchorRect.bottom + gap + estHeight <= vh - pad
  const placeAbove = preferred === 'above' ? (fitsAbove || !fitsBelow) : (!fitsBelow && fitsAbove)
  const top = placeAbove
    ? Math.max(pad, anchorRect.top - gap - estHeight)
    : Math.min(vh - estHeight - pad, anchorRect.bottom + gap)
  return { left, top }
}

/**
 * Shared accessible hover/focus tooltip (`PortalTooltip`, zero external deps).
 * - Shows after 150ms hover or immediately on keyboard focus.
 * - Keeps open for 80ms grace when pointer moves onto tooltip (WCAG 1.4.13).
 * - Dismisses on Escape, blur, scroll, or leave; uses `useDocumentPortal()` when provided.
 * - Never renders a duplicate native `title` attribute on its trigger wrapper.
 */
export function createPortalTooltip(React: ReactLike) {
  const { useEffect, useState, useRef } = React
  const h = React.createElement
  const useId = createInstanceIdHook(React)

  return function PortalTooltip(props: {
    readonly content: string | null | undefined
    readonly placement?: 'above' | 'below' | 'right'
    readonly maxWidth?: number
    readonly className?: string
    readonly useDocumentPortal?: () => ClientDocumentPortalLike
    readonly children?: unknown
  }) {
    const text = typeof props.content === 'string' ? props.content.trim() : ''
    const tipId = useId('dbt-tip')
    const DocumentPortal = typeof props.useDocumentPortal === 'function' ? props.useDocumentPortal() : null
    const anchorRef = useRef ? useRef<HTMLElement | null>(null) : { current: null as HTMLElement | null }
    const tipRef = useRef ? useRef<HTMLElement | null>(null) : { current: null as HTMLElement | null }
    const openTimerRef = useRef ? useRef<ReturnType<typeof setTimeout> | null>(null) : { current: null as ReturnType<typeof setTimeout> | null }
    const closeTimerRef = useRef ? useRef<ReturnType<typeof setTimeout> | null>(null) : { current: null as ReturnType<typeof setTimeout> | null }
    const [open, setOpen] = useState(false)
    const [pos, setPos] = useState<{ readonly left: number; readonly top: number }>({ left: 12, top: 12 })
    const placement = props.placement ?? 'above'
    const maxWidth = props.maxWidth ?? 260

    const clearTimers = () => {
      if (openTimerRef.current !== null) { clearTimeout(openTimerRef.current); openTimerRef.current = null }
      if (closeTimerRef.current !== null) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null }
    }

    const updatePos = () => {
      const anchor = anchorRef.current
      if (!anchor || typeof anchor.getBoundingClientRect !== 'function') return
      const rect = anchor.getBoundingClientRect()
      const estH = tipRef.current?.offsetHeight || 36
      const next = clampTooltipPosition(rect, placement, Math.min(maxWidth, tipRef.current?.offsetWidth || maxWidth), estH)
      setPos((prev) => (prev.left === next.left && prev.top === next.top ? prev : next))
    }

    const scheduleOpen = (delayMs: number) => {
      if (!text) return
      clearTimers()
      if (delayMs <= 0) {
        updatePos()
        setOpen(true)
        return
      }
      if (typeof setTimeout === 'function') {
        openTimerRef.current = setTimeout(() => {
          openTimerRef.current = null
          updatePos()
          setOpen(true)
        }, delayMs)
      }
    }

    const scheduleClose = (delayMs = 80) => {
      clearTimers()
      if (delayMs <= 0 || typeof setTimeout !== 'function') {
        setOpen(false)
        return
      }
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null
        setOpen(false)
      }, delayMs)
    }

    useEffect(() => () => clearTimers(), [])

    useEffect(() => {
      if (!text) {
        clearTimers()
        setOpen(false)
      }
    }, [text])

    useEffect(() => {
      if (!open) return undefined
      updatePos()
      const escHandle = registerEscapeDismissible(tipId, () => {
        clearTimers()
        setOpen(false)
      })
      const onKey = (ev: KeyboardEvent) => {
        handleEscapeDismissibleKeyDown(tipId, ev)
      }
      const onScrollOrResize = () => setOpen(false)
      if (typeof document !== 'undefined') document.addEventListener('keydown', onKey, true)
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', onScrollOrResize)
        window.addEventListener('scroll', onScrollOrResize, true)
      }
      return () => {
        escHandle.unregister()
        if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey, true)
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', onScrollOrResize)
          window.removeEventListener('scroll', onScrollOrResize, true)
        }
      }
    }, [open, text, placement, maxWidth])

    if (!text) return props.children ?? null
    const bubble = open
      ? h('div', {
        ref: tipRef,
        id: tipId,
        role: 'tooltip',
        className: 'dbt-portal-tooltip',
        style: {
          left: `${pos.left}px`,
          top: `${pos.top}px`,
          maxWidth: `${maxWidth}px`,
        },
        onMouseEnter: () => clearTimers(),
        onMouseLeave: () => scheduleClose(80),
      }, text)
      : null

    const childEl = props.children
    const enhancedChild = open && childEl && typeof childEl === 'object'
      ? (typeof React.isValidElement === 'function' && typeof React.cloneElement === 'function' && React.isValidElement(childEl)
        ? (() => {
          const existingDesc = (childEl as { readonly props?: { readonly 'aria-describedby'?: string } }).props?.['aria-describedby']
          const merged = existingDesc ? `${existingDesc} ${tipId}` : tipId
          return React.cloneElement(childEl, { 'aria-describedby': merged })
        })()
        : (typeof (childEl as { readonly props?: UnknownRecord }).props === 'object' && (childEl as { readonly props?: UnknownRecord }).props !== null
          ? {
            ...(childEl as UnknownRecord),
            props: {
              ...(childEl as { readonly props: UnknownRecord }).props,
              'aria-describedby': (childEl as { readonly props: { readonly 'aria-describedby'?: string } }).props['aria-describedby']
                ? `${(childEl as { readonly props: { readonly 'aria-describedby'?: string } }).props['aria-describedby']} ${tipId}`
                : tipId,
            },
          }
          : childEl))
      : childEl

    return h('span', {
      ref: anchorRef,
      className: props.className ? `dbt-tooltip-anchor ${props.className}` : 'dbt-tooltip-anchor',
      'data-dbt-tooltip': text,
      onMouseEnter: () => scheduleOpen(150),
      onMouseLeave: () => scheduleClose(80),
      onFocus: (ev?: { readonly target?: { readonly matches?: (selector: string) => boolean } | null }) => {
        if (isProgrammaticDialogFocus()) return
        const target = ev?.target
        if (target && typeof target.matches === 'function') {
          try {
            if (!target.matches(':focus-visible')) return
          } catch {
            /* ignore unsupported pseudo-class in non-browser hosts */
          }
        }
        scheduleOpen(0)
      },
      onBlur: () => scheduleClose(0),
    },
      enhancedChild ?? null,
      bubble ? (typeof DocumentPortal === 'function' ? h(DocumentPortal, null, bubble) : bubble) : null,
    )
  }
}

export type PortalTooltipComponent = ReturnType<typeof createPortalTooltip>

export function handlePopoverKeyEvent(ev: ClientEventLike): boolean {
  return isImeEnter(ev)
}
