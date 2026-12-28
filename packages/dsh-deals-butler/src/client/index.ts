import { en, zh } from './locales.ts'
import { CSS, SHELL_CSS } from './styles.ts'
import { createMainViewPersistenceController, createStandaloneSlotController } from './dsh-bridge.ts'
import {
  FAVICON_URL,
  countPhrase,
  coverageSegments,
  createUiPrimitives,
  evidenceKindKey,
  flattenLocale,
  formatDateTime,
  formatMoney,
  formatPct,
  healthNoRisksMessageKey,
  isoWeekOf,
  primaryRiskOf,
  rulerLayout,
} from './helpers.ts'
import { createSandboxComponents } from './sandbox-view.ts'
import { createDealCanvasComponents } from './deal-canvas-view.ts'
import { computeVisibleBoardDeals, createDealBoardViews } from './deal-board-view.ts'
import type { DealBoardProjection, DealBoardStage } from '../engine/deal-board.ts'
import { createDealBriefDrawer } from './deal-brief-drawer.ts'
import {
  focusInitialInsideDialog,
  handleStackedDialogKeyDown,
  registerStackedDialog,
  type DialogContainerLike,
  type DialogFocusableLike,
} from './dialog-focus-trap.ts'
import { createEvidenceWorkbench } from './evidence-workbench.ts'
import { createToolviewModule } from './toolview.ts'
import { createCustomizationStudio } from './customization-view.ts'
import { createArchetypeHubView } from './archetype-hub-view.ts'
import { createSessionFusion, sessionMatchesMatterAnchor } from './session-fusion.ts'
import { createAskDraftOwner, createSessionStore } from './session-store/index.ts'
import {
  buildHeroDecisionCards,
  buildLedgerSources,
  buildQuickLaunchGroups,
  buildSessionFileAddress,
  compactWanLabel,
  computeCostBreakdownBars,
  computeSandboxPresets,
  formatAmountLabel,
  normalizeQuoteCalcInput,
} from './cockpit-seams.ts'
import { createCockpitDock } from './cockpit-dock.ts'
import { registerDealsActionCard } from './action-card-view.ts'
import { BOSS_BANNED_JARGON, V8_L0_BANNED_JARGON, WORKFLOW_BOSS_BANNED_JARGON, createConnectorOverlayStore } from './connector-model.ts'
import { createConnectorIntakeView } from './connector-intake-view.ts'
import { createConfigBayView } from './config-bay-view.ts'
import { createConfigHubView } from './config-hub-view.ts'
import * as connectorMapping from '../engine/connector-mapping.ts'
import * as guardPolicy from '../engine/guard-policy.ts'
import type { ClientEvidenceLike, ClientEventLike, ClientHostContextLike, ClientRef, ClientSnapshotLike, ReactLike, TranslatorFn, UnknownRecord } from './client-types.ts'
import type { RulesConfigDraft } from './customization-view.ts'
import {
  buildDealHandoffPrompt,
  buildQuoteHandoffPrompt,
  createSessionBridge,
  formatBridgeStatusMessage,
  launchDealsSession,
} from './session-bridge.ts'

interface HomeUnknownItem {
  readonly item: string
  readonly reason: string
  readonly needed?: string
}

interface HomeEvidenceGroup {
  readonly label?: string
  readonly detail?: string
  readonly state?: string | null
  readonly confidence?: string | null
  readonly evidence?: readonly unknown[]
}

interface HomeEvidencePayload extends UnknownRecord {
  readonly kicker?: string
  readonly title?: string
  readonly sub?: string
  readonly triggerId?: string
  readonly groups?: readonly HomeEvidenceGroup[]
}

interface HomeDrawerState extends UnknownRecord {
  readonly type: 'data' | 'evidence'
  readonly docked?: boolean
  readonly kicker?: string
  readonly title?: string
  readonly sub?: string
  readonly triggerId?: string
  readonly groups?: readonly HomeEvidenceGroup[]
}

interface HomeRiskItem extends UnknownRecord {
  readonly id?: string
  readonly label?: string
  readonly state?: string
  readonly stateCode?: string
  readonly confidence?: string
  readonly detail?: string
  readonly reasoning?: string
  readonly evidence?: readonly ClientEvidenceLike[]
}

interface HomeDealItem extends UnknownRecord {
  readonly opportunityId?: string
  readonly name?: string
  readonly stage?: string
  readonly amountCents?: number | null
  readonly health?: { readonly label?: string; readonly flaggedCount?: number; readonly unknownCount?: number }
  readonly risks?: readonly HomeRiskItem[]
  readonly evidence?: readonly ClientEvidenceLike[]
}

interface HomeQuoteItem extends UnknownRecord {
  readonly quoteId?: string
  readonly customer?: string
  readonly project?: string
  readonly projectType?: string
  readonly verdict?: string
  readonly verdictCode?: string
  readonly verdictReason?: string
  readonly confidence?: string
  readonly trueMarginBps?: number | null
  readonly floorMarginBps?: number | null
  readonly targetMarginBps?: number | null
  readonly floorPriceCents?: number | null
  readonly targetPriceCents?: number | null
  readonly inputs?: { readonly quoteAmountCents?: number | null }
  readonly costs?: {
    readonly categories?: readonly { readonly label?: string; readonly cents?: number | null }[]
    readonly totalCents?: number | null
    readonly revenueExVatCents?: number | null
  }
  readonly mustNegotiate?: readonly { readonly key?: string; readonly label?: string; readonly demand?: string }[]
  readonly sensitivity?: readonly { readonly key?: string; readonly label?: string; readonly marginBps?: number | null; readonly deltaBps?: number | null }[]
  readonly historyDeviation?: {
    readonly available?: boolean
    readonly reason?: string
    readonly projectType?: string
    readonly sampleSize?: number
    readonly evidence?: readonly unknown[]
    readonly items?: readonly {
      readonly key?: string
      readonly label?: string
      readonly currentText?: string
      readonly baselineText?: string
      readonly deviationBps?: number | null
      readonly direction?: string
      readonly flagged?: boolean
    }[]
  }
  readonly evidence?: readonly ClientEvidenceLike[]
  readonly unknowns?: readonly HomeUnknownItem[]
}

interface HomeCollectionItem extends UnknownRecord {
  readonly customer?: string
  readonly contractId?: string
  readonly dueDate?: string
  readonly overdue?: boolean
  readonly overdueDays?: number
  readonly outstandingCents?: number | null
  readonly evidence?: readonly ClientEvidenceLike[]
}

interface HomeSnapshotData extends UnknownRecord {
  readonly ok?: boolean
  readonly code?: string
  readonly message?: string
  readonly asOf?: string
  readonly quarter?: string
  readonly generatedAt?: string
  readonly demo?: boolean
  readonly ledgerSignature?: string
  readonly workspaceBinding?: { readonly dataDir?: string; readonly expectedWorkspaceDir?: string; readonly sharedViaEnv?: boolean; readonly autoCreateAllowed?: boolean }
  readonly freshness?: { readonly available?: boolean; readonly lagDays?: number; readonly source?: string; readonly lastCoveredDate?: string }
  readonly effectiveRules?: UnknownRecord
  readonly dealBoard?: { readonly deals?: readonly { readonly id?: string; readonly quoteId?: string | null; readonly [key: string]: unknown }[] }
  readonly crossBrief?: { readonly priorityAlerts?: readonly HomeAlertItem[] }
  readonly overview?: {
    readonly headline?: string
    readonly quarter?: string
    readonly asOf?: string
    readonly figures?: {
      readonly gapCents?: number | null
      readonly signedCents?: number | null
      readonly highConfidenceCents?: number | null
      readonly targetCents?: number | null
      readonly confidence?: { readonly gap?: string; readonly signed?: string; readonly highConfidence?: string; readonly target?: string }
    }
    readonly figureEvidence?: { readonly target?: readonly unknown[]; readonly signed?: readonly unknown[]; readonly highConfidence?: readonly unknown[] }
    readonly gapCoverage?: { readonly deals?: readonly { readonly opportunityId?: string; readonly name?: string; readonly stage?: string; readonly amountCents?: number | null; readonly probabilityBps?: number | null; readonly missingCondition?: string; readonly evidence?: readonly unknown[] }[] }
    readonly weekOverWeek?: {
      readonly available?: boolean
      readonly reason?: string
      readonly baselineCapturedAt?: string
      readonly changes?: readonly { readonly opportunityId?: string; readonly name?: string; readonly field?: string; readonly fieldCode?: string; readonly deltaCents?: number | null; readonly fromStage?: string; readonly toStage?: string; readonly fromCents?: number | null; readonly toCents?: number | null; readonly reason?: string; readonly evidence?: readonly unknown[] }[]
    }
    readonly collections?: {
      readonly available?: boolean
      readonly reason?: string
      readonly dueCents?: number | null
      readonly receivedCents?: number | null
      readonly outstandingCents?: number | null
      readonly overdueCents?: number | null
      readonly evidence?: readonly unknown[]
      readonly items?: readonly HomeCollectionItem[]
      readonly reconciliation?: { readonly available?: boolean; readonly items?: readonly { readonly sourceSystem?: string; readonly period?: string; readonly accountingArCents?: number | null; readonly note?: string; readonly evidence?: readonly unknown[] }[] }
    }
    readonly unknowns?: readonly HomeUnknownItem[]
  }
  readonly health?: {
    readonly opportunityTableRead?: boolean
    readonly checkedCount?: number
    readonly flaggedDealCount?: number
    readonly unknownDealCount?: number
    readonly headline?: string
    readonly attention?: readonly HomeDealItem[]
    readonly needsVerification?: readonly HomeDealItem[]
    readonly opportunities?: readonly HomeDealItem[]
    readonly unknowns?: readonly HomeUnknownItem[]
  }
  readonly quotes?: {
    readonly quotesTableRead?: boolean
    readonly confidence?: string
    readonly headline?: string
    readonly quotes?: readonly HomeQuoteItem[]
    readonly invalidQuotes?: readonly { readonly quoteId?: string; readonly row?: number; readonly reason?: string }[]
    readonly unknowns?: readonly HomeUnknownItem[]
  }
}

interface HomeAlertItem extends UnknownRecord {
  readonly id?: string
  readonly severity?: string
  readonly eyebrow?: string
  readonly title?: string
  readonly summary?: string
  readonly linkedBadges?: readonly string[]
  readonly primaryAction?: { readonly kind?: string; readonly quoteId?: string }
}

interface HomeSessionLike extends UnknownRecord {
  readonly id?: string
  readonly updatedAt?: number
  readonly displayTitle?: string
  readonly title?: string
  readonly projectionValues?: {
    readonly dealsMatter?: {
      readonly anchorId?: string
      readonly lastAsOf?: string
      readonly lastVerdict?: string
    }
  }
}

interface HomeBridgeStatus {
  readonly ok?: boolean
  readonly code?: string
  readonly message?: string
}

type HomeHostContext = ClientHostContextLike

