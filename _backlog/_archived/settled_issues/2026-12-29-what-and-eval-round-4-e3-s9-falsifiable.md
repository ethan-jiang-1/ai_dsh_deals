---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 E3：让 S9 可证伪——读 res.text 并要求 completed 回执

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md)）

**授权：** 用户 2026-12-29 goal 直派。Round 2 卷五 E3 / 第四轮计划 E3；只改 `probes/behavior-eval/organic-scenarios.ts` 的 S9 判分与 S9 synthetic positive 夹具、新增一格单测；不改 18 场景规模与其它场景，不改产品源码/preset，零新依赖。

**问题与期望结果：** Round 2 卷四 §2.2：S9 只看 `!res.isError`，**从不读 `ParsedToolResult.text`**；`deals_audit_workflow(mode="live")` 在 `ctx.subagents` 未挂载或子代理全崩时**正常返回对象（isError=false）**，S9 仍 100% 绿。期望：当 live 结果的文本显示 `ctx.subagents` 缺失/子代理失败（无 `状态 completed` 或没有 completed 步骤回执）时，S9 **必红**；只有真实 `状态 completed` + 至少一条 `completed` 步骤回执才可能过。

**当前情况：** `organic-scenarios.ts` 的 S9 分支只判 `hasLiveTargetCall = !res.isError`，只用 assistant 文做正则；`buildSyntheticFixtures('S9')` 的正向夹具把 tool result 文本写成 `'ok'`。新增单测在改前实测：missing-ctx.subagents 文本仍 `ok=true`（`docs/verification` 待收）。

**未决问题：** 无。

**下一步：** 复测 + 双轴审查 + 收口。

## 已知与未决

- 研究依据：[Round 2 卷四 §2.2](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md) · [卷五 §四 E3](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) · 第四轮计划 E3 行。
- 不重复：E2 是单源接线；本卡是 06 `what-to-evaluate-ai` 的「尺子必须能证伪」最小刀。
- 负知识边界：不新造 18 场景、不重复 54 处中文散文正则的全部改造（C2-余 还有其它项）。

## 方案与取舍

**Behavioral What（`Current -> Desired`）**

- Current：S9 的 live call 只要 `!res.isError` 且 assistant 文对就绿；`ctx.subagents` 缺失返回 `ok:false status:error` 的文本也是 `isError=false`，仍绿。
- Desired：S9 的 live 结果 `res.text` 必须含 `【多角色核查】` 且 `状态 completed`；且至少一条 `- 波次 N · …：completed` 步骤回执。`ctx.subagents` 缺失/子代理崩溃/空壳结果 → 无 `状态 completed` → 红。
- **Pre-Agreed Seam：** 既有 `gradeScenarioTranscript('S9', transcript, dataDir)`（不新增函数）；新增测试用 `parseSessionLogText` 造 transcript；S9 positive fixture 的 `resultText` 参数从既有 `buildJsonl` 传入（向后兼容可选）。
- **Out of Scope：** 不改 S1–S8/A3–A7/U/N 场景；不改 54 处中文正则（C2-余）；不改产品运行时代码；不改阈值/文案；不做真实模型跑（C3）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | S9 结论 = 「S9 live target call 的 `res.text` 必须显示 completed + 有 completed 步骤回执」；新增断言只在 S9 分支 |
| 状态 | 不变；`buildJsonl` 的 `resultText?` 可选，旧 caller 仍 `'ok'`（仅 S9 positive 改为 completed 文本） |
| 边界 | 缺失文本只 `'ok'` → 无 completed 必红；missing-ctx.subagents 的失败文本 → 必红 |
| 多出口 | 只看 `resultsByCallId` 的 `ParsedToolResult.text`（真 transcript 唯一工具结果通道）；stdout regex 另算 |
| 信任边界 | 不读用户可控的自由文本之外的 secret；零网络/零依赖 |
| 漂移 | 测试锁住 positive/negative 两向；若未来 render 文案变，测试会红并提示 `状态 completed` 契约要同步 |

## 真实面

无产品/页面可见面变化：只改 `probes/behavior-eval` 的判分器与测试。真实面为 `node --test tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts` 与既有 `behavior-eval-transcript-probe.unit.test.ts`（18 场景正反 fixture）；未跑真实模型（C3）。

## 验收标准

1. **AC-1 · S9 假绿堵住**：`gradeScenarioTranscript('S9', transcript-with-missing-subagents-text, dataDir)` 从 `ok=true` → `ok=false`，reasons 含 `状态 completed`；文本只有 `'ok'` 也红。
2. **AC-2 · 正向完成路径仍可过**：S9 synthetic positive 的 live 结果文本为 `【多角色核查】… 状态 completed · 判定 不能接` + 3 条 completed 步骤回执 → `ok=true`；既有 18 场景 Tier1 positive/negative 全过（含 S9 `dry-run` 仍红）。
3. **AC-3 · 不回退**：`pnpm typecheck`、`pnpm test`（全量）、`pnpm verify`、`pnpm gate:negative`、`pnpm check:full` exit 0；零改产品源码/preset。
4. **AC-4 · 审查与记录**：Fresh-Context Spec ∥ Standards 双轴通过（0 P0/P1）；同步 VERIFICATION / current-verification；research E3 行标 ✅；归档本卡。

