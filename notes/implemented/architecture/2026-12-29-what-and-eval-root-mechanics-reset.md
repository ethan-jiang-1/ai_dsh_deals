# Agent Note: Post-Round-4 根机制重置（快闭环、真单源、强 Schema、诚实评测与 25 变异补牙）

Status: implemented

## Problem

在完成前四轮 What & Eval 尝试（`e9c22cc..4943dd6`）后，一手取证总账暴露出 4 条系统性倒置：

1. **反馈环被治理剧场和自杀式限速拖垮**：`pnpm test` 因 `nice +10` 默认饿死超时退出 1，`pnpm check:full` 重复构建 3 次且 `dist-smoke.ts` 同步阻塞事件循环，元文件占 Round 4 触碰的 66.8%，代码卡连续 29 张填写 `审查：跳过`。
2. **门禁指标被刷榜而现存缺陷逃逸**：按单文件拆出 4 个重复转发门面规避导出宽度基线（域级唯一导出仍为 193），客户端存在条件切换 Hook 与 96 个影子 `*Like` 类型，引擎 5 个叶子原型忽略阻塞性 `unknowns`，Policy 三分身与 `workflow` 状态机存在静默兜底与优先级错位。
3. **运行态 AI 工具面与评测同时退化**：`COMPACT_ANALYZE_PAYLOADS` 与 `relaxSchemaAdditionalProperties` 拆掉了provider 强类型 Schema 与 `additionalProperties: false` 校验；`behavior-eval` 堆积 80 条中文散文正则（实测 10 FP + 10 FN、`F8` 正例事实颠倒），`live-runner.ts` 强绑 `~/.dsh/.credentials.yaml` 而阻塞上游原生支持的 `process.env` 通路。
4. **产品测试牙齿过窄且未入常驻门禁**：`checks/test-teeth.ts` 仅守 `quote-core.ts` 1 文件 10 处变异且游离在 `pnpm check`/CI 之外，其余 5 个关键模块存在 15 处实测存活语义变异（取证总账 Part D.1）与 1 处死测试。

## Decision

通过 5 个原子波次（Wave 0 `16f3143` → Wave 1A `b54d078` → Wave 1B `21dc052` → Wave 1C `aef2b61` → Wave 2）在不触碰 `presets/deals.patch.yml` 与根 `AGENTS.md` 的前提下完成根机制重置：

1. **诚实快闭环与反剧场门禁**：
   - `checks/rules/verification-current.ts` 解耦非代码元计数；`checks/rules/behavior-eval-evidence.ts` 豁免 `unverified` 的 `triggerDigest` 漂移；`checks/rules/backlog.ts` 封禁 `opened >= 2026-12-29` 代码卡的 `审查：跳过`（精确冻结历史 51 张豁免集合）。
   - `checks/rules/module-boundaries.ts` 用 `DOMAIN_EXPORT_BASELINES`（含域级唯一导出与 `duplicateExtraSlots === 0`）替换单文件抽样基线；`checks/rules/client-contracts.ts` 新增 `no-conditional-hook-call`；`checks/rules/test-architecture.ts` 新增 `tests-explicit-any-ratchet`（`1734 → 1580`）与 AST 传递 `client-hooks-ratchet`（`21 → 12`）。
   - `tools/test/cpu-budget.ts` 将 `nice` 改为显式 opt-in（`DEALS_LOW_PRIORITY=1`）并设 `0.6` worker 系数（上限 8）；`pnpm check:full` 合并为单次 `pnpm build`；`probes/dsh/dist-smoke.ts` 改用异步 `runPageProbeAsync` 消除管道死锁。
2. **真单源与真删除**：
   - 引擎：Policy 收口至 `policy/lib/{override-validators,override-store,registry}.ts`，统一 `finalizeDealEvaluation` 与纯 `BigInt` `money.ts`，删除全部 4 个重复门面（`ledger/index.ts`、`policy/effective.ts`、`policy/evaluator.ts`、`workflow/index.ts`），三域 `duplicateExtraSlots` 全部清零（`0/0/0`）。
   - 客户端与 Host：收口单一无条件 `useEvidence` Hook 并删除 `src/client/evidence-load.ts`；真实消费者直引 `engine/home.ts` 的 `HomeSnapshot`（`*Like` 净降）；`host/index.ts` `scope=session` 走 O(1) 内存查找并加固 `checkSameOriginPost`。
