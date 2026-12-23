---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-279：沙盒压测预设硬截断垫资至1095天，高账期单压测毛利反升至85.89%

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-31 Ch.02 压测单调性蜕变测试）

## 症状
在合法 `fundingDays = 5000`（上限 36500）的报价上点沙盒压测预设，垫资天数反而被截短到 `1095`，导致「压测」毛利率从 `52.55%` 暴升至 `85.89%`。

## 分诊与授权
- 严重级：P1 — 压测预设违反单调性（压测比基线更乐观），误导风险判断
- 表面 / 边界：client 面板（`cockpit-seams.ts:664`） / ② 行为
- DSH 不变量：不适用（算账/推演单调性）
- 触及面：公共行为 / 压测预设
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 3）
边界：`packages/dsh-deals-butler/src/client/cockpit-seams.ts:664` — 实际输出：
```text
fundingDays=5000 base: { fundingDays: 5000, marginBps: '5255', verdict: '有条件接' }
fundingDays=5000 stress: { fundingDays: 1095, marginBps: '8589', verdict: '有条件接' }
```

## 根因（假设 → 已证）
`const stressFunding = Math.min(1095, Math.max(baseInput.fundingDays + 30, 150))` 硬编码 `1095` 上限而非 `SANDBOX_INPUT_BOUNDS.fundingDaysMax`（36500）。

## 牵出的失败类
压测硬编码上限导致方向反转｜处置：本轮仅建卡。

## 修法

Replaced hardcoded Math.min(1095, ...) in computeSandboxPresets with Math.min(SANDBOX_INPUT_BOUNDS.fundingDaysMax, ...).

## 修复判据

- fundingDays=5000 stress preset evaluates at fundingDays=5030 with grossMarginBps <= base grossMarginBps.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/v2-brief-sandbox.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/v2-brief-sandbox.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: stress fundingDays must be base + 30 (5030), not capped at 1095 (1095 !== 5030)"
  },
  "green": {
    "command": "node --test tests/client/v2-brief-sandbox.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/v2-brief-sandbox.client.test.ts"
  }
}
```
