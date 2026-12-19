import {
  PRESET_BUILTIN_ALLOWLIST,
  generateCordisOverlayYaml,
  isWriteVerbToolName,
  normalizeGuardPolicy,
} from '../engine/guard-policy.ts'
import {
  computeOverviewFiguresForThreshold,
  formatCentsBig,
  parsePercentInputToBps,
} from '../engine/quote-core.ts'
import { mergeRules } from '../engine/rules-core.ts'

export function createCustomizationStudio(React: any, ui: any, DataDrawer: any) {
  const { h, Badge } = ui
  const { useState } = React
  const useMemo = React.useMemo ?? ((fn: any) => fn())

  function CustomizationStudio({ t, data }: any) {
    const [tab, setTab] = useState('lineage' as 'lineage' | 'guard' | 'export')
    const [allowInput, setAllowInput] = useState('')
    const [serverInput, setServerInput] = useState('')
    const [provider, setProvider] = useState('deepseek' as 'deepseek' | 'openai-compatible')
    const [model, setModel] = useState('deepseek-chat')
    const [apiKeyEnv, setApiKeyEnv] = useState('DEEPSEEK_API_KEY')
    const [baseUrl, setBaseUrl] = useState('')

    const baseRules = data?.effectiveRules ?? mergeRules({}).rules
    const [thresholdPct, setThresholdPct] = useState(String(Math.round((baseRules.highConfidenceMinBps ?? 6000) / 100)))
    const [floorPct, setFloorPct] = useState(String(Math.round((baseRules.quote?.floorMarginBps ?? 1200) / 100)))
    const [targetPct, setTargetPct] = useState(String(Math.round((baseRules.quote?.targetMarginBps ?? 1800) / 100)))

    const guardPolicy = useMemo(() => {
      const mcpTools = allowInput
        .split(/[\n,]+/)
        .map((s: string) => s.trim())
        .filter((s: string) => s !== '' && s.startsWith('mcp__'))
      const servers = serverInput
        .split(/[\n,]+/)
        .map((s: string) => s.trim())
        .filter(Boolean)
      return normalizeGuardPolicy({
        allowedMcpTools: mcpTools,
        allowedMcpResourceServers: servers,
      })
    }, [allowInput, serverInput])

    const rejectedWriteTools = useMemo(
      () => (guardPolicy.allowedMcpTools ?? []).filter((name: string) => isWriteVerbToolName(name)),
      [guardPolicy],
    )

    const overlayResult = useMemo(
      () => generateCordisOverlayYaml({ provider, model, apiKeyEnv, baseUrl }),
      [provider, model, apiKeyEnv, baseUrl],
    )

    const ruleValidation = useMemo(() => {
      const thRes = parsePercentInputToBps(thresholdPct)
      const flRes = parsePercentInputToBps(floorPct)
      const tgRes = parsePercentInputToBps(targetPct)
      const errors: string[] = []
      if (!thRes.ok) errors.push(`高置信门槛：${thRes.reason}`)
      if (!flRes.ok) errors.push(`底线毛利率：${flRes.reason}`)
      if (!tgRes.ok) errors.push(`目标毛利率：${tgRes.reason}`)
      const candidate: Record<string, any> = {}
      if (thRes.ok) candidate.highConfidenceMinBps = thRes.value
      const quotePatch: Record<string, number> = {}
      if (flRes.ok) quotePatch.floorMarginBps = flRes.value
      if (tgRes.ok) quotePatch.targetMarginBps = tgRes.value
      if (Object.keys(quotePatch).length > 0) candidate.quote = quotePatch
      return { errors, candidate }
    }, [thresholdPct, floorPct, targetPct])

    const mergedPreview = useMemo(() => mergeRules(ruleValidation.candidate), [ruleValidation.candidate])
    const exportedRulesJson = useMemo(() => ({
      highConfidenceMinBps: mergedPreview.rules.highConfidenceMinBps,
      quote: {
        floorMarginBps: mergedPreview.rules.quote.floorMarginBps,
        targetMarginBps: mergedPreview.rules.quote.targetMarginBps,
      },
    }), [mergedPreview])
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
          'aria-selected': tab === 'guard',
          className: 'dbt-nav-tab',
          'aria-current': tab === 'guard' ? 'page' : undefined,
          onClick: () => setTab('guard'),
        }, t('studioTabGuard')),
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'export',
          className: 'dbt-nav-tab',
          'aria-current': tab === 'export' ? 'page' : undefined,
          onClick: () => setTab('export'),
        }, t('studioTabExport')),
      ),

      tab === 'lineage' ? h('div', { className: 'dbt-panel-card' }, h(DataDrawer, { t, data })) : null,

      tab === 'guard' ? h('div', { className: 'dbt-panel-card' },
        h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('studioGuardTitle')),
        h('p', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('studioGuardNote')),
        h('div', { className: 'dbt-chip-row' },
          PRESET_BUILTIN_ALLOWLIST.map((tool) => h(Badge, { key: tool, tone: 'neutral' }, tool)),
        ),
        h('div', { className: 'dbt-sandbox-grid' },
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-mcp-allow' }, t('studioMcpToolsLabel')),
            h('textarea', {
              id: 'dbt-mcp-allow',
              className: 'dbt-input',
              rows: 3,
              placeholder: 'mcp__kingdee__erp_query_receivables',
              value: allowInput,
              onChange: (e: any) => setAllowInput(e.target.value),
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-mcp-servers' }, t('studioMcpServersLabel')),
            h('textarea', {
              id: 'dbt-mcp-servers',
              className: 'dbt-input',
              rows: 3,
              placeholder: 'kingdee',
              value: serverInput,
              onChange: (e: any) => setServerInput(e.target.value),
            }),
          ),
        ),
        rejectedWriteTools.length > 0 ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert' },
          `以下工具命中写动作动词，即使填入白名单仍会在执行期被强制拦截：${rejectedWriteTools.join('、')}`,
        ) : null,
        h('pre', { className: 'dbt-code-pre' }, JSON.stringify(guardPolicy, null, 2)),
      ) : null,

      tab === 'export' ? h('div', { className: 'dbt-panel-card' },
        h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('studioRulesPreviewTitle')),
        h('div', { className: 'dbt-sandbox-grid', style: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } },
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-th' }, t('studioHighConfLabel')),
            h('input', {
              id: 'dbt-rule-th',
              className: 'dbt-input',
              type: 'text',
              value: thresholdPct,
              onChange: (e: any) => setThresholdPct(e.target.value),
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-fl' }, t('quoteFloorMargin')),
            h('input', {
              id: 'dbt-rule-fl',
              className: 'dbt-input',
              type: 'text',
              value: floorPct,
              onChange: (e: any) => setFloorPct(e.target.value),
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-rule-tg' }, t('quoteTargetMargin')),
            h('input', {
              id: 'dbt-rule-tg',
              className: 'dbt-input',
              type: 'text',
              value: targetPct,
              onChange: (e: any) => setTargetPct(e.target.value),
            }),
          ),
        ),
        thresholdPreview ? h('div', { className: 'dbt-metrics-row' },
          h('span', null, `${t('figures.highConfidence')} `, h('strong', null, formatCentsBig(thresholdPreview.highConfidenceCents))),
          h('span', null, `${t('figures.gap')} `, h('strong', null, formatCentsBig(thresholdPreview.gapCents))),
          h('span', null, `命中在途 ${thresholdPreview.includedCount} 单`),
        ) : null,
        ruleValidation.errors.length > 0 ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'rules-validation-error' },
          ruleValidation.errors.join('；'),
        ) : null,
        mergedPreview.warnings.length > 0 ? h('div', { className: 'dbt-sandbox-banner stress', role: 'status' },
          mergedPreview.warnings.join('；'),
        ) : null,
        h('pre', { className: 'dbt-code-pre', 'data-testid': 'rules-json-preview' }, JSON.stringify(exportedRulesJson, null, 2)),

        h('h3', { className: 'dbt-q-label', style: { margin: '12px 0 0' } }, t('studioOverlayTitle')),
        h('div', { className: 'dbt-sandbox-grid' },
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-llm-provider' }, t('studioProviderLabel')),
            h('select', {
              id: 'dbt-llm-provider',
              className: 'dbt-input',
              value: provider,
              onChange: (e: any) => setProvider(e.target.value),
            },
              h('option', { value: 'deepseek' }, 'DeepSeek (llm-deepseek)'),
              h('option', { value: 'openai-compatible' }, 'OpenAI Compatible (llm-pi-ai)'),
            ),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-llm-model' }, t('studioModelLabel')),
            h('input', {
              id: 'dbt-llm-model',
              className: 'dbt-input',
              type: 'text',
              value: model,
              onChange: (e: any) => setModel(e.target.value),
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-llm-env' }, t('studioApiEnvLabel')),
            h('input', {
              id: 'dbt-llm-env',
              className: 'dbt-input',
              type: 'text',
              value: apiKeyEnv,
              onChange: (e: any) => setApiKeyEnv(e.target.value),
            }),
          ),
          h('div', { className: 'dbt-field' },
            h('label', { htmlFor: 'dbt-llm-url' }, t('studioBaseUrlLabel')),
            h('input', {
              id: 'dbt-llm-url',
              className: 'dbt-input',
              type: 'text',
              placeholder: 'https://...',
              value: baseUrl,
              onChange: (e: any) => setBaseUrl(e.target.value),
            }),
          ),
        ),
        overlayResult.ok
          ? h('pre', { className: 'dbt-code-pre', 'data-testid': 'overlay-yaml-preview' }, overlayResult.yaml)
          : h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', 'data-testid': 'overlay-secret-error' }, overlayResult.reason),
      ) : null,
    )
  }

  return { CustomizationStudio }
}
