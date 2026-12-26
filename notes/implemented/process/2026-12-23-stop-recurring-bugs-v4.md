# Agent Note: 防逃逸 4.0：TS-AST 门禁底座、L1 病灶重切、极值驱动与 L4 盲测底座

Status: implemented

## Problem

经历 6 批 311 张已修缺陷及三轮防逃逸建设（[防逃逸 I](2026-12-19-feature-escape-prevention.md)、防逃逸 II 与 [测试与性能架构 3.0](../testing/2026-12-22-test-and-performance-architecture-v3.md)）后，本仓同类复发率仍为 **55.6%（173/311）**，**302/311（97.1%）** 永久守卫集中在 L3 `tests/`，**0 张**沉淀为 `checks/` 结构门禁；`checks/` 长期用正则解析 TS/Markdown/命令（连续四轮漏出 29 个洞）；全仓存在 **1,328 处** 显式 `any` 掏空 TypeScript `strict: true`；5 座高频造错源（正则门禁、黑名单单位解析、7 形态拷贝分叉、client 布尔状态机与平铺证据缓存）未从架构上拆除；且 `AR-04` 与 `OP-03` 概率性 LLM 轨道为 0 覆盖。

## Decision

以单卡四波次（[防逃逸 4.0 归档卡](../../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)）一次性收口，且每波均经过独立非实现者只报告破壁审查（Interrogator）：

1. **Wave 1 · L2 TS-AST 门禁底座与 L5 二次熔断：** 抽 `checks/lib/shared-fs.ts` 与 `checks/lib/shared-markdown.ts`；将 `checks/lib/module-specifiers.ts` 与 `checks/rules/test-architecture.ts` 切换至仓内既有 `typescript@5.9.3` AST，强化 `checks/rules/contract-map.ts`；新增 `checks/rules/code-invariants.ts`（6 条 AST 硬门 + 精确文件级只降不升棘轮 + AST trivia 三锁豁免）接入 `checks/verify.ts` 与 `checks/gate-negative.ts`（增至 34 条变异）；在 `checks/rules/backlog.ts` 与 `tools/governance/bugs.ts` 固化新卡（`BUG-312` 及后续 / `opened > 2026-12-23`）的 `mistakeClass`/`leverageLayer`/`whyHigherLayerFailed` 必填与同类 ≥2 次二次熔断警告，保留历史 `BUG-001..311` 豁免；建立 [规则 ↔ 强制器对照表](../../../docs/verification/RULE-ENFORCER-MAP.md) 并清理高漂移手工计数/文件树。
2. **Wave 2 · L1 病灶重切：** 新增零依赖 `src/engine/schema-boundary.ts` 品牌类型与安全字典/脱敏错误原语；扩展 `guard-policy.ts` `SECRET_PATTERN`；`data-dir`/`evidence`/`session-evidence` 统一接入 `safe-path.ts`；`connector-mapping.ts` 翻转为严格白名单；`deal-economics-core.ts` 统一 `finalizeDealEvaluation()`、`DEAL_LEVER_BOUNDS` 与解析种子 `solveLinearFinancingFixedPoint()`；`session-fusion.ts` 收敛为互斥联合 `SnapshotLoadState` 并同步递增 epoch；`session-evidence.ts` 升级为两级 `Map` 分桶；4 条 `code-invariants` 债务清零（`no-json-stringify-equality`/`no-raw-fs-without-containment`/`no-plain-object-untrusted-dict`/`no-raw-arg-in-error` 均为 **0**）。
3. **Wave 3 · L3 极值驱动与真边界：** 扩展全 7 形态极端对抗 PBT（5 条通用会计公理）；扩面跨出口 oracle（覆盖 `overview`/`health`/`quote`/`deals_analyze_deal`/`evidence` 及 `dealsMatter`/`dealsCanvas` 真实 `apply()`）；`probe:dsh-contract` 接入安装版 `@deepseek-ai/dsh-tools` 的 `assertObjectJsonSchema`/`validateJsonSchemaValue`；新增只读 `tools/harness/doctor.ts` 与 [FEATURE-MAP.md](../../../docs/verification/FEATURE-MAP.md)；`probes/shared/runtime-fixture.ts` 与 `page-smoke.ts` 锁存清理前 realpath 并断言证据存活；加固 `run-tests.ts`（拒空文件/`process.exit(0)`/混 skip）、`build-plugin.ts`（TS AST 捕获/拒软链/清陈旧 `lib/client/*.js`）与 `build-dist.ts`（防 traversal/禁 `AGENTS.md`/复算 SHA-256）。
4. **Wave 4 · 模型行为评测底座（`behavior-eval`，原称 L4，opt-in）：** 新增隔离在 `pnpm check` 与 `pnpm check:runtime` 之外的 [behavior-eval-transcript-probe.ts](../../../probes/behavior-eval/transcript-cli.ts)（`pnpm probe:behavior-eval`），复用 Node 24 原生 `node:zlib`（带 `maxOutputLength` 有界解压）解析真 DSH v4 `.jsonl` 与 `.jsonl.zstd` 会话日志，复用 `guard-policy.ts` 的 `isWriteVerbToolName`/`detectPlaintextSecret` 判分零考场词 6+2 场景，并提供 Tier 2 异厂商互换盲评协议原语与 [BEHAVIOR-EVAL-PROTOCOL.md](../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md)。

