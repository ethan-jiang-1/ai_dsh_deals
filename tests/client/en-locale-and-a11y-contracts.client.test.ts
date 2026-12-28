import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import type { EvidenceLocator } from '../../packages/dsh-deals-butler/src/engine/ledger/contract.ts'
import {
  createUiPrimitives,
  flattenLocale,
  friendlyFileTitle,
  localizeEvidenceLocator,
} from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createDealBriefDrawer } from '../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts'
import { createCustomizationStudio } from '../../packages/dsh-deals-butler/src/client/customization-view.ts'
import { createDealBoardViews } from '../../packages/dsh-deals-butler/src/client/deal-board-view.ts'
import { CSS, SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import { find, findAll, hookReact, html, mount } from '../helpers/client-hooks.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (key: string): string => flatZh[key] ?? key
const tEn = (key: string): string => flatEn[key] ?? key

test('BUG-486/488/510: long-name wrapping, warn contrast token, and ledger dock title wrapping are in CSS', () => {
  assert.match(CSS, /\.dbt-v8-card-name\s*\{[^}]*overflow-wrap:\s*anywhere/, 'deal card name must wrap long unbroken names')
  assert.match(CSS, /\.dbt-v8-drawer-title\s*\{[^}]*overflow-wrap:\s*anywhere/, 'drawer title must wrap long unbroken names')
  assert.match(CSS, /\.dbt-v8-urgent-card\.is-warn \.dbt-v8-urgent-meta\s*\{[^}]*color:\s*#b45309/, 'light warn-card amount must use the measured accessible amber-700')
  assert.match(
    CSS,
    /body\[data-ds-dark-theme\] \.dbt-v8-urgent-card\.is-warn \.dbt-v8-urgent-meta[^{]*\{[^}]*--dsw-alias-state-warn-primary/,
    'dark warn-card amount must use the accessible real DSH dark warn token under body[data-ds-dark-theme]',
  )
  const dockTitleRule = /\.dbt-ledger-dock-title\s*\{([^}]*)\}/.exec(SHELL_CSS)?.[1] ?? ''
  assert.equal(dockTitleRule.includes('white-space: nowrap'), false, 'EN Data & Rules dock title must not be clipped by nowrap')
  assert.match(dockTitleRule, /white-space:\s*normal/)
})

test('BUG-490: stage filter pills expose aria-pressed and exactly one is selected', () => {
  const ui = createUiPrimitives(hookReact as never)
  const { DealBoardHome } = createDealBoardViews(hookReact as never, ui)
  const mounted = mount(DealBoardHome, {
    t: tZh,
    board: rawSnapshot.dealBoard,
    snapshotData: rawSnapshot,
    onSelectDeal: () => {},
  })
  try {
    const pills = findAll(mounted.element, (node: any) => typeof node?.props?.className === 'string' && node.props.className.includes('dbt-v8-pill'))
    assert.ok(pills.length > 0, 'stage filter pills must render')
    assert.ok(pills.every((pill: any) => typeof pill.props['aria-pressed'] === 'boolean'), 'every filter pill must expose aria-pressed')
    assert.equal(pills.filter((pill: any) => pill.props['aria-pressed'] === true).length, 1, 'exactly one filter pill is pressed')
  } finally {
    mounted.unmount()
  }
})

test('BUG-507: EN drawer localizes engine verdictReason and risk detail instead of leaking Chinese', () => {
  const ui = createUiPrimitives(hookReact as never)
  const { DealBriefDrawer } = createDealBriefDrawer(hookReact as never, ui, { QuoteSandboxPanel: () => null })
  const deal = rawSnapshot.dealBoard.deals.find((item) => item.id === 'OPP-1101')
  assert.ok(deal)
  const mounted = mount(DealBriefDrawer, {
    t: tEn,
    deal,
    allDeals: rawSnapshot.dealBoard.deals,
    data: rawSnapshot,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })
  try {
    const text = html(mounted.element)
    assert.match(text, /True gross margin 8\.86%/)
    assert.match(text, /Amount changed from /)
    assert.equal(/真实毛利率|金额从|阶段从/.test(text), false, 'EN drawer must not show engine Chinese verdict/risk sentences')
  } finally {
    mounted.unmount()
  }

  for (const [id, expected] of [
    ['OPP-1102', ['Stalled progress', 'Last substantive contact was on']],
    ['OPP-1105', ['Stalled progress', 'Last substantive contact was on']],
    ['OPP-1103', ['Key contact lost', 'Key contact lost:']],
  ] as const) {
    const other = rawSnapshot.dealBoard.deals.find((item) => item.id === id)
    assert.ok(other, `${id} must exist`)
    const m = mount(DealBriefDrawer, {
      t: tEn,
      deal: other,
      allDeals: rawSnapshot.dealBoard.deals,
      data: rawSnapshot,
      qualifyOverrides: {},
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
    })
    try {
      const text = html(m.element)
      for (const needle of expected) assert.ok(text.includes(needle), `${id} EN drawer must contain ${needle}`)
      assert.equal(/进度停滞|竞品渗透|关键人失联|承诺泡沫|决策链缺口/.test(text), false, `${id} EN drawer leaked Chinese risk labels`)
    } finally {
      m.unmount()
    }
  }
})

test('BUG-508: EN lineage assumptions are localized (Quarter/Stage probabilities/Basis date)', () => {
  const ui = createUiPrimitives(hookReact as never)
  const { LineageCardView } = createCustomizationStudio(hookReact as never, ui)
  const mounted = mount(LineageCardView, { t: tEn, data: rawSnapshot })
  try {
    const text = html(mounted.element)
    assert.match(text, /Quarter: 2026Q4/)
    assert.match(text, /Stage probabilities \(bps\): Lead=1000/)
    assert.match(text, /Basis date: 2026-12-18/)
    assert.equal(/季度：|高置信在途：|不含税收入 =|底线毛利率/.test(text), false, 'EN lineage must not show Chinese assumptions')
  } finally {
    mounted.unmount()
  }
})

test('BUG-509: contract.csv has an English file title', () => {
  assert.equal(friendlyFileTitle('销售/合同.csv', 'table', true), 'Signed Contracts Ledger')
  assert.equal(friendlyFileTitle('销售/合同.csv', 'table', false), '已签合同台账')
  assert.equal(friendlyFileTitle('销售/合同回款计划.csv', 'table', true), 'Receivables Schedule')
})

test('BUG-511: EN evidence locators translate structured EvidenceLocator coordinates', () => {
  const docParagraph: EvidenceLocator = { kind: 'document', file: '原始资料/纪要.md', paragraph: 2 }
  const docLine: EvidenceLocator = { kind: 'document', file: '原始资料/纪要.md', line: 2 }
  const xlsxRow: EvidenceLocator = { kind: 'table', file: '销售/商机表.xlsx', format: 'xlsx', sheet: 'Pipeline', row: 2 }
  const csvRow: EvidenceLocator = { kind: 'table', file: '销售/商机表.csv', format: 'csv', row: 3 }
  const pdfPage: EvidenceLocator = { kind: 'pdf-page', file: '原始资料/标书.pdf', page: 7 }
  const remoteRow: EvidenceLocator = { kind: 'remote-excerpt', file: '销售/商机表.csv', provider: 'DingTalk', remoteKind: 'remote-table', row: 5 }
  const remoteParagraph: EvidenceLocator = { kind: 'remote-excerpt', file: '原始资料/纪要.md', provider: 'Feishu', remoteKind: 'remote-document', paragraph: 4 }
  const remoteDoc: EvidenceLocator = { kind: 'remote-excerpt', file: '原始资料/纪要.md', provider: 'WeCom', remoteKind: 'remote-document' }
  const snapLoc: EvidenceLocator = { kind: 'snapshot', file: '快照/2026-12-11.json', opportunityId: 'OPP-1101' }

  assert.equal(localizeEvidenceLocator(docParagraph, tEn), 'Paragraph 2')
  assert.equal(localizeEvidenceLocator(docLine, tEn), 'Line 2')
  assert.equal(localizeEvidenceLocator(xlsxRow, tEn), 'Sheet "Pipeline" · row 2')
  assert.equal(localizeEvidenceLocator(csvRow, tEn), 'Line 3')
  assert.equal(localizeEvidenceLocator(pdfPage, tEn), 'PDF page 7')
  assert.equal(localizeEvidenceLocator(remoteRow, tEn), 'DingTalk · row 5')
  assert.equal(localizeEvidenceLocator(remoteParagraph, tEn), 'Feishu · paragraph 4')
  assert.equal(localizeEvidenceLocator(remoteDoc, tEn), 'WeCom · cached excerpt')
  assert.equal(localizeEvidenceLocator(snapLoc, tEn), 'opportunities.OPP-1101')
  assert.equal(localizeEvidenceLocator(docParagraph, tZh), '第 2 段')
  assert.equal(localizeEvidenceLocator(pdfPage, tZh), 'PDF 第 7 页')
})

test('Wave 4 mutation proof: mutating Chinese prose fields never leaks CJK into EN drawer/lineage chrome', () => {
  interface MutableNode {
    props?: { className?: string }
    type?: unknown
  }
  const cloned = structuredClone(rawSnapshot)
  const mutatedDeals = cloned.dealBoard.deals.map((item) => {
    if (item.id !== 'OPP-1101') return item
    return {
      ...item,
      ...(item.quoteSummary ? { quoteSummary: { ...item.quoteSummary, verdictReason: '已篡改的中文毛利文案' } } : {}),
      risks: item.risks.map((risk) => ({ ...risk, label: '已篡改的风险标签', detail: '已篡改的风险详情文案' })),
      evidences: item.evidences.map((ev) => ({ ...ev, locator: '已篡改的定位文案' })),
    }
  })
  const deal = mutatedDeals.find((item) => item.id === 'OPP-1101')
  assert.ok(deal)
  const mutated = {
    ...cloned,
    dealBoard: { ...cloned.dealBoard, deals: mutatedDeals },
    overview: { ...cloned.overview, assumptions: ['已篡改的概览假设文案'] },
    health: { ...cloned.health, assumptions: ['已篡改的健康假设文案'] },
    quotes: { ...cloned.quotes, assumptions: ['已篡改的报价假设文案'] },
  }

  const ui = createUiPrimitives(hookReact as never)
  const { DealBriefDrawer } = createDealBriefDrawer(hookReact as never, ui, { QuoteSandboxPanel: () => null })
  const drawerMounted = mount(DealBriefDrawer, {
    t: tEn,
    deal,
    allDeals: mutated.dealBoard.deals,
    data: mutated,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  })
  try {
    const fullText = html(drawerMounted.element)
    assert.equal(fullText.includes('已篡改'), false, 'EN drawer must ignore mutated Chinese prose fields')
    const verdictBox = find(drawerMounted.element, (n: MutableNode) => typeof n?.props?.className === 'string' && n.props.className.includes('dbt-v8-verdict-box'))
    assert.ok(verdictBox)
    const verdictText = html(verdictBox)
    assert.match(verdictText, /True gross margin 8\.86%/)
    assert.equal(/[\u4e00-\u9fff]/.test(verdictText), false, `EN verdict box leaked CJK: ${verdictText}`)

    const tiles = findAll(drawerMounted.element, (n: MutableNode) => n?.props?.className === 'dbt-v8-fact-tile')
    assert.ok(tiles.length >= 3)
    const riskTileText = html(tiles[2])
    assert.match(riskTileText, /Amount rose, stage flat/)
    assert.match(riskTileText, /Amount changed from /)
    assert.equal(/[\u4e00-\u9fff]/.test(riskTileText), false, `EN risk fact tile leaked CJK: ${riskTileText}`)

    const evMetas = findAll(drawerMounted.element, (n: MutableNode) => n?.props?.className === 'dbt-v8-ev-meta')
    assert.ok(evMetas.length > 0)
    for (const meta of evMetas) {
      const metaText = html(meta)
      assert.equal(/[\u4e00-\u9fff]/.test(metaText), false, `EN evidence meta leaked CJK: ${metaText}`)
    }

    const kvLabels = findAll(drawerMounted.element, (n: MutableNode) => n?.type === 'em')
    assert.ok(kvLabels.length > 0)
    for (const em of kvLabels) {
      const emText = html(em)
      assert.equal(/[\u4e00-\u9fff]/.test(emText), false, `EN evidence field label leaked CJK: ${emText}`)
    }
  } finally {
    drawerMounted.unmount()
  }

  const { LineageCardView } = createCustomizationStudio(hookReact as never, ui)
  const lineageMounted = mount(LineageCardView, { t: tEn, data: mutated })
  try {
    const fullText = html(lineageMounted.element)
    assert.equal(fullText.includes('已篡改'), false, 'EN lineage view must ignore mutated Chinese assumptions')
    const cards = findAll(lineageMounted.element, (n: MutableNode) => n?.type === 'section' && n?.props?.className === 'dbt-lineage-card')
    const assumptionsCard = cards.find((card: unknown) => html(card).includes('Calculation assumptions'))
    assert.ok(assumptionsCard, 'Assumptions card must render')
    const assumptionsText = html(assumptionsCard)
    assert.match(assumptionsText, /Quarter: 2026Q4/)
    assert.match(assumptionsText, /Basis date: 2026-12-18/)
    assert.equal(/[\u4e00-\u9fff]/.test(assumptionsText), false, `EN assumptions card leaked CJK: ${assumptionsText}`)
  } finally {
    lineageMounted.unmount()
  }
})
