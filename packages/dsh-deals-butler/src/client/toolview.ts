import { buildSessionFileAddress } from './cockpit-seams.ts'
import { isDealCanvasMeta } from '../engine/deal-canvas-core.ts'

export const EVIDENCE_TAB_ID = '@local/dsh-deals-butler/evidence'
export const EVIDENCE_TAB_KIND = 'deals-evidence'

export function createToolviewModule(React: any, ui: any, OriginalContent: any, ctxRef?: any, fusionStore?: any, DealCanvasPanel?: any) {
  const { h, Badge, ConfidenceBadge, Icon } = ui
  const { useEffect, useState } = React

  function fallbackText(block: any): string {
    const content = Array.isArray(block?.content) ? block.content : []
    const text = content
      .filter((part: any) => part && part.type === 'text' && typeof part.text === 'string')
      .map((part: any) => part.text)
      .join('\n')
    return text || ''
  }

  function createDealsToolView(ctx: any, defaultTitleKey: string) {
    return function DealsToolView(props: any) {
      const t = props?.t ?? ((k: string) => k)
      const phase = props?.phase ?? 'result'
      const block = props?.block
      if (phase === 'preparing' || phase === 'start') {
        return h('div', { className: 'dbt-tv-card dbt-tv-pending' },
          h('strong', null, t(defaultTitleKey)),
          ' · ',
          t('loading'),
        )
      }
      const meta = block?.meta
      const isError = block?.isError === true
      const validMeta = !isError
        && meta !== null
        && typeof meta === 'object'
        && meta.schemaVersion === 1
        && Array.isArray(meta.rows)
      if (!validMeta) {
        const text = fallbackText(block)
        return h('div', { className: `dbt-tv-card${isError ? ' dbt-tv-error' : ''}` },
          h('div', { className: 'dbt-tv-head' },
            h('strong', null, t(defaultTitleKey)),
            h(Badge, { tone: isError ? 'danger' : 'muted' }, isError ? t('loadFailed') : t('toolviewFallback')),
          ),
          text ? h('pre', { className: 'dbt-tv-fallback' }, text) : null,
        )
      }

      const chips = Array.isArray(meta.evidenceChips) ? meta.evidenceChips : []
      const compatible = meta.evidenceRouteCompatible === true
      const sidebarRight = ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight

      const openEvidenceChip = (chip: any) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot
        sidebarRight.openContent(
          EVIDENCE_TAB_KIND,
          {
            evidenceId: chip.evidenceId,
            asOf: meta.asOf,
            quarter: meta.quarter,
            file: chip.file,
            locator: chip.locator,
            excerpt: chip.excerpt,
            workspaceDir: snap?.dataDir ?? snap?.workspaceBinding?.dataDir,
          },
          { key: chip.evidenceId },
        )
      }

      const compareRows = Array.isArray(meta.compareRows) ? meta.compareRows.slice(0, 4) : []
      return h('div', { className: 'dbt-tv-card', 'data-toolview': props?.toolName ?? meta.kind },
        h('div', { className: 'dbt-tv-head' },
          h('strong', null, t(defaultTitleKey)),
          meta.confidence ? h(ConfidenceBadge, { value: meta.confidence, t }) : null,
          meta.asOf ? h('span', { className: 'dbt-tv-meta' }, meta.asOf) : null,
          meta.quarter ? h('span', { className: 'dbt-tv-meta' }, meta.quarter) : null,
        ),
        meta.headline ? h('p', { className: 'dbt-tv-headline' }, meta.headline) : null,
        compareRows.length > 0 ? h('div', { className: 'dbt-delta-strip', 'data-testid': 'deals-delta-strip' },
          compareRows.map((cr: any, idx: number) => h('div', { key: `cr-${idx}`, className: 'dbt-delta-cell' },
            h('div', { className: 'dbt-tv-meta' }, String(cr?.label ?? '')),
            h('div', null, `${String(cr?.before ?? '—')} → `, h('strong', null, String(cr?.after ?? '—'))),
            cr?.delta ? h('div', { className: cr?.tone === 'danger' ? 'dbt-danger-text' : undefined }, String(cr.delta)) : null,
          )),
        ) : null,
        meta.rows.length > 0 ? h('dl', { className: 'dbt-kv dbt-tv-rows' },
          meta.rows.flatMap((row: any, idx: number) => [
            h('dt', { key: `dt-${idx}` }, String(row?.label ?? '')),
            h('dd', {
              key: `dd-${idx}`,
              className: row?.tone === 'danger' ? 'dbt-danger-text' : undefined,
            }, String(row?.value ?? '—')),
          ]),
        ) : null,
        chips.length > 0 ? h('div', { className: 'dbt-tv-chips' },
          !compatible ? h('div', { className: 'dbt-detail-note' }, t('toolviewExternalDirNote')) : null,
          h('div', { className: 'dbt-chip-row' },
            chips.map((chip: any, idx: number) => compatible && typeof sidebarRight?.openContent === 'function'
              ? h('button', {
                key: chip.evidenceId ?? idx,
                type: 'button',
                className: 'dbt-evidence-btn dbt-tv-chip',
                'data-evidence-chip': chip.evidenceId,
                onClick: () => openEvidenceChip(chip),
              }, h(Icon, { name: 'doc', size: 12 }), `${chip.file}${chip.locator ? ` · ${chip.locator}` : ''}`)
              : h('span', {
                key: chip.evidenceId ?? idx,
                className: 'dbt-tag dbt-tv-chip',
                'data-tone': chip.verified ? 'success' : 'muted',
              }, `${chip.file}${chip.locator ? ` · ${chip.locator}` : ''}`)),
          ),
        ) : null,
      )
    }
  }

  function EvidenceSidebarTab(props: any) {
    // Unconditional top-level hooks for Rules of Hooks invariance
    const t = props?.t ?? ((k: string) => k)
    const tabInfo = typeof props?.useTabInfo === 'function' ? props.useTabInfo() : props?.tabInfo
    const params = tabInfo?.tab?.navigation?.params ?? props?.params
    const evidenceId = typeof params?.evidenceId === 'string' ? params.evidenceId : null
    const asOf = typeof params?.asOf === 'string' ? params.asOf : undefined
    const quarter = typeof params?.quarter === 'string' ? params.quarter : undefined
    const scope = typeof params?.scope === 'string' && params.scope !== '' ? params.scope : undefined
    const tabs: Array<{ id: string; label: string; content?: string }> = Array.isArray(params?.tabs) ? params.tabs : []
    const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id ?? 'original')
    const [state, setState] = useState({ loading: false, data: null as any, error: null as any })
    const remoteProvenance = params?.remoteProvenance && typeof params.remoteProvenance === 'object'
      ? params.remoteProvenance
      : (state.data?.provenanceHeader && typeof state.data.provenanceHeader === 'object'
        ? state.data.provenanceHeader
        : null)

    useEffect(() => {
      setActiveTabId(tabs[0]?.id ?? 'original')
    }, [evidenceId, tabs.map((item) => item.id).join(',')])

    useEffect(() => {
      if (!evidenceId) return undefined
      const controller = new AbortController()
      setState({ loading: true, data: null, error: null })
      const query = new URLSearchParams()
      query.set('id', evidenceId)
      if (asOf) query.set('asOf', asOf)
      if (quarter) query.set('quarter', quarter)
      if (scope) query.set('scope', scope)
      fetch(`/deals-butler/evidence?${query.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      })
        .then(async (res) => {
          let payload = null
          try { payload = await res.json() } catch { payload = null }
          if (!res.ok || payload?.ok !== true) {
            throw new Error(payload?.message || payload?.code || `HTTP ${res.status}`)
          }
          setState({ loading: false, data: payload, error: null })
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return
          setState({ loading: false, data: null, error: err instanceof Error ? err.message : String(err) })
        })
      return () => controller.abort()
    }, [evidenceId, asOf, quarter, scope])

    if (!evidenceId) {
      return h('div', { className: 'dbt-tv-card', style: { margin: 12 } },
        h('strong', null, t('evidence')),
        h('p', { className: 'dbt-detail-note' }, t('sidebarEvidenceReloaded')),
      )
    }

    const activeTabObj = tabs.find((item) => item.id === activeTabId)
    const runtimeCtx = props?.ctx ?? ctxRef?.current
    const sidebarRight = runtimeCtx?.get?.('sidebarRight') ?? runtimeCtx?.sidebarRight
    const snap = fusionStore?.getSnapshot?.()?.snapshot
    const workspaceDir = params?.workspaceDir ?? snap?.dataDir ?? snap?.workspaceBinding?.dataDir
    const relFile = params?.relativeFile ?? params?.file
    const fileAddress = buildSessionFileAddress(props?.sessionId, workspaceDir, relFile)
    const canSplitOriginal = Boolean(fileAddress && typeof sidebarRight?.openResource === 'function')

    return h('div', { className: 'dbt-sidebar-evidence', style: { padding: 12 } },
      remoteProvenance ? h('div', { className: 'dbt-ev-provenance', 'data-testid': 'evidence-remote-provenance' },
        h('div', { className: 'dbt-ev-prov-row' },
          h('strong', null, String(remoteProvenance.providerLabel ?? '')),
          remoteProvenance.fetchedAt ? h('span', { className: 'dbt-muted dbt-tabular' }, String(remoteProvenance.fetchedAt)) : null,
          remoteProvenance.cacheTag ? h(Badge, { tone: 'warn' }, String(remoteProvenance.cacheTag)) : null,
          remoteProvenance.readOnlyVerified ? h(Badge, { tone: 'success' }, t('readonly')) : null,
        ),
        remoteProvenance.untrustedExternal ? h('div', { className: 'dbt-ev-untrusted' }, t('evidenceUntrustedNote')) : null,
        remoteProvenance.truncated ? h('div', { className: 'dbt-detail-note', 'data-testid': 'evidence-truncated-note' }, t('evidenceTruncatedNote')) : null,
        remoteProvenance.sourceUri && /^https?:\/\//.test(String(remoteProvenance.sourceUri))
          ? h('a', { className: 'dbt-ev-prov-link', href: String(remoteProvenance.sourceUri), target: '_blank', rel: 'noreferrer noopener' }, t('evidenceOpenSource'))
          : null,
      ) : null,
      tabs.length > 1 ? h('div', { className: 'dbt-ev-tabs', role: 'tablist', 'data-testid': 'evidence-tab-bar' },
        tabs.map((tab) => h('button', {
          key: tab.id,
          type: 'button',
          role: 'tab',
          'aria-selected': activeTabId === tab.id,
          className: `dbt-ev-tab${activeTabId === tab.id ? ' is-active' : ''}`,
          onClick: () => setActiveTabId(tab.id),
        }, tab.label)),
      ) : null,
      h('div', { className: 'dbt-evidence-meta' },
        h('span', { className: 'dbt-evidence-file' }, params?.file ?? evidenceId),
        params?.locator ? h('span', { className: 'dbt-muted' }, params.locator) : null,
        canSplitOriginal ? h('button', {
          type: 'button',
          className: 'dbt-btn dbt-btn-ghost',
          'data-testid': 'evidence-split-original-btn',
          onClick: () => {
            try { sidebarRight.openResource(fileAddress, { preferNewPane: true, destination: 'sidebar' }) } catch { /* unmounted */ }
          },
        }, t('evidenceSplitOriginal')) : null,
      ),
      activeTabObj && activeTabObj.id !== 'original' && activeTabObj.content
        ? h('div', { className: 'dbt-ev-compare-body', 'data-testid': 'evidence-compare-body' }, activeTabObj.content)
        : h('div', null,
          params?.excerpt ? h('p', { className: 'dbt-evidence-excerpt' }, params.excerpt) : null,
          state.loading
            ? h('p', { className: 'dbt-original-note' }, t('originalLoading'))
            : state.error
              ? h('div', { className: 'dbt-original' },
                h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`),
              )
              : state.data
                ? h(OriginalContent, { t, result: state.data })
                : null,
        ),
    )
  }

  function EvidenceSidebarTitle(props: any) {
    const t = props?.t ?? ((k: string) => k)
    return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5 } },
      h(Icon, { name: 'doc', size: 13 }),
      t('evidence'),
    )
  }

  function createAnalyzeDealToolView(ctx: any) {
    return function DealsAnalyzeToolView(props: any) {
      const t = props?.t ?? ((k: string) => k)
      const phase = props?.phase ?? 'result'
      const block = props?.block
      if (phase === 'preparing' || phase === 'start') {
        return h('div', { className: 'dbt-tv-card dbt-tv-pending' },
          h('strong', null, t('questions.quote')),
          ' · ',
          t('loading'),
        )
      }
      const meta = block?.meta
      const isError = block?.isError === true
      if (isError || !isDealCanvasMeta(meta) || typeof DealCanvasPanel !== 'function') {
        const text = fallbackText(block)
        return h('div', { className: `dbt-tv-card${isError ? ' dbt-tv-error' : ''}` },
          h('div', { className: 'dbt-tv-head' },
            h('strong', null, t('questions.quote')),
            h(Badge, { tone: isError ? 'danger' : 'muted' }, isError ? t('loadFailed') : t('toolviewFallback')),
          ),
          text ? h('pre', { className: 'dbt-tv-fallback' }, text) : null,
        )
      }
      const sidebarRight = ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight
      const compatible = meta.evidenceRouteCompatible === true
      const openEvidence = (ev: any) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot
        sidebarRight.openContent(
          EVIDENCE_TAB_KIND,
          {
            evidenceId: ev.evidenceId,
            asOf: meta.asOf,
            file: ev.file,
            locator: ev.locator,
            excerpt: ev.excerpt,
            scope: 'session',
            workspaceDir: snap?.dataDir ?? snap?.workspaceBinding?.dataDir,
          },
          { key: ev.evidenceId },
        )
      }
      const isStandalone = fusionStore?.getSnapshot?.()?.shellMode === 'standalone'
      return h(DealCanvasPanel, {
        t,
        meta,
        density: 'toolview',
        onOpenEvidence: compatible ? openEvidence : undefined,
        onInspect: isStandalone && typeof props?.inspect === 'function' ? props.inspect : undefined,
      })
    }
  }

  function createWorkflowAuditToolView(ctx: { readonly get?: (k: string) => unknown; readonly sidebarRight?: { readonly openContent?: (kind: string, params: Record<string, unknown>, opts: Record<string, unknown>) => void } }) {
    const statusMap: Record<string, { labelKey: string; tone: string }> = {
      completed: { labelKey: 'wfAuditStatusCompleted', tone: 'success' },
      'dry-run': { labelKey: 'wfAuditStatusDryRun', tone: 'neutral' },
      clarified: { labelKey: 'wfAuditStatusClarified', tone: 'warn' },
      'approval-required': { labelKey: 'wfAuditStatusApproval', tone: 'warn' },
      degraded: { labelKey: 'wfAuditStatusDegraded', tone: 'warn' },
      escalated: { labelKey: 'wfAuditStatusEscalated', tone: 'danger' },
      blocked: { labelKey: 'wfAuditStatusBlocked', tone: 'danger' },
      aborted: { labelKey: 'wfAuditStatusAborted', tone: 'muted' },
      error: { labelKey: 'wfAuditStatusError', tone: 'danger' },
    }
    return function DealsWorkflowAuditToolView(props: {
      readonly t?: (k: string) => string
      readonly phase?: string
      readonly block?: { readonly isError?: boolean; readonly meta?: Record<string, unknown>; readonly content?: readonly unknown[] }
    }) {
      const t = props?.t ?? ((k: string) => k)
      const phase = props?.phase ?? 'result'
      const block = props?.block
      if (phase === 'preparing' || phase === 'start') {
        return h('div', { className: 'dbt-tv-card dbt-tv-pending' },
          h('strong', null, t('wfAuditTitle')),
          ' · ',
          t('loading'),
        )
      }
      const meta = block?.meta
      const isError = block?.isError === true
      const validMeta = !isError
        && meta !== null
        && typeof meta === 'object'
        && meta.schemaVersion === 1
        && meta.kind === 'workflow-audit'
      if (!validMeta) {
        const text = fallbackText(block)
        return h('div', { className: `dbt-tv-card${isError ? ' dbt-tv-error' : ''}` },
          h('div', { className: 'dbt-tv-head' },
            h('strong', null, t('wfAuditTitle')),
            h(Badge, { tone: isError ? 'danger' : 'muted' }, isError ? t('loadFailed') : t('toolviewFallback')),
          ),
          text ? h('pre', { className: 'dbt-tv-fallback' }, text) : null,
        )
      }
      const stInfo = statusMap[String(meta.status ?? 'completed')] ?? statusMap.completed
      const roles = Array.isArray(meta.roles) ? (meta.roles as ReadonlyArray<Record<string, unknown>>) : []
      const gs = meta.gateSummary && typeof meta.gateSummary === 'object' ? (meta.gateSummary as Record<string, unknown>) : null
      const chips = Array.isArray(meta.evidenceChips) ? (meta.evidenceChips as ReadonlyArray<Record<string, unknown>>) : []
      const compatible = meta.evidenceRouteCompatible === true
      const rawSidebar = ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight
      const sidebarRight = rawSidebar && typeof rawSidebar === 'object'
        ? (rawSidebar as { readonly openContent?: (kind: string, params: Record<string, unknown>, opts: Record<string, unknown>) => void })
        : undefined
      const openChip = (chip: Record<string, unknown>) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot
        sidebarRight.openContent(
          EVIDENCE_TAB_KIND,
          {
            evidenceId: chip.evidenceId,
            asOf: meta.asOf,
            quarter: meta.quarter,
            file: chip.file,
            locator: chip.locator,
            excerpt: chip.excerpt,
            scope: 'session',
            workspaceDir: snap?.dataDir ?? snap?.workspaceBinding?.dataDir,
          },
          { key: chip.evidenceId },
        )
      }
      const verdictLabel = (raw: unknown): string => {
        const v = String(raw ?? '')
        if (v === '能接') return t('verdict.accept')
        if (v === '有条件接') return t('verdict.conditional')
        if (v === '不能接') return t('verdict.reject')
        if (v === '待核实') return t('health.unverified')
        return v
      }
      return h('div', { className: 'dbt-tv-card', 'data-testid': 'deals-audit-workflow-tv', 'data-toolview': 'deals_audit_workflow' },
        h('div', { className: 'dbt-tv-head' },
          h('strong', null, String(meta.title || t('wfAuditTitle'))),
          h(Badge, { tone: stInfo.tone }, t(stInfo.labelKey)),
          meta.verdict ? h(Badge, { tone: meta.verdict === '不能接' ? 'danger' : meta.verdict === '能接' ? 'success' : 'warn' }, verdictLabel(meta.verdict)) : null,
          meta.asOf ? h('span', { className: 'dbt-tv-meta' }, String(meta.asOf)) : null,
        ),
        meta.headline ? h('p', { className: 'dbt-tv-headline' }, String(meta.headline)) : null,
        meta.humanApprovalNeeded ? h('div', { className: 'dbt-sandbox-banner stress' }, t('wfAuditApprovalBanner')) : null,
        roles.length > 0 ? h('div', { className: 'dbt-tv-wf-roles' },
          roles.map((r: Record<string, unknown>, idx: number) => {
            const rst = r.status === 'skipped'
              ? { labelKey: 'wfAuditStepSkipped', tone: 'muted' }
              : (statusMap[String(r.status ?? 'completed')] ?? statusMap.completed)
            return h('div', { key: `${String(r.stepId ?? idx)}`, className: 'dbt-tv-wf-role-row' },
              h('span', null, String(r.titleZh ?? r.stepId ?? '')),
              h(Badge, { tone: rst.tone }, t(rst.labelKey)),
            )
          }),
        ) : null,
        gs ? (() => {
          const safeCount = (v: unknown): number => {
            const n = Number(v)
            return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
          }
          const retried = safeCount(gs.retried)
          const downgraded = safeCount(gs.downgraded)
          const escalated = safeCount(gs.escalated)
          const blocked = safeCount(gs.blocked)
          return h('div', { className: 'dbt-tv-wf-gates' },
            h(Badge, { tone: 'success' }, `${t('wfAuditGatePassed')} ${safeCount(gs.passed)}`),
            retried > 0 ? h(Badge, { tone: 'warn' }, `${t('wfAuditGateRetried')} ${retried}`) : null,
            downgraded > 0 ? h(Badge, { tone: 'warn' }, `${t('wfAuditGateDowngraded')} ${downgraded}`) : null,
            escalated > 0 ? h(Badge, { tone: 'danger' }, `${t('wfAuditGateEscalated')} ${escalated}`) : null,
            blocked > 0 ? h(Badge, { tone: 'danger' }, `${t('wfAuditGateBlocked')} ${blocked}`) : null,
          )
        })() : null,
        chips.length > 0 ? h('div', { className: 'dbt-tv-chips' },
          !compatible ? h('div', { className: 'dbt-detail-note' }, t('toolviewExternalDirNote')) : null,
          h('div', { className: 'dbt-chip-row' },
            chips.map((chip: Record<string, unknown>, idx: number) => compatible && typeof sidebarRight?.openContent === 'function'
              ? h('button', {
                key: String(chip.evidenceId ?? idx),
                type: 'button',
                className: 'dbt-evidence-btn dbt-tv-chip',
                'data-evidence-chip': chip.evidenceId,
                onClick: () => openChip(chip),
              }, h(Icon, { name: 'doc', size: 12 }), `${String(chip.file ?? '')}${chip.locator ? ` · ${String(chip.locator)}` : ''}`)
              : h('span', {
                key: String(chip.evidenceId ?? idx),
                className: 'dbt-tag dbt-tv-chip',
                'data-tone': chip.verified ? 'success' : 'muted',
              }, `${String(chip.file ?? '')}${chip.locator ? ` · ${String(chip.locator)}` : ''}`)),
          ),
        ) : null,
      )
    }
  }

  function registerToolviews(ctx: any, ns: string, t: (key: string) => string) {
    const toolEntries: [string, string][] = [
      ['deals_overview', 'questions.money'],
      ['deals_health', 'questions.risk'],
      ['deals_quote', 'questions.quote'],
    ]
    const registerTabDef = (targetCtx: any) => {
      const tabs = targetCtx?.get?.('sidebarRightTabs') ?? targetCtx?.sidebarRightTabs
      if (typeof tabs?.register !== 'function') return () => {}
      return tabs.register({
        id: EVIDENCE_TAB_ID,
        kind: EVIDENCE_TAB_KIND,
        multiple: true,
        title: () => t('evidence'),
      })
    }
    if (typeof ctx.inject === 'function') {
      ctx.inject(['sidebarRightTabs'], (subCtx: any) => {
        subCtx.effect(() => registerTabDef(subCtx), 'deals-butler: sidebarRight evidence tab')
      })
    } else {
      ctx.effect(() => registerTabDef(ctx), 'deals-butler: sidebarRight evidence tab')
    }

    for (const [toolName, titleKey] of toolEntries) {
      ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
        name: 'tool.call.toolview',
        key: toolName,
        locale: ns,
      }, createDealsToolView(ctx, titleKey)))
    }
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview',
      key: 'deals_analyze_deal',
      locale: ns,
    }, createAnalyzeDealToolView(ctx)))
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview',
      key: 'deals_audit_workflow',
      locale: ns,
    }, createWorkflowAuditToolView(ctx)))
    ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: EVIDENCE_TAB_ID,
      locale: ns,
    }, EvidenceSidebarTab))
    ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab.title',
      key: EVIDENCE_TAB_ID,
      locale: ns,
    }, EvidenceSidebarTitle))
  }

  return { createDealsToolView, EvidenceSidebarTab, EvidenceSidebarTitle, registerToolviews }
}
