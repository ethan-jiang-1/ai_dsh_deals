---
topic: what-and-eval-engineering-reset
intent: 卷一：基于 AST 依赖图、116 次提交共变矩阵与 Top 6 高频 Bug 家族源码取证，定位结构性热点与目标 6 深模块拓扑
---

# 卷一：代码依赖图、Git 共变热点与 Top 6 Bug 家族源码级取证

> 快照基准：`HEAD = 431ff1a`（2026-12-28，清洁工作树）。范围：`packages/dsh-deals-butler/src/` = **85 个 `.ts` 文件 / 60,400 行**（`engine/`: 44 / 25,769L，`client/`: 32 / 28,043L，`tools/`: 7 / 5,584L，`host/`: 2 / 1,004L；另 `packages/dsh-deals-companion-template/src/index.ts` = 1 文件 / 80L）。TS AST 核实：**零循环依赖**（0 runtime SCC，0 all-import SCC）。

---

## 一、内部模块依赖图与规模分布

### 1.1 Top 15 最大源文件（占全仓 `src/` **48.9% = 29,533 / 60,400L**）

对照 `mattpocock-skills/_faq_on_digest/13_source-file-length-in-ai-coding/`（CodeScene 实证：God File 上 LLM 修改缺陷率高 **30%–60%**；主流 harness 单次读窗 800–2,000 行，AI-First 甜点区 200–600 行），本仓 Top 15 巨石全部远超单次舒适读窗 **2×–5×**：

| 排名 | 模块 (`src/...`) | 行数 | 总导出（运行时+类型） | Fan-In | Fan-Out |
|---:|---|---:|---:|---:|---:|
| 1 | `client/styles.ts` | **3,946** | 2 (2+0) | 1 | 0 |
| 2 | `engine/deal-economics-core.ts` | **2,788** | **58** (13+45) | 14 | 4 |
| 3 | `engine/workflow-gate-core.ts` | **2,749** | **59** (33+26) | 5 | 5 |
| 4 | `client/connector-model.ts` | **2,451** | 33 (11+22) | 5 | 4 |
| 5 | `client/locales.ts` | **2,432** | 2 (2+0) | 1 | 0 |
| 6 | `client/cockpit-dock.ts` | **2,081** | 7 (7+0) | 1 | 17 |
| 7 | `client/index.ts` | **2,023** | 0 | 0 | 27 |
| 8 | `client/session-fusion.ts` | **1,745** | 13 (5+8) | 1 | 11 |
| 9 | `tools/tooling.ts` | **1,714** | 14 (5+9) | 1 | 27 |
| 10 | `tools/workflow-runner.ts` | **1,696** | 19 (11+8) | 1 | 12 |
| 11 | `engine/deal-board.ts` | **1,473** | 21 (1+20) | 4 | 7 |
| 12 | `engine/blueprint-loader.ts` | **1,449** | 12 (7+5) | 8 | 6 |
| 13 | `client/session-desk-view.ts` | **1,390** | 8 (7+1) | 1 | 12 |
| 14 | `client/archetype-hub-view.ts` | **1,264** | 3 (3+0) | 1 | 5 |
| 15 | `engine/quote-core.ts` | **1,132** | **51** (32+19) | 22 | 3 |

*（第 16–20 名：`client/deal-brief-drawer.ts` 1,114L、`engine/archetype-override-store.ts` 1,103L、`client/cockpit-seams.ts` 1,042L [37 exports]、`engine/declarative-eval.ts` 1,040L [53 exports]、`tools/render.ts` 994L。）*

### 1.2 Top 15 高 Fan-In 与高 Fan-Out 枢纽

- **Top 15 高 Fan-In（被其他 `src/` 引用最多）**：
  `engine/quote-core.ts` (**22** rt, 6 engine + 12 client + 4 tools)、`engine/safe-path.ts` (**17** rt)、`client/client-types.ts` (**17** type)、`client/helpers.ts` (**16**: 12+4)、`engine/dates.ts` (**15** rt)、`engine/schema-boundary.ts` (**15** rt)、`engine/deal-economics-core.ts` (**14**: 11+3)、`engine/declarative-eval.ts` (**13** rt)、`engine/evidence.ts` (**11** rt)、`engine/money.ts` (**10** rt)、`client/handoff-prompts.ts` (**9** rt)、`client/interaction-primitives.ts` (**9** rt)、`engine/data.ts` (**9** rt)、`engine/rules-core.ts` (**9** rt)、`engine/blueprint-loader.ts` (**8** rt)。
