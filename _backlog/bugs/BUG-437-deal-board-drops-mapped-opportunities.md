---
status: 排查中
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-437：V8 deal-board.ts 对数据源映射.json 加载的异构商机表 100% 静默丢单（缺 expectedClose 映射）

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

隔离 harness 实测 pnpm e2e:run --scenario US-V8-14（真实 .xlsx + 数据源映射.json）+ 引擎复现

## 症状

企业通过 `数据源映射.json` 接入异构 CSV 或 XLSX 商机表（例如 `unit: "wan"`、列名为 `项目编号,单子叫啥,客户名称,预估金额,阶段`）时，`snapshot.health.opportunities` 与 `remoteCache.conflicts` 都能正常读到全部商机，但 V8 默认首页 `snapshot.dealBoard.deals` 将 **100% 的商机行全部跳过**（0 单、在谈总额 ¥0）。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-14`（真实 `.xlsx` 工作簿 + `数据源映射.json`）。
2. 实测输出：`healthOpps=3, dealBoardOpps=0 [], conflicts=1`。
3. 引擎复现：在临时目录写入仅含 `商机ID,商机名称,客户,金额,阶段` 的 `商机表.csv` 与对应 `数据源映射.json`，调用 `buildHomeSnapshot`：实测 `healthOpps=1, dealBoardDeals=0`，`dealBoard.unknowns` 记录「商机行解析异常已跳过：预计签约日不是有效的 YYYY-MM-DD 日期」。

## 根因定位

- `packages/dsh-deals-butler/src/engine/connector-mapping.ts:28-31, 124-132` 的 `DataSourceMappingSpec.fields` 无 `expectedClose` 字段。
- `packages/dsh-deals-butler/src/engine/records.ts:24-25` 在 `expectedClose` 为空时向 `opp.errors` 写入日期错误。
- `packages/dsh-deals-butler/src/engine/deal-board.ts:569-576` 虽将 `expectedDate` 设为 `string | null` 且不按季度过滤商机，但仍以 `if (opp.errors.length > 0) continue` 一刀切丢弃整行。

## 预期合同

与 `health.ts` 和 `remote-cache.ts` 对齐：缺少非阻断的 `预计签约日` 时应降级为 `expectedDate: null` 并保留商机展示（同时可记入 `unknowns` 提示补齐日期），绝不整表丢弃。

## 牵出的失败类

mistakeClass: v8-cross-module-seam-drift

V8 `deal-board.ts` 未对齐既有 `数据源映射.json` 字段子集与 `health.ts` 宽松容错契约。

## 证据面与未验证边界

- 已证：真实浏览器 `US-V8-14`（真实 `.xlsx`）+ `buildHomeSnapshot` CSV 引擎复现。
- 未证：任意多 Sheet Excel 拆分场景。

## 修复判据

1. `US-V8-14` 中 `healthOpps === 3` 且 `dealBoardOpps === 3`（含 `OPP-X1..X3`）。
2. `expectedClose` 为空时 `expectedDate === null`，金额按 `unit: "wan"` 精确折算为整数分。
