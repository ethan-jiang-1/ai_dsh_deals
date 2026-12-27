# Agent Note: 连接器只读接入、混合账本内核与双视角配置舱（Layer A）

Status: implemented

## Problem

纯本地 `生意管家/` CSV 目录在真实公司日常里极易断更；但若为了接云端数据就给 `preset-deals` 开裸 CLI/bash，会直接击穿 V0.1 只读红线；若把 `MCP / CLI / BigInt / 血缘 / 写拦` 等工程概念摊在老板首屏，又会吓跑非技术老板。此外，审计安装版 `@deepseek-ai/dsh@0.3.0-rc.4` 源码发现三处真实运行态陷阱：`dsh-mcp-manager/server` 未暴露 `maxInstructionBytes`（保留 32 KiB `serverInfo.instructions` 注入面）、`dsh-mcp-client` 的 `maxInstructionBytes` schema 为 `z.number().step(1).min(1)`（拒绝 `0`），以及 `ctx.tools.guard(exec)` 收到的是 `exec.definition` 而非 `exec.tool`。

## Decision

1. **只读防火墙加固与默认 `dsh-mcp-client` 行模式（`src/engine/guard-policy.ts` + `src/tools/tooling.ts` + `tools/deals/export-overlay.ts`）：**
   - `WRITE_VERB_LIST` 扩增 20 个副作用动词及 `add`，同时收紧前缀（移除易误伤 `get_preset` 的 `pre`）与常见无分隔紧凑后缀；`detectPlaintextSecret()` 改用 `[^A-Za-z0-9]` 边界并覆盖 `github_pat_`，拦截中文/全角标点语境下的明文密钥。
   - `generateCordisOverlayYaml()` 与 `tools/deals/export-overlay.ts` 默认 `--mcp-row-mode mcp-client`（发出 `@deepseek-ai/dsh-mcp-client`、`maxInstructionBytes: 1`、`expandTemplates`、`failOnStartupError: false`）：由于 DSH 把非空 instructions 包装为 ``### MCP server: <name>\n\n<text>``，`1` 既通过 `.min(1)` 真实 schema 校验，又拦截一切非空远端 instructions。`--mcp-row-mode manager-server` 保留为显式可选项，并在生成的 YAML 内写入缺少 `maxInstructionBytes` 的 `# WARNING:` 注释。
   - `toolCatalogHashes` 改为 fail-closed：`tooling.ts` 按真实 DSH `ToolExecution` 契约读取 `exec.definition ?? exec.tool ?? ctx.tools.get(exec.name, exec.agent)` 计算 SHA-256，与配置舱使用完全一致的限定公开名 `mcp__<server>__<tool>`；缺失或不一致一律拒绝。
   - `sessionConnectorScopes` 配置非空时对未登记或缺失 `sessionId` 的会话默认拒绝（除非显式配置 `'*'`），配合会话级 `guard(exec)` 冻结全局工具 Schema 前缀实现零 KV-Cache 击穿；`createHotPolicyLoader()` 与 `resolveGuardPolicyRoot()` 统一用 `confineToDirectorySync` 封堵文件、目录符号链接及相对 `config.dataDir` 越界。
   - `AI_CONFIG_CONCIERGE_ALLOWLIST` 改为显式默认拒绝白名单（仅允许 `probe_mcp_schema`、`validate_guard_policy`、`draft_column_mapping`、`generate_overlay_preview`），切断 AI 配置助手读取群聊/邮件/经营原表的间接提示注入路径。
2. **零依赖混合账本映射与双平面引擎（`src/engine/connector-mapping.ts` + `src/engine/l1.ts` + `src/host/index.ts`）：**
   - `数据源映射.json` 采用纯 BigInt 缩放解析与前 3 行干跑：尊重显式中文单位表头并排除外币列，严拦 `万元` vs `元` 10,000× 错配，缺列保 `unmapped` / `待核实`（绝不填默认是/否）。
   - `resolveEntityAlias()` 仅接受人工确认（`confirmed: true`）且唯一命中的显式别名，模糊多命中绝不瞎猜；`arbitrateL0Conflict()` 并列展示远端与本地差异，绝不静默覆盖或求平均。
   - `enforceL1FetchCaps()` 严格 fail-closed 强制近 30 天 / 单商机最多 5 段 / ≤2 MiB（拒绝无效基准日、非法/日历不存在/未来日期及 `NaN`/负数/非有限字节数）；`evaluateSourceFreshnessAndSwr()` 支持离线缓存隔离。
   - `/deals-butler/snapshot` 安全附加可选 `hybridSources` 摘要（经 `confineToDirectory` 并拒绝非对象 JSON）。
