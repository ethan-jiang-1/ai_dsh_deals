---
status: 已结
opened: 2026-12-19
---

# V2-02：老板第一分钟晨报与防自欺报价沙盒面板

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [src/client/](../../../packages/dsh-deals-butler/src/client/index.ts)、[src/engine/home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts)、[客户端无状态报价沙盒 Note](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)、[v2-brief-sandbox.client.test.ts](../../../tests/client/v2-brief-sandbox.client.test.ts) 与 [v2-page-e2e.ts](../../../probes/v2-page-e2e.ts)

**问题与期望结果：** 现行 V0.1 首页仅按静态三问顺序展示只读简报，缺少跨模块交叉决策排序、动态毛利红线可视化与实时谈判筹码试算，也未提供浅/深双主题定制工作台与冷启动引导。期望把 [prototype-v2](../research/boss-first-minute/prototype-v2/README.md) 经六轮对抗打磨的老板晨报与防自欺报价沙盒迁入 `packages/dsh-deals-butler/src/client/`，全部使用 DSH 原生 slot 与 `--dsw-alias-*` 语义 token，不自建 iframe 或第二套 Web 壳。
**当前情况：** 执行顺序 `02 / 04`（见 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md)），依赖 [V2-01](2026-12-19-01-v2-quote-core-shared-engine.md)。离线原型已通过 16 张真实截图目视签收及 Chrome CDP 几何/焦点守卫，但尚未迁入正式插件，也未在真实 DSH 0.3.0-rc.4 页面中验证双语字典、非抢占启动与多状态 fixture。
**未决问题：** 无阻塞拍板项（2026-12-19 已明确：`报价单.csv` 增加可选列 `商机ID`、缺省按唯一 `项目===商机名称`+客户匹配且歧义降级 `null`；多报价保持列表并支持切换沙盒目标单；动态 `0..3` 警报零演示 ID 硬编码；`overview.collections.items` 结构化逾期明细；顶栏提供浅/深主题切换调 `ctx.theme?.setTheme`）。
**下一步：** 待 `01` 完成后先写红灯测试 `tests/client/v2-brief-sandbox.client.test.ts` 与 `tests/engine/home.test.ts`，再实现跨表聚合与模块化客户端 UI 并跑通 `probe:page` / `probe:page:states` / `v2-page-e2e.ts`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)：本卡引入基于 `quote-core.ts` 的无状态本地试算沙盒（明确标注 `沙盒试算中 · 原报价未改动`，绝不持久化或冒充正式报价），须同步更新/新增对应架构 Note 记录这一边界演进。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：UI 严禁手写浮点算钱，只调用 `quote-core.ts` 与 Host 快照。
  - [证据原文按 ID 从只读 Host 路由提供](../../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md)：根面板无天然 session，继续沿用面板内停靠原文工作台调用 `/deals-butler/evidence`；会话级 `ctx.sidebarRight` 留给 [V2-03](2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md)。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不放尚未兑现的假按钮（本卡不含「发会话」按钮或将之标为 `03` 后接入，不放假发送入口）。
- **范围边界：** 不改 `presets/*.patch.yml`、不改 `deals_*` 工具输出 schema、不接外部连接器、不伪造演示数据（演示胶囊严格由 Host 显式 `demo` 事实驱动，不按路径猜）。

### 执行输入与研究定位（防上下文丢失）

