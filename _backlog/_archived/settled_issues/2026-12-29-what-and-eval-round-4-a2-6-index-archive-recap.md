---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-6：删活跃索引的重复归档回顾（归档索引单源）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：控制面字节净减 ≥35%）。改 `_backlog/issues/README.md` 与 `_backlog/bugs/README.md` 的「## 最近归档」重复回顾节；不动归档索引/卡。

**问题与期望结果：** 活跃 issue 索引 `_backlog/issues/README.md` 共 37,751B，其中 `## 最近归档` 节（到下一 `## ` 为止）占 31,116B——与 `_backlog/_archived/settled_issues/README.md` 的归档索引重抄一遍，且每张新归档卡都要在两边追加（我们前几轮反复维护它）。`_backlog/bugs/README.md` 也有 `## 最近归档` 回顾。期望：**删活跃索引的 `## 最近归档` 节**，归档索引成为唯一归档清单；活跃表/归档索引/backlog:verify 都不变。

**当前情况：** 去重口径 45 个唯一文件（21 AGENTS.md + CHARTER + CODING_STANDARDS + 6 `.agents/skills/*/SKILL.md` + 8 methods + 4 backlog indexes + 4 ops docs）删除前 247,159B；删 `_backlog/issues/README.md` 31,116B + `_backlog/bugs/README.md` 353B 后 **215,879B（-31,280B, -12.66%；含本卡新行 189B）**。`_backlog/issues/README.md` 37,751→6,635（删后、加本卡行前）→6,824（加行后）。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2 控制面 248 KiB；Round 2 卷三 §2「活跃索引 33.5 KiB 含 25 KiB 手工归档摘要」。
- 不重复：A2-1..5 拆锁；本卡删重复归档回顾（控制面字节首要头）。
- 负知识：归档索引 `_backlog/_archived/settled_issues/README.md` 必须仍列全部归档卡（`backlog.ts` 的 indexProblems 查它）；活跃 issue 索引只列 active 卡（`activeIssueIndexProblems`），不要求链接已归档。Bug 索引的 `bug-index` markers/active rows 不动。

## 方案与取舍

- **Behavioral What：** Current：活跃索引里的「最近归档」与归档索引重复；Desired：活跃索引只有 active 清单 + 模板；归档清单只由 `_archived/settled_issues/README.md` 管。
- **Pre-Agreed Seam：** 无代码；`backlog.ts` 的 indexProblems 对归档仍读归档索引。
- **Out of Scope：** 不动归档索引/休眠索引/卡片；不删活跃 issue 的表行/模板。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 活跃索引不再有 `## 最近归档`；归档索引仍列全 |
| 状态 | `_backlog/issues/README.md` 只余活跃清单/模板；`_backlog/bugs/README.md` 同 |
| 边界 | 旧「最近归档」链接消失但归档索引仍可达；`backlog:verify` 绿；无 broken local links（链接检查） |
| 多出口 | 只有索引文本变；`pnpm verify` 的 backlog/docs-links 检查重新通过 |
| 信任边界 | 纯索引文档，无运行时/安全 |
| 漂移 | 无新测试/门禁（doc-only；如实记录：`backlog:verify` 只查 active 索引行与归档索引卡，不禁止重加回顾节，不声称防回退）；以后不要重加回顾节 |

## 真实面

真实面：`node checks/rules/backlog.ts verify`、`pnpm verify`（含链接检查）、`pnpm test`、`pnpm check:full` 与实测控制面字节。

## 验收标准

1. **AC-1 · 节删净**：`_backlog/issues/README.md` 与 `_backlog/bugs/README.md` 无 `^## 最近归档`；活跃 issue 表仍列所有 active 卡（含本卡）；归档索引未删任何行。
2. **AC-2 · 计量**：同口径（45 个唯一文件，已去重）控制面字节 247,159→215,879（-31,280，-12.66%，含本卡新行）；`_backlog/issues/README.md` 37,751→6,635（加本卡行前）→6,824。
3. **AC-3 · 门禁不回退**：`pnpm verify`/`test`/`gate:negative`/`check:full` exit 0；backlog 计数 66→67（归档后 67）。

