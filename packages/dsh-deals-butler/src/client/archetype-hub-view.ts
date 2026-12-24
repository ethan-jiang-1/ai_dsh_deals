/**
 * Dual-perspective Archetype Blueprints & Workflow Hub for `deals-config-hub` Tab 3.
 *
 * - Default boss view: 100% business language (passes 21-term BOSS_BANNED_JARGON
 *   and EN zero-CJK gates; no file extensions, technical jargon, or auto-schedule).
 * - Collapsed consultant drawer: directory paths + incremental `*.override.json`
 *   export powered by `buildArchetypeOverrideFiles()`.
 *
 * Zero top-level React import (factory receives `(React, ui)`), zero `any`.
 */
import { formatCentsBig } from '../engine/quote-core.ts'
import {
  ARCHETYPE_THRESHOLD_LIMITS,
  buildArchetypeOverrideFiles,
  type ArchetypeProjection,
  type ArchetypeProjectionItem,
  type ThresholdRange,
  type WorkflowSpec,
  type WorkflowStageId,
  type WorkflowStageSpec,
} from '../engine/declarative-eval.ts'
import { buildWorkflowOverrideJson } from '../engine/workflow-gate-core.ts'

interface TranslateFn {
  (key: string): string
}

interface UiKit {
  readonly h: (tag: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => unknown
  readonly Badge: unknown
  readonly Icon: unknown
}

interface ReactLike {
  readonly useState: <T>(init: T | (() => T)) => [T, (next: T | ((prev: T) => T)) => void]
  readonly useMemo?: <T>(fn: () => T, deps: readonly unknown[]) => T
}

const STAGE_LABEL_EN: Readonly<Record<WorkflowStageId, string>> = Object.freeze({
  'intake-clarify': 'Intake & Clarify',
  'pre-analyze': 'Pre-Check Evidence',
  'analyze-review': 'Calculate & Stress',
  'post-verdict': 'Negotiation Brief',
  'cadence-followup': 'Follow-up Cadence',
})

const EXECUTOR_LABELS: Readonly<Record<string, { readonly zh: string; readonly en: string; readonly tone: string }>> = Object.freeze({
  'guided-sop': { zh: '分步引导', en: 'Guided Steps', tone: 'brand' },
  'host-pipeline': { zh: '确定性测算', en: 'Auto Calculation', tone: 'success' },
  'dsh-workflow': { zh: '编排流程', en: 'Workflow Run', tone: 'neutral' },
  'schedule-template': { zh: '提醒模板（须确认）', en: 'Reminder Template (Manual)', tone: 'warn' },
})

function formatThresholdValue(value: number, unit: ThresholdRange['unit'], isEn: boolean): string {
  if (unit === 'bps') return `${(value / 100).toFixed(value % 100 === 0 ? 0 : 2)}%`
  if (unit === 'tenths-month') {
    return `${(value / 10).toFixed(value % 10 === 0 ? 0 : 1)} ${isEn ? 'mo' : '个月'}`
  }
  if (unit === 'days') return `${value} ${isEn ? 'd' : '天'}`
  if (unit === 'years') return `${value} ${isEn ? 'yr' : '年'}`
  if (unit === 'cents') {
    return formatCentsBig(BigInt(value))
  }
  return String(value)
}

function downloadTextFile(fileName: string, content: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function createArchetypeHubView(React: ReactLike, ui: UiKit) {
  const { h, Badge, Icon } = ui
  const { useState } = React
  const useMemo = React.useMemo ?? (<T,>(fn: () => T) => fn())

  return function ArchetypeHubView(props: { readonly t: TranslateFn; readonly projection: ArchetypeProjection }) {
    const { t, projection } = props
    const isEn = t('archLocale') === 'en'
    const blueprints = Array.isArray(projection?.blueprints) ? projection.blueprints : []
    const stages = Array.isArray(projection?.stages) ? projection.stages : []
    const workflows = Array.isArray(projection?.workflows) ? projection.workflows : []
    const [selectedId, setSelectedId] = useState<string>(blueprints[0]?.id ?? 'fixed-delivery')
    const [draftTexts, setDraftTexts] = useState<Record<string, Record<string, string>>>({})
    const [copyState, setCopyState] = useState<string | null>(null)

    const selected: ArchetypeProjectionItem | undefined = useMemo(
      () => blueprints.find((b) => b.id === selectedId) ?? blueprints[0],
      [blueprints, selectedId],
    )

    if (!selected) return null

    const limits = ARCHETYPE_THRESHOLD_LIMITS[selected.id] ?? {}
    const draftTextForSelected = draftTexts[selected.id] ?? {}
    const parsedDraftThresholds: Record<string, number> = {}
    for (const [k, raw] of Object.entries(draftTextForSelected)) {
      const range = limits[k]
      if (!range) continue
      if (/^-?\d+$/.test(raw.trim())) {
        const n = Number(raw.trim())
        if (Number.isSafeInteger(n) && n >= range.min && n <= range.max) parsedDraftThresholds[k] = n
      }
    }
    const effectiveThresholds: Record<string, number> = {
      ...selected.thresholds,
      ...parsedDraftThresholds,
    }
    const wfById = new Map<string, Omit<WorkflowSpec, 'skillMarkdown' | 'workflowMarkdown' | 'roleMarkdownById' | 'v2'>>(
      workflows.map((wf) => [wf.id, wf]),
    )
    const attachedSet = new Set(selected.attachedWorkflowIds)
    const hasDraftEdits = Object.keys(draftTextForSelected).length > 0
    const v2WorkflowsAll = workflows.filter((wf) => wf.v2Summary !== undefined)
    const attachedV2Workflows = v2WorkflowsAll.filter((wf) => attachedSet.has(wf.id))
    const v2WorkflowsForDrawer = attachedV2Workflows.length > 0
      ? attachedV2Workflows
      : v2WorkflowsAll
    const wfOverridePreview = useMemo(() => {
      if (attachedV2Workflows.length === 0) return ''
      return buildWorkflowOverrideJson(selected.id, {
        attach: attachedV2Workflows.map((wf) => wf.id),
      })
    }, [selected.id, attachedV2Workflows])

    const overrideFiles = useMemo(() => buildArchetypeOverrideFiles({
      id: selected.id,
      defaultThresholds: selected.defaultThresholds,
      thresholds: effectiveThresholds,
      costAdjusters: selected.costAdjusters,
      disabledClauseIds: selected.disabledClauseIds,
      clauseRules: selected.clauseRules,
      defaultWorkflowIds: selected.defaultWorkflowIds,
      attachedWorkflowIds: selected.attachedWorkflowIds,
    }), [selected, effectiveThresholds])

    const handleThresholdChange = (key: string, raw: string) => {
      setCopyState(null)
      setDraftTexts((prev) => ({
        ...prev,
        [selected.id]: {
          ...(prev[selected.id] ?? {}),
          [key]: raw,
        },
      }))
    }

    const handleResetDraft = () => {
      setCopyState(null)
      setDraftTexts((prev) => {
        const next = { ...prev }
        delete next[selected.id]
        return next
      })
    }

    const handleCopyOverride = async (kind: 'economics' | 'experience' | 'workflows' | 'wf-v2', content: string) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(content)
          setCopyState(kind)
          return
        }
        setCopyState('err')
      } catch {
        setCopyState('err')
      }
    }