window.__ModuleLoader__.load({
  id: '@local/dsh-deals-butler',
  factory(require: (specifier: string) => unknown) {
    const React = require('react') as ReactLike
    const { useCallback, useEffect, useState } = React
    const useRef: <T>(initial: T) => ClientRef<T> = React.useRef
      ? (<T,>(initial: T) => React.useRef!(initial))
      : (<T,>(initial: T) => ({ current: initial }))
    const ui = createUiPrimitives(React)
    const { h, Badge, ConfidenceBadge, HealthBadge, VerdictBadge, Icon } = ui
    const { QuoteSandboxPanel } = createSandboxComponents(React, ui)
    const { DealCanvasPanel } = createDealCanvasComponents(React, ui)
    const { DealBoardHome, Day0ColdStart } = createDealBoardViews(React, ui)
    const ctxRef: ClientRef<ClientHostContextLike | null> = { current: null }
    const { OriginalContent, EvidenceDrawer, DataDrawer, DrawerShell } = createEvidenceWorkbench(React, ui)
    const { DealBriefDrawer } = createDealBriefDrawer(React, ui, { QuoteSandboxPanel, OriginalContent })
    const fusionStore = createSessionStore()
    const connectorStore = createConnectorOverlayStore(fusionStore)
    const { registerToolviews } = createToolviewModule(React, ui, OriginalContent, ctxRef, fusionStore, DealCanvasPanel, connectorStore)
    const { RhythmView } = createSessionBridge(React, ui)
    const ArchetypeHubView = createArchetypeHubView(React, ui)
    const { CustomizationStudio, LineageCardView, RulesStudioView } = createCustomizationStudio(React, ui, DataDrawer, ArchetypeHubView)
    const fusion = createSessionFusion(React, ui, fusionStore)
    const { SmartRouterModal, HomeActivityBar, HomeQuickAskBar, MatterReverseBadges } = fusion
    const ConnectorIntakeView = createConnectorIntakeView(React, ui, connectorStore)
    const ConfigBayView = createConfigBayView(React, ui, connectorStore)
    const ConfigHubView = createConfigHubView(React, ui, {
      fusionStore,
      connectorStore,
      ConnectorIntakeView,
      ConfigBayView,
      LineageCardView,
      RulesStudioView,
    })

    const NS = 'dealsButler'
    const PANEL_ID = 'deals'
    const SNAPSHOT_URL = '/deals-butler/snapshot'
    const cockpitDock = createCockpitDock(React, ui, fusionStore, {
      QuoteSandboxPanel,
      DealCanvasPanel,
      ConfigHubView,
      connectorStore,
      CustomizationStudio,
      OriginalContent,
      SNAPSHOT_URL,
      PANEL_ID,
      launchDealsSession,
    })

    function BrandMark({ size = 24 }: { readonly size?: number }) {
      return h(Icon, { name: 'book', size })
    }

    function BrandName({ t }: { readonly t: TranslatorFn }) {
      return h('span', {
        style: {
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: '0.01em',
          whiteSpace: 'nowrap',
          color: 'inherit',
        },
      }, t('brandName'))
    }

    function UnknownList({ t, items, title }: { readonly t: TranslatorFn; readonly items?: readonly HomeUnknownItem[]; readonly title?: string }) {
      const list = Array.isArray(items) ? items : []
      if (list.length === 0) return null
      return h('div', { className: 'dbt-unknowns' },
        h('strong', null, title ?? t('unknowns')),
        h('ul', null, list.map((item, index: number) => h('li', { key: `${item.item}-${index}` },
          `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
        ))),
      )
    }

    function QuestionHead({ t, index, title, open, onToggle, controls }: {
      readonly t: TranslatorFn
      readonly index: string
      readonly title: string
      readonly open: boolean
      readonly onToggle: () => void
      readonly controls: string
    }) {
      return h('div', { className: 'dbt-question-head' },
        h('div', { className: 'dbt-question-title' },
          h('span', { className: 'dbt-q-index' }, index),
          h('h2', { className: 'dbt-q-label' }, title),
        ),
        h('button', {
          type: 'button',
          className: 'dbt-expand-btn',
          'aria-expanded': open,
          'aria-controls': controls,
          onClick: onToggle,
        }, h('span', null, open ? t('collapse') : t('expand')), h(Icon, { name: 'chevron' })),
      )
    }

    function EvidenceButton({ t, id, onClick, label }: { readonly t: TranslatorFn; readonly id?: string; readonly onClick: () => void; readonly label?: string }) {
      return h('button', { id, type: 'button', className: 'dbt-evidence-btn', onClick },
        h(Icon, { name: 'doc' }),
        label ?? t('evidence'),
      )
    }

    function OverviewSection({ t, value, open, onToggle, onOpenEvidence, onOpenData, snapshotData, dealsSessions = [], archivedIds = [], onOpenSession }: {
      readonly t: TranslatorFn
      readonly value?: HomeSnapshotData['overview'] | null
      readonly open: boolean
      readonly onToggle: () => void
      readonly onOpenEvidence: (payload: HomeEvidencePayload) => void
      readonly onOpenData: () => void
      readonly snapshotData?: HomeSnapshotData | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
    }) {
      const figures = value?.figures ?? {}
      const gap = figures.gapCents
      let answer
      if (gap === null || gap === undefined) answer = t('money.missing')
      else if (gap > 0) answer = `${t('money.gap')} ${formatMoney(gap)}`
      else if (gap === 0) answer = t('money.covered')
      else answer = `${t('money.surplus')} ${formatMoney(-gap)}`

      const figureEvidence = value?.figureEvidence ?? {}
      const segments = coverageSegments(value)
      const deals = value?.gapCoverage?.deals ?? []
      const week = value?.weekOverWeek
      const collections = value?.collections
      const overdueItems = Array.isArray(collections?.items)
        ? collections.items.filter((item) => item.overdue)
        : []
      const unknowns = value?.unknowns ?? []

      const openFigures = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('numberSources'),
        sub: `${value?.quarter ?? ''} · ${value?.asOf ?? ''}`,
        groups: [
          { label: t('figures.target'), evidence: figureEvidence.target ?? [] },
          { label: t('figures.signed'), evidence: figureEvidence.signed ?? [] },
          { label: t('figures.highConfidence'), evidence: figureEvidence.highConfidence ?? [] },
        ],
      })
      const openGap = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('coverageTitle'),
        sub: '',
        groups: deals.map((deal) => ({
          label: deal.name,
          detail: `${t('missingCondition')}：${deal.missingCondition}`,
          state: deal.stage,
          confidence: null,
          evidence: deal.evidence ?? [],
        })),
      })
      const openWeek = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('weekTitle'),
        sub: week?.baselineCapturedAt ?? '',
        groups: (week?.changes ?? []).map((change) => ({
          label: `${change.name} · ${change.field}`,
          detail: change.reason ?? '',
          evidence: change.evidence ?? [],
        })),
      })
      const openCollections = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('collections'),
        sub: `${value?.quarter ?? ''}`,
        groups: [{ label: t('collections'), evidence: collections?.evidence ?? [] }],
      })

      return h('section', { id: 'dbt-section-money', className: 'dbt-question', 'aria-labelledby': 'dbt-q-money' },
        h('div', { id: 'dbt-q-money' },
          h(QuestionHead, {
            t,
            index: '01',
            title: t('questions.money'),
            open,
            onToggle,
            controls: 'dbt-details-money',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: 'dbt-answer-main' }, answer),
          h(ConfidenceBadge, { value: figures.confidence?.gap, t }),
        ),
        (gap === null || gap === undefined) && value?.headline ? h('div', { className: 'dbt-support-line' }, h('span', null, value.headline)) : null,
        h('div', { className: 'dbt-support-line' },
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.signed')), ' ', h('strong', null, formatMoney(figures.signedCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.signed, t })),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.highConfidence')), ' ', h('strong', null, formatMoney(figures.highConfidenceCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.highConfidence, t })),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.target')), ' ', h('strong', null, formatMoney(figures.targetCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.target, t })),
        ),
        segments ? h('div', {
          className: 'dbt-coverage',
          role: 'img',
          'aria-label': `${t('coverageLabel')}：${t('figures.signed')} ${formatMoney(figures.signedCents)}，${t('figures.highConfidence')} ${formatMoney(figures.highConfidenceCents)}，${t('figures.gap')} ${formatMoney(figures.gapCents)}`,
        },
          h('span', { className: 'dbt-seg dbt-seg-signed', style: { flexGrow: segments.signed } }),
          h('span', { className: 'dbt-seg dbt-seg-likely', style: { flexGrow: segments.likely } }),
          h('span', { className: 'dbt-seg dbt-seg-gap', style: { flexGrow: segments.gap } }),
        ) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-money', className: 'dbt-details', hidden: !open },
          deals.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('coverageTitle')),
              h(EvidenceButton, { t, label: t('evidence'), onClick: openGap }),
            ),
            h('ul', { className: 'dbt-compact-list' }, deals.map((deal) => h('li', { key: deal.opportunityId },
              h('div', { className: 'dbt-row-line' },
                h('span', { className: 'dbt-row-name' }, deal.name),
                h('span', { className: 'dbt-row-amount' }, formatMoney(deal.amountCents)),
              ),
              h('div', { className: 'dbt-row-meta' }, `${deal.stage} · ${t('probability')} ${formatPct(deal.probabilityBps)} · ${t('missingCondition')}：${deal.missingCondition}`),
            ))),
            h('p', { className: 'dbt-detail-footnote' }, t('coverageFootnote')),
          ) : null,
          week ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('weekTitle'), week.available && week.baselineCapturedAt ? h('span', { className: 'dbt-detail-hint' }, week.baselineCapturedAt) : null),
              week.available && (week.changes?.length ?? 0) > 0 ? h(EvidenceButton, { t, onClick: openWeek }) : null,
            ),
            !week.available
              ? h('p', { className: 'dbt-detail-note' }, week.reason ?? '')
              : (week.changes?.length ?? 0) === 0
                ? h('p', { className: 'dbt-detail-note' }, t('weekNoChanges'))
                : h('ul', { className: 'dbt-compact-list' }, (week.changes ?? []).map((change, index: number) => h('li', { key: `${change.opportunityId}-${change.field}-${index}` },
                  h('div', { className: 'dbt-row-line' },
                    h('span', { className: 'dbt-row-name' }, change.name),
                    h('span', { className: 'dbt-row-amount' }, change.fieldCode === 'amount'
                      ? (change.deltaCents === null || change.deltaCents === undefined || !Number.isFinite(change.deltaCents)
                        ? '—'
                        : `${change.deltaCents >= 0 ? '+' : '−'}${formatMoney(Math.abs(change.deltaCents))}`)
                      : `${change.fromStage} → ${change.toStage}`),
                  ),
                  h('div', { className: 'dbt-row-meta' }, change.fieldCode === 'amount'
                    ? `${t('amount')} ${formatMoney(change.fromCents)} → ${formatMoney(change.toCents)}${change.reason ? ` · ${change.reason}` : ''}`
                    : `${change.reason ?? ''}`),
                ))),
          ) : null,
          collections ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('collections')),
              collections.available ? h(EvidenceButton, { t, onClick: openCollections }) : null,
            ),
            collections.available
              ? [
                h('div', { key: 'row', className: 'dbt-metrics-row' },
                  h('span', null, `${t('due')} `, h('strong', null, formatMoney(collections.dueCents))),
                  h('span', null, `${t('received')} `, h('strong', null, formatMoney(collections.receivedCents))),
                  h('span', null, `${t('outstanding')} `, h('strong', null, formatMoney(collections.outstandingCents))),
                  h('span', null, `${t('overdue')} `, h('strong', { className: typeof collections.overdueCents === 'number' && collections.overdueCents > 0 ? 'dbt-danger-text' : undefined }, formatMoney(collections.overdueCents))),
                ),
                overdueItems.length > 0 ? h('div', { key: 'overdue', style: { marginTop: 10 } },
                  h('div', { className: 'dbt-detail-title', style: { marginBottom: 4 } }, t('overdueItems')),
                  h('ul', { className: 'dbt-compact-list' }, overdueItems.map((item, idx: number) => h('li', { key: `${item.contractId ?? 'c'}-${idx}` },
                    h('div', { className: 'dbt-row-line' },
                      h('span', { className: 'dbt-row-name' }, `${item.customer}${item.contractId ? ` · ${item.contractId}` : ''}`),
                      h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
                        item.contractId ? h(MatterReverseBadges, {
                          t,
                          anchorId: item.contractId,
                          anchorLabel: `${item.customer ?? ''}（${item.contractId}）`,
                          data: snapshotData,
                          sessions: dealsSessions,
                          archivedIds,
                          onOpenSession,
                        }) : null,
                        h('span', { className: 'dbt-row-amount dbt-danger-text' }, formatMoney(item.outstandingCents)),
                      ),
                    ),
                    h('div', { className: 'dbt-row-meta' }, `${item.dueDate} · ${item.overdueDays} ${t('overdueDays')}`),
                  ))),
                ) : null,
                collections.reconciliation?.available ? h('div', { key: 'recon', className: 'dbt-recon-card', 'data-testid': 'ar-recon-card' },
                  h('div', { className: 'dbt-detail-title' }, t('reconTitle')),
                  h('div', { className: 'dbt-recon-grid' },
                    (collections.reconciliation.items ?? []).map((item, idx: number) => h('div', { key: idx },
                      h('div', { className: 'dbt-row-name' }, `${item.sourceSystem} · ${item.period}`),
                      h('div', { className: 'dbt-row-amount' }, formatMoney(item.accountingArCents)),
                      item.note ? h('div', { className: 'dbt-detail-note', style: { marginTop: 2 } }, item.note) : null,
                    )),
                  ),
                ) : null,
              ]
              : h('p', { className: 'dbt-detail-note' }, collections.reason ?? ''),
          ) : null,
          h('div', { className: 'dbt-detail-actions' }, h(EvidenceButton, { t, label: t('numberSources'), onClick: openFigures })),
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function dealGroups(deal: HomeDealItem | null | undefined, pendingOnly = false) {
      return (deal?.risks ?? [])
        .filter((risk) => !pendingOnly || risk.stateCode === 'unverified')
        .map((risk) => ({
          label: risk.label,
          state: risk.state,
          confidence: risk.confidence,
          detail: risk.detail,
          reasoning: risk.reasoning,
          evidence: risk.evidence ?? [],
        }))
    }

    function DealArticle({ t, deal, onOpenEvidence, onLaunchPrompt, freshness, snapshotData, dealsSessions = [], archivedIds = [], onOpenSession, highlighted = false, pendingOnly = false }: {
      readonly t: TranslatorFn
      readonly deal: HomeDealItem
      readonly onOpenEvidence: (payload: HomeEvidencePayload) => void
      readonly onLaunchPrompt?: (prompt: string, meta?: { readonly anchorId?: string; readonly anchorLabel?: string }) => unknown
      readonly freshness?: HomeSnapshotData['freshness']
      readonly snapshotData?: HomeSnapshotData | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
      readonly highlighted?: boolean
      readonly pendingOnly?: boolean
    }) {
      const flagged = deal?.health?.flaggedCount ?? 0
      const unknownCount = deal?.health?.unknownCount ?? 0
      const primary = pendingOnly ? null : primaryRiskOf(deal?.risks)
      const triggerId = `dbt-ev-deal-${deal.opportunityId}${pendingOnly ? '-pending' : ''}`
      const open = () => onOpenEvidence({
        kicker: t('evidence'),
        title: deal.name,
        sub: `${deal.opportunityId} · ${formatMoney(deal.amountCents)} · ${deal.stage}`,
        triggerId,
        groups: dealGroups(deal, pendingOnly),
      })
      return h('article', { id: `dbt-anchor-${deal.opportunityId}`, className: `dbt-deal${highlighted ? ' dbt-focus-highlight' : ''}` },
        h('div', { className: 'dbt-deal-head' },
          h('div', null,
            h('div', { className: 'dbt-deal-name' }, deal.name),
            h('div', { className: 'dbt-deal-meta' },
              h(HealthBadge, { value: deal.health?.label, t }),
              h('span', null, formatMoney(deal.amountCents)),
              h('span', { 'aria-hidden': true }, '·'),
              h('span', null, deal.stage),
              !pendingOnly && flagged > 0 ? h('span', null, `${flagged} ${t('risk.riskCount')}`) : null,
              pendingOnly && unknownCount > 0 ? h('span', null, `${unknownCount} ${t('risk.pendingRiskCount')}`) : null,
            ),
          ),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
            h(MatterReverseBadges, {
              t,
              anchorId: deal.opportunityId,
              anchorLabel: `${deal.name}（${deal.opportunityId}）`,
              data: snapshotData,
              sessions: dealsSessions,
              archivedIds,
              onOpenSession,
            }),
            h(EvidenceButton, { t, id: triggerId, label: pendingOnly ? t('whatIsMissing') : t('evidence'), onClick: open }),
            typeof onLaunchPrompt === 'function' ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost',
              onClick: () => onLaunchPrompt(buildDealHandoffPrompt(deal, freshness), {
                anchorId: deal.opportunityId,
                anchorLabel: `${deal.name}（${deal.opportunityId}）`,
              }),
            }, t('sessionAskBtn')) : null,
          ),
        ),
        primary ? h('div', { className: 'dbt-deal-primary' },
          h('span', { className: 'dbt-risk-name' }, primary.label),
          h(ConfidenceBadge, { value: primary.confidence, t }),
          h('span', { className: 'dbt-risk-text' }, primary.detail),
        ) : null,
        pendingOnly ? h('div', { className: 'dbt-deal-note' },
          (deal.risks ?? []).filter((risk) => risk.stateCode === 'unverified').map((risk, index: number) => h('div', { key: `${risk.id}-${index}` },
            h('strong', null, risk.label), `：${risk.detail}`,
          )),
        ) : null,
      )
    }

    function RiskSection({ t, value, open, onToggle, onOpenEvidence, onOpenData, onLaunchPrompt, freshness, snapshotData, dealsSessions = [], archivedIds = [], onOpenSession, highlightAnchorId }: {
      readonly t: TranslatorFn
      readonly value?: HomeSnapshotData['health'] | null
      readonly open: boolean
      readonly onToggle: () => void
      readonly onOpenEvidence: (payload: HomeEvidencePayload) => void
      readonly onOpenData: () => void
      readonly onLaunchPrompt?: (prompt: string, meta?: { readonly anchorId?: string; readonly anchorLabel?: string }) => unknown
      readonly freshness?: HomeSnapshotData['freshness']
      readonly snapshotData?: HomeSnapshotData | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
      readonly highlightAnchorId?: string | null
    }) {
      const tableRead = value?.opportunityTableRead === true
      const checked = Number.isInteger(value?.checkedCount) && (value?.checkedCount ?? 0) > 0
      const flagged = Number.isInteger(value?.flaggedDealCount) ? (value?.flaggedDealCount ?? 0) : 0
      const unknownCount = Number.isInteger(value?.unknownDealCount) ? (value?.unknownDealCount ?? 0) : 0
      const noRisksKey = healthNoRisksMessageKey(value)
      let answer
      if (!tableRead || !checked) answer = t('risk.cannotJudge')
      else if (flagged > 0) answer = countPhrase(t, flagged, 'risk.foundCount', 'risk.foundCountOne')
      else if (unknownCount > 0) answer = countPhrase(t, unknownCount, 'risk.pendingCount', 'risk.pendingCountOne')
      else if (noRisksKey !== null) answer = t(noRisksKey)
      else answer = t('risk.cannotJudge')

      const attention = Array.isArray(value?.attention) ? value.attention : []
      const pending = Array.isArray(value?.needsVerification) ? value.needsVerification : []
      const unknowns = value?.unknowns ?? []
      const others = (value?.opportunities ?? []).filter((deal) => (deal?.health?.flaggedCount ?? 0) === 0 && (deal?.health?.unknownCount ?? 0) === 0)

      return h('section', { id: 'dbt-section-risk', className: 'dbt-question', 'aria-labelledby': 'dbt-q-risk' },
        h('div', { id: 'dbt-q-risk' },
          h(QuestionHead, {
            t,
            index: '02',
            title: t('questions.risk'),
            open,
            onToggle,
            controls: 'dbt-details-risk',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: 'dbt-answer-main' }, answer),
          flagged > 0 && unknownCount > 0 ? h(Badge, { tone: 'warn' }, countPhrase(t, unknownCount, 'risk.pendingCount', 'risk.pendingCountOne')) : null,
        ),
        (!tableRead || !checked) && value?.headline ? h('div', { className: 'dbt-support-line' }, h('span', null, value.headline)) : null,
        attention.length > 0 ? h('div', { className: 'dbt-support-line' }, h('span', null, attention.map((deal) => deal.name).join(' · '))) : null,
        pending.length > 0 ? h('div', { className: 'dbt-support-line' },
          h('span', { className: 'dbt-support-label' }, `${t('needsVerification')}：`),
          h('span', null, pending.map((deal) => deal.name).join(' · ')),
        ) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-risk', className: 'dbt-details', hidden: !open },
          attention.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('attention'), h('span', { className: 'dbt-detail-hint' }, `${attention.length}`)),
            ),
            h('div', null, attention.map((deal) => h(DealArticle, { key: deal.opportunityId, t, deal, onOpenEvidence, onLaunchPrompt, freshness, snapshotData, dealsSessions, archivedIds, onOpenSession, highlighted: highlightAnchorId === deal.opportunityId }))),
          ) : null,
          pending.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('needsVerification'), h('span', { className: 'dbt-detail-hint' }, `${pending.length}`)),
            ),
            h('div', null, pending.map((deal) => h(DealArticle, { key: deal.opportunityId, t, deal, onOpenEvidence, onLaunchPrompt, freshness, snapshotData, dealsSessions, archivedIds, onOpenSession, highlighted: highlightAnchorId === deal.opportunityId, pendingOnly: true }))),
          ) : null,
          others.length > 0 && tableRead ? h('p', { className: 'dbt-detail-note' }, `${t('riskOthers')}：${others.map((deal) => deal.name).join('、')}`) : null,
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function CostBreakdown({ t, quote }: { readonly t: TranslatorFn; readonly quote?: HomeQuoteItem | null }) {
      const rows = [
        ...((quote?.costs?.categories ?? []).map((item) => [item.label, item.cents] as const)),
        [t('quoteTotalCost'), quote?.costs?.totalCents] as const,
        [t('quoteRevenueExVat'), quote?.costs?.revenueExVatCents] as const,
      ]
      return h('dl', { className: 'dbt-kv' },
        rows.flatMap(([label, cents], index) => [
          h('dt', { key: `dt-${index}` }, label),
          h('dd', { key: `dd-${index}` }, formatMoney(cents)),
        ]),
      )
    }

    function HistoryBlock({ t, value }: { readonly t: TranslatorFn; readonly value?: HomeQuoteItem['historyDeviation'] | null }) {
      if (!value?.available) return h('p', { className: 'dbt-detail-note' }, value?.reason ?? t('quoteHistoryUnavailable'))
      return h('div', null,
        h('div', { className: 'dbt-detail-note' }, `${value.projectType ?? ''} · ${t('quoteHistorySample')} ${value.sampleSize ?? '—'}`),
        h('ul', { className: 'dbt-plain-list' }, (value.items ?? []).map((item) => h('li', { key: item.key },
          `${item.label}：${item.currentText} / ${item.baselineText}`,
          item.deviationBps === null || item.deviationBps === undefined ? '' : ` · ${item.direction} ${formatPct(Math.abs(item.deviationBps))}`,
          item.flagged ? h('strong', { className: 'dbt-muted' }, ` · ${t('historyFlag')}`) : null,
        ))),
      )
    }

    function QuoteDetail({ t, quote, onOpenEvidence, snapshotData, dealsSessions = [], archivedIds = [], onOpenSession, highlighted = false }: {
      readonly t: TranslatorFn
      readonly quote: HomeQuoteItem
      readonly onOpenEvidence: (payload: HomeEvidencePayload) => void
      readonly snapshotData?: HomeSnapshotData | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
      readonly highlighted?: boolean
    }) {
      const must = Array.isArray(quote?.mustNegotiate) ? quote.mustNegotiate : []
      const history = quote?.historyDeviation
      return h('div', { id: `dbt-anchor-${quote.quoteId}`, className: `dbt-quote-detail${highlighted ? ' dbt-focus-highlight' : ''}` },
        h('h3', { className: 'dbt-quote-title' }, quote.project),
        h('div', { className: 'dbt-quote-meta' },
          `${t('quoteLabel')} ${quote.quoteId}${quote.customer ? ` · ${quote.customer}` : ''} · ${quote.projectType}`,
        ),
        h('div', { className: 'dbt-answer-line' },
          h(VerdictBadge, { value: quote.verdict, t }),
          h(ConfidenceBadge, { value: quote.confidence, t }),
          h(MatterReverseBadges, {
            t,
            anchorId: quote.quoteId,
            anchorLabel: `${quote.project ?? ''}（${quote.quoteId}）`,
            data: snapshotData,
            sessions: dealsSessions,
            archivedIds,
            onOpenSession,
          }),
        ),
        h('p', { className: 'dbt-quote-reason' }, quote.verdictReason ?? ''),
        h('div', { className: 'dbt-metrics' },
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteTrueMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.trueMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteFloorMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.floorMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteTargetMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.targetMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteAmount')),
            h('span', { className: 'dbt-metric-value' }, formatMoney(quote.inputs?.quoteAmountCents)),
          ),
        ),
        h('div', { className: 'dbt-quote-prices' },
          `${t('quoteFloorPrice')} `, h('strong', null, formatMoney(quote.floorPriceCents)),
          ` · ${t('quoteTargetPrice')} `, h('strong', null, formatMoney(quote.targetPriceCents)),
        ),
        h('div', { className: 'dbt-must' },
          h('div', { className: 'dbt-must-head' },
            h('span', { className: 'dbt-must-title' }, t('mustNegotiate')),
            h('span', { className: 'dbt-must-count' }, `${must.length} ${t('mustCount')}`),
          ),
          must.length > 0
            ? h('ol', { className: 'dbt-must-list' }, must.map((item, index: number) => h('li', { key: item.key ?? index },
              h('span', { className: 'dbt-must-num' }, String(index + 1)),
              h('span', null, `${item.label}：${item.demand}`),
            )))
            : h('p', { className: 'dbt-line' }, t('mustNone')),
        ),
        h('details', { className: 'dbt-subdetails' },
          h('summary', null,
            h('span', null, `${t('quoteCosts')} · ${t('quoteSensitivity')}`),
            h(Icon, { name: 'chevron' }),
          ),
          h('div', { className: 'dbt-sub-content' },
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteCosts'))),
            h(CostBreakdown, { t, quote }),
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteSensitivity'))),
            h('ul', { className: 'dbt-plain-list' }, (quote.sensitivity ?? []).map((item) => h('li', { key: item.key },
              `${item.label}：${formatPct(item.marginBps)}（`,
              h('span', { className: 'dbt-delta' }, `${item.deltaBps === null || item.deltaBps === undefined ? '—' : `${item.deltaBps >= 0 ? '+' : ''}${formatPct(item.deltaBps)}`}`),
              '）',
            ))),
          ),
        ),
        h('details', { className: 'dbt-subdetails' },
          h('summary', null,
            h('span', null, t('quoteHistory')),
            history?.available ? h('span', { className: 'dbt-detail-hint' }, `${history.projectType ?? ''} · ${history.sampleSize ?? ''}`) : null,
            h(Icon, { name: 'chevron' }),
          ),
          h('div', { className: 'dbt-sub-content' },
            h(HistoryBlock, { t, value: history }),
            (history?.evidence?.length ?? 0) > 0 ? h('div', { className: 'dbt-detail-actions' },
              h(EvidenceButton, {
                t,
                label: t('quoteHistoryEvidence'),
                onClick: () => onOpenEvidence({
                  kicker: t('evidence'),
                  title: t('quoteHistoryEvidence'),
                  sub: quote.project ?? '',
                  groups: [{ label: t('quoteHistory'), evidence: history?.evidence ?? [] }],
                }),
              }),
            ) : null,
          ),
        ),
        h('div', { className: 'dbt-detail-actions' },
          h(EvidenceButton, {
            t,
            label: t('quoteEvidence'),
            onClick: () => onOpenEvidence({
              kicker: t('evidence'),
              title: t('quoteEvidence'),
              sub: `${quote.quoteId} · ${quote.project}`,
              groups: [{ label: quote.project, evidence: quote.evidence ?? [] }],
            }),
          }),
        ),
        h(UnknownList, { t, items: quote.unknowns }),
      )
    }

    function QuoteSection({
      t,
      value,
      effectiveRules,
      open,
      onToggle,
      selectedQuoteId,
      onSelectQuote,
      onOpenEvidence,
      onOpenData,
      onLaunchPrompt,
      freshness,
      snapshotData,
      dealsSessions = [],
      archivedIds = [],
      onOpenSession,
      highlightAnchorId,
    }: {
      readonly t: TranslatorFn
      readonly value?: HomeSnapshotData['quotes'] | null
      readonly effectiveRules?: UnknownRecord | null
      readonly open: boolean
      readonly onToggle: () => void
      readonly selectedQuoteId?: string | null
      readonly onSelectQuote?: (quoteId: string) => void
      readonly onOpenEvidence: (payload: HomeEvidencePayload) => void
      readonly onOpenData: () => void
      readonly onLaunchPrompt?: (prompt: string, meta?: { readonly anchorId?: string; readonly anchorLabel?: string }) => unknown
      readonly freshness?: HomeSnapshotData['freshness']
      readonly snapshotData?: HomeSnapshotData | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
      readonly highlightAnchorId?: string | null
    }) {
      const quotes = Array.isArray(value?.quotes) ? value.quotes : []
      const single = quotes.length === 1 ? quotes[0] : null
      const activeQuote = quotes.find((q) => q.quoteId === selectedQuoteId) ?? quotes[0] ?? null
      let answer = value?.quotesTableRead === false ? t('quoteTableMissing') : t('quoteNone')
      let answerConfidence = value?.confidence
      if (single) {
        const verdictKeyMap: Readonly<Record<string, string>> = {
          accept: 'verdict.accept',
          conditional: 'verdict.conditional',
          reject: 'verdict.reject',
          unverified: 'needsVerification',
        }
        const key = single.verdictCode && Object.hasOwn(verdictKeyMap, single.verdictCode)
          ? verdictKeyMap[single.verdictCode]
          : undefined
        answer = key ? t(key) : String(single.verdict ?? '')
        answerConfidence = single.confidence
      } else if (quotes.length > 1) {
        answer = `${quotes.length} ${t('quoteCount')}`
      }
      const unknowns = value?.unknowns ?? []
      const invalid = value?.invalidQuotes ?? []

      return h('section', { id: 'dbt-section-quote', className: 'dbt-question', 'aria-labelledby': 'dbt-q-quote' },
        h('div', { id: 'dbt-q-quote' },
          h(QuestionHead, {
            t,
            index: '03',
            title: t('questions.quote'),
            open,
            onToggle,
            controls: 'dbt-details-quote',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: `dbt-answer-main${single && single.verdictCode === 'reject' ? ' dbt-answer-negative' : ''}` }, answer),
          h(ConfidenceBadge, { value: answerConfidence, t }),
        ),
        single ? h('div', { className: 'dbt-support-line' },
          h('span', null, single.project),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, `${t('quoteTrueMargin')} `, h('strong', null, formatPct(single.trueMarginBps))),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, `${t('quoteFloorMargin')} `, h('strong', null, formatPct(single.floorMarginBps))),
        ) : h('div', { className: 'dbt-support-line' }, h('span', null, value?.headline ?? '')),
        single?.verdictReason ? h('p', { className: 'dbt-line' }, single.verdictReason) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-quote', className: 'dbt-details', hidden: !open },
          invalid.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteInvalid'))),
            h('ul', { className: 'dbt-compact-list' }, invalid.map((item, index: number) => h('li', { key: `${item.quoteId ?? 'row'}-${index}` },
              h('div', { className: 'dbt-row-name' }, item.quoteId || `#${item.row}`),
              h('div', { className: 'dbt-row-meta' }, item.reason),
            ))),
          ) : null,
          quotes.length === 1 ? h(QuoteDetail, { t, quote: quotes[0], onOpenEvidence, snapshotData, dealsSessions, archivedIds, onOpenSession, highlighted: highlightAnchorId === quotes[0].quoteId }) : null,
          quotes.length > 1 ? h('div', { className: 'dbt-quote-list' }, quotes.map((quote, index: number) => h('details', {
            key: quote.quoteId ?? index,
            className: 'dbt-quote-folder',
            ...(highlightAnchorId === quote.quoteId ? { open: true } : {}),
          },
            h('summary', null,
              h('span', { className: 'dbt-quote-summary-title' }, quote.project),
              h(VerdictBadge, { value: quote.verdict, t }),
              h('span', { className: 'dbt-quote-summary-margin' }, formatPct(quote.trueMarginBps)),
            ),
            h(QuoteDetail, { t, quote, onOpenEvidence, snapshotData, dealsSessions, archivedIds, onOpenSession, highlighted: highlightAnchorId === quote.quoteId }),
          ))) : null,
          activeQuote ? h(QuoteSandboxPanel, {
            t,
            quote: activeQuote,
            quotes,
            onSelectQuote,
            effectiveRules,
            sessionAction: typeof onLaunchPrompt === 'function' ? ({ dirty, evalResult }: { readonly dirty?: boolean; readonly evalResult?: Parameters<typeof buildQuoteHandoffPrompt>[1] }) => h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'session-bridge-btn',
              disabled: dirty,
              onClick: () => onLaunchPrompt(buildQuoteHandoffPrompt(activeQuote, evalResult, freshness), {
                anchorId: activeQuote.quoteId,
                anchorLabel: `${activeQuote.project ?? ''}（${activeQuote.quoteId}）`,
              }),
            }, t('sessionSandboxBtn')) : undefined,
          }) : null,
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function EmptyState({ t, data, onOpenData }: { readonly t: TranslatorFn; readonly data?: HomeSnapshotData | null; readonly onOpenData: () => void }) {
      return h('section', { className: 'dbt-empty' },
        h('div', { className: 'dbt-empty-mark' }, h(Icon, { name: 'book', size: 22 })),
        h('h2', { className: 'dbt-empty-title' }, t('emptyTitle')),
        h('p', { className: 'dbt-empty-copy' }, t('emptyCopy')),
        data?.message ? h('p', { className: 'dbt-empty-message' }, data.message) : null,
        h('ol', { className: 'dbt-step-list' },
          h('li', null, h('span', { className: 'dbt-step-num' }, '1'), h('span', null, t('emptyStep1'))),
          h('li', null, h('span', { className: 'dbt-step-num' }, '2'), h('span', null, t('emptyStep2'))),
          h('li', null, h('span', { className: 'dbt-step-num' }, '3'),
            h('span', null, t('emptyStep3'), ' ', h('button', { type: 'button', className: 'dbt-text-btn', onClick: onOpenData }, t('dataBasis'))),
          ),
        ),
        h('p', { className: 'dbt-empty-note' }, t('emptyNote')),
      )
    }

    function ErrorState({ t, error, onRefresh }: { readonly t: TranslatorFn; readonly error: string; readonly onRefresh: () => void }) {
      return h('section', { className: 'dbt-error', role: 'alert' },
        h('strong', null, t('loadFailed')),
        h('p', null, error === 'INVALID_SNAPSHOT' ? t('invalidSnapshot') : error),
        h('button', { type: 'button', className: 'dbt-btn', onClick: onRefresh }, t('retry')),
      )
    }

    function findEvidenceGroupsForIds(data: HomeSnapshotData | null | undefined, ids: readonly string[], t: TranslatorFn) {
      const want = new Set(ids.filter(Boolean))
      if (want.size === 0) return []
      const groups: HomeEvidenceGroup[] = []
      const pushMatching = (label: string | undefined, list: readonly unknown[] | undefined, detail?: string) => {
        const matched = (Array.isArray(list) ? list : []).filter((item) => Boolean(item) && typeof item === 'object' && typeof (item as UnknownRecord).evidenceId === 'string' && want.has((item as UnknownRecord).evidenceId as string))
        if (matched.length > 0) groups.push({ label: label ?? '', detail, evidence: matched })
      }
      const fe = data?.overview?.figureEvidence ?? {}
      pushMatching(t('figures.target'), fe.target)
      pushMatching(t('figures.signed'), fe.signed)
      pushMatching(t('figures.highConfidence'), fe.highConfidence)
      for (const item of data?.overview?.collections?.items ?? []) {
        pushMatching(`${item.customer}${item.contractId ? ` · ${item.contractId}` : ''}`, item.evidence, `${item.dueDate} · ${formatMoney(item.outstandingCents)}`)
      }
      for (const item of data?.overview?.collections?.reconciliation?.items ?? []) {
        pushMatching(`${item.sourceSystem} · ${item.period}`, item.evidence, `${t('collections')} · ${formatMoney(item.accountingArCents)}`)
      }
      pushMatching(t('collections'), data?.overview?.collections?.evidence)
      for (const deal of data?.overview?.gapCoverage?.deals ?? []) {
        pushMatching(deal.name, deal.evidence, deal.missingCondition)
      }
      for (const change of data?.overview?.weekOverWeek?.changes ?? []) {
        pushMatching(change.name ?? change.opportunityId, change.evidence, change.reason ?? '')
      }
      for (const deal of data?.health?.opportunities ?? []) {
        for (const risk of deal?.risks ?? []) {
          pushMatching(`${deal.name} · ${risk.label}`, risk.evidence, risk.detail)
        }
        pushMatching(deal.name, deal.evidence)
      }
      for (const quote of data?.quotes?.quotes ?? []) {
        pushMatching(quote.project, quote.evidence, quote.verdictReason)
        pushMatching(`${quote.project} · ${t('quoteHistory')}`, quote.historyDeviation?.evidence)
      }
      return groups
    }

    function AlertStrip({ t, data, onOpenSandbox, onOpenAlertEvidence }: {
      readonly t: TranslatorFn
      readonly data?: HomeSnapshotData | null
      readonly onOpenSandbox: (quoteId?: string) => void
      readonly onOpenAlertEvidence: (alert: HomeAlertItem, triggerId: string) => void
    }) {
      const alerts = Array.isArray(data?.crossBrief?.priorityAlerts) ? data.crossBrief.priorityAlerts : []
      if (alerts.length === 0) {
        return null
      }
      return h('section', { className: 'dbt-alerts-wrap', 'aria-label': t('alertsHeading') },
        h('h2', { className: 'dbt-alerts-heading' }, t('alertsHeading')),
        h('div', { className: 'dbt-alert-grid', 'data-count': String(alerts.length) },
          alerts.map((alert, idx: number) => {
            const triggerId = `dbt-alert-btn-${alert.id ?? idx}`
            return h('article', {
              key: alert.id ?? idx,
              className: 'dbt-alert-card',
              'data-severity': alert.severity ?? 'info',
            },
              h('div', { className: 'dbt-alert-eyebrow' }, alert.eyebrow ?? ''),
              h('h3', { className: 'dbt-alert-title' }, alert.title ?? ''),
              h('p', { className: 'dbt-alert-summary' }, alert.summary ?? ''),
              Array.isArray(alert.linkedBadges) && alert.linkedBadges.length > 0
                ? h('div', { className: 'dbt-alert-badges' },
                  alert.linkedBadges.map((label: string, bIdx: number) => h(Badge, {
                    key: bIdx,
                    tone: alert.severity === 'critical' ? 'danger' : 'warn',
                  }, label)),
                )
                : null,
              h('div', { className: 'dbt-alert-actions' },
                alert.primaryAction?.kind === 'sandbox'
                  ? h('button', {
                    id: triggerId,
                    type: 'button',
                    className: 'dbt-btn dbt-btn-primary',
                    onClick: () => onOpenSandbox(alert.primaryAction.quoteId),
                  }, t('alertActionSandbox'))
                  : h('button', {
                    id: triggerId,
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => onOpenAlertEvidence(alert, triggerId),
                  }, t('alertActionEvidence')),
              ),
            )
          }),
        ),
      )
    }

    function HomeView({ t, data, error, loading, onRefresh, onLaunchPrompt, draftMode = 'keep', onDraftModeChange, bridgeStatus, dealsSessions = [], archivedIds = [], onOpenSession, onOpenConfigHub }: {
      readonly t: TranslatorFn
      readonly data: HomeSnapshotData | null
      readonly error: string | null
      readonly loading: boolean
      readonly onRefresh: () => void
      readonly onLaunchPrompt?: (prompt: string, meta?: { readonly anchorId?: string; readonly anchorLabel?: string; readonly autoParkedText?: string; readonly autoParkedDraftId?: string; readonly forceNew?: boolean }) => unknown
      readonly draftMode?: 'keep' | 'append' | 'replace'
      readonly onDraftModeChange?: (mode: 'keep' | 'append' | 'replace') => void
      readonly bridgeStatus?: HomeBridgeStatus | null
      readonly dealsSessions?: readonly HomeSessionLike[]
      readonly archivedIds?: readonly string[]
      readonly onOpenSession?: (sessionId: string) => void
      readonly onOpenConfigHub?: (tab: 'sources' | 'lineage' | 'rules' | 'advanced', archetypeId?: string) => void
    }) {
      const fusionState = fusion.useFusionState()
      const [drawer, setDrawer] = useState<HomeDrawerState | null>(null)
      const [activeView, setActiveView] = useState('brief' as 'brief' | 'data' | 'rhythm')
      const [studioInitialTab, setStudioInitialTab] = useState('lineage' as 'lineage' | 'rules')
      const [studioArchetypeId, setStudioArchetypeId] = useState(null as string | null)
      const [selectedDealId, setSelectedDealId] = useState(null as string | null)
      const [viewMode, setViewMode] = useState('list' as 'list' | 'kanban')
      const [stageFilter, setStageFilter] = useState('all' as 'all' | DealBoardStage)
      const [searchQuery, setSearchQuery] = useState('')
      const [pastExpanded, setPastExpanded] = useState(false)
      const [qualifyOverrides, setQualifyOverrides] = useState({} as Record<string, Record<string, boolean>>)
      const askDraftOwner = useRef(null as ReturnType<typeof createAskDraftOwner> | null)
      if (!askDraftOwner.current) askDraftOwner.current = createAskDraftOwner()
      const askOwner = askDraftOwner.current
      const [, setAskDraftVersion] = useState(0)
      useEffect(() => askOwner.subscribe(() => setAskDraftVersion((version: number) => version + 1)), [askOwner])
      const [rulesDraft, setRulesDraft] = useState<RulesConfigDraft | null>(null)
      const closeRef = useRef<HTMLElement | null>(null)
      const drawerRef = useRef<HTMLElement | null>(null)
      const lastTriggerIdRef = useRef<string | null>(null)
      const lastTriggerElRef = useRef<Element | null>(null)
      const dealTriggerIdRef = useRef(null as string | null)
      const dealTriggerElRef = useRef(null as Element | null)

      const ready = data?.ok === true
      const empty = data !== null && data !== undefined && data.ok === false
      const board = ready ? ((data.dealBoard ?? null) as DealBoardProjection | null) : null
      const qualifyStorageKey = ready && data.ledgerSignature ? `dealsButler:v8:qualify:${String(data.ledgerSignature)}` : ''

      useEffect(() => {
        if (!qualifyStorageKey || typeof window === 'undefined') {
          setQualifyOverrides({})
          return
        }
        try {
          const storage = window.localStorage
          if (!storage) {
            setQualifyOverrides({})
            return
          }
          const raw = storage.getItem(qualifyStorageKey)
          if (raw) {
            const parsed = JSON.parse(raw)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              setQualifyOverrides(parsed)
              return
            }
          }
          setQualifyOverrides({})
        } catch {
          setQualifyOverrides({})
        }
      }, [qualifyStorageKey])

      const handleToggleQualify = useCallback((dealId: string, itemId: string, checked: boolean) => {
        setQualifyOverrides((prev: Record<string, Record<string, boolean>>) => {
          const next = {
            ...prev,
            [dealId]: { ...(prev[dealId] ?? {}), [itemId]: checked },
          }
          if (qualifyStorageKey && typeof window !== 'undefined') {
            try { window.localStorage?.setItem(qualifyStorageKey, JSON.stringify(next)) } catch { /* noop */ }
          }
          return next
        })
      }, [qualifyStorageKey])

      useEffect(() => {
        const target = fusionState?.pendingHomeRevealAnchor
        if (!target || !ready) return
        setActiveView('brief')
        if (board && Array.isArray(board.deals)) {
          const hit = board.deals.find((d: { id?: string; quoteId?: string | null }) => d.id === target || d.quoteId === target)
          if (hit) setSelectedDealId(hit.id)
        }
        fusionStore.consumeHomeReveal()
      }, [fusionState?.pendingHomeRevealAnchor, ready, board])

      useEffect(() => {
        if (selectedDealId === null || !board || !Array.isArray(board.deals)) return
        if (!board.deals.some((d: { id?: string }) => d.id === selectedDealId)) setSelectedDealId(null)
      }, [board, selectedDealId])

      useEffect(() => {
        if (!drawer || typeof document === 'undefined') return undefined
        const byId = lastTriggerIdRef.current ? document.getElementById(lastTriggerIdRef.current) : null
        const restoreFocusTarget = (byId ?? lastTriggerElRef.current) as DialogFocusableLike | null
        const entry = {
          id: 'drawer-shell',
          getContainer: () => drawerRef.current as DialogContainerLike | null,
          getInitialFocus: () => closeRef.current as DialogFocusableLike | null,
          onEscape: () => setDrawer(null),
          restoreFocusTarget,
        }
        const handle = registerStackedDialog(entry)
        focusInitialInsideDialog(entry)
        const onKey = (event: KeyboardEvent) => {
          handleStackedDialogKeyDown('drawer-shell', event)
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          handle.unregister()
        }
      }, [drawer])

      const headerData = ready || empty ? data : null

      const captureTrigger = (triggerId?: string) => {
        if (typeof document !== 'undefined') {
          lastTriggerElRef.current = document.activeElement
        }
        lastTriggerIdRef.current = triggerId ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement)?.id || null : null)
      }

      const openData = () => {
        captureTrigger()
        setDrawer({
          type: 'data',
          docked: false,
          kicker: t('dataFacts'),
          title: t('dataBasis'),
          sub: ready ? `${data.asOf} · ${data.quarter}` : (data?.message ?? ''),
        })
      }

      const openEvidence = (value: HomeEvidencePayload) => {
        captureTrigger(value?.triggerId)
        setDrawer({ type: 'evidence', docked: true, ...value })
      }

      const handleOpenStudio = (archetypeId?: string) => {
        if (fusionState.shellMode === 'standalone' && typeof onOpenConfigHub === 'function') {
          onOpenConfigHub('rules', archetypeId)
          return
        }
        setStudioInitialTab('rules')
        if (archetypeId) setStudioArchetypeId(archetypeId)
        setSelectedDealId(null)
        setActiveView('data')
      }

      const handleArchetypesUpdated = (nextArchetypes: unknown, nextSignature?: string) => {
        const latest = fusionStore.getSnapshot()
        const latestSnapshot = latest?.snapshot ?? data
        if (!latestSnapshot?.ok) return
        fusionStore.setSnapshotData({
          ...latestSnapshot,
          archetypes: (nextArchetypes && typeof nextArchetypes === 'object' ? nextArchetypes : null) as ClientSnapshotLike['archetypes'],
          ...(typeof nextSignature === 'string' && nextSignature ? { ledgerSignature: nextSignature } : {}),
        })
        if (typeof fetch === 'function') {
          void fusionStore.forceRefresh(fetch, SNAPSHOT_URL)
        }
      }

      const handleSelectDeal = (dealId: string, triggerId?: string) => {
        if (typeof document !== 'undefined') {
          dealTriggerElRef.current = document.activeElement
        }
        dealTriggerIdRef.current = triggerId ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement)?.id || null : null)
        setSelectedDealId(dealId)
      }

      const visibleBoardDeals = computeVisibleBoardDeals(
        board,
        { stageFilter, searchQuery, pastExpanded },
        viewMode,
      )

      const selectedDeal = board && selectedDealId
        ? (board.deals.find((d: { id?: string }) => d.id === selectedDealId) ?? null)
        : null

      return h('div', { className: `dbt-root${drawer ? ' has-drawer' : ''}` },
        h('div', { className: `dbt-scroll${drawer && !drawer.docked ? ' dbt-scroll-locked' : ''}` },
          h('div', { className: 'dbt-topbar' },
            h('div', { className: 'dbt-topbar-left' },
              h(Icon, { name: 'book', size: 16 }),
              h('strong', { style: { fontSize: 'var(--dbt-fs-13)', whiteSpace: 'nowrap' } }, t('panel')),
              ready ? h('span', { className: 'dbt-topbar-meta' }, `${data.asOf} · ${data.quarter}`) : null,
              ready && data.demo ? h('span', { className: 'dbt-demo-tag dbt-demo-tag-inline' }, t('demoTag')) : null,
              ready && activeView !== 'brief' ? h('button', {
                type: 'button',
                className: 'dbt-nav-tab',
                onClick: () => setActiveView('brief'),
              }, `← ${t('title')}`) : null,
            ),
            h('div', { className: 'dbt-topbar-right' },
              h('span', { className: 'dbt-readonly-chip' }, h(Icon, { name: 'lock', size: 12 }), t('readonly')),
              ready && fusionState.shellMode !== 'standalone' ? h('button', {
                type: 'button',
                className: 'dbt-btn dbt-btn-ghost',
                'data-testid': 'v8-open-studio-btn',
                onClick: () => handleOpenStudio(),
              }, h(Icon, { name: 'sliders', size: 14 }), t('v8.openStudioBtn')) : null,
              headerData ? h('button', { type: 'button', className: 'dbt-btn dbt-btn-ghost', onClick: openData }, h(Icon, { name: 'info', size: 14 }), t('dataBasis')) : null,
              h('button', {
                type: 'button',
                className: 'dbt-btn dbt-refresh',
                disabled: loading,
                'aria-busy': loading,
                onClick: onRefresh,
              }, loading ? t('refreshing') : t('refresh')),
            ),
          ),

          h('div', { className: 'dbt-page' },
            h('header', { className: 'dbt-page-header' },
              h('div', { className: 'dbt-heading' },
                h('h1', { className: 'dbt-title' }, t('title')),
                ready ? h('div', { className: 'dbt-meta-line' },
                  h('span', null, t('subtitle')),
                  h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
                  h('span', null, `${t('readAt')} ${formatDateTime(data.generatedAt)}`),
                ) : null,
              ),
            ),

            ready && data.freshness?.available && typeof data.freshness.lagDays === 'number' && data.freshness.lagDays > 0 ? h('div', { className: 'dbt-lag-banner', role: 'status', 'data-testid': 'l1-lag-banner' },
              h('strong', null, t('lagBannerPrefix')),
              h('span', null, `${data.freshness.source} · ${t('lagBannerCoveredUntil')} ${data.freshness.lastCoveredDate} (${data.freshness.lagDays} ${t('lagBannerDays')})`),
            ) : null,
            ready && data.demo ? h('div', { className: 'dbt-demo-banner is-quiet', role: 'note' },
              h('span', { className: 'dbt-demo-tag' }, t('demoTag')),
              h('span', null, t('demoBannerCopy')),
            ) : null,
            ready && error ? h('div', { className: 'dbt-stale', role: 'status' },
              h('strong', null, t('staleNotice')),
              ' ',
              h('span', null, formatDateTime(data.generatedAt)),
              ' ',
              h('span', { className: 'dbt-muted' }, `(${error})`),
              ' ',
              h('button', { type: 'button', className: 'dbt-text-btn', onClick: onRefresh }, t('retry')),
            ) : null,
            loading && data === null ? h('section', { className: 'dbt-loading', role: 'status', 'aria-live': 'polite' }, t('loading')) : null,
            empty && error ? h(ErrorState, { t, error, onRefresh }) : null,
            empty && !error ? h(Day0ColdStart, {
              t,
              data,
              standalone: fusionState.shellMode === 'standalone',
              onLaunchPrompt: typeof onLaunchPrompt === 'function' ? (prompt: string) => onLaunchPrompt(prompt) : undefined,
              onOpenData: openData,
              onOpenConfigHub: typeof onOpenConfigHub === 'function' ? (tab: 'sources' | 'lineage' | 'rules' | 'advanced') => onOpenConfigHub(tab) : undefined,
            }) : null,
            !data && error && !loading ? h(ErrorState, { t, error, onRefresh }) : null,

            ready && activeView === 'data' ? h(CustomizationStudio, {
              t,
              data,
              initialTab: studioInitialTab,
              draft: rulesDraft,
              onDraftChange: setRulesDraft,
              selectedArchetypeId: studioArchetypeId,
              onSelectArchetype: setStudioArchetypeId,
              onReturnToFrontDesk: () => setActiveView('brief'),
              onArchetypesUpdated: handleArchetypesUpdated,
            }) : null,
            ready && activeView === 'rhythm' ? h(RhythmView, {
              t,
              data,
              onLaunchPrompt,
              draftMode,
              onDraftModeChange: onDraftModeChange ?? (() => {}),
              bridgeStatus,
            }) : null,
            bridgeStatus && !bridgeStatus.ok ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert', style: { marginTop: 12 } }, formatBridgeStatusMessage(t, bridgeStatus)) : null,

            ready && activeView === 'brief' ? [
              h(HomeActivityBar, {
                key: 'activity',
                t,
                data,
                sessions: dealsSessions,
                archivedIds,
                onOpenSession,
              }),
              board
                ? h(DealBoardHome, {
                  key: 'deal-board',
                  t,
                  board,
                  snapshotData: data,
                  viewMode,
                  onViewModeChange: setViewMode,
                  stageFilter,
                  onStageFilterChange: setStageFilter,
                  searchQuery,
                  onSearchQueryChange: setSearchQuery,
                  pastExpanded,
                  onPastExpandedChange: setPastExpanded,
                  qualifyOverrides,
                  onSelectDeal: handleSelectDeal,
                  dealsSessions,
                  archivedIds,
                  onOpenSession,
                  MatterReverseBadges,
                })
                : h('section', { key: 'no-board', className: 'dbt-loading' }, t('v8.missingTableHint')),
              h(HomeQuickAskBar, {
                key: 'quick-ask',
                t,
                data,
                onLaunchPrompt,
                draft: askOwner.get(`quick\u0000${data?.workspaceBinding?.dataDir ?? ''}`),
                error: askOwner.getError(`quick\u0000${data?.workspaceBinding?.dataDir ?? ''}`),
                onDraftChange: (value: string) => askOwner.edit(`quick\u0000${data?.workspaceBinding?.dataDir ?? ''}`, value),
                onDraftSubmit: (launch: (text: string) => unknown) => askOwner.submit(`quick\u0000${data?.workspaceBinding?.dataDir ?? ''}`, launch),
              }),
              h('footer', { key: 'footer', className: 'dbt-footer' }, h('p', null, t('footerNote'))),
            ] : null,
            !ready && !empty && !loading && !error && data === null ? h(ErrorState, { t, error: '', onRefresh }) : null,
          ),
        ),
        selectedDeal ? h(DealBriefDrawer, {
          t,
          deal: selectedDeal,
          askDraft: askOwner.get(`deal\u0000${data?.workspaceBinding?.dataDir ?? ''}\u0000${selectedDeal.id}`),
          onAskDraftChange: (value: string) => askOwner.edit(`deal\u0000${data?.workspaceBinding?.dataDir ?? ''}\u0000${selectedDeal.id}`, value),
          onAskDraftSubmit: (launch: (text: string) => unknown) => askOwner.submit(`deal\u0000${data?.workspaceBinding?.dataDir ?? ''}\u0000${selectedDeal.id}`, launch),
          allDeals: visibleBoardDeals,
          data,
          qualifyOverrides,
          outerDrawerOpen: Boolean(drawer || fusionState.routerPrompt),
          restoreFocusTargetId: dealTriggerIdRef.current,
          onToggleQualify: handleToggleQualify,
          onSelectDeal: (nextId: string) => setSelectedDealId(nextId),
          onClose: () => {
            setSelectedDealId(null)
          },
          onOpenEvidence: openEvidence,
          onLaunchPrompt,
          onOpenStudioArchetype: handleOpenStudio,
        }) : null,
        drawer ? h(DrawerShell, {
          t,
          drawer,
          docked: drawer.docked === true,
          onClose: () => setDrawer(null),
          closeRef,
          drawerRef,
        }, drawer.type === 'data' ? h(DataDrawer, { t, data }) : h(EvidenceDrawer, { t, drawer, asOf: data?.asOf, quarter: data?.quarter })) : null,
        h(SmartRouterModal, { t, onLaunchPrompt, onOpenSession }),
        fusionState.shellMode === 'standalone'
          ? h('nav', {
            className: 'dbt-mobile-bottom-nav',
            'data-testid': 'deals-mobile-bottom-nav',
            'aria-label': t('title'),
          },
            h('button', { type: 'button', className: `dbt-mobile-nav-btn${activeView === 'brief' ? ' is-active' : ''}`, onClick: () => setActiveView('brief') }, t('mobileNavHome')),
            h('button', { type: 'button', className: 'dbt-mobile-nav-btn', onClick: () => { void onLaunchPrompt?.('') } }, t('mobileNavChat')),
            h('button', { type: 'button', className: 'dbt-mobile-nav-btn', onClick: () => onOpenConfigHub?.('sources') }, t('mobileNavConfig')),
          )
          : null,
      )
    }

    type HomeLoadState =
      | { readonly kind: 'loading'; readonly staleData: ClientSnapshotLike | null }
      | { readonly kind: 'ready'; readonly data: ClientSnapshotLike | null }
      | { readonly kind: 'error'; readonly error: string; readonly staleData: ClientSnapshotLike | null }

    function nextHomeLoadStateFromStore(
      previous: HomeLoadState,
      next: { readonly snapshot: ClientSnapshotLike | null; readonly snapshotError: ClientSnapshotLike | string | null },
    ): HomeLoadState {
      const errString = typeof next.snapshotError === 'string' && next.snapshotError.trim() !== ''
        ? next.snapshotError.trim()
        : null
      const priorData = previous.kind === 'ready' ? previous.data : previous.staleData
      const resolvedData = next.snapshot ?? priorData
      if (errString !== null) {
        return { kind: 'error', error: errString, staleData: resolvedData }
      }
      if (next.snapshot !== null && next.snapshot !== undefined) {
        return { kind: 'ready', data: next.snapshot }
      }
      if (previous.kind === 'error') {
        return { kind: 'error', error: previous.error, staleData: previous.staleData }
      }
      if (resolvedData !== null && resolvedData !== undefined) {
        return { kind: 'ready', data: resolvedData }
      }
      if (next.snapshotError !== null && typeof next.snapshotError === 'object') {
        return { kind: 'ready', data: next.snapshotError }
      }
      return { kind: 'ready', data: null }
    }

    function makeHomeComponent(ctx: HomeHostContext) {
      return function Home({ t, useSessions, useWorkspaces }: {
        readonly t: TranslatorFn
        readonly useSessions?: Parameters<typeof fusion.listDealsSessionsWithMeta>[0]
        readonly useWorkspaces?: Parameters<typeof fusion.listDealsSessionsWithMeta>[1]
      }) {
        const [state, setState] = useState<HomeLoadState>(() => {
          const initial = fusionStore.getSnapshot()
          if (initial.snapshot) return { kind: 'ready', data: initial.snapshot }
          if (initial.snapshotError && typeof initial.snapshotError === 'object') {
            return { kind: 'ready', data: initial.snapshotError }
          }
          return { kind: 'loading', staleData: null }
        })
        const [draftMode, setDraftMode] = useState('keep' as 'keep' | 'append' | 'replace')
        const [bridgeStatus, setBridgeStatus] = useState<HomeBridgeStatus | null>(null)
        const { dealsSessions, archivedIds } = fusion.listDealsSessionsWithMeta(useSessions, useWorkspaces)
        // The fusion store is the shared snapshot source: a ledger dock refresh
        // updates it, so Home must read the same snapshot instead of only its
        // own local fetch result.
        const fusionSnapshot = fusionStore.getSnapshot()
        const localData = state.kind === 'ready' ? state.data : state.staleData
        const data = fusionSnapshot.snapshot ?? localData
        const emptyCodes = new Set(['DATA_EMPTY', 'DATA_DIR_NOT_FOUND', 'DATA_DIR_NOT_DIRECTORY'])
        const rawErr = fusionSnapshot.snapshotError
        const isNormalColdStartEmpty = !fusionSnapshot.snapshot
          && rawErr !== null
          && typeof rawErr === 'object'
          && typeof rawErr.code === 'string'
          && emptyCodes.has(rawErr.code)
        const storeError = rawErr && !isNormalColdStartEmpty
          ? (typeof rawErr === 'string'
            ? (rawErr.trim() === '' ? null : rawErr.trim())
            : (() => {
              const rawMsg = String(rawErr.message ?? '').trim()
              const rawCode = String(rawErr.code ?? '').trim()
              return rawMsg || rawCode || 'SNAPSHOT_FAILED'
            })())
          : null
        const localError = state.kind === 'error' ? state.error : null
        const error = storeError ?? (fusionSnapshot.snapshot ? null : localError)
        const handleOpenSession = useCallback((sessionId: string) => {
          fusion.openExistingSession(ctx, sessionId)
        }, [])
        const handleLaunchPrompt = useCallback(async (
          prompt: string,
          anchorMeta?: { anchorId?: string; anchorLabel?: string; autoParkedText?: string; autoParkedDraftId?: string; forceNew?: boolean },
        ) => {
          setBridgeStatus(null)
          const archivedSet = new Set<string>(archivedIds)
          const launchAnchorId = anchorMeta?.anchorId
          if (!anchorMeta?.forceNew && launchAnchorId) {
            const matched = dealsSessions
              .filter((s) => !archivedSet.has(String(s.id ?? '')) && sessionMatchesMatterAnchor(
                s.projectionValues?.dealsMatter?.anchorId,
                launchAnchorId,
                data,
              ))
              .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
            if (matched.length > 0) {
              const latest = matched[0]
              const parked = anchorMeta.autoParkedText
                ? fusionStore.parkDraft({
                  anchorId: launchAnchorId,
                  anchorLabel: anchorMeta.anchorLabel || launchAnchorId,
                  text: anchorMeta.autoParkedText,
                })
                : null
              fusionStore.setRouterPrompt({
                anchorId: launchAnchorId,
                anchorLabel: anchorMeta.anchorLabel || launchAnchorId,
                prompt,
                existingSessionId: String(latest.id ?? ''),
                existingTitle: String(latest.displayTitle || latest.title || latest.id || ''),
                existingUpdatedAt: latest.updatedAt,
                existingAsOf: latest.projectionValues?.dealsMatter?.lastAsOf || '',
                existingVerdict: latest.projectionValues?.dealsMatter?.lastVerdict || '',
                ...(matched.length > 1
                  ? {
                    existingSessions: matched.map((s) => ({
                      id: String(s.id ?? ''),
                      title: String(s.displayTitle || s.title || s.id || ''),
                      updatedAt: s.updatedAt,
                      asOf: s.projectionValues?.dealsMatter?.lastAsOf || '',
                      verdict: s.projectionValues?.dealsMatter?.lastVerdict || '',
                    })),
                  }
                  : {}),
                ...(parked ? { autoParkedDraftId: parked.id } : {}),
              })
              return parked ? { status: 'parked' as const, draftId: parked.id } : { status: 'router-open' as const }
            }
          }
          const res = anchorMeta?.forceNew
            ? await fusion.openFreshDealsSession(ctx, data?.workspaceBinding, prompt || undefined)
            : await launchDealsSession({
              workspaces: (ctx.get?.('workspaces') ?? ctx.workspaces) as Parameters<typeof launchDealsSession>[0]['workspaces'],
              uiWorkspace: (ctx.get?.('uiWorkspace') ?? ctx.uiWorkspace) as Parameters<typeof launchDealsSession>[0]['uiWorkspace'],
              binding: data?.workspaceBinding && typeof data.workspaceBinding.dataDir === 'string' && typeof data.workspaceBinding.expectedWorkspaceDir === 'string'
                ? {
                  dataDir: data.workspaceBinding.dataDir,
                  expectedWorkspaceDir: data.workspaceBinding.expectedWorkspaceDir,
                  sharedViaEnv: data.workspaceBinding.sharedViaEnv === true,
                  ...(typeof data.workspaceBinding.autoCreateAllowed === 'boolean' ? { autoCreateAllowed: data.workspaceBinding.autoCreateAllowed } : {}),
                }
                : null,
              prompt: prompt || undefined,
              whenDraftExists: draftMode,
            })
          if (res.ok && anchorMeta?.autoParkedDraftId) {
            fusionStore.removeDraft(anchorMeta.autoParkedDraftId)
          }
          if (!res.ok) setBridgeStatus(res)
          return res
        }, [data, draftMode, dealsSessions, archivedIds])

        const load = useCallback(async (signal?: AbortSignal) => {
          setState((previous: HomeLoadState) => ({
            kind: 'loading',
            staleData: previous.kind === 'ready' ? previous.data : previous.staleData,
          }))
          const epoch = fusionStore.beginSnapshotRequest()
          try {
            const response = await fetch(SNAPSHOT_URL, {
              method: 'GET',
              cache: 'no-store',
              credentials: 'same-origin',
              signal,
            })
            let payload = null
            try {
              payload = await response.json()
            } catch {
              payload = null
            }
            if (!fusionStore.isSnapshotRequestCurrent(epoch)) {
              const latest = fusionStore.getSnapshot()
              if (latest.loadState.status !== 'loading') {
                setState((previous: HomeLoadState) => nextHomeLoadStateFromStore(previous, latest))
              }
              return
            }
            if (!response.ok) {
              throw new Error(payload?.message || `HTTP ${response.status}`)
            }
            if (payload === null || typeof payload !== 'object') {
              throw new Error('INVALID_SNAPSHOT')
            }
            if (payload.ok === false) {
              if (fusionStore.getSnapshot().snapshot) {
                const message = String(payload.message ?? payload.code ?? 'SNAPSHOT_FAILED')
                fusionStore.setRefreshError(message)
                setState((previous: HomeLoadState) => ({
                  kind: 'error',
                  error: message,
                  staleData: previous.kind === 'ready' ? previous.data : previous.staleData,
                }))
              } else {
                fusionStore.setSnapshotError(payload)
                setState({ kind: 'ready', data: payload })
              }
            } else {
              fusionStore.setSnapshotData(payload)
              setState({ kind: 'ready', data: payload })
            }
          } catch (error) {
            if (error && typeof error === 'object' && (error as { readonly name?: unknown }).name === 'AbortError') {
              fusionStore.abortSnapshotRequest(epoch)
              const latest = fusionStore.getSnapshot()
              if (latest.loadState.status !== 'loading') {
                setState((previous: HomeLoadState) => nextHomeLoadStateFromStore(previous, latest))
              }
              return
            }
            if (!fusionStore.isSnapshotRequestCurrent(epoch)) {
              const latest = fusionStore.getSnapshot()
              if (latest.loadState.status !== 'loading') {
                setState((previous: HomeLoadState) => nextHomeLoadStateFromStore(previous, latest))
              }
              return
            }
            const message = error instanceof Error ? error.message : String(error)
            fusionStore.setRefreshError(message)
            setState((previous: HomeLoadState) => ({
              kind: 'error',
              error: message,
              staleData: previous.kind === 'ready' ? previous.data : previous.staleData,
            }))
          }
        }, [])

        useEffect(() => {
          const cur = fusionStore.getSnapshot()
          if (cur.lastLoadedAt > 0 || cur.loadState.status === 'loading' || cur.snapshotError !== null) return undefined
          const controller = new AbortController()
          void load(controller.signal)
          return () => controller.abort()
        }, [load])

        // Re-render when another refresh path (ledger dock forceRefresh) changes
        // the shared snapshot/snapshotError; ignore unrelated store changes.
        useEffect(() => {
          let lastSnapshot = fusionStore.getSnapshot().snapshot
          let lastError = fusionStore.getSnapshot().snapshotError
          let lastSettledSeq = fusionStore.getSnapshot().snapshotSettledSeq
          const off = fusionStore.subscribe(() => {
            const next = fusionStore.getSnapshot()
            if (next.snapshot === lastSnapshot && next.snapshotError === lastError && next.snapshotSettledSeq === lastSettledSeq) return
            lastSnapshot = next.snapshot
            lastError = next.snapshotError
            lastSettledSeq = next.snapshotSettledSeq
            // A newer store request has settled; update Home state with a fresh
            // object so external forceRefresh (e.g. ledger dock quick-refresh)
            // always re-renders Home, and stale loads cannot leave it loading.
            setState((previous: HomeLoadState) => nextHomeLoadStateFromStore(previous, next))
          })
          const cur = fusionStore.getSnapshot()
          if (cur.loadState.status !== 'loading' && (cur.snapshot !== null || cur.snapshotError !== null)) {
            setState((previous: HomeLoadState) => previous.kind === 'loading' ? nextHomeLoadStateFromStore(previous, cur) : previous)
          }
          return off
        }, [])

        return h(HomeView, {
          data,
          error,
          loading: state.kind === 'loading',
          onRefresh: () => { void load(undefined) },
          onLaunchPrompt: handleLaunchPrompt,
          draftMode,
          onDraftModeChange: setDraftMode,
          bridgeStatus,
          dealsSessions,
          archivedIds,
          onOpenSession: handleOpenSession,
          onOpenConfigHub: (tab: 'sources' | 'lineage' | 'rules' | 'advanced', archetypeId?: string) => connectorStore.openConfigHub(tab, undefined, archetypeId),
          t,
        })
      }
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      fusionStore,
      connectorStore,
      connectorApi: {
        BOSS_BANNED_JARGON,
        WORKFLOW_BOSS_BANNED_JARGON,
        V8_L0_BANNED_JARGON,
        connectorMapping,
        guardPolicy,
      },
      seams: {
        buildLedgerSources,
        buildHeroDecisionCards,
        buildQuickLaunchGroups,
        compactWanLabel,
        computeSandboxPresets,
        computeCostBreakdownBars,
        buildSessionFileAddress,
        formatAmountLabel,
        normalizeQuoteCalcInput,
      },
      fusionActions: {
        openFreshDealsSession: fusion.openFreshDealsSession,
      },
      viewModel: {
        healthNoRisksMessageKey,
        primaryRiskOf,
        evidenceKindKey,
        coverageSegments,
        isoWeekOf,
        rulerLayout,
        launchDealsSession,
        buildQuoteHandoffPrompt,
        buildDealHandoffPrompt,
      },
      components: {
        HomeView,
        DealBoardHome,
        DealBriefDrawer,
        Day0ColdStart,
        EvidenceDrawer,
        DataDrawer,
        OriginalContent,
        OverviewSection,
        RiskSection,
        QuoteSection,
        QuoteSandboxPanel,
        CustomizationStudio,
        RhythmView,
        SmartRouterModal,
      },
      apply(ctx: HomeHostContext) {
        ctx.effect?.(() => {
          ctxRef.current = ctx
          return () => {
            if (ctxRef.current === ctx) ctxRef.current = null
          }
        }, 'deals-butler: ctxRef')
        const Home = makeHomeComponent(ctx)
        if (typeof fetch === 'function') {
          ctx.effect?.(() => {
            const controller = typeof AbortController === 'function' ? new AbortController() : null
            void fusionStore.ensureLoaded(fetch, SNAPSHOT_URL, controller?.signal)
            return () => {
              controller?.abort()
            }
          }, 'deals-butler: initial snapshot load')
        }
        ctx.effect?.(() => ctx.locale?.register?.(NS, { en: flattenLocale(en), zh: flattenLocale(zh) }), 'deals-butler: dictionaries')
        const t = ctx.locale?.bind?.(NS) ?? ((k: string) => k)
        connectorStore.bindContext(ctx)
        connectorStore.bindTranslator(t)
        ctx.effect?.(() => fusionStore.subscribe(() => connectorStore.syncWithShell()), 'deals-butler: connector shell sync')
        ctx.effect?.(() => {
          if (typeof document === 'undefined') return () => {}
          const style = document.createElement('style')
          style.setAttribute('data-deals-butler-shell', '')
          style.textContent = SHELL_CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        }, 'deals-butler: unified stylesheet')
        ctx.effect?.(() => createStandaloneSlotController(fusionStore, () => {
          if (typeof document === 'undefined') return () => {}
          const origIcons = [...document.querySelectorAll('link[rel="icon"]')].map((link) => [link, link.getAttribute('href')] as const)
          for (const [link] of origIcons) link.setAttribute('href', FAVICON_URL)
          const legacyTitle = 'DeepSeek Harness'
          const origTitle = document.title
          let brandTitle = ''
          const replaceTitle = () => {
            const current = document.title
            const nextBrand = t('brandName')
            let next = current
            if (current === legacyTitle || current === brandTitle) next = nextBrand
            else if (current.endsWith(` — ${legacyTitle}`)) {
              next = `${current.slice(0, -legacyTitle.length - 3)} — ${nextBrand}`
            } else if (brandTitle !== '' && current.endsWith(` — ${brandTitle}`)) {
              next = `${current.slice(0, -brandTitle.length - 3)} — ${nextBrand}`
            }
            brandTitle = nextBrand
            if (next !== current) document.title = next
          }
          replaceTitle()
          const offLocale = typeof ctx.locale?.subscribe === 'function' ? ctx.locale.subscribe(replaceTitle) : null
          const titleNode = document.querySelector('title')
          let observer: MutationObserver | null = null
          if (typeof MutationObserver === 'function' && titleNode !== null) {
            observer = new MutationObserver(replaceTitle)
            observer.observe(titleNode, { childList: true, characterData: true, subtree: true })
          }
          return () => {
            offLocale?.()
            observer?.disconnect()
            for (const [link, href] of origIcons) {
              if (href === null) link.removeAttribute('href')
              else link.setAttribute('href', href)
            }
            if (document.title === brandTitle) {
              document.title = origTitle
            } else if (brandTitle !== '' && document.title.endsWith(` — ${brandTitle}`)) {
              document.title = `${document.title.slice(0, -brandTitle.length - 3)} — ${legacyTitle}`
            }
          }
        }), 'deals-butler: standalone document branding')
        ctx.effect?.(() => createStandaloneSlotController(fusionStore, () => {
          let markDispose: (() => void) | null = null
          let nameDispose: (() => void) | null = null
          const dMark = ctx.slots?.inject?.('sidebar.brand.mark', () => {
            markDispose = ctx.slots?.register?.({
              name: 'sidebar.brand.mark',
              priority: -1,
            }, BrandMark) ?? null
            return () => { markDispose?.(); markDispose = null }
          })
          const dName = ctx.slots?.inject?.('sidebar.brand.name', () => {
            nameDispose = ctx.slots?.register?.({
              name: 'sidebar.brand.name',
              priority: -1,
              locale: NS,
            }, BrandName) ?? null
            return () => { nameDispose?.(); nameDispose = null }
          })
          return () => {
            markDispose?.(); markDispose = null
            nameDispose?.(); nameDispose = null
            if (typeof dMark === 'function') dMark()
            if (typeof dName === 'function') dName()
          }
        }), 'deals-butler: standalone sidebar brand')
        ctx.slots?.inject?.('main', () => ctx.slots?.register?.({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, Home))
        ctx.slots?.inject?.('sidebar.panellist', () => ctx.slots?.register?.({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          label: () => t('sidebarLabel'),
          locale: NS,
        }, function DealsPanelListIcon({ size = 16 }: { readonly size?: number }) {
          return h(Icon, { name: 'book', size })
        }))
        registerToolviews(ctx, NS, t)
        fusion.registerSessionActionHoc(ctx, t)
        ctx.effect?.(() => fusion.registerHeroBrandMark(ctx), 'deals-butler: standalone hero brand mark')
        fusion.registerInputPlaceholder(ctx, NS)
        fusion.registerInputDock(ctx, NS, PANEL_ID)
        fusion.registerComposerDock(ctx, NS)
        fusion.registerSessionHeaderAnchor(ctx, NS, PANEL_ID)
        fusion.registerSessionPanelLedger(ctx, NS, PANEL_ID)
        fusion.registerPanellistTrailing(ctx, NS, PANEL_ID)
        fusion.registerSessionRowLeading(ctx, NS)
        fusion.registerSessionRowTrailing(ctx, NS)
        fusion.registerSessionRowHover(ctx, NS)
        cockpitDock.registerFooterLedgerDock(ctx, NS)
        ctx.effect?.(() => cockpitDock.registerDynamicPermissionLock(ctx, NS), 'deals-butler: standalone permission lock')
        ctx.effect?.(() => cockpitDock.registerDynamicSessionDeskView(ctx, NS, t), 'deals-butler: standalone session desk view')
        ctx.effect?.(() => cockpitDock.registerDynamicConfigHubPanel(ctx, NS, t), 'deals-butler: standalone config hub panel')
        ctx.effect?.(() => createMainViewPersistenceController(ctx, fusionStore, PANEL_ID, 'deals-config-hub'), 'deals-butler: standalone main view persistence')
        cockpitDock.registerHeroFrame(ctx)
        cockpitDock.registerComposerControls(ctx, NS)
        cockpitDock.registerCompanionTabs(ctx, NS, t)
        cockpitDock.registerSettingsSection(ctx, NS, t)
        cockpitDock.registerOptionalServices(ctx, t)
        registerDealsActionCard(ctx, NS, React, ui)
        const useOverlayFusion = typeof React.useSyncExternalStore === 'function'
          ? () => React.useSyncExternalStore!(fusionStore.subscribe, fusionStore.getSnapshot, fusionStore.getSnapshot)
          : () => {
            const [s, setS] = useState(() => fusionStore.getSnapshot())
            useEffect(() => {
              const off = fusionStore.subscribe(() => setS(fusionStore.getSnapshot()))
              setS((prev) => { const cur = fusionStore.getSnapshot(); return cur === prev ? prev : cur })
              return off
            }, [])
            return s
          }
        const useOverlayConn = typeof React.useSyncExternalStore === 'function'
          ? () => React.useSyncExternalStore!(connectorStore.subscribe, connectorStore.getSnapshot, connectorStore.getSnapshot)
          : () => {
            const [s, setS] = useState(() => connectorStore.getSnapshot())
            useEffect(() => {
              const off = connectorStore.subscribe(() => setS(connectorStore.getSnapshot()))
              setS((prev) => { const cur = connectorStore.getSnapshot(); return cur === prev ? prev : cur })
              return off
            }, [])
            return s
          }
        ctx.slots?.inject?.('shell.overlay', () => ctx.slots?.register?.({
          name: 'shell.overlay',
          id: 'deals-connector-overlay',
          locale: NS,
        }, function DealsConnectorOverlay(props: { readonly t?: TranslatorFn; readonly useDocumentPortal?: () => ((p: { readonly children?: unknown }) => unknown) }) {
          // Unconditional top-level hooks for Rules of Hooks invariance
          const DocumentPortal = typeof props?.useDocumentPortal === 'function' ? props.useDocumentPortal() : null
          const fusionState = useOverlayFusion()
          const connState = useOverlayConn()
          const prevFocusRef = useRef(null as HTMLElement | null)
          const wasOpenRef = useRef(false)
          useEffect(() => {
            const isOpen = connState.activeView !== 'none'
            if (!isOpen || typeof document === 'undefined') {
              wasOpenRef.current = false
              return undefined
            }
            if (!wasOpenRef.current) {
              wasOpenRef.current = true
              const active = document.activeElement as HTMLElement | null
              if (active && active !== document.body && !active.closest?.('[data-testid="deals-common-intake"], [data-testid="deals-config-bay"]')) {
                prevFocusRef.current = active
              }
            }
            const getDialog = () => document.querySelector('[data-testid="deals-common-intake"], [data-testid="deals-config-bay"]') as DialogContainerLike | null
            const entry = {
              id: 'deals-connector-overlay',
              getContainer: getDialog,
              onEscape: () => connectorStore.closeOverlay(),
              restoreFocusTarget: prevFocusRef.current as DialogFocusableLike | null,
            }
            const handle = registerStackedDialog(entry)
            const focusTimer = typeof setTimeout === 'function'
              ? setTimeout(() => {
                const dialog = getDialog()
                if (!dialog || dialog.contains?.(document.activeElement)) return
                focusInitialInsideDialog(entry)
              }, 0)
              : null
            const onKey = (ev: KeyboardEvent) => {
              handleStackedDialogKeyDown('deals-connector-overlay', ev)
            }
            document.addEventListener('keydown', onKey, true)
            return () => {
              if (focusTimer !== null) clearTimeout(focusTimer)
              document.removeEventListener('keydown', onKey, true)
              const restoreTarget = prevFocusRef.current
              handle.unregister()
              if (connectorStore.getSnapshot().activeView === 'none' && restoreTarget?.isConnected) {
                prevFocusRef.current = null
              }
            }
          }, [connState.activeView])
          if (fusionState.shellMode !== 'standalone' || connState.activeView === 'none') return null
          const translate = typeof props?.t === 'function' ? props.t : t
          const overlayEl = connState.activeView === 'common-intake'
            ? h(ConnectorIntakeView, { t: translate, state: connState, snapshot: fusionState.snapshot })
            : h(ConfigBayView, { t: translate, state: connState, snapshot: fusionState.snapshot })
          return typeof DocumentPortal === 'function' ? h(DocumentPortal, null, overlayEl) : overlayEl
        }))
      },
    }
  },
})
