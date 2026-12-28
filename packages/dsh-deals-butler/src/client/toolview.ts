import { buildSessionFileAddress } from './cockpit-seams.ts'
import { openRightbarResourceSplit } from './dsh-bridge.ts'
import { formatEvidenceScopeLabel, localizeEvidenceLocator } from './helpers.ts'
import { isDealCanvasMeta } from '../engine/deal-canvas-core.ts'
import { verdictToCode, type VerdictCode } from '../engine/i18n-codes.ts'
import {
  matchLiveWorkflowSubagents,
  normalizeWorkflowAuditMeta,
  type AuditStepRecord,
  type SubagentCatalogEntryLike,
} from '../engine/workflow-audit-core.ts'
import { formatCentsBig } from '../engine/quote-core.ts'

export const EVIDENCE_TAB_ID = '@local/dsh-deals-butler/evidence'
export const EVIDENCE_TAB_KIND = 'deals-evidence'

interface ConnectorStoreNavLike {
  readonly openConfigHub?: (tab: 'sources' | 'lineage' | 'rules' | 'advanced', perspective?: 'ai' | 'it', archetypeId?: string) => void
}

function parseArgsRawWorkflowId(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') return ''
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return typeof parsed?.workflowId === 'string' ? parsed.workflowId.trim() : ''
  } catch {
    return ''
  }
}

// BUG-382: stable reference returned when a session has no subagentCatalog (useSyncExternalStore selector must not loop).
const EMPTY_SUBAGENT_CATALOG: readonly SubagentCatalogEntryLike[] = Object.freeze([])

