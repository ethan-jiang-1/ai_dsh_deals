---
topic: v6-dynamic-presentation-engine
intent: 确立 V6 按单子性质动态呈现引擎的 6 类封闭正交商业基底、100% 必中路由与兜底合同、零依赖 BigInt 算子库、8 积木声明式 PresentationSpec 协议，以及 DSH 0.3.0-rc.4 界面与后台原生能力实码审计和接线设计
---

# V6 架构规格：按单子性质驱动的自适应动态呈现引擎

> 本规格归属 [V6 研究题名页](README.md)，配套离线可交互 HTML 底站见 [prototype/presentation-engine-v6.html](prototype/presentation-engine-v6.html)。在用户评审底站并立卡授权前，**严禁改动** `packages/`、`presets/*.patch.yml`、`docs/`、`notes/` 或任何 DSH profile。

---

## 一、为什么 V5 的固定表单走到头了，以及 V6 的五项根骨拍板

V1–V5 的报价台账与试算沙盒（`packages/dsh-deals-butler/src/engine/quote-core.ts` 与 `src/client/sandbox-view.ts`）本质上是为**「定制软件 / 工程集成单」**量身定做的 5 字段静态表单（含税报价 / 实施人天 / 质保年限 / 垫资天数 / 首付比例）。面对真实世界里跨度巨大的生意形态，固定表单同时造成两类失真：
- **无关字段噪音**：SaaS 订阅单没有「1200 人天」和「质保年限」；设备贸易单的核心是 BOM 进价与上下游账期差，而非人天。
- **真正死穴失明**：OEM 生产单的死穴是「起订量 MOQ 砍单导致开模/研发费摊不平」；混合大单的死穴是「硬件赔钱指望 3 年运维赚回，但运维合同没锁死」。

但另一方面，如果放任大模型每次自由生成任意表单或 HTML/JS，则会瞬间击穿本仓四条硬边界（模型心算误差、无休止长尾维护、安全与 CSP 破坏、老板每次看单子的认知割裂）。

因此 V6 拍板以下 **5 条核心架构原则**：

1. **本质是「自适应决策画布（Adaptive Decision Canvas）」，不是「动态填表器」**：守住 V0.1 零录入只读边界；动态切换的是**红线标尺物理量**、**3–5 个核心谈判筹码**、**现金流/敏感度诊断视图**与**必谈条款清单**。
2. **封闭正交基底 + 100% 必中兜底（Guaranteed Match）**：全集锁定为 **5 类专用正交基底 + 1 类混合拆包/通用兜底 = 6 类**；任何一笔单子进来，通过 3 段确定性路由器**保证 100% 至少命中 1 类**，绝不拒单、绝不空白、绝不做成无限长尾。
3. **复杂度封顶为常数级 `O(6 算子 + 8 积木)`**：所有计算收口在零依赖 BigInt `economics-core.ts`（前后端同源，0ms 交互试算、零浮点、零 LLM 心算）；所有界面收口在 **8 种纯 JSON 白名单视觉积木**，同一套渲染器通吃全屏画布、聊天内 ToolView、右栏分屏与首页抽屉。
4. **缺数诚实降级、绝不填假 0**：若单子缺失某积木所需字段（例如贸易单缺上游付款账期、未知长尾单缺隐性成本项），对应积木与指标明确标「待核实 + 缺哪份原件」，并可用 DSH 原生 `ask_user_question` 发起轻澄清。
5. **蓝图沉淀克制守红线**：公司专属单型红线与默认镜头在一期仍采用 `<dataDir>/规则.json` 只读配置 + 客户端一键导出增量 JSON 片段，不暗中改写业务盘或把口径黑盒塞进内部库。

---

## 二、6 类封闭正交商业基底与 3 段必中路由器

### 2.1 六类正交商业基底（Total Covering Basis）

