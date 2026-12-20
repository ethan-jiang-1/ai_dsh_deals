---
status: 已结
opened: 2026-12-20
---

# 会话融合-03：对象级智能续聊路由、首页↔会话双向回链与底表漂移灯

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)、[ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[EVIDENCE.md](../../../docs/design/EVIDENCE.md)、[CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md)、[ledger-signature.ts](../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts)、[host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) 与 [presentation-meta.ts](../../../packages/dsh-deals-butler/src/tools/presentation-meta.ts)

**问题与期望结果：** 当前首页简报与 `deals` 会话只有单向跳跃：首页卡片不知道某单是否已有核查会话，连续追问两个对象会撞在同一空白草稿槽；会话顶栏与右侧栏没有跳回首页对应卡片/沙盒的锚点与当前对象实时指标；几天后底表更新，老会话没有任何「底表已更新」提示，既容易误把旧数当现状，又不能静默篡改历史消息。期望建立对象级智能路由（续聊优先、永不锁死一对一、草稿自动泊车保护）、首页↔会话双向回链、右栏「本单账本」与非破坏性底表漂移灯（含真实 `quote-core.ts` 新旧 Delta 对比条）。
**当前情况：** 原型已完整表达该闭环（见 [03-active-session-evidence.png](../research/session-management-fusion/prototype/screenshots/03-active-session-evidence.png)、[04-drift-banner-12-20.png](../research/session-management-fusion/prototype/screenshots/04-drift-banner-12-20.png)、[05-brief-smart-router.png](../research/session-management-fusion/prototype/screenshots/05-brief-smart-router.png)）。实测 `12-17` vs `12-20` 对比复算输出 `880 万 → 925 万`、`180天 → 150天`、`8.86% → 13.31%`、`不能接 → 有条件接（已过底线）`，且旧消息原样保留。尚未获实施授权，未改正式代码或公开输出契约。
**未决问题：** ① 须获 [00 总计划](2026-12-20-00-session-fusion-plan.md) 对 `/deals-butler/snapshot` 与 `output.presentationMeta` 新增有界 `anchorId` / `anchorType` / `ledgerSignature` 的明确契约授权；② 进编码前必须先跑完两项隔离运行态实测（`sessions.create` 绕开单空白槽复用；`ctx.sessionProjections.register()` 能否接受零依赖 duck-typed `{ parse }` 校验器）。
**下一步：** 等待 `00` 获批与 [02](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) 完成后，先执行两项隔离技术实测并写回结论，再翻为 `待落地` 按 TDD/BDD 实施。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [会话桥接、presentationMeta 与右栏证据联动](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)：严格保持 `output.render` 原样纯净、`rows <= 8`、`evidenceChips <= 12`、摘录 `<= 160` 字符与 `evidenceRouteCompatible` 降级保护；继续使用 `ctx.sidebarRight.openContent` 打开证据标签，不用 `openTab`。
  - [单一公司数据目录](../../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)：仅在 `evidenceRouteCompatible === true` 时对比底表漂移与允许跳回首页对应卡片，外部/临时目录调用明确降级为不可跳回提示。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：已拍板要点与会话对象关系只作只读派生/会话内记录，不写回 CRM/财务或建立影子业务数据库。
  - [研究主文档 §五.1](../research/session-management-fusion/2026-12-20-session-management-fusion.md#51-配置与-host-侧原生能力)：`ProjectionDefinition` 要求 `ZodType` 校验器，与硬约束 4（禁外部运行时 npm 依赖）存在张力，须实测后决定走 duck-typed 或 owner-only Host 只读路由 `/deals-butler/session-matters`。

### 落地上下文与研究索引（开工必读）

- **研究与原型直达**：[00 总计划](2026-12-20-00-session-fusion-plan.md) · [研究题名页](../research/session-management-fusion/README.md) · [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§五 DSH 原生能力底座](../research/session-management-fusion/2026-12-20-session-management-fusion.md#五dsh-030-rc4-原生能力底座实盘盘点与-4-处上游边界) · [§七 反例预演](../research/session-management-fusion/2026-12-20-session-management-fusion.md#七反例与逃逸面预演7-类高危失败面与防线) · [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · 原型源码：[sessions-model.ts](../research/session-management-fusion/prototype/sessions-model.ts)（`isSessionDrifted` / `buildDriftComparisonReply`）· [app.ts](../research/session-management-fusion/prototype/app.ts) · 目标截图：[03-active-session-evidence.png](../research/session-management-fusion/prototype/screenshots/03-active-session-evidence.png) · [04-drift-banner-12-20.png](../research/session-management-fusion/prototype/screenshots/04-drift-banner-12-20.png) · [05-brief-smart-router.png](../research/session-management-fusion/prototype/screenshots/05-brief-smart-router.png)。
- **仓内现行文件与同步测试/探针**：[host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [presentation-meta.ts](../../../packages/dsh-deals-butler/src/tools/presentation-meta.ts) · [tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) · [home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts) · [evidence.ts](../../../packages/dsh-deals-butler/src/engine/evidence.ts) · [data-dir.ts](../../../packages/dsh-deals-butler/src/engine/data-dir.ts) · [toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) · [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [tooling.test.ts](../../../tests/tools/tooling.test.ts) · [host-route.test.ts](../../../tests/host/host-route.test.ts) · [v2-session-toolview.client.test.ts](../../../tests/client/v2-session-toolview.client.test.ts) · [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md)。
- **DSH `0.3.0-rc.4` 运行版一手源码位置**：`$DSH/node_modules/@deepseek-ai/dsh-api-session-controller/src/client/contract/sessions.ts`（L99 `ClientSessions.create` 待隔离实测）、`$DSH/node_modules/@deepseek-ai/dsh-session-projection/src/index.ts`（L561, L615 `sessionProjections.register`）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts`（L241–251 `connectBlank`）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/contract/slots.ts`（`conversation.session.header.actions` / `input.dock`）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-session-panel/README.md`（`conversation.session.panel.section`）。
- **上下游交接与已否决路线**：承接 [02](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) 的 Paste-to-Anchor 与 Draft Tray；向 [04](2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) 输出唯一共享会话派生 helper（含 `ledgerSignature`、`anchorId`、`anchorType`、`isSessionDrifted` 与活跃/待拍板/未读计数）。**严禁**：静默改写老会话数字、锁死「一单仅一条会话」、偷渡 `zod` 运行时依赖、用正则从自然语言反抠 `anchorId` 或在首页硬嵌聊天抽屉。

## 方案与取舍

1. **前置两项隔离运行态实测（先证真，后选型）：**
   - 实测 A：`sessions.create` / `uiWorkspace.startSession` 在唯一空白槽已有草稿时能否创建独立新会话而不覆盖原草稿。
   - 实测 B：`ctx.sessionProjections.register()` 能否接收零依赖 duck-typed `{ parse }` 对象并下发 `wire: { summary: true }` 至 `useSessions().byId[id].projectionValues`；失败则改走 owner-only Host 只读路由或纯客户端 `useSessions()` 派生，绝不引入 `zod`。
2. **最小有界契约扩展（须 `00` 授权，保持向后兼容）：**
   - `/deals-butler/snapshot` 增加确定性 `ledgerSignature`（基于已读来源文件标识/mtime/size、`asOf`、`quarter` 的短摘要）；
   - `deals_overview` / `deals_health` / `deals_quote` 的 `output.presentationMeta` 增加可选有界 `anchorId`、`anchorType`（`opportunity | quote | contract | week | none`）、`ledgerSignature`；`tool.call.toolview` 对缺字段旧历史会话 `schemaVersion: 1` 安全降级无崩溃。
3. **首页 ↔ 会话双向回链 + 对象级智能路由：**
   - **首页**：顶部轻量活跃汇总条（`活跃 N 条 · M 条待拍板 · K 条未读 · 直达待拍板 →`）、商机/报价/合同卡片反向徽标（`N 条核查 · 最近时间`）、底部顺手开口 `Quick-Ask` 条（复用 `02` 的 Paste-to-Anchor）。
   - **对象级智能路由浮层**：若目标对象已有近期未归档且非运行中会话，主推「继续上次核查（推荐）」，并列「新开独立议题」（永不锁死一对一）；如发起台存在未发草稿，自动泊车进 Draft Tray 并在浮层明示保护。
   - **会话顶栏回程锚点与右栏「本单账本」**：`conversation.session.header.actions` 挂载对象胶囊一键跳回首页高亮定位；`conversation.session.panel.section` / `sidebarRight` 展示对象 4 格实时指标、`asOf`/漂移提示、同对象关联会话与拍板要点（若当轮包含 `ask_user_question` 确认结论）。
4. **非破坏性底表漂移灯与 Delta 对比条：**
   - 当会话最后一次取数的 `asOf`/`ledgerSignature` 落后于当前快照且 `evidenceRouteCompatible === true` 时，在 `conversation.input.dock` 显示琥珀色提醒条（「底表已更新至 X，历史消息原样保留不篡改」）及「按新账本续问对比 / 新开独立推演」按钮；
   - 续问对比时，报价场景调用 `quote-core.ts` 在 `tool.call.toolview` 中渲染有界 `compareRows` Delta 条（含税价/垫资/真实毛利/接单结论变化）。
5. **不采用方案：** 不静默重算或覆写老会话的历史气泡数字（毁审计真相）；不强制锁死「一个商机只能一条会话」；不用正则从自然语言工具文本反抠 `anchorId` 或数字。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `output.presentationMeta` 与 `/deals-butler/snapshot` 字段变更属公共契约，须同步 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[EVIDENCE.md](../../../docs/design/EVIDENCE.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md) 与 [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md)。 |
| 状态 | 覆盖：无关联会话、1 条活跃会话、多条活跃会话（选最新非运行中）、运行中/待回答会话不强抢、无草稿/有草稿自动泊车、`asOf` 同日但文件内容变动（`ledgerSignature` 变化）、旧 `presentationMeta` 缺新字段、外部 `dataDir` 不兼容态。 |
| 边界 | `ledgerSignature` 在文件缺失/不可读时稳定降级且不抛错；`compareRows` 上限有界（`<= 4`）；历史消息数组不可变断言；同对象切换与 `Escape` 关闭右栏焦点恢复。 |
| 多出口 | `anchorId`、`anchorType`、`ledgerSignature` 由单一共享 helper 生成，补跨出口等价断言（Host 快照 === `presentationMeta` === UI 漂移判定）。 |
| 信任边界 | `/deals-butler/session-matters`（若采用）必须保持 owner-only 只读、零请求路径参数；不新增通用文件读取口；`evidenceRouteCompatible === false` 时禁止跨目录跳转与误报漂移。 |
| 漂移 | 同步 `tests/tools/tooling.test.ts`、`tests/host/host-route.test.ts`、`tests/client/` 与 `CONTRACT-TEST-MAP.md` 指纹及 Agent Note。 |

## 验收标准

1. **两项隔离实测落档：** 记录 `sessions.create` 与 `sessionProjections` duck-typed `{ parse }` 的真实 CLI/隔离 harness 实测输出，选定并记录零依赖实现方案。
2. **契约纯度与向后兼容：** `output.render` 文本字节不变；`presentationMeta` 新字段有界且旧 `schemaVersion: 1` 缺字段历史消息正常渲染零报错；`ledgerSignature` 同日改表即可触发变更信号。
3. **双向回链与智能路由：** 单元/探针测试确认首页卡片显示准确关联计数、点击弹出「继续上次核查 / 新开独立议题」且未发草稿自动泊车进 Draft Tray；会话顶栏胶囊跳回首页准确高亮对应卡片。
4. **底表漂移非破坏性：** 改表后重开旧会话显示琥珀色漂移提醒条，点击「按新账本续问对比」产出真实 `quote-core.ts` Delta 对比行且**旧消息文本与数字逐字节未变**；`evidenceRouteCompatible === false` 时不误报漂移、不误跳。
5. **门禁通过：** `pnpm check`、`pnpm probe:harness`、`pnpm probe:page` 与 `CONTRACT-TEST-MAP.md` 校验全部退出 `0`。

## 落地记录

**开工：** 2026-12-20；**完成：** 2026-12-20。两项隔离实测通过：`dealsMatter` 零依赖 `{ parse }` 投影在真实 DSH `0.3.0-rc.4` `pnpm probe:harness` 中在线注册且无 error（`kind=general`，未引入 `zod`）；`openFreshDealsSession` 在存在非空 `prompt` 时通过 `sessions.create` + `pendingSeedPrompts` 新建独立会话避免覆盖被占用空白槽。完成 `ledger-signature.ts`（16 位 SHA-256，覆盖 `asOf`/`quarter`/20 个关键表与规则文件）、`presentation-meta.ts`（有界 `anchor*`/`verdict`/`ledgerSignature`，`output.render` 字节不变）、`toolview.ts`（`compareRows <= 4`）、`SmartRouterModal`、顶栏回首页锚点、`本单账本`、`HomeActivityBar`/`HomeQuickAskBar`/`MatterReverseBadges` 与非破坏性 Drift Banner。

审查：通过 — 独立非实现方反例走查 `Adversarial Verifier`；P1 #1/#2/#3/#4 与 P2 #1/#5/#6/#7 均已先红后绿修复

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "tests/tools/presentation-meta-fusion.contract.test.ts",
    "tests/host/session-projection.host.test.ts",
    "tests/engine/session-matter.contract.test.ts",
    "tests/client/session-fusion.client.test.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/design/EVIDENCE.md",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "criteria": [
    { "criterion": "两项隔离实测落档（sessions.create + 零依赖 sessionProjections）", "result": "pass", "evidence": "pnpm probe:harness (dealsMatter registered, kind=general); session-fusion.client.test.ts" },
    { "criterion": "契约纯度与向后兼容（output.render 不变、ledgerSignature 同日改表变号）", "result": "pass", "evidence": "presentation-meta-fusion.contract.test.ts + session-projection.host.test.ts" },
    { "criterion": "双向回链、SmartRouterModal 真实泊车防丢与 focusAnchorId 高亮计时", "result": "pass", "evidence": "session-fusion.client.test.ts + client/index.ts" },
    { "criterion": "底表漂移非破坏性（health->deal 归一、non-ISO 守卫、incompatible 隐藏）", "result": "pass", "evidence": "session-matter.contract.test.ts + session-fusion.client.test.ts" },
    { "criterion": "门禁与合同指纹通过", "result": "pass", "evidence": "pnpm check:full exit 0; pnpm verify exit 0" }
  ],
  "gates": [
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "node --test tests/tools/presentation-meta-fusion.contract.test.ts tests/host/session-projection.host.test.ts", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮会话下 tool.call.toolview compareRows 与 dealsMatter 实机流转",
    "原始资料/ 下除 来源状态.json 外的 .md/.txt 同日改动不计入 ledgerSignature（已在 EVIDENCE.md 显式说明）"
  ]
}
```

## 反例走查

- **执行者：** `Adversarial Verifier`（独立只读非实现方 `research` 子代理，`daeb5a0d-4d5d-4b7a-81ee-12366746f055`）
- **命令 / 核查面：** 审阅 `presentation-meta.ts`、`ledger-signature.ts`、`session-matter-core.ts`、`host/index.ts`、`toolview.ts`、`session-fusion.ts`、`client/index.ts` 与 DSH `dsh-session-projection`/`dsh-session`/`dsh-tool-ask-user` 源码
- **结果：** 捕获 4 个 P1（Hooks 顺序、`deals_health` `kind:'health'` 被丢弃、`SmartRouterModal` 虚假泊车提示与 Cancel/New 丢稿、`openFreshDealsSession` 复用占草稿空白槽丢 prompt）与 3 个 P2（`focusAnchorId` 计时器自取消、非 ISO `lastAsOf` 字典序比较、`ledgerSignature` 范围文档与 `setRefreshError`）；均已先红后绿修复
- **发现与处置：** `foldDealsMatterEvent` 将 `'health'` 归一化为 `'deal'`；打开路由即真实 `parkDraft` 并保存 `autoParkedDraftId`；`openFreshDealsSession` 优先 `sessions.create` + `pendingSeedPrompts`；`HomeView` 拆分 `focusAnchorId` 与 `highlightAnchorId` 效应并清理 scroll/clear 定时器；`isSessionDrifted` 先经 `parseIsoDate` 校验；`EVIDENCE.md` 明确 `ledgerSignature` 文件范围并重算指纹
- **未覆盖：** 真实多轮远端 LLM 会话下的端到端回放；`原始资料/` 非状态文件同日修改不在指纹范围

## 关闭条件

全部验收标准通过、独立反例走查无未解决 P0/P1/P2、`审查：` 行与 `json issue-evidence` 齐备、去向载体已更新且同步归档。
