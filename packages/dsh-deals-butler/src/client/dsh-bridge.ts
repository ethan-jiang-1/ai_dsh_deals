/**
 * Single client-side boundary for DSH 0.3.0-rc.4 host services, lifecycle-gated
 * standalone registrations, and reload-safe main-view persistence.
 *
 * Strictly zero top-level React imports, zero Node built-ins, zero explicit `any`.
 * Leaf module: imports only `client-types.ts` to keep the client DAG acyclic.
 */
import type {
  ClientHostContextLike,
  ClientRightbarResult,
  ClientSidebarRightLike,
  ClientTabInfoLike,
  UnknownRecord,
} from './client-types.ts'

export const LAST_MAIN_VIEW_STORAGE_KEY = 'dsh.deals.lastMainView'
export const DSH_CURRENT_SESSION_STORAGE_KEY = 'dsh.sessions.current'

export type PersistedMainView =
  | 'panel:deals'
  | 'panel:deals-ledger'
  | 'panel:deals-rules'
  | 'panel:deals-integrations'
  | 'panel:deals-config-hub'
  | 'conversation'

export interface StandaloneShellStoreLike {
  getSnapshot(): { readonly shellMode?: string }
  subscribe(listener: () => void): () => void
}

function errorMessageOf(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const rec = error as { readonly code?: unknown; readonly message?: unknown }
    const code = typeof rec.code === 'string' && rec.code.trim() ? rec.code.trim() : ''
    const msg = typeof rec.message === 'string' && rec.message.trim() ? rec.message.trim() : ''
    if (code && msg) return `${code}: ${msg}`
    if (msg) return msg
    if (code) return code
  }
  return 'UNKNOWN_HOST_ERROR'
}

/** Unified safe service lookup across real Cordis contexts and minimal test mocks. */
export function getHostService<T>(
  ctx: ClientHostContextLike | null | undefined,
  serviceName: string,
): T | undefined {
  if (!ctx) return undefined
  if (typeof ctx.get === 'function') {
    const resolved = ctx.get(serviceName)
    if (resolved !== undefined) return resolved as T
  }
  const direct = (ctx as Readonly<Record<string, unknown>>)[serviceName]
  return direct as T | undefined
}

export function isRightbarMounted(sr: ClientSidebarRightLike | null | undefined): boolean {
  if (!sr) return false
  if (typeof sr.mounted?.getSnapshot === 'function') {
    return sr.mounted.getSnapshot() !== undefined
  }
  return true
}

export function isRightbarExpanded(sr: ClientSidebarRightLike | null | undefined): boolean {
  if (!isRightbarMounted(sr)) return false
  return typeof sr?.isExpanded === 'function' ? sr.isExpanded() === true : false
}

/** Collapse the right sidebar using ONLY real DSH `isExpanded()` + `toggleExpanded()`. */
export function collapseRightbar(ctx: ClientHostContextLike | null | undefined): ClientRightbarResult {
  const sr = getHostService<ClientSidebarRightLike>(ctx, 'sidebarRight')
  if (!isRightbarMounted(sr)) return { ok: false, changed: false, error: 'RIGHTBAR_UNMOUNTED' }
  if (!isRightbarExpanded(sr)) return { ok: true, changed: false }
  if (typeof sr?.toggleExpanded !== 'function') {
    return { ok: false, changed: false, error: 'RIGHTBAR_TOGGLE_UNAVAILABLE' }
  }
  try {
    sr.toggleExpanded()
    return { ok: true, changed: true }
  } catch (error) {
    return { ok: false, changed: false, error: errorMessageOf(error) }
  }
}

export function toggleRightbar(
  ctx: ClientHostContextLike | null | undefined,
  fallbackKind?: string,
): ClientRightbarResult {
  const sr = getHostService<ClientSidebarRightLike>(ctx, 'sidebarRight')
  if (!isRightbarMounted(sr)) return { ok: false, error: 'RIGHTBAR_UNMOUNTED' }
  try {
    if (typeof sr?.toggleExpanded === 'function') {
      sr.toggleExpanded()
      return { ok: true, changed: true }
    }
    if (fallbackKind && typeof sr?.openTab === 'function') {
      sr.openTab(fallbackKind)
      return { ok: true, changed: true }
    }
    return { ok: false, error: 'RIGHTBAR_UNAVAILABLE' }
  } catch (error) {
    return { ok: false, error: errorMessageOf(error) }
  }
}

/**
 * Open a right-sidebar tab by kind. Strictly accepts a string `TabId` for
 * `replaceTab` (matching real DSH `ISidebarRight.openTab` — never a boolean).
 */
