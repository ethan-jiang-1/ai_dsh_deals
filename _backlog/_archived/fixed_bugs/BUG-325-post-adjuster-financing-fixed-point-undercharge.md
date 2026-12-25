---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-325：costAdjusters 把 time-material/recurring-saas 拖成亏损后 financing 仍按加减项前求解，peak 涨而融资成本不涨

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane F（RE-31 守恒/差分）：无叠加 vs +5,000,000 元 cost adjuster 的 evaluateDealEconomics 输出，对拍 financingCents 与 capitalCostBig(peakCashOutCents) 的不变量，并对照 milestone-mfg 已修口径

## 症状

用 `costAdjusters` 把 time-material / recurring-saas 从盈利拖成亏损后，`financingCents` 仍按「加减项前」的亏损求解，而 `peakCashOutCents` 已经按加减项后涨了：同一结果里两者自相矛盾。基准无叠加时两型满足 `financingCents === capitalCostBig(peakCashOutCents, annualCapitalRateBps, days)`；加一个 5,000,000 元 cost adjuster 后 time-material `peak=484,434,618` 但 `financing=1,750,545`（`capitalCost(peak)=8,361,474`）、recurring-saas `peak=513,541,625` 但 `financing=200,342`（应为约 7,597,602）。`milestone-mfg` 对同一场景已按 post-adjuster 重解（正确）。

## 分诊与授权

- 严重级：P1 — 核心算账口径错（资金成本少算），同一结果内 `peakCashOutCents` 与 `financingCents` 自相矛盾，且与 `milestone-mfg` 口径不一致；经 `evaluateDealEconomics(input, {}, { costAdjusters })` / `extractBlueprintOverlay` / `evaluateDealWithBlueprint` 影响 `deals_analyze_deal`、`deals_quote`、首页等全部出口。
- 表面 / 边界：`engine/deal-economics-core.ts` 的 time-material / recurring-saas financing 求解 / ② 行为
- DSH 不变量：同一事实同口径；资金成本 = 平均垫资额 × 年化率 × 天数 ÷ 365（DATA-CONTRACT:231）
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-f/repro-f1-financing.ts`（脚本 exit 1 = 缺陷在）
边界：`deal-economics-core.ts:1571-1572,1592`（tm）、`:1339,1346`（saas）— 实际输出：

```text
time-material: base peak=101420456 financing=1750545 capitalCost(peak)=1750545 (self-consistent=true)
time-material: +5,000,000.00 CNY cost adjuster -> netProfit=-484434618 peak=484434618 financing=1750545 capitalCost(peak)=8361474 (self-consistent=false) verdict=不能接
recurring-saas: base peak=13541625 financing=200342 capitalCost(peak)=200342 (self-consistent=true)
recurring-saas: +5,000,000.00 CNY cost adjuster -> netProfit=-513541625 peak=513541625 financing=200342 capitalCost(peak)=7597602 (self-consistent=false) verdict=不能接
BUG REPRODUCED: post-adjuster peak financing is under-charged
```

期望：加减项后的亏损是自身 cashflow 最低点，`financingCents` 应按该 `peakCashOutCents` 重新求解：time-material 约 8,361,474、recurring-saas 约 7,597,602（与 milestone-mfg 同做法）。

## 根因（假设 → 已证）

`time-material` 用 `baseTmProfit = revExVat - totalPayrollCash - surcharge`（未减 `adj.totalAdjusterCost`）传给 `solveLinearFinancingFixedPoint`（`:1571-1572`），之后 `netProfit = baseTmProfit - financing - adj.totalAdjusterCost`（`:1592`）；`recurring-saas` 同理先 `solveLinearFinancingFixedPoint`（`:1339`）再在 `:1346` 扣 `adj.totalAdjusterCost`。对照 `milestone-mfg` 在 `:1761-1762` 先减 `adj.totalAdjusterCost` 再求解。第四轮 BUG-169 只修了无加减项路径的自洽，新叠加面复发。

## 牵出的失败类

新叠加面未把 costAdjusters 回灌 financing 不动点（adjuster not fed into financing fixed point）｜处置：本轮仅建卡。

## 修法

time-material 与 recurring-saas 的 financing 不动点改为以 post-adjuster 的 pre-financing loss 求解（tm: preFinTmProfit = revExVat - totalPayrollCash - surcharge - adj.totalAdjusterCost；saas: preFinMultiYearEnd = multiYearEndBeforeFinancing - adj.totalAdjusterCost），并在现金流中同步调整 y1EndCum（`y1EndBeforeFinancing - adj.totalAdjusterCost - financing`）且不再在 adjustFinalCashflowAndPeak 里二次 delta；与 milestone-mfg 同法。

## 修复判据

加入 5,000,000 cost adjuster 后 financing == capitalCostBig(peakCashOutCents, rate, days) 且大于 base，peak 也增大；credit adjuster（renewalLocked 的 saas）也满足 financing == capitalCost(peak) 且现金流一致；合法负控仍通过。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-325' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "BUG-325 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-325' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  },
  "mistakeClass": "post-adjuster-financing-fixed-point",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