    const primaryUnitLabel = (bp: ArchetypeProjectionItem): string => {
      const metric = isEn ? bp.primaryMetricLabelEn : bp.primaryMetricLabelZh
      const dir = bp.primaryDirection === 'lower-better' ? t('archDirLower') : t('archDirHigher')
      return `${metric} · ${dir}`
    }

    const overlayBadgeText = projection.overlayStatus === 'warning'
      ? t('archOverlayWarn')
      : projection.overlayStatus === 'applied'
        ? t('archOverlayApplied')
        : t('archOverlayDefault')
    const overlayTone = projection.overlayStatus === 'warning'
      ? 'warn'
      : projection.overlayStatus === 'applied'
        ? 'brand'
        : 'neutral'

    const activeClauseCount = selected.clauseRules.filter(
      (c) => c.enabled && !selected.disabledClauseIds.includes(c.id),
    ).length
    const hasScheduleLock = selected.attachedWorkflowIds.some(
      (id) => wfById.get(id)?.executor === 'schedule-template',
    )

    return h('div', { className: 'dbt-arch-wrap' },
      h('section', { className: 'dbt-arch-hub', 'data-testid': 'archetype-hub-view' },
        h('div', { className: 'dbt-arch-head' },
          h('div', null,
            h('div', { className: 'dbt-arch-title-row' },
              h('h2', { className: 'dbt-arch-title' }, t('archHubTitle')),
              h(Badge, { tone: overlayTone }, overlayBadgeText),
            ),
            h('p', { className: 'dbt-detail-note', style: { marginTop: 4 } }, t('archHubSubtitle')),
          ),
          h('div', { className: 'dbt-arch-summary-pills' },
            h(Badge, { tone: 'neutral' }, `${blueprints.length} ${t('archModelCountUnit')}`),
            h(Badge, { tone: 'neutral' }, `${stages.length} ${t('archStageCountUnit')}`),
            v2WorkflowsAll.length > 0 ? h('span', {
              className: 'dbt-tag',
              'data-tone': 'brand',
              'data-testid': 'archetype-v2-wf-summary',
            }, `${v2WorkflowsAll.length} ${t('archMultiRoleCount')}`) : null,
          ),
        ),

        h('div', { className: 'dbt-arch-grid', role: 'tablist', 'aria-label': t('archHubTitle') },
          blueprints.map((bp) => {
            const isSelected = bp.id === selected.id
            return h('button', {
              key: bp.id,
              type: 'button',
              role: 'tab',
              'aria-selected': isSelected,
              className: `dbt-arch-card${isSelected ? ' is-active' : ''}`,
              'data-testid': `archetype-card-${bp.id}`,
              onClick: () => {
                setCopyState(null)
                setSelectedId(bp.id)
              },
            },
              h('div', { className: 'dbt-arch-card-top' },
                h('span', { className: 'dbt-arch-code dbt-tabular' }, bp.code),
                bp.customized
                  ? h(Badge, { tone: 'brand' }, t('archBadgeCustom'))
                  : bp.isFallback
                    ? h(Badge, { tone: 'warn' }, t('archBadgeFallback'))
                    : h(Badge, { tone: 'neutral' }, t('archBadgeDefault')),
              ),
              h('div', { className: 'dbt-arch-card-name' }, isEn ? bp.nameEn : bp.nameZh),
              h('div', { className: 'dbt-arch-card-metric' }, primaryUnitLabel(bp)),
            )
          }),
        ),

        h('div', { className: 'dbt-panel-card dbt-arch-detail', 'data-testid': 'archetype-detail-panel' },
          h('div', { className: 'dbt-arch-detail-head' },
            h('div', null,
              h('div', { className: 'dbt-arch-title-row' },
                h('span', { className: 'dbt-arch-code dbt-tabular' }, selected.code),
                h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, isEn ? selected.nameEn : selected.nameZh),
                selected.customized ? h(Badge, { tone: 'brand' }, t('archBadgeCustom')) : null,
              ),
              h('p', { className: 'dbt-detail-note', style: { marginTop: 4 } }, isEn ? selected.summaryEn : selected.summaryZh),
              h('p', { className: 'dbt-arch-examples' },
                `${t('archTypicalCases')} ${isEn ? selected.examplesEn : selected.examplesZh}`,
              ),
            ),
            hasDraftEdits ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              onClick: handleResetDraft,
            }, t('archResetDraft')) : null,
          ),

