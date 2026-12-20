---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-072：deals_snapshot 同日 exists 分支把当前商机表行数当既有快照记录数（1 条文件报 7 条），损坏 JSON 也报「本日已有 7 单记录」

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：deals_snapshot write path -> renderSnapshot model text; snapshot.ts EEXIST branch；用独立 repro repro-02-snapshot-exists-count.ts 复现（exit 1）

## 症状

Pre-created valid snapshot with 1 opportunity: result.count=7 (current 商机表 row count) and model text says '本日已有 7 单记录'. After replacing the same file with '{broken': result.status='exists', text still says '本日已有 7 单记录'; listSnapshots classifies the file as skipped '不是合法 JSON'. File is untouched (no overwrite) as contracted.

预期：exists branch must report the existing snapshot's own entry count (1), and a corrupt existing snapshot must be surfaced as unusable/skipped rather than as '本日已有 N 单记录'.

## 分诊与授权

- 严重级：P2 — Model reporting a weekly baseline gets a wrong record count and can tell the owner the snapshot is recorded with N deals when the file is corrupt or holds a different set. The refusal to overwrite is correct; the feedback about what exists is false.
- 表面 / 边界：工具/Host/证据投影 / deals_snapshot write path -> renderSnapshot model text; snapshot.ts EEXIST branch
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-02-snapshot-exists-count.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/DATA-CONTRACT.md:171 (deals_snapshot 只写 快照/，同一天已有文件时不覆盖)
- docs/design/EVIDENCE.md:88 (工具结果是模型可见的文本，包含数字…)
- docs/design/EVIDENCE.md:82 (数据不全要如实回答已知/未知)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/engine/snapshot.ts:216-224 — EEXIST returns { status:'exists', count: Object.keys(entries).length, skipped } where entries come from the current 商机表; the existing snapshot file is never read or validated.
- packages/dsh-deals-butler/src/tools/render.ts:223-225 — renders '快照 … 已存在，未覆盖；本日已有 ${value.count} 单记录。' from that wrong count.

未验证边界：Did not test a same-day file with a different valid opportunity set after table edits beyond the 1-entry fixture (same code path).

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-02-snapshot-exists-count.ts](../../../tests/repro/BUG-072/repro-02-snapshot-exists-count.ts)
- [lib.ts](../../../tests/repro/BUG-072/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-072\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-072"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-072\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
