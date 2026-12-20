---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-064：load_tools 守卫读 `arguments.names`，DSH 0.3.0-rc.4 的真实参数是必填 `arguments.tools`：所有合法按需 MCP 加载被拒，错误字段反被放行

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：附带第二层不一致：DSH 的 `publicToolName` 会把 raw name 中非 [A-Za-z0-9_-] 字符替换为 `_`，超 64 字符还会加 hash 后缀（dsh-mcp-client/src/tools.ts:155-160），load_tools 的 catalog/参数用 raw name，而 guard 用 `mcp__server__<raw>` 去比 `allowedMcpTools` 里的公开名；即使改对 `tools` 字段，带点号/超长 raw 名的只读工具仍会匹配失败。复现脚本：GCB-02-load-tools-argument-mismatch.ts（exit 1 = 复现）

## 症状

`evaluateGuardDecision` 的 loader 分支读取 `args.names`（guard-policy.ts:169-189），但 DSH 0.3.0-rc.4 `McpToolLoader` 的 tool parameters 是 `{tools: {type:'array', required:true}}` 且 execute 调 `this.load(args.tools, exec.agent)`（安装源码 dsh-mcp-client/src/tool-loading.ts:60-68，lib/index.js 同）。对真实 `{tools:['erp_query_receivables']}` 守卫返回「拒绝参数不明确」，合法工具永不能加载；相反 `{names:['erp_query_receivables']}` 返回 null（DSH 参数 schema 是 open object root，额外字段允许）。

预期：管理员按 CLI 写入 `readonly-guard-policy.json` 的白名单只读 MCP 工具应能通过 `mcp__<srv>__load_tools` 按需加载；guard 的原子校验应读取 DSH 实际声明的参数。

## 分诊与授权

- 严重级：P1 — P1：管理员只读 MCP 的按需加载链路整体不可用（与 BUG-026 同类的 schema/语义假绿）；且 load_tools 的实际请求体不在校验范围内。它是 fail-closed，不直接越权，故 P1 非 P0。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/<本卡编号>/GCB-02-load-tools-argument-mismatch.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/ARCHITECTURE.md L163（`load_tools` 越权批请求）；docs/operations/OPERATIONS.md L40（`load_tools` 越权批请求、只读 MCP 白名单）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/guard-policy.ts:165-189（args.names）；对比 DSH dsh-mcp-client/src/tool-loading.ts:60-68（parameters.tools / this.load(args.tools)）

附带第二层不一致：DSH 的 `publicToolName` 会把 raw name 中非 [A-Za-z0-9_-] 字符替换为 `_`，超 64 字符还会加 hash 后缀（dsh-mcp-client/src/tools.ts:155-160），load_tools 的 catalog/参数用 raw name，而 guard 用 `mcp__server__<raw>` 去比 `allowedMcpTools` 里的公开名；即使改对 `tools` 字段，带点号/超长 raw 名的只读工具仍会匹配失败。现有测试把 `names` 当作事实（tests/tools/mcp-readonly-guard.tooling.test.ts 等），未触及真实 DSH schema。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-02-load-tools-argument-mismatch.ts](../../repro/BUG-064/GCB-02-load-tools-argument-mismatch.ts)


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
    "command": "node _backlog/repro/BUG-064/GCB-02-load-tools-argument-mismatch.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-064/GCB-02-load-tools-argument-mismatch.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
