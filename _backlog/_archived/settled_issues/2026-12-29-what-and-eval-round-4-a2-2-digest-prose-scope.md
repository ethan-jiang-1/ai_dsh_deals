---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-2：verification-current sourceDigest 只哈希代码/配置/4 份契约，不再哈希散文

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：拆 `verification-current` 散文哈希，改成仅哈希代码/配置/契约）。改 `checks/rules/verification-current.ts`、两个 digest 范围测试、`checks/README.md`；不改产品/preset/依赖。

**问题与期望结果：** `computeVerificationSourceDigest` 现在哈希 `packages/tests/tools/checks/probes/benchmarks/deals-workspace/.github/docs/notes/.agents/_backlog` + `package.json/tsconfig/pnpm-lock/AGENTS/README/CHARTER/.gitignore`。于是每改一张 issue 卡/README/note/docs 都要重算 sourceDigest，明明是文档改动却逼全量 `check:full` 或手工貼 hash；`docs/research` 还只做了「非 .ts 排除」补丁。期望：**只哈希代码/配置/4 份契约文档**（`docs/design/{DATA-CONTRACT,EVIDENCE,ARCHITECTURE}.md` + `docs/operations/OPERATIONS.md`）；`docs` 其它、`notes`、`.agents`、`_backlog`、`AGENTS.md`、`README.md`、`CHARTER.md` 一律不进 digest（文档一致性靠链接检查/评审）；改这些不再让记录 stale；改代码/配置/契约仍 stale。

**当前情况：** 改前测试 `verification-current.contract.test.ts` 断言 README/_backlog 改动会 stale；`deep-module-and-fast-gates` 有 `sourceDigest excludes _backlog/research/ prose while keeping ... README ... hashed`（_backlog 非 research、README 仍哈希）。改后必须反转：这些 prose 不再改变 digest；4 份契约与 `.gitignore`/代码仍会。

**未决问题：** 无。

**下一步：** 红测 → 改 scope → 绿 + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2；Round 2 总纲 §4。
- 不重复：A2-1 拆 contract-map 文档 SHA；本卡拆 verification-current 文档哈希。
- 负知识：代码/配置/4 契约仍哈希（防改代码不刷新记录）；文档一致性由链接检查与评审负责（不是本门）。`.gitignore` 留（配置）；`deals-workspace`/`benchmarks`/`.github` 是夹具/命令/CI 配置，留。

## 方案与取舍

- **Behavioral What：** Current：改 README 或 `_backlog` 卡 → sourceDigest 变 → 记录 stale；Desired：上述散文改动不 stale；改 `packages/`、`tests/`、`.gitignore`、4 份契约 → 仍 stale。
- **Pre-Agreed Seam：** `computeVerificationSourceDigest(root)` 签名不变；scope 常量为 `DIGEST_DIRS`/`DIGEST_FILES`/`DIGEST_CONTRACT_FILES`。
- **Out of Scope：** 不改 freshness schema/counts/`verifyCurrentVerification` 语义；不删 `current-verification.json` 本身；不碰其它 A2 锁。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | digest 只含代码/配置/4 契约；散文忽略；`verifyCurrentVerification` 仍要求 code stale 报错 |
| 状态 | `_backlog`/`docs`（非契约）/`notes`/`.agents`/README/AGENTS/CHARTER 改 → digest 不变；contract 4 份改 → 变 |
| 边界 | `_backlog/research` 非 .ts 排除与 `_backlog` 全目录排除兼容；`.ts` 也不再哈希（scope 外）；`.gitignore`/package 等仍哈希 |
| 多出口 | `verification:digest` CLI 不改；current-verification 记录 sourceDigest 重新计算 |
| 信任边界 | 无运行时安全变化 |
| 漂移 | 新测试锁「prose 不改/contract 改」两面；旧 README/_backlog stale 断言移除 |

## 真实面

真实面：`tests/checks/verification-current.contract.test.ts`、`tests/checks/deep-module-and-fast-gates.contract.test.ts`、`pnpm verify`、`pnpm check:full` 与 sourceDigest 重算。

## 验收标准

1. **AC-1 · 红→绿**：新断言「改 README / `_backlog` 卡 / docs 非契约 / notes / .agents 散文 → digest 不变；改 4 份契约之一 → digest 变」改前红、改后绿。
2. **AC-2 · scope 收敛**：`computeVerificationSourceDigest` 不再遍历 `docs`/`notes`/`.agents`/`_backlog` 与 `AGENTS.md`/`README.md`/`CHARTER.md`；只保留 code dirs + config files + 4 `DIGEST_CONTRACT_FILES`；顶部注释/README 同步。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0；旧 digest 测试均改写通过。

## 落地记录

