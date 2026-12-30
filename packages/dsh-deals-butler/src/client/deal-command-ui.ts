/**
 * Native DSH `commandUi` integration:
 * - Uses `decorate({ name: 'deal', ... })` because Host `deals-tools` owns `/deal`.
 * - Uses `register()` for pure-client V10 boss-friendly `+` menu commands
 *   (`deals-weekly`, `deals-sandbox`, `deals-anchor`, conditional `deals-sources`).
 * Strictly hidden in `shared` profiles and non-`deals` sessions.
 * Zero external dependencies, zero explicit `any`.
 */
import { buildAnchorOptions } from '../engine/session-matter-core.ts'
import type { ClientHostContextLike, ClientSnapshotLike } from './client-types.ts'
import type { SessionStore } from './session-store/index.ts'
import { buildWeeklyCheckinPrompt, formatAnchorMention, isEnglishTranslator } from './handoff-prompts.ts'
import { formatRemoteCommandError, openRightbarTab } from './dsh-bridge.ts'
import { insertDraftWithFeedback } from './interaction-primitives.ts'

type DealBlueprintSummary = NonNullable<NonNullable<ClientSnapshotLike['archetypes']>['blueprints']>[number]
type DealSnapshotStore = {
  getSnapshot(): Partial<Pick<ReturnType<SessionStore['getSnapshot']>, 'shellMode' | 'snapshot' | 'seamExtensions'>>
  setPendingSeedPrompt?: SessionStore['setPendingSeedPrompt']
}

interface SessionRef {
  readonly sessionId?: string
}

interface SelectOption {
  readonly id: string
  readonly label: string
  readonly badge?: string
  readonly detail?: string
  readonly group?: { readonly name: string; readonly label: string }
}

interface CommandContribution {
  readonly name: string
  readonly label?: () => string
  readonly description?: () => string
  readonly available: (session: SessionRef) => boolean
  readonly ui:
    | {
      readonly kind: 'action'
      readonly run: (session: SessionRef) => void
    }
    | {
      readonly kind: 'popupSelect'
      readonly searchLabels: () => { readonly placeholder: string; readonly empty: string; readonly noResults: string }
      readonly options: (session: SessionRef, signal: AbortSignal) => Promise<readonly SelectOption[]>
      readonly onSelect: (option: SelectOption, session: SessionRef) => Promise<void>
    }
}

interface CommandUiService {
  register?(contribution: CommandContribution): () => void
  decorate(decoration: {
    readonly name: string
    readonly available: (session: SessionRef) => boolean
    readonly ui: {
      readonly kind: 'popupSelect'
      readonly searchLabels: () => { readonly placeholder: string; readonly empty: string; readonly noResults: string }
      readonly options: (session: SessionRef, signal: AbortSignal) => Promise<readonly SelectOption[]>
      readonly onSelect: (option: SelectOption, session: SessionRef) => Promise<void>
    }
  }): () => void
  dismiss(name: string): void
}

interface RemoteCommandsService {
  readonly commands?: {
    readonly execute?: (sessionId: string, line: string, attachments?: readonly unknown[]) => Promise<unknown>
  }
}

type CommandUiHostContext = Pick<ClientHostContextLike, 'sessions' | 'conversation' | 'sidebarRight' | 'get' | 'effect'> & {
  readonly commandUi?: CommandUiService
  readonly remote?: RemoteCommandsService
  readonly inject?: (services: string[], callback: (scoped: CommandUiHostContext) => void) => unknown
}

export interface RegisterDealCommandUiDeps {
  readonly onLocalSelect?: (option: SelectOption, session: SessionRef) => void
  readonly connectorStore?: { readonly resetTurnSources?: (sessionId?: string) => void }
}

