---
status: 待落地
opened: 2026-12-29
---

# Wave 1B：客户端 / Host 现存缺陷修复、单源证据 Hook 与规范线型契约

> 立卡：2026-12-29 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — 落地后并入 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（支撑研究：[what-and-eval-root-mechanics-reset](../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part C & D](../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** `HEAD = 4943dd6` 的客户端与 Host 存在 Round 4 B1-3 新引入的 **P0 条件 Hook 崩溃**、多项 `session-store` 竞态/永久锁死、`cockpit-dock` 幻影 `archetypeId` 导致自定义条款全错标为 `fixed.terms`、4 套并行证据加载器、96 个 `src/client/` `*Like` 影子接口（全仓 165 个）、`host/index.ts` 点证据重扫全盘与大小写敏感 Origin 校验、21 份假 `client-hooks.ts` 测试，以及 L3「AI 代配顾问」假桩的诚实标注问题。本卡一次打穿客户端/Host 单源底座并做首批真 `Replace, Don't Layer` 测试替换。

## 已知与未决

- **Blocked by:** [01 快速诚实闭环与反剧场门禁](../_archived/settled_issues/2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md)（Wave 1B — **与 Issues 02 / 04 文件归属互斥，可并行**）。
- **文件归属（与 02/04 零重叠）：** `packages/dsh-deals-butler/src/client/**`、`packages/dsh-deals-butler/src/host/**`、`packages/dsh-deals-butler/src/engine/home.ts`（仅导出规范浏览器安全类型 `export type HomeSnapshot`，避免与 Issue 02 撞车）、`tests/client/**`、`tests/host/**`。
- **与 Issue 04 的细微衔接：** L3「AI 代配顾问」假桩（`connector-model.ts` 硬编码 `09:45` 用友假提案与假连接状态）位于 `src/client/`，归本卡诚实重标为「配置向导预览（演示样例）」并去除伪造实时聊天/远程试跑假象，避免与 Issue 04 抢改 `src/client/`。
- **授权边界：** 常规源码与测试修改；严守零外部运行时 npm 依赖、client 从 `window.__ModuleLoader__` 取 `react`、禁写全局 `~/.dsh`、禁改 `presets/deals.patch.yml`。

## 方案与取舍

### Behavioral What（`Current -> Desired`）

1. **单一非条件 `useEvidence` Hook + 修复 `session-store` 生命周期（P0 Bug #1 / P1 Bug #10 / P2 Bug #5）**：
   - `Current`：`InlineEvidenceViewer` 按 `sessionId` 条件切换两个 Hook 签名不同的加载器（React 崩溃风险）、重试后 `retryTick` 不随 `evidenceId` 重置导致永久破缓存；4 套并行证据加载器并存；`snapshot-lifecycle.ts` 共享 `inflight` abort 毒化、失败后 `lastLoadedAt > 0` 永久锁死 `ensureLoaded`、`forceRefresh` 忽略变化后的 `snapshotUrl`；`focusAnchorVersion` 只写零读；`loadEvidence` 中止卡死 `loading`、未 trim `scope`、cache key 漏 `asOf`/`quarter`；`pendingSeedDraftId` 双写残留。
   - `Desired`：在 `session-store/` 提供单一非条件 `useEvidence` Hook（兼容匿名/无 `sessionId` 作用域），替换全部 4 套并行加载器并删除 `evidence-load.ts`；key 包含 `(snapshotVersion, evidenceId, scope.trim(), asOf, quarter)`；中止后回滚 `loading`；`evidenceId` 变更重置重试态；`ensureLoaded`/`forceRefresh` 解耦调用方 `AbortSignal`、错误后允许重试、校验 `snapshotUrl` 一致性、`focusAnchorForSession` 校验 `focusAnchorVersion`；`pendingSeedDraftId` 仅存单一事实源。
2. **规范线型契约 `HomeSnapshot` / `SessionStore` 与修复 P1 Bug #11**：
   - `Current`：`src/client/` 堆积 96 个 `*Like` 影子接口（9 套 `HomeSnapshot`、6 套 `SessionStore`、5 套 `ReactLike`），多处丢弃 `| null` 或包含幻影字段（如 `cockpit-dock.ts` 读不存在的 `archetypeId`，把所有公司自定义条款误标为 `fixed.terms`）。
   - `Desired`：从 `engine/home.ts` 导出浏览器安全 `export type HomeSnapshot`，从 `session-store/index.ts` 与 `client-types.ts` 复用唯一 `SessionStore` 与 `ReactLike`；清除至少 ~70–80 个客户端 `*Like` 影子定义并修正 `cockpit-dock.ts` 的 `archetypeId`/条款映射（与引擎实际输出严格对齐）。
3. **修复 P2 客户端/Host 缺陷、浮点格式化泄漏与 L3 假桩诚实重标**：
   - `Current`：`host/index.ts` 每次 `scope=session` 证据点击重扫全盘 `buildHomeSnapshot` 且 `checkSameOriginPost` 大小写/默认端口敏感；`config-bay-view.ts` `copiedBrief` 初值 `'idle'` 为 truthy 首屏显「已复制」；`deal-brief-drawer.ts` `runInlinePreset` 传 `historyBaseline=null` 且 `buildRoughQuote` 伪造 ¥5,000,000 报价；`config-hub-view.ts` 刷新丢 `?asOf`/`?quarter` 且状态分裂；`session-fusion.ts` 漏 `setDraft` deps、漏定时器清理、空 prompt 启动会话；`helpers.ts` `formatMoney(100.5)` 输出 `¥1.0.5`；`archetype-hub-view.ts` 产出 `-0`；`src/client/` 多处浮点 `/100`/`Math.round(bps/100)`；`connector-model.ts` 假装实时 AI 代配。
   - `Desired`：逐项修至确定性正确行为；`host/index.ts` 对 `scope=session` 证据先走内存 `findSessionEvidence` O(1) 读取（免全盘快照重扫，不因无关 CSV 错误 500）且 `checkSameOriginPost` 归一化 host 大小写与默认端口；客户端金额/基点格式化改走整数/BigInt 单一原语；L3 假桩去掉写死 `09:45` 伪装对话与假「已连接用友」，诚实标为「配置向导预览（演示样例）」。
4. **真 `Replace, Don't Layer` 测试替换（净删文件 >0）**：
   - 从 21 份 `client-hooks.ts` 假 Hook 测试与 39 份源码刮取测试中，优先迁移至少 **8 份**高频/高 `any` 文件到真 React 19 `renderToStaticMarkup` + 纯 `session-store` Seam 测试，**真删旧测试/旧 helper**（净减少测试文件数 >0，并压低 `tests/` `any` 计数）。

### Pre-Agreed Seams（附 1 行权衡）

- `createSessionStore` & 单一 `useEvidence` Hook（纯 Node / React 19 `renderToStaticMarkup`）：毫秒级真抓 Hook 规则与生命周期竞态；漏浏览器真实滚轮/聚焦（由 `pnpm probe:invariants` 兜底）。
- `host/index.ts` HTTP 路由句柄（内存 Host mock）：真抓 `scope=session` O(1) 隔离、Origin 大小写/端口与 CSRF；无需冷启 DSH。
- `pnpm probe:page` + `pnpm probe:invariants`：真 Chrome 验证抽屉、证据视图、亮暗对比、零异常与 reload 隔离。

### Out of Scope

- 不修改 `src/engine/` 业务算账/政策/工作流实现（归 Issue 02）或 `src/tools/`、`probes/behavior-eval/`（归 Issue 04）。
- 不强制一次性清零全部 21 份 `client-hooks.ts`（本卡先真替换 ≥8 份并确保 `test-architecture.ts` 阻止新增；剩余纳入后续按需 Strangler）。
- 不将 L3 配置向导接入真实外部 LLM API（须独立产品授权）。

### 落地执行计划

1. 为 P0 #1、P1 #10/#11、P2 #5/#12 与 Host 缺陷先写最小失败红测。
2. 先收敛 `session-store/`（单一 `useEvidence` + 生命周期修复 + 单源 `pendingSeedDraftId`）与规范类型导出，再批量清客户端 `*Like` 与 P2 缺陷 + Host 路由修复 + 假桩诚实重标。
3. 真替换 ≥8 份 `client-hooks`/源码刮取测试并删旧文件；跑 `pnpm check` + `pnpm probe:page` + `pnpm probe:invariants`；独立双轴审查后原子提交。

## 逃逸面清单

| 逃逸面 | 结论 / 计划证据 |
|---|---|
| 合同 | `HomeSnapshot` / `SessionStore` 与真实 Host/Engine 载荷单源对齐，消除幻影字段与丢失 `| null` |
| 状态 | 消除条件 Hook、中止卡死 `loading`、共享 `inflight` abort 毒化、失败锁死 `ensureLoaded`、双 `pendingSeedDraftId` |
| 边界 | `scope.trim()`、`asOf`/`quarter` 入 key、`formatMoney` 安全整数守卫、`-0` 归一化、空 prompt 拦截 |
| 多出口 | 抽屉、右栏、证据工作台、会话融合共用同一 `useEvidence` 与 `format` 原语 |
| 信任边界 | `checkSameOriginPost` 严格校验同源（仅归一化大小写与标准端口 `:80`/`:443`）；不放宽 owner-only/CSRF |
| 漂移 | 客户端 `*Like` 净减 ≥60 个；假 `client-hooks.ts` 测试文件净减 ≥8 个 |

## 真实面

- `tests/client/**`、`tests/host/**`（真 React 19 `renderToStaticMarkup` + 纯 store + HTTP 路由）。
- `pnpm probe:page` + `pnpm probe:invariants`（真实隔离 Chrome 验证 7 条物理不变量、亮暗双主题、零异常、证据视图与抽屉 Escape 焦点归还）。
- **未验证边界**：真人最终视觉审美与可用性签收；真实企业远程 MCP 连接器（仍属 Layer B 授权门）。

## 验收标准

1. **P0 #1 修复 & 门禁绿**：`session-desk-view.ts` 及全仓客户端零条件 Hook 调用（Wave 0 `no-conditional-hook-call` 绿）；`InlineEvidenceViewer` 在 `sessionId` 从 `undefined` 切到非空及反向切换时零异常；重试一次后切换 `evidenceId` 恢复命中缓存。
2. **P1 #10 & P2 #5 修复**：单测红→绿覆盖全部 6 项竞态（共享 `inflight` 某方 abort 不毒化另一方、失败后 `ensureLoaded` 可重试、`forceRefresh` 响应变化后 `snapshotUrl`、`focusAnchorVersion` 过期不返旧锚点、中止 `loadEvidence` 不卡 `loading`、带空白 `scope` 与不同 `asOf`/`quarter` 缓存隔离、连续两次 `setPendingSeedPrompt` 不误删旧草稿）。
3. **P1 #11 & `*Like` 收敛**：删除客户端 ≥60 个冗余 `*Like`（含 `cockpit-dock.ts` 幻影 `archetypeId` 错标修复，自定义条款不再一律落为 `fixed.terms`）；`evidence-load.ts` 删除并统一收归 `session-store`。
4. **P2 #12 & Host 修复**：`host/index.ts` `scope=session` 证据命中 RAM 不触发全盘快照重扫、Origin 大小写与标准端口归一化通过；`copiedBrief` 首屏非已复制态；无金额不伪造 ¥5,000,000 报价；`config-hub-view` 保留 `?asOf`；`helpers.ts` 拒非安全整数；`archetype-hub-view` 不产 `-0`；`src/client/` 浮点 `/100`/`Math.round(bps/100)` 清零；L3 假桩不再显示伪造 `09:45` 对话与假连接状态。
5. **真替换测试**：至少迁移并删除 ≥8 份 `client-hooks.ts` / 源码刮取测试，净删测试文件 >0，`tests/` `any` 总数显著下降（低于 Wave 0 冻结基线 1,734）。
6. **真浏览器与审查**：`pnpm check`、`pnpm probe:page`、`pnpm probe:invariants` 全 exit 0；Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 未修 P0/P1）。

## 落地记录

- 准备就绪：2026-12-29（等待 Issue 01 落地及用户确认 A2 原子提交授权后，与 Issues 02 / 04 并行启动）。
- 预期触及面：`packages/dsh-deals-butler/src/client/**`、`src/host/**`、`src/engine/home.ts`（仅类型导出）、`tests/{client,host}/**`。

## 反例走查

- **执行者：** 待派独立 Fresh-Context 只读双轴子代理（`Spec ∥ Standards`）于落地收口时执行。
- **命令：** 待运行（`git diff` 对照本卡 AC + `CODING_STANDARDS.md`）。
- **结果：** 待执行。
- **发现：** 待执行。
- **未覆盖：** 真人视觉审美、真实企业远程 MCP 连接器。

## 关闭条件

- 全部 6 条验收标准均为 `pass` 并附红→绿命令、真浏览器探针与退出码。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`）并归档至 `_backlog/_archived/settled_issues/`。
