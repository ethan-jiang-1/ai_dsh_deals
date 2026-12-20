---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-038：快照 capturedAt 的日期周边空白被接受却原样存储，字符串比较把晚于 asOf 的快照当成“严格早于”的基线

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变形：快照 capturedAt 带首尾空白的 ` 2026-12-30 `；parseIsoDate 会 trim 校验通过，却保存原串，latestSnapshotBefore 用字符串字典序把它当严格早于 asOf=2026-12-17 的基线

## 症状

listSnapshots 用 parseIsoDate(parsed.capturedAt)（会 trim）校验通过，却保存原始带空格值；latestSnapshotBefore 用 `snapshot.capturedAt < asOf` 字符串比较，空格(0x20) < '2'(0x32)，该未来快照被选为基线：listed=1、listedSkipped=[]、baseline=` 2026-12-30 `。

预期：capturedAt=` 2026-12-30 ` 对 asOf=2026-12-17 不是严格更早，不应成为基线；若视为无效日期，应进入 skipped。

## 分诊与授权

- 严重级：P2 — 违反“严格早于 asOf”的基线规则，可让 Pipeline 虚高/周环比用未来快照；解析接受与存储/比较口径不一致。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/10-snapshot-whitespace-capturedat.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#周快照-快照yyyy-mm-ddjson (L169–L170: capturedAt 必须有效；只比较严格早于 asOf 的最近快照)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/snapshot.ts:100,125,146

需快照 JSON 的 capturedAt 带空白；手工编辑/导入时容易发生。其他入口的 normalizeAsOf 会 trim，说明日期规范化约定存在；snapshot 未沿用。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

capturedAt 校验通过后要规范化为 trim 后的 ISO 日期再保存和比较（或拒绝首尾空白）；latestSnapshotBefore 应基于 parseIsoDate 的 ms 比较，不能用原始字符串字典序。补带空白的 capturedAt 回归。

## 修复判据

- 复现命令 exit 0，且capturedAt=` 2026-12-30 ` 对 asOf=2026-12-17 不是严格更早，不应成为基线；若视为无效日期，应进入 skipped。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [10-snapshot-whitespace-capturedat.ts](../../../tests/repro/BUG-038/10-snapshot-whitespace-capturedat.ts)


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
    "command": "node --test --test-name-pattern \"BUG-038\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-038"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-038\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
