---
status: 已修
severity: P1
opened: 2026-12-20
source: gate
---

# BUG-078：新开的已结 issue 只要不写 `## 落地记录`，就直接跳过 验收标准/issue-evidence/审查 三道硬门（opened 2026-12-20 仍可用）

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 04-settled-issue-no-landing.ts（exit 1 = 门禁没拒绝）

## 症状

构造 _backlog/_archived/settled_issues/2026-12-20-no-landing.md（status 已结、opened 2026-12-20，仅有去向链接与逃逸面/反例走查）→ `node checks/backlog.ts verify` 与 `node checks/verify.ts` 都 exit 0；卡内没有 验收标准、issue-evidence、审查。verifyIssueCard 的证据分支挂在 `landing !== null && landing.trim() !== ""` 上，没有日期/历史限定；同一个缺口也适用于只写空 `## 落地记录` 标题的新卡。

预期：opened ≥ 2026-12-19 的新卡不能以「没有落地记录」自称历史卡；必须为非空 ## 验收标准 + issue-evidence + 审查：行，缺一即 backlog:verify 红。

## 分诊与授权

- 严重级：P1 — P1 — 已结卡的验收/审查/证据硬门被一行省略整体绕过；新卡可在零机器证据下归档，且两个门禁都绿。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/04-settled-issue-no-landing.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：_backlog/AGENTS.md:39（已结 = 有 ## 落地记录 的卡另有非空 ## 验收标准 + json issue-evidence + 审查：行；旧卡没有 ## 落地记录 的按历史卡处理）；checks/README.md:35（opened ≥ 2026-12-19 的已结 issue 硬门）

## 根因（假设 → 已证）

checks/backlog.ts:445, 464-472（`if (status === 已结 && landing !== null && landing.trim() !== "")`）

旧卡豁免本意可保留，但应以 opened 截止日（或 legacy 判定）区分；仅补「必须有 landing」会把历史卡搞红。建议 reproduced 卡只用于复核，未写回仓内 _backlog。

未验证边界：未修改真实 _backlog；只在临时副本上跑 gate。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [04-settled-issue-no-landing.ts](../../../tests/repro/BUG-078/04-settled-issue-no-landing.ts)
- [repro-common.ts](../../../tests/repro/BUG-078/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/backlog.ts",
    "tests/checks/backlog.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-078/04-settled-issue-no-landing.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-078/04-settled-issue-no-landing.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-078/04-settled-issue-no-landing.ts"
  }
}
```
