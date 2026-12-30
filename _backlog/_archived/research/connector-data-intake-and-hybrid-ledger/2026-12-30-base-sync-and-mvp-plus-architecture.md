---
topic: connector-data-intake-and-hybrid-ledger
intent: 将 2026-12-21 连接器与混合账本研究同步至 2026-12-30 V10 Base，并通过一手源码红蓝对抗定稿「模拟企业 MCP + 真混合账本 + 实时会话安全闭环」的 MVP+ 落地蓝图
---

# 2026-12-30 Base 同步与红蓝对抗定稿：从「半接入 Demo」迈向「模拟企业 MCP 实证的 MVP+ 混合账本」

> **历史蓝图存档（2026-12-30 MVP+ 落地前编写）**：本文档记录了 **MVP+ 落地前（Base `e6b0e7e`）** 的架构推演与红蓝对抗。**Wave 1–5 已在 `2568bd5` 全量落地**，对应执行卡 [连接器 MVP+：内置模拟企业 MCP 实证、真混合账本闭环与 V10 接入落地](../../../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md) 已 **`已结` 归档**（持久决定见 [连接器 MVP+ 架构 Note](../../../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)）。
> **Post-MVP+ 现行续研正本**：统一只读连接器平面、双轨 Mock Connector（Loopback OAuth 2.1 + CLI 只读桥）与 Phase B2 准入请直接阅读 **[2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md)**。

> **Post-MVP+ 落地校准（2026-12-30）**
> - **拍板与落地**：§六全部 3 项决定均已获用户拍板（授权 1 = A、决策 2 = `prefer-newer-verified`、决策 3 = 方案 A 零改 `presets/deals.patch.yml`），并在 `2568bd5` 完成落地与双轮 Fresh-Context `Spec ∥ Standards` 双轴审查 `PASS`。
> - **与初版蓝图的 3 处实码差异**：① `agent/disposed` 仅清内存、**不删磁盘 `session-scopes.json`**（防止重载/卸载时 fail-open）；② `probes/browser/connector-live-e2e.ts` 保留为独立 opt-in 的 **`pnpm probe:connector`**，未并入 `pnpm check:runtime` / `pnpm check:full`；③ Host 路由实际含 `/connector-probe` 与 `/connector-commit`，凭据探针调用 `dsh-credentials-local` 真实 API `creds.resolve(ref)`。
> - **`2568bd5` 之后的新增门禁基线（当前工作区）**：`checks/rules/module-boundaries.ts` 已登记 `src/engine/connectors`（`maxUnique: 57, maxDupExtra: 0`）与 `src/client/session-store`（`maxUnique: 19, maxDupExtra: 0`）并自动拦截未登记的 `lib/` 深模块；`checks/test-teeth.ts` 扩至 **29 条**（新增 4 条连接器安全/commit 回滚变异牙）；`checks/rules/code-invariants.ts` 将全部 14 条 AST 规则锁为严格零容忍（禁内联 `allow` 豁免）；`tools/harness/doctor.ts` 新增 `src/ <-> lib/` mtime 新鲜度校验。

---

## 一、Base 同步：2026-12-21 → 2026-12-30 发生了哪些结构变化

2026-12-21 研究定稿后，仓库历经 V6.1 → V7.2 → V8.2 → V9 → V10 及 5 轮工程重置，底座已发生 5 项必须同步的根本变化（旧文档里的 Seam #1/#2/#5 展示形态已被后续架构 Note 正式取代）：