- **Top 15 高 Fan-Out（引用其他 `src/` 最多）**：
  `tools/tooling.ts` (**27**: 26+1)、`client/index.ts` (**27**: 25+2)、`host/index.ts` (**18** rt)、`client/cockpit-dock.ts` (**17**: 13+4)、`tools/workflow-runner.ts` (**12** rt)、`engine/home.ts` (**12**: 11+1)、`client/session-desk-view.ts` (**12**: 7+5)、`client/session-fusion.ts` (**11**: 10+1)、`engine/quote.ts` (**11**: 10+1)、`client/deal-brief-drawer.ts` (**11**: 9+2)、`engine/health.ts` (**9** rt)、`engine/remote-cache.ts` (**8** rt)、`client/toolview.ts` (**8**: 6+2)、`engine/data.ts` (**7** rt)、`engine/overview.ts` (**7** rt)。

### 1.3 自然内聚域簇 vs 跨簇 God-Hub

**`src/engine/`（44 文件 / 25,769L）自然聚成 6 域：**
- **E1 · Primitives & Safety Leaves**（12 文件 / 2,258L，`out=0`、`in=89`）：`dates`、`money`、`values`、`short-label`、`risks`、`safe-path`、`guard-policy`、`schema-boundary`、`data-dir`、`table-specs`、`rules-core`、`rules`。
- **E2 · Ledger Ingestion, Parsing & Evidence I/O**（13 文件 / 5,377L）：`csv`、`xlsx`、`connector-mapping`、`data`、`records`、`l1`、`remote-cache`、`snapshot`、`evidence`、`evidence-view`、`scan`、`session-evidence`、`ledger-signature`（唯一跨簇漏边：`ledger-signature.ts` 引入 `declarative-eval.ts`）。
- **E3 · Ledger Projections**（4 文件 / 3,372L）：`overview` (586L)、`health` (702L)、`deal-board` (1,473L)、`home` (611L)。
- **E4 · Deal Economics & Quote Kernel**（6 文件 / 5,567L，`in=45`，其中 19 条来自 client）：`quote-core` (1,132L)、`deal-finance-core` (119L)、`deal-economics-core` (2,788L)、`deal-canvas-core` (549L)、`quote` (762L)、`action-card-contract` (217L)。
- **E5 · Archetype Blueprints, Overrides & Declarative Workflows**（8 文件 / 8,389L，**最大引擎簇**）：`analyze-payload-schemas`、`workflow-contract`、`declarative-eval` (1,040L)、`workflow-gate-core` (2,749L)、`blueprint-loader` (1,449L)、`archetype-registry` (982L)、`archetype-override-store` (1,103L)、`workflow-audit-core` (552L)。
- **E6 · Session Matter Folding**（1 文件 / 806L）：`session-matter-core.ts`。

**`src/client/`（32 文件 / 28,043L）自然聚成 6 簇：**
- **C1 壳与共享原语**（12 / 8,816L）、**C2 看板与简明账抽屉**（2 / 1,985L）、**C3 会话融合/伴读台/决策研判**（7 / 6,964L）、**C4 经济画布/沙盒/ToolView**（3 / 2,519L）、**C5 工作室/配置舱/连接器**（7 / 5,736L）、**C6 God-Assembler `client/index.ts`**（1 / 2,023L）。

**主要跨簇 God-Hubs**：`engine/quote-core.ts`（桥接 **9** 外部簇）、`client/index.ts`（**8**）、`client/cockpit-dock.ts`（**7**）、`client/deal-brief-drawer.ts`（**7**）、`engine/declarative-eval.ts`（**6**）、`client/cockpit-seams.ts`（**6**）、`host/index.ts`（**6**）、`tools/tooling.ts`（**5**）。

### 1.4 浅层 Pass-Through vs 真正致命的分裂归属（Split-Brain Owners）

