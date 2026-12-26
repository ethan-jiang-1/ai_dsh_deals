---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-438：connector-mapping.ts 万元/元万倍量级防线在前 3 行触发 UNIT_PARSE_ERROR 时被短路绕过

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复万倍量级 fail-closed 硬防线，无新增持久设计取舍。

## 抓法

读 connector-mapping.ts 与 data.ts 合同后编写临时目录定向引擎复现脚本

## 症状

当 `数据源映射.json` 配置 `unit: "yuan"`，而商机表前 3 行混入带单位后缀（如 `"120万"`）或无法解析文本（如 `"待定"`）且其余行实为万元数值（如 `85`、`200`）时，10,000 倍量级拦截防线 `UNIT_MISMATCH_10000X` 被完全短路绕过，`loadTable` 直接放行并把 85 万、200 万静默导入成 **85 元、200 元**（少算 10,000 倍）。

## 复现

1. 创建 `数据源映射.json`（`unit: "yuan"`, `amountMultiplierToCents: 100`, 映射 `预估金额`）。
2. 写入 `销售/商机表.csv`：
   `OPP-1,单A,客户A,120万,商务谈判,2026-12-28`
   `OPP-2,单B,客户B,85,商务谈判,2026-12-28`
   `OPP-3,单C,客户C,200,商务谈判,2026-12-28`
3. 调用 `loadTable(dir, 'opportunities')`。
4. 实测返回：`status=read, rows=3, warnings=[]`（预期应 fail-closed 拦截并返回 `UNIT_MISMATCH_10000X`）。

## 根因定位

- `packages/dsh-deals-butler/src/engine/connector-mapping.ts:444-462` 的 `dryRunMappingRows` 中，`else if (parseErrors > 0)` 分支抢在 `UNIT_MISMATCH_10000X` 量级检查之前返回 `UNIT_PARSE_ERROR`。
- `parseDecimalToScaledBigInt("120万", 2, 'yuan')` 返回 `null`，被计作 `parseErrors` 而未识别出显式 `万` 后缀。
- `packages/dsh-deals-butler/src/engine/data.ts:241-249` 与 `remote-cache.ts:481-491` 仅拦截 `UNIT_MISMATCH_10000X | UNSUPPORTED_UNIT_MULTIPLIER | FOREIGN_CURRENCY_UNSUPPORTED`，放行了 `UNIT_PARSE_ERROR`。

## 根因

同上（已证）。

## 修法

在 `connector-mapping.ts` 新增 `classifyRawAmountConflict(raw, unit)` 识别外币/不支持量级/显式 `万`/`元` 错配，并将外币、不支持量级、显式行单位冲突与可解析行 `UNIT_MISMATCH_10000X` 启发式全部排在 `UNIT_PARSE_ERROR` 之前；同步修正 `tests/engine/intake-boundary.contract.test.ts` 中 `BUG-198` 夹具（`'200'` → `'200000'`，保留单坏行跳过契约）。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-B）

## 预期合同

金额量级校验应优先检测显式错配单位后缀（如 `yuan` 模式下出现 `万`/`亿`），并对可解析数值继续执行 10,000× 量级告警，不被单行 `UNIT_PARSE_ERROR` 短路掩盖。

## 牵出的失败类

mistakeClass: unit-scale-guard-bypass

校验分支用互斥 `else if` 把解析错误排在量级硬防线之前，且消费侧白名单未将前几行解析异常视为阻断或继续校验。

## 证据面与未验证边界

- 已证：`loadTable(dir, 'opportunities')` 引擎实测复现。
- 未证：真实浏览器 Tab 2 映射预览交互展示。

## 修复判据

1. 上述夹具调用 `loadTable` 与 `loadRemoteCache` 均 fail-closed 拒绝并返回 `UNIT_MISMATCH_10000X`。
2. 补 `unit-guard` 负控单测覆盖「第 1 行含 `120万` 或 `待定` + 后续行 85/200」场景。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-B/2026-12-26/Round 1（`yuan`/`wan` 全对抗矩阵与 `BUG-198` 夹具核对通过，0 P0/P1）

- 变更：`connector-mapping.ts` 增加 `classifyRawAmountConflict` 并重排 `dryRunMappingRows` 分支优先级，`loadTable` 与 `loadRemoteCache` 均已 fail-closed 拦下 `UNIT_MISMATCH_10000X`。
- 未验证边界：真实浏览器 Tab 2 映射预览交互展示。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-mapping.contract.test.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: + 'UNIT_PARSE_ERROR' - 'UNIT_MISMATCH_10000X'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  },
  "mistakeClass": "unit-scale-guard-bypass",
  "leverageLayer": "L1"
}
```
