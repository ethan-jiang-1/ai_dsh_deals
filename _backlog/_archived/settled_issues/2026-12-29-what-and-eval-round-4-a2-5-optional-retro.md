---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-5：取消每卡强制「经验内化」，改回人工勾选 Retro

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：取消每卡自动「经验内化」，改回人工勾选 Retro）。改 `.agents/skills/deals-issue-landing/SKILL.md`、`_backlog/methods/issue-to-landing.md`、`notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md`、`tests/checks/backlog-lifecycle.contract.test.ts`；不改产品/preset/依赖。

**问题与期望结果：** 每张 issue 收口都强制 Step 6 / Step 0「经验内化（归档前必问）」，把通用陷阱灌进 `CODING_STANDARDS.md`/子树 `AGENTS.md`/Note，导致控制面越用越长（`AGENTS.md` 越用越短的目标反向）。A2 要求：**取消每卡强制经验内化**，改回人类明确要求时才做 Retro；其余 landing 流程/证据门不动。期望：`deals-issue-landing` skill 与 `issue-to-landing` method 不再出现「经验内化」强制项；有一句「Retro 仅在人类明确要求时做」。

**当前情况：** 新测试 `landing guidance no longer makes experience internalization a mandatory per-card step` 改前红（skill 与 method 仍含「经验内化」），改后绿（两文件不含「经验内化」，method 有 Retro 字样）。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2；Round 2 总纲 §4 / Q2。
- 不重复：A2-1..4 拆锁（contract-map/digest/AGENTS+ROADMAP/agent-notes）；本卡拆经验内化强制。
- 负知识：保留 landing 的授权检查、落地记录、逐条证据、双轴、归档/研究归档步骤；保留 bug-to-fix 的 Batch Retro（它按批次/逃逸条件触发，不是每卡强制）；`CODING_STANDARDS.md` 的已内化静态清单保留。只删每卡 step 6/0 与更新活体 Note 事实。

## 方案与取舍

- **Behavioral What：** Current：每卡 Step 6/0 必做经验内化；Desired：不是每卡必做，仅人类明确要求时做 Retro。
- **Pre-Agreed Seam：** 只改 landing 指令文档（`_backlog/methods`、skill）与活体 Note；不改任何 gate/规则或产品。
- **Out of Scope：** 不删 Batch Retro 规则；不删 `CODING_STANDARDS.md` 第五节；不重写历史归档卡；不新增自动化。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 每卡 landing instructions 不再含「经验内化」强制项；保留其他步骤 |
| 状态 | skill step 7→6 归档；method step 0 删除；活体 Note 该行标 A2-5 撤销 |
| 边界 | 新测锁 skill/method 无「经验内化」；method 有 Retro 可选句；`backlog-lifecycle` 其他断言不变 |
| 多出口 | 只改 text；无 gate 变更（gate-negative 106 不变） |
| 信任边界 | 纯流程文档；无运行时 |
| 漂移 | 新测试锁两句；活体 Note 事实同步；历史 VERIFICATION/归档不改 |

## 真实面

真实面：`tests/checks/backlog-lifecycle.contract.test.ts`、`pnpm test`、`pnpm verify`、`pnpm gate:negative`、`pnpm check:full`。

## 验收标准

1. **AC-1 · 红→绿**：新测改前红（两指令文件含「经验内化」）、改后绿（不含「经验内化」，method 提及 Retro 可选）。
2. **AC-2 · 删除精确**：`deals-issue-landing/SKILL.md` 无 step 6 经验内化（归档变 step 6）；`issue-to-landing.md` 无 step 0；活体 Note 该行标注 A2-5 已撤销；其他步骤/门禁不变。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0；gate 106 不变。

## 落地记录

开工：2026-12-29。改动（预期）：`.agents/skills/deals-issue-landing/SKILL.md`、`_backlog/methods/issue-to-landing.md`、`notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md`、`tests/checks/backlog-lifecycle.contract.test.ts`。

- **先红：** 新测在 HEAD 上红（skill/method 仍含 `经验内化`）。
- **实现：** skill 删 step 6，7→6 归档，尾部加「Retro / 经验沉淀不是每张卡必做，仅人类明确要求时做」；method 删 step 0，尾部加同义英文句；活体 Note 行改标 A2-5 撤销。
- **红证：** `node --test tests/checks/backlog-lifecycle.contract.test.ts` exit 1；断言 `issueLanding.includes('经验内化') === false` 收到 true（HEAD 两文件含强制句）。
- **绿：** `tests/checks/backlog-lifecycle.contract.test.ts` 3/3；`pnpm typecheck` exit 0；`pnpm test` **1363/1363**；`pnpm verify` ok；`pnpm gate:negative` 106/38.8s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 36.19s）。
- **审查驱动修复：** 二轮 P1：测试从 blanket 禁词改为「旧强制句不存在（`归档前必问`/`highest fitting durable lever`）+ 两文件 human-gated Retro 政策句」；P2：活体 Note:14 补 A2-5 撤销注记；两句统一用 Retro 并链到 bug-to-fix Batch Retro。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-5-spec-review` ∥ Standards `a2-5-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/checks/backlog-lifecycle.contract.test.ts`；`pnpm test` 1363/1363；`verify`；`gate:negative` 106；`check:full` exit 0。
- **结果：** 初轮 Spec P1（AC-3 未完成）与 Standards P1（文本 oracle 弱）→ 修；二轮两轴 PASS（0 P0/P1）。
- **发现：** ① skill 1–6（归档=6）、method 1–8 无 step 0；② active 无其他强制内化；Batch Retro 保留；③ 活体 Note:14/:39 同步；④ 新测锁 two-file human-gated policy + 旧强制句消失；⑤ gate 106 不变。
- **未覆盖：** 纯文档流程变更无运行时行为；真实模型未跑；human-gated Retro 的实际执行由人类触发。

审查：通过 — Spec (a2-5-spec-review) ∥ Standards (a2-5-standards-review) / 2026-12-29 / A2-5 optional Retro.

```json issue-evidence
{
  "changes": [
    ".agents/skills/deals-issue-landing/SKILL.md",
    "_backlog/methods/issue-to-landing.md",
    "notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md",
    "tests/checks/backlog-lifecycle.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 红→绿：两 landing 文件无旧强制句；两文件各含 human-gated Retro 句", "result": "pass", "evidence": "HEAD 红（issueLanding includes 经验内化 true）；现 backlog-lifecycle 3/3" },
    { "criterion": "AC-2 删除精确：skill 无 step6/归档=6；method 无 step0；Note 标 A2-5；其他步骤/门禁不变", "result": "pass", "evidence": "grep 无「归档前必问」「highest fitting durable lever」；Note:14/:39 更新；gate 106 不变" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0", "result": "pass", "evidence": "typecheck 0；test 1363/1363；verify ok；gate 106/38.8s；check:full exit0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "纯文档流程变更，无运行时行为",
    "human-gated Retro 的实际执行由人类触发",
    "真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
