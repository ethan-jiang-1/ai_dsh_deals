---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-8：控制面第二波压缩，达到净减 ≥35%

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：控制面字节净减 ≥35%）。改 `_backlog/methods/*`、`_backlog/{README,AGENTS,bugs/README,issues/README,research/README}.md`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`docs/verification/RULE-ENFORCER-MAP.md`、根 `AGENTS.md`/`CHARTER.md`/`CODING_STANDARDS.md`；不改代码/产品/preset/依赖。

**问题与期望结果：** A2-7 commit（c04662d）45 文件实算 198,268B（累计 -19.78%），离 ≥35% 尚差 ~37.6KB。本片把控制面里最大宗的重复/长篇写成极薄导航/指针：`BEHAVIOR-EVAL-PROTOCOL`、7 份 methods、`_backlog` 状态/索引文档、根治理；保留所有测试依赖的 anchor/词/ID/状态门。

**当前情况：** 45 唯一文件（= 21 AGENTS.md + CHARTER/CODING_STANDARDS + 6 SKILL.md + 8 methods.md + 4 backlog index + 4 ops docs；**不含任何 issue/bug/research 卡**，本卡文件不计入；`_backlog/issues/README.md` 的本卡活跃行已计入）**154,329B**（后续恢复 P1 安全/契约细节并压 RULE-ENFORCER-MAP 后），累计 247,159→154,329（-92,830，**-37.56%**；目标 ≤160,653）。清单与复算方法见下。

**未决问题：** 无。

**下一步：** 全量 verify/test/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2「控制面字节净减 ≥35%」；Round 2 卷三 §2（248 KiB）。
- 不重复：A2-6 删 archive recap；A2-7 压 OPERATIONS；本片压 protocol/methods/indexes/root governance。
- 负知识：所有 contract-map anchors、`behavior-eval-evidence` 的 SCENARIO_IDS/CAPABILITY_SLICE_IDS 检查、`bugs README` 来源计数表（bug:new/index 更新）、活跃索引表/计数、`backlog-lifecycle` 的 required 词都保留。

## 方案与取舍

- **Behavioral What：** Current：多处重复散文、长篇协议/模板；Desired：极薄导航+规则摘要，字节累计 -35%，事实/测试锚点不变。
- **Pre-Agreed Seam：** 只改文档文本；不新增/删方法文件（7 canonical 不变）。
- **Out of Scope：** 不改 checks/rules 或测试；除 `BEHAVIOR-EVAL-PROTOCOL` 外不动 docs；不丢 contract anchors、scenario IDs、bug source table。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 9 anchors + contract-map 24 rows 仍过；behavior-eval scenario/slice IDs 全在；required 词全在 |
| 状态 | 7 canonical methods 仍在；bug-index markers/来源表在；active issue index 表/计数在 |
| 边界 | 控制面 45 files 198,268→154,329B（-43,939，-22.16%）；累计 247,159→154,329（-92,830，-37.56%，≤160,653）；每个删改文件保留测试依赖文本 |
| 多出口 | verify（docs/contract/backlog/notes/code-invariants）、test 1363、check:full |
| 信任边界 | 只改文档；安全边界/授权文本保留（不删 owner-only/schedule/只读等） |
| 漂移 | 相关测试锁 anchor/词/ID；本片无新 gate；测试计数不变 |

## 真实面

真实面：`pnpm verify`、`pnpm test` 1363/1363、`pnpm gate:negative` 106、`pnpm check:full`、`node /tmp/control-plane.ts` 45-file 计量。

## 验收标准

1. **AC-1 · 目标达成**：45 唯一文件控制面 **154,329B ≤160,653B**（相对 247,159 净减 **37.56%**）；文件清单见本卡「计量文件清单」，`wc -c` 可复算（不含 issue/bug/research 卡）。
2. **AC-2 · 不破契约**：`pnpm verify` 绿（contract-map 24 rows、behavior-eval scenario/slice ID、links、backlog/notes/code-invariants）；`pnpm test` 1363/1363（含 bugs.tooling 来源计数、backlog-lifecycle、zero-approval-startup 等）；`gate-negative` 106。
3. **AC-3 · 门禁**：`pnpm check:full` exit 0。

## 落地记录

