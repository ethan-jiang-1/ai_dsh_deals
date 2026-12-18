---
status: 已修
severity: P2
opened: 2026-12-18
source: e2e
---

# BUG-010：商机表缺失时周环比仍宣称「金额和阶段都没有变化」

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

真实页面 + 临时数据副本（删商机表），展开周环比，观察仍显示「金额和阶段都没有变化」。

## 症状

商机表缺失（`销售/商机表.csv` 被删除，`sources.skipped` 说明文件不存在）且存在一份基线快照时，首页展开的周环比区显示 `No amount or stage changes.`（中文「金额和阶段都没有变化」）；`deals_overview` 的返回也是 `weekOverWeek.available: true, changes: []`，尽管 `opportunityTableRead` 为 `false`。引擎把「没有读到商机表」的 `[]` 与「读到了但没有变化」混为一谈。

期望依据：UX 状态表「缺某张表/列（部分可读）→ 对应那一问明确说读不到哪份材料、影响什么；不能用 0/空数据补齐」（[2026-12-17-ux-ui-first-version.md:217](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md)）、[`client/AGENTS.md`](../../../packages/dsh-deals-butler/src/client/AGENTS.md)「读不到就说读不到」、PRODUCT「读不到就说读不到」。

## 分诊与授权

- 严重级：P2 — 缺表时的对比结论会误导；同一问的风险部分已能正确显示「未读到商机表」。
- 表面 / 边界：engine/overview（`weeklyChanges`）+ client 周环比渲染 / ② 行为 + 真实页面
- DSH 不变量：fail-loud（未知不能变成确定的「没有变化」）
- 触及面：现有文档写明的缺表说明行为
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时数据副本 + 真实页面

```sh
cp -R deals-workspace/生意管家 /tmp/client-page-ssr-mopps
rm /tmp/client-page-ssr-mopps/销售/商机表.csv
PAGE_SMOKE_DATA_DIR=/tmp/client-page-ssr-mopps PAGE_DEMO=0 \
  EXPLORE_MODE=week node /tmp/client-page-explore.ts
```

观测：快照 `weekOverWeek.available: true, changes: []`、`opportunityTableRead: false`、skipped 为 `销售/商机表.csv` 不存在；展开后的页面包含 `No amount or stage changes.`（`/tmp/client-page-week.log`、截图 `/tmp/client-page-explore-shots-week/week.png`；SSR 结果 `/tmp/client-page-ssr.log`）。

边界：只在商机表缺失/不可读且存在快照时触发；正常读到的商机无变化仍应显示无变化。

## 根因（已证）

`weeklyChanges(parsedOpportunities, ..., snapshot, asOf)` 只检查 `snapshot === null`；商机表未读时 `parsedOpportunities` 为空数组，于是返回 `{ available: true, changes: [] }`。`runOverview`/`renderOverview`/client 都信任该 `available`，没有用 `opportunities.status` 或 `opportunityTableRead` 阻断结论。

## 牵出的失败类

同一机制第 1 次：把「输入缺失的零行」当成「输入已读且零变化」；所有依赖商机表的比较都应先区分这两种状态。

## 修法（初步）

商机表未读时周环比应 `available: false` 或给出明确 unknown/reason（未读到哪份文件），client 显示对应只读提示；补缺失商机表 + 有快照的邻接用例。

## 修复判据

存在快照但商机表缺失时，`weekOverWeek.available=false` 且原因指向未读商机表，页面不再显示 `No amount or stage changes.`；商机表可读时正常计算周变化。

## 修复落地（2026-12-18）

`weeklyChanges` 在商机表未读时返回 unavailable 与文件名原因，覆盖空 changes。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-010' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-010' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