| # | `archetypeId` | 中文名 | 底层 BigInt 物理算子 | 主红线物理量 | 默认谈判杠杆（3–4 个） | 典型覆盖生意 |
|---|---|---|---|---|---|---|
| **1** | `fixed-delivery` | 定制交付 / 工程项目 | **直连现行 `quote-core.ts`**（一口价 − 采购 − 人天 − 质保 − 垫资 − 附加税） | 真实毛利率（%） | 含税报价、实施人天、质保年限、首付比例 | 定制软件、系统集成、机电/智能化工程 |
| **2** | `trade-epc` | 设备分销 / 背靠背贸易 | 卖价 − BOM 进价 + 锁约返点 − 物流税费 − **上下游账期错配垫资** | 真实净利率（%）+ 峰值垫资额 | 卖价折扣、厂商返点率、下游回款天数、上游付款天数 | 硬件代理、设备采购集成、耗材/大宗供应链 |
| **3** | `recurring-saas` | 订阅 / 续费 / 托管运维 | (席位×年价×折扣×锁约年限) + 一次性上线费 − 变动云/运维 − 前置获客/实施投入 | **静态回本周期（月）** + 锁约期毛利率 | 折扣率、签约年限、一次性上线费、年付/月付 | SaaS、私有化年费授权、年度维保、托管运维 |
| **4** | `time-material` | 按人月 / 驻场服务（T&M） | Σ(角色人月×费率) − Σ(人力薪资成本 + 闲置损耗) − 税费/结算垫资 | 综合净毛利率（%） | 综合费率折扣、人月规模、结算周期（天）、闲置损耗率 | 软件外包、顾问咨询、驻场运维、代运营 |
| **5** | `milestone-mfg` | 定制生产 / OEM / 研发里程碑 | 客户承担开模/NRE + (单价×起订量) − 良率修正物料加工 − 备料垫资 | **盈亏平衡起订量（MOQ）** + 真实毛利率 | 起订量（台/件）、含税单价、客户 NRE 承担比、不良率/损耗 | OEM/ODM、非标硬件制造、工业定制、研发里程碑单 |
| **6** | `composite-general` | 混合拆包大单 / 通用兜底 | **多子包模式**：合法叠加 #1–#5 子包 + **交叉补贴陷阱检测**；**通用兜底模式**：总收入 − 已知变动/固定项 − 已知资金占用 + 未知项显性列示 | 整体综合毛利率（%）+ 独立子包红线 | 子包单价/折扣联动、**锁约开关（检验交叉补贴）**、通用收支/垫资杠杆 | 政企软硬+运维大标、分润/置换单、**一切未知长尾单** |

### 2.2 三段确定性必中路由器（Guaranteed Match Pipeline）

```text
输入单子（账表行 / 报价表 / 对话抽取结构）
  │
  ├─ [阶段 1 · 显式声明优先]
  │    存在显式 `archetypeId` 或 `规则.json` 单型映射？
  │    └─ 是 → 命中该单型（confidence = '已证实'，reason = '显式单型声明'）
  │
  ├─ [阶段 2 · 特征签名打分（纯代码规则，无幻觉）]
  │    检测 5 组强特征签名：
  │      S1(交付): personDays / warrantyYears / scopeDefined
  │      S2(贸易): bomCost / rebateRate / supplierPayDays / customerPayDays
  │      S3(订阅): seats / annualListPrice / contractYears / onboardingCost
  │      S4(驻场): roleMix / monthlyRate / idleRate / billingCycleDays
  │      S5(制造): orderQty / unitPrice / nreCost / scrapRate
  │    ├─ 显式带 `subPackages.length >= 2` 或 ≥2 组强特征同时命中 → 命中 #6 `composite-general`（混合拆包态）
  │    └─ 单组最高分 ≥ 阈值 → 命中对应 #1–#5 专用单型（confidence = '推断'，展示命中特征依据）
  │
  └─ [阶段 3 · 保底合同（100% 兜底，绝不失败）]
       所有专用特征均弱、为空或为全新未知业态（如 GMV 抽佣代运营）
       └─ 强制落入 #6 `composite-general`（通用收支红线模式）
          · 用已有收入/成本/垫资算真实底线，缺口标「待核实」
          · 顶部常驻轻量「切换单型镜头」胶囊，允许老板 1 次点击切换视角
```

---

## 三、声明式 `PresentationSpec` IR（`schemaVersion: 2`）与 8 种视觉积木

### 3.1 协议结构（纯 JSON 白名单，零 eval、零内嵌 HTML）

