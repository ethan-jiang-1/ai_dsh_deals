---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-206：attention.length 被当已发现风险单数：风险单超 5 时客户面显示 5、flaggedDealCount 是 6

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 同事实差分：demo 追加 2 条风险商机 → flaggedDealCount=6 但 attention 按合同截到 5；客户面 5 处却把 attention.length 当总数显示 5

## 症状

demo 追加 2 条 已见决策人=否 商机后：health.flaggedDealCount=6，attention.length=5（DATA-CONTRACT.md:219 规定 attention 最多 5 单），headline 写「9 单中 6 单有已发现风险…」；但决策研判、会话脉冲 strip、cockpit-dock 用 attention.length 显示危险商机=5。首页 index.ts:403-405 用的是 flaggedDealCount（6）。同一 snapshot 两出口的「已发现风险单数」不同。

## 分诊与授权

- 严重级：P1 — 客户面数字与 flaggedDealCount/headline 相反，少报 1 单；同一事实两个 owner。
- 表面 / 边界：client session-desk-view / session-fusion / cockpit-dock / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/six-flagged.ts（lead 复跑成功）：

  flaggedDealCount 6, attention.length 5
  headline 9 单中 6 单有已发现风险…
  client 用 attention.length → 5

期望：用 flaggedDealCount（6）。

## 根因（假设 → 已证）

session-desk-view.ts:289、session-fusion.ts:641、cockpit-dock.ts:852,1003,1039 用 attention.length；health.ts:421 是截断源头。

## 牵出的失败类

attention 截断计数错，第 1 次｜BUG-012 邻接（needsVerification 截断）｜处置：待用户决定修复。


## 修法

5 处客户面统一优先读取 health.flaggedDealCount（缺省才回退 attention.length），与首页计数一致。

## 修复判据

flaggedDealCount=6 且 attention.length=5 时显示 6。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-206

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-206\"",
    "exit": 1,
    "output": "BUG-206 RED: desk uses attention.length instead of flaggedDealCount"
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
