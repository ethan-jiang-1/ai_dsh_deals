---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-5：B2 剩余（≤15 导出 / policy 三分身 / branded types）— 实测否决

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 goal 直派（B2 剩余；按第 4 节「实测否决」）。只记账；不改代码。

**问题与期望结果：** B2 原目标：三入口导出 ≤15、死门面 0、合并 `policy` 三分身、`Cents`/`Bps` 等品牌类型。已落：B2-1/2/3 裁无调用宽桶到 workflow 23 / policy 40 / ledger 34；B2-4 export-width 棘轮 + 死门面 0 实测（`loadWorkspaceLedger`/`sessionStore.loadEvidence` 均有生产 caller）。本片对剩余目标做实测判断：是否值得继续在本轮做。

**实测：**
- ≤15：仍需迁移 workflow 8、policy 25、ledger 19 个**仍被 import** 的名字；`module-boundaries` 禁止 caller deep import（实测 B2-1 尝试 deep import 被拒并回退），只能改公共 API/调用方；当前棘轮已锁 23/40/34 防增长。
- policy 三分身：`archetype-override-store.ts` 1,102L / `archetype-registry.ts` 981L 仍在 policy 外；卷一指出的 3 组逐字重复仍存在（`FORBIDDEN_KEYS`/`FORBIDDEN_RECORD_KEYS`/`FORBIDDEN_DICT_KEYS` 定义与 `SAFE_ID_RE`/`SAFE_BUNDLE_ID_RE`/`SAFE_WF_ID_RE`）；grep 仍命中 28 处 forbidden-key 标识、20 处 safe-id 标识（含使用/定义）。
- branded types：`Cents`/`Bps` 等未建；卷一只存在 `ConfinedPath` 1 个品牌；跨 engine/tools/tests 的 `number` 金额/比例改动面大。
- **结论：** 本轮剩余时间/上下文下，继续做 ≤15/三分身/品牌类型属于跨多域重构，收益低于风险；**实测否决（不在本轮继续）**。已完成的宽桶裁剪 + 棘轮 + 死门面 0 保留；B2 以「部分落地 + 剩余实测否决」收口；若后续再做，应先迁调用方（不 deep import）并单独立 B2 后续卡。

**未决问题：** B3/B4/R3-余 仍待处理（见后续卡）。

## 已知与未决

- 研究依据：B2 行；卷一 §2.1 三分身；B2-1/2/3/4。
- 不重复：B2-1/2/3/4 已落；本片只记录剩余否决，不改代码。
- 负知识：不把否决写成完成；不 deep import 绕过 module-boundaries；不为了数字硬删仍被 import 的导出。

## 方案与取舍

- **Behavioral What：** Current：三入口 23/40/34（棘轮锁）；三分身/品牌类型未动；Desired：按退出条件给实测否决并收口。
- **Pre-Agreed Seam：** 无代码；依据 B2-4 的 entryExportWidths、module-boundaries 规则、卷一段落与 grep。
- **Out of Scope：** 继续迁 52 个调用名、合并 2,083L 两文件、branded types 全链改造。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 记录 B2 剩余 3 项目标与实测否决；B2-1..4 已落证据链 |
| 状态 | 无代码变化；棘轮继续防增长；入口宽度 23/40/34 保持 |
| 边界 | 不 deep import；不删仍用导出；不把否决当完成 |
| 多出口 | 计划表/ROADMAP/VERIFICATION/issue 同步否决 |
| 信任边界 | 仅文档；无网络/写业务；无 preset |
| 漂移 | `pnpm verify`；1381/1381 沿用（无代码） |

## 真实面

真实面：`verifyModuleBoundaries().entryExportWidths`（23/40/34）；grep 三分身标识；`wc -l` 两文件；`pnpm verify`；B2-4 1381/1381/checkfull exit0 沿用。

## 验收标准

1. **AC-1 · 实测否决**：写明 ≤15 需迁 8/25/19 个仍用名、deep import 被禁；三分身 2,083L/重复仍在；branded types 未建；给出「不在本轮继续」结论与后续入口。
2. **AC-2 · 不破坏既有**：不删/不改入口；棘轮与死门面 0 保持；无代码变更。
3. **AC-3 · 记账**：`pnpm verify` ok；B2 以部分落地+剩余否决收口。

## 落地记录

开工：2026-12-29。改动：仅记账。

- **先红依据：** 需测 B2 剩余规模；entryExportWidths 23/40/34；module-boundaries deep import 禁；两文件 2,083L；grep 28/20 命中。
- **实现：** 记录实测否决；不改代码。
- **绿：** `pnpm verify`；1381/1381 沿用。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以实测数字/规则为依据。
- **命令：** `verifyModuleBoundaries().entryExportWidths`（23/40/34）；`wc -l archetype-override-store.ts archetype-registry.ts`（2,083）；grep forbidden-key/safe-id 标识；`pnpm verify`；B2-4 1381/1381 沿用。
- **结果：** 记录 B2 剩余 3 项目标的实测否决：≤15 需迁 8/25/19 个仍被 import 的名字且 deep import 被 module-boundaries 禁；policy 三分身两文件 2,083L、3 组逐字重复仍在；branded types 未建、跨域改动大。不在本轮继续；B2 以部分落地+剩余实测否决收口。
- **发现：** B2 已完成部分（三入口裁剪 + 棘轮 + 死门面 0）有实际防复发价值；剩余三项目标是跨多域重构，不适合在剩余时间内硬推。
- **未覆盖：** 未派生双轴（审查：跳过）；未继续 ≤15/三分身/品牌类型（实测否决）；B3/B4/R3-余 待处理。

审查：跳过 — 本轮未派生双轴子代理；以 B2-4 1381/1381/verify 与实测数字为证，待复审。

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
    { "criterion": "AC-1 实测否决：≤15 需迁 8/25/19 个仍用名、deep import 被禁；三分身 2,083L/重复仍在；branded types 未建；不在本轮继续", "result": "pass", "evidence": "entryExportWidths 23/40/34；module-boundaries deep import 禁；wc 2,083L；grep 28/20 命中" },
    { "criterion": "AC-2 不破坏既有：不删/不改入口；棘轮与死门面 0 保持；无代码变更", "result": "pass", "evidence": "仅文档/issue 变更；B2-4 状态保持" },
    { "criterion": "AC-3 记账：pnpm verify ok；B2 部分落地+剩余实测否决收口", "result": "pass", "evidence": "pnpm verify ok；1381/1381 沿用" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm test (B2-4, no code since)", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理",
    "B2 剩余 ≤15/三分身/品牌类型为实测否决，不是完成",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B2 收口（部分落地 + 剩余实测否决）。
