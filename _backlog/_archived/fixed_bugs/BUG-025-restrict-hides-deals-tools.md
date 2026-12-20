---
status: 已修
severity: P0
opened: 2026-12-20
source: e2e
---

# BUG-025：ctx.tools.restrict 把 deals preset 全部工具从真实模型请求里隐藏，只剩 cua_run_code

> 严重级别：P0｜发现：2026-12-20｜状态：已修

## 抓法

2026-12-20 隔离 DSH_HOME + 本地 OpenAI-compatible mock 模型 + 真实 Chrome 走 首页→带入会话→选模型→发送；截获 chat/completions 的 tools 数组，并与临时关闭 restrict 的对照重跑比对。

## 症状

在 commit `b79c6ea` 的隔离 DSH `0.3.0-rc.4` harness 中走真实老板路径：首页 → 展开「这笔报价能不能接」→「带入会话核查」→ 选择模型 → 发送草稿。发往模型的 `POST /v1/chat/completions` 请求 `tools` 只有 `["cua_run_code"]`；system prompt 第一段确实是「你是『生意管家』…」的 deals persona。`deals_scan`、`deals_overview`、`deals_health`、`deals_quote`、`deals_snapshot`、`read`、`glob`、`grep`、`skill`、`schedule_*`、`ask_user_question` 全部不在模型工具列表里。模型没有任何生意管家业务工具可调用，真实会话主路径阻塞（唯一可见的 `cua_run_code` 又被只读 guard 拒绝）。

这是一处 V2-05 的回归：临时把 `registerTools` 中的 `ctx.tools.restrict(...)` 分支关掉并重建后，完全相同的 mock 模型流程会发出 15 个工具（`deals_*`、`read`/`glob`/`grep`/`skill`/`schedule_*`/`ask_user_question`、`cua_run_code`）；恢复该分支后又只剩 `cua_run_code`。真实浏览器中的 toolview、证据芯片与右侧证据面板在临时关闭 restrict 的对照跑中均正常工作。

## 分诊与授权

- 严重级：P0 — 真实 deals 模型请求没有业务工具，核心会话主路径不可用，直接阻塞「老板第一分钟」产品承诺。
- 表面 / 边界：tools / preset（真实 DSH 会话，模型可见面） / ④ 真挂载 + 真实会话
- DSH 不变量：模型可见工具必须与 Agent 的实际 `visible(scope)` 一致；限制必须按真正的 Agent scope 语义生效，不能只看 preset 根 scope。
- 触及面：无（只读测试；本卡只报告，未改产品源码）
- 授权：P0 需用户明确授权后才能修复；当前状态 `排查中`。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/BUG-025/repro-restrict-tools.ts
# exit 1
# REPRO tools sent to the deals model: ["cua_run_code"]
# REPRO request roles: ["system","user","user","user","user"]
# REPRO FAIL: deals preset tools are missing from the real model request: ["deals_scan","deals_overview","deals_health","deals_quote","deals_snapshot","read","glob","grep","skill","schedule_create","schedule_edit","schedule_list","schedule_view","ask_user_question"]
```

边界：同一 mock 模型流程下临时注释 `registerTools` 的 `ctx.tools.restrict(...)` 分支并 rebuild（未入库，随后已还原）后，首次请求的工具为 15 个；恢复该分支后再次只剩 `cua_run_code`。mock 为本地 OpenAI-compatible 服务，无外部 API Key、无真实网络。

## 根因（假设 → 已证）

- 已证：`registerTools`（`packages/dsh-deals-butler/src/tools/tooling.ts`）在 deals preset generation scope 调用 `ctx.tools.restrict({ allow: computeAllowedInheritedTools(policy, inherited) })`。默认空 policy 下 `allow` 为 `[]`（正常条件：`computeAllowedInheritedTools` 只加 MCP 白名单，不含内置只读工具）。
- 已证：DSH `0.3.0-rc.4` 的 `ToolsService.visible(scope)` 对 scope 链上 restricion 取交集，只无条件放回 **viewing scope 自己** 的 registrations。实际模型步的 Agent scope 是 preset scope 下的子 scope，所以 preset 的 14 个业务/只读工具对它是 inherited，被 `allow: []` 滤掉；只剩 Agent own 的 `cua_run_code`。
- 已证（门禁盲区）：`probes/harness-smoke.ts` 只从 preset generation scope 调 `ctx.tools.getAll(scope)`；该视图把 same-scope own candidates 无条件放回，检查依然全绿，掩盖了真实模型请求工具缺失。

## 牵出的失败类

同机制第 1 次（V2 安全加固引入）｜处置：真实模型请求面的 golden 断言缺席；`probe:harness` 的 scope 盲点需补。本卡是「只验证 preset 根 scope 的工具可见性、没有验证 Agent 模型请求面」的失败类探针。

## 修法

在 DSH `0.3.0-rc.4` 原生支持的 Agent scope 做限制：保留所有 preset 内置只读工具在模型工具列表中，同时隐藏未授权继承/写工具与 MCP；若 preset-level `ctx.tools.restrict` 无法实现（当前证据说明它会把 preset 自己的工具也当作 child scope 的 inherited 滤掉），应先撤回该层、保留执行期 `ctx.tools.guard`，另立设计卡再换正确机制。不能把内置工具塞进 `readonly-guard-policy.json` 来绕过。

## 修复判据

- 复现脚本 exit 0，首次 deals 模型请求的 `tools` 包含 `deals_scan`/`deals_overview`/`deals_health`/`deals_quote`/`deals_snapshot`/`read`/`glob`/`grep`/`skill`/`schedule_create`/`schedule_edit`/`schedule_list`/`schedule_view`/`ask_user_question`；不含 `write`/`edit`/`apply_patch`/`bash`/`run_code`/`list_mcp_resources`/`read_mcp_resource`（除非策略明文允许只读 MCP）。
- 负控：未授权 MCP 仍被隐藏且 guard 拒绝；明确允许的只读 MCP 可见。`pnpm probe:harness` 须新增 Agent 模型请求/agent-scope 级别的断言，而非只查 preset-scope 的 `getAll()`。

## 复现文件

- [repro-restrict-tools.ts](../../repro/BUG-025/repro-restrict-tools.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts",
    "tests/tools/dual-guard-and-overlay-cli.tooling.test.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-025/repro-restrict-tools.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-025/repro-restrict-tools.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