          h('div', { className: 'dbt-arch-cols' },
            h('div', { className: 'dbt-arch-block' },
              h('h4', { className: 'dbt-arch-subhead' }, t('archThresholdsHeading')),
              h('div', { className: 'dbt-arch-th-list' },
                Object.entries(effectiveThresholds).map(([key, val]) => {
                  const range = limits[key]
                  const label = range ? (isEn ? range.labelEn : range.labelZh) : key
                  const defVal = selected.defaultThresholds[key]
                  const changed = defVal !== undefined && defVal !== val
                  const rawInputVal = Object.hasOwn(draftTextForSelected, key) ? draftTextForSelected[key] : String(val)
                  return h('div', { key, className: 'dbt-arch-th-row' },
                    h('div', { className: 'dbt-arch-th-label' },
                      h('span', null, label),
                      changed ? h(Badge, { tone: 'brand' }, t('archBadgeChanged')) : null,
                    ),
                    h('div', { className: 'dbt-arch-th-ctrl' },
                      range ? h('input', {
                        type: 'text',
                        inputMode: 'numeric',
                        className: 'dbt-input dbt-arch-th-input',
                        'aria-label': label,
                        value: rawInputVal,
                        onChange: (e: { target: { value: string } }) => handleThresholdChange(key, e.target.value),
                      }) : null,
                      h('span', { className: 'dbt-arch-th-val dbt-tabular' },
                        range ? formatThresholdValue(val, range.unit, isEn) : String(val),
                      ),
                    ),
                  )
                }),
              ),
              selected.costAdjusters.length > 0 ? h('div', { className: 'dbt-arch-adj' },
                h('h4', { className: 'dbt-arch-subhead' }, t('archAdjustersHeading')),
                h('ul', { className: 'dbt-arch-simple-list' },
                  selected.costAdjusters.map((adj) => {
                    const amountText = adj.basis === 'fixedCents'
                      ? (adj.fixedCents !== undefined ? formatCentsBig(BigInt(adj.fixedCents)) : '—')
                      : (adj.rateBps !== undefined ? `${(adj.rateBps / 100).toFixed(2)}%` : '—')
                    return h('li', { key: adj.id },
                      `${isEn ? adj.id : adj.label} · ${adj.kind === 'credit' ? t('archAdjCredit') : t('archAdjCost')} · ${amountText}`,
                      adj.enabled ? null : ' ',
                      adj.enabled ? null : h(Badge, { tone: 'neutral' }, isEn ? 'Disabled' : '已停用'),
                    )
                  }),
                ),
              ) : null,
            ),

            h('div', { className: 'dbt-arch-block' },
              h('h4', { className: 'dbt-arch-subhead' }, t('archCalcLogicHeading')),
              isEn
                ? h('p', { className: 'dbt-detail-note' }, t('archCalcLogicEnSummary'))
                : h('ol', { className: 'dbt-arch-steps' },
                  selected.formulaSteps.map((step) => h('li', { key: step.order },
                    h('strong', null, step.title),
                    h('div', { className: 'dbt-arch-expr' }, step.expr),
                    h('div', { className: 'dbt-detail-note' }, step.note),
                  )),
                ),
              h('h4', { className: 'dbt-arch-subhead', style: { marginTop: 12 } },
                `${t('archClausesHeading')} (${activeClauseCount})`,
              ),
              isEn
                ? h('p', { className: 'dbt-detail-note' },
                  `${activeClauseCount} ${t('archClausesEnCount')} · ${selected.clarificationCards.length} ${t('archClarifyEnCount')}`,
                )
                : h('ul', { className: 'dbt-arch-simple-list' },
                  selected.clauseRules.filter((c) => c.enabled && !selected.disabledClauseIds.includes(c.id)).map((c) => h('li', { key: c.id },
                    h('span', { className: `dbt-arch-sev is-${c.severity}` }, c.severity === 'danger' ? t('archSevDanger') : c.severity === 'warn' ? t('archSevWarn') : t('archSevInfo')),
                    ' ',
                    c.label,
                  )),
                ),
            ),
          ),

