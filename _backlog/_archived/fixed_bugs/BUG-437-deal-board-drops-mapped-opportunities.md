---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-437：V8 deal-board.ts 对数据源映射.json 加载的异构商机表 100% 静默丢单（缺 expectedClose 映射）

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复可选字段与 `health.ts` 对齐契约，在 `records.ts` 导出共享错误常量消除字面量耦合。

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

## 根因

同上（已证）。

## 修法

在 `records.ts` 导出单一常量 `MISSING_EXPECTED_CLOSE_ERROR`；`deal-board.ts` 直接导入并区分阻断错误与非阻断空 `expectedClose`，保留商机行（`expectedDate: null`）并写入非阻断 `unknowns` 提示，同时继续拒绝非空非法日期及其他阻断错误。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A）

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

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（已改从 `records.ts` 导出 `MISSING_EXPECTED_CLOSE_ERROR` 单源引用，0 P0/P1 残留）

- 变更：`records.ts` 导出 `MISSING_EXPECTED_CLOSE_ERROR`；`deal-board.ts` 复用该常量保留空 `expectedClose` 映射商机行并记录 `unknowns`，非空非法日期继续拒行。
- 未验证边界：真实浏览器 `US-V8-14` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-437: actual: 0, expected: 3 (mapped opps dropped); SyntaxError missing export MISSING_EXPECTED_CLOSE_ERROR"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "v8-cross-module-seam-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 opp.errors 非空一律代表不可用坏行且各模块无需共享错误标识，实测映射表无 expectedClose 时导致 V8 首页 100% 丢单，已改为由 records.ts 导出单一常量区分阻断与非阻断空日期。"
}
```
