# 6 类生意显性化 × 文件系统知识地图 × Fresh Agent 体验 (AX) 离线原型

本目录是 [6 类生意显性化、公司级定制与工作流挂载](../2026-12-23-explicit-archetype-customization-and-workflows.md) 研究题对应的**单文件离线可交互 HTML 原型**（零外部依赖、零网络请求、严格 CSP `default-src 'none'`），直接编译仓库 `packages/dsh-deals-butler/src/engine/` 下的 5 个真实零依赖 BigInt 引擎模块，用来核验三个核心问题：

1. **目录组织对不对**：把每类生意的「身份边界 / 算式与默认红线 / 条款 AST 与澄清卡 / S1–S5 挂点 / 单型心法 `SKILL.md` / 基准样例 `examples/` / 专属工作流 `workflows/`」平铺在**三棵物理同构目录树**（Layer 0 框架只读 / Layer 1 纯数据白名单 / Layer 2 伴生 Bundle 同构镜像）里，是否彻底告别过程式埋点。
2. **显性化做得对不对**：公司定制是否只需在同构镜像目录里覆写 1–3 个 `*.override.json`（或 Layer 2 伴生 Bundle），而不必翻改 6 份主仓 TS 源码。
3. **对一个 Fresh Agent 是否一眼明白（AX）**：0 背景新会话进来，能否 `ls archetypes/` 读 `MAP.md` → 进目标单型目录 **2 跳直达**，并作为「算单研判 / 实施定制 / 流程挂载」3 类角色获得清晰的实时上下文与守恒校验。

> 直达体验：[explicit-archetypes-ax.html](explicit-archetypes-ax.html)（直接用浏览器打开即可，无需起服务）

## 3 分钟体验路径

1. **Tab 1 · 6 类全景**：在右上角切换「框架默认 → A 公司 · 医疗贸易 → B 公司 · 工业 SaaS」，观察三棵同构目录树摘要与 6+1 卡片的红线、实时 BigInt 净利与 5 阶段轨道变化；点任一卡片的 `看目录` 可直达对应文件。
2. **Tab 2 · 文件系统知识地图**：
   - 在 4 个物理根目录间切换：`Layer 0 · 框架 archetypes/`（含 `MAP.md`、`registry.json`、`stages.json`、`_shared/` 与 7 个自完备单型目录）、`Layer 1 · 定制叠加/*.override.json`（严守硬约束 9，仅认纯数据白名单，硬拒 `.md`/`.js`/`.ts`）、`Layer 2 · 公司伴生 Bundle`（与 Layer 0 同构镜像，允许 `SKILL.override.md` 与公司新增 `workflows/`）、`工作区物理边界对照`（不可信证据区 `原始资料/` 隔离）。
   - 点击左侧任意文件即可查看实时 JSON / Markdown / PTC 正文与「为什么放在文件系统里，而不是藏在代码里」说明；**你在 Tab 3 新增/修改的任何红线、加减项或工作流都会实时同步到这里！**
3. **Tab 3 · 单型解剖与挂载**：
   - 在 `① 怎么算` 里拖动红线滑块、开关或新增闭集加减项 `costAdjusters`（如 2.5% 渠道费、¥15,000 冷链预备金），右侧经真实 `finalizeDealEvaluation()` 实时重算守恒。
   - 在 `② 经验与红线` 里启停或新增声明式条款 `clauseRules[]`，查看 AST 与缺数澄清卡。
   - 在 `③ 5 阶段 Workflow 挂载槽` 里点击 `+ 挂载到此槽` 或 `契约`/`卸载`（如给 `composite` 挂入 `关键未知项澄清门禁`）。
   - 在 `④ 单一事实源导出` 一键复制 Layer 1 同构覆写文件集（`economics.override.json` / `experience.override.json` / `workflows.override.json`）或 Layer 2 伴生 Bundle + `cordis.patch.yml` 骨架，或一键跳回 Tab 2 查看目录树。
4. **Tab 4 · Fresh Agent X 光 (AX)**：切换 3 类角色（算单 / 实施定制 / 流程挂载），检查 Tab 3 的改动是否实时编译进 `T=1` `<skill_content>`、2 跳目录清单与工作流契约。
5. **Tab 5 · DSH 原生映射 & 排雷**：切换深浅色主题，点击任意原生插件卡片查看一手源码实据（含 `dsh-skill` 的 `ScopedLayers` 与运行期 `opaque` 内联避撞、`dsh-workflow-ptc` 的 `startChild()` 只读继承），并核阅 **7 大实码落地暗坑 · 闭环拆弹清单** 与 3 个否决反模式。

## 文件清单

