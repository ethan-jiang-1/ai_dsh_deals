---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-510：EN 左栏唯一入口「Data & Rules」被裁成「Data & R…」（73px vs 62px）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

EN 实测 .dbt-ledger-dock-title scrollWidth 73 / clientWidth 62，clipped true

## 症状

EN 左栏唯一入口标题被裁成「Data & R…」：`.dbt-ledger-dock-title` scrollWidth 73 / clientWidth 62（clipped=true, text-overflow ellipsis）。EN 文案 `Data & Rules`，但左栏只有 62px。用户唯一进入配置的入口名读不完整。

## 复现

```sh
# manual-en-20261226170734/findings.json → en-dock-label-metrics:
# {"text":"Data & Rules","scrollWidth":73,"clientWidth":62,"clipped":true,...}
# 截屏 evidence/en-dock-label.png
```

## 预期合同及出处

V9 AC-4「390px 零裁切」与全站唯一「资料与规程」入口（AC-5）：EN 应有可读完整标题。

## 根因（已证）

`locales.ts:889` `dockOpenStudio='Data & Rules'`，`styles.ts:2209` nowrap ellipsis 宽度不足。

## 去重

无同题归档卡。


## 修法

`styles.ts` `.dbt-ledger-dock-title` 从 nowrap/ellipsis 改为 `white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; line-height:1.2`，不再裁掉 EN 唯一入口标题。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——EN 文案不靠截断改短，布局允许完整标题换行。

## 修复判据

SHELL_CSS 的 dock-title rule 不再 nowrap；真 Chrome EN 左栏 Data & Rules scrollWidth=clientWidth（无 clipped）；中文资料与规程布局不破。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 30/30；真 Chrome EN Data & Rules 完整、无 clip；W4 审查通过。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/styles.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/probe.ts all",
    "exit": 1,
    "output": "旧 .dbt-ledger-dock-title scrollWidth 73 / clientWidth 62（clipped Data & R…）"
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
  "premiseFalsified": "原前提假设 dock title 的 ellipsis 能保证 EN「Data & Rules」可读；实测 62px 裁成 Data & R…，已把 dock title 允许换行（white-space:normal）并保留 full title。"
}
```
