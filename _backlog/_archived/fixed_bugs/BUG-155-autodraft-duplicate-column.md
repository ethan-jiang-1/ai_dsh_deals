---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-155：autoDraftColumnMapping 子串兜底把 id/name 或 name/customer 映到同一列，仍标 mapped

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 自动草稿映射：构造 项目编号/客户名称 表头，看两字段映射同列。

## 症状

autoDraftColumnMapping 的子串兜底把 name 牵到 id 的列（「项目编号」）或 name+customer 都牵到「客户名称」，且 status=mapped —— 一列被两个字段声明，仍当有效映射。

## 分诊与授权

- 严重级：P2 — 自动草稿映射假阳（错误映射会被当成 mapped）。
- 表面 / 边界：engine（connector-mapping.ts autoDraftColumnMapping）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-autodraft-duplicate-column.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md:113 映射 fields 必须是 7 个标准字段对象，缺列强制 unmapped。

## 根因（假设 → 已证）

已证 — 子串 fallback 没有排他（同列不能给两个字段）；status 仍 mapped。

## 修法

autoDraftColumnMapping 改两阶段匹配：精确匹配优先 + used 排他，子串兜底不得抢占已用列。

## 牵出的失败类

同「autoDraft 表头匹配假阳」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（重复列拒映射或只映射一个字段）；修前 exit 1。
- 负控/邻接：正常列仍 mapped。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-autodraft-duplicate-column.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-autodraft-duplicate-column.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
