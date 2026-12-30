import type { ClientElement, ClientRef, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'
import { evidenceKindKey, formatDateTime, localizeEvidenceLocator } from './helpers.ts'
import { formatRawCentsCell } from './locales.ts'
import { copyTextWithFeedback } from './interaction-primitives.ts'
import { createSessionStore, createUseEvidence, type EvidenceStoreHandle } from './session-store/index.ts'
import { collectSnapshotSources, collectSnapshotUnknownGroups, resolveDisplayRulesSource } from './snapshot-summary.ts'

interface EvidenceItemData {
  readonly evidenceId?: string
  readonly kind?: string
  readonly origin?: string
  readonly sourceType?: string
  readonly format?: string
  readonly sheet?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly reason?: string
  readonly rows?: number
  readonly warnings?: readonly string[]
  readonly columns?: readonly string[]
}

interface EvidenceHighlight {
  readonly start?: number
  readonly end?: number
}

interface EvidenceRowData {
  readonly headers?: readonly string[]
  readonly values?: readonly string[]
}

interface OriginalEvidenceResult {
  readonly ok?: boolean
  readonly verified?: boolean
  readonly kind?: string
  readonly reason?: string
  readonly message?: string
  readonly truncated?: boolean
  readonly row?: EvidenceRowData
  readonly text?: string
  readonly highlight?: EvidenceHighlight
  readonly note?: string
  readonly provenanceHeader?: UnknownRecord
}

interface EvidenceGroupData {
  readonly label?: string
  readonly confidence?: string
  readonly state?: string
  readonly detail?: string
  readonly reasoning?: string
  readonly evidence?: readonly EvidenceItemData[]
}

interface DrawerSpec {
  readonly kicker?: string
  readonly title?: string
  readonly sub?: string
  readonly note?: string
  readonly focusEvidenceId?: string | null
  readonly groups?: readonly EvidenceGroupData[]
}

export function createEvidenceWorkbench(React: ReactLike, ui: UiPrimitives, evidenceStore?: EvidenceStoreHandle) {
  const { h, Badge, ConfidenceBadge, Icon, Tooltip } = ui
  const { useEffect, useState } = React
  const useRef: <T>(initial: T) => { current: T } = React.useRef
    ? (<T,>(initial: T) => React.useRef!(initial))
    : (<T,>(initial: T) => ({ current: initial }))
  if (!evidenceStore && typeof window !== 'undefined' && typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn('deals-butler: createEvidenceWorkbench called without shared evidenceStore; using isolated store')
  }
  const useEvidence = createUseEvidence(React, evidenceStore ?? createSessionStore())

  function sourceTypeLabel(t: TranslatorFn, sourceType: unknown) {
    if (sourceType === 'email') return t('sourceEmail')
    if (sourceType === 'meeting') return t('sourceMeeting')
    if (sourceType === 'phone') return t('sourcePhone')
    if (sourceType === 'document') return t('sourceDocument')
    return ''
  }

  function sourceLabel(t: TranslatorFn, item: EvidenceItemData) {
    const origin = item.origin === 'l1' ? ' · L1' : ''
    const sourceTypeText = item.sourceType ? sourceTypeLabel(t, item.sourceType) : ''
    const sourceType = item.origin === 'l1' && sourceTypeText ? ` · ${sourceTypeText}` : ''
    const sheet = item.format === 'xlsx' && item.sheet ? ` · ${item.sheet}` : ''
    const warnings = Array.isArray(item.warnings) && item.warnings.length > 0 ? ` · ${item.warnings.join('；')}` : ''
    return `${item.file ?? ''}${origin}${sourceType}${sheet}${item.kind === 'table' && Number.isInteger(item.rows) ? ` · ${item.rows} ${t('rowsUnit')}` : ''}${item.reason ? ` · ${item.reason}` : ''}${warnings}`
  }

  function HighlightedSource({ text, highlight }: { text: string; highlight?: EvidenceHighlight }) {
    const start = highlight?.start
    const end = highlight?.end
    if (typeof start === 'number' && typeof end === 'number' && Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= text.length && start < end) {
      return h('pre', { className: 'dbt-original-text' },
        text.slice(0, start),
        h('mark', null, text.slice(start, end)),
        text.slice(end),
      )
    }
    return h('pre', { className: 'dbt-original-text' }, text)
  }

  function OriginalContent({ t, result }: { t: TranslatorFn; result: OriginalEvidenceResult | null | undefined }) {
    if (!result || typeof result !== 'object') return null
    const verified = result.verified !== false
    const kindKey = result.kind === 'table'
      ? 'originalTable'
      : result.kind === 'snapshot'
        ? 'originalSnapshot'
        : 'originalDocument'
    const row = result.row
    const prov = result.provenanceHeader && typeof result.provenanceHeader === 'object'
      ? result.provenanceHeader
      : null
    const provProvider = typeof prov?.providerLabel === 'string' && prov.providerLabel.trim() !== ''
      ? prov.providerLabel.trim()
      : null
    const provFetchedAt = typeof prov?.fetchedAt === 'string' && prov.fetchedAt.trim() !== ''
      ? prov.fetchedAt.trim()
      : null
    const provReadOnly = prov?.readOnlyVerified === true
    const provUntrusted = prov?.untrustedExternal === true
    return h('div', { className: 'dbt-original' },
      prov ? h('div', { className: 'dbt-ev-provenance', 'data-testid': 'original-provenance-header' },
        h('div', { className: 'dbt-ev-prov-row' },
          provProvider ? h('strong', null, provProvider) : null,
          provReadOnly ? h(Badge, { tone: 'success' }, t('evProvReadOnly')) : null,
          provFetchedAt ? h('span', { className: 'dbt-muted' }, `${t('evProvFetchedAt')} ${provFetchedAt}`) : null,
        ),
        provUntrusted ? h('span', { className: 'dbt-ev-untrusted' }, t('evProvUntrusted')) : null,
      ) : null,
      h('div', { className: 'dbt-original-status' },
        h('span', { className: 'dbt-evidence-type' }, t(kindKey)),
        verified ? null : h('span', { className: 'dbt-original-error' }, t('originalSourceChanged')),
      ),
      !verified && result.reason ? h('p', { className: 'dbt-original-note' }, result.reason) : null,
      (result.truncated || prov?.truncated === true) ? h('p', { className: 'dbt-original-note' }, prov ? t('evidenceTruncatedNote') : t('originalTruncated')) : null,
      row && Array.isArray(row.headers) && Array.isArray(row.values)
        ? h('div', { className: 'dbt-original-table-wrap' },
          h('table', { className: 'dbt-original-table' },
            h('thead', null, h('tr', null, row.headers.map((header, index) => h('th', { key: index }, header)))),
            h('tbody', null, h('tr', null, row.headers.map((header, index) => {
              const rawVal = row.values?.[index] ?? ''
              const formattedMoney = formatRawCentsCell(rawVal, header, result.kind === 'snapshot')
              if (formattedMoney) {
                return h('td', { key: index, className: 'dbt-tabular', 'data-raw-value': rawVal },
                  Tooltip ? h(Tooltip, { content: rawVal }, h('span', null, formattedMoney)) : formattedMoney,
                )
              }
              return h('td', { key: index }, rawVal)
            }))),
          ),
        )
        : (typeof result.text === 'string' ? h(HighlightedSource, { text: result.text, highlight: result.highlight }) : null),
      result.note ? h('p', { className: 'dbt-original-note' }, result.note) : null,
    )
  }

  function EvidenceItem({ t, item, asOf, quarter, defaultOpen = false }: {
    t: TranslatorFn
    item: EvidenceItemData
    asOf?: string
    quarter?: string
    defaultOpen?: boolean
  }) {
    const isEn = t('archLocale') === 'en'
    const [open, setOpen] = useState(defaultOpen)
    const evidenceId = typeof item?.evidenceId === 'string' ? item.evidenceId : null
    const sourceTypeText = item?.origin === 'l1' && item.sourceType ? `L1 · ${sourceTypeLabel(t, item.sourceType)}` : null

    // focusEvidenceId is a request, not just an initial default: React may
    // reuse this EvidenceItem (same evidenceId key) across drawers, keeping
    // the old open=false state. Promote the focus flag to open when it flips.
    useEffect(() => {
      if (defaultOpen) setOpen(true)
    }, [defaultOpen])

    const state = useEvidence({
      evidenceId,
      asOf,
      quarter,
      enabled: open,
    })

    return h('div', { className: 'dbt-evidence-item', 'data-evidence-id': evidenceId ?? undefined },
      h('div', { className: 'dbt-evidence-meta' },
        h('span', { className: 'dbt-evidence-type' }, t(evidenceKindKey(item))),
        h('span', { className: 'dbt-evidence-file' }, item.file ?? ''),
        sourceTypeText ? h('span', { className: 'dbt-evidence-source' }, sourceTypeText) : null,
        item.locator ? h('span', { className: 'dbt-evidence-locator' }, localizeEvidenceLocator(item.locator, t)) : null,
        Array.isArray(item.columns) && item.columns.length > 0 ? h('span', { className: 'dbt-evidence-columns' }, `${t('columnsLabel')} ${item.columns.join('、')}`) : null,
      ),
      h('p', { className: 'dbt-evidence-excerpt' }, item.excerpt ?? ''),
      item.reason ? h('p', { className: 'dbt-evidence-reason' }, item.reason) : null,
      evidenceId === null ? null : h('button', {
        type: 'button',
        className: 'dbt-evidence-btn dbt-evidence-open',
        'aria-expanded': open,
        onClick: () => setOpen(!open),
      }, h(Icon, { name: 'doc' }), open ? t('closeOriginal') : t('openOriginal')),
      open ? (state.loading
        ? h('div', { className: 'dbt-original' }, h('p', { className: 'dbt-original-note' }, t('originalLoading')))
        : state.error
          ? h('div', { className: 'dbt-original' },
            h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}${isEn ? ': ' : '：'}${state.error}`),
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              style: { marginTop: 6 },
              onClick: () => state.retry(),
            }, t('retry')),
          )
          : state.data
            ? h(OriginalContent, { t, result: state.data as OriginalEvidenceResult })
            : null)
        : null,
    )
  }

  function EvidenceGroup({ t, group, asOf, quarter, focusEvidenceId }: {
    t: TranslatorFn
    group: EvidenceGroupData
    asOf?: string
    quarter?: string
    focusEvidenceId?: string | null
  }) {
    const isEn = t('archLocale') === 'en'
    const items = Array.isArray(group.evidence) ? group.evidence : []
    return h('section', { className: 'dbt-drawer-section dbt-evidence-group' },
      h('div', { className: 'dbt-evidence-group-head' },
        h('span', { className: 'dbt-evidence-group-label' }, group.label),
        group.confidence ? h(ConfidenceBadge, { value: group.confidence, t }) : null,
        group.state ? h(Badge, { tone: 'neutral' }, group.state) : null,
      ),
      group.detail ? h('p', { className: 'dbt-risk-detail' }, group.detail) : null,
      group.reasoning ? h('p', { className: 'dbt-risk-reason' }, `${t('reasoning')}${isEn ? ': ' : '：'}${group.reasoning}`) : null,
      items.length === 0
        ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
        : h('div', { className: 'dbt-evidence-list' }, items.map((item, index) => h(EvidenceItem, {
          key: item?.evidenceId ? `${item.evidenceId}-${index}` : index,
          t,
          item,
          asOf,
          quarter,
          defaultOpen: Boolean(focusEvidenceId && item?.evidenceId === focusEvidenceId),
        }))),
    )
  }

  function EvidenceDrawer({ t, drawer, asOf, quarter }: {
    t: TranslatorFn
    drawer: DrawerSpec | null | undefined
    asOf?: string
    quarter?: string
  }) {
    const groups = Array.isArray(drawer?.groups) ? drawer.groups : []
    return h('div', { className: 'dbt-drawer-content' },
      groups.length === 0
        ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
        : groups.map((group, index) => h(EvidenceGroup, {
          key: index,
          t,
          group,
          asOf,
          quarter,
          focusEvidenceId: drawer?.focusEvidenceId ?? null,
        })),
      drawer?.note ? h('p', { className: 'dbt-drawer-note' }, drawer.note) : null,
    )
  }

  function SourceGroup({ t, title, items }: { t: TranslatorFn; title: string; items: readonly EvidenceItemData[] }) {
    return h('div', { className: 'dbt-sources-group' },
      h('strong', null, title),
      items.length === 0
        ? h('span', { className: 'dbt-muted' }, '—')
        : h('ul', null, items.map((item, index) => h('li', { key: `${item.file ?? ''}-${index}` }, sourceLabel(t, item)))),
    )
  }

  function DataDrawer({ t, data }: { t: TranslatorFn; data: UnknownRecord | null | undefined }) {
    const isEn = t('archLocale') === 'en'
    const [copiedDir, setCopiedDir] = useState(false)
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const mountedRef = useRef(true)
    useEffect(() => {
      mountedRef.current = true
      return () => {
        mountedRef.current = false
        if (copyTimerRef.current !== null) {
          clearTimeout(copyTimerRef.current)
          copyTimerRef.current = null
        }
      }
    }, [])
    const sources = collectSnapshotSources(data)
    const rawDataDir = typeof data?.dataDir === 'string' ? data.dataDir : ''
    const normDir = rawDataDir.replace(/\\/g, '/').replace(/\/+$/, '')
    const shortDataDir = normDir ? (normDir.split('/').pop() || normDir) : '—'
    const facts = [
      [t('dataAsOf'), String(data?.asOf ?? '—')],
      [t('quarter'), String(data?.quarter ?? '—')],
      [t('readAt'), formatDateTime(data?.generatedAt)],
      [t('dataNature'), data?.ok === true ? (data.demo ? t('demoTag') : t('businessData')) : '—'],
    ]
    const unknownGroups = collectSnapshotUnknownGroups(data, {
      money: t('questions.money'),
      risk: t('questions.risk'),
      quote: t('questions.quote'),
      dealBoard: t('v8.dealBoardUnknownsHeading'),
    })
    const overviewRec = data?.overview && typeof data.overview === 'object' ? data.overview as UnknownRecord : null
    const healthRec = data?.health && typeof data.health === 'object' ? data.health as UnknownRecord : null
    const quotesRec = data?.quotes && typeof data.quotes === 'object' ? data.quotes as UnknownRecord : null
    const questions = [
      { label: t('questions.money'), value: overviewRec },
      { label: t('questions.risk'), value: healthRec },
      { label: t('questions.quote'), value: quotesRec },
    ]
    const assumptionGroups = questions
      .map(({ label, value }) => ({ label, items: Array.isArray(value?.assumptions) ? value.assumptions.map(String) : [] }))
      .filter((group) => group.items.length > 0)
    const rules = resolveDisplayRulesSource(data)
    const warnings = [...new Set([
      ...(Array.isArray(overviewRec?.rulesWarnings) ? overviewRec.rulesWarnings.map(String) : []),
      ...(Array.isArray(healthRec?.rulesWarnings) ? healthRec.rulesWarnings.map(String) : []),
      ...(Array.isArray(quotesRec?.rulesWarnings) ? quotesRec.rulesWarnings.map(String) : []),
    ])]
    return h('div', { className: 'dbt-drawer-content' },
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('dataFacts')),
        h('dl', { className: 'dbt-kv' },
          facts.flatMap(([label, value], index) => [
            h('dt', { key: `dt-${index}` }, label),
            h('dd', { key: `dd-${index}` }, value),
          ]),
          h('dt', { key: 'dt-datadir' }, t('dataDir')),
          h('dd', { key: 'dd-datadir' },
            h('div', { className: 'dbt-data-dir-summary' },
              h('span', null, shortDataDir !== '—' ? `${shortDataDir}/` : '—'),
              rawDataDir ? h('button', {
                type: 'button',
                className: 'dbt-chip-btn',
                'data-testid': 'copy-data-dir-btn',
                onClick: () => {
                  void copyTextWithFeedback(rawDataDir).then((res) => {
                    if (!res.ok || !mountedRef.current) return
                    setCopiedDir(true)
                    if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
                    if (typeof setTimeout === 'function') {
                      copyTimerRef.current = setTimeout(() => {
                        copyTimerRef.current = null
                        if (mountedRef.current) setCopiedDir(false)
                      }, 1600)
                    }
                  })
                },
              }, copiedDir ? t('dataDirCopied') : t('dataDirCopyBtn')) : null,
            ),
            rawDataDir && rawDataDir !== shortDataDir
              ? h('details', { className: 'dbt-data-dir-details' },
                h('summary', null, t('dataDirDetailsLabel')),
                h('code', { className: 'dbt-data-dir-code' }, rawDataDir),
              )
              : null,
          ),
        ),
      ),
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('dataSources')),
        h(SourceGroup, { t, title: t('sourcesRead'), items: sources.read }),
        h(SourceGroup, { t, title: t('sourcesSkipped'), items: sources.skipped }),
      ),
      (rules || warnings.length > 0) ? h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('rules')),
        rules ? h('p', { className: 'dbt-drawer-note' }, `${t('rulesSource')}${isEn ? ': ' : '：'}${rules.file} · ${rules.status}${rules.reason ? ` · ${rules.reason}` : ''}`) : null,
        warnings.length > 0 ? h('div', null,
          h('h4', null, t('rulesWarnings')),
          h('ul', { className: 'dbt-plain-list' }, warnings.map((warning, index) => h('li', { key: index }, warning))),
        ) : null,
      ) : null,
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('assumptions')),
        assumptionGroups.length === 0
          ? h('p', { className: 'dbt-drawer-note' }, '—')
          : assumptionGroups.map((group) => h('div', { key: group.label },
            h('h4', null, group.label),
            h('ul', { className: 'dbt-plain-list' }, group.items.map((item, index) => h('li', { key: index }, item))),
          )),
      ),
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('unknowns')),
        unknownGroups.length === 0
          ? h('p', { className: 'dbt-drawer-note' }, '—')
          : unknownGroups.map((group) => h('div', { key: group.label },
            h('h4', null, group.label),
            h('ul', { className: 'dbt-plain-list' }, group.items.map((item, index) => h('li', { key: index },
              `${item.item}${isEn ? ': ' : '：'}${item.reason}${item.needed ? ` · ${t('needed')}${isEn ? ': ' : '：'}${item.needed}` : ''}`,
            ))),
          )),
      ),
    )
  }

  function DrawerShell({ t, drawer, onClose, closeRef, drawerRef, docked = false, children }: {
    t: TranslatorFn
    drawer: DrawerSpec | null | undefined
    onClose: () => void
    closeRef?: ClientRef<unknown>
    drawerRef?: ClientRef<unknown>
    docked?: boolean
    children?: ClientElement | readonly ClientElement[] | null
  }) {
    const closeBtn = h('button', {
      ref: closeRef,
      type: 'button',
      className: 'dbt-drawer-close',
      'aria-label': t('close'),
      onClick: onClose,
    }, h(Icon, { name: 'x' }))
    const aside = h('aside', {
      ref: drawerRef,
      className: docked ? 'dbt-workbench-dock' : 'dbt-drawer',
      role: 'dialog',
      'aria-modal': docked ? undefined : true,
      'aria-labelledby': 'dbt-drawer-title',
    },
      h('header', { className: 'dbt-drawer-header' },
        h('div', null,
          drawer?.kicker ? h('div', { className: 'dbt-drawer-kicker' }, drawer.kicker) : null,
          h('h2', { id: 'dbt-drawer-title', className: 'dbt-drawer-title' }, drawer?.title ?? ''),
          drawer?.sub ? h('div', { className: 'dbt-drawer-sub' }, drawer.sub) : null,
        ),
        Tooltip ? h(Tooltip, { content: t('close'), placement: 'below' }, closeBtn) : closeBtn,
      ),
      h('div', { className: 'dbt-drawer-body' }, children),
    )
    if (docked) return aside
    return h('div', { className: 'dbt-overlay' },
      h('div', { className: 'dbt-backdrop', onClick: onClose, 'aria-hidden': true }),
      aside,
    )
  }

  return {
    EvidenceItem,
    OriginalContent,
    EvidenceDrawer,
    DataDrawer,
    DrawerShell,
    collectSources: collectSnapshotSources,
  }
}