3. **运行态强 Schema 与诚实评测**：
   - 删除 `COMPACT_ANALYZE_PAYLOADS` 与 `relaxSchemaAdditionalProperties`，恢复 7 单型强类型 JSON Schema 与 `additionalProperties: false` fail-loud；修复 `deals_audit_workflow({ quoteId })` 水合、`deals_health` 25 单紧凑渲染（4,354 字符 `< 8,192`）与全部 16 份角色提示词目录口径。
   - `probes/behavior-eval/organic-scenarios.ts` 中文字面量正则 `80 → 11`（`-69`），固化 10 FP + 10 FN 矩阵回归并修正 `F8` 正例；`transcript-cli.ts --self-check` 诚实标注 `synthetic-grader-unit-check (NOT live model evidence)`；`live-runner-core.ts` 新增隔离 `--api-key-env`（黑名单 + 单源脱敏，零读写 `~/.dsh`）。
4. **产品测试牙齿扩面与入 CI**：
   - `checks/test-teeth.ts` 扩至 25 条跨 6 大核心模块变异，经单次 base 快照 + 并发 per-worker `COPYFILE_FICLONE` 隔离副本执行，修复 `workflow-execution-invariants.contract.test.ts` 死测试（`params.predicate` → `params.when`），清零 Part D.1 全部 15 处存活变异（Wave 1B 先消除 `host-origin-required-csrf`，Wave 2 红灯实测 14 存活 → `25/25 killed`），并正式接入 `pnpm check`、`pnpm check:full` 与 `.github/workflows/verify.yml`。
5. **经验永久内化**：
   - 根 `AGENTS.md` 净增 0 行；5 条审查判断准则落入 `CODING_STANDARDS.md`；V6–V9 业务词落入 `docs/GLOSSARY.md`；Wave 并行、内外环分层、禁跳审查、边界变异与评测三层分界落入 `.agents/skills/` 与 `_backlog/methods/`。

## Consequences

- **正向收益**：所有核心域消除影子重复门面（`duplicateExtraSlots = 0`）；`test:teeth`（25 变异）成为常驻防假绿门禁，实测 `10.48s` @ `loadavg 18.61` 并行跑完；代码改动新卡强制经历独立 Fresh-Context 双轴审查（Wave 0–1C 共拦截并修清 32 项真实 P1）；工具 Schema 重新具备 provider 约束解码与拼错键 fail-loud 能力。
- **诚实代价与未验证边界**：`pnpm check` 增加一轮并发 `test:teeth`（实测耗时记录在 `VERIFICATION.md`）；仍未对全仓 63K 行做穷举变异，且未对 26 个 `>800L` 平铺巨石做停摆式大拆分；无 API Key 时真模型在线 `Smoke`/`pass^3` 继续保持 `unverified`。

## Alternatives considered

- **继续在根 `AGENTS.md` 追加战史与长规则**：否决。会膨胀常驻上下文稀释核心约束；改由审查阶段加载的 `CODING_STANDARDS.md`、Agent Notes 与 skills/methods 分层承载。
- **停摆式拆分全部 26 个 `>800L` 文件**：否决。收益低于先修现存 12 缺陷、去重复门面与补齐测试牙齿；后续仅在真实修改触及时按变化原因渐进拆分。
- **在无凭据时放宽 Release `pass^3` 或用合成自检充当在线证据**：否决（延续 [2026-12-27 负知识 Note](../../rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)）。
- **串行执行 25 条 `test:teeth` 变异或并发共享同一工作目录**：前者耗时过长不利于常驻 `pnpm check`，后者会因模块交叉导入导致假 kill；改用单 base 快照 + per-worker `COPYFILE_FICLONE` 隔离副本兼顾速度与正确性。
