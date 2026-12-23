---
status: 已定性
opened: 2026-12-22
---

# 第三轮 bug 猎取：RE-31 动态五武器 × RE-51 工匠契约，按风险表面打满

> 状态：已定性 ｜ 问题：第一、二轮 160 张已修卡之后，怎样用 `classics-dynamic`（变异 / 差分蜕变 / PBT / Fuzzing / 特征）与 `classics-craft`（Tests-as-Data / 双投影 / 多 Runner / 三域保护 / Runner 反审）给本仓做第三轮只报不修的深度猎取，拿到至少 20+ 张 P0/P1 且每张都有确定性复现？ ｜ 消费者：用户 2026-12-22 直派（只报不修） ｜ 产出的卡：本轮 BUG 卡见 [_backlog/bugs/README.md](../../../bugs/README.md)（建卡时自动登记） ｜ 结论：8 条 lane 全部回传，共立 60 张卡（BUG-185–244：P1 23 / P2 37 / P0 0，全部 `排查中`），达到 ≥20 张 P0/P1 目标；18 条确定性缺陷已固化 `knownBug()` xfail，其余在卡内留确定性复现命令；未修任何产品源码。 ｜ 归档：2026-12-23

## 一句话计划

**不在已修过的缺陷品种上重复撒网；把上两轮留下的高复杂新表面，按「同一事实多出口差分、种子化属性、畸形输入、双投影丢字段、状态机、门禁反常探针」逐面打一遍。** 每条候选必须：当前 HEAD 可复跑 + 有合同/文档依据 + 已查 184 张归档卡不重复 + 写明影响面。只建 `排查中` 卡，不动产品源码，不顺手修。

## 基线（2026-12-22，本轮开工前）

- `pnpm check` exit 0：495/495 tests、xfail 0、verify 31 notes / 35 issues / 184 bugs / 13 methods / 21 contract rows、gate-negative 28/28。
- 第一轮 67 张（P0 1 / P1 12 / P2 54），第二轮 93 张（P0 1 / P1 43 / P2 49），均已归档且全绿。
- 结论：现有门禁足以证明"测试跑得过"，但前两轮反复证明**形状检查 ≠ 断言语义、真实边界 ≠ 测试假边界**。第三轮按"风险表面覆盖饱和"收口，不按凑数收口。

## 已覆盖到、不要重复报的表面（第二轮后现状）

- 跨出口投影 oracle（`projection-coverage`）、固定种子边界/属性（`property-boundary-guards`）、工具 lossless JSON（`tool-contract`）、连接器 400 步状态机（`connector-state-machine`）、六单型经济不变量（`deal-economics-invariants`）、守门边界矩阵（`guard-boundary-matrix`）、性能预算双轨（`performance-budget`）、DSH 真 `snapshotJsonValue` 契约（`probe:dsh-contract`）。
- `gate-negative` 28 条 mutation；`test-architecture` 的 knownBug / tests/repro / 命名扫描；`verification-current` 的 digest 与 counts。
- 第二轮已修（BUG-092–184）的具体缺陷：先 `ls _backlog/_archived/fixed_bugs/` 或 grep 主题词再立卡，**同题复发必须引用旧卡**。

## 第三轮优先风险面（按预期收益排序）

| 排名 | 表面 | 为什么现在最可能还有货 | 主武器 |
|---|---|---|---|
| 1 | `engine/deal-economics-core.ts` + `deal-finance-core.ts` + `deal-canvas-core.ts` + `quote-core.ts`（六单型、复合、资金成本、舍入） | V6.1 新算式 1781 行，第二轮一路单点修了 20+ 张；毗邻变体与不变量只补到了"已知反例"级 | 差分（quote ↔ analyze）、PBT 种子守恒/单调/邻界、舍入边界 |
| 2 | `engine/connector-mapping.ts` / `remote-cache.ts` / `ledger-signature.ts` / `session-evidence.ts` / `l1.ts` | 混合账本 B1/B1.5 新代码，映射/单位/仲裁/指纹交织；最近还在改 | 差分（CSV↔xlsx、映射前后）、畸形输入、字段同义不同出口 |
| 3 | `engine/session-matter-core.ts` / `deal-canvas-core.ts` / `tools/presentation-meta.ts` / `tools/render.ts` / `host/index.ts` | 8KiB 截断、hydrate 重算、callId patch、证据路由互相咬合；多出口同一事实 | 双投影（UI 文本 ↔ 状态）、跨出口 oracle、截断边界 |
| 4 | `client/connector-model.ts` / `session-fusion.ts` / `config-*-view.ts` / `session-desk-view.ts` / `deal-canvas-view.ts` | 有状态 client 只有 connector 一套状态机；刷新竞态、切换 tab、draft、hydrate 仅浅测 | 状态机序列、hook 运行时（`client-hooks.ts`）、双投影 |
| 5 | `checks/*` + `tools/*` + `tools/run-tests.ts` + `tests/helpers/*` | 测试基础设施 3.0 刚落地，`test-architecture` / `verification-current` / `contract-map` / 新 runner 全是新门禁 | **门禁自身的 mutation 探针**（临时副本上改坏，必须红） |
| 6 | `docs/design/*` 合同 × `docs/verification/CONTRACT-TEST-MAP.md` × `VERIFICATION.md` × skills | 合同声称—断言语义只剩形状；本轮可逐行对拍"这条断言真断到了吗" | Tests-as-Data 账 + 文档审计 |
| 7 | `probes/*` / `harness` / `dist` / `package.json` | 真实 DSH 边界、`probe:dsh-contract` 只验 6 个工具、TGZ/dist、隔离策略 | 真边界探针 + 工具链自测 |
| 8 | 真实页面（`probe:page:states` / `probe:v2` / `page-inspect` 夹具） | keyless 只证形状，页面状态矩阵只覆盖现有 4 fixture | e2e 探针 + 新状态夹具 |

