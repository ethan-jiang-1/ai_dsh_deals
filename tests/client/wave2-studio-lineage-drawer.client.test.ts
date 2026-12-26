import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildArchetypeProjection } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { ARCHETYPE_THRESHOLD_LIMITS } from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { createArchetypeHubView } from '../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts'
import { createCustomizationStudio } from '../../packages/dsh-deals-butler/src/client/customization-view.ts'
import { createEvidenceWorkbench } from '../../packages/dsh-deals-butler/src/client/evidence-workbench.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DATA_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DATA_DIR, { asOf: '2026-12-24', demo: true })
const baseProjection = await buildArchetypeProjection(DEMO_DATA_DIR)

const flatZh = flattenLocale(zh) as Readonly<Record<string, string>>
const flatEn = flattenLocale(en) as Readonly<Record<string, string>>
const tZh = (k: string): string => flatZh[k] ?? k
const tEn = (k: string): string => flatEn[k] ?? k

interface ElementLike {
  readonly type?: unknown
  readonly props?: Readonly<Record<string, unknown>>
}

function asEl(node: unknown): ElementLike {
  return node as ElementLike
}

function cloneWithOverrideHistory<T extends typeof baseProjection>(proj: T): T {
  const first = proj.blueprints[0]
  return {
    ...proj,
    blueprints: [
      {
        ...first,
        customized: true,
        overrideHistory: {
          hasOverrides: true,
          canUndo: true,
          historyCount: 1,
          lastSavedAt: '2026-12-24T00:00:00Z',
        },
      },
      ...proj.blueprints.slice(1),
    ],
  }
}

test('BUG-447: CustomizationStudio syncs tab when initialTab changes while preserving onlyTab and manual tab switches', () => {
  const ui = createUiPrimitives(hookReact)
  const Hub = createArchetypeHubView(hookReact as never, ui)
  const { CustomizationStudio, LineageCardView } = createCustomizationStudio(hookReact as never, ui, () => null, Hub)
  const onArchetypesUpdated = () => {}

  // Starts on lineage, then parent promotes initialTab -> 'rules' (shared-mode studio button click while mounted)
  const view = mount(CustomizationStudio, {
    t: tZh,
    data: { ...rawSnapshot, asOf: '2025-03-15' },
    initialTab: 'lineage',
    onArchetypesUpdated,
  })
  assert.ok(find(view.element, (n) => asEl(n).type === LineageCardView), 'initial lineage tab must render LineageCardView')
  assert.equal(find(view.element, (n) => asEl(n).type === Hub), null)

  view.setProps({
    t: tZh,
    data: { ...rawSnapshot, asOf: '2025-03-15' },
    initialTab: 'rules',
    onArchetypesUpdated,
  })
  const hubEl = find(view.element, (n) => asEl(n).type === Hub) as ElementLike | null
  assert.ok(hubEl, 'updating initialTab from lineage to rules must switch to ArchetypeHubView')
  assert.equal(hubEl.props?.canPersistOverrides, false, 'shared mode must stay read-only')
  assert.equal(hubEl.props?.onArchetypesUpdated, onArchetypesUpdated, 'onArchetypesUpdated must forward to ArchetypeHubView')
  assert.equal(hubEl.props?.asOf, '2025-03-15', 'asOf from data must forward to ArchetypeHubView')

  // Negative/complementary: onlyTab locks the view even when initialTab flips
  const lockedView = mount(CustomizationStudio, {
    t: tZh,
    data: rawSnapshot,
    initialTab: 'lineage',
    onlyTab: 'lineage',
  })
  assert.ok(find(lockedView.element, (n) => asEl(n).type === LineageCardView))
  lockedView.setProps({
    t: tZh,
    data: rawSnapshot,
    initialTab: 'rules',
    onlyTab: 'lineage',
  })
  assert.ok(find(lockedView.element, (n) => asEl(n).type === LineageCardView), 'onlyTab=lineage must ignore initialTab changes')
  assert.equal(find(lockedView.element, (n) => asEl(n).type === Hub), null)

  // Complementary: manual user tab switch survives parent re-render with unchanged initialTab
  const manualView = mount(CustomizationStudio, {
    t: tZh,
    data: rawSnapshot,
    initialTab: 'lineage',
    onArchetypesUpdated,
  })
  const rulesTabBtn = find(manualView.element, (n) => {
    const props = asEl(n).props
    return props?.role === 'tab' && props?.children === tZh('studioTabRules')
  }) as ElementLike | null
  assert.ok(rulesTabBtn)
  manualView.act(() => {
    const onClick = rulesTabBtn.props?.onClick as (() => void) | undefined
    onClick?.()
  })
  assert.ok(find(manualView.element, (n) => asEl(n).type === Hub), 'clicking rules tab must open ArchetypeHubView')
  manualView.setProps({
    t: tZh,
    data: rawSnapshot,
    initialTab: 'lineage',
    onArchetypesUpdated,
  })
  assert.ok(find(manualView.element, (n) => asEl(n).type === Hub), 'unchanged initialTab must not snap user back from manual tab choice')
})