```ts
export interface PresentationSpecV2 {
  readonly schemaVersion: 2
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly routing: {
    readonly archetypeId: ArchetypeId
    readonly archetypeLabel: string
    readonly mode: 'specialized' | 'composite' | 'general-fallback'
    readonly matchStage: 'explicit' | 'signature' | 'fallback'
    readonly matchScore: number
    readonly matchedSignals: readonly string[]
    readonly fallbackReason?: string
  }
  readonly confidence: '已证实' | '推断' | '缺失'
  readonly verdict: '能接' | '有条件接' | '不能接' | '待核实'
  readonly headline: string
  readonly lensSummary: string
  readonly widgets: readonly PresentationWidget[] // 仅允许 8 种注册积木 kind
  readonly unknowns: readonly { field: string; missingSource: string; impact: string }[]
  readonly evidenceIds: readonly string[]
}
```

### 3.2 8 种固定高质感视觉积木（全仓库三容器共用）

| # | `widget.kind` | 视觉作用 | 哪些单型挂载 |
|---|---|---|---|
| 1 | `verdict-hero` | 一锤定音结论卡 + 单型识别徽标 + 3–4 枚核心 KPI 胶囊 + 置信度与路由原因 | 全部 6 类（必选） |
| 2 | `threshold-ruler` | 自适应红线标尺（`direction: 'higher-better' \| 'lower-better'`，支持毛利率%、回本月数、起订量等不同量纲；采用流式图例杜绝窄屏重叠） | 全部 6 类（必选） |
| 3 | `lever-sandbox` | 3–5 个该单专属谈判筹码（滑块 / 快捷芯片 / 布尔锁约开关 + 情景预设芯片 + 重置原报价），实时回绑 L1 BigInt 算子 0ms 重算 | 全部 6 类（缺数时仅激活已知筹码） |
| 4 | `structure-waterfall` | 成本/利差拆解占比条，或混合大单的「多子包独立盈亏对比条」（一眼看破交叉补贴） | #1 / #2 / #4 / #5 / #6 |
| 5 | `cashflow-timeline` | 节点式现金流与峰值垫资瀑布图（SVG 有界宽度，标注签约→备货/上线→验收→尾款各期净现金流与最大垫资峰值） | #2 / #3 / #5 / #6 |
| 6 | `sensitivity-matrix` | 双变量红/黄/绿敏感度热力矩阵（如 SaaS「折扣 × 年限」、OEM「起订量 × 单价」、T&M「费率 × 闲置率」、贸易「回款账期 × 返点」） | #2 / #3 / #4 / #5 |
| 7 | `clause-guard` | 必谈条款攻防卡（水平排布防竖排折字）+ 反自欺压力测试预警（历史人天偏离 / 返点未锁 / 运维可解约 / MOQ 砍单） | 全部 6 类 |
| 8 | `evidence-ledger` | 原文摘录列表（带 `evidenceId` 点击原地展开原件）+ 「待核实缺口与建议补哪份材料」+ 缺参时可触发原生 `ask_user_question` 澄清 | 全部 6 类 |

**多承载面自适应密度（同一份 `PresentationSpec`，零重复写 UI）：**
- `density: 'full'`（`conversation.view`「决策研判」全屏画布）：渲染全部启用积木，外层 `container-type: inline-size` 自动在双侧栏窄中栏（~560px）与宽画布（~1040px）间流式重排。
- `density: 'toolview'`（聊天流内 `tool.call.toolview` 卡片）：仅渲染 `verdict-hero` + `threshold-ruler` + 核心筹码摘要 + 证据芯片 + **「在决策研判展开沙盒」**跳转按钮（紧凑、不刷屏）。
- `density: 'sidebar'`（右栏 `sidebar.right.pane.tab` 分屏/浮窗）：单列高密度卡片，方便老板边在左侧对话边在右侧对比两套单子方案。

---

## 四、DSH `0.3.0-rc.4` 原生对 V6 的支持度实码审计

以下结论全部核对本机运行的 DSH `0.3.0-rc.4` 源码与 `docs/subsystems/*.md`，不凭记忆推断。

### 4.1 总体定位
DSH `0.3.0-rc.4` 原生提供 **60%–70%** 的基础设施底座（多视图槽位、工具 Schema 校验与持久化 `meta`、事件驱动投影与冷重启缓存、原生结构化追问、只读防火墙）；刻意**不提供**业务动态 UI 编排引擎、金融算子库与图表组件，这 **30%–40%** 由插件自研且恰好保证零外部依赖与离线底站同源复用。

