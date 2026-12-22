/**
 * Repro: time-material 的 scaleBps 合法域 1000..50000（BUG-126 已把 base 与 patch clamp 对齐），
 * 但 deal-canvas 的规模滑块硬编码 min=5000 max=20000。合法 snapshot base=50000 时，
 * 数值标签显示 500%，<input type=range> 的真实 DOM value 被浏览器截到 20000（2x）——
 * 用户一碰滑块就从 5x 跳到 2x 以下。
 *
 * 证据面：源码直接加载 + react-dom/server 真渲染；并用本机 Chrome headless 复核了
 * `value=50000 max=20000` 的 sanitize 结果 valueAsNumber=20000。
 * 缺陷在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { serializeBoundedCanvasMeta } from '../../../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { createDealCanvasComponents } from '../../../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { createUiPrimitives } from '../../../../packages/dsh-deals-butler/src/client/helpers.ts'

const input: any = {
  archetypeId: 'time-material', dealId: 'DEAL-TM-412', title: '城商行数据中台 12 人驻场服务', customer: '江南城市商业银行',
  asOf: '2026-12-21',
  timeMaterial: {
    roles: [{ role: '高级架构师', count: 3, months: 6, monthlyRateCents: 3_600_000, monthlyCostCents: 2_500_000 }],
    scaleBps: 50000, discountBps: 1000, idleRateBps: 1200, billingCycleDays: 105,
    vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600, overtimeCappedFree: true,
    floorMarginBps: 2000, targetMarginBps: 3000,
  },
  unknowns: [], evidence: [],
}
const evaluated = evaluateDealEconomics(input, {})
assert.equal(evaluated.archetypeId, 'time-material')
const meta: any = serializeBoundedCanvasMeta({
  callId: 'c-tm-50000', asOf: '2026-12-21', ledgerSignature: '0123456789abcdef', dataDir: '/tmp/deals',
  evidenceRouteCompatible: true, input, evaluated,
})
assert.equal(meta.input.timeMaterial.scaleBps, 50000, 'fixture: legal base scaleBps=50000 survives the 8KiB canvas budget')

const ui: any = createUiPrimitives(React)
const { DealCanvasPanel } = createDealCanvasComponents(React, ui)
const html = renderToStaticMarkup(React.createElement(DealCanvasPanel, { t: (k: string) => k, meta, density: 'full' }))
const tag = html.match(/<input[^>]*id="lever-scaleBps"[^>]*>/)?.[0]
assert.ok(tag, 'time-material canvas must render the scaleBps range input')
const attr = (name: string) => tag!.match(new RegExp(`${name}="([^"]+)"`))?.[1]
assert.equal(attr('value'), '50000', 'fixture: slider value is the hydrated legal base')
assert.ok(Number(attr('max')) >= 50000,
  `deal-canvas scaleBps slider max=${attr('max')} clamps legal base 50000 (min=${attr('min')}, engine legal range 1000..50000; Chrome sanitizes this range input to valueAsNumber=20000)`)
assert.ok(Number(attr('min')) <= 1000, `scaleBps slider min=${attr('min')} also excludes legal base 1000`)
console.log('OK: time-material scaleBps slider covers the engine legal range')
