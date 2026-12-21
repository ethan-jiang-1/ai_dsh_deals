---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-114：写动作动词仍被常见拼写绕过：execute_sql / execute_command / batchdelete / READDELETE / deleteproject 都通过 isWriteVerbToolName 且可写入白名单

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 反例变异（BUG-068 修后剩余变体）：对写动词判定词法做枚举探测，5 个常见名仍 isWriteVerbToolName=false，generateGuardPolicyJson ok，evaluateGuardDecision=null（允许）。

## 症状

`mcp__erp__execute_sql` / `execute_command` / `batchdelete` / `READDELETE` / `deleteproject` 都通过 `isWriteVerbToolName` 且可写入 `allowedMcpTools`：动词表只有 exec/run 没有 execute，边界要求 _/./ 或 camel 分隔；compact 只 startsWith 动词而无词边界/批前缀检查，READDELETE 全大写不拆，deleteproject 的 project 不在后缀白名单。实测 5 行全 ALLOW，policy json ok=true，decision allow。

## 分诊与授权

- 严重级：P2 — 需管理员先把该工具写进 allowedMcpTools（与已修 BUG-068 的 P2 先例一致），但「单调写动词拒绝」是合同硬承诺。
- 表面 / 边界：engine guard-policy / ② 行为（isWriteVerbToolName + evaluate 直接调用）
- DSH 不变量：单调默认拒绝写工具/写动作
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-114/repro-write-verb-gaps.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:175「单调默认拒绝写工具、写动作动词（含 +20 副作用动词、`add`、前缀与紧凑无分隔形式）」；已修 BUG-068 只覆盖 move/rename/copy/upload/append/save/deletefile/delete2。

代码：guard-policy.ts:36-46（无 execute）、:230-242（compact 前缀词法）。

## 根因（假设 → 待证）

动词表 + 前缀词法启发式无法覆盖全部写动作。修法：把 execute 作为 exec 等价词，compact 检查任意词边界（含全大写/batch 等前缀），或改成显式只读 allowlist。

## 修法

WRITE_VERB_LIST 加 execute；compact 前缀剥离单独加 batch|bulk|mass|multi|auto（避免和 de 前缀互相吞字）；对 read/list/get/query/... 前缀后的余串也做 write-verb 检查（READDELETE）；suffix 白名单加 project/projects（deleteproject）。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-write-verb-gaps.ts](../../../tests/repro/BUG-114/repro-write-verb-gaps.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-114/repro-write-verb-gaps.ts",
    "exit": 1,
    "output": "BUG: write-verb guard allowed: mcp__erp__execute_sql, mcp__erp__execute_command, mcp__erp__batchdelete, mcp__erp__READDELETE, mcp__erp__deleteproject"
  },
  "green": {
    "command": "node tests/repro/BUG-114/repro-write-verb-gaps.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/mcp-readonly-guard.tooling.test.ts"
  }
}
```