### 4.2 界面侧（Frontend / Web Client）核验矩阵

| 能力 | DSH 真实接口 / 源码位置 | 支撑结论 | V6 接线与避坑要点 |
|---|---|---|---|
| 全屏画布与跨视图聚焦 | `conversation.view` + `ctx.uiConversation.views.register`（`dsh-client-ui-conversation/src/client/apply.ts:409-421`） | **强支持（须补注册 Definition）** | 实码确认：`openView(view, focus)` 仅在目标 View 的 Definition 声明 `accepts` 该 `focus.kind` 时生效。V5 仅注册了 slot 未注册 Definition；V6 需在 standalone 模式同步注册 `uiConversation.views` Definition，即可打通「聊天内工具卡 → 一键跳决策研判并聚焦该单」。注意：非 `conversation.view` 位置（右栏/SessionPanel）目前仍无全局 `selectView` API。 |
| 对话内动态摘要卡 | `tool.call.toolview`（`dsh-client-ui-tool`） | **强支持** | 直接升级现有 `src/client/toolview.ts`，识别 `block.meta.schemaVersion === 2` 的 `presentationSpec` 渲染 `density: 'toolview'`，刷新/回放 100% 复现。 |
| 右栏分屏与浮窗对照 | `sidebar.right.pane.tab` + `ctx.sidebarRight.openContent`（`docs/subsystems/sidebar-right.md`） | **强支持** | 支持 docked / split / float / fullscreen，承载 `density: 'sidebar'` 对比单子或分屏看原件。 |
| 参数歧义/缺项结构化澄清 | `dsh-tool-ask-user` / `dsh-user-questions`（已挂 `presets/deals.patch.yml`） | **强支持** | 单型模棱两可或关键数字缺失时直接调用原生单选/多选卡片，支持计时与延期续答（`userQuestions` 投影），绝不重复造弹窗。 |
| 聊天气泡底部的可选确认卡 | `dsh-action-cards` + `dsh-client-ui-action-cards` | **慎用 / 后置** | 可用于未来「确认沉淀为公司蓝图」动作；每回合限 1 张，只读会话拒绝写动作。DSH 内置 `create_personalized_page`（Creator 子代理现写插件代码）**不采用**：慢、非确定性、改写 profile 生态。 |
| 自定义 Markdown 代码块 | `conversation.chat.markdown.fence`（`hoc`, keyed by language） | **禁用作算账** | 虽原生支持渲染自定义 fence，但严禁让模型手写 JSON 算账，避免绕过 Host 确定性引擎。 |
| UI 原子与图表组件 | `dsh-client-ui-primitives` 仅含通用控件，无金融图表/沙盒；且本仓 `tools/build-plugin.ts` 限制 `ALLOWED_EXTERNAL = Set(['react'])` | **自研 8 积木** | 纯零依赖 React + SVG + `--dsw-alias-*` 令牌实现 8 积木，杜绝 iframe（`dsh-client-script-realm` 亦明确非安全沙盒）。 |

### 4.3 后台逻辑侧（Host / Tools / Session / Storage / Skills）核验矩阵

