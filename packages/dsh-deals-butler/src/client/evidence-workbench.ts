import { evidenceKindKey, formatDateTime } from './helpers.ts'

export function createEvidenceWorkbench(React: any, ui: any) {
  const { h, Badge, ConfidenceBadge, Icon } = ui
  const { useEffect, useState } = React

  function sourceTypeLabel(t: any, sourceType: any) {
    if (sourceType === 'email') return t('sourceEmail')
    if (sourceType === 'meeting') return t('sourceMeeting')
    if (sourceType === 'phone') return t('sourcePhone')
    if (sourceType === 'document') return t('sourceDocument')
    return ''
  }

  function sourceLabel(t: any, item: any) {
    const origin = item.origin === 'l1' ? ' · L1' : ''
    const sourceTypeText = item.sourceType ? sourceTypeLabel(t, item.sourceType) : ''
    const sourceType = item.origin === 'l1' && sourceTypeText ? ` · ${sourceTypeText}` : ''
    const sheet = item.format === 'xlsx' && item.sheet ? ` · ${item.sheet}` : ''
    const warnings = Array.isArray(item.warnings) && item.warnings.length > 0 ? ` · ${item.warnings.join('；')}` : ''
    return `${item.file}${origin}${sourceType}${sheet}${item.kind === 'table' && Number.isInteger(item.rows) ? ` · ${item.rows}` : ''}${item.reason ? ` · ${item.reason}` : ''}${warnings}`
  }

  function collectSources(data: any) {
    const read = new Map()
    const skipped = new Map()
    for (const part of [data?.overview, data?.health, data?.quotes]) {
      for (const item of part?.sources?.read ?? []) {
        const key = `${item.kind ?? ''}|${item.file}`
        if (!read.has(key)) read.set(key, item)
      }
      for (const item of part?.sources?.skipped ?? []) {
        const key = `${item.kind ?? ''}|${item.file}|${item.reason ?? ''}`
        if (!skipped.has(key)) skipped.set(key, item)
      }
    }
    return { read: [...read.values()], skipped: [...skipped.values()] }
  }

  function HighlightedSource({ text, highlight }: any) {
    const start = highlight?.start
    const end = highlight?.end
    if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= text.length && start < end) {
      return h('pre', { className: 'dbt-original-text' },
        text.slice(0, start),
        h('mark', null, text.slice(start, end)),
        text.slice(end),
      )
    }
    return h('pre', { className: 'dbt-original-text' }, text)
  }

  function OriginalContent({ t, result }: any) {
    if (!result || typeof result !== 'object') return null
    const verified = result.verified !== false
    const kindKey = result.kind === 'table'
      ? 'originalTable'
      : result.kind === 'snapshot'
        ? 'originalSnapshot'
        : 'originalDocument'
    const row = result.row
    return h('div', { className: 'dbt-original' },
      h('div', { className: 'dbt-original-status' },
        h('span', { className: 'dbt-evidence-type' }, t(kindKey)),
        verified ? null : h('span', { className: 'dbt-original-error' }, t('originalSourceChanged')),
      ),
      !verified && result.reason ? h('p', { className: 'dbt-original-note' }, result.reason) : null,
      result.truncated ? h('p', { className: 'dbt-original-note' }, t('originalTruncated')) : null,
      row && Array.isArray(row.headers) && Array.isArray(row.values)
        ? h('div', { className: 'dbt-original-table-wrap' },
          h('table', { className: 'dbt-original-table' },
            h('thead', null, h('tr', null, row.headers.map((header: any, index: any) => h('th', { key: index }, header)))),
            h('tbody', null, h('tr', null, row.headers.map((_header: any, index: any) => h('td', { key: index }, row.values[index] ?? '')))),
          ),
        )
        : (typeof result.text === 'string' ? h(HighlightedSource, { text: result.text, highlight: result.highlight }) : null),
      result.note ? h('p', { className: 'dbt-original-note' }, result.note) : null,
    )
  }

  function EvidenceItem({ t, item, asOf, quarter, defaultOpen = false }: any) {
    const [open, setOpen] = useState(defaultOpen)
    const [state, setState] = useState({ loading: false, data: null as any, error: null as any })
    const evidenceId = typeof item?.evidenceId === 'string' ? item.evidenceId : null
    const sourceTypeText = item?.origin === 'l1' && item.sourceType ? `L1 · ${sourceTypeLabel(t, item.sourceType)}` : null

    // focusEvidenceId is a request, not just an initial default: React may
    // reuse this EvidenceItem (same evidenceId key) across drawers, keeping
    // the old open=false state. Promote the focus flag to open when it flips.
    useEffect(() => {
      if (defaultOpen) setOpen(true)
    }, [defaultOpen])

    useEffect(() => {
      if (!open || evidenceId === null) return undefined
      const controller = new AbortController()
      setState({ loading: true, data: null, error: null })
      const params = new URLSearchParams()
      params.set('id', evidenceId)
      if (asOf) params.set('asOf', asOf)
      if (quarter) params.set('quarter', quarter)
      fetch(`/deals-butler/evidence?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      })
        .then(async (response) => {
          let payload = null
          try {
            payload = await response.json()
          } catch {
            payload = null
          }
          if (!response.ok) throw new Error(payload?.message || `HTTP ${response.status}`)
          if (payload === null || typeof payload !== 'object' || payload.ok !== true) {
            throw new Error(payload?.message || 'EVIDENCE_FAILED')
          }
          setState({ loading: false, data: payload, error: null })
        })
        .catch((error) => {
          if (error?.name === 'AbortError') return
          setState({ loading: false, data: null, error: error instanceof Error ? error.message : String(error) })
        })
      return () => controller.abort()
    }, [open, evidenceId, asOf, quarter])

    return h('div', { className: 'dbt-evidence-item', 'data-evidence-id': evidenceId ?? undefined },
      h('div', { className: 'dbt-evidence-meta' },
        h('span', { className: 'dbt-evidence-type' }, t(evidenceKindKey(item))),
        h('span', { className: 'dbt-evidence-file' }, item.file ?? ''),
        sourceTypeText ? h('span', { className: 'dbt-evidence-source' }, sourceTypeText) : null,
        item.locator ? h('span', { className: 'dbt-evidence-locator' }, item.locator) : null,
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
          ? h('div', { className: 'dbt-original' }, h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`))
          : state.data
            ? h(OriginalContent, { t, result: state.data })
            : null)
        : null,
    )
  }

  function EvidenceGroup({ t, group, asOf, quarter, focusEvidenceId }: any) {
    const items = Array.isArray(group.evidence) ? group.evidence : []
    return h('section', { className: 'dbt-drawer-section dbt-evidence-group' },
      h('div', { className: 'dbt-evidence-group-head' },
        h('span', { className: 'dbt-evidence-group-label' }, group.label),
        group.confidence ? h(ConfidenceBadge, { value: group.confidence, t }) : null,
        group.state ? h(Badge, { tone: 'neutral' }, group.state) : null,
      ),
      group.detail ? h('p', { className: 'dbt-risk-detail' }, group.detail) : null,
      group.reasoning ? h('p', { className: 'dbt-risk-reason' }, `${t('reasoning')}：${group.reasoning}`) : null,
      items.length === 0
        ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
        : h('div', { className: 'dbt-evidence-list' }, items.map((item: any, index: any) => h(EvidenceItem, {
          key: item?.evidenceId ? `${item.evidenceId}-${index}` : index,
          t,
          item,
          asOf,
          quarter,
          defaultOpen: Boolean(focusEvidenceId && item?.evidenceId === focusEvidenceId),
        }))),
    )
  }

  function EvidenceDrawer({ t, drawer, asOf, quarter }: any) {
    const groups = Array.isArray(drawer?.groups) ? drawer.groups : []
    return h('div', { className: 'dbt-drawer-content' },
      groups.length === 0
        ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
        : groups.map((group: any, index: any) => h(EvidenceGroup, {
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

  function SourceGroup({ t, title, items }: any) {
    return h('div', { className: 'dbt-sources-group' },
      h('strong', null, title),
      items.length === 0
        ? h('span', { className: 'dbt-muted' }, '—')
        : h('ul', null, items.map((item: any, index: any) => h('li', { key: `${item.file}-${index}` }, sourceLabel(t, item)))),
    )
  }

  function DataDrawer({ t, data }: any) {
    const sources = collectSources(data)
    const facts = [
      [t('dataAsOf'), data?.asOf ?? '—'],
      [t('quarter'), data?.quarter ?? '—'],
      [t('readAt'), formatDateTime(data?.generatedAt)],
      [t('dataDir'), data?.dataDir ?? '—'],
      [t('dataNature'), data?.ok === true ? (data.demo ? t('demoTag') : t('businessData')) : '—'],
    ]
    const questions = [
      { label: t('questions.money'), value: data?.overview },
      { label: t('questions.risk'), value: data?.health },
      { label: t('questions.quote'), value: data?.quotes },
    ]
    const unknownGroups = questions
      .map(({ label, value }) => ({ label, items: value?.unknowns ?? [] }))
      .filter((group) => group.items.length > 0)
    const assumptionGroups = questions
      .map(({ label, value }) => ({ label, items: value?.assumptions ?? [] }))
      .filter((group) => group.items.length > 0)
    const rules = data?.overview?.rulesSource ?? data?.health?.rulesSource ?? data?.quotes?.rulesSource
    const warnings = [...new Set([
      ...(data?.overview?.rulesWarnings ?? []),
      ...(data?.health?.rulesWarnings ?? []),
      ...(data?.quotes?.rulesWarnings ?? []),
    ])]
    return h('div', { className: 'dbt-drawer-content' },
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('dataFacts')),
        h('dl', { className: 'dbt-kv' },
          facts.flatMap(([label, value], index) => [
            h('dt', { key: `dt-${index}` }, label),
            h('dd', { key: `dd-${index}` }, value),
          ]),
        ),
      ),
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('dataSources')),
        h(SourceGroup, { t, title: t('sourcesRead'), items: sources.read }),
        h(SourceGroup, { t, title: t('sourcesSkipped'), items: sources.skipped }),
      ),
      (rules || warnings.length > 0) ? h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('rules')),
        rules ? h('p', { className: 'dbt-drawer-note' }, `${t('rulesSource')}：${rules.file} · ${rules.status}${rules.reason ? ` · ${rules.reason}` : ''}`) : null,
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
            h('ul', { className: 'dbt-plain-list' }, group.items.map((item: any, index: any) => h('li', { key: index }, item))),
          )),
      ),
      h('section', { className: 'dbt-drawer-section' },
        h('h3', null, t('unknowns')),
        unknownGroups.length === 0
          ? h('p', { className: 'dbt-drawer-note' }, '—')
          : unknownGroups.map((group) => h('div', { key: group.label },
            h('h4', null, group.label),
            h('ul', { className: 'dbt-plain-list' }, group.items.map((item: any, index: any) => h('li', { key: index },
              `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
            ))),
          )),
      ),
    )
  }

  function DrawerShell({ t, drawer, onClose, closeRef, drawerRef, docked = false, children }: any) {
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
        h('button', {
          ref: closeRef,
          type: 'button',
          className: 'dbt-drawer-close',
          'aria-label': t('close'),
          onClick: onClose,
        }, h(Icon, { name: 'x' })),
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
    collectSources,
  }
}
