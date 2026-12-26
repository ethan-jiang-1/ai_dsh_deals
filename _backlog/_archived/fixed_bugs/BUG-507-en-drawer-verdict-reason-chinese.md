---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-507：EN 抽屉仍显示引擎中文：verdictReason「真实毛利率 8.86%，低于底线 12.00%。」

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

真实 Chrome 加 locale en 开 OPP-1101：headline/风险详情为中文 engine verdictReason

## 症状

EN locale 下打开 OPP-1101 抽屉，正文仍出引擎生成中文：`真实毛利率 8.86%，低于底线 12.00%。`（headline 用 `deal.quoteSummary.verdictReason`）；风险详情 `金额从 ¥10,000,000 变为 ¥12,000,000（+20%），阶段从「商务谈判」到「商务谈判」。` 与英文界面割裂。旧修 BUG-455/456 未覆盖这两个句子。

## 复现

```sh
node probes/e2e/runner.ts --scenario US-V8-11 --locale en   # 到达 drawer
# /tmp/deals-hunt-e2e-browser/runs/manual-en-20261226170609/findings.json en-drawer-full
# text: "真实毛利率 8.86%，低于底线 12.00%。" / "金额从 ¥10,000,000 变为..."
```

## 预期合同及出处

V9 AC-7 EN 零中文；US-V8-11 charter oracle「L0、抽屉、沙盒、ConfigHub 与 Day0ColdStart 均无未本地化的硬编码中文状态/引导/按钮」。

## 根因（已证）

`deal-brief-drawer.ts:564` 直接用 `deal.quoteSummary.verdictReason`（`quote-core.ts:864` / `health.ts:354` 生成中文）。

## 去重

BUG-455/456 是别的 EN 面，非同句。


## 修法

`deal-brief-drawer.ts` 增 `localizeVerdictReason`（覆盖 quote-core/quote 全部 6 种句式）、`localizeRiskDetail`（金额/阶段、停滞、承诺泡沫、竞品、关键人失联、决策链）、risk label 本地化映射；`locales.ts` 增对称 key；`runner.ts` US-V8-11 遍历所有有已发现风险的 demo 抽屉并做 residualCjk gate。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——引擎中文句子在 EN 显示层翻译，不泄漏也不丢信息。

## 修复判据

EN OPP-1101 显示 True gross margin/Amount changed；OPP-1102/1105 显示 Stalled progress + Last substantive contact；OPP-1103 显示 Key contact lost + 关键详情；US-V8-11 遍历 otherRiskDrawers=3 residual=0。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 30/30；US-V8-11 PASS，otherRiskDrawers=3 otherResidualCjkCount=0；真 Chrome 多单抽屉通过。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "probes/e2e/runner.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 1,
    "output": "旧 EN drawer：真实毛利率 8.86%，低于底线 12.00%。/金额从…；OPP-1102 residualCjk 1=[进度停滞]；OPP-1103 detail 被静默丢掉"
  },
  "green": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/w4-client-contract-hardening.client.test.ts"
  },
  "mistakeClass": "client-i18n-and-boss-jargon",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 EN 抽屉的引擎 verdictReason/风险详情会被既有 EN 文案门禁覆盖；实测「真实毛利率 8.86%，低于底线 12.00%。」「金额从…阶段从…」及 1102/1105 的「进度停滞」、1103 的「关键人失联」仍中文，已本地化并扩充多单门禁。"
}
```