import type { ClientComponent, ClientHostContextLike, ClientRef, ClientSnapshotLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'
import type { DealCanvasMeta } from '../engine/deal-canvas-core.ts'
import type { DealCanvasEvidenceChip } from './deal-canvas-view.ts'

interface ToolviewFusionStoreLike {
  getSnapshot(): { readonly snapshot?: ClientSnapshotLike | null; readonly shellMode?: string }
  subscribe?(listener: () => void): () => void
  setSelectedAnchorId?(id: string): void
}

interface ToolviewBlockLike {
  readonly content?: readonly unknown[]
  readonly meta?: UnknownRecord
  readonly isError?: boolean
  readonly argsRaw?: string
  readonly startedAt?: number
  readonly time?: number
}

interface ToolviewSnapshotLike extends UnknownRecord {
  readonly dataDir?: string
  readonly workspaceBinding?: { readonly dataDir?: string }
  readonly archetypes?: { readonly workflows?: readonly { readonly id: string; readonly v2Summary?: { readonly steps?: readonly unknown[] } }[] }
}

interface ToolviewPropsLike {
  readonly t?: TranslatorFn
  readonly phase?: string
  readonly block?: ToolviewBlockLike
  readonly toolName?: string
  readonly useTabInfo?: () => UnknownRecord
  readonly tabInfo?: UnknownRecord
  readonly params?: UnknownRecord
  readonly useSessions?: <R>(selector: (s: UnknownRecord) => R) => R
  readonly sessionId?: string
  readonly ctx?: ClientHostContextLike | null
  readonly inspect?: () => void
}

interface SidebarRightLike {
  openContent?: (kind: string, params: UnknownRecord, opts?: UnknownRecord) => void
  openResource?: (address: string, opts?: UnknownRecord) => void
}

export function createToolviewModule(
  React: ReactLike,
  ui: Pick<UiPrimitives, 'h' | 'Badge' | 'ConfidenceBadge' | 'Icon'>,
  OriginalContent: ClientComponent<{ t: TranslatorFn; result: UnknownRecord | null | undefined }>,
  ctxRef?: ClientRef<ClientHostContextLike | null>,
  fusionStore?: ToolviewFusionStoreLike,
  DealCanvasPanel?: ClientComponent<{
    t: TranslatorFn
    meta: DealCanvasMeta
    density?: 'full' | 'toolview' | 'sidebar'
    onOpenEvidence?: (ev: DealCanvasEvidenceChip) => void
    onSendToChat?: (prompt: string) => void
    onInspect?: () => void
  }>,
  connectorStore?: ConnectorStoreNavLike,
) {
  const { h, Badge, ConfidenceBadge, Icon } = ui
  const { useEffect, useState } = React
  const useCallback = React.useCallback

  function fallbackText(block: ToolviewBlockLike | null | undefined): string {
    const content = Array.isArray(block?.content) ? block.content : []
    const text = content
      .filter((part): part is UnknownRecord & { text: string } => Boolean(part) && typeof part === 'object' && (part as UnknownRecord).type === 'text' && typeof (part as UnknownRecord).text === 'string')
      .map((part) => part.text)
      .join('\n')
    return text || ''
  }

  function createDealsToolView(ctx: ClientHostContextLike | null | undefined, defaultTitleKey: string) {
    return function DealsToolView(props: ToolviewPropsLike) {
      const t: TranslatorFn = props?.t ?? ((k: string) => k)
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
        && meta !== undefined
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

      const chips = (Array.isArray(meta.evidenceChips) ? meta.evidenceChips : []) as readonly UnknownRecord[]
      const compatible = meta.evidenceRouteCompatible === true
      const sidebarRight = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as SidebarRightLike | undefined

      const openEvidenceChip = (chip: UnknownRecord) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot
        const binding = snap?.workspaceBinding && typeof snap.workspaceBinding === 'object' ? snap.workspaceBinding as UnknownRecord : null
        sidebarRight.openContent(
          EVIDENCE_TAB_KIND,
          {
            evidenceId: chip.evidenceId,
            asOf: meta.asOf,
            quarter: meta.quarter,
            file: chip.file,
            locator: chip.locator,
            excerpt: chip.excerpt,
            workspaceDir: snap?.dataDir ?? binding?.dataDir,
          },
          { key: chip.evidenceId },
        )
      }

      const compareRows = (Array.isArray(meta.compareRows) ? meta.compareRows.slice(0, 4) : []) as readonly UnknownRecord[]
      const metaRows = meta.rows as readonly UnknownRecord[]
      return h('div', { className: 'dbt-tv-card', 'data-toolview': props?.toolName ?? meta.kind },
        h('div', { className: 'dbt-tv-head' },
          h('strong', null, t(defaultTitleKey)),
          meta.confidence ? h(ConfidenceBadge, { value: String(meta.confidence), t }) : null,
          meta.asOf ? h('span', { className: 'dbt-tv-meta' }, String(meta.asOf)) : null,
          meta.quarter ? h('span', { className: 'dbt-tv-meta' }, String(meta.quarter)) : null,
        ),
        meta.headline ? h('p', { className: 'dbt-tv-headline' }, String(meta.headline)) : null,
        compareRows.length > 0 ? h('div', { className: 'dbt-delta-strip', 'data-testid': 'deals-delta-strip' },
          compareRows.map((cr, idx: number) => h('div', { key: `cr-${idx}`, className: 'dbt-delta-cell' },
            h('div', { className: 'dbt-tv-meta' }, String(cr?.label ?? '')),
            h('div', null, `${String(cr?.before ?? '—')} → `, h('strong', null, String(cr?.after ?? '—'))),
            cr?.delta ? h('div', { className: cr?.tone === 'danger' ? 'dbt-danger-text' : undefined }, String(cr.delta)) : null,
          )),
        ) : null,
        metaRows.length > 0 ? h('dl', { className: 'dbt-kv dbt-tv-rows' },
          metaRows.flatMap((row, idx: number) => [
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
            chips.map((chip, idx: number) => compatible && typeof sidebarRight?.openContent === 'function'
              ? h('button', {
                key: String(chip.evidenceId ?? idx),
                type: 'button',
                className: 'dbt-evidence-btn dbt-tv-chip',
                'data-evidence-chip': chip.evidenceId,
                onClick: () => openEvidenceChip(chip),
              }, h(Icon, { name: 'doc', size: 12 }), `${String(chip.file ?? '')}${chip.locator ? ` · ${localizeEvidenceLocator(String(chip.locator), t)}` : ''}`)
              : h('span', {
                key: String(chip.evidenceId ?? idx),
                className: 'dbt-tag dbt-tv-chip',
                'data-tone': chip.verified ? 'success' : 'muted',
              }, `${String(chip.file ?? '')}${chip.locator ? ` · ${localizeEvidenceLocator(String(chip.locator), t)}` : ''}`)),
          ),
        ) : null,
      )
    }
  }

  function EvidenceSidebarTab(props: ToolviewPropsLike) {
    // Unconditional top-level hooks for Rules of Hooks invariance
    const t: TranslatorFn = props?.t ?? ((k: string) => k)
    const tabInfo = typeof props?.useTabInfo === 'function' ? props.useTabInfo() : props?.tabInfo
    const tabNav = tabInfo?.tab && typeof tabInfo.tab === 'object' ? (tabInfo.tab as UnknownRecord).navigation : null
    const params = ((tabNav && typeof tabNav === 'object' ? (tabNav as UnknownRecord).params : null) ?? props?.params) as UnknownRecord | undefined
    const evidenceId = typeof params?.evidenceId === 'string' ? params.evidenceId : null
    const asOf = typeof params?.asOf === 'string' ? params.asOf : undefined
    const quarter = typeof params?.quarter === 'string' ? params.quarter : undefined
    const scope = typeof params?.scope === 'string' && params.scope !== '' ? params.scope : undefined
    const tabs: Array<{ id: string; label: string; content?: string }> = Array.isArray(params?.tabs) ? params.tabs as Array<{ id: string; label: string; content?: string }> : []
    const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id ?? 'original')
    const [reloadTick, setReloadTick] = useState(0)
    const [state, setState] = useState<{ loading: boolean; data: UnknownRecord | null; error: string | null }>({ loading: false, data: null, error: null })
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
    }, [evidenceId, asOf, quarter, scope, reloadTick])

    if (!evidenceId) {
      return h('div', { className: 'dbt-rb-scroll-pane' },
        h('div', { className: 'dbt-tv-card' },
          h('strong', null, t('evidence')),
          h('p', { className: 'dbt-detail-note' }, t('sidebarEvidenceReloaded')),
        ),
      )
    }

    const activeTabObj = tabs.find((item) => item.id === activeTabId)
    const runtimeCtx = props?.ctx ?? ctxRef?.current
    const sidebarRight = (runtimeCtx?.get?.('sidebarRight') ?? runtimeCtx?.sidebarRight) as SidebarRightLike | undefined
    const snap = fusionStore?.getSnapshot?.()?.snapshot as ToolviewSnapshotLike | null | undefined
    const workspaceDir = typeof params?.workspaceDir === 'string'
      ? params.workspaceDir
      : (snap?.dataDir ?? snap?.workspaceBinding?.dataDir)
    const relFile = typeof params?.relativeFile === 'string'
      ? params.relativeFile
      : (typeof params?.file === 'string' ? params.file : undefined)
    const fileAddress = buildSessionFileAddress(props?.sessionId, workspaceDir, relFile)
    const canSplitOriginal = Boolean(fileAddress && typeof sidebarRight?.openResource === 'function')
    const prov = remoteProvenance && typeof remoteProvenance === 'object'
      ? remoteProvenance as UnknownRecord
      : null

    return h('div', { className: 'dbt-sidebar-evidence', style: { padding: 12 } },
      prov ? h('div', { className: 'dbt-ev-provenance', 'data-testid': 'evidence-remote-provenance' },
        h('div', { className: 'dbt-ev-prov-row' },
          h('strong', null, String(prov.providerLabel ?? '')),
          prov.fetchedAt ? h('span', { className: 'dbt-muted dbt-tabular' }, String(prov.fetchedAt)) : null,
          prov.cacheTag ? h(Badge, { tone: 'warn' }, String(prov.cacheTag)) : null,
          prov.readOnlyVerified ? h(Badge, { tone: 'success' }, t('readonly')) : null,
        ),
        prov.untrustedExternal ? h('div', { className: 'dbt-ev-untrusted' }, t('evidenceUntrustedNote')) : null,
        prov.truncated ? h('div', { className: 'dbt-detail-note', 'data-testid': 'evidence-truncated-note' }, t('evidenceTruncatedNote')) : null,
        prov.sourceUri && /^https?:\/\//.test(String(prov.sourceUri))
          ? h('a', { className: 'dbt-ev-prov-link', href: String(prov.sourceUri), target: '_blank', rel: 'noreferrer noopener' }, t('evidenceOpenSource'))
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
        h('span', { className: 'dbt-evidence-file' }, String(params?.file ?? evidenceId)),
        params?.locator ? h('span', { className: 'dbt-muted' }, localizeEvidenceLocator(String(params.locator), t)) : null,
        canSplitOriginal ? h('button', {
          type: 'button',
          className: 'dbt-btn dbt-btn-ghost',
          'data-testid': 'evidence-split-original-btn',
          onClick: () => {
            const res = openRightbarResourceSplit(runtimeCtx, fileAddress!)
            if (!res.ok) {
              /* rightbar unmounted */
            }
          },
        }, t('evidenceSplitOriginal')) : null,
      ),
      activeTabObj && activeTabObj.id !== 'original' && activeTabObj.content !== undefined
        ? h('div', { className: 'dbt-ev-compare-body', 'data-testid': 'evidence-compare-body' }, activeTabObj.content)
        : h('div', null,
          params?.excerpt ? h('p', { className: 'dbt-evidence-excerpt' }, String(params.excerpt)) : null,
          state.loading
            ? h('p', { className: 'dbt-original-note' }, t('originalLoading'))
            : state.error
              ? h('div', { className: 'dbt-original' },
                h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`),
                h('button', {
                  type: 'button',
                  className: 'dbt-btn',
                  'data-testid': 'evidence-retry-btn',
                  onClick: () => setReloadTick((n: number) => n + 1),
                }, t('refresh')),
              )
              : state.data
                ? h(OriginalContent, { t, result: state.data })
                : null,
        ),
    )
  }

  function EvidenceSidebarTitle(props: ToolviewPropsLike) {
    const t: TranslatorFn = props?.t ?? ((k: string) => k)
    return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5 } },
      h(Icon, { name: 'doc', size: 13 }),
      t('evidence'),
    )
  }

  function createAnalyzeDealToolView(ctx: ClientHostContextLike | null | undefined) {
    return function DealsAnalyzeToolView(props: ToolviewPropsLike) {
      const t: TranslatorFn = props?.t ?? ((k: string) => k)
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
      const sidebarRight = (ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight) as SidebarRightLike | undefined
      const compatible = meta.evidenceRouteCompatible === true
      const openEvidence = (ev: DealCanvasEvidenceChip) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot as ToolviewSnapshotLike | null | undefined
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
      const openStudio = isStandalone && typeof connectorStore?.openConfigHub === 'function'
        ? () => connectorStore.openConfigHub!('rules', undefined, meta.archetypeId)
        : undefined
      return h('div', { className: 'dbt-tv-canvas-wrap' },
        h(DealCanvasPanel, {
          t,
          meta,
          density: 'toolview',
          onOpenEvidence: compatible ? openEvidence : undefined,
          onInspect: isStandalone && typeof props?.inspect === 'function' ? props.inspect : undefined,
        }),
        openStudio ? h('div', { className: 'dbt-tv-foot-link-row' },
          h('button', {
            type: 'button',
            className: 'dbt-tv-studio-link',
            'data-testid': 'analyze-open-studio-link',
            onClick: openStudio,
          }, t('wfAuditAdjustRules')),
        ) : null,
      )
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
    const formatSignedMoney = (rawCents: string): string => {
      try {
        return formatCentsBig(BigInt(rawCents))
      } catch {
        return rawCents
      }
    }
    const formatPrimaryDelta = (raw: string | null, unit: 'bps' | 'tenths-month', isEn: boolean): string => {
      if (raw === null) return '—'
      try {
        const val = BigInt(raw)
        if (unit === 'tenths-month') {
          const neg = val < 0n
          const abs = neg ? -val : val
          return `${neg ? '-' : ''}${abs / 10n}.${abs % 10n} ${isEn ? 'mo' : '个月'}`
        }
        const neg = val < 0n
        const abs = neg ? -val : val
        return `${neg ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}%`
      } catch {
        return raw
      }
    }

    const isPositiveIntStr = (raw: string): boolean => {
      try {
        return BigInt(raw) > 0n
      } catch {
        return false
      }
    }

    function LiveSkeletonBody(skProps: {
      readonly t: (k: string) => string
      readonly isEn: boolean
      readonly matchedWf: { readonly title: string } | undefined
      readonly plannedSteps: ReadonlyArray<{ readonly stepId: string; readonly roleId: string; readonly titleZh: string; readonly titleEn: string; readonly wave: number; readonly kind: string }>
      readonly startedAt: number | null
      readonly catalog: readonly SubagentCatalogEntryLike[]
    }) {
      const { t, isEn, matchedWf, plannedSteps, startedAt, catalog } = skProps
      const liveMatches = plannedSteps.length > 0
        ? matchLiveWorkflowSubagents(plannedSteps, catalog, startedAt)
        : {}
      const phaseLabel = (p: string): { text: string; tone: string } => {
        if (p === 'completed') return { text: t('wfAuditLiveDone'), tone: 'success' }
        if (p === 'retrying') return { text: t('wfAuditLiveRetrying'), tone: 'warn' }
        if (p === 'running') return { text: t('wfAuditLiveRunning'), tone: 'brand' }
        if (p === 'failed') return { text: t('wfAuditLiveFailed'), tone: 'danger' }
        return { text: t('wfAuditLiveWaiting'), tone: 'muted' }
      }
      return h('div', {
        className: 'dbt-tv-card dbt-tv-pending',
        'data-testid': 'audit-live-skeleton',
      },
        h('div', { className: 'dbt-tv-head' },
          h('strong', null, isEn ? t('wfAuditTitle') : (matchedWf?.title || t('wfAuditTitle'))),
          h(Badge, { tone: 'neutral' }, t('wfAuditLiveHeading')),
        ),
        plannedSteps.length > 0
          ? h('div', { className: 'dbt-wf-skeleton-list' },
            plannedSteps.map((step) => {
              const match = liveMatches[step.stepId]
              const pInfo = phaseLabel(match?.phase ?? 'waiting')
              return h('div', { key: step.stepId, className: `dbt-tv-wf-role-row is-phase-${match?.phase ?? 'waiting'}` },
                h('span', null, isEn ? step.titleEn : step.titleZh),
                h(Badge, { tone: pInfo.tone }, pInfo.text),
              )
            }),
          )
          : h('span', null, t('loading')),
      )
    }

    return function DealsWorkflowAuditToolView(props: {
      readonly t?: (k: string) => string
      readonly phase?: string
      readonly sessionId?: string
      readonly inspect?: () => void
      readonly useSessions?: (selector: (s: Record<string, unknown>) => unknown) => unknown
      readonly block?: {
        readonly isError?: boolean
        readonly argsRaw?: string
        readonly startedAt?: number
        readonly time?: number
        readonly meta?: Record<string, unknown>
        readonly content?: readonly unknown[]
      }
    }) {
      const t = props?.t ?? ((k: string) => k)
      const isEn = t('archLocale') === 'en'
      const phase = props?.phase ?? 'result'
      const block = props?.block
      const [selectedStepId, setSelectedStepId] = useState(null as string | null)
      const sid = props?.sessionId
      // Always call useSessions unconditionally when provided to uphold Rules of Hooks across phase transitions
      const selectSessionCatalog = useCallback((s: { readonly byId?: Record<string, { readonly projectionValues?: { readonly subagentCatalog?: readonly SubagentCatalogEntryLike[] } }> } | null | undefined) => {
        if (!sid) return EMPTY_SUBAGENT_CATALOG
        const byId = s?.byId as Record<string, { readonly projectionValues?: { readonly subagentCatalog?: readonly SubagentCatalogEntryLike[] } }> | undefined
        return byId?.[sid]?.projectionValues?.subagentCatalog ?? EMPTY_SUBAGENT_CATALOG
      }, [sid])
      const sessionCatalogRaw = typeof props?.useSessions === 'function'
        ? props.useSessions(selectSessionCatalog)
        : undefined

      if (phase === 'preparing' || phase === 'start') {
        const wfId = parseArgsRawWorkflowId(block?.argsRaw)
        const snap = fusionStore?.getSnapshot?.()?.snapshot as {
          readonly archetypes?: { readonly workflows?: ReadonlyArray<{ readonly id: string; readonly title: string; readonly v2Summary?: { readonly steps: ReadonlyArray<{ readonly stepId: string; readonly roleId: string; readonly titleZh: string; readonly titleEn: string; readonly wave: number; readonly kind: string }> } }> }
        } | undefined
        const matchedWf = wfId ? snap?.archetypes?.workflows?.find((w) => w.id === wfId) : undefined
        const plannedSteps = matchedWf?.v2Summary?.steps ?? []
        let catalog: readonly SubagentCatalogEntryLike[] = []
        if (Array.isArray(sessionCatalogRaw)) {
          catalog = sessionCatalogRaw
        } else if (sid) {
          const sessions = ctx?.get?.('sessions') as { readonly list?: { readonly getSnapshot?: () => { readonly byId?: Record<string, { readonly projectionValues?: { readonly subagentCatalog?: readonly SubagentCatalogEntryLike[] } }> } } } | undefined
          const rawCat = sessions?.list?.getSnapshot?.()?.byId?.[sid]?.projectionValues?.subagentCatalog
          if (Array.isArray(rawCat)) catalog = rawCat
        }
        return h(LiveSkeletonBody, {
          t,
          isEn,
          matchedWf,
          plannedSteps,
          startedAt: typeof block?.time === 'number' ? block.time : (typeof block?.startedAt === 'number' ? block.startedAt : null),
          catalog,
        })
      }

      const isError = block?.isError === true
      const normalized = !isError ? normalizeWorkflowAuditMeta(block?.meta) : null
      if (!normalized) {
        const text = fallbackText(block)
        return h('div', { className: `dbt-tv-card${isError ? ' dbt-tv-error' : ''}` },
          h('div', { className: 'dbt-tv-head' },
            h('strong', null, t('wfAuditTitle')),
            h(Badge, { tone: isError ? 'danger' : 'muted' }, isError ? t('loadFailed') : t('toolviewFallback')),
          ),
          text ? h('pre', { className: 'dbt-tv-fallback' }, text) : null,
        )
      }

      const stInfo = statusMap[normalized.status] ?? statusMap.completed
      const verdictLabel = (codeOrRaw: VerdictCode | string): string => {
        const code = verdictToCode(codeOrRaw)
        if (code === 'accept') return t('verdict.accept')
        if (code === 'conditional') return t('verdict.conditional')
        if (code === 'reject') return t('verdict.reject')
        return t('health.unverified')
      }
      const compatible = normalized.evidenceRouteCompatible
      const rawSidebar = ctx?.get?.('sidebarRight') ?? ctx?.sidebarRight
      const sidebarRight = rawSidebar && typeof rawSidebar === 'object'
        ? (rawSidebar as { readonly openContent?: (kind: string, params: Record<string, unknown>, opts: Record<string, unknown>) => void })
        : undefined
      const openChip = (chip: { readonly evidenceId: string; readonly file: string; readonly locator: string; readonly excerpt: string }) => {
        if (!compatible || typeof sidebarRight?.openContent !== 'function') return
        const snap = fusionStore?.getSnapshot?.()?.snapshot as ToolviewSnapshotLike | null | undefined
        sidebarRight.openContent(
          EVIDENCE_TAB_KIND,
          {
            evidenceId: chip.evidenceId,
            asOf: normalized.asOf,
            quarter: normalized.quarter,
            file: chip.file,
            locator: chip.locator,
            excerpt: chip.excerpt,
            scope: 'session',
            workspaceDir: snap?.dataDir ?? snap?.workspaceBinding?.dataDir,
          },
          { key: chip.evidenceId },
        )
      }

      const waveGroups = new Map<number, AuditStepRecord[]>()
      for (const s of normalized.steps) {
        const list = waveGroups.get(s.wave) ?? []
        list.push(s)
        waveGroups.set(s.wave, list)
      }
      const sortedWaves = [...waveGroups.entries()].sort((a, b) => a[0] - b[0])
      const activeStep = selectedStepId
        ? normalized.steps.find((s) => s.stepId === selectedStepId) ?? null
        : null
      const gs = normalized.gateSummary
      const isStandalone = fusionStore?.getSnapshot?.()?.shellMode === 'standalone'
      const openStudio = isStandalone && typeof connectorStore?.openConfigHub === 'function'
        ? () => connectorStore.openConfigHub!('rules', undefined, normalized.archetypeId)
        : undefined

      return h('div', {
        className: 'dbt-tv-card dbt-audit-card',
        'data-testid': 'deals-audit-workflow-tv',
        'data-toolview': 'deals_audit_workflow',
      },
        h('div', { className: 'dbt-tv-head' },
          h('strong', null, normalized.title || t('wfAuditTitle')),
          h(Badge, { tone: stInfo.tone }, t(stInfo.labelKey)),
          normalized.verdict
            ? h(Badge, { tone: normalized.verdictCode === 'reject' ? 'danger' : normalized.verdictCode === 'accept' ? 'success' : 'warn' }, verdictLabel(normalized.verdictCode))
            : null,
          normalized.asOf ? h('span', { className: 'dbt-tv-meta dbt-tabular' }, normalized.asOf) : null,
          isStandalone && typeof props?.inspect === 'function'
            ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost dbt-audit-inspect-btn',
              'data-testid': 'audit-open-desk-btn',
              onClick: () => props.inspect!(),
            }, t('wfAuditOpenDesk'))
            : null,
        ),
        normalized.headline ? h('p', { className: 'dbt-tv-headline' }, normalized.headline) : null,

        normalized.auditDelta ? h('div', { className: 'dbt-audit-delta', 'data-testid': 'audit-delta-strip' },
          h('div', { className: 'dbt-audit-delta-title' }, t('wfAuditDeltaTitle')),
          h('div', { className: 'dbt-audit-delta-grid dbt-tabular' },
            h('div', { className: 'dbt-audit-delta-col' },
              h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPre')),
              h('strong', null, formatSignedMoney(normalized.auditDelta.preNetProfitCents)),
              h('span', { className: 'dbt-tv-meta' }, `${formatPrimaryDelta(normalized.auditDelta.prePrimaryValue, normalized.auditDelta.primaryUnit, isEn)} · ${verdictLabel(normalized.auditDelta.preVerdict)}`),
            ),
            h('div', { className: 'dbt-audit-delta-arrow', 'aria-hidden': true }, '→'),
            h('div', { className: 'dbt-audit-delta-col is-locked' },
              h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPost')),
              h('strong', null, formatSignedMoney(normalized.auditDelta.postNetProfitCents)),
              h('span', { className: 'dbt-tv-meta' }, `${formatPrimaryDelta(normalized.auditDelta.postPrimaryValue, normalized.auditDelta.primaryUnit, isEn)} · ${verdictLabel(normalized.auditDelta.postVerdict)}`),
            ),
            isPositiveIntStr(normalized.auditDelta.preventedOverstatementCents)
              ? h('div', { className: 'dbt-audit-delta-col is-saved' },
                h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditDeltaPrevented')),
                h('strong', null, formatSignedMoney(normalized.auditDelta.preventedOverstatementCents)),
              )
              : h('div', { className: 'dbt-audit-delta-col' },
                h('span', { className: 'dbt-audit-delta-lbl' }, t('wfAuditHardFloor')),
                h('strong', null, t('wfAuditDeltaClauseProtected')),
              ),
          ),
        ) : null,

        normalized.humanApprovalNeeded ? h('div', { className: 'dbt-sandbox-banner stress' },
          normalized.humanApprovalPrompt || t('wfAuditApprovalBanner'),
        ) : null,

        normalized.status === 'clarified' && normalized.clarifyQuestions.length > 0 ? h('div', { className: 'dbt-wf-clarify-box' },
          h('strong', null, t('wfAuditClarifyHeading')),
          h('ul', { className: 'dbt-compact-list' },
            normalized.clarifyQuestions.map((q) => h('li', { key: q.id }, q.question)),
          ),
        ) : null,

        sortedWaves.length > 0 ? h('div', { className: 'dbt-wf-wave-rail' },
          sortedWaves.map(([waveIdx, waveSteps]) => {
            const isParallel = waveSteps.length > 1
            return h('div', {
              key: String(waveIdx),
              className: `dbt-wf-wave-col${isParallel ? ' dbt-wf-parallel-lane' : ''}`,
            },
              h('div', { className: 'dbt-wf-wave-head' },
                isEn ? `${t('wfAuditRoundLabel')} ${waveIdx + 1}` : `${t('wfAuditRoundLabel')} ${waveIdx + 1} 轮`,
                isParallel ? h(Badge, { tone: 'brand' }, t('wfAuditParallelLabel')) : null,
              ),
              waveSteps.map((r) => {
                const rst = r.status === 'skipped'
                  ? { labelKey: 'wfAuditStepSkipped', tone: 'muted' }
                  : (statusMap[r.status] ?? statusMap.completed)
                const isSelected = activeStep?.stepId === r.stepId
                return h('button', {
                  key: r.stepId,
                  type: 'button',
                  className: `dbt-wf-step-btn${isSelected ? ' is-selected' : ''}`,
                  'data-testid': `audit-step-${r.stepId}`,
                  onClick: () => setSelectedStepId((prev: string | null) => (prev === r.stepId ? null : r.stepId)),
                },
                  h('span', { className: 'dbt-wf-step-title' }, isEn ? r.titleEn : r.titleZh),
                  h(Badge, { tone: rst.tone }, t(rst.labelKey)),
                )
              }),
            )
          }),
        ) : null,

        activeStep ? h('div', { className: 'dbt-wf-receipt', 'data-testid': 'audit-step-receipt' },
          h('div', { className: 'dbt-tv-head' },
            h('strong', null, isEn ? activeStep.titleEn : activeStep.titleZh),
            activeStep.allowedEvidenceScopes.length > 0
              ? h('span', { className: 'dbt-tv-meta' }, `${t('wfAuditScopeLabel')}: ${activeStep.allowedEvidenceScopes.map((sc) => formatEvidenceScopeLabel(sc, isEn)).join(' / ')}`)
              : null,
          ),
          (activeStep.skipReasonZh || activeStep.skipReasonEn) ? h('p', { className: 'dbt-detail-note' }, isEn ? (activeStep.skipReasonEn ?? activeStep.skipReasonZh) : (activeStep.skipReasonZh ?? activeStep.skipReasonEn)) : null,
          activeStep.retryStory ? h('div', { className: 'dbt-wf-retry-story' },
            h('strong', null, t('wfAuditRetryHeading')),
            h('div', { className: 'dbt-detail-note' }, `${t('wfAuditRetryFirst')}: ${isEn ? activeStep.retryStory.firstAttemptIssueEn : activeStep.retryStory.firstAttemptIssueZh}`),
            h('div', { className: 'dbt-detail-note' }, `${t('wfAuditRetryResult')}: ${isEn ? activeStep.retryStory.retriedNoteEn : activeStep.retryStory.retriedNoteZh}`),
          ) : null,
          activeStep.checks.length > 0 ? h('div', { className: 'dbt-wf-check-list' },
            activeStep.checks.map((chk) => h('div', { key: `${chk.phase}-${chk.checkId}`, className: 'dbt-wf-check-row' },
              h('span', { className: 'dbt-wf-check-lbl' },
                chk.lockLevel === 'invariant' ? '🔒 ' : '⚖️ ',
                isEn ? chk.labelEn : chk.labelZh,
              ),
              h(Badge, { tone: chk.passed ? 'success' : (chk.lockLevel === 'invariant' ? 'danger' : 'warn') },
                chk.passed ? t('wfAuditGatePassed') : t(chk.lockLevel === 'invariant' ? 'wfAuditHardFloor' : 'wfAuditCompanyRule'),
              ),
            )),
          ) : null,
        ) : null,

        h('div', { className: 'dbt-tv-wf-gates' },
          h(Badge, { tone: 'success' }, `${t('wfAuditGatePassed')} ${gs.passed}`),
          gs.retried > 0 ? h(Badge, { tone: 'warn' }, `${t('wfAuditGateRetried')} ${gs.retried}`) : null,
          gs.downgraded > 0 ? h(Badge, { tone: 'warn' }, `${t('wfAuditGateDowngraded')} ${gs.downgraded}`) : null,
          gs.escalated > 0 ? h(Badge, { tone: 'danger' }, `${t('wfAuditGateEscalated')} ${gs.escalated}`) : null,
          gs.blocked > 0 ? h(Badge, { tone: 'danger' }, `${t('wfAuditGateBlocked')} ${gs.blocked}`) : null,
        ),

        normalized.evidenceChips.length > 0 ? h('div', { className: 'dbt-tv-chips' },
          !compatible ? h('div', { className: 'dbt-detail-note' }, t('toolviewExternalDirNote')) : null,
          h('div', { className: 'dbt-chip-row' },
            normalized.evidenceChips.map((chip, idx) => compatible && typeof sidebarRight?.openContent === 'function'
              ? h('button', {
                key: chip.evidenceId || String(idx),
                type: 'button',
                className: 'dbt-evidence-btn dbt-tv-chip',
                'data-evidence-chip': chip.evidenceId,
                onClick: () => openChip(chip),
              }, h(Icon, { name: 'doc', size: 12 }), `${chip.file}${chip.locator ? ` · ${localizeEvidenceLocator(chip.locator, t)}` : ''}`)
              : h('span', {
                key: chip.evidenceId || String(idx),
                className: 'dbt-tag dbt-tv-chip',
                'data-tone': chip.verified ? 'success' : 'muted',
              }, `${chip.file}${chip.locator ? ` · ${localizeEvidenceLocator(chip.locator, t)}` : ''}`)),
          ),
        ) : null,

        openStudio ? h('div', { className: 'dbt-tv-foot-link-row' },
          h('button', {
            type: 'button',
            className: 'dbt-tv-studio-link',
            'data-testid': 'audit-open-studio-link',
            onClick: openStudio,
          }, t('wfAuditAdjustRules')),
        ) : null,
      )
    }
  }

  function registerToolviews(ctx: ClientHostContextLike, ns: string, t: TranslatorFn) {
    const toolEntries: [string, string][] = [
      ['deals_overview', 'questions.money'],
      ['deals_health', 'questions.risk'],
      ['deals_quote', 'questions.quote'],
    ]
    const registerTabDef = (targetCtx: ClientHostContextLike) => {
      const tabs = (targetCtx?.get?.('sidebarRightTabs') ?? targetCtx?.sidebarRightTabs) as { register?: (def: UnknownRecord) => () => void } | undefined
      if (typeof tabs?.register !== 'function') return () => {}
      return tabs.register({
        id: EVIDENCE_TAB_ID,
        kind: EVIDENCE_TAB_KIND,
        multiple: true,
        title: () => t('evidence'),
      })
    }
    if (typeof ctx.inject === 'function') {
      ctx.inject(['sidebarRightTabs'], (subCtx) => {
        subCtx.effect?.(() => registerTabDef(subCtx), 'deals-butler: sidebarRight evidence tab')
      })
    } else {
      ctx.effect?.(() => registerTabDef(ctx), 'deals-butler: sidebarRight evidence tab')
    }

    for (const [toolName, titleKey] of toolEntries) {
      ctx.slots?.inject?.('tool.call.toolview', () => ctx.slots?.register?.({
        name: 'tool.call.toolview',
        key: toolName,
        locale: ns,
      }, createDealsToolView(ctx, titleKey)) ?? (() => {}))
    }
    ctx.slots?.inject?.('tool.call.toolview', () => ctx.slots?.register?.({
      name: 'tool.call.toolview',
      key: 'deals_analyze_deal',
      locale: ns,
    }, createAnalyzeDealToolView(ctx)) ?? (() => {}))
    ctx.slots?.inject?.('tool.call.toolview', () => ctx.slots?.register?.({
      name: 'tool.call.toolview',
      key: 'deals_audit_workflow',
      locale: ns,
    }, createWorkflowAuditToolView(ctx)) ?? (() => {}))
    ctx.slots?.inject?.('sidebar.right.pane.tab', () => ctx.slots?.register?.({
      name: 'sidebar.right.pane.tab',
      key: EVIDENCE_TAB_ID,
      locale: ns,
    }, EvidenceSidebarTab) ?? (() => {}))
    ctx.slots?.inject?.('sidebar.right.pane.tab.title', () => ctx.slots?.register?.({
      name: 'sidebar.right.pane.tab.title',
      key: EVIDENCE_TAB_ID,
      locale: ns,
    }, EvidenceSidebarTitle) ?? (() => {}))
  }

  return { createDealsToolView, EvidenceSidebarTab, EvidenceSidebarTitle, registerToolviews }
}