本篇部分取代 [防逃逸 I](2026-12-19-feature-escape-prevention.md) 中依赖正则检查模块边界与 `knownBug` 的实现方式，并与 [测试与性能架构 3.0](../testing/2026-12-22-test-and-performance-architecture-v3.md) 完全互补（保留零 `tests/repro/`、零外部运行时 npm 依赖、只用 TypeScript 等硬约束）。

## Alternatives considered

- **拆为 4 张独立 Issue 分别维护：** 被否决。4 张卡引入重复状态同步与跨卡依赖成本，而单卡四波次配合逐波独立 `interrogate` 破壁审查既保持维护成本为 1，又能按波次隔离风险。
- **引入 Zod 或 ESLint 替代手写校验与 AST 门禁：** 被否决。违反运行时零外部 npm 包硬约束；直接复用 `devDependencies` 已安装的 `typescript@5.9.3` 与 Node 24 内置 `node:zlib` 即可获得同等强度。
- **把 L4 在线 LLM 盲测放进默认 `pnpm check`：** 被否决。`pnpm check` 必须保持离线、无凭据、确定性与秒级反馈；L4 保持 opt-in，仅用离线正反夹具自证解析器与判分器。
- **重写 311 张历史归档 bug 卡补齐 `mistakeClass`/`leverageLayer`：** 被否决。`_backlog/_archived/` 历史不可重写；新字段仅对 `BUG-312` 及后续（或 `opened > 2026-12-23`）生效。
- **删除高危安全/只读/不私建 schedule 规则散文：** 被否决。在 L4 在线 `pass^3` 基线尚未凭据实跑前，只清理手工文件树与硬编码计数等纯漂移死散文，不撤高危护栏。

## Consequences

- **收益：** `checks/` 彻底告别正则盲区；4 类历史高频静态债务归零；显式 `any` 从 1,328 压降至 **1,270**（棘轮只降不升）；`no-nullable-money-coercion` 降至 **34**；跨 4 波独立破壁审查共拦截并修绿 **54 项** 真实问题（含 P0 越界/软链/解压炸弹/守卫绕过）；后续同类缺陷连错 ≥2 次自动触发二次熔断。
- **代价：** 门禁新增 `code-invariants` 检查与更严格的 `backlog` 新卡字段要求；临时绕过须走带过期日的 AST 三锁豁免。
- **保留未验证边界：** L4 在线真实模型 `pass^3` 与 Tier 2 异厂商盲评仍待外部模型凭据实跑；`presets/deals.patch.yml` 未改动；全局/共享 DSH profile 未触碰。
