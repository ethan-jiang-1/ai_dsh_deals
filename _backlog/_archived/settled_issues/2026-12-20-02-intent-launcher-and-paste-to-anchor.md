---
status: 已结
opened: 2026-12-20
---

# 会话融合-02：新会话活议题发起台、粘贴即识别与待发便签（Draft Tray）

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)、[session-matter-core.ts](../../../packages/dsh-deals-butler/src/engine/session-matter-core.ts)、[session-fusion.ts](../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[session-bridge.ts](../../../packages/dsh-deals-butler/src/client/session-bridge.ts) 与 [locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts)

**问题与期望结果：** 即使默认预设改为 `deals`，空白会话仍像通用空白聊天框——没有业务脉搏、没有最急起手式、没有对象锚定器，老板贴一段客户压价微信还要重头解释背景；另一方面，[session-bridge.ts](../../../packages/dsh-deals-butler/src/client/session-bridge.ts) 的固定套话前缀 `请用「生意管家」只读…` 让侧栏标题严重撞脸，唯一空白草稿槽迫使子页暴露工程下拉框 `draftMode: keep/append/replace`。期望借助 DSH 官方空白页槽位把新会话改造成轻量化「活议题发起台」，提供一行活脉搏、至多 3 枚动态急事筹码、纯 BigInt 粘贴即识别即时试算预览、无缝贴合输入卡底缘的「待发便签（Draft Tray）」及对象前置自然标题（同时严格保留 `/deals-weekly` 行首触发）。
**当前情况：** 交互设计已通过 Round 3 离线原型验证（见 [sessions-model.ts](../research/session-management-fusion/prototype/sessions-model.ts)、[01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png)、[02-paste-to-anchor-light.png](../research/session-management-fusion/prototype/screenshots/02-paste-to-anchor-light.png) 与 [10-mobile-390.png](../research/session-management-fusion/prototype/screenshots/10-mobile-390.png)）。实测粘贴 `935万/质保3年/垫资150天` 可实时调用真实 [quote-core.ts](../../../packages/dsh-deals-butler/src/engine/quote-core.ts) 预览 `14.18%(有条件接)` 与 `1,600人天` 压力值 `5.78%(不能接)`。尚未获实施授权，未改正式代码。
**未决问题：** 依赖 [01](2026-12-20-01-session-shell-defaults-and-search.md) 及 [00 总计划](2026-12-20-00-session-fusion-plan.md) 决策 #3（留在原生 Hero 改造为发起台 vs 自定义分流页）与决策 #4（`EmptyHero` 主标题暂未开放 slot 的兼容取舍）。
**下一步：** 等待 `00` 获批与 `01` 完成后翻为 `待落地`，按 TDD/BDD 先补失败单测与客户端测试（红），再逐项实现并实机 `probe:page` 复核。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [客户端无状态报价沙盒](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)：允许在客户端打包零依赖 `quote-core.ts`；本卡粘贴即时试算预览直接复用该内核，禁止手抄第二套毛利公式。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：`parseWanToCents` 必须用纯 BigInt 解析整数分并校验上下界，禁止浮点金额运算。
  - [会话桥接、presentationMeta 与右栏证据联动](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)：本卡升级 `buildQuoteHandoffPrompt` / `buildDealHandoffPrompt` 文案与 Draft Tray，须保留原有 `dataDir` 一致性校验与只读约束。
  - **DSH `/deals-weekly` 行首触发硬约束**：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/apply.ts`（约 L557）要求命令触发 `/` 处于行首（`position: 'leading'`），故周检预填严禁在 `/deals-weekly` 前加中文标签。
  - **Hero 占位符已核实**：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/InputBar.tsx` L500 确认可编辑态空白 Hero 经过 `conversation.input.placeholder` chain slot；非 `deals` 会话必须返回 `null` 放行。

### 落地上下文与研究索引（开工必读）

- **研究与原型直达**：[00 总计划](2026-12-20-00-session-fusion-plan.md) · [研究题名页](../research/session-management-fusion/README.md) · [§1.2 触发场景](../research/session-management-fusion/2026-12-20-session-management-fusion.md#12-老板发起对话的-3-种真实触发场景不是只有一种) · [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§3.2 二三轮增量](../research/session-management-fusion/2026-12-20-session-management-fusion.md#32-二轮深度推敲增量已在可交互-html-原型中具象表达) · [§5.2 官方槽位矩阵](../research/session-management-fusion/2026-12-20-session-management-fusion.md#52-client-侧-11-组官方槽位矩阵) · [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · 原型源码：[sessions-model.ts](../research/session-management-fusion/prototype/sessions-model.ts) · [app.ts](../research/session-management-fusion/prototype/app.ts) · 目标截图：[01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png) · [02-paste-to-anchor-light.png](../research/session-management-fusion/prototype/screenshots/02-paste-to-anchor-light.png) · [10-mobile-390.png](../research/session-management-fusion/prototype/screenshots/10-mobile-390.png)。
- **仓内现行文件与同步测试/探针**：[session-bridge.ts](../../../packages/dsh-deals-butler/src/client/session-bridge.ts)（`buildQuoteHandoffPrompt` / `buildDealHandoffPrompt` / `RhythmView` `draftMode`）· [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts)（`en`/`zh` 双语对称）· [sandbox-view.ts](../../../packages/dsh-deals-butler/src/client/sandbox-view.ts) · [quote-core.ts](../../../packages/dsh-deals-butler/src/engine/quote-core.ts) · [tools/build-plugin.ts](../../../tools/build-plugin.ts) · [client-module.test.ts](../../../tests/client/client-module.test.ts) · [v2-session-toolview.client.test.ts](../../../tests/client/v2-session-toolview.client.test.ts) · [v2-seven-gaps-ui.client.test.ts](../../../tests/client/v2-seven-gaps-ui.client.test.ts)（L139, L206 传 `draftMode`）· [hunt-client-fixes.client.test.ts](../../../tests/client/hunt-client-fixes.client.test.ts)（L47 传 `draftMode`）· [v2-page-e2e.ts](../../../probes/v2-page-e2e.ts)。
- **DSH `0.3.0-rc.4` 运行版一手源码位置**：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx`（L151 `conversation.hero.brand.mark`，L157 `headline` 无 slot）、`ConversationContent.tsx`（L158, L194 `input.dock`, L226 `hero.frame`）、`InputBar.tsx`（L500 `input.placeholder`）、`apply.ts`（L557 附近 `/deals-weekly` 行首触发）。
- **上下游交接与已否决路线**：承接 [01](2026-12-20-01-session-shell-defaults-and-search.md) 的专属壳与隔离守卫；向 [03](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) 输出可复用的 `parseWanToCents`、泛化 Paste-to-Anchor、`previewPastedQuote`、`Draft Tray` 泊车机制与对象前置标题。**严禁**：硬编码演示 ID、照搬 `buildSimulatedReply` 假回复、`root.replaceChildren()` 或在 `/deals-weekly` 前加中文标签。

## 方案与取舍

1. **空白 `deals` 会话官方槽位改造（全部对非 `deals` 会话返回 `null` 礼貌放行）：**
   - `conversation.hero.brand.mark`：用生意管家账本图标替换默认 34px 鲸鱼标；
   - `conversation.input.placeholder`：改为业务化占位符（`问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要…`）；
   - `conversation.input.dock`（仅空白 `deals` 会话）：一行实时脉搏（直读 `/deals-butler/snapshot`）、最多 **3 枚**动态急事筹码（源自 `crossBrief.priorityAlerts`，零演示 ID 硬编码；`DATA_EMPTY`/`DATA_DIR_NOT_FOUND` 时展示冷启动接入引导）与可选对象锚定器；
   - `conversation.composer.dock`：单行克制账本状态条（`当前账本 YYYY-MM-DD · 演示/真实 · 只读不写回`）。
2. **Paste-to-Anchor 实时识别 + BigInt 即时试算预览：**
   - 输入/粘贴文本时匹配当前快照商机、报价与逾期合同，点亮可取消的「已关联账本」胶囊（同词命中时报价优先）；
   - 当锚定对象为报价且文本包含万元/质保年数/垫资天数时，实时调用 `quote-core.ts` `evaluateSingleQuote` 渲染紧凑预试算条（原毛利 → 试算毛利与结论 + 历史人天偏低时的压力提醒），绝不阻塞输入焦点。
   - **重要分寸**：预试算仅作参考提示，不绕过会话内工具调用与原文证据校验。
3. **待发便签（Draft Tray）取代 `draftMode` 工程下拉框：**
   - 无缝贴合输入卡底缘，用户跨对象跳转或主动点「暂存便签」时将未发送草稿泊车，支持 1 键「召回」或「丢弃」，零覆盖、零 `keep/append/replace` 工程术语；同步从 `RhythmView` 退休面向老板的 `draftMode` 下拉框（底层桥接仍保留默认非破坏保护参数供兼容测试）。
4. **对象前置自然标题（兼顾命令触发）：**
   - 报价与商机预填文案改为对象名/ID 置前（消除 `请用「生意管家」只读…` 撞脸）；
   - `/deals-weekly` 保持行首位置不动，确保技能命令触发器 100% 可识别。
5. **不采用方案：** 不把首页重卡片完整复制进新会话（挤压首屏输入框）；不自建独立假聊天框替代原生 `InputBar`（会丢失附件、`/`、`@`、打断与排队能力）；不引入任何浮点万元解析。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 遵守 `quote-core.ts` 单源与只读文案边界；确认 `/deals-weekly` 行首位置兼容；不改 `presets/deals.patch.yml` 与后端工具 schema。 |
| 状态 | 覆盖：空数据冷启动（零演示字样泄漏）、加载中、快照失败、非 `deals` 会话放行、有/无待发便签、自动识别与手动取消关联、多报价切换与移动端 390px 换行。 |
| 边界 | `parseWanToCents` 测 `0`/负/超长小数/中段 `万`/超大整数/空串/多数字并存（取首枚且可编辑）/质保 `0..20`/垫资 `0..3650`；长粘贴文本不丢输入焦点、不卡顿。 |
| 多出口 | 即时试算毛利/结论/压力值直接调用 `quote-core.ts`；与报价沙盒及 `deals_quote` 工具卡做差分等价断言，零影子算术。 |
| 信任边界 | 急事筹码与锚定器严格来自当前 `/deals-butler/snapshot` 返回，零演示 ID 硬编码；粘贴文本仅作本地只读匹配与草稿数据，不触发任何发送/写回/外部请求。 |
| 漂移 | 同步现有 `tests/client/` 中对旧 `draftMode` 下拉框与旧 `buildQuoteHandoffPrompt` 前缀的断言，以及双语 `locales.ts` 中英词条。 |

## 验收标准

1. **空白 `deals` 会话呈现完整发起台：** 隔离 harness 实测一行脉搏、至多 3 枚动态急事筹码、业务化占位符与单行只读底栏正常渲染，且在 `DATA_EMPTY` / `DATA_DIR_NOT_FOUND` 下零演示数据残留（不含 `江北机场`、`岚山港` 等硬编码）。
2. **非 `deals` 会话零污染：** 单元/探针测试确认在 `standard`/`chat` 等非 `deals` 会话下，`conversation.input.placeholder` 返回 `null`，`input.dock` / `composer.dock` / `hero.brand.mark` 不注入生意管家内容。
3. **Paste-to-Anchor 与 BigInt 试算正确：** 单测覆盖 `parseWanToCents` 边界与 `previewPastedQuote`，输出与 `quote-core.ts` `evaluateSingleQuote` 逐基点一致；可手动取消关联且输入焦点不丢失。
4. **Draft Tray 与命令触发：** 未发送草稿经暂存或跨页跳转可 1 键召回不丢失；`RhythmView` 不再暴露 `draftMode: keep/append/replace`；`buildQuoteHandoffPrompt` / `buildDealHandoffPrompt` 不再以套话 `请用「生意管家」只读` 开头，而 `/deals-weekly` 预填仍位于字符串第 0 字符。
5. **门禁与视觉通过：** `pnpm check`、`pnpm probe:page` 与 `390px` 移动端零横向溢出检查通过，浅/深色下无遮挡与对比度明显缺陷。

## 落地记录

**开工：** 2026-12-20；**完成：** 2026-12-20。先红后绿实现 `session-matter-core.ts`（`parseWanToCents`、`buildAnchorOptions`、`detectPasteAnchors`、`previewPastedQuote`）、`session-bridge.ts` 对象前置标题与退休 `RhythmView` `draftMode` 下拉框、`locales.ts` 中英 1:1 `fusion*` 词条、空白 `deals` 会话官方槽位发起台（含解决 DSH `0.3.0-rc.4` 空白 Hero 不挂载 `conversation.composer.dock` 的内联只读脚注）与 `Draft Tray`。

审查：通过 — 独立非实现方反例走查 `Adversarial Verifier`；P1 Hooks 顺序不变式与 P2 非报价误触发 `quotes[0]`/`dismissedAuto` 重置/`select()` fail-closed 均已先红后绿修复

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/engine/session-matter.contract.test.ts",
    "tests/client/session-fusion.client.test.ts",
    "probes/v2-page-e2e.ts"
  ],
  "criteria": [
    { "criterion": "空白 deals 会话完整发起台且空目录零演示泄漏", "result": "pass", "evidence": "pnpm probe:v2 (hasLauncher/hasAnchor/hasPreflight/deals-composer-dock + empty-dir deals-launcher-coldstart 零泄漏)" },
    { "criterion": "非 deals 会话零污染", "result": "pass", "evidence": "session-fusion.client.test.ts + placeholder select() 无 sessions 返回 null" },
    { "criterion": "Paste-to-Anchor 与 BigInt 试算等价（含 null 毛利不强转 0%）", "result": "pass", "evidence": "session-matter.contract.test.ts + probe:v2" },
    { "criterion": "Draft Tray、退休 draftMode 下拉、对象前置标题与 /deals-weekly 行首", "result": "pass", "evidence": "session-fusion.client.test.ts" },
    { "criterion": "门禁与 390px 零溢出通过", "result": "pass", "evidence": "pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "node --test tests/engine/session-matter.contract.test.ts tests/client/session-fusion.client.test.ts", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真人老板在真实长微信/纪要文本下的粘贴手感与浅/深色人工视觉走查",
    "英文模式下引擎返回的原始中文结论/阶段/followPrompt 仍沿用既有未翻译边界"
  ]
}
```

## 反例走查

- **执行者：** `Adversarial Verifier`（独立只读非实现方 `research` 子代理，`daeb5a0d-4d5d-4b7a-81ee-12366746f055`）
- **命令 / 核查面：** 审阅 `session-matter-core.ts`、`session-fusion.ts`、`session-bridge.ts`、`locales.ts` 与 `tests/client/session-fusion.client.test.ts`
- **结果：** 捕获 Hooks 顺序违反（P1 #1）、非报价文本含「万」误落 `quotes[0]` 及 `grossMarginBps: null` 误转 `0%`（P2 #2）、`dismissedAuto`/`manualAnchorId` 不重置（P2 #3）及 `select()` 缺 `sessions` 返回 `true`（P2 #4）；全部已先红后绿修复
- **发现与处置：** 所有 hook 移至组件顶部无条件调用；仅 `effectiveAnchor.type === 'quote'` 才调 `previewPastedQuote`，显式缺失 `quoteId` 返回 `null`、`null` 毛利显示 `'—'`；切换会话或清空草稿重置 `dismissedAuto`；`select()` 缺 `sessions` 返回 `null`
- **未覆盖：** 真实浏览器浅/深色手工视觉验收与真实长纪要粘贴体感

## 关闭条件

全部验收标准通过、独立反例走查无未解决 P0/P1/P2、`审查：` 行与 `json issue-evidence` 齐备、去向载体已更新且同步归档。