| 能力 | DSH 真实接口 / 源码位置 | 支撑结论 | V6 接线与避坑要点 |
|---|---|---|---|
| 工具三段契约与持久化 `meta` | `ToolDefinition.output.{schema, render, presentationMeta}`（`docs/subsystems/tools.md`） | **极强（核心枢纽）** | `output.schema` 支持 `oneOf` 判别联合校验 6 类单型；`output.render` 给模型看精简中文账本；`output.presentationMeta` 写入 `tool/result.meta` 持久化进会话日志，**`tool-result-pruner` 不裁剪 `meta` 且不占后续模型上下文 token**（须设严格体积上限如 ≤16KB）。 |
| 会话级画布实时推送与冷恢复 | `ctx.sessionProjections` + `sessionProjectionCache`（`docs/subsystems/session-projection.md`） | **极强** | 沿用零依赖 `{ parse }` duck-type schema（不引 `zod`），新增 `dealsCanvas` 投影（**必须设 `wire: { summary: false }`** 防止左侧会话列表膨胀），同步 fold `tool/result.meta.presentationSpec`，实时推给前端并自动落入持久化缓存。无需新增自定义 SessionEvent。 |
| 交互滑块实时重算 | 同源 `*-core.ts` 本地 BigInt vs `ctx.typert` RPC（`docs/subsystems/typert.md`） | **同源前端直算最优** | Typert 强绑定 Zod 与代码生成，与本仓零外依策略冲突；将 6 类 BigInt 算子放入零依赖 `src/engine/economics-core.ts` 同时编译到 Host 和 Client，拉滑块 **0ms 零延迟重算** 且与 Host 100% 同结果。 |
| 首页只读快照与原件路由 | `ctx.webServer.register` exact resource（`/deals-butler/snapshot`、`/deals-butler/evidence`） | **强支持** | 在现有快照每笔报价/商机节点上增挂 `presentationSpec`（保留旧字段完全向后兼容）。 |
| 持久化 KV 存储 | `ctx.storageDomain`（`dsh-storage-domain/src/index.ts:126` 仅调 `.parse()`） | **边界隔离** | 业务红线与单型蓝图仍明文留在 `<dataDir>/规则.json` 守只读透明度；`ctx.storageDomain` 未来最多只存非业务 UI 视图偏好。 |
| 行业研判技能 | `ctx.skills` 隔离目录（`docs/subsystems/skills.md`） | **强支持** | 避免拆 6 个 skill 撑大首轮 catalog，收口为 1 个路由 skill + `<skill_resources>` 按单型按需读取。 |
| PTC 代码执行 | `dsh-ptc-runtime` | **明确暂不启用** | 6 类封闭基底 + 组合子包已覆盖绝大多数场景，不开 PTC 可把执行面与安全评审收在最小边界。 |

---

## 五、正式落地建议分期（待用户评审底站后立卡授权）

1. **V6-Phase 1（引擎与离线契约）**：将原型验证过的 `economics-core.ts`（BigInt 6 类算子 + 3 段必中路由器 + `PresentationSpecV2` 编译器与白名单校验器）迁入 `packages/dsh-deals-butler/src/engine/`，补齐与 `quote-core.ts` 100% 同数回归、属性/边界测试与合同更新（`DATA-CONTRACT.md`）。
2. **V6-Phase 2（工具与会话投影）**：升级 `deals_quote` / 新增只读 `deals_analyze_deal` 工具，输出有界 `meta.presentationSpec`；Host 侧注册 `dealsCanvas` 投影（`summary: false`）并在 `/deals-butler/snapshot` 附挂预编译规格。
3. **V6-Phase 3（通用 8 积木渲染器与跨视图聚焦）**：客户端上线 8 积木通用渲染器，统一 `conversation.view`「决策研判」（补齐 `uiConversation.views` Definition 接收聚焦跳转）、`tool.call.toolview` 摘要卡、右栏分屏与首页抽屉；补全 `pnpm check` 与真实 harness / page 探针。

---

## 六、本阶段未验证边界

- 本文与 `prototype/presentation-engine-v6.html` 属于**离线研究与设计底站**，作为 V6 概念探索留档。
- 2026-12-21 实码红队审计发现离线原型存在 5 类正式落地前必须重塑的架构与算账缺口，已在下方 §七 固化为 **V6.1 正式落地定案** 并立卡 [2026-12-21-v6-adaptive-deal-economics-and-canvas.md](../../settled_issues/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)（用户已于 2026-12-21 授权直接落入 `packages/`，已结归档）。

---

## 七、V6.1 红队审计修正与正式落地定案（2026-12-21 拍板）

经对离线原型（`economics-core.ts`、`widgets.ts`、`samples.ts`）、现行插件与本机 `DSH 0.3.0-rc.4` 实码的逐行审计，正式落地 **严禁直接照搬原型 122 KB 单文件**，改按以下 6 项深模块契约实施：

