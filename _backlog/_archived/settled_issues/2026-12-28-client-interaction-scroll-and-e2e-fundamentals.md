---
status: 已结
opened: 2026-12-28
---

# 客户端契约底座、基础交互修复、L2 静态/真 DSH 门禁与浏览器物理不变量引擎

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [2026-12-28-client-contract-primitives-and-browser-invariants.md](../../../notes/implemented/architecture/2026-12-28-client-contract-primitives-and-browser-invariants.md)

**授权：** 用户 2026-12-28 明确授权推进阶段 1–4 全量 L1/L2/L3 治理方案（含修改门禁合同：新增 `checks/rules/client-contracts.ts` 与 `checks/gate-negative.ts` 变异、扩展 `probes/dsh/dsh-contract-smoke.ts` 校验真 DSH 令牌与槽位、以及将 `probes/browser/interaction-invariants.ts` 在连续 3 次真跑全绿后纳入 `pnpm check:runtime`）。严格不改动 `packages/dsh-deals-butler/presets/*.patch.yml`、不新增外部运行时 npm 包、不触碰 `~/.dsh` 或任何共享/全局 profile、不新增仓库顶层目录、不执行 `git commit` / `git push`。

**问题与期望结果：** 实测截图暴露的「中栏/右栏滚不动、输入框消失、按钮点不动」背后存在 5 个结构性断层：① 影子客户端契约与暗色主题四层假绿闭环（DSH `0.3.0-rc.4` 真实暗色为 `body[data-ds-dark-theme]` 且全部 240 个 `--dsw-*` 定义在 `body`，而 `:root` 冻结浅色 + 死规则 `[data-theme="dark"]` + 单测锁死正则 + E2E 假注入导致 4 面低对比，行动卡按钮跌至 `1.04:1`）；② `src/client/` 缺少 L1 单一 owner 原语，重复出现滚动阻断、非 portal 裁切、活跃会话刷新被踢回首页、`shared` 模式 5 面劫持、`/sandbox` 选后不消 token、剪贴板拒绝并谎报「已复制」、`SmartRouterModal` 丢弃 `rp.prompt`、`ArchetypeHubView` 16+ 处类名失配与死按钮；③ L2 门禁「后端强、前端盲」（14 条 vs 1 条）；④ 测试架构 3.0 缺第 5 根支柱（215 次合成 `.click()` vs 0 次真 CDP 点击/滚轮/滚动断言，0% 右栏交互覆盖）；⑤ 短对话夹具与视口维度失真（漏测 `1346×779` 与垂直溢出）。期望通过 L1（6 个单一 owner 原语）/ L2（7 条静态契约 + 真 DSH 令牌与槽位冒烟）/ L3（浏览器物理不变量引擎）一次做对并防复发。

**当前情况：** 全部 4 个阶段及独立只读对抗审查二轮 `PASS` 均已收口并随支撑研究同变更归档；详见下方 `## 落地记录` 与 `## 反例走查`。

**未决问题：** 无。

**下一步：** 无（已结归档；未验证的在线双厂商 `behavior-eval`、真实生产数据与真人视觉走查维持诚实边界）。

## 研究依据

