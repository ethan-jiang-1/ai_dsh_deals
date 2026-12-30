---
status: 已定性
opened: 2026-12-21
---

# 连接器接入与混合账本：告别本地搬运 Demo、对齐 WorkBuddy/豆包工作心智与 DSH 原生安全架构

> 状态：已定性 ｜ 问题：在 **Post-MVP+ Base（`2568bd5` + 29 变异牙加固）** 已用 `pnpm mcp:sim` 打通 MCP `2025-03-26` Streamable-HTTP 混合账本与安全闭环之后，如何补齐**统一只读连接器平面**（消除官方连接器与托管 MCP 双孤岛）与**模块化 `tools/mock-mcp/` 套件**（真 Loopback OAuth 2.1 + 标准 OAuth 包装的 `cli-office` + `probes/bundles/` 共存探针），同时守住零 `bash`、`*:cli` 作用域遮蔽、隔离 AI 代配 preset 与远端 `schedule` 防注入，让 Phase B2 及日后新连接器/MCP 即插即用？ ｜ 消费者：[Issue 01](../../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)、[Issue 02 Layer A](../../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)、[Phase B1](../../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)、[Phase B1.5](../../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md) 与 [连接器 MVP+（模拟企业 MCP 实证与真混合账本闭环）](../../../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md) 均已落地归档；企业 IdP 异构就绪与 B2-2 本地红队也已落地归档（见下）。后续真实企业试点见 [连接器 Layer B（Phase B2）：真实企业只读接入试点与隔离 AI 代配实测](../../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`，仅引用归档研究作为背景，不作为本题活跃消费者） ｜ 产出的卡：[Issue 01](../../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已结）、[Issue 02 Layer A](../../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)（已结）、[Phase B1](../../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)（已结）、[Phase B1.5](../../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md)（已结）、[连接器 MVP+（模拟企业 MCP 实证与真混合账本闭环）](../../../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md)（已结）、[连接器 B2-0](../../../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)（已结）、[连接器企业 IdP 异构就绪、B2-2 本地红队与 7 路 E2E](../../../_archived/settled_issues/2026-12-30-connector-enterprise-idp-readiness-and-b2-2-local-redteam.md)（已结）、[连接器 Layer B（Phase B2）](../../../issues/2026-12-21-connector-layer-b-live-wiring.md)（等人拍板） ｜ 结论：MVP+、[B2-0](../../../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) 与企业 IdP 异构就绪/B2-2 本地红队（[归档卡](../../../_archived/settled_issues/2026-12-30-connector-enterprise-idp-readiness-and-b2-2-local-redteam.md)）均已落地归档；本地研究已完成，后续只剩真实企业试点 ｜ 归档：2026-12-30

**2026-12-30 现行正本（Post-MVP+ & Phase B2 / 双轨 Mock Connector）：[2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md)** — 一手核验 `@deepseek-ai/dsh@0.3.0-rc.4` 的 `dsh-mcp-client/src/oauth.ts`、`dsh-mcp-account`、`dsh-cli-account` 与 `connector.account` Factory，提出统一只读连接器平面、`ConnectorProviderProfile`、双轨 Mock Connector（Loopback OAuth 2.1 + CLI 只读 MCP Facade）以及 8 项安全威胁反制。已落地的 MVP+ 蓝图与校准附注见 [2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md)（`2568bd5` · [架构 Note](../../../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)）。**已落地增量（企业 IdP 异构就绪、B2-2 本地红队与 AX 切接检查点，`564498a`，已随本题归档）：[2026-12-30-enterprise-idp-readiness-and-ax-cutover.md](2026-12-30-enterprise-idp-readiness-and-ax-cutover.md)** — 补齐带路径 OIDC-only / No-PRM / Split-Origin / 无 DCR 预注册 `clientId` 与回调复制、B2-2 本地防注入红队与 7 路真浏览器 E2E（含实时恢复锚点）。

**实时可交互验证入口（取代旧 V4 原型）：** 运行 `pnpm mcp:sim` + `pnpm start`（剧本见 [MCP-SIMULATOR-PLAYBOOK.md](../../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)），或一键零作弊浏览器探针 `pnpm probe:connector`。

> **历史冻结材料说明**：2026-12-21 的 [主研究文档](2026-12-21-connector-data-intake-and-hybrid-ledger.md)、[统一契约](2026-12-21-unified-ui-evolution-and-seams.md) 及 [V4 离线 HTML 原型](prototype/README.md) 仅作历史推演归档（其中的 V4 导航入口 Seam #1/#5 与「不开 Host 写路由」前提已被 V10 与 MVP+ 取代，原型构建器亦不再随当前模块化引擎重建）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **企业 IdP 异构就绪、B2-2 本地红队、AX 零代码切接地图与实时检查点** | **[2026-12-30-enterprise-idp-readiness-and-ax-cutover.md](2026-12-30-enterprise-idp-readiness-and-ax-cutover.md)** |
| **Post-MVP+ 统一只读连接器平面、双轨 Mock Connector、隔离 AI 代配 Preset 与 8 项安全反制** | **[2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md)** |
| **MVP+ 蓝图存档（`e6b0e7e` → `2568bd5` 落地记录与实码差异校准）** | [2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md) |
| 为什么纯本地 `生意管家/` 只能是 Demo、真实数据 L0/L1 分布图 | [§一 问题本质](2026-12-21-connector-data-intake-and-hybrid-ledger.md#一问题本质为什么把数据搬进本地目录只能是-demo) |
| WorkBuddy 与豆包工作/飞书办公的 5 套熟悉习惯与只读改造对照表 | [§二 行业标杆拆解](2026-12-21-connector-data-intake-and-hybrid-ledger.md#二行业标杆拆解腾讯-workbuddy-与豆包工作--飞书办公的用户心智) |
| DSH `0.3.0-rc.4` 官方 7 大 Connector、自定义 MCP、`connector.account` 工厂与本仓 `guard-policy.ts` 实码盘点 | [§三 技术底座实码盘点](2026-12-21-connector-data-intake-and-hybrid-ledger.md#三dsh-030-rc4-连接器与-mcp-技术底座一手实码盘点) |
| 混合账本架构与三道红线（破解 CLI vs 无 Bash 冲突、零心算、防注入）+ 上游缺口 #3 | [§四 混合账本与三道红线](2026-12-21-connector-data-intake-and-hybrid-ledger.md#四核心架构解混合账本hybrid-ledger与三道不可妥协的红线) |
| 底层能力如何在 5 个 UI/UX 表面自然长出来 | [§五 界面全景映射](2026-12-21-connector-data-intake-and-hybrid-ledger.md#五界面全景映射底层能力如何在-uiux-上自然呈现) |
| 主动排掉 5 个「接了连接器反而翻车」的伪实用陷阱 | [§六 红蓝自审](2026-12-21-connector-data-intake-and-hybrid-ledger.md#六红蓝自审主动排掉-5-个接了连接器反而翻车的伪实用陷阱) |
| Phase A/B/C 分阶段落地路线与待拍板的 5 项决策 | [§七 演进路线与待拍板清单](2026-12-21-connector-data-intake-and-hybrid-ledger.md#七分阶段落地路线与待用户拍板的-5-项决策) |
| 二轮深推：双平面桥接、字段映射与单位防错、零 KV-Cache 击穿、老板/IT 分层、冲突仲裁、32KB 注入与 Rug-Pull 防御、离线 SWR | [§八 二轮深度推敲](2026-12-21-connector-data-intake-and-hybrid-ledger.md#八二轮深度推敲从像回事到真能落进中国-to-b-公司的-7-项硬核拆解) |
| 三轮收口：两类界面彻底分家、3 层导流图与术语去噪对照表 | [§九 三轮产品收口](2026-12-21-connector-data-intake-and-hybrid-ledger.md#九三轮产品收口两类界面彻底分家与驾驶舱--常用接入--高级配置舱三层导流设计) |
| 没有专职 IT 怎么办：AI 充当「第 2 种人」（配置助手）与防注入隔离 | [§十 AI 配置助手](2026-12-21-connector-data-intake-and-hybrid-ledger.md#十ai-充当第-2-种人it-配置助手没有专职-it-也能聊着配好但绝不留提权后门) |
| 四轮精雕：双视角配置舱（AI 代配台 × 高级控制台）、无接口外包破局、试拉验数与一键撤销、与 V4 外壳合流蓝图 | [§十一 四轮精雕](2026-12-21-connector-data-intake-and-hybrid-ledger.md#十一四轮精雕双视角配置舱无接口外包破局变更可撤销与双课题合流) |
| 跨研究统一裁决与 5 条预留接缝契约（8 处矛盾裁决 + 上游缺口编号 + 2 张顺序 Issue 卡） | [2026-12-21-unified-ui-evolution-and-seams.md](2026-12-21-unified-ui-evolution-and-seams.md) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-30-enterprise-idp-readiness-and-ax-cutover.md](2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) | **已完成检查点（企业 IdP 异构仿真 & AX 切接）**：方案 A+1 拍板依据、一手源码 2 处缺口、`enterprise-oidc`/`legacy-no-prm` 仿真矩阵、B2-2 防注入红队与 38 变异牙、7 路真浏览器 E2E、阶段 1–5 完成证据与收口清扫结果 | 2026-12-30 |
| [2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md) | **现行正本（Post-MVP+ / Phase B2）**：统一只读连接器平面、`ConnectorProviderProfile`、双轨 Mock Connector（Loopback OAuth 2.1 + CLI 只读 MCP Facade）、`assembly.contexts` 与 `preset-deals-concierge` 实码暗雷、远端 `schedule` 评审与 4 项待拍板决策 | 2026-12-30 |
| [2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md) | **已落地蓝图（附 Post-MVP+ 校准）**：MVP+ 落地前（`e6b0e7e`）V10 Base 同步、8 处 Demo 断口、红蓝对抗与 5 波蓝图（已在 `2568bd5` 落地归档） | 2026-12-30 |
| [2026-12-21-connector-data-intake-and-hybrid-ledger.md](2026-12-21-connector-data-intake-and-hybrid-ledger.md) | 历史 V4 初版研究文档（含 §八–§十一；其中的 V4 入口与「不开 Host 写路由」假设已被 V10 与 MVP+ 取代） | 2026-12-21 |
| [2026-12-21-unified-ui-evolution-and-seams.md](2026-12-21-unified-ui-evolution-and-seams.md) | 历史 V4 跨研究裁决正本（8 处矛盾裁决与 Seam #1–#5；其中 Seam #1/#5 展示形态已被 V10 取代） | 2026-12-21 |
| [prototype/hybrid-connectors-prototype.html](prototype/hybrid-connectors-prototype.html) | **历史冻结**（2026-12-21 V4 单文件离线原型；不再随当前 Base 重建，实时体验请用 `pnpm mcp:sim` + `pnpm start`） | 2026-12-21 |
| [prototype/README.md](prototype/README.md) | 历史 V4 原型冻结说明与迁移边界表（截图索引已改为无断链纯文件名） | 2026-12-21 |
| [prototype/connector-model.ts](prototype/connector-model.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 历史 V4 原型源码（`build.ts` 未同步当前 `guard-policy.ts`/`quote-core.ts` 拆出的依赖模块，已冻结） | 2026-12-21 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) | 历史 V4 原型 headless Chrome CDP 校验脚本（已冻结；现行真浏览器探针为 `pnpm probe:connector`） | 2026-12-21 |

## 调研边界

- **前期已落地成果（非本轮研究改动）**：Issue 01、Issue 02 Layer A、Phase B1、Phase B1.5 与 **MVP+（`2568bd5`：`pnpm mcp:sim` + `src/engine/connectors/` + Host 托管路由 + 四层活体守卫 + V10 真向导 + `pnpm probe:connector`）** 均已落地并归档。
- **本轮 Post-MVP+ / Phase B2 研究边界（2026-12-30 更新）**：研究沉淀、文档校准与旧原型冻结保持；随后的实现 commit `564498a` 已落地企业 IdP 异构就绪、无 DCR 向导、B2-2 本地防注入红队、38 颗变异牙与 7 路 E2E，`pnpm check:full` exit 0；未改动 `presets/deals.patch.yml` 与任何共享 DSH profile，未执行 `git push`。
- **一手核验事实**：所有关于 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-mcp-client`、`dsh-mcp-manager`、`dsh-mcp-account`、`dsh-cli-account`、`dsh-client-ui-connector-account`、`dsh-client-ui-connectors`、`dsh-system-prompt`、`dsh-tool-schedule`）及本仓现行代码与门禁的论断均来自实读源码（安装包路径以反引号标注，不建跨 `node_modules` 的相对链接）。
- **归档说明（2026-12-30）**：本题全部研究与本地工程（MVP+、B2-0、企业 IdP 异构就绪与 B2-2 本地红队）均已收口，整目录归档；后续真实企业 OAuth 试点与隔离 AI 代配见 [连接器 Layer B（Phase B2）](../../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`）。
- **已落地 item（MVP+、B2-0、企业 IdP 异构就绪与 B2-2 本地红队）**：B2-0 已落地归档（[归档卡](../../../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) · [B2-0 Note](../../../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)）；企业 IdP 异构就绪与 B2-2 本地红队已落地（[检查点](2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) · [Note](../../../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)）。真实生产环境腾讯文档/飞书/企微 OAuth 授权流留待 B2-1；物理隔离 `preset-deals-concierge` 远端 LLM 多轮实测与远端 `schedule` 无人值守签收仍须独立授权门。本题已于 2026-12-30 整目录归档；后续真实企业试点由 [连接器 Layer B（Phase B2）](../../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`）承接。
