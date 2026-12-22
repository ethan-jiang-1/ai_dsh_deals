---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-154：映射后的 xlsx 证据 columns 只列未映射列（["F"]），5 个映射源列字母全丢

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 证据坐标：用数据源映射读 xlsx，看 evidence.columns 是否含源列字母。

## 症状

经 数据源映射.json 读到的 xlsx 证据只列了未映射的列（["F"]）：5 个映射源列字母（A–E）全丢；evidence.columns 不能反映所用列。

## 分诊与授权

- 严重级：P2 — 证据坐标的 columns 不完整（用的是映射后的 canonical 列而不是源列）。
- 表面 / 边界：engine（connector-mapping → data.ts evidence columns）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-mapped-xlsx-evidence-columns.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md:76「xlsx 表格证据增加 format、sheet、row、columns（所用列字母）」。

## 根因（假设 → 已证）

已证 — 映射路径拼 evidence columns 时只带未映射/额外列，未并入 5 个映射源列。

## 修法

loadTable 映射表新增 mappingColumns(canonical→sourceColumn)，tableEvidence 的 xlsx columns 并入所有映射源列字母并按工作簿列序输出。

## 牵出的失败类

同「映射路径证据坐标缺列」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（columns 含 A–E 源列）；修前 exit 1。
- 负控/邻接：无映射的 xlsx 证据 columns 不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-mapped-xlsx-evidence-columns.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-mapped-xlsx-evidence-columns.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
