---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 E2：把 home 的重复读表接到 loadWorkspaceLedger 单源

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md)）

**授权：** 用户 2026-12-29 goal 直派「按第四轮计划逐切片落地」（Round 2 卷五 E2：单源真接线；不改公开行为）。本卡只动 `home.ts` 与几个 `run*` 的可选 `ledger` 预载入口、`ledger/lib/tables.ts` 的 slice/audit 小工具与对应测试；不改 `packages/` 公开行为契约、不动 `presets/`、不碰 `~/.dsh`、不新增依赖。

**问题与期望结果：** 单次 `buildHomeSnapshot` 之前把同一批表读多遍（旧路径 audit：`opportunities`/`contracts` 3×、`targets`/`receivables`/`history` 2×、`rules.json` 7×（audit 移入 loadRules 后的准确数）；Round 2 卷五 E2 要求先用它验证 `loadWorkspaceLedger` 这个死门面）。期望：**一次** `loadWorkspaceLedger` 读，全部视图复用；每张表（9 个）与 `rules.json` 恰好 1 次；行为与原来逐字节等价。

**当前情况：** `buildHomeSnapshot` 的 5 个消费者各自 `loadContext`/`loadRules`/`loadL1Sources`/`latestSnapshotBefore`，`loadWorkspaceLedger` 生产调用 0。已落本卡的实现与测试（下）；先红为在 `HEAD` 上 `withLedgerReadAudit` 未导出 → test 文件 exit 1。

**未决问题：** 无。

**下一步：** 复测 + 双轴审查 + 收口。

## 已知与未决

- 研究依据：[Round 2 卷五 §四 E2](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) · [Round 4 计划](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) 第 1 节 E2。
- 不重复：Round 1 只建了 `loadWorkspaceLedger` 门面未接线；本轮是它的第一次生产接线。
- 负知识边界：不做全仓单源大改；本卡不接 `sessionStore.loadEvidence`（B1-余）。

## 方案与取舍

**Behavioral What（`Current -> Desired`）**

- Current：给 `runOverview`/`runHealth`/`runQuotes`/`buildDealBoard` 不传预载时行为不变；`buildHomeSnapshot` 的内部读表为 2–3×。
- Desired：`buildHomeSnapshot` 调 `loadWorkspaceLedger` 一次（`includeL1:true, includeSnapshot:true`）+ `loadArchetypeBlueprints` 一次；四个 `run*` 通过可选 `ledger` 参数复用 `ledger.context` 的 slice、`hybrid`、`l1`、`snapshot`；`buildArchetypeProjection` 与 `runQuotes` 复用同一 `LoadedArchetypesBundle`；`LoadedContext.rulesOverrides` 承接 `loadRules().overrides`；新增 `withLedgerReadAudit` 读数与 `sliceLoadedContext` 等价切片。
- **Pre-Agreed Seam：** 既有 `loadWorkspaceLedger()`（不新建抽象）；新增可选参数 `ledger?: WorkspaceLedger` / `loadedBlueprints?: LoadedArchetypesBundle` 与 `withLedgerReadAudit` 仅为测试可读。权衡：能抓——读表的重复与行为差；会漏——内存/CPU 次生成本、跨请求缓存（不做）。代价——8 个源文件 + 1 个契约测。
- **Out of Scope：** 不改任何正确性口径；不缓存跨 snapshot 请求；不接 `sessionStore.loadEvidence`（B1-余）；不动 `presets/`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 公开函数签名只增可选参数；不传时走原 `loadContext` 路径 |
| 状态 | `withLedgerReadAudit` 用 AsyncLocalStorage，仅当前 async scope 计数；无跨请求全局缓存 |
| 边界 | `sliceLoadedContext` 对四组表切片的 JSON 等于 `loadContext` 全量载入（`tests/engine/home-single-source.contract.test.ts`） |
| 多出口 | 同一 `ledger.context` 服务 overview/health/quotes/dealBoard/archetypes；跨出口 oracle 全绿 |
| 信任边界 | 读路径不变（same `loadContext`/`loadL1Sources`）；零网络/零依赖 |
| 漂移 | `withLedgerReadAudit` 与 slice 只在 ledger 单 owner；不新增第二套读取器 |