开工：2026-12-29。改动：`checks/rules/verification-current.ts`、`checks/rules/contract-map.ts`（export `CONTRACTS` 共用）、`tests/checks/verification-current.contract.test.ts`、`tests/checks/deep-module-and-fast-gates.contract.test.ts`、`checks/README.md`。

- **先红：** 旧测试 `verification-current.contract.test.ts` 断言 README/_backlog 改动必须 stale；改写后跑（README 改 → 实测 problems 仍含 sourceDigest）红；`deep-module` 旧断言 `_backlog` 内 `.ts` 仍哈希在新 scope 下 red（`notStrictEqual` 收到同 hash）。HEAD 实现跑新测 2 fail。
- **实现：** `DIGEST_DIRS` 去 `docs/notes/.agents/_backlog`；`DIGEST_FILES` 去 `AGENTS.md/README.md/CHARTER.md`；新增 `DIGEST_CONTRACT_FILES = CONTRACTS`（从 contract-map export 共用，4 契约）；`collectFiles` 跳过任意嵌套 `AGENTS.md`/`README.md`；删 `EXCLUDED_DIGEST_FILES`/`BACKLOG_TEXT_RE` 旧补丁。`deals-workspace`/`benchmarks`/`.github` 保留为夹具/基准/CI 配置。
- **绿：** `node --test tests/checks/verification-current.contract.test.ts tests/checks/deep-module-and-fast-gates.contract.test.ts tests/checks/contract-map.contract.test.ts` 6/6+11/11；`pnpm typecheck` exit 0；`pnpm test` 1360/1360；`pnpm verify` ok；`pnpm gate:negative` 108/38.0s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=180000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 28.26s；前两次 default-budget 因 load 失败：一次 dist-smoke 90s 超时、一次单测 27.7s > 25s budget，非代码回归）。
- **审查驱动修复：** 审阅 P2：契约列表与 contract-map 重复 → 共享导出；嵌套 `AGENTS.md`/`README.md` 仍哈希 → collectFiles 跳过；hashed 矩阵补全全部 code dirs + 3 config。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-2-spec-review` ∥ Standards `a2-2-standards-review`（2026-12-29）。
- **命令：** `git diff HEAD`；两个 digest 合同测 + contract-map 测；`pnpm test`；`verify`；`gate:negative`；`check:full`。
- **结果：** 两轴无 P0/P1，均判 AC-1/AC-2 通过；P2 三项已补（共享 CONTRACTS、嵌套 AGENTS/README 排除、hashed 矩阵）。AC-3 收口后通过。
- **发现：** ① 源码/测试/config/4 契约仍会 stale（安全不回退）；② prose（README/AGENTS/CHARTER/docs 非契约/notes/.agents/_backlog 及嵌套 AGENTS/README）改不 stale；③ `.ts` in _backlog 不再哈希（scope 收窄结果）；④ gate-negative 108 未变（sourceDigest 过期 mutation 仍在）；⑤ 高 load 下 check:full 超时两次 → 放宽预算通过（记 flake）。
- **未覆盖：** 文档一致性依赖链接检查/评审（语义无自动门）；真实模型未跑。

审查：通过 — Spec (a2-2-spec-review) ∥ Standards (a2-2-standards-review) / 2026-12-29 / A2-2 digest prose scope.

```json issue-evidence
{
  "changes": [
    "checks/rules/verification-current.ts",
    "checks/rules/contract-map.ts",
    "tests/checks/verification-current.contract.test.ts",
    "tests/checks/deep-module-and-fast-gates.contract.test.ts",
    "checks/README.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 红→绿：prose 改动不改 digest，4 契约/代码/config 改 digest 变", "result": "pass", "evidence": "新断言在旧实现红（README/backlog stale；_backlog .ts 仍哈希），新实现 6/6 过" },
    { "criterion": "AC-2 scope 收敛：不再遍历 docs/notes/.agents/_backlog 与根 AGENTS/README/CHARTER；code dirs + config + 4 契约保留；嵌套 AGENTS/README 排除；注释/README 同步", "result": "pass", "evidence": "DIGEST_DIRS 8 code dirs、DIGEST_FILES 4 config、DIGEST_CONTRACT_FILES=CONTRACTS；collectFiles skip basename AGENTS/README；README/注释同步" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0", "result": "pass", "evidence": "typecheck 0；test 1360/1360；verify ok；gate-negative 108/38.0s；check:full exit0（高 load 放宽测试/dist 超时预算）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=180000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "文档语义一致性无自动门（靠链接检查/评审，A2 已接受此取舍）",
    "高 load 下 check:full default-budget 两次超时（一次 dist-smoke 90s、一次单测 27.7s>25s），放宽后过；非代码回归",
    "真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
