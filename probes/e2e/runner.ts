#!/usr/bin/env node
/**
 * Painless, replayable E2E runner for the 10 RE-61 Story Charters (`US-V8-01`..`US-V8-10`).
 *
 * Usage:
 *   node probes/e2e/runner.ts --check-charters
 *   node probes/e2e/runner.ts --list
 *   node probes/e2e/runner.ts --scenario US-V8-01 [--inspector] [--keep]
 *   node probes/e2e/runner.ts --scenario all [--inspector]
 *   node probes/e2e/runner.ts --replay runtime/e2e-runs/<run-id>
 *   node probes/e2e/runner.ts --scenario US-V8-01 --url 'http://127.0.0.1:<port>/?token=...'
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { waitFor, waitForFrames } from '../shared/wait-for.ts'
import { BOSS_BANNED_JARGON, V8_L0_BANNED_JARGON } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { formatCompactMoney, formatMoney, friendlyFileTitle } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { REPO_ROOT } from '../shared/runtime-fixture.ts'
import { getCharterById, STORY_CHARTERS, validateCharterRunnerCoverage, validateStoryCharters, type StoryCharter } from './charters.ts'
import { evaluateWonNoContractOracle, freezeFixtureToBundle, materializeFixture, restoreFixtureFromBundle, type FixtureId } from './fixtures.ts'
import {
  cjkTokens,
  evaluateArchetypeDetailCycle,
  evaluatePartialTableOracle,
  evaluatePaymentRowsMatch,
  evaluateProfitBridgeConservation,
  residualCjkTokens,
} from './oracles.ts'
import { E2eRecorder, finalizeValidatedE2eRun, type RunManifest } from './recorder.ts'
import { readSnapshotSources, snapshotJargonLeaks } from './snapshot-read.ts'
import {
  assertReplayFixtureMatch,
  resolveReplayIdentity,
  type PartialTableFixtureId,
  type ReplayIdentity,
} from './replay-identity.ts'
import { createSeededProfile } from './seeder.ts'
import {
  createReusableProfile,
  createSharedWebProfile,
  evaluateContrastOracle,
  evaluateDay0SubmitOracle,
  evaluateStaticLocaleOracle,
  isDay0SessionCreateRequest,
  isDay0SubmitWaitReady,
  openE2eSession,
  startScenarioServer,
  type E2eSession,
  type InspectorSummary,
  type ReusableProfile,
  validateInspectorOracle,
} from './session.ts'

interface DealBoardSnapDeal {
  readonly id: string
  readonly name: string
  readonly displayName: string
  readonly disambiguationTag?: string | null
  readonly customer?: string | null
  readonly owner?: string | null
  readonly missingCondition?: string | null
  readonly stage: string
  readonly amountCents: number | null
  readonly quoteId: string | null
  readonly quoteAmountCents: number | null
  readonly receivedCents: number | null
  readonly missingContractRecord?: boolean
  readonly stageCode?: string
  readonly scheduledOutstandingCents: number | null
  readonly overdueCents: number | null
  readonly unscheduledCents: number | null
  readonly decisionMakerSeen: string
  readonly payments: readonly { readonly dueDate: string; readonly dueCents: number; readonly receivedCents: number; readonly outstandingCents: number; readonly overdueDays: number }[]
  readonly quoteSummary: { readonly floorMarginBps: number; readonly trueMarginBps: number | null } | null
  readonly evidences: readonly { readonly kind: string; readonly file: string; readonly evidenceId?: string; readonly excerpt?: string }[]
}

interface SnapshotPayload {
  readonly ok: boolean
  readonly code?: string
  readonly demo?: boolean
  readonly shellMode?: string
  readonly ledgerSignature?: string
  readonly dealBoard?: {
    readonly deals: readonly DealBoardSnapDeal[]
    readonly cashSummary: {
      readonly receivedCents: number | null
      readonly scheduledOutstandingCents: number | null
      readonly overdueCents: number | null
      readonly unscheduledCents: number | null
      readonly activeContractTotalCents: number | null
      readonly quarterSignedCents: number | null
      readonly priorActiveContractsCents: number | null
      readonly futureSignedContractsCents: number | null
      readonly negotiatingTotalCents: number | null
      readonly exploringTotalCents: number | null
      readonly activeCount: number | null
    }
    readonly cashTimeline: readonly { readonly dueDate: string | null; readonly amountCents: number; readonly kind: string }[]
    readonly calmLead: { readonly runningCount: number; readonly urgentFocus: readonly { readonly dealId: string; readonly label: string }[] }
    readonly tableAvailability: Record<string, boolean>
    readonly l1ContractSourcesRead: number
    readonly unknowns: readonly { readonly item: string; readonly reason: string }[]
  }
  readonly health?: {
    readonly opportunities?: readonly { readonly opportunityId: string; readonly name: string }[]
  }
  readonly remoteCache?: {
    readonly conflicts?: readonly unknown[]
    readonly documents?: readonly unknown[]
  }
  readonly archetypes?: {
    readonly blueprints?: readonly { readonly id: string; readonly thresholds?: Readonly<Record<string, number>> }[]
  }
  readonly workspaceBinding?: Record<string, unknown>
}

interface ScenarioContext {
  readonly session: E2eSession
  readonly charter: StoryCharter
  readonly dataDir: string
  readonly demo: boolean
  readonly shellMode: 'standalone' | 'shared'
  readonly serverUrl: string
  readonly locale: 'zh' | 'en'
}

function makeRunId(scenarioId: string): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `${stamp}-${scenarioId.toLowerCase()}`
}

function formatBoardMoney(cents: number, locale: 'zh' | 'en'): string {
  return formatCompactMoney(cents, '', locale === 'en' ? 'en' : 'zh')
}

/** UI/UX 1.0: left-sidebar 知识地图 / 生意规矩 / 数据助手 opens dedicated panel directly (standalone). */
async function openConfigHubFromSidebar(session: E2eSession, tab: 'sources' | 'rules' | 'advanced' = 'sources'): Promise<void> {
  if (tab === 'rules') {
    await session.click('button[aria-label="生意规矩"], button[aria-label="Deal Rules"]')
    await session.waitForSelector('[data-testid="archetype-hub-view"]')
    return
  }
  if (tab === 'advanced') {
    await session.click('button[aria-label="数据助手"], button[aria-label="Data Assistant"]')
    await session.waitForSelector('[data-testid="deals-config-bay"]')
    return
  }
  await session.click('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')
  await session.waitForSelector('[data-testid="deals-config-hub"]')
}

/** V9 single anchor: the left DSH panel entry 眼前生意/Deals returns from ConfigHub. */
async function returnToDealsPanel(session: E2eSession): Promise<boolean> {
  const clicked = await session.evaluate<boolean>(`(() => {
    const target = [...document.querySelectorAll('button, [role="button"]')]
      .find((el) => /^(眼前生意|Deals)$/.test((el.textContent || '').trim()));
    if (!target) return false;
    target.click();
    return true;
  })()`)
  if (!clicked) return false
  const leftConfigHub = await waitFor(() => session.evaluate<boolean>(`!document.querySelector('[data-testid="deals-config-hub"]')`), {
    timeoutMs: 3000,
    intervalMs: 50,
    label: 'deals panel after sidebar single-anchor return',
  }).then(() => true).catch(() => false)
  return leftConfigHub && await session.evaluate<boolean>(`!document.querySelector('[data-testid="deals-config-hub"]')`)
}