| 文件 | 作用 |
|---|---|
| `explicit-archetypes-ax.html` | 构建产物：单文件离线可交互 HTML 底站（严格 CSP、零外链，由 `build.ts` 生成） |
| `blueprint-model.ts` | 6+1 显性蓝图、5 阶段与 9 条内置工作流库、3 套公司配置、4 根同构目录树编译器 `buildFilesystemTree()`、覆写文件生成器 `buildArchetypeOverrideFiles()`、真实 BigInt 定制评估器、3 角色 Fresh Agent 编译器、DSH 能力映射与 **7 大实码排雷卡 `LANDING_PITFALL_FIXES`** |
| `styles.ts` | 浅色（默认）/ 暗色 CSS 变量主题、文件系统树与检查器布局、`1440px`/`1024px` 响应式样式 |
| `app.ts` | 零依赖 DOM 渲染与事件委托交互逻辑（5 大页签，全部动态/文件内容均经 HTML 转义） |
| `build.ts` | 通过 `typescript` `transpileModule` 编译 5 个真实引擎模块 + 原型模块为单文件 HTML |
| `check/e2e.ts` | 无头 Chrome CDP E2E 断言脚本（0 JS 异常、0 外链请求、`1440px`/`1024px` 无横向溢出、3×7 公司-单型矩阵、4 物理根 + Tab 3→Layer 1 活数据同步、复合单 7 条款保留与 7 张截图） |

## 截图索引

| 截图 | 验证内容 |
|---|---|
| [screenshots/01-archetype-map-overview.png](screenshots/01-archetype-map-overview.png) | Tab 1 全景图：5 页签顶栏、三棵同构目录树 → 4 大投影面 + 6+1 卡片（含 `看目录` 入口） |
| [screenshots/02-filesystem-knowledge-map-layer0.png](screenshots/02-filesystem-knowledge-map-layer0.png) | Tab 2 文件系统知识地图（Layer 0）：`packages/dsh-deals-butler/archetypes/` 树与 `02-trade-epc/economics.json` 实时检查 |
| [screenshots/03-filesystem-knowledge-map-company-bundle.png](screenshots/03-filesystem-knowledge-map-company-bundle.png) | Tab 2 文件系统知识地图（Layer 2）：`@company/dsh-deals-med-trade-corp/` 同构镜像与 `02-trade-epc/economics.override.json` |
| [screenshots/04-workbench-med-trade-diff.png](screenshots/04-workbench-med-trade-diff.png) | Tab 3 解剖台：A 公司医疗贸易叠加 2.5% 渠道费 + ¥15,000 冷链预备金，净利实时 `59.63 万 → 31.58 万` |
| [screenshots/05-workflow-attach-composite.png](screenshots/05-workflow-attach-composite.png) | Tab 3 工作流挂载槽：`composite` 在 S1 新挂 `关键未知项澄清门禁`，计数 `3 → 4` 且保留全部 7 条引擎子包条款 |
| [screenshots/06-fresh-agent-xray-runtime.png](screenshots/06-fresh-agent-xray-runtime.png) | Tab 4 X 光（算单角色）：实时编译 `渠道服务费` 与 `原厂返点函与资质三件套预审` 至 `T=1` `<skill_content>` |
| [screenshots/07-dsh-native-architecture-dark.png](screenshots/07-dsh-native-architecture-dark.png) | Tab 5 DSH 映射 & 排雷（暗色主题）：`dsh-workflow-ptc` 一手实码详情、7 大实码落地暗坑闭环拆弹卡与 3 个否决反模式 |

## 复现命令

```bash
node _backlog/_archived/research/explicit-archetype-customization-and-workflows/prototype/build.ts
node _backlog/_archived/research/explicit-archetype-customization-and-workflows/prototype/check/e2e.ts
```

## 真实引擎 vs 模拟层边界

- **直连真实仓库代码**：`risks.ts`、`quote-core.ts`、`rules-core.ts`、`deal-finance-core.ts`、`deal-economics-core.ts`（含真实 `evaluateDealEconomics()` 与 `finalizeDealEvaluation()` 4/4 会计守恒校验）。样本单复用 `tests/engine/deal-economics.contract.test.ts` 的 7 笔基准单（其中 `BJ-2026-1201` 对应 `deals-workspace/生意管家/报价/报价单.csv`）。
- **原型模拟/设计层**：`archetypes/` 物理目录树（`buildFilesystemTree()`）、`costAdjusters`、`clauseRules[]`、`WORKFLOW_CATALOG`、`compileFreshAgentView()` 与 Layer 1/Layer 2 导出器均为架构评审期原型投影，尚未在仓库新建 `packages/dsh-deals-butler/archetypes/` 目录；`deals-tools` 可选接入 `ctx.skills.registerProvider` 的零污染隔离、Layer 1 热改刷新与 `dsh-workflow-ptc` 子代理只读继承的真机运行行为需在后续立卡落地时用 `pnpm probe:harness` 实测。
- **零侵入保证**：构建与 E2E 全程不修改 `packages/`、`presets/*.patch.yml`、`docs/`、`notes/`、`tests/`、`checks/`、`tools/` 或任何 DSH profile。
