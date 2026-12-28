import type { ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'
import { formatBpsBig, formatCentsBig, formatPersonDays } from '../engine/quote-core.ts'

interface BridgeStatusLike {
  readonly ok?: boolean
  readonly code?: string
  readonly message?: string
}

interface WorkspaceItemLike {
  readonly path?: string
  readonly workspaceId?: string
  readonly id?: string
}

interface WorkspacesServiceLike {
  readonly list?: { getSnapshot?: () => { readonly items?: readonly WorkspaceItemLike[] } }
  readonly create?: (input: { readonly path: string }) => Promise<WorkspaceItemLike | null | undefined>
}

interface UiWorkspaceServiceLike {
  readonly startSession?: (workspaceId: string, options: {
    agentPreset: string
    prompt?: string
    whenDraftExists?: 'keep' | 'append' | 'replace'
  }) => void
}

function normalizePath(value: string): string {
  const s = String(value ?? '').trim().replace(/\\/g, '/')
  if (s === '') return ''
  const trimmed = s.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

export function formatBridgeStatusMessage(t: (key: string) => string, status: BridgeStatusLike | null | undefined): string {
  if (!status || status.ok) return ''
  switch (status.code) {
    case 'UI_WORKSPACE_UNAVAILABLE': return t('bridgeErrUnavailable')
    case 'WORKSPACE_UNSAFE_ROOT': return t('bridgeErrUnsafeRoot')
    case 'WORKSPACE_CREATE_FAILED': return t('bridgeErrCreateFailed')
    case 'WORKSPACE_MISMATCH': return t('bridgeErrMismatch')
    default: return t('bridgeErrMismatch')
  }
}

export async function launchDealsSession({
  workspaces,
  uiWorkspace,
  binding,
  prompt,
  whenDraftExists = 'keep',
}: {
  workspaces: WorkspacesServiceLike | null | undefined
  uiWorkspace: UiWorkspaceServiceLike | null | undefined
  binding: {
    dataDir: string
    sharedViaEnv: boolean
    expectedWorkspaceDir: string
    autoCreateAllowed?: boolean
  } | null | undefined
  prompt?: string
  whenDraftExists?: 'keep' | 'append' | 'replace'
}): Promise<{ ok: true; workspaceId: string } | { ok: false; code: string; message: string }> {
  if (!uiWorkspace || typeof uiWorkspace.startSession !== 'function') {
    return { ok: false, code: 'UI_WORKSPACE_UNAVAILABLE', message: '当前宿主不支持从首页打开会话。' }
  }
  const expected = normalizePath(binding?.expectedWorkspaceDir ?? '')
  if (expected === '') {
    return {
      ok: false,
      code: 'WORKSPACE_MISMATCH',
      message: '缺少有效的数据目录绑定，已阻止跳转到会话。',
    }
  }
  const listSnap = workspaces?.list?.getSnapshot?.()
  const items: readonly WorkspaceItemLike[] = Array.isArray(listSnap?.items) ? listSnap.items : []
  let matched: WorkspaceItemLike | null | undefined = items.find((ws) => normalizePath(ws?.path ?? '') === expected)

  if (!matched) {
    if (binding?.autoCreateAllowed === false || expected === '/') {
      return {
        ok: false,
        code: 'WORKSPACE_UNSAFE_ROOT',
        message: '数据目录对应的工作区路径为高危根目录或家目录，已拒绝自动创建工作区；请先在专用业务子目录中配置 DEALS_DATA_DIR。',
      }
    }
    if (binding?.sharedViaEnv && typeof workspaces?.create === 'function') {
      try {
        matched = await workspaces.create({ path: binding.expectedWorkspaceDir })
      } catch (err) {
        return {
          ok: false,
          code: 'WORKSPACE_CREATE_FAILED',
          message: err instanceof Error ? err.message : String(err),
        }
      }
      if (!matched || typeof (matched.workspaceId ?? matched.id) !== 'string' || (matched.workspaceId ?? matched.id) === '') {
        return {
          ok: false,
          code: 'WORKSPACE_CREATE_FAILED',
          message: '创建工作区未返回有效工作区 ID。',
        }
      }
    } else {
      return {
        ok: false,
        code: 'WORKSPACE_MISMATCH',
        message: `当前数据目录（${binding?.dataDir ?? '未知'}）尚未绑定为工作区；已阻止跳转到错误目录的会话。`,
      }
    }
  }

  const workspaceId = matched.workspaceId ?? matched.id ?? ''
  const startOptions: { agentPreset: string; prompt?: string; whenDraftExists?: 'keep' | 'append' | 'replace' } = { agentPreset: 'deals' }
  if (typeof prompt === 'string' && prompt !== '') {
    startOptions.prompt = prompt
    startOptions.whenDraftExists = whenDraftExists
  }
  uiWorkspace.startSession(workspaceId, startOptions)
  return { ok: true, workspaceId }
}

interface QuoteHandoffLike {
  readonly customer?: string
  readonly quoteId?: string
  readonly project?: string
}

interface QuoteEvalResultLike {
  readonly sim?: {
    readonly verdict?: string
    readonly input?: {
      readonly quoteAmountCents?: number | bigint | null
      readonly advanceRatioBps?: number | bigint | null
      readonly personDaysHundredths?: number | null
      readonly warrantyYears?: number | null
      readonly fundingDays?: number | null
    }
  }
  readonly base?: {
    readonly verdict?: string
    readonly trueMarginBps?: number | bigint | null
    readonly costs?: { readonly grossMarginBps?: number | bigint | null }
  }
}

interface FreshnessLike {
  readonly lagDays?: number
}

interface DealHandoffLike {
  readonly name?: string
  readonly opportunityId?: string
}

export function buildQuoteHandoffPrompt(quote: QuoteHandoffLike | null | undefined, evalResult: QuoteEvalResultLike | null | undefined, freshness?: FreshnessLike | null): string {
  const lag = typeof freshness?.lagDays === 'number' && freshness.lagDays > 0 ? `\n[数据滞后提示：L1 原始资料距今已滞后 ${freshness.lagDays} 天]\n` : ''
  const sim = evalResult?.sim
  const base = evalResult?.base
  const baseMarginBps = base?.costs?.grossMarginBps ?? base?.trueMarginBps
  const titlePrefix = quote?.customer
    ? `${quote.customer}（${quote?.quoteId ?? ''}）`
    : `${quote?.quoteId ?? ''}（${quote?.project ?? ''}）`
  return [
    `${titlePrefix}报价核查：${lag}`,
    `- 原报价真实毛利：${formatBpsBig(baseMarginBps)}（结论：${base?.verdict ?? '—'}）`,
    `- 沙盒推演报价：${formatCentsBig(sim?.input?.quoteAmountCents, true)}，首付 ${formatBpsBig(sim?.input?.advanceRatioBps)}，人天 ${formatPersonDays(sim?.input?.personDaysHundredths)}，质保 ${typeof sim?.input?.warrantyYears === 'number' && Number.isFinite(sim.input.warrantyYears) ? `${sim.input.warrantyYears} 年` : '待核实'}，垫资 ${typeof sim?.input?.fundingDays === 'number' && Number.isFinite(sim.input.fundingDays) ? `${sim.input.fundingDays} 天` : '待核实'}`,
    `- 推演结论：${sim?.verdict ?? '—'}（请按只读口径给出谈判优先级与原文依据，不修改原报价单）`,
  ].join('\n')
}

export function buildDealHandoffPrompt(deal: DealHandoffLike | null | undefined, freshness?: FreshnessLike | null): string {
  const lag = typeof freshness?.lagDays === 'number' && freshness.lagDays > 0 ? `（注意：L1 资料已滞后 ${freshness.lagDays} 天）` : ''
  const titlePrefix = deal?.name
    ? `${deal.name}（${deal?.opportunityId ?? ''}）`
    : `${deal?.opportunityId ?? ''}`
  return `${titlePrefix}风险复核${lag}：请按只读口径核查健康度与原文证据，列出本周最该核实的问题。`
}

export function createSessionBridge(_React: ReactLike, ui: UiPrimitives) {
  const { h, Badge, Icon } = ui

  function RhythmView({ t, data, onLaunchPrompt, bridgeStatus }: {
    t: TranslatorFn
    data: UnknownRecord | null | undefined
    onLaunchPrompt: (prompt: string) => void
    bridgeStatus?: BridgeStatusLike | null
  }) {
    const slots = [
      {
        id: 'monday',
        when: t('rhythmMondayWhen'),
        title: t('rhythmMondayTitle'),
        desc: t('rhythmMondayDesc'),
        checks: t('rhythmMondayChecks'),
        prompt: '/deals-weekly 请按周一晨检口径执行本周只读巡检，先调用 deals_scan，再给三问摘要和待拍板事项。',
      },
      {
        id: 'wednesday',
        when: t('rhythmWednesdayWhen'),
        title: t('rhythmWednesdayTitle'),
        desc: t('rhythmWednesdayDesc'),
        checks: t('rhythmWednesdayChecks'),
        prompt: '/deals-weekly 请按周中复核口径检查红黄灯商机与最新 L1 资料变化，标注所有待核实项。',
      },
      {
        id: 'friday',
        when: t('rhythmFridayWhen'),
        title: t('rhythmFridayTitle'),
        desc: t('rhythmFridayDesc'),
        checks: t('rhythmFridayChecks'),
        prompt: '/deals-weekly 请按周五复盘口径总结本周变化，并提示我是否需要写入本周本地快照。',
      },
    ]

    return h('div', { className: 'dbt-rhythm-view' },
      h('div', { className: 'dbt-panel-card' },
        h('div', { className: 'dbt-sandbox-head' },
          h('div', null,
            h('h2', { className: 'dbt-q-label', style: { margin: 0 } }, t('rhythmTitle')),
            h('p', { className: 'dbt-detail-note', style: { marginTop: 4 } }, t('rhythmDesc')),
          ),
          data?.ok ? h(Badge, { tone: 'neutral' }, `${t('rhythmContextPrefix')} · ${data.quarter ?? ''} · ${data.asOf ?? ''}`) : null,
        ),
        (() => {
          if (!bridgeStatus) return null
          const msg = formatBridgeStatusMessage(t, bridgeStatus)
          if (!msg) return null
          return h('div', {
            className: `dbt-sandbox-banner ${bridgeStatus.ok ? 'ok' : 'invalid'}`,
            role: bridgeStatus.ok ? 'status' : 'alert',
          }, msg)
        })(),
      ),
      h('div', { className: 'dbt-rhythm-grid' },
        slots.map((slot) => h('article', { key: slot.id, className: 'dbt-rhythm-card' },
          h('div', { className: 'dbt-rhythm-card-top' },
            h(Badge, { tone: 'brand' }, slot.when),
          ),
          h('h3', { className: 'dbt-alert-title' }, slot.title),
          h('p', { className: 'dbt-alert-summary' }, slot.desc),
          h('ul', { className: 'dbt-rhythm-checks' },
            String(slot.checks || '').split(' · ').filter(Boolean).map((line, i) => h('li', { key: i }, line)),
          ),
          h('div', { className: 'dbt-alert-actions' },
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              disabled: !data?.ok,
              onClick: () => onLaunchPrompt(slot.prompt),
            }, h(Icon, { name: 'calendar', size: 14 }), t('rhythmPrefillBtn')),
          ),
        )),
      ),
    )
  }

  return { RhythmView }
}