export function openRightbarTab(
  ctx: ClientHostContextLike | null | undefined,
  kind: string,
  opts?: { readonly replaceTab?: string; readonly preferNewPane?: boolean; readonly revealIfOpened?: boolean },
): ClientRightbarResult {
  const sr = getHostService<ClientSidebarRightLike>(ctx, 'sidebarRight')
  if (!isRightbarMounted(sr) || typeof sr?.openTab !== 'function') {
    return { ok: false, error: 'RIGHTBAR_UNMOUNTED' }
  }
  try {
    if (opts && typeof opts.replaceTab === 'string' && opts.replaceTab !== '') {
      sr.openTab(kind, {
        replaceTab: opts.replaceTab,
        ...(opts.preferNewPane !== undefined ? { preferNewPane: opts.preferNewPane } : {}),
        ...(opts.revealIfOpened !== undefined ? { revealIfOpened: opts.revealIfOpened } : {}),
      })
    } else if (opts) {
      const cleanOpts: { preferNewPane?: boolean; revealIfOpened?: boolean } = {}
      if (opts.preferNewPane !== undefined) cleanOpts.preferNewPane = opts.preferNewPane
      if (opts.revealIfOpened !== undefined) cleanOpts.revealIfOpened = opts.revealIfOpened
      sr.openTab(kind, Object.keys(cleanOpts).length > 0 ? cleanOpts : undefined)
    } else {
      sr.openTab(kind)
    }
    return { ok: true, changed: true }
  } catch (error) {
    return { ok: false, error: errorMessageOf(error) }
  }
}

export function openRightbarContent(
  ctx: ClientHostContextLike | null | undefined,
  kind: string,
  params: UnknownRecord,
  opts?: UnknownRecord,
): ClientRightbarResult {
  const sr = getHostService<ClientSidebarRightLike>(ctx, 'sidebarRight')
  if (!isRightbarMounted(sr) || typeof sr?.openContent !== 'function') {
    return { ok: false, error: 'RIGHTBAR_UNMOUNTED' }
  }
  try {
    sr.openContent(kind, params, opts)
    return { ok: true, changed: true }
  } catch (error) {
    return { ok: false, error: errorMessageOf(error) }
  }
}

/**
 * Open a resource in a split pane alongside the active tab.
 * Deliberately omits `destination: 'sidebar'` because DSH's `openResource`
 * discards `preferNewPane` whenever `destination !== undefined`.
 */
export function openRightbarResourceSplit(
  ctx: ClientHostContextLike | null | undefined,
  address: string,
): ClientRightbarResult {
  const sr = getHostService<ClientSidebarRightLike>(ctx, 'sidebarRight')
  if (!isRightbarMounted(sr) || typeof sr?.openResource !== 'function') {
    return { ok: false, error: 'RIGHTBAR_UNMOUNTED' }
  }
  try {
    sr.openResource(address, { preferNewPane: true })
    return { ok: true, changed: true }
  } catch (error) {
    return { ok: false, error: errorMessageOf(error) }
  }
}

/**
 * Replace the right-sidebar Guide tab with `kind`, mirroring DSH's own
 * `GuideBody.tsx`: call `tab.actions.openTab(kind, { replaceTab: true })` and
 * `tab.actions.close()` so the Guide never lingers as a duplicate tab.
 */
export function replaceGuideTab(
  tabInfo: ClientTabInfoLike | null | undefined,
  ctx: ClientHostContextLike | null | undefined,
  kind: string,
): ClientRightbarResult {
  const tabActions = tabInfo?.tab?.actions
  if (typeof tabActions?.openTab === 'function') {
    try {
      tabActions.openTab(kind, { replaceTab: true })
      tabActions.close?.()
      return { ok: true, changed: true }
    } catch (error) {
      return { ok: false, error: errorMessageOf(error) }
    }
  }
  return openRightbarTab(ctx, kind)
}

/** Read real DSH `workspaces.initializeDefault()` return shape (`WorkspaceView | undefined`). */
export function resolveInitializedWorkspaceId(res: unknown): string | null {
  if (!res || typeof res !== 'object') return null
  const top = res as { readonly workspaceId?: unknown; readonly id?: unknown }
  if (typeof top.workspaceId === 'string' && top.workspaceId) return top.workspaceId
  if (typeof top.id === 'string' && top.id) return top.id
  return null
}

/** Format DSH `TypertRemoteClient` `{ code, message }` error objects without `[object Object]`. */
export function formatRemoteCommandError(err: unknown): string {
  return errorMessageOf(err)
}

function createShellModeSlotController(
  store: StandaloneShellStoreLike,
  shouldMount: (shellMode: string | undefined) => boolean,
  registerFn: () => (() => void) | void,
): () => void {
  let activeDispose: (() => void) | null = null
  let mounted = true
  const sync = () => {
    if (!mounted) return
    const active = shouldMount(store.getSnapshot().shellMode)
    if (active && activeDispose === null) {
      const disposed = registerFn()
      activeDispose = typeof disposed === 'function' ? disposed : () => {}
    } else if (!active && activeDispose !== null) {
      const d = activeDispose
      activeDispose = null
      d()
    }
  }
  sync()
  const off = store.subscribe(sync)
  return () => {
    mounted = false
    off()
    if (activeDispose !== null) {
      const d = activeDispose
      activeDispose = null
      d()
    }
  }
}

