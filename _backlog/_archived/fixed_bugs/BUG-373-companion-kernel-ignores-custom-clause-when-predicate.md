---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-373：companion kernel 忽略 customClauses 的 when 谓词：false 条件条款照常触发，能接→有条件接

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane M：同一 overlay customClauses(when:false) 分喂 companion kernel 与 builtin，companion 有条件接 [test.never] vs builtin 能接 []

## 症状

companion kernel 对 `overlay.customClauses` 忽略 `when` 谓词（也忽略 `enabled`/`label`）：`false` 条件的条款照常触发。`src/index.ts` 的 `for (const c of overlay?.customClauses ?? []) rawClauses.push(...)` 无条​​件加入，不评估 predicate。复现：`companion: 有条件接 ['test.never']` vs `builtin: 能接 []`——同一个 `when:false` 的自定义条款，内置核不触发，companion 触发。条款无 params 也影响 mustNegotiate 文案。

## 分诊与授权

- 严重级：P1 — 自定义 kernel 与内置对同一 overlay.customClauses 结论相反（误加必谈条款，能接→有条件接）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel 的 customClauses 处理 / ② 行为
- DSH 不变量：同一事实同口径；条款谓词必须生效
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-m2-custom-clause.ts`
边界：`companion/src/index.ts` 的 `overlay?.customClauses` 循环 — 实际输出：

```text
companion: 有条件接 [ 'test.never' ] test.never params= undefined
builtin  : 能接 []
```

## 根因（假设 → 已证）

companion kernel 直接 push 所有 customClauses，没有按 `when` predicate 求值（也没有遵守 enabled）并漏 params。

## 牵出的失败类

自定义 kernel 忽略条款谓词（custom clause when ignored）｜处置：本轮仅建卡。

## 修法

companion kernel 对 overlay.customClauses 改为按 builtin 语义：enabled!==false 且 when 谓词用同 metrics（always/marginBps/cashTrapDays/rebateLocked/retentionBps）求值（新增 companionEvaluateClausePredicate），并带 label/demand params。

## 修复判据

when:false 不触发（companion==builtin）；when:true 触发并带 label。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-373' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-373 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-373' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/phase2-audit-fixes.contract.test.ts"
  },
  "mistakeClass": "companion-ignores-clause-when",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
