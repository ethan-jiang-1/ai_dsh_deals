---
status: 已定性
opened: 2026-12-31
---

# Minke UI/UX 1.0 (V12)：「知识地图 + 分层数据助手」正式基线

> 状态：已定性 ｜ 问题：V11 把「接入与高级」放上左栏第 4 位后底层运维黑话压迫老板，而过度藏匿又会让老板误以为资料只能放本机。如何定型 **Minke UI/UX 1.0** 信息架构与「数据助手」精致交互：清晰呈现外部数据源头（共享目录 / Data Connector / MCP / 外接 Agent），经红蓝对抗砍掉宣讲冗余与假交互、补齐 OAuth 3 步与单源控制全生命周期，同时把底层 IT 护栏静默折叠到底部？ ｜ 消费者：[Minke UI/UX 1.0 (V12) 落地卡](../../settled_issues/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md) ｜ 产出的卡：[2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md](../../settled_issues/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md) ｜ 结论：已落地为 Minke UI/UX 1.0 (V12) 生产客户端并写入 [UI/UX 1.0 架构 Note](../../../../notes/implemented/architecture/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md) ｜ 归档：2026-12-31

一句话总判断：**经独立红蓝对抗精修，确立 `Minke UI/UX 1.0 (V12)` 正式基线：左栏 4 项按老板心智定型（`眼前生意` / `知识地图` / `生意规矩` / `数据助手`），侧栏纯净不露版本号；「数据助手」采用「上：极简 4 源头交互聚焦条 + 已连源头中枢（含离线镜像开关、单源详情抽屉与 OAuth 联动反悔）→ 中：3-Tab 统一接入台（共享目录与 Data Connector / 公司业务系统 MCP 含真实 OAuth 3 步与内置模拟体验 / 外接只读 Agent）→ 底：静默折叠的 IT 运维护栏」，砍掉 55%+ 宣讲冗余、100% 对齐真实 Host 契约。**

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接体验 `Minke UI/UX 1.0 (V12)` 离线可交互 HTML 基线** | [prototype/minke-ui-ux-1.0-baseline.html](prototype/minke-ui-ux-1.0-baseline.html) · [体验说明](prototype/README.md) |
| **红蓝对抗审查记录与 8 项最终裁决（必看）** | [2026-12-31-red-blue-review-and-ui-ux-1-0-verdict.md](2026-12-31-red-blue-review-and-ui-ux-1-0-verdict.md) |
| **地上接地下：与对话、DSH 智能体运行态及外接 Agent 的 5 大活体闭环** | [2026-12-31-agent-dialogue-and-dsh-runtime-bridge.md](2026-12-31-agent-dialogue-and-dsh-runtime-bridge.md) |
| **产品心智、外部源头拓扑、双语克制边界与两阶段路线** | [2026-12-31-boss-knowledge-map-and-data-assistant.md](2026-12-31-boss-knowledge-map-and-data-assistant.md) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-31-agent-dialogue-and-dsh-runtime-bridge.md](2026-12-31-agent-dialogue-and-dsh-runtime-bridge.md) | 地面 UI（知识地图 + 数据助手）与地下对话、DSH `deals-tools` 四层活体防线、`+` 菜单选源、热更新漂移及外接 Agent 协作的 5 大活体闭环与源码映射 | 2026-12-31 |
| [2026-12-31-red-blue-review-and-ui-ux-1-0-verdict.md](2026-12-31-red-blue-review-and-ui-ux-1-0-verdict.md) | 独立红队（老板/UX/诚实度审计）∥ 蓝队（Host 契约/交互架构）对抗报告与 8 项最终裁决，正式定标 `UI/UX 1.0 (V12)` 版号规范 | 2026-12-31 |
| [2026-12-31-boss-knowledge-map-and-data-assistant.md](2026-12-31-boss-knowledge-map-and-data-assistant.md) | 老板视角心智模型、外部数据源头拓扑、双语克制原则与两阶段落地路线 | 2026-12-31 |
| [prototype/minke-ui-ux-1.0-baseline.html](prototype/minke-ui-ux-1.0-baseline.html) | `Minke UI/UX 1.0 (V12)` 单文件离线可交互 HTML 基线（零外链、严格 CSP、直连 `deals-workspace/生意管家/` 真快照 + 真实 `guard-policy.ts` / `connector-mapping.ts`；含 4 源头交互筛选条、离线镜像开关、单源详情抽屉、真实浏览器 OAuth 3 步流、内置模拟体验、诚实 Agent 挂载与完整可操作 IT 第 4 区） | 2026-12-31 |
| [prototype/README.md](prototype/README.md) · [prototype/build.ts](prototype/build.ts) | UI/UX 1.0 走查清单与单文件构建脚本 | 2026-12-31 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) | headless Chrome CDP 自动化断言（验证源头筛选、单源详情抽屉、离线开关、OAuth 3 步流、真密钥/URL/10,000× 校验、双区禁词门禁、`1440×900 / 1200×800 / 390×844` 零溢出；本地复核 PNG 已清理不入库） | 2026-12-31 |

## 调研边界

- **本轮范围**：产出红蓝对抗裁决、UI/UX 1.0 离线 HTML 基线与 CDP 校验，并已通过 [Minke UI/UX 1.0 (V12) 落地卡](../../settled_issues/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md) 正式落地至生产客户端代码。
- **验证面**：100% 对照真实 `connector-host-api.ts`、`connector-oauth-flow.ts`、`config-bay-view.ts`、`connector-intake-view.ts`、`guard-policy.ts`、`connector-mapping.ts` 与 `deals-workspace/生意管家/` 真快照构建，经 CDP 自动化断言与实机浏览器探针验证。
- **诚实边界**：所有动作与真实 Host 路由一一对应，零假开关、零画饼大卡；真实外部企业 OAuth 试点与隔离 AI 对话代配副手仍按 [连接器 Layer B 卡](../../../issues/2026-12-21-connector-layer-b-live-wiring.md) 走独立授权门。
