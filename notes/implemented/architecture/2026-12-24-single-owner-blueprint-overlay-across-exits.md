# Agent Note: 单一内核蓝图叠加与全出口同口径收口

Status: implemented

## Problem

在 [6 类生意显性化 Phase 1](2026-12-23-explicit-archetype-blueprints-phase-1.md) 落地后的独立复查中，发现虽然蓝图目录、`deals_archetypes` 与 `deals_analyze_deal` 的阈值注入已工作，但多出口之间仍存在真实口径裂口与第二套状态机：

1. `deals_analyze_deal` 在外层调用 `evaluateDealWithBlueprint()`，而 `presentation-meta.ts`、`deal-canvas-view.ts`（含 2D 敏感性矩阵）、`composite` 子包以及 `deals_quote` / 首页晨报 / `QuoteSandboxPanel` 仍直调裸 `evaluateDealEconomics()` 或仅读 `规则.json`，丢弃了 Layer 1 的 `costAdjusters`、`customClauses`、`disabledClauseIds` 与 `01-fixed-delivery` 叠加，出现同一张单在工具与画布上结论相反。
2. `declarative-eval.ts` 在 `evaluateDealEconomics()` 之外复制了一套残缺的 7 单型 verdict `if/else`：加减项后未重算 `marginBps` 指标、`trade.priceFloor` 等内置条款、SaaS 回本周期、OEM 保本起订量及 `fixed-delivery` 底线/目标价，且仍存在 3 处 verdict 洗白漏洞（`milestone-mfg` 未锁 MOQ 或低于保本量、`time-material` 免费加班封顶、`recurring-saas` 非年付）。
3. 4 条警戒线（`cashTrapAlertDays`/`discountAlertBps`/`billingAlertDays`/`scrapAlertBps`）进了目录和校验表却未接入内核，`general-fallback.defaultFundingDays` 则是无经济作用的死阈值；Layer 0 `billingAlertDays=90`、`scrapAlertBps=500` 及 7 处 `experience.json` 内置条款与内核硬编码不一致。

## Decision

彻底取消外层补丁式状态机，把叠加求值收拢到单一内核入口并把全部出口钉到同一份事实源：

1. **单一算账入口：** `evaluateDealEconomics(input, patch, overlay?)` 原生接收可选 `DealBlueprintOverlay`（`alertThresholds`、`costAdjusters`、`customClauses`、`disabledClauseIds` 与 `composite.childOverlays`），`quote-core.ts` 原生支持可选 `QuoteCostAdjusterSpec[]`（含 `solvePriceAtMarginBig` 与 `evaluateQuoteSandbox`）。删掉 `declarative-eval.ts` 中复制出来的 7 单型 post-eval verdict switch；`extractBlueprintOverlay()` 只提取非默认增量，默认无定制时返回 `undefined` 且保持 0 分差。
2. **零假阈值与默认对齐：** 导出 `KERNEL_ALERT_DEFAULTS`（`cashTrapAlertDays: 30`、`discountAlertBps: 2000`、`billingAlertDays: 60`、`scrapAlertBps: 300`），内核全数接通；Layer 0 默认值对齐内核默认，移除 `general-fallback.defaultFundingDays` 死阈值，同步对齐 `experience.json` 7 处内置条款定义与 `04-time-material/SKILL.md`。`checks/verify.ts` 永久校验键集一致、默认一致与样例条款/净利零漂移，`checks/gate-negative.ts` 增加默认警戒线漂移负控。
3. **原子有界透传 `blueprintOverlay`：** `DealCanvasMeta` 增加可选极简 `blueprintOverlay`（无定制时省略，0 字节开销）；若 `input + blueprintOverlay` 超出 8 KiB 预算，必须**原子地同时丢弃 `input` 与 `blueprintOverlay`**（降级为权威 Host 摘要），严禁裸传 `input` 让客户端重算出相反判定。`deals_analyze_deal`、`presentation-meta.ts`、`deal-canvas-view.ts`（含滑块、2D 矩阵与自定义条款文案渲染）全部传同一 `blueprintOverlay`。
4. **两条联动打通：** `evalComposite()` 把子型 `childOverlays` 递归传入各子包算子；`runQuotes()`（同时驱动 `deals_quote` 与 `buildHomeSnapshot`）、`QuoteSandboxPanel` 与 `computeSandboxPresets()` 统一读取 `01-fixed-delivery` Layer 1 叠加并在 `规则.json` 缺失时正确回显 `archetypes/01-fixed-delivery` 来源。

## Alternatives considered

**让画布彻底放弃客户端 0ms 重算，只展示 Host 算好的静态结果。** 这样会废掉决策画布的交互杠杆滑块与 2D 敏感性矩阵，牺牲核心体验；拒绝，改为在 `DealCanvasMeta` 中按需携带极简 `blueprintOverlay` 并守死 8 KiB 原子降级不变量。

**继续在 `declarative-eval.ts` 外层修补 `evaluateDealWithBlueprint()` 并将其铺到画布。** 这会把外层复制状态机带来的条款错位、次级指标漂移与 verdict 洗白复制到所有出口，制造长期双源维护负担；拒绝，改为在单一内核内原生消费叠加层。

**保留 `defaultFundingDays` 等字段并标注为“仅展示阈值”。** 在 `economics.override.json` 与配置台里保留改了不生效的假阈值会误导实施顾问并形成影子契约；拒绝，坚持零假阈值。

## Consequences

- `deals_analyze_deal`、`render`、`presentationMeta`、`DealCanvasPanel`、`dealsCanvas` 投影、`composite` 子包、`deals_quote`、首页晨报与 `QuoteSandboxPanel` 对带 Layer 1 叠加的单据达成确定性同口径（见 [cross-exit-oracle.contract.test.ts](../../../tests/tools/cross-exit-oracle.contract.test.ts) 与 [archetype-blueprints.contract.test.ts](../../../tests/engine/archetype-blueprints.contract.test.ts)）。
- 默认无定制单据仍维持 0 分差、0 条款差异、0 额外 meta 字节。
- `DealCanvasMeta` 兼容旧 checkpoint 条目（缺 `blueprintOverlay` 视作无叠加），不破坏历史会话回放。
- 仍未改动 `packages/dsh-deals-butler/presets/deals.patch.yml`、`_backlog/_archived/` 或全局 `~/.dsh`。Phase 2（`ctx.dealsArchetypes` 跨包服务与伴生 Bundle）与 Phase 3（需授权改 preset 的 `dsh-workflow-ptc`）以及真实远端 LLM 多轮会话、人工视觉签收和真实企业数据仍列为后续/未验证边界。