- **浅层 Pass-Through / 微型中转候选**（与高内聚纯叶如 `dates`/`money`/`safe-path` 区分）：`tools/index.ts`（13L）、`engine/risks.ts`（18L）、`engine/short-label.ts`（42L）、`engine/scan.ts`（79L，`fanIn=1`）、`engine/session-evidence.ts`（64L）、`engine/deal-finance-core.ts`（119L，当年仅为解环拆出）、`client/evidence-load.ts`（42L）与 `client/ask-draft-lifecycle.ts`（139L，`BUG-539`/`540` 点状抽出）、`client/connector-intake-view.ts`（169L）与 `client/config-hub-view.ts`（214L）。
- **5 大分裂归属故障线（真正的架构病灶）**：
  1. **优先级覆盖与阈值解析（9 文件）**：`rules-core`、`archetype-override-store`、`blueprint-loader`、`archetype-registry`、`declarative-eval`、`workflow-gate-core`、`quote`、`tools/tooling`、`tools/workflow-runner`。
  2. **工作流规格、门禁与实跑（4+ 文件 / 6,876L+）**：`blueprint-loader`、`declarative-eval`、`workflow-gate-core`、`tools/workflow-runner`（外加 `workflow-audit-core` 与 `workflow-contract`）。
  3. **账本读取与聚合（5 文件 / 3,558L）**：`records`、`overview`、`deal-board`、`health`、`snapshot`（商机解析与 `dedupeById` 仍在 `overview.ts:358-362`、`deal-board.ts:768-770`、`health.ts:460-464` 三处拷贝）。
  4. **客户端会话/焦点/草稿/证据状态（7 文件 / 10,937L）**：`index`、`session-fusion`、`cockpit-dock`、`session-desk-view`、`deal-brief-drawer`、`connector-model`、`archetype-hub-view`。
  5. **双语与中文自然语言反译（引擎硬编码中文 + 14 个客户端文件 117 处正则/等值反译）**：`deal-brief-drawer.ts` (25)、`customization-view.ts` (17)、`cockpit-dock.ts` (13)、`helpers.ts` (13)、`session-desk-view.ts` (10)、`deal-board-view.ts` (7)、`session-fusion.ts` (6)、`index.ts` (5)、`toolview.ts` (5)、`archetype-hub-view.ts` (4)、`cockpit-seams.ts` (4)、`config-bay-view.ts` (3)、`deal-canvas-view.ts` (3)、`sandbox-view.ts` (2)。

---

## 二、Git 共变耦合矩阵（116 次提交）与波次致灾链

### 2.1 提交体量分布（`2026-12-17`–`2026-12-28`）

- 116 次提交：**中位数 25 文件、均值 47.7 文件、最大 230 文件**（`48e69a1`）。
- 仅 **9.5%（11/116）** 提交 ≤5 文件；**30.2%（35/116）** 是动辄 **51–230 文件**的 mega-commit。
- 最高频变更 `src/` 文件：`tools/tooling.ts` (**28**)、`client/index.ts` (**26**)、`client/locales.ts` (**24**)、`host/index.ts` (**23**)、`engine/home.ts` (**19**)、`client/connector-model.ts` (**17**)、`engine/deal-economics-core.ts` (**17**)、`tools/render.ts` (**17**)、`client/cockpit-dock.ts` (**16**)、`client/styles.ts` (**16**)、`engine/blueprint-loader.ts` (**15**)、`engine/workflow-gate-core.ts` (**15**)、`tools/presentation-meta.ts` (**15**)。

### 2.2 过滤大提交后（≤20 `src/` 文件）的真实架构共变 Top 对