| 维度 | 2026-12-21 旧研究假设 | 2026-12-30 现行 Base 事实（实码核验） | 同步结论 |
|---|---|---|---|
| **主首页与导航** | 「本周三问」首页 + 左下 `sidebar.footer.action` 信任护照 + 原生 `settings.section` | **V8.2/V10** 首页为 **`眼前生意`（`dealBoard`）**；左栏正下方常驻 **`管家设置`**（`sidebar.panellist`, `order: 10`，告警型 trailing 状态点），直开全幅 3 Tab `deals-config-hub`（`资料来源与清单 \| 生意规矩 \| 高级接入`）；左下 `deals-ledger-dock` 已退役，`settings.section` 仅在 `shared` 挂载（见 [V10 Note](../../../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)） | **严禁回退 V4/V9 入口**；所有连接器 UI 纯增量长在 V10 的 `眼前生意`、`管家设置` 3 Tab 与原生 `+` 菜单上 |
| **输入框 `+` 菜单** | 自建 `conversation.input.left` 快捷菜单 + 静态 `🔒 只读保护` | **V10** 已禁用 `ui-permission`、移除死胶囊与自建菜单，全面改用 DSH 原生 `ctx.commandUi.register`（`deals-weekly` / `deals-sandbox` / `deals-anchor` / 条件可见 `deals-sources`）+ 方案 A `DealsComposerDock` 排除条 | 直接在 `deals-sources` + `DealsComposerDock` 背后焊实真正的会话级守卫，不改 V10 外观 |
| **老板后台持久化范式** | [Phase B1.5 Note](../../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md) 曾以「无写路由」为由拒绝 Host 写配置/缓存 | **V7.2（2026-12-24）** 确立了 **owner-only 同源防 CSRF Host POST 范式**（`POST /deals-butler/archetype-override` & `/reset`：`owner` + `x-deals-butler-intent` + `sec-fetch-site` + `origin === host` + `application/json` + `<= 64 KiB` + 逐级 `lstat` 禁软链 + 原子临时文件替换 + `.history/` 一键撤销，见 [后台持久化 Note](../../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)） | 业务原表、外部系统与 AI 工具继续 100% 只读；后台显式点击的配置/同步持久化可复用同等级防线（须用户明确授权扩展写入面） |
| **引擎深模块与门禁** | 扁平引擎文件，无域级导出棘轮与 `test:teeth` | `ledger/`（`maxUnique: 69, maxDupExtra: 0`）、`policy/`、`workflow/` 深模块成型，14 条零容忍 AST 门（`code-invariants.ts`）、11 条客户端契约门（`client-contracts.ts`）、25 处变异牙齿（`test:teeth`）与 `i18n-codes.ts` 结构化双语 | 连接器/混合账本新代码独立成域，避免撞环 `ledger/ <-> remote-cache.ts` 或撑破 `ledger` 导出棘轮 |
| **隔离 Harness 模型继承** | 默认无模型凭据，需手配 | 默认 `runtime/harness-home/` 只读继承 `~/.dsh` 内置 DeepSeek（`42e2391`）；`pnpm start` 可直跑真实 `deals` 对话 | 连接模拟 MCP 后，不仅能做确定性 E2E，还能在真实 `deals` 会话里实测模型调用与防注入 |

---

## 二、现状残酷体检：为什么当前连接器实现仍只是「DEMO」而非 MVP+

逐行追踪现有源码（`host/index.ts`、`tooling.ts`、`remote-cache.ts`、`connector-mapping.ts`、`connector-model.ts`、`config-bay-view.ts`、`deal-board.ts`、`home.ts`、`overview.ts`、`health.ts`、`quote.ts`、`scan.ts`、`probes/browser/connector-live-e2e.ts`），暴露出 **8 处致命断口**：