## 真实面

无页面/模型可见面变化。真实面为仓库测试：`tests/engine/home-single-source.contract.test.ts`（读次数 9×1 + rules 1，slice 等价）、`home`/`cross-exit-oracle` 等既有契约测、`pnpm test`/`verify`/`gate:negative`。不涉及 DSH 挂载/页面/模型。

## 验收标准

1. **AC-1 · 每张表与 rules 恰好 1×**：`withLedgerReadAudit(() => buildHomeSnapshot(DEMO, { asOf: '2026-12-17' }))` 输出 9 个表计数均为 1、`audit.rules === 1`；测试 `tests/engine/home-single-source.contract.test.ts` 通过（旧路径为 2–3× / 7×）。
2. **AC-2 · 切片等价**：四组视图的 `sliceLoadedContext(ledger.context, names)` 与 fresh `loadContext(names)` JSON 完全相等。
3. **AC-3 · 行为不回退**：`pnpm typecheck`、`pnpm verify`、`pnpm test`、`pnpm gate:negative` exit 0；`home`/`overview`/`health`/`quote`/`deal-board`/`cross-exit-oracle` 既有测试全绿；零改 `presets/` 与 `~/.dsh`，零新依赖。
4. **AC-4 · 审查与记录**：Fresh-Context Spec ∥ Standards 双轴通过；同步 `docs/verification/VERIFICATION.md` + `current-verification.json`；归档本卡并把 research 的 E2 行标为已落。

## 落地记录

开工：2026-12-29。改动：`packages/dsh-deals-butler/src/engine/home.ts`、`overview.ts`、`health.ts`、`quote.ts`、`deal-board.ts`、`ledger/lib/tables.ts`、`ledger/io.ts`、`ledger/index.ts`、`policy/lib/blueprint-projection.ts`、`tests/engine/home-single-source.contract.test.ts`。

- **红：** 在 `HEAD` 上导入 `withLedgerReadAudit`（本卡新接口未存在）→ `node --test tests/engine/home-single-source.contract.test.ts` exit 1（1 fail）。
- **实现：** `loadWorkspaceLedger` 一次（`includeL1:true, includeSnapshot:true`）+ `loadArchetypeBlueprints` 一次（把 `legacyRules` 传入，消掉 blueprint loader 里的第 2 次 `loadRules`）；`runOverview`/`runHealth`/`runQuotes`/`buildDealBoard` 增可选 `ledger?: WorkspaceLedger`，`runQuotes` 另接 `loadedBlueprints`，`buildArchetypeProjection` 接 `loaded`；`sliceLoadedContext` 做 table/rules source 顺序切；`LoadedContext.rulesOverrides`；`withLedgerReadAudit`（AsyncLocalStorage，移到 `engine/read-audit.ts`，由 `loadRules`/`loadTable` 计数）给测试读数；`WorkspaceLedger.snapshotLoaded` 标记 + 未载入 snapshot 时回退 `latestSnapshotBefore`，以防 `ledger` 默认不带 snapshot 丢失周环比；`ledger.asOf`/`quarter` 与 options 不一致时 fail-closed。
- **旧路径读数（同一 audit 口径）：** tables `targets 2 / opportunities 3 / quotes 1 / interactions 1 / history 2 / contracts 3 / signals 1 / receivables 2 / arReconciliation 1`，`rules 7`。**新路径：** 9 表全 1，`rules 1`。
- **绿：** `node --test tests/engine/home-single-source.contract.test.ts` 4/4（读 9×1、rules 1、slice 等价、无 snapshot 预载 ≡ fresh、错 asOf reject）；`pnpm typecheck` exit 0；`pnpm test` **1353/1353**（check:full 内 51.55s / budget 120s）；`pnpm verify` ok；`pnpm gate:negative` 109 mutation(s) passed in **40.6s**（check:full 内）；`npm_config_cache=<temp> pnpm check:full` **exit 0**。首跑 check:full 在 `interaction-invariants` 的 `deals-intent-launcher` 10000ms 等待超时（单跑该探针 20.07s 通过），重跑 check:full exit 0（环境 timing flake，未改产品行为）。零改 `presets/` 与 `~/.dsh`，零新依赖。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `e2-spec-review` ∥ Standards `e2-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD` + 新文件；`node --test tests/engine/home-single-source.contract.test.ts`（4/4）；旧/新 audit 对照（rules 7→1，表 2–3×→1×）；`pnpm test` 1353/1353；`pnpm gate:negative` 109/109。
- **结果：** 首轮 2 P1 全修；二轮两轴 **PASS**（0 P0/P1）。
- **发现：** ① `request` 的 rules audit 只计 `loadContext` 内，漏计 `loadArchetypeBlueprints` 里的第二次 `loadRules` → 把 audit 计数下沉到 `loadRules` 并把 `legacyRules` 传入 blueprint loader，真实 rules 7→1；② 默认 `loadWorkspaceLedger` 不带 snapshot 时不能把 `null` 当「没有快照」→ 加 `snapshotLoaded` + 未载入回退 `latestSnapshotBefore`，asOf/quarter 不一致 fail-closed；③ P2 残余：runHealth/quarter mismatch 无直接测试、`runQuotes` 仅传 ledger 时 blueprint loader 仍会 loadRules、四段接线仍重复、slice 测试仅 DEMO。
- **未覆盖：** 真实模型/页面未跑；B1-余 的 sessionStore 单源未做。

