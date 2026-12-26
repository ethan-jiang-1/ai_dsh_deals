---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-500：ledgerSignature 的 原始资料/ 只扫 6 层，第 7 层证据可校验但改内容指纹不变

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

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

## 根因（已证）

`ledger-signature.ts:57-58` MAX_LOCAL_ROOT_EVIDENCE_DEPTH=6、`:123-130` 传上限；collectLocalEvidenceTree 的 depth > maxDepth 早退。

## 去重

与 BUG-451 同扫描器但不同边界（451 修整个根目录没扫，未修深度）→ 非重复。


## 修法

`ledger-signature.ts` 的本地证据树 `MAX_LOCAL_L1_DEPTH/FILES` 与 `MAX_LOCAL_ROOT_EVIDENCE_DEPTH/FILES` 改为 `Number.POSITIVE_INFINITY`：与 `readSourceFile` 无深度/文件数上限一致，凡可校验的 原始资料/ 证据变化都进 16 位签名。

## 牵出的失败类

同机制再次发生｜mistakeClass: signature-and-cache-freshness｜处置：L1 类修——签名覆盖面与原文读取面同源，本地证据树不再有隐藏上限。

## 修复判据

原始资料/a/b/c/d/e/f/g/deep-evidence.md v1→v2 签名改变且 readSourceFile ok；depth6 对照仍改变；symlink/超大/非白名单仍被跳过。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：BUG-500 knownBug 转普通 test 通过；W3 测试 5 pass；pnpm test 1079/1079（xfail 3）。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧 BUG-500 deep evidence edit left ledgerSignature unchanged（readSourceFile ok true；depth6 对照 changed true）"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "signature-and-cache-freshness",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 原始资料/ 的 6 层/100 份签名上限与读取面一致；实测 readSourceFile 能读第 7 层且内容变更，但 ledgerSignature 不变，已移除本地证据树深度/文件数上限（保留 symlink、2MiB、扩展名 guard）。"
}
```
