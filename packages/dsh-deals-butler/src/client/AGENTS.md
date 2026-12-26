# AGENTS.md — Web 首页面板

`src/client/index.ts` 是 DSH client 模块：通过 `window.__ModuleLoader__` 取 `react`，注册 `main` 与 `sidebar.panellist` slot，locale namespace `dealsButler`。面板只读、不读浏览器本地文件；唯一客户端计算是复用零依赖 `src/engine/quote-core.ts` / `rules-core.ts` 的无状态沙盒试算与规则预览。

## 硬约束

- 不引入外部 npm 包，不 require Harness Client 包，不塞 iframe/HTML/自绘应用根；只用 DSH `--dsw-alias-*` 主题 token 与宿主字体/字号。
- `tools/build/build-plugin.ts` 会把 `src/client/*.ts` 打包为单文件 `lib/client/index.js`；所有子模块禁止顶层 `import React`，统一经 `create*(React, ui)` 工厂在 `factory(require)` 内初始化。
- `deal-board-view.ts` 与 `deal-brief-drawer.ts`（零顶层 React、零 `any`）承接 V8.2/V9 眼前生意盘 L0（今日先盯 3 件事行动卡、带逾期/缺口标牌的钱袋子、跨季回款轴、商机/首版报价双金额、清单/四列看板、Day 0 零表会话起手）与单层渐进深潜抽屉（点击打开原文原地切换 `v8-drawer-original-view` + `← 返回单子详情`，零双层叠抽屉；多轮顺口问、扑克连翻、`QuoteSandboxPanel` 双标尺/谈单底牌/粗算估算模式、本地摸底清单、跨季回款排期，以及直通 V7.2 `deals_audit_workflow` 与后台「资料与规程」的无损桥）；L0 严过 `V8_L0_BANNED_JARGON`，`formatCompactMoney` 按语言输出 `¥万` / `¥M` 且 EN 零中文；`ConfigHubView` 保存规程后触发 `forceRefresh` 实时重算 L0。
- `archetype-hub-view.ts` 与 `config-hub-view.ts` 统一命名「资料与规程」（浅色主题一致顶栏，仅会话跳入时显示返回按钮；Tab 1 突出本机主卡；Tab 2 经 `resolveDisplayRulesSource` 显示生效规则来源；Tab 3 采用百分比 `%` 输入、显性展示分类/参数/条款/流程唯一编码并默认折叠旧 `规则.json` 到 `legacy-rules-details`；Tab 4 采用干净空态 + opt-in「载入接入示例」与默认折叠 `bay-redteam-details`；`shared` 模式下保留只读浏览且禁用保存）；老板默认视图严过 37 词 `WORKFLOW_BOSS_BANNED_JARGON` 与 EN 零中文；桌面端左栏为单锚点导航（独立壳首页顶栏隐藏重复配置按钮；`<= 720px` 提供 `deals-mobile-bottom-nav`）；`deals-session-desk` 挂载自动收起右栏并展示纯 BigInt 利润拆解桥 + 三条达线谈判路径；右栏 `DealsDossierTab` 内置 `本单台账 | 业务资料 (N)` 分段子视图（只读枚举 `生意管家/` 业务文件、绝不暴露 `AGENTS.md`/`README.md`）与底部纯行动栏，常驻官方 slot 严格保持 33 个；`deal-command-ui.ts` 仅在独立壳 `deals` 会话挂 `/deal` 分组弹窗；`action-card-view.ts` 注册零 `zod` `deals_review_action` 确认卡。
- 只读 UI：不放当前不能兑现的按钮，不放假会话/假 LLM 入口；演示标记由 Host `demo` 事实给出，空目录冷启动不得泄漏演示字样或示例 ID。
- 未知、缺数据、演示数据、沙盒脏输入（`.stale`）与无有限解（`unsolvable-notice`）必须显式可见；读不到就说读不到，不显示「没有风险」。
- 展开/折叠、430px 停靠证据工作台、弹窗栈焦点与 `Escape`（统一走 `dialog-focus-trap.ts`）、顶栏防裁切、标尺防重叠、390px 窄屏无横向溢出必须通过 `probes/browser/v2-page-e2e.ts`。
- 数据目录完整路径放「数据与口径」，不占首屏；多报价保留完整列表与可切换沙盒对象；`DealArticle` 第一个 `<button>` 保留为证据入口（兼容 `page-smoke.ts`）。
- 启动默认页：仅当 `ctx.layout.panelInfo.getSnapshot().activePanelId === null` 时调用 `ctx.layout.selectPanel('deals')`，不抢占用户已打开的面板。

## 测试与验收

- `tests/client/`：view-model、ReactDOMServer 渲染、`t()` 双语字典检查、沙盒脏输入/无解/冷启动测试。
- `pnpm probe:page`、`node probes/browser/page-states.ts` 与 `node probes/browser/v2-page-e2e.ts` 验证隔离 harness 真页面；视觉/人工可用性仍按 [首页浏览器检查单](../../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 单列。
