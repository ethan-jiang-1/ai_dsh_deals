---
status: 调研中
opened: 2026-12-21
---

# 连接器接入与混合账本：告别本地搬运 Demo、对齐 WorkBuddy/豆包工作心智与 DSH 原生安全架构

> 状态：调研中 ｜ 问题：当老板的真实经营数据散落在飞书、企业微信、钉钉、腾讯会议、腾讯文档、CRM、金蝶/用友财务表与企业邮箱，不可能全量搬进本地目录时，如何充分利用 `@deepseek-ai/dsh@0.3.0-rc.4` 的官方 Connector / CLI / MCP 机制与本仓既有 `guard-policy.ts` 只读防火墙，对齐现行 **V10 Base（`眼前生意` + `管家设置` 3 Tab + 原生 `+` 菜单 + owner-only 同源持久化防线）**，先通过内置可替换的**真实模拟企业 MCP**跑通非 Demo、达到 **MVP+** 的端到端混合账本与安全闭环？ ｜ 消费者：[Issue 01](../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)、[Issue 02 Layer A](../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)、[Phase B1](../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)、[Phase B1.5](../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md) 与 [连接器 MVP+（模拟企业 MCP 实证与真混合账本闭环）](../../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md) 均已落地归档，当前活跃消费者为 [连接器 Layer B（Phase B2）：按户授权的真实企业连接试点与隔离 AI 代配实测](../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`） ｜ 产出的卡：[Issue 01](../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已结）、[Issue 02 Layer A](../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)（已结）、[Phase B1](../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)（已结）、[Phase B1.5](../../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md)（已结）、[连接器 MVP+（模拟企业 MCP 实证与真混合账本闭环）](../../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md)（已结）、[连接器 Layer B（Phase B2）](../../issues/2026-12-21-connector-layer-b-live-wiring.md)（等人拍板） ｜ 结论：2026-12-30 已落地并归档 MVP+ 全链路（`pnpm mcp:sim` + 托管同步 + 9 出口混合账本 + 四层活体安全防线 + V10 真向导，双轴复审 `PASS`）；本研究目录由 Phase B2 真实企业 OAuth 继续共享消费

**2026-12-30 最新必读（对齐 V10 Base + 红蓝对抗定稿）：[2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md)** — 旧 2026-12-21 文档中的 V4 导航入口（左下 `sidebar.footer.action` / 原生 Settings / 旧本周三问）与「不开 Host 写路由」假设已被 V10 与本轮红蓝对抗更新，现行架构以此文档为准。

一句话结论（2026-12-30 MVP+ 升级）：**「只有 `probe()` 与手工造缓存不是 MVP，真能通过独立模拟企业 MCP 跑通『配置→真探测→真防火墙锁定 hash→真同步落盘→纯云端/混合统一算账→首页冲突对比与原文→真会话调用与防注入→一键整包撤销』才算真正通车」**；界面全面沿用 **V10「眼前生意 + 管家设置 3 Tab + 原生 `+` 融合」**，老板层继续 100% 零黑话、外部系统与 AI 工具继续 100% 只读。

**先打开这个（单文件离线可交互 UI/UX 原型）：[prototype/hybrid-connectors-prototype.html](prototype/hybrid-connectors-prototype.html)**（零外部请求、严格 CSP，直接编译仓库真实 `guard-policy.ts`、`quote-core.ts`、`risks.ts` 与 `deals-workspace/生意管家` 真实快照/56 份原件；完整可点穿 **3 层导流（1.安静驾驶舱 → 2.常用资料接入 → 3.高级配置舱 + AI 配置助手）**、5 套业务态、1 句人话单位确认、AI 方案卡 `[确认生效]` 实接用友财务、聊天框明文 `sk-` 真拦截、7 行字段映射与 10,000× 单位防错、实体别名与冲突仲裁及 6 项红队攻防自测）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **2026-12-30 V10 Base 同步、8 处 Demo 断口、红蓝对抗与 5 波 MVP+ 落地蓝图** | **[2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md)** |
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
| [2026-12-30-base-sync-and-mvp-plus-architecture.md](2026-12-30-base-sync-and-mvp-plus-architecture.md) | **现行正本**：V10 Base 同步、现状 8 处 Demo 断口、独立红队对抗报告与蓝队根治架构、模拟企业 MCP + 真混合账本 5 波 MVP+ 蓝图与 3 项待拍板决策 | 2026-12-30 |
| [2026-12-21-connector-data-intake-and-hybrid-ledger.md](2026-12-21-connector-data-intake-and-hybrid-ledger.md) | 历史初版研究文档（含 §八–§十一；其中 V4 入口与「不开 Host 写路由」假设已被 2026-12-30 文档取代） | 2026-12-21 |
| [2026-12-21-unified-ui-evolution-and-seams.md](2026-12-21-unified-ui-evolution-and-seams.md) | 跨研究唯一裁决正本：8 处矛盾正式裁决、Seam #1–#5 预留接缝规格、4 项上游缺口统一台账与 Issue 01/02 边界 | 2026-12-21 |
| [prototype/hybrid-connectors-prototype.html](prototype/hybrid-connectors-prototype.html) | 单文件离线可交互 UI/UX 研究原型（默认暗色、严格 CSP、真 `guard-policy.ts` + `quote-core.ts` + `risks.ts` + 真快照/原件） | 2026-12-21 |
| [prototype/README.md](prototype/README.md) | 原型体验指南、3 分钟评审路线、真实引擎 vs 模拟层迁入边界表、重建与 E2E 命令、截图索引 | 2026-12-21 |
| [prototype/connector-model.ts](prototype/connector-model.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 4 场景状态模型、7 大官方连接器与 3 个自定义 MCP 目录、真 `guard-policy.ts` 防火墙与红队自测、暗/浅双主题 CSS、视图实现与单文件 TS 构建器 | 2026-12-21 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | headless Chrome CDP 端到端断言（0 JS 异常、0 外部请求、冷启动零泄漏、真防火墙与密钥防泄漏拦截）与高分辨率视口截图 | 2026-12-21 |

## 调研边界

- **仅做研究沉淀与离线评审原型**：未改动 `packages/`、`presets/*.patch.yml`、`tools/`、`docs/`、`notes/`、`tests/`、`checks/` 或任何 DSH profile，未执行 `git commit` / `git push`。
- **一手核验与模拟边界**：
  - **已核验源码事实**：所有关于 `@deepseek-ai/dsh@0.3.0-rc.4` 连接器包、API 与 UI 槽位，以及本仓 `guard-policy.ts` / `tooling.ts` / `deals.patch.yml` 的论断均来源于实读源码（安装包路径以反引号标注，不建跨 `node_modules` 的相对链接）。
  - **外部产品调研事实**：腾讯 WorkBuddy 与豆包电脑版/豆包工作/飞书办公的数据连接习惯总结自公开官方文档与产品评测，作为用户心智参考，非逆向源码。
  - **原型真实与模拟分层**：原型内的写动词拦截、原子 `load_tools` 校验、明文密钥拦截、`readonly-guard-policy.json` 生成、Cordis Overlay YAML 生成与金额计算均直接调用仓库真实零依赖 TS 引擎；7 大官方连接器安装/OAuth 扫码、自定义 MCP `probe()`、Codex/Claude Code 文件扫描与远端拉取片段为本地离线模拟。
  - **待真机验证项**：真实 `@deepseek-ai/dsh-{feishu,wecom,dingtalk,tencent-meeting,tencent-docs,notion,linear}` 按需安装与企业 OAuth 授权流、真实第三方 MCP 服务器联调、`@deepseek-ai/dsh-mcp-manager/server` 行动态热重载、`schedule` 叠加非信任远端源的 Prompt Injection 安全评审与真人老板可用性测试。
