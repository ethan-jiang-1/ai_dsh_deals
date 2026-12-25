---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-324：规程工作室保存 in-flight 仍可编辑，响应回来静默清掉新草稿且编辑把 busy 清 false 允许并发保存

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G（RE-51 有状态双投影）：用 tests/helpers/client-hooks.ts 的 mount 复现 保存→deferred→编辑 1400→resolve；观察输入回 1200、busy 被编辑重置、保存按钮重新可点

## 症状

规程工作室保存 in-flight 时输入框仍可编辑；响应回来 `handleSaveLive` 无条件 `clearDraftFor(targetArchId)`（`archetype-hub-view.ts:524`），把在途期间的新编辑（1300→保存→1400）静默清回 1200 并显示「已保存…」。更糟：`handleThresholdChange` 无条件 `setPersistState({busy:false,...})`（`:431-441`），编辑一下就把 busy 清 false，保存按钮重新可用 → 可发起并发第二个 POST（`requestSeq` 递增，两个响应都可能清草稿）。`isCurrent` 只门控 banner，不门控清草稿。

## 分诊与授权

- 严重级：P1 — 静默丢失用户已填阈值；属已裁定 P1 失败类（BUG-203/177 草稿静默丢失）在 V7.2 规程工作室的新实例；同时允许并发保存。
- 表面 / 边界：`client/archetype-hub-view.ts` 的保存状态机 / ② 行为
- DSH 不变量：fail-loud；「预览→保存→读回→撤销」同一事实，不得静默覆盖
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/test-save-edit-inflight.ts`（有状态 hook runtime，fetch deferred）
边界：`archetype-hub-view.ts:491-534`、`:431-441`、`:443-465`、`:484-489`、`:875-896`（input 无 disabled）— 实际输出：

```text
after click busy, save disabled? true
inputs disabled? undefined
after edit input value 1400
save disabled after edit? false
after response input value 1200
banner 已保存并立即生效，后续新审单自动按此规矩执行。
save disabled after response? true
```

期望：保存 in-flight 时输入应锁定，或响应回来不能清掉在途期间的新草稿（1400 应保留/标脏）；busy 不应因编辑被清回 false。

## 根因（假设 → 已证）

`handleSaveLive` 成功分支（`:524`）无条件 `clearDraftFor(targetArchId)`；`isCurrent` 只门控 banner。`handleThresholdChange`（`:431-441`）无条件把 `persistState.busy` 置 false，使保存按钮在请求未返回时重新可点；输入控件（`:875-896`）不按 busy 禁用。

## 牵出的失败类

保存 in-flight 期间的编辑被响应清掉（in-flight draft loss）｜处置：本轮仅建卡。

## 修法

保存 in-flight 时 handleThresholdChange/handleToggleClause/handlePolicyActionChange 直接返回，输入/滑块/复选/策略 select 加 disabled: persistState.busy；handleSaveLive 只在 isCurrent 时 clearDraftFor(targetArchId)，编辑不再把 busy 置 false；reset-draft 按钮也 disabled busy 并有早退 guard，pickArchetype 在 busy 时忽略。

## 修复判据

click save 后输入 disabled=true、键入 1400 被忽略 / save 仍禁用；resolve 后回到基线 1200。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-324' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-324 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-324' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "inflight-draft-loss-busy-reset",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