3. **纯增量挂载至 Issue 01 Seam #1–#5、三层分家与 21 项老板层零黑话门禁（`src/client/`）：**
   - 不新增左侧一级导航项（`sidebar.panellist` 保持 1 项），通过单个根 `shell.overlay`（`id: 'deals-connector-overlay'`，总计 31 个官方 slot）且仅在 `shellMode === 'standalone'` 时挂载 Layer 2「常用资料接入」（3×2 对称网格，仅 5 个常见中文办公软件 + 第 6 格 AI 桥接，不含 Notion/Linear）与 Layer 3「双视角配置舱」（AI 代配顾问 64/36 分屏 + IT 高级控制台 4 舱）。
   - `connectorStore` 与 `fusionStore` 通过 `lastSyncedShellMode` + `syncing` 守卫同步接缝并防递归循环；`DealsConnectorOverlay` 用 `wasOpenRef` 锁存打开前焦点（跨层切换不覆盖），支持初始聚焦、Tab 焦点环与 Escape 归还。
   - `buildRealConflict()` 不再在空/非演示快照上伪造冲突；`extractRealDryRunRows()` 保留精确正负整数分；EN/ZH 507/507 全键对齐，EN Layer 2 零中文 UI 泄漏，Layer 1 & Layer 2 严格通过 21 项 `BOSS_BANNED_JARGON` 自动化门禁（含实时 Chrome E2E）。
4. **Layer B 独立授权门不变：**
   - 本次 Layer A 零修改 `presets/deals.patch.yml` 与 bundle `cordis.patch.yml`，零写入全局 `~/.dsh` 或真实凭证。真实企业 OAuth（腾讯文档 + 只读 CRM/财务 MCP）、Tier 2 CLI 只读适配联调及在非信任远端源上创建 `schedule` 均保留为按户独立授权门。

## Alternatives considered

**默认使用 `@deepseek-ai/dsh-mcp-manager/server` 行格式。** 实读安装版 `dsh-mcp-manager/lib/server-row.js` 证实其未暴露 `maxInstructionBytes`，会静默留开 32 KiB 远端 instructions 注入面；拒绝作为默认，改为默认 `mcp-client`（`maxInstructionBytes: 1`），`manager-server` 仅作带显式告警的 opt-in。

**将 `maxInstructionBytes` 设为 `0`。** 实测 DSH `0.3.0-rc.4` `dsh-mcp-client` schema 强制 `.min(1)` 会直接拒加载；拒绝，改为 `1`（利用宿主 `### MCP server: <name>\n\n` 包装保证所有非空文本均 ≥ 1 字节被拦截）。

**用黑名单正则实现 `isAiConciergeBlockedTool()`。** 首轮对抗走查直接绕过放行了 `mcp__crm__query_deals` 与 `list_mcp_resources`；拒绝，反转为闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST` 默认拒绝。

**在左侧一级导航增加「数据连接器」入口或单屏切换按钮。** 会打破 Issue 01 已定型的安静驾驶舱并把工程配置暴露给老板；拒绝，统一挂入 Seam #1/#2/#5 与根 `shell.overlay`。

## Consequences

- `packages/dsh-deals-butler/src/engine/connector-mapping.ts` 成为混合账本映射、别名、冲突仲裁、SWR 与 L1 封顶的唯一零依赖 owner；`guard-policy.ts` 保持为防火墙、密钥拦截与 overlay 生成的唯一 owner。
- 客户端注册 31 个官方 slot（含根 `shell.overlay`），卸载后全部归零；Layer 1/2/3 与 Issue 01 接缝无缝协作且共享 profile 零污染。
- 实机 `probes/dsh/overlay-dump-smoke.ts` 与 `probes/browser/v2-page-e2e.ts` 永久守护 `dsh-mcp-client` `maxInstructionBytes: 1`、21 项老板层禁词、AI 密钥拦截、方案卡干跑与撤销、离线 `+` 菜单禁点、Tab 焦点环与 Escape 归还。（注：Tab 1 主卡弱化未装软件、Tab 4 干净空态 + 显式「载入接入示例」opt-in 及 6 项红队自检默认折叠详见 [V9 跨页体验收口与单锚点导航](2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)。）
- 未验证边界：真实企业 OAuth 授权与远程 MCP 服务联调、`dsh-mcp-manager/server` 上游补齐 `maxInstructionBytes` 前的替代方案、真实远端 LLM 驱动的 AI 代配多轮会话、`scan.ts`/`health.ts` 接入真实远程 `aliases`/`caps` 调用以及真人老板可用性签收。
