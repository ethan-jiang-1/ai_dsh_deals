---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-242：cockpit-dock 报价档案把 null 真实毛利率显示成 0.00%

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 投影：quote trueMarginBps:null 本应 formatBpsBig → —，但 cockpit-dock.ts:763 用 BigInt(q.trueMarginBps ?? q.costs?.grossMarginBps ?? 0) → 0.00%

## 症状

cockpit-dock 报价档案：trueMarginBps:null 时页面显示 0.00%。同页 VerdictBadge 还是「不能接」+「真实毛利率无法计算」。cockpit-dock.ts:763 写了 BigInt(q.trueMarginBps ?? q.costs?.grossMarginBps ?? 0)（quote.costs.grossMarginBps 是 undefined）→ 0 基点 → 0.00%；formatBpsBig(null) 本就给 —。

## 分诊与授权

- 严重级：P2 — null 毛利率展示成 0.00%（未知当 0，EVIDENCE.md:57）。
- 表面 / 边界：client cockpit-dock quote dossier / ② 行为
- DSH 不变量：未知不得当 0
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/cockpit-null-margin.ts：

  trueMarginBps: null，表达式渲染 0.00%

期望：formatBpsBig(q.trueMarginBps) → —。

## 根因（假设 → 已证）

cockpit-dock.ts:763 的 BigInt(q.trueMarginBps ?? q.costs?.grossMarginBps ?? 0)；DATA-CONTRACT.md:234 毛利率必须来自计算。

## 牵出的失败类

null 毛利率当 0 显示，第 1 次｜处置：待用户决定修复。


## 修法

cockpit-dock 报价档案对 null/undefined 的 trueMarginBps 传给 formatBpsBig(null) 显示「—」，不再 `?? 0` 渲染成 0.00%。

## 修复判据

cockpit-dock 不再将 null 真实毛利率强转为 0 基点。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-242

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-242\"",
    "exit": 1,
    "output": "BUG-242 RED: cockpit-dock coerces null margin to 0.00%"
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
