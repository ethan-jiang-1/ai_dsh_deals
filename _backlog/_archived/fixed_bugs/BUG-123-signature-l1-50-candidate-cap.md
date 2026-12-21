---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-123：ledgerSignature 只取前 50 个 L1 候选文件，快照可含第 51 个有效远端文档 → 该文档改动不触发指纹

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 差分：缓存/L1 放 50 个空 .md 占位 + 1 个有效文档，remoteCache.documents 有 z-valid 且 excerpt 变，但 computeLedgerSignature 不变（候选上限先到 50）。

## 症状

`缓存/L1/` 里 50 个 `a00..a49-empty.md`（空正文→skipped）在前、`z-valid.md` 在后：快照 remoteCache.documents 有 z-valid 且 excerpt 随内容变；但 computeLedgerSignature 因候选 50 个用尽（ledger-signature.ts:45,112-118）不看 z-valid，改内容指纹不变 → 漂移灯不亮。remote-cache 的 50 上限只在成功 push 文档后累计（docs.length>=50）。

## 分诊与授权

- 严重级：P2 — 极端（>50 候选）下快照内容变而 ledgerSignature 不变，漂移提示漏报。
- 表面 / 边界：engine ledger-signature ↔ remote-cache / ② 行为（buildHomeSnapshot+computeLedgerSignature 直接调用）
- DSH 不变量：ledgerSignature 与 snapshot 同源覆盖
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-123/repro-signature-l1-50cap.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25 ledgerSignature 与 snapshot 同源；B1.5 note 说纳入有界排序遍历 缓存/L1/；tests remote-cache-and-provenance.contract.test.ts:164-171「ledgerSignature must detect 缓存/L1/ file changes」。

代码：ledger-signature.ts:45,112-118（候选数到 50 就停，不管是否空文档）；对照 remote-cache.ts:39,315,333-336。

## 根因（假设 → 待证）

两处 50 上限计的是不同东西（候选路径 vs 有效文档）；签名遍历按候选计数提前 break。修法：按有效文档或对前 50 个成功解析的文档计入。

## 修法

ledger-signature 的 collectRemoteL1Files 改为按「有效文档」计数到 50（与 loadRemoteCache 相同语义）：对候选文件读 frontmatter，body 为空（或 >2MB）的不占额度；复用 remote-cache 导出的 parseRemoteFrontmatter 与 MAX_REMOTE_CACHE_FILE_BYTES。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-signature-l1-50cap.ts](../../../tests/repro/BUG-123/repro-signature-l1-50cap.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/remote-cache-and-provenance.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-123/repro-signature-l1-50cap.ts",
    "exit": 1,
    "output": "BUG: snapshot includes a 51st valid remote doc that ledgerSignature ignores (50-candidate cap)"
  },
  "green": {
    "command": "node tests/repro/BUG-123/repro-signature-l1-50cap.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/remote-cache-and-provenance.contract.test.ts"
  }
}
```
