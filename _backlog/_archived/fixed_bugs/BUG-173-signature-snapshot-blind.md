---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-173：ledgerSignature 不含 快照/*.json：新增周快照使周环比从不可用变可用、结论改变，但指纹不变

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 指纹覆盖：captureSnapshot 前后同 asOf 的 weekOverWeek.available 变 true 但签名不变。

## 症状

ledgerSignature 不含 快照/*.json：新增周快照使周环比从不可用变可用、结论改变，但指纹不变、不触发漂移。无 快照/ 时 weekOverWeek.available=false；captureSnapshot(2026-12-11) 后同 asOf 变 true → 签名仍 dd629c44107fd38a。

## 分诊与授权

- 严重级：P2 — 漂移漏报：deals_snapshot 新写/修改快照后旧会话结论已变却不提示。
- 表面 / 边界：engine（ledger-signature.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/analysis-followup/repro-d-signature-snapshot-blind.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25 ledgerSignature 覆盖关键表/规则/状态文件；runOverview/runHealth 把快照 sourceOfSnapshot 放进 sources.read；快照是周环比与 Pipeline 虚高的输入。

## 根因（假设 → 已证）

已证 — ledger-signature.ts SIGNATURE_FILES 只列 24 个表/规则/状态文件 + collectRemoteL1Files，不枚举 快照/ 下 .json。

## 修法

ledger-signature 枚举 快照/*.json（realpath containment、排序）并逐个哈希。

## 牵出的失败类

同「ledgerSignature 漏覆盖输入」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（新增快照后签名变化）；修前 exit 1。
- 负控/邻接：无快照时原签名不变。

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
    "command": "node tests/helpers/hunt2/analysis-followup/repro-d-signature-snapshot-blind.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-d-signature-snapshot-blind.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