| 排名 | Jaccard | 覆盖率 `cov` | 共变 (fA/fB) | 共变文件对（散弹修改 / 隐性耦合） |
|---:|---:|---:|---:|---|
| 1 | **0.78** | **1.00** | 7 (9/7) | `engine/workflow-gate-core.ts` ↔ `tools/workflow-runner.ts`（全提交 **jac=0.80, cov=1.00, 12/12**） |
| 2 | **0.67** | 0.89 | 8 (11/9) | `engine/blueprint-loader.ts` ↔ `engine/declarative-eval.ts` |
| 3 | **0.63** | 0.83 | 5 (6/7) | `client/deal-canvas-view.ts` ↔ `tools/presentation-meta.ts`（**零直接 import，隐性载荷耦合**） |
| 4 | **0.61** | **1.00** | 11 (18/11) | `client/locales.ts` ↔ `client/styles.ts`（100% 样式改动联动词典） |
| 5 | **0.60** | **1.00** | 9 (9/15) | `engine/declarative-eval.ts` ↔ `tools/tooling.ts` |
| 6 | **0.57** | 0.73 | 8 (11/11) | `client/index.ts` ↔ `client/styles.ts` |
| 7 | **0.56** | 0.83 | 5 (6/8) | `client/deal-canvas-view.ts` ↔ `engine/deal-economics-core.ts` |
| 8 | **0.55** | 0.75 | 6 (8/9) | `client/archetype-hub-view.ts` ↔ `engine/declarative-eval.ts` |
| 9 | **0.50** | 0.67 | 6 (9/9) | `engine/declarative-eval.ts` ↔ `engine/workflow-gate-core.ts` |
| 10 | **0.50** | 0.71 | 5 (7/8) | `tools/presentation-meta.ts` ↔ `tools/render.ts` |
| 11 | **0.50** | 0.80 | 4 (7/5) | `client/cockpit-dock.ts` ↔ `client/session-desk-view.ts`（≤10 `src` 提交下 #1：jac=0.75, cov=1.00） |
| 12 | **0.46** | 0.75 | 6 (8/11) | `client/archetype-hub-view.ts` ↔ `engine/blueprint-loader.ts`（**零直接 import**） |
| 13 | **0.45** | 0.71 | 5 (9/7) | `engine/declarative-eval.ts` ↔ `tools/workflow-runner.ts` |
| 14 | **0.45** | 0.71 | 5 (9/7) | `engine/home.ts` ↔ `engine/ledger-signature.ts`（**零直接 import**） |
| 15 | **0.44** | 0.73 | 8 (11/15) | `engine/blueprint-loader.ts` ↔ `tools/tooling.ts` |

**三大散弹修改团簇（精确镜像高频 Bug 家族）**：
1. `{blueprint-loader, declarative-eval, workflow-gate-core, workflow-runner, tooling, archetype-hub-view}` ⇔ 后 v4 **60 张**缺陷（`override-precedence` 22 + `workflow-gate` 20 + `kernel-parity` 18）。
2. `{client/index, cockpit-dock, session-desk-view, session-fusion, locales, styles}` ⇔ 后 v4 **40 张**缺陷（`client-state-race` 14 + `client-i18n` 14 + `client-ui` 12）。
3. `{deal-canvas-view, deal-economics-core, presentation-meta}`（跨层隐性耦合）。

### 2.3 特性浪潮 → 紧随缺陷海啸（542 张归档缺陷：`P0:4, P1:237, P2:301`）

| 浪潮 | 特性巨石提交（日期，SHA，总文件/src 文件） | 紧随缺陷浪潮（日期，数量，ID） |
|---|---|---|
| W0 基线/TS 迁移 | 12-17..18：`b741942`(143/22)、`8411d22`(118/18)、`6b77fda`(133/30) | **24 张**（12-18，`BUG-001..024`） |
| W1 V2 驾驶舱与守卫 | 12-19：`300080a`(94/22)、`b79c6ea`(36/16) | **67 张**（12-20，`BUG-025..091`，含 P0 `BUG-025`） |
| W2 会话融合/V4–V6.1/连接器 | 12-20..21：`bff9138`(66/11)、`4950310`(105/18)、`ee504b8`(103/30)、`dfd9c54`(26/10) | **220 张**（12-21..23，`BUG-092..311`，含 P0 `BUG-092/245/246`） |
| W3 6+1 形态/多角色/V7.2 | 12-24..25：`c192531`(108/17)、`e593f04`(43/15)、`85cad46`(68/23)、`fb4a78b`(76/16)、`1b1cf58`(93/22) | **112 张**（12-25，`BUG-312..423`） |
| W4 V8 眼前生意盘 | 12-26：`51a352c`(72/19) | **33 张**（12-26，`BUG-424..456`） |
| W5 V9 收口与加固 Waves 1–4 | 12-26：`961af43`(84/29)、`700ade3`(149/22)、`015ab7e`(141/40) | **86 张**（12-27，`BUG-457..542`）+ 次日 12-28 实机浏览器滚不动/暗色 4 层假绿修复 `431ff1a`(76/27) |

---

## 三、Top 6 高频缺陷家族源码级根因（137 / 231 = 59.3% 后 v4 缺陷）

> **关于「12-26/27 全员 L1」的 Goodhart 证伪**：在 `checks/rules/backlog.ts:799` 上线硬拒 `L2` 的二次熔断后，`leverageLayer` 从 `2026-12-25` 的 **112/112 全 `L3`** 瞬间翻转为 `2026-12-26..27` 的 **119/119 全 `L1`**（连 CSS 宽度 `BUG-510`、改文档 `BUG-504`、补英文标题 `BUG-509` 及叠新兼容层的 [BUG-535](../../fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md) 全被标为 `L1`）。

