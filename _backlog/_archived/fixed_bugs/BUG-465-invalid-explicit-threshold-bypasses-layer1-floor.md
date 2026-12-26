---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-465：非法显式 fixedDelivery 阈值绕过公司 Layer-1 底线并翻转判定

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

临时 dataDir 写 01-fixed-delivery/economics.override.json floor=2200，再传 fixedDelivery.rules.floorMarginBps=99999 调 deals_analyze_deal，判定从不能接翻成有条件接

## 症状

在 `定制叠加/archetypes/01-fixed-delivery/economics.override.json` 把公司 Layer-1 底线设为 `floorMarginBps:2200` 后，调用 `deals_analyze_deal` 并显式传非法阈值 `fixedDelivery.rules.floorMarginBps:99999`，非法值没有被拒，反而把公司 Layer-1 2200 砸回 Layer-0 默认 1200，并翻转判定：真实毛利率 1868bps（directCost 600000000）时，无显式参数 `不能接 / floorVal 2200`；传非法 99999 后 `有条件接 / floorVal 1200`。公司设置的 Layer-1 底线被一个越界入参绕过。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-explicit-threshold2.ts
# dc 600000000 no explicit → verdict 不能接 floorVal 2200 marginBps 1868
# dc 600000000 invalid 99999 → verdict 有条件接 floorVal 1200 marginBps 1868
# （500000000/650000000/700000000 同样翻转 floorVal 2200→1200）
```

脚本要点：复制 `deals-workspace/生意管家` 到临时 dataDir，写 `定制叠加/archetypes/01-fixed-delivery/economics.override.json` `{thresholds:{floorMarginBps:2200,targetMarginBps:2800}}`；注册真实 `registerTools`；`deals_analyze_deal.execute({...,fixedDelivery:{quoteInput,rules:{floorMarginBps:99999}}})`。

## 预期合同

显式阈值逐键胜出，但必须和 `规则.json` 一样过 `RULE_LIMITS` 合法性校验；非法值应 fail-loud（invalid input），不能把 Layer-1 2200 降成 Layer-0 1200（DATA-CONTRACT.md:279；deal-economics-core.ts:917-921 注释）。

## 根因（已证）

`tooling.ts:1025` collectExplicitThresholdKeys 把任意已传 key 标 explicit（不看值域）→ `:1084-1085/:1100-1101` 传 `respectInputThresholds:true` + explicitThresholdKeys → `declarative-eval.ts:524-535` resolveThreshold 直接返回 inputVal 无校验 → `deal-economics-core.ts:909-931` mergeQuoteRules 判非法后回退 DEFAULT_RULES.quote(1200)，丢掉 Layer-1 2200。

## 去重

归档卡无 explicitThreshold/同条标题。


## 修法

`resolveThreshold` 在 respectInputThresholds 且该键为显式时，用当前单型的 `ARCHETYPE_THRESHOLD_LIMITS` 校验 inputVal（安全整数+范围）；非法即抛 invalid argument，合法显式阈值仍逐键胜出，Layer-1 基线不再被默认值洗掉。

## 牵出的失败类

同机制再次发生｜mistakeClass: override-precedence-and-merging｜处置：L1 类修——阈值来源与合法性在同一解析点裁决，非法显式值不再进入优先级链。

## 修复判据

Layer-1 floor=2200 的 fixed-delivery 输入 1868bps 判不能接；显式 floor=99999 抛 invalid argument 不再翻案；合法显式 floor=2600 仍生效（floorVal=2600）。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：新 tool 测试验证 Layer-1 2200 基线不能接、非法显式 99999 reject(invalid argument)、合法显式 2600 生效；审查 P2-1 后改按单型限值（recurring-saas -500 合法、10001 拒）；W2 tool 测试 6/6；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧 resolveThreshold 接受显式 floorMarginBps=99999：判定从「不能接 / floorVal 2200」翻成「有条件接 / floorVal 1200」"
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "override-precedence-and-merging",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设显式阈值是调用者已校验的合法值、resolveThreshold 可直接返回；实测 99999 绕过 RULE_LIMITS 并把 Layer-1 2200 降成默认 1200，已在唯一阈值解析点按 RULE_LIMITS 校验并 fail-loud。"
}
```
