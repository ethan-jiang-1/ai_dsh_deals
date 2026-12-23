---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-274：deal-canvas五形态13个滑块窄于引擎合法域，拖动夹断并翻转结论

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 客户端控件与引擎合法域差分）

## 症状
BUG-179 仅修复了 `time-material.scaleBps`，其余 5 个带滑块形态（`fixed-delivery`、`trade-epc`、`recurring-saas`、`time-material`、`general-fallback`）仍有 13 处 `<input type="range">` 硬编码范围窄于引擎合法域，浏览器会静默夹断合法基线并翻转判定（例如 `trade-epc.supplierPayDays=365` 从 `能接` 翻成 `有条件接`，`time-material.discountBps=5000` 从 `不能接` 翻成 `有条件接`）。

## 分诊与授权
- 严重级：P1 — 合法报价在画布中拖动即被静默夹断并反转经营结论
- 表面 / 边界：client 面板（`deal-canvas-view.ts:433..507`） / ② 行为
- DSH 不变量：不适用（客户端↔引擎口径一致）
- 触及面：公共行为 / 画布交互
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`
边界：`packages/dsh-deals-butler/src/client/deal-canvas-view.ts:433,435,436,446,447,455,456,457,465,466,467,507` — 实际输出：
```text
FAIL fixed-delivery.warrantyYears=25: value=25 range=[0, 8] clamped=8 verdict: 有条件接->有条件接 margin: 3609->7009
FAIL fixed-delivery.fundingDays=1000: value=1000 range=[0, 365] clamped=365 verdict: 有条件接->有条件接 margin: 6804->7726
FAIL fixed-delivery.quoteAmountCents=0: value=0 range=[100000, 1100000] clamped=100000 verdict: 不能接->不能接 margin: null->-1262467
FAIL trade-epc.customerPayDays=500: value=500 range=[0, 360] clamped=360 verdict: 有条件接->有条件接 margin: 1001->1278
FAIL trade-epc.supplierPayDays=365: value=365 range=[0, 180] clamped=180 verdict: 能接->有条件接 margin: 1932->1565
FAIL recurring-saas.discountBps=7000: value=7000 range=[0, 5000] clamped=5000 verdict: 有条件接->有条件接 margin: 5255->6552
FAIL recurring-saas.contractYears=8: value=8 range=[1, 5] clamped=5 verdict: 有条件接->有条件接 margin: 8382->8068
FAIL recurring-saas.onboardingFeeCents=80_000_000 (cost=20_000_000): value=80000000 range=[0, 50000000] clamped=50000000 verdict: 能接->能接 margin: 7821->7479
FAIL time-material.discountBps=5000: value=5000 range=[0, 3000] clamped=3000 verdict: 不能接->有条件接 margin: -1236->1955
FAIL time-material.idleRateBps=3500: value=3500 range=[0, 2500] clamped=2500 verdict: 有条件接->有条件接 margin: 1771->2858
FAIL time-material.billingCycleDays=270 (and =7): value=270 range=[15, 180] clamped=180 verdict: 有条件接->有条件接 margin: 4163->4267
FAIL time-material.billingCycleDays=7: value=7 range=[15, 180] clamped=15 verdict: 有条件接->有条件接 margin: 4349->4348
FAIL general-fallback.knownFundingDays=400: value=400 range=[0, 240] clamped=240 verdict: 有条件接->有条件接 margin: 3010->3233
```

## 根因（假设 → 已证）
BUG-179 仅作实例修（只扩了 `scaleBps`），未从引擎合法域或包含 `base` 的动态包络推导全部滑块边界。

## 牵出的失败类
同机制第 2 次（BUG-179 同族全量残留）｜处置：本轮仅建卡，待修阶段宜类修。

## 修法

Expanded slider bounds across all archetypes (fixed-delivery, trade-epc, recurring-saas, time-material, milestone-mfg, composite, general-fallback) to cover engine legal domains and dynamically envelop base/current values, plus alignedStep() to prevent browser step-snapping off baseline. Also verified negative vendorRebate (BUG-249) renders with a single minus and positive bar width.

## 修复判据

- All 13 slider cases from BUG-274 satisfy min <= value <= max and (value - min) % step === 0 with zero clamping or verdict flip.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/deal-canvas.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: fixed.warrantyYears=25: 25 outside slider [0, 8]"
  },
  "green": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/deal-canvas.client.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/deal-canvas.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: fixed.warrantyYears=25: 25 outside slider [0, 8]"
  },
  "green": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/deal-canvas.client.test.ts"
  }
}
```
