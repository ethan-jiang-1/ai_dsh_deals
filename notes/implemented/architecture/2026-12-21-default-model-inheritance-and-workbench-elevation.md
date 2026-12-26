# Agent Note: 默认模型只读继承、用决策研判取代轨迹与工作台视觉升级

Status: implemented

> 2026-12-22 更新：模型与凭据继承已改为显式 opt-in + 最小 allowlist，见 [新 Note](2026-12-22-model-credential-inheritance-opt-in.md)。下文第 1 条保留为历史决定，不再描述当前默认行为。

## Problem

独立生意管家壳（`pnpm start`）在日常体验里暴露了三处明显短板：
1. 启动后每次都在输入框显示「请选择模型」并报 `MISSING_CREDENTIAL`，没有继承开发者/老板本机 DSH（`~/.dsh`）已配置好的默认模型与凭据；
2. 活跃会话顶部仍露出面向开发者的「轨迹」（`ui-trajectory`）标签页，对业务决策没有价值；
3. 会话外渲染的伴读工作台、本单台账、报价谈判沙盒、规则与血缘及周报节奏因缺少全局 `:root` `--dbt-*` token 和共享组件样式而显得粗糙，且 `buildLedgerSources()` 只统计 `origin === 'l1'` 导致演示账本显示 `0 纪要`、`HT-2026-047` 等逾期回款在台账中无法展开、输入框出现重复 `+` 按钮、质保快捷按钮露出 `58` 测试值、左下护照暴露 `L0/L1` 工程术语。

## Decision

1. **只读继承默认 DSH 模型与凭据（`tools/harness/default-model-inherit.ts` + `tools/harness/harness.ts`）：**
   - 默认隔离启动（`runtime/harness-home/`）时，以只读方式读取 `~/.dsh/profiles/web/cordis.patch.yml`（并叠加 `~/.dsh/cordis.patch.yml` 更高优先级）中的 `agent-default-model`、`llm-pi-ai`、`llm-deepseek`/`llm-deepseek-account`，以及非内置/非 `llm-pi-ai` provider 对应的外部 LLM 插件（如 `dsh-agy-link`），生成 `0o600` 的 `runtime/harness-home/inherited-model.patch.yml`。
   - 外部 provider 插件先以纯文件 host-only 副本暂存至 `<targetHome>/profiles/<targetProfile>/.inherited-providers/<entryId>/`（保留 `peerDependencies` 以便 DSH 解析 `@deepseek-ai/*` 依赖，移除 `dsh` 字段并跳过 `client.js` / `client.js.map` / `*.d.ts`，绝不加载第三方 client bundle），再以 `file://` `insert:` 行挂载；对 `dsh-agy-link` 锁定 `imageTool: false`、`askTool: false`、`mcpBridge: false`、`syncAccountCustomizations: false`，同时按普通文件复制非敏感缓存文件（禁用符号链接）。
   - 只读同步 `~/.dsh/.credentials.yaml` 的 `refs` 与非宿主认证 `records`（跳过 `host-authentication-token/*`、`client-connection/*`、`client-remote-connection/*`），以原子 `0o600` 写入目标 home，保留目标 home 自身浏览器登录态；**零写入** `~/.dsh`，日志/摘要零密钥泄露。
   - 支持 `--no-inherit-model` 与 `DEALS_INHERIT_DEFAULT_MODEL=0`；显式传入非默认 `--home` 时默认不继承（除非加 `--inherit-default-model`），保证无密钥探针与 CI 确定性。
2. **独立壳禁用 `ui-trajectory`，动态挂载 `conversation.view` 决策研判（`deals-session-desk`）：**
   - 仅在 [tools/harness/harness.patch.yml](../../../tools/harness/harness.patch.yml) 中禁用 `ui-trajectory`；**零修改** `presets/deals.patch.yml` 与 bundle `cordis.patch.yml`。
   - 新增零依赖客户端模块 [session-desk-view.ts](../../../packages/dsh-deals-butler/src/client/session-desk-view.ts)，通过 `registerDynamicSessionDeskView` 仅在 `shellMode === 'standalone'` 时动态注册 `conversation.view`（`id: 'deals-session-desk'`，`order: 5`，根节点 `isolation: isolate`），卸载/切回共享模式即刻释放。
   - 决策研判覆盖 `总览` / `报价` / `商机` / `回款` 四种焦点模式、原地证据原文预览与一键「填入对话并切回」（经 `sessions.scope` + `conversation.input.for` + `openView('chat')`）。
3. **全局 `:root` 语义 token、共享样式与工作台全面精修：**
   - 在 `SHELL_CSS` 中于 `:root` 定义全部 `--dbt-*` 语义 token（纯引用 DSH `--dsw-alias-*`），并补齐 `.dbt-ruler-*`、`.dbt-sandbox*`、`.dbt-field`、`.dbt-input`、`.dbt-tag`、`.dbt-companion-guide`、`.dbt-dossier`、`.dbt-desk-*`、`.dbt-lineage-*` 与右栏紧凑排版覆盖，解决非首页视图失样式问题。
   - 升级 `DealsCompanionGuide`（KPI 脉搏 + 实时计数卡片 + 优先关注快跳）、`DealsDossierTab`（对象切换器 + 四态含 `HT-2026-047` 回款 + 折叠「未见异常」）、`LineageCardView`（分类来源卡片 + 折叠目录路径）、`RhythmView`（当前账本徽标 + 巡检要点清单）、`DealsSessionPanelLedger`（语义着色 + 直达完整台账）。
   - 修复 `buildLedgerSources()` 统计全部 `kind === 'document'` 资料（演示工作区正确显示 `10 纪要`）；将质保快捷按钮 `['1','2','3','58']` 改为 `['1','2','3','5']`（手动输入 `58` 仍触发无有限解护栏）；将输入框快捷菜单触发器由重复 `+` 改为带图标的「快捷 / Actions」；左下护照去除 `L0/L1` 工程术语，保持 21 项零黑话门禁与 EN/ZH 全键对齐。

## Alternatives considered

**直接修改 `~/.dsh/profiles/web` 并把插件装进全局 profile。** 违反 [插件交付自己的 harness](../process/2026-12-17-plugin-provides-own-harness.md) 与操作权限矩阵；拒绝，改为只读提取到隔离 `runtime/harness-home/`。

**把外部 provider 插件作为完整 bundle 加装到 `business-butler`。** 会带入第三方客户端工具栏/弹窗/设置页与额外工具（如生图/桥接），破坏老板极简只读边界；拒绝，改为 host-only `file://` `insert:` + 安全只读开关。

**在 bundle `cordis.patch.yml` 中禁用 `ui-trajectory`。** 会影响共享 DSH profile 的研发会话；拒绝，严格放在 `tools/harness/harness.patch.yml` 与 `shellMode === 'standalone'` 动态注册中。

## Consequences

- `pnpm start` 在本机已配置 `~/.dsh` 的环境中可直接继承默认模型（如 `antigravity / gemini-pro-orchestrator-neon`）而无需重复设置；不写入 `~/.dsh`，探针仍保持无密钥隔离。
- 活跃会话顶部由「对话 | 轨迹」升级为「对话 | 决策研判」；非首页所有伴读/台账/试算/叠加层均享有完整 `:root` `--dsw-alias-*` 视觉体系与暗黑对比度保障。
- 未验证边界：非 `dsh-agy-link` 的其它第三方自定义 provider 插件未逐一实机联调；最终真实模型多轮回合与人类老板视觉主观签收另行验证。