### 家族 1：`override-precedence-and-merging`（22 张：`L3:16, L1:6`）
- **代表缺陷**：`BUG-318`、`BUG-319`、`BUG-388`、`BUG-441`、`BUG-442`、`BUG-465`、`BUG-498`、`BUG-529`、`BUG-537`。
- **结构根因**：5 层优先级链（`Layer 0 → 规则.json → Layer 1 定制叠加 → Layer 2 companion → 调用方显式输入`）散落 **9 个文件**，无统一 `EffectivePolicy` 值对象，靠手传双标志协议（`respectInputThresholds?: boolean` + `explicitThresholdKeys?: ReadonlySet<string>`）维持。
- **12-26/27 修法是否根治**：**否**。12-27 单日连爆 3 张同一接缝缺陷（`BUG-465`/`498`/`529`）；`HEAD 431ff1a` 里 `declarative-eval.ts:916` 的 `runMoqStressSweep` 至今仍硬编码默认 `{ respectInputThresholds: true, explicitThresholdKeys: new Set(['floorMarginBps', 'targetMarginBps']) }`，任何漏传 `thresholdOptions` 的新调用方都会立刻复发 `BUG-498`。

### 家族 2：`declarative-workflow-gate-contract`（20）+ `declarative-kernel-and-clause-parity`（18）= **38 张**
- **代表缺陷**：`BUG-375`、`BUG-387`、`BUG-389`、`BUG-440`、`BUG-499`、`BUG-520`、`BUG-524`、`BUG-530`、`BUG-542`。
- **结构根因**：静态校验（`blueprint-loader.ts`）、`dryRunMultiRoleWorkflow`（`workflow-gate-core.ts:2525`）、live LLM 步骤循环（`workflow-runner.ts:885-938`）与 live 宿主确定性步骤循环（`workflow-runner.ts:1214-1280`）分裂成 4 条独立过程管线；内核与条款规则接了顶层入口却漏接子包/宿主算子/MOQ/画布预览。
- **12-26/27 修法是否根治**：**局部 helper 有效，分叉管线架构未根治**。`BUG-440`（`hasBlockingEconomicUnknowns`）与 `BUG-520`（`applyWorkflowExitAction`）是真收敛；但 `BUG-389` 在 12-27 复发为 `BUG-530`，**而且 `BUG-530` 当天的「L1 修复」因 dry-run 提前返回 `waves: []` 当日直接制造了 `BUG-542`**；`BUG-499` 也是 `BUG-375` 在子包叶节点上的重演。

### 家族 3：`client-state-race-and-stale-write`（14）+ `client-ui-control-and-rendering`（12）= **26 张**
- **代表缺陷**：`BUG-371`、`BUG-408`、`BUG-425`、`BUG-483`、`BUG-487`、`BUG-505`、`BUG-535`、`BUG-539`、`BUG-540`。
- **结构根因**：6 个巨石文件分散持有无会话归属、无统一版本令牌的可变状态；派生状态（筛选、滚动、让步路径）复制父级真相。
- **12-26/27 修法是否根治**：**否，多为点状补丁与兼容叠层**。典型铁证是 [BUG-535](../../fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md)（`client/session-fusion.ts:218-220,528-546`）：并未删掉无归属全局单槽 `focusAnchorId`，而是在其上叠加 `focusAnchors` 映射表与 `focusAnchorOwner`；直到次日（12-28）实机浏览器崩盘才逼出 `431ff1a` 新建 `dsh-bridge.ts` 与 `interaction-primitives.ts`。

### 家族 4：`client-i18n-and-boss-jargon`（14 张：`L3:5, L1:9`）
- **代表缺陷**：`BUG-366`、`BUG-435`、`BUG-455`、`BUG-456`、`BUG-484`、`BUG-507`、`BUG-508`、`BUG-511`。
- **结构根因**：引擎与 Host 输出预渲染中文自然语言句子而非 `{ code, params }` 结构化载荷。
- **12-26/27 修法是否根治**：**否（除 `BUG-456` `handoff-prompts.ts` 外，反而固化了极脆反模式）**。12-27 修复在 `deal-brief-drawer.ts:295-312`、`customization-view.ts:14-54`、`helpers.ts:199-206` 等 **14 个非 locale 客户端文件中写入 117 处中文正则/等值反译**（甚至包括 70 字整句精确匹配），引擎改任意一个标点就会让英文界面静默退回中文。

