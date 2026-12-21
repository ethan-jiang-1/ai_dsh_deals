---
topic: v5-decision-desk-and-workbench-elevation
intent: 记录 V5 决策研判（取代轨迹）、非首页工作台视觉跃升与默认模型继承的设计规格、V4→V5 差异与窄屏布局硬约束
---

# V5 设计规格：决策研判取代轨迹、非首页工作台精修与默认模型继承

## 一、V4 → V5 核心差异

| 维度 | V4 实机现状（2026-12-21 初查） | V5 目标基线 |
|---|---|---|
| 模型启动体验 | 独立 `pnpm start` 打开新会话显示「请选择模型」并报 `MISSING_CREDENTIAL`，需要手工重复配置 | 默认只读继承本机 `~/.dsh` 的默认模型、provider 与非宿主认证凭据（如 `Orchestrator (Neon)`）；外部 provider 以纯文件 host-only 副本挂载，零第三方 UI 泄漏、零写入 `~/.dsh` |
| 活跃会话中间标签页 | 露出面向开发者的「轨迹」（`ui-trajectory`），对业务决策无价值 | 独立壳禁用 `ui-trajectory`，动态注册老板向 `conversation.view`「决策研判」（`deals-session-desk`，`order: 5`，`isolation: isolate`），提供 `本季总览` / `报价` / `商机` / `回款` 四态、原地原文预览与一键「填入对话并切回」 |
| 非首页工作台与样式令牌 | `--dbt-*` 仅挂在 `.dbt-root` 下，伴读工作台、本单台账、报价谈判沙盒失样式；`规则与血缘` 直接倾倒抽屉 | `:root` 定义全套 `--dbt-*` 语义令牌（纯引用 DSH `--dsw-alias-*`）；共享标尺/沙盒/表单/卡片/血缘/周报节奏样式统一收口 |
| 数据统计与术语卫生 | `buildLedgerSources()` 仅统计 `origin === 'l1'` 导致显示 `0 纪要`；左下护照露出 `L0/L1`；质保快捷按钮露出 `58` 测试值；输入框重复出现两个 `+` | 统计全部 `kind === 'document'`（演示工作区实显示 `10 纪要`）；左下护照改为 `经营账表` / `沟通纪要`；质保快捷按钮改为 `[1, 2, 3, 5]`（手动输入 `58` 仍触发无有限解护栏）；输入框快捷触发器改为带标签的「快捷 / Actions」 |
| 窄中栏排版（双侧栏打开 @ 1440px） | 仅依赖 `@media` 视口断点导致 ~460px 中栏出现 KPI 折行、徽标与金额溢出、`底线 12.00%` 与 `目标 18.00%` 重叠、`付款节点：` 竖排单字折行 | `.dbt-desk-root` 声明 `container-type: inline-size` 与 `auto-fit` 网格；`MarginRuler` 图例改流式 flex 防重叠；网格行规则收敛为 `ol.dbt-must-list > li`，避免挤压 `div.dbt-must-list ul li` |

## 二、三大改动面规格

### 1. 默认模型只读继承 UX 状态

- **默认继承态**：新会话底部模型选择器直接显示继承到的模型（本机验证为 `Orchestrator (Neon)`），无「请选择模型」阻断横幅，且零第三方设置页/弹窗/工具栏泄漏。
- **未配置 / `--no-inherit-model` 态**：隔离探针与无密钥 CI 保持显式 opt-out，不读取 `~/.dsh`，回退到标准空凭证提示。
- **历史会话**：保留既有会话记录的模型绑定，不篡改历史会话元数据。

### 2. 决策研判（`deals-session-desk`）取代开发者「轨迹」

- 仅在 `shellMode === 'standalone'` 动态挂载 `conversation.view`（`id: 'deals-session-desk'`，`order: 5`），不在共享 profile 污染研发会话；`ui-trajectory` 仅在 `tools/harness.patch.yml` 禁用，不改 `presets/deals.patch.yml` 与 bundle `cordis.patch.yml`。
- 四种聚焦模式：`本季总览`（4 KPI + 拍板优先卡 + 缺口候选 + 逾期明细）、报价核查（含真 `quote-core.ts` 沙盒试算与必谈条款）、商机体检（已发现风险卡片 + 折叠「未见异常」）、回款跟进（含 `HT-2026-047` 进度条与逾期天数）。
- 右侧/内联原件预览只读消费 `/deals-butler/evidence`；一键「填入对话并切回」经 `sessions.scope` → `conversation.input.for(actx).setDraft` → `openView('chat')` 回填。

### 3. 窄屏布局硬约束（E2E 与正式插件同守）

1. **零横向溢出**：在 `1440×960` 下同时展开左右侧栏（中栏约 `460px`）与收起右栏（宽画布）两种布局下，所有视图 `scrollWidth <= clientWidth + 1`。
2. **容器查询与自适应网格**：`.dbt-desk-root` 声明 `container-type: inline-size`；`.dbt-desk-kpi-grid`（`minmax(150px, 1fr)`）、`.dbt-desk-priority-grid`（`minmax(220px, 1fr)`）、`.dbt-desk-two-col`（`minmax(260px, 1fr)`）全部使用 `auto-fit`。
3. **标尺图例零碰撞**：`.dbt-ruler-labels-bottom` 使用 flex 换行图例行，轨道上的垂直刻度线仍保持精确百分比位置。
4. **必谈条款标签不竖排**：`display: grid; grid-template-columns: 18px minmax(0, 1fr)` 仅作用域到 `ol.dbt-must-list > li`，`div.dbt-must-list ul li` 保持行内排版。
5. **冷启动零演示泄漏**：空目录态下不出现 `江北机场`、`岚山港`、`BJ-2026-1201`、`HT-2026-047` 等任何演示标识。

## 三、对照验证清单

- 离线 HTML 底站：`node _backlog/research/v5-decision-desk-and-workbench-elevation/prototype/build.ts` + `check/e2e.ts`（0 异常、0 外链、8 张参考截图）。
- 正式插件回归：`pnpm check && pnpm notes:verify`、`pnpm probe:page --url <LIVE_URL>`、`pnpm probe:firefox-link --url <LIVE_URL>`，以及真机 headless Chrome 对首页/血缘/节奏/新会话/右栏三页签/活跃会话/决策研判总览与报价子视图的实拍目视验收。
