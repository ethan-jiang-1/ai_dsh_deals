import {
  computeOverviewFiguresForThreshold,
  formatBpsAsPercentInput,
  formatCentsBig,
  parsePercentInputToBps,
} from '../engine/quote-core.ts'
import { buildIncrementalRulesExport, mergeRules } from '../engine/rules-core.ts'

export function createCustomizationStudio(React: any, ui: any, DataDrawer: any) {
  const { h } = ui
  const { useEffect, useState } = React
  const useMemo = React.useMemo ?? ((fn: any) => fn())
  const useRef = React.useRef ?? ((init: any) => ({ current: init }))

  function CustomizationStudio({ t, data, initialTab = 'lineage' }: any) {
    const [tab, setTab] = useState(initialTab as 'lineage' | 'rules')
    const [copyStatus, setCopyStatus] = useState(null as 'ok' | 'err' | null)

    const baseRules = data?.effectiveRules ?? mergeRules({}).rules
    const loadedThreshold = formatBpsAsPercentInput(baseRules.highConfidenceMinBps ?? 6000)
    const loadedFloor = formatBpsAsPercentInput(baseRules.quote?.floorMarginBps ?? 1200)
    const loadedTarget = formatBpsAsPercentInput(baseRules.quote?.targetMarginBps ?? 1800)

    const [thresholdPct, setThresholdPct] = useState(loadedThreshold)
    const [floorPct, setFloorPct] = useState(loadedFloor)
    const [targetPct, setTargetPct] = useState(loadedTarget)
    const editedRef = useRef(false)
    const previousLoadedRef = useRef({ threshold: loadedThreshold, floor: loadedFloor, target: loadedTarget })

    useEffect(() => {
      const previous = previousLoadedRef.current
      previousLoadedRef.current = { threshold: loadedThreshold, floor: loadedFloor, target: loadedTarget }
      const noPendingEdit = !editedRef.current
        || (thresholdPct === previous.threshold && floorPct === previous.floor && targetPct === previous.target)
      if (noPendingEdit) {
        setThresholdPct(loadedThreshold)
        setFloorPct(loadedFloor)
        setTargetPct(loadedTarget)
        editedRef.current = false
      } else {
        if (thresholdPct === previous.threshold) setThresholdPct(loadedThreshold)
        if (floorPct === previous.floor) setFloorPct(loadedFloor)
        if (targetPct === previous.target) setTargetPct(loadedTarget)
      }
    }, [loadedThreshold, loadedFloor, loadedTarget])

    const ruleValidation = useMemo(() => {
      const thRes = parsePercentInputToBps(thresholdPct)
      const flRes = parsePercentInputToBps(floorPct)
      const tgRes = parsePercentInputToBps(targetPct)
      const errors: string[] = []
      if (!thRes.ok) errors.push(t('studioErrHighConf'))
      if (!flRes.ok) errors.push(t('studioErrFloor'))
      if (!tgRes.ok) errors.push(t('studioErrTarget'))
      const edits: {
        highConfidenceMinBps?: number
        quote?: { floorMarginBps?: number; targetMarginBps?: number }
      } = {}
      if (thRes.ok) edits.highConfidenceMinBps = thRes.value
      const quotePatch: { floorMarginBps?: number; targetMarginBps?: number } = {}
      if (flRes.ok) quotePatch.floorMarginBps = flRes.value
      if (tgRes.ok) quotePatch.targetMarginBps = tgRes.value
      if (Object.keys(quotePatch).length > 0) edits.quote = quotePatch
      return { errors, edits }
    }, [thresholdPct, floorPct, targetPct])

    const exportedRulesJson = useMemo(
      () => buildIncrementalRulesExport(data?.rulesOverrides ?? {}, ruleValidation.edits),
      [data?.rulesOverrides, ruleValidation.edits],
    )
    const mergedPreview = useMemo(() => mergeRules(exportedRulesJson), [exportedRulesJson])
    const targetBelowFloor = mergedPreview.rules.quote.targetMarginBps < mergedPreview.rules.quote.floorMarginBps
    const serializedJson = useMemo(() => `${JSON.stringify(exportedRulesJson, null, 2)}\n`, [exportedRulesJson])

    const thresholdPreview = useMemo(() => {
      const pool = data?.overview?.thresholdPreviewPool
      if (!Array.isArray(pool)) return null
      return computeOverviewFiguresForThreshold(
        data?.overview?.figures?.targetCents ?? null,
        data?.overview?.figures?.signedCents ?? null,
        pool,
        data?.quarter ?? '',
        mergedPreview.rules.stageProbabilitiesBps,
        mergedPreview.rules.highConfidenceMinBps,
      )
    }, [data, mergedPreview])

    const handleReset = () => {
      editedRef.current = false
      setThresholdPct(loadedThreshold)
      setFloorPct(loadedFloor)
      setTargetPct(loadedTarget)
      setCopyStatus(null)
    }

    const handleCopy = async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(serializedJson)
          setCopyStatus('ok')
          return
        }
        setCopyStatus('err')
      } catch {
        setCopyStatus('err')
      }
    }

    const handleDownload = () => {
      if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return
      const blob = new Blob([serializedJson], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = '规则.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    }

    return h('div', { className: 'dbt-studio' },
      h('div', { className: 'dbt-tabs', role: 'tablist' },
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'lineage',
          className: 'dbt-nav-tab',
          'aria-current': tab === 'lineage' ? 'page' : undefined,
          onClick: () => setTab('lineage'),
        }, t('studioTabLineage')),
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'rules',
          className: 'dbt-nav-tab',
          'aria-current': tab === 'rules' ? 'page' : undefined,
          onClick: () => setTab('rules'),
        }, t('studioTabRules')),
      ),

      tab === 'lineage' ? h('div', { className: 'dbt-panel-card' }, h(DataDrawer, { t, data })) : null,

      tab === 'rules' ? h('div', { className: 'dbt-panel-card' },
        h('div', { className: 'dbt-sandbox-head' },
          h('div', null,
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('studioRulesPreviewTitle')),
            h('p', { className: 'dbt-detail-note', style: { marginTop: 4 } }, t('studioRulesPreservedNote')),
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              onClick: handleReset,
            }, t('studioResetRules')),
            h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'copy-rules-btn',
              disabled: ruleValidation.errors.length > 0,
              onClick: () => { void handleCopy() },
            }, copyStatus === 'ok' ? t('studioCopied') : t('studioCopyJson')),
            h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'download-rules-btn',
              disabled: ruleValidation.errors.length > 0,
              onClick: handleDownload,
            }, t('studioDownloadJson')),
          ),
        ),
        copyStatus === 'err' ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'status' }, t('studioCopyFailed')) : null,
        h('div', { className: 'dbt-sandbox-grid', style: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } },
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-th' }, t('studioHighConfLabel')),
            h('input', {
              id: 'dbt-rule-th',
              className: 'dbt-input',
              type: 'text',
              inputMode: 'decimal',
              value: thresholdPct,
              onChange: (e: any) => { editedRef.current = true; setCopyStatus(null); setThresholdPct(e.target.value) },
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-fl' }, t('quoteFloorMargin')),
            h('input', {
              id: 'dbt-rule-fl',
              className: 'dbt-input',
              type: 'text',
              inputMode: 'decimal',
              value: floorPct,
              onChange: (e: any) => { editedRef.current = true; setCopyStatus(null); setFloorPct(e.target.value) },
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-tg' }, t('quoteTargetMargin')),
            h('input', {
              id: 'dbt-rule-tg',
              className: 'dbt-input',
              type: 'text',
              inputMode: 'decimal',
              value: targetPct,
              onChange: (e: any) => { editedRef.current = true; setCopyStatus(null); setTargetPct(e.target.value) },
            }),
          ),
        ),
        thresholdPreview ? h('div', { className: 'dbt-metrics-row' },
          h('span', null, `${t('figures.highConfidence')} `, h('strong', null, formatCentsBig(thresholdPreview.highConfidenceCents))),
          h('span', null, `${t('figures.gap')} `, h('strong', null, formatCentsBig(thresholdPreview.gapCents))),
          h('span', null, `${t('studioMatchedDeals')} `, h('strong', null, String(thresholdPreview.includedCount))),
        ) : null,
        ruleValidation.errors.length > 0 ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'rules-validation-error' },
          ruleValidation.errors.join(' · '),
        ) : null,
        targetBelowFloor ? h('div', { className: 'dbt-sandbox-banner stress', role: 'status' },
          t('studioWarnTargetBelowFloor'),
        ) : null,
        h('pre', { className: `dbt-code-pre${ruleValidation.errors.length > 0 ? ' stale' : ''}`, 'data-testid': 'rules-json-preview' }, serializedJson),
        h('p', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('studioRulesNote')),
      ) : null,
    )
  }

  return { CustomizationStudio }
}