1. **纯算子与呈现彻底分离（消灭 122 KB 膨胀与中文硬编码）**：
   - `src/engine/deal-finance-core.ts`：共享纯 BigInt 金融原语（去税、附加税、资金占用、安全范围与除零/负数护栏）。
   - `src/engine/deal-economics-core.ts`：6 类纯 BigInt 经济算子，**零 UI 文案、零中文硬编码**；#1 `fixed-delivery` 100% 委托 `quote-core.ts`（修掉原型 `personDaysHundredths` 100× 错显与缺失 `fundingDays` 杠杆）；#2 补齐净增值税流出与未付尾款/质保金现金流对账；#3 补齐附加税、真实年付/季付现金流节点与去重 `M12`；#4 统一闲置/替补成本含入资金占用并暴露 `人月规模`；#5 守住 `0 <= scrapRateBps <= 9500`、统一 NRE 不含税口径、把可变单台资金成本计入 `unitContrib` 使 `breakEvenQty` 严格不随批量漂移；#6 `composite` **真正递归调用 #1–#5 子包算子**（禁止写死 `[0]/[1]/[2]` 下标与 `+320 万/-80 万/+220 万` 常量），并消除交叉补贴跳变漏洞（只要盈利依赖未锁约子包，判定与主毛利一律按**实锁保证口径**计算）。
   - `src/engine/deal-canvas-core.ts`：紧凑规范化载荷 **`DealCanvasRecord`（`schemaVersion: 2`，实载 ≤ 2.5 KB，硬上限 8 KB，零 `fullText`）**，仅在 `tool/result.meta` 与 `dealsCanvas` 投影传输原始整数载荷、生效规则、宿主判定摘要、未知项与轻量证据引用；前端收到后同源 BigInt 0ms 重算滑块/矩阵/现金流，并通过 `locales.ts` 100% EN/ZH 双语渲染。
2. **反自欺通用兜底铁律（消灭「缺大头成本却标绿高毛利」陷阱）**：
   - `#6 general-fallback` 存在 `missingMajorCost` / 关键成本或收入未知时，主判定强制锁死 **`待核实`**，标尺显示不确定区间而非绿色过线；压力预留试算绝不把 `待核实` 静默升格为 `有条件接`/`能接`；仅当即使忽略未知项、已知上限也已跌破底线时才直接判 `不能接`；移除直播电商专属「退货/刷单」硬编码条款，改用通用资金/口径/止损护栏。
3. **废除脆弱正则解析，走「模型抽取 → `ask_user_question` 澄清 → 宿主确定性算账」**：
   - 保留 `deals_quote`（`schemaVersion: 1`）100% 向后兼容；新增只读工具 **`deals_analyze_deal`**（严格 `oneOf` 判别联合 schema、工作区 `createEvidenceChecker` 原文校验、收尾原样输出 `必须谈的条款：…`）；Host 注册零依赖 `dealsCanvas` 投影（`wire: { summary: false }`，保留最近 5 笔按 `callId` 索引，不污染 M1/M2 已核实台账）。
4. **8 积木精炼为 6 块老板零黑话双语积木 + 真正的双向零轴现金流图**：
   - 积木：`verdict-hero`、`threshold-ruler`、`lever-sandbox`、`structure-and-cashflow`（真实 0 轴：正现金向上绿、负垫资向下红）、`sensitivity-matrix`（矩阵单元严格保留当前锁约状态，全屏按需展开、ToolView/右栏隐藏）、`clause-and-evidence`（原地证据预览 + 一键回对话追问补缺）。
   - 全部老板可见文本纳入 21+ 项 `BOSS_BANNED_JARGON` 门禁（严禁 `BigInt`、`quote-core.ts`、`路由`、`Guaranteed Match`、`第 6 类`、`ask_user`、`.json`/`.csv`、`L0/L1` 泄漏）。
5. **DSH `0.3.0-rc.4` 原生跨视图聚焦跳转（零 hack）**：
   - 实码确认 `ToolCallTree.tsx:41` 仅向 `tool.call.toolview` 传递 `props.inspect()`（触发 `{ kind: 'tool-call', callId }`）；仅在 `shellMode === 'standalone'` 时动态注册 `uiConversation.views.register({ target: 'deals-session-desk', accepts: ['tool-call'], ... })`（共享模式立即注销，零干扰 `ui-trajectory`），点击紧凑 ToolView 的「展开完整沙盒 →」即原生聚焦对应 `callId`。
6. **不改 `presets/deals.patch.yml`**：
   - 仅升级现有 `presets/deals/skills/deals-quote-negotiation/SKILL.md`，不新增顶层 skill，不触碰 preset 声明。