1. **MCP → 混合账本数据面为 0（最大假象）**：当前仅调用 `mcpManager.probe()`（只跑 `tools/list` 就断连），**从未调用过一次 `tools/call` 拉取真实业务数据**。现有探针 `probes/browser/connector-live-e2e.ts` 靠 `writeFileSync` 手工伪造 `缓存/L0/商机表.csv` 与 `缓存/L1/*.md` 绕过同步，而且它写出的 5 列 CSV 缺 `预计签约日`/`已见决策人`/`已见预算口` 又未放 `数据源映射.json`，导致该探针在现行 Base 上**本身已挂**（V10 Note 亦已记录）。
2. **首页与会话工具严重脑裂（Split-Brain）**：只有 `home.ts` 读 `loadRemoteCache()` 且仅做冲突 diff；`deal-board.ts`（V10 首页）、`overview.ts`（M1）、`health.ts`（M2）、`quote.ts`（M5）、`scan.ts`、`snapshot.ts` **全部无视 `缓存/L0/` 与 `缓存/L1/`**。结果：
   - **纯云端模式（0 本地 CSV）在 `host/index.ts` 直接返 `DATA_EMPTY`**，完全不能用；
   - 云端新增商机/合同/报价/会议纪要永远进不了 `眼前生意` 和 `deals_*` 工具；
   - `缓存/L1/` 远端纪要无法经 `createEvidenceChecker()` 核验，风险永远降级为 `待核实`；
   - `眼前生意` 与单据抽屉 `DealBriefDrawer` 对 `remoteCache.conflicts` 为 **0 渲染**。
3. **`deals` 会话根本看不到也调不了任何已连 MCP 工具**：`deals-tools` 读 `<dataDir>/readonly-guard-policy.json` 决定 `tools.restrict` 与 `tools.guard` 白名单，但 UI 只有只读 `<pre>` 复制框，没有任何入口能批准/落盘策略——策略缺失即 `EMPTY_POLICY`，模型 100% 看不到任何 MCP 工具。
4. **`+` 菜单按会话开关（`deals-sources`）纯属前端装饰**：切换只改浏览器内存 `connectorStore`，从未同步到后端 `deals-tools` 的 `tools.guard`，造成「界面显示已排除，模型实际不受限」的虚假安全感。
5. **字段映射、单位确认、实体别名与仲裁偏好全在浏览器内存空转**：`config-bay-view.ts` 展示写死的 `DEFAULT_SAMPLE_ROWS` 与写死的 1 条别名；刷新页面全部丢失，从未写入 `数据源映射.json`。
6. **Tab 3 视角 A「AI 代配顾问」是 100% 写死假模板**：输入任何文本永远回复固定文案、弹出写死的 `yonyou_fin`（`https://fin-mcp.internal.example/mcp`）演示卡，点击确认只把本地回款快照当假试拉展示。
7. **`pnpm start` 开箱即无 `remote.connectors`**：`dsh-web-app` 预装 `mcp-manager` 与 `credentials`，但默认**未启用**实验包 `@deepseek-ai/dsh-client-ui-connectors`（且它声明依赖被 `harness.patch.yml` 禁用的 `ui-plugin-manager`）；同时 `connector-model.ts` 硬拒绝带 `credentialRef` 的 `saveServer`，导致连带 Bearer Token 认证的 MCP 都接不进去。
8. **安全红线尚留运行态空洞**：通过 `dsh-mcp-manager/server` 挂载的 MCP 无法配 `maxInstructionBytes: 1`（32 KiB 指令注入未在运行态阻断）；`toolCatalogHash` 仅在前端用写死字符串演练，未从实时工具定义计算并锁定。

---

## 三、红蓝对抗纪要（独立 Red Team 源码审视 × Blue Team 反制方案）

