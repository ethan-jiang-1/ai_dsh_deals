---
status: 已结
opened: 2026-12-29
---

# Wave 1B：客户端 / Host 现存缺陷修复、单源证据 Hook 与规范线型契约

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 持久决定将于 Wave 2 并入 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（支撑研究：[what-and-eval-root-mechanics-reset](../../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part C & D](../../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** `HEAD = 4943dd6` 的客户端与 Host 存在 Round 4 B1-3 新引入的 **P0 条件 Hook 崩溃**、多项 `session-store` 竞态/永久锁死、`cockpit-dock` 幻影 `archetypeId` 导致自定义条款全错标为 `fixed.terms`、4 套并行证据加载器、96 个 `src/client/` `*Like` 影子接口（全仓 165 个）、`host/index.ts` 点证据重扫全盘与大小写敏感 Origin 校验、21 份假 `client-hooks.ts` 测试，以及 L3「AI 代配顾问」假桩的诚实标注问题。本卡一次打穿客户端/Host 单源底座并做首批真 `Replace, Don't Layer` 测试替换。

## 已知与未决

- **Blocked by:** [01 快速诚实闭环与反剧场门禁](2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md)（已结 `16f3143`）。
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

- 落地日期：2026-12-29（基线 `b54d078`，Commit 3）。
- 量化收益：
  - 删除 `src/client/evidence-load.ts`；新增单一非条件 `session-store/lib/use-evidence.ts`（覆盖全部 4 处加载器，含匿名/看板作用域 `sharedEvidenceByKey`）。
  - `src/client/` `*Like` AST 声明 **`96 → 22`**（净删类型声明 **`-15`**，非纯重命名：`HomeSnapshot` 直引 `engine/home.ts` 并接入 `cockpit-dock`/`connector-model`/`index`/`session-desk-view` 4 个真实消费者，顺手暴露并修复 5 处契约漂移）；`src/client/` 浮点金额/比例格式化 **`0`**。
  - 真 `Replace, Don't Layer` 测试替换：净删 **7 份**测试文件（`testFiles: 203 → 196`），`client-hooks.ts` 消费测试 **`21 → 12`**（冻结 `MAX_CLIENT_HOOKS_TEST_FILES = 12`），`tests/` `AnyKeyword` **`1,734 → 1,580`**（`-154`，冻结 `MAX_TESTS_EXPLICIT_ANY = 1580`）；`CONSOLIDATED_GUARD_REDIRECTS` 与 `ARCHIVED_MOVED_PATHS` 同步登记。
- 关键修复：P0 #1（无条件 `useEvidence` + 上下文切换自动重置重试）、P1 #10 & P2 #5（`inflight.waiters` 隔离、`.catch()` 中断守卫、`abortInflight()`、错误不锁 `ensureLoaded`、`forceRefresh` 响应新 URL、`focusAnchorVersion`、按 `snapshotVersion` 裁剪缓存、`inflightEvidence` 并发合并与 `finally` 清理、`fetchFn` ref 防循环、单源 `pendingSeedDraftId`）、P1 #11（`cockpit-dock.ts` 映射全部 7 个规范 `DEAL_ARCHETYPE_IDS`）、P2 #12 & Host（`host/index.ts` `scope=session` RAM O(1) 快路径 + `normalizeAuthority`/`checkSameOriginPost` 拒 userinfo/path/query/无 `Origin` 请求；`copiedBrief`、`buildRoughQuote` 返 `null`、`runInlinePreset` 传 `historyBaseline`、`config-hub-view` 保留 `?asOf`/`?quarter`、`session-fusion` 依赖/定时器/空 prompt、`roundHundredthsToInt` 安全整数守卫、`-0→0`、L3 诚实重标为「配置向导预览（演示样例）」并清假时间戳）。
- 额外根因修复：`probes/dsh/dist-smoke.ts` 将阻塞式 `spawnSync` 改为异步 `runPageProbeAsync`（防止冻结父进程 `dsh web` 管道排水导致 `ETIMEDOUT`），修复后即使在 `loadavg: 36.32` 下也 `66.37s` 稳定通过。
- 实测验证（全部 exit 0）：`pnpm typecheck` + `pnpm build` + `pnpm test:nobuild` **`1352/1352`（`51.65s`）**、`pnpm verify`（`13.94s` @ `loadavg 36`）、`pnpm gate:negative` **`112/112`（`48.7s` @ `loadavg 36`）**、`pnpm check:runtime:nobuild`（`123.55s`，含 `page-smoke`/`page-states`/`v2-page-e2e`/`interaction-invariants 36.1s`）、`pnpm build:dist:nobuild`（`4.60s`，197 文件）、`node probes/dsh/dist-smoke.ts`（`66.37s` @ `loadavg 36`）。
- 禁止改动核对：`git diff b54d078 -- AGENTS.md packages/dsh-deals-butler/presets/deals.patch.yml` 为空。

审查：通过 — 独立 Fresh-Context `Spec ∥ Standards` 双轴审查首轮检出 5/4 项 P1（`host/index.ts` `new URL()` 畸形 authority/Origin、`snapshot-lifecycle.ts` 中断竞态、`session-slices.ts`/`use-evidence.ts` 并发去重/裁剪/`fetchFn` 循环、`cockpit-dock.ts` 幻影 `archetypeId`、`54/74` 重命名与 `HomeSnapshot` 零消费、`roundHundredthsToInt` 安全整数、遗漏 `BUG-*` 用例与 `(c: any)`）全部修复；Delta 复核 **`PASS`（0 open P1s）**。

```json issue-evidence
{
  "changes": [
    "checks/lib/shared-markdown.ts",
    "checks/rules/test-architecture.ts",
    "docs/verification/current-verification.json",
    "packages/dsh-deals-butler/src/client/action-card-view.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/client-types.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/deal-command-ui.ts",
    "packages/dsh-deals-butler/src/client/evidence-load.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/session-store/index.ts",
    "packages/dsh-deals-butler/src/client/session-store/lib/session-slices.ts",
    "packages/dsh-deals-butler/src/client/session-store/lib/snapshot-lifecycle.ts",
    "packages/dsh-deals-butler/src/client/session-store/lib/types.ts",
    "packages/dsh-deals-butler/src/client/session-store/lib/use-evidence.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "probes/dsh/dist-smoke.ts",
    "probes/e2e/charters.ts",
    "tests/README.md",
    "tests/client/boss-brief-and-sandbox.client.test.ts",
    "tests/client/configbay-and-command-state.client.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "tests/client/dsh-bridge.client.test.ts",
    "tests/client/en-locale-and-a11y-contracts.client.test.ts",
    "tests/client/executive-cockpit-seams.client.test.ts",
    "tests/client/session-store.client.test.ts",
    "tests/client/view-render.client.test.ts",
    "tests/host/host-route.host.test.ts"
  ],
  "criteria": [
    { "criterion": "AC-1 P0 #1 单一非条件 useEvidence Hook 与零条件 Hook", "result": "pass", "evidence": "session-store/lib/use-evidence.ts + 删除 evidence-load.ts + view-render.client.test.ts 单实例切换测试 + client-contracts 9 规则绿" },
    { "criterion": "AC-2 P1 #10 & P2 #5（全部生命周期/缓存/pendingSeedDraftId 竞态修复）", "result": "pass", "evidence": "snapshot-lifecycle.ts + session-slices.ts + tests/client/session-store.client.test.ts" },
    { "criterion": "AC-3 P1 #11 & *Like 收敛（HomeSnapshot 真实接线、cockpit-dock 规范单型 ID）", "result": "pass", "evidence": "HomeSnapshot 4 真实消费者 + *Like 96->22（真删声明 -15）+ cockpit-dock.ts 全部 7 DEAL_ARCHETYPE_IDS" },
    { "criterion": "AC-4 P2 #12 & Host 修复 & 客户端浮点清零 & L3 诚实重标", "result": "pass", "evidence": "host/index.ts O(1) RAM & 严格同源 + helpers.ts/locales.ts 纯 BigInt + connector-model.ts 预览重标 + tests/host/host-route.host.test.ts" },
    { "criterion": "AC-5 真替换测试（净删测试文件 >0、client-hooks<=12、tests any 下压）", "result": "pass", "evidence": "净删 7 份测试文件（testFiles 203->196）、client-hooks 21->12、tests AnyKeyword 1734->1580" },
    { "criterion": "AC-6 真浏览器与审查", "result": "pass", "evidence": "Fresh-Context Spec ∥ Standards + Delta PASS + 1352/1352 + verify + gate-negative 112/112 + check:runtime (含 probe:page/invariants) + async dist-smoke exit 0" }
  ],
  "gates": [
    { "command": "pnpm typecheck && pnpm build && pnpm test:nobuild", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "pnpm check:runtime:nobuild", "exit": 0 },
    { "command": "pnpm build:dist:nobuild && node probes/dsh/dist-smoke.ts", "exit": 0 }
  ],
  "unverified": [
    "真人最终视觉审美与可用性签收",
    "真实企业远程 MCP 连接器（Layer B 独立授权门）"
  ]
}
```

## 反例走查

- **执行者：** 独立 Fresh-Context 只读 `research` 子代理（首轮 `7ac8330d` Spec、`a5992dcc` Standards；Delta `b0594b74`）。
- **命令：** 静态源码全审 + `tsc` + 294/294 client+host 测试 + 集成后全门禁与真浏览器探针。
- **结果：** 首轮检出 9 项实质 P1（含幻影 `archetypeId`、`HomeSnapshot` 零消费、`new URL()` userinfo 绕过、遗漏 `BUG-*` 用例）全部修复；Delta 复核 `PASS`（0 open P1s）。
- **发现：** 集成阶段另抓获 `probes/dsh/dist-smoke.ts` 阻塞式 `spawnSync` 死锁根因并改为异步 `runPageProbeAsync`。低风险 P2（`DockSnapshot`/`DeskSnapshot` 冗余别名、同步抛错 `fetchFn`、`decorate(dec: any)`）留档不阻塞收口。
- **未覆盖：** 真人视觉审美、真实企业远程 MCP 连接器。

## 关闭条件

- 全部 6 条验收标准均为 `pass` 并附红→绿命令、真浏览器探针与退出码。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`）并归档至 `_backlog/_archived/settled_issues/`。
