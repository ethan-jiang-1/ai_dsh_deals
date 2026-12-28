import {
  computeOverviewFiguresForThreshold,
  formatBpsAsPercentInput,
  formatCentsBig,
  parsePercentInputToBps,
} from '../engine/quote-core.ts'
import { buildIncrementalRulesExport, mergeRules } from '../engine/rules-core.ts'

import { formatDateTime, friendlyFileTitle } from './helpers.ts'
import { copyTextWithFeedback } from './interaction-primitives.ts'
import { collectSnapshotSources, collectSnapshotUnknownGroups, resolveDisplayRulesSource } from './snapshot-summary.ts'


function localizeAssumptions(items: readonly unknown[], t: (key: string) => string): string[] {
  if (t('archLocale') !== 'en') return items.map((item) => String(item))
  const stageName = (name: string): string => {
    const key = `v8.oppStageText.${name}`
    const translated = t(key)
    return translated && translated !== key ? translated : name
  }
  return items.map((raw) => {
    const item = String(raw)
    let m = /^季度：(.+?)；已签按签约日在本季的合同统计。$/.exec(item)
    if (m) return `Quarter: ${m[1]}; signed contracts counted by signing date in this quarter.`
    m = /^高置信在途：预计签约日在本季且阶段概率 ≥ (\d+) bps 的在途商机金额，属于推断。$/.exec(item)
    if (m) return `High-confidence pipeline: open opportunities expected to close this quarter with stage probability ≥ ${m[1]} bps; classified as inference.`
    if (item === '缺口 = 本季目标 - 已签 - 高置信在途。') return 'Gap = quarterly target − signed − high-confidence pipeline.'
    m = /^阶段概率（bps）：(.+)$/.exec(item)
    if (m) return `Stage probabilities (bps): ${m[1].split('，').map((pair) => {
      const idx = pair.indexOf('=')
      if (idx < 0) return pair
      return `${stageName(pair.slice(0, idx))}=${pair.slice(idx + 1)}`
    }).join(', ')}`
    m = /^进度停滞：最近一次实质接触距 (.+?) 超过 (\d+) 天。$/.exec(item)
    if (m) return `Stagnation: last substantive contact is more than ${m[2]} days before ${m[1]}.`
    m = /^竞品渗透：最近 (\d+) 天内信号表出现「竞品提及」或「比价」。$/.exec(item)
    if (m) return `Competitor signals: signals table mentions competitor or price comparison in the last ${m[1]} days.`
    m = /^关键人失联：最近 (\d+) 天内信号表出现「关键人失联」。$/.exec(item)
    if (m) return `Key contact lost: signals table shows key contact lost in the last ${m[1]} days.`
    m = /^承诺泡沫：最新「销售承诺」之后没有「事实进展」，且已过 (\d+) 天。$/.exec(item)
    if (m) return `Promise bubble: no factual progress after the latest sales promise, and ${m[1]} days have passed.`
    m = /^Pipeline 虚高：对比上一份快照，金额涨幅 ≥ (\d+) bps 且阶段未推进。$/.exec(item)
    if (m) return `Pipeline inflation: amount rose ≥ ${m[1]} bps with no stage progress vs the previous snapshot.`
    m = /^决策链缺口：已见决策人或已见预算口为「否」。$/.exec(item)
    if (m) return 'Decision chain gap: decision maker seen or budget seen is "No".'
    m = /^健康度：已发现风险达到 (\d+) 项为危险，少于该数为观察；无任何已发现风险但有待核实为待核实，否则为健康。$/.exec(item)
    if (m) return `Health: ${m[1]} flagged risks = Danger; fewer = Watch; no flagged risks but pending verification = Pending verification; otherwise Healthy.`
    if (item === '风险结论只采用通过原文摘录校验的证据；给不出证据的风险降至待核实。') return 'Risk conclusions use only evidence verified against the original excerpt; risks without evidence are downgraded to pending verification.'
    m = /^口径日期：(.+?)；报价按含税口径输入。$/.exec(item)
    if (m) return `Basis date: ${m[1]}; quotes are entered tax-included.`
    if (item === '不含税收入 = 含税报价 / (1 + 增值税率)；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。') return 'Revenue excl. VAT = tax-included quote / (1 + VAT rate); VAT itself is not a cost — only surcharges calculated on VAT are included in cost.'
    if (item === '直接成本与人天成本按不含税口径；质保成本 = 不含税收入 × 质保费率 × 质保年数；资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 / 365。') return 'Direct cost and person-day cost are excl. VAT; warranty cost = revenue excl. VAT × warranty rate × warranty years; funding cost = average funded amount × annual funding rate × funding days / 365.'
    if (item === '真实毛利率 = (不含税收入 - 四类成本) / 不含税收入；所有金额与比例用整数分和基点计算，四舍五入。') return 'True gross margin = (revenue excl. VAT − four cost categories) / revenue excl. VAT; all amounts and ratios use integer cents/bps and are rounded.'
    m = /^底线毛利率 (.+?)，目标毛利率 (.+?)；标准质保 (\d+) 年，首付款下限 (.+?)，垫资提醒 (\d+) 天，历史偏差阈值 (.+?)。$/.exec(item)
    if (m) return `Floor margin ${m[1]}, target margin ${m[2]}; standard warranty ${m[3]} years, minimum advance ${m[4]}, funding alert ${m[5]} days, history deviation threshold ${m[6]}.`
    return ''
  }).filter((line) => line !== '')
}

