---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C3-2：一手真模型 Smoke 尝试 — 无凭据如实 blocked

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C3）

**授权：** 用户 2026-12-29 goal 直派（C3 真模型 Smoke 记录）。只读 `--inherit-default-model`，不写 `~/.dsh`；仅写 `docs/verification/BEHAVIOR-EVAL-SMOKE-ATTEMPT.md` + 记账。

**问题与期望结果：** C3 要求产出首份一手真模型 Smoke 记录（无凭据如实 blocked）。期望：真实执行 `pnpm probe:behavior-eval:live --tier smoke --inherit-default-model --out /tmp/c3-smoke-report.json --concurrency 4`；若失败，记录命令、exit、原始 warning，保持 `behavior-eval-current` unverified，不伪造报告。

**实测结果：** 命令 `pnpm probe:behavior-eval:live --tier smoke --inherit-default-model --out /tmp/c3-smoke-report.json --concurrency 4` 先 build 成功；随后 exit 1，输出：
- `behavior-eval-live-runner warning: deals-butler: no credentials for the selected model provider were found in <HOME>/.dsh/.credentials.yaml; no credentials were copied.`
- `behavior-eval-live-runner: no inherited model overlay or credentials found under ~/.dsh (read-only)`

**结论：** blocked — 无凭据，未产生真模型 Smoke 报告；`behavior-eval-current.json` 保持 `unverified`；并发已由 C3-1 单测验证，但 `<3min` 真模型计时未验证；已写 `docs/verification/BEHAVIOR-EVAL-SMOKE-ATTEMPT.md`。

**未决问题：** 有凭据后需复跑上述命令并 `--record`；V0.2 SDK Seam 预埋未做（C3-3）。

## 已知与未决

- 研究依据：卷四 §2.4；C3 exit「产出首份一手真模型 Smoke 记录（无凭据如实 blocked）」。
- 不重复：C3-1 并发执行器已落；此片是实际尝试与 blocked 记录。
- 负知识：未改 ~/.dsh；未写 fake report；未把 unit 并发测冒充真模型 <3min。

## 方案与取舍

- **Behavioral What：** Current：仅 unverified；Desired：尝试真实 Smoke，无凭据则 blocked 记录原始输出。
- **Pre-Agreed Seam：** 只读 `--inherit-default-model`；输出 `/tmp/c3-smoke-report.json` 未生成；写 attempt doc。
- **Out of Scope：** 配置凭据、写全局 profile、伪造模型记录；V0.2 Seam。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 命令/exit1/两条 warning 记录；attempt doc；behavior unverified 未改 verified |
| 状态 | 无 `/tmp/c3-smoke-report.json`；无真模型报告；C3-1 并发测仍绿 |
| 边界 | 不写 ~/.dsh；不改 preset；不要求用户凭据以外的面 |
| 多出口 | 记录在 issue + VERIFICATION + attempt doc；unverified reason 更新 |
| 信任边界 | 只读继承失败即止；无 API key；无假数据 |
| 漂移 | verify/backlog 检查；数字 1381/1381 不变 |

## 真实面

真实面：真命令 exit 1 + 原始输出；attempt doc；`pnpm verify`；`pnpm check:full`；无真模型 Smoke 报告（blocked）。

## 验收标准

1. **AC-1 · 尝试**：真实运行 `probe:behavior-eval:live --tier smoke --inherit-default-model --concurrency 4`；记录 exit1 与原始 warning。
2. **AC-2 · 诚实 blocked**：`behavior-eval-current` 保持 unverified；attempt doc 记录 blocked；不产生假 report；C3-1 并发单测保持绿。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`check:full` exit0（文档-only 不改测试）。

## 落地记录

开工：2026-12-29。改动：`docs/verification/BEHAVIOR-EVAL-SMOKE-ATTEMPT.md`、VERIFICATION、ROADMAP、索引、behavior evidence unverified reason。

- **先红依据：** 无凭据命令实测 exit1；输出两条 warning；无报告生成。
- **实现：** 写 attempt doc；更新 `behavior-eval-current` unverified 原因包含 blocked。
- **绿：** 文档记录；verify ok；`gate-negative` 106/35.2s；`check:full` exit0（tests 27.30s、interaction 17.3s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制）；以真实命令退出码/原始 warning 与全量门禁为证，待复审。
- **命令：** `pnpm probe:behavior-eval:live --tier smoke --inherit-default-model --out /tmp/c3-smoke-report.json --concurrency 4`（exit1，两条 no credentials warning）；`pnpm test` 1381/1381；`pnpm verify`；`check:full` exit0。
- **结果：** 无凭据 blocked；未生成 `/tmp/c3-smoke-report.json`；behavior-eval-current 保持 unverified；attempt doc 记录；C3-1 并发单测仍绿。
- **发现：** 凭据失败发生在任何模型会话启动之前（build 成功后即退出）；只读继承路径未找到 `<HOME>/.dsh/.credentials.yaml` 的可用凭据；未写 `~/.dsh`。
- **未覆盖：** 无真模型 Smoke 报告、无 <3min 实测、无 Tier2/Tier3 抽检；V0.2 SDK Seam 未做；本轮未派生双轴（审查：跳过）。

审查：跳过 — 本轮未派生双轴子代理；真实 Smoke 尝试 blocked（无凭据），1381/1381、verify、gate 106、check:full exit0。

```json issue-evidence
{
  "changes": [
    "docs/verification/BEHAVIOR-EVAL-SMOKE-ATTEMPT.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 尝试：真实运行 probe:behavior-eval:live --tier smoke --inherit-default-model --concurrency 4；记录 exit1 与原始 warning", "result": "pass", "evidence": "命令 exit1；两条 no credentials warning；attempt doc 记录" },
    { "criterion": "AC-2 诚实 blocked：behavior-eval-current 保持 unverified；attempt doc；不产生假 report；C3-1 并发测仍绿", "result": "pass", "evidence": "unverified reason 更新；attempt doc；/tmp report 未生成；1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、check:full exit0", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/35.2s；check:full exit0（tests 27.30s、interaction 17.3s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm probe:behavior-eval:live --tier smoke --inherit-default-model --out /tmp/c3-smoke-report.json --concurrency 4", "exit": 1 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实 Smoke blocked：~/.dsh 无模型凭据（exit1，两条 warning），无真模型报告",
    "无 <3min 实测、无 Tier2/Tier3；V0.2 SDK Seam 未做",
    "本轮未派生双轴子代理"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 C3-3（V0.2 Seam）。
