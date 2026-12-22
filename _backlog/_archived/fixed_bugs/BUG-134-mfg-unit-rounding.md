---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-134：milestone-mfg 单台先舍入再×批量：整单不含税收入少 496 分，把 不能接 判成 能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 独立 oracle：按合同整单 stripVat 重算总不含税收入/附加税，与 evaluateDealEconomics 的 unit×qty 对拍。

## 症状

`milestone-mfg` 先把单台不含税收入 / 单台附加税 / 单台废品成本各自四舍五入，再乘 qty。整单含税 100×1000=100000 分、vat 1300 → 整单不含税应为 88496（100000×10000/11300 四舍五入）；增值税 11504×1200bps=1380 附加税 → margin 9844 bps < floor 9860 → 不能接。实际返回 revExVatCents=88000（unitRev 88×1000）、surcharge=1000（unitSurcharge 1×1000）、margin=9886 → 能接。

## 分诊与授权

- 严重级：P1 — 合法大单的总不含税收入和附加税偏离整单合同公式（qty 越大差越大），本复现把 不能接 翻成 能接。
- 表面 / 边界：engine（deal-economics-core.ts milestone-mfg）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-mfg-unit-rounding.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:236「金额按分计算，比例按基点计算；除法与大额乘法用 BigInt 完成，最后按四舍五入（half away from zero）进入整数」；:259「`milestone-mfg` … 统一不含税 NRE 摊销…」。

代码：`deal-economics-core.ts:1086-1088` 先 `unitRevExVat` / `unitSurcharge` / `effUnitCost` 单台舍入，`1108-1109` 再 × qty；与 BUG-102 已修的整单 totalAdv 舍入口径不一致。

## 根因（假设 → 已证）

已证 — 单台先舍入再乘批量（残余同类：单台 round×批量）。

## 修法

milestone-mfg 的增值税/不含税收入/附加税改为整单一次 stripVatBig/vatSurchargeBig 舍入；单台字段改整单分摊，breakEven 的 profitAtQty 同口径。

## 牵出的失败类

同 BUG-102「整单 vs 单台舍入口径」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（totalRevExVat 应等于整单 stripVat 的 88496，verdict 不能接）；修前 exit 1。
- 负控/邻接：qty=1 原结果不变；NRE 摊销/breakEvenQty 的已有不变量不回归。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-mfg-unit-rounding.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-mfg-unit-rounding.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
