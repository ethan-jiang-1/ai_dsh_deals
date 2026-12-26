---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-509：EN 业务表文件标题漏译：销售/合同.csv 显示中文「合同」（其余 7 个英文）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

EN → 已读资料 → Business tables：7/8 英文，仅合同.csv 落回中文「合同」

## 症状

EN 业务表文件标题漏译：8 个表文件里 7 个英文（Quarterly Targets / Opportunities Ledger…），唯 `销售/合同.csv` 显示中文「合同」；期它文件正确。

## 复现

```sh
# manual-en-20261226170734/findings.json → en-contract-file-title.snippet：
# "… Opportunities Ledger 销售/商机表.csv … 合同 销售/合同.csv … Receivables Schedule …"
```

## 预期合同及出处

V9 AC-7 EN 零中文；同页其他中文表名均已有英文译名，此表应一致。

## 根因（已证）

`helpers.ts:214-223` `friendlyFileTitle` 只匹配 `合同台账|合同表`，无 `合同.csv` 分支，落 noExt。

## 去重

无同题归档卡。


## 修法

`helpers.ts` `friendlyFileTitle` 增 `noExt === '合同'` → EN Signed Contracts Ledger / zh 已签合同台账；不匹配 合同回款计划.csv 等其它表。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——合同表的精确文件名分支补全，且不扩大误匹配。

## 修复判据

friendlyFileTitle(销售/合同.csv,true)="Signed Contracts Ledger"；销售/合同回款计划.csv 仍 "Receivables Schedule"；zh 合同.csv=已签合同台账。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 30/30；EN Lineage 的 合同.csv 标题 Signed Contracts Ledger；合同回款计划.csv 仍 Receivables Schedule。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 1,
    "output": "旧 EN Business tables 8 表 7 英文，仅 合同.csv 落回中文「合同」"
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
  "premiseFalsified": "原前提假设 合同.csv 会落 noExt 或 合同表 分支；实测 EN 只有它显示中文「合同」，其余 7 表英文，已按精确 noExt === 合同 分支译名；复审又把过宽的 includes 合同 收紧以免误伤回款计划。"
}
```