## 表面 × 武器矩阵（`■` = 本轮主攻）

| 表面 | 差分/蜕变 | PBT/种子 | Fuzz/畸形 | 特征/三臂 | 双投影 | 门禁 mutation | 文档对拍 |
|---|---|---|---|---|---|---|---|
| 数值经济核 | ■ | ■ |  |  |  |  |  |
| 数据接入/解析 | ■ |  | ■ |  |  |  |  |
| 投影/证据/路由 | ■ |  | ■ |  | ■ |  |  |
| 客户端状态 | ■ | ■ |  |  | ■ |  |  |
| 门禁/工具链 |  |  |  | ■ |  | ■ |  |
| 文档/合同/skill |  |  |  |  | ■ |  | ■ |
| 真实 DSH/页面 | ■ |  | ■ | ■ | ■ |  |  |

## 八条猎取 lane（每条只读、临时脚本只进 `/tmp`、不改仓库）

| lane | 范围 | 具体切面（候选假设） | 出口证据 |
|---|---|---|---|
| L1 经济核 | `deal-economics-core.ts` / `deal-finance-core.ts` / `deal-canvas-core.ts` / `quote-core.ts` | 六单型边界：负数/0/超大、`scaleBps` 上界、`breakEvenQty` null、资金成本峰值、舍入邻居、composite 子包锁约、general-fallback 反自欺、quote↔analyze 同输入 | 同输入两出口差分；`p-1/p/p+1` 邻界；守恒/单调 |
| L2 数据接入 | `csv/xlsx/data/l1/connector-mapping/remote-cache/ledger-signature/snapshot/evidence/safe-path` | CSV↔xlsx 同表同值；重复表头/额外列/伪装 BOM/CRLF/引号；映射别名严格单命中、`__proto__`/constructor；单位 10000×；mtime/size 指纹碰撞；L1 封顶边界 | 固定夹具 + 随机种子；文件系统临时目录 |
| L3 投影/工具/路由 | `tools/*` / `host/index.ts` / `session-evidence.ts` / `evidence-view.ts` | `deals_*` 参数 schema 与实际读法；`presentationMeta` / render / snapshot / client 的同一事实；8KiB 截断丢证据；`evidenceRouteCompatible` 真假；query（`quarter`/`view`）解析；owner 边界 | 跨出口 oracle：一份输入所有出口同值；route 真实调用 |
| L4 客户端状态 | `client/connector-model.ts` / `session-fusion.ts` / `config-*-view.ts` / `session-desk-view.ts` / `deal-canvas-view.ts` | 同 id 刷新、edit→revert、reset、open/close；刷新竞态（慢旧响应覆盖新）；tab 切换草稿；hydrate 后再裁剪；callId patch | `client-hooks.ts` 的 mount/act/rerender；确定性时间推进 |
| L5 门禁/工具链 | `checks/*`、`tools/*`、`tests/helpers/*` | `test-architecture` 扫描绕过（多行/别名/模板）；`verification-current` digest 漏文件；`contract-map` 断言语义；`run-tests` 预算绕过；`bug:*` 取号/归档；`build-dist` 漏文件 | **在临时副本**上做 mutation：删断言/改字段，门禁必须 exit≠0；否则是候选 |
| L6 文档/合同审计 | `docs/`、`_backlog/` 契约账、skills、README/AGENTS 计数 | 文档声明 vs 实现：工具数、slot 数、字段名、上限、默认值、"已覆盖"是否真断到；`VERIFICATION` 数字与 `current-verification` 对不出 | 逐行核对 + 用脚本敲掉表项必红 |
| L7 真实 DSH/页面 | `probes/*`、`tools/harness.ts`、`package.json`、dist | `dsh-contract` 只验 6 工具；真实 model-visible 工具体 / schema / tools 列表与 snapshotJsonValue；`probe:page:states` 4 个 fixture 之外的状态；离线刷新/失败/空/超长；dist 安装面 | 真实隔离 DSH 探针运行、页面文本断言；不做人工视觉结论 |
| L8 跨出口差分 | 全链路：engine → tool → host route → snapshot → 客户端文案 / 投影 | 同一事实在 `deals_overview/deals_health/deals_quote/deals_analyze_deal/deals_canvas`、`/deals-butler/snapshot`、`dealsMatter`/`dealsCanvas` 投影、客户端视图是否同值、同方向、同 unknown | 用同一份输入串完所有出口，逐字段对比 |