## 落地记录

开工：2026-12-29。改动（预期）：`_backlog/issues/README.md`、`_backlog/bugs/README.md`、新卡与索引/记录。

- **先红：** 删除前 `grep -c '^## 最近归档' _backlog/issues/README.md _backlog/bugs/README.md` 各 1；`_backlog/issues/README.md` 37,751B。删后两文件各 0；37,751→6,635B（加本卡行后 6,824B）。
- **实现：** 以 `\n## 最近归档\n` 到下一 `## ` 之间的块整段删除；其余文本原样。
- **绿：** `node checks/rules/backlog.ts verify` ok（67 issue）；`pnpm verify` ok；`pnpm test` **1363/1363**；`pnpm gate:negative` 106/40.8s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 47.03s）。前两次 check:full 在高 load（loadavg ~12–14）下分别失败于 `page-states`「预览版说明」未过与两个 timing 测试（archetype-tools/BUG-347、multi-role 640）；两测单跑均过，等 load 降至 6.8 后第三次全量过 → 记 load flake，非 A2-6 改动（doc-only）。
- **审查驱动修正：** 初测把 4 个 AGENTS 文件重复计入，已按 45 唯一文件重算（247,159→215,879，-12.66%）；`## 最近归档` 块实为 31,116B（先前 36,168 是把后续模板一并算入）；如实改写「`backlog:verify` 不禁止重加回顾节，不声称防回退」。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-6-spec-review` ∥ Standards `a2-6-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node checks/rules/backlog.ts verify`；`pnpm verify`；`pnpm test`；`pnpm gate:negative`；`pnpm check:full`；自制去重 45-file 计量脚本。
- **结果：** AC-1/AC-2 通过；初轮 Spec P1（AC-3 未完成/提前记绿）→ 实跑 check:full 后补；Standards P1（计量自相矛盾）→ 重算并改正卡面；二轮 **PASS**（0 P0/P1）。
- **发现：** ① 删块精确止于下一 `## `（其余逐字节不变），活跃索引 2 张卡仍列、归档索引 65/65 未动；② 控制面（45 唯一文件）247,159→215,879（-31,280，-12.66%；不含 ROADMAP，未计）；③ 84+3 被删链接目标全在归档索引可达；④ `backlog:verify` 不防重加回顾节（无新 gate）；⑤ 2 次 high-load check:full flake，第三次过。
- **未覆盖：** 控制面 35% 总体目标未达（本片仅 -12.66%，剩 A2 后续）；纯文档变更无运行时；真实模型未跑。

审查：通过 — Spec (a2-6-spec-review) ∥ Standards (a2-6-standards-review) / 2026-12-29 / A2-6 index archive recap.

```json issue-evidence
{
  "changes": [
    "_backlog/issues/README.md",
    "_backlog/bugs/README.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 节删净：两活跃索引无 ## 最近归档；active 表仍列 2 卡；归档索引未动", "result": "pass", "evidence": "grep 0；backlog:verify ok；79 被删链接目标仍在归档索引" },
    { "criterion": "AC-2 计量：45 唯一文件 247,159→215,879（-31,280，-12.66%）；issues README 37,751→6,824", "result": "pass", "evidence": "去重脚本重算；-- 修正初测重复计 4 AGENTS / 块 31,116B" },
    { "criterion": "AC-3 verify/test/gate-negative/check:full exit0；issues 67", "result": "pass", "evidence": "verify ok 67 issues；test 1363/1363；gate 106/40.8s；check:full exit0（第 3 次，前 2 次 load flake）" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "控制面 35% 总体目标未达（本片 -12.66%，后续 A2 继续）",
    "check:full 2 次 high-load flake（page-states / 2 timing tests），第 3 次过",
    "纯文档变更无运行时行为；真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
