---
status: 排查中
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-504：EVIDENCE.md 仍称 ledgerSignature 不含 原始资料/ 原文，与 BUG-451 修复后的实现矛盾

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

sed docs/design/EVIDENCE.md:25 仍写不含原始资料 md/txt；BUG-451 已要求受信任目录改动改变签名

## 症状

`docs/design/EVIDENCE.md:25` 仍写 ledgerSignature「不含 `原始资料/` 下除 `来源状态.json` 外的原始 `.md`/`.txt` 全文」，早被 BUG-451 的修复反证（952？实际修复表示原始资料证据应纳入签名）；现文档与实现/已修 bug 合同互相矛盾，读文档的人会认为原始资料改动不影响指纹。

## 复现

```sh
sed -n 25p docs/design/EVIDENCE.md
# ...以及 快照/ 与 缓存/L1/ 目录；不含 原始资料/ 下除 来源状态.json 外的原始 .md/.txt 全文...
```

## 预期合同及出处

证据文档是合同正本；BUG-451 的已修合同「凡会影响风险核验结果或原文高亮的受信任数据目录文件发生改动，ledgerSignature 必须改变」。文档需与实现同源。

## 根因定位

`docs/design/EVIDENCE.md:25` 未随 BUG-451 的 ledger-signature 扫描范围扩展同步。

## 去重

无同题（属同一批文档漂移）。
