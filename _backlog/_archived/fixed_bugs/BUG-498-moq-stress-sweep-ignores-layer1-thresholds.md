---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-498：宿主 moq-stress-sweep 被样例旧阈值劫持：Layer 1 floor 9000 时仍判有条件接

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

写 05-milestone-mfg Layer 1 economics.override floor 9000 → 同输入 evaluateDealWithBlueprint 不能接，runHostDeterministicOperator moq-stress-sweep 有条件接

## 症状

宿主 `moq-stress-sweep` 仍被样例旧阈值劫持：写 05-milestone-mfg 的 Layer 1 `economics.override.json`（floor=9000/target=9500）后，用同一 dealInput 同一 blueprint，`evaluateDealWithBlueprint` 判「不能接，margin 1787bps < 9000」，但 `runHostDeterministicOperator('moq-stress-sweep')` 判「有条件接」，4 档仍按 1500 旧阈值跑。宿主算账结论被旧阈值洗白。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-host-moq.ts
# bp thresholds {"floorMarginBps":9000,"targetMarginBps":9500,...}
# sample thresholds 1500 2400
# canonical verdict 不能接 margin 1787n
# host moq verdict 有条件接
```

## 预期合同及出处

tests/engine/blueprint-overlay-and-id-alias.contract.test.ts:65 的 V9 Wave A-3「workflow host operator enforces Layer 1 customized thresholds instead of letting stale input thresholds bypass overlay」；DATA-CONTRACT.md:279 全出口同口径、Layer 1 叠加优先。

## 根因（已证）

`declarative-eval.ts:916-921` runMoqStressSweep 无条件 `respectInputThresholds:true` + `explicitThresholdKeys:['floorMarginBps','targetMarginBps']` → milestoneMfg 自带旧值永远优先；`workflow-gate-core.ts:1944` 原样传 `ctx.dealInput.milestoneMfg`，无视 V9 的 `ctx.explicitThresholdKeys`。

## 去重

与 BUG-365 同「sample-deal-thresholds-shadow-blueprint」类，但 BUG-365 的修复只改 client/archetype-hub-view 与 client 测试；宿主路径仍可复现 → 复发/未闭环。


## 修法

runMoqStressSweep 增 `thresholdOptions`（默认保持旧行为供其他调用方）；workflow-gate-core 的 moq-stress-sweep 传 `respectInputThresholds: ctx.explicitThresholdKeys !== undefined` 并透传 explicitThresholdKeys；无显式 key 时用 blueprint 阈值；空/部分 explicitThresholdKeys 也不会让未显式键回落样例旧值。

## 牵出的失败类

同机制再次发生｜mistakeClass: override-precedence-and-merging｜处置：L1 类修——moq 宿主算子与 evaluate-deal 同口径，由 ctx.explicitThresholdKeys 决定输入阈值优先级。

## 修复判据

Layer-1 floor=9000 的 milestone sample：evaluateDealWithBlueprint 不能接 与 runHostDeterministicOperator("moq-stress-sweep") 不能接一致；显式 ctx.explicitThresholdKeys 仍可覆盖。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：498 knownBug 转普通 test 通过（含空 Set/部分 Set 仍守 Layer-1 floor 的回归）；pnpm test 1074/1074；W2 tool 测试 6/6。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧 host moq-stress-sweep ignored the Layer 1 floor: canonical=不能接 host=有条件接（4 档仍按 1500 旧阈值跑）"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "override-precedence-and-merging",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 runMoqStressSweep 的 respectInputThresholds:true + 固定 explicit keys 能代表显式阈值；实测样例旧 1500 永远压过 Layer-1 9000，已让 host operator 与普通算账路径同口径按 ctx.explicitThresholdKeys 决定。"
}
```
