---
status: 已结
opened: 2026-12-24
---

# 单一内核蓝图叠加与全出口同口径收口（零假阈值与 8 KiB 原子降级）

> 立卡：2026-12-24 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Agent Note](../../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)（交付并与归档同变更落盘）

**问题与期望结果：** [6 类生意显性化 Phase 1](2026-12-23-explicit-archetype-blueprints-phase-1.md) 落地后，独立复查发现多出口之间仍存在真实口径裂口与第二套状态机：`deals_analyze_deal` 走外层 `evaluateDealWithBlueprint()`，而 `presentation-meta.ts`、`deal-canvas-view.ts`（含 2D 敏感性矩阵）、`composite` 子包及 `deals_quote` / 首页晨报 / `QuoteSandboxPanel` 仍直调裸引擎或仅读 `规则.json`，导致同一张带 Layer 1 定制的单据在工具与画布上结论相反；4 条警戒线未接通内核、`general-fallback.defaultFundingDays` 为死阈值；`experience.json` 7 处内置条款定义与内核硬编码漂移。期望将叠加求值收敛为单一内核入口、打通全部出口并补齐永久门禁与独立对抗审计，全程**零改 `presets/deals.patch.yml`**。

**当前情况：** 代码、永久门禁、文档、Agent Note 与独立只读对抗审计（`Adversarial Overlay Auditor` 检出 `0 P0 / 5 P1 / 4 P2`，全部先红后绿修复）已完成并归档；下一步 DSH 原生能力深化（`ctx.provide('dealsArchetypes')` + 伴生 Bundle、`/deal` 命令弹窗、`dsh-action-cards` 点选确认卡与 L4 显性化对比）已另立 [Phase 2 待落地卡](../../issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [6 类生意显性化 Phase 1 Note](../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)：保持 `archetypes/` 为唯一 Layer 0 知识地图、严守硬约束 9（`定制叠加/` 仅允许 `*.override.json` 纯数据）。
  - [单一内核蓝图叠加 Note](../../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)：拒绝“画布放弃 0ms 重算”和“在外层继续修补复制版 verdict switch”及“保留假阈值”。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：全部加减项、回本周期、保本量与底线价均以纯 BigInt 计算并强过守恒校验。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../../AGENTS.md#操作权限矩阵)——未改动 `presets/deals.patch.yml`、既有归档卡或全局 `~/.dsh`，未执行 `git commit`/`push`。

## 方案与取舍

1. **单一算账入口**：`evaluateDealEconomics(input, patch, overlay?)` 与 `quote-core.ts` 原生支持可选叠加层（`alertThresholds`、`costAdjusters`、`customClauses`、`disabledClauseIds` 与 `composite.childOverlays`），导出并复用 `applyQuoteOverlayClauses()` 与 `KERNEL_ALERT_DEFAULTS`，删掉 `declarative-eval.ts` 中复制的 7 单型 post-eval verdict switch。
2. **全出口同口径 + 8 KiB 原子降级**：`DealCanvasMeta` 按需携带极简 `blueprintOverlay`（无定制时 0 字节，兼容旧 checkpoint 回放）；超 8 KiB 原子同时丢弃 `input` 与 `blueprintOverlay`。统一 `deals_analyze_deal`、`render`、`presentationMeta`、`DealCanvasPanel`（含 2D 矩阵与自定义/覆写条款中英文文案）、`composite.subPackages[]`、`deals_quote`、首页晨报、`QuoteSandboxPanel`（含成本构成条守恒）与 `computeSandboxPresets`。
3. **零假阈值与永久守卫**：接通 `cashTrapAlertDays=30`、`discountAlertBps=2000`、`billingAlertDays=60`、`scrapAlertBps=300`；移除死阈值 `general-fallback.defaultFundingDays`；对齐 `experience.json` 7 处内置条款、`04-time-material/SKILL.md` 与 `05-milestone-mfg/experience.json`；`checks/verify.ts` 校验阈值键集/默认值/样例条款零漂移，`checks/gate-negative.ts` 新增 `billingAlertDays=90` 漂移负控。
4. **独立只读审计二次加固（5 P1 + 4 P2）**：补齐 `QuoteSandboxPanel`/`computeSandboxPresets`/`evalFixedDelivery.sandbox` 自定义与停用条款一致、`computeCostBreakdownBars` 成本/返还守恒、`milestone-mfg` credit 固定点与单位亏损保本量守卫、`trade-epc.retentionExtraDays` 上限对齐 `730`、`isDealCanvasMeta` 深度校验与内核加减项边界防护、`rulesSource` 单型归属与 `warning` 提级、`formatClauseLocalized`/`formatDealClauseZh` `customOverride` 渲染、`composite` 负直接成本基数钳位与加减项后交叉补贴判断，以及 `solvePriceAtMarginBig` 循环零分配提速。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 通过：`checks/verify.ts` 永久校验 `economics.json` 阈值键集 === `ARCHETYPE_THRESHOLD_LIMITS`、默认值 === `KERNEL_ALERT_DEFAULTS`/`DEFAULT_RULES.quote` 与 `examples/*.json` 条款/净利零漂移；`DATA-CONTRACT.md`、`ARCHITECTURE.md`、`CONTRACT-TEST-MAP.md` 与指纹已同步 |
| 状态 | 通过：单一内核原生消费 `overlay`；`evalFixedDelivery.sandbox`、`QuoteSandboxPanel`、`computeSandboxPresets` 与 `evalMilestoneMfg` 固定点/保本量状态完全自洽；`rulesSource` 按单型隔离且保留 `warning` 提级 |
| 边界 | 通过：`trade-epc.retentionExtraDays` 对齐 `[0, 730]`；`isDealCanvasMeta` 深度校验 `blueprintOverlay` 元素与谓词（深度上限 8）；内核强拦负数/超界 `rateBps`/`fixedCents`；超 8 KiB 原子同步丢弃 `input` 与 `blueprintOverlay`；`composite` `directCost` 基数钳位 `>= 0n` |
| 多出口 | 通过：`DEAL-EPC-204` 翻判例（`有条件接` / `59,627,350` 分 → `不能接` / `33,078,677` 分）与 `BJ-2026-1201` 无 `规则.json` 例（`8.86%` / `¥9,135,165.65` → `5.86%` / `¥10,845,747.60`）在工具、渲染、`presentationMeta`、`DealCanvasPanel`、`dealsCanvas` 回放、`deals_quote`、首页晨报、`QuoteSandboxPanel`（含成本条）与预设间 0 分差一致 |
| 信任边界 | 通过：无 `node:*` 或外部依赖混入浏览器安全引擎/客户端；`presets/deals.patch.yml` 与 `~/.dsh` 零改动；`Object.hasOwn` 防原型键污染；Layer 1 维持纯数据白名单与符号链接拦截 |
| 漂移 | 通过：`checks/gate-negative.ts` 第 39 条负控拦截 `billingAlertDays=90` 漂移；对齐 7 处 `experience.json` 内置条款与 `04-time-material/SKILL.md`、`05-milestone-mfg/experience.json`；默认无定制保持 0 分差、0 条款差、0 额外 meta 字节 |

## 验收标准

1. **单一内核消除第二套状态机与 verdict 洗白** — pass
2. **全部多出口（含 `DealCanvasPanel`、`dealsCanvas` 回放、`composite`、`deals_quote`、首页晨报、`QuoteSandboxPanel` 与成本条）同口径** — pass
3. **零假阈值、Layer 0 对齐与永久防漂移门禁** — pass
4. **独立只读对抗审计检出的 5 P1 + 4 P2 全部先红后绿修复** — pass
5. **全仓门禁、运行态探针与分发包探针全绿，零改 `presets/deals.patch.yml`** — pass

## 落地记录

**开工与完成：** 2026-12-24（按 owner 拍板直接落地并补录显性归档 issue；零改 `presets/deals.patch.yml`、既有归档卡与 `~/.dsh`，未执行 `git commit`/`push`）。

- **变更范围**：`src/engine/{quote-core,deal-economics-core,declarative-eval,deal-canvas-core,blueprint-loader,quote}.ts`、`src/tools/{tooling,presentation-meta,render}.ts`、`src/client/{deal-canvas-view,sandbox-view,cockpit-seams,locales,styles}.ts`、`archetypes/{02-trade-epc,03-recurring-saas,04-time-material,05-milestone-mfg,06a-composite,06b-general-fallback}/`、`checks/{verify,gate-negative}.ts`、`tests/{engine/archetype-blueprints.contract,tools/cross-exit-oracle.contract,client/deal-canvas.client}.test.ts`、`docs/{design/DATA-CONTRACT,design/ARCHITECTURE,verification/CONTRACT-TEST-MAP,verification/VERIFICATION,verification/current-verification,product/ROADMAP}.md`、`packages/dsh-deals-butler/src/engine/AGENTS.md` 与 `notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md`。
- **红 → 绿证据**：
  - 首轮收口红：`pnpm build && node --test tests/engine/archetype-blueprints.contract.test.ts tests/tools/cross-exit-oracle.contract.test.ts tests/client/deal-canvas.client.test.ts` → exit 1（`14 pass / 5 fail`）；绿：同命令 `19/19 pass`，`pnpm check:full` 首轮 exit 0（`703/703 pass`、`gate-negative 39/39`）。
  - 独立审计修复红：针对 5 P1 + 4 P2 新增 4 组契约测试 → exit 1（`19 pass / 4 fail`：成本条缺失 `adjuster` 差 `94,339,623` 分、`milestone-mfg` `orderQty=100 >= breakEvenQty=88` 却亏 `-3,000,000`、`evalFixedDelivery.sandbox.base` 漏条款返回 `能接`、`rulesSource` 误归属 `archetypes/01-fixed-delivery`）；绿：修复后 `23/23 pass`、`code-invariants: ok (any=1123)`。
- **生意显性化可复现实证**：
  - 知识面：7 个同构目录显性承载 26 条阈值、26 条条款规则、12 张澄清卡、14 处工作流挂点、7 份 ≤1 KiB 心法与 7 份 0 分差样例；
  - `DEAL-EPC-204`（1,200 万）：默认 `有条件接` / `59,627,350` 分（`5.61%`）→ 仅改 2 个 Layer 1 JSON 后全 5 出口一致翻为 `不能接` / `33,078,677` 分（`3.11%`），抑制 `trade.backToBackTerms` 并新增 `med.dealerAuth`；
  - `BJ-2026-1201`（删掉 `规则.json`）：默认 `8.86%` / 底线价 `¥9,135,165.65` → 仅放 `01-fixed-delivery` 2 个 Layer 1 JSON 后 `5.86%` / 底线价 `¥10,845,747.60`，`rulesSource` 为 `archetypes/01-fixed-delivery`，追加 `交付总监签核`。
审查：通过 — 独立只读子代理 `Adversarial Overlay Auditor`（`054e5119-1f40-4f1c-96ed-8cf6f713ba57`）检出 0 P0 / 5 P1 / 4 P2，已全部先红后绿修复并经全量门禁复跑通过。
- **未验证边界**：真实远端 LLM 多轮会话（显性 vs 隐性蓝图对比）、真人浏览器最终视觉签收与 5 分钟实操效率、真实企业经营数据；`probe:page` 不等于视觉签收。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/archetypes/02-trade-epc/experience.json",
    "packages/dsh-deals-butler/archetypes/03-recurring-saas/experience.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/economics.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/experience.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/SKILL.md",
    "packages/dsh-deals-butler/archetypes/05-milestone-mfg/economics.json",
    "packages/dsh-deals-butler/archetypes/05-milestone-mfg/experience.json",
    "packages/dsh-deals-butler/archetypes/06a-composite/experience.json",
    "packages/dsh-deals-butler/archetypes/06b-general-fallback/economics.json",
    "packages/dsh-deals-butler/archetypes/06b-general-fallback/experience.json",
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "tests/engine/archetype-blueprints.contract.test.ts",
    "tests/tools/cross-exit-oracle.contract.test.ts",
    "tests/client/deal-canvas.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md"
  ],
  "criteria": [
    { "criterion": "单一内核消除第二套状态机与 verdict 洗白", "result": "pass", "evidence": "tests/engine/archetype-blueprints.contract.test.ts" },
    { "criterion": "全部多出口（含沙盒、成本条、画布回放与 composite）同口径", "result": "pass", "evidence": "tests/tools/cross-exit-oracle.contract.test.ts + tests/client/deal-canvas.client.test.ts" },
    { "criterion": "零假阈值、Layer 0 对齐与永久防漂移门禁", "result": "pass", "evidence": "checks/verify.ts + checks/gate-negative.ts (billingAlertDays=90 mutation)" },
    { "criterion": "独立只读对抗审计 5 P1 + 4 P2 全修", "result": "pass", "evidence": "targeted 19/4 red -> 23/23 green + code-invariants ok" },
    { "criterion": "全仓门禁与探针闭环，零改 presets/deals.patch.yml", "result": "pass", "evidence": "pnpm check:full exit 0 + git diff presets/deals.patch.yml empty" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮会话中隐性 vs 显性蓝图的追问减少与路由增益对比",
    "真人浏览器最终视觉签收与老板/实施顾问 5 分钟实操效率验证",
    "真实企业经营数据与定制叠加文件样本"
  ]
}
```

## 反例走查

- **日期 / 执行者**：2026-12-24 / 独立只读子代理 `Adversarial Overlay Auditor`（`054e5119-1f40-4f1c-96ed-8cf6f713ba57`）。
- **命令**：只读审阅全部 32 个修改文件 + `git status`/`git diff`；在内存中执行浏览器安全导入审计、1,680 例叶单型fuzzing、`ARCHETYPE_THRESHOLD_LIMITS` 全边界扫盘、`solvePriceAtMarginBig` 精度与耗时基准，以及针对性反例复现。
- **结果**：**0 P0 / 5 P1 / 4 P2**；硬边界（`presets/deals.patch.yml`、`_backlog/_archived/`、零 `node:*`、1,680 例守恒 fuzzing、8 KiB 原子丢弃）全部通过。
- **发现与处置**：P1-1（`QuoteSandboxPanel`/`computeSandboxPresets`/`evalFixedDelivery.sandbox` 漏自定义与停用条款）、P1-2（`computeCostBreakdownBars` 漏 `adjuster` 破守恒与溢出）、P1-3（`milestone-mfg` credit 固定点与单位亏损返回 `breakEvenQty=0n`）、P1-4（`trade-epc.retentionExtraDays` 上限 `3650` vs 内核 `730`）、P1-5（`isDealCanvasMeta` 浅校验与内核缺加减项数值边界）、P2-1（`rulesSource` 跨单型误归属与 `warning` 被盖）、P2-2（EN `fixed.*` 自定义条款漏键与覆写内置条款丢自定义文案）、P2-3（`composite` 负 `directCost` 基数反转与加减项前 `crossSubsidyRisk`）、P2-4（`solvePriceAtMarginBig` 63.5ms 循环分配、`05-milestone-mfg/experience.json` 描述不符与 `blueprint-loader.ts` `Object.hasOwn` 缺失）——全部先红后绿修复并复跑门禁。
- **未覆盖**：只读子代理不运行写盘探针与全量门禁，全量 `pnpm check:full` 由主流程复跑；真实多轮 LLM 会话与真人浏览器拖拽手感未覆盖。

## 关闭条件

- 满足全部 5 条 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 交付并链接 [Agent Note](../../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)；
- 同步更新 `_backlog/_archived/settled_issues/README.md`、`_backlog/issues/README.md` 与 `docs/product/ROADMAP.md`。