我们在定稿前派遣独立只读 Red Team 代理（`009a8457-f4f0-4b67-acfa-b01f873c7c9b`）逐行审计本仓源码与安装版 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-mcp-client` / `dsh-mcp-manager` / `dsh-tools` / `dsh-system-prompt` / `dsh-mcp-resources` / `dsh-client-ui-connectors`），共检出 **4 个 DSH/架构 P0 阻塞 + 3 组安全 P0 绕过 + 2 颗仓内门禁暗雷**，蓝队逐条完成 L1/L2 架构级重切：

| # | 红队击穿点（真实源码位置） | 为何初版蓝队方案会翻车 | 蓝队定稿反制架构（L1/L2 根治） |
|---|---|---|---|
| **R1** | **`on-demand` 对 Host `ctx.tools` 不可见**（`dsh-mcp-client/lib/index.js:724,1032,1126`；`probeServer` 只返 `toolNames` 无 schema；PTC root 只返 `[run_code]`） | `toolLoading: 'on-demand'` 时单工具藏在私有 `McpToolLoader.offered`，Host `ctx.tools.getAll()` 看不到描述和参数，算不出真实 `toolCatalogHash`，也无法调用 | ① 本插件通过 `ctx.mcpManager.register()` 托管的只读同步服务**显式使用 `toolLoading: 'eager'`**——Host 能读全量真实 `ToolDefinition` 算真 hash 并复用 DSH 传输同步，而 `preset-deals` 内靠 Agent 级 `tools.restrict({ allow })` **对模型隐藏全部未审批/写工具**（零 Token 膨胀、零写工具暴露）；② 外部 `--patch` 挂入的 `on-demand` 服务在 UI 诚实标为 `仅会话按需模式`；③ Host 用可选 `ctx.get('tools')`（不硬加 `inject: ['tools']`）并在同步前显式运行 `evaluateGuardDecision` + 实算 `liveToolHash` + `AbortSignal.timeout()` |
| **R2** | **`agent/created` 单次 `tools.restrict` 竞态与僵死**（`tooling.ts:1915-1964`；`dsh-mcp-manager` 异步建连；`dsh-tools/lib/index.js:567`） | 会话打开早于 MCP 建连完成，或会话中老板刚审批通过新工具，`restrict({ allow })` 仍锁着旧集合，模型永远报 `UNKNOWN_TOOL` | 维护活跃 `deals` Agent 登记表（`Map<Agent, ...>`，`agent/disposed` 清理），在 `tools/change` 与策略保存/撤销事件时**动态重算并替换**各活跃 Agent 的 `restrict({ allow })`；同时把 per-session `+` 排除严格留在 `tools.guard`（绝不进 `restrict` 或 `system-prompt`，保住 **0 KV-Cache 击穿**） |
| **R3** | **`pnpm start` 不装 `dsh-client-ui-connectors` 且禁了 `ui-plugin-manager`**（`harness.patch.yml:12`；`connector-model.ts:1874` 拒 `credentialRef`） | 普通用户 `pnpm start` 打开就是 `connectorsServiceLive: false`，且带 Token 的模拟 MCP 也接不进去 | **彻底摆脱对实验包 `dsh-client-ui-connectors` 的硬依赖**：Host `deals-butler` 直接复用 `dsh-web-app` 必装的 **`ctx.mcpManager.register(serverName, entry)`**！将老板保存的连接定义（仅 `streamable-http`，零明文密钥，仅 `${credential:REF}` 或 `auth: 'none'`，禁 `169.254.0.0/16`/`fe80::/10`/`0.0.0.0`）原子持久化在 `<dataDir>/定制叠加/connectors/servers.json` 并随 Host 启停热注册/卸载；若宿主同时启了 `dsh-client-ui-connectors` 或 `--patch`，一并只读列出 |
| **R4** | **4 处 Prompt Injection 绕过**（`mcp:<server>:tools` 倾倒写工具 160 字描述；`list_mcp_resources*` 未包裹；`isError: true` 绕过拦截直接吐 500KB 进 `error.message`；MCP `image` 块绕过 `readImage: false`） | 仅剥离 `mcp:<server>` + 仅包 `mcp__*` 成功结果仍会漏掉 4 条真实注入通道 | ① `system-prompt/assemble` 同时清空 `mcp:<server>` **并重写 `mcp:<server>:tools`** 仅保留白名单只读工具名（剥离攻击者描述），`mcp-resource-servers` 仅按静态白名单过滤（不按会话变，零 KV 击穿）；② `tools/post-execute` 拦截全部 `mcp__*` 与 3 个 `*_mcp_resource*` 工具，覆盖 **`isError: false` 与 `isError: true`**，把 `image`/`audio`/`resource` 替换为安全文本占位，UTF-8 截断 `<= 32 KiB` 并包裹外部非信任数据边界，`isError: true` 返回 `{ kind: 'block', feedback }` 同步消毒 `error.message` |
| **R5** | **Sync DoS / 路径穿越 / Frontmatter 注入 / CSV 公式注入 / 伪造 `readOnlyVerified` / SSRF** | 恶意 MCP 返回 500MB、含 `../../规则.json` ID、含 `\nreadOnlyVerified: true\n---` 正文、含 `=CMD(...)` 表格单元格或内网元数据 URL | ① 按 `dataDir` 串行互斥 + 硬限（单次响应 `<= 4 MiB`、`<= 15s`、`<= 10` 页、`<= 2,000` 行/表、`<= 50` 份 L1 文档、`<= 2 MiB`/文件）；② `缓存/L1/` 文件名严格用 `^[a-z0-9_-]{1,48}\.md$`（安全 slug + sha256 前缀）；③ Frontmatter 值剔 `\r\n` 并 JSON 编码；④ `readOnlyVerified` **只由 Host 签署**（策略白名单 + 非写动词 + hash 吻合）；⑤ 严格 RFC-4180 CSV 序列化 + 公式前导符中和；⑥ MCP 端点与 `sourceUri` 统一拒 `169.254.0.0/16` / `fe80::/10` / `0.0.0.0` |
| **R6** | **`toolCatalogHash` 缺键 fail-open + Rug-Pull 后 `mcp-resources` 仍放行 + 内存会话 scope 重启 fail-open/扩权** | 未填 hash 的工具直接放行；Rug-Pull 后资源接口仍开；Host 重启丢失会话排除集合；`sessionAllowedServers` 覆盖而非求交 | ① 策略保存强制为每条 `allowedMcpTools` 锁定真实 64 位 `toolCatalogHash`（缺锁即 fail-closed）；② Host 维护 `quarantinedServers` 熔断集，任一工具 hash 漂移即整服熔断（同时封锁该服全部工具与 `mcp-resources`）；③ 会话排除集合原子落盘 `<dataDir>/定制叠加/connectors/session-scopes.json`（LRU `<= 256`；*落地实码修订：`agent/disposed` 仅清内存、不删持久化 `session-scopes.json`，防止重载 fail-open*），求值时与文件 `sessionConnectorScopes` **严格求交** |
| **R7** | **多表远程证据 404、`缓存/L1/` 核验必败、纯云端 `DATA_EMPTY`、缺 `expectedClose`、时间戳偏斜、别名双计、与 `ledger/` 环依赖+导出棘轮** | 只支持 `商机表.csv`、硬拒 `原始资料/` 外文档、`asOf` 零点总输给 `fetchedAt`、`ledger` 导出上限 `69` 且 `signature.ts <-> remote-cache.ts` 易成环 | ① 抽出零依赖叶模块 `remote-cache-core.ts` 彻底破环；新增独立 `src/engine/connectors/` 域（不碰 `ledger/` 69 导出基线）；② 统一 `hybrid-ledger` 合并层贯通 `home`/`deal-board`/`overview`/`health`/`quote`/`scan`/`snapshot`/`evidence-view`/`signature` 全部 9 出口（纯本地 0 回归、纯云端可用、混合先解析确认别名再合并冲突不触发假重复、用本地文件 `mtime` 比对时间、支持 per-domain 映射与 `expectedClose` `degrade-to-unknown`、统一 700 字摘录裁切保 `evidenceIdOf` 一致、SWR 局部失败保留各域旧缓存） |

---

## 四、MVP+ 目标架构全景（端到端零假环节）

```mermaid
flowchart TB
  subgraph SIM["可替换的真实 MCP 服务面（本期内置模拟企业 MCP）"]
    MCP["tools/mock-mcp/server.ts · pnpm mcp:sim\n真 MCP 2025-03-26 Streamable-HTTP\n双 Schema（cn-erp / en-saas）+ 6 写陷阱（writeAttemptCount）\n+ 注入/Rug-Pull/超时/外币/Bearer Token 对抗模式"]
  end

  subgraph HOST["Host 平面：@local/dsh-deals-butler（owner-only CSRF 路由 + DSH 原生能力）"]
    REG["ctx.mcpManager.register()\n热挂载 streamable-http（toolLoading: eager）\n凭据全走 ${credential:REF} · 零依赖 ui-connectors"]
    RT["dealsConnectorRuntime 服务\n实时工具定义 & 64位 toolCatalogHash\nRug-Pull 整服熔断 · 持久化会话排除（LRU）"]
    SYNC["POST /deals-butler/connector-sync\n经 guard+hash 校验调 DSH ctx.tools 只读拉数\nBigInt 映射+10,000×守卫+SWR分域原子落盘\n→ 缓存/L0/*.csv + 缓存/L1/*.md（零触碰原表）"]
    PERSIST["owner-only POST（复用 archetype-override 防线）\n/connector-servers · /connector-policy\n/connector-mapping · /connector-session-scope\n全量 .history/ 单事务一键回滚"]
  end

  subgraph LEDGER["单一事实源：Hybrid Ledger（src/engine/connectors/ + 全部 9 出口）"]
    HL["纯本地 / 纯云端（0 CSV）/ 混合共存\n确认别名先行对齐 · 并列披露冲突不覆写\n缓存/L1 经核验升格已发现 + <=32KiB 非信任头"]
  end

  subgraph AGENT["对话平面：preset-deals（零改 presets/deals.patch.yml）"]
    GUARD["deals-tools 动态 tools.restrict + tools.guard\n+ system-prompt/assemble 剥指令/洗目录\n+ tools/post-execute 边界包裹/禁图/截断"]
  end

  subgraph UI["V10 界面（老板层零黑话 · EN 零中文 · shared 零污染）"]
    HOME["眼前生意 DealBoard + DealBriefDrawer\n轻量云端状态条 · 平静冲突标签 · 两处记录对比\n原地打开远端 provenanceHeader 原文"]
    HUB["管家设置 3 Tab\nTab 1：本机+已连云端源卡（老板人话+一键同步）\nTab 3A：真实接入向导（真探测→真验数→真生效→真撤销）\nTab 3B：高级 4 舱（全真持久化+真 hash 熔断红队）"]
    PLUS["原生 + 菜单 deals-sources + 方案 A 排除条\n→ 实时写入会话排除，零 KV-Cache 击穿"]
  end

  MCP <--> REG
  REG --> RT
  RT --> SYNC
  SYNC --> HL
  PERSIST --> REG
  PERSIST --> RT
  PERSIST --> HL
  HL --> HOME
  HL --> GUARD
  RT --> GUARD
  HUB --> PERSIST
  HUB --> SYNC
  PLUS --> PERSIST
