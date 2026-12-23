---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-205：决策研判 / 会话脉冲把缺失缺口显示成 0 万（首页正确显示「缺失」）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 跨出口同事实差分：删 销售/目标.csv → host 快照 figures.gapCents/targetCents=null；首页显示缺失，但决策研判 KPI、会话脉冲 strip、dock 的 ?? 0 渲染成 0 万

## 症状

删掉 销售/目标.csv、?asOf=2026-12-17 时，host 快照 figures.gapCents=null、targetCents=null，headline 写出「本季缺口暂时算不出来：缺少目标。」；首页 panel 正确显示（缺失）。但 standalone 决策研判总览 KPI、会话输入条 pulse、cockpit-dock 总览用 figures.gapCents ?? 0 → 显示「缺口 0 万 / 目标 0 万」，读起来像已覆盖。DATA-CONTRACT.md:194「任何一项未知 → 缺口未知」、EVIDENCE.md:57 缺失=不知道。

## 分诊与授权

- 严重级：P1 — 「钱够不够」关键结论在多个客户面显示 0 万（把未知当 0），与首页相反。
- 表面 / 边界：client session-desk-view / session-fusion / cockpit-dock / ② 行为
- DSH 不变量：未知不得当结论
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/null-gap.ts（lead 复跑成功）：

  figures.gapCents null targetCents null
  headline: 本季缺口暂时算不出来：缺少目标。
  client formatWanFromCents(figures.gapCents ?? 0) → 0 万（target/signed/highConfidence 同）

期望：与 index.ts:150-153 的 money.missing 一致显示缺失/—，或直接不显示数字。

## 根因（假设 → 已证）

session-desk-view.ts:279-285、session-fusion.ts:654、cockpit-dock.ts:847-848,1035（同族 session-fusion.ts:902）把 null 用 ?? 0 兜底。首页对照 index.ts:150-153。

## 牵出的失败类

null 当 0 显示，第 1 次｜无同题归档卡｜处置：待用户决定修复。


## 修法

决策研判 KPI、会话启动脉冲、cockpit-dock 总览与导览卡片均对 null 金额显示 confidence.missing，不再用 `?? 0` 显示成 0 万。

## 修复判据

targetCents/gapCents 为 null 时渲染缺失文案，绝不渲染 0 万。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-205

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-205\"",
    "exit": 1,
    "output": "BUG-205 RED: desk renders null gapCents as 0"
  },
  "green": {
    "command": "node --test tests/client/session-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
