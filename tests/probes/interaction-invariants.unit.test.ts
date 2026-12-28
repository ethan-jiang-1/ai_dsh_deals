import test from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateContrastThresholdOracle,
  evaluateEmptySvgOracle,
  evaluateHorizontalOverflowOracle,
  evaluateScrollabilityOracle,
  evaluateViewportAndClipOracle,
} from '../../probes/e2e/oracles.ts'

test('evaluateScrollabilityOracle fails when an overflowing container refuses wheel scrolling', () => {
  const stuck = evaluateScrollabilityOracle([
    { selector: '.scroll-body', scrollHeight: 1600, clientHeight: 600, before: 0, afterDown: 0, afterUp: 0 },
  ])
  assert.equal(stuck.ok, false)
  assert.match(stuck.summary, /\.scroll-body/)

  const noReturn = evaluateScrollabilityOracle([
    { selector: '.scroll-body', scrollHeight: 1600, clientHeight: 600, before: 0, afterDown: 240, afterUp: 240 },
  ])
  assert.equal(noReturn.ok, false)

  const ok = evaluateScrollabilityOracle([
    { selector: '.scroll-body', scrollHeight: 1600, clientHeight: 600, before: 0, afterDown: 240, afterUp: 0 },
    { selector: '.short-pane', scrollHeight: 300, clientHeight: 600, before: 0, afterDown: 0, afterUp: 0 },
  ])
  assert.equal(ok.ok, true)

  const emptyRejected = evaluateScrollabilityOracle([], 8, { requireChecked: true })
  assert.equal(emptyRejected.ok, false, 'empty sample list must fail when requireChecked=true')

  const noOverflowRejected = evaluateScrollabilityOracle(
    [{ selector: '.short-pane', scrollHeight: 300, clientHeight: 600, before: 0, afterDown: 0, afterUp: 0 }],
    8,
    { requireChecked: true, requireOverflow: true },
  )
  assert.equal(noOverflowRejected.ok, false, 'zero overflowing containers must fail when requireOverflow=true')
})

test('evaluateViewportAndClipOracle catches off-viewport, zero-area, and ancestor-clipped elements', () => {
  const offscreen = evaluateViewportAndClipOracle([
    {
      selector: '[data-testid="composer"]',
      present: true,
      width: 600,
      height: 80,
      left: 200,
      top: 900,
      right: 800,
      bottom: 980,
      viewportWidth: 1346,
      viewportHeight: 779,
      clippedBy: null,
    },
  ])
  assert.equal(offscreen.ok, false)
  assert.match(offscreen.summary, /viewport|composer/i)

  const clipped = evaluateViewportAndClipOracle([
    {
      selector: '.dbt-btn-primary',
      present: true,
      width: 120,
      height: 36,
      left: 40,
      top: 40,
      right: 160,
      bottom: 76,
      viewportWidth: 1346,
      viewportHeight: 779,
      clippedBy: '.dbt-overlay',
    },
  ])
  assert.equal(clipped.ok, false)
  assert.match(clipped.summary, /clipped|dbt-overlay/i)

  const clean = evaluateViewportAndClipOracle([
    {
      selector: '.dbt-btn-primary',
      present: true,
      width: 120,
      height: 36,
      left: 40,
      top: 40,
      right: 160,
      bottom: 76,
      viewportWidth: 1346,
      viewportHeight: 779,
      clippedBy: null,
    },
  ])
  assert.equal(clean.ok, true)
})

test('evaluateEmptySvgOracle catches visible zero-primitive or zero-area svgs', () => {
  const empty = evaluateEmptySvgOracle([
    { label: 'sidebar.panellist', width: 16, height: 16, primitiveCount: 0 },
  ])
  assert.equal(empty.ok, false)
  assert.match(empty.summary, /sidebar\.panellist/)

  const zeroArea = evaluateEmptySvgOracle([
    { label: 'icon-btn', width: 0, height: 16, primitiveCount: 2 },
  ])
  assert.equal(zeroArea.ok, false)

  const ok = evaluateEmptySvgOracle([
    { label: 'sidebar.panellist', width: 16, height: 16, primitiveCount: 3 },
  ])
  assert.equal(ok.ok, true)
})

test('evaluateContrastThresholdOracle rejects 1.04:1 / 2.33:1 / 3.13:1 and empty samples', () => {
  assert.equal(evaluateContrastThresholdOracle([]).ok, false)
  for (const badRatio of [1.04, 2.33, 3.13, 4.49]) {
    const res = evaluateContrastThresholdOracle([
      { selector: '.dbt-ac-card .dbt-btn', text: '暂不处理', fg: 'rgb(53,54,56)', bg: 'rgb(53,54,56)', ratio: badRatio },
    ])
    assert.equal(res.ok, false, `ratio ${badRatio} must fail AA 4.5:1`)
  }
  const pass = evaluateContrastThresholdOracle([
    { selector: '.dbt-ac-card .dbt-btn', text: '暂不处理', fg: 'rgb(240,240,240)', bg: 'rgb(30,30,34)', ratio: 11.2 },
  ])
  assert.equal(pass.ok, true)
})

test('evaluateHorizontalOverflowOracle rejects overflow and mobile drawer occluded by bottom nav', () => {
  assert.equal(
    evaluateHorizontalOverflowOracle({ scrollWidth: 420, clientWidth: 390, mobileDrawerZ: 60, mobileNavZ: 40 }).ok,
    false,
  )
  assert.equal(
    evaluateHorizontalOverflowOracle({ scrollWidth: 390, clientWidth: 390, mobileDrawerZ: 30, mobileNavZ: 40 }).ok,
    false,
  )
  assert.equal(
    evaluateHorizontalOverflowOracle({ scrollWidth: 390, clientWidth: 390, mobileDrawerZ: 60, mobileNavZ: 40 }).ok,
    true,
  )
  assert.equal(
    evaluateHorizontalOverflowOracle({ scrollWidth: 1346, clientWidth: 1346 }).ok,
    true,
  )
})
