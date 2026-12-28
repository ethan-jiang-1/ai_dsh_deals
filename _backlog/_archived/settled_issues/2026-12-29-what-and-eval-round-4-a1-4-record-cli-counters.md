---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A1-4：--record 写侧计数缺省不得默认 0

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A1-余）

**授权：** 用户 2026-12-29 goal 直派。只改 `tools/governance/behavior-eval-evidence.ts`（`--record` / `--record-diagnostic` 的 summary 数值严格读取）和新增一个 CLI 契约测试；不改产品/preset/依赖。

**问题与期望结果：** A1-1 已把 **verify** 侧 verified 分支的 `Number(summary.timeoutCount ?? 0)` 收紧为现存非负整数；但**写侧** `--record` 仍 `Number(summary.timeoutCount ?? 0) !== 0`，缺字段的报告会被 `--record` 接受并写出 verified 记录（随后 `pnpm verify` 才会红）。`--record-diagnostic` 的 7 个 summary 字段也 `?? 0`。期望：写侧与 verify 同口径——summary 计数必须为**现存非负整数**，缺省/字符串/负数/小数一律拒绝，绝不默认 0；`--record` 的 verified 正常 0 失败报告不受影响。

**当前情况：** 新 CLI 契约测试 `tests/checks/behavior-eval-evidence-record-counter-strict.contract.test.ts` 用 temp repo 副本跑 `--record`（summary 缺 `timeoutCount`）：改前 exit 0（写出了 verified 记录，**红**）；改后 exit≠0 且 stderr /stdout 点名 `timeoutCount`（**绿**）。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：A1-1 的 `tools/governance` 同机制残留（Spec P2）；第四轮计划 A1-余。
- 不重复：A1-1 已修 verify 侧 `checks/rules/behavior-eval-evidence.ts`；本卡只修写侧 CLI，复用同一语义（非负整数）。
- 负知识：不改 `--record` 的正常路径字段要求；`--record-diagnostic` 的报错文案从 `diagnostic report summary.totalRuns must be...` 改为 `diagnostic report summary.totalRuns must be a non-negative integer...`（既有 CLI 测试只断言触发原因，不复读旧文案）。

## 方案与取舍

- **Behavioral What：** Current：`--record` 的 `summary.timeoutCount` 缺失 → 当 0 → 写 verified；Desired：缺失/非法 → 抛错拒绝写。
- **Pre-Agreed Seam：** `tools/governance/behavior-eval-evidence.ts` 的 `--record` / `--record-diagnostic` 已有路径；新增局部 `requireSummaryInt(summary, field, context)`，不新导出。
- **Out of Scope：** 不动 verify 侧（A1-1 已完成）；不改 report schema/文案以外的正常路径；不重签 behavior-eval-current。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 写侧 summary 7 计数（diagnostic）/3 计数（record）必须现存非负整数；缺省不默认 0 |
| 状态 | 正常 0 失败 verified 报告仍能记录（既有 `behavior-eval-evidence.contract.test.ts` 的 diagnostic badReport 等全绿） |
| 边界 | `0` 接受；string/负/小数/undefined 拒绝；record 拒绝后不写 record |
| 多出口 | `--record` 与 `--record-diagnostic` 共用 `requireSummaryInt`；verify 侧另已有严格校验 |
| 信任边界 | 仅本地 CLI/文件；无网络/依赖 |
| 漂移 | 新增 CLI 契约测试用 temp repo 副本，端到端断言 exit 与点名字段 |

## 真实面

真实面是 `node tools/governance/behavior-eval-evidence.ts --record <report>` CLI 的 exit code / stderr；`pnpm test` 中新增 CLI 契约测试；以及 `pnpm verify`。

## 验收标准

1. **AC-1 · 先红后绿**：temp repo 副本中 `--record` 对缺 `summary.timeoutCount` 的 18/18 pass^3 报告改前 exit 0（写出 verified），改后 exit≠0 且输出点名 `timeoutCount`，且不写 `behavior-eval-current.json`。
2. **AC-2 · 同行收紧**：`--record-diagnostic` 的 summary 7 数值改 `requireSummaryInt`（现存非负整数，不 `?? 0`）；正常 `--record-diagnostic` 既有测试与 `behavior-eval-evidence.contract.test.ts` 全绿。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0；零改产品/preset/依赖。

