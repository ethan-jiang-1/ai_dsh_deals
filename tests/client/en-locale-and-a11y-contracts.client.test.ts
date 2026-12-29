import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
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

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (key: string): string => flatZh[key] ?? key
const tEn = (key: string): string => flatEn[key] ?? key
const render = (el: React.ReactElement): string => renderToStaticMarkup(el)

test('BUG-486/488/510: long-name wrapping, warn contrast token, and V10 retired dock / new hub & chip CSS', () => {
  assert.match(CSS, /\.dbt-v8-card-name\s*\{[^}]*overflow-wrap:\s*anywhere/, 'deal card name must wrap long unbroken names')
  assert.match(CSS, /\.dbt-v8-drawer-title\s*\{[^}]*overflow-wrap:\s*anywhere/, 'drawer title must wrap long unbroken names')
  assert.match(CSS, /\.dbt-v8-urgent-card\.is-warn \.dbt-v8-urgent-meta\s*\{[^}]*color:\s*#b45309/, 'light warn-card amount must use the measured accessible amber-700')
  assert.match(
    CSS,
    /body\[data-ds-dark-theme\] \.dbt-v8-urgent-card\.is-warn \.dbt-v8-urgent-meta[^{]*\{[^}]*--dsw-alias-state-warn-primary/,
    'dark warn-card amount must use the accessible real DSH dark warn token under body[data-ds-dark-theme]',
  )
  assert.equal(SHELL_CSS.includes('.dbt-ledger-dock'), false, 'V10 must retire obsolete .dbt-ledger-dock CSS')
  assert.equal(SHELL_CSS.includes('.dbt-hub-context-strip'), true, 'V10 must style .dbt-hub-context-strip in SHELL_CSS')
  assert.equal(SHELL_CSS.includes('.dbt-excluded-source-chip'), true, 'V10 must style .dbt-excluded-source-chip in SHELL_CSS')
})

test('BUG-490: stage filter pills expose aria-pressed and exactly one is selected', () => {
  const ui = createUiPrimitives(React as never)
  const { DealBoardHome } = createDealBoardViews(React as never, ui)
  const markup = render(React.createElement(DealBoardHome as (p: Parameters<typeof DealBoardHome>[0]) => React.ReactNode, {
    t: tZh,
    board: rawSnapshot.dealBoard,
    snapshotData: rawSnapshot,
    onSelectDeal: () => {},
  }))
  const pillTags = markup.match(/<button[^>]*class="[^"]*dbt-v8-pill[^"]*"[^>]*>/g) ?? []
  assert.ok(pillTags.length > 0, 'stage filter pills must render')
  assert.ok(pillTags.every((tag) => /aria-pressed="(?:true|false)"/.test(tag)), 'every filter pill must expose aria-pressed')
  assert.equal(pillTags.filter((tag) => tag.includes('aria-pressed="true"')).length, 1, 'exactly one filter pill is pressed')
})

test('BUG-507: EN drawer localizes engine verdictReason and risk detail instead of leaking Chinese', () => {
  const ui = createUiPrimitives(React as never)
  const { DealBriefDrawer } = createDealBriefDrawer(React as never, ui, { QuoteSandboxPanel: () => null })
  const Drawer = DealBriefDrawer as (props: Parameters<typeof DealBriefDrawer>[0]) => React.ReactNode
  const deal = rawSnapshot.dealBoard.deals.find((item) => item.id === 'OPP-1101')
  assert.ok(deal)
  const text = render(React.createElement(Drawer, {
    t: tEn,
    deal,
    allDeals: rawSnapshot.dealBoard.deals,
    data: rawSnapshot,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  }))
  assert.match(text, /True gross margin 8\.86%/)
  assert.match(text, /Amount changed from /)
  assert.equal(/真实毛利率|金额从|阶段从/.test(text), false, 'EN drawer must not show engine Chinese verdict/risk sentences')

  for (const [id, expected] of [
    ['OPP-1102', ['Stalled progress', 'Last substantive contact was on']],
    ['OPP-1105', ['Stalled progress', 'Last substantive contact was on']],
    ['OPP-1103', ['Key contact lost', 'Key contact lost:']],
  ] as const) {
    const other = rawSnapshot.dealBoard.deals.find((item) => item.id === id)
    assert.ok(other, `${id} must exist`)
    const otherText = render(React.createElement(Drawer, {
      t: tEn,
      deal: other,
      allDeals: rawSnapshot.dealBoard.deals,
      data: rawSnapshot,
      qualifyOverrides: {},
      onToggleQualify: () => {},
      onSelectDeal: () => {},
      onClose: () => {},
      onOpenEvidence: () => {},
    }))
    for (const needle of expected) assert.ok(otherText.includes(needle), `${id} EN drawer must contain ${needle}`)
    assert.equal(/进度停滞|竞品渗透|关键人失联|承诺泡沫|决策链缺口/.test(otherText), false, `${id} EN drawer leaked Chinese risk labels`)
  }
})

test('BUG-508: EN lineage assumptions are localized (Quarter/Stage probabilities/Basis date)', () => {
  const ui = createUiPrimitives(React as never)
  const { LineageCardView } = createCustomizationStudio(React as never, ui)
  const text = render(React.createElement(LineageCardView as React.FC<Record<string, unknown>>, { t: tEn, data: rawSnapshot }))
  assert.match(text, /Quarter: 2026Q4/)
  assert.match(text, /Stage probabilities \(bps\): Lead=1000/)
  assert.match(text, /Basis date: 2026-12-18/)
  assert.equal(/季度：|高置信在途：|不含税收入 =|底线毛利率/.test(text), false, 'EN lineage must not show Chinese assumptions')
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

  const ui = createUiPrimitives(React as never)
  const { DealBriefDrawer } = createDealBriefDrawer(React as never, ui, { QuoteSandboxPanel: () => null })
  const fullText = render(React.createElement(DealBriefDrawer as (props: Parameters<typeof DealBriefDrawer>[0]) => React.ReactNode, {
    t: tEn,
    deal,
    allDeals: mutated.dealBoard.deals,
    data: mutated,
    qualifyOverrides: {},
    onToggleQualify: () => {},
    onSelectDeal: () => {},
    onClose: () => {},
    onOpenEvidence: () => {},
  }))
  assert.equal(fullText.includes('已篡改'), false, 'EN drawer must ignore mutated Chinese prose fields')
  const extractBalancedDiv = (html: string, marker: string, startOffset = 0): { readonly slice: string; readonly nextIndex: number } | null => {
    const markerIdx = html.indexOf(marker, startOffset)
    if (markerIdx < 0) return null
    const openIdx = html.lastIndexOf('<div', markerIdx)
    if (openIdx < 0) return null
    const tagRe = /<\/?div\b[^>]*>/g
    tagRe.lastIndex = openIdx
    let depth = 0
    for (let m = tagRe.exec(html); m !== null; m = tagRe.exec(html)) {
      depth += m[0].startsWith('</') ? -1 : 1
      if (depth === 0) return { slice: html.slice(openIdx, tagRe.lastIndex), nextIndex: tagRe.lastIndex }
    }
    return null
  }
  const verdictBox = extractBalancedDiv(fullText, 'dbt-v8-verdict-box')
  assert.ok(verdictBox, 'verdict box must render')
  assert.match(verdictBox.slice, /True gross margin 8\.86%/)
  assert.equal(/[\u4e00-\u9fff]/.test(verdictBox.slice), false, `EN verdict box leaked CJK: ${verdictBox.slice}`)

  const tileSlices: string[] = []
  for (let pos = 0; ;) {
    const found = extractBalancedDiv(fullText, 'class="dbt-v8-fact-tile"', pos)
    if (!found) break
    tileSlices.push(found.slice)
    pos = found.nextIndex
  }
  assert.ok(tileSlices.length >= 3)
  assert.match(tileSlices[2], /Amount rose, stage flat/)
  assert.match(tileSlices[2], /Amount changed from /)
  assert.equal(/[\u4e00-\u9fff]/.test(tileSlices[2]), false, `EN risk fact tile leaked CJK: ${tileSlices[2]}`)

  const evMetas = fullText.match(/class="dbt-v8-ev-meta"[^>]*>[\s\S]*?<\/div>/g) ?? []
  assert.ok(evMetas.length > 0)
  for (const metaText of evMetas) {
    assert.equal(/[\u4e00-\u9fff]/.test(metaText), false, `EN evidence meta leaked CJK: ${metaText}`)
  }

  const emLabels = fullText.match(/<em>[\s\S]*?<\/em>/g) ?? []
  assert.ok(emLabels.length > 0)
  for (const emText of emLabels) {
    assert.equal(/[\u4e00-\u9fff]/.test(emText), false, `EN evidence field label leaked CJK: ${emText}`)
  }

  const { LineageCardView } = createCustomizationStudio(React as never, ui)
  const lineageText = render(React.createElement(LineageCardView as React.FC<Record<string, unknown>>, { t: tEn, data: mutated }))
  assert.equal(lineageText.includes('已篡改'), false, 'EN lineage view must ignore mutated Chinese assumptions')
  assert.match(lineageText, /Calculation assumptions/)
  assert.match(lineageText, /Quarter: 2026Q4/)
  assert.match(lineageText, /Basis date: 2026-12-18/)
  const assumptionsMatch = /Calculation assumptions[\s\S]*?<\/section>/.exec(lineageText)
  assert.ok(assumptionsMatch, 'Assumptions card must render')
  assert.equal(/[\u4e00-\u9fff]/.test(assumptionsMatch[0]), false, `EN assumptions card leaked CJK: ${assumptionsMatch[0]}`)
})
