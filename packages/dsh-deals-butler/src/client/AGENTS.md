# AGENTS.md — Web 首页面板

`src/client/index.ts` 是 DSH client 模块：通过 `window.__ModuleLoader__` 取 `react`，注册 `main` 与 `sidebar.panellist` slot，locale namespace `dealsButler`。面板只读、只呈现引擎结果，不自己算数、不读浏览器本地文件。

## 硬约束

- 不引入外部 npm 包，不 require Harness Client 包，不塞 iframe/HTML/自绘应用根；只用 DSH 主题 token 与宿主字体/字号。
- 只读 UI：不放当前不能兑现的按钮（如“打开原文”在 03 前、采纳/记录在 07 前）；不放假入口。
- 未知、缺数据、演示数据必须可见；读不到就说读不到，不显示「没有风险」。
- 展开/折叠、抽屉焦点、Esc、键盘、窄屏要可用；文本和按钮不横向溢出。
- 数据目录完整路径放「数据与口径」，不占首屏；演示标记由引擎/配置给出事实，不靠路径猜。
- 多报价沿用既有快照口径，不在 UI 新造默认选中规则。
- 启动默认页：注册 `main` 面板后，仅当 `ctx.layout.panelInfo` 的 `activePanelId` 为 `null` 时用 `ctx.layout.selectPanel('deals')` 选中首页；已有面板激活时不要抢占用户选择。

## 测试与验收

- `tests/client/`：纯 view-model、ReactDOMServer 组件渲染、`t()` 字面量/动态 key 双语字典检查；新增状态/文案补测试。
- 改 UI 后按 [首页浏览器检查单](../../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 做真实页面验收；`pnpm probe:page` 是隔离 harness 的页面探针，能证明页面能打开、关键内容能渲染，不等于视觉/可用性验收。
- 没有浏览器/页面观察时标「视觉未验证」，不能用组件测试替代。
- UI/UX 变化按实现序号追加到 [UI/UX 设计演进](../../../../_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；不改界面也写「无 UI 变化」。
- 改 client 前先读 [DSH UI 能力调研](../../../../_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md) 与运行版本源码；slot/主题 API 不凭记忆。