开工：2026-12-29。改动：`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`_backlog/methods/*` 7 份（README 未改）、`_backlog/{README,AGENTS,bugs/README,issues/README,research/README}.md`、`AGENTS.md`、`CHARTER.md`、`CODING_STANDARDS.md` + 卡/记录。

- **基线：** A2-7 commit c04662d 实算 198,268B（累计 -19.78%）；本片后 154,329B（-43,939，-22.16%），累计 -37.56%（压 RULE-ENFORCER-MAP 恢复余量后）。
- **实现：** 协议 14,093→9,246B；methods 43,270→…（详见整理）；`_backlog` 文档/根治理压缩；保留所有 anchor/ID/来源计数表/bug-index markers/required 词。初测 bug:new 测试因来源表被删红 → 已补回 6 行来源表；随后再压掉 375B 段。
- **绿：** `pnpm verify` ok（69 issues、24 contract rows、46 notes、7 methods）；`pnpm test` **1363/1363**；`pnpm gate:negative` 106/35.7s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 30.04s，dist-smoke ok）。首次 check:full 在 loadavg ~12 下 test/verify/gate/runtime 全过，唯 dist-smoke page probe 120s 超时；单跑 240s 通过后重跑全量过（load flake）。
- **Review 轮次：** 首轮 Spec∥Standards 均报 P1（bugs fence 坏、escape/validation/AGENTS/protocol 关键安全/契约细节被压掉、45 文件清单未披露/数字错），逐项修后复核：所有 P1 关闭。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-8-spec-review` ∥ Standards `a2-8-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node checks/rules/backlog.ts verify`；`pnpm verify`；`pnpm test`；`pnpm gate:negative`；`pnpm check:full`；`wc -c` 45-file 清单复算（见上）。
- **结果：** 首轮 P1（代码 fence 坏/安全规则被删/计量不可复算）→ 全部修；复核 **PASS**（0 P0/P1）。
- **发现：** ① 45 文件清单+复算命令已写入卡；154,329B（含本卡活跃行）≤160,653，累计 -37.56%；② 恢复 escape「未解决 P1/P2 不得已结」/类级守卫三条件、validation 安全规则/判据形状/reading protocol、AGENTS 审查触发、protocol 的 `必须谈的条款：`/runOverview/补材料清单/Tier3 锚点/loopback allowlist；③ bugs README 4-backtick fence 修好；④ RULE-ENFORCER-MAP 压到 4,492B（保留 code/client rule ids+概述；若干旧行概述化，P2 取舍）；⑤ 首次 check:full dist-smoke 240s timeout flake；重跑过。
- **未覆盖：** RULE-ENFORCER-MAP 旧长述压缩为概述（P2）；控制面仅 45-file 口径，不含 issue/bug card；真实模型未跑。

审查：通过 — Spec (a2-8-spec-review) ∥ Standards (a2-8-standards-review) / 2026-12-29 / A2-8 control-plane 35%.

```json issue-evidence
{
  "changes": [
    "docs/verification/BEHAVIOR-EVAL-PROTOCOL.md",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "_backlog/methods/*.md",
    "_backlog/README.md",
    "_backlog/AGENTS.md",
    "_backlog/bugs/README.md",
    "_backlog/issues/README.md",
    "_backlog/research/README.md",
    "AGENTS.md",
    "CHARTER.md",
    "CODING_STANDARDS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 目标达成：45 唯一文件 ≤160,653B，相对 247,159 净减 ≥35%", "result": "pass", "evidence": "154,329B（含本卡活跃行；-92,830，-37.56%）；清单+wc -c 命令见卡；归档后少本卡活跃行" },
    { "criterion": "AC-2 不破契约：verify 绿；test 1363/1363；gate-negative 106", "result": "pass", "evidence": "verify ok（24 contract rows /69 issues/46 notes/7 methods）；test 1363/1363；gate 106/35.7s；bugs source table/bug-index/backlog-lifecycle/zero-approval/contract-map 均过" },
    { "criterion": "AC-3 check:full exit 0", "result": "pass", "evidence": "第二次 check:full exit 0（tests 30.04s、dist-smoke ok；第一次 dist-smoke 120s load flake）" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "RULE-ENFORCER-MAP 由 13,706→4,492B：保留 code/client rule ids+概述，部分旧行改为概述（P2 取舍）",
    "控制面计量不含 issue/bug/research 卡与 docs 非契约/notes；只覆盖 disclosed 45 files",
    "首次 check:full dist-smoke 120s timeout（240s 单跑/重跑全量过）",
    "真实模型未跑"
  ]
}
```

## 计量文件清单（45）

```
.agents/skills/AGENTS.md
.agents/skills/deals-bug-fix/SKILL.md
.agents/skills/deals-bug-hunt/SKILL.md
.agents/skills/deals-gates/SKILL.md
.agents/skills/deals-issue-landing/SKILL.md
.agents/skills/deals-run/SKILL.md
.agents/skills/deals-tdd-bdd/SKILL.md
AGENTS.md
CHARTER.md
CODING_STANDARDS.md
_backlog/AGENTS.md
_backlog/README.md
_backlog/bugs/README.md
_backlog/issues/README.md
_backlog/methods/README.md
_backlog/methods/backlog-sweep.md
_backlog/methods/bug-to-fix.md
_backlog/methods/escape-surface.md
_backlog/methods/issue-to-landing.md
_backlog/methods/issue-to-note.md
_backlog/methods/requirements-elicitation.md
_backlog/methods/validation-design.md
_backlog/research/README.md
checks/AGENTS.md
deals-workspace/AGENTS.md
docs/AGENTS.md
docs/design/AGENTS.md
docs/operations/AUTHORIZATION.md
docs/operations/OPERATIONS.md
docs/verification/BEHAVIOR-EVAL-PROTOCOL.md
docs/verification/RULE-ENFORCER-MAP.md
notes/AGENTS.md
notes/implemented/AGENTS.md
notes/proposed/AGENTS.md
notes/rejected/AGENTS.md
packages/dsh-deals-butler/AGENTS.md
packages/dsh-deals-butler/presets/AGENTS.md
packages/dsh-deals-butler/presets/deals/skills/AGENTS.md
packages/dsh-deals-butler/src/client/AGENTS.md
packages/dsh-deals-butler/src/engine/AGENTS.md
packages/dsh-deals-butler/src/host/AGENTS.md
packages/dsh-deals-butler/src/tools/AGENTS.md
probes/AGENTS.md
tests/AGENTS.md
tools/AGENTS.md
```

复算：把上面 45 行写入 `/tmp/cp-files.txt` 后 `xargs wc -c < /tmp/cp-files.txt | tail -1`（最后一列=total）。基线 247,159B 来自 A2-6 前同清单实算；A2-7 commit 为 198,268B。不计 `_backlog` 卡片正文、`docs` 其他、`notes`、`_backlog/research` 材料、`_backlog/_archived`。本卡文件不在 45 文件内；本卡在 `_backlog/issues/README.md` 的活跃行已计入。

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 完成。
