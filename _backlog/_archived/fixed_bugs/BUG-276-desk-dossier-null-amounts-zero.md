---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-276：研判台/伴读台/会话账本把缺失逾期/回款/商机金额渲染成0万或¥0

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.03 null→0 全客户端扫查）

## 症状
BUG-205 仅修了 `gapCents`；在 `session-desk-view.ts`、`cockpit-dock.ts` 与 `session-fusion.ts` 中，缺失的 `overdueCents`、`dueCents`、`receivedCents`、`outstandingCents`、`amountCents`、`quoteAmountCents` 仍通过 `?? 0` 渲染成 `0 万`、`¥0`、`0%`。

## 分诊与授权
- 严重级：P1 — 缺失财务/商机金额被伪造成确定的 0（违背硬约束 3）
- 表面 / 边界：client 面板（`session-desk-view.ts:324,547`、`cockpit-dock.ts:724,805,867,891`、`session-fusion.ts:921,928`） / ② 行为
- DSH 不变量：不适用（证据与降级硬约束 3）
- 触及面：公共行为 / UI 投影
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-2.ts`（CHECK 8）与 `node /tmp/round4-lane-e/repro-3.ts`（CHECK 15）
边界：上述三文件 — 实际输出：
```text
8a. Desk overview KPIs: [ '缺口缺失本季目标 缺失', '已签缺失高置信在途 缺失', '危险商机00 待核实', '逾期0 万1 条' ]
8a. Desk collection KPIs (all cents=null): [ '本季应回¥0', '已回¥0', '未回¥0', '回款比例0%' ]
8b. Dossier overview KPIs (gap=null, overdue=null): [ '缺口缺失', '危险商机0', '破底线报价0', '逾期0 万' ]
8c. Dossier deal KPIs (amountCents=null): [ '金额0 万', '阶段商务谈判' ]
Ledger card for OPP-NULL (amountCents=null): [ 'OPP-NULL0 万', '健康度观察', '口径2026-12-20', '阶段商务谈判' ]
Ledger card for Q-NULL (quoteAmountCents=null): [ 'Q-NULL0 万', '真实毛利率—', '口径2026-12-20', '结论不能接' ]
```

## 根因（假设 → 已证）
多处使用 `?? 0` 回退将 `null` 金额直接传入金额/百分比格式化器（BUG-205 实例修残留）。

## 牵出的失败类
同机制第 3 次（继 BUG-205/242 后的 `null ?? 0` 展示面）｜处置：本轮仅建卡，建议统一 `format*OrMissing` 辅助函数。

## 修法

Added shared safeIntOrNull, formatWanOrMissing, and formatCollectionRatio helpers in helpers.ts and removed null->0 fallbacks across session-desk-view.ts, cockpit-dock.ts, cockpit-seams.ts (buildHeroDecisionCards), and session-fusion.ts (DealsSessionPanelLedger).

## 修复判据

- Missing overdueCents/dueCents/receivedCents/outstandingCents/amountCents/quoteAmountCents/overdueDays render '缺失' or '—', never '0 万', '¥0', '0%', or 'null天'.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/client/session-desk.client.test.ts",
    "tests/client/session-fusion.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/session-fusion.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: overview overdueCents=null must not render 0 万 (also caught hero card 0万/0 天 and null天 in desk list)"
  },
  "green": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/session-fusion.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/client/session-desk.client.test.ts",
    "tests/client/session-fusion.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/session-fusion.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: overview overdueCents=null must not render 0 万 (also caught hero card 0万/0 天 and null天 in desk list)"
  },
  "green": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/session-fusion.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  }
}
```