| 类别 | 链接与定位 |
|---|---|
| 研究与蓝图 | [蓝图 §1.2 六大方向失误（避坑清单）](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#12-六大方向性失误为什么前作不能作为-v2-产品方向) · [§三 DSH 原生蓝图](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§四 第三轮视觉终审](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第三轮视觉红蓝终审捕获与修复实录逐张目视-8-张真实截图) · [§四 第四轮深度自审](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) · [DSH UI 能力调研（§1/§3/§6/§7）](../research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md#1-主面板与侧栏) |
| 原型参考与避坑 | [prototype-v2/cross-links.ts](../research/boss-first-minute/prototype-v2/cross-links.ts) · [styles.ts](../research/boss-first-minute/prototype-v2/styles.ts) · [app.ts](../research/boss-first-minute/prototype-v2/app.ts) · [extract-snapshot.ts](../research/boss-first-minute/prototype-v2/extract-snapshot.ts) · [check/red-team-e2e.ts](../research/boss-first-minute/prototype-v2/check/red-team-e2e.ts)（`assertIconsBounded` / `assertTopbarNoClip` / `assertRulerNoOverlap` / `Escape` 焦点回归） · [避坑表](../research/boss-first-minute/prototype-v2/README.md#迁入正式插件对照与避坑表0104-执行必读)（**禁照搬**：假 `<aside class="sidebar">`、正则抠 `collections.evidence` 逾期单、`root.replaceChildren()`） |
| 视觉目标截图（8 张） | [v2-brief-light.png](../research/boss-first-minute/prototype-v2/screenshots/v2-brief-light.png) · [v2-brief-dark.png](../research/boss-first-minute/prototype-v2/screenshots/v2-brief-dark.png) · [v2-evidence-drawer.png](../research/boss-first-minute/prototype-v2/screenshots/v2-evidence-drawer.png) · [v2-quote-ruler.png](../research/boss-first-minute/prototype-v2/screenshots/v2-quote-ruler.png) · [v2-quote-sandbox.png](../research/boss-first-minute/prototype-v2/screenshots/v2-quote-sandbox.png) · [v2-quote-unsolvable.png](../research/boss-first-minute/prototype-v2/screenshots/v2-quote-unsolvable.png) · [v2-empty-coldstart.png](../research/boss-first-minute/prototype-v2/screenshots/v2-empty-coldstart.png) · [v2-brief-mobile.png](../research/boss-first-minute/prototype-v2/screenshots/v2-brief-mobile.png) |
| 仓内既有源码与测试 | [src/client/AGENTS.md](../../../packages/dsh-deals-butler/src/client/AGENTS.md) · [src/client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [src/engine/home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts) · [src/engine/overview.ts](../../../packages/dsh-deals-butler/src/engine/overview.ts) · [src/engine/quote.ts](../../../packages/dsh-deals-butler/src/engine/quote.ts) · [src/engine/health.ts](../../../packages/dsh-deals-butler/src/engine/health.ts) · [src/host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [tools/harness.patch.yml](../../../tools/harness.patch.yml) · [client-module.test.ts](../../../tests/client/client-module.test.ts) · [view-render.test.ts](../../../tests/client/view-render.test.ts) · [probes/page-states.ts](../../../probes/page-states.ts) |

## 方案与取舍

1. **DSH 原生壳与双主题双语：** 保持 `main` 面板（key `deals`）、`sidebar.panellist`、`sidebar.brand.*` 与非抢占 `selectPanel('deals')`；**绝不在 `main` 面板内重绘假 `<aside class="sidebar">`**（真实左栏由 `@deepseek-ai/dsh-client-ui-sidebar` 拥有，[tools/harness.patch.yml](../../../tools/harness.patch.yml) 已隐藏非必要宿主入口），子视图均在 `main` 面板内部组织。全部样式映射真实 DSH 14 个 `--dsw-alias-*` 语义 token + `--dsh-frame-top-clearance`（浅/深双主题对比度 ≥ 4.5:1）；所有固定 UI 文案进 `en`/`zh` 双语字典并通过 `tests/client/client-module.test.ts` 的 `t()` 全键校验。
2. **老板第一分钟首屏：** 经营眉线（UTC ISO 周数，不写死）+ 规则触发 3 列「今天先拍板这 3 件事」警报卡（交叉 M5 跌破底线 × M2 Pipeline 虚高 × 历史偏差、M1 头号缺口 × M2 红灯、逾期回款 × 临期签约）+ 轻量快捷跳转条（01/02/03）。「重新读取」触发真实重拉并更新时间戳。
3. **三问完整视图：**
   - **01 钱够不够（M1）：** 季度覆盖堆叠条、缺口单联动 M2 健康度与上周变动、回款计划与周变动双栏。
   - **02 哪单要出事（M2）：** 筛选全部关注 / 危险与观察 / 待核实，默认直出已核对原文摘录与证据芯片；缺表/空目录/未评估时绝不宣称「无风险」。注：现行 [src/engine/health.ts](../../../packages/dsh-deals-butler/src/engine/health.ts) `pipelineInflation` detail 仍含原始 `${increaseBps} bps`，UI 展示层可按自然百分比呈现；若修改 `health.ts` 原文，须同步核对 [tests/engine/health.test.ts](../../../tests/engine/health.test.ts)。
   - **03 这笔报价能不能接（M5）：** 基准账本 + `-10%..30%` 四段动态毛利标尺（含 `0% 盈亏线`、超界箭头与双层零重叠标签）+ 自然单位（万元/天/年/`%`）沙盒（4 项公式筹码与独立分组的首付比例现金流红线分离；低于历史中位数 15% 弹出防自欺历史人天压力护栏；脏输入红色阻断并标 `.stale` 禁用下游动作；分母 `<= 0` 显示 `无有限报价解` 诚实提示，零 `NaN`/`Infinity`/`¥0.00` 泄漏）。
4. **根面板停靠原文工作台：** 桌面 430px 停靠 / 窄屏抽屉 / 手机全屏，调用 `/deals-butler/evidence` 展示全文 `<mark>` 高亮、SHA-256 与同对象多证据切换；使用稳定目标标识（而非跨 render 脱离 DOM 的节点引用）在 `Escape` 关闭时精确恢复焦点。
5. **诚实空态、跨表通用关联与 Host 快照增量字段：** 首次空态/缺表下隐藏 `演示账本` 胶囊、隐藏演示季度与日期、跨区块零演示条目残留；`报价单.csv` 增加可选列 `商机ID`（缺省按唯一 `项目===商机名称` + 客户匹配，歧义降级 `null`）；多报价保持列表并支持切换沙盒目标报价；警报 `0..3` 条动态派生（零演示 ID 硬编码）；Host `/deals-butler/snapshot` 向后兼容新增 `effectiveRules`、`overview.collections.items` 结构化回款/逾期明细（关联已读 `合同.csv` 客户名，缺失时降级 `contractId`）与 `crossBrief`（`priorityAlerts` / `gapDealsJoined` / `closingSoonDeals` / `quoteOpportunityLinks`）。顶栏提供浅/深切换（调 `ctx.theme?.setTheme`，缺省跟随宿主主题）。
6. **不采用方案与归档纪律：** 不自绘 iframe、外部 HTML 外壳或假左侧栏（违反 client AGENTS 硬约束）；不在本卡抢先加入假「带入会话」按钮（留待 `03` 真正接通 `uiWorkspace.startSession`）。遵循根 `AGENTS.md`「`_backlog/_archived/` 历史不重写」，V2 UI/UX 演进记录追加到活跃 V2 文档或新建架构 Note（并同步更新 `src/client/AGENTS.md` 指向），**不修改** `_backlog/_archived/research/ux-ui-v1-prototype/`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 遵守 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md) client 约束、[DATA-CONTRACT.md](../../../docs/design/DATA-CONTRACT.md) M1/M2/M5 字段与 [EVIDENCE.md](../../../docs/design/EVIDENCE.md) 原文展示规则；新增快照字段同步 `DATA-CONTRACT.md` 与 `CONTRACT-TEST-MAP.md` 指纹。 |
| 状态 | 覆盖 6 态：demo 完整、空目录冷启动、缺商机表、缺报价表、首次加载失败重试、刷新失败变 stale（保留旧数据+显式警告）+ 沙盒脏输入态 + 无有限解态；由 `tests/client/view-render.test.ts`、`tests/client/v2-brief-sandbox.client.test.ts` 与扩展后的 `probes/page-states.ts` 固定检查。 |
| 边界 | `-10%` 以下/`30%` 以上标尺钳制与超界箭头、58 年高质保无有限解、负数/小数/7 位小数万元输入、390×844 窄屏、`Escape` 焦点恢复与 `EVIDENCE_NOT_FOUND` 降级保留摘录。 |
| 多出口 | 沙盒与基准账本共用 `01` 的 `quote-core.ts`；警报卡、跳转条与 M1/M2/M5 卡片全部从同一份 Host 快照派生，无第二套硬编码业务数字。 |
| 信任边界 | 面板只调用 `/deals-butler/snapshot` 与 `/deals-butler/evidence`（不传路径或 `dataDir`），所有原文摘录安全渲染为文本/受控 `<mark>`（禁止 `dangerouslySetInnerHTML` 注入未转义 HTML），零外部网络请求。 |
| 漂移 | 同步 `en`/`zh` 双语字典、活跃 V2 设计演进记录（或新建架构 Note，并同步更新 `src/client/AGENTS.md` 指向，不改 `_backlog/_archived/`）、`VERIFICATION.md#首页浏览器检查单` 与 `CONTRACT-TEST-MAP.md`（若 `DATA-CONTRACT.md` / `ARCHITECTURE.md` 变更）。 |

## 验收标准

1. **DSH 原生挂载与双语字典：** `tests/client/client-module.test.ts` 全绿（`main`、`sidebar.panellist`、`sidebar.brand.*`、非抢占启动、卸载重挂零重复、全部字面量与动态 `t()` key 双语对齐、零外部模块依赖）。
2. **首屏与沙盒确定性：** `tests/client/v2-brief-sandbox.client.test.ts` 与 `view-render.test.ts` 验证 3 列警报交叉联动、M1/M2/M5 全状态渲染、沙盒 4 筹码与首付红线分离、历史中位数 15% 防自欺压力护栏、脏输入阻断、无有限解零 `NaN`/`Infinity`/`¥0.00`、以及 `empty-dir` 零演示内容泄漏。
3. **非 demo 状态门与几何/焦点探针：** `pnpm probe:page` 与 `pnpm probe:page:states`（覆盖 `demo`、`missing-opportunities`、`empty-dir`、`missing-quotes`）退出 0；新增页面断言验证全页图标有界（`w <= 48 && h <= 48`）、抽屉开启顶栏零截断、毛利标尺标签零包围盒相交、390×844 零横向溢出、`Escape` 关闭原文工作台后焦点精确回到原触发芯片。
4. **架构 Note 与无假入口：** 修订或新增客户端无状态沙盒边界 Agent Note（`pnpm notes:verify` 退出 0）；无任何尚未实现的假按钮（如未接通的会话发送/外部连接器操作）。
5. **人工视觉边界明确：** 隔离 harness 浅/深色、390px 窄屏与键盘 Tab 走查若未由人完成，必须按 [VERIFICATION.md#首页浏览器检查单](../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 在 `unverified` 明确标注「视觉/无障碍待人工复核」。

## 落地记录

**开工：** 2026-12-19。**红：** 新建 `tests/client/v2-brief-sandbox.client.test.ts` 与扩展 `tests/engine/home.test.ts` 跑 `node --test` → exit 1（5 fail / 3 pass：缺 `isoWeekOf`、`rulerLayout`、`QuoteSandboxPanel`、`effectiveRules`、`crossBrief`）。

**变更：** `table-specs.ts`（可选 `商机ID`）、`quote.ts`（`opportunityId`）、`overview.ts`（结构化 `collections.items[]` 含客户与逾期天数）、`home.ts`（通用零硬编码 `crossBrief` 与 0–3 动态警报）；拆分 `src/client/{locales,styles,helpers,sandbox-view,evidence-workbench,index}.ts`（无顶层 `react` 导入，全部 `--dsw-alias-*` token 与浅深主题切换）；扩展 `probes/page-states.ts`（`missing-quotes`）与新增 `probes/v2-page-e2e.ts`；新增架构 Note 并同步 `DATA-CONTRACT.md`、`src/client/AGENTS.md`、`CONTRACT-TEST-MAP.md`。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 DSH 原生挂载与双语字典 | pass | `client-module.test.ts` 全绿（无假侧栏、非抢占启动、全键双语对齐） |
| 2 首屏与沙盒确定性 | pass | `v2-brief-sandbox.client.test.ts` + `home.test.ts` + `view-render.test.ts` 全绿 |
| 3 非 demo 状态门与几何/焦点探针 | pass | `probe:page`、`probe:page:states`（4 fixtures）、`probe:v2`（图标有界/顶栏防裁切/标尺上下标签零重叠/58yr/dirty `.stale`/`Escape` 焦点归还/390px/冷启动零泄漏）均 exit 0 |
| 4 架构 Note 与无假入口 | pass | [客户端无状态报价沙盒 Note](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)（`pnpm notes:verify` 绿）；无假开关 |
| 5 人工视觉边界明确 | pass | 浅/深色审美对比度、VoiceOver 与真人老板实景可用性列 `unverified` |

审查：通过 — 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，2026-12-19）；捕获 `12.5` 人天舍入、硬编码筹码与空客户兜底错链，均已修复并补测试与下排标尺防重叠探针。

**未验证边界：** 人工视觉/美学与浅深色对比度复核、VoiceOver/全键盘读屏与跨浏览器走查未执行。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/table-specs.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/AGENTS.md",
    "notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md",
    "tests/client/v2-brief-sandbox.client.test.ts",
    "tests/engine/home.test.ts",
    "probes/page-states.ts",
    "probes/v2-page-e2e.ts"
  ],
  "criteria": [
    { "criterion": "DSH 原生挂载与双语字典", "result": "pass", "evidence": "client-module.test.ts exit 0" },
    { "criterion": "首屏与沙盒确定性", "result": "pass", "evidence": "v2-brief-sandbox.client.test.ts + home.test.ts exit 0" },
    { "criterion": "非 demo 状态门与几何/焦点探针", "result": "pass", "evidence": "probe:page + probe:page:states + probe:v2 exit 0" },
    { "criterion": "架构 Note 与无假入口", "result": "pass", "evidence": "pnpm notes:verify exit 0" },
    { "criterion": "人工视觉边界明确", "result": "pass", "evidence": "视觉/无障碍待人工复核已单列 unverified" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 }
  ],
  "unverified": [
    "人工视觉/浅深色对比度、VoiceOver 与跨浏览器可用性走查",
    "真实客户业务数据表尚未提供"
  ]
}
```

## 反例走查

**执行者：** 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，非实现者）；日期 2026-12-19。

**命令与试过的输入/状态：** 查源码零硬编码演示 ID、测试歧义/无效 `商机ID`/空客户关联、干净数据 0 警报、58/85 年无解、脏输入 `.stale`、标尺钳制与 `12.5`/`0` 人天初始渲染、`empty-dir` 冷启动零演示泄漏、`DealArticle` 首按钮顺序与 `Escape` 焦点回收。

**结果：** 捕获 3 个 P2（`draftFromQuote` 将 `12.5` 舍入为 `13`、演示量级硬编码筹码、`home.ts` 客户名与空客户兜底错链）与探针缺口（未检底部标尺标签），全部修复并补断言。

**发现：** 无未解决的 P0/P1/P2。

**未覆盖：** 子代理未亲跑 Chrome 像素渲染；真人视觉/无障碍未做。

## 关闭条件

全部验收标准通过，`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states` 退出 0，架构 Note 与文档同步，非实现者反例走查与审查完成（未做的人工视觉/无障碍项如实列 `human-pending` / `unverified`），`去向` 换为 live Markdown 链接并与归档同变更。
