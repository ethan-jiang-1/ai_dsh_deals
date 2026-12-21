# V6.1 全幅资料与配置中心 · 单文件离线 HTML 底站

> 从 [V6.1 研究题名页](../README.md) 或 [V6.1 架构规格](../2026-12-21-v6-1-workspace-config-hub.md) 进入。本原型为**零外部请求、严格 CSP 的单文件离线 HTML 底站**（`workspace-config-v6-1.html`），直连仓库真实零依赖 `quote-core.ts`、`rules-core.ts`、`connector-mapping.ts`、`guard-policy.ts` 与 `deals-workspace/生意管家` 真实快照。

## 2 分钟走查路线

1. **左下角带图标直达入口（`sidebar.footer.action`）**：直接双击打开 [workspace-config-v6-1.html](workspace-config-v6-1.html)，先看左侧边栏左下角（紧贴「更多」上方）的「资料与配置」图标按钮，可点击顶栏「收起窄轨」验证 60px 图标态 + 绿点指示；
2. **全幅 4 Tab 配置中心（1000px+ 满屏宽）**：
   - **常用资料接入**：本机账本只读状态 + 3×2 对称中文办公软件卡片 + 断网缓存切换（严格零黑话、零弹窗压屏）；
   - **已读账本与血缘**：满屏 4 列 KPI + `@container` 自适应 2 列分类卡片（彻底告别 530px 设置弹窗右列裁切）；
   - **业务规则口径**：宽屏左右双栏（改高把握阈值/毛利率底线实时由真实 `quote-core.ts` + `rules-core.ts` 驱动重算并输出增量 `规则.json`）；
   - **高级与 AI 代配**：切换「AI 代配顾问」（输入 `sk-live-secret123` 触发真实 `guard-policy.ts` 零字节拦截 + 确认方案卡/撤销）与「IT 控制台」（真实 `connector-mapping.ts` 10,000× 单位错配守卫 + 6 项红队自测）；
3. **对照「瘦身版设置弹窗」与「干净的 2 Tab 会话顶栏」**：点左下角「更多 / 设置」可打开 780px 真实宽度对照弹窗，点「打开全幅资料与配置中心 →」一步收起弹窗直达满屏配置页；切到「江北机场会话」可验证会话顶栏保持清爽的 `对话 | 决策研判`，左下角随时 1 步直达全局配置并 1 步返回。

## 重建与自动化校验

```sh
node _backlog/research/v6-1-workspace-config-hub/prototype/build.ts
node _backlog/research/v6-1-workspace-config-hub/prototype/check/e2e.ts
```

## 参考截图

| 截图 | 场景 |
|---|---|
| [01-hub-sources-light.png](screenshots/01-hub-sources-light.png) | 1440px 浅色：左下角图标入口高亮 + Tab 1「常用资料接入」满屏 3×2 |
| [02-hub-lineage-light.png](screenshots/02-hub-lineage-light.png) | 1440px 浅色：Tab 2「已读账本与血缘」4 KPI + 满屏 2 列零裁切 |
| [03-hub-rules-light.png](screenshots/03-hub-rules-light.png) | 1440px 浅色：Tab 3「业务规则口径」左右双栏实时 BigInt 重算 |
| [04-hub-advanced-dark.png](screenshots/04-hub-advanced-dark.png) | 1440px 深色：Tab 4「高级与 AI 代配」AI 顾问 + IT 真引擎防火墙 |
| [05-slim-settings-bridge.png](screenshots/05-slim-settings-bridge.png) | 780px 瘦身版原生「设置 → 生意管家」清爽摘要卡 + 直达按钮 |
| [06-rail-and-session-jump.png](screenshots/06-rail-and-session-jump.png) | 60px 窄轨左下角图标按钮 + 干净 2 Tab 会话页（`对话 \| 决策研判`） |