| 入口 | 内容与作用 |
|---|---|
| [research/client-interaction-scroll-and-e2e-fundamentals/README.md](../research/client-interaction-scroll-and-e2e-fundamentals/README.md) | 归档研究题名页、导读与调研边界 |
| [2026-12-28-dsh-slot-and-service-contract-audit.md](../research/client-interaction-scroll-and-e2e-fundamentals/2026-12-28-dsh-slot-and-service-contract-audit.md) | 36 处 slot、刷新/`shared` 五面劫持、25 项服务调用、14 类吞错 `catch` 与暗色四层假绿闭环 |
| [2026-12-28-client-scroll-controls-and-corner-cases-audit.md](../research/client-interaction-scroll-and-e2e-fundamentals/2026-12-28-client-scroll-controls-and-corner-cases-audit.md) | 7 轮无头 Chrome 实测基线与 47 项 CSS/交互缺陷全账 |
| [2026-12-28-e2e-blind-spots-and-remediation-blueprint.md](../research/client-interaction-scroll-and-e2e-fundamentals/2026-12-28-e2e-blind-spots-and-remediation-blueprint.md) | 5 个结构性根因与 L1/L2/L3 长远治理蓝图 |

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [测试与性能架构 3.0 Note](../../../notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md)：本卡补齐浏览器层第 5 根支柱（恒定代码量的物理不变量巡检器），沿用零 repro 目录、零 `sleep()`、通用不变量与不引入重型外部依赖的原则。
  - [轻盈 E2E 采纳卡](2026-12-25-lightweight-e2e-adoption.md)：已由新 [架构 Note](../../../notes/implemented/architecture/2026-12-28-client-contract-primitives-and-browser-invariants.md) 正式取代其中「`source: e2e <5%` 即停止加 E2E」的幸存者偏差停止线；保留「算账/文本/状态机下沉 `tests/`」「不把主观审美塞进 CI」的纪律。
  - [V9 架构 Note](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 与 [V8.2 Note](../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)：保持单锚点导航、单层抽屉、`决策研判` 自动收起右栏与零改 `presets/deals.patch.yml` 边界。
  - [授权边界 Note](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：所有探针均使用隔离 `os.tmpdir()` `DSH_HOME`，不触碰 `~/.dsh` 或全局/共享 profile。

## 方案与取舍

1. **阶段 1 · L1 底座与 DSH 宿主契约归位：** 清理 `client-types.ts` 虚构 API，新建唯一宿主网关 `dsh-bridge.ts`；将 `CSS` 与 `SHELL_CSS` 合并为单一样式表，全部 `--dbt-*` 移到 `body`，`[data-theme="dark"]` 全换为 `body[data-ds-dark-theme]`，新增 `--dbt-brand-text`/`--dbt-danger-text`/`--dbt-warn-text` 单源高对比令牌；落地 4 套槽位布局壳；`standalone` 动态隔离消除 `shared` 五面劫持，`dsh.deals.lastMainView` 持久化消除活跃会话刷新被踢回首页；5 处跨槽位订阅切换为 `useSyncExternalStore`。
2. **阶段 2 · L1 交互原语与全量控件/状态收口：** 新建 `interaction-primitives.ts`（真 `await` `copyTextWithFeedback`、非破坏性带反馈 `insertDraftWithFeedback`、走 `useDocumentPortal()` 且带 `rAF` + `ResizeObserver` 重测的 `<PortalPopover>`、`isImeEnter`、`useInstanceId`、`createRightbarNavigationHelper`、`<RightbarScrollPane>`）；加固 `dialog-focus-trap.ts`；`SmartRouterModal` 改用 `pendingSeedDraftIds` + `cancelPendingSeedPrompt`；修复 `deal-command-ui.ts` 单次注入、`evidence-workbench.ts` `reloadTick`、`customization-view.ts` 与 `cockpit-dock.ts`。
3. **阶段 3 · L2 静态与真 DSH 客户端契约门禁：** 新建 `checks/rules/client-contracts.ts`（7 条 AST 规则，全客户端 CSS 嵌套检测、词法作用域栈、按分支 IME 守卫、完整 standalone 槽位守卫）接入 `checks/verify.ts`、`checks/gate-negative.ts`（+8 变异）与 `RULE-ENFORCER-MAP.md` 同步门；扩展 `probes/dsh/dsh-contract-smoke.ts` 用 TS AST 校验安装版 `design-platform.css` 240 `--dsw-*`、`SlotMap` 138 槽位及 `ISidebarRight` 6 成员。
4. **阶段 4 · L3 第 5 支柱浏览器物理不变量引擎：** 修复 `probes/e2e/session.ts`（删假 `data-theme` 注入、`color(srgb)` 解析、遵守 `position: fixed` 的 `assertNotClipped`、真 CDP `realClick`/`wheelScroll`/`assertInViewport`），扩展 `seeder.ts` `mode=long_thread&turns=12`（末轮附行动卡），在 `oracles.ts` 沉淀 5 个纯函数物理 oracle，落地 `probes/browser/interaction-invariants.ts`（22 项检查，连续 3 次真跑全绿 `49.4s / 38.1s / 35.1s`）并纳入 `pnpm check:runtime`；强化 `v2-page-e2e.ts` `shared` 5 面零劫持与 `FAVICON_URL` 对比。

**放弃的方案：** 逐条修补 50+ 散落症状；在 `决策研判` 中隐藏底部输入区而非挂 `data-conversation-composer-overlay=""`；引入 Playwright/Puppeteer 新依赖。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | L2 `checks/rules/client-contracts.ts`（7 规则 + 8 条 `gate-negative`）+ TS AST 版 `probes/dsh/dsh-contract-smoke.ts` 直接对照安装版 DSH `design-platform.css`、`SlotMap` 与 `ISidebarRight` |
| 状态 | `pendingSeedDraftIds` + `cancelPendingSeedPrompt` 保证失败不丢草稿；`Home` 初始加载读已 settled 快照；`useSyncExternalStore` 杜绝 `lanes: 32` 停滞；切换会话/锚点重置瞬态 UI 状态 |
| 边界 | 4 视口（`1346×779`/`1440×900`/`1024×700`/`390×844`）、12 轮长对话垂直溢出（末轮行动卡）、冷启动空态、全部 5 个右栏子表面、中文 IME、剪贴板拒绝 |
| 多出口 | 合并 `CSS`/`SHELL_CSS` 单一样式表挂 `body`；`dsh-bridge.ts` 与 `interaction-primitives.ts` 成为宿主服务、复制、草稿写入、Portal 浮层与右栏导航单一 owner |
| 信任边界 | 严守零改 `presets/*.patch.yml`、零碰 `~/.dsh`、零新增外部运行时 npm 包、零新增顶层目录、`shared` 模式 5 面零劫持 |
| 漂移 | 同步 `RULE-ENFORCER-MAP.md`、`E2E-ASSET-MAP.md`（`\n` 行数硬校验）、`VERIFICATION.md`、`src/client/AGENTS.md`、`checks/README.md`、`probes/README.md`、`ROADMAP.md` 与 `current-verification.json` |

## 真实面

- **确定性 L2 真实安装契约：** `probes/dsh/dsh-contract-smoke.ts`（TS AST）对照安装版 `@deepseek-ai/dsh` `0.3.0-rc.4` 的 `design-platform.css`（240 令牌）、`SlotMap`（138 槽位）与 `ISidebarRight`（6 成员）。
- **真实隔离浏览器物理不变量：** `probes/browser/interaction-invariants.ts`（3 连绿 `49.4s / 38.1s / 35.1s` 准入 `pnpm check:runtime`）+ `probes/browser/v2-page-e2e.ts` + `probes/browser/page-smoke.ts` + `probes/browser/page-states.ts` + `probes/dsh/harness-smoke.ts` + `probes/dsh/dist-smoke.ts`。
- **仍未验证面（诚实边界）：** 真实在线双厂商模型 `behavior-eval`（无 API 凭据）、真实企业生产经营数据、真人最终视觉审美与可用性走查。

## 验收标准

1. **AC-1 · L1 宿主网关、统一主题与槽位壳归位**：`dsh-bridge.ts` 对齐真 DSH `0.3.0-rc.4`，`shared` 零 5 面劫持，`standalone` 活跃会话刷新不踢回首页；统一样式表、`--dbt-*` 移至 `body`、零 `[data-theme="dark"]`、零幽灵 `--dsw-*`；4 套槽位壳与 `sidebar.panellist` 非空图标正常。
2. **AC-2 · L1 交互原语与全量控件/状态/零死按钮收口**：`interaction-primitives.ts` 落地并接线（真 `await` 剪贴板、非破坏草稿写入、`SmartRouterModal` 保留 `rp.prompt` 与 `autoParkedDraftId`、Portal 浮层 `rAF`+`ResizeObserver`、`isImeEnter`、`dialog-focus-trap` 加固）；零死按钮、双语对齐。
3. **AC-3 · L2 客户端契约门禁与真 DSH 令牌/槽位冒烟**：`checks/rules/client-contracts.ts` 7 条规则接入 `checks/verify.ts`、`checks/gate-negative.ts`（+8 变异）与 `RULE-ENFORCER-MAP.md` 同步门；`probes/dsh/dsh-contract-smoke.ts`（TS AST）校验 `--dsw-*`、`SlotMap` 与 `ISidebarRight`。
4. **AC-4 · L3 第 5 支柱浏览器物理不变量引擎**：拆除 `session.ts` 假 `data-theme` 注入与 `hitTest` clamp，新增 CDP 原语与 `mode=long_thread&turns=12` 夹具；`probes/browser/interaction-invariants.ts` 在 4 视口 × 真亮暗双主题 × 9 类表面（含 5 个右栏子表面）验证 7 条物理不变量，连续 3 次真跑全绿（`49.4s / 38.1s / 35.1s`）并接入 `pnpm check:runtime`；`v2-page-e2e.ts` 强化 `shared` 零劫持与 `FAVICON_URL`。
5. **AC-5 · 边界红线零违背**：`presets/*.patch.yml` 零改动，零外部运行时 npm 包，零 `~/.dsh`/共享 profile 写入，零新增顶层目录，零 `/Users/` 私有路径，零 `git commit`/`git push`。
6. **AC-6 · 独立非实现者对抗审查通过**：二轮只读审查 `PASS (0 P0 / 0 P1 / 0 P2)`。
7. **AC-7 · 文档、Note、指纹与归档闭环**：架构 Note（含取代 2026-12-25 `<5%` 停止线）、`E2E-ASSET-MAP.md`、`VERIFICATION.md`、`src/client/AGENTS.md`、`checks/README.md`、`probes/README.md`、`ROADMAP.md` 同步；本卡与支撑研究同变更归档；`pnpm check:full` 退出码 `0`。

## 落地记录

- **开工日期：** 2026-12-28
- **红/绿证据：**
  - 红：初始 `tests/checks/client-contracts.contract.test.ts` 缺 `checks/rules/client-contracts.ts`（`ERR_MODULE_NOT_FOUND`）；`tests/probes/interaction-invariants.unit.test.ts` 缺 5 个纯 oracle 与 `{ requireChecked, requireOverflow }`（exit 1）；审查回补 4 组客户端单测（`deal-command-ui` 双注入 `2 !== 1`、`styles.ts` 重复暗色选择器与 76% 警告色、`SmartRouterModal` 误删草稿、`PortalPopover` 缺 `rAF` 重测）全部先红后绿；实机浏览器捕获 7 个真缺陷（`Home` 加载竞态、`DealBriefDrawer` 二次 Esc 失焦、`lanes: 32` 订阅停滞、`guide` 缺 `select` 抛错、`DealsComposerDock` React #300、`deal-command-ui` 双注入、`replaceGuideTab` React #321）逐一修复至真绿。
  - 绿：`node --test tests/client/{controls-and-state-sync,interaction-primitives,dsh-bridge,w4-client-contract-hardening,executive-cockpit-seams,modal-stack-and-lifecycle}.client.test.ts` → 32/32；`tests/checks/{client-contracts,docs-and-links-sync}.contract.test.ts` → 6/6；`node checks/rules/client-contracts.ts` → `ok — 7 rule(s), 115 file(s)`；`pnpm probe:dsh-contract` → ok（`21/240 --dsw-*`、`27/138 SlotMap`、`6 ISidebarRight`）；`node probes/browser/interaction-invariants.ts` 连续 3 次真跑全绿 **`49.4s / 38.1s / 35.1s`**（22/22 表面）；`page-smoke.ts` ok；`v2-page-e2e.ts` 4 套件 ok；`pnpm check:full` 退出码 `0`。
审查：通过 — 独立只读子代理 `c1108f2e-b846-4452-95f5-fad21c47eea8` 首轮 `CHANGES_REQUESTED (0 P0 / 4 P1 / 8 P2 / 8 Nit)` 全部修复并补单测，二轮复审 **`PASS (0 P0 / 0 P1 / 0 P2, 3 non-blocking Nits)`**。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/dsh-bridge.ts",
    "packages/dsh-deals-butler/src/client/interaction-primitives.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/deal-command-ui.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "checks/rules/client-contracts.ts",
    "checks/verify.ts",
    "checks/rules/docs-and-links.ts",
    "checks/gate-negative.ts",
    "probes/dsh/dsh-contract-smoke.ts",
    "probes/e2e/oracles.ts",
    "probes/e2e/session.ts",
    "probes/e2e/seeder.ts",
    "probes/browser/interaction-invariants.ts",
    "probes/browser/v2-page-e2e.ts",
    "package.json",
    "tests/helpers/client-hooks.ts",
    "tests/client/controls-and-state-sync.client.test.ts",
    "tests/client/interaction-primitives.client.test.ts",
    "tests/client/dsh-bridge.client.test.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts",
    "tests/checks/client-contracts.contract.test.ts",
    "tests/probes/interaction-invariants.unit.test.ts",
    "notes/implemented/architecture/2026-12-28-client-contract-primitives-and-browser-invariants.md",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/E2E-ASSET-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md"
  ],
  "criteria": [
    { "criterion": "AC-1 L1 宿主网关、统一主题与槽位壳归位", "result": "pass", "evidence": "dsh-bridge.ts + styles.ts + useSyncExternalStore; dsh-bridge.client.test.ts 5/5 + shared/reload real Chrome checks" },
    { "criterion": "AC-2 L1 交互原语与全量控件/状态/零死按钮收口", "result": "pass", "evidence": "interaction-primitives.ts + SmartRouterModal + deal-command-ui + controls-and-state-sync/interaction-primitives tests 32/32" },
    { "criterion": "AC-3 L2 客户端契约门禁与真 DSH 令牌/槽位冒烟", "result": "pass", "evidence": "checks/rules/client-contracts.ts ok (7 rules, 115 files) + gate-negative + AST dsh-contract-smoke.ts ok" },
    { "criterion": "AC-4 L3 第 5 支柱浏览器物理不变量引擎", "result": "pass", "evidence": "node probes/browser/interaction-invariants.ts 3 consecutive green runs (49.4s / 38.1s / 35.1s), page-smoke ok, v2-page-e2e ok, registered in check:runtime" },
    { "criterion": "AC-5 边界红线零违背", "result": "pass", "evidence": "git diff -- packages/dsh-deals-butler/presets/ empty; 0 new runtime deps; 0 ~/.dsh writes; 0 new root dirs; 0 private paths; no commit/push" },
    { "criterion": "AC-6 独立非实现者对抗审查通过", "result": "pass", "evidence": "c1108f2e-b846-4452-95f5-fad21c47eea8 Round 1 0/4/8/8 fixed -> Round 2 PASS (0 P0 / 0 P1 / 0 P2)" },
    { "criterion": "AC-7 文档、Note、指纹与归档闭环", "result": "pass", "evidence": "Agent Note + RULE-ENFORCER-MAP + E2E-ASSET-MAP + VERIFICATION + ROADMAP + same-change archive + pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "node checks/rules/client-contracts.ts", "exit": 0 },
    { "command": "pnpm probe:dsh-contract", "exit": 0 },
    { "command": "node probes/browser/interaction-invariants.ts", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实双厂商在线模型 behavior-eval pass^3（无 API 凭据，behavior-eval-current.json 保持 unverified）",
    "真实企业生产经营数据长期使用验证",
    "真人最终视觉审美与可用性签收"
  ]
}
```

## 反例走查

- **日期 / 执行者：** 2026-12-28 · 独立只读子代理 `c1108f2e-b846-4452-95f5-fad21c47eea8`（两轮审查）。
- **命令 / 试过的输入与状态：** 逐文件核查 `git status`、`git diff`、新增模块与安装版 DSH `0.3.0-rc.4` 源码（`dsh-client-ui-commands/src/client/service.ts`、`design-platform.css`、`SlotMap`、`ISidebarRight`、`GuideBody.tsx`、`sidebar-right/service.ts`、`input-trigger/controller.ts`）；复算 WCAG 对比度与 `client-contracts.ts` AST 逃逸面。
- **结果：** 首轮 `CHANGES_REQUESTED (0 P0 / 4 P1 / 8 P2 / 8 Nit)`；修复后二轮 **`PASS (0 P0 / 0 P1 / 0 P2, 3 non-blocking Nits)`**。
- **发现：** `deal-command-ui.ts` 异步双注入崩溃、`styles.ts` 重复暗色选择器及 unscoped 2.15:1 警告色与 76% `--dbt-warn-text`、`interaction-invariants.ts` 静默跳过/缺 390px 首页与右栏 3 子表面、`client-contracts.ts` 4 类 AST 绕过、`dsh-contract-smoke.ts` 正则缺陷、`SmartRouterModal` 误删 `autoParkedDraftId`、`PortalPopover` 缺 `rAF` 重测（全部已修）。
- **未覆盖：** 审查子代理未自行执行构建与浏览器探针（已由主流程实跑 `task-553` / `task-571` / `task-682` / `task-686` 及最终 `pnpm check:full` 覆盖）。

## 关闭条件

- AC-1 至 AC-7 全部 `pass`；
- 独立对抗审查 `PASS` 且所有 P0/P1/P2 已修；
- Agent Note 落地且 `去向` 换为 live Markdown link；
- `pnpm check:full` 退出码 `0` 且 `current-verification.json` 指纹一致；
- 本卡与支撑研究题同变更归档至 `_backlog/_archived/` 并更新全部索引与 `ROADMAP.md`。
