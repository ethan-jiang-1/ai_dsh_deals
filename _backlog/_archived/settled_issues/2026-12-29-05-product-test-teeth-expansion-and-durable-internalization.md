---
status: 已结
opened: 2026-12-29
---

# Wave 2：全核心 15 处存活变异补牙、`test:teeth` 入 CI 与经验永久内化

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 已沉淀至 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md` 与 `notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md`（支撑研究：[what-and-eval-root-mechanics-reset](../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part D](../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** 此前 `checks/test-teeth.ts` 只守 `quote-core.ts` 1 文件 10 处且未接入 `pnpm check`/CI，其余 5 个关键生产模块（8,357L）存在 **15 处已证实存活语义变异**与 1 处死测试；同时本轮揭示的 5 条核心教训需要永久内化到 `CODING_STANDARDS.md`、双篇 Agent Note、`docs/GLOSSARY.md` 与 skills/methods 中（绝不污染常驻 `AGENTS.md`），并用 Before/After 记分卡诚实收口整轮重置。

## 已知与未决

- **Blocked by:** [02 引擎/Policy/Workflow 单源修复](2026-12-29-02-fix-live-engine-policy-workflow-bugs-and-truth-unification.md)、[03 客户端/Host 单源证据与契约](2026-12-29-03-fix-live-client-host-bugs-single-evidence-and-wire-contract.md)、[04 工具/渲染修复与真模破冰](2026-12-29-04-fix-runtime-ai-tools-render-and-real-model-eval.md)（全部已结归档）。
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

- 落地日期：2026-12-29（基线 `aef2b61`，Commit 5；全序列基线 `4943dd6` / Commit 0 `a1e8f45`）。
- **红 → 绿证据（15 处存活变异 + 1 处死测试）**：
  - 修复死测试 `tests/engine/workflow-execution-invariants.contract.test.ts:293`（`params.predicate` → `params.when`）；临时反转 `value: false → true` 实测 exit 1 报错。
  - **RED 基线**（`task-816`，@ `loadavg 29.34`）：扩至 25 变异并行 `pnpm test:teeth` 首跑 `10.82s`（`real 12.75s`），`killed 11/25`（10 条 `quote-core` + Wave 1B 已收紧的 `host-origin-required-csrf`），**14 条存活**。
  - **L1 消除 / 跨波次覆盖说明（回应 Spec 轴 P2-1/P2-2）**：
    - Part D.1 #8 中 `!origin && secFetch !== 'same-origin'` 已由 Wave 1B（`21dc052`）L1 收紧为无条件拒绝缺少 `Origin`（`host/index.ts:275`），`tests/host/host-route.host.test.ts:560-579` 已覆盖 `Sec-Fetch-Site: none` 与 `same-origin` 缺 `Origin` 均返回 `403 ORIGIN_REQUIRED`，`test-teeth.ts` 同步守卫该无条件 CSRF 守卫；同时 Wave 2 补齐 `NO_HISTORY` (`404`) 与 `INVALID_QUARTER` (`400`)。
    - Part D.1 #15 中「其余 5 单型 schema 校验（`validateDshSubsetValue`）」已由 Wave 1C（`aef2b61`）恢复强类型 `ANALYZE_PAYLOAD_SCHEMAS` 并固化在 `tests/tools/ai-tool-schemas-and-render.contract.test.ts` 与真 DSH `dsh-contract-smoke`；Wave 2 将 #15 `tools-subagent-glob-escape` 对齐至真正可达的 `tooling.ts:535` 子目录越界守卫（`tooling.ts:539` 被上游 `isUnsafePathFragment` 遮蔽），并补测缺失 `path`、Windows 盘符与 brace 上限。
  - **GREEN 实测**（`task-961`，@ `loadavg 18.61`）：补写零 `any` 公开 Seam 边界/安全测试后，**`test-teeth: ok — 25/25 mutation(s) killed in 10.48s`（`real 10.89s`）**。
- **CI 与门禁接线**：`package.json` 的 `pnpm check` 与 `pnpm check:full` 均已串联 `pnpm test:teeth`；`.github/workflows/verify.yml` 保持独立 `- run: pnpm check:full` 并注明含 25 变异 `test:teeth`；同步 `checks/README.md` 与 `checks/AGENTS.md`。
- **经验永久内化（零改根 `AGENTS.md` 与 `presets/deals.patch.yml`）**：
  - `CODING_STANDARDS.md` 新增 §六 Round 4 五条审查判断准则。
  - 新建 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md` 与 `notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md`（`pnpm notes:verify` ok：48 Agent Notes）。
  - `docs/GLOSSARY.md` 移除过期「只回答三个问题」并新增 7 个核心业务概念（标题去版本号：`## 业务研判与规程概念`）。
  - 升级 `.agents/skills/{deals-issue-landing,deals-tdd-bdd,deals-gates}/SKILL.md` 与 `_backlog/methods/{issue-to-landing,validation-design}.md`。
