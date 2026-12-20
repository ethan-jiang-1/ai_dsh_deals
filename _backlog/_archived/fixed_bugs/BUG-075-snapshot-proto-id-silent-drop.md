---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-075：商机ID 为 __proto__ 的合法商机在 deals_snapshot 中静默丢失（快照 count 少一、skipped 为空、无 unknown）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：deals_snapshot captureSnapshot write path；用独立 repro repro-06-snapshot-proto-id.ts 复现（exit 1）

## 症状

商机表 reads 2 rows (runScan rows=2); captureSnapshot returns {status:'written', count:1, skipped:[]}; snapshot JSON opportunities only has OPP-1 and no own __proto__ key. The __proto__ assignment goes through Object.prototype's inherited setter (entries.__proto__ = {amountCents,stage}), so the ID disappears from Object.keys/JSON.stringify.

预期：Both valid opportunity rows (OPP-1 and the legal string ID __proto__) are recorded in 快照/2026-12-17.json; count=2 and no silent drop.

## 分诊与授权

- 严重级：P2 — A valid opportunity with a string ID equal to the Object prototype key silently vanishes from the weekly baseline; next week's weekOverWeek/pipeline inflation has no previous entry and silently skips it. No skipped/unknown entry records the loss. (Same plain-object danger pattern as BUG-028 but in the snapshot write path, not stage lookup.)
- 表面 / 边界：工具/Host/证据投影 / deals_snapshot captureSnapshot write path
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-06-snapshot-proto-id.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/DATA-CONTRACT.md:113 (deals_snapshot 捕获快照时保留第一行并把后续重复行写进 skipped；不静默重复计入)
- docs/design/DATA-CONTRACT.md:171 (deals_snapshot 只写 快照/；快照记录当前商机金额与阶段)
- docs/design/EVIDENCE.md:84 (无法归属/坏行进 unknowns，不静默)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/engine/snapshot.ts:175-195 — const entries: Record<string, any> = {}; entries[row.id] = { amountCents, stage }; Object.keys(entries).length is the reported count.

未验证边界：Only the __proto__ key tested; other special keys (constructor/toString) become own properties on assignment so are not affected. ID values are arbitrary strings per contract; no restriction forbids '__proto__'.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-06-snapshot-proto-id.ts](../../../tests/repro/BUG-075/repro-06-snapshot-proto-id.ts)
- [lib.ts](../../../tests/repro/BUG-075/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-075\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-075"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-075\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
