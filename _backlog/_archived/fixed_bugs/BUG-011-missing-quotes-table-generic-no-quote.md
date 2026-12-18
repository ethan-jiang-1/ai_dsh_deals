---
status: 已修
severity: P2
opened: 2026-12-18
source: e2e
---

# BUG-011：报价单缺失时只显示「No quote can be computed」，不说明读不到报价材料

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

真实页面 + 临时数据副本（删报价单），观察第三问通用文案与 unknown 中的缺失文件不一致。

## 症状

删除 `报价/报价单.csv` 后，首页第三问显示 `No quote can be computed.`，下方是引擎的通用句「报价单里没有可计算的报价。」，只给出一个 `Missing / needs verification · 1` 链接；没有直接说明读不到哪份报价材料。快照里 `quotesTableRead: false`，unknowns 有「报价单：未读到 报价/报价单.csv：文件不存在」，但首屏答案没有把它表达出来。

期望依据：UX 状态表「没有报价 → 『没有读到报价单/报价材料』，说明是哪份；不要把它当结论」（[2026-12-17-ux-ui-first-version.md:219](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md)）；[`client/AGENTS.md`](../../../packages/dsh-deals-butler/src/client/AGENTS.md)「读不到就说读不到」。

## 分诊与授权

- 严重级：P2 — 第三问在缺表时给出过于笼统的答案，用户需要打开未知列表才知道是缺文件。
- 表面 / 边界：client `QuoteSection`（缺少 `quotesTableRead` 分支）+ quote engine headline / ② 行为 + 真实页面
- DSH 不变量：fail-loud（未读到材料必须在答案层可见）
- 触及面：现有文档写明的缺表说明行为
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时数据副本 + 真实页面

```sh
cp -R deals-workspace/生意管家 /tmp/client-page-noquote
rm /tmp/client-page-noquote/报价/报价单.csv
PAGE_SMOKE_DATA_DIR=/tmp/client-page-noquote PAGE_DEMO=0 \
  EXPLORE_MODE=initial node /tmp/client-page-explore.ts
```

观测：页面第三问为 `No quote can be computed. | Missing | 报价单里没有可计算的报价。`；快照 `quotesTableRead: false`，unknowns 有缺失的 `报价/报价单.csv`（`/tmp/client-page-noquote.log`）。

边界：报价单缺失/不可读时；本目录有报价但算术无解属于其他情况，本条不改变其结论。

## 根因（已证）

`QuoteSection` 没有像 `RiskSection` 那样基于 `quotesTableRead === false` 的分支；`quotes.length === 0` 一律落到 `quoteNone`，并用引擎的泛化 headline 作支持句。引擎已有 `quotesTableRead` 和具体 unknown，但 UI 未显示。

## 牵出的失败类

同一机制第 1 次：第三问缺少「表未读到」与「读到但无可计算报价」的区分；第一/第二问已有不同的未读到状态。

## 修法（初步）

`QuoteSection` 根据 `quotesTableRead === false` 显示「未读到报价单/报价材料」并指出文件；引擎 headline 同步具体化，保留 unknown。补缺表真实页面断言。

## 修复判据

报价单缺失时，`runQuotes.headline` 点名未读文件，页面回答为 `No quote table was read.`/`没有读到报价单。` 并展示该原因；表可读但没有可计算行时仍用一般无报价文案。

## 修复落地（2026-12-18）

引擎 headline 对 quotes.status !== read 点名文件；`QuoteSection` 新增未读表本地化答案；真实 `missing-quotes` 页面通过。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/engine/bugfix.contract.test.ts",
    "tests/client/bugfix.client.test.ts"
  ],
  "red": {
    "command": "pnpm build && node --test --test-name-pattern='BUG-011' tests/client/bugfix.client.test.ts",
    "exit": 1
  },
  "green": {
    "command": "pnpm build && node --test --test-name-pattern='BUG-011' tests/client/bugfix.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/bugfix.client.test.ts"
  },
  "baseline": "02361b3"
}
```
