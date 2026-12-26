---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-501：原始资料/ 超过 100 份证据后第 101 份起不入 ledgerSignature，读取器仍可校验

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

110 份 md，改 e109 签名不变、readSourceFile ok；改 e000 会变

## 症状

`原始资料/` 证据超过 100 份后，第 101 份起不入指纹：写 110 份 md，改第 101–110 份内容后重算签名不变，但 `readSourceFile('原始资料/批量证据/e109.md')` 仍 ok 可校验；改首 100 内 e000 签名会变。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-signature-count.ts
# control e000 changed: true
# readSourceFile ok: true sig changed: false c564cc236454d313 ...
```

## 预期合同及出处

同 BUG-451 的合同；BUG-123 已确立「签名上限必须与读取面的计数字义一致」（该卡修 缓存/L1/ 50 文档上限）。readSourceFile 对目录文件数无一上限。

## 根因定位

`ledger-signature.ts:58` MAX_LOCAL_ROOT_EVIDENCE_FILES=100、`:123-130`；collectLocalEvidenceTree 的 `out.length >= maxFiles` 在字典序第 100 份后 break。

## 去重

与 BUG-123 同类不同面（123 是 缓存/L1/ 候选计数），非原卡复发。
