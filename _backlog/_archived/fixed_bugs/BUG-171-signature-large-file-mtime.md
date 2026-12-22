---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-171：合法 >2MiB 表的 ledgerSignature 只哈希 size+mtime 不读内容：同大小且 mtime 保留的改额不触发漂移

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 指纹覆盖：3MB 表同字节改金额并 utimes 保留 mtime，看签名是否变。

## 症状

合法 >2MiB 表（商机表上限 5MiB）的 ledgerSignature 只哈希 size+mtime 不读内容：3MB 商机表 OPP-0 金额 1000000→9000000（同字节数）并 utimes 保留 mtime 后，签名仍 091e2fc549f209fd、loadTable 已读新值 9000000、size 2,910,920 不变、mtimeMs 相同——漂移检测不报。

## 分诊与授权

- 严重级：P2 — 漂移漏报（同 BUG-123 家族）：时间戳保留的同步/复制/回滚改额后不提示；常规写入会改 mtime，故非主路径。
- 表面 / 边界：engine（ledger-signature.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/analysis-followup/repro-b-signature-large-file-mtime.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25 ledgerSignature 覆盖关键表/规则/状态文件；ledger-signature.ts:5-8 自述 content digests / same-day edits trigger drift warning；data.ts:17 MAX_TABLE_BYTES=5MiB。

## 根因（假设 → 已证）

已证 — ledger-signature.ts:72-77 仅 size <= 2MiB 才 hash body，否则只 hash mtimeMs；2MiB 门槛合同未写。

## 修法

去掉 >2MiB 只哈希 size+mtime 的分支，所有文件都哈希内容（mtime 保留的改额也变签名）。

## 牵出的失败类

同 BUG-123「ledgerSignature 覆盖上限」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（同尺寸内容改后签名变化）；修前 exit 1。
- 负控/邻接：≤2MiB 原内容摘要路径不变。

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
    "command": "node tests/helpers/hunt2/analysis-followup/repro-b-signature-large-file-mtime.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-b-signature-large-file-mtime.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
