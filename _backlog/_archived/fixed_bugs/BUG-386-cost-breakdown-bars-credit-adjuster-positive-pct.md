---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-386：成本构成条把 credit adjuster 当正向 100% 画：percent 合计 1100%，negative adjuster 未按负项处理

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：profit + credit adjuster 调 computeCostBreakdownBars，得到 pctSum=1100 positivePct=1000

## 症状

`computeCostBreakdownBars` 把 negative adjuster（credit）显示为正向 100% 条：profit+credit adjuster 时 `pctSum=1100 positivePct=1000`（rev=943,396,226；adjuster:-94,339,623:100）。成本构成条百分比合计 1100%，把返还/抵扣当正成本画。复现：`node /tmp/bughunt-r5/lane-k/repro-k6-costbars-pct.ts`。

## 分诊与授权

- 严重级：P2 — 展示口径错（条百分比超 100%，credit 条画成正向）。
- 表面 / 边界：`client/cockpit-seams.ts` computeCostBreakdownBars / ② 行为
- DSH 不变量：UI 投影与数字同源
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k6-costbars-pct.ts`（profit + credit adjuster 分支 `centsSum=rev pctSum=1100 positivePct=1000`；负 adjuster 条仍 100）


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

cost bar credit 分母含 |credit|，正段+负段≈100%。

## 修复判据

`tests/client/deal-canvas.client.test.ts` 中对应回归断言通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/deal-canvas.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 1,
    "output": "BUG-386 回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/deal-canvas.client.test.ts"
  },
  "mistakeClass": "credit-adjuster-positive-pct",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
