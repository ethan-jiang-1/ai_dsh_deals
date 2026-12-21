---
topic: v6-1-workspace-config-hub
intent: 为 V6.1「全幅资料与配置中心 + 左下角图标直达入口 + 设置弹窗瘦身」沉淀 DSH 0.3.0-rc.4 实码对齐的信息架构规范与离线 HTML 底站依据
---

# V6.1 全幅资料与配置中心：左下角图标直达入口与 4 Tab 满屏布局规范

> 状态：调研中（等待用户审阅离线 HTML 底站 [prototype/workspace-config-v6-1.html](prototype/workspace-config-v6-1.html) 后拍板落地）

## 一、2026-12-21 实机走查暴露的问题

1. **DSH 原生 `设置` 弹窗宽度天然受限（~530px 内容区）**：把「数据来源 + 已读账本双列卡片 + 业务规则表单 + JSON 预览」塞进 `settings.section` 窄弹窗里，信息密度和可读性全面塌缩。
2. **3 项直接视觉缺陷**：
   - `.dbt-lineage-grid` 仅按 `@media (max-width: 960px)` 切单列，1440px 大屏里的 530px 弹窗仍强排 2 列，右侧「沟通纪要与原件」徽标与文字被裁切折行；
   - `已读与血缘` / `业务规则口径` 的 `.dbt-nav-tab` 样式只写在 `.dbt-root` 下未进入全局 `SHELL_CSS`，在设置弹窗中退化为原生灰框按钮；
   - 顶部「数据来源」仍残存旧文案「后续云端资料接入入口将统一挂载在此」，且点击「管理常用资料来源 →」会在设置弹窗之上再叠一层模态遮罩（双层弹窗）。
3. **为何不放进单会话顶栏（`对话 | 决策研判` 旁）**：
   - `conversation.view` 属于单条会话/单笔交易作用域，全局数据源/连接器/血缘/规则挂在某单子顶栏会造成认知错位；且在首页态或未选会话时该顶栏并不存在。

## 二、DSH `0.3.0-rc.4` 原生最优解（已核实实码）

核查安装版 `@deepseek-ai/dsh-client-ui-layout/lib/client.js` 与 `@deepseek-ai/dsh-client-ui-sidebar/lib/client.js` 确认：
- `MainPanel` 通过 `renderSlot('main', {}, { entryKey: activePanelId })` 渲染任意注册在 `main` 槽位上的全幅主面板，**不要求**在顶部 `sidebar.panellist` 增加冗余业务导航项；
- 左侧边栏底部 `sidebar.footer.action`（紧贴 `··· 更多` 上方）同时支持宽轨（248px）与收起窄轨（56px）呈现。

因此确定 **三点一体布局**：

1. **左下角图标直达入口（`sidebar.footer.action`，一眼可见、随时一步直达）**：
   - 宽轨：清晰图标 + 主标签 **`资料与配置`** + 副状态（如 `本机只读 · 8 表 10 文档` 或 `3 个数据源 · 只读保护`）+ 激活态高亮；
   - 收起窄轨：简洁图标按钮 + 状态绿点 + `aria-label` / Tooltip；
   - 点击直接调用 `ctx.layout.selectPanel('deals-config-hub')` 切入满屏配置页（零遮罩弹窗、零二次点击）。
2. **全幅主面板 `deals-config-hub`（1000px+ 满屏宽，顶部 4 个横向大 Tab）**：
   - **Tab 1 · 常用资料接入**（老板视角，严格遵守 21 项零黑话）：本机资料目录只读状态卡 + 3×2 对称办公软件网格（腾讯文档 / 企业微信 / 飞书 / 钉钉 / 腾讯会议 + 「其他业务系统 · 让 AI 帮我接」直跳 Tab 4）+ 断网缓存开关；
   - **Tab 2 · 已读账本与血缘**：满屏 4 列 KPI 条 + `@container` 自适应 2 列分类卡片（经营账表 / 沟通纪要与原件 / 周快照与口径规则 / 跳过或未读项）+ 未知项与显式假设；
   - **Tab 3 · 业务规则口径**：宽屏左右双栏（左栏 4 项经营红线交互表单 + 实时 BigInt 试算联动，右栏 `规则.json` 增量预览 + 重置/复制/下载）；
   - **Tab 4 · 高级与 AI 代配**：集成原 Layer 3 双视角配置舱（顶部切换 `AI 代配顾问` 64/36 双栏 与 `IT 控制台` 4 子舱：全部系统含 Notion/Linear 与自定义 MCP、字段与 10,000× 单位映射、实体别名与跨源冲突、真引擎 `guard-policy.ts` 6 项红队自测与 YAML/JSON 导出）；
   - 顶栏右侧常驻 **`← 返回本周三问`**（或从会话跳来时显示 **`← 返回上次会话`**），1 步回到工作流。
3. **原生 `设置 → 生意管家`（`settings.section`）瘦身桥接**：
   - 不再在 530px 窄弹窗里塞血缘双列表格与规则编辑器；
   - 仅保留清爽的 3 要素摘要卡（当前资料源模式、已读表/文档/跳过计数、只读边界状态）+ 1 个主按钮 **`打开全幅「资料与配置中心」 →`**（点击自动关闭设置弹窗并跳转到 `deals-config-hub`），彻底消除双层弹窗与窄屏溢出。

## 三、落入正式插件时的边界与验收要点（待拍板）

- 仅在 `shellMode === 'standalone'` 下注册 `deals-config-hub` 主面板与左下角直达入口；`shared` 共享 profile 保持零污染；
- 严守不修改 `packages/dsh-deals-butler/presets/deals.patch.yml`、不新增浏览器写盘路由、零外部 npm 依赖；
- Tab 1（常用资料接入）与左下角入口继续全量通过 21 项 `BOSS_BANNED_JARGON` 与 EN/ZH 双语零中文泄漏门禁；
- 补齐 `probes/v2-page-e2e.ts` 对左下角直达 `deals-config-hub`、4 Tab 无水平溢出、窄轨图标入口及瘦身版 `设置 → 生意管家` 的真机断言。
