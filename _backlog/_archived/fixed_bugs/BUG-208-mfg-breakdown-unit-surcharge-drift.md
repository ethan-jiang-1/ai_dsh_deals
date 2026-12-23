---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-208：milestone-mfg breakdown 的「税费与融资」行用单台舍入的 unitSurcharge×qty，breakdown 合计 ≠ revExVat

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 同一事实两出口：整单 orderSurcharge 与 breakdown 行 unitSurcharge×qty 对拍，小批量下 breakdown 合计与 revExVat 差 1 分起

## 症状

milestone-mfg 的 breakdown「税费与融资」行用 unitSurcharge × qty（单台先舍入）而不是已算好的整单 orderSurcharge：orderQty=2、unitPriceCents=100、scrap=0、nre=0、vat=1300、surcharge=1200 时 revExVat=177，breakdown taxAndFinancing=4，breakdown 四项合计=178（delta +1）。随机样本 2264/3000 有 drift，可达数千分；netProfit/margin 用的是正确 orderSurcharge，不影响 verdict。

## 分诊与授权

- 严重级：P2 — 结构分解展示层数字与整单合计不一致（同一事实多出口），不改 verdict。
- 表面 / 边界：engine milestone-mfg breakdown / ② 行为
- DSH 不变量：同一事实一个 owner
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-D-mfg-breakdown.ts（lead 复跑 exit 0）：

  revExVat=177n，breakdown taxAndFinancing:4，breakdown sum=178n（delta +1）
  unitSurcharge*qty=4n

期望：breakdown 合计 == revExVat 177（orderSurcharge 是 3）。

## 根因（假设 → 已证）

deal-economics-core.ts:1256 的 taxAndFinancing 用 unitSurcharge * qtyBig + nreSurcharge + totalFinancing；:1170-1171 已算出 orderSurcharge 却没用。unitSurcharge 只是 presentation allocation（:1186 注释）。

## 牵出的失败类

mfg 单台舍入 breakdown 第 2 次｜BUG-134 残留｜处置：待用户决定修复。


## 修法

evalMilestoneMfg 的 breakdown taxAndFinancing 行改用整单 orderSurcharge 替代 unitSurcharge * qtyBig。

## 修复判据

milestone-mfg breakdown 各项之和严格等于 revExVatCents（177n）。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-208

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-208\" tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: Expected values to be strictly equal: 178n !== 177n"
  },
  "green": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/economics-boundary.contract.test.ts"
  }
}
```
