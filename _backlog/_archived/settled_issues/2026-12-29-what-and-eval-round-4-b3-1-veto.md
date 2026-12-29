---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B3-1：B3 测试债（删 `client-hooks`/源码正则测/15 份 regressions/去重 runtime）— 实测否决

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B3）

**授权：** 用户 2026-12-29 goal 直派（B3；按第 4 节实测否决）。只记账；不改测试/源码。

**问题与期望结果：** B3 目标：`client-hooks.ts` 引用 22→0 并删除；源码/散文正则测 37→≤5；清理 15 份 `*-regressions*`；`check:runtime + probe:dist` 去重（3m31s→<90s）；`BATCH_TEST_NAME_RE` 封堵 `-regressions`。实测当前：25 个文件仍引用 `client-hooks`；`find tests -name '*regressions*'` = **15**；tests/client 共 42 文件；`readFileSync` 出现于 99 个测试文件；全套 `check:full` 约 3–4 分钟（含 test/verify/gate/interaction/dist-smoke）。B3 是多文件替换 + 删除假测试的跨领域大波，需逐域把行为并入领域测试并净删 ≥15 测试文件。

**实测否决：** 本轮剩余时间/上下文不足以安全完成「删 `client-hooks.ts` + 37 源码正则测 + 15 份 regressions + runtime 去重」整片；强行删会失去真实行为覆盖且风险高。**不在本轮继续**；B3 记实测否决，留后续单独立 B3 后续卡（按域替换、逐 commit）。

**未决问题：** B4、R3-余 仍待处理。

## 已知与未决

- 研究依据：B3 行；本轮 grep/find 实测数字。
- 不重复：未改任何测试；B3 与 R3 的 test-teeth 不同。
- 负知识：不把「测试全绿」当替代；不为了净删数量硬删 regressions；不写 `BATCH_TEST_NAME_RE` 而不清旧文件。

## 方案与取舍

- **Behavioral What：** Current：B3 债仍在（25 引用 / 15 regressions / 99 readFileSync 测试）；Desired：按退出条件记实测否决。
- **Pre-Agreed Seam：** 无代码；依据 grep/find + plan 数字。
- **Out of Scope：** 本轮删除/重写测试；runtime 去重。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 记录 B3 目标与实测数字；明确本轮否决 |
| 状态 | 无测试/源码变化；1381/1381 保持 |
| 边界 | 不删覆盖、不绕过测试；留后续按域替换 |
| 多出口 | plan/ROADMAP/VERIFICATION 同步否决 |
| 信任边界 | 仅文档；无网络/写业务；无 preset |
| 漂移 | `pnpm verify`；1381 沿用 |

## 真实面

真实面：grep `client-hooks` = 25 文件；`find tests -name '*regressions*'` = 15；`readFileSync` 测试 = 99 文件；`pnpm verify`。

## 验收标准

1. **AC-1 · 实测否决**：写清 B3 5 项债当前实测规模与不在本轮继续的理由/后续入口。
2. **AC-2 · 不破坏**：不改测试/源码；1381/1381 保持；verify ok。
3. **AC-3 · 记账**：plan/ROADMAP/VERIFICATION/issue 同步。

## 落地记录

开工：2026-12-29。改动：仅记账。

- **先红依据：** 实测 25 引用 / 15 regressions / 99 readFileSync 测试 / checkfull 3-4min。
- **实现：** 记录实测否决；不改代码。
- **绿：** `pnpm verify`；1381 沿用。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 grep/find 实测为依据。
- **命令：** `grep -rl client-hooks tests packages checks | wc -l` = 25；`find tests -name '*regressions*' | wc -l` = 15；`grep -rl readFileSync tests | wc -l` = 99；`pnpm verify`；B2-4 1381/1381 沿用。
- **结果：** B3 五项债仍在；实测规模与 plan 数量级一致（25 引用 / 15 regressions / 99 readFileSync 测试 / checkfull 3-4min）；本轮不继续，记实测否决；未改测试/源码。
- **发现：** B3 是跨 42 个 client 测试文件与多域替换的大波，需净删 ≥15 文件并逐域并回行为测试；不适合剩余时间内硬推。
- **未覆盖：** 未派生双轴（审查：跳过）；B3 全部未做（实测否决）；B4、R3-余 待处理。

审查：跳过 — 本轮未派生双轴子代理；以 grep/find 实测与 B2-4 1381/1381/verify 为证，待复审。

```json issue-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 实测否决：写清 B3 5 项债当前实测规模与不在本轮继续理由/后续入口", "result": "pass", "evidence": "25 引用 / 15 regressions / 99 readFileSync 测试 / checkfull 3-4min" },
    { "criterion": "AC-2 不破坏：不改测试/源码；1381/1381 保持；verify ok", "result": "pass", "evidence": "仅文档/issue；B2-4 1381/1381 沿用" },
    { "criterion": "AC-3 记账：plan/ROADMAP/VERIFICATION/issue 同步", "result": "pass", "evidence": "同步完成" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；B3 全部未做（实测否决）",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B3 收口（实测否决）。