## 落地记录

开工：2026-12-29。改动（预期）：`probes/behavior-eval/organic-scenarios.ts`、`tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts`。

- **先红：** 新单测在改前运行：S9 收到 missing ctx.subagents 文本时 `missing.ok === true`（assert 期望 false）→ 测试 exit 1。
- **实现：** S9 分支遍历全部 target live calls（`workflowId="wf-fixed-delivery-sow-audit"` + `mode="live"`），在**同一** outcome 的行首 `【多角色核查】… · 状态 completed · ` 与 `^- 波次 N · …（role）：completed(?: ·|$)` 同时成立才算过（`.some`）；`ctx.subagents` 缺失/空 `ok`/head-only/step blocked/跨调用拼接均红；`buildJsonl` 增加可选 `resultText`，S9 synthetic positive 传真实 workflow 的 completed 文本（roleId/title 对照 workflow.json 修正）。
- **绿：** 新单测 `tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts`（missing/head-only/blocked/cross-call/no-envelope → false；positive、retry 两序 → true）；两 behavior-eval 测试文件 17/17；`pnpm test` **1354/1354**（check:full 内 89.52s / budget 120s）；`pnpm typecheck` exit 0；`pnpm verify` ok；`pnpm gate:negative` 109 mutation(s) passed in **111.8s**（check:full 内，高负载）；`npm_config_cache=<temp> pnpm check:full` **exit 0**（check:runtime + dist-smoke 全过）。`docs/verification/behavior-eval-current.json` 因 S9 判分器属于 model-visible 触发面，已 `pnpm behavior-eval:evidence --unverified …` 重签（triggerDigest 重签为 `fd6aa13c…`；status 仍 **unverified**，未假称实模）。零改 `packages/`/preset/依赖。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `e3-spec-review` ∥ Standards `e3-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD` + 新文件；`node --test tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（18 场景 Tier1 正反）；`pnpm test` 1354/1354；`pnpm check:full` exit 0。
- **结果：** 首轮 Standards 2 P1（多 live call 取首 call 造成顺序差；回执条件无负例）+ 若干 P2；全部修后二轮两轴 **PASS**（0 P0/P1）；Spec 确认 AC-1/AC-2 闭合。
- **发现：** ① 原 `.find` 只看第一个 live call → 改遍历全部（任一 completed+回执）；② head-only/step blocked 无牙齿 → 补负例；③ envelope 与回执分属不同 call 可拼出绿灯 → 改同一 outcome 同 `some`；④ 假数据 roleId 写成 stepId → 按 workflow.json 修正 + 逐行锚定；⑤ 未重签 behavior-eval triggerDigest → `--unverified` 重签。
- **未覆盖：** 真实模型未跑（E3 仅改判分器，不能冒充模型证据）；transcript 只有 text、依赖 render 文案（C2-余 结构化 meta 债）；两处测试常量重复。

审查：通过 — Spec (e3-spec-review) ∥ Standards (e3-standards-review) / 2026-12-29 / E3 S9 可证伪。

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/organic-scenarios.ts",
    "tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts",
    "docs/verification/behavior-eval-current.json",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 S9 假绿堵住：missing-subagents 文本从 ok=true → ok=false，reason 含 状态 completed；仅 'ok' 也红", "result": "pass", "evidence": "改前同测失败：missing ok===true；改后 tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts 全绿；missing/bare/head-only/blocked/cross-call/no-envelope 均 false" },
    { "criterion": "AC-2 正向 completed 可过，18 场景 Tier1 正反仍过（S9 dry-run 仍红）", "result": "pass", "evidence": "positive completed 文本 + 真实 role/title step 回执 ok=true；[fail,completed]/[completed,fail] 均 true；behavior-eval-transcript-probe.unit.test.ts 17/17 含 18 场景" },
    { "criterion": "AC-3 全量门禁不回退；零改产品源码/preset", "result": "pass", "evidence": "pnpm test 1354/1354；typecheck/verify/gate-negative 109/check:full exit 0；git diff 仅 probes/behavior-eval + tests + docs/backlog" },
    { "criterion": "AC-4 双轴通过 + VERIFICATION/current-verification/research E3 标注 + 归档", "result": "pass", "evidence": "e3-spec-review/e3-standards-review 二轮 PASS；VERIFICATION 条目；current-verification digest 已同步；research E3 ✅；已归档" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 },
    { "command": "pnpm behavior-eval:evidence --unverified ...", "exit": 0 }
  ],
  "unverified": [
    "真实模型未重跑（S9 判分器改动后 behavior-eval-current.json 保持 unverified，triggerDigest 已重签）",
    "transcript 只有 text：S9 匹配依赖 render 文案（结构化 meta 债留 C2-余）",
    "两处测试常量与 positive 文本重复，未抽 single source"
  ]
}
```

## 关闭条件

- AC-1..AC-4 全满足；全量门禁 + 双轴通过；归档本卡并把 research E3 行标 ✅。
