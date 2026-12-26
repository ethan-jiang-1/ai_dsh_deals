# AGENTS.md — Web 首页面板

`src/client/index.ts` 是 DSH client 模块：通过 `window.__ModuleLoader__` 取 `react`，注册 `main` 与 `sidebar.panellist` slot，locale namespace `dealsButler`。面板只读、不读浏览器本地文件；唯一客户端计算是复用零依赖 `src/engine/quote-core.ts` / `rules-core.ts` 的无状态沙盒试算与规则预览。

## 硬约束

- 不引入外部 npm 包，不 require Harness Client 包，不塞 iframe/HTML/自绘应用根；只用 DSH `--dsw-alias-*` 主题 token 与宿主字体/字号。
- `tools/build/build-plugin.ts` 会把 `src/client/*.ts` 打包为单文件 `lib/client/index.js`；所有子模块禁止顶层 `import React`，统一经 `create*(React, ui)` 工厂在 `factory(require)` 内初始化。
- `deal-board-view.ts` 与 `deal-brief-drawer.ts`（零顶层 React、零 `any`）承接 V8.2 眼前生意盘 L0（定心总调、钱袋子、跨季回款轴、清单/四列看板、Day 0 零表会话起手）与 L1/L2 渐进深潜抽屉（多轮顺口问、扑克连翻、`QuoteSandboxPanel` 双标尺/谈单底牌/粗算估算模式、本地摸底清单、跨季回款排期，以及直通 V7.2 `deals_audit_workflow` 与后台 `ArchetypeHubView` 规程工作室的无损桥）；L0 严过 `V8_L0_BANNED_JARGON`，`formatCompactMoney` 按语言输出 `¥万` / `¥M` 且 EN 零中文；`ConfigHubView` 保存规程后触发 `forceRefresh` 实时重算 L0。
- `archetype-hub-view.ts` 在 `deals-config-hub` Tab 3 渲染 V7.2 后台独立规程工作室（深色顶栏 `.dbt-studio-topbar` + `← 返回日常审单`，3 子页 `flow`/`formula`/`customize`，全 6+1 类单关可点击检视、`05` 4 档 MOQ 扫盘、老板一键保存/撤销/恢复默认与折叠顾问导出；`shared` 模式下保留只读浏览且禁用保存）；老板默认视图严过 37 词 `WORKFLOW_BOSS_BANNED_JARGON` 与 EN 零中文；前台 `toolview.ts` 的 `DealsWorkflowAuditToolView`（`phase: 'start'` 骨架 + `subagentCatalog` 实时点亮、`phase: 'result'` v2 波次会签与 v1 兼容）与 `deals-session-desk`（`dealsAudit` × `dealsCanvas` 合一）严禁出现配置滑块/开关；常驻官方 slot 严格保持 33 个；`deal-command-ui.ts` 用 `commandUi.decorate` 仅在独立壳 `deals` 会话挂 `/deal` 分组弹窗（不提前 `dismiss`）；`action-card-view.ts` 注册零 `zod` `deals_review_action` 确认卡。
- 只读 UI：不放当前不能兑现的按钮，不放假会话/假 LLM 入口；演示标记由 Host `demo` 事实给出，空目录冷启动不得泄漏演示字样或示例 ID。
- 未知、缺数据、演示数据、沙盒脏输入（`.stale`）与无有限解（`unsolvable-notice`）必须显式可见；读不到就说读不到，不显示「没有风险」。
- 展开/折叠、430px 停靠证据工作台、抽屉焦点、`Escape` 归还焦点、顶栏防裁切、标尺防重叠、390px 窄屏无横向溢出必须通过 `probes/browser/v2-page-e2e.ts`。
- 数据目录完整路径放「数据与口径」，不占首屏；多报价保留完整列表与可切换沙盒对象；`DealArticle` 第一个 `<button>` 保留为证据入口（兼容 `page-smoke.ts`）。
- 启动默认页：仅当 `ctx.layout.panelInfo.getSnapshot().activePanelId === null` 时调用 `ctx.layout.selectPanel('deals')`，不抢占用户已打开的面板。

## 测试与验收

- `tests/client/`：view-model、ReactDOMServer 渲染、`t()` 双语字典检查、沙盒脏输入/无解/冷启动测试。
- `pnpm probe:page`、`node probes/browser/page-states.ts` 与 `node probes/browser/v2-page-e2e.ts` 验证隔离 harness 真页面；视觉/人工可用性仍按 [首页浏览器检查单](../../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 单列。
