---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-500：ledgerSignature 的 原始资料/ 只扫 6 层，第 7 层证据可校验但改内容指纹不变

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

原始资料/a/b/c/d/e/f/g/deep-evidence.md 可 readSourceFile；改 v1→v2 签名不变（depth6 对照会变）

## 症状

`computeLedgerSignature` 的 `原始资料/` 只扫 6 层：写 `原始资料/a/b/c/d/e/f/g/deep-evidence.md` 一条证据，`readSourceFile` 返回 ok（可校验可引用），但文件 v1→v2 后 16 位签名完全不变（compare depth6 会变）→ 漂移告警不亮。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-signature-depth.ts
# readSourceFile ok: true
# sig1 80dcb93f6be62ce5 sig2 80dcb93f6be62ce5 changed: false
# control depth6 changed: true
```

## 预期合同及出处

BUG-451 已确立「凡会影响风险核验结果或原文高亮的受信任数据目录文件发生改动，ledgerSignature 必须改变」；readSourceFile 无深度限制，deep path 是合法来源。

## 根因定位

`ledger-signature.ts:57-58` MAX_LOCAL_ROOT_EVIDENCE_DEPTH=6、`:123-130` 传上限；collectLocalEvidenceTree 的 depth > maxDepth 早退。

## 去重

与 BUG-451 同扫描器但不同边界（451 修整个根目录没扫，未修深度）→ 非重复。