const FALLBACK_ARCHETYPES: readonly DealBlueprintSummary[] = [
  { id: 'fixed-delivery', code: '01', nameZh: '固定包干交付', nameEn: 'Fixed delivery', summaryZh: '总价包干交付项目', summaryEn: 'Fixed-price delivery' },
  { id: 'trade-epc', code: '02', nameZh: '设备集成贸易', nameEn: 'Trade & EPC', summaryZh: '垫资、返点与质保金', summaryEn: 'Rebates & retention' },
  { id: 'recurring-saas', code: '03', nameZh: '订阅运维', nameEn: 'Recurring SaaS', summaryZh: '回本周期与续费锁定', summaryEn: 'Payback & renewal' },
  { id: 'time-material', code: '04', nameZh: '按人月驻场', nameEn: 'Time & materials', summaryZh: '人月费率与空窗率', summaryEn: 'Rates & idle buffer' },
  { id: 'milestone-mfg', code: '05', nameZh: '定制生产', nameEn: 'Custom manufacturing', summaryZh: '开模费、良率与起订量', summaryEn: 'NRE, scrap & MOQ' },
  { id: 'composite', code: '06A', nameZh: '混合拆包', nameEn: 'Composite deal', summaryZh: '拆包算实锁口径', summaryEn: 'Locked sub-packages' },
  { id: 'general-fallback', code: '06B', nameZh: '通用兜底', nameEn: 'General fallback', summaryZh: '补齐依据前保守判断', summaryEn: 'Conservative fallback' },
]

function isDealsSession(
  ctx: CommandUiHostContext,
  store: DealSnapshotStore,
  session: SessionRef,
): boolean {
  const state = store.getSnapshot()
  if (state.shellMode !== 'standalone') return false
  const sid = session?.sessionId
  if (!sid) return false
  const sessions = (ctx.get?.('sessions') ?? ctx.sessions) as ClientHostContextLike['sessions'] | undefined
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || !Object.hasOwn(byId, sid)) return false
  const proj = byId[sid]?.projectionValues as { readonly agentPreset?: unknown } | undefined
  return proj?.agentPreset === 'deals'
}