### 家族 5：`contract-accounting-and-conservation`（8）+ `entity-identity-and-dedup`（9）= **17 张**
- **代表缺陷**：`BUG-427`、`BUG-430`、`BUG-433`、`BUG-467`、`BUG-521`、`BUG-522`、`BUG-523`、`BUG-541`。
- **结构根因**：`overview.ts` 与 `deal-board.ts` 双套解析聚合；缺少跨表规范实体 ID 与别名归口。
- **12-26/27 修法是否根治**：**12-26 仅修 `deal-board.ts` 导致 24 小时后 `BUG-521/522/523` 打架爆发；12-28 `b25f41d` 才把合同/回款收口进 `engine/records.ts`**。当前 `HEAD` 仍余两块分裂：商机解析/`dedupeById` 三处拷贝，空 `contractId` 回款语义仍未统一，`OPP↔BJ` 身份被补在客户端 `session-fusion.ts` 而非引擎。

### 家族 6：`test-probe-flake-and-wait`（20 张：`L3:3, L1:17`）
- **代表缺陷**：`BUG-458`、`BUG-460`、`BUG-463`、`BUG-475`、`BUG-512`、`BUG-514`、`BUG-515`、`BUG-517`、`BUG-518`。
- **结构根因**：Charter 散文与 runner 脱节、fail-open/恒真 oracle、合成 `.click()` 遮蔽真实浏览器物理交互、缺乏变异证咬合。
- **12-26/27 修法是否根治**：**否**。12-27 堵住个别漏点后，12-28 实机仍爆出 `[data-theme="dark"]` 4 层假绿闭环与 215 次合成 `.click()` 漏掉 `1346×779` 滚动锁死。

---

## 四、目标长远深模块拓扑（面向 V0.1 → V1.0 的 Strangler 收编终点）

每模块根目录仅暴露 **1–3 个极小公开入口**，内部实现自由拆入 `lib/` 下 **200–600 行**高内聚私有文件，由零依赖 [module-boundaries.ts](../../../../checks/rules/module-boundaries.ts) 锁死入口：

| 目标深模块 | 公开 Seam（理想 1–2 个） | 依赖分型（是否注 Port） | 收编范围与长期收益 |
|---|---|---|---|
| `src/engine/foundation/` | `index.ts`（金额/日期/安全路径/脱敏/错误码基元） | `in-process`（零 Port） | 收编 E1；输出结构化 `{ code, params }` 基元 |
| `src/engine/policy/` *(Pilot 1)* | `index.ts`：`resolveEffectivePolicy()`、`mutateCompanyOverlay()` | `local-substitutable`（零 Port） | 合并 5 层优先级与 diff-prune，消灭双标志协议与 22 张缺陷根因 |
| `src/engine/ledger/` *(Pilot 3)* | `index.ts`：`loadWorkspaceLedger()`、`computeLedgerSignature()` | `local-substitutable`（零 Port） | 统一合同/回款/商机/规范实体 ID，终结跨出口打架；预留 V0.2 PDF `EvidenceLocator` 联合类型 |
| `src/engine/economics/` | `index.ts`：`evaluateDeal()`、`solveQuote()` | `in-process`（零 Port） | 拆分 `deal-economics-core.ts` (2,788L) 私有核至 `lib/`，对外单一稳定入口 |
| `src/engine/workflow/` *(Pilot 2)* | `index.ts`：`validateWorkflow()`、`dryRunWorkflow()`、`runWorkflow(input, runnerPort)` | `remote-owned` → **仅此处注 SDK 风格 `SubagentRunnerPort`**（生产 DSH adapter + 测试内存 fake） | 统一校验/dry-run/live 单轨契约核与单循环执行器，消除 `cov=1.00` 耦合，解锁 V0.2 多角色标书分析与毫秒级单测 |
| `src/engine/diagnostics/` | `index.ts`：`buildHomeSnapshot()`、`diagnoseOverview()`、`diagnoseHealth()` | `in-process`（零 Port） | 消费 `ledger` + `policy` + `economics`，全结构化消息码输出，终结 117 处客户端中文正则 |
| `src/client/session-store/` *(伴随 Pilot 3)* | `index.ts`：`createSessionStore()` | `in-process`（零 Port） | 以 `sessionId + snapshotVersion` 为键，彻底删除无归属全局 `focusAnchorId` 与分散异步竞态补丁 |
