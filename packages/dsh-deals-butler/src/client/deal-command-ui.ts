/**
 * Native DSH `commandUi.decorate({ name: 'deal', ... })` integration.
 *
 * Uses `decorate()` (never `register()`) because Host `deals-tools` owns the
 * `/deal` command descriptor. Strictly hidden in `shared` profiles and
 * non-`deals` sessions. Zero external dependencies, zero explicit `any`.
 */
import { isEnglishTranslator } from './handoff-prompts.ts'
import { formatRemoteCommandError } from './dsh-bridge.ts'

interface DealBlueprintSummaryLike {
  readonly id?: string
  readonly code?: string
  readonly nameZh?: string
  readonly nameEn?: string
  readonly summaryZh?: string
  readonly summaryEn?: string
  readonly customized?: boolean
}

interface DealWorkflowSummaryLike {
  readonly id?: string
  readonly title?: string
  readonly summary?: string
  readonly titleEn?: string
  readonly summaryEn?: string
}

interface DealSnapshotStoreLike {
  getSnapshot(): {
    readonly shellMode?: 'standalone' | 'shared'
    readonly snapshot?: {
      readonly ok?: boolean
      readonly archetypes?: {
        readonly blueprints?: readonly DealBlueprintSummaryLike[]
        readonly workflows?: readonly DealWorkflowSummaryLike[]
      } | null
    } | null
  }
}

interface SessionCtxLike {
  readonly sessionId?: string
}

interface SelectOptionLike {
  readonly id: string
  readonly label: string
  readonly badge?: string
  readonly detail?: string
  readonly group?: { readonly name: string; readonly label: string }
}

interface CommandUiServiceLike {
  decorate(decoration: {
    readonly name: string
    readonly available: (session: SessionCtxLike) => boolean
    readonly ui: {
      readonly kind: 'popupSelect'
      readonly searchLabels: () => { readonly placeholder: string; readonly empty: string; readonly noResults: string }
      readonly options: (session: SessionCtxLike, signal: AbortSignal) => Promise<readonly SelectOptionLike[]>
      readonly onSelect: (option: SelectOptionLike, session: SessionCtxLike) => Promise<void>
    }
  }): () => void
  dismiss(name: string): void
}

interface SessionsServiceLike {
  readonly list?: {
    getSnapshot?: () => {
      readonly byId?: Readonly<Record<string, { readonly projectionValues?: { readonly agentPreset?: string } }>>
    }
  }
}

interface RemoteCommandsServiceLike {
  readonly commands?: {
    readonly execute?: (sessionId: string, line: string, attachments?: readonly unknown[]) => Promise<unknown>
  }
}

interface CommandUiHostContextLike {
  readonly commandUi?: CommandUiServiceLike
  readonly sessions?: SessionsServiceLike
  readonly remote?: RemoteCommandsServiceLike
  readonly get?: (key: string) => unknown
  readonly inject?: (services: string[], callback: (scoped: CommandUiHostContextLike) => void) => unknown
  readonly effect?: (fn: () => unknown, label?: string) => unknown
}

export interface RegisterDealCommandUiDeps {
  readonly onLocalSelect?: (option: SelectOptionLike, session: SessionCtxLike) => void
}

const FALLBACK_ARCHETYPES: readonly DealBlueprintSummaryLike[] = [
  { id: 'fixed-delivery', code: '01', nameZh: '固定包干交付', nameEn: 'Fixed delivery', summaryZh: '总价包干交付项目', summaryEn: 'Fixed-price delivery' },
  { id: 'trade-epc', code: '02', nameZh: '设备集成贸易', nameEn: 'Trade & EPC', summaryZh: '垫资、返点与质保金', summaryEn: 'Rebates & retention' },
  { id: 'recurring-saas', code: '03', nameZh: '订阅运维', nameEn: 'Recurring SaaS', summaryZh: '回本周期与续费锁定', summaryEn: 'Payback & renewal' },
  { id: 'time-material', code: '04', nameZh: '按人月驻场', nameEn: 'Time & materials', summaryZh: '人月费率与空窗率', summaryEn: 'Rates & idle buffer' },
  { id: 'milestone-mfg', code: '05', nameZh: '定制生产', nameEn: 'Custom manufacturing', summaryZh: '开模费、良率与起订量', summaryEn: 'NRE, scrap & MOQ' },
  { id: 'composite', code: '06A', nameZh: '混合拆包', nameEn: 'Composite deal', summaryZh: '拆包算实锁口径', summaryEn: 'Locked sub-packages' },
  { id: 'general-fallback', code: '06B', nameZh: '通用兜底', nameEn: 'General fallback', summaryZh: '补齐依据前保守判断', summaryEn: 'Conservative fallback' },
]

function isDealsSession(
  ctx: CommandUiHostContextLike,
  store: DealSnapshotStoreLike,
  session: SessionCtxLike,
): boolean {
  const state = store.getSnapshot()
  if (state.shellMode !== 'standalone') return false
  const sid = session?.sessionId
  if (!sid) return false
  const sessions = (ctx.get?.('sessions') ?? ctx.sessions) as SessionsServiceLike | undefined
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || !Object.hasOwn(byId, sid)) return false
  return byId[sid]?.projectionValues?.agentPreset === 'deals'
}

export function registerDealCommandUi(
  ctx: CommandUiHostContextLike,
  store: DealSnapshotStoreLike,
  t: (key: string) => string,
  deps: RegisterDealCommandUiDeps = {},
): boolean {
  const attach = (commandUi: CommandUiServiceLike, scopeCtx: CommandUiHostContextLike) => {
    const dispose = commandUi.decorate({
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
          const out: SelectOptionLike[] = []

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
          const remote = (scopeCtx.get?.('remote') ?? ctx.get?.('remote') ?? ctx.remote) as RemoteCommandsServiceLike | undefined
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
    })
    if (typeof scopeCtx.effect === 'function' && typeof dispose === 'function') {
      scopeCtx.effect(() => dispose, 'deals-butler: /deal command popupSelect')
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
