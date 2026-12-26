---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-429：单商机关联多份备选报价时 deal-board.ts 将次要报价拆为独立在谈单双倍虚增盘子

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复单商机多报价不重复计入盘子合同，保留次要报价至 `alternateQuoteIds` 与证据列表。

## 抓法

US-V8-08 对抗夹具 E2E 截图与 Node 探针（Probe A/F）联合复现

## 症状

当同一在谈商机 `OPP-MULTI-Q`（金额 `¥600万`）存在两份备选报价（`BJ-M1` `¥580万` 与 `BJ-M2` `¥520万`）且两者通过 `quoteOpportunityLinks` 均指向该商机时，`deal-board.ts` 只将 `BJ-M1` 标为已关联，把次要报价 `BJ-M2` 拆成另一条独立 `negotiating` 单子，使在谈盘子虚增为 `¥600万 + ¥520万 = ¥1120万`、在谈单数从 `1` 虚增为 `2`（见 `v8-adversarial-edge` 实跑截图 `FAIL-adversarial-accounting-invariants.png`）。

## 分诊与授权

- 严重级：P1 — 同一商机出两套比选方案是 B2B 常见常态，却会直接把老板首屏「在谈盘子」与单数双倍虚增
- 表面 / 边界：数据合同/引擎 / ② 行为
- DSH 不变量：不适用
- 触及面：none
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-08`（查看 `v8-adversarial-edge` 截图：同一「双报价商机测试」同时出现两条在谈卡片 `¥520万` 与 `¥600万`，钱包合计 `¥1420万` 而实际 3 笔商机仅 `¥900万`）。

边界：引擎 `deal-board.ts` / 真实页面 `US-V8-08`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts`（约第 608-612 行）仅将 `primaryQuote`（`linkedQuotes[0]`）写入 `linkedQuoteIds`；随后第 733 行孤儿报价循环把同一商机的次要报价 `BJ-M2` 当作独立在谈单叠加进 `negotiatingTotalBig` 与 `negotiatingCount`。

## 牵出的失败类

同机制第 1 次｜mistakeClass: multi-quote-double-count｜处置：建议类修（对同一商机的次要报价应挂载到主单的备选报价列表或 `evidences`/`unknowns` 中，绝不再重复计入 `negotiatingTotalCents` 与单数；若需单列对比应在卡片内切换报价版本）。

## 修法

在 `deal-board.ts` 将已发出商机关联的全部 `linkedQuotes` ID 记入 `linkedQuoteIds`，将次要报价证据挂至主单并记录 `alternateQuoteIds`，不重复计入 `negotiatingTotalCents` 或单数。

## 修复判据

1. 单商机关联 2+ 报价时，`negotiatingCount` 只计 `1` 单，`negotiatingTotalCents` 只计该商机金额一次；
2. 次要报价不被静默丢弃（保留在关联证据或 `alternateQuotes` / `unknowns` 中可查）；
3. 真正未匹配任何商机/合同的孤儿报价仍正常显示。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：`deal-board.ts` 对已发出商机将 `linkedQuotes` 全部 ID 写入 `linkedQuoteIds`（非仅 `[0]`），将次要报价证据挂到主单并记录 `alternateQuoteIds`；同步修正 `deal-board.contract.test.ts` 中旧的双计断言。
- 未验证边界：真实浏览器 `US-V8-08` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board.contract.test.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-429: actual: [ 'BJ-M2', 'BJ-M3', 'BJ-TRUE-ORPHAN', 'OPP-MULTI' ], expected: [ 'BJ-TRUE-ORPHAN', 'OPP-MULTI' ]"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "multi-quote-double-count",
  "leverageLayer": "L1"
}
```
