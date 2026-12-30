import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildArchetypeProjection } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { createArchetypeHubView } from '../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts'
import { createCustomizationStudio } from '../../packages/dsh-deals-butler/src/client/customization-view.ts'
import { createConfigHubView } from '../../packages/dsh-deals-butler/src/client/config-hub-view.ts'
import { createConnectorIntakeView } from '../../packages/dsh-deals-butler/src/client/connector-intake-view.ts'
import { createConfigBayView } from '../../packages/dsh-deals-butler/src/client/config-bay-view.ts'
import { createEvidenceWorkbench } from '../../packages/dsh-deals-butler/src/client/evidence-workbench.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import {
  BOSS_BANNED_JARGON,
  WORKFLOW_BOSS_BANNED_JARGON,
  createConnectorOverlayStore,
} from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const projection = await buildArchetypeProjection(DEMO_DIR)

const STANDALONE_SNAPSHOT: Record<string, unknown> = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: DEMO_DIR,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(DEMO_DIR),
    autoCreateAllowed: true,
  },
}

const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (k: string): string => flatZh[k] ?? k
const tEn = (k: string): string => flatEn[k] ?? k

interface ElLike {
  readonly props?: Readonly<Record<string, unknown>>
}

function asEl(node: unknown): ElLike {
  return (node ?? {}) as ElLike
}