import type { ClientComponent, ClientEventLike, ClientSnapshotLike, ReactLike, TranslatorFn } from './client-types.ts'
import type { UiPrimitives } from './helpers.ts'

export interface RulesConfigDraft {
  readonly thresholdPct: string
  readonly floorPct: string
  readonly targetPct: string
  readonly edited: boolean
  readonly loaded: {
    readonly threshold: string
    readonly floor: string
    readonly target: string
  }
}

interface LineageItemLike {
  readonly file: string
  readonly kind?: string
  readonly format?: string
  readonly sheet?: string
  readonly rows?: number
  readonly origin?: string
  readonly sourceType?: string
  readonly reason?: string
}

interface UnknownGroupItemLike {
  readonly item: string
  readonly reason: string
  readonly needed?: string
}

interface CustomizationStudioProps {
  readonly t: TranslatorFn
  readonly data?: ClientSnapshotLike | null
  readonly asOf?: string
  readonly initialTab?: 'lineage' | 'rules'
  readonly onlyTab?: 'lineage' | 'rules' | null
  readonly splitLayout?: boolean
  readonly draft?: RulesConfigDraft | null
  readonly onDraftChange?: (next: RulesConfigDraft | null) => void
  readonly selectedArchetypeId?: string | null
  readonly onSelectArchetype?: (id: string) => void
  readonly onReturnToFrontDesk?: () => void
  readonly onArchetypesUpdated?: (next: unknown, signature?: string) => void
}

