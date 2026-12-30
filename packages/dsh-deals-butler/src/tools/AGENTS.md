# AGENTS.md — preset 作用域工具

`src/tools/` 仅在「生意管家」agent preset 内挂载，向会话暴露只读业务工具、`deals_snapshot`、零模型 `/deal` 命令与动态 `opaque` 技能（多角色工作流执行器已收编入 [src/engine/workflow/runner.ts](../engine/workflow/runner.ts)）。实时工具清单与参数 schema 以 [tooling.ts](tooling.ts)、[analyze-payload-schemas.ts](../engine/analyze-payload-schemas.ts) 与 [OPERATIONS.md](../../../../docs/operations/OPERATIONS.md) 为准。

## 规则

- 工具名/参数/输出 schema 是公共行为；新增/删除字段或改语义需用户授权。
- 新增或变更工具：同步 `tests/tools/tooling.tooling.test.ts` 的精确工具清单、参数/渲染/权限测试、`docs/operations/OPERATIONS.md`、包 README/ARCHITECTURE 与相关 skills；**不用改** preset 的 `deals-tools` 行（它挂载整个插件），这不构成授权。
- 输入校验：未知参数拒绝；`dataDir` 只能是会话工作区内相对路径，拒绝逃逸、绝对路径和符号链接越界；管理员配置的绝对路径只作受信任默认值。
- 只读：只有 `deals_snapshot` 写 `<dataDir>/快照/<日期>.json`，不覆盖同日快照；其他工具不写业务数据，多角色子代理须维持最小权限工具集与证据范围隔离。
- 数字/判断来自 `src/engine/`；工具不自己算数、不把推断写成已证实。
- `deals_health` 说明由 `RISK_DEFINITIONS` 自动派生，不手改文案。
- 严守单向分层：仅可导入 `tools/` 与 `engine/`，不得导入 `host/`、`client/` 或形成循环依赖（`checks/rules/module-boundaries.ts`）。
- **外部 MCP 四层活体防线（`tooling.ts` + `connector-guard-hooks.ts`）**：`applyRestrictForTracked` 须用 `reconcilingRestrict` 防 `tools/change` 同步重入、先释放旧 `disposeRestrict` 再调 `agentTools.getAll(agent)`（失败回落 `{ allow: [] }`），并经 `ctx.inject(['dealsConnectorRuntime'])` 订阅 `onPolicyChanged`；`agent/disposed` 仅清内存追踪、绝不删除磁盘 `session-scopes.json`；`system-prompt/assemble` 剥离 `mcp:<server>` 为 0 字节并按白名单重写 `mcp:<server>:tools`/`mcp-resource-servers`；`tools/post-execute` 先 `await next()` 再包裹非信任边界、剥图片块、按 UTF-8 截断至 `<= 32 KiB`，且必须保留下游 `block` 决策与 `additionalContexts`（见 `tests/tools/connector-live-guards.tooling.test.ts`）。
- 改工具后跑 `pnpm test`；涉及真实 DSH 可见性跑 `pnpm probe:harness`（探针会枚举 preset 工具）。
