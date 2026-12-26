---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-509：EN 业务表文件标题漏译：销售/合同.csv 显示中文「合同」（其余 7 个英文）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`helpers.ts:214-223` `friendlyFileTitle` 只匹配 `合同台账|合同表`，无 `合同.csv` 分支，落 noExt。

## 去重

无同题归档卡。
