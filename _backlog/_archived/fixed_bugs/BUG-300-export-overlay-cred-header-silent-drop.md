---
status: 已修
severity: P1
opened: 2026-12-23
source: toolchain
---

# BUG-300：export-overlay静默吞掉空凭据引用、无凭据Header与URL密钥参数

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-31 Ch.07 overlay CLI 负例 Fuzz）

## 症状
1) `--mcp-http-cred crm=` 空值退出 0，生成无 `headers` 且 `expandTemplates: false` 的配置；
2) 无 cred 时畸形 `--mcp-http-header $'crm=X-Bad: injected\r\nfoo: bar'` 退出 0 被静默丢弃；
3) 重复 `--mcp-http-cred` 首个为 `sk-...` 第二个为 `VALID_REF` 时退出 0 静默覆盖；
4) URL 查询参数 `?api_key=abc123def4567890` 退出 0 并明文写入 YAML。

## 分诊与授权
- 严重级：P1 — 静默丢弃管理员安全参数且允许 URL 查询串明文密钥落盘（BUG-070/116 兄弟）
- 表面 / 边界：工具链（`tools/export-overlay.ts:80-90`、`guard-policy.ts:563-575`） / ② 行为
- DSH 不变量：fail-loud / 明文密钥零落盘
- 触及面：安全工具链
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 直接执行 `node tools/export-overlay.ts` 对应 4 组参数
边界：`tools/export-overlay.ts:80-90`、`packages/dsh-deals-butler/src/engine/guard-policy.ts:563-575` — 4 组均 `exit=0`（空 cred 无 headers、换行注入 header 静默丢弃、首个明文密钥被覆盖、`?api_key=...` 原样写进 YAML）。

## 根因（假设 → 已证）
`credMap.set`/`headerMap.set` 后写覆盖前写；`credRef === ''` 时跳过 header 正则校验；`detectPlaintextSecret` 仅匹配固定前缀，漏掉 URL query 凭据参数。

## 牵出的失败类
CLI 参数后写覆盖与 fail-open（邻接 BUG-070/116）｜处置：本轮仅建卡。

## 修法

Hardened CLI flag parsing in tools/export-overlay.ts to reject empty --mcp-http-cred and --mcp-http-header values, reject CR/LF characters before trimming --mcp-http-header values, and reject duplicate --mcp-http-cred / --mcp-http-header keys loudly with redactSecret(k). Verified URL query secrets (?api_key=...) and uncoupled malformed headers fail loud with exit 1 and zero secret echo. (Note: --mcp-stdio-env does not exist in this repository.)；Validated headerName against CRLF and HEADER_NAME_PATTERN even when credentialRef is omitted; rejected explicit empty credentialRef; extended SECRET_PATTERN to catch URL query credentials (api_key/apikey/token/access_token/secret/client_secret/password/key) with non-empty values.

## 修复判据

- empty --mcp-http-cred crm= exits non-zero
- malformed/CRLF --mcp-http-header without cred (including trailing CRLF) exits non-zero
- duplicate --mcp-http-cred (secret-like first, valid second) exits non-zero without echoing the secret
- duplicate --mcp-http-header exits non-zero
- URL query secret (?api_key=...) exits non-zero without echoing the secret value
- CRLF/malformed headerName rejected even with no credentialRef
- Explicit empty credentialRef rejected
- URL query secrets detected by detectPlaintextSecret and rejected by generateCordisOverlayYaml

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
    "output": "✖ BUG-300: export-overlay rejects empty cred, uncoupled/CRLF header, duplicate cred/header, and URL query secrets loudly\nAssertionError [ERR_ASSERTION]: header with trailing CRLF without cred: expected non-zero exit, got stdout=...expandTemplates: false"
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