## 证据门槛（缺一不立卡）

1. **可复跑**：本轮 HEAD 上一条确定性命令（`node --test …` 或 `/tmp/*.ts` 脚本）稳定复现；贴实际 exit 与关键输出。
2. **有依据**：引用 `docs/design/DATA-CONTRACT.md` / `EVIDENCE.md` / `ARCHITECTURE.md` / `OPERATIONS.md` / 现行测试的原文行（`path:line`），或用户可见的明确行为。
3. **去重**：`ls _backlog/_archived/fixed_bugs/ | grep <关键词>` + 在 `VERIFICATION.md` 中检索；确属新缺陷才建卡，同题复发在卡里引用旧 BUG。
4. **严重级可辩护**：P0=阻断主路径；P1=重要表面/常用路径给出错误结论、丢证据/状态、越权或核心口径错；P2=局部/低频/文案。宁低勿高。
5. **来源**：`contract`（定向脚本）／`audit`（文档对拍）／`toolchain`（门禁/构建自测）／`e2e`（真实页面/探针）／`gate`（既有门禁当场拦住）／`runtime`（真实使用）。一条卡只写一个主来源。
6. **确定性层**：在所属正式测试文件加 `knownBug('BUG-NNN', { expectError }, fn)`（修好 XPASS 自动红灯）；跨边界缺陷在卡的 `## 复现` 写参数化探针命令。**不创建 tests/repro、不修源码。**

## 本轮预算与停止条件

- 8 个只读 lane 并行 + lead 复跑/去重/建卡；每 lane 不要求凑数，只交候选。
- 目标：**至少 20 张 P0/P1**，上不封顶。达到 20 后继续把 8 个表面打完一轮；**风险表面覆盖饱和 + 连续一轮无新 P0/P1** 才停。
- 若最终 <20 张 P0/P1：如实写"实际 N 张"，不用降级/重复/猜测凑数；候选清单与未覆盖风险照实留档。
- 不做的：修任何产品代码、改 preset、写共享/全局 profile、创建 schedule、真实数据、真实模型、git commit/push。

## 结果（2026-12-22 本轮收口）

- 8 条只读 lane 全部回传（L1 经济核 / L2 数据接入 / L3 投影工具路由 / L4 客户端状态 / L5 门禁 / L6 文档合同 / L7 真实 DSH 页面 / L8 跨出口差分），lead 逐条复跑后建卡。
- 共立 **60 张**：**BUG-185–244**；**P1 23 张 / P2 37 张 / P0 0 张**，状态全部 `排查中`，未修任何产品源码、未改 preset。
- 确定性缺陷已按 3.0 架构用 `knownBug()` xfail 固化（18 条）：`tests/engine/economics-boundary.contract.test.ts`（BUG-185–194）、`tests/engine/intake-boundary.contract.test.ts`（BUG-195–200）、`tests/tools/evidence-route-verified.contract.test.ts`（BUG-201）、`tests/tools/analyze-boundary.contract.test.ts`（BUG-207）。未固化进 xfail 的候选在卡内 `## 复现` 写了当时的确定性命令与输出（客户端 / 门禁 / 真页面 / 文档类）。
- 高频根因：5 个单型「能接 + 必须谈条款」自相矛盾（BUG-186–190，同 BUG-166 规则残留）；time-material 等工期峰值放大（BUG-185）；general-fallback 未知经杠杆洗白（BUG-191）；L1 段落/重复 ID 使证据 skipped（BUG-196/197）；远端 L0 守卫整表阻断（BUG-198/199）；evidenceId 不含 verified（BUG-201）；viewRequest 聚焦寿命只有一帧（BUG-202）；规则 Tab 草稿清空（BUG-203）；缺口 null 显示 0 万（BUG-205）；门禁自身的 8 处形状漏洞（BUG-221–228）。
- 完整活跃列表见 [_backlog/bugs/README.md](../../../bugs/README.md)。本轮仍未做真实模型/真实公司数据/人工视觉，也未把 `pnpm check:full` 的全探针结果外推到这些面。

## 关联

- 第一轮 Retro：[2026-12-20-bug-hunt-round-one-retro](../bug-hunt-round-one-retro/2026-12-20-bug-hunt-round-one-retro.md)
- 当前验证记录：[current-verification.json](../../../../docs/verification/current-verification.json)
- 已修 184 张：[fixed_bugs/README.md](../../fixed_bugs/README.md)
