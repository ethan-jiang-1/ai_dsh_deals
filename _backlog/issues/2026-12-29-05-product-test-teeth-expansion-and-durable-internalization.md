---
status: 待落地
opened: 2026-12-29
---

# Wave 2：全核心 15 处存活变异补牙、`test:teeth` 入 CI 与经验永久内化

> 立卡：2026-12-29 ｜ 状态：待落地 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — 落地后沉淀至 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md` 与 `notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md`（支撑研究：[what-and-eval-root-mechanics-reset](../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part D](../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** 此前 `checks/test-teeth.ts` 只守 `quote-core.ts` 1 文件 10 处且未接入 `pnpm check`/CI，其余 5 个关键生产模块（8,357L）存在 **15 处已证实存活语义变异**与 1 处死测试；同时本轮揭示的 5 条核心教训需要永久内化到 `CODING_STANDARDS.md`、双篇 Agent Note、`docs/GLOSSARY.md` 与 skills/methods 中（绝不污染常驻 `AGENTS.md`），并用 Before/After 记分卡诚实收口整轮重置。

## 已知与未决

- **Blocked by:** [02 引擎/Policy/Workflow 单源修复](../_archived/settled_issues/2026-12-29-02-fix-live-engine-policy-workflow-bugs-and-truth-unification.md)、[03 客户端/Host 单源证据与契约](../_archived/settled_issues/2026-12-29-03-fix-live-client-host-bugs-single-evidence-and-wire-contract.md)、[04 工具/渲染修复与真模破冰](../_archived/settled_issues/2026-12-29-04-fix-runtime-ai-tools-render-and-real-model-eval.md)（Wave 2 — 全前沿汇合收口）。
- **授权边界：** 触及 `package.json`、`.github/workflows/verify.yml`、`CODING_STANDARDS.md`、`notes/`、`docs/GLOSSARY.md`、`.agents/skills/` 与 `_backlog/methods/`——**执行前须用户明确批准 A1 与 A2**。不碰根 `AGENTS.md` 扩写战史、不改 `presets/deals.patch.yml`、不改 `_backlog/_archived/` 历史卡。

## 方案与取舍

### Behavioral What（`Current -> Desired`）

1. **补死全部 15 处存活语义变异 + 修复死测试**：
   - `Current`：`deal-economics-core.ts`（#1–#5）、`host/index.ts`（#6–#8）、`workflow/lib/{gates,host-operators}.ts`（#9–#11）、`ledger/` + `safe-path.ts`（#12–#14）、`tools/tooling.ts`（#15）的 15 处边界/安全变异可躲过全部 1,384 用例；`workflow-execution-invariants.contract.test.ts:299` 传 `params.predicate` 而实现读 `params.when`（死测试）。
   - `Desired`：在各所属公开 Seam 补写「相等点 + 两侧」与负向安全测试，修复死测试；每处新测试先在对应语义变异上观察真红、恢复后真绿。若某条变异因 Wave 1 重构已结构消除（L1），在落地记录注明消除方式并换取相邻高危不变量变异。
2. **扩面 `checks/test-teeth.ts` 至 6 大核心模块（25 变异）并接入 `pnpm check` & CI**：
   - `Current`：`test-teeth.ts` 仅 10 变异（全在 `quote-core.ts`）且游离在 `pnpm check`/CI 外。
   - `Desired`：扩展至 **25 个高价值变异**，覆盖全部 6 个关键模块（`quote-core`、`deal-economics-core`、`host/index.ts`、`workflow/lib/{gates,host-operators}`、`ledger/` + `safe-path`、`tools/tooling.ts`）；改为单次 scratch 副本 + 并发 worker 执行（目标 `<15s`）；正式接入 `pnpm check` 与 `.github/workflows/verify.yml`。
3. **永久经验内化（零污染根 `AGENTS.md`）**：
   - **`CODING_STANDARDS.md`**：新增 5 条审查阶段判断准则（① 反指标刷榜——域级唯一导出与真删除，禁分片凑数；② 工具 schema/constrained-decoding 完整性；③ 评测判分 FP/FN 与真引擎正例核验；④ 单源非条件 Hook 与完整 cache key；⑤ 禁纯仪式/空转记账微卡）。
   - **双篇 Agent Note**：新建 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（记载本次架构/门禁/提速/内化持久决定）与 `notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md`（记载 4 条被证伪的诱人捷径及重启条件）。
   - **领域词表 `docs/GLOSSARY.md`**：去掉首段过期的「只回答三个问题」，补齐 V6–V9 已稳定使用的核心业务词（如 6+1 单型/规程工作室/眼前生意盘/决策研判等，保持零实现细节）。
   - **Skills / Methods**：精简升级 `.agents/skills/{deals-issue-landing,deals-tdd-bdd,deals-gates}/SKILL.md` 与 `_backlog/methods/{issue-to-landing,validation-design}.md`，写入「Wave 前沿并行、内/外环分层验证、禁跳代码卡双轴审查、边界相等点 + 变异证咬合、评测三层分界与禁合成自检冒充真模」纪律。
4. **收口记分卡与归档研究题**：
   - 记录 Before（`4943dd6`）→ After 实测记分卡：防御/生产比、`pnpm check` / `pnpm check:full` / `test:teeth` 同机墙钟、flake 次数、现存 P0/P1 数、`*Like` 数量、`client-hooks` 测试文件数、`organic-scenarios` 正则数、真模型评测状态。
   - 在同一次归档变更中将支撑研究 `_backlog/research/what-and-eval-root-mechanics-reset/` 整目录 `git mv` 至 `_backlog/_archived/research/`，补 `> 归档：2026-12-29`、`status: 已定性`，更新两侧索引。

### Pre-Agreed Seams（附 1 行权衡）

- `checks/test-teeth.ts`（真实 scratch 副本 + `node --test`）：直接验证产品行为测试牙齿真会变红；仅抽核心 25 变异（非全仓穷举）以保持 `<15s` 常驻跑。
- `pnpm check:full`（含接入后的 `pnpm test:teeth`）：与 CI 100% 同口径。

### Out of Scope

- 不对 26 个 >800L 平铺巨石做停摆式大拆分。
- 不向根 `AGENTS.md` 追加任何战史/长规则（仅保持薄导航）。
- 不修改 `_backlog/_archived/` 已有历史卡片。

### 落地执行计划

1. 先跑扩面后的 25 变异清单（记录 15 条新变异初始 `survived` 读数作为红证据）。
2. 补齐 15 处边界/安全测试并修复 `params.predicate` 死测试 → 复跑 `pnpm test:teeth` 观察 25/25 `killed`。
3. 接入 `pnpm check` & `.github/workflows/verify.yml`；完成 `CODING_STANDARDS.md`、双篇 Note、`docs/GLOSSARY.md` 与 skills/methods 内化；跑 `pnpm notes:verify` + `pnpm check:full` + Before/After 记分卡。
4. 独立 Fresh-Context `Spec ∥ Standards` 双轴审查通过后，同变更归档本研究题与本卡并做 1 次本地原子提交。

## 逃逸面清单

| 逃逸面 | 结论 / 计划证据 |
|---|---|
| 合同 | `test-teeth.ts` 保留 `classifyTestResult` 防 loader 崩溃误判 `killed`；25 变异覆盖全部 6 核心模块 |
| 状态 | 单次 scratch 副本按文件隔离不互相污染，并发跑完自动清理临时目录 |
| 边界 | 覆盖 `floor`/`alert`/`payback`/`MOQ`/`disabledClauseIds`/`NO_HISTORY`/`quarter`/`downgraded`/`opportunityId`/外币单位/悬空软链/`glob`/schema 等全边界 |
| 多出口 | `pnpm check` 与 `.github/workflows/verify.yml` 同步接入 `pnpm test:teeth` |
| 信任边界 | 强化非 `deals` preset、Origin-less CSRF、异步悬空软链、子代理 `glob` 子目录越界 4 条安全守卫测试牙齿 |
| 漂移 | 经验精确落入 `CODING_STANDARDS.md`/Notes/`GLOSSARY.md`/skills；根 `AGENTS.md` 零膨胀；研究题随本卡同变更归档 |

## 真实面

- `pnpm test:teeth`（25/25 killed，实测耗时）、`pnpm check:full`（含 `test:teeth`、`verify`、`gate-negative`、`check:runtime`、`probe:dist`）、`pnpm notes:verify`、`pnpm backlog:verify`。
- **未验证边界**：未做全仓 63K 行穷举变异测试；真模型在线 `pass^3` 若无凭据继续保持 `unverified`。

## 验收标准

1. **15 处存活变异清零**：取证总账 Part D.1 的全部 15 条语义变异均被对应测试杀死（或 Wave 1 已 L1 消除并替换为等价高危变异且记录理由）；`workflow-execution-invariants.contract.test.ts` 死测试改为真实评估 `params.when`。
2. **`test:teeth` 25 变异入常驻门禁**：`checks/test-teeth.ts` 含 25 条跨 6 核心模块变异、实跑 `25/25 killed`、单次 scratch + 并发执行（目标 `<15s`，实测写明墙钟），已接入 `package.json` `pnpm check` 与 `.github/workflows/verify.yml`。
3. **永久内化落盘**：`CODING_STANDARDS.md` 新增 5 条判断标尺；双篇 Agent Note 创建并通过 `pnpm notes:verify`；`docs/GLOSSARY.md` 完成更新；`.agents/skills/{deals-issue-landing,deals-tdd-bdd,deals-gates}/SKILL.md` 与 `_backlog/methods/{issue-to-landing,validation-design}.md` 完成升级；根 `AGENTS.md` 净增为 0。
4. **记分卡与归档**：产出诚实的 `4943dd6` → After 记分卡（所有未达成或阻塞项原样标明）；`_backlog/research/what-and-eval-root-mechanics-reset/` 随本卡同变更归档并更新两侧索引。
5. **审查与全绿**：Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 未修 P0/P1）；`pnpm check:full` exit 0。

## 落地记录

- 准备就绪：2026-12-29（等待 Issues 02 / 03 / 04 全部汇合落地，以及用户确认 A1/A2 授权后执行）。
- 预期触及面：`checks/test-teeth.ts`、`package.json`、`.github/workflows/verify.yml`、`CODING_STANDARDS.md`、`notes/`、`docs/GLOSSARY.md`、`.agents/skills/`、`_backlog/methods/`、`tests/**`、`docs/verification/VERIFICATION.md`、`_backlog/research/what-and-eval-root-mechanics-reset/`（归档）。

## 反例走查

- **执行者：** 待派独立 Fresh-Context 只读双轴子代理（`Spec ∥ Standards`）于落地收口时执行。
- **命令：** 待运行（`git diff` 对照本卡 AC + `CODING_STANDARDS.md`）。
- **结果：** 待执行。
- **发现：** 待执行。
- **未覆盖：** 全仓穷举变异、在线真模型（无凭据时）。

## 关闭条件

- 全部 5 条验收标准均为 `pass` 并附红→绿命令与实测耗时。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`），同变更归档本卡与支撑研究题。