test('BUG-448: DataDrawer and LineageCardView both include dealBoard.unknowns and contract-level L1 docs via shared snapshot-summary', () => {
  const ui = createUiPrimitives(hookReact)
  const { DataDrawer, collectSources } = createEvidenceWorkbench(hookReact as never, ui)
  const { LineageCardView } = createCustomizationStudio(hookReact as never, ui)

  const sentinelUnknown = 'DEALBOARD_ONLY_UNKNOWN_SENTINEL'
  const sentinelDocFile = '原始资料/补充协议-SENTINEL.md'
  const nonL1DocFile = '派生/忽略文档-NON-L1.md'
  const tableEvFile = '表格/商机-NOT-DOC.csv'
  const snapshotData = {
    ok: true,
    demo: true,
    asOf: '2026-12-24',
    quarter: '2026Q4',
    generatedAt: '2026-12-24T08:00:00Z',
    dataDir: DEMO_DATA_DIR,
    overview: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
    health: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
    quotes: { sources: { read: [], skipped: [] }, unknowns: [], assumptions: [] },
    dealBoard: {
      unknowns: [{ item: sentinelUnknown, reason: '商机行解析异常', needed: '核对原始表' }],
      deals: [
        {
          evidences: [
            { kind: 'document', origin: 'l1', sourceType: 'document', file: sentinelDocFile },
            { kind: 'document', origin: 'derived', sourceType: 'document', file: nonL1DocFile },
            { kind: 'table', origin: 'l1', file: tableEvFile },
          ],
        },
      ],
    },
  }

  const drawerHtmlZh = html(mount(DataDrawer, { t: tZh, data: snapshotData }).element)
  const lineageHtmlZh = html(mount(LineageCardView, { t: tZh, data: snapshotData }).element)
  const drawerHtmlEn = html(mount(DataDrawer, { t: tEn, data: snapshotData }).element)
  const lineageHtmlEn = html(mount(LineageCardView, { t: tEn, data: snapshotData }).element)

  // Both drawers surface dealBoard.unknowns with the new localized heading
  assert.ok(drawerHtmlZh.includes(sentinelUnknown), 'DataDrawer must display dealBoard.unknowns sentinel')
  assert.ok(lineageHtmlZh.includes(sentinelUnknown), 'LineageCardView must display dealBoard.unknowns sentinel')
  assert.ok(drawerHtmlZh.includes(tZh('v8.dealBoardUnknownsHeading')), 'DataDrawer must display zh dealBoard unknowns heading')
  assert.ok(lineageHtmlZh.includes(tZh('v8.dealBoardUnknownsHeading')), 'LineageCardView must display zh dealBoard unknowns heading')
  assert.ok(drawerHtmlEn.includes(tEn('v8.dealBoardUnknownsHeading')), 'DataDrawer must display en dealBoard unknowns heading')
  assert.ok(lineageHtmlEn.includes(tEn('v8.dealBoardUnknownsHeading')), 'LineageCardView must display en dealBoard unknowns heading')

  // Both drawers surface contract-level L1 document evidences from dealBoard.deals[].evidences
  assert.ok(drawerHtmlZh.includes(sentinelDocFile), 'DataDrawer must display contract-level L1 document')
  assert.ok(lineageHtmlZh.includes(sentinelDocFile), 'LineageCardView must display contract-level L1 document')
  // Negative filter: non-L1 docs and non-document table rows must NOT be pulled in
  assert.equal(drawerHtmlZh.includes(nonL1DocFile), false, 'non-L1 document must not be added from dealBoard evidences')
  assert.equal(lineageHtmlZh.includes(nonL1DocFile), false, 'non-L1 document must not be added from dealBoard evidences')
  assert.equal(drawerHtmlZh.includes(tableEvFile), false, 'table evidence must not be added from dealBoard evidences')
  assert.equal(lineageHtmlZh.includes(tableEvFile), false, 'table evidence must not be added from dealBoard evidences')

  // Legacy collectSources export from createEvidenceWorkbench stays backed by shared aggregator
  const collected = collectSources(snapshotData)
  assert.ok(collected.read.some((item: { readonly file?: string }) => item.file === sentinelDocFile))

  // Empty state: no spurious unknowns section in LineageCardView, placeholder dash in DataDrawer
  const emptySnapshot = {
    ...snapshotData,
    dealBoard: { unknowns: [], deals: [] },
  }
  const emptyDrawer = html(mount(DataDrawer, { t: tZh, data: emptySnapshot }).element)
  const emptyLineage = html(mount(LineageCardView, { t: tZh, data: emptySnapshot }).element)
  assert.equal(emptyDrawer.includes(tZh('v8.dealBoardUnknownsHeading')), false)
  assert.equal(emptyLineage.includes(tZh('v8.dealBoardUnknownsHeading')), false)
  assert.equal(emptyLineage.includes(tZh('unknowns')), false)

  // Class-level seam guard: neither module keeps a local duplicated V1-only collector loop
  const workbenchSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/evidence-workbench.ts'), 'utf8')
  const customSrc = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/customization-view.ts'), 'utf8')
  for (const [name, src] of [['evidence-workbench.ts', workbenchSrc], ['customization-view.ts', customSrc]] as const) {
    assert.match(src, /from '\.\/snapshot-summary\.ts'/, `${name} must import shared snapshot-summary aggregator`)
    assert.match(src, /collectSnapshotSources/, `${name} must use collectSnapshotSources`)
    assert.match(src, /collectSnapshotUnknownGroups/, `${name} must use collectSnapshotUnknownGroups`)
    assert.doesNotMatch(src, /function collectCategorizedSources/, `${name} must not keep duplicated collectCategorizedSources`)
    assert.doesNotMatch(src, /function collectSources\b/, `${name} must not keep duplicated local collectSources`)
    assert.doesNotMatch(src, /part\?\.sources\?\.read/, `${name} must not loop over V1 sources.read directly`)
  }
})

