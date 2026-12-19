# Agent Note: 默认拒绝 MCP 只读守卫与 Layer A 定制化端口

Status: implemented

## Problem

随着客户准备接入外部 MCP 工具（金蝶、飞书、邮箱）或自定义模型网关，过去只拦截 `write`/`edit`/`apply_patch` 的黑名单守卫无法防住未知工具、`bash`、`run_code`、`team_task_*`、未授权的 `read_mcp_resource`，以及 `dsh-mcp-client` 按需加载器 `mcp__<server>__load_tools` 批量夹带的写操作工具；同时老板需要看到「L1 同步滞后」与「财务会计应收 vs 业务回款双轨对账」等真实世界不完美信号，并安全导出 `规则.json` / Cordis overlay YAML 而不泄漏明文密钥。

## Decision

1. **单调默认拒绝只读守卫（Layer A）**：抽离零依赖 [guard-policy.ts](../../../packages/dsh-deals-butler/src/engine/guard-policy.ts) 供 Host `createReadBoundaryGuard` 与前端「连接器与只读守卫」共用。只放行已核实的 14 个 `deals` preset 内置工具 + `read_image`，以及显式白名单里的只读 MCP 工具/资源服务；命中写动作动词（如 `send`/`delete`/`create`/`submit`/`approve`/`voucher` 等）即使被误填入白名单仍强制拒绝；`mcp__<server>__load_tools` 整批原子校验 `names`；默认空白名单拒绝全部外部 MCP。如实说明：`ctx.tools.guard` 属于执行期拦截，不会从模型可见 schema 中隐藏工具。
2. **可选真实世界文件契约**：
   - `财务/应收对账.csv`（或同名 `.xlsx`）：独立账本展示在回款对账卡（`.dbt-recon-card`），缺文件静默，坏行跳过记 `unknown`，绝不混入或污染 `gapCents` / `outstandingCents`。
   - `原始资料/L1/来源状态.json`：经 `readSourceFile` 安全 containment 读取，计算 `lagDays`，穿透顶部 `.dbt-lag-banner` 与会话交接提示词。
3. **无假 LLM 的定制化工作室**：放在「数据与接入」二级 tab（`已读与血缘`、`连接器与只读守卫`、`规则与配置导出`），复用 `rules-core.ts` 与 `quote-core.ts` 做整数级 `高置信门槛` 实时预览；只生成 DSH `0.3.0-rc.4` 顶层 `- id: llm-deepseek` / `- id: llm-pi-ai` overlay YAML，仅允许环境变量占位符 `${DEEPSEEK_API_KEY}`，拦截 `sk-*` 等明文密钥且绝不回显。
4. **Layer B 边界保留**：真实 ERP/邮箱/飞书凭证接入、修改 `presets/deals.patch.yml`、以及创建真实 `schedule` 任务继续保持为逐客户独立授权门禁。

## Alternatives considered

**继续维护写工具黑名单。** 无法防住未来新增 MCP 工具或未知写动作；拒绝。

**在工作室里内置 `routeFreeformQuery` 模拟对话。** 属于假 LLM 演示代码，容易误导老板以为已接真实模型；拒绝。

**在前端接收并持久化真实 API Key。** 违反密钥隔离与只读边界；拒绝。

## Consequences

- `tests/tools/mcp-readonly-guard.tooling.test.ts` 锁死默认拒绝、批量 loader 原子拒绝与单调写动词拦截。
- `probes/overlay-dump-smoke.ts` 用只读 `dsh --profile web --patch <tmp> --dump-config` 验证导出 YAML 可被真实 DSH `0.3.0-rc.4` 解析且无明文回显。
- `probes/page-states.ts` 新增 `imperfect-reality` 真实页面状态门禁（9 天滞后 + ¥2,450,000 双轨应收对账）。
