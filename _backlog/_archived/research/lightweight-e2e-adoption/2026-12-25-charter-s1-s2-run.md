---
topic: Story Charter S1/S2 实跑记录（隔离 harness + 无头 Chrome）
intent: 记录 2026-12-25 按 issue 的 W1 用 S1「老板第一分钟」与 S2「这一笔报价」跑真实面的结果、证据与未覆盖。
---

# Story Charter S1+S2 实跑记录（2026-12-25）

> 对应 [研究题](../../research/README.md) §三 的 S1、S2；只报不修，无新 bug。一次性脚本 `/tmp/charter-s1-s2.ts`（未入库，步骤见下），跑完即清理临时 `DSH_HOME`/Chrome。

## 环境与边界

- 临时 `DSH_HOME` + 专用 profile `charter-s1`，`DEALS_DATA_DIR` 是 `deals-workspace/生意管家` 的临时副本，`DEALS_DEMO=0`；无头 Chrome（CDP），未用真模型。
- 数据副本额外放了 `财务/应收对账.csv`（期间 2026Q4、来源系统 金蝶云星空、会计应收余额 2,450,000）与 `原始资料/L1/来源状态.json`（覆盖至 2026-12-09，滞后 16 天）。
- 证据面：页面 `document.body.innerText` + 只读 `/deals-butler/snapshot`（双轨）；未做视觉/可用性判断。

## S1 老板第一分钟：三问 → 证据原文 → 改口径 → 刷新

1. 首屏含「本周三问」、`L1 原始资料同步滞后：… 覆盖至 2026-12-09 (16 天滞后)`、`金蝶云星空`、`2,450,000`；**没有**「演示数据」。
2. 展开后 snapshot：`effectiveRules.quote.floorMarginBps=1200`；`overview.collections.reconciliation` 的 `金蝶云星空` 项 `accountingArCents=245000000`。
3. 改盘上 `财务/应收对账.csv`：`2450000 → 3450000`；点顶栏刷新 → 页面出现 `3,450,000`。
4. 改盘上 `规则.json`：`quote.floorMarginBps 1200 → 1500`；点顶栏刷新 → snapshot `effectiveRules.quote.floorMarginBps=1500`，页面出现 `15%`。
5. 全程 console error / 未捕获异常 / 未处理 Promise / `/deals-butler/` 4xx-5xx 计数为 0。

## S2 这一笔报价：报价沙盒 → 非法输入 → 重置

1. 点首页优先警报的「打开谈判沙盒」，出现 `quote-sandbox`；`personDays` 原值 `1200`。
2. 把 `personDays` 设为 `-50` → 出现 `sandbox-dirty-banner`（`isDirty = !validation.ok`，即“非法”不是“改过”）。
3. 点「重置为原报价」→ `personDays` 回到 `1200`。
4. 全程 runtime issue 0。

## 结论与未覆盖

- **没有发现新 bug**（S1/S2 的既有行为符合合同与只读领域真态）。
- 前几次尝试失败是探索脚本自己的等待问题（首屏数据未加载完就展开、`isDirty` 只在非法输入时为真），不是产品缺陷；修正脚本后通过。
- **未覆盖：** 真实远端 LLM 多轮、真实企业数据、真人视觉/可用性；S3–S6（资料接入、6+1 多角色、周节奏、共享/保存边界）本轮未实跑（由既有 `probe:connector` / `probe:v2` / `probe:harness` 等覆盖其部分表面，未按 Charter 重跑）。
