---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-280：沙盒「带入会话」漏人天杠杆，画布「带回对话」漏全部已调杠杆

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.03 会话交接投影完整性审计，BUG-061 残留）

## 症状
在报价沙盒把人天从 `20` 改为 `800`（毛利骤降至 `1.88% 不能接`），点「带入会话」生成的草稿完全不提人天变动；在 `deal-canvas` 改杠杆把结论从 `不能接` 变成 `有条件接`，`buildSendToChatText` 生成的草稿也不含任何已调杠杆数值。

## 分诊与授权
- 严重级：P1 — 交接给模型的推演依据丢失关键修改参数，导致模型误解结论来源
- 表面 / 边界：client 面板（`sandbox-view.ts:549`、`deal-canvas-view.ts:104`） / ② 行为
- DSH 不变量：model-visible 完整性
- 触及面：公共行为 / 会话交接草稿
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 3）与 `repro-2.ts`（CHECK 9）
边界：`sandbox-view.ts:549`、`deal-canvas-view.ts:104` — 实际输出：
```text
After changing personDays 20 -> 800, capturedDraft:
C（Q-PD） 试算结果（只读模拟，未改原报价）：
- 推演含税价：¥1,000,000.00，首付 30.00%，质保 1 年，垫资 30 天
- 真实毛利：1.88%（不能接），请给出谈判建议与原文依据。

Base verdict: 不能接 | Modified verdict: 有条件接 | isModified: true
buildSendToChatText: SaaS Deal（SS-H）研判结论：有条件接，0.4 个月。请按只读口径整理内部谈判优先级与原文依据。
```

## 根因（假设 → 已证）
BUG-061 只补了 `advanceRatioBps`，未遍历全部已改杠杆生成交接文本；`buildSendToChatText` 仅输出 verdict 和主指标。

## 牵出的失败类
同机制第 2 次（BUG-061 残留）｜处置：本轮仅建卡。

## 修法

Included personDays and all modified base->sim field deltas in sandbox-view.ts onInsertDraft, and extended deal-canvas-view.ts buildSendToChatText with an optional patch parameter formatted via localized formatModifiedLevers across all 7 archetypes when res.isModified === true.

## 修复判据

- Sandbox draft includes personDays and modified lever changes; canvas chat summary includes localized modified lever values in both ZH and EN with zero CJK leaks in EN.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/v2-brief-sandbox.client.test.ts",
    "tests/client/deal-canvas.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/v2-brief-sandbox.client.test.ts tests/client/deal-canvas.client.test.ts",
    "exit": 1,
    "output": "sandbox draft missing /800/ (personDays); canvas buildSendToChatText missing /20\\.00%/ and /3\\s*年/"
  },
  "green": {
    "command": "node --test tests/client/v2-brief-sandbox.client.test.ts tests/client/deal-canvas.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/v2-brief-sandbox.client.test.ts"
  }
}
```
