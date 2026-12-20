import { formatBpsBig, formatCentsBig, formatPersonDays } from '../engine/quote-core.ts'

function normalizePath(value: string): string {
  const s = String(value ?? '').trim().replace(/\\/g, '/')
  if (s === '') return ''
  const trimmed = s.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

export function formatBridgeStatusMessage(t: (key: string) => string, status: any): string {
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
  workspaces: any
  uiWorkspace: any
  binding: {
    dataDir: string
    sharedViaEnv: boolean
    expectedWorkspaceDir: string
    autoCreateAllowed?: boolean
  } | null | undefined
  prompt: string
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
  const items: any[] = Array.isArray(listSnap?.items) ? listSnap.items : []
  let matched = items.find((ws: any) => normalizePath(ws?.path ?? '') === expected)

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

  const workspaceId = matched.workspaceId ?? matched.id
  uiWorkspace.startSession(workspaceId, {
    agentPreset: 'deals',
    prompt,
    whenDraftExists,
  })
  return { ok: true, workspaceId }
}

export function buildQuoteHandoffPrompt(quote: any, evalResult: any, freshness?: any): string {
  const lag = freshness?.lagDays > 0 ? `\n[数据滞后提示：L1 原始资料距今已滞后 ${freshness.lagDays} 天]\n` : ''
  const sim = evalResult?.sim
  const base = evalResult?.base
  return [
    `请用「生意管家」只读核查报价 ${quote?.quoteId ?? ''}（${quote?.project ?? ''}）：${lag}`,
    `- 原报价真实毛利：${formatBpsBig(base?.costs?.grossMarginBps)}（结论：${base?.verdict ?? '—'}）`,
    `- 沙盒推演报价：${formatCentsBig(sim?.input?.quoteAmountCents, true)}，首付 ${formatBpsBig(sim?.input?.advanceRatioBps)}，人天 ${formatPersonDays(sim?.input?.personDaysHundredths)}，质保 ${sim?.input?.warrantyYears ?? 0} 年，垫资 ${sim?.input?.fundingDays ?? 0} 天`,
    `- 推演结论：${sim?.verdict ?? '—'}（不修改原报价单，请给出谈判优先级与原文依据）`,
  ].join('\n')
}

export function buildDealHandoffPrompt(deal: any, freshness?: any): string {
  const lag = freshness?.lagDays > 0 ? `（注意：L1 资料已滞后 ${freshness.lagDays} 天）` : ''
  return `请用「生意管家」只读复核商机 ${deal?.opportunityId ?? ''}（${deal?.name ?? ''}）的健康度与原文证据${lag}，并列出需要我本周核实的问题。`
}

export function createSessionBridge(React: any, ui: any) {
  const { h, Badge, Icon } = ui

  function RhythmView({ t, data, onLaunchPrompt, draftMode, onDraftModeChange, bridgeStatus }: any) {
    const slots = [
      {
        id: 'monday',
        when: t('rhythmMondayWhen'),
        title: t('rhythmMondayTitle'),
        desc: t('rhythmMondayDesc'),
        prompt: '/deals-weekly 请按周一晨检口径执行本周只读巡检，先调用 deals_scan，再给三问摘要和待拍板事项。',
      },
      {
        id: 'wednesday',
        when: t('rhythmWednesdayWhen'),
        title: t('rhythmWednesdayTitle'),
        desc: t('rhythmWednesdayDesc'),
        prompt: '/deals-weekly 请按周中复核口径检查红黄灯商机与最新 L1 资料变化，标注所有待核实项。',
      },
      {
        id: 'friday',
        when: t('rhythmFridayWhen'),
        title: t('rhythmFridayTitle'),
        desc: t('rhythmFridayDesc'),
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
          h('label', { className: 'dbt-draft-mode' },
            t('draftModeLabel'),
            h('select', {
              className: 'dbt-input',
              style: { width: 'auto', padding: '3px 6px', fontSize: 'var(--dbt-fs-11)', marginLeft: 6 },
              value: draftMode,
              onChange: (e: any) => onDraftModeChange(e.target.value),
            },
              h('option', { value: 'keep' }, t('draftModeKeep')),
              h('option', { value: 'append' }, t('draftModeAppend')),
              h('option', { value: 'replace' }, t('draftModeReplace')),
            ),
          ),
        ),
        bridgeStatus ? h('div', {
          className: `dbt-sandbox-banner ${bridgeStatus.ok ? '' : 'invalid'}`,
          role: bridgeStatus.ok ? 'status' : 'alert',
        }, formatBridgeStatusMessage(t, bridgeStatus)) : null,
      ),
      h('div', { className: 'dbt-rhythm-grid' },
        slots.map((slot) => h('article', { key: slot.id, className: 'dbt-rhythm-card' },
          h(Badge, { tone: 'neutral' }, slot.when),
          h('h3', { className: 'dbt-alert-title' }, slot.title),
          h('p', { className: 'dbt-alert-summary' }, slot.desc),
          h('div', { className: 'dbt-alert-actions' },
            h('button', {
              type: 'button',
              className: 'dbt-btn',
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
