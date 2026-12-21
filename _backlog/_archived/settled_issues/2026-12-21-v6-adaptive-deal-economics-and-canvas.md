---
status: 已结
opened: 2026-12-21
---

# V6.1：自适应单型经济引擎、`deals_analyze_deal` 与双语决策画布

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)

**问题与期望结果：** 现行 `quote-core.ts` 与 `sandbox-view.ts` 仅覆盖「工程/集成固定价」5 字段表单；面对贸易背靠背、订阅/维保、按人月驻场、定制 OEM、软硬+运维混合大单或未知长尾单时既出现无关字段又丢掉真实死穴。期望在严守 V0.1 只读、零外部依赖、零黑话、100% EN/ZH 双语与向后兼容 `deals_quote` 的前提下，交付深模块 6 类 BigInt 经济核、确定性只读工具 `deals_analyze_deal`、`dealsCanvas` 会话投影（`summary: false`）、6 积木双语自适应画布，以及 DSH `0.3.0-rc.4` 原生 `tool.call.toolview` → `决策研判` 跨视图聚焦跳转。

**当前情况：** 2026-12-21 已完成 V6 离线原型红队审计与 V6.1 架构定稿（见 [V6 规格 §七](../research/v6-dynamic-presentation-engine/2026-12-21-v6-dynamic-presentation-engine.md#七v61-红队审计修正与正式落地定案2026-12-21-拍板)），并获用户明确授权直接落地 `packages/`（不改 `presets/deals.patch.yml`、不碰 `~/.dsh`、不自动提交推送）。

**未决问题：** 无；按先红后绿全流程落地并交独立反例走查与实机探针验证。

**下一步：** 按 `engine → tools → host → client → skill/docs/contract-map` 顺序推进，全部门禁与探针绿灯后归档并紧接实施连接器 Layer B Phase B1。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：全部算账为纯整数分/基点 BigInt，模型零心算。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：`deals_analyze_deal` 严格只读，绝不写回 `报价单.csv` 或污染 M1/M2 台账。
  - [浏览器端无状态报价沙盒与共享零依赖核心](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)：`#1 fixed-delivery` 100% 委托 `quote-core.ts`，客户端 0ms 本地重算无状态且可一键回填草稿至对话。
  - [默认模型只读继承、用决策研判取代轨迹与工作台视觉升级](../../../notes/implemented/architecture/2026-12-21-default-model-inheritance-and-workbench-elevation.md)：独立壳动态挂载 `deals-session-desk`，共享 profile 零污染。
  - [连接器接入、混合账本与双视角配置舱 Note](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：守住 21+ 项老板层零黑话门禁与 EN/ZH 100% 对齐。

## 方案与取舍

1. **纯算子与呈现分离**：拆分 `deal-finance-core.ts`、`deal-economics-core.ts`、`deal-canvas-core.ts`，彻底拒绝将原型 122 KB 含中文 UI 文案的单文件搬进 `src/engine/`；`tool/result.meta` 仅传紧凑规范化整数载荷（≤ 8 KB，零 `fullText`），客户端同源 0ms BigInt 重算并双语渲染。
2. **反自欺与数学正确性**：
   - `#1` 直连 `quote-core.ts`（修 `personDaysHundredths` 格式化与 `fundingDays` 杠杆）；
   - `#2–#5` 全补增值税/附加税、资金成本、真实现金流对账、除零/负值护栏与不随批量漂移的 `breakEvenQty`；
   - `#6 composite` 递归调用真实 #1–#5 子包算子，并强制用「实锁保证收益」守门消除交叉补贴跳变漏洞；
   - `#6 general-fallback` 在存在关键未知成本时锁死 `待核实` 与不确定区间，滑块预留永不静默升格为「能接/有条件接」。
3. **DSH `0.3.0-rc.4` 原生接线**：新增 `deals_analyze_deal`（不改 `presets/deals.patch.yml`），Host 注册 `dealsCanvas` 投影（`wire: { summary: false }`，保留最近 5 笔）；standalone 模式动态注册 `uiConversation.views.register({ target: 'deals-session-desk', accepts: ['tool-call'], ... })`，复用 `ToolCallTree` 原生 `props.inspect()` 一键直达。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 同步更新 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`OPERATIONS.md`、`CONTRACT-TEST-MAP.md` 合同指纹及 `deals-quote-negotiation/SKILL.md`，保持 `deals_quote` 与 `schemaVersion: 1` 100% 向后兼容 |
| 状态 | 覆盖 6 类单型全态、缺数 `待核实`、滑块脏输入/越界、复合单锁约翻转、未知 `schemaVersion` 降级、冷启动空态与 `dealsCanvas` 投影 5 条上限裁剪 |
| 边界 | 覆盖 `scrapRateBps >= 10000`、`vatRateBps <= -10000`、负价/零量、超 `MAX_SAFE_INTEGER`、8 KB `meta` 体积上限、路径逃逸/符号链接原文校验与 `oneOf` 非法载荷拒绝 |
| 多出口 | `#1` 与 `quote-core.ts` 同数零误差；`deals_analyze_deal` 文本账本、`tool.call.toolview` 紧凑卡、`dealsCanvas` 投影、`deals-session-desk` 全屏画布与右栏 `deals-sandbox` 共享同一 `deal-economics-core` 与 `deal-canvas-core` |
| 信任边界 | 只读工具不写盘不改 M1/M2 台账；原文摘录经 `createEvidenceChecker` 强制校验目录与符号链接；老板层全画布/ToolView 通过 21+ 项 `BOSS_BANNED_JARGON` 与 EN 零中文泄漏门禁；共享 profile 不挂载 `deals-session-desk` View Definition |
| 漂移 | `dealsMatter` 保持 `summary: true` 零膨胀，`dealsCanvas` 设 `summary: false`；`rules-core.ts` 与 `DATA-CONTRACT.md` 同步，`CONTRACT-TEST-MAP.md` 指纹与 `pnpm gate:negative` 锁定防回归 |

## 验收标准

1. **纯 BigInt 经济核正确性与零误差（Engine）**：`deal-finance-core.ts` 与 `deal-economics-core.ts` 零外部依赖、零浮点财务算术；`#1 fixed-delivery` 与 `quote-core.ts` 对 `BJ-2026-1201` 及邻接变体 100% 同数（含正确人天格式化）；`#2–#5` 全部通过增值税/附加税/现金流守恒、除零与负值拒绝、`breakEvenQty` 批量不变性断言；`#6 composite` 递归调用真实子包算子且消除交叉补贴跳变漏洞；`#6 general-fallback` 存在关键未知成本时严格保持 `待核实` 且压力预留不升格（仅已知上限已跌破底线时允许判 `不能接`）。
2. **紧凑规范化协议与工具/投影契约（Tools & Host）**：`deals_analyze_deal` 注册于 `deals` preset（零改动 `presets/deals.patch.yml`），拒绝未知/非法参数、校验工作区证据摘录、返回以 `必须谈的条款：…` 结尾的中文账本及 `schemaVersion: 2` 紧凑 `meta`（≤ 8 KB，零 `fullText`，含规范化整数输入可支持客户端 0ms 重算）；`deals_quote`（`schemaVersion: 1`）零回归；Host 注册 `dealsCanvas` 投影（`wire: { summary: false }`，零依赖 `{ parse }` schema，保留最近 5 笔按 `callId` 索引，支持完整 fold/replay 与错误隔离）。
3. **双语 6 积木画布、双向零轴现金流与原生跨视图跳转（Client）**：`tool.call.toolview` 渲染 `deals_analyze_deal` 紧凑摘要卡并经原生 `props.inspect()` 跳转 `deals-session-desk`；`deals-session-desk` 在 `standalone` 模式下动态注册/注销 `uiConversation.views` Definition（`accepts: ['tool-call']`），消费 `viewRequest` 聚焦对应 `callId` 并调用 `completeViewRequest()`，支持 6 积木交互 0ms 重算（含双向零轴现金流图、锁约一致敏感度矩阵、原地证据查看与「带回对话」草稿回填）；`shared` 模式零挂载零污染；EN/ZH 100% 键对齐且老板可见区通过 21+ 项零黑话与 EN 零中文泄漏门禁。
4. **文档、技能、合同指纹与全门禁探针（Gates）**：升级 `deals-quote-negotiation/SKILL.md`、同步 `DATA-CONTRACT.md` / `ARCHITECTURE.md` / `OPERATIONS.md` / `CONTRACT-TEST-MAP.md` 指纹，通过 `pnpm check`、`pnpm probe:harness`（含新工具与 `dealsCanvas` 投影在线验证）、`pnpm probe:page` 与 `pnpm probe:page:states`，并完成独立反例走查。

## 落地记录

**开工：** 2026-12-21；**完成：** 2026-12-21。按 [V6 规格 §七](../research/v6-dynamic-presentation-engine/2026-12-21-v6-dynamic-presentation-engine.md#七v61-红队审计修正与正式落地定案2026-12-21-拍板) 先红后绿完成全部深模块引擎、只读工具、Host 投影、双语 6 积木画布与 DSH `0.3.0-rc.4` 原生跨视图跳转：
- **红灯与回归证据：** 先写 `tests/engine/deal-economics.contract.test.ts`、`tests/tools/deal-analyze.tooling.test.ts` 与 `tests/client/deal-canvas.client.test.ts`（首跑因模块尚未存在/EN `万` 泄漏/共享模式按钮未隐藏/零证据打 `已证实`/空快照锚点崩溃/EN `待核实` 徽标与草稿键泄漏红灯），随后最小实现并经三轮对抗走查补齐全部边界回归，352/352 单元测试全绿。
- **DSH `0.3.0-rc.4` 原生实测核验：** `deals_analyze_deal` 已纳入 `deals` preset 与 `PRESET_BUILTIN_ALLOWLIST`（`presets/deals.patch.yml` 零改动）；Host 注册 `dealsCanvas` 投影（`wire: { summary: false }`，零依赖 `{ parse }` schema，保留最近 5 笔）；standalone 模式通过 `ctx.inject(['uiConversation'], ...)` 动态注册/注销 `uiConversation.views.register({ target: 'deals-session-desk', accepts: ['tool-call'], create: () => ({ empty: null, replace: () => null, apply: () => null }) })`，`DealsAnalyzeToolView` 在 standalone 模式经原生 `props.inspect()` 直达画布、在 shared 模式隐藏跳转按钮且零污染。

审查：通过 — 独立非实现者三轮对抗审计（首轮 2 P0 + 7 P1 + 5 P2、二轮 1 P0 + 3 P1 + 2 P2 全部先红后绿修复，三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`）

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-finance-core.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md",
    "packages/dsh-deals-butler/README.md",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "tests/engine/deal-economics.contract.test.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/client/deal-canvas.client.test.ts",
    "tests/tools/tooling.test.ts",
    "tests/host/session-projection.host.test.ts",
    "tests/client/client-module.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "tests/client/v2-session-toolview.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md"
  ],
  "criteria": [
    { "criterion": "1. 纯 BigInt 经济核正确性与零误差（Engine）", "result": "pass", "evidence": "tests/engine/deal-economics.contract.test.ts (9 tests: #1 quote-core cent-for-cent & formatPersonDays, #2 trade-epc VAT/cashflow conservation, #3 SaaS prepayment/unique milestones, #4 TM scaleBps & 1-month order, #5 OEM invariant breakEvenQty & scrapRateBps div-by-zero guard, #6 composite recursive sub-packages + uncertain-child propagation + MAX_MONEY_CENTS clamp, #6 general-fallback anti-self-deception & exVat:false & deriveConfidence)" },
    { "criterion": "2. 紧凑规范化协议与工具/投影契约（Tools & Host）", "result": "pass", "evidence": "tests/tools/deal-analyze.tooling.test.ts (4 tests: allowlist/read-only/concurrencySafe, workspace evidence verification, <=8KB schemaVersion 2 meta, 必须谈的条款结尾, unknown key rejection); tests/host/session-projection.host.test.ts & probes/harness-smoke.ts (dealsCanvas wire.summary=false, 5-entry cap)" },
    { "criterion": "3. 双语 6 积木画布、双向零轴现金流与原生跨视图跳转（Client）", "result": "pass", "evidence": "tests/client/deal-canvas.client.test.ts (standalone uiConversation.views.register accepts:['tool-call'] + shared dispose, shared hides canvas-inspect-jump, cold-start null snapshot + dealsMatter.anchorId safety, signed zero-axis cashflow, uncertain fallback ruler, single aria-selected tab, EN zero-CJK including 待核实 & buildSendToChatText, 30-term zero-jargon, callId patch reset); tests/client/client-module.test.ts (32 static official slots)" },
    { "criterion": "4. 文档、技能、合同指纹与全门禁探针（Gates）", "result": "pass", "evidence": "pnpm check (352/352 tests, strict tsc 0 errors, verify ok, gate-negative 16/16), pnpm notes:verify (26 notes), pnpm backlog:verify, pnpm probe:harness, pnpm probe:overlay, pnpm probe:page, pnpm probe:page:states, pnpm probe:v2 (4/4 browser E2E suites), pnpm probe:schedule, pnpm probe:dist all exit 0; git diff presets/deals.patch.yml empty" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm probe:schedule", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮对话驱动 deals_analyze_deal 选型与追问的端到端模型行为表现",
    "人类老板在真实浏览器中对 6 类单型双语画布的最终视觉、排版与业务理解签收",
    "6 类新增单型（#2–#6）的真实试点企业合同条款与账期业务口径校准"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `Adversarial Counterexample Reviewer`（`c4f50a95-b3a7-4bff-bfbb-c2a4f82dd15c`）与 `Round 2 Adversarial Reviewer`（`bd843103-bd80-4efb-92e7-6683d78d8d33`，含 Round 3 终审）
- **命令 / 核查面：** 逐行核对 `git diff 4639249` 全部 V6.1 改动文件与安装版 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-client-ui-conversation`、`dsh-client-ui-workspace`）真实类型与运行时行为，执行只读实码反例探针，并确认 `presets/deals.patch.yml` diff 为空、零外部 npm 运行时依赖、零浮点财务运算
- **结果：** 三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`；全部 20 项跨三轮捕获缺陷均已先红后绿修复并固化永久回归断言
- **发现与处置：** 首轮捕获并修复：冷启动空快照解引用（P0-1）、复合单未向上传播子包 `待核实`/未知项（P0-2）、shared 模式隐藏 `canvas-inspect-jump`（P1-5）、临时原文 404 冷静说明而非红错（P1-6）、复合单大额杠杆钳位 `MAX_MONEY_CENTS`（P1-7）、EN 标点/月单位（P2-1）、单激活 `aria-selected` Tab（P2-2）、1 个月 T&M 现金流标签顺序（P2-3）、`GeneralKnownCost.exVat === false` 剔税与 `deriveConfidence` 及截断提示（P2-4）；二轮捕获并修复：空快照伴随 `dealsMatter.anchorId` 时未回退至 `activeCanvas` 导致 `renderOverview()` 抛 `TypeError`（P0-1）、`buildSendToChatText` 拼出原始 `verdict.待核实` 键（P1-1）、`VERDICT` 缺少 `'待核实'` 导致 EN 徽标漏中文（P1-2）、多画布切换滑块 `patch` 跨单残留（P1-3）、`evalFixedDelivery` 零证据打 `已证实`（P2-1）；三轮全部复验通过
- **未覆盖：** 真实远端 LLM 多轮会话路由 `deals_analyze_deal` 准确率、真实试点企业业务口径校准与真人视觉签收

## 关闭条件

- 4 条验收标准全部 `pass` 且补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 持久决定落入 `notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md` 并通过 `pnpm notes:verify`；
- `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states` 全绿后归档。