function stripTags(markup: string): string {
  return markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

function stripConsultantDrawer(markup: string): string {
  return markup.replace(/<details[^>]*data-testid="archetype-consultant-drawer"[\s\S]*?<\/details>/g, '')
}

test('Wave B-1: DealBriefDrawer fixes meeting-note mislabel, duplicate risk tile, green contested tone, KV table excerpt, dynamic days chip, honest outline button, canonical code, and single-layer inline original view', () => {
  const ui = createUiPrimitives(hookReact)
  const { OriginalContent } = createEvidenceWorkbench(hookReact as never, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(hookReact as never, ui, {
    QuoteSandboxPanel: () => null,
    OriginalContent,
  })

  const deals = rawSnapshot.dealBoard.deals
  const beian = deals.find((d) => d.id === 'OPP-1104')!
  assert.ok(beian, 'OPP-1104 must exist in demo')
  let externalEvidenceCalls = 0
  const beianMount = mount(DealBriefDrawer, {
    t: tZh,
    deal: beian,
    allDeals: deals,
    data: rawSnapshot,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => { externalEvidenceCalls += 1 },
  })
  const beianHtml = html(beianMount.element)

  // 1. Meeting note must NOT be mislabeled as 已签合同表
  assert.equal(beianHtml.includes('已签合同表 · 第 1 段'), false, 'contract communication markdown must not be mislabeled as 已签合同表')
  // 2. Zero duplicate 眼下卡点与风险 tiles
  const statusMatches = beianHtml.match(/眼下卡点与风险/g) ?? []
  assert.equal(statusMatches.length, 1, `expected 1 眼下卡点与风险 tile, got ${statusMatches.length}`)
  // 3. Contested missingCondition must render amber is-warn, never bright green is-ok
  assert.match(beianHtml, /dbt-v8-verdict-box is-warn/, 'unresolved missingCondition must downgrade from green is-ok to amber is-warn')
  // 4. Table excerpt renders structured KV pills instead of raw semicolon dump
  assert.match(beianHtml, /dbt-v8-ev-kvs/, 'table evidence excerpts must render structured key-value items')
  // 5. Canonical archetype code visible in drawer kicker
  assert.match(beianHtml, /01 · /, 'drawer kicker must display canonical archetype code 01')

  // 6. Clicking v8-open-evidence-btn switches IN-PLACE to single-layer Level-2 original view
  const openOrigBtn = find(beianMount.element, (n) => asEl(n).props?.['data-testid'] === 'v8-open-evidence-btn') as { props: { onClick: () => void } } | null
  assert.ok(openOrigBtn, 'v8-open-evidence-btn must exist')
  beianMount.act(() => openOrigBtn.props.onClick())
  assert.equal(externalEvidenceCalls, 0, 'single-layer drawer must switch in-place without invoking external stacked DrawerShell')
  const origHtml = html(beianMount.element)
  assert.match(origHtml, /data-testid="v8-drawer-original-view"/, 'Level-2 inline original view must render inside DealBriefDrawer')
  assert.match(origHtml, /data-testid="v8-drawer-back-brief"/, 'Level-2 original view must include ← 返回单子详情 back button')
  const backBtn = find(beianMount.element, (n) => asEl(n).props?.['data-testid'] === 'v8-drawer-back-brief') as { props: { onClick: () => void } } | null
  assert.ok(backBtn)
  beianMount.act(() => backBtn.props.onClick())
  assert.doesNotMatch(html(beianMount.element), /data-testid="v8-drawer-original-view"/, 'back button must return to Level-1 brief')
  beianMount.unmount()

  // 7. Active contract collections outline button must honestly say 复制催款提纲 (not 复制底牌)
  const ninghai = deals.find((d) => d.id === 'HT-2026-047')!
  const nhMount = mount(DealBriefDrawer, {
    t: tZh,
    deal: ninghai,
    allDeals: deals,
    data: rawSnapshot,
    initialL2Mode: 'collections',
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })
  const nhHtml = html(nhMount.element)
  assert.match(nhHtml, /复制催款提纲/, 'collections outline copy button must say 复制催款提纲')
  assert.equal(nhHtml.includes('复制底牌'), false, 'collections outline must not mislabel button as 复制底牌')
  nhMount.unmount()

  // 8. Dynamic effort chip computes from actual formalQuote personDaysHundredths (600d -> 500d, not hardcoded 1000d)
  const jb = deals.find((d) => d.id === 'OPP-1101')!
  const customSnap = {
    ...rawSnapshot,
    quotes: {
      ...rawSnapshot.quotes,
      quotes: (rawSnapshot.quotes.quotes as ReadonlyArray<{ readonly quoteId?: string; readonly inputs?: Record<string, unknown> }>).map((q) => (q.quoteId === jb.quoteId
        ? { ...q, inputs: { ...q.inputs, personDaysHundredths: 60_000 } }
        : q)),
    },
  }
  const jbMount = mount(DealBriefDrawer, {
    t: tZh,
    deal: jb,
    allDeals: deals,
    data: customSnap,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })
  const jbHtml = html(jbMount.element)
  assert.match(jbHtml, /500/, 'effort quick-ask chip must compute 5/6 of actual personDays (600 -> 500)')
  assert.equal(jbHtml.includes('1000 天'), false, 'effort quick-ask chip must not hardcode 1000 天')
  jbMount.unmount()
})

test('Wave B-2: Config Hub unifies name to 管家设置, consolidates Tab 1 sources+lineage with raw paths collapsed, switches Tab 3 to percentage inputs + canonical IDs + collapsed legacy rules, and makes Tab 3(advanced) default empty', () => {
  const ssrUi = createUiPrimitives(React)
  const hookUi = createUiPrimitives(hookReact)
  const fusion = createSessionFusionStore()
  fusion.setSnapshotData(STANDALONE_SNAPSHOT)
  const conn = createConnectorOverlayStore(fusion)
  const ArchetypeHubSsr = createArchetypeHubView(React as never, ssrUi)
  const { LineageCardView, RulesStudioView } = createCustomizationStudio(React as never, ssrUi, () => null, ArchetypeHubSsr)
  const ConnectorIntakeView = createConnectorIntakeView(React as never, ssrUi, conn)
  const ConfigBaySsr = createConfigBayView(React as never, ssrUi, conn)
  const Hub = createConfigHubView(React as never, ssrUi, {
    fusionStore: fusion,
    connectorStore: conn,
    ConnectorIntakeView,
    ConfigBayView: ConfigBaySsr,
    LineageCardView,
    RulesStudioView,
  })
  const renderHub = (translator: (k: string) => string) => renderToStaticMarkup(React.createElement(Hub as any, { t: translator }))

  // Unified name across locales (V10: 管家设置)
  assert.equal(zh.hubNavTitle, '管家设置')
  assert.equal(zh.studioModeTitle, '资料与规程')
  assert.equal(zh.dockOpenStudio, '资料与规程')
  assert.equal(zh.settingsHubUpgradeTitle.includes('已升级至全幅工作区'), false, 'Settings title must drop developer changelog wording')
  assert.equal(zh.settingsHubUpgradeDesc.includes('为避免在窄弹窗内挤压表格'), false, 'Settings desc must drop developer changelog wording')

  // Ledger panel: active local folder hero + single connect CTA + 已读取 + collapsed raw paths + zero banned jargon
  conn.setHubTab('sources')
  const tab1Html = renderHub(tZh)
  assert.match(tab1Html, /资料账本/)
  assert.match(tab1Html, /data-testid="intake-local-hero"/)
  assert.match(tab1Html, /data-testid="lineage-card-view"/)
  assert.match(tab1Html, /已读取/, 'Ledger panel must localize rulesSource status to 已读取')
  assert.doesNotMatch(tab1Html, />read</, 'Ledger panel must not leak raw English status "read"')
  assert.match(tab1Html, /data-testid="ledger-connect-more-btn"/, 'Ledger panel must expose a single connect CTA')
  const tab1WithoutRaw = tab1Html.replace(/<details[^>]*data-testid="lineage-raw-paths"[^>]*>[\s\S]*?<\/details>/g, '')
  const tab1Text = stripTags(tab1WithoutRaw).toLowerCase()
  for (const term of BOSS_BANNED_JARGON) {
    assert.equal(tab1Text.includes(term.toLowerCase()), false, `Ledger panel leaked banned jargon "${term}"`)
  }

  // Tab 3: rules — percentage inputs + canonical IDs + active deal count + collapsed legacy rules
  conn.setHubTab('rules')
  const tab3Html = renderHub(tZh)
  assert.match(tab3Html, /data-testid="arch-copy-slug-btn"/, 'Tab 3 must expose copyable canonical slug pill')
  assert.match(tab3Html, /01-fixed-delivery/, 'Tab 3 must display canonical slug 01-fixed-delivery')
  assert.match(tab3Html, /在跑 \d+ 单/, 'Tab 3 archetype cards must display live active deal count')
  assert.match(tab3Html, /data-testid="legacy-rules-details"/, 'legacy V1 规则.json editor must be collapsed in <details>')
  const legacyTag = /<details[^>]*data-testid="legacy-rules-details"[^>]*>/.exec(tab3Html)?.[0] ?? ''
  assert.equal(/\bopen(?:=|\s|>)/.test(legacyTag), false, 'legacy rules details must default to collapsed')

  // Interactive Tab 3 customize subtab via hookReact: percentage inputs + param keys + clause IDs
  const ArchetypeHubHook = createArchetypeHubView(hookReact as never, hookUi)
  const archView = mount(ArchetypeHubHook, {
    t: tZh,
    projection,
    dealBoard: rawSnapshot.dealBoard,
    canPersistOverrides: true,
  })
  const custBtn = find(archView.element, (n) => asEl(n).props?.['data-testid'] === 'studio-subtab-customize') as { props: { onClick: () => void } } | null
  assert.ok(custBtn)
  archView.act(() => custBtn.props.onClick())
  const custHtml = html(archView.element)
  assert.match(custHtml, /data-testid="arch-param-key-floorMarginBps"/, 'Tab 3 customize must display canonical threshold key floorMarginBps')
  assert.match(custHtml, /data-testid="arch-clause-id-fixed\.warranty"/, 'Tab 3 customize must display canonical clause rule ID fixed.warranty')

  const floorInput = find(archView.element, (n) => asEl(n).props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps') as {
    props: { value: string; onChange: (e: { target: { value: string } }) => void }
  } | null
  assert.ok(floorInput, 'floorMarginBps input must exist')
  assert.equal(floorInput.props.value, '12', 'bps threshold input must display percentage "12", not raw "1200"')

  // Entering raw "1200" into percentage input must trigger validation error (prevents 1200 bps trap!)
  archView.act(() => floorInput.props.onChange({ target: { value: '1200' } }))
  assert.match(html(archView.element), /data-testid="studio-validation-banner"/, 'typing raw 1200 into % input must fail validation')
  // Entering valid percentage "15" must clear validation error
  archView.act(() => floorInput.props.onChange({ target: { value: '15' } }))
  assert.doesNotMatch(html(archView.element), /data-testid="studio-validation-banner"/, 'typing valid percentage 15 must pass validation')

  // Boss-visible Tab 3 (excluding consultant drawer) passes WORKFLOW_BOSS_BANNED_JARGON
  const bossTab3Text = stripTags(stripConsultantDrawer(custHtml))
  for (const term of WORKFLOW_BOSS_BANNED_JARGON) {
    assert.equal(bossTab3Text.includes(term), false, `Tab 3 boss view leaked WORKFLOW_BOSS_BANNED_JARGON "${term}"`)
  }
  archView.unmount()

  // Tab 4: advanced — real Live Read-Only Wizard (zero fake Yonyou proposal card) + persisted undo bay + collapsed red-team
  conn.setHubTab('advanced')
  conn.setConfigPerspective('ai')
  const tab4AiHtml = renderHub(tZh)
  assert.doesNotMatch(tab4AiHtml, /data-testid="ai-proposal-card"/, 'Tab 4 must never render legacy fake Yonyou proposal card')
  assert.match(tab4AiHtml, /data-testid="bay-live-wizard"/, 'Tab 4 Perspective A must render real Live Read-Only Wizard')
  assert.match(tab4AiHtml, /data-testid="wizard-probe-btn"/, 'Tab 4 Perspective A must offer live endpoint probe button')
  assert.match(tab4AiHtml, /data-testid="wizard-persisted-controls"/, 'Tab 4 Perspective A must show persisted rollback bay')

  conn.setConfigPerspective('it')
  conn.setConfigTab('firewall')
  const fwHtml = renderHub(tZh)
  assert.match(fwHtml, /data-testid="bay-redteam-details"/, 'IT firewall red-team cases must be wrapped in collapsible <details>')
  const rtTag = /<details[^>]*data-testid="bay-redteam-details"[^>]*>/.exec(fwHtml)?.[0] ?? ''
  assert.equal(/\bopen(?:=|\s|>)/.test(rtTag), false, 'IT red-team details must default to collapsed')

  // EN zero-CJK across Tab 1 + Tab 3 boss view
  const enTab3 = renderToStaticMarkup(React.createElement(ArchetypeHubSsr as React.ComponentType<Record<string, unknown>>, {
    t: tEn,
    projection,
    dealBoard: rawSnapshot.dealBoard,
    canPersistOverrides: true,
  }))
  const enBossText = stripTags(stripConsultantDrawer(enTab3))
  assert.equal(/[\u4e00-\u9fff]/.test(enBossText), false, `EN ArchetypeHubView leaked CJK: ${enBossText.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)
})

test('Wave B-4 (Adversarial P1/P2 guards): table KV pills preserve money keys without gluing, Tab 3 accepts negative bps percent when min < 0, and Tab 2 badge matches LineageCardView total', async () => {
  const { createDealBriefDrawer } = await import('../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts')
  const { createSandboxComponents } = await import('../../packages/dsh-deals-butler/src/client/sandbox-view.ts')
  const { createConfigHubView } = await import('../../packages/dsh-deals-butler/src/client/config-hub-view.ts')
  const { createConnectorOverlayStore } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { createSessionFusionStore } = await import('../../packages/dsh-deals-butler/src/client/session-fusion.ts')
  const { parseThresholdInputDisplay } = await import('../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts')

  const ui = createUiPrimitives(React)
  const { QuoteSandboxPanel } = createSandboxComponents(React, ui)
  const { DealBriefDrawer } = createDealBriefDrawer(React as unknown as Parameters<typeof createDealBriefDrawer>[0], ui, { QuoteSandboxPanel })
  const jb = (rawSnapshot.dealBoard.deals as readonly { readonly id: string }[]).find((d) => d.id === 'OPP-1101')!
  const drawerHtml = renderToStaticMarkup(React.createElement(DealBriefDrawer as unknown as React.ComponentType<Record<string, unknown>>, {
    t: tZh,
    data: STANDALONE_SNAPSHOT,
    deal: jb,
    allDeals: rawSnapshot.dealBoard.deals,
    onClose: () => {},
    onSelectDeal: () => {},
    onOpenEvidence: () => {},
    qualifyOverrides: {},
    onToggleQualify: () => {},
  }))
  assert.doesNotMatch(drawerHtml, /周敏；金额/, 'formatReadableExcerpt must not strip = and glue 金额 onto 负责人 KV pill')

  // Merged Tab 1 (sources) count badge must match LineageCardView total (8 tables + 10 docs + 1 snapshot + 1 rules = 20)
  const fusion = createSessionFusionStore()
  fusion.setSnapshotData(STANDALONE_SNAPSHOT)
  const conn = createConnectorOverlayStore(fusion)
  conn.openConfigHub('lineage')
  const stub = () => React.createElement('div')
  const Hub = createConfigHubView(React, ui, {
    fusionStore: fusion,
    connectorStore: conn,
    ConnectorIntakeView: stub,
    ConfigBayView: stub,
    LineageCardView: stub,
    RulesStudioView: stub,
  })
  // Ledger panel data-lineage-count matches LineageCardView total (8 tables + 10 docs + 1 snapshot + 1 rules = 20)
  const hubHtml = renderToStaticMarkup(React.createElement(Hub as React.ComponentType<Record<string, unknown>>, { t: tZh, forcedTab: 'sources' }))
  assert.match(hubHtml, /data-lineage-count="20"/, 'Ledger panel lineage count must match LineageCardView total (20)')

  // Tab 3 negative bps percent input (-5%) must be accepted for archetypes with min: -10000
  assert.equal(
    parseThresholdInputDisplay('-5', { min: -10000, max: 10000, unit: 'bps', labelZh: '底线', labelEn: 'Floor' }),
    -500,
    'Tab 3 percentage parser must accept negative % when threshold min < 0',
  )
  assert.equal(
    parseThresholdInputDisplay('-5', { min: 0, max: 10000, unit: 'bps', labelZh: '底线', labelEn: 'Floor' }),
    null,
    'Tab 3 percentage parser must still reject negative % when threshold min === 0',
  )
})