test('BUG-452: ArchetypeHubView threads valid asOf to override save/undo/reset POST URLs and ignores invalid asOf values', async () => {
  const ui = createUiPrimitives(hookReact)
  const Hub = createArchetypeHubView(hookReact as never, ui)
  const { CustomizationStudio, RulesStudioView } = createCustomizationStudio(hookReact as never, ui, () => null, Hub)
  const calls: string[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async (url: string | URL | Request) => {
    calls.push(String(url))
    return new Response(JSON.stringify({ ok: true, ledgerSignature: 'sig-2025' }), { status: 200 })
  }) as never

  try {
    const flushAsync = () => new Promise<void>((r) => setImmediate(r))
    const proj = cloneWithOverrideHistory(baseProjection)
    const view = mount(Hub, { t: tZh, projection: proj, asOf: '2025-03-15', canPersistOverrides: true })
    view.act(() => find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
    const input = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps')
    view.act(() => input.props.onChange({ target: { value: '14' } }))
    view.act(() => { void find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-save-btn').props.onClick() })
    await flushAsync()
    await flushAsync()
    view.rerender()
    view.act(() => { void find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-undo-btn').props.onClick() })
    await flushAsync()
    await flushAsync()
    view.rerender()
    view.act(() => { void find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-reset-btn').props.onClick() })
    await flushAsync()
    await flushAsync()

    assert.deepEqual(calls, [
      '/deals-butler/archetype-override?asOf=2025-03-15',
      '/deals-butler/archetype-override/reset?asOf=2025-03-15',
      '/deals-butler/archetype-override/reset?asOf=2025-03-15',
    ])

    // RulesStudioView (used by ConfigHubView which passes data: snapshot without standalone asOf prop) forwards data.asOf
    const rulesView = mount(RulesStudioView, {
      t: tZh,
      data: { ...rawSnapshot, asOf: '2025-03-15' },
      splitLayout: true,
    })
    const customEl = asEl(rulesView.element)
    assert.equal(customEl.type, CustomizationStudio, 'RulesStudioView must delegate to CustomizationStudio')
    const customView = mount(CustomizationStudio, customEl.props)
    const forwardedHub = find(customView.element, (n) => asEl(n).type === Hub) as ElementLike | null
    assert.ok(forwardedHub)
    assert.equal(forwardedHub.props?.asOf, '2025-03-15', 'RulesStudioView must forward data.asOf to ArchetypeHubView')

    // Negative / invalid asOf values must NEVER be appended to override POST URLs
    for (const badAsOf of [undefined, '', 'not-a-date', '2026-02-30', '2025-03-15&x=1']) {
      calls.length = 0
      const badView = mount(Hub, { t: tZh, projection: proj, asOf: badAsOf, canPersistOverrides: true })
      badView.act(() => find(badView.element, (n) => asEl(n).props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
      const badInput = find(badView.element, (n) => asEl(n).props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps')
      badView.act(() => badInput.props.onChange({ target: { value: '14' } }))
      badView.act(() => { void find(badView.element, (n) => asEl(n).props?.['data-testid'] === 'studio-save-btn').props.onClick() })
      await flushAsync()
      await flushAsync()
      badView.rerender()
      badView.act(() => { void find(badView.element, (n) => asEl(n).props?.['data-testid'] === 'studio-reset-btn').props.onClick() })
      await flushAsync()
      await flushAsync()
      assert.deepEqual(
        calls,
        ['/deals-butler/archetype-override', '/deals-butler/archetype-override/reset'],
        `invalid asOf=${String(badAsOf)} must omit query param`,
      )
    }
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('BUG-453: all 7 archetype sliders use usable interactive ranges while number inputs keep full validation limits', () => {
  const ui = createUiPrimitives(hookReact)
  const Hub = createArchetypeHubView(hookReact as never, ui)
  const view = mount(Hub, { t: tZh, projection: baseProjection, canPersistOverrides: true })
  view.act(() => find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-subtab-customize').props.onClick())

  // Audit EVERY threshold slider across ALL 7 archetypes
  for (const bp of baseProjection.blueprints) {
    view.act(() => find(view.element, (n) => asEl(n).props?.['data-testid'] === `archetype-card-${bp.id}`).props.onClick())
    const limits = ARCHETYPE_THRESHOLD_LIMITS[bp.id] ?? {}
    for (const [key, range] of Object.entries(limits)) {
      const slider = find(view.element, (n) => asEl(n).props?.['data-testid'] === `studio-slider-${bp.id}-${key}`) as ElementLike | null
      const numInput = find(view.element, (n) => asEl(n).props?.['data-testid'] === `arch-input-${bp.id}-${key}`) as ElementLike | null
      assert.ok(slider, `missing slider for ${bp.id}.${key}`)
      assert.ok(numInput, `missing number input for ${bp.id}.${key}`)

      const sMin = Number(slider.props?.min)
      const sMax = Number(slider.props?.max)
      const sVal = Number(slider.props?.value)
      const ratio = sMax > sMin ? (sVal - sMin) / (sMax - sMin) : 0
      assert.equal(sMin, range.min, `${bp.id}.${key} slider min must match range.min`)
      assert.ok(sMax <= range.max && sMax > sMin, `${bp.id}.${key} slider max (${sMax}) must stay within (min, range.max]`)
      assert.ok(sVal >= sMin && sVal <= sMax, `${bp.id}.${key} slider value (${sVal}) must sit inside [${sMin}, ${sMax}]`)
      assert.ok(ratio >= 0.01, `${bp.id}.${key} default sits at ${(ratio * 100).toFixed(4)}% (<1%) of track [min=${sMin}, max=${sMax}, val=${sVal}]`)

      // Validation input must retain full legal range (bps fields edit as percentage via parsePercentInputToBps)
      if (range.unit === 'bps') {
        assert.equal(numInput.props?.type, 'text', `${bp.id}.${key} bps input must edit as percentage text`)
      } else {
        assert.equal(Number(numInput.props?.min), range.min, `${bp.id}.${key} number input min must match validation range.min`)
        assert.equal(Number(numInput.props?.max), range.max, `${bp.id}.${key} number input max must match validation range.max`)
      }
    }
  }

  // Exact interactive scale checks + smooth expansion when a larger legal value is entered
  view.act(() => find(view.element, (n) => asEl(n).props?.['data-testid'] === 'archetype-card-trade-epc').props.onClick())
  let peakSlider = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-slider-trade-epc-peakCashCapCents') as ElementLike
  assert.equal(Number(peakSlider.props?.max), 5_000_000_000, 'peakCashCapCents default slider max should be ¥50M (5e9 cents)')
  assert.equal(Number(peakSlider.props?.step), 10_000_000, 'peakCashCapCents slider step should be ¥100k (1e7 cents)')
  const peakInput = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'arch-input-trade-epc-peakCashCapCents') as ElementLike
  view.act(() => (peakInput.props?.onChange as (ev: { target: { value: string } }) => void)({ target: { value: '8000000000' } }))
  peakSlider = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-slider-trade-epc-peakCashCapCents') as ElementLike
  assert.equal(Number(peakSlider.props?.max), 8_000_000_000, 'entering a larger legal value must expand slider max to cover curVal')
  assert.equal(Number(peakSlider.props?.value), 8_000_000_000)

  view.act(() => find(view.element, (n) => asEl(n).props?.['data-testid'] === 'archetype-card-fixed-delivery').props.onClick())
  let fundSlider = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-slider-fixed-delivery-fundingDaysAlert') as ElementLike
  assert.equal(Number(fundSlider.props?.max), 365, 'fundingDaysAlert default slider max should be 365 days')
  const fundInput = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'arch-input-fixed-delivery-fundingDaysAlert') as ElementLike
  view.act(() => (fundInput.props?.onChange as (ev: { target: { value: string } }) => void)({ target: { value: '600' } }))
  fundSlider = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-slider-fixed-delivery-fundingDaysAlert') as ElementLike
  assert.equal(Number(fundSlider.props?.max), 600, 'entering >365 days must expand fundingDaysAlert slider max smoothly')

  const warrantySlider = find(view.element, (n) => asEl(n).props?.['data-testid'] === 'studio-slider-fixed-delivery-maxStandardWarrantyYears') as ElementLike
  assert.equal(Number(warrantySlider.props?.max), 10, 'maxStandardWarrantyYears default slider max should be 10 years')
})
