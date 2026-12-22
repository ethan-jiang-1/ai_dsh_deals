---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-153：CSV 重复的「额外列」表头会整表拒绝，等价 xlsx 忽略额外列可读（同一张表两路径差分）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 CSV↔xlsx 差分：同一张含重复额外列的表用 CSV 与 xlsx 分别读。

## 症状

CSV 里重复的额外列名（两个空表头、或两个同名的额外列，例如两个「备注2」）会让整表因「表头重复」被拒绝，而等价 xlsx 忽略额外列可读——同一张表两路径差分。合同说「额外列会被忽略；重复表头…会被报告」，但未区分必需列重复 vs 额外列重复，且与 xlsx 行为矛盾。

## 分诊与授权

- 严重级：P2 — 合法数据被拒、CSV 与 xlsx 两条路径不一致（同 BUG-007 家族）。
- 表面 / 边界：engine（csv.ts parseCsv）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-csv-extra-duplicate-header.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md:42「额外列会被忽略」；:73 xlsx「额外列忽略」。

## 根因（假设 → 已证）

已证 — csv.ts 对任意重复表头都整表拒绝，而 xlsx 只校验数据合同列的重复。

## 修法

CSV 重复表头只校验合同列+映射源列，重复额外列被忽略（与 xlsx 对齐），重复必需列仍拒绝。

## 牵出的失败类

同 BUG-007「xlsx 额外列拒绝表」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（额外列重复被忽略，必需列重复仍报错）；修前 exit 1。
- 负控/邻接：重复必需列仍拒。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-csv-extra-duplicate-header.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-csv-extra-duplicate-header.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
