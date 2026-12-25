---
status: 排查中
severity: P2
opened: 2026-12-25
source: gate
---

# BUG-391：样例零漂移校验对 blueprint 阈值漂移失明（样例内联阈值压过蓝图，verify 仍绿）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：改 trade floor/target 600/1200→100/200，样例回归同款调用仍绿；删掉样例阈值后才变

## 症状

样例零漂移校验对 blueprint 阈值漂移失明：样例内联阈值 + verify 用 `respectInputThresholds:false`。把 trade floor/target 600/1200→100/200，verify 同款调用仍 `不能接=expected` 通过；删掉样例内联阈值才变 `有条件接`。

## 分诊与授权

- 严重级：P2 — 样例回归门禁对蓝图阈值改动假绿（样例内联阈值盖掉 blueprint）。
- 表面 / 边界：`checks/verify.ts` / `tests/engine/archetype-blueprints.contract.test.ts` 的样例回归 / ② 行为（门禁）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-l/check-example-thresholds.ts` / `check-examples.ts`
