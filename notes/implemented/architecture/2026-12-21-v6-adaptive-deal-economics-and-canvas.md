# Agent Note: V6.1 自适应单型经济引擎、`deals_analyze_deal` 与双语决策画布

Status: implemented

## Problem

V1–V5 的报价算账与试算沙盒（`src/engine/quote-core.ts` 与 `src/client/sandbox-view.ts`）固定面向「工程/集成一口价」5 字段表单（含税报价 / 实施人天 / 质保年限 / 垫资天数 / 首付比例）。面对设备分销背靠背贸易、订阅/托管运维、按人月驻场、定制生产 OEM、软硬+运维混合大单或未知长尾新业务时，固定表单既产生无关字段噪音，又掩盖上下游账期错配、未锁约返点/运维交叉补贴、砍单 NRE 摊销等真实死穴。而离线 V6 原型将 6 类算子、中文呈现 JSON 与正则解析揉在 122 KB 单文件里，造成 100× 单位错、除零崩溃、混合单跳变漏洞、缺大头成本却在绿区展示高毛利幻觉、`tool/result.meta` 缺失原始整数载荷无法前端重算以及老板层黑话与中文硬编码泄漏。

## Decision

1. **纯 BigInt 经济核与双语声明式渲染彻底分离（`src/engine/deal-finance-core.ts` + `deal-economics-core.ts` + `deal-canvas-core.ts`）：**
   - 共享零依赖整数分/基点金融原语（去税、附加税、资金占用、安全范围与除零/负值护栏）。
   - 6 类封闭正交商业基底全用纯 BigInt 算账且零 UI 文案：`#1 fixed-delivery` 100% 委托 `quote-core.ts`；`#2 trade-epc` 按时间序节点对账净增值税与峰值垫资；`#3 recurring-saas` 按 `billingFrequency` 核算真实首年现金缺口与唯一时间节点；`#4 time-material` 支持 `scaleBps` 与一致口径闲置损耗计入资金占用；`#5 milestone-mfg` 守卫 `0 <= scrapRateBps <= 9500`、统一不含税 NRE 口径并将可变单台资金成本计入边际贡献，保证 `breakEvenQty` 严格不随 `orderQty` 漂移；`#6 composite` 递归调用真实 #1–#5 子包算子，只要含未合同锁约子包就强制按「实锁保证口径」守门消除跳变漏洞；`#6 general-fallback` 存在关键未知成本时主判定锁死「待核实」（仅已知上限已跌破底线时允许直接判「不能接」），压力预留滑块永不静默升格。
   - 线契约 `DealCanvasMeta`（`schemaVersion: 2`，硬上限 `8 KiB` UTF-8，零 `fullText`）只传输规范化整数输入、宿主判定摘要、未知项与轻量证据引用，客户端同源 0ms BigInt 重算并通过 `locales.ts` 100% EN/ZH 双语渲染。
2. **只读工具 `deals_analyze_deal` 与 `dealsCanvas` 会话投影（零改 `presets/deals.patch.yml`）：**
   - 在 `src/tools/tooling.ts` 注册只读 `deals_analyze_deal` 并加入 `PRESET_BUILTIN_ALLOWLIST`；使用 `createEvidenceChecker` 对工作区原文摘录做路径/符号链接与字面校验，输出以 `必须谈的条款：…` 结尾的中文账本与有界 `meta`；`deals_quote`（`schemaVersion: 1`）完全向后兼容；会话级测算不改写 `报价单.csv`，不污染 M1/M2 已核实台账。
   - Host 在 `ctx.inject(['sessionProjections'], ...)` 注册零依赖 `dealsCanvas` 投影（`wire: { summary: false }`，保留最近 5 笔按 `callId` 索引，绝不撑大侧栏会话列表）；`dealsMatter` 同步兼容折叠 `schemaVersion: 2` 以保持侧栏事项徽标联动。
3. **双语 6 积木画布与 DSH `0.3.0-rc.4` 原生跨视图聚焦跳转（`src/client/deal-canvas-view.ts` + `toolview.ts` + `session-desk-view.ts` + `cockpit-dock.ts`）：**
   - 客户端注册 `deals_analyze_deal` 的紧凑 `tool.call.toolview`（总计 32 个常驻官方 slot）与全屏 6 积木画布，含真实 0 轴双向现金流图（正现金向上绿、负垫资向下红）、反自欺不确定区间标尺与锁约一致敏感度矩阵；全部老板可见区通过 21+ 项零黑话门禁与 EN 零中文泄漏门禁。
   - 核对本机 `DSH 0.3.0-rc.4` `ToolCallTree.tsx:41` 仅向 `tool.call.toolview` 传递 `props.inspect()`（触发 `{ kind: 'tool-call', callId }`），仅在 `shellMode === 'standalone'` 时动态注册 `uiConversation.views.register({ target: 'deals-session-desk', accepts: ['tool-call'], ... })`（切回 `shared` 或卸载即刻释放，零干扰 `ui-trajectory`），在 `deals-session-desk` 消费 `viewRequest` 聚焦对应 `callId` 并调用 `completeViewRequest()`。
   - 仅升级现有 `presets/deals/skills/deals-quote-negotiation/SKILL.md`，不新增顶层 skill，不改 `presets/deals.patch.yml`。

## Alternatives considered

**直接把离线 V6 原型 122 KB `economics-core.ts` 迁入 `src/engine/` 并在 `tool/result.meta` 传预渲染中文 UI JSON。** 会导致客户端无法 0ms 重算滑块、破坏 EN/ZH 双语门禁、`fullText` 撑爆 16 KB/48 KB 预算并引入 4 类 P0 算账缺陷；拒绝。

**用正则文本解析器替代模型结构化抽取，或在 `dealsMatter`（`summary: true`）里塞入完整单型载荷。** 正则解析在真实口述/标书上极脆弱且易编造默认值；塞进 `dealsMatter` 会撑大侧栏每一行会话摘要；拒绝，改由模型抽取 + `ask_user_question` 澄清 + 宿主确定性校验与独立的 `dealsCanvas`（`summary: false`）投影。

**为 6 类单型新增 6 个顶层 skill 或修改 `presets/deals.patch.yml`。** 会撑大首轮 skill catalog 并触碰 preset 授权边界；拒绝，收口进现有 `deals-quote-negotiation/SKILL.md`。

## Consequences

- `src/engine/deal-finance-core.ts`、`deal-economics-core.ts`、`deal-canvas-core.ts` 成为多单型经济算账与有界画布契约的唯一零依赖 owner；`#1` 继续复用 `quote-core.ts` 零分差。
- `lib/client/index.js` 保持单文件零外部依赖打包（仅外部 `react`），EN/ZH 字典 100% 键对齐。
- 未验证边界：真实远端 LLM 多轮会话中调用 `deals_analyze_deal` 与 `ask_user_question` 的主观解释质量、真实企业非标多单型业务数据及人类老板视觉走查仍需实机与人工验证。