```

### 4.1 为什么这不是「为 Mock 定制的 Demo」？
- **协议 100% 真实**：模拟服务是独立进程、标准 MCP `2025-03-26` Streamable-HTTP JSON-RPC 2.0，走真实的 DSH `dsh-mcp-manager` → `dsh-mcp-client` 网络栈，换上任何真实企业 CRM/ERP/飞书/腾讯文档只读 MCP 无需改一行核心代码。
- **双异构 Schema 强证通用性**：内置 `--schema cn-erp`（中文非标表头+万元+缺预算口+冲突+云端新单+L1 注入纪要）与 `--schema en-saas`（全英文嵌套 `{ data: { items: [...] }, nextCursor }` 分页响应），通过 `数据源映射.json` 里的通用 `bindings`（`recordsPath` + 域字段映射 + `unit` + `stageMap` + 分页上限）跑通，**零硬编码工具名或字段名**。
- **全出口零脑裂**：`眼前生意`、`DealBriefDrawer`、`deals_scan`/`deals_overview`/`deals_health`/`deals_quote`/`deals_snapshot`、`/deals-butler/evidence` 与 `computeLedgerSignature()` 共用同一混合账本。
- **100% 可交互复现**：开发者或老板运行 `pnpm mcp:sim` + `pnpm start`，在浏览器里亲手走完「填入地址 → 真探测筛掉 6 个写工具 → 看真实前 3 行试拉验数 → 点确认生效并同步 → 在眼前生意看到云端新单、150 万口径冲突对比与远端纪要原文 → 在对话里实时调用 MCP 读工具并验证写陷阱 `writeAttemptCount === 0` → 在 `+` 菜单按会话排除数据源验证物理拦截 → 点一键撤销干净还原」。

---

## 五、分波落地路线（TDD/BDD 先红后绿）

| 波次 | 交付物 | 核心红→绿证据 |
|---|---|---|
| **Wave 1 · 模拟企业 MCP + 破环与安全基座** | `tools/mock-mcp/server.ts`（`pnpm mcp:sim`，`cn-erp` + `en-saas` + 6 写陷阱 + 6 种对抗模式）；`remote-cache-core.ts` 破环；`guard-policy.ts` 强制 hash 锁 + 整服熔断 + 会话 scope 求交 + SSRF 拦截 | 双 Schema 协议单测、写陷阱/SSRF/hash-pin/求交红→绿、`pnpm check` 全绿 |
| **Wave 2 · Hybrid Ledger 统一合并层 + 全出口接线** | `src/engine/connectors/`（per-domain 映射、确认别名先对齐、本地 `mtime` 冲突仲裁、SWR 分域缓存、安全 CSV/Frontmatter 序列化、单事务 `.history/` 回滚）；贯通 `home`/`deal-board`/`overview`/`health`/`quote`/`scan`/`snapshot`/`evidence-view`/`signature`/`hasReadableData` | 纯本地 0 回归 + 纯云端（0 CSV）全算账 + 混合冲突/云端新单/远端 L1 风险升格 + 统一 `evidenceId` 单测；`ledger` 导出不超基线 `69` |
| **Wave 3 · Host 托管注册/同步/策略路由 + `deals-tools` 活体防线** | `dealsConnectorRuntime` 服务（`ctx.mcpManager.register()` + 实时 `ToolDefinition`/hash 视图 + 整服熔断 + 持久化会话排除 LRU）；owner-only 同源 CSRF 路由（`/connector-runtime`、`/connector-servers`、`/connector-policy`、`/connector-mapping`、`/connector-sync`、`/connector-session-scope`、`/connector-undo`）；`deals-tools` 动态 `restrict` 重算 + `system-prompt/assemble` 洗指令/目录 + `tools/post-execute` 边界包裹/禁图/截断 | CSRF/越权/软链/64KiB/写动词/DoS/路径穿越/Frontmatter 注入/CSV 公式注入负向矩阵；活体 Rug-Pull、指令注入 0 字节、跨会话 `+` 隔离单测 |
| **Wave 4 · V10 UI 全面接真（零假模板、零黑话）** | `眼前生意` 轻量云端源条 + 单据卡平静冲突标 + `DealBriefDrawer` 两处记录对比 & 远端原文头 + `Day0ColdStart` 双路径；`管家设置` Tab 1 呈现已连云端源 + 一键同步；Tab 3 视角 A 干掉静态 `yonyou_fin` 假模板，升级为真探测→真验数→真生效同步→真整包撤销向导；Tab 3 视角 B 4 舱全面接活真实持久化与真 hash 红队；`+` 菜单 `deals-sources` 接真会话排除 POST | 客户端契约单测 + 21 词黑话零泄漏 + EN 零中文 + `shared` 零污染 + 更新旧静态演示测试 |
| **Wave 5 · 实机 E2E 探针修复升维 + 真模型观察 + 双轴审查收口** | 修复并升维 `probes/browser/connector-live-e2e.ts`（零 `writeFileSync` 作弊！实测 Hybrid 模式、Pure-Cloud 0 CSV 模式、真 `en-saas` 第二 Schema、Rug-Pull 熔断、指令注入 0 字节、`+` 跨会话隔离、刷新持久与整包一键撤销、`writeAttemptCount === 0`；*落地实码修订：保持为独立 opt-in `pnpm probe:connector`，未纳入 `check:runtime`*）；若 `~/.dsh` DeepSeek 凭据就绪则补真实 `deals` 会话观察；Fresh-Context `Spec ∥ Standards` 双轴审查 + 新 Agent Note + 更新文档合同 | `pnpm check:full` + `pnpm probe:connector` + `pnpm e2e:charters` 全绿 |

---

## 六、已拍板落地的 3 项关键授权与设计决定（2026-12-30 归档记录）

> **状态**：以下 3 项已于 2026-12-30 全部按推荐 **A**（授权 1 = A、决策 2 = `prefer-newer-verified`、决策 3 = 方案 A 零改 `presets/deals.patch.yml`）拍板并在 `2568bd5` 落地归档；后续 Phase B2 的 4 项新待决事项见 [2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md#七待用户拍板的-4-项关键决策开工前确认当前未动代码)。

1. **授权 1（核心 · 扩展 owner-only 同源 Host POST 写入面）**：
   - **现状**：`AGENTS.md` 硬约束 2 仅授权 owner-only Host POST 写 `定制叠加/`，[Phase B1.5 Note](../../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md) 曾否决 Host 写缓存/连接配置。
   - **提议（推荐 A）**：沿用 V7.2 `POST /deals-butler/archetype-override` 同等级防线（owner 鉴权 + 同源 + `x-deals-butler-intent` + `<= 64 KiB` + 禁软链 + 原子写 + `.history/` 一键撤销），新增受控 Host 路由，仅允许老板在后台显式点击时写 `<dataDir>/定制叠加/connectors/{servers,session-scopes}.json`、`<dataDir>/readonly-guard-policy.json`、`<dataDir>/数据源映射.json` 及只读镜像缓存 `<dataDir>/缓存/{L0,L1}/`；**外部业务系统、本地业务原表（`销售/`、`报价/`、`原始资料/`、`规则.json`）及所有 AI/LLM 工具继续保持 100% 不可动摇的只读红线**（落地时同步写新 Agent Note 与更新 `AGENTS.md`/`ARCHITECTURE.md`/`DATA-CONTRACT.md`）。
2. **决策 2（混合账本冲突默认主口径）**：
   - **选项 A（推荐，对齐 2026-12-21 §8.5）**：混合态默认 `prefer-newer-verified`（已核验且时间戳更新的云端只读源进入主算账，**同时在首页卡与抽屉并列披露本机值与差额，绝不静默覆盖**），支持一键切 `prefer-local` 并持久生效；纯云端（0 本地 CSV）与云端新增单据均自动纳入算账。
   - **选项 B（保守本地优先）**：默认 `prefer-local`（重叠商机默认以本机表算账、仅把云端差异作并列提示，老板手动切换后才切云端主口径；纯云端与云端新增单据仍正常纳入）。
3. **决策 3（Tab 3 视角 A「接入向导 / AI 代配台」深度与 `presets/deals.patch.yml` 边界）**：
   - **选项 A（推荐，零改 `presets/deals.patch.yml`）**：彻底移除静态假模板，交付 100% 真实可用的「智能接入向导」（粘贴地址/选模拟 MCP → 本地拦截明文密钥 → Host 真探测工具与真实前 3 行样本 → 真防火墙筛查 → 老板点击确认生效并同步 → 真整包一键撤销 + 外包 ERP 一页只读清单），全程零模型开销、零新增 preset 风险。
   - **选项 B（同期新增物理隔离的 LLM 配置助手 preset）**：在 A 基础上额外授权新增独立隔离的 `preset-deals-concierge`（禁读任何群聊/邮件/经营原表，仅持只读配置工具），支持多轮自然语言代配对话（涉及新增 preset 声明与额外实测范围）。
