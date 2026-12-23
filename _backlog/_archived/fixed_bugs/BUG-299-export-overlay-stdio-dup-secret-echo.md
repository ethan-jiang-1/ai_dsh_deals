---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-299：export-overlay的stdio空命令与重复server分支原样回显疑似明文密钥

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-31 Ch.07 密钥零回显边界 Fuzz）

## 症状
继 BUG-069、BUG-115 后第 3 次同类漏点：`--mcp-stdio 'sk-...='`（空命令）与重复 `--mcp-http sk-...=...` 分支在报错 stderr 中原样回显疑似明文密钥。

## 分诊与授权
- 严重级：P1 — 违背 `OPERATIONS.md:42` 明文密钥零回显契约（同机制第 3 次复发）
- 表面 / 边界：工具链（`tools/export-overlay.ts:116`、`guard-policy.ts:552`） / ② 行为
- DSH 不变量：明文密钥零回显
- 触及面：安全工具链
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 直接执行以下 CLI 命令
边界：`tools/export-overlay.ts:116`、`packages/dsh-deals-butler/src/engine/guard-policy.ts:552` — 实际输出：
```text
exit=1 | STDERR: export-overlay: --mcp-stdio 缺少可执行命令（server=sk-1234567890abcdef）
exit=1 | STDERR: export-overlay: --mcp-stdio 缺少可执行命令（server=Bearer abcdef1234567890）
exit=1 | STDERR: export-overlay: --mcp-stdio 缺少可执行命令（server=ghp_12345678901234567890）
exit=1 | STDERR: export-overlay: MCP serverName 重复：sk-1234567890abcdef
```

## 根因（假设 → 已证）
两处报错均在密钥脱敏/校验之前直接插值原始 `serverName`（且 `sk-...` 符合 `SERVER_NAME_PATTERN`）。

## 牵出的失败类
同机制第 3 次（继 BUG-069/115）｜处置：本轮仅建卡，建议统一脱敏错误构造器类修。

## 修法

Imported detectPlaintextSecret from guard-policy.ts into tools/export-overlay.ts, added redactSecret() returning [REDACTED_SECRET] for secret-like values in --mcp-stdio empty-command and duplicate-key error messages, and added defense-in-depth redaction in the top-level CLI catch handler so stderr never echoes plaintext secrets (paired with B3's guard-policy.ts sanitizeForError fix for duplicate serverName errors).；Added sanitizeForError helper using detectPlaintextSecret to redact secret-like serverName values in duplicate server and all other serverName-interpolated error messages in generateCordisOverlayYaml.

## 修复判据

- stdio empty command with sk-/Bearer/ghp_ serverName exits non-zero without echoing the secret and emits [REDACTED_SECRET]
- duplicate --mcp-http serverName with secret-like name exits non-zero without echoing the secret and emits [REDACTED_SECRET]
- Duplicate serverName error never echoes sk-/Bearer/ghp_ secrets
- Other serverName-interpolated errors in guard-policy.ts redact secrets

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts",
    "tools/export-overlay.ts",
    "tests/tools/dual-guard-and-overlay-cli.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 1,
    "output": "✖ BUG-299: export-overlay redacts secret-like serverName in stdio empty command and duplicate server errors\nAssertionError [ERR_ASSERTION]: stdio empty command with sk- key: leaked secret in output:\nexport-overlay: --mcp-stdio 缺少可执行命令（server=sk-1234567890abcdef）"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/dual-guard-and-overlay-cli.tooling.test.ts"
  }
}
```