- **研究题同变更归档**：`_backlog/_archived/research/what-and-eval-root-mechanics-reset/`（`status: 已定性`、`> 归档：2026-12-29`），更新两侧研究索引、`docs/product/ROADMAP.md:7` 及 `2026-12-29-01..05-*.md` 的相对研究链接。
- **禁止改动核对**：`git diff a1e8f45 -- AGENTS.md packages/dsh-deals-butler/presets/deals.patch.yml` 为空。

审查：通过 — 独立 Fresh-Context `Spec ∥ Standards` 双轴审查（`24b83629` Spec、`291849f5` Standards）首轮 0 P0 / 1 P1 / 6 P2；全部 P1 与高价值 P2 已修清（Note 修正 `14→15` 处口径与实测耗时、`GLOSSARY.md` 去版本号、`host-route.host.test.ts` 去 `as unknown as`、`checks/test-teeth.ts` 抽出 `recordVerdict`/`restoreSource`/`executeSingleMutation*` 消除重复并补齐 `baseline` 诊断与 `killTimer` 清理、`test-teeth.contract.test.ts` 补齐并行 runner 负向测、补录 P2-1/P2-2 溯源）。

```json issue-evidence
{
  "changes": [
    ".agents/skills/deals-gates/SKILL.md",
    ".agents/skills/deals-issue-landing/SKILL.md",
    ".agents/skills/deals-tdd-bdd/SKILL.md",
    ".github/workflows/verify.yml",
    "CODING_STANDARDS.md",
    "_backlog/_archived/research/README.md",
    "_backlog/_archived/research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md",
    "_backlog/_archived/research/what-and-eval-root-mechanics-reset/2026-12-29-what-and-eval-root-mechanics-reset.md",
    "_backlog/_archived/research/what-and-eval-root-mechanics-reset/README.md",
    "_backlog/methods/issue-to-landing.md",
    "_backlog/methods/validation-design.md",
    "_backlog/research/README.md",
    "checks/AGENTS.md",
    "checks/README.md",
    "checks/test-teeth.ts",
    "docs/GLOSSARY.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md",
    "notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md",
    "package.json",
    "tests/checks/test-teeth.contract.test.ts",
    "tests/engine/contract-ledger-identity.contract.test.ts",
    "tests/engine/economics-boundary.contract.test.ts",
    "tests/engine/ledger-evidence-invariants.contract.test.ts",
    "tests/engine/workflow-execution-invariants.contract.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/host/host-route.host.test.ts",
    "tests/tools/read-boundary.tooling.test.ts"
  ],
  "criteria": [
    { "criterion": "AC-1 15 处存活变异清零与死测试修复", "result": "pass", "evidence": "RED 11/25 (task-816) -> GREEN 25/25 (task-961) + inverted params.when test exit 1" },
    { "criterion": "AC-2 test:teeth 25 变异跨 6 模块并行 <15s 接入 pnpm check 与 CI", "result": "pass", "evidence": "checks/test-teeth.ts (10.48s @ loadavg 18.61) + package.json + .github/workflows/verify.yml" },
    { "criterion": "AC-3 永久内化落盘且根 AGENTS.md 零净增", "result": "pass", "evidence": "CODING_STANDARDS.md + 2 Agent Notes (notes:verify 48 ok) + docs/GLOSSARY.md + 3 skills + 2 methods + empty AGENTS.md diff" },
    { "criterion": "AC-4 4943dd6->After 记分卡与研究题同变更归档", "result": "pass", "evidence": "_backlog/_archived/research/what-and-eval-root-mechanics-reset/ + both indexes + VERIFICATION.md" },
    { "criterion": "AC-5 Fresh-Context Spec ∥ Standards 双轴审查与 pnpm check:full exit 0", "result": "pass", "evidence": "24b83629 Spec + 291849f5 Standards (0 P0/P1 open) + pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm test:teeth", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "全仓 63K 行穷举变异测试（当前固定 25 处跨 6 核心模块高价值变异）",
    "在线真实 LLM Smoke 与 Release pass^3（无 API Key，behavior-eval-current.json 保持 unverified）",
    "人工商业品味抽验"
  ]
}
```

## 反例走查

- **执行者：** 独立 Fresh-Context 只读 `research` 子代理（`24b83629` Spec、`291849f5` Standards）。
- **命令：** 全量 `git diff aef2b61` + 新增双 Note + 6 个模块测试 Seam 与 `checks/test-teeth.ts` 源码审计 + `git diff a1e8f45 -- AGENTS.md packages/dsh-deals-butler/presets/deals.patch.yml`。
- **结果：** 0 P0 / 1 P1（Note `14→15` 数字口径）/ 6 P2，全部收口并复验。
- **发现：** 低风险备注：部分现有断言仍依赖中文错误文案子串（引擎尚未全部暴露结构化错误码，待独立重构，暂保持 fail-closed 断言不放宽）；`economics-boundary` 5 原型合写在单个 `test()` 内。
- **未覆盖：** 全仓穷举变异、无凭据在线真模型 `Smoke`/`pass^3`。

## 关闭条件

- 全部 5 条验收标准均为 `pass` 并附红→绿命令与实测耗时。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`），同变更归档本卡与支撑研究题。