async function runScenarioBody(ctx: ScenarioContext): Promise<void> {
  const { session, charter, dataDir, locale } = ctx
  const id = charter.id

  if (id === 'US-V8-01') {
    const snap = await session.step('open-home', 'Navigate to L0 deal board and fetch snapshot', async () => {
      await session.navigate(session.url)
      const body = await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-deal-board"]')
      const res = await session.fetchSnapshot<SnapshotPayload>()
      const db = res.payload?.dealBoard
      if (res.status !== 200 || !res.payload?.ok || !db) {
        return { oracle: { ok: false, summary: `snapshot status=${res.status} ok=${String(res.payload?.ok)}` } }
      }
      const negSum = db.deals.filter((d) => d.stage === 'negotiating').reduce((acc, d) => acc + (d.amountCents ?? 0), 0)
      const walletText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-cash-wallet"]\')?.textContent ?? ""')
      const expectedNeg = formatBoardMoney(db.cashSummary.negotiatingTotalCents ?? 0, locale)
      const expectedUnsched = formatBoardMoney(db.cashSummary.unscheduledCents ?? 0, locale)
      const leaked = V8_L0_BANNED_JARGON.filter((j) => body.includes(j))
      const overflow = await session.checkOverflow()
      const ok = db.deals.length === 14
        && db.cashSummary.unscheduledCents === 840_000_000
        && negSum === db.cashSummary.negotiatingTotalCents
        && walletText.includes(expectedNeg)
        && walletText.includes(expectedUnsched)
        && leaked.length === 0
        && !overflow.overflow
      return {
        value: res.payload,
        screenshotName: '01-l0-light.png',
        oracle: {
          ok,
          summary: `deals=${db.deals.length}, unsched=${db.cashSummary.unscheduledCents}, negSum=${negSum}/${db.cashSummary.negotiatingTotalCents}, jargon=[${leaked.join(',')}], overflow=${overflow.overflow}`,
        },
      }
    })

    await session.step('timeline-kanban-search', 'Expand cash timeline, toggle Kanban, filter & expand Past', async () => {
      await session.click('[data-testid="v8-cash-timeline-toggle"]')
      await session.waitForSelector('[data-testid="v8-cash-timeline-panel"]')
      const tlText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-cash-timeline-panel"]\')?.textContent ?? ""')
      const crossQuarter = (snap?.dealBoard?.cashTimeline ?? []).find((item) => item.dueDate === '2027-01-15')
      const expectedCrossAmt = crossQuarter ? formatBoardMoney(crossQuarter.amountCents, locale) : ''
      const hasCrossQuarter = Boolean(expectedCrossAmt) && tlText.includes('2027-01-15') && tlText.includes(expectedCrossAmt)
      await session.screenshot('02-l0-timeline.png')
      await session.click('[data-testid="v8-view-kanban"]')
      await session.waitForSelector('[data-testid="v8-kanban-grid"]')
      const cols = await session.evaluate<number>('document.querySelectorAll(".dbt-v8-kanban-col").length')
      const kbOverflow = await session.checkOverflow()
      await session.screenshot('03-l0-kanban.png')
      await session.click('[data-testid="v8-view-list"]')
      await session.waitForSelector('[data-testid="v8-past-toggle"]')
      await session.click('[data-testid="v8-past-toggle"]')
      await session.waitForText(['HJ-2025-03', '工程'], 5000)
      const pastCount = await session.evaluate<number>('document.querySelectorAll(\'[data-group="past"] .dbt-v8-deal-card\').length')
      await session.click('[data-testid="v8-past-toggle"]')
      await session.fillInput('[data-testid="v8-search-input"]', 'HJ-2025-03')
      await waitForFrames(session.evaluate, 3)
      const searchPastCount = await session.evaluate<number>('document.querySelectorAll(\'[data-group="past"] .dbt-v8-deal-card\').length')
      await session.fillInput('[data-testid="v8-search-input"]', '')
      const ok = hasCrossQuarter && cols === 4 && !kbOverflow.overflow && pastCount >= 1 && searchPastCount >= 1
      return {
        oracle: {
          ok,
          summary: `2027-01-15=${hasCrossQuarter}, kanbanCols=${cols}, kbOverflow=${kbOverflow.overflow}, past=${pastCount}, searchPast=${searchPastCount}`,
        },
      }
    })

    await session.step('dark-mode-contrast', 'Audit light and dark WCAG contrast on V8 cards including the warn amount', async () => {
      await session.setColorScheme('light')
      const lightItems = await session.auditContrast([
        '.dbt-v8-urgent-meta',
        '.dbt-v8-card-name',
        '.dbt-v8-card-summary',
        '.dbt-v8-w-label',
        '.dbt-v8-w-val',
        '.dbt-v8-calm-text',
        '.dbt-v8-arch-pill',
      ])
      const lightShot = await session.screenshot('04-l0-light.png')
      await session.setColorScheme('dark')
      const bodyBg = await session.evaluate<string>('getComputedStyle(document.body).backgroundColor')
      const items = await session.auditContrast([
        '.dbt-v8-urgent-meta',
        '.dbt-v8-card-name',
        '.dbt-v8-card-summary',
        '.dbt-v8-w-label',
        '.dbt-v8-w-val',
        '.dbt-v8-calm-text',
        '.dbt-v8-arch-pill',
      ])
      const darkShot = await session.screenshot('04-l0-dark.png')
      await session.setColorScheme('light')
      const contrastSelectors = [
        '.dbt-v8-urgent-meta',
        '.dbt-v8-card-name',
        '.dbt-v8-card-summary',
        '.dbt-v8-w-label',
        '.dbt-v8-w-val',
        '.dbt-v8-calm-text',
        '.dbt-v8-arch-pill',
      ]
      const missingSelectors = contrastSelectors.filter((sel) =>
        !lightItems.some((item) => item.selector === sel) || !items.some((item) => item.selector === sel),
      )
      const contrastOracle = evaluateContrastOracle({ lightItems, darkItems: items, missingSelectors })
      return {
        oracle: {
          ok: contrastOracle.ok,
          summary: `${contrastOracle.summary}, bodyBg=${bodyBg}, lightShot=${lightShot}, darkShot=${darkShot}`,
        },
      }
    })

    await session.step('en-locale-check', 'Check the statically pinned locale rendering on calm lead & cards', async () => {
      const db = snap?.dealBoard
      const cjkInEnData = (db?.calmLead.urgentFocus ?? []).filter((f) => /[\u4e00-\u9fff]/.test(f.label)).map((f) => f.label)
      const lang = await session.evaluate<string>('document.documentElement.lang || ""')
      const boardText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-board"]\')?.textContent ?? ""')
      const hardcodedDisambig = boardText.includes('新中标增补') || boardText.includes('签约）')
      const localeOracle = evaluateStaticLocaleOracle({ locale, lang, boardText, hardcodedDisambig })
      return {
        screenshotName: locale === 'en' ? '05-l0-en.png' : '05-l0-zh.png',
        oracle: {
          ok: localeOracle.ok,
          summary: `${localeOracle.summary}, urgentFocusWithCjk=${cjkInEnData.length}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-02') {
    let filterFlipErr: Error | null = null
    try {
      await session.step('open-deal-and-filter-flip', 'Filter deals to negotiating only, open OPP-1101, and flip via ArrowRight', async () => {
        await session.navigate(session.url)
        await session.waitForReady()
        await session.waitForSelector('[data-testid="v8-deal-board"]')
        // Filter to negotiating stage only using the filter pill
        await session.evaluate(`(() => {
          const pills = [...document.querySelectorAll('.dbt-v8-pill')];
          const neg = pills.find((el) => /在谈|Negotiating/.test(el.textContent || ''));
          neg?.click();
          return Boolean(neg);
        })()`)
        await session.click('[data-testid="v8-deal-card-OPP-1101"]')
        await session.waitForSelector('[data-testid="v8-deal-drawer"]')
        const visibleIds = await session.evaluate<string[]>(`[...document.querySelectorAll('[data-open-deal]')].map((el) => el.getAttribute('data-open-deal'))`)
        const seenFlips: string[] = []
        for (let i = 0; i < 8; i += 1) {
          await session.pressKey('ArrowRight')
          const title = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-drawer"] .dbt-v8-drawer-title\')?.textContent ?? ""')
          seenFlips.push(title)
          const nextDisabled = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-drawer-next"]\')?.disabled)')
          if (nextDisabled) break
        }
        await session.click('[data-testid="v8-deal-drawer-close"]')
        await session.click('[data-testid="v8-deal-card-OPP-1101"]')
        await session.waitForSelector('[data-testid="v8-deal-drawer"]')
        const flippedPastCount = seenFlips.length
        const leakedOutOfFilter = flippedPastCount > visibleIds.length
        return {
          screenshotName: '01-l1-drawer.png',
          oracle: {
            ok: !leakedOutOfFilter,
            summary: `visibleFiltered=${visibleIds.length}, flippedSteps=${flippedPastCount}, leakedOutOfFilter=${leakedOutOfFilter} (${seenFlips.slice(0, 6).join(' -> ')})`,
          },
        }
      })
    } catch (error) {
      filterFlipErr = error instanceof Error ? error : new Error(String(error))
      await session.click('[data-testid="v8-deal-drawer-close"]').catch(() => {})
      await session.click('[data-testid="v8-deal-card-OPP-1101"]').catch(() => {})
      const recoveryDrawerReady = await session.waitForSelector('[data-testid="v8-deal-drawer"]').catch(() => false)
      if (!recoveryDrawerReady) {
        console.warn('US-V8-02 recovery: OPP-1101 drawer did not reopen before inline-ask step')
      }
    }

    let inlineAskErr: Error | null = null
    try {
      await session.step('inline-ask-prefill-sandbox', 'Run inline preset asks (cut person-days & better terms) and Apply to Sandbox', async () => {
        // Test 1: Cut person-days by 1/6 (1200 -> 1000) -> Apply to Sandbox
        const cutClicked = await session.evaluate<boolean>(`(() => {
          const chips = [...document.querySelectorAll('[data-testid="v8-inline-ask"] .dbt-chip-btn')];
          const target = chips.find((c) => /人天|1\\/6|cut/i.test(c.textContent || ''));
          if (!target) return false;
          target.click();
          return true;
        })()`)
        if (!cutClicked) throw new Error('Inline quick-ask cut-days chip not found')
        await session.waitForSelector('.dbt-v8-reply-item button.dbt-text-btn')
        await session.click('.dbt-v8-reply-item button.dbt-text-btn')
        await session.waitForSelector('[data-testid="quote-sandbox"]')
        const pdVal = await session.evaluate<string>(`document.querySelector('[data-sandbox-field="personDays"]')?.value ?? 'MISSING'`)

        // Test 2: Better terms (advancePct=35, fundingDays=90)
        const termsClicked = await session.evaluate<boolean>(`(() => {
          const chips = [...document.querySelectorAll('[data-testid="v8-inline-ask"] .dbt-chip-btn')];
          const target = chips.find((c) => /首付|35%|better terms/i.test(c.textContent || ''));
          if (!target) return false;
          target.click();
          return true;
        })()`)
        if (!termsClicked) throw new Error('Inline quick-ask better-terms chip not found')
        await session.evaluate<boolean>(`(() => {
          const btns = [...document.querySelectorAll('.dbt-v8-reply-item button.dbt-text-btn')];
          btns.at(-1)?.click();
          return btns.length >= 2;
        })()`)
        await waitFor(() => session.evaluate<boolean>(`Boolean(document.querySelector('[data-sandbox-field="advancePct"]'))`), { timeoutMs: 3000, intervalMs: 50, label: 'sandbox advancePct' })
        const advVal = await session.evaluate<string>(`document.querySelector('[data-sandbox-field="advancePct"]')?.value ?? 'MISSING'`)
        const daysVal = await session.evaluate<string>(`document.querySelector('[data-sandbox-field="fundingDays"]')?.value ?? 'MISSING'`)
        return {
          screenshotName: '02-prefill-sandbox.png',
          oracle: {
            ok: pdVal === '1000' && advVal === '35' && daysVal === '90',
            summary: `prefilled personDays=${pdVal} (expect 1000), advancePct=${advVal} (expect 35), fundingDays=${daysVal} (expect 90)`,
          },
        }
      })
    } catch (error) {
      inlineAskErr = error instanceof Error ? error : new Error(String(error))
    }

    await session.step('evidence-inline-view-and-escape-stack', 'Open evidence original inline in the single drawer, hit-test it, press Esc twice', async () => {
      await session.click('[data-testid="v8-open-evidence-btn"]')
      await session.waitForSelector('[data-testid="v8-drawer-original-view"]')
      await session.waitForText(['评标结果预计下周出'], 10_000)
      const hit = await session.hitTest('[data-testid="v8-drawer-original-view"]', 80)
      const singleLayer = await session.evaluate<boolean>('!document.querySelector(".dbt-workbench-dock, .dbt-drawer")')
      await session.screenshot('03-evidence-on-top.png')
      // Escape #1 returns from the inline original view to the same DealBriefDrawer (no second drawer).
      await session.pressKey('Escape')
      await waitFor(() => session.evaluate<boolean>('!document.querySelector(\'[data-testid="v8-drawer-original-view"]\')'), { timeoutMs: 3000, intervalMs: 50, label: 'inline original closed' })
      await waitFor(() => session.evaluate<boolean>('document.activeElement?.id === "dbt-v8-ev-trigger-OPP-1101"'), { timeoutMs: 3000, intervalMs: 50, label: 'focus return to inline trigger' })
      const afterEsc1 = await session.evaluate<{ readonly originalOpen: boolean; readonly drawerOpen: boolean; readonly activeId: string; readonly triggerFocused: boolean }>(`(() => ({
        originalOpen: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
        drawerOpen: Boolean(document.querySelector('[data-testid="v8-deal-drawer"]')),
        activeId: document.activeElement?.id ?? '',
        triggerFocused: document.activeElement?.id === 'dbt-v8-ev-trigger-OPP-1101',
      }))()`)
      // Escape #2 closes the single DealBriefDrawer.
      await session.pressKey('Escape')
      await waitForFrames(session.evaluate, 3)
      const drawerOpenAfterEsc2 = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-deal-drawer"]\'))')
      const activeIdAfterClose = await session.evaluate<string>('document.activeElement?.id ?? ""')
      return {
        oracle: {
          ok: hit.ok && singleLayer && !afterEsc1.originalOpen && afterEsc1.drawerOpen && afterEsc1.triggerFocused && !drawerOpenAfterEsc2,
          summary: `hitTest=${hit.ok}(z=${hit.targetZ}), singleLayer=${singleLayer}, afterEsc1=(original:${afterEsc1.originalOpen},drawer:${afterEsc1.drawerOpen},focus:${afterEsc1.activeId}), afterEsc2=(drawer:${drawerOpenAfterEsc2},focus:${activeIdAfterClose})`,
        },
      }
    })
    await session.step('first-escape-closes-drawer', 'Fresh load → open drawer → a single Escape closes the drawer (focus tooltip must not eat it)', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-deal-card-OPP-1101"]')
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      await session.pressKey('Escape')
      const closed = await waitFor(() => session.evaluate<boolean>('!document.querySelector(\'[data-testid="v8-deal-drawer"]\')'), { timeoutMs: 2500, intervalMs: 50, label: 'drawer closed by the first Escape' }).then(() => true).catch(() => false)
      return {
        oracle: {
          ok: closed,
          summary: `drawerOpenAfterFirstEscape=${!closed}`,
        },
      }
    })
    await session.step('offline-cache-pref-persists-reload', 'Data Assistant offline cache mode survives reload and the hub heading flips to offline copy', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-deal-board"]')
      await session.click('button[aria-label="数据助手"], button[aria-label="Data Assistant"]')
      await session.waitForSelector('[data-testid="deals-config-bay"]')
      const toggled = await session.evaluate<boolean>(`(() => { const el = document.querySelector('[data-testid="intake-offline-toggle"]'); if (!el) return false; if (!el.checked) el.click(); return true })()`)
      await waitFor(() => session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="intake-offline-toggle"]\')?.checked)'), { timeoutMs: 2000, intervalMs: 50, label: 'offline toggle checked' })
      const headingOffline = await session.evaluate<string>('document.querySelector(\'[data-testid="assistant-active-hub"]\')?.innerText ?? ""')
      await session.reload()
      for (let i = 0; i < 40; i += 1) {
        if (await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="deals-config-bay"]\') || document.querySelector(\'[data-testid="v8-deal-board"]\'))')) break
        await waitForFrames(session.evaluate, 2)
      }
      if (!(await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="deals-config-bay"]\'))'))) {
        await session.click('button[aria-label="数据助手"], button[aria-label="Data Assistant"]')
        await session.waitForSelector('[data-testid="deals-config-bay"]')
      }
      const stillChecked = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="intake-offline-toggle"]\')?.checked)')
      return {
        oracle: {
          ok: toggled && headingOffline.includes('离线镜像') && stillChecked,
          summary: `toggled=${toggled}, headingOffline=${headingOffline.includes('离线镜像')}, stillCheckedAfterReload=${stillChecked}`,
        },
      }
    })
    const combinedErrs = [filterFlipErr?.message, inlineAskErr?.message].filter(Boolean)
    if (combinedErrs.length > 0) throw new Error(combinedErrs.join(' | '))
    return
  }

  if (id === 'US-V8-03') {
    await session.step('formal-sandbox-dirty-and-unsolvable', 'Test OPP-1101 sandbox -50 dirty input and 58yr warranty unsolvable', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.click('[data-testid="v8-toggle-sandbox-btn"]')
      await session.waitForSelector('[data-testid="quote-sandbox"]')
      await session.fillInput('[data-sandbox-field="personDays"]', '-50')
      const dirtyInfo = await session.evaluate<{ readonly hasInvalid: boolean; readonly bridgeDisabled: boolean }>(`({
        hasInvalid: Boolean(document.querySelector('.dbt-sandbox-banner.invalid, [aria-invalid="true"]')),
        bridgeDisabled: Boolean(document.querySelector('[data-testid="session-bridge-btn"]')?.disabled),
      })`)
      await session.fillInput('[data-sandbox-field="personDays"]', '1200')
      await session.fillInput('[data-sandbox-field="warrantyYears"]', '58')
      const unsolvableReady = await session.waitForSelector('[data-testid="unsolvable-notice"]', 4000).catch(() => false)
      const noticeText = await session.evaluate<string>('document.querySelector(\'[data-testid="unsolvable-notice"]\')?.textContent ?? ""')
      const sandboxText = await session.evaluate<string>('document.querySelector(\'[data-testid="quote-sandbox"]\')?.textContent ?? ""')
      const hasNan = /\bNaN\b|\bInfinity\b/.test(sandboxText)
      const hasUnsolvable = unsolvableReady && /无有限报价解|No finite quote price/i.test(noticeText) && !hasNan
      await session.fillInput('[data-sandbox-field="warrantyYears"]', '3')
      return {
        screenshotName: '01-formal-sandbox.png',
        oracle: {
          ok: dirtyInfo.hasInvalid && dirtyInfo.bridgeDisabled && hasUnsolvable,
          summary: `dirtyInvalid=${dirtyInfo.hasInvalid}, bridgeDisabled=${dirtyInfo.bridgeDisabled}, unsolvableNotice=${unsolvableReady}, hasNan=${hasNan}, notice="${noticeText.slice(0, 60)}"`,
        },
      }
    })

    await session.step('rough-sandbox-and-flip-isolation', 'Open OPP-1102 rough sandbox directly via flip and verify no L0 pollution', async () => {
      const snapBefore = await session.fetchSnapshot<SnapshotPayload>()
      const beforeOpp2 = snapBefore.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1102')
      await session.click('[data-testid="v8-drawer-next"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      const drawerTitle = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-drawer"] .dbt-v8-drawer-title\')?.textContent ?? ""')
      const hasRoughBtn = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-toggle-sandbox-btn"]\'))')
      if (!hasRoughBtn) {
        return {
          screenshotName: '02-rough-sandbox.png',
          oracle: {
            ok: false,
            summary: `flippedTo=${drawerTitle}, v8-toggle-sandbox-btn missing on OPP-1102`,
          },
        }
      }
      await session.click('[data-testid="v8-toggle-sandbox-btn"]')
      await session.waitForSelector('[data-testid="quote-sandbox"]')
      const sandboxText = await session.evaluate<string>('document.querySelector(\'[data-testid="quote-sandbox"]\')?.textContent ?? ""')
      const mentionsEstimate = /估算|假设|estimate|assum/i.test(sandboxText)
      const snapAfter = await session.fetchSnapshot<SnapshotPayload>()
      const afterOpp2 = snapAfter.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1102')
      return {
        screenshotName: '02-rough-sandbox.png',
        oracle: {
          ok: hasRoughBtn && mentionsEstimate && beforeOpp2?.quoteId === null && afterOpp2?.quoteId === null && afterOpp2?.quoteSummary === null,
          summary: `flippedTo=${drawerTitle}, hasRoughBtn=${hasRoughBtn}, mentionsEstimate=${mentionsEstimate}, opp2QuoteIdAfter=${String(afterOpp2?.quoteId)}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-04') {
    const sigBefore = await session.step('check-qualify-and-reload', 'Check OPP-1103 qualify boxes, reload, verify persistence', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      await session.click('[data-testid="v8-deal-card-OPP-1103"]')
      await session.click('[data-testid="v8-toggle-qualify-btn"]')
      await session.waitForSelector('[data-testid="v8-qualify-list"]')
      await session.evaluate(`(() => {
        const boxes = [...document.querySelectorAll('[data-testid="v8-qualify-list"] input[type="checkbox"]')];
        if (boxes[0] && !boxes[0].checked) boxes[0].click();
        if (boxes[1] && !boxes[1].checked) boxes[1].click();
        return boxes.length;
      })()`)
      await session.click('[data-testid="v8-deal-drawer-close"]')
      const dotsBefore = await session.evaluate<number>('document.querySelectorAll(\'[data-testid="v8-deal-card-OPP-1103"] .dbt-v8-qual-dot.is-done\').length')
      await session.reload()
      await session.waitForSelector('[data-testid="v8-deal-card-OPP-1103"]')
      const dotsAfter = await session.evaluate<number>('document.querySelectorAll(\'[data-testid="v8-deal-card-OPP-1103"] .dbt-v8-qual-dot.is-done\').length')
      return {
        value: snap.payload?.ledgerSignature ?? '',
        screenshotName: '01-qualify-persisted.png',
        oracle: {
          ok: dotsBefore === 2 && dotsAfter === 2,
          summary: `dotsBeforeReload=${dotsBefore}, dotsAfterReload=${dotsAfter}`,
        },
      }
    })

    await session.step('ledger-signature-isolation', 'Mutate temp CSV to change ledgerSignature and confirm qualify reset', async () => {
      const oppFile = join(dataDir, '销售', '商机表.csv')
      const original = readFileSync(oppFile, 'utf8')
      writeFileSync(oppFile, original.replace('海川新材智能工厂', '海川新材智能工厂-改'), 'utf8')
      await session.reload()
      await session.waitForSelector('[data-testid="v8-deal-card-OPP-1103"]')
      const snapAfter = await session.fetchSnapshot<SnapshotPayload>()
      const dotsAfterChange = await session.evaluate<number>('document.querySelectorAll(\'[data-testid="v8-deal-card-OPP-1103"] .dbt-v8-qual-dot.is-done\').length')
      const sigChanged = snapAfter.payload?.ledgerSignature !== sigBefore
      const oppAfter = snapAfter.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1103')
      return {
        screenshotName: '02-qualify-isolated.png',
        oracle: {
          ok: sigChanged && dotsAfterChange === 0 && oppAfter?.decisionMakerSeen === '未知',
          summary: `sigChanged=${sigChanged}, dotsAfterLedgerChange=${dotsAfterChange}, backendDm=${String(oppAfter?.decisionMakerSeen)}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-05') {
    await session.step('timeline-to-contract-and-l1-doc', 'Open HT-2026-047 via timeline, inspect collections table and L1 contract doc', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const db = snap.payload?.dealBoard
      const body = await session.evaluate<string>('document.body?.innerText ?? ""')
      const noDemoTag = !body.includes('演示数据') && !body.includes('Demo data')
      await session.click('[data-testid="v8-cash-timeline-toggle"]')
      await session.waitForSelector('[data-testid="v8-cash-timeline-panel"]')
      const hasRecon = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="ar-recon-card"]\'))')
      const clicked047 = await session.evaluate<boolean>(`(() => {
        const btns = [...document.querySelectorAll('[data-testid="v8-cash-timeline-panel"] button')];
        const hit = btns.find((b) => (b.textContent || '').includes('宁海') && (b.textContent || '').includes('超期'));
        if (!hit) return false;
        hit.click();
        return true;
      })()`)
      if (!clicked047) throw new Error('Could not click HT-2026-047 overdue timeline button')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      await session.click('[data-testid="v8-toggle-collections-btn"]')
      await session.waitForSelector('[data-testid="v8-collections-detail"]')
      const payDom = await session.evaluate<{ readonly dueDateText: string; readonly dueText: string; readonly receivedText: string; readonly outstandingText: string }[]>(`(() => {
        return [...document.querySelectorAll('[data-testid="v8-collections-detail"] tbody tr')].map((tr) => {
          const cells = [...tr.querySelectorAll('td')].map((td) => (td.textContent || '').trim());
          return {
            dueDateText: cells[0] || '',
            dueText: cells[1] || '',
            receivedText: cells[2] || '',
            outstandingText: cells[3] || '',
          };
        });
      })()`)
      const deal047 = db?.deals.find((d) => d.id === 'HT-2026-047')
      const payMatch = evaluatePaymentRowsMatch(payDom, deal047?.payments ?? [], formatMoney)
      const l1Ev = deal047?.evidences.find((e) => e.kind === 'document' && e.file.includes('HT-2026-047'))
      let evStatus = 0
      if (l1Ev?.evidenceId) {
        const evRes = await session.fetchEvidence(l1Ev.evidenceId)
        evStatus = evRes.status
      }
      await session.click('[data-testid="v8-open-evidence-btn"]')
      const originalReady = await session.waitForSelector('[data-testid="v8-drawer-original-view"]').catch(() => false)
      const originalLoaded = originalReady && await waitFor(() => session.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-drawer-original-view"] .dbt-original, [data-testid="v8-drawer-original-view"] .dbt-original-error'))`), { timeoutMs: 5000, intervalMs: 100, label: 'L1 original content' }).catch(() => false)
      const highlighted = originalLoaded && await session.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-drawer-original-view"] mark'))`)
      return {
        screenshotName: '01-collections-ht047.png',
        oracle: {
          ok: noDemoTag && hasRecon && payMatch.ok && (db?.l1ContractSourcesRead ?? 0) >= 1 && evStatus === 200 && originalReady && originalLoaded && highlighted,
          summary: `noDemo=${noDemoTag}, hasRecon=${hasRecon}, ${payMatch.summary}, l1Read=${String(db?.l1ContractSourcesRead)}, l1EvId=${String(l1Ev?.evidenceId)}, evStatus=${evStatus}, originalReady=${originalReady}, originalLoaded=${originalLoaded}, highlighted=${highlighted}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-06') {
    await session.step('studio-jump-drawer-cleanup-and-csrf', 'Jump from L1 drawer to Studio, check drawer state on return & CSRF 403', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      await session.click('[data-testid="v8-open-archetype-studio-btn"]')
      await session.waitForSelector('[data-testid="deals-config-hub"]')
      await session.screenshot('01-studio-after-jump.png')
      // V10 deep-link origin: entering from a deal drawer renders the contextual return strip/button;
      // direct left-sidebar entry omits it. Returning via left-sidebar 眼前生意 / Deals clears the drawer.
      const returnButtonPresent = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="config-hub-return-btn"]\'))')
      const returnedHome = await returnToDealsPanel(session)
      const staleDrawerOpen = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-deal-drawer"]\'))')
      // Verify owner-only POST without CSRF intent header returns 403 (negative control)
      const clearAllow = session.allowExpectedHttpError((url, status) => url.includes('/deals-butler/archetype-override') && status === 403)
      let csrfStatus = 0
      try {
        csrfStatus = await session.evaluate<number>(`(async () => {
          const r = await fetch('/deals-butler/archetype-override', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ archetypeId: 'fixed-delivery', thresholds: { floorMarginBps: 1500 } }),
          });
          return r.status;
        })()`)
      } finally {
        clearAllow()
      }
      return {
        screenshotName: '02-after-return.png',
        oracle: {
          ok: returnButtonPresent && returnedHome && !staleDrawerOpen && csrfStatus === 403,
          summary: `returnButtonPresent=${returnButtonPresent}, returnedViaSidebar=${returnedHome}, staleDrawerAfterStudioReturn=${staleDrawerOpen}, csrfMissingIntentStatus=${csrfStatus}`,
        },
      }
    })
    await session.step('studio-save-1500-and-restore', 'Save 01-fixed-delivery floorMarginBps=1500, verify 15% on the front-end, then restore default', async () => {
      await openConfigHubFromSidebar(session, 'rules')
      await session.click('[data-testid="archetype-card-fixed-delivery"]')
      const customizeReady = await session.waitForSelector('[data-testid="studio-subtab-customize"]').catch(() => false)
      if (customizeReady) await session.click('[data-testid="studio-subtab-customize"]')
      const inputReady = await session.waitForSelector('[data-testid="arch-input-fixed-delivery-floorMarginBps"]').catch(() => false)
      if (inputReady) await session.fillInput('[data-testid="arch-input-fixed-delivery-floorMarginBps"]', '15')
      const enteredFloor = await session.evaluate<string>('document.querySelector(\'[data-testid="arch-input-fixed-delivery-floorMarginBps"]\')?.value ?? ""')
      await session.click('[data-testid="studio-save-btn"]')
      const savedBanner = await session.waitForSelector('[data-testid="studio-persist-banner"]', 8000).catch(() => false)
      const snapSaved = await session.fetchSnapshot<SnapshotPayload>()
      const savedFloor = snapSaved.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1101')?.quoteSummary?.floorMarginBps ?? null
      const returnedHome = await returnToDealsPanel(session)
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      await session.click('[data-testid="v8-toggle-sandbox-btn"]')
      const sandboxReady = await session.waitForSelector('[data-testid="quote-sandbox"]').catch(() => false)
      const sandboxText = sandboxReady
        ? await session.evaluate<string>('document.querySelector(\'[data-testid="quote-sandbox"]\')?.innerText ?? ""')
        : ''
      await openConfigHubFromSidebar(session, 'rules')
      await session.click('[data-testid="archetype-card-fixed-delivery"]')
      // Remounting the studio resets the subtab to flow; reset lives on customize.
      const restoreCustomizeReady = await session.waitForSelector('[data-testid="studio-subtab-customize"]').catch(() => false)
      if (restoreCustomizeReady) await session.click('[data-testid="studio-subtab-customize"]')
      const restorePanelReady = restoreCustomizeReady
        && await session.waitForSelector('[data-testid="studio-customize-panel"]').catch(() => false)
      const resetReady = restorePanelReady
        && await session.waitForSelector('[data-testid="studio-reset-btn"]').catch(() => false)
      if (resetReady) await session.click('[data-testid="studio-reset-btn"]')
      const resetBanner = await session.waitForSelector('[data-testid="studio-persist-banner"]', 8000).catch(() => false)
      const snapReset = await session.fetchSnapshot<SnapshotPayload>()
      const resetFloor = snapReset.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1101')?.quoteSummary?.floorMarginBps ?? null
      return {
        screenshotName: '03-floor-1500-and-restore.png',
        oracle: {
          ok: customizeReady && inputReady && enteredFloor === '15' && savedBanner && savedFloor === 1500
            && returnedHome && sandboxReady && sandboxText.includes('15.00%')
            && restoreCustomizeReady && restorePanelReady && resetReady && resetBanner && resetFloor === 1200,
          summary: `entered=${enteredFloor}, savedFloor=${String(savedFloor)}, sandbox15=${sandboxText.includes('15.00%')}, resetFloor=${String(resetFloor)}, savedBanner=${savedBanner}, restoreCustomizeReady=${restoreCustomizeReady}, restorePanelReady=${restorePanelReady}, resetReady=${resetReady}, resetBanner=${resetBanner}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-07') {
    await session.step('day0-coldstart', 'Verify Day 0 zero-table cold start card & starters', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-day0-coldstart"]')
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const starterCount = await session.evaluate<number>('document.querySelectorAll(".dbt-v8-day0-starter").length')
      return {
        screenshotName: '01-day0-empty.png',
        oracle: {
          ok: snap.payload?.ok === false && snap.payload?.code === 'DATA_EMPTY' && starterCount === 3,
          summary: `code=${String(snap.payload?.code)}, starters=${starterCount}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-08') {
    await session.step('adversarial-accounting-invariants', 'Probe adversarial fixture for conservation, orphan/won-nocontract, and symlink decoy', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const db = snap.payload?.dealBoard
      if (!snap.payload?.ok || !db) {
        return { oracle: { ok: false, summary: `snapshot failed: ${JSON.stringify(snap.payload)}` } }
      }
      const c = db.cashSummary
      const futureCents = c.futureSignedContractsCents
      const contractConserved = c.activeContractTotalCents !== null
        && c.quarterSignedCents !== null
        && c.priorActiveContractsCents !== null
        && futureCents !== null
        && c.activeContractTotalCents === (c.quarterSignedCents + c.priorActiveContractsCents + futureCents)
      const wonNoContract = db.deals.find((d) => d.id === 'OPP-WON-NOCONTRACT')
      const wonNoContractOracle = evaluateWonNoContractOracle(wonNoContract)
      const dupIds = db.deals.map((d) => d.id).filter((x, i, arr) => arr.indexOf(x) !== i)
      const hasSecretLeak = JSON.stringify(snap.payload).includes('TOP_SECRET_OUTSIDE_SYMLINK_DECOY')
      const body = await session.evaluate<string>('document.body?.innerText ?? ""')
      const hasNan = /\bNaN\b|\bInfinity\b/.test(body)
      const overContract = db.deals.find((d) => d.id === 'HT-OVER-01')
      const overPaidReported = db.unknowns.some((u) => u.reason.includes('超过应回款') || u.reason.includes('超付') || u.reason.includes('大于'))
      const ok = contractConserved && overPaidReported && dupIds.length === 0 && !hasSecretLeak && !hasNan
        && wonNoContractOracle.ok
      return {
        screenshotName: '01-adversarial-board.png',
        oracle: {
          ok,
          summary: `contractConserved=${contractConserved}(total=${c.activeContractTotalCents},q=${c.quarterSignedCents},prior=${c.priorActiveContractsCents},future=${futureCents}), overRec=${overContract?.receivedCents}/amt=${overContract?.amountCents}, overPaidUnknown=${overPaidReported}, wonNoContract=${wonNoContractOracle.summary}, wonNoContractRec=${String(wonNoContract?.receivedCents)}, dupIds=[${dupIds.join(',')}], secretLeak=${hasSecretLeak}, nan=${hasNan}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-09') {
    await session.step('amount-refresh-offline-swr-and-open-drawer-delete', 'Mutate OPP-1101 amount, refresh drawer/home, then offline SWR and delete the open deal', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      const snapBefore = await session.fetchSnapshot<SnapshotPayload>()
      const beforeDeal = snapBefore.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1101')
      const amountBefore = beforeDeal?.amountCents ?? null
      const sigBefore = snapBefore.payload?.ledgerSignature ?? ''
      const negotiatingBefore = snapBefore.payload?.dealBoard?.cashSummary.negotiatingTotalCents ?? null
      const walletBefore = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-cash-wallet"]\')?.innerText ?? ""')
      const oppFile = join(dataDir, '销售', '商机表.csv')
      const originalCsv = readFileSync(oppFile, 'utf8')
      const mutatedCsv = originalCsv.split('\n').map((line) => {
        if (!line.startsWith('OPP-1101,')) return line
        const cols = line.split(',')
        const current = Number(cols[4])
        cols[4] = String(Number.isFinite(current) ? current + 1_000_000 : 13_000_000)
        return cols.join(',')
      }).join('\n')
      writeFileSync(oppFile, mutatedCsv, 'utf8')
      await session.click('.dbt-refresh')
      const amountUpdated = await waitFor(async () => {
        const snap = await session.fetchSnapshot<SnapshotPayload>()
        const deal = snap.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1101')
        return typeof deal?.amountCents === 'number' && deal.amountCents !== amountBefore ? snap : false
      }, { timeoutMs: 8000, intervalMs: 150, label: 'OPP-1101 amount refresh' }).catch(() => null)
      const snapAfterAmount = amountUpdated || await session.fetchSnapshot<SnapshotPayload>()
      const afterDeal = snapAfterAmount.payload?.dealBoard?.deals.find((d) => d.id === 'OPP-1101')
      const amountAfter = afterDeal?.amountCents ?? null
      const sigAfter = snapAfterAmount.payload?.ledgerSignature ?? ''
      const expectedAmt = typeof amountAfter === 'number' ? formatCompactMoney(amountAfter, '暂未接入', 'zh') : ''
      const negotiatingAfter = snapAfterAmount.payload?.dealBoard?.cashSummary.negotiatingTotalCents ?? null
      const expectedWalletAmt = typeof negotiatingAfter === 'number' ? formatCompactMoney(negotiatingAfter, '暂未接入', 'zh') : ''
      const amountVisible = expectedAmt !== '' && await waitFor(() => session.evaluate<boolean>(`(() => {
        const drawer = document.querySelector('[data-testid="v8-deal-drawer"]')?.innerText ?? '';
        const card = document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.innerText ?? '';
        const wallet = document.querySelector('[data-testid="v8-cash-wallet"]')?.innerText ?? '';
        return drawer.includes(${JSON.stringify(expectedAmt)}) && card.includes(${JSON.stringify(expectedAmt)}) && wallet.includes(${JSON.stringify(expectedWalletAmt)});
      })()`), { timeoutMs: 5000, intervalMs: 100, label: 'drawer/card/wallet show refreshed amounts' }).catch(() => false)
      const drawerText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-drawer"]\')?.innerText ?? ""')
      const cardText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-card-OPP-1101"]\')?.innerText ?? ""')
      const walletText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-cash-wallet"]\')?.innerText ?? ""')
      const drawerStillOpen = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-deal-drawer"]\'))')
      const amountOracleOk = typeof amountBefore === 'number'
        && typeof amountAfter === 'number'
        && amountAfter !== amountBefore
        && sigAfter !== '' && sigAfter !== sigBefore
        && drawerStillOpen
        && expectedAmt !== ''
        && amountVisible
        && drawerText.includes(expectedAmt)
        && cardText.includes(expectedAmt)
        && typeof negotiatingBefore === 'number'
        && typeof negotiatingAfter === 'number'
        && negotiatingAfter !== negotiatingBefore
        && expectedWalletAmt !== ''
        && walletText.includes(expectedWalletAmt)
        && walletText !== walletBefore
      // Offline refresh must preserve existing board & drawer
      await session.setOffline(true)
      await session.click('.dbt-refresh')
      await waitFor(() => session.evaluate<boolean>(`Boolean(document.querySelector('.dbt-stale-banner, .dbt-stale, [data-testid="v8-stale-banner"]')) || /失败|离线|未能刷新|stale|offline/i.test(document.body?.innerText ?? '')`), { timeoutMs: 5000, intervalMs: 100, label: 'offline stale banner' })
      const offlineState = await session.evaluate<{ readonly staleBanner: boolean; readonly hasBoard: boolean }>(`({
        staleBanner: Boolean(document.querySelector('.dbt-stale')),
        hasBoard: Boolean(document.querySelector('[data-testid="v8-deal-board"]')),
      })`)
      await session.setOffline(false)
      // Delete OPP-1101 on disk while drawer is open and refresh
      const lines = readFileSync(oppFile, 'utf8').split('\n').filter((line) => !line.startsWith('OPP-1101,'))
      writeFileSync(oppFile, lines.join('\n'), 'utf8')
      await session.click('.dbt-refresh')
      await waitFor(() => session.evaluate<boolean>(`!document.querySelector('[data-testid="v8-deal-drawer"]')`), { timeoutMs: 5000, intervalMs: 100, label: 'drawer closed after delete' })
      const drawerAfterDelete = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-deal-drawer"]\'))')
      const snapAfter = await session.fetchSnapshot<SnapshotPayload>()
      const opp1101Gone = !(snapAfter.payload?.dealBoard?.deals ?? []).some((d) => d.id === 'OPP-1101')
      return {
        screenshotName: '01-after-delete.png',
        oracle: {
          ok: amountOracleOk && offlineState.hasBoard && offlineState.staleBanner && opp1101Gone && !drawerAfterDelete,
          summary: `amountBefore=${String(amountBefore)}, amountAfter=${String(amountAfter)}, sigChanged=${sigAfter !== sigBefore}, amountVisible=${amountVisible}, drawerHasNewAmt=${drawerText.includes(expectedAmt)}, cardHasNewAmt=${cardText.includes(expectedAmt)}, walletUpdated=${walletText !== walletBefore}, negotiatingBefore=${String(negotiatingBefore)}, negotiatingAfter=${String(negotiatingAfter)}, expectedAmt=${expectedAmt}, expectedWalletAmt=${expectedWalletAmt}, offlineHasBoard=${offlineState.hasBoard}, offlineStale=${offlineState.staleBanner}, opp1101Gone=${opp1101Gone}, drawerAfterDelete=${drawerAfterDelete}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-10') {
    await session.step('mobile-390-overflow-sweep', 'Sweep 390x844 viewport across L0, Kanban, Timeline, L1 drawer, Sandbox, Collections', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.setViewport(390, 844, true)
      const l0 = await session.checkOverflow()
      await session.click('[data-testid="v8-cash-timeline-toggle"]')
      await session.waitForSelector('[data-testid="v8-cash-timeline-panel"]')
      const tl = await session.checkOverflow()
      await session.click('[data-testid="v8-view-kanban"]')
      await session.waitForSelector('[data-testid="v8-kanban-grid"]')
      const kb = await session.checkOverflow()
      await session.click('[data-testid="v8-view-list"]')
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      const drawer = await session.checkOverflow()
      await session.click('[data-testid="v8-toggle-sandbox-btn"]')
      await session.waitForSelector('[data-testid="quote-sandbox"]')
      const sandbox = await session.checkOverflow()
      await session.screenshot('01-mobile-sandbox.png')
      await session.click('[data-testid="v8-deal-drawer-close"]')
      await session.click('[data-testid="v8-deal-card-HT-2026-047"]')
      await session.click('[data-testid="v8-toggle-collections-btn"]')
      await session.waitForSelector('[data-testid="v8-collections-detail"]')
      const collections = await session.checkOverflow()
      await session.screenshot('02-mobile-collections.png')
      await session.setViewport(1440, 960, false)
      const anyOverflow = l0.overflow || tl.overflow || kb.overflow || drawer.overflow || sandbox.overflow || collections.overflow
      return {
        oracle: {
          ok: !anyOverflow,
          summary: `l0=${l0.scrollWidth}/${l0.clientWidth}, tl=${tl.scrollWidth}/${tl.clientWidth}, kb=${kb.scrollWidth}/${kb.clientWidth}, drawer=${drawer.scrollWidth}/${drawer.clientWidth}, sandbox=${sandbox.scrollWidth}/${sandbox.clientWidth}, collections=${collections.scrollWidth}/${collections.clientWidth}`,
        },
      }
    })

    await session.step('drawer-modal-focus-trap', 'Verify Tab from last & Shift+Tab from first stay trapped inside aria-modal DealBriefDrawer', async () => {
      await session.click('[data-testid="v8-deal-drawer-close"]').catch(() => {})
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      const focusBoundaries = await session.evaluate<{ readonly count: number; readonly initialInside: boolean }>(`(() => {
        const d = document.querySelector('[data-testid="v8-deal-drawer"]');
        if (!d) return { count: 0, initialInside: false };
        const items = [...d.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
        return { count: items.length, initialInside: Boolean(document.activeElement && d.contains(document.activeElement)) };
      })()`)
      // Focus LAST focusable element inside drawer and press Tab
      await session.evaluate(`(() => {
        const d = document.querySelector('[data-testid="v8-deal-drawer"]');
        const items = [...d.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
        items.at(-1)?.focus();
      })()`)
      await session.pressKey('Tab')
      const afterLastTab = await session.evaluate<{ readonly inside: boolean; readonly tag: string }>(`(() => {
        const d = document.querySelector('[data-testid="v8-deal-drawer"]');
        const a = document.activeElement;
        return { inside: Boolean(d && a && d.contains(a)), tag: a ? (a.tagName + '#' + a.id + '.' + (a.getAttribute('data-testid') || a.className || '')) : 'null' };
      })()`)
      // Focus FIRST focusable element inside drawer and press Shift+Tab
      await session.evaluate(`(() => {
        const d = document.querySelector('[data-testid="v8-deal-drawer"]');
        const items = [...d.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
        items[0]?.focus();
      })()`)
      await session.pressKey('Tab', { shift: true })
      const afterFirstShiftTab = await session.evaluate<{ readonly inside: boolean; readonly tag: string }>(`(() => {
        const d = document.querySelector('[data-testid="v8-deal-drawer"]');
        const a = document.activeElement;
        return { inside: Boolean(d && a && d.contains(a)), tag: a ? (a.tagName + '#' + a.id + '.' + (a.getAttribute('data-testid') || a.className || '')) : 'null' };
      })()`)
      return {
        oracle: {
          ok: focusBoundaries.initialInside && afterLastTab.inside && afterFirstShiftTab.inside,
          summary: `initialInside=${focusBoundaries.initialInside}, focusables=${focusBoundaries.count}, tabAfterLast=(inside:${afterLastTab.inside}, target:${afterLastTab.tag.slice(0, 48)}), shiftTabBeforeFirst=(inside:${afterFirstShiftTab.inside}, target:${afterFirstShiftTab.tag.slice(0, 48)})`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-11') {
    await session.step('en-l0-sweep', 'Verify native DSH EN locale on L0 home, timeline, and kanban', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-deal-board"]')
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const deals = snap.payload?.dealBoard?.deals ?? []
      const dataValues = deals.flatMap((deal) => [
        deal.name,
        deal.displayName,
        deal.disambiguationTag,
        deal.customer,
        deal.owner,
        deal.missingCondition,
      ])
      const lang = await session.evaluate<string>('document.documentElement.lang || ""')
      const boardText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-board"]\')?.innerText ?? ""')
      const isEn = /Negotiating|Scheduled to collect|Active \/ waiting on cash|Deals at a glance/i.test(boardText)
      const cjkCount = cjkTokens(boardText).length
      const residualCjk = residualCjkTokens(boardText, dataValues)
      const hardcodedDisambig = boardText.includes('新中标增补') || boardText.includes('签约）')
      await session.click('[data-testid="v8-cash-timeline-toggle"]')
      await session.waitForSelector('[data-testid="v8-cash-timeline-panel"]')
      await session.click('[data-testid="v8-view-kanban"]')
      await session.waitForSelector('[data-testid="v8-kanban-grid"]')
      await session.click('[data-testid="v8-view-list"]')
      return {
        screenshotName: '01-en-l0.png',
        oracle: {
          ok: lang.toLowerCase().startsWith('en') && isEn && !hardcodedDisambig && residualCjk.length === 0,
          summary: `lang=${lang}, isEn=${isEn}, hardcodedDisambig=${hardcodedDisambig}, boardCjkTokens=${cjkCount}, residualCjkCount=${residualCjk.length}, residualCjkSample=[${residualCjk.slice(0, 6).join('|')}]`,
        },
      }
    })

    await session.step('en-drawer-and-sandbox', 'Audit EN drawer, quick-ask chips, and sandbox copy for CJK leakage', async () => {
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      await session.click('[data-testid="v8-toggle-sandbox-btn"]')
      await session.waitForSelector('[data-testid="quote-sandbox"]')
      const drawerText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-drawer"]\')?.innerText ?? ""')
      const hasEnChrome = /Margin|Sandbox|Close|Evidence|Negotiation/i.test(drawerText)
      const leakedLabels = ['未见决策人', '范围未锁', '已签约', '底牌'].filter((s) => drawerText.includes(s))
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const drawerDeals = snap.payload?.dealBoard?.deals ?? []
      const drawerDataValues = drawerDeals.flatMap((deal) => [
        deal.name,
        deal.displayName,
        deal.disambiguationTag,
        deal.customer,
        deal.owner,
        deal.missingCondition,
        ...(deal.evidences ?? []).flatMap((ev) => [
          ev.file,
          ev.excerpt,
          ...String(ev.file ?? '').split(/[\\/；;=，,\s]+/),
          ...String(ev.excerpt ?? '').split(/[；;=，,\s]+/),
        ]),
      ])
      const residualCjk = residualCjkTokens(drawerText, drawerDataValues)
      await session.screenshot('02-en-drawer.png')
      await session.click('[data-testid="v8-deal-drawer-close"]')
      const otherRiskDeals = drawerDeals.filter((deal) => {
        if (deal.id === 'OPP-1101') return false
        const risks = (deal as { readonly risks?: readonly { readonly state?: string }[] }).risks
        return Array.isArray(risks) && risks.some((risk) => risk?.state === '已发现')
      })
      const otherResiduals: string[] = []
      for (const other of otherRiskDeals) {
        await session.click(`[data-testid="v8-deal-card-${other.id}"]`)
        await session.waitForSelector('[data-testid="v8-deal-drawer"]')
        const otherText = await session.evaluate<string>('document.querySelector(\'[data-testid="v8-deal-drawer"]\')?.innerText ?? ""')
        otherResiduals.push(...residualCjkTokens(otherText, drawerDataValues))
        await session.click('[data-testid="v8-deal-drawer-close"]')
      }
      return {
        oracle: {
          ok: hasEnChrome && leakedLabels.length === 0 && residualCjk.length === 0 && otherResiduals.length === 0,
          summary: `hasEnChrome=${hasEnChrome}, leakedLabels=[${leakedLabels.join(',')}], residualCjkCount=${residualCjk.length}, residualCjkSample=[${residualCjk.slice(0, 6).join('|')}], otherRiskDrawers=${otherRiskDeals.length}, otherResidualCjkCount=${otherResiduals.length}, otherResidualSample=[${otherResiduals.slice(0, 6).join('|')}]`,
        },
      }
    })

    await session.step('en-studio-and-configbay', 'Sweep V11 Scheme A dedicated sidebar panels (Ledger, Rules, Connections) in real EN locale', async () => {
      await openConfigHubFromSidebar(session, 'sources')
      await waitForFrames(session.evaluate, 3)
      const intakeText = await session.evaluate<string>('document.querySelector(\'[data-testid="deals-common-intake"]\')?.innerText ?? ""')
      const hubChromeText = await session.evaluate<string>(`(() => {
        const header = document.querySelector('[data-testid="studio-mode-topbar"]')?.innerText ?? '';
        const lineageHeading = document.querySelector('[data-testid="hub-sources-lineage"] .dbt-hub-section-title')?.innerText ?? '';
        return [header, lineageHeading].filter(Boolean).join('\\n');
      })()`)
      await session.evaluate(`(() => { const d = document.querySelector('[data-testid="hub-sources-lineage"]'); if (d && !d.open) d.open = true; })()`)
      await waitForFrames(session.evaluate, 2)
      const lineageText = await session.evaluate<string>('document.querySelector(\'[data-testid="lineage-card-view"]\')?.innerText ?? ""')
      const snapForLineage = await session.fetchSnapshot<{
        readonly overview?: { readonly sources?: unknown; readonly unknowns?: readonly { readonly item?: string; readonly reason?: string; readonly needed?: string }[] }
        readonly health?: { readonly sources?: unknown; readonly unknowns?: readonly { readonly item?: string; readonly reason?: string; readonly needed?: string }[] }
        readonly quotes?: { readonly sources?: unknown; readonly unknowns?: readonly { readonly item?: string; readonly reason?: string; readonly needed?: string }[] }
        readonly dealBoard?: { readonly unknowns?: readonly { readonly item?: string; readonly reason?: string; readonly needed?: string }[] }
        readonly rulesSource?: { readonly file?: string }
      }>()
      const rawSnap = snapForLineage.payload
      const lineageSourceRows = [
        ...readSnapshotSources(rawSnap?.overview).read,
        ...readSnapshotSources(rawSnap?.health).read,
        ...readSnapshotSources(rawSnap?.quotes).read,
      ]
      const lineageDataValues = lineageSourceRows.flatMap((s) => [
        s.file,
        s.sheet,
        ...(s.kind === 'document' && typeof s.file === 'string' ? [friendlyFileTitle(s.file, s.kind, true)] : []),
      ])
        .concat(
          rawSnap?.rulesSource?.file ?? '',
          ...(rawSnap?.overview?.unknowns ?? []).flatMap((u) => [u.item, u.reason, u.needed]),
          ...(rawSnap?.health?.unknowns ?? []).flatMap((u) => [u.item, u.reason, u.needed]),
          ...(rawSnap?.quotes?.unknowns ?? []).flatMap((u) => [u.item, u.reason, u.needed]),
          ...(rawSnap?.dealBoard?.unknowns ?? []).flatMap((u) => [u.item, u.reason, u.needed]),
        )
      const intakeCjkAll = intakeText.match(/[\u4e00-\u9fff]+/g) ?? []
      const hubChromeCjkAll = hubChromeText.match(/[\u4e00-\u9fff]+/g) ?? []
      const lineageResidualCjk = residualCjkTokens(lineageText, lineageDataValues)
      const enGlyphs = await session.evaluate<Array<{ readonly text: string; readonly clientWidth: number; readonly scrollWidth: number }>>(
        `[...document.querySelectorAll('[data-testid="deals-row-glyph"]')].map((el) => ({ text: el.textContent ?? '', clientWidth: el.clientWidth, scrollWidth: el.scrollWidth }))`,
      )
      const enGlyphsFit = enGlyphs.length === 0 || enGlyphs.every((g) => g.scrollWidth <= g.clientWidth)
      await openConfigHubFromSidebar(session, 'rules')
      await session.waitForSelector('[data-testid="archetype-hub-view"]')
      const studioText = await session.evaluate<string>('document.querySelector(\'[data-testid="archetype-hub-view"]\')?.innerText ?? ""')
      await session.screenshot('03-en-studio.png')
      await openConfigHubFromSidebar(session, 'advanced')
      await session.waitForSelector('[data-testid="deals-config-bay"]')
      const bayText = await session.evaluate<string>('document.querySelector(\'[data-testid="deals-config-bay"]\')?.innerText ?? ""')
      await session.screenshot('04-en-configbay.png')
      const studioCjkAll = studioText.match(/[\u4e00-\u9fff]+/g) ?? []
      const bayCjkAll = bayText.match(/[\u4e00-\u9fff]+/g) ?? []
      const studioCjk = studioCjkAll.slice(0, 6)
      const bayCjk = bayCjkAll.slice(0, 6)
      return {
        oracle: {
          ok: hubChromeText.length > 10 && intakeText.length > 20 && lineageText.length > 20 && studioText.length > 50 && bayText.length > 50 && hubChromeCjkAll.length === 0 && intakeCjkAll.length === 0 && lineageResidualCjk.length === 0 && studioCjkAll.length === 0 && bayCjkAll.length === 0 && enGlyphsFit,
          summary: `chromeLen=${hubChromeText.length}, intakeCjkCount=${intakeCjkAll.length}, chromeCjkCount=${hubChromeCjkAll.length}, lineageResidualCjkCount=${lineageResidualCjk.length}, lineageResidualSample=[${lineageResidualCjk.slice(0, 6).join('|')}], studioLen=${studioText.length}, bayLen=${bayText.length}, studioCjkCount=${studioCjkAll.length}, bayCjkCount=${bayCjkAll.length}, studioCjkSample=[${studioCjk.join('|')}], bayCjkSample=[${bayCjk.join('|')}], enGlyphs=${enGlyphs.map((g) => `${g.text}:${g.scrollWidth}/${g.clientWidth}`).join(',')}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-12') {
    await session.step('studio-7-archetypes-and-moq', 'Open ConfigHub Rules, cycle all 7 archetypes, and check 05 MOQ sweep', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await openConfigHubFromSidebar(session, 'rules')
      const ids = ['fixed-delivery', 'trade-epc', 'recurring-saas', 'time-material', 'milestone-mfg', 'composite', 'general-fallback']
      const visits: { readonly id: string; readonly clicked: boolean; readonly detailReady: boolean; readonly detailText: string }[] = []
      let moqVisible = false
      for (const aid of ids) {
        const clicked = await session.evaluate<boolean>(`(() => {
          const el = document.querySelector('[data-testid="archetype-card-${aid}"]');
          if (!el) return false;
          el.click();
          return true;
        })()`)
        const detailReady = clicked && await session.waitForSelector(`[data-testid="archetype-detail-panel"][data-archetype-id="${aid}"]`, 5000).catch(() => false)
        const detailText = detailReady
          ? await session.evaluate<string>(`document.querySelector('[data-testid="archetype-detail-panel"][data-archetype-id="${aid}"]')?.innerText ?? ""`)
          : ''
        visits.push({ id: aid, clicked, detailReady, detailText })
        if (detailReady && aid === 'milestone-mfg') {
          moqVisible = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="studio-moq-sweep"]\'))')
        }
      }
      const cycle = evaluateArchetypeDetailCycle(visits, ids)
      return {
        screenshotName: '01-studio-7-archetypes.png',
        oracle: {
          ok: cycle.ok && moqVisible,
          summary: `${cycle.summary}, moqSweepVisible=${moqVisible}`,
        },
      }
    })

    let sliderErr: Error | null = null
    try {
      await session.step('studio-slider-and-mobile-dark', 'Audit trade-epc slider max range, dark mode contrast, and 390px overflow', async () => {
        await session.click('[data-testid="archetype-card-trade-epc"]')
        await session.waitForSelector('[data-testid="studio-subtab-customize"]')
        await session.click('[data-testid="studio-subtab-customize"]')
        await session.waitForSelector('[data-testid="studio-customize-panel"]')
        const sliderMeta = await session.evaluate<{ readonly max: string; readonly value: string; readonly step: string }>(`(() => {
          const s = document.querySelector('[data-testid="studio-slider-trade-epc-peakCashCapCents"]');
          return { max: s?.getAttribute('max') ?? '', value: s?.value ?? '', step: s?.getAttribute('step') ?? '' };
        })()`)
        await session.setColorScheme('dark')
        const studioSelectors = ['.dbt-arch-hub h3', '.dbt-hub-title', '.dbt-q-label', '.dbt-studio-subtab']
        const contrast = await session.auditContrast(studioSelectors)
        const missingSelectors = studioSelectors.filter((sel) => !contrast.some((item) => item.selector === sel))
        const contrastOracle = evaluateContrastOracle({ lightItems: [], darkItems: contrast, requireLight: false, missingSelectors })
        const lowContrast = contrast.filter((c) => c.ratio < 4.5)
        await session.screenshot('02-studio-dark.png')
        await session.setColorScheme('light')
        await session.setViewport(390, 844, true)
        const mobileOverflow = await session.checkOverflow()
        await session.screenshot('03-studio-mobile.png')
        await session.setViewport(1440, 960, false)
        const maxNum = Number(sliderMeta.max || '0')
        const sliderSane = maxNum > 0 && maxNum < 10_000_000_000_000
        return {
          oracle: {
            ok: sliderSane && !mobileOverflow.overflow && contrastOracle.ok,
            summary: `peakCashCapCentsSlider(max=${sliderMeta.max},val=${sliderMeta.value},step=${sliderMeta.step},sane=${sliderSane}), mobileOverflow=${mobileOverflow.scrollWidth}/${mobileOverflow.clientWidth}, ${contrastOracle.summary}, darkLowContrast=${lowContrast.length}${lowContrast.length > 0 ? `, lowContrastItems=${JSON.stringify(lowContrast.slice(0, 4))}` : ''}`,
          },
        }
      })
    } catch (error) {
      sliderErr = error instanceof Error ? error : new Error(String(error))
      await session.setColorScheme('light').catch(() => {})
      await session.setViewport(1440, 960, false).catch(() => {})
    }

    await session.step('studio-save-default-over-rules-json', 'Save 01 floorMarginBps=12% (1200) over 规则.json (1500) and verify reload persistence', async () => {
      await session.click('[data-testid="archetype-card-fixed-delivery"]')
      await session.waitForSelector('[data-testid="studio-subtab-customize"]')
      await session.click('[data-testid="studio-subtab-customize"]')
      await session.waitForSelector('[data-testid="arch-input-fixed-delivery-floorMarginBps"]')
      await session.fillInput('[data-testid="arch-input-fixed-delivery-floorMarginBps"]', '12')
      const enteredFloor = await session.evaluate<string>('document.querySelector(\'[data-testid="arch-input-fixed-delivery-floorMarginBps"]\')?.value ?? ""')
      await session.click('[data-testid="studio-save-btn"]')
      const bannerReady = await session.waitForSelector('[data-testid="studio-persist-banner"]', 8000).catch(() => false)
      const bannerText = await session.evaluate<string>('document.querySelector(\'[data-testid="studio-persist-banner"]\')?.innerText ?? ""')
      const snapAfter = await session.fetchSnapshot<SnapshotPayload>()
      const fixedBp = snapAfter.payload?.archetypes?.blueprints?.find((b) => b.id === 'fixed-delivery')
      const persistedFloor = fixedBp?.thresholds?.floorMarginBps ?? null
      return {
        screenshotName: '04-studio-rules-revert.png',
        oracle: {
          ok: enteredFloor === '12' && bannerReady && persistedFloor === 1200,
          summary: `entered="${enteredFloor}" (expect 12%), bannerReady=${bannerReady}, savedBps=1200, snapshotFloorAfterReload=${String(persistedFloor)} (expect 1200, 规则.json=1500), banner="${bannerText.slice(0, 60)}"`,
        },
      }
    })
    if (sliderErr) throw sliderErr
    return
  }

  if (id === 'US-V8-13') {
    await session.step('seed-quote-and-audit-turns', 'Seed deals session with quote_turn + audit_turn via /e2e-seed', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const sig = snap.payload?.ledgerSignature ?? '0000000000000000'
      const asOf = '2026-12-20'
      // Open a deals session from the deal-board quick-ask bar. The DSH sidebar
      // 「新会话」 button can create a backend session without leaving the hero
      // home, so seed would pass while later desk steps fail.
      await returnToDealsPanel(session)
      const quickAskReady = await session.waitForSelector('[data-testid="deals-home-quick-ask"] input', 8000).catch(() => false)
      if (!quickAskReady) {
        return { oracle: { ok: false, summary: 'deals home quick-ask input not found' } }
      }
      const listSessions = async () => session.evaluate<{ readonly id: string; readonly proj?: { readonly agentPreset?: string } }[]>(`(async () => {
        const r = await fetch('/e2e-seed?mode=list', { cache: 'no-store' });
        return r.ok ? await r.json() : [];
      })()`)
      const beforeIds = new Set((await listSessions()).map((row) => row.id))
      await session.fillInput('[data-testid="deals-home-quick-ask"] input', '复核江北机场报价')
      await waitForFrames(session.evaluate, 2)
      await session.click('[data-testid="deals-home-quick-ask"] button')
      const sessions = await waitFor(async () => {
        const rows = await listSessions()
        return rows.some((row) => !beforeIds.has(row.id)) ? rows : false
      }, { timeoutMs: 8000, intervalMs: 150, label: 'quick-ask opened a new deals session' }).catch(() => [])
      const target = sessions.find((row) => !beforeIds.has(row.id))
      if (!target) {
        return { oracle: { ok: false, summary: `quick-ask did not open a new session (before=${beforeIds.size}, after=${sessions.length})` } }
      }
      const qRes = await session.evaluate<{ readonly ok?: boolean }>(`(async () => {
        const r = await fetch('/e2e-seed?mode=quote_turn&sessionId=' + encodeURIComponent(${JSON.stringify(target.id)}) + '&sig=' + encodeURIComponent(${JSON.stringify(sig)}) + '&asOf=${asOf}', { cache: 'no-store' });
        return await r.json();
      })()`)
      let quoteAnchorId = ''
      await waitFor(async () => {
        const rows = await session.evaluate<{
          readonly id: string
          readonly proj?: {
            readonly dealsMatter?: { readonly anchorId?: string }
          }
        }[]>(`(async () => {
          const r = await fetch('/e2e-seed?mode=list', { cache: 'no-store' });
          return r.ok ? await r.json() : [];
        })()`)
        const seeded = rows.find((s) => s.id === target.id)
        quoteAnchorId = seeded?.proj?.dealsMatter?.anchorId ?? ''
        return quoteAnchorId === 'BJ-2026-1201'
      }, { timeoutMs: 8000, intervalMs: 200, label: 'quote_turn dealsMatter anchor' })
      const aRes = await session.evaluate<{ readonly ok?: boolean }>(`(async () => {
        const r = await fetch('/e2e-seed?mode=audit_turn&sessionId=' + encodeURIComponent(${JSON.stringify(target.id)}) + '&sig=' + encodeURIComponent(${JSON.stringify(sig)}) + '&asOf=${asOf}', { cache: 'no-store' });
        return await r.json();
      })()`)
      let matterAnchorId = ''
      let auditCount = 0
      await waitFor(async () => {
        const rows = await session.evaluate<{
          readonly id: string
          readonly proj?: {
            readonly dealsMatter?: { readonly anchorId?: string }
            readonly dealsAudit?: { readonly entries?: readonly unknown[] }
          }
        }[]>(`(async () => {
          const r = await fetch('/e2e-seed?mode=list', { cache: 'no-store' });
          return r.ok ? await r.json() : [];
        })()`)
        const seeded = rows.find((s) => s.id === target.id)
        matterAnchorId = seeded?.proj?.dealsMatter?.anchorId ?? ''
        auditCount = seeded?.proj?.dealsAudit?.entries?.length ?? 0
        // BUG-536: quote then workflow-audit with dealId folds matter to the opportunity.
        return matterAnchorId === 'OPP-1101' && auditCount >= 1
      }, { timeoutMs: 8000, intervalMs: 200, label: 'audit_turn dealsMatter and dealsAudit' })
      const ht041 = (snap.payload?.dealBoard?.deals ?? []).find((d) => d.id === 'HT-2026-041')
      const overdueHt041 = (ht041?.payments ?? []).filter(
        (p) => p.overdueDays > 0 && p.outstandingCents > 0,
      )
      const seededConversationVisible = async () => session.evaluate<boolean>(`(() => {
        const text = document.body?.innerText ?? '';
        const hasDeskTab = /(^|\\n)(决策研判|Decision desk)(\\n|$)/.test(text)
          || Boolean(document.querySelector('[data-testid="deals-session-desk"]'));
        const hasSeededTurn = text.includes('复核江北机场报价，客户想压到 850 万');
        return hasDeskTab && hasSeededTurn;
      })()`)
      let sessionViewStillReady = await waitFor(seededConversationVisible, { timeoutMs: 4000, intervalMs: 100, label: 'seeded deals session view' }).catch(() => false)
      if (!sessionViewStillReady) {
        await session.evaluate(`(() => {
          const row = [...document.querySelectorAll('button, [role="button"], a, li')]
            .find((el) => /复核江北机场报价|江北机场智慧运维/.test(el.textContent || ''));
          row?.click();
        })()`)
        sessionViewStillReady = await waitFor(seededConversationVisible, { timeoutMs: 4000, intervalMs: 100, label: 'seeded deals session view after sidebar open' }).catch(() => false)
      }
      await session.screenshot('01-seeded-session.png')
      return {
        value: target.id,
        oracle: {
          ok: Boolean(qRes?.ok && aRes?.ok) && quoteAnchorId === 'BJ-2026-1201' && matterAnchorId === 'OPP-1101' && auditCount >= 1 && overdueHt041.length >= 1 && sessionViewStillReady,
          summary: `sessionId=${target.id}, quoteSeed=${String(qRes?.ok)}, auditSeed=${String(aRes?.ok)}, quoteAnchor=${quoteAnchorId}, matterAnchor=${matterAnchorId}, auditEntries=${auditCount}, ht041OverdueItems=${overdueHt041.length}, sessionViewReady=${sessionViewStillReady}`,
        },
      }
    })

    await session.step('decision-desk-profit-bridge-and-three-paths', 'Open 决策研判 and assert the BigInt profit bridge plus three reach-floor paths', async () => {
      const tabClicked = await session.evaluate<boolean>(`(() => {
        const tab = [...document.querySelectorAll('button, [role="tab"]')]
          .find((el) => /^(决策研判|Decision desk)$/i.test((el.textContent || '').trim()));
        if (!tab) return false;
        tab.click();
        return true;
      })()`)
      if (!tabClicked) return { oracle: { ok: false, summary: 'decision desk view tab not found' } }
      await session.waitForSelector('[data-testid="deals-session-desk"]', 6000)
      // After audit_turn the desk follows OPP-1101; profit bridge is quote-mode only.
      const quoteTabClicked = await session.evaluate<boolean>(`(() => {
        const tab = [...document.querySelectorAll('[data-testid="deals-session-desk"] [role="tab"]')]
          .find((el) => (el.textContent || '').includes('BJ-2026-1201'));
        if (!tab) return false;
        tab.click();
        return true;
      })()`)
      if (!quoteTabClicked) return { oracle: { ok: false, summary: 'seeded quote BJ-2026-1201 desk tab not found' } }
      await session.waitForSelector('[data-testid="desk-profit-bridge"]', 6000)
      await session.waitForSelector('[data-testid="desk-three-paths"]', 6000)
      const desk = await session.evaluate<{
        readonly bridgeRows: readonly { readonly label: string; readonly amountText: string }[]
        readonly bridgeText: string
        readonly pathCount: number
        readonly reachCount: number
        readonly belowCount: number
        readonly pathTexts: readonly string[]
      }>(`(() => {
        const bridge = document.querySelector('[data-testid="desk-profit-bridge"]');
        const paths = [...document.querySelectorAll('[data-testid="desk-three-paths"] .dbt-path-card')];
        const rows = bridge ? [...bridge.querySelectorAll('.dbt-bridge-row')].map((row) => ({
          label: (row.querySelector('span')?.textContent || '').trim(),
          amountText: (row.querySelector('strong')?.textContent || '').trim(),
        })) : [];
        return {
          bridgeRows: rows,
          bridgeText: (bridge?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 500),
          pathCount: paths.length,
          reachCount: paths.filter((el) => el.classList.contains('is-ok')).length,
          belowCount: paths.filter((el) => el.classList.contains('is-fail')).length,
          pathTexts: paths.map((el) => (el.innerText || '').replace(/\\s+/g, ' ').slice(0, 160)),
        };
      })()`)
      const conservation = evaluateProfitBridgeConservation(desk.bridgeRows)
      const ok = conservation.ok
        && desk.bridgeText.includes('8.86%')
        && desk.pathCount === 3
        && desk.reachCount === 3
        && desk.belowCount === 0
      return {
        screenshotName: '02-decision-desk.png',
        oracle: {
          ok,
          summary: `${conservation.summary}, bridgeHas886=${desk.bridgeText.includes('8.86%')}, paths=${desk.pathCount}, reachFloor=${desk.reachCount}, belowFloor=${desk.belowCount}, pathTexts=${JSON.stringify(desk.pathTexts)}`,
        },
      }
    })

    await session.step('overdue-reminder-opens-unpaid-installment', 'Click the HT-2026-041 overdue reminder and verify it opens an overdue installment, not the paid first row', async () => {
      const snapNow = await session.fetchSnapshot<SnapshotPayload>()
      const ht041 = (snapNow.payload?.dealBoard?.deals ?? []).find((d) => d.id === 'HT-2026-041')
      const overdue = (ht041?.payments ?? [])
        .filter((p) => p.overdueDays > 0 && p.outstandingCents > 0)
        .sort((a, b) => b.overdueDays - a.overdueDays)
      if (overdue.length === 0) return { oracle: { ok: false, summary: 'fixture has no overdue HT-2026-041 installment' } }
      const expected = overdue[0]!

      const overviewClicked = await session.evaluate<boolean>(`(() => {
        const tab = [...document.querySelectorAll('[data-testid="deals-session-desk"] [role="tab"]')]
          .find((el) => /总览|overview/i.test((el.textContent || '').trim()));
        if (!tab) return false;
        tab.click();
        return true;
      })()`)
      if (!overviewClicked) return { oracle: { ok: false, summary: 'decision desk overview tab not found' } }
      const overdueVisible = await waitFor(() => session.evaluate<boolean>(`(() => {
        return [...document.querySelectorAll('[data-testid="deals-session-desk"] .dbt-desk-list-row')]
          .some((el) => (el.textContent || '').includes('HT-2026-041'));
      })()`), { timeoutMs: 4000, intervalMs: 100, label: 'HT-2026-041 overdue reminder' }).catch(() => false)
      const reminderClicked = await session.evaluate<boolean>(`(() => {
        const row = [...document.querySelectorAll('[data-testid="deals-session-desk"] .dbt-desk-list-row')]
          .find((el) => (el.textContent || '').includes('HT-2026-041'));
        if (!row) return false;
        row.click();
        return true;
      })()`)
      await waitFor(() => session.evaluate<boolean>(`(document.querySelector('[data-testid="deals-session-desk"] .dbt-desk-item-eyebrow')?.textContent || '').includes(${JSON.stringify(expected.dueDate)})`), { timeoutMs: 4000, intervalMs: 100, label: 'overdue installment due date' })
      const view = await session.evaluate<{
        readonly eyebrow: string
        readonly kpis: readonly string[]
        readonly text: string
      }>(`(() => ({
        eyebrow: (document.querySelector('[data-testid="deals-session-desk"] .dbt-desk-item-eyebrow')?.textContent || '').trim(),
        kpis: [...document.querySelectorAll('[data-testid="deals-session-desk"] .dbt-desk-kpi-val')].map((el) => (el.textContent || '').trim()),
        text: (document.querySelector('[data-testid="deals-session-desk"]')?.innerText || '').replace(/\\s+/g, ' ').slice(0, 600),
      }))()`)
      const ok = overviewClicked && overdueVisible && reminderClicked
        && view.eyebrow.includes(expected.dueDate)
        && !view.eyebrow.includes('2026-11-30')
        && view.text.includes(String(expected.overdueDays))
        && view.text.includes(formatMoney(expected.outstandingCents))
        && view.kpis.includes(formatMoney(expected.outstandingCents))
        && expected.outstandingCents > 0
      return {
        screenshotName: '03-overdue-installment.png',
        oracle: {
          ok,
          summary: `overviewClicked=${overviewClicked}, overdueVisible=${overdueVisible}, reminderClicked=${reminderClicked}, expectedDue=${expected.dueDate}, eyebrow="${view.eyebrow}", expectedOverdueDays=${expected.overdueDays}, expectedOutstanding=${formatMoney(expected.outstandingCents)}, kpis=${JSON.stringify(view.kpis)}`,
        },
      }
    })

    await session.step('smart-router-modal-escape-stack', 'Trigger SmartRouterModal over DealBriefDrawer and verify Escape layer order', async () => {
      // Navigate back to Business butler home panel (sidebar label is 眼前生意 / Deals)
      await session.evaluate(`(() => {
        const nav = [...document.querySelectorAll('button, [role="button"], [role="tab"], a, li')]
          .find((el) => {
            const t = (el.textContent || '').trim();
            return t === '眼前生意' || t === '眼前生意盘' || t === 'Deals' || t === 'Business butler';
          });
        nav?.click();
      })()`)
      await session.waitForSelector('[data-testid="v8-deal-board"]', 8000)
      await session.click('[data-testid="v8-deal-card-OPP-1101"]')
      await session.waitForSelector('[data-testid="v8-deal-drawer"]')
      const triggered = await session.evaluate<boolean>(`(() => {
        const wf = document.querySelector('[data-testid="v8-run-v7-workflow-btn"]');
        if (wf) { wf.click(); return true; }
        const btn = [...document.querySelectorAll('[data-testid="v8-deal-drawer"] button')].find((b) => /多角色|核查|在会话|Ask in session|workflow/i.test(b.textContent || ''));
        if (btn) { btn.click(); return true; }
        return false;
      })()`)
      const modalOpened = triggered && await session.waitForSelector('[data-testid="deals-smart-router-modal"]', 4000).catch(() => false)
      await session.screenshot('02-smart-router-over-drawer.png')
      if (!modalOpened) {
        return { oracle: { ok: false, summary: `triggered=${triggered}, modalOpened=false` } }
      }
      await session.pressKey('Escape')
      await waitFor(() => session.evaluate<boolean>(`!document.querySelector('[data-testid="deals-smart-router-modal"]')`), { timeoutMs: 3000, intervalMs: 50, label: 'smart router modal closed' })
      const modalStillOpen = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="deals-smart-router-modal"]\'))')
      const drawerStillOpen = await session.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="v8-deal-drawer"]\'))')
      return {
        oracle: {
          ok: !modalStillOpen && drawerStillOpen,
          summary: `afterEscape: modalStillOpen=${modalStillOpen} (expect false), drawerStillOpen=${drawerStillOpen} (expect true)`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-14') {
    await session.step('xlsx-mapped-seam-parity', 'Verify mapped .xlsx opportunities appear in both health and dealBoard', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const healthCount = snap.payload?.health?.opportunities?.length ?? 0
      const dealOpps = (snap.payload?.dealBoard?.deals ?? []).filter((d) => d.id.startsWith('OPP-'))
      const conflictCount = snap.payload?.remoteCache?.conflicts?.length ?? 0
      return {
        screenshotName: '01-xlsx-mapped-home.png',
        oracle: {
          ok: snap.payload?.ok === true && healthCount === 3 && dealOpps.length === 3 && conflictCount >= 1,
          summary: `healthOpps=${healthCount}, dealBoardOpps=${dealOpps.length} [${dealOpps.map((d) => d.id).join(',')}], conflicts=${conflictCount}`,
        },
      }
    })

    await session.step('confighub-jargon-secret-and-it-tabs', 'Audit Knowledge Map 21-term zero-jargon, unknowns, AI secret block, and IT 4 tabs', async () => {
      await openConfigHubFromSidebar(session, 'sources')
      await waitForFrames(session.evaluate, 3)
      const srcText = await session.evaluate<string>('document.querySelector(\'[data-testid="deals-config-hub"]\')?.innerText ?? ""')
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const leakedJargon = [...snapshotJargonLeaks(srcText, snap.payload, BOSS_BANNED_JARGON)]
      const dealBoardUnknownCount = snap.payload?.dealBoard?.unknowns?.length ?? 0
      await session.evaluate(`(() => { const d = document.querySelector('[data-testid="hub-sources-lineage"]'); if (d && !d.open) d.open = true; })()`)
      await waitForFrames(session.evaluate, 2)
      const expandedSrcText = await session.evaluate<string>('document.querySelector(\'[data-testid="deals-config-hub"]\')?.innerText ?? ""')
      const lineageShowsDealBoardUnknown = dealBoardUnknownCount > 0 && (expandedSrcText.includes('商机行解析异常') || expandedSrcText.includes('expectedClose') || expandedSrcText.includes('预计签约日'))
      await openConfigHubFromSidebar(session, 'advanced')
      await session.waitForSelector('[data-testid="deals-config-bay"]')
      await session.click('[data-testid="intake-tab-mcp-system"]')
      await session.fillInput('[data-testid="wizard-server-name"]', 'demo_crm')
      await session.fillInput('[data-testid="wizard-endpoint-url"]', 'https://example.com/mcp')
      await session.fillInput('[data-testid="wizard-cred-ref"]', 'sk-live-secret-1234567890abcdef')
      await session.click('[data-testid="wizard-probe-btn"]')
      const secretBlocked = await session.waitForSelector('[data-testid="ai-secret-error"]', 3000).catch(() => false)
      await session.screenshot('02-configbay-secret-block.png')
      await session.click('[data-testid="bay-perspective-it"]')
      await session.waitForSelector('[data-testid="bay-it-pane"]')
      for (const tab of ['systems', 'mapping', 'conflicts', 'firewall']) {
        await session.click(`[data-testid="bay-tab-${tab}"]`)
        await waitForFrames(session.evaluate, 2)
      }
      await session.screenshot('03-configbay-it-firewall.png')
      return {
        oracle: {
          ok: leakedJargon.length === 0 && secretBlocked && lineageShowsDealBoardUnknown,
          summary: `leakedJargon=[${leakedJargon.join(',')}], secretBlocked=${secretBlocked}, dealBoardUnknowns=${dealBoardUnknownCount}, lineageShowsDealBoardUnknown=${lineageShowsDealBoardUnknown}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-15') {
    await session.step('day0-submit-and-host-boundaries', 'Test Day 0 quote submit (check WORKSPACE_MISMATCH + draft wipe) and Host negative-control HTTP codes', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-day0-coldstart"]')
      const snapEmpty = await session.fetchSnapshot<SnapshotPayload>()
      const hasWorkspaceBinding = Boolean(snapEmpty.payload?.workspaceBinding)
      const draftSample = '客户报价 500 万，垫资 120 天，质保 2 年，请帮我核查风险'
      await session.fillInput('.dbt-v8-day0-input', draftSample)
      const sessionCreatesBefore = session.recorder.networkTail(500).filter((entry) =>
        isDay0SessionCreateRequest(entry.url, entry.status),
      ).length
      await session.click('.dbt-v8-day0-actions .dbt-btn-primary')
      const readDay0SubmitState = async () => {
        const page = await session.evaluate<{ readonly alertText: string; readonly inputValue: string; readonly leftDay0: boolean }>(`({
          alertText: document.querySelector('[role="alert"]')?.innerText ?? '',
          inputValue: document.querySelector('.dbt-v8-day0-input')?.value ?? '',
          leftDay0: !document.querySelector('[data-testid="v8-day0-coldstart"]'),
        })`)
        const sessionCreatesAfter = session.recorder.networkTail(500).filter((entry) =>
          isDay0SessionCreateRequest(entry.url, entry.status),
        ).length
        return {
          ...page,
          sessionStarted: sessionCreatesAfter > sessionCreatesBefore,
        }
      }
      await waitFor(async () => {
        const state = await readDay0SubmitState()
        return isDay0SubmitWaitReady({
          alertText: state.alertText,
          draftRemainingLen: state.inputValue.length,
          leftDay0: state.leftDay0,
          sessionStarted: state.sessionStarted,
        })
      }, { timeoutMs: 8000, intervalMs: 50, label: 'day0 submit state transition' })
      const afterSubmit = await readDay0SubmitState()
      const sessionStarted = afterSubmit.sessionStarted
      // Negative-control Host route HTTP boundary checks
      const clearAllow = session.allowExpectedHttpError((url, status) =>
        (url.includes('/deals-butler/snapshot') && status === 400)
        || (url.includes('/deals-butler/archetype-override') && (status === 415 || status === 413)),
      )
      let hostCodes: Record<string, number> = {}
      try {
        hostCodes = await session.evaluate<Record<string, number>>(`(async () => {
          const rAsOf = await fetch('/deals-butler/snapshot?asOf=not-a-date', { cache: 'no-store' });
          const rQ = await fetch('/deals-butler/snapshot?quarter=BAD', { cache: 'no-store' });
          const r415 = await fetch('/deals-butler/archetype-override', {
            method: 'POST',
            headers: { 'content-type': 'text/plain', 'x-deals-butler-intent': 'save-archetype-override' },
            body: 'hello',
          });
          const r413 = await fetch('/deals-butler/archetype-override', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-deals-butler-intent': 'save-archetype-override' },
            body: JSON.stringify({ archetypeId: 'fixed-delivery', pad: 'x'.repeat(70000) }),
          });
          return { badAsOf: rAsOf.status, badQuarter: rQ.status, badContentType: r415.status, oversizedBody: r413.status };
        })()`)
      } finally {
        clearAllow()
      }
      const hostOk = hostCodes.badAsOf === 400 && hostCodes.badQuarter === 400 && hostCodes.badContentType === 415 && hostCodes.oversizedBody === 413
      const day0Oracle = evaluateDay0SubmitOracle({
        hasWorkspaceBinding,
        alertText: afterSubmit.alertText,
        draftRemainingLen: afterSubmit.inputValue.length,
        leftDay0: afterSubmit.leftDay0,
        sessionStarted,
      })
      return {
        screenshotName: '01-day0-after-submit.png',
        oracle: {
          ok: day0Oracle.ok && hostOk,
          summary: `${day0Oracle.summary}, hostCodes=${JSON.stringify(hostCodes)}`,
        },
      }
    })
    return
  }

  if (id === 'US-V8-16') {
    await session.step('scale-stress-120-deals', 'Load 120-deal scale fixture, sweep views at 1440px and 390px, verify conservation & zero NaN', async () => {
      await session.navigate(session.url)
      await session.waitForReady()
      await session.waitForSelector('[data-testid="v8-deal-board"]')
      const snap = await session.fetchSnapshot<SnapshotPayload>()
      const db = snap.payload?.dealBoard
      const body = await session.evaluate<string>('document.body?.innerText ?? ""')
      const hasNan = /\bNaN\b|\bInfinity\b/.test(body)
      await session.click('[data-testid="v8-cash-timeline-toggle"]')
      await session.waitForSelector('[data-testid="v8-cash-timeline-panel"]')
      const desktopOv = await session.checkOverflow()
      await session.screenshot('01-scale-desktop.png')
      await session.click('[data-testid="v8-view-kanban"]')
      await session.waitForSelector('[data-testid="v8-kanban-grid"]')
      await session.click('[data-testid="v8-view-list"]')
      await session.fillInput('[data-testid="v8-search-input"]', 'OPP-S042')
      await waitForFrames(session.evaluate, 3)
      const filteredCards = await session.evaluate<number>('document.querySelectorAll(\'[data-open-deal]\').length')
      await session.fillInput('[data-testid="v8-search-input"]', '')
      await session.setViewport(390, 844, true)
      const mobileOv = await session.checkOverflow()
      await session.screenshot('02-scale-mobile.png')
      await session.setViewport(1440, 960, false)
      const totalDeals = db?.deals.length ?? 0
      const ok = totalDeals >= 100 && !hasNan && !desktopOv.overflow && !mobileOv.overflow && filteredCards === 1
      return {
        oracle: {
          ok,
          summary: `totalDeals=${totalDeals}, hasNan=${hasNan}, filteredOPP-S042=${filteredCards}, desktopOv=${desktopOv.scrollWidth}/${desktopOv.clientWidth}, mobileOv=${mobileOv.scrollWidth}/${mobileOv.clientWidth}`,
        },
      }
    })
    return
  }
}

async function runSingleScenario(options: {
  readonly charter: StoryCharter
  readonly profile: ReusableProfile
  readonly outBase: string
  readonly inspector: boolean
  readonly localeOverride?: 'zh' | 'en'
  readonly replayDataDir?: string
  readonly liveUrl?: string
}): Promise<{ readonly ok: boolean; readonly runDir: string; readonly summary: string }> {
  const runId = makeRunId(options.charter.id)
  const runDir = join(options.outBase, runId)
  mkdirSync(runDir, { recursive: true })
  const tempRoot = mkdtempSync(join(tmpdir(), `deals-e2e-data-${options.charter.id}-`))
  const tempDataDir = join(tempRoot, 'data')
  const locale = options.localeOverride ?? options.charter.locale ?? 'zh'

  const fixture = options.replayDataDir
    ? {
      fixtureId: options.charter.fixtureId,
      dataDir: restoreFixtureFromBundle(options.replayDataDir, tempDataDir),
      demo: options.charter.fixtureId === 'v8-demo'
        || options.charter.fixtureId === 'v8-shared-profile'
        || options.charter.fixtureId === 'v8-seeded-session'
        || options.charter.fixtureId === 'v8-studio-rules-override',
      shellMode: (options.charter.fixtureId === 'v8-shared-profile' ? 'shared' : 'standalone') as 'standalone' | 'shared',
    }
    : materializeFixture(options.charter.fixtureId, tempDataDir)

  const recorder = new E2eRecorder({
    runDir,
    runId,
    scenarioId: options.charter.id,
    fixtureId: fixture.fixtureId,
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale,
    inspectorEnabled: options.inspector,
    demo: fixture.demo,
  })
  freezeFixtureToBundle(fixture.dataDir, recorder.fixtureDir)

  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  let runError: string | undefined
  let inspectorSummary: InspectorSummary | undefined
  try {
    const targetUrl = options.liveUrl ?? (await (async () => {
      server = await startScenarioServer({
        profile: options.profile,
        dataDir: fixture.dataDir,
        demo: fixture.demo,
        shellMode: fixture.shellMode,
        inspector: options.inspector,
        locale,
      })
      return server.url
    })())

    session = await openE2eSession({
      url: targetUrl,
      recorder,
      home: options.profile.home,
      profile: options.profile.profile,
      locale,
    })

    await runScenarioBody({
      session,
      charter: options.charter,
      dataDir: fixture.dataDir,
      demo: fixture.demo,
      shellMode: fixture.shellMode,
      serverUrl: targetUrl,
      locale,
    })

    if (server) {
      inspectorSummary = await server.inspect()
      recorder.writeInspectorSummary(inspectorSummary as unknown as Record<string, unknown>)
    }
  } catch (error) {
    runError = error instanceof Error ? error.message : String(error)
    if (server) {
      try {
        inspectorSummary = await server.inspect()
        recorder.writeInspectorSummary(inspectorSummary as unknown as Record<string, unknown>)
      } catch { /* ignore */ }
    }
  } finally {
    if (server) {
      try {
        recorder.writeServerLog(server.getLog())
      } catch { /* ignore */ }
    }
    const runtimeIssues = session?.runtimeGuard.list().length ?? 0
    try {
      if (session) await session.close()
    } catch (closeErr) {
      if (runError === undefined) runError = closeErr instanceof Error ? closeErr.message : String(closeErr)
    } finally {
      if (server) {
        try { await server.stop() } catch { /* ignore */ }
      }
      try { rmSync(tempRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* ignore */ }
    }

    const inspectorErrors = options.charter.requiresInspector
      ? validateInspectorOracle(inspectorSummary)
      : []
    const failureText = runError ?? (inspectorErrors.length > 0 ? inspectorErrors.join('; ') : undefined)
    const finalized = finalizeValidatedE2eRun(recorder, {
      status: failureText === undefined && runtimeIssues === 0 ? 'passed' : 'failed',
      runtimeIssues,
      noClaim: options.charter.no_claim,
      error: failureText,
    })
    const receipt = finalized.receipt
    const receiptErrors = finalized.errors
    const ok = failureText === undefined && receiptErrors.length === 0
    const summary = ok
      ? `PASS (${receipt.steps} steps, ${receipt.requests_observed} reqs, ${receipt.duration_ms}ms)`
      : `FAIL (${failureText ?? receiptErrors.join('; ')})`
    return { ok, runDir, summary }
  }
}

async function prepareSubcheckDataDir(fixtureId: FixtureId, tempRoot: string, replayDataDir?: string): Promise<string> {
  const dataDir = join(tempRoot, 'data')
  if (replayDataDir) {
    restoreFixtureFromBundle(replayDataDir, dataDir)
  } else {
    materializeFixture(fixtureId, dataDir)
  }
  return dataDir
}

async function runPartialTableCheck(
  profile: ReusableProfile,
  outBase: string,
  fixtureId: PartialTableFixtureId,
  replayDataDir?: string,
): Promise<{ readonly ok: boolean; readonly summary: string; readonly runDir: string }> {
  const tempRoot = mkdtempSync(join(tmpdir(), `deals-e2e-${fixtureId}-`))
  const dataDir = await prepareSubcheckDataDir(fixtureId, tempRoot, replayDataDir)
  const scenarioId = `US-V8-07-${fixtureId}`
  const runId = makeRunId(scenarioId)
  const runDir = join(outBase, runId)
  const recorder = new E2eRecorder({
    runDir,
    runId,
    scenarioId,
    fixtureId,
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale: 'zh',
    inspectorEnabled: false,
    demo: false,
  })
  freezeFixtureToBundle(dataDir, recorder.fixtureDir)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  let errText: string | undefined
  let receiptErrors: readonly string[] = []
  try {
    server = await startScenarioServer({ profile, dataDir, demo: false, shellMode: 'standalone', inspector: false })
    session = await openE2eSession({ url: server.url, recorder, home: profile.home, profile: profile.profile })
    await session.step('partial-load', `Load partial fixture ${fixtureId}`, async () => {
      await session!.navigate(session!.url)
      await session!.waitForReady()
      const snap = await session!.fetchSnapshot<SnapshotPayload>()
      const body = await session!.evaluate<string>('document.body?.innerText ?? ""')
      const walletReady = await session!.waitForSelector('[data-testid="v8-cash-wallet"]').catch(() => false)
      const walletText = await session!.evaluate<string>('document.querySelector(\'[data-testid="v8-cash-wallet"]\')?.innerText ?? ""')
      const partial = evaluatePartialTableOracle({
        fixtureId,
        snapshotOk: snap.status === 200 && snap.payload?.ok === true,
        tableAvailability: snap.payload?.dealBoard?.tableAvailability,
        cashSummary: snap.payload?.dealBoard?.cashSummary,
        walletText,
        missingLabel: '暂未接入',
      })
      const ok = walletReady && partial.ok && !/\bNaN\b/.test(body)
      return {
        screenshotName: `01-${fixtureId}.png`,
        oracle: {
          ok,
          summary: `ok=${String(snap.payload?.ok)}, code=${String(snap.payload?.code)}, deals=${snap.payload?.dealBoard?.deals.length ?? 0}, walletReady=${walletReady}, ${partial.summary}`,
        },
      }
    })
  } catch (error) {
    errText = error instanceof Error ? error.message : String(error)
  } finally {
    if (server) recorder.writeServerLog(server.getLog())
    const runtimeIssues = session?.runtimeGuard.list().length ?? 0
    if (session) await session.close()
    if (server) await server.stop()
    try { rmSync(tempRoot, { recursive: true, force: true }) } catch { /* ignore */ }
    receiptErrors = finalizeValidatedE2eRun(recorder, {
      status: errText === undefined && runtimeIssues === 0 ? 'passed' : 'failed',
      runtimeIssues,
      noClaim: ['arbitrary-mixed-excel-decomposition'],
      error: errText,
    }).errors
  }
  const failureText = errText ?? (receiptErrors.length > 0 ? receiptErrors.join('; ') : undefined)
  return {
    ok: failureText === undefined,
    summary: failureText ? `FAIL(${failureText})` : 'PASS',
    runDir,
  }
}

async function runPartialTableMatrix(profile: ReusableProfile, outBase: string): Promise<{ readonly ok: boolean; readonly summary: string }> {
  const results: string[] = []
  let allOk = true
  for (const fixtureId of ['v8-contracts-only', 'v8-quotes-only', 'v8-opps-only'] as const) {
    const one = await runPartialTableCheck(profile, outBase, fixtureId)
    if (!one.ok) allOk = false
    results.push(`${fixtureId}:${one.summary}`)
  }
  return { ok: allOk, summary: results.join(', ') }
}

async function runSharedProfileCheck(
  outBase: string,
  replayDataDir?: string,
): Promise<{ readonly ok: boolean; readonly summary: string; readonly runDir: string }> {
  const sharedProfile = createSharedWebProfile()
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-e2e-shared-data-'))
  const dataDir = await prepareSubcheckDataDir('v8-shared-profile', tempRoot, replayDataDir)
  const runId = makeRunId('US-V8-06-shared')
  const runDir = join(outBase, runId)
  const recorder = new E2eRecorder({
    runDir,
    runId,
    scenarioId: 'US-V8-06-shared',
    fixtureId: 'v8-shared-profile',
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale: 'zh',
    inspectorEnabled: false,
    demo: true,
  })
  freezeFixtureToBundle(dataDir, recorder.fixtureDir)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  let errText: string | undefined
  let receiptErrors: readonly string[] = []
  try {
    server = await startScenarioServer({ profile: sharedProfile, dataDir, demo: true, shellMode: 'shared', inspector: false })
    session = await openE2eSession({ url: server.url, recorder, home: sharedProfile.home, profile: sharedProfile.profile })
    await session.step('shared-shell-mode', 'Verify shared web profile reports shellMode=shared', async () => {
      await session!.navigate(session!.url)
      await session!.waitForReady()
      const snap = await session!.fetchSnapshot<SnapshotPayload>()
      const mode = snap.payload?.shellMode
      return {
        screenshotName: '01-shared-profile.png',
        oracle: { ok: mode === 'shared', summary: `shellMode=${String(mode)}` },
      }
    })
  } catch (error) {
    errText = error instanceof Error ? error.message : String(error)
  } finally {
    if (server) recorder.writeServerLog(server.getLog())
    const runtimeIssues = session?.runtimeGuard.list().length ?? 0
    if (session) await session.close()
    if (server) await server.stop()
    sharedProfile.cleanup()
    try { rmSync(tempRoot, { recursive: true, force: true }) } catch { /* ignore */ }
    receiptErrors = finalizeValidatedE2eRun(recorder, {
      status: errText === undefined && runtimeIssues === 0 ? 'passed' : 'failed',
      runtimeIssues,
      noClaim: ['real-remote-llm-turns'],
      error: errText,
    }).errors
  }
  const failureText = errText ?? (receiptErrors.length > 0 ? receiptErrors.join('; ') : undefined)
  return { ok: failureText === undefined, summary: failureText ? `FAIL(${failureText})` : 'PASS (shellMode=shared)', runDir }
}

async function runSharedStudioCheck(
  outBase: string,
  replayDataDir?: string,
): Promise<{ readonly ok: boolean; readonly summary: string; readonly runDir: string }> {
  const sharedProfile = createSharedWebProfile()
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-e2e-shared-studio-'))
  const dataDir = await prepareSubcheckDataDir('v8-shared-profile', tempRoot, replayDataDir)
  const runId = makeRunId('US-V8-12-shared')
  const runDir = join(outBase, runId)
  const recorder = new E2eRecorder({
    runDir,
    runId,
    scenarioId: 'US-V8-12-shared',
    fixtureId: 'v8-shared-profile',
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale: 'zh',
    inspectorEnabled: false,
    demo: true,
  })
  freezeFixtureToBundle(dataDir, recorder.fixtureDir)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  let errText: string | undefined
  let receiptErrors: readonly string[] = []
  try {
    server = await startScenarioServer({ profile: sharedProfile, dataDir, demo: true, shellMode: 'shared', inspector: false })
    session = await openE2eSession({ url: server.url, recorder, home: sharedProfile.home, profile: sharedProfile.profile })
    await session.step('shared-studio-landing', 'Verify shared profile open-studio button lands on rules/archetype tab', async () => {
      await session!.navigate(session!.url)
      await session!.waitForReady()
      await session!.click('[data-testid="v8-open-studio-btn"]')
      await waitFor(() => session!.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="archetype-hub-view"]'))`), { timeoutMs: 3000, intervalMs: 50, label: 'archetype-hub-view' })
      const hasArchHub = await session!.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="archetype-hub-view"]\'))')
      const hasLineage = await session!.evaluate<boolean>('Boolean(document.querySelector(\'[data-testid="lineage-card-view"]\'))')
      return {
        screenshotName: '01-shared-studio-landing.png',
        oracle: {
          ok: hasArchHub && !hasLineage,
          summary: `hasArchHub=${hasArchHub}, landedOnLineage=${hasLineage}`,
        },
      }
    })
  } catch (error) {
    errText = error instanceof Error ? error.message : String(error)
  } finally {
    if (server) recorder.writeServerLog(server.getLog())
    const runtimeIssues = session?.runtimeGuard.list().length ?? 0
    if (session) await session.close()
    if (server) await server.stop()
    sharedProfile.cleanup()
    try { rmSync(tempRoot, { recursive: true, force: true }) } catch { /* ignore */ }
    receiptErrors = finalizeValidatedE2eRun(recorder, {
      status: errText === undefined && runtimeIssues === 0 ? 'passed' : 'failed',
      runtimeIssues,
      noClaim: ['real-remote-llm-turns'],
      error: errText,
    }).errors
  }
  const failureText = errText ?? (receiptErrors.length > 0 ? receiptErrors.join('; ') : undefined)
  return { ok: failureText === undefined, summary: failureText ? `FAIL(${failureText})` : 'PASS (shared studio landed on rules)', runDir }
}

async function runEnEmptyCheck(
  profile: ReusableProfile,
  outBase: string,
  replayDataDir?: string,
): Promise<{ readonly ok: boolean; readonly summary: string; readonly runDir: string }> {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-e2e-en-empty-'))
  const dataDir = await prepareSubcheckDataDir('v8-empty', tempRoot, replayDataDir)
  const runId = makeRunId('US-V8-11-en-empty')
  const runDir = join(outBase, runId)
  const recorder = new E2eRecorder({
    runDir,
    runId,
    scenarioId: 'US-V8-11-en-empty',
    fixtureId: 'v8-empty',
    viewport: { width: 1440, height: 960 },
    theme: 'light',
    locale: 'en',
    inspectorEnabled: false,
    demo: false,
  })
  freezeFixtureToBundle(dataDir, recorder.fixtureDir)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  let errText: string | undefined
  let receiptErrors: readonly string[] = []
  try {
    server = await startScenarioServer({ profile, dataDir, demo: false, shellMode: 'standalone', inspector: false, locale: 'en' })
    session = await openE2eSession({ url: server.url, recorder, home: profile.home, profile: profile.profile, locale: 'en' })
    await session.step('en-empty-day0', 'Check Day0ColdStart in real EN locale for Chinese leakage', async () => {
      await session!.navigate(session!.url)
      await session!.waitForReady()
      await session!.waitForSelector('[data-testid="v8-day0-coldstart"]')
      const day0Text = await session!.evaluate<string>('document.querySelector(\'[data-testid="v8-day0-coldstart"]\')?.innerText ?? ""')
      const msgText = await session!.evaluate<string>('document.querySelector(\'.dbt-v8-day0-msg\')?.innerText ?? ""')
      const hasCjk = /[\u4e00-\u9fff]/.test(msgText)
      const sanitizedDay0 = day0Text.replace(/生意管家\/|原始资料\//g, '')
      const chromeCjk = (sanitizedDay0.match(/[\u4e00-\u9fff]+/g) ?? []).slice(0, 6)
      return {
        screenshotName: '01-en-day0-empty.png',
        oracle: {
          ok: day0Text.trim().length > 20 && msgText.trim().length > 0 && !hasCjk && chromeCjk.length === 0,
          summary: `day0Len=${day0Text.trim().length}, msgLen=${msgText.trim().length}, day0MsgHasCjk=${hasCjk}, day0ChromeCjk=[${chromeCjk.join('|')}], msg="${msgText.slice(0, 80)}"`,
        },
      }
    })
  } catch (error) {
    errText = error instanceof Error ? error.message : String(error)
  } finally {
    if (server) recorder.writeServerLog(server.getLog())
    const runtimeIssues = session?.runtimeGuard.list().length ?? 0
    if (session) await session.close()
    if (server) await server.stop()
    try { rmSync(tempRoot, { recursive: true, force: true }) } catch { /* ignore */ }
    receiptErrors = finalizeValidatedE2eRun(recorder, {
      status: errText === undefined && runtimeIssues === 0 ? 'passed' : 'failed',
      runtimeIssues,
      noClaim: ['real-remote-llm-turns'],
      error: errText,
    }).errors
  }
  const failureText = errText ?? (receiptErrors.length > 0 ? receiptErrors.join('; ') : undefined)
  return { ok: failureText === undefined, summary: failureText ? `FAIL(${failureText})` : 'PASS (en day0 zero CJK)', runDir }
}

async function main(): Promise<void> {
  const parsed = parseArgs({
    args: process.argv.slice(2),
    options: {
      'check-charters': { type: 'boolean' },
      list: { type: 'boolean' },
      scenario: { type: 'string' },
      replay: { type: 'string' },
      locale: { type: 'string' },
      inspector: { type: 'boolean' },
      out: { type: 'string' },
      url: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: false,
  })

  if (parsed.values.help) {
    console.log('Usage: node probes/e2e/runner.ts [--check-charters | --list | --scenario <id|all> | --replay <run-dir>] [--locale zh|en] [--inspector] [--out <dir>] [--url <url>]')
    return
  }

  const localeOverride = parsed.values.locale === 'en' || parsed.values.locale === 'zh'
    ? parsed.values.locale
    : undefined
  if (parsed.values.locale && !localeOverride) {
    throw new Error(`Invalid --locale: ${parsed.values.locale} (expected zh or en)`)
  }

  if (parsed.values['check-charters']) {
    const runnerSource = readFileSync(new URL(import.meta.url), 'utf8')
    const errors = [
      ...validateStoryCharters(STORY_CHARTERS),
      ...validateCharterRunnerCoverage(STORY_CHARTERS, runnerSource),
    ]
    if (errors.length > 0) {
      for (const err of errors) console.error(`✗ ${err}`)
      process.exitCode = 1
      return
    }
    console.log(`e2e:charters ok — ${STORY_CHARTERS.length} charters passed Gate 01 + runner step coverage`)
    return
  }

  if (parsed.values.list) {
    for (const c of STORY_CHARTERS) {
      console.log(`${c.id}  [${c.fixtureId}]${c.locale ? `  (${c.locale})` : ''}  ${c.title}`)
    }
    return
  }

  const outBase = resolve(parsed.values.out ?? join(REPO_ROOT, 'runtime', 'e2e-runs'))
  mkdirSync(outBase, { recursive: true })

  if (parsed.values.replay) {
    const replayDir = resolve(parsed.values.replay)
    const manifestPath = join(replayDir, 'manifest.json')
    if (!existsSync(manifestPath)) throw new Error(`Missing manifest.json in replay dir: ${replayDir}`)
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as RunManifest
    const identity = resolveReplayIdentity(manifest.scenarioId)
    if (!identity) throw new Error(`Unknown replay id in manifest: ${manifest.scenarioId}`)
    assertReplayFixtureMatch(identity, manifest.fixtureId)
    const replayFixtureDir = join(replayDir, 'fixture')
    if (!existsSync(replayFixtureDir)) {
      throw new Error(`Replay fixture bundle is missing: ${replayFixtureDir} (the run bundle is not self-contained)`)
    }
    if (identity.kind === 'charter') {
      const charter = identity.charter
      const profile = charter.id === 'US-V8-13' ? createSeededProfile('deals-e2e-replay-seeded-') : createReusableProfile('deals-e2e-replay-')
      try {
        const res = await runScenarioWithReplay({
          charter,
          profile,
          outBase,
          inspector: Boolean(parsed.values.inspector) || manifest.inspectorEnabled === true,
          localeOverride: localeOverride ?? (manifest.locale === 'en' ? 'en' : 'zh'),
          replayDataDir: replayFixtureDir,
        })
        console.log(`${res.ok ? '✓' : '✗'} REPLAY ${charter.id}: ${res.summary}\n  bundle: ${res.runDir}`)
        if (!res.ok) process.exitCode = 1
      } finally {
        profile.cleanup()
      }
      return
    }
    const res = await runSubcheckReplay(identity, outBase, replayFixtureDir)
    console.log(`${res.ok ? '✓' : '✗'} REPLAY ${identity.scenarioId}: ${res.summary}\n  bundle: ${res.runDir}`)
    if (!res.ok) process.exitCode = 1
    return
  }

  const target = parsed.values.scenario ?? 'all'
  const selected = target === 'all'
    ? STORY_CHARTERS
    : (() => {
      const found = getCharterById(target)
      if (!found) throw new Error(`Unknown scenario: ${target} (use --list)`)
      return [found]
    })()

  const profile = createReusableProfile()
  let seededProfile: ReusableProfile | null = null
  let failures = 0
  try {
    for (const charter of selected) {
      let runProfile = profile
      if (charter.id === 'US-V8-13' && !parsed.values.url) {
        if (!seededProfile) seededProfile = createSeededProfile()
        runProfile = seededProfile
      }
      const res = await runSingleScenario({
        charter,
        profile: runProfile,
        outBase,
        inspector: Boolean(parsed.values.inspector),
        localeOverride,
        liveUrl: parsed.values.url,
      })
      console.log(`${res.ok ? '✓' : '✗'} ${charter.id}: ${res.summary}  [${res.runDir}]`)
      if (!res.ok) failures += 1
      if (charter.id === 'US-V8-07' && !parsed.values.url) {
        const matrix = await runPartialTableMatrix(profile, outBase)
        console.log(`${matrix.ok ? '✓' : '✗'} US-V8-07-matrix: ${matrix.summary}`)
        if (!matrix.ok) failures += 1
      }
      if (charter.id === 'US-V8-06' && !parsed.values.url) {
        const shared = await runSharedProfileCheck(outBase)
        console.log(`${shared.ok ? '✓' : '✗'} US-V8-06-shared: ${shared.summary}`)
        if (!shared.ok) failures += 1
      }
      if (charter.id === 'US-V8-11' && !parsed.values.url) {
        const enEmpty = await runEnEmptyCheck(profile, outBase)
        console.log(`${enEmpty.ok ? '✓' : '✗'} US-V8-11-en-empty: ${enEmpty.summary}`)
        if (!enEmpty.ok) failures += 1
      }
      if (charter.id === 'US-V8-01' && !parsed.values.url && localeOverride !== 'en') {
        const enBoard = await runSingleScenario({
          charter,
          profile: runProfile,
          outBase,
          inspector: Boolean(parsed.values.inspector),
          localeOverride: 'en',
        })
        console.log(`${enBoard.ok ? '✓' : '✗'} US-V8-01 --locale en: ${enBoard.summary}  [${enBoard.runDir}]`)
        if (!enBoard.ok) failures += 1
      }
      if (charter.id === 'US-V8-12' && !parsed.values.url) {
        const sharedStudio = await runSharedStudioCheck(outBase)
        console.log(`${sharedStudio.ok ? '✓' : '✗'} US-V8-12-shared: ${sharedStudio.summary}`)
        if (!sharedStudio.ok) failures += 1
      }
    }
  } finally {
    seededProfile?.cleanup()
    profile.cleanup()
  }

  if (failures > 0) {
    console.error(`e2e:run finished with ${failures} failing scenario(s). Artifacts saved under ${outBase}`)
    process.exitCode = 1
  } else {
    console.log(`e2e:run ok — ${selected.length} scenario(s) passed. Artifacts saved under ${outBase}`)
  }
}

async function runScenarioWithReplay(opts: {
  readonly charter: StoryCharter
  readonly profile: ReusableProfile
  readonly outBase: string
  readonly inspector: boolean
  readonly localeOverride?: 'zh' | 'en'
  readonly replayDataDir: string
}) {
  return await runSingleScenario(opts)
}

async function runSubcheckReplay(
  identity: Exclude<ReplayIdentity, { kind: 'charter' }>,
  outBase: string,
  replayDataDir: string,
): Promise<{ readonly ok: boolean; readonly summary: string; readonly runDir: string }> {
  if (identity.kind === 'partial-table') {
    const profile = createReusableProfile('deals-e2e-replay-')
    try {
      return await runPartialTableCheck(profile, outBase, identity.fixtureId, replayDataDir)
    } finally {
      profile.cleanup()
    }
  }
  if (identity.kind === 'shared-profile') {
    return await runSharedProfileCheck(outBase, replayDataDir)
  }
  if (identity.kind === 'shared-studio') {
    return await runSharedStudioCheck(outBase, replayDataDir)
  }
  const profile = createReusableProfile('deals-e2e-replay-')
  try {
    return await runEnEmptyCheck(profile, outBase, replayDataDir)
  } finally {
    profile.cleanup()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
