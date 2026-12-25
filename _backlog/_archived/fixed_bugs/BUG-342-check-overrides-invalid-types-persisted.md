---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-342：checkOverrides.enabled/severity 无类型枚举校验：enabled:"false"、severity:"banana" 被持久化却不生效

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane C：saveArchetypeOverride 传 enabled:"false" / severity:"banana" / severity:123，ok:true 写盘，加载后门禁不变

## 症状

`checkOverrides.enabled` / `.severity` 没有类型/枚举校验：`enabled:"false"`、`severity:"banana"`、`severity:123` 全部 `ok:true` 写盘，但加载后门禁不变（`applyWorkflowOverride` 只认 `enabled===false` / `severity==='warn'|'blocker'`，其余静默忽略，也没有 warning）。非法值被持久化并"立即生效"。

## 分诊与授权

- 严重级：P2 — 非法值静默落盘且不生效（配置诚实性）。
- 表面 / 边界：`engine/archetype-override-store.ts` checkOverrides 校验 / ② 行为
- DSH 不变量：fail-loud（非法值应拒绝）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c4-check-override-types.ts`
边界：`archetype-override-store.ts:600-603`（直接赋值，无 typeof 检查） — 实际：`enabled:"false"`、`severity:"banana"`、`severity:123` 均 `ok:true`；加载后门禁不变（合法 `enabled:false` 仍正常生效）。

## 根因（假设 → 已证）

store 对 checkOverrides 的 `enabled`/`severity` 只做字段白名单，未做 typeof / 枚举校验；`applyWorkflowOverride` 只按严格值匹配，其余静默忽略。

## 牵出的失败类

overlay 字段无类型校验被持久化（unvalidated override field persisted）｜处置：本轮仅建卡。

## 修法

checkOverrides 的 enabled 必须 boolean、severity 必须 blocker|warn、params 必须对象；onFail 非法仍由 applyWorkflowOverride probe 拦截。

## 修复判据

enabled:'false' / severity:'banana' / enabled:1 均 save ok:false 且不写盘。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B1（首轮 P1 反代 origin 回归已回退，P2 快照上限/修剪已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "tests/engine/archetype-override-store.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-342' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-342 新回归断言在修复前失败（红；已在 e390b30 worktree 复跑）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-342' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "override-field-type-validation-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态与安全信号校验；无编译期类型或集中门禁可直接捕获"
}
```
