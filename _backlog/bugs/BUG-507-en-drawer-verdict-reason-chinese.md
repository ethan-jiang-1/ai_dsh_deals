---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-507：EN 抽屉仍显示引擎中文：verdictReason「真实毛利率 8.86%，低于底线 12.00%。」

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`deal-brief-drawer.ts:564` 直接用 `deal.quoteSummary.verdictReason`（`quote-core.ts:864` / `health.ts:354` 生成中文）。

## 去重

BUG-455/456 是别的 EN 面，非同句。
