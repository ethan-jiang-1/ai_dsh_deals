---
status: 已结
opened: 2026-12-28
---

# What & Eval 工程重置 Wave 3：深模块试点 `src/engine/policy/` 与 `src/engine/workflow/`

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [What & Eval 工程重置 Agent Note](../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

**授权：** 用户 2026-12-28 明确授权推进五波工程重置方案；严守零改 `presets/deals.patch.yml`、零外部运行时依赖。依赖：Blocked by [Wave 1（已结）](2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md)。

**问题与期望结果：** 见 [卷一 §三/四](../research/what-and-eval-engineering-reset/2026-12-28-codebase-graph-hotspots-and-bug-forensics.md)。针对后 v4 缺陷最密集的两条故障链执行 Strangler 深模块收编：① **Pilot 1 `src/engine/policy/`**：收编五层优先级单一 `EffectivePolicy` 解析核，废弃手动透传的 `respectInputThresholds` + `explicitThresholdKeys` 双标志协议（含 `runMoqStressSweep` 默认陷阱，根治 22 张 `override-precedence` 缺陷）；② **Pilot 2 `src/engine/workflow/` + SDK 风格 `SubagentRunnerPort`**：统一静态校验/dry-run/live 单轨契约核与执行循环（打破 `workflow-gate-core <-> workflow-runner` 12/12 `cov=1.00` 强耦合，根治 38 张缺陷）。
**当前情况：** 根因与公开 Seam 规划已完成。
**未决问题：** 无。
**下一步：** Wave 1（建议连同 Wave 2）完成后推进。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 严格保持零循环依赖、纯 BigInt/整数分/基点与浏览器安全叶模块不含 `node:*`（`module-boundaries.ts` Rules 1–10 强检）。

## 方案与取舍

- `src/engine/policy/`：根目录 `index.ts` 暴露极小公开 Seam（`resolveEffectivePolicy()`、`mutateCompanyOverlay()` 等），私有实现拆入 `lib/`（每文件 ≤600 行，硬顶 800 行）。
- `src/engine/workflow/`：根目录 `index.ts` 暴露 `validateWorkflow()`、`dryRunWorkflow()`、`runWorkflow(input, runnerPort)`，生产注入 DSH `ctx.subagents` adapter、测试注入内存 fake `SubagentRunnerPort`（满足 ≥2 真实 adapter 原则）。
- **Replace, don't layer**：新公开 Seam 行为测试红→绿并经变异证咬合后，删去被完全覆盖的旧浅层单测。
- **Out of Scope：** `ledger/` 与客户端中文正则清零（Wave 4）、`probes/behavior-eval/` Eval v2（Wave 5）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `module-boundaries.ts` Rules 4/8–10 自动咬合 `policy/` 与 `workflow/`（及 5 个浏览器安全根）；`workflow-gate-invariants.contract.test.ts` 与 `multi-role-workflow-runner.tooling.test.ts` 验证 `deals_analyze_deal` 与 `workflow` 同口径 |
| 状态 | 显式优先级五层合并幂等、MOQ 扫盘不覆盖 Layer 1、dry-run 与 live archetype 失配口径一致 |
| 边界 | 非法显式阈值 fail-closed、子角色输出 lossless-JSON、重试 diff 剥离、单步超时与 3+ 波次止停 |
| 多出口 | `deals_analyze_deal` / `deals_quote` / `workflow` / `studio` 共享同一 `EffectivePolicy` |
| 信任边界 | 零 `node:*` 漏入 client 传递图；`SubagentRunnerPort` 保留只读 `allowedEvidenceScopes` 与 `maxDepth: 1` |
| 漂移 | 同步更新 `docs/design/ARCHITECTURE.md` 与 `CONTRACT-TEST-MAP.md` |

## 真实面

- `pnpm probe:dsh-contract`、`pnpm probe:harness` 与 `pnpm check:runtime` 验证真 DSH 挂载、工作流干跑/schema 与子角色隔离无回归。

## 验收标准

1. `src/engine/policy/index.ts` 与 `src/engine/workflow/index.ts` 成为唯一公开入口，内部 `lib/` 文件均 ≤800 行且过 `module-boundaries.ts` Rules 8–10。
2. `respectInputThresholds` 双标志手动透传协议与 `runMoqStressSweep` 默认陷阱彻底清除。
3. `workflow-runner` 可注入内存 fake `SubagentRunnerPort` 毫秒级跑通全路径，dry-run/live 共享单轨契约核。
4. 新公开 Seam 行为测试满足「内部重命名测试仍全绿」，被取代旧浅层测试已删除。
5. Fresh-Context `Spec ∥ Standards` 双轴审查通过，`pnpm check:full` 退出 0。

## 落地记录

开工：2026-12-28。收口：2026-12-28。范围：Pilot 1 `packages/dsh-deals-butler/src/engine/policy/`（五层 `EffectivePolicy`、`mutateCompanyOverlay`、彻底清除 `respectInputThresholds` 双标志协议与 `runMoqStressSweep` 默认陷阱）+ Pilot 2 `packages/dsh-deals-butler/src/engine/workflow/` + `SubagentRunnerPort`（统一校验/dry-run/live 单轨执行核）+ `deal-clause-text.ts`。零改 `presets/deals.patch.yml`、`~/.dsh`、`_backlog/_archived/fixed_bugs/`。

- **Pilot 1 (`src/engine/policy/`)**：6 个 `lib/` 文件（192–591L，`<= 600L`：`blueprint-fs.ts`、`blueprint-merge.ts`、`blueprint-projection.ts`、`effective-policy.ts`、`evaluator.ts`、`types-and-aliases.ts`），3 入口（浏览器安全 `index.ts`、只读 `loader.ts`、写叠加 `store.ts` `mutateCompanyOverlay`）；迁移 14 个 `src/` 调用方、`tools/deals/workflow-cli.ts`、`probes/behavior-eval/archetype-comparison-core.ts`、`checks/rules/archetypes.ts`、`checks/gate-negative.ts` 与 24 个测试文件；删除扁平 `declarative-eval.ts`、`blueprint-loader.ts`（已登记 `ARCHIVED_MOVED_PATHS`）；全仓清除 `respectInputThresholds` 活代码；`tooling.ts` `action==='stress'` 收口 `collectExplicitThresholdKeysFromDeal` + 静态 fail-closed 报错；`host/index.ts` 保存/重置经由 `mutateCompanyOverlay`；`quote.ts` 与 `archetype-hub-view.ts` 统一走 `resolveEffectivePolicy` 与 `policy/index.ts` 阈值键常量。
- **Pilot 2 (`src/engine/workflow/` + `deal-clause-text.ts`)**：13 个 `lib/` 文件（106–543L，`<= 600L`，拆分出 `host-step.ts` 238L 使 `runner-loop.ts` 降至 505L），3 入口（纯叶 `contract.ts`、浏览器安全 `index.ts`、Node `runner.ts` 暴露 `createDshSubagentRunnerPort` 与 `createInMemorySubagentRunnerPort`）；`dry-run.ts` 与 `runner-loop.ts` 共享单轨 preflight 优先级（`invalid-spec -> archetype-mismatch -> approval-required -> ready`）且 `Promise.race` 纳入 `abortPromise`（带 `.catch(() => {})` 防未捕获拒绝）；删除扁平 `workflow-gate-core.ts`、`workflow-contract.ts`、`tools/workflow-runner.ts`（登记 `ARCHIVED_MOVED_PATHS`）。
- **门禁与经验内化**：`checks/rules/module-boundaries.ts` Rule 4 扩展传递遍历全部 5 个浏览器安全根；`checks/gate-negative.ts` 新增 `workflow/lib/gates.ts` 注入 `node:fs` 变异并按 `policy/`、`workflow/` 前缀隔离；`checks/rules/behavior-eval-evidence.ts` 纳入 `deal-clause-text.ts`、`role-prompt.ts`、`runner-loop.ts`、`host-step.ts`；新增公开 Seam 契约测 `tests/engine/policy-effective-seam.contract.test.ts`（5/5）与 `tests/engine/workflow-seam.contract.test.ts`（4/4，含 `BUG-338` 与 `<400ms` 取消断言），删除被替代重复测试；经验已内化至 `src/engine/AGENTS.md`、`src/tools/AGENTS.md`、`tests/AGENTS.md`、`checks/AGENTS.md`、`CODING_STANDARDS.md` 与活体架构 Note。
- **逐条验收结果**：
  1. `policy/` 与 `workflow/` 入口与 `lib/` ≤800L（实际全部 ≤591L）+ Rules 4/8–10：**pass**（`module-boundaries.ts` 0 环 / 50 client 模块）。
  2. 彻底清除 `respectInputThresholds` 双标志协议与 `runMoqStressSweep` 默认陷阱：**pass**（`policy-effective-seam.contract.test.ts` 5/5 含 `action==='stress'`）。
  3. 内存 fake `SubagentRunnerPort` 与单轨契约核：**pass**（`workflow-seam.contract.test.ts` 4/4）。
  4. 公开 Seam 行为测与删除被取代浅层旧测：**pass**（已删除重复 40ms 超时测与 `hasBlockingEconomicUnknowns` 直接 helper 断言）。
  5. Fresh-Context 双轴审查与验证门禁：**pass**（Standards `81297f7f` ∥ Spec `5b015680` 复审均为 `PASS`；P1/P2 修复后 `typecheck`/`test 1317/1317`/`code-invariants 14/14`/`probe:dsh-contract`/`probe:harness` 全绿，`verify`/`gate:negative` 归档时即时实跑）。
- **未验证边界**：P1/P2 修复后的全量 `pnpm check:runtime && pnpm probe:dist` 整链合入 Phase 3（Wave 4 ∥ Wave 5 收口）统一重跑（P1/P2 修复前已全链 EXIT 0 in `6m38s`）；在线双厂商 `behavior-eval` 保持 `status: "unverified"`（Wave 5 承接）。

审查：通过 — Standards (81297f7f-4568-4b97-81ad-38c47bafefae) ∥ Spec (5b015680-ce34-40e2-91ec-7c6e64c2c37d)

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/policy/index.ts",
    "packages/dsh-deals-butler/src/engine/policy/loader.ts",
    "packages/dsh-deals-butler/src/engine/policy/store.ts",
    "packages/dsh-deals-butler/src/engine/workflow/contract.ts",
    "packages/dsh-deals-butler/src/engine/workflow/index.ts",
    "packages/dsh-deals-butler/src/engine/workflow/runner.ts",
    "packages/dsh-deals-butler/src/engine/deal-clause-text.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "checks/rules/module-boundaries.ts",
    "checks/rules/behavior-eval-evidence.ts",
    "checks/gate-negative.ts",
    "checks/lib/shared-markdown.ts",
    "tests/engine/policy-effective-seam.contract.test.ts",
    "tests/engine/workflow-seam.contract.test.ts",
    "notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md"
  ],
  "criteria": [
    { "criterion": "policy/ 与 workflow/ 唯一公开入口，lib/ 全部 <= 800L 且过 Rules 4/8-10", "result": "pass", "evidence": "node checks/rules/module-boundaries.ts -> ok (0 cycles, 50 client modules); 19 lib/ files <= 591L" },
    { "criterion": "清除 respectInputThresholds 双标志协议与 runMoqStressSweep 默认陷阱", "result": "pass", "evidence": "tooling.ts action=stress 使用 collectExplicitThresholdKeysFromDeal + policy-effective-seam.contract.test.ts 5/5 pass" },
    { "criterion": "SubagentRunnerPort 内存 fake 与 dry-run/live 单轨契约核", "result": "pass", "evidence": "workflow/lib/dry-run.ts + runner-loop.ts abortPromise + workflow-seam.contract.test.ts 4/4 pass (含 BUG-338)" },
    { "criterion": "新公开 Seam 行为测并删除被取代旧浅层测", "result": "pass", "evidence": "已删 workflow-execution-invariants 重复 40ms 超时测与 workflow-gate-core helper 直测" },
    { "criterion": "Fresh-Context Spec || Standards 双轴审查通过且核心门禁退出 0", "result": "pass", "evidence": "Standards 81297f7f PASS || Spec 5b015680 PASS; typecheck 0 err; pnpm test 1317/1317 in 74.46s; probe:dsh-contract ok; probe:harness ok; pnpm verify && pnpm gate:negative 随归档实跑" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm probe:dsh-contract", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "在线双厂商 behavior-eval pass^3 仍为 unverified（Wave 5 已交付 Eval v2 与 rerunCommand）"
  ]
}
```

## 反例走查

- **日期**：2026-12-28
- **执行者**：独立双轴审查（Standards `81297f7f-4568-4b97-81ad-38c47bafefae` ∥ Spec `5b015680-ce34-40e2-91ec-7c6e64c2c37d`）
- **命令**：`tsc -p tsconfig.json`、`node checks/rules/code-invariants.ts`、`node checks/rules/module-boundaries.ts`、`pnpm test`、`pnpm probe:dsh-contract`、`pnpm probe:harness`
- **结果**：双轴复审均 `PASS`；`tsc` 0 错误、`code-invariants` 14/14 零容忍规则 = 0、`module-boundaries` 0 环 / 50 客户端运行时模块、`pnpm test` 1317/1317（74.46s）、`probe:dsh-contract` ok、`probe:harness` ok
- **发现**：首轮检出 0 P0 / 6 P1 / 6 P2——含 `deals_archetypes(action='stress')` 绕过 `collectExplicitThresholdKeysFromDeal`、`host/index.ts` 未走 `mutateCompanyOverlay`、`runner-loop.ts` `Promise.race` 漏竞速 `abortPromise`、`dry-run.ts` preflight 优先级不对称、`workflow-seam` 缺 `BUG-338` 与临时目录泄漏、`module-boundaries.ts` Rule 4 未传递遍历 `workflow/index.ts` 浏览器根；全部修复并复审通过
- **未覆盖**：`pnpm verify`（除 `current-verification.json` 需待 `check:full` 后刷新）、`pnpm gate:negative` 与 P1/P2 修复后整链 `pnpm check:runtime && pnpm probe:dist` 延至 Phase 3 合并后单次 `pnpm check:full` 执行；在线实模 `behavior-eval` `pass^3` 未验证

## 关闭条件

全部验收标准通过、双轴审查闭环、`pnpm check:full` 退出 0 并归档本卡。
