---
status: 待落地
opened: 2026-12-21
---

# V6.1：自适应单型经济引擎、`deals_analyze_deal` 与双语决策画布

> 立卡：2026-12-21 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented → `notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md`

**问题与期望结果：** 现行 `quote-core.ts` 与 `sandbox-view.ts` 仅覆盖「工程/集成固定价」5 字段表单；面对贸易背靠背、订阅/维保、按人月驻场、定制 OEM、软硬+运维混合大单或未知长尾单时既出现无关字段又丢掉真实死穴。期望在严守 V0.1 只读、零外部依赖、零黑话、100% EN/ZH 双语与向后兼容 `deals_quote` 的前提下，交付深模块 6 类 BigInt 经济核、确定性只读工具 `deals_analyze_deal`、`dealsCanvas` 会话投影（`summary: false`）、6 积木双语自适应画布，以及 DSH `0.3.0-rc.4` 原生 `tool.call.toolview` → `决策研判` 跨视图聚焦跳转。

**当前情况：** 2026-12-21 已完成 V6 离线原型红队审计与 V6.1 架构定稿（见 [V6 规格 §七](../research/v6-dynamic-presentation-engine/2026-12-21-v6-dynamic-presentation-engine.md#七v61-红队审计修正与正式落地定案2026-12-21-拍板)），并获用户明确授权直接落地 `packages/`（不改 `presets/deals.patch.yml`、不碰 `~/.dsh`、不自动提交推送）。

**未决问题：** 无；按先红后绿全流程落地并交独立反例走查与实机探针验证。

**下一步：** 按 `engine → tools → host → client → skill/docs/contract-map` 顺序推进，全部门禁与探针绿灯后归档并紧接实施连接器 Layer B Phase B1。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：全部算账为纯整数分/基点 BigInt，模型零心算。
  - [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：`deals_analyze_deal` 严格只读，绝不写回 `报价单.csv` 或污染 M1/M2 台账。
  - [浏览器端无状态报价沙盒与共享零依赖核心](../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)：`#1 fixed-delivery` 100% 委托 `quote-core.ts`，客户端 0ms 本地重算无状态且可一键回填草稿至对话。
  - [默认模型只读继承、用决策研判取代轨迹与工作台视觉升级](../../notes/implemented/architecture/2026-12-21-default-model-inheritance-and-workbench-elevation.md)：独立壳动态挂载 `deals-session-desk`，共享 profile 零污染。
  - [连接器接入、混合账本与双视角配置舱 Note](../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：守住 21+ 项老板层零黑话门禁与 EN/ZH 100% 对齐。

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

- 开始日期：2026-12-21
- 范围：按 [V6 规格 §七](../research/v6-dynamic-presentation-engine/2026-12-21-v6-dynamic-presentation-engine.md#七v61-红队审计修正与正式落地定案2026-12-21-拍板) 交付 V6.1 全部引擎、工具、Host 投影、双语客户端画布、技能与文档合同。
- 预期触及面：`packages/dsh-deals-butler/src/{engine,tools,host,client}/`、`packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md`、`tests/`、`probes/`、`docs/`、`notes/implemented/architecture/`（严禁修改 `presets/deals.patch.yml`）。

## 反例走查

（待实现完成后由独立非实现者子代理执行并填写。）

## 关闭条件

- 4 条验收标准全部 `pass` 且补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 持久决定落入 `notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md` 并通过 `pnpm notes:verify`；
- `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states` 全绿后归档。
