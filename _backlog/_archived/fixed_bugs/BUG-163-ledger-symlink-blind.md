---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-163：数据表经数据目录内符号链接提供时 loadTable 正常读、ledgerSignature 却不含它：改金额后指纹不变，漂移检测不报

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 指纹读集差分：目录内 symlink 的表改金额后 computeLedgerSignature 是否变。

## 症状

数据表经数据目录内符号链接提供时 loadTable 正常读到，但 ledgerSignature 跳过含符号链接的路径：把链接文件的 1000 改成 999999 后指纹 22e7edaa0f6f9f48 不变，漂移检测不报。

## 分诊与授权

- 严重级：P2 — ledgerSignature 对数据目录内符号链接的改动盲（docs 说覆盖 20 个关键表）。
- 表面 / 边界：engine（ledger-signature.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-ledger-symlink-blind.ts`（exit 1 = 缺陷复现）。

依据：docs/design/EVIDENCE.md:25 ledgerSignature 覆盖 asOf、quarter 及 20 个关键表/规则/状态文件；ledger-signature.ts:64 `if (hasSymlinkComponent(rootDir, rel)) return`；data.ts 允许目录内链接。

## 根因（假设 → 已证）

已证 — 指纹对任何含 symlink 的路径直接跳过，而 loadTable 读它。

## 修法

hashContainedFile 改 realpath + isPathInside 校验后跟随目录内符号链接，不再整段跳过（目录外仍拒绝）。

## 牵出的失败类

同「ledgerSignature 与 loadTable 读集不一致」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（链接内容改动后指纹变化）；修前 exit 1。
- 负控/邻接：跨目录链接仍拒（安全）；普通文件指纹不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-ledger-symlink-blind.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-ledger-symlink-blind.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
