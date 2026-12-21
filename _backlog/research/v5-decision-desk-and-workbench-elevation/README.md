---
status: 调研中
opened: 2026-12-21
---

# V5 决策研判与工作台精修：取代「轨迹」、补齐非首页质感与默认模型继承底站

> 状态：调研中 ｜ 问题：围绕用户 2026-12-21 实机反馈的 3 项体验缺口（独立壳未继承默认模型、非首页工作台/台账/沙盒/血缘/周报节奏粗糙、会话顶部「轨迹」对业务无价值），沉淀 V5 离线可交互 HTML 底站与正式插件跃升规范 ｜ 消费者：用户 2026-12-21 实机体验反馈与界面版本底站建设要求，决定已沉淀至 [架构 Note](../../../notes/implemented/architecture/2026-12-21-default-model-inheritance-and-workbench-elevation.md) ｜ 产出的卡：—（用户直派实施） ｜ 结论：V5 三项改动已通过单测、探针与 12 张实机截图验收，详见 [架构 Note](../../../notes/implemented/architecture/2026-12-21-default-model-inheritance-and-workbench-elevation.md)

**先打开这个（V5 单文件离线 HTML 底站）：[prototype/decision-desk-v5.html](prototype/decision-desk-v5.html)**（零外部请求、严格 CSP，直连仓库真实 `deals-workspace/生意管家` 快照、已验证原件与零依赖 `quote-core.ts` / `risks.ts` / `rules-core.ts`；支持浅/暗色、双侧栏窄中栏 vs 宽画布切换、默认继承 `Orchestrator (Neon)` vs 未配置模型态、空目录冷启动与左下账本护照浮层）。

## 界面版本脉络

| 版本 | 研究题目录 | 离线 HTML 底站 | 核心主题 |
|---|---|---|---|
| V1 | [ux-ui-v1-prototype](../../_archived/research/ux-ui-v1-prototype/README.md) | `round-one.html` | 第一版三问简报与证据抽屉 |
| V2 | [boss-first-minute](../../_archived/research/boss-first-minute/README.md) | `prototype-v2/` | 老板第一分钟与右栏试算 |
| V3 | [session-management-fusion](../../_archived/research/session-management-fusion/README.md) | `prototype/` | 新会话融合与投影胶囊 |
| V4 | [executive-shell-and-workbench-ux](../../_archived/research/executive-shell-and-workbench-ux/README.md) · [connector-data-intake-and-hybrid-ledger](../connector-data-intake-and-hybrid-ledger/README.md) | `executive-cockpit-v4.html`、`hybrid-connectors-prototype.html` | 专属外壳去噪、四区协同与连接器分层 |
| **V5** | **本目录** | [prototype/decision-desk-v5.html](prototype/decision-desk-v5.html) | **决策研判取代轨迹、非首页工作台视觉统一、窄屏容器查询与默认模型继承体验** |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-21-v5-decision-desk-and-workbench-elevation.md](2026-12-21-v5-decision-desk-and-workbench-elevation.md) | V4→V5 差异、三项核心改进规格、窄屏排版硬约束与验收对照表 | 2026-12-21 |
| [prototype/decision-desk-v5.html](prototype/decision-desk-v5.html) | V5 单文件离线可交互 HTML 底站（严禁覆盖 V4） | 2026-12-21 |
| [prototype/README.md](prototype/README.md) | 底站使用说明、3 分钟走查路线、重建与 E2E 命令、截图索引 | 2026-12-21 |
| [prototype/extract-snapshot.ts](prototype/extract-snapshot.ts) · [prototype/generated-data.ts](prototype/generated-data.ts) | 调用真实引擎提取演示快照、已验证原件与规则口径 | 2026-12-21 |
| [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | V5 样式体系（含 `container-type: inline-size` 与流式标尺图例）、交互逻辑与严格 CSP 构建器 | 2026-12-21 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | headless Chrome CDP 端到端断言（窄/宽双模式零溢出、标尺零重叠、必谈条款不竖排、冷启动零泄漏）与 8 张参考截图 | 2026-12-21 |
