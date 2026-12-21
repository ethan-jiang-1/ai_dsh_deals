---
status: 已定性
opened: 2026-12-21
---

# V6.1 全幅资料与配置中心：左下角图标直达入口、4 Tab 满屏配置与设置弹窗瘦身底站

> 状态：已定性 ｜ 问题：2026-12-21 实机评审暴露 DSH 原生「设置 → 生意管家」弹窗仅有 ~530px 宽度，硬塞血缘双列与业务规则既溢出裁切、丢 Tab 样式，又在点「管理常用资料来源」时叠出双层弹窗；同时直接把全局配置塞进单会话顶栏（`对话 | 决策研判` 旁）会造成作用域错位。本研究题在不污染单会话顶栏、不增加左侧一级业务菜单的前提下，设计「左下角带图标直达入口（`sidebar.footer.action`）+ 全幅主面板 `deals-config-hub`（4 大横排 Tab）+ 设置弹窗瘦身桥接」的 V6.1 信息架构与可交互 HTML 底站 ｜ 消费者：[2026-12-21-v6-1-fullwidth-workspace-config-hub.md](../../settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) ｜ 产出的卡：[2026-12-21-v6-1-fullwidth-workspace-config-hub.md](../../settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) ｜ 结论：已全部落地至插件客户端并经三轮独立反例走查与 `probe:v2` 实机验收归档；架构决定见 [架构 Note](../../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) ｜ 归档：2026-12-21

**先打开这个（V6.1 单文件离线 HTML 底站）：[prototype/workspace-config-v6-1.html](prototype/workspace-config-v6-1.html)**（零外部请求、严格 CSP，直连仓库真实 `quote-core.ts` / `rules-core.ts` / `connector-mapping.ts` / `guard-policy.ts` 与 `deals-workspace/生意管家` 真实快照；可实测左侧栏展开/收起窄轨时的左下角图标直达入口、全幅 4 Tab 配置中心、瘦身版「设置 → 生意管家」直跳以及浅/深色切换）。

## 界面版本脉络

| 版本 | 研究题目录 | 离线 HTML 底站 | 核心主题 |
|---|---|---|---|
| V1 | [ux-ui-v1-prototype](../ux-ui-v1-prototype/README.md) | `round-one.html` | 第一版三问简报与证据抽屉 |
| V2 | [boss-first-minute](../boss-first-minute/README.md) | `prototype-v2/` | 老板第一分钟与右栏试算 |
| V3 | [session-management-fusion](../session-management-fusion/README.md) | `prototype/` | 新会话融合与投影胶囊 |
| V4 | [executive-shell-and-workbench-ux](../executive-shell-and-workbench-ux/README.md) · [connector-data-intake-and-hybrid-ledger](../../../research/connector-data-intake-and-hybrid-ledger/README.md) | `executive-cockpit-v4.html`、`hybrid-connectors-prototype.html` | 专属外壳去噪、四区协同与连接器分层 |
| V5 | [v5-decision-desk-and-workbench-elevation](../v5-decision-desk-and-workbench-elevation/README.md) | `decision-desk-v5.html` | 决策研判取代轨迹、非首页工作台精修与默认模型继承 |
| V6 | [v6-dynamic-presentation-engine](../v6-dynamic-presentation-engine/README.md) | `presentation-engine-v6.html` | 6 类封闭正交商业基底 + BigInt 经济算子 + 双语决策画布 |
| **V6.1** | **本目录** | [prototype/workspace-config-v6-1.html](prototype/workspace-config-v6-1.html) | **左下角图标直达入口 + 全幅 4 Tab「资料与配置中心」+ 设置弹窗瘦身（零溢出、零双层弹窗）** |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-21-v6-1-workspace-config-hub.md](2026-12-21-v6-1-workspace-config-hub.md) | V6.1 信息架构规格：DSH `0.3.0-rc.4` `MainPanel` 与 `sidebar.footer.action` 实码映射、3 项实机缺陷复盘、全幅 4 Tab 布局与瘦身设置桥接规范 | 2026-12-21 |
| [prototype/workspace-config-v6-1.html](prototype/workspace-config-v6-1.html) | V6.1 单文件离线可交互 HTML 底站（严禁覆盖 V6） | 2026-12-21 |
| [prototype/README.md](prototype/README.md) | 底站走查路线、重建与 headless Chrome CDP E2E 命令、6 张参考截图索引 | 2026-12-21 |
| [prototype/extract-snapshot.ts](prototype/extract-snapshot.ts) · [prototype/generated-data.ts](prototype/generated-data.ts) | 提取真实演示工作区 `deals-workspace/生意管家` 快照、已读表/原件清单与规则口径 | 2026-12-21 |
| [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 全幅配置中心样式（含 `@container` 容器查询与浅/深色 DSH 令牌）、交互应用（直连真实 4 个零依赖引擎模块）与严格 CSP 单文件构建器 | 2026-12-21 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | headless Chrome CDP 端到端断言（0 异常、0 外链、宽/窄/深色零溢出、左下角图标直达、Tab 1 零黑话、真密钥拦截与 10,000× 单位守卫）与 6 张参考截图 | 2026-12-21 |
