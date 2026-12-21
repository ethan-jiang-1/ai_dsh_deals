---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-115：export-overlay 未声明 server 的 --mcp-http-cred key 被原样回显到 stderr，含 sk- 明文密钥仍输出

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 变异反例（BUG-069 修后同 CLI 另一分支）：对 --mcp-http-cred 传 sk- 形态 key 且 server 未声明，检查 stderr 是否脱敏。

## 症状

`tools/export-overlay.ts --mcp-http-cred sk-live-secret1234567890=SOME_REF`（server 未声明）走 unmatched 分支时把 server key 原样写进 stderr：`export-overlay: --mcp-http-cred/--mcp-http-header/--mcp-stdio-arg 指向未声明的 MCP server：sk-live-secret1234567890`。BUG-069 已修的 `--allow-mcp-tool/--allow-mcp-server` 校验失败分支会脱敏，但同一条 CLI 的 cred/header/arg unmatched 分支没有 detectPlaintextSecret 检查/脱敏。

## 分诊与授权

- 严重级：P2 — 明文密钥零回显承诺被破坏（stderr 回显疑似明文密钥）。
- 表面 / 边界：工具链 export-overlay CLI / ② 行为（真实 CLI 子进程）
- DSH 不变量：明文密钥零回显
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-115/repro-cli-unmatched-cred-echo.ts`（exit 1 = 缺陷复现）。

合同依据：docs/operations/OPERATIONS.md:42「…拒绝中文/全角语境及 `github_pat_` 等明文密钥且零回显…」；已修 BUG-069 的路径。

代码：tools/export-overlay.ts:126-134（unmatched 列表拼 Error 无脱敏）、:85/:90。

## 根因（假设 → 待证）

matched/unmatched 错误分支漏加 detectPlaintextSecret；同 CLI 其它分支已做。修法：统一走同一脱敏函数。

## 修法

export-overlay 的 unmatched 分支不再回显 offending server 名（它可能就是疑似明文密钥）：改为只报数量与核对提示（--mcp-http-cred/--mcp-http-header/--mcp-stdio-arg 指向未声明的 MCP server（N 个）…），保留 exit 1。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-cli-unmatched-cred-echo.ts](../../../tests/repro/BUG-115/repro-cli-unmatched-cred-echo.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/export-overlay.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-115/repro-cli-unmatched-cred-echo.ts",
    "exit": 1,
    "output": "BUG: unmatched credential server key echoed secret to stderr"
  },
  "green": {
    "command": "node tests/repro/BUG-115/repro-cli-unmatched-cred-echo.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
