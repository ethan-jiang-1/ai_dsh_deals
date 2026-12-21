---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-122：远端 L0 商机表重复「金额」表头照单全收，最后一个重名列静默生效（本地 loadTable 会整表拒绝）

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 差分（同一 CSV 本地 loadTable vs remote-cache）：本地 data.ts:196-199 返回「表头重复」，远端却同表接收且 last-wins。

## 症状

表头 `商机ID,商机名称,客户,金额,金额,阶段`、行 `…,13000000,13500000,商务谈判` 通过，远端金额取最后一个 13500000（冲突差额外 150,000,000 分）、无 skipped；同一 CSV 在本地 loadTable 会被「表头重复」拒绝。remote-cache 直接 parseCsv 后只检查 headers.length>0 / hasStandard，全文无 duplicateHeaders 检查；rawFields[headers[i]]=… 同名后写覆盖。

## 分诊与授权

- 严重级：P2 — 远端表重复表头任取最后一列，可能静默取错金额制造假冲突或抹掉真冲突。
- 表面 / 边界：engine remote-cache / ② 行为（buildHomeSnapshot 直接调用）
- DSH 不变量：与本地表解析同一口径（重复表头整表拒绝）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-122/repro-remote-duplicate-header.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md「输入格式」重复表头会被报告；本地 src/engine/data.ts:196-199 明说「表头重复：…」。

代码：src/engine/remote-cache.ts:420-428（无 duplicateHeaders 检查）。

## 根因（假设 → 待证）

remote-cache 复制了 data.ts 的表头校验逻辑但漏了 duplicateHeaders 分支。

## 修法

remote-cache 在 parseCsv 后先查重复表头（与 data.ts loadTable 同口径），命中就写 skipped「远端商机表表头重复：…，已整表跳过」并把 parsedCsv 置 null，不再 last-wins 取重复列。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-remote-duplicate-header.ts](../../../tests/repro/BUG-122/repro-remote-duplicate-header.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/remote-cache-and-provenance.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-122/repro-remote-duplicate-header.ts",
    "exit": 1,
    "output": "BUG: duplicate 金额 header accepted, last duplicate column silently wins"
  },
  "green": {
    "command": "node tests/repro/BUG-122/repro-remote-duplicate-header.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/remote-cache-and-provenance.contract.test.ts"
  }
}
```