          !isEn && selected.clarificationCards.length > 0 ? h('div', { className: 'dbt-arch-clarify' },
            h('h4', { className: 'dbt-arch-subhead' }, t('archClarifyHeading')),
            h('div', { className: 'dbt-arch-clarify-grid' },
              selected.clarificationCards.map((card, idx) => h('div', { key: `${card.field}-${idx}`, className: 'dbt-arch-clarify-card' },
                h('div', { className: 'dbt-arch-clarify-q' }, card.question),
                h('div', { className: 'dbt-detail-note' }, card.missingImpact),
              )),
            ),
          ) : null,

          h('div', { className: 'dbt-arch-stages', 'data-testid': 'archetype-workflow-stages' },
            h('div', { className: 'dbt-arch-stages-head' },
              h('h4', { className: 'dbt-arch-subhead', style: { margin: 0 } }, t('archWorkflowHeading')),
              h(Badge, { tone: hasScheduleLock ? 'warn' : 'success' },
                h(Icon, { name: 'lock', size: 11 }),
                t('archScheduleLockNote'),
              ),
            ),
            h('div', { className: 'dbt-arch-stage-grid' },
              stages.map((st: WorkflowStageSpec) => {
                const matched = workflows.filter((wf) => wf.stage === st.id && attachedSet.has(wf.id))
                return h('div', { key: st.id, className: 'dbt-arch-stage-card' },
                  h('div', { className: 'dbt-arch-stage-top' },
                    h('span', { className: 'dbt-arch-code dbt-tabular' }, st.code),
                    h('strong', null, isEn ? STAGE_LABEL_EN[st.id] : st.label),
                  ),
                  matched.length === 0
                    ? h('div', { className: 'dbt-detail-note' }, t('archNoWorkflowAttached'))
                    : h('div', { className: 'dbt-arch-wf-list' },
                      matched.map((wf) => {
                        const meta = EXECUTOR_LABELS[wf.executor] ?? EXECUTOR_LABELS['guided-sop']
                        const v2s = wf.v2Summary
                        return h('div', { key: wf.id, className: 'dbt-arch-wf-item' },
                          h('span', null, isEn ? wf.id : wf.title),
                          h('div', { className: 'dbt-arch-v2-meta' },
                            h(Badge, { tone: meta.tone }, isEn ? meta.en : meta.zh),
                            v2s ? h(Badge, { tone: 'brand' }, t('archMultiRoleBadge')) : null,
                            v2s?.requiresApprovalBeforeStart ? h(Badge, { tone: 'warn' }, t('archApprovalFirst')) : null,
                          ),
                          v2s ? h('div', { className: 'dbt-detail-note' },
                            `${v2s.waveCount} ${t('archWavesUnit')} · ${v2s.roleCount} ${t('archRolesUnit')} · ${v2s.gateCheckCount} ${t('archGatesUnit')}`,
                          ) : null,
                        )
                      }),
                    ),
                )
              }),
            ),
          ),
        ),

        h('details', { className: 'dbt-consultant-drawer', 'data-testid': 'archetype-consultant-drawer' },
          h('summary', { className: 'dbt-consultant-summary' },
            h('span', null, t('archConsultantTitle')),
            h(Badge, { tone: overrideFiles.hasChanges ? 'brand' : 'neutral' },
              overrideFiles.hasChanges ? t('archConsultantChanged') : t('archConsultantClean'),
            ),
          ),
          h('div', { className: 'dbt-consultant-body' },
            h('p', { className: 'dbt-detail-note' },
              `${t('archConsultantPaths')}: packages/dsh-deals-butler/archetypes/${selected.slug}/  →  <dataDir>/定制叠加/archetypes/${selected.slug}/*.override.json`,
            ),
            overrideFiles.hasChanges
              ? h('div', { className: 'dbt-consultant-exports' },
                (['economics', 'experience', 'workflows'] as const).map((kind) => {
                  const content = overrideFiles[kind]
                  if (!content) return null
                  const fileName = `${kind}.override.json`
                  return h('div', { key: kind, className: 'dbt-consultant-file' },
                    h('div', { className: 'dbt-sandbox-head' },
                      h('strong', { className: 'dbt-tabular' }, fileName),
                      h('div', { style: { display: 'flex', gap: 6 } },
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn',
                          onClick: () => { void handleCopyOverride(kind, content) },
                        }, copyState === kind ? t('studioCopied') : t('studioCopyJson')),
                        h('button', {
                          type: 'button',
                          className: 'dbt-btn dbt-btn-primary',
                          onClick: () => downloadTextFile(fileName, content),
                        }, t('archDownloadBtn')),
                      ),
                    ),
                    h('pre', { className: 'dbt-code-pre' }, content),
                  )
                }),
              )
              : h('p', { className: 'dbt-detail-note' }, t('archConsultantNoDiff')),
            v2WorkflowsForDrawer.length > 0 ? h('div', { className: 'dbt-consultant-wf', 'data-testid': 'consultant-v2-wf-table' },
              h('h4', { className: 'dbt-arch-subhead' }, t('archConsultantWfHeading')),
              v2WorkflowsForDrawer.map((wf) => {
                const v2s = wf.v2Summary!
                return h('div', { key: wf.id, className: 'dbt-consultant-file' },
                  h('div', { className: 'dbt-sandbox-head' },
                    h('strong', { className: 'dbt-tabular' }, `${wf.id} (${wf.title})`),
                    h('div', { className: 'dbt-arch-v2-meta' },
                      h('span', { className: 'dbt-wf-lock-inv' }, `${t('archConsultantWfLockInv')}: ${v2s.invariantCheckCount}`),
                      h('span', { className: 'dbt-wf-lock-pol' }, `${t('archConsultantWfLockPol')}: ${v2s.policyCheckCount}`),
                    ),
                  ),
                  h('table', { className: 'dbt-wf-table' },
                    h('thead', null,
                      h('tr', null,
                        h('th', null, 'Wave'),
                        h('th', null, 'roleId'),
                        h('th', null, 'kind / hostOperator'),
                        h('th', null, 'entry / exit'),
                        h('th', null, 'locks'),
                      ),
                    ),
                    h('tbody', null,
                      v2s.steps.map((st: (typeof v2s.steps)[number]) => h('tr', { key: st.stepId },
                        h('td', { className: 'dbt-tabular' }, `W${st.wave + 1}`),
                        h('td', { className: 'dbt-tabular' }, st.roleId),
                        h('td', { className: 'dbt-tabular' }, st.hostOperator ? `${st.kind} (${st.hostOperator})` : st.kind),
                        h('td', { className: 'dbt-tabular' }, `${st.entryCheckCount} / ${st.exitCheckCount}`),
                        h('td', null,
                          h('div', { className: 'dbt-arch-v2-meta' },
                            st.invariantCheckCount > 0 ? h('span', { className: 'dbt-wf-lock-inv' }, `${t('archConsultantWfLockInv')} ${st.invariantCheckCount}`) : null,
                            st.policyCheckCount > 0 ? h('span', { className: 'dbt-wf-lock-pol' }, `${t('archConsultantWfLockPol')} ${st.policyCheckCount}`) : null,
                          ),
                        ),
                      )),
                    ),
                  ),
                )
              }),
              wfOverridePreview ? h('div', { className: 'dbt-consultant-file' },
                h('div', { className: 'dbt-sandbox-head' },
                  h('strong', { className: 'dbt-tabular' }, t('archConsultantWfOverrideHeading')),
                  h('div', { style: { display: 'flex', gap: 6 } },
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn',
                      onClick: () => { void handleCopyOverride('wf-v2', wfOverridePreview) },
                    }, copyState === 'wf-v2' ? t('studioCopied') : t('studioCopyJson')),
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn dbt-btn-primary',
                      onClick: () => downloadTextFile('workflows.override.json', wfOverridePreview),
                    }, t('archDownloadBtn')),
                  ),
                ),
                h('pre', { className: 'dbt-code-pre' }, wfOverridePreview),
              ) : null,
            ) : null,
            projection.warnings.length > 0 ? h('div', { className: 'dbt-sandbox-banner stress' },
              isEn ? `${projection.warnings.length} overlay warning(s)` : projection.warnings.join(' · '),
            ) : null,
          ),
        ),
      ),
      h('span', { 'data-testid': 'archetype-hub-end', hidden: true }),
    )
  }
}
