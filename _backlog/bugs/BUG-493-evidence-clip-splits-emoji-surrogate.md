---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-493：clip() 按 UTF-16 截 700 切断 emoji 代理对，证据高亮出现孤立 \ud83d

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

probe-surrogate2：699a+😀 的 document 证据 excerpt isWellFormed false，verified:true highlight start73 end773

## 症状

`clip()` 按 UTF-16 码元截 700 会切断 emoji 代理对：699 个 a + 😀 的 L1 段落被系统截成 document 证据后，`documentEvidence.excerpt` 结尾是孤立 `\ud83d`（isWellFormed()===false）；`/deals-butler/evidence` 返回 verified:true，`highlight {start:73,end:773}`，`text.slice(73,773)` 正好 700 且以孤立的 `\ud83d` 结束，展示时末尾替换符。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-surrogate2.ts
# excerpt isWellFormed false tail "aa\ud83d…"
# verified true highlight {"start":73,"end":773}
# slice isWellFormed false sliceLen 700
```

## 预期合同及出处

EVIDENCE.md:44 系统截断摘录（以 … 结尾）允许前缀定位并高亮；DATA-CONTRACT.md:66「原文摘录按字面找到」。截断应走码点而不是码元。

## 根因定位

`engine/evidence.ts:83-85` `text.slice(0, max)`；对应前缀比较 `evidence.ts:339-345` 是 UTF-16 includes。

## 去重

archive 无 surrogate/emoji/isWellFormed/代理项。
