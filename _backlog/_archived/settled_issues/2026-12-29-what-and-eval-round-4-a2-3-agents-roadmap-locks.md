---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-3：拆 AGENTS 行/字节上限与 ROADMAP 待落地句式正则

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2 明确含删 AGENTS 70/80L 行限与 ROADMAP 句式正则）。改 `checks/rules/docs-and-links.ts`、`checks/gate-negative.ts`、`tests/checks/docs-and-links-sync.contract.test.ts`、`checks/README.md`、`_backlog/methods/{backlog-sweep,issue-to-landing}.md`；不改产品/preset/依赖。

**问题与期望结果：** `docs-and-links.ts` 还锁：根 AGENTS ≤70 行/8KiB、子 AGENTS ≤80 行/8KiB（压成 206B/行压缩饼干）、`ROADMAP` 必须有「活跃 backlog 中 `待落地` 卡为 N 张」句式且数字对。它们是官僚锁，每次归档/文档改动都要改 ROADMAP 并算行数；A2 要把它们删掉，保留 REQUIRED_AGENTS 存在、根 AGENTS 的必填路由、dev skills、全仓链接、moved-path 检查。期望：>70/80 行或 >8KiB 的 AGENTS、没有计数句的 ROADMAP 不再报错；`gate-negative` 删对应 2 个 mutation（108→106）。

**当前情况：** 新测 `oversized AGENTS.md files and a ROADMAP without a pending-count sentence are no longer rejected` 在改前红（problems 含「超过上限」「ROADMAP 缺少…」）；改后绿。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2；Round 2 卷三 §2（70L/80L 行限诱发压缩病态）。
- 不重复：A2-1 拆 contract-map 指纹；A2-2 拆 digest 散文哈希；本卡拆 docs-and-links 的 AGENTS 大小与 ROADMAP 句式锁。
- 负知识：`REQUIRED_AGENTS` 存在性、根 AGENTS `ROOT_AGENTS_LINKS` 路由门保留；`checkDevSkills` 的 SKILL.md 8KiB 上限保留（不是 AGENTS 行限，也不在本卡范围）；`docs/product/ROADMAP.md` 的计数句仍可人工维护但不再强制。

## 方案与取舍

- **Behavioral What：** Current：大 AGENTS/缺 ROADMAP 计数句 → verify 红；Desired：不再红，但仍要求 required AGENTS 存在与根路由。
- **Pre-Agreed Seam：** `verifyDocsAndLinks(root)` 返回值不变，仅删锁定规则。
- **Out of Scope：** 不动根 AGENTS 内容/ROADMAP 文本；不删 `REQUIRED_AGENTS`、root route links、dev skills、links、moved-path；不碰 SKILL 8KiB 限制。
- **顺手 fail-closed：** `checkAgents` 对缺根 `AGENTS.md` 原静默 return（只靠 repo-layout 兜底），现明确 `fail(缺少根 AGENTS.md)` 并由新测锁住。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | AGENTS 行数/字节与 ROADMAP 句式不再门禁；required AGENTS/路由/链接仍校验 |
| 状态 | 删 `AGENTS_MAX_{LINES,BYTES}`/`AGENTS_SUBDIR_*`、`lineCount`、`activeWaitingIssueCount`、`checkRoadmapPhase`；根/子 AGENTS 大小循环删 |
| 边界 | >70/80 行与 >8KiB 的 AGENTS accepted；无计数句 ROADMAP accepted；缺 AGENTS/路由仍红（旧 mutation） |
| 多出口 | `verifyDocsAndLinks` 调用方不变；gate-negative 108→106；README/method 文档同步 |
| 信任边界 | 仅文档门禁放松；无运行时/安全变化 |
| 漂移 | 新测锁「大 AGENTS + 无句式 ROADMAP 不报」；旧 gate mutation 删；route mutation 仍在 |

## 真实面

真实面：`tests/checks/docs-and-links-sync.contract.test.ts`、`pnpm test`、`pnpm verify`、`pnpm gate:negative`（106）。

## 验收标准

1. **AC-1 · 红→绿**：新测改前红（行数/字节上限与 ROADMAP 句式报错），改后绿（同一 temp root 不再报）；`REQUIRED_AGENTS`/根路由/链接仍生效；缺根 AGENTS 现 fail-closed 报「缺少根 AGENTS.md」。
2. **AC-2 · 锁删净**：`docs-and-links.ts` 无 `AGENTS_MAX_LINES`/`AGENTS_MAX_BYTES`/`AGENTS_SUBDIR_*`/`checkRoadmapPhase`/`activeWaitingIssueCount`/ROADMAP 计数正则；`gate-negative` 删 2 mutation（108→106）；README 与方法文档同步。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0。