/**
 * Dynamic standalone-only registration guard. Ensures brand overrides, hero
 * marks, guide replacements, document title/favicon, permission lock, decision
 * desk, and config hub mount ONLY when `shellMode === 'standalone'` and clean
 * up completely in `shared` mode or on plugin dispose.
 */
export function createStandaloneSlotController(
  store: StandaloneShellStoreLike,
  registerFn: () => (() => void) | void,
): () => void {
  return createShellModeSlotController(store, (mode) => mode === 'standalone', registerFn)
}

/**
 * Symmetric shared-only registration guard. Mounts strictly when
 * `shellMode !== 'standalone'` and disposes immediately when entering
 * standalone mode (e.g. keeping `settings.section` summary only in shared DSH).
 */
export function createSharedOnlySlotController(
  store: StandaloneShellStoreLike,
  registerFn: () => (() => void) | void,
): () => void {
  return createShellModeSlotController(store, (mode) => mode !== 'standalone', registerFn)
}

function readStorage(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, value)
  } catch {
    /* private browsing / quota denied */
  }
}

/**
 * Standalone-only initial panel router & persistence controller.
 * - In `shared` mode: never calls `selectPanel` and never writes `lastMainView`.
 * - In `standalone` mode: decides once on boot whether to land on `panelId` or
 *   yield to DSH's native `UiWorkspaceService.restoreSelection()` when the user
 *   reloaded an active conversation. Only persists subsequent panel changes
 *   after the boot decision completes so mounting never clobbers the saved view.
 */
export function createMainViewPersistenceController(
  ctx: ClientHostContextLike,
  store: StandaloneShellStoreLike,
  panelId: string,
  configPanelIds: string | readonly string[],
): () => void {
  const validConfigPanels = Array.isArray(configPanelIds) ? configPanelIds : [configPanelIds]
  const legacyFallbackPanel = validConfigPanels[0] ?? panelId
  let bootDecided = false
  let mounted = true

  const persistCurrent = (activePanelId: string | null | undefined) => {
    if (!bootDecided || store.getSnapshot().shellMode !== 'standalone') return
    if (activePanelId === panelId) writeStorage(LAST_MAIN_VIEW_STORAGE_KEY, 'panel:deals')
    else if (typeof activePanelId === 'string' && validConfigPanels.includes(activePanelId)) {
      writeStorage(LAST_MAIN_VIEW_STORAGE_KEY, `panel:${activePanelId}`)
    } else if (activePanelId === null) writeStorage(LAST_MAIN_VIEW_STORAGE_KEY, 'conversation')
  }

  const tryBootRoute = () => {
    if (!mounted || bootDecided) return
    if (store.getSnapshot().shellMode !== 'standalone') return
    bootDecided = true
    const currentPanel = ctx.layout?.panelInfo?.getSnapshot?.().activePanelId
    if (currentPanel !== null && currentPanel !== undefined) {
      persistCurrent(currentPanel)
      return
    }
    const lastView = readStorage(LAST_MAIN_VIEW_STORAGE_KEY)
    const savedSession = readStorage(DSH_CURRENT_SESSION_STORAGE_KEY)
    if (lastView === 'conversation' && savedSession !== null && savedSession.trim() !== '') {
      // Yield to DSH's native UiWorkspaceService.restoreSelection() so Cmd+R keeps the active chat.
      return
    }
    if (lastView === 'panel:deals-config-hub') {
      ctx.layout?.selectPanel?.(legacyFallbackPanel)
      return
    }
    if (typeof lastView === 'string' && lastView.startsWith('panel:')) {
      const targetPanel = lastView.slice('panel:'.length)
      if (validConfigPanels.includes(targetPanel)) {
        ctx.layout?.selectPanel?.(targetPanel)
        return
      }
    }
    ctx.layout?.selectPanel?.(panelId)
  }

  tryBootRoute()
  const offStore = store.subscribe(tryBootRoute)
  const offPanel = typeof ctx.layout?.panelInfo?.subscribe === 'function'
    ? ctx.layout.panelInfo.subscribe(() => {
      const next = ctx.layout?.panelInfo?.getSnapshot?.().activePanelId
      persistCurrent(next)
    })
    : () => {}

  return () => {
    mounted = false
    offStore()
    offPanel()
  }
}

export function injectHostServices(
  ctx: ClientHostContextLike | null | undefined,
  deps: string[],
  fn: (scoped: ClientHostContextLike) => (() => void) | void,
): () => void {
  if (!ctx) return () => {}
  if (typeof ctx.inject === 'function') {
    const res = ctx.inject(deps, (scoped) => {
      const dispose = fn(scoped)
      if (typeof dispose === 'function' && typeof scoped.effect === 'function') {
        scoped.effect(() => dispose, `deals-butler: inject ${deps.join(',')}`)
      }
    })
    if (typeof res === 'function') return res
    if (res && typeof res === 'object' && typeof res.dispose === 'function') {
      return () => { res.dispose?.() }
    }
    return () => {}
  }
  const dispose = fn(ctx)
  return typeof dispose === 'function' ? dispose : () => {}
}
