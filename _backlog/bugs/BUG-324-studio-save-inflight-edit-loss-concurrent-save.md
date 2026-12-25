---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-324：规程工作室保存 in-flight 仍可编辑，响应回来静默清掉新草稿且编辑把 busy 清 false 允许并发保存

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane G（RE-51 有状态双投影）：用 tests/helpers/client-hooks.ts 的 mount 复现 保存→deferred→编辑 1400→resolve；观察输入回 1200、busy 被编辑重置、保存按钮重新可点

## 症状

规程工作室保存 in-flight 时输入框仍可编辑；响应回来 `handleSaveLive` 无条件 `clearDraftFor(targetArchId)`（`archetype-hub-view.ts:524`），把在途期间的新编辑（1300→保存→1400）静默清回 1200 并显示「已保存…」。更糟：`handleThresholdChange` 无条件 `setPersistState({busy:false,...})`（`:431-441`），编辑一下就把 busy 清 false，保存按钮重新可用 → 可发起并发第二个 POST（`requestSeq` 递增，两个响应都可能清草稿）。`isCurrent` 只门控 banner，不门控清草稿。

## 分诊与授权

- 严重级：P1 — 静默丢失用户已填阈值；属已裁定 P1 失败类（BUG-203/177 草稿静默丢失）在 V7.2 规程工作室的新实例；同时允许并发保存。
- 表面 / 边界：`client/archetype-hub-view.ts` 的保存状态机 / ② 行为
- DSH 不变量：fail-loud；「预览→保存→读回→撤销」同一事实，不得静默覆盖
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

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
