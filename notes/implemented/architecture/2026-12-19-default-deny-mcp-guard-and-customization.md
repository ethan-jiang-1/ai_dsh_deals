# Agent Note: 默认拒绝 MCP 只读守卫与 Layer A 定制化端口

Status: implemented

## Problem

随着客户准备接入外部 MCP 工具（金蝶、飞书、邮箱）或自定义模型网关，过去只拦截 `write`/`edit`/`apply_patch` 的黑名单守卫无法防住未知工具、`bash`、`run_code`、`team_task_*`、未授权的 `read_mcp_resource`，以及 `dsh-mcp-client` 按需加载器 `mcp__<server>__load_tools` 批量夹带的写操作工具；同时老板需要看到「L1 同步滞后」与「财务会计应收 vs 业务回款双轨对账」等真实世界不完美信号，并安全导出 `规则.json` / Cordis overlay YAML 而不泄漏明文密钥。

## Decision

1. **可见性 + 执行期双层默认拒绝只读守卫（Layer A）**：抽离零依赖 [guard-policy.ts](../../../packages/dsh-deals-butler/src/engine/guard-policy.ts) 供 Host `deals-tools` 与管理员 CLI `tools/deals/export-overlay.ts` 共用。
   - **可见性层**：`registerTools` 在注册完 5 个自有工具后调用 `ctx.tools.restrict({ allow })`（基于 `computeAllowedInheritedTools` 仅放行已授权且不含写动作动词的继承工具），并订阅 `tools/change` 刷新；`ctx.tools.getAll()` 不可用时 fail-closed 回退 `allow: []`，真机 `pnpm probe:harness` 证实 `list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource` 已从 `deals` preset 隐藏。
   - **执行期层**：`createReadBoundaryGuard` 按 `(file, ino, mtimeMs, ctimeMs, size)` 热读 `readonly-guard-policy.json`（缺失/损坏即 fail-closed）；只放行已核实的 14 个 `deals` preset 内置工具 + `read_image` 与白名单只读 MCP 工具/资源服务；写动作动词检查覆盖 `_`/`-`/`.`/`/`/`:` 与 camelCase 拆分且只查原始工具名（避免误伤 `serverName`），禁止直接把 `mcp__<srv>__load_tools` 列入白名单，并对 `load_tools` 整批原子校验。
2. **可选真实世界文件契约**：
   - `财务/应收对账.csv`（或同名 `.xlsx`）：独立账本展示在回款对账卡（`.dbt-recon-card`），缺文件静默，坏行跳过记 `unknown`，绝不混入或污染 `gapCents` / `outstandingCents`。
   - `原始资料/L1/来源状态.json`：经 `readSourceFile` 安全 containment 读取，计算 `lagDays`，穿透顶部 `.dbt-lag-banner` 与会话交接提示词。
3. **老板界面与管理员 CLI 职责分离**：
   - 老板 Web 界面「规则与血缘」只留「已读与血缘」和「业务规则口径」两张业务 tab，使用 `formatBpsAsPercentInput` 精确回填小数百分比（无 `Math.round` 截断）与 `buildIncrementalRulesExport` 增量保留原有 `stageProbabilitiesBps`/`risk.*`/其他 `quote.*` 配置，提供一键复制与下载 `规则.json`，不放顶栏主题手切按钮（跟随 DSH 宿主主题）也不嵌入开发级 YAML/MCP 编辑器。
   - 开发级配置收进零依赖独立 CLI [tools/deals/export-overlay.ts](../../../tools/deals/export-overlay.ts)：生成 DSH `0.3.0-rc.4` Cordis overlay YAML（顶层 `llm-deepseek` / `llm-pi-ai` + 可选 `@deepseek-ai/dsh-mcp-client` 只读服务器，使用 `${credential:REF}` + `expandTemplates: true` + `toolLoading: on-demand`，挂载 MCP 时默认禁用 5 个未守卫内置 preset）与校验通过的 `readonly-guard-policy.json`，拒绝明文密钥（零回显）与写动作动词。
4. **Layer B 边界保留**：真实 ERP/邮箱/飞书凭证接入、修改 `presets/deals.patch.yml`、以及创建真实 `schedule` 任务继续保持为逐客户独立授权门禁。

## Alternatives considered

**继续维护写工具黑名单。** 无法防住未来新增 MCP 工具或未知写动作；拒绝。

**在工作室里内置 `routeFreeformQuery` 模拟对话。** 属于假 LLM 演示代码，容易误导老板以为已接真实模型；拒绝。

**把开发级 MCP 白名单与 Cordis YAML `<pre>` 放在老板 Web 首页里。** 既给老板带来开发噪音，又缺少管理员可执行落盘闭环；在 V2-05 中拆出为独立 CLI `tools/deals/export-overlay.ts`。

**在前端接收并持久化真实 API Key。** 违反密钥隔离与只读边界；拒绝。

## Consequences

- `tests/tools/mcp-readonly-guard.tooling.test.ts` 与 `tests/tools/dual-guard-and-overlay-cli.tooling.test.ts` 锁死双层 `restrict` + `guard`、热读 fail-closed、`.`/camelCase 写动词与 `load_tools` 防绕过、以及 `tools/deals/export-overlay.ts` CLI 校验。
- `probes/dsh/harness-smoke.ts` 实机断言 `deals` preset 不再暴露 `list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource`。
- `probes/dsh/overlay-dump-smoke.ts` 用只读 `dsh --profile web --patch <tmp> --dump-config` 验证 `llm-deepseek`、`llm-pi-ai` 与只读 MCP + 禁用 stock presets overlay 均可被真实 DSH `0.3.0-rc.4` 解析且无明文回显。
- `probes/browser/page-states.ts` 覆盖 `imperfect-reality` 真实页面状态门禁（9 天滞后 + ¥2,450,000 双轨应收对账）。
