---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-069：export-overlay 的 --allow-mcp-tool/--allow-mcp-server 校验失败会把疑似明文密钥原样回显到 stderr，违反“明文密钥零回显”

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：现有 overlay-dump-smoke 的零回显只测 apiKeyEnv/model/baseUrl 三个分支，未覆盖 --allow-mcp-tool/--allow-mcp-server。复现脚本：GCB-07-allowlist-secret-echo.ts（exit 1 = 复现）

## 症状

`--allow-mcp-tool 'sk-gcb07-…'`（非法 MCP 工具名）与超 32 位的 `--allow-mcp-server 'sk-gcb07-…'` 都使 CLI exit 1，但 `generateGuardPolicyJson` 的 reason 字符串把非法 toolName/server 原样拼回：stderr 分别打印「非法 MCP 工具名…：sk-…」「非法 MCP 服务名…：sk-…」。`detectPlaintextSecret` 没有覆盖这两个 flag 的校验分支，故明文进入 stderr/日志。

预期：任何参数里出现疑似明文密钥时，CLI 应拒绝生成且错误信息不包含该值（与 apiKeyEnv/model/baseUrl 现有零回显测试一致）。

## 分诊与授权

- 严重级：P2 — P2：安全卫生/明确承诺违背，密钥可进入终端日志；只影响调用者自己把密钥传给 allowlist 参数，非远程泄露。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/GCB-07-allowlist-secret-echo.ts
# exit 1 = 缺陷复现
```

合同依据：docs/operations/OPERATIONS.md L41（管理员级 CLI“拒绝明文密钥且零回显”）；tools/README.md:13（拒绝明文密钥且零回显）；tools/export-overlay.ts:26（--api-key-env 禁填明文）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/guard-policy.ts:212-237（reason 插值 toolName/serverName）；tools/export-overlay.ts:124-130（throws reason）

现有 overlay-dump-smoke 的零回显只测 apiKeyEnv/model/baseUrl 三个分支，未覆盖 --allow-mcp-tool/--allow-mcp-server。不是 BUG-026 的重复；后者是 Config schema 不生效，这是错误消息回显。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-07-allowlist-secret-echo.ts](../../../tests/repro/BUG-069/GCB-07-allowlist-secret-echo.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-069/GCB-07-allowlist-secret-echo.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-069/GCB-07-allowlist-secret-echo.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