审查：通过 — Spec (e2-spec-review) ∥ Standards (e2-standards-review) / 2026-12-29 / E2 home single source.

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/read-audit.ts",
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/tables.ts",
    "packages/dsh-deals-butler/src/engine/ledger/io.ts",
    "packages/dsh-deals-butler/src/engine/ledger/index.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/workspace-loader.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/blueprint-merge.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/blueprint-projection.ts",
    "tests/engine/home-single-source.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 每张表与 rules 恰好 1×（9 表全 1、rules 1；旧路径 2–3× / 7×）", "result": "pass", "evidence": "tests/engine/home-single-source.contract.test.ts 4/4；withLedgerReadAudit(() => buildHomeSnapshot(DEMO)) audit.tables 全 1、audit.rules 1；旧路径 audit 表 2–3×、rules 7" },
    { "criterion": "AC-2 四组视图 sliceLoadedContext(ledger.context,names) 与 fresh loadContext(names) JSON 相等", "result": "pass", "evidence": "home-single-source.contract.test.ts 第 2 项；四组 views 全部 deepEqual(JSON)" },
    { "criterion": "AC-3 typecheck/verify/test/gate-negative exit 0；既有 46+ 测全绿；零改 presets/~/.dsh；零新依赖", "result": "pass", "evidence": "check:full exit 0：tests 1353/1353（51.55s）、verify ok、gate-negative 109/40.6s、check:runtime + dist-smoke 全过；另测 home/overview/health/quote/quote-core/deal-board/ledger-single-owner/cross-exit-oracle 46/46" },
    { "criterion": "AC-4 Fresh-Context 双轴通过；同步 VERIFICATION/current-verification；归档卡；research E2 行标已落", "result": "pass", "evidence": "e2-spec-review 与 e2-standards-review 二轮 PASS；VERIFICATION 新增条目；current-verification.json digest 同步；本卡归档；Round4 计划 E2 行标 ✅" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实模型/页面未跑（本片不改运行态）",
    "首跑 check:full 在 interaction-invariants 的 deals-intent-launcher 等待 10000ms 超时（单跑该探针 20.07s 通过，重跑 check:full exit 0；环境 timing flake）",
    "P2：runHealth/quarter mismatch 无直接测试；runQuotes 仅传 ledger 时 blueprint loader 仍会 loadRules；四段接线重复；slice 测试仅 DEMO"
  ]
}
```

## 关闭条件

- AC-1..AC-4 全满足；全量门禁 + 双轴通过；归档本卡。