export function registerDealCommandUi(
  ctx: CommandUiHostContext,
  store: DealSnapshotStore,
  t: (key: string) => string,
  deps: RegisterDealCommandUiDeps = {},
): boolean {
  const attach = (commandUi: CommandUiService, scopeCtx: CommandUiHostContext) => {
    const disposers: Array<() => void> = []
    disposers.push(commandUi.decorate({
      name: 'deal',
      available: (session) => isDealsSession(ctx, store, session),
      ui: {
        kind: 'popupSelect',
        searchLabels: () => ({
          placeholder: t('dealCommand.placeholder'),
          empty: t('dealCommand.empty'),
          noResults: t('dealCommand.noResults'),
        }),
        options: async (_session, signal) => {
          if (signal?.aborted) return []
          const en = isEnglishTranslator(t)
          const archData = store.getSnapshot().snapshot?.archetypes
          const blueprints = Array.isArray(archData?.blueprints) && archData.blueprints.length > 0
            ? archData.blueprints
            : FALLBACK_ARCHETYPES
          const workflows = Array.isArray(archData?.workflows) ? archData.workflows : []

          const archGroup = { name: 'archetypes', label: t('dealCommand.groupArchetypes') }
          const wfGroup = { name: 'workflows', label: t('dealCommand.groupWorkflows') }
          const out: SelectOption[] = []

          for (const bp of blueprints) {
            if (!bp.id) continue
            const baseLabel = en ? (bp.nameEn || bp.nameZh || bp.id) : (bp.nameZh || bp.nameEn || bp.id)
            const detail = en ? (bp.summaryEn || bp.summaryZh || '') : (bp.summaryZh || bp.summaryEn || '')
            out.push({
              id: `arch:${bp.id}`,
              label: bp.code ? `${bp.code} ${baseLabel}` : baseLabel,
              badge: bp.customized ? t('dealCommand.badgeCustom') : t('dealCommand.badgeDefault'),
              ...(detail ? { detail } : {}),
              group: archGroup,
            })
          }

          for (const wf of workflows) {
            if (!wf.id) continue
            let label = wf.title || wf.id
            let detail = wf.summary || ''
            if (en) {
              const labelKey = `dealCommand.workflows.${wf.id}.label`
              const detailKey = `dealCommand.workflows.${wf.id}.detail`
              const locLabel = t(labelKey)
              const locDetail = t(detailKey)
              label = locLabel && locLabel !== labelKey
                ? locLabel
                : (wf.titleEn || wf.title || wf.id)
              detail = locDetail && locDetail !== detailKey
                ? locDetail
                : (wf.summaryEn || wf.summary || '')
            }
            out.push({
              id: `wf:${wf.id}`,
              label,
              ...(detail ? { detail } : {}),
              group: wfGroup,
            })
          }

          return out
        },
        onSelect: async (option, session) => {
          const rawId = option.id
          const target = rawId.startsWith('arch:')
            ? rawId.slice(5)
            : rawId.startsWith('wf:')
              ? rawId
              : rawId
          const remote = (scopeCtx.get?.('remote') ?? ctx.get?.('remote') ?? ctx.remote) as RemoteCommandsService | undefined
          const sid = session?.sessionId
          if (!sid || typeof remote?.commands?.execute !== 'function') {
            if (typeof deps.onLocalSelect === 'function') {
              deps.onLocalSelect(option, session)
              return
            }
            throw new Error('deal command unavailable')
          }
          const res = await remote.commands.execute(sid, `/deal ${target}`, [])
          // DSH TypertRemoteClient returns `{ ok, value?, error? }` without throwing.
          if (res && typeof res === 'object' && 'ok' in res) {
            const rr = res as { readonly ok?: boolean; readonly value?: unknown; readonly error?: unknown }
            if (rr.ok === false || rr.value === undefined) {
              throw new Error(rr.error ? formatRemoteCommandError(rr.error) : 'deal command failed')
            }
          }
          // Intentionally do NOT call commandUi.dismiss('deal') here:
          // PopupSelectController.settle() consumes the `/deal` composer token only
          // when this binding stays active until onSelect resolves.
        },
      },
    }))

    if (typeof commandUi.register === 'function') {
      const register = commandUi.register.bind(commandUi)
      const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
      disposers.push(() => {
        for (const handle of pendingTimers) clearTimeout(handle)
        pendingTimers.clear()
      })
      // Build lazily inside event handlers so Cordis service getters are never read eagerly during attach().
      const makeHostCtx = (): ClientHostContextLike => ({
        sessions: typeof ctx.get === 'function' ? undefined : ctx.sessions,
        conversation: typeof ctx.get === 'function' ? undefined : ctx.conversation,
        sidebarRight: typeof ctx.get === 'function' ? undefined : ctx.sidebarRight,
        ...(typeof ctx.get === 'function' ? { get: (key: string) => ctx.get!(key) } : {}),
        ...(typeof ctx.effect === 'function' ? { effect: (fn: () => (() => void) | void, name?: string) => ctx.effect!(fn, name) } : {}),
      })
      const insertIntoSession = (sessionId: string | undefined, text: string, mode: 'replace' | 'append' = 'append') => {
        if (!sessionId) return
        insertDraftWithFeedback(makeHostCtx(), store, {
          sessionId,
          text,
          mode,
        })
      }

      disposers.push(register({
        name: 'deals-weekly',
        label: () => t('cmdWeeklyLabel'),
        description: () => t('menuCmdWeeklyDesc'),
        available: (session) => isDealsSession(ctx, store, session),
        ui: {
          kind: 'action',
          run: (session) => {
            // Match pre-V10 setDraft behavior so clicking always yields a leading `/deals-weekly ...` command.
            insertIntoSession(session?.sessionId, buildWeeklyCheckinPrompt(t), 'replace')
          },
        },
      }))

      disposers.push(register({
        name: 'deals-sandbox',
        label: () => t('cmdSandboxLabel'),
        description: () => t('menuCmdSandboxDesc'),
        available: (session) => isDealsSession(ctx, store, session),
        ui: {
          kind: 'action',
          run: () => {
            openRightbarTab(makeHostCtx(), 'deals-sandbox')
          },
        },
      }))

      disposers.push(register({
        name: 'deals-anchor',
        label: () => t('cmdAnchorLabel'),
        description: () => t('cmdAnchorDesc'),
        available: (session) => isDealsSession(ctx, store, session),
        ui: {
          kind: 'popupSelect',
          searchLabels: () => ({
            placeholder: t('cmdAnchorPlaceholder'),
            empty: t('cmdAnchorEmpty'),
            noResults: t('cmdAnchorNoResults'),
          }),
          options: async (_session, signal) => {
            if (signal?.aborted) return []
            const snap = store.getSnapshot().snapshot
            if (!snap?.ok) return []
            return buildAnchorOptions(snap).slice(0, 20).map((opt) => ({
              id: opt.id,
              label: opt.shortLabel,
              detail: opt.meta,
            }))
          },
          onSelect: async (option, session) => {
            // Defer draft append past PopupSelectController.settle()'s consume(segment)
            // so the trigger token consumption cannot collide with the appended mention draftRev.
            const mention = formatAnchorMention(t, option.label, option.id)
            const sid = session?.sessionId
            if (typeof setTimeout === 'function') {
              const handle = setTimeout(() => {
                pendingTimers.delete(handle)
                insertIntoSession(sid, mention)
              }, 0)
              pendingTimers.add(handle)
            } else {
              insertIntoSession(sid, mention)
            }
          },
        },
      }))

      disposers.push(register({
        name: 'deals-sources',
        label: () => t('cmdSourcesLabel'),
        description: () => t('cmdSourcesDesc'),
        available: (session) => {
          if (!isDealsSession(ctx, store, session)) return false
          const items = store.getSnapshot().seamExtensions?.inputMenuSourcesSection?.items
          return Array.isArray(items) && items.length > 0
        },
        ui: {
          kind: 'popupSelect',
          searchLabels: () => ({
            placeholder: t('cmdSourcesPlaceholder'),
            empty: t('cmdSourcesEmpty'),
            noResults: t('cmdSourcesNoResults'),
          }),
          options: async (session, signal) => {
            if (signal?.aborted) return []
            const sid = session?.sessionId
            const items = store.getSnapshot().seamExtensions?.inputMenuSourcesSection?.items ?? []
            const isItemChecked = (item: (typeof items)[number]): boolean => (
              typeof item.isCheckedForSession === 'function' ? item.isCheckedForSession(sid) : item.checked === true
            )
            const out: SelectOption[] = items.map((item) => ({
              id: item.id,
              label: item.label,
              badge: isItemChecked(item) ? t('cmdSourceBadgeOn') : t('cmdSourceBadgeOff'),
              ...(item.description ? { detail: item.description } : {}),
            }))
            if (items.some((item) => !isItemChecked(item) && !item.disabled) && typeof deps.connectorStore?.resetTurnSources === 'function') {
              out.push({
                id: '__reset__',
                label: t('cmdSourcesReset'),
              })
            }
            return out
          },
          onSelect: async (option, session) => {
            if (option.id === '__reset__') {
              deps.connectorStore?.resetTurnSources?.(session?.sessionId)
              return
            }
            const items = store.getSnapshot().seamExtensions?.inputMenuSourcesSection?.items ?? []
            const hit = items.find((item) => item.id === option.id)
            if (hit && !hit.disabled) hit.onSelect(session?.sessionId)
          },
        },
      }))
    }

    const disposeAll = () => {
      for (const d of disposers.splice(0)) {
        if (typeof d === 'function') d()
      }
    }
    if (typeof scopeCtx.effect === 'function') {
      scopeCtx.effect(() => disposeAll, 'deals-butler: commandUi entries')
    }
  }

  if (typeof ctx?.inject === 'function') {
    let attached = false
    ctx.inject(['commandUi'], (scoped) => {
      if (attached) return
      if (scoped.commandUi && typeof scoped.commandUi.decorate === 'function') {
        attach(scoped.commandUi, scoped)
        attached = true
      }
    })
    return attached
  }
  if (ctx?.commandUi && typeof ctx.commandUi.decorate === 'function') {
    attach(ctx.commandUi, ctx)
    return true
  }
  return false
}