## 落地记录

开工：2026-12-29。改动：`tools/governance/behavior-eval-evidence.ts`（新增 `requireSummaryInt`，record/record-diagnostic 计数严格读取）、新测 `tests/checks/behavior-eval-evidence-record-counter-strict.contract.test.ts`。

- **先红：** 新 CLI 测 temp repo 副本 + `--record` 缺 timeoutCount → exit 0；（Node test 断言 exit≠0 失败，exit 1）。
- **实现：** 增加 `requireSummaryInt`（typeof number / Number.isInteger / >= 0；否则 throw 点名字段，拒绝 default 0）；`--record-diagnostic` 7 字段与 `--record` 3 计数全改用它。
- **绿：** 新测 **2/2**（正常 `--record` 全 0 正控、缺 3 计数/'0'/-1/0.5 表驱动拒绝且 record 字节不变、`--record-diagnostic` partial 正控+缺计数拒绝）；`behavior-eval-evidence.contract.test.ts` 7/7；`pnpm typecheck` exit 0；`pnpm test` **1360/1360**；`pnpm verify` ok；`pnpm gate:negative` 109/38.8s；`npm_config_cache=<temp> pnpm check:full` exit 0（首次 dist-smoke 90s 超时，重试单跑 64.77s 过、check:full 重跑 exit 0：tests 1360/1360 28.81s）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a1-4-spec-review` ∥ Standards `a1-4-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；新测 2/2；三契约文件 12/12；temp 副本手工 `--record` / `--record-diagnostic` 正控；`pnpm verify` / `pnpm test` / `pnpm check:full`。
- **结果：** 二轮两轴 **PASS**（0 P0/P1）；初轮 Standards P1（缺正控/不写 record 断言）与 Spec P2 已补；AC-3 收口后通过。
- **发现：** ① `requireSummaryInt` 严格判 `typeof number && Number.isInteger && >=0`，record 3 计数 + diagnostic 7 字段全用；② 新测补正控、非法值表、record 字节不变、diagnostic partial；③ 首次 check:full dist-smoke 90s 超时（重跑单跑 64.77s 过 + check:full exit 0，属 load flake）；④ 残留 P2：与 verify 侧 `readNonNegInt` 双 owner、`field: string` 丢键、`:676/:679` 死校验、复制 repo helper 与 gate-invariants 重复。
- **未覆盖：** diagnostic 其余 6 字段未逐项覆盖；真实模型未跑；Windows 路径 skip 未验。

审查：通过 — Spec (a1-4-spec-review) ∥ Standards (a1-4-standards-review) / 2026-12-29 / A1-4 record CLI counters.

```json issue-evidence
{
  "changes": [
    "tools/governance/behavior-eval-evidence.ts",
    "tests/checks/behavior-eval-evidence-record-counter-strict.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 先红后绿：缺 timeoutCount 的 pass^3 报告改前 --record exit0，改后 exit≠0 点名 timeoutCount 且不写 record", "result": "pass", "evidence": "新 CLI 契约测：temp repo 副本，改前 exit 0，改后 exit≠0；record 字节前后相等" },
    { "criterion": "AC-2 --record-diagnostic 7 字段严格；正常 diagnostic/record 与既有 contract 全绿", "result": "pass", "evidence": "requireSummaryInt 7 字段；新测 diagnostic partial 正控+缺计数拒；behavior-eval-evidence.contract.test.ts 7/7" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0；零改产品/preset/依赖", "result": "pass", "evidence": "pnpm typecheck 0；test 1360/1360；verify ok；gate-negative 109/38.8s；check:full exit0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实模型未跑",
    "diagnostic 其余 6 字段未逐项覆盖",
    "首次 check:full dist-smoke 90s 超时（重试过，记 flake）",
    "与 verify 侧 readNonNegInt 双 owner；field:string 丢键；复制 repo helper 重复"
  ]
}
```

## 反例走查

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A1-余 完成。
