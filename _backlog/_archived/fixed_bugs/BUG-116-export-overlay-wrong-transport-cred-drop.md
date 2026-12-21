---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-116：已声明但 transport 不匹配的 --mcp-http-cred（stdio server）被接受后静默丢弃，exit 0、YAML 中无该凭据

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 邻接变体（BUG-070 修的是“未声明 server”）：传 --mcp-stdio localmcp=npx 与 --mcp-http-cred localmcp=MY_REF，server 名已声明但类型不适用，观察 exit 0 且 YAML 无凭据。

## 症状

`--mcp-stdio localmcp=npx --mcp-http-cred localmcp=MY_REF`：名字已声明所以 unmatched 检查放行 → 但 stdio 分支不会使用 credentialRef → exit 0、stderr 空、YAML 无 MY_REF、无任何告警。管理员会以为凭据已绑定；--mcp-http 配 --mcp-stdio-arg 反方向同样静默丢。

## 分诊与授权

- 严重级：P2 — 只校验 serverName 是否声明，未校验 map 种类与 transport 匹配；静默丢失凭据易造成未认证。
- 表面 / 边界：工具链 export-overlay CLI / ② 行为（真实 CLI 子进程）
- DSH 不变量：fail-loud（参数不适用应报错）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-116/repro-cli-wrong-transport-cred-drop.ts`（exit 1 = 缺陷复现）。

合同依据：tools/export-overlay.ts:29-32 CLI help（--mcp-http-cred 为对应 HTTP MCP 绑定）；BUG-070 的验收承诺。

代码：tools/export-overlay.ts:126-134（unmatched 只按 declaredServers 名字集合判）、:104-123（cred/header 只挂 HTTP，stdio args 只挂 stdio）。

## 根因（假设 → 待证）

unmatched 只查 serverName 是否在 declaredServers；未查 map 种类与 transport 匹配。修法：不适用时 fail-loud 或正确应用。

## 修法

声明完 mcpServers 后分出 httpServers / stdioServers：--mcp-http-cred/--mcp-http-header 只允许用于 --mcp-http 声明的 HTTP server，--mcp-stdio-arg 只允许用于 --mcp-stdio 的 stdio server；不匹配则 fail-loud（exit 1，报数量不回显名字），不再静默丢弃凭据/参数。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-cli-wrong-transport-cred-drop.ts](../../../tests/repro/BUG-116/repro-cli-wrong-transport-cred-drop.ts)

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
    "command": "node tests/repro/BUG-116/repro-cli-wrong-transport-cred-drop.ts",
    "exit": 1,
    "output": "BUG: credential flag for stdio server accepted then silently dropped"
  },
  "green": {
    "command": "node tests/repro/BUG-116/repro-cli-wrong-transport-cred-drop.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
