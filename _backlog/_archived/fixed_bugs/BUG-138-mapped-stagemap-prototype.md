---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-138：映射 stageMap 走原型链：stage="constructor" 变 Object 函数，deals_snapshot 报 written 却写出自读无效的快照

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 原型键对抗：数据源映射.json stageMap 用普通对象查 rawStage="constructor" → fields.stage=function → captureSnapshot 写快照 → listSnapshots 判无效。

## 症状

`数据源映射.json` 的 `stageMap` 是普通对象，取 `mapping.stageMap?.[rawStage] ?? rawStage` 会走原型链：原始阶段名 `constructor` 命中 `Object.prototype.constructor`，`table.rows[0].fields.stage` 变成 function。`captureSnapshot` 返回 `{status:"written",count:1}`，但快照 JSON 的 OPP-P 只有 amountCents（JSON.stringify 丢掉函数）；随后 `listSnapshots` 的 skipped = ["opportunities 中有金额或阶段无效的记录"]、snapshots=[] —— 唯一写工具报成功却写出了自己判定无效的快照。

## 分诊与授权

- 严重级：P1 — 唯一写工具报告成功却生成自读无效的快照（状态破坏/写出的快照不可用）；未知阶段名未被当未知处理。触发需 stage 值为 Object 原型键名，较边角。
- 表面 / 边界：engine（connector-mapping.ts stageMap 查找 → data.ts fields.stage → snapshot.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-mapped-stagemap-prototype.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:184「条目必须有整数 amountCents 与字符串 stage。无效快照被报告为跳过」；:186 deals_snapshot 是唯一写入工具；:113 数据源映射.json。

代码：connector-mapping.ts:288、394 的 `mapping.stageMap?.[rawStage] ?? rawStage`（stageMap 默认 {}）→ rawStage="constructor" 命中 Object.prototype.constructor；data.ts:253 原样写入 fields.stage；snapshot 的 JSON.stringify 丢掉函数属性。

## 根因（假设 → 已证）

已证 — 普通对象属性访问未用 hasOwn / Object.create(null)。

## 修法

stageMap 两处查表改 Object.hasOwn，原型键不再命中。

## 牵出的失败类

同「原型键走 stageMap/规则表查找」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（stage 保持原字符串或按未知报错；写出的快照可被 listSnapshots 读回）；修前 exit 1。
- 负控/邻接：正常 stageMap 命中不变；`__proto__`/`toString` 等同样不得命中。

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
    "command": "node tests/helpers/hunt2/engine-parsing/repro-mapped-stagemap-prototype.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-mapped-stagemap-prototype.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