export function createCustomizationStudio(React: ReactLike, ui: Pick<UiPrimitives, 'h' | 'Badge'>, _DataDrawer?: unknown, ArchetypeHubView?: ClientComponent | null) {
  const { h, Badge } = ui
  const { useEffect, useState } = React
  const useMemo = React.useMemo ?? (<T,>(fn: () => T) => fn())
  const useRef = React.useRef ?? (<T,>(init: T) => ({ current: init }))

  function LineageCardView({ t, data }: { readonly t: TranslatorFn; readonly data?: ClientSnapshotLike | null }) {
    const isEn = t('archLocale') === 'en'
    const grouped = collectSnapshotSources(data)
    const rules = resolveDisplayRulesSource(data)
    const warnings = [...new Set([
      ...(data?.overview?.rulesWarnings ?? []),
      ...(data?.health?.rulesWarnings ?? []),
      ...(data?.quotes?.rulesWarnings ?? []),
    ])]
    const unknownGroups = collectSnapshotUnknownGroups(data, {
      money: t('questions.money'),
      risk: t('questions.risk'),
      quote: t('questions.quote'),
      dealBoard: t('v8.dealBoardUnknownsHeading'),
    })
    const questions = [
      { label: t('questions.money'), value: data?.overview },
      { label: t('questions.risk'), value: data?.health },
      { label: t('questions.quote'), value: data?.quotes },
    ]
    const assumptionGroups = questions
      .map(({ label, value }) => ({ label, items: localizeAssumptions(value?.assumptions ?? [], t) }))
      .filter((g) => g.items.length > 0)
    const localizeRulesStatus = (status: string | undefined) => {
      if (status === 'read') return t('rulesStatusRead')
      if (status === 'missing') return t('rulesStatusMissing')
      if (status === 'error') return t('rulesStatusError')
      return status || '—'
    }

    const sourceTypeLabel = (srcType: string) => {
      if (srcType === 'email') return t('sourceEmail')
      if (srcType === 'meeting') return t('sourceMeeting')
      if (srcType === 'phone') return t('sourcePhone')
      if (srcType === 'document') return t('sourceDocument')
      return ''
    }

    return h('div', { className: 'dbt-lineage-wrap', 'data-testid': 'lineage-card-view' },
      h('div', { className: 'dbt-desk-kpi-grid dbt-tabular' },
        h('div', { className: 'dbt-desk-kpi' },
          h('span', { className: 'dbt-desk-kpi-label' }, t('lineageTablesTitle')),
          h('strong', { className: 'dbt-desk-kpi-val' }, String(grouped.tables.length)),
          h('span', { className: 'dbt-desk-kpi-meta' }, data?.asOf ?? '—'),
        ),
        h('div', { className: 'dbt-desk-kpi' },
          h('span', { className: 'dbt-desk-kpi-label' }, t('lineageDocsTitle')),
          h('strong', { className: 'dbt-desk-kpi-val' }, String(grouped.docs.length)),
          h('span', { className: 'dbt-desk-kpi-meta' }, data?.quarter ?? '—'),
        ),
        h('div', { className: 'dbt-desk-kpi' },
          h('span', { className: 'dbt-desk-kpi-label' }, t('lineageSnapshotsTitle')),
          h('strong', { className: 'dbt-desk-kpi-val' }, String(grouped.snapshots.length + (rules ? 1 : 0))),
          h('span', { className: 'dbt-desk-kpi-meta' }, rules ? localizeRulesStatus(rules.status) : '—'),
        ),
        h('div', { className: 'dbt-desk-kpi' },
          h('span', { className: 'dbt-desk-kpi-label' }, t('lineageSkippedTitle')),
          h('strong', { className: `dbt-desk-kpi-val${grouped.skipped.length > 0 ? ' is-warn' : ''}` }, String(grouped.skipped.length)),
          h('span', { className: 'dbt-desk-kpi-meta' }, data?.ok ? (data.demo ? t('demoTag') : t('businessData')) : '—'),
        ),
      ),

      h('div', { className: 'dbt-lineage-grid' },
        h('section', { className: 'dbt-lineage-card' },
          h('div', { className: 'dbt-desk-card-head' },
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('lineageTablesTitle')),
            h(Badge, { tone: 'success' }, String(grouped.tables.length)),
          ),
          grouped.tables.length === 0
            ? h('p', { className: 'dbt-detail-note' }, t('lineageEmptyGroup'))
            : h('div', { className: 'dbt-lineage-list' }, (grouped.tables as readonly LineageItemLike[]).map((item, idx: number) => h('div', { key: `${item.file}-${idx}`, className: 'dbt-lineage-item' },
              h('div', { className: 'dbt-lineage-file-wrap' },
                h('span', { className: 'dbt-lineage-title' }, friendlyFileTitle(item.file, item.kind, isEn)),
                h('span', { className: 'dbt-lineage-file' }, item.file),
              ),
              h('span', { className: 'dbt-tv-meta dbt-tabular' }, [
                item.format === 'xlsx' && item.sheet ? item.sheet : '',
                Number.isInteger(item.rows) ? `${item.rows}` : '',
              ].filter(Boolean).join(' · ') || '—'),
            ))),
        ),

        h('section', { className: 'dbt-lineage-card' },
          h('div', { className: 'dbt-desk-card-head' },
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('lineageDocsTitle')),
            h(Badge, { tone: 'neutral' }, String(grouped.docs.length)),
          ),
          grouped.docs.length === 0
            ? h('p', { className: 'dbt-detail-note' }, t('lineageEmptyGroup'))
            : h('div', { className: 'dbt-lineage-list' }, (grouped.docs as readonly LineageItemLike[]).map((item, idx: number) => h('div', { key: `${item.file}-${idx}`, className: 'dbt-lineage-item' },
              h('div', { className: 'dbt-lineage-file-wrap' },
                h('span', { className: 'dbt-lineage-title' }, friendlyFileTitle(item.file, item.kind, isEn)),
                h('span', { className: 'dbt-lineage-file' }, item.file),
              ),
              h('span', { className: 'dbt-tv-meta' }, [
                item.origin === 'l1' ? 'L1' : '',
                item.sourceType ? sourceTypeLabel(item.sourceType) : '',
              ].filter(Boolean).join(' · ') || t('sourceDocument')),
            ))),
        ),

        h('section', { className: 'dbt-lineage-card' },
          h('div', { className: 'dbt-desk-card-head' },
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('lineageSnapshotsTitle')),
            h(Badge, { tone: 'neutral' }, String(grouped.snapshots.length + (rules ? 1 : 0))),
          ),
          h('div', { className: 'dbt-lineage-list' },
            rules ? h('div', { className: 'dbt-lineage-item' },
              h('div', { className: 'dbt-lineage-file-wrap' },
                h('span', { className: 'dbt-lineage-title' }, friendlyFileTitle(rules.file, 'rules', isEn)),
                h('span', { className: 'dbt-lineage-file' }, rules.file),
              ),
              h(Badge, { tone: warnings.length > 0 ? 'warn' : 'success' }, localizeRulesStatus(rules.status)),
            ) : null,
            (grouped.snapshots as readonly LineageItemLike[]).map((item, idx: number) => h('div', { key: `${item.file}-${idx}`, className: 'dbt-lineage-item' },
              h('div', { className: 'dbt-lineage-file-wrap' },
                h('span', { className: 'dbt-lineage-title' }, friendlyFileTitle(item.file, item.kind, isEn)),
                h('span', { className: 'dbt-lineage-file' }, item.file),
              ),
              h('span', { className: 'dbt-tv-meta' }, t('originalSnapshot')),
            )),
            !rules && grouped.snapshots.length === 0 ? h('p', { className: 'dbt-detail-note' }, t('lineageEmptyGroup')) : null,
          ),
          warnings.length > 0 ? h('ul', { className: 'dbt-plain-list', style: { marginTop: 8 } }, warnings.map((w, i) => h('li', { key: i }, w))) : null,
        ),

        h('section', { className: 'dbt-lineage-card' },
          h('div', { className: 'dbt-desk-card-head' },
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('lineageSkippedTitle')),
            h(Badge, { tone: grouped.skipped.length > 0 ? 'warn' : 'neutral' }, String(grouped.skipped.length)),
          ),
          grouped.skipped.length === 0
            ? h('p', { className: 'dbt-detail-note' }, t('lineageEmptyGroup'))
            : h('div', { className: 'dbt-lineage-list' }, (grouped.skipped as readonly LineageItemLike[]).map((item, idx: number) => h('div', { key: `${item.file}-${idx}`, className: 'dbt-lineage-item' },
              h('span', { className: 'dbt-lineage-file' }, item.file),
              h('span', { className: 'dbt-tv-meta' }, item.reason ?? '—'),
            ))),
        ),
      ),

      (unknownGroups.length > 0 || assumptionGroups.length > 0) ? h('div', { className: 'dbt-lineage-grid' },
        unknownGroups.length > 0 ? h('section', { className: 'dbt-lineage-card' },
          h('h3', { className: 'dbt-q-label', style: { margin: '0 0 8px' } }, t('unknowns')),
          unknownGroups.map((group) => h('div', { key: group.label, style: { marginBottom: 8 } },
            h('div', { className: 'dbt-detail-title' }, group.label),
            h('ul', { className: 'dbt-plain-list' }, (group.items as readonly UnknownGroupItemLike[]).map((item, idx: number) => h('li', { key: idx },
              `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
            ))),
          )),
        ) : null,
        assumptionGroups.length > 0 ? h('section', { className: 'dbt-lineage-card' },
          h('h3', { className: 'dbt-q-label', style: { margin: '0 0 8px' } }, t('assumptions')),
          assumptionGroups.map((group) => h('div', { key: group.label, style: { marginBottom: 8 } },
            h('div', { className: 'dbt-detail-title' }, group.label),
            h('ul', { className: 'dbt-plain-list' }, group.items.map((item: string, idx: number) => h('li', { key: idx }, item))),
          )),
        ) : null,
      ) : null,

      h('details', { className: 'dbt-subdetails dbt-lineage-card' },
        h('summary', null,
          h('span', null, t('lineageFolderPath')),
          h('span', { className: 'dbt-tv-meta', style: { marginLeft: 'auto' } }, `${t('readAt')} ${formatDateTime(data?.generatedAt)}`),
        ),
        h('p', { className: 'dbt-detail-note dbt-tabular', style: { marginTop: 8, overflowWrap: 'anywhere' } }, data?.dataDir ?? '—'),
      ),
    )
  }

  function CustomizationStudio({
    t,
    data,
    asOf = undefined,
    initialTab = 'lineage',
    onlyTab = null,
    splitLayout = false,
    draft = null,
    onDraftChange,
    selectedArchetypeId = null,
    onSelectArchetype,
    onReturnToFrontDesk,
    onArchetypesUpdated,
  }: CustomizationStudioProps) {
    const [tabState, setTab] = useState((onlyTab ?? initialTab) as 'lineage' | 'rules')
    const tab = onlyTab ?? tabState
    const activeAsOf = typeof asOf === 'string' ? asOf : (typeof data?.asOf === 'string' ? data.asOf : undefined)
    const [copyStatus, setCopyStatus] = useState(null as 'ok' | 'err' | null)

    useEffect(() => {
      if (!onlyTab && (initialTab === 'lineage' || initialTab === 'rules')) {
        setTab(initialTab)
      }
    }, [initialTab, onlyTab])

    const baseRules = data?.effectiveRules ?? mergeRules({}).rules
    const loadedThreshold = formatBpsAsPercentInput(baseRules.highConfidenceMinBps ?? 6000)
    const loadedFloor = formatBpsAsPercentInput(baseRules.quote?.floorMarginBps ?? 1200)
    const loadedTarget = formatBpsAsPercentInput(baseRules.quote?.targetMarginBps ?? 1800)

    const initialDraft = draft && typeof draft === 'object' ? draft : null
    const [thresholdPct, setThresholdPct] = useState(initialDraft?.thresholdPct ?? loadedThreshold)
    const [floorPct, setFloorPct] = useState(initialDraft?.floorPct ?? loadedFloor)
    const [targetPct, setTargetPct] = useState(initialDraft?.targetPct ?? loadedTarget)
    const editedRef = useRef(Boolean(initialDraft?.edited))
    const previousLoadedRef = useRef(initialDraft?.loaded ?? { threshold: loadedThreshold, floor: loadedFloor, target: loadedTarget })

    const syncDraft = (next: { thresholdPct: string; floorPct: string; targetPct: string; edited: boolean }) => {
      if (typeof onDraftChange === 'function') {
        onDraftChange(next.edited ? {
          thresholdPct: next.thresholdPct,
          floorPct: next.floorPct,
          targetPct: next.targetPct,
          edited: true,
          loaded: { threshold: loadedThreshold, floor: loadedFloor, target: loadedTarget },
        } : null)
      }
    }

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
        syncDraft({ thresholdPct: loadedThreshold, floorPct: loadedFloor, targetPct: loadedTarget, edited: false })
      } else {
        const nextTh = thresholdPct === previous.threshold ? loadedThreshold : thresholdPct
        const nextFl = floorPct === previous.floor ? loadedFloor : floorPct
        const nextTg = targetPct === previous.target ? loadedTarget : targetPct
        if (nextTh !== thresholdPct) setThresholdPct(nextTh)
        if (nextFl !== floorPct) setFloorPct(nextFl)
        if (nextTg !== targetPct) setTargetPct(nextTg)
        syncDraft({ thresholdPct: nextTh, floorPct: nextFl, targetPct: nextTg, edited: true })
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
      syncDraft({ thresholdPct: loadedThreshold, floorPct: loadedFloor, targetPct: loadedTarget, edited: false })
      setCopyStatus(null)
    }

    const handleCopy = async () => {
      const res = await copyTextWithFeedback(serializedJson)
      setCopyStatus(res.ok ? 'ok' : 'err')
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

    const rulesFormCard = h('div', { className: 'dbt-panel-card' },
      h('div', { className: 'dbt-sandbox-head' },
        h('div', null,
          h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('studioRulesPreviewTitle')),
          h('p', { className: 'dbt-detail-note', style: { marginTop: 4 } }, t('studioRulesPreservedNote')),
        ),
        h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            disabled: !editedRef.current && thresholdPct === loadedThreshold && floorPct === loadedFloor && targetPct === loadedTarget,
            onClick: handleReset,
          }, t('studioResetRules')),
          !splitLayout ? h('button', {
            type: 'button',
            className: 'dbt-btn',
            'data-testid': 'copy-rules-btn',
            disabled: ruleValidation.errors.length > 0 || targetBelowFloor,
            onClick: () => { void handleCopy() },
          }, copyStatus === 'ok' ? t('studioCopied') : t('studioCopyJson')) : null,
          !splitLayout ? h('button', {
            type: 'button',
            className: 'dbt-btn dbt-btn-primary',
            'data-testid': 'download-rules-btn',
            disabled: ruleValidation.errors.length > 0 || targetBelowFloor,
            onClick: handleDownload,
          }, t('studioDownloadJson')) : null,
        ),
      ),
      !splitLayout && copyStatus === 'err' ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert' }, t('studioCopyFailed')) : null,
      h('div', { className: 'dbt-sandbox-grid dbt-rules-input-grid' },
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: 'dbt-rule-th' }, t('studioHighConfLabel')),
          h('input', {
            id: 'dbt-rule-th',
            className: 'dbt-input',
            type: 'text',
            inputMode: 'decimal',
            'aria-invalid': ruleValidation.errors.some((msg) => /置信|confidence|high/i.test(msg)) ? 'true' : undefined,
            value: thresholdPct,
            onChange: (e: ClientEventLike) => {
              const v = e?.target?.value ?? ''
              editedRef.current = true
              setCopyStatus(null)
              setThresholdPct(v)
              syncDraft({ thresholdPct: v, floorPct, targetPct, edited: true })
            },
          }),
        ),
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: 'dbt-rule-fl' }, t('quoteFloorMargin')),
          h('input', {
            id: 'dbt-rule-fl',
            className: 'dbt-input',
            type: 'text',
            inputMode: 'decimal',
            'aria-invalid': ruleValidation.errors.some((msg) => /底线|floor/i.test(msg)) ? 'true' : undefined,
            value: floorPct,
            onChange: (e: ClientEventLike) => {
              const v = e?.target?.value ?? ''
              editedRef.current = true
              setCopyStatus(null)
              setFloorPct(v)
              syncDraft({ thresholdPct, floorPct: v, targetPct, edited: true })
            },
          }),
        ),
        h('div', { className: 'dbt-field' },
          h('label', { htmlFor: 'dbt-rule-tg' }, t('quoteTargetMargin')),
          h('input', {
            id: 'dbt-rule-tg',
            className: 'dbt-input',
            type: 'text',
            inputMode: 'decimal',
            'aria-invalid': targetBelowFloor || ruleValidation.errors.some((msg) => /目标|target/i.test(msg)) ? 'true' : undefined,
            value: targetPct,
            onChange: (e: ClientEventLike) => {
              const v = e?.target?.value ?? ''
              editedRef.current = true
              setCopyStatus(null)
              setTargetPct(v)
              syncDraft({ thresholdPct, floorPct, targetPct: v, edited: true })
            },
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
      !splitLayout ? h('pre', { className: `dbt-code-pre${ruleValidation.errors.length > 0 ? ' stale' : ''}`, 'data-testid': 'rules-json-preview' }, serializedJson) : null,
      h('p', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('studioRulesNote')),
    )

    const rulesBody = splitLayout
      ? h('div', { className: 'dbt-hub-rules-split' },
        rulesFormCard,
        h('div', { className: 'dbt-panel-card' },
          h('div', { className: 'dbt-sandbox-head' },
            h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, t('studioRulesPreviewTitle')),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h('button', {
                type: 'button',
                className: 'dbt-btn',
                'data-testid': 'copy-rules-btn',
                disabled: ruleValidation.errors.length > 0 || targetBelowFloor,
                onClick: () => { void handleCopy() },
              }, copyStatus === 'ok' ? t('studioCopied') : t('studioCopyJson')),
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-primary',
                'data-testid': 'download-rules-btn',
                disabled: ruleValidation.errors.length > 0 || targetBelowFloor,
                onClick: handleDownload,
              }, t('studioDownloadJson')),
            ),
          ),
          copyStatus === 'err' ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', style: { marginBottom: 8 } }, t('studioCopyFailed')) : null,
          h('pre', { className: `dbt-code-pre${ruleValidation.errors.length > 0 ? ' stale' : ''}`, 'data-testid': 'rules-json-preview' }, serializedJson),
        ),
      )
      : rulesFormCard

    const collapsedLegacyRules = h('details', {
      className: 'dbt-legacy-rules-details',
      'data-testid': 'legacy-rules-details',
    },
      h('summary', null, t('legacyRulesDetailsSummary')),
      h('div', { className: 'dbt-legacy-rules-body' }, rulesBody),
    )

    if (onlyTab === 'rules') {
      if (data?.archetypes && ArchetypeHubView) {
        return h('div', { className: 'dbt-hub-rules-stack' },
          h(ArchetypeHubView, {
            t,
            projection: data.archetypes,
            dealBoard: data.dealBoard ?? null,
            asOf: activeAsOf,
            selectedArchetypeId,
            onSelectArchetype,
            onReturnToFrontDesk,
            onArchetypesUpdated,
            canPersistOverrides: splitLayout,
          }),
          collapsedLegacyRules,
        )
      }
      return rulesBody
    }
    if (onlyTab === 'lineage') return h(LineageCardView, { t, data })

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

      tab === 'lineage' ? h(LineageCardView, { t, data }) : null,
      tab === 'rules'
        ? (data?.archetypes && ArchetypeHubView
            ? h('div', { className: 'dbt-hub-rules-stack' },
              h(ArchetypeHubView, {
                t,
                projection: data.archetypes,
                dealBoard: data.dealBoard ?? null,
                asOf: activeAsOf,
                selectedArchetypeId,
                onSelectArchetype,
                onReturnToFrontDesk,
                onArchetypesUpdated,
                // shared (non-split) mode: read-only browsing; the save controls are disabled.
                canPersistOverrides: splitLayout,
              }),
              collapsedLegacyRules,
            )
            : rulesBody)
        : null,
    )
  }

  function RulesStudioView(props: CustomizationStudioProps) {
    return h(CustomizationStudio, { ...props, initialTab: 'rules', onlyTab: 'rules' })
  }

  return { CustomizationStudio, LineageCardView, RulesStudioView }
}
