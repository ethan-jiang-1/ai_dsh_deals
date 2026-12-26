# AGENTS.md — preset 作用域工具

`src/tools/tooling.ts` 注册 `deals_scan`、`deals_overview`、`deals_health`、`deals_quote`、`deals_analyze_deal`、`deals_archetypes`、`deals_audit_workflow`、`deals_snapshot`（`deals_archetypes` 与 `deals_analyze_deal` 经 `resolveArchetypeIdAlias` 兼容 `01`/`01-fixed-delivery`/`fixed-delivery` 归一化）；`workflow-runner.ts` 在宿主平面经 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller' })` 波次执行 v2 多角色工作流并用 `ChildRolePolicyStore` 实施角色级最小权限工具与证据目录隔离；`render.ts` 负责模型可见文本（回显规范单型 slug 与条款唯一编码）；`archetype-skill-provider.ts` 在 `deals` 私有层注册 `opaque` 内联动态 skill；`deal-command.ts` 注册 `deals` 作用域 `/deal` 零 LLM 命令（v2 显示波次/角色/门禁锁）与 `deals-action-cards` 技能。工具与命令只在生意管家 preset 内可见。

## 规则

- 工具名/参数/输出 schema 是公共行为；新增/删除字段或改语义需用户授权。
- 新工具：改 `tooling.ts`（必要时 `render.ts`），同步 `tests/tools/tooling.test.ts` 的精确工具清单、参数/渲染/权限测试、`docs/operations/OPERATIONS.md` 工具表、包 README/ARCHITECTURE、相关 skills。**不用改** preset 的 `deals-tools` 行（它挂载整个插件）；这不构成授权。
- 输入校验：未知参数拒绝；`dataDir` 只能是会话工作区内相对路径，拒绝逃逸、绝对路径和符号链接越界；管理员配置的绝对路径只作受信任默认值。
- 只读：只有 `deals_snapshot` 写 `<dataDir>/快照/<日期>.json`，不覆盖同日快照；其他工具不写业务数据。
- 数字/判断来自 engine；工具不自己算数、不把推断写成已证实。
- `deals_health` 说明由 `RISK_DEFINITIONS` 自动派生，不手改文案。
- 改工具后跑 `pnpm test`；涉及真实 DSH 可见性跑 `pnpm probe:harness`（探针会枚举 preset 工具）。