## 落地记录

开工：2026-12-29。改动（预期）：`checks/rules/docs-and-links.ts`、`checks/gate-negative.ts`、`tests/checks/docs-and-links-sync.contract.test.ts`、`checks/README.md`、`_backlog/methods/{backlog-sweep,issue-to-landing}.md`。

- **先红：** 新测在 HEAD 上 red：根 AGENTS 90 行/>8KiB、`checks/AGENTS.md` 90 行、ROADMAP 无计数句均被报。
- **实现：** 删四个 AGENTS 上限常量、`lineCount`、AGENTS 大小检查（根与子）、`activeWaitingIssueCount` + `checkRoadmapPhase`；保留 required/route；缺根 AGENTS 从静默 return 改 `fail(缺少根 AGENTS.md)`。gate-negative 删 ROADMAP 与 AGENTS 行数 2 个 mutation+推断串；README/method/ROADMAP 文档改成「ROADMAP 非门禁」。
- **绿：** `tests/checks/docs-and-links-sync.contract.test.ts` 3/3；`pnpm typecheck` exit 0；`pnpm test` **1361/1361**；`pnpm verify` ok；`pnpm gate:negative` **106/46.1s**；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 29.08s）。前两次 check:full 因高 load 失败（一次 dist-smoke 超时、一次单测超 budget），standalone probe:dist 68.29s 过，再重跑全量过。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-3-spec-review` ∥ Standards `a2-3-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/checks/docs-and-links-sync.contract.test.ts`（3/3）；HEAD 快照跑新测（exit 1：根 91 行/18.5KB、子 91 行、ROADMAP 缺句）；`pnpm test` 1361/1361；`verify`；`gate:negative` 106；`check:full` exit 0。
- **结果：** 初轮 Standards P1（新测只有负控、缺子字节 oracle、ROADMAP:27 stale）、Spec P1（check:full 未完成前 current 提前记绿）→ 修；二轮确认 **PASS**（0 P0/P1）。
- **发现：** ① 删了 4 个上限常量 + `lineCount`/`activeWaitingIssueCount`/`checkRoadmapPhase`，保留 REQUIRED_AGENTS/路由/dev skills/links/moved-path；② 新测加正控并让 checks AGENTS >8KiB；③ `checkAgents` 缺根 AGENTS 改 fail-closed（新行为已入卡）；④ 删 2 gate mutation（108→106）；⑤ ROADMAP:27、README、methods 同步；⑥ check:full 高 load 两次超时后第三次过（记 flake）。
- **未覆盖：** ROADMAP 待落地句从此无门禁（可人工维护）；`notes/rejected` 历史 70L/8KiB 旧文未改（历史）；真实模型未跑。

审查：通过 — Spec (a2-3-spec-review) ∥ Standards (a2-3-standards-review) / 2026-12-29 / A2-3 AGENTS + ROADMAP locks.

```json issue-evidence
{
  "changes": [
    "checks/rules/docs-and-links.ts",
    "checks/gate-negative.ts",
    "tests/checks/docs-and-links-sync.contract.test.ts",
    "checks/README.md",
    "_backlog/methods/backlog-sweep.md",
    "_backlog/methods/issue-to-landing.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 红→绿：大 AGENTS（行+字节）/无计数句 ROADMAP 不再报；REQUIRED_AGENTS/根路由/链接仍报；缺根 AGENTS fail-closed", "result": "pass", "evidence": "新测 3/3；HEAD 快照 exit1（91行/18.5KB/子91行/ROADMAP缺句）；正控缺路由、缺 required、缺根 AGENTS 均报" },
    { "criterion": "AC-2 锁删净：无 AGENTS_MAX*/checkRoadmapPhase/activeWaitingIssueCount/ROADMAP 计数正则；gate 108→106；README/method 同步", "result": "pass", "evidence": "grep 无残留；gate 106/46.1s；checks/README + 2 methods + ROADMAP:27 更新" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0", "result": "pass", "evidence": "typecheck 0；test 1361/1361；verify ok；gate 106；check:full exit0（放宽预算；高 load 两次失败后重试过）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "ROADMAP 待落地句不再有门禁（可人工维护）",
    "check:full 在高 load 下两次超时、第三次过（flake）",
    "notes/rejected 历史引用 70L/8KiB 旧前提未改",
    "真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
